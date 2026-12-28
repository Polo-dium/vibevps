// Acte II du fort, « La fleur qui chante » : règles pures.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AIRS, ECHOS, ENTEND, NOTES, SENT, UNITES, cadrans, echoA, echoSuivant, force, jouerNote, nouvellePartie, rythme } from '../client/src/world/fort/fleurRegles.js';
import { SCENES } from '../shared/fort-textes.js';

test('échos : chacun se tient une fois, dans l’ordre qu’on veut', () => {
  const [a, b] = ECHOS; assert.equal(echoA(a.x + ENTEND - 1, a.z, 0), a); assert.equal(echoA(a.x, a.z, a.bit), null); assert.equal(echoA(a.x + ENTEND + 5, a.z, 0), null);
  assert.equal(echoSuivant(b.x, b.z, 0), b); assert.equal(echoSuivant(b.x, b.z, b.bit), a); assert.equal(echoSuivant(0, 0, 3), null);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2 * ENTEND);
  assert.deepEqual([force(0), force(ENTEND), force(SENT)], [1, 1, 0]); assert.ok(force(700) > force(1200));
});
test('la fleur : trois airs de plus en plus longs, une faute reprend l’air du début', () => {
  assert.ok(AIRS.every((l, i) => l.every((n) => NOTES[n]) && (!i || l.length > AIRS[i - 1].length)));
  assert.ok(NOTES.every((n) => Math.abs(n.hz - 329.63) > 5), 'pas de mi'); assert.equal(new Set(NOTES.map((n) => n.forme)).size, 4);
  const J = nouvellePartie(); assert.equal(jouerNote(J, AIRS[0][0]), 'suite'); assert.equal(jouerNote(J, 1), 'faux'); assert.deepEqual([J.air, J.k, J.fautes], [0, 0, 1]);
  const dits = []; for (const l of AIRS) for (const n of l) dits.push(jouerNote(J, n)); assert.equal(dits.filter((d) => d === 'bon').length, 2); assert.equal(dits.at(-1), 'fini');
  assert.ok(rythme(0, 3)[1].t > rythme(0, 0)[1].t); assert.ok(rythme(2, 99).every((q) => q.d < 1));
});
test('cadrans fous : des conversions justes, jamais négatives', () => {
  for (let t = 0; t < 30; t += 1.3) { const c = cadrans(t, 1000, 250); assert.ok(c.alt > 0 && c.vit > 0 && UNITES.some((u) => u.alt[0] === c.uAlt)); }
  assert.equal(cadrans(0, 650, 0).alt, 1000); assert.equal(cadrans(0, -3, 0).alt, 0);
});
test('les scènes de l’acte II existent', () => {
  const src = fs.readFileSync(new URL('../client/src/world/fort/fleur.js', import.meta.url), 'utf8'), vues = new Set([...src.matchAll(/'(c_[a-z]+\d?(?:_libre)?)'/g)].map((m) => m[1]));
  for (const n of vues) assert.ok(SCENES[n], n);
  for (const n of Object.keys(SCENES).filter((k) => k.startsWith('c_'))) assert.ok(vues.has(n), `jamais jouée : ${n}`);
  assert.ok(SCENES.c_labo.some(([qui, fr]) => qui === 'coco' && /jamais dit que c’était normal/.test(fr)));
});
