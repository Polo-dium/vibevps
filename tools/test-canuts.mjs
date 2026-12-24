// L'atelier des canuts : règles du tissage, mètres gardés par le serveur, immeuble, voix.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createHash } from 'node:crypto';
import { TEMPS, PALIERS, CM_PASSEE, PASSEE_MIN_MS, tempo, note, cmPassee, gagnees, suivant, valider, enMetres } from '../shared/canuts.js';
import { REPLIQUES, TEXTES } from '../shared/canuts-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-canuts-'));
const { q } = await import('../server/src/db.js');
const S = await import('../server/src/canuts.js');
const { voixDe } = await import('../server/src/npcTalk.js');

test('quatre temps, un geste propre vaut plus, le métier accélère', () => {
  assert.equal(TEMPS.length, 4);
  assert.equal(cmPassee([1, 1, 1, 1]), CM_PASSEE); assert.equal(cmPassee([0, 0, 0, 0]), 0);
  assert.ok(note(0.05) > note(-0.2) && note(0.2) > note(0.4) && note(0.4) === 0);
  assert.ok(tempo(0) > tempo(10) && tempo(10) > tempo(24) && tempo(24) === tempo(500));
  assert.ok(PASSEE_MIN_MS < 4000 * tempo(500), 'un vrai joueur au plus vite n’est jamais rogné');
});
test('les soies s’ouvrent dans l’ordre', () => {
  assert.equal(gagnees(99), 0); assert.equal(gagnees(100), 1); assert.equal(gagnees(1e6), PALIERS.length);
  for (let i = 1; i < PALIERS.length; i++) assert.ok(PALIERS[i].cm > PALIERS[i - 1].cm);
  assert.equal(suivant(100).id, PALIERS[1].id); assert.equal(suivant(1e6), null);
  assert.equal(enMetres(250), '2,5');
});
test('le serveur ne croit que ce qu’un métier peut faire', () => {
  assert.equal(valider(10, 1, 10 * 1500), 40);
  assert.ok(valider(500, 1, 1000) <= 2 * CM_PASSEE);
  for (const a of [[-3, 1, 9e4], [NaN, 1, 9e4], [5, NaN, 9e4], ['x', 'y', 9e4]]) assert.equal(valider(...a), 0);
  assert.equal(valider(5, 40, 9e4), 5 * CM_PASSEE);
});
test('mètres à vie, soie au cou dès qu’elle est gagnée, choix limité aux soies gagnées', () => {
  q.createPlayer.run('p1', 'Ana', 't1', 1); q.createPlayer.run('p2', 'Bob', 't2', 1);
  let t = 1e12, r;
  assert.deepEqual(S.etatCanuts('p1'), { cm: 0, soie: 0, top: [] });
  assert.equal(S.porter('p1', 1), null);
  r = S.tisser('p1', 10, 1, t); assert.equal(r.plus, 40); assert.equal(r.palier, 0); assert.equal(r.xpGain, 0);
  r = S.tisser('p1', 40, 1, t + 100); assert.ok(r.plus <= 8, 'deux envois coup sur coup');
  r = S.tisser('p1', 20, 1, t += 60_000); assert.equal(r.palier, 1); assert.equal(r.soie, 1); assert.equal(r.metre, true);
  assert.equal(r.xpGain, S.XP_METRE + S.XP_PALIER); assert.equal(q.playerById.get('p1').xp, r.xpGain);
  assert.equal(q.leaderboard.all('canuts')[0].score, r.cm);
  assert.equal(S.porter('p1', 2), null); assert.equal(S.porter('p1', 0).soie, 0); assert.equal(S.porter('p1', 1).soie, 1);
  assert.equal(S.soieDe('p1'), 1); assert.equal(S.soieDe('p2'), 0);
  S.tisser('p2', 3, 1, t); assert.deepEqual(S.etatCanuts('p2').top.map((x) => x.name), ['Ana', 'Bob']);
});
test('Joannès a un caractère, des mines connues, et une histoire par mètre', () => {
  assert.equal(voixDe('canut'), 'conducteur');
  for (const l of Object.values(REPLIQUES)) for (const [fr, en, mine] of l) assert.ok(fr && en && EMOTIONS.includes(mine), fr);
  assert.ok(REPLIQUES.histoire.length >= 10);
});
const CARTE = new URL('../client/public/lyon-osm.json', import.meta.url);
test('l’immeuble de la rue Dumenge est sur la carte', { skip: !fs.existsSync(CARTE) && 'vraie carte absente' }, async () => {
  const { rescaleOsm } = await import('../shared/osmScale.js');
  const lu = JSON.parse(fs.readFileSync(CARTE)), data = rescaleOsm(lu) ?? lu;
  const src = fs.readFileSync(new URL('../client/src/world/canutAtelier.js', import.meta.url), 'utf8');
  // (canutAtelier.js charge three.js et le DOM : on relit ses deux points de façade)
  const [A, B] = ['A0', 'B0'].map((k) => JSON.parse(src.match(new RegExp(`${k} = (\\[[^\\]]+\\])`))[1]));
  const pres = (p, [a, b]) => { for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - a, p[i + 1] - b) < 3) return true; return false; };
  assert.equal(data.buildings.filter((b) => pres(b.p, A) && pres(b.p, B)).length, 1);
});
test('chaque réplique a son fichier, à jour', () => {
  const d = new URL('../client/public/voix/canuts/', import.meta.url), index = JSON.parse(fs.readFileSync(new URL('index.json', d)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, d)).size > 4000, id);
  }
});
