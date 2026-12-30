// Dégâts des avions et des hélicoptères : règles (shared/coque.js) et arbitrage du serveur (server/src/coques.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { COQUES, PEINE, creerCoque, creerEpave, distanceCoque, etage, frapper, marge, part, pasEpave, rayonCoque, vieillir } from '../shared/coque.js';
import { creerCoques } from '../server/src/coques.js';

test('trois étages : fumée, feu, perdu ; chaque changement est annoncé une fois', () => {
  const c = creerCoque(1), vus = []; for (let i = 0; i < 40; i++) { const w = frapper(c, PEINE.canon); if (w >= 0) vus.push(w); }
  assert.deepEqual(vus, [1, 2, 3]); assert.equal(c.n, 0); assert.equal(etage(1), 0); assert.equal(etage(0), 3);
});
test('le Tigre encaisse un missile (il brûle), les autres non ; deux missiles suffisent', () => {
  for (const v of [0, 1, 3]) assert.equal(frapper(creerCoque(v), PEINE.missile), 3, COQUES[v].nom);
  const t = creerCoque(2); assert.equal(frapper(t, PEINE.missile), 2); assert.equal(frapper(t, PEINE.missile), 3);
});
test('au canon il faut tenir la cible une à deux secondes, au fusil un bon chargeur', () => {
  const coups = (v, p) => { const c = creerCoque(v); let n = 0; while (c.n > 0) { frapper(c, p); n++; } return n; };
  assert.ok(coups(1, PEINE.canon) * 0.075 > 0.9 && coups(1, PEINE.canon) * 0.075 < 1.6); assert.ok(coups(2, PEINE.canon) * 0.09 > 1.5 && coups(2, PEINE.canon) * 0.09 < 2.6);
  assert.ok(coups(1, PEINE.balle(30)) >= 30 && coups(1, PEINE.balle(30)) <= 40); assert.equal(coups(1, PEINE.roquette), 2); assert.equal(coups(2, PEINE.roquette), 3);
});
test('en feu, une quinzaine de secondes pour se poser ; posé, le feu s’éteint et la coque se répare', () => {
  const c = creerCoque(1); frapper(c, 66); assert.equal(c.e, 2); let t = 0; while (c.n > 0 && t < 60) { vieillir(c, 0.1, false); t += 0.1; } assert.ok(t > 12 && t < 18, `${t}`);
  const d = creerCoque(1); frapper(d, 70); for (let i = 0; i < 80; i++) vieillir(d, 0.1, true); assert.equal(d.e, 0); assert.equal(part(d), 1);
  const f = creerCoque(1); frapper(f, 40); vieillir(f, 30, false); assert.equal(f.n, 60, 'la fumée seule ne ronge rien');
});
test('on touche tout l’appareil : nez, queue, ailes ; pas le vide au-dessus de l’aile', () => {
  const bas = [0, -1, 0];
  assert.ok(rayonCoque(1, [0, 30, -7], bas) < 30); assert.ok(rayonCoque(1, [4.8, 30, 3], bas) < 30); assert.equal(rayonCoque(1, [4.8, 30, -5], bas), Infinity);
  assert.ok(rayonCoque(2, [0, 30, 7.5], bas) < 30); assert.ok(rayonCoque(3, [40, 2.5, 0], [-1, 0, 0]) < 40);
  assert.equal(rayonCoque(1, [0, 30, 0], [0, 1, 0]), Infinity, 'derrière le tireur'); assert.equal(rayonCoque(1, [0, 2, 0], [0, 0, -1]), 0, 'déjà dedans');
  assert.equal(marge(5), 0); assert.ok(marge(600) > 1.5 && marge(5000) <= 2.2);
  for (let v = 0; v < 4; v++) { assert.equal(distanceCoque(v, [0, 1.5, 0]), 0); const D = distanceCoque(v, [0, 50, 0]); assert.ok(D > 44 && D < 48.5, `${D}`); }
});
test('l’épave tombe : planée si on l’a quittée intacte, en vrille si elle est abattue, la même à 30 et 60 images/s', () => {
  const fin = (dt, feu, v) => { const E = creerEpave(v, [0, 500, 0], [0, 0, -150], feu); while (E.p[1] > 0) pasEpave(E, dt); return E; };
  for (const v of [1, 2]) { const a = fin(1 / 30, true, v), b = fin(1 / 60, true, v); assert.ok(Math.abs(a.p[2] - b.p[2]) < 25, `${a.p[2]} ${b.p[2]}`); assert.ok(a.t > 8 && a.t < 24, `${a.t}`); }
  assert.ok(Math.abs(fin(1 / 60, true, 2).w[1]) > 2); assert.equal(fin(1 / 60, false, 1).w[2], 0);
});

function monde() {
  const players = new Map(), recu = [], gagne = [];
  const j = (id, o) => { const e = { id, p: [0, 500, 0], veh: 0, vjet: 0, wpn: 1, ...o }; players.set(id, e); return e; };
  const C = creerCoques({ players, sendTo: (e, m) => e && recu.push([e.id, m]), pres: (p, r, m, sauf) => recu.push(['pres', m, sauf]), crediter: (par, id) => gagne.push([par, id]) });
  return { players, recu, gagne, j, C };
}
test('serveur : la coque va avec le vol, le pilote ne perd pas un point, l’étage part dans les états', () => {
  const { j, C, recu, gagne } = monde(), a = j('a', { veh: 2, vjet: 1 }), b = j('b', { veh: 2, vjet: 1, p: [0, 500, -400], hp: 100 }); let t = 1e6;
  C.suivre(a, {}, t); C.suivre(b, {}, t); for (let i = 0; i < 6; i++) assert.equal(C.tirer('a', a, 'b', b, { dmg: 32 }, t += 80), true);
  assert.equal(b.hp, 100); assert.equal(b.et, 1); assert.equal(b.coq.n, 58); assert.ok(recu.some(([id, m]) => id === 'b' && m.k === 58 && m.by === 'a') && recu.some(([id]) => id === 'a'));
  for (let i = 0; i < 20; i++) C.tirer('a', a, 'b', b, { dmg: 32 }, t += 80); assert.equal(b.et, 3); assert.deepEqual(gagne, [['a', 'b']], 'une seule victoire');
  b.veh = 0; C.suivre(b, {}, t); assert.equal(b.coq, null); assert.equal(C.tirer('a', a, 'b', b, { dmg: 32 }, t), false, 'à pied, le barème habituel'); b.veh = 2; C.suivre(b, {}, t); assert.equal(b.coq.n, 100);
});
test('serveur : le feu qui finit l’appareil compte pour le tireur ; posé, il se répare', () => {
  const { j, C, gagne } = monde(), a = j('a', { veh: 2, vjet: 2 }), b = j('b', { veh: 2, vjet: 2 }); const t = Date.now(); C.suivre(a, {}, t); C.suivre(b, {}, t);
  C.missile('a', 'b', t); assert.equal(b.et, 2); for (let i = 0; i < 25; i++) C.tick(1); assert.equal(b.et, 3); assert.deepEqual(gagne, [['a', 'b']]);
  C.missile('b', 'a', t); C.suivre(a, { ps: 1 }, t); for (let i = 0; i < 12; i++) C.tick(1); assert.equal(a.et, 0); assert.equal(a.coq.n, 150);
});
test('serveur : roquette crue seulement de qui en a une ; trop loin, rien ; cadence bornée', () => {
  const { j, C } = monde(), t = 1e6, b = j('b', { veh: 2, vjet: 2 }); C.suivre(b, {}, t);
  const pied = j('p', { wpn: 1 }), baz = j('z', { wpn: 5 }), loin = j('l', { p: [0, 500, 3000] });
  C.tirer('p', pied, 'b', b, { dmg: 30, r: 1 }, t); assert.equal(b.coq.n, 147); C.tirer('z', baz, 'b', b, { dmg: 100, r: 1 }, t); assert.equal(b.coq.n, 92); C.tirer('z', baz, 'b', b, { dmg: 100, r: 1 }, t + 100); assert.equal(b.coq.n, 92); C.tirer('l', loin, 'b', b, { dmg: 30 }, t); assert.equal(b.coq.n, 92);
});
test('serveur : épave relayée une fois, seulement d’un pilote qui volait', () => {
  const { j, C, recu } = monde(), a = j('a', { veh: 2, vjet: 1 }), t = 1e6, m = { g: 1, v: [0, 0, -150], f: 1 }; assert.equal(C.epave('a', a, m, t), false); C.suivre(a, {}, t);
  assert.equal(C.epave('a', a, { ...m, v: [0, NaN, 0] }, t), false); assert.equal(C.epave('a', a, { ...m, g: 9 }, t), false); assert.equal(C.epave('a', a, m, t + 500), true); assert.equal(C.epave('a', a, m, t + 600), false); assert.equal(recu.filter(([k]) => k === 'pres').length, 1);
});
