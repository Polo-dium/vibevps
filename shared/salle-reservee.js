// LA SALLE D'ARCADE EST RÉSERVÉE (28/12/2026, demande de Polo) : on ne tague ni dessus, ni dedans, ni sur le mur des
// pionniers posé à côté, où sont peints ceux qui ont proposé quelque chose. PUR : même règle pour le client (bombe,
// tampon, tags déjà posés qu'on n'affiche plus) et pour le serveur (POST /tags). Rien n'est jamais effacé de la base.
import { PLAN, REPERE, versPlace } from './bellecour.js';

// Repère LOCAL de la salle (client : ctx.arcadeRepere) : centre à l'origine, x le long de la façade, porte vers +z
export const SALLE = { w: 32, d: 18, h: 13, marge: 1.2 }; // (marge : colonnes, corniches, panneaux)
/** le mur : de x0 à x1 dans le prolongement de la façade, passage de 1,9 m laissé entre la salle et lui */
export const MUR = { x0: 17.9, x1: 24.4, z: 8.55, e: 0.34, h: 3.3 };

export const versLocal = (x, z, { cx, cz, yaw }) => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - cx, dz = z - cz; return [dx * c - dz * s, dx * s + dz * c]; };
/** 'salle' | 'mur' | null, pour un point du repère local (y : hauteur au-dessus du sol de la place) */
export function reserve(lx, y, lz) {
  if (y < -2 || y > SALLE.h) return null; // (les poches sous le sol et le ciel restent libres)
  if (Math.abs(lx) < SALLE.w / 2 + SALLE.marge && Math.abs(lz) < SALLE.d / 2 + SALLE.marge) return 'salle';
  return lx > MUR.x0 - 0.5 && lx < MUR.x1 + 0.5 && Math.abs(lz - MUR.z) < 0.7 && y < MUR.h + 0.8 ? 'mur' : null;
}
/** la même question en coordonnées du monde (vraie ville : le serveur ne connaît qu'elle) */
export function reserveMonde(x, y, z) {
  const [u, v] = versPlace(x, z, REPERE), a = PLAN.arcade; // (salle tournée d'un demi-tour : x local = −u, z local = −v)
  return reserve(a.u - u, y, a.v - v);
}
export const REFUS = {
  salle: '🎨 Pas sur la salle d’arcade, gone : ses murs sont réservés à ceux qui font grandir le jeu.',
  mur: '🎨 Ce mur-là, on le garde pour dire merci. Propose une idée et ton nom y sera !',
};
