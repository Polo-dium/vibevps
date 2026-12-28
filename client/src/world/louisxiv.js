// LOUIS XIV À CHEVAL (28/12/2026) : le bronze modelé par Polo (tools/modeles/louisxiv.py), à la place de la
// statue sculptée de world/statue.js, qui tient la place en attendant le fichier (ou s'il manque).
// Piédestal de marbre d'un seul tenant : UN profil mouluré qui fait le tour du plan, panneaux, nom doré.
// Faits vérifiés : François-Frédéric Lemot, 1825, 5,70 m, regard au nord, à la romaine sans selle ni étriers
// (visiterlyon.com) ; les figures du Rhône et de la Saône, des frères Coustou, sont au musée des Beaux-Arts
// depuis 2021 (mba-lyon.fr) : elles ne sont donc PAS au pied du Roi.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chargerGlb, geometriePlate } from '../render/glb.js';
import { detail } from '../render/detail.js';
import { makeRand } from './layout.js';
import { buildRoyalStatue } from './statue.js';
import { Atelier, matiereAtelier } from './atelier.js';

const promesses = {};
const charger = (f) => (promesses[f] ??= chargerGlb(f).then((M) => ({ geo: geometriePlate(M.bronze), src: M.bronze.material })).catch((e) => { console.warn('👑 statue non chargée :', e?.message); promesses[f] = null; return null; }));
function bronze(src) {
  // PBR au palier Élevé ; ailleurs une carte de métal sans reflets sortirait noire
  const m = detail.high ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, color: new THREE.Color(1.75, 1.7, 1.55) });
  if (detail.high) { m.metalness = 0.72; m.envMapIntensity = 1.25; m.color.setRGB(1.5, 1.42, 1.25); }
  return m;
}

/** groupe de la statue, sabots à y = 0, cheval vers +x, 5,70 m ; `cible` = maillage à toucher (léger) */
export function statueLouisXIV({ apres = null } = {}) {
  const g = new THREE.Group(); g.name = 'louis-xiv';
  const vieux = buildRoyalStatue(); vieux.scale.setScalar(1.42); g.add(vieux);
  const poser = async () => {
    const loin = await charger('/objets/louisxiv-loin.glb'); if (!loin) return;
    const lod = new THREE.LOD(), maille = (P, nom) => { const o = new THREE.Mesh(P.geo, bronze(P.src)); o.name = nom; o.castShadow = o.receiveShadow = true; o.userData.noTile = o.userData.noCull = true; return o; };
    const a = maille(loin, 'louis-xiv-loin'); lod.addLevel(a, 0); lod.userData.noCull = lod.userData.noTile = true;
    g.remove(vieux); g.add(lod); g.traverse((o) => { o.updateMatrix(); }); g.updateMatrixWorld(true); apres?.(a);
    const pres = await charger('/objets/louisxiv.glb'); if (!pres) return;
    lod.levels.length = 0; lod.clear(); lod.addLevel(maille(pres, 'louis-xiv-pres'), 0); lod.addLevel(a, 75, 0.1);
    g.traverse((o) => { o.updateMatrix(); }); g.updateMatrixWorld(true);
  };
  poser();
  return g;
}

/** marbre clair veiné, raccordé bord à bord (2 m par image) */
let marbre = null;
function textureMarbre() {
  if (marbre) return marbre;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = makeRand(1825);
  x.fillStyle = '#d9d4c8'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); const cl = r() < 0.5 ? '255,252,244' : '150,146,140'; g.addColorStop(0, `rgba(${cl},0.08)`); g.addColorStop(1, `rgba(${cl},0)`); const X = r() * S, Y = r() * S, a = 20 + r() * 80, b = 12 + r() * 46; for (const i of [-S, 0, S]) for (const j of [-S, 0, S]) { if (X + i < -a || X + i > S + a || Y + j < -b || Y + j > S + b) continue; x.save(); x.translate(X + i, Y + j); x.scale(a, b); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); } }
  for (let i = 0; i < 26; i++) { let px = r() * S, py = r() * S, a = r() * 6.28; x.strokeStyle = `rgba(112,108,106,${0.08 + r() * 0.17})`; x.lineWidth = 0.6 + r() * 1.5; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 16; py += Math.sin(a) * 16; x.lineTo(px, py); } x.stroke(); }
  marbre = new THREE.CanvasTexture(c); marbre.colorSpace = THREE.SRGBColorSpace; marbre.wrapS = marbre.wrapT = THREE.RepeatWrapping; marbre.anisotropy = 4; return marbre;
}

// profil [saillie par rapport au fût, hauteur], du sol au bloc de tête
const PROFIL = [[1.5, 0], [1.5, 0.27], [1.46, 0.3], [1.08, 0.3], [1.08, 0.57], [1.04, 0.6], [0.66, 0.6], [0.66, 1.12], [0.6, 1.2], [0.5, 1.22], [0.52, 1.3], [0.47, 1.38], [0.36, 1.42], [0.3, 1.5], [0.16, 1.6], [0.12, 1.66], [0.04, 1.68], [0, 1.74],
  [0, 3.86], [0.05, 3.9], [0.09, 3.95], [0.05, 4.0], [0.03, 4.02], [0.05, 4.12], [0.16, 4.26], [0.3, 4.32], [0.36, 4.34], [0.36, 4.48], [0.42, 4.52], [0.46, 4.6], [0.46, 4.64], [0.1, 4.7], [0.06, 4.72], [0.06, 4.9]];
export const HAUT_PIEDESTAL = 4.9;
const HX = 2.4, HZ = 1.28; // demi-fût (long, large)

/** le profil fait le tour du rectangle, angles en onglet ; UV en mètres / 2 */
function tourner(P, hx, hz) {
  const pos = [], nor = [], uv = [], n = P.length;
  const N = P.slice(1).map(([o, y], i) => { const dx = o - P[i][0], dy = y - P[i][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  const doux = (i, k) => { const a = N[i], b = N[i + k]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a; const s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s); return [s[0] / l, s[1] / l]; };
  let v = 0;
  for (let i = 0; i < n - 1; i++) {
    const [o0, y0] = P[i], [o1, y1] = P[i + 1], l = Math.hypot(o1 - o0, y1 - y0), n0 = doux(i, -1), n1 = doux(i, 1);
    for (let f = 0; f < 4; f++) {
      const q = f * Math.PI / 2, c = Math.round(Math.cos(q)), s = Math.round(Math.sin(q)), a = f % 2 ? hz : hx, b = f % 2 ? hx : hz; // face : normale (s, c), long (c, −s)
      const p = (o, y, t) => { const d = b + o, e = (a + o) * t; return [s * d + c * e, y, c * d - s * e, e]; };
      const A = p(o0, y0, -1), B = p(o0, y0, 1), C = p(o1, y1, 1), D = p(o1, y1, -1);
      for (const [Q, m, w] of [[A, n0, v], [B, n0, v], [C, n1, v + l], [A, n0, v], [C, n1, v + l], [D, n1, v + l]]) { pos.push(Q[0], Q[1], Q[2]); nor.push(s * m[0], m[1], c * m[0]); uv.push(Q[3] / 2 + f * 0.31, w / 2); }
    }
    v += l;
  }
  const o = P[n - 1][0], y = P[n - 1][1], X = hx + o, Z = hz + o;
  for (const [x, z] of [[-X, -Z], [-X, Z], [X, Z], [-X, -Z], [X, Z], [X, -Z]]) { pos.push(x, y, z); nor.push(0, 1, 0); uv.push(x / 2, z / 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
/** cadre mouluré d'un panneau (plan x-y, vers +z) */
function cadre(w, h) {
  const g = tourner([[0.07, 0], [0.065, 0.02], [0.045, 0.034], [0.02, 0.028], [0, 0]], w / 2, h / 2).rotateX(Math.PI / 2);
  const p = g.attributes.position.count - 6; for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(a.array.slice(0, p * a.itemSize), a.itemSize)); } return g; // (sans le dessus : le nu du marbre reste visible)
}
function dore(texte) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 192; const x = c.getContext('2d');
  x.font = '700 128px "Times New Roman", "Liberation Serif", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; try { x.letterSpacing = '14px'; } catch { /* vieux navigateur */ }
  x.fillStyle = 'rgba(60,44,16,0.85)'; x.fillText(texte, 514, 103); const g = x.createLinearGradient(0, 40, 0, 160); g.addColorStop(0, '#f1cf72'); g.addColorStop(0.5, '#c9962f'); g.addColorStop(1, '#e8c15c'); x.fillStyle = g; x.fillText(texte, 512, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export const ETIQUETTE = {
  titre: '👑 Louis XIV à cheval',
  texte: 'Reproduction du bronze de François-Frédéric Lemot, inauguré en 1825.\n\nLe roi est représenté à la romaine, sans selle ni étriers. Il tient les rênes de la main gauche et le bâton de commandement de la main droite.\n\nLes figures du Rhône et de la Saône, des frères Coustou, qui l’ont longtemps accompagné, sont aujourd’hui au musée des Beaux-Arts de Lyon.',
};
function plaque() {
  const W = 900, H = 600, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#26302b'; x.fillRect(0, 0, W, H); x.strokeStyle = '#c9a35a'; x.lineWidth = 6; x.strokeRect(22, 22, W - 44, H - 44);
  x.fillStyle = '#e9cf8e'; x.font = '700 66px Georgia, serif'; x.fillText('Louis XIV à cheval', 60, 118);
  x.fillStyle = '#f2ede0'; x.font = '34px Georgia, serif'; let y = 184;
  for (const par of ETIQUETTE.texte.split('\n\n').slice(0, 2)) { let l = ''; for (const m of par.split(' ')) { if (x.measureText(l + m).width > W - 124) { x.fillText(l, 60, y); y += 46; l = ''; } l += m + ' '; } x.fillText(l, 60, y); y += 68; }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** piédestal, bornes à chaînes et lutrin : repère de la statue (cheval vers +x), posé par un groupe */
export function piedestalLouisXIV({ bornes = true } = {}) {
  const g = new THREE.Group(); g.name = 'piedestal-louis-xiv';
  const mat = new THREE.MeshLambertMaterial({ map: textureMarbre(), color: 0xf4efe4 }), L = [tourner(PROFIL, HX, HZ)];
  const PY = 2.8, PH = 1.5;
  for (const s of [1, -1]) {
    L.push(cadre(3.9, PH).rotateY(s > 0 ? 0 : Math.PI).translate(0, PY, s * HZ));
    L.push(cadre(1.75, PH).rotateY(s * Math.PI / 2).translate(s * HX, PY, 0));
  }
  const corps = new THREE.Mesh(mergeGeometries(L.map((q) => (q.index ? q.toNonIndexed() : q))), mat); corps.name = 'piedestal-marbre'; corps.castShadow = corps.receiveShadow = true; g.add(corps);
  const pied = new THREE.Mesh(new THREE.BoxGeometry(4.34, 0.13, 2.0).translate(0, HAUT_PIEDESTAL + 0.065, 0), new THREE.MeshLambertMaterial({ color: 0x4a4a3c })); pied.name = 'louis-xiv-plaque'; pied.castShadow = pied.receiveShadow = true; g.add(pied);
  const nom = new THREE.MeshLambertMaterial({ map: dore('LOUIS XIV'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, emissive: 0x2a1f08 });
  const noms = new THREE.Mesh(mergeGeometries([0, Math.PI].map((a) => new THREE.PlaneGeometry(3.3, 0.62).translate(0, PY, HZ + 0.006).rotateY(a))), nom); noms.name = 'louis-xiv-nom'; noms.userData.noShadow = true; g.add(noms);
  if (bornes) {
    const A = new Atelier(), P = [], n = 12;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2, x = Math.cos(a) * 6.5, z = Math.sin(a) * 5.0; P.push([x, z]); A.tour([[0, 0], [0.21, 0], [0.21, 0.08], [0.15, 0.13], [0.12, 0.7], [0.16, 0.76], [0.16, 0.81], [0.09, 0.85], [0.15, 0.94], [0.12, 1.04], [0, 1.08]], 10, 0xb9b2a3, x, 0, z); }
    for (let i = 0; i < n; i++) { // chaînes qui pendent, coupées devant le lutrin
      if (i === n / 4 - 1) continue; const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % n], K = 7; let av = null;
      for (let k = 0; k <= K; k++) { const t = k / K, q = [x0 + (x1 - x0) * t, 0.74 - 0.9 * t * (1 - t), z0 + (z1 - z0) * t]; if (av) A.barre(av, q, 0.022, 0x23262a, 4); av = q; }
    }
    // lutrin, face au promeneur
    A.barre([0, 0, 5.55], [0, 0.95, 5.55], 0.045, 0x23262a, 8); A.barre([0, 0, 5.55], [0, 0.04, 5.55], 0.2, 0x23262a, 12);
    const pl = new THREE.BoxGeometry(1.02, 0.7, 0.035); pl.rotateX(-0.72).translate(0, 1.08, 5.55); A.add(pl, 0x23262a);
    const b = new THREE.Mesh(A.fin(), matiereAtelier()); b.name = 'louis-xiv-bornes'; b.castShadow = b.receiveShadow = true; g.add(b);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.64).translate(0, 0, 0.021).rotateX(-0.72).translate(0, 1.08, 5.55), new THREE.MeshLambertMaterial({ map: plaque(), emissive: 0x1a1a18 })); f.name = 'louis-xiv-etiquette'; f.userData.noShadow = true; g.add(f);
  }
  return g;
}
// demi-emprises des deux marches et du corps (collisions, repère de la statue)
export const EMPRISES = [[HX + 1.5, HZ + 1.5, 0.3], [HX + 1.08, HZ + 1.08, 0.6], [HX + 0.66, HZ + 0.66, 1.2], [HX + 0.12, HZ + 0.12, 4.6], [HX + 0.46, HZ + 0.46, HAUT_PIEDESTAL]];
