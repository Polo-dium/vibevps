// Guidage laser du Rafale : vol de la bombe (shared/guidage.js) et relais du serveur (server/src/laser.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { LASER, fenetre, pasBombe, tempsChute } from '../shared/guidage.js';
import { creerLasers } from '../server/src/laser.js';

const chute = (p, v, c, dt) => { let t = 0; while (p[1] > (c?.[1] ?? 0) && t < 30) { pasBombe(p, v, c, dt); t += dt; } return t; };
const depart = (d, alt, ecart = 0) => ({ p: [ecart, alt, d], v: [0, -5, -190], c: [0, 12, 0] });

test('dans la fenêtre, la bombe arrive sur le laser (30, 60 et 144 images/s)', () => {
  for (const dt of [1 / 30, 1 / 60, 1 / 144]) for (const alt of [90, 220, 420]) for (let d = 100; d < 2000; d += 90) for (const e of [0, 60, -150]) {
    const { p, v, c } = depart(d, alt, e);
    if (fenetre(p, v, c).etat !== 'larguer') continue;
    chute(p, v, c, dt);
    assert.ok(Math.hypot(p[0], p[2]) < LASER.but * 0.6, `alt ${alt}, à ${d} m, écart ${e} : manqué de ${Math.hypot(p[0], p[2]).toFixed(1)} m`);
  }
});

test('la fenêtre s’ouvre puis se ferme, assez longtemps pour appuyer', () => {
  for (const alt of [150, 300]) {
    const suite = []; for (let d = 2400; d > -300; d -= 190 / 20) { const { p, v, c } = depart(d, alt); suite.push(fenetre(p, v, c).etat); }
    assert.equal(suite[0], 'loin'); assert.equal(suite.at(-1), 'depasse');
    const n = suite.filter((s) => s === 'larguer').length / 20; assert.ok(n > 0.9, `${alt} m : ${n.toFixed(1)} s`);
  }
  const { v, c } = depart(300, 30); assert.equal(fenetre([0, 30, 300], v, c).etat, 'bas');
});

test('hors fenêtre, elle corrige sans se téléporter ; sans laser, elle tombe droit', () => {
  const { p, v, c } = depart(400, 200, 900); chute(p, v, c, 1 / 60); assert.ok(Math.hypot(p[0], p[2]) > 60);
  const b = depart(0, 200); chute(b.p, b.v, null, 1 / 60); assert.equal(b.p[0], 0); assert.ok(Math.abs(b.v[2] + 190) < 1e-9);
  assert.ok(Math.abs(tempsChute(100, 0, 100)) < 1e-9);
});

function salle() {
  const recus = {}, crews = { a: 'croix-rousse', b: 'croix-rousse', c: 'guillotiere', d: null };
  const players = new Map(['a', 'b', 'c', 'd'].map((k, i) => [k, { playerId: k, name: k.toUpperCase(), p: [i * 20, 0, 0] }]));
  for (const k of players.keys()) recus[k] = [];
  const L = creerLasers({ players, crewOf: (id) => crews[id], sendTo: (e, o) => recus[e.playerId].push(o) });
  return { players, recus, L, vider: () => { for (const k in recus) recus[k].length = 0; } };
}
const T = 1e6;

test('seul le crew voit le laser ; ceux d’en dessous sont prévenus', () => {
  const { players, recus, L } = salle();
  assert.equal(L.poser('a', players.get('a'), { p: [50, 3, 10] }, T), true);
  assert.deepEqual(recus.a.map((m) => m.t), ['laser']); assert.deepEqual(recus.b.map((m) => m.t), ['laser']);
  assert.deepEqual(recus.c.map((m) => m.t), ['laserVu']); assert.equal(recus.c[0].name, undefined);
  assert.equal(L.poser('a', players.get('a'), { p: [60, 3, 10] }, T + 500), false); // trop vite
  assert.equal(L.poser('b', players.get('b'), { p: [3000, 3, 10] }, T), false); // trop loin
  assert.equal(L.poser('b', players.get('b'), { p: ['x', 3, 10] }, T), false);
  players.get('c').p = [20000, 0, 0]; assert.equal(L.poser('c', players.get('c'), { p: [20010, 3, 0] }, T), false); // arène
});

test('coup au but : poseur récompensé, laser consommé ; un autre crew ne le prend pas', () => {
  const { players, recus, L, vider } = salle(); L.poser('a', players.get('a'), { p: [50, 3, 10] }, T); vider();
  assert.equal(L.impact('c', players.get('c'), [50, 3, 11], 1, T + 9), null);
  assert.equal(L.impact('b', players.get('b'), [90, 3, 11], 1, T + 9), null); // à côté
  assert.equal(L.impact('b', players.get('b'), [52, 3, 11], 2, T + 9), 'a');
  assert.deepEqual(recus.a[0], { t: 'laserFin', id: 'a', but: 1, par: 'B', elim: 2 }); assert.equal(recus.b.length, 1); assert.equal(recus.c.length, 0);
  assert.equal(L.lasers.size, 0);
});

test('sans crew : son propre laser marche, sans prime ; extinction, départ, arrivée', () => {
  const { players, recus, L, vider } = salle(), d = players.get('d');
  L.poser('d', d, { p: [70, 3, 0] }, T); assert.equal(recus.d.length, 1); assert.equal(recus.a.filter((m) => m.t === 'laser').length, 0);
  assert.equal(L.impact('d', d, [70, 3, 0], 1, T + 5), null); assert.equal(recus.d.at(-1).but, 1);
  L.poser('a', players.get('a'), { p: [50, 3, 10] }, T); vider(); L.accueillir('b', players.get('b'), T + 1000); assert.equal(recus.b[0].ms, LASER.duree - 1000);
  L.tick(T + LASER.duree - 1); assert.equal(L.lasers.size, 1); L.tick(T + LASER.duree); assert.equal(L.lasers.size, 0); assert.equal(recus.b.at(-1).t, 'laserFin');
  L.poser('a', players.get('a'), { p: [50, 3, 10] }, T + 9e5); players.delete('a'); L.partir('a'); assert.equal(recus.b.at(-1).t, 'laserFin');
});

test('largage relayé à ceux d’en dessous, une fois, et près de l’avion', () => {
  const { players, recus, L } = salle(), a = players.get('a'), m = { p: [10, 300, 0], v: [0, -5, -190], c: [50, 3, 10] };
  assert.equal(L.larguer('a', a, m, T), true); assert.equal(recus.b[0].t, 'largue'); assert.equal(recus.a.length, 0);
  assert.equal(L.larguer('a', a, m, T + 100), false); assert.equal(L.larguer('b', players.get('b'), { ...m, p: [2000, 300, 0] }, T), false);
});
