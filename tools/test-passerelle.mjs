// Banc de tools/passerelle-modeles.mjs et du scénario tools/banc-modeles-jeu.mjs,
// sans réseau ni clé : deux faux fournisseurs (Anthropic, Mistral) en local.
//   node --test tools/test-passerelle.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'passerelle-'));
const vus = { anthropic: [], mistral: [] };
// Réponse plausible d'après la demande : tableau JSON de même taille pour une
// traduction, verdict pour une image, mission pour une liste de lieux, sinon du texte
function repondre(sys, user, image) {
  if (image) return '{"ok": true}';
  if (/^\s*\[/.test(user)) return JSON.stringify(JSON.parse(user).map((t) => `EN:${t}`));
  if (/Lieux :/.test(user)) return 'Voilà : {"placeId": "bellecour", "objet": "une quenelle dorée", "emoji": "🥖", "demande": "Va me la chercher, gone !", "merci": "Merci !"}';
  if (/PANNE/.test(user)) return null;
  return `Réponse à « ${user.slice(0, 30)} » (${sys.length})`;
}
const lireCorps = async (req) => { const c = []; for await (const x of req) c.push(x); return JSON.parse(Buffer.concat(c).toString('utf8')); };
let fauxA, fauxM, P;
before(async () => {
  fauxA = http.createServer(async (req, res) => {
    const b = await lireCorps(req); vus.anthropic.push({ b, h: req.headers });
    const u = b.messages.at(-1).content;
    const user = typeof u === 'string' ? u : u.filter((x) => x.type === 'text').map((x) => x.text).join(' ');
    const text = repondre(typeof b.system === 'string' ? b.system : '', user, Array.isArray(u) && u.some((x) => x.type === 'image'));
    if (b.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = (o) => res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
      ev({ type: 'message_start', message: { usage: { input_tokens: 12, output_tokens: 0 } } });
      for (const part of [text.slice(0, 5), text.slice(5)]) ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: part } });
      ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 7 } });
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 12, output_tokens: 7 } }));
  }).listen(0, '127.0.0.1');
  fauxM = http.createServer(async (req, res) => {
    const b = await lireCorps(req); vus.mistral.push({ b, h: req.headers });
    const sys = b.messages.find((m) => m.role === 'system')?.content ?? '';
    const u = b.messages.at(-1).content;
    const user = typeof u === 'string' ? u : u.filter((x) => x.type === 'text').map((x) => x.text).join(' ');
    const text = b.model === 'modele-bavard' ? 'Bien sûr ! Voici la traduction demandée, sans JSON.' : repondre(sys, user, Array.isArray(u) && u.some((x) => x.type === 'image_url'));
    if (text === null) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"message":"panne"}'); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'c1', model: b.model, choices: [{ message: { role: 'assistant', content: text }, finish_reason: b.max_tokens < 5 ? 'length' : 'stop' }], usage: { prompt_tokens: 20, completion_tokens: 9 } }));
  }).listen(0, '127.0.0.1');
  await new Promise((r) => setTimeout(r, 50));
  Object.assign(process.env, {
    PASSERELLE_ANTHROPIC_URL: `http://127.0.0.1:${fauxA.address().port}`,
    MISTRAL_BASE_URL: `http://127.0.0.1:${fauxM.address().port}`,
    ANTHROPIC_API_KEY: 'cle-a', MISTRAL_API_KEY: 'cle-m',
  });
  P = await import('./passerelle-modeles.mjs');
});
after(() => { fauxA.close(); fauxM.close(); });

const post = (port, body, headers = {}) => fetch(`http://127.0.0.1:${port}/v1/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'cle-appli', 'anthropic-version': '2023-06-01', ...headers }, body: JSON.stringify(body) });

test('traduction de la demande : consigne, image, outils retirés', () => {
  const { chat, notes } = P.versChat({
    system: [{ type: 'text', text: 'Tu es un PNJ.' }], max_tokens: 120, temperature: 0.2, stop_sequences: ['FIN'],
    thinking: { type: 'disabled' }, output_config: { effort: 'low' }, tools: [{ type: 'web_search_20250305', name: 'web_search' }],
    messages: [
      { role: 'user', content: 'Salut' }, { role: 'assistant', content: [{ type: 'text', text: 'Oh gone !' }] },
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }, { type: 'text', text: 'Verdict ?' }] },
    ],
  }, 'mistral-x');
  assert.deepEqual(chat.messages[0], { role: 'system', content: 'Tu es un PNJ.' });
  assert.equal(chat.messages[2].content, 'Oh gone !');
  assert.deepEqual(chat.messages[3].content[0], { type: 'image_url', image_url: 'data:image/png;base64,AAAA' });
  assert.equal(chat.model, 'mistral-x'); assert.equal(chat.max_tokens, 120); assert.deepEqual(chat.stop, ['FIN']);
  assert.equal(chat.thinking, undefined); assert.equal(chat.tools, undefined);
  assert.match(notes.join(' '), /outils retirés \(web_search\)/);
});

test('enregistrer : relais fidèle vers Anthropic (clé de l’appli comprise), cassette écrite, flux compris', async () => {
  const cassette = path.join(tmp, 'a.jsonl');
  const srv = await P.demarrer({ port: 0, cassette, silence: true });
  const port = srv.address().port;
  const r1 = await (await post(port, { model: 'claude-haiku-5-5', max_tokens: 50, system: 'Sois bref.', messages: [{ role: 'user', content: 'Bonjour' }] })).json();
  assert.match(r1.content[0].text, /Réponse à « Bonjour »/);
  assert.equal(vus.anthropic.at(-1).h['x-api-key'], 'cle-appli');
  const flux = await (await post(port, { model: 'claude-haiku-5-5', max_tokens: 50, stream: true, system: '', messages: [{ role: 'user', content: 'En flux' }] })).text();
  assert.match(flux, /content_block_delta/);
  srv.close();
  const c = P.lire(cassette);
  assert.equal(c.length, 2);
  assert.match(c[0].rep.texte, /Bonjour/); assert.equal(c[0].rep.usage.output_tokens, 7);
  assert.match(c[1].rep.texte, /Réponse à « En flux »/); assert.equal(c[1].rep.stop, 'end_turn');
});

test('servir : l’appli parle Anthropic, la passerelle parle Mistral (réponse, flux, erreur)', async () => {
  const srv = await P.demarrer({ port: 0, modele: 'mistral-x', cassette: path.join(tmp, 'm.jsonl'), silence: true });
  const port = srv.address().port;
  const r = await (await post(port, { model: 'claude-haiku-5-5', max_tokens: 50, system: 'Sois bref.', thinking: { type: 'disabled' }, messages: [{ role: 'user', content: 'Bonjour' }] })).json();
  assert.equal(r.type, 'message'); assert.equal(r.content[0].type, 'text'); assert.equal(r.stop_reason, 'end_turn');
  assert.deepEqual(r.usage, { input_tokens: 20, output_tokens: 9 });
  assert.equal(vus.mistral.at(-1).b.model, 'mistral-x');
  assert.equal(vus.mistral.at(-1).h.authorization, 'Bearer cle-m');
  const coupe = await (await post(port, { model: 'x', max_tokens: 2, messages: [{ role: 'user', content: 'Long' }] })).json();
  assert.equal(coupe.stop_reason, 'max_tokens');
  const flux = await (await post(port, { model: 'x', max_tokens: 50, stream: true, messages: [{ role: 'user', content: 'En flux' }] })).text();
  assert.match(P.lireFlux(flux).texte, /Réponse à « En flux »/);
  const ko = await post(port, { model: 'x', max_tokens: 50, messages: [{ role: 'user', content: 'PANNE' }] });
  assert.equal(ko.status, 502); assert.equal((await ko.json()).type, 'error');
  srv.close();
});

test('forme du JSON : même taille de tableau, mêmes clés, sinon signalé', () => {
  assert.equal(P.jugerJson('du texte', 'autre texte'), null);
  assert.equal(P.jugerJson('["a","b"]', 'Voici : ["x","y"]'), 'ok');
  assert.match(P.jugerJson('["a","b"]', '["x"]'), /tableau de 1 au lieu de 2/);
  assert.equal(P.jugerJson('{"ok":true}', '```json\n{"ok": false}\n```'), 'ok');
  assert.match(P.jugerJson('{"ok":false,"motif":"x"}', '{"ok":false}'), /clés différentes/);
  assert.equal(P.jugerJson('{"ok":true}', 'Je ne peux pas.'), 'JSON illisible');
});

test('rejouer : rapport côte à côte, JSON compté, erreurs et outils retirés signalés', async () => {
  const cassette = path.join(tmp, 'r.jsonl');
  const ligne = (req, texte) => JSON.stringify({ t: 'x', req, rep: { modele: 'claude-haiku-5-5', ms: 300, texte, stop: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } } });
  fs.writeFileSync(cassette, [
    ligne({ model: 'claude-haiku-5-5', max_tokens: 100, system: 'Traduis.', messages: [{ role: 'user', content: '["Recharger","ENRAYÉ !"]' }] }, '["Reload","JAMMED!"]'),
    ligne({ model: 'claude-haiku-5-5', max_tokens: 100, system: 'PNJ', tools: [{ type: 'web_search_20250305', name: 'web_search' }], messages: [{ role: 'user', content: 'C’est quoi une quenelle ?' }] }, 'Une merveille, gone.'),
    JSON.stringify({ t: 'x', req: { messages: [{ role: 'user', content: 'raté' }] }, rep: { modele: 'c', ms: 1, erreur: '500' } }),
  ].join('\n') + '\n');
  const rapport = path.join(tmp, 'rapport.md');
  const { bilans, md } = await P.rejouer({ cassette, modeles: ['mistral-x', 'modele-bavard', 'claude-haiku-5-5'], rapport, prix: { 'mistral-x': [0.1, 0.3] } });
  assert.equal(bilans[0].n, 2, 'l’appel en erreur de la cassette est écarté');
  assert.deepEqual([bilans[0].jsonOk, bilans[0].jsonN], [1, 1]);
  assert.deepEqual([bilans[1].jsonOk, bilans[1].jsonN], [0, 1]);
  assert.equal(bilans[2].err, 0);
  assert.match(md, /\| mistral-x \| 2 \| 0 \| 1\/1 \|/);
  assert.match(md, /JSON illisible/);
  assert.match(md, /outils retirés \(web_search\)/);
  assert.match(md, /0\.0000 \$/);
  assert.equal(fs.readFileSync(rapport, 'utf8'), md);
  // Le modèle Claude rejoué reçoit bien son nom et la demande d'origine
  assert.equal(vus.anthropic.at(-1).b.model, 'claude-haiku-5-5');
});

test('scénario du jeu : le vrai code du serveur passe par la passerelle (13 appels)', async () => {
  const cassette = path.join(tmp, 'jeu.jsonl');
  // spawn et non spawnSync : les faux fournisseurs vivent dans CE processus
  const run = (extra) => new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(import.meta.dirname, 'banc-modeles-jeu.mjs'), `--cassette=${cassette}`, '--port=8793', ...extra],
      { env: { ...process.env, BANC_SANS_CLE: '1' } });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; }); p.stderr.on('data', (d) => { stderr += d; });
    p.on('close', (status) => ok({ status, stdout, stderr }));
  });
  const a = await run([]);
  assert.equal(a.status, 0, a.stderr + a.stdout);
  assert.match(a.stdout, /étapes acceptées par le jeu sur Claude Haiku/);
  assert.equal(P.lire(cassette).length, 13);
  assert.match(a.stdout, /✅ Traduction de l’interface — 20\/20/);
  assert.match(a.stdout, /✅ Mission \(JSON\)/);
  const m = await run(['--modele=mistral-x']);
  assert.equal(m.status, 0, m.stderr + m.stdout);
  assert.match(m.stdout, /sur mistral-x/);
  assert.ok(P.lire(cassette).every((e) => e.rep.modele === 'mistral-x'));
  const bavard = await run(['--modele=modele-bavard']);
  assert.match(bavard.stdout, /❌ Traduction de l’interface — 0\/20/);
  assert.match(bavard.stdout, /REPLI/);
});
