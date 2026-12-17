#!/usr/bin/env node
// PASSERELLE DE MODÈLES (17/12/2026, demande de Polo : essayer Mistral à la
// place de Claude Haiku SANS toucher au code du jeu). Un seul fichier, aucune
// dépendance (Node 18+). Le SDK Anthropic lit ANTHROPIC_BASE_URL : on pointe
// le serveur du jeu (ou n'importe quelle appli) sur cette passerelle.
//
//   enregistrer  relaie vers Anthropic et note chaque appel dans une CASSETTE
//                (les vraies consignes, les vraies questions, la réponse de Haiku)
//   rejouer      repasse la cassette sur d'autres modèles → rapport côte à côte
//   servir       fait tourner l'appli SUR un autre modèle (façade Anthropic →
//                API « chat completions » de Mistral ou de tout serveur compatible)
//   lister       modèles que ta clé Mistral peut appeler
//
//   node tools/passerelle-modeles.mjs enregistrer --cassette=jeu.jsonl
//   node tools/passerelle-modeles.mjs rejouer --cassette=jeu.jsonl \
//        --modeles=claude-haiku-5-5,mistral-small-latest --rapport=rapport.md
//   node tools/passerelle-modeles.mjs servir --modele=mistral-small-latest
//
// Clés : ANTHROPIC_API_KEY, MISTRAL_API_KEY (lues dans l'environnement, puis
// dans le .env du dossier courant). Un modèle dont le nom commence par
// « claude » part chez Anthropic, tout autre chez Mistral — ou chez
// MISTRAL_BASE_URL / --base=… (vLLM, llama.cpp, Ollama : même protocole), ce
// qui servira le jour où un modèle tourne sur un GPU loué.
//
// LIMITES à connaître : les outils (recherche web d'Anthropic, appels de
// fonctions) ne sont PAS traduits — ils sont retirés et le rapport le dit ;
// en mode servir, une réponse demandée en flux arrive d'un bloc.
import http from 'node:http';
import fs from 'node:fs';

const args = Object.fromEntries(process.argv.slice(3).map((a) => {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
  return m ? [m[1], m[2] ?? '1'] : [a, '1'];
}));
const mode = process.argv[2];

// .env du dossier courant (sans écraser l'environnement)
try {
  for (const l of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* pas de .env */ }

const ANTHROPIC = (process.env.PASSERELLE_ANTHROPIC_URL || 'https://api.anthropic.com').replace(/\/$/, '');
const MISTRAL = (args.base || process.env.MISTRAL_BASE_URL || 'https://api.mistral.ai/v1').replace(/\/$/, '');
const estClaude = (m) => /^claude/i.test(m);

// --- Traduction Anthropic « messages » → « chat completions » --------------
export function versChat(body, modele) {
  const notes = [];
  const texte = (c) => (typeof c === 'string' ? c : (c ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
  const messages = [];
  if (body.system) messages.push({ role: 'system', content: texte(body.system) });
  for (const m of body.messages ?? []) {
    if (typeof m.content === 'string') { messages.push({ role: m.role, content: m.content }); continue; }
    const parts = [];
    for (const b of m.content ?? []) {
      if (b.type === 'text') parts.push({ type: 'text', text: b.text });
      else if (b.type === 'image' && b.source?.type === 'base64') {
        parts.push({ type: 'image_url', image_url: `data:${b.source.media_type};base64,${b.source.data}` });
      } else if (b.type === 'image' && b.source?.type === 'url') parts.push({ type: 'image_url', image_url: b.source.url });
      else notes.push(`bloc « ${b.type} » retiré`);
    }
    if (!parts.length) continue;
    const seulTexte = parts.every((p) => p.type === 'text');
    messages.push({ role: m.role, content: seulTexte ? parts.map((p) => p.text).join('\n') : parts });
  }
  if (body.tools?.length) notes.push(`outils retirés (${body.tools.map((t) => t.name ?? t.type).join(', ')})`);
  const out = { model: modele, messages, max_tokens: body.max_tokens ?? 1024 };
  if (body.temperature !== undefined) out.temperature = body.temperature;
  if (body.top_p !== undefined) out.top_p = body.top_p;
  if (body.stop_sequences?.length) out.stop = body.stop_sequences;
  return { chat: out, notes };
}

// Réponse « chat completions » → forme d'un message Anthropic
export function versAnthropic(json, modele) {
  const ch = json.choices?.[0] ?? {};
  const c = ch.message?.content;
  const text = typeof c === 'string' ? c : (c ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('');
  return {
    id: `msg_${json.id ?? Date.now()}`, type: 'message', role: 'assistant', model: json.model ?? modele,
    content: [{ type: 'text', text: text ?? '' }],
    stop_reason: ch.finish_reason === 'length' ? 'max_tokens' : 'end_turn', stop_sequence: null,
    usage: { input_tokens: json.usage?.prompt_tokens ?? 0, output_tokens: json.usage?.completion_tokens ?? 0 },
  };
}

// Un appel, quel que soit le fournisseur → { ok, texte, stop, usage, ms, notes, erreur }
export async function appeler(body, modele) {
  const t0 = performance.now();
  const fin = (r) => ({ ...r, ms: Math.round(performance.now() - t0), modele });
  try {
    if (estClaude(modele)) {
      const res = await fetch(`${ANTHROPIC}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ ...body, model: modele, stream: false }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return fin({ ok: false, erreur: `${res.status} ${json.error?.message ?? ''}`.trim(), notes: [] });
      return fin({ ok: true, message: json, texte: texteDe(json), stop: json.stop_reason, usage: json.usage, notes: [] });
    }
    const { chat, notes } = versChat(body, modele);
    const res = await fetch(`${MISTRAL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.MISTRAL_API_KEY ?? ''}` },
      body: JSON.stringify(chat),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return fin({ ok: false, erreur: `${res.status} ${json.message ?? json.error?.message ?? JSON.stringify(json).slice(0, 200)}`.trim(), notes });
    const message = versAnthropic(json, modele);
    return fin({ ok: true, message, texte: texteDe(message), stop: message.stop_reason, usage: message.usage, notes });
  } catch (err) {
    return fin({ ok: false, erreur: err.message, notes: [] });
  }
}
const texteDe = (msg) => (msg.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');

// --- Cassette ----------------------------------------------------------------
const noter = (fichier, entree) => fichier && fs.appendFileSync(fichier, JSON.stringify(entree) + '\n');
export const lire = (fichier) => fs.readFileSync(fichier, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

// Un flux d'événements Anthropic → { texte, stop, usage } (pour la cassette)
export function lireFlux(sse) {
  let texte = '', stop = null; const usage = { input_tokens: 0, output_tokens: 0 };
  for (const l of sse.split('\n')) {
    if (!l.startsWith('data:')) continue;
    let e; try { e = JSON.parse(l.slice(5)); } catch { continue; }
    if (e.type === 'message_start') Object.assign(usage, e.message?.usage);
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') texte += e.delta.text;
    if (e.type === 'message_delta') { stop = e.delta?.stop_reason ?? stop; if (e.usage?.output_tokens) usage.output_tokens = e.usage.output_tokens; }
  }
  return { texte, stop, usage };
}

// Un message complet rendu sous forme de flux (mode servir, appli qui lit en flux)
function enFlux(res, message) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { ...message, content: [], stop_reason: null, usage: { input_tokens: message.usage.input_tokens, output_tokens: 0 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  const t = texteDe(message);
  for (let i = 0; i < t.length; i += 400) ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t.slice(i, i + 400) } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: message.stop_reason, stop_sequence: null }, usage: { output_tokens: message.usage.output_tokens } });
  ev('message_stop', {});
  res.end();
}

// --- Serveur : enregistrer (relais vers Anthropic) ou servir (autre modèle) --
export function demarrer({ port = 8787, cassette = null, modele = null, silence = false } = {}) {
  let n = 0;
  const srv = http.createServer(async (req, res) => {
    const morceaux = [];
    for await (const c of req) morceaux.push(c);
    const brut = Buffer.concat(morceaux);
    if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) {
      res.writeHead(404, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'not_found_error', message: 'La passerelle ne relaie que POST /v1/messages.' } }));
    }
    let body; try { body = JSON.parse(brut.toString('utf8')); } catch { body = {}; }
    const t0 = performance.now();
    const journal = (rep) => {
      noter(cassette, { t: new Date().toISOString(), req: body, rep });
      if (!silence) console.log(`#${++n} ${rep.modele} · ${rep.ms} ms · ${rep.usage?.input_tokens ?? '?'} → ${rep.usage?.output_tokens ?? '?'} tokens${rep.erreur ? ' · ERREUR ' + rep.erreur : ''}`);
    };
    if (!modele) {
      // Relais tel quel (en-têtes d'authentification compris), flux préservé
      const headers = {};
      for (const [k, v] of Object.entries(req.headers)) if (!['host', 'content-length', 'connection', 'accept-encoding'].includes(k)) headers[k] = v;
      let up;
      try { up = await fetch(`${ANTHROPIC}${req.url}`, { method: 'POST', headers, body: brut }); }
      catch (err) { res.writeHead(502, { 'content-type': 'application/json' }); res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: err.message } })); return; }
      res.writeHead(up.status, { 'content-type': up.headers.get('content-type') ?? 'application/json' });
      const recu = [];
      for await (const c of up.body) { recu.push(c); res.write(c); }
      res.end();
      const txt = Buffer.concat(recu).toString('utf8');
      const ms = Math.round(performance.now() - t0);
      if (!up.ok) return journal({ modele: body.model, ms, erreur: `${up.status} ${txt.slice(0, 200)}` });
      if (body.stream) return journal({ modele: body.model, ms, ...lireFlux(txt) });
      const json = JSON.parse(txt);
      return journal({ modele: json.model ?? body.model, ms, texte: texteDe(json), stop: json.stop_reason, usage: json.usage });
    }
    const r = await appeler(body, modele);
    journal({ modele, ms: r.ms, texte: r.texte, stop: r.stop, usage: r.usage, erreur: r.erreur, notes: r.notes });
    if (!r.ok) { res.writeHead(502, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: r.erreur } })); }
    if (body.stream) return enFlux(res, r.message);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(r.message));
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok(srv)));
}

// --- Rejouer une cassette sur plusieurs modèles ------------------------------
const extraireJson = (t) => {
  const m = /[[{][\s\S]*[\]}]/.exec(t ?? '');
  if (!m) return undefined;
  try { return JSON.parse(m[0]); } catch { return undefined; }
};
// La réponse de référence est-elle du JSON ? Si oui, la candidate doit en être aussi, de même forme
export function jugerJson(ref, cand) {
  const a = extraireJson(ref);
  if (a === undefined) return null; // l'appel n'attend pas de JSON
  const b = extraireJson(cand);
  if (b === undefined) return 'JSON illisible';
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length ? 'ok' : `tableau de ${Array.isArray(b) ? b.length : '?'} au lieu de ${a.length}`;
  if (Array.isArray(b)) return 'tableau au lieu d’un objet';
  const ka = Object.keys(a).sort().join(','), kb = Object.keys(b).sort().join(',');
  return ka === kb ? 'ok' : `clés différentes (${kb || 'aucune'})`;
}
const dernierTexte = (req) => {
  const m = [...(req.messages ?? [])].reverse().find((x) => x.role === 'user');
  const c = m?.content;
  const img = Array.isArray(c) && c.some((b) => b.type === 'image') ? '🖼 ' : '';
  return img + (typeof c === 'string' ? c : (c ?? []).filter((b) => b.type === 'text').map((b) => b.text).join(' '));
};
const mediane = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const court = (t, n) => { const s = String(t ?? '').trim(); return s.length > n ? s.slice(0, n) + ' […]' : s; };

export async function rejouer({ cassette, modeles, rapport, max = 0, prix = {} }) {
  let appels = lire(cassette).filter((e) => e.req?.messages && !e.rep?.erreur);
  if (max) appels = appels.slice(0, max);
  const bilans = modeles.map((m) => ({ m, n: 0, err: 0, jsonOk: 0, jsonN: 0, ms: [], inT: 0, outT: 0, notes: new Set() }));
  const corps = [];
  for (const [i, e] of appels.entries()) {
    const sysTxt = typeof e.req.system === 'string' ? e.req.system : (e.req.system ?? []).map((b) => b.text).join('\n');
    corps.push(`\n## Appel ${i + 1} — ${court(dernierTexte(e.req), 110).replace(/\n/g, ' ')}\n`);
    corps.push(`Consigne : ${sysTxt.length} caractères · max_tokens ${e.req.max_tokens}${e.req.tools?.length ? ' · **avec outils**' : ''}\n`);
    corps.push(`**Référence — ${e.rep.modele}** (${e.rep.ms} ms, ${e.rep.usage?.output_tokens ?? '?'} tokens)\n\n> ${court(e.rep.texte, 1500).replace(/\n/g, '\n> ')}\n`);
    for (const b of bilans) {
      const r = await appeler(e.req, b.m);
      b.n++;
      process.stdout.write(`appel ${i + 1}/${appels.length} · ${b.m} · ${r.ok ? r.ms + ' ms' : 'ERREUR ' + r.erreur}\n`);
      if (!r.ok) { b.err++; corps.push(`**${b.m}** — ERREUR : ${r.erreur}\n`); continue; }
      b.ms.push(r.ms); b.inT += r.usage?.input_tokens ?? 0; b.outT += r.usage?.output_tokens ?? 0;
      r.notes.forEach((x) => b.notes.add(x));
      const j = jugerJson(e.rep.texte, r.texte);
      if (j !== null) { b.jsonN++; if (j === 'ok') b.jsonOk++; }
      const drapeaux = [j && j !== 'ok' ? `⚠️ ${j}` : j === 'ok' ? 'JSON ok' : null, r.stop === 'max_tokens' ? '⚠️ coupé (max_tokens)' : null, ...r.notes.map((x) => `⚠️ ${x}`)].filter(Boolean).join(' · ');
      corps.push(`**${b.m}** (${r.ms} ms, ${r.usage?.output_tokens ?? '?'} tokens${drapeaux ? ' · ' + drapeaux : ''})\n\n> ${court(r.texte, 1500).replace(/\n/g, '\n> ')}\n`);
    }
  }
  const cout = (b) => { const p = prix[b.m]; return p ? `${((b.inT * p[0] + b.outT * p[1]) / 1e6).toFixed(4)} $` : '—'; };
  const tete = [
    `# Banc de modèles — ${cassette}`, '',
    `${appels.length} appels rejoués le ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC. La référence est la réponse enregistrée dans la cassette.`, '',
    '| Modèle | Appels | Erreurs | JSON conforme | Latence médiane | Tokens entrée → sortie | Coût |', '|---|---|---|---|---|---|---|',
    ...bilans.map((b) => `| ${b.m} | ${b.n} | ${b.err} | ${b.jsonN ? `${b.jsonOk}/${b.jsonN}` : '—'} | ${mediane(b.ms)} ms | ${b.inT} → ${b.outT} | ${cout(b)} |`), '',
    ...bilans.filter((b) => b.notes.size).map((b) => `- **${b.m}** : ${[...b.notes].join(' ; ')} — comparaison faussée sur ces appels.`), '',
    '« JSON conforme » ne vérifie que la FORME (même nombre d’éléments, mêmes clés). Le fond se juge à la lecture, ci-dessous.',
  ];
  const md = [...tete, ...corps].join('\n');
  if (rapport) fs.writeFileSync(rapport, md);
  return { md, bilans };
}

// --- Ligne de commande --------------------------------------------------------
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(args.port ?? 8787);
  if (mode === 'enregistrer' || mode === 'servir') {
    if (mode === 'servir' && !args.modele) { console.error('servir : il faut --modele=…'); process.exit(1); }
    const cassette = args.cassette ?? (mode === 'enregistrer' ? 'cassette.jsonl' : null);
    await demarrer({ port, cassette, modele: mode === 'servir' ? args.modele : null });
    console.log(mode === 'servir' ? `Passerelle → ${args.modele}` : `Relais vers Anthropic, cassette : ${cassette}`);
    console.log(`Lance l'appli avec ANTHROPIC_BASE_URL=http://127.0.0.1:${port}  (Ctrl+C pour arrêter)`);
  } else if (mode === 'rejouer') {
    if (!args.cassette || !args.modeles) { console.error('rejouer : il faut --cassette=… et --modeles=a,b'); process.exit(1); }
    // --prix=modele:entree/sortie en dollars par million de tokens, séparés par des virgules
    const prix = Object.fromEntries((args.prix ?? '').split(',').filter(Boolean).map((p) => { const [m, v] = p.split(':'); return [m, v.split('/').map(Number)]; }));
    const rapport = args.rapport ?? args.cassette.replace(/\.jsonl$/, '') + '-rapport.md';
    const { bilans } = await rejouer({ cassette: args.cassette, modeles: args.modeles.split(','), rapport, max: Number(args.max ?? 0), prix });
    console.log(`\nRapport : ${rapport}`);
    for (const b of bilans) console.log(`  ${b.m} : ${b.err} erreur(s), JSON ${b.jsonN ? `${b.jsonOk}/${b.jsonN}` : '—'}, médiane ${mediane(b.ms)} ms`);
  } else if (mode === 'lister') {
    const res = await fetch(`${MISTRAL}/models`, { headers: { authorization: `Bearer ${process.env.MISTRAL_API_KEY ?? ''}` } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { console.error(`Erreur ${res.status} :`, json.message ?? json); process.exit(1); }
    for (const m of (json.data ?? []).sort((a, b) => a.id.localeCompare(b.id))) {
      const c = m.capabilities ?? {};
      console.log(`${m.id.padEnd(34)} ${c.vision ? 'image ' : '      '}${c.function_calling ? 'outils ' : '       '}${m.max_context_length ? m.max_context_length + ' tokens' : ''}`);
    }
  } else {
    console.log('Usage : node tools/passerelle-modeles.mjs enregistrer|rejouer|servir|lister  (voir l’en-tête du fichier)');
  }
}
