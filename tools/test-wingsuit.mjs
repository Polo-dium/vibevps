// Wingsuit (client/src/world/wingsuitPhysique.js) et salle d'exposition
// (museeTextes.js) : modules purs. node --test tools/test-wingsuit.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { nouvelleAile, pasAile } from '../client/src/world/wingsuitPhysique.js';
import { PANNEAUX, VITRINES } from '../client/src/world/museeTextes.js';
import * as codes from '../client/src/player/enginCodes.js';
import { ligneEtat } from '../server/src/etats.js';

const voler = (s, cmd = {}, M = nouvelleAile(0, 3000, 0, 0, 46, -17), dt = 1 / 30) => {
  let haut = M.y;
  for (let t = 0; t < s; t += dt) { pasAile(M, typeof cmd === 'function' ? cmd(t) : cmd, dt); haut = Math.max(haut, M.y); }
  return Object.assign(M, { haut });
};
const finesse = (M) => Math.hypot(M.vx, M.vz) / -M.vy;

test('croisière : vitesse et finesse d’une vraie combinaison, sans montagnes russes', () => {
  const M = voler(30), y = [];
  assert.ok(M.v * 3.6 > 140 && M.v * 3.6 < 190, `${M.v * 3.6} km/h`);
  assert.ok(finesse(M) > 2.2 && finesse(M) < 3, `finesse ${finesse(M)}`);
  for (let k = 0; k < 200; k++) { pasAile(M, {}, 0.05); y.push(M.vy); }
  assert.ok(Math.max(...y) - Math.min(...y) < 0.5);
});
test('piquer va plus vite et plus bas, cabrer remonte un instant puis coûte cher', () => {
  const P = voler(12, { tang: 1 }), C = voler(20, { tang: -1 });
  assert.ok(P.v > 65 && P.v < 85 && finesse(P) < 1.4);
  assert.ok(finesse(C) < 2.6 && C.v > 22, 'on ne plane pas mieux en restant cabré');
  const R = voler(6, { tang: 1 });
  let bas = 1e9, monte = 0; // du point le plus bas de la ressource au plus haut qui suit
  for (let t = 0; t < 7; t += 1 / 30) { pasAile(R, { tang: -1 }, 1 / 30); bas = Math.min(bas, R.y); monte = Math.max(monte, R.y - bas); }
  assert.ok(monte > 15 && monte < 120, `ressource de ${monte} m`);
});
test('virage : à droite quand on tire à droite, un tour en moins de 25 s, et il coûte de l’altitude', () => {
  const D = voler(10, { vire: 1 }), T = voler(10);
  assert.ok(D.yaw < -2.6 && D.yaw > -7);
  assert.ok(D.y < T.y);
  assert.ok(voler(10, { vire: -1 }).yaw > 2.6);
});
test('saut d’une paroi : le nez sort avant 120 m de chute ; même vol à 20 et 120 images/s', () => {
  const M = nouvelleAile(0, 0, 0, 0, 8, 1.8);
  let t = 0;
  while (t < 15 && !(M.pente > -0.55 && t > 3)) { pasAile(M, {}, 1 / 60); t += 1 / 60; }
  assert.ok(-M.y < 120, `chute ${-M.y} m en ${t.toFixed(1)} s`);
  const a = voler(12, {}, nouvelleAile(0, 0, 0, 0, 8, 1.8), 1 / 20), b = voler(12, {}, nouvelleAile(0, 0, 0, 0, 8, 1.8), 1 / 120);
  assert.ok(Math.hypot(a.y - b.y, a.z - b.z) < 12);
});
test('jamais de valeur invalide, même à l’arrêt et avec des images très longues', () => {
  const M = nouvelleAile(0, 0, 0, 1, 0, 0);
  for (let k = 0; k < 200; k++) pasAile(M, { tang: k % 3 - 1, vire: k % 2 ? 1 : -1 }, k % 7 ? 0.05 : 0.4);
  for (const v of Object.values(M)) assert.ok(Number.isFinite(v));
});
test('réseau : le bit de la wingsuit est libre, le bit 256 passe dans la ligne d’état', () => {
  const bits = Object.entries(codes).filter(([k]) => k.startsWith('EQ_')).map(([, v]) => v);
  assert.equal(new Set(bits).size, bits.length);
  assert.ok(bits.every((b) => (b & (b - 1)) === 0 && b <= 1024));
  const l = JSON.parse(ligneEtat(7, { p: [1, 2, 3], ry: 0, m: 0, eq: codes.EQ_WINGSUIT, vpx: -0.2, vrz: 0.4 }));
  assert.equal(l[16], 256); assert.equal(l[9], -0.2); assert.equal(l[10], 0.4);
});
test('musée : huit panneaux datés dans l’ordre, textes courts pour l’affiche', () => {
  assert.equal(PANNEAUX.length, 8);
  assert.equal(new Set(PANNEAUX.map((p) => p.id)).size, 8);
  for (let i = 1; i < 8; i++) assert.ok(Number(PANNEAUX[i].an) >= Number(PANNEAUX[i - 1].an));
  for (const p of PANNEAUX) { assert.ok(p.court.length < 110, p.id); assert.ok(p.long.length > 200 && p.long.length < 720, `${p.id} ${p.long.length}`); }
  assert.equal(VITRINES.length, 3);
});
