// TIMBRES IMAGINÉS DES PNJ (validés par Polo le 23/12/2026 : « elles sont top ») :
// états de voix de Pocket TTS fabriqués par tools/voix/cloner.mjs (branche
// `voix-clones`, ~95 Mo en tout). Le serveur les télécharge une fois, vérifie leur
// empreinte et les tend au moteur, qui ne sait lire une voix que par son nom ou par
// une adresse : un petit serveur les lui donne, sur cette machine seulement.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';

const COMMIT = 'a45e19bc2a9f563fed2ad2b89e5a2aef6535491e';
// Le fort des Gones (24/12/2026, branche `voix-fort-clones`) : trois timbres de plus.
const COMMIT_FORT = '501e0cc4aaf51ac1bc311744fa0dd0080f5cc4e4', DU_FORT = new Set(['mornant', 'brindas', 'zita']);
const COMMIT_CLAUDE = '837144eae2586bee64557c86e2267ba075c8ea35'; // Claude dans le téléphone (29/12/2026, branche `voix-clones-claude`)
const source = (v) => process.env.TIMBRES_SOURCE || `https://raw.githubusercontent.com/Polo-dium/vibevps/${v === 'claude' ? COMMIT_CLAUDE : DU_FORT.has(v) ? COMMIT_FORT : COMMIT}`;
export const EMPREINTES = {
  patron: '688b63535bc6e41ed6715aca15ab339d86b1cdaf023bb68934796edadf338743',
  patronne: 'a9152bec5f32cdcce4782ba7f88476127bbdbc53d8d5411f935305e424ec46a4',
  bouquiniste: '1b8a7c84df9e667568bc0e33381ab6a2aa98d414018c0990b129a996c7ca2518',
  guignol: 'd2b343f0deba10f347ed844e5e78bdef1b91b752920036cba191b2d31328f87b',
  guide: '8096a49a8b5d4c1ee38e9da6b6011907f5052df41304c91208aa74da8fff03bf',
  conducteur: '6d941cfeb487944e3a4a0838d792ebe24ca8e14e0fee62047e280702e6fc1d3d',
  supporter: '491f50c85172472094cbe49a9e04effd1af9f51cc39c9a78ee315cebc64e9493',
  marchand: '89ac5244d6065de589b542505c7f1a9da21e7c003d312c713da7daa1257adabd',
  marchande: 'bc143b894f4520fb7c3417a97520f3a33e3c9dceb1641185e087e7011a35a9bc',
  mornant: '7648079e0fd0f06daaf79b99b7b65d0757d7b8518239173bdee7a9214e0ee97c',
  brindas: '12fc3df4cb4fd2b51ca61ee7144646427116eb3244472f27e0fe7364cfa4d5ea',
  zita: 'bf3ae36b0ffcfbc9f96cca13831ac785910b7012a2cd6eec7ffafce5f29ee831',
  claude: 'df41b423140a93d0fc025efc104a91322f65c43d85a3517443006bca8fd62077',
};

export function creerTimbres(dossier) {
  // l'empreinte est dans le nom : un timbre refait est un autre fichier
  const nom = (voix) => `${voix}-${EMPREINTES[voix].slice(0, 12)}.safetensors`;
  const fichier = (voix) => path.join(dossier, nom(voix));
  const pret = (voix) => Object.hasOwn(EMPREINTES, voix) && fs.existsSync(fichier(voix));
  let port = 0, serveur = null, enCours = null;
  const ouvrir = () => serveur ??= new Promise((ok, non) => {
    const s = http.createServer((req, res) => {
      const voix = Object.keys(EMPREINTES).find((v) => req.url === `/${nom(v)}`);
      if (!voix || !pret(voix)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(fichier(voix)).size });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(fichier(voix)).on('error', () => res.destroy()).pipe(res);
    });
    s.on('error', (e) => { serveur = null; non(e); });
    s.listen(0, '127.0.0.1', () => { port = s.address().port; s.unref(); ok(); });
  });
  return {
    pret,
    // → adresse à donner au moteur, ou null si le timbre n'est pas (encore) là
    async adresse(voix) {
      if (!pret(voix)) return null;
      try { await ouvrir(); } catch { return null; }
      return `http://127.0.0.1:${port}/${nom(voix)}`;
    },
    // Télécharge ce qui manque, un par un ; un échec n'empêche pas les suivants
    installer() {
      return enCours ??= (async () => {
        const manquants = Object.keys(EMPREINTES).filter((v) => !pret(v));
        if (!manquants.length) return 0;
        fs.mkdirSync(dossier, { recursive: true });
        const st = fs.statfsSync(dossier);
        if (st.bavail * st.bsize < 500e6) throw new Error('moins de 500 Mo libres sur le disque');
        let n = 0;
        for (const v of manquants) {
          try {
            const res = await fetch(`${source(v)}/${v}.safetensors`, { signal: AbortSignal.timeout(180_000) });
            if (!res.ok) throw new Error(`réponse ${res.status}`);
            const b = Buffer.from(await res.arrayBuffer());
            if (createHash('sha256').update(b).digest('hex') !== EMPREINTES[v]) throw new Error('empreinte inattendue');
            fs.writeFileSync(fichier(v) + '.part', b);
            fs.renameSync(fichier(v) + '.part', fichier(v));
            n++;
          } catch (e) { console.error(`Timbre ${v} :`, e.message); }
        }
        return n;
      })().finally(() => { enCours = null; });
    },
  };
}
