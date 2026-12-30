import test from 'node:test'; import assert from 'node:assert/strict';
import { ecart, choisir } from '../client/src/world/caps.js'; import { teinte, ombre, km } from '../client/src/ui/carteAlpes.js'; import { REPERES } from '../shared/reperesAlpes.js'; import { lieu, X0, X1, Z0, Z1 } from '../shared/alpes.js';
const D = Math.PI / 180;
test('écart à la boussole : à droite positif, à gauche négatif, derrière des deux côtés', () => {
  assert.ok(Math.abs(ecart(0, -100, 0)) < 1e-9, 'nord, face au nord'); assert.ok(Math.abs(ecart(100, 0, 0) - 90 * D) < 1e-9, 'l’est est à droite'); assert.ok(Math.abs(ecart(-100, 0, 0) + 90 * D) < 1e-9, 'l’ouest à gauche');
  assert.ok(Math.abs(ecart(100, 0, -90 * D)) < 1e-9, 'face à l’est'); assert.ok(Math.abs(Math.abs(ecart(-100, 0, -90 * D)) - Math.PI) < 1e-9, 'Lyon dans le dos');
});
test('repères : la destination d’abord, pas de doublon, rien quand on y est', () => {
  const F = [{ cle: 'lyon', nom: 'Lyon', x: 0, z: 0 }, { cle: 'chamonix', nom: 'Chamonix', x: 158000, z: -18000 }], p = { x: 70000, z: 0 };
  assert.deepEqual(choisir(p, null, F).map((q) => q.cle), ['lyon', 'chamonix']); assert.deepEqual(choisir(p, { x: 0, z: 0, label: 'Lyon' }, F).map((q) => q.cle), ['but', 'chamonix']); assert.deepEqual(choisir({ x: 3000, z: 0 }, null, F).map((q) => q.cle), ['chamonix']);
});
test('carte : versant au soleil plus clair, sommets plus clairs, distances lisibles, lieux dans la carte', () => {
  assert.ok(ombre(1, 1) > ombre(0, 0) && ombre(0, 0) > ombre(-1, -1)); assert.ok(teinte(4500, 0)[0] > teinte(900, 900)[0]); assert.equal(km(158800), '159 km'); assert.equal(km(1234), '1.2 km'); assert.equal(km(80.4), '80 m');
  for (const [n, a, o] of REPERES) { if (n === 'Cervin') continue; const [x, z] = lieu(a, o); assert.ok(x > X0 && x < X1 && z > Z0 && z < Z1, n); }
});
