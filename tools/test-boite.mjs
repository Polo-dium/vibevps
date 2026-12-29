// node --test tools/test-boite.mjs — boîte noire (client/src/boiteNoire.js) : causes et rapport
import test from 'node:test';
import assert from 'node:assert/strict';
import { causeDe, resumer, seuilFige } from '../client/src/boiteNoire.js';
const f = (o) => ({ h: '20:00:00', e: 'Rafale', m: 'Lyon', x: 1, z: 2, v: 900, a: 300, ms: 200, js: 10, parts: {}, gpu: [0, 0, 0], ...o });
test('une image figée dit d’où elle vient', () => {
  assert.match(causeDe(f({ js: 180, parts: { 'animations du monde': 170 }, upd: [['#12 Herbe [x]', 150]] })), /#12 Herbe/);
  assert.match(causeDe(f({ js: 180, parts: { 'envoi du rendu': 170 }, gpu: [6, 0, 0] })), /shaders/);
  assert.match(causeDe(f({ js: 180, parts: { 'envoi du rendu': 170 }, gpu: [0, 40, 2] })), /envoyé à la carte/);
  assert.match(causeDe(f({ page: 190 })), /page suivante/);
  assert.match(causeDe(f({ tas: -300 })), /mémoire/);
  assert.match(causeDe(f({})), /hors du jeu/);
});
test('le rapport regroupe par engin, liste les pires et signale une page morte', () => {
  const t = (e, n, k = 0) => ({ h: '20:00:00', e, m: 'Lyon', x: 0, z: 0, v: 0, a: 0, s: 10, n, p: 30, x2: 0, j: 8, f: k, x: 200 });
  const L = resumer({ tranches: [t('à pied', 600), t('Rafale', 300, 2), t('Rafale', 280, 1)], figees: [f({}), f({ ms: 900, js: 800, parts: { 'tri du décor': 790 } })], coupures: [f({ tas: 1800 })] }).join('\n');
  assert.match(L, /Rafale · Lyon : 29 i\/s sur 20 s/); assert.match(L, /900 ms/); assert.match(L, /sans prévenir/); assert.match(L, /60 /);
  assert.equal(resumer({}).length, 1);
});
test('seuil : trois images à 60 i/s, plus haut quand le jeu est lent', () => { assert.equal(seuilFige(16), 70); assert.ok(seuilFige(50) > 120); });
test('le vol à part laisse son relevé', () => { const L = resumer({ tranches: [{ h: '1', e: 'a', m: 'b', s: 10, n: 300, f: 0, p: 30, j: 8, x: 40 }], vols: [{ h: '21:00:00', s: 40, n: 2000, pire: 210, lentes: 3, perdu: 0.4 }] }).join('\n'); assert.match(L, /40 s, 50 i\/s, pire image 210 ms, 3 au-delà/); });
