import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
process.env.LYON_DATA = mkdtempSync(join(tmpdir(), 'comptes-')); process.env.GOOGLE_CLIENT_ID = 'jeu.apps.googleusercontent.com';
const express = createRequire(new URL('../server/package.json', import.meta.url))('express');
const { verifierJeton } = await import('../server/src/jetonGoogle.js'), { creerFrein } = await import('../server/src/comptes.js'), { api } = await import('../server/src/api.js');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = (corps, { tete = { alg: 'RS256', kid: 'k1' }, cle = privateKey } = {}) => { const t = `${b(tete)}.${b({ aud: process.env.GOOGLE_CLIENT_ID, iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 3000, sub: '42', ...corps })}`; return `${t}.${crypto.sign('RSA-SHA256', Buffer.from(t), cle).toString('base64url')}`; };
const lire = (j) => verifierJeton(j, process.env.GOOGLE_CLIENT_ID, { cles: async () => [jwk] });

test('jeton Google : seul un vrai jeton, pour nous et pas périmé, passe', async () => {
  assert.equal((await lire(jeton({}))).sub, '42');
  for (const c of [{ aud: 'autre' }, { iss: 'https://mechant.fr' }, { exp: 5 }, { sub: '' }]) await assert.rejects(lire(jeton(c)));
  await assert.rejects(lire(jeton({}, { cle: crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey })));
  await assert.rejects(lire(jeton({}, { tete: { alg: 'none', kid: 'k1' } }))); await assert.rejects(lire(jeton({}, { tete: { alg: 'RS256', kid: 'zz' } }))); await assert.rejects(lire('a.b')); await assert.rejects(verifierJeton(jeton({}), '', {}));
});
test('frein : huit essais, puis on attend', () => { const f = creerFrein(8, 1000); for (let i = 0; i < 8; i++) f.rate('x', 0); assert.ok(f.bloque('x', 10)); assert.ok(!f.bloque('x', 2000)); assert.ok(!f.bloque('y', 10)); });

test('parcours complet : pseudo, sauvegarde sur deux appareils, Google', async (t) => {
  const vraiFetch = globalThis.fetch; globalThis.fetch = (u, o) => (String(u).includes('googleapis') ? Promise.resolve(new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'cache-control': 'max-age=600' } })) : vraiFetch(u, o));
  const app = express(); app.use(express.json()); app.use('/api', api); const srv = app.listen(0); await new Promise((r) => srv.once('listening', r)); t.after(() => { globalThis.fetch = vraiFetch; srv.close(); setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref(); });
  const P = async (chemin, corps, token) => { const r = await vraiFetch(`http://127.0.0.1:${srv.address().port}/api${chemin}`, { method: corps ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: corps && JSON.stringify(corps) }); return { s: r.status, ...(await r.json()) }; };
  const sac = (o) => ({ sac: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { s: JSON.stringify(v), t: 5 }])) });
  const A = await P('/register', { name: 'Gone1', pin: 'traboule' }); assert.equal(A.s, 200);
  await P('/me/save', sac({ lyon_tenues: ['poilu'] }), A.token); const deux = await P('/register', { name: 'gone1', pin: 'traboule' }); assert.equal(deux.token, A.token);
  assert.deepEqual(JSON.parse((await P('/me/save', sac({ lyon_tenues: ['garde_royal'] }), deux.token)).sac.lyon_tenues.s).sort(), ['garde_royal', 'poilu']);
  assert.equal((await P('/me/save', sac({}))).s, 401);
  // Google : lier, retrouver, refuser un vol
  assert.equal((await P('/google', { jeton: jeton({}) }, A.token)).lie, true); assert.equal((await P('/me', null, A.token)).google, true);
  assert.equal((await P('/google', { jeton: jeton({ n: 2 }) })).id, A.id, 'autre appareil : même compte');
  const j3 = jeton({ n: 3 }); assert.equal((await P('/google', { jeton: j3 })).s, 200); assert.equal((await P('/google', { jeton: j3 })).s, 401, 'un jeton ne sert qu’une fois');
  const neuf = jeton({ sub: '77' }); assert.equal((await P('/google', { jeton: neuf })).nouveau, true); const B = await P('/google', { jeton: neuf, pseudo: 'Fenotte' }); assert.equal(B.name, 'Fenotte');
  assert.match((await P('/register', { name: 'Fenotte', pin: 'essai' })).error, /Google/);
  // un invité sur un autre appareil retrouve son compte et y apporte ce qu'il a gagné
  const C = await P('/register', { name: 'Invite' }); await P('/me/save', sac({ lyon_gold: ['ak'] }), C.token); const j4 = jeton({ sub: '77', n: 4 });
  assert.equal((await P('/google', { jeton: j4 }, C.token)).autre, 'Fenotte'); const D = await P('/google', { jeton: j4, passer: true }, C.token); assert.equal(D.id, B.id);
  assert.equal(JSON.parse((await P('/me/save', sac({}), D.token)).sac.lyon_gold.s)[0], 'ak');
  assert.equal((await P('/me/google/delier', {}, B.token)).s, 400, 'sans code, délier ferait perdre le compte');
  // code secret deviné : on finit par attendre
  let s = 0; for (let i = 0; i < 9; i++) s = (await P('/register', { name: 'Gone1', pin: `faux${i}` })).s; assert.equal(s, 429);
});
