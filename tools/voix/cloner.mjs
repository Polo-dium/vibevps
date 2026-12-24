// Timbres imaginés pour chaque PNJ (références et bonjours de la branche
// voix-pnj) → états de voix de Pocket TTS, plus un essai de chacun.
//   HF_TOKEN=… node tools/voix/cloner.mjs <dossier voix-pnj> <sortie> [lot]
// (lot : ses timbres à cloner sont dans `CLONES` de shared/<lot>-textes.js)
// Il faut avoir accepté les conditions de huggingface.co/kyutai/pocket-tts.
// Seul CE calcul a besoin de la clé : le serveur du jeu lit ensuite les états.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { prononcer } from '../../shared/prononciation.js';

const [src, out] = process.argv.slice(2, 4).map((d) => path.resolve(d));
const { TEXTES, CLONES } = await import(`../../shared/${process.argv[4] || 'pnj'}-textes.js`);
// nom du timbre → [voix, extraits à recoller derrière sa référence]
const A_FAIRE = CLONES ?? Object.fromEntries([...new Set(Object.keys(TEXTES).map((k) => k.split('_')[0]))].map((p) => [p, [TEXTES[`${p}_0`][0], [0, 1, 2].map((i) => `${p}_${i}`)]]));
const dir = path.resolve('server/data/pocket'), bin = path.join(dir, 'pocket-tts');
const env = { ...process.env, HF_HOME: path.join(dir, 'hf') };
const sansCle = { ...env, HF_HOME: path.join(dir, 'hf-public') };
delete sansCle.HF_TOKEN;
fs.mkdirSync(out, { recursive: true });
const PHRASES = [
  'Ah mon gone, t’as bien fait de pousser la porte ! Assieds-toi donc, je t’apporte ça.',
  'Tu veux une histoire de rue, une vraie ? Va voir du côté de la Saône, juste après le pont.',
].map(prononcer);
for (const [pnj, [voix, extraits]] of Object.entries(A_FAIRE)) {
  // la référence du timbre puis ses trois bonjours : ~20 s de la même voix
  const sons = [`ref_${voix}`, ...extraits].map((f) => path.join(src, `${f}.mp3`));
  const wav = path.join('/tmp', `${pnj}.wav`), etat = path.join(out, `${pnj}.safetensors`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...sons.flatMap((f) => ['-i', f]), '-filter_complex', `concat=n=${sons.length}:v=0:a=1`, '-t', '29', '-ar', '24000', '-ac', '1', wav]);
  execFileSync(bin, ['export-voice', '--language', 'french', wav, etat], { cwd: dir, env, stdio: 'inherit' });
  PHRASES.forEach((t, i) => {
    const w = `/tmp/${pnj}-${i}.wav`;
    execFileSync(bin, ['generate', '--language', 'french', '--quantize', '--voice', etat, '--text', t, '--output-path', w], { cwd: dir, env: sansCle, stdio: ['ignore', 'ignore', 'inherit'] });
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', w, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-b:a', '64k', path.join(out, `${pnj}-${i}.mp3`)]);
  });
  console.log(pnj, (fs.statSync(etat).size / 1e6).toFixed(1), 'Mo');
}
