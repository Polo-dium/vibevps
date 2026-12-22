// Les faux joueurs du test de charge (lancé par lancer.mjs dans son propre
// processus). Chaque joueur envoie CE QU'ENVOIE le vrai client (net.js : état
// toutes les 80 ms, mêmes champs), marche, roule, tire, touche, discute.
// Ils lisent des sockets nues et ne décodent rien : seuls quelques TÉMOINS (un
// émetteur et un récepteur côte à côte) décodent, pour la latence.
import net from 'node:net';
import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';

const PORT = Number(process.argv[2]);
const joueurs = [];
const cpt = { octets: 0, envois: 0, erreurs: 0, coupes: 0 };
let latences = [], pings = [], scenario = 'ville', graine = 1;
const rnd = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };

function trame(op, texte) {
  const d = Buffer.from(texte), n = d.length, m = crypto.randomBytes(4);
  const h = n < 126 ? 2 : 4, b = Buffer.allocUnsafe(h + 4 + n);
  b[0] = 0x80 | op;
  if (h === 2) b[1] = 0x80 | n; else { b[1] = 0x80 | 126; b.writeUInt16BE(n, 2); }
  m.copy(b, h);
  for (let i = 0; i < n; i++) b[h + 4 + i] = d[i] ^ m[i & 3];
  return b;
}
const dire = (j, o) => { if (!j.s.destroyed) { j.s.write(trame(1, JSON.stringify(o))); cpt.envois++; } };

// Décodeur des témoins (le serveur n'envoie que des trames entières, non masquées)
function lire(j, chunk) {
  j.reste = j.reste?.length ? Buffer.concat([j.reste, chunk]) : chunk;
  for (;;) {
    const b = j.reste;
    if (b.length < 2) return;
    let n = b[1] & 127, h = 2;
    if (n === 126) { if (b.length < 4) return; n = b.readUInt16BE(2); h = 4; }
    else if (n === 127) { if (b.length < 10) return; n = Number(b.readBigUInt64BE(2)); h = 10; }
    if (b.length < h + n) return;
    const op = b[0] & 15, corps = b.subarray(h, h + n);
    j.reste = b.subarray(h + n);
    if (op === 10) { pings.push(performance.now() - j.pingT); continue; }
    if (op !== 1) continue;
    const m = JSON.parse(corps.toString());
    if (m.t === 'hello') { j.id = m.id; j.pret?.(); }
    if (m.t === 'states' && j.pair?.id) for (const r of m.s) {
      if (r[0] !== j.pair.id) continue;
      const t = j.pair.marques.get(r[4]);
      if (t) { latences.push(performance.now() - t); j.pair.marques.delete(r[4]); }
    }
  }
}

// OÙ SONT LES GENS. `ville` : un tiers autour de Bellecour, un joueur sur dix
// dans l'arène (16 au plus), les autres dans toute la ville. `foule` : tout le
// monde au même concert (le pire cas : chacun voit chacun).
function placer(j, i) {
  const a = rnd() * 6.283;
  let r, cx = 0, cz = 0;
  if (scenario === 'foule') r = 70 * Math.sqrt(rnd());
  else if (i % 10 === 9 && i < 160) { r = 25 * Math.sqrt(rnd()); cx = 20000; }
  else if (i % 3 === 0) r = 120 * Math.sqrt(rnd());
  else r = 2600 * Math.sqrt(rnd());
  j.x = cx + Math.cos(a) * r; j.z = cz + Math.sin(a) * r; j.cx = j.x; j.cz = j.z;
  j.cap = rnd() * 6.283;
  const g = rnd();
  j.genre = g < 0.35 ? 'arret' : g < 0.85 || cx ? 'pied' : 'voiture';
  j.tireur = cx > 0 || rnd() < 0.2;
}

function ouvrir(token, i, { temoin = null, lent = false } = {}) {
  return new Promise((ok) => {
    const j = { i, s: net.connect(PORT, '127.0.0.1'), n: 0, marques: new Map(), temoin };
    placer(j, i);
    let entete = true;
    const fin = setTimeout(() => { cpt.erreurs++; ok(null); }, 15000);
    const pret = () => { clearTimeout(fin); joueurs.push(j); ok(j); };
    j.pret = pret;
    j.s.setNoDelay(true);
    j.s.on('connect', () => j.s.write(`GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
    j.s.on('data', (d) => {
      cpt.octets += d.length;
      if (entete) {
        const k = d.indexOf('\r\n\r\n');
        if (k < 0) return;
        entete = false; d = d.subarray(k + 4);
        dire(j, { t: 'join', token });
        if (!temoin) { pret(); if (lent) setTimeout(() => j.s.pause(), 300); }
      }
      if (temoin && d.length) lire(j, d);
    });
    j.s.on('error', () => { cpt.erreurs++; });
    j.s.on('close', () => { if (!j.voulu) cpt.coupes++; });
  });
}

function bouger(j, dt) {
  if (j.genre === 'arret') return;
  const v = j.genre === 'voiture' ? 14 : 4.5;
  if (rnd() < 0.03) j.cap += (rnd() - 0.5) * 2;
  if (Math.hypot(j.x - j.cx, j.z - j.cz) > (j.genre === 'voiture' ? 250 : 30)) j.cap = Math.atan2(j.cx - j.x, j.cz - j.z);
  j.x += Math.sin(j.cap) * v * dt; j.z += Math.cos(j.cap) * v * dt;
}
const c2 = (v) => Math.round(v * 100) / 100, c3 = (v) => Math.round(v * 1000) / 1000;

function etat(j) {
  j.n++;
  bouger(j, 0.08);
  const o = { t: 's', p: [c2(j.x), 1.7, c2(j.z)], ry: c3(j.cap), m: j.genre === 'arret' ? 0 : 1 };
  if (j.genre === 'voiture') { o.veh = 1; o.vry = c3(j.cap); o.vt = j.i % 6; o.vc = 0x445566; }
  if (j.temoin === 'emet') { // le cap sert de marque : on le reconnaît chez le voisin
    const k = c3((j.n % 60000) / 1000);
    j.marques.set(k, performance.now()); o.ry = k;
    if (j.marques.size > 200) j.marques.delete(j.marques.keys().next().value);
  }
  dire(j, o);
  if (j.tireur && j.n % 50 < 12 && j.n % 2 === 0) dire(j, { t: 'shot', a: o.p.map((v, k) => (k === 0 && j.x > 15000 ? 0 : v)), b: [0, 2, 0] });
  if (j.n % 375 === j.i % 375) dire(j, { t: 'chat', text: 'Salut les gones, on va où ?' });
}

// Envois étalés sur les 80 ms, comme de vrais clients qui ne sont pas synchrones
let tranche = 0;
setInterval(() => {
  tranche = (tranche + 1) % 8;
  for (let k = tranche; k < joueurs.length; k += 8) if (!joueurs[k].s.isPaused()) etat(joueurs[k]);
}, 10);
setInterval(() => { for (const j of joueurs) if (j.temoin === 'recoit') { j.pingT = performance.now(); j.s.write(trame(9, '')); } }, 500);

let elu = performance.eventLoopUtilization(), t0 = performance.now(), c0 = { ...cpt };
const q = (l, p) => { const s = l.sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
process.on('message', async (m) => {
  if (m.cmd === 'entrer') {
    scenario = m.scenario; graine = 7 + joueurs.length;
    for (let i = 0; i < m.tokens.length; i++) {
      const rang = joueurs.length;
      // les 5 premiers couples sont les témoins
      const temoin = rang < 10 && !m.lent ? (rang % 2 ? 'recoit' : 'emet') : null;
      const j = await ouvrir(m.tokens[i], rang, { temoin, lent: m.lent });
      if (!j) continue;
      if (temoin === 'emet') { j.genre = 'pied'; j.tireur = false; }
      if (temoin === 'recoit') { const e = joueurs[rang - 1]; Object.assign(j, { x: e.x + 2, z: e.z, cx: e.cx, cz: e.cz, genre: 'arret', tireur: false, pair: e }); }
    }
    process.send({ entres: joueurs.length });
  } else if (m.cmd === 'zero') {
    latences = []; pings = []; c0 = { ...cpt }; t0 = performance.now(); elu = performance.eventLoopUtilization();
  } else if (m.cmd === 'releve') {
    const s = (performance.now() - t0) / 1000;
    process.send({
      recuMbit: (cpt.octets - c0.octets) * 8 / 1e6 / s, envoisS: (cpt.envois - c0.envois) / s,
      erreurs: cpt.erreurs - c0.erreurs, coupes: cpt.coupes - c0.coupes,
      nLat: latences.length, latP50: q(latences, 0.5), latP95: q(latences, 0.95), latP99: q(latences, 0.99),
      ping95: q(pings, 0.95), occupe: performance.eventLoopUtilization(elu).utilization * 100,
    });
  }
});
