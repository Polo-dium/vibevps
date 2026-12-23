// GESTES DE RECHARGEMENT PROPRES À UNE ARME (23/12/2026, retours de Polo) —
// module PUR, lu par weapon.js (l'arme, la pompe, la roquette) et arms.js (la
// main gauche qui les tient). Tout est dans le repère du porte-arme.

const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---- FUSIL À POMPE : la main gauche ramène le fût vers elle puis le repousse.
// t = secondes depuis le coup ; le geste tient dans la cadence de l'arme.
export const POMPE = { attente: 0.2, course: 0.09, duree: 0.46, douille: 0.13 };
export function pompeRecul(t) { // 0 (devant) → 1 (en arrière) → 0
  const u = t - POMPE.attente;
  if (u <= 0 || u >= POMPE.duree) return 0;
  return u < 0.19 ? sm(0, 0.14, u) : 1 - sm(0.23, 0.44, u);
}

// ---- LANCE-ROQUETTES, chargé par la BOUCHE : le tube se lève devant soi, la
// main gauche apporte une roquette, l'enfile, la verrouille, reprend sa poignée.
// COL = le col de la roquette en place (c'est là que la main la tient).
export const COL = [0.02, 0.06, -0.605];
const CLES = [ // [phase, x, y, recul vers l'avant du tube]
  [0.2, -0.34, -0.24, -0.5],  // à la ceinture, hors champ
  [0.38, -0.09, 0.0, 0.24],   // devant la bouche
  [0.46, 0, 0, 0.2],          // dans l'axe
  [0.68, 0, 0, 0],            // enfoncée
  [0.76, 0, 0, 0],            // verrouillée
];
export const ROQ = { prise: 0.2, enfile: 0.46, calee: 0.68, lache: 0.76, fin: 0.95 };
const _t = { pitch: 0, x: 0, y: 0, z: 0, ry: 0 };
export function tubeLeve(p) { // pose du tube levé (décalages du porte-arme)
  const k = sm(0, 0.17, p) * (1 - sm(0.82, 1, p));
  const d = Math.sin(Math.min(1, Math.max(0, (p - ROQ.enfile) / (ROQ.calee - ROQ.enfile))) * Math.PI); // il s'enfonce un peu sous la poussée
  _t.pitch = 1.14 * k; _t.x = -0.2 * k; _t.y = -(0.42 + 0.014 * d + 0.11 * sm(0.26, 0.42, p) * (1 - sm(0.46, 0.68, p))) * k; // (plus bas quand la roquette est au plus haut)
   _t.z = 0.09 * k; _t.ry = -0.1 * k;
  return _t;
}
export const roquetteVisible = (p) => p < 0 || p >= ROQ.prise;
export function roquetteEcart(p, out) { // décalage de la roquette par rapport à sa place
  if (p < 0 || p >= ROQ.calee) { out[0] = out[1] = out[2] = 0; return out; }
  let i = 1;
  while (i < CLES.length - 1 && p > CLES[i][0]) i++;
  const a = CLES[i - 1], b = CLES[i], k = sm(a[0], b[0], p);
  out[0] = a[1] + (b[1] - a[1]) * k;
  out[1] = a[2] + (b[2] - a[2]) * k;
  out[2] = -(a[3] + (b[3] - a[3]) * k);
  return out;
}
// Prise de la main gauche pendant le geste, d'après sa prise de repos `g`
const _e = [0, 0, 0];
const prise = { pos: [0, 0, 0], rot: null, tient: { axe: [0, 0, 0], dos: [0, 0, 0], pose: 'manche', libre: true } };
export function mainRoquette(g, p) {
  roquetteEcart(Math.max(p, ROQ.prise), _e);
  // 1 = sur la roquette, 0 = sur la poignée
  const w = p < ROQ.prise ? sm(0, ROQ.prise, p) : 1 - sm(ROQ.lache, ROQ.fin, p);
  const t = prise.tient;
  prise.rot = g.rot;
  for (let j = 0; j < 3; j++) {
    prise.pos[j] = g.pos[j] + (COL[j] + _e[j] - g.pos[j]) * w;
    t.axe[j] = g.tient.axe[j] * (1 - w) + (j === 2 ? -1 : 0) * w;
    t.dos[j] = g.tient.dos[j];
  }
  t.pose = w > 0.5 ? 'manche' : 'poignee';
  return prise;
}
