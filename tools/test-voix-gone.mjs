import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { REPLIQUES, TEXTES, VOIX, MINES, PERSONNAGE } from '../shared/gone-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
import { facades, markBouchon } from '../client/src/world/restoBouchon.js';

const dossier = new URL('../client/public/voix/gone/', import.meta.url);

test('chaque réplique de la quête a sa voix, à jour', () => {
  const index = JSON.parse(fs.readFileSync(new URL('index.json', dossier)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, dossier)).size > 5000, id);
    assert.ok(index[id].n >= 0.86, `prise mal prononcée : ${id}`);
  }
});

test('répliques : deux variantes en deux langues, un personnage, une mine connue', () => {
  for (const [cle, v] of Object.entries(REPLIQUES)) {
    assert.equal(v.length, 2, cle);
    for (const [fr, en] of v) assert.ok(fr && en, cle);
    assert.ok(EMOTIONS.includes(MINES[cle]), `mine de ${cle}`);
    assert.ok(Object.keys(PERSONNAGE).some((p) => cle.startsWith(p)), cle);
    assert.ok(VOIX[TEXTES[`${cle}_0`][0]], cle);
  }
});

test('le Bouchon trouve son immeuble, et lui seul', () => {
  // emprise de l'angle Bombarde / Tramassac telle qu'exportée d'OSM
  const p = [-442.8, -440, -439, -448.6, -445.8, -452.4, -450.4, -455, -452.8, -448, -454.6, -442.8, -446, -439.4, -445, -441.2];
  const pts = p.reduce((o, v, i) => (i % 2 ? o.at(-1).push(v) : o.push([v]), o), []);
  for (const q of [pts, [...pts].reverse()]) { // sens du contour indifférent
    const f = facades(q);
    assert.ok(Math.abs(f.ouest.l - 12.9) < 0.2 && Math.abs(f.nord.l - 13.1) < 0.2);
    assert.ok(f.ouest.d[1] > 0.9 && f.nord.d[0] > 0.8);
  }
  const data = { buildings: [{ p: [0, 0, 10, 0, 10, 10, 0, 10], h: 9 }, { p, h: 21 }] };
  assert.equal(markBouchon(data), true);
  assert.deepEqual(data.buildings.map((b) => !!b.resto), [false, true]);
  assert.equal(markBouchon({ buildings: [data.buildings[0]] }), false); // autre carte : la guinguette du quai reste
});
