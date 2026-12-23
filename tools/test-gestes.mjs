import test from 'node:test';
import assert from 'node:assert/strict';
import { COL, POMPE, ROQ, mainRoquette, pompeRecul, roquetteEcart, roquetteVisible, tubeLeve } from '../client/src/player/gestes.js';

test('pompe : au repos, ramenée à fond, reposée, avant le coup suivant', () => {
  assert.equal(pompeRecul(0), 0);
  let max = 0;
  for (let t = 0; t < 1; t += 0.005) max = Math.max(max, pompeRecul(t));
  assert.ok(max > 0.99);
  assert.equal(pompeRecul(POMPE.attente + POMPE.duree), 0);
  assert.ok(POMPE.attente + POMPE.duree < 0.95 * 0.77); // cadence la plus rapide (pot de Mâcon)
});

test('roquette : apportée, enfilée dans l’axe, jamais de saut ; la main la tient', () => {
  const g = { pos: [0.02, -0.018, -0.32], rot: [0, 0, 0], tient: { axe: [0, 1, 0], dos: [-1, 0, 0] } };
  let av = null;
  for (let p = 0; p <= 1; p += 0.005) {
    const e = roquetteEcart(p, [0, 0, 0]), m = mainRoquette(g, p);
    if (p >= ROQ.prise && p <= ROQ.lache) m.pos.forEach((v, j) => assert.ok(Math.abs(v - COL[j] - e[j]) < 1e-9));
    if (p > ROQ.enfile && p < ROQ.calee) assert.ok(Math.abs(e[0]) + Math.abs(e[1]) < 1e-9 && e[2] <= 0);
    if (av) m.pos.forEach((v, j) => assert.ok(Math.abs(v - av[j]) < 0.05, `saut à ${p}`));
    av = [...m.pos];
  }
  assert.ok(roquetteVisible(-1) && !roquetteVisible(0.1) && roquetteVisible(0.5));
  assert.ok(Math.abs(tubeLeve(1).pitch) < 1e-9);
});
