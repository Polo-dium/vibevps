// Formule 1 et pilotes (27/12/2026) : fichiers, squelette, code réseau, conduite
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { CAR_KINDS } from '../client/src/player/enginCodes.js';
import { stepCar, vitesseDePointe } from '../client/src/player/carPhysics.js';
const glb = (f) => { const b = fs.readFileSync(new URL(`../client/public/${f}`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const src = fs.readFileSync(new URL('../client/src/world/carModels.js', import.meta.url), 'utf8');
const S = Object.fromEntries([...src.match(/SPECS\.f1 = \{([\s\S]*?)\n\};/)[1].matchAll(/(\w+): ([\d.-]+)/g)].map(([, k, v]) => [k, +v]));
test('le code réseau de la F1 est à la suite des autres, sous le plafond du serveur', () => { assert.equal(CAR_KINDS[11], 'f1'); assert.ok(CAR_KINDS.length <= 16); });
test('les pièces des voitures sont là, sous des noms fixes', () => {
  const noms = (f) => glb(f).nodes.map((n) => n.name);
  for (const n of ['azur', 'rouge']) { assert.ok(noms(`voitures/f1-2-${n}.glb`).includes('caisse')); assert.ok(noms(`voitures/f1-2-${n}-loin.glb`).includes('caisse')); }
  assert.deepEqual(['baquet', 'roueAr', 'roueAv', 'volant'].filter((k) => !noms('voitures/f1-3-pieces.glb').includes(k)), []);
});
test('les pilotes ont les mêmes os, dans le même ordre, que les avatars du jeu', () => {
  const os = (n) => { const j = glb(`avatars/${n}.glb`); return j.skins[0].joints.map((i) => j.nodes[i].name); };
  const ref = os('military_male_02'); for (const n of ['pilote_azur', 'pilote_rouge']) assert.deepEqual(os(n), ref);
});
test('les gants : 17 os, moins de 450 Ko, et une prise par gant', async () => {
  for (const n of ['rouge', 'bleu', 'noir']) { const j = glb(`avatars/gant_${n}.glb`), os = j.skins[0].joints.map((i) => j.nodes[i].name); assert.equal(os.length, 17); assert.ok(['Main', 'Manchette', 'D00', 'D42'].every((k) => os.includes(k))); assert.ok(fs.statSync(new URL(`../client/public/avatars/gant_${n}.glb`, import.meta.url)).size < 450e3); }
  const t = fs.readFileSync(new URL('../client/src/world/gants.js', import.meta.url), 'utf8'); for (const n of ['rouge', 'bleu']) { const m = new RegExp(`${n}: \\{ pose: (\\[[^\\]]+\\]), doigts: (\\[\\[.*?\\]\\]) \\}`).exec(t); assert.equal(JSON.parse(m[1]).length, 16); assert.equal(JSON.parse(m[2]).length, 15); }
});
test('elle passe 250 km/h, et s’arrête net', () => {
  const v = vitesseDePointe(S.maxSpeed, S.accel) * 3.6; assert.ok(v > 250 && v < 275, `${v}`);
  const c = { heading: 0, speed: 0, kind: 'f1', maxSpeed: S.maxSpeed, acceleration: S.accel, progressif: true, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, brake: S.brake };
  let t = 0, d = 0; const pas = (fwd) => { const r = stepCar(c, 1 / 60, { fwd }); t += 1 / 60; d += Math.hypot(c.vx ?? 0, c.vz ?? 0) / 60; return r; };
  while (c.speed < 100 / 3.6 && t < 9) pas(1); assert.ok(t > 1 && t < 3.2, `0 à 100 en ${t.toFixed(2)} s`);
  d = 0; const t0 = t; while (c.speed > 0.7 && t < t0 + 9) pas(-1); assert.ok(d < 16, `100 à 0 en ${d.toFixed(1)} m`);
});
