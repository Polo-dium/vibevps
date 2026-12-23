import test from 'node:test';
import assert from 'node:assert/strict';
import { creerCorps, frapper, avancer, creerChute, avancerChute, SORTES } from '../client/src/world/casseCorps.js';

const plat = { y: 0, gx: 0, gz: 0 };
const lancer = (demi, y, dv, { fps = 60, sol = plat, mur, en } = {}) => {
  let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647;
  const c = creerCorps(demi, [0, y, 0]);
  frapper(c, en ?? [0, 0.4, -demi[2]], dv, h);
  let haut = 0, bas = 9;
  let t = 0;
  for (; t < 12 && !c.dort; t += 1 / fps) { avancer(c, 1 / fps, sol, mur); haut = Math.max(haut, c.p[1]); bas = Math.min(bas, c.p[1]); assert.ok([...c.p, ...c.q, ...c.v, ...c.w].every(Number.isFinite)); }
  return { c, t, haut, bas };
};
test('une chaise percutée vole, retombe et s’endort au sol', () => {
  for (const fps of [20, 60, 120]) {
    const { c, t, haut } = lancer([0.22, 0.35, 0.22], 0.35, [0, 4, 15], { fps });
    assert.ok(c.dort && t < 9, `${fps} i/s : encore réveillée`);
    assert.ok(haut > 0.7 && haut < 4, `${haut}`);
    assert.ok(c.p[2] > 3 && c.p[2] < 35, `${c.p[2]}`);
    assert.ok(c.p[1] > 0.1 && c.p[1] < 0.5, `couchée à ${c.p[1]}`);
  }
});
test('un panneau de 2,85 m finit couché', () => {
  const { c } = lancer([0.3, 1.42, 0.05], 1.42, [0, 1, 9], { en: [0, 0.4, 0] });
  assert.ok(c.dort && c.p[1] < 0.45, `centre à ${c.p[1]}`);
});
test('un mât arraché ne reste jamais debout, même lâché bien droit', () => {
  for (const demi of [[0.9, 1.6, 0.06], [0.2, 1.7, 0.25], [0.06, 0.5, 0.06]]) {
    const c = creerCorps(demi, [0, demi[1] + 0.05, 0]);
    for (let k = 0; k < 900 && !c.dort; k++) avancer(c, 1 / 60, { y: 0, gx: 0, gz: 0 });
    assert.ok(c.dort && Math.abs(1 - 2 * (c.q[0] ** 2 + c.q[2] ** 2)) < 0.5, String(demi));
  }
});
test('le sol en pente et les murs retiennent les objets', () => {
  const pente = lancer([0.24, 0.5, 0.24], 0.5, [0, 2, 3], { sol: { y: 0, gx: 0.1, gz: 0 } });
  assert.ok(pente.c.dort && pente.bas > 0.05);
  const mur = (p, r) => (p[2] + r > 4 ? [0, -1, p[2] + r - 4] : null);
  assert.ok(lancer([0.24, 0.5, 0.24], 0.5, [0, 3, 18], { mur }).c.p[2] < 4);
});
test('l’arbre bascule en une à trois secondes et reste couché', () => {
  for (const h of [4, 9]) for (const fps of [20, 60]) {
    const c = creerChute(12, h); let t = 0;
    for (; t < 8 && !c.fini; t += 1 / fps) avancerChute(c, 1 / fps, 1.45);
    assert.ok(c.fini && t > 0.5 && t < 4, `${h} m : ${t} s`);
    assert.ok(Math.abs(c.a - 1.45) < 1e-6);
  }
});
test('chaque sorte ralentit sans arrêter', () => { for (const [n, s] of Object.entries(SORTES)) assert.ok(s.seuil >= 3 && s.perte > 0 && s.perte < 0.4, n); });
