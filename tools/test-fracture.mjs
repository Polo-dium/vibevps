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

import { typerLiens, sansAppuiPortee } from '../client/src/destruction/fracture.js';

test('solidité : un linteau trop long au-dessus d\'un trou tombe, le mur intact tient', () => {
  const m = fracturerMur({ w: 14, h: 4.2, taille: 0.55, seed: 11 });
  const cells = m.cellules.map((c) => ({ c: [c.cx, c.cy, 0], voisins: c.voisins, sol: c.sol, portee: 3 }));
  const liens = typerLiens(cells);
  const enPlace = cells.map(() => 1);
  assert.equal(sansAppuiPortee(cells, liens, enPlace).length, 0, 'le mur intact tient debout');
  // trou de 5 m de large sous la rangée du haut
  m.cellules.forEach((c, i) => { if (Math.abs(c.cx) < 2.5 && c.cy < 3.2) enPlace[i] = 0; });
  const chute = sansAppuiPortee(cells, liens, enPlace);
  assert.ok(chute.some((i) => Math.abs(cells[i].c[0]) < 0.6), 'le milieu du linteau tombe');
  for (const i of chute) assert.ok(Math.abs(cells[i].c[0]) < 2.5 + 3 * 0.9, 'les bords du trou restent');
  // l'ancien critère (simple chemin) le gardait debout
  assert.equal(sansAppui(m.cellules, enPlace).length, 0);
});
