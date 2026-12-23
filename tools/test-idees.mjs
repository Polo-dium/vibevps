// Panneaux « idées » et « bugs » (server/src/idees.js) sur une base vide à part.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-idees-'));
const { q } = await import('../server/src/db.js');
const I = await import('../server/src/idees.js');
const { report } = await import('../server/src/moderation.js');
const J = {};
for (const n of ['Ana', 'Bob', 'Cleo', 'Dan', 'Polo']) { q.createPlayer.run(n, n, `t${n}`, 1); J[n] = q.playerById.get(n); }
J.Polo.is_admin = 1;
const T = Date.now();

test('proposer, voter, changer d’avis', () => {
  const id = I.proposer(J.Ana, { kind: 'idee', text: '  Un  tramway qu’on peut conduire ' }, T);
  I.voter(J.Bob, id, 1); I.voter(J.Cleo, id, -1);
  let x = I.lister(J.Bob).find((y) => y.id === id);
  assert.equal(x.text, 'Un tramway qu’on peut conduire');
  assert.deepEqual([x.pour, x.contre, x.moi, x.mien, x.auteur], [2, 1, 1, false, 'Ana']); // (+1 de l'auteur)
  assert.equal(x.info, undefined);
  assert.deepEqual(I.voter(J.Bob, id, -1), { pour: 1, contre: 2, moi: -1 });
  assert.deepEqual(I.voter(J.Bob, id, 0), { pour: 1, contre: 1, moi: 0 });
  assert.throws(() => I.voter(J.Bob, id, 5));
});

test('garde-fous : trop court, trop vite, propos interdits', () => {
  assert.throws(() => I.proposer(J.Bob, { kind: 'idee', text: 'court' }, T), /détails/);
  assert.throws(() => I.proposer(J.Bob, { kind: 'autre', text: 'assez long pour passer' }, T));
  assert.throws(() => I.proposer(J.Ana, { kind: 'bug', text: 'un deuxième tout de suite' }, T + 1000), /Doucement/);
  assert.throws(() => I.proposer(J.Bob, { kind: 'idee', text: 'heil hitler mes amis' }, T), /accepté/);
  const id = I.proposer(J.Bob, { kind: 'bug', text: 'appelle-moi au 06 12 34 56 78 pour ce bug', info: 'lyon · 1, 2' }, T);
  const x = I.lister(J.Polo).find((y) => y.id === id);
  assert.ok(!x.text.includes('12 34')); assert.equal(x.info, 'lyon · 1, 2');
});

test('réalisée : auteur crédité et prévenu une fois, votes clos', () => {
  const id = I.lister(J.Ana).find((x) => x.mien).id;
  const r = I.decider(id, { status: 'fait', reply: 'Ligne T1' }, T + 5);
  assert.equal(r.playerId, 'Ana');
  assert.match(r.notice.text, /tramway.*Ligne T1/);
  assert.deepEqual(I.decider(id, { status: 'fait' }), {}); // rien à redire
  assert.equal(I.avisEnAttente('Ana').length, 1);
  I.avisVu('Bob', r.notice.id); assert.equal(I.avisEnAttente('Ana').length, 1); // pas le sien
  I.avisVu('Ana', r.notice.id); assert.equal(I.avisEnAttente('Ana').length, 0);
  assert.throws(() => I.voter(J.Bob, id, 1), /clos/);
});

test('trois signalements masquent ; supprimer efface', () => {
  const id = I.proposer(J.Dan, { kind: 'idee', text: 'une proposition douteuse' }, T);
  assert.throws(() => report(J.Dan, { kind: 'idee', target: id }));
  for (const n of ['Ana', 'Bob', 'Cleo']) report(J[n], { kind: 'idee', target: id });
  assert.ok(!I.lister(J.Ana).some((x) => x.id === id));
  I.decider(id, { action: 'supprimer' });
  assert.throws(() => I.decider(id, { status: 'fait' }), /existe plus/);
});
