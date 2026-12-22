// NUIT DE SURVIE (22/12/2026) — règles PURES de l'invasion en ville : élimination
// discrète, bouteille lancée, refuge à barricader. Testé par tools/test-survie.mjs.
export const SURVIE = {
  dosPortee: 1.9, dosAngle: 1.75, // m ; rad depuis le regard du zombie (au-delà = dans son dos)
  bouteilles: 3, bouteillesMax: 5, tousLes: 4, // une de plus tous les 4 zombies, et à chaque élimination discrète
  jet: 17, monte: 0.22, g: 13, // m/s, rad ajoutés au regard
  verre: 30, alarme: 60, alarmeDuree: 9, // portées du bruit (m), durée (s)
  planches: 6, clouer: 0.35, arracher: 1.6, entre: 3.2, marteau: 14, // s (clouer ; premier arrachage ; entre deux planches, quel que soit le nombre de zombies), portée du bruit
  opaque: 4, // à partir de 4 planches on ne voit plus à travers la porte
};
// est-on dans le dos du zombie, à portée de main ? (cap : regard vers −z)
export function dansLeDos(zx, zz, cap, x, z) {
  const dx = x - zx, dz = z - zz, d = Math.hypot(dx, dz);
  if (d > SURVIE.dosPortee || d < 1e-3) return false;
  const c = (-Math.sin(cap) * dx - Math.cos(cap) * dz) / d;
  return c < Math.cos(SURVIE.dosAngle);
}
// vol d'une bouteille : touche(x, y, z) → objet heurté ou null ; rend { p, quoi }
export function volBouteille(b, dt, touche) {
  const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.2)), h = dt / n;
  for (let i = 0; i < n; i++) {
    b.vy -= SURVIE.g * h;
    b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
    const quoi = touche(b.x, b.y, b.z);
    if (quoi) return quoi;
  }
  return null;
}
// PORTE d'un refuge : (x, z) au milieu du passage, (nx, nz) vers dehors, w large.
// Où doit aller celui qui est en (ax, az) pour rejoindre (bx, bz) de l'autre côté ?
// → null si même côté ; sinon { x, z, porte: true si l'on est au seuil }
export function parLaPorte(r, ax, az, bx, bz) {
  const da = r.dedans(ax, az), db = r.dedans(bx, bz);
  if (da === db) return null;
  const s = da ? -1 : 1; // côté où l'on se trouve
  const px = r.x + r.nx * 1.3 * s, pz = r.z + r.nz * 1.3 * s;
  // chacun son coin de porte (on ne s'empile pas au milieu)
  const bord = Math.max(0, r.w / 2 - 1.4);
  const long = Math.max(-bord, Math.min(bord, (ax - r.x) * r.nz - (az - r.z) * r.nx));
  const x = px + r.nz * long, z = pz - r.nx * long;
  return { x, z, seuil: Math.hypot(ax - x, az - z) < 0.9, sx: -r.nx * s, sz: -r.nz * s, ox: x - 2.8 * s * r.nx, oz: z - 2.8 * s * r.nz }; // o : point de sortie, 1,5 m derrière la porte
}
// un regard de (ax, az) à (bx, bz) passe-t-il par la porte barrée ?
export function regardBarre(r, ax, az, bx, bz) {
  if (r.n < SURVIE.opaque) return false;
  const da = (ax - r.x) * r.nx + (az - r.z) * r.nz, db = (bx - r.x) * r.nx + (bz - r.z) * r.nz;
  if (da * db >= 0) return false;
  const t = da / (da - db), x = ax + (bx - ax) * t - r.x, z = az + (bz - az) * t - r.z;
  return Math.abs(x * r.nz - z * r.nx) < r.w / 2 + 0.3;
}
