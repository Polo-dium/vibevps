// COMPTES DES JOUEURS (28/12/2026, demande de Polo) : la progression suit le joueur d'un appareil à l'autre, et il peut
// se connecter avec Google en plus du pseudo + code secret.
//  - `sauvegardes` : le sac de shared/sauvegarde.js (records, tenues, armes en or, carnet de pêche, histoire du fort…),
//    TOUJOURS réuni avec ce qui est déjà là : un vieil appareil ne peut rien effacer.
//  - GOOGLE : on ne garde NI adresse, NI nom, NI photo : seulement l'empreinte de l'identifiant de compte, pour le
//    reconnaître. Le jeton est vérifié ici (jetonGoogle.js), jamais cru sur parole.
import crypto from 'node:crypto';
import { db, q } from './db.js';
import { propre, reunir } from '../../shared/sauvegarde.js';
import { GOOGLE_CLIENT_ID } from '../../shared/compte-config.js';
import { verifierJeton } from './jetonGoogle.js';

db.exec(`CREATE TABLE IF NOT EXISTS sauvegardes (player_id TEXT PRIMARY KEY, sac TEXT NOT NULL, maj INTEGER NOT NULL)`);
try { db.exec(`ALTER TABLE players ADD COLUMN google_id TEXT`); } catch { /* déjà là */ }
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_players_google ON players(google_id) WHERE google_id IS NOT NULL`);
const st = {
  lire: db.prepare(`SELECT sac FROM sauvegardes WHERE player_id = ?`),
  ecrire: db.prepare(`INSERT INTO sauvegardes (player_id, sac, maj) VALUES (?, ?, ?) ON CONFLICT(player_id) DO UPDATE SET sac = excluded.sac, maj = excluded.maj`),
  parGoogle: db.prepare(`SELECT * FROM players WHERE google_id = ?`), lier: db.prepare(`UPDATE players SET google_id = ? WHERE id = ?`),
};
export const clientGoogle = () => process.env.GOOGLE_CLIENT_ID || GOOGLE_CLIENT_ID;
const empreinte = (sub) => crypto.createHash('sha256').update(`google:${sub}`).digest('hex');
export function sacDe(id) { try { return propre(JSON.parse(st.lire.get(id)?.sac ?? '{}')); } catch { return {}; } }
/** réunit un sac reçu avec celui du compte → le sac complet */
export const rangerSac = db.transaction((id, recu) => {
  const avant = sacDe(id), sac = propre(reunir(avant, propre(recu))), texte = JSON.stringify(sac);
  if (texte !== JSON.stringify(avant)) st.ecrire.run(id, texte, Date.now()); return sac;
});

/** essais ratés : au plus `n` par quart d'heure et par clé (un code secret de 4 caractères se devine vite) */
export function creerFrein(n, duree = 15 * 60_000) {
  const essais = new Map();
  const vifs = (k, t) => (essais.get(k) ?? []).filter((x) => t - x < duree);
  return { bloque: (k, t = Date.now()) => vifs(k, t).length >= n, rate(k, t = Date.now()) { if (essais.size > 5000) essais.clear(); essais.set(k, [...vifs(k, t), t]); } };
}

export function routesComptes(api, { auth, joueurDe, session, creerJoueur, inventaire, bannis, verifier = verifierJeton }) {
  api.post('/me/save', auth, (req, res) => res.json({ sac: rangerSac(req.player.id, req.body?.sac) }));
  api.get('/compte', (_req, res) => res.set('Cache-Control', 'no-cache').json({ google: clientGoogle() || null }));

  const vus = new Map(); // jetons déjà servis : chacun ne sert qu'à une réponse définitive
  // { jeton, pseudo?, passer? } → session (connecté) | { lie } | { nouveau } | 409 { autre } (ce Google a déjà un autre compte)
  api.post('/google', async (req, res) => {
    let g; try { g = await verifier(req.body?.jeton, clientGoogle()); } catch (e) { console.warn('[google]', e.message); return res.status(401).json({ error: 'Google n’a pas confirmé la connexion. Réessaie.' }); }
    const t = Date.now(); for (const [k, f] of vus) if (f < t) vus.delete(k);
    const cle = empreinte(String(req.body.jeton)); if (vus.has(cle)) return res.status(401).json({ error: 'Connexion Google déjà utilisée. Réessaie.' });
    const fini = (corps) => { vus.set(cle, g.exp); return res.json(corps); };
    const ban = bannis(req); if (ban) return res.status(403).json({ error: ban, banned: true });
    const moi = joueurDe(req), id = empreinte(g.sub), lui = st.parGoogle.get(id);
    if (lui) {
      const b = bannis(req, lui); if (b) return res.status(403).json({ error: b, banned: true });
      if (!moi || moi.id === lui.id) return fini({ ...session(lui), lie: true });
      if (!req.body?.passer) return res.status(409).json({ error: `Ce compte Google est déjà celui de « ${lui.name} ».`, autre: lui.name });
      rangerSac(lui.id, sacDe(moi.id)); // (il tient les deux comptes : ce qu'il a gagné sur l'un le suit sur l'autre)
      q.setInventory.run(JSON.stringify([...new Set([...inventaire(lui), ...inventaire(moi)])]), lui.id);
      return fini({ ...session(q.playerByToken.get(lui.token)), lie: true });
    }
    if (moi) {
      if (moi.google_id && !req.body?.passer) return res.status(409).json({ error: 'Ton compte est déjà lié à un autre compte Google.', dejaLie: true });
      st.lier.run(id, moi.id); return fini({ ...session(moi), lie: true });
    }
    if (!req.body?.pseudo) return res.json({ nouveau: true });
    const neuf = creerJoueur(req.body.pseudo, ''); if (neuf.error) return res.status(neuf.status).json({ error: neuf.error });
    st.lier.run(id, neuf.joueur.id); return fini({ ...session(neuf.joueur), lie: true });
  });
  api.post('/me/google/delier', auth, (req, res) => {
    if (!req.player.pin_hash) return res.status(400).json({ error: 'Choisis d’abord un code secret : sans Google ni code, tu perdrais ton compte.' });
    st.lier.run(null, req.player.id); res.json({ ok: true });
  });
}
