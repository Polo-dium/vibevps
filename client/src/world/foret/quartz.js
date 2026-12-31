// LES CRISTAUX DU VAL (31/12/2026) : un vrai quartz — prisme à six pans, pointe taillée de travers, socle sombre et
// cœur laiteux — au lieu d'un losange d'une seule couleur. Facettes, veines et éclat de bord sont dans le shader ; un
// matériau non éclairé, la teinte vient de l'instance (ou de `color`). Même gabarit que l'ancien losange (−1 à 1).
import * as THREE from 'three';

export function geoQuartz(grappe = false) {
  const P = [], F = [];
  const prisme = (o, r, h, inc, cap, g0) => { // un cristal : trois anneaux de six, une pointe décentrée
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(cap) * inc, 0, -Math.cos(cap) * inc)), pt = (y, k, i) => { const a = (i + (g0 % 2) * 0.5) * Math.PI / 3; return new THREE.Vector3(Math.cos(a) * r * k, y * h, Math.sin(a) * r * k * (1 - 0.12 * (g0 % 3))).applyQuaternion(q).add(o); };
    const A = [[-1, 0.66], [-0.45, 1], [0.42, 0.9]], S = new THREE.Vector3(r * 0.22, h, -r * 0.14).applyQuaternion(q).add(o); let n = g0;
    const tri = (a, b, c) => { const f = ((n * 37) % 11) / 10; for (const v of [a, b, c]) { P.push(v.x, v.y, v.z); F.push(f); } };
    for (let i = 0; i < 6; i++) { n++; for (let k = 0; k < 2; k++) { const [y, e] = A[k], [y2, e2] = A[k + 1], a = pt(y, e, i), b = pt(y, e, i + 1), c = pt(y2, e2, i + 1), d = pt(y2, e2, i); tri(a, d, c); tri(a, c, b); n += 3; } tri(pt(A[2][0], A[2][1], i), S, pt(A[2][0], A[2][1], i + 1)); }
  };
  const O = (x, y, z) => new THREE.Vector3(x, y, z);
  if (!grappe) prisme(O(0, 0, 0), 1, 1, 0, 0, 1); else { prisme(O(0, 0, 0), 0.4, 1.05, 0.04, 0, 1); for (let i = 0; i < 5; i++) { const a = i * 1.35 + 0.4, k = 0.62 - 0.07 * i; prisme(O(Math.cos(a) * 0.4, -0.55 + k * 0.3, Math.sin(a) * 0.4), 0.22 - 0.015 * i, k, 0.55, a, i + 2); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('aFace', new THREE.Float32BufferAttribute(F, 1)); G.computeVertexNormals(); return G;
}
export function tailler(mat) { // sur un MeshBasicMaterial
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFace; varying float vFq; varying vec3 vPq, vVq;').replace('#include <project_vertex>', '#include <project_vertex>\nvFq = aFace; vPq = position; vVq = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFq; varying vec3 vPq, vVq;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 nq = normalize(cross(dFdx(vVq), dFdy(vVq))); float f = abs(dot(nq, normalize(vVq))), h = smoothstep(-1., .95, vPq.y), v = sin(vPq.x * 9. + vPq.y * 5. + 3. * sin(vPq.z * 7. + vPq.y * 3.)); vec3 q = diffuseColor.rgb;
        diffuseColor.rgb = q * (.2 + .34 * vFq + .62 * h) * (1. + .16 * v) + q * q * .5 * h + (q * .6 + .16) * pow(1. - f, 2.) * .8 + vec3(.55) * smoothstep(.93, 1., f) * vFq * h; }`);
  };
  mat.customProgramCacheKey = () => 'quartz'; return mat;
}
