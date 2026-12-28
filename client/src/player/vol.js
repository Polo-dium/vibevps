// CE QU'UN AVION SAIT FAIRE (26/12/2026, Polo : « augmenter le plafond, et la vitesse de l'avion jusqu'à Mach 1 ou sa
// réelle vitesse max ? »). Module PUR (tools/test-vol.mjs). Rafale : chiffres publics — 1 390 km/h au ras du sol
// (Mach 1,1), 1 912 km/h en altitude (Mach 1,8), plafond 50 000 pieds. Les trois derniers dixièmes de la manette
// (au-delà de SEC) allument la postcombustion ; sans elle on reste sous le mur du son.
export const RAFALE = { plafond: 15240, sol: 386, haut: 531, sec: 290, SEC: 0.85 }; // m et m/s
export const HELICE = { plafond: 3000 };
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

/** vitesse du son (m/s) selon l'altitude : l'air refroidit jusqu'à 11 km */
export const son = (h) => 340.3 - 0.00407 * borne(h, 0, 11000);
export const mach = (v, h) => v / son(h);
/** vitesse maximale (m/s), postcombustion allumée */
export const pointe = (h) => RAFALE.sol + (RAFALE.haut - RAFALE.sol) * borne(h / 11000, 0, 1);
/** vitesse visée pour une manette donnée (0 à 1) */
export const visee = (gaz, h) => (gaz <= RAFALE.SEC ? (gaz / RAFALE.SEC) * RAFALE.sec : RAFALE.sec + ((gaz - RAFALE.SEC) / (1 - RAFALE.SEC)) * (pointe(h) - RAFALE.sec));
/** poussée (m/s²) : franche au décollage, courte près du mur du son */
export const poussee = (v, gaz) => (gaz > RAFALE.SEC ? 1 : 0.7) * (v < 160 ? 80 : v < 290 ? 80 - ((v - 160) / 130) * 48 : 32);

/** part du manche à tangage et lacet au-delà de 1 000 km/h (12 G) : les commandes de vol bornent la charge à ce que le pilote
 *  encaisse déjà à cette vitesse (chargeG.js) — on vire plus large, on ne s'évanouit pas au premier virage */
export const autorite = (v) => (v > 280 ? 280 / v : 1);

/** pas de déplacement (m) : à Mach 1 une image fait 6 à 13 m, un immeuble en fait 10 */
export const pas = (longueur) => borne(Math.ceil(longueur / 2.6), 1, 8);

// bord du pays : au-delà de 22 km du centre l'avion est prévenu, à 25 km il fait demi-tour tout seul
export const BORD = { dit: 22000, tourne: 25000 };
