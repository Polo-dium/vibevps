import * as THREE from 'three';
import { buildHuman } from './human.js';
import { swapForAvatar } from './avatars.js';
import { makeGlowSprite } from './utils.js';
import { donnerVisage } from './visages.js';
import { atelier } from './restoBouchon.js';
import { MARQUES, dessinerAtlas } from './canutAtlas.js';
import { bati, creerMetiers } from './metier.js';
import { mettreFoulard, toile } from './soie.js';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { PALIERS, enMetres, tempo } from '../../../shared/canuts.js';
import { REPLIQUES } from '../../../shared/canuts-textes.js';

// L'ATELIER DU PÈRE JOANNÈS (24/12/2026, demande de Polo : « les canuts, faut le
// faire ») : le rez-de-chaussée d'un vrai immeuble de la rue Dumenge, à la
// Croix-Rousse, ouvert comme le Bouchon des Gones (restoBouchon.js : même recette,
// on entre à pied). Plafond à 4 m, hautes fenêtres, soupente, deux métiers Jacquard
// (metier.js) : celui de Joannès travaille sous les yeux, l'autre est pour toi
// (ui/tissage.js). Personnage et enseigne inventés ; l'histoire, elle, est vraie
// (docs/CANUTS.md). La vraie Maison des Canuts est tout près, rue d'Ivry.
//
//  - markCanut(data), AVANT les immeubles : `b.canut` ; buildOsmBuildings ne pose
//    rien sous HAUT et range l'emprise dans `ctx.canutRdc`.
//  - buildAtelierCanut(ctx) : façade du bas, salle, métiers, obstacles, jeu.
// Repère : u le long de la rue (vers l'est), w vers l'intérieur, y depuis le sol.

const A0 = [133.2, -2110.4], B0 = [150.4, -2109.6]; // les deux bouts de la façade, en mètres du jeu
export const HAUT = 4.12;   // sol → premier étage
const PLAF = 4.0, EP = 0.4, VU = 70;
const FIN = 10.9, LARG = 8.1; // mur est et fond de la salle
const SOUP = { y: 2.24, w: 5.55 }; // la soupente

export function facadeCanut(pts) {
  const pres = ([x, z], [a, b]) => Math.hypot(x - a, z - b) < 3;
  const o = pts.find((p) => pres(p, A0)), f = pts.find((p) => pres(p, B0));
  if (!o || !f) return null;
  const l = Math.hypot(f[0] - o[0], f[1] - o[1]), U = [(f[0] - o[0]) / l, (f[1] - o[1]) / l];
  return l > 16 ? { o, l, U, W: [U[1], -U[0]] } : null;
}
export function markCanut(data) {
  for (const b of data.buildings) {
    if (b.monument || b.auvent || b.pilotis || b.resto || b.p.length > 14) continue;
    if (Math.abs(b.p[0] - A0[0]) > 40 || Math.abs(b.p[1] - A0[1]) > 40) continue;
    const pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
    if (!facadeCanut(pts)) continue;
    // (le voisin partage un bout de façade : il faut les DEUX)
    b.canut = true;
    return true;
  }
  return false;
}
export const solCanut = (H) => H((A0[0] + B0[0]) / 2, A0[1] + 2) + 0.1;
/** la lumière de l'atelier sur le trottoir, la nuit (portes.js) */
export function frontsCanut(ctx) {
  const f = ctx.canutRdc && facadeCanut(ctx.canutRdc.pts);
  if (!f) return [];
  return [0.2, 0.5].map((k) => ({ x: f.o[0] + f.U[0] * f.l * k, z: f.o[1] + f.U[1] * f.l * k, nx: -f.W[0], nz: -f.W[1], w: f.l * 0.3, kind: 'salle' }));
}
const dedansPoly = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [d, e] = p[j];
    if ((b > z) !== (e > z) && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};

const dernier = {};
/** une réplique de Joannès : { texte, voix, mine }, jamais deux fois la même d'affilée */
export function replique(cle, rang = null) {
  const l = REPLIQUES[cle];
  let i = rang;
  if (i == null) { do i = Math.floor(Math.random() * l.length); while (l.length > 1 && i === dernier[cle]); dernier[cle] = i; }
  i = Math.max(0, Math.min(l.length - 1, i));
  return { texte: EN ? l[i][1] : l[i][0], voix: EN ? null : `canuts/${cle}_${i}`, mine: l[i][2] };
}

export function buildAtelierCanut(ctx, { notify } = {}) {
  const R = ctx.canutRdc, F0 = R && facadeCanut(R.pts);
  if (!F0) return false;
  const { o, l, U, W } = F0;
  const G = new THREE.Group(); // x = u, z = −w
  G.position.set(o[0], R.sol, o[1]);
  G.rotation.y = Math.atan2(-U[1], U[0]);
  G.name = 'atelier-canut';
  ctx.scene.add(G);
  const monde = (u, w) => [o[0] + U[0] * u + W[0] * w, o[1] + U[1] * u + W[1] * w];
  const local = (x, z) => [(x - o[0]) * U[0] + (z - o[1]) * U[1], (x - o[0]) * W[0] + (z - o[1]) * W[1]];

  const FEN = [[0.8, 2.2], [4.95, 6.35], [7.0, 8.4], [9.05, 10.45]], PORTE = [2.85, 4.25];
  const VB = 0.72, VH = 3.32, PH = 2.42; // appui, linteau, haut de la porte
  const OURD = [3.35, 4.3];
  const METIERS = [[9.15, 2.0], [6.25, 2.0]]; // [u, w] : celui de Joannès, le tien

  // --- lumière cuite : le jour des fenêtres, puis les lampes --------------------
  const lampes = [[9.15, 2.72, 1.5], [6.25, 2.72, 1.5], [2.5, 2.7, 3.4], [2.4, 1.98, 6.9], [8.4, 1.98, 6.9]];
  const lum = ([x, y, z], n) => {
    const w = -z;
    let j = 0;
    for (const [a, b] of [...FEN, PORTE]) { const d = x - Math.max(a, Math.min(b, x)); j += Math.exp(-(d * d) / 2.2); }
    const jour = 0.5 * Math.min(1.25, j) * Math.exp(-Math.max(0, w) / 4.2) * (0.5 + 0.5 * Math.max(0, n[2]) + 0.15 * Math.max(0, n[1]));
    const haut = w > SOUP.w && y < SOUP.y ? 0.72 : 1; // sous la soupente, il fait plus sombre
    const coins = 0.74 + 0.26 * Math.min(1, Math.min(y, PLAF - y) / 0.5 + 0.15);
    return (0.33 + jour) * coins * haut * (n[1] > 0.5 ? 1 : n[1] < -0.5 ? 0.62 : 0.86 + 0.08 * n[0]);
  };
  lum.chaud = ([x, y, z]) => { let s = 0; for (const [a, b, c] of lampes) s += Math.exp(-((x - a) ** 2 + (y - b) ** 2 * 0.55 + (z + c) ** 2) / 1.7); return 0.34 * Math.min(1.3, s); };
  const D = atelier(lum, MARQUES.blanc), X = atelier(null, MARQUES.blanc), V = atelier(null, MARQUES.blanc);

  // --- façade --------------------------------------------------------------------
  const PIERRE = 0xe2d2ae, MENUIS = 0x35523f, teinte = R.teinte ?? 0xd9c6a0;
  const pan = (A, a, b, y0, y1, z, marque, t = 0xffffff, dedans = false, k = 1) => A.quad(dedans ? [[b, y0, z], [a, y0, z], [a, y1, z], [b, y1, z]] : [[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], marque, t, k);
  const plein = (a, b, y0, y1) => { // crépi dehors, enduit dedans, par panneaux de 1,3 m
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const n = Math.max(1, Math.round((b - a) / 1.3)), m = Math.max(1, Math.round((y1 - y0) / 1.3));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n, c = y0 + ((y1 - y0) * j) / m, d = y0 + ((y1 - y0) * (j + 1)) / m;
      pan(X, p, q, c, d, 0, MARQUES.crepi, teinte);
      if (p < FIN) pan(D, Math.max(p, 0.3), Math.min(q, FIN), c, Math.min(d, PLAF), -EP, MARQUES.enduit, 0xffffff, true);
    }
  };
  for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) pan(X, (l * i) / 14, (l * (i + 1)) / 14, -1.2 * (j + 1), -1.2 * j, 0.03, MARQUES.pierre, PIERRE);
  X.boite(0, l, 0, 0.5, 0, 0.05, PIERRE, { marque: MARQUES.pierre, sans: 'NB' }); // soubassement
  const COCHERE = [11.7, 13.7], VOLET = [14.6, 16.0];
  const trous = [...FEN.map(([a, b]) => ({ a, b, bas: VB })), { a: PORTE[0], b: PORTE[1], bas: 0, porte: true }, { a: COCHERE[0], b: COCHERE[1], bas: 0, ferme: 'vantail' }, { a: VOLET[0], b: VOLET[1], bas: VB, ferme: 'volet' }].sort((p, q) => p.a - q.a);
  let t = 0;
  for (const { a, b, bas, porte, ferme } of [...trous, { a: l }]) {
    plein(t, a, 0, HAUT);
    if (a >= l) break;
    plein(a, b, VH, HAUT);
    if (bas) plein(a, b, 0, bas);
    // encadrement de pierre
    for (const [x0, x1, y0, y1] of [[a - 0.17, a, bas, VH + 0.2], [b, b + 0.17, bas, VH + 0.2], [a, b, VH, VH + 0.2]]) X.boite(x0, x1, y0, y1, -0.02, 0.07, PIERRE, { sans: 'N' });
    if (bas) X.boite(a - 0.22, b + 0.22, bas - 0.12, bas, -0.1, 0.13, PIERRE, { sans: 'N' });
    if (ferme) {
      const m = (a + b) / 2;
      if (ferme === 'volet') pan(X, a, b, bas, VH, -0.05, MARQUES.volet, 0x5f7a6a);
      else { pan(X, a, m, 0, 2.6, -0.08, MARQUES.vantail, MENUIS); pan(X, m, b, 0, 2.6, -0.08, MARQUES.vantail, MENUIS); pan(X, a, b, 2.6, VH, -0.08, MARQUES.volet, 0x2b4134); X.boite(m - 0.03, m + 0.03, 0, 2.6, -0.08, -0.03, MENUIS); }
      for (const x of [a, b]) X.boite(x - 0.01, x + 0.01, bas, VH, -0.1, 0, PIERRE);
      t = b;
      continue;
    }
    // tableaux, tablette, menuiserie à petits carreaux
    for (const x of [a, b]) D.boite(x - 0.02, x + 0.02, bas, VH, -EP - 0.02, 0.0, 0xcfc2a6);
    D.boite(a, b, VH - 0.02, VH + 0.02, -EP, 0, 0xcfc2a6);
    const f = (x0, x1, y0, y1) => { X.boite(x0, x1, y0, y1, -0.2, -0.13, MENUIS); };
    const hb = porte ? PH : bas;
    f(a, b, VH - 0.07, VH); f(a, b, hb, hb + 0.08); f(a, a + 0.07, hb, VH); f(b - 0.07, b, hb, VH); f((a + b) / 2 - 0.035, (a + b) / 2 + 0.035, hb, VH);
    const nx = 4, ny = porte ? 2 : 6;
    for (let i = 1; i < nx; i++) if (i !== 2) f(a + ((b - a) * i) / nx - 0.012, a + ((b - a) * i) / nx + 0.012, hb, VH);
    for (let j = 1; j < ny; j++) f(a, b, hb + ((VH - hb) * j) / ny - 0.012, hb + ((VH - hb) * j) / ny + 0.012);
    pan(V, a, b, hb, VH, -0.165, MARQUES.vitre);
    if (porte) { // deux vantaux ouverts vers la salle, seuil
      for (const [x, d] of [[a, 1], [b, -1]]) D.boite(x + d * 0.03 - 0.022, x + d * 0.03 + 0.022, 0.02, PH, -EP - 0.66, -EP, 0x4f7360, { marque: MARQUES.vantail });
      X.boite(a - 0.17, b + 0.17, -0.12, 0, -0.1, 0.34, PIERRE); X.boite(a - 0.3, b + 0.3, -0.3, -0.12, -0.1, 0.62, PIERRE);
    } else D.boite(a, b, VB - 0.03, VB, -EP - 0.06, 0, 0x8b6238);
    t = b;
  }
  const fermes = [[0, PORTE[0]], [PORTE[1], l]];
  X.boite(0, l, HAUT - 0.16, HAUT, 0, 0.09, PIERRE, { sans: 'N' }); // bandeau
  X.boite(4.7, 10.7, VH + 0.27, VH + 0.61, 0.0, 0.07, MENUIS, { sans: 'N' });
  { const h = 0.34, L = (h * 1024) / 80; pan(X, 7.7 - L / 2, 7.7 + L / 2, VH + 0.27, VH + 0.27 + h, 0.075, MARQUES.enseigne); }
  // les autres côtés de l'immeuble : crépi nu jusqu'au premier étage
  const autres = [];
  R.pts.forEach((p, i) => {
    const q = R.pts[(i + 1) % R.pts.length], a = local(...p), b = local(...q);
    if (Math.abs(a[1]) < 0.3 && Math.abs(b[1]) < 0.3) return;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 2));
    const s = (b[0] - a[0]) * ((a[1] + b[1]) / 2 - 8) - (b[1] - a[1]) * ((a[0] + b[0]) / 2 - l / 2) > 0; // sens : face vers dehors
    for (let k = 0; k < n; k++) {
      const f = (e) => [a[0] + ((b[0] - a[0]) * e) / n, a[1] + ((b[1] - a[1]) * e) / n], P = f(s ? k + 1 : k), Q = f(s ? k : k + 1);
      for (const [y0, y1] of [[-3, 0], [0, 2.06], [2.06, HAUT]]) X.quad([[P[0], y0, -P[1]], [Q[0], y0, -Q[1]], [Q[0], y1, -Q[1]], [P[0], y1, -P[1]]], MARQUES.crepi, teinte);
    }
    autres.push([p, q]);
  });

  // --- la salle ------------------------------------------------------------------
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) {
    const a = 0.3 + ((FIN - 0.3) * i) / 9, b = 0.3 + ((FIN - 0.3) * (i + 1)) / 9, c = 0.02 + ((LARG - 0.02) * j) / 7, d = 0.02 + ((LARG - 0.02) * (j + 1)) / 7;
    D.quad([[a, 0, -c], [b, 0, -c], [b, 0, -d], [a, 0, -d]], MARQUES.plancher);
    if (c < 0.3) { if (d > EP) D.quad([[a, PLAF, -d], [b, PLAF, -d], [b, PLAF, -EP], [a, PLAF, -EP]], MARQUES.solives, 0xffffff, 1.45); } else D.quad([[a, PLAF, -d], [b, PLAF, -d], [b, PLAF, -c], [a, PLAF, -c]], MARQUES.solives, 0xffffff, 1.45);
  }
  // plafond à la française : deux poutres maîtresses, solives serrées
  for (const u of [4.72, 7.72]) D.boite(u - 0.14, u + 0.14, PLAF - 0.34, PLAF, -LARG, -EP, 0x7a5433, { marque: MARQUES.chene, sans: 'HNS', k: 1.2 });
  for (let w = 0.75; w < LARG; w += 0.62) D.boite(0.3, FIN, PLAF - 0.13, PLAF, -w - 0.05, -w + 0.05, 0x8f6840, { marque: MARQUES.chene, sans: 'HEO', k: 1.25 });
  const mur = (a, b, y1 = PLAF) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 1.3); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], P = p(i), Q = p(i + 1), c = (y1 * j) / 3, d = (y1 * (j + 1)) / 3; D.quad([[P[0], c, -P[1]], [Q[0], c, -Q[1]], [Q[0], d, -Q[1]], [P[0], d, -P[1]]], MARQUES.enduit); } };
  mur([FIN, LARG], [FIN, 0]); mur([0.3, LARG], [FIN, LARG]); mur([0.3, 0], [0.3, LARG]);
  D.boite(0.3, 0.33, 0, 0.14, -LARG, -EP, 0x6b4a2c); D.boite(0.3, FIN, 0, 0.14, -LARG, -LARG + 0.03, 0x6b4a2c); // plinthes
  // LA SOUPENTE : plancher, garde-corps, échelle, paillasse
  D.boite(0.3, FIN, SOUP.y - 0.06, SOUP.y, -LARG, -SOUP.w, 0xa07a4e, { marque: MARQUES.chene, sans: 'N' });
  D.boite(0.3, FIN, SOUP.y - 0.24, SOUP.y - 0.06, -SOUP.w - 0.14, -SOUP.w, 0x7a5433, { marque: MARQUES.chene });
  for (let u = 1.2; u < FIN; u += 1.35) D.boite(u - 0.05, u + 0.05, SOUP.y - 0.2, SOUP.y - 0.06, -LARG, -SOUP.w - 0.14, 0x7a5433, { marque: MARQUES.chene, sans: 'HNS' });
  for (const u of [0.42, 4.75, 7.75, FIN - 0.12]) D.boite(u - 0.07, u + 0.07, 0, SOUP.y - 0.24, -SOUP.w - 0.14, -SOUP.w, 0x7a5433, { marque: MARQUES.chene, sans: 'HB' });
  for (let u = 0.45; u < FIN; u += 0.16) if (u < 4.95 || u > 5.6) D.boite(u - 0.014, u + 0.014, SOUP.y, SOUP.y + 0.82, -SOUP.w - 0.06, -SOUP.w - 0.03, 0x8b6238, { sans: 'HB' });
  for (const [a, b] of [[0.3, 4.98], [5.6, FIN]]) D.boite(a, b, SOUP.y + 0.82, SOUP.y + 0.88, -SOUP.w - 0.08, -SOUP.w - 0.01, 0x7a5433, { marque: MARQUES.chene });
  for (const u of [5.04, 5.52]) D.boite(u - 0.025, u + 0.025, 0, SOUP.y + 0.9, 0, 0.06, 0x8b6238, { F: new THREE.Matrix4().makeTranslation(0, 0, -SOUP.w + 0.42).multiply(new THREE.Matrix4().makeRotationX(-0.17)), marque: MARQUES.chene });
  for (let i = 1; i < 8; i++) D.boite(5.04, 5.52, i * 0.29 - 0.015, i * 0.29 + 0.015, 0.01, 0.05, 0x9c7446, { F: new THREE.Matrix4().makeTranslation(0, 0, -SOUP.w + 0.42).multiply(new THREE.Matrix4().makeRotationX(-0.17)) });
  D.boite(8.2, 10.2, SOUP.y, SOUP.y + 0.32, -LARG + 0.1, -LARG + 1.1, 0x6b4a2c); D.boite(8.25, 10.15, SOUP.y + 0.32, SOUP.y + 0.5, -LARG + 0.12, -LARG + 1.08, 0xe5dcc6); D.boite(8.25, 9.5, SOUP.y + 0.5, SOUP.y + 0.55, -LARG + 0.1, -LARG + 1.12, 0x7c1f33);

  for (const [u, w] of METIERS) bati(D, u, w);

  // le long du mur ouest : cartels, mises en carte (le registre des tisseurs est à part)
  const surOuest = (w, k, y, d) => [0.3 + d, y, -(w + k)]; // (vu de la salle, on lit de la rue vers le fond)
  const cadre = (w, y, lw, h, marque, bois = 0x5a3c22) => {
    const g = (e, d, m, c, k) => D.quad([surOuest(w, -lw / 2 - e, y - h / 2 - e, d), surOuest(w, lw / 2 + e, y - h / 2 - e, d), surOuest(w, lw / 2 + e, y + h / 2 + e, d), surOuest(w, -lw / 2 - e, y + h / 2 + e, d)], m, c, k);
    g(0.045, 0.025, MARQUES.blanc, bois, 1); g(0, 0.032, marque, 0xffffff, 1.35);
  };
  ['cartel0', 'cartel1', 'cartel2'].forEach((m, i) => cadre(1.44 + i * 0.98, 1.72, 0.72, 0.95, MARQUES[m]));
  cadre(1.9, 2.85, 0.86, 0.86, MARQUES.carte0); cadre(3.0, 2.85, 0.86, 0.86, MARQUES.carte1);
  // étagère d'écheveaux (mur est), casiers, coffre, rouet à canettes, poêle
  D.boite(FIN - 0.34, FIN, 0.05, 2.02, -7.7, -6.1, 0x5a3c22, { marque: MARQUES.chene });
  D.quad([[FIN - 0.345, 0.15, -7.62], [FIN - 0.345, 0.15, -6.18], [FIN - 0.345, 1.92, -6.18], [FIN - 0.345, 1.92, -7.62]], MARQUES.tarif, 0xffffff, 1.5);
  D.boite(5.6, 7.2, 0.72, 0.78, -7.75, -7.0, 0x9c7446, { marque: MARQUES.chene }); for (const u of [5.65, 7.08]) for (const w of [7.05, 7.62]) D.boite(u, u + 0.07, 0, 0.72, -w - 0.07, -w, 0x6b4a2c, { sans: 'HB' });
  const ROUET = [6.05, 1.18, -7.38]; // la roue qui remplit les canettes
  D.geo(new THREE.TorusGeometry(0.36, 0.022, 6, 24).translate(...ROUET), 0x8b6238);
  for (let i = 0; i < 8; i++) D.geo(new THREE.CylinderGeometry(0.009, 0.009, 0.7, 5).rotateZ((i * Math.PI) / 8).translate(...ROUET), 0xa87c4c);
  D.boite(ROUET[0] - 0.03, ROUET[0] + 0.03, 0.78, 1.2, ROUET[2] - 0.09, ROUET[2] - 0.05, 0x6b4a2c); D.boite(ROUET[0] - 0.45, 7.05, 0.78, 0.83, ROUET[2] - 0.1, ROUET[2] + 0.06, 0x7a5433);
  const COUL = [0x7c1f33, 0xc79a3a, 0x1f4167, 0x1f5344, 0xe6dcc4, 0x8a3f6b];
  for (let i = 0; i < 9; i++) D.geo(new THREE.CylinderGeometry(0.022, 0.028, 0.13, 8).translate(6.6 + (i % 3) * 0.13, 0.9, -7.2 - Math.floor(i / 3) * 0.13), COUL[(i * 5) % 6]);
  D.geo(new THREE.CylinderGeometry(0.24, 0.27, 0.8, 14).translate(9.7, 0.5, -7.5), 0x2a2a2c); D.geo(new THREE.CylinderGeometry(0.29, 0.29, 0.04, 14).translate(9.7, 0.92, -7.5), 0x38383b); D.geo(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 8).translate(9.7, 1.58, -7.62), 0x2a2a2c); D.quad([[9.6, 0.3, -7.235], [9.8, 0.3, -7.235], [9.8, 0.46, -7.235], [9.6, 0.46, -7.235]], MARQUES.blanc, 0xff8a3a, 2.4);
  // L'OURDISSOIR : la grande cage tournante où l'on enroule, fil à fil, la chaîne à monter
  const [ou, ow] = OURD, tour = (r, y, e, c) => D.geo(new THREE.TorusGeometry(r, e, 5, 20).rotateX(Math.PI / 2).translate(ou, y, -ow), c);
  D.boite(ou - 0.035, ou + 0.035, 0, 2.2, -ow - 0.035, -ow + 0.035, 0x6b4a2c, { marque: MARQUES.chene });
  for (const c of [[0.72, 0.05], [0.05, 0.72]]) D.boite(ou - c[0], ou + c[0], 0, 0.09, -ow - c[1], -ow + c[1], 0x6b4a2c, { marque: MARQUES.chene });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
    D.boite(ou + x - 0.02, ou + x + 0.02, 0.2, 2.06, -ow + z - 0.02, -ow + z + 0.02, 0xa07a4e, { marque: MARQUES.chene });
    for (const y of [0.3, 1.95]) D.geo(new THREE.BoxGeometry(0.62, 0.035, 0.03).translate(0.31, 0, 0).rotateY(a).translate(ou, y, -ow), 0x8b6238);
  }
  for (const y of [0.22, 2.04]) tour(0.62, y, 0.018, 0x8b6238);
  [[0.52, 0xe9dfc6], [0.8, 0xe9dfc6], [1.08, 0x9c2f43], [1.36, 0xe9dfc6], [1.64, 0xd9b45c]].forEach(([y, c]) => D.geo(new THREE.CylinderGeometry(0.648, 0.648, 0.13, 20, 1, true).rotateZ(0.05).translate(ou, y, -ow), c));
  // coffre à rouleaux de soie sous la première fenêtre
  D.boite(0.75, 2.25, 0, 0.42, -EP - 0.62, -EP - 0.08, 0x6b4a2c, { marque: MARQUES.chene });
  [[0, 0x7c1f33], [1, 0x1f4167], [2, 0xd9ab4a], [3, 0x1f5344]].forEach(([i, c]) => D.geo(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10).rotateX(Math.PI / 2).translate(0.98 + i * 0.35, 0.475, -EP - 0.35), c));
  // lampes à huile (le « chelu ») : abat-jour de tôle
  for (const [a, b, c] of lampes) {
    D.geo(new THREE.CylinderGeometry(0.05, 0.17, 0.12, 14, 1, true).translate(a, b + 0.06, -c), 0x3a3a34); D.geo(new THREE.SphereGeometry(0.045, 8, 6).translate(a, b, -c), 0xffffff);
    D.boite(a - 0.005, a + 0.005, b + 0.12, c > SOUP.w ? SOUP.y - 0.06 : PLAF, -c - 0.005, -c + 0.005, 0x15110d, { sans: 'HB' });
  }

  // --- matériaux et maillages -----------------------------------------------------
  const atlas = dessinerAtlas(ctx.detail === 'bas' ? 1024 : 2048);
  const sansNeige = (m) => { m.defines = { ...m.defines, NO_SNOW: '' }; return m; };
  const mDedans = sansNeige(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }));
  const mDehors = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
  mDehors.userData.leger = true;
  const mVitre = sansNeige(new THREE.MeshLambertMaterial({ map: atlas, transparent: true, opacity: 0.24, depthWrite: false }));
  const salle = new THREE.Group(); salle.name = 'canut-salle';
  const gD = D.fin(), gX = X.fin(), gV = V.fin();
  const dedans = new THREE.Mesh(gD, mDedans), dehors = new THREE.Mesh(gX, mDehors), vitres = new THREE.Mesh(gV, mVitre);
  for (const [m, n] of [[dedans, 'canut-dedans'], [dehors, 'canut-facade'], [vitres, 'canut-vitres']]) { m.name = n; m.userData.noCull = true; m.userData.noTile = true; }
  dehors.castShadow = dehors.receiveShadow = true;
  dedans.userData.noShadow = vitres.userData.noShadow = true;
  salle.add(dedans);
  G.add(salle, dehors, vitres);
  const metiers = creerMetiers(salle, METIERS, { atlas });

  // LE CASIER AUX SOIES (fond de la salle) et LE REGISTRE (mur ouest) : une seule toile
  const tab = document.createElement('canvas'); tab.width = 1024; tab.height = 512;
  const tt = new THREE.CanvasTexture(tab); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 4;
  const TB = [], UVB = [];
  const quadT = (P, u0, v0, u1, v1) => { const T4 = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; for (const i of [0, 1, 2, 0, 2, 3]) { TB.push(...P[i]); UVB.push(...T4[i]); } };
  const ZF = -LARG + 0.05;
  for (let i = 0; i < 5; i++) { // cinq étoffes pendues, un peu ondulées
    const u0 = 0.75 + i * 0.78, n = 6;
    for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, z = (e) => ZF + 0.05 + 0.03 * Math.sin(e * 11 + i); quadT([[u0 + a * 0.68, 0.72, z(a)], [u0 + b * 0.68, 0.72, z(b)], [u0 + b * 0.68, 1.86, z(b)], [u0 + a * 0.68, 1.86, z(a)]], (i + a) / 8, 0.02, (i + b) / 8, 0.98); }
  }
  quadT([[0.36, 0.72, -4.5], [0.36, 0.72, -5.45], [0.36, 2.0, -5.45], [0.36, 2.0, -4.5]], 0.631, 0.005, 0.999, 0.995);
  const gT = new THREE.BufferGeometry(); gT.setAttribute('position', new THREE.Float32BufferAttribute(TB, 3)); gT.setAttribute('uv', new THREE.Float32BufferAttribute(UVB, 2));
  const mTab = sansNeige(new THREE.MeshBasicMaterial({ map: tt, side: THREE.DoubleSide }));
  const tableaux = new THREE.Mesh(gT, mTab); tableaux.name = 'canut-tableaux'; tableaux.userData.noShadow = tableaux.userData.noCull = tableaux.userData.noTile = true;
  salle.add(tableaux);
  const tringle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 4.1, 6).rotateZ(Math.PI / 2).translate(2.65, 1.88, ZF + 0.05), new THREE.MeshBasicMaterial({ color: 0x5a4a30 }));
  tringle.userData.noShadow = true; salle.add(tringle);
  function peindreTableaux({ cm = 0, top = [] } = {}) {
    const g = tab.getContext('2d');
    g.fillStyle = '#2a1d12'; g.fillRect(0, 0, 1024, 512);
    PALIERS.forEach((p, i) => {
      g.save(); g.beginPath(); g.rect(i * 128 + 3, 0, 122, 512); g.clip(); g.translate(i * 128, 0);
      const ok = cm >= p.cm;
      g.fillStyle = g.createPattern(toile(i + 1), 'repeat'); g.save(); g.scale(0.5, 0.5); g.fillRect(0, 0, 256, 1024); g.restore();
      if (!ok) { g.fillStyle = 'rgba(214,204,184,0.68)'; g.fillRect(0, 0, 128, 512); }
      g.fillStyle = ok ? 'rgba(20,12,6,0.78)' : 'rgba(60,44,28,0.85)'; g.fillRect(8, 418, 112, 72);
      g.textAlign = 'center'; g.fillStyle = '#f3e3b4'; g.font = '700 30px Georgia, serif'; g.fillText(`${enMetres(p.cm)} m`, 64, 452, 104); g.font = 'italic 17px Georgia, serif'; g.fillText(ok ? 'à toi' : 'à tisser', 64, 476, 104);
      g.restore();
    });
    // registre des tisseurs
    g.fillStyle = '#20261f'; g.fillRect(646, 0, 378, 512); g.strokeStyle = '#8b6238'; g.lineWidth = 14; g.strokeRect(652, 6, 366, 500);
    g.textAlign = 'center'; g.fillStyle = '#ecd79a'; g.font = 'italic 700 30px Georgia, serif'; g.fillText('Le livre des tisseurs', 835, 56, 330);
    g.fillRect(740, 70, 190, 2);
    g.font = '24px Georgia, serif';
    if (!top.length) { g.fillStyle = '#cfc7ae'; g.fillText('Personne encore.', 835, 130, 320); g.fillText('La première ligne est pour toi.', 835, 164, 320); }
    top.slice(0, 9).forEach((r, i) => { const y = 112 + i * 42; g.fillStyle = i ? '#e9e2cb' : '#f3cf6e'; g.textAlign = 'left'; g.fillText(`${i + 1}. ${r.name}`, 676, y, 210); g.textAlign = 'right'; g.fillText(`${enMetres(r.cm)} m`, 1000, y, 110); });
    tt.needsUpdate = true;
  }
  peindreTableaux();

  // --- Joannès, assis à son métier --------------------------------------------------
  const [ju, jw] = METIERS[0];
  const h = buildHuman({ shirt: 0x5c6470, pants: 0x3a3128, hair: 0x9a958c, fem: false, veste: false, barbe: true, style: 'casquette', seated: true }).group;
  h.position.set(ju, 0, -(jw - 0.42)); // face au métier (−z du groupe = +w)
  salle.add(h);
  const corps = () => h.userData.avatar?.group ?? null;
  swapForAvatar(ctx, h, 'male_adult_05', { interieur: true, seated: true, pret: (a) => mettreFoulard(a, 5) });
  donnerVisage(ctx, 'canut', corps);
  mettreFoulard({ group: h }, 5);
  for (const [a, b, c] of lampes) { const s = makeGlowSprite(0xffb765, 0.6, 0.42); s.position.set(a, b, -c); salle.add(s); }

  // --- obstacles ---------------------------------------------------------------------
  const seg = (a, b, y0, y1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let i = 0; i < n; i++) {
      const p = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [ax, az] = p(i), [bx, bz] = p(i + 1);
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: R.sol + y0, maxY: R.sol + y1, seg: [ax, az, bx, bz], noClimb: true });
    }
  };
  for (const [a, b] of fermes) seg(monde(a, EP / 2), monde(b, EP / 2), -4, HAUT);
  for (const [p, q] of autres) seg(p, q, -4, HAUT);
  seg(monde(0.15, 0.2), monde(0.15, LARG), -0.5, HAUT); seg(monde(0.15, LARG + 0.15), monde(FIN, LARG + 0.15), -0.5, HAUT); seg(monde(FIN + 0.15, 0.2), monde(FIN + 0.15, LARG), -0.5, HAUT);
  const cap = Math.atan2(-U[0], -U[1]);
  const bloc = (ua, ub, wa, wb, haut, y0 = 0) => {
    const [cx, cz] = monde((ua + ub) / 2, (wa + wb) / 2), hl = (ub - ua) / 2, hw = (wb - wa) / 2;
    const ex = Math.abs(U[0]) * hl + Math.abs(W[0]) * hw, ez = Math.abs(U[1]) * hl + Math.abs(W[1]) * hw;
    ctx.colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: R.sol + y0, maxY: R.sol + haut, obb: [cx, cz, cap, hl, hw], noClimb: true });
  };
  for (const [u, w] of METIERS) { bloc(u - 1.12, u + 1.12, w, w + 2.62, 3.1); bloc(u - 0.78, u + 0.78, w - 0.64, w - 0.26, 0.9); }
  bloc(0.3, FIN, SOUP.w - 0.02, LARG, SOUP.y + 0.9, SOUP.y - 0.24); // (la soupente se regarde, on n'y monte pas)
  bloc(OURD[0] - 0.62, OURD[0] + 0.62, OURD[1] - 0.62, OURD[1] + 0.62, 2.1); bloc(5.6, 7.2, 7.0, 7.75, 0.8); bloc(9.4, 10.0, 7.2, 7.8, 1); bloc(FIN - 0.36, FIN, 6.1, 7.7, 2); bloc(0.75, 2.25, EP + 0.08, EP + 0.62, 0.55); bloc(5.0, 5.56, SOUP.w - 0.45, SOUP.w, 2);
  // sol plat pour qui a les pieds à ce niveau
  const emprise = [[0.05, -0.02], [FIN + 0.1, -0.02], [FIN + 0.1, LARG + 0.1], [0.05, LARG + 0.1]].map(([a, b]) => monde(a, b));
  const seuil = [[PORTE[0] - 0.3, -0.62], [PORTE[1] + 0.3, -0.62], [PORTE[1] + 0.3, 0], [PORTE[0] - 0.3, 0]].map(([a, b]) => monde(a, b));
  const tous = [...emprise, ...seuil], bx = [Math.min(...tous.map((p) => p[0])), Math.max(...tous.map((p) => p[0])), Math.min(...tous.map((p) => p[1])), Math.max(...tous.map((p) => p[1]))];
  const ici = (x, z) => x > bx[0] && x < bx[1] && z > bx[2] && z < bx[3] && dedansPoly(emprise, x, z);
  const avant = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    if (x > bx[0] && x < bx[1] && z > bx[2] && z < bx[3] && (ctx.solY == null || (ctx.solY > R.sol - 1.2 && ctx.solY < R.sol + HAUT))) {
      if (dedansPoly(emprise, x, z)) return R.sol;
      if (dedansPoly(seuil, x, z)) return Math.max(avant(x, z), R.sol - (local(x, z)[1] < -0.34 ? 0.12 : 0));
    }
    return avant(x, z);
  };

  // --- jeu -----------------------------------------------------------------------------
  const dansSalle = (p) => p.y > R.sol - 1 && p.y < R.sol + HAUT - 0.4 && ici(p.x, p.z);
  const [px, pz] = monde((PORTE[0] + PORTE[1]) / 2, -1.2);
  ctx.pois?.push({ id: 'atelier-canuts', nom: 'L’atelier de Joannès, canut', emoji: '🪡', x: px, z: pz });
  const quand = () => { const p = ctx.playerPos?.(); return !!p && dansSalle(p) && !api.tisse; };
  const point = (u, w, y, r, label, action) => { const [x, z] = monde(u, w); const it = { x, z, y: R.sol + y, r, label, when: quand, action }; ctx.interactables.push(it); return it; };
  let cause = false;
  const dire = (q) => { // Joannès parle sans ouvrir de dialogue (pendant qu'on tisse, à l'entrée)
    if (q.voix) audio.chargerVoix(q.voix).then(() => { if (!audio.voix(q.voix)) return; ctx.visages.canut?.().then((v) => { v.montrer(); v.exprimer(q.mine); v.parler(audio.signalVoix()); setTimeout(() => { v.parler(null); v.exprimer('neutre'); }, 9000); }).catch(() => {}); });
    return q;
  };
  point(ju - 1.0, 1.15, 1.35, 1.9, 'E — Causer avec Joannès', () => {
    cause = true; metiers.repos(0);
    const fin = () => { cause = false; };
    if (ctx.talkTo?.('canut', { title: 'Le Père Joannès, maître canut', emoji: '🪡', timbre: 'conducteur', salut: () => replique('bonjour'), fallback: () => replique('histoire').texte, fin })) return;
    const q = dire(replique(Math.random() < 0.4 ? 'bonjour' : 'histoire'));
    notify?.(`🪡 « ${q.texte} »`, 9000);
    setTimeout(fin, 7000);
  });
  const api = {
    G, salle, monde, local, sol: R.sol, metiers, dansSalle, dire, replique, corps, peindreTableaux, tisse: false, histoires: REPLIQUES.histoire.length,
    // la place du tisseur, pour ui/tissage.js
    place: { u: METIERS[1][0], w: METIERS[1][1] - 0.42, cap: Math.atan2(-W[0], -W[1]), k: 1 },
    points: { metier: point(METIERS[1][0], 1.1, 1.0, 1.7, 'E — S’asseoir au métier et tisser', () => ctx.canut.tisser?.()), casier: point(2.65, 7.1, 1.4, 2.2, 'E — Les soies : choisir ton foulard', () => ctx.canut.casier?.()) },
    triangles: (gD.attributes.position.count + gX.attributes.position.count + gV.attributes.position.count) / 3,
  };

  const jour = new THREE.Color(1, 0.985, 0.95), nuit = new THREE.Color(0.8, 0.6, 0.42), nuitV = new THREE.Color(0x55606e), C = new THREE.Color();
  const D4 = tempo(6); // la cadence de Joannès
  let etait = false, temps = 0, suivant = 0, cadence = 0, yaw = 0, salue = 0;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const d = Math.hypot(p.x - monde(5.5, 3)[0], p.z - monde(5.5, 3)[1]), n = ctx.env?.night ?? 0;
    salle.visible = d < VU && !ctx.inHiFi && Math.abs(p.y - R.sol) < 60;
    C.copy(jour).lerp(nuit, Math.min(1, n * 1.2));
    mDedans.color.copy(C); mTab.color.copy(C); for (const m of metiers.matieres) m.color.copy(C);
    mVitre.opacity = salle.visible ? 0.24 + 0.76 * Math.min(1, Math.max(0, (d - VU + 14) / 12)) : 1;
    mVitre.color.setHex(0xffffff).lerp(nuitV, Math.min(1, n)); mVitre.emissive.setHex(n > 0.3 && !salle.visible ? 0x7a4d22 : 0);
    const dans = dansSalle(p);
    ctx.sousAtelier = dans; // ni pluie ni neige (basilique.js le combine)
    if (dans && !etait && performance.now() - salue > 60000 && !api.tisse) { salue = performance.now(); notify?.('🪡 L’atelier du Père Joannès. Bis, tan, claque, pan…'); }
    etait = dans;
    if (!salle.visible) return;
    // Joannès tisse ; il s'arrête et se tourne vers toi quand on lui parle
    const g = corps();
    let vise = 0;
    if (cause) { const [a, b] = local(p.x, p.z); vise = Math.atan2(-(a - ju), b - (jw - 0.42)); vise = Math.max(-1.9, Math.min(1.9, vise)); }
    yaw += (vise - yaw) * (1 - Math.exp(-dt * 5));
    (g ?? h).rotation.y = yaw;
    if (!cause) {
      temps += dt;
      if (temps > suivant) {
        // il souffle une seconde ou deux tous les seize coups
        const k = cadence++ % 4, pause = cadence % 64 === 0;
        if (d < 34) { metiers.geste(0, k); if (d < 16 && !api.tisse) audio.metier?.(k, 0.5 * Math.max(0, 1 - d / 16) * (dans ? 1 : 0.4), 0.25); }
        suivant = temps + D4 + (pause ? 2.4 : 0);
      }
    }
    if (g) {
      if (cause || Math.abs(yaw) > 0.15) g.userData.mains = null;
      else { const m = metiers.mains(0), z = (q) => -(q + 0.42); g.userData.mains = { l: [m.g[0], m.g[1], z(m.g[2]), 0, -0.3, -0.95, 1, 0, 0], r: [m.d[0], m.d[1], z(m.d[2]), -0.25, 0, -0.97, 0, 1, 0] }; }
    }
    metiers.maj(Math.min(dt, 0.1));
  });
  return api;
}
