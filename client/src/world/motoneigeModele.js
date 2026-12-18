// MOTONEIGE — le modèle (18/12/2026) : volumes arrondis fusionnés, couleurs
// de sommets, aucun fichier. Avant en −z, origine au sol sous la chenille.
// Module à part (sans la physique) : world/equipement.js le charge à la
// demande pour les joueurs distants.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TEINTES = [0xd8232a, 0x1f6fd8, 0xf2c21a, 0x22262c];
const NOIR = 0x121316, CHASSIS = 0x2a2d33, GRIS = 0x5a6069, SELLE = 0x17181c, VERRE = 0x3a4c5c;
// ------------------------------------------------------------ modèle
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
function piece(out, geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone()).setAttribute('normal', g.attributes.normal.clone());
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s));
  _c.setHex(hex); // (setHex convertit en linéaire : c'est ce qu'attend la couleur de sommet)
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.push(g);
}
const rb = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r, l, n = 8) => new THREE.CylinderGeometry(r, r, l, n);

const bulleParts = () => { const o = []; piece(o, bx(0.50, 0.26, 0.02), VERRE, 0, 0.95, -0.45, 0.7); return o; };
function corpsParts(teinte) {
  const o = [];
  // chenille et tunnel
  piece(o, rb(0.40, 0.30, 1.52, 0.14), NOIR, 0, 0.17, 0.60);
  piece(o, rb(0.48, 0.20, 1.55, 0.05), CHASSIS, 0, 0.43, 0.56);
  for (const sx of [-1, 1]) {
    piece(o, bx(0.20, 0.035, 1.15), CHASSIS, sx * 0.35, 0.33, 0.30); // marchepieds
    piece(o, rb(0.13, 0.30, 0.74, 0.05), teinte, sx * 0.375, 0.52, -0.28, 0, sx * -0.08, 0); // flancs
    piece(o, bx(0.44, 0.04, 0.06), GRIS, sx * 0.36, 0.25, -0.86, 0, 0, sx * -0.42); // triangle de suspension
    piece(o, bx(0.44, 0.04, 0.06), GRIS, sx * 0.36, 0.25, -1.02, 0, 0, sx * -0.42);
    piece(o, cyl(0.032, 0.40), 0xe6e6ea, sx * 0.40, 0.40, -0.94, 0, 0, sx * 0.55); // amortisseur
    piece(o, bx(0.02, 0.12, 0.16), 0xff7a1a, sx * 0.44, 0.50, -0.02); // catadioptre
  }
  // coque basse, capot, nez
  piece(o, rb(0.72, 0.26, 0.98, 0.10), CHASSIS, 0, 0.36, -0.62);
  piece(o, rb(0.74, 0.28, 0.92, 0.12), teinte, 0, 0.60, -0.58, -0.24);
  piece(o, rb(0.60, 0.20, 0.34, 0.09), teinte, 0, 0.46, -1.10, -0.12);
  piece(o, rb(0.36, 0.08, 0.05, 0.02), 0xfff2c0, 0, 0.55, -1.25, -0.3); // phare
  piece(o, bx(0.30, 0.02, 0.36), NOIR, 0, 0.745, -0.66, -0.24); // ouïe du capot
  // tableau de bord, bulle
  piece(o, rb(0.42, 0.14, 0.30, 0.05), NOIR, 0, 0.80, -0.30);
  // selle et dosseret
  piece(o, rb(0.36, 0.20, 0.98, 0.08), SELLE, 0, 0.63, 0.42);
  piece(o, rb(0.34, 0.20, 0.20, 0.07), SELLE, 0, 0.79, 0.90);
  // porte-bagages, feu, bavette
  piece(o, bx(0.50, 0.03, 0.32), GRIS, 0, 0.56, 1.20);
  piece(o, bx(0.22, 0.06, 0.03), 0xff1a1a, 0, 0.50, 1.345);
  piece(o, bx(0.42, 0.30, 0.02), NOIR, 0, 0.24, 1.37, 0.12);
  return o;
}
function skiParts() {
  const o = [];
  piece(o, bx(0.15, 0.03, 1.06), NOIR, 0, 0.03, 0.06);
  piece(o, bx(0.15, 0.03, 0.26), NOIR, 0, 0.085, -0.57, 0.5);
  piece(o, bx(0.05, 0.24, 0.06), GRIS, 0, 0.16, 0);
  piece(o, bx(0.02, 0.05, 0.9), 0x8a8f98, 0, 0.0, 0.05); // quille
  return o;
}
function guidonParts() {
  const o = [];
  piece(o, cyl(0.025, 0.36), GRIS, 0, 0.14, 0.03, 0.35);
  piece(o, cyl(0.02, 0.66), GRIS, 0, 0.30, 0.09, 0, 0, Math.PI / 2);
  for (const sx of [-1, 1]) piece(o, cyl(0.028, 0.13), NOIR, sx * 0.30, 0.30, 0.09, 0, 0, Math.PI / 2);
  return o;
}
const SKI_X = 0.50, SKI_Z = -0.95;
export const GUIDON = [0, 0.78, -0.24];
const placer = (parts, x, y, z) => parts.map((g) => g.translate(x, y, z));

const geoCache = new Map();
/** géométrie complète (skis droits) d'une motoneige garée, par teinte */
export function geoGaree(ti) {
  if (!geoCache.has(ti)) {
    const parts = [...corpsParts(TEINTES[ti]), ...bulleParts(), ...placer(skiParts(), -SKI_X, 0, SKI_Z), ...placer(skiParts(), SKI_X, 0, SKI_Z), ...placer(guidonParts(), ...GUIDON)];
    geoCache.set(ti, mergeGeometries(parts));
  }
  return geoCache.get(ti);
}
let matCache = null;
export const materiau = () => (matCache ??= Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { defines: { NO_SNOW: '' } }));

/** motoneige « en pièces » : skis et guidon qui braquent (conduite, joueurs distants) */
export function makeMotoneigeModel(ti = 0) {
  const g = new THREE.Group();
  const mat = materiau();
  const corps = new THREE.Mesh(mergeGeometries(corpsParts(TEINTES[ti % TEINTES.length])), mat);
  const sg = mergeGeometries(skiParts());
  const skis = [-1, 1].map((sx) => { const m = new THREE.Mesh(sg, mat); m.position.set(sx * SKI_X, 0, SKI_Z); return m; });
  const guidon = new THREE.Mesh(mergeGeometries(guidonParts()), mat);
  guidon.position.set(...GUIDON);
  // bulle : vraie vitre fumée (on voit à travers, à bord)
  const bulle = new THREE.Mesh(mergeGeometries(bulleParts()), new THREE.MeshLambertMaterial({ color: 0x9fc4dc, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
  g.add(corps, ...skis, guidon, bulle);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  g.rotation.order = 'YXZ';
  // (k > 0 = à droite : rotation NÉGATIVE autour de y — il tournait à l'envers)
  g.userData.braquer = (k) => { skis[0].rotation.y = skis[1].rotation.y = -k * 0.5; guidon.rotation.y = -k * 0.6; };
  g.name = 'motoneige';
  return g;
}
// place du pilote dans le repère de la motoneige (assise, œil)
// (`oeil` : hauteur des yeux au-dessus de l'assise, pilote assis)
export const SELLE_MOTO = { y: 0.16, z: 0.4, oeil: 1.42 };

