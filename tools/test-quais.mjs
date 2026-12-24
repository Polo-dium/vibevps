// Quais rendus à la terre sous les rues (world/quaisRues.js) et La Choulans fermée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rendreQuais, rendreLitSec } from '../client/src/world/quaisRues.js';
import { indexRive, auMuret } from '../client/src/world/solQuai.js';
import { kiosques } from '../client/src/world/kiosques.js';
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
test('lit élargi à la main : ce que la carte ne dit pas être de l’eau redevient du quai', () => {
  const m = masque(); // eau dans le masque pour x < 0, rivière de la carte jusqu'à x = −20
  rendreLitSec(m, [[[-2000, -2000], [-20, -2000], [-20, 2000], [-2000, 2000]]], [{ cx: () => -60, half: 50 }]);
  for (let z = -90; z < 90; z += 7) { assert.ok(!m.eau(-10, z), `encore de l'eau en ${z}`); assert.ok(m.eau(-30, z)); }
});
test('distance au muret suivie pas à pas', () => {
  // terre côté x > 0 (perps vers +x)
  const pts = [], perps = []; for (let z = -100; z <= 100; z += 10) { pts.push([0, z]); perps.push([1, 0]); }
  const rive = indexRive([{ pts, perps, sgn: 1 }]), t = auMuret(rive, -3, 0, 1, 0);
  assert.ok(Math.abs(t - 3) < 0.1, `muret trouvé à ${t}`);
  assert.equal(auMuret(rive, -3, 0, -1, 0, 40), Infinity);
});
test('petit volume isolé sans mesure : un seul niveau ; ni cabanon collé, ni immeuble', () => {
  const carre = (x, z, c) => ({ p: [x, z, x + c, z, x + c, z + c, x, z + c] });
  const B = [carre(0, 0, 6), carre(100, 0, 20), carre(121, 2, 5), carre(200, 0, 7)];
  assert.deepEqual([...kiosques(B)], [0, 3]);
  assert.deepEqual([...kiosques(B, (b) => b === B[3])], [0]);
});
