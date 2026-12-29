import test from 'node:test'; import assert from 'node:assert/strict';
import { butte, devers, chainer, planAxes, garderGlissieres, presLoin } from '../client/src/world/grandsAxes.js';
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
test('point de l’axe le plus proche : le même qu’en les essayant tous', () => {
  const P = { N: 400, X: [], Z: [], ux: [], uz: [] }; for (let i = 0; i < P.N; i++) { const a = i / 40; P.X.push(i * 1.6 - 300); P.Z.push(Math.sin(a) * 40 - 20); P.ux.push(1); P.uz.push(0); } const f = presLoin(P); let vus = 0, r = 7;
  for (let n = 0; n < 6000; n++) { r = (r * 16807) % 2147483647; const x = (r % 9000) / 10 - 450; r = (r * 16807) % 2147483647; const z = (r % 1600) / 10 - 100; let m = 900; for (let i = 0; i < P.N; i++) m = Math.min(m, (P.X[i] - x) ** 2 + (P.Z[i] - z) ** 2); const q = f(x, z); if (m >= 900) assert.equal(q, null); else { vus++; assert.ok(Math.abs((P.X[q.i] - x) ** 2 + (P.Z[q.i] - z) ** 2 - m) < 1e-6); } }
  assert.ok(vus > 1000);
});
test('rue de versant : à plat à la hauteur de son axe, jamais descendue au niveau d’en bas ; pas de mur devant un escalier', () => {
  const petite = (z0, z1) => ({ ...rue(0, z0, z1), w: 5.5, rw: 6 }), esc = { p: [2, 160, 14, 160], w: 3 }, R = [petite(0, 320)], A = planAxes(R, H, { passe: () => false, exclu: () => false, escaliers: [esc] }); assert.ok(A.plans[0].petite);
  for (const z of [80, 240]) { const y = [-2.5, 0, 2.5].map((x) => A.hauteur(x, z)); assert.ok(Math.max(...y) - Math.min(...y) < 0.1, y.join()); assert.ok(Math.abs(y[1] - H(0)) < 0.3, `à sa hauteur (${y[1]})`); }
  assert.ok(A.plans[0].autour(8, 160).some((s) => s.r === esc)); assert.equal(planAxes([petite(0, 320)], H, { passe: () => false, exclu: () => false, classe: 7 }), null);
});
