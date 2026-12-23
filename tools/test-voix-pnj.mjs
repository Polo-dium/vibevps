import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { BONJOURS, TEXTES } from '../shared/pnj-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
import { prononcer } from '../shared/prononciation.js';
import { phrases } from '../shared/phrases.js';
import { VOIX_POCKET, poserEntete } from '../server/src/pocket.js';
import { VOICES } from '../server/src/tts.js';

test('réplique découpée en phrases : rien de perdu, premier morceau court', () => {
  for (const t of ['Ah ! Mon gone, te voilà. Tu veux quoi ? Un pot ?', 'M. Gaspard vend ça 3.50 euros. Pas cher du tout !', 'sans ponctuation', '« Salut mon gone. » Il dit ça souvent. Bon.', 'Ho… ho… quelle affaire !']) {
    assert.equal(phrases(t).join(' '), t);
  }
  assert.deepEqual(phrases('Ah ! Mon gone, te voilà. Tu veux quoi ? Un pot ?'), ['Ah ! Mon gone, te voilà.', 'Tu veux quoi ? Un pot ?']);
  assert.equal(phrases('M. Gaspard vend ça 3.50 euros. Pas cher du tout !').length, 2);
  assert.deepEqual(phrases(''), []);
});

test('chaque PNJ a ses bonjours, une voix dans chaque moteur', () => {
  for (const [id, v] of Object.entries(BONJOURS)) {
    assert.ok(v.length >= 2 && VOIX_POCKET[id] && VOICES[id], id);
    for (const [fr, en, mine] of v) assert.ok(fr && en && EMOTIONS.includes(mine), id);
  }
  assert.equal(new Set(Object.values(VOIX_POCKET).map(String)).size, Object.keys(VOIX_POCKET).length, 'deux PNJ avec la même voix');
});

test('chaque bonjour a son fichier, à jour', () => {
  const dossier = new URL('../client/public/voix/pnj/', import.meta.url);
  const index = JSON.parse(fs.readFileSync(new URL('index.json', dossier)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, dossier)).size > 5000, id);
  }
});

test('la voix dit « gône », l’écran écrit « gone »', () => {
  assert.equal(prononcer('Salut les gones, mon gone ! Gone, Bourgogne, gonelle, Mur des Canuts'), 'Salut les gônes, mon gône ! Gône, Bourgogne, gonelle, Mur des Canu');
  assert.match(BONJOURS.patron[0][0], /mon gone/);
  assert.match(TEXTES.patron_0[1], /mon gône/);
});

test('WAV reçu en flux : longueurs posées dans l’en-tête', () => {
  const w = Buffer.alloc(144); w.write('RIFF', 0); w.write('WAVEfmt ', 8); w.write('data', 36); w.writeUInt32LE(0xffffffff, 40);
  w.writeUInt32LE(24000, 24); w.writeUInt16LE(2, 32);
  poserEntete(w, 1.1);
  assert.equal(w.readUInt32LE(4), 136);
  assert.equal(w.readUInt32LE(40), 100);
  assert.equal(w.readUInt32LE(24), 26400);
  assert.equal(w.readUInt32LE(28), 52800);
});
