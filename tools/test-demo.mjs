// Mode Démolition de l'arène : ouvrages découpés pareil partout, debout au
// départ, une roquette ouvre un trou et ce qui ne tient plus tombe
// (node --test tools/test-demo.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construireDemo, nouvelEtat, exploserDemo, rayonDemo, boitesDemo, demoDrapeau, DEMO } from '../shared/arena-demo.js';
import { sansAppuiPortee } from '../shared/fracture.js';

const D = construireDemo();

test('les ouvrages tiennent debout et sont symétriques', () => {
  assert.ok(D.n > 500 && D.n < 1600, `n ${D.n}`);
  assert.equal(D.structs.length, 3);
  assert.equal(sansAppuiPortee(D.appui, D.liens, nouvelEtat(D)).length, 0, 'rien ne tombe au départ');
  const [a, b] = [D.structs[1], D.structs[2]];
  assert.equal(a.i1 - a.i0, b.i1 - b.i0);
  for (let k = 0; k < a.i1 - a.i0; k++) {
    const p = D.pieces[a.i0 + k].c, q = D.pieces[b.i0 + k].c;
    assert.ok(Math.abs(p[0] + q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9 && Math.abs(p[2] + q[2]) < 1e-9, 'QG miroir');
  }
  // le drapeau est DANS le QG fermé
  const [fx, fz] = demoDrapeau(0);
  assert.ok(fx > DEMO.qg.x0 && fx < DEMO.qg.x1 && fz > DEMO.qg.z0 && fz < DEMO.qg.z1);
});

test('une roquette au pied du QG ouvre une brèche, le toit au-dessus s\'effondre en partie', () => {
  const e = nouvelEtat(D);
  const r = exploserDemo(D, e, [DEMO.qg.x1, 1.0, 0], DEMO.rayon[113]);
  assert.ok(r.f.length > 6, `souffle ${r.f.length}`);
  for (const i of r.f) assert.equal(e[i], 0);
  // la brèche se traverse : un rayon horizontal à 1 m passe dans le QG
  assert.equal(rayonDemo(D, e, [DEMO.qg.x1 + 3, 1.0, 0], [DEMO.qg.x1 - 1.2, 1.0, 0]).i, -1);
  // sur un QG intact, le même rayon bute sur le mur est
  assert.ok(rayonDemo(D, nouvelEtat(D), [DEMO.qg.x1 + 3, 1.0, 0], [DEMO.qg.x1 - 1.2, 1.0, 0]).i >= 0);
  // rien ne flotte après coup
  assert.equal(sansAppuiPortee(D.appui, D.liens, e).length, 0);
  // même explosion, même résultat (serveur et clients)
  const e2 = nouvelEtat(D);
  assert.deepEqual(exploserDemo(D, e2, [DEMO.qg.x1, 1.0, 0], DEMO.rayon[113]), r);
  assert.ok(boitesDemo(D, e).length === D.n - r.f.length - r.c.length);
});

test('assez de roquettes rasent le mur central', () => {
  const e = nouvelEtat(D);
  let tombes = 0;
  for (let z = DEMO.mur.z0 + 1; z < DEMO.mur.z1; z += 2.5) {
    const r = exploserDemo(D, e, [0.4, 1.2, z], DEMO.rayon[113]);
    tombes += r.f.length + r.c.length;
  }
  const s = D.structs[0];
  let reste = 0;
  for (let i = s.i0; i < s.i1; i++) if (e[i] && D.pieces[i].c[2] > 0) reste++;
  assert.ok(reste < 12, `reste ${reste} / tombés ${tombes}`);
});
