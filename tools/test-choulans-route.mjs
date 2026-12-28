// La Choulans refaite : couloir, découpe (client/src/world/choulansRoute.js)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
globalThis.document ??= { createElement: () => ({ getContext: () => null }) }; globalThis.location ??= { search: '' };
const { aplanirChoulans, planChoulans, couperSoupe } = await import('../client/src/world/choulansRoute.js'); const { choulans } = await import('../client/src/world/choulans.js');
const P = planChoulans([{ p: [-1170, 400, -1170, 700], w: 8, rw: 7.4 }]);
test('le tracé adouci reste sur la course', () => { let pire = 0; for (const [x, z] of choulans.points) { const q = P.pres16(x, z); pire = Math.max(pire, q.d); } assert.ok(pire < 1.6, pire); assert.ok(P.N > 700 && P.D.at(-1) > 1700); });
test('dedans, dehors, creux du sol', () => { const i = 400, x = P.X[i], z = P.Z[i]; assert.ok(P.dedans(x, z)); assert.ok(!P.dedans(x - P.uz[i] * 9, z + P.ux[i] * 9)); assert.ok(P.creux(x, z) > 0.39 && P.creux(x - P.uz[i] * 17, z + P.ux[i] * 17) === 0); });
test('la découpe vide le couloir et garde le reste, uv comprises', () => {
  const i = 700, x = P.X[i], z = P.Z[i], G = 12, pos = [x - G, 0, z - G, x + G, 0, z - G, x - G, 0, z + G, x + G, 0, z - G, x + G, 0, z + G, x - G, 0, z + G], uv = [0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]; assert.ok(couperSoupe(P, pos, uv, () => 0) > 0); assert.equal(pos.length / 9, uv.length / 6);
  let a = 0; for (let t = 0; t < pos.length; t += 9) { const cx = (pos[t] + pos[t + 3] + pos[t + 6]) / 3, cz = (pos[t + 2] + pos[t + 5] + pos[t + 8]) / 3, q = P.pres16(cx, cz); assert.ok(!q || q.d >= P.W[q.i] - 0.01); a += Math.abs((pos[t + 3] - pos[t]) * (pos[t + 8] - pos[t + 2]) - (pos[t + 6] - pos[t]) * (pos[t + 5] - pos[t + 2])) / 2; } assert.ok(a > 300 && a < 480, `aire ${a}`);
  const loin = [0, 0, 0, 1, 0, 0, 0, 0, 1]; assert.equal(couperSoupe(P, loin, null, () => 0), 0); assert.equal(loin.length, 9);
});

test('le sol est à plat en travers entre les murs, et rejoint la pente au-delà', () => {
  const P = planChoulans([{ w: 7, p: [0, 0, 200, 0], rw: 7 }], [[0, 0], [200, 0]]), base = (x, z) => 0.05 * x + 0.5 * z, H = aplanirChoulans(P, base);
  for (const z of [-5, -2, 0, 3, 5]) assert.ok(Math.abs(H(100, z) - 5) < 0.05, `z ${z} : ${H(100, z)}`);
  assert.equal(H(100, 12), base(100, 12)); assert.equal(H(100, -12), base(100, -12));
  let av = H(100, 0); for (let z = 0; z < 14; z += 0.1) { const h = H(100, z); assert.ok(h - av < 0.35, 'pas de marche'); av = h; }
});
