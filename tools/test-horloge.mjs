// node --test tools/test-horloge.mjs — la montre et le calendrier des PNJ (shared/horloge.js, fetes.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { enLettres, heureEnLettres, dateEnLettres, aLyon, consigneHeure } from '../shared/horloge.js';
import { fetesDuJour, paques, dansPlage } from '../shared/fetes.js';

test('les nombres en toutes lettres', () => {
  for (const [n, t] of [[0, 'zéro'], [1, 'un'], [17, 'dix-sept'], [21, 'vingt et un'], [34, 'trente-quatre'], [71, 'soixante et onze'], [77, 'soixante-dix-sept'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'], [99, 'quatre-vingt-dix-neuf'], [200, 'deux cents'], [2026, 'deux mille vingt-six'], [2100, 'deux mille cent']]) assert.equal(enLettres(n), t);
});
test('l’heure', () => {
  for (const [h, m, t] of [[0, 0, 'minuit'], [0, 5, 'minuit cinq'], [1, 1, 'une heure une'], [12, 0, 'midi'], [12, 30, 'midi trente'], [21, 21, 'vingt et une heures vingt et une'], [23, 39, 'vingt-trois heures trente-neuf']]) assert.equal(heureEnLettres(h, m), t);
  for (let h = 0; h < 24; h++) for (let m = 0; m < 60; m++) assert.doesNotMatch(heureEnLettres(h, m), /\d|undefined/);
});
test('l’heure de Lyon, été comme hiver, quel que soit le fuseau du serveur', () => {
  assert.deepEqual(aLyon(Date.UTC(2026, 11, 23, 22, 39)), { a: 2026, mo: 12, j: 23, h: 23, m: 39, js: 3 });
  assert.deepEqual(aLyon(Date.UTC(2026, 6, 14, 22, 5)), { a: 2026, mo: 7, j: 15, h: 0, m: 5, js: 3 });
  assert.equal(aLyon(Date.UTC(2026, 2, 29, 0, 59)).h, 1); assert.equal(aLyon(Date.UTC(2026, 2, 29, 1, 0)).h, 3); // passage à l'heure d'été
  assert.equal(dateEnLettres(aLyon(Date.UTC(2027, 0, 1, 12))), 'vendredi premier janvier deux mille vingt-sept');
});
test('les fêtes', () => {
  const an = (a) => { const d = new Date(paques(a) * 864e5); return `${d.getUTCMonth() + 1}-${d.getUTCDate()}`; };
  assert.deepEqual([2024, 2025, 2026, 2027].map(an), ['3-31', '4-20', '4-5', '3-28']);
  assert.match(fetesDuJour({ a: 2026, mo: 2, j: 17 }).join(), /Mardi gras/);
  assert.match(fetesDuJour({ a: 2026, mo: 12, j: 8 }).join(), /lumignons.*Marché de Noël.*Fête des Lumières/);
  assert.deepEqual(fetesDuJour({ a: 2026, mo: 3, j: 11 }), []);
  assert.ok(dansPlage('01-02', '12-20', '01-05') && !dansPlage('02-02', '12-20', '01-05'));
});
test('la consigne donne l’heure juste, et de ne pas en parler pour rien', () => {
  const c = consigneHeure(Date.UTC(2026, 11, 24, 7, 5));
  assert.match(c, /exactement huit heures cinq à Lyon, nous sommes le jeudi vingt-quatre décembre deux mille vingt-six/);
  assert.match(c, /réveillon de Noël ; Marché de Noël \(place Carnot\)/);
  assert.match(c, /Sinon, n'en parle pas/);
  assert.match(consigneHeure(Date.UTC(2026, 11, 24, 7, 5), 'en'), /exactly 8:05 in Lyon on Thursday,? 24 December 2026/);
});
