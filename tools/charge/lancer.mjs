#!/usr/bin/env node
// TEST DE CHARGE DU SERVEUR — combien de joueurs avant que ça rame ?
//
//   node tools/charge/lancer.mjs [--scenario=ville|foule] [--paliers=1,10,25,50,100,200,500,1000]
//        [--duree=20] [--src=<autre copie du dépôt>] [--lents=N] [--arrivees=N] [--json=fichier]
//
// ISOLÉ : le serveur (server/src + shared) est COPIÉ dans un dossier temporaire,
// avec sa propre base vide, son port, sans clé d'IA ni téléchargement — la vraie
// base et la production ne sont jamais touchées. Tout est effacé à la fin.
// Serveur et faux joueurs ont chacun leur cœur (taskset) quand il y en a deux.
// S'arrête tout seul quand un seuil de SEUILS est franchi : les paliers
// suivants n'auraient plus de sens. `faux joueurs saturés` = c'est l'outil qui
// ne suit plus, pas le serveur : le palier ne prouve rien.
//   --lents=N     N joueurs dont la connexion ne lit plus rien (téléphone dans un tunnel)
//   --arrivees=N  N personnes qui chargent la carte en même temps au dernier palier
import { fork, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = path.dirname(fileURLToPath(import.meta.url)), depot = path.join(ici, '..', '..');
const opt = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const SEUILS = { latP95: 200, tickP95: 40, cadence: 13, rss: 2500, joueursSatures: 90 };
const paliers = (opt.paliers ?? '1,10,25,50,100,200,500,1000').split(',').map(Number);
const duree = Number(opt.duree ?? 20), scenario = opt.scenario ?? 'ville', src = path.resolve(opt.src ?? depot);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 20000 + Math.floor(process.pid % 20000);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'charge-lyon-'));
fs.cpSync(path.join(src, 'server', 'src'), path.join(tmp, 'server', 'src'), { recursive: true });
fs.cpSync(path.join(src, 'shared'), path.join(tmp, 'shared'), { recursive: true });
fs.copyFileSync(path.join(src, 'server', 'package.json'), path.join(tmp, 'server', 'package.json'));
fs.symlinkSync(path.join(depot, 'node_modules'), path.join(tmp, 'node_modules'));
fs.mkdirSync(path.join(tmp, 'client', 'public'), { recursive: true });
const osm = path.join(depot, 'client', 'public', 'lyon-osm.json');
if (fs.existsSync(osm)) fs.copyFileSync(osm, path.join(tmp, 'client', 'public', 'lyon-osm.json'));

const env = { ...process.env, PORT: String(port), ANTHROPIC_API_KEY: '', OSM_AUTO_UPDATE: '0', TOITS_AUTO_UPDATE: '0', VILLES_AUTO_UPDATE: '0', PIPER_AUTO_INSTALL: '0', WHISPER_AUTO_INSTALL: '0' };
const serveur = fork(path.join(tmp, 'server', 'src', 'index.js'), [], { env, execArgv: ['--import', path.join(ici, 'mouchard.mjs')], silent: true });
let journal = '';
serveur.stdout.on('data', (d) => { journal += d; });
serveur.stderr.on('data', (d) => { journal += d; });
const foule = fork(path.join(ici, 'joueurs.mjs'), [String(port)]);
if (os.cpus().length > 1) {
  spawnSync('taskset', ['-acp', '0', String(serveur.pid)]);
  spawnSync('taskset', ['-acp', '1', String(foule.pid)]);
}
const fin = (code) => { serveur.kill('SIGKILL'); foule.kill('SIGKILL'); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); };
process.on('SIGINT', () => fin(1));
serveur.on('exit', (c) => { console.error(`Le serveur est tombé (code ${c}).\n${journal.slice(-1500)}`); fin(2); });
const attendre = (p, cle, ms = 60000) => new Promise((ok, ko) => {
  const t = setTimeout(() => ko(new Error('pas de réponse : ' + cle)), ms);
  const f = (m) => { if (cle in m) { clearTimeout(t); p.off('message', f); ok(m); } };
  p.on('message', f);
});

let n = 0;
async function inscrire(nb) {
  const jetons = [];
  while (jetons.length < nb) {
    jetons.push(...(await Promise.all(Array.from({ length: Math.min(20, nb - jetons.length) }, async () => {
      const r = await fetch(`http://127.0.0.1:${port}/api/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `Gone${n++}` }) });
      const j = await r.json();
      if (!j.token) throw new Error(`inscription refusée : ${JSON.stringify(j)}`);
      return j.token;
    }))));
  }
  return jetons;
}
async function entrer(nb, lent = false) {
  if (nb <= 0) return;
  const p = attendre(foule, 'entres', 300000);
  foule.send({ cmd: 'entrer', tokens: await inscrire(nb), scenario, lent });
  await p;
}
async function mesurer(s) {
  serveur.send('zero'); foule.send({ cmd: 'zero' });
  await dormir(s * 1000);
  const a = attendre(serveur, 'cpu'), b = attendre(foule, 'recuMbit');
  serveur.send('releve'); foule.send({ cmd: 'releve' });
  return { ...(await b), occupeJoueurs: (await b).occupe, s: await a };
}
// Une page qui se charge : la carte (5 Mo, compressée à la volée)
const charger = () => new Promise((ok) => {
  const t = Date.now();
  http.get({ host: '127.0.0.1', port, path: '/lyon-osm.json', headers: { 'accept-encoding': 'gzip' }, agent: false }, (r) => { let o = 0; r.on('data', (d) => { o += d.length; }); r.on('end', () => ok({ ms: Date.now() - t, o })); }).on('error', () => ok({ ms: null, o: 0 }));
});

const f = (v, d = 0) => (v == null ? '—' : v.toFixed(d).replace('.', ','));
const resultats = [];
try {
  for (let i = 0; !journal.includes('en écoute') && i < 150; i++) await dormir(200);
  console.log(`Scénario « ${scenario} », ${duree} s par palier, ${os.cpus()[0].model} × ${os.cpus().length}\n`);
  console.log('| Joueurs | Latence p50 / p95 / p99 (ms) | Tick p50 / p95 / max (ms) | Cadence (Hz) | Processeur (% d’un cœur) | Mémoire (Mo) | Sortie totale (Mbit/s) | Par joueur (kbit/s) | Erreurs |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  let deja = 0, stop = null;
  const ligne = (nom, r) => {
    console.log(`| ${nom} | ${f(r.latP50)} / ${f(r.latP95)} / ${f(r.latP99)} | ${f(r.s.tick.p50, 1)} / ${f(r.s.tick.p95, 1)} / ${f(r.s.tick.max, 1)} | ${f(r.s.cadence, 1)} | ${f(r.s.cpu)} | ${f(r.s.rss)} | ${f(r.recuMbit, 1)} | ${f(r.recuMbit * 1000 / Math.max(1, deja))} | ${r.erreurs + r.coupes} |`);
    resultats.push({ nom, scenario, joueurs: deja, ...r });
  };
  for (const p of paliers) {
    await entrer(p - deja); deja = p;
    await dormir(3000);
    const r = await mesurer(duree);
    ligne(p, r);
    if (r.occupeJoueurs > SEUILS.joueursSatures) stop = `faux joueurs saturés (${f(r.occupeJoueurs)} %) : palier non probant`;
    else if (r.latP95 > SEUILS.latP95) stop = `latence p95 ${f(r.latP95)} ms > ${SEUILS.latP95}`;
    else if (r.s.tick.p95 > SEUILS.tickP95) stop = `tick p95 ${f(r.s.tick.p95)} ms > ${SEUILS.tickP95}`;
    else if (r.s.cadence < SEUILS.cadence) stop = `cadence ${f(r.s.cadence, 1)} Hz < ${SEUILS.cadence}`;
    else if (r.s.rss > SEUILS.rss) stop = `mémoire ${f(r.s.rss)} Mo > ${SEUILS.rss}`;
    if (stop) { console.log(`\nARRÊT à ${p} joueurs : ${stop}`); break; }
  }
  if (opt.arrivees) {
    const p = mesurer(duree), v = [];
    const lot = Array.from({ length: Number(opt.arrivees) }, async (_, i) => { await dormir(i * 50); v.push(await charger()); });
    const r = await p; await Promise.all(lot);
    ligne(`${deja} + ${opt.arrivees} arrivées`, r);
    const ms = v.map((x) => x.ms ?? 1e9).sort((a, b) => a - b);
    console.log(`\nCarte : ${f(v[0].o / 1048576, 2)} Mo reçus par personne, prête en ${f(ms[ms.length >> 1])} ms (médiane), ${f(ms.at(-1))} ms (pire)`);
  }
  if (opt.lents) {
    const avant = resultats.at(-1).s.rss;
    await entrer(Number(opt.lents), true); deja += Number(opt.lents);
    const r = await mesurer(duree * 2);
    ligne(`+ ${opt.lents} connexions figées`, r);
    console.log(`\nMémoire : ${f(avant)} → ${f(r.s.rss)} Mo en ${duree * 2} s`);
  }
  if (opt.json) fs.writeFileSync(opt.json, JSON.stringify(resultats, null, 1));
  serveur.removeAllListeners('exit');
  if (/erreur|error/i.test(journal)) console.log(`\nJournal du serveur :\n${journal.slice(-800)}`);
  fin(0);
} catch (e) { console.error(e, journal.slice(-800)); fin(3); }
