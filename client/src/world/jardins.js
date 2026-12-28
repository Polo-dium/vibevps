import { swapMap } from '../render/matieres.js';
import * as THREE from 'three';
import { roadHalf } from './roadfit.js';
import { occupancyGrid, packOccupation } from './occupation.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRand } from './layout.js';
import { ashlarTexture } from './monuments.js';
import { lodInstances } from '../render/instlod.js';
import { MAP } from './mapScale.js';
import { currentSeason } from './seasons.js';
import { bushGeometry, bushMaterial, clumpFarGeometry } from './sousbois.js';

// JARDINS DES COLLINES (ville OSM, vrai relief) : sur les plateaux de
// Saint-Just, Saint-Irénée, Fourvière, Sainte-Foy ou la Croix-Rousse, les
// immeubles sont espacés et, entre eux, il ne restait qu'un sol uni. En vrai
// ce sont des jardins clos : murs de pierre dorée le long des montées, haies
// taillées, cyprès, fruitiers, massifs. On les reconstitue :
//   - grille d'occupation à 2 m (bâtiments OSM + rues et trottoirs) ;
//   - clôtures le long des rues, côté jardin : mur de pierre à chaperon,
//     muret surmonté d'une haie, ou haie seule — un style par tronçon de
//     rue (hash), portails de loin en loin ; colliders comme les murs ;
//   - massifs d'arbustes et cyprès en InstancedMesh (2 draw calls) ;
//   - ctx.gardenAt(x, z) : buildGreenery y plante les arbres plus serrés.
// Générateur dédié (seed fixe) : la séquence partagée ne bouge pas.

const RES = 2;          // pas de la grille d'occupation (m jeu)
const MIN_H = 6;        // au-dessus : colline (la plaine garde ses cours)
const SIDE = 1.7;       // trottoir : la clôture est à demi-chaussée + SIDE

// Grille d'occupation : 0 libre, 1 bâti, 2 rue/trottoir — calculée par
// occupation.js (CHARGEMENT, 17/12/2026 : dans un worker lancé dès que les
// rues sont ajustées aux façades, `lancerOccupation`, sinon ici)
const rayonRue = (road) => roadHalf(road) + SIDE - 0.2;
function enveloppe(g, n, bound) {
  const ci = (x) => Math.floor((x + bound) / RES);
  return {
    n,
    cell: (x, z) => { const c = ci(x), r = ci(z); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; },
    at(x, z) {
      const c = ci(x), r = ci(z);
      return c < 0 || r < 0 || c >= n || r >= n ? 1 : g[r * n + c];
    },
  };
}
function occupancy(data, bound) {
  const { g, n } = occupancyGrid(packOccupation(data, bound, RES, rayonRue));
  return enveloppe(g, n, bound);
}

// Lance le calcul dans un worker (appelé par buildRealCity juste après
// fitRoadsToFacades : bâtiments, rues et largeurs ne bougent plus ensuite).
// Rend une promesse de grille, ou null si les workers manquent.
export function lancerOccupation(data, worldBound) {
  if (typeof Worker === 'undefined' || /[?&]noworker/.test(location.search)) return null;
  try {
    const bound = worldBound + 20;
    const paquet = packOccupation(data, bound, RES, rayonRue);
    const w = new Worker(new URL('./occupation.worker.js', import.meta.url), { type: 'module' });
    const t0 = performance.now();
    const promesse = new Promise((ok) => {
      w.onmessage = (e) => { w.terminate(); ok(e.data?.g ? { ...e.data, bound, ms: performance.now() - t0 } : null); };
      w.onerror = () => { w.terminate(); ok(null); };
    });
    w.postMessage(paquet, [paquet.bp.buffer, paquet.bo.buffer, paquet.rp.buffer, paquet.ro.buffer, paquet.rr.buffer]);
    return promesse;
  } catch { return null; }
}

function slab(len, w, y0, y1, cx, cz, ax, az) {
  const g = new THREE.BoxGeometry(len, Math.max(0.02, y1 - y0), w);
  g.rotateY(-Math.atan2(az, ax));
  g.translate(cx, (y0 + y1) / 2, cz);
  return g;
}

// Mur de moellons de pierre dorée : pierres irrégulières arrondies, joints
// de mortier clair, teintes ocre / miel / gris (tuile de 3 m, UV en m / 3)
let rubbleTex = null;
export function rubbleTexture() {
  if (rubbleTex) return rubbleTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 1789;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#bfae92'; // mortier
  g.fillRect(0, 0, S, S);
  const tones = [[214, 172, 104], [204, 160, 92], [222, 184, 124], [196, 166, 122], [186, 154, 110], [228, 194, 138]];
  let y = 0;
  while (y < S) {
    const h = 12 + rnd() * 16;
    let x = -rnd() * 20;
    while (x < S) {
      const w = 14 + rnd() * 26;
      const t = tones[(rnd() * tones.length) | 0], k = 0.93 + rnd() * 0.14;
      g.fillStyle = `rgb(${t[0] * k | 0},${t[1] * k | 0},${t[2] * k | 0})`;
      // pierres équarries grossièrement : rectangles aux coins arrondis
      const bx = x + 1 + rnd() * 1.2, by = y + 1 + rnd() * 1.2;
      const bw = w - 2.2 - rnd() * 1.2, bh = h - 2.2 - rnd() * 1.2, br = Math.min(bw, bh) * (0.25 + rnd() * 0.2);
      for (const ox of [0, -S, S]) for (const oy of [0, -S]) {
        g.beginPath();
        g.roundRect(bx + ox, by + oy, bw, bh, br);
        g.fill();
      }
      x += w;
    }
    y += h;
  }
  // grain et salissures
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(60,45,30,0.12)' : 'rgba(255,245,225,0.12)';
    g.fillRect(rnd() * S, rnd() * S, 2, 2);
  }
  rubbleTex = new THREE.CanvasTexture(c);
  rubbleTex.colorSpace = THREE.SRGBColorSpace;
  rubbleTex.wrapS = rubbleTex.wrapT = THREE.RepeatWrapping;
  rubbleTex.anisotropy = 8;
  return rubbleTex;
}

// Grille de portail : barreaux tous les ~12 cm, lisse tous les 1,5 m
let grilleTex = null;
function grilleTexture() {
  if (grilleTex) return grilleTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let i = 0; i < 25; i++) g.fillRect(Math.round(i * S / 25), 0, 2, S);
  g.fillRect(0, 2, S, 4);
  g.fillRect(0, S / 2 + 2, S, 4);
  grilleTex = new THREE.CanvasTexture(c);
  grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping;
  return grilleTex;
}

function hash(a, b) {
  return (((Math.floor(a) * 73856093) ^ (Math.floor(b) * 19349663)) >>> 0) % 1000 / 1000;
}

// Couleur de sol d'un jardin (terrain des collines, world/cityReal.js) :
// parcelles de ~16 m, pelouses plus ou moins vertes, potagers ocre
export function gardenTint(color, x, z) {
  const h = hash(x / 16, z / 16);
  if (h < 0.12) color.offsetHSL(-0.04, -0.05, 0.03); // potager / terre
  else color.offsetHSL((h - 0.5) * 0.03, -0.04, (h - 0.5) * 0.07);
  return color;
}

// asynchrone (15/12/2026) : respire entre ses phases (cf. buildRealCity)
export async function buildJardins(ctx, data) {
  const pause = () => ctx.buildPause?.('Les jardins des collines…', 87);
  if (!ctx.hasRelief) return null;
  const bound = ctx.worldBound;
  const H = (x, z) => Math.max(0, ctx.terrainHeight(x, z));
  // grille du worker si elle est prête (même calcul, mêmes entrées)
  const pre = ctx.occupationPromise ? await ctx.occupationPromise : null;
  ctx.occupationPromise = null;
  const occ = pre && pre.bound === bound + 20 ? enveloppe(pre.g, pre.n, bound + 20) : occupancy(data, bound + 20);
  ctx.occupationStats = { worker: !!(pre && pre.bound === bound + 20), ms: pre ? Math.round(pre.ms) : null };
  if (pre) console.info(`🧵 Occupation des jardins : worker (${Math.round(pre.ms)} ms en parallèle)`);
  // Places publiques (squares.js, planifiées juste avant) : ni murs ni haies
  // dedans ni le long — avant, le plateau de la Croix-Rousse était emmuré.
  const plans = Object.values(ctx.placePlans ?? {}).map((p) => ({ p, r: Math.hypot(p.A, p.B) + 6 }));
  const inPlace = (x, z) => ctx.fourviere?.place(x, z) || ctx.surFicelle?.(x, z) || plans.some(({ p, r }) => Math.abs(x - p.cx) < r && Math.abs(z - p.cz) < r &&
    (p.has(x, z) || p.has(x + 3, z) || p.has(x - 3, z) || p.has(x, z + 3) || p.has(x, z - 3)));
  const blocked = (x, z) => ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z) || inPlace(x, z) ||
    ctx.pentesCovers?.(x, z) ||
    (ctx.parkRects ?? []).some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) ||
    (ctx.reservedAt?.(x, z) ?? false);
  const slope = (x, z) => Math.hypot(H(x + 3, z) - H(x - 3, z), H(x, z + 3) - H(x, z - 3)) / 6;
  // Jardin : sol libre de la colline, pas trop raide (les balmes restent
  // des bois sauvages, voir buildGreenery)
  const gardenRaw = (x, z) => occ.at(x, z) === 0 && H(x, z) > MIN_H && slope(x, z) < 0.35 && !blocked(x, z);
  // mémoïsé à la maille de 2 m (appelé ~10⁶ fois : clôtures, massifs, sol,
  // arbres de buildGreenery)
  const memo = new Int8Array(occ.n * occ.n).fill(-1);
  const gardenAt = (x, z) => {
    const k = occ.cell(x, z);
    if (k < 0) return false;
    if (memo[k] < 0) memo[k] = gardenRaw(x, z) ? 1 : 0;
    return memo[k] === 1;
  };
  ctx.gardenAt = gardenAt;
  ctx.occAt = (x, z) => occ.at(x, z); // 0 libre, 1 bâti, 2 rue (carte des forêts, greens.js)
  const rand = makeRand(9311);
  const parts = { wall: [], cap: [], hedge: [], gate: [] };
  let nWalls = 0;

  // --- Clôtures le long des rues
  for (const road of data.roads) {
    if (road.w < 4.5) continue; // les ruelles pavées passent entre les murs déjà
    const off = roadHalf(road) + SIDE;
    let acc = 0;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 1) continue;
      const ax = (x2 - x1) / len, az = (z2 - z1) / len;
      // un style par tronçon de rue et par côté
      const k = Math.ceil(len / 3);
      for (let t = 0; t < k; t++, acc++) {
        const s0 = (len * t) / k, s1 = (len * (t + 1)) / k;
        const mx = x1 + (ax * (s0 + s1)) / 2, mz = z1 + (az * (s0 + s1)) / 2;
        if (H(mx, mz) < MIN_H) continue;
        for (const s of [-1, 1]) {
          // (18/12/2026, banc photo : murs plantés sur le trottoir et en
          // travers d'une rue voisine) : la clôture se pose AU BORD du vrai
          // trottoir (roadfit.js road.sw, gauche = s > 0) et jamais sur une
          // autre rue (grille d'occupation : 2 = rue)
          const swS = road.sw?.[i >> 1]?.[s > 0 ? 0 : 1] ?? 0;
          const offS = Math.max(off, roadHalf(road) + swS + 0.3);
          const ex = mx - az * s * offS, ez = mz + ax * s * offS;
          const hl = (s1 - s0) / 2 + 0.3;
          if (occ.at(ex, ez) === 2 || occ.at(ex - ax * hl, ez - az * hl) === 2 || occ.at(ex + ax * hl, ez + az * hl) === 2) continue;
          // derrière la clôture, il faut un vrai jardin (2 et 5 m plus loin)
          const bx = ex - az * s * 2.5, bz = ez + ax * s * 2.5;
          const cx2 = ex - az * s * 5, cz2 = ez + ax * s * 5;
          if (occ.at(ex, ez) === 1 || !gardenAt(bx, bz) || !gardenAt(cx2, cz2)) continue;
          // portail : une ouverture de loin en loin
          if (hash(acc * 7 + (s > 0 ? 3 : 0), i * 13 + road.p.length) < 0.06) {
            const y = H(ex, ez);
            for (const d of [-1, 1]) {
              const px = ex + ax * d * (s1 - s0) * 0.5, pz = ez + az * d * (s1 - s0) * 0.5;
              parts.wall.push(slab(0.5, 0.5, y - 0.4, y + 2.1, px, pz, ax, az));
              parts.cap.push(slab(0.62, 0.62, y + 2.1, y + 2.25, px, pz, ax, az));
            }
            parts.gate.push(slab((s1 - s0) - 0.5, 0.06, y + 0.1, y + 1.7, ex, ez, ax, az));
            continue;
          }
          const style = hash(Math.floor((i + acc * 0.02) / 3) * 7 + (s > 0 ? 3 : 0), road.p[0] * 0.1);
          const y0 = Math.min(H(x1 - az * s * offS, z1 + ax * s * offS), H(ex, ez)) - 0.5;
          const y = H(ex, ez);
          const L = s1 - s0 + 0.04;
          if (style < 0.45) {
            // mur de pierre dorée à chaperon
            parts.wall.push(slab(L, 0.45, y0, y + 1.7, ex, ez, ax, az));
            parts.cap.push(slab(L, 0.6, y + 1.7, y + 1.84, ex, ez, ax, az));
          } else if (style < 0.8) {
            // muret + haie taillée par-dessus
            parts.wall.push(slab(L, 0.45, y0, y + 0.7, ex, ez, ax, az));
            parts.cap.push(slab(L, 0.55, y + 0.7, y + 0.8, ex, ez, ax, az));
            parts.hedge.push(slab(L, 0.8, y + 0.8, y + 1.9 + hash(acc, 3) * 0.2, ex - az * s * 0.35, ez + ax * s * 0.35, ax, az));
          } else {
            // haie seule, plus épaisse
            parts.hedge.push(slab(L, 1.1, y0 + 0.4, y + 1.8, ex - az * s * 0.25, ez + ax * s * 0.25, ax, az));
          }
          // collider (comme les murs de la ville)
          const hx = Math.abs(ax) * L / 2 + Math.abs(az) * 0.4, hz = Math.abs(az) * L / 2 + Math.abs(ax) * 0.4;
          // `seg` = vrai tracé du mur (player/colShape.js) : la boîte droite
          // d'une clôture le long d'une rue en biais couvrait la rue entière
          // (« murs invisibles » sur les pentes, 11/12/2026)
          ctx.colliders.push({ minX: ex - hx, maxX: ex + hx, minZ: ez - hz, maxZ: ez + hz, minY: y0, maxY: y + 1.8,
            seg: [ex - ax * L / 2, ez - az * L / 2, ex + ax * L / 2, ez + az * L / 2] });
          nWalls++;
        }
      }
    }
  }

  await pause();
  // --- Massifs d'arbustes et cyprès dans les jardins (grille + jitter)
  const shrubs = [], cypress = [];
  const lim = bound - 10, STEP = 4;
  // la plaine est écartée d'emblée par blocs de 16 m (5 sondes de relief
  // par bloc au lieu d'une par point de la grille)
  const B = 16, nb = Math.ceil((2 * lim) / B) + 1;
  const hill = new Uint8Array(nb * nb);
  for (let j = 0; j < nb; j++) {
    for (let i = 0; i < nb; i++) {
      const x = -lim + i * B, z = -lim + j * B;
      hill[j * nb + i] = [[0, 0], [B, 0], [0, B], [B, B], [B / 2, B / 2]].some(([dx, dz]) => H(x + dx, z + dz) > MIN_H - 3) ? 1 : 0;
    }
  }
  for (let gz = -lim, row = 0; gz < lim; gz += STEP, row++) {
    if (row % 200 === 199) await pause();
    for (let gx = -lim; gx < lim; gx += STEP) {
      if (!hill[Math.floor((gz + lim) / B) * nb + Math.floor((gx + lim) / B)]) continue;
      const x = gx + (rand() - 0.5) * STEP, z = gz + (rand() - 0.5) * STEP;
      const pick = rand(), sz = rand();
      if (pick > 0.45) continue;
      if (!gardenAt(x, z)) continue;
      // pas en bordure immédiate d'une rue (la clôture y est)
      if (occ.at(x + 2, z) === 2 || occ.at(x - 2, z) === 2 || occ.at(x, z + 2) === 2 || occ.at(x, z - 2) === 2) continue;
      if (pick < 0.05) cypress.push([x, z, H(x, z), 0.8 + sz * 0.5]);
      else shrubs.push([x, z, H(x, z), 0.6 + sz * 0.9, rand()]);
    }
  }
  // plafonds (perf mobile), le cœur de la ville d'abord : Saint-Just,
  // Fourvière et la Croix-Rousse avant les confins de la carte
  const CAP_SHRUB = 8000, CAP_CYP = 1400;
  const core = (t) => Math.hypot(t[0] + 250 * MAP.k, t[1] + 200 * MAP.k) < 800 * MAP.k;
  const keepOf = (arr, cap) => {
    const nc = arr.filter(core).length;
    const kc = Math.min(1, (cap * 0.8) / Math.max(1, nc));
    const ko = Math.min(1, (cap - Math.min(nc, cap * 0.8)) / Math.max(1, arr.length - nc));
    return (t) => (core(t) ? kc : ko);
  };
  const keepS = keepOf(shrubs, CAP_SHRUB), keepC = keepOf(cypress, CAP_CYP);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  // arbustes (17/12/2026) : buissons à cartes de feuilles (sousbois.js), un
  // lobe bosselé au-delà de 90 m — c'étaient des icosaèdres à facettes. Teintes de la SAISON : plus de
  // lavande violette ni de rosiers roses en décembre
  const season = currentSeason();
  const nearMat = bushMaterial(null, 'jardins-buisson');
  const farMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const sel = shrubs.filter((t) => rand() < keepS(t));
  const shrubMesh = new THREE.InstancedMesh(bushGeometry(), nearMat, Math.max(1, sel.length));
  const shrubFar = new THREE.InstancedMesh(clumpFarGeometry(), farMat, Math.max(1, sel.length));
  sel.forEach(([x, z, y, s, hue], i) => {
    q.setFromAxisAngle(UP, hue * 6.28);
    // (teintes données en sRGB : en linéaire elles sortaient vert menthe)
    let k = 1.2;
    if (hue > 0.93) {
      // lavande : en fleur l'été, gris argenté le reste de l'année
      if (season === 'ete') col.setHSL(0.76, 0.3, 0.5, THREE.SRGBColorSpace);
      else col.setHSL(0.24, 0.13, 0.44, THREE.SRGBColorSpace);
      k = 0.8;
    } else if (hue > 0.88) {
      // rosiers : fleuris au printemps et l'été, taillés et nus l'hiver
      if (season === 'printemps' || season === 'ete') col.setHSL(0.97, 0.4, 0.55, THREE.SRGBColorSpace);
      else if (season === 'automne') col.setHSL(0.02, 0.32, 0.3, THREE.SRGBColorSpace);
      else { col.setHSL(0.05, 0.22, 0.2, THREE.SRGBColorSpace); k = 0.6; }
    } else col.setHSL(0.25 + hue * 0.08, 0.38, 0.2 + hue * 0.12, THREE.SRGBColorSpace);
    sc.set(s * (0.9 + hue * 0.5) * k, s * k, s * (1.3 - hue * 0.4) * k);
    m.compose(v.set(x, y - 0.1, z), q, sc);
    shrubMesh.setMatrixAt(i, m);
    shrubFar.setMatrixAt(i, m);
    shrubMesh.setColorAt(i, col);
    shrubFar.setColorAt(i, col.multiplyScalar(1.2)); // le lobe lointain a son occlusion cuite
  });
  shrubMesh.count = shrubFar.count = sel.length;
  shrubMesh.castShadow = true;
  shrubMesh.receiveShadow = shrubFar.receiveShadow = true;
  shrubMesh.name = 'jardins-arbustes';
  shrubFar.name = 'jardins-arbustes-loin';
  shrubMesh.frustumCulled = shrubFar.frustumCulled = false; // instances sur toute la carte
  // Portée d'affichage : sans elle, les 160 000 triangles d'arbustes de
  // TOUTE la ville partaient au GPU à chaque image (et dans la carte
  // d'ombre), où que soit le joueur — arène comprise
  lodInstances(shrubMesh, { maxD: 90 });
  lodInstances(shrubFar, { minD: 90, maxD: 240 });
  ctx.scene.add(shrubMesh, shrubFar);
  const shrubMat = farMat;

  // cyprès : fuseau sombre (la silhouette des jardins de Fourvière)
  // fuseau tourné : renflé au premier tiers, pointe effilée
  const cypGeo = new THREE.LatheGeometry([
    [0, 0], [0.32, 0.03], [0.48, 0.2], [0.46, 0.45], [0.32, 0.72], [0.12, 0.93], [0, 1],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 7);
  const cypMat = new THREE.MeshLambertMaterial({ color: 0x2a4a2a });
  const selC = cypress.filter((t) => rand() < keepC(t));
  const cypMesh = new THREE.InstancedMesh(cypGeo, cypMat, Math.max(1, selC.length));
  selC.forEach(([x, z, y, s], i) => {
    m.compose(v.set(x, y - 0.2, z), q.identity(), sc.set(1.3 * s, 9 * s, 1.3 * s));
    cypMesh.setMatrixAt(i, m);
  });
  cypMesh.count = selC.length;
  cypMesh.castShadow = true;
  cypMesh.name = 'jardins-cypres';
  cypMesh.frustumCulled = false;
  lodInstances(cypMesh, { maxD: 520 }); // silhouettes hautes : vues de plus loin
  ctx.scene.add(cypMesh);
  // persistants (buis, lauriers, cyprès) : seasons.js ne les rousit pas
  for (const mat of [shrubMat, cypMat]) mat.userData.noSeason = true;

  await pause();
  // --- Clôtures : un maillage par matériau
  const mats = {
    // pierre dorée en MOELLONS (14/12/2026) : l'appareil réglé de la pierre de
    // taille, teint en ocre, se lisait comme des planches de bois
    // photo de moellons (Poly Haven CC0) dès qu'elle est chargée, paliers
    // Moyen et Élevé (render/matieres.js) ; UV en m / 3 = une photo par 3 m
    wall: swapMap(new THREE.MeshLambertMaterial({ color: 0xf2dcb8, map: rubbleTexture() }), 'moellons', { color: 0xfff0d8 }),
    cap: new THREE.MeshLambertMaterial({ color: 0xd8cbb0, map: ashlarTexture() }),
    hedge: new THREE.MeshLambertMaterial({ color: 0x3f6a34 }),
    // portail en fer forgé ajouré (c'était une plaque noire pleine)
    gate: new THREE.MeshStandardMaterial({ color: 0x2c3a31, metalness: 0.55, roughness: 0.55, map: grilleTexture(), alphaTest: 0.5, side: THREE.DoubleSide }),
  };
  mats.hedge.userData.noSeason = true;
  for (const [key, geos] of Object.entries(parts)) {
    if (!geos.length) continue;
    const geo = mergeGeometries(geos.map((g) => {
      const ng = g.index ? g.toNonIndexed() : g;
      for (const a of Object.keys(ng.attributes)) if (a !== 'position' && a !== 'normal') ng.deleteAttribute(a);
      return ng;
    }));
    const p = geo.attributes.position, nrm = geo.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ny > 0.7) { uv[i * 2] = x / 3; uv[i * 2 + 1] = z / 3; } else if (nx > nz) { uv[i * 2] = z / 3; uv[i * 2 + 1] = y / 3; } else { uv[i * 2] = x / 3; uv[i * 2 + 1] = y / 3; }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'jardins-' + key;
    ctx.scene.add(mesh);
  }
  await pause();
  // --- Sol des jardins : le terrain des collines (sommets tous les ~10 m)
  // passe en pelouses, parcelle par parcelle, là où il n'y a ni bâti ni rue
  let lawns = 0;
  const tm = ctx.terrainMesh;
  if (tm) {
    const p = tm.geometry.attributes.position, colA = tm.geometry.attributes.color;
    const lawn = new THREE.Color(0x4f7a3e), c0 = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      if (Math.abs(x) > bound || Math.abs(z) > bound || p.getY(i) < MIN_H) continue;
      // au moins 4 sondes sur 5 en jardin autour du sommet
      let ok = 0;
      for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) if (gardenAt(x + dx, z + dz)) ok++;
      if (ok < 4) continue;
      c0.copy(lawn);
      gardenTint(c0, x, z);
      colA.setXYZ(i, c0.r, c0.g, c0.b);
      lawns++;
    }
    colA.needsUpdate = true;
  }
  ctx.jardinsStats = { clotures: nWalls, arbustes: sel.length, cypres: selC.length, pelouses: lawns };
  return ctx.jardinsStats;
}
