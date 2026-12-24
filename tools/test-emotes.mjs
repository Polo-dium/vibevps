// node --test tools/test-emotes.mjs — emotes (shared/emotes.js) : codes réseau, fichiers, relais
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EMOTES, EM_MAX, emoteDe, suivant, emValide, codeEmote } from '../shared/emotes.js';
import { ligneEtat } from '../server/src/etats.js';

test('les codes réseau ne bougent jamais (un ancien client lirait un autre geste)', () => {
  assert.deepEqual(EMOTES.slice(1, 10).map((e) => e.id), ['salut', 'bravo', 'rire', 'doigt', 'montrer', 'assis', 'danse1', 'danse2', 'danse3']);
  assert.ok(EMOTES.length <= 16);
  for (const e of EMOTES.slice(1)) { assert.ok(e.emoji && e.nom && (e.clip || e.pose) && e.duree >= 0, e.id); assert.equal(EMOTES[codeEmote(e.id)], e); }
});
test('refaire le même geste change le code, il reste le même geste', () => {
  let em = 0;
  for (let k = 0; k < 6; k++) { const s = suivant(4, em); assert.notEqual(s, em); assert.equal(emoteDe(s).id, 'doigt'); assert.ok(s <= EM_MAX); em = s; }
});
test('ce qui vient du réseau est borné', () => {
  for (const v of [undefined, null, 'x', -3, 0, 16, 32, 1e9, NaN]) assert.equal(emValide(v), 0, String(v));
  assert.equal(emValide(4), 4); assert.equal(emValide('23'), 23);
});
test('le geste part en fin de ligne, et ne coûte rien sans geste', () => {
  const e = { p: [1, 2, 3], ry: 0.5, m: 0 };
  assert.equal(JSON.parse(ligneEtat(7, e)).length, 6);
  const l = JSON.parse(ligneEtat(7, { ...e, em: 20 }));
  assert.equal(l[l.length - 1], 20); assert.equal(l.length, 20);
});
test('chaque capture citée est dans les deux fichiers, sans valeur invalide', () => {
  for (const s of ['f', 'm']) {
    const b = fs.readFileSync(new URL(`../client/public/avatars/emo_${s}.glb`, import.meta.url));
    assert.ok(b.length < 700_000);
    const n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(20 + n + 8);
    const noms = j.animations.map((a) => a.name);
    for (const e of EMOTES.slice(1)) if (e.clip) assert.ok(noms.includes(e.clip), `${s} ${e.clip}`);
    for (const a of j.accessors) {
      if (a.componentType !== 5126) continue;
      const v = j.bufferViews[a.bufferView], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), k = a.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
      for (let i = 0; i < k; i++) assert.ok(Number.isFinite(bin.readFloatLE(o + i * 4)), `${s} : valeur invalide`);
    }
  }
});
