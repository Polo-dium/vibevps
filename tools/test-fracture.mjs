// Prototype de destruction : la fracture du mur couvre tout le mur, sans
// trou ni recouvrement, et le parcours d'appui fait tomber ce qui ne tient
// plus (node --test tools/test-fracture.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fracturerMur, sansAppui } from '../client/src/destruction/fracture.js';

test('les morceaux pavent le mur', () => {
  const m = fracturerMur({ w: 12, h: 4, taille: 0.5, seed: 7 });
  const s = m.cellules.reduce((a, c) => a + c.aire, 0);
  assert.ok(Math.abs(s - 48) < 1e-6, `aire ${s}`);
  assert.ok(m.cellules.length > 120 && m.cellules.length < 260, `n ${m.cellules.length}`);
  for (const c of m.cellules) assert.ok(c.aire > 0, 'sens direct');
  // tout le mur tient au sol
  assert.equal(sansAppui(m.cellules, m.cellules.map(() => 1)).length, 0);
  // même graine, même mur
  const m2 = fracturerMur({ w: 12, h: 4, taille: 0.5, seed: 7 });
  assert.deepEqual(m2.cellules.map((c) => c.cx), m.cellules.map((c) => c.cx));
});

test('un trou au pied fait tomber le pan au-dessus', () => {
  const m = fracturerMur({ w: 6, h: 3, taille: 0.5, seed: 3 });
  const enPlace = m.cellules.map(() => 1);
  // une bande verticale entière retirée à gauche et à droite d'un pan
  m.cellules.forEach((c, i) => { if (Math.abs(c.cx + 1) < 0.45 || Math.abs(c.cx - 1) < 0.45) enPlace[i] = 0; });
  // et le pied du pan
  m.cellules.forEach((c, i) => { if (Math.abs(c.cx) < 1 && c.cy < 0.8) enPlace[i] = 0; });
  const chute = sansAppui(m.cellules, enPlace);
  assert.ok(chute.length > 0);
  for (const i of chute) assert.ok(Math.abs(m.cellules[i].cx) < 1.2, 'seul le pan isolé tombe');
});
