// RÈGLES DE LA CIRCULATION (22/12/2026, feuille de route « Conduite et circulation ») :
// fonctions PURES lues par lanes.js, carrefours.js et traffic.js. Testé par
// tools/test-circulation.mjs ; effet mesuré par tools/banc-circulation.mjs.

// largeur libre (m) sous laquelle deux voitures ne se croisent pas (2 × 1,85 m + marges)
export const CROISEMENT = 4.4;
const CLASSES = {
  //        m/s        voitures / km de voie   poids au carrefour (on préfère les grands axes)
  ruelle: { v: 4.2, densite: 0.9, poids: 0.25 },
  moyenne: { v: 8, densite: 4, poids: 3 },
  axe: { v: 12, densite: 9, poids: 8 },
  rapide: { v: 18, densite: 9, poids: 9 },
};
// largeur VRAIMENT libre entre les voitures garées, sens unique, classe OSM, voie rapide, nombre de files
export function profilRue(libre, sensUnique, w = 5.5, rapide = false, n = 1) {
  const nom = rapide ? 'rapide' : sensUnique ? (libre < 3.8 || w < 5.5 ? 'ruelle' : w >= 7 ? 'axe' : 'moyenne')
    : libre < 5 || w < 5.5 ? 'ruelle' : w >= 7 && libre >= 6 ? 'axe' : 'moyenne';
  return { nom, ...CLASSES[nom], alterne: !sensUnique && libre < CROISEMENT, n };
}

// FEUX : cycle commun à tous (Date.now), deux phases décalées d'une demi-période
export const CYCLE_FEU = 40; // s : vert 16, orange 3, rouge 21
export const VERT = 0.4, ORANGE = 0.475;
export function feu(phase, ms) {
  const t = ((ms / 1000 / CYCLE_FEU) + phase) % 1;
  return t < VERT ? 'vert' : t < ORANGE ? 'orange' : 'rouge';
}
// l'orange ne se passe que si l'on ne peut plus s'arrêter raisonnablement
export const doitSArreter = (couleur, dist, v) => couleur === 'rouge' ? dist > -1 : couleur === 'orange' && (v * v) / 10 < dist;

// vitesse qui permet encore de s'arrêter (ou de tomber à `v1`) dans `dist` m
export const vitesseSure = (dist, v1 = 0, frein = 4.5) => Math.sqrt(v1 * v1 + 2 * frein * Math.max(0, dist));

// deux trajets dans un carrefour (listes de points [x, z]) se gênent-ils ?
export function trajetsEnConflit(A, B, marge = 2.3) {
  const m2 = marge * marge;
  for (const [x, z] of A) for (const [u, w] of B) if ((x - u) ** 2 + (z - w) ** 2 < m2) return true;
  return false;
}
