// LES CRISTAUX DE CHAMONIX (24/12/2026, demande de Polo : « il faut pas négliger
// l'aspect grind : être fier d'avoir fait un truc, pouvoir le montrer »).
// Règles pures, communes au client et au serveur : quels fours sont ouverts
// aujourd'hui (les mêmes pour tous, sans réseau), ce qu'ils contiennent, et ce que
// l'on fabrique avec. Le serveur garde le stock et décide de tout
// (server/src/cristaux.js) ; le client montre (world/cristaux.js, ui/cristaux.js).
import { SITES } from './cristaux-sites.js';

// L'ORDRE EST UN CODE (base et réseau) : ajouter en FIN.
// `haut` : altitude à partir de laquelle on en trouve (« plus on monte, plus ils
// sont foncés », disent les cristalliers) ; `granite` : jamais dans les Aiguilles
// Rouges ; `jour` : fours ouverts chaque jour ; `n` : cristaux par four ; `cm` :
// plus petite et plus grande pointe.
export const MINERAUX = [
  { id: 'roche', nom: 'Cristal de roche', pluriel: 'cristaux de roche', en: 'Rock crystal', court: 'cristal', teinte: 0xdff1ff, eclat: 'blanc', haut: 1900, bas: 2900, granite: false, jour: 5, n: 3, cm: [4, 22], xp: 15 },
  { id: 'fume', nom: 'Quartz fumé', pluriel: 'quartz fumés', en: 'Smoky quartz', court: 'fumé', teinte: 0x6a4a34, eclat: 'doré', haut: 2550, bas: 9999, granite: true, jour: 4, n: 3, cm: [4, 19], xp: 20 },
  { id: 'fluorite', nom: 'Fluorite rose', pluriel: 'fluorites roses', en: 'Pink fluorite', court: 'fluorite', teinte: 0xff6f91, eclat: 'rose', haut: 2950, bas: 9999, granite: true, jour: 2, n: 2, cm: [1, 8], xp: 35 },
  { id: 'gwindel', nom: 'Gwindel', pluriel: 'gwindels', en: 'Gwindel', court: 'gwindel', teinte: 0x8d7a68, eclat: 'changeant', haut: 3150, bas: 9999, granite: true, jour: 1, n: 1, cm: [3, 12], xp: 90 },
];

// Ce que Séraphine sait faire. Le rang est le bit porté (`bj`) : ne pas réordonner.
// `prix` dans l'ordre des minéraux.
export const PIECES = [
  { id: 'bracelet', emoji: '📿', nom: 'Bracelet de cristal de roche', en: 'Rock crystal bracelet', prix: [3, 0, 0, 0], xp: 40, ou: 'au poignet droit' },
  { id: 'montre', emoji: '⌚', nom: 'Montre au cadran fumé', en: 'Smoky-dial watch', prix: [2, 4, 0, 0], xp: 80, ou: 'au poignet gauche' },
  { id: 'pendentif', emoji: '🌸', nom: 'Pendentif de fluorite rose', en: 'Pink fluorite pendant', prix: [3, 0, 3, 0], xp: 120, ou: 'sur la poitrine' },
  { id: 'cape', emoji: '🧥', nom: 'Cape du cristallier', en: 'Crystal hunter’s cape', prix: [5, 8, 4, 0], xp: 200, ou: 'sur les épaules' },
  { id: 'couronne', emoji: '👑', nom: 'Couronne du massif', en: 'Crown of the massif', prix: [9, 6, 6, 2], xp: 400, ou: 'sur la tête' },
];
export const TOUT = (1 << PIECES.length) - 1;
export const RAYON = 14;      // le serveur accepte une récolte à moins de tant de mètres du four
export const DECALAGE = 60000; // Chamonix sur le réseau (net.js setWorldOffset)
export const DELAI = 12_000;  // entre deux récoltes
export const COUPS = 3;       // coups de burin par four

const JOUR = 86_400_000;
export const jourDe = (ms = Date.now()) => Math.floor(ms / JOUR);
export const finDuJour = (ms = Date.now()) => (jourDe(ms) + 1) * JOUR - ms;
// hachage entier (le même partout : ni flottants, ni ordre)
export const alea = (a, b, c = 0) => {
  let s = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  s = Math.imul(s ^ (s >>> 13), 1274126177);
  s = Math.imul(s ^ (s >>> 16), 2246822519);
  return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
};

export const site = (i) => {
  const s = SITES[i];
  return s && { i, x: s[0], z: s[1], y: s[2], cap: s[3], sommet: s[4].replace(/'/g, '’'), versant: s[5], depart: s[6], granite: !!s[7] };
};
const bon = (m, s) => s[2] >= m.haut && s[2] < m.bas && (!m.granite || s[7]);
const deLe = (nom) => (/^Les /.test(nom) ? `des ${nom.slice(4)}` : /^Le /.test(nom) ? `du ${nom.slice(3)}` : /^(La|L’)/.test(nom) ? `de ${nom[0].toLowerCase()}${nom.slice(1)}` : /^(Aiguilles|Grandes |Grands )/.test(nom) ? `des ${nom}` : /^[AEIOUÉÈH]/.test(nom) ? `de l’${nom}` : /^(Pointe|Dent|Tête|Chapelle|Tour|Brèche|Corne|Fourche|Petite|Grande)/.test(nom) ? `de la ${nom}` : `du ${nom}`);
/** « l’Aiguille du Peigne » : le lieu écrit, tel qu'il reste dans le carnet */
export const lieuDe = (i) => { const s = site(i); return s ? `près ${deLe(s.sommet)}, versant ${s.versant}, ${s.y} m` : ''; };

// les deux premiers cristaux du jour et le premier quartz fumé s'ouvrent toujours sous
// une remontée du bourg : une première pièce se gagne en une session
const FACILES = [[['Brévent', 'Planpraz', 'Index'], ['Plan de l’Aiguille', 'Grands Montets']], [['Aiguille du Midi', 'Grands Montets']]];
const cache = new Map();
/** Les fours ouverts ce jour-là : [{ four, mineral, n }], les mêmes chez tous. */
export function foursDuJour(jour) {
  if (cache.has(jour)) return cache.get(jour);
  const out = [], pris = new Set(), parDepart = new Map();
  MINERAUX.forEach((m, k) => {
    if (m.id === 'gwindel' && jour % 2) return; // un jour sur deux
    const rang = SITES.map((s, i) => [alea(i, jour, k + 1), i]).filter(([, i]) => bon(m, SITES[i])).sort((a, b) => a[0] - b[0]);
    let n = 0;
    const essai = (i, serre) => {
      const d = `${k}|${SITES[i][6]}`;
      if (n >= m.jour || pris.has(i) || (parDepart.get(d) ?? 0) >= serre) return false;
      if (out.some((f) => Math.hypot(SITES[f.four][0] - SITES[i][0], SITES[f.four][1] - SITES[i][1]) < 260)) return false;
      pris.add(i); parDepart.set(d, (parDepart.get(d) ?? 0) + 1); n++;
      out.push({ four: i, mineral: k, n: m.n });
      return true;
    };
    for (const noms of FACILES[k] ?? []) rang.some(([, i]) => noms.includes(SITES[i][6]) && essai(i, 1));
    for (const serre of [1, 2, 99]) for (const [, i] of rang) essai(i, serre); // bien répartis : un par départ d'abord
  });
  if (cache.size > 8) cache.clear();
  cache.set(jour, out);
  return out;
}
/** Deux pistes offertes par Séraphine chaque jour : la plus facile et une plus belle. */
export function pistesDuJour(jour) {
  const f = foursDuJour(jour), a = f[jour % 2]; // (les deux faciles, à tour de rôle)
  const b = f.filter((q) => q.mineral > 0).sort((p, q) => alea(p.four, jour, 92) - alea(q.four, jour, 92))[0];
  return [a, b].filter(Boolean).map((q) => q.four);
}

/** cristaux rapportés pour `coups` coups justes sur COUPS : un raté en casse un, jamais tous */
export const recolte = (n, coups) => Math.max(1, n - (COUPS - Math.max(0, Math.min(COUPS, Math.floor(Number(coups) || 0)))));
/** plus belle pointe du four, en cm : le hasard du joueur ce jour-là, et la main qui la sort */
export function tailleDe(mineral, graine, jour, four, coups) {
  const [a, b] = MINERAUX[mineral].cm, r = alea(graine, jour, four + 7) ** 2.3;
  const main = 0.7 + 0.1 * Math.max(0, Math.min(COUPS, Math.floor(Number(coups) || 0)));
  return Math.max(a, Math.round((a + (b - a) * r) * main * 10) / 10);
}
export const graineDe = (texte) => { let s = 7; for (const c of String(texte)) s = (Math.imul(s, 31) + c.charCodeAt(0)) | 0; return s; };

export const manque = (stock, piece) => PIECES[piece].prix.map((p, k) => Math.max(0, p - (stock[k] ?? 0)));
export const peut = (stock, piece) => manque(stock, piece).every((v) => v === 0);
export const enMots = (liste, vide = '') => liste.map((n, k) => (n ? `${n} ${n > 1 ? MINERAUX[k].pluriel : MINERAUX[k].nom.toLowerCase()}` : '')).filter(Boolean).join(', ') || vide;
