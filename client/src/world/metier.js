import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MARQUES, dessinerFils } from './canutAtlas.js';
import { textureSoie } from './soie.js';

// LE MÉTIER JACQUARD À BRAS (24/12/2026), en mètres et au geste près. Deux métiers
// partagent les mêmes maillages instanciés : 7 appels de dessin pour les pièces qui
// bougent, le bâti étant fondu dans la salle (canutAtelier.js).
//   BIS    la pédale : la mécanique lit un carton, la moitié des fils se lève
//   TAN    on repousse le battant
//   CLAQUE la navette traverse la chaîne ouverte et bute dans sa boîte
//   PAN    le battant ramené tasse la trame, le tissu avance
// Repère d'un métier : x à la droite du tisseur, y en haut, d devant lui (z = −d).
const CHENE = 0xa87c4c, CLAIR = 0xc29a66, SOMBRE = 0x6b4a2c, FER = 0x4a4a4c;
export const FACURE = 0.75;            // là où le fil devient tissu
const LISSE = 1.46, ARRIERE = 2.5, Y0 = 0.9;
const PIVOT = [2.3, 0.93], BRAS = 1.38; // le battant pend de [y, d]
const CYL = [3.42, 1.83];              // le cylindre carré qui présente les cartons
// la chaîne de cartons : boucle [d, y]
const BOUCLE = [[1.83, 3.5], [1.93, 3.42], [1.98, 3.2], [2.01, 2.6], [2.04, 1.85], [2.09, 1.66], [2.17, 1.6], [2.25, 1.66], [2.3, 1.85], [2.33, 2.6], [2.35, 3.2], [2.32, 3.36], [2.22, 3.44], [2.05, 3.49]];
const PAS_CARTON = 0.074;

const peindre = (g0, hex, marque = MARQUES.blanc, k = 1) => { // géométrie de petit objet : couleur, ombre propre, case de l'atlas
  const g = g0.index ? g0.toNonIndexed() : g0, n = g.attributes.normal, c = new THREE.Color(hex), col = new Float32Array(n.count * 3), uv = g.attributes.uv;
  for (let i = 0; i < n.count; i++) {
    const L = k * (0.62 + 0.26 * n.getY(i) + 0.14 * Math.max(0, n.getZ(i)) - 0.05 * n.getX(i));
    col[i * 3] = c.r * L; col[i * 3 + 1] = c.g * L; col[i * 3 + 2] = c.b * L;
    uv.setXY(i, marque[0] + (marque[2] - marque[0]) * uv.getX(i), marque[1] + (marque[3] - marque[1]) * uv.getY(i));
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};
const pave = (x0, x1, y0, y1, d0, d1, hex, marque, k) => peindre(new THREE.BoxGeometry(x1 - x0, y1 - y0, d1 - d0).translate((x0 + x1) / 2, (y0 + y1) / 2, -(d0 + d1) / 2), hex, marque, k);

/** Bâti immobile, ajouté à l'atelier `D` (restoBouchon.js) au point (u, w) de la salle. */
export function bati(D, u, w) {
  const b = (x0, x1, y0, y1, d0, d1, t = CHENE, o = {}) => D.boite(u + x0, u + x1, y0, y1, -(w + d1), -(w + d0), t, { marque: MARQUES.chene, ...o });
  for (const s of [-1, 1]) {
    const X = (a, c) => (s > 0 ? [a, c] : [-c, -a]);
    for (const [d, h] of [[0.02, 1.02], [1.2, 3.05], [2.46, 3.05]]) b(...X(0.98, 1.1), 0, h, d, d + 0.12);
    b(...X(0.99, 1.09), 0.82, 0.94, 0.02, 2.58); b(...X(0.99, 1.09), 0.24, 0.33, 0.02, 2.58, SOMBRE);
    b(...X(0.99, 1.09), 2.26, 2.36, 0.8, 2.58); b(...X(0.98, 1.1), 2.96, 3.07, 0.78, 2.58);
    b(...X(1.0, 1.08), 2.36, 2.96, 0.84, 0.92);
  }
  // traverses : poitrinière, porte-battant, sommiers
  b(-1, 1, 0.8, 0.87, 0.04, 0.12, CLAIR); b(-1.1, 1.1, 2.3, 2.37, 0.89, 0.97, CLAIR); b(-1.1, 1.1, 2.97, 3.06, 1.2, 1.32); b(-1.1, 1.1, 2.97, 3.06, 2.0, 2.1); b(-1.1, 1.1, 2.97, 3.06, 2.46, 2.58);
  // ensouple arrière : la réserve de fils, et ses joues
  D.geo(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 16).rotateZ(Math.PI / 2).translate(u, 0.8, -(w + ARRIERE + 0.12)), 0xeadfc6);
  for (const s of [-1, 1]) D.geo(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 18).rotateZ(Math.PI / 2).translate(u + s * 0.62, 0.8, -(w + ARRIERE + 0.12)), CHENE);
  // planche d'arcades : chaque corde y passe par son trou
  b(-0.64, 0.64, 2.12, 2.15, LISSE - 0.16, LISSE + 0.16, CLAIR); for (const x of [-0.7, 0.62]) b(x, x + 0.08, 2.08, 3.0, LISSE - 0.03, LISSE + 0.03, SOMBRE);
  // LA MÉCANIQUE, tout en haut
  b(-0.42, 0.42, 3.07, 3.14, 1.2, 1.78, SOMBRE); b(-0.42, 0.42, 3.66, 3.74, 1.2, 1.78, SOMBRE);
  for (const x of [-0.42, 0.36]) b(x, x + 0.06, 3.14, 3.66, 1.2, 1.78, CHENE);
  for (const d of [1.24, 1.74]) for (const s of [0, 1]) { // les deux faces, à crochets
    const z = -(w + d), a = u - 0.36, c = u + 0.36;
    D.quad(s ? [[a, 3.14, z], [c, 3.14, z], [c, 3.66, z], [a, 3.66, z]] : [[c, 3.14, z], [a, 3.14, z], [a, 3.66, z], [c, 3.66, z]], MARQUES.crochets, 0xffffff, 1.2);
  }
  for (const x of [-0.31, 0.27]) b(x, x + 0.04, 3.38, 3.46, 1.74, 1.88, FER, { marque: MARQUES.blanc });
  b(-0.33, 0.33, 3.33, 3.37, 2.28, 2.32, FER, { marque: MARQUES.blanc }); // rouleau de renvoi des cartons
  // plombs sous les lisses, bascule de tension, banquette
  for (let i = 0; i < 28; i++) D.boite(u - 0.54 + i * 0.04, u - 0.53 + i * 0.04, 0.42, 0.53, -(w + LISSE + 0.012), -(w + LISSE), 0x77797c, { sans: 'HB' });
  b(-0.75, 0.75, 0.4, 0.46, -0.62, -0.28, 0x8b6238); for (const x of [-0.7, 0.62]) b(x, x + 0.08, 0, 0.4, -0.6, -0.3, SOMBRE);
  // corde et poignée de la navette, sur le côté droit du tisseur
  b(0.283, 0.291, 1.42, 2.3, 0.6, 0.608, 0xd9ccaa, { marque: MARQUES.blanc, sans: 'HB' });
}

export function creerMetiers(groupe, places, { atlas, soies = [5, 1] }) {
  const N = places.length, sansNeige = (m) => { m.defines = { ...m.defines, NO_SNOW: '' }; return m; };
  const mBois = sansNeige(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }));
  const mCarton = sansNeige(new THREE.MeshBasicMaterial({ map: atlas, side: THREE.DoubleSide }));
  const fils = dessinerFils();
  const mFils = sansNeige(new THREE.MeshBasicMaterial({ map: fils, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  const inst = (g, m, n, nom) => { const im = new THREE.InstancedMesh(g, m, n); im.name = nom; im.frustumCulled = false; im.userData.noCull = im.userData.noShadow = im.userData.noTile = true; groupe.add(im); return im; };
  // --- géométries
  const nappe = (Q, u = 2, v = 1) => { // quadrilatères [d, y] successifs, largeur ±0,56, fils dans la longueur
    const p = [], t = [];
    for (let i = 0; i + 1 < Q.length; i++) { const [d0, y0] = Q[i], [d1, y1] = Q[i + 1]; for (const [x, k] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { p.push(x * 0.56, k ? y1 : y0, -(k ? d1 : d0)); t.push((x * u) / 2 + u / 2, k * v); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); return g;
  };
  const harnais = inst(nappe([[0, 0.5], [0, 3.05]]), mFils, N * 2, 'metier-lisses');
  const chaine = inst(nappe([[FACURE, 0], [LISSE, 1], [ARRIERE, 0]]), mFils, N * 2, 'metier-chaine');
  const B = [];
  for (const s of [-1, 1]) {
    B.push(pave(s > 0 ? 0.68 : -0.74, s > 0 ? 0.74 : -0.68, -BRAS - 0.04, 0.02, -0.03, 0.03, CHENE, MARQUES.chene));
    B.push(pave(s > 0 ? 0.62 : -1.0, s > 0 ? 1.0 : -0.62, -BRAS - 0.02, -BRAS + 0.07, -0.13, -0.1, CLAIR, MARQUES.chene)); // boîte à navette
  }
  B.push(pave(-1.02, 1.02, -BRAS - 0.1, -BRAS - 0.01, -0.13, 0.03, CHENE, MARQUES.chene), pave(-0.66, 0.66, -BRAS + 0.12, -BRAS + 0.17, -0.035, 0.035, CLAIR, MARQUES.chene));
  for (const r of [0, Math.PI]) B.push(peindre(new THREE.PlaneGeometry(1.32, 0.13).rotateY(r).translate(0, -BRAS + 0.055, 0), 0xffffff, MARQUES.peigne, 1.2));
  const battant = inst(mergeGeometries(B), mBois, N, 'metier-battant');
  const navette = inst(mergeGeometries([peindre(new THREE.SphereGeometry(1, 12, 6).scale(0.135, 0.017, 0.026), 0xd9a55c, undefined, 1.25), ...[-1, 1].map((s) => peindre(new THREE.ConeGeometry(0.009, 0.05, 6).rotateZ((-s * Math.PI) / 2).translate(s * 0.145, 0, 0), 0xd5d7da, undefined, 1.4)), pave(-0.05, 0.05, 0.01, 0.022, -0.012, 0.012, 0x7c1f33)]), mBois, N, 'metier-navette');
  const cylindre = inst(pave(-0.26, 0.26, -0.036, 0.036, -0.036, 0.036, CLAIR, MARQUES.chene, 1.1), mBois, N, 'metier-cylindre');
  const marche = inst(mergeGeometries([pave(-0.06, 0.06, 0, 0.035, 0, 1.4, SOMBRE, MARQUES.chene, 1.1), pave(-0.13, 0.13, 0.03, 0.055, 1.08, 1.36, CLAIR, MARQUES.chene)]), mBois, N, 'metier-marche');
  // cartons : longueur de la boucle, puis position à l'abscisse s
  const L = [0]; BOUCLE.forEach((p, i) => { const q = BOUCLE[(i + 1) % BOUCLE.length]; L.push(L[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const LT = L[BOUCLE.length], NC = Math.floor(LT / PAS_CARTON), PC = LT / NC;
  const cg = new THREE.PlaneGeometry(0.46, 0.068), [cu0, cv0, cu1, cv1] = MARQUES.carton;
  for (let i = 0; i < 4; i++) cg.attributes.uv.setXY(i, cu0 + (cu1 - cu0) * cg.attributes.uv.getX(i), cv0 + (cv1 - cv0) * cg.attributes.uv.getY(i));
  const cartons = inst(cg, mCarton, N * NC, 'metier-cartons');
  // tissu : de la façure à la poitrinière, puis enroulé dessous ; un maillage par métier (sa soie)
  const TIS = [[FACURE, Y0], [0.12, 0.885], [0.05, 0.872], [0.02, 0.83], [0.08, 0.76], [0.2, 0.68]];
  for (let i = 0; i <= 12; i++) { const a = 1.9 - (i / 12) * 5.2; TIS.push([0.3 + Math.cos(a) * 0.125, 0.57 + Math.sin(a) * 0.125]); }
  const tg = new THREE.BufferGeometry(), tp = [], tu = [], tc = []; let acc = 0;
  for (let i = 0; i + 1 < TIS.length; i++) {
    const [d0, y0] = TIS[i], [d1, y1] = TIS[i + 1], l = Math.hypot(d1 - d0, y1 - y0), ny = Math.abs(d1 - d0) / l, k = i < 1 ? 1.02 : 0.45 + 0.45 * ny;
    for (const [x, e] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { tp.push(x * 0.52, e ? y1 : y0, -(e ? d1 : d0)); tu.push(x * 1.04, -(acc + e * l) * 2); tc.push(k, k, k); }
    acc += l;
  }
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  const tissus = places.map(([u, w], k) => {
    const m = new THREE.Mesh(tg, sansNeige(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    m.position.set(u, 0, -w); m.name = `metier-tissu-${k}`; m.userData.noShadow = m.userData.noCull = m.userData.noTile = true; groupe.add(m);
    return m;
  });
  const matieres = [mBois, mCarton, mFils, ...tissus.map((t) => t.material)];

  // --- état : cibles posées par les gestes, rejointes en douceur
  const E = places.map(() => ({ pair: 1, lA: 0, lB: 0, cA: 0, cB: 0, b: 0, cb: 0, n: -1, cn: -1, p: 0, cp: 0, c: 0, cc: 0, t: 0, ct: 0, sale: true }));
  const M = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), base = new THREE.Matrix4();
  const set = (im, i, m) => im.setMatrixAt(i, m);
  function dessiner(k) {
    const e = E[k], [u, w] = places[k];
    base.makeTranslation(u, 0, -w);
    [e.lA, e.lB].forEach((h, j) => {
      set(harnais, k * 2 + j, M.copy(base).multiply(R.makeTranslation(j * 0.004, h * 0.085, -(LISSE + (j - 0.5) * 0.05))));
      set(chaine, k * 2 + j, M.copy(base).multiply(R.makeTranslation(j * 0.004, Y0, 0)).multiply(S.makeScale(1, h * 0.085 - 0.012, 1)));
    });
    const a = -0.1 + e.b * 0.23; // angle du battant : façure → lisses
    set(battant, k, M.copy(base).multiply(R.makeTranslation(0, PIVOT[0], -PIVOT[1])).multiply(S.makeRotationX(a)));
    const by = PIVOT[0] - Math.cos(a) * BRAS, bd = PIVOT[1] + Math.sin(a) * BRAS;
    set(navette, k, M.copy(base).multiply(R.makeTranslation(e.n * 0.8, by + 0.012, -(bd - 0.055))));
    set(cylindre, k, M.copy(base).multiply(R.makeTranslation(0, CYL[0], -CYL[1])).multiply(S.makeRotationX(-(e.c * Math.PI) / 2)));
    set(marche, k, M.copy(base).multiply(R.makeTranslation(0, 0.05, -1.5)).multiply(S.makeRotationX(-0.02 - 0.09 * (1 - e.p))).multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    for (let i = 0; i < NC; i++) {
      const s = (((i + e.c) * PC) % LT + LT) % LT;
      let q = 0; while (q < BOUCLE.length - 1 && L[q + 1] < s) q++;
      const f = (s - L[q]) / (L[q + 1] - L[q]), p0 = BOUCLE[q], p1 = BOUCLE[(q + 1) % BOUCLE.length], l = L[q + 1] - L[q];
      Y.set(0, (p1[1] - p0[1]) / l, -(p1[0] - p0[0]) / l); Z.crossVectors(X, Y);
      M.makeBasis(X, Y, Z).setPosition(u, p0[1] + (p1[1] - p0[1]) * f, -(w + p0[0] + (p1[0] - p0[0]) * f));
      set(cartons, k * NC + i, M);
    }
    const t = tissus[k].material.map; if (t) t.offset.y = e.t;
  }
  const instances = [harnais, chaine, battant, navette, cylindre, marche, cartons];
  const api = {
    NC, matieres, etat: E,
    /** geste 0 pédale, 1 battant repoussé, 2 navette, 3 battant ramené */
    geste(k, n) {
      const e = E[k];
      e.sale = true;
      if (n === 0) { e.pair = -e.pair; e.cA = e.pair > 0 ? 1 : 0; e.cB = 1 - e.cA; e.cp = 1; e.cc += 1; }
      else if (n === 1) e.cb = 1;
      else if (n === 2) e.cn = e.cn < 0 ? 1 : -1;
      else { e.cb = 0; e.cp = 0; e.ct += 0.08; }
    },
    repos(k) { const e = E[k]; e.cb = 0; e.cp = 0; e.sale = true; },
    soie(k, rang) {
      const m = tissus[k].material, t = textureSoie(rang).clone();
      m.map?.dispose(); m.map = t; t.needsUpdate = true; m.needsUpdate = true; E[k].sale = true;
    },
    // la main gauche sur le battant, la droite sur la poignée de la navette : repère du métier [x, y, d]
    mains(k) { const e = E[k], a = -0.1 + e.b * 0.23; return { g: [-0.26, PIVOT[0] - Math.cos(a) * (BRAS - 0.17), PIVOT[1] + Math.sin(a) * (BRAS - 0.17)], d: [0.287, 1.36 - 0.12 * Math.max(0, 1 - Math.abs(e.n)), 0.6] }; },
    maj(dt) {
      let bouge = false;
      E.forEach((e, k) => {
        if (!e.sale) return;
        const vers = (a, c, v) => a + (c - a) * (1 - Math.exp(-dt / v));
        e.lA = vers(e.lA, e.cA, 0.05); e.lB = vers(e.lB, e.cB, 0.05); e.p = vers(e.p, e.cp, 0.04); e.c = vers(e.c, e.cc, 0.05);
        e.b = vers(e.b, e.cb, e.cb ? 0.055 : 0.028); e.t = vers(e.t, e.ct, 0.06);
        const dn = e.cn - e.n; e.n += Math.sign(dn) * Math.min(Math.abs(dn), dt * 14);
        dessiner(k); bouge = true;
        if (Math.abs(e.lA - e.cA) + Math.abs(e.b - e.cb) + Math.abs(dn) + Math.abs(e.c - e.cc) + Math.abs(e.t - e.ct) + Math.abs(e.p - e.cp) < 0.004) e.sale = false;
      });
      if (bouge) for (const im of instances) im.instanceMatrix.needsUpdate = true;
    },
  };
  places.forEach((_, k) => { api.soie(k, soies[k] ?? 1); dessiner(k); });
  return api;
}
