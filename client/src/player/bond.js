// SAUTS ENCHAÎNÉS (« bunny hop », 28/12/2026, demande de Polo : « on saute, on tourne sur le côté et on
// ressaute à l'impact… que ça conserve la vitesse, l'inertie, même en se déplaçant sur le côté ») — PUR.
//  - en l'air, pousser sur le CÔTÉ courbe le saut du côté où l'on regarde sans rien perdre ; bien tourner en
//    même temps gagne un peu. Sans pousser de côté, rien ne change (le cap reste celui du décollage).
//  - ressauter à l'impact (l'appui compte 0,16 s avant, 0,11 s après) : petit saut qui garde l'élan.
export const AVANT = 0.16, APRES = 0.11, ELAN_MAX = 1.65, PETIT = 0.8, GAIN = 1.035;
const POUSSE = 34, PRISE = 1.1; // m/s² de côté ; vitesse que la poussée peut donner dans SA direction
export const creerBond = () => ({ appui: 9, sol: 9, n: 0 });

/** un nouvel appui sur saut (pas la touche tenue) */
export function appuyer(B) { B.appui = 0; }
export function avancer(B, dt, auSol) { B.appui += dt; if (!auSol) B.sol = 0; else { B.sol += dt; if (B.sol > APRES) B.n = 0; } }
/** au sol depuis si peu qu'on n'a pas encore freiné : l'élan attend le saut */
export const enSuspens = (B) => B.sol > 0 && B.sol <= APRES;
/** au moment de sauter → { vy, k } : force du saut, et de combien multiplier l'élan ; null = saut ordinaire */
export function sauter(B, v, course) {
  const juste = B.appui <= AVANT && B.sol <= APRES && v > course * 0.7;
  B.appui = 9; if (!juste) { B.n = 0; return null; }
  B.n++; return { vy: PETIT, k: Math.min(GAIN, Math.max(1, (course * ELAN_MAX) / v)) };
}
/** en l'air : pousse de côté (`cote` −1..1) par rapport au regard `yaw` ; vel { x, z } modifié ; false = pas de poussée de côté */
export function planer(vel, yaw, cote, avant, course, dt) {
  if (Math.abs(cote) < 0.35 || Math.abs(cote) < Math.abs(avant) * 0.6) return false;
  const s = Math.sign(cote), wx = Math.cos(yaw) * s, wz = -Math.sin(yaw) * s, v0 = Math.hypot(vel.x, vel.z);
  const a = Math.min(POUSSE * Math.abs(cote) * dt, Math.max(0, PRISE - (vel.x * wx + vel.z * wz)));
  vel.x += wx * a; vel.z += wz * a;
  const v = Math.hypot(vel.x, vel.z), max = Math.max(v0, course * ELAN_MAX); let k = v > max ? max / v : 1; if (v < v0 && v > 0.1) k = v0 / v; // (on tourne, on ne freine pas)
  vel.x *= k; vel.z *= k; return true;
}
