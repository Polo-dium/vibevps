// PIERRES SERTIES SUR LES LAMES (28/12/2026) : un cristal de Chamonix taillé, dans son chaton, sur la garde ou au talon de
// la lame, des deux côtés. Une taille par minéral (on les reconnaît sans la couleur). Règles : shared/sertissage.js.
//   poserPierre(modele, id) à la construction de l'arme (avant melee.js `pivotize`) ; majPierre(modele, minéral ou −1)
// Rangées dans un groupe `pierre` : un modèle en fichier qui remplace la lame (armesGlb.js) les laisse en place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MINERAUX } from '../../../shared/cristaux.js';
import { Soupe, TEINTES, matiereCristal } from './cristalModele.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), OR = [0.75, 0.55, 0.22], ARGENT = [0.62, 0.65, 0.7];
const mele = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const metal = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
// tailles : contour du feuilletis (rayon 1), en tournant ; la table regarde +z
const rond = (n, r = 1, d = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + d) / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
const TAILLES = {
  roche: { c: rond(12), table: 0.52, h: 0.62, or: OR }, // brillant
  fume: { c: [[1, 0.42], [0.72, 0.72], [-0.72, 0.72], [-1, 0.42], [-1, -0.42], [-0.72, -0.72], [0.72, -0.72], [1, -0.42]], table: 0.6, h: 0.5, or: ARGENT, degres: true }, // émeraude, à gradins
  fluorite: { c: rond(4, 1.12, 0.5), table: 0.06, h: 0.95, or: OR }, // l'octaèdre naturel, à moitié sorti
  gwindel: { c: rond(6, 1), table: 0.4, h: 0.66, or: ARGENT, tour: 0.55 }, // vrillé
};
const faites = new Map();
/** la pierre et son chaton : rayon 1, posée sur z = 0, table vers +z */
export function geoPierre(mineral) {
  if (faites.has(mineral)) return faites.get(mineral);
  const id = MINERAUX[mineral].id, T = TAILLES[id], [c0, c1] = TEINTES[id], S = new Soupe(), n = T.c.length, z0 = 0.16;
  const tourne = ([x, y], a, k, z) => V((x * Math.cos(a) - y * Math.sin(a)) * k, (x * Math.sin(a) + y * Math.cos(a)) * k, z);
  const rangs = T.degres ? [[1, z0], [0.82, z0 + T.h * 0.6], [T.table, z0 + T.h]] : [[1, z0], [(1 + T.table) / 2 + 0.06, z0 + T.h * 0.62], [T.table, z0 + T.h]];
  const P = rangs.map(([k, z], j) => T.c.map((q) => tourne(q, (T.tour ?? 0) * j, k, z)));
  for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) {
    const a = P[j][i], b = P[j][(i + 1) % n], c = P[j + 1][(i + 1) % n], d = P[j + 1][i], u = mele(c0, c1, 0.35 + 0.5 * ((i * 7 + j * 3) % 5) / 4), v = mele(c0, c1, 0.9);
    S.tri(a, b, c, u, u, v); S.tri(a, c, d, u, v, v);
  }
  const m = V(0, 0, z0 + T.h); for (let i = 0; i < n; i++) S.tri(m, P[2][i], P[2][(i + 1) % n], c1, c1, c1);
  // chaton : fond, lèvre qui suit la pierre, quatre griffes
  const L = [S.geo()], bord = new THREE.CatmullRomCurve3(T.c.flatMap(([x, y], i) => { const [x2, y2] = T.c[(i + 1) % n]; return [V(x * 1.06, y * 1.06, 0.13), V(x * 0.53 + x2 * 0.53, y * 0.53 + y2 * 0.53, 0.13)]; }), true, 'catmullrom', 0.1);
  L.push(metal(new THREE.TubeGeometry(bord, 40, 0.13, 6, true), T.or)); const f = new THREE.Shape(T.c.map(([x, y]) => new THREE.Vector2(x * 1.1, y * 1.1))); L.push(metal(new THREE.ExtrudeGeometry(f, { depth: 0.12, bevelEnabled: false }), mele(T.or, [0, 0, 0], 0.35)));
  for (let i = 0; i < 4; i++) { const [x, y] = T.c[Math.round((i * n) / 4 + (T.degres ? 1 : 0)) % n]; L.push(metal(new THREE.SphereGeometry(0.15, 7, 5).translate(x * 0.97, y * 0.97, 0.24), T.or)); }
  const g = mergeGeometries(L); g.computeBoundingSphere(); faites.set(mineral, g); return g;
}

// où elle se pose : [demi-épaisseur en x, v (hauteur), u (vers la pointe), rayon], des deux côtés ; au talon de la lame
// quand la main couvre la garde, sinon on ne la verrait jamais à la première personne
const PLACES = {
  couteau: [0.0032, -0.027, 0.1185, 0.0115], papillon: [0.0026, 0, 0.1045, 0.0082], karambit: [0.0035, -0.002, 0.06, 0.0092],
  epee: [0.0165, 0, 0.0925, 0.0135], dagues: [0.0042, 0, 0.0815, 0.0112],
};
export function poserPierre(modele, id) {
  const P = PLACES[id]; if (!P || !modele) return modele;
  for (const hote of id === 'dagues' ? modele.children.slice(0, 2) : [modele]) {
    const G = new THREE.Group(); G.name = 'pierre'; G.visible = false;
    for (const s of [-1, 1]) { const o = new THREE.Mesh(new THREE.BufferGeometry(), matiereCristal()); o.position.set(s * P[0], P[1], -P[2]); o.rotation.y = (s * Math.PI) / 2; o.scale.setScalar(P[3]); o.userData.noShadow = true; o.name = 'pierre-serti'; G.add(o); }
    const lame = hote.userData.papillon?.lame; // (le papillon : sur la lame, qui tourne)
    if (lame) { G.position.copy(lame.position).negate(); lame.add(G); } else hote.add(G);
  }
  return modele;
}
export function majPierre(modele, mineral = -1) {
  modele?.traverse((G) => { if (G.name !== 'pierre') return; G.visible = mineral >= 0; if (mineral >= 0) for (const o of G.children) o.geometry = geoPierre(mineral); });
}
