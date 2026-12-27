// node --test tools/test-cinema.mjs — tirage des plans et champ de la caméra cinéma (client/src/world/cinema.js)
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location ??= { search: '', host: 'x' }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const { champ, tirage, PLANS } = await import('../client/src/world/cinema.js');
test('tous les plans passent avant de revenir, jamais deux fois de suite', () => { for (const g of Object.keys(PLANS)) { const n = Object.keys(PLANS[g]), t = tirage(n); let der = null; for (let k = 0; k < 40; k++) { const vus = new Set(); for (let i = 0; i < n.length; i++) { const x = t(); assert.notEqual(x, der); vus.add(der = x); } assert.equal(vus.size, n.length); } } });
test('le champ se resserre avec la distance, dans ses bornes', () => { let a = 99; for (const d of [5, 20, 80, 300, 2000]) { const f = champ(15, d, 0.4, 9, 58); assert.ok(f <= a && f >= 9 && f <= 58); a = f; } assert.equal(champ(15, 5000, 0.4, 9, 58), 9); });
test('chaque plan dure de 4 à 9 s', () => { for (const g of Object.values(PLANS)) for (const p of Object.values(g)) assert.ok(p.d >= 4 && p.d <= 9 && typeof p.pose === 'function'); });
