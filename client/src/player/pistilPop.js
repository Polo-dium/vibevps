import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// LE PISTIL-POP À LYON (31/12/2026, Polo : « il faudra qu'on puisse le garder pour l'extérieur, en pistolet de blague ») :
// la fleur cueillie sur la plante aux crocs (world/foret/jeu.js), tenue comme le pistolet (mêmes prises). Il ne blesse
// personne : world/pistil.js fait éclore une fleur là où la graine tombe. Repère des armes : bouche en −z, haut en y.
const boule = new THREE.SphereGeometry(1, 20, 14);
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function morceau(couleur, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  const g = boule.clone().applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)));
  const c = new THREE.Color(couleur), a = new Float32Array(g.attributes.position.count * 3), pos = g.attributes.position, n = g.attributes.normal; g.deleteAttribute('uv');
  for (let i = 0; i < pos.count; i++) { const k = 0.86 + 0.2 * Math.max(0, n.getY(i)) - 0.16 * Math.max(0, -n.getY(i)); a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
/** fleur ouverte, face à +y, pied en 0 (posée sur les murs, le sol, les têtes) */
export function fleurOuverte() {
  const L = [morceau(0x4f9a4a, 0, 0.028, 0, 0.03, 0.04, 0.03)];
  for (const [n, r, y, inc, l] of [[8, 0.07, 0.062, 0.5, 0.066], [6, 0.04, 0.088, 0.95, 0.05]]) for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + (n === 6 ? 0.3 : 0);
    L.push(morceau(0xffffff, Math.sin(a) * r, y, Math.cos(a) * r, 0.036, 0.0085, l, -inc, a, 0));
  }
  L.push(morceau(0xffc22e, 0, 0.078, 0, 0.034, 0.024, 0.034)); return mergeGeometries(L);
}
let geo = null, mat = null;
export function buildPistilModel() {
  if (!geo) {
    const L = [], z0 = -0.217, Z = (z) => z0 - z; // z = distance devant le poing
    // manche : bois tors à deux nœuds, dans l'axe de la prise du pistolet
    for (let i = 0; i <= 12; i++) { const t = i / 12, noeud = Math.exp(-(((t - 0.3) / 0.09) ** 2)) + Math.exp(-(((t - 0.72) / 0.08) ** 2)); L.push(morceau(i % 3 ? 0x54341f : 0x472b1a, 0.0012 * Math.sin(i * 1.3), -0.102 + 0.098 * t, Z(-0.019 + 0.023 * t), 0.0128 + 0.0022 * noeud, 0.0125, 0.0148 + 0.0024 * noeud, 0.2)); }
    // bulbe vert côtelé, deux feuilles, vessie de pollen sur le dessus
    L.push(morceau(0x3fa661, 0, 0.022, Z(0.058), 0.027, 0.0255, 0.082)); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; L.push(morceau(k % 2 ? 0x57c67c : 0x2f8a4e, Math.cos(a) * 0.0205, 0.022 + Math.sin(a) * 0.0195, Z(0.058), 0.0075, 0.0075, 0.074)); }
    L.push(morceau(0xd8ff4a, 0, 0.05, Z(0.03), 0.0195, 0.0185, 0.0235)); L.push(morceau(0x82cd56, 0.03, 0.008, Z(0.012), 0.022, 0.0035, 0.013, 0.2, 0.5, -0.5)); L.push(morceau(0x82cd56, -0.03, 0.008, Z(0.012), 0.022, 0.0035, 0.013, 0.2, -0.5, 0.5));
    // corolle autour de la bouche, gorge pourpre, pistil
    for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; L.push(morceau(k % 2 ? 0xff7454 : 0xffbb39, Math.sin(a) * 0.033, 0.022 + Math.cos(a) * 0.033, Z(0.142), 0.0135, 0.0255, 0.0065, Math.cos(a) * 0.5, -Math.sin(a) * 0.5, -a)); }
    L.push(morceau(0x7a2458, 0, 0.022, Z(0.142), 0.0205, 0.0205, 0.016)); L.push(morceau(0x2c0c22, 0, 0.022, Z(0.152), 0.0125, 0.0125, 0.0095)); L.push(morceau(0xfff27a, 0, 0.022, Z(0.163), 0.004, 0.004, 0.009));
    geo = mergeGeometries(L); mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  }
  const G = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.castShadow = false; G.add(m); return G;
}
