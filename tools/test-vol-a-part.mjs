// node --test tools/test-vol-a-part.mjs — le pilote automatique qui garde l'avion en l'air pendant que Lyon se construit (client/src/vol/pilote.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { ambiance, pas, TOUR } from '../client/src/vol/pilote.js';
const voler = (e, s, dt = 1 / 30, sol = () => 0, voir = () => {}) => { for (let t = 0; t < s; t += dt) { pas(e, dt, sol(e.p[0], e.p[2])); voir(e, t); } return e; };
test('vers Lyon, à la même hauteur, ailes à plat', () => {
  const e = voler({ p: [42000, 3600, -3000], cap: Math.PI / 2, tang: 0.1, roul: 0.9, v: 280 }, 40), d = Math.hypot(e.p[0], e.p[2]);
  assert.ok(d < 32500 && d > 30000, `à ${d} m`); assert.ok(Math.abs(e.p[1] - 3600) < 250); assert.ok(Math.abs(e.roul) < 0.1);
});
test('même parti sur le dos ou dans l’autre sens, il se remet droit sans toucher le sol', () => {
  for (const e0 of [{ cap: -1.2, tang: -0.7, roul: 3 }, { cap: 1.5, tang: -0.9, roul: 0 }, { cap: 3, tang: 1.2, roul: -2.5 }]) { let bas = 1e9; const e = voler({ p: [45000, 2500, 8000], v: 320, ...e0 }, 90, 1 / 30, () => 900, (q) => { bas = Math.min(bas, q.p[1]); }); assert.ok(bas > 1000, `au plus bas ${bas}`); assert.ok(Math.abs(e.tang) < 0.35 && Math.abs(e.roul) < 1); assert.ok(e.p.every(Number.isFinite)); }
});
test('Lyon pas prêt : il tourne autour, jamais au-dessus des toits', () => {
  for (const v of [180, 300, 480]) { let pres = 1e9, loin = 0; voler({ p: [38000, 3600, -3000], cap: Math.PI / 2, tang: 0, roul: 0, v }, 1500, 1 / 30, undefined, (e, t) => { const d = Math.hypot(e.p[0], e.p[2]); pres = Math.min(pres, d); if (t > 400) loin = Math.max(loin, d); }); assert.ok(pres > TOUR * 0.72, `${v} m/s : passé à ${pres | 0} m`); assert.ok(loin < TOUR * 1.6, `${v} m/s : parti à ${loin | 0} m`); }
});
test('une montagne devant : il passe au-dessus', () => { let marge = 1e9; const relief = (x) => (x < 60000 && x > 52000 ? 2600 : 600); voler({ p: [70000, 1500, 0], cap: Math.PI / 2, tang: 0, roul: 0, v: 280 }, 60, 1 / 30, (x) => Math.max(relief(x), relief(x - 1500), relief(x - 3500), relief(x - 6000)), (e) => { marge = Math.min(marge, e.p[1] - relief(e.p[0])); }); assert.ok(marge > 120, `${marge | 0} m`); });
test('l’ambiance passe d’un relevé à l’autre sans marche', () => { const L = [{ date: 0, haut: [0, 0, 1], i: [1] }, { date: 10, haut: [1, 0, 0], i: [3] }]; assert.deepEqual(ambiance(L, 5), { date: 5, haut: [0.5, 0, 0.5], i: [2] }); assert.deepEqual(ambiance(L, 99).i, [3]); assert.deepEqual(ambiance(L, -5).i, [1]); });
