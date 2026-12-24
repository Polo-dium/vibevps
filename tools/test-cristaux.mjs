// Les cristaux de Chamonix : fours du jour, récolte, bijoux, serveur, voix.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createHash } from 'node:crypto';
import * as R from '../shared/cristaux.js';
import { SITES } from '../shared/cristaux-sites.js';
import { REPLIQUES, TEXTES } from '../shared/cristaux-textes.js';
import { EMOTIONS } from '../shared/emotions.js';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-cristaux-'));
const { q } = await import('../server/src/db.js');
const S = await import('../server/src/cristaux.js');
const { voixDe } = await import('../server/src/npcTalk.js');
const { MINERAUX, PIECES, foursDuJour, pistesDuJour, recolte, tailleDe, site, jourDe, DECALAGE, DELAI } = R;

test('les fours du jour : les mêmes pour tous, bien placés, tous les minéraux', () => {
  const vus = new Set();
  for (let j = 20000; j < 20365; j++) {
    const f = foursDuJour(j);
    assert.deepEqual(f, foursDuJour(j));
    assert.equal(new Set(f.map((x) => x.four)).size, f.length, 'pas deux fois le même');
    for (const { four, mineral, n } of f) {
      const s = site(four), m = MINERAUX[mineral];
      assert.ok(s.y >= m.haut && s.y < m.bas, `${m.nom} à ${s.y} m`);
      if (m.granite) assert.ok(s.granite, `${m.nom} hors du granite`);
      assert.equal(n, m.n); vus.add(four);
    }
    for (let a = 0; a < f.length; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(site(f[a].four).x - site(f[b].four).x, site(f[a].four).z - site(f[b].four).z) >= 260);
    MINERAUX.forEach((m, k) => assert.equal(f.filter((x) => x.mineral === k).length, m.id === 'gwindel' && j % 2 ? 0 : m.jour, `${m.nom}, jour ${j}`));
    const p = pistesDuJour(j);
    assert.equal(p.length, 2); assert.ok(p.every((i) => f.some((x) => x.four === i))); assert.notEqual(p[0], p[1]);
    assert.ok(/Brévent|Planpraz|Index|Plan de l|Grands Montets/.test(site(p[0]).depart), 'une piste facile, sous une remontée');
  }
  assert.ok(vus.size > SITES.length * 0.8, `${vus.size} emplacements vus en un an sur ${SITES.length}`);
});
test('un raté casse un cristal, jamais tous ; la main compte pour la taille', () => {
  assert.deepEqual([0, 1, 2, 3].map((c) => recolte(3, c)), [1, 1, 2, 3]); assert.equal(recolte(1, 0), 1); assert.equal(recolte(3, 99), 3);
  for (let k = 0; k < 4; k++) for (let g = 0; g < 300; g++) { const t = tailleDe(k, g * 7919, 20450, 12, 3), m = tailleDe(k, g * 7919, 20450, 12, 0); assert.ok(t >= MINERAUX[k].cm[0] && t <= MINERAUX[k].cm[1] && m <= t); }
});
test('les prix montent, la couronne demande les quatre minéraux', () => {
  assert.ok(PIECES.at(-1).prix.every((n) => n > 0));
  for (let i = 1; i < PIECES.length; i++) assert.ok(PIECES[i].xp > PIECES[i - 1].xp);
  // une première pièce en une session : les deux cristaux de roche faciles suffisent
  assert.ok(2 * MINERAUX[0].n >= PIECES[0].prix[0]);
});
const devant = (i) => { const s = site(i); return [s.x + DECALAGE + 3, s.y + 1, s.z - 2]; };
test('le serveur décide : bon jour, devant le four, une seule fois', () => {
  q.createPlayer.run('p1', 'Ana', 't1', 1); q.createPlayer.run('p2', 'Bob', 't2', 1);
  let t = 20451 * 86_400_000 + 5 * 3_600_000;
  const f = foursDuJour(jourDe(t)), un = f.find((x) => x.mineral === 0), ailleurs = SITES.findIndex((_, i) => !f.some((x) => x.four === i));
  assert.ok(S.recolter('p1', { four: ailleurs, coups: 3 }, devant(ailleurs), t).erreur, 'four fermé');
  assert.ok(S.recolter('p1', { four: un.four, coups: 3 }, null, t).erreur, 'position inconnue');
  assert.ok(S.recolter('p1', { four: un.four, coups: 3 }, [0, 0, 0], t).erreur, 'trop loin');
  assert.ok(S.recolter('p1', { four: un.four, coups: 3 }, devant(un.four).map((v, i) => (i ? v : v - DECALAGE)), t).erreur, 'depuis Lyon');
  const r = S.recolter('p1', { four: un.four, coups: 3 }, devant(un.four), t);
  assert.deepEqual(r.stock, [3, 0, 0, 0]); assert.equal(r.trouve.premier, true); assert.equal(r.trouve.record, true); assert.equal(r.xpGain, MINERAUX[0].xp);
  assert.ok(r.trouve.lieu.startsWith('près ')); assert.deepEqual(r.faits, [un.four]);
  assert.ok(S.recolter('p1', { four: un.four, coups: 3 }, devant(un.four), t + 60_000).erreur, 'déjà vidé');
  const deux = f.filter((x) => x.mineral === 0)[1];
  assert.ok(S.recolter('p1', { four: deux.four, coups: 3 }, devant(deux.four), t + 1000).erreur, 'trop vite');
  assert.equal(S.recolter('p1', { four: deux.four, coups: 'x' }, devant(deux.four), t + DELAI + 1000).stock[0], 4);
  // l'autre joueur trouve le même four plein
  assert.equal(S.recolter('p2', { four: un.four, coups: 2 }, devant(un.four), t).stock[0], 2);
  assert.equal(q.leaderboard.all('cristaux')[0].score, 4);
});
test('fabriquer : payé une fois, porté aussitôt ; on ne porte que ce qu’on a', () => {
  assert.ok(S.fabriquer('p1', 1).erreur); assert.ok(S.fabriquer('p1', 9).erreur); assert.equal(S.porterBijoux('p1', 1), null);
  const r = S.fabriquer('p1', 0);
  assert.equal(r.fait, 0); assert.deepEqual(r.stock, [1, 0, 0, 0]); assert.deepEqual(r.total, [4, 0, 0, 0]); assert.equal(r.bj, 1); assert.equal(S.bijouxDe('p1'), 1);
  assert.ok(S.fabriquer('p1', 0).erreur, 'une seule fois');
  assert.equal(S.porterBijoux('p1', 3), null); assert.equal(S.porterBijoux('p1', 0).bj, 0); assert.equal(S.porterBijoux('p1', 1).bj, 1); assert.equal(S.porterBijoux('p1', -1), null);
  assert.equal(S.bijouxDe('p2'), 0); assert.equal(S.etatCristaux('p2').vitrine[0].name, S.etatCristaux('p1').vitrine[0].name);
});
test('tout le parcours tient en quelques semaines de jeu', () => { // quatre fours par jour, deux coups justes sur trois
  q.createPlayer.run('p3', 'Cléo', 't3', 1);
  let t = 20500 * 86_400_000 + 3_600_000, jours = 0; const quand = [];
  while (quand.length < PIECES.length && jours < 60) {
    const f = foursDuJour(jourDe(t)); let n = 0;
    for (let tour = 0; tour < 4; tour++) { // il vise la prochaine pièce, puis les suivantes
      const stock = S.stockDe('p3'), faits = S.etatCristaux('p3', t);
      const cible = PIECES.findIndex((_, i) => !faits.pieces.some((x) => x.piece === i) && !R.peut(stock, i)), m = cible < 0 ? [] : R.manque(stock, cible);
      const x = f.find((g) => !faits.faits.includes(g.four) && m[g.mineral] > 0) ?? f.filter((g) => !faits.faits.includes(g.four)).at(-1);
      if (x && n++ < 4) S.recolter('p3', { four: x.four, coups: 2 }, devant(x.four), t += DELAI + 1);
    }
    PIECES.forEach((_, i) => { if (!S.fabriquer('p3', i, t).erreur) quand.push([PIECES[i].id, jours + 1]); });
    jours++; t = (jourDe(t) + 1) * 86_400_000 + 3_600_000;
  }
  console.log('   ', quand.map((x) => x.join(' : jour ')).join(', '));
  assert.equal(quand.length, PIECES.length); assert.ok(quand[0][1] <= 2 && quand.at(-1)[1] >= 5 && quand.at(-1)[1] <= 30);
});
test('les routes répondent, et celles des canuts aussi', async () => {
  const { api } = await import('../server/src/api.js'), { default: express } = await import('express');
  const app = express(); app.use(express.json()); app.use('/api', api);
  const srv = app.listen(0); await new Promise((r) => srv.on('listening', r));
  const appel = (route, corps) => fetch(`http://localhost:${srv.address().port}/api${route}`, { method: corps ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t1' }, body: corps && JSON.stringify(corps) }).then(async (r) => [r.status, await r.json()]);
  try {
    assert.equal((await appel('/cristaux'))[1].bj, 1); assert.equal((await appel('/cristaux/porter', { bj: 0 }))[1].bj, 0); assert.equal((await appel('/cristaux/porter', { bj: 31 }))[0], 400);
    const [code, r] = await appel('/cristaux/recolter', { four: 1, coups: 3 }); assert.equal(code, 400); assert.ok(r.error);
    assert.equal((await appel('/cristaux/fabriquer', { piece: 4 }))[1].error, 'Il te manque des cristaux.');
    assert.equal((await appel('/canuts/foulard', { soie: 0 }))[1].soie, 0);
  } finally { srv.close(); srv.closeAllConnections?.(); }
});
test('Séraphine a un caractère, une réplique par bijou, des mines connues', () => {
  assert.equal(voixDe('cristalliere'), 'marchande'); assert.equal(REPLIQUES.piece.length, PIECES.length);
  for (const l of Object.values(REPLIQUES)) for (const [fr, en, mine] of l) assert.ok(fr && en && EMOTIONS.includes(mine), fr);
});
test('chaque réplique a son fichier, à jour', () => {
  const d = new URL('../client/public/voix/cristaux/', import.meta.url), index = JSON.parse(fs.readFileSync(new URL('index.json', d)));
  for (const [id, [, texte]] of Object.entries(TEXTES)) {
    assert.equal(index[id]?.h, createHash('sha1').update(texte).digest('hex').slice(0, 12), `voix à régénérer : ${id}`);
    assert.ok(fs.statSync(new URL(`${id}.mp3`, d)).size > 4000, id);
  }
});
