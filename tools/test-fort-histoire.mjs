// Le fort des Gones : répliques, voix enregistrées, personnages connus du serveur.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { GENS, SALUTS, SCENES, TEXTES } from '../shared/fort-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
import { VOICES } from '../server/src/tts.js';
import { VOIX_POCKET } from '../server/src/pocket.js';
import { voixDe } from '../server/src/npcTalk.js';
import { EMPREINTES } from '../server/src/timbres.js';

test('chaque réplique : quelqu’un du fort, deux langues, une mine connue', () => {
  for (const [nom, l] of Object.entries(SCENES)) for (const [qui, fr, en, mine] of l) assert.ok(GENS[qui] && fr && en && EMOTIONS.includes(mine), `${nom} : ${fr}`);
  for (const [qui, l] of Object.entries(SALUTS)) { assert.ok(GENS[qui] && l.length >= 2); for (const [fr, en, mine] of l) assert.ok(fr && en && EMOTIONS.includes(mine), fr); }
  assert.deepEqual(Object.keys(SALUTS).sort(), Object.keys(GENS).filter((id) => GENS[id].timbre).sort()); // (la voix du Couvre-Feu ne cause pas)
});
test('chaque réplique a sa voix, à jour', () => {
  const d = new URL('../client/public/voix/fort/', import.meta.url), index = JSON.parse(fs.readFileSync(new URL('index.json', d)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, d)).size > 2500, id);
  }
});
test('le serveur connaît les six personnages et leur timbre', () => {
  for (const [id, g] of Object.entries(GENS)) { if (!g.timbre) continue; assert.equal(voixDe(`fort_${id}`), g.timbre, id); assert.ok(VOICES[g.timbre] && VOIX_POCKET[g.timbre] && EMPREINTES[g.timbre], id); }
});
test('les scènes jouées par l’histoire existent', () => {
  const src = fs.readFileSync(new URL('../client/src/world/fort/histoire.js', import.meta.url), 'utf8');
  const acte1 = fs.readFileSync(new URL('../client/src/world/fort/rempart.js', import.meta.url), 'utf8');
  for (const m of acte1.matchAll(/'(r_[a-z]+\d?)'/g)) assert.ok(SCENES[m[1]], m[1]);
  for (const n of ['r_vague1', 'r_vague2', 'r_vague3', 'r_salve2', 'r_salve3']) assert.ok(SCENES[n], n);
  for (const m of src.matchAll(/(?:scene|jouer)\((?:[^'()]*\? )?'([a-z_]+)'(?: : '([a-z_]+)')?/g)) for (const n of [m[1], m[2]]) if (n) assert.ok(SCENES[n], n);
});
