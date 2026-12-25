// Acte I, « Le dernier rempart » : vagues, chemins, ciel de Lyon (règles pures).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CZ, YR } from '../client/src/world/fort/plan.js';
import { CHEMINS, CLOCHE, GENRES, HABITANTS, LYON, POSTE, SALVES, TIR, VAGUES, V_HABITANT, abri, genreDe, menace, placeMenace, rattrapable } from '../client/src/world/fort/rempartRegles.js';

test('trois vagues : neuf habitants, les genres annoncés', () => {
  assert.equal(VAGUES.reduce((n, v) => n + v.chemins.length, 0), HABITANTS);
  for (const v of VAGUES) { const n = v.marcheurs + v.coureurs + v.gros, g = Array.from({ length: n }, (_, i) => genreDe(v, i)); assert.equal(g.filter((x) => x === 'coureur').length, v.coureurs, JSON.stringify(g)); assert.equal(g.filter((x) => x === 'gros').length, v.gros); }
  assert.ok(GENRES.marcheur.v < V_HABITANT, 'un marcheur ne rattrape pas un habitant qui court');
});
test('les chemins finissent dans le portail, entre 30 et 60 s de course ; chacun a sa place à l’abri', () => {
  for (const L of Object.values(CHEMINS)) { let l = 0; for (let i = 1; i < L.length; i++) l += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); assert.ok(l / V_HABITANT > 30 && l / V_HABITANT < 60, `${l}`); assert.deepEqual(L.at(-1), [-366, CZ]); }
  const P = Array.from({ length: HABITANTS }, (_, i) => abri(i)); for (const [x, z] of P) assert.ok(x > -342 && x < -316 && z > CZ - 4.6 && z < CZ - 2.4); for (let i = 1; i < P.length; i++) assert.ok(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) > 1);
});
test('chaque engin se voit du balcon, face à Lyon, assez longtemps, et tombe sous la Cloche', () => {
  const cap = Math.atan2(LYON[0] - POSTE[0], LYON[2] - POSTE[2]), p = [], q = [];
  for (let s = 0; s < SALVES.length; s++) for (let i = 0; i < SALVES[s].n; i++) {
    const m = menace(s, i); let vu = 0;
    for (let t = 0; t < m.T; t += 0.1) {
      placeMenace(m, t, p); placeMenace(m, t + 0.1, q); const d = Math.hypot(p[0] - POSTE[0], p[2] - POSTE[2]), site = Math.atan2(p[1] - YR, d), az = Math.atan2(p[0] - POSTE[0], p[2] - POSTE[2]), ec = Math.abs(Math.atan2(Math.sin(az - cap), Math.cos(az - cap)));
      if (rattrapable(m, t)) { assert.ok(site > -0.035 && site < 0.75, `salve ${s} engin ${i} à ${t.toFixed(1)} s : ${(site * 57.3).toFixed(1)}°`); assert.ok(ec < 1.45, `${(ec * 57).toFixed(0)}°`); vu += 0.1; }
      const az2 = Math.atan2(q[0] - POSTE[0], q[2] - POSTE[2]); assert.ok(Math.abs(az2 - az) < 0.018, 'défile trop vite');
    }
    assert.ok(vu > 9, `${vu.toFixed(1)} s pour l’arrêter`); placeMenace(m, m.T, p); assert.ok(Math.hypot(p[0] - LYON[0], p[2] - LYON[2]) < CLOCHE.r);
  }
});
test('un joueur calme arrête toute la salve, un distrait la perd', () => {
  for (const S of SALVES) assert.ok(TIR.verrou + TIR.repos + 1.2 < S.ecart, 'le temps de viser le suivant');
  assert.ok(SALVES.every((s) => s.n > CLOCHE.coups));
});
