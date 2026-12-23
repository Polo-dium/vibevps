import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pieces } from './velov.js';

// MOTO (23/12/2026) : un roadster au dessin INVENTÉ (aucune marque), en
// géométrie fusionnée et couleurs de sommets. Avant en −z, origine au sol entre
// les roues. Module à part : world/equipement.js s'en sert pour les autres.
export const TEINTES = [0xc3202b, 0x1e5fb8, 0x2f8f5b, 0xe0a21b];
export const NOMS = ['la rouge', 'la bleue', 'la verte', 'la jaune'];
export const R = 0.32, ZF = -0.74, ZB = 0.7;
const NOIR = 0x141518, SOMBRE = 0x26282d, ACIER = 0x8f969e, CLAIR = 0xc9ced4, OR = 0xb08a3c;
// axe de direction : tête de fourche → moyeu avant
const TETE = new THREE.Vector3(0, 0.92, -0.45), CHASSE = Math.atan2(-(ZF - TETE.z), TETE.y - R);
export const POIGNEE = [0.34, 1.03, -0.3]; // milieu de la poignée droite, guidon droit
// place du pilote : base de l'avatar assis, hauteur des yeux au-dessus d'elle
export const SELLE = { y: 0.3, z: 0.2, oeil: 1.3 };

const rb = (w, h, l, r) => new RoundedBoxGeometry(w, h, l, 2, Math.min(r, w / 2.05, h / 2.05, l / 2.05));
function roue(large) {
  const p = pieces(), r = R - large;
  p.add(new THREE.TorusGeometry(r, large, 9, 30).rotateY(Math.PI / 2), NOIR);
  p.add(new THREE.CylinderGeometry(r - large * 0.7, r - large * 0.7, large * 1.1, 28, 1, true).rotateZ(Math.PI / 2), SOMBRE);
  p.add(new THREE.TorusGeometry(r - large * 0.62, 0.012, 5, 28).rotateY(Math.PI / 2), CLAIR);
  p.tube([-0.07, 0, 0], [0.07, 0, 0], 0.035, ACIER, 10);
  for (let i = 0; i < 10; i++) { // cinq doubles branches
    const a = (Math.floor(i / 2) / 5) * Math.PI * 2 + (i % 2 ? 0.16 : -0.16), l = r - large * 0.7, b = a + (i % 2 ? -0.05 : 0.05);
    p.tube([0, Math.cos(b) * 0.03, Math.sin(b) * 0.03], [0, Math.cos(a) * l, Math.sin(a) * l], 0.011, SOMBRE, 5);
  }
  for (const s of [-1, 1]) p.add(new THREE.CylinderGeometry(0.135, 0.135, 0.006, 24).rotateZ(Math.PI / 2).translate(s * 0.062, 0, 0), ACIER); // disques
  return p.fin();
}
// fourche, phare, compteur, guidon (repère monde, guidon droit)
function avant(teinte) {
  const p = pieces(), H = TETE;
  for (const s of [-1, 1]) {
    p.tube([s * 0.1, R, ZF], [s * 0.1, 0.62, ZF + 0.128], 0.031, OR, 10);
    p.tube([s * 0.1, 0.6, ZF + 0.12], [s * 0.1, 0.99, -0.42], 0.024, CLAIR, 10);
    p.add(rb(0.03, 0.09, 0.06, 0.01).translate(s * 0.088, R + 0.1, ZF + 0.1), SOMBRE); // étriers
    p.tube([0, 1.0, -0.42], [s * 0.18, 1.05, -0.39], 0.014, SOMBRE, 8);
    p.tube([s * 0.18, 1.05, -0.39], [s * 0.4, 1.02, -0.27], 0.014, SOMBRE, 8);
    p.tube([s * 0.275, 1.04, -0.34], [s * 0.405, 1.02, -0.267], 0.019, NOIR, 10);       // poignées
    p.tube([s * 0.22, 1.045, -0.4], [s * 0.39, 1.03, -0.335], 0.006, ACIER, 5);       // leviers
    p.tube([s * 0.24, 1.05, -0.36], [s * 0.33, 1.19, -0.39], 0.007, NOIR, 5);         // rétroviseurs
    p.add(rb(0.12, 0.07, 0.03, 0.03).translate(s * 0.36, 1.22, -0.39), NOIR);
    p.add(new THREE.PlaneGeometry(0.1, 0.052).translate(s * 0.36, 1.22, -0.373), 0xa9c0d4);
    p.add(rb(0.05, 0.03, 0.05, 0.012).translate(s * 0.17, 0.86, -0.53), 0xff8a1c);    // clignotants
  }
  for (const y of [0.98, 0.83]) p.add(rb(0.26, 0.035, 0.09, 0.015).translate(0, y, y > 0.9 ? -0.425 : -0.49), SOMBRE);
  // phare rond cerclé
  p.add(new THREE.SphereGeometry(0.095, 18, 12).scale(1, 1, 0.8).translate(0, 0.89, -0.58), teinte);
  p.add(new THREE.TorusGeometry(0.083, 0.011, 7, 24).translate(0, 0.89, -0.635), CLAIR);
  p.add(new THREE.SphereGeometry(0.08, 18, 8).scale(1, 1, 0.35).translate(0, 0.89, -0.635), 0xf3f1e2);
  p.add(rb(0.17, 0.1, 0.03, 0.02).rotateX(-0.7).translate(0, 1.05, -0.48), NOIR);       // compteur
  p.add(new THREE.PlaneGeometry(0.13, 0.07).rotateX(-0.7).translate(0, 1.0615, -0.466), 0x35506a);
  // garde-boue
  p.add(new THREE.TorusGeometry(R - 0.018, 0.064, 6, 14, 1.75).rotateY(Math.PI / 2).rotateX(-0.75 + 1.05).translate(0, R, ZF), teinte);
  return p.fin();
}
function corps(teinte) {
  const p = pieces(), box = (w, h, l, r, x, y, z, hex, rx = 0) => p.add(rb(w, h, l, r).rotateX(rx).translate(x, y, z), hex);
  // réservoir galbé, creusé pour les genoux
  const g = new THREE.SphereGeometry(1, 26, 18), a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    const ar = Math.max(0, z), fl = Math.exp(-((z - 0.75) ** 2) / 0.12);
    x *= 0.165 * (1 - 0.32 * ar - 0.12 * fl) * (y < 0 ? 1 - 0.25 * y * y : 1); y = y > 0 ? y ** 0.85 * 0.135 : y * 0.1; z *= 0.31;
    a.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  p.add(g.rotateX(0.13).translate(0, 0.87, -0.17), teinte);
  p.add(new THREE.CylinderGeometry(0.032, 0.036, 0.016, 16).rotateX(0.06).translate(0, 1.007, -0.2), CLAIR); // bouchon
  // selle biplace et coque arrière relevée
  box(0.25, 0.09, 0.36, 0.04, 0, 0.83, 0.24, NOIR, 0.04);
  box(0.21, 0.08, 0.28, 0.035, 0, 0.885, 0.52, NOIR, -0.14);
  box(0.19, 0.1, 0.5, 0.045, 0, 0.815, 0.55, teinte, -0.2);
  box(0.13, 0.05, 0.08, 0.02, 0, 0.875, 0.79, 0xb01218);
  // cadre treillis
  for (const s of [-1, 1]) {
    p.tube([s * 0.04, 0.88, -0.42], [s * 0.13, 0.74, 0.12], 0.018, teinte, 8);
    p.tube([s * 0.04, 0.78, -0.45], [s * 0.14, 0.56, -0.12], 0.016, teinte, 8);
    p.tube([s * 0.14, 0.56, -0.12], [s * 0.13, 0.74, 0.12], 0.014, teinte, 8);
    p.tube([s * 0.13, 0.74, 0.12], [s * 0.13, 0.46, 0.2], 0.02, teinte, 8);
    p.tube([s * 0.12, 0.72, 0.14], [s * 0.07, 0.83, 0.66], 0.013, NOIR, 8);
    p.tube([s * 0.11, 0.46, 0.2], [s * 0.115, R, ZB], 0.027, SOMBRE, 8);                 // bras oscillant
    box(0.03, 0.06, 0.09, 0.012, s * 0.115, R, ZB, ACIER);
    p.tube([s * 0.13, 0.43, 0.2], [s * 0.25, 0.42, 0.22], 0.012, ACIER, 8);               // repose-pieds
    box(0.05, 0.028, 0.03, 0.01, s * 0.1, 0.83, 0.77, 0xff8a1c);
  }
  p.tube([0, 0.72, 0.22], [0, 0.45, 0.4], 0.035, 0xd8b52a, 10);                           // amortisseur
  box(0.2, 0.2, 0.3, 0.05, 0, 0.7, 0.2, SOMBRE, -0.1); // boîte à air
  box(0.25, 0.14, 0.05, 0.02, 0, 0.7, 0.06, teinte, 0.5);
  // moteur bicylindre à ailettes
  box(0.27, 0.22, 0.4, 0.05, 0, 0.42, -0.02, SOMBRE);
  for (const s of [-1, 1]) p.add(new THREE.CylinderGeometry(0.095, 0.1, 0.045, 22).rotateZ(Math.PI / 2).translate(s * 0.145, 0.42, 0.03), ACIER);
  for (let i = 0; i < 6; i++) box(0.27 - (i % 2) * 0.02, 0.018, 0.2, 0.005, 0, 0.545 + i * 0.027, -0.15 - i * 0.008, i % 2 ? SOMBRE : ACIER, 0.25);
  box(0.25, 0.06, 0.19, 0.02, 0, 0.72, -0.2, SOMBRE, 0.25);
  box(0.26, 0.2, 0.035, 0.01, 0, 0.6, -0.4, NOIR, 0.12);                                  // radiateur
  // échappement : deux collecteurs, un silencieux à droite
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([[s * 0.06, 0.62, -0.28], [s * 0.075, 0.52, -0.38], [s * 0.07, 0.33, -0.33], [0.06 + s * 0.035, 0.27, 0.0], [0.14, 0.29, 0.22]].map((v) => new THREE.Vector3(...v)));
    p.add(new THREE.TubeGeometry(c, 16, 0.021, 8), 0x9c8468);
  }
  p.tube([0.14, 0.29, 0.2], [0.17, 0.37, 0.4], 0.026, ACIER, 10);
  p.tube([0.17, 0.37, 0.38], [0.18, 0.5, 0.74], 0.05, SOMBRE, 16);
  p.tube([0.18, 0.496, 0.73], [0.18, 0.503, 0.755], 0.034, CLAIR, 14);
  // chaîne, garde-boue arrière, plaque
  box(0.02, 0.05, 0.5, 0.008, -0.13, 0.39, 0.45, NOIR, 0.27);
  p.tube([0, 0.72, 0.66], [0, 0.62, 0.95], 0.014, NOIR, 6);
  box(0.19, 0.14, 0.012, 0.004, 0, 0.6, 0.965, 0xe9e9e4, 0.2);
  return p.fin();
}
const cache = new Map();
function pour(t) {
  if (!cache.has(t)) {
    const c = TEINTES[t % TEINTES.length];
    const vers = new THREE.Matrix4().makeRotationX(CHASSE).setPosition(TETE).invert();
    cache.set(t, { corps: corps(c), avant: avant(c).applyMatrix4(vers), rav: roue(0.055), rar: roue(0.075) });
  }
  return cache.get(t);
}
let mat = null;
const materiau = () => (mat ??= new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 55, specular: 0x4a4a4a }));

// GARÉE : d'un bloc, sur la béquille (penchée à gauche) ; `loin` = version allégée
const garees = new Map();
export function geoGaree(t, loin = false) {
  const k = `${t}${loin}`;
  if (garees.has(k)) return garees.get(k);
  const c = new THREE.Color(TEINTES[t]).getHex(), p = pieces();
  if (loin) {
    for (const z of [ZF, ZB]) p.add(new THREE.TorusGeometry(R - 0.06, 0.06, 4, 12).rotateY(Math.PI / 2).translate(0, R, z), NOIR);
    p.box(0.28, 0.2, 0.52, 0, 0.88, -0.17, c, 0.13); p.box(0.23, 0.1, 0.62, 0, 0.85, 0.42, NOIR, -0.08);
    p.box(0.27, 0.36, 0.44, 0, 0.48, -0.08, SOMBRE); p.tube([0, R, ZF], [0, 1.0, -0.42], 0.07, ACIER, 4);
    p.box(0.78, 0.03, 0.05, 0, 1.03, -0.34, NOIR); p.box(0.17, 0.17, 0.12, 0, 0.89, -0.58, c);
    p.tube([0, 0.46, 0.2], [0, R, ZB], 0.06, SOMBRE, 4); p.tube([0.17, 0.37, 0.38], [0.18, 0.5, 0.74], 0.05, SOMBRE, 5);
  } else {
    const g = makeMotoModel(t); g.userData.braquer(-0.55); g.updateMatrixWorld(true);
    g.traverse((o) => { if (o.isMesh && !o.userData.feu) { const q = o.geometry.clone().applyMatrix4(o.matrixWorld); p.P.push(q); } });
  }
  const g = p.fin().applyMatrix4(new THREE.Matrix4().makeRotationZ(0.17));
  if (!loin) { // béquille
    const b = pieces(); b.tube([-0.12, 0.42, 0.12], [-0.24, 0.0, 0.05], 0.012, SOMBRE, 6);
    p.P.length = 0; p.P.push(g, b.fin());
    garees.set(k, p.fin());
  } else garees.set(k, g);
  return garees.get(k);
}
export { materiau };

/** en pièces : `userData.braquer(k)` (k > 0 = à droite), `.rouler(rad)`, `.feux(nuit, frein)` */
export function makeMotoModel(t = 0) {
  const G = pour(t), m = materiau(), g = new THREE.Group();
  const col = new THREE.Group(), dir = new THREE.Group();
  col.position.copy(TETE); col.rotation.x = CHASSE; col.add(dir);
  dir.add(new THREE.Mesh(G.avant, m));
  const rav = new THREE.Mesh(G.rav, m), rar = new THREE.Mesh(G.rar, m);
  rav.position.set(0, -Math.hypot(ZF - TETE.z, TETE.y - R), 0); dir.add(rav);
  rar.position.set(0, R, ZB);
  // feux : disques lumineux posés devant les optiques
  const phare = new THREE.Mesh(new THREE.CircleGeometry(0.07, 18), new THREE.MeshBasicMaterial({ color: 0xfff3d2, transparent: true, opacity: 0 }));
  phare.rotation.y = Math.PI;
  phare.position.set(0, 0.89, -0.668).sub(TETE).applyAxisAngle(new THREE.Vector3(1, 0, 0), -CHASSE); phare.rotation.x = -CHASSE;
  const stop = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.036), new THREE.MeshBasicMaterial({ color: 0xff2a22 }));
  stop.position.set(0, 0.875, 0.8315);
  phare.userData.feu = stop.userData.feu = true;
  dir.add(phare);
  g.add(new THREE.Mesh(G.corps, m), col, rar, stop);
  g.traverse((o) => { if (o.isMesh && !o.userData.feu) o.castShadow = true; o.frustumCulled = false; });
  g.rotation.order = 'YXZ';
  g.name = 'moto';
  const base = new THREE.Color(0x5c0b0b), vif = new THREE.Color(0xff4436);
  g.userData.braquer = (k) => { dir.rotation.y = -k * 0.5; };
  g.userData.rouler = (a) => { rav.rotation.x = rar.rotation.x = -a; };
  g.userData.feux = (nuit, frein) => { phare.material.opacity = 0.35 + 0.65 * nuit; stop.material.color.copy(base).lerp(vif, frein ? 1 : 0.25 * nuit); };
  g.userData.feux(0, false);
  return g;
}
/** cible de la main (poignet) et sens des doigts, repère du pilote assis (côté c = ±1, braquage k) */
export function mainsAuGuidon(k) {
  const a = -k * 0.5, s = Math.sin(a), co = Math.cos(a);
  return [-1, 1].map((c) => {
    const x = c * POIGNEE[0], z = POIGNEE[2] - TETE.z; // (tourne autour de la colonne, à peu près verticale)
    const gx = x * co + z * s, gz = -x * s + z * co + TETE.z;
    return { p: [gx, POIGNEE[1], gz], main: [gx, POIGNEE[1] - SELLE.y + 0.045, gz - SELLE.z + 0.085, -s * 0.85, -0.5, -co * 0.85, -c * co, 0, c * s], axe: [co, 0, -s] };
  });
}
