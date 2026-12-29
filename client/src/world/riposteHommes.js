// LES HOMMES DE LA RIPOSTE (riposte.js) : un corps, une arme, des jambes. Avatars réalistes, humains sculptés au palier
// Bas. On les met HORS DE COMBAT (ils tombent, puis on ne les voit plus) : pas de sang. Local, rien sur le réseau.
import * as THREE from 'three';
import { buildWeaponModel, GRIPS } from '../player/weapon.js';
import { habillerArme } from '../player/armesGlb.js';
import { touchesXZ } from '../player/colShape.js';
import { avatarsEnabled, buildAvatar, CROWD } from './avatars.js';
import { createChamps, G } from './champFlux.js';
import { buildHuman } from './human.js';
import { makeGlowSprite } from './utils.js';
import { varier } from './variantes.js';

/** L'ARME DE POING DES PNJ : le pistolet du jeu (player/pistolet.js). Quand le Glock de Polo le remplacera (armesGlb.js),
 *  ils l'auront aussi ; pour leur en donner un autre, changer ces deux lignes. */
export const POING = 'pistolet', SON_POING = 'pistolet';
const arme = (id) => { const g = new THREE.Group(), m = buildWeaponModel(id); habillerArme(m, id, { loin: true }); m.position.set(0, 0, 0); g.add(m); return g; };
export const armeDePoing = () => arme(POING);

const M = CROWD.m, F = CROWD.f, TEINTES = [0x2f6fb5, 0x7b3a34, 0x4d6a3c, 0x2b2b30, 0x8a6a2e];
const LOOK = {
  gone: (i) => ({ nom: i % 4 === 3 ? F[(i >> 2) % 3] : M[i % 4], exact: false, sculpte: { shirt: TEINTES[i % 5], pants: 0x2b2f3a, skin: [0xe8c39e, 0xc68e63, 0x8d5a3b][i % 3], hair: 0x2a2018, fem: i % 4 === 3 } }),
  costaud: () => ({ nom: M[0], exact: false, k: 1.12, sculpte: { shirt: 0x7a2f2a, pants: 0x24272f, skin: 0xd8a27a, hair: 0x15110e, fem: false, barbe: true } }),
  police: (i) => ({ nom: i % 2 ? 'police_female_q1' : 'police_male_q1', exact: true, qui: i % 2 ? 'T' : 'M', sculpte: { shirt: 0x26345c, veste: 0x26345c, pants: 0x1c2542, skin: i % 2 ? 0xe0b592 : 0xb98660, hair: 0x1a1512, style: 'casquette', fem: i % 2 === 1, jupe: false } }),
  gendarme: () => ({ nom: 'soldat', varie: true, exact: true, sculpte: { shirt: 0x2f3b34, veste: 0x2f3b34, pants: 0x2a322d, skin: 0xd0a37c, hair: 0x1a1512, style: 'casquette', fem: false, jupe: false } }),
  // la garde du fort (fort/alerte.js)
  fantassin: () => ({ nom: 'soldat', varie: true, exact: true, sculpte: { shirt: 0x4a5238, veste: 0x4a5238, pants: 0x3f4630, skin: 0xc99a72, hair: 0x1a1512, style: 'casquette', fem: false, jupe: false } }),
};
const _q = new THREE.Vector3();

/** `dans(x, z)` : on ne marche que là (un souterrain, dont le vide autour n'a pas de murs) ; `passe(c)` : cet obstacle s'ouvre devant eux (une porte) */
export function creerTerrain(ctx, { dans = null, passe = null } = {}) {
  const T = {
    sol: (x, z, y) => { ctx.solY = y; const h = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0); ctx.solY = undefined; return h; },
    mur: (x, z, y, r = 0.32) => { for (const c of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1) : []) if (!c.poly && c.maxY > y + 0.45 && c.minY < y + 1.6 && !passe?.(c) && touchesXZ(c, x, z, r)) return true; return dans ? !dans(x, z) : Boolean(ctx.waterMask?.isWater(x, z)); },
  };
  // champs de flux vers un but (rues, passages) : cases de 2 m mises en cache, un calcul par image au plus
  // (un mur est une ligne : la case est prise dès qu'elle passe à moins d'un mètre du centre, sinon la rue « fuyait » à
  // travers les façades dans les immeubles, qui sont creux)
  let cases = new Map(), budget = 0, qui = null, tour = [], faits = 0; const pas = [0, 0], facade = (x, z, y) => { for (const c of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1.4) : []) if (c.seg && c.maxY > y + 0.9 && c.minY < y + 1.6 && touchesXZ(c, x, z, 0.86)) return true; return false; };
  const lire = (cx, cz) => { const k = cx * 65536 + cz; let v = cases.get(k); if (v === undefined) { const x = (cx + 0.5) * G, z = (cz + 0.5) * G, y = T.sol(x, z); cases.set(k, v = facade(x, z, y) || T.mur(x, z, y, 0.4)); } return v; }, champs = createChamps(lire, { max: 12 }), plein = lire;
  // les cases se préparent en cercles autour du joueur, 220 par image : tout d'un coup, c'était 90 ms
  { const R = 34; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) tour.push([i, j, i * i + j * j]); tour.sort((a, b) => a[2] - b[2]); }
  T.image = (p, actif = true) => { budget = 1; if (cases.size > 40000) T.oublier(); if (!actif || !p) return; const cx = Math.floor(p.x / G), cz = Math.floor(p.z / G); if (!qui || Math.max(Math.abs(qui[0] - cx), Math.abs(qui[1] - cz)) > 6) { qui = [cx, cz]; faits = 0; } for (let n = 0; n < 220 && faits < tour.length; faits++) { const k = (qui[0] + tour[faits][0]) * 65536 + qui[1] + tour[faits][1]; if (cases.has(k)) continue; lire(qui[0] + tour[faits][0], qui[1] + tour[faits][1]); n++; } if (faits < 1800) budget = 0; };
  T.oublier = () => { cases.clear(); champs.vider(); faits = 0; };
  T.droit = (ax, az, bx, bz) => { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.2); for (let i = 1; i < n; i++) { const k = i / n; if (plein(Math.floor((ax + (bx - ax) * k) / G), Math.floor((az + (bz - az) * k) / G))) return false; } return true; };
  /** par où aller de (x, z) vers (bx, bz) : le but, ou la case d'après */
  T.vers = (x, z, bx, bz) => { let c = champs.vers(bx, bz, false); if (!c && budget > 0) { budget--; c = champs.vers(bx, bz); } if (!c) return null; if (champs.descente(c, x, z, pas)) return pas;
    // serré contre une façade (trottoir étroit) : la case ouverte la plus proche, à trois cases au plus
    const ci = Math.floor(x / G), cj = Math.floor(z / G); let best = 1e9; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const X = (ci + i + 0.5) * G, Z = (cj + j + 0.5) * G, f = champs.at(c, X, Z); if (f === Infinity) continue; const s = f + Math.hypot(X - x, Z - z) * 1.5; if (s < best) { best = s; pas[0] = X; pas[1] = Z; } } return best < 1e9 ? pas : null; };
  T.loin = (x, z, bx, bz) => { const c = champs.vers(bx, bz, budget-- > 0); return c ? champs.at(c, x, z) * G : Infinity; };
  return T;
}

let numero = 0, soldats = 0;
export function creerHomme(ctx, T, role, { onTouche, parent = ctx.scene }) {
  const no = numero++, L = LOOK[role](no), H = { role, no, qui: L.qui ?? 'M', h: null, v: 0, ph: Math.random() * 9, cote: no % 2 ? 1 : -1, arme: null, vise: false, eclat: 0, cap: 0, t: 0, etat: 'libre', vivant: false };
  let armes = {}, rag = false;
  const enlever = (h) => { for (const m of h.hitMeshes) { const i = ctx.shootables.indexOf(m); if (i >= 0) ctx.shootables.splice(i, 1); } };
  function poser(h) {
    const g = h.group, o = H.h; if (o) { g.position.copy(o.group.position); g.rotation.copy(o.group.rotation); g.visible = o.group.visible; enlever(o); parent.remove(o.group); } else g.visible = false;
    g.name = `riposte-${role}`; g.userData.noTile = g.userData.noCull = true; g.scale.setScalar(L.k ?? 0.96 + (no * 37 % 9) * 0.01); parent.add(g); H.h = h;
    for (const m of h.hitMeshes) { m.userData.onHit = (hit) => { if (H.vivant) onTouche(H, hit); }; ctx.shootables.push(m); }
    h.hitMeshes[0].userData.aimPoint = (out) => (H.vivant && g.visible ? out.copy(g.position).setY(g.position.y + (g.userData.crouch ? 0.85 : 1.2)) : null);
    if (H.arme) { const a = H.arme; armes = {}; H.arme = null; H.armer(a); }
  }
  H.armer = (id) => {
    if (H.arme === id) return; for (const k in armes) armes[k].visible = false; H.arme = id; H.canon = null; H.pose = null; if (!id) { H.h.setArmed?.(false); return; }
    const a = (armes[id] ??= (() => { const g = id === 'poing' ? armeDePoing() : arme(id), f = makeGlowSprite(0xfff0b0, 0.6, 0); f.position.set(0, 0.03, id === 'poing' ? -0.42 : -0.85); f.userData.noShadow = true; g.add(f); g.userData.feu = f; g.traverse((o) => { o.userData.noCull = true; }); return g; })());
    a.visible = true; H.canon = a;
    if (!H.h.isAvatar) { a.position.set(0.02, -0.5, -0.06); a.rotation.set(-1.4, 0, 0); H.h.armR.add(a); } else { a.position.set(0, 0, 0); H.h.armR.add(a); H.h.setArmed(id !== 'poing', id === 'poing' ? 'poing' : 'fusil', GRIPS[id === 'poing' ? POING : id]); }
  };
  if (avatarsEnabled()) { poser(buildHuman(L.sculpte)); buildAvatar(L.nom, { exact: L.exact }).then((h) => { if (!H.fini && !H.nom) { poser(h); if (L.varie) varier(h, L.nom, soldats++ % 8).catch(() => {}); } H.pret = true; }).catch((e) => console.warn('[riposte]', e?.message ?? e)); } else { poser(buildHuman(L.sculpte)); H.pret = true; }

  /** `modele` : l'avatar d'un passant (celui qui sort son arme garde sa tête) */
  H.visage = (nom) => { if (!nom || !avatarsEnabled() || H.nom === nom) return Promise.resolve(); H.nom = nom; return buildAvatar(nom).then((h) => { if (!H.fini) poser(h); }).catch(() => {}); };
  /** n'importe lequel des hommes de la rue : ce n'est jamais le même qui arrive dans le dos */
  H.auHasard = () => H.visage(M[Math.floor(Math.random() * 4)]);
  H.placer = (x, z, y, cap = 0) => { const g = H.h.group; H.h.ragdollStop?.(); rag = false; g.rotation.set(0, cap, 0); g.position.set(x, T.sol(x, z, y), z); g.userData.baseY = g.position.y; g.userData.mains = null; g.userData.crouch = false; g.visible = true; H.v = 0; H.vise = false; H.t = 0; H.vivant = true; H.h.clearTint?.(); };
  H.cacher = () => { H.h.group.visible = false; H.vivant = false; H.etat = 'libre'; H.h.ragdollStop?.(); };
  H.tourner = (x, z, dt, k = 9) => { const g = H.h.group, e = Math.atan2(g.position.x - x, g.position.z - z) - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * k); };
  /** un pas vers (x, z), en contournant ; rend ce qui reste */
  H.aller = (x, z, vit, dt) => {
    const p = H.h.group.position, reste = Math.hypot(x - p.x, z - p.z); if (reste < 0.12) { H.v = 0; return reste; }
    if ((H.tV = (H.tV ?? 0) - dt) <= 0) { H.tV = 0.3; H.direct = reste < 2.5 || T.droit(p.x, p.z, x, z); } let bx = x, bz = z; if (!H.direct) { const s = T.vers(p.x, p.z, x, z); if (s) { bx = s[0]; bz = s[1]; } }
    const cap = Math.atan2(bx - p.x, bz - p.z), pas = Math.min(reste, vit * dt); let ok = false; if ((H.tDevie = (H.tDevie ?? 0) - dt) <= 0) H.devie = 0; // (un écart se garde un instant : sinon il piétine sur place)
    if ((H.tPas = (H.tPas ?? 0) + dt) > 2) { H.tPas = 0; const l = Math.hypot(p.x - (H.px ?? 1e9), p.z - (H.pz ?? 0)); H.pietine = l < 0.7 * vit ? (H.pietine ?? 0) + 2 : 0; H.px = p.x; H.pz = p.z; }
    for (const e of [H.devie || 0, 0, 0.6, 1.2, 1.8, -0.6, -1.2, -1.8]) { const a = cap + e * H.cote, sx = Math.sin(a), cz = Math.cos(a), nx = p.x + sx * pas, nz = p.z + cz * pas; if (T.mur(nx + sx * 0.25, nz + cz * 0.25, p.y) || Math.abs(T.sol(nx, nz, p.y) - p.y) > 0.8) continue; if (e && e !== H.devie) { H.devie = e; H.tDevie = 0.45; } H.tourner(p.x + sx, p.z + cz, dt); p.x = nx; p.z = nz; ok = true; break; }
    H.v = ok ? vit : 0; H.bloque = ok ? H.pietine ?? 0 : (H.bloque ?? 0) + dt; p.y += (T.sol(p.x, p.z, p.y) - p.y) * Math.min(1, dt * 12); return reste;
  };
  H.bouche = (out) => { if (!H.canon) return null; H.canon.updateWorldMatrix(true, false); return out.copy(H.canon.userData.feu.position).applyMatrix4(H.canon.matrixWorld); };
  H.feu = () => { if (H.canon) H.canon.userData.feu.material.opacity = 1; H.h.kickShot?.(); };
  H.tomber = (dx, dz) => { const g = H.h.group, l = Math.hypot(dx, dz) || 1; H.vivant = false; H.etat = 'tombe'; H.t = 0; g.userData.mains = null; g.userData.clip = null; g.userData.crouch = false; if (H.canon) H.canon.visible = false; rag = Boolean(H.h.ragdollStart?.(dx / l, dz / l)); };
  H.poitrine = () => _q.copy(H.h.group.position).setY(H.h.group.position.y + (H.h.group.userData.crouch ? 0.8 : 1.25));
  H.tic = (dt) => {
    const h = H.h, g = h.group; if (!g.visible) return; H.t += dt; if (H.eclat) { H.eclat = Math.max(0, H.eclat - dt * 6); h.setHitFx?.(H.eclat); }
    if (H.etat === 'tombe') { if (rag && H.t < 3) h.ragdollStep(Math.min(0.1, dt), T.sol(g.position.x, g.position.z, g.position.y)); else if (!rag && H.t < 0.5) g.rotation.x = -Math.PI * H.t; if (H.t > 9) H.cacher(); return; }
    const cam = ctx.camera; g.userData.baseY = g.position.y; g.userData.far = cam ? g.position.distanceToSquared(cam.position) > 1600 : false; const poing = H.arme === 'poing', av = h.isAvatar;
    if (av && !H.geste && poing) { if (H.canon.visible !== H.vise) H.canon.visible = H.vise; if (H.pose !== H.vise) H.h.setArmed(H.pose = H.vise, 'poing', GRIPS[POING]); } // (rangé tant qu'il ne vise pas : c'est l'arme cachée)
    H.ph += dt * (H.v ? 3 + H.v * 0.9 : 1); (av && H.arme && !H.geste && (!poing || H.vise) ? h.animateArmed : h.animate)(H.ph, av ? H.v * 2.6 : H.v); if (!av && H.canon && h.armR) h.armR.rotation.x = H.vise ? 1.45 : 0.6;
    H.apres?.(dt); if (H.canon) { const f = H.canon.userData.feu.material; f.opacity = f.opacity > 0.03 ? f.opacity * 0.55 : 0; } H.v = 0;
  };
  H.retirer = () => { H.fini = true; H.cacher(); enlever(H.h); parent.remove(H.h.group); };
  return H;
}
