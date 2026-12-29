// MÊMES VOIX PARTOUT (29/12/2026, demande de Polo : « les voix doivent être les mêmes entre celles déjà enregistrées et celles
// générées ») : les phrases toutes faites des PNJ sont dites par le VRAI moteur des réponses libres (server/src/pocket.js, mêmes
// timbres, même découpe en phrases). Plusieurs prises : direct.py garde la mieux articulée. Là où huggingface.co répond :
// .github/workflows/voix-direct.yml → branche `voix-direct`.
//   node tools/voix/direct.mjs <dossier des prises> [claude,pnj,passants] [prises=4]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { phrases } from '../../shared/phrases.js';
import { EMPREINTES, creerTimbres } from '../../server/src/timbres.js';
export const TIMBRE = { D: 'patron', F: 'patronne', P: 'bouquiniste', N: 'guignol', L: 'guide', M: 'conducteur', K: 'supporter', J: 'marchand', O: 'marchande', Q: 'claude' };
const [out = '/tmp/prises', lots = 'claude,pnj,passants', N = 4] = process.argv.slice(2);
if (process.argv[1]?.endsWith('direct.mjs')) {
  execFileSync(process.execPath, ['tools/install-pocket.mjs', 'server/data/pocket', 'estelle', 'javert'], { stdio: 'inherit' });
  await creerTimbres('server/data/pocket/timbres').installer();
  const { pocketArreter, pocketDire, pocketPret, pocketReveiller, signature } = await import('../../server/src/pocket.js');
  pocketReveiller('patron'); for (let i = 0; i < 1200 && !pocketPret(); i++) await new Promise((r) => setTimeout(r, 50));
  if (!pocketPret()) throw new Error('le moteur ne démarre pas');
  const son = (wav) => { const d = wav.indexOf('data', 12, 'latin1'); return { cadence: wav.readUInt32LE(24), pcm: wav.subarray(d + 8) }; };
  const liste = {}; const t0 = Date.now();
  for (const lot of lots.split(',')) {
    const { TEXTES } = await import(`../../shared/${lot}-textes.js`); fs.mkdirSync(`${out}/${lot}`, { recursive: true }); liste[lot] = TEXTES;
    for (const [id, [qui, texte]] of Object.entries(TEXTES)) {
      const voix = TIMBRE[qui]; if (!voix || !EMPREINTES[voix] || signature(voix) !== 'timbre') throw new Error(`pas de timbre pour ${lot}/${id} (${qui})`);
      for (let k = 0; k < N; k++) {
        const bouts = []; let cadence = 24000;
        for (const bout of phrases(texte)) { const s = son(await pocketDire(bout, voix)); cadence = s.cadence; bouts.push(s.pcm); }
        if (signature(voix) !== 'timbre') throw new Error(`timbre ${voix} refusé`);
        fs.writeFileSync(`${out}/${lot}/${id}_${k}.pcm`, Buffer.concat(bouts)); fs.writeFileSync(`${out}/${lot}/${id}_${k}.hz`, String(cadence));
      }
      console.log(lot, id, Math.round((Date.now() - t0) / 1000), 's');
    }
  }
  fs.writeFileSync(`${out}/liste.json`, JSON.stringify(liste)); pocketArreter(); process.exit(0);
}
