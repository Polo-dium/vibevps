// node --test tools/test-arbres-lidar.mjs
// Arbres réels (client/src/world/arbresLidar.js) et tri par cases de
// lodInstances (client/src/render/instlod.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lireArbres } from '../client/src/world/arbresLidar.js';
import { lodInstances, updateInstanceLods } from '../client/src/render/instlod.js';

test('lecture du fichier ARB1 (pas de 20 cm, hauteur au 1/4 m, rayon au dm)', () => {
  const n = 3, buf = new ArrayBuffer(8 + n * 6), dv = new DataView(buf);
  'ARB1'.split('').forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
  dv.setUint32(4, n, true);
  const rows = [[-1200.4, 330.2, 18.25, 4.5], [0, 0, 4, 1.2], [2500, -3000, 31.75, 9.9]];
  rows.forEach(([x, z, h, r], i) => {
    const o = 8 + i * 6;
    dv.setInt16(o, Math.round(x * 5), true); dv.setInt16(o + 2, Math.round(z * 5), true);
    dv.setUint8(o + 4, Math.round(h * 4)); dv.setUint8(o + 5, Math.round(r * 10));
  });
  const L = lireArbres(buf);
  assert.equal(L.n, 3);
  rows.forEach(([x, z, h, r], i) => {
    assert.ok(Math.abs(L.x[i] - x) <= 0.1 && Math.abs(L.z[i] - z) <= 0.1);
    assert.ok(Math.abs(L.h[i] - h) <= 0.125 && Math.abs(L.r[i] - r) <= 0.05);
  });
  assert.equal(L.box.x0 <= -1200, true);
  assert.equal(lireArbres(new ArrayBuffer(4)), null);
});

test('fichier du jeu : arbres dans l\'emprise de la carte', { skip: !fs.existsSync('client/public/arbres-lidar.bin') }, () => {
  const b = fs.readFileSync('client/public/arbres-lidar.bin');
  const L = lireArbres(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  assert.ok(L.n > 50000, `${L.n} arbres`);
  assert.ok(L.box.x0 > -2500 && L.box.x1 < 3000 && L.box.z0 > -3800 && L.box.z1 < 3500);
});

function fakeMesh(n, seed = 7) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const mats = new Float32Array(n * 16), cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    mats[i * 16] = mats[i * 16 + 5] = mats[i * 16 + 10] = mats[i * 16 + 15] = 1;
    mats[i * 16 + 12] = (rnd() - 0.5) * 6000; mats[i * 16 + 14] = (rnd() - 0.5) * 6000;
    cols[i * 3] = i / n;
  }
  const ranges = [];
  const attr = (array) => ({ array, needsUpdate: false, clearUpdateRanges() { ranges.length = 0; }, addUpdateRange(a, c) { ranges.push([a, c]); } });
  return { count: n, instanceMatrix: attr(mats), instanceColor: attr(cols), frustumCulled: false, ranges };
}

test('lodInstances : le tri par cases garde exactement les instances à portée', () => {
  const n = 20000, im = fakeMesh(n);
  const ref = im.instanceMatrix.array.slice();
  lodInstances(im, { minD: 150, maxD: 900 });
  const p = { x: 300, z: -400 };
  updateInstanceLods(1, p);
  const attendus = new Set();
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(ref[i * 16 + 12] - p.x, ref[i * 16 + 14] - p.z);
    if (d >= 150 && d < 900) attendus.add(`${ref[i * 16 + 12]},${ref[i * 16 + 14]}`);
  }
  assert.equal(im.count, attendus.size);
  const a = im.instanceMatrix.array;
  for (let k = 0; k < im.count; k++) assert.ok(attendus.has(`${a[k * 16 + 12]},${a[k * 16 + 14]}`));
  // seul le début du tampon repart au GPU
  assert.deepEqual(im.ranges.at(-1), [0, im.count * 3]);
});
