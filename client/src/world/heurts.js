// VOITURES QU'ON TAPE ET QU'ON FAIT SAUTER (28/12/2026, demandes de Polo) : garées, du trafic, d'exposition.
//  - TAPÉE par ma voiture (moto, Formule 1 et char compris), elle part selon la vitesse et les masses, tourne, décolle si
//    c'est fort, tape les murs, le mobilier et les autres voitures, puis reste là, toujours conduisible. La mienne perd
//    l'élan qu'elle a donné. Physique pure : voitureCorps.js ; contact : player/carCollide.js (crochet `heurter`).
//  - TOUCHÉE PAR UN OBUS du Leclerc (le mien ou celui d'un autre joueur : chacun rejoue l'impact déjà relayé), elle
//    explose : boule de feu, carcasse noircie qui vole et retombe, roues et tôles, feu et fumée (epaves.js). Elle revient
//    à sa place une minute plus tard, loin des regards.
// Une voiture se confie par `box.prendre = (box) => poignée` posé sur son obstacle : { type, paint, x, y, z, yaw,
// bouger(x, y, z, yaw, pitch, roll), poser(box), cacher(), revenir(), modele?() }. Celles qui roulent : `ctx.traficPris`.
// Local, rien sur le réseau. `?noheurts` coupe.
import * as THREE from 'three';
import { closestOn } from '../player/colShape.js';
import { creerCorps, frapper, avancer as avancerCorps } from './casseCorps.js';
import { avancer, creerVoiture, heurter as choc, masseDe } from './voitureCorps.js';
import { carcasse, creerFeu } from './epaves.js';

export function createHeurts(ctx, { controls, audio, bas = false }) {
  if (new URLSearchParams(location.search).has('noheurts')) return null;
  const MAX = bas ? 6 : 14, vifs = [], posees = [], epaves = [], attente = [], absentes = []; // en mouvement ; déplacées ; carcasses ; explosions à venir ; à remettre
  let temps = 0, feu = null;
  const H = (x, z, y) => { const a = ctx.solY; ctx.solY = y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = a; return h; };
  const sol = (x, z, y) => { const h = H(x, z, y), g = (a) => (Math.abs(a - h) > 0.8 ? 0 : (a - h) / 0.8); return { y: h, gx: g(H(x + 0.8, z, y)), gz: g(H(x, z + 0.8, y)) }; };
  const cadre = (b, c) => { const s = Math.abs(Math.sin(c.yaw)), k = Math.abs(Math.cos(c.yaw)), ex = s * c.hl + k * c.hw, ez = k * c.hl + s * c.hw; b.minX = c.x - ex; b.maxX = c.x + ex; b.minZ = c.z - ez; b.maxZ = c.z + ez; b.minY = c.y; b.maxY = c.y + b.haut; (b.obb ??= [0, 0, 0, 0, 0]).splice(0, 5, c.x, c.z, c.yaw, c.hl, c.hw); return b; };

  /** la voiture de l'obstacle b entre en mouvement */
  function saisir(b) {
    if (b.corps) return b.corps; const h = b.prendre?.(b); if (!h) return null;
    const [x, z, yaw, hl, hw] = b.obb; b.haut ??= b.maxY - b.minY; ctx.colliders.remove?.(b); const i = posees.findIndex((o) => o.b === b); if (i >= 0) posees.splice(i, 1);
    const c = creerVoiture({ x, y: b.minY, z, yaw, hl, hw, masse: masseDe(h.masse ?? h.type) }); c.b = b; c.h = h; c.pitch = h.pitch ?? 0; c.roll = h.roll ?? 0; b.corps = c; b.saisie = temps;
    if (vifs.length >= MAX) arreter(vifs[0]); vifs.push(c); return c;
  }
  function arreter(c) { // elle reste là
    const i = vifs.indexOf(c); if (i >= 0) vifs.splice(i, 1); const s = sol(c.x, c.z, c.y); if (!c.dort) { c.y = Math.min(c.y, s.y + 0.02); c.pitch = c.roll = 0; }
    c.b.corps = null; cadre(c.b, c); c.h.bouger(c.x, c.y, c.z, c.yaw, c.pitch, c.roll); c.h.poser(c.b, c); ctx.colliders.push(c.b); posees.push({ b: c.b, h: c.h, c, t: temps }); if (posees.length > 30) { const j = posees.findIndex((o) => !o.h.reprendre && !o.h.epave); if (j >= 0) posees.splice(j, 1); }
  }
  // obstacles d'une voiture qui glisse : murs, autres voitures, mobilier (qui part), parapet des quais
  const m1 = { nx: 0, nz: 0, e: 0, b: null }; let enCours = null;
  function mur(x, z, r, y) {
    let best = null;
    const voir = (b) => {
      if (b === enCours.b || b.poly || b.maxY < y + 0.35 || b.minY > y + 1.2) return;
      if (b.casse) { if (!b.casse.fait && Math.hypot(enCours.vx, enCours.vz) > 4) { const [a, d] = closestOn(b, x, z); if (Math.hypot(x - a, z - d) < r) ctx.casse?.casser(b, { vx: enCours.vx, vz: enCours.vz, heading: enCours.yaw }, { x: enCours.x, y, z: enCours.z }); } return; }
      const [a, d, e] = closestOn(b, x, z), dx = x - a, dz = z - d, l = Math.hypot(dx, dz), p = r + e - l; if (p <= 0 || (best && p <= best.e)) return;
      best = m1; m1.e = p; m1.b = b.prendre ? b : null; if (l > 1e-3) { m1.nx = dx / l; m1.nz = dz / l; } else { const v = Math.hypot(enCours.vx, enCours.vz) || 1; m1.nx = -enCours.vx / v; m1.nz = -enCours.vz / v; }
    };
    for (const b of ctx.colliders.nearby(x, z, r + 0.4)) voir(b); for (const o of vifs) if (o !== enCours) voir(o.b);
    if (!best && ctx.waterGuard?.(x, z, y) && !ctx.waterGuard(enCours.x0 ?? x, enCours.z0 ?? z, y)) { let nx = 0, nz = 0; for (let a = 0; a < 8; a++) { const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4); if (!ctx.waterGuard(x + c * 1.4, z + s * 1.4, y)) { nx += c; nz += s; } } const l = Math.hypot(nx, nz) || 1; best = m1; m1.b = null; m1.nx = nx / l; m1.nz = nz / l; m1.e = 0.12; }
    return best;
  }
  function surVoiture(b, nx, nz, px, pz) { const c = enCours, o = saisir(b); if (!o) return false; const r = choc(o, c, nx, nz, px, pz); if (r) { c.vx += r.perte[0]; c.vz += r.perte[1]; bruit(r.force, c); } return true; }
  const bruit = (f, c, frole = false) => { if (f < 2.5 || temps - (bruit.t ?? -1) < 0.12) return; const p = ctx.playerPos?.(), d = p ? Math.hypot(p.x - c.x, p.z - c.z) : 0; if (d > 60) return; bruit.t = temps; audio.crash?.({ k: f * (1 - d / 70), voiture: true, frole }); };

  /** contact avec MA voiture (carCollide.js) : { force, dx, dz } = violence, et de combien je recule ; null = obstacle ordinaire */
  function heurter(b, v, pos, nx, nz, px, pz, e) {
    if (v.bike && !v.moto) return null; if (v.broyer?.(b)) return { force: 0, dx: 0, dz: 0 }; const en = b.corps, m = masseDe(v.char ? 'char' : v.moto ? 'moto' : v.kind);
    let c = en; if (!c) { const w = b.vit, vn = -((v.vx - (w?.[0] ?? 0)) * nx + (v.vz - (w?.[1] ?? 0)) * nz); if (vn < 1.2 && !v.char) { b.frole?.(); return null; } if (vn <= 0) return null; c = saisir(b); if (!c) return null; if (w) { c.vx = w[0]; c.vz = w[1]; } }
    const a = { vx: v.vx, vz: v.vz, m }, r = choc(c, a, nx, nz, px, pz, { souleve: v.kind === 'f1' ? 1.35 : v.char ? 0.7 : 1 });
    if (r) {
      const k = r.force < 2.5 ? 2.4 : 1; v.vx += r.perte[0] * k; v.vz += r.perte[1] * k; const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading); v.speed = v.vx * fx + v.vz * fz;
      if (r.force > 3 && !v.char) v.yawRate = Math.max(-2.4, Math.min(2.4, (v.yawRate ?? 0) + ((pz - pos.z) * nx - (px - pos.x) * nz) * r.force * 0.03)); // (un coin accroché tire le nez ; au-dessus, k : la pousser roues bloquées freine)
      if (r.force > 4) { navigator.vibrate?.(Math.min(90, 15 + r.force * 3)); if (r.force > 9) debris(px, b.minY + 0.5, pz, v.vx * 0.6, v.vz * 0.6, Math.min(16, 4 + r.force * 0.4), c.h.paint); ctx.bruit?.(px, pz, 45); }
    }
    b.tape = temps;
    // elle s'écarte de ce qui dépasse ; coincée contre un mur, c'est moi qui recule
    const x0 = c.x, z0 = c.z; c.x -= nx * e; c.z -= nz * e; enCours = c; const a0 = Math.max(0, c.hl - c.hw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    for (const o of [a0, 0, -a0]) { const q = mur(c.x + fx * o, c.z + fz * o, c.hw, c.y); if (q) { c.x += q.nx * q.e; c.z += q.nz * q.e; } }
    cadre(b, c); const k = Math.max(0, e - ((x0 - c.x) * nx + (z0 - c.z) * nz)); // ce qu'elle n'a pas pu céder
    if (k > 0.02 && v.broyer?.(b, true)) return { force: r?.force ?? 0, dx: 0, dz: 0 }; // (coincée devant le char : il lui passe dessus)
    if (k > 0.02) { const vn = v.vx * nx + v.vz * nz; if (vn < 0) { v.vx -= nx * vn; v.vz -= nz * vn; v.speed = v.vx * -Math.sin(v.heading) + v.vz * -Math.cos(v.heading); } }
    return { force: r?.force ?? 0, dx: nx * k, dz: nz * k };
  }
  const eclats = [0x15171a, 0x2a2d31, 0x9aa4ad, 0xdfe6ea], debris = (x, y, z, vx, vz, n, paint) => ctx.casse?.gerbe?.(Math.round(n), paint != null ? [...eclats, paint, paint] : eclats, x, y, z, vx, vz, 0.3, 0, 0.055);

  /** à portée de ma voiture : celles qui bougent, celles du trafic */
  const liste = [];
  function proches(pos) {
    liste.length = 0; for (const c of vifs) if (Math.abs(c.x - pos.x) + Math.abs(c.z - pos.z) < 14) liste.push(c.b);
    for (const b of ctx.traficProche?.(pos, 13) ?? []) liste.push(b); return liste;
  }
  controls.setHeurts?.({ heurter, proches });

  // ---------- explosion
  const roues = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x0d0d0e }), bas ? 8 : 20), toles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), bas ? 10 : 28);
  ctx.casse?.reserver?.(roues, 'roues-arrachees'); ctx.casse?.reserver?.(toles, 'toles-arrachees');
  const R = (a) => (Math.random() - 0.5) * 2 * a, V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), UN = new THREE.Vector3(1, 1, 1);
  function sauter(b, p) {
    if (b.corps) { const i = vifs.indexOf(b.corps); if (i >= 0) vifs.splice(i, 1); } else ctx.colliders.remove?.(b);
    const h = b.corps?.h ?? b.prendre?.(b); b.corps = null; if (!h) return; const i = posees.findIndex((o) => o.b === b); if (i >= 0) posees.splice(i, 1);
    const [x, z, yaw, hl, hw] = b.obb, y = b.minY, haut = b.haut ?? b.maxY - b.minY, modele = h.epave ? null : h.modele?.() ?? null; h.cacher(); if (!h.epave) absentes.push({ h, t: temps, x, z });
    // elle part à l'opposé de l'obus
    let dx = x - p.x, dz = z - p.z; const d = Math.hypot(dx, dz) || 1; dx = d > 0.4 ? dx / d : R(1); dz = d > 0.4 ? dz / d : R(1); const m = h.epave ? null : carcasse(h.type, modele); const g = m ?? h.groupe;
    const demi = [hw * 0.92, haut * 0.42, hl * 0.94], c = creerCorps(demi, [x, y + demi[1] + 0.05, z], Q.setFromEuler(E.set(0, yaw, 0)).toArray()), l = h.type === 'utilitaire' || h.type === 'suv' ? 0.85 : 1;
    frapper(c, [x - dx * 0.5 + R(0.7), y + 0.1, z - dz * 0.5 + R(0.9)], [dx * (2.2 + Math.random() * 2.5) * l, (8.2 + Math.random() * 2.6) * l, dz * (2.2 + Math.random() * 2.5) * l]);
    for (let k = 0; k < 3; k++) c.w[k] = Math.max(-4.2, Math.min(4.2, c.w[k] * 0.75));
    if (m) { m.userData.decal = demi[1]; ctx.scene.add(m); } feu ??= creerFeu(ctx.scene, { bas }); const o = { g, c, t: 0, h, b: null, haut, hl, hw, yaw, foyer: feu.allumer(x, y + 0.6, z), type: h.type, touche: false, neuve: !h.epave };
    if (h.epave) { const j = epaves.indexOf(h.epave); if (j >= 0) epaves.splice(j, 1); } dessiner(o); feu.onde(x, H(x, z, y), z); epaves.push(o); if (epaves.length > 8) oter(epaves[0]);
    V.set(x, y + 0.7, z); ctx.shockAt?.(x, y + 0.8, z); const D = V.distanceTo(ctx.camera.position); if (D < 90) audio.explosion?.(); else audio.explosionLoin?.(Math.max(0.05, 1 - D / 1500));
    if (D < 60) navigator.vibrate?.([80, 30, 60]);
    debris(x, y + 0.7, z, dx * 9, dz * 9, 26, h.paint); debris(x, y + 0.7, z, -dx * 6, -dz * 6, 14, 0xff8a2a);
    if (h.epave || !ctx.casse?.piece) return;
    const s = Math.sin(yaw), k = Math.cos(yaw), lancer = (im, dm, lx, ly, lz, ech, hex) => { V.set(x + lx * k + lz * s, y + ly, z - lx * s + lz * k); Q.setFromEuler(E.set(R(0.6), yaw + R(0.5), R(0.6))); const q = ctx.casse.piece(im, dm, V, Q, ech, hex), ux = V.x - x, uz = V.z - z, n = Math.hypot(ux, uz) || 1, f = 3.5 + Math.random() * 5; frapper(q.c, [V.x + R(0.2), V.y - 0.1, V.z + R(0.2)], [(ux / n) * f + dx * 1.5, 4 + Math.random() * 6, (uz / n) * f + dz * 1.5]); };
    for (const [a, e] of bas ? [[-1, -1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (Math.random() < 0.8) lancer(roues, [0.1, 0.31, 0.31], a * hw, 0.33, e * hl * 0.62, UN, null);
    for (const [w, q, lx, ly, lz] of [[1.25, 0.95, 0, 0.85, -hl * 0.6], [0.95, 0.95, -hw, 0.7, 0], [0.95, 0.95, hw, 0.7, 0.2], [1.2, 0.7, 0, 0.9, hl * 0.75]]) if (Math.random() < 0.85) lancer(toles, [w / 2, 0.025, q / 2], lx, ly, lz, S.set(w, 0.045, q), Math.random() < 0.45 ? 0x17130f : new THREE.Color(h.paint ?? 0x888888).multiplyScalar(0.55).getHex());
  }
  const qY = new THREE.Quaternion();
  function dessiner(o) { const { p, q } = o.c; qY.set(q[0], q[1], q[2], q[3]); V.set(0, -o.g.userData.decal, 0).applyQuaternion(qY); o.g.position.set(p[0] + V.x, p[1] + V.y, p[2] + V.z); o.g.quaternion.copy(qY); o.g.updateMatrix(); o.g.updateMatrixWorld(true); o.foyer.x = p[0]; o.foyer.y = p[1] - 0.2; o.foyer.z = p[2]; }
  function oter(o) { const i = epaves.indexOf(o); if (i >= 0) epaves.splice(i, 1); ctx.scene.remove(o.g); o.g.userData.matiere?.dispose(); if (o.b) { ctx.colliders.remove?.(o.b); const k = o.b.corps ? vifs.indexOf(o.b.corps) : -1; if (k >= 0) vifs.splice(k, 1); o.b.corps = null; const j = posees.findIndex((a) => a.b === o.b); if (j >= 0) posees.splice(j, 1); } o.foyer.t = Math.max(o.foyer.t, 30); }
  /** posée, l'épave est un obstacle qu'on peut encore pousser (ou refaire sauter) */
  function ancrer(o) {
    V.set(0, 0, 1).applyQuaternion(o.g.quaternion); const plat = Math.hypot(V.x, V.z), yaw = plat > 0.5 ? Math.atan2(V.x, V.z) : o.yaw, y = H(o.c.p[0], o.c.p[2], o.c.p[1]), q0 = o.g.quaternion.clone(), dy = o.g.position.y - y, ex = o.g.position.x - o.c.p[0], ez = o.g.position.z - o.c.p[2];
    const pose = (x, yy, z, cap, pitch, roll) => { qY.setFromEuler(E.set(pitch, cap - yaw, roll, 'YXZ')); V.set(ex, 0, ez).applyQuaternion(qY); o.g.quaternion.copy(q0).premultiply(qY); o.g.position.set(x + V.x, yy + dy, z + V.z); o.g.updateMatrix(); o.g.updateMatrixWorld(true); o.foyer.x = x; o.foyer.y = yy + 0.3; o.foyer.z = z; };
    const poignee = { type: o.type, masse: 'epave', epave: o, groupe: o.g, bouger: pose, poser() {}, cacher() {} };
    o.b = cadre({ haut: Math.max(0.7, o.haut * 0.85), car: true, epave: true, prendre: () => poignee }, { x: o.c.p[0], y, z: o.c.p[2], yaw, hl: plat > 0.5 ? o.hl * 0.95 : o.hw, hw: o.hw * 0.95 }); ctx.colliders.push(o.b);
  }
  /** impact d'un obus en p : la voiture touchée saute (les voisines collées, une à deux dixièmes après), les autres reçoivent le souffle */
  function exploser(p, { direct = 2.1, souffle = 9 } = {}) {
    const vus = new Set(), l = [];
    const voir = (b) => { if (!b.prendre || vus.has(b)) return; vus.add(b); if (b.minY > p.y + 4 || b.maxY < p.y - 4) return; const [x, z] = closestOn(b, p.x, p.z), d = Math.hypot(p.x - x, p.z - z); if (d < souffle) l.push([d, b, x, z]); };
    for (const b of ctx.colliders.nearby(p.x, p.z, souffle)) voir(b); for (const c of vifs) voir(c.b); for (const b of ctx.traficProche?.(p, souffle + 3) ?? []) voir(b);
    l.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [d, b, x, z] of l) {
      if (d < direct && n < 5) { if (n++) attente.push({ b, p: { x: p.x, y: p.y, z: p.z }, t: 0.1 + n * 0.11 }); else sauter(b, p); continue; }
      const w = b.vit, c = saisir(b); if (!c) continue; if (w) { c.vx = w[0]; c.vz = w[1]; } const ux = (c.x - p.x), uz = (c.z - p.z), k = Math.hypot(ux, uz) || 1, f = 11 * (1 - d / souffle);
      choc(c, { vx: (ux / k) * f, vz: (uz / k) * f, m: 1200 }, -ux / k, -uz / k, x, z);
    }
    return n;
  }
  /** char : la voiture passe sous les chenilles → sa fiche (l'épave aplatie est dans chars.js), elle reviendra */
  function ecraser(b) {
    const h = b.corps?.h ?? b.prendre?.(b); if (!h || h.epave) return null; if (b.corps) { const i = vifs.indexOf(b.corps); if (i >= 0) vifs.splice(i, 1); b.corps = null; } else ctx.colliders.remove?.(b); const i = posees.findIndex((o) => o.b === b); if (i >= 0) posees.splice(i, 1);
    const [x, z, yaw] = b.obb; h.cacher(); absentes.push({ h, t: temps, x, z }); return { type: h.type, paint: h.paint, x, y: b.minY, z, yaw };
  }

  // ---------- chaque image
  const reg = new THREE.Vector3(); let ronde = 0;
  const murEpave = (p, r) => { let m = null; for (const b of ctx.colliders.nearby(p[0], p[2], r + 0.3)) { if (b.casse || b.poly || b.maxY < p[1] || b.minY > p[1] + 0.3) continue; const [x, z, e] = closestOn(b, p[0], p[2]), dx = p[0] - x, dz = p[2] - z, d = Math.hypot(dx, dz); if (d < r + e && d > 1e-3 && (!m || r + e - d > m[2])) m = [dx / d, dz / d, r + e - d]; } return m; };
  function image(dt) {
    temps += dt;
    for (let i = attente.length - 1; i >= 0; i--) if ((attente[i].t -= dt) <= 0) { const a = attente.splice(i, 1)[0]; sauter(a.b, a.p); }
    for (let i = vifs.length - 1; i >= 0; i--) {
      const c = vifs[i]; if (!c) continue; enCours = c; c.x0 = c.x; c.z0 = c.z; const f = avancer(c, dt, sol, mur, surVoiture); if (f > 2.5) bruit(f, c);
      if (!vifs.includes(c)) continue; cadre(c.b, c); c.h.bouger(c.x, c.y, c.z, c.yaw, c.pitch, c.roll); if (c.dort) arreter(c);
    }
    for (const o of [...epaves]) {
      o.t += dt; if (o.g.userData.matiere) o.g.userData.matiere.userData.braise.value = Math.max(0, 1.15 * (1 - o.t / 22)) * (0.85 + 0.15 * Math.sin(o.t * 9 + o.hl));
      if (o.b) continue; const c = o.c, [x, y, z] = c.p, vy = c.v[1], s = sol(x, z, y - o.haut * 0.4); avancerCorps(c, dt, s, murEpave); dessiner(o);
      if (!o.touche && c.pose && vy < -2.5) { o.touche = true; const p = ctx.playerPos?.(), d = p ? Math.hypot(p.x - x, p.z - z) : 0; if (d < 80) audio.crash?.({ k: 18 * (1 - d / 90), voiture: true }); debris(x, s.y + 0.3, z, 0, 0, 14, 0x4a4038); }
      if (c.dort) ancrer(o);
    }
    if (feu && (epaves.length || feu.objet.visible)) feu.image(dt, { px: (ctx.renderer?.domElement?.height ?? innerHeight) * 0.9, jour: 1 - Math.min(1, ctx.env?.night ?? 0) });
    if ((ronde -= dt) > 0) return; ronde = 1; const p = ctx.playerPos?.(); if (!p) return; ctx.camera?.getWorldDirection(reg);
    const cachee = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); return d > 150 || (d > 40 && (dx * reg.x + dz * reg.z) / d < 0.15); };
    for (const o of [...epaves]) if (o.t > 55 && cachee(o.g.position.x, o.g.position.z)) oter(o);
    // les disparues reviennent chez elles, celles du trafic reprennent la route
    for (let i = absentes.length - 1; i >= 0; i--) { const a = absentes[i], h = a.h; if (temps - a.t < 60) continue; const [x, z] = h.chez ?? [a.x, a.z]; if (!cachee(x, z)) continue; const la = [...ctx.colliders.nearby(x, z, 2.4)].filter((b) => b.car);
      for (const b of la) { const o = posees.find((q) => q.b === b); if (o && o.h.chez && !b.corps && cachee(b.obb[0], b.obb[1])) { const q = b.prendre(b); if (q) { ctx.colliders.remove?.(b); posees.splice(posees.indexOf(o), 1); q.revenir(); } } } // (une voisine poussée à sa place rentre chez elle)
      if (![...ctx.colliders.nearby(x, z, 2.4)].some((b) => b.car)) { absentes.splice(i, 1); h.revenir?.(); } }
    for (let i = posees.length - 1; i >= 0; i--) { const o = posees[i]; if (o.h.reprendre && temps - o.t > 25 && cachee(o.c.x, o.c.z)) { ctx.colliders.remove?.(o.b); posees.splice(i, 1); o.h.reprendre(); } }
  }
  ctx.updatables.push(image);
  return (ctx.heurts = { exploser, ecraser, heurter, image, vifs, posees, epaves, absentes, saisir, rattrapee: (b) => !b.corps || temps - (b.saisie ?? temps) > 0.8, recemment: (b) => temps - (b.tape ?? -99) < 6,
    /** voitures arrêtées n'importe où, que le trafic doit voir */
    obstacles: () => [...vifs, ...posees.map((o) => o.c)] });
}
