import test from 'node:test';
import assert from 'node:assert/strict';
import { SURVIE, dansLeDos, volBouteille, parLaPorte, regardBarre } from '../shared/survie.js';
test('dans le dos : derrière seulement, à portée de main', () => {
  assert.equal(dansLeDos(0, 0, 0, 0, 1.2), true); // cap 0 = regard vers −z
  assert.equal(dansLeDos(0, 0, 0, 0, -1.2), false);
  assert.equal(dansLeDos(0, 0, 0, 1.2, 0), false);
  assert.equal(dansLeDos(0, 0, 0, 0, 3), false);
  assert.equal(dansLeDos(5, 5, Math.PI / 2, 6.2, 5), true); // regard vers −x
});
test('bouteille : tombe entre 12 et 25 m sur sol plat, ne traverse pas un mur mince', () => {
  const lancer = () => ({ x: 0, y: 1.6, z: 0, vx: SURVIE.jet * Math.cos(SURVIE.monte), vy: SURVIE.jet * Math.sin(SURVIE.monte), vz: 0 });
  let b = lancer(), q = null;
  for (let i = 0; i < 200 && !q; i++) q = volBouteille(b, 1 / 30, (x, y) => (y <= 0 ? 'sol' : null));
  assert.ok(b.x > 12 && b.x < 25, `${b.x}`);
  b = lancer(); q = null;
  for (let i = 0; i < 200 && !q; i++) q = volBouteille(b, 1 / 10, (x, y) => (y <= 0 ? 'sol' : x > 6 && x < 6.25 ? 'mur' : null));
  assert.equal(q, 'mur');
});
const R = { x: 10, z: 0, nx: 1, nz: 0, w: 4, n: 6, dedans: (x) => x < 10 };
test('porte : même côté = rien ; sinon le seuil de son côté, puis la traversée', () => {
  assert.equal(parLaPorte(R, 20, 3, 15, 0), null);
  const g = parLaPorte(R, 20, 3, 5, 0);
  assert.ok(Math.abs(g.x - 11.3) < 1e-9 && Math.abs(g.z) < 0.61 && g.ox < 9 && !g.seuil);
  assert.ok(Math.sign(g.z) === 1, 'il garde son côté de la porte');
  assert.equal(parLaPorte(R, 11.3, 0.6, 5, 0).seuil, true);
  assert.equal(g.sx, -1); // il entre
  assert.equal(parLaPorte(R, 5, 0, 20, 0).sx, 1); // il ressort
});
test('regard : quatre planches cachent la porte, pas trois ; à côté de la porte rien ne change', () => {
  assert.equal(regardBarre(R, 15, 0, 5, 0), true);
  assert.equal(regardBarre({ ...R, n: 3 }, 15, 0, 5, 0), false);
  assert.equal(regardBarre(R, 15, 8, 5, 8), false);
  assert.equal(regardBarre(R, 15, 0, 12, 0), false);
});
