// Le coutelier : pierres serties sur les lames (dépense, réseau), demandes reconnues sans modèle de langue, voix.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { LAMES, PRIX, XP, coder, decoder, pierreDe } from '../shared/sertissage.js';
import { MINERAUX } from '../shared/cristaux.js';
import { DEMANDES, demande } from '../shared/boutiques-demandes.js';
import { REPLIQUES } from '../shared/boutiques-textes.js';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-serti-'));
const { db, q } = await import('../server/src/db.js'); const S = await import('../server/src/cristaux.js');

test('les codes ne bougent pas : lames en ordre, un entier pour toutes', () => {
  assert.deepEqual(LAMES.map((l) => l.id).slice(0, 5), ['couteau', 'papillon', 'karambit', 'epee', 'dagues']);
  assert.equal(coder([-1, -1, -1, -1, -1]), 0); assert.equal(coder([0]), 1); assert.equal(coder([-1, 2]), 18);
  for (let i = 0; i < 400; i++) { const P = LAMES.map((_, k) => ((i * 7 + k * 13 + (i >> k)) % (MINERAUX.length + 1)) - 1); assert.deepEqual(decoder(coder(P)), P); }
  for (const v of [undefined, null, -3, 'x', NaN, 1e12, Infinity]) assert.ok(decoder(v).every((m) => m === -1));
  assert.equal(pierreDe(coder([-1, 3]), 'papillon'), 3); assert.equal(pierreDe(coder([-1, 3]), 'couteau'), -1); assert.equal(pierreDe(99, 'ak'), -1);
});
const stock = (id, n) => n.forEach((k, m) => k && db.prepare('INSERT INTO cristaux VALUES (?,?,?,?,?,?,?,?)').run(id, 1, m, m, k, 50, 'essai', 1));
test('sertir : débité d’un coup, jamais plus que le stock, jamais deux fois pour rien', () => {
  q.createPlayer.run('p1', 'Ana', 't1', 1); stock('p1', [4, 1, 0, 0]);
  assert.equal(S.sertisDe('p1'), 0);
  const r = S.sertir('p1', { lame: 1, mineral: 1 }); assert.deepEqual(r.stock, [4, 0, 0, 0]); assert.equal(r.xpGain, XP); assert.equal(pierreDe(r.st, 'papillon'), 1); assert.equal(S.sertisDe('p1'), r.st);
  assert.match(S.sertir('p1', { lame: 1, mineral: 1 }).erreur, /déjà/); assert.match(S.sertir('p1', { lame: 0, mineral: 1 }).erreur, /manque/); assert.match(S.sertir('p1', { lame: 0, mineral: 2 }).erreur, /manque/);
  for (const c of [{ lame: 9, mineral: 0 }, { lame: 0, mineral: 7 }, { lame: 'x', mineral: 0 }, { lame: -1, mineral: 0 }, {}, undefined]) assert.ok(S.sertir('p1', c).erreur);
  assert.deepEqual(S.stockDe('p1'), [4, 0, 0, 0], 'un refus ne coûte rien');
  const s = S.sertir('p1', { lame: 1, mineral: 0 }); assert.equal(s.xpGain, 0, 'changer de pierre ne rapporte pas'); assert.deepEqual(s.stock, [4 - PRIX, 0, 0, 0]); assert.equal(pierreDe(s.st, 'papillon'), 0);
  assert.equal(S.sertir('p1', { lame: 0, mineral: 0 }).stock[0], 2);
});
test('le même stock sert aux bijoux et aux lames', () => {
  q.createPlayer.run('p2', 'Bob', 't2', 1); stock('p2', [3, 0, 0, 0]);
  S.sertir('p2', { lame: 2, mineral: 0 }); assert.match(S.fabriquer('p2', 0).erreur, /manque/, 'le bracelet en demande trois');
  q.createPlayer.run('p3', 'Cléo', 't3', 1); stock('p3', [3, 0, 0, 0]); S.fabriquer('p3', 0); assert.match(S.sertir('p3', { lame: 0, mineral: 0 }).erreur, /manque/);
});
test('ce qu’on demande au vendeur, en français et en anglais, sans modèle de langue', () => {
  const D = (b, t, id) => assert.equal(demande(b, t)?.id ?? null, id, `${b} : ${t}`);
  for (const t of ['Vous avez des armes ?', 'montrez-moi vos couteaux', 'je voudrais voir les lames', 'Les couteaux ?', 'je cherche une épée', 'do you have any weapons?', 'show me the knives']) D('couteaux', t, 'voir');
  for (const t of ['Je peux utiliser mes cristaux ?', 'vous pouvez sertir une pierre', 'j’ai du quartz fumé', 'can you use my crystals?']) D('couteaux', t, 'cristaux');
  for (const t of ['Au revoir !', 'bon allez, au revoir monsieur', 'merci, bonne journée', 'ciao', 'bye bye', 'à bientôt']) D('couteaux', t, 'adieu');
  for (const t of ['Bonjour', 'Comment ça va ?', 'Vous êtes là depuis longtemps ?', 'Vous préférez quelle lame, vous ?', 'mon grand-père faisait des couteaux à Thiers', 'au revoir est un mot triste', '', '   ']) D('couteaux', t, null);
  D('mode', 'je peux essayer une veste ?', 'voir'); D('wagdo', 'j’ai faim', 'voir'); D('wagdo', 'un burger', 'voir'); D('musique', 'je peux jouer du piano ?', 'piano'); D('musique', 'vous avez des guitares ?', 'voir'); D('musique', 'j’aime la pluie', null); D('inconnue', 'des armes', null);
});
test('chaque demande a sa réplique écrite et sa voix enregistrée', () => {
  const index = JSON.parse(fs.readFileSync(new URL('../client/public/voix/boutiques/index.json', import.meta.url)));
  for (const [b, L] of Object.entries(DEMANDES)) for (const d of L) { const r = REPLIQUES[`${b}_${d.dire}`]; assert.ok(r?.length, `${b}_${d.dire}`); }
  for (const [k, l] of Object.entries(REPLIQUES)) l.forEach((_, i) => { assert.ok(index[`${k}_${i}`] !== undefined && fs.existsSync(new URL(`../client/public/voix/boutiques/${k}_${i}.mp3`, import.meta.url)), `${k}_${i}`); });
});
