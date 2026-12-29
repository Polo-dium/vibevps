import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process';
import { clePublique, fermer, nouvellePhrase, ouvrir } from '../server/src/coffre.js';
import { FIN, creerDrive, ecrireReglages, enPanne, envoyerSiBesoin, lireReglages } from '../server/src/copiesDrive.js';
import { nomDe } from '../shared/sauvegardeBase.js';

const T = Date.UTC(2026, 11, 29, 10, 58), J = 86_400_000;
/** un faux Google : jetons, dossiers, envoi en deux temps, liste par pages, suppression */
async function google(o = {}) {
  const F = new Map(), S = { F, coupe: 0, abime: false, retire: false, supprimes: [], defis: null, jetons: 0 }; let n = 0;
  const srv = http.createServer(async (q, r) => {
    const L = []; for await (const c of q) L.push(c); const B = Buffer.concat(L), u = new URL(q.url, 'http://x'), dire = (c, j, h = {}) => { r.writeHead(c, { 'Content-Type': 'application/json', ...h }); r.end(j == null ? '' : JSON.stringify(j)); };
    if (u.pathname === '/token') { S.jetons++; const p = new URLSearchParams(B.toString()); if (S.retire) return dire(400, { error: 'invalid_grant' }); if (p.get('grant_type') === 'authorization_code') { if (crypto.createHash('sha256').update(p.get('code_verifier')).digest('base64url') !== S.defi) return dire(400, { error: 'invalid_grant', error_description: 'PKCE' }); return dire(200, { access_token: 'A', refresh_token: 'R', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.file' }); } return dire(200, { access_token: 'A', expires_in: 3600 }); }
    if (q.headers.authorization !== 'Bearer A') return dire(401, {}); if (S.coupe > 0) { S.coupe--; return dire(503, {}); }
    if (u.pathname === '/upload/drive/v3/files') { const id = `s${++n}`; F.set(id, { id, ...JSON.parse(B.toString()), attend: true }); return dire(200, null, { Location: `http://127.0.0.1:${srv.address().port}/session/${id}` }); }
    if (u.pathname.startsWith('/session/')) { const f = F.get(u.pathname.slice(9)); f.attend = false; f.corps = S.abime ? B.subarray(1) : B; f.size = String(B.length); return dire(200, { id: f.id, md5Checksum: crypto.createHash('md5').update(f.corps).digest('hex') }); }
    if (u.pathname === '/drive/v3/files' && q.method === 'POST') { const id = `d${++n}`; F.set(id, { id, ...JSON.parse(B.toString()) }); return dire(200, { id }); }
    if (u.pathname === '/drive/v3/files') { const d = /'(.+?)' in parents/.exec(u.searchParams.get('q'))[1], l = [...F.values()].filter((f) => f.parents?.includes(d) && !f.attend), i = +(u.searchParams.get('pageToken') ?? 0), p = o.page ?? 5; return dire(200, { files: l.slice(i, i + p).map(({ id, name, size }) => ({ id, name, size })), nextPageToken: i + p < l.length ? String(i + p) : undefined }); }
    const id = u.pathname.split('/').pop(), f = F.get(id); if (!f) return dire(404, {}); if (q.method === 'DELETE') { F.delete(id); S.supprimes.push(f.name); r.writeHead(204); return r.end(); } if (u.searchParams.get('alt') === 'media') { r.writeHead(200); return r.end(f.corps); } dire(200, { id, trashed: !!f.trashed });
  }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`; return Object.assign(S, { base, options: { google: { jeton: `${base}/token`, api: base } }, fermer: () => srv.close() });
}
const place = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-drive-')), c = path.join(d, 'sauvegardes'); fs.mkdirSync(c); return [d, c]; };

test('coffre : seule la bonne phrase ouvre, et rien ne se modifie en douce', () => {
  const p = nouvellePhrase(), cle = clePublique(p), clair = crypto.randomBytes(300_000), c = fermer(clair, cle); assert.match(p, /^([2-9A-HJ-NP-Z]{4}-){6}[2-9A-HJ-NP-Z]{4}$/);
  assert.ok(ouvrir(c, p).equals(clair)); assert.ok(ouvrir(c, p.toLowerCase().replace(/-/g, ' ')).equals(clair), 'minuscules et espaces acceptés'); assert.ok(!fermer(clair, cle).equals(c)); assert.equal(c.indexOf(clair.subarray(0, 16)), -1);
  assert.throws(() => ouvrir(c, nouvellePhrase()), /mauvaise phrase/); for (const i of [5, 40, 50, 70, c.length - 1]) { const x = Buffer.from(c); x[i] ^= 1; assert.throws(() => ouvrir(x, p), /mauvaise phrase/); } assert.throws(() => ouvrir(Buffer.alloc(100), p), /pas une copie/);
});
test('envoi : chiffré, contrôlé, une fois par copie ; pannes et ménage', async () => {
  const g = await google(), [d, c] = place(), p = nouvellePhrase(); fs.writeFileSync(path.join(c, nomDe(T)), 'BASE SECRETE');
  assert.equal(await envoyerSiBesoin(d, c, g.options), false, 'pas relié : rien ne part'); ecrireReglages(d, { client: 'c', secret: 's', renouvellement: 'R', cle: clePublique(p), relie: T }); assert.equal(fs.statSync(path.join(d, 'copies-drive.json')).mode & 0o77, 0);
  g.coupe = 1; assert.equal(await envoyerSiBesoin(d, c, g.options), true, 'une erreur passagère se réessaie'); assert.equal(await envoyerSiBesoin(d, c, g.options), false); const f = [...g.F.values()].find((x) => x.name.endsWith(FIN)); assert.equal(f.corps.indexOf('SECRETE'), -1); assert.equal(ouvrir(f.corps, p).toString(), 'BASE SECRETE');
  const D = creerDrive(lireReglages(d), g.options); for (let i = 1; i < 40; i++) { const n = path.join(c, nomDe(T + i * J)); fs.writeFileSync(n, `jour ${i}`); await D.envoyer(n); } const L = await D.liste(); assert.ok(L.length >= 16 && L.length <= 22, `${L.length} copies`); assert.equal(L[0].name, nomDe(T + 39 * J) + FIN); assert.ok(g.supprimes.every((n) => n.endsWith(FIN)));
  const avant = L.length; g.abime = true; fs.writeFileSync(path.join(c, nomDe(T + 40 * J)), 'x'); await assert.rejects(D.envoyer(path.join(c, nomDe(T + 40 * J))), /pas la bonne/); g.abime = false; assert.equal((await D.liste()).length, avant, 'une copie abîmée ne chasse pas les bonnes');
  g.F.set('photo', { id: 'photo', name: 'vacances.jpg', parents: [lireReglages(d).dossier], corps: Buffer.from('x') }); await D.envoyer(path.join(c, nomDe(T + 40 * J))); assert.ok(g.F.has('photo'), 'jamais touché à autre chose');
  g.retire = true; ecrireReglages(d, { ...lireReglages(d), dernier: null }); await assert.rejects(envoyerSiBesoin(d, c, g.options), /retiré l’autorisation/); assert.match(lireReglages(d).erreur, /relier/); assert.equal(await envoyerSiBesoin(d, c, g.options), false, 'pas plus d’un essai par heure');
  ecrireReglages(d, { ...lireReglages(d), quand: T }); assert.equal(enPanne(d, 3, T + 2 * J), null); assert.match(enPanne(d, 3, T + 4 * J), /relier/); g.fermer(); fs.rmSync(d, { recursive: true });
});
test('l’outil, de bout en bout : relier, liste, récupérer, ouvrir', async () => {
  const g = await google(), [d, c] = place(), nom = nomDe(T); fs.writeFileSync(path.join(c, nom), 'BASE DE POLO'); let phrase = null;
  const lancer = (args, repondre) => new Promise((fin) => { const k = spawn(process.execPath, ['tools/copies-drive.mjs', ...args], { env: { ...process.env, LYON_DATA: d, FAUX_GOOGLE: g.base } }); let t = '', vu = 0; const lire = (b) => { t += b; const r = repondre?.(t.slice(vu)); if (r != null) { vu = t.length; k.stdin.write(`${r}\n`); } }; k.stdout.on('data', lire); k.stderr.on('data', lire); k.on('exit', (code) => fin({ code, t })); });
  const relier = (faux) => lancer(['relier'], (s) => { if (/ID client : $/.test(s)) return 'x.apps.googleusercontent.com'; if (/secret du client.* : $/.test(s)) return 'SECRET-CLIENT'; if (/Adresse copiée : $/.test(s)) { const u = new URL(/https:\/\/accounts\S+/.exec(s)[0]); assert.equal(u.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file'); g.defi = u.searchParams.get('code_challenge'); return `http://127.0.0.1:53682/?state=${faux ? 'autre' : u.searchParams.get('state')}&code=abc`; } if (/vérifier : $/.test(s)) return (phrase = /([2-9A-Z]{4}-){6}[2-9A-Z]{4}/.exec(s)[0]); return null; });
  let r = await relier(true); assert.equal(r.code, 1); assert.match(r.t, /ne vient pas de ce lien/); assert.equal(lireReglages(d), null);
  r = await relier(false); assert.equal(r.code, 0, r.t); assert.match(r.t, /retéléchargée et rouverte/); const reg = fs.readFileSync(path.join(d, 'copies-drive.json'), 'utf8'); assert.ok(!reg.includes(phrase), 'la phrase n’est pas gardée sur le serveur');
  assert.match((await lancer(['liste'])).t, new RegExp(nom)); assert.match((await lancer(['etat'])).t, /Dernier envoi : base-/); fs.rmSync(path.join(c, nom));
  assert.equal((await lancer(['recuperer', nom], (s) => (/affiche\) : $/.test(s) ? 'FAUX' : null))).code, 1); assert.ok(!fs.existsSync(path.join(c, nom))); r = await lancer(['recuperer', nom], (s) => (/affiche\) : $/.test(s) ? phrase : null)); assert.equal(r.code, 0, r.t); assert.equal(fs.readFileSync(path.join(c, nom), 'utf8'), 'BASE DE POLO');
  const main = path.join(d, nom + FIN); fs.writeFileSync(main, [...g.F.values()].find((f) => f.name === nom + FIN).corps); fs.rmSync(path.join(c, nom)); assert.equal((await lancer(['ouvrir', main], (s) => (/affiche\) : $/.test(s) ? phrase : null))).code, 0); assert.equal(fs.readFileSync(path.join(c, nom), 'utf8'), 'BASE DE POLO');
  await lancer(['couper']); assert.equal(lireReglages(d), null); g.fermer(); fs.rmSync(d, { recursive: true });
});
