// Aérodrome de Bron : repères et données — node --test tools/test-bron.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as B from '../shared/bron.js';
const J = JSON.parse(fs.readFileSync(new URL('../client/public/bron/bron.json', import.meta.url)));
const dans = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
test('repère de la piste : aller et retour', () => { for (const [u, v] of [[0, 0], [900, -300], [1700, 80]]) { const [a, b] = B.local(...B.monde(u, v)); assert.ok(Math.hypot(a - u, b - v) < 0.05); } });
test('toute la piste est revêtue, et plate', () => { for (let u = 5; u < B.PISTE.L - 5; u += 20) for (const v of [-18, 0, 18]) { const [x, z] = B.monde(u, v); assert.ok(J.piste.some(([p, ...t]) => dans(x, z, p) && !t.some((h) => dans(x, z, h))), `herbe à ${u} ${v}`); assert.equal(B.champ(x, z), 1); } });
test('avions et arrivée sur le bitume, jamais dans un mur', () => { for (const [n, [x, z]] of Object.entries(B.PLACES)) { assert.ok(B.dansCloture(x, z), n); if (n !== 'tour') assert.ok(!J.batis.some((b) => dans(x, z, b[5])), `${n} dans un bâtiment`); if (/plane|mirage|tigre/.test(n)) assert.ok(J.piste.some(([p, ...t]) => dans(x, z, p) && !t.some((h) => dans(x, z, h))), `${n} sur l'herbe`); } });
test('le Rafale a la place d’ouvrir ses ailes', () => { const [x, z] = B.PLACES.mirage; for (const k of ['plane-0', 'plane-1', 'plane-2']) assert.ok(Math.hypot(x - B.PLACES[k][0], z - B.PLACES[k][1]) > 14); });
test('clôture : on reste dedans, un passant de Lyon n’est pas attrapé', () => { const [x, z] = B.monde(700, 260), q = B.borner(x, z); assert.ok(B.dansCloture(...q)); assert.equal(B.borner(3400, 500), null); });
test('caps : le nez regarde la piste', () => { const c = B.CAP.est, [u, v] = [-Math.sin(c), -Math.cos(c)]; assert.ok(u * B.AXE[1] - v * B.AXE[0] > 0.99); });
