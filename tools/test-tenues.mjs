// Tenues du joueur et bras de la première personne (shared/tenues.js, client/src/player/mains.js)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { TENUES, SILENCE, codeTenue, silence, tenueDe, tnValide } from '../shared/tenues.js';
import { ligneEtat } from '../server/src/etats.js';
globalThis.location ??= { search: '' }; globalThis.localStorage ??= { getItem: () => null, setItem() {} }; if (!globalThis.navigator) globalThis.navigator = { userAgent: '' }; globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false }) }; globalThis.document ??= { createElement: () => ({ getContext: () => null, style: {} }) };
const { geste, lireManche } = await import('../client/src/player/mains.js');
const lire = (nom) => { const b = fs.readFileSync(new URL(`../client/public/avatars/${nom}.glb`, import.meta.url)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))); };

test('le code réseau d’une tenue est borné et ne bouge pas', () => {
  assert.deepEqual(TENUES.map((t) => t.id).slice(0, 3), ['soldat', 'garde_royal', 'poilu']);
  assert.equal(codeTenue('poilu'), 2); assert.equal(codeTenue('inconnue'), 0); assert.equal(tenueDe(99).id, 'soldat');
  for (const v of [-1, 0, null, 'x', NaN, TENUES.length, 1e9]) assert.equal(tnValide(v), 0); assert.equal(tnValide('2'), 2);
});
test('la tenue voyage en fin de ligne, et rien de plus quand on est en soldat', () => {
  const e = { p: [1, 2, 3], ry: 0, m: 0 }; assert.equal(JSON.parse(ligneEtat(7, e)).length, 6); const l = JSON.parse(ligneEtat(7, { ...e, tn: 2 })); assert.equal(l.length, 22); assert.equal(l[21], 2); assert.equal(l[20], 0);
});
test('la minute de silence : un pas, une arme ou s’éloigner la reprend du début', () => {
  let t = 0; for (let i = 0; i < 59 * 30; i++) t = silence(t, 1 / 30, { d: 3, v: 0, arme: false }); assert.ok(t > 58 && t < SILENCE.duree);
  assert.equal(silence(t, 0.03, { d: 3, v: 2, arme: false }), 0); assert.equal(silence(t, 0.03, { d: 3, v: 0, arme: true }), 0); assert.equal(silence(t, 0.03, { d: 30, v: 0, arme: false }), 0);
  assert.ok(TENUES[2].sobre && !TENUES[0].sobre);
});
test('chaque tenue a son personnage et ses mains : 17 os, moins de 600 Ko', () => {
  for (const t of TENUES.filter((q) => !q.boutique)) { // (celles des boutiques gardent les bras sculptés)
    assert.ok(fs.existsSync(new URL(`../client/public/avatars/${t.avatar}.glb`, import.meta.url)));
    const j = lire(`mains_${t.avatar}`), M = j.nodes.find((n) => n.name === 'Main').extras; assert.equal(j.skins[0].joints.length, 17); assert.equal(M.J.length, 5); assert.equal(M.r.length, 5);
    assert.ok(fs.statSync(new URL(`../client/public/avatars/mains_${t.avatar}.glb`, import.meta.url)).size < 6e5); assert.ok(j.accessors[j.meshes[0].primitives[0].indices].count / 3 < 16000);
  }
});
test('les tenues de ville ont chacune un personnage différent, déjà dans le jeu', () => {
  const V = TENUES.filter((t) => t.boutique); assert.equal(new Set(V.map((t) => t.avatar)).size, V.length); for (const t of V) assert.ok(fs.existsSync(new URL(`../client/public/avatars/${t.avatar}.glb`, import.meta.url)), t.id);
});
test('les doigts se referment jusqu’au manche, sans le traverser', () => {
  assert.deepEqual(lireManche('manche:0.02:0.3'), { r: 0.02, b: 0.3 }); assert.equal(lireManche('grip'), null);
  for (const t of TENUES.filter((q) => !q.boutique)) { // (celles des boutiques gardent les bras sculptés)
    const M = lire(`mains_${t.avatar}`).nodes.find((n) => n.name === 'Main').extras;
    for (const r of [0.0135, 0.0185]) for (const a of geste(`manche:${r}:0`, true, M).doigts) { assert.ok(a[0] > 0 && a[1] >= a[0] && a[2] >= a[1]); assert.ok(a[2] > 1.7, `${t.id} ${r} ${a}`); }
    for (const p of ['grip', 'poignee', 'garde', 'fist', 'repos', 'bird']) { const g = geste(p, false, M); assert.equal(g.doigts.length, 4); assert.equal(g.pouce.length, 3); }
  }
});
