// « LA DERNIÈRE GRAINE DE LA SAÔNE » (31/12/2026) — la quête du val des Veilleurs, PURE : étapes, ce qu'on affiche,
// où l'on revient quand on tombe, ce qu'on garde. Le jeu (client/src/world/foret/jeu.js) ne fait que l'appliquer.
import { DEPART, SEUIL, CLAIRIERE, LAC, PASSE, fenteZ, FENTE, PLANTE, ANTRE, SOURCE, JARDINS } from './foret-plan.js';

export const E = { SUIVRE: 0, PARLER: 1, BONDIR: 2, CHANTER: 3, ENTRER: 4, CRISTAUX: 5, MARCHEURS: 6, GARDIEN: 7, GRAINE: 8, PLONGER: 9, PASSE: 10, FUIR: 11, RENDRE: 12, FINIE: 13 };
export const ACTES = [
  ['La forêt', E.SUIVRE], ['La Fente', E.BONDIR], ['Le cercle qui chante', E.CHANTER], ['La grotte des Échos', E.ENTRER], ['Sous l’eau', E.PLONGER], ['Le retour', E.FUIR],
];
/** titre et consigne de chaque étape (l'interface est traduite à la volée, i18n.js) */
export const TEXTES = [
  ['Suis l’Oreille-de-lune', 'Elle connaît le chemin. Reste près de la rivière.'],
  ['Fais un pacte avec le Veilleur', 'Quand il charge, ne bouge plus du tout. Puis parle-lui.'],
  ['Saute la Fente sur son dos', 'Trop large à pied. Galope droit dessus, puis SAUT au bord.'],
  ['Trouve le cercle qui chante', 'Quatre pierres levées, à l’est. Écoute leur air, puis rejoue-le.'],
  ['Trouve la grotte des Échos', 'Suis les lucioles, à l’ouest. Une plante aux crocs garde l’entrée : esquive son jet, puis frappe.'],
  ['Réveille les trois cristaux', 'Lève les yeux et tire dessus : la salle s’éclaire, les racines s’écartent.'],
  ['Avance dans le boyau', 'Le passage continue vers l’ouest. Quelque chose y râle.'],
  ['Tiens-toi devant le gardien', 'Ne tire pas. Ne bouge pas. Attends qu’il te parle.'],
  ['Prends la graine', 'Elle brille au fond de l’antre.'],
  ['Traverse la cascade et plonge', 'Au bout de la langue de pierre, le lac.'],
  ['Trouve la passe noyée', 'Au fond du lac, côté sud. Suis les bulles : il y a de l’air au milieu.'],
  ['La forêt se referme : fuis !', 'Ton Veilleur t’attend. Galope au sud, saute la Fente, rejoins les lanternes.'],
  ['Emporte la graine à Lyon', 'Franchis l’arbre aux lanternes.'],
  ['La forêt te connaît', 'Reviens quand tu veux. Les éclats et les jardins t’attendent encore.'],
];
export const neuve = () => ({ v: 1, e: 0, ecl: 0, plu: 0, arme: 0, cri: 0, graine: 0, n: 0, r: 0, libre: 0 });
export const lire = (s) => { try { const q = JSON.parse(s); return q?.v === 1 ? { ...neuve(), ...q, e: Math.min(E.FINIE, Math.max(0, q.e | 0)) } : neuve(); } catch { return neuve(); } };
export const bits = (n) => ((n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1));

/** où l'on revient (chute, noyade, morsure, retour au jeu) selon l'étape : { x, z, cap } en repère du val */
export function reprise(e) {
  if (e <= E.PARLER) return { x: DEPART.x, z: DEPART.z, cap: 0 };
  if (e === E.BONDIR) return { x: -30, z: 98, cap: 0 };
  if (e === E.CHANTER) return { x: -20, z: 8, cap: -0.8 };
  if (e === E.ENTRER) return { x: -24, z: -68, cap: 0 };
  if (e === E.CRISTAUX) return { x: PLANTE.x, z: -112, cap: 0 };
  if (e === E.MARCHEURS) return { x: -50, z: -135, cap: Math.PI / 2 };
  if (e <= E.PLONGER) return { x: -78, z: -122.5, cap: Math.PI / 2 };
  if (e === E.PASSE) return { x: -137, z: -133, cap: Math.PI / 2 };
  if (e === E.FUIR) return { x: SOURCE.x + 20, z: SOURCE.z + 2, cap: Math.PI };
  return { x: DEPART.x, z: DEPART.z, cap: Math.PI };
}
/** LIBÉRÉ DES ZOMBIES : la quête finie, l'invasion de Lyon n'existe plus pour ce joueur (elle était dans sa tête) */
export const gueri = (s) => lire(s).libre === 1;
/** étape gardée au passage d'une partie à l'autre : on ne reprend pas au milieu de la fuite, ni sans arme dans la grotte */
export const gardee = (e) => (e === E.PASSE || e === E.GRAINE ? E.GRAINE : e);
/** le Veilleur du pacte n'est pas dans la grotte : il attend dehors, puis à la Source */
export const attend = (e) => (e <= E.BONDIR ? { x: -30, z: 104 } : e === E.CHANTER ? { x: -14, z: 12 } : e < E.PASSE ? { x: -8, z: -72 } : { x: SOURCE.x + 25, z: SOURCE.z + 6 });

/** passage d'une étape à la suivante quand elle ne tient qu'à la position (le reste vient du jeu) */
export function parPosition(e, x, z) {
  if (e === E.SUIVRE) return Math.hypot(x + 30, z - 104) < 20;
  if (e === E.BONDIR) return z < fenteZ(x) - FENTE.demi - 2.5;
  if (e === E.ENTRER) return z < -114 && Math.hypot(x + 24, z + 126) < 16;
  if (e === E.PASSE) return Math.hypot(x - SOURCE.x, z - SOURCE.z) < SOURCE.r - 2.5;
  if (e === E.FUIR) return Math.hypot(x - SEUIL.x, z - SEUIL.z) < 13;
  return false;
}
/** L'AIR DE ZÉPHYRIN : trois tours, de plus en plus longs (rang des pierres) */
export const AIR = [0, 2, 1, 3, 2], TOURS = [3, 4, 5];
/** on frappe la pierre `i` : { tour, note } → le nouvel état, et ce qui vient de se passer */
export function chanter(S, i) {
  if (AIR[S.note] !== i) return { tour: S.tour, note: 0, fait: 'faux' };
  if (S.note + 1 < TOURS[S.tour]) return { tour: S.tour, note: S.note + 1, fait: 'juste' };
  return S.tour + 1 < TOURS.length ? { tour: S.tour + 1, note: 0, fait: 'tour' } : { tour: S.tour, note: 0, fait: 'fini' };
}
/** où mènent les lucioles : le prochain point du chemin, [x, z] ou null */
const RETOUR = [[-120, -30], [-100, -4], [-88, 26], [-84, 66], [-60, 108], [-26, 122], [-12, 138], [-8, 155], [-6, 190], [SEUIL.x, SEUIL.z]];
export function cap(e, x, z) {
  if (e === E.BONDIR) return [x * 0.6 - 12, 0]; if (e === E.CHANTER) return [CLAIRIERE.x, CLAIRIERE.z];
  if (e === E.ENTRER) return z < -108 ? [-24, -126] : [PLANTE.x, PLANTE.z + 3];
  if (e === E.PASSE) { for (const [a, b] of PASSE) if (z < b - 1.5) return [a, b]; return [SOURCE.x, SOURCE.z]; }
  if (e === E.PLONGER) return [LAC.x, LAC.z];
  if (e >= E.FUIR && e < E.FINIE) { let k = 0, m = 1e9; RETOUR.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - z); if (d < m) { m = d; k = i; } }); return RETOUR[Math.min(RETOUR.length - 1, k + (m < 22 ? 1 : 0))]; }
  return null;
}
/** LA BRUME QUI REFERME LA FORÊT : rayon autour de la Source ; elle ne laisse jamais plus de 62 m d'avance */
export const BRUME = { x: SOURCE.x - 8, z: SOURCE.z - 14, depart: 6, vitesse: 8.6, laisse: 62, sursis: 7 };
export function avancerBrume(R, dt, dist, t) { if (t < BRUME.sursis) return R; return Math.max(R + BRUME.vitesse * dt, Math.min(R + 26 * dt, dist - BRUME.laisse)); }
/** vitesse du Veilleur monté : les plumes des jardins le rendent plus rapide */
export const galop = (plumes) => 14.5 + 1.5 * bits(plumes);
export const BOND = 12.8, GRAVITE = 17;
export { ANTRE, JARDINS };
