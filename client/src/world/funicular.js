import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, monumentMaterials, roundShape } from './monuments.js';
import { makeTextTexture } from './utils.js';

// LES DEUX FICELLES DE FOURVIÈRE (21/12/2026, demande de Polo : « mettre la vraie
// station et les deux parcours qui passent dans les tunnels »). Tracés relevés sur
// OpenStreetMap (ODbL, tools/fetch-fourviere.mjs) :
//   F2 Vieux Lyon → Fourvière, 425 m, évitement à mi-parcours, gare face à la
//      basilique ;
//   F1 Vieux Lyon → Minimes – Théâtres Romains (gare à ciel ouvert, où les deux
//      voitures se croisent) → Saint-Just, 793 m.
// Toutes deux partent de la même gare haute, passent au-dessus de la rue
// Tramassac puis entrent sous la colline. (Avant : une seule voie à ciel ouvert, en
// ligne droite à travers le jardin du Rosaire.)
//
// Horaire partagé sans serveur, calé sur Date.now() : mêmes voitures au même
// endroit chez tous, à contrepoids (l'une monte, l'autre descend).
// Les tubes ne sont dessinés que lorsqu'on y roule ou qu'on est près d'une bouche.
//
// d = mètres depuis la gare basse ; `prof` = [d, hauteur du rail] ; `libre` =
// tronçons à ciel ouvert ; `croise` = évitement [centre, demi-longueur].
const GARE = { x0: -489, x1: -457, z0: -252.6, z1: -236.4 };
const SORTIE_BAS = { x: -433.5, z: -241.2, yaw: -Math.PI / 2, nom: 'Vieux Lyon – Cathédrale Saint-Jean' };
const LIGNES = [
  {
    id: 'F2', nom: 'Fourvière', couleur: 0x4f9d3a, voiture: 9.5,
    pts: [-483.8, -250.7, -497.1, -254.3, -507.9, -257.3, -516.8, -260.4, -525.3, -264, -533.6, -268.4, -539.8, -272.7, -656.4, -372.3, -816.8, -509.4],
    prof: [[0, 5.6], [18, 7.4], [62, 18], [410, 118], [425, 119]], libre: [[0, 62]], croise: [[212, 30]],
    arrets: [SORTIE_BAS, { x: -810.5, z: -509, yaw: -Math.PI / 2, nom: 'Fourvière' }], trajet: [32],
  },
  {
    id: 'F1', nom: 'Saint-Just', couleur: 0x8a5a2b, voiture: 13,
    pts: [-474.5, -241.4, -495.3, -232.8, -506.2, -228.3, -541.2, -213.5, -655.8, -164.8, -751.9, -125, -801.1, -104.7, -825, -94.4, -851.7, -83.1, -909.4, -58.7, -1024.9, -9.8, -1183.5, 57.4, -1205.5, 66.7],
    prof: [[0, 5.6], [30, 7.2], [72, 13.4], [356, 70.8], [390, 70.8], [775, 91], [793, 91]], libre: [[0, 72], [357, 380]], croise: [[368.5, 32]],
    arrets: [SORTIE_BAS, { x: -811.5, z: -90, yaw: -Math.PI / 2, nom: 'Minimes – Théâtres Romains' }, { x: -1219, z: 105, yaw: 0, nom: 'Saint-Just' }], trajet: [26, 27],
  },
];
const DWELL = 14, HALTE = 9, VOIE = 1.75;
const lisse = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };

function geometrie(L) {
  const P = [];
  let d = 0;
  for (let i = 0; i < L.pts.length; i += 2) {
    if (i) d += Math.hypot(L.pts[i] - L.pts[i - 2], L.pts[i + 1] - L.pts[i - 1]);
    P.push([d, L.pts[i], L.pts[i + 1]]);
  }
  L.long = d;
  const xz = (s) => {
    let i = 1;
    while (i < P.length - 1 && P[i][0] < s) i++;
    const a = P[i - 1], b = P[i], t = (s - a[0]) / (b[0] - a[0]);
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const yBrut = (s) => {
    let i = 1;
    while (i < L.prof.length - 1 && L.prof[i][0] < s) i++;
    const a = L.prof[i - 1], b = L.prof[i], t = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0])));
    return a[1] + (b[1] - a[1]) * t;
  };
  // axe et profil arrondis (coudes d'OSM, cassures de pente)
  L.y = (s) => { let y = 0; for (let k = -3; k <= 3; k++) y += yBrut(s + k * 2.5); return y / 7; };
  L.axe = (s) => {
    let x = 0, z = 0;
    const c = Math.min(4, s, d - s);
    for (let k = -2; k <= 2; k++) { const p = xz(s + (k * c) / 2); x += p[0]; z += p[1]; }
    return [x / 5, z / 5];
  };
  L.dir = (s) => { const a = L.axe(Math.max(0, s - 1.5)), b = L.axe(Math.min(d, s + 1.5)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  L.ecart = (s) => { let e = 0; for (const [c, h] of L.croise) e = Math.max(e, 1 - lisse((Math.abs(s - c) - h * 0.55) / (h * 0.6))); return e * VOIE; };
  L.point = (s, lat = 0, h = 0) => { const [x, z] = L.axe(s), [ux, uz] = L.dir(s); return [x - uz * lat, L.y(s) + h, z + ux * lat]; };
  L.pres = (x, z) => { // [d, écart latéral] du point de l'axe le plus proche
    let best = [0, 1e9], b2 = 1e18;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], ex = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ez * ez;
      const t = Math.max(0, Math.min(1, ((x - a[1]) * ex + (z - a[2]) * ez) / l2));
      const q = (x - a[1] - ex * t) ** 2 + (z - a[2] - ez * t) ** 2;
      if (q < b2) { b2 = q; best = [a[0] + (b[0] - a[0]) * t, Math.sqrt(q)]; }
    }
    return best;
  };
  // tunnels = entre les tronçons libres
  L.tubes = [];
  let f = 0;
  for (const [a, b] of L.libre) { if (a > f) L.tubes.push([f, a]); f = b; }
  if (f < d) L.tubes.push([f, d]);
  return L;
}

// Emprises : à appeler AVANT le maillage du sol
export function planFicelles() {
  const lignes = LIGNES.map((l) => geometrie({ ...l }));
  const dansBoite = (x, z) => (x > -560 && x < -430 && z > -300 && z < -195) || (x > -862 && x < -790 && z > -130 && z < -65);
  const demi = (L, d) => (d > 300 && L.id === 'F1' ? 6.2 : 3.4); // tranchée des Minimes avec ses quais
  return {
    lignes,
    fin: dansBoite,
    // à ciel ouvert : pas d'arbre ni de décor dessus
    sur: (x, z) => dansBoite(x, z) && lignes.some((L) => { const [d, e] = L.pres(x, z); return e < demi(L, d) + 3 && L.libre.some(([a, b]) => d >= a - 6 && d <= b + 6); }),
    // la voie s'enfonce dans le talus ; au-dessus des bouches, la terre recouvre la voûte
    sol: (x, z, h) => {
      if (!dansBoite(x, z)) return h;
      for (const L of lignes) {
        const [d, e] = L.pres(x, z), w = demi(L, d);
        const y = L.y(d);
        // Minimes : les abords de la tranchée sont remblayés au niveau de la rue
        if (d > 353 && d < 382 && e > w && e < 17 && L.id === 'F1') h = Math.max(h, 77.6 - Math.max(0, e - 11) * 0.7);
        if (e > w + 2.6) continue;
        if (L.libre.some(([a, b]) => d >= a && d <= b)) {
          if (e <= w) h = Math.min(h, y - 0.45);
        } else if (L.tubes.some(([a, b]) => (d > a && d < a + 9) || (d < b && d > b - 9 && b < L.long - 1))) h = Math.max(h, y + 5.4);
      }
      return h;
    },
    // face du sol à percer : le saut de hauteur juste à la bouche
    trou: (x, z, y0, y1) => y1 - y0 > 1.3 && dansBoite(x, z) && lignes.some((L) => {
      const [d, e] = L.pres(x, z);
      if (d > 352 && d < 387 && L.id === 'F1' && e > 4 && e < 10.5) return true; // flancs de la tranchée des Minimes
      return e < demi(L, d) + 0.6 && L.tubes.some(([a, b]) => Math.abs(d - a) < 3.4 || (b < L.long - 1 && Math.abs(d - b) < 3.4));
    }),
  };
}

// Position d'une voiture : t de 0 (bas) à 1 (haut), quai où elle est arrêtée
function horaire(L, sec, haut) {
  const N = L.trajet.length, sens = L.trajet.reduce((a, b) => a + b, 0) + (N - 1) * HALTE + DWELL, cycle = 2 * sens;
  let p = (((sec + (haut ? sens : 0)) % cycle) + cycle) % cycle;
  const monte = p < sens;
  if (!monte) p -= sens;
  const tr = monte ? L.trajet : [...L.trajet].reverse(), fin = (k) => (monte ? k : N - k);
  if (p < DWELL) return { t: monte ? 0 : 1, quai: fin(0), monte, reste: DWELL - p };
  p -= DWELL;
  for (let k = 0; k < N; k++) {
    if (p < tr[k]) { const u = (k + lisse(p / tr[k])) / N; return { t: monte ? u : 1 - u, quai: null, monte, reste: tr[k] - p }; }
    p -= tr[k];
    if (k < N - 1) { if (p < HALTE) { const u = (k + 1) / N; return { t: monte ? u : 1 - u, quai: fin(k + 1), monte, reste: HALTE - p }; } p -= HALTE; }
  }
  return { t: monte ? 1 : 0, quai: fin(N), monte, reste: 0 };
}

const couleurs = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g = g.index ? g.toNonIndexed() : g;
  g.setAttribute('color', new THREE.BufferAttribute(a.length === g.attributes.position.count * 3 ? a : new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  g.deleteAttribute('uv');
  return g;
};
const bloc = (w, h, l, x, y, z, hex) => couleurs(new THREE.BoxGeometry(w, h, l).translate(x, y, z), hex);

// Voiture : avant en +z (vers le haut) ; caisse blanche et rouge, plancher, sièges
// et barres visibles de l'intérieur, vitres vides
function voiture(len, hex) {
  const g = [], v = [], W = 2.36, B = 0xefece4, R = 0xc22a2e, S = 0x3a3d44, h = len / 2;
  g.push(bloc(W, 0.5, len, 0, 0.45, 0, 0x2c2e33), bloc(W, 0.1, len, 0, 0.75, 0, 0x6d7076));
  for (const s of [-1, 1]) {
    g.push(bloc(0.08, 0.75, len, s * W / 2, 1.1, 0, R), bloc(0.08, 0.3, len, s * W / 2, 2.95, 0, B));
    for (let z = -h + 0.1; z <= h; z += (len - 0.2) / Math.round(len / 1.9)) g.push(bloc(0.1, 1.4, 0.16, s * W / 2, 2.1, z, B));
    for (let z = -h + 1.6; z < h - 1; z += 1.9) g.push(bloc(0.5, 0.1, 1.1, s * 0.86, 1.2, z, 0x35507a), bloc(0.08, 0.6, 1.1, s * 1.08, 1.5, z, 0x35507a));
    g.push(bloc(W, 0.75, 0.08, 0, 1.1, s * h, R), bloc(W, 0.35, 0.08, 0, 2.95, s * h, B), bloc(0.5, 0.12, 0.05, -0.75, 1.15, s * (h + 0.05), 0xfff2c8), bloc(0.5, 0.12, 0.05, 0.75, 1.15, s * (h + 0.05), 0xfff2c8));
    v.push(bloc(0.03, 1.4, len - 0.2, s * W / 2, 2.1, 0, 0xffffff), bloc(W - 0.1, 1.4, 0.03, 0, 2.1, s * h, 0xffffff));
  }
  g.push(bloc(W + 0.06, 0.16, len + 0.1, 0, 3.18, 0, B), bloc(0.9, 0.12, 0.05, 0, 3.0, h + 0.05, hex), bloc(0.9, 0.12, 0.05, 0, 3.0, -h - 0.05, hex));
  g.push(bloc(0.25, 0.04, len - 1, 0, 3.08, 0, 0xfff6dc));
  for (let z = -h + 2; z < h - 1; z += 3) g.push(bloc(0.05, 2.3, 0.05, 0, 1.95, z, 0xd8b13a));
  return [mergeGeometries(g), mergeGeometries(v)];
}

export function buildFicelles(ctx, plan) {
  const scene = ctx.scene, sol = (x, z) => Math.max(0, ctx.terrainHeight(x, z));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // dans les tunnels : éclairage peint dans les sommets (le soleil n'y entre pas)
  const matTube = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, color: 0x8a8378 });
  const matCaisse = new THREE.MeshLambertMaterial({ vertexColors: true }); // pas de neige sur les sièges
  matCaisse.defines = { NO_SNOW: '' };
  const matVitre = new THREE.MeshLambertMaterial({ color: 0x9fb6c2, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0xffe2a8, emissiveIntensity: 0 });
  const kits = monumentMaterials(ctx), stat = { triangles: 0 };
  const ajoute = (geo, m, nom, ombre = true) => {
    const o = new THREE.Mesh(geo, m);
    o.name = nom; o.castShadow = ombre; o.receiveShadow = true; o.userData.noTile = true;
    scene.add(o);
    stat.triangles += (geo.index?.count ?? geo.attributes.position.count) / 3;
    return o;
  };
  const quad = (pos, col, a, b, c, d, ca, cb, cc, cd) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); col.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd); };
  const soupe = (pos, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  // rails, câble et traverses entre d0 et d1 ; `ecl(d)` = éclairage
  const voie = (L, d0, d1, pos, col, ecl) => {
    const C = (hex, k) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
    const pas = 3, n = Math.max(1, Math.round((d1 - d0) / pas));
    for (let i = 0; i < n; i++) {
      const a = d0 + ((d1 - d0) * i) / n, b = d0 + ((d1 - d0) * (i + 1)) / n, ka = ecl(a), kb = ecl(b);
      const voies = L.ecart((a + b) / 2) < 0.08 ? [0] : [-1, 1];
      for (const s of voies) {
        const ea = s * L.ecart(a), eb = s * L.ecart(b);
        for (const [o, w, h, hex] of [[-0.6, 0.05, 0.14, 0xaab0b6], [0.6, 0.05, 0.14, 0xaab0b6], [0, 0.025, 0.08, 0x3a3a3a]]) {
          quad(pos, col, L.point(a, ea + o + w, h), L.point(b, eb + o + w, h), L.point(b, eb + o - w, h), L.point(a, ea + o - w, h), C(hex, ka), C(hex, kb), C(hex, kb), C(hex, ka));
          if (h > 0.1) for (const q of [-1, 1]) { const A = L.point(a, ea + o + q * w, 0), B = L.point(b, eb + o + q * w, 0), D = L.point(b, eb + o + q * w, h), E = L.point(a, ea + o + q * w, h); q > 0 ? quad(pos, col, A, B, D, E, ...Array(4).fill(C(0x5a4a40, ka))) : quad(pos, col, B, A, E, D, ...Array(4).fill(C(0x5a4a40, ka))); }
        }
        for (const t of [0.17, 0.5, 0.83]) { const m = a + (b - a) * t, e = s * L.ecart(m); quad(pos, col, L.point(m - 0.13, e + 1.05, 0.03), L.point(m + 0.13, e + 1.05, 0.03), L.point(m + 0.13, e - 1.05, 0.03), L.point(m - 0.13, e - 1.05, 0.03), ...Array(4).fill(C(0x4f4538, ka))); }
      }
    }
  };

  const bouches = [];
  for (const L of plan.lignes) {
    // --- TUBES : fer à cheval, élargi à l'évitement et dans les gares
    for (const [d0, d1] of L.tubes) {
      const pos = [], col = [], gare = (d) => (d1 > L.long - 1 ? lisse((d - (L.long - 26)) / 4) : 0);
      const lampe = (d) => 0.42 + 0.58 * Math.exp(-((((d - d0 + 6) % 12) - 6) ** 2) / 9) + 0.5 * gare(d);
      const jour = (d) => Math.max(0, 1 - Math.min(d - d0, d1 > L.long - 1 ? 1e9 : d1 - d) / 14) * 0.8;
      const ecl = (d) => Math.min(1.25, lampe(d) + jour(d));
      const coupe = (d) => { const w = 2.15 + L.ecart(d) + gare(d) * 2.6, p = [[-w, -0.1], [-w, 2.1]]; for (let k = 1; k < 8; k++) { const a = Math.PI - (k / 8) * Math.PI; p.push([Math.cos(a) * w, 2.1 + Math.sin(a) * 2.0]); } p.push([w, 2.1], [w, -0.1], [-w, -0.1]); return p; };
      const n = Math.round((d1 - d0) / 3);
      for (let i = 0; i < n; i++) {
        const a = d0 + ((d1 - d0) * i) / n, b = d0 + ((d1 - d0) * (i + 1)) / n, pa = coupe(a), pb = coupe(b), ka = ecl(a), kb = ecl(b);
        for (let q = 0; q + 1 < pa.length; q++) {
          const plancher = q === pa.length - 2, haut = q === 4 || q === 5;
          const base = plancher ? [0.2, 0.185, 0.165] : gare(a) > 0.5 && !haut ? [0.8, 0.76, 0.66] : i % 2 ? [0.42, 0.38, 0.32] : [0.47, 0.43, 0.36];
          const ca = base.map((v) => v * v * ka), cb = base.map((v) => v * v * kb);
          quad(pos, col, L.point(a, pa[q][0], pa[q][1]), L.point(b, pb[q][0], pb[q][1]), L.point(b, pb[q + 1][0], pb[q + 1][1]), L.point(a, pa[q + 1][0], pa[q + 1][1]), ca, cb, cb, ca);
        }
      }
      // tubes fluorescents au sommet de la voûte
      for (let d = d0 + 6; d < d1 - 1; d += 12) quad(pos, col, L.point(d - 0.7, -0.12, 4.02), L.point(d + 0.7, -0.12, 4.02), L.point(d + 0.7, 0.12, 4.02), L.point(d - 0.7, 0.12, 4.02), ...Array(4).fill([1.6, 1.5, 1.25]));
      if (d1 > L.long - 1) { // gare souterraine : fond, quais
        const p = coupe(L.long - 0.1), c = [0.75, 0.7, 0.6];
        for (let q = 1; q + 2 < p.length; q++) { const A = L.point(d1, p[0][0], p[0][1]), B = L.point(d1, p[q][0], p[q][1]), D = L.point(d1, p[q + 1][0], p[q + 1][1]); pos.push(...A, ...B, ...D); col.push(...c, ...c, ...c); }
        for (const s of [-1, 1]) for (let d = d1 - 21; d < d1; d += 3) {
          const w = 4.75, e = Math.min(d + 3, d1), A = [0.72, 0.68, 0.6], J = [0.95, 0.75, 0.15];
          const T = (x0, x1, c2) => (s > 0 ? quad(pos, col, L.point(d, x1, 0.9), L.point(e, x1, 0.9), L.point(e, x0, 0.9), L.point(d, x0, 0.9), c2, c2, c2, c2) : quad(pos, col, L.point(d, -x0, 0.9), L.point(e, -x0, 0.9), L.point(e, -x1, 0.9), L.point(d, -x1, 0.9), c2, c2, c2, c2));
          T(1.7, w, A); T(1.7, 1.95, J);
          s > 0 ? quad(pos, col, L.point(d, 1.7, 0.9), L.point(e, 1.7, 0.9), L.point(e, 1.7, 0), L.point(d, 1.7, 0), ...Array(4).fill([0.4, 0.38, 0.34])) : quad(pos, col, L.point(e, -1.7, 0.9), L.point(d, -1.7, 0.9), L.point(d, -1.7, 0), L.point(e, -1.7, 0), ...Array(4).fill([0.4, 0.38, 0.34]));
        }
      }
      voie(L, d0, d1, pos, col, ecl);
      const tube = ajoute(soupe(pos, col), matTube, `ficelle-${L.id}-tunnel`, false);
      matTube.side = THREE.DoubleSide;
      tube.userData.noShadow = tube.userData.noCull = true;
      tube.visible = false;
      const centres = [d0, d1 > L.long - 1 ? null : d1].filter((d) => d != null).map((d) => L.axe(d));
      bouches.push({ tube, centres, L });
      if (d1 > L.long - 1) { // nom de la gare au mur
        const nom = L.arrets.at(-1).nom, pl = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.8), new THREE.MeshBasicMaterial({ map: makeTextTexture(nom, { color: '#ffffff', bg: '#1c2a4a', font: 'bold 64px sans-serif' }), fog: false }));
        const [ux, uz] = L.dir(L.long - 10);
        for (const s of [-1, 1]) { const o = s < 0 ? pl : pl.clone(); o.position.set(...L.point(L.long - 11, s * 4.6, 2)); o.rotation.y = Math.atan2(uz * s, -ux * s) + (s > 0 ? Math.PI / 2 : Math.PI / 2); o.lookAt(...L.point(L.long - 11, 0, 2)); tube.add(o); }
      }
    }
    // --- CIEL OUVERT : voie, ballast, tablier, piles, murs du talus, bouches
    const pos = [], col = [];
    for (const [d0, d1] of L.libre) {
      voie(L, d0, d1, pos, col, () => 1);
      const minimes = d0 > 100;
      const n = Math.ceil((d1 - d0) / 3), bal = [0.36, 0.33, 0.3], bet = [0.6, 0.57, 0.51];
      for (let i = -1; i <= n; i++) {
        const a = d0 + ((d1 - d0) * i) / n, b = a + (d1 - d0) / n;
        const bout = minimes && (i < 0 || i === n); // au-delà des bouches : le trottoir seul
        const wa = minimes ? 6.2 : 2.5, P = (d, l, h) => L.point(Math.max(0, Math.min(L.long, d)), l, h);
        if (!bout) quad(pos, col, P(a, wa, -0.02), P(b, wa, -0.02), P(b, -wa, -0.02), P(a, -wa, -0.02), bal, bal, bal, bal);
        const [cx, , cz] = P((a + b) / 2, 0, 0), haut = L.y((a + b) / 2) - sol(cx, cz) > 0.9;
        for (const s of [-1, 1]) {
          const l = s * wa, mur = (x, ya, yb, c, dehors) => (dehors === s > 0 ? quad(pos, col, P(a, x, ya), P(a, x, yb), P(b, x, yb), P(b, x, ya), c, c, c, c) : quad(pos, col, P(b, x, ya), P(b, x, yb), P(a, x, yb), P(a, x, ya), c, c, c, c));
          if (minimes) {
            // tranchée : mur au niveau de la rue, trottoir qui couvre le raccord au terrain
            const T = (d) => { const [gx, , gz] = P(d, s * 11, 0); return Math.max(6.8, Math.min(8.4, sol(gx, gz) - L.y(d))); }, ta = T(a), tb = T(b), e = s * 11.2;
            const face = (x, h0, vers) => { const q = [P(a, x, h0), P(a, x, ta + 0.95), P(b, x, tb + 0.95), P(b, x, h0)]; if (vers === s > 0) q.reverse(); quad(pos, col, ...q, bet, bet, bet, bet); };
            if (!bout) { face(l, -0.5, false); face(l + s * 0.35, 4, true); }
            const plat = (x0, x1, h) => { const [m, M] = x0 < x1 ? [x0, x1] : [x1, x0]; quad(pos, col, P(a, M, ta + h), P(b, M, tb + h), P(b, m, tb + h), P(a, m, ta + h), bet, bet, bet, bet); };
            plat(l, l + s * 0.35, 0.95); plat(l + s * 0.35, e, 0.06);
            const c0 = P((a + b) / 2, l + s * 0.17, 0);
            ctx.colliders.push({ minX: c0[0] - 1.6, maxX: c0[0] + 1.6, minZ: c0[2] - 1.6, maxZ: c0[2] + 1.6, minY: c0[1] - 1, maxY: c0[1] + ta + 0.95, seg: [P(a, l, 0)[0], P(a, l, 0)[2], P(b, l, 0)[0], P(b, l, 0)[2]] });
          } else if (!haut) {
            // mur de soutènement : jusqu'au terrain voisin
            const [gx, , gz] = P((a + b) / 2, s * (wa + 2.8), 0), t = Math.max(0.5, sol(gx, gz) - L.y((a + b) / 2) + 0.9);
            mur(l, -0.5, t, bet, false); mur(l + s * 0.4, -0.5, t, bet, true);
            quad(pos, col, P(a, l + 0.4 * (s > 0), t), P(b, l + 0.4 * (s > 0), t), P(b, l - 0.4 * (s < 0), t), P(a, l - 0.4 * (s < 0), t), bet, bet, bet, bet);
          } else {
            mur(l, -1.1, 0.75, bet, true); mur(l - s * 0.2, -0.05, 0.75, bet, false);
            quad(pos, col, P(a, Math.max(l, l - s * 0.2), 0.75), P(b, Math.max(l, l - s * 0.2), 0.75), P(b, Math.min(l, l - s * 0.2), 0.75), P(a, Math.min(l, l - s * 0.2), 0.75), bet, bet, bet, bet);
          }
        }
        if (haut && !minimes) quad(pos, col, P(a, -wa, -1.1), P(b, -wa, -1.1), P(b, wa, -1.1), P(a, wa, -1.1), bet, bet, bet, bet);
      }
    }
    ajoute(soupe(pos, col), mat, `ficelle-${L.id}-voie`);
    const k = new Kit(ctx, 0, 0, 0, 1, 0);
    // piles du viaduc, jamais dans la rue Tramassac
    if (L.libre[0][0] === 0) for (const d of [9, 26, 35, 44]) {
      const [x, y, z] = L.point(d), g = sol(x, z);
      if (y - g > 2 && !(x < -495.5 && x > -505.5)) k.box('stone', x - 0.6, x + 0.6, g - 1, y - 1, z - 1.7, z + 1.7, 0xcfc6b2, { collide: true });
    }
    // bouches de tunnel : mur de pierre percé d'un arc, couronné d'une corniche
    for (const [a, b] of L.tubes) for (const [d, s] of [[a, 1], [b, -1]]) {
      if (d > L.long - 1) continue;
      const w = 2.15 + L.ecart(d), [x, y, z] = L.point(d + s * 0.3), [ux, uz] = L.dir(d), W = w + 2.4, Ht = 5.9;
      const sh = new THREE.Shape([[-W, -1.5], [W, -1.5], [W, Ht], [-W, Ht]].map(([p, q]) => new THREE.Vector2(p, q)));
      const trou = new THREE.Path();
      trou.moveTo(-w, -0.4); trou.lineTo(-w, 2.1);
      for (let q = 1; q < 12; q++) { const t = Math.PI - (q / 12) * Math.PI; trou.lineTo(Math.cos(t) * w, 2.1 + Math.sin(t) * 2); }
      trou.lineTo(w, 2.1); trou.lineTo(w, -0.4); trou.closePath();
      sh.holes.push(trou);
      const ry = Math.atan2(-ux * s, -uz * s); // regarde la voie libre
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false }).translate(0, 0, -0.9);
      k.add('stone', g, { u: x, y, v: z, ry, color: 0xd6cbb2 });
      k.add('stone', new THREE.BoxGeometry(2 * W + 0.5, 0.45, 1.4).translate(0, Ht + 0.2, -0.5), { u: x, y, v: z, ry, color: 0xe4dac4 });
      k.add('paving', new THREE.BoxGeometry(2 * W, 0.4, 5.5).translate(0, 5.0, -3.4), { u: x, y, v: z, ry, color: 0x6a6450 }); // dessus de la voûte, au bord du talus
    }
    k.build(kits, `ficelle-${L.id}-ouvrages`, 1);
  }

  // --- GARE DU VIEUX LYON (1991) : socle de pierre, étage vitré où finissent les
  // deux voies, toit plat débordant, portes à l'est vers la cathédrale
  {
    const G = GARE, xm = (G.x0 + G.x1) / 2, zm = (G.z0 + G.z1) / 2, k = new Kit(ctx, xm, zm, 0, 1, 0), U = (G.x1 - G.x0) / 2, V = (G.z1 - G.z0) / 2;
    const PI = 0xd9cfba, FER = 0x3d4650, VERRE = 0x55707e;
    const mur = (u0, u1, v0, v1, y0, y1, c = PI, key = 'stone') => k.box(key, u0, u1, y0, y1, v0, v1, c, { collide: true });
    for (const s of [-1, 1]) mur(-U, U, s * V, s * (V - 0.5), -2, 5.2);
    mur(-U, -U + 0.5, -V, V, -2, 4.6);
    mur(U - 0.5, U, -V, V, -2, 5.2);
    k.box('paving', -U, U, 4.8, 5.2, -V, V, 0xb9b2a4, { collide: true });
    // quais entre et autour des voies, étage vitré
    for (const s of [-1, 1]) {
      k.box('plain', -U, U, 5.2, 9.6, s * (V - 0.1), s * (V - 0.2), VERRE);
      for (let u = -U; u <= U + 0.01; u += U / 8) k.box('plain', u - 0.09, u + 0.09, 5.2, 9.6, s * V, s * (V - 0.3), FER);
      k.box('plain', -U, U, 7.3, 7.42, s * (V + 0.02), s * (V - 0.3), FER);
      k.solid(-U, U, 5.2, 9.6, s * (V - 0.3), s * V);
    }
    k.box('plain', U - 0.2, U - 0.1, 5.2, 9.6, -V, V, VERRE);
    for (let v = -V; v <= V + 0.01; v += V / 4) k.box('plain', U - 0.3, U, 5.2, 9.6, v - 0.09, v + 0.09, FER);
    k.box('stone', -U - 1.6, U + 1.2, 9.6, 10.2, -V - 0.9, V + 0.9, 0xe6dfcf, { collide: true });
    k.box('slate', -U - 1.2, U + 0.8, 10.2, 10.3, -V - 0.5, V + 0.5, 0x7d858c);
    k.build(kits, 'gare-vieux-lyon', 0.6);
    // passage d'entrée entre les immeubles, jusqu'à l'avenue Adolphe-Max
    const e = new Kit(ctx, -437.4, -242, 0, 0.963, 0.27);
    e.box('stone', -20, -0.4, -1, 5.4, -2.9, 2.9, PI, { collide: true });
    e.box('stone', -0.6, 0, -1, 5.4, 2.2, 2.9, PI); e.box('stone', -0.6, 0, -1, 5.4, -2.9, -2.2, PI);
    e.box('plain', -0.4, -0.3, 0, 3.4, -2.2, 2.2, VERRE);
    for (const v of [-2.2, -1.1, 0, 1.1, 2.2]) e.box('plain', -0.32, -0.2, 0, 3.4, v - 0.05, v + 0.05, FER);
    e.box('stone', -0.6, 0, 3.4, 5.4, -2.9, 2.9, PI);
    e.box('stone', -0.6, 1.9, 3.3, 3.55, -3.1, 3.1, 0xe6dfcf); // auvent
    e.build(kits, 'gare-vieux-lyon-entree', 0.8);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.9), new THREE.MeshBasicMaterial({ map: makeTextTexture('VIEUX LYON  F1  F2', { color: '#ffffff', bg: '#1c2a4a', width: 1024, font: 'bold 92px sans-serif' }) }));
    { const [px, pz] = e.world(0.06, 0); pl.position.set(px, 4.5, pz); pl.rotation.y = Math.atan2(0.963, 0.27); }
    scene.add(pl);
    ctx.pois?.push({ id: 'ficelle', nom: 'Funiculaires — gare du Vieux Lyon', emoji: '🚋', x: SORTIE_BAS.x, z: SORTIE_BAS.z });
  }
  // --- GARE DE FOURVIÈRE : pavillon de pierre face à la basilique
  {
    const x = -818.6, z = -510, k = new Kit(ctx, x, z, sol(x + 5, z), 0.9945, 0.1056), P = 0xe9dfc8, P2 = 0xd9cdb2;
    k.box('stone', -3.6, 2.2, -2, 6.6, -6.4, 6.4, P, { collide: true });
    k.box('stone', -3.8, 2.6, 6.6, 7.2, -6.8, 6.8, P2);
    k.box('slate', -3.4, 2.0, 7.2, 7.4, -6.2, 6.2, 0x6f7a80);
    k.box('stone', 2.2, 2.45, 5.0, 5.3, -6.4, 6.4, P2);
    for (const v of [-4, 0, 4]) {
      k.add('plain', new THREE.ShapeGeometry(roundShape(2.5, 4), 10), { u: 2.23, y: 0.05, v, ry: Math.PI / 2, color: 0x2b323a });
      k.add('stone', new THREE.TorusGeometry(1.4, 0.16, 6, 14, Math.PI), { u: 2.25, y: 2.8, v, ry: Math.PI / 2, color: P2 });
      for (const s of [-1, 1]) k.box('stone', 2.2, 2.42, 0, 2.8, v + s * 1.26, v + s * 1.56, P2);
      k.box('gold', 2.22, 2.27, 0.05, 3.9, v - 0.03, v + 0.03, 0xffffff);
    }
    k.build(kits, 'gare-fourviere', 0.8);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshBasicMaterial({ map: makeTextTexture('FUNICULAIRE', { color: '#f4ecd8', bg: '#5a2a24', font: 'bold 70px Georgia, serif' }) }));
    const [sx, sz] = k.world(2.5, 0);
    pl.position.set(sx, k.o[1] + 5.85, sz); pl.rotation.y = Math.atan2(0.9945, 0.1056);
    scene.add(pl);
    ctx.pois?.push({ id: 'ficelle-haut', nom: 'Funiculaire F2 — gare de Fourvière', emoji: '🚋', x: -810.5, z: -509 });
  }
  // --- MINIMES (quais dans la tranchée) et SAINT-JUST : quais, auvents, totems
  {
    const L = plan.lignes[1], k = new Kit(ctx, 0, 0, 0, 1, 0), [ux, uz] = L.dir(368.5), ry = Math.atan2(ux, uz), y = L.y(368.5);
    for (const s of [-1, 1]) {
      const [x, , z] = L.point(368.5, s * 4.75);
      k.add('paving', new THREE.BoxGeometry(2.8, 0.95, 21), { u: x, y: y + 0.42, v: z, ry, color: 0xc9c0ae });
      const [ax, , az] = L.point(368.5, s * 5.1);
      k.add('plain', new THREE.BoxGeometry(2.6, 0.14, 16), { u: ax, y: y + 4.1, v: az, ry, color: 0xa9b1b6 });
      for (const q of [-7, 0, 7]) { const [px, , pz] = L.point(368.5 + q, s * 5.6); k.add('plain', new THREE.BoxGeometry(0.16, 3.2, 0.16), { u: px, y: y + 2.5, v: pz, ry, color: 0x3d4650 }); }
    }
    for (const [a, tx, tz] of [[L.arrets[1], -810, -92.5], [L.arrets[2], -1221.5, 103.6]]) {
      const g = sol(tx, tz);
      k.box('plain', tx - 0.35, tx + 0.35, g, g + 3, tz - 0.12, tz + 0.12, 0x1c2a4a, { collide: true });
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.9), new THREE.MeshBasicMaterial({ map: makeTextTexture('F1', { color: '#ffffff', bg: '#8a5a2b', width: 128, height: 170, font: 'bold 84px sans-serif' }) }));
      for (const s of [-1, 1]) { const o = pl.clone(); o.position.set(tx, g + 2.4, tz + s * 0.13); o.rotation.y = s > 0 ? 0 : Math.PI; scene.add(o); }
      ctx.pois?.push({ id: a.nom === 'Saint-Just' ? 'ficelle-st-just' : 'ficelle-minimes', nom: `Funiculaire F1 — ${a.nom}`, emoji: '🚋', x: a.x, z: a.z });
    }
    k.build(kits, 'gares-f1', 1);
  }

  // --- VOITURES : deux par ligne, 2 draw calls chacune
  const voitures = [];
  for (const L of plan.lignes) {
    const [caisse, vitres] = voiture(L.voiture, L.couleur);
    for (const haut of [false, true]) {
      const g = new THREE.Group(), a = new THREE.Mesh(caisse, matCaisse), b = new THREE.Mesh(vitres, matVitre);
      a.castShadow = true;
      g.add(a, b);
      g.userData.noCull = true;
      g.rotation.order = 'YXZ';
      scene.add(g);
      voitures.push({ g, L, haut, cote: haut ? -1 : 1 });
    }
  }
  // place de la voiture sur la voie (t = 0,5 = croisement, même hors du milieu exact)
  const milieu = (L) => L.croise[0][0];
  const quaiBas = 6.5; // la voiture s'arrête nez dans la gare
  const abscisse = (L, t) => { const m = milieu(L), h = L.long - L.voiture / 2 - 1; return t < 0.5 ? quaiBas + (m - quaiBas) * t * 2 : m + (h - m) * (t - 0.5) * 2; };
  const poser = (v, st) => { const s = abscisse(v.L, st.t); return { s, p: v.L.point(s, v.cote * v.L.ecart(s), 0) }; };

  let bord = null; // { v, de }
  const sec = () => Date.now() / 1000;
  const descendre = (i) => {
    const a = bord.v.L.arrets[i];
    bord = null;
    ctx.rideFollow?.(null);
    ctx.teleport?.(a.x, sol(a.x, a.z) + 0.1, a.z, a.yaw);
    ctx.notify?.(`🚋 ${a.nom} — tout le monde descend !`);
  };
  const sortie = {
    x: 0, z: 0, r: 6, label: '🚋 En route…', when: () => Boolean(bord),
    action: () => {
      const st = bord.v.st;
      if (st.quai != null && st.quai !== bord.de) descendre(st.quai);
      else ctx.notify?.(st.quai != null ? `🚋 Départ dans ${Math.ceil(st.reste)} s.` : '🚋 On ne descend pas en marche, gone !');
    },
  };
  ctx.interactables.push(sortie);
  ctx.updatables.push(() => {
    const now = sec(), moi = ctx.playerPos?.();
    matVitre.emissiveIntensity = (ctx.env?.night ?? 0) * 0.7;
    for (const v of voitures) {
      const st = (v.st = horaire(v.L, now, v.haut)), { s, p } = poser(v, st);
      v.g.position.set(p[0], p[1] + 0.05, p[2]);
      const [ux, uz] = v.L.dir(s);
      v.g.rotation.y = Math.atan2(ux, uz);
      v.g.rotation.x = -Math.atan2(v.L.y(s + 3) - v.L.y(s - 3), 6);
      // sous la colline : dessinée seulement pour qui est dans le tube
      v.g.visible = v.L.libre.some(([a, b]) => s > a - 12 && s < b + 12) || bord?.v.L === v.L;
    }
    for (const b of bouches) b.tube.visible = bord?.v.L === b.L || (moi ? b.centres.some(([x, z]) => Math.hypot(moi.x - x, moi.z - z) < 160) : false);
    if (!bord) return;
    const st = bord.v.st;
    sortie.x = bord.v.g.position.x; sortie.z = bord.v.g.position.z;
    sortie.label = st.quai != null && st.quai !== bord.de ? `E — Descendre à ${bord.v.L.arrets[st.quai].nom}` : '🚋 En route…';
    if ((st.quai === 0 || st.quai === bord.v.L.arrets.length - 1) && st.quai !== bord.de) descendre(st.quai);
    else if (st.quai == null) bord.de = -1;
  });
  ctx.abortRides?.push(() => { bord = null; ctx.rideFollow?.(null); });

  // Embarquer : au pied de chaque gare, une invite par ligne et par sens
  const monter = (L, i, monte) => {
    if (bord) return;
    const quai = (t) => voitures.find((v) => { if (v.L !== L) return false; const st = horaire(L, t, v.haut); return st.quai === i && st.monte === monte; });
    const v = quai(sec());
    if (!v) {
      let w = 1;
      while (w < 240 && !quai(sec() + w)) w++;
      ctx.notify?.(`🚋 ${L.id} : prochaine voiture dans ${w} s… patience, fenotte !`);
      return;
    }
    bord = { v, de: i };
    ctx.setLook?.(Math.atan2(-L.dir(20)[0], -L.dir(20)[1]) + (monte ? 0 : Math.PI), 0);
    ctx.rideFollow?.(() => { const { p } = poser(v, horaire(L, sec(), v.haut)); return { x: p[0], y: p[1] + 0.85, z: p[2] }; });
    ctx.notify?.(`🚋 ${L.id} direction ${monte ? L.nom : 'Vieux Lyon'} — départ dans ${Math.ceil(horaire(L, sec(), v.haut).reste)} s.`);
  };
  const [F2, F1] = plan.lignes, libre = () => !bord;
  const invite = (x, z, r, label, L, i, monte) => ctx.interactables.push({ x, z, r, label, when: libre, action: () => monter(L, i, monte) });
  invite(-434.6, -243.4, 3.2, 'E — F2 : monter à Fourvière', F2, 0, true);
  invite(-435.6, -238.8, 3.2, 'E — F1 : Minimes et Saint-Just', F1, 0, true);
  invite(-813, -509.5, 5, 'E — F2 : descendre au Vieux Lyon', F2, 1, false);
  invite(-812.5, -93, 3, 'E — F1 : vers Saint-Just', F1, 1, true);
  invite(-812, -87.5, 3, 'E — F1 : vers le Vieux Lyon', F1, 1, false);
  invite(-1219, 104.5, 4, 'E — F1 : descendre au Vieux Lyon', F1, 2, false);
  ctx.ficellesStats = { triangles: Math.round(stat.triangles) };
}
