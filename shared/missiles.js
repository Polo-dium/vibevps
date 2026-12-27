// MISSILES GUIDÉS ET LEURRES (27/12/2026, demande de Polo : « des missiles guidés, des flares, que ça bipe quand on est
// verrouillé, un bip plus vénère quand ça se rapproche… un peu à la Battlefield »). Module PUR, lu par le serveur
// (server/src/missiles.js, qui décide) et par le client (world/missiles.js, qui affiche et joue l'exercice).
// Un missile = { p, d (direction), s (vitesse), t, k (genre), leurre } ; une cible = { p, v }. Mètres, secondes, radians.
export const GENRES = {
  // portée, demi-angle où la cible s'accroche, temps de verrouillage, missiles emportés, s pour en ravoir un ;
  // vitesse, vitesse de virage, durée de vie
  rafale: { portee: 4200, cone: 0.20, verrou: 1.7, stock: 4, recharge: 9, v: 640, vire: 0.95, duree: 11 },
  tigre: { portee: 2600, cone: 0.15, verrou: 1.9, stock: 4, recharge: 9, v: 430, vire: 1.25, duree: 9 },
};
export const LEURRES = { charges: 2, recharge: 16, duree: 3.2, pres: 70, loin: 2600 }; // un missile à moins de `pres` ne se laisse plus tromper
export const TOUCHE = 9, DEGATS = { avion: 70, sol: 100 }; // avion touché : le pilote s'éjecte (≤ 35 points de vie)
export const genreDe = (vjet) => (vjet === 1 ? 'rafale' : vjet === 2 ? 'tigre' : null);

const lon = (a) => Math.hypot(a[0], a[1], a[2]), borne = (v, a, b) => Math.max(a, Math.min(b, v));

/** tourne `d` vers la direction `b` (unitaires) d'au plus `max` radians, sur place */
export function virer(d, b, max) {
  const c = borne(d[0] * b[0] + d[1] * b[1] + d[2] * b[2], -1, 1), an = Math.acos(c);
  if (an <= max || an < 1e-6) { d[0] = b[0]; d[1] = b[1]; d[2] = b[2]; return d; }
  let x = b[0] - d[0] * c, y = b[1] - d[1] * c, z = b[2] - d[2] * c, l = Math.hypot(x, y, z);
  if (l < 1e-6) { x = -d[2]; y = 0; z = d[0]; l = Math.hypot(x, z); if (l < 1e-6) { x = l = 1; z = 0; } } // tout droit derrière : par le côté
  const S = Math.sin(max) / l, C = Math.cos(max);
  d[0] = d[0] * C + x * S; d[1] = d[1] * C + y * S; d[2] = d[2] * C + z * S;
  const n = lon(d); d[0] /= n; d[1] /= n; d[2] /= n; return d;
}

/** @param {number} vitesse celle du tireur : le missile part avec */
export const creerMissile = (k, p, d, vitesse = 0) => { const l = lon(d) || 1; return { k, p: [...p], d: d.map((x) => x / l), s: 60 + Math.max(0, vitesse), t: 0, leurre: null }; };

/** avance le missile d'un pas ; rend null (il vole), 'but', 'leurre' ou 'perdu' */
export function avancerMissile(m, cible, dt) {
  const G = GENRES[m.k], c = m.leurre ?? cible;
  m.t += dt; if (m.t > G.duree || !c) { if (m.t > G.duree) return 'perdu'; }
  // moteur : pleine vitesse en une seconde et demie, puis l'air le ralentit
  m.s = m.t < 6 ? m.s + (G.v - m.s) * (1 - Math.exp(-2.4 * dt)) : m.s * Math.exp(-0.07 * dt);
  const ox = m.p[0], oy = m.p[1], oz = m.p[2];
  if (c) {
    const rx = c.p[0] - ox, ry = c.p[1] - oy, rz = c.p[2] - oz, D = Math.hypot(rx, ry, rz) || 1e-6, v = c.v ?? [0, 0, 0];
    const T = Math.min(2.5, D / Math.max(80, m.s)); // il vise là où la cible sera
    const b = [rx + v[0] * T, ry + v[1] * T, rz + v[2] * T], l = lon(b) || 1; b[0] /= l; b[1] /= l; b[2] /= l;
    // dépassé : il ne fait pas demi-tour
    if (m.t > 1 && (m.d[0] * rx + m.d[1] * ry + m.d[2] * rz) / D < -0.25 && D > 25) return 'perdu';
    if (m.t > 0.12) virer(m.d, b, G.vire * dt);
    for (let i = 0; i < 3; i++) m.p[i] += m.d[i] * m.s * dt;
    // plus courte distance pendant ce pas (les deux bougent)
    const ex = rx + v[0] * dt - (m.p[0] - ox), ey = ry + v[1] * dt - (m.p[1] - oy), ez = rz + v[2] * dt - (m.p[2] - oz), dx = ex - rx, dy = ey - ry, dz = ez - rz, q = dx * dx + dy * dy + dz * dz;
    const u = q > 1e-9 ? borne(-(rx * dx + ry * dy + rz * dz) / q, 0, 1) : 0;
    if (Math.hypot(rx + dx * u, ry + dy * u, rz + dz * u) < TOUCHE) return m.leurre ? 'leurre' : 'but';
  } else for (let i = 0; i < 3; i++) m.p[i] += m.d[i] * m.s * dt;
  return null;
}

/** ces leurres trompent-ils ce missile ? (`p` : l'appareil qui les lâche) */
export function trompe(m, p) { const D = Math.hypot(m.p[0] - p[0], m.p[1] - p[1], m.p[2] - p[2]); return !m.leurre && D > LEURRES.pres && D < LEURRES.loin; }
/** point chaud que suit un missile trompé : il reste en arrière et tombe */
export const pointChaud = (p, v) => ({ p: [p[0] - v[0] * 0.12, p[1] - 14, p[2] - v[2] * 0.12], v: [v[0] * 0.18, -9, v[2] * 0.18] });

/** réserve qui se refait une unité à la fois (ms) */
export function creerReserve(max, secondes) {
  const R = { n: max, max, t: 0 };
  R.maj = (now) => { while (R.n < max && now - R.t >= secondes * 1000) { R.n++; R.t += secondes * 1000; } return R.n; };
  R.prendre = (now) => { if (!R.maj(now)) return false; if (R.n === max) R.t = now; R.n--; return true; };
  /** part de la prochaine unité, 0 à 1 */
  R.part = (now) => (R.maj(now) >= max ? 1 : borne((now - R.t) / (secondes * 1000), 0, 1));
  return R;
}

/** l'avertisseur : secondes entre deux bips. k : 1 on te vise, 2 tu es verrouillé, 3 un missile arrive dans `s` secondes */
export const cadence = (k, s = 9) => (k === 3 ? borne(0.055 + s * 0.045, 0.07, 0.30) : k === 2 ? 0.34 : k === 1 ? 0.85 : Infinity);

/** temps avant l'impact (s) */
export function reste(m, cible) {
  const r = [0, 1, 2].map((i) => cible.p[i] - m.p[i]), D = lon(r) || 1, v = cible.v ?? [0, 0, 0];
  let f = 0; for (let i = 0; i < 3; i++) f += (r[i] / D) * (m.d[i] * m.s - v[i]);
  return D / Math.max(40, f);
}

// ---------- L'ADVERSAIRE D'EXERCICE : un appareil du même genre, piloté par la page (il n'existe que chez toi)
export const ADVERSAIRE = { rafale: { v: [150, 330], vire: 0.42, pres: 700, loin: 1900, bas: 180, tir: [450, 3200] }, tigre: { v: [22, 66], vire: 0.75, pres: 260, loin: 800, bas: 45, tir: [150, 1900] } };
export const creerAdversaire = (k, p, cap) => ({ k, p: [...p], d: [-Math.sin(cap), 0, -Math.cos(cap)], v: [0, 0, 0], s: ADVERSAIRE[k].v[0], roulis: 0, fuit: false, vise: 0, attente: 9, charges: creerReserve(1, 18) });
/** un pas de vol. J : { p, v, s } du joueur ; danger : missile qui l'approche (ou null) ; sol(x, z).
 *  rend null, 'vise' (il te verrouille), 'tir' (il tire maintenant) */
export function pasAdversaire(A, J, danger, sol, dt) {
  const C = ADVERSAIRE[A.k], r = [0, 1, 2].map((i) => J.p[i] - A.p[i]), D = lon(r) || 1, but = [r[0] / D, r[1] / D, r[2] / D];
  if (D < C.pres) A.fuit = true; else if (D > C.loin) A.fuit = false; // il passe, s'éloigne, revient
  let b = A.fuit && !danger ? [A.d[0] * 0.8 - but[0] * 0.5, 0.05, A.d[2] * 0.8 - but[2] * 0.5] : but;
  if (danger) { const e = danger.d; b = [e[2], -0.12, -e[0]]; if (b[0] * A.d[0] + b[2] * A.d[2] < 0) { b[0] = -b[0]; b[2] = -b[2]; } } // virage serré, en travers du missile
  // jamais dans le relief : le sol sous lui et trois secondes devant
  const h = A.p[1] - Math.max(...[0, 1.2, 3, 6].map((s) => sol(A.p[0] + A.d[0] * A.s * s, A.p[2] + A.d[2] * A.s * s)));
  if (h < C.bas * 0.6) b = [A.d[0], 0, A.d[2]]; // d'abord remonter, dans son cap
  b[1] = h < C.bas ? 0.7 : h < C.bas * 1.6 ? Math.max(b[1], 0.02) : borne(b[1], -0.45, 0.45);
  const l = lon(b) || 1; const av = Math.atan2(A.d[0], A.d[2]); virer(A.d, b.map((x) => x / l), C.vire * (danger ? 1.35 : 1) * dt);
  let tour = Math.atan2(A.d[0], A.d[2]) - av; tour = Math.atan2(Math.sin(tour), Math.cos(tour)) / Math.max(dt, 1e-3);
  A.roulis += (borne((tour / C.vire) * 1.15, -1.25, 1.25) - A.roulis) * (1 - Math.exp(-3 * dt));
  A.s += (borne((J.s ?? 0) * (D > C.pres * 1.6 ? 1.3 : 0.9), C.v[0], C.v[1]) - A.s) * (1 - Math.exp(-0.7 * dt));
  for (let i = 0; i < 3; i++) { A.v[i] = A.d[i] * A.s; A.p[i] += A.v[i] * dt; }
  A.p[1] = Math.max(A.p[1], sol(A.p[0], A.p[2]) + C.bas * 0.3); // (filet)
  A.attente -= dt;
  const face = but[0] * A.d[0] + but[1] * A.d[1] + but[2] * A.d[2] > 0.93 && D > C.tir[0] && D < C.tir[1] && !danger;
  A.vise = face && A.attente < 2.6 ? A.vise + dt : 0;
  if (A.vise > 2.4 && A.attente <= 0) { A.vise = 0; A.attente = 13; return 'tir'; }
  return A.vise > 0 ? 'vise' : null;
}
