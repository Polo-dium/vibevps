// CHARGE DU PILOTE (Rafale) : ce que le virage fait au corps. Module PUR
// (tools/test-charge.mjs) — ni three.js, ni son, ni écran.
//
// Le jeu tourne presque quatre fois plus serré qu'un vrai avion (manche au
// ventre à 790 km/h : 34 G calculés). ECHELLE ramène la manœuvre à ce qu'un
// pilote encaisse : 9,6 G à 790 km/h, 12 au-delà de 1 000, 7 à 540, 5 à 400. On lève le pied ou on
// relâche le manche, exactement comme en vrai.
export const ECHELLE = 3.9, G0 = 9.81;
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

/** charge dans l'axe tête-pieds : pesanteur + manœuvre (haut = part de la verticale
 *  dans le « haut » de l'avion, tangage en rad/s, vitesse en m/s) */
export const chargeG = (haut, tangage, vitesse) => haut + (vitesse * tangage) / (G0 * ECHELLE);

// Tolérance (28/12/2026, Polo : « pas 9 mais 12 ») : rien sous 7,6 G, gris et vue en tunnel vers 9 ou 10,
// voile noir complet à 12, tenus trois secondes.
export const SEUIL = 7.6, NOIR = 11.4, DUREE_EVANOUI = 2.6;

export function creerPilote() {
  return { G: 1, max: 1, sang: 1, rouge: 0, evanoui: 0, effort: 0 };
}

/** une image : `sang` 1 (tout va bien) → 0 (évanoui), `rouge` pour les G négatifs */
export function majPilote(p, dt, g) {
  dt = Math.min(dt, 0.1);
  p.G += (g - p.G) * (1 - Math.exp(-dt / 0.14));
  p.max = Math.max(p.G, p.max);
  const cible = borne(1 - (p.G - SEUIL) / (NOIR - SEUIL), -0.4, 1);
  p.sang += (cible - p.sang) * (1 - Math.exp(-dt / (cible < p.sang ? 1.7 : 1.3)));
  const r = borne((-p.G - 3) / 5, 0, 1);
  p.rouge += (r - p.rouge) * (1 - Math.exp(-dt / (r > p.rouge ? 1.5 : 0.9)));
  if (p.evanoui > 0) { p.evanoui = Math.max(0, p.evanoui - dt); p.sang = Math.min(p.sang, 0.02); if (!p.evanoui) p.sang = 0.05; }
  else if (p.sang <= 0) { p.sang = 0; p.evanoui = DUREE_EVANOUI; }
  // essoufflement : vient en une seconde, met huit secondes à passer
  const e = borne((Math.abs(p.G) - 1.6) / 6.4, 0, 1);
  p.effort += (e - p.effort) * (1 - Math.exp(-dt / (e > p.effort ? 0.9 : 8)));
  return p;
}

/** voile devant les yeux : `gris` (couleurs qui partent), `rayon` du tunnel (0 à 1,
 *  1 = rien), `noir` au centre */
export function voile(p) {
  const v = 1 - p.sang;
  return { gris: borne(v / 0.45, 0, 1), rayon: borne(1.25 - v * 1.3, 0, 1), noir: p.evanoui > 0 ? 1 : borne((v - 0.72) / 0.28, 0, 1), rouge: p.rouge };
}

// RESPIRATION dans le masque : une inspiration, une expiration, une pause ; de 4,6 s
// au calme à 1,5 s dans l'effort. Évanoui : plus rien, puis une grande goulée d'air.
export function creerSouffle() { return { t: 1.2, tour: 'inspire' }; }
export function majSouffle(s, dt, p) {
  if (p.evanoui > 0) { s.t = 0.05; s.tour = 'inspire'; s.goulee = true; return null; }
  s.t -= dt;
  if (s.t > 0) return null;
  const e = s.goulee ? 1 : p.effort, periode = 4.6 - 3.1 * e, quoi = s.tour, inspire = quoi === 'inspire';
  s.t = periode * (inspire ? 0.42 : 0.58);
  s.tour = inspire ? 'expire' : 'inspire';
  if (!inspire) s.goulee = false;
  // (vitesse : la prise tient dans le temps qui lui reste)
  return { quoi, force: 0.25 + 0.75 * e, place: s.t };
}
