import test from 'node:test';
import assert from 'node:assert/strict';
import { boiteHyper, tours } from '../client/src/player/boite.js';
test('sept rapports, le régime retombe au passage et ne dépasse jamais le rupteur', () => {
  let avant = boiteHyper(0), chutes = 0;
  for (let k = 0; k <= 1; k += 0.002) {
    const b = boiteHyper(k, 1);
    assert.ok(b.regime >= 0 && b.regime <= 1 && b.rapport >= avant.rapport);
    if (b.rapport > avant.rapport) { chutes++; if (b.rapport > 1) assert.ok(b.regime < avant.regime); }
    avant = b;
  }
  assert.equal(avant.rapport, 7); assert.equal(chutes, 6);
});
test('à l’arrêt : ralenti, et le pied droit fait monter le régime', () => {
  assert.equal(tours(boiteHyper(0).regime), 900);
  assert.ok(boiteHyper(0, 1).regime > 0.3);
});
