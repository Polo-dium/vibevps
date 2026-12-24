// Carrière de Couzon-au-Mont-d'Or (le grand bloc descendu en 1993) : relief à
// 1 m autour de la falaise, en plus de la grille de 10 m de montsdor.json.
// Source : IGN, Géoplateforme (Licence Ouverte 2.0) — LiDAR HD s'il répond
// (sol = MNT, dessus de la végétation = MNS), RGE ALTI sinon. L'hôte n'est
// joignable que depuis les machines de GitHub (.github/workflows/couzon.yml).
//   node tools/fetch-couzon.mjs <sortie.json>
// Sortie : { x0, z0, nx, nz, res, base, sol, veg } — sol en Uint16 base64
// ((altitude − base) × 20), veg en Uint8 (hauteur de végétation × 4),
// rangées de z croissant (vers le sud), coordonnées du monde des Monts d'Or.
import fs from 'node:fs';
const LAT0 = 45.8385, LON0 = 4.799; // origine de montsdor (tools/fetch-ville.mjs)
const M_LAT = 111320, M_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const ZONE = { x0: 1980, x1: 2520, z0: -2160, z1: -1440 }; // multiples de 180 m depuis le coin du monde (toutes les finesses du sol)
const WMS = 'https://data.geopf.fr/wms-r/wms';
const lat = (z) => LAT0 - z / M_LAT, lon = (x) => LON0 + x / M_LON;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const nx = ZONE.x1 - ZONE.x0, nz = ZONE.z1 - ZONE.z0;

async function couches() {
  const t = await (await fetch(`${WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities`, { signal: AbortSignal.timeout(120000) })).text();
  const n = [...t.matchAll(/<Name>([^<]*(?:LIDAR|ELEVATION)[^<]*)<\/Name>/g)].map((m) => m[1]);
  console.log('couches :', n.join('\n  '));
  return n;
}
async function image(layer) {
  const url = `${WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer}&STYLES=&CRS=EPSG:4326&BBOX=${lat(ZONE.z1)},${lon(ZONE.x0)},${lat(ZONE.z0)},${lon(ZONE.x1)}&WIDTH=${nx}&HEIGHT=${nz}&FORMAT=image/x-bil;bits=32`;
  let err;
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
      const b = Buffer.from(await r.arrayBuffer());
      if (!r.ok || b.length !== nx * nz * 4) throw new Error(`HTTP ${r.status}, ${b.length} o : ${b.subarray(0, 200)}`);
      const a = new Float32Array(nx * nz);
      let ok = 0;
      for (let i = 0; i < a.length; i++) { a[i] = b.readFloatLE(i * 4); if (a[i] > 100 && a[i] < 700) ok++; }
      console.log(`  ${layer} : ${((100 * ok) / a.length).toFixed(1)} % valides`);
      if (ok < a.length * 0.98) throw new Error('trop de trous');
      return a;
    } catch (e) { err = e; await sleep(4 * (k + 1)); }
  }
  console.warn('  ✗', layer, err.message);
  return null;
}
const noms = await couches();
const essayer = async (re) => { for (const n of noms.filter((n) => re.test(n))) { const a = await image(n); if (a) return a; } return null; };
const mnt = await essayer(/LIDAR.*MNT.*ELEV/i) || await image('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES');
const mns = await essayer(/LIDAR.*MNS.*ELEV/i);
if (!mnt) process.exit(1);
let lo = 1e9; for (const v of mnt) if (v > 0) lo = Math.min(lo, v);
const base = Math.floor(lo) - 1;
const sol = new Uint16Array(nx * nz), veg = new Uint8Array(nx * nz);
for (let i = 0; i < sol.length; i++) {
  sol[i] = Math.max(0, Math.round((mnt[i] - base) * 20));
  if (mns) veg[i] = Math.max(0, Math.min(255, Math.round((mns[i] - mnt[i]) * 4)));
}
fs.writeFileSync(process.argv[2], JSON.stringify({
  source: "IGN — Géoplateforme (Licence Ouverte 2.0)", x0: ZONE.x0, z0: ZONE.z0, nx, nz, res: 1, base,
  sol: Buffer.from(sol.buffer).toString('base64'), veg: mns ? Buffer.from(veg.buffer).toString('base64') : null,
}));
console.log('écrit', process.argv[2], fs.statSync(process.argv[2]).size, 'o, base', base);
