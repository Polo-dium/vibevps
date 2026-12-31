// La maison de la Grande Rue, à Sainte-Foy (world/maisonSteFoy.js) : elle remplace bien des pavés de la couronne, et pas les voisins.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { planFoy } from '../client/src/world/maisonSteFoy.js';
import { lyonXZ } from '../shared/quartiers.js';
const P = planFoy();
test('la maison est à sa vraie place, sur la Grande Rue', () => {
  const [x, z] = lyonXZ(45.7351266, 4.8040552), [u, v] = P.local(x, z); // un point de la rue, devant la porte
  assert.ok(Math.abs(u) < 4 && v > 0.5 && v < 5, `u ${u.toFixed(1)} v ${v.toFixed(1)}`);
  const [a, b] = P.monde(u, v); assert.ok(Math.hypot(a - x, b - z) < 0.01);
});
test('les pavés de la couronne qu’elle remplace', () => {
  const b = fs.readFileSync(new URL('../client/public/couronne/bati.bin', import.meta.url)), V = new DataView(b.buffer, b.byteOffset, b.length), n = V.getUint32(4, true); let ote = 0, aCote = 0;
  for (let i = 0; i < n; i++) { const o = 8 + i * 12, x = V.getInt16(o, true) / 2, z = V.getInt16(o + 2, true) / 2; if (P.sansPave(x, z)) ote++; else { const [u, v] = P.local(x, z); if (u > -45 && u < 40 && v > -60 && v < 30) aCote++; } }
  assert.ok(ote >= 6 && ote <= 12, `${ote} ôtés`); assert.ok(aCote >= 8, `${aCote} voisins gardés`);
});
test('les arbres du LiDAR posés sur les toits sont écartés, ceux des voisins gardés', () => {
  for (const [u, v] of [[-12, -9], [-4, -9.6], [0.5, -24], [-20, -10]]) assert.ok(P.sansArbre(...P.monde(u, v)));
  for (const [u, v] of [[10.3, -15.9], [8.5, -34.8], [-3.3, -54.8], [60, 0]]) assert.ok(!P.sansArbre(...P.monde(u, v)));
});
