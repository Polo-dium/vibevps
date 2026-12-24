#!/usr/bin/env node
// AUTRES VILLES (18/12/2026, demande de Polo : « commencer par Chamonix, au
// pied du Mont Blanc, avec les reliefs ») — générateur GÉNÉRIQUE d'un monde
// de montagne / de ville hors de Lyon, sans rien de lyonnais :
//   - relief réel (tuiles Terrarium d'AWS Open Data) : grille fine autour
//     de la ville + grille lointaine pour l'horizon (sommets jusqu'à ~45 km)
//   - OpenStreetMap (Overpass, `out geom`) : bâtiments, rues, rails,
//     remontées mécaniques, pistes de ski, eaux, forêts, glaciers, roche,
//     sommets et lieux-dits
// Tout est en MÈTRES RÉELS (scale = hScale = 1 : rescaleOsm n'y touche pas),
// repère du jeu : x = est, z = sud, origine = centre de la ville.
//
//   node tools/fetch-ville.mjs chamonix [sortie.json]
//
// Lancé par .github/workflows/villes.yml (les serveurs d'Overpass et d'AWS
// ne sont pas joignables depuis les sessions de développement), publié sur
// la branche `villes-data` ; le client le lit par ?ville=chamonix.
import fs from 'node:fs';
import { decodePng } from './relief.mjs';

const VILLES = {
  // centre : église Saint-Michel ; le Mont Blanc est à ~10 km au sud
  chamonix: {
    nom: 'Chamonix-Mont-Blanc', lat: 45.9237, lon: 6.8694,
    half: 11500, // demi-côté du monde jouable (m) : Mont Blanc, Aiguilles Rouges, Argentière, Les Houches
    osmHalf: 11500,
    far: 45000, // horizon : Grandes Jorasses, Grand Combin, Valais
    zoom: 13, farZoom: 10, res: 20, farRes: 250,
    ign: true, // côté français : RGE ALTI de l'IGN (aiguilles nettes)
  },
  // LES MONTS D'OR (24/12/2026, demande de Polo) : Limonest, Mont Verdun, Mont
  // Thou, Mont Cindre, Poleymieux, la Saône à Couzon. `loin` = la vraie ville de
  // Lyon (branche osm-data) réduite à des volumes, vue de là-haut. Les emprises
  // militaires sont EXCLUES (bâtiments, voies, clôtures) et leur relief lissé :
  // la base du jeu sera inventée, ailleurs et de zéro (docs/VISION).
  montsdor: {
    nom: 'les Monts d’Or', lat: 45.8385, lon: 4.7990,
    half: 4500, osmHalf: 4500,
    far: 36000,
    zoom: 14, farZoom: 10, res: 10, farRes: 200,
    ign: true, civil: true, loin: { lat: 45.7578, lon: 4.8320 },
  },
};

const id = process.argv[2] ?? 'chamonix';
const V = VILLES[id];
if (!V) throw new Error(`ville inconnue : ${id}`);
const OUT = process.argv[3] ?? `client/public/villes/${id}.json`;

const M_PER_LAT = 111132;
const M_PER_LON = 111320 * Math.cos((V.lat * Math.PI) / 180);
const toXZ = (lat, lon) => [(lon - V.lon) * M_PER_LON, (V.lat - lat) * M_PER_LAT];
const toLL = (x, z) => [V.lat - z / M_PER_LAT, V.lon + x / M_PER_LON];
const r1 = (v) => Math.round(v * 10) / 10;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

// ------------------------------------------------------------ relief
const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const tileX = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const tileY = (lat, z) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};
async function fetchTile(z, x, y) {
  let err;
  for (let k = 0; k < 5; k++) {
    try {
      const res = await fetch(TILE_URL(z, x, y), { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return decodePng(Buffer.from(await res.arrayBuffer()));
    } catch (e) { err = e; await sleep(1.5 * (k + 1)); }
  }
  throw err;
}
async function loadDem(half, zoom) {
  const [latN, lonW] = toLL(-half, -half), [latS, lonE] = toLL(half, half);
  const x0 = Math.floor(tileX(lonW, zoom)), x1 = Math.floor(tileX(lonE, zoom));
  const y0 = Math.floor(tileY(latN, zoom)), y1 = Math.floor(tileY(latS, zoom));
  const tiles = new Map();
  const jobs = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) jobs.push([tx, ty]);
  for (let i = 0; i < jobs.length; i += 8) {
    await Promise.all(jobs.slice(i, i + 8).map(async ([tx, ty]) => tiles.set(`${tx},${ty}`, await fetchTile(zoom, tx, ty))));
  }
  console.log(`  relief : ${tiles.size} tuiles Terrarium (zoom ${zoom})`);
  const pix = (gx, gy) => {
    const tx = Math.floor(gx / 256), ty = Math.floor(gy / 256);
    const t = tiles.get(`${tx},${ty}`);
    if (!t) return NaN;
    const i = ((gy - ty * 256) * t.w + (gx - tx * 256)) * t.bpp;
    return t.px[i] * 256 + t.px[i + 1] + t.px[i + 2] / 256 - 32768;
  };
  return (lat, lon) => {
    const fx = tileX(lon, zoom) * 256 - 0.5, fy = tileY(lat, zoom) * 256 - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
    return (pix(ix, iy) * (1 - u) + pix(ix + 1, iy) * u) * (1 - v) + (pix(ix, iy + 1) * (1 - u) + pix(ix + 1, iy + 1) * u) * v;
  };
}
// RGE ALTI de l'IGN (1 à 5 m, France seulement) par le WMS de la Géoplateforme
// (Licence Ouverte 2.0) : Terrarium lisse les aiguilles de 150 à 230 m
// (Midi 3 688 m au lieu de 3 842). Image BIL float32, hors France = −99 999
// → repli sur Terrarium. NxN requêtes de PX pixels (~6 m par pixel).
const IGN_WMS = 'https://data.geopf.fr/wms-r/wms';
async function loadIgn(half, N = 3, PX = 1280) {
  const [latN, lonW] = toLL(-half, -half), [latS, lonE] = toLL(half, half);
  const dLat = (latN - latS) / N, dLon = (lonE - lonW) / N;
  const tiles = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const n = latN - r * dLat, sth = n - dLat, w = lonW + c * dLon, e = w + dLon;
    const url = `${IGN_WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES&STYLES=&CRS=EPSG:4326&BBOX=${sth},${w},${n},${e}&WIDTH=${PX}&HEIGHT=${PX}&FORMAT=image/x-bil;bits=32`;
    let buf, err;
    for (let k = 0; k < 5 && !buf; k++) {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
        const b = Buffer.from(await res.arrayBuffer());
        if (!res.ok || b.length !== PX * PX * 4) throw new Error(`HTTP ${res.status} ${b.length} o ${b.subarray(0, 160).toString().replace(/\s+/g, ' ')}`);
        buf = b;
      } catch (e) { err = e; await sleep(5 * (k + 1)); }
    }
    if (!buf) throw err;
    // petit ou gros boutiste : on garde celui qui donne des altitudes plausibles
    const le = new Float32Array(PX * PX), be = new Float32Array(PX * PX);
    let okLe = 0, okBe = 0;
    for (let i = 0; i < PX * PX; i++) {
      le[i] = buf.readFloatLE(i * 4); be[i] = buf.readFloatBE(i * 4);
      if (le[i] > -500 && le[i] < 5000) okLe++;
      if (be[i] > -500 && be[i] < 5000) okBe++;
    }
    tiles.push({ n, w, a: okLe >= okBe ? le : be });
  }
  const px = PX, sLat = dLat / px, sLon = dLon / px;
  const pix = (t, i, j) => {
    const v = t.a[Math.min(px - 1, Math.max(0, j)) * px + Math.min(px - 1, Math.max(0, i))];
    return v > -1000 && v < 6000 ? v : NaN;
  };
  let valid = 0;
  for (const t of tiles) for (let i = 0; i < t.a.length; i += 97) if (t.a[i] > -1000 && t.a[i] < 6000) valid++;
  console.log(`  relief IGN : ${tiles.length} images de ${PX}² (${(dLat * M_PER_LAT / px).toFixed(1)} m/px), ${Math.round((100 * valid * 97) / (tiles.length * px * px))} % couvert`);
  return (lat, lon) => {
    const r = Math.floor((latN - lat) / dLat), c = Math.floor((lon - lonW) / dLon);
    if (r < 0 || c < 0 || r >= N || c >= N) return NaN;
    const t = tiles[r * N + c];
    const fy = (t.n - lat) / sLat - 0.5, fx = (lon - t.w) / sLon - 0.5;
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    return (pix(t, i, j) * (1 - u) + pix(t, i + 1, j) * u) * (1 - v) + (pix(t, i, j + 1) * (1 - u) + pix(t, i + 1, j + 1) * u) * v;
  };
}
// grille carrée centrée sur l'origine, z croissant puis x croissant ;
// valeurs Uint16 = (altitude − base) × scale
function grid(dem, half, res, base, scale) {
  const n = Math.ceil((2 * half) / res) + 1;
  const a = new Uint16Array(n * n);
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const [lat, lon] = toLL(-half + i * res, -half + j * res);
      let h = dem(lat, lon);
      if (!Number.isFinite(h)) h = base;
      lo = Math.min(lo, h); hi = Math.max(hi, h);
      a[j * n + i] = Math.max(0, Math.min(65535, Math.round((h - base) * scale)));
    }
  }
  return { res, n, half, base, scale, min: Math.round(lo), max: Math.round(hi), data: Buffer.from(a.buffer).toString('base64') };
}

// ------------------------------------------------------------ OSM
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];
const HEADERS = {
  'Content-Type': 'application/x-www-form-urlencoded',
  Accept: 'application/json',
  'User-Agent': 'vibevps-lyon-arcade/1.0 (+https://github.com/Polo-dium/vibevps)',
};
async function overpass(q) {
  let last;
  for (let round = 1; round <= 6; round++) {
    for (const url of ENDPOINTS) {
      try {
        console.log(`  Overpass ${url} (vague ${round})…`);
        const res = await fetch(url, { method: 'POST', headers: HEADERS, body: 'data=' + encodeURIComponent(q) });
        const txt = await res.text();
        if (!res.ok || txt.trimStart().startsWith('<')) {
          throw new Error(`HTTP ${res.status} ${txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)}`);
        }
        return JSON.parse(txt);
      } catch (e) { console.warn('  échec :', e.message); last = e; }
    }
    if (round < 6) await sleep(45 * round);
  }
  throw last;
}

const ptsOf = (geom) => geom.flatMap((g) => toXZ(g.lat, g.lon).map(r1));
// raboute les morceaux d'anneaux d'une relation (rôle outer / inner)
function rings(parts) {
  const out = [], left = parts.map((p) => p.slice());
  const same = (a, b) => Math.abs(a.lat - b.lat) < 1e-7 && Math.abs(a.lon - b.lon) < 1e-7;
  while (left.length) {
    let ring = left.shift();
    let grew = true;
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false;
      for (let k = 0; k < left.length; k++) {
        const s = left[k], end = ring[ring.length - 1];
        if (same(s[0], end)) { ring = ring.concat(s.slice(1)); left.splice(k, 1); grew = true; break; }
        if (same(s[s.length - 1], end)) { ring = ring.concat(s.slice(0, -1).reverse()); left.splice(k, 1); grew = true; break; }
      }
    }
    if (ring.length >= 4) out.push(ring);
  }
  return out;
}

function roadClass(t) {
  if (/^(motorway|trunk)$/.test(t)) return 8;
  if (/_link$/.test(t)) return 5.5;
  if (t === 'primary') return 8;
  if (t === 'secondary') return 7;
  if (/^(tertiary|residential|unclassified)$/.test(t)) return 5.5;
  if (/^(pedestrian|living_street)$/.test(t)) return 4.5;
  if (t === 'service' || t === 'track') return 3;
  return 2; // sentiers
}
function landKind(t) {
  if (t.natural === 'glacier') return 'glacier';
  if (t.landuse === 'forest' || t.natural === 'wood') return 'forest';
  if (t.natural === 'bare_rock' || t.natural === 'cliff') return 'rock';
  if (t.natural === 'scree' || t.natural === 'shingle') return 'scree';
  if (t.natural === 'scrub' || t.natural === 'heath') return 'scrub';
  if (/^(grassland|meadow)$/.test(t.natural ?? '') || /^(meadow|grass|farmland|recreation_ground|village_green)$/.test(t.landuse ?? '')) return 'meadow';
  if (/^(residential|commercial|retail|industrial)$/.test(t.landuse ?? '')) return 'town';
  return null;
}
function buildingHeight(t) {
  const h = parseFloat(t.height);
  if (h > 2 && h < 200) return r1(h);
  const lv = parseFloat(t['building:levels']);
  if (lv >= 1 && lv < 40) return r1(lv * 3 + 1.5);
  if (/^(house|detached|chalet|farm|cabin|hut|garage|shed|barn)$/.test(t.building)) return t.building === 'garage' || t.building === 'shed' ? 3.2 : 8;
  if (/^(apartments|hotel|commercial|retail|office|public)$/.test(t.building)) return 13;
  return 8;
}

function dedans(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  }
  return c;
}
// relief lissé dans une emprise : les mailles de dedans prennent peu à peu la
// moyenne de leurs voisines, le bord ne bouge pas (surface tendue)
function lisser(g, test) {
  const b = Buffer.from(g.data, 'base64');
  const a = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const f = Float32Array.from(a), cases = [];
  for (let j = 1; j < g.n - 1; j++) for (let i = 1; i < g.n - 1; i++) if (test(-g.half + i * g.res, -g.half + j * g.res)) cases.push(j * g.n + i);
  for (let k = 0; k < 1500; k++) for (const c of cases) f[c] = (f[c - 1] + f[c + 1] + f[c - g.n] + f[c + g.n]) / 4;
  for (const c of cases) a[c] = Math.round(f[c]);
  g.data = Buffer.from(a.buffer).toString('base64');
}
// LYON VU DE LOIN : chaque immeuble de la carte du jeu = un pavé orienté
// [x, z, demi-longueur, demi-largeur, cap ×100, hauteur], dans le repère de CE monde
async function villeAuLoin(origin) {
  const res = await fetch('https://raw.githubusercontent.com/Polo-dium/vibevps/osm-data/lyon-osm.json');
  if (!res.ok) throw new Error(`carte de Lyon : HTTP ${res.status}`);
  const d = await res.json(), s = 1 / (d.scale ?? 1), sh = 1 / (d.hScale ?? 1);
  // l'origine de la carte de Lyon, telle qu'écrite dans son fichier
  const [olat, olon] = d.origin ?? [V.loin.lat, V.loin.lon];
  const [ox, oz] = [(olon - origin[1]) * M_PER_LON, (origin[0] - olat) * M_PER_LAT];
  const out = [];
  for (const b of d.buildings) {
    const p = b.p;
    let aire = 0, cx = 0, cz = 0, L = 0, ux = 1, uz = 0;
    const n = p.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x0 = p[i * 2], z0 = p[i * 2 + 1], x1 = p[j * 2], z1 = p[j * 2 + 1];
      aire += x0 * z1 - x1 * z0; cx += x0; cz += z0;
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l > L) { L = l; ux = (x1 - x0) / l; uz = (z1 - z0) / l; }
    }
    aire = Math.abs(aire / 2) * s * s; cx /= n; cz /= n;
    const h = (b.h ?? 12) * sh;
    if (aire < 140 && h < 30) continue;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const dx = p[i * 2] - cx, dz = p[i * 2 + 1] - cz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
      a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v);
    }
    const um = (a0 + a1) / 2, vm = (b0 + b1) / 2;
    const x = (cx + um * ux - vm * uz) * s + ox, z = (cz + um * uz + vm * ux) * s + oz;
    out.push(Math.round(x), Math.round(z), Math.round((a1 - a0) / 2 * s), Math.round((b1 - b0) / 2 * s), Math.round(Math.atan2(uz, ux) * 100), Math.round(h));
  }
  console.log(`  Lyon au loin : ${out.length / 6} volumes`);
  return out;
}

async function main() {
  const t0 = Date.now();
  console.log(`Monde « ${V.nom} » : ${V.half * 2 / 1000} km de côté, horizon ${V.far / 1000} km`);
  // relief fin et lointain, même base (le fond de vallée le plus bas)
  const terr = await loadDem(V.half, V.zoom);
  let ign = null;
  if (V.ign) {
    try { ign = await loadIgn(V.half); } catch (e) { console.warn('  relief IGN indisponible, Terrarium seul :', e.message); }
  }
  const demN = ign ? (lat, lon) => { const v = ign(lat, lon); return Number.isFinite(v) ? v : terr(lat, lon); } : terr;
  const demF = await loadDem(V.far, V.farZoom);
  let base = Infinity;
  for (let j = -V.half; j <= V.half; j += 200) for (let i = -V.half; i <= V.half; i += 200) {
    const h = demN(...toLL(i, j)); if (Number.isFinite(h)) base = Math.min(base, h);
  }
  base = Math.floor(base) - 5;
  const relief = grid(demN, V.half, V.res, base, 10);
  const far = grid(demF, V.far, V.farRes, Math.min(base, 300), 5);
  console.log(`  relief : ${relief.n}² (${relief.min} → ${relief.max} m), horizon ${far.n}² (${far.min} → ${far.max} m)`);

  const [s, w] = toLL(-V.osmHalf, V.osmHalf), [n, e] = toLL(V.osmHalf, -V.osmHalf); // toLL(x, z) : z > 0 = sud
  const B = `${s},${w},${n},${e}`;
  // trois requêtes plus courtes : un serveur chargé en accepte une à la fois
  const QS = [
    `[out:json][timeout:180];(
    way["building"](${B}); relation["building"](${B});
  );out geom;`,
    `[out:json][timeout:180];(
    way["highway"](${B});
    way["railway"~"^(rail|narrow_gauge|rack|funicular|light_rail)$"](${B});
    way["aerialway"](${B});
    way["piste:type"](${B}); relation["piste:type"](${B});
  );out geom;`,
    `[out:json][timeout:180];(
    way["natural"~"^(water|glacier|wood|bare_rock|scree|shingle|scrub|heath|grassland)$"](${B});
    relation["natural"~"^(water|glacier|wood|bare_rock|scree|grassland)$"](${B});
    way["landuse"~"^(forest|meadow|grass|farmland|residential|commercial|retail|industrial|recreation_ground|village_green)$"](${B});
    relation["landuse"~"^(forest|meadow|residential)$"](${B});
    way["waterway"~"^(river|stream|riverbank)$"](${B});
    node["natural"~"^(peak|saddle)$"](${B});
    node["place"~"^(town|village|hamlet|locality)$"](${B});
  );out geom;`,
  ];
  if (V.civil) QS.push(`[out:json][timeout:180];(
    way["landuse"="military"](${B}); relation["landuse"="military"](${B});
    way["military"](${B}); relation["military"](${B});
    way["landuse"~"^(vineyard|orchard|quarry|cemetery)$"](${B});
    way["barrier"~"^(wall|hedge)$"](${B});
    node["natural"="tree"](${B});
    node["amenity"="place_of_worship"](${B});
    nwr["historic"~"^(castle|manor|ruins|tower|wayside_cross|monument)$"](${B});
    nwr["sport"~"shooting"](${B}); nwr["leisure"="shooting_range"](${B});
    nwr["tourism"~"^(viewpoint|attraction|museum)$"](${B});
    way["highway"="raceway"](${B});
  );out geom;`);
  const data = { elements: [] };
  const vus = new Set();
  for (const q of QS) for (const el of (await overpass(q)).elements) {
    const k = el.type + el.id;
    if (!vus.has(k)) { vus.add(k); data.elements.push(el); }
  }
  console.log(`  OSM : ${data.elements.length} éléments`);

  // EMPRISES MILITAIRES : tout ce qui y touche est écarté, relief lissé dessus
  const milit = [];
  if (V.civil) for (const el of data.elements) {
    const t = el.tags ?? {};
    if (t.landuse !== 'military' && !t.military) continue;
    el.exclu = true;
    if (el.type === 'way' && el.geometry?.length >= 4) milit.push(ptsOf(el.geometry));
    if (el.type === 'relation') for (const r of rings((el.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry))) milit.push(ptsOf(r));
  }
  const dansMilit = (x, z) => milit.some((p) => dedans(p, x, z));
  if (milit.length) {
    lisser(relief, dansMilit);
    let n0 = 0;
    for (const el of data.elements) {
      if (el.type === 'way' && (el.tags?.highway || el.tags?.building || el.tags?.barrier) && el.geometry) {
        const p = ptsOf(el.geometry);
        let dans = 0;
        for (let i = 0; i < p.length; i += 2) if (dansMilit(p[i], p[i + 1])) dans++;
        // une route publique qui longe la clôture reste ; le reste part
        if (dans > (el.tags.highway && /^(primary|secondary|tertiary|unclassified|residential)$/.test(el.tags.highway) && el.tags.access !== 'private' && el.tags.access !== 'no' ? p.length / 2 * 0.6 : 0)) { el.exclu = true; n0++; }
      }
      if (el.type === 'node' && dansMilit(...toXZ(el.lat, el.lon))) el.exclu = true;
    }
    console.log(`  zones exclues : ${milit.length}, ${n0} objets écartés`);
  }

  const out = {
    attribution: '© OpenStreetMap contributors (ODbL) · relief : IGN RGE ALTI (Licence Ouverte 2.0) et Terrarium / AWS Open Data (SRTM, ASTER…)',
    version: 1, ville: id, nom: V.nom, origin: [V.lat, V.lon], scale: 1, hScale: 1, bound: V.half,
    relief, far, buildings: [], roads: [], rails: [], aerialways: [], pistes: [], water: [], rivers: [], land: [], peaks: [], places: [],
  };
  if (V.civil) Object.assign(out, { murets: [], arbres: [], eglises: [], lieux: [] });
  for (const el of data.elements) {
    if (el.exclu) continue;
    const t = el.tags ?? {};
    // lieux remarquables : [x, z, genre, nom] (château, stand de tir, point de vue…)
    if (V.civil && (t.historic || t.sport || t.leisure === 'shooting_range' || t.tourism)) {
      const g = el.type === 'node' ? [el] : el.geometry ?? (el.members ?? []).flatMap((m) => m.geometry ?? []);
      const k = /shooting/.test(t.sport ?? '') || t.leisure === 'shooting_range' ? 'tir' : t.historic ?? t.tourism;
      if (g.length && k) {
        const [x, z] = toXZ(g.reduce((a, q) => a + q.lat, 0) / g.length, g.reduce((a, q) => a + q.lon, 0) / g.length).map(r1);
        out.lieux.push([x, z, k, t.name ?? '']);
        console.log(`  lieu : ${k} « ${t.name ?? ''} » ${x}, ${z}${t.wikipedia ? ` (${t.wikipedia})` : ''}`);
      }
    }
    if (el.type === 'node') {
      const [x, z] = toXZ(el.lat, el.lon).map(r1);
      if (V.civil && t.natural === 'tree') { out.arbres.push(x, z); continue; }
      if (V.civil && t.amenity) { if (/christian/.test(t.religion ?? 'christian')) out.eglises.push([x, z, t.name ?? '']); continue; }
      if (t.natural === 'peak' && t.name) out.peaks.push([x, z, Math.round(parseFloat(t.ele) || 0), t.name]);
      else if (t.place && t.name) out.places.push([x, z, t.name, t.place]);
      continue;
    }
    // anneaux d'un polygone (way fermée ou relation multipolygone)
    const polys = () => {
      if (el.type === 'way') return el.geometry?.length >= 4 ? [{ p: ptsOf(el.geometry) }] : [];
      const outer = rings((el.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => m.geometry));
      const inner = rings((el.members ?? []).filter((m) => m.role === 'inner' && m.geometry).map((m) => m.geometry));
      return outer.map((r, k) => ({ p: ptsOf(r), holes: k === 0 && inner.length ? inner.map(ptsOf) : undefined }));
    };
    if (t.building && t.building !== 'no' && t.location !== 'underground') {
      for (const { p, holes } of polys()) {
        const b = { p, h: buildingHeight(t) };
        if (holes) b.holes = holes;
        if (t.building !== 'yes') b.k = t.building;
        if (t['roof:shape']) b.rs = t['roof:shape'];
        if (t.name) b.n = t.name;
        if (V.civil && t.amenity === 'place_of_worship') b.k = 'church';
        out.buildings.push(b);
      }
      continue;
    }
    if (el.type === 'way' && t.highway && el.geometry) {
      if (/^(proposed|construction|platform|elevator|corridor|bus_stop)$/.test(t.highway) || t.area === 'yes') continue;
      const r = { w: roadClass(t.highway), p: ptsOf(el.geometry) };
      if (t.oneway === 'yes') r.o = 1;
      if (t.tunnel && t.tunnel !== 'no') r.t = 1;
      if (t.bridge && t.bridge !== 'no') r.b = 1;
      if (/^(motorway|trunk)/.test(t.highway)) r.m = 1;
      if (t.name) r.n = t.name;
      if (V.civil && t.ref) r.ref = t.ref;
      const ln = parseInt(t.lanes, 10);
      if (ln >= 1 && ln <= 8) r.ln = ln;
      if (t.highway === 'track' || t.highway === 'path' || t.highway === 'footway') r.s = 1; // chemin
      out.roads.push(r);
      // une route peut aussi être une piste (`piste:type` sur une piste forestière)
    }
    if (el.type === 'way' && t.railway && el.geometry) {
      const r = { p: ptsOf(el.geometry), k: t.railway };
      if (t.tunnel && t.tunnel !== 'no') r.t = 1;
      if (t.bridge && t.bridge !== 'no') r.b = 1;
      if (t.name) r.n = t.name;
      out.rails.push(r);
      continue;
    }
    if (el.type === 'way' && t.aerialway && el.geometry && !/^(station|pylon|goods)$/.test(t.aerialway)) {
      out.aerialways.push({ p: ptsOf(el.geometry), k: t.aerialway, n: t.name });
      continue;
    }
    if (t['piste:type'] && el.type === 'way' && el.geometry) {
      out.pistes.push({ p: ptsOf(el.geometry), k: t['piste:type'], d: t['piste:difficulty'], n: t['piste:name'] ?? t.name, a: t.area === 'yes' ? 1 : undefined });
      continue;
    }
    if (t.natural === 'water' || t.waterway === 'riverbank') {
      for (const { p, holes } of polys()) out.water.push(holes ? { p, holes } : { p });
      continue;
    }
    if ((t.waterway === 'river' || t.waterway === 'stream') && el.geometry) {
      const wd = parseFloat(t.width);
      out.rivers.push({ p: ptsOf(el.geometry), w: wd > 0 ? wd : t.waterway === 'river' ? 18 : 3, n: t.name });
      continue;
    }
    if (V.civil && t.barrier && el.geometry) { out.murets.push({ k: t.barrier === 'hedge' ? 'h' : 'm', p: ptsOf(el.geometry) }); continue; }
    const k = (V.civil && /^(vineyard|orchard|quarry|cemetery)$/.test(t.landuse ?? '') ? t.landuse : null) ?? landKind(t);
    if (k) for (const { p, holes } of polys()) out.land.push(holes ? { k, p, holes } : { k, p });
  }
  if (V.loin) out.loin = await villeAuLoin(out.origin);
  fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  const mo = (fs.statSync(OUT).size / 1e6).toFixed(1);
  console.log(`OK : ${out.buildings.length} bâtiments, ${out.roads.length} voies, ${out.aerialways.length} remontées, ${out.pistes.length} pistes, ${out.land.length} sols, ${out.peaks.length} sommets → ${OUT} (${mo} Mo, ${Math.round((Date.now() - t0) / 1000)} s)`);
}
await main();
