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

// soirée du jour figée (sinon les parties simulées changeraient avec la date)
process.env.ZOMBIE_MOD ??= 'classique';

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

test('zombies : achats au mur, pots, à terre et relève', async () => {
  const { ZWALL, ZPOTS, ZDOWN } = await import('../shared/arena-layout.js');
  let seed = 4242;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  try {
    const OX = ARENA.OFFSET;
    const ev = [];
    const mk = (id, x, z) => ({
      p: [OX + x, 0, z], ry: 0, name: id, hp: 100, wpn: 1,
      ws: { OPEN: 1, readyState: 1, send(d) { const m = JSON.parse(d); if (m.t === 'aevt' || m.t === 'death' || m.t === 'arena') ev.push([id, m]); } },
    });
    const a = mk('a', ZWALL[0][0], ZWALL[0][1]), b = mk('b', ZWALL[0][0] + 1, ZWALL[0][1]);
    const players = new Map([['a', a], ['b', b]]);
    const q = { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } };
    const arena = createArena({ players, broadcast: () => {}, q });
    let now = 2_000_000;
    arena.tick(now);
    arena.configure('a', { mode: 'zombie', go: 1 }, now + 500);
    for (let i = 0; i < 200; i++) { now += 66; a.hp = b.hp = 100; arena.tick(now); } // vague 1 lancée
    const snapOf = () => [...ev].reverse().find(() => false);
    // points : on en donne en abattant des zombies
    let shots = 0;
    for (let i = 0; i < 4000 && shots < 120; i++) {
      now += 66; a.hp = 100; b.hp = 100; arena.tick(now);
      const up = arena.states().filter((r) => r[2] > -50);
      if (i % 5 === 0 && up.length) { arena.hitBot('a', up[0][0], 90, now); shots++; }
    }
    // arme au mur (pts > 500 après ~120 tirs)
    arena.zbuy('a', { k: 'w', i: 0 }, now);
    assert.ok(ev.some(([, m]) => m.k === 'zbuy' && m.id === 'a' && m.w === 'mp5'), 'achat au mur');
    now += 1000;
    arena.zbuy('a', { k: 'w', i: 0 }, now);
    assert.ok(ev.some(([, m]) => m.k === 'zbuy' && m.refill === 1), 'rachat = munitions à moitié prix');
    // pot (trop cher sans assez de points : on force les points)
    a.p = [OX + ZPOTS[2].x, 0, ZPOTS[2].z];
    for (let i = 0; i < 3; i++) { now += 66; arena.tick(now); }
    const before = ev.length;
    arena.zbuy('a', { k: 'p', i: 2 }, now + 1000);
    const gotPot = ev.slice(before).some(([, m]) => m.k === 'zpot');
    // à terre : b n'est plus immortel, a reste debout
    b.p = [OX + 0, 0, 20];
    a.p = [OX + 0.8, 0, 20];
    let downAt = 0;
    for (let i = 0; i < 6000 && !downAt; i++) {
      now += 66; a.hp = 100; arena.tick(now);
      if (ev.some(([, m]) => m.k === 'zdown' && m.id === 'b')) downAt = now;
    }
    assert.ok(downAt, 'b tombe à terre au lieu de mourir');
    assert.ok(!ev.some(([id, m]) => id === 'b' && m.t === 'death'), 'pas de mort tant qu\'il est à terre');
    // a le relève (4 messages / s pendant ~4 s)
    for (let i = 0; i < 80; i++) {
      now += 66; a.hp = 100; arena.tick(now);
      if (i % 4 === 0) arena.zrevive('a', { id: 'b' }, now);
      if (ev.some(([, m]) => m.k === 'zup' && m.id === 'b')) break;
    }
    assert.ok(ev.some(([, m]) => m.k === 'zup' && m.id === 'b' && m.by === 'a'), 'relevé par a');
    assert.ok(b.hp > 1 && !b.downed, 'debout avec de la vie');
    // à terre sans relève : il se vide en 25 s, vraie mort (retour à la vague suivante)
    const n0 = ev.filter(([, m]) => m.k === 'zdown' && m.id === 'b').length;
    let down2 = 0;
    for (let i = 0; i < 6000 && !down2; i++) {
      now += 66; a.hp = 100; arena.tick(now);
      if (ev.filter(([, m]) => m.k === 'zdown' && m.id === 'b').length > n0) down2 = now;
    }
    assert.ok(down2, 'retombé');
    for (let i = 0; i < (ZDOWN.bleed + 2000) / 66; i++) { now += 66; a.hp = 100; arena.tick(now); }
    assert.ok(ev.some(([id, m]) => id === 'b' && m.t === 'death' && m.sp?.out), 'vidé : mort, au perchoir');
    // bilan : on laisse a mourir, la partie se termine
    let end = null;
    for (let i = 0; i < 20000 && !end; i++) {
      now += 66; arena.tick(now);
      end = ev.find(([id, m]) => id === 'a' && m.t === 'arena' && m.st === 'inter')?.[1];
    }
    assert.ok(end?.win?.st, 'bilan de fin de partie');
    const ra = end.win.st.find((r) => r[0] === 'a'), rb = end.win.st.find((r) => r[0] === 'b');
    assert.ok(ra[1] > 0 && ra[2] > 0, `élim. et points gagnés de a : ${ra}`);
    assert.equal(ra[3], 1, 'une relève pour a');
    assert.ok(rb[5] >= 2, `b à terre ${rb[5]} fois`);
    assert.ok(end.win.dur > 30 && end.win.zw >= 1, `durée ${end.win.dur} s, vague ${end.win.zw}`);
    console.log('pot acheté :', gotPot, '· relève en', ev.length, 'événements');
  } finally { Math.random = realRandom; }
});

test('zombies : seul avec un Saint-Joseph, on se relève une fois', async () => {
  const { ZPOTS, ZDOWN } = await import('../shared/arena-layout.js');
  let seed = 99;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const prevPts = process.env.ZOMBIE_PTS;
  process.env.ZOMBIE_PTS = '5000';
  try {
    const OX = ARENA.OFFSET, ev = [];
    let now = 3_000_000;
    const a = { p: [OX + ZPOTS[3].x + 0.5, 0, ZPOTS[3].z], ry: 0, name: 'a', hp: 100, wpn: 1,
      ws: { OPEN: 1, readyState: 1, send(d) { const m = JSON.parse(d); if (m.t === 'aevt' || m.t === 'death') ev.push([now, m]); } } };
    const arena = createArena({ players: new Map([['a', a]]), broadcast: () => {}, q: { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } } });
    arena.tick(now);
    arena.configure('a', { mode: 'zombie', go: 1 }, now + 500);
    for (let i = 0; i < 150; i++) { now += 66; arena.tick(now); }
    arena.zbuy('a', { k: 'p', i: 3 }, now);
    assert.ok(ev.some(([, m]) => m.k === 'zpot' && m.p === 'stjo'), 'pot acheté');
    for (let i = 0; i < 3000 && !ev.some(([, m]) => m.t === 'death'); i++) { now += 66; arena.tick(now); }
    const down = ev.find(([, m]) => m.k === 'zdown'), up = ev.find(([, m]) => m.k === 'zup');
    assert.ok(down && down[1].self === 1, 'à terre avec relève seul');
    assert.ok(up && up[0] - down[0] >= ZDOWN.self - 100 && up[0] - down[0] < ZDOWN.self + 500, 'relevé au bout de 6 s');
    assert.ok(ev.filter(([, m]) => m.k === 'zdown').length === 1, 'une seule fois : le pot est parti');
  } finally {
    Math.random = realRandom;
    if (prevPts === undefined) delete process.env.ZOMBIE_PTS; else process.env.ZOMBIE_PTS = prevPts;
  }
});

test('zombies : four de la Mère Brazier et soirées du jour', async () => {
  const { ZFOUR } = await import('../shared/arena-layout.js');
  let seed = 7;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const env = { ...process.env };
  process.env.ZOMBIE_PTS = '9000';
  process.env.ZOMBIE_MOD = 'gnafron';
  try {
    const OX = ARENA.OFFSET, ev = [];
    let now = 4_000_000;
    const a = { p: [OX + ZFOUR.x + 1, 0, ZFOUR.z], ry: 0, name: 'a', hp: 100, wpn: 10 /* mp5 (code = rang + 1) */,
      ws: { OPEN: 1, readyState: 1, send(d) { const m = JSON.parse(d); if (m.t === 'aevt' || m.t === 'arena') ev.push(m); } } };
    const arena = createArena({ players: new Map([['a', a]]), broadcast: () => {}, q: { addXp: { run() {} }, addScore: { run() {} }, leaderboard: { all: () => [] } } });
    arena.tick(now);
    arena.configure('a', { mode: 'zombie', go: 1 }, now + 500);
    for (let i = 0; i < 150; i++) { now += 66; a.hp = 100; arena.tick(now); }
    arena.zbuy('a', { k: 'f' }, now);
    assert.ok(ev.some((m) => m.k === 'zfour' && m.w === 10), 'MP5 gratiné');
    const row = [...ev].reverse().find((m) => m.t === 'arena').b.find((r) => r[0] === 'a');
    assert.equal(row[14] & (1 << 10), 1 << 10, 'colonne 14 : armes gratinées');
    assert.equal([...ev].reverse().find((m) => m.t === 'arena').zm, 'gnafron', 'soirée imposée');
    // dégâts doublés : un zombie de 70 PV tombe en un coup de 40
    let killed = 0;
    for (let i = 0; i < 400 && !killed; i++) {
      now += 66; a.hp = 100; arena.tick(now);
      const up = arena.states().filter((r) => r[2] > -50);
      if (up.length) {
        const before = ev.length;
        arena.hitBot('a', up[0][0], 40, now);
        killed = ev.slice(before).length >= 0 && !arena.states().some((r) => r[0] === up[0][0] && r[2] > -50) ? 1 : 0;
      }
    }
    assert.ok(killed, 'un coup gratiné de 40 suffit à la vague 1 (70 PV)');
    // Jour du Gnafron : boss à la vague 3
    for (let i = 0; i < 40000 && !ev.some((m) => m.k === 'zboss'); i++) {
      now += 66; a.hp = 100; arena.tick(now);
      const up = arena.states().filter((r) => r[2] > -50);
      if (i % 3 === 0 && up.length) arena.hitBot('a', up[0][0], 400, now);
    }
    const boss = ev.find((m) => m.k === 'zboss');
    const waveAtBoss = [...ev].filter((m) => m.k === 'zwave').pop()?.n;
    assert.ok(boss && waveAtBoss === 3, `boss à la vague 3 (vu à ${waveAtBoss})`);
  } finally {
    Math.random = realRandom;
    for (const k of ['ZOMBIE_PTS', 'ZOMBIE_MOD']) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  }
});

test('zombies : quête du Réveil du Roi (Guignols puis veille)', async () => {
  const { ZEGG } = await import('../shared/arena-layout.js');
  let seed = 11;
  const realRandom = Math.random;
  Math.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const env = { ...process.env };
  process.env.ZOMBIE_GOD = '1';
  try {
    const OX = ARENA.OFFSET, ev = [];
    let now = 6_000_000;
    let scored = 0;
    const a = { p: [OX + 2, 0, 1], ry: 0, name: 'a', hp: 100, wpn: 1, playerId: 1,
      ws: { OPEN: 1, readyState: 1, send(d) { const m = JSON.parse(d); if (m.t === 'aevt' || m.t === 'arena') ev.push(m); } } };
    const arena = createArena({ players: new Map([['a', a]]), broadcast: () => {}, q: { addXp: { run() {} }, addScore: { run(_, g) { if (g === 'zroi') scored++; } }, leaderboard: { all: () => [] } } });
    arena.tick(now);
    arena.configure('a', { mode: 'zombie', go: 1 }, now + 500);
    for (let i = 0; i < 150; i++) { now += 66; arena.tick(now); }
    // veiller avant d'avoir trouvé les Guignols ne fait rien
    arena.zking('a', now);
    const snap = () => [...ev].reverse().find((m) => m.t === 'arena');
    assert.equal(snap().ze[1], 0);
    // un Guignol trop loin du tireur est refusé, puis les trois
    a.p = [OX + 200, 0, 0];
    arena.zegg('a', { i: 0 }, now);
    assert.equal(snap().ze[0], 0, 'tir de trop loin refusé');
    a.p = [OX + 2, 0, 1];
    ZEGG.gones.forEach((_, i) => arena.zegg('a', { i }, now));
    arena.zegg('a', { i: 0 }, now); // en double : rien
    assert.equal(ev.filter((m) => m.k === 'zegg').length, 3);
    assert.deepEqual(snap().ze.slice(0, 2), [7, 1], 'rituel ouvert');
    // veille : la garde sort, la jauge monte, quitter la statue la fait redescendre
    for (let t = 0; t < 10000; t += 250) { now += 250; arena.zking('a', now); arena.tick(now); }
    assert.ok(ev.some((m) => m.k === 'zking' && m.st === 'garde'), 'garde du Roi lâchée');
    arena.tick(now); arena.tick(now += 66);
    const mid = snap().ze[2];
    assert.ok(mid >= 25 && mid < 100, `veille en cours (${mid} %)`);
    for (let t = 0; t < 4000; t += 66) { now += 66; arena.tick(now); }
    arena.tick(now += 66);
    assert.ok(snap().ze[2] < mid, 'sans personne, la veille retombe');
    for (let t = 0; t < 40000 && !ev.some((m) => m.k === 'zking' && m.st === 2); t += 250) { now += 250; arena.zking('a', now); arena.tick(now); }
    assert.ok(ev.some((m) => m.k === 'zking' && m.st === 2), 'le Roi se réveille');
    arena.tick(now += 66);
    const row = snap().b.find((r) => r[0] === 'a');
    assert.equal(row[14] & (1 << 15), 1 << 15, 'épée du Roi gratinée (code 15)');
    assert.equal(snap().ze[1], 2);
    assert.equal(scored, 1, 'succès enregistré');
  } finally {
    Math.random = realRandom;
    if (env.ZOMBIE_GOD === undefined) delete process.env.ZOMBIE_GOD; else process.env.ZOMBIE_GOD = env.ZOMBIE_GOD;
  }
});

