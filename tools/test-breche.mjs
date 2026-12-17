// Brèches des façades de l'arène (shared/arena-breche.js + serveur) :
// mêmes gravats pour une même graine, jamais dans le mur, pièce praticable
// derrière un trou au ras du trottoir, et le serveur qui l'annonce (`brk`)
// puis répare tout à la manche suivante (`brkAll` vide).
//   node --test tools/test-breche.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENA } from '../shared/arena-layout.js';
import { FACADE_Z, PIECE, brecheDe, gravats, ouverture, facadeBoites, pieceLibre } from '../shared/arena-breche.js';
import { createArena } from '../server/src/arena.js';

const dedans = (bx, x, y, z) => bx.some((o) => x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1 && z > o.z0 && z < o.z1);

test('brèche : grosse explosion au pied du mur → pièce et gravats', () => {
  assert.equal(brecheDe(0, 1, 0, 'r'), null, 'loin des façades : rien');
  assert.equal(brecheDe(-10, 1.6, -57.5, 'f').heavy, false, 'grenade : simple cratère');
  const b = { ...brecheDe(-10, 1.6, -57.5, 'r'), seed: 777, piece: 1 };
  assert.equal(b.ax, 2);
  assert.equal(b.c[2], -FACADE_Z);
  const o = ouverture(b);
  assert.ok(o && o.w >= 1.1 && o.haut >= 2.05, 'passage assez grand pour entrer');
  const g1 = gravats(b, 777), g2 = gravats(b, 777);
  assert.deepEqual(g1, g2, 'même graine, mêmes gravats');
  assert.ok(g1.length >= 3);
  for (const k of g1) {
    assert.ok(k.z0 >= -FACADE_Z - 1e-9, 'jamais dans le mur');
    assert.ok(Math.abs((k.x0 + k.x1) / 2 - o.s) > o.w / 2 - 0.05 || k.z0 > -FACADE_Z + 0.6, 'le passage reste libre');
  }
  const murs = facadeBoites([b]);
  // dans la pièce : libre ; derrière son fond : plein ; plus loin sur la façade : plein
  assert.ok(!dedans(murs, -10, 1, -FACADE_Z - 2), 'la pièce est vide');
  assert.ok(!dedans(murs, -10, 1, -FACADE_Z - 0.1), 'on passe la façade au passage');
  assert.ok(dedans(murs, -10, 1, -FACADE_Z - PIECE.fond - 1), 'le fond de la pièce est plein');
  assert.ok(dedans(murs, -10, 3.5, -FACADE_Z - 2), 'le plafond est plein');
  assert.ok(dedans(murs, -20, 1, -FACADE_Z - 1), 'ailleurs le mur est plein');
  assert.ok(dedans(murs, -10 + o.w / 2 + 0.5, 1, -FACADE_Z - 0.1), 'à côté du passage, la façade tient');
  // une 2e brèche juste à côté : pas de seconde pièce
  const b2 = { ...brecheDe(-8, 1.6, -57.5, 'm'), seed: 1 };
  assert.equal(pieceLibre(b2, [b]), false);
  // brèche en hauteur : pas de pièce
  assert.equal(ouverture({ ...brecheDe(-10, 9, -57.5, 'r') }), null);
});

test('serveur : une roquette contre la façade annonce la brèche, la manche suivante répare', () => {
  let seed = 20261218;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  try {
    const OX = ARENA.OFFSET;
    const seen = { brk: [], brkAll: [] };
    const ws = {
      OPEN: 1, readyState: 1,
      send(data) {
        const m = JSON.parse(data);
        if (m.t === 'brk') seen.brk.push(m.b);
        if (m.t === 'brkAll') seen.brkAll.push(m.l.length);
      },
    };
    const me = { p: [OX - 10, 0, -40], ry: 0, name: 'Testeur', ws, hp: 100, wpn: 5 };
    const players = new Map([['moi', me]]);
    const q = { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } };
    const arena = createArena({ players, broadcast: () => {}, q });
    let now = 1_000_000;
    arena.tick(now);
    arena.configure('moi', { mode: 'demolition', bots: 0, diff: 0, go: 1 }, now + 500);
    for (let i = 0; i < 40; i++) { now += 66; me.hp = 1e9; arena.tick(now); }
    me.p = [OX - 10, 0, -40];
    arena.rkt('moi', { a: [OX - 10, 1.5, -40], b: [OX - 10, 1.6, -ARENA.D / 2 - 4.8] }, now);
    for (let i = 0; i < 30; i++) { now += 66; me.hp = 1e9; arena.tick(now); }
    assert.equal(seen.brk.length, 1, 'une brèche annoncée');
    const b = seen.brk[0];
    assert.ok(b.heavy && b.piece === 1 && Number.isInteger(b.seed), JSON.stringify(b));
    // nouvelle manche : les façades sont réparées
    const n0 = seen.brkAll.length;
    arena.configure('moi', { mode: 'ffa', bots: 0, diff: 0, go: 1 }, now + 100);
    for (let i = 0; i < 40; i++) { now += 66; me.hp = 1e9; arena.tick(now); }
    assert.ok(seen.brkAll.length > n0 && seen.brkAll.at(-1) === 0, 'brkAll vide au début de la manche');
  } finally { Math.random = realRandom; }
});
