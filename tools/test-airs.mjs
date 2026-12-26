// Lyon ↔ Monts d'Or en volant : même point de la vraie carte, seuils cohérents. node --test tools/test-airs.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRS, CARRE, DECALAGE, REGION, distanceCarre, etape, versLyon, versOr } from '../shared/airs.js';

const gps = (o, x, z) => [o[0] - z / 111320, o[1] + x / (111320 * Math.cos((o[0] * Math.PI) / 180))];
test('un point de Lyon garde sa place sur la vraie carte', () => {
  for (const [x, z] of [[-1030, -4490], [-1500, -4300], [1200, -5000]]) {
    const [a, , b] = versOr([x, 0, z]), A = gps([45.7578, 4.832], x, z), B = gps([45.8385, 4.799], a, b);
    const m = Math.hypot((A[0] - B[0]) * 111320, (A[1] - B[1]) * 77600);
    assert.ok(m < 45, `${m.toFixed(0)} m d'écart`);
  }
});
test('aller puis retour : on revient au même endroit', () => {
  const p = [-1030, 220, -4490], q = versLyon(versOr(p));
  p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-9));
});
test('après un passage, on n’est pas aussitôt renvoyé d’où l’on vient', () => {
  for (const x of [-6000, -1030, 1500]) {
    const [a, , b] = versOr([x, 200, -AIRS.lyon.passe - 5]);
    assert.ok(etape('montsdor', a, b) < 3 || b > 0); // en allant vers le nord, z diminue : on s'éloigne du seuil
    const [c, , d] = versLyon([x + DECALAGE.x, 400, AIRS.montsdor.passe + 5]);
    assert.ok(etape('lyon', c, d) >= 1, 'on arrive au nord de Lyon, pas au milieu');
    assert.ok(d > -4600 && d < -3500);
  }
});
test('on ne prépare rien au-dessus du centre de Lyon', () => {
  assert.equal(etape('lyon', 0, 0), 0); assert.equal(etape('lyon', 0, 3000), 0); assert.equal(etape('lyon', 3000, -4600), 0);
  assert.equal(etape('lyon', -1000, -2400), 2); assert.equal(etape('lyon', -1000, -4300), 3);
});
test('le carré des Monts d’Or, vu de Lyon', () => {
  const [x, , z] = versLyon([0, 0, 0]);
  assert.equal(distanceCarre(x, z), 0); assert.ok(distanceCarre(0, 0) > 3500);
  assert.ok(REGION.x0 < CARRE.x0 && REGION.x1 > CARRE.x1 && REGION.z0 < CARRE.z0);
});
