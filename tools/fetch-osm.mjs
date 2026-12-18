#!/usr/bin/env node
// Récupère les bâtiments et rues réels du centre de Lyon depuis OpenStreetMap
// (API Overpass) et produit client/public/lyon-osm.json, utilisé par le jeu
// pour construire la vraie ville. À lancer UNE FOIS sur le VPS :
//
//   node tools/fetch-osm.mjs
//
// Données © les contributeurs OpenStreetMap (ODbL).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRelief } from './relief.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'client', 'public', 'lyon-osm.json');

// Centre du monde = place Bellecour
const LAT0 = 45.7578;
const LON0 = 4.8320;
const SCALE = 0.5; // échelle de GÉNÉRATION (réglages du script éprouvés à 0,5) : le
// jeu remet la carte à son échelle au chargement (MAP_SCALE, shared/osmScale.js)
const M_PER_LON = 111320 * Math.cos((LAT0 * Math.PI) / 180);
const M_PER_LAT = 111132;
const H_SCALE = 0.6;

// Emprise : LE GRAND LYON — de la pointe de la Confluence (sud) au plateau
// de la Croix-Rousse (nord), de Fourvière (ouest) à Part-Dieu (est).
// ~2,3 × 2,8 km en jeu (échelle 0,5). Le JSON pèse plusieurs Mo : il est
// servi une fois puis mis en cache par le navigateur.
// Nord repoussé de 45,7790 à 45,7880 et est de 4,8600 à 4,8620 (11/12/2026) :
// le parc de la Tête d'Or était coupé en deux (lac compris) par le bord de
// la carte ; il y entre maintenant en entier, avec la Cité internationale.
const BBOX = '45.7310,4.8080,45.7880,4.8620'; // S, O, N, E

const QUERY = `
[out:json][timeout:300];
(
  way["building"](${BBOX});
  relation["building"](${BBOX});
  way["highway"~"^(motorway|trunk|motorway_link|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|residential|pedestrian|living_street|unclassified|service)$"](${BBOX});
  way["railway"~"^(rail|light_rail|narrow_gauge)$"](${BBOX});
  way["railway"="platform"](${BBOX});
  way["highway"~"^(footway|path|cycleway|steps)$"]["bridge"](${BBOX});
  way["highway"="steps"](${BBOX});
  way["railway"="tram"](${BBOX});
  node["railway"="tram_stop"](${BBOX});
  node["highway"="bus_stop"](${BBOX});
  way["waterway"="river"](${BBOX});
  way["natural"="water"](${BBOX});
  way["waterway"="riverbank"](${BBOX});
  relation["natural"="water"](${BBOX});
  relation["waterway"="riverbank"](${BBOX});
  way["leisure"~"^(park|garden|pitch|playground|recreation_ground|dog_park)$"](${BBOX});
  relation["leisure"~"^(park|garden|pitch|recreation_ground)$"](${BBOX});
  way["landuse"~"^(grass|recreation_ground|meadow|forest|cemetery|village_green|allotments|flowerbed)$"](${BBOX});
  relation["landuse"~"^(grass|recreation_ground|meadow|forest|cemetery)$"](${BBOX});
  way["natural"~"^(wood|scrub|grassland)$"](${BBOX});
  relation["natural"~"^(wood|scrub|grassland)$"](${BBOX});
  way["highway"~"^(footway|path|cycleway)$"](${BBOX});
  way["area:highway"~"^(pedestrian|footway)$"](${BBOX});
  relation["highway"~"^(pedestrian|footway)$"](${BBOX});
);
out body;
>;
out skel qt;
`;

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

// Overpass filtre les clients anonymes (HTTP 406) et limite par IP (429) :
// on s'identifie proprement et on réessaie par vagues espacées.
const HEADERS = {
  'Content-Type': 'application/x-www-form-urlencoded',
  Accept: 'application/json',
  'User-Agent': 'vibevps-lyon-arcade/1.0 (+https://github.com/Polo-dium/vibevps)',
};

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

function toXZ(lat, lon) {
  return [
    (lon - LON0) * M_PER_LON * SCALE,
    (LAT0 - lat) * M_PER_LAT * SCALE,
  ];
}

function r1(v) { return Math.round(v * 10) / 10; }

function hashCode(s) {
  let h = 0;
  for (let i = 0; i < String(s).length; i++) h = (h * 31 + String(s).charCodeAt(i)) >>> 0;
  return h;
}

function buildingHeight(tags, id) {
  if (tags?.height) {
    const h = parseFloat(String(tags.height).replace(',', '.'));
    if (Number.isFinite(h) && h > 2) return h * H_SCALE;
  }
  if (tags?.['building:levels']) {
    const lv = parseFloat(tags['building:levels']);
    if (Number.isFinite(lv) && lv > 0) return (lv * 3.1 + 2) * H_SCALE;
  }
  // Haussmannien par défaut, varié de façon déterministe
  return (15 + (hashCode(id) % 9)) * H_SCALE;
}

// CLASSE D'UN BÂTIMENT (champ facultatif `k`, 11/12/2026) : le client
// habille en immeuble moderne (toit-terrasse gris, façade de verre et de
// panneaux) ce qui n'est pas un immeuble ancien — sinon le centre commercial
// de la Part-Dieu sortait en toit de tuiles et façades haussmanniennes.
// 'c' commerce / bureaux / industrie / gare ; 'e' équipement (école,
// université, hôpital, gymnase…). `y` = année de construction si connue,
// `rf` = 1 si toit plat déclaré (roof:shape=flat).
const BUILD_C = /^(commercial|retail|office|industrial|warehouse|supermarket|train_station|transportation|parking|hangar|service|depot|manufacture)$/;
const BUILD_E = /^(university|school|college|kindergarten|hospital|public|civic|government|sports_hall|stadium|sports_centre|fire_station|grandstand)$/;
// SOUS-SOL (14/12/2026) : parkings enterrés et volumes sous une place
// (layer < 0, location=underground, parking=underground) — le parking sous
// la place Antonin-Poncet sortait en immeuble de 21 m autour du clocher.
function isUnderground(tags) {
  if (!tags) return false;
  const layer = parseFloat(tags.layer);
  return (Number.isFinite(layer) && layer < 0) || tags.location === 'underground' ||
    tags.parking === 'underground' || tags.building === 'underground';
}
function buildingMeta(tags, b) {
  if (!tags) return b;
  const t = tags.building;
  if (t === 'greenhouse') b.vitre = true;
  if (BUILD_C.test(t) || tags.shop === 'mall' || tags.amenity === 'parking') b.k = 'c';
  else if (BUILD_E.test(t) || /^(school|university|college|hospital)$/.test(tags.amenity ?? '')) b.k = 'e';
  const yr = String(tags.start_date ?? tags['construction_date'] ?? '').match(/(1[5-9]|20)\d\d/);
  if (yr) b.y = parseInt(yr[0], 10);
  if (tags['roof:shape'] === 'flat') b.rf = 1;
  return b;
}

// Stationnement sur chaussée d'après les étiquettes OSM (nouveau schéma
// parking:left|right|both, ancien schéma parking:lane:*) : 4 + bits
// (1 = gauche du tracé, 2 = droite), null si rien n'est dit.
const PARK_YES = /^(lane|street_side|on_kerb|half_on_kerb|shoulder|parallel|diagonal|perpendicular|marked|yes)$/;
const PARK_NO = /^(no|separate|no_parking|no_stopping|fire_lane|no_standing)$/;
function parkingOf(tags) {
  const side = (s) => {
    for (const k of [`parking:${s}`, `parking:${s === 'left' || s === 'right' ? s : 'both'}`, `parking:lane:${s}`, 'parking:both', 'parking:lane:both']) {
      const v = tags[k];
      if (v == null) continue;
      if (PARK_YES.test(v)) return 1;
      if (PARK_NO.test(v)) return 0;
    }
    return null;
  };
  const l = side('left'), r = side('right');
  if (l == null && r == null) return null;
  return 4 + (l ? 1 : 0) + (r ? 2 : 0);
}

function roadWidth(tags) {
  const t = tags.highway;
  // autoroutes et voies rapides (A6/A7, quais rapides, 11/12/2026)
  if (t === 'motorway' || t === 'trunk') return 8;
  if (/_link$/.test(t)) return 5.5;
  if (t === 'primary') return 8 * 1;
  if (t === 'secondary') return 7;
  if (t === 'tertiary' || t === 'residential' || t === 'unclassified') return 5.5;
  if (t === 'pedestrian' || t === 'living_street') return 4.5;
  return 3;
}

// Fleuves : largeur réelle (bande de longitudes), mais tracé courbe récupéré
// depuis les lignes `waterway=river` d'OSM (voir buildRiverCenters plus bas).
// baseCx = longitude centrale, half = demi-largeur (mètres jeu).
const WATER = [
  { name: 'saone', lonW: 4.8249, lonE: 4.8269, match: /sa[oô]ne/i },
  { name: 'rhone', lonW: 4.8362, lonE: 4.8392, match: /rh[oô]ne/i },
].map(({ name, lonW, lonE, match }) => {
  const minX0 = (lonW - LON0) * M_PER_LON * SCALE;
  const maxX0 = (lonE - LON0) * M_PER_LON * SCALE;
  return {
    name, match,
    baseCx: (minX0 + maxX0) / 2,
    half: (maxX0 - minX0) / 2,
    minX: r1(minX0), maxX: r1(maxX0), // recalculés si un tracé courbe existe
  };
});

// Emprise du bbox en coordonnées jeu : IMPORTANT, les lignes `waterway=river`
// d'OSM sont d'immenses polylignes (la Saône/le Rhône font des centaines de
// km) et la récursion `>;` en ramène TOUS les nœuds, très loin hors carte.
// On clippe donc les points à cette boîte avant de reconstruire le tracé.
const [B_S, B_W, B_N, B_E] = BBOX.split(',').map(Number);
const CLIP = {
  minX: (B_W - LON0) * M_PER_LON * SCALE,
  maxX: (B_E - LON0) * M_PER_LON * SCALE,
  minZ: (LAT0 - B_N) * M_PER_LAT * SCALE,
  maxZ: (LAT0 - B_S) * M_PER_LAT * SCALE,
};
// Écart maxi autour de la médiane (mètres jeu) : NE PAS aplatir le vrai
// méandre (le fleuve doit rester dans le couloir laissé par les bâtiments) —
// cette borne large n'écarte qu'un nœud franchement aberrant.
const RIVER_MAXDEV = 160;

// Construit le tracé central [[z, x], …] de chaque fleuve à partir des lignes
// `waterway=river` d'OSM, clippées à la carte. On regroupe les points par
// tranches de z (nord-sud) et on moyenne x : ça lisse les segments multiples
// en une seule courbe triée, ancrée sur la position médiane réelle du fleuve.
function buildRiverCenters(elements, nodeMap) {
  const pointsByRiver = new Map(WATER.map((w) => [w.name, []]));
  for (const el of elements) {
    if (el.type !== 'way' || el.tags?.waterway !== 'river' || !el.nodes) continue;
    const nm = el.tags.name || '';
    const pts = [];
    for (const nid of el.nodes) {
      const n = nodeMap.get(nid);
      if (!n) continue;
      const [x, z] = toXZ(n[0], n[1]);
      // Clip à l'emprise de la carte (± petite marge) : on jette l'amont/aval
      if (x < CLIP.minX - 40 || x > CLIP.maxX + 40 ||
          z < CLIP.minZ - 40 || z > CLIP.maxZ + 40) continue;
      pts.push([x, z]);
    }
    if (pts.length < 2) continue;
    // Classe par nom si dispo, sinon par position moyenne (Saône = ouest)
    const avgX = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    let river = WATER.find((w) => w.match.test(nm));
    if (!river) river = avgX < 0 ? WATER[0] : WATER[1];
    pointsByRiver.get(river.name).push(...pts);
  }
  for (const w of WATER) {
    const pts = pointsByRiver.get(w.name);
    if (pts.length < 4) continue; // pas de données in-map : on garde la bande droite
    // Position médiane réelle du fleuve (robuste aux valeurs aberrantes)
    const xs = pts.map((p) => p[0]).sort((a, b) => a - b);
    const medX = xs[xs.length >> 1];
    // Tranches de z de 12 m, x moyen par tranche → vrai tracé courbe, monotone
    // en z. On écarte seulement les nœuds franchement aberrants (> ±MAXDEV de
    // la médiane) pour NE PAS aplatir le méandre réel.
    const BIN = 12, bins = new Map();
    for (const [x, z] of pts) {
      if (Math.abs(x - medX) > RIVER_MAXDEV) continue;
      const k = Math.round(z / BIN);
      const b = bins.get(k) || [0, 0];
      b[0] += x; b[1] += 1;
      bins.set(k, b);
    }
    const center = [...bins.entries()]
      .map(([k, [sx, n]]) => [r1(k * BIN), r1(sx / n)])
      .sort((a, b) => a[0] - b[0]);
    if (center.length < 2) continue;
    w.center = center;
    // Fleuve repositionné sur son tracé réel : boîte englobante recalculée
    let lo = Infinity, hi = -Infinity;
    for (const [, x] of center) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    w.minX = r1(lo - w.half);
    w.maxX = r1(hi + w.half);
    console.log(`  ${w.name} : tracé courbe (${center.length} pts, médiane x=${r1(medX)})`);
  }
}

// Nettoie les clés internes avant export (garde name/minX/maxX/center/w)
function cleanWater() {
  return WATER.map((w) => {
    const o = { name: w.name, minX: w.minX, maxX: w.maxX, w: r1(w.half * 2) };
    if (w.center) o.center = w.center;
    return o;
  });
}

// --- Surfaces d'eau réelles (natural=water / waterway=riverbank) --------------
// C'est la source LA PLUS FIABLE pour placer les fleuves : on lit la vraie
// géométrie de l'eau (pas un trou deviné entre bâtiments). On assemble les
// anneaux (ways fermées + relations multipolygones), on les projette, on les
// coupe à l'emprise de la carte et on exporte data.waterPolys.
function interpX(a, b, x) { const t = (x - a[0]) / ((b[0] - a[0]) || 1e-9); return [x, a[1] + (b[1] - a[1]) * t]; }
function interpZ(a, b, z) { const t = (z - a[1]) / ((b[1] - a[1]) || 1e-9); return [a[0] + (b[0] - a[0]) * t, z]; }
function clipPolyToBox(poly, box) {
  const M = 40; // petite marge autour du bbox
  const clips = [
    { in: (q) => q[0] >= box.minX - M, at: (a, b) => interpX(a, b, box.minX - M) },
    { in: (q) => q[0] <= box.maxX + M, at: (a, b) => interpX(a, b, box.maxX + M) },
    { in: (q) => q[1] >= box.minZ - M, at: (a, b) => interpZ(a, b, box.minZ - M) },
    { in: (q) => q[1] <= box.maxZ + M, at: (a, b) => interpZ(a, b, box.maxZ + M) },
  ];
  let p = poly;
  for (const c of clips) {
    if (p.length < 3) return [];
    const res = [];
    for (let i = 0; i < p.length; i++) {
      const cur = p[i], prev = p[(i + p.length - 1) % p.length];
      const ci = c.in(cur), pi = c.in(prev);
      if (ci) { if (!pi) res.push(c.at(prev, cur)); res.push(cur); }
      else if (pi) res.push(c.at(prev, cur));
    }
    p = res;
  }
  return p;
}
function simplifyPoly(poly, eps) {
  const res = [];
  for (const pt of poly) {
    const last = res[res.length - 1];
    if (!last || Math.hypot(pt[0] - last[0], pt[1] - last[1]) > eps) res.push(pt);
  }
  return res;
}
function polyArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i], [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}
function buildWaterPolys(elements, nodeMap) {
  const wayNodes = new Map();
  for (const el of elements) if (el.type === 'way' && el.nodes) wayNodes.set(el.id, el.nodes);
  const isWater = (t) => t && (t.natural === 'water' || t.waterway === 'riverbank');
  const project = (nids) => {
    const p = [];
    for (const nid of nids) { const n = nodeMap.get(nid); if (n) p.push(toXZ(n[0], n[1])); }
    return p;
  };
  const ringsNodeIds = [];
  // ways fermées taguées eau
  for (const el of elements) {
    if (el.type === 'way' && el.nodes && isWater(el.tags) &&
        el.nodes.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1]) {
      ringsNodeIds.push(el.nodes);
    }
  }
  // relations multipolygones : on recolle les membres « outer » bout à bout
  for (const el of elements) {
    if (el.type !== 'relation' || !isWater(el.tags) || !el.members) continue;
    const segs = el.members
      .filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === '') && wayNodes.has(m.ref))
      .map((m) => wayNodes.get(m.ref).slice());
    while (segs.length) {
      let ring = segs.shift();
      let changed = true, guard = 0;
      while (changed && ring[0] !== ring[ring.length - 1] && guard++ < 5000) {
        changed = false;
        for (let i = 0; i < segs.length; i++) {
          const w = segs[i], a = ring[ring.length - 1], b = ring[0];
          if (w[0] === a) { ring = ring.concat(w.slice(1)); segs.splice(i, 1); changed = true; break; }
          if (w[w.length - 1] === a) { ring = ring.concat(w.slice().reverse().slice(1)); segs.splice(i, 1); changed = true; break; }
          if (w[w.length - 1] === b) { ring = w.slice(0, -1).concat(ring); segs.splice(i, 1); changed = true; break; }
          if (w[0] === b) { ring = w.slice().reverse().slice(0, -1).concat(ring); segs.splice(i, 1); changed = true; break; }
        }
      }
      if (ring.length >= 4) ringsNodeIds.push(ring);
    }
  }
  const polys = [];
  for (const nids of ringsNodeIds) {
    let poly = clipPolyToBox(project(nids), CLIP);
    if (poly.length < 4) continue;
    poly = simplifyPoly(poly, 2.5);
    if (poly.length < 4 || Math.abs(polyArea(poly)) < 400) continue; // vire les mares
    polys.push(poly.map(([x, z]) => [r1(x), r1(z)]));
  }
  return polys;
}

// Collines réelles, à l'échelle : ellipsoïdes analytiques (cap = plateau).
// Hauteurs en unités jeu (relief réel × H_SCALE).
function hillDef(lonC, latC, rLon, rLat, ry, cap = null) {
  const [cx, cz] = toXZ(latC, lonC);
  return {
    cx: r1(cx), cz: r1(cz),
    rx: r1(rLon * M_PER_LON * SCALE),
    rz: r1(rLat * M_PER_LAT * SCALE),
    ry, cap,
  };
}
const HILLS = [
  // Fourvière : la colline qui prie (~100 m de relief réel)
  hillDef(4.8187, 45.7585, 0.0057, 0.0095, 85),
  // Croix-Rousse : la colline qui travaille — plateau au nord, pentes au sud
  hillDef(4.8325, 45.7760, 0.0095, 0.0090, 60, 42),
];

// Pointe de la Confluence : au sud de cette ligne, les deux fleuves
// se rejoignent (le client y construit la pointe et le musée).
const CONFLUENCE_Z = r1((LAT0 - 45.7330) * M_PER_LAT * SCALE);
// Basilique de Fourvière (position réelle) : sert d'ancre au funiculaire,
// à l'esplanade et aux traboules côté client.
const BASILICA = toXZ(45.7622, 4.8225).map(r1);

async function fetchOsm() {
  let lastErr;
  for (let round = 1; round <= 4; round++) {
    for (const url of ENDPOINTS) {
      try {
        console.log(`Téléchargement OSM depuis ${url} (vague ${round}/4)…`);
        const res = await fetch(url, {
          method: 'POST',
          headers: HEADERS,
          body: 'data=' + encodeURIComponent(QUERY),
        });
        const txt = await res.text();
        // une réponse XML = message d'erreur d'Overpass (quota, délai) :
        // on l'affiche pour savoir pourquoi le serveur refuse
        if (!res.ok || txt.trimStart().startsWith('<')) {
          const why = txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
          throw new Error(`HTTP ${res.status} ${why}`);
        }
        return JSON.parse(txt);
      } catch (err) {
        console.warn(`Échec : ${err.message}`);
        lastErr = err;
      }
    }
    if (round < 4) {
      console.log(`Tous les serveurs ont refusé — nouvelle vague dans ${45 * round} s (quotas Overpass)…`);
      await sleep(45 * round);
    }
  }
  throw lastErr;
}

const data = await fetchOsm();
console.log(`${data.elements.length} éléments reçus.`);

const nodes = new Map();
for (const el of data.elements) {
  if (el.type === 'node') nodes.set(el.id, [el.lat, el.lon]);
}

// Tracé courbe des fleuves (met à jour WATER[].center + minX/maxX)
console.log('Reconstruction du tracé des fleuves…');
buildRiverCenters(data.elements, nodes);

// Vraies surfaces d'eau OSM (source fiable pour placer les fleuves)
console.log('Extraction des surfaces d’eau (natural=water / riverbank)…');
const waterPolys = buildWaterPolys(data.elements, nodes);
console.log(`  ${waterPolys.length} surface(s) d’eau extraite(s).`);

const buildings = [];
const roads = [];
// PONTS : chaque way OSM taguée bridge=* (pont routier ou passerelle). Le
// client ne garde que ceux qui franchissent l'eau, et bâtit à leur vraie
// place les ponts de pierre et les passerelles (world/realBridges.js).
// kind : 'road' | 'foot' ; s : bridge:structure (suspension, cable-stayed,
// arch, beam…) ; n : nom (bridge:name prioritaire, ex. « Pont Bonaparte »).
const bridges = [];
// ESCALIERS (highway=steps) : les montées des pentes de la Croix-Rousse et
// du Vieux Lyon (Grande-Côte, Garillan, Saint-Barthélemy…). n = nom,
// inc = incline (up/down : sens de la montée par rapport au tracé)
const steps = [];
// TRAM (railway=tram) : voies du T1 / T2… tracées par le client (rails,
// caténaires, rames). Arrêts de tram et de bus : quais, abribus TCL.
const trams = [];
// TRAINS (11/12/2026) : voies ferrées (railway=rail | light_rail |
// narrow_gauge) — b pont, t tunnel, y voie de service (triage, garage),
// e électrifiée ; quais de gare (railway=platform) en polygones.
const rails = [];
const platforms = [];
const tramStops = [];
const busStops = [];
// ESPACES PIÉTONS (15/12/2026) : zones piétonnes en surface — way fermée
// highway=pedestrian|footway + area=yes, area:highway=pedestrian|footway,
// relations multipolygones highway=pedestrian. Avant, une zone piétonne
// fermée partait en RUE : un ruban de pavés tout autour, le milieu en terre
// nue (rue Saint-Jean derrière le Palais de Justice, parvis…).
// plazas = [{ p }] (anneau extérieur, sans doublon final).
const plazas = [];
const pushPlaza = (pts) => {
  if (pts.length < 3) return;
  let poly = simplifyPoly(pts, 0.6);
  if (poly.length < 3 || Math.abs(polyArea(poly)) < 6) return; // ~24 m² réels
  plazas.push({ p: poly.map(([x, z]) => [r1(x), r1(z)]).flat() });
};
for (const el of data.elements) {
  if (el.type !== 'node' || !el.tags) continue;
  if (el.tags.railway === 'tram_stop' || el.tags.highway === 'bus_stop') {
    const [x, z] = toXZ(el.lat, el.lon);
    if (el.tags.railway === 'tram_stop') tramStops.push([r1(x), r1(z), el.tags.name ?? '']);
    else busStops.push([r1(x), r1(z), el.tags.shelter === 'yes' ? 1 : 0, el.tags.name ?? '']);
  }
}
const FOOT_RE = /^(footway|path|cycleway|steps|pedestrian)$/;
const FOOT_ONLY_RE = /^(footway|path|cycleway|steps)$/; // pas des rues du jeu
// Zone piétonne SURFACIQUE (et non une rue) : voir `plazas`
function isPlazaWay(el) {
  const t = el.tags;
  if (!t || !el.nodes || el.nodes[0] !== el.nodes[el.nodes.length - 1]) return false;
  if (isUnderground(t) || (t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') || t.building) return false;
  if (/^(pedestrian|footway)$/.test(t['area:highway'] ?? '')) return true;
  return /^(pedestrian|footway)$/.test(t.highway ?? '') && t.area === 'yes';
}
let bound = 200;

// Recolle bout à bout des ways membres d'une relation en anneaux fermés
// (listes d'identifiants de nœuds). Même principe que pour l'eau.
function assembleRings(segsIn) {
  const segs = segsIn.map((w) => w.slice());
  const rings = [];
  while (segs.length) {
    let ring = segs.shift();
    let changed = true, guard = 0;
    while (changed && ring[0] !== ring[ring.length - 1] && guard++ < 5000) {
      changed = false;
      for (let i = 0; i < segs.length; i++) {
        const w = segs[i], a = ring[ring.length - 1], b = ring[0];
        if (w[0] === a) { ring = ring.concat(w.slice(1)); segs.splice(i, 1); changed = true; break; }
        if (w[w.length - 1] === a) { ring = ring.concat(w.slice().reverse().slice(1)); segs.splice(i, 1); changed = true; break; }
        if (w[w.length - 1] === b) { ring = w.slice(0, -1).concat(ring); segs.splice(i, 1); changed = true; break; }
        if (w[0] === b) { ring = w.slice().reverse().slice(0, -1).concat(ring); segs.splice(i, 1); changed = true; break; }
      }
    }
    if (ring.length >= 4 && ring[0] === ring[ring.length - 1]) rings.push(ring);
  }
  return rings;
}
function ringToPts(nids) {
  const pts = [];
  for (const nid of nids) {
    const n = nodes.get(nid);
    if (n) { const [x, z] = toXZ(n[0], n[1]); pts.push([r1(x), r1(z)]); }
  }
  if (pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  return pts;
}
function pointInPoly([x, z], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}


// Tour Part-Dieu (« Le Crayon ») : repérée par son nom OSM plutôt que par sa
// hauteur (plusieurs tours dépassent 100 m dans le quartier — la tour
// Incity, notamment, est plus haute que le Crayon). Elle reste dans
// `buildings` comme n'importe quel immeuble (le collider/l'emprise au sol
// restent corrects) ; sa position sert juste à poser par-dessus l'habillage
// cylindrique pointu et cuivré caractéristique (voir buildCrayonLandmark
// dans cityReal.js).
// (« Tour Part-Dieu » seulement : « Centre commercial Part-Dieu » passait)
const CRAYON_NAME_RE = /^tour part.?dieu|crayon/i;
let crayonPoi = null;

for (const el of data.elements) {
  if (el.type !== 'way' || !el.nodes) continue;
  const pts = [];
  for (const nid of el.nodes) {
    const n = nodes.get(nid);
    if (!n) continue;
    const [x, z] = toXZ(n[0], n[1]);
    pts.push([r1(x), r1(z)]);
  }
  if (pts.length < 2) continue;

  if (el.tags?.building && isUnderground(el.tags)) continue;
  if (el.tags?.building) {
    // Anneau fermé : on retire le doublon final
    if (pts.length > 3 &&
        pts[0][0] === pts[pts.length - 1][0] &&
        pts[0][1] === pts[pts.length - 1][1]) {
      pts.pop();
    }
    if (pts.length < 3) continue;
    // Aire (shoelace) : on jette les micro-bâtiments
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[(i + 1) % pts.length];
      area += x1 * z2 - x2 * z1;
    }
    area = Math.abs(area) / 2;
    if (area < 8) continue;
    // NE PAS filtrer par bande d'eau ici : ça effaçait des colonnes entières
    // de bâtiments sur toute la carte (la bande couvre tout le méandre). Le
    // client écarte lui-même, précisément, ceux qui tombent sur l'eau réelle.
    const h = r1(buildingHeight(el.tags, el.id));
    buildings.push(buildingMeta(el.tags, { h, p: pts.flat() }));
    for (const [x, z] of pts) bound = Math.max(bound, Math.abs(x), Math.abs(z));
    if (!crayonPoi && el.tags?.name && CRAYON_NAME_RE.test(el.tags.name)) {
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      crayonPoi = [r1(cx), r1(cz), h];
      console.log(`  Tour repérée pour « Le Crayon » : ${el.tags.name} (h=${h})`);
    }
  } else if (/^(rail|light_rail|narrow_gauge)$/.test(el.tags?.railway ?? '')) {
    if (/^(disused|abandoned|razed)/.test(el.tags.usage ?? '') ) continue;
    const r = { p: pts.flat() };
    if (el.tags.bridge && el.tags.bridge !== 'no') r.b = 1;
    if ((el.tags.tunnel && el.tags.tunnel !== 'no') || el.tags.covered === 'yes') r.t = 1;
    if (el.tags.service) r.y = 1;
    if (/contact_line|yes/.test(el.tags.electrified ?? '')) r.e = 1;
    rails.push(r);
  } else if (el.tags?.railway === 'platform' && !isUnderground(el.tags) && !(el.tags.tunnel && el.tags.tunnel !== 'no') && el.tags.subway !== 'yes') {
    if (pts.length >= 4 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
      pts.pop();
      platforms.push({ p: pts.flat() });
    } else if (pts.length >= 2) platforms.push({ p: pts.flat(), l: 1 }); // quai en ligne (axe)
  } else if (el.tags?.railway === 'tram') {
    const t = { p: pts.flat() };
    if (el.tags.bridge && el.tags.bridge !== 'no') t.b = 1;
    if (el.tags.tunnel && el.tags.tunnel !== 'no') t.t = 1;
    trams.push(t);
  } else if (el.tags?.highway === 'steps' && !(el.tags.bridge && el.tags.bridge !== 'no')) {
    const st = { w: el.tags.width ? Math.min(8, parseFloat(el.tags.width) * SCALE || 2) : 2, p: pts.flat() };
    if (el.tags.name) st.n = el.tags.name;
    if (el.tags.incline === 'up' || el.tags.incline === 'down') st.inc = el.tags.incline;
    steps.push(st);
  } else if (isPlazaWay(el)) {
    const ring = pts.slice();
    if (ring.length > 3 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1]) ring.pop();
    pushPlaza(ring);
  } else if (el.tags?.highway) {
    const isBridge = el.tags.bridge && el.tags.bridge !== 'no';
    const isTunnel = (el.tags.tunnel && el.tags.tunnel !== 'no') || el.tags.covered === 'yes';
    const foot = FOOT_RE.test(el.tags.highway);
    if (isBridge && !isTunnel) {
      const b = { kind: foot ? 'foot' : 'road', w: roadWidth(el.tags), p: pts.flat() };
      const n = el.tags['bridge:name'] || el.tags.name;
      if (n) b.n = n;
      if (el.tags['bridge:structure']) b.s = el.tags['bridge:structure'];
      bridges.push(b);
    }
    // Les sentiers/passerelles ne sont pas des rues (seules les voies
    // piétonnes en sont déjà) ; un pont routier reste une rue
    // (marquée b: 1, champ facultatif — les anciens clients l'ignorent)
    if (!FOOT_ONLY_RE.test(el.tags.highway)) {
      const r = isBridge ? { w: roadWidth(el.tags), p: pts.flat(), b: 1 } : { w: roadWidth(el.tags), p: pts.flat() };
      // Sens unique (champ facultatif) : o = 1 dans le sens du tracé, -1 à
      // rebours. Lu par la circulation (world/traffic.js).
      const ow = el.tags.oneway;
      if (ow === 'yes' || ow === '1' || ow === 'true' || ((el.tags.junction === 'roundabout' || el.tags.highway === 'motorway') && ow !== 'no')) r.o = 1;
      else if (ow === '-1' || ow === 'reverse') r.o = -1;
      // Tunnel (champ facultatif t: 1) : le client ne le pose pas en surface
      // (tunnels de la Croix-Rousse, de Fourvière, trémies)
      if (isTunnel) r.t = 1;
      if (/^(motorway|trunk)/.test(el.tags.highway)) r.m = 1; // voie rapide
      // Nom de la rue (champ facultatif n) : carte du jeu (noms le long des
      // rues, recherche, guidage) et plaques de rue
      if (el.tags.name) r.n = el.tags.name;
      // PROFIL RÉEL DE LA CHAUSSÉE (18/12/2026, Polo : « que ça corresponde
      // plus aux vraies routes de Lyon ») — champs facultatifs, lus par
      // roadfit.js (largeur), parked.js (stationnement), traffic.js (files)
      // et buildOsmRoads (marquage) :
      //   ln = nombre de voies (lanes), wd = largeur de chaussée en MÈTRES
      //   RÉELS (width / width:carriageway / est_width — rescaleOsm n'y
      //   touche pas), pk = stationnement connu : 4 + 1 (côté gauche du
      //   tracé) + 2 (côté droit) ; pk = 4 = « interdit des deux côtés »
      const ln = parseInt(el.tags.lanes, 10);
      if (ln >= 1 && ln <= 8) r.ln = ln;
      const wd = parseFloat(el.tags['width:carriageway'] ?? el.tags.width ?? el.tags.est_width);
      if (wd >= 2 && wd <= 40) r.wd = Math.round(wd * 10) / 10;
      const pk = parkingOf(el.tags);
      if (pk != null) r.pk = pk;
      roads.push(r);
    }
  }
}

// BÂTIMENTS EN RELATION (multipolygones) : les grands ensembles à cours
// intérieures — Hôtel-Dieu, îlots haussmanniens de la Presqu'île — ne sont
// pas des ways simples. Sans eux, il ne restait que les allées de leurs
// cours au milieu d'îlots vides. Chaque anneau extérieur devient un
// bâtiment, avec ses cours en `holes` (le client les creuse). Ajoutés
// APRÈS les ways : la séquence déterministe des bâtiments existants
// (couleurs, toits tirés au hasard graine fixe) reste identique.
{
  const wayById = new Map();
  for (const el of data.elements) if (el.type === 'way' && el.nodes) wayById.set(el.id, el);
  let nRel = 0;
  for (const el of data.elements) {
    if (el.type !== 'relation' || !el.tags?.building || !el.members) continue;
    if (isUnderground(el.tags)) continue;
    const ofRole = (role) => el.members
      .filter((m) => m.type === 'way' && m.role === role && wayById.has(m.ref))
      .map((m) => wayById.get(m.ref));
    const outerWays = ofRole('outer');
    // Contour fait d'une seule way déjà taguée bâtiment : déjà exportée
    if (outerWays.length === 1 && outerWays[0].tags?.building) continue;
    const outers = assembleRings(outerWays.map((w) => w.nodes)).map(ringToPts).filter((p) => p.length >= 3);
    const inners = assembleRings(ofRole('inner').map((w) => w.nodes)).map(ringToPts).filter((p) => p.length >= 3);
    for (const outer of outers) {
      const area = Math.abs(polyArea(outer));
      if (area < 8) continue;
      const holes = inners.filter((h) => pointInPoly(h[0], outer) && Math.abs(polyArea(h)) > 4);
      const b = buildingMeta(el.tags, { h: r1(buildingHeight(el.tags, el.id)), p: outer.flat() });
      if (holes.length) b.holes = holes.map((h) => h.flat());
      buildings.push(b);
      for (const [x, z] of outer) bound = Math.max(bound, Math.abs(x), Math.abs(z));
      nRel++;
    }
  }
  console.log(`  ${nRel} bâtiment(s) issus de relations (cours intérieures comprises).`);
}

// ESPACES VERTS (11/12/2026) : parcs, jardins, pelouses, bois, terrains de
// sport, cimetières, jardins ouvriers. Sans eux, le parc de la Tête d'Or, les
// berges du Rhône ou la Confluence sortaient en grands aplats de béton.
// greens = [{ k, p }] — k : 'g' pelouse/parc, 'w' bois, 'p' terrain de sport
// (s : 'herbe' | 'sable' | 'dur'), 'c' cimetière, 'a' jardins ouvriers,
// 'j' aire de jeux. paths = allées des parcs [{ w, p }] (sentiers et pistes
// cyclables dont la moitié au moins des points est dans un espace vert).
const greens = [];
const paths = [];
{
  const greenKind = (t) => {
    if (!t) return null;
    if (t.leisure === 'pitch') return 'p';
    if (t.leisure === 'playground') return 'j';
    if (t.landuse === 'forest' || t.natural === 'wood' || t.natural === 'scrub') return 'w';
    if (t.landuse === 'cemetery') return 'c';
    if (t.landuse === 'allotments') return 'a';
    if (/^(park|garden|recreation_ground|dog_park)$/.test(t.leisure ?? '') ||
        /^(grass|recreation_ground|meadow|village_green|flowerbed)$/.test(t.landuse ?? '') ||
        t.natural === 'grassland') return 'g';
    return null;
  };
  const pitchSurface = (t) => {
    const s = t.surface ?? '';
    if (/grass|turf/.test(s)) return 'herbe';
    if (/sand|clay|gravel|dirt|fine_gravel|compacted/.test(s)) return 'sable';
    if (s) return 'dur';
    return /soccer|rugby|football/.test(t.sport ?? '') ? 'herbe' : /tennis|boules|petanque/.test(t.sport ?? '') ? 'sable' : 'dur';
  };
  const wayById = new Map();
  for (const el of data.elements) if (el.type === 'way' && el.nodes) wayById.set(el.id, el);
  const pushGreen = (k, t, pts) => {
    if (pts.length < 3) return;
    let poly = clipPolyToBox(pts, CLIP);
    if (poly.length < 3) return;
    poly = simplifyPoly(poly, 1.2);
    if (poly.length < 3 || Math.abs(polyArea(poly)) < 30) return; // ~120 m² réels
    const g = { k, p: poly.map(([x, z]) => [r1(x), r1(z)]).flat() };
    if (k === 'p') g.s = pitchSurface(t);
    greens.push(g);
  };
  for (const el of data.elements) {
    if (el.type !== 'way' || !el.nodes || el.tags?.building) continue;
    const k = greenKind(el.tags);
    if (!k || el.nodes[0] !== el.nodes[el.nodes.length - 1]) continue;
    pushGreen(k, el.tags, ringToPts(el.nodes));
  }
  for (const el of data.elements) {
    if (el.type !== 'relation' || !el.members) continue;
    const k = greenKind(el.tags);
    if (!k) continue;
    const outer = el.members.filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === '') && wayById.has(m.ref))
      .map((m) => wayById.get(m.ref).nodes);
    for (const ring of assembleRings(outer)) pushGreen(k, el.tags, ringToPts(ring));
  }
  // Allées : index des espaces verts par cellules de 50 m
  const CELL = 50, grid = new Map();
  greens.forEach((g, gi) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < g.p.length; i += 2) {
      x0 = Math.min(x0, g.p[i]); x1 = Math.max(x1, g.p[i]);
      z0 = Math.min(z0, g.p[i + 1]); z1 = Math.max(z1, g.p[i + 1]);
    }
    g._poly = []; for (let i = 0; i < g.p.length; i += 2) g._poly.push([g.p[i], g.p[i + 1]]);
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const key = cx + ',' + cz;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(gi);
      }
    }
  });
  const inGreen = (x, z) => (grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? [])
    .some((gi) => greens[gi].k !== 'p' && pointInPoly([x, z], greens[gi]._poly));
  // nœuds des escaliers : un sentier qui mène à un escalier est exporté même
  // hors d'un parc (17/12/2026, Polo : sur les pentes de Fourvière les volées
  // tombaient isolées dans l'herbe, sans le chemin qui les relie)
  const stepNodes = new Set();
  for (const el of data.elements) if (el.type === 'way' && el.nodes && el.tags?.highway === 'steps') for (const nd of el.nodes) stepNodes.add(nd);
  for (const el of data.elements) {
    const t = el.tags;
    if (el.type !== 'way' || !el.nodes || !t || !/^(footway|path|cycleway)$/.test(t.highway ?? '')) continue;
    if ((t.bridge && t.bridge !== 'no') || (t.tunnel && t.tunnel !== 'no') || /sidewalk|crossing/.test(t.footway ?? '')) continue;
    const pts = ringToPts(el.nodes);
    if (pts.length < 2) continue;
    let n = 0;
    for (const q of pts) if (inGreen(q[0], q[1])) n++;
    if (n * 2 < pts.length && !el.nodes.some((nd) => stepNodes.has(nd))) continue;
    const w = t.highway === 'cycleway' ? 1.2 : t.highway === 'path' ? 0.8 : 1.1; // largeur : 2,4 / 1,6 / 2,2 m réels (échelle 0,5)
    paths.push({ w, p: simplifyPoly(pts, 0.8).flat() });
  }
  for (const g of greens) delete g._poly;
  // zones piétonnes en multipolygone (anneaux extérieurs)
  for (const el of data.elements) {
    if (el.type !== 'relation' || !el.members || !/^(pedestrian|footway)$/.test(el.tags?.highway ?? '')) continue;
    if (isUnderground(el.tags) || el.tags.building) continue;
    const outer = el.members.filter((m) => m.type === 'way' && (m.role === 'outer' || m.role === '') && wayById.has(m.ref))
      .map((m) => wayById.get(m.ref).nodes);
    for (const ring of assembleRings(outer)) pushPlaza(clipPolyToBox(ringToPts(ring), CLIP));
  }
  console.log(`  ${plazas.length} zone(s) piétonne(s).`);
  console.log(`  ${greens.length} espace(s) vert(s), ${paths.length} allée(s) de parc.`);
}

// Vrai relief (tuiles d'altitude Terrarium, voir tools/relief.mjs). En cas
// d'échec, la carte reste utilisable : le client retombe sur les collines
// ellipsoïdes de HILLS.
let relief = null;
try {
  relief = await buildRelief({ half: Math.ceil(bound + 10) + 300, res: 10, scale: SCALE, hScale: H_SCALE });
} catch (err) {
  console.warn(`  Relief indisponible (${err.message}) : collines analytiques.`);
}

const out = {
  attribution: '© les contributeurs OpenStreetMap (ODbL) ; relief : Terrarium (AWS Open Data, SRTM…)',
  // Format des données : le client recharge la version publiée sur GitHub
  // si le serveur lui sert un fichier plus ancien (voir main.js).
  // 2 = bâtiments en relation avec cours intérieures (holes).
  // 3 = vrai relief (relief) + ponts (bridges).
  version: relief ? 3 : 2,
  scale: SCALE,
  hScale: H_SCALE,
  bound: Math.ceil(bound + 10),
  water: cleanWater(),
  waterPolys,
  // Coordonnées géographiques conservées, indépendantes de l'échelle de jeu.
  ileSouvenir: data.elements.find(e => e.type === 'way' && e.id === 8134041)?.nodes.slice(0,-1).map(id => nodes.get(id)),
  hills: HILLS,
  relief,
  confluenceZ: CONFLUENCE_Z,
  poi: { basilica: BASILICA, crayon: crayonPoi },
  buildings,
  roads,
  bridges,
  steps,
  trams,
  tramStops,
  busStops,
  greens,
  paths,
  plazas,
  rails,
  platforms,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
const sizeMb = (fs.statSync(OUT).size / 1e6).toFixed(1);
console.log(`OK : ${buildings.length} bâtiments, ${roads.length} rues, ${bridges.length} ponts, ${steps.length} escaliers, ${trams.length} voies de tram, ${tramStops.length} arrêts de tram, ${busStops.length} arrêts de bus → ${OUT} (${sizeMb} Mo)`);
console.log('Relance un build pour l’intégrer : npm run build && systemctl restart vibevps');
console.log('(ou attends simplement le prochain déploiement automatique)');
