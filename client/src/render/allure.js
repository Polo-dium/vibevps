// À GRANDE VITESSE (28/12/2026, boîte noire de Polo en Formule 1 : « 26 images par seconde pleines de saccades », 42 ms
// de calculs par image au palier Élevé). Ce sont les DESSINS qui coûtent (850 à 1 200 par image, tools/banc-cpu.mjs), pas
// les animations. Partie PURE (tools/test-allure.mjs) ; main.js applique.
export const VITE = 14, LENT = 9; // m/s : on entre dans l'allure rapide à 50 km/h, on en sort sous 32
/** allure rapide ? (avec retard : pas de va-et-vient dans les virages) */
export const rapide = (avant, v, conduit) => conduit && v > (avant ? LENT : VITE);
// part de la portée au sol gardée au palier Élevé. Au-delà il y a la ville légère (couronne.js) : raccourcir ne vide rien
export const PORTEE_MIN = 0.5, PORTEE_MIN_VITE = 0.42;
/** portée suivante, relue deux fois par seconde */
export function porteeSuivante(k, { cpuMs, fps, vite }) {
  const bas = vite ? PORTEE_MIN_VITE : PORTEE_MIN;
  if (cpuMs > 14 && fps < 50) return Math.max(bas, k - 0.12);
  if (cpuMs < 9.5 && fps > 54) return Math.min(1, k + 0.04);
  return k < bas ? bas : k;
}
/** petit décor : part de sa distance d'affichage (1 à pied et à portée pleine) */
export const partDecor = (k, vite) => Math.max(0.45, (vite ? 0.7 : 1) * (0.4 + 0.6 * k));
