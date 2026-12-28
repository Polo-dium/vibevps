import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { GARDE, TEXTES, VOIX } from '../shared/garde-textes.js';
import { EMOTIONS } from '../shared/emotions.js';

const lire = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url));
const glb = (f) => { const b = lire(f), n = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + n)); };

test('garde royale : chaque moment a ses répliques, dans les deux langues, jouables', () => {
  for (const m of ['repos', 'alerte', 'course', 'touche', 'blesse', 'tombe', 'seme', 'vengee']) assert.ok(GARDE[m]?.length >= 2, m);
  for (const [m, L] of Object.entries(GARDE)) for (const [qui, fr, en, mine] of L) assert.ok(VOIX[qui] && fr && en && EMOTIONS.includes(mine), `${m} : ${fr}`);
  for (const m of ['blesse', 'tombe']) assert.deepEqual(new Set(GARDE[m].map((l) => l[0])), new Set(['S', 'V']), m); // (dites par celui qu'on touche)
});

test('chaque réplique de la garde a son fichier, à jour', () => {
  const index = JSON.parse(lire('client/public/voix/garde/index.json'));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`../client/public/voix/garde/${id}.mp3`, import.meta.url)).size > 4000, id);
  }
});

test('personnages de Polo : mêmes os que les avatars du jeu, poids et taille tenus', () => {
  const os = (j) => new Set(j.skins[0].joints.map((i) => j.nodes[i].name)), ref = os(glb('client/public/avatars/military_male_02.glb'));
  for (const n of ['garde_royal', 'poilu', 'aviateur', 'soldat', 'pilote_azur', 'pilote_rouge']) {
    const f = `client/public/avatars/${n}.glb`, j = glb(f); assert.deepEqual(os(j), ref, n);
    assert.ok(fs.statSync(new URL(`../${f}`, import.meta.url)).size < 1.4e6, n);
    assert.ok(j.accessors[j.meshes[0].primitives[0].indices].count / 3 <= 13100, n);
  }
});

test('Louis XIV et l’épée : pièces attendues, 5,70 m', () => {
  for (const [f, nom] of [['objets/louisxiv.glb', 'bronze'], ['objets/louisxiv-loin.glb', 'bronze'], ['armes/epee.glb', 'corps'], ['armes/epee-loin.glb', 'corps']]) assert.ok(glb(`client/public/${f}`).nodes.some((n) => n.name === nom), f);
  const src = lire('client/src/world/louisxiv.js').toString(); assert.match(src, /François-Frédéric Lemot, inauguré en 1825/); assert.match(src, /sans selle ni étriers/);
});
