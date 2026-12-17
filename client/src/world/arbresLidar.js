// ARBRES RÉELS DE LYON (17/12/2026, « s'approcher de Google Earth, en plus
// net », Polo) : chaque arbre de la carte relevé dans le LiDAR 2023 de la
// Métropole de Lyon (hauteur de végétation = surface − terrain, cimes,
// houppiers : tools/lidar/arbres.py, lancé par l'action lidar.yml) →
// public/arbres-lidar.bin, ~120 000 arbres, 6 octets chacun :
// 'ARB1', uint32 n, puis [int16 x×5, int16 z×5, uint8 h×4, uint8 r×10]
// en coordonnées JEU (mètres, origine Bellecour, même projection que
// tools/fetch-osm.mjs). Données : Licence Ouverte 2.0 — « Métropole de
// Lyon — CRAIG » (crédits de la carte).
//
// buildGreenery (cityReal.js) remplace alors ses arbres inventés par ceux-ci
// (sauf Bellecour et les places dessinées), à leur vraie hauteur et à la
// vraie largeur de leur couronne. `?nolidar` revient aux arbres inventés.

export async function chargerArbresLidar() {
  if (typeof location !== 'undefined' && /[?&]nolidar/.test(location.search)) return null;
  try {
    const res = await fetch('/arbres-lidar.bin');
    if (!res.ok) return null;
    return lireArbres(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export function lireArbres(buf) {
  const dv = new DataView(buf);
  if (buf.byteLength < 8 || String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'ARB1') return null;
  const n = dv.getUint32(4, true);
  if (buf.byteLength < 8 + n * 6) return null;
  const x = new Float32Array(n), z = new Float32Array(n), h = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0, o = 8; i < n; i++, o += 6) {
    x[i] = dv.getInt16(o, true) / 5;
    z[i] = dv.getInt16(o + 2, true) / 5;
    h[i] = dv.getUint8(o + 4) / 4;
    r[i] = dv.getUint8(o + 5) / 10;
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i];
    if (z[i] < z0) z0 = z[i]; if (z[i] > z1) z1 = z[i];
  }
  return { n, x, z, h, r, box: { x0, x1, z0, z1 } };
}

// Gabarit des arbres du jeu (trees.js) : un platane d'échelle 1 fait ~6,5 m
// de haut pour ~2,2 m de rayon de couronne ; un cèdre ~1,9 m de rayon
export const ARBRE_H = 6.5, ARBRE_R = 2.2;
