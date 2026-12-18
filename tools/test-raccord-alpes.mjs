import test from 'node:test';
import assert from 'node:assert/strict';
import { franchissement, lireRaccord } from '../client/src/world/raccordAlpes.js';

const g = { x: 100, y: 7, z: 50, ux: .8, uz: .6, largeur: 5 };
const p = (d, l = 0, y = 7) => ({ x: 100 + .8*d + .6*l, z: 50 + .6*d - .8*l, y });
test('arche oblique, deux sens, saut entre images', () => {
  assert.ok(franchissement(g, p(-9), p(10)));
  assert.ok(franchissement(g, p(2), p(-1)));
  assert.ok(franchissement(g, p(-2), p(0)));
});
test('aucun départ sur voie voisine, pont, arrêt ou téléportation', () => {
  for (const [a,b] of [[p(-2,6),p(2,6)], [p(-2,0,14),p(2,0,14)], [p(0),p(0)], [p(-40),p(1)], [p(-2),p(-1)]])
    assert.equal(franchissement(g, a, b), false);
});

function session(ville) {
  const data = new Map([['lyon_voyage','1'], ['lyon_raccord_alpes', JSON.stringify({ ville, type:'suv', date:100 })]]);
  return { getItem: k => data.get(k), removeItem: k => data.delete(k) };
}
test('reprise unique sans consommer le marqueur de connexion', () => {
  const stock = session('route'), q = new URLSearchParams('ville=route');
  assert.equal(lireRaccord(stock, q, 120).type, 'suv');
  assert.equal(stock.getItem('lyon_voyage'), '1');
  assert.equal(lireRaccord(stock, q, 125), null);
});
test('Chavants seulement après la course, jamais en train', () => {
  const lire = (params) => lireRaccord(session('chamonix'), new URLSearchParams(params), 150);
  assert.ok(lire('ville=chamonix&arrivee=route'));
  assert.equal(lire('ville=chamonix&arrivee=gare'), null);
  assert.equal(lire('arrivee=part-dieu'), null);
  assert.equal(lire('ville=route'), null);
});
test('expiration et absence de voyage', () => {
  const q = new URLSearchParams('ville=route'), stock = session('route');
  assert.equal(lireRaccord(session('route'),q,100000), null);
  stock.removeItem('lyon_voyage');
  assert.equal(lireRaccord(stock,q,120), null);
});
