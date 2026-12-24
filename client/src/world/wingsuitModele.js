// LA COMBINAISON AILÉE (wingsuit.js, et equipement.js pour les autres joueurs).
// Modelée dans le repère du personnage DEBOUT (pieds en y = 0, regard −z) : la
// combinaison enveloppe l'avatar mis en croix (`MAINS`), ailes tendues entre
// les bras et le buste et entre les jambes, sac du parachute, casque. En vol
// tout le corps bascule à plat ventre (`poseAile`). Dessin inventé.
import * as THREE from 'three';
import { Maille } from './aiguilleOutils.js';

export const CENTRE = 1.05; // le ventre : point que suit la physique, à cette hauteur du corps debout
const EC = 0.3; // écart des jambes (avatars.js, ecarter)
// poignets de l'avatar (repère du groupe) + sens des doigts, + sens auriculaire → index
export const MAINS = {
  l: [-0.555, 1.115, 0.05, -0.82, -0.55, 0, 0.55, -0.82, -0.1],
  r: [0.555, 1.115, 0.05, 0.82, -0.55, 0, -0.55, -0.82, -0.1],
  jambes: EC, ouvertes: true,
};
// quatre tenues : [ailes, pointes, corps]
const TENUES = [
  [[0.92, 0.24, 0.02], [0.95, 0.9, 0.82], [0.035, 0.05, 0.08]],
  [[0.01, 0.42, 0.46], [0.95, 0.72, 0.05], [0.04, 0.045, 0.055]],
  [[0.86, 0.6, 0.02], [0.06, 0.08, 0.1], [0.05, 0.05, 0.055]],
  [[0.42, 0.07, 0.42], [0.2, 0.75, 0.62], [0.04, 0.035, 0.06]],
];
const cache = new Map();

function toile(t) {
  const [A, P, K] = TENUES[t], m = new Maille(), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const grille = (f, nu, nv, col) => {
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = f(i / nu, j / nv), b = f((i + 1) / nu, j / nv), c = f((i + 1) / nu, (j + 1) / nv), d = f(i / nu, (j + 1) / nv);
      m.quad(a, b, c, d, col((i + 0.5) / nu, (j + 0.5) / nv));
    }
  };
  for (const s of [-1, 1]) {
    // aile du bras : du buste (u = 0) au poignet (u = 1), du bord d'attaque (v = 0) au genou
    const aile = (u, v) => {
      const bx = 0.13 + 0.09 * v, by = 1.45 - 0.93 * v, ox = 0.62 - 0.05 * v, oy = 1.13 - 0.2 * v;
      const x = bx + (ox - bx) * u, y = by + (oy - by) * u + 0.075 * Math.sin(Math.PI * u) * v * v;
      const z = 0.03 + 0.105 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.04)) * Math.sin(Math.PI * (0.1 + 0.8 * v)); // gonflée par le vent
      return [s * x, y, z];
    };
    grille(aile, 7, 6, (u, v) => (v < 0.17 ? K : u > 0.72 ? P : Math.floor(v * 6) % 3 === 2 ? mix(A, P, 0.75) : mix(A, K, 0.12 * Math.floor(u * 7) % 2)));
    m.barre([s * 0.14, 1.45, 0.01], [s * 0.56, 1.13, 0.045], 0.115, K); // manche
    m.barre([s * 0.105, 0.94, 0], [s * 0.225, 0.52, 0.01], 0.17, K); // jambe
    m.barre([s * 0.225, 0.52, 0.01], [s * 0.345, 0.1, 0.03], 0.13, K);
    m.geometrie(new THREE.SphereGeometry(1, 8, 6), new THREE.Matrix4().compose(new THREE.Vector3(s * 0.365, 0.03, 0.02), new THREE.Quaternion(), new THREE.Vector3(0.055, 0.11, 0.075)), [0.05, 0.05, 0.055]);
  }
  // aile des jambes
  grille((u, v) => { const k = u * 2 - 1, l = 0.12 + 0.22 * v; return [k * l, 0.9 - 0.76 * v + 0.1 * (1 - k * k) * v * v, 0.03 + 0.09 * (1 - k * k) * Math.sin(Math.PI * (0.12 + 0.75 * v))]; }, 6, 5, (u, v) => (v > 0.8 ? P : Math.abs(u - 0.5) < 0.17 ? mix(A, P, 0.75) : A));
  // buste, sac du parachute et ses sangles
  m.geometrie(new THREE.SphereGeometry(1, 12, 9), new THREE.Matrix4().compose(new THREE.Vector3(0, 1.17, 0), new THREE.Quaternion(), new THREE.Vector3(0.205, 0.37, 0.15)), K);
  m.boite(0, 1.24, 0.17, 0.3, 0.42, 0.12, mix(K, [0.3, 0.32, 0.35], 0.25)); m.boite(0, 1.27, 0.235, 0.24, 0.2, 0.02, A);
  for (const s of [-1, 1]) m.barre([s * 0.1, 1.5, 0.05], [s * 0.12, 1.1, -0.15], 0.035, A);
  return m.geo();
}
function casque(t) {
  const [A, P] = TENUES[t], m = new Maille(), M = (x, y, z, a, b, c, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(a, b, c));
  m.geometrie(new THREE.SphereGeometry(1, 14, 10), M(0, 1.66, 0.01, 0.125, 0.15, 0.142), P);
  m.geometrie(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, 1.05), M(0, 1.675, -0.012, 0.128, 0.152, 0.147, -0.62), [0.03, 0.045, 0.06]); // visière, levée vers l'avant du vol
  m.boite(0, 1.7, 0.155, 0.05, 0.12, 0.02, A);
  return m.geo();
}
export function makeWingsuitModel(t = 0) {
  t = ((t % TENUES.length) + TENUES.length) % TENUES.length;
  if (!cache.has(t)) cache.set(t, [toile(t), casque(t)]);
  const mat = (cache.get('mat') ?? cache.set('mat', (() => { const x = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); x.defines = { NO_SNOW: '' }; return x; })()).get('mat'));
  const g = new THREE.Group();
  g.name = 'wingsuit';
  g.rotation.order = 'YZX';
  const [a, b] = cache.get(t), T = new THREE.Mesh(a, mat), C = new THREE.Mesh(b, mat);
  T.castShadow = C.castShadow = true;
  for (const o of [T, C]) { o.frustumCulled = false; g.add(o); }
  g.userData.casque = C;
  g.visible = false;
  g.userData.noCull = true; // (sinon culling.js la gardait masquée après un vol fini loin de là)
  return g;
}
const _e = new THREE.Euler(), _v = new THREE.Vector3();
/**
 * Pose du corps (et de la combinaison) : ventre en (x, y, z), cap, `elev` =
 * élévation de la tête (π/2 debout, 0 à plat), `bank` > 0 = penché à droite.
 * Rend { x, y, z } des pieds et { rx, ry, rz } (ordre 'YZX').
 */
export function poseAile(x, y, z, cap, elev, bank) {
  _e.set(elev - Math.PI / 2, cap, -bank, 'YZX');
  _v.set(0, CENTRE, 0).applyEuler(_e);
  return { x: x - _v.x, y: y - _v.y, z: z - _v.z, rx: _e.x, ry: cap, rz: -bank };
}
