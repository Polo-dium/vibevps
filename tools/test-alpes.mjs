// Les Alpes entre Lyon et Chamonix (shared/alpes.js) : node --test tools/test-alpes.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BORNES, CHAMONIX, LYON, NX, NZ, X0, X1, Z0, Z1, decoder, etapeVol, prochain, lieu, lireEntete, passer, repere, retour, versLyon, versMonde } from '../shared/alpes.js';

test('un avion garde sa place en changeant de monde', () => {
  for (const p of [[90000, 5000, -3000], [150000, 2800, -12000], [-20000, 900, 30000]]) { const q = passer('lyon', 'chamonix', p), r = passer('chamonix', 'lyon', q); p.forEach((v, i) => assert.ok(Math.abs(v - r[i]) < 1e-6)); assert.ok(Math.abs(q[1] - p[1] - LYON.alt) < 1e-9); }
  const [x, z] = lieu(CHAMONIX.lat, CHAMONIX.lon), R = repere('chamonix'), [cx, cz] = versMonde(R, x, z); assert.ok(Math.hypot(cx, cz) < 1e-6); assert.ok(Math.abs(Math.hypot(x, z) - 159500) < 3000);
  const [mx, mz] = versMonde(R, ...lieu(45.8326, 6.8652)); assert.ok(Math.hypot(mx, mz - 10125) < 400); // le Mont Blanc est au sud du bourg
  assert.deepEqual(versLyon(repere('lyon'), 12, -7), [12, -7]);
});
test('hauteurs codées par alpes.py, relues à l’identique', () => {
  const w = 5, h = Array.from({ length: 25 }, (_, k) => Math.round((300 + 4000 * Math.abs(Math.sin(k * 1.7))) * 10) / 10), u = h.map((v) => Math.round((v + 1000) * 10)), o = new Uint8Array(50);
  u.forEach((v, k) => { const d = (v - (k % w ? u[k - 1] : k ? u[k - w] : 0)) & 65535; o[k] = d & 255; o[k + 25] = d >> 8; });
  const r = decoder(o, w); r.forEach((v, k) => assert.ok(Math.abs(v - h[k]) < 0.05));
});
test('entête du paquet', () => { const j = new TextEncoder().encode('{"nx":35,"idx":[[0,4]]}'), b = new Uint8Array(8 + j.length + 4); b.set([65, 76, 80, 49]); new DataView(b.buffer).setUint32(4, j.length, true); b.set(j, 8); const e = lireEntete(b); assert.equal(e.nx, 35); assert.equal(e.debut, 8 + j.length); });
test('le vol reste sur le relief, et le demi-tour ramène vers le milieu', () => {
  assert.ok(BORNES.x0 > X0 + 12000 && BORNES.x1 < X1 - 12000 && BORNES.z0 > Z0 + 12000 && BORNES.z1 < Z1 - 12000); assert.equal(NX * NZ, 735); assert.equal(retour(100000, 0), null);
  const cap = retour(190000, 0); assert.ok(-Math.sin(cap) < -0.9); // de l'autre côté du Cervin : cap à l'ouest
});
test('étapes : préparer en s’éloignant, passer une fois près', () => {
  assert.equal(etapeVol('lyon', 5000, 0, 300), 0); assert.equal(etapeVol('lyon', 40000, -5000, 300), 1); assert.equal(etapeVol('lyon', 60000, 0, -300), 0); assert.equal(etapeVol('lyon', 140000, -15000, 300), 2);
  assert.equal(etapeVol('chamonix', 157000, -18000, -300), 0); assert.equal(etapeVol('chamonix', 130000, -15000, -300), 1); assert.equal(etapeVol('chamonix', 100000, -10000, -300), 2);
  // aussitôt arrivé d'un côté, on n'est pas renvoyé de l'autre
  assert.notEqual(etapeVol('chamonix', 128000, -15000, 300), 2); assert.equal(etapeVol('lyon', 110000, -10000, -300), 0);
});
test('un seul gros monde à la fois : Lyon → ciel → Chamonix → ciel → Lyon, sans aller-retour de pages', () => {
  assert.equal(prochain('lyon', 12000, 0, 300, 0), null); assert.deepEqual(prochain('lyon', 24000, 0, 300, 0), { vers: 'ciel', passer: false }); assert.equal(prochain('lyon', 40000, -2000, 300, -20).passer, true);
  assert.equal(prochain('lyon', 90000, 0, -300, 0), null); // on rentre : rien à préparer
  assert.equal(prochain('ciel', 30000, -2000, 300, -20), null); // l'est, trop tôt pour Chamonix
  assert.deepEqual(prochain('ciel', 80000, -9000, 300, -20), { vers: 'chamonix', passer: false }); assert.deepEqual(prochain('ciel', 130000, -15000, 300, -20), { vers: 'chamonix', passer: true });
  assert.equal(prochain('chamonix', 158000, -18000, -300, 0), null); assert.equal(prochain('chamonix', 138000, -16000, -300, 0).vers, 'ciel'); assert.equal(prochain('chamonix', 130000, -15000, 300, 0), null);
  assert.deepEqual(prochain('ciel', 138000, -16000, -300, 0), null); assert.deepEqual(prochain('ciel', 100000, -12000, -300, 0), { vers: 'lyon', passer: true });
});

test('bord du relief de Chamonix : le dernier rang prolonge le pays', async () => {
  const { reparerBord } = await import('../client/src/world/orGrille.js'); const n = 6, h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = i * 10 + j * 3 + (i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 400 : 0);
  reparerBord({ n, h }); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) assert.ok(Math.abs(h[j * n + i] - (i * 10 + j * 3)) < 1e-3);
});

test('retour des Alpes par les nuages : l’avion a continué tout droit, jamais jusqu’aux toits', async () => {
  const { avancer } = await import('../client/src/ui/vueNuages.js'), e = { p: [46000, 3000, 0], v: 390, cap: Math.PI / 2, date: 1000 };
  const a = avancer(e, 26000); assert.ok(Math.abs(a[0] - (46000 - 25 * 390)) < 1 && a[1] === 3000, String(a));
  assert.ok(Math.hypot(avancer(e, 500000)[0], 0) >= 15000); assert.ok(Math.abs(avancer(e, 1000)[0] - 46000) < 1e-6, 'rien encore');
});
