import test from 'node:test'; import assert from 'node:assert/strict'; import { CHAR, stepChar } from '../client/src/player/charPhysics.js';
const rouler = (v, s, cmd) => { for (let i = 0; i < s * 60; i++) stepChar(v, 1 / 60, cmd); return v; }, neuf = () => ({ heading: 0, vx: 0, vz: 0 });
test('il part lourdement et plafonne à 72 km/h', () => { const v = neuf(); rouler(v, 1, { fwd: 1 }); assert.ok(v.speed > 3 && v.speed < 8, v.speed); rouler(v, 20, { fwd: 1 }); assert.ok(Math.abs(v.speed - CHAR.vmax) < 0.6, v.speed); assert.ok(v.vz < -19 && Math.abs(v.vx) < 1e-6); });
test('il pivote sur place, à gauche comme à droite', () => { const v = rouler(neuf(), 2, { steer: 1 }); assert.ok(v.heading < -1.2 && Math.hypot(v.vx, v.vz) < 0.01, v.heading); });
test('il freine court et recule lentement', () => { const v = neuf(); rouler(v, 20, { fwd: 1 }); rouler(v, 2.2, { fwd: -1 }); assert.ok(v.speed < 1, v.speed); rouler(v, 8, { fwd: -1 }); assert.ok(v.speed < -7 && v.speed > -9.6, v.speed); });
test('lâché, il s’arrête et tient la pente', () => { const v = neuf(); v.slopePitch = 0.25; rouler(v, 5, {}); assert.ok(Math.abs(v.speed) < 0.3); });
test('il grimpe 30 % sans caler', () => { const v = neuf(); v.slopePitch = 0.29; rouler(v, 8, { fwd: 1 }); assert.ok(v.speed > 8, v.speed); });
