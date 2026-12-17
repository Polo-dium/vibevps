// BRÈCHES DANS LES FAÇADES DE L'ARÈNE — source unique, lue par le serveur
// (lignes de tir des bots, rebonds des grenades) ET par le client (décor,
// collisions). Données pures, aucune dépendance.
//
// Une GROSSE explosion (roquette, mortier, fût, frappe, singe) près d'une
// façade y ouvre une brèche (`brecheDe`) : le serveur la décide et l'envoie
// à tous (message `brk`, avec une graine), chacun en tire LES MÊMES gravats
// (`gravats` : gros blocs couchés au pied du mur, qui servent de couvert) et,
// si le trou descend jusqu'au trottoir, une PIÈCE où l'on entre
// (`ouverture` : passage, pièce de 4,8 × 4 m sous 2,9 m de plafond).
// `facadeBoites` rend les murs des immeubles découpés par ces pièces (les
// joueurs du client, les balles des bots du serveur).
// Repère : coordonnées locales de la place (comme arena-layout.js).

import { ARENA } from './arena-layout.js';

export const FACADE_X = ARENA.W / 2 + 5; // plans des façades (arena.js : FACADE_GAP)
export const FACADE_Z = ARENA.D / 2 + 5;
export const BLOC = 13;                  // profondeur des îlots (BLOCK_DEPTH)
export const CUT = 0.6;                  // part du rayon où le mur est arraché
export const PIECE = { demi: 2.4, fond: 4, plafond: 2.9, mur: 0.3 };
export const BRECHES_MAX = 10;           // par manche

// [rayon du cratère, portée (distance explosion → façade), mur éventré]
export const DEGATS = {
  r: [2.4, 3.0, 1], m: [2.0, 2.6, 1], b: [1.9, 2.5, 1], k: [2.2, 2.8, 1], q: [1.7, 2.3, 1],
  f: [1.1, 1.9, 0], x: [1.15, 1.9, 0], z: [1.2, 2.0, 0],
};
// arme du serveur → genre d'explosion (seules les grosses ouvrent une brèche)
export const ARME_BRECHE = { 113: 'r', 104: 'm', 102: 'b', 101: 'q', 107: 'k' };

// Explosion en (x, y, z) de genre k : la brèche qu'elle ouvre, ou null.
// { ax: 1 (façade en x) | 2 (en z), c: [x, y, z] sur le plan, R, k }
export function brecheDe(x, y, z, k) {
  const K = DEGATS[k];
  if (!K) return null;
  const dx = FACADE_X - Math.abs(x), dz = FACADE_Z - Math.abs(z);
  const d = Math.min(dx, dz);
  if (d > K[1] || d < -3) return null;
  const onX = dx < dz;
  const heavy = K[2] === 1;
  const cy = Math.max(heavy ? 1.3 : 0.7, Math.min(30, y));
  const R = K[0] * (1 - 0.45 * Math.max(0, d) / K[1]);
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    ax: onX ? 1 : 2, k, heavy,
    c: onX ? [Math.sign(x) * FACADE_X, r2(cy), r2(z)] : [r2(x), r2(cy), Math.sign(z) * FACADE_Z],
    R: r2(R),
  };
}

// petit générateur pseudo-aléatoire (même suite partout)
export function alea(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// repère du mur : s = abscisse le long de la façade, n = normale vers la place
export function repere(b) {
  const [cx, , cz] = b.c;
  return b.ax === 1
    ? { s: cz, nx: -Math.sign(cx), nz: 0, pos: (s, out) => [cx - Math.sign(cx) * out, s] }
    : { s: cx, nx: 0, nz: -Math.sign(cz), pos: (s, out) => [s, cz - Math.sign(cz) * out] };
}

// Pièce où l'on entre ? Il faut que le trou descende jusqu'au trottoir et
// monte au-dessus d'une tête, pas trop près d'un angle de rue.
// → { s, w (largeur du passage), haut (linteau) } ou null
export function ouverture(b) {
  if (!b.heavy) return null;
  const rc = b.R * CUT * 1.22, cy = b.c[1];
  if (cy - rc > 0.2) return null;
  const haut = Math.round((cy + rc * 0.82) * 100) / 100;
  if (haut < 2.05) return null;
  const dy = 1.0 - cy;
  if (rc * rc - dy * dy <= 0) return null;
  const w = Math.round(2 * Math.sqrt(rc * rc - dy * dy) * 0.8 * 100) / 100;
  if (w < 1.1) return null;
  const { s } = repere(b);
  const lim = (b.ax === 1 ? FACADE_Z : FACADE_X) - PIECE.demi - 1;
  if (Math.abs(s) > lim) return null;
  return { s, w: Math.min(w, 2.6), haut: Math.min(haut, PIECE.plafond - 0.45) };
}

// Gros gravats couchés au pied du mur : boîtes alignées sur la façade
// { x0, x1, y0, y1, z0, z1, col: 0 enduit / 1 brique / 2 pierre }.
// Devant une pièce, ils s'écartent du passage.
export function gravats(b, seed) {
  if (!b.heavy) return [];
  const rnd = alea(seed);
  const { s, nx, nz, pos } = repere(b);
  const ouv = ouverture(b);
  const out = [];
  const n = 3 + Math.floor(b.R * 1.4 + rnd() * 2);
  for (let i = 0; i < n; i++) {
    let ds = (rnd() * 2 - 1) * b.R * 0.9;
    if (ouv && Math.abs(ds) < ouv.w * 0.5 + 0.35) ds = Math.sign(ds || 1) * (ouv.w * 0.5 + 0.35 + rnd() * 0.6);
    const L = 0.5 + rnd() * 0.75, P = 0.4 + rnd() * 0.45, H = 0.3 + rnd() * (i < 3 ? 0.65 : 0.35);
    const out0 = P / 2 + 0.05 + rnd() * (0.5 + b.R * 0.55); // distance au mur (jamais dedans)
    const [x, z] = pos(s + ds, out0);
    const hx = nx ? P / 2 : L / 2, hz = nx ? L / 2 : P / 2;
    // empilés sur un bloc déjà posé à cet endroit ?
    let y0 = 0.01;
    for (const o of out) if (x + hx > o.x0 && x - hx < o.x1 && z + hz > o.z0 && z - hz < o.z1) y0 = Math.max(y0, o.y1);
    if (y0 > 1.2) continue;
    out.push({
      x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0, y1: y0 + H,
      col: rnd() < 0.45 ? 1 : rnd() < 0.5 ? 0 : 2,
    });
  }
  void nz;
  return out;
}

// Les murs des îlots qui bordent la place, découpés par les pièces des
// brèches ouvertes. Boîtes { x0, x1, y0, y1, z0, z1 } (repère de la place).
const HAUT = 40;
export function facadeBoites(breches = []) {
  const out = [];
  const ext = FACADE_X + BLOC;
  // [axe, signe, bornes le long de la façade]
  const cotes = [[2, -1, -ext, ext], [2, 1, -ext, ext], [1, -1, -FACADE_Z, FACADE_Z], [1, 1, -FACADE_Z, FACADE_Z]];
  const P = PIECE;
  for (const [ax, sg, a0, a1] of cotes) {
    const plan = ax === 1 ? FACADE_X : FACADE_Z;
    // boîte du côté : le long (u0..u1), profondeur derrière la façade (d0..d1)
    const boite = (u0, u1, d0, d1, y0, y1) => {
      const p0 = sg * (plan + d0), p1 = sg * (plan + d1);
      if (ax === 1) out.push({ x0: Math.min(p0, p1), x1: Math.max(p0, p1), z0: u0, z1: u1, y0, y1 });
      else out.push({ x0: u0, x1: u1, z0: Math.min(p0, p1), z1: Math.max(p0, p1), y0, y1 });
    };
    const pieces = breches.filter((b) => b.ax === ax && Math.sign(b.c[ax === 1 ? 0 : 2]) === sg)
      .map((b) => ouverture(b)).filter(Boolean).sort((p, q) => p.s - q.s);
    let u = a0;
    for (const o of pieces) {
      const g0 = o.s - P.demi, g1 = o.s + P.demi;
      if (g0 < u) continue; // (chevauche la précédente : n'est pas ouverte)
      boite(u, g0, 0, BLOC, 0, HAUT);
      // la pièce : fond, plafond, façade de part et d'autre du passage, linteau
      boite(g0, g1, P.fond, BLOC, 0, HAUT);
      boite(g0, g1, 0, P.fond, P.plafond, HAUT);
      boite(g0, o.s - o.w / 2, 0, P.mur, 0, P.plafond);
      boite(o.s + o.w / 2, g1, 0, P.mur, 0, P.plafond);
      boite(o.s - o.w / 2, o.s + o.w / 2, 0, P.mur, o.haut, P.plafond);
      // murs de côté de la pièce (minces)
      boite(g0, g0 + 0.2, P.mur, P.fond, 0, P.plafond);
      boite(g1 - 0.2, g1, P.mur, P.fond, 0, P.plafond);
      u = g1;
    }
    boite(u, a1, 0, BLOC, 0, HAUT);
  }
  return out;
}

// La brèche b recouvre-t-elle la pièce d'une brèche déjà ouverte ? (une
// seule pièce par endroit : la 2e explosion agrandit le trou sans en refaire)
export function pieceLibre(b, breches) {
  const o = ouverture(b);
  if (!o) return false;
  for (const a of breches) {
    const q = ouverture(a);
    if (q && a.ax === b.ax && Math.sign(a.c[a.ax === 1 ? 0 : 2]) === Math.sign(b.c[b.ax === 1 ? 0 : 2]) && Math.abs(q.s - o.s) < PIECE.demi * 2 + 0.4) return false;
  }
  return true;
}
