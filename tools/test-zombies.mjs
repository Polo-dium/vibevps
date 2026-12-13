// Banc du mode zombies v2 (arène) : une partie simulée côté serveur, un
// joueur immortel qui abat les zombies à intervalles réguliers. On vérifie
// que les vagues montent, que les spécialistes (Gros Bouchon, cracheur,
// kamikaze) et le boss apparaissent, crachent, chargent, frappent, et que le
// boss tombe — sans exception.
//   node --test tools/test-zombies.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../server/src/arena.js';
import { ARENA } from '../shared/arena-layout.js';

test('zombies v2 : vagues, spécialistes et boss', () => {
  // hasard du serveur rendu reproductible (portes, types, bonus)
  let seed = 20261213;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  try { run(); } finally { Math.random = realRandom; }
});

function run() {
  const OX = ARENA.OFFSET;
  const seen = { aevt: {}, boom: {}, kinds: new Set(), bossHp: 0, maxWave: 0, hpHits: 0 };
  const ws = {
    OPEN: 1, readyState: 1,
    send(data) {
      const m = JSON.parse(data);
      if (m.t === 'aevt') seen.aevt[m.k] = (seen.aevt[m.k] ?? 0) + 1;
      if (m.t === 'boom') seen.boom[m.k] = (seen.boom[m.k] ?? 0) + 1;
      if (m.t === 'hp' && m.id === 'moi') seen.hpHits++;
      if (m.t === 'arena') {
        for (const [, c] of m.zk ?? []) seen.kinds.add(c);
        if (m.zbo) seen.bossHp = Math.max(seen.bossHp, m.zbo[2]);
        if (m.zw) seen.maxWave = Math.max(seen.maxWave, m.zw.n);
      }
    },
  };
  const me = { p: [OX + 2, 0, 6], ry: 0, name: 'Testeur', ws, hp: 100, wpn: 1 };
  const players = new Map([['moi', me]]);
  const q = {
    addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] },
  };
  const arena = createArena({ players, broadcast: () => {}, q });
  let now = 1_000_000;
  arena.tick(now); // il entre
  arena.configure('moi', { mode: 'zombie', bots: 4, diff: 1, go: 1 }, now + 500);
  const step = 66;
  let shootAt = 0;
  for (let i = 0; i < (35 * 60 * 1000) / step; i++) {
    now += step;
    me.hp = 1e9; // immortel : le banc teste les zombies, pas le joueur
    arena.tick(now);
    const rows = arena.states();
    if (now >= shootAt) {
      shootAt = now + 650;
      // il tire sur un zombie debout au hasard, assez lentement pour que la
      // horde arrive au contact (charges, crachats, fûts, poings du boss)
      const alive = rows.filter((r) => r[2] > -50).map((r) => r[0]);
      if (alive.length) arena.hitBot('moi', alive[Math.floor((i * 7919) % alive.length)], 90, now);
    }
    if (seen.aevt.zbossdown >= 2 && seen.boom.a > 0) break;
  }
  console.log('vague max', seen.maxWave, 'types', [...seen.kinds].sort().join(','), 'aevt', JSON.stringify(seen.aevt), 'boom', JSON.stringify(seen.boom), 'pv boss', seen.bossHp, 'coups reçus', seen.hpHits);
  assert.ok(seen.maxWave >= 10, 'les vagues doivent monter');
  // réserve de 25 corps en solo ; les corps couchés sous le sol ne partent
  // qu'au tour lent (toutes les 2 s)
  const rows = arena.states(true), fast = arena.states(false);
  assert.equal(rows.length, 25, 'réserve de corps en solo');
  assert.ok(fast.every((r) => r[2] > -50), 'tour rapide : seulement les zombies debout');
  for (const c of [1, 2, 3, 4, 9]) assert.ok(seen.kinds.has(c), `type ${c} jamais vu`);
  assert.ok(seen.aevt.zboss >= 2 && seen.aevt.zbossdown >= 2, 'le boss doit apparaître et tomber (vagues 5 et 10)');
  assert.ok((seen.boom.a ?? 0) > 0, 'le cracheur doit cracher');
  assert.ok((seen.boom.z ?? 0) > 0, 'les fûts doivent sauter');
  assert.ok(seen.bossHp >= 2000, 'le boss doit être costaud');
  assert.ok((seen.aevt.zcharge ?? 0) > 0, 'le Gros Bouchon doit charger');
  assert.ok((seen.boom.m ?? 0) > 0, 'le boss doit frapper au sol');
}
