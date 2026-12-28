// Terrasses de montagne et sapins : place cherchée au plat, dégagée ; arbres au gabarit. node --test tools/test-front-neige.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chercherPlace, TRANSATS } from '../client/src/world/frontDeNeige.js';
import { geoSapin } from '../client/src/world/sapins.js';

test('la terrasse se pose au plat, évite ce qui gêne et regarde la pente', () => {
  const plat = (x, z) => (x > 20 ? 100 : 100 + (20 - x) * 0.6), q = chercherPlace({ H: plat, libre: () => true, cx: 0, cz: 0, haut: [0, 500] });
  assert.ok(q && q.x > 20, 'sur le replat'); assert.ok(q.y > 100 && q.y < 100.4); assert.ok(Math.abs(q.yaw) < 0.1);
  assert.equal(chercherPlace({ H: (x) => x * 0.5, libre: () => true, cx: 0, cz: 0, haut: [0, 500] }), null, 'pas dans une pente à 50 %');
  assert.equal(chercherPlace({ H: () => 0, libre: () => false, cx: 0, cz: 0, haut: [0, 500] }), null);
  const v = chercherPlace({ H: () => 0, libre: () => true, mur: (x, z) => z > 40 && x < 15, cx: 0, cz: 0, haut: [0, 500] }); assert.ok(v.x > 10 || v.z > 30, `vue dégagée : ${v.x} ${v.z}`);
});
test('dix-huit transats, aucun l’un dans l’autre', () => { assert.equal(TRANSATS.length, 18); for (const a of TRANSATS) for (const b of TRANSATS) if (a !== b) assert.ok(Math.abs(a[0] - b[0]) > 0.7 || Math.abs(a[1] - b[1]) > 1.6); });
test('épicéa et mélèze : même gabarit que la forêt lointaine, légers, normales saines', () => {
  for (const m of [false, true]) { const g = geoSapin(m), p = g.attributes.position, n = g.attributes.normal; let h = 0, r = 0; for (let i = 0; i < p.count; i++) { h = Math.max(h, p.getY(i)); r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i))); assert.ok(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5); } assert.ok(h > 9.5 && h < 11.5, `${h}`); assert.ok(r > 2 && r < 3.8, `${r}`); assert.ok(p.count / 3 < 900, `${p.count / 3}`); }
});
