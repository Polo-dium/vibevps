// COQUE DES APPAREILS (30/12/2026, demande de Polo : « les avions peuvent se tirer dessus, et les hélicos aussi […] un
// système de dégâts et d'explosion »). Module PUR, lu par le serveur (server/src/coques.js, seul juge entre joueurs) et par
// le client (volumes de tir, exercice aérien, chute de l'épave). Tests : tools/test-coque.mjs.
//  - aux commandes, on ne tire plus sur le pilote mais sur l'APPAREIL ENTIER : sa coque encaisse, le pilote ne perd rien ;
//  - trois étages : 1 il fume, 2 il brûle (commandes molles, et la coque continue de fondre), 3 perdu (il explose et tombe) ;
//  - posé et arrêté, il se répare tout seul.
// Rang = code réseau `vjet` : 0 avion à hélice, 1 Rafale, 2 Tigre, 3 hélicoptère de police.
export const COQUES = [
  { nom: 'avion', max: 60, moteur: [[0, 1.2, -2]] },
  { nom: 'Rafale', max: 100, moteur: [[-0.6, 1.7, 5.6], [0.6, 1.7, 5.6]] },
  { nom: 'Tigre', max: 150, moteur: [[0, 2.7, 0.6]] }, // blindé : il encaisse un missile, pas deux
  { nom: 'hélicoptère de police', max: 100, moteur: [[0, 3.2, 1]] },
];
// ce que retire chaque arme (en points) : canon de bord, roquette ou obus, missile ; une balle ordinaire : un dixième de ses dégâts
export const PEINE = { canon: 7, helice: 5, roquette: 55, missile: 100, obus: 200, balle: (dmg) => Math.max(1, Math.min(55, dmg) * 0.1) };
export const FUME = 0.66, BRULE = 0.35, FEU = 0.022, REPARE = 0.10; // parts ; feu et réparation : part de la coque par seconde
export const etage = (k) => (k <= 0 ? 3 : k <= BRULE ? 2 : k <= FUME ? 1 : 0);

export const creerCoque = (vjet) => { const T = COQUES[vjet] ?? COQUES[0]; return { vjet, max: T.max, n: T.max, e: 0 }; };
export const part = (c) => c.n / c.max;
/** un coup : rend l'étage atteint s'il vient de changer, sinon −1 */
export function frapper(c, points) { if (c.n <= 0) return -1; c.n = Math.max(0, c.n - points); return changer(c); }
/** le temps passe : le feu ronge, l'appareil posé se répare */
export function vieillir(c, dt, pose) { if (c.n <= 0) return -1; if (pose) c.n = Math.min(c.max, c.n + REPARE * c.max * dt); else if (c.e === 2) c.n = Math.max(0, c.n - FEU * c.max * dt); return changer(c); }
function changer(c) { const e = etage(part(c)); if (e === c.e) return -1; c.e = e; return e; }

// ---------- volumes de tir : des boîtes dans le repère de l'appareil (nez en −z, sol à y = 0), [x0, y0, z0, x1, y1, z1]
export const VOLUMES = [
  [[-0.6, 0.5, -2.7, 0.6, 2.1, 2.7], [-3.7, 2.1, -1.3, 3.7, 2.4, 0.3]],
  [[-1.2, 0.8, -7.6, 1.2, 3.0, 7.4], [-5.3, 1.3, -1.5, 5.3, 2.2, 5.6], [-0.3, 3.0, 2.5, 0.3, 5.2, 7.4]],
  [[-0.75, 0.4, -5.0, 0.75, 3.4, 3.2], [-2.7, 0.9, -1.8, 2.7, 1.8, 0.8], [-0.4, 1.6, 3.2, 0.4, 3.5, 7.9]],
  [[-1.2, 0.3, -4.5, 1.2, 3.6, 3.0], [-0.5, 1.8, 3.0, 0.5, 4.1, 8.2]],
];
/** distance d'entrée du rayon (o, d normé, repère de l'appareil) dans son volume élargi de `m` mètres ; Infinity : raté */
export function rayonCoque(vjet, o, d, m = 0) {
  let best = Infinity;
  for (const b of VOLUMES[vjet] ?? VOLUMES[0]) {
    let a = 0, z = Infinity;
    for (let i = 0; i < 3 && a <= z; i++) {
      const lo = b[i] - m, hi = b[i + 3] + m;
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) z = -1; continue; }
      const p = (lo - o[i]) / d[i], q = (hi - o[i]) / d[i]; a = Math.max(a, Math.min(p, q)); z = Math.min(z, Math.max(p, q));
    }
    if (a <= z && a < best) best = a;
  }
  return best;
}
/** distance d'un point (repère de l'appareil) à son volume, 0 dedans */
export function distanceCoque(vjet, p) { let best = Infinity; for (const b of VOLUMES[vjet] ?? VOLUMES[0]) { let s = 0; for (let i = 0; i < 3; i++) { const e = Math.max(b[i] - p[i], 0, p[i] - b[i + 3]); s += e * e; } best = Math.min(best, Math.sqrt(s)); } return best; }
/** marge de tir selon la distance : à 500 m un avion ne fait que quelques pixels sur un téléphone ; aucune de près */
export const marge = (D) => Math.max(0, Math.min(2.2, (D - 15) * 0.006));

// ---------- chute de l'épave : la même chez tous (départ envoyé une fois, message `epave`)
export const creerEpave = (vjet, p, v, feu) => ({ vjet, p: [...p], v: [...v], t: 0, feu: !!feu, w: [0, 0, 0] });
/** avance l'épave et rend dans E.w sa rotation (rad/s, repère de l'appareil) : planée si on l'a quittée intacte, en vrille si elle est abattue */
export function pasEpave(E, dt) {
  E.t += dt; const k = Math.min(1, E.t / 1.5), heli = E.vjet >= 2; E.v[1] -= 9.81 * dt; const f = Math.exp(-(heli ? 0.32 : 0.07) * dt); for (let i = 0; i < 3; i++) { E.v[i] *= f; E.p[i] += E.v[i] * dt; }
  E.w = !E.feu ? [-0.25, 0, 0] : heli ? [-0.2 * k, 2.6 * k, 0.5 * k] : [-0.3 * k, 0, 1.5 * k]; return E;
}
