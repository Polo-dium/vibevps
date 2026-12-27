// node --test tools/test-helico.mjs — vol de l'hélicoptère (client/src/player/volHelico.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { pasHelico, TIGRE } from '../client/src/player/volHelico.js';
const neuf = (h = 100) => ({ v: { heading: 0.7, rotor: 1 }, w: { x: 0, y: 0, z: 0 }, p: { x: 0, y: h, z: 0 } }), rien = { collectif: 0, lacet: 0, tangage: 0, roulis: 0 };
const voler = (e, cmd, t, dt = 1 / 60) => { for (let i = 0; i < t / dt; i++) { pasHelico(e.v, e.w, { ...rien, ...cmd }, dt, e.p.y); for (const k of 'xyz') e.p[k] += e.w[k] * dt; if (e.p.y < 0) { e.p.y = 0; e.w.y = 0; } } return e; };
test('mains lâchées : il tient sa place et son altitude', () => { const e = voler(neuf(), {}, 20); assert.ok(Math.hypot(e.p.x, e.p.z) < 0.1 && Math.abs(e.p.y - 100) < 0.1); });
test('nez en bas : il avance devant lui, jusqu’à ~290 km/h, puis s’arrête seul', () => { const e = voler(neuf(), { tangage: -1 }, 60); assert.ok(e.v.speed > 74 && e.v.speed < 90, `${e.v.speed}`); assert.ok(-e.p.x * Math.sin(0.7) - e.p.z * Math.cos(0.7) > 2000); voler(e, {}, 18); assert.ok(e.v.speed < 3, `${e.v.speed}`); });
test('monter, descendre, se poser en douceur', () => { const e = voler(neuf(0), { collectif: 1 }, 6); assert.ok(e.p.y > 45); let vz = 0; for (let i = 0; i < 3000 && e.p.y > 0; i++) { voler(e, { collectif: -1 }, 1 / 60); if (e.p.y > 0) vz = e.w.y; } assert.ok(e.p.y === 0 && vz > -2.4, `${vz}`); });
test('rotor à l’arrêt : il ne décolle pas avant d’avoir pris ses tours', () => { const e = neuf(0); e.v.rotor = 0; voler(e, { collectif: 1 }, 2); assert.equal(e.p.y, 0); voler(e, { collectif: 1 }, 4); assert.ok(e.p.y > 5); });
test('penché à droite en avançant : il tourne à droite sans glisser', () => { const e = voler(neuf(), { tangage: -0.8 }, 15), c = e.v.heading; voler(e, { tangage: -0.8, roulis: 0.7 }, 3); assert.ok(e.v.heading < c - 0.6, `${e.v.heading - c}`); assert.ok(Math.abs(e.v.speed - Math.abs(e.v.avance)) < 3); });
test('pareil à 30 et 120 images par seconde', () => { const a = voler(neuf(), { tangage: -1, roulis: 0.4 }, 8, 1 / 30), b = voler(neuf(), { tangage: -1, roulis: 0.4 }, 8, 1 / 120); assert.ok(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 12, `${Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)}`); });
test('plafond et vitesses plausibles', () => assert.ok(TIGRE.plafond === 4000 && TIGRE.vmax < 90));
