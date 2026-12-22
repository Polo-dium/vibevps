import test from 'node:test';
import assert from 'node:assert/strict';
import { quantile, moyenneTaillee, gainDe, verdict } from '../client/src/bancPerfs.js';
test('moyenne taillée : images à cheval sur deux rafraîchissements, pics ignorés', () => {
  const a = [...Array(20).fill(16), ...Array(20).fill(32), 400];
  assert.ok(Math.abs(moyenneTaillee(a) - 24) < 1.2);
  assert.equal(quantile([1, 2, 3], 0.5), 2);
});
test('gain : la chauffe (références qui montent) ne compte pas comme un gain', () => {
  assert.ok(Math.abs(gainDe(30, 36, 0.5, 33, 1)) < 1e-9);
  assert.equal(gainDe(80, 80, 0.5, 60, 4), 5);
});
test('verdict : écran, processeur, pixels, décor', () => {
  const v = (image, cpu, def) => verdict({ image, cpu, plafond: 1000 / 60, gains: [{ id: 'definition', ms: def }] });
  assert.match(v(16.9, 9, 0), /Fluide/);
  assert.match(v(33, 28, 1), /PROCESSEUR/);
  assert.match(v(33, 10, 15), /PIXELS/);
  assert.match(v(33, 10, 2), /DÉCOR/);
});
