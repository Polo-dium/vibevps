// node --test tools/test-ejection.mjs — trajectoire du siège éjectable (ejection.js) et du décor de la caméra cinéma
import test from 'node:test';
import assert from 'node:assert/strict';
import { pasSiege, TEMPS } from '../client/src/world/ejection.js';
const voler = (v0, haut, dt, y = 1000) => { const s = { p: [0, y, 0], v: [0, 0, -v0] }; let max = y, plus = 0; for (let t = 0; t < TEMPS.separation - TEMPS.depart; t += dt) { pasSiege(s, haut, t, dt); if (s.p[1] > max) { max = s.p[1]; plus = t; } } return { s, max, plus }; };
test('le siège monte d’une cinquantaine de mètres, à Mach 1 comme presque à l’arrêt', () => { for (const v of [20, 390]) { const { max } = voler(v, [0, 1, 0], 1 / 60); assert.ok(max > 1035 && max < 1110, `${max}`); } });
test('le vent puis le parachute de freinage le ralentissent', () => { const { s } = voler(390, [0, 1, 0], 1 / 60); assert.ok(Math.abs(s.v[2]) < 70, `${s.v[2]}`); assert.ok(Math.abs(s.v[2]) > 3); });
test('même trajectoire à 30 et à 120 images par seconde', () => { const a = voler(300, [0, 1, 0], 1 / 30), b = voler(300, [0, 1, 0], 1 / 120); assert.ok(Math.abs(a.s.p[1] - b.s.p[1]) < 6 && Math.abs(a.s.p[2] - b.s.p[2]) < 25, `${a.s.p} ${b.s.p}`); });
test('sur le dos, il part vers le bas', () => { const { s } = voler(200, [0, -1, 0], 1 / 60); assert.ok(s.p[1] < 940); });
