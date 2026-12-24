// GUIDAGE LASER (24/12/2026, idée de Polo : « un guidage laser par les alliés de ton
// crew, et que le Rafale puisse larguer une bombe là où le guidage laser est posé »).
// Module PUR, commun au serveur, au client et aux tests.
export const LASER = { portee: 1600, duree: 120000, delai: 4000, but: 15, alerte: 60, xp: 25 };
export const G_BOMBE = 18;      // pesanteur du jeu pour la bombe (world/aviation.js)
export const APPUI = 35;        // m/s² : ce que les gouvernes peuvent corriger, à plat
export const MARGE = 0.8;       // « LARGUEZ » n'apparaît qu'avec cette part de l'appui

/** secondes avant que la bombe (altitude y, vitesse verticale vy) soit à la hauteur yc */
export function tempsChute(y, vy, yc) {
  const h = y - yc, d = vy * vy + 2 * G_BOMBE * h;
  return d < 0 ? 0 : Math.max(0, (vy + Math.sqrt(d)) / G_BOMBE);
}

/** un pas de vol : p et v = [x, y, z], modifiés ; c = [x, y, z] visé, ou null (chute libre) */
export function pasBombe(p, v, c, dt) {
  if (c) {
    const t = tempsChute(p[1], v[1], c[1]);
    if (t > 0.04) {
      const ax = ((c[0] - p[0]) / t - v[0]) / dt, az = ((c[2] - p[2]) / t - v[2]) / dt, a = Math.hypot(ax, az), k = a > APPUI ? APPUI / a : 1;
      v[0] += ax * k * dt; v[2] += az * k * dt;
    }
  }
  v[1] -= G_BOMBE * dt;
  for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
}

/**
 * Où en est la fenêtre de largage ? { etat: 'loin' | 'larguer' | 'depasse' | 'bas', t, ecart }
 * p, v : la bombe si elle partait maintenant.
 */
export function fenetre(p, v, c) {
  const t = tempsChute(p[1], v[1], c[1]);
  const ex = c[0] - p[0] - v[0] * t, ez = c[2] - p[2] - v[2] * t, ecart = Math.hypot(ex, ez);
  if (p[1] - c[1] < 25 || t < 0.9) return { etat: 'bas', t, ecart };
  if (ecart <= MARGE * 0.5 * APPUI * t * t) return { etat: 'larguer', t, ecart };
  const l = Math.hypot(v[0], v[2]) || 1;
  return { etat: (ex * v[0] + ez * v[2]) / l > 0 ? 'loin' : 'depasse', t, ecart };
}
