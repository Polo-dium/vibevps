// Monts d'Or : relief aplani sous les routes et tracé de la course de côte. Sans la carte
// (client/public/villes/montsdor.json, branche villes-data), seuls les essais sur données inventées tournent.
//   node --test tools/test-montsdor.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerRelief } from '../client/src/world/orRelief.js';
import { preparerCote, LARGEUR_COTE } from '../client/src/world/coteVerdun.js';

// versant régulier à 40 %, une route à flanc
const n = 101, res = 10, half = 500, h = new Float32Array(n * n);
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = 200 + i * res * 0.4;
const near = { n, res, half, h, base: 0 };
const versant = (x) => 200 + (x + half) * 0.4;

test('une route à flanc est mise à plat en travers, le reste du versant ne bouge pas', () => {
  const R = creerRelief(near, () => 0, [{ w: 5.5, p: [0, -300, 0, 300] }], { pads: [{ x: 200, z: 0, ux: 1, uz: 0, hl: 20, hw: 15 }] });
  assert.ok(Math.abs(R.H(-2, 0) - R.H(2, 0)) < 0.4, `dévers ${R.H(2, 0) - R.H(-2, 0)}`);
  assert.ok(Math.abs(R.H(-120, 0) - versant(-120)) < 0.6);
  assert.ok(Math.abs(R.H(185, 5) - R.H(215, -5)) < 0.1, 'terrain à plat');
  assert.ok(R.bordRoute(0, 0) <= 0 && R.bordRoute(40, 0) > 20);
});

const F = new URL('../client/public/villes/montsdor.json', import.meta.url);
test('la vraie montée : ~3 km, portes dans l’ordre, départ au bord de la chaussée', { skip: !fs.existsSync(F) && 'carte absente' }, () => {
  const d = JSON.parse(fs.readFileSync(F)), C = preparerCote(d), c = C.course;
  assert.ok(c.L > 2800 && c.L < 3300, `longueur ${c.L}`);
  let s = c.sDepart; for (const p of c.portes) { assert.ok(p > s + 200); s = p; } assert.ok(c.sArrivee > s + 200);
  const m = Math.min(...Array.from(c.xs, (x, i) => Math.hypot(x - C.depart.x, c.zs[i] - C.depart.z)));
  assert.ok(m > LARGEUR_COTE / 2 && m < LARGEUR_COTE, `départ à ${m} m de l'axe`);
  // installations militaires : aucun nom, aucune emprise dans les données publiées
  assert.ok(!/militar|armée de l.air|base aérienne/i.test(JSON.stringify([d.lieux, d.places, d.roads.map((r) => r.n)])));
});
