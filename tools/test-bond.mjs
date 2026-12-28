// Sauts enchaînés (client/src/player/bond.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { APRES, ELAN_MAX, GAIN, appuyer, avancer, creerBond, enSuspens, planer, sauter } from '../client/src/player/bond.js';
const DT = 1 / 60, C = 6.5, h = (v) => Math.hypot(v.x, v.z);
test('pousser de côté en l’air ne coûte jamais de vitesse, et courbe le saut', () => {
  const v = { x: 0, z: -C }; let yaw = 0; const v0 = h(v); for (let i = 0; i < 55; i++) { yaw -= 1.2 * DT; assert.ok(planer(v, yaw, 1, 0, C, DT)); assert.ok(h(v) >= v0 - 1e-9); } assert.ok(v.x > 1.5, `dévié ${v.x}`);
});
test('même sans tourner, l’élan reste', () => { const v = { x: 0, z: -8.3 }; for (let i = 0; i < 60; i++) planer(v, 0, -1, 0, C, DT); assert.ok(h(v) >= 8.29 && v.x < -1); });
test('sans pousser de côté : le saut ordinaire', () => { const v = { x: 0, z: -C }; assert.equal(planer(v, 1, 0, 1, C, DT), false); assert.equal(planer(v, 1, 0.3, 1, C, DT), false); assert.equal(v.x, 0); });
test('appui juste avant ou juste après l’impact : petit saut qui garde l’élan', () => {
  for (const [av, ap] of [[6, 0], [0, 4]]) { const B = creerBond(); for (let i = 0; i < 40; i++) avancer(B, DT, false); appuyer(B); for (let i = 0; i < av; i++) avancer(B, DT, false); if (ap) { B.appui = 9; for (let i = 0; i < ap; i++) avancer(B, DT, true); assert.ok(enSuspens(B)); appuyer(B); } const s = sauter(B, 7, C); assert.ok(s && s.vy < 1 && s.k >= 1 && s.k <= GAIN); }
});
test('trop tard, touche tenue ou presque à l’arrêt : saut ordinaire', () => { const B = creerBond(); avancer(B, DT, false); for (let t = 0; t < APRES + 0.05; t += DT) avancer(B, DT, true); appuyer(B); assert.equal(sauter(B, 7, C), null); const D = creerBond(); avancer(D, DT, false); assert.equal(sauter(D, 7, C), null); avancer(D, DT, false); appuyer(D); assert.equal(sauter(D, 1, C), null); });
test('on ne dépasse jamais le plafond, même en enchaînant cinquante sauts', () => {
  const v = { x: 0, z: -C }; let yaw = 0, B = creerBond(); for (let n = 0; n < 50; n++) { const c = n % 2 ? 1 : -1; for (let i = 0; i < 45; i++) { yaw -= c * 1.6 * DT; planer(v, yaw, c, 0, C, DT); avancer(B, DT, false); } appuyer(B); const s = sauter(B, h(v), C); v.x *= s.k; v.z *= s.k; assert.ok(h(v) <= C * ELAN_MAX + 1e-6); } assert.ok(h(v) > C * 1.4, `${h(v)}`);
});
