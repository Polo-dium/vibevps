// CONSTRUCTIONS DU MODE ZOMBIES — règles communes au client (aperçu, décor,
// collisions) et au serveur (validation, zombies qui grimpent, pièges).
// Données pures, aucune dépendance hors du plan de l'arène.
import { ARENA, arenaBoxes } from './arena-layout.js';

// Coût en MATÉRIAUX (🪵 gagnés en tuant des zombies et en tenant les vagues)
export const BUILDS = {
  echaf: { cost: 10, max: 12, emoji: '🪜', nom: 'Échafaudage', desc: 'un étage de 2,6 m (jusqu’à 3 empilés) — monte sur les toits des conteneurs' },
  trappe: { cost: 12, max: 4, emoji: '🕳️', nom: 'Trappe', desc: 's’ouvre sous les zombies qui marchent dessus, se réarme en 15 s' },
  clay: { cost: 6, max: 8, emoji: '🧨', nom: 'Claymore', desc: 'saute quand un zombie passe devant (4 m, 70°)' },
};
// SINGE À CYMBALES : un tous les 15 zombies éliminés (2 en poche au plus)
export const MONKEY = { every: 15, max: 2, fuse: 10, radius: 7.5, damage: 600 };

// Échafaudage : colonne de 2,4 m de côté, étages calés sur les conteneurs
// (dessus à 2,64 / 5,23 / 7,82 m), échelle sur la face `r` (0 = +x, 1 = +z,
// 2 = −x, 3 = −z) qui monte jusqu'en haut de la colonne
export const SCAF = { s: 2.4, lvMax: 3, slab: 0.16 };
export const scafTop = (lv) => ARENA.GROUND + lv * ARENA.CH;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export function scafLadder(b) {
  const [dx, dz] = DIRS[b.r & 3], o = SCAF.s / 2 + 0.45;
  return { x: b.x + dx * o, z: b.z + dz * o, nx: -dx, nz: -dz, top: scafTop(b.lv) };
}
// Boîtes pleines (repère local de l'arène) : 4 montants + le plancher du haut
export function scafBoxes(b) {
  const h = SCAF.s / 2, top = scafTop(b.lv), out = [];
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    out.push({ x0: b.x + sx * h - 0.09, x1: b.x + sx * h + 0.09, z0: b.z + sz * h - 0.09, z1: b.z + sz * h + 0.09, y0: 0, y1: top });
  }
  out.push({ x0: b.x - h, x1: b.x + h, z0: b.z - h, z1: b.z + h, y0: top - SCAF.slab, y1: top });
  return out;
}
export const TRAP = { s: 2.0, rearm: 15000, open: 1600 };
export const CLAY = { range: 4.5, cos: Math.cos((35 * Math.PI) / 180), radius: 6, damage: 340 };

// Où poser ? (x, z déjà calés sur la grille de 0,5 m) → { ok, stack?, why? }
const GROUND_BOXES = arenaBoxes().filter((b) => b.y0 < 2);
const hit = (ax0, ax1, az0, az1, b) => ax0 < b.x1 && ax1 > b.x0 && az0 < b.z1 && az1 > b.z0;
const footprint = (b) => {
  if (b.k === 'echaf') { const h = SCAF.s / 2; return [b.x - h, b.x + h, b.z - h, b.z + h]; }
  if (b.k === 'trappe') { const h = TRAP.s / 2; return [b.x - h, b.x + h, b.z - h, b.z + h]; }
  return [b.x - 0.3, b.x + 0.3, b.z - 0.3, b.z + 0.3];
};
export const snapBuild = (v) => Math.round(v * 2) / 2;
export function canPlace(k, x, z, r, builds) {
  if (!BUILDS[k]) return { ok: false, why: 'inconnu' };
  if (Math.abs(x) > ARENA.W / 2 - 3 || Math.abs(z) > ARENA.D / 2 - 2.5) return { ok: false, why: 'hors de la place' };
  if (k === 'echaf') {
    // sur une colonne existante : un étage de plus
    const col = builds.find((b) => b.k === 'echaf' && Math.hypot(b.x - x, b.z - z) < 1.3);
    if (col) return col.lv < SCAF.lvMax ? { ok: true, stack: col } : { ok: false, why: 'trois étages au plus' };
  }
  if (builds.filter((b) => b.k === k).length >= BUILDS[k].max) return { ok: false, why: `${BUILDS[k].max} au plus` };
  const me = { k, x, z, r };
  const [x0, x1, z0, z1] = footprint(me);
  const boxes = [[x0, x1, z0, z1]];
  if (k === 'echaf') { const L = scafLadder({ x, z, r, lv: 1 }); boxes.push([L.x - 0.45, L.x + 0.45, L.z - 0.45, L.z + 0.45]); }
  for (const [a0, a1, c0, c1] of boxes) {
    if (GROUND_BOXES.some((b) => hit(a0, a1, c0, c1, b))) return { ok: false, why: 'un obstacle gêne' };
    for (const o of builds) {
      const [b0, b1, d0, d1] = footprint(o);
      if (a0 < b1 && a1 > b0 && c0 < d1 && c1 > d0) return { ok: false, why: 'déjà construit ici' };
    }
  }
  return { ok: true };
}
