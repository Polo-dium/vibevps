// BOIS DES MONTS D'OR (24/12/2026) : chênes, châtaigniers et frênes (nus l'hiver), pins et houx
// persistants, vergers en rangs, arbres des jardins. Les MÊMES arbres que Lyon (trees.js, photo
// lointaine d'arbresLoin.js). Trois anneaux :
//   - en volume à moins de 150 m, en photo jusqu'à R2 : semés par carrés de 100 m, calculés une fois
//     puis gardés, recopiés quand on se déplace ;
//   - au-delà, un arbre pour cinq, plus gros, posés une fois pour toute la carte (lodInstances) ;
//   - plus loin encore, la canopée peinte au sol (montsdor.js).
// Tout vient d'un hachage de la position : les mêmes arbres chez tout le monde.
import * as THREE from 'three';
import { bareCrownGeometry, bareCrownMaterial, bareTrunkGeometry, everCrownGeometry, everFoliageMaterial, planeBarkTexture, treeCrownGeometry, treeFoliageMaterial, treeTrunkGeometry, NEIGE_NU, NEIGE_CEDRE } from './trees.js';
import { imposteurArbre, fonduProche, FONDU0, FONDU1 } from './arbresLoin.js';
import { lodInstances } from '../render/instlod.js';

const hash = (x, z, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const C = 100, N = 7; // carré (m), valeurs par arbre : x, y, z, hauteur, largeur, persistant, teinte
const PAS = C / 14; // ~7,1 m entre deux semis

export function* buildArbres(ctx, { H, landAt, season, half, libre, isoles = [] }) {
  const niveau = ctx.detail ?? 'moyen';
  const R2 = niveau === 'eleve' ? 1250 : niveau === 'bas' ? 520 : 900;
  const nu = season === 'hiver';
  // --- semis d'un carré
  const pousse = (x, z, i, j) => {
    const L = landAt(x, z);
    if (!L) return null;
    const h = hash(i, j, 3);
    let p = L.bois * 0.86 + L.fruit * 0.18 + L.ville * 0.045 + L.pre * 0.006 + (1 - Math.min(1, L.bois + L.ville + L.pre + L.vigne + L.roche + L.fruit)) * 0.03;
    if (L.vigne > 0.3 || L.roche > 0.5) p *= 0.05;
    if (h > p) return null;
    return L.bois > 0.4 ? 1 : L.fruit > 0.3 ? 2 : 3; // forêt, friche, jardin
  };
  const carres = new Map();
  const carre = (ci, cj) => {
    const k = ci * 4096 + cj;
    let a = carres.get(k);
    if (a) return a;
    const o = [];
    for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) {
      const gi = ci * 14 + i, gj = cj * 14 + j;
      const x = -half + (gi + 0.1 + 0.8 * hash(gi, gj)) * PAS, z = -half + (gj + 0.1 + 0.8 * hash(gi, gj, 1)) * PAS;
      const g = pousse(x, z, gi, gj);
      if (!g || !libre(x, z, g === 1 ? 1.6 : 2.6)) continue;
      const v = hash(gi, gj, 5), e = hash(gi, gj, 6);
      const s = g === 1 ? 1.45 + v * 1.0 : g === 2 ? 0.7 + v * 0.5 : 0.8 + v * 0.75; // hauteur / 6,5 m
      const y = H(x, z);
      // versants nord et crêtes calcaires : plus de pins et de houx
      const ever = e < (g === 1 ? 0.13 : g === 3 ? 0.24 : 0.02) ? 1 : 0;
      o.push(x, y, z, s, s * (g === 1 ? 0.92 : 1.08) * (0.88 + hash(gi, gj, 7) * 0.28), ever, hash(gi, gj, 8));
    }
    a = new Float32Array(o);
    carres.set(k, a);
    if (carres.size > 1600) carres.delete(carres.keys().next().value);
    return a;
  };
  // arbres relevés un à un (OpenStreetMap) : ajoutés à leur carré
  for (let i = 0; i + 1 < isoles.length; i += 2) {
    if (!(i & 15)) yield;
    const x = isoles[i], z = isoles[i + 1];
    if (Math.abs(x) > half - 5 || Math.abs(z) > half - 5 || !libre(x, z, 0.4)) continue;
    const ci = Math.floor((x + half) / C), cj = Math.floor((z + half) / C), k = ci * 4096 + cj, a = carre(ci, cj), b = new Float32Array(a.length + N), v = hash(x * 4, z * 4, 9);
    b.set(a); b.set([x, H(x, z), z, 1 + v * 0.6, 1 + v * 0.7, v < 0.12 ? 1 : 0, v], a.length);
    carres.set(k, b);
  }

  // --- modèles : ceux de Lyon
  const ecorce = planeBarkTexture();
  const tGeo = nu ? bareTrunkGeometry() : treeTrunkGeometry(), cGeo = nu ? bareCrownGeometry() : treeCrownGeometry(), eGeo = everCrownGeometry();
  const tMat = fonduProche(new THREE.MeshLambertMaterial({ map: ecorce }), 'tronc');
  const cMat = fonduProche(nu ? bareCrownMaterial().clone() : treeFoliageMaterial(0x5b8a3f), nu ? 'nu' : 'feuillu');
  const eMat = fonduProche(everFoliageMaterial(), 'cedre');
  tMat.userData.noSeason = eMat.userData.noSeason = true;
  yield;
  // (dans Lyon, la photo de l'arbre est déjà prise : une photo de moins au vol, et de la mémoire en moins)
  const loinC = ctx.photosArbres?.feuillu ?? imposteurArbre(ctx.renderer, [
    { geo: tGeo, y: 1.2, map: ecorce, coul: nu ? new THREE.Color(0.6, 0.55, 0.54) : new THREE.Color(1, 0.55, 0.6) },
    { geo: cGeo, y: 3.6, sy: 0.95, map: cMat.map, test: cMat.map ? 0.5 : 0, neige: nu ? NEIGE_NU : 1 },
  ], { color: cMat.color, noSeason: nu, densite: nu ? 0.95 : 1.1 });
  yield;
  const loinE = ctx.photosArbres?.persistant ?? imposteurArbre(ctx.renderer, [
    { geo: tGeo, y: 1.2, map: ecorce, coul: new THREE.Color(1, 0.44, 0.47) },
    { geo: eGeo, y: 3.7, sy: 1.1, map: eMat.map, test: eMat.map ? 0.5 : 0, neige: eMat.map ? NEIGE_CEDRE : 1 },
  ], { noSeason: true });
  yield;
  const CAP1 = 2600, CAP2 = niveau === 'eleve' ? 46000 : niveau === 'bas' ? 9000 : 26000;
  const inst = (g, m, n, nom, ombre) => {
    const im = new THREE.InstancedMesh(g, m, n);
    im.count = 0; im.frustumCulled = false; im.name = nom; im.castShadow = ombre; im.receiveShadow = false;
    im.userData.noCull = true; if (!ombre) im.userData.noShadow = true;
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    ctx.scene.add(im);
    return im;
  };
  const tronc = inst(tGeo, tMat, CAP1, 'bois-troncs', true), cour = inst(cGeo, cMat, CAP1, 'bois-couronnes', true), pers = inst(eGeo, eMat, CAP1 >> 1, 'bois-persistants', true);
  const lc = inst(loinC.geo, loinC.mat, CAP2, 'bois-loin', false), le = inst(loinE.geo, loinE.mat, CAP2 >> 2, 'bois-loin-persistants', false);

  const col = new THREE.Color();
  const teinte = (ever, t) => {
    if (ever) return col.setRGB(0.12 + t * 0.07, 0.20 + t * 0.07, 0.10 + t * 0.05);
    if (nu) { const k = 0.82 + t * 0.36; return col.setRGB(k * 0.96, k * (0.93 + t * 0.05), k * (0.78 + t * 0.08)); }
    if (season === 'automne') return t < 0.4 ? col.setRGB(1.9, 0.85, 0.35) : t < 0.7 ? col.setRGB(1.5, 1.05, 0.45) : col.setRGB(1.0, 0.95, 0.8);
    return col.setHSL(0.27 + t * 0.07, 0.45, 0.3 + t * 0.12);
  };
  const poser = (im, k, sx, sy, x, y, z) => {
    const a = im.instanceMatrix.array, o = k * 16;
    a[o] = sx; a[o + 5] = sy; a[o + 10] = sx; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
    a[o + 1] = a[o + 2] = a[o + 3] = a[o + 4] = a[o + 6] = a[o + 7] = a[o + 8] = a[o + 9] = a[o + 11] = 0;
    im.instanceColor.array.set([col.r, col.g, col.b], k * 3);
  };
  const fini = (im, n) => {
    im.count = n;
    for (const [b, t] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * t); b.needsUpdate = true; }
  };
  const PRES = FONDU1 + 12, LOIN = FONDU0 - 12;
  const pres = (px, pz) => {
    let n = 0, a = 0, b = 0;
    for (let ci = Math.floor((px - PRES + half) / C); ci <= Math.floor((px + PRES + half) / C); ci++) for (let cj = Math.floor((pz - PRES + half) / C); cj <= Math.floor((pz + PRES + half) / C); cj++) {
      const d = carre(ci, cj);
      for (let i = 0; i < d.length && n < CAP1; i += N) {
        const x = d[i], y = d[i + 1], z = d[i + 2], s = d[i + 3], w = d[i + 4];
        if ((x - px) ** 2 + (z - pz) ** 2 > PRES * PRES) continue;
        const e = d[i + 5] > 0.5, st = s ** 0.6;
        if (e) col.setRGB(0.2, 0.12, 0.09); else { const t = d[i + 6]; col.setRGB(0.52 + t * 0.2, 0.46 + t * 0.18, 0.38 + t * 0.16); } // (chêne, châtaignier : plus sombres qu'un platane)
        poser(tronc, n++, st, s, x, y + 1.2 * s, z);
        teinte(e, d[i + 6]);
        if (e) { if (b < CAP1 >> 1) poser(pers, b++, w * 1.05, s * 1.1, x, y + 3.7 * s, z); } else poser(cour, a++, w, s * 0.95, x, y + 3.6 * s, z);
      }
    }
    fini(tronc, n); fini(cour, a); fini(pers, b);
  };
  // photo : par anneaux de carrés, du plus proche au plus loin ; carrés neufs étalés (4 ms par image)
  let W = null;
  const loin = (t0) => {
    const { px, pz, liste } = W;
    while (W.k < liste.length) {
      const [ci, cj] = liste[W.k++], d = carre(ci, cj);
      for (let i = 0; i < d.length; i += N) {
        const x = d[i], z = d[i + 2], q = (x - px) ** 2 + (z - pz) ** 2;
        if (q < LOIN * LOIN || q > R2 * R2) continue;
        const e = d[i + 5] > 0.5;
        teinte(e, d[i + 6]);
        if (e) { if (W.e < CAP2 >> 2) W.E.push(x, d[i + 1], z, d[i + 3], d[i + 4] * 1.05, col.r, col.g, col.b) && W.e++; } else if (W.n < CAP2) W.D.push(x, d[i + 1], z, d[i + 3] * 0.98, d[i + 4], col.r, col.g, col.b) && W.n++;
      }
      if (performance.now() - t0 > W.ms) return false;
    }
    for (const [im, T] of [[lc, W.D], [le, W.E]]) {
      let n = 0;
      for (let i = 0; i < T.length; i += 8) { col.setRGB(T[i + 5], T[i + 6], T[i + 7]); poser(im, n++, T[i + 4], T[i + 3], T[i], T[i + 1], T[i + 2]); }
      fini(im, n);
    }
    W = null;
    return true;
  };
  const anneau = (px, pz, ms) => {
    const liste = [], c0 = Math.floor((px + half) / C), c1 = Math.floor((pz + half) / C), r = Math.ceil(R2 / C), max = Math.ceil((2 * half) / C);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= (r + 1) * (r + 1) && c0 + i >= 0 && c1 + j >= 0 && c0 + i < max && c1 + j < max) liste.push([c0 + i, c1 + j, i * i + j * j]);
    liste.sort((a, b) => a[2] - b[2]);
    W = { px, pz, liste, k: 0, n: 0, e: 0, D: [], E: [], ms };
  };

  // --- troisième anneau : bouquets lointains, posés une fois
  {
    const P3 = 19, m = Math.floor((2 * half) / P3), D = [], E = [];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      if (!(i & 63)) yield;
      const x = -half + (i + hash(i, j, 11)) * P3, z = -half + (j + hash(i, j, 12)) * P3, L = landAt(x, z);
      if (!L || L.bois < 0.55 || hash(i, j, 13) > 0.92 || !libre(x, z, 3)) continue;
      const v = hash(i, j, 14), e = hash(i, j, 15) < 0.13;
      (e ? E : D).push([x, H(x, z), z, 1.9 + v * 0.8, 2.9 + v * 1.3, hash(i, j, 16)]);
    }
    for (const [T, L3, e] of [[D, loinC, false], [E, loinE, true]]) {
      if (!T.length) continue;
      const im = inst(L3.geo, L3.mat, T.length, 'bois-horizon', false);
      im.count = T.length;
      for (let k = 0; k < T.length; k++) { if (!(k & 1023)) yield; const [x, y, z, s, w, t] = T[k]; teinte(e, t); poser(im, k, w, s, x, y, z); }
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
      lodInstances(im, { minD: R2 - 40, maxD: niveau === 'bas' ? 2600 : 5200, vers: ctx.monde ? (p) => { const [x, , z] = ctx.ici(p.x, 0, p.z); return { x, z }; } : null });
    }
    // ambiance sonore : feuilles et oiseaux (ambiance.js)
    ctx.arbresSon = Float32Array.from([...D.map((t) => [t[0], t[2], 0]), ...E.map((t) => [t[0], t[2], 1])].flat());
  }

  const at1 = new THREE.Vector2(1e9, 0), at2 = new THREE.Vector2(1e9, 0);
  const poses = new Map(); // carré → colliders des troncs (posés à moins de ~60 m, retirés au-delà)
  const troncs = (px, pz) => {
    const garde = new Set();
    for (let ci = Math.floor((px - 45 + half) / C); ci <= Math.floor((px + 45 + half) / C); ci++) for (let cj = Math.floor((pz - 45 + half) / C); cj <= Math.floor((pz + 45 + half) / C); cj++) {
      const k = ci * 4096 + cj;
      garde.add(k);
      if (poses.has(k)) continue;
      const d = carre(ci, cj), l = [];
      for (let i = 0; i < d.length; i += N) { const r = 0.22 + d[i + 3] * 0.08, b = { minX: d[i] - r, maxX: d[i] + r, minZ: d[i + 2] - r, maxZ: d[i + 2] + r, minY: d[i + 1] - 0.5, maxY: d[i + 1] + 4 }; ctx.colliders.push(b); l.push(b); }
      poses.set(k, l);
    }
    for (const [k, l] of poses) if (!garde.has(k)) { for (const b of l) ctx.colliders.remove?.(b); poses.delete(k); }
  };
  const suivre = (p, ms = 3, doux = false) => { // (doux : jamais tout d'un coup)
    if (Math.hypot(p.x - at1.x, p.z - at1.y) > 9) { at1.set(p.x, p.z); pres(p.x, p.z); troncs(p.x, p.z); }
    if (!W && Math.hypot(p.x - at2.x, p.z - at2.y) > 45) { const saut = Math.hypot(p.x - at2.x, p.z - at2.y) > 500; at2.set(p.x, p.z); anneau(p.x, p.z, saut && !doux ? 1e9 : ms); }
    if (W) loin(performance.now());
  };
  return { suivre, stats: () => ({ pres: tronc.count, loin: lc.count + le.count, carres: carres.size }) };
}
