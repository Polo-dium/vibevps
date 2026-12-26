// LES SALLES DU FORT (24/12/2026) — bâties à la demande, une par image (world/fort/index.js). Chaque
// fonction rend { mesh, enseignes, mat, extra? }. Plan et cotes : plan.js. Tout est inventé.
import { ombresObjets } from './objets.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Coque, matiereFort, M, teinte as O_teinte } from './bati.js';
import { T, CHAUD, NEUTRE, FROID } from './outils.js';
import { AX, CZ, YA, YB, YR, SALLES, PLACE, RADOME, SOMMET } from './plan.js';

const finir = (C, E, mat, nom, extra = {}) => ({ mesh: C.fin(mat, `fort-${nom}`), enseignes: E.fin(`fort-${nom}-signes`), mat, coque: C, ...extra });
const arc = (a, haut, cle, n = 14) => { // piédroits puis anse de panier, de −a à +a
  const p = [[-a, 0], [-a, haut * 0.5], [-a, haut]];
  for (let i = 1; i < n; i++) { const t = Math.PI * (1 - i / n); p.push([Math.cos(t) * a, haut + Math.sin(t) * (cle - haut)]); }
  p.push([a, haut], [a, haut * 0.5], [a, 0]);
  return p;
};
// ferme l'écart entre une baie rectangulaire (2·l × h) et la voûte qui y débouche ; s : côté regardé
function tympan(C, axe, p, centre, y, prof, l, h, s, mat = M.beton, c = T.beton) {
  const N = prof.length, P = (a, hh) => (axe === 'x' ? [p, y + hh, centre + a] : [centre + a, y + hh, p]), n = axe === 'x' ? [s, 0, 0] : [0, 0, s];
  const col = O_teinte(c), quad = (a, b, d, e) => { const v = [a, b, d, e].map(([u, w]) => C.v(P(u, w), n, [u, w], mat, col)), dir = (axe === 'z') === (s > 0); if (dir) C.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else C.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); };
  for (let i = 0; i + 1 < N; i++) { const [a0, h0] = prof[i], [a1, h1] = prof[i + 1]; if (a1 - a0 > 1e-3) quad([a0, h0], [a1, h1], [a1, h + 0.05], [a0, h + 0.05]); }
  if (l > -prof[0][0]) { quad([-l, 0], [prof[0][0], 0], [prof[0][0], h + 0.05], [-l, h + 0.05]); quad([prof[N - 1][0], 0], [l, 0], [l, h + 0.05], [prof[N - 1][0], h + 0.05]); }
}
const ligneSol = (C, x0, x1, z0, z1, y, c) => C.plan([x0, y, z1], [x1 - x0, 0, 0], [0, 0, -(z1 - z0)], M.uni, c, { pas: 2.4 });

// ---------- NIVEAU HAUT : portail, poste de garde, tunnel d'accès
export function haut(ctx, O, E) {
  const { portail: P, garde: G, acces: A } = SALLES, h = 6.4, y = YA;
  const L = [];
  for (let x = P.x0 + 6; x < A.x1; x += 5) if (x < G.x0 - 1 || x > G.x1 + 1) L.push({ x, y: y + h - 0.3, z: CZ, c: CHAUD, i: 13 });
  const pl = O.plafonniers({ x0: G.x0 + 1, x1: G.x1 - 1, z0: G.z0, z1: G.z1, y: y + h - 0.35, nx: 4, nz: 3, demi: [1.2, 0.12], c: NEUTRE, i: 15 });
  L.push(...pl.lampes);
  const C = new Coque({ lampes: L, amb: [0.085, 0.085, 0.09], plans: [[1, y, 1], [2, CZ - 5, 1]] });
  const mat = matiereFort({ grille: { o: [P.x0 + 6, CZ], pas: [5, 1e3], demi: [1.1, 0.14] }, plafond: y + h - 0.3, boite: [P.x0, A.x1, G.z0, G.z1], couleur: CHAUD.map((v) => v * 3), mur: [0.12, 0.11, 0.10] });
  const prof = arc(5, 3.7, h);
  for (const S of [P, A]) {
    const x0 = S === P ? S.x0 - 1.4 : S.x0;
    C.voute('x', CZ, y, prof, x0, S.x1, M.beton, T.beton, { pas: 1.6 });
    for (let x = x0 + 2; x < S.x1; x += 4) C.voute('x', CZ, y, arc(4.86, 3.7, h - 0.14), x - 0.18, x + 0.18, M.tole, T.sombre, { pas: 1 }); // cintres
    for (const s of [-1, 1]) O.bloc(x0, S.x1, y - 1, y + h, CZ + s * 5, CZ + s * 5.7);
    O.bloc(x0, S.x1, y + h - 0.6, y + h + 0.4, CZ - 5, CZ + 5);
  }
  for (const l of L.slice(0, L.length - pl.lampes.length)) { C.pave(l.x - 1.2, l.x + 1.2, y + h - 0.42, y + h - 0.28, CZ - 0.2, CZ + 0.2, M.tole, T.sombre, { sans: '' }); C.plan([l.x - 1.1, y + h - 0.425, CZ - 0.14], [2.2, 0, 0], [0, 0, 0.28], M.lueur, CHAUD.map((v) => v * 3), { pas: 1e9 }); }
  // sol : chaussée cirée, lignes, caniveaux
  C.plan([P.x0 - 1.6, y, CZ + 5], [A.x1 - P.x0 + 1.6, 0, 0], [0, 0, -10], M.cire, T.sol, { pas: 1.5 });
  C.plan([G.x0, y, G.z1], [G.x1 - G.x0, 0, 0], [0, 0, -(G.z1 - CZ - 5)], M.cire, T.sol, { pas: 1.5 });
  for (const s of [-1, 1]) { ligneSol(C, P.x0, G.x0, CZ + s * 4.1 - 0.07, CZ + s * 4.1 + 0.07, y + 0.012, T.jaune); ligneSol(C, G.x1, A.x1, CZ + s * 4.1 - 0.07, CZ + s * 4.1 + 0.07, y + 0.012, T.jaune); }
  for (let x = P.x0 + 2; x < A.x1 - 2; x += 6) ligneSol(C, x, x + 2.6, CZ - 0.07, CZ + 0.07, y + 0.012, 0xcfcfc6);
  // poste de garde : salle rectangulaire, la guérite vitrée au sud
  O.mur(C, 'z+', G.z0, G.x0, G.x1, y, y + h, M.beton, T.beton);
  O.mur(C, 'z-', G.z1, G.x0, G.x1, y, y + h, M.beton, T.beton);
  O.mur(C, 'x+', G.x0, G.z0, G.z1, y, y + h, M.beton, T.beton, { trous: [[CZ - 5, CZ + 5, h]] });
  O.mur(C, 'x-', G.x1, G.z0, G.z1, y, y + h, M.beton, T.beton, { trous: [[CZ - 5, CZ + 5, h]] });
  C.plan([G.x0, y + h, G.z0], [G.x1 - G.x0, 0, 0], [0, 0, G.z1 - G.z0], M.beton, T.clair, { pas: 2 });
  O.bloc(G.x0, G.x1, y + h, y + h + 0.6, G.z0, G.z1);
  pl.dessiner(C, 0.3); tympan(C, 'x', G.x0 + 0.01, CZ, y, prof, 5, h, 1); tympan(C, 'x', G.x1 - 0.01, CZ, y, prof, 5, h, -1);
  { // guérite
    const x0 = -339.5, x1 = -326, z0 = CZ + 6.2, z1 = CZ + 10.9;
    C.pave(x0, x1, y, y + 1.05, z0, z0 + 0.14, M.tole, T.bleu, { pas: 1.4, sans: '' }); C.pave(x1 - 0.14, x1, y, y + 1.05, z0, z1 - 1.6, M.tole, T.bleu, { pas: 1.4, sans: '' });
    C.pave(x0 - 0.1, x1 + 0.1, y + 1.05, y + 1.12, z0 - 0.12, z0 + 0.42, M.bois, T.bois, { sans: '' });
    for (const x of [x0 + 0.05, x0 + 4.5, x0 + 9, x1 - 0.07]) C.pave(x - 0.05, x + 0.05, y + 1.1, y + 3, z0 + 0.02, z0 + 0.12, M.tole, T.noir, { sans: '' });
    C.pave(x0 - 0.2, x1 + 0.2, y + 3, y + 3.3, z0 - 0.25, z1, M.tole, T.bleu, { sans: '', pas: 1.6 });
    O.bloc(x0, x1, y, y + 3.2, z0, z0 + 0.2); O.bloc(x1 - 0.2, x1, y, y + 3.2, z0, z1 - 1.6);
    const I = O.images;
    O.console(C, E, -332, y, z0 + 1.05, 0, 3.4, [I.plan, I.texte, I.radar], 3);
    O.chaise(C, -329.4, y, z0 + 2.3, 0.6, 0x7a3b22);
    O.armoire(C, E, -336.6, y, z1 - 0.5, Math.PI * 0, 5, T.acier);
    E.poser(E.texte('POSTE DE GARDE', { fond: '#1d5f73', w: 640, h: 80 }), [(x0 + x1) / 2, y + 3.15, z0 - 0.262], 0, 5.4, 0.3 * 2);
  }
  // barrière levée, plots, extincteurs, casque et vareuse
  C.pave(-322.3, -321.9, y, y + 1.1, CZ + 4.6, CZ + 5.1, M.tole, T.jaune, { sans: 'B' });
  for (let i = 0; i < 9; i++) C.pave(-322.16, -322.04, y + 1.05 + i * 0.52, y + 1.05 + (i + 1) * 0.52, CZ + 4.5 - i * 0.06, CZ + 4.62 - i * 0.06, M.uni, i % 2 ? 0xe8e8e0 : 0xc8321e, { sans: '' });
  O.bloc(-322.4, -321.8, y, y + 5.6, CZ + 4.2, CZ + 5.1);
  for (const [x, z] of [[-341, CZ - 4.4], [-317, CZ - 4.4], [-317, CZ + 10.2]]) C.tour(x, z, [[0.11, y + 0.7], [0.11, y + 1.2], [0.05, y + 1.3], [0.03, y + 1.4]], M.tole, 0xb3221a, { seg: 10 });
  O.caisse(C, E, -318.6, y, CZ + 9.4, 0.2, 1.5, 0.9, 0.9); O.caisse(C, E, -318.8, y + 0.9, CZ + 9.4, 0.5, 0.9, 0.6, 0.7, T.bleu); O.fut(C, E, -320.6, y, CZ + 10.1); O.fut(C, E, -321.4, y, CZ + 9.8, T.orange);
  // câbles le long de la voûte
  for (const [s, r, c] of [[-1, 0.09, T.orange], [-1, 0.06, T.acier], [1, 0.11, T.acier]]) for (const S of [P, A]) O.tuyau(C, [[S.x0, y + 3.35 - r * 2, CZ + s * (4.86 - r)], [S.x1, y + 3.35 - r * 2, CZ + s * (4.86 - r)]], r, c);
  // écriteaux
  E.poser(E.texte('FORT DES GONES', { encre: '#5e1f1c', w: 900, h: 120, famille: 'Georgia, serif' }), [-329, y + 5.2, CZ - 4.985], Math.PI, 9, 1.2);
  E.poser(E.texte('MONTE-CHARGE →', { encre: '#26323a', w: 520, h: 76 }), [-300, y + 2.6, CZ - 4.99], Math.PI, 3.6, 0.52); E.poser(E.texte('← SORTIE', { encre: '#26323a', w: 360, h: 76 }), [-304, y + 2.6, CZ + 4.99], 0, 2.5, 0.52);
  E.poser(E.texte('IDENTITÉ — BADGE — CAFÉ', { fond: '#e9e3d2', encre: '#1c1c1c', bord: '#b3221a', w: 640, h: 110, sous: 'dans cet ordre' }), [-314.4 - 2, y + 2.7, CZ - 4.4], Math.PI / 2, 2.6, 0.45);
  return finir(C, E, mat, 'haut');
}

// ---------- PUITS DU MONTE-CHARGE (roche, rails, anneaux de lumière qui défilent)
export function puits(ctx, O, E) {
  const S = SALLES.monte, y0 = YB, y1 = YA + 9, L = [];
  for (let y = y0 + 5; y < y1; y += 5.2) for (const x of [S.x0 + 0.5, S.x1 - 0.5]) L.push({ x, y, z: CZ, c: CHAUD, i: 26, libre: true });
  const C = new Coque({ lampes: L, amb: [0.05, 0.05, 0.055], boite: [S.x0, S.x1, y0, y1, S.z0, S.z1] }), mat = matiereFort({ mur: [0.1, 0.09, 0.08], boite: [S.x0, S.x1, S.z0, S.z1] });
  const o = { pas: 2.2 };
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y0, YA, M.roche, T.roche, o); O.mur(C, 'x+', S.x0, S.z0, S.z1, YA, y1, M.roche, T.roche, { ...o, trous: [[CZ - 5, CZ + 5, 6.4]] });
  O.mur(C, 'x-', S.x1, S.z0, S.z1, y0, y1, M.roche, T.roche, { ...o, trous: [[CZ - 6, CZ + 6, 7.6]] });
  O.mur(C, 'z+', S.z0, S.x0, S.x1, y0, y1, M.roche, T.roche, o); O.mur(C, 'z-', S.z1, S.x0, S.x1, y0, y1, M.roche, T.roche, o);
  tympan(C, 'x', S.x0 + 0.01, CZ, YA, arc(5, 3.7, 6.4), 5, 6.4, 1); tympan(C, 'x', S.x1 - 0.01, CZ, YB, arc(6, 3.2, 7.6, 18), 6, 7.6, -1);
  C.plan([S.x0, y1, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, S.z1 - S.z0], M.beton, T.sombre, o); O.bloc(S.x0, S.x1, y1, y1 + 0.5, S.z0, S.z1);
  C.plan([S.x0, y0 - 0.5, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, -(S.z1 - S.z0)], M.beton, T.sombre, o);
  for (const l of L) { C.pave(l.x - 0.12, l.x + 0.12, l.y - 0.1, l.y + 0.1, CZ - (l.y > YA && l.y < YA + 6.4 && l.x < -285 ? 7.6 : 6.4), CZ + (l.y > YA && l.y < YA + 6.4 && l.x < -285 ? -5.4 : 6.4), M.lueur, CHAUD.map((v) => v * 2.6), { sans: '' }); }
  for (const x of [S.x0 + 1.1, S.x1 - 1.1]) for (const s of [-1, 1]) { const z = CZ + s * 7.5; C.pave(x - 0.16, x + 0.16, y0, y1, z - 0.05, z + 0.05, M.tole, T.acier, { pas: 4 }); C.pave(x - 0.05, x + 0.05, y0, y1, z - 0.3 * s, z, M.tole, T.acier, { pas: 4 }); }
  for (let y = y0 + 3; y < y1; y += 5.2) for (const s of [-1, 1]) C.pave(S.x0, S.x1, y, y + 0.22, CZ + s * 7.95 - 0.16, CZ + s * 7.95 + 0.16, M.tole, T.sombre, { sans: '', pas: 4 });
  for (const [n, yy] of [['NIVEAU 0 · LE JOUR', YA + 7.2], ['NIVEAU −31 · LE FORT', YB + 8.6]]) E.poser(E.texte(n, { encre: '#2a211a', w: 640, h: 84 }), [S.x1 - 0.02, yy, CZ], Math.PI / 2, 6, 0.8);
  for (let y = 5; y < 31; y += 5) E.poser(E.texte(`−${y}`, { encre: '#2a211a', w: 160, h: 110 }), [(S.x0 + S.x1) / 2, YA - y, S.z0 + 0.02], Math.PI, 2.2, 1.5);
  return finir(C, E, mat, 'puits');
}
export function plateau(O, E) { // le plateau, dans son repère (centre, y = 0 au plancher)
  const C = new Coque({ lampes: [{ x: 0, y: 7, z: 0, c: CHAUD, i: 46 }], amb: [0.12, 0.12, 0.12] });
  C.pave(-7.9, 7.9, -0.45, 0, -7.2, 7.2, M.grille, 0x6d747a, { sans: '', pas: 1.8 });
  for (const [x0, x1, z0, z1] of [[-7.9, 7.9, -7.2, -6.75], [-7.9, 7.9, 6.75, 7.2]]) { const n = 30; for (let i = 0; i < n; i++) C.plan([x0 + ((x1 - x0) * i) / n, 0.012, z1], [(x1 - x0) / n, 0, 0], [0, 0, -(z1 - z0)], M.uni, i % 2 ? T.jaune : T.noir, { pas: 1e9 }); }
  for (const s of [-1, 1]) { for (let x = -7.6; x <= 7.7; x += 1.9) C.tube([x, 0, s * 7.05], [x, 1.1, s * 7.05], 0.035, M.tole, T.jaune, 6); for (const h of [1.1, 0.6]) C.tube([-7.6, h, s * 7.05], [7.7, h, s * 7.05], 0.035, M.tole, T.jaune, 6); }
  C.pave(3.4, 3.9, 0, 1.15, 6.2, 6.6, M.tole, T.orange, { sans: 'B' }); C.plan([3.45, 1.02, 6.19], [0.4, 0, 0], [0, 0, 0.001], M.uni, T.noir);
  for (const [a, c] of [[3.55, [0.2, 1.6, 0.6]], [3.72, [1.7, 0.2, 0.1]]]) C.geo(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 12).rotateX(Math.PI / 2).translate(a, 0.95, 6.18), M.lueur, c);
  return C.fin(matiereFort({ mur: [0.1, 0.09, 0.08] }), 'fort-plateau');
}

// ---------- GRANDE GALERIE
export function galerie(ctx, O, E) {
  const S = SALLES.galerie, y = YB, pl = O.plafonniers({ x0: S.x0, x1: S.x1, z0: CZ - 4, z1: CZ + 4, y: y + 6.5, nx: 10, nz: 2, demi: [1.5, 0.1], c: NEUTRE, i: 15 });
  const C = new Coque({ lampes: pl.lampes, amb: [0.075, 0.08, 0.085], plans: [[1, y, 1], [2, CZ - 6, 1], [2, CZ + 6, -1]] }), mat = matiereFort({ ...pl.reflet, mur: [0.13, 0.12, 0.10] });
  const x1 = S.x1 + 0.6;
  const p = arc(6, 3.2, 7.6, 18), bas = p.slice(0, 3), ht = p.slice(2, -2), dr = p.slice(-3);
  C.voute('x', CZ, y, ht, S.x0, x1, M.roche, T.roche, { pas: 1.6 }); C.voute('x', CZ, y, bas, S.x0, x1, M.beton, T.clair, { pas: 1.8 }); C.voute('x', CZ, y, dr, S.x0, x1, M.beton, T.clair, { pas: 1.8 });
  for (const s of [-1, 1]) { O.bloc(S.x0, x1, y - 1, y + 5, CZ + s * 6, CZ + s * 6.8); C.pave(S.x0, x1, y + 3.1, y + 3.34, CZ + s * 5.86 - 0.16, CZ + s * 5.86 + 0.16, M.beton, T.beton, { sans: '', pas: 2 }); }
  O.bloc(S.x0, x1, y + 7.2, y + 8, CZ - 6, CZ + 6);
  for (let x = S.x0 + 3; x < x1; x += 6.3) C.voute('x', CZ, y, arc(5.8, 3.3, 7.3, 18), x - 0.16, x + 0.16, M.tole, T.sombre, { pas: 1 });
  C.plan([S.x0, y, CZ + 6], [x1 - S.x0, 0, 0], [0, 0, -12], M.cire, T.sol, { pas: 1.4 });
  for (const s of [-1, 1]) { ligneSol(C, S.x0, x1, CZ + s * 3.6 - 0.08, CZ + s * 3.6 + 0.08, y + 0.012, T.jaune); ligneSol(C, S.x0, x1, CZ + s * 4.75 - 0.75, CZ + s * 4.75 + 0.75, y + 0.010, s > 0 ? T.bleu : T.orange); }
  for (let x = S.x0 + 3; x < x1 - 2; x += 6) ligneSol(C, x, x + 2.4, CZ - 0.07, CZ + 0.07, y + 0.012, 0xcfcfc6);
  pl.dessiner(C, 0.8);
  // réseaux : grosse gaine d'air, eau, électricité
  O.tuyau(C, [[S.x0, y + 5.55, CZ - 4.0], [x1, y + 5.55, CZ - 4.0]], 0.42, 0x9aa1a6, { seg: 14 }); for (let x = S.x0 + 2; x < x1; x += 3.1) O.tuyau(C, [[x, y + 5.55, CZ - 4.0], [x + 0.08, y + 5.55, CZ - 4.0]], 0.45, T.acier, { seg: 14 });
  for (const [z, yy, r, c] of [[5.35, 4.3, 0.13, T.orange], [5.15, 4.66, 0.1, T.bleu], [4.85, 4.98, 0.08, T.vert], [-5.55, 3.75, 0.07, T.jaune]]) O.tuyau(C, [[S.x0, y + yy, CZ + z], [x1, y + yy, CZ + z]], r, c);
  for (let x = S.x0 + 1.5; x < x1; x += 4) C.pave(x, x + 0.06, y + 3.34, y + 5.1, CZ + 5.1, CZ + 5.7, M.tole, T.sombre, { sans: '' });
  // le long des murs : casiers, caisses, extincteurs, fresque des bâtisseurs
  O.armoire(C, E, -262, y, CZ - 5.9, Math.PI, 6); O.caisse(C, E, -254.5, y, CZ + 5.2, 0, 1.8, 1, 1); O.caisse(C, E, -252.4, y, CZ + 5.25, 0.08, 1.2, 0.7, 0.9, T.bleu); O.caisse(C, E, -254.3, y + 1, CZ + 5.2, 0.12, 1.1, 0.6, 0.8, T.orange);
  for (const x of [-242.5, -241.7, -240.9]) O.fut(C, E, x, y, CZ - 5.4, x < -242 ? T.bleu : T.orange); O.banc(C, E, -228, y, CZ + 5.4, 0, 2.4); O.banc(C, E, -231, y, CZ + 5.4, 0, 2.4);
  E.poser(E.texte('← JOUR', { encre: '#26323a', w: 300, h: 80 }), [-271, y + 2.1, CZ + 5.985], 0, 2.6, 0.7);
  E.poser(E.texte('COMMANDEMENT · HANGAR · LABO · MESS →', { encre: '#26323a', w: 1100, h: 80 }), [-266 + 14, y + 2.4, CZ - 5.985], Math.PI, 9.6, 0.7);
  E.poser(E.case('bati', 760, 300, (g, w, h) => { // peinture des bâtisseurs, au pochoir
    g.fillStyle = 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h); g.fillStyle = '#20343c'; for (let i = 0; i < 9; i++) { const x = 60 + i * 78, k = 1 + 0.08 * Math.sin(i * 2.1); g.beginPath(); g.arc(x, 118 * k, 17, 0, 7); g.fill(); g.fillRect(x - 20, 136 * k, 40, 78); g.fillRect(x - 17, 210, 13, 74); g.fillRect(x + 4, 210, 13, 74); g.save(); g.translate(x + 18, 150); g.rotate(-0.6 + 0.2 * (i % 3)); g.fillRect(0, -4, 60, 8); g.fillRect(52, -22, 12, 44); g.restore(); }
    g.font = '800 40px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = '#b4481c'; g.fillText('ILS ONT CREUSÉ TRENTE ANS — ET TROUVÉ UN CAILLOU', w / 2, 42, w - 20); }), [-222, y + 1.75, CZ - 5.985], Math.PI, 7.2, 2.7);
  return finir(C, E, mat, 'galerie');
}

// ---------- LA PLACE DU GROS CAILLOU : rotonde de 38 m, anneau de lumière, ascenseur de verre
export function place(ctx, O, E) {
  const y = YB, R = PLACE.r, H1 = 9.2, L = [], RL = 12.5, YL = y + 13.6;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; L.push({ x: AX + Math.cos(a) * RL, y: YL, z: CZ + Math.sin(a) * RL, c: NEUTRE, i: 30 }); }
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; L.push({ x: AX + Math.cos(a) * (R - 1.2), y: y + H1 + 0.9, z: CZ + Math.sin(a) * (R - 1.2), c: CHAUD, i: 11, libre: true }); }
  const C = new Coque({ lampes: L, amb: [0.09, 0.095, 0.105], plans: [[1, y, 1]] });
  const mat = matiereFort({ cercle: { x: AX, z: CZ, r: RL, demi: 0.32 }, plafond: YL, boite: [AX - R, AX + R, CZ - R, CZ + R], couleur: NEUTRE.map((v) => v * 3.4), mur: [0.16, 0.14, 0.12] });
  // murs courbes entre les quatre baies : [angle du centre, demi-largeur, hauteur]
  const baies = [[0, 4, 4.8], [Math.PI / 2, 6, 7.6], [Math.PI, 6, 7.6], [-Math.PI / 2, 4, 4.6]].map(([a, d, h]) => [a, Math.asin(d / R), h]);
  const bord = []; for (const [a, d] of baies) bord.push(a - d, a + d); bord.sort((p, q) => p - q);
  for (let i = 0; i < 8; i++) {
    const a0 = bord[i], a1 = i < 7 ? bord[i + 1] : bord[0] + Math.PI * 2, mi = (a0 + a1) / 2, b = baies.find(([a, d]) => Math.abs(Math.atan2(Math.sin(mi - a), Math.cos(mi - a))) < d * 0.9);
    const yb = b ? b[2] : 0, seg = Math.max(3, Math.round(((a1 - a0) * R) / 1.5));
    const pr = (u, v) => { const p = []; const n = Math.max(1, Math.round((v - u) / 1.5)); for (let k = 0; k <= n; k++) p.push([R, y + u + ((v - u) * k) / n]); return p; };
    if (yb < 3.2 && !b) C.tour(AX, CZ, pr(0, 3.2), M.beton, T.clair, { seg, dedans: true, a0, a1 });
    C.tour(AX, CZ, pr(Math.max(3.2, yb), H1), M.roche, T.roche, { seg, dedans: true, a0, a1 });
    if (!b) for (let k = 0; k < seg; k++) { const p = a0 + ((a1 - a0) * k) / seg, q = a0 + ((a1 - a0) * (k + 1)) / seg; O.seg(AX + Math.cos(p) * (R + 0.1), CZ + Math.sin(p) * (R + 0.1), AX + Math.cos(q) * (R + 0.1), CZ + Math.sin(q) * (R + 0.1), y - 1, y + 21); }
    else O.seg(AX + Math.cos(a0) * R, CZ + Math.sin(a0) * R, AX + Math.cos(a1) * R, CZ + Math.sin(a1) * R, y + yb, y + 21);
  }
  // coupole : corniche, voussures, oculus autour de la cage de verre
  C.tour(AX, CZ, [[R - 1.6, y + H1], [R + 0.1, y + H1]], M.beton, T.beton, { seg: 72, dedans: false }); // dessous de la coursive
  C.tour(AX, CZ, [[R - 1.6, y + H1], [R - 1.6, y + H1 + 0.45], [R, y + H1 + 0.45]], M.beton, T.clair, { seg: 72, dedans: true });
  for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2, b = ((i + 1) / 72) * Math.PI * 2, r = R - 1.5, p = (t, h) => [AX + Math.cos(t) * r, y + H1 + h, CZ + Math.sin(t) * r]; if (i % 2 === 0) C.tube(p(a, 0.45), p(a, 1.5), 0.028, M.tole, T.acier, 5); for (const h of [1.5, 1.0]) C.tube(p(a, h), p(b, h), 0.028, M.tole, T.acier, 5); }
  const dome = []; for (let k = 0; k <= 12; k++) { const t = (k / 12) * (Math.PI / 2) * 0.86; dome.push([R * Math.cos(t) + 0.0, y + H1 + 0.45 + 11.6 * Math.sin(t)]); }
  C.tour(AX, CZ, dome, M.beton, T.clair, { seg: 72, dedans: true });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.196; for (let k = 0; k < 12; k++) C.tube([AX + Math.cos(a) * (dome[k][0] - 0.12), dome[k][1], CZ + Math.sin(a) * (dome[k][0] - 0.12)], [AX + Math.cos(a) * (dome[k + 1][0] - 0.12), dome[k + 1][1], CZ + Math.sin(a) * (dome[k + 1][0] - 0.12)], 0.14, M.tole, T.sombre, 5); }
  C.tour(AX, CZ, [[3.0, y + 20.4], [3.0, y + 24]], M.beton, T.beton, { seg: 32, dedans: true });
  C.tour(AX, CZ, [[dome.at(-1)[0], dome.at(-1)[1]], [3.0, dome.at(-1)[1]]], M.beton, T.beton, { seg: 48, dedans: true });
  // anneau de lumière suspendu
  C.geo(new THREE.TorusGeometry(RL, 0.3, 8, 96).rotateX(Math.PI / 2).translate(AX, YL + 0.24, CZ), M.tole, T.sombre); C.tour(AX, CZ, [[RL + 0.24, YL], [RL - 0.24, YL]], M.lueur, NEUTRE.map((v) => v * 3.4), { seg: 96, dedans: true });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; C.tube([AX + Math.cos(a) * RL, YL + 0.4, CZ + Math.sin(a) * RL], [AX + Math.cos(a) * 9.5, y + 19.4, CZ + Math.sin(a) * 9.5], 0.025, M.uni, T.noir, 4); }
  C.tour(AX, CZ, [[R - 1.45, y + H1 + 0.47], [R - 1.3, y + H1 + 0.6]], M.lueur, CHAUD.map((v) => v * 1.6), { seg: 72, dedans: true });
  // sol : résine et rose des directions
  C.tour(AX, CZ, [[R + 0.2, y - 0.008], [17.6, y - 0.005], [15, y], // (un rien plus bas au bord : les sols des salles voisines s'y superposent)
    [11, y], [7, y], [3.6, y]], M.cire, T.sol, { seg: 96 });
  for (const [r0, r1, c] of [[16.6, 16.8, T.jaune], [6.2, 6.5, T.orange], [6.9, 7.0, 0xcfc9b8]]) C.tour(AX, CZ, [[r1, y + 0.012], [r0, y + 0.012]], M.uni, c, { seg: 96 });
  C.tour(AX, CZ, [[3.7, y + 0.006], [2.5, y + 0.006]], M.tole, T.acier, { seg: 48 });
  const dir = (txt, a, c = '#efe7cf') => { const x = AX + Math.cos(a) * 9.6, z = CZ + Math.sin(a) * 9.6; E.poser(E.texte(txt, { encre: c, w: 620, h: 100 }), [x, y + 0.02, z], Math.atan2(-Math.cos(a), -Math.sin(a)), 5.6, 0.9, { sol: true }); };
  dir('↑ COMMANDEMENT', -Math.PI / 2); dir('↑ HANGAR · PISTE', Math.PI / 2); dir('↑ JOUR', Math.PI); dir('↑ LABO · MESS', 0);
  // cage de l'ascenseur : montants et cerclages (les vitres : index.js)
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; C.tube([AX + Math.cos(a) * 2.75, y, CZ + Math.sin(a) * 2.75], [AX + Math.cos(a) * 2.75, y + 24, CZ + Math.sin(a) * 2.75], 0.07, M.tole, T.acier, 6); }
  for (let h = 3.4; h < 21; h += 3.4) { C.geo(new THREE.TorusGeometry(2.75, 0.07, 6, 40).rotateX(Math.PI / 2).translate(AX, y + h, CZ), M.tole, T.acier); C.tour(AX, CZ, [[2.70, y + h + 0.10], [2.70, y + h + 0.16]], M.lueur, FROID.map((v) => v * 1.8), { seg: 40, dedans: true }); }
  for (let i = 0; i < 8; i++) { if (i === 3) continue; const a = (i / 8) * Math.PI * 2 + Math.PI / 8, b = a + Math.PI / 4; O.seg(AX + Math.cos(a) * 2.8, CZ + Math.sin(a) * 2.8, AX + Math.cos(b) * 2.8, CZ + Math.sin(b) * 2.8, y - 0.5, y + 21); } // (ouverte à l'ouest)
  { const c2 = SALLES.versCommande; couloirZ(C, O, c2.x0, c2.x1, -288.01, c2.z1, y, c2.h, T.clair); O.cadre(C, 'z', -287, AX, y, 8, 4.6, 0.6, T.bleu); for (const z of [-285, -282.5]) { C.plan([AX - 1.4, y + 4.58, z - 0.12], [2.8, 0, 0], [0, 0, 0.24], M.lueur, NEUTRE.map((v) => v * 2.4), { pas: 1e9 }); } E.poser(E.texte('COMMANDEMENT', { fond: '#1d5f73', w: 640, h: 84 }), [AX, y + 5.6, CZ - 18.4], Math.PI, 4.6, 0.6); }
  tympan(C, 'x', AX - 18.0, CZ, y, arc(6, 3.2, 7.6, 18), 6.1, 7.7, 1, M.beton, T.clair);
  // LE CAILLOU, sur son socle, et sa plaque
  { let g = new THREE.IcosahedronGeometry(1, 14); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const P = g.attributes.position, v = new THREE.Vector3(), f = (x, z, k) => Math.sin(x * 3.1 + k) * Math.cos(z * 2.7 - k); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 + 0.13 * f(v.x, v.y, 1.3) + 0.09 * f(v.z * 1.8, v.x * 2, 4) + 0.03 * f(v.y * 5, v.z * 5, 2) + 0.012 * f(v.x * 13, v.y * 11, 7); v.multiplyScalar(k); P.setXYZ(i, v.x * 1.75, Math.max(-0.95, v.y) * 1.45, v.z * 1.45); } g.computeVertexNormals();
    const gx = AX + 9.5, gz = CZ + 9.5; C.geo(g.rotateY(0.5).translate(gx, y + 1.75, gz), M.roche, 0x9d9078);
    C.tour(gx, gz, [[2.5, y], [2.5, y + 0.38], [2.3, y + 0.45], [0, y + 0.45]], M.beton, T.beton, { seg: 36 }); C.tour(gx, gz, [[2.51, y + 0.2], [2.51, y + 0.25]], M.lueur, CHAUD.map((q) => q * 2), { seg: 36 });
    O.bloc(gx - 2.2, gx + 2.2, y, y + 0.45, gz - 2.2, gz + 2.2, { noClimb: false }); O.bloc(gx - 1.4, gx + 1.4, y, y + 2.8, gz - 1.2, gz + 1.2);
    E.poser(E.texte('LE CAILLOU', { fond: '#3a2f20', encre: '#e8cf94', bord: '#e8cf94', w: 420, h: 150, famille: 'Georgia, serif', sous: 'trouvé au 31e mètre. On a creusé autour.' }), [gx - 1.8, y + 0.72, gz - 1.86], 0.62, 1.1, 0.4); }
  // bancs, bacs plantés, bannières
  for (const a of [0.62, 2.45, 3.9, 5.4]) { const x = AX + Math.cos(a) * 15.2, z = CZ + Math.sin(a) * 15.2; if (a !== 0.62) O.banc(C, E, x, y, z, Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI, 2.6); }
  for (const a of [2.15, 2.78, 3.62, 4.2, 5.1, 5.72]) {
    const x = AX + Math.cos(a) * 16.4, z = CZ + Math.sin(a) * 16.4;
    C.tour(x, z, [[0.75, y], [0.85, y + 0.75], [0.72, y + 0.75], [0.7, y + 0.62], [0, y + 0.62]], M.beton, T.clair, { seg: 18 }); O.bloc(x - 0.7, x + 0.7, y, y + 0.8, z - 0.7, z + 0.7); O.ombre(E, x, y, z, 1.9, 1.9);
    let q = Math.round(a * 1000); const Rn = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < 26; i++) { const t = Rn() * 6.28, l = 0.9 + Rn() * 0.9, w = 0.10 + Rn() * 0.08, k = 0.5 + Rn() * 0.7, dx = Math.cos(t), dz = Math.sin(t), g = [0.07 + Rn() * 0.05, 0.20 + Rn() * 0.12, 0.05]; let p = [x, y + 0.62, z], w0 = 0.02;
      for (let s = 1; s <= 4; s++) { const f = s / 4, n = [x + dx * k * f, y + 0.62 + l * (f * 1.6 - f * f * 0.75), z + dz * k * f], w1 = w * Math.sin(Math.min(1, f * 1.05) * Math.PI * 0.94) + 0.01; for (const s2 of [1, -1]) { const b0 = C.v([p[0] - dz * w0 * s2, p[1], p[2] + dx * w0 * s2], [0, 1, 0], [0, 0], M.uni, g), b1 = C.v([p[0] + dz * w0 * s2, p[1], p[2] - dx * w0 * s2], [0, 1, 0], [0, 0], M.uni, g), b2 = C.v([n[0] + dz * w1 * s2, n[1], n[2] - dx * w1 * s2], [0, 1, 0], [0, 0], M.uni, g), b3 = C.v([n[0] - dz * w1 * s2, n[1], n[2] + dx * w1 * s2], [0, 1, 0], [0, 0], M.uni, g); C.idx.push(b0, b1, b2, b0, b2, b3); } p = n; w0 = w1; } }
  }
  const ban = (a, titre, fond, encre) => { const r = R - 0.12, x = AX + Math.cos(a) * r, z = CZ + Math.sin(a) * r; E.poser(E.case(`ban-${titre}`, 200, 520, (g, w, h) => { g.fillStyle = fond; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h - 60); g.lineTo(w / 2, h); g.lineTo(0, h - 60); g.fill(); g.strokeStyle = encre; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 96); embleme(g, w / 2, 140, 74, encre); g.fillStyle = encre; g.textAlign = 'center'; g.font = '800 30px Georgia, serif'; titre.split(' ').forEach((t, i) => g.fillText(t, w / 2, 280 + i * 38, w - 40)); }), [x, y + 5.9, z], Math.atan2(Math.cos(a), Math.sin(a)), 2.0, 5.2); };
  ban(-Math.PI * 0.28, 'FORT DES GONES', '#5e1f1c', '#f0d79a'); ban(-Math.PI * 0.72, 'VEILLE SUR LYON', '#1b3f4c', '#f0e6c8'); ban(Math.PI * 0.72, 'TRENTE ANS DE PIOCHE', '#4a3a1c', '#f0d79a'); ban(Math.PI * 0.28, 'ET UN CAILLOU', '#274330', '#f0e6c8');
  return finir(C, E, mat, 'place');
}
// écusson inventé : une montagne, une boule posée dessus, trois étoiles
export function embleme(g, x, y, r, c) {
  g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = c; g.lineWidth = r * 0.09; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(-r * 0.78, r * 0.42); g.lineTo(-r * 0.16, -r * 0.12); g.lineTo(r * 0.16, -r * 0.12); g.lineTo(r * 0.78, r * 0.42); g.closePath(); g.fill();
  g.beginPath(); g.arc(0, -r * 0.32, r * 0.27, 0, 7); g.fill();
  for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.arc(Math.sin(a) * r * 0.76, -Math.cos(a) * r * 0.76, r * 0.06, 0, 7); g.fill(); }
  g.restore();
}

// ---------- couloirs droits (vers le commandement, vers le hangar, quartiers)
function couloirZ(C, O, x0, x1, z0, z1, y, h, c) {
  O.mur(C, 'x+', x0, z0, z1, y, y + h, M.beton, c); O.mur(C, 'x-', x1, z0, z1, y, y + h, M.beton, c);
  C.plan([x0, y + h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], M.beton, T.clair, { pas: 1.8 }); O.bloc(x0, x1, y + h, y + h + 0.5, z0, z1);
  C.plan([x0, y, z1], [x1 - x0, 0, 0], [0, 0, -(z1 - z0)], M.cire, T.sol, { pas: 1.3 });
}
export function sasHangar(ctx, O, E) {
  const S = SALLES.versHangar, y = YB, pl = O.plafonniers({ x0: S.x0, x1: S.x1, z0: -243, z1: S.z1, y: y + 7.3, nx: 3, nz: 7, demi: [0.12, 1.4], c: NEUTRE, i: 13 });
  const C = new Coque({ lampes: pl.lampes, amb: [0.08, 0.085, 0.09], boite: [S.x0, S.x1, y, y + 7.6, -1e4, 1e4] }), mat = matiereFort({ ...pl.reflet });
  couloirZ(C, O, S.x0, S.x1, S.z0, S.z1, y, 7.6, T.clair); pl.dessiner(C);
  for (const s of [-1, 1]) { for (let i = 0; i < 24; i++) { const z = -243 + i * 1.5; C.plan([AX + s * 4.9 - 0.14, y + 0.012, z + 0.7], [0.28, 0, 0], [0, 0, -0.7], M.uni, T.jaune, { pas: 1e9 }); } C.pave(AX + s * 5.98 - 0.02, AX + s * 5.98 + 0.02, y + 1.1, y + 1.5, -243.6, S.z1, M.uni, T.orange, { sans: '', pas: 2 }); O.tuyau(C, [[AX + s * 5.7, y + 5.6, -243.5], [AX + s * 5.7, y + 5.6, S.z1]], 0.14, s > 0 ? T.bleu : T.orange); }
  E.poser(E.texte('GRAND HANGAR', { encre: '#26323a', w: 760, h: 120 }), [S.x0 + 0.02, y + 3.4, -224], -Math.PI / 2, 8, 1.25); E.poser(E.texte('PIÉTONS À GAUCHE · AVIONS AU MILIEU', { encre: '#26323a', w: 900, h: 80 }), [S.x1 - 0.02, y + 3.2, -224], Math.PI / 2, 8.4, 0.75);
  O.caisse(C, E, S.x0 + 0.9, y, -238.4, Math.PI / 2, 1.8, 1, 1); O.caisse(C, E, S.x0 + 0.8, y, -236.4, 1.7, 1.1, 0.7, 0.8, T.orange);
  return finir(C, E, mat, 'sas-hangar');
}
export function couloir(ctx, O, E) {
  const S = SALLES.couloir, y = YB, h = 4.8, pl = O.plafonniers({ x0: S.x0 + 1, x1: S.x1, z0: S.z0, z1: S.z1, y: y + h - 0.02, nx: 11, nz: 2, demi: [1.3, 0.11], c: NEUTRE, i: 9 });
  const C = new Coque({ lampes: pl.lampes, amb: [0.095, 0.1, 0.105], boite: [-1e4, S.x1, y, y + h, S.z0, S.z1] }), mat = matiereFort({ ...pl.reflet });
  const porte = (x) => [x - 1.6, x + 1.6, 3];
  O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.beton, T.clair, { trous: [porte(-155), porte(-126)] }); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.beton, T.clair, { trous: [porte(-155), porte(-126)] });
  O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + h, M.beton, T.clair, { trous: [[CZ - 2, CZ + 2, 3.6]] });
  C.plan([S.x0, y + h, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, 8], M.beton, T.clair, { pas: 1.8 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1);
  C.plan([S.x0, y, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, -8], M.cire, T.sol, { pas: 1.2 }); pl.dessiner(C);
  // (le dos des bandes affleure le mur du labo et de l'infirmerie, de l'autre côté : il y clignotait en noir)
  for (const s of [-1, 1]) for (const [a, b] of [[S.x0 + 1.5, -156.9], [-153.1, -127.9], [-124.1, S.x1 - 0.02]]) { C.pave(a, b, y + 1.0, y + 1.34, CZ + s * 3.985 - 0.015, CZ + s * 3.985 + 0.015, M.uni, s < 0 ? T.bleu : T.vert, { sans: s < 0 ? 'N' : 'S', pas: 1.5 }); C.pave(a, b, y, y + 0.12, CZ + s * 3.97 - 0.03, CZ + s * 3.97 + 0.03, M.uni, T.noir, { sans: s < 0 ? 'BN' : 'BS', pas: 2 }); }
  for (const [x, s, nom, c] of [[-155, -1, 'LABORATOIRE', '#1d5f73'], [-126, -1, 'MESS', '#a8481f'], [-155, 1, 'INFIRMERIE', '#2f6b43'], [-126, 1, 'CHAMBRÉE', '#4b5056']]) { O.cadre(C, 'z', CZ + s * 4.1, x, y, 3.2, 3, 0.5, T.sombre); E.poser(E.texte(nom, { fond: c, w: 512, h: 84 }), [x, y + 3.75, CZ + s * 3.98], s < 0 ? Math.PI : 0, 3, 0.5); }
  O.cadre(C, 'x', S.x1, CZ, y, 4, 3.6, 0.6, T.orange); E.poser(E.texte('SILO · BADGE ORANGE', { fond: '#d4602a', w: 560, h: 84 }), [S.x1 - 0.02, y + 4.35, CZ], Math.PI / 2, 3.6, 0.54);
  O.banc(C, E, -140.5, y, CZ - 3.6, 0, 2.6); O.armoire(C, E, -170.5, y, CZ + 3.95, 0, 6);
  // plan mural, tableau d'affichage
  E.poser(O.images.plan, [-163, y + 1.95, CZ - 3.97], Math.PI, 2.6, 1.5);
  E.poser(E.case('affichage', 420, 260, (g, w, h) => { g.fillStyle = '#8b6a42'; g.fillRect(0, 0, w, h); const N = [['Tournoi de baby-foot', 'jeudi — inscriptions au mess', '#f2ead2'], ['PERDU', 'chat noir, répond à « Radar »', '#ffd9c8'], ['Chorale du fort', 'on manque de basses', '#dcebd8'], ['RAPPEL', 'on ne court pas dans la piste', '#fff3b0'], ['À vendre', 'pioche, très peu servi', '#e0e6f2'], ['Menu', 'quenelles. encore.', '#f2ead2']]; N.forEach(([a, b, c], i) => { const x = 18 + (i % 3) * 134, z = 18 + Math.floor(i / 3) * 118; g.save(); g.translate(x + 60, z + 50); g.rotate((i % 2 ? 1 : -1) * 0.04); g.fillStyle = c; g.fillRect(-58, -48, 116, 98); g.fillStyle = '#222'; g.textAlign = 'center'; g.font = '800 14px system-ui'; g.fillText(a, 0, -20, 108); g.font = '12px system-ui'; b.split(' ').reduce((l, m) => { const t = l[l.length - 1]; if ((t + m).length > 15) l.push(`${m} `); else l[l.length - 1] = `${t}${m} `; return l; }, ['']).forEach((t, k) => g.fillText(t, 0, 2 + k * 15, 108)); g.fillStyle = '#c22'; g.beginPath(); g.arc(0, -42, 4, 0, 7); g.fill(); g.restore(); }); }), [-140.5, y + 1.95, CZ + 3.97], 0, 2.6, 1.6);
  return finir(C, E, mat, 'couloir');
}

// ---------- SALLE DE COMMANDEMENT : gradins, trois rangs de pupitres, mur-écran (index.js), hologramme
export function commande(ctx, O, E) {
  const S = SALLES.commande, y = YB, H = 12, bas = S.bas, L = [];
  const pl = O.plafonniers({ x0: S.x0 + 5, x1: S.x1 - 5, z0: -311, z1: S.z1, y: y + 10.2, nx: 5, nz: 3, demi: [1.6, 0.1], c: CHAUD, i: 34, force: 2.4 }); L.push(...pl.lampes);
  for (let i = -2; i <= 2; i++) L.push({ x: AX + i * 5.6, y: y + 3.4, z: -324.5, c: [0.42, 0.85, 1.0], i: 24, libre: true });
  L.push({ x: AX, y: bas + 1.6, z: -316, c: [0.3, 0.95, 0.8], i: 7, libre: true });
  const C = new Coque({ lampes: L, amb: [0.075, 0.092, 0.115], boite: [S.x0, S.x1, bas, y + H, S.z0, S.z1] }), mat = matiereFort({ ...pl.reflet, mur: [0.03, 0.05, 0.07] });
  O.mur(C, 'x+', S.x0, S.z0, S.z1, bas, y + H, M.beton, 0x6c7780); O.mur(C, 'x-', S.x1, S.z0, S.z1, bas, y + H, M.beton, 0x6c7780);
  O.mur(C, 'z+', S.z0, S.x0, S.x1, bas, y + H, M.beton, 0x39434c); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + H, M.beton, 0x6c7780, { trous: [[AX - 4, AX + 4, 4.6]] });
  C.plan([S.x0, y + H, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, S.z1 - S.z0], M.uni, 0x20262c, { pas: 3 }); O.bloc(S.x0, S.x1, y + H, y + H + 0.5, S.z0, S.z1);
  // gradins : mêmes marches que plan.js
  const f = S.sol, zs = [S.z1, -297, -301.5, -306, -310.5, S.z0];
  for (let i = 0; i < 5; i++) { const yy = f(AX, (zs[i] + zs[i + 1]) / 2); C.plan([S.x0, yy, zs[i]], [S.x1 - S.x0, 0, 0], [0, 0, zs[i + 1] - zs[i]], M.cire, 0x3d4650, { pas: 1.5 }); if (i < 4) { C.plan([S.x1, yy - 0.45, zs[i + 1]], [-(S.x1 - S.x0), 0, 0], [0, 0.45, 0], M.tole, 0x2a3138, { pas: 3 }); C.pave(S.x0, S.x1, yy - 0.03, yy + 0.004, zs[i + 1] - 0.02, zs[i + 1] + 0.03, M.lueur, [0.2, 0.75, 0.9], { sans: 'B' }); } }
  // caissons du plafond, passerelles techniques
  for (let x = S.x0 + 4; x < S.x1; x += 5) C.pave(x - 0.12, x + 0.12, y + 10.9, y + 11.8, S.z0 + 6, S.z1, M.uni, 0x2c343b, { sans: '', pas: 3 }); for (let z = S.z0 + 4; z < S.z1; z += 5) if (z > S.z0 + 6) C.pave(S.x0, S.x1, y + 11, y + 11.7, z - 0.1, z + 0.1, M.uni, 0x2c343b, { sans: '', pas: 3 });
  pl.dessiner(C, 0.9);
  // pupitres : trois rangs, deux ailes ; le poste du commandement est au centre du premier
  const I = O.images, lot = [[I.radar, I.meteo, I.texte], [I.plan, I.barres, I.courbes], [I.courbes, I.radar, I.meteo], [I.texte, I.onde, I.plan]]; let k = 0;
  for (const [z, xs] of [[-299.4, [-13.4, -8.2, 8.2, 13.4]], [-303.9, [-14.6, -9.6, -4.6, 4.6, 9.6, 14.6]], [-308.4, [-14.6, -9.6, -4.6, 4.6, 9.6, 14.6]]]) for (const dx of xs) { const yy = f(AX, z); O.console(C, E, AX + dx, yy, z - 0.4, 0, 4.1, lot[k % 4], k + 1); if (k % 3 !== 1) O.chaise(C, AX + dx - 0.8 + (k % 2) * 1.5, yy, z + 0.75, (k % 5) * 0.25 - 0.5); k++; }
  { const yy = f(AX, -299.4); C.pave(AX - 3.6, AX + 3.6, yy, yy + 0.9, -301.3, -300.7, M.tole, 0x20313a, { sans: 'B', pas: 1.2 }); C.pave(AX - 3.8, AX + 3.8, yy + 0.9, yy + 0.98, -301.45, -300.45, M.bois, T.bois, { sans: '', pas: 1.2 }); O.bloc(AX - 3.8, AX + 3.8, yy, yy + 1, -301.4, -300.5, { noClimb: false }); O.ecran(C, E, AX - 2.6, yy + 1.34, -301.1, Math.PI, 0.9, 0.52, I.radar, { pied: true }); O.ecran(C, E, AX + 2.6, yy + 1.34, -301.1, Math.PI, 0.9, 0.52, I.plan, { pied: true }); E.poser(E.texte('Gal BRINDAS', { fond: '#c9a24a', encre: '#2a1d08', w: 320, h: 70, famille: 'Georgia, serif' }), [AX, yy + 0.62, -300.69], Math.PI, 1.1, 0.24); }
  // socle de l'hologramme, rambardes, horloges
  C.tour(AX, -316, [[3.1, bas], [3.1, bas + 0.5], [2.7, bas + 0.86], [2.45, bas + 0.9]], M.tole, 0x2b343c, { seg: 48 }); C.tour(AX, -316, [[2.45, bas + 0.9], [2.4, bas + 0.78], [0, bas + 0.78]], M.tole, 0x10181d, { seg: 48 }); C.tour(AX, -316, [[3.12, bas + 0.42], [3.12, bas + 0.48]], M.lueur, [0.2, 1.4, 1.1], { seg: 48 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283; O.seg(AX + Math.cos(a) * 3, -316 + Math.sin(a) * 3, AX + Math.cos(b) * 3, -316 + Math.sin(b) * 3, bas - 0.3, bas + 1); }
  O.gardeCorps(C, S.x0 + 0.3, -296.8, AX - 16.6, -296.8, y, { c: T.acier }); O.gardeCorps(C, AX + 16.6, -296.8, S.x1 - 0.3, -296.8, y, { c: T.acier });
  ['LYON', 'CHAMONIX', 'LES BROTTEAUX', 'LA LUNE'].forEach((v, i) => { const x = AX - 9 + i * 6; E.poser(E.texte(v, { encre: '#9fd8e8', w: 300, h: 64 }), [x, y + 5.7, S.z1 - 0.02], 0, 2, 0.42); });
  E.poser(E.texte('ON VEILLE, ILS DORMENT', { encre: '#e8cf94', w: 1100, h: 110, famille: 'Georgia, serif' }), [AX, y + 11.2, S.z0 + 0.05], Math.PI, 9, 0.9);
  return finir(C, E, mat, 'commande');
}

// ---------- LABORATOIRE
export function labo(ctx, O, E) {
  const S = SALLES.labo, y = YB, h = 5.4, pl = O.plafonniers({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1, y: y + h - 0.05, nx: 5, nz: 5, demi: [1.2, 0.3], c: [0.92, 0.98, 1], i: 6.2, force: 2.4 });
  const L = [...pl.lampes, { x: -146.5, y: y + 2.2, z: -285.5, c: [0.55, 1.2, 0.25], i: 9, libre: true }];
  const C = new Coque({ lampes: L, amb: [0.09, 0.098, 0.103], boite: [S.x0, S.x1, y, y + h, S.z0, S.z1] }), mat = matiereFort({ ...pl.reflet, mur: [0.3, 0.31, 0.31] });
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + h, M.carreau, T.blanc); O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + h, M.carreau, T.blanc); O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.carreau, T.blanc); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.carreau, T.blanc, { trous: [[-156.6, -153.4, 3]] });
  C.plan([S.x0, y + h, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, S.z1 - S.z0], M.uni, 0xd5d8d6, { pas: 2 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1); C.plan([S.x0, y, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, -(S.z1 - S.z0)], M.carreau, 0xaeb9ba, { pas: 1.3 }); pl.dessiner(C);
  // paillasses et verrerie
  let q = 7; const R = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const [x, z, l] of [[-161.5, -273, 7], [-161.5, -279.5, 7], [-151, -273.6, 4.4], [-152.5, -279.8, 3.4]]) {
    C.pave(x - l / 2, x + l / 2, y, y + 0.86, z - 0.7, z + 0.7, M.tole, 0xc7ced0, { sans: 'B', pas: 1 }); C.pave(x - l / 2 - 0.08, x + l / 2 + 0.08, y + 0.86, y + 0.92, z - 0.78, z + 0.78, M.tole, 0x2e3539, { sans: '', pas: 1.2 }); O.bloc(x - l / 2, x + l / 2, y, y + 0.92, z - 0.75, z + 0.75, { noClimb: false }); O.ombre(E, x, y, z, l, 1.6);
    C.pave(x - l / 2, x + l / 2, y + 1.35, y + 1.39, z - 0.14, z + 0.14, M.tole, 0xd8dcdc, { sans: '' }); for (const a of [-l / 2 + 0.1, l / 2 - 0.1]) C.tube([x + a, y + 0.92, z], [x + a, y + 1.37, z], 0.02, M.tole, T.acier, 5);
    for (let i = 0; i < l * 3; i++) { const a = x - l / 2 + 0.25 + R() * (l - 0.5), haut = R() < 0.45, b = z + (haut ? (R() - 0.5) * 0.15 : (R() < 0.5 ? -1 : 1) * (0.28 + R() * 0.3)), yy = y + (haut ? 1.39 : 0.92), k = R(), c = [[0.15, 1.1, 0.7], [1.2, 0.35, 0.1], [0.25, 0.6, 1.3], [0.75, 1.25, 0.15]][Math.floor(R() * 4)];
      if (k < 0.5) { C.tour(a, b, [[0.07, yy], [0.075, yy + 0.02], [0.022, yy + 0.15], [0.022, yy + 0.21]], M.tole, 0xbfd6d6, { seg: 10 }); C.tour(a, b, [[0.066, yy + 0.015], [0.045, yy + 0.09], [0, yy + 0.09]], M.lueur, c.map((v) => v * 0.7), { seg: 10 }); } else if (k < 0.8) { C.tour(a, b, [[0.03, yy], [0.03, yy + 0.16]], M.lueur, c.map((v) => v * 0.45), { seg: 8 }); } else C.pave(a - 0.1, a + 0.1, yy, yy + 0.14, b - 0.07, b + 0.07, M.tole, 0xe6e8e6, { sans: 'B' }); }
  }
  { const [x, z] = [-159, -273.35]; C.pave(x - 0.12, x + 0.12, y + 0.92, y + 0.97, z - 0.16, z + 0.16, M.uni, 0x1d2226); C.tube([x, y + 0.95, z + 0.1], [x, y + 1.28, z + 0.06], 0.03, M.tole, T.blanc, 8); C.tube([x, y + 1.05, z - 0.03], [x, y + 1.42, z + 0.1], 0.035, M.uni, 0x1d2226, 8); }
  for (const x of [-165, -162.4, -159.8]) { const z = S.z0 + 0.05; C.pave(x - 1.2, x + 1.2, y, y + 0.9, z, z + 0.9, M.tole, 0xaab4b7, { sans: 'BN', pas: 1 }); C.pave(x - 1.2, x + 1.2, y + 1.95, y + 2.5, z, z + 0.95, M.tole, 0xaab4b7, { sans: 'N', pas: 1 }); for (const a of [-1.17, 1.13]) C.pave(x + a, x + a + 0.04, y + 0.9, y + 1.95, z, z + 0.85, M.tole, 0xaab4b7, { sans: '' }); C.plan([x - 0.9, y + 1.94, z + 0.3], [1.8, 0, 0], [0, 0, 0.2], M.lueur, [0.9, 1.5, 1.6]); C.tube([x, y + 2.5, z + 0.45], [x, y + h, z + 0.45], 0.16, M.tole, 0x9aa1a6, 10); O.bloc(x - 1.2, x + 1.2, y, y + 2.5, z, z + 0.95); O.ombre(E, x, y, z + 0.45, 2.6, 1.2); for (let i = 0; i < 4; i++) C.tour(x - 0.7 + i * 0.45, z + 0.4, [[0.08, y + 0.9], [0.09, y + 1.0], [0.03, y + 1.16]], M.lueur, [[0.1, 0.7, 0.5], [0.7, 0.25, 0.08], [0.2, 0.4, 0.8], [0.6, 0.7, 0.1]][i], { seg: 9 }); }
  for (const h2 of [0.5, 1.0, 1.5, 2.0]) { C.pave(S.x1 - 0.42, S.x1, y + h2, y + h2 + 0.03, -281.6, -274.2, M.tole, T.blanc, { sans: 'E', pas: 2 }); for (let i = 0; i < 24; i++) { const k = (i * 7919 + h2 * 130) % 97 / 97, z = -281.4 + i * 0.3; if (k < 0.15) continue; if (k < 0.55) C.tour(S.x1 - 0.2, z + 0.1, [[0.08, y + h2 + 0.03], [0.08, y + h2 + 0.2 + k * 0.2], [0.05, y + h2 + 0.24 + k * 0.2]], M.tole, [0x7a5a2c, 0x4a7f86, 0xd8d3bd][i % 3], { seg: 8 }); else C.pave(S.x1 - 0.36, S.x1 - 0.06, y + h2 + 0.03, y + h2 + 0.16 + k * 0.2, z, z + 0.24, M.tole, [0xd9d3c0, 0x3f6f7c, 0xb35a3a][i % 3], { sans: 'BE' }); } }
  // cuve de l'échantillon (le liquide et ses bulles : index.js)
  C.tour(-146.5, -285.5, [[1.35, y], [1.35, y + 0.55], [1.12, y + 0.62]], M.tole, 0x39434a, { seg: 36 }); C.tour(-146.5, -285.5, [[1.12, y + 3.75], [1.3, y + 3.85], [1.3, y + 4.6], [0.7, y + 5.0], [0.3, y + 5.4]], M.tole, 0x39434a, { seg: 36 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; C.tube([-146.5 + Math.cos(a) * 1.16, y + 0.6, -285.5 + Math.sin(a) * 1.16], [-146.5 + Math.cos(a) * 1.16, y + 3.8, -285.5 + Math.sin(a) * 1.16], 0.035, M.tole, T.acier, 6); }
  C.tour(-146.5, -285.5, [[1.36, y + 0.3], [1.36, y + 0.36]], M.lueur, [0.8, 1.7, 0.3], { seg: 36 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = ((i + 1) / 12) * 6.283; O.seg(-146.5 + Math.cos(a) * 1.3, -285.5 + Math.sin(a) * 1.3, -146.5 + Math.cos(b) * 1.3, -285.5 + Math.sin(b) * 1.3, y, y + 5); }
  O.gardeCorps(C, -149.6, -288.6, -149.6, -282.6, y, { c: T.jaune }); O.gardeCorps(C, -149.6, -282.6, -146, -282.6, y, { c: T.jaune });
  E.poser(E.texte('SOUCHE 0', { fond: '#c6ff5a', encre: '#16200a', w: 360, h: 120, sous: 'NE PAS NOURRIR' }), [-146.5, y + 4.2, -284.18], Math.PI, 1.4, 0.46);
  O.console(C, E, -152.6, y, -286.8, 0, 3, [O.images.onde, O.images.courbes, O.images.barres], 41); O.armoire(C, E, S.x0 + 0.05, y, -285.4, -Math.PI / 2, 8, 0xbfc7c8, 2.2); O.armoire(C, E, S.x1 - 0.05, y, -272, Math.PI / 2, 6, 0xbfc7c8, 2.2);
  // tableau d'hypothèses
  E.poser(E.case('tableau', 560, 300, (g, w, h) => { g.fillStyle = '#23473a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8b6a42'; g.lineWidth = 12; g.strokeRect(0, 0, w, h); g.fillStyle = '#e9f2e4'; g.font = '700 25px "Comic Sans MS", cursive'; ['Ce qu’on SAIT :', ' · ça bouge la nuit', ' · ça n’aime pas la lumière', 'Ce qu’on CROIT :', ' · que ça se guérit', ' · que ça vient de la Saône ?!'].forEach((t, i) => g.fillText(t, 26, 46 + i * 34)); g.strokeStyle = '#ffd36b'; g.lineWidth = 3; g.beginPath(); g.ellipse(208, 190, 190, 22, 0, 0, 7); g.stroke(); g.fillStyle = '#ffb3a0'; g.fillText('RECOMMENCER LA MESURE', 150, 272); }), [-155.2, y + 2.4, S.z0 + 0.02], Math.PI, 5.2, 2.8);
  return finir(C, E, mat, 'labo');
}

// ---------- INFIRMERIE
export function infirmerie(ctx, O, E) {
  const S = SALLES.infirmerie, y = YB, h = 4.8, pl = O.plafonniers({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1, y: y + h - 0.05, nx: 4, nz: 3, demi: [1.1, 0.25], c: NEUTRE, i: 8.2, force: 2.4 });
  const C = new Coque({ lampes: pl.lampes, amb: [0.088, 0.09, 0.085], boite: [S.x0, S.x1, y, y + h, S.z0, S.z1] }), mat = matiereFort({ ...pl.reflet, mur: [0.3, 0.32, 0.29] }), mu = 0xdfe6dd;
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + h, M.uni, mu); O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + h, M.uni, mu); O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.uni, mu, { trous: [[-156.6, -153.4, 3]] }); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.uni, mu);
  C.plan([S.x0, y + h, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, S.z1 - S.z0], M.uni, 0xd5d8d6, { pas: 2 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1); C.plan([S.x0, y, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, S.z0 - S.z1], M.carreau, 0x9fb3a6, { pas: 1.3 }); pl.dessiner(C);
  for (const s of [[S.x0 + 0.01, 1], [S.x1 - 0.01, -1]]) C.plan(s[1] > 0 ? [s[0], y, S.z1] : [s[0], y, S.z0], [0, 0, s[1] > 0 ? S.z0 - S.z1 : S.z1 - S.z0], [0, 1.25, 0], M.carreau, 0x7ea58c, { pas: 1.6 });
  // lits : dessinés à la main dans un maillage à part, que de vrais modèles remplacent (objets.js) ; potence et écran restent
  const R = new Coque({ lampes: pl.lampes, amb: C.amb, plans: C.plans });
  [-166.4 + 1.3, -161.4, -157.8].forEach((x, i) => { const z = S.z1 - 1.35;
    R.pave(x - 0.5, x + 0.5, y + 0.42, y + 0.5, z - 1.05, z + 1.05, M.tole, T.blanc, { sans: '' }); R.pave(x - 0.47, x + 0.47, y + 0.5, y + 0.66, z - 1, z + 1, M.uni, 0xf0f1ec, { sans: 'B', pas: 0.5 }); R.pave(x - 0.48, x + 0.48, y + 0.64, y + 0.69, z - 1.02, z + 0.35, M.uni, [0x5e9a8a, 0x5e7f9a, 0x9a7a5e][i], { sans: 'B', pas: 0.5 }); R.pave(x - 0.33, x + 0.33, y + 0.66, y + 0.78, z + 0.5, z + 0.92, M.uni, 0xffffff, { sans: 'B' });
    for (const a of [-0.46, 0.46]) for (const b of [-0.98, 0.98]) R.tube([x + a, y, z + b], [x + a, y + (b > 0 ? 1.15 : 0.8), z + b], 0.022, M.tole, T.acier, 5); R.tube([x - 0.46, y + 1.13, z + 0.98], [x + 0.46, y + 1.13, z + 0.98], 0.022, M.tole, T.acier, 5); O.ombre(E, x, y, z, 1.2, 2.3); O.bloc(x - 0.52, x + 0.52, y, y + 0.7, z - 1.2, z + 1.1, { noClimb: false });
    C.tube([x + 0.8, y, z + 0.8], [x + 0.8, y + 1.9, z + 0.8], 0.02, M.tole, T.acier, 5); C.pave(x + 0.72, x + 0.88, y + 1.62, y + 1.86, z + 0.77, z + 0.83, M.uni, 0xd6ecec, { sans: '' }); O.ecran(C, E, x, y + 1.85, S.z1 - 0.1, 0, 0.8, 0.47, i === 1 ? O.images.coeur : O.images.courbes); });
  // rideaux sur rail entre les lits, chariots, étagères du fond, comptoir de soins
  for (const x of [-163.25, -159.6, -155.9]) { C.tube([x, y + 2.35, S.z1 - 2.7], [x, y + 2.35, S.z1], 0.02, M.tole, T.acier, 5); for (let k = 0; k < 9; k++) { const z = S.z1 - 2.6 + k * 0.17, d = k % 2 ? 0.05 : -0.05; for (const f of [1, -1]) C.plan(f > 0 ? [x + d, y + 0.35, z + 0.17] : [x + d, y + 0.35, z], [-2 * d * (f > 0 ? 1 : 0) + (f > 0 ? 0 : -2 * d), 0, f > 0 ? -0.17 : 0.17], [0, 1.98, 0], M.uni, 0x8fc0ae, { pas: 1e9 }); } }
  for (const [x, z] of [[-162.9, S.z1 - 3.4], [-155.3, S.z1 - 3.5]]) { for (const h2 of [0.45, 0.85]) C.pave(x - 0.35, x + 0.35, y + h2, y + h2 + 0.03, z - 0.22, z + 0.22, M.tole, T.blanc, { sans: '' }); for (const a of [-0.33, 0.33]) for (const b of [-0.2, 0.2]) C.tube([x + a, y + 0.05, z + b], [x + a, y + 0.98, z + b], 0.014, M.tole, T.acier, 4); for (let i = 0; i < 6; i++) C.tour(x - 0.25 + i * 0.1, z + (i % 2) * 0.12 - 0.05, [[0.03, y + 0.88], [0.03, y + 0.97 + (i % 3) * 0.03], [0.015, y + 1.02 + (i % 3) * 0.03]], M.tole, [0x9a4b2a, 0x3f7a8c, 0xe9e6d8][i % 3], { seg: 7 }); O.ombre(E, x, y, z, 0.8, 0.6); }
  for (const h2 of [0.9, 1.4, 1.9]) { C.pave(S.x0, S.x0 + 0.36, y + h2, y + h2 + 0.03, -256.5, -249, M.tole, T.blanc, { sans: 'O', pas: 2 }); for (let i = 0; i < 26; i++) { const k = (i * 7919 + h2 * 100) % 97 / 97, z = -256.3 + i * 0.28; if (k < 0.2) continue; C.pave(S.x0 + 0.06, S.x0 + 0.3, y + h2 + 0.03, y + h2 + 0.14 + k * 0.2, z, z + 0.12 + k * 0.1, M.tole, [0xe9e6d8, 0x6fa58c, 0xc9d8dd, 0xb35a3a][i % 4], { sans: 'BO' }); } }
  // anneau d'examen
  { const x = -149.8, z = S.z1 - 3.0; C.geo(new THREE.TorusGeometry(1.25, 0.42, 14, 40).scale(1, 1, 1.2).translate(x, y + 1.55, z), M.tole, 0xe6eae8); C.geo(new THREE.TorusGeometry(0.86, 0.03, 6, 40).translate(x, y + 1.55, z - 0.3), M.lueur, [0.4, 1.5, 1.2]); C.pave(x - 0.36, x + 0.36, y + 0.86, y + 0.98, z - 2.6, z + 0.9, M.uni, 0xf0f1ec, { sans: '', pas: 0.6 }); C.pave(x - 0.25, x + 0.25, y, y + 0.86, z - 2.2, z - 0.8, M.tole, 0xd5dad8, { sans: 'B' }); O.bloc(x - 1.6, x + 1.6, y, y + 3, z - 0.5, z + 0.5); O.bloc(x - 0.4, x + 0.4, y, y + 1, z - 2.6, z, { noClimb: false }); O.ombre(E, x, y, z, 3, 1.4); }
  O.table(C, E, -163.5, y, -254.6, 0, 2.6, 1); O.chaise(C, -163.5, y, -255.8, Math.PI); O.ecran(C, E, -164, y + 1.12, -254.5, Math.PI, 0.9, 0.52, O.images.coeur, { pied: true }); O.armoire(C, E, S.x1 - 0.05, y, -254.6, Math.PI / 2, 7, 0xb9ccbf, 2.1);
  E.poser(E.case('croix', 200, 200, (g) => { g.fillStyle = '#2f8a50'; g.fillRect(70, 10, 60, 180); g.fillRect(10, 70, 180, 60); }), [-149.5, y + 3.1, S.z0 + 0.02], Math.PI, 1.3, 1.3); E.poser(E.texte('UN CACHOU ET ÇA REPART', { encre: '#3b5b48', w: 700, h: 90, famille: 'Georgia, serif' }), [-161.5, y + 3.6, S.z0 + 0.02], Math.PI, 4.6, 0.6);
  ombresObjets(ctx, 'infirmerie', O, E);
  return finir(C, E, mat, 'infirmerie', { secours: R.fin(mat, 'fort-lits') });
}

// ---------- MESS « LE POT DU FORT »
export function mess(ctx, O, E) {
  const S = SALLES.mess, y = YB, h = 5.4, pts = [[-133.5, -272], [-133.5, -278.5], [-126, -272], [-126, -278.5], [-118.8, -272], [-118.8, -278.5]], L = pts.map(([x, z]) => ({ x, y: y + 2.75, z, c: CHAUD, i: 11 }));
  L.push({ x: -126, y: y + 3.6, z: -287, c: CHAUD, i: 14 }, { x: -120, y: y + 3.6, z: -287, c: CHAUD, i: 14 }, { x: -132, y: y + 3.6, z: -287, c: CHAUD, i: 14 });
  const C = new Coque({ lampes: L, amb: [0.085, 0.07, 0.055], boite: [S.x0, S.x1, y, y + h, S.z0, S.z1] }), mat = matiereFort({ grille: { o: pts[0], pas: [7.4, 6.5], demi: [0.2, 0.2] }, plafond: y + 2.75, boite: [S.x0, S.x1, S.z0, S.z1], couleur: CHAUD.map((v) => v * 3), mur: [0.14, 0.10, 0.07] });
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + h, M.roche, T.roche); O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + h, M.roche, T.roche); O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.uni, 0xc9a873); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.uni, 0xc9a873, { trous: [[-127.6, -124.4, 3]] });
  C.plan([S.x0, y + h, S.z0], [24, 0, 0], [0, 0, 24], M.bois, 0x6b4a2c, { pas: 2 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1); C.plan([S.x0, y, S.z1], [24, 0, 0], [0, 0, -24], M.bois, 0x8a6138, { pas: 1.2 });
  for (let x = S.x0 + 3; x < S.x1; x += 4.5) C.pave(x - 0.14, x + 0.14, y + h - 0.4, y + h, S.z0, S.z1, M.bois, 0x4a321d, { sans: 'H', pas: 2 });
  for (const s of ['z-', 'z+']) for (const [a, b] of s === 'z-' ? [[S.x0, -127.9], [-124.1, S.x1]] : [[S.x0, S.x1]]) C.plan(s === 'z-' ? [b, y, S.z1 - 0.03] : [a, y, S.z0 + 0.03], [s === 'z-' ? a - b : b - a, 0, 0], [0, 1.15, 0], M.bois, 0x5c3f25, { pas: 1.5 });
  for (const [x, z] of pts) { // suspensions, tables, nappes à carreaux
    C.tour(x, z, [[0.38, y + 2.8], [0.12, y + 3.05], [0.04, y + 3.1]], M.tole, 0x9e2f22, { seg: 18 }); C.tour(x, z, [[0.36, y + 2.81], [0.1, y + 3.02]], M.uni, 0xe8d9b8, { seg: 18, dedans: true }); C.geo(new THREE.SphereGeometry(0.09, 10, 8).translate(x, y + 2.82, z), M.lueur, CHAUD.map((v) => v * 4)); C.tube([x, y + 3.1, z], [x, y + h, z], 0.01, M.uni, T.noir, 4);
    O.table(C, E, x, y, z, 0, 2.4, 1.05); E.poser(E.case('nappe', 192, 84, (g, w, hh) => { g.fillStyle = '#f3ecdc'; g.fillRect(0, 0, w, hh); g.fillStyle = 'rgba(176,42,34,.72)'; for (let i = 0; i < 16; i += 2) g.fillRect(i * 12, 0, 12, hh); g.fillStyle = 'rgba(176,42,34,.55)'; for (let i = 0; i < 7; i += 2) g.fillRect(0, i * 12, w, 12); }), [x, y + 0.756, z], 0, 2.36, 1.02, { sol: true });
    for (const s of [-1, 1]) O.banc(C, E, x, y, z + s * 0.95, 0, 2.3); for (const [a, b] of [[-0.6, 0.2], [0.3, -0.25], [0.8, 0.25]]) { C.tour(x + a, z + b, [[0.13, y + 0.765], [0.15, y + 0.785], [0, y + 0.775]], M.tole, 0xf2f0e8, { seg: 14 }); C.tour(x + a + 0.2, z + b, [[0.03, y + 0.76], [0.036, y + 0.86]], M.tole, 0xbfd0cc, { seg: 8 }); } C.tour(x, z, [[0.045, y + 0.76], [0.045, y + 0.94], [0.018, y + 1.0], [0.018, y + 1.06]], M.tole, 0x4a1420, { seg: 10 }); }
  // comptoir, étagères, tireuse à café, ardoise
  C.pave(-134, -117, y, y + 1.05, -286.4, -285.6, M.bois, 0x6b4424, { sans: 'B', pas: 1.3 }); C.pave(-134.2, -116.8, y + 1.05, y + 1.12, -286.6, -285.35, M.tole, 0xb9bdbb, { sans: '', pas: 1.4 }); O.bloc(-134.2, -116.8, y, y + 1.12, -286.6, -285.4, { noClimb: false }); O.ombre(E, -125.5, y, -285.9, 17, 1.4);
  for (const yy of [1.5, 2.05, 2.6]) { C.pave(-133, -119, y + yy, y + yy + 0.05, S.z0 + 0.03, S.z0 + 0.42, M.bois, 0x5c3f25, { sans: '', pas: 2 }); let q = yy * 100; for (let x = -132.8; x < -119.2; x += 0.19) { q = (q * 16807) % 2147483647; const k = q / 2147483647; if (k < 0.24) continue; const c = [0x2f4a2a, 0x5a1c1c, 0x8a6a2c, 0xc9c3b0, 0x2b3a55][Math.floor(k * 5)]; if (k < 0.8) C.tour(x, S.z0 + 0.22, [[0.042, y + yy + 0.05], [0.042, y + yy + 0.24], [0.015, y + yy + 0.31], [0.015, y + yy + 0.37]], M.tole, c, { seg: 7 }); else C.tour(x, S.z0 + 0.22, [[0.05, y + yy + 0.05], [0.055, y + yy + 0.16]], M.tole, 0xe6e2d6, { seg: 8 }); } }
  C.pave(-121.4, -119.7, y + 1.12, y + 1.85, -286.45, -285.8, M.tole, 0xb33a22, { sans: 'B', pas: 0.6 }); for (const a of [-121, -120.5, -120.1]) C.tube([a, y + 1.5, -285.8], [a, y + 1.42, -285.6], 0.03, M.tole, T.acier, 6); C.plan([-121.2, y + 1.68, -285.795], [1.3, 0, 0], [0, 0.09, 0], M.lueur, [1.2, 0.5, 0.15]);
  E.poser(E.case('ardoise', 420, 300, (g, w, hh) => { g.fillStyle = '#1d2321'; g.fillRect(0, 0, w, hh); g.strokeStyle = '#8b6239'; g.lineWidth = 14; g.strokeRect(0, 0, w, hh); g.fillStyle = '#f0ead6'; g.textAlign = 'center'; g.font = '800 34px Georgia, serif'; g.fillText('Le Pot du Fort', w / 2, 54); g.font = '24px Georgia, serif'; ['Quenelle de garnison', 'Gratinée du tunnelier', 'Tarte aux pralines (épuisée)', 'Café « Réveil-Zombie »'].forEach((t, i) => g.fillText(t, w / 2, 108 + i * 42)); }), [-128.4, y + 3.9, S.z0 + 0.02], Math.PI, 3.6, 2.4);
  // baby-foot
  { const x = -117, z = -282; C.pave(x - 0.75, x + 0.75, y + 0.62, y + 0.95, z - 0.42, z + 0.42, M.bois, 0x3e5f3a, { sans: '' }); C.plan([x - 0.68, y + 0.955, z + 0.35], [1.36, 0, 0], [0, 0, -0.7], M.uni, 0x2f7a3f); for (const a of [-0.6, 0.6]) for (const b of [-0.33, 0.33]) C.tube([x + a, y, z + b], [x + a, y + 0.62, z + b], 0.045, M.bois, 0x4a321d, 6); for (let i = 0; i < 8; i++) { const a = x - 0.6 + i * 0.171; C.tube([a, y + 1.02, z - 0.7], [a, y + 1.02, z + 0.7], 0.012, M.tole, T.acier, 5); for (const b of [-0.22, 0, 0.22]) C.pave(a - 0.02, a + 0.02, y + 0.94, y + 1.08, z + b - 0.03, z + b + 0.03, M.uni, i % 2 ? 0xc22f22 : 0x2f55b0, { sans: '' }); } O.bloc(x - 0.8, x + 0.8, y, y + 1.05, z - 0.5, z + 0.5, { noClimb: false }); O.ombre(E, x, y, z, 1.8, 1.2); }
  E.poser(E.texte('ICI, ON RACONTE', { encre: '#f0d79a', w: 620, h: 90, famille: 'Georgia, serif' }), [S.x0 + 0.03, y + 3.1, -276], -Math.PI / 2, 5, 0.72);
  return finir(C, E, mat, 'mess');
}

// ---------- CHAMBRÉE
export function chambree(ctx, O, E) {
  const S = SALLES.chambree, y = YB, h = 4.4, pl = O.plafonniers({ x0: S.x0, x1: S.x1, z0: S.z0, z1: S.z1, y: y + h - 0.3, nx: 4, nz: 2, demi: [1.2, 0.1], c: CHAUD, i: 11, force: 2.2 });
  const C = new Coque({ lampes: pl.lampes, amb: [0.075, 0.068, 0.06], boite: [S.x0, S.x1, y, y + h, S.z0, S.z1] }), mat = matiereFort({ ...pl.reflet });
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + h, M.beton, T.beton); O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + h, M.beton, T.beton); O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.beton, T.beton, { trous: [[-127.6, -124.4, 3]] }); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.beton, T.beton);
  C.plan([S.x0, y + h, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, S.z1 - S.z0], M.beton, T.clair, { pas: 2 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1); C.plan([S.x0, y, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, S.z0 - S.z1], M.bois, 0x7d5a38, { pas: 1.3 }); pl.dessiner(C, 0.3);
  const lit = (x, z, k) => { for (const [n, yy] of [[0, 0.45], [1, 1.55]]) { C.pave(x - 0.46, x + 0.46, y + yy - 0.06, y + yy, z - 1, z + 1, M.tole, T.vert, { sans: '' }); C.pave(x - 0.43, x + 0.43, y + yy, y + yy + 0.14, z - 0.97, z + 0.97, M.uni, 0xcfc8b4, { sans: 'B', pas: 0.6 }); C.pave(x - 0.45, x + 0.45, y + yy + 0.1, y + yy + 0.17, z - 0.98, z + 0.4, M.uni, [0x5b6648, 0x6b4a3a, 0x3f5666][(k + n) % 3], { sans: 'B', pas: 0.6 }); C.pave(x - 0.3, x + 0.3, y + yy + 0.13, y + yy + 0.25, z + 0.52, z + 0.9, M.uni, 0xeeeade, { sans: 'B' }); } for (const a of [-0.45, 0.45]) for (const b of [-0.98, 0.98]) C.tube([x + a, y, z + b], [x + a, y + 2.1, z + b], 0.028, M.tole, T.vert, 6); O.ombre(E, x, y, z, 1.2, 2.2); O.bloc(x - 0.48, x + 0.48, y, y + 1.75, z - 1, z + 1, { noClimb: false }); };
  for (let i = 0; i < 8; i++) lit(S.x0 + 1.3 + i * 2.62, S.z1 - 1.2, i); for (let i = 0; i < 7; i++) O.armoire(C, E, S.x0 + 2.61 + i * 2.62, y, S.z1 - 0.5, 0, 2, T.vert, 1.75);
  // guirlande, tapis, cantines au pied des lits, sac de frappe
  { const N = 60; let p0 = null; for (let i = 0; i <= N; i++) { const x = S.x0 + ((S.x1 - S.x0) * i) / N, p = [x, y + 3.5 - 0.35 * Math.sin((i / N) * Math.PI * 4) ** 2, -248.4]; if (p0) C.tube(p0, p, 0.008, M.uni, T.noir, 4); p0 = p; if (i % 2) C.geo(new THREE.SphereGeometry(0.045, 6, 5).translate(p[0], p[1] - 0.06, p[2]), M.lueur, [[3, 1.6, 0.6], [2.4, 0.5, 0.3], [0.6, 1.7, 1.2], [2.4, 1.9, 0.6]][(i >> 1) % 4]); }
    C.plan([-131.6, y + 0.012, -248.2], [8, 0, 0], [0, 0, -4.6], M.uni, 0x7a2f27, { pas: 1.4 }); C.plan([-131.3, y + 0.016, -248.5], [7.4, 0, 0], [0, 0, -4.0], M.uni, 0xc8a15a, { pas: 1.4 }); C.plan([-131.1, y + 0.020, -248.7], [7, 0, 0], [0, 0, -3.6], M.uni, 0x6a2a24, { pas: 1.4 });
    for (let i = 0; i < 8; i += 1) if (i % 3 !== 1) O.caisse(C, E, S.x0 + 1.3 + i * 2.62, y, S.z1 - 2.6, 0, 0.85, 0.42, 0.45, [T.vert, T.bleu, 0x5b4a33][i % 3]);
    C.tube([S.x1 - 1.6, y + 2.1, -254.6], [S.x1 - 1.6, y + h, -254.6], 0.015, M.tole, T.acier, 4); C.tour(S.x1 - 1.6, -254.6, [[0, y + 0.9], [0.17, y + 0.95], [0.19, y + 1.5], [0.17, y + 2.05], [0, y + 2.12]], M.tole, 0x8c2f22, { seg: 14 }); O.bloc(S.x1 - 1.8, S.x1 - 1.4, y, y + 2.1, -254.8, -254.4); }
  O.armoire(C, E, -133, y, S.z0 + 0.03, Math.PI, 9, T.vert); O.armoire(C, E, -120.6, y, S.z0 + 0.03, Math.PI, 7, T.vert);
  O.table(C, E, -127.6, y, -248.9 - 1.6, 0, 1.8, 0.9); O.chaise(C, -128, y, -249.4, 0); O.chaise(C, -127.1, y, -251.6, Math.PI);
  E.poser(E.texte('EXTINCTION DES FEUX : 22 H', { fond: '#e9e3d2', encre: '#1c1c1c', w: 620, h: 110, sous: 'sauf fin du monde' }), [-126, y + 3.7, S.z0 + 0.02], Math.PI, 3.2, 0.57);
  [['MONT BLANC', '#2b4a6b'], ['LES CANUTS EN TOURNÉE', '#7a2b2b'], ['VTT DE LA SARRA', '#2f6b43']].forEach(([t, c], i) => E.poser(E.case(`affiche-${t}`, 180, 250, (g, w, hh) => { g.fillStyle = c; g.fillRect(0, 0, w, hh); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); if (i === 0) { g.moveTo(10, 190); g.lineTo(80, 60); g.lineTo(120, 120); g.lineTo(140, 95); g.lineTo(172, 190); } else if (i === 1) for (let k = 0; k < 9; k++) g.rect(20 + k * 16, 60 + (k % 3) * 12, 8, 110); else { g.arc(55, 150, 30, 0, 7); g.moveTo(155, 150); g.arc(125, 150, 30, 0, 7); } g.fill(); g.font = '800 18px system-ui'; g.textAlign = 'center'; g.fillText(t, w / 2, 226, w - 16); }), [S.x1 - 0.02, y + 1.9, -253 + i * 2.6], Math.PI / 2, 1.1, 1.53));
  return finir(C, E, mat, 'chambree');
}

// ---------- SILO : on le regarde derrière la vitre. L'intercepteur est un jouet de feu d'artifice (inventé)
export function silo(ctx, O, E) {
  const S = SALLES.silo, y = YB, h = 6.5, X = -90, R = 11.5, L = [{ x: -107.5, y: y + 6, z: CZ - 3, c: CHAUD, i: 10 }, { x: -107.5, y: y + 6, z: CZ + 3, c: CHAUD, i: 10 }];
  for (let k = 0; k < 5; k++) for (const a of [0.8, 2.4, 3.9, 5.5]) L.push({ x: X + Math.cos(a) * (R - 0.7), y: y - 10 + k * 7, z: CZ + Math.sin(a) * (R - 0.7), c: k % 2 ? [1, 0.5, 0.22] : CHAUD, i: 14, libre: true });
  const C = new Coque({ lampes: L, amb: [0.05, 0.05, 0.055], plans: [[1, y, 1]] }), mat = matiereFort({ mur: [0.12, 0.10, 0.08] });
  O.mur(C, 'z+', S.z0, S.x0, S.x1, y, y + h, M.beton, T.beton); O.mur(C, 'z-', S.z1, S.x0, S.x1, y, y + h, M.beton, T.beton); O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + h, M.beton, T.beton, { trous: [[CZ - 2, CZ + 2, 3.6]] });
  C.plan([S.x0, y + h, S.z0], [S.x1 - S.x0, 0, 0], [0, 0, 12], M.beton, T.clair, { pas: 2 }); O.bloc(S.x0, S.x1, y + h, y + h + 0.5, S.z0, S.z1); C.plan([S.x0, y, S.z1], [S.x1 - S.x0, 0, 0], [0, 0, -12], M.cire, T.sol, { pas: 1.3 });
  // baie vitrée
  const x1 = S.x1; O.mur(C, 'x-', x1, S.z0, S.z1, y, y + 0.9, M.beton, T.beton); O.mur(C, 'x-', x1, S.z0, S.z1, y + 5, y + h, M.beton, T.beton); O.bloc(x1, x1 + 0.4, y, y + h, S.z0, S.z1);
  C.pave(x1 - 0.5, x1, y + 0.86, y + 0.92, S.z0, S.z1, M.tole, T.acier, { sans: '' }); for (let z = S.z0; z <= S.z1 + 0.1; z += 3) C.pave(x1 - 0.1, x1 + 0.1, y + 0.9, y + 5, z - 0.07, z + 0.07, M.tole, T.sombre, { sans: '' });
  const tr = Math.asin(6 / R); C.tour(X, CZ, [[R, y - 13], [R, y - 6], [R, y + 0.9]], M.beton, T.beton, { seg: 60, dedans: true }); C.tour(X, CZ, [[R, y + 0.9], [R, y + 5]], M.beton, T.beton, { seg: 50, dedans: true, a0: -Math.PI + tr, a1: Math.PI - tr }); C.tour(X, CZ, [[R, y + 5], [R, y + 14], [R, y + 24], [2, y + 26]], M.beton, T.beton, { seg: 60, dedans: true }); C.tour(X, CZ, [[R, y - 13], [0, y - 13]], M.beton, T.sombre, { seg: 40 });
  for (const s of [-1, 1]) C.plan(s > 0 ? [X - Math.cos(tr) * R, y + 0.9, CZ + 6] : [x1, y + 0.9, CZ - 6], [s > 0 ? x1 - (X - Math.cos(tr) * R) : X - Math.cos(tr) * R - x1, 0, 0], [0, 4.1, 0], M.beton, T.beton);
  C.plan([x1, y + 5, CZ - 6.05], [3.4, 0, 0], [0, 0, 12.1], M.beton, T.beton); C.plan([x1, y + 0.9, CZ + 6.05], [3.4, 0, 0], [0, 0, -12.1], M.beton, T.beton);
  for (let k = 0; k < 5; k++) { const yy = y - 10 + k * 7; C.tour(X, CZ, [[R - 0.05, yy - 0.1], [R - 0.12, yy - 0.1], [R - 0.12, yy + 0.1], [R - 0.05, yy + 0.1]], M.lueur, (k % 2 ? [1, 0.45, 0.15] : CHAUD).map((v) => v * 1.7), { seg: 60, dedans: true }); C.tour(X, CZ, [[R - 1.6, yy + 2.4], [R, yy + 2.4]], M.grille, T.acier, { seg: 48 }); for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283, b = ((i + 1) / 48) * 6.283, p = (t, hh) => [X + Math.cos(t) * (R - 1.6), yy + hh, CZ + Math.sin(t) * (R - 1.6)]; C.tube(p(a, 3.4), p(b, 3.4), 0.03, M.tole, T.jaune, 4); if (i % 3 === 0) C.tube(p(a, 2.4), p(a, 3.4), 0.03, M.tole, T.jaune, 4); } }
  // « L'Étincelle » : fusée de bande dessinée, à damier
  const p = [[1.0, -12], [1.25, -9], [1.7, -6], [1.9, -1], [1.85, 4], [1.5, 9], [0.9, 13], [0.25, 15.6], [0, 16]]; for (let i = 0; i + 1 < p.length; i++) C.tour(X, CZ, [[p[i][0], y + p[i][1]], [p[i + 1][0], y + p[i + 1][1]]], M.tole, i % 2 ? 0xeae6da : 0xd4552a, { seg: 28 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.785, c = Math.cos(a), s = Math.sin(a), q = (r, hh, e) => [X + c * r - s * e, y + hh, CZ + s * r + c * e]; for (const e of [1, -1]) { const v = [q(1.2, -7, 0.08 * e), q(3.6, -12.4, 0.05 * e), q(3.3, -9.6, 0.05 * e), q(1.7, -4.2, 0.08 * e)], n = [-s * e, 0, c * e], b = v.map((w) => C.v(w, n, [w[0], w[1]], M.tole, [0.12, 0.3, 0.36])); if (e > 0) C.idx.push(b[0], b[2], b[1], b[0], b[3], b[2]); else C.idx.push(b[0], b[1], b[2], b[0], b[2], b[3]); } }
  E.poser(E.texte('L’ÉTINCELLE', { encre: '#e9e3d2', w: 560, h: 110, famille: 'Georgia, serif' }), [x1 - 0.02, y + 5.75, CZ], Math.PI / 2, 5, 0.95); E.poser(E.texte('RÉSERVÉE AUX MISSIONS', { fond: '#d4602a', w: 620, h: 90, sous: 'On ne touche pas. On ne souffle pas dessus.' }), [-107.5, y + 2.4, S.z0 + 0.02], Math.PI, 4.2, 0.62);
  O.console(C, E, -105.2, y, CZ - 3.6, -Math.PI / 2, 3, [O.images.barres, O.images.meteo, O.images.plan], 61); O.console(C, E, -105.2, y, CZ + 3.6, -Math.PI / 2, 3, [O.images.courbes, O.images.texte, O.images.radar], 62);
  return finir(C, E, mat, 'silo');
}

// ---------- GRAND HANGAR
export function hangar(ctx, O, E) {
  const S = SALLES.hangar, y = YB, W = 24, HM = 8.5, HT = 18.5, pl = O.plafonniers({ x0: S.x0 + 6, x1: S.x1 - 6, z0: S.z0, z1: S.z1, y: y + 14.2, nx: 4, nz: 8, demi: [0.32, 2.0], c: NEUTRE, i: 62, force: 4.2 });
  const L = [...pl.lampes, { x: -215, y: y + 9.6, z: -178, c: CHAUD, i: 10 }], C = new Coque({ lampes: L, amb: [0.07, 0.075, 0.08], plans: [[1, y, 1], [0, S.x0, 1], [0, S.x1, -1], [2, S.z0, 1], [2, S.z1, -1]] }), mat = matiereFort({ ...pl.reflet, mur: [0.13, 0.12, 0.10] });
  const p = arc(W, HM, HT, 26);
  C.voute('z', AX, y, p.slice(2, -2), S.z0, S.z1, M.roche, T.roche, { pas: 2.4 }); // voûte de roche
  O.mur(C, 'x+', S.x0, S.z0, S.z1, y, y + HM, M.beton, T.beton, { pas: 1.9 }); O.mur(C, 'x-', S.x1, S.z0, S.z1, y, y + HM, M.beton, T.beton, { pas: 1.9 });
  for (let z = S.z0 + 4.75; z < S.z1; z += 9.5) { C.voute('z', AX, y, arc(W - 0.35, HM - 0.2, HT - 0.45, 26), z - 0.45, z + 0.45, M.beton, T.clair, { pas: 1 }); for (const s of [-1, 1]) { C.voute('z', AX, y, arc(W, HM, HT, 26).map((q) => q), z + s * 0.45, z + s * 0.46, M.beton, T.sombre, { pas: 1 }); C.pave(AX + s * (W - 0.22) - 0.22, AX + s * (W - 0.22) + 0.22, y, y + HM, z - 0.45, z + 0.45, M.beton, T.clair, { sans: 'BH', pas: 2 }); } }
  // pignons : baies du sas (nord) et de la piste (sud)
  const pignon = (z, s, lb, hb) => { const n = 30; for (let i = 0; i < n; i++) { const a0 = -W + (2 * W * i) / n, a1 = -W + (2 * W * (i + 1)) / n, ht = (a) => (Math.abs(a) >= W - 0.01 ? HM : HM + (HT - HM) * Math.sqrt(1 - (a / W) ** 2)), bas = Math.abs((a0 + a1) / 2) < lb ? hb : 0, hh = [ht(a0), ht(a1)], N = [0, 0, s], m = 7, b0 = C.pos.length / 3; for (let j = 0; j <= m; j++) for (const [a, H] of [[a0, hh[0]], [a1, hh[1]]]) C.v([AX + a, y + bas + ((H - bas) * j) / m, z], N, [a, bas + ((H - bas) * j) / m], M.beton, C.teintePignon ??= [0.45, 0.43, 0.38]); for (let j = 0; j < m; j++) { const e = b0 + j * 2; if (s > 0) C.idx.push(e, e + 1, e + 3, e, e + 3, e + 2); else C.idx.push(e, e + 3, e + 1, e, e + 2, e + 3); } } for (const q of [-1, 1]) O.bloc(AX + q * lb, AX + q * W, y - 0.5, y + HT, z, z - s * 0.6); O.bloc(AX - lb, AX + lb, y + hb, y + HT, z, z - s * 0.6); };
  pignon(S.z0, 1, 6.4, 7.6); pignon(S.z1, -1, 9.6, 10.6); O.bloc(S.x0, S.x1, y + HT - 1, y + HT + 0.5, S.z0, S.z1);
  tympan(C, 'z', S.z1 - 0.05, AX, y, arc(9, 5, 10.6, 18), 9.7, 10.7, -1);
  O.cadre(C, 'z', S.z0 + 0.1, AX, y, 12.3, 7.6, 0.5, T.jaune, 0.4); O.cadre(C, 'z', S.z1 - 0.1, AX, y, 18.6, 10.6, 0.5, T.jaune, 0.5);
  // sol : résine, axe de roulage, emplacement de l'avion, hachures
  C.plan([S.x0, y, S.z1], [2 * W, 0, 0], [0, 0, -(S.z1 - S.z0)], M.cire, T.solHangar, { pas: 1.7 });
  ligneSol(C, AX - 0.12, AX + 0.12, -204, S.z1, y + 0.012, T.jaune); for (const s of [-1, 1]) { ligneSol(C, AX + s * 8.6 - 0.08, AX + s * 8.6 + 0.08, -172, S.z1, y + 0.012, 0xd8d6cb); for (let z = -204; z < S.z1; z += 1.2) C.plan([AX + s * 21.4 - 0.4, y + 0.012, z + 0.6], [0.8, 0, 0], [0, 0, -0.6], M.uni, T.jaune, { pas: 1e9 }); }
  C.tour(AX, -160, [[8.4, y + 0.013], [8.2, y + 0.013]], M.uni, 0xd8d6cb, { seg: 64 });
  E.poser(E.texte('01', { encre: '#d8d6cb', w: 200, h: 160 }), [AX + 5.6, y + 0.02, -146], Math.PI, 3.2, 2.6, { sol: true });
  E.poser(E.case('embleme', 256, 256, (g) => embleme(g, 128, 128, 116, 'rgba(230,224,205,.8)')), [AX, y + 0.02, -190], Math.PI, 9, 9, { sol: true });
  pl.dessiner(C, 1.6);
  // pont roulant (rails ; la poutre : index.js), gaines, tuyaux
  for (const s of [-1, 1]) { C.pave(AX + s * 22.6 - 0.25, AX + s * 22.6 + 0.25, y + 8.7, y + 9.2, S.z0, S.z1, M.tole, T.orange, { sans: '', pas: 4 }); O.tuyau(C, [[AX + s * 23.4, y + 7.6, S.z0], [AX + s * 23.4, y + 7.6, S.z1]], 0.32, 0x9aa1a6, { seg: 12 }); O.tuyau(C, [[AX + s * 23.6, y + 6.9, S.z0], [AX + s * 23.6, y + 6.9, S.z1]], 0.1, s > 0 ? T.bleu : T.orange); }
  // vigie : passerelle vitrée côté ouest, escalier
  { const V = SALLES.passerelle, yy = V.sol, x1 = V.x1; C.pave(V.x0, x1, yy - 0.3, yy, V.z0, V.z1, M.beton, T.beton, { sans: '', pas: 1.8 }); O.bloc(V.x0, x1, yy - 0.3, yy, V.z0, V.z1 - 1); O.bloc(-216.4, x1, yy - 0.3, yy, V.z1 - 1, V.z1); // (rien en haut des marches : on y bute)
    C.plan([V.x0, yy + 0.01, V.z1], [x1 - V.x0, 0, 0], [0, 0, -(V.z1 - V.z0)], M.cire, 0x4d565d, { pas: 1.4 }); for (let z = V.z0; z <= V.z1 + 0.1; z += 6) { C.pave(x1 - 0.35, x1, y, yy - 0.3, z - 0.18, z + 0.18, M.tole, T.sombre, { sans: '' }); O.bloc(x1 - 0.4, x1, y, yy, z - 0.2, z + 0.2); }
    // cabine vitrée au milieu
    const a = -190, b = -168; C.pave(x1 - 0.12, x1, yy, yy + 0.95, a, b, M.tole, T.bleu, { sans: 'B', pas: 1.4 }); for (let z = a; z <= b + 0.1; z += 2.75) C.pave(x1 - 0.1, x1, yy + 0.95, yy + 2.7, z - 0.05, z + 0.05, M.tole, T.noir, { sans: '' }); C.pave(V.x0, x1 + 0.5, yy + 2.7, yy + 3.0, a - 0.2, b + 0.2, M.tole, T.bleu, { sans: '', pas: 2 }); O.bloc(x1 - 0.15, x1, yy, yy + 3, a, b); O.gardeCorps(C, x1 - 0.1, V.z0, x1 - 0.1, a, yy); O.gardeCorps(C, x1 - 0.1, b, x1 - 0.1, V.z1, yy); O.gardeCorps(C, V.x0 + 0.1, V.z0 + 0.05, x1 - 0.1, V.z0 + 0.05, yy); O.gardeCorps(C, -216.4, V.z1 - 0.05, x1 - 0.1, V.z1 - 0.05, yy);
    O.console(C, E, x1 - 0.85, yy, -183, -Math.PI / 2, 5, [O.images.radar, O.images.meteo, O.images.plan, O.images.barres], 71); O.console(C, E, x1 - 0.85, yy, -174.6, -Math.PI / 2, 5, [O.images.courbes, O.images.texte, O.images.radar, O.images.meteo], 72); O.chaise(C, x1 - 2.1, yy, -183.4, -1.4); O.chaise(C, x1 - 2.2, yy, -175, -1.7);
    E.poser(E.texte('VIGIE', { fond: '#1d5f73', w: 300, h: 84 }), [x1 + 0.52, yy + 2.86, -179], -Math.PI / 2, 2.4, 0.3 * 1.6);
    const sE = SALLES.escalier, n = 24; for (let i = 0; i < n; i++) { const z0 = -149.6 - ((i + 1) * 10.4) / n, hh = (5.2 * (i + 1)) / n; C.pave(sE.x0 + 0.1, sE.x1, y + hh - 0.05, y + hh, z0, z0 + 0.46, M.grille, T.acier, { sans: '' }); } C.geo(new THREE.BoxGeometry(0.08, 0.3, 11.65).rotateX(Math.atan2(5.2, 10.4)).translate(sE.x1, y + 2.5, -154.8), M.tole, T.jaune); for (let i = 0; i <= 6; i++) { const z = -149.6 - (i / 6) * 10.4, hh = (5.2 * i) / 6; C.tube([sE.x1, y + hh, z], [sE.x1, y + hh + 1.05, z], 0.028, M.tole, T.jaune, 6); } C.tube([sE.x1, y + 1.05, -149.6], [sE.x1, y + 6.25, -160], 0.03, M.tole, T.jaune, 6); O.seg(sE.x1, -149.6, sE.x1, -160, y, y + 6.2); }
  // atelier (est) : établis, échafaudage roulant, palans, chariots
  for (const z of [-200, -194, -152]) { O.table(C, E, S.x1 - 1.4, y, z, Math.PI / 2, 4, 1.1, 0.95, T.acier, M.tole); C.pave(S.x1 - 0.4, S.x1 - 0.32, y + 1.2, y + 2.6, z - 2, z + 2, M.tole, 0x44606b, { sans: '', pas: 1.4 }); let q = Math.round(-z * 13); for (let i = 0; i < 16; i++) { q = (q * 16807) % 2147483647; const k = q / 2147483647, a = z - 1.8 + i * 0.23; C.pave(S.x1 - 0.46, S.x1 - 0.41, y + 1.4 + k * 0.3, y + 1.8 + k * 0.6, a, a + 0.05 + k * 0.06, M.tole, [T.acier, T.orange, T.jaune][i % 3], { sans: '' }); } }
  O.armoire(C, E, S.x1 - 0.05, y, -187, Math.PI / 2, 10, 0x8c3a22, 2); for (const [x, z, c, l, h, pr, cp] of [[-174.4, -181.5, T.vert, 2.2, 1.2, 1.3, 1.57], [-174.2, -179, T.bleu, 1.6, 0.9, 1.2, 1.5], [-174.3, -181.6, T.orange, 1.2, 0.7, 0.9, 1.4], [-213, -200, T.vert, 2.4, 1.3, 1.4, 0], [-209.8, -200.2, T.vert, 2.4, 1.3, 1.4, 0.05], [-211.6, -200, T.orange, 1.8, 0.9, 1.2, 0.1]]) O.caisse(C, E, x, c === T.orange ? y + (x < -200 ? 1.3 : 1.2) : y, z, cp, l, h, pr, c);
  for (const [x, z] of [[-173.4, -170], [-173.4, -169.3], [-174.1, -169.6], [-216.5, -140], [-216.4, -139.2]]) O.fut(C, E, x, y, z, z > -160 ? T.orange : T.bleu);
  { const x = -207.5, z = -158; for (const a of [-1.2, 1.2]) for (const b of [-0.8, 0.8]) C.tube([x + a, y + 0.15, z + b], [x + a, y + 3.4, z + b], 0.035, M.tole, T.jaune, 6); for (const hh of [1.2, 2.3]) { C.pave(x - 1.25, x + 1.25, y + hh, y + hh + 0.06, z - 0.85, z + 0.85, M.grille, T.acier, { sans: '' }); } for (const b of [-0.8, 0.8]) { C.tube([x - 1.2, y + 3.4, z + b], [x + 1.2, y + 3.4, z + b], 0.03, M.tole, T.jaune, 6); C.tube([x - 1.2, y + 0.2, z + b], [x + 1.2, y + 1.2, z + b], 0.02, M.tole, T.jaune, 5); } O.bloc(x - 1.3, x + 1.3, y, y + 3.4, z - 0.9, z + 0.9); O.ombre(E, x, y, z, 2.8, 2); }
  { // tracteur de piste
    const x = -186, z = -147, cp = 0.35; C.ici(x, y, z, cp); C.pave(-0.8, 0.8, 0.35, 0.95, -1.5, 1.5, M.tole, T.jaune, { sans: '', pas: 1 }); C.pave(-0.7, 0.7, 0.95, 1.35, -1.45, -0.3, M.tole, T.jaune, { sans: 'B' }); C.pave(-0.5, 0.5, 0.95, 1.1, 0.3, 0.8, M.uni, T.noir); C.pave(-0.5, 0.5, 1.1, 1.6, 0.75, 0.88, M.uni, T.noir); C.tube([0.2, 1.3, -0.25], [0.2, 1.55, 0.0], 0.03, M.uni, T.noir, 5); for (const a of [-0.8, 0.8]) for (const b of [-1, 1]) C.geo(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16).rotateZ(Math.PI / 2).translate(a, 0.42, b), M.uni, 0x1b1d1f); C.ici(null); O.ombre(E, x, y, z, 2, 3.3, cp); O.bloc(x - 1.2, x + 1.2, y, y + 1.4, z - 1.5, z + 1.5, { noClimb: false }); }
  E.poser(E.texte('FORT DES GONES', { encre: '#e9e3d2', w: 1000, h: 130, famille: 'Georgia, serif' }), [AX, y + 12.4, S.z0 + 0.03], Math.PI, 19, 2.4); E.poser(E.texte('PISTE → LYON', { encre: '#e2a81e', w: 700, h: 110 }), [AX, y + 12.6, S.z1 - 0.03], 0, 13, 2);
  E.poser(E.texte('ATELIER DE ZITA', { fond: '#8c3a22', encre: '#f7e6c0', w: 560, h: 90, sous: 'rendez les clés de 13' }), [S.x1 - 0.03, y + 3.4, -194], Math.PI / 2, 4.4, 0.7);
  ombresObjets(ctx, 'hangar', O, E);
  return finir(C, E, mat, 'hangar');
}

// ---------- PISTE SOUTERRAINE (les barrettes qui courent : index.js)
export function piste(ctx, O, E) {
  const S = SALLES.piste, y = YB, a = 9, L = []; for (let z = S.z0 + 6; z < S.z1; z += 12) for (const s of [-1, 1]) L.push({ x: AX + s * 6.4, y: y + 8.3, z, c: s > 0 ? CHAUD : NEUTRE, i: 26 });
  // (234 m de long : chaque sommet n'est éclairé que par les lampes à moins de 26 m)
  const C = new Coque({ lampes: L, amb: [0.055, 0.058, 0.062], plans: [[1, y, 1]] }), eclat = C.eclat; C.eclat = function (p, n) { this.lampes = L.filter((l) => Math.abs(l.z - p[2]) < 26); const e = eclat.call(this, p, n); return e; };
  const mat = matiereFort({ grille: { o: [AX + 6.4, S.z0 + 6], pas: [12.8, 12], demi: [0.2, 2.2] }, plafond: y + 8.3, boite: [S.x0, S.x1, S.z0, S.z1], couleur: NEUTRE.map((v) => v * 3), mur: [0.09, 0.085, 0.08] });
  const p = arc(a, 5, 10.6, 18), fin = 78; C.voute('z', AX, y, p.slice(2, -2), S.z0, fin, M.roche, T.roche, { pas: 2 }); C.voute('z', AX, y, p.slice(0, 3), S.z0, S.z1 + 0.6, M.beton, T.beton, { pas: 2.4 }); C.voute('z', AX, y, p.slice(-3), S.z0, S.z1 + 0.6, M.beton, T.beton, { pas: 2.4 }); C.voute('z', AX, y, p.slice(2, -2), fin, S.z1 + 0.6, M.beton, T.clair, { pas: 2 });
  for (const s of [-1, 1]) O.bloc(AX + s * a, AX + s * (a + 0.8), y - 1, y + 7, S.z0, S.z1 + 0.6); O.bloc(S.x0, S.x1, y + 10.2, y + 11.2, S.z0, S.z1 + 0.6);
  for (let z = S.z0 + 12; z < S.z1; z += 12) C.voute('z', AX, y, arc(a - 0.2, 5, 10.35, 18), z - 0.3, z + 0.3, M.beton, T.sombre, { pas: 1 });
  C.plan([S.x0, y, S.z1 + 0.8], [2 * a, 0, 0], [0, 0, -(S.z1 + 0.8 - S.z0)], M.cire, 0x474e52, { pas: 2 });
  for (const l of L) { C.pave(l.x - 0.28, l.x + 0.28, l.y - 0.02, l.y + 0.14, l.z - 2.3, l.z + 2.3, M.tole, T.sombre, { sans: '' }); C.plan([l.x - 0.2, l.y - 0.03, l.z - 2.2], [0.4, 0, 0], [0, 0, 4.4], M.lueur, l.c.map((v) => v * 3), { pas: 1e9 }); C.tube([l.x, l.y + 0.1, l.z], [l.x, l.y + 0.9, l.z], 0.02, M.uni, T.noir, 4); }
  for (let z = S.z0; z < S.z1; z += 9) ligneSol(C, AX - 0.16, AX + 0.16, z, z + 4.5, y + 0.012, 0xe6e4d8); for (const s of [-1, 1]) ligneSol(C, AX + s * 7.6 - 0.1, AX + s * 7.6 + 0.1, S.z0, S.z1, y + 0.012, T.jaune);
  for (const s of [-1, 1]) { O.tuyau(C, [[AX + s * 8.75, y + 4.4, S.z0], [AX + s * 8.75, y + 4.4, S.z1]], 0.14, s > 0 ? T.orange : T.bleu); C.pave(AX + s * 8.96 - 0.03, AX + s * 8.96 + 0.03, y + 1.5, y + 2.1, S.z0, S.z1, M.uni, s > 0 ? T.orange : T.jaune, { sans: '', pas: 5 }); }
  for (const [z, t] of [[-110, '200'], [-60, '150'], [-10, '100'], [40, '50']]) for (const s of [-1, 1]) E.poser(E.texte(t, { encre: '#e9e3d2', w: 220, h: 130 }), [AX + s * 8.92, y + 3.2, z], (s * Math.PI) / 2, 2.6, 1.5);
  E.poser(E.texte('SOUFFLE — NE PAS STATIONNER', { fond: '#b3221a', w: 760, h: 90 }), [S.x0 + 0.06, y + 3.2, -124], -Math.PI / 2, 5.6, 0.66);
  return finir(C, E, mat, 'piste');
}

// ---------- LA BOULE, dedans (antenne, dalles : index.js)
export function boule(ctx, O, E) {
  const { x: X, z: Z, r: R, y: YC } = RADOME, y = YR, L = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; L.push({ x: X + Math.cos(a) * 7.6, y: y + 0.6, z: Z + Math.sin(a) * 7.6, c: [0.75, 0.9, 1], i: 7, libre: true }); }
  const C = new Coque({ lampes: L, amb: [0.42, 0.45, 0.48], plans: [[1, y, 1]] }), mat = matiereFort({ mur: [0.3, 0.33, 0.36] });
  C.tour(X, Z, [[RADOME.rSol, y], [4.5, y], [1.5, y]], M.cire, 0x5b666d, { seg: 64 }); C.tour(X, Z, [[8.1, y + 0.012], [7.9, y + 0.012]], M.uni, T.jaune, { seg: 64 });
  C.tour(X, Z, [[8.55, y], [8.5, y + 0.55], [8.2, y + 0.6]], M.tole, 0x7d868c, { seg: 64, dedans: true }); C.tour(X, Z, [[8.35, y + 0.62], [8.45, y + 0.72]], M.lueur, [0.5, 1.2, 1.5], { seg: 64, dedans: true });
  C.tour(X, Z, [[1.9, y], [1.9, y + 0.5], [1.25, y + 0.9], [1.05, y + 5.2], [1.4, y + 5.5], [1.4, y + 5.9], [0, y + 5.9]], M.tole, 0xd4d8d6, { seg: 28 }); O.bloc(X - 1.5, X + 1.5, y, y + 6, Z - 1.5, Z + 1.5);
  for (let i = 0; i < 28; i++) { const a = ((i + 0.5) / 28) * 6.283; if (Math.cos(a) < -0.985) continue; const b = a + 0.2244; O.seg(X + Math.cos(a) * 8.6, Z + Math.sin(a) * 8.6, X + Math.cos(b) * 8.6, Z + Math.sin(b) * 8.6, y - 0.2, y + 6); }
  O.console(C, E, X + 3.2, y, Z - 6.1, 0.45, 3, [O.images.radar, O.images.meteo, O.images.courbes], 81); O.armoire(C, E, X + 5.2, y, Z + 5.4, -2.4 + Math.PI, 5, 0xc4cccd, 2); O.caisse(C, E, X - 3.4, y, Z + 6.5, 0.4, 1.4, 0.8, 0.8);
  // vestibule à travers la coque
  const x0 = X - 11.2, x1 = X - 8.3; for (const s of [-1, 1]) C.pave(x0, x1, y, y + 2.75, Z + s * 1.25 - 0.08, Z + s * 1.25 + 0.08, M.tole, T.blanc, { sans: 'B' }); C.pave(x0, x1, y + 2.6, y + 2.78, Z - 1.33, Z + 1.33, M.tole, T.blanc, { sans: '' }); C.plan([x0, y + 0.02, Z + 1.2], [x1 - x0, 0, 0], [0, 0, -2.4], M.grille, T.acier); for (const s of [-1, 1]) O.bloc(x0, x1, y, y + 2.8, Z + s * 1.2, Z + s * 1.4);
  E.poser(E.texte('LA BOULE', { fond: '#d4602a', w: 420, h: 90 }), [x0 - 0.02, y + 2.95, Z], Math.PI / 2, 2.2, 0.47); E.poser(E.texte('ELLE TOURNE. PAS VOUS.', { encre: '#2b3338', w: 620, h: 80 }), [X - 1.05, y + 2.2, Z], Math.PI / 2, 1.9, 0.25);
  return finir(C, E, mat, 'boule');
}
void YA; void SOMMET;
