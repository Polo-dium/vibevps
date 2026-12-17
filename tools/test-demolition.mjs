// Banc du mode Démolition (serveur) : une manche simulée, un joueur posté
// derrière son QG et des bots. Les attaquants pilonnent le QG adverse au
// bazooka, ouvrent une brèche, prennent le drapeau et le ramènent ; une
// roquette de joueur fait tomber du béton ; la manche suivante reconstruit.
//   node --test tools/test-demolition.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../server/src/arena.js';
import { ARENA } from '../shared/arena-layout.js';
import { DEMO } from '../shared/arena-demo.js';

test('démolition : brèche au bazooka, drapeau pris, reconstruction', () => {
  let seed = 20261217;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  try { run(); } finally { Math.random = realRandom; }
});

function run() {
  const OX = ARENA.OFFSET;
  const seen = { dedans: 0, ouverts: [false, false], rkt: 0, dmo: 0, tombes: 0, aevt: {}, dmoAll: [], sc: [0, 0], acc: 0 };
  const ws = {
    OPEN: 1, readyState: 1,
    send(data) {
      const m = JSON.parse(data);
      if (m.t === 'rkt') seen.rkt++;
      if (m.t === 'dmo') { seen.dmo++; seen.tombes += m.f.length + m.c.length; }
      if (m.t === 'dmoAll') seen.dmoAll.push(m.e.length);
      if (m.t === 'aevt') seen.aevt[m.k] = (seen.aevt[m.k] ?? 0) + 1;
      if (m.t === 'aevt' && m.k === 'breche') seen.ouverts[m.team] = true;
      if (m.t === 'arena' && m.mode === 'demolition') seen.sc = m.sc;
    },
  };
  // le joueur reste planqué au fond de sa base (hors de portée des combats)
  const me = { p: [OX - 76, 0, 24], ry: 0, name: 'Testeur', ws, hp: 100, wpn: 5 };
  const players = new Map([['moi', me]]);
  const q = { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } };
  const arena = createArena({ players, broadcast: () => {}, q });
  let now = 1_000_000;
  arena.tick(now);
  arena.configure('moi', { mode: 'demolition', bots: 8, diff: 2, go: 1 }, now + 500);
  const step = 66;
  // une roquette du joueur sur le mur central (portée de tir réelle)
  let fired = false;
  for (let i = 0; i < (7 * 60 * 1000) / step; i++) {
    now += step;
    me.hp = 1e9;
    arena.tick(now);
    arena.states();
    if (!fired && now > 1_004_000) {
      fired = true;
      me.p = [OX - 20, 0, 10];
      arena.tick(now);
      arena.rkt('moi', { a: [OX - 20, 1.5, 10], b: [OX - DEMO.mur.t / 2, 1.2, 10] }, now);
      me.p = [OX - 76, 0, 24];
    }
    if (globalThis.__dbg && i % 300 === 0) globalThis.__dbg(arena, i);
    // personne n'entre dans un QG tant qu'il n'est pas éventré (les bots
    // traversaient le béton quand leur but était enfermé)
    for (const b of arena._bots().values()) {
      if (!b.alive) continue;
      const t = b.x < 0 ? 0 : 1, ax = Math.abs(b.x), az = Math.abs(b.z);
      if (ax > -DEMO.qg.x1 + 0.6 && ax < -DEMO.qg.x0 - 0.6 && az < DEMO.qg.z1 - 0.6 && !seen.ouverts[t]) seen.dedans++;
    }
    if (seen.aevt.cap >= 1 && seen.rkt > 4) break;
  }
  console.log('roquettes', seen.rkt, 'explosions qui portent', seen.dmo, 'morceaux tombés', seen.tombes, 'aevt', JSON.stringify(seen.aevt), 'score', seen.sc, 'dmoAll', seen.dmoAll);
  assert.ok(seen.dmoAll.length >= 1 && seen.dmoAll[0] === 0, 'la manche commence avec tout debout');
  assert.ok(seen.rkt >= 3, 'les bots tirent au bazooka');
  assert.ok(seen.dmo >= 2 && seen.tombes > 30, 'le béton tombe');
  assert.ok((seen.aevt.breche ?? 0) >= 1, 'une brèche est annoncée');
  assert.ok((seen.aevt.take ?? 0) >= 1, 'un drapeau finit par être pris (brèche ouverte)');
  assert.equal(seen.dedans, 0, 'aucun bot dans un QG fermé');
}

// Mort avec le drapeau : il tombe là où l'on meurt et n'est PAS repris par le
// mort à sa réapparition (sa position reste celle de sa mort un instant)
test('démolition : le drapeau lâché à la mort ne revient pas au mort', () => {
  const OX = ARENA.OFFSET;
  const ws = { OPEN: 1, readyState: 1, send() {} };
  const me = { p: [OX - 76, 0, 24], ry: 0, name: 'Testeur', ws, hp: 100, wpn: 5 };
  const players = new Map([['moi', me]]);
  const q = { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } };
  const arena = createArena({ players, broadcast: () => {}, q });
  let now = 2_000_000;
  arena.tick(now);
  arena.configure('moi', { mode: 'demolition', bots: 0, go: 1 }, now + 500);
  for (let i = 0; i < 20; i++) { now += 66; arena.tick(now); }
  const mine = arena._part?.('moi');
  const team = mine?.team ?? 0;
  const [fx, fz] = [team ? -64.5 : 64.5, 0]; // drapeau adverse : QG d'en face
  me.p = [OX + fx, 0, fz];
  let flags = null;
  ws.send = (data) => { const m = JSON.parse(data); if (m.t === 'arena' && m.f) flags = m.f; };
  for (let i = 0; i < 20; i++) { now += 66; arena.tick(now); }
  assert.equal(flags?.[1 - team]?.[0], 1, 'drapeau pris');
  arena.playerDied('moi', null, now);
  for (let i = 0; i < 20; i++) { now += 66; arena.tick(now); } // position pas encore mise à jour
  assert.equal(flags?.[1 - team]?.[0], 2, 'drapeau à terre, pas repris par le mort');
});
