// VOITURE PERCUTÉE : la physique (28/12/2026, Polo : « il faut qu'elle vole aussi comme le mobilier, pas autant
// évidemment, mais qu'elle se déplace bien, surtout en fonction de la vitesse de la voiture qui la tape »).
// PUR, sans three.js ni DOM ; tools/test-heurts.mjs. Une caisse = un rectangle qui glisse roues bloquées, tourne autour
// de la verticale et quitte le sol si le choc est fort ; elle retombe TOUJOURS sur ses roues (elle reste conduisible).
// Choc à deux corps : quantité de mouvement partagée selon les masses et le point touché (hors du centre, elle tourne).
// Repère du jeu : avant en −z, cap = rotation.y ; (rx, rz) → vitesse d'un point = v + ω × r = (vx + ω·rz, vz − ω·rx).

/** masses (kg) ; le char et la moto comptent avec leur équipage */
export const MASSES = { citadine: 950, berline: 1350, coupe: 1300, sport: 1250, suv: 1750, utilitaire: 1600, cabrio: 1150, hyper: 1500, gt: 1500, f1: 800, char: 20000, moto: 420, epave: 700 };
export const masseDe = (type) => MASSES[type] ?? 1300;
/** une voiture tapée pèse la moitié de son poids : elle part mieux, et la tienne n'est pas arrêtée net */
export const ALLEGE = 0.5;
const REBOND = 0.2, G = 12, FREIN = 11, DOUX = 13, PAS = 1 / 60;
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), tour = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function creerVoiture({ x, y, z, yaw, hl, hw, masse, vx = 0, vz = 0 }) {
  const m = masse * ALLEGE;
  return { x, y, z, yaw, hl, hw, m, I: (m * (hl * hl + hw * hw)) / 3, vx, vy: 0, vz, wy: 0, pitch: 0, roll: 0, wp: 0, wr: 0, sol: true, calme: 0, age: 0, dort: false };
}

/**
 * Choc entre la voiture tapée `c` et un corps `a` { vx, vz, m } (la voiture du joueur, une autre caisse).
 * (nx, nz) : normale de c vers a ; (px, pz) : point touché. → { force (vitesse de rapprochement), perte: [dvx, dvz] pour a } ou null.
 */
export function heurter(c, a, nx, nz, px, pz, { souleve = 1 } = {}) {
  const rx = px - c.x, rz = pz - c.z, bx = c.vx + c.wy * rz, bz = c.vz - c.wy * rx;
  const v = -((a.vx - bx) * nx + (a.vz - bz) * nz); // rapprochement
  if (v <= 0.02) return null;
  const bras = -(rz * nx - rx * nz), j = ((1 + (v > 2 ? REBOND : 0)) * v) / (1 / a.m + 1 / c.m + (bras * bras) / c.I);
  // ce qu'elle reçoit : franc jusqu'à DOUX m/s, puis de moins en moins (à 250 km/h elle ne traverse pas la ville)
  const dv = j / c.m, d = dv > DOUX ? DOUX + (dv - DOUX) * 0.3 : dv;
  c.vx -= nx * d; c.vz -= nz * d; c.wy = borne(c.wy + ((bras * j) / c.I) * (d / dv) * 0.8, -4.4, 4.4);
  if (d > 6) { // assez fort : elle décolle, le côté tapé se lève
    c.vy = Math.max(c.vy, Math.min(5.2, (d - 6) * 0.34) * souleve); c.sol = false;
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), av = -nx * -s + -nz * -k, dr = -nx * k + -nz * -s, w = Math.min(1.5, (d - 6) * 0.13) * souleve;
    c.wp = borne(c.wp - av * w, -1.7, 1.7); c.wr = borne(c.wr - dr * w, -1.7, 1.7);
  }
  c.dort = false; c.calme = 0; c.age = 0;
  return { force: v, perte: [(nx * j) / a.m, (nz * j) / a.m] };
}

/**
 * Un pas. sol(x, z, y) → { y, gx, gz } (hauteur et pente) ; mur(x, z, r, y) → { nx, nz, e, b } ou null (vraie forme du
 * plus proche obstacle) ; surVoiture(b, nx, nz, px, pz) : l'obstacle est une autre voiture, elle encaisse → vrai si c'est réglé.
 */
export function avancer(c, dt, sol, mur = null, surVoiture = null) {
  if (c.dort) return 0;
  c.age += dt; let choc = 0;
  for (let reste = Math.min(dt, 0.1); reste > 1e-5; reste -= PAS) choc = Math.max(choc, sousPas(c, Math.min(PAS, reste), sol, mur, surVoiture));
  return choc;
}
function sousPas(c, dt, sol, mur, surVoiture) {
  const x0 = c.x, z0 = c.z, y0 = c.y; let choc = 0;
  const n = Math.max(1, Math.ceil((Math.hypot(c.vx, c.vz) * dt) / 0.4)), h = dt / n; // (jamais plus de 40 cm à la fois)
  for (let k = 0; k < n; k++) {
    c.x += c.vx * h; c.z += c.vz * h; c.yaw += c.wy * h;
    if (!mur) continue;
    const a = Math.max(0, c.hl - c.hw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    for (const o of [a, 0, -a]) {
      const cx = c.x + fx * o, cz = c.z + fz * o, m = mur(cx, cz, c.hw, c.y); if (!m) continue;
      const px = cx - m.nx * c.hw, pz = cz - m.nz * c.hw, rx = px - c.x, rz = pz - c.z, vn = (c.vx + c.wy * rz) * m.nx + (c.vz - c.wy * rx) * m.nz;
      c.x += m.nx * m.e; c.z += m.nz * m.e;
      if (vn >= 0) continue;
      choc = Math.max(choc, -vn);
      if (m.b && surVoiture?.(m.b, m.nx, m.nz, px, pz)) continue;
      const bras = rz * m.nx - rx * m.nz, j = (-(1 + (vn < -2 ? REBOND : 0)) * vn) / (1 / c.m + (bras * bras) / c.I);
      c.vx += (m.nx * j) / c.m; c.vz += (m.nz * j) / c.m; c.wy = borne(c.wy + (bras * j) / c.I, -4.4, 4.4);
      const tx = -m.nz, tz = m.nx, vt = c.vx * tx + c.vz * tz, f = Math.sign(vt) * Math.min(Math.abs(vt), (0.35 * j) / c.m); c.vx -= tx * f; c.vz -= tz * f; // (la tôle râpe)
    }
  }
  let s = sol(c.x, c.z, c.y);
  if (s.y - c.y > 0.65) { c.x = x0; c.z = z0; c.vx *= -0.2; c.vz *= -0.2; c.wy *= 0.5; choc = Math.max(choc, 2); s = sol(x0, z0, c.y); } // rebord trop haut : un mur
  if (c.sol && c.y - s.y < 0.14) c.y = s.y; else {
    c.sol = false; c.vy -= G * dt; c.y = y0 + c.vy * dt;
    if (c.y <= s.y) { c.y = s.y; if (c.vy < -2.2) { choc = Math.max(choc, -c.vy); c.vy *= -0.24; } else { c.vy = 0; c.sol = true; } c.wp *= 0.55; c.wr *= 0.55; }
  }
  // assiette : libre en l'air (bornée), rappelée par les suspensions au sol
  const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), tp = Math.atan(s.gx * fx + s.gz * fz), tr = Math.atan(s.gx * -fz + s.gz * fx), ks = c.sol ? 95 : 3, kd = c.sol ? 13 : 0.6;
  c.wp += (tour(tp - c.pitch) * ks - c.wp * kd) * dt; c.wr += (tour(tr - c.roll) * ks - c.wr * kd) * dt;
  c.pitch = borne(c.pitch + c.wp * dt, -0.85, 0.85); c.roll = borne(c.roll + c.wr * dt, -0.85, 0.85);
  if (c.sol) { // pneus bloqués : même freinage dans tous les sens
    const v = Math.hypot(c.vx, c.vz), k = v > 1e-4 ? Math.max(0, v - FREIN * dt) / v : 0; c.vx *= k; c.vz *= k;
    c.wy -= Math.sign(c.wy) * Math.min(Math.abs(c.wy), (2.2 + Math.abs(c.wy) * 1.1) * dt);
  }
  const lent = c.sol && Math.hypot(c.vx, c.vz) < 0.15 && Math.abs(c.wy) < 0.12 && Math.abs(c.wp) + Math.abs(c.wr) < 0.08;
  c.calme = lent ? c.calme + dt : 0;
  if (c.calme > 0.25 || (c.age > 14 && c.sol)) { c.dort = true; c.vx = c.vz = c.wy = c.wp = c.wr = 0; c.pitch = tp; c.roll = tr; }
  return choc;
}
