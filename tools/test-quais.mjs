// Quais rendus à la terre sous les rues (world/quaisRues.js) et La Choulans fermée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rendreQuais } from '../client/src/world/quaisRues.js';
import { avancerCaisse } from '../client/src/player/carCollide.js';

const masque = () => { // eau pour x < 0
  const n = 50, res = 4, bound = 100, grid = new Uint8Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n / 2; c++) grid[r * n + c] = 1;
  return { n, res, bound, grid, eau: (x, z) => grid[Math.floor((z + bound) / res) * n + Math.floor((x + bound) / res)] === 1 };
};
test('la rue de quai retrouve un sol sur toute sa largeur, le fleuve reste', () => {
  const m = masque();
  rendreQuais(m, [{ w: 8, rw: 12, p: [1, -90, 1, 90] }]);
  for (let z = -80; z < 80; z += 5) { for (let x = -7; x < 8; x++) assert.ok(!m.eau(x, z)); assert.ok(m.eau(-20, z)); }
});
test('un pont ne comble pas le fleuve, ni une rue loin de la rive', () => {
  const m = masque(), avant = m.grid.slice();
  rendreQuais(m, [{ w: 8, rw: 10, p: [-90, 0, -2, 0] }], [{ cx: -50, cz: 0, ax: 1, az: 0, half: 52, wide: 6 }]);
  assert.deepEqual(m.grid, avant);
  rendreQuais(m, [{ w: 8, rw: 10, p: [-70, -80, -70, 80] }]);
  assert.deepEqual(m.grid, avant);
});
test('une voiture garée ne pousse pas la caisse par-dessus le parapet', () => {
  const eau = (x) => x < 0, garee = { obb: [2.4, -6, 0, 2.15, 0.9], car: true, minX: 1.5, maxX: 3.3, minZ: -8.15, maxZ: -3.85, minY: 0, maxY: 1.5 };
  const v = { heading: 0.05, vx: -0.8, vz: -16, speed: 16, steer: 0, yawRate: 0 }, pos = { x: 1.2, y: 0, z: 0 };
  for (let i = 0; i < 90; i++) { avancerCaisse(v, 1 / 60, pos, [garee], eau); assert.ok(!eau(pos.x), `dans l'eau à ${i}`); }
});
