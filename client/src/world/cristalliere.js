import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHuman } from './human.js';
import { garderVisage, swapForAvatar } from './avatars.js';
import { makeGlowSprite } from './utils.js';
import { donnerVisage } from './visages.js';
import { atelier } from './restoBouchon.js';
import { MARQUES, dessinerAtlas } from './canutAtlas.js';
import { Soupe, TEINTES, aleas, bellePiece, matiereCristal, pointe } from './cristalModele.js';
import { mettreBijoux, pourEtal } from './bijoux.js';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { MINERAUX, PIECES, foursDuJour, jourDe, lieuDe, pistesDuJour } from '../../../shared/cristaux.js';
import { REPLIQUES } from '../../../shared/cristaux-textes.js';

// CHEZ SÉRAPHINE, CRISTALLIÈRE (24/12/2026) : un petit chalet-boutique rue du Docteur
// Paccard, à trente pas du départ, où l'on rapporte ses cristaux et où ils deviennent des
// bijoux. On entre à pied, comme au Bouchon des Gones (même recette : un vrai trou pour la
// porte, la salle peinte de sa propre lumière). La vitrine du fond montre la plus belle
// pointe de chaque minéral, avec le nom de qui l'a trouvée ; l'ardoise donne les pistes du
// jour. Personnage et enseigne inventés ; ce qu'elle raconte est vrai (docs/CRISTAUX.md).
//
// Repère : x à droite quand on regarde la façade, z vers la rue, y depuis le plancher.
const P0 = [14.3, 45.1], CAP = 1.66;            // milieu du chalet, façade vers la rue
const X0 = -3.3, X1 = 3.3, Z0 = -2.7, Z1 = 2.5, EP = 0.2;
const HM = 2.6, HF = 4.5, PENTE = (HF - HM) / X1; // haut des murs, faîtage
const VU = 60;

const dernier = {};
/** une réplique de Séraphine : { texte, voix, mine }, jamais deux fois la même d'affilée */
export function replique(cle, rang = null) {
  const l = REPLIQUES[cle];
  let i = rang;
  if (i == null) { do i = Math.floor(Math.random() * l.length); while (l.length > 1 && i === dernier[cle]); dernier[cle] = i; }
  i = Math.max(0, Math.min(l.length - 1, i));
  return { texte: EN ? l[i][1] : l[i][0], voix: EN ? null : `cristaux/${cle}_${i}`, mine: l[i][2] };
}

export function buildCristalliere(ctx, { H, patch, hiver = false }) {
  const c = Math.cos(CAP), s = Math.sin(CAP);
  const monde = (x, z) => [P0[0] + c * x + s * z, P0[1] - s * x + c * z];
  const local = (x, z) => { const a = x - P0[0], b = z - P0[1]; return [a * c - b * s, a * s + b * c]; };
  const SOL = Math.max(...[[X0, Z0], [X1, Z0], [X1, Z1], [X0, Z1], [0, 0]].map(([x, z]) => H(...monde(x, z)))) + 0.06;
  const G = new THREE.Group();
  G.position.set(P0[0], SOL, P0[1]); G.rotation.y = CAP; G.name = 'cristalliere';
  ctx.scene.add(G);

  // --- lumière cuite : le jour de la vitrine et de la porte, puis les lampes -------------
  const FEN = [-2.6, 0.55, 0.78, 2.2], PORTE = [1.15, 2.25, 2.12], PETITE = [-0.95, 0.35, 1.25, 2.1]; // (la petite fenêtre, au-dessus de l'établi)
  const lampes = [[-2.35, 1.75, -0.55], [0, 2.32, -1.9], [2.35, 2.05, -0.4], [0.2, 2.5, 0.7]];
  const lum = ([x, y, z], n) => {
    let j = 0;
    for (const [a, b] of [FEN, PORTE]) { const d = x - Math.max(a, Math.min(b, x)); j += Math.exp(-(d * d) / 1.6); }
    const jour = 0.62 * Math.min(1.2, j) * Math.exp(-Math.max(0, Z1 - z) / 2.7) * (0.45 + 0.55 * Math.max(0, n[2]) + 0.25 * Math.max(0, n[1]));
    const lat = 0.3 * Math.exp(-((z + 0.3) ** 2) / 1.3 - (x - X0) / 1.6) * (0.4 + 0.6 * Math.max(0, -n[0]));
    return (0.36 + jour + lat) * (0.72 + 0.28 * Math.min(1, Math.max(0, y) / 0.35 + 0.2)) * (y > 2.6 ? 0.8 - 0.12 * (y - 2.6) : 1) * (n[1] < -0.5 ? 0.7 : 0.9 + 0.08 * n[0]);
  };
  lum.chaud = ([x, y, z]) => { let k = 0; for (const [a, b, d] of lampes) k += Math.exp(-((x - a) ** 2 + (y - b) ** 2 * 0.7 + (z - d) ** 2) / 1.1); return 0.36 * Math.min(1.35, k); };
  const D = atelier(lum, MARQUES.blanc), X = atelier(null, MARQUES.blanc), V = atelier(null, MARQUES.blanc);
  const BOIS = 0xc7a180, SOMBRE = 0x7d5b40, CLAIR = 0xf0c898, PIERRE = 0xb5b0a6, VERT = 0x2c6250, NEIGE = 0xeef4fc;

  // --- les murs : planches dehors et dedans, soubassement de granite -----------------------
  const MURS = {
    avant: { S: [X0, X1], pos: (q, d) => [q, Z1 - d], trous: [[FEN[0], FEN[1], FEN[2], FEN[3]], [PORTE[0], PORTE[1], -0.8, PORTE[2]]] },
    fond: { S: [X0, X1], pos: (q, d) => [-q, Z0 + d], trous: [] },
    droit: { S: [-Z1, -Z0], pos: (q, d) => [X1 - d, -q], trous: [] },
    gauche: { S: [Z0, Z1], pos: (q, d) => [X0 + d, q], trous: [PETITE] },
  };
  const BAS = 0.62, RANG = (HM - BAS) / 2; // deux rangs de cinq planches
  const part = ([u0, v0, u1, v1], a, b) => [u0, v0 + (v1 - v0) * a, u1, v0 + (v1 - v0) * b]; // un morceau en hauteur d'une case
  function face(A, m, a, b, y0, y1, d, marque, teinte, dedans) {
    const p = (q, y) => { const [x, z] = m.pos(q, d); return [x, y, z]; };
    A.quad(dedans ? [p(b, y0), p(a, y0), p(a, y1), p(b, y1)] : [p(a, y0), p(b, y0), p(b, y1), p(a, y1)], marque, teinte);
  }
  function plein(m, a, b, y0, y1) {
    if (b - a < 0.01 || y1 - y0 < 0.01) return;
    const n = Math.max(1, Math.round((b - a) / 1.2));
    for (let i = 0; i < n; i++) {
      const p = a + ((b - a) * i) / n, q = a + ((b - a) * (i + 1)) / n;
      if (y0 < BAS) face(X, m, p, q, y0, Math.min(y1, BAS), 0, MARQUES.pierre, PIERRE);
      for (let r = 0; r < 2; r++) {
        const h0 = BAS + r * RANG, lo = Math.max(y0, h0), hi = Math.min(y1, h0 + RANG);
        if (hi - lo > 0.005) face(X, m, p, q, lo, hi, 0, part(MARQUES.solives, (lo - h0) / RANG, (hi - h0) / RANG), BOIS);
      }
      for (let r = 0; r < 3; r++) { // dedans : lambris clair
        const h0 = (r * HM) / 3, lo = Math.max(y0, h0, 0), hi = Math.min(y1, h0 + HM / 3);
        const e0 = m.S[0] + EP, e1 = m.S[1] - EP;
        if (hi - lo > 0.005 && Math.min(q, e1) - Math.max(p, e0) > 0.005) face(D, m, Math.max(p, e0), Math.min(q, e1), lo, hi, EP, part(MARQUES.solives, (lo - h0) / (HM / 3), (hi - h0) / (HM / 3)), CLAIR, true);
      }
    }
  }
  for (const m of Object.values(MURS)) {
    let q = m.S[0];
    for (const [a, b, y0, y1] of [...m.trous, [m.S[1]]]) {
      plein(m, q, a, -0.8, HM);
      if (b == null) break;
      plein(m, a, b, -0.8, y0); plein(m, a, b, y1, HM);
      // l'ébrasement
      const T = (e, f, g, h, k) => { const [x0, z0] = m.pos(e, 0), [x1, z1] = m.pos(f, EP); D.boite(Math.min(x0, x1), Math.max(x0, x1), g, h, Math.min(z0, z1), Math.max(z0, z1), k ?? 0xc89a68); };
      T(a - 0.02, a + 0.02, Math.max(0, y0), y1); T(b - 0.02, b + 0.02, Math.max(0, y0), y1); T(a, b, y1 - 0.02, y1 + 0.02); if (y0 > 0) T(a, b, y0 - 0.02, y0 + 0.02);
      q = b;
    }
  }
  // les pignons : deux tranches, planches toujours à plat
  for (const [z, sens] of [[Z1, 1], [Z0, -1]]) for (let r = 0; r < 2; r++) {
    const y0 = HM + r * 0.95, y1 = HM + (r + 1) * 0.95, w = (y) => Math.max(0.01, (HF - y) / PENTE), a = w(y0), b = w(y1);
    const f = (A, zz, k, t) => A.quad(k > 0 ? [[-a, y0, zz], [a, y0, zz], [b, y1, zz], [-b, y1, zz]] : [[a, y0, zz], [-a, y0, zz], [-b, y1, zz], [b, y1, zz]], MARQUES.solives, t);
    f(X, z, sens, BOIS); f(D, z - sens * EP, -sens, CLAIR);
  }
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) X.boite(x - 0.1, x + 0.1, BAS, HM, z - 0.1, z + 0.1, SOMBRE, { marque: MARQUES.chene, sans: 'HB' });
  X.boite(X0 - 0.06, X1 + 0.06, HM - 0.12, HM + 0.06, Z1, Z1 + 0.1, SOMBRE, { marque: MARQUES.chene }); for (const [a, b] of [[X0 - 0.05, PORTE[0] - 0.1], [PORTE[1] + 0.1, X1 + 0.05]]) X.boite(a, b, BAS - 0.05, BAS + 0.03, Z1, Z1 + 0.07, SOMBRE);

  // --- le toit ------------------------------------------------------------------------------
  const AVX = 0.8, AV = Z1 + 1.0, AR = Z0 - 0.45, hx = (x) => HF - Math.abs(x) * PENTE;
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
    const L = X1 + AVX, xa = (k * L * j) / 4, xb = (k * L * (j + 1)) / 4, za = AR + ((AV - AR) * i) / 5, zb = AR + ((AV - AR) * (i + 1)) / 5;
    const top = [[xb, hx(xb) + 0.16, k > 0 ? zb : za], [xb, hx(xb) + 0.16, k > 0 ? za : zb], [xa, hx(xa) + 0.16, k > 0 ? za : zb], [xa, hx(xa) + 0.16, k > 0 ? zb : za]];
    X.quad(top, MARQUES.solives, 0x8a7d70);
    X.quad([[xb, hx(xb) + 0.04, k > 0 ? za : zb], [xb, hx(xb) + 0.04, k > 0 ? zb : za], [xa, hx(xa) + 0.04, k > 0 ? zb : za], [xa, hx(xa) + 0.04, k > 0 ? za : zb]], MARQUES.solives, 0xffe0bc, 1.5);
    // dedans : la charpente apparente
    const M = X1 - EP, a = (k * M * j) / 4, b = (k * M * (j + 1)) / 4, ya = Z0 + EP + ((Z1 - Z0 - 2 * EP) * i) / 5, yb = Z0 + EP + ((Z1 - Z0 - 2 * EP) * (i + 1)) / 5;
    D.quad([[b, hx(b), k > 0 ? ya : yb], [b, hx(b), k > 0 ? yb : ya], [a, hx(a), k > 0 ? yb : ya], [a, hx(a), k > 0 ? ya : yb]], MARQUES.solives, 0xd9a870);
  }
  const pentu = (A, k, z0, z1, e0, e1, teinte) => { // une pièce de bois couchée le long du rampant, de la gouttière au faîte
    const L = Math.hypot(X1 + AVX, (X1 + AVX) * PENTE), F = new THREE.Matrix4().makeTranslation(0, HF, 0).multiply(new THREE.Matrix4().makeRotationZ(-k * Math.atan(PENTE)));
    A.boite(k > 0 ? 0 : -L, k > 0 ? L : 0, e0, e1, z0, z1, teinte, { F, marque: MARQUES.chene });
  };
  for (const k of [-1, 1]) { pentu(X, k, AV - 0.02, AV + 0.05, -0.1, 0.2, SOMBRE); pentu(X, k, AR - 0.05, AR + 0.02, -0.1, 0.2, SOMBRE); }
  for (const x of [-X1 - 0.05, -1.65, 0, 1.65, X1 + 0.05]) X.boite(x - 0.09, x + 0.09, hx(x) - 0.2, hx(x) + 0.03, Z1, AV - 0.08, SOMBRE, { marque: MARQUES.chene }); // pannes
  for (const k of [-1, 1]) X.boite(Math.min(k * (X1 + AVX), k * (X1 + AVX - 0.05)), Math.max(k * (X1 + AVX), k * (X1 + AVX - 0.05)), hx(X1 + AVX) - 0.02, hx(X1 + AVX) + 0.2, AR, AV, SOMBRE, { marque: MARQUES.chene });
  for (const z of [-0.95, 0.95]) D.boite(X0 + EP, X1 - EP, HM - 0.05, HM + 0.15, z - 0.08, z + 0.08, 0xa8733f, { marque: MARQUES.chene, sans: 'EO' });
  D.boite(-0.08, 0.08, HF - 0.24, HF - 0.04, Z0 + EP, Z1 - EP, 0xa8733f, { marque: MARQUES.chene, sans: 'NS' });
  for (const z of [-0.95, 0.95]) D.boite(-0.07, 0.07, HM + 0.15, HF - 0.24, z - 0.07, z + 0.07, 0xa8733f, { marque: MARQUES.chene, sans: 'HB' });
  // la cheminée, et la neige : une bonne couche ronde, des glaçons à la gouttière
  X.boite(1.35, 1.95, 3.1, 5.05, -1.95, -1.35, 0xa8a298, { marque: MARQUES.pierre }); X.boite(1.27, 2.03, 5.05, 5.13, -2.03, -1.27, 0x7d786f);
  if (hiver) {
    const L = X1 + AVX + 0.05, N = 22, haut = [], S = new THREE.Shape();
    for (let i = 0; i <= N; i++) { const t = (i / N) * 2 - 1, x = t * L, e = 0.36 * (1 - Math.abs(t) ** 9) ** 0.5 + 0.02; haut.push([x, HF - Math.sqrt(x * x + 0.09) * PENTE + 0.3 * PENTE + 0.12 + e + 0.03 * Math.sin(x * 2.3)]); }
    S.moveTo(-L, hx(L) + 0.15); S.lineTo(0, HF + 0.15); S.lineTo(L, hx(L) + 0.15); for (const [x, y] of haut.reverse()) S.lineTo(x, y);
    X.geo(new THREE.ExtrudeGeometry(S, { depth: AV - AR - 0.06, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 2, steps: 1 }).translate(0, 0, AR + 0.03), NEIGE);
    X.boite(1.25, 2.05, 5.13, 5.33, -2.05, -1.25, NEIGE);
    const r = aleas(71);
    for (const k of [-1, 1]) for (let z = AR + 0.2; z < AV; z += 0.13 + r() * 0.24) { const h = 0.08 + r() * r() * 0.42; X.geo(new THREE.ConeGeometry(0.017 + h * 0.035, h, 5).rotateX(Math.PI).translate(k * (X1 + AVX - 0.01), hx(X1 + AVX) - h / 2, z), 0xd5e8f5); }
  }

  // --- la façade : vitrine, volets, porte grande ouverte, enseigne ---------------------------
  {
    const [a, b, y0, y1] = FEN, z = Z1 - 0.1, f = (x0, x1, h0, h1, e = 0.05) => X.boite(x0, x1, h0, h1, z - 0.03, z + e, VERT);
    f(a, b, y0, y0 + 0.08); f(a, b, y1 - 0.08, y1); f(a, a + 0.08, y0, y1); f(b - 0.08, b, y0, y1); f((a + b) / 2 - 0.03, (a + b) / 2 + 0.03, y0, y1); f(a, b, 1.82, 1.86);
    V.quad([[a, y0, z], [b, y0, z], [b, y1, z], [a, y1, z]], MARQUES.vitre);
    X.boite(a - 0.12, b + 0.12, y0 - 0.1, y0, Z1 - 0.05, Z1 + 0.16, SOMBRE, { marque: MARQUES.chene });
    for (const [p, q] of [[a - 0.62, a - 0.06], [b + 0.05, b + 0.52]]) { X.quad([[p, y0 - 0.03, Z1 + 0.05], [q, y0 - 0.03, Z1 + 0.05], [q, y1 + 0.03, Z1 + 0.05], [p, y1 + 0.03, Z1 + 0.05]], MARQUES.volet, VERT); X.boite(p, q, y0 - 0.03, y1 + 0.03, Z1, Z1 + 0.045, VERT, { sans: 'NS' }); }
    const [p, q, h] = PORTE;
    for (const x of [p - 0.1, q]) X.boite(x, x + 0.1, 0, h + 0.1, Z1 - 0.06, Z1 + 0.06, SOMBRE, { marque: MARQUES.chene });
    X.boite(p - 0.1, q + 0.1, h, h + 0.12, Z1 - 0.06, Z1 + 0.06, SOMBRE, { marque: MARQUES.chene });
    D.boite(q - 0.03, q + 0.03, 0.02, h - 0.02, Z1 - EP - 1.02, Z1 - EP, 0x3b7a66, { marque: MARQUES.vantail }); // le vantail, rabattu
    X.boite(p - 0.35, q + 0.35, -0.5, -0.16, Z1, Z1 + 0.75, PIERRE, { marque: MARQUES.pierre }); X.boite(p - 0.02, q + 0.02, -0.16, 0, Z1 - EP, Z1 + 0.02, 0x8d7b66); // la marche
    const [e0, e1, g0, g1] = PETITE, zx = X0 + 0.1; // (mur de gauche : s = z)
    V.quad([[zx, g0, e0], [zx, g0, e1], [zx, g1, e1], [zx, g1, e0]], MARQUES.vitre);
    for (const [u0, u1, h0, h1] of [[e0, e1, g0, g0 + 0.06], [e0, e1, g1 - 0.06, g1], [e0, e0 + 0.06, g0, g1], [e1 - 0.06, e1, g0, g1], [(e0 + e1) / 2 - 0.02, (e0 + e1) / 2 + 0.02, g0, g1]]) X.boite(zx - 0.03, zx + 0.03, h0, h1, u0, u1, VERT);
    X.boite(-2.25, 2.25, HM + 0.1, HM + 0.62, Z1 + 0.02, Z1 + 0.1, SOMBRE, { marque: MARQUES.chene }); // le bois de l'enseigne
    // lanterne à droite de la porte, bouquet de sapin
    X.boite(2.62, 2.66, 2.02, 2.06, Z1, Z1 + 0.34, 0x26282b); X.boite(2.54, 2.74, 1.9, 1.94, Z1 + 0.24, Z1 + 0.44, 0x26282b); D.boite(2.57, 2.71, 1.66, 1.9, Z1 + 0.27, Z1 + 0.41, 0xffd48a, { k: 2.6 }); X.boite(2.55, 2.73, 1.62, 1.66, Z1 + 0.25, Z1 + 0.43, 0x26282b);
  }

  // --- dedans ---------------------------------------------------------------------------------
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const w = X1 - X0 - 2 * EP, h = Z1 - Z0 - EP, a = X0 + EP + (w * i) / 6, b = X0 + EP + (w * (i + 1)) / 6, p = Z0 + EP + (h * j) / 5, q = Z0 + EP + (h * (j + 1)) / 5;
    D.quad([[a, 0, q], [b, 0, q], [b, 0, p], [a, 0, p]], MARQUES.plancher, 0xf2d8b8);
  }
  // tapis tressé
  D.boite(-0.6, 1.5, 0, 0.018, -0.75, 0.75, 0x7d2f2f); D.boite(-0.5, 1.4, 0.018, 0.021, -0.65, 0.65, 0xc9b48c); D.boite(-0.38, 1.28, 0.021, 0.024, -0.53, 0.53, 0x2e4c66);
  // LA VITRINE du massif, au fond : quatre niches doublées de nuit
  const VT = { x0: -1.76, x1: 1.76, z: Z0 + EP, p: 0.46, y0: 0.92, y1: 2.22 }, vz = VT.z + VT.p, NICHE = (VT.x1 - VT.x0) / 4;
  D.boite(VT.x0, VT.x1, 0, VT.y0, VT.z, vz, 0x9a6a3c, { marque: MARQUES.chene, sans: 'B' });
  for (let i = 0; i < 4; i++) { const a = VT.x0 + i * NICHE; D.quad([[a + 0.05, 0.08, vz + 0.006], [a + NICHE - 0.05, 0.08, vz + 0.006], [a + NICHE - 0.05, VT.y0 - 0.24, vz + 0.006], [a + 0.05, VT.y0 - 0.24, vz + 0.006]], MARQUES.vantail, 0xb98552); }
  D.boite(VT.x0 - 0.05, VT.x1 + 0.05, VT.y1, VT.y1 + 0.12, VT.z, vz + 0.05, 0x7a5230, { marque: MARQUES.chene });
  for (let i = 0; i < 4; i++) { const a = VT.x0 + i * NICHE, b = a + NICHE; D.quad([[a, VT.y0, VT.z + 0.03], [b, VT.y0, VT.z + 0.03], [b, VT.y1, VT.z + 0.03], [a, VT.y1, VT.z + 0.03]], MARQUES.blanc, 0x24365e, 1.5); D.boite(a + 0.18, b - 0.18, VT.y0, VT.y0 + 0.1, VT.z + 0.08, vz - 0.08, 0x31466f, { k: 1.4 }); }
  D.boite(VT.x0, VT.x1, VT.y0 - 0.001, VT.y0 + 0.002, VT.z, vz, 0x24365e, { k: 1.3 });
  for (let i = 0; i <= 4; i++) { const a = VT.x0 + i * NICHE; D.boite(a - 0.025, a + 0.025, VT.y0, VT.y1, VT.z, vz, 0x9a6a3c, { marque: MARQUES.chene }); }
  D.boite(VT.x0, VT.x1, VT.y1 - 0.035, VT.y1, vz - 0.09, vz - 0.03, 0xfff2d8, { k: 2 }); // réglette
  // L'ÉTABLI, sous la petite fenêtre
  const EB = { x0: X0 + EP, x1: X0 + EP + 0.72, z0: -1.75, z1: 1.0, y: 0.88 };
  D.boite(EB.x0, EB.x1, EB.y - 0.07, EB.y, EB.z0, EB.z1, 0xb9824c, { marque: MARQUES.chene });
  D.boite(EB.x0, EB.x1, EB.y - 0.069, EB.y + 0.002, EB.z0, EB.z1, 0xb9824c, { sans: 'BEONS' });
  for (const z of [EB.z0 + 0.03, EB.z1 - 0.11]) for (const x of [EB.x0 + 0.04, EB.x1 - 0.12]) D.boite(x, x + 0.08, 0, EB.y - 0.07, z, z + 0.08, 0x7a5230, { sans: 'HB' });
  D.boite(EB.x0, EB.x1 - 0.06, 0.2, 0.24, EB.z0 + 0.05, EB.z1 - 0.05, 0x8d5f37); 
  D.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20).rotateZ(Math.PI / 2).translate(EB.x0 + 0.42, EB.y + 0.22, 0.62), 0x8c9094); D.boite(EB.x0 + 0.3, EB.x0 + 0.54, EB.y, EB.y + 0.12, 0.5, 0.74, 0x3a4048); // la meule
  D.geo(new THREE.CylinderGeometry(0.014, 0.018, 0.3, 8).rotateX(Math.PI / 2).translate(EB.x0 + 0.5, EB.y + 0.02, -0.15), 0x6e7680); // un burin
  D.geo(new THREE.CylinderGeometry(0.016, 0.019, 0.26, 8).rotateZ(1.35).translate(EB.x0 + 0.46, EB.y + 0.025, 0.12), 0xa87c4c); D.boite(EB.x0 + 0.3, EB.x0 + 0.36, EB.y, EB.y + 0.055, 0.06, 0.18, 0x5b6168); // la massette
  D.boite(EB.x0 + 0.1, EB.x0 + 0.6, EB.y, EB.y + 0.16, -1.65, -1.1, 0xa87c4c, { marque: MARQUES.chene }); D.boite(EB.x0 + 0.13, EB.x0 + 0.57, EB.y + 0.13, EB.y + 0.165, -1.62, -1.13, 0xd8bf7a); // caisse de paille
  D.geo(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 6).translate(EB.x0 + 0.12, EB.y + 0.37, -0.55), 0x2b2d30); D.geo(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6).rotateZ(1.25).translate(EB.x0 + 0.36, EB.y + 0.8, -0.55), 0x2b2d30); D.geo(new THREE.ConeGeometry(0.13, 0.14, 16, 1, true).translate(EB.x0 + 0.6, EB.y + 0.86, -0.55), 0x2f6b58); D.geo(new THREE.SphereGeometry(0.05, 10, 8).translate(EB.x0 + 0.6, EB.y + 0.82, -0.55), 0xfff0c8); // lampe d'atelier
  D.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14).translate(EB.x1 + 0.28, 0.5, 0.35), 0x8d5f37); for (let i = 0; i < 3; i++) { const a = i * 2.094; D.geo(new THREE.CylinderGeometry(0.018, 0.022, 0.5, 6).translate(EB.x1 + 0.28 + Math.cos(a) * 0.12, 0.25, 0.35 + Math.sin(a) * 0.12), 0x7a5230); } // tabouret
  // corde, piolet et tringle à crochet, pendus au mur
  for (let i = 0; i < 7; i++) D.geo(new THREE.TorusGeometry(0.15 + 0.035 * Math.sin(i * 2.4), 0.0115, 5, 26).scale(0.86, 1.22, 1).rotateZ(Math.sin(i * 5) * 0.12).rotateY(Math.PI / 2 + Math.sin(i * 3.1) * 0.12).translate(EB.x0 + 0.045 + (i % 3) * 0.014, 1.72 - 0.012 * i, 1.0), i % 3 ? 0xb8452a : 0xe0b49a);
  D.boite(EB.x0 + 0.03, EB.x0 + 0.11, 1.62, 1.7, 0.95, 1.05, 0xb8452a); D.geo(new THREE.CylinderGeometry(0.0115, 0.0115, 0.42, 6).rotateX(0.08).translate(EB.x0 + 0.08, 1.33, 0.93), 0xb8452a);
  D.boite(EB.x0 + 0.02, EB.x0 + 0.05, 1.3, 2.2, 1.48, 1.52, 0xa87c4c); D.geo(new THREE.TorusGeometry(0.24, 0.016, 5, 12, 1.3).rotateZ(0.95).rotateY(Math.PI / 2).translate(EB.x0 + 0.04, 1.96, 1.5), 0x767d85);
  D.boite(EB.x0 + 0.02, EB.x0 + 0.04, 0.95, 2.35, 1.86, 1.88, 0x5b6168); D.geo(new THREE.TorusGeometry(0.05, 0.01, 5, 10, 3.6).rotateY(Math.PI / 2).translate(EB.x0 + 0.03, 2.35, 1.82), 0x5b6168);
  // L'ÉTAL des bijoux, à droite : velours, coussins, porte-colliers ; la cape sur son mannequin
  const ET = { x0: X1 - EP - 0.56, x1: X1 - EP, z0: -1.3, z1: 0.75, y: 0.94 };
  D.boite(ET.x0, ET.x1, 0, ET.y - 0.03, ET.z0, ET.z1, 0x9a6a3c, { marque: MARQUES.chene, sans: 'B' }); D.boite(ET.x0 - 0.02, ET.x1, ET.y - 0.03, ET.y, ET.z0 - 0.02, ET.z1 + 0.02, 0x5c1f36, { k: 1.25 });
  const mx = 2.55, mz = -1.95; // mannequin de bois
  D.geo(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16).translate(mx, 0.02, mz), 0x7a5230); D.geo(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 8).translate(mx, 0.5, mz), 0x7a5230);
  D.geo(new THREE.SphereGeometry(0.17, 16, 12).scale(1.02, 1.55, 0.72).translate(mx, 1.2, mz), 0xd8b487); D.geo(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 12).translate(mx, 1.48, mz), 0xd8b487);
  D.geo(new THREE.CylinderGeometry(0.03, 0.04, 0.02, 10).translate(ET.x0 + 0.26, ET.y + 0.01, -0.32), 0x7a5230); D.geo(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1.35, 0.62).rotateY(Math.PI / 2).translate(ET.x0 + 0.3, ET.y + 0.13, -0.32), 0x2a2233, null); // porte-collier
  D.geo(new THREE.SphereGeometry(0.17, 16, 10).scale(1, 0.38, 1).translate(ET.x0 + 0.28, ET.y + 0.05, -0.88), 0x7c1f33); // coussin de la couronne
  for (const z of [0.1, 0.48]) D.geo(new THREE.CylinderGeometry(0.045, 0.045, 0.13, 14).rotateZ(0.35).translate(ET.x0 + 0.26, ET.y + 0.05, z), 0x2a2233);
  // l'étal de la vitrine sur rue
  D.boite(FEN[0] + 0.02, FEN[1] - 0.02, FEN[2] - 0.06, FEN[2], Z1 - EP - 0.42, Z1 - EP, 0xb9824c, { marque: MARQUES.chene }); D.boite(FEN[0] + 0.05, FEN[1] - 0.05, FEN[2], FEN[2] + 0.01, Z1 - EP - 0.4, Z1 - EP + 0.04, 0x24365e, { k: 1.3 });
  for (const x of [-2.4, -1.0, 0.35]) D.boite(x - 0.03, x + 0.03, 0, FEN[2] - 0.06, Z1 - EP - 0.36, Z1 - EP - 0.3, 0x7a5230, { sans: 'HB' });
  // lampes suspendues
  for (const [a, b, d] of lampes.slice(2)) { D.geo(new THREE.ConeGeometry(0.15, 0.12, 16, 1, true).translate(a, b + 0.08, d), 0x2f6b58); D.geo(new THREE.SphereGeometry(0.045, 10, 8).translate(a, b + 0.02, d), 0xfff0c8); D.boite(a - 0.005, a + 0.005, b + 0.13, hx(a), d - 0.005, d + 0.005, 0x201a14, { sans: 'HB' }); }
  // le gros cristal devant la porte : on le voit du bout de la rue
  const RX = 2.95, RZ = Z1 + 1.35, ry = H(...monde(RX, RZ)) - SOL;
  { const g = new THREE.IcosahedronGeometry(0.55, 1), a = g.attributes.position, r = aleas(4), m = new Map(); for (let i = 0; i < a.count; i++) { const k = `${a.getX(i).toFixed(2)}|${a.getY(i).toFixed(2)}|${a.getZ(i).toFixed(2)}`; if (!m.has(k)) m.set(k, 0.8 + r() * 0.4); const e = m.get(k); a.setXYZ(i, a.getX(i) * e * 1.15, a.getY(i) * e * 0.72, a.getZ(i) * e); } g.computeVertexNormals(); X.geo(g.translate(RX, ry + 0.12, RZ), 0x8f8c86); }

  // --- matières et maillages ----------------------------------------------------------------------
  const sansNeige = (m) => { m.defines = { ...m.defines, NO_SNOW: '' }; return m; };
  const atlas = dessinerAtlas(1024);
  const mDedans = sansNeige(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }));
  const mDehors = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true }); patch?.(mDehors); mDehors.userData.leger = true;
  const mVitre = sansNeige(new THREE.MeshLambertMaterial({ map: atlas, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
  const salle = new THREE.Group(); salle.name = 'cristalliere-salle'; G.add(salle);
  const mettre = (geo, mat, nom, dans = salle) => { const m = new THREE.Mesh(geo, mat); m.name = nom; m.userData.noCull = m.userData.noTile = true; dans.add(m); return m; };
  const gD = D.fin(), gX = X.fin(), gV = V.fin();
  mettre(gD, mDedans, 'cristalliere-dedans').userData.noShadow = true;
  const dehors = mettre(gX, mDehors, 'cristalliere-chalet', G); dehors.castShadow = dehors.receiveShadow = true;
  mettre(gV, mVitre, 'cristalliere-vitres', G).userData.noShadow = true;
  // les cristaux : la vitrine du fond, celle de la rue, l'établi, le rocher devant la porte
  const T = (x, y, z, k, ry2 = 0, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry2, 0, 'YXZ')), new THREE.Vector3(k, k, k));
  const pieces = [];
  const belle = (k, M) => pieces.push(bellePiece(k).clone().applyMatrix4(M));
  for (let i = 0; i < 4; i++) belle(i, T(VT.x0 + (i + 0.5) * NICHE, VT.y0 + 0.1, VT.z + 0.24, [0.78, 0.8, 0.92, 0.72][i], [0.3, -0.4, 0.1, 0.25][i]));
  belle(1, T(-2.15, FEN[2] + 0.01, 2.05, 0.5, 0.6)); belle(0, T(-1.35, FEN[2] + 0.01, 2.1, 0.72, 0)); belle(2, T(-0.35, FEN[2] + 0.01, 2.06, 0.42, -0.4)); belle(0, T(0.25, FEN[2] + 0.01, 2.12, 0.34, 1.2));
  belle(0, T(RX, ry + 0.42, RZ, 1.05, 0.5));
  { const S = new Soupe(), r = aleas(15); for (let i = 0; i < 13; i++) pointe(S, { o: new THREE.Vector3(EB.x0 + 0.17 + r() * 0.36, EB.y + 0.15, -1.58 + r() * 0.42), dir: new THREE.Vector3(r() - 0.5, 0.35 + r() * 0.5, r() - 0.5), R: 0.018 + r() * 0.016, L: 0.09 + r() * 0.1, teinte: i % 3 ? TEINTES.fume : TEINTES.roche, r }); pieces.push(S.geo()); }
  // les bijoux de l'étal, un peu grandis ; la cape a sa matière à elle
  const E = Object.fromEntries(pourEtal().map(([n, g, m]) => [n, { g, m }])), poseE = (n, M) => pieces.push(E[n].g.clone().applyMatrix4(M));
  poseE('couronne', T(ET.x0 + 0.28, ET.y + 0.115, -0.88, 1, -Math.PI / 2)); poseE('pendentif', T(ET.x0 + 0.32, ET.y + 0.33, -0.32, 1.05, Math.PI / 2));
  for (const [n, z] of [['bracelet', 0.1], ['montre', 0.48]]) pieces.push(E[n].g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(ET.x0 + 0.26, ET.y + 0.06, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.35)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0))), new THREE.Vector3(0.05, 0.05, 0.05))));
  const C0 = T(mx, 1.45, mz, 1, -0.83); // (dos tourné vers la salle : c'est le dos qui est beau)
  pieces.push(E.col.g.clone().applyMatrix4(C0));
  mettre(mergeGeometries(pieces), matiereCristal(), 'cristalliere-cristaux', G).userData.noShadow = true;
  const cape = mettre(E.cape.g, E.cape.m, 'cristalliere-cape'); cape.applyMatrix4(C0); cape.userData.noShadow = true;

  // --- ce qui s'écrit : enseigne, noms de la vitrine, ardoise du jour, prix ---------------------------
  const tab = document.createElement('canvas'); tab.width = tab.height = 1024;
  const tt = new THREE.CanvasTexture(tab); tt.colorSpace = THREE.SRGBColorSpace; tt.anisotropy = 4;
  const cote = (rects) => { // [quad, [x, y, w, h] dans la toile]
    const P = [], U = [];
    for (const [q, [x, y, w, h]] of rects) { const W = [[x / 1024, 1 - (y + h) / 1024], [(x + w) / 1024, 1 - (y + h) / 1024], [(x + w) / 1024, 1 - y / 1024], [x / 1024, 1 - y / 1024]]; for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); U.push(...W[i]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
  };
  const xd = X1 - EP - 0.03; // (mur de droite, vu de la salle : z croît vers la droite)
  const ec = [];
  for (let i = 0; i < 4; i++) { const a = VT.x0 + i * NICHE + 0.05, b = a + NICHE - 0.1; ec.push([[[a, VT.y0 - 0.215, vz + 0.008], [b, VT.y0 - 0.215, vz + 0.008], [b, VT.y0 - 0.015, vz + 0.008], [a, VT.y0 - 0.015, vz + 0.008]], [i * 256, 128, 256, 66]]); }
  ec.push([[[xd, 1.32, -0.84], [xd, 1.32, 0.3], [xd, 2.26, 0.3], [xd, 2.26, -0.84]], [512, 200, 512, 424]]); // les prix, au-dessus de l'étal
  ec.push([[[xd, 1.36, 0.42], [xd, 1.36, 1.2], [xd, 1.95, 1.2], [xd, 1.95, 0.42]], [0, 200, 512, 388]]); // l'ardoise, près de la porte
  const mTab = sansNeige(new THREE.MeshBasicMaterial({ map: tt }));
  mettre(cote(ec), mTab, 'cristalliere-ecrits').userData.noShadow = true;
  const mEns = new THREE.MeshLambertMaterial({ map: tt, emissiveMap: tt, emissive: 0x000000 }); patch?.(mEns); mEns.userData.leger = true;
  mettre(cote([[[[-2.2, HM + 0.13, Z1 + 0.108], [2.2, HM + 0.13, Z1 + 0.108], [2.2, HM + 0.59, Z1 + 0.108], [-2.2, HM + 0.59, Z1 + 0.108]], [0, 0, 1024, 108]]]), mEns, 'cristalliere-enseigne', G).userData.noShadow = true;
  const COUL = ['#dff1ff', '#8a6248', '#ff8fae', '#b6a38e'];
  const gemme = (g, x, y, r, k) => { g.fillStyle = COUL[k]; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.5; g.beginPath(); if (k === 2) { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); } else if (k === 3) { g.moveTo(x - r * 0.9, y + r * 0.6); g.lineTo(x - r * 0.3, y - r); g.lineTo(x + r, y - r * 0.5); g.lineTo(x + r * 0.35, y + r); } else { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 0.55, y - r * 0.35); g.lineTo(x + r * 0.55, y + r); g.lineTo(x - r * 0.55, y + r); g.lineTo(x - r * 0.55, y - r * 0.35); } g.closePath(); g.fill(); g.stroke(); };
  function peindre({ vitrine = [], pieces: faites = [], stock = [0, 0, 0, 0], faits = [] } = {}) {
    const g = tab.getContext('2d');
    g.textBaseline = 'alphabetic';
    // enseigne
    g.fillStyle = '#23382f'; g.fillRect(0, 0, 1024, 110); g.strokeStyle = '#d9b45c'; g.lineWidth = 4; g.strokeRect(9, 9, 1006, 90);
    g.textAlign = 'center'; g.fillStyle = '#f0dba0'; g.font = '700 54px Georgia, "Times New Roman", serif'; g.fillText('SÉRAPHINE  ·  CRISTALLIÈRE', 512, 73, 830);
    for (const x of [58, 966]) gemme(g, x, 54, 24, 0);
    // la vitrine du massif : la plus belle pointe de chacun des quatre
    for (let k = 0; k < 4; k++) {
      const v = vitrine.find((r) => r.mineral === k);
      g.fillStyle = '#e8dcc0'; g.fillRect(k * 256, 128, 256, 66); g.fillStyle = '#5a3820'; g.font = '700 21px Georgia, serif'; g.fillText(EN ? MINERAUX[k].en : MINERAUX[k].nom, k * 256 + 128, 153, 240);
      g.fillStyle = '#33291d'; g.font = '18px Georgia, serif'; g.fillText(v ? `${v.name} · ${(v.mm / 10).toLocaleString(EN ? 'en-GB' : 'fr-FR')} cm` : EN ? 'whose will it be?' : 'à qui le tour ?', k * 256 + 128, 180, 240);
    }
    // l'ardoise : combien de fours aujourd'hui, et deux pistes
    const jour = jourDe(Date.now()), f = foursDuJour(jour), pistes = pistesDuJour(jour);
    g.fillStyle = '#6b4526'; g.fillRect(0, 200, 512, 388); g.fillStyle = '#1f2a27'; g.fillRect(14, 214, 484, 360);
    g.fillStyle = '#f4f1e6'; g.font = 'italic 700 34px Georgia, serif'; g.fillText(EN ? 'Shining today' : 'Aujourd’hui, ça brille', 256, 262, 440);
    MINERAUX.forEach((m, k) => { const n = f.filter((q) => q.mineral === k).length, x = 76 + k * 120; gemme(g, x, 312, 22, k); g.fillStyle = '#f4f1e6'; g.font = '700 30px Georgia, serif'; g.fillText(`× ${n}`, x, 366, 100); });
    g.font = '23px Georgia, serif'; g.textAlign = 'left';
    pistes.forEach((i, r) => { const t = lieuDe(i), q = t.split(', '), y = 420 + r * 74; g.fillStyle = faits.includes(i) ? '#8f9a92' : '#ffe7a0'; g.fillText(`${faits.includes(i) ? '✓' : '→'} ${q[0]}`, 34, y, 450); g.fillStyle = '#cfd6ce'; g.fillText(`    ${q.slice(1).join(', ')}`, 34, y + 28, 450); });
    // les prix : ce que chaque pièce demande
    g.fillStyle = '#efe5cd'; g.fillRect(512, 200, 512, 424); g.strokeStyle = '#7c1f33'; g.lineWidth = 6; g.strokeRect(522, 210, 492, 404);
    g.textAlign = 'center'; g.fillStyle = '#7c1f33'; g.font = '700 32px Georgia, serif'; g.fillText(EN ? 'What I can make' : 'Ce que je te monte', 768, 256, 440);
    PIECES.forEach((p, i) => {
      const y = 300 + i * 64, a = faites.some((q) => q.piece === i);
      g.textAlign = 'left'; g.font = '700 23px Georgia, serif'; g.fillStyle = a ? '#5f7a4e' : '#33291d'; g.fillText(`${a ? '✓ ' : ''}${EN ? p.en : p.nom}`, 540, y, 456);
      let x = 552; p.prix.forEach((n, k) => { if (!n) return; gemme(g, x, y + 24, 12, k); g.fillStyle = (stock[k] ?? 0) >= n || a ? '#33291d' : '#8c7b62'; g.font = '700 21px Georgia, serif'; g.fillText(String(n), x + 18, y + 32); x += 74; });
    });
    tt.needsUpdate = true;
  }
  peindre();

  // --- Séraphine ---------------------------------------------------------------------------------------
  const SX = -1.65, SZ = -0.95, REPOS = Math.atan2(-(1.7 - SX), -(Z1 - SZ)); // face à la porte
  const h = buildHuman({ shirt: 0x8a3b35, pants: 0x39424e, hair: 0xb9b2a6, fem: true, veste: true, style: 'chignon' }).group;
  h.position.set(SX, 0, SZ); h.rotation.y = REPOS;
  salle.add(h);
  const corps = () => h.userData.avatar?.group ?? null;
  swapForAvatar(ctx, h, garderVisage('female_adult_09'), { interieur: true, pret: (a) => mettreBijoux(a, 1 | 4) }); // (elle porte son travail)
  donnerVisage(ctx, 'cristalliere', corps);
  mettreBijoux({ group: h, foreL: null, foreR: null }, 4);
  for (const [a, b, d] of lampes) { const q = makeGlowSprite(0xffc982, 0.55, 0.32); q.position.set(a, b, d); salle.add(q); }
  const halo = makeGlowSprite(0xffc070, 1.5, 0); halo.position.set(2.64, 1.78, Z1 + 0.36); G.add(halo);
  // la lumière de la vitrine et de la porte, sur la neige
  const flaque = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, 'rgba(255,190,110,1)'); d.addColorStop(0.5, 'rgba(255,170,90,0.35)'); d.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(7.4, 5, 10, 8).rotateX(-Math.PI / 2).translate(-0.1, 0, Z1 + 2.1), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setY(i, H(...monde(a.getX(i), a.getZ(i))) - SOL + 0.09);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.material.defines = { NO_SNOW: '' }; m.name = 'cristalliere-lueur'; m.userData.noShadow = m.userData.noCull = m.userData.noTile = true; G.add(m); return m;
  })();

  // --- obstacles, sol ----------------------------------------------------------------------------------------
  const seg = (a, b, y0, y1) => { const [ax, az] = monde(...a), [bx, bz] = monde(...b); ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: SOL + y0, maxY: SOL + y1, seg: [ax, az, bx, bz], noClimb: true }); };
  const e = EP / 2;
  seg([X0 + e, Z0 + e], [X1 - e, Z0 + e], -1, HM); seg([X0 + e, Z0 + e], [X0 + e, Z1 - e], -1, HM); seg([X1 - e, Z0 + e], [X1 - e, Z1 - e], -1, HM);
  seg([X0 + e, Z1 - e], [PORTE[0], Z1 - e], -1, HM); seg([PORTE[1], Z1 - e], [X1 - e, Z1 - e], -1, HM);
  const bloc = (x0, x1, z0, z1, haut, y0 = 0) => { const [cx, cz] = monde((x0 + x1) / 2, (z0 + z1) / 2), a = (x1 - x0) / 2, b = (z1 - z0) / 2, ex = Math.abs(c) * a + Math.abs(s) * b, ez = Math.abs(s) * a + Math.abs(c) * b; ctx.colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: SOL + y0, maxY: SOL + haut, obb: [cx, cz, CAP, b, a], noClimb: true }); };
  bloc(VT.x0, VT.x1, VT.z, vz, 2.3); bloc(EB.x0, EB.x1, EB.z0, EB.z1, 1.1); bloc(ET.x0, ET.x1, ET.z0, ET.z1, 1.1); bloc(mx - 0.25, mx + 0.25, mz - 0.25, mz + 0.25, 1.6); bloc(FEN[0], FEN[1], Z1 - EP - 0.42, Z1 - EP, 0.9); bloc(RX - 0.5, RX + 0.5, RZ - 0.45, RZ + 0.45, 1.5, ry - 0.5); bloc(SX - 0.22, SX + 0.22, SZ - 0.22, SZ + 0.22, 1.7);
  const dansXZ = (x, z, x0, x1, z0, z1) => { const [a, b] = local(x, z); return a > x0 && a < x1 && b > z0 && b < z1; };
  const avant = ctx.terrainHeight, R2 = 25;
  ctx.terrainHeight = (x, z) => {
    if ((x - P0[0]) ** 2 + (z - P0[1]) ** 2 < R2 && (ctx.solY == null || (ctx.solY > SOL - 1.2 && ctx.solY < SOL + HM))) {
      if (dansXZ(x, z, X0, X1, Z0, Z1)) return SOL;
      if (dansXZ(x, z, PORTE[0] - 0.35, PORTE[1] + 0.35, Z1, Z1 + 0.75)) return Math.max(avant(x, z), SOL - 0.16);
    }
    return avant(x, z);
  };
  // sur le toit : on s'y pose (jetpack, parapente)
  { const p = [[X0 - AVX, AR], [X1 + AVX, AR], [X1 + AVX, AV], [X0 - AVX, AV]].map(([x, z]) => monde(x, z)), xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); ctx.colliders.push({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs), minY: SOL + HM + 0.9, maxY: SOL + HM + 1.2, poly: p }); }

  // --- jeu -----------------------------------------------------------------------------------------------------
  const dansSalle = (p) => p.y > SOL - 0.8 && p.y < SOL + HM && dansXZ(p.x, p.z, X0, X1, Z0, Z1);
  const [px, pz] = monde((PORTE[0] + PORTE[1]) / 2, Z1 + 1.4);
  ctx.pois?.push({ id: 'cristalliere', nom: 'Chez Séraphine, cristallière', emoji: '💎', x: px, z: pz });
  const quand = () => { const p = ctx.playerPos?.(); return !!p && dansSalle(p); };
  const point = (x, z, y, r, label, action) => { const [a, b] = monde(x, z); const it = { x: a, z: b, y: SOL + y, r, label, when: quand, action }; ctx.interactables.push(it); return it; };
  let cause = false, fin = 0;
  /** Séraphine parle sans ouvrir de dialogue ; `sous` : son sous-titre en bandeau */
  function dire(q, sous = true) {
    if (q.voix) audio.chargerVoix(q.voix).then(() => { if (!audio.voix(q.voix)) return; ctx.visages.cristalliere?.().then((v) => { v.montrer(); v.exprimer(q.mine); v.parler(audio.signalVoix()); clearTimeout(fin); fin = setTimeout(() => { v.parler(null); v.exprimer('neutre'); }, 1500 + q.texte.length * 70); }).catch(() => {}); });
    if (sous) ctx.notify?.(`💎 « ${q.texte} »`, 3000 + q.texte.length * 55);
    return q;
  }
  const api = { G, salle, monde, local, sol: SOL, dansSalle, dire, replique, peindre, corps, etat: null, ouvrir: null, porte: { x: px, z: pz }, centre: monde(0.35, 0.1), cap: CAP, triangles: (gD.attributes.position.count + gX.attributes.position.count + gV.attributes.position.count) / 3 };
  point(SX + 0.55, SZ + 0.5, 1.45, 1.6, 'E — Causer avec Séraphine', () => {
    cause = true;
    const fini = () => { cause = false; };
    const vide = !(api.etat?.fours > 0), salut = () => (vide ? replique('vide') : replique('bonjour'));
    if (ctx.talkTo?.('cristalliere', { title: 'Séraphine, cristallière', emoji: '💎', timbre: 'marchande', sansMission: true, salut, fallback: () => replique('savoir').texte, fin: fini })) return;
    dire(vide ? replique(Math.random() < 0.5 ? 'lecon' : 'vide') : replique('savoir'));
    setTimeout(fini, 7000);
  });
  point(ET.x0 - 0.1, -0.25, 1.05, 1.7, 'E — Tes cristaux, tes bijoux', () => api.ouvrir?.('bijoux'));
  point(0, vz + 0.1, 1.5, 1.5, 'E — La vitrine du massif', () => api.ouvrir?.('vitrine'));
  point(X1 - EP - 0.25, 1.5, 1.75, 1.35, 'E — Les pistes du jour', () => api.ouvrir?.('pistes'));

  const JOUR = new THREE.Color(1, 0.985, 0.95), NUIT = new THREE.Color(0.92, 0.72, 0.5), C = new THREE.Color();
  let etait = false, salue = -1e9, yaw = REPOS;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const d = Math.hypot(p.x - P0[0], p.z - P0[1]), n = ctx.env?.night ?? 0;
    salle.visible = d < VU && Math.abs(p.y - SOL) < 50 && !ctx.inHiFi;
    C.copy(JOUR).lerp(NUIT, Math.min(1, n * 1.2)); mDedans.color.copy(C); mTab.color.copy(C);
    mVitre.opacity = salle.visible ? 0.2 + 0.8 * Math.min(1, Math.max(0, (d - VU + 14) / 12)) : 1;
    mVitre.color.setHex(0xffffff).lerp(C.setHex(0x5a4a3a), Math.min(1, n)); mVitre.emissive.setHex(n > 0.25 && mVitre.opacity > 0.9 ? 0x9a6428 : 0);
    mEns.emissive.setScalar(0.5 * n); halo.material.opacity = 0.75 * n; halo.visible = n > 0.05 && d < 260; flaque.material.opacity = 0.42 * Math.min(1, n * 1.3); flaque.visible = n > 0.05 && d < 160;
    const dans = dansSalle(p);
    ctx.sousCristalliere = dans; // ni pluie ni neige (aiguilleMidi.js le combine)
    if (dans && !etait && performance.now() - salue > 90_000 && !cause) { // on entre : elle dit bonjour, et la leçon la première fois
      salue = performance.now();
      let lecon = false; try { lecon = !localStorage.getItem('lyon_cristaux_lecon'); if (lecon) localStorage.setItem('lyon_cristaux_lecon', '1'); } catch { /* rien */ }
      dire(lecon ? replique('lecon') : api.etat?.fours > 0 ? replique('bonjour', Math.random() < 0.5 ? 0 : 2) : replique('bonjour', 0));
    }
    etait = dans;
    if (!salle.visible) return;
    let vise = REPOS;
    if (d < 9) { const [a, b] = local(p.x, p.z), v = Math.atan2(-(a - SX), -(b - SZ)); vise = REPOS + Math.max(-1.5, Math.min(1.5, Math.atan2(Math.sin(v - REPOS), Math.cos(v - REPOS)))); }
    yaw += (vise - yaw) * (1 - Math.exp(-dt * 4));
    (corps() ?? h).rotation.y = yaw;
  });
  ctx.cristalliere = api;
  return api;
}
