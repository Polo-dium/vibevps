// LE PORTE-MONNAIE (29/12/2026) : un livre de comptes, une ligne par mouvement ; le solde est leur somme. Rien à
// désaccorder : on ajoute, on n'efface jamais. Règles communes : shared/argent.js. Le client ne dit jamais un montant.
import { db, q } from './db.js';
import { ARTICLE, COURSES, DEPART, MISSION, gradeDe, niveauDe, primeCourse, refus } from '../../shared/argent.js';

db.exec(`CREATE TABLE IF NOT EXISTS argent (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  montant INTEGER NOT NULL,
  motif TEXT NOT NULL,
  quand INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS argent_joueur ON argent (player_id, motif, quand)`);
const s = {
  solde: db.prepare(`SELECT COALESCE(SUM(montant), 0) AS n, COUNT(*) AS c FROM argent WHERE player_id = ?`),
  ajouter: db.prepare(`INSERT INTO argent (player_id, montant, motif, quand) VALUES (?, ?, ?, ?)`),
  depuis: db.prepare(`SELECT COUNT(*) AS n, MAX(quand) AS der FROM argent WHERE player_id = ? AND motif = ? AND quand >= ?`),
  dernier: db.prepare(`SELECT MAX(quand) AS der FROM argent WHERE player_id = ? AND motif = ?`),
  vols: db.prepare(`SELECT COUNT(*) AS n FROM argent WHERE player_id = ? AND motif LIKE 'patrouille:%'`),
  livre: db.prepare(`SELECT montant, motif, quand FROM argent WHERE player_id = ? ORDER BY id DESC LIMIT 12`),
  meilleur: db.prepare(`SELECT MAX(score) AS m FROM scores WHERE player_id = ? AND game_id = ?`),
  devant: db.prepare(`SELECT COUNT(*) AS n FROM (SELECT player_id, MAX(score) AS m FROM scores WHERE game_id = ? GROUP BY player_id) WHERE m > ? AND player_id != ?`),
};
const jour = (t) => Math.floor(t / 86_400_000) * 86_400_000;

export const verser = (id, montant, motif, now = Date.now()) => { ouvrir(id, now); s.ajouter.run(id, Math.round(montant), motif, now); return solde(id); };
function ouvrir(id, now = Date.now()) { if (!s.solde.get(id).c) s.ajouter.run(id, DEPART, 'depart', now); }
export function solde(id) { ouvrir(id); return s.solde.get(id).n; }
export const volsDe = (id) => s.vols.get(id).n;
export function etatArgent(id) { const xp = q.playerProgress.get(id)?.xp ?? 0, vols = volsDe(id); return { solde: solde(id), vols, grade: gradeDe(xp, vols), niveau: niveauDe(xp), livre: s.livre.all(id) }; }

/** à appeler AVANT d'enregistrer le score : son ancien record sert à savoir s'il est battu */
export const recordAvant = (id, jeu) => (COURSES[jeu] ? s.meilleur.get(id, jeu).m : null);
/** une course finie → { gain, solde, record } ou null (pas payée, ou trop vite après la précédente) */
export function payerCourse(id, jeu, score, avant, now = Date.now()) {
  const c = COURSES[jeu]; if (!c || !(score > 0)) return null; const motif = `course:${jeu}`, d = s.depuis.get(id, motif, jour(now));
  if (now - (s.dernier.get(id, motif).der ?? 0) < c.pause * 1000) return null;
  const record = avant == null || score > avant, rang = record ? s.devant.get(jeu, score, id).n : -1;
  const gain = primeCourse(jeu, { n: d.n, record, rang, niveau: niveauDe(q.playerProgress.get(id)?.xp ?? 0) }); return gain ? { gain, record, rang, solde: verser(id, gain, motif, now) } : null;
}
export const payerMission = (id, now = Date.now()) => ({ gain: MISSION, solde: verser(id, MISSION, 'mission', now) });

/** achat : tout ou rien. `inventaire` lu et écrit par l'appelant dans la même transaction (api.js) */
export const acheter = db.transaction((id, article, inventaire, garder, now = Date.now()) => {
  const non = refus(article, solde(id), inventaire); if (non) return { erreur: non };
  s.ajouter.run(id, -ARTICLE[article].prix, `achat:${article}`, now); garder([...inventaire, article]); return { solde: solde(id), achete: article };
});
