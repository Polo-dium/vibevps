// node --test tools/test-cinema.mjs — tirage des plans et champ de la caméra cinéma (client/src/world/cinema.js)
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location ??= { search: '', host: 'x' }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { champ, tirage, entendu, PLANS } = await import('../client/src/world/cinema.js');
test('tous les plans passent avant de revenir, jamais deux fois de suite', () => { for (const g of Object.keys(PLANS)) { const n = Object.keys(PLANS[g]), t = tirage(n); let der = null; for (let k = 0; k < 40; k++) { const vus = new Set(); for (let i = 0; i < n.length; i++) { const x = t(); assert.notEqual(x, der); vus.add(der = x); } assert.equal(vus.size, n.length); } } });
test('le champ se resserre avec la distance, dans ses bornes', () => { let a = 99; for (const d of [5, 20, 80, 300, 2000]) { const f = champ(15, d, 0.4, 9, 58); assert.ok(f <= a && f >= 9 && f <= 58); a = f; } assert.equal(champ(15, 5000, 0.4, 9, 58), 9); });
test('chaque plan dure de 4 à 9 s, l’avion qui arrive de loin 14 s', () => { for (const g of Object.values(PLANS)) for (const p of Object.values(g)) assert.ok(p.d >= 4 && p.d <= (p.loin ? 15 : 9) && typeof p.pose === 'function'); });
test('le son met son temps : subsonique entendu en approche, supersonique muet jusqu’après le passage', () => {
  const voir = (v) => { const H = [], p = { x: 0, y: 0, z: 25 }; let premier = null; for (let t = 0; t <= 14; t += 1 / 60) { H.push(t, (t - 6.5) * v, 0, 0); if (t > 3 && premier === null && entendu(H, t, p) !== null) premier = t; } return premier; };
  assert.ok(voir(200) < 6.4); const M = voir(500); assert.ok(M > 6.5 && M < 6.7, `${M}`); // (cône : passage + z/c·√(1 − 1/M²))
  assert.equal(entendu([], 1, { x: 0, y: 0, z: 0 }), null);
});
