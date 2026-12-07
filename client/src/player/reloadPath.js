// RECHARGEMENT AU CHARGEUR — trajet de la main gauche et du chargeur, partagé
// par weapon.js (le chargeur bouge, l'ancien tombe au sol) et arms.js (la
// main le suit). Tout est exprimé dans le repère du PORTE-ARME, à partir du
// relevé du chargeur du modèle (weaponModels.js `bakeMag`, ramené dans ce
// repère par weapon.js : `holder.userData.magPath = { grab, axis }`).
//
// Phase t (0 → 1 sur la durée du rechargement) :
//   0    → 0,14  la main quitte le garde-main et saisit le chargeur
//   0,14 → 0,30  elle l'ARRACHE le long de son axe (il sort du puits)
//   0,30         elle le lâche : il tombe (weapon.js le jette dans le monde)
//   0,30 → 0,50  la main descend à la poche de poitrine (hors champ)
//   0,50 → 0,62  elle remonte avec le plein, aligné sous le puits
//   0,62 → 0,72  elle l'ENFONCE
//   0,72 → 0,78  claque du plat de la main (le chargeur reste en place)
//   0,78 → 1     retour au garde-main
export const MAG_GRAB = 0.14, MAG_DROP = 0.3, MAG_NEW = 0.5, MAG_SEATED = 0.72;

const _a = [0, 0, 0], _b = [0, 0, 0];
const KEYS = [
  // [t, recul le long de l'axe (m), décalage x, y, z]
  [MAG_GRAB, 0, 0, 0, 0],
  [MAG_DROP, 0.2, -0.015, 0, 0],
  [0.4, 0.27, -0.1, -0.12, 0.1],
  [MAG_NEW, 0.25, -0.09, -0.26, 0.14],
  [0.62, 0.13, -0.01, 0, 0.01],
  [MAG_SEATED, 0, 0, 0, 0],
  [0.78, -0.012, 0, 0.004, 0],
];
const ease = (k) => k * k * (3 - 2 * k);
function keyPoint(key, grab, axis, out) {
  const [, s, dx, dy, dz] = key;
  out[0] = grab[0] + axis[0] * s + dx;
  out[1] = grab[1] + axis[1] * s + dy;
  out[2] = grab[2] + axis[2] * s + dz;
  return out;
}

// Position de la main gauche (poing) ; `g` = sa prise de repos sur l'arme
export function magHand(g, path, t, out) {
  const { grab, axis } = path;
  let a, b, t0, t1;
  if (t <= MAG_GRAB) {
    for (let j = 0; j < 3; j++) _a[j] = g[j];
    keyPoint(KEYS[0], grab, axis, _b);
    t0 = 0; t1 = MAG_GRAB;
  } else if (t >= KEYS[KEYS.length - 1][0]) {
    keyPoint(KEYS[KEYS.length - 1], grab, axis, _a);
    for (let j = 0; j < 3; j++) _b[j] = g[j];
    t0 = KEYS[KEYS.length - 1][0]; t1 = 1;
  } else {
    let i = 1;
    while (i < KEYS.length - 1 && t > KEYS[i][0]) i++;
    keyPoint(KEYS[i - 1], grab, axis, _a);
    keyPoint(KEYS[i], grab, axis, _b);
    t0 = KEYS[i - 1][0]; t1 = KEYS[i][0];
  }
  a = _a; b = _b;
  const k = ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
  for (let j = 0; j < 3; j++) out[j] = a[j] + (b[j] - a[j]) * k;
  return out;
}

// Où est le chargeur ? 'in' (dans le puits), 'hand' (porté : décalage =
// main − prise), 'none' (puits vide, la main est partie chercher le plein)
export function magState(t) {
  if (t < MAG_GRAB || t >= MAG_SEATED) return 'in';
  if (t < MAG_DROP || t >= MAG_NEW) return 'hand';
  return 'none';
}
