// Le train (trainVoyage.js, garesCham.js) : profil des voies, liaison sans écran.
// (les essais sur la vraie vallée ne tournent que si sa carte est là)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rien = () => {};
const g2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 100 }) : /Gradient/.test(String(k)) ? () => ({ addColorStop: rien }) : rien), set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => g2d, width: 0, height: 0 }), addEventListener: rien };
globalThis.window ??= globalThis;
globalThis.location ??= { search: '?ville=chamonix', origin: '', pathname: '/' };
globalThis.addEventListener ??= rien;
globalThis.localStorage ??= { getItem: () => null, setItem: rien };
globalThis.sessionStorage ??= { getItem: () => null, setItem: rien, removeItem: rien };
const THREE = await import('three');
const { audio } = await import('../client/src/audio.js');
for (const k of Object.keys(audio)) if (typeof audio[k] === 'function') audio[k] = rien;
const { arc } = await import('../client/src/world/tram.js');
const { profilVoie, creerTrain, creerLiaison } = await import('../client/src/world/trainVoyage.js');

const monde = (H) => {
  const ctx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), colliders: [], interactables: [], pois: [], updatables: [], abortRides: [], terrainHeight: H, montagne: {}, regard: 0 };
  ctx.lookYaw = () => ctx.regard; ctx.lookPitch = () => 0; ctx.setLook = (y) => { ctx.regard = y; }; ctx.turnLook = (d) => { ctx.regard += d; };
  ctx.rideFollow = (f) => { ctx.suivre = f; };
  return ctx;
};
const pas = (ctx, n, dt = 0.05) => { for (let i = 0; i < n; i++) { ctx.suivre?.(); for (const u of ctx.updatables) u(dt); } };

test('un pont et un tunnel sont tendus d’un bout à l’autre', () => {
  const H = (x) => (x > 200 && x < 260 ? -30 : x > 500 && x < 600 ? 80 : 0);
  const a = arc([[0, 0], [1000, 0]]), P = profilVoie(a, H, [{ p: [190, 0, 270, 0], b: 1 }, { p: [490, 0, 610, 0], t: 1 }]);
  for (let d = 0; d <= 1000; d += 5) assert.ok(Math.abs(P.y(d)) < 1.5, `voie à plat en ${d}`);
  assert.equal(P.plages.length, 2);
});

test('liaison : arrivée depuis le tube, sortie à la bouche, arrêt au quai sans à-coup', () => {
  const ctx = monde(() => 0), train = creerTrain(ctx), voie = { at: (d) => [d, 0], y: () => 0 };
  const L = creerLiaison(ctx, train, { voie, D: 1200, ville: null, ici: 'Ici', la: 'Là', quai: () => [[0, 0, 5], 0] });
  L.arriver({ phase: 0.25, v: 28, siege: [0.82, 4.05], dl: 0.4, lp: 0 });
  const T = ctx.trainVoyage;
  assert.ok(T.d > 1230, 'on commence dans le tube');
  assert.equal(ctx.camera.layers.mask, 1 << 5, 'le monde n’est pas dessiné dans le tube');
  // phase des luminaires conservée (le motif est vu dans l'autre sens)
  assert.ok(Math.abs((((T.d - 1200) / 12) % 1) - 0.75) < 1e-6);
  let v = T.v, t = 0, x = null;
  while (ctx.trainVoyage?.etat !== 'arret' && t < 200) {
    pas(ctx, 1); t += 0.05;
    assert.ok(Math.abs(T.v - v) < 0.12, 'pas de coup de frein'); v = T.v;
    if (T.fige == null) { const p = ctx.suivre(); if (x != null) assert.ok(Math.abs(p.x - x) < 2, 'la voiture ne saute pas'); x = p.x; }
  }
  assert.equal(T.etat, 'arret'); assert.ok(t > 30 && t < 90, `trajet de ${t.toFixed(0)} s`);
  assert.equal(ctx.camera.layers.mask, 1, 'le monde est dessiné de nouveau');
  T.descendre();
  assert.equal(ctx.trainVoyage, null); assert.equal(ctx.suivre, null);
});

test('liaison : au départ, la voiture s’arrête dans le tube et le tube défile', () => {
  const ctx = monde(() => 0), train = creerTrain(ctx), voie = { at: (d) => [d, 0], y: () => 0 };
  const L = creerLiaison(ctx, train, { voie, D: 250, ville: 'chamonix', ici: 'Ici', la: 'Là', quai: () => [[0, 0, 5], 0] });
  L.partir();
  const T = ctx.trainVoyage;
  let t = 0;
  while (T.fige == null && t < 60) { pas(ctx, 1); t += 0.05; }
  assert.ok(t > 12 && t < 40, `${t.toFixed(0)} s jusqu’au tunnel`);
  const x0 = ctx.suivre().x, d0 = T.d, u0 = L.tube.children.at(-2).material.map.offset.x;
  pas(ctx, 11);
  assert.ok(Math.abs(ctx.suivre().x - x0) < 0.01); assert.ok(T.d > d0 + 8);
  assert.notEqual(L.tube.children.at(-2).material.map.offset.x, u0);
});

test('gare sans voie sur la carte (Vaise) : on part déjà dans le tube, jamais d’écran', async () => {
  const { liaisonLyon } = await import('../client/src/world/gareLyon.js');
  const ctx = monde(() => 12), train = creerTrain(ctx), L = liaisonLyon(ctx, train, { nom: 'Lyon-Vaise', x: -2120, z: -2467 });
  L.partir(); pas(ctx, 2);
  const T = ctx.trainVoyage;
  assert.ok(T.fige != null && T.etat === 'route'); assert.equal(ctx.camera.layers.mask, 1 << 5, 'la ville n’est pas dessinée');
  pas(ctx, 200); assert.ok(T.v > 7, 'il roule'); assert.equal(ctx.trainVoyage, T);
  assert.equal(liaisonLyon(ctx, train, { nom: 'sans position' }), null);
});

const carte = new URL('../client/public/villes/chamonix.json', import.meta.url);
test('la vraie vallée : gares, crémaillère, quais au-dessus du sol', { skip: !fs.existsSync(carte) }, async () => {
  const d = JSON.parse(fs.readFileSync(carte)), r = d.relief, b = Buffer.from(r.data, 'base64'), u = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const h = (i, j) => u[j * r.n + i] / 10 + r.base;
  const H = (x, z) => { const fx = (x + r.half) / r.res, fz = (z + r.half) / r.res, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, c = fz - j; return a + c < 1 ? h(i, j) + (h(i + 1, j) - h(i, j)) * a + (h(i, j + 1) - h(i, j)) * c : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - a) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - c); };
  const { buildGaresCham } = await import('../client/src/world/garesCham.js');
  const ctx = monde(H), G = buildGaresCham(ctx, { data: d, H }), M = G.montenvers;
  assert.ok(M && M.dH > 4800 && M.dH < 5200);
  assert.ok(Math.abs(M.voie.y(M.dH) - M.voie.y(0) - 871) < 20, 'environ 871 m de montée');
  let pente = 0; for (let k = 10; k < M.dH; k += 5) pente = Math.max(pente, Math.abs(M.voie.y(k + 5) - M.voie.y(k - 5)) / 10);
  assert.ok(pente < 0.5, `pente ${pente.toFixed(2)}`);
  // on tient debout sur les quais, et la terrasse surplombe le vide
  for (const q of [G.quai, M.terrasse]) { ctx.solY = q.y; const y = ctx.terrainHeight(q.x, q.z); ctx.solY = undefined; assert.ok(Math.abs(y - q.y) < 0.2, `quai à ${y} pour ${q.y}`); assert.ok(H(q.x, q.z) < q.y + 0.05); }
  assert.ok(M.terrasse.y - H(M.terrasse.x, M.terrasse.z) > 5);
  // où l'on descend : ni poteau, ni banc, ni train (on se retrouvait posé sur un poteau)
  const { touchesXZ } = await import('../client/src/player/colShape.js');
  for (const [x, y, z] of [[G.quai.x, G.quai.y, G.quai.z], M.bas, M.haut, [M.terrasse.x, M.terrasse.y, M.terrasse.z]])
    for (const c of ctx.colliders) assert.ok(!(y + 1.7 > c.minY && y < c.maxY && touchesXZ(c, x, z, 0.45)), `obstacle à l'arrivée en ${x.toFixed(0)}, ${z.toFixed(0)}`);
  // tout le trajet, jusqu'en haut
  M.monter(true);
  const T = ctx.trainVoyage; let t = 0;
  while (ctx.trainVoyage && T.etat !== 'arret' && t < 400) { pas(ctx, 1, 0.1); t += 0.1; }
  assert.equal(T.etat, 'arret'); assert.ok(t > 120 && t < 300, `${t.toFixed(0)} s de trajet`);
  T.descendre(); assert.equal(ctx.trainVoyage, null);
});
