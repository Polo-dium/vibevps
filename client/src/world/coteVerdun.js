// COURSE DE CÔTE DE LIMONEST AU MONT VERDUN (24/12/2026) : la vraie route (D 73 puis D 92), relevée dans
// OpenStreetMap, 3 km et ~160 m de montée. Module PUR : il ne fait que préparer les données que
// routeAlpes.js (`buildCourse`) transforme en course — grille, arches, marquage, glissières, chrono.
import { enchainer, lisserTrace } from './orRelief.js';

export const LARGEUR_COTE = 6.4;
export function preparerCote(data) {
  const p = enchainer(data.roads, (r) => r.n === 'Route du Mont Verdun', [-2117.8, 89.3]);
  if (p.length < 100) return null;
  const { xs, zs, step } = lisserTrace(p, 2, 3), n = xs.length, L = (n - 1) * step;
  // carrefours : ni glissière ni balise en travers d'une autre rue
  const croise = new Uint8Array(n);
  const surTrace = new Set(data.roads.filter((r) => r.n === 'Route du Mont Verdun'));
  for (const r of data.roads) {
    if (surTrace.has(r) || r.t || (r.w ?? 0) < 3) continue;
    for (let k = 0; k + 3 < r.p.length; k += 2) {
      const ax = r.p[k], az = r.p[k + 1], dx = r.p[k + 2] - ax, dz = r.p[k + 3] - az, m = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 3));
      for (let s = 0; s <= m; s++) {
        const x = ax + (dx * s) / m, z = az + (dz * s) / m;
        if (x < -2200 || x > -1200 || z < -1050 || z > 250) continue;
        for (let i = 0; i < n; i++) if ((xs[i] - x) ** 2 + (zs[i] - z) ** 2 < 49) croise[i] = 1;
      }
    }
  }
  const sDepart = 330, sArrivee = Math.floor(L / 10) * 10 - 40, sGrille = sDepart - 24;
  const i = Math.round(sGrille / step), ux = xs[i + 2] - xs[i - 2], uz = zs[i + 2] - zs[i - 2], l = Math.hypot(ux, uz);
  const course = {
    xs, zs, ys: null, step, L, sDepart, sArrivee, sGrille, largeur: LARGEUR_COTE,
    portes: [0.25, 0.5, 0.75].map((f) => Math.round(sDepart + (sArrivee - sDepart) * f)),
    hameaux: [], vaches: [], tunnels: [], eglise: null, lake: null, croise, serre: 90,
    cles: { auto: 'lyon_cote_verdun', moto: 'lyon_cote_verdun_moto' }, jeux: { auto: 'cote-verdun', moto: 'cote-verdun-moto' },
    reglage: { vmax: 1.15, acc: 1.1, vmaxMoto: 1.15, accMoto: 1.25 },
    textes: {
      depart: ['DÉPART', 'COURSE DE CÔTE DE LIMONEST'], arrivee: ['ARRIVÉE', 'MONT VERDUN'], direction: 'Mont Verdun',
      poiDepart: 'Course de côte — départ', poiArrivee: 'Course de côte — arrivée', fin: '↩ pour recommencer, ou continue sur la crête : le Mont Thou est au bout.', court: '🏁 ARRIVÉE',
    },
  };
  // le joueur attend au bord de la route, à côté de sa machine
  const off = LARGEUR_COTE / 2 + 0.9;
  return { course, pads: [], depart: { x: xs[i] - (uz / l) * off, z: zs[i] + (ux / l) * off, yaw: Math.atan2(-ux, -uz) } };
}
