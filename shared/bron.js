// L'AÉRODROME DE LYON-BRON (26/12/2026) : repères communs, PURS (tools/test-bron.mjs). Coordonnées de Lyon (origine
// Bellecour, x = est, z = sud). u = le long de la piste (vers le sud-sud-est), v = en travers (vers l'est).
export const O = [8487.6, 2624.8], AXE = [0.28441, 0.95870], Y = 30; // début de la piste au nord ; sol plat (198 m NGF)
export const monde = (u, v) => [O[0] + AXE[0] * u + AXE[1] * v, O[1] + AXE[1] * u - AXE[0] * v];
export const local = (x, z) => { const a = x - O[0], b = z - O[1]; return [a * AXE[0] + b * AXE[1], a * AXE[1] - b * AXE[0]]; };
export const PISTE = { L: 1738.7, l: 45, t16: 206, t34: 1419 }; // longueur, largeur, seuils décalés
export const CAP = { 16: Math.atan2(-AXE[0], -AXE[1]), 34: Math.atan2(AXE[0], AXE[1]), est: Math.atan2(-AXE[1], AXE[0]) }; // cap du jeu : avant = (−sin, −cos)
// le terrain aplani, et ce qu'on parcourt à pied (clôture)
export const CHAMP = { u0: -560, u1: 1880, v0: -640, v1: 190 }, FONDU = 280, CLOTURE = { u0: -80, u1: 1800, v0: -500, v1: 120 };
const hors = (C, u, v) => Math.hypot(Math.max(0, C.u0 - u, u - C.u1), Math.max(0, C.v0 - v, v - C.v1));
/** 1 sur le terrain, 0 au-delà du fondu */
export const champ = (x, z) => { if (x < 7300 || x > 9900 || z < 1500 || z > 5100) return 0; const d = hors(CHAMP, ...local(x, z)); if (d >= FONDU) return 0; const t = 1 - d / FONDU; return t * t * (3 - 2 * t); };
export const dansCloture = (x, z) => hors(CLOTURE, ...local(x, z)) === 0;
/** ramène un piéton dans la clôture ; null s'il n'est pas dans les parages */
export function borner(x, z) {
  const [u, v] = local(x, z); if (hors(CLOTURE, u, v) > 420) return null;
  return monde(Math.max(CLOTURE.u0, Math.min(CLOTURE.u1, u)), Math.max(CLOTURE.v0, Math.min(CLOTURE.v1, v)));
}
// places de parking (sur les vraies aires, devant l'aérogare) : nez vers la piste
export const PLACES = { arrivee: [8357, 3409], 'plane-0': [8377, 3353], 'plane-1': [8381, 3387], 'plane-2': [8390, 3418], mirage: [8397, 3449], tigre: [8369, 3439], police: [8402, 3500], 'police-ronde': [8418, 3530], char: [8385, 3468], rc: [8363, 3372], navette: [8349, 3421], tour: [8306, 3156] };
