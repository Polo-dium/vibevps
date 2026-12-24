// FÊTES (24/12/2026) — PUR : celles de la ville (le décor : client/src/world/calendar.js)
// et celles du calendrier, pour les PNJ (shared/horloge.js).
// [id, nom, emoji, début 'MM-JJ', fin 'MM-JJ', lieu]
export const FETES_LYON = [
  ['marche-noel', 'Marché de Noël', '🎄', '11-20', '12-27', 'place Carnot'],
  ['vogue-marrons', 'Vogue des marrons', '🌰', '10-01', '11-11', 'boulevard de la Croix-Rousse'],
  ['fete-lumieres', 'Fête des Lumières', '🕯️', '12-05', '12-08', 'toute la ville'],
];
const FIXES = {
  '01-01': 'le jour de l’An', '01-06': 'l’Épiphanie, on tire les rois', '02-02': 'la Chandeleur', '02-14': 'la Saint-Valentin', '05-01': 'la fête du Travail',
  '05-08': 'le 8 mai, victoire de 1945', '06-21': 'la Fête de la musique', '07-14': 'la fête nationale', '08-15': 'l’Assomption', '10-31': 'Halloween', '11-01': 'la Toussaint',
  '11-11': 'l’armistice de 1918', '12-06': 'la Saint-Nicolas', '12-08': 'le 8 décembre, les Lyonnais posent des lumignons à leurs fenêtres', '12-24': 'le réveillon de Noël', '12-25': 'Noël', '12-31': 'la Saint-Sylvestre',
};
const PAQUES = { '-47': 'Mardi gras, le jour des bugnes', 0: 'Pâques', 1: 'le lundi de Pâques', 39: 'l’Ascension', 50: 'le lundi de Pentecôte' };
// dimanche de Pâques (algorithme de Meeus) → numéro de jour UTC
export function paques(a) {
  const b = a % 19, c = Math.floor(a / 100), d = a % 100, e = Math.floor(c / 4), f = c % 4, g = Math.floor((c + 8) / 25), h = Math.floor((c - g + 1) / 3);
  const i = (19 * b + c - e - h + 15) % 30, k = Math.floor(d / 4), l = d % 4, m = (32 + 2 * f + 2 * k - i - l) % 7, n = Math.floor((b + 11 * i + 22 * m) / 451);
  const q = i + m - 7 * n + 114;
  return Date.UTC(a, Math.floor(q / 31) - 1, (q % 31) + 1) / 864e5;
}
// (fêtes à cheval sur le 1er janvier comprises)
export const dansPlage = (jour, a, b) => (a <= b ? jour >= a && jour <= b : jour >= a || jour <= b);
/** d = { a, mo, j } → phrases */
export function fetesDuJour({ a, mo, j }) {
  const jour = `${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`, n = Date.UTC(a, mo - 1, j) / 864e5 - paques(a);
  const l = [];
  if (FIXES[jour]) l.push(FIXES[jour]);
  if (PAQUES[n]) l.push(PAQUES[n]);
  for (const [, nom, , de, au, lieu] of FETES_LYON) if (dansPlage(jour, de, au)) l.push(`${nom} (${lieu})`);
  return l;
}
