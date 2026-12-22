// Écran du téléphone GPS : la carte tourne avec le regard (ui/miniGps.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { versEcran, echelle } from '../client/src/ui/miniGps.js';

const p = { x: 100, z: 50 };
const pres = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `${a} ≠ ${b}`));

test('ce qui est devant soi est en haut, ce qui est à droite est à droite', () => {
  for (const yaw of [0, 0.7, Math.PI / 2, 2.5, Math.PI, -1.2, 5]) {
    // mêmes conventions que les contrôles : avant = (−sin, −cos), droite = (cos, −sin)
    const av = [-Math.sin(yaw), -Math.cos(yaw)], dr = [Math.cos(yaw), -Math.sin(yaw)];
    pres(versEcran(p.x + av[0] * 30, p.z + av[1] * 30, p, yaw), [0, 30]);
    pres(versEcran(p.x + dr[0] * 12, p.z + dr[1] * 12, p, yaw), [12, 0]);
  }
});

test('l’échelle garde le trajet à l’écran, sans loupe ni ville entière', () => {
  const W = 300, H = 400;
  const k = echelle([[0, 200], [80, 260]], W, H);
  assert.ok(260 * k <= H * 0.6 + 1e-6 && 80 * k <= W * 0.42 + 1e-6);
  assert.equal(echelle([[0, 2]], W, H), 0.9);
  assert.equal(echelle([[0, 90000]], W, H), 0.09);
  assert.ok(echelle([[0, -300]], W, H) < echelle([[0, 300]], W, H), 'derrière soi, moins de place');
});
