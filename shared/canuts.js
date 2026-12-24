// L'ATELIER DES CANUTS (24/12/2026, demande de Polo) — règles PURES, communes au
// serveur (qui compte les mètres) et au client (qui joue la musique du métier).
//
// Le geste : BIS la pédale lève la moitié des fils, TAN on repousse le battant,
// CLAQUE la navette traverse et bute, PAN le battant ramené tasse la trame.
// Quatre temps = une « passée ». Chaque passée allonge le tissu ; les mètres
// s'additionnent pour toujours et ouvrent des soies, portées en foulard et vues
// de tous (`soie` : le rang + 1 dans PALIERS, 0 = rien ; ne jamais réordonner).
export const TEMPS = ['pedale', 'battant', 'navette', 'battant'];
export const SYLLABES = ['BIS', 'TAN', 'CLAQUE', 'PAN'];

export const CM_PASSEE = 4;            // au mieux, par passée
export const PASSEES_METRE = 100 / CM_PASSEE;
export const JUSTE = 0.12, BON = 0.24; // tolérance de rythme, en secondes
// durée d'un temps : le métier s'accélère quand on tient la cadence
export const tempo = (suite) => 0.52 - 0.17 * Math.min(1, suite / 24);
/** qualité d'un geste d'après son écart (s) : 1 juste, 0,6 bon, 0 raté */
export const note = (ecart) => (Math.abs(ecart) <= JUSTE ? 1 : Math.abs(ecart) <= BON ? 0.6 : 0);
/** centimètres d'une passée d'après la qualité de ses quatre gestes */
export const cmPassee = (q) => CM_PASSEE * (q.reduce((a, b) => a + b, 0) / TEMPS.length);

// Paliers en centimètres tissés, du plus court au plus long
export const PALIERS = [
  { id: 'raye', cm: 100, nom: 'Le rayé de l’apprenti', en: 'The apprentice’s stripe', titre: 'Apprenti canut' },
  { id: 'chevron', cm: 400, nom: 'Les losanges du compagnon', en: 'The journeyman’s diamonds', titre: 'Compagnon' },
  { id: 'feuillage', cm: 1000, nom: 'Le damas aux feuilles', en: 'The leaf damask', titre: 'Maître tisseur' },
  { id: 'soleil', cm: 2500, nom: 'Les soleils de la Croix-Rousse', en: 'The suns of Croix-Rousse', titre: 'Chef d’atelier' },
  { id: 'brocart', cm: 6000, nom: 'Le grand brocart d’or', en: 'The great golden brocade', titre: 'Maître canut' },
];
/** nombre de soies gagnées pour cette longueur */
export const gagnees = (cm) => PALIERS.filter((p) => cm >= p.cm).length;
export const suivant = (cm) => PALIERS.find((p) => cm < p.cm) ?? null;
export const titreDe = (cm) => PALIERS[gagnees(cm) - 1]?.titre ?? null;

// Ce que le serveur accepte : `n` passées de qualité moyenne `q` (0 à 1) en
// `ms` depuis le dernier envoi. Personne ne tisse plus vite que le métier.
export const PASSEE_MIN_MS = 4 * 1000 * tempo(1e9) * 0.9;
export function valider(n, q, ms) {
  n = Math.floor(Number(n)); q = Number(q);
  if (!(n > 0) || !(q >= 0)) return 0;
  const permis = Math.floor(Math.max(0, ms) / PASSEE_MIN_MS) + 1;
  return Math.round(Math.min(n, permis, 200) * CM_PASSEE * Math.min(1, q));
}
export const enMetres = (cm) => (cm / 100).toFixed(cm < 1000 ? 1 : 0).replace('.', ',');
