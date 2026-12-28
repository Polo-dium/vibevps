// LES PIONNIERS (28/12/2026, demande de Polo : « pour dire merci, une sorte d'hommage, tu restes inscrit dans la map ») :
// ceux qui ont proposé une idée ou signalé un bug, du plus ancien au plus récent, avec leur dernier tag encore visible et
// leur plus belle proposition réalisée. Peints sur le mur à côté de la salle d'arcade (client : world/murPionniers.js).
// La liste ne porte pas les images : `tag` = identifiant, l'image se demande à part (imageDuTag), une à la fois.
import { db } from './db.js';
import './idees.js'; // (crée les tables)

export const MAX = 36; // places du mur
const st = {
  liste: db.prepare(`
    SELECT p.id, p.name AS nom, MIN(i.created_at) AS depuis, COUNT(*) AS n
    FROM ideas i JOIN players p ON p.id = i.player_id
    WHERE i.hidden = 0 AND COALESCE(p.banned_until, 0) < ?
    GROUP BY p.id ORDER BY depuis ASC, p.id LIMIT ${MAX}`),
  faite: db.prepare(`
    SELECT i.text, i.kind FROM ideas i LEFT JOIN idea_votes v ON v.idea_id = i.id
    WHERE i.player_id = ? AND i.hidden = 0 AND i.status = 'fait'
    GROUP BY i.id ORDER BY (i.kind = 'idee') DESC, COALESCE(SUM(v.v), 0) DESC, i.status_at ASC LIMIT 1`),
  tag: db.prepare(`SELECT id FROM tags WHERE player_id = ? AND hidden = 0 ORDER BY created_at DESC LIMIT 1`),
  image: db.prepare(`SELECT t.image FROM tags t WHERE t.id = ? AND t.hidden = 0
    AND EXISTS (SELECT 1 FROM ideas i WHERE i.player_id = t.player_id AND i.hidden = 0)`),
};
const court = (t, n = 80) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** [{ nom, depuis, n, idee: texte | null, tag: id | null }] */
export function pionniers(now = Date.now()) {
  return st.liste.all(now).map(({ id, ...p }) => {
    const f = st.faite.get(id);
    return { ...p, idee: f ? court(f.text) : null, tag: st.tag.get(id)?.id ?? null };
  });
}
/** l'image (data URL) du tag d'un pionnier, tant qu'il est visible en ville ; null sinon */
export const imageDuTag = (id) => st.image.get(String(id))?.image ?? null;
