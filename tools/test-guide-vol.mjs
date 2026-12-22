import test from 'node:test';
import assert from 'node:assert/strict';
import { creerBascule, texteVol, arrive } from '../client/src/world/guideVol.js';

// joue une suite [vol, hauteur, secondes] au pas de 0,2 s ; rend les bascules
function jouer(b, suite) {
  const t = [];
  for (const [vol, h, s] of suite) for (let k = 0; k < Math.round(s / 0.2); k++) if (b.maj(vol, h, 0.2)) t.push(b.aerien);
  return t;
}
test('décollage puis atterrissage : une bascule de chaque côté', () => {
  assert.deepEqual(jouer(creerBascule(), [[true, 0, 2], [true, 12, 5], [true, 1, 2]]), [true, false]);
});
test('un saut, un pont, un toit à pied ne basculent pas', () => {
  assert.deepEqual(jouer(creerBascule(), [[false, 1.9, 1], [false, 12, 10], [false, 0, 1]]), []);
});
test('un petit bond au jetpack ne bascule pas', () => {
  assert.deepEqual(jouer(creerBascule(), [[true, 6, 0.4], [true, 1, 1], [true, 6, 0.4], [true, 0, 1]]), []);
});
test('voler entre les deux seuils ne fait pas d’aller-retour', () => {
  const b = creerBascule();
  assert.deepEqual(jouer(b, [[true, 9, 2], [true, 3, 4], [true, 6, 2], [true, 2.5, 4]]), [true]);
  assert.deepEqual(jouer(b, [[true, 1, 0.2], [true, 4, 1]]), []); // rase-mottes
});
test('jetpack rangé en l’air : direct jusqu’au sol', () => {
  assert.deepEqual(jouer(creerBascule(), [[true, 40, 2], [false, 20, 2], [false, 0, 1]]), [true, false]);
});
test('textes et arrivée', () => {
  assert.equal(texteVol(1530, 90), '🕊 1.5 km');
  assert.equal(texteVol(120, 81), '120 m ↓ 80 m');
  assert.equal(texteVol(5, 90), '↓ 90 m');
  assert.equal(texteVol(120, -60), '120 m ↑ 60 m');
  assert.equal(texteVol(120, 4), '🕊 120 m');
  assert.equal(arrive(10, 80, true, 18), false);
  assert.equal(arrive(10, 12, true, 18), true);
  assert.equal(arrive(10, 80, false, 18), true);
});
