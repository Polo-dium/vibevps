// WINGSUIT — LA PHYSIQUE (23/12/2026, demande de Polo : « faudra rajouter une
// wingsuit ») — module PUR (tools/test-wingsuit.mjs), aucun three.js.
// Le corps est une petite aile : portance et traînée au carré de la vitesse,
// la gravité fait le reste. En vol établi : ~165 km/h et une finesse de ~2,6
// (on avance de 2,6 m quand on descend d'un). Commandes :
//   piquer (+1)  : bras serrés, on tombe plus vite (jusqu'à ~260 km/h) ;
//   cabrer (−1)  : bras grands ouverts, on échange sa vitesse contre de
//                  l'altitude — sans vitesse l'aile décroche et repart ;
//   virer        : on se penche, la portance tire de côté.
// Un pur équilibre portance / poids fait des montagnes russes (phugoïde) : la
// combinaison corrige toute seule l'angle vers celui du régime voulu.
export const G = 9.81;
// régimes : angle de la trajectoire visé, portance et traînée (par m/s²)
const PLANE = { a: -0.365, l: 0.00415, t: 0.00158 }; // ~46 m/s, finesse 2,6
const PIQUE = { a: -0.86, l: 0.00150, t: 0.00118 }; // ~72 m/s
const CABRE = { a: 0.42, l: 0.0062, t: 0.0024 };
const mix = (a, b, k) => a + (b - a) * k;
const borne = (v, a, b) => (v < a ? a : v > b ? b : v);

export function nouvelleAile(x, y, z, yaw, v0 = 6, vy = 0) {
  return { x, y, z, yaw, vx: -Math.sin(yaw) * v0, vy, vz: -Math.cos(yaw) * v0, bank: 0, tang: 0, t: 0, pente: Math.atan2(vy, v0), v: Math.hypot(v0, vy) };
}

/** Avance l'aile de `dt` ; `cmd` = { tang: −1 (cabrer) … 1 (piquer), vire: −1 (gauche) … 1 (droite) } */
export function pasAile(M, cmd, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
  for (let i = 0; i < n; i++) sousPas(M, cmd, h);
  return M;
}
function sousPas(M, cmd, h) {
  M.t += h;
  M.tang += (borne(cmd.tang ?? 0, -1, 1) - M.tang) * Math.min(1, h * 3.2);
  M.bank += (borne(cmd.vire ?? 0, -1, 1) * 1.0 - M.bank) * Math.min(1, h * 2.6);
  const p = Math.max(0, M.tang), c = Math.max(0, -M.tang);
  let a = mix(mix(PLANE.a, PIQUE.a, p), CABRE.a, c), l = mix(mix(PLANE.l, PIQUE.l, p), CABRE.l, c), t = mix(mix(PLANE.t, PIQUE.t, p), CABRE.t, c);
  const vh = Math.hypot(M.vx, M.vz), v = Math.max(0.1, Math.hypot(vh, M.vy)), g = Math.atan2(M.vy, vh);
  // cabrer sans vitesse : l'aile décroche, elle repique d'elle-même
  const dec = borne((40 - v) / 13, 0, 1) * c;
  a = mix(a, -0.62, dec); l = mix(l, PLANE.l, dec); t = mix(t, 0.0042, dec);
  // la combinaison se gonfle (1 s) puis ramène la trajectoire vers l'angle voulu
  const gonfle = borne(M.t / 0.9, 0.15, 1);
  const L = l * v * v * borne(1 + 2.1 * (a - g), 0.12, 2.9) * gonfle * (M.t < 7 ? mix(2, 1, M.t / 7) : 1);
  const D = t * v * v;
  // repère de la trajectoire : avant, haut de l'aile (penché de `bank`), côté
  const fx = M.vx / v, fy = M.vy / v, fz = M.vz / v;
  const ux = vh > 0.05 ? M.vx / vh : -Math.sin(M.yaw), uz = vh > 0.05 ? M.vz / vh : -Math.cos(M.yaw);
  const cg = Math.cos(g), sg = Math.sin(g), cb = Math.cos(M.bank), sb = Math.sin(M.bank);
  const hx = -ux * sg, hy = cg, hz = -uz * sg; // perpendiculaire à la trajectoire, vers le haut
  const rx = -uz, rz = ux; // vers la droite
  // (en virage la portance augmente : on ne s'écroule pas dès qu'on se penche)
  const Lv = L * (1 + 0.32 * sb * sb), lat = Lv * sb * 1.25;
  M.vx += (hx * Lv * cb + rx * lat - fx * D) * h;
  M.vy += (hy * Lv * cb - fy * D - G) * h;
  M.vz += (hz * Lv * cb + rz * lat - fz * D) * h;
  M.x += M.vx * h; M.y += M.vy * h; M.z += M.vz * h;
  const vh2 = Math.hypot(M.vx, M.vz);
  if (vh2 > 1.5) {
    const but = Math.atan2(-M.vx, -M.vz);
    let d = but - M.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    M.yaw += d * Math.min(1, h * 9);
  }
  M.pente = Math.atan2(M.vy, vh2);
  M.v = Math.hypot(vh2, M.vy);
}
