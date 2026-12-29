// PILOTE AUTOMATIQUE du vol à part (PUR, tools/test-vol-a-part.mjs) : il remet l'avion à plat, met le cap sur Lyon à la même vitesse et à la
// même hauteur ; si Lyon n'est toujours pas prêt, il tourne autour, loin des toits. Repère de Lyon : la ville est en (0, 0), nez en −z.
export const TOUR = 17000; // m : rayon du cercle d'attente
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), tour = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** e = { p: [x, y, z], cap, tang, roul, v } avancé de dt ; sol = altitude sous l'avion et devant lui */
export function pas(e, dt, sol = 0) {
  const [x, , z] = e.p, d = Math.hypot(x, z) || 1; let vise = Math.atan2(x, z); // cap vers Lyon : avant = (−sin, −cos)
  // en approche du cercle : la tangente du côté où l'on arrive déjà, un peu vers l'intérieur s'il s'en écarte
  const large = Math.max(TOUR * 0.35, e.v * 24), k = borne((TOUR + large - d) / large, 0, 1); // (plus il va vite, plus il s'y prend tôt)
  if (k > 0) { const c = (e.cote ??= tour(e.cap - vise) >= 0 ? 1 : -1); vise += c * k * (Math.PI / 2 + borne((TOUR - d) / 5000, -0.7, 0.7)); } else e.cote = undefined;
  const penche = borne(e.v / 390, 0.72, 0.98), ecart = tour(vise - e.cap), incl = borne(ecart * 1.4, -penche, penche); // aile dans le virage : cap qui croît = à gauche = roulis positif
  e.roul = tour(e.roul); e.roul += borne(incl - e.roul, -0.75 * dt, 0.75 * dt);
  const droit = Math.max(0, Math.cos(e.roul)); // (sur le dos, il commence par se remettre à l'endroit)
  e.cap = tour(e.cap + borne((9.81 * 2.4 * Math.tan(borne(e.roul, -1, 1))) / Math.max(120, e.v), -0.22, 0.22) * droit * dt);
  e.haut ??= Math.max(e.p[1], 1200); const h = Math.max(e.haut, sol + 700), monte = borne((h - e.p[1]) / 900, -0.10, 0.34);
  e.tang += borne(monte - e.tang, -0.22 * dt, 0.22 * dt);
  const c = Math.cos(e.tang); e.p[0] -= Math.sin(e.cap) * c * e.v * dt; e.p[1] += Math.sin(e.tang) * e.v * dt; e.p[2] -= Math.cos(e.cap) * c * e.v * dt;
  if (e.p[1] < sol + 120) e.p[1] = sol + 120;
  return e;
}
/** ambiance entre deux relevés (main.js ambianceA) */
export function ambiance(L, date) {
  let i = 0; while (i < L.length - 2 && L[i + 1].date <= date) i++; const a = L[i], b = L[i + 1] ?? a, k = b === a ? 0 : borne((date - a.date) / (b.date - a.date), 0, 1), o = { date };
  for (const n in a) if (n !== 'date') o[n] = a[n].map((v, j) => v + (b[n][j] - v) * k); return o;
}
