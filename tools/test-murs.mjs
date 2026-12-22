// node --test tools/test-murs.mjs — murs répétés (render/mursRepetes.js) :
// mêmes sommets, UV, teintes et normales que la soupe d'origine, même impact
// de rayon que le maillage ordinaire.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { soupGeometry } from '../client/src/render/compact.js';
import { mursRepetes, MursMesh } from '../client/src/render/mursRepetes.js';

let s = 11;
const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
function soupe(n = 60) {
  const wp = [], wuv = [], wc = [];
  for (let i = 0; i < n; i++) {
    const x1 = r() * 200, z1 = r() * 200, a = r() * 6.28, l = 2 + r() * 14, x2 = x1 + Math.cos(a) * l, z2 = z1 + Math.sin(a) * l;
    const y0 = r() * 3, ya = y0 + 4 + r() * 20, yb = i % 4 ? ya : y0 + r() * 6; // un pignon sur quatre
    const u0 = Math.floor(r() * 9000), u = u0 + 3, v0 = -r(), v = 5, c = [r(), r(), r()];
    wp.push(x1, y0, z1, x2, y0, z2, x2, yb, z2, x1, y0, z1, x2, yb, z2, x1, ya, z1);
    wuv.push(u0, v0, u, v0, u, v, u0, v0, u, v, u0, v);
    for (let k = 0; k < 6; k++) wc.push(...c);
  }
  return { wp, wuv, wc };
}
const mix = (a, b, t) => a * (1 - t) + b * t;

test('chaque mur répété rend les quatre coins, UV et teinte d’origine', () => {
  const { wp, wuv, wc } = soupe();
  const { geo, reste } = mursRepetes(wp, wuv, wc);
  assert.equal(reste, null);
  assert.equal(geo.instanceCount, 60);
  const A = geo.attributes.murA.array, B = geo.attributes.murB.array, C = geo.attributes.murC.array, K = geo.attributes.color.array;
  const coin = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]], f = Math.fround;
  for (let i = 0; i < 60; i++) for (let k = 0; k < 6; k++) {
    const [p, q] = coin[k], j = i * 6 + k;
    assert.equal(mix(A[i * 4], A[i * 4 + 2], p), f(wp[j * 3]));
    assert.equal(mix(A[i * 4 + 1], A[i * 4 + 3], p), f(wp[j * 3 + 2]));
    assert.equal(mix(B[i * 4], mix(B[i * 4 + 1], B[i * 4 + 2], p), q), f(wp[j * 3 + 1]));
    assert.equal(mix(C[i * 3], C[i * 3 + 1], p), f(wuv[j * 2]));
    assert.equal(mix(B[i * 4 + 3], C[i * 3 + 2], q), f(wuv[j * 2 + 1]));
    assert.equal(K[i * 3], Math.round(wc[j * 3] * 65535));
  }
});

test('un triangle isolé reste dans la soupe', () => {
  const a = soupe(5);
  a.wp.push(0, 0, 0, 1, 0, 0, 0, 5, 1); a.wuv.push(0, 0, 1, 0, 0, 1); a.wc.push(1, 1, 1, 1, 1, 1, 1, 1, 1);
  const { geo, reste } = mursRepetes(a.wp, a.wuv, a.wc);
  assert.equal(geo.instanceCount, 5);
  assert.equal(reste.wp.length, 9);
  assert.equal(reste.wuv.length, 6);
});

test('lancer de rayon identique au maillage ordinaire', () => {
  const { wp, wuv, wc } = soupe(200);
  const un = new THREE.Mesh(soupGeometry(wp, [['uv', wuv, 2], ['color', wc, 3]]), new THREE.MeshBasicMaterial());
  const deux = new MursMesh(mursRepetes(wp, wuv, wc).geo, new THREE.MeshBasicMaterial());
  un.updateMatrixWorld(); deux.updateMatrixWorld();
  let touches = 0;
  for (let i = 0; i < 400; i++) {
    const a = r() * 6.28;
    const rc = new THREE.Raycaster(new THREE.Vector3(r() * 200, 1 + r() * 8, r() * 200), new THREE.Vector3(Math.cos(a), (r() - 0.5) * 0.3, Math.sin(a)).normalize());
    const [h1] = rc.intersectObject(un), [h2] = rc.intersectObject(deux);
    assert.equal(!!h1, !!h2);
    if (!h1) continue;
    touches++;
    assert.ok(h1.point.distanceTo(h2.point) < 1e-3 && h1.face.normal.distanceTo(h2.face.normal) < 1e-3 );
    // un pignon est un mur aveugle : ses UV en deux triangles n'ont pas de sens
    if (h2.instanceId % 4) assert.ok(h1.uv.distanceTo(h2.uv) < 1e-2);
  }
  assert.ok(touches > 100);
});
