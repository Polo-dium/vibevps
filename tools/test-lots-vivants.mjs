import test from 'node:test'; import assert from 'node:assert/strict';
import { createPlages } from '../client/src/render/plages.js';
test('plages : jamais deux morceaux l’un sur l’autre, les trous se recollent', () => {
  let g = 7; const h = (n) => { g = (g * 1103515245 + 12345) & 0x7fffffff; return g % n; }, P = createPlages(5000), vivants = [], libre = () => 5000 - vivants.reduce((n, v) => n + v[1], 0);
  for (let t = 0; t < 4000; t++) {
    if (h(2) && vivants.length) { const [v] = vivants.splice(h(vivants.length), 1); P.rendre(...v); } else { const n = 1 + h(160), o = P.prendre(n); if (o >= 0) { assert.ok(o + n <= 5000); for (const [a, b] of vivants) assert.ok(o + n <= a || a + b <= o, 'chevauchement'); vivants.push([o, n]); } }
    assert.equal(P.libre, libre());
  }
  for (const v of vivants) P.rendre(...v); vivants.length = 0; assert.equal(P.trous, 1); assert.equal(P.prendre(5000), 0); assert.equal(P.prendre(1), -1);
  P.agrandir(6000); assert.equal(P.prendre(1000), 5000);
});
