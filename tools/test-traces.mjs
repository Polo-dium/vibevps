import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { creerTraces } from '../client/src/world/tracesPneus.js';

const pente = (x, z) => 0.12 * x - 0.05 * z;
const monde = () => ({ scene: new THREE.Scene(), terrainHeight: pente });

test('dérapage : ruban continu, bord à bord, posé sur le sol', () => {
  for (const fps of [20, 60, 120]) {
    const c = monde(), T = creerTraces(c), dt = 1 / fps, V = 16;
    for (let t = 0; t < 3; t += dt) { T.maj(dt); const a = t * V / 14, x = Math.cos(a) * 14, z = Math.sin(a) * 14; T.marquer(2, x, pente(x, z), z, 0.8, -a + 0.5); }
    const n = T.tete; assert.ok(n > 60, `${n} tronçons`);
    for (let i = 1; i < n; i++) for (let k = 0; k < 6; k++) assert.equal(T.pos[i * 12 + k], T.pos[(i - 1) * 12 + 6 + k], `jour au tronçon ${i} (${fps} i/s)`);
    let long = 0; for (let i = 0; i < n; i++) {
      long += Math.hypot(T.pos[i * 12] - T.pos[i * 12 + 6], T.pos[i * 12 + 2] - T.pos[i * 12 + 8]);
      for (let k = 0; k < 4; k++) { const [x, y, z] = T.pos.slice(i * 12 + k * 3, i * 12 + k * 3 + 3), h = y - pente(x, z); assert.ok(h > 0.02 && h < 0.04, `hauteur ${h}`); }
    }
    assert.ok(Math.abs(long - 48) < 3, `longueur ${long}`);
  }
});
test('la trace naît et finit en fondu, une téléportation la coupe', () => {
  const c = monde(), T = creerTraces(c);
  for (let i = 0; i < 20; i++) T.marquer(0, i * 0.5, pente(i * 0.5, 0), 0, 1, Math.PI / 2);
  assert.equal(T.info[1], 0); const n = T.tete; T.lever(0); assert.equal(T.tete, n + 1); assert.equal(T.info[n * 12 + 7], 0); assert.ok(!T.pose(0));
  T.marquer(0, 0, 0, 0, 1, 0); T.marquer(0, 300, 36, 0, 1, 0); assert.equal(T.tete, n + 1);
});
