// LES ARAIGNÉES DU VAL (31/12/2026, Polo : « on verra si on peut pas les améliorer un peu ») : un corps modelé d'un
// seul tenant — carapace, gros ventre à veines qui luisent et cristaux plantés dans le dos, crochets, huit yeux, pattes
// annelées et poilues. TOUTES en un seul InstancedMesh : les pattes marchent dans le vertex shader (avant : une dizaine
// de maillages par bête). L'avant regarde +z.
import * as THREE from 'three';

const { sin, cos, PI, abs, max, min } = Math, V = THREE.Vector3;
export function modeleAraignee(fin) {
  const P = [], N = [], C = [], A = [], c = new THREE.Color(), n = new V(), m3 = new THREE.Matrix3();
  /* A : [patte (0 = corps, 1 à 8), part de lueur, décalage de pas] */
  const ajoute = (geo, mat, teinte, patte = 0, lueur = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal, v = new V(); m3.getNormalMatrix(mat);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const t = typeof teinte === 'function' ? teinte(v) : [teinte, lueur]; c.setHex(t[0]); v.applyMatrix4(mat); n.fromBufferAttribute(q, i).applyMatrix3(m3).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); C.push(c.r, c.g, c.b); A.push(patte, t[1] ?? 0); }
  };
  const M = (x, y, z, a, b, d, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V(a, b, d));
  const boule = new THREE.SphereGeometry(1, fin ? 20 : 14, fin ? 14 : 9), petite = new THREE.SphereGeometry(1, 8, 6), cone = new THREE.ConeGeometry(1, 1, 5), eclat = new THREE.ConeGeometry(1, 1, 5);
  // le ventre : sombre, un sablier de veines qui luisent
  const ventre = (v) => [v.y > 0.2 ? 0x2b1c36 : 0x1a1122, v.y > -0.1 ? 2 : 0]; // (2 : veines dessinées par le shader)
  ajoute(boule, M(0, 0.2, -0.52, 0.45, 0.38, 0.56, -0.18), ventre); ajoute(cone, M(0, 0.12, -1.1, 0.07, 0.2, 0.07, -PI / 2), 0x120b18);
  ajoute(boule, M(0, 0.06, 0.15, 0.3, 0.2, 0.36), (v) => [abs(v.x) < 0.16 && v.y > 0.3 ? 0x5a3550 : 0x32202f, 0]);
  ajoute(petite, M(0, 0.08, 0.44, 0.2, 0.16, 0.16), 0x3d2636);
  // cristaux du dos : la grotte pousse sur elles
  for (const [x, y, z, h, rx, rz] of [[0, 0.55, -0.5, 0.34, -0.25, 0.05], [-0.16, 0.5, -0.66, 0.24, -0.6, 0.42], [0.17, 0.5, -0.4, 0.22, 0.1, -0.5], [0.09, 0.47, -0.82, 0.18, -0.9, -0.24]]) ajoute(eclat, M(x, y + h * 0.3, z, h * 0.26, h, h * 0.26, rx, 0.4, rz), (v) => [v.y > 0 ? 0xe2c4ff : 0x9a68ff, 0.85]);
  // huit yeux, deux grands ; crochets et palpes
  for (const d of [-1, 1]) {
    for (const [x, y, z, r] of [[0.07, 0.11, 0.585, 0.052], [0.155, 0.15, 0.53, 0.034], [0.05, 0.2, 0.53, 0.026], [0.13, 0.215, 0.46, 0.022]]) ajoute(petite, M(d * x, y, z, r, r, r), (v) => [v.y > 0.35 && v.x * d < 0.3 ? 0xfff2cf : 0xffa02e, 1]);
    ajoute(petite, M(d * 0.075, -0.02, 0.55, 0.062, 0.1, 0.075, 0.3), 0x26161f); ajoute(cone, M(d * 0.07, -0.165, 0.585, 0.028, 0.2, 0.028, PI + 0.32), (v) => [v.y > 0.1 ? 0x9affc0 : 0xe8d6b4, v.y > 0.1 ? 0.6 : 0]);
    ajoute(petite, M(d * 0.17, 0, 0.58, 0.032, 0.035, 0.14, 0.35, d * 0.2), 0x4a2f42);
  }
  // pattes : hanche → genou haut → pied ; anneaux clairs, genoux bossus, poils
  const E = [0, 0.2, 0.42, 0.62, 0.82, 1], cotes = fin ? 7 : 5;
  for (const d of [-1, 1]) for (let j = 0; j < 4; j++) {
    const patte = 1 + j + (d > 0 ? 4 : 0), ang = 0.78 - j * 0.5, dx = d * cos(ang), dz = sin(ang), hx = d * 0.2, hz = 0.27 - j * 0.14, L = j === 1 || j === 2 ? 0.94 : 1.08, gen = 0.5 + (j === 0 ? 0.08 : 0);
    const pts = [[0, 0.02], [0.18, 0.2], [0.5 * L, gen], [0.74 * L, 0.24], [0.96 * L, -0.24], [1.02 * L, -0.42]].map(([r, y]) => new V(hx + dx * r, y, hz + dz * r)), R = [0.066, 0.058, 0.062, 0.036, 0.024, 0.006];
    for (let k = 0; k < 5; k++) { const a = pts[k], b = pts[k + 1], h = a.distanceTo(b), g = new THREE.CylinderGeometry(R[k + 1], R[k], h * 1.02, cotes, 1, true), q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()); ajoute(g, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new V(1, 1, 1)), (v) => [v.y > h * 0.2 ? (k % 2 ? 0x7a5a6a : 0x3a2436) : 0x24141f, 0], patte);
      if (k < 4) ajoute(petite, M(b.x, b.y, b.z, R[k + 1] * 1.25, R[k + 1] * 1.25, R[k + 1] * 1.25), 0x4b3044, patte);
      if (k > 0 && k < 4) for (let s = 0; s < (fin ? 4 : 2); s++) { const t = (s + 0.5) / (fin ? 4 : 2), x = a.clone().lerp(b, t); ajoute(cone, M(x.x - dx * 0.02, x.y + R[k] * 0.9, x.z + (s % 2 ? 0.03 : -0.03), 0.009, 0.12, 0.009, s % 2 ? 0.7 : -0.7, 0, d * 0.4), 0x8b6b78, patte); } }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setAttribute('aBete', new THREE.Float32BufferAttribute(A, 2)); return G;
}
/** la troupe : `majInstance(i, objet, pas, ampleur)` recopie la pose d'un Object3D ; ampleur 0 = au repos */
export function creerAraignees(parent, n, eclairer, fin) {
  const geo = modeleAraignee(fin), pas = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); pas.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPas', pas);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.userData.shaderPatch = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aBete, aPas; varying float vLueur; varying vec3 vPa;
      void patte(inout vec3 p, bool normale) { if (aBete.x < .5) return; float j = mod(aBete.x - 1., 4.), d = aBete.x > 4.5 ? 1. : -1., f = aPas.x + j * 3.14159 + (d > 0. ? 3.14159 : 0.);
        float a = sin(f) * aPas.y * .42, h = max(0., cos(f)) * aPas.y; vec3 o = normale ? vec3(0.) : vec3(d * .2, 0., .27 - j * .14); p -= o; float s = sin(a), c = cos(a); p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); if (!normale) p.y += h * .3 * smoothstep(.1, .8, abs(p.x)); p += o; }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\npatte(objectNormal, true);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npatte(transformed, false); vLueur = aBete.y; vPa = position; if (aBete.x < .5) transformed.y += .02 * sin(aPas.x * 2.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLueur; varying vec3 vPa;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat vei = 0.; if (vLueur > 1.) { float u = abs(vPa.x), z = vPa.z + .52, l = z * 23. + u * 17.; vei = smoothstep(.86, .97, sin(l)) * smoothstep(.04, .09, u) * (1. - smoothstep(.27, .36, u)) * smoothstep(.12, .3, vPa.y); vei += (1. - smoothstep(.008, .02, u)) * smoothstep(.3, .45, vPa.y); }
      totalEmissiveRadiance += vColor * min(vLueur, 1.) * step(vLueur, 1.) + vec3(.4, .2, .95) * vei + vec3(.09, .06, .16) * pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.5);`);
  };
  mat.userData.shaderPatchKey = 'araignee'; eclairer(mat, 'araignee');
  const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.castShadow = false; im.name = 'araignees'; im.userData.noCull = im.userData.noTile = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); parent.add(im); const nul = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(0, -50, 0);
  return { im, triangles: geo.attributes.position.count / 3, poser(i, o, phase, ampleur) { if (o.visible) { o.updateMatrix(); im.setMatrixAt(i, o.matrix); } else im.setMatrixAt(i, nul); pas.setXY(i, phase, ampleur); }, fini(vues) { im.visible = vues > 0; im.instanceMatrix.needsUpdate = pas.needsUpdate = true; } };
}
