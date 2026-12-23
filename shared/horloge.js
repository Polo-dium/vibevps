// LA MONTRE ET LE CALENDRIER DES PNJ (24/12/2026, demande de Polo) — PUR.
// Heure RÉELLE de Lyon (pas celle du ciel du jeu, qui fait un tour en dix minutes),
// écrite en toutes lettres : la réplique est lue à voix haute.
import { fetesDuJour } from './fetes.js';

const UN = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIX = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
/** 0 à 9999 */
export function enLettres(n, feminin = false) {
  if (n >= 1000) { const m = Math.floor(n / 1000), r = n % 1000; return `${m > 1 ? enLettres(m) + ' ' : ''}mille${r ? ' ' + enLettres(r, feminin) : ''}`; }
  if (n >= 100) { const c = Math.floor(n / 100), r = n % 100; return `${c > 1 ? UN[c] + ' ' : ''}cent${c > 1 && !r ? 's' : ''}${r ? ' ' + enLettres(r, feminin) : ''}`; }
  if (n < 20) return n === 1 && feminin ? 'une' : UN[n];
  const d = Math.floor(n / 10), soixante = d === 7 || d === 9, r = soixante ? n % 10 + 10 : n % 10;
  if (!r) return DIX[d] + (d === 8 ? 's' : '');
  const u = r === 1 && feminin ? 'une' : UN[r];
  return (r === 1 || r === 11) && d < 8 ? `${DIX[d]} et ${u}` : `${DIX[d]}-${u}`;
}
export function heureEnLettres(h, m) {
  const tete = h === 0 ? 'minuit' : h === 12 ? 'midi' : `${enLettres(h, true)} heure${h > 1 ? 's' : ''}`;
  return m ? `${tete} ${enLettres(m, true)}` : tete;
}
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const F = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
/** ce que dit une montre posée à Lyon : { a, mo, j, h, m, js } (js : 0 = dimanche) */
export function aLyon(ms) {
  const p = Object.fromEntries(F.formatToParts(ms).map((x) => [x.type, +x.value]));
  return { a: p.year, mo: p.month, j: p.day, h: p.hour, m: p.minute, js: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() };
}
export const dateEnLettres = (d) => `${JOURS[d.js]} ${d.j === 1 ? 'premier' : enLettres(d.j)} ${MOIS[d.mo - 1]} ${enLettres(d.a)}`;

// Morceau de consigne pour le modèle. À poser APRÈS tout ce qui ne change pas : il
// change chaque minute, rien de ce qui le suit ne pourrait être gardé en cache.
export function consigneHeure(ms, lang = 'fr') {
  const d = aLyon(ms), fetes = fetesDuJour(d);
  if (lang === 'en') {
    const jour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', dateStyle: 'full' }).format(ms);
    return `YOUR WATCH AND CALENDAR: it is exactly ${d.h}:${String(d.m).padStart(2, '0')} in Lyon on ${jour}.${fetes.length ? ` Today: ${fetes.join('; ')}.` : ''}
Give the exact time or date if you are asked; otherwise don't bring them up. The sky in the game goes round in ten minutes: if it doesn't match, your watch is right, and you may joke about it.`;
  }
  return `TA MONTRE ET TON CALENDRIER : il est exactement ${heureEnLettres(d.h, d.m)} à Lyon, nous sommes le ${dateEnLettres(d)}.${fetes.length ? ` Aujourd'hui : ${fetes.join(' ; ')}.` : ''}
Si on te demande l'heure, la date ou le jour, donne-les justes et en toutes lettres (jamais de chiffres : ta réponse est lue à voix haute), à ta façon. Sinon, n'en parle pas. Le ciel du jeu fait un tour en dix minutes : s'il ne colle pas, c'est ta montre qui a raison, et tu peux en rire.`;
}
