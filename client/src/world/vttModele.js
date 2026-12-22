// VTT de descente (22/12/2026) : cadre suspendu, fourche à double té, gros pneus.
// Avant en −z, origine au sol au milieu de l'empattement. Zéro fichier.
import * as THREE from 'three';
import { pieces } from './velov.js';

const R = 0.36, ZF = -0.62, ZR = 0.6;       // roues : rayon, avant, arrière
const PIVOT = [0, 0.95, -0.4];              // axe de direction
export const GUIDON_VTT = [0.37, 1.1, -0.37]; // poignée droite (guidon droit)
export const PEDALES = 0.33;                // hauteur des pédales (pilote debout dessus)

const NOIR = 0x17181c, GRIS = 0x8f979e, OR = 0xc8902c, BLANC = 0xe9ecef;
function roue() {
  const w = pieces();
  w.add(new THREE.TorusGeometry(R - 0.035, 0.04, 7, 26).rotateY(Math.PI / 2), NOIR);
  // crampons
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; w.box(0.06, 0.018, 0.03, 0, Math.cos(a) * (R + 0.002), Math.sin(a) * (R + 0.002), 0x0e0f11, -a); }
  w.add(new THREE.TorusGeometry(R - 0.075, 0.013, 4, 26).rotateY(Math.PI / 2), 0x2b2f35);
  w.tube([-0.06, 0, 0], [0.06, 0, 0], 0.03, GRIS, 8);
  w.add(new THREE.CylinderGeometry(0.09, 0.09, 0.006, 16).rotateZ(Math.PI / 2).translate(-0.045, 0, 0), GRIS);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI, x = i % 2 ? 0.02 : -0.02; w.tube([x, Math.cos(a) * (R - 0.08), Math.sin(a) * (R - 0.08)], [-x, -Math.cos(a) * (R - 0.08), -Math.sin(a) * (R - 0.08)], 0.003, GRIS, 3); }
  return w.fin();
}
function cadre(hex) {
  const c = pieces(), t = (a, b, r, h, n = 8) => c.tube(a, b, r, h, n);
  t([0, 0.88, -0.36], [0, 0.4, 0.04], 0.042, hex);           // tube diagonal
  t([0, 0.97, -0.37], [0, 0.72, 0.2], 0.034, hex);           // tube supérieur
  t([0, 0.8, -0.35], [0, 1.02, -0.43], 0.036, hex);          // douille
  t([0, 0.4, 0.04], [0, 0.72, 0.2], 0.032, hex);             // tube de selle
  t([0, 0.7, 0.19], [0, 0.88, 0.27], 0.017, NOIR);           // tige
  c.box(0.075, 0.035, 0.26, 0, 0.9, 0.27, NOIR, 0.12); c.box(0.13, 0.035, 0.1, 0, 0.905, 0.37, NOIR, 0.12);
  t([0, 0.5, 0.1], [0, 0.76, 0.02], 0.03, OR);               // amortisseur
  for (const s of [-1, 1]) {
    t([s * 0.075, R, ZR], [s * 0.04, 0.42, 0.08], 0.017, hex);
    t([s * 0.075, R, ZR], [s * 0.045, 0.66, 0.2], 0.014, hex);
    t([s * 0.07, 0.36, 0.04], [s * 0.095, 0.36, 0.04 + s * 0.17], 0.013, GRIS); // manivelles à plat
    c.box(0.1, 0.022, 0.1, s * 0.155, 0.35, 0.04 + s * 0.17, NOIR);
  }
  c.add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 16).rotateZ(Math.PI / 2).translate(0.06, 0.36, 0.04), NOIR);
  c.box(0.012, 0.012, 0.5, 0.06, 0.43, 0.32, NOIR); c.box(0.012, 0.012, 0.5, 0.06, 0.29, 0.32, NOIR);
  c.add(new THREE.TorusGeometry(R + 0.03, 0.022, 4, 8, 1.1).rotateY(Math.PI / 2).rotateX(-0.75).translate(0, R, ZR), NOIR);
  return c.fin();
}
function avant() { // fourche, guidon, plaque (repère du vélo ; la roue à part)
  const c = pieces(), t = (a, b, r, h, n = 8) => c.tube(a, b, r, h, n);
  for (const s of [-1, 1]) {
    t([s * 0.085, R, ZF], [s * 0.085, 0.66, ZF + 0.1], 0.03, BLANC);
    t([s * 0.085, 0.64, ZF + 0.095], [s * 0.085, 1.0, ZF + 0.2], 0.02, OR);
    t([0, 1.07, -0.44], [s * 0.12, 1.09, -0.43], 0.016, NOIR);
    t([s * 0.12, 1.09, -0.43], [s * 0.4, 1.1, -0.37], 0.013, NOIR);
    t([s * 0.27, 1.099, -0.395], [s * 0.405, 1.1, -0.368], 0.02, 0x303339);
    t([s * 0.25, 1.095, -0.41], [s * 0.33, 1.07, -0.47], 0.008, GRIS, 5); // levier
  }
  c.box(0.21, 0.035, 0.07, 0, 0.99, -0.42, NOIR); c.box(0.21, 0.035, 0.07, 0, 0.82, -0.47, NOIR);
  c.box(0.05, 0.06, 0.09, 0, 1.055, -0.43, NOIR);
  c.box(0.2, 0.17, 0.012, 0, 1.0, -0.53, 0xf2f5f7, 0.25);   // plaque de course
  c.box(0.2, 0.03, 0.014, 0, 1.075, -0.512, 0xc3ff27, 0.25);
  c.add(new THREE.TorusGeometry(R + 0.03, 0.022, 4, 8, 1.2).rotateY(Math.PI / 2).rotateX(-1.4).translate(0, R, ZF), NOIR);
  return c.fin().translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]);
}

let G = null;
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const TEINTES = [0xc8281e, 0x1d64b4, 0x2f8a4a, 0xe0a21a, 0x7b3fa0];
const geos = () => (G ??= { roue: roue(), avant: avant(), cadre: new Map() });
const cadreDe = (t) => { const g = geos(), k = ((t % TEINTES.length) + TEINTES.length) % TEINTES.length; if (!g.cadre.has(k)) g.cadre.set(k, cadre(TEINTES[k])); return g.cadre.get(k); };

// vélo en pièces : `userData.tourner(angle)` (rad de rotation des roues), `braquer(−1..1)`
export function makeVttModel(teinte = 0) {
  const { roue: gr, avant: ga } = geos(), g = new THREE.Group();
  g.name = 'vtt';
  const ar = new THREE.Mesh(gr, mat), av = new THREE.Mesh(gr, mat), dir = new THREE.Group();
  ar.position.set(0, R, ZR);
  dir.position.set(...PIVOT);
  av.position.set(0, R - PIVOT[1], ZF - PIVOT[2]);
  dir.add(new THREE.Mesh(ga, mat), av);
  g.add(new THREE.Mesh(cadreDe(teinte), mat), ar, dir);
  g.userData.tourner = (a) => { ar.rotation.x = av.rotation.x = -a; };
  g.userData.braquer = (k) => { dir.rotation.y = -k * 0.5; };
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return g;
}
// poignée (côté −1 gauche / 1 droite) dans le repère du vélo, guidon braqué
export function poignee(cote, k) {
  const a = -k * 0.5, c = Math.cos(a), s = Math.sin(a), x = cote * GUIDON_VTT[0], z = GUIDON_VTT[2] - PIVOT[2];
  return [x * c + z * s, GUIDON_VTT[1], PIVOT[2] - x * s + z * c];
}
// prises du pilote (repère du PERSONNAGE, debout sur les pédales) : poignet, sens
// des doigts, sens auriculaire → index — selfBody.js et equipement.js
export const PILOTE_Z = 0.16;
export function mainsPilote(k = 0) {
  const a = -k * 0.5, c = Math.cos(a), s = Math.sin(a);
  const p = (q) => { const g = poignee(q, k); return [g[0], g[1] - PEDALES + 0.05, g[2] - PILOTE_Z + 0.08, -s * 0.85, -0.5, -c * 0.85, -q * c, 0, q * s]; };
  return { l: p(-1), r: p(1) };
}
