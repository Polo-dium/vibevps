// LA VRAIE COLLINE DE FOURVIÈRE (21/12/2026) : altitudes de l'IGN (RGE ALTI,
// grille de 8 m, client/public/fourviere.json, tools/fetch-fourviere.mjs) à la
// place de la grille SRTM de 20 m floutée de lyon-osm.json, qui rabotait la
// colline de 10 à 15 m et effaçait le ravin du Rosaire. Données pures, lues par
// le client (cityReal.js) et le serveur (hauteur des tags, db.js).
const QUAI_M = 168; // altitude des quais = hauteur 0 du jeu (tools/relief.mjs)
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

function octets(b64) {
  const bin = atob(b64), o = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
  return new DataView(o.buffer);
}

// { h(x, z) hauteur de jeu, w(x, z) poids 0 → 1 (raccord de 200 m avec le relief
// de la ville ; 60 m côté Saône, déjà plate) }
export function collineFourviere(json) {
  const r = json?.relief;
  if (!r?.data) return null;
  const v = octets(r.data), g = new Float32Array(r.nx * r.nz);
  for (let k = 0; k < g.length; k++) {
    const d = v.getUint16(k * 2, true) / r.scale - QUAI_M;
    g[k] = Math.max(0, d) * smooth(1.5, 7, d); // le Vieux Lyon rejoint la plaine
  }
  const x1 = r.x0 + (r.nx - 1) * r.res, z1 = r.z0 + (r.nz - 1) * r.res;
  const w = (x, z) => {
    if (x <= r.x0 || x >= x1 || z <= r.z0 || z >= z1) return 0;
    return Math.min(smooth(0, 200, x - r.x0), smooth(0, 60, x1 - x), smooth(0, 200, z - r.z0), smooth(0, 200, z1 - z));
  };
  const h = (x, z) => {
    const fx = (x - r.x0) / r.res, fz = (z - r.z0) / r.res;
    const i = Math.max(0, Math.min(r.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(r.nz - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), t = Math.max(0, Math.min(1, fz - j)), k = j * r.nx + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - t) + (g[k + r.nx] * (1 - u) + g[k + r.nx + 1] * u) * t;
  };
  return { h, w, rect: { x0: r.x0, z0: r.z0, x1, z1 } };
}

// Relief de la ville (champ `relief` de lyon-osm.json), pour le serveur
export function reliefVille(relief) {
  const { n, res, half, scale } = relief, v = octets(relief.data);
  const g = (i, j) => v.getUint16((j * n + i) * 2, true) / scale;
  return (x, z) => {
    const fx = (x + half) / res, fz = (z + half) / res;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, t = fz - j;
    return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - t) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * t;
  };
}
