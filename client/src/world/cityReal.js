import { creerCarnet } from './lyonLoin.js';
import { vol } from '../render/instlod.js';
import { soupGeometry } from '../render/compact.js';
import { makeShopfrontTexture, shopCellUv, vitrinePatch } from './vitrines.js';
import { buildLanternes } from './lanternes.js';
import { buildMobilier, buildTreeGrates } from './mobilier.js';
import { buildSignalisation } from './signalisation.js';
import { buildEntreeAutoroute } from './entreeAutoroute.js';
import { buildCharite } from './charite.js';
import { withMatiere, swapMap } from '../render/matieres.js';
import * as THREE from 'three';
import { buildCalendarEvents } from './calendar.js';
import { facadeShaderPatch, facadeShaderPatchCity } from '../render/facade.js';
import { roadShaderPatch, tickRoadWetness } from '../render/road.js';
import { banlieuePatch, banlieueTerrain } from './banlieue.js';
import { buildBanlieue3D } from './banlieue3d.js';
import { imposteurArbre, fonduProche, FONDU0, FONDU1 } from './arbresLoin.js';
import { treeCrownGeometry, treeTrunkGeometry, treeFoliageMaterial, bareCrownGeometry, bareCrownMaterial, bareTrunkGeometry, planeBarkTexture, everCrownGeometry, everFoliageMaterial, NEIGE_NU, NEIGE_CEDRE } from './trees.js';
import { addInvisibleWall, addBox, makeGlowSprite } from './utils.js';
import { state } from '../state.js';
import {
  ARCADE, RANGE, MUR_PEINT, BELLECOUR, BELLECOUR_REAL, makeRand,
  makeCenterline, riverCx, riverHalf,
} from './layout.js';
import {
  makeSkylineTexture, buildBellecour,
  buildGrandeRoue, buildFountain, buildStreetFurniture, buildMurPeint,
  buildPeniches, buildSilure, buildFourviere, buildLamps,
  buildTraboules, buildRiverWorks, composeRiverTerrain, buildConfluence,
  buildConfluenceMuseum, buildJetpackPad, buildTerrasse, buildLouisXIV, makeGravelTexture,
  WATER_Y, BED_Y,
} from './city.js';
import { buildTraffic } from './traffic.js';
import { buildPlaceBellecour, bancsBellecour } from './bellecour.js';
import { buildGrandeRoueReelle } from './grandeRoue.js';
import { PLAN as BELLE_PLAN, bellePris, versPlace, versMonde } from '../../../shared/bellecour.js';
import { buildRooftopBar } from './rooftops.js';
import { makePavesTexture, pavesReliefPatch } from '../render/paves.js';
import { addRoof, makeRoofSlopeMaterial, dormerGeometry, chimneyGeometry } from './roofs.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { landmarkFog } from '../render/atmosphere.js';
import { lodInstances } from '../render/instlod.js';
import { planTheatre, buildTheatre } from './theatre.js';
import { buildConcert } from './concert.js';
import { installerReflets, fenetresQuai } from '../render/reflets.js';
import { riverWaterMaterial, setShoreMap } from '../render/water.js';
import { createPassersby } from './passersby.js';
import { createCyclistes } from './cyclistes.js';
import { createTerraces } from './terraces.js';
import { buildPlacesLyon, planPlacesLyon, markPlaceMonuments, lyonXZ } from './squares.js';
import { buildGreens, paintCanopy, meshHeightFn } from './greens.js';
import { panneauxMur, profilMur } from './piedMurs.js';
import { MURS, buildMursPeints } from './mursPeints.js';
import { marquerConfluence, batirConfluence } from './confluence.js';
import { marquerSerres, batirParc, ileSouvenirXZ } from './teteDor.js';
import { buildMonuments } from './monuments.js';
import { buildBasilique } from './basilique.js';
import { buildEsplanade } from './esplanade.js';
import { buildCityGlow } from './nappe.js';
import { planFicelles, buildFicelles } from './funicular.js';
import { planPiste } from './pisteVtt.js';
import { batirTunnel, bordHaut, creuser, degager, planTunnel, poserSol, relever } from './tunnelFourviere.js';
import { aplanirChoulans, planChoulans, refaireChoulans } from './choulansRoute.js';
import { planAxes, mursAxes, garderGlissieres } from './grandsAxes.js';
import { planFourviere, terrasserRues, affinerSol, normalesFines } from './colline.js';
import { collineFourviere } from '../../../shared/fourviere.js';
import { buildPasserelles } from './passerelles.js';
import { collectBridgeSpans, buildRealBridges } from './realBridges.js';
import { surCourse } from './routeFermee.js';
import { rendreQuais, rendreLitSec } from './quaisRues.js';
import { kiosques, H_KIOSQUE } from './kiosques.js';
import { indexRive, hauteurTerre, casesRive, couperAuQuai, COUPE } from './solQuai.js';
import { buildPentes, planGrandeCote } from './pentes.js';
import { buildJardins, lancerOccupation } from './jardins.js';
import { buildBerges } from './berges.js';
import { buildBouquinistes } from './bouquinistes.js';
import { buildMarches } from './marches.js';
import { buildTraboulesReelles } from './traboules.js';
import { buildCafes } from './cafes.js';
import { RANGS, placerCommerces } from './commerces.js';
import { choisirBoutiques, decouper, morceaux } from './boutiquesPlan.js';
import { DEVANTURES } from './vitrinesPeintes.js';
import { frontsBouchon, markBouchon, solBouchon } from './restoBouchon.js';
import { marquerSaintPaul } from './saintPaul.js';
import { planFoy } from './maisonSteFoy.js';
import { HAUT as HAUT_CANUT, frontsCanut, markCanut, solCanut } from './canutAtelier.js';
import { buildAteliersEclaires } from './canutsVille.js';
import { createParkedCars } from './parked.js';
import { buildStreetSigns } from './streetsigns.js';
import { currentSeason } from './seasons.js';
import { buildCarrefours } from './carrefours.js';
import { fitRoadsToFacades, roadHalf, sidewalkDefault } from './roadfit.js';
import { MAP, setMapScale, roadWidthOf } from './mapScale.js';
import { buildSkyline } from './skyline.js';
import { buildHorizon, loadHorizon } from './horizon.js';
import { buildTram, makeTramTest } from './tram.js';
import { laneLayout } from './lanes.js';
import { buildRail, markRailCanopies } from './rail.js';
import { planPassagesSup, buildPassagesSup } from './passagesSup.js';
import { buildDalles } from './dalle.js';
import { markPassages } from './passages.js';
import { addVerriere, buildVerrieres, buildHallesNuit } from './halles.js';
import { buildTerRide } from './terRide.js';
import { buildAbribusMorris } from './abribus.js';
import { buildRegards } from './regards.js';
import { balconSeeds, buildBalcons, partyTest } from './balcons.js';
import { buildFaitages } from './faitages.js';
import { buildRotondes } from './rotondes.js';
import { buildFenetres } from './fenetres.js';
import { buildEnseignes } from './enseignes.js';
import { buildVitrinesNuit } from './portes.js';
import { buildDevantures } from './devantures.js';
import { ARBRE_H, ARBRE_R } from './arbresLidar.js';
import { presTrace } from './tracesVtt.js';
import { cleBatiment, toitReel, hauteurToit, toitsPraticables, couleurPhoto } from './toitsReels.js';
import { RESIDENCE_U, TEINTES_RESIDENCE, hauteurEtage, residence } from './immeubles.js';
import { touchesXZ } from '../player/colShape.js';

// Construit le vrai Lyon à partir des empreintes OpenStreetMap
// (client/public/lyon-osm.json, généré par tools/fetch-osm.mjs).
// Toute la géométrie est fusionnée en tuiles : quelques dizaines de
// draw calls pour des milliers de bâtiments, frustum culling gratuit.
//
// Deux régimes selon le JSON :
// - « ville complète » (data.hills présent) : Confluence → Croix-Rousse,
//   collines réelles à l'échelle avec les bâtiments posés dessus, terrain
//   continu, pointe de la Confluence et musée.
// - ancien JSON (Presqu'île seule) : comportement historique conservé.

const FLOOR_M = 3; // hauteur d'étage pour le calage de la texture fenêtres

const WALL_TINTS = ['#e8ddc8', '#e3d4ba', '#d9c6a8', '#e6d9c4', '#dccab0', '#d5c0a0', '#efe6d4', '#cdb695'];
const ROOF_TINTS = ['#a8543c', '#b05a40', '#9c4e38', '#b46248', '#7e8696', '#6d7585', '#a8543c', '#b05a40'];
// Façades Renaissance du Vieux Lyon, rive droite de la Saône : ocres, roses,
// safran — les couleurs de la carte postale
// (11/12/2026) adoucies : les rouges brique (#b85c48…) n'existent pas sur les
// quais — enduits à la chaux ocre jaune, orangé, rose saumon, terre de Sienne
const VIEUX_LYON_TINTS = ['#d4b696', '#cea491', '#d8be8c', '#d9b6ab', '#c6a67a', '#ca9e90', '#dfc1a7', '#d1ac99', '#e4d4b8', '#d8bbb0'];
// Palettes par quartier (ville complète) : le « plan couleur » lyonnais.
// Presqu'île : crèmes mêlés d'ocre jaune, de rose saumon et d'orangé ;
// pentes de la Croix-Rousse : les teintes chaudes des immeubles canuts ;
// rive gauche (Brotteaux, Guillotière) : pierre blanche et grise, quelques
// façades de brique. Tirées par hash : la séquence rand() est inchangée.
const PRESQU_ILE_TINTS = ['#e6e0d4', '#dfd7c8', '#d9c4a3', '#d3b4a3', '#e1d4bc', '#cab293', '#eee9e0', '#d7bfab', '#d1c5b1', '#ddceb0'];
const PENTES_TINTS = ['#dabc9d', '#d8b4a3', '#e3d1af', '#dabeb1', '#e0c8ab', '#d3aea1', '#ebdec7', '#dbc5b6', '#e5d6c7'];
// IMMEUBLES MODERNES (11/12/2026) : enduits clairs, bardages gris, béton, et
// quelques panneaux de couleur comme à la Confluence (Cube orange, Euronews)
const MODERN_TINTS = ['#e8e7e2', '#dcdcd8', '#c4c7c6', '#a9adae', '#8a8f91', '#6b6f72', '#efe9dd', '#cdbfa6', '#b9b2a6', '#d6d2c8'];
const MODERN_ACCENTS = ['#d9772e', '#86b04b', '#3f6f9f', '#c4473a', '#e0b23a'];
// Toits-terrasses : gravier, membrane, végétalisés (gris, pas des tuiles)
const FLAT_TINTS = ['#8e8b85', '#9b978f', '#7f7d79', '#a39e94', '#878c8f', '#93918a', '#77796f'];
const RIVE_GAUCHE_TINTS = ['#ece7dc', '#e4dfd4', '#dad5cb', '#efe9dd', '#d2ccc0', '#e8e1d2', '#dfcdb6', '#e1dbcf']; // (une façade sur huit y était rouge brique : la brique va aux immeubles en brique)
const BRIQUES = ['#c4a08c', '#cba892', '#bd9a86'];

// Zones fixées par buildRealCity, consommées par reservedRects()
let HILL_RECT = null;
let WATER_RECTS = [];
let EXTRA_RECTS = [];
let BELLE_RECT = null; // Bellecour à l'échelle en mode ville complète
let BELLE_YAW = null; // rotation de la place (belleRot.yaw), si connue
let BELLE_X0 = null; // bord ouest du gabarit d'origine
let BELLE_PIVOT = null; // pivot de cette rotation [x, z]

// Un point est-il dans (ou au bord de) l'eau, à la profondeur z ? Test par
// distance au tracé central → fonctionne même quand les fleuves se courbent
// et convergent (contrairement à une boîte englobante qui raserait la
// Presqu'île à la Confluence).
function nearRiver(bands, x, z, margin = 0) {
  for (const b of bands) {
    if (!b.cx) continue;
    // IMPORTANT : ne rien exclure au-delà de l'emprise réelle du fleuve.
    // Sans cette borne, le tracé clampé se prolonge en « fleuve fantôme »
    // (bande vide de bâtiments à travers la Croix-Rousse, au nord du vrai
    // bout de la Saône).
    if (b.zMin != null && (z < b.zMin - 30 * MAP.k || z > b.zMax + 30 * MAP.k)) continue;
    if (Math.abs(x - riverCx(b, z)) < riverHalf(b) + margin) return true;
  }
  return false;
}

// VRAI RELIEF (data.relief, tools/relief.mjs) : grille d'altitudes tirée
// du modèle de terrain Terrarium, déjà à l'échelle des hauteurs du jeu.
// Interpolation bilinéaire ; hors grille, plat.
function makeReliefFn(relief) {
  const bin = atob(relief.data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const { n, res, half, scale } = relief;
  const g = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) g[k] = view.getUint16(k * 2, true) / scale; // petit-boutiste
  return (x, z) => {
    const fx = (x + half) / res, fz = (z + half) / res;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const k = j * n + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + n] * (1 - u) + g[k + n + 1] * u) * v;
  };
}

// Distance (m jeu) au plus proche pixel d'eau du masque : chanfrein 3-4 en
// deux passes, une fois au chargement. Sert à faire descendre les collines
// en pente continue jusqu'aux quais (plus de marches à 16 / 48 m).
function waterDistanceFn(mask) {
  const { n, res, bound } = mask;
  const INF = 1e9;
  const d = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) d[k] = mask.grid[k] ? 0 : INF;
  const a = 1, b = Math.SQRT2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      let v = d[k];
      if (i > 0) v = Math.min(v, d[k - 1] + a);
      if (j > 0) {
        v = Math.min(v, d[k - n] + a);
        if (i > 0) v = Math.min(v, d[k - n - 1] + b);
        if (i < n - 1) v = Math.min(v, d[k - n + 1] + b);
      }
      d[k] = v;
    }
  }
  for (let j = n - 1; j >= 0; j--) {
    for (let i = n - 1; i >= 0; i--) {
      const k = j * n + i;
      let v = d[k];
      if (i < n - 1) v = Math.min(v, d[k + 1] + a);
      if (j < n - 1) {
        v = Math.min(v, d[k + n] + a);
        if (i < n - 1) v = Math.min(v, d[k + n + 1] + b);
        if (i > 0) v = Math.min(v, d[k + n - 1] + b);
      }
      d[k] = v;
    }
  }
  return (x, z) => {
    const fx = (x + bound) / res - 0.5, fz = (z + bound) / res - 0.5;
    const i = Math.max(0, Math.min(n - 2, Math.floor(fx))), j = Math.max(0, Math.min(n - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
    const k = j * n + i;
    const c = (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + n] * (1 - u) + d[k + n + 1] * u) * v;
    return c >= INF / 2 ? Infinity : c * res;
  };
}

// Texture « distance à la rive » de l'eau (render/water.js) : chanfrein
// depuis toute maille de terre du masque, piles de ponts comprises
// (ctx.bridgePiers), plafonnée à 16 m. Une seule fois au chargement.
function bakeShoreMap(ctx) {
  const { n, res, bound, grid } = ctx.waterMask;
  const INF = 1e6;
  const d = new Float32Array(n * n);
  for (let k = 0; k < n * n; k++) d[k] = grid[k] ? INF : 0;
  for (const [x, z] of ctx.bridgePiers ?? []) {
    const c = Math.floor((x + bound) / res), r = Math.floor((z + bound) / res);
    if (c >= 0 && r >= 0 && c < n && r < n) d[r * n + c] = 0;
  }
  const a = 1, b = Math.SQRT2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + a);
    if (j > 0) { v = Math.min(v, d[k - n] + a); if (i > 0) v = Math.min(v, d[k - n - 1] + b); if (i < n - 1) v = Math.min(v, d[k - n + 1] + b); }
    d[k] = v;
  }
  for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) {
    const k = j * n + i; let v = d[k];
    if (i < n - 1) v = Math.min(v, d[k + 1] + a);
    if (j < n - 1) { v = Math.min(v, d[k + n] + a); if (i < n - 1) v = Math.min(v, d[k + n + 1] + b); if (i > 0) v = Math.min(v, d[k + n - 1] + b); }
    d[k] = v;
  }
  // canal G = 255 sur l'eau dormante (lacs, bassins : stillWaterInfo) —
  // render/water.js : ni traîne d'écume en aval des rives ni courant
  stillWaterInfo(ctx.waterMask);
  // Le marquage DÉBORDE de 3 mailles sur la terre : le polygone d'eau OSM
  // dépasse un peu le masque, et sur cette marge le lac recevait les rides
  // étirées et l'écume des fleuves (un liseré blanc vertical le long des
  // berges, vu du pédalo). Les fleuves sont loin des lacs : sans risque.
  const stillC = ctx.waterMask.still, eauG = ctx.waterMask.grid;
  const stillG = Uint8Array.from(stillC);
  for (let pass = 0; pass < 3; pass++) {
    const prev = Uint8Array.from(stillG);
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (prev[k] || (eauG?.[k] === 1 && !stillC[k])) continue; // jamais sur une eau courante
      if (prev[k - 1] || prev[k + 1] || prev[k - n] || prev[k + n]) stillG[k] = 1;
    }
  }
  const px = new Uint8Array(n * n * 2);
  for (let k = 0; k < n * n; k++) {
    px[2 * k] = Math.min(255, Math.round((d[k] * res / 16) * 255));
    px[2 * k + 1] = stillG[k] ? 255 : 0;
  }
  ctx.eauDormante = ctx.waterMask.stillStats;
  const tex = new THREE.DataTexture(px, n, n, THREE.RGFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  // la grille couvre [-bound ; -bound + n·res] (n·res ≈ 2·bound)
  setShoreMap(tex, bound, n * res);
}

// Collines réelles : max d'ellipsoïdes analytiques (cap = plateau)
function makeHillsFn(hills) {
  return (x, z) => {
    let best = 0;
    for (const d of hills) {
      const u = (x - d.cx) / d.rx;
      const v = (z - d.cz) / d.rz;
      const q = 1 - u * u - v * v;
      if (q <= 0) continue;
      let h = (d.cy ?? -6) + d.ry * Math.sqrt(q);
      if (d.cap != null) h = Math.min(d.cap, h);
      if (h > best) best = h;
    }
    return best;
  };
}

// DÉTECTION DES FLEUVES par l'espace libre. Idée : dans une ville OSM, tout
// est bâti SAUF l'eau. Les fleuves sont donc les couloirs vides nettement plus
// larges qu'une avenue, ET qui traversent la carte du nord au sud. On repère
// ces couloirs par tranche de z, on les relie en chaînes continues, et on
// garde les deux plus longues = la Saône (ouest) et le Rhône (est).
// Renvoie [{pts:[[z,xCentre,largeur],…], avgX}] trié ouest→est (0, 1 ou 2).
function detectRivers(data, bound) {
  const ZB = 36, XB = 6, AVENUE = 50; // > 50 m de vide = plus large qu'une avenue
  const nz = Math.max(1, Math.ceil((2 * bound) / ZB));
  const xkMin = Math.floor(-bound / XB), xkMax = Math.ceil(bound / XB);
  const nx = xkMax - xkMin + 1;
  const occ = Array.from({ length: nz }, () => new Uint8Array(nx));
  const sliceOf = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z + bound) / ZB)));
  for (const b of data.buildings || []) {
    if (b.sousSol) continue;
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < b.p.length; i += 2) {
      const x = b.p[i], z = b.p[i + 1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const s0 = sliceOf(minZ), s1 = sliceOf(maxZ);
    const gx0 = Math.max(0, Math.floor(minX / XB) - xkMin);
    const gx1 = Math.min(nx - 1, Math.ceil(maxX / XB) - xkMin);
    for (let s = s0; s <= s1; s++) { const row = occ[s]; for (let gx = gx0; gx <= gx1; gx++) row[gx] = 1; }
  }
  // Couloirs vides larges par tranche (bornés par du bâti des DEUX côtés)
  const runsPer = [];
  for (let s = 0; s < nz; s++) {
    const row = occ[s], runs = [];
    let start = -1, seen = false;
    for (let gx = 0; gx < nx; gx++) {
      if (row[gx]) {
        if (start >= 0 && seen) {
          const w = (gx - start) * XB;
          if (w >= AVENUE) runs.push({ x: ((start + gx - 1) / 2 + xkMin) * XB, w });
        }
        start = -1; seen = true;
      } else if (start < 0) start = gx;
    }
    runsPer.push(runs);
  }
  // Chaînage nord→sud : on prolonge une chaîne tant qu'un couloir proche existe
  // (tolère 2 tranches de trou : ponts, place traversante)
  const active = [], done = [];
  for (let s = 0; s < nz; s++) {
    const z = s * ZB - bound + ZB / 2;
    const used = new Set();
    for (const r of runsPer[s]) {
      let best = -1, bd = 1e9;
      for (let ci = 0; ci < active.length; ci++) {
        if (used.has(ci)) continue;
        const d = Math.abs(active[ci].lastX - r.x);
        if (d < bd && d < 80) { bd = d; best = ci; }
      }
      if (best >= 0) {
        const c = active[best];
        c.pts.push([z, r.x, r.w]); c.lastX = r.x; c.gap = 0; used.add(best);
      } else {
        active.push({ pts: [[z, r.x, r.w]], lastX: r.x, gap: 0 });
      }
    }
    for (let ci = active.length - 1; ci >= 0; ci--) {
      if (!used.has(ci) && ++active[ci].gap > 2) { done.push(active[ci]); active.splice(ci, 1); }
    }
  }
  done.push(...active);
  // On garde les chaînes qui traversent une grande partie de la carte (fleuves,
  // pas places ni parcs compacts).
  const minSpan = 2 * bound * 0.4;
  const spanning = done
    .map((c) => {
      const zs = c.pts.map((p) => p[0]);
      return {
        pts: c.pts,
        span: Math.max(...zs) - Math.min(...zs),
        avgX: c.pts.reduce((a, p) => a + p[1], 0) / c.pts.length,
      };
    })
    .filter((c) => c.span >= minSpan);
  // La Presqu'île (avec Bellecour à x≈0) est ENTRE les deux fleuves : on prend
  // donc le couloir traversant le plus proche du centre de CHAQUE côté (Saône
  // à l'ouest, Rhône à l'est) — et non les deux plus larges, qui pouvaient
  // tomber sur un parc ou une périphérie loin du fleuve.
  const west = spanning.filter((c) => c.avgX < 0).sort((a, b) => b.avgX - a.avgX)[0];
  const east = spanning.filter((c) => c.avgX >= 0).sort((a, b) => a.avgX - b.avgX)[0];
  // Repli : s'il n'y a rien d'un côté, on complète avec les plus longues
  const picked = [west, east].filter(Boolean);
  if (picked.length < 2) {
    for (const c of spanning.sort((a, b) => b.span - a.span)) {
      if (!picked.includes(c)) { picked.push(c); if (picked.length === 2) break; }
    }
  }
  return picked.sort((a, b) => a.avgX - b.avgX);
}

// Fleuves à partir de la VRAIE géométrie d'eau OSM (data.waterPolys : anneaux
// [[x,z],…] des surfaces natural=water / riverbank). Bien plus fiable que les
// couloirs entre bâtiments (les quais/ponts bouchent le trou du fleuve). Pour
// chaque tranche de z, on coupe les polygones (scanline) → intervalles d'eau,
// qu'on relie en chaînes = fleuves. Même format de sortie que detectRivers.
function riversFromPolys(polys, bound) {
  if (!Array.isArray(polys) || !polys.length) return [];
  const K = MAP.k;
  const ZB = 24 * K; // tranches fines : virages serrés mieux suivis
  const nz = Math.max(1, Math.ceil((2 * bound) / ZB));
  const active = [], done = [];
  for (let s = 0; s < nz; s++) {
    const z = s * ZB - bound + ZB / 2;
    // Intervalles d'eau calculés PAR polygone (even-odd correct à l'intérieur
    // d'un anneau), puis UNION. Crucial : les surfaces OSM se DOUBLONNENT et se
    // CHEVAUCHENT (natural=water + riverbank sur le même fleuve). En poolant
    // tous les bords, les doublons s'annulaient (le Rhône disparaissait).
    let ivs = [];
    for (const ring of polys) {
      const xs = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const za = a[1], zb = b[1];
        if ((za <= z && zb > z) || (zb <= z && za > z)) {
          xs.push(a[0] + (b[0] - a[0]) * (z - za) / (zb - za));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] >= 6 * K) ivs.push([xs[i], xs[i + 1]]);
      }
    }
    ivs.sort((p, q) => p[0] - q[0]);
    const merged = [];
    for (const iv of ivs) {
      const last = merged[merged.length - 1];
      if (last && iv[0] <= last[1] + 20 * K) last[1] = Math.max(last[1], iv[1]);
      else merged.push([iv[0], iv[1]]);
    }
    const cur = merged.filter((m) => m[1] - m[0] >= 14 * K)
      .map((m) => ({ x: (m[0] + m[1]) / 2, w: m[1] - m[0], lo: m[0], hi: m[1] }));
    // Chaînage nord→sud par PROXIMITÉ D'INTERVALLES : un fleuve continu se
    // recouvre (ou presque) d'une tranche à l'autre, même dans un virage très
    // serré (coude de Saint-Georges) où son CENTRE saute de >150 m alors que
    // les intervalles restent quasi contigus. On accepte un petit trou
    // (< 70 m) entre intervalles ; la prédiction par vitesse reste en repli.
    const usedIv = new Set(), usedCh = new Set();
    const cand = [];
    for (let ci = 0; ci < active.length; ci++) {
      const c = active[ci];
      const pred = c.lastX + (c.vel || 0);
      for (let k = 0; k < cur.length; k++) {
        const iv = cur[k];
        const gapX = Math.max(iv.lo - c.hi, c.lo - iv.hi, 0); // 0 = chevauchement
        const d = Math.abs(iv.x - pred);
        if (gapX < 70 * K) cand.push({ ci, k, score: 10000 - gapX });
        else if (d < 150 * K) cand.push({ ci, k, score: 150 * K - d });
      }
    }
    cand.sort((a, b) => b.score - a.score);
    for (const { ci, k } of cand) {
      if (usedCh.has(ci) || usedIv.has(k)) continue;
      const c = active[ci], iv = cur[k];
      c.vel = 0.6 * (c.vel || 0) + 0.4 * (iv.x - c.lastX);
      c.pts.push([z, iv.x, iv.w]);
      c.lastX = iv.x; c.lo = iv.lo; c.hi = iv.hi; c.gap = 0;
      usedCh.add(ci); usedIv.add(k);
    }
    for (let ci = active.length - 1; ci >= 0; ci--) {
      if (!usedCh.has(ci) && ++active[ci].gap > 3) { done.push(active[ci]); active.splice(ci, 1); }
    }
    for (let k = 0; k < cur.length; k++) {
      if (!usedIv.has(k)) {
        const iv = cur[k];
        active.push({ pts: [[z, iv.x, iv.w]], lastX: iv.x, lo: iv.lo, hi: iv.hi, vel: 0, gap: 0 });
      }
    }
  }
  done.push(...active);
  const minSpan = 2 * bound * 0.3;
  return done
    .map((c) => ({
      pts: c.pts,
      span: Math.max(...c.pts.map((p) => p[0])) - Math.min(...c.pts.map((p) => p[0])),
      avgX: c.pts.reduce((a, p) => a + p[1], 0) / c.pts.length,
    }))
    .filter((c) => c.span >= minSpan && c.pts.length >= 3)
    .sort((a, b) => b.span - a.span)
    .slice(0, 2)
    .sort((a, b) => a.avgX - b.avgX);
}

// Masque d'eau : grille (résolution 4 m) remplie par scanline depuis les
// polygones d'eau OSM. Vérité terrain pour TOUT ce qui doit savoir « ici,
// c'est de l'eau » (lit du terrain, exclusion des bâtiments/arbres, PNJ) —
// contrairement au tracé centerline cx(z), il gère les bras est-ouest du
// fleuve (quai Saint-Vincent) que le balayage nord-sud représente mal.
export function buildWaterMask(polys, bound, res = 4) {
  if (!Array.isArray(polys) || !polys.length) return null;
  const n = Math.ceil((2 * bound) / res);
  const grid = new Uint8Array(n * n);
  const extensions = [];
  for (let row = 0; row < n; row++) {
    const z = -bound + (row + 0.5) * res;
    for (const ring of polys) {
      const xs = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if ((a[1] <= z && b[1] > z) || (b[1] <= z && a[1] > z)) {
          xs.push(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const c0 = Math.max(0, Math.round((xs[i] + bound) / res));
        const c1 = Math.min(n - 1, Math.round((xs[i + 1] + bound) / res));
        for (let c = c0; c <= c1; c++) grid[row * n + c] = 1;
      }
    }
  }
  return {
    res, grid, n, bound,
    extensions,
    isWater(x, z) {
      const c = Math.floor((x + bound) / res), r = Math.floor((z + bound) / res);
      if (c >= 0 && r >= 0 && c < n && r < n && grid[r * n + c] === 1) return true;
      return extensions.some((e) => e.contains(x, z));
    },
  };
}

// Consolide le masque le long des centerlines (évite qu'un grand triangle de
// colline traverse la Saône), puis extrapole le Rhône après la Confluence.
function reinforceRiverWater(mask, bands, rhone, zConf, bound) {
  const { grid, n, res } = mask;
  const paint = (cxAt, half, z0, z1) => {
    const r0 = Math.max(0, Math.floor((z0 + bound) / res));
    const r1 = Math.min(n - 1, Math.ceil((z1 + bound) / res));
    for (let r = r0; r <= r1; r++) {
      const z = -bound + (r + 0.5) * res;
      const cx = cxAt(z);
      const c0 = Math.max(0, Math.floor((cx - half + bound) / res));
      const c1 = Math.min(n - 1, Math.ceil((cx + half + bound) / res));
      for (let c = c0; c <= c1; c++) grid[r * n + c] = 1;
    }
  };

  for (const band of bands) {
    const z0 = Math.max(-bound, band.zMin ?? -bound);
    const z1 = Math.min(bound, band.zMax ?? bound);
    paint((z) => riverCx(band, z), riverHalf(band) + 1.5, z0, z1);
  }

  const K = MAP.k;
  const zStart = Math.max(-bound, zConf - 24 * K);
  const zEnd = bound + 120 * K;
  const anchorZ = Math.min(zStart, rhone.zMax ?? zStart);
  const anchorX = riverCx(rhone, anchorZ);
  const beforeX = riverCx(rhone, anchorZ - 80 * K);
  const slope = THREE.MathUtils.clamp((anchorX - beforeX) / (80 * K), -0.35, 0.35);
  const half = Math.max(30 * K, riverHalf(rhone));
  const continuation = {
    zStart, zEnd, half,
    cx: (z) => anchorX + slope * (z - anchorZ),
    contains(x, z) {
      return z >= zStart && z <= zEnd && Math.abs(x - this.cx(z)) <= half;
    },
  };
  paint(continuation.cx, half, zStart, bound);
  mask.extensions.push(continuation);
  return continuation;
}

// Murets de quai en pierre le long de la frontière eau/terre du masque :
// ils habillent la transition (le terrain est échantillonné à 4 m, l'eau
// suit les polygones exacts → sans muret, l'eau semble déborder par
// endroits). Un seul mesh fusionné, pas de collider (on les enjambe).
function buildQuayEdges(ctx, mask) {
  const { grid, n, res, bound } = mask;
  const at = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? 1 : grid[r * n + c]);
  const TOP = 0.42, BOT = BED_Y - 0.3;

  // 1) Soupe de segments : chaque arête de cellule entre eau et terre,
  // en coordonnées de COINS de grille (entiers → chaînage exact).
  const segs = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r * n + c] !== 1) continue;
      if (!at(r, c - 1)) segs.push([c, r, c, r + 1]);
      if (!at(r, c + 1)) segs.push([c + 1, r, c + 1, r + 1]);
      if (!at(r - 1, c)) segs.push([c, r, c + 1, r]);
      if (!at(r + 1, c)) segs.push([c, r + 1, c + 1, r + 1]);
    }
  }

  // 2) Chaînage des segments en polylignes (par correspondance de coins)
  const key = (x, y) => x * 100000 + y;
  const byEnd = new Map();
  segs.forEach((s, i) => {
    for (const k of [key(s[0], s[1]), key(s[2], s[3])]) {
      if (!byEnd.has(k)) byEnd.set(k, []);
      byEnd.get(k).push(i);
    }
  });
  const used = new Uint8Array(segs.length);
  const chains = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain = [[segs[i][0], segs[i][1]], [segs[i][2], segs[i][3]]];
    for (;;) {
      const tail = chain[chain.length - 1];
      const cands = (byEnd.get(key(tail[0], tail[1])) ?? []).filter((j) => !used[j]);
      if (!cands.length) break;
      const j = cands[0];
      used[j] = 1;
      const s = segs[j];
      chain.push(s[0] === tail[0] && s[1] === tail[1] ? [s[2], s[3]] : [s[0], s[1]]);
    }
    if (chain.length > 3) chains.push(chain);
  }

  // 3) Lissage de Chaikin ×2 : les marches d'escalier de la grille (4 m)
  // deviennent des courbes de berge fluides.
  // Moyenne glissante : un escalier de grille symétrique converge vers SA
  // ligne vraie (droite → droite parfaite), une fenêtre de ±3 points
  // (~12 m) ne touche pas les méandres de 100 m et plus.
  const avg = (pts, w) => pts.map((_, i) => {
    let sx = 0, sz = 0, n2 = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(pts.length - 1, i + w); j++) {
      sx += pts[j][0]; sz += pts[j][1]; n2++;
    }
    return [sx / n2, sz / n2];
  });
  const chaikin = (pts) => {
    const out = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      out.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(pts[pts.length - 1]);
    return out;
  };

  // 4) Muret vertical + couvre-mur + PROMENADE DE QUAI (5 m côté terre)
  // le long de chaque contour lissé. Perpendiculaires MOYENNÉES par point
  // (joints biseautés) et côté terre décidé UNE FOIS par chaîne : plus de
  // « dents » ni de quads retournés dans les courbes.
  const wallPos = [], walkPos = [];
  const toWorld = ([cx2, rz]) => [-bound + cx2 * res, -bound + rz * res];
  ctx.quayContours = []; // consommé par lampSpotsOsm : la VRAIE berge
  for (const chainRaw of chains) {
    const pts = chaikin(avg(chaikin(avg(chainRaw, 3)), 2)).map(toWorld);
    // Perpendiculaire moyenne par point
    const perps = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      return [-dz / l, dx / l];
    });
    // Côté terre : vote majoritaire sur quelques sondes de la chaîne
    let vote = 0;
    for (let i = 4; i < pts.length - 4; i += Math.max(4, pts.length >> 3)) {
      vote += mask.isWater(pts[i][0] + perps[i][0] * 2.5, pts[i][1] + perps[i][1] * 2.5) ? -1 : 1;
    }
    const sgn = vote >= 0 ? 1 : -1;
    // berge d'eau dormante (lac) : bordure basse, pelouse jusqu'au bord
    const c0 = chainRaw[0]; // coin de grille : une des 4 mailles autour est de l'eau
    let still = false;
    for (const [dc, dr] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const c = c0[0] + dc, r = c0[1] + dr;
      if (c >= 0 && r >= 0 && c < n && r < n && grid[r * n + c] === 1) { still = !!mask.still?.[r * n + c]; break; }
    }
    const top = still ? WATER_Y + 0.32 : TOP;
    ctx.quayContours.push({ pts, perps, sgn, still });
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      if (Math.hypot(x2 - x1, z2 - z1) < 0.05) continue;
      const [p1x, p1z] = [perps[i][0] * sgn, perps[i][1] * sgn];
      const [p2x, p2z] = [perps[i + 1][0] * sgn, perps[i + 1][1] * sgn];
      const cw = still ? 0.35 : 0.55;
      wallPos.push(
        x1, BOT, z1, x2, BOT, z2, x2, top, z2,
        x1, BOT, z1, x2, top, z2, x1, top, z1,
        // couvre-mur de 0,55 m côté terre, joints biseautés
        x1, top, z1, x2, top, z2, x2 + p2x * cw, top, z2 + p2z * cw,
        x1, top, z1, x2 + p2x * cw, top, z2 + p2z * cw, x1 + p1x * cw, top, z1 + p1z * cw
      );
      if (still) continue;
      const wy = 0.03;
      // Promenade piétonne de 6 m : la route des quais commence juste après
      walkPos.push(
        x1, wy, z1, x2, wy, z2, x2 + p2x * 6, wy, z2 + p2z * 6,
        x1, wy, z1, x2 + p2x * 6, wy, z2 + p2z * 6, x1 + p1x * 6, wy, z1 + p1z * 6
      );
    }
  }
  ctx.rive = indexRive(ctx.quayContours); // distance signée au muret (solQuai.js)
  if (!wallPos.length) return;
  const mk = (arr, color) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      color, side: THREE.DoubleSide,
    }));
    mesh.userData.noShadow = true;
    ctx.scene.add(mesh);
  };
  // LACS (jamais les fleuves : les bas-ports touchent le mur) : l'eau des polygones OSM s'arrête parfois 1 à 4 m avant le muret (on voyait le
  // lit) : une bande au même niveau, 2 cm dessous, la mène jusqu'à la pierre
  const bande = [], uvs = [];
  for (const { pts, perps, sgn, still } of ctx.quayContours) for (let i = 0; still && i + 1 < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1], a = perps[i], b = perps[i + 1], L = -5 * sgn;
    const q = [[x1, z1], [x2, z2], [x2 + b[0] * L, z2 + b[1] * L], [x1 + a[0] * L, z1 + a[1] * L]];
    const haut = (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) - (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) > 0;
    for (const k of haut ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { bande.push(q[k][0], WATER_Y - 0.02, q[k][1]); uvs.push(q[k][0] / 18, -q[k][1] / 18); }
  }
  const eau = new THREE.BufferGeometry();
  eau.setAttribute('position', new THREE.Float32BufferAttribute(bande, 3));
  eau.setAttribute('normal', new THREE.Float32BufferAttribute(bande.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  eau.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  const rubanEau = new THREE.Mesh(eau, riverWaterMaterial());
  rubanEau.name = 'eau-rives';
  rubanEau.userData.noShadow = true;
  ctx.scene.add(rubanEau);
  mk(wallPos, 0x968f7d);
  mk(walkPos, 0x9a9383); // dallage de promenade, pierre claire
}

// Rend l'eau DIRECTEMENT depuis les polygones OSM (forme exacte, virages et
// bras est-ouest compris) — plus aucune approximation par ruban.
export function buildWaterSurfaces(ctx, polys) {
  // Dédoublonnage : natural=water et riverbank décrivent souvent le même plan
  const seen = new Set(), uniq = [];
  for (const p of polys) {
    const key = p.length + ':' + p[0] + ':' + p[p.length >> 1];
    if (!seen.has(key)) { seen.add(key); uniq.push(p); }
  }
  // Eau PBR partagée (render/water.js) : reflets du ciel, rides animées
  const mat = riverWaterMaterial();
  uniq.forEach((ring, i) => {
    // Forme en (x, −z) puis rotation −90° : géographie préservée, normale
    // vers le haut (une rotation +90° inverserait la carte).
    const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 18, uv.getY(k) / 18);
    const mesh = new THREE.Mesh(geo, mat);
    // Léger étagement pour éviter le z-fighting entre surfaces qui se chevauchent
    mesh.position.y = WATER_Y + (i % 3) * 0.02;
    ctx.scene.add(mesh);
  });
  ctx.updatables.push((dt) => mat.userData.tick(dt, ctx.env?.night ?? 0));
}

// EAU DORMANTE (16/12/2026) : composantes d'eau (4-voisins) de moins de
// 1,8 km dans leur plus grande longueur = lacs et bassins (Tête d'Or) ; les
// fleuves traversent la carte (le masque s'arrête avec les polygones OSM,
// ils n'en touchent pas toujours le bord). mask.still[k] = 1 sur ces mailles,
// mask.stillDist(x, z) = distance (m) à l'eau dormante, plafonnée à 40 m.
// Calculé une fois, après la reconstruction des îles.
const BANK_W = 16; // berge en pente douce autour de l'eau dormante (m)
function stillWaterInfo(mask) {
  if (mask.still) return mask;
  const { n, res, grid } = mask;
  const still = new Uint8Array(n * n), comp = new Int32Array(n * n).fill(-1), pile = [];
  let i0 = n, i1 = -1, j0 = n, j1 = -1, plans = 0, m2 = 0;
  for (let s0 = 0; s0 < n * n; s0++) {
    if (!grid[s0] || comp[s0] >= 0) continue;
    const cells = [];
    let a0 = n, a1 = 0, b0 = n, b1 = 0;
    comp[s0] = s0; pile.push(s0);
    while (pile.length) {
      const k = pile.pop(), i = k % n, j = (k - i) / n;
      cells.push(k);
      if (i < a0) a0 = i; if (i > a1) a1 = i; if (j < b0) b0 = j; if (j > b1) b1 = j;
      if (i > 0 && grid[k - 1] && comp[k - 1] < 0) { comp[k - 1] = s0; pile.push(k - 1); }
      if (i < n - 1 && grid[k + 1] && comp[k + 1] < 0) { comp[k + 1] = s0; pile.push(k + 1); }
      if (j > 0 && grid[k - n] && comp[k - n] < 0) { comp[k - n] = s0; pile.push(k - n); }
      if (j < n - 1 && grid[k + n] && comp[k + n] < 0) { comp[k + n] = s0; pile.push(k + n); }
    }
    if (Math.max(a1 - a0, b1 - b0) * res > 1800) continue;
    plans++; m2 += cells.length * res * res;
    for (const k of cells) still[k] = 1;
    i0 = Math.min(i0, a0); i1 = Math.max(i1, a1); j0 = Math.min(j0, b0); j1 = Math.max(j1, b1);
  }
  mask.still = still;
  mask.stillStats = { plans, m2 };
  // distance à l'eau dormante (chanfrein) dans son cadre élargi de 40 m
  const M = Math.ceil(40 / res);
  i0 = Math.max(0, i0 - M); j0 = Math.max(0, j0 - M); i1 = Math.min(n - 1, i1 + M); j1 = Math.min(n - 1, j1 + M);
  const w = i1 - i0 + 1, h = j1 - j0 + 1;
  if (w <= 0 || h <= 0) { mask.stillDist = () => Infinity; return mask; }
  const d = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = still[(j0 + j) * n + i0 + i] ? 0 : 1e6;
  const D = Math.SQRT2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + 1);
    if (j > 0) { v = Math.min(v, d[k - w] + 1); if (i > 0) v = Math.min(v, d[k - w - 1] + D); if (i < w - 1) v = Math.min(v, d[k - w + 1] + D); }
    d[k] = v;
  }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) {
    const k = j * w + i; let v = d[k];
    if (i < w - 1) v = Math.min(v, d[k + 1] + 1);
    if (j < h - 1) { v = Math.min(v, d[k + w] + 1); if (i < w - 1) v = Math.min(v, d[k + w + 1] + D); if (i > 0) v = Math.min(v, d[k + w - 1] + D); }
    d[k] = v;
  }
  const bound = mask.bound;
  // bilinéaire (la berge suit la distance sans marches de 4 m)
  mask.stillDist = (x, z) => {
    const u = (x + bound) / res - 0.5 - i0, v = (z + bound) / res - 0.5 - j0;
    if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return Infinity;
    const iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv, k = iv * w + iu;
    const c = (d[k] * (1 - fu) + d[k + 1] * fu) * (1 - fv) + (d[k + w] * (1 - fu) + d[k + w + 1] * fu) * fv;
    return c > 1e5 ? Infinity : Math.max(0, c * res - res * 0.5);
  };
  return mask;
}

// pavillons des parcs : pierre dorée, ocre, brique, enduit crème
const PARC_TINTS = [0xdcc9a4, 0xc9a77c, 0xb57a5c, 0xe4d6bb, 0xa9704f, 0xd3bb8e];

// ÎLES DES LACS (16/12/2026) : fetch-osm n'exporte que le contour EXTÉRIEUR
// des plans d'eau ; les îles (trous des multipolygones) étaient de l'eau.
// Au lac de la Tête d'Or, la grande île de la baie nord n'existait pas : ses
// allées flottaient sur le lac en boucle. On la reconstruit d'après ce qui
// est posé dessus : espaces verts OSM dans le plan d'eau, allées qui ne
// touchent aucune rive (une passerelle touche la terre à un bout), puis
// fermeture (dilatation / érosion de 2 mailles) et remplissage de l'eau
// enfermée. Seulement pour les plans d'eau de moins de 1,8 km (pas les
// fleuves) ; l'île du Souvenir garde son sol à elle (teteDor.js).
function carveLakeIslands(mask, data, souvenir) {
  const { grid, n, res, bound } = mask;
  const cell = (x, z) => [Math.floor((x + bound) / res), Math.floor((z + bound) / res)];
  const isW = (c, r) => c >= 0 && r >= 0 && c < n && r < n && grid[r * n + c] === 1;
  const inR = (r, x, z) => {
    let ins = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i], [xj, zj] = r[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
    }
    return ins;
  };
  const loinSouvenir = (x, z) => Math.hypot(x - souvenir[0], z - souvenir[1]) > 75;
  let iles = 0, m2 = 0;
  const cells = []; // centres des mailles rendues à la terre (pelouse, greens.js)
  for (const R of data.waterPolys ?? []) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of R) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (Math.max(x1 - x0, z1 - z0) > 1800) continue;
    const [c0, r0] = cell(x0, z0), [c1, r1] = cell(x1, z1);
    const w = c1 - c0 + 1, h = r1 - r0 + 1;
    if (w < 3 || h < 3) continue;
    const land = new Uint8Array(w * h);
    const mark = (x, z, rad) => {
      const [ca, ra] = cell(x - rad, z - rad), [cb, rb] = cell(x + rad, z + rad);
      for (let r = Math.max(r0, ra); r <= Math.min(r1, rb); r++) for (let c = Math.max(c0, ca); c <= Math.min(c1, cb); c++) {
        const cx = -bound + (c + 0.5) * res, cz = -bound + (r + 0.5) * res;
        if (Math.hypot(cx - x, cz - z) <= rad + res * 0.5 && isW(c, r)) land[(r - r0) * w + c - c0] = 1;
      }
    };
    let found = false;
    // espaces verts posés dans le plan d'eau
    for (const g of data.greens ?? []) {
      const pts = [];
      let inside = 0;
      for (let i = 0; i + 1 < g.p.length; i += 2) { pts.push([g.p[i], g.p[i + 1]]); if (inR(R, g.p[i], g.p[i + 1])) inside++; }
      if (pts.length < 3 || inside < pts.length * 0.8) continue;
      if (!pts.every(([x, z]) => loinSouvenir(x, z))) continue;
      let gx0 = Infinity, gx1 = -Infinity, gz0 = Infinity, gz1 = -Infinity;
      for (const [x, z] of pts) { gx0 = Math.min(gx0, x); gx1 = Math.max(gx1, x); gz0 = Math.min(gz0, z); gz1 = Math.max(gz1, z); }
      for (let z = gz0; z <= gz1; z += res * 0.5) for (let x = gx0; x <= gx1; x += res * 0.5) if (inR(pts, x, z)) mark(x, z, 3);
      for (const [x, z] of pts) mark(x, z, 3);
      found = true;
    }
    // allées sur l'eau qui ne touchent pas la terre (une passerelle, si)
    const tours = [];
    for (const pa of data.paths ?? []) {
      const pts = [];
      for (let i = 0; i + 1 < pa.p.length; i += 2) pts.push([pa.p[i], pa.p[i + 1]]);
      if (!pts.length || !pts.every(([x, z]) => inR(R, x, z) && loinSouvenir(x, z))) continue;
      const bout = (p) => { const [c, r] = cell(p[0], p[1]); return isW(c, r); };
      if (!bout(pts[0]) || !bout(pts[pts.length - 1])) continue;
      if (pts.length > 1) tours.push(pts.slice());
      const rad = Math.max(6, (pa.w ?? 2) / 2 + 4);
      for (let i = 0; i < pts.length; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[Math.min(i + 1, pts.length - 1)];
        const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.ceil(L / (res * 0.5)));
        for (let j = 0; j <= k; j++) mark(ax + ((bx - ax) * j) / k, az + ((bz - az) * j) / k, rad);
      }
      found = true;
    }
    if (!found) continue;
    // tour de l'île : allées raboutées bout à bout (12 m), la chaîne refermée
    // si ses deux bouts sont à moins de 90 m — tout l'intérieur est de la terre
    tours.sort((a, b) => b.length - a.length);
    const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    while (tours.length) {
      let ch = tours.shift(), grow = true;
      while (grow) {
        grow = false;
        for (let i = 0; i < tours.length; i++) {
          const t = tours[i], a = ch[0], b = ch[ch.length - 1];
          if (d2(b, t[0]) < 12) ch = ch.concat(t);
          else if (d2(b, t[t.length - 1]) < 12) ch = ch.concat(t.slice().reverse());
          else if (d2(a, t[t.length - 1]) < 12) ch = t.concat(ch);
          else if (d2(a, t[0]) < 12) ch = t.slice().reverse().concat(ch);
          else continue;
          tours.splice(i, 1); grow = true; break;
        }
      }
      let L = 0;
      for (let i = 1; i < ch.length; i++) L += d2(ch[i - 1], ch[i]);
      if (ch.length < 4 || L < 120 || d2(ch[0], ch[ch.length - 1]) > 90) continue;
      let qx0 = Infinity, qx1 = -Infinity, qz0 = Infinity, qz1 = -Infinity;
      for (const [x, z] of ch) { qx0 = Math.min(qx0, x); qx1 = Math.max(qx1, x); qz0 = Math.min(qz0, z); qz1 = Math.max(qz1, z); }
      for (let z = qz0; z <= qz1; z += res * 0.5) for (let x = qx0; x <= qx1; x += res * 0.5) if (inR(ch, x, z)) mark(x, z, 2);
    }
    // fermeture : dilatation puis érosion de 2 mailles
    const morph = (src, dil) => {
      const out = new Uint8Array(w * h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        let v = dil ? 0 : 1;
        for (let dr = -2; dr <= 2 && v === (dil ? 0 : 1); dr++) for (let dc = -2; dc <= 2; dc++) {
          if (dr * dr + dc * dc > 5) continue;
          const rr = r + dr, cc = c + dc;
          const s = rr < 0 || cc < 0 || rr >= h || cc >= w ? 0 : src[rr * w + cc];
          if (dil && s) { v = 1; break; }
          if (!dil && !s) { v = 0; break; }
        }
        out[r * w + c] = v;
      }
      return out;
    };
    const closed = morph(morph(land, true), false);
    for (let k = 0; k < w * h; k++) {
      if (!(closed[k] || land[k])) continue;
      const c = c0 + (k % w), r = r0 + Math.floor(k / w);
      const cx = -bound + (c + 0.5) * res, cz = -bound + (r + 0.5) * res;
      if (isW(c, r) && loinSouvenir(cx, cz)) land[k] = 2;
    }
    // l'eau enfermée par les îles devient terre (on garde la plus grande nappe)
    const comp = new Int32Array(w * h).fill(-1), sizes = [], pile = [];
    for (let k = 0; k < w * h; k++) {
      const c = c0 + (k % w), r = r0 + Math.floor(k / w);
      if (land[k] === 2 || !isW(c, r) || comp[k] >= 0) continue;
      const id = sizes.length;
      let sz = 0;
      comp[k] = id; pile.push(k);
      while (pile.length) {
        const q = pile.pop(), qc = q % w, qr = (q - qc) / w;
        sz++;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ac = qc + dc, ar = qr + dr;
          if (ac < 0 || ar < 0 || ac >= w || ar >= h) continue;
          const a = ar * w + ac;
          if (comp[a] >= 0 || land[a] === 2 || !isW(c0 + ac, r0 + ar)) continue;
          comp[a] = id; pile.push(a);
        }
      }
      sizes.push(sz);
    }
    const big = sizes.indexOf(Math.max(...sizes));
    for (let k = 0; k < w * h; k++) {
      const c = c0 + (k % w), r = r0 + Math.floor(k / w);
      if (comp[k] >= 0 && comp[k] !== big && sizes[comp[k]] * res * res < 20000) land[k] = 2;
      if (land[k] === 2) { grid[r * n + c] = 0; m2 += res * res; cells.push(-bound + (c + 0.5) * res, -bound + (r + 0.5) * res); }
    }
    iles++;
  }
  return { plans: iles, m2, cells, res };
}

// Ruban aval du Rhône : prolonge visuellement et physiquement le fleuve au
// sud de l'emprise OSM. Il chevauche légèrement l'eau réelle à la jonction,
// puis continue derrière la limite jouable pour fermer proprement l'horizon.
function buildRiverContinuation(ctx, continuation) {
  const positions = [], uvs = [];
  const STEP = 12;
  for (let za = continuation.zStart; za < continuation.zEnd; za += STEP) {
    const zb = Math.min(za + STEP, continuation.zEnd);
    const la = continuation.cx(za) - continuation.half;
    const ra = continuation.cx(za) + continuation.half;
    const lb = continuation.cx(zb) - continuation.half;
    const rb = continuation.cx(zb) + continuation.half;
    positions.push(
      la, 0, za, lb, 0, zb, rb, 0, zb,
      la, 0, za, rb, 0, zb, ra, 0, za
    );
    const va = za / 18, vb = zb / 18;
    uvs.push(0, va, 0, vb, 1, vb, 0, va, 1, vb, 1, va);
  }
  const geometry = () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  };
  const bed = new THREE.Mesh(geometry(), new THREE.MeshLambertMaterial({ color: 0x27352b }));
  bed.position.y = BED_Y + 0.02;
  ctx.scene.add(bed);

  // Même eau que les fleuves OSM (le temps est déjà avancé par eux)
  const water = new THREE.Mesh(geometry(), riverWaterMaterial());
  water.userData.eau = true; // (render/retros.js)
  water.position.y = WATER_Y + 0.015;
  ctx.scene.add(water);
}

// Construction ASYNCHRONE (15/12/2026) : un seul bloc de 30 à 40 s gelait
// l'onglet (« la page ne répond pas » sur les PC de bureau sans carte
// graphique). `pause` rend la main au navigateur entre les grandes étapes
// (barre de chargement, saisies) ; l'ORDRE des étapes et des rand() ne
// change pas, la ville reste la même chez tous. Rien du réseau ni de la
// boucle de rendu ne tourne avant la fin (créés après dans main.js).
export async function buildRealCity(ctx, data) {
  const pause = ctx.buildPause ?? (async () => {});
  setMapScale(data.scale ?? 0.5, data.hScale ?? 0.6);
  const K = MAP.k, KH = MAP.kh; // grandeurs de carte réglées à l'échelle 0,5 / 0,6
  ctx.map = MAP;
  const bound = data.bound;
  ctx.worldBound = bound;
  ctx.waterBands = data.water;
  ctx.osmScale = data.scale ?? 0.5;
  // Rues ajustées aux façades réelles (largeur de chaussée, trottoirs)
  {
    const t0 = performance.now();
    const fit = fitRoadsToFacades(data);
    console.info(`🛣️ Rues ajustées aux façades : ${fit.roads} en ${Math.round(performance.now() - t0)} ms`);
  }
  // Grille d'occupation des jardins des collines : calculée dans un worker
  // pendant la suite de la construction (jardins.js, occupation.js)
  // (même condition que `full` plus bas : ville complète à relief)
  ctx.occupationPromise = Array.isArray(data.hills) && data.hills.length > 0 && data.relief ? lancerOccupation(data, bound) : null;

  // ALIGNER L'EAU SUR LA VILLE. Tout est bâti sauf l'eau : on détecte les
  // couloirs vides plus larges qu'une avenue qui traversent la carte → ce sont
  // la Saône (ouest) et le Rhône (est). On les colle sur ces couloirs, à toute
  // profondeur, courbes comprises. (Voir detectRivers.)
  const HALF_CAP = 82 * K;
  // Priorité à la VRAIE forme d'eau OSM si le JSON la fournit (data.waterPolys),
  // sinon repli sur la détection par couloirs entre bâtiments.
  const polyRivers = riversFromPolys(data.waterPolys, bound);
  const rivers = polyRivers.length ? polyRivers : detectRivers(data, bound);
  // Ordre des bandes d'eau ouest→est pour l'appariement avec les fleuves détectés
  const bandsWE = [...data.water].sort((a, b) => (a.minX + a.maxX) - (b.minX + b.maxX));
  bandsWE.forEach((band, i) => {
    const r = rivers[i];
    if (!r || r.pts.length < 3) { delete band.center; return; }
    // Lissage du tracé (moyenne glissante) pour un lit fluide
    const WIN = 6, src = r.pts; // fenêtre large : virages fluides, fini le zigzag
    const pts = src.map((p, k) => {
      let sx = 0, n = 0;
      for (let j = Math.max(0, k - WIN); j <= Math.min(src.length - 1, k + WIN); j++) { sx += src[j][1]; n++; }
      return [p[0], sx / n];
    });
    band.cx = makeCenterline(pts);
    const ws = src.map((p) => p[2]).sort((a, b) => a - b);
    band.w = Math.min(Math.max(ws[ws.length >> 1] - 14 * K, 24 * K), HALF_CAP * 2);
    let lo = Infinity, hi = -Infinity;
    for (const [, x] of pts) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    band.minX = lo - band.w / 2;
    band.maxX = hi + band.w / 2;
    // Étendue réelle du fleuve (z) : l'eau et les quais ne débordent plus en
    // ligne droite au-delà (fini les « restes de quais » qui prolongeaient
    // le fleuve là où il n'y en a plus).
    band.zMin = pts[0][0];
    band.zMax = pts[pts.length - 1][0];
  });
  const rand = makeRand(7);
  const full = Array.isArray(data.hills) && data.hills.length > 0;

  const sorted = [...data.water].sort((a, b) => a.minX - b.minX);
  const west = sorted[0];
  const east = sorted[sorted.length - 1];

  // (Plus de recalage de Fourvière : il compensait des fleuves mal placés.
  // Maintenant que l'eau vient de la vraie géométrie OSM, les collines codées
  // en dur — issues des mêmes coordonnées OSM — retombent naturellement à leur
  // place par rapport aux fleuves.)

  // Plus de boîte englobante pour l'eau : avec des fleuves courbes qui
  // convergent à la Confluence, une boîte raserait la Presqu'île. L'exclusion
  // des bâtiments/arbres se fait par distance au tracé (nearRiver), par z.
  WATER_RECTS = [];

  let WEST = -(bound + 2);
  const EAST = bound + 2;
  let legacyHill = null;

  // Confluence (les deux régimes) : la Presqu'île finit en pointe entre les
  // deux fleuves, qui fusionnent au sud en un seul fleuve.
  const zConf = full ? (data.confluenceZ ?? bound - 90 * K) : bound - 70;
  const CONF = {
    xL: west.minX, xR: east.maxX,
    x0: west.maxX, x1: east.minX,
    zStart: zConf,
    zTip: zConf + Math.min(130 * K, (east.minX - west.maxX) * 0.7),
    zEnd: bound + 120 * K,
  };
  // Conserver l'ancienne réserve et ses exclusions AVANT les rand() :
  // la déplacer décalerait le décor partagé. Le musée OSM suit désormais
  // son emprise réelle, ces coordonnées ne servent qu'au modèle de secours.
  const museumZ = zConf - 58 * K;
  const museumWest = riverCx(west, museumZ) + riverHalf(west);
  const museumEast = riverCx(east, museumZ) - riverHalf(east);
  const museumX = (museumWest + museumEast) / 2;
  const MUSEUM_RECT = {
    minX: museumX - 42 * K, maxX: museumX + 42 * K,
    minZ: museumZ - 28 * K, maxZ: museumZ + 28 * K,
  };
  // Réserve bâtiments : toute la zone de confluence (eau + pointe + musée)
  const CONF_RECT = { minX: west.minX, maxX: east.maxX, minZ: zConf - 30 * K, maxZ: bound + 300 * K };

  if (full) {
    // --- VILLE COMPLÈTE : le vrai Lyon OSM tel quel. L'eau est rendue
    // DIRECTEMENT depuis les polygones OSM (bras est-ouest du quai
    // Saint-Vincent compris) ; le masque d'eau creuse le lit dans le terrain
    // et sert de vérité pour bâtiments/arbres/PNJ. Les collines réelles
    // (Fourvière, Croix-Rousse — mêmes coordonnées OSM que le reste) posent
    // le relief partout où il n'y a pas d'eau. Aucune zone rasée.
    HILL_RECT = null;
    // Place Bellecour À L'ÉCHELLE, encadrée par les vraies façades OSM.
    // La salle d'arcade devient le pavillon central de la place (comme les
    // vrais pavillons de Bellecour) — déplacée AVANT toute construction pour
    // que zones réservées, portes et bornes suivent.
    // gabarit réglé à l'échelle 0,5 : × K (une seule fois : il est mutable)
    if (!BELLECOUR_REAL.k) {
      for (const f of ['minX', 'maxX', 'minZ', 'maxZ']) BELLECOUR_REAL[f] *= K;
      BELLECOUR_REAL.k = K;
    }
    BELLE_RECT = BELLECOUR_REAL;
    ctx.bellecourRect = BELLECOUR_REAL;

    // AXE DE LA PRESQU'ÎLE : la vraie place Bellecour n'est pas alignée
    // nord-sud, elle est PERPENDICULAIRE aux fleuves (et aux avenues qui
    // les suivent). On mesure la pente moyenne des deux tracés au niveau
    // de la place et on tourne toute la place de cet angle (voir belleCtx).
    const slopeOf = (b) => (b?.cx ? (b.cx(150 * K) - b.cx(-150 * K)) / (300 * K) : 0); // fenêtre large : l'axe des avenues, pas le méandre local
    const mAvg = (slopeOf(west) + slopeOf(east)) / 2;
    const bcx0 = (BELLECOUR_REAL.minX + BELLECOUR_REAL.maxX) / 2;
    const bcz0 = (BELLECOUR_REAL.minZ + BELLECOUR_REAL.maxZ) / 2;
    const bYaw = Math.atan(mAvg);
    const bCos = Math.cos(bYaw), bSin = Math.sin(bYaw);
    BELLE_YAW = bYaw;
    // PLACE CALÉE SUR LES VRAIES RUES. Le gabarit de la place (BELLECOUR_REAL)
    // était un rectangle théorique : il débordait de 6 à 12 m sur les rues
    // qui la bordent au nord et au sud, et de 25 m à l'ouest — d'où des
    // alignements d'arbres plantés sur la chaussée et des rues masquées.
    // On mesure donc, dans le repère tourné de la place, la distance du
    // centre au bord de la première rue de chaque côté (médiane de 13
    // rayons) et on RESSERRE le rectangle dessus. Le pivot et l'angle ne
    // bougent pas : statue, pavillon et tags restent exactement où ils sont.
    BELLE_PIVOT = [bcx0, bcz0];
    {
      const segs = [];
      for (const r of data.roads ?? []) {
        if (r.w < 5) continue;
        const p = r.p;
        for (let i = 0; i + 3 < p.length; i += 2) {
          if (Math.abs(p[i] - bcx0) < 260 * K && Math.abs(p[i + 1] - bcz0) < 260 * K) segs.push([p[i], p[i + 1], p[i + 2], p[i + 3], r.w]);
        }
      }
      const edge = (dx, dz, px, pz, span) => {
        const ds = [];
        for (let k = -6; k <= 6; k++) {
          const ox = bcx0 + px * span * (k / 6), oz = bcz0 + pz * span * (k / 6);
          let bt = Infinity, bw = 0;
          for (const [x1, z1, x2, z2, w] of segs) {
            const ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex;
            if (Math.abs(den) < 1e-9) continue;
            const t = ((x1 - ox) * ez - (z1 - oz) * ex) / den;
            const u = ((x1 - ox) * dz - (z1 - oz) * dx) / den;
            if (t > 20 * K && u >= 0 && u <= 1 && t < bt) { bt = t; bw = w; }
          }
          if (bt < 150 * K) ds.push(bt - roadWidthOf(bw) / 2 - sidewalkDefault()); // bord de chaussée + trottoir
        }
        ds.sort((a, b) => a - b);
        return ds.length >= 5 ? ds[ds.length >> 1] : null;
      };
      // axes locaux de la place dans le monde (voir apply ci-dessous)
      const ux = bCos, uz = -bSin, vx = bSin, vz = bCos;
      const B0 = BELLECOUR_REAL;
      BELLE_X0 = B0.minX;
      const fit = (found, old, lo) => (found == null ? old : Math.max(lo, Math.min(old, found)));
      const west = fit(edge(-ux, -uz, vx, vz, 34 * K), bcx0 - B0.minX, 40 * K);
      const north = fit(edge(-vx, -vz, ux, uz, 52 * K), bcz0 - B0.minZ, 34 * K);
      const south = fit(edge(vx, vz, ux, uz, 52 * K), B0.maxZ - bcz0, 34 * K);
      B0.minX = bcx0 - west;
      B0.minZ = bcz0 - north;
      B0.maxZ = bcz0 + south;
      console.log(`Bellecour calée sur les rues : ouest ${west.toFixed(1)} m, nord ${north.toFixed(1)} m, sud ${south.toFixed(1)} m du centre.`);
    }
    ctx.belleRot = {
      yaw: bYaw,
x0: BELLE_X0, cx: bcx0, cz: bcz0, // pivot de la rotation (≠ centre du rectangle resserré)
      apply(x, z) {
        const dx = x - bcx0, dz = z - bcz0;
        return [bcx0 + dx * bCos + dz * bSin, bcz0 - dx * bSin + dz * bCos];
      },
    };

    // Salle d'arcade : le pavillon SUD-EST de la place, celui de l'Office du
    // tourisme (23/12/2026, demande de Polo ; elle était au centre-ouest).
    // Tout le plan de la place est dans shared/bellecour.js.
    [ARCADE.x, ARCADE.z] = ctx.belleRot.apply(BELLE_PLAN.arcade.u, BELLE_PLAN.arcade.v);
    ctx.bancsPlace = bancsBellecour(ctx.belleRot); // (versés dans mobilier.js)
    // Fresque des Lyonnais : peinte sur la VRAIE façade (angle quai
    // Saint-Vincent / rue de la Martinière, 45,7672 N 4,8274 E), choisie
    // parmi les murs OSM à la construction des bâtiments — plus de mur
    // isolé sur une place rasée aux coordonnées de la ville procédurale.
    {
      const sc = data.scale ?? 0.5;
      ctx.fresqueTarget = {
        x: (4.82738 - 4.8320) * 111320 * Math.cos((45.7578 * Math.PI) / 180) * sc,
        z: (45.7578 - 45.76716) * 111132 * sc,
      };
      MUR_PEINT.onFacade = true;
      // Autres murs peints (Mur des Canuts…) : même choix de façade réelle
      ctx.murTargets = MURS.map((m) => ({
        id: m.id,
        x: (m.lon - 4.8320) * 111320 * Math.cos((45.7578 * Math.PI) / 180) * sc,
        z: (45.7578 - m.lat) * 111132 * sc,
      }));
    }
    // Stand de tir : coin NORD-EST de l'esplanade, le long des arbres et dans
    // l'axe de la place (23/12/2026, Polo : « là, il est en travers, au milieu »)
    {
      const [rx, rz] = ctx.belleRot.apply(BELLE_PLAN.stand.u, BELLE_PLAN.stand.v);
      RANGE.x = rx;
      RANGE.targetsZ = rz - 8;
      RANGE.backZ = RANGE.targetsZ - 6;
      RANGE.counterZ = RANGE.targetsZ + 22;
      RANGE.z = RANGE.counterZ - 6;
      // … et TOURNÉ comme la place (il restait droit sur une place en
      // biais) : pivot au centre du stand, voir rotatedCtx dans main.js
      const pz = (RANGE.backZ + RANGE.counterZ) / 2, yaw = ctx.belleRot.yaw;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      RANGE.rot = { yaw, cx: rx, cz: pz, apply: (x, z) => [rx + (x - rx) * c + (z - pz) * s, pz - (x - rx) * s + (z - pz) * c] };
    }
    // Basilique RECULÉE de 18 m vers le cœur de la colline (elle débordait
    // dans le vide au bord de la pente) ; esplanade dégagée autour, et parc
    // du Rosaire qui descend vers Saint-Jean (sans bâtiments, planté d'arbres).
    const basPos = data.poi?.basilica ?? [-369 * K, -244.5 * K];
    const basX = basPos[0] - 18 * K, basZ = basPos[1];
    const ESPL = { minX: basX - 44 * K, maxX: basX + 40 * K, minZ: basZ - 32 * K, maxZ: basZ + 32 * K };
    // (11/12/2026) bord est du parc ramené à la gare de la ficelle
    // (avenue Adolphe-Max) : il arrivait jusqu'à la place Saint-Jean et
    // rasait les maisons de la rue Saint-Jean devant la cathédrale
    const PARC = { minX: basX + 40 * K, maxX: -228 * K, minZ: -292 * K, maxZ: -142 * K };
    // gare basse de la ficelle (hors du parc depuis le 11/12/2026) : réservée
    const GARE = { minX: -222 * K - 16, maxX: -222 * K + 14, minZ: -150 * K - 14, maxZ: -150 * K + 14 };
    // LA VRAIE COLLINE (21/12/2026, colline.js) : relief de l'IGN, basilique et
    // funiculaires à leur place d'OpenStreetMap. Sans le fichier : ancienne mise
    // en scène (basilique reculée, esplanade devant le chevet).
    const colline = data.relief && K === 2 ? collineFourviere(await fetch('/fourviere.json').then((q) => (q.ok ? q.json() : null)).catch(() => null)) : null;
    EXTRA_RECTS = colline ? [MUSEUM_RECT] : [ESPL, PARC, MUSEUM_RECT, GARE];
    // immeubles rendus à la colline (Rosaire, Saint-Barthélemy…) : leurs teintes
    // sont tirées à part, la séquence des autres ne bouge pas
    ctx.immeublesRendus = colline ? [ESPL, PARC, GARE] : null;
    // Jardin en terrasses de la montée de la Grande-Côte (world/pentes.js)
    if (data.relief) {
      ctx.grandeCote = planGrandeCote(data.scale ?? 0.5);
      EXTRA_RECTS.push(ctx.grandeCote.reserve);
    }
    ctx.parkRects = colline ? [] : [PARC];
    // bord du belvédère (esplanade) : les arbres de la pente juste en
    // dessous ne doivent pas boucher le panorama (buildGreenery)
    ctx.belvedere = { x: ESPL.maxX, z0: ESPL.minZ - 30 * K, z1: ESPL.maxZ + 30 * K };
    // Tracé de la ficelle à travers le parc (gare Saint-Jean → esplanade,
    // au sud-est de la basilique) : réservé AVANT la plantation des arbres
    ctx.ficelle = { A: { x: -222 * K, z: -150 * K }, B: { x: basX + 34 * K, z: basZ + 22 * K } };
    const mask = buildWaterMask(data.waterPolys, bound);
    // îles des lacs (Tête d'Or) : terre rendue au masque avant le terrain
    if (mask && full) ctx.ilesLac = carveLakeIslands(mask, data, ileSouvenirXZ(data.scale ?? 0.5));
    // Les polygones Overpass peuvent finir quelques dizaines de mètres avant
    // le bord sud. On renforce les deux lits réels et prolonge le Rhône après
    // la jonction, jusqu'au-delà de la limite visible de la carte.
    const rhoneContinuation = mask
      ? reinforceRiverWater(mask, data.water, east, zConf, bound)
      : null;
    ctx.waterExtensions = rhoneContinuation ? [{
      ...rhoneContinuation,
      name: 'rhone-aval', w: rhoneContinuation.half * 2,
      minX: Math.min(rhoneContinuation.cx(rhoneContinuation.zStart), rhoneContinuation.cx(rhoneContinuation.zEnd)) - rhoneContinuation.half,
      maxX: Math.max(rhoneContinuation.cx(rhoneContinuation.zStart), rhoneContinuation.cx(rhoneContinuation.zEnd)) + rhoneContinuation.half,
      zMin: rhoneContinuation.zStart, zMax: rhoneContinuation.zEnd,
    }] : [];
    ctx.waterMask = mask;
    // ponts relevés sur le masque d'ORIGINE, puis quais rendus à la terre sous
    // les rues qui les longent (quaisRues.js)
    ctx.bridgeSpans = collectBridgeSpans(ctx, data);
    if (mask && full) {
      const { n, res } = mask, origine = mask.grid.slice();
      const sec = rendreLitSec(mask, data.waterPolys, data.water.filter((b) => b.cx).map((b) => ({
        cx: (z) => riverCx(b, z), half: riverHalf(b), zMin: b.zMin, zMax: b.zMax,
      })), { garde: (x, z) => mask.extensions.some((e) => e.contains(x, z)) });
      const q = rendreQuais(mask, data.roads ?? [], ctx.bridgeSpans);
      // l'ancien masque, pour les tris qui précèdent un rand() partagé
      mask.eauOrigine = (x, z) => {
        const c = Math.floor((x + bound) / res), r = Math.floor((z + bound) / res);
        return (c >= 0 && r >= 0 && c < n && r < n && origine[r * n + c] === 1) || mask.extensions.some((e) => e.contains(x, z));
      };
      ctx.quaisRendus = { mailles: q.mailles, metres: q.metres, flaques: q.flaques, sec };
    }
    // Vrai relief si le JSON l'a (tools/relief.mjs), sinon ellipsoïdes
    const relief = data.relief ? makeReliefFn(data.relief) : null;
    const hillsVille = relief ?? (Array.isArray(data.hills) && data.hills.length
      ? makeHillsFn(data.hills) : () => 0);
    const hillsAll = colline ? (x, z) => {
      const w = colline.w(x, z), h = hillsVille(x, z);
      return w > 0 ? h + (colline.h(x, z) - h) * w : h;
    } : hillsVille;
    // Au-delà des limites jouables, le relief redescend doucement vers la
    // campagne (plus de mur au bord du maillage)
    const hillsBase = relief ? (x, z) => {
      const out = Math.max(Math.abs(x), Math.abs(z)) - bound;
      const h = hillsAll(x, z);
      if (out <= 0) return h;
      const t = Math.min(1, out / (110 * K));
      return h * (1 - t * t * (3 - 2 * t));
    } : hillsAll;
    ctx.hasRelief = !!relief;
    // Esplanade en plateau : la pente de la colline est écrêtée à la hauteur
    // de la basilique (sinon elle ressort à travers le sol de la nef)
    const basY0 = hillsBase(basX, basZ);
    if (colline) {
      const F = ctx.fourviere = planFourviere(hillsBase);
      if (!/[?&]anciennechoulans/.test(location.search)) ctx.choulansPlan = planChoulans(data.roads ?? []); // chaussée et murs de La Choulans (choulansRoute.js)
      F.rues = terrasserRues(data.roads ?? [], hillsBase, colline.rect);
      F.rect = colline.rect;
      F.ficelles = planFicelles();
      F.pied = hillsBase(...F.monde(42, 0)); // sol au pied du chevet (porte de la crypte)
      // piste de VTT de la Sarra, terrassée dans le versant nord (pisteVtt.js)
      F.piste = planPiste((x, z) => hillsBase(x, z) + F.rues.ecart(x, z));
      ctx.pisteVtt = F.piste;
      ctx.surFicelle = (x, z) => F.ficelles.sur(x, z) || F.bati(x, z) || F.piste.sur(x, z, 4.2); // ni arbre ni buisson
      ctx.belvedere = { x: -692, z0: -572, z1: -526 };
      ctx.ficelle = null;
      console.info(`⛰️ Colline de Fourvière : ${F.rues.rues} rues terrassées`);
      // volumes OSM rebâtis à part : basilique, chapelle, tour métallique, gares
      const M = [[-741, -499, 38], [-733, -472, 12], [-750, -678, 12], [-818.6, -510, 5], [-474, -244, 10], [-451, -244, 9]];
      for (const b of data.buildings ?? []) {
        let cx = 0, cz = 0, n = b.p.length >> 1;
        for (let i = 0; i < n; i++) { cx += b.p[i * 2] / n; cz += b.p[i * 2 + 1] / n; }
        if (M.some(([x, z, d], i) => (i ? Math.hypot(cx - x, cz - z) < d : Math.abs(F.local(cx, cz)[0]) < 41 && Math.abs(F.local(cx, cz)[1]) < 20))) b.monument = true;
      }
    }
    const ground = (x, z) => {
      let h = hillsBase(x, z);
      const F = ctx.fourviere;
      if (F) {
        if (x < F.rect.x0 || x > F.rect.x1 || z < F.rect.z0 || z > F.rect.z1) return h;
        return F.piste.sol(x, z, F.ficelles.sol(x, z, F.sol(x, z, h + F.rues.ecart(x, z))));
      }
      if (x > ESPL.minX && x < ESPL.maxX && z > ESPL.minZ && z < ESPL.maxZ) {
        h = Math.min(h, basY0);
      }
      return h;
    };
    if (mask) {
      // ÉCRÊTAGE DES COLLINES PRÈS DE L'EAU : les ellipsoïdes (Fourvière,
      // Sainte-Foy…) chevauchent les polygones du fleuve — sans ça, un mur
      // vert plonge dans la Saône. À ≤16 m de l'eau le sol reste au niveau
      // du quai, jusqu'à 48 m la colline est plafonnée, au-delà elle est
      // libre. (Sondes sur le masque, seulement quand il y a du relief.)
      // Plafond = fonction CONTINUE de la distance à l'eau : quai plat sur
      // 12 m, puis pente de 45° au plus (les anciens paliers 16 m / 48 m
      // faisaient des marches verticales sur le flanc de Fourvière)
      const waterDist = waterDistanceFn(mask);
      ctx.waterDistance = waterDist;
      const shoreMax = (x, z) => Math.max(0.5, waterDist(x, z) - 12 * K);
      // BERGES DES LACS (16/12/2026) : l'eau dormante reste au niveau des
      // fleuves (reflets, barques), mais la pelouse descend vers elle en
      // pente douce sur BANK_W m jusqu'à une bordure de pierre de 30 cm —
      // avant, le lac de la Tête d'Or était un bassin à quais de 2 m
      stillWaterInfo(mask);
      const bankTop = WATER_Y + 0.32;
      ctx.terrainHeight = (x, z) => {
        if (mask.isWater(x, z)) return BED_Y;
        let h = ground(x, z);
        if (h > 0.5) h = Math.min(h, shoreMax(x, z));
        const ds = mask.stillDist(x, z);
        if (ds < BANK_W) {
          const t = ds / BANK_W, k = t * t * (3 - 2 * t);
          h = Math.min(h, bankTop + (Math.max(h, bankTop) - bankTop) * k);
        }
        return h;
      };
      buildWaterSurfaces(ctx, data.waterPolys);
      if (rhoneContinuation) buildRiverContinuation(ctx, rhoneContinuation);
      buildQuayEdges(ctx, mask); // murets de pierre : fin des débordements
      // Parapet invisible des quais (controls.setWaterGuard) : lit du fleuve
      // = sol au niveau BED_Y. Ponts, bas-ports, poches… relèvent déjà le
      // sol via ctx.terrainHeight : ils restent praticables.
      ctx.waterGuard = (x, z) => mask.isWater(x, z) && ctx.terrainHeight(x, z) < BED_Y + 0.4;
    } else {
      ctx.terrainHeight = ground;
      composeRiverTerrain(ctx, data.water, [], null);
    }
    if (ctx.choulansPlan) ctx.terrainHeight = aplanirChoulans(ctx.choulansPlan, ctx.terrainHeight);
    const TF = relief && data.tunnelsRoute && !/[?&]notunnel/.test(location.search) ? planTunnel(data.tunnelsRoute, data.roads) : null;
    // GRANDS AXES PENCHÉS EN TRAVERS (grandsAxes.js) : hors de Fourvière, déjà terrassée, et de La Choulans
    if (full && ctx.fourviere && !/[?&]axespenches/.test(location.search)) try {
      const tA = performance.now(), F = ctx.fourviere.rect, base = ctx.terrainHeight, dedans = (x, z) => x > F.x0 - 20 && x < F.x1 + 20 && z > F.z0 - 20 && z < F.z1 + 20;
      const A = planAxes(data.roads ?? [], base, { classe: /[?&]ruespenchees/.test(location.search) ? 7 : 5.5, escaliers: data.steps ?? [], passe: (x, z) => !!mask?.isWater(x, z), exclu: (r) => { let n = 0; for (let i = 0; i < r.p.length; i += 2) { if (ctx.choulansPlan?.dedans(r.p[i], r.p[i + 1], 6) || TF?.pres(r.p[i], r.p[i + 1])) return true; if (dedans(r.p[i], r.p[i + 1])) n++; } return n > (r.w >= 7 ? 0 : r.p.length * 0.4); } }); // (une petite rue qui ne fait que mordre sur Fourvière en est)
      if (A) { A.ms = Math.round(performance.now() - tA); ctx.grandsAxes = A; ctx.terrainHeight = (x, z) => A.hauteur(x, z, base); }
    } catch (e) { console.warn('grands axes :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
    // tunnel de Fourvière : bouches creusées dans la colline (tunnelFourviere.js)
    if (TF) { ctx.tunnelFv = poserSol(TF, ctx.terrainHeight); ctx.terrainHeight = creuser(TF, ctx.terrainHeight, ctx.choulansPlan && ((x, z) => ctx.choulansPlan.dedans(x, z, 2.5))); }
    // ROUTES DES BOIS (21/12/2026) : une montée des collines sans aucune façade en vis-à-vis des deux
    // côtés (roadfit.js, `road.fd` infinis) gardait deux trottoirs de ville de 2 m — vues d'en haut, les
    // montées de Fourvière sortaient en larges rubans clairs dans le bois. Simple accotement de 50 cm.
    {
      let n = 0;
      for (const road of data.roads ?? []) {
        if (!road.sw || !road.fd || road.w < 5.5 || road.m) continue;
        for (let i = 0; i < road.sw.length; i++) {
          const f = road.fd[i];
          if (!f || Number.isFinite(f[0]) || Number.isFinite(f[1])) continue;
          const mx = (road.p[i * 2] + road.p[i * 2 + 2]) / 2, mz = (road.p[i * 2 + 1] + road.p[i * 2 + 3]) / 2;
          if (ground(mx, mz) < 6 * KH) continue;
          road.sw[i] = [Math.min(road.sw[i][0], 0.5), Math.min(road.sw[i][1], 0.5)];
          n++;
        }
      }
      ctx.routesDesBois = n;
    }
    // Grand théâtre gallo-romain : le relief est réécrit dans son emprise
    // (gradins praticables) AVANT le maillage du sol et les bâtiments
    const theatre = planTheatre(ground, data.scale ?? 0.5);
    const natural = ctx.terrainHeight;
    ctx.terrainHeight = (x, z) => theatre.ground(x, z) ?? natural(x, z);
    ctx.terrainMeshHeight = (x, z) => theatre.meshGround(x, z, ctx.terrainHeight(x, z));
    ctx.theatre = theatre;
    EXTRA_RECTS.push(theatre.rect);
    ctx.foy = full ? planFoy() : null; // la maison de la Grande Rue, à Sainte-Foy (maisonSteFoy.js)
    ctx.saintPaul = full ? marquerSaintPaul(data) : null; // gare et maison de 1516 (saintPaul.js) : le sol passe sous le hall
    ctx.solNaturelSP = ctx.terrainHeight;
    await pause('Le relief des collines…', 75);
    buildTerrainMesh(ctx, bound, data);
    // rand DÉDIÉ : ne pas consommer le générateur partagé ici, sinon tout
    // le placement aval (arbres, teintes…) se décale d'une version à l'autre
    buildCountryside(ctx, bound, makeRand(4217));
    // barres et zones d'activité EN VOLUME autour de la carte (banlieue3d.js)
    buildBanlieue3D(ctx, data, bound);
    buildAlps(ctx, bound, makeRand(74));
    // Horizon RÉEL (relief des Monts d'Or au Mont Blanc, tools/horizon.mjs) :
    // remplace les Alpes inventées dès qu'il est chargé ; repli = buildAlps
    loadHorizon().then((hz) => {
      if (!hz) return;
      const alps = ctx.scene.getObjectByName('alpes');
      if (alps) alps.visible = false;
      ctx.horizon = buildHorizon(ctx, hz, { season: currentSeason() });
    });
    // Les VRAIS ponts, à leur place (data.bridges ou rues qui franchissent
    // l'eau) : APRÈS le maillage du sol, le tablier devient le terrain
    await pause('Les ponts du Rhône et de la Saône…', 77);
    buildRealBridges(ctx, ctx.bridgeSpans);
    // Ponts ROUTIERS au-dessus des voies ferrées (passagesSup.js) : rampes et
    // tablier deviennent le sol de la rue, la voie reste au sol dessous
    if (full) {
      try {
        ctx.passagesSupStats = buildPassagesSup(ctx, planPassagesSup(ctx, data), data);
        // piles de viaduc cartographiées en « bâtiments » sous un tablier
        // (A7 à la Mulatière : pyramides de toit sous l'autoroute) : sautées
        // APRÈS leurs rand(), comme les monuments
        if (ctx.passageSupAt) for (const b of data.buildings ?? []) {
          let cx = 0, cz = 0, a = 0;
          const p = b.p, n = p.length >> 1;
          for (let i = 0; i < n; i++) { cx += p[i * 2]; cz += p[i * 2 + 1]; const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; }
          if (Math.abs(a) / 2 < 400 && ctx.passageSupAt(cx / n, cz / n)) b.monument = true;
        }
        console.info('🌉 Passages supérieurs', JSON.stringify(ctx.passagesSupStats));
      } catch (e) { console.warn('passages supérieurs :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
    }
    // Distance à la rive (quais + piles des ponts) pour l'écume de l'eau
    if (ctx.waterMask) bakeShoreMap(ctx);
  } else {
    // --- ANCIEN JSON : colline synthétique collée à l'ouest de la Saône --
    EXTRA_RECTS = [CONF_RECT];
    legacyHill = {
      cx: (west ? west.minX : -bound) - 112,
      cz: -20, cy: -4, rx: 90, ry: 38.5, rz: 110,
    };
    HILL_RECT = {
      minX: legacyHill.cx - legacyHill.rx - 4, maxX: legacyHill.cx + legacyHill.rx + 6,
      minZ: legacyHill.cz - legacyHill.rz, maxZ: legacyHill.cz + legacyHill.rz,
    };
    WEST = Math.min(-(bound + 2), legacyHill.cx - legacyHill.rx - 12);
    buildGround(ctx, Math.max(bound, -WEST), data.water);
  }

  await pause('Les fleuves…', 79);
  buildWater(ctx, data.water, bound, zConf);
  // Cathédrale Saint-Jean, Hôtel de Ville, Opéra… : leur empreinte OSM est
  // marquée b.monument (sautée ci-dessous) et le vrai profil bâti à la place
  if (full) buildMonuments(ctx, data);
  // monuments des places cartographiés en bâtiments (Carnot) : squares.js
  if (full) markPlaceMonuments(ctx, data, data.scale ?? 0.5);
  if (full) buildCharite(ctx, data); // clocher de la Charité (charite.js)
  if (full && !(data.poi?.crayon?.[2] > 50 * MAP.kh)) ctx.crayonFound = findCrayon(data);
  const confluence = full ? marquerConfluence(data) : null;
  const serres = full ? marquerSerres(data) : null;
  // marquises de gare cartographiées comme des immeubles (rail.js)
  if (full) ctx.railCanopies = markRailCanopies(data);
  if (full) console.info('🚇 Passages', JSON.stringify(ctx.passages = markPassages(data))); // halles de gare, rues couvertes, porches (passages.js)
  if (full) markBouchon(data); // le Bouchon des Gones, au bas du Chemin Neuf (restoBouchon.js)
  if (full) markCanut(data); // l'atelier de canut de la rue Dumenge (canutAtelier.js)
  if (full && ctx.commercesJson) { // vrais commerces (commerces.js) et boutiques où l'on entre (boutiques.js)
    await pause('Les commerces…', 80);
    ctx.commerces = placerCommerces(ctx.commercesJson, data.buildings, data.roads);
    ctx.boutiques = choisirBoutiques(ctx.commerces, (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0));
    console.info('🛍️ Commerces', JSON.stringify(ctx.commerces.stats), ctx.boutiques.map((b) => `${b.id} ${Math.round(b.x)} ${Math.round(b.z)}`).join(' · '));
  }
  await pause('Les immeubles…', 80);
  ctx.aretesToits = full && ctx.detail !== 'bas' ? [] : null;
  await buildOsmBuildings(ctx, data, rand, full);
  buildVerrieres(ctx); // sous-face vitrée des halles de gare (halles.js)
  // dalle du centre d'échanges de Perrache sur l'autoroute (dalle.js) — après
  // les immeubles : sa passerelle va jusqu'aux halles de la gare
  if (full) {
    try {
      ctx.dalles = buildDalles(ctx, data);
      if (ctx.dalles.length) console.info('🅿️ Dalles', JSON.stringify(ctx.dalles));
    } catch (e) { console.warn('dalles :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  }
  await pause('Balcons, corniches et jardinières…', 83);
  if (full && !/[?&]nobalcons/.test(location.search)) buildBalcons(ctx); // balcons filants en volume (balcons.js)
  else ctx.balcons = ctx.corniches = null;
  buildFaitages(ctx, ctx.aretesToits); ctx.aretesToits = null; // tuiles faîtières (faitages.js)
  if (full && !/[?&]nofenetres/.test(location.search)) buildFenetres(ctx); // jardinières, descentes d'eau (fenetres.js)
  // hautes fenêtres d'ateliers de canuts, éclairées tard, et leur bistanclaque (canutsVille.js)
  if (full) { try { ctx.ateliersCanuts = buildAteliersEclaires(ctx, { onRoad: makeRoadTest(data.roads ?? [], 0) }); } catch (e) { console.warn('ateliers :', e); } }
  if (/[?&]debug/.test(location.search)) Object.assign(ctx, { auditMurs: ctx.murDecor, auditPieds: ctx.murPieds }); // tools/eval-pieds.js
  ctx.murDecor = ctx.murPieds = null;
  // immeubles 1900 d'angle : corniches, dôme et balcons des rotondes (rotondes.js)
  if (full) { try { console.info('🏛️ Rotondes', JSON.stringify(buildRotondes(ctx))); } catch (e) { console.warn('rotondes :', e); } }
  await pause('Les rues et les trottoirs…', 85);
  buildOsmRoads(ctx, data, full);
  // Escaliers des pentes, jardin de la Grande-Côte, murs de soutènement
  // (vrai relief seulement) : après rues et bâtiments, avant les arbres
  // (escaliers OSM de la gare des Minimes : ils barraient la tranchée)
  if (ctx.fourviere) data.steps = (data.steps ?? []).filter((s) => { for (let i = 0; i < s.p.length; i += 2) if (ctx.surFicelle(s.p[i], s.p[i + 1])) return false; return true; });
  if (full) buildPentes(ctx, data);
  if (ctx.tunnelFv) { const avant = ctx.surFicelle; ctx.surFicelle = (x, z) => !!avant?.(x, z) || ctx.tunnelFv.bouche(x, z) > 0; } // (ni arbre ni clôture devant les bouches)
  if (ctx.choulansReserve) { const avant = ctx.surFicelle; ctx.surFicelle = (x, z) => avant?.(x, z) || ctx.choulansReserve(x, z); } // (ni arbre ni clôture sur la course)
  // Emprise réelle des grandes places (squares.js) AVANT les arbres : les
  // platanes des squares (Carnot, Sathonay) passent par ctx.extraTreeSpots.
  // Et AVANT les jardins des collines : une place publique n'est pas un
  // jardin clos (place de la Croix-Rousse, esplanade du Gros Caillou).
  await pause('Les places…', 86);
  if (full) planPlacesLyon(ctx, data, data.scale ?? 0.5);
  // Jardins clos des collines (Saint-Just, Fourvière, Croix-Rousse…)
  if (full) {
    const reserved = reservedRects();
    ctx.reservedAt = (x, z) => reserved.some((r) => (r.contains ? r.contains(x, z) : x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ));
    await pause('Les jardins des collines…', 87);
    await buildJardins(ctx, data);
  }
  // Espaces verts OSM (parcs, bois, terrains, allées) : leurs arbres passent
  // aussi par ctx.extraTreeSpots, donc AVANT buildGreenery
  await pause('Le tram et le train…', 88);
  // emprise des voies de tram ET de chemin de fer (pas d'arbre, pas de
  // voiture garée dessus) : posée avant les espaces verts
  {
    const tramT = makeTramTest(data.trams), railT = makeTramTest(data.rails, 2.8);
    ctx.onTram = tramT && railT ? (x, z) => tramT(x, z) || railT(x, z) : tramT ?? railT;
  }
  await pause('Les parcs…', 89);
  if (full) buildGreens(ctx, data, { onRoad: makeRoadTest(data.roads ?? [], 1) });
  // PLATANES DES QUAIS (14/12/2026, « la ville au ras du sol ») : les
  // alignements des rives de buildGreenery suivent une largeur de fleuve
  // théorique et tombaient dans l'eau ou sur la chaussée — quai Saint-Antoine
  // nu. Plantés ici sur la VRAIE berge (ctx.quayContours, comme les
  // lampadaires), sur la promenade à 2,4 m du parapet, tous les 10 m, par
  // ctx.extraTreeSpots (aucun rand() décalé).
  // Passerelles piétonnes des fleuves, AVANT les arbres et les lampadaires : leurs
  // rampes descendent sur la place du quai, rien ne doit y pousser (24/12/2026)
  if (full) buildPasserelles(ctx, data, { onRoad: makeRoadTest((data.roads ?? []).filter((r) => r.w >= 5.5), 0.4) });
  if (full && ctx.quayContours?.length) {
    const onRoad = makeRoadTest(data.roads ?? [], 1.2);
    const quai = [];
    for (const { pts, perps, sgn } of ctx.quayContours) {
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc < 10) continue;
        acc = 0;
        const x = pts[i][0] + perps[i][0] * sgn * 2.4, z = pts[i][1] + perps[i][1] * sgn * 2.4;
        if (Math.abs(x) > bound - 8 || Math.abs(z) > bound - 8) continue;
        if (ctx.waterMask?.isWater(x, z) || onRoad(x, z) || ctx.onTram?.(x, z) || ctx.theatre?.covers(x, z)) continue;
        if (ctx.basPortAt?.(x, z) || ctx.surPasserelle?.(x, z) || ctx.surTablier?.(x, z, 1)) continue;
        const ty = ctx.terrainHeight?.(x, z) ?? 0;
        if (ty < -0.5) continue;
        let hit = false;
        for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 2) : []) {
          if (x > b.minX - 1.5 && x < b.maxX + 1.5 && z > b.minZ - 1.5 && z < b.maxZ + 1.5) { hit = true; break; }
        }
        if (hit) continue;
        const hsh = ((Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)) >>> 0) / 4294967296;
        quai.push([x, z, 0.95 + hsh * 0.3, Math.max(0, ty)]);
      }
    }
    ctx.extraTreeSpots = [...(ctx.extraTreeSpots ?? []), ...quai];
    ctx.quaiTrees = quai.length;
    ctx.quaiTreeSpots = quai; // grilles d'arbres (mobilier.js)
  }
  if (full) batirParc(ctx, data, serres, WATER_Y);
  await pause('Les platanes…', 90);
  buildGreenery(ctx, data, rand, full);
  if (full) buildTreeGrates(ctx, data); // grilles de fonte au pied des arbres des trottoirs et des quais
  if (full) {
    batirConfluence(ctx, data, confluence, WATER_Y);
    if (!confluence.has('musee')) buildConfluenceMuseum(ctx, { x: museumX, z: museumZ, scale: 1.08 * K });
  }

  // Lieux de gameplay (zones déjà déblayées des bâtiments OSM)
  const BELLE = BELLE_RECT ?? BELLECOUR;
  await pause('La place Bellecour…', 92);
  if (ctx.belleRot) {
    const bc = belleCtx(ctx);
    const roi = buildLouisXIV(bc, -2 * MAP.k, 6 * MAP.k), [rx, rz] = ctx.belleRot.apply(roi.x, roi.z);
    ctx.statueRoi = { x: rx, z: rz, yaw: ctx.belleRot.yaw }; // (la garde royale s'y poste)
    buildPlaceBellecour(bc, ctx, BELLE, { greens: data.greens ?? [], gravier: makeGravelTexture() });
  } else buildBellecour(belleCtx(ctx), BELLE);
  // Jetpack sur la place, côté sud-ouest près du jardin (à l'écart du
  // cercle de spawn et du pavillon arcade) — position tournée avec la place
  const [jpX, jpZ] = ctx.belleRot
    ? ctx.belleRot.apply(...BELLE_PLAN.jetpack)
    : [full ? BELLE.minX + 10 : BELLE.maxX - 8, BELLE.maxZ - 10];
  buildJetpackPad(ctx, jpX, jpZ);
  buildMurPeint(ctx);
  if (full) console.info('🖼️ Murs peints', JSON.stringify(buildMursPeints(ctx, makeRoadTest(data.roads ?? [], 0, true))));
  if (ctx.belleRot) {
    const [x, z] = ctx.belleRot.apply(BELLE_PLAN.roue.u, BELLE_PLAN.roue.v);
    buildGrandeRoueReelle(ctx, { x, z, yaw: ctx.belleRot.yaw });
  } else {
    buildGrandeRoue(ctx);
    buildFountain(ctx);
  }
  buildStreetFurniture(ctx);
  buildPeniches(ctx, data.water);
  // Péniches amarrées du quai Augagneur (rive gauche du Rhône)
  if (full) ctx.bergesCount = buildBerges(ctx, data);
  // Bouquinistes du quai de la Pêcherie (rive Presqu'île de la Saône)
  if (full) ctx.bouquinCount = buildBouquinistes(ctx, data);
  // Marchés du quai Saint-Antoine et du boulevard de la Croix-Rousse
  if (full) ctx.marcheCount = buildMarches(ctx, data);
  // Traboules visitables (longue traboule / Tour Rose, cour des Voraces)
  if (full) ctx.trabouleCount = buildTraboulesReelles(ctx, data);
  // Le silure remonte le plus large des fleuves (le Rhône)
  const widest = [...data.water].sort((a, b) => (b.maxX - b.minX) - (a.maxX - a.minX))[0];
  if (widest) buildSilure(ctx, widest);

  if (full) {
    // Trafic sur les vrais quais courbes ; basilique de Fourvière (reculée
    // sur la colline) + parc du Rosaire qui descend vers Saint-Jean.
    await pause('La circulation…', 93);
    buildTraffic(ctx, data.water, bound - 8, data.roads);
    // Passants sur les trottoirs, recyclés autour du joueur
    const t0 = performance.now();
    ctx.streetRoads = data.roads; // (trottoirs de sortie des zombies de l'invasion)
    createPassersby(ctx, data);
    // Cyclistes à Vélo'v sur les vraies rues, autour du joueur
    createCyclistes(ctx, data);
    console.info(`🚶 Passants : trottoirs préparés en ${Math.round(performance.now() - t0)} ms`);
    // Terrasses de café devant les devantures « café » et « bouchon »
    ctx.terraces = createTerraces(ctx, ctx.terraceSpots ?? [], data.roads);
    // Quelques cafés où l'on peut entrer (salle de bouchon partagée)
    ctx.cafeCount = buildCafes(ctx, ctx.terraceSpots ?? []);
    // Plaques de rue émaillées aux carrefours des grandes rues reconnues
    buildStreetSigns(ctx, data.roads, data.scale ?? 0.5);
    // Voitures garées en créneau le long des rues à trottoir
    // (ctx.onTram : voies du tram et du train, posé avant les espaces verts)
    createParkedCars(ctx, data.roads);
    // Bars à terrasse sur les quais du fleuve le plus large (le Rhône) :
    // musique, parasols et PNJ installés — chacun son ambiance
    if (widest?.cx) {
      const bars = [
        { z: 92 * K, nom: 'CHEZ GNAFRON', track: 8 },
        { z: -168 * K, nom: 'LE QUAI DES GONES', track: 11 },
        { z: 268 * K, nom: 'LA PÉNICHE ARCADE', track: 9 },
      ];
      const place = placeAuQuai(ctx, data, widest);
      for (const b of bars) {
        const p = place(b.z);
        if (p) buildTerrasse(ctx, p.x, p.z, p.ry, b.nom, b.track, undefined, p.y);
        else console.info(`🍷 ${b.nom} : pas de place libre au quai`);
      }
    }
    const basP = data.poi?.basilica ?? [-369 * K, -244.5 * K];
    const bX = basP[0] - 18 * K, bZ = basP[1];
    const basY = Math.max(0, ctx.terrainHeight(bX, bZ));
    // Basilique à l'échelle réelle (world/basilique.js, 11/12/2026) : Kit
    // fusionné par matériau, perspective aérienne des repères
    await pause('Fourvière…', 94);
    const FV = ctx.fourviere;
    if (FV) {
      buildBasilique(ctx, FV.x, FV.z, FV.y, FV.ax, FV.az, FV.pied - FV.y);
      buildEsplanade(ctx, FV.esplanade);
      buildFicelles(ctx, FV.ficelles);
    } else buildBasilique(ctx, bX, bZ, basY);
    // Grandes places dallées (Terreaux, Jacobins…), fontaines, tour métallique
    buildPlacesLyon(ctx, data.scale ?? 0.5);
    // Fêtes de la ville selon la vraie date (marché de Noël place Carnot…)
    buildCalendarEvents(ctx, data.scale ?? 0.5);
    // Le théâtre et son concert permanent (un morceau de l'album par jour)
    buildTheatre(ctx, ctx.theatre);
    buildConcert(ctx, ctx.theatre);
    // Le Crayon : repéré par nom dans les données OSM, sinon position
    // approximative (calculée avec la même projection que fetch-osm.mjs)
    let [crX, crZ, crH] = data.poi?.crayon ?? [845 * K, -181 * K, 99 * KH];
    let crayonShape = null;
    // repéré AVANT les bâtiments (findCrayon) : ses volumes OSM y sont sautés
    const CR = ctx.crayonFound;
    if (CR && !(crH > 50 * KH)) {
      crayonShape = CR;
      [crX, crZ, crH] = [CR.x, CR.z, CR.top];
    }
    buildCrayonLandmark(ctx, crX, crZ, crH, Math.max(0, ctx.terrainHeight(crX, crZ)), crayonShape);
  } else {
    buildFourviere(ctx, legacyHill);
    // Pointe de terre = sol, le reste (fleuves + confluence) = eau
    composeRiverTerrain(ctx, data.water, [], CONF);
    buildTraboules(ctx, osmTraboules(ctx, legacyHill));
    buildConfluence(ctx, CONF);
    buildTraffic(ctx, data.water, zConf - 12);
    // Crayon décoratif hors carte (dans la ville complète, le vrai y est)
    buildFarLandmarks(ctx, bound);
  }
  // Mobilier de carrefour : feux, potelets, panneaux, grands mâts (POI connus)
  if (full) {
    const t0 = performance.now();
    await pause('Les carrefours et le tram…', 95);
    const c = buildCarrefours(ctx, data, makeRoadTest((data.roads ?? []).filter((r) => r.w >= 5.5), 0.1));
    ctx.carrefours = c;
    console.info(`🚦 Carrefours : ${c.feux} feux, ${c.potelets} potelets, ${c.panneaux} lames, ${c.mats} mâts en ${Math.round(performance.now() - t0)} ms`);
  }
  // Collines au-delà de la portée de vue (Fourvière, Croix-Rousse) : la
  // silhouette de Lyon reste visible au palier Moyen
  if (full && data.relief) ctx.skyline = buildSkyline(ctx, data);
  // Tram (vraies voies OSM), quais, abribus TCL, colonnes Morris
  if (full) {
    await pause('Le tram et le train…', 95);
    const t0 = performance.now();
    const onRoadT = makeRoadTest(data.roads ?? []);
    ctx.tram = buildTram(ctx, data, { onRoad: onRoadT });
    // Chemin de fer : voies, caténaire, quais, TER (world/rail.js)
    await pause('Le train…', 95);
    ctx.rail = buildRail(ctx, data, { onRoad: onRoadT, onWalk: makeRoadTest(data.roads ?? [], 2.4) });
    ctx.rail.luminairesHalles = buildHallesNuit(ctx, data); // gare éclairée la nuit (halles.js)
    try { ctx.terVoyage = buildTerRide(ctx); } catch (e) { console.warn('TER :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
    console.info('🚆 Train', JSON.stringify(ctx.rail));
    ctx.mobilier = buildAbribusMorris(ctx, data);
    console.info('🚋 Tram', JSON.stringify(ctx.tram), '— mobilier', JSON.stringify(ctx.mobilier), `en ${Math.round(performance.now() - t0)} ms`);
  }
  await pause('Les lampadaires…', 96);
  const lampes = lampSpotsOsm(ctx, data, full, zConf);
  // (sur un tablier : seulement les lampadaires du pont lui-même ; la liste garde ses rangs, mobilier.js s'en sert)
  buildLamps(ctx, ctx.surTablier ? lampes.filter((s) => !s.f || !ctx.surTablier(s[0], s[1])) : lampes, { furniture: !full });
  if (full) {
    await pause('Bancs et devantures…', 96);
    const onRoad = makeRoadTest(data.roads ?? [], 0.4);
    buildMobilier(ctx, lampes, { onRoad });
    if (ctx.shopFronts) ctx.shopFronts = ctx.shopFronts.filter(notOnPartyWall(ctx)); // pas devant un mur mitoyen
    buildVitrinesNuit(ctx, [...(ctx.shopFronts ?? []), ...frontsBouchon(ctx), ...frontsCanut(ctx)]); // la nuit, la lumière des vitrines sur le trottoir
    if (!/[?&]nodevant/.test(location.search)) buildDevantures(ctx, { onRoad }); // ce que les commerces sortent sur le trottoir
    buildSignalisation(ctx, data, { onRoad }); // sens interdits, poteaux d'incendie, boîtes aux lettres
    if (!/[?&]noautoroute/.test(location.search)) try { console.info('🛣️ Panneaux de l’autoroute :', buildEntreeAutoroute(ctx, makeRoadTest(data.roads ?? [], 0.7))); } catch (e) { console.warn('entrée autoroute :', e); }
  }
  await pause('Les lanternes des ruelles…', 96);
  if (full) buildLanternes(ctx, data); // ruelles éclairées par des lanternes à console (lanternes.js)
  if (full && ctx.waterMask) installerReflets(ctx, lampes, WATER_Y, riverWaterMaterial().userData.reflets);
  // Nappe de lumière lointaine des rues, la nuit (world/nappe.js)
  if (full) buildCityGlow(ctx, data.roads);

  // Vraie ville : le bord est tenu par farCity.js (40 m avant), qui sait laisser passer l'autoroute, Bron et les Monts d'Or. Un second mur plein,
  // ici, arrêtait net la voiture 40 m plus loin (31/12/2026, Polo : « on continue, mais on peut pas ») et les avions en rase-mottes.
  if (!full) for (const [x, z, w, d] of [
    [(WEST + EAST) / 2, -bound - 2, EAST - WEST + 8, 4],
    [(WEST + EAST) / 2, bound + 2, EAST - WEST + 8, 4],
    [WEST, 0, 4, bound * 2 + 20],
    [EAST, 0, 4, bound * 2 + 20],
  ]) {
    addInvisibleWall(ctx, { x, z, w, d, h: 80 });
  }
  // MÉMOIRE (17/12/2026) : test des murs mitoyens (balcons.js) mis en cache
  // le temps de la construction, avec sa mémo de clés texte — inutile ensuite
  delete ctx.__partyTest;
  // le tunnel de Fourvière, en dernier : son sol ne vaut que pour qui roule dedans (tunnelFourviere.js)
  if (ctx.tunnelFv) { try { console.info('🚘 Tunnel de Fourvière', JSON.stringify(ctx.tunnelFv.stats = ((ctx.tunnelFv.bord = bordHaut(ctx.tunnelFv, ctx.terrainHeight)), batirTunnel)(ctx, ctx.tunnelFv, ctx.tunnelFv.socles))); } catch (e) { console.warn('tunnel :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); } }
}

// Champ d'urbanisation CONTINU. L'ancienne grille booléenne de 48 m peignait
// de grands carrés gris parfaitement visibles au niveau du sol. On indexe
// désormais bâtiments et grands axes dans une grille spatiale, mais la
// couleur finale dépend de leur distance réelle avec un fondu doux.
function buildUrbanField(data, bound) {
  const CELL = 72;
  const off = bound + 160;
  const buckets = new Map();
  // clé numérique et points à plat (17/12/2026, chargement) : même minimum
  const key = (cx, cz) => cx * 65536 + cz;
  const add = (x, z) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    const cx = Math.floor((x + off) / CELL), cz = Math.floor((z + off) / CELL);
    const k = key(cx, cz);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(x, z);
  };
  for (const b of data.buildings ?? []) {
    if (b.sousSol) continue;
    let sx = 0, sz = 0, n = 0;
    for (let i = 0; i + 1 < b.p.length; i += 2) {
      sx += b.p[i]; sz += b.p[i + 1]; n++;
    }
    if (n) add(sx / n, sz / n);
  }
  // Les avenues relient naturellement les îlots et évitent des poches de
  // campagne entre deux pâtés de maisons espacés.
  for (const road of data.roads ?? []) {
    if (road.w < 5) continue;
    for (let i = 0; i + 1 < road.p.length; i += 12) add(road.p[i], road.p[i + 1]);
  }
  return (x, z) => {
    const cx = Math.floor((x + off) / CELL), cz = Math.floor((z + off) / CELL);
    let d2 = Infinity;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const l = buckets.get(key(cx + dx, cz + dz));
        if (!l) continue;
        for (let i = 0; i < l.length; i += 2) {
          const px = x - l[i], pz = z - l[i + 1];
          const q = px * px + pz * pz;
          if (q < d2) d2 = q;
        }
      }
    }
    const t = THREE.MathUtils.clamp((Math.sqrt(d2) - 32) / 105, 0, 1);
    return 1 - t * t * (3 - 2 * t); // smoothstep inversé, sans bord carré
  };
}

// Terrain continu de la ville complète : un seul maillage déplacé par la
// fonction de hauteur (collines, lits des fleuves), coloré par altitude.
export function buildTerrainMesh(ctx, bound, data) {
  const size = bound * 2 + 240;
  // Maille < 11 m sur le Grand Lyon : assez fine pour qu'aucun triangle de
  // colline ne puisse ponter les 24–60 m d'un fleuve étroit comme la Saône.
  const seg = Math.round(320 * Math.min(1.5, MAP.k)); // ~13 m entre sommets à 1:1
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  // Socle urbain CLAIR (béton/dalle) : les rubans d'asphalte foncé des rues
  // OSM (buildOsmRoads) ressortent enfin — avant, sol et chaussée avaient
  // quasi la même teinte sombre et les rues étaient invisibles.
  const asphalt = new THREE.Color(0x83817a);
  const grass = new THREE.Color(0x4d6b43);
  const forest = new THREE.Color(0x36512e);
  const litter = new THREE.Color(0x4b4434); // feuilles mortes des sous-bois
  const winterGround = currentSeason() === 'hiver' ? 1 : currentSeason() === 'automne' ? 0.5 : 0;
  const bedC = new THREE.Color(0x27352b);
  const meadow = new THREE.Color(0x5d7a4a);
  const parks = ctx.parkRects ?? [];
  const urban = buildUrbanField(data, bound);
  // Berges/quais : bitume conservé près des fleuves même sans bâtiment
  const bands = ctx.waterBands ?? [];
  const quayBlend = (x, z) => {
    let best = 0;
    for (const b of bands) {
      const minX = b.minX ?? Infinity, maxX = b.maxX ?? -Infinity;
      const minZ = b.zMin ?? -bound, maxZ = b.zMax ?? bound;
      const dx = x < minX ? minX - x : x > maxX ? x - maxX : 0;
      const dz = z < minZ ? minZ - z : z > maxZ ? z - maxZ : 0;
      const d = Math.hypot(dx, dz);
      const t = THREE.MathUtils.clamp((d - 10) / 30, 0, 1);
      best = Math.max(best, 1 - t * t * (3 - 2 * t));
    }
    return best * 0.82;
  };
  // emprise des données OSM (bâtiments) : au-delà, le bord du terrain prend
  // le tissu de la banlieue (banlieue.js) au lieu d'une couronne de prairie
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const b of data.buildings ?? []) {
    const x = b.p[0], z = b.p[1];
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
    if (z < bz0) bz0 = z; if (z > bz1) bz1 = z;
  }
  const banW = new Float32Array(pos.count);
  // sol coupé net sur la ligne du muret des quais (solQuai.js)
  const H0 = ctx.terrainMeshHeight ?? ctx.terrainHeight;
  const rive = ctx.waterMask && ctx.quayContours?.length ? ctx.rive ?? indexRive(ctx.quayContours) : null;
  const terre = rive && hauteurTerre(H0, rive, BED_Y), auQuai = rive && casesRive(rive, size, seg);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    // Hauteur d'affichage : peut passer sous une géométrie qui fait office
    // de sol (gradins du théâtre), voir ctx.terrainMeshHeight
    const bord = rive?.lire(x, z);
    const h = bord && Math.abs(bord.d) < 9 ? (bord.d > COUPE ? terre(x, z, bord) : BED_Y) : H0(x, z);
    pos.setY(i, h);
    const inPark = parks.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
    if (h < -0.5) c.copy(bedC);
    // parcs boisés (Rosaire…) : sol de sous-bois, feuilles mortes l'hiver
    // (11/12/2026 : vus des quais, ils sortaient en pelouse vert vif)
    else if (inPark) c.copy(grass).lerp(forest, 0.55).lerp(litter, winterGround * 0.5);
    else if (h < 1.4) {
      // Campagne : patchwork de champs, puis transition progressive vers le
      // socle urbain. Plus aucun cadre de cellule visible.
      const hsh = ((Math.floor(x / 64) * 73856093) ^ (Math.floor(z / 64) * 19349663)) >>> 0;
      c.copy(meadow).offsetHSL(((hsh % 13) - 6) * 0.004, 0, ((hsh % 7) - 3) * 0.02);
      c.lerp(asphalt, Math.max(urban(x, z), quayBlend(x, z)));
    } else {
      // Collines : prairie → bois avec l'altitude, et les PENTES fortes en
      // sous-bois sombre (les « balmes » boisées de Fourvière et de la
      // Croix-Rousse). Bâties (plateau de la Croix-Rousse, Saint-Just…),
      // elles prennent le socle urbain comme la plaine.
      const H = ctx.terrainHeight;
      const gx = H(x + 6, z) - H(x - 6, z), gz = H(x, z + 6) - H(x, z - 6);
      const slope = Math.hypot(gx, gz) / 12;
      c.copy(grass).lerp(forest, Math.min(1, (h - 1.4) / 32 + slope * 0.9));
      c.lerp(litter, winterGround * Math.min(0.5, slope * 1.2)); // balmes : litière l'hiver
      // jardins et cours : le bâti des collines ne grise qu'à moitié le sol…
      // sauf au PIED des collines (15/12/2026) : rue Saint-Jean, Saint-Paul,
      // Saint-Georges sont à 1,4-3 m, juste au-dessus du seuil de la plaine —
      // les places et les élargissements de rue y sortaient en pelouse
      // vert-de-gris (et la photo d'herbe s'y posait). Le socle urbain
      // revient en entier au ras de la plaine, puis s'adoucit jusqu'à 8 m.
      const foot = THREE.MathUtils.smoothstep(h, 1.4, 8);
      c.lerp(asphalt, urban(x, z) * (1 - 0.5 * foot) * (1 - Math.min(0.8, slope)));
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    if (h >= -0.5 && !inPark && Number.isFinite(bx0)) {
      const out = Math.max(bx0 - x, x - bx1, bz0 - z, z - bz1);
      const t = THREE.MathUtils.clamp((out - 20) / 220, 0, 1);
      banW[i] = t * t * (3 - 2 * t) * (1 - urban(x, z));
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aBan', new THREE.BufferAttribute(banW, 1));
  ctx.theatre?.fitMesh?.(pos, size, seg); // aucun grand triangle au-dessus de la pierre
  if (ctx.fourviere) {
    // mailles de 3 m sous les rues en pente, autour de la basilique et des bouches
    // du funiculaire (colline.js) ; le sol passe 8 cm sous les rubans de rue
    const F = ctx.fourviere, T = ctx.theatre?.rect, t0 = performance.now();
    const SP = ctx.saintPaul?.gare, CH = ctx.choulansPlan, AX = ctx.grandsAxes, TF = ctx.tunnelFv, R0 = { ...F.rect, z1: F.rect.z1 + (CH ? 130 : 0) }, bord = size / 2;
    const H0 = (x, z) => ctx.terrainHeight(x, z) - 0.08 * Math.min(1, F.rues.surRue(x, z) * 1.5) - (F.piste.sur(x, z, 0.4) ? 0.09 : 0) - (CH ? CH.creux(x, z) : 0) - (AX ? AX.creux(x, z) : 0) - (TF ? Math.max(TF.bouche(x, z) === 1 ? 0.12 : 0, TF.creuxRue(x, z)) : 0);
    const H = SP ? (x, z) => SP.abaisse(x, z, H0(x, z) - (SP.pave(x, z) ? 0.12 : 0)) : H0;
    const n = affinerSol(geo, H, {
      rect: AX ? { x0: -bord, x1: bord, z0: -bord, z1: bord } : TF ? TF.etendre(R0) : R0,
      zone: AX || TF ? (x, z, d) => (x + d >= R0.x0 && x <= R0.x1 && z + d >= R0.z0 && z <= R0.z1) || !!AX?.zone(x, z, d) || !!TF?.pres(x + d / 2, z + d / 2) : null,
      trou: TF ? (x, z, a, b) => F.ficelles.trou(x, z, a, b) || TF.trou(x, z, a, b) : F.ficelles.trou, tresFin: (x, z) => F.piste.sur(x, z, 4) || !!SP?.fin(x, z) || !!CH?.dedans(x, z, 2.2) || !!TF?.bouche(x, z),
      fin: (x, z) => F.fin(x, z) || !!AX?.fin(x, z) || !!TF?.bouche(x, z) || !!CH?.dedans(x, z, 9) || !!SP?.pres(x, z) || F.ficelles.fin(x, z) || Math.abs(F.rues.ecart(x, z)) > 0.7,
      evite: (x, z, d) => auQuai?.has(Math.round((z + size / 2) / d) * seg + Math.round((x + size / 2) / d)) || (T && x + d > T.minX && x < T.maxX && z + d > T.minZ && z < T.maxZ) || ctx.waterMask?.isWater(x, z),
    });
    console.info(`⛰️ Sol affiné : ${n} cases en ${Math.round(performance.now() - t0)} ms`);
  }
  const normalesQuai = rive && couperAuQuai(geo, { cases: auQuai, rive, terre, lit: BED_Y, litC: bedC.toArray() });
  geo.computeVertexNormals();
  if (ctx.fourviere) normalesFines(geo, ctx.terrainHeight);
  normalesQuai?.();
  // UV planaires + grain procédural répété : les places et esplanades ont un
  // vrai sol dallé au lieu d'un aplat uni (multiplié par la couleur au sommet)
  const uv = geo.attributes.uv, pos2 = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const x = pos2.getX(i), z = pos2.getZ(i);
    uv.setXY(i, x / 14, z / 14);
  }
  const detail = makeGroundDetailTexture();
  const mesh = new THREE.Mesh(
    geo,
    // matière de près (render/matieres.js) : stabilisé, gravier, poussière
    withMatiere(banlieueTerrain(dallageSol(new THREE.MeshLambertMaterial({ vertexColors: true, map: detail })), ctx), 'sol', {
      size: 3.5, bump: 0.5, mix: 0.75, chroma: 0.3,
      // pelouses (carte de greens.js, ou sommets verts : prairies, jardins) et sous-bois
      layers: [
        { name: 'herbe', w: 'max(LAND_W.x, MAT_GREEN * (1.0 - LAND_W.y - LAND_W.z))', size: 2.5, bump: 0.45, mix: 0.85, chroma: 0.2 },
        { name: 'sousbois', w: 'LAND_W.y', size: 3, bump: 0.5, mix: 0.8, chroma: 0.25 },
      ],
    })
  );
  mesh.material.userData.leger = true; // (render/enhance.js : budget de textures du sol, 16 unités sur mobile)
  ctx.scene.add(mesh);
  ctx.terrainMesh = mesh; // world/jardins.js repeint les jardins des collines
}

// Une colline d'horizon est très large : son centre peut être hors carte alors
// que sa base remonte jusque dans un fleuve. On teste donc son empreinte contre
// les centerlines, pas uniquement son point central.
function hillTouchesWater(ctx, x, z, radius, bound) {
  const corridors = [...(ctx.waterBands ?? []), ...(ctx.waterExtensions ?? [])];
  for (const band of corridors) {
    if (typeof band.cx !== 'function') continue;
    const zMin = Math.max(z - radius, band.zMin ?? -bound);
    const zMax = Math.min(z + radius, band.zMax ?? bound);
    if (zMin > zMax) continue;
    const steps = Math.max(1, Math.ceil((zMax - zMin) / 24));
    const half = riverHalf(band) + 12; // garde une petite respiration de berge
    for (let i = 0; i <= steps; i++) {
      const sampleZ = zMin + (zMax - zMin) * (i / steps);
      const dz = sampleZ - z;
      const footprint = Math.sqrt(Math.max(0, radius * radius - dz * dz));
      if (Math.abs(x - riverCx(band, sampleZ)) <= footprint + half) return true;
    }
  }
  return false;
}

// Campagne au-delà de la carte : ferme l'horizon au lieu de laisser le vide.
// Un grand disque prairie sous le niveau du terrain + une couronne de
// collines low-poly (les monts du Lyonnais / monts d'Or) en InstancedMesh —
// deux draw calls en tout, pas de collision, pas d'ombre : pur décor. Les
// vallées de la Saône, du Rhône et de leur prolongement restent ouvertes.
function buildCountryside(ctx, bound, rand) {
  const meadow = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(bound * 3, 30000), 96), // jusqu'au plan lointain de la caméra (main.js)
    // tissu de l'agglomération puis champs, peints dans le shader (banlieue.js)
    banlieuePatch(new THREE.MeshLambertMaterial({ color: 0x687f62 }), ctx, { cut: bound + 120 })
  );
  // Prairies et monts restent verts en toute saison (seasons.js rousissait
  // tout ce qui est vert : à l'automne, Lyon finissait au milieu d'un désert)
  meadow.material.userData.noSeason = true;
  meadow.rotation.x = -Math.PI / 2;
  // SOUS le lit des fleuves (BED_Y), pas juste sous le terrain : un disque
  // plein centré sur la carte placé au-dessus de WATER_Y passerait le test
  // de profondeur devant TOUTES les surfaces d'eau — fleuves invisibles.
  meadow.position.y = BED_Y - 0.6;
  meadow.name = 'campagne';
  meadow.userData.noShadow = true;
  // effacée derrière la photo de la ville lointaine comme le sol en tuiles
  // (render/atmosphere.js) : sinon, le sol réel coupé, c'est elle qui
  // recouvrait la photo
  meadow.material.defines = { FAR_CUT: '' };
  ctx.scene.add(meadow);

  const N = 42;
  const geo = new THREE.ConeGeometry(1, 1, 7); // écrasé/étiré par instance
  geo.translate(0, 0.5, 0); // base du cône au sol
  // Bleutées, pas vertes : à 2 km la perspective aérienne efface le vert
  // (la couronne verte faisait un « fond vert » derrière la ville)
  // (14/12/2026) habillées comme la plaine : champs, bois et lotissements
  // (banlieue.js) — vues d'avion, des cônes bleus unis sortaient du décor
  const mat = banlieuePatch(new THREE.MeshLambertMaterial({ color: 0x627786 }), ctx);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const matrices = [];
  for (let i = 0; i < N; i++) {
    // Deux rangs de collines qui se chevauchent : silhouette d'horizon
    // continue sans motif répétitif visible
    const ring = i % 2 === 0 ? 1.25 : 1.55;
    const a = (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const r = bound * (ring + (rand() - 0.5) * 0.12);
    const w = bound * (0.22 + rand() * 0.2);
    const h = (30 + rand() * 55) * MAP.kh;
    const ang = rand() * Math.PI;
    q.setFromAxisAngle(up, ang);
    const wz = w * (0.7 + rand() * 0.5);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    // Le cercle englobant reste sûr malgré la rotation aléatoire de l'ellipse.
    if (hillTouchesWater(ctx, x, z, Math.max(w, wz), bound)) continue;
    // (relevées pour poser les immeubles de banlieue dessus, banlieue3d.js)
    (ctx.countryHills ??= []).push({ x, z, w, h, wz, ang, y0: BED_Y - 0.6 });
    s.set(w, h, wz);
    m.compose(new THREE.Vector3(x, BED_Y - 0.6, z), q, s);
    matrices.push(m.clone());
  }
  const hills = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((matrix, i) => hills.setMatrixAt(i, matrix));
  hills.instanceMatrix.needsUpdate = true;
  hills.name = 'campagne-collines';
  hills.userData.skippedForWater = N - matrices.length;
  hills.userData.noShadow = true;
  ctx.scene.add(hills);
}

// Les Alpes à l'est, Mont Blanc en majesté — comme depuis les toits de la
// Croix-Rousse par temps clair. Zéro asset : trois plans de crêtes tirés
// par déplacement du point milieu (silhouettes nettes, pas de dents de
// scie), peints dans une texture de DONNÉES (R = neige, G = versant éclairé,
// B = plan, A = couverture). Les couleurs ne sont PAS dans la texture : le
// shader les tire à chaque image de la couleur de l'horizon (brume) —
// roche un peu plus sombre et plus bleue que l'horizon, neige blanche au
// soleil, bleutée à l'ombre, à peine plus claire que le ciel au clair de
// lune. Les plans lointains se fondent dans l'horizon (perspective
// aérienne) : de jour une chaîne pâle et neigeuse, de nuit une silhouette
// discrète au lieu d'un bandeau noir. (L'ancienne photo, très voilée,
// passait pour une rangée de nuages.)
function buildAlps(ctx, bound, rand) {
  const W = 2048, H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const img = g.createImageData(W, H);
  const D = img.data;

  // Enveloppe : la chaîne culmine au centre et meurt aux deux bouts
  const win = (x) => {
    const t = x / W, k = Math.min(1, Math.min(t, 1 - t) / 0.22);
    return k * k * (3 - 2 * k);
  };
  // Profil fractal (déplacement du point milieu), valeurs 0..1
  const profile = (rough, seedAmp) => {
    const N = 1024;
    const h = new Float32Array(N + 1);
    h[0] = rand() * 0.3; h[N] = rand() * 0.3;
    for (let step = N; step > 1; step >>= 1) {
      const amp = seedAmp * Math.pow(step / N, rough);
      for (let i = step >> 1; i < N; i += step) {
        h[i] = (h[i - (step >> 1)] + h[i + (step >> 1)]) / 2 + (rand() - 0.5) * amp;
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return (x) => {
      const f = (x / W) * N, i = Math.min(N - 1, Math.floor(f)), t = f - i;
      return ((h[i] * (1 - t) + h[i + 1] * t) - lo) / (hi - lo);
    };
  };
  // [ligne de base (px depuis le haut), amplitude, limite des neiges (0..1
  // de l'amplitude), plan (0 lointain → 1 proche), Mont Blanc ?]
  const LAYERS = [
    [H * 0.62, H * 0.42, 0.74, 0.0, false],
    [H * 0.74, H * 0.5, 0.66, 0.5, true],
    [H * 0.9, H * 0.34, 0.86, 1.0, false],
  ];
  for (const [base, amp, snowLine, depth, blanc] of LAYERS) {
    const prof = profile(0.62, 1.2);
    const detail = profile(0.9, 1);
    const top = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let v = prof(x) * 0.85 + detail(x) * 0.15;
      if (blanc) {
        // le dôme du Mont Blanc, aux deux tiers du panorama, domine
        const d = (x - W * 0.62) / (W * 0.06);
        v = Math.max(v, 1.35 - 0.35 * d * d);
      }
      top[x] = base - amp * Math.max(0, v) * win(x);
    }
    for (let x = 0; x < W; x++) {
      const yTop = top[x];
      // versant : la pente du profil dit s'il regarde le soleil (sud-est)
      const slope = (top[Math.min(W - 1, x + 3)] - top[Math.max(0, x - 3)]) / 6;
      const lit = slope > 0 ? 0.35 : 1.0;
      for (let y = Math.max(0, Math.floor(yTop)); y < H; y++) {
        const i = (y * W + x) * 4;
        const cover = Math.min(1, y - yTop + 1);
        if (cover <= 0) continue;
        // hauteur relative du point dans la chaîne (1 = sommet du plan)
        const rel = (base - y) / amp;
        // neige : au-dessus de la limite, déchiquetée par des couloirs
        const streak = Math.sin(x * 0.37 + Math.sin(x * 0.051) * 4) * 0.09 + Math.sin(x * 0.013 + depth * 5) * 0.12 + (rand() - 0.5) * 0.04;
        const snow = THREE.MathUtils.clamp((rel - snowLine + streak) / 0.06, 0, 1);
        // un plan plus proche recouvre le précédent
        D[i] = snow * 255;
        D[i + 1] = lit * 255;
        D[i + 2] = depth * 255;
        D[i + 3] = Math.max(D[i + 3], cover * 255);
      }
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;

  const horizon = { value: new THREE.Color() };
  const sunTint = { value: new THREE.Color() };
  const day = { value: 1 };
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, fog: false, side: THREE.BackSide, depthWrite: false,
  });
  mat.userData.noSeason = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uHorizon: horizon, uSun: sunTint, uDay: day });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHorizon;\nuniform vec3 uSun;\nuniform float uDay;')
      .replace('#include <map_fragment>', `
        vec4 al = texture2D( map, vMapUv );
        float snow = al.r, lit = al.g, depth = al.b;
        // roche : un cran sous l'horizon, bleuie
        vec3 rock = uHorizon * mix(0.42, 0.66, 1.0 - depth) * vec3(0.86, 0.92, 1.08);
        // neige : blanche au soleil (teintée par lui), bleutée à l'ombre ;
        // la nuit, à peine plus claire que le ciel (clair de lune)
        vec3 snowSun = mix(uHorizon * 1.35, vec3(0.97, 0.96, 0.94) * mix(vec3(1.0), uSun, 0.35), uDay);
        vec3 snowShade = mix(uHorizon * 1.12, mix(uHorizon, vec3(0.78, 0.84, 0.95), 0.6), uDay);
        vec3 col = mix(rock, mix(snowShade, snowSun, lit), snow);
        // perspective aérienne : plans lointains et pied de la chaîne noyés
        float haze = 0.35 * (1.0 - depth) + 0.5 * (1.0 - smoothstep(0.0, 0.4, vMapUv.y));
        col = mix(col, uHorizon, clamp(haze, 0.0, 0.85));
        diffuseColor = vec4(col, al.a * opacity);`);
  };
  mat.customProgramCacheKey = () => 'alpes-silhouettes';
  ctx.updatables.push(() => {
    const fog = ctx.scene.fog?.color;
    if (fog) horizon.value.copy(fog);
    day.value = THREE.MathUtils.clamp(ctx.env?.daylight ?? 1, 0, 1);
    sunTint.value.set(0xffe2b8);
  });

  // Arc de ~200° centré plein est (+x, côté Part-Dieu), au-delà de la
  // couronne de collines. Hauteur modeste : à 150 km les Alpes ne sont
  // qu'une frange sur l'horizon, et le Mont Blanc la domine.
  const R = bound * 2.2;
  const HGT = bound * 0.14;
  const arc = 3.45;
  const geo = new THREE.CylinderGeometry(R, R, HGT, 48, 1, true, Math.PI / 2 - arc / 2, arc);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'alpes';
  mesh.position.y = HGT / 2 + 8;
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true;
  // Après les astres (renderOrder -8/-7) : la chaîne se fond PAR-DESSUS le
  // soleil et la lune, qui se lèvent donc derrière les montagnes.
  mesh.renderOrder = -5;
  ctx.scene.add(mesh);
}

// Texture d'asphalte des chaussées : enrobé sombre, granulats, traces de
// roulement plus claires sur les deux bandes de circulation, fissures.
// Toits-terrasses et acrotères : la géométrie n'a pas d'UV (triangulée par
// tuile), on projette donc une matière en coordonnées MONDE dans le shader
// (sol → xz, faces verticales → xy/zy) : gravillons, lés d'étanchéité aux
// joints soudés, taches d'humidité. Multipliée par la teinte du toit (vertex
// colors) — les aplats bleu-gris uniformes vus du ciel prennent du grain.
function makeFlatRoofMaterial() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(6121);
  g.fillStyle = '#bdbdbd';
  g.fillRect(0, 0, S, S);
  // gravillons
  for (let i = 0; i < 9000; i++) {
    const v = 150 + Math.floor(rand() * 90);
    g.fillStyle = `rgb(${v},${v},${v - 4})`;
    g.fillRect(rand() * S, rand() * S, 1 + rand() * 1.6, 1 + rand() * 1.6);
  }
  // lés d'étanchéité (bandes de 1 m sur une tuile de 6 m) et leurs soudures
  for (let k = 0; k < 6; k++) {
    const y = (k * S) / 6;
    g.fillStyle = 'rgba(40,40,45,0.22)';
    g.fillRect(0, y, S, 2);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, y + 2, S, 1);
  }
  // taches d'humidité et de mousse, sans bord net
  for (let i = 0; i < 10; i++) {
    const x = rand() * S, y = rand() * S, r = 14 + rand() * 40;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, rand() < 0.3 ? 'rgba(70,85,55,0.22)' : 'rgba(40,40,40,0.18)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const patch = (sh) => {
    sh.uniforms.roofTex = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRoofW;\nvarying vec3 vRoofN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vRoofW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vRoofN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D roofTex;\nvarying vec3 vRoofW;\nvarying vec3 vRoofN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 an = abs(vRoofN);
          vec2 ruv = an.y > 0.6 ? vRoofW.xz : (an.x > an.z ? vRoofW.zy : vRoofW.xy);
          vec3 t = texture2D(roofTex, ruv / 6.0).rgb;
          // grain fort de près, fondu à l'aplat au loin (pas de moiré)
          float far = smoothstep(120.0, 600.0, length(vViewPosition));
          diffuseColor.rgb *= mix(t * 1.35, vec3(1.0), far * 0.7);
        }`);
  };
  mat.onBeforeCompile = patch;
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = 'toit-plat';
  mat.customProgramCacheKey = () => 'toit-plat';
  return mat;
}

function makeAsphaltTexture() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  g.fillStyle = '#3b3f48';
  g.fillRect(0, 0, S, S);
  // Granulats
  for (let i = 0; i < 1500; i++) {
    const v = 46 + Math.random() * 46;
    g.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, 0.5)`;
    g.fillRect(Math.random() * S, Math.random() * S, 1.5, 1.5);
  }
  // Traces de roulement (deux bandes longitudinales légèrement éclaircies)
  for (const u of [0.28, 0.72]) {
    const grad = g.createLinearGradient((u - 0.12) * S, 0, (u + 0.12) * S, 0);
    grad.addColorStop(0, 'rgba(120,124,132,0)');
    grad.addColorStop(0.5, 'rgba(120,124,132,0.16)');
    grad.addColorStop(1, 'rgba(120,124,132,0)');
    g.fillStyle = grad;
    g.fillRect((u - 0.12) * S, 0, 0.24 * S, S);
  }
  // Fissures fines
  g.strokeStyle = 'rgba(24,26,30,0.28)';
  g.lineWidth = 0.6;
  for (let i = 0; i < 3; i++) {
    let x = Math.random() * S, y = 0;
    g.beginPath();
    g.moveTo(x, y);
    while (y < S) { x += (Math.random() - 0.5) * 14; y += 10 + Math.random() * 16; g.lineTo(x, y); }
    g.stroke();
  }
  const tex2 = new THREE.CanvasTexture(canvas);
  tex2.colorSpace = THREE.SRGBColorSpace;
  tex2.wrapS = tex2.wrapT = THREE.RepeatWrapping;
  return tex2;
}

// Micro-texture de sol SANS CADRE : l'ancienne tuile dessinait une grille de
// dalles complète tous les 14 m, y compris sous l'herbe, ce qui révélait le
// raccord du matériau. Ici le bruit est périodique et les détails restent
// assez fins pour enrichir béton, terre et prairie sans motif lisible.
// SOL URBAIN DALLÉ (15/12/2026) : là où le terrain est un sol de ville (couleur
// de sommet neutre : ni pelouse, ni pré, ni jardin), il prend des dalles de
// granit en coordonnées monde — rangs de 55 cm, dalles de 80 cm décalées,
// joints, teinte par dalle, fondu au gris moyen quand une dalle passe sous
// le pixel. Avant, les cours, élargissements de rue et parvis sans rue OSM
// (rue Saint-Jean derrière le Palais de Justice…) sortaient en enrobé
// bleuté. Écrit AVANT color_fragment (qui multiplie par la couleur de
// sommet) : pelouses de greens.js et banlieue peinte passent par-dessus.
function dallageSol(mat) {
  const prev = mat.userData.shaderPatch;
  const patch = (sh) => {
    prev?.(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDalW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvDalW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vDalW;
float dalH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float dallageSol(vec2 w) {
  float r = w.y / 0.55;
  float row = floor(r);
  float u = w.x / 0.8 + dalH(vec2(row, 7.0));
  float col = floor(u);
  float h = dalH(vec2(col, row) + 0.37);
  vec2 f = vec2(fract(u), fract(r));
  vec2 fw = vec2(fwidth(u), fwidth(r));
  float jx = smoothstep(0.0, fw.x * 1.5 + 0.025, min(f.x, 1.0 - f.x));
  float jy = smoothstep(0.0, fw.y * 1.5 + 0.035, min(f.y, 1.0 - f.y));
  float s = mix(0.62, 0.9 + 0.2 * h, jx * jy);
  return mix(s, 0.94, clamp(max(fw.x, fw.y) * 2.5 - 0.35, 0.0, 1.0));
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
#ifdef USE_COLOR
      {
        float dSat = max(max(vColor.r, vColor.g), vColor.b) - min(min(vColor.r, vColor.g), vColor.b);
        float dW = (1.0 - smoothstep(0.03, 0.08, dSat)) * smoothstep(0.08, 0.15, max(max(vColor.r, vColor.g), vColor.b)); // (pas le lit des fleuves, sombre)
        if (dW > 0.0) {
          vec3 dStone = vec3(0.36, 0.315, 0.25) * dallageSol(vDalW);
          diffuseColor.rgb = mix(diffuseColor.rgb, dStone / max(vColor.rgb, vec3(0.04)), dW * 0.85);
        }
      }
#endif`);
  };
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = (mat.userData.shaderPatchKey ?? '') + '|dalle';
  mat.onBeforeCompile = patch;
  return mat;
}

function makeGroundDetailTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  const image = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // Fréquences entières : la valeur est identique aux bords opposés.
      const wave = Math.sin(x / S * Math.PI * 12) * 2.2 +
        Math.sin(y / S * Math.PI * 18) * 1.8 +
        Math.sin((x + y) / S * Math.PI * 8) * 1.4;
      const grain = ((x * 17 + y * 31 + (x * y) % 19) % 11) - 5;
      const v = Math.round(238 + wave + grain * 0.55);
      const i = (y * S + x) * 4;
      image.data[i] = v;
      image.data[i + 1] = v;
      image.data[i + 2] = v - 3;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  // Petits granulats sans forme assez grande pour trahir la répétition.
  for (let i = 0; i < 1600; i++) {
    const v = 175 + (i * 37) % 65;
    g.fillStyle = `rgba(${v},${v},${v},0.22)`;
    g.fillRect((i * 73) % S, (i * 151) % S, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Béton de trottoir distinct de la chaussée : petites plaques décalées,
// joints fins et teintes chaudes. Les bords opposés utilisent la même base,
// donc le raccord de tuile reste discret.
function makeSidewalkTexture() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const g = canvas.getContext('2d');
  g.fillStyle = '#a9a49a';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 32) {
    g.fillStyle = y % 64 === 0 ? '#aaa69e' : '#9e9b94';
    g.fillRect(0, y + 1, S, 30);
    g.strokeStyle = 'rgba(52,52,50,.38)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(S, y + 0.5); g.stroke();
    const off = y % 64 === 0 ? 0 : 24;
    for (let x = off; x < S; x += 48) {
      g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 0.5, y + 32); g.stroke();
    }
  }
  for (let i = 0; i < 500; i++) {
    const v = 90 + (i * 29) % 80;
    g.fillStyle = `rgba(${v},${v},${v},.16)`;
    g.fillRect((i * 47) % S, (i * 83) % S, 1, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Lampadaires du mode OSM : quais des deux fleuves (le long du tracé courbe
// réel), tour de Bellecour, et un échantillon des grands axes routiers.
// PLACE D'UNE BUVETTE DE QUAI (24/12/2026, Polo : « une buvette au milieu de la route »). Elle
// était posée à distance fixe de l'axe du fleuve, donc en pleine chaussée ou sur un rond-point.
// Ici : de part et d'autre de l'endroit voulu, le premier rectangle de 15 × 9 m (long côté
// parallèle à la berge) sans rue, voie, eau, arbre, mur ni tablier, et à plat. Rien que des
// données communes à tous les appareils (ni voitures garées, ni objets mobiles).
function placeAuQuai(ctx, data, fleuve) {
  const rue = makeRoadTest(data.roads ?? [], 2.4), A = ctx.arbresSon ?? [], pris = [];
  const eau = (x, z) => !!ctx.waterMask?.isWater(x, z);
  const libre = (cx, cz, ux, uz) => {
    if (pris.some(([x, z]) => Math.hypot(x - cx, z - cz) < 60)) return false;
    let bas = Infinity, haut = -Infinity;
    for (let a = -8.5; a <= 8.5; a += 1.7) for (let b = -5.5; b <= 5.5; b += 1.57) {
      const x = cx + ux * a - uz * b, z = cz + uz * a + ux * b;
      if (eau(x, z) || rue(x, z) || ctx.onTram?.(x, z) || ctx.basPortAt?.(x, z) || ctx.surPasserelle?.(x, z) || ctx.surTablier?.(x, z, 2)) return false;
      const h = ctx.terrainHeight(x, z); bas = Math.min(bas, h); haut = Math.max(haut, h);
      for (const o of ctx.colliders.nearby?.(x, z, 1.2) ?? []) if (!o.car && !o.casse && !o.poly && o.maxY - o.minY > 0.4 && touchesXZ(o, x, z, 0.8)) return false;
    }
    if (haut - bas > 0.35) return false;
    for (let i = 0; i < A.length; i += 3) {
      const dx = A[i] - cx, dz = A[i + 1] - cz;
      if (Math.abs(dx * ux + dz * uz) < 8.6 && Math.abs(-dx * uz + dz * ux) < 5.6) return false;
    }
    return haut;
  };
  return (z0) => {
    // rive droite près de l'endroit voulu, puis rive gauche, puis de plus en plus loin
    for (const [cote, k0, k1] of [[-1, 0, 60], [1, 0, 60], [-1, 61, 200], [1, 61, 200]]) for (let k = k0; k <= k1; k++) {
      const z = z0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 5, tx = riverCx(fleuve, z + 8) - riverCx(fleuve, z - 8), l = Math.hypot(tx, 16), ux = tx / l, uz = 16 / l;
      let x = riverCx(fleuve, z);
      for (let n = 0; n < 200 && eau(x, z); n++) x += cote * 2;
      for (let d = 10; d <= 46; d += 2) {
        const y = libre(x + cote * d, z, ux, uz);
        // (long côté = x local de la terrasse ; comptoir côté fleuve, enseigne lisible de la rue)
        if (y !== false) { pris.push([x + cote * d, z]); return { x: x + cote * d, z, y: Math.max(0, y), ry: Math.atan2(-cote * uz, cote * ux) }; }
      }
    }
    return null;
  };
}

function lampSpotsOsm(ctx, data, full = false, zConf = null) {
  // espacement : 26 m à l'ancienne échelle (52 m réels) → ~37 m à 1:1
  const LSP = Math.sqrt(MAP.k);
  const spots = [];
  // Vraie berge disponible (contours lissés du masque d'eau) : lampadaires
  // posés LE LONG DU CONTOUR, à 3,5 m côté terre — fini les lampadaires
  // les pieds dans l'eau quand la ligne médiane sous-estime la largeur.
  if (ctx.quayContours?.length) {
    for (const { pts, perps, sgn } of ctx.quayContours) {
      let acc = 0;
      for (let i = 1; i < pts.length; i++) {
        acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (acc < 24 * LSP) continue;
        acc = 0;
        const x = pts[i][0] + perps[i][0] * sgn * 3.5;
        const z = pts[i][1] + perps[i][1] * sgn * 3.5;
        if (!ctx.waterMask?.isWater(x, z) && !ctx.surPasserelle?.(x, z)) {
          // sens du quai et côté terre (mobilier.js : bancs face à l'eau)
          const tx = pts[i][0] - pts[i - 1][0], tz = pts[i][1] - pts[i - 1][1], tl = Math.hypot(tx, tz) || 1;
          const sp = [x, z];
          sp.f = { ux: tx / tl, uz: tz / tl, nx: perps[i][0] * sgn, nz: perps[i][1] * sgn, quai: true };
          spots.push(sp);
        }
      }
    }
  } else
  for (const band of data.water) {
    const half = riverHalf(band);
    const zLo = Math.max(band.zMin ?? (-ctx.worldBound + 12), -ctx.worldBound + 12);
    const zHi = Math.min(band.zMax ?? (zConf != null ? zConf - 6 : ctx.worldBound - 12), ctx.worldBound - 12);
    for (const side of [-1, 1]) {
      for (let z = zLo + 6; z < zHi; z += 24 * LSP) {
        if (Math.abs(z) < 6) continue;
        spots.push([riverCx(band, z) + side * (half + 6.5), z]);
      }
    }
  }
  {
    // Tour de Bellecour (petit rect en legacy, place à l'échelle en full)
    const B = ctx.bellecourRect ?? BELLECOUR;
    const n = ctx.bellecourRect ? Math.round(11 * MAP.k) : 8;
    const rot = ctx.belleRot ? ctx.belleRot.apply : (x, z) => [x, z];
    // vraie place : autour de l'esplanade, dans le mail et aux bassins (autant de lampadaires
    // qu'avant : le mobilier des rues se tire d'après leur rang)
    if (ctx.belleRot && n === 22) for (const [u, v] of BELLE_PLAN.lampes) spots.push(rot(u, v));
    else for (let i = 0; i < n; i++) {
      const x = B.minX + 6 + i * ((B.maxX - B.minX - 12) / (n - 1));
      spots.push(rot(x, B.minZ + 1.5), rot(x, B.maxZ - 1.5));
    }
  }
  const inWater = (x, z) => (ctx.waterMask ? ctx.waterMask.isWater(x, z) : nearRiver(data.water, x, z, 4));
  // Rues : un lampadaire tous les ~26 m de tracé, au bord du trottoir,
  // PERPENDICULAIREMENT à la rue et en quinconce ; jamais dans un
  // bâtiment, l'eau ou le théâtre
  // Plafond (perf) appliqué APRÈS la collecte : avant, il tombait dans
  // l'ordre du fichier OSM et des quartiers entiers restaient dans le noir.
  // On garde un lampadaire sur k, réparti sur toute la ville.
  const cap = full ? Math.round(3000 * Math.sqrt(MAP.k)) : 220;
  const streetSpots = [];
  const inBuilding = (x, z) => {
    for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1) : []) {
      if (x > b.minX - 0.5 && x < b.maxX + 0.5 && z > b.minZ - 0.5 && z < b.maxZ + 0.5 && b.maxY > 2) return true;
    }
    return false;
  };
  let done = false;
  for (const road of data.roads) {
    if (done) break;
    if (road.w < 5.5) continue; // rues carrossables
    let acc = 13 * LSP, side = 1;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.01) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      for (let t = 26 * LSP - acc; t < len; t += 26 * LSP) {
        const off = roadHalf(road) + 1.3;
        const x = x1 + ux * t - uz * off * side, z = z1 + uz * t + ux * off * side;
        const f = { ux, uz, nx: -uz * side, nz: ux * side }; // n : de la chaussée vers la façade
        side = -side;
        if (inWater(x, z) || Math.abs(x) > ctx.worldBound - 6 || Math.abs(z) > ctx.worldBound - 6) continue;
        if (ctx.theatre?.covers(x, z) || inBuilding(x, z)) continue;
        const gy = full ? Math.max(0, ctx.terrainHeight?.(x, z) ?? 0) : 0;
        const sp = [x, z, gy];
        sp.f = f;
        streetSpots.push(sp);
      }
      acc = (acc + len) % (26 * LSP);
      if (done) break;
    }
  }
  const keep = Math.min(1, cap / Math.max(1, streetSpots.length));
  let accK = 0;
  for (const s of streetSpots) {
    accK += keep;
    if (accK >= 1) { accK -= 1; spots.push(s); }
  }
  // Lampadaires des ponts de pierre (posés sur le trottoir du tablier)
  if (ctx.bridgeLamps) spots.push(...ctx.bridgeLamps);
  return spots;
}

// Traboules du mode OSM : uniquement des points sûrs (zones réservées),
// puisque les bâtiments OSM peuvent pousser n'importe où ailleurs.
function osmTraboules(ctx, hillDef) {
  const hx = hillDef.cx + 23, hz = hillDef.cz + 9;
  const hy = Math.max(0, ctx.terrainHeight?.(hx, hz) ?? 0);
  return [
    {
      a: { x: -38, z: 6, ry: Math.PI / 2 },
      b: { x: -30, z: -118, ry: 0 },
      loreAB: '🚪 Tu as traboulé jusqu’aux pentes ! Les canuts passaient par là.',
      loreBA: '🚪 Retour à Bellecour par la traboule des canuts.',
    },
    {
      a: { x: hillDef.cx + hillDef.rx + 2, z: hillDef.cz + 16, ry: Math.PI / 2 },
      b: { x: hx, z: hz, ry: Math.PI / 2, y: hy },
      loreAB: '🚪 La ficelle des pauvres : cette traboule grimpe à Fourvière !',
      loreBA: '🚪 Descente express : te voilà au pied de la colline.',
    },
    {
      // Derrière le comptoir du stand de tir ↔ flanc est de la salle
      // d'arcade (pas devant la porte) — suivent leurs vraies positions
      a: (() => {
        const [x, z] = (RANGE.rot?.apply ?? ((px, pz) => [px, pz]))(RANGE.x + RANGE.width / 2 + 3, RANGE.counterZ + 4);
        return { x, z, ry: Math.PI + (RANGE.rot?.yaw ?? 0) };
      })(),
      b: RANGE.rot
        ? (([x, z]) => ({ x, z, ry: Math.atan2(-Math.cos(RANGE.rot.yaw), Math.sin(RANGE.rot.yaw)) }))(versMonde(...BELLE_PLAN.traboule))
        : { x: ARCADE.x + 12, z: ARCADE.z, ry: Math.PI / 2 },
      loreAB: '🚪 Raccourci de gone : du stand de tir à la salle d’arcade.',
      loreBA: '🚪 Sortie secrète de l’arcade, côté stand de tir.',
    },
  ];
}

// Sol en bandes : les fleuves sont creusés (l'eau coule en contrebas)
function buildGround(ctx, bound, bands) {
  const size = bound * 2 + 400;
  const edges = [...bands].sort((a, b) => a.minX - b.minX);
  const xs = [-size / 2];
  for (const b of edges) xs.push(b.minX, b.maxX);
  xs.push(size / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0x4a505d });
  for (let i = 0; i < xs.length; i += 2) {
    const x0 = xs[i], x1 = xs[i + 1];
    if (x1 - x0 < 1) continue;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, size), mat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((x0 + x1) / 2, 0, 0);
    ctx.scene.add(ground);
  }
}

function buildWater(ctx, bands, bound, zConf = null) {
  for (const band of bands) {
    // Le fleuve ne s'étend qu'à son emprise réelle (band.zMin/zMax issus de la
    // géométrie OSM) ; à défaut, on borne à la Confluence au sud comme avant.
    const zMax = band.zMax != null ? band.zMax : (zConf != null ? zConf : bound + 100);
    const zLo = band.zMin != null ? band.zMin : -bound - 100;
    // Ponts répartis dans l'emprise du fleuve (jamais au-delà)
    // (ponts génériques seulement si la carte n'a pas de vrais ponts)
    const bridgesZ = (ctx.realBridges?.length ? [] : [0, 170, -170, 340, -340]).filter(
      (z) => z > zLo + 40 && z < zMax - 40 && Math.abs(z) < bound - 30
    );
    // Quand l'eau vient des polygones OSM (ctx.waterMask), le ruban centerline
    // ne sert plus qu'aux PONTS — le lit, l'eau, les murs et parapets du ruban
    // seraient faux dans les bras est-ouest.
    buildRiverWorks(ctx, band, {
      halfLength: bound + 100,
      zMin: zLo,
      zMax,
      bridgesZ,
      parapetHalf: bound,
      bridgesOnly: !!ctx.waterMask,
    });
    const quayMat = new THREE.MeshLambertMaterial({ color: 0x8d8676, side: THREE.DoubleSide });
    if (band.cx) {
      // Fleuve courbe : trottoirs de quai en ruban qui suit le méandre.
      // `side` = -1 (rive ouest) / +1 (rive est) ; largeur du trottoir 5 m.
      // Hors de l'eau réelle uniquement (masque) : pas de trottoir en travers
      // d'un bras que le tracé nord-sud représente mal.
      const half = riverHalf(band);
      for (const side of [-1, 1]) {
        const STEP = 6, pos = [];
        for (let z = zLo; z < zMax; z += STEP) {
          const za = z, zb = Math.min(z + STEP, zMax);
          const ia = riverCx(band, za) + side * half, ib = riverCx(band, zb) + side * half;
          const oa = ia + side * 5, ob = ib + side * 5;
          if (ctx.waterMask?.isWater((ia + oa) / 2, za) || ctx.waterMask?.isWater((ib + ob) / 2, zb)) continue;
          // ordre gauche→droite (x croissant) pour une normale vers le haut
          const [la, ra] = side < 0 ? [oa, ia] : [ia, oa];
          const [lb, rb] = side < 0 ? [ob, ib] : [ib, ob];
          pos.push(la, 0.018, za, ra, 0.018, za, rb, 0.018, zb,
                   la, 0.018, za, rb, 0.018, zb, lb, 0.018, zb);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.computeVertexNormals();
        ctx.scene.add(new THREE.Mesh(geo, quayMat));
      }
    } else {
      const qLen = zMax - zLo;
      for (const x of [band.minX - 2.5, band.maxX + 2.5]) {
        const quay = new THREE.Mesh(new THREE.PlaneGeometry(5, qLen), quayMat);
        quay.rotation.x = -Math.PI / 2;
        quay.position.set(x, 0.018, (zMax + zLo) / 2);
        ctx.scene.add(quay);
      }
    }
  }
}

// Ctx « tourné » pour la place Bellecour : tout ce que buildBellecour ajoute
// (meshes, colliders, interactables, POI) est pivoté de l'angle de la
// Presqu'île autour du centre de la place. Les meshes passent par un groupe
// tourné ; les colliders AABB sont ré-englobés après rotation des coins
// (approximation par excès, très acceptable pour bancs/bornes/statue).
function belleCtx(ctx) {
  const R = ctx.belleRot;
  if (!R || Math.abs(R.yaw) < 0.01) return ctx;
  const group = new THREE.Group();
  // world = C + Ry(yaw)·(p − C)  ⇔  group.rotation.y = yaw,
  // group.position = C − Ry(yaw)·C
  const c = Math.cos(R.yaw), s = Math.sin(R.yaw);
  const [cx0, cz0] = R.apply(0, 0); // = C − Ry·C appliqué à l'origine
  group.rotation.y = R.yaw;
  group.position.set(cx0 - 0, 0, cz0 - 0);
  ctx.scene.add(group);
  ctx.belleGroup = group; // petit décor cuit avant le premier rendu (main.js)
  return {
    ...ctx,
    get onRoi() { return ctx.onRoi; }, get notify() { return ctx.notify; }, // (branchés plus tard : utils.js, rotatedCtx)
    scene: group,
    colliders: {
      push(b) {
        const pts = [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]]
          .map(([x, z]) => R.apply(x, z));
        ctx.colliders.push({
          minX: Math.min(...pts.map((p) => p[0])), maxX: Math.max(...pts.map((p) => p[0])),
          minZ: Math.min(...pts.map((p) => p[1])), maxZ: Math.max(...pts.map((p) => p[1])),
          minY: b.minY, maxY: b.maxY,
        });
      },
    },
    interactables: {
      push(it) {
        const [x, z] = R.apply(it.x, it.z);
        ctx.interactables.push({ ...it, x, z });
      },
    },
    pois: {
      push(p) {
        const [x, z] = R.apply(p.x, p.z);
        ctx.pois.push({ ...p, x, z });
      },
    },
  };
}

// Zones réservées au gameplay : on retire les bâtiments OSM qui les chevauchent
function reservedRects() {
  const B = BELLE_RECT ?? BELLECOUR;
  // Place à l'échelle : marge élargie — la place est TOURNÉE de l'angle de
  // la Presqu'île, ses coins débordent du rect axial d'environ sin(yaw)·D/2
  const pB = BELLE_RECT ? 24 * MAP.k : 2;
  const placeRect = { minX: B.minX - pB, maxX: B.maxX + pB, minZ: B.minZ - pB, maxZ: B.maxZ + pB };
  if (BELLE_RECT && BELLE_YAW != null) {
    // Place tournée : test EXACT dans son repère (marge 4 m) au lieu de la
    // boîte axiale élargie de 24 m, qui rasait des îlots entiers autour.
    const [bcx, bcz] = BELLE_PIVOT ?? [(B.minX + B.maxX) / 2, (B.minZ + B.maxZ) / 2];
    const c = Math.cos(BELLE_YAW), sn = Math.sin(BELLE_YAW);
    placeRect.contains = (x, z) => {
      const dx = x - bcx, dz = z - bcz;
      const lx = bcx + dx * c - dz * sn, lz = bcz + dx * sn + dz * c;
      return lx > B.minX - 4 && lx < B.maxX + 4 && lz > B.minZ - 4 && lz < B.maxZ + 4;
    };
  }
  const rects = [
    placeRect,
    // (sur la vraie place, déjà couverte par placeRect : leur boîte droite mordrait sur les îlots voisins)
    ...(BELLE_YAW != null ? [] : [{ minX: ARCADE.x - ARCADE.w / 2 - 9, maxX: ARCADE.x + ARCADE.w / 2 + 9, minZ: ARCADE.z - ARCADE.d / 2 - 11, maxZ: ARCADE.z + ARCADE.d / 2 + 11 },
    { minX: RANGE.x - RANGE.width / 2 - 7, maxX: RANGE.x + RANGE.width / 2 + 7, minZ: RANGE.backZ - 7, maxZ: RANGE.counterZ + 10 }]),
  ];
  // Mur peint autonome (ville sans façade cible) : on lui dégage la place
  if (!MUR_PEINT.onFacade) {
    rects.push({ minX: MUR_PEINT.x - MUR_PEINT.w / 2 - 5, maxX: MUR_PEINT.x + MUR_PEINT.w / 2 + 5, minZ: MUR_PEINT.z - 8, maxZ: MUR_PEINT.z + 8 });
  }
  if (HILL_RECT) rects.push(HILL_RECT);
  rects.push(...WATER_RECTS, ...EXTRA_RECTS);
  return rects;
}

// Toit-terrasse percé de cours (bâtiments en relation OSM). Renvoie aussi
// les triangles (x,z) pour les plateformes de collision.
function flatRoofWithHoles(tile, outer, holes, y, color) {
  const tris = [];
  try {
    const all = [...outer, ...holes.flat()];
    const idx = THREE.ShapeUtils.triangulateShape(
      outer.map(([x, z]) => new THREE.Vector2(x, z)),
      holes.map((ring) => ring.map(([x, z]) => new THREE.Vector2(x, z)))
    );
    for (const [a, bb, c] of idx) {
      let pa = all[a], pb = all[bb], pc = all[c];
      // Normale vers le haut (composante y de (pb - pa) × (pc - pa))
      const ny = (pb[1] - pa[1]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[1] - pa[1]);
      if (ny < 0) { const t = pb; pb = pc; pc = t; }
      tile.rp.push(pa[0], y, pa[1], pb[0], y, pb[1], pc[0], y, pc[1]);
      for (let k = 0; k < 3; k++) tile.rc.push(color.r, color.g, color.b);
      tris.push([pa[0], pa[1], pb[0], pb[1], pc[0], pc[1]]);
    }
  } catch { /* empreinte dégénérée : murs seuls */ }
  return { yTop: y, inset: null, tris };
}

// Plus petite largeur d'une empreinte (calibres posés sur chaque arête)
function footprintMinWidth(pts) {
  let best = Infinity;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % n];
    const l = Math.hypot(x2 - x1, z2 - z1);
    if (l < 0.3) continue;
    const ux = (x2 - x1) / l, uz = (z2 - z1) / l;
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of pts) {
      const v = -(x - x1) * uz + (z - z1) * ux;
      lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    best = Math.min(best, hi - lo);
  }
  return best;
}

// Index des chaussées OSM : (x, z) est-il sur une rue ?
// (28/12/2026, captures de Polo : des platanes au milieu des quais) : un tronçon n'était rangé que dans les cases
// touchées par son AXE — en bord de case, la moitié d'une chaussée de 14 m passait pour libre. `ancien` garde ce
// défaut là où un tirage de hasard partagé ou un choix de mur (tags) en dépend.
export function makeRoadTest(roads, margin = 0, ancien = false) {
  const C = 20, grid = new Map();
  for (const r of roads) {
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const s = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], roadHalf(r) + margin], e = ancien ? 0 : s[4];
      for (let x = Math.floor((Math.min(s[0], s[2]) - e) / C); x <= Math.floor((Math.max(s[0], s[2]) + e) / C); x++) {
        for (let z = Math.floor((Math.min(s[1], s[3]) - e) / C); z <= Math.floor((Math.max(s[1], s[3]) + e) / C); z++) {
          const k = x + ',' + z;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(s);
        }
      }
    }
  }
  return (x, z) => {
    for (const s of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
      if (Math.hypot(s[0] + ex * t - x, s[1] + ez * t - z) < s[4]) return true;
    }
    return false;
  };
}

// asynchrone (15/12/2026) : respire toutes les 1 500 empreintes (cf. buildRealCity)
export async function buildOsmBuildings(ctx, data, tirage, full = false) {
  const tirageRendus = makeRand(6905);
  let rand = tirage;
  const K = MAP.k, KH = MAP.kh, K2 = K * K; // seuils réglés à l'échelle 0,5 / 0,6
  const reserved = reservedRects();
  const onRoadAt = makeRoadTest(data.roads ?? [], 0, true);
  rotPris.clear();
  // sol VU devant un mur : la chaussée ou le trottoir (fonction de hauteur, au
  // niveau de la rue), ou le maillage du terrain quand il passe au-dessus
  const solMaille = full ? meshHeightFn(ctx) : null;
  const solDevant = (x, z) => {
    const avant = ctx.solY;
    ctx.solY = -1e9;
    const a = ctx.terrainHeight?.(x, z) ?? 0;
    ctx.solY = avant;
    return Math.max(0, a, solMaille?.(x, z) ?? 0);
  };
  const compte = ctx.mursStats = { murs: 0, panneaux: 0 };
  const facadeTex = makeFacadeTexture();
  facadeTex.wrapS = facadeTex.wrapT = THREE.RepeatWrapping;
  // Fenêtres émissives : allumées la nuit via emissiveIntensity animé
  const emiTex = makeFacadeEmissive();
  emiTex.wrapS = emiTex.wrapT = THREE.RepeatWrapping;
  const wallMat = new THREE.MeshLambertMaterial({
    map: facadeTex, vertexColors: true,
    emissive: 0xffffff, emissiveMap: emiTex, emissiveIntensity: 0,
  });
  // Chaque fenêtre décline la cellule répétée : persiennes, voilages,
  // balcons filants… (render/facade.js ; repris par enhance.js au palier Élevé)
  wallMat.userData.shaderPatch = facadeShaderPatchCity;
  wallMat.userData.shaderPatchKey = 'facade';
  wallMat.onBeforeCompile = facadeShaderPatchCity;
  wallMat.customProgramCacheKey = () => 'facade';
  // ENDUIT DE PRÈS (render/matieres.js, 14/12/2026) : grain et coulures d'un
  // enduit à la chaux photographié, projeté sur le plan de chaque mur ; ni
  // sur les vitres classiques (cellule u 0,27–0,73 / v 0,28–0,88) ni sur le
  // verre des immeubles modernes (facadeGlass, posé par facade.js)
  withMatiere(wallMat, 'enduit', {
    wall: true, size: 3, bump: 0.5, mix: 0.75, chroma: 0.1, far: 55,
    mask: `(1.0 - facadeGlass) * ((vMapUv.x > -0.05 && (vMapUv.x < 2000.0 || vMapUv.x > 4000.0))
      ? 1.0 - 0.9 * step(0.27, fract(vMapUv.x)) * step(fract(vMapUv.x), 0.73) * step(0.28, fract(vMapUv.y)) * step(fract(vMapUv.y), 0.88)
      : 1.0)`,
  });
  ctx.updatables.push(() => {
    wallMat.emissiveIntensity = Math.max(0, (ctx.env?.night ?? 0) * 1.1 - 0.1) * 0.8;
    const hautes = reperes.get(wallMat);
    if (hautes) hautes.emissiveIntensity = wallMat.emissiveIntensity;
  });
  const roofMat = makeFlatRoofMaterial();
  // Pans de toit (zinc à lucarnes / tuiles canal) : voir world/roofs.js
  // relief des tuiles canal par parallaxe (pas au palier Bas : PC limités
  // par les pixels) ; ?noparallaxe pour comparer
  const slopeMat = makeRoofSlopeMaterial(ctx.detail === 'eleve',
    ctx.detail !== 'bas' && !/[?&]noparallaxe/.test(location.search));
  // Corniches : de la géométrie en plus par façade, palier Élevé seulement
  const withCornice = ctx.detail === 'eleve';
  // Devantures séparées, fusionnées dans un unique mesh : la ville prend vie
  // au niveau des yeux sans multiplier les draw calls par immeuble.
  const shopPos = [], shopUv = [];

  // Accumulateurs par tuile spatiale (plus grandes sur la ville complète :
  // moins de draw calls pour une carte 4× plus vaste)
  const TILE = full ? 200 : 80; // 200 m : ~3× moins de draw calls qu'à 120 m, vue d'avion comprise
  const tiles = new Map(); // key -> { wp, wuv, wc, rp, rc }
  const carnet = full ? (ctx.lyonLoin = creerCarnet()) : null, _srgb = new THREE.Color(), srgbDe = (c) => { _srgb.copy(c).convertLinearToSRGB(); return [_srgb.r, _srgb.g, _srgb.b]; };
  // TOURS VISIBLES DE LOIN (24/12/2026, Polo : « on voit que le Crayon, non ?
  // pas les autres tours ? ») : au palier Élevé, les tuiles s'arrêtent à la
  // portée de vue (2 400 m) — depuis Fourvière, la Part-Dieu est à 2,2–2,8 km.
  // Un immeuble de plus de HAUTE m va dans une tuile à part, dessinée jusqu'à
  // HAUTE_VUE, avec la brume allégée des repères (landmarkFog).
  const HAUTE = 85, HAUTE_VUE = 7000;
  const reperes = new Map();
  const enRepere = (m) => {
    let c = reperes.get(m);
    if (!c) {
      c = m.clone();
      c.userData = { ...m.userData }; // clone() perd les fonctions
      if (Object.hasOwn(m, 'onBeforeCompile')) c.userData.shaderPatch ??= m.onBeforeCompile;
      if (Object.hasOwn(m, 'customProgramCacheKey')) c.userData.shaderPatchKey ??= m.customProgramCacheKey();
      landmarkFog(new THREE.Mesh(undefined, c), 0.35);
      reperes.set(m, c);
    }
    return c;
  };
  const tileOf = (x, z, haute = false) => {
    const key = Math.floor(x / TILE) + ',' + Math.floor(z / TILE) + (haute ? ',1' : '');
    let t = tiles.get(key);
    if (!t) {
      t = { wp: [], wuv: [], wc: [], rp: [], rc: [], sp: [], suv: [], sc: [], sa: [], dm: [], ch: [] };
      tiles.set(key, t);
    }
    return t;
  };

  const wallColor = new THREE.Color();
  const roofColor = new THREE.Color();
  const roofProps = []; // superstructures de toit (cheminées, édicules)
  const rooftopCandidates = []; // grands toits plats → rooftop bars
  const acroCol = new THREE.Color(0xc9c3b4); // pierre claire de l'acrotère
  let kept = 0;

  // Vieux Lyon : la bande de ~130 m à l'OUEST de la Saône (rive droite),
  // suivie le long du vrai tracé courbe du fleuve (centerline)
  const saone = [...data.water].sort((a, b) => a.minX - b.minX)[0];
  const inVieuxLyon = (x, z) => {
    if (!full || !saone) return false;
    if (saone.zMin != null && (z < saone.zMin || z > saone.zMax)) return false;
    const cxS = saone.cx ? saone.cx(z) : (saone.minX + saone.maxX) / 2;
    const d = cxS - x; // distance à l'ouest du centre du fleuve
    // 130 m de l'ANCIENNE carte : × K à l'échelle réelle (15/12/2026 — la
    // rue Saint-Jean, à ~150 m du fleuve, en sortait : bureaux de verre bleu
    // derrière le Palais de Justice, façades de la Presqu'île)
    return d > (saone.w ?? 40) * 0.5 - 6 && d < (saone.w ?? 40) * 0.5 + 130 * K;
  };

  // Quartier d'un bâtiment (ville complète) → palette de façades
  const rhoneBand = [...data.water].sort((a, b) => a.minX - b.minX).at(-1);
  const districtTints = (x, z) => {
    if (!full) return WALL_TINTS;
    const xs = saone?.cx ? saone.cx(z) : -500 * K, xr = rhoneBand?.cx ? rhoneBand.cx(z) : 300 * K;
    const hy = ctx.terrainHeight?.(x, z) ?? 0;
    if (x > xr + 20 * K) return RIVE_GAUCHE_TINTS;
    if (x > xs && x < xr) return hy > 5 * KH ? PENTES_TINTS : (z < -560 * K ? PENTES_TINTS : PRESQU_ILE_TINTS);
    return WALL_TINTS;
  };
  // IMMEUBLES MODERNES (11/12/2026, banc photo : le centre commercial de la
  // Part-Dieu sortait en toit de tuiles, la Confluence en façades
  // haussmanniennes). Moderne = classe OSM commerce / bureaux / industrie
  // (`k: 'c'`) hors du centre ancien, grand équipement (`k: 'e'`), année de
  // construction ≥ 1955, tour de plus de 45 m, ou tout immeuble de la
  // Confluence et les grands volumes de la Part-Dieu. Façade de verre et de
  // panneaux (render/facade.js, u décalé de 2048), toit-terrasse gris.
  const RM = K / 2, RH = KH * 0.6; // unités par mètre réel (plan, hauteur)
  const sc0 = data.scale ?? 0.5;
  const [pdX0, pdZ0] = lyonXZ(45.7652, 4.8502, sc0), [pdX1, pdZ1] = lyonXZ(45.7568, 4.8628, sc0);
  const confZ = lyonXZ(45.7418, 4.82, sc0)[1];
  const oldCoreZ = lyonXZ(45.7492, 4.83, sc0)[1]; // Presqu'île au nord de Perrache
  const presquIleAncienne = (x, z) => z < oldCoreZ && x > (saone?.cx ? saone.cx(z) : -500 * K) && x < (rhoneBand?.cx ? rhoneBand.cx(z) : 300 * K);
  const modernOf = (b, x, z, h, fa) => {
    if (!full) return false;
    const xs = saone?.cx ? saone.cx(z) : -500 * K, xr = rhoneBand?.cx ? rhoneBand.cx(z) : 300 * K;
    const between = x > xs && x < xr;
    const realH = h / RH, realA = fa / (RM * RM);
    // Vieux Lyon (secteur sauvegardé) : une date récente y est une
    // restauration, pas un mur-rideau (verre bleu rue Saint-Jean, 15/12/2026)
    if (((b.y || (b.us === 1 ? 0 : b.an)) >= 1955 && !inVieuxLyon(x, z)) || realH > 45) return true;
    if (between && z > confZ) return realA > 120;                // la Confluence
    if (x > pdX0 && x < pdX1 && z > pdZ0 && z < pdZ1 && (realA > 500 || realH > 22)) return true; // Part-Dieu
    const oldCore = (between && z < oldCoreZ) || inVieuxLyon(x, z) || (ctx.terrainHeight?.(x, z) ?? 0) > 5 * KH;
    if (oldCore) return false;
    if (b.k === 'c') return realA > 150;
    if (b.k === 'e') return realA > 1500;
    return false;
  };
  ctx.modernCount = 0;
  const toitsMap = full ? ctx.toitsReels ?? null : null;
  const toitsStats = { trouves: 0, pentes: 0, couleurs: 0 };
  const toitsListe = [];
  const kiosque = full ? kiosques(data.buildings, (b) => b.monument || b.resto || !!toitsMap?.get(cleBatiment(b))) : null;
  ctx.kiosques = kiosque?.size;
  for (let bi = 0; bi < data.buildings.length; bi++) {
    if (bi && bi % 1500 === 0) await ctx.buildPause?.('Les immeubles… ' + Math.round((100 * bi) / data.buildings.length) + ' %', 80);
    const b = data.buildings[bi];
    let h = Math.max(3, b.h);
    // VRAIS TOITS (world/toitsReels.js) : hauteur de façade réelle de la
    // Métropole — aucun rand() n'en dépend, la séquence reste identique
    let tr = toitsMap ? toitsMap.get(cleBatiment(b)) ?? null : null;
    // Tour bâtie APRÈS le relevé des toits de 2018 (Silex², 129 m) : le fichier
    // y mesure le chantier (12 m) — OSM fait foi
    if (tr && b.h >= 60 && tr.h < b.h * 0.5) tr = null;
    if (tr) { h = Math.max(3, tr.h); toitsStats.trouves++; } else if (kiosque?.has(bi)) h = Math.min(h, H_KIOSQUE);
    const pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
    if (pts.length < 3) continue;

    // AABB + zones réservées
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    let cx = 0, cz = 0;
    for (const [x, z] of pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      cx += x; cz += z;
    }
    cx /= pts.length; cz /= pts.length;
    if (reserved.some((r) => (r.contains
      ? r.contains(cx, cz) || pts.some(([x, z]) => r.contains(x, z))
      : maxX > r.minX && minX < r.maxX && maxZ > r.minZ && minZ < r.maxZ))) {
      continue;
    }
    rand = ctx.immeublesRendus?.some((r) => maxX > r.minX && minX < r.maxX && maxZ > r.minZ && minZ < r.maxZ) ? tirageRendus : tirage;
    // Pas de bâtiment sur l'eau ni sur l'avenue de quai. Avec les vrais
    // polygones d'eau (masque), le tracé approché (bande de 14 m) n'est plus
    // consulté : il rasait la première rangée d'immeubles des quais (Vieux
    // Lyon, quai Saint-Antoine) et n'en laissait que les annexes en cubes.
    if (!ctx.waterMask && nearRiver(data.water, cx, cz, 14)) continue;
    // …ni sur l'eau réelle NI À MOINS DE ~4 M de la berge (masque à 4 m) :
    // la chaussée du quai OSM passe entre l'eau et les premières façades.
    if (ctx.waterMask) {
      const D = 4;
      const pres = (eau) => {
        const nearW = (x, z) => eau(x, z) || eau(x + D, z) || eau(x - D, z) || eau(x, z + D) || eau(x, z - D);
        return nearW(cx, cz) || pts.some(([x, z]) => nearW(x, z));
      };
      // Test sur les VRAIS sommets (et le centre), pas les coins de la
      // boîte englobante : celle d'un grand bâtiment en biais (Hôtel-Dieu)
      // débordait sur le fleuve et l'immeuble entier disparaissait, ne
      // laissant que les allées de ses cours.
      // (24/12/2026) immeubles que l'ancien lit trop large effaçait (Saint-Paul, quai
      // Saint-Vincent) : rebâtis, avec leur propre tirage — les autres ne changent pas
      const M = ctx.waterMask;
      if (pres(M.eauOrigine ?? M.isWater)) {
        if (!M.eauOrigine || pres(M.isWater)) continue;
        rand = tirageRendus;
        ctx.immeublesDesQuais = (ctx.immeublesDesQuais ?? 0) + 1;
      }
    }

    // Sens horaire (vu de dessus) pour des normales de murs vers l'extérieur
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i];
      const [x2, z2] = pts[(i + 1) % pts.length];
      area += x1 * z2 - x2 * z1;
    }
    if (area > 0) pts.reverse();
    // Cours intérieures (bâtiments en relation OSM) : anneaux tournés dans
    // l'autre sens, pour que leurs murs regardent la cour
    const holes = (b.holes ?? []).map((arr) => {
      const ring = [];
      for (let i = 0; i + 1 < arr.length; i += 2) ring.push([arr[i], arr[i + 1]]);
      let a2 = 0;
      for (let i = 0; i < ring.length; i++) {
        const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
        a2 += x1 * z2 - x2 * z1;
      }
      if (a2 < 0) ring.reverse();
      return ring;
    }).filter((ring) => ring.length >= 3);
    const rings = [pts, ...holes];

    const tile = tileOf(cx, cz, full && h > HAUTE);
    // Front bâti de Bellecour : les immeubles qui bordent la place adoptent
    // le style uniforme de la vraie place (façades crème alignées ~6 étages,
    // toits de zinc) — l'écrin haussmannien caractéristique.
    const BB = BELLE_RECT;
    const nearBelle = BB && cx > BB.minX - 34 && cx < BB.maxX + 34 &&
      cz > BB.minZ - 34 && cz < BB.maxZ + 34;
    const vieuxLyon = !nearBelle && inVieuxLyon(cx, cz);
    if (nearBelle) {
      if (!tr) h = 19.2 + (hash2(bi) % 3) * 0.5; // quasi uniforme, ~6 étages
      wallColor.set(0xece3cd).offsetHSL(0, 0, (rand() - 0.5) * 0.015);
      roofColor.set(0x6d7585).offsetHSL(0, 0, (rand() - 0.5) * 0.02);
    } else if (vieuxLyon) {
      // Rive droite de la Saône : les façades Renaissance colorées du Vieux
      // Lyon (ocre, rose, safran) — LA carte postale. Chaque branche de ce
      // if consomme EXACTEMENT 2 rand() : la séquence déterministe des
      // bâtiments suivants ne bouge pas.
      wallColor.set(VIEUX_LYON_TINTS[hash2(bi) % VIEUX_LYON_TINTS.length])
        .offsetHSL(0, 0, (rand() - 0.5) * 0.05);
      roofColor.set(0xa8543c).offsetHSL(0, 0, (rand() - 0.5) * 0.05);
    } else {
      const pal = districtTints(cx, cz);
      wallColor.set(pal[hash2(bi) % pal.length])
        .offsetHSL(0, 0, (rand() - 0.5) * 0.06);
      roofColor.set(ROOF_TINTS[hash2(bi * 7 + 3) % ROOF_TINTS.length])
        .offsetHSL(0, 0, (rand() - 0.5) * 0.05);
    }
    // Monument bâti à part (world/monuments.js) : sauté APRÈS les rand() de
    // teinte, la séquence des immeubles suivants reste identique
    if (b.monument && !b.confluence && !b.serre) continue;
    // Lames absurdes : murs, auvents ou abris tagués « building » dans OSM —
    // moins de 1,6 m de large (3 m réels), ou moins de 3 m posés sur une
    // rue. Ils sortaient en tours aveugles d'un mètre plantées sur la
    // chaussée. Même règle : sautés après les rand().
    {
      const w = footprintMinWidth(pts);
      if (w < 1.6 * K || (w < 3 * K && onRoadAt(cx, cz))) continue;
    }
    // Les immeubles remplacés sur les quais consommaient aussi les
    // tirages des édicules de toit. Les faire ici pour les deux chemins.
    const foot = (maxX - minX) * (maxZ - minZ);
    const prop = foot > 55 * K2 && rand() < 0.75;
    const px = prop ? cx + (rand() - 0.5) * (maxX - minX) * 0.4 : 0;
    const pz = prop ? cz + (rand() - 0.5) * (maxZ - minZ) * 0.4 : 0;
    const red = prop && rand() < 0.35;
    if (b.confluence || b.serre || b.verriere) {
      // Même exclusion pour les arbres avant le tirage de leur taille.
      (ctx.emprisesConfluence ??= []).push({ minX, maxX, minZ, maxZ });
      continue;
    }
    // Moderne : teintes choisies par hachage (aucun rand() consommé)
    // pavillons du parc de la Tête d'Or (teteDor.js marquerSerres) : bas,
    // pierre, ocre ou brique (hachage), fenêtres et toit de tuiles ou de zinc
    // (16/12/2026 — c'étaient de longues boîtes d'enduit aveugles, jusque sur
    // la grande île du lac)
    if (b.parc) { if (!tr) h = Math.min(h, 4.8 * RH); wallColor.set(PARC_TINTS[hash2(bi * 29 + 3) % PARC_TINTS.length]); }
    // RÉSIDENCE D'APRÈS-GUERRE (immeubles.js) : loggias, volets roulants, enduit ; sinon l'ancien classement
    const resid = full && !b.parc && !nearBelle && !b.auvent ? residence(b, h / RH, inVieuxLyon(cx, cz), presquIleAncienne(cx, cz)) : 0;
    const modern = resid > 0 || (!b.parc && !nearBelle && modernOf(b, cx, cz, h, Math.abs(area)));
    const EM = full ? hauteurEtage(b, h) : FLOOR_M; // hauteur d'étage visée
    if (resid) { ctx.residences = (ctx.residences ?? 0) + 1; const T = TEINTES_RESIDENCE[resid]; wallColor.set(T[hash2(bi * 19 + 7) % T.length]); }
    else if (!modern && b.mur === 4 && !b.parc && !nearBelle) wallColor.set(BRIQUES[hash2(bi * 19 + 7) % BRIQUES.length]);
    else if (modern) {
      ctx.modernCount++;
      const hm = hash2(bi * 19 + 7);
      wallColor.set(hm % 100 < 12 ? MODERN_ACCENTS[hm % MODERN_ACCENTS.length] : MODERN_TINTS[hm % MODERN_TINTS.length]);
    }

    // Sur la ville complète, le bâtiment est posé sur le terrain (pentes de
    // la Croix-Rousse, flanc de Fourvière) avec une jupe enterrée de 2 m
    const yBase = full ? Math.max(0, ctx.terrainHeight?.(cx, cz) ?? 0) : 0;
    // Jupe enterrée jusque sous le coin le plus BAS de l'empreinte : sur les
    // pentes de Fourvière, 2 m sous le centre laissaient des coins en l'air
    let yLow = yBase;
    // Sol au pied de chaque sommet (contour et cours) : sert aussi au pied de
    // chaque mur, plus bas
    const ringH = full ? rings.map((r) => r.map(([x, z]) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0))) : null;
    if (full) for (const hh of ringH[0]) yLow = Math.min(yLow, hh);
    const y0 = full ? yLow - 2 : 0;
    const y1 = yBase + h;

    // Balcons filants EN VOLUME (world/balcons.js) : sens du contour pour la
    // normale extérieure, graine de la teinte comme render/facade.js
    let balSide = 0, balF = 0, balF2 = 0;
    if (full && !modern && !b.parc) {
      let a2 = 0;
      for (let k = 0; k < pts.length; k++) {
        const [xa, za] = pts[k], [xb, zb] = pts[(k + 1) % pts.length];
        a2 += xa * zb - xb * za;
      }
      balSide = a2 > 0 ? 1 : -1;
      [balF, balF2] = balconSeeds(wallColor);
    }
    // IMMEUBLE 1900 D'ANGLE (16/12/2026, photo de Polo à Villeurbanne) :
    // rotonde à l'angle de rue, qui dépasse le toit en tambour coiffé d'un
    // dôme (world/rotondes.js), balcons de fer forgé qui en font le tour,
    // toit mansardé de zinc. Le fût de la rotonde est un mur de PLUS dans la
    // tuile (même façade : fenêtres, lumières, enduit). Choix par hachage :
    // aucun rand() consommé.
    const rotonde = balSide && !vieuxLyon && !nearBelle && !b.auvent && !b.pilotis ? angleRotonde(pts, balSide, h, onRoadAt, ctx) : null;
    if (rotonde) {
      const { x: rx, z: rz, R } = rotonde;
      // sol devant l'angle (piedMurs.js : jamais enterrée côté amont)
      const wB = Math.min(y1 - FLOOR_M, solDevant(rx + rotonde.bx * (R + 0.6), rz + rotonde.bz * (R + 0.6)));
      const yT = y1 + ROT_TAMBOUR; // le tambour dépasse la corniche d'un étage
      const N = 18, circ = 2 * Math.PI * R;
      const cells = Math.max(3, Math.round(circ / FLOOR_M));
      const vTop = Math.max(1, Math.round((yT - wB) / EM));
      const vBot = -(wB - y0) / ((yT - wB) / vTop);
      const u0 = 12288 + (hash2(bi * 41 + 9) % 64); // façade classique, grille continue sur le tour
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2, b2 = ((k + 1) / N) * Math.PI * 2;
        const xa = rx + Math.cos(a) * R, za = rz + Math.sin(a) * R;
        const xb = rx + Math.cos(b2) * R, zb = rz + Math.sin(b2) * R;
        // faces vers l'extérieur : sens du contour selon balSide
        const [p1x, p1z, p2x, p2z] = balSide > 0 ? [xa, za, xb, zb] : [xb, zb, xa, za];
        const ua = u0 + (cells * k) / N, ub = u0 + (cells * (k + 1)) / N;
        const [q1, q2] = balSide > 0 ? [ua, ub] : [ub, ua];
        tile.wp.push(p1x, y0, p1z, p2x, y0, p2z, p2x, yT, p2z, p1x, y0, p1z, p2x, yT, p2z, p1x, yT, p1z);
        tile.wuv.push(q1, vBot, q2, vBot, q2, vTop, q1, vBot, q2, vTop, q1, vTop);
        for (let j = 0; j < 6; j++) tile.wc.push(wallColor.r, wallColor.g, wallColor.b);
        (ctx.wallFlat ??= []).push(p1x, p1z, p2x, p2z, y0, yT);
        // le fût dépasse des deux façades : un obstacle, au vrai tracé
        if (k % 2 === 0) {
          const xd = rx + Math.cos(((k + 2) / N) * Math.PI * 2) * R, zd = rz + Math.sin(((k + 2) / N) * Math.PI * 2) * R;
          ctx.colliders.push({
            minX: Math.min(xa, xd) - 0.25, maxX: Math.max(xa, xd) + 0.25, minY: y0, maxY: yT,
            minZ: Math.min(za, zd) - 0.25, maxZ: Math.max(za, zd) + 0.25, seg: [xa, za, xd, zd],
          });
        }
      }
      (ctx.rotondes ??= []).push({ x: rx, z: rz, R, bx: rotonde.bx, bz: rotonde.bz, yBase: wB, y1, yT, floors: Math.round((y1 - wB) / EM), tint: wallColor.getHex() });
    }
    // BOUCHON DES GONES : rez-de-chaussée bâti à part (restoBouchon.js), étages comptés depuis son sol
    const solResto = b.resto ? solBouchon(ctx.terrainHeight) : 0;
    const etageR = b.resto ? (y1 - solResto) / Math.max(1, Math.round((y1 - solResto) / EM)) : 0;
    if (b.resto) ctx.bouchonResto = { pts, sol: solResto, haut: solResto + etageR };
    // ATELIER DE CANUT : même principe, sous un plafond de 4 m (canutAtelier.js)
    const solC = b.canut ? solCanut(ctx.terrainHeight) : 0, nC = b.canut ? Math.max(1, Math.round((y1 - solC - HAUT_CANUT) / EM)) : 0;
    if (b.canut) ctx.canutRdc = { pts, sol: solC, haut: solC + HAUT_CANUT, teinte: wallColor.getHex() };
    const rdc = b.resto || b.canut; // rez-de-chaussée bâti ailleurs
    const solRdc = b.resto ? solResto : solC + HAUT_CANUT - (nC && (y1 - solC - HAUT_CANUT) / nC);
    // HALLE OUVERTE / IMMEUBLE SUR PILOTIS (passages.js) : murs seulement
    // au-dessus de `yMurBas` — bandeau de 1,2 m sous le toit d'une halle,
    // étages au-dessus d'un rez-de-chaussée ouvert de 4,8 m sur une rue
    const yMurBas = b.auvent ? y1 - 1.2 : b.pilotis ? Math.min(y1 - 3, yBase + b.pilotis) : b.resto ? ctx.bouchonResto.haut : b.canut ? ctx.canutRdc.haut : y0;
    // Murs (contour + cours)
    for (let ri = 0; ri < rings.length; ri++) for (let i = 0; i < rings[ri].length; i++) {
      const ring = rings[ri];
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) continue;
      const nu = !!b.nu && ring === pts && Math.hypot((x1 + x2 - b.nu[0] - b.nu[2]) / 2, (z1 + z2 - b.nu[1] - b.nu[3]) / 2) < 0.4; // façade posée devant (saintPaul.js)
      if (nu) ctx.saintPaul.maison.haut = y1;
      if (b.auvent || b.pilotis) {
        const vT = b.auvent ? -0.6 : 1 + Math.max(1, Math.round((y1 - yMurBas) / EM));
        const [ua, ub] = b.auvent ? [-0.9, -0.6] : [0, Math.max(1, Math.round(len / FLOOR_M))];
        tile.wp.push(
          x1, yMurBas, z1, x2, yMurBas, z2, x2, y1, z2,
          x1, yMurBas, z1, x2, y1, z2, x1, y1, z1
        );
        tile.wuv.push(ua, b.auvent ? -0.9 : 1, ub, b.auvent ? -0.9 : 1, ub, vT, ua, b.auvent ? -0.9 : 1, ub, vT, ua, vT);
        for (let k = 0; k < 6; k++) tile.wc.push(wallColor.r, wallColor.g, wallColor.b);
        (ctx.wallFlat ??= []).push(x1, z1, x2, z2, yMurBas, y1);
        continue;
      }
      // PIED DU MUR (15/12/2026) : le rez-de-chaussée se pose sur le sol au
      // bas de CE mur, pas au centre de l'emprise. En pente (rue Saint-Jean,
      // pentes de la Croix-Rousse), le centre est plus haut que la rue : le
      // rez-de-chaussée et les vitrines flottaient sur une marche de béton
      // de 0,5 à 4 m (8 % des façades). On ne fait que DESCENDRE (jamais
      // sous la jupe) : un tablier de pont voisin ne remonte rien.
      const wBas = rdc ? solRdc : full ? Math.min(yBase, Math.max(yLow, Math.min(ringH[ri][i], ringH[ri][(i + 1) % ring.length]))) : yBase;
      // Nombres ENTIERS de fenêtres : plus jamais de dernier étage coupé
      // (la cellule s'étire légèrement au lieu d'être tronquée)
      // Étages comptés DEPUIS LE TROTTOIR (yBase), pas depuis le bas de la
      // jupe enterrée : le rez-de-chaussée (rangée v ∈ [0;1[) est au niveau
      // de la rue — portes cochères et fenêtres basses (render/facade.js)
      // au lieu de fenêtres d'étage à moitié sous terre
      // Mur trop étroit pour une fenêtre, ou tout petit édicule : pierre
      // pleine (u < 0 = « mur aveugle » pour le shader)
      // (11/12/2026, banc photo : le Palais Saint-Pierre et d'autres longues
      // façades étaient des murs aveugles — OSM les découpe en bandes minces
      // dont l'emprise passait sous les 20 m² ; un mur long garde ses fenêtres)
      const small = (maxX - minX) * (maxZ - minZ) < 20 * K2 && len < 6 * K;
      // Contour DÉTAILLÉ (Palais Saint-Pierre : 163 sommets, un par pilastre
      // ou ressaut, 11/12/2026) : ses tronçons courts étaient tous aveugles —
      // une façade de 100 m sans une fenêtre. Ils prennent maintenant une
      // grille de fenêtres CONTINUE le long de leur direction (u = projection
      // de la position sur l'axe du mur, décalée pour rester positive) : des
      // tronçons alignés se raccordent fenêtre à fenêtre. Les retours de
      // pilastre (< 0,9 m) restent en pierre pleine.
      const proj = !modern && !small && len < 2.2 * K && len >= 0.9 * K && ring.length > 16;
      const blind = !proj && (len < (modern ? 1.6 : 2.2) * K || small || nu);
      let u0 = blind ? -0.9 : resid ? RESIDENCE_U[resid] : modern ? 2048 : 0;
      let u = blind ? -0.6 : u0 + Math.max(1, Math.round(len / FLOOR_M));
      if (proj) {
        const ax = (x2 - x1) / len, az = (z2 - z1) / len;
        // 8192 (et pas 4096) : la projection est NÉGATIVE à l'ouest et au nord
        // de Bellecour ; 4096 − 120 tombait dans ]2000 ; 4000[ = façade MODERNE
        // de render/facade.js (verre bleu et bardage rue Saint-Jean, 14/12/2026)
        u0 = 8192 + (x1 * ax + z1 * az) / FLOOR_M;
        u = u0 + len / FLOOR_M;
      }
      // RUE EN PENTE (23/12/2026, piedMurs.js) : les étages de niveau comptés
      // depuis le bout HAUT du trottoir (`wBase`), le rez-de-chaussée descendu
      // travée par travée. Murs aveugles, bouchon et atelier de canut : comme avant.
      const travees = proj ? 1 : u - u0;
      const releve = ctx.tunnelFv && !b.auvent && !rdc ? relever(ctx.tunnelFv, x1, z1, x2, z2, wBas - 0.5) : 0; // (au-dessus d'une bouche du tunnel de Fourvière)
      if (releve) (ctx.tunnelFv.socles ??= []).push([x1, z1, x2, z2, y0, releve]);
      // VRAIS COMMERCES (commerces.js) : ceux relevés sur CE mur ; sans le fichier, l'ancien tirage
      const vrais = !releve && ring === pts && full && !nu && !rdc ? ctx.commerces?.murDe(x1, z1, x2, z2) ?? null : null;
      const boutiques = ctx.commerces ? !!vrais : !releve && ring === pts && full && !b.canut && !nu && h > 7 * KH && len > 4 * K && hash2(bi * 37 + i * 11) % 100 < 48; // devantures, plus bas
      const entree = vrais?.mur.entree ?? null; // boutique où l'on entre (boutiques.js) : le mur s'ouvre
      const troue = ctx.commerces?.trousDe(x1, z1, x2, z2) ?? null;
      const px = -(z2 - z1) / len * 0.6, pz = (x2 - x1) / len * 0.6; // 60 cm devant le mur (contour comme cours)
      const P = full && !blind && !rdc && !releve ? profilMur((t) => solDevant(x1 + (x2 - x1) * t + px, z1 + (z2 - z1) * t + pz), travees, y1, EM) : null;
      const wBase = P ? P.haut : releve || wBas;
      const vTop = P ? P.vTop : b.canut ? nC + 1 : (releve ? 1 : 0) + Math.max(1, Math.round((y1 - wBase) / EM));
      const vBot = rdc || releve ? 1 : -(wBase - y0) / ((y1 - wBase) / vTop), yPied = rdc ? yMurBas : releve || y0;
      const piedA = P && !P.plat ? P.g[0] : wBase, piedB = P && !P.plat ? P.g[travees - 1] : wBase;
      if (full && !blind && ring === pts && !rdc)
        fenetresQuai(ctx, x1, z1, x2 - x1, z2 - z1, len, cx, cz, wBase, y1 - wBase, u0, u - u0, vTop, wallColor);
      const panneau = (ta, tb, ya, yb, ua, ub, va, vb) => {
        if (troue && decouper(troue, panneau, ta, tb, ya, yb, ua, ub, va, vb)) return;
        const xa = x1 + (x2 - x1) * ta, za = z1 + (z2 - z1) * ta, xb = tb === 1 ? x2 : x1 + (x2 - x1) * tb, zb = tb === 1 ? z2 : z1 + (z2 - z1) * tb;
        tile.wp.push(xa, ya, za, xb, ya, zb, xb, yb, zb, xa, ya, za, xb, yb, zb, xa, yb, za);
        tile.wuv.push(ua, va, ub, va, ub, vb, ua, va, ub, vb, ua, vb);
        for (let k = 0; k < 6; k++) tile.wc.push(wallColor.r, wallColor.g, wallColor.b);
        compte.panneaux++;
      };
      compte.murs++;
      if (P) panneauxMur(P, travees, y0, y1, u0, u, panneau, boutiques && !vrais?.pris.includes(null));
      else panneau(0, 1, yPied, y1, u0, u, vBot, vTop);
      if (balSide && !blind && ring === pts && balF > 0.35 && len > 0.8) {
        const fh = (y1 - wBase) / vTop;
        const nx = (balSide * (z2 - z1)) / len, nz = (-balSide * (x2 - x1)) / len;
        for (const fl of [2, 5]) {
          if (fl >= vTop - 0.5 || (fl === 5 && !(balF2 > 0.4))) continue;
          (ctx.balcons ??= []).push(x1, z1, x2, z2, wBase + (fl + 0.1) * fh, nx, nz, wallColor.r, wallColor.g, wallColor.b);
        }
      }
      // corniche moulurée et cordon du rez-de-chaussée en volume (balcons.js)
      if (balSide && !blind && ring === pts && len > 0.8 && y1 - wBase > 6) {
        const fh = (y1 - wBase) / vTop;
        const nx = (balSide * (z2 - z1)) / len, nz = (-balSide * (x2 - x1)) / len;
        const C = ctx.corniches ??= [];
        C.push(x1, z1, x2, z2, y1, nx, nz, wallColor.r, wallColor.g, wallColor.b, 0);
        if (vTop >= 3) C.push(x1, z1, x2, z2, wBase + fh, nx, nz, wallColor.r, wallColor.g, wallColor.b, 1);
      }
      // jardinières, descentes d'eau et portes (fenetres.js) : 16 valeurs par mur
      if (balSide && !blind && ring === pts && len > 0.8 && y1 - wBase > 4.5 && !rdc && !releve) {
        const nx = (balSide * (z2 - z1)) / len, nz = (-balSide * (x2 - x1)) / len;
        (ctx.murDecor ??= []).push(x1, z1, x2, z2, wBase, y1, vTop, nx, nz, ringH[ri][i], ringH[ri][(i + 1) % ring.length],
          proj ? u0 : -1, wallColor.r, wallColor.g, wallColor.b, P && !P.plat ? (ctx.murPieds ??= []).length : -1);
        if (P && !P.plat) for (let k = 0; k < travees; k++) ctx.murPieds.push(P.g[k], P.h[k]); // seuils des portes cochères
      }

      // Tous les murs, à plat (x1, z1, x2, z2, bas, haut) : les impacts de
      // balles se recalent dessus (main.js `snapToWall`)
      const mordu = (f) => { for (const [ta, tb, ya, yb] of troue ? morceaux(troue, yPied, y1) : [[0, 1, yPied, y1]]) f(ta ? x1 + (x2 - x1) * ta : x1, ta ? z1 + (z2 - z1) * ta : z1, tb < 1 ? x1 + (x2 - x1) * tb : x2, tb < 1 ? z1 + (z2 - z1) * tb : z2, ya, yb); }; // (sans l'ouverture d'une boutique)
      mordu((...m) => (ctx.wallFlat ??= []).push(...m));
      // Murs extérieurs : supports des plaques de rue (streetsigns.js)
      if (ring === pts && len > 2.5 * K && h > 5 * KH) (ctx.wallSegs ??= []).push([x1, z1, x2, z2, piedA, cx, cz, piedB]);

      // Façade candidate pour la Fresque des Lyonnais (voir buildMurPeint)
      const FT = ctx.fresqueTarget;
      if (FT && ring === pts && len >= 8 * K && h > 7 * KH) {
        const dist = Math.hypot((x1 + x2) / 2 - FT.x, (z1 + z2) / 2 - FT.z);
        const score = len - dist * 0.35;
        if (dist < 30 * K && (!ctx.fresqueWall || score > ctx.fresqueWall.score)) {
          ctx.fresqueWall = { x1, z1, x2, z2, len, yBase: wBas, h: y1 - wBas, score };
        }
      }

      for (const T of ctx.murTargets ?? []) {
        if (ring !== pts || len < 10 * K || h < 8 * KH) continue;
        const dist = Math.hypot((x1 + x2) / 2 - T.x, (z1 + z2) / 2 - T.z);
        // candidats : le choix final (façade dégagée sur une rue) se fait
        // dans buildMursPeints, quand toutes les façades sont connues
        if (dist < 45 * K) ((ctx.murCands ??= {})[T.id] ??= []).push({ x1, z1, x2, z2, len, yBase: wBas, h: y1 - wBas, dist });
      }

      // Rez-de-chaussée actif sur une partie déterministe des façades : baie,
      // porte, enseigne et store. Le polygonOffset du matériau évite tout
      // scintillement avec le mur existant.
      if (boutiques) {
        const units = vrais ? vrais.n : Math.max(1, Math.round(len / (4.5 * Math.sqrt(K)))); // ~6,4 m par boutique à 1:1
        // Un quad par module : chacun son commerce (case de l'atlas)
        for (let k = 0; k < units; k++) {
          if (vrais && !vrais.pris[k]) continue;
          const ouvert = !!entree && k === (vrais.inverse ? units - 1 - entree.k : entree.k);
          const ta = k / units, tb = (k + 1) / units;
          const ax = x1 + (x2 - x1) * ta, az = z1 + (z2 - z1) * ta;
          const bx = x1 + (x2 - x1) * tb, bz = z1 + (z2 - z1) * tb;
          // seuil de CETTE boutique : son trottoir, un peu relevé vers l'amont
          let seuil = wBase;
          if (P && !P.plat) {
            const S = (t) => solDevant(x1 + (x2 - x1) * t + px, z1 + (z2 - z1) * t + pz), e = (tb - ta) * 0.1;
            const m = S((ta + tb) / 2);
            seuil = Math.min(y1 - 3.3, Math.max(m, Math.min(m + 0.22, Math.max(S(ta + e), S(tb - e)) - 0.35)));
          }
          const ys0 = seuil + 0.08;
          const ys1 = Math.min(seuil + 3.15, y1 - 0.15);
          const shop = vrais ? RANGS.indexOf(vrais.pris[k]) : hash2(bi * 131 + i * 17 + k * 7) % 8;
          if (!ouvert) shopPos.push(
            ax, ys0, az, bx, ys0, bz, bx, ys1, bz,
            ax, ys0, az, bx, ys1, bz, ax, ys1, az
          );
          const [u0, u1, v0, v1] = shopCellUv(shop);
          // Café ou bouchon : candidat à une terrasse (voir terraces.js)
          if (SHOPS[shop].terrasse) {
            const mx = (ax + bx) / 2, mz = (az + bz) / 2;
            let nx = -(bz - az), nz = bx - ax;
            const nl = Math.hypot(nx, nz) || 1;
            nx /= nl; nz /= nl;
            if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
            (ctx.terraceSpots ??= []).push({ x: mx, z: mz, nx, nz });
          }
          if (!ouvert) shopUv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
          // pas de porte (world/devantures.js) : chaque commerce, sa normale
          if (full) {
            const mx = (ax + bx) / 2, mz = (az + bz) / 2;
            let nx = -(bz - az), nz = bx - ax;
            const nl = Math.hypot(nx, nz) || 1;
            nx /= nl; nz /= nl;
            if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
            (ctx.shopFronts ??= []).push({ x: mx, z: mz, nx, nz, y: seuil, w: Math.hypot(bx - ax, bz - az), kind: SHOPS[shop].kind, wall: [x1, z1, x2, z2], ouvert });
          }
          // Volumes de la devanture (world/devantures plus bas) : store
          // banne sur ~1 commerce sur 3, enseigne en drapeau sur ~1 sur 5.
          // Choix par hash : aucun rand() consommé
          const hh = hash2(bi * 71 + i * 29 + k * 13);
          if (!ouvert && (hh % 3 === 0 || hh % 5 === 0)) {
            const mx = (ax + bx) / 2, mz = (az + bz) / 2;
            let nx = -(bz - az), nz = bx - ax;
            const nl = Math.hypot(nx, nz) || 1;
            nx /= nl; nz /= nl;
            if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
            (ctx.shopVolumes ??= []).push({
              x: mx, z: mz, nx, nz, y: seuil, w: Math.hypot(bx - ax, bz - az),
              shop, awning: hh % 3 === 0, flag: hh % 5 === 0, wall: [x1, z1, x2, z2],
            });
          }
        }
      }
    }

    // Toiture (world/roofs.js) : mansarde de zinc à lucarnes autour de
    // Bellecour et sur les toits gris, tuiles canal à faible pente ailleurs
    // (Vieux Lyon compris), toit-terrasse pour les tours, les petits
    // volumes et une part déterministe des immeubles. Choix par hash :
    // aucun rand() consommé, la séquence des bâtiments suivants est intacte.
    const footA = (maxX - minX) * (maxZ - minZ);
    const zincTint = nearBelle ||
      (!vieuxLyon && [4, 5].includes(hash2(bi * 7 + 3) % ROOF_TINTS.length));
    // Toit réel en pente (squelette de l'îlot, world/toitsReels.js) : ni
    // halle, ni rotonde (sa mansarde à dôme), ni immeuble moderne
    const reel = !!(tr && tr.pente && (!modern || resid) && !b.auvent && !rotonde);
    // couleur relevée sur l'orthophoto 2023 : elle dit aussi zinc / ardoise
    // (gris ou bleuté peu saturé) ou tuiles (terre cuite)
    const photo = tr?.rgb && !b.auvent ? couleurPhoto(tr.rgb) : null;
    const roofKind = b.auvent ? 'plat' : rotonde ? 'zinc' // mansarde de zinc à lucarnes, comme en 1900
      : reel ? ((photo ? photo.zinc : zincTint) ? 'zinc' : 'tuile')
      : tr && !b.parc ? 'plat'
      : b.parc ? (footA < 30 * K2 ? 'plat' : footA < 2600 ? 'tuile' : 'zinc')
      : (modern || b.rf || h > 34 * KH || h < 5 * KH || footA < 30 * K2 || (!nearBelle && hash2(bi * 13 + 5) % 100 < 26))
      ? 'plat' : zincTint ? 'zinc' : 'tuile';
    // Toit-terrasse : gravier ou membrane GRIS (il reprenait la teinte des
    // tuiles : grands aplats rouges sur la Part-Dieu, les gares, les écoles).
    // Les îlots anciens à cours (holes) gardent leur couverture de tuiles vue de haut.
    if (roofKind === 'plat' && (!holes.length || modern)) roofColor.set(FLAT_TINTS[hash2(bi * 23 + 11) % FLAT_TINTS.length]);
    if (b.auvent) roofColor.set(0xa3abb0); // couverture métallique / verrière de la halle
    if (photo) { roofColor.copy(photo.couleur); toitsStats.couleurs++; }
    // la même, réduite à des pavés, pour quand sa tuile n'est plus dessinée (lyonLoin.js)
    if (carnet && h <= HAUTE) carnet.noter(cx, cz, pts, holes, yBase, y1 - yBase, (modern ? 2 : 0) + (roofKind === 'plat' ? 0 : 4), srgbDe(roofColor), srgbDe(wallColor));
    if (reel) {
      // corniche simple (Élevé) sans toit, puis les pans réels
      addRoof(tile, pts.map(([x, z]) => [x, z]), y1, { kind: 'aucun', stoneColor: acroCol, cornice: withCornice && h > 7 * KH && footA > 40 * K2 });
      toitsStats.pentes++;
    }
    const roof = reel
      ? toitReel(tile, tr, rings, y1, { roofColor, wallColor, zinc: roofKind === 'zinc', aretes: ctx.aretesToits })
      : holes.length
      ? flatRoofWithHoles(tile, pts, holes, y1, roofColor)
      : addRoof(tile, pts.map(([x, z]) => [x, z]), y1, {
        kind: roofKind, roofColor, stoneColor: acroCol,
        cornice: withCornice && !modern && h > 7 * KH && footA > 40 * K2,
        dormers: withCornice ? tile.dm : null, // lucarnes en volume (Élevé)
      });

    // Acrotère (rebord de toit en pierre) sur les toits-terrasses : rendu
    // dans le mesh de toit (couleur unie). Réaliste + repère de bord.
    if (!roof.inset && !roof.reel && footA > 50 * K2 && h > 7 * KH) {
      const ah = 0.75;
      for (const ring of rings) for (let i = 0; i < ring.length; i++) {
        const [x1, z1] = ring[i];
        const [x2, z2] = ring[(i + 1) % ring.length];
        if (Math.hypot(x2 - x1, z2 - z1) < 0.05) continue;
        tile.rp.push(
          x1, y1, z1, x2, y1, z2, x2, y1 + ah, z2,
          x1, y1, z1, x2, y1 + ah, z2, x1, y1 + ah, z1
        );
        for (let k = 0; k < 6; k++) tile.rc.push(acroCol.r, acroCol.g, acroCol.b);
      }
    }

    if (b.auvent || b.pilotis) poteauxEtSousFace(ctx, tile, b, rings, y0, yMurBas, wallColor);

    // Collision : boîtes fines LE LONG DE CHAQUE MUR (découpé en tronçons de
    // 4 m) au lieu de la boîte englobante du bâtiment — les rues diagonales
    // entre les immeubles ne sont plus barrées par des murs invisibles.
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) continue;
      const perce = ctx.commerces?.trousDe(x1, z1, x2, z2); // (l'ouverture d'une boutique, boutiquesPlan.js)
      if (perce) { for (const [ta, tb, ya, yb] of morceaux(perce, yMurBas, y1)) ctx.colliders.pushMur(x1 + (x2 - x1) * ta, z1 + (z2 - z1) * ta, x1 + (x2 - x1) * tb, z1 + (z2 - z1) * tb, ya, yb); continue; }
      ctx.colliders.pushMur(x1, z1, x2, z2, (ctx.tunnelFv?.socles && ctx.tunnelFv.socles.find((s) => s[0] === x1 && s[1] === z1 && s[2] === x2 && s[3] === z2)?.[5]) || yMurBas, y1); // (grid.js : à plat, la boîte se fabrique quand on approche)
    }

    // Plateforme de toit : on peut marcher / atterrir dessus (jetpack).
    // Fine (0,7 m) juste sous le toit — les murs gèrent les côtés.
    // Avec des cours : une plateforme par triangle du toit, pour ne pas
    // couvrir la cour d'un sol invisible.
    if (roof.reel) {
      // toit en pente : le sol praticable vient de la surface des pans
      // (toitsPraticables) ; plateforme à la gouttière sans cour seulement
      toitsListe.push({ rec: tr, y1 });
      if (!holes.length) ctx.colliders.push({ minX, maxX, minZ, maxZ, minY: y1 - 0.7, maxY: y1, poly: pts });
      // souches de cheminée sur le faîtage (sommets les plus hauts, hachage)
      if (h > 7 * KH) {
        let ym = 0;
        for (const v of tr.y) ym = Math.max(ym, v);
        const n = ctx.detail === 'eleve' ? 3 : ctx.detail === 'moyen' ? 2 : 1;
        const cand = [];
        for (let k = 0; k < tr.y.length; k++) if (tr.y[k] > ym * 0.92 && ym > 0.6) cand.push(k);
        for (let k = 0; k < n && cand.length; k++) {
          const vi = cand[hash2(bi * 53 + k * 19) % cand.length];
          if (k > 0 && hash2(bi * 7 + k) % 3 === 0) continue;
          const [p0, p1] = [pts[0], pts[1 % pts.length]];
          tile.ch.push([tr.x[vi], y1 + tr.y[vi] - 0.25, tr.z[vi], Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]),
            1 + (hash2(bi + k * 31) % 3) * 0.15, wallColor.getHex()]);
        }
      }
    } else if (holes.length) {
      for (const [ax, az, bx, bz, qx, qz] of roof.tris) {
        ctx.colliders.push({
          minX: Math.min(ax, bx, qx), maxX: Math.max(ax, bx, qx),
          minZ: Math.min(az, bz, qz), maxZ: Math.max(az, bz, qz),
          minY: y1 - 0.7, maxY: y1,
        });
      }
    } else {
      // Immeuble en biais ou en L : sa boîte englobante déborde sur la rue
      // voisine — sur les pentes, le toit d'un immeuble d'en bas arrive à
      // hauteur de la rue d'en haut et devenait un MUR INVISIBLE. La vraie
      // emprise (`poly`, player/colShape.js) ne sert alors qu'à se poser.
      let area = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
      const fill = Math.abs(area / 2) / Math.max(1e-6, (maxX - minX) * (maxZ - minZ));
      ctx.colliders.push({
        minX, maxX, minZ, maxZ,
        minY: y1 - 0.7, maxY: y1,
        ...(fill < 0.9 ? { poly: pts } : {}),
      });
    }
    // Toit en pente : on se pose aussi sur le terrasson
    if (roof.inset) {
      let ix0 = Infinity, ix1 = -Infinity, iz0 = Infinity, iz1 = -Infinity;
      for (const [x, z] of roof.inset) {
        ix0 = Math.min(ix0, x); ix1 = Math.max(ix1, x);
        iz0 = Math.min(iz0, z); iz1 = Math.max(iz1, z);
      }
      ctx.colliders.push({ minX: ix0, maxX: ix1, minZ: iz0, maxZ: iz1, minY: roof.yTop - 0.7, maxY: roof.yTop });
    }

    // Souches de cheminée sur les toits en pente, aux angles du terrasson
    // (murs mitoyens) — choisies par hash, aucun rand() consommé
    if (roof.inset && h > 7 * KH) {
      const ins = roof.inset;
      let icx = 0, icz = 0;
      for (const [x, z] of ins) { icx += x; icz += z; }
      icx /= ins.length; icz /= ins.length;
      const n = ctx.detail === 'eleve' ? 3 : ctx.detail === 'moyen' ? 2 : 1;
      const used = new Set();
      for (let k = 0; k < n; k++) {
        const vi = hash2(bi * 53 + k * 19) % ins.length;
        if (used.has(vi) || (k > 0 && hash2(bi * 7 + k) % 3 === 0)) continue;
        used.add(vi);
        const [vx, vz] = ins[vi];
        const dx = icx - vx, dz = icz - vz, dl = Math.hypot(dx, dz);
        if (dl < 1.6) continue;
        const [wx, wz] = ins[(vi + 1) % ins.length];
        tile.ch.push([vx + (dx / dl) * 0.8, roof.yTop - 0.1, vz + (dz / dl) * 0.8,
          Math.atan2(-(wz - vz), wx - vx), 1 + (hash2(bi + k * 31) % 3) * 0.15, wallColor.getHex()]);
      }
    }

    // Superstructures : cheminées / édicules d'ascenseur sur les grands toits
    if (prop && !b.parc) {
      const s = Math.min(3.2, 1.1 + foot / 500);
      // emprise en L ou en U : le point tiré peut tomber HORS du toit — la
      // cage d'escalier flottait au-dessus de la rue (Part-Dieu, 11/12/2026)
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i], [xj, zj] = pts[j];
        if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside) {
        roofProps.push({
          x: px, z: pz, y: roof.reel ? y1 + (hauteurToit(tr, px, pz) ?? 0) : roof.yTop, s, red,
          // toit en pente : l'édicule traversait le brisis ; on n'y garde que
          // la souche de cheminée (aucun rand() de plus consommé)
          sloped: !!roof.inset || !!roof.reel,
        });
      }
    }

    // Candidat rooftop bar : grand toit plat, accessible et assez rectangulaire
    const realA = Math.abs(area) / 2;
    if (!roof.inset && !roof.reel && !holes.length && foot > 210 * K2 && h >= 12 * KH && h <= 46 * KH && realA / foot > 0.72) {
      rooftopCandidates.push({ cx, cz, y1, w: maxX - minX, d: maxZ - minZ });
    }
    kept += 1;
  }
  if (toitsMap) {
    toitsPraticables(ctx, toitsListe);
    ctx.toitsStats = { ...toitsStats, fichier: toitsMap.size };
    console.info('[toits réels]', ctx.toitsStats);
  }

  // Rooftop bars : on sème quelques terrasses festives sur les grands toits,
  // bien espacées pour ne pas les avoir toutes au même endroit.
  const chosen = [];
  for (const c of rooftopCandidates) {
    if (chosen.length >= 8) break;
    if (chosen.every((o) => Math.hypot(o.cx - c.cx, o.cz - c.cz) > 90 * K)) chosen.push(c);
  }
  ctx.rooftopBars = chosen.map((c) => ({ x: c.cx, z: c.cz, y: c.y1 }));
  for (const c of chosen) {
    const rt = buildRooftopBar(ctx, {
      x: c.cx, z: c.cz, y: c.y1,
      w: Math.min(c.w - 1.5, 22), d: Math.min(c.d - 1.5, 22),
      rand,
    });
    ctx.updatables.push(rt);
  }

  // Pas de cheminée/édicule sous une terrasse rooftop (elle occupe le toit)
  const props = roofProps.filter((p) =>
    !chosen.some((c) => Math.abs(c.cx - p.x) < c.w / 2 && Math.abs(c.cz - p.z) < c.d / 2)
  );
  roofProps.length = 0; rooftopCandidates.length = 0;
  // Superstructures instanciées : 2 draw calls pour tous les toits
  if (props.length) {
    // Édicule de toit-terrasse (cage d'escalier / machinerie d'ascenseur) :
    // corps enduit, dalle de couverture débordante, porte métallique,
    // grille de ventilation et garde-corps tubulaire — au lieu d'un cube
    // gris uni qui, vu d'en haut, faisait des « boîtes bleues » sur la ville
    const ediGeo = (() => {
      const part = (w, h, d, x, y, z, hex) => {
        const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
        g.translate(x, y, z);
        const c = new THREE.Color(hex), n = g.attributes.position.count;
        const a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        g.deleteAttribute('uv');
        return g;
      };
      const parts = [
        part(1, 0.84, 0.62, 0, 0.42, -0.19, 0xcfc6b6),         // corps (enduit)
        part(1.08, 0.06, 0.7, 0, 0.87, -0.19, 0x8e8a82),       // dalle débordante
        part(0.26, 0.56, 0.02, -0.22, 0.28, 0.125, 0x3d4650),  // porte
        part(0.28, 0.1, 0.02, 0.24, 0.62, 0.125, 0x6b7078),    // grille de ventilation
        part(0.95, 0.03, 0.03, 0, 0.42, 0.45, 0x5a5f66),       // garde-corps
        part(0.03, 0.42, 0.03, -0.47, 0.21, 0.45, 0x5a5f66),
        part(0.03, 0.42, 0.03, 0.47, 0.21, 0.45, 0x5a5f66),
        part(0.18, 0.18, 0.18, 0.36, 0.99, -0.34, 0x9a968e),   // ventilation en toiture
      ];
      return mergeGeometries(parts);
    })();
    const edicules = new THREE.InstancedMesh(
      ediGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), props.length
    );
    // (souches de cheminée : même modèle que sur les toits en pente)
    const chimneys = new THREE.InstancedMesh(
      chimneyGeometry(mergeGeometries), new THREE.MeshLambertMaterial({ vertexColors: true, color: 0xe9dcc8 }), props.length
    );
    const m = new THREE.Matrix4();
    const _eq = new THREE.Quaternion(), _eY = new THREE.Vector3(0, 1, 0), _ev = new THREE.Vector3(), _es = new THREE.Vector3();
    let ne = 0, nc = 0;
    for (const p of props) {
      if (p.red || p.sloped) {
        const cs = Math.min(1.5, 0.7 + p.s * 0.3);
        m.makeScale(cs, cs, cs);
        m.setPosition(p.x, p.y, p.z);
        chimneys.setMatrixAt(nc++, m);
      } else {
        // taille plafonnée (≈ 4 × 2,6 m) et orientation par hash
        const e = Math.min(p.s, 2);
        _eq.setFromAxisAngle(_eY, (Math.round(p.x * 3 + p.z * 7) % 4) * Math.PI / 2);
        m.compose(_ev.set(p.x, p.y, p.z), _eq, _es.set(2 * e, 1.3 * e, 2 * e));
        edicules.setMatrixAt(ne++, m);
      }
    }
    edicules.count = ne;
    chimneys.count = nc;
    edicules.instanceMatrix.needsUpdate = true;
    chimneys.instanceMatrix.needsUpdate = true;
    if (ne) { ctx.scene.add(edicules); lodInstances(edicules, { maxD: 500 }); }
    if (nc) { ctx.scene.add(chimneys); lodInstances(chimneys, { maxD: 500 }); }
  }

  // Chaque tuile retient son centre : c'est ce qui permet de ne dessiner que
  // les quartiers à portée de vue (voir plus bas). Sans ça, le Grand Lyon
  // entier part au GPU à chaque frame, où qu'on soit.
  const tileCulling = [];
  const propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  const _Y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color(), _white = new THREE.Color(0xffffff);
  for (const [key, t] of tiles) {
    const [kx, kz, haute] = key.split(',').map(Number);
    const cx = (kx + 0.5) * TILE, cz = (kz + 0.5) * TILE;
    const meshes = [];
    if (t.wp.length > 0) {
      // géométrie compacte (render/compact.js) : 4 sommets par pan de mur,
      // normales et couleurs en 16 bits — même image, ~50 % de mémoire
      const geo = soupGeometry(t.wp, [['uv', t.wuv, 2], ['color', t.wc, 3]]);
      const mesh = new THREE.Mesh(geo, haute ? enRepere(wallMat) : wallMat);
      if (haute) mesh.userData.noCull = true;
      mesh.userData.taggable = true;
      mesh.userData.cityTile = true;
      ctx.taggables.push(mesh);
      ctx.scene.add(mesh);
      meshes.push(mesh);
    }
    if (t.rp.length > 0) {
      const geo = soupGeometry(t.rp, [['color', t.rc, 3]]);
      const mesh = new THREE.Mesh(geo, haute ? enRepere(roofMat) : roofMat);
      if (haute) mesh.userData.noCull = true;
      mesh.userData.cityTile = true;
      ctx.scene.add(mesh);
      meshes.push(mesh);
    }
    if (t.sp.length > 0) {
      const geo = soupGeometry(t.sp, [['uv', t.suv, 2], ['color', t.sc, 3], ['atlas', t.sa, 1]]);
      const mesh = new THREE.Mesh(geo, haute ? enRepere(slopeMat) : slopeMat);
      if (haute) mesh.userData.noCull = true;
      mesh.userData.cityTile = true;
      ctx.scene.add(mesh);
      meshes.push(mesh);
    }
    // Lucarnes et cheminées en volume : une InstancedMesh par tuile (masquée
    // avec elle au loin)
    const inst = (list, geo, mat, tint, name) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, yaw, sc = 1, col], i) => {
        _q.setFromAxisAngle(_Y, yaw);
        _m.compose(_v.set(x, y, z), _q, _s.set(sc, sc, sc));
        im.setMatrixAt(i, _m);
        if (tint) im.setColorAt(i, _c.setHex(col).lerp(_white, 0.35));
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      // pas d'ombre portée : 285 k triangles de lucarnes repassaient dans la
      // carte d'ombre pour des ombres qu'on ne voit pas de la rue
      im.userData.noShadow = true;
      im.userData.cityTile = true;
      im.name = name;
      ctx.scene.add(im);
      props.push(im);
    };
    const props = [];
    inst(t.dm, dormerGeometry(mergeGeometries), propMat, false, 'lucarnes');
    inst(t.ch, chimneyGeometry(mergeGeometries), propMat, true, 'cheminées');
    if (meshes.length || props.length) tileCulling.push({ cx, cz, haute: Boolean(haute), meshes, props, shown: true, propsShown: true });
    if (!haute && meshes.length) carnet?.tuile(cx, cz, true);
  }
  // MÉMOIRE (17/12/2026) : les sommets des tuiles sont maintenant dans les
  // tampons de three. Les fermetures de cette fonction (mises à jour par
  // image, revealBuildingTiles…) gardent tout son contexte en vie : sans ce
  // vidage, ces tableaux JS (8 octets par nombre) restaient en mémoire toute
  // la partie — ~280 Mo de tas au palier Moyen, de quoi faire tuer l'onglet
  // sur un téléphone.
  const nTiles = tiles.size;
  tiles.clear();

  // Masquage par distance : une tuile hors de portée n'est plus dessinée.
  // Marge d'hystérésis pour qu'une tuile pile à la frontière ne clignote pas
  // quand on fait un pas en avant/arrière. Contrôle 4×/s : le coût du test
  // (quelques centaines de distances au carré) est négligeable devant les
  // centaines de draw calls économisés.
  // NB : les tuiles masquées restent taguables et gardent leurs colliders —
  // seul le RENDU est coupé, jamais la physique ni le gameplay.
  // capture de la ville lointaine (world/farCity.js) : tuiles de bâtiments
  // affichées le temps d'un rendu (sans lucarnes ni cheminées)
  // part / parts : la prise est étalée sur plusieurs images (une tuile sur
  // `parts` à chaque passage), les autres tuiles masquées le temps du rendu
  ctx.revealBuildingTiles = (part = 0, parts = 1) => {
    const changed = [];
    tileCulling.forEach((t, i) => {
      const on = i % parts === part;
      for (const m of t.meshes) if (m.visible !== on) { changed.push([m, m.visible]); m.visible = on; }
    });
    return () => { for (const [m, v] of changed) m.visible = v; };
  };
  ctx.buildingTileMeshes = new Set(tileCulling.flatMap((t) => t.meshes));
  const HYST = TILE;
  const PROPS_VIEW = 450;
  let cullTimer = 0;
  // (aussi dans ctx.cullers : main.js applique les portées AVANT le rendu de
  // préchauffage, sinon il envoyait au GPU toutes les tuiles du champ)
  const cullBuildingTiles = (dt) => {
    cullTimer -= dt;
    if (cullTimer > 0) return;
    cullTimer = 0.25;
    const p = ctx.playerPos?.();
    if (!p) return;
    const view = ctx.viewDistance ?? 2400;
    const hide = (view + HYST) ** 2, show = view ** 2;
    // Lucarnes et cheminées : quelques pixels au-delà de ~450 m (vue
    // d'avion : 660 draw calls et 1,5 M triangles pour rien)
    // À pied, les toits ne se voient que de près (230 m) ; la pleine portée
    // revient dès qu'on prend de la hauteur. Hystérésis courte (60 m) : avec
    // celle des tuiles (200 m), les lucarnes restaient dessinées à 650 m.
    const pv = Math.min(view, (p.y ?? 0) > 30 ? PROPS_VIEW : 230);
    const pHide = (pv + 60) ** 2 - vol.h ** 2, pShow = pv ** 2 - vol.h ** 2; // (vol : vus d'avion, ils sont loin aussi)
    for (const t of tileCulling) {
      const d2 = (t.cx - p.x) ** 2 + (t.cz - p.z) ** 2;
      if (t.shown && d2 > (t.haute ? HAUTE_VUE ** 2 : hide)) {
        t.shown = false;
        for (const m of t.meshes) m.visible = false;
        if (!t.haute) carnet?.tuile(t.cx, t.cz, false);
      } else if (!t.shown && d2 < (t.haute ? HAUTE_VUE ** 2 : show)) {
        t.shown = true;
        for (const m of t.meshes) m.visible = true;
        if (!t.haute) carnet?.tuile(t.cx, t.cz, true);
      }
      if (t.propsShown && d2 > pHide) {
        t.propsShown = false;
        for (const m of t.props) m.visible = false;
      } else if (!t.propsShown && d2 < pShow) {
        t.propsShown = true;
        for (const m of t.props) m.visible = true;
      }
    }
  };
  ctx.updatables.push(cullBuildingTiles);
  (ctx.cullers ??= []).push(cullBuildingTiles);

  if (shopPos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(shopPos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(shopUv, 2));
    geo.computeVertexNormals();
    const shopTex = makeShopfrontTexture(SHOPS, { reduit: ctx.detail === 'bas' });
    const mat = new THREE.MeshLambertMaterial({
      map: shopTex,
      emissive: 0xffffff, emissiveMap: shopTex.userData.emissive, emissiveIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    // vitrine en profondeur + reflet (vitrines.js)
    const vitNight = { value: 0 };
    mat.userData.shaderPatch = mat.onBeforeCompile = vitrinePatch(vitNight);
    mat.userData.shaderPatchKey = 'vitrine-v2';
    mat.customProgramCacheKey = () => 'vitrine-v2';
    ctx.updatables.push(() => {
      const n = Math.max(0, (ctx.env?.night ?? 0) - 0.15);
      mat.emissiveIntensity = n * 1.1;
      vitNight.value = Math.min(1, n * 1.5);
    });
    shopPos.length = 0; shopUv.length = 0; // copiés dans les tampons (voir tiles.clear)
    const shops = new THREE.Mesh(geo, mat);
    shops.userData.noShadow = true;
    ctx.scene.add(shops);
    buildShopVolumes(ctx, ctx.shopVolumes ?? []);
  }

  console.log(`Lyon OSM : ${kept} bâtiments dans ${nTiles} tuiles.`);
}

// Sol de rue qui se mouille sous l'averse, flaques comprises (render/road.js) ;
// enhance.js reprend le patch quand il passe le matériau en PBR (Élevé)
function wetable(mat, gutter, key) {
  const patch = roadShaderPatch(gutter);
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = key;
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => key;
  return mat;
}

// hachage entier d'une position (décor sans rand() : l'ordre du tirage partagé
// ne bouge pas)
function plaqueHash(x, z) {
  let h = (Math.round(x * 10) * 73856093) ^ (Math.round(z * 10) * 19349663);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

export function buildOsmRoads(ctx, data, full = false) {
  const pos = [];        // chaussée
  const walk = [];       // trottoirs (rubans élargis clairs, sous la chaussée)
  const zebra = [];      // passages piétons (quads rayés)
  const zebraUv = [];
  const lines = [];      // marquage central pointillé des grands axes
  const walkUv = [];
  // plaques de fonte posées à plat (world/regards.js) :
  // [sorte 0 tampon | 1 avaloir | 2 regard, x, y, z, cap, pente x, pente z]
  const plaques = [];
  // Sur la ville complète, les rubans de route épousent le terrain
  const yAt = full
    ? (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0) + 0.06
    : () => 0.045;
  // Hauteurs des 4 coins d'une bande (a1/a2 au début, b1/b2 à la fin), plus
  // un léger surplus sur les pentes : la bande est plane entre ses coins,
  // le sol bombé ne doit pas la traverser
  const drape = (xa1, za1, xa2, za2, xb1, zb1, xb2, zb2, dy) => {
    const y = [yAt(xa1, za1), yAt(xa2, za2), yAt(xb1, zb1), yAt(xb2, zb2)];
    if (!full) return y.map((v) => v + dy);
    // surplus calculé sur un gabarit FIXE autour du tronçon (±3 m), le même
    // pour la chaussée, ses bordures et ses marquages : ils restent empilés
    const cx = (xa1 + xa2 + xb1 + xb2) / 4, cz = (za1 + za2 + zb1 + zb2) / 4;
    let nx = xa2 - xa1, nz = za2 - za1;
    const nl = Math.hypot(nx, nz) || 1;
    nx = (nx / nl) * 3; nz = (nz / nl) * 3;
    const ys = [yAt(cx + nx, cz + nz), yAt(cx - nx, cz - nz), yAt((xa1 + xa2) / 2, (za1 + za2) / 2), yAt((xb1 + xb2) / 2, (zb1 + zb2) / 2)];
    const lift = Math.min(0.3, 0.06 * (Math.max(...ys) - Math.min(...ys)));
    return y.map((v) => v + dy + lift);
  };
  // Surplus de drape d'un tronçon (le même pour la chaussée, ses bordures et
  // ses trottoirs : il ne dépend que du gabarit fixe autour du tronçon)
  const segLift = (x1, z1, x2, z2) => {
    if (!full) return 0;
    const len = Math.hypot(x2 - x1, z2 - z1) || 1, px = -(z2 - z1) / len, pz = (x2 - x1) / len;
    return drape(x1 - px, z1 - pz, x1 + px, z1 + pz, x2 - px, z2 - pz, x2 + px, z2 + pz, 0)[0] - yAt(x1 - px, z1 - pz);
  };
  // plaque de fonte à plat, couchée sur la pente locale du sol
  const plaque = (kind, x, z, yaw, lift, dy) => {
    const sx = yAt(x + 0.5, z) - yAt(x - 0.5, z), sz = yAt(x, z + 0.5) - yAt(x, z - 0.5);
    plaques.push([kind, x, yAt(x, z) + lift + dy, z, yaw, sx, sz]);
  };
  // Disque (éventail de 10 triangles) posé au sol, face vers le haut
  const joint = (arr, x, z, r, dy) => {
    const N = 10, ys = [];
    for (let k = 0; k < N; k++) ys.push(yAt(x + Math.cos((k / N) * Math.PI * 2) * r, z + Math.sin((k / N) * Math.PI * 2) * r));
    const yc = yAt(x, z);
    const lift = full ? Math.min(0.3, 0.06 * (Math.max(...ys, yc) - Math.min(...ys, yc))) : 0;
    for (let k = 0; k < N; k++) {
      const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
      arr.push(x, yc + dy + lift, z,
        x + Math.cos(a1) * r, ys[(k + 1) % N] + dy + lift, z + Math.sin(a1) * r,
        x + Math.cos(a0) * r, ys[k] + dy + lift, z + Math.sin(a0) * r);
    }
  };
  const roadUv = []; // UV de la chaussée : u en travers, v le long (asphalte)
  const cobble = [], cobbleUv = []; // ruelles pavées
  const sentier = []; // sentiers des bois (terre battue)
  const ribbon = (arr, x1, z1, x2, z2, half, dy, v0 = null, uvTarget = null) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return len;
    const px = (-dz / len) * half, pz = (dx / len) * half;
    // Hauteur prise à CHAQUE coin (pas seulement sur l'axe) : en travers
    // d'une pente, le bord amont s'enterrait sous l'herbe et le bord aval
    // flottait
    const [a1, a2, b1, b2] = drape(x1 - px, z1 - pz, x1 + px, z1 + pz, x2 - px, z2 - pz, x2 + px, z2 + pz, dy);
    // Ordre des sommets ANTI-HORAIRE vu du ciel : face visible vers le haut.
    // (L'ordre inverse tournait la face vers le sol : avec le culling par
    // défaut, chaussées, trottoirs et marquages étaient invisibles d'en haut.)
    arr.push(
      x1 - px, a1, z1 - pz, x2 + px, b2, z2 + pz, x2 - px, b1, z2 - pz,
      x1 - px, a1, z1 - pz, x1 + px, a2, z1 + pz, x2 + px, b2, z2 + pz
    );
    if (v0 != null && uvTarget) {
      const va = v0 / 9, vb = (v0 + len) / 9; // une tuile d'asphalte ≈ 9 m
      uvTarget.push(0, va, 1, vb, 0, vb, 0, va, 1, va, 1, vb);
    }
    return len;
  };
  // Place Bellecour : on ne trace pas ses allées piétonnes en asphalte (la
  // place a son propre sol), seulement les vraies rues qui la bordent.
  const B = ctx.bellecourRect;
  const R = ctx.belleRot;
  const inPlace = (x, z) => {
    if (!B || !R) return false;
    // repère local de la place (rotation inverse de belleRot.apply)
    const bcx = R.cx ?? (B.minX + B.maxX) / 2, bcz = R.cz ?? (B.minZ + B.maxZ) / 2;
    const c = Math.cos(R.yaw), sn = Math.sin(R.yaw);
    const dx = x - bcx, dz = z - bcz;
    const lx = bcx + dx * c - dz * sn, lz = bcz + dx * sn + dz * c;
    return lx > B.minX + 3 && lx < B.maxX - 3 && lz > B.minZ + 3 && lz < B.maxZ - 3;
  };
  // Carrefours réels : nœuds OSM partagés par au moins deux rues. Les
  // passages piétons s'y posent (à l'entrée de chaque branche) au lieu
  // d'être semés tous les 35 m en pleine chaussée.
  const nodeKey = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const nodeRoads = new Map();
  data.roads.forEach((road, ri) => {
    for (let i = 0; i + 1 < road.p.length; i += 2) {
      const k = nodeKey(road.p[i], road.p[i + 1]);
      const set = nodeRoads.get(k) ?? new Set();
      set.add(ri);
      nodeRoads.set(k, set);
    }
  });
  const isCrossing = (x, z) => (nodeRoads.get(nodeKey(x, z))?.size ?? 0) >= 2;
  // Largeur de la plus large rue à chaque nœud : les bordures de trottoir
  // s'arrêtent avant d'entrer dans le carrefour (sinon elles barreraient la
  // rue transversale d'un trait de granit)
  const nodeW = new Map();
  data.roads.forEach((road) => {
    for (let i = 0; i + 1 < road.p.length; i += 2) {
      const k = nodeKey(road.p[i], road.p[i + 1]);
      nodeW.set(k, Math.max(nodeW.get(k) ?? 0, roadWidthOf(road.w)));
    }
  });
  const curb = [], gutter = [];
  // Bande parallèle à l'axe, entre les décalages latéraux o1 et o2 (signés)
  const strip = (arr, x1, z1, x2, z2, o1, o2, dy) => {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const nx = -dz / len, nz = dx / len;
    const [lo, hi] = o1 < o2 ? [o1, o2] : [o2, o1];
    const [a1, a2, b1, b2] = drape(x1 + nx * lo, z1 + nz * lo, x1 + nx * hi, z1 + nz * hi,
      x2 + nx * lo, z2 + nz * lo, x2 + nx * hi, z2 + nz * hi, dy);
    arr.push(
      x1 + nx * lo, a1, z1 + nz * lo, x2 + nx * hi, b2, z2 + nz * hi, x2 + nx * lo, b1, z2 + nz * lo,
      x1 + nx * lo, a1, z1 + nz * lo, x1 + nx * hi, a2, z1 + nz * hi, x2 + nx * hi, b2, z2 + nz * hi
    );
  };
  // Coins d'un ruban au sommet i du tracé, sur la bissectrice des deux tronçons :
  // [x, z côté lo, x, z côté hi] ; côté intérieur borné pour ne pas se replier
  const onglet = (p, i, lo, hi, half) => {
    const x = p[i], z = p[i + 1], dir = (a, b) => {
      if (a < 0 || b + 1 >= p.length) return null;
      const dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz);
      return l > 0.05 ? [dx / l, dz / l, l] : null;
    };
    const U = dir(i - 2, i) ?? dir(i, i + 2), V = dir(i, i + 2) ?? U;
    if (!U) return [x, z, x, z];
    let nx = -(U[1] + V[1]), nz = U[0] + V[0];
    const l = Math.hypot(nx, nz);
    if (l < 0.3) { nx = -V[1]; nz = V[0]; } else { nx /= l; nz /= l; }
    const c = Math.max(0.6, Math.min(1, l / 2)), tan = Math.sqrt(1 - c * c) / c;
    const cote = U[0] * V[1] - U[1] * V[0]; // > 0 : on tourne vers hi
    const max = tan > 0.02 ? Math.max(half + 0.3, (0.45 * Math.min(U[2], V[2])) / tan) : Infinity;
    const L = (cote < 0 ? Math.max(lo, -max) : lo) / c, H = (cote > 0 ? Math.min(hi, max) : hi) / c;
    return [x + nx * L, z + nz * L, x + nx * H, z + nz * H];
  };
  // Sur le relief, les tronçons OSM longs (jusqu'à 100 m entre deux
  // nœuds) coupaient à travers la colline ou flottaient au-dessus : on les
  // redécoupe tous les ~6 m là où le sol n'est pas plat
  // org[k] = tronçon OSM d'origine du k-ième sous-tronçon (trottoirs ajustés)
  const dense = (p, org) => {
    if (!full) { for (let i = 0; i + 3 < p.length; i += 2) org.push(i >> 1); return p; }
    const out = [p[0], p[1]];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const x1 = p[i], z1 = p[i + 1], x2 = p[i + 2], z2 = p[i + 3];
      const ya = yAt(x1, z1), yb = yAt(x2, z2), ym = yAt((x1 + x2) / 2, (z1 + z2) / 2);
      const flat = Math.abs(ya - yb) < 0.15 && Math.abs((ya + yb) / 2 - ym) < 0.15;
      const k = flat ? 1 : Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 6));
      for (let t = 1; t <= k; t++) { out.push(x1 + ((x2 - x1) * t) / k, z1 + ((z2 - z1) * t) / k); org.push(i >> 1); }
    }
    return out;
  };
  // CARREFOURS PROPRES : bordures, caniveaux, pointillés et passages piétons
  // d'une rue ne se posent jamais sur la chaussée d'une AUTRE rue (éclats de
  // bordure aux embranchements en biais, tirets et zébras au milieu des
  // croisements). Index en grille de 16 m des tronçons carrossables ; on ne
  // compte que le FLANC du tronçon (pas ses bouts) pour qu'une rue ne soit
  // pas rognée par son propre prolongement (deux ways OSM bout à bout).
  const XG = 16, xGrid = new Map();
  data.roads.forEach((r, ri) => {
    if (r.w < 5.5) return;
    const h = roadHalf(r);
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3];
      const seg = [x1, z1, x2, z2, h, ri];
      for (let gx = Math.floor((Math.min(x1, x2) - h) / XG); gx <= Math.floor((Math.max(x1, x2) + h) / XG); gx++) {
        for (let gz = Math.floor((Math.min(z1, z2) - h) / XG); gz <= Math.floor((Math.max(z1, z2) + h) / XG); gz++) {
          const k = gx * 8192 + gz;
          let l = xGrid.get(k);
          if (!l) xGrid.set(k, (l = []));
          l.push(seg);
        }
      }
    }
  });
  const onOtherRoad = (x, z, self, inset, autre = -1) => {
    const l = xGrid.get(Math.floor(x / XG) * 8192 + Math.floor(z / XG));
    if (!l) return false;
    for (const [x1, z1, x2, z2, h, ri] of l) {
      if (ri === self || ri === autre) continue;
      const ex = x2 - x1, ez = z2 - z1, l2 = ex * ex + ez * ez;
      if (l2 < 0.01) continue;
      const t = ((x - x1) * ex + (z - z1) * ez) / l2;
      if (t < 0 || t > 1) continue;
      if (Math.abs((x - x1) * ez - (z - z1) * ex) / Math.sqrt(l2) < h - inset) return true;
    }
    return false;
  };
  // TERRE-PLEIN ET GLISSIÈRE (18/12/2026) entre deux chaussées séparées
  // (roadfit.js markDualCarriageways) : béton entre les bordures, glissière
  // en béton (profil « GBA ») sur la ligne médiane, posée par la chaussée
  // d'indice le plus petit, collider `seg`. Pas sur une plateforme de tram.
  const median = [], gba = [];
  const tramPres = makeTramTest(data.trams, 4);
  const GBA = [[-0.3, 0], [-0.1, 0.3], [-0.08, 0.82], [0.08, 0.82], [0.1, 0.3], [0.3, 0]];
  const nearestOn = (p, x, z) => {
    let bx = p[0], bz = p[1], bd = Infinity;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k], az = p[k + 1], ex = p[k + 2] - ax, ez = p[k + 3] - az;
      const l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const qx = ax + ex * t, qz = az + ez * t, d = (qx - x) ** 2 + (qz - z) ** 2;
      if (d < bd) { bd = d; bx = qx; bz = qz; }
    }
    return [bx, bz];
  };
  // (28/12/2026) les morceaux sont gardés puis posés une fois connus : à un carrefour, plusieurs bretelles se prenaient
  // l'une l'autre pour chaussée d'en face et semaient des bouts de béton en éventail (pont de Lattre, capture de Polo)
  const morceauxGba = [];
  const glissiere = (x1, z1, x2, z2, cap) => { const l = Math.hypot(x2 - x1, z2 - z1); if (l >= 0.2 && Math.abs(((x2 - x1) * cap[0] + (z2 - z1) * cap[1]) / l) > 0.94) morceauxGba.push([x1, z1, x2, z2]); };
  const poserGba = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.2 || (full && [0, 0.5, 1].some((t) => ctx.choulansPlan?.dedans(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, 0.45) || ctx.choulansPlan?.surSep(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t)))) return;
    const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
    // pied enterré de 10 cm sous le sol de l'axe (même point = même hauteur
    // d'un tronçon au suivant : pas de marches)
    const y1 = yAt(x1, z1) - 0.1, y2 = yAt(x2, z2) - 0.1;
    for (let k = 0; k + 1 < GBA.length; k++) {
      const [oa, ha] = GBA[k], [ob, hb] = GBA[k + 1];
      const A = [x1 + nx * oa, y1 + ha, z1 + nz * oa], B = [x1 + nx * ob, y1 + hb, z1 + nz * ob];
      const C = [x2 + nx * ob, y2 + hb, z2 + nz * ob], D = [x2 + nx * oa, y2 + ha, z2 + nz * oa];
      gba.push(...A, ...C, ...B, ...A, ...D, ...C);
    }
    const yb = Math.min(y1, y2);
    ctx.colliders.push({
      minX: Math.min(x1, x2) - 0.3, maxX: Math.max(x1, x2) + 0.3, minZ: Math.min(z1, z2) - 0.3, maxZ: Math.max(z1, z2) + 0.3,
      minY: yb, maxY: Math.max(y1, y2) + 0.85, seg: [x1, z1, x2, z2],
    });
  };
  ctx.chausseesSeparees = { troncons: 0, glissiere: 0 };
  let roadIdx = -1;
  for (const road0 of data.roads) {
    roadIdx++;
    // une rue qui n'est pas sur la rampe d'un pont au-dessus des voies garde
    // le sol naturel (elle passe dessous ou s'arrête au pied du mur)
    ctx.solY = road0.ps ? undefined : -1e9;
    const org = [];
    const road = { ...road0, p: dense(road0.p, org) };
    // largeur ajustée aux façades (roadfit.js) ; road.w reste la classe
    const half = roadHalf(road0);
    if (road.w < 6) {
      let inside = 0, n = 0;
      for (let i = 0; i + 1 < road.p.length; i += 2) { n++; if (inPlace(road.p[i], road.p[i + 1])) inside++; }
      if (n && inside / n > 0.5) continue;
    }
    let uvAcc = 0;
    let dashAcc = 0;
    const lanes = laneLayout(road0, roadIdx + 1); // marquage (lanes.js)
    let detailAcc = 0, avAcc = 12, avSide = 1, rgAcc = 20;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1];
      const x2 = road.p[i + 2], z2 = road.p[i + 3];
      const [swL, swR] = road0.sw?.[org[i >> 1]] ?? (road.w < 5.5 ? [1.0, 1.0] : [sidewalkDefault(), sidewalkDefault()]);
      // Allées du site antique : le théâtre a ses propres dallages
      if (ctx.theatre?.covers(x1, z1) || ctx.theatre?.covers(x2, z2)) continue;
      // Sur l'eau d'un vrai pont (ou d'une passerelle) : il a sa propre
      // chaussée. Seul un pont effectivement bâti masque le ruban : jamais
      // de trou dans la rue si un franchissement n'a pas pu être construit
      if (ctx.onBridge?.((x1 + x2) / 2, (z1 + z2) / 2)) continue;
      // Ruelles et rues piétonnes (Vieux Lyon, pentes de la Croix-Rousse,
      // Presqu'île) : PAVÉS d'un mur à l'autre, sans trottoir
      if (road.w < 5.5) {
        // (UV posées plus bas, en coordonnées MONDE : deux ruelles qui se
        // chevauchent montrent exactement les mêmes pavés, sans raccord)
        // de mur à mur (roadfit.js), sous l'asphalte des carrefours
        const cl = Math.hypot(x2 - x1, z2 - z1);
        // SENTIER DES BOIS (21/12/2026) : chemin piéton des collines sans aucune façade
        // autour (parc du Rosaire…) — terre battue sombre et étroite, plus un large ruban
        // de pavés clairs qui zébrait le bois vu d'en haut
        const fdS = road0.fd?.[org[i >> 1]];
        // (une montée NOMMÉE reste pavée : la moitié haute du Gourguillon, sans façades, sortait en terre battue)
        const bois = !/^(mont[ée]e|rue|place) /i.test(road0.n ?? '') && fdS && !Number.isFinite(fdS[0]) && !Number.isFinite(fdS[1])
          && (ctx.terrainHeight?.((x1 + x2) / 2, (z1 + z2) / 2) ?? 0) > 8;
        if (bois) {
          const hs = Math.min(half, 1.3);
          if (cl > 0.1) strip(sentier, x1, z1, x2, z2, -hs, hs, -0.012);
          if (i > 0 && cl > 0.1) joint(sentier, x1, z1, hs, -0.014);
          uvAcc += cl;
          continue;
        }
        if (cl > 0.1) strip(cobble, x1, z1, x2, z2, -(half + swR), half + swL, -0.012);
        // rotule pavée aux coudes : plus d'encoches entre deux rectangles
        if (i > 0 && cl > 0.1) {
          const px0 = road.p[i - 2], pz0 = road.p[i - 1];
          const pl = Math.hypot(x1 - px0, z1 - pz0) || 1;
          const cos = ((x1 - px0) * (x2 - x1) + (z1 - pz0) * (z2 - z1)) / (pl * cl);
          if (cos < 0.99) joint(cobble, x1, z1, half + Math.min(swL, swR), -0.014);
        }
        uvAcc += cl;
        continue;
      }
      // Trottoir un peu plus large et 2 cm plus bas, chaussée par-dessus
      // trottoirs jusqu'aux façades, chaque côté le sien (roadfit.js)
      const wl = Math.hypot(x2 - x1, z2 - z1);
      rgAcc += wl;
      // regard carré au milieu d'un trottoir assez large, tous les ~37 m
      if (full && rgAcc > 37 && wl > 2) {
        const sd = plaqueHash(x2, z2) & 1 ? 1 : -1, sw = sd > 0 ? swL : swR;
        if (sw >= 2.2) {
          rgAcc = 0;
          const ux = (x2 - x1) / wl, uz = (z2 - z1) / wl, off = sd * (half + 0.25 + Math.min(sw * 0.5, 1.6));
          const rx = (x1 + x2) / 2 - uz * off, rz = (z1 + z2) / 2 + ux * off;
          if (!onOtherRoad(rx, rz, roadIdx, -0.8)) plaque(2, rx, rz, Math.atan2(ux, uz), segLift(x1, z1, x2, z2), -0.012);
        }
      }
      if (wl > 0.1) {
        const Fv = ctx.fourviere?.rect;
        // montées de Fourvière : trottoirs raccordés EN ONGLET aux virages (en pente, le
        // coin d'un tronçon droit passait au-dessus de la chaussée du suivant)
        if (Fv && x1 > Fv.x0 && x1 < Fv.x1 && z1 > Fv.z0 && z1 < Fv.z1) {
          // DEUX bandes, une par côté : d'un seul tenant, le talus soulevait la bande
          // jusque par-dessus la chaussée
          for (const [lo, hi] of [[-(half + swR), 0.35 - half], [half - 0.35, half + swL]]) {
            const A = onglet(road.p, i, lo, hi, half), B = onglet(road.p, i + 2, lo, hi, half);
            const [a1, a2, b1, b2] = drape(A[0], A[1], A[2], A[3], B[0], B[1], B[2], B[3], -0.02);
            walk.push(A[0], a1, A[1], B[2], b2, B[3], B[0], b1, B[1], A[0], a1, A[1], A[2], a2, A[3], B[2], b2, B[3]);
            const va = uvAcc / 9, vb = (uvAcc + wl) / 9, uw = (hi - lo) / 8.7;
            walkUv.push(0, va, uw, vb, 0, vb, 0, va, uw, va, uw, vb);
          }
        } else if (full && (surCourse((x1 + x2) / 2, (z1 + z2) / 2, 30) || ctx.grandsAxes?.pres((x1 + x2) / 2, (z1 + z2) / 2))) {
          // La Choulans, et autour des rues remises à plat (grandsAxes.js) : un trottoir par côté, jamais sur la chaussée d'une autre rue
          // (en pente, le surplus de drape le faisait ressortir en dalles sur la route)
          const nc = Math.max(1, Math.ceil(wl / 2.5)), mix = (A, B, t) => A.map((v, k) => v + (B[k] - v) * t);
          for (const [lo, hi] of [[-(half + swR), 0.3 - half], [half - 0.3, half + swL]]) {
            const A = onglet(road.p, i, lo, hi, half), B = onglet(road.p, i + 2, lo, hi, half);
            for (let q = 0; q < nc; q++) {
              const ta = q / nc, tb = (q + 1) / nc, P = mix(A, B, ta), Q = mix(A, B, tb), M = mix(P, Q, 0.5);
              // (bord extérieur et milieu de la bande)
              const [ex, ez] = lo < 0 ? [M[0], M[1]] : [M[2], M[3]];
              if (onOtherRoad(ex, ez, roadIdx, 0.1) || onOtherRoad((M[0] + M[2]) / 2, (M[1] + M[3]) / 2, roadIdx, 0.1)) continue;
              const [a1, a2, b1, b2] = drape(P[0], P[1], P[2], P[3], Q[0], Q[1], Q[2], Q[3], -0.02);
              walk.push(P[0], a1, P[1], Q[2], b2, Q[3], Q[0], b1, Q[1], P[0], a1, P[1], P[2], a2, P[3], Q[2], b2, Q[3]);
              const va = (uvAcc + wl * ta) / 9, vb = (uvAcc + wl * tb) / 9, uw = (hi - lo) / 8.7;
              walkUv.push(0, va, uw, vb, 0, vb, 0, va, uw, va, uw, vb);
            }
          }
        } else {
          strip(walk, x1, z1, x2, z2, -(half + swR), half + swL, -0.02);
          const va = uvAcc / 9, vb = (uvAcc + wl) / 9, uw = (2 * half + swL + swR) / 8.7;
          walkUv.push(0, va, uw, vb, 0, vb, 0, va, uw, va, uw, vb);
        }
      }
      // (23/12/2026) chaussée raccordée EN ONGLET : deux rectangles bout à bout laissaient
      // un coin ouvert à l'extérieur de chaque virage (pointes claires en travers de la route)
      let len = wl;
      if (!full || wl < 0.1) len = ribbon(pos, x1, z1, x2, z2, half, 0, uvAcc, roadUv);
      else {
        const A = onglet(road.p, i, -half, half, half), B = onglet(road.p, i + 2, -half, half, half);
        for (const k of [0, 2]) { B[k] += ((x2 - x1) / wl) * 0.05; B[k + 1] += ((z2 - z1) / wl) * 0.05; } // (recouvrement : pas de filet clair)
        const [a1, a2, b1, b2] = drape(A[0], A[1], A[2], A[3], B[0], B[1], B[2], B[3], 0);
        pos.push(A[0], a1, A[1], B[2], b2, B[3], B[0], b1, B[1], A[0], a1, A[1], A[2], a2, A[3], B[2], b2, B[3]);
        const va = uvAcc / 9, vb = (uvAcc + wl) / 9;
        roadUv.push(0, va, 1, vb, 0, vb, 0, va, 1, va, 1, vb);
      }
      uvAcc += len;
      // terre-plein et glissière (chaussées séparées)
      const dv = road0.dv?.[org[i >> 1]] ?? 0;
      if (dv && len > 0.5 && full) {
        const sd = dv > 0 ? 1 : -1, rB = data.roads[road0.dp[org[i >> 1]]];
        // ligne médiane = milieu entre ce point de l'axe et le plus proche de
        // l'axe d'en face (continue d'un tronçon au suivant)
        const [qx1, qz1] = nearestOn(rB.p, x1, z1), [qx2, qz2] = nearestOn(rB.p, x2, z2);
        const d1 = Math.hypot(qx1 - x1, qz1 - z1), d2 = Math.hypot(qx2 - x2, qz2 - z2);
        const mid = (d1 + d2) / 4;
        const gap = (d1 + d2) / 2 - half - roadHalf(rB);
        const mx = (x1 + qx1 + x2 + qx2) / 4, mz = (z1 + qz1 + z2 + qz2) / 4;
        if (gap > 0.4 && gap <= 7 && Math.abs(d1 - d2) < 3 && !tramPres?.(mx, mz)) {
          ctx.chausseesSeparees.troncons++;
          // (23/12/2026) par morceaux de 2,5 m : ceux qui tombent sur la chaussée d'une
          // TROISIÈME rue sautent — la glissière barrait les carrefours (Choulans)
          const iB = road0.dp[org[i >> 1]], nc = Math.max(1, Math.ceil(len / 2.5));
          const ligne = (t) => [(x1 + qx1) / 2 + ((x2 + qx2 - x1 - qx1) / 2) * t, (z1 + qz1) / 2 + ((z2 + qz2 - z1 - qz1) / 2) * t];
          let run = -1;
          for (let q = 0; q <= nc; q++) {
            const [gx, gz] = ligne((q + 0.5) / nc);
            if (q < nc && !onOtherRoad(gx, gz, roadIdx, -0.6, iB)) { if (run < 0) run = q; continue; }
            if (run < 0) continue;
            const ta = run / nc, tb = q / nc;
            strip(median, x1 + (x2 - x1) * ta, z1 + (z2 - z1) * ta, x1 + (x2 - x1) * tb, z1 + (z2 - z1) * tb, sd * (half + 0.2), sd * mid, 0.03);
            if (roadIdx < iB) { glissiere(...ligne(ta), ...ligne(tb), [(x2 - x1) / len, (z2 - z1) / len]); ctx.chausseesSeparees.glissiere += len * (tb - ta); }
            run = -1;
          }
        }
      }
      // Bordure de granit (25 cm) + caniveau sombre côté chaussée, raccourcis
      // aux carrefours
      if (len > 0.5) {
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const kA = nodeKey(x1, z1), kB = nodeKey(x2, z2);
        const tA = isCrossing(x1, z1) ? (nodeW.get(kA) ?? 0) / 2 + 1.2 : 0;
        const tB = isCrossing(x2, z2) ? (nodeW.get(kB) ?? 0) / 2 + 1.2 : 0;
        avAcc += len;
        if (len - tA - tB > 0.8) {
          const ax = x1 + ux * tA, az = z1 + uz * tA, bx = x2 - ux * tB, bz = z2 - uz * tB;
          // AVALOIR (grille de caniveau) au fil d'eau, tous les ~24 m, un
          // côté puis l'autre, jamais sur la chaussée d'une autre rue
          if (full && avAcc > 24 && len - tA - tB > 5) {
            avAcc = 0; avSide = -avSide;
            const gx = (ax + bx) / 2 - uz * avSide * (half - 0.23), gz = (az + bz) / 2 + ux * avSide * (half - 0.23);
            if (!onOtherRoad(gx, gz, roadIdx, 0.2)) plaque(1, gx, gz, Math.atan2(ux, uz), segLift(x1, z1, x2, z2), 0.012);
          }
          // par morceaux de 2,5 m au plus : seuls ceux qui tombent sur une
          // autre chaussée sautent
          const cl = Math.hypot(bx - ax, bz - az), nc = Math.max(1, Math.ceil(cl / 2.5));
          for (const sd of [-1, 1]) {
            // morceaux consécutifs gardés = UNE seule bande (pas plus de
            // triangles qu'avant quand rien ne saute)
            let run = -1;
            for (let q = 0; q <= nc; q++) {
              const qm = (q + 0.5) / nc;
              const keep = q < nc && !onOtherRoad(ax + (bx - ax) * qm - uz * sd * (half + 0.1), az + (bz - az) * qm + ux * sd * (half + 0.1), roadIdx, 0.3);
              if (keep) { if (run < 0) run = q; continue; }
              if (run < 0) continue;
              const qa = run / nc, qb = q / nc;
              const x_a = ax + (bx - ax) * qa, z_a = az + (bz - az) * qa, x_b = ax + (bx - ax) * qb, z_b = az + (bz - az) * qb;
              strip(curb, x_a, z_a, x_b, z_b, sd * half, sd * (half + 0.25), 0.004);
              strip(gutter, x_a, z_a, x_b, z_b, sd * (half - 0.35), sd * half, 0.002);
              run = -1;
            }
          }
        }
      }
      // Passage piéton à l'entrée de la rue, juste après un carrefour
      // (et juste avant le suivant), sur les rues assez larges
      if (road.w >= 5.5 && len > 9 && !road.m) { // (jamais sur une voie rapide)
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const off = half + 1.5; // dégage le carrefour lui-même
        // u en travers de la chaussée (une bande blanche tous les 1,1 m)
        const W = (half * 2) / 1.1;
        const zebraUvs = () => zebraUv.push(0, 0, W, 1, 0, 1, 0, 0, W, 0, W, 1);
        if (isCrossing(x1, z1) && !onOtherRoad(x1 + ux * (off + 1.3), z1 + uz * (off + 1.3), roadIdx, -0.5)) {
          ribbon(zebra, x1 + ux * off, z1 + uz * off, x1 + ux * (off + 2.6), z1 + uz * (off + 2.6), half, 0.02);
          zebraUvs();
        }
        if (isCrossing(x2, z2) && !onOtherRoad(x2 - ux * (off + 1.3), z2 - uz * (off + 1.3), roadIdx, -0.5)) {
          ribbon(zebra, x2 - ux * (off + 2.6), z2 - uz * (off + 2.6), x2 - ux * off, z2 - uz * off, half, 0.02);
          zebraUvs();
        }
      }
      // MARQUAGE (18/12/2026) : les lignes entre les voies que le trafic suit
      // (lanes.js : axe des voies libres, pas l'axe du tracé quand un seul
      // côté est stationné ; séparation des files en sens unique ; ligne
      // continue au milieu d'une rue à 2 × 2 voies) — tiret de 2,6 m tous
      // les ~8 m, la continue en tirets jointifs
      if ((road.w >= 6.5 || road.ln >= 2) && len > 0.1 && lanes.div.length) {
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        for (const [o, kind] of lanes.div) {
          const step = kind === 's' ? 2.6 : 8;
          for (let d = kind === 's' ? 0 : dashAcc; d + 2.6 <= len + 0.01; d += step) {
            const cx = x1 + ux * (d + 1.3) - uz * o, cz = z1 + uz * (d + 1.3) + ux * o;
            if (onOtherRoad(cx, cz, roadIdx, -0.3)) continue;
            strip(lines, x1 + ux * d, z1 + uz * d, x1 + ux * (d + 2.6), z1 + uz * (d + 2.6), o - 0.07, o + 0.07, 0.015);
          }
        }
        dashAcc = (dashAcc + len) % 8;
      }
      // Tampon d'égout tous les ~44 m, au milieu d'une voie ou sur l'axe
      // (hachage de la position : aucun rand() consommé)
      detailAcc += len;
      if (full && detailAcc > 44 && len > 0.1) {
        detailAcc = 0;
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
        const o = ((plaqueHash(mx, mz) % 3) - 1) * half * 0.45;
        const px = mx - uz * o, pz = mz + ux * o;
        if (!onOtherRoad(px, pz, roadIdx, 0.6)) plaque(0, px, pz, Math.atan2(ux, uz), segLift(x1, z1, x2, z2), 0.008);
      }
    }
  }
  ctx.solY = undefined;
  // ROTULES D'ASPHALTE aux carrefours : entre des rubans qui se croisent en
  // biais, il restait des éclats de trottoir (le dallage passe dessous) et
  // un trou au milieu des grands croisements. Un disque de bitume à chaque
  // nœud partagé, un peu plus large que la plus large chaussée.
  {
    const discs = new Map();
    for (const r of data.roads) {
      if (r.w < 5.5) continue;
      const h = roadHalf(r);
      for (let i = 0; i + 1 < r.p.length; i += 2) {
        const x = r.p[i], z = r.p[i + 1];
        if (!isCrossing(x, z)) continue;
        const k = nodeKey(x, z), d = discs.get(k);
        if (d) { d[2] = Math.max(d[2], h); d[3]++; } else discs.set(k, [x, z, h, 1]);
      }
    }
    for (const [x, z, h, n] of discs.values()) {
      if (n < 2 || inPlace(x, z) || ctx.onBridge?.(x, z) || ctx.theatre?.covers(x, z)) continue;
      const before = pos.length;
      joint(pos, x, z, h + 1.1, 0.003);
      // u = 0,5 : milieu de chaussée (les flaques de caniveau suivent les bords u → 0 et 1)
      for (let i = before; i < pos.length; i += 3) roadUv.push(0.5, (pos[i] + pos[i + 2]) / 9);
    }
  }
  // ZONES PIÉTONNES (15/12/2026, `data.plazas`, fetch-osm.mjs) : pavées
  // d'un bord à l'autre, dans le même maillage que les ruelles (UV en
  // coordonnées monde : aucun raccord avec les rubans qui les traversent).
  // Triangulées puis redécoupées sous 5 m pour épouser le relief.
  if (full && data.plazas?.length) {
    let nPl = 0;
    const tri = (ax, az, bx, bz, cx, cz, depth) => {
      const ab = Math.hypot(bx - ax, bz - az), bc = Math.hypot(cx - bx, cz - bz), ca = Math.hypot(ax - cx, az - cz);
      const m = Math.max(ab, bc, ca);
      if (m > 5 && depth < 9) {
        if (m === ab) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; tri(ax, az, mx, mz, cx, cz, depth + 1); tri(mx, mz, bx, bz, cx, cz, depth + 1); }
        else if (m === bc) { const mx = (bx + cx) / 2, mz = (bz + cz) / 2; tri(ax, az, bx, bz, mx, mz, depth + 1); tri(ax, az, mx, mz, cx, cz, depth + 1); }
        else { const mx = (cx + ax) / 2, mz = (cz + az) / 2; tri(ax, az, bx, bz, mx, mz, depth + 1); tri(mx, mz, bx, bz, cx, cz, depth + 1); }
        return;
      }
      const gx = (ax + bx + cx) / 3, gz = (az + bz + cz) / 3;
      if (inPlace(gx, gz) || ctx.theatre?.covers(gx, gz) || ctx.onBridge?.(gx, gz) || ctx.waterMask?.isWater(gx, gz)) return;
      // face vers le ciel (sens anti-horaire vu d'en haut)
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0) [bx, bz, cx, cz] = [cx, cz, bx, bz];
      cobble.push(ax, yAt(ax, az) - 0.016, az, bx, yAt(bx, bz) - 0.016, bz, cx, yAt(cx, cz) - 0.016, cz);
    };
    for (const pl of data.plazas) {
      const ring = [];
      for (let i = 0; i + 1 < pl.p.length; i += 2) ring.push(new THREE.Vector2(pl.p[i], pl.p[i + 1]));
      if (ring.length < 3) continue;
      // les grandes esplanades (Part-Dieu, Confluence…) sont dallées, pas
      // pavées : le sol urbain dallé du terrain (dallageSol) s'en charge
      if (Math.abs(THREE.ShapeUtils.area(ring)) > 2500) continue;
      let faces;
      try { faces = THREE.ShapeUtils.triangulateShape(ring, []); } catch { continue; }
      for (const [a, b, c] of faces) tri(ring[a].x, ring[a].y, ring[b].x, ring[b].y, ring[c].x, ring[c].y, 0);
      nPl++;
    }
    ctx.plazaCount = nPl;
  }
  if (pos.length === 0) return;
  const addMesh = (arr, mat, uvs = null) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    if (uvs) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // MÉMOIRE (17/12/2026) : copiés dans les tampons, vidés (des fermetures
    // de buildOsmRoads gardent son contexte en vie toute la partie)
    arr.length = 0; if (uvs) uvs.length = 0;
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.noShadow = true;
    ctx.scene.add(mesh);
    return mesh;
  };
  for (const g of garderGlissieres(morceauxGba)) poserGba(...g);
  if (full && ctx.choulansPlan) {
    try { console.info('🏁 La Choulans', JSON.stringify(refaireChoulans(ctx, ctx.choulansPlan, { yAt, plaques, route: pos, routeUv: roadUv, lignes: lines, bord: curb, trottoir: walk, trottoirUv: walkUv, gba,
      soupes: [[pos, roadUv], [walk, walkUv, 1], [cobble, null, 1], [sentier, null, 1], [median, null, 1], [gba], [curb, null, 1], [gutter, null, 1], [zebra, zebraUv], [lines]] }))); } catch (e) { console.warn('choulans :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  }
  if (full && ctx.grandsAxes) {
    try { console.info('🧱 Grands axes', JSON.stringify(ctx.grandsAxesStats = mursAxes(ctx, ctx.grandsAxes, yAt))); } catch (e) { console.warn('grands axes :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  }
  if (ctx.tunnelFv) for (const [p, u] of [[pos, roadUv], [walk, walkUv], [curb], [gutter], [zebra, zebraUv], [lines], [median]]) degager(ctx.tunnelFv, p, u, p === walk);
  const sidewalkTex = makeSidewalkTexture();
  // matière de près (render/matieres.js) : asphalte coulé à gravillons
  addMesh(walk, withMatiere(new THREE.MeshLambertMaterial({ map: sidewalkTex }), 'trottoir', { size: 2.5, bump: 0.5, mix: 0.9 }), walkUv);
  if (cobble.length) {
    for (let i = 0; i < cobble.length; i += 3) cobbleUv.push(cobble[i] / 2.4, cobble[i + 2] / 2.4);
    // Pavés en relief (render/paves.js) : la forme analytique et son image
    // cuite ; parallaxe aux paliers Moyen et Élevé (?noparallaxe la coupe)
    const relief = ctx.detail !== 'bas' && !/[?&]noparallaxe/.test(location.search);
    const pvMat = wetable(new THREE.MeshLambertMaterial({
      map: makePavesTexture(),
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }), false, relief ? (ctx.detail === 'eleve' ? 'paves|relief' : 'paves|leger') : 'paves');
    if (relief) {
      const wetPatch = pvMat.userData.shaderPatch;
      const relPatch = pavesReliefPatch(ctx.detail === 'eleve');
      pvMat.userData.shaderPatch = pvMat.onBeforeCompile = (sh) => { wetPatch(sh); relPatch(sh); };
      pvMat.userData.sansRelief = wetPatch; // (bancs d'essai A/B)
    }
    const pv = addMesh(cobble, pvMat, cobbleUv);
    pv.name = 'pavés';
  }
  if (sentier.length) {
    ctx.sentiersBois = sentier.length / 9;
    const st = addMesh(sentier, new THREE.MeshLambertMaterial({
      color: 0x655b4a, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    st.name = 'sentiers-bois';
  }
  const asphaltTex = makeAsphaltTexture();
  const asphaltMat = new THREE.MeshLambertMaterial({
    map: asphaltTex,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  // matière de près : enrobé à granulats (posée APRÈS le patch de la chaussée mouillée)
  addMesh(pos, withMatiere(wetable(asphaltMat, true, 'asphalte'), 'asphalte', { size: 3, bump: 0.7, mix: 1 }), roadUv);
  ctx.updatables.push(tickRoadWetness);
  if (median.length) {
    addMesh(median, new THREE.MeshLambertMaterial({
      color: 0x8e8b84, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    })).name = 'terre-pleins';
    addMesh(gba, new THREE.MeshLambertMaterial({ color: 0xb9b5ab, side: THREE.DoubleSide })).name = 'glissieres-beton';
  }
  if (curb.length) {
    addMesh(curb, new THREE.MeshLambertMaterial({
      color: 0xc4c0b6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    addMesh(gutter, new THREE.MeshLambertMaterial({
      color: 0x55575a, transparent: true, opacity: 0.55, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
  }
  if (zebra.length) {
    // Bandes blanches peintes sur l'asphalte (canvas 2 px : blanc / bitume)
    const zc = document.createElement('canvas');
    zc.width = 16; zc.height = 2;
    const zg = zc.getContext('2d');
    zg.fillStyle = '#3b3f48'; zg.fillRect(0, 0, 16, 2);
    zg.fillStyle = '#e6e6dc'; zg.fillRect(0, 0, 9, 2);
    const zt = new THREE.CanvasTexture(zc);
    zt.colorSpace = THREE.SRGBColorSpace;
    zt.wrapS = zt.wrapT = THREE.RepeatWrapping;
    zt.magFilter = THREE.NearestFilter;
    addMesh(zebra, new THREE.MeshLambertMaterial({
      map: zt, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), zebraUv);
  }
  if (lines.length) {
    addMesh(lines, new THREE.MeshBasicMaterial({
      color: 0xe9e4c8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    }));
  }
  if (plaques.length) buildRegards(ctx, plaques);
}

function buildFarLandmarks(ctx, bound) {
  // Fourvière est désormais une vraie colline jouable (buildFourviere) :
  // il ne reste ici que le décor lointain de l'est.
  buildCrayonLandmark(ctx, bound + 70, -70, 100, 0);
}

// Le Crayon (tour Part-Dieu) : en mode « ville complète », le bâtiment OSM
// existe déjà (extrusion générique, couleur haussmannienne, toit plat) —
// pile ce qu'il ne faut PAS pour la tour la plus reconnaissable de Lyon. On
// pose donc un habillage cylindrique par-dessus, à sa vraie hauteur : la
// silhouette ronde, la teinte cuivrée et la pointe reviennent, et le
// bâtiment OSM en dessous continue de fournir un collider correct.
// Le Crayon dans les données OSM : la tour arrondie (contour détaillé) de
// plus de 70 m la plus proche du point attendu. OSM la décrit en DEUX
// volumes — le fût (142 m, 43 sommets) et un carré de 165 m pour la
// pointe, qui perçait le cône du repère en colonne carrée. Les deux sont
// marqués `monument` (sautés par buildOsmBuildings APRÈS leurs rand()) et
// le repère reprend leur forme : fût, pointe jusqu'au vrai sommet, rayon.
function findCrayon(data) {
  const K = MAP.k, KH = MAP.kh;
  // (11/12/2026) l'ancien point (1045, −150)·K tombait à 405 m du vrai, plus
  // près d'une autre tour de 129 m : le repère se dressait au mauvais endroit
  const [gx, gz] = data.poi?.crayon ?? [845 * K, -181 * K];
  const cen = (b) => {
    let x = 0, z = 0;
    for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; }
    return [x / (b.p.length / 2), z / (b.p.length / 2)];
  };
  let best = null;
  for (const b of data.buildings) {
    if (b.h < 70 * KH || b.p.length < 60) continue; // contour ROND (≥ 30 sommets)
    const [x, z] = cen(b);
    const d = Math.hypot(x - gx, z - gz);
    if (d < 400 * K && (!best || d < best.d)) best = { d, x, z, b };
  }
  if (!best) return null;
  const parts = [];
  for (const b of data.buildings) {
    if (b.h < 70 * KH) continue;
    const [x, z] = cen(b);
    if (Math.hypot(x - best.x, z - best.z) < 12 * K) parts.push(b);
  }
  const hs = parts.map((b) => b.h);
  const top = Math.max(90 * KH, ...hs);
  const body = best.b.h < top * 0.95 ? best.b.h : top * 0.86;
  let area = 0;
  const P = best.b.p;
  for (let i = 0; i < P.length; i += 2) {
    const j = (i + 2) % P.length;
    area += P[i] * P[j + 1] - P[j] * P[i + 1];
  }
  for (const b of parts) b.monument = true;
  // son socle a le même contour rond : le relevé de 2018 lui donne la hauteur de
  // TOUTE la tour (une 2e tour de verre dans la première)
  for (const b of data.buildings) {
    if (b.monument || b.p.length < 60) continue;
    const [x, z] = cen(b);
    if (Math.hypot(x - best.x, z - best.z) < 3) b.monument = true;
  }
  return { x: best.x, z: best.z, top, body, R: Math.sqrt(Math.abs(area) / 2 / Math.PI) };
}

function buildCrayonLandmark(ctx, x, z, h = 100, groundY = 0, shape = null) {
  ctx.pois?.push({ id: 'crayon', nom: 'Le Crayon (Part-Dieu)', emoji: '✏️', x, z });
  // forme relevée sur l'empreinte OSM : fût jusqu'à `body`, pointe jusqu'au
  // sommet réel (165 m) — sinon l'ancien gabarit
  const R = shape ? Math.min(30, Math.max(12, shape.R * 1.03)) : 15 * MAP.k;
  const tipH = shape ? Math.max(8, shape.top - shape.body) : h * 0.24;
  if (shape) h = shape.body;
  const towerTex = makeSkylineTexture();
  towerTex.wrapS = towerTex.wrapT = THREE.RepeatWrapping;
  towerTex.repeat.set(12, Math.max(4, Math.round(h / 10)));
  // Repère de la ville : perspective aérienne (render/atmosphere.js) — il
  // pâlit avec la distance mais se lit encore de Fourvière, et n'est jamais
  // masqué par la portée de vue (il l'était, comme tout petit décor)
  const group = new THREE.Group();
  const crayon = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R, h, 20),
    new THREE.MeshLambertMaterial({ map: towerTex, color: 0xa9594a })
  );
  crayon.position.set(x, groundY + h / 2, z);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.04, R * 1.04, h * 0.036, 20),
    new THREE.MeshLambertMaterial({ color: 0xd8cfc2 })
  );
  crown.position.set(x, groundY + h + h * 0.018, z);
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(R, tipH, 20),
    new THREE.MeshLambertMaterial({ color: 0x8d4538 })
  );
  tip.position.set(x, groundY + h + h * 0.036 + tipH / 2, z);
  // feu de balisage rouge au sommet (sprite additif, clignote la nuit)
  const beacon = makeGlowSprite(0xff3322, 9, 0.9);
  beacon.position.set(x, groundY + h * 1.036 + tipH + 1, z);
  ctx.updatables.push(() => {
    const night = ctx.env?.night ?? 0;
    beacon.visible = night > 0.2 && Math.floor(Date.now() / 900) % 2 === 0;
  });
  group.add(crayon, crown, tip, beacon);
  // volumes OSM sautés : le repère porte la collision (octogone en 2 boîtes)
  if (shape) {
    const a = R * 0.92, b = R * 0.38;
    ctx.colliders.push({ minX: x - a, maxX: x + a, minZ: z - b, maxZ: z + b, minY: groundY, maxY: groundY + h });
    ctx.colliders.push({ minX: x - b, maxX: x + b, minZ: z - a, maxZ: z + a, minY: groundY, maxY: groundY + h });
  }
  ctx.scene.add(landmarkFog(group, 0.3));
}

// Verdure : parcs, alignements le long des quais et de Bellecour. Tout le
// feuillage en un seul InstancedMesh, les troncs en un autre → 2 draw calls.
export function buildGreenery(ctx, data, rand, full = false) {
  const K = MAP.k, KH = MAP.kh;
  const spots = [];
  const reserved = reservedRects();
  const inReserved = (x, z) => reserved.some(
    (r) => (r.contains ? r.contains(x, z) : x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)
  );
  const inWater = (x, z) => (ctx.waterMask ? (ctx.waterMask.eauOrigine ?? ctx.waterMask.isWater)(x, z) : nearRiver(data.water, x, z, 4));

  // Alignements le long des deux rives : on suit le tracé courbe du fleuve
  for (const band of data.water) {
    if (!band.cx) continue;
    const half = riverHalf(band);
    for (const side of [-1, 1]) {
      for (let z = -ctx.worldBound + 10; z < ctx.worldBound - 10; z += 9) {
        if (Math.abs(z) < 6) continue; // dégage les ponts
        spots.push([riverCx(band, z) + side * (half + 4.5), z + (rand() - 0.5) * 2]);
      }
    }
  }
  // Pourtour de Bellecour (petit rect du mode legacy uniquement ; la place à
  // l'échelle a ses doubles rangées intérieures, plantées plus bas)
  if (!ctx.bellecourRect) {
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      spots.push([BELLECOUR.minX + t * (BELLECOUR.maxX - BELLECOUR.minX), BELLECOUR.minZ - 2]);
      spots.push([BELLECOUR.minX + t * (BELLECOUR.maxX - BELLECOUR.minX), BELLECOUR.maxZ + 2]);
    }
  }
  // Arbres épars dans les rues (et sur les collines en ville complète)
  const scatter = full ? Math.round(700 * K) : 140;
  for (let i = 0; i < scatter; i++) {
    spots.push([(rand() - 0.5) * ctx.worldBound * 1.9, (rand() - 0.5) * ctx.worldBound * 1.9]);
  }
  // Arbres d'alignement le long des grands axes OSM (des deux côtés) : le
  // tout reste dans les deux InstancedMesh, donc toujours 2 draw calls
  if (Array.isArray(data.roads)) {
    let planted = 0;
    for (const road of data.roads) {
      if (planted > 900 * K) break;
      if (road.w < 6.5) continue;
      for (let i = 0; i + 1 < road.p.length; i += 16) {
        const x = road.p[i], z = road.p[i + 1];
        if (Math.abs(x) > ctx.worldBound - 8 || Math.abs(z) > ctx.worldBound - 8) continue;
        const side = (i % 32 === 0) ? 1 : -1; // alternance des côtés
        // décalage PERPENDICULAIRE à la rue (avant : toujours en x, les
        // arbres des rues est-ouest tombaient sur la chaussée)
        const j = i + 3 < road.p.length ? i : i - 2;
        const dx = road.p[j + 2] - road.p[j], dz = road.p[j + 3] - road.p[j + 1];
        const l = Math.hypot(dx, dz) || 1;
        const off = side * (roadHalf(road) + 2.2), along = (rand() - 0.5) * 2;
        spots.push([x - (dz / l) * off + (dx / l) * along, z + (dx / l) * off + (dz / l) * along]);
        planted++;
      }
    }
  }

  // Filtre : pas dans l'eau, pas dans une zone de jeu, pas dans un bâtiment,
  // pas sur une chaussée (même tirage aléatoire consommé)
  const onRoad0 = makeRoadTest(data.roads ?? [], 0.8), onRoadA = makeRoadTest(data.roads ?? [], 0.8, true);
  // ni sous un tablier de pont routier (passagesSup.js)
  const onRoad = (x, z) => onRoad0(x, z) || !!ctx.passageSupAt?.(x, z, 1.5) || !!ctx.surTablier?.(x, z, 1);
  // (les arbres INVENTÉS consomment les mêmes tirages qu'avant ; ceux qui tombent sur une rue partent après les teintes)
  const onRoadT = (x, z) => onRoadA(x, z) || !!ctx.passageSupAt?.(x, z, 1.5) || !!ctx.surTablier?.(x, z, 1);
  const valid = [];
  for (const [x, z] of spots) {
    if (inWater(x, z) || inReserved(x, z)) continue;
    const ty = full ? (ctx.terrainHeight?.(x, z) ?? 0) : 0;
    if (ty < -0.5) continue; // pas dans les lits des fleuves
    const near = ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1.5) : [];
    let hit = false;
    for (const b of near) {
      if (x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1) { hit = true; break; }
    }
    if (hit || ctx.emprisesConfluence?.some(b =>
      x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1)) continue;
    const sc = 0.85 + rand() * 0.5;
    if (!onRoadT(x, z)) valid.push([x, z, sc, Math.max(0, ty)]);
  }
  // Parcs (jardin du Rosaire…) : plantés dru, sans passer par le filtre des
  // zones réservées (le parc EST une zone réservée aux bâtiments)
  // couloir de la ficelle (voie double + gares) : pas d'arbre dessus
  const onFicelle = (x, z) => ctx.surFicelle?.(x, z) ?? false;
  for (const r of ctx.parkRects ?? []) {
    for (let i = 0; i < 120; i++) {
      const x = r.minX + rand() * (r.maxX - r.minX);
      const z = r.minZ + rand() * (r.maxZ - r.minZ);
      if (inWater(x, z) || onFicelle(x, z) || onRoadT(x, z)) continue;
      const ty = ctx.terrainHeight?.(x, z) ?? 0;
      if (ty < -0.5) continue;
      valid.push([x, z, 0.8 + rand() * 0.6, Math.max(0, ty)]);
    }
  }
  // Bellecour à l'échelle : DOUBLES rangées d'arbres nord et sud, à
  // l'intérieur de la place, comme en vrai (même bypass que les parcs)
  if (ctx.bellecourRect) {
    const B = ctx.bellecourRect;
    const rot = ctx.belleRot ? ctx.belleRot.apply : (x, z) => [x, z];
    // on part du bord ouest d'ORIGINE (x0) pour consommer autant de rand()
    // qu'avant le calage de la place : le reste des arbres ne change pas
    for (let x = (ctx.belleRot?.x0 ?? B.minX) + 6; x < B.maxX - 6; x += 7) {
      for (const off of [4.5, 9.5]) {
        const [xa, za] = rot(x + (rand() - 0.5) * 1.5, B.minZ + off);
        const [xb, zb] = rot(x + (rand() - 0.5) * 1.5, B.maxZ - off);
        const sa = 0.85 + rand() * 0.4, sb = 0.85 + rand() * 0.4;
        if (x < B.minX + 5) continue;
        // pas d'arbre dans le stand de tir (x local 2 → 28, côté nord)
        if (!(RANGE.rot && x > 0 && x < 30 * K)) valid.push([xa, za, sa, 0]);
        valid.push([xb, zb, sb, 0]);
      }
    }
  }
  // BALMES BOISÉES : sur le vrai relief, les pentes fortes de Fourvière et
  // de la Croix-Rousse (et les jardins clairsemés de Saint-Just) se couvrent
  // de bois, hors bâtiments, rues et emprises de jeu. Générateur DÉDIÉ : la
  // séquence partagée (teintes des arbres existants…) ne bouge pas.
  const nBase = valid.length;
  const frand = makeRand(5501);
  // Parcs plantés plus dru (le parc du Rosaire n'avait que 120 arbres sur
  // toute la pente de Fourvière) : générateur dédié, la séquence partagée
  // ne bouge pas. Allées en lacets et ficelle épargnées.
  for (const r of ctx.parkRects ?? []) {
    const prand = makeRand(7717);
    for (let i = 0; i < Math.round(700 * K); i++) {
      const x = r.minX + prand() * (r.maxX - r.minX);
      const z = r.minZ + prand() * (r.maxZ - r.minZ);
      const sc = 0.8 + prand() * 0.6;
      if (inWater(x, z) || onFicelle(x, z) || ctx.pentesCovers?.(x, z) || onRoadT(x, z)) continue;
      const ty = ctx.terrainHeight?.(x, z) ?? 0;
      if (ty < -0.5) continue;
      valid.push([x, z, sc, Math.max(0, ty)]);
    }
  }
  if (ctx.hasRelief) {
    const H = (x, z) => ctx.terrainHeight(x, z);
    // grille des chaussées (cellules de 6 m) pour ne rien planter sur une rue
    const RC = 6, roadCells = new Set();
    for (const road of data.roads) {
      const r = roadHalf(road) + 2;
      for (let i = 0; i + 3 < road.p.length; i += 2) {
        const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
        const len = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.ceil(len / 3));
        for (let t = 0; t <= k; t++) {
          const x = x1 + ((x2 - x1) * t) / k, z = z1 + ((z2 - z1) * t) / k;
          for (let dx = -r; dx <= r; dx += RC / 2) {
            for (let dz = -r; dz <= r; dz += RC / 2) roadCells.add(Math.floor((x + dx) / RC) + ',' + Math.floor((z + dz) / RC));
          }
        }
      }
    }
    const onFic = onFicelle;
    const lim = ctx.worldBound - 12, STEP = 6, CAP = 5200;
    const cand = [];
    for (let gz = -lim; gz < lim; gz += STEP) {
      for (let gx = -lim; gx < lim; gx += STEP) {
        const x = gx + (frand() - 0.5) * STEP, z = gz + (frand() - 0.5) * STEP;
        const pick = frand();
        const h = H(x, z);
        if (h < 2.5 * KH) continue;
        const slope = Math.hypot(H(x + 4, z) - H(x - 4, z), H(x, z + 4) - H(x, z - 4)) / 8;
        // dense sur les balmes et dans les jardins clos, épars ailleurs
        const inGarden = slope <= 0.25 && ctx.gardenAt?.(x, z);
        if (pick > (slope > 0.45 ? 0.75 : slope > 0.25 ? 0.4 : inGarden ? 0.32 : 0.06)) continue;
        if (inWater(x, z) || inReserved(x, z) || onFic(x, z) || ctx.theatre?.covers(x, z) || ctx.pentesCovers?.(x, z)) continue;
        if (roadCells.has(Math.floor(x / RC) + ',' + Math.floor(z / RC))) continue;
        let hit = false;
        for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 2) : []) {
          if (x > b.minX - 2 && x < b.maxX + 2 && z > b.minZ - 2 && z < b.maxZ + 2) { hit = true; break; }
        }
        if (hit) continue;
        cand.push([x, z, 0.8 + frand() * 0.6, h]);
      }
    }
    // plafond (perf mobile) : tirage sur toute la carte, pas dans l'ordre du
    // balayage (tout finissait au nord) ; le cœur de la ville (Fourvière,
    // Croix-Rousse, là où l'on joue) passe avant la périphérie
    const core = (t) => Math.hypot(t[0] + 250 * K, t[1] + 200 * K) < 800 * K;
    const nCore = cand.filter(core).length;
    const kCore = Math.min(1, (CAP * 0.65) / Math.max(1, nCore));
    const kOut = Math.min(1, (CAP - Math.min(nCore, CAP * 0.65)) / Math.max(1, cand.length - nCore));
    for (const t of cand) if (frand() < (core(t) ? kCore : kOut)) valid.push(t);
  }
  // Platanes des squares (squares.js planPlacesLyon) : positions calculées,
  // ajoutés EN DERNIER (les tirages de rand() des arbres d'avant ne bougent pas)
  for (const t of ctx.extraTreeSpots ?? []) valid.push(t);
  if (valid.length === 0) return;
  // Teintes tirées ICI, dans l'ordre et avec les mêmes générateurs qu'avant
  // (2 tirages par arbre ; `rand` est partagé avec la suite de la
  // construction) : les arbres retirés plus bas consomment quand même les
  // leurs, la séquence ne bouge pas
  const hsl = valid.map((t, i) => { const rr = i < nBase ? rand : frand; return [0.28 + rr() * 0.06, 0.32 + rr() * 0.12]; });
  valid.forEach((t, i) => { t.base = i < nBase; t.hsl = hsl[i]; });
  if (full) { let k = 0; for (const t of valid) if (!onRoad(t[0], t[1])) valid[k++] = t; valid.length = k; }

  // ARBRES RÉELS (17/12/2026, world/arbresLidar.js) : là où le LiDAR de la
  // Métropole couvre la carte, les arbres inventés laissent la place aux
  // vrais — position, hauteur et largeur de couronne relevées. Restent
  // dessinés à la main : les places habillées (plans de squares.js).
  // BELLECOUR prend ses VRAIS arbres (23/12/2026) : doubles rangées au nord et
  // à l'est, mail de tilleuls au sud, platanes de l'ouest ; `bellePris`
  // (shared/bellecour.js) garde l'esplanade et les lieux de jeu dégagés.
  const L = ctx.arbresLidar;
  if (L && full) {
    const tL = performance.now();
    const B = ctx.bellecourRect, plans = Object.values(ctx.placePlans ?? {});
    const bx = L.box, inLidar = (x, z) => x > bx.x0 + 20 && x < bx.x1 - 20 && z > bx.z0 + 20 && z < bx.z1 - 20;
    const surPlace = (x, z) => { // [u, v] dans la place (marge de la zone réservée comprise), sinon null
      if (!B || !ctx.belleRot) return null;
      const [u, v] = versPlace(x, z, ctx.belleRot);
      return u > B.minX - 4.5 && u < B.maxX + 4.5 && v > B.minZ - 4.5 && v < B.maxZ + 4.5 ? [u, v] : null;
    };
    const dessine = (x, z) => plans.some((p) => p.has?.(x, z));
    const garde = valid.filter((t) => !inLidar(t[0], t[1]) || dessine(t[0], t[1]));
    const retires = valid.length - garde.length;
    let poses = 0;
    const rejet = {};
    const non = (k) => { rejet[k] = (rejet[k] ?? 0) + 1; };
    // parcs (Rosaire) : zones réservées aux bâtiments, pas aux arbres
    const inPark = (x, z) => (ctx.parkRects ?? []).some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
    // HOUPPIER AU-DESSUS D'UNE RUE (21/12/2026) : la cime relevée tombe sur la chaussée, le tronc est au
    // bord — l'arbre était rejeté, et les montées de Fourvière sortaient en saignées nues dans le bois. On
    // cherche son pied au bord de la rue (jusqu'à un rayon de couronne + 2 m) ; le houppier la recouvre.
    const DIRS = [[1, 0], [0.707, 0.707], [0, 1], [-0.707, 0.707], [-1, 0], [-0.707, -0.707], [0, -1], [0.707, -0.707]];
    // les vrais arbres ne consomment aucun rand() : eau d'aujourd'hui (les quais rendus à la terre
    // gardent leurs platanes), pas contre le muret (bouquinistes) ni sur une passerelle
    const W = ctx.waterMask;
    const mouille = (x, z) => {
      if (!W) return inWater(x, z);
      if (W.isWater(x, z)) return true;
      const pres = W.isWater(x + 6, z) || W.isWater(x - 6, z) || W.isWater(x, z + 6) || W.isWater(x, z - 6);
      return (pres && (ctx.rive?.lire(x, z)?.d ?? 9) < 1.9) || !!ctx.surPasserelle?.(x, z);
    };
    const libre = (x, z) => !onRoad(x, z) && !mouille(x, z) && !ctx.onTram?.(x, z) && !onFicelle(x, z);
    const auBord = (x, z, r) => {
      for (let d = 2; d <= r + 2; d += 1.5) {
        for (const [ux, uz] of DIRS) if (libre(x + ux * d, z + uz * d) && libre(x + ux * (d + 0.8), z + uz * (d + 0.8))) return [x + ux * (d + 0.8), z + uz * (d + 0.8)];
      }
      return null;
    };
    let deplaces = 0;
    for (let i = 0; i < L.n; i++) {
      let x = L.x[i], z = L.z[i];
      const h = L.h[i];
      if (h < 4) { non('petit'); continue; }
      if (ctx.foy?.sansArbre(x, z)) { non('maison'); continue; } // (Sainte-Foy : ces cimes sont des toits, le jardin est planté à la main)
      if (dessine(x, z)) { non('dessine'); continue; }
      if (mouille(x, z)) { non('eau'); continue; }
      const surB = surPlace(x, z);
      if (surB && bellePris(...surB, 1.2, L.r[i])) { non('bellecour'); continue; }
      if (!surB && inReserved(x, z) && !inPark(x, z)) { non('reserve'); continue; }
      if (onFicelle(x, z)) { non('ficelle'); continue; }
      if (onRoad(x, z)) {
        const b = h >= 7 ? auBord(x, z, Math.min(7, L.r[i])) : null;
        if (!b || dessine(b[0], b[1]) || (inReserved(b[0], b[1]) && !inPark(b[0], b[1]) && !surPlace(b[0], b[1]))) { non('rue'); continue; }
        x = b[0]; z = b[1]; deplaces++;
      }
      if (ctx.onTram?.(x, z)) { non('voie'); continue; }
      if (ctx.theatre?.covers(x, z) || ctx.pentesCovers?.(x, z)) { non('theatre-escalier'); continue; }
      if (ctx.fourviere && presTrace(x, z, 2)) { non('vtt'); continue; } // (courses de VTT : passage libre)
      if (ctx.emprisesConfluence?.some((b) => x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1)) { non('confluence'); continue; }
      // vraie forme de l'obstacle (colShape.js) : la boîte d'un mur de
      // jardin en biais couvre une bande entière de la balme
      let hit = false;
      for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1.5) : []) {
        if (b.poly || b.maxY - b.minY <= 0.4) continue;
        if (touchesXZ(b, x, z, 0.7)) { hit = true; break; }
      }
      if (hit) { non('obstacle'); continue; }
      const ty = ctx.terrainHeight?.(x, z) ?? 0;
      if (ty < -0.5) { non('lit'); continue; }
      // échelle : hauteur relevée / gabarit ; couronne élargie ou serrée
      // d'après le houppier mesuré (un platane d'alignement taillé est plus
      // étroit qu'un chêne de la balme)
      const sc = Math.max(0.55, h / ARBRE_H);
      const sx = sc * Math.min(1.6, Math.max(0.65, L.r[i] / (ARBRE_R * sc)));
      // teinte par hachage entier de la position (aucun tirage)
      const hh = ((Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663)) >>> 0) / 4294967296;
      const t = [x, z, sc, Math.max(0, ty)];
      t.base = false; t.lidar = true; t.sx = sx; t.hsl = [0.28 + hh * 0.06, 0.32 + ((hh * 7.3) % 1) * 0.12];
      garde.push(t);
      poses++;
    }
    valid.length = 0;
    for (const t of garde) valid.push(t);
    ctx.arbresLidarStats = { lidar: L.n, poses, deplaces, inventesRetires: retires, total: valid.length, rejet, ms: Math.round(performance.now() - tL) };
    console.info('🌳 Arbres réels (LiDAR 2023, Métropole de Lyon)', JSON.stringify(ctx.arbresLidarStats));
  }

  // écorce de platane tachetée (trees.js) plutôt qu'un brun uni
  // relief d'une écorce photographiée (Poly Haven CC0) sous les plaques peintes du platane
  const trunkMat = swapMap(new THREE.MeshLambertMaterial({ map: planeBarkTexture() }), 'ecorce', { normalOnly: true, normalScale: 1.4 });
  // tronc + charpentières (world/trees.js) ; l'hiver, tronc seul : la couronne nue porte les siennes
  const trunkGeo = currentSeason() === 'hiver' ? bareTrunkGeometry() : treeTrunkGeometry();
  fonduProche(trunkMat, 'tronc');
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, valid.length);
  trunkMat.userData.noSeason = true;
  const trunkWhite = new THREE.Color(1, 1, 1), trunkEver = new THREE.Color(0.2, 0.12, 0.09);

  // HIVER (décembre → février) : platanes DÉPOUILLÉS, comme sur les quais en
  // vrai — couronne de branches nues au lieu du houppier (photo de Polo)
  const bare = currentSeason() === 'hiver';
  const foliageGeo = bare ? bareCrownGeometry() : treeCrownGeometry(); // houppier en grappe, ombrage cuit
  // (copie : le matériau d'hiver sert aussi au sous-bois et au bas-port, qui n'ont pas de version lointaine)
  const foliageMat = fonduProche(bare ? bareCrownMaterial().clone() : treeFoliageMaterial(0x5b8a3f), bare ? 'nu' : 'feuillu'); // cartes de feuilles (trees.js)
  // PERSISTANTS DES COLLINES (11/12/2026) : les bois de Fourvière et des
  // balmes mêlent chênes verts, pins et cèdres aux feuillus. Sans eux, en
  // hiver la colline vue des quais n'était qu'une pelouse (rameaux nus,
  // imposteurs presque transparents). Choix par hachage de la position (la
  // séquence rand() ne bouge pas) : ~45 % des arbres plantés sur les pentes.
  const isEver = (t) => {
    if (t[4] === true) return true; // persistants explicitement plantés sur l’île
    if (t.base || !(t[3] > 4 * KH)) return false;
    const hh = Math.sin(t[0] * 12.9898 + t[1] * 78.233) * 43758.5453;
    return hh - Math.floor(hh) < 0.3; // 0,45 avant le 21/12/2026 : la colline faisait plantation de sapins
  };
  const ever = valid.map(isEver);
  const nEver = ever.filter(Boolean).length, nDec = valid.length - nEver;
  const foliage = new THREE.InstancedMesh(foliageGeo, foliageMat, Math.max(1, nDec));
  // cèdres en étages (trees.js, 14/12/2026) : teinte = couleur d'instance
  const everMat = fonduProche(everFoliageMaterial(), 'cedre');
  everMat.userData.noSeason = true; // persistants : ni roux ni nus
  const everFoliage = new THREE.InstancedMesh(everCrownGeometry(), everMat, Math.max(1, nEver));

  // LOD LOINTAIN (22/12/2026, arbresLoin.js) : la PHOTO de ces mêmes arbres,
  // éclairée et enneigée pareil, en fondu tramé entre FONDU0 et FONDU1. La
  // marge de 8 m couvre le tri d'instlod.js, refait tous les 6 m parcourus.
  const PROCHE = FONDU1 + 8, LOIN = FONDU0 - 8;
  const ecorce = planeBarkTexture();
  const billF = imposteurArbre(ctx.renderer, [
    // tronc : la couleur d'instance est celle du houppier, l'écorce d'été est donc ramenée à son brun
    { geo: trunkGeo, y: 1.2, map: ecorce, coul: bare ? null : new THREE.Color(1, 0.55, 0.6) },
    { geo: foliageGeo, y: 3.6, sy: 0.95, map: foliageMat.map, test: foliageMat.map ? 0.5 : 0, neige: bare ? NEIGE_NU : 1 },
  ], { color: foliageMat.color, noSeason: bare, densite: bare ? 0.84 : 1.1 }); // (ramure : l'arbre en volume s'éclaircit aussi avec la distance)
  const billE = imposteurArbre(ctx.renderer, [
    { geo: trunkGeo, y: 1.2, map: ecorce, coul: new THREE.Color(1, 0.44, 0.47) },
    { geo: everFoliage.geometry, y: 3.7, sy: 1.1, map: everMat.map, test: everMat.map ? 0.5 : 0, neige: everMat.map ? NEIGE_CEDRE : 1 },
  ], { noSeason: true });
  ctx.photosArbres = { feuillu: billF, persistant: billE }; // (les mêmes pour les bois des Monts d'Or, orArbres.js)
  const billGeo = billF.geo, everGeo = billE.geo, billMat = billF.mat;
  const billboards = new THREE.InstancedMesh(billGeo, billMat, Math.max(1, nDec));
  billboards.userData.noShadow = true;
  const everBill = new THREE.InstancedMesh(everGeo, billE.mat, Math.max(1, nEver));
  everBill.userData.noShadow = true;
  everBill.frustumCulled = false;
  // Pas de culling global : la sphère englobante de l'InstancedMesh est
  // calculée au premier rendu, quand toutes ses instances sont encore à
  // zéro (sphère nulle sur Bellecour) — les arbres lointains disparaissaient
  // dès qu'on ne regardait pas vers le centre. Le vertex shader est léger.
  billboards.frustumCulled = false;

  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  // Copies COMPLÈTES des imposteurs pour la photo de la ville lointaine
  // (farCity.js, paliers Moyen / Bas) : lodInstances ne garde dans le tampon
  // que les arbres à portée, et la colline boisée y sortait chauve
  const farBare = new THREE.InstancedMesh(billGeo, billMat, Math.max(1, nDec));
  const farEver = new THREE.InstancedMesh(everGeo, everBill.material, Math.max(1, nEver));
  for (const f of [farBare, farEver]) { f.visible = false; f.frustumCulled = false; f.userData.noShadow = true; f.userData.noCull = true; f.name = 'arbres-lointains'; }
  let jd = 0, je = 0;
  // photo de la ville lointaine : seulement les bois des collines (sans eux
  // la colline sortait chauve) ; les 90 000 arbres réels de la ville plate y
  // flottaient en voiles fantômes au-dessus de l'horizon
  let jfd = 0, jfe = 0;
  const farKeep = (t) => !L || (t[3] ?? 0) > 4 * KH;
  const arbresOmbre = [];
  const arbresSon = [];
  const rangFeuillage = new Int32Array(valid.length), hautArbre = new Float32Array(valid.length); // (casse.js : arbres abattus en voiture)
  valid.forEach((t, i) => {
    let [x, z, s, ty = 0] = t;
    // BOIS DES COLLINES (11/12/2026) : chênes, platanes et cèdres de 15 à
    // 20 m qui ferment la canopée (Rosaire, balmes) — à l'échelle d'un arbre
    // d'alignement, la colline vue des quais sortait en pelouse piquetée
    // (les arbres du LiDAR ont déjà leur vraie taille)
    if (!t.base && !t.lidar && ty > 4 * KH) s *= 1.75;
    // largeur de couronne relevée (LiDAR) ; sinon celle du gabarit
    let sx = t.lidar ? t.sx : s;
    // sous le belvédère de Fourvière : la cime reste sous le parapet
    const BV = ctx.belvedere;
    if (BV && x > BV.x - 6 && x < BV.x + 110 && z > BV.z0 && z < BV.z1) {
      BV.y ??= Math.max(0, ctx.terrainHeight?.(BV.x - 8, (BV.z0 + BV.z1) / 2) ?? 0);
      const s0 = s;
      s = Math.max(0.35, Math.min(s, (BV.y - 1.5 - ty) / 7));
      sx *= s / s0;
    }
    // tronc : un grand arbre n'a pas un fût proportionnel à sa hauteur (un
    // platane de 20 m a ~1 m de diamètre, pas 1,6) — épaisseur en s^0,6
    const st = t.lidar ? Math.pow(s, 0.6) : s;
    m.makeScale(st, s, st);
    m.setPosition(x, ty + 1.2 * s, z);
    hautArbre[i] = 6.5 * s; rangFeuillage[i] = ever[i] ? -je - 1 : jd;
    trunks.setMatrixAt(i, m);
    // ombres de ville (render/ombresVille.js) : houppier feuillu = disque [x, z, hauteur, rayon] posé au BAS
    // de la couronne — à la cime, le feuillage se retrouvait sous son propre plafond d'ombre (arbres noirs)
    if (ever[i] || !bare) arbresOmbre.push(x, z, ty + 2.6 * s, 2.0 * sx);
    arbresSon.push(x, z, ever[i] ? 1 : 0); // ambiance sonore (ambiance.js) : tous les arbres
    // écorce : celle du platane pour les feuillus, brun-rouge sombre et
    // sans plaques claires pour les cèdres (couleur d'instance)
    trunks.setColorAt(i, ever[i] ? trunkEver : trunkWhite);
    col.setHSL(t.hsl[0], 0.45, t.hsl[1]); // tirée plus haut (ordre des tirages inchangé)
    if (ever[i]) {
      // chêne vert / pin : houppier plus haut et plus sombre, tout l'hiver
      // cèdre bleu-vert (linéaire ; le matériau est blanc) — sans le
      // double assombrissement d'avant, qui en faisait des boules noires
      const k = 0.85 + (col.r * 7 % 1) * 0.3;
      col.setRGB(0.17 * k, 0.27 * k, 0.19 * k);
      m.makeScale(sx * 1.05, s * 1.1, sx * 1.05);
      m.setPosition(x, ty + 3.7 * s, z);
      everFoliage.setMatrixAt(je, m);
      everFoliage.setColorAt(je, col);
      m.makeScale(sx * 1.05, s, sx * 1.05);
      m.setPosition(x, ty, z);
      everBill.setMatrixAt(je, m);
      everBill.setColorAt(je, col);
      const fk = farKeep(t);
      if (fk) farEver.setMatrixAt(jfe, m);
      if (fk) farEver.setColorAt(jfe++, col);
      je++;
      return;
    }
    m.makeScale(sx, s * 0.95, sx);
    m.setPosition(x, ty + 3.6 * s, z);
    foliage.setMatrixAt(jd, m);
    m.makeScale(sx, s, sx);
    m.setPosition(x, ty, z);
    billboards.setMatrixAt(jd, m);
    const fk = farKeep(t);
    if (fk) farBare.setMatrixAt(jfd, m);
    // (le hasard est tiré dans les deux saisons : le placement aval ne bouge pas)
    if (bare) col.setHSL(0.1, 0.06, 0.82 + (col.r * 13 % 1) * 0.14); // la teinte est dans les sommets (écorce, rameaux)
    foliage.setColorAt(jd, col);
    billboards.setColorAt(jd, col);
    if (fk) farBare.setColorAt(jfd++, col);
    jd++;
  });
  farBare.count = Math.max(1, jfd); farEver.count = Math.max(1, jfe);
  ctx.scene.add(trunks, foliage, billboards, farBare);
  ctx.arbresPlats = nEver ? [billboards, everBill] : [billboards]; // (render/retros.js)
  (ctx.farCityExtras ??= []).push(farBare);
  if (nEver) { ctx.scene.add(farEver); ctx.farCityExtras.push(farEver); }
  if (nEver) {
    ctx.scene.add(everFoliage, everBill);
    lodInstances(everFoliage, { maxD: PROCHE });
    lodInstances(everBill, { minD: LOIN, maxD: () => ctx.viewDistance ?? 2400 });
  }
  ctx.treeSpots = valid; // (bancs d'essai)
  ctx.arbresCasse = { trunks, foliage, everFoliage, rang: rangFeuillage, haut: hautArbre, nu: bare };
  ctx.arbresOmbre = new Float32Array(arbresOmbre);
  ctx.arbresSon = new Float32Array(arbresSon);
  // canopée peinte sur le sol au loin (greens.js) : les bois vus d'en haut
  paintCanopy(ctx, valid, ever);
  // Arbres en volume jusqu'à FONDU1, imposteurs au-delà (jusqu'à la portée
  // de vue) : seules les instances à portée partent au GPU (render/instlod.js)
  lodInstances(trunks, { maxD: PROCHE });
  lodInstances(foliage, { maxD: PROCHE });
  lodInstances(billboards, { minD: LOIN, maxD: () => ctx.viewDistance ?? 2400 });
}

// Cellule de commerce répétable : vitrine profonde, porte, enseigne et store.
// Une unité représente environ 4,5 m de façade.
// Devanture (un module de 4,5 m) : pilastres de pierre, bandeau d'enseigne,
// store rayé, vitrine avec étagères éclairées, porte vitrée. Renvoie aussi
// la carte ÉMISSIVE assortie : la nuit, seuls la vitrine, la porte et les
// lettres de l'enseigne s'allument (avant, tout le rez-de-chaussée luisait
// comme un bloc orange uni).
// HUIT COMMERCES dans un atlas (2 × 4 cases de 192 × 128) : un seul
// maillage, une seule texture pour tous les rez-de-chaussée de la ville,
// mais chaque module de vitrine (4,5 m) pioche son commerce. Carte émissive
// assortie : la nuit, seules l'enseigne, la vitrine et la porte s'allument.
// STORES BANNES ET ENSEIGNES EN DRAPEAU : le volume des devantures (elles
// ne sont sinon qu'une image plaquée sur le mur). Toile rayée aux couleurs
// du commerce, inclinée vers la rue, lambrequin festonné ; enseigne
// perpendiculaire à la façade qui s'éclaire la nuit (croix verte des
// pharmacies, carotte rouge des tabacs). Instancié : 3 draw calls.
// Devanture posée sur un mur MITOYEN (collé au mur d'un voisin) : vitrine,
// store, enseigne et pas de porte donneraient dans l'immeuble d'à côté
function notOnPartyWall(ctx) {
  const party = partyTest(ctx);
  // les bouts EXACTS du mur : le test reconnaît le mur lui-même à ses bouts
  return (s) => !s.wall || !party(...s.wall);
}

function buildShopVolumes(ctx, spots) {
  spots = spots.filter(notOnPartyWall(ctx));
  const awn = spots.filter((s) => s.awning), flags = spots.filter((s) => s.flag);
  const night = { value: 0 };
  ctx.updatables.push(() => { night.value = Math.max(0, (ctx.env?.night ?? 0) - 0.15); });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  if (awn.length) {
    // toile rayée (rayures blanches sur la couleur d'instance)
    const c = document.createElement('canvas');
    c.width = 64; c.height = 8;
    const g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4efe4' : '#ffffff'; g.fillRect(i * 8, 0, 8, 8); }
    const stripe = new THREE.CanvasTexture(c);
    stripe.colorSpace = THREE.SRGBColorSpace;
    stripe.wrapS = THREE.RepeatWrapping;
    // toile inclinée (1 m de projection) + lambrequin festonné (local :
    // x le long de la façade, z vers la rue, y vers le haut)
    const parts = [];
    const canvas = new THREE.PlaneGeometry(1, 1.15, 1, 1);
    canvas.rotateX(-Math.PI / 2 + 0.5);
    canvas.translate(0, -0.27, 0.5);
    parts.push(canvas);
    const val = new THREE.PlaneGeometry(1, 0.28, 12, 1);
    const p = val.attributes.position;
    for (let i = 0; i < p.count; i++) {
      // festons : le bas ondule
      if (p.getY(i) < 0) p.setY(i, p.getY(i) - 0.06 * Math.abs(Math.sin(p.getX(i) * Math.PI * 6)));
    }
    val.translate(0, -0.68, 1.03);
    parts.push(val);
    const geo = mergeGeometries(parts.map((g2) => g2.toNonIndexed()));
    const uv = geo.attributes.uv, pp = geo.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pp.getX(i) * 6, 0.5);
    const mat = new THREE.MeshLambertMaterial({ map: stripe, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, awn.length);
    awn.forEach((s, i) => {
      q.setFromAxisAngle(UP, Math.atan2(s.nx, s.nz));
      m.compose(v.set(s.x + s.nx * 0.05, s.y + 2.75, s.z + s.nz * 0.05), q, sc.set(Math.max(1, s.w - 0.5), 1, 1));
      mesh.setMatrixAt(i, m);
      col.set(SHOPS[s.shop].awn[0]);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = true;
    mesh.name = 'stores-bannes';
    ctx.scene.add(mesh);
    lodInstances(mesh, { maxD: 450 }); // seules les devantures proches partent au GPU
  }
  // enseignes en drapeau : potence, croix, carotte, plaques à pictogramme
  buildEnseignes(ctx, flags, night);
}

const SHOPS = [
  { nom: 'BOULANGERIE', kind: 'pain', band: '#5a3a22', ink: '#f2d28a', awn: ['#c98b3a', '#f3e6c8'], goods: ['#d9a35a', '#c27b3a', '#f0d79a', '#a8662c'] },
  { nom: 'PHARMACIE', kind: 'boites', band: '#e9efe9', ink: '#1f8a4c', awn: ['#2e9e5b', '#eef3ee'], goods: ['#e8eef2', '#9fc7d8', '#d64b4b', '#ffffff'], cross: true },
  { nom: 'TABAC PRESSE', kind: 'presse', band: '#262b36', ink: '#f2f2f2', awn: ['#c43c35', '#262b36'], goods: ['#3a6db0', '#e0b04a', '#c43c35', '#eaeaea'], carotte: true },
  { nom: 'LIBRAIRIE', kind: 'livres', band: '#2c3b2c', ink: '#e8dcb8', awn: ['#4b6b3e', '#e8dcb8'], goods: ['#7a3b2e', '#2e4a6b', '#c9a548', '#4b6b3e', '#e8e0d0'] },
  { nom: 'BOUCHON LYONNAIS', kind: 'salle', terrasse: true, band: '#5c1d1d', ink: '#f0d9a0', awn: ['#b22b2b', '#f2ead8'], goods: ['#f2ead8', '#b22b2b', '#3a2a20'], vichy: true },
  { nom: 'FLEURISTE', kind: 'fleurs', band: '#3f5a3a', ink: '#f7e9f0', awn: ['#d86a9a', '#f7eef2'], goods: ['#e04b7a', '#f2c94c', '#ffffff', '#9b59b6', '#5aa05a'] },
  { nom: 'CAFÉ DES GONES', kind: 'cafe', terrasse: true, band: '#1f3242', ink: '#f2cf72', awn: ['#1f5a7a', '#efe5d1'], goods: ['#6b4a2f', '#e8e0d0', '#c0533f', '#d9a35a'] },
  { nom: 'MODE', kind: 'mode', band: '#141414', ink: '#ffffff', awn: ['#141414', '#e9e4dc'], goods: ['#c0c0c8', '#8a2f45', '#2f4a8a', '#e9e4dc'] },
  ...DEVANTURES, // (rangs = commerces.js RANGS)
];
// Cellule de fenêtre unique, répétée tous les 3 m. Quasi blanche : elle est
// multipliée par la teinte (vertex color) de chaque bâtiment.
// Cellule d'étage haussmannien (1 fenêtre, répétée tous les 3 m). Quasi
// blanche : multipliée par la teinte (vertex color) de chaque immeuble.
export function makeFacadeTexture() {
  const S = 256;
  const k = S / 128; // facteur d'échelle des détails « en pixels »
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d');

  // Pierre de taille : fond + grain multi-échelle (taches larges et douces,
  // puis piqueté fin) pour casser l'aplat vu de près comme de loin
  g.fillStyle = '#f3eee4';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const r = 12 * k + Math.random() * 26 * k;
    const warm = Math.random() < 0.5;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, warm ? 'rgba(214, 200, 172, 0.16)' : 'rgba(236, 234, 228, 0.18)');
    grad.addColorStop(1, 'rgba(220, 210, 190, 0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 1600; i++) {
    const v = 218 + Math.random() * 32;
    g.fillStyle = `rgba(${v}, ${v - 4}, ${v - 12}, 0.25)`;
    g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  // Joints verticaux d'appareillage : demi-décalage entre le haut et le bas
  // de la cellule, comme des pierres posées en quinconce
  g.fillStyle = 'rgba(150, 140, 120, 0.28)';
  for (const [jx, y0, y1] of [
    [S * 0.5, 0, S * 0.1], [S * 0.25, S * 0.9, S], [S * 0.75, S * 0.9, S],
  ]) {
    g.fillRect(jx - k * 0.5, y0, k, y1 - y0);
  }
  // Refend horizontal entre étages (joint de pierre + ombre + rehaut)
  g.fillStyle = 'rgba(120, 110, 92, 0.55)';
  g.fillRect(0, S - 4 * k, S, 3 * k);
  g.fillStyle = 'rgba(255, 255, 255, 0.5)';
  g.fillRect(0, S - k, S, k);
  // Ombre portée douce sous le refend de l'étage supérieur
  const topShade = g.createLinearGradient(0, 0, 0, S * 0.07);
  topShade.addColorStop(0, 'rgba(90, 82, 66, 0.22)');
  topShade.addColorStop(1, 'rgba(90, 82, 66, 0)');
  g.fillStyle = topShade;
  g.fillRect(0, 0, S, S * 0.07);

  const wx = S * 0.27, ww = S * 0.46;
  const wy = S * 0.12, wh = S * 0.6;

  // Bandeau d'appui sous la fenêtre
  g.fillStyle = 'rgba(150, 140, 120, 0.5)';
  g.fillRect(wx - 6 * k, wy + wh + 2 * k, ww + 12 * k, 4 * k);

  // Coulures de pluie sous l'appui : traînées sombres translucides de
  // longueurs irrégulières, resserrées vers les extrémités du bandeau
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const cx = wx - 4 * k + (ww + 8 * k) * t + (Math.random() - 0.5) * 4 * k;
    const len = S * (0.05 + Math.random() * 0.1) * (i === 0 || i === 8 ? 1.5 : 1);
    const drip = g.createLinearGradient(0, wy + wh + 6 * k, 0, wy + wh + 6 * k + len);
    drip.addColorStop(0, 'rgba(96, 88, 72, 0.28)');
    drip.addColorStop(1, 'rgba(96, 88, 72, 0)');
    g.fillStyle = drip;
    g.fillRect(cx, wy + wh + 6 * k, k * (0.8 + Math.random()), len);
  }

  // Encadrement en pierre saillante (clair dessus/gauche, ombré dessous/droite)
  g.fillStyle = '#fbf7ee';
  g.fillRect(wx - 5 * k, wy - 5 * k, ww + 10 * k, wh + 10 * k);
  g.fillStyle = 'rgba(110, 100, 84, 0.45)';
  g.fillRect(wx - 5 * k, wy + wh + 3 * k, ww + 10 * k, 2 * k);
  g.fillRect(wx + ww + 3 * k, wy - 5 * k, 2 * k, wh + 10 * k);
  // Clé de voûte stylisée au-dessus
  g.fillStyle = '#fdfaf2';
  g.fillRect(wx + ww / 2 - 5 * k, wy - 9 * k, 10 * k, 8 * k);
  // Linteau légèrement sali sous la clé de voûte
  g.fillStyle = 'rgba(120, 110, 92, 0.18)';
  g.fillRect(wx - 5 * k, wy - 2 * k, ww + 10 * k, 2 * k);

  // Vitre sombre avec dégradé de reflet de ciel
  const grad = g.createLinearGradient(0, wy, 0, wy + wh);
  grad.addColorStop(0, '#5b6675');
  grad.addColorStop(0.5, '#3c4654');
  grad.addColorStop(1, '#2c343f');
  g.fillStyle = grad;
  g.fillRect(wx, wy, ww, wh);
  // Reflet diagonal
  g.fillStyle = 'rgba(170, 200, 225, 0.22)';
  g.beginPath();
  g.moveTo(wx, wy);
  g.lineTo(wx + ww * 0.6, wy);
  g.lineTo(wx, wy + wh * 0.6);
  g.closePath();
  g.fill();
  // Petits carreaux : croisée principale + petits-bois plus fins
  g.fillStyle = 'rgba(245, 240, 230, 0.92)';
  g.fillRect(wx + ww / 2 - 1.5 * k, wy, 3 * k, wh);
  g.fillRect(wx, wy + wh / 2 - 1.5 * k, ww, 3 * k);
  g.fillStyle = 'rgba(245, 240, 230, 0.45)';
  g.fillRect(wx + ww * 0.25 - 0.5 * k, wy, k, wh);
  g.fillRect(wx + ww * 0.75 - 0.5 * k, wy, k, wh);
  g.fillRect(wx, wy + wh * 0.25 - 0.5 * k, ww, k);
  g.fillRect(wx, wy + wh * 0.75 - 0.5 * k, ww, k);

  // Garde-corps / balconnet en fer forgé devant l'appui
  g.strokeStyle = 'rgba(30, 32, 36, 0.8)';
  g.lineWidth = 1.4 * k;
  const ry0 = wy + wh + 6 * k, ry1 = ry0 + S * 0.12;
  g.beginPath();
  g.moveTo(wx - 6 * k, ry0); g.lineTo(wx + ww + 6 * k, ry0);
  g.moveTo(wx - 6 * k, ry1); g.lineTo(wx + ww + 6 * k, ry1);
  g.stroke();
  g.lineWidth = k;
  for (let bx = wx - 4 * k; bx <= wx + ww + 4 * k; bx += 5 * k) {
    g.beginPath();
    g.moveTo(bx, ry0); g.lineTo(bx, ry1);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Carte émissive de façade : une grille de fenêtres, ~60 % allumées au
// hasard (le reste noir), pour que la ville s'illumine la nuit SANS que
// chaque fenêtre soit allumée — comme en vrai. La grille se répète toutes
// les GRID fenêtres (repeat 1/GRID aligné sur les cellules de la façade).
const EMI_GRID = 6;
export function makeFacadeEmissive() {
  const cell = 42;
  const S = cell * EMI_GRID;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  const wx = cell * 0.27, ww = cell * 0.46, wy = cell * 0.12, wh = cell * 0.6;
  for (let gy = 0; gy < EMI_GRID; gy++) {
    for (let gx = 0; gx < EMI_GRID; gx++) {
      if (Math.random() > 0.6) continue; // ~60 % des fenêtres allumées
      const ox = gx * cell, oy = gy * cell;
      const grad = g.createLinearGradient(0, oy + wy, 0, oy + wy + wh);
      grad.addColorStop(0, '#fff1c8');
      grad.addColorStop(1, '#e6a94e');
      g.fillStyle = grad;
      g.fillRect(ox + wx, oy + wy, ww, wh);
      // Croisée sombre pour garder le dessin de la fenêtre
      g.fillStyle = '#000';
      g.fillRect(ox + wx + ww / 2 - 1.2, oy + wy, 2.4, wh);
      g.fillRect(ox + wx, oy + wy + wh / 2 - 1.2, ww, 2.4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / EMI_GRID, 1 / EMI_GRID); // 1 cellule = 1 fenêtre de façade
  return tex;
}

// Halle ouverte / immeuble sur pilotis (passages.js) : poteaux le long du
// contour (pas devant une entrée de voie : `b.portes`) et sous-face du
// volume, tournée vers le bas. Poteaux en pierre de la teinte du mur, à
// double face (16 triangles), un collider chacun.
function poteauxEtSousFace(ctx, tile, b, rings, y0, yBas, wallColor) {
  const pts = rings[0], pas = b.auvent ? 14 : 7, r = b.auvent ? 0.25 : 0.32;
  const portes = b.portes ?? [];
  const libre = (x, z) => {
    for (let k = 0; k < portes.length; k += 2) if (Math.hypot(portes[k] - x, portes[k + 1] - z) < (b.auvent ? 4.2 : 5.5)) return false;
    return true;
  };
  const col = wallColor.clone().multiplyScalar(0.85);
  const quad = (ax, az, bx, bz) => {
    // les deux faces : sens indifférent
    tile.wp.push(ax, y0, az, bx, y0, bz, bx, yBas, bz, ax, y0, az, bx, yBas, bz, ax, yBas, az,
      bx, y0, bz, ax, y0, az, ax, yBas, az, bx, y0, bz, ax, yBas, az, bx, yBas, bz);
    for (let k = 0; k < 2; k++) tile.wuv.push(-0.9, -0.9, -0.6, -0.9, -0.6, -0.6, -0.9, -0.9, -0.6, -0.6, -0.9, -0.6);
    for (let k = 0; k < 12; k++) tile.wc.push(col.r, col.g, col.b);
  };
  const poteau = (x, z) => {
    if (!libre(x, z)) return;
    quad(x - r, z - r, x + r, z - r); quad(x + r, z - r, x + r, z + r);
    quad(x + r, z + r, x - r, z + r); quad(x - r, z + r, x - r, z - r);
    ctx.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: y0, maxY: yBas });
  };
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) continue;
    const n = Math.max(1, Math.round(len / pas));
    for (let k = 0; k < n; k++) poteau(x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n);
  }
  // sous-face (plafond du passage), plus sombre
  try {
    const V = (r0) => r0.map(([x, z]) => new THREE.Vector2(x, z));
    const contour = V(pts), trous = rings.slice(1).map(V);
    const all = [...contour, ...trous.flat()];
    const tris = THREE.ShapeUtils.triangulateShape(contour, trous);
    if (b.auvent) { addVerriere(ctx, pts, tris, all, yBas); return; } // halle : verrière (halles.js)
    const c = wallColor.clone().multiplyScalar(0.45);
    for (const [a, bb, cc] of tris) {
      let A = all[a], B2 = all[bb], Cc = all[cc];
      // normale vers le bas : (B − A) × (C − A) en y < 0
      const ny = (Cc.x - A.x) * (B2.y - A.y) - (B2.x - A.x) * (Cc.y - A.y);
      if (ny > 0) [B2, Cc] = [Cc, B2];
      tile.rp.push(A.x, yBas, A.y, B2.x, yBas, B2.y, Cc.x, yBas, Cc.y);
      for (let k = 0; k < 3; k++) tile.rc.push(c.r, c.g, c.b);
    }
  } catch { /* contour dégénéré : pas de sous-face */ }
}

// ROTONDES D'ANGLE (world/rotondes.js) : hauteur du tambour au-dessus de la
// corniche, et choix de l'angle de rue d'un immeuble (null : aucun).
export const ROT_TAMBOUR = 3.4;
const rotPris = new Map(); // grille de 40 m : jamais deux rotondes voisines
function angleRotonde(pts, side, h, onRoadAt, ctx) {
  if (h < 13 || h > 33 || pts.length < 4 || pts.length > 40) return null;
  let best = null;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, pz] = pts[i], [ax, az] = pts[(i + n - 1) % n], [bx, bz] = pts[(i + 1) % n];
    const l0 = Math.hypot(px - ax, pz - az), l1 = Math.hypot(bx - px, bz - pz);
    if (l0 < 7 || l1 < 7) continue;
    const d0x = (px - ax) / l0, d0z = (pz - az) / l0, d1x = (bx - px) / l1, d1z = (bz - pz) / l1;
    if (Math.abs(d0x * d1x + d0z * d1z) > 0.5) continue; // angle de 60 à 120°
    const n0x = side * d0z, n0z = -side * d0x, n1x = side * d1z, n1z = -side * d1x;
    if (d1x * n0x + d1z * n0z > -0.2) continue; // angle saillant seulement
    let bxs = n0x + n1x, bzs = n0z + n1z;
    const bl = Math.hypot(bxs, bzs) || 1; bxs /= bl; bzs /= bl;
    // l'angle donne sur un carrefour, et chaque façade sur une rue
    const rue = (x, z, nx, nz) => onRoadAt(x + nx * 4, z + nz * 4) || onRoadAt(x + nx * 7, z + nz * 7) || onRoadAt(x + nx * 10, z + nz * 10);
    if (!rue(px, pz, bxs, bzs)) continue;
    if (!rue(px - d0x * 4, pz - d0z * 4, n0x, n0z) || !rue(px + d1x * 4, pz + d1z * 4, n1x, n1z)) continue;
    const score = Math.min(l0, l1);
    if (!best || score > best.score) best = { px, pz, bxs, bzs, score };
  }
  if (!best) return null;
  const hh = hash2(Math.round(best.px * 3) * 7919 + Math.round(best.pz * 3) * 104729);
  if (hh % 100 >= 42) return null; // ~4 angles de rue sur 10
  const key = Math.floor(best.px / 40) * 100003 + Math.floor(best.pz / 40);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const o = rotPris.get(key + dx * 100003 + dz);
    if (o && Math.hypot(o[0] - best.px, o[1] - best.pz) < 45) return null;
  }
  rotPris.set(key, [best.px, best.pz]);
  const R = Math.min(3.1, Math.max(2.2, best.score * 0.2));
  // centre en retrait sur la bissectrice : le fût couvre l'arête et ne
  // déborde des façades que d'une quarantaine de centimètres
  return { x: best.px - best.bxs * R * 0.9, z: best.pz - best.bzs * R * 0.9, R, bx: best.bxs, bz: best.bzs };
}

function hash2(n) {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
