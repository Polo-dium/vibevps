// Les jumeaux de Bellecour (shared/jumeaux-textes.js) — node --test tools/test-jumeaux.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { ACTIVITES, SCENES, TEXTES, VOIX, arrivee, lireDuo, pitch, scene } from '../shared/jumeaux-textes.js'; import { EMOTIONS } from '../shared/emotions.js';
test('chaque scène les fait parler tous les deux, mines connues, deux langues', () => {
  for (const [m, L] of Object.entries(SCENES)) for (const s of L) { assert.equal(new Set(s.map((l) => l[0])).size, 2, m); for (const l of s) { assert.ok(l[1] && l[2] && l[1] !== l[2]); assert.ok(l[3] === 'neutre' || EMOTIONS.includes(l[3]), `${m} ${l[3]}`); } }
  for (const A of Object.values(ACTIVITES)) for (const l of A.la) assert.ok(EMOTIONS.includes(l[3]));
  for (const [a, A] of Object.entries(ACTIVITES)) { assert.equal(new Set(A.la.map((l) => l[0])).size, 2, a); assert.ok(A.dit[2] === 'neutre' || EMOTIONS.includes(A.dit[2]), a); }
  assert.ok(Object.values(ACTIVITES).filter((a) => a.qui === 'R').length >= 3 && Object.values(ACTIVITES).filter((a) => a.qui === 'S').length >= 3);
});
test('chaque réplique a son texte à dire et son timbre', () => {
  for (const [, [t]] of Object.entries(TEXTES)) assert.ok(VOIX[t]);
  for (const m in SCENES) SCENES[m].forEach((_, i) => { for (const l of scene(m, i)) assert.ok(TEXTES[l.voix.slice(8)]); }); for (const a in ACTIVITES) for (const l of [pitch(a), ...arrivee(a)]) assert.ok(TEXTES[l.voix.slice(8)]);
});
test('la réponse libre est partagée entre les deux', () => {
  assert.deepEqual(lireDuo('R: [joie] Fourvière !\nS: Il veut dire : là-haut.'), [{ qui: 'R', texte: '[joie] Fourvière !' }, { qui: 'S', texte: 'Il veut dire : là-haut.' }]);
  assert.deepEqual(lireDuo('Rodolphe : Salut ! Solène : Bonjour.').map((l) => l.qui), ['R', 'S']); assert.deepEqual(lireDuo('Bonjour toi.'), [{ qui: 'S', texte: 'Bonjour toi.' }]); assert.equal(lireDuo('R: a\nS: b\nR: c\nS: d\nR: e').length, 4);
});
test('voix enregistrées à jour', { skip: !fs.existsSync(new URL('../client/public/voix/jumeaux/index.json', import.meta.url)) }, () => {
  const D = new URL('../client/public/voix/jumeaux/', import.meta.url), I = JSON.parse(fs.readFileSync(new URL('index.json', D)));
  for (const [id, [, t]] of Object.entries(TEXTES)) { assert.equal(I[id]?.h, createHash('sha1').update(t).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(fs.statSync(new URL(`${id}.mp3`, D)).size > 4000, id); }
});
