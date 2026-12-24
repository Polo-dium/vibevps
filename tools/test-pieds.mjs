import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAT, profilMur, panneauxMur } from '../client/src/world/piedMurs.js';

const murs = (sol, n, y1, y0 = -12) => { const P = profilMur(sol, n, y1, 3), l = []; panneauxMur(P, n, y0, y1, 0, n, (...a) => l.push(a)); return { P, l }; };

test('rue plate : un seul panneau, comme avant', () => {
  const { P, l } = murs(() => 5, 6, 23);
  assert.equal(l.length, 1);
  assert.deepEqual(l[0], [0, 1, -12, 23, 0, 6, -17 / 3, 6]);
  assert.equal(P.haut, 5);
});

test('rue en pente : chaque travée à son trottoir, le mur couvert une seule fois', () => {
  for (const [pente, n, y1] of [[0.1, 10, 24], [-0.15, 14, 30], [0.25, 8, 20], [0.3, 12, 15], [0.02, 9, 12], [0.12, 5, 4]]) {
    const sol = (t) => 3 + pente * n * 3 * t, { P, l } = murs(sol, n, y1);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, s = Math.min(sol(t), y1 - 2.7);
      const g = P.plat ? P.haut : P.g[k];
      assert.ok(Math.abs(g - s) <= PLAT / 2 + 1e-9, `travée ${k} à ${(g - s).toFixed(2)} m du trottoir`);
      if (!P.plat) assert.ok(P.h[k] >= 0.79 * P.fh && P.h[k] <= 1.39 * P.fh, `rez-de-chaussée de ${P.h[k]} m`);
      // colonne de la travée : les panneaux se suivent du bas de la jupe au toit
      const c = l.filter(([a, b]) => a < t && t < b).sort((a, b) => a[2] - b[2]);
      assert.equal(c[0][2], -12);
      assert.ok(Math.abs(c.at(-1)[3] - y1) < 1e-9);
      for (let i = 1; i < c.length; i++) assert.ok(Math.abs(c[i][2] - c[i - 1][3]) < 0.021, 'trou ou recouvrement');
      // v = 0 (seuil des portes) tombe au pied de la travée
      const [, , yb, yt, , , vb, vt] = c.find((p) => p[7] >= 1 && p[6] <= 0 && p[4] >= 0);
      assert.ok(Math.abs(yb + ((yt - yb) * (0 - vb)) / (vt - vb) - g) < 1e-9);
    }
  }
});

test('étages de niveau et de hauteur normale sur toute la façade', () => {
  const { P, l } = murs((t) => 40 * t * 0.12, 13, 22);
  assert.ok(P.fh > 2.4 && P.fh < 3.7);
  const haut = l.filter((p) => p[6] === 1);
  assert.equal(haut.length, 1);
  assert.deepEqual(haut[0].slice(0, 2), [0, 1]);
  assert.ok(l.every((p) => p[7] < 2 || p[6] >= 1 || p[6] < 0 || P.plat));
});
