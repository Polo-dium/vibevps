// DÉFINITION ADAPTATIVE, le calcul (PUR, tools/test-definition.mjs) : la boucle
// de main.js mesure, ceci décide.
// `cpuMs` : temps processeur d'une image. Bien plus court que l'image entière =
// c'est la carte graphique qui attend, donc les pixels qui coûtent.
export const limiteGpu = (fps, cpuMs) => cpuMs < 0.72 * (1000 / Math.max(1, fps));
// Définition qui tiendrait `vise` i/s (le coût suit le nombre de pixels, donc le
// carré), en un pas de 0,06 à 0,25
export function definitionTenable(actuelle, fps, mini = 0.6, vise = 52) {
  const juste = actuelle * Math.sqrt(Math.max(10, fps) / vise);
  return Math.max(mini, Math.min(actuelle - 0.06, Math.max(actuelle - 0.25, juste)));
}
