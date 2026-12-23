import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EMOTIONS, emotionA, lireEmotions } from '../shared/emotions.js';

test('le jeu de scène est retiré du texte et daté dans la réplique', () => {
  const r = lireEmotions('[malice] Une salade ? Chez moi ? [rire] Allez, assieds-toi !');
  assert.equal(r.texte, 'Une salade ? Chez moi ? Allez, assieds-toi !');
  assert.deepEqual(r.emotions.map((e) => e[1]), ['malice', 'rire']);
  assert.equal(r.emotions[0][0], 0);
  assert.equal(emotionA(r.emotions, 0.2), 'malice');
  assert.equal(emotionA(r.emotions, 0.9), 'rire');
});

test('rien d’inconnu ni de mal fermé n’arrive à l’écran', () => {
  for (const [brut, texte, noms] of [
    ['Salut mon gone !', 'Salut mon gone !', []],
    ['[Fierté] Ma quenelle.', 'Ma quenelle.', ['fierte']],
    ['[hausse les épaules] Bof.', 'Bof.', []],
    ['[joie Entre donc, gone !', 'Entre donc, gone !', ['joie']],
    ['Une phrase [', 'Une phrase', []],
    ['Au revoir. [joie]', 'Au revoir.', []],
    ['[joie] [joie] Oui', 'Oui', ['joie']],
    ['', '', []], [null, '', []],
  ]) {
    const r = lireEmotions(brut);
    assert.equal(r.texte, texte, String(brut));
    assert.deepEqual(r.emotions.map((e) => e[1]), noms, String(brut));
    assert.ok(!/[[\]]/.test(r.texte));
  }
});

test('le visage connaît exactement les émotions que le serveur peut envoyer', () => {
  const src = readFileSync(new URL('../client/src/world/visage.js', import.meta.url), 'utf8');
  const bloc = src.slice(src.indexOf('EXPRESSIONS = {'), src.indexOf('\n};'));
  assert.deepEqual([...bloc.matchAll(/^ {2}(\w+): \{/gm)].map((m) => m[1]), EMOTIONS);
});
