import test from 'node:test';
import assert from 'node:assert/strict';
import { definitionTenable, limiteGpu } from '../client/src/render/definition.js';
test('relevé de la tablette du 22/12 : fluide en trois pas au plus (~12 s, contre près d’une minute)', () => {
  for (const [ms, fixe] of [[24.5, 12], [35.1, 14]]) { // image à définition 1, part qui ne dépend pas des pixels
    const image = (r) => fixe + (ms - fixe) * r * r;
    let r = 1, pas = 0;
    while (1000 / image(r) < 45 && pas < 9) { assert.ok(limiteGpu(1000 / image(r), 11.5) || r <= 0.6); const n = definitionTenable(r, 1000 / image(r)); assert.ok(n < r || r <= 0.6); if (n === r) break; r = n; pas++; }
    assert.ok(pas <= 3, `${pas} pas`); assert.ok(1000 / image(r) >= 45, `${(1000 / image(r)).toFixed(0)} i/s à ${r.toFixed(2)}`); assert.ok(r >= 0.6);
  }
});
test('processeur en cause : on ne touche pas à la définition ; jamais sous le plancher', () => {
  assert.equal(limiteGpu(40, 23), false); assert.equal(definitionTenable(0.62, 12), 0.6);
});
