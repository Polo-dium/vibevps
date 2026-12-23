// BOÎTE DE L'HYPERSPORTIVE (PUR) : sept rapports. Lue par le moteur (audio.js)
// et par le compte-tours (hyperInterieur.js) : l'aiguille et le son disent la
// même chose. k = vitesse 0..1 (÷ VMAX_BOITE), gaz = 0..1.
export const VMAX_BOITE = 53; // m/s où k vaut 1
const R = [0, 0.15, 0.28, 0.42, 0.57, 0.74, 0.92, 1.25];
/** → { rapport 1 à 7, regime 0 (ralenti) à 1 (rupteur) } */
export function boiteHyper(k, gaz = 0) {
  k = Math.max(0, Math.min(1, k));
  let g = 1; while (g < R.length - 1 && k > R[g]) g++;
  const x = Math.min(1, (k - R[g - 1]) / (R[g] - R[g - 1]));
  // la première part du ralenti, les autres retombent à mi-régime ; à l'arrêt,
  // le pied droit fait monter le régime
  const vise = g === 1 ? x : 0.55 + 0.45 * x;
  return { rapport: g, regime: Math.max(vise, k < 0.02 ? Math.max(0, Math.min(1, gaz)) * 0.35 : 0) };
}
/** régime 0..1 → tours par minute affichés */
export const tours = (regime) => 900 + regime * 8100;
