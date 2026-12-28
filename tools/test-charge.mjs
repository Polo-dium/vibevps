import test from 'node:test';
import assert from 'node:assert/strict';
import { chargeG, creerPilote, majPilote, voile, creerSouffle, majSouffle, DUREE_EVANOUI } from '../client/src/player/chargeG.js';

const tenir = (p, g, s, dt = 1 / 60) => { let t = 0; for (; t < s; t += dt) { majPilote(p, dt, g); if (p.evanoui) break; } return t; };

test('charge : 1 G en palier, −1 sur le dos, ~9,6 manche au ventre à pleine vitesse', () => {
  assert.equal(chargeG(1, 0, 200), 1); assert.equal(chargeG(-1, 0, 200), -1);
  const g = chargeG(1, 1.5, 220); assert.ok(g > 9 && g < 10, g);
  assert.ok(chargeG(1, 1.5, 110) < 5.6);
});
test('un virage serré ne coûte rien jusqu’à 7 G', () => {
  const p = creerPilote(); tenir(p, 7, 20); assert.ok(p.sang > 0.99 && !p.evanoui); assert.equal(voile(p).noir, 0);
});
test('à 9,6 G on voit gris et en tunnel, sans jamais s’évanouir', () => {
  const p = creerPilote(); tenir(p, 9.6, 30); assert.ok(!p.evanoui); const v = voile(p); assert.ok(v.gris > 0.9 && v.rayon < 0.75 && v.noir < 0.1, JSON.stringify(v));
});
test('à 12 G : voile noir en 2 à 4 secondes, puis on se réveille', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
    const p = creerPilote(), t = tenir(p, 12, 12, dt);
    assert.ok(p.evanoui > 0 && t > 2 && t < 4, `${t} à ${1 / dt} i/s`); assert.equal(voile(p).noir, 1);
    let s = 0; while (p.evanoui > 0) { majPilote(p, dt, 1); s += dt; } assert.ok(Math.abs(s - DUREE_EVANOUI) < 0.15);
    for (let i = 0; i < 4 / dt; i++) majPilote(p, dt, 1);
    assert.ok(p.sang > 0.9 && !p.evanoui);
  }
});
test('un coup sec d’une seconde passe', () => { const p = creerPilote(); tenir(p, 12, 1); assert.ok(!p.evanoui && p.sang > 0.4); });
test('G négatifs : voile rouge, pas d’évanouissement', () => { const p = creerPilote(); tenir(p, -8, 10); assert.ok(p.rouge > 0.9 && !p.evanoui && p.sang > 0.99); });
test('respiration : lente au calme, courte et forte dans l’effort, coupée évanoui', () => {
  const compte = (g, s) => { const p = creerPilote(), r = creerSouffle(), l = []; for (let t = 0; t < 30; t += 1 / 60) majPilote(p, 1 / 60, g); for (let t = 0; t < s; t += 1 / 60) { majPilote(p, 1 / 60, g); const e = majSouffle(r, 1 / 60, p); if (e) l.push(e); } return l; };
  const calme = compte(1, 46), dur = compte(7, 46);
  assert.ok(calme.length >= 18 && calme.length <= 22, calme.length); assert.ok(dur.length > 40, dur.length);
  assert.ok(dur.at(-1).force > calme.at(-1).force * 2);
  calme.forEach((e, i) => assert.equal(e.quoi, i % 2 ? 'expire' : 'inspire'));
  const p = creerPilote(); p.evanoui = 2; assert.equal(majSouffle(creerSouffle(), 5, p), null);
});
