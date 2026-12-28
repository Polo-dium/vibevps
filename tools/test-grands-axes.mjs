import test from 'node:test'; import assert from 'node:assert/strict';
import { butte, devers, chainer, planAxes, garderGlissieres } from '../client/src/world/grandsAxes.js';
// une colline (x < 0) qui tombe sur un quai plat (x > 6), une chaussée posée en plein dans la pente
const H = (x) => (x > 6 ? 0.5 : x < -20 ? 14 : 0.5 + ((6 - x) / 26) * 13.5), rue = (x, z0, z1, n) => ({ n, w: 8, rw: 10, o: 1, sw: [[2, 2]], p: [x, z0, x, z1] });
test('dévers : la rue dans la pente est repérée, pas celle du quai', () => { assert.ok(devers(rue(0, 0, 100), H).pire > 0.4); assert.equal(devers(rue(30, 0, 100), H).long, 0); });
test('bouts de rue rabouté dans l’ordre', () => { const L = chainer([rue(0, 100, 200), rue(0, 0, 100), rue(0, 300, 200)]); assert.equal(L.length, 1); assert.equal(L[0].rues.length, 3); const z = L[0].points.map((q) => q[1]); assert.ok(z.every((v, i) => !i || v > z[i - 1]) || z.every((v, i) => !i || v < z[i - 1])); });
test('posée à plat, au niveau du quai, sans rien changer ailleurs', () => {
  const R = [rue(0, 0, 160), rue(0, 160, 320)], A = planAxes(R, H, { passe: () => false, exclu: () => false }); assert.ok(A);
  for (const z of [80, 160, 240]) { const y = [-4.5, 0, 4.5].map((x) => A.hauteur(x, z)); assert.ok(Math.max(...y) - Math.min(...y) < 0.1, y.join()); assert.ok(y[1] < 1.2, `au niveau du quai (${y[1]})`); }
  assert.equal(A.hauteur(-30, 160), H(-30)); assert.equal(A.hauteur(40, 160), 0.5); assert.ok(A.hauteur(-11, 160) > 6); // la colline reprend derrière le mur
});
test('glissières : miettes et doublons retirés', () => {
  const longue = Array.from({ length: 10 }, (_, i) => [0, i * 5, 0, i * 5 + 5]); const G = garderGlissieres([...longue, [3, 3, 5, 6], [0.8, 10, 0.8, 15], [0.8, 15, 0.8, 30]]);
  assert.equal(G.length, 10);
});
test('butte entre deux chaussées arasée, colline gardée', () => { const b = (d) => (d > 3 && d < 9 ? 3 : 0.4); assert.ok(butte(b, 0.5) >= 9); assert.equal(butte((d) => d * 0.6, 0.5), 0); assert.equal(butte(() => 0.4, 0.5), 0); });
