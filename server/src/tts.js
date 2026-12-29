// VOIX DES RÉPONSES LIBRES DES PNJ. Deux moteurs, sur le processeur du serveur :
// 1. Pocket TTS (Kyutai, voix naturelles, pocket.js) : gardé en mémoire tant
//    qu'on cause, il commence à parler en une fraction de seconde ;
// 2. Piper (rhasspy/piper), si le premier manque, se réveille ou échoue.
// Une réplique est découpée en PHRASES (shared/phrases.js), une par fichier : le
// joueur entend la première pendant que les autres se fabriquent.
//
// Piper :
// Binaire et voix françaises dans server/data/piper/ (gitignoré), installés
// en tâche de fond au premier démarrage par tools/install-piper.mjs
// (PIPER_AUTO_INSTALL=0 pour s'en passer). Sans Piper, le client retombe
// sur speechSynthesis du navigateur.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { phrases } from '../../shared/phrases.js';
import { prononcer } from '../../shared/prononciation.js';
import { signature, pocketAttendre, pocketPret, pocketDire, pocketInstalle, pocketReveiller, startPocketAutoInstall } from './pocket.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..', '..');
const PIPER_DIR = process.env.PIPER_DIR || path.join(here, '..', 'data', 'piper');
const PIPER_BIN = process.env.PIPER_BIN || path.join(PIPER_DIR, 'piper', 'piper');
const VOICES_DIR = path.join(PIPER_DIR, 'voices');
const CACHE_DIR = path.join(here, '..', 'data', 'tts-cache');
const CACHE_MAX = 600; // fichiers WAV gardés (≈ 100 Mo au pire)

// Voix par PNJ : modèle Piper, locuteur (modèles multi-voix), débit
export const VOICES = {
  patron: { model: 'fr_FR-tom-medium', lengthScale: 1.05 },
  patronne: { model: 'fr_FR-siwis-medium', lengthScale: 1.0 },
  marchand: { model: 'fr_FR-upmc-medium', speaker: 1, lengthScale: 0.92 },
  marchande: { model: 'fr_FR-siwis-medium', lengthScale: 0.9 },
  bouquiniste: { model: 'fr_FR-gilles-low', lengthScale: 1.08 },
  // nouveaux venus : mêmes modèles (rien à télécharger), autres réglages
  guide: { model: 'fr_FR-siwis-medium', lengthScale: 0.94 },
  guignol: { model: 'fr_FR-tom-medium', lengthScale: 0.88 },
  conducteur: { model: 'fr_FR-gilles-low', lengthScale: 1.0 },
  supporter: { model: 'fr_FR-upmc-medium', speaker: 1, lengthScale: 0.85 },
  mornant: { model: 'fr_FR-tom-medium', lengthScale: 1.08 },
  brindas: { model: 'fr_FR-gilles-low', lengthScale: 1.1 },
  zita: { model: 'fr_FR-siwis-medium', lengthScale: 0.88 },
  claude: { model: 'fr_FR-siwis-medium', lengthScale: 1.02 },
};
export const VOICE_MODELS = [...new Set(Object.values(VOICES).map((v) => v.model))];

const modelPath = (m) => path.join(VOICES_DIR, `${m}.onnx`);

export function ttsAvailable(voice) {
  if (pocketInstalle()) return true;
  if (!fs.existsSync(PIPER_BIN)) return false;
  const v = VOICES[voice];
  return voice ? Boolean(v && fs.existsSync(modelPath(v.model))) : VOICE_MODELS.some((m) => fs.existsSync(modelPath(m)));
}

// Seules les répliques produites par le serveur sont synthétisables : le
// dialogue enregistre (id → texte, voix), le client demande /api/tts/:id.
const pending = new Map(); // id → { text, voice, t }
export function registerLine(text, voice) {
  if (!ttsAvailable(voice)) return null;
  const now = Date.now();
  if (pending.size > 800) for (const [k, p] of pending) if (now - p.t > 30 * 60_000) pending.delete(k);
  return phrases(prononcer(text)).map((bout) => {
    const id = crypto.createHash('sha1').update(`3\n${signature(voice)}\n${voice}\n${bout}`).digest('hex').slice(0, 20);
    pending.set(id, { text: bout, voice, t: now });
    return id;
  });
}
// Fabrique toute la réplique sans attendre que le client la demande
export const prepareLine = (ids) => ids?.forEach((id) => ttsFile(id).catch(() => {}));

// Une phrase à la fois : le VPS sert aussi le jeu, pas de pic CPU
let queue = Promise.resolve();
const inflight = new Map(); // id → promesse du fichier
const flux = new Map(); // id en cours → { cadence, bouts, suivre: Set } (son déjà sorti du moteur)

// Suit une phrase PENDANT sa fabrication : `suivre(octets | null, cadence)`, null =
// fini. → false s'il faut attendre le fichier (Piper, ou phrase déjà prête).
export async function ttsFlux(id, suivre) {
  const fini = ttsFile(id);
  let pretFichier = false;
  fini.then(() => { pretFichier = true; }, () => { pretFichier = true; });
  while (!pretFichier && !flux.get(id)?.bouts.length) await new Promise((r) => setTimeout(r, 15));
  const f = flux.get(id);
  if (!f) return false;
  for (const b of f.bouts) suivre(b, f.cadence);
  f.suivre.add(suivre);
  return true;
}

export function ttsFile(id) {
  if (!/^[0-9a-f]{20}$/.test(id)) return Promise.resolve(null);
  const file = path.join(CACHE_DIR, `${id}.wav`);
  if (fs.existsSync(file)) return Promise.resolve(file);
  const line = pending.get(id);
  if (!line) return Promise.resolve(null);
  if (inflight.has(id)) return inflight.get(id);
  const job = queue.then(() => fabriquer(id, line, file)).finally(() => inflight.delete(id));
  queue = job.catch(() => {});
  inflight.set(id, job);
  return job;
}

async function fabriquer(id, { text, voice }, file) {
  if (!pocketPret()) { pocketReveiller(voice); await pocketAttendre(); }
  if (pocketPret()) {
    const f = { cadence: 24000, bouts: [], suivre: new Set() };
    flux.set(id, f);
    try {
      const wav = await pocketDire(text, voice, (son, cadence) => {
        f.cadence = cadence;
        f.bouts.push(son);
        for (const s of f.suivre) s(son, cadence);
      });
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(file + '.part', wav);
      fs.renameSync(file + '.part', file);
      trimCache();
      return file;
    } catch (err) {
      console.error('Pocket TTS :', err.message);
      if (f.bouts.length) throw err; // la phrase est à moitié dite : pas une seconde voix par-dessus
    } finally {
      flux.delete(id);
      for (const s of f.suivre) s(null);
    }
  }
  const v = VOICES[voice];
  if (!v || !fs.existsSync(PIPER_BIN) || !fs.existsSync(modelPath(v.model))) throw new Error('aucune voix prête');
  return runPiper(text, v, file);
}

function runPiper(text, voice, file) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tmp = file + '.part';
  const args = ['--model', modelPath(voice.model), '--output_file', tmp, '--quiet'];
  if (voice.speaker != null) args.push('--speaker', String(voice.speaker));
  if (voice.lengthScale) args.push('--length_scale', String(voice.lengthScale));
  args.push('--sentence_silence', '0.15');
  return new Promise((resolve, reject) => {
    const p = spawn(PIPER_BIN, args, { cwd: ROOT, stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => p.kill('SIGKILL'), 20_000);
    p.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0 && fs.existsSync(tmp) && fs.statSync(tmp).size > 44) {
        fs.renameSync(tmp, file);
        trimCache();
        resolve(file);
      } else {
        fs.rmSync(tmp, { force: true });
        reject(new Error(`piper a échoué (code ${code}) ${err.trim()}`));
      }
    });
    // Piper lit une phrase par ligne : tout sur une seule ligne
    p.stdin.end(text.replace(/\s+/g, ' ').trim() + '\n');
  });
}

let trimCount = 0;
function trimCache() {
  if (++trimCount % 25) return;
  try {
    const files = fs.readdirSync(CACHE_DIR).filter((f) => f.endsWith('.wav'))
      .map((f) => ({ f, t: fs.statSync(path.join(CACHE_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const { f } of files.slice(CACHE_MAX)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
  } catch { /* cache best-effort */ }
}

// Installation automatique en arrière-plan (binaire + voix, ~150 Mo)
export function startVoixAutoInstall() {
  startPocketAutoInstall();
  startPiperAutoInstall();
}
function startPiperAutoInstall() {
  if (process.env.PIPER_AUTO_INSTALL === '0') return;
  if (fs.existsSync(PIPER_BIN) && VOICE_MODELS.every((m) => fs.existsSync(modelPath(m)))) return;
  const script = path.join(ROOT, 'tools', 'install-piper.mjs');
  if (!fs.existsSync(script)) return;
  console.log('Piper : installation des voix en arrière-plan…');
  const p = spawn(process.execPath, [script, PIPER_DIR, ...VOICE_MODELS], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', (d) => process.stdout.write('[piper] ' + d));
  p.stderr.on('data', (d) => process.stderr.write('[piper] ' + d));
  p.on('close', (code) => console.log(code === 0
    ? 'Piper : prêt, les PNJ ont leur voix.'
    : `Piper : installation échouée (code ${code}), voix du navigateur en repli.`));
}
