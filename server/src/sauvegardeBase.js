// SAUVEGARDE DE LA BASE (29/12/2026, demande de Polo) : tout ce que possèdent les joueurs tient dans UN fichier SQLite.
// Une copie par jour, faite pendant que le jeu tourne, dans un fil à part (sauvegardeBase.worker.js) : copie cohérente,
// relue et contrôlée, compressée, puis rangée dans server/data/sauvegardes/. On garde les 14 derniers jours et une copie
// par semaine pendant 8 semaines. Remettre une copie : tools/restaurer-base.mjs. Ces fichiers contiennent les clés de
// connexion des joueurs : jamais servis, jamais versionnés, lisibles par le seul compte du serveur.
// BASE_SAUVEGARDE=0 coupe.
import path from 'node:path';
import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import { JOURS, SEMAINES, aGarder, dernier } from '../../shared/sauvegardeBase.js';
import { db, dossierDonnees } from './db.js';
import { enPanne, envoyerSiBesoin } from './copiesDrive.js';

const H = 3600_000; let enCours = null, etat = { ok: null, quand: 0, fichier: null, octets: 0, erreur: null };
export const dossier = path.join(dossierDonnees, 'sauvegardes');
export const etatSauvegarde = () => etat;

export function sauvegarder(maintenant = Date.now()) {
  return (enCours ??= new Promise((fin) => {
    let rendu = false; const rendre = (m) => { if (rendu) return; rendu = true; enCours = null; etat = { quand: maintenant, ...m }; if (m.ok) console.log(`💾 Base sauvegardée : ${m.fichier} (${(m.octets / 1e6).toFixed(1)} Mo, ${m.joueurs} joueurs)`); else console.error('💾 SAUVEGARDE DE LA BASE ÉCHOUÉE :', m.erreur); fin(etat); };
    try {
      const w = new Worker(new URL('./sauvegardeBase.worker.js', import.meta.url), { workerData: { base: path.join(dossierDonnees, 'vibevps.db'), dossier, maintenant } });
      w.once('message', rendre); w.once('error', (e) => rendre({ ok: false, erreur: e.message })); w.once('exit', (c) => rendre({ ok: false, erreur: `arrêt inattendu (${c})` }));
    } catch (e) { rendre({ ok: false, erreur: e.message }); }
  }));
}
/** une copie par jour ; après un redémarrage, seulement si la dernière a plus de 20 h (le serveur redémarre à chaque mise en ligne) */
export function demarrerSauvegardes() {
  if (process.env.BASE_SAUVEGARDE === '0') return; let essai = 0;
  const voir = () => { let l = []; try { l = fs.readdirSync(dossier); } catch { /* premier jour */ } if (Date.now() - dernier(l) > 20 * H && Date.now() - essai > H) { essai = Date.now(); sauvegarder(); }
    envoyerSiBesoin(dossierDonnees, dossier).catch((e) => console.error('☁️ COPIE VERS LE DRIVE ÉCHOUÉE :', e.message)); prevenir(); // (sur le Drive de Polo, chiffrée : copiesDrive.js)
  };
  setTimeout(voir, 60_000).unref(); setInterval(voir, H / 2).unref();
}
/** l'envoi vers le Drive est en panne depuis trois jours : les administrateurs le lisent en entrant dans le jeu, une fois par semaine au plus */
let prevenu = 0;
function prevenir(now = Date.now()) {
  const motif = enPanne(dossierDonnees); if (!motif || now - prevenu < 7 * 24 * H) return; prevenu = now;
  try { const T = '☁️ Copies de la base'; for (const { id } of db.prepare('SELECT id FROM players WHERE is_admin = 1').all()) if (!db.prepare('SELECT 1 FROM notices WHERE player_id = ? AND title = ? AND created_at > ?').get(id, T, now - 7 * 24 * H)) db.prepare('INSERT INTO notices (player_id, title, text, created_at) VALUES (?, ?, ?, ?)').run(id, T, `Plus rien n’arrive sur ton Drive depuis trois jours : ${motif}. Les copies continuent sur le serveur.`, now); } catch (e) { console.error('Avis de sauvegarde :', e.message); }
}
export { JOURS, SEMAINES, aGarder };
