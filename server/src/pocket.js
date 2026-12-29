// POCKET TTS (Kyutai, github.com/kyutai-labs/pocket-tts : programme MIT, modèle
// et voix CC BY 4.0) : le moteur des réponses libres des PNJ. Un seul programme
// sans dépendance, gardé en mémoire tant qu'on cause (~450 Mo), rendu après
// 15 minutes de silence. Mesuré sur 2 cœurs (tools/voix/comparer.py) : premier
// son en 0,15 s, 3,6 fois plus vite que la parole.
// Installé en tâche de fond par tools/install-pocket.mjs dans server/data/pocket
// (POCKET_AUTO_INSTALL=0 pour s'en passer ; Piper prend alors le relais).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { creerTimbres } from './timbres.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = process.env.POCKET_DIR || path.join(ROOT, 'server', 'data', 'pocket');
const BIN = path.join(DIR, 'pocket-tts');
const PORT = Number(process.env.POCKET_PORT || 8127);
const BASE = `http://127.0.0.1:${PORT}`;
const REPOS_MS = 15 * 60_000;
const MEMOIRE_MIN = 900e6; // en dessous, le jeu passe avant : Piper

// Le timbre de chacun est celui de timbres.js. Ces voix du catalogue de Kyutai
// [nom, vitesse : au-dessus de 1, plus vif ET plus aigu] ne servent que tant qu'il
// n'est pas téléchargé, ou si le moteur le refuse. Seules sans accent : charles,
// javert, estelle, fantine, cosette et jane.
export const VOIX_POCKET = {
  patron: ['javert', 1], patronne: ['fantine', 0.96], marchand: ['charles', 1.14], marchande: ['cosette', 1.05], bouquiniste: ['charles', 0.96],
  guide: ['estelle', 1], guignol: ['javert', 1.2], conducteur: ['charles', 1.04], supporter: ['javert', 1.12],
  mornant: ['javert', 0.96], brindas: ['javert', 0.92], zita: ['cosette', 1.08],
  claude: ['estelle', 0.96], // (en attendant son timbre à lui : timbres.js)
};
export const NOMS_VOIX = [...new Set(Object.values(VOIX_POCKET).map((v) => v[0]))];

const timbres = creerTimbres(path.join(DIR, 'timbres'));
const refuses = new Set(); // timbres que le moteur n'a pas su lire
// Ce qui dira la réplique : fait partie de l'empreinte d'un son gardé (tts.js)
export const signature = (voix) => (timbres.pret(voix) && !refuses.has(voix) ? 'timbre' : String(VOIX_POCKET[voix]));

let proc = null, pret = false, repos = null, echecs = 0, dernier = 0;

const VOIX_PRETES = path.join(DIR, 'voix.txt'); // voix déjà téléchargées et essayées
export const pocketInstalle = () => fs.existsSync(path.join(DIR, 'pret')) && fs.existsSync(BIN);
export const pocketPret = () => pret;
// Il se réveille : on l'attend un peu plutôt que de laisser une AUTRE voix dire la première phrase (Polo, 29/12/2026 : « les voix
// doivent être les mêmes »). false s'il ne vient pas (pas installé, mémoire courte, en panne).
export async function pocketAttendre(ms = 9000) {
  const fin = Date.now() + ms;
  while (!pret && proc && Date.now() < fin) await new Promise((r) => setTimeout(r, 60));
  return pret;
}

function memoireLibre() {
  try { return Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) * 1024; } catch { return os.freemem(); }
}

// Lance le moteur s'il dort, et charge la voix du personnage ; sans attendre.
export function pocketReveiller(voix) {
  if (pret) { veiller(); return; }
  if (proc || !pocketInstalle() || echecs >= 3 || Date.now() - dernier < 20_000) return;
  if (memoireLibre() < MEMOIRE_MIN) return;
  dernier = Date.now();
  // priorité basse : le jeu passe toujours avant la voix
  const p = proc = spawn('nice', ['-n', '10', BIN, 'serve', '--host', '127.0.0.1', '--port', String(PORT), '--language', 'french', '--quantize',
    '--default-voice', VOIX_POCKET[voix]?.[0] ?? 'jean'], {
    cwd: DIR, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, HF_HOME: path.join(DIR, 'hf'), RAYON_NUM_THREADS: String(Math.min(4, os.cpus().length)) },
  });
  let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-400); });
  p.on('error', (e) => { err = e.message; });
  p.on('close', (code) => {
    if (proc !== p) return;
    proc = null;
    if (!pret || code) { if (code) echecs++; if (code) console.error(`Pocket TTS arrêté (code ${code}) ${err.trim()}`); }
    pret = false;
  });
  (async () => {
    for (let i = 0; i < 120 && proc === p; i++) {
      try { if ((await fetch(`${BASE}/health`)).ok) { pret = true; echecs = 0; veiller(); return; } } catch { /* pas encore */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (proc === p && !pret) p.kill('SIGKILL');
  })();
}
function veiller() {
  clearTimeout(repos);
  repos = setTimeout(pocketArreter, REPOS_MS);
  repos.unref();
}
export function pocketArreter() {
  clearTimeout(repos);
  pret = false;
  proc?.kill('SIGTERM');
  proc = null;
}
process.on('exit', () => proc?.kill('SIGKILL'));

// → WAV complet (Buffer). L'en-tête d'un flux ne connaît pas sa longueur : on la pose.
// `surSon(octets, cadence)` reçoit le son (16 bits, mono) au fil de sa fabrication.
export async function pocketDire(texte, voix, surSon) {
  veiller();
  const demander = (nom) => {
    const corps = new FormData();
    corps.set('text', texte);
    corps.set('voice_url', nom);
    return fetch(`${BASE}/tts`, { method: 'POST', body: corps, signal: AbortSignal.timeout(20_000) });
  };
  let vitesse = 1, res = null;
  const timbre = refuses.has(voix) ? null : await timbres.adresse(voix);
  if (timbre) {
    res = await demander(timbre);
    if (!res.ok) { console.error(`Pocket TTS : timbre ${voix} refusé (${res.status}), voix du catalogue.`); refuses.add(voix); res = null; }
  }
  if (!res) {
    const [nom, v] = VOIX_POCKET[voix] ?? VOIX_POCKET.patron;
    vitesse = v;
    res = await demander(nom);
    if (!res.ok) throw new Error(`réponse ${res.status}`);
  }
  const bouts = [];
  let tete = Buffer.alloc(0), reste = null; // reste : octet orphelin d'un échantillon coupé en deux
  for await (const b of res.body) {
    const bout = Buffer.from(b);
    bouts.push(bout);
    if (!surSon) continue;
    let son = bout;
    if (reste === null) {
      tete = Buffer.concat([tete, bout]);
      const d = tete.indexOf('data', 12, 'latin1');
      if (d < 0 || tete.length < d + 8) continue;
      son = tete.subarray(d + 8);
      reste = Buffer.alloc(0);
    }
    son = Buffer.concat([reste, son]);
    const n = son.length & ~1;
    reste = son.subarray(n);
    if (n) surSon(son.subarray(0, n), Math.round(tete.readUInt32LE(24) * vitesse));
  }
  const wav = Buffer.concat(bouts);
  if (wav.length < 2000 || wav.toString('latin1', 0, 4) !== 'RIFF') throw new Error('son vide');
  return poserEntete(wav, vitesse);
}
export function poserEntete(wav, vitesse = 1) {
  const d = wav.indexOf('data', 12, 'latin1');
  if (d < 0) return wav;
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.writeUInt32LE(wav.length - d - 8, d + 4);
  if (vitesse !== 1) { // lue plus vite : il suffit de l'écrire dans l'en-tête
    wav.writeUInt32LE(Math.round(wav.readUInt32LE(24) * vitesse), 24);
    wav.writeUInt32LE(wav.readUInt32LE(24) * wav.readUInt16LE(32), 28);
  }
  return wav;
}

export function startPocketAutoInstall() {
  if (process.env.POCKET_AUTO_INSTALL === '0') return;
  timbres.installer().then((n) => { if (n) console.log(`Timbres des PNJ : ${n} téléchargés.`); }, (e) => console.error('Timbres des PNJ :', e.message));
  let pretes = [];
  try { pretes = fs.readFileSync(VOIX_PRETES, 'utf8').split('\n'); } catch { /* première fois */ }
  if (pocketInstalle() && NOMS_VOIX.every((v) => pretes.includes(v))) return;
  console.log('Pocket TTS : installation des voix en arrière-plan…');
  const p = spawn(process.execPath, [path.join(ROOT, 'tools', 'install-pocket.mjs'), DIR, ...NOMS_VOIX], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', (d) => process.stdout.write('[pocket] ' + d));
  p.stderr.on('data', (d) => process.stderr.write('[pocket] ' + d));
  p.on('close', (code) => console.log(code === 0 ? 'Pocket TTS : prêt.' : `Pocket TTS : installation échouée (code ${code}), Piper garde la parole.`));
}
