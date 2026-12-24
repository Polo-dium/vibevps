// Le VRAI chemin du serveur (téléchargement des timbres, moteur, flux), à lancer là
// où huggingface.co répond : .github/workflows/moteur-voix.yml.
//   node tools/voix/essai-serveur.mjs <sortie>
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { creerTimbres, EMPREINTES } from '../../server/src/timbres.js';
const out = process.argv[2] || '/tmp/essai';
fs.mkdirSync(out, { recursive: true });
execFileSync(process.execPath, ['tools/install-pocket.mjs', 'server/data/pocket', 'estelle', 'javert'], { stdio: 'inherit' });
console.log('timbres téléchargés :', await creerTimbres('server/data/pocket/timbres').installer());
const { pocketReveiller, pocketPret, pocketArreter, signature } = await import('../../server/src/pocket.js');
const { registerLine, prepareLine, ttsFile, ttsFlux } = await import('../../server/src/tts.js');
const memoire = () => { try { return execFileSync('ps', ['-C', 'pocket-tts', '-o', 'rss=']).toString().trim().split('\n').map((v) => Math.round(v / 1024)).join('+') + ' Mo'; } catch { return '?'; } };
let t = Date.now();
pocketReveiller('patron');
while (!pocketPret() && Date.now() - t < 60_000) await new Promise((r) => setTimeout(r, 50));
console.log('moteur prêt en', Date.now() - t, 'ms', memoire());
let rate = 0;
for (const v of Object.keys(EMPREINTES)) {
  for (const texte of ['Salut mon gone, tu tombes bien, je pensais justement à toi.', 'Va donc voir du côté de la Saône, juste après la passerelle.']) {
    t = Date.now();
    const [id] = registerLine(texte, v);
    prepareLine([id]);
    let premier = 0;
    await new Promise((r) => { ttsFlux(id, (son) => { if (!son) r(); else premier ||= Date.now() - t; }).then((suivi) => { if (!suivi) r(); }, r); });
    const f = await ttsFile(id).catch((e) => { console.error(v, e.message); return null; });
    const s = f ? fs.statSync(f).size / 48000 : 0;
    if (signature(v) !== 'timbre' || s < 1) rate++;
    console.log(v, signature(v), `premier son ${premier} ms, ${s.toFixed(1)} s de voix en ${Date.now() - t} ms`);
    if (f) execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', f, '-b:a', '64k', `${out}/${v}-${texte.length}.mp3`]);
  }
}
console.log('mémoire à la fin', memoire());
pocketArreter();
process.exit(rate ? 1 : 0);
