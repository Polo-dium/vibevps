// CE QUE LES AUTRES VOIENT DE NOS MAINS (29/12/2026, demande de Polo : « que les autres voient les mouvements des armes et le
// projecteur de l'hélicoptère »). PUR, commun au client et au serveur (tools/test-gestes-reseau.mjs).
// GESTE : un petit entier `ge`, envoyé tant que le geste dure ; il ne change qu'au début et à la fin, le mouvement se joue
// chez celui qui regarde (world/gestesDistants.js). 3 bits de genre, 7 bits de détail, 2 bits de numéro (deux coups
// identiques à la suite sont deux gestes).
export const RECHARGE = 1, INSPECTE = 2, COUP = 3, TOUR = 4;
//   RECHARGE, INSPECTE : durée en dixièmes de seconde · COUP : rang du coup (melee.js), + 32 = main gauche · TOUR : rang ci-dessous
// tours de couteau (jeuCouteau.js) : ne jamais réordonner, ajouter en FIN
export const TOURS_RESEAU = { couteau: ['index', 'lance', 'inverse'], papillon: ['ouvre', 'flip', 'double', 'index', 'lance'], karambit: ['tour', 'helice', 'allerRetour'] };
export const codeGeste = (genre, detail, n) => (genre & 7) | (Math.max(0, Math.min(127, Math.round(detail))) << 3) | ((n & 3) << 10);
export const lireGeste = (c) => ({ genre: c & 7, detail: (c >> 3) & 127, n: (c >> 10) & 3 });
export const geValide = (v) => { const c = Math.floor(Number(v) || 0); return c > 0 && c < 4096 && (c & 7) >= RECHARGE && (c & 7) <= TOUR ? c : 0; };

// PROJECTEUR de l'hélicoptère de police, dans le champ `vc` (teinte des voitures, libre en vol) : allumé, sirène, direction
const TAU = Math.PI * 2;
export function codePhare(on, sirene, d) {
  const cap = Math.round(((Math.atan2(d.x, d.z) + TAU) % TAU) / TAU * 1024) & 1023, site = Math.max(0, Math.min(511, Math.round((Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI + 0.5) * 511)));
  return (on ? 1 : 0) | (sirene ? 2 : 0) | (cap << 2) | (site << 12);
}
export function lirePhare(c, out = { x: 0, y: 0, z: 0 }) {
  const a = ((c >> 2) & 1023) / 1024 * TAU, s = (((c >> 12) & 511) / 511 - 0.5) * Math.PI, k = Math.cos(s);
  out.x = Math.sin(a) * k; out.y = Math.sin(s); out.z = Math.cos(a) * k; return { on: !!(c & 1), sirene: !!(c & 2), d: out };
}
