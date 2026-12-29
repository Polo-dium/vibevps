// Le tunnel de Fourvière (client/src/world/tunnelFourviere.js) : tracé, profil, bouches
import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({ getContext: () => null }) };
const { bordHaut, planTunnel, poserSol, creuser, relever, HAUT } = await import('../client/src/world/tunnelFourviere.js');
const A = { t: 1, m: 1, w: 8, o: 1, n: 'Autoroute du Soleil', p: [-900, 607, -1066, 361, -1312, 106, -1639, -229, -2009, -450, -2248, -629] }, B = { ...A, p: [-2262, -615, -2056, -441, -1671, -209, -1300, 168, -1086, 388, -916, 618] };
const rues = [{ m: 1, w: 8, o: 1, p: [-846, 685, -873, 649, -895, 615] }, { m: 1, w: 8, o: 1, p: [-895, 615, -900, 607] }, { m: 1, w: 8, o: 1, p: [-916, 618, -887, 656, -857, 690] }];
const H = (x) => { const d = Math.max(0, -880 - x); return Math.max(0, Math.min(90, d * 0.18) - Math.max(0, -1900 - x) * 0.13); };
const P = poserSol(planTunnel([A, B], rues), H), sol = creuser(P, H);
test('deux tubes, de la Saône vers l’ouest, avec leurs accès', () => { assert.equal(P.tubes.length, 2); for (const t of P.tubes) { assert.ok(t.L > 1800 && t.L < 1950, t.L); assert.ok(t.D[0] <= -84 && t.D[0] >= -97, t.D[0]); assert.ok(t.X[0] > t.X.at(-1)); } assert.deepEqual(P.tubes.map((t) => t.entreeEst), [true, false]); });
test('pente douce, sans marche, et sous la colline', () => { for (const t of P.tubes) for (let i = 1; i < t.N; i++) { assert.ok(Math.abs(t.Y[i] - t.Y[i - 1]) < (t.D[i] > t.L - 8 ? 0.6 : 0.36), `${t.D[i]} : ${t.Y[i] - t.Y[i - 1]}`); if (t.D[i] > 90 && t.D[i] < t.L - 120) assert.ok(H(t.X[i]) > t.Y[i] + HAUT, `s ${t.D[i]}`); } });
test('la tranchée est à plat en travers et rejoint le sol', () => { const t = P.tubes[0], i = 12, y = t.Y[i]; for (const d of [-6, -3, 0, 3, 6]) assert.ok(Math.abs(sol(t.X[i] - t.uz[i] * d, t.Z[i] + t.ux[i] * d) - y) < 0.25); const x = t.X[i] - t.uz[i] * 12, z = t.Z[i] + t.ux[i] * 12; assert.equal(sol(x, z), H(x)); });
test('au-dessus du tube, la colline ne bouge pas ; un mur d’immeuble y est relevé', () => { const t = P.tubes[0], i = t.D.findIndex((s) => s > 300); assert.equal(sol(t.X[i], t.Z[i]), H(t.X[i])); const j = t.D.findIndex((s) => s > 12); assert.ok(relever(P, t.X[j] - 20, t.Z[j], t.X[j] + 20, t.Z[j], -5) > t.Y[j] + HAUT); assert.equal(relever(P, 0, 0, 10, 0, 5), 0); });
test('sans tunnel dans les données : rien', () => assert.equal(planTunnel([], []), null));

test('parapet au-dessus des bouches : une ligne continue devant tout le vide, tournée vers la Saône', () => {
  const L = bordHaut(P, sol); assert.ok(L.length > 24, L.length); for (let i = 1; i < L.length; i++) assert.ok(Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]) < 4, `trou en ${i}`);
  for (const t of P.tubes) { const i = t.D.findIndex((s) => s > 9); assert.ok(L.some((q) => Math.hypot(q[0] - t.X[i], q[1] - t.Z[i]) < 3), 'passe au-dessus de chaque tube'); } for (const q of L) { assert.ok(q[2] > 0, 'vers l’est'); assert.ok(sol(q[0] + q[2] * 6, q[1] + q[3] * 6) < q[4] - 0.5 || L.indexOf(q) < 3 || L.indexOf(q) > L.length - 4); }
});
