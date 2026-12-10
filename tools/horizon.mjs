#!/usr/bin/env node
// HORIZON RÉEL DE LYON (10/12/2026, demande de Polo : « un rendu plat qui
// corresponde à ce qu'on verrait depuis Lyon »). Lancer de rayons sur le
// modèle numérique de terrain (tuiles Terrarium, AWS Open Data, comme
// tools/relief.mjs) depuis Bellecour, dans 2048 directions, de 4 à 260 km :
// Monts d'Or, Monts du Lyonnais, Pilat, Bugey, Chartreuse, Vercors,
// Belledonne et le Mont Blanc tombent à leur vraie place, à leur vraie
// hauteur apparente (courbure de la Terre et réfraction comprises).
//
// Sortie : client/public/horizon.json (ou le chemin donné) —
//   { version: 1, n, bins: [[d0, d1] km…], h0, data }
//   data = base64 d'un Uint8Array RGBA de n × bins.length texels, rangé
//   couche par couche (de la plus proche à la plus lointaine) puis par
//   azimut (0 = nord, sens horaire) :
//     R = angle apparent du point le plus haut de la couche, (deg + 1) / 6
//     G = altitude de ce point / 4900 m
//     B = distance (log) : ln(d / 4 km) / ln(65)
//   Prêt à charger tel quel dans une DataTexture (world/horizon.js).
//
//   node tools/horizon.mjs [sortie.json]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng } from './relief.mjs';

const LAT0 = 45.7578, LON0 = 4.8320; // Bellecour (même origine que la carte)
const M_PER_LAT = 111132;
const M_PER_LON = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);
const H0 = 200; // œil : quais (~168 m) + une trentaine de mètres
const R_EARTH = 6371000, K_REFR = 0.13;
const N = 2048;
const BINS = [[4, 12], [12, 35], [35, 95], [95, 260]]; // km
const D_MIN = 4000, D_MAX = 260000;
const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;

const tileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const tileY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

async function fetchTile(z, x, y) {
  let err;
  for (let k = 0; k < 4; k++) {
    try {
      const res = await fetch(TILE_URL(z, x, y), { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return decodePng(Buffer.from(await res.arrayBuffer()));
    } catch (e) {
      err = e;
      await new Promise((r) => setTimeout(r, 1500 * (k + 1)));
    }
  }
  throw err;
}

// MNT d'un zoom donné sur une emprise (lat/lon) : altitude bilinéaire (m)
async function dem(zoom, radiusM) {
  const dLat = radiusM / M_PER_LAT, dLon = radiusM / M_PER_LON(LAT0 + Math.sign(1) * dLat);
  const x0 = Math.floor(tileX(LON0 - dLon, zoom)), x1 = Math.floor(tileX(LON0 + dLon, zoom));
  const y0 = Math.floor(tileY(LAT0 + dLat, zoom)), y1 = Math.floor(tileY(LAT0 - dLat, zoom));
  const tiles = new Map();
  const jobs = [];
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) jobs.push([tx, ty]);
  }
  // 6 téléchargements à la fois
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(jobs.slice(i, i + 6).map(async ([tx, ty]) => tiles.set(`${tx},${ty}`, await fetchTile(zoom, tx, ty))));
  }
  console.log(`  zoom ${zoom} : ${tiles.size} tuiles (rayon ${Math.round(radiusM / 1000)} km)`);
  const pix = (gx, gy) => {
    const tx = Math.floor(gx / 256), ty = Math.floor(gy / 256);
    const t = tiles.get(`${tx},${ty}`);
    if (!t) return 0;
    const i = ((gy - ty * 256) * t.w + (gx - tx * 256)) * t.bpp;
    return t.px[i] * 256 + t.px[i + 1] + t.px[i + 2] / 256 - 32768;
  };
  return (lat, lon) => {
    const fx = tileX(lon, zoom) * 256 - 0.5, fy = tileY(lat, zoom) * 256 - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
    return (pix(ix, iy) * (1 - u) + pix(ix + 1, iy) * u) * (1 - v) +
      (pix(ix, iy + 1) * (1 - u) + pix(ix + 1, iy + 1) * u) * v;
  };
}

// Lancer de rayons : pour chaque azimut et chaque couche de distance, le
// point de plus grand angle apparent (altitude, distance)
export function traceHorizon(near, far, { n = N, bins = BINS } = {}) {
  const L = bins.length;
  const ang = new Float32Array(L * n).fill(-1);
  const alt = new Float32Array(L * n), dist = new Float32Array(L * n);
  for (let a = 0; a < n; a++) {
    const az = (a / n) * Math.PI * 2;
    const sa = Math.sin(az), ca = Math.cos(az);
    for (let d = D_MIN; d <= D_MAX; d += Math.max(60, d * 0.004)) {
      const lat = LAT0 + (d * ca) / M_PER_LAT;
      const lon = LON0 + (d * sa) / M_PER_LON(lat);
      const h = d < 30000 ? near(lat, lon) : far(lat, lon);
      const drop = (d * d) / (2 * R_EARTH) * (1 - K_REFR);
      const deg = (Math.atan2(h - drop - H0, d) * 180) / Math.PI;
      const km = d / 1000;
      let b = 0;
      while (b < L - 1 && km >= bins[b][1]) b++;
      const k = b * n + a;
      if (deg > ang[k]) { ang[k] = deg; alt[k] = h; dist[k] = km; }
    }
  }
  return { ang, alt, dist, n, L };
}

export function packHorizon({ ang, alt, dist, n, L }, bins = BINS) {
  const px = new Uint8Array(L * n * 4);
  const lnMax = Math.log(260 / 4);
  for (let k = 0; k < L * n; k++) {
    const d = dist[k] || bins[Math.floor(k / n)][0];
    px[k * 4] = Math.round(Math.min(1, Math.max(0, (ang[k] + 1) / 6)) * 255);
    px[k * 4 + 1] = Math.round(Math.min(1, Math.max(0, alt[k] / 4900)) * 255);
    px[k * 4 + 2] = Math.round(Math.min(1, Math.max(0, Math.log(d / 4) / lnMax)) * 255);
    px[k * 4 + 3] = 255;
  }
  return { version: 1, n, bins, h0: H0, data: Buffer.from(px).toString('base64') };
}

// Contrôle : le point le plus haut des Alpes doit être le massif du Mont
// Blanc, plein est (azimut ~87°), à ~160 km
export function checkHorizon({ ang, alt, dist, n, L }) {
  const k0 = (L - 1) * n;
  let best = 0;
  for (let a = 0; a < n; a++) if (alt[k0 + a] > alt[k0 + best]) best = a;
  return { az: +((best / n) * 360).toFixed(1), alt: Math.round(alt[k0 + best]), km: Math.round(dist[k0 + best]), deg: +ang[k0 + best].toFixed(2) };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const out = process.argv[2] ?? path.join(here, '..', 'client', 'public', 'horizon.json');
  console.log('Horizon de Lyon : téléchargement du relief…');
  const near = await dem(11, 31000);
  const far = await dem(9, D_MAX + 5000);
  const t0 = Date.now();
  const h = traceHorizon(near, far);
  const chk = checkHorizon(h);
  console.log(`  ${N} azimuts en ${Date.now() - t0} ms — plus haut sommet lointain : az ${chk.az}°, ${chk.alt} m à ${chk.km} km (${chk.deg}°)`);
  if (chk.az < 70 || chk.az > 105 || chk.alt < 4000) throw new Error('horizon incohérent (Mont Blanc introuvable plein est)');
  fs.writeFileSync(out, JSON.stringify(packHorizon(h)));
  console.log(`  → ${out}`);
}
