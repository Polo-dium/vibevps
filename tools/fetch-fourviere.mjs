#!/usr/bin/env node
// LA COLLINE DE FOURVIÈRE EN VRAI (21/12/2026) : le relief de la ville est une
// grille de 20 m tirée du SRTM et floutée (les montées, les murs et le ravin
// du Rosaire y disparaissent). Ce script relève, sur la seule colline :
//   - le terrain nu de l'IGN (RGE ALTI, 1 m, Licence Ouverte 2.0) moyenné sur
//     une grille de 8 m : altitudes NGF, le client en fait des hauteurs de jeu
//   - les deux funiculaires (tracé, tunnels, gares) d'OpenStreetMap, absents
//     de lyon-osm.json, et le détail de la basilique
//
//   node tools/fetch-fourviere.mjs [sortie.json]
//
// Lancé par .github/workflows/fourviere.yml (serveurs injoignables depuis les
// sessions de développement), publié sur la branche `fourviere-data` puis
// recopié et versionné dans client/public/fourviere.json après contrôle.
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2] ?? 'client/public/fourviere.json';
// même projection que tools/fetch-osm.mjs, en mètres réels (échelle 1:1)
const LAT0 = 45.7578, LON0 = 4.8320;
const M_PER_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180), M_PER_LAT = 111132;
const toXZ = (lat, lon) => [Math.round((lon - LON0) * M_PER_LON * 10) / 10, Math.round((LAT0 - lat) * M_PER_LAT * 10) / 10];
const toLL = (x, z) => [LAT0 - z / M_PER_LAT, LON0 + x / M_PER_LON];
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

const RES = 8, X0 = -1560, Z0 = -1200, NX = 151, NZ = 226; // → x −360, z 600

async function relief() {
  const F = 4, W = NX * F, H = NZ * F; // un pixel = 2 m, centré autour des nœuds
  const [n, w] = toLL(X0 - RES / 2, Z0 - RES / 2), [s, e] = toLL(X0 - RES / 2 + NX * RES, Z0 - RES / 2 + NZ * RES);
  const url = `https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326&BBOX=${s},${w},${n},${e}&WIDTH=${W}&HEIGHT=${H}&FORMAT=image/x-bil;bits=32`;
  let buf, err;
  for (let k = 0; k < 6 && !buf; k++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      const b = Buffer.from(await res.arrayBuffer());
      if (!res.ok || b.length !== W * H * 4) throw new Error(`HTTP ${res.status} ${b.length} o ${b.subarray(0, 200)}`);
      buf = b;
    } catch (x) { err = x; console.warn(x.message); await sleep(5 * (k + 1)); }
  }
  if (!buf) throw err;
  const le = buf.readFloatLE(0), read = le > 100 && le < 500 ? 'readFloatLE' : 'readFloatBE';
  const alt = new Uint16Array(NX * NZ);
  let lo = 1e9, hi = -1e9;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    let a = 0;
    for (let v = 0; v < F; v++) for (let u = 0; u < F; u++) a += buf[read](((j * F + v) * W + i * F + u) * 4);
    a /= F * F;
    lo = Math.min(lo, a); hi = Math.max(hi, a);
    alt[j * NX + i] = Math.round(a * 50);
  }
  console.log(`relief ${NX}×${NZ}, ${lo.toFixed(1)} → ${hi.toFixed(1)} m NGF`);
  if (!(lo > 140 && hi > 280 && hi < 340)) throw new Error('altitudes invraisemblables');
  return { x0: X0, z0: Z0, res: RES, nx: NX, nz: NZ, scale: 50, data: Buffer.from(alt.buffer).toString('base64') };
}

const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
async function overpass(q) {
  let last;
  for (let round = 1; round <= 6; round++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': 'vibevps-lyon-arcade/1.0 (+https://github.com/Polo-dium/vibevps)' } });
        const t = await res.text();
        if (!res.ok || t.trimStart().startsWith('<')) throw new Error(`HTTP ${res.status}`);
        return JSON.parse(t).elements;
      } catch (e) { console.warn(url, e.message); last = e; }
    }
    await sleep(30 * round);
  }
  throw last;
}

const B = '45.7530,4.8120,45.7665,4.8290', S = '45.7600,4.8200,45.7640,4.8260';
const els = await overpass(`[out:json][timeout:120];(
  way["railway"~"funicular"](${B});
  way["disused:railway"](${B});
  node["railway"](${B});
  way["railway"="platform"](${B});
  way["public_transport"](${B});
  way["building"~"train_station|station"](${B});
  way["building:part"](${S});
  way["historic"](${S});
  way["barrier"~"wall|retaining_wall|fence"](${S});
  way["tourism"](${S});
  node["tourism"](${S});
  node["entrance"](${S});
  way["building"]["name"](${S});
);out tags geom;`);
const osm = els.map((e) => ({ t: e.type, tags: e.tags, p: e.type === 'node' ? toXZ(e.lat, e.lon) : (e.geometry ?? []).flatMap((g) => toXZ(g.lat, g.lon)) }));
console.log(`${osm.length} éléments OSM`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ attribution: '© OpenStreetMap contributors (ODbL) · relief : IGN RGE ALTI (Licence Ouverte 2.0)', relief: await relief(), osm }));
console.log(`OK : ${OUT} (${(fs.statSync(OUT).size / 1000).toFixed(0)} ko)`);
