// UN MONDE DANS UN AUTRE (26/12/2026, Polo : « que ce soit la continuité de la map et que la map charge au
// besoin ») : les modules des Monts d'Or parlent en coordonnées à eux (origine au Mont Thou, altitudes vraies).
// `decaleCtx(ctx, D)` leur donne un `ctx` où tout est traduit au passage : ce qu'ils posent (décor, collisions,
// invites, lieux) tombe au bon endroit de Lyon, ce qu'ils lisent (joueur, caméra, sol) arrive dans leur repère.
// Local = Lyon + D. `ctx.monde` = le vrai ctx (repère de Lyon) ; absent quand ils sont seuls sur leur page.
import * as THREE from 'three';

const DEC = { x: 0, y: 0, z: 0 };
/** à retrancher d'une position MONDE dans un shader pour retrouver le repère des Monts d'Or */
export const decGLSL = () => (DEC.x || DEC.z ? ` + vec3(${DEC.x.toFixed(1)}, ${DEC.y.toFixed(1)}, ${DEC.z.toFixed(1)})` : '');

// ---------- travail par tranches : un constructeur qui `yield` peut rendre la main au jeu
export const finir = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
export async function derouler(it, souffle) { for (;;) { const r = it.next(); if (r.done) return r.value; const w = souffle?.(); if (w) await w; } }
/** rend null tant qu'il reste du temps dans la tranche, sinon une promesse (l'image suivante) */
export function creerSouffle(budget, noter = null) {
  let t = performance.now();
  const s = () => (performance.now() - t < budget() ? null : new Promise((ok) => { noter?.(performance.now() - t); const f = () => { t = performance.now(); ok(); }; if (document.hidden) setTimeout(f, 30); else requestAnimationFrame(f); }));
  s.repartir = () => { t = performance.now(); };
  return s;
}

export function decaleCtx(ctx, D, { groupe }) {
  Object.assign(DEC, D);
  const { x: dx, y: dy, z: dz } = D, LOIN = -1e8;
  const boite = (b) => {
    const w = { ...b, minX: b.minX - dx, maxX: b.maxX - dx, minZ: b.minZ - dz, maxZ: b.maxZ - dz, minY: (b.minY ?? 0) - dy, maxY: b.maxY - dy };
    if (b.seg) w.seg = [b.seg[0] - dx, b.seg[1] - dz, b.seg[2] - dx, b.seg[3] - dz];
    if (b.obb) w.obb = [b.obb[0] - dx, b.obb[1] - dz, ...b.obb.slice(2)];
    if (b.poly) w.poly = b.poly.map((p) => (Array.isArray(p) ? [p[0] - dx, p[1] - dz] : p));
    return w;
  };
  const doubles = new WeakMap(), locaux = new WeakMap();
  const colliders = {
    push(...L) { for (const b of L) { let w = doubles.get(b); if (!w) { w = boite(b); doubles.set(b, w); locaux.set(w, b); } ctx.colliders.push(w); } },
    remove(b) { const w = doubles.get(b); if (w) ctx.colliders.remove?.(w); },
    nearby(x, z, r) { const o = []; for (const w of ctx.colliders.nearby(x - dx, z - dz, r)) { const b = locaux.get(w); if (b) o.push(b); } return o; },
  };
  const ou = (it, k, d) => ({ enumerable: true, get: () => (it[k] == null ? it[k] : it[k] - d) });
  const invite = (it) => Object.create(it, { x: ou(it, 'x', dx), z: ou(it, 'z', dz), y: ou(it, 'y', dy), y0: ou(it, 'y0', dy), y1: ou(it, 'y1', dy) });
  const taches = []; // appelées seulement quand on est dans les parages (orDansLyon.js)
  const O = Object.create(ctx, { monde: { value: ctx }, scene: { value: groupe }, colliders: { value: colliders }, taches: { value: taches } });
  const lire = (nom, get, set) => Object.defineProperty(O, nom, { get, set: set ?? ((v) => { ctx[nom] = v; }) });
  O.interactables = { push: (...L) => L.forEach((it) => ctx.interactables.push(invite(it))) };
  O.pois = { push: (...L) => L.forEach((p) => ctx.pois?.push({ ...p, x: p.x - dx, z: p.z - dz })) };
  O.updatables = { push: (...L) => taches.push(...L) };
  O.taggables = []; // (la bombe de peinture reste une affaire lyonnaise : quartiers, tags enregistrés)
  O.playerPos = () => { const p = ctx.playerPos?.(); return p && new THREE.Vector3(p.x + dx, p.y + dy, p.z + dz); };
  O.teleport = (x, y, z, r) => ctx.teleport?.(x - dx, y - dy, z - dz, r);
  O.shockAt = (x, y, z) => ctx.shockAt?.(x - dx, y - dy, z - dz);
  O.drivenCar = () => { const v = ctx.drivenCar?.(); return v && { ...v, ...(v.x != null ? { x: v.x + dx, y: (v.y ?? 0) + dy, z: v.z + dz } : null) }; };
  O.autresAvions = () => (ctx.autresAvions?.() ?? []).map((a) => (Array.isArray(a) ? [a[0] + dx, a[1] + dy, a[2] + dz, ...a.slice(3)] : { ...a, x: a.x + dx, y: (a.y ?? 0) + dy, z: a.z + dz }));
  O.rideFollow = (f) => ctx.rideFollow?.(f && (() => { const p = f(); if (!p) return p; const q = Object.create(p); q.x = p.x - dx; q.y = p.y - dy; q.z = p.z - dz; return q; }));
  // la caméra, vue d'ici
  const cam = Object.create(ctx.camera ?? {}, { position: { get: () => { const p = ctx.camera.position; return new THREE.Vector3(p.x + dx, p.y + dy, p.z + dz); } } });
  cam.getWorldPosition = (v) => { ctx.camera.getWorldPosition(v); v.x += dx; v.y += dy; v.z += dz; return v; };
  cam.getWorldDirection = (v) => ctx.camera.getWorldDirection(v);
  lire('camera', () => (ctx.camera ? cam : undefined));
  lire('solY', () => (ctx.solY == null || ctx.solY < LOIN ? ctx.solY : ctx.solY + dy), (v) => { ctx.solY = v == null || v < LOIN ? v : v - dy; });
  lire('armsHold', () => ctx.armsHold, (v) => { const m = (p) => p && [p[0] - dx, p[1] - dy, p[2] - dz]; ctx.armsHold = v && { ...v, l: m(v.l), r: m(v.r) }; });
  lire('repriseMission', () => ctx.repriseMission, (f) => { ctx.repriseMission = f && (() => { const p = f(); return p && { ...p, x: p.x - dx, y: p.y - dy, z: p.z - dz }; }); });
  for (const nom of ['dansTunnel', 'inPocket']) lire(nom, () => { const f = ctx[nom]; return f && ((x, z) => f(x - dx, z - dz)); }, (f) => { ctx[nom] = f && ((x, z) => f(x + dx, z + dz)); });
  for (const nom of ['lieuClos', 'fort', 'fortDedans', 'grimpe', 'fleurCouzon', 'visages']) lire(nom, () => ctx[nom]);
  O.sousVoute = false; // (basilique.js tient celui de Lyon et lit `fortDedans`)
  const q = new THREE.Vector3();
  O.interieurs = { push: (o) => (ctx.interieurs ??= []).push(Object.create(o, {
    dedans: { value: (p) => o.dedans(q.set(p.x + dx, p.y + dy, p.z + dz)) },
    porte: { get: () => { const p = o.porte; return p && [p[0] - dx, p[1] - dy, p[2] - dz]; } },
  })) };
  O.dehors = (x, y, z) => [x - dx, y - dy, z - dz]; // repère d'ici → Lyon
  O.ici = (x, y, z) => [x + dx, y + dy, z + dz]; // Lyon → repère d'ici
  return O;
}
