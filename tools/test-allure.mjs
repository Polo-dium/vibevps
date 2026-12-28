import test from 'node:test'; import assert from 'node:assert/strict';
import { rapide, porteeSuivante, partDecor, PORTEE_MIN, PORTEE_MIN_VITE } from '../client/src/render/allure.js';
test('allure rapide : entrée et sortie décalées, jamais à pied', () => { assert.equal(rapide(false, 12, true), false); assert.equal(rapide(false, 15, true), true); assert.equal(rapide(true, 10, true), true); assert.equal(rapide(true, 8, true), false); assert.equal(rapide(true, 60, false), false); });
test('portée : descend quand le processeur peine, remonte lentement, bornée', () => {
  let k = 1; for (let i = 0; i < 20; i++) k = porteeSuivante(k, { cpuMs: 40, fps: 25, vite: false }); assert.equal(k, PORTEE_MIN);
  for (let i = 0; i < 20; i++) k = porteeSuivante(k, { cpuMs: 40, fps: 25, vite: true }); assert.equal(k, PORTEE_MIN_VITE);
  assert.equal(porteeSuivante(PORTEE_MIN_VITE, { cpuMs: 12, fps: 52, vite: false }), PORTEE_MIN);
  assert.ok(porteeSuivante(0.6, { cpuMs: 7, fps: 60, vite: false }) > 0.6); assert.equal(porteeSuivante(0.7, { cpuMs: 12, fps: 30, vite: false }), 0.7); // la carte graphique limite : la portée n'y peut rien
});
test('petit décor : plein à pied à portée pleine', () => { assert.equal(partDecor(1, false), 1); assert.ok(partDecor(0.42, true) >= 0.45); });
