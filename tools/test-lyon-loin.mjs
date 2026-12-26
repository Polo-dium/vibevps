// Ville légère vue du ciel (world/lyonLoin.js) : la découpe garde l'aire, la place et le sens des immeubles.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { boite, caseDe, CHAMPS, couture, creerCarnet, MASQUE, pavesDe } from '../client/src/world/lyonLoin.js';
const aire = (L) => L.reduce((s, p) => s + p[2] * p[3], 0);
const tourne = (P, a, x = 0, z = 0) => P.map(([u, v]) => [u * Math.cos(a) - v * Math.sin(a) + x, u * Math.sin(a) + v * Math.cos(a) + z]);
test('un rectangle de biais donne un seul pavé, au bon endroit et dans le bon sens', () => {
  const L = pavesDe(tourne([[-20, -6], [20, -6], [20, 6], [-20, 6]], 0.6, 100, -50)); assert.equal(L.length, 1);
  const [x, z, a, b, an] = L[0]; assert.ok(Math.hypot(x - 100, z + 50) < 0.01 && Math.abs(a - 40) < 0.01 && Math.abs(b - 12) < 0.01); assert.ok(Math.abs(Math.sin(an - 0.6)) < 1e-6);
});
test('un immeuble en L et un îlot à cour sont découpés sans combler le vide', () => {
  const L = pavesDe([[0, 0], [40, 0], [40, 10], [10, 10], [10, 40], [0, 40]]); assert.ok(L.length > 1); assert.ok(aire(L) < 700 * 1.4, String(aire(L)));
  const I = pavesDe(couture([[0, 0], [60, 0], [60, 60], [0, 60]], [[[12, 12], [48, 12], [48, 48], [12, 48]]])); assert.ok(aire(I) < (3600 - 1296) * 1.35, String(aire(I)));
});
test('masque : une tuile dessinée allume sa case, et une seule', () => {
  const C = creerCarnet(); C.tuile(300, -500, true); const [i, j] = caseDe(300, -500); assert.equal(C.masque[j * MASQUE + i], 255); assert.equal(C.masque.reduce((s, v) => s + (v > 0), 0), 1); C.tuile(300, -500, false); assert.equal(C.masque[j * MASQUE + i], 0);
  C.noter(300, -500, [[290, -510], [310, -510], [310, -490], [290, -490]], [], 2, 18, 4, [0.8, 0.4, 0.3], [0.9, 0.8, 0.7]); assert.equal(C.L.length, CHAMPS); assert.equal(C.L[10], j * MASQUE + i); assert.equal(C.L[8], 0xcc664d);
});
const carte = path.join(import.meta.dirname, '../client/public/lyon-osm.json');
test('vraie carte : nombre de pavés et aire', { skip: !fs.existsSync(carte) }, () => {
  const d = JSON.parse(fs.readFileSync(carte)); let n = 0, A = 0, V = 0; const t0 = performance.now(), k = 1 / (d.scale ?? 1); // (carte rangée à la moitié)
  for (const b of d.buildings) { const p = []; for (let i = 0; i < b.p.length; i += 2) p.push([b.p[i] * k, b.p[i + 1] * k]); if (p.length < 3) continue; const L = pavesDe(couture(p, [])); n += L.length; A += aire(L); let s = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; s += q[0] * r[1] - r[0] * q[1]; }); V += Math.abs(s / 2); for (const q of L) assert.ok(q[2] <= 255 && q[3] <= 127.5 && q.every(Number.isFinite)); }
  console.log(`${d.buildings.length} immeubles → ${n} pavés, aire × ${(A / V).toFixed(2)}, ${Math.round(performance.now() - t0)} ms`); assert.ok(n < 60000 && A / V > 0.9 && A / V < 1.3);
});
