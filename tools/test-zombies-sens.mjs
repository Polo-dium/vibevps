// Sens des zombies de l'invasion et champs de flux (22/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { nouvelEsprit, entendre, reflechir, voit, capVers, SENS } from '../client/src/world/sensZombies.js';
import { createChamps, G } from '../client/src/world/champFlux.js';

const graine = (s = 7) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const O = { x: 0, z: 0 };
const libre = () => true, mur = () => false;
const penser = (m, pos, cap, proie, ligne, secondes, r) => {
  const ev = [];
  for (let t = 0; t < secondes; t += 0.25) { const e = reflechir(m, pos, cap, proie, 0.25, ligne, r); if (e) ev.push(e); }
  return ev;
};

test('il voit devant lui, pas derrière, ni à travers un mur', () => {
  const m = nouvelEsprit(graine());
  const proie = { x: 0, z: -15 }; // cap 0 = regard vers −z
  assert.equal(voit(m, O, 0, proie, libre), true);
  assert.equal(voit(m, O, Math.PI, proie, libre), false);
  assert.equal(voit(m, O, 0, proie, mur), false);
  assert.equal(voit(m, O, Math.PI, { x: 0, z: -2 }, libre), true, 'à deux pas il sent');
  assert.equal(voit(m, O, 0, { x: 0, z: -15, accroupi: true }, libre), false, 'accroupi : vu de moins loin');
  assert.ok(Math.abs(capVers(0, -1)) < 1e-9);
});

test('repérer demande un temps de réaction, puis il chasse', () => {
  const r = graine(3), m = nouvelEsprit(r);
  assert.deepEqual(penser(m, O, 0, { x: 0, z: -10 }, libre, 2, r), ['repere']);
  assert.equal(m.etat, 'chasser');
});

test('perdu derrière un mur : dernière position vue, puis la direction de fuite, puis il oublie', () => {
  const r = graine(5), m = nouvelEsprit(r), proie = { x: 0, z: -10 };
  for (let i = 0; i < 12; i++) { reflechir(m, O, 0, proie, 0.25, libre, r); proie.x += 1.5; } // file vers +x
  const vu = { ...m.vu };
  assert.equal(m.etat, 'chasser');
  proie.x += 40; proie.z = 80; // vraie position : ailleurs
  assert.equal(reflechir(m, O, 0, proie, 0.25, mur, r), 'perdu');
  assert.ok(Math.hypot(m.but.x - vu.x, m.but.z - vu.z) < 0.01, 'il va où il l’a vue');
  const la = { x: vu.x, z: vu.z };
  reflechir(m, la, 0, proie, 0.25, mur, r);
  assert.ok(m.but.x - la.x > 4, 'il continue dans la direction où elle filait');
  // arrivé partout où il veut aller : il fouille puis abandonne
  for (let t = 0; t < SENS.fouille + 1; t += 0.25) reflechir(m, m.but ?? la, 0, proie, 0.25, mur, r);
  assert.equal(m.etat, 'errer');
  assert.equal(m.vu, null);
});

test('une piste ne dure pas éternellement même s’il n’arrive jamais', () => {
  const r = graine(9), m = nouvelEsprit(r);
  entendre(m, O, 50, 0, 100, r);
  penser(m, O, 0, { x: 500, z: 0 }, mur, SENS.piste + 1, r);
  assert.equal(m.etat, 'errer');
});

test('le bruit attire, avec une erreur qui grandit avec la distance ; hors de portée il n’entend rien', () => {
  const r = graine(11);
  const err = (d) => { let s = 0; for (let i = 0; i < 300; i++) { const m = nouvelEsprit(r); assert.ok(entendre(m, O, d, 0, 60, r)); s += Math.hypot(m.but.x - d, m.but.z); assert.equal(m.etat, 'chercher'); } return s / 300; };
  assert.ok(err(50) > 4 * err(8));
  const m = nouvelEsprit(r);
  assert.equal(entendre(m, O, 61, 0, 60, r), false);
  assert.equal(m.etat, 'errer');
});

test('champ de flux : il sort d’un cul-de-sac et contourne le mur', () => {
  // U ouvert vers −x : le but est derrière le fond du U
  const U = (cx, cz) => (cx === 3 && Math.abs(cz) <= 5) || (Math.abs(cz) === 5 && cx >= -4 && cx <= 3);
  const ch = createChamps(U);
  const c = ch.vers(20, 0);
  const p = { x: 1, z: 1 }, out = [0, 0];
  let n = 0;
  while (Math.hypot(20 - p.x, -p.z) > 3 && n++ < 200) {
    assert.ok(ch.descente(c, p.x, p.z, out), 'toujours une case plus proche');
    p.x = out[0]; p.z = out[1];
    assert.ok(!U(Math.floor(p.x / G), Math.floor(p.z / G)), 'jamais dans un mur');
  }
  assert.ok(n < 60, `${n} pas`);
});

test('champs partagés, en cache, et bornés', () => {
  const ch = createChamps(() => false, { max: 4 });
  const a = ch.vers(1, 1);
  assert.equal(ch.vers(1.5, 0.2), a);
  assert.equal(ch.calculs, 1);
  assert.equal(ch.vers(50, 50, false), null);
  for (let i = 1; i < 6; i++) ch.vers(i * 10, 0);
  assert.equal(ch.vers(1, 1, false), null, 'le plus ancien a laissé sa place');
  assert.equal(ch.at(ch.vers(50, 0), 51, 1), 0);
});
