// Essai du VRAI chemin des voix côté serveur : installe Pocket TTS, réveille le
// moteur, mesure quand chaque phrase d'une réplique est prête, puis dit les bonjours
// (shared/pnj-textes.js) avec les MÊMES voix : trois prises de chacun dans le
// dossier donné, tools/voix/bonjours.py garde la mieux comprise.
//   node tools/voix/essai-serveur.mjs [prises/]   (il faut huggingface.co : sur GitHub, essai-voix.yml)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { VOIX_POCKET, NOMS_VOIX, pocketDire, pocketPret, pocketReveiller, pocketArreter } from '../../server/src/pocket.js';
import { TEXTES } from '../../shared/pnj-textes.js';
import { registerLine, prepareLine, ttsFile, ttsFlux } from '../../server/src/tts.js';

const t0 = Date.now();
execFileSync(process.execPath, ['tools/install-pocket.mjs', 'server/data/pocket', ...NOMS_VOIX], { stdio: 'inherit' });
console.log(`installation : ${((Date.now() - t0) / 1000).toFixed(1)} s, ${execFileSync('du', ['-sm', 'server/data/pocket']).toString().split('\t')[0]} Mo`);
const t = Date.now();
pocketReveiller('patron');
while (!pocketPret() && Date.now() - t < 40_000) await new Promise((r) => setTimeout(r, 50));
if (!pocketPret()) throw Error('moteur jamais prêt');
console.log(`moteur réveillé en ${Date.now() - t} ms`);
const REPLIQUES = ['Une salade ? Chez moi ? Ah non, mon gone, ici on mange de la quenelle et on finit son assiette !', 'La ficelle, elle grimpe depuis 1878. Accrochez-vous bien, ça secoue un peu au départ.'];
for (const voix of Object.keys(VOIX_POCKET)) for (const texte of REPLIQUES) {
  const d = Date.now(), ids = registerLine(texte, voix), prets = [];
  prepareLine(ids);
  let premier = null;
  await ttsFlux(ids[0], () => { premier ??= Date.now() - d; });
  for (const id of ids) { const f = await ttsFile(id); prets.push(Date.now() - d); if (fs.statSync(f).size < 20_000) throw Error('trop court'); }
  console.log(voix.padEnd(12), `premier son ${premier} ms ; phrases`, prets.map((x) => `${x} ms`).join(', '));
}
const prises = process.argv[2];
if (prises) {
  fs.mkdirSync(prises, { recursive: true });
  for (const [id, [, texte]] of Object.entries(TEXTES)) for (let i = 0; i < 3; i++) fs.writeFileSync(`${prises}/${id}.${i}.wav`, await pocketDire(texte, id.split('_')[0]));
}
pocketArreter();
process.exit(0);
