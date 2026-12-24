// Sensations de conduite (player/carPhysics.js) : bornes à ne pas perdre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepCar } from '../client/src/player/carPhysics.js';
const B = { maxSpeed: 38, acceleration: 18, grip: 8.5, driftGrip: 1.45, turn: 2.1 };
const MOTO = { moto: true, maxSpeed: 52, acceleration: 19, latMax: 25, brake: 24, grip: 10.5, driftGrip: 2.6, turn: 2.5 };
const roule = (v, sec, cmd, hz = 60) => { let d = 0; for (let i = 0; i < sec * hz; i++) { stepCar(v, 1 / hz, typeof cmd === 'function' ? cmd(i / hz, v) : cmd); d += Math.hypot(v.vx, v.vz) / hz; if (cmd.stop?.(v)) break; } return d; };
const v0 = (kmh, s = B, p = {}) => ({ heading: 0, speed: kmh / 3.6, ...s, ...p });
const freinage = (v, hz) => roule(v, 6, Object.assign({ fwd: -1 }, { stop: (w) => w.speed < 0.7 }), hz);

test('freinage : du poids, sans lourdeur, pareil à 30 et 60 images/s', () => {
  for (const hz of [30, 60]) { const d = freinage(v0(100), hz); assert.ok(d > 12 && d < 19, `100 → 0 en ${d.toFixed(1)} m`); }
  assert.ok(freinage(v0(100, B, { sol: 0.75 }), 60) > freinage(v0(100), 60) * 1.15, 'plus long sur la neige');
});
test('virage : large à haute vitesse, serré en ville', () => {
  const rayon = (k, s) => { const v = v0(k, s); roule(v, 2.5, (t, w) => ({ fwd: Math.hypot(w.vx, w.vz) * 3.6 < k ? 0.9 : 0, steer: 1 })); return Math.hypot(v.vx, v.vz) / Math.abs(v.yawRate); };
  assert.ok(rayon(30, B) < 7); assert.ok(rayon(120, B) > 35 && rayon(120, B) < 60);
  assert.ok(rayon(50, MOTO) < 13);
});
test('jamais de dérapage sans le demander', () => {
  for (const s of [B, MOTO]) { const v = v0(100, s); let d = false; roule(v, 6, (t, w) => { d ||= w.drifting; return { fwd: 1, steer: 1 }; }); assert.ok(!d); }
});
test('dérapage : frein à main, ou appel au frein puis gaz en braquant', () => {
  const a = v0(80); roule(a, 0.4, { fwd: 1, steer: 1, handbrake: true }); assert.ok(a.drifting && Math.abs(a.slip) > 0.3);
  const b = v0(90); roule(b, 0.3, { fwd: -1, steer: 0.6 }); roule(b, 0.25, { fwd: 1, steer: 1 }); assert.ok(b.drifting);
});
test('un petit coup de volant à 110 ne fait pas changer de rue', () => {
  const v = v0(110); roule(v, 1, (t) => ({ fwd: 0.6, steer: t < 0.12 ? 1 : 0 })); assert.ok(Math.abs(v.heading) < 0.09);
});

test('la vitesse de pointe annoncée est celle que l’on atteint', async () => {
  const { vitesseDePointe, stepCar: pas } = await import('../client/src/player/carPhysics.js');
  for (const [m, a] of [[52 * 1.35, 19 * 1.6], [46 * 1.4, 23 * 1.2], [30 * 1.4, 12.5 * 1.2]]) {
    const v = { heading: 0, speed: 0, maxSpeed: m, acceleration: a };
    for (let i = 0; i < 3600; i++) pas(v, 1 / 60, { fwd: 1 });
    assert.ok(Math.abs(v.speed - vitesseDePointe(m, a)) < 0.4, `${v.speed} / ${vitesseDePointe(m, a)}`);
  }
});

test('l’hypersportive monte progressivement, puis tire plus longtemps que les autres', async () => {
  globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false }), location: { search: '' } };
  globalThis.location ??= { search: '' }; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
  const { carSpec } = await import('../client/src/world/carModels.js');
  const S = carSpec('hyper'), v = { heading: 0, speed: 0, maxSpeed: S.maxSpeed, acceleration: S.accel, progressif: S.progressif };
  let t100 = 0, t150 = 0;
  for (let i = 0; i < 900; i++) { stepCar(v, 1 / 60, { fwd: 1 }); if (!t100 && v.speed > 100 / 3.6) t100 = i / 60; if (!t150 && v.speed > 150 / 3.6) t150 = i / 60; }
  assert.ok(t100 > 1.8 && t100 < 3, `0 → 100 en ${t100}`); assert.ok(t150 > 3 && t150 < 5, `0 → 150 en ${t150}`);
  assert.ok(v.speed * 3.6 > 175 && v.speed * 3.6 < 205, `pointe ${v.speed * 3.6}`);
});

test('la GT : 0 à 100 en trois secondes environ, pointe entre la sportive et l’hypersportive', async () => {
  const { carSpec } = await import('../client/src/world/carModels.js');
  const { vitesseDePointe } = await import('../client/src/player/carPhysics.js');
  const S = carSpec('gt'), v = { heading: 0, speed: 0, maxSpeed: S.maxSpeed, acceleration: S.accel, progressif: S.progressif };
  let t100 = 0;
  for (let i = 0; i < 900; i++) { stepCar(v, 1 / 60, { fwd: 1 }); if (!t100 && v.speed > 100 / 3.6) t100 = i / 60; }
  assert.ok(t100 > 2.7 && t100 < 3.3, `0 → 100 en ${t100}`);
  const pointe = (t) => { const s = carSpec(t); return vitesseDePointe(s.maxSpeed, s.accel); };
  assert.ok(pointe('gt') > pointe('sport') && pointe('gt') < pointe('hyper'));
});

test('codes réseau des voitures : on ajoute à la fin, on ne réordonne jamais', async () => {
  const { CAR_KINDS } = await import('../client/src/player/enginCodes.js');
  assert.deepEqual(CAR_KINDS.slice(0, 10), ['cabrio', 'citadine', 'berline', 'coupe', 'suv', 'utilitaire', 'sport', 'moto', 'hyper', 'gt']);
  assert.ok(CAR_KINDS.length <= 16, 'le serveur borne `vt` à 15');
});
