// TUILES FAÎTIÈRES (30/12/2026, Polo : « c'est pas très net, la jonction entre deux toits ») : deux pans se touchaient sur un trait. Une
// file de tuiles demi-rondes à cheval sur chaque arête (faîtage, arêtier), scellée au mortier, comme sur les vrais toits de Lyon.
// Arêtes relevées par toitsReels.js ; posées autour du joueur seulement, un dessin. `?nofaitages` coupe.
import * as THREE from 'three';

const PAS = 1.26, R = 46, CAP = 1500, CASE = 64;
function geometrie() { // trois tuiles sur une longueur de 1, le long de +x ; chacune coiffe la suivante
  const P = [], N = [], C = [], K = 7; const quad = (a, b, c, d, na, nb, k) => { for (const [q, n] of [[a, na], [b, na], [c, nb], [a, na], [c, nb], [d, nb]]) { P.push(...q); N.push(...n); C.push(k, k, k); } };
  for (let t = 0; t < 3; t++) { const x0 = t / 3 - 0.01, x1 = (t + 1) / 3 + 0.02, r0 = 0.152, r1 = 0.122, k = [0.98, 0.88, 1.06][t];
    for (let i = 0; i < K; i++) { const p = (j, x, r) => { const a = (-0.12 + (1.24 * j) / K) * Math.PI; return [x, Math.sin(a) * r * 0.86 - 0.012, Math.cos(a) * r]; }, n = (j) => { const a = (-0.12 + (1.24 * j) / K) * Math.PI; return [0, Math.sin(a), Math.cos(a)]; };
      quad(p(i, x0, r0), p(i, x1, r1), p(i + 1, x1, r1), p(i + 1, x0, r0), n(i), n(i + 1), k);
      const m = (j) => { const q = p(j, x0, r0 - 0.022); return q; }; for (const q of [p(i, x0, r0), p(i + 1, x0, r0), m(i + 1), p(i, x0, r0), m(i + 1), m(i)]) { P.push(...q); N.push(-1, 0, 0); C.push(k * 0.55, k * 0.55, k * 0.55); } // (la tranche du bout)
    } }
  for (const s of [-1, 1]) { const y = -0.075, a = [0, y + 0.04, s * 0.13], b = [1, y + 0.04, s * 0.13], c = [1, y - 0.07, s * 0.19], d = [0, y - 0.07, s * 0.19], n = [0, 0.7, s * 0.7]; if (s > 0) quad(d, c, b, a, n, n, 0.8); else quad(a, b, c, d, n, n, 0.8); } // solin de mortier
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}
/** `L` : [x0, y0, z0, x1, y1, z1, r, v, b, …] */
export function buildFaitages(ctx, L) {
  if (!L?.length || new URLSearchParams(location.search).has('nofaitages')) return null; const D = new Float32Array(L), n = D.length / 9, cases = new Map(); L.length = 0;
  for (let i = 0; i < n; i++) { const o = i * 9, k = Math.floor((D[o] + D[o + 3]) / 2 / CASE) * 65536 + Math.floor((D[o + 2] + D[o + 5]) / 2 / CASE); let l = cases.get(k); if (!l) cases.set(k, (l = [])); l.push(o); }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), im = new THREE.InstancedMesh(geometrie(), mat, CAP); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); im.count = 0; im.name = 'faitieres'; im.frustumCulled = false; im.castShadow = im.receiveShadow = false; Object.assign(im.userData, { noCull: true, noTile: true, noShadow: true }); mat.userData.noSeason = true; ctx.scene.add(im);
  let px = 1e9, pz = 1e9, t = 0; const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), m = new THREE.Matrix4();
  ctx.updatables.push((dt) => {
    if ((t -= dt) > 0) return; t = 0.3; const p = ctx.playerPos?.(); if (!p) return; if (ctx.inHiFi || p.y > 160) { im.count = 0; px = 1e9; return; } if (Math.abs(p.x - px) + Math.abs(p.z - pz) < 5) return; px = p.x; pz = p.z;
    let c = 0; const K = im.instanceColor.array, S = []; for (let i = Math.floor((px - R) / CASE); i <= Math.floor((px + R) / CASE); i++) for (let j = Math.floor((pz - R) / CASE); j <= Math.floor((pz + R) / CASE); j++) for (const o of cases.get(i * 65536 + j) ?? []) { const d = Math.hypot((D[o] + D[o + 3]) / 2 - px, (D[o + 2] + D[o + 5]) / 2 - pz); if (d < R + 25) S.push([d, o]); }
    S.sort((a, b) => a[0] - b[0]);
    for (const [, o] of S) { ax.set(D[o + 3] - D[o], D[o + 4] - D[o + 1], D[o + 5] - D[o + 2]); const l = ax.length(), q = Math.max(1, Math.round(l / PAS)); ax.divideScalar(q); az.set(-ax.z, 0, ax.x).normalize(); ay.crossVectors(az, ax).normalize();
      for (let k = 0; k < q && c < CAP; k++) { const x = D[o] + ax.x * k, z = D[o + 2] + ax.z * k; if (Math.hypot(x - px, z - pz) > R) continue; m.makeBasis(ax, ay, az).setPosition(x, D[o + 1] + ax.y * k + 0.05, z); m.toArray(im.instanceMatrix.array, c * 16); K[c * 3] = D[o + 6]; K[c * 3 + 1] = D[o + 7]; K[c * 3 + 2] = D[o + 8]; c++; } }
    im.count = c; for (const [a, s] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * s); a.needsUpdate = true; }
  });
  return (ctx.faitages = { n, im, aretes: D });
}
