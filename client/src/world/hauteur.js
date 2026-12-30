// Petites fonctions du vol en altitude, PURES (tools/test-vol.mjs).
export const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** le ciel fonce avec l'altitude : rien sous 2 500 m, presque indigo à 15 km */
export const indigo = (y) => lisse(2500, 15500, y) * 0.8;
/** part de la météo d'en bas encore sensible (pluie, brume, gris) : 1 sous les nuages, 0 au-dessus */
export const meteoEnBas = (auDessus) => 1 - Math.max(0, Math.min(1, auDessus || 0));
/** COMBIEN DE NUAGES PAR BEAU TEMPS (30/12/2026, Polo : « j'ai l'impression qu'il y a tout le temps des nuages ») : le ciel change toutes les
 *  neuf minutes, le même pour tous et dans tous les mondes ; un ciel sur deux est vide, un tiers porte quelques cumulus. PUR */
export function cielDuMoment(ms = globalThis.__ciel ?? Date.now()) {
  const L = 540000, n = Math.floor(ms / L), u = (ms - n * L) / L, tire = (i) => { let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = ((h ^ (h >>> 13)) >>> 0) / 4294967296; return h < 0.5 ? 0 : h < 0.85 ? 0.12 + (h - 0.5) * 0.3 : 0.33; };
  const a = tire(n - 1), b = tire(n), k = lisse(0, 0.16, u); return a + (b - a) * k; // (une minute et demie pour passer de l'un à l'autre)
}
