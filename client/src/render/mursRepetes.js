import * as THREE from 'three';

// MURS RÉPÉTÉS — ESSAI (22/12/2026, d'après la ville de Malé de Daniel Vogel :
// peu de modèles, beaucoup d'exemplaires). Un pan de mur de la ville est
// toujours le même objet : un rectangle debout (ou un pignon, dont les deux
// coins du haut n'ont pas la même hauteur). Au lieu d'envoyer au GPU ses 4
// sommets complets et ses 6 indices (~140 octets), UN rectangle unité partagé
// par toute la ville est répété, et chaque mur ne porte que ses réglages
// (50 octets) : deux bouts, pied, deux hauts, cellules de façade, teinte.
// Mêmes triangles, mêmes UV, même shader de façade : l'image ne change pas.
//   ?murs=presquile  la Presqu'île seulement (le quartier d'essai)
//   ?murs=tout       toute la ville
//   ?murs=non        aucun

export function modeMurs() {
  const m = /[?&]murs=(\w+)/.exec(globalThis.location?.search ?? '')?.[1];
  return m === 'presquile' || m === 'tout' ? m : null;
}

let coins = null, indices = null;
function unite() {
  coins ??= new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3);
  indices ??= new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
}

// Range une soupe de murs (6 sommets par pan : a b c / a c d) en instances.
// Rend { geo, reste } : `reste` = les triangles qui n'ont pas cette forme
// (même soupe, à confier à soupGeometry), ou null.
export function mursRepetes(wp, wuv, wc) {
  unite();
  const nt = wp.length / 9, pans = [], reste = [];
  const eqP = (i, j) => wp[i * 3] === wp[j * 3] && wp[i * 3 + 1] === wp[j * 3 + 1] && wp[i * 3 + 2] === wp[j * 3 + 2]
    && wuv[i * 2] === wuv[j * 2] && wuv[i * 2 + 1] === wuv[j * 2 + 1];
  let hdr = false;
  for (let t = 0; t < nt; t++) {
    const s = t * 3; // a=s, b=s+1, c=s+2, d=s+5
    let ok = t + 1 < nt && eqP(s, s + 3) && eqP(s + 2, s + 4);
    if (ok) {
      const X = (i) => wp[(s + i) * 3], Y = (i) => wp[(s + i) * 3 + 1], Z = (i) => wp[(s + i) * 3 + 2];
      const U = (i) => wuv[(s + i) * 2], V = (i) => wuv[(s + i) * 2 + 1];
      ok = X(0) === X(5) && Z(0) === Z(5) && X(1) === X(2) && Z(1) === Z(2) && Y(0) === Y(1)
        && U(0) === U(5) && U(1) === U(2) && V(0) === V(1) && V(2) === V(5);
      for (let k = 1; ok && k < 6; k++) for (let q = 0; q < 3; q++) if (wc[(s + k) * 3 + q] !== wc[s * 3 + q]) { ok = false; break; }
    }
    if (ok) {
      pans.push(s);
      for (let q = 0; q < 3; q++) if (!(wc[s * 3 + q] >= 0 && wc[s * 3 + q] <= 1)) hdr = true;
      t++;
    } else reste.push(s);
  }
  const n = pans.length;
  const A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 3);
  const col = hdr ? new Float32Array(n * 3) : new Uint16Array(n * 3);
  const box = new THREE.Box3(), p = new THREE.Vector3();
  pans.forEach((s, i) => {
    const o = s * 3, u = s * 2;
    A.set([wp[o], wp[o + 2], wp[o + 3], wp[o + 5]], i * 4);
    B.set([wp[o + 1], wp[o + 16], wp[o + 7], wuv[u + 1]], i * 4); // pied, haut au départ, haut à l'arrivée, v du pied
    C.set([wuv[u], wuv[u + 2], wuv[u + 5]], i * 3); // u de départ, u d'arrivée, v du haut
    for (let q = 0; q < 3; q++) col[i * 3 + q] = hdr ? wc[o + q] : Math.round(wc[o + q] * 65535);
    for (const k of [0, 1, 2, 5]) box.expandByPoint(p.set(wp[o + k * 3], wp[o + k * 3 + 1], wp[o + k * 3 + 2]));
  });
  let geo = null;
  if (n) {
    geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', coins);
    geo.setIndex(indices);
    geo.setAttribute('murA', new THREE.InstancedBufferAttribute(A, 4));
    geo.setAttribute('murB', new THREE.InstancedBufferAttribute(B, 4));
    geo.setAttribute('murC', new THREE.InstancedBufferAttribute(C, 3));
    geo.setAttribute('color', new THREE.InstancedBufferAttribute(col, 3, !hdr));
    geo.instanceCount = n;
    geo.boundingBox = box;
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  }
  let r = null;
  if (reste.length) {
    r = { wp: [], wuv: [], wc: [] };
    for (const s of reste) for (let k = 0; k < 9; k++) { r.wp.push(wp[s * 3 + k]); r.wc.push(wc[s * 3 + k]); if (k < 6) r.wuv.push(wuv[s * 2 + k]); }
  }
  return { geo, reste: r };
}

// GLSL partagé : `position` = coin du rectangle unité (0 ou 1, 0 ou 1)
export const MUR_PARS = 'attribute vec4 murA;\nattribute vec4 murB;\n';
export const MUR_POS = 'vec3( mix( murA.xy, murA.zw, position.x ), mix( murB.x, mix( murB.y, murB.z, position.x ), position.y ) ).xzy';

// Patch du matériau des façades (avant ou après facade.js, matieres.js,
// enhance.js : il ne touche que les morceaux de three.js qu'ils laissent)
export function mursPatch(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\n${MUR_PARS}attribute vec3 murC;\n#define uv murUv`)
    .replace('#include <uv_vertex>', `vec2 murUv = vec2( mix( murC.x, murC.y, position.x ), mix( murB.w, murC.z, position.y ) );\n#include <uv_vertex>`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      objectNormal = normalize( vec3( murA.y - murA.w, 0.0, murA.z - murA.x ) );`)
    .replace('#include <begin_vertex>', `vec3 transformed = ${MUR_POS};`);
}

// Même matériau, version répétée. À appeler sur un matériau NEUF (un clone
// perdrait les patchs) avant withMatiere.
export function materiauRepete(mat) {
  const avant = mat.userData.shaderPatch, cle = mat.userData.shaderPatchKey ?? '';
  const patch = (sh, r) => { avant?.(sh, r); mursPatch(sh); };
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = cle + '|murs';
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => cle + '|murs';
  return mat;
}

let profondeur = null;
function matProfondeur() {
  if (profondeur) return profondeur;
  profondeur = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  profondeur.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${MUR_PARS}`)
      .replace('#include <begin_vertex>', `vec3 transformed = ${MUR_POS};`);
  };
  profondeur.customProgramCacheKey = () => 'murs-ombre';
  return profondeur;
}

// Maillage d'une tuile : dessiné comme un maillage ordinaire, avec son propre
// lancer de rayon (bombe de peinture, signalement de tag).
export class MursMesh extends THREE.Mesh {
  constructor(geo, mat) {
    super(geo, mat);
    this.customDepthMaterial = matProfondeur();
    this.userData.mursRepetes = true;
  }

  raycast(raycaster, out) {
    const g = this.geometry;
    _inv.copy(this.matrixWorld).invert();
    _ray.copy(raycaster.ray).applyMatrix4(_inv);
    if (!_ray.intersectsSphere(g.boundingSphere)) return;
    const A = g.attributes.murA.array, B = g.attributes.murB.array, C = g.attributes.murC.array;
    for (let i = 0, n = g.instanceCount; i < n; i++) {
      const x1 = A[i * 4], z1 = A[i * 4 + 1], x2 = A[i * 4 + 2], z2 = A[i * 4 + 3];
      const nx = z1 - z2, nz = x2 - x1;
      const den = _ray.direction.x * nx + _ray.direction.z * nz;
      if (den >= 0) continue; // de dos ou de profil : comme FrontSide
      const t = ((x1 - _ray.origin.x) * nx + (z1 - _ray.origin.z) * nz) / den;
      if (t < 0) continue;
      const px = _ray.origin.x + _ray.direction.x * t, py = _ray.origin.y + _ray.direction.y * t, pz = _ray.origin.z + _ray.direction.z * t;
      const k = ((px - x1) * (x2 - x1) + (pz - z1) * (z2 - z1)) / (nx * nx + nz * nz);
      if (k < 0 || k > 1) continue;
      const y0 = B[i * 4], haut = B[i * 4 + 1] + (B[i * 4 + 2] - B[i * 4 + 1]) * k;
      if (py < y0 || py > haut) continue;
      const point = new THREE.Vector3(px, py, pz).applyMatrix4(this.matrixWorld);
      const distance = raycaster.ray.origin.distanceTo(point);
      if (distance < raycaster.near || distance > raycaster.far) continue;
      const f = (py - y0) / (haut - y0 || 1), l = Math.hypot(nx, nz);
      out.push({
        distance, point, object: this, instanceId: i, faceIndex: i * 2,
        uv: new THREE.Vector2(C[i * 3] + (C[i * 3 + 1] - C[i * 3]) * k, B[i * 4 + 3] + (C[i * 3 + 2] - B[i * 4 + 3]) * f),
        face: { a: 0, b: 1, c: 2, normal: new THREE.Vector3(nx / l, 0, nz / l), materialIndex: 0 },
      });
    }
  }
}
const _inv = new THREE.Matrix4(), _ray = new THREE.Ray();
