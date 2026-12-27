// SIÈGE ÉJECTABLE DU RAFALE (27/12/2026, Polo : « un vrai siège éjectable avec verrière qui s'ouvre, poignée entre les
// jambes et fusée sous le siège ») : les pièces. Le siège lui-même est celui de l'habitacle (modèle de Polo) ; le reste
// est bâti ici : poignée noire et jaune, rails, fusée, verrière, petit parachute de freinage, fumée. Repère : l'ŒIL du
// pilote (0, 0, 0), nez en −z, en mètres. La mise en scène est dans ejection.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const marquer = (g) => { g.traverse((o) => { o.frustumCulled = false; Object.assign(o.userData, { noCull: true, noTile: true, noSeason: true }); }); return g; };
const teindre = (g, c) => { const n = g.attributes.position.count, C = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
const mat = (o = {}) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o }); m.defines = { NO_SNOW: '' }; return m; };

export const POIGNEE = [0, -0.50, -0.31];
/** la boucle à rayures noires et jaunes, entre les jambes ; centre au milieu de la boucle */
export function creerPoignee() {
  const c = new THREE.CatmullRomCurve3([[-0.028, -0.10, 0], [-0.045, -0.02, 0], [-0.05, 0.045, 0], [-0.022, 0.078, 0], [0.022, 0.078, 0], [0.05, 0.045, 0], [0.045, -0.02, 0], [0.028, -0.10, 0]].map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(c, 48, 0.0115, 8), P = g.attributes.position, C = new Float32Array(P.count * 3), J = new THREE.Color(0xf2b800), N = new THREE.Color(0x14130f);
  for (let i = 0; i < P.count; i++) (Math.floor(Math.floor(i / 9) / 5) % 2 ? N : J).toArray(C, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(g, mat({ emissive: 0x2a2208 })); const G = new THREE.Group(); G.add(m); G.position.set(...POIGNEE); G.rotation.x = -0.45; G.name = 'poignee-siege'; return marquer(G);
}

let geoFeu = null;
function feuFusee() { // deux jets sous le siège
  if (!geoFeu) { const L = []; for (const x of [-0.13, 0.13]) L.push(new THREE.ConeGeometry(0.16, 1, 14, 6, true).translate(0, -0.5, 0).rotateX(Math.PI).translate(0, -1, 0).translate(x, 0, 0)); geoFeu = mergeGeometries(L); }
  const U = { uK: { value: 0 }, uT: { value: 0 } };
  const m = new THREE.Mesh(geoFeu, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: 'uniform float uK, uT; varying float vS; varying vec3 vN, vV; void main() { vS = -position.y; vec3 p = position; float r = 0.55 + 1.5 * vS; p.x = sign(p.x) * 0.13 + (p.x - sign(p.x) * 0.13) * r; p.z *= r; p.y *= (3.4 + 0.5 * sin(uT * 71.0) + 0.4 * sin(uT * 113.0)) * uK; vec4 v = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * vec3(normal.x, 0.1, normal.z); vV = -v.xyz; gl_Position = projectionMatrix * v; }',
    fragmentShader: 'uniform float uK; varying float vS; varying vec3 vN, vV; void main() { float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.3), a = f * pow(max(0.0, 1.0 - vS), 1.4) * uK; vec3 c = mix(vec3(2.2, 1.7, 1.0), vec3(1.7, 0.42, 0.06), smoothstep(0.04, 0.55, vS)); gl_FragColor = vec4(c * a * 0.8, 1.0); }' }));
  m.renderOrder = 6; m.visible = false; m.userData.noShadow = true;
  return { mesh: m, maj(k, t) { U.uK.value = k; U.uT.value = t % 100; m.visible = k > 0.02; } };
}

/** le siège qui part : `modele` = la pièce « siege » de l'habitacle (peut manquer) */
export function creerSiege(modele) {
  const G = new THREE.Group(), L = []; G.name = 'siege-ejectable';
  const boite = (w, h, d, x, y, z, c, rx = 0) => L.push(teindre(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c));
  // dos : poutre du siège, deux rails, canon d'éjection au milieu
  boite(0.40, 0.98, 0.05, 0, -0.33, 0.52, 0x33383c, 0.30); for (const x of [-0.17, 0.17]) boite(0.05, 1.16, 0.07, x, -0.30, 0.57, 0x5a6167, 0.30);
  L.push(teindre(new THREE.CylinderGeometry(0.055, 0.055, 1.1, 12).rotateX(0.30).translate(0, -0.34, 0.60), 0x868c90));
  boite(0.44, 0.24, 0.16, 0, 0.10, 0.62, 0x2b2f33); // boîte à parachute, derrière la tête
  // baquet, paquetage de survie, fusée et ses deux tuyères
  boite(0.44, 0.17, 0.46, 0, -0.80, 0.08, 0x3b4145); boite(0.40, 0.05, 0.42, 0, -0.69, 0.06, 0x50583f); boite(0.50, 0.11, 0.24, 0, -0.93, 0.12, 0x8d2f22);
  for (const x of [-0.13, 0.13]) L.push(teindre(new THREE.CylinderGeometry(0.055, 0.085, 0.12, 14, 1, true).translate(x, -1.03, 0.12), 0x1b1c1e));
  for (const x of [-0.235, 0.235]) boite(0.03, 0.12, 0.40, x, -0.70, 0.06, 0xe0a800); // commandes jaunes des flancs
  G.add(new THREE.Mesh(mergeGeometries(L), mat({ side: THREE.DoubleSide })));
  if (modele) { const s = new THREE.Mesh(modele.geometry, new THREE.MeshLambertMaterial({ map: modele.material.map, side: THREE.DoubleSide, emissive: 0x0c0d0e })); s.position.copy(modele.position); s.scale.copy(modele.scale); s.quaternion.copy(modele.quaternion); G.add(s); }
  const poignee = creerPoignee(), feu = feuFusee(); poignee.position.y += 0.06; feu.mesh.position.set(0, -1.06, 0.12); G.add(poignee, feu.mesh); marquer(G);
  return { groupe: G, feu };
}

/** verrière : bulle vitrée, cadre, et le zigzag du cordeau qui la fait sauter ; charnière à l'arrière */
export const CHARNIERE = [0, -0.12, 1.86];
export function creerVerriere() {
  const G = new THREE.Group(), A = [0.60, 0.50, 2.0], zAv = -0.62, H = new THREE.Vector3(...CHARNIERE); G.name = 'verriere-ejectee';
  const pt = (u, v) => { const z = zAv + (1.86 - zAv) * u, k = Math.sqrt(Math.max(0, 1 - ((z + 0.05) / A[2]) ** 2)), a = Math.PI * v; return new THREE.Vector3(Math.cos(a) * A[0] * k, Math.sin(a) * A[1] * k - 0.12, z).sub(H); };
  const nu = 18, nv = 20, pos = [], idx = []; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...pt(i / nu, j / nv)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const vitre = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: 0x3a4a50, specular: 0xdfeaf2, shininess: 90, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })); vitre.material.defines = { NO_SNOW: '' }; vitre.renderOrder = 5;
  const tube = (P, r, c) => teindre(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * 2, r, 6), c), S = (n, f) => [...Array(n + 1).keys()].map((i) => f(i / n)), L = [];
  L.push(tube(S(16, (v) => pt(0, v)), 0.032, 0x3c4247), tube(S(14, (u) => pt(u, 0)), 0.026, 0x3c4247), tube(S(14, (u) => pt(u, 1)), 0.026, 0x3c4247), tube(S(12, (v) => pt(0.62, v)), 0.018, 0x3c4247));
  L.push(tube(S(40, (u) => pt(0.06 + u * 0.5, 0.5 + 0.10 * Math.sin(u * 40))), 0.006, 0xe8e8e0));
  G.add(vitre, new THREE.Mesh(mergeGeometries(L), mat())); return marquer(G);
}

/** petit parachute de freinage, accroché derrière la tête du siège */
export function creerFrein() {
  const G = new THREE.Group(), g = new THREE.ConeGeometry(0.75, 0.55, 14, 1, true).translate(0, 0.27, 0), P = g.attributes.position, C = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) (Math.floor(i / 2) % 2 ? new THREE.Color(0xe9e6dc) : new THREE.Color(0xd9682a)).toArray(C, i * 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const c = new THREE.Mesh(g, mat({ side: THREE.DoubleSide })); c.position.y = 3.2; const pts = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; pts.push(new THREE.Vector3(Math.cos(a) * 0.74, 3.2, Math.sin(a) * 0.74), new THREE.Vector3(0, 0, 0)); }
  G.add(c, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x2b2e33 }))); G.visible = false; return marquer(G);
}

/** panache : bouffées recyclées, en un seul nuage de points */
export function creerPanache(n = 150) {
  const P = new Float32Array(n * 3).fill(-1e5), D = new Float32Array(n * 4), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('d', new THREE.BufferAttribute(D, 4)); // naissance, durée, taille, chaleur
  const U = { uT: { value: 0 }, uH: { value: 700 }, uC: { value: new THREE.Color(0.86, 0.86, 0.84) } }, V = new Float32Array(n * 3); let k = 0;
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 d; uniform float uT, uH; varying float vA, vF; void main() { float a = (uT - d.x) / d.y; vA = a; vF = d.w * exp(-a * 9.0); vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = a < 0.0 || a > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v; gl_PointSize = uH * d.z * (0.35 + 1.9 * sqrt(a)) / max(0.5, -v.z); }',
    fragmentShader: 'uniform vec3 uC; varying float vA, vF; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = (1.0 - r) * (1.0 - r) * (1.0 - vA) * 0.62; gl_FragColor = vec4(mix(uC * (0.72 - 0.25 * q.y), vec3(1.6, 0.75, 0.25), min(1.0, vF)), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  m.frustumCulled = false; m.renderOrder = 5; m.visible = false; Object.assign(m.userData, { noCull: true, noShadow: true, noTile: true }); let fin = 0;
  return { mesh: m, souffler(p, v, t, taille = 1, duree = 1.6, chaud = 0) { P.set([p.x, p.y, p.z], k * 3); V.set([v.x, v.y, v.z], k * 3); D.set([t, duree, taille, chaud], k * 4); k = (k + 1) % n; fin = Math.max(fin, t + duree); },
    maj(dt, t, hauteur, jour = 1) { m.visible = t < fin; if (!m.visible) return; U.uT.value = t; U.uH.value = hauteur; U.uC.value.setScalar(0.18 + 0.7 * jour); const q = Math.exp(-2.6 * dt); for (let i = 0; i < n * 3; i++) { P[i] += V[i] * dt; V[i] *= q; } g.attributes.position.needsUpdate = g.attributes.d.needsUpdate = true; } };
}
