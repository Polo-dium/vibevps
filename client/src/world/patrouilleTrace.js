// Patrouille de deux Rafale : horaire, tracés et retard du son (PUR, sans three.js ; patrouille.js)
export const JOUR = 600000, G = 9.81, SON = 340;
export const RONDE = { r: 700, v: 115, alt: 320, tours: 2, phase: 0.35, duree: 110 }, FOND = { v: 400, alt: 150, long: 3200 };
/** ronde en cours ? secondes depuis son début, sinon null. Écarts : 3 jours, puis 4, puis 3… */
export function rondeA(ms) {
  const n = Math.floor(ms / JOUR), k = ((n % 7) + 7) % 7; if (k !== 0 && k !== 3) return null;
  const s = (ms - (n + RONDE.phase) * JOUR) / 1000; return s >= 0 && s < RONDE.duree ? s : null;
}
/** ronde : ils arrivent de l'est, tournent autour de Bellecour, repartent vers l'est. → [x, y, z, cap, inclinaison] */
export function poseRonde(s, out = []) {
  const { r, v, alt } = RONDE, tour = (2 * Math.PI * r * RONDE.tours) / v, avant = (RONDE.duree - tour) / 2, bank = Math.atan((v * v) / (r * G)), doux = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  // droite tangente (vers l'ouest, au nord du cercle), cercle par la gauche, droite tangente (la même, prolongée vers l'ouest)
  let x, z, cap, inc;
  if (s < avant) { x = (avant - s) * v; z = -r; cap = Math.PI / 2; inc = bank * doux((s - avant) / 3 + 1); }
  else if (s < avant + tour) { const a = ((s - avant) * v) / r; x = -Math.sin(a) * r; z = -Math.cos(a) * r; cap = Math.PI / 2 + a; inc = bank; }
  else { x = -(s - avant - tour) * v; z = -r; cap = Math.PI / 2; inc = bank * doux(1 - (s - avant - tour) / 3); }
  out[0] = x; out[1] = alt; out[2] = z; out[3] = cap; out[4] = inc; return out;
}
/** passage à fond : le long de la Presqu'île ; sens = 1 vers le nord, −1 vers le sud ; il monte en chandelle à la fin */
export function poseFond(s, sens, out = []) {
  const d = s * FOND.v - FOND.long, m = Math.max(0, d - 1500); out[0] = 40; out[1] = FOND.alt + (m * m) / 5200; out[2] = -sens * d; out[3] = sens > 0 ? 0 : Math.PI; out[4] = 0; out[5] = Math.atan(m / 2600); return out;
}
/** ce qu'on ENTEND à l'instant t : l'instant d'émission le plus récent dont le son est arrivé (null : rien encore) */
export function emission(pose, t, ox, oy, oz, tmin = 0) {
  const P = []; for (let e = t; e > Math.max(tmin, t - 30); e -= 0.05) { pose(e, P); const d = Math.hypot(P[0] - ox, P[1] - oy, P[2] - oz); if (e + d / SON <= t) return { e, d, p: P }; }
  return null;
}
/** volume du passage (28/12/2026, Polo : « un grondement léger, sauf quand ils sont vraiment proches ») : un fond discret
 *  au loin, qui ne monte vraiment qu'à moins de ~600 m */
export function volumeSurvol(d, fond = false) {
  if (fond) return Math.min(1, 900 / (d + 260)); // la réponse du Roi, elle, doit faire peur
  const pres = Math.max(0, Math.min(1, (620 - d) / 400)); return 0.1 * Math.min(1, 900 / Math.max(300, d)) + 0.5 * pres * pres * (3 - 2 * pres);
}
