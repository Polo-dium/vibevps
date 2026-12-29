// CRISTAUX SERTIS SUR LES LAMES (28/12/2026, demande de Polo : « faire incruster les cristaux qu'on a chopés à Chamonix
// sur ces armes blanches »). Règles PURES, communes au client et au serveur (tools/test-sertissage.mjs). Une pierre par
// lame, une seule à la fois ; c'est une parure, jamais un avantage. Le serveur débite le stock (server/src/cristaux.js).
import { MINERAUX } from './cristaux.js';

// L'ORDRE EST UN CODE (base et réseau) : ajouter en FIN.
export const LAMES = [
  { id: 'couteau', nom: 'Le couteau droit', en: 'The straight knife', emoji: '🔪' },
  { id: 'papillon', nom: 'Le couteau papillon', en: 'The butterfly knife', emoji: '🦋' },
  { id: 'karambit', nom: 'Le karambit', en: 'The karambit', emoji: '🪝' },
  { id: 'epee', nom: 'L’épée', en: 'The sword', emoji: '🗡️' },
  { id: 'dagues', nom: 'Les deux dagues', en: 'The twin daggers', emoji: '⚔️' },
];
export const PRIX = 1; // cristal par lame
export const XP = 30;  // la première fois qu'une lame est sertie
const BASE = 6; // 0 : rien, sinon minéral + 1 (une place d'avance : cinq minéraux au plus)
export const rangLame = (id) => LAMES.findIndex((l) => l.id === id);
/** [minéral ou −1 par lame] ↔ un entier, 0 = aucune pierre (le champ `st` du réseau) */
export const coder = (P) => P.reduceRight((s, m, i) => (i < LAMES.length ? s * BASE + (m >= 0 && m < MINERAUX.length ? m + 1 : 0) : s), 0);
export function decoder(st) {
  let n = Math.floor(Number(st)); if (!(n > 0 && n < BASE ** LAMES.length)) n = 0;
  return LAMES.map(() => { const d = n % BASE; n = Math.floor(n / BASE); return d && d <= MINERAUX.length ? d - 1 : -1; });
}
/** la pierre portée par cette arme, ou −1 */
export const pierreDe = (st, id) => { const i = rangLame(id); return i < 0 ? -1 : decoder(st)[i]; };
