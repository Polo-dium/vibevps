// Petites fonctions du vol en altitude, PURES (tools/test-vol.mjs).
export const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** le ciel fonce avec l'altitude : rien sous 2 500 m, presque indigo à 15 km */
export const indigo = (y) => lisse(2500, 15500, y) * 0.8;
/** part de la météo d'en bas encore sensible (pluie, brume, gris) : 1 sous les nuages, 0 au-dessus */
export const meteoEnBas = (auDessus) => 1 - Math.max(0, Math.min(1, auDessus || 0));
