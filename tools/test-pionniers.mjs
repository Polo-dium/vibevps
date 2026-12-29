// Mur des pionniers (server/src/pionniers.js) et murs réservés (shared/salle-reservee.js), sur une base vide à part.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
process.env.LYON_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-pionniers-'));
for (const k of ['PIPER', 'WHISPER', 'POCKET']) process.env[`${k}_AUTO_INSTALL`] = '0';
const { db, q, insertTagWithLimit } = await import('../server/src/db.js'), I = await import('../server/src/idees.js'), P = await import('../server/src/pionniers.js');
const { reserve, reserveMonde, MUR, versLocal } = await import('../shared/salle-reservee.js'), { PLAN, REPERE, versMonde } = await import('../shared/bellecour.js');
const J = {}; for (const n of ['Ana', 'Bob', 'Cleo', 'Dan']) { q.createPlayer.run(n, n, `t${n}`, 1); J[n] = q.playerById.get(n); }
const T = Date.now() - 9e6, tag = (id, qui, t) => insertTagWithLimit([id, qui, 'data:image/png;base64,AAAA', 300, 2, 300, 0, 0, 0, 1, 2, t]);

test('du plus ancien au plus récent, une seule fois chacun, idées masquées et bannis exclus', () => {
  assert.deepEqual(P.pionniers(), []);
  I.proposer(J.Bob, { kind: 'bug', text: 'la porte ne ferme pas' }, T); const a = I.proposer(J.Ana, { kind: 'idee', text: 'un tramway à conduire' }, T + 1e5); const b = I.proposer(J.Bob, { kind: 'idee', text: 'des vélos partout' }, T + 2e5);
  const c = I.proposer(J.Cleo, { kind: 'idee', text: 'une idée à masquer' }, T + 3e5); db.prepare('UPDATE ideas SET hidden = 1 WHERE id = ?').run(c); I.proposer(J.Dan, { kind: 'idee', text: 'encore une autre idée' }, T + 4e5);
  assert.deepEqual(P.pionniers().map((p) => [p.nom, p.n, p.idee, p.tag]), [['Bob', 2, null, null], ['Ana', 1, null, null], ['Dan', 1, null, null]]);
  I.decider(b, { status: 'fait' }); I.decider(1, { status: 'fait' }); I.decider(a, { status: 'fait' });
  assert.deepEqual(P.pionniers().map((p) => p.idee), ['des vélos partout', 'un tramway à conduire', null]); // (l'idée passe avant le bug corrigé)
  db.prepare('UPDATE players SET banned_until = ? WHERE id = ?').run(Date.now() + 1e7, 'Dan'); assert.equal(P.pionniers().length, 2);
  assert.ok(!JSON.stringify(P.pionniers()).includes('player') && !('id' in P.pionniers()[0]));
});
test('son dernier tag encore visible, et l’image d’un pionnier seulement', () => {
  tag('v1', 'Ana', T); tag('v2', 'Ana', T + 5); tag('c1', 'Cleo', T);
  assert.equal(P.pionniers()[1].tag, 'v2'); db.prepare("UPDATE tags SET hidden = 1 WHERE id = 'v2'").run(); assert.equal(P.pionniers()[1].tag, 'v1');
  assert.ok(P.imageDuTag('v1')); assert.equal(P.imageDuTag('v2'), null); assert.equal(P.imageDuTag('c1'), null); assert.equal(P.imageDuTag('rien'), null);
});
test('murs réservés : mêmes réponses dans le repère de la salle et dans le monde', () => {
  const a = PLAN.arcade, [cx, cz] = versMonde(a.u, a.v), yaw = REPERE.yaw + a.tour, c = Math.cos(yaw), s = Math.sin(yaw), monde = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
  const cas = [[0, 2, 9.1, 'salle'], [16.3, 3, -4, 'salle'], [0, 1.5, 0, 'salle'], [-10, 5, -9.4, 'salle'], [(MUR.x0 + MUR.x1) / 2, 1.8, MUR.z + 0.2, 'mur'], [MUR.x1, 1, MUR.z - 0.2, 'mur'], [19.5, 1.5, 16, null], [30, 2, 9, null], [0, 2, -14, null], [0, -300, 0, null], [0, 40, 0, null]];
  for (const [x, y, z, v] of cas) { const [X, Z] = monde(x, z); assert.equal(reserve(x, y, z), v, `${x},${z}`); assert.equal(reserveMonde(X, y, Z), v, `monde ${x},${z}`); const l = versLocal(X, Z, { cx, cz, yaw }); assert.ok(Math.abs(l[0] - x) < 1e-6 && Math.abs(l[1] - z) < 1e-6); }
});
test('le serveur refuse le tag, et garde ceux d’avant', async () => {
  const express = (await import('express')).default, { api } = await import('../server/src/api.js').then((m) => ({ api: m.api ?? m.default })); const app = express(); app.use(express.json({ limit: '2mb' })); app.use('/api', api);
  const srv = http.createServer(app); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const U = `http://127.0.0.1:${srv.address().port}/api`, H = { 'Content-Type': 'application/json', Authorization: 'Bearer tBob' };
  const poser = (x, y, z) => fetch(`${U}/tags`, { method: 'POST', headers: H, body: JSON.stringify({ image: 'data:image/png;base64,AAAA', p: [x, y, z], quat: [0, 0, 0, 1], size: 2 }) });
  const [X, Z] = versMonde(PLAN.arcade.u, PLAN.arcade.v - 9.05); insertTagWithLimit(['vieux', 'Bob', 'data:image/png;base64,AAAA', X, 2, Z, 0, 0, 0, 1, 2, T]);
  const r = await poser(X, 2, Z); assert.equal(r.status, 403); assert.match((await r.json()).error, /salle d’arcade/); assert.equal((await poser(200, 2, 200)).status, 200);
  assert.ok(q.tagById.get('vieux')); // rien n'est effacé
  const l = await (await fetch(`${U}/pionniers`, { headers: H })).json(); assert.equal(l.liste[0].nom, 'Bob'); assert.ok((await (await fetch(`${U}/pionniers/tag/v1`, { headers: H })).json()).image); assert.equal((await fetch(`${U}/pionniers`)).status, 401);
  srv.close();
});
test.after(() => setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref());
