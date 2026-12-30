// Missiles guidés et leurres : vol et adversaire d'exercice (shared/missiles.js), arbitrage du serveur (server/src/missiles.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { GENRES, LEURRES, TOUCHE, cadence, creerAdversaire, creerMissile, creerReserve, avancerMissile, pasAdversaire, pointChaud, reste, trompe, virer } from '../shared/missiles.js';
import { creerMissiles } from '../server/src/missiles.js';
import { messageZone } from '../server/src/etats.js';

/** tire de l'origine vers une cible ; `pilote(c, dt, m)` la fait bouger */
function duel(k, c, dt, { pilote, leurreA = null, vitesse = 200 } = {}) {
  const l = Math.hypot(...c.p), m = creerMissile(k, [0, 0, 0], c.p.map((x) => x / l), vitesse); let lache = false;
  for (let t = 0; t < 20; t += dt) {
    pilote?.(c, dt, m); if (leurreA != null && !lache && reste(m, c) < leurreA) { lache = true; if (trompe(m, c.p)) m.leurre = pointChaud(c.p, c.v); }
    const w = avancerMissile(m, c, dt); if (w) return { w, t, m };
    for (let i = 0; i < 3; i++) { c.p[i] += c.v[i] * dt; if (m.leurre) m.leurre.p[i] += m.leurre.v[i] * dt; }
  }
  return { w: null };
}
const virage = (w) => (c, dt) => { const s = Math.hypot(...c.v), d = c.v.map((x) => x / s), dr = [-d[2], 0, d[0]]; virer(d, dr, w * dt); for (let i = 0; i < 3; i++) c.v[i] = d[i] * s; };

test('sans leurres, un missile tiré à portée arrive (droit, virage, de face, en fuite)', () => {
  for (const dt of [1 / 30, 1 / 60, 0.033]) for (const k of ['rafale', 'tigre']) for (const part of [0.15, 0.4, 0.65]) for (const v of k === 'rafale' ? [[0, 0, -230], [180, 20, 90], [-260, 0, 0]] : [[0, 0, -60], [55, 5, 30], [-60, 0, 0], [0, 0, 0]]) for (const pilote of [undefined, v.some(Boolean) ? virage(0.4) : undefined]) {
    const D = GENRES[k].portee * part, r = duel(k, { p: [0, 40, -D], v: [...v] }, dt, { pilote });
    assert.equal(r.w, 'but', `${k} à ${D} m, cible ${v}, virage ${!!pilote}, pas ${dt.toFixed(3)} : ${r.w}`);
  }
});

test('leurres lâchés à temps : le missile les suit ; trop tard, il ne se trompe plus', () => {
  for (const k of ['rafale', 'tigre']) for (const s of [0.7, 1.5, 2.5]) assert.equal(duel(k, { p: [0, 60, -1600], v: [0, 0, -120] }, 1 / 60, { leurreA: s }).w === 'but', false, `${k} ${s} s`);
  assert.equal(duel('rafale', { p: [0, 60, -1600], v: [0, 0, -120] }, 1 / 60, { leurreA: 0.05 }).w, 'but');
  assert.equal(trompe({ p: [0, 0, 0], leurre: null }, [0, 0, LEURRES.pres - 1]), false);
});

test('raté : il ne tourne pas en rond', () => { const m = creerMissile('tigre', [0, 0, 0], [0, 0, -1], 100); m.t = 1.2; m.s = 400; assert.equal(avancerMissile(m, { p: [0, 0, 200], v: [0, 0, 0] }, 1 / 60), 'perdu'); });

test('réserve : elle se refait une unité à la fois', () => {
  const R = creerReserve(2, 10); assert.ok(R.prendre(0)); assert.ok(R.prendre(1000)); assert.ok(!R.prendre(2000)); assert.equal(R.part(5000), 0.5);
  assert.equal(R.maj(10000), 1); assert.equal(R.maj(19999), 1); assert.equal(R.maj(20000), 2); assert.equal(R.maj(1e6), 2); assert.ok(R.prendre(1e6)); assert.equal(R.part(1e6 + 1000), 0.1);
});

test('le bip accélère quand le missile approche', () => { let a = Infinity; for (const k of [1, 2]) { assert.ok(cadence(k) < a); a = cadence(k); } for (const s of [5, 3, 1.5, 0.5]) { assert.ok(cadence(3, s) <= a, `${s}`); a = cadence(3, s); } assert.ok(cadence(3, 0.2) < 0.1); });

test('l’adversaire vole, vise, tire, et ne rentre jamais dans le relief', () => {
  const sol = (x, z) => 200 + 260 * Math.sin(x / 900) * Math.cos(z / 1100);
  for (const k of ['rafale', 'tigre']) for (const mouv of ['droit', 'tourne', 'pose']) {
    const J = { p: [0, 700, 0], v: [0, 0, mouv === 'pose' ? 0 : k === 'rafale' ? -200 : -40] }, A = creerAdversaire(k, [300, 800, k === 'rafale' ? -2200 : -700], 0); J.s = Math.hypot(...J.v); let tirs = 0, vise = 0, loin = 0;
    for (let t = 0; t < 120; t += 1 / 30) { if (mouv === 'tourne') virage(0.25)(J, 1 / 30); const r = pasAdversaire(A, J, null, sol, 1 / 30); if (r === 'tir') tirs++; if (r === 'vise') vise++; for (let i = 0; i < 3; i++) J.p[i] += J.v[i] / 30; J.p[1] = Math.max(J.p[1], sol(J.p[0], J.p[2]) + 120); assert.ok(A.p[1] > sol(A.p[0], A.p[2]) + 4, `${k} ${mouv} : dans le sol à ${t.toFixed(1)} s`); loin = Math.max(loin, Math.hypot(A.p[0] - J.p[0], A.p[2] - J.p[2])); }
    assert.ok(tirs >= 2 && tirs <= 10, `${k} ${mouv} : ${tirs} tirs`); assert.ok(vise > 20); assert.ok(loin < 7000, `${k} ${mouv} : parti à ${loin | 0} m`);
  }
});

function salle() {
  const recus = {}, coups = [], players = new Map(), E = (id, veh, vjet, p) => { players.set(id, { id, name: id, veh, vjet, p, eq: 0, hp: 100 }); recus[id] = []; };
  E('raf', 2, 1, [0, 500, 0]); E('tig', 2, 2, [0, 520, -1500]); E('auto', 1, 0, [300, 0, -900]); E('pied', 0, 0, [100, 0, -500]); E('loin', 1, 0, [30000, 0, 0]);
  const M = creerMissiles({ players, sendTo: (e, o) => recus[e.id].push(o), blesser: (a, b, d) => coups.push([a, b, d]) }); return { M, players, recus, coups, P: (id) => players.get(id) };
}
const voler = (s, now, sec) => { s.M.tick(now); for (let t = 66; t < sec * 1000; t += 66) { for (const e of s.players.values()) s.M.suivre(e, [...e.p], now + t); s.M.tick(now + t); } return now + sec * 1000; };

test('serveur : on ne vise que les véhicules, depuis un avion armé, à portée', () => {
  const s = salle(), T = 1e6; assert.ok(s.M.viser('raf', s.P('raf'), { c: 'tig', k: 1 }, T)); assert.deepEqual(s.recus.tig, [{ t: 'mlock', id: 'raf', k: 1 }]);
  assert.ok(!s.M.viser('raf', s.P('raf'), { c: 'pied', k: 1 }, T + 500)); assert.ok(!s.M.viser('auto', s.P('auto'), { c: 'raf', k: 1 }, T)); assert.ok(!s.M.viser('raf', s.P('raf'), { c: 'loin', k: 2 }, T + 900)); assert.ok(!s.M.viser('raf', s.P('raf'), { c: 'raf', k: 2 }, T + 900));
  assert.ok(!s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 'x', 0] }, T)); assert.ok(!s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, 0] }, T)); s.P('tig').eq = 128; assert.ok(!s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, -1] }, T));
});

test('serveur : tir, corrections, coup au but ; une voiture prend tout', () => {
  const s = salle(); assert.ok(s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, -1] }, 1e6)); assert.equal(s.recus.tig[0].t, 'mis'); assert.equal(s.recus.loin.length, 0);
  let t = voler(s, 1e6, 8); assert.deepEqual(s.coups, [['raf', 'tig', 100]]); assert.ok(s.recus.raf.some((m) => m.t === 'mup')); assert.equal(s.recus.raf.at(-1).w, 'but'); assert.equal(s.M.vols.size, 0);
  assert.ok(s.M.tirer('tig', s.P('tig'), { c: 'auto', d: [0.4, -0.6, 0.6] }, t)); voler(s, t, 8); assert.deepEqual(s.coups[1], ['tig', 'auto', 100]);
});

test('serveur : leurres, réserve de missiles, mur, cible sortie de son véhicule', () => {
  const s = salle(); let t = 1e6; s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, -1] }, t); s.M.tick(t); s.M.tick(t + 200);
  assert.ok(s.M.leurrer('tig', s.P('tig'), t + 300)); assert.ok(s.recus.raf.some((m) => m.t === 'mdev')); assert.ok(!s.M.leurrer('auto', s.P('auto'), t)); assert.ok(!s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, -1] }, t + 1200), 'verrouillage impossible pendant les leurres');
  t = voler(s, t + 300, 9); assert.equal(s.coups.length, 0); assert.ok(s.M.leurrer('tig', s.P('tig'), t)); assert.ok(!s.M.leurrer('tig', s.P('tig'), t + 100));
  t += 60000; let n = 0; for (let i = 0; i < 8; i++) if (s.M.tirer('raf', s.P('raf'), { c: 'tig', d: [0, 0, -1] }, t + i * 800)) n++; assert.equal(n, GENRES.rafale.stock);
  const i = [...s.M.vols.keys()][0]; assert.ok(!s.M.mur('tig', { i })); assert.ok(s.M.mur('raf', { i })); assert.equal(s.recus.raf.at(-1).w, 'mur');
  s.P('tig').veh = 0; s.M.tick(t + 9000); assert.equal(s.M.vols.size, 0); assert.equal(s.coups.length, 0);
});

test('un avion est vu à plein débit de loin ; les piétons non', () => {
  const l = [{ x: 3000, z: 0, frais: true, txt: '"avion"', v: 2 }, { x: 2000, z: 0, frais: true, txt: '"auto"', v: 1 }, { x: 900, z: 0, frais: true, txt: '"pied"', v: 0 }];
  assert.equal(messageZone(l, 0, 0, false), '{"t":"states","s":["avion"]}'); assert.equal(messageZone(l, 0, 0, false, true), '{"t":"states","s":["avion","auto"]}'); assert.ok(TOUCHE < 15);
});
