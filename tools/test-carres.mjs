// node --test tools/test-carres.mjs — murs à plat (grid.js) et mise en boîte des carrés endormis (carresPaquet.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { ColliderGrid } from '../client/src/world/grid.js';
import { plier, deplier } from '../client/src/render/carresPaquet.js';

let g = 7; const r = () => ((g = (g * 16807) % 2147483647) / 2147483647);
// l'ancienne pose : un objet par tronçon
const ancien = (G, x1, z1, x2, z2, y0, y1) => {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 4));
  for (let k = 0; k < n; k++) {
    const ax = x1 + ((x2 - x1) * k) / n, az = z1 + ((z2 - z1) * k) / n, bx = x1 + ((x2 - x1) * (k + 1)) / n, bz = z1 + ((z2 - z1) * (k + 1)) / n;
    G.push({ minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minY: y0, maxY: y1, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, seg: [ax, az, bx, bz] });
  }
};
const nu = ({ __gi, ...b }) => b;

test('murs à plat : mêmes boîtes, dans le même ordre, qu’un objet par tronçon', () => {
  const A = new ColliderGrid(), B = new ColliderGrid();
  for (let i = 0; i < 3000; i++) {
    const x = (r() - 0.5) * 900, z = (r() - 0.5) * 900, a = r() * 6.28, l = 0.1 + r() * 30, m = [x, z, x + Math.cos(a) * l, z + Math.sin(a) * l, r() * 9 - 2, 5 + r() * 20];
    ancien(A, ...m); B.pushMur(...m);
    if (i % 5 === 0) { const b = { minX: x, maxX: x + 3, minZ: z, maxZ: z + 2, minY: 0, maxY: 1, n: i }; A.push({ ...b }); B.push({ ...b }); }
  }
  assert.equal(A.length, B.length);
  for (let i = 0; i < 2500; i++) { const x = (r() - 0.5) * 950, z = (r() - 0.5) * 950, R = r() * 14; assert.deepEqual(B.nearby(x, z, R).map(nu), A.nearby(x, z, R).map(nu)); }
  assert.equal([...B].length, A.length);
  const p = B.nearby(10, 10, 20); assert.equal(p[0], B.nearby(10, 10, 20)[0], 'la même boîte d’un appel à l’autre');
});

test('retirer une boîte ne touche pas aux murs', () => {
  const G = new ColliderGrid(); G.pushMur(0, 0, 20, 0, 0, 9); const b = { minX: 1, maxX: 2, minZ: 0, maxZ: 1, minY: 0, maxY: 1 }; G.push(b);
  const n = G.nearby(5, 0, 12).length; G.remove(b); assert.equal(G.nearby(5, 0, 12).length, n - 1); G.remove({ minX: 0, maxX: 1, minZ: 0, maxZ: 1 }); assert.equal(G.length, 5);
});

test('carré mis en boîte puis ressorti : identique au bit près', () => {
  const F = new Float32Array(3 * 4001).map((_, i) => (i % 3 === 1 ? Math.round(r() * 40) : -3000 + i * 0.37)); F[7] = -0; F[8] = NaN; F[9] = Infinity;
  const N = new Int16Array(3 * 999).map(() => (r() - 0.5) * 65000), I = new Uint32Array(6 * 700).map((_, i) => i * 3 % 70000), C = new Uint16Array(3 * 500).map(() => r() * 65535), O = new Uint8Array(77).map(() => r() * 255);
  for (const [a, mot, pas] of [[F, 4, 3], [N, 2, 3], [I, 4, 3], [C, 2, 3], [O, 1, 1]]) {
    const o = new Uint8Array(a.buffer), p = plier(o, mot, pas); assert.equal(p.length, o.length);
    assert.deepEqual(new Uint8Array(deplier(p, mot, pas)), o);
  }
});
