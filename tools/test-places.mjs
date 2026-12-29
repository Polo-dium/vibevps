// Place d'un bouton tactile qu'un autre recouvre — node --test tools/test-places.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeLibre } from '../client/src/ui/places.js';
test('personne dessus : il ne bouge pas', () => assert.deepEqual(placeLibre({ x: 500, y: 50, d: 60 }, [{ x: 600, y: 50, d: 60 }], 1000, 500), { x: 500, y: 50 }));
test('sous le menu ☰ : il glisse à côté, dans l’écran, sans toucher personne', () => {
  const autres = [{ x: 960, y: 50, d: 74 }, { x: 960, y: 150, d: 100 }], b = { x: 960, y: 50, d: 74 }, q = placeLibre(b, autres, 1000, 500);
  for (const o of autres) assert.ok(Math.hypot(o.x - q.x, o.y - q.y) >= (o.d + b.d) / 2 + 6); assert.ok(q.x > 37 && q.x < 963 && q.y > 37 && Math.hypot(q.x - b.x, q.y - b.y) < 110);
});
test('écran plein : il reste où il est', () => assert.deepEqual(placeLibre({ x: 50, y: 50, d: 80 }, [{ x: 50, y: 50, d: 400 }], 100, 100), { x: 50, y: 50 }));
