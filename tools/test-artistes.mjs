import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { ARTISTES, TEXTES, VOIX } from '../shared/artistes-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
import { MORCEAUX } from '../client/src/world/musiciensPartitions.js';

const url = (f) => new URL(`../${f}`, import.meta.url), lire = (f) => fs.readFileSync(url(f));

test('artistes de rue : répliques dans les deux langues, jouables ; la chute de Polo est là', () => {
  for (const [m, L] of Object.entries(ARTISTES)) for (const [qui, fr, en, mine] of L) assert.ok(VOIX[qui] && fr && en && EMOTIONS.includes(mine), `${m} : ${fr}`);
  assert.match(ARTISTES.depart[0][1], /quille de rouge, ciao/);
  const suites = lire('client/src/world/statueVivante.js').toString(); assert.equal((suites.match(/^ {4}\(t(, dt)?\) => \{/gm) ?? []).length, ARTISTES.piece.length, 'un numéro par pièce');
});
test('chaque réplique a son fichier, à jour', () => {
  const index = JSON.parse(lire('client/public/voix/artistes/index.json'));
  for (const [id, [, texte]] of Object.entries(TEXTES)) { assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`); assert.ok(fs.statSync(url(`client/public/voix/artistes/${id}.mp3`)).size > 3000, id); }
});
test('musiciens : une piste par instrument, notes dans l’ordre et en mesure', () => {
  for (const [nom, M] of Object.entries(MORCEAUX)) for (const [ins, txt] of Object.entries(M.pistes)) {
    assert.ok(fs.statSync(url(`client/public/sons/musique-${nom}-${ins}.mp3`)).size < 700e3, `${nom} ${ins}`);
    const L = txt.split(' ').map((q) => { const m = /^(-?\d+)([a-z])(-?\d+)$/.exec(q); assert.ok(m, q); return m[1] / 100; }); assert.ok(L.length > 80); let cales = 0;
    L.forEach((t, i) => { assert.ok(i === 0 || t >= L[i - 1]); assert.ok(t < M.duree); const b = ((t - M.debut) / M.temps) * 2; if (Math.abs(b - Math.round(b)) < 0.25) cales++; }); assert.ok(cales / L.length > 0.85, `${nom} ${ins} : ${cales} / ${L.length}`);
  }
});
test('variantes : deux gardes voisins ne se ressemblent pas, un joueur garde le même visage', async () => {
  const src = lire('client/src/world/variantes.js').toString(), [, js] = /function varianteDe[^]*?\n\}/.exec(src) ? [0, src] : []; assert.ok(js);
  const g = /garde_royal: \[\n([^]*?)\n {2}\],/.exec(src)[1].split('\n').map((l) => (/peau: '(\w+)'.*poil: '(\w+)'/.exec(l) ?? []).slice(1).join() + (/barbe: \['(\w+)/.exec(l)?.[1] ?? '')); assert.ok(g.length >= 7); assert.equal(new Set(g).size, g.length);
  const H = lire('client/src/world/gardeRoyale.js').toString().match(/HOMMES = \[([\d, ]+)\]/)[1].split(',').map(Number); assert.equal(new Set(H).size, 4);
});
