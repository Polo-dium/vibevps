import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { PASSANTS, passantAuRang } from '../shared/passants.js';
import { PHRASES, TEXTES, tirer } from '../shared/passants-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
import { EMPREINTES } from '../server/src/timbres.js';
import { VOIX_POCKET } from '../server/src/pocket.js';

test('chaque avatar de passant a un caractère et une voix de son genre', () => {
  const avatars = fs.readdirSync(new URL('../client/public/avatars/', import.meta.url)).map((f) => f.match(/^((?:fe)?male_adult_\d+)\.glb$/)?.[1]).filter(Boolean);
  for (const a of avatars) assert.ok(PASSANTS[a], a);
  const F = ['patronne', 'guide', 'marchande'];
  for (const [id, p] of Object.entries(PASSANTS)) {
    assert.ok(PHRASES[p.voix] && EMPREINTES[p.voix] && VOIX_POCKET[p.voix], id);
    assert.equal(F.includes(p.voix), id.startsWith('female'), id);
    assert.ok(p.nom && p.role.length > 40, id);
  }
  for (let i = 0; i < 40; i++) assert.equal(passantAuRang(i, i % 2 === 1).startsWith('female'), i % 2 === 1);
});
test('chaque timbre a de quoi dire à tout moment, sans se répéter', () => {
  for (const [v, l] of Object.entries(PHRASES)) {
    for (const [m, n] of [['jour', 3], ['nuit', 2], ['pluie', 2], ['fuite', 1], ['abord', 3]]) assert.ok(l.filter((p) => p[0] === m).length >= n, `${v} ${m}`);
    for (const [m, , en, mine] of l) if (m === 'abord') assert.ok(en && EMOTIONS.includes(mine), v);
  }
});
test('on trouve toujours une phrase, même la même deux fois quand il n\'y en a qu\'une', () => {
  for (const [v, l] of Object.entries(PHRASES)) for (const m of ['jour', 'nuit', 'pluie', 'fuite', 'abord']) {
    let avant;
    for (let k = 0; k < 40; k++) {
      const i = tirer(v, m, avant, (k % 10) / 10);
      assert.equal(l[i]?.[0], m, `${v} ${m}`);
      if (l.filter((p) => p[0] === m).length > 1) assert.notEqual(i, avant, `${v} ${m}`);
      avant = i;
    }
  }
});
test('chaque phrase a son fichier, à jour', () => {
  const dossier = new URL('../client/public/voix/passants/', import.meta.url);
  const index = JSON.parse(fs.readFileSync(new URL('index.json', dossier)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, dossier)).size > 3000, id);
  }
});

test('le même visage croisé trois fois : trois prénoms, et jamais deux passants homonymes', async () => {
  const { PASSANTS, personne } = await import('../shared/passants.js'); const noms = [];
  for (const id of Object.keys(PASSANTS)) for (const k of [0, 1, 2]) noms.push(personne(id, k).nom);
  assert.equal(new Set(noms).size, noms.length); assert.deepEqual(personne('male_adult_01', 3), personne('male_adult_01', 0));
});
