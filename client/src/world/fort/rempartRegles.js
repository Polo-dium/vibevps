// ACTE I, « LE DERNIER REMPART » : règles et minutage (25/12/2026). PUR, sans three.js ni DOM
// (tools/test-rempart.mjs). Tout est inventé : engins, bouclier, tir ; interaction d'arcade, rien de réel.
import { CZ, YA, RADOME, YR } from './plan.js';

// --- LA PORTE : neuf habitants montent par le chemin, les marcheurs sortent des bois ----------------------
export const HABITANTS = 9;
export const CHEMINS = { // jusqu'au portail, puis dans le poste de garde
  sud: [[-350, -174], [-366, -205], [-384, -236], [-389, -256], [-380, CZ], [-366, CZ]],
  nord: [[-424, -327], [-414, -298], [-399, -272], [-389, -263], [-380, CZ], [-366, CZ]],
};
/** où chacun s'arrête, à l'abri : le long du mur nord du poste de garde */
export const abri = (i) => [-338.6 + i * 1.7, CZ - 3.7 + (i % 2) * 0.75];
export const VAGUES = [
  { chemins: ['sud', 'sud', 'sud'], marcheurs: 7, coureurs: 1, gros: 0, cadence: 2.6 },
  { chemins: ['nord', 'nord', 'nord'], marcheurs: 9, coureurs: 3, gros: 0, cadence: 2.1 },
  { chemins: ['sud', 'nord', 'sud'], marcheurs: 10, coureurs: 4, gros: 1, cadence: 1.8 },
];
// fléchettes pour l'endormir (une à la tête compte double), allure en m/s, taille
export const GENRES = {
  marcheur: { flechettes: 2, v: 2.0, taille: 1 }, coureur: { flechettes: 1, v: 3.7, taille: 0.96 }, gros: { flechettes: 9, v: 1.6, taille: 1.3 },
};
export const V_HABITANT = 2.5, TOUCHE = 1.05; // m
/** genre du n-ième marcheur d'une vague : les coureurs au milieu, le gros vers la fin */
export function genreDe(v, n) {
  const total = v.marcheurs + v.coureurs + v.gros;
  if (v.gros && n === total - 4) return 'gros';
  return v.coureurs && n % Math.max(2, Math.floor(total / v.coureurs)) === 1 && Math.floor(n / Math.max(2, Math.floor(total / v.coureurs))) < v.coureurs ? 'coureur' : 'marcheur';
}

// --- LE CIEL : les engins du Couvre-Feu filent vers Lyon, vus du balcon de la boule --------------------------
export const LYON = [2559, 170, 8968], CLOCHE = { r: 3000, plat: 0.4, coups: 3 }; // au 3e coup la salve est à refaire
export const POSTE = [RADOME.x + Math.cos(1.25) * 13.2, YR, RADOME.z + Math.sin(1.25) * 13.2];
export const SALVES = [{ n: 4, ecart: 4.2, vol: 19 }, { n: 6, ecart: 3.3, vol: 17 }, { n: 8, ecart: 2.6, vol: 15.5 }];
export const TIR = { vol: 2.3, verrou: 0.32, cone: 0.05, coneTactile: 0.075, repos: 0.55 }; // s, s, rad, rad, s
const h = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** le i-ème engin d'une salve : départ, sommet de la courbe, arrivée, instant de départ, durée */
export function menace(salve, i) {
  const S = SALVES[salve], k = salve * 17 + i, cote = (i + salve) % 3; // de l'ouest, de l'est, ou de face, très haut
  const a = cote === 0 ? [-5200 - 900 * h(k), 1500 + 700 * h(k + 40), 3300 + 1900 * h(k + 80)] : cote === 1 ? [8300 + 900 * h(k), 1700 + 600 * h(k + 40), 3000 + 1700 * h(k + 80)] : [-600 + 3600 * h(k), 4300 + 700 * h(k + 40), 6200 + 900 * h(k + 80)];
  const b = [LYON[0] + (h(k + 7) - 0.5) * 1700, LYON[1] + 1080, LYON[2] + (h(k + 13) - 0.5) * 1400];
  return { a, b, c: [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + (cote === 2 ? 100 : 1300), (a[2] + b[2]) / 2], t0: i * S.ecart, T: S.vol * (0.94 + 0.12 * h(k + 3)) };
}
export function placeMenace(m, t, out = []) { // t en secondes depuis son départ
  const u = Math.max(0, Math.min(1, t / m.T)), v = 1 - u; for (let i = 0; i < 3; i++) out[i] = v * v * m.a[i] + 2 * u * v * m.c[i] + u * u * m.b[i]; return out;
}
/** peut-on encore l'arrêter à cet instant ? */
export const rattrapable = (m, t) => t > 0.4 && t + TIR.vol < m.T;
/** heure du ciel (0 à 1, la nuit commence à 0,5) : le soir tombe pendant qu'on tient le portail */
export const HEURES = { portail: 0.43, vagues: [0.44, 0.453, 0.465], ciel: 0.7, veille: 0.955, aube: 1.045 };
export const ENTREE = [-331.5, YA, CZ - 0.6]; // où l'on reprend ses esprits si l'on tombe
