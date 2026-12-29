// L'ÉQUIPAGE DES HÉLICOPTÈRES (29/12/2026, demande de Polo : un tireur dans le Tigre, un copilote avec son projecteur et deux
// passagers aux portes ouvertes de l'hélicoptère de police). PUR, commun au client et au serveur (tools/test-equipage.mjs).
// Repère de l'appareil : nez en −z, x > 0 à droite, mètres. Le pilote n'a pas de siège ici : c'est lui qui porte l'appareil.
//   role : 'tireur' (tient le canon) | 'copilote' (deuxième projecteur) | 'porte' (debout dans la soute, son arme en main)
export const TIGRE = 2, POLICE = 3; // `vjet` sur le réseau
// Ne jamais réordonner : le rang est le code réseau
export const SIEGES = {
  // dans le vrai Tigre, le pilote est devant et le tireur derrière lui, plus haut
  [TIGRE]: [{ role: 'tireur', nom: 'tireur', oeil: [0, 2.62, -1.45] }],
  [POLICE]: [
    { role: 'copilote', nom: 'copilote', oeil: [-0.56, 2.28, -2.93] },
    { role: 'porte', nom: 'porte gauche', cote: -1, pied: [-0.5, 1.34, -1.18] },
    { role: 'porte', nom: 'porte droite', cote: 1, pied: [0.5, 1.34, -1.18] },
  ],
};
export const roleDe = (vjet, s) => SIEGES[vjet]?.[s]?.role ?? null;
export const MONTER = 16; // m : au-delà, le serveur refuse
/** la soute : où l'on peut se déplacer (les pieds), d'une porte à l'autre, entre les deux rangs de sièges */
export const SOUTE = { x: 0.6, z0: -1.32, z1: -1.02, sol: 1.34, oeil: 1.02 };
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
/** on marche dans la soute : dx, dz en mètres, repère de l'appareil ; `autre` = [x, z] du second passager, qu'on ne traverse pas */
export function marcher(p, dx, dz, autre = null) {
  let x = borne(p[0] + dx, -SOUTE.x, SOUTE.x); const z = borne(p[1] + dz, SOUTE.z0, SOUTE.z1);
  if (autre && Math.hypot(x - autre[0], z - autre[1]) < 0.42 && Math.hypot(p[0] - autre[0], p[1] - autre[1]) > Math.hypot(x - autre[0], z - autre[1])) x = p[0];
  p[0] = x; p[1] = z; return p;
}
/** siège pris en montant : le plus proche d'où l'on se tient (`l` = [x, z] dans le repère de l'appareil) parmi les libres, ou −1 */
export function siegeLibre(vjet, occupes, l = null) {
  let mieux = -1, d0 = Infinity;
  (SIEGES[vjet] ?? []).forEach((S, i) => { if (occupes?.[i]) return; const q = S.oeil ?? S.pied, d = l ? Math.hypot(q[0] * 2.4 - l[0], q[2] - l[1]) : i; if (d < d0) { d0 = d; mieux = i; } });
  return mieux;
}
/** le siège libre suivant (bouton PLACE), ou −1 */
export function siegeSuivant(vjet, occupes, s) { const n = SIEGES[vjet]?.length ?? 0; for (let k = 1; k < n; k++) { const i = (s + k) % n; if (!occupes?.[i]) return i; } return -1; }
/** ce que la tourelle, le viseur et les projecteurs peuvent suivre (rad, autour de l'axe de l'appareil) */
export const DEBATTEMENT = { cap: 1.55, bas: -0.74, haut: 0.4 };
