// L'ATELIER DES CANUTS (24/12/2026) : les mètres de soie tissés par chacun, à vie,
// et le foulard qu'il porte. Règles communes dans shared/canuts.js : le client
// annonce ses passées et leur qualité, le serveur ne retient que ce qu'un métier
// peut faire dans le temps écoulé.
import { db, q } from './db.js';
import { gagnees, valider } from '../../shared/canuts.js';

db.exec(`CREATE TABLE IF NOT EXISTS canuts (
  player_id TEXT PRIMARY KEY,
  cm INTEGER NOT NULL DEFAULT 0,
  soie INTEGER NOT NULL DEFAULT 0,
  maj INTEGER NOT NULL
)`);

const c = {
  get: db.prepare(`SELECT * FROM canuts WHERE player_id = ?`),
  creer: db.prepare(`INSERT OR IGNORE INTO canuts (player_id, cm, soie, maj) VALUES (?, 0, 0, ?)`),
  ajouter: db.prepare(`UPDATE canuts SET cm = cm + ?, maj = ? WHERE player_id = ?`),
  porter: db.prepare(`UPDATE canuts SET soie = ? WHERE player_id = ?`),
  top: db.prepare(`SELECT p.name, c.cm FROM canuts c JOIN players p ON p.id = c.player_id WHERE c.cm > 0 ORDER BY c.cm DESC, c.maj LIMIT 9`),
};
export const XP_METRE = 12, XP_PALIER = 60;

export const soieDe = (playerId) => c.get.get(playerId)?.soie ?? 0;
export function etatCanuts(playerId) {
  const r = c.get.get(playerId);
  return { cm: r?.cm ?? 0, soie: r?.soie ?? 0, top: c.top.all() };
}

const dernier = new Map(); // playerId → heure du dernier envoi compté
/** `n` passées de qualité moyenne `qualite` : rend l'état, l'XP et le palier franchi */
export function tisser(playerId, n, qualite, now = Date.now()) {
  c.creer.run(playerId, now);
  const avant = c.get.get(playerId), plus = valider(n, qualite, Math.min(60_000, now - (dernier.get(playerId) ?? now - 20_000)));
  if (plus <= 0) return { ...etatCanuts(playerId), plus: 0, xpGain: 0, palier: 0, metre: false };
  dernier.set(playerId, now);
  if (dernier.size > 500) for (const [k, t] of dernier) if (now - t > 120_000) dernier.delete(k);
  c.ajouter.run(plus, now, playerId);
  const cm = avant.cm + plus, metres = Math.floor(cm / 100) - Math.floor(avant.cm / 100);
  const palier = gagnees(cm) > gagnees(avant.cm) ? gagnees(cm) : 0;
  const xpGain = metres * XP_METRE + (palier ? XP_PALIER : 0);
  // une soie gagnée se met au cou tout de suite : on est fier, on la montre
  if (palier) c.porter.run(palier, playerId);
  if (xpGain) q.addXp.run(xpGain, playerId);
  if (metres > 0) q.addScore.run(playerId, 'canuts', cm, null, now);
  return { ...etatCanuts(playerId), plus, xpGain, palier, metre: metres > 0 };
}
/** porter la soie de rang `rang` (0 = rien) ; seulement une soie gagnée */
export function porter(playerId, rang) {
  rang = Math.floor(Number(rang));
  const r = c.get.get(playerId);
  if (!(rang >= 0) || rang > gagnees(r?.cm ?? 0)) return null;
  if (r) c.porter.run(rang, playerId);
  return etatCanuts(playerId);
}
