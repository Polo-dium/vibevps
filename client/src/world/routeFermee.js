// LA CHOULANS, ROUTE FERMÉE (23/12/2026, demande de Polo : « dans Choulans il
// faut pas qu'il y ait de voiture… des placements de poteaux qui ont rien à
// faire ici »). Couloir autour de l'axe de la course, le même chez tous : ni
// trafic ni voiture garée dessus, mobilier de carrefour tenu à l'écart.
import { choulans } from './choulans.js';

const P = choulans.points;
let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }

/** distance à l'axe de la course et direction du tronçon le plus proche ({ d, ux, uz }) ; null à plus de 40 m */
export function presCourse(x, z) {
  if (x < x0 - 40 || x > x1 + 40 || z < z0 - 40 || z > z1 + 40) return null;
  let b = null;
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], ex = P[i + 1][0] - ax, ez = P[i + 1][1] - az, l2 = ex * ex + ez * ez;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), d = Math.hypot(x - ax - ex * t, z - az - ez * t);
    if (d < 40 && (!b || d < b.d)) { const l = Math.sqrt(l2); b = { d, ux: ex / l, uz: ez / l }; }
  }
  return b;
}
export const surCourse = (x, z, r) => (presCourse(x, z)?.d ?? Infinity) < r;
/** tronçon de rue fermé : il suit la course (chaussée d'en face comprise) ou tient dans un de ses carrefours */
export function troncFerme(ax, az, bx, bz) {
  const c = presCourse((ax + bx) / 2, (az + bz) / 2);
  if (!c || c.d > 15) return false;
  const l = Math.hypot(bx - ax, bz - az) || 1;
  return Math.abs(((bx - ax) * c.ux + (bz - az) * c.uz) / l) > 0.75 && (c.d < 6 || surCourse(ax, az, 17) && surCourse(bx, bz, 17));
}
