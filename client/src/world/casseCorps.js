// DÉCOR QUI CASSE : la physique (PUR, sans three.js ni DOM ; tools/test-casse.mjs).
// Une chaise, un panneau ou une corbeille = une boîte qui tombe, roule et se couche :
// gravité, chocs aux huit coins contre le sol, murs, sommeil. Quelques dizaines au
// plus à la fois : pas besoin du moteur Jolt (~2 Mo à charger).

// Ce que fait chaque sorte d'objet quand une voiture le percute.
//   seuil : vitesse (m/s) à partir de laquelle il lâche ; perte : part d'élan prise
//   elan : part de la vitesse de la voiture qu'il emporte ; haut : ce qui le soulève
//   bas : hauteur du coup, en part de la demi-hauteur (0,6 ; plus bas = il culbute)
//   mat : poteau à bras (flèches, feux) : seul le mât compte pour le choc avec le sol
//   son : bruit (audio.casse) ; eclats : [nombre, teintes] de petits débris
export const SORTES = {
  chaise: { seuil: 3, perte: 0.02, elan: 1.12, haut: 0.32, son: 'bois' },
  table: { seuil: 3.5, perte: 0.05, elan: 0.95, haut: 0.3, son: 'bois', eclats: [6, [0xe9e5dc, 0xffffff]] },
  chevalet: { seuil: 3, perte: 0.03, elan: 1.05, haut: 0.3, son: 'bois', eclats: [6, [0x6b4a2c, 0x22272a]] },
  fleurs: { seuil: 4, perte: 0.06, elan: 0.85, haut: 0.3, son: 'bois', eclats: [26, [0xe04b7a, 0xf2c94c, 0xffffff, 0x9b59b6, 0x3f6e35]] },
  presse: { seuil: 4, perte: 0.05, elan: 0.9, haut: 0.28, son: 'metal', eclats: [22, [0xeeeeea, 0xe9e3d0, 0xf5f5f0]] },
  livres: { seuil: 4, perte: 0.07, elan: 0.8, haut: 0.28, son: 'bois', eclats: [20, [0xe8e0d0, 0x7a3b2e, 0x2e4a6b, 0xc9a548]] },
  bac: { seuil: 5, perte: 0.12, elan: 0.6, haut: 0.18, son: 'bois', eclats: [18, [0x3b2c20, 0x46703a]] },
  corbeille: { seuil: 3.5, perte: 0.03, elan: 1.05, haut: 0.32, son: 'metal', eclats: [8, [0xf5f5f0, 0x4f7f3f]] },
  velo: { seuil: 4, perte: 0.05, elan: 0.9, haut: 0.25, son: 'metal' },
  // (le banc vole en planches : `planches`, pièces en mètres dans son repère — x le long, z vers l'avant)
  banc: { seuil: 3, perte: 0.07, elan: 0.85, haut: 0.34, bas: 0.12, son: 'bois', eclats: [18, [0x8b6a44, 0x6b4a2c, 0xc7a473]], planches: 'banc' },
  arceau: { seuil: 5, perte: 0.06, elan: 0.75, haut: 0.16, son: 'metal' },
  panneau: { seuil: 5, perte: 0.07, elan: 0.8, haut: 0.12, mat: true, son: 'metal' },
  potelet: { seuil: 5, perte: 0.06, elan: 0.85, haut: 0.2, son: 'metal' },
  boite: { seuil: 6, perte: 0.1, elan: 0.75, haut: 0.22, son: 'metal', eclats: [24, [0xffffff, 0xf4f1e8, 0xe6ecf5]] },
  incendie: { seuil: 8, perte: 0.18, elan: 0.6, haut: 0.25, son: 'metal' },
  feu: { seuil: 8, perte: 0.15, elan: 0.6, haut: 0.06, mat: true, son: 'metal', eclats: [10, [0xff3020, 0x30ff80, 0xffd040]] },
  arbre: { seuil: 9, perte: 0.34, son: 'arbre' },
};
// ARBRES : un jeune (9 m) cède toujours ; lancé, on couche plus grand, jusqu'à 18 m vers
// 95 km/h (24/12/2026, Polo : « les arbres non plus » ne cassaient pas — ceux de Bellecour
// font 10 à 16 m et tenaient tous). Au-dessus de ce que la vitesse permet, il tremble.
export const HAUT_ARBRE = 9;
export const hautCassable = (v) => Math.min(18, HAUT_ARBRE + Math.max(0, v - 9) * 0.52);
/** part d'élan laissée dans le tronc : un gros platane arrête presque la voiture */
export const perteArbre = (h) => 0.3 + 0.38 * Math.min(1, Math.max(0, (h - 7) / 11));

// PLANCHES d'un objet qui se disloque : [largeur, hauteur, épaisseur, x, y, z, inclinaison, teinte, cassée]
export const PLANCHES = {
  banc: [
    ...[0, 1, 2, 3].map((i) => [1.86, 0.035, 0.085, 0, 0.44, 0.17 - i * 0.11, 0, [0x8b6a44, 0x80613d, 0x93714a, 0x86663f][i], i === 1 || i === 2]),
    ...[0, 1, 2].map((i) => [1.86, 0.085, 0.035, 0, 0.58 + i * 0.12, -0.22 - i * 0.03, -0.24, [0x80613d, 0x93714a, 0x86663f][i], i === 1]),
  ],
};

const G = 13; // (un peu plus que la vraie : les objets ne flottent pas)
const REBOND = 0.28, FROTTE = 0.55, PAS = 1 / 60;

// q = [x, y, z, w]
const tourner = (q, v, o) => {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  o[0] = v[0] + w * tx + y * tz - z * ty; o[1] = v[1] + w * ty + z * tx - x * tz; o[2] = v[2] + w * tz + x * ty - y * tx;
  return o;
};
/** demi : demi-dimensions ; p : centre ; q : orientation de départ */
export function creerCorps(demi, p, q = [0, 0, 0, 1]) {
  const [a, b, c] = demi.map((d) => Math.max(0.03, d));
  return { demi: [a, b, c], p: [...p], q: [...q], v: [0, 0, 0], w: [0, 0, 0],
    r2: (a * a + b * b + c * c) * 0.55, // rayon de giration² (une seule valeur : ça suffit à l'œil)
    calme: 0, age: 0, dort: false, pose: false };
}
/** Coup donné au point `en` (monde) : la vitesse visée `dv` et la rotation qui va avec */
export function frapper(c, en, dv, hasard = Math.random) {
  const r = [en[0] - c.p[0], en[1] - c.p[1], en[2] - c.p[2]];
  for (let i = 0; i < 3; i++) c.v[i] += dv[i];
  const w = [(r[1] * dv[2] - r[2] * dv[1]) / c.r2, (r[2] * dv[0] - r[0] * dv[2]) / c.r2, (r[0] * dv[1] - r[1] * dv[0]) / c.r2];
  for (let i = 0; i < 3; i++) c.w[i] += w[i] * 0.55 + (hasard() - 0.5) * 4;
  const l = Math.hypot(...c.w), max = 13;
  if (l > max) for (let i = 0; i < 3; i++) c.w[i] *= max / l;
  c.dort = false; c.calme = 0; c.age = 0;
}
const _r = [0, 0, 0], _l = [0, 0, 0];
/** sol : { y, gx, gz } sous le centre (hauteur et pente) ; mur(p, r) → [nx, nz, enfoncement] ou null */
export function avancer(c, dt, sol, mur = null) {
  if (c.dort) return;
  c.age += dt;
  for (let reste = Math.min(dt, 0.1); reste > 1e-5; reste -= PAS) sousPas(c, Math.min(PAS, reste), sol);
  if (mur) {
    const m = mur(c.p, Math.min(c.demi[0], c.demi[2]) + 0.05);
    if (m) {
      c.p[0] += m[0] * m[2]; c.p[2] += m[1] * m[2];
      const vn = c.v[0] * m[0] + c.v[2] * m[1];
      if (vn < 0) { c.v[0] -= 1.35 * vn * m[0]; c.v[2] -= 1.35 * vn * m[1]; for (let i = 0; i < 3; i++) c.w[i] *= 0.7; }
    }
  }
  const lent = Math.hypot(...c.v) < 0.45 && Math.hypot(...c.w) < 0.9;
  c.calme = lent && c.pose ? c.calme + dt : 0;
  // un mât arraché ne se repose jamais sur son pied : il bascule du côté le plus mince
  if (c.calme > 0.05 && c.demi[1] > 2.5 * Math.min(c.demi[0], c.demi[2]) && Math.abs(1 - 2 * (c.q[0] ** 2 + c.q[2] ** 2)) > 0.7) {
    tourner(c.q, c.demi[2] < c.demi[0] ? [1, 0, 0] : [0, 0, 1], _r);
    for (let i = 0; i < 3; i++) c.w[i] += _r[i] * 1.7;
    c.calme = 0;
  }
  if (c.calme > 0.3 || (c.age > 9 && c.pose)) { c.dort = true; c.v.fill(0); c.w.fill(0); }
}
function sousPas(c, dt, sol) {
  const { p, v, w, q, demi } = c;
  v[1] -= G * dt;
  for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
  const [x, y, z, s] = q, h = dt / 2;
  q[0] += h * (w[0] * s + w[1] * z - w[2] * y); q[1] += h * (w[1] * s + w[2] * x - w[0] * z);
  q[2] += h * (w[2] * s + w[0] * y - w[1] * x); q[3] += h * (-w[0] * x - w[1] * y - w[2] * z);
  const ql = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= ql;
  // sol en pente : normale, hauteur sous chaque coin
  const nl = Math.hypot(sol.gx, 1, sol.gz), nx = -sol.gx / nl, ny = 1 / nl, nz = -sol.gz / nl;
  let fond = 0, contacts = 0;
  for (let k = 0; k < 8; k++) {
    _l[0] = k & 1 ? demi[0] : -demi[0]; _l[1] = k & 2 ? demi[1] : -demi[1]; _l[2] = k & 4 ? demi[2] : -demi[2];
    const r = tourner(q, _l, _r);
    const prof = (sol.y + sol.gx * r[0] + sol.gz * r[2] - (p[1] + r[1])) * ny;
    if (prof <= 0) continue;
    contacts++;
    if (prof > fond) fond = prof;
    const vx = v[0] + w[1] * r[2] - w[2] * r[1], vy = v[1] + w[2] * r[0] - w[0] * r[2], vz = v[2] + w[0] * r[1] - w[1] * r[0];
    const vn = vx * nx + vy * ny + vz * nz;
    if (vn >= 0) continue;
    const cx = r[1] * nz - r[2] * ny, cy = r[2] * nx - r[0] * nz, cz = r[0] * ny - r[1] * nx;
    const j = -(1 + (vn < -1 ? REBOND : 0)) * vn / (1 + (cx * cx + cy * cy + cz * cz) / c.r2);
    let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
    const vt = Math.hypot(tx, ty, tz), jt = vt > 1e-4 ? Math.min(FROTTE * j, vt / (1 + (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]) / c.r2)) / vt : 0;
    const ix = nx * j - tx * jt, iy = ny * j - ty * jt, iz = nz * j - tz * jt;
    v[0] += ix; v[1] += iy; v[2] += iz;
    w[0] += (r[1] * iz - r[2] * iy) / c.r2; w[1] += (r[2] * ix - r[0] * iz) / c.r2; w[2] += (r[0] * iy - r[1] * ix) / c.r2;
  }
  c.pose = contacts > 0;
  p[1] += fond * 0.7;
  const f = contacts ? 1 - 2.2 * dt : 1 - 0.15 * dt, fw = contacts ? 1 - 4 * dt : 1 - 0.3 * dt;
  for (let i = 0; i < 3; i++) { if (i !== 1) v[i] *= f; w[i] *= fw; }
}

// --- L'ARBRE QUI TOMBE : il plie, casse au-dessus de la souche, bascule, rebondit
/** ω de départ d'après la vitesse du choc ; angle 0 = debout */
export const creerChute = (vitesse, hauteur) => ({ a: 0.02, w: Math.min(1.5, 0.35 + vitesse * 0.045), h: hauteur, fini: false, touche: 0 });
/** fin : angle (rad) où la couronne touche le sol */
export function avancerChute(c, dt, fin) {
  if (c.fini) return;
  c.w += (1.5 * 9.81 / c.h) * Math.sin(c.a) * dt * 1.5;
  c.a += c.w * dt;
  if (c.a < fin) return;
  c.a = fin;
  c.touche++;
  if (c.w < 0.35 || c.touche > 4) { c.fini = true; c.w = 0; } else c.w *= -0.28; // les branches amortissent
}
