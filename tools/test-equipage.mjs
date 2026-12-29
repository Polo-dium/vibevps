import test from 'node:test';
import assert from 'node:assert/strict';
import { MONTER, SIEGES, SOUTE, marcher, siegeLibre, siegeSuivant } from '../shared/equipage.js';
import { creerEquipages } from '../server/src/equipages.js';

const monde = () => {
  const players = new Map(), dits = [], j = (id, p, o = {}) => { const e = { id, p, veh: 0, vjet: 0, ...o }; players.set(id, e); return e; };
  const E = creerEquipages({ players, broadcast: (o) => dits.push(o), sendTo: (e, o) => dits.push({ ...o, a: e.id }) });
  return { players, dits, j, E, monter: (id, h, s) => E.recevoir(id, players.get(id), { h, s }), etat: (id, o) => { Object.assign(players.get(id), o); E.suivre(id, players.get(id)); } };
};

test('la soute : on va d’une porte à l’autre sans en sortir', () => {
  const p = [-0.5, -1]; for (let i = 0; i < 100; i++) marcher(p, 0.05, 0.02); assert.equal(p[0], SOUTE.x); assert.equal(p[1], SOUTE.z1);
  const q = [-0.5, -1]; for (let i = 0; i < 40; i++) marcher(q, 0.05, 0, [0.5, -1]); assert.ok(q[0] < 0.12, 'on ne traverse pas l’autre passager'); marcher(q, -0.05, 0, [0.5, -1]); assert.ok(q[0] < 0.1);
});
test('la place prise est celle devant laquelle on se tient', () => {
  assert.equal(siegeLibre(3, [], [-2.4, -1]), 1); assert.equal(siegeLibre(3, [], [2.4, -0.8]), 2); assert.equal(siegeLibre(3, [], [-2, -4]), 0);
  assert.equal(siegeLibre(3, [null, 'a', null], [-2.4, -1]) === 1, false); assert.equal(siegeLibre(2, ['a'], [0, 0]), -1); assert.equal(siegeLibre(1, [], [0, 0]), -1);
  assert.equal(siegeSuivant(3, ['a', 'x', null], 1), 2); assert.equal(siegeSuivant(2, ['a'], 0), -1);
});
test('monter, changer de place, être plein', () => {
  const m = monde(); m.j('pil', [0, 0, 0], { veh: 2, vjet: 3 }); for (const i of ['a', 'b', 'c', 'd']) m.j(i, [3, 0, 0]);
  m.monter('a', 'pil', 1); assert.deepEqual(m.dits.at(-1), { t: 'equip', h: 'pil', l: [null, 'a', null] });
  m.monter('b', 'pil', 1); assert.equal(m.dits.at(-1).non, 1, 'place prise : refus au seul demandeur'); assert.equal(m.dits.at(-1).a, 'b');
  m.monter('b', 'pil', 2); m.monter('c', 'pil', 0); assert.deepEqual(m.E.liste().get('pil').l, ['c', 'a', 'b']);
  m.E.recevoir('c', m.players.get('c'), {}); m.monter('a', 'pil', 0); assert.deepEqual(m.E.liste().get('pil').l, ['a', null, 'b']); assert.equal(m.players.get('a').bord.role, 'copilote');
  assert.ok(m.E.ensemble('a', 'b') && m.E.ensemble('pil', 'a') && !m.E.ensemble('a', 'd'));
});
test('trop loin, pas d’hélicoptère, soi-même, au volant : refusé', () => {
  const m = monde(); m.j('pil', [0, 0, 0], { veh: 2, vjet: 2 }); m.j('raf', [0, 0, 0], { veh: 2, vjet: 1 }); m.j('a', [0, MONTER + 1, 0]); m.j('b', [1, 0, 0], { veh: 1 });
  m.monter('a', 'pil', 0); m.monter('b', 'pil', 0); m.monter('pil', 'pil', 0); m.players.get('a').p = [1, 0, 0]; m.monter('a', 'raf', 0); m.monter('a', 'pil', 1); m.monter('a', 'pil', -1); m.monter('a', 'pil', 'x');
  assert.equal(m.E.liste().size, 0); assert.ok(m.dits.every((d) => d.non === 1));
});
test('le pilote descend, change d’appareil ou s’en va : tout le monde dehors', () => {
  for (const f of [(m) => m.etat('pil', { veh: 0 }), (m) => m.etat('pil', { vjet: 2 }), (m) => { m.players.delete('pil'); m.E.partir('pil'); }]) {
    const m = monde(); m.j('pil', [0, 0, 0], { veh: 2, vjet: 3 }); m.j('a', [1, 0, 0]); m.monter('a', 'pil', 1); m.etat('pil', { veh: 2 }); assert.equal(m.E.liste().size, 1); f(m);
    assert.deepEqual(m.dits.at(-1), { t: 'equip', h: 'pil', l: [] }); assert.equal(m.players.get('a').bord, null); assert.equal(m.E.liste().size, 0);
  }
});
test('le passager s’en va ou prend une voiture ; un nouveau venu apprend qui est à bord', () => {
  const m = monde(); m.j('pil', [0, 0, 0], { veh: 2, vjet: 3 }); m.j('a', [1, 0, 0]); m.j('b', [1, 0, 0]); m.monter('a', 'pil', 1); m.monter('b', 'pil', 2);
  m.etat('a', { veh: 1 }); assert.deepEqual(m.dits.at(-1).l, [null, null, 'b']); m.E.accueillir({ id: 'n' }); assert.deepEqual(m.dits.at(-1), { t: 'equip', h: 'pil', l: [null, null, 'b'], a: 'n' });
  m.players.delete('b'); m.E.partir('b'); assert.deepEqual(m.dits.at(-1).l, []); assert.equal(m.E.liste().size, 0);
});
test('sièges : le rang est un code réseau', () => { assert.deepEqual(SIEGES[2].map((s) => s.role), ['tireur']); assert.deepEqual(SIEGES[3].map((s) => s.role), ['copilote', 'porte', 'porte']); });
