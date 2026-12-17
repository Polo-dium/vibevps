import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withMatiere } from '../render/matieres.js';
import { lodInstances } from '../render/instlod.js';
import { plantTrees } from './trees.js';
import { addBox, addInvisibleWall, makeTextTexture } from './utils.js';
import { buildTraffic } from './traffic.js';
import { buildHuman } from './human.js';
import { CROWD, upgradeInPlace } from './avatars.js';
import { buildRoyalStatue, buildSaintExupery } from './statue.js';
import { buildStoneBridge } from './bridge.js';
import { audio } from '../audio.js';
import { createMusicSource, gainForDistance } from '../music.js';
import {
  WORLD_BOUND, BELLECOUR, ARCADE, RANGE, SAONE, RHONE, BRIDGE, MUR_PEINT,
  makeRand, riverCx, riverHalf,
} from './layout.js';
import { MAP } from './mapScale.js';
import { roadWetness } from '../render/road.js';

// Teintes réalistes des façades lyonnaises : ocres, crèmes, roses, saumons
const PALETTE = [
  '#d9c49a', '#e3d0ae', '#d8b183', '#cba57e', '#e0b894',
  '#d6c3a4', '#e6d7bb', '#c9a186', '#e2c1a0', '#d3b691',
];

export function buildCity(ctx) {
  const rand = makeRand(1337);
  buildGroundAndRivers(ctx);
  buildRoads(ctx);
  buildBellecour(ctx);
  buildBuildings(ctx, rand);
  buildSkyline(ctx, rand);
  buildMurPeint(ctx);
  buildLandmarks(ctx, rand);
  buildDecor(ctx, rand);
  buildPeniches(ctx);
  buildSilure(ctx, RHONE);
  buildGrandeRoue(ctx);
  buildFountain(ctx);
  buildStreetFurniture(ctx);
  buildTraboules(ctx, proceduralTraboules());
  buildTraffic(ctx, [SAONE, RHONE], CONFLUENCE_Z - 12);
  const CONF = {
    xL: SAONE.minX, xR: RHONE.maxX, x0: SAONE.maxX, x1: RHONE.minX,
    zStart: CONFLUENCE_Z, zTip: CONFLUENCE_Z + 96, zEnd: 280,
  };
  buildConfluence(ctx, CONF);
  // Pointe de terre = sol ; les deux fleuves convergent puis fusionnent
  composeRiverTerrain(ctx, [SAONE, RHONE], [], CONF);

  // Limites du monde — étendues à l'ouest pour rendre Fourvière jouable
  const WEST = -330;
  const EAST = WORLD_BOUND + 2;
  const NS = WORLD_BOUND + 2;
  for (const [x, z, w, d] of [
    [(WEST + EAST) / 2, -NS, EAST - WEST + 8, 4],
    [(WEST + EAST) / 2, NS, EAST - WEST + 8, 4],
    [WEST, 0, 4, NS * 2 + 8],
    [EAST, 0, 4, NS * 2 + 8],
  ]) {
    addInvisibleWall(ctx, { x, z, w, d, h: 80 });
  }
}

// Niveau de l'eau et du lit des fleuves : l'eau coule en contrebas des
// quais, les péniches passent sous les ponts, et on peut tomber dedans
// (les escaliers de quai permettent de remonter).
export const WATER_Y = -1.6;
export const BED_Y = -2.6;
// La Confluence : au sud de cette ligne, la Presqu'île s'arrête et l'eau
// des deux fleuves se rejoint en un grand plan d'eau ouvert.
export const CONFLUENCE_Z = 116;

function buildGroundAndRivers(ctx) {
  // Sol asphalte texturé, en trois bandes : les fleuves sont creusés, et la
  // bande centrale (Presqu'île) s'arrête à la Confluence
  const strips = [
    [-280, SAONE.minX, 280],
    [SAONE.maxX, RHONE.minX, CONFLUENCE_Z], // pointe de la Presqu'île
    [RHONE.maxX, 280, 280],
  ];
  for (const [x0, x1, zMax] of strips) {
    const w = x1 - x0;
    const h = zMax + 280;
    const t = makeAsphaltTexture();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(Math.max(1, Math.round(w / 6.2)), Math.round(h / 6.2));
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({ map: t })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((x0 + x1) / 2, 0, (zMax - 280) / 2);
    ground.userData.taggable = false;
    ctx.scene.add(ground);
  }

  for (const river of [SAONE, RHONE]) {
    buildRiverWorks(ctx, river, {
      halfLength: 280,
      zMax: CONFLUENCE_Z, // les fleuves s'arrêtent à la Confluence
      bridgesZ: [0, 76, -88],
      withArcs: river === SAONE,
      parapetHalf: WORLD_BOUND,
    });

    // Bandes de quai en pierre claire le long des berges
    for (const x of [river.minX - 2.2, river.maxX + 2.2]) {
      const quay = new THREE.Mesh(
        new THREE.PlaneGeometry(4, 270),
        new THREE.MeshLambertMaterial({ color: 0x8d8676 })
      );
      quay.rotation.x = -Math.PI / 2;
      quay.position.set(x, 0.011, 0);
      ctx.scene.add(quay);
    }
  }
}

// Tout l'aménagement d'un fleuve : lit en contrebas, eau animée, murs de
// quai en pierre, escaliers pour remonter de l'eau, parapets troués au
// droit des ponts, et de VRAIS ponts surélevés (rampes, parapets, piles)
// sous lesquels passent les péniches. Partagé procédural / mode OSM.
export function buildRiverWorks(ctx, band, {
  halfLength = 280, bridgesZ = [0], withArcs = false, parapetHalf = 134,
  zMin = null, zMax = null, bridgesOnly = false,
} = {}) {
  const z0 = zMin ?? -halfLength;
  const z1 = zMax ?? halfLength;
  const half = riverHalf(band);
  const W = half * 2;
  const cxAt = (z) => riverCx(band, z);
  const STEP = 3; // pas fin : virages lisses, pas de facettes visibles

  // Ruban horizontal (lit / eau) qui suit le tracé du fleuve
  function flatRibbon(y) {
    const pos = [], uv = [];
    for (let z = z0; z < z1; z += STEP) {
      const za = z, zb = Math.min(z + STEP, z1);
      const ca = cxAt(za), cb = cxAt(zb);
      pos.push(
        ca - half, y, za, ca + half, y, za, cb + half, y, zb,
        ca - half, y, za, cb + half, y, zb, cb - half, y, zb
      );
      const va = za / 6, vb = zb / 6;
      uv.push(0, va, 3, va, 3, vb, 0, va, 3, vb, 0, vb);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }

  // Mode « ponts seulement » : quand l'eau est rendue directement depuis les
  // polygones OSM (cityReal), le ruban centerline ne sert plus qu'aux ponts.
  if (!bridgesOnly) {
  const bed = new THREE.Mesh(flatRibbon(BED_Y + 0.01),
    new THREE.MeshLambertMaterial({ color: 0x27352b }));
  ctx.scene.add(bed);

  // Eau animée : deux couches qui défilent + reflet spéculaire
  const waterTex = makeWaterTexture();
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  const waterTex2 = makeWaterTexture();
  waterTex2.wrapS = waterTex2.wrapT = THREE.RepeatWrapping;
  const water = new THREE.Mesh(flatRibbon(WATER_Y), new THREE.MeshPhongMaterial({
    // spéculaire discret (sinon l'eau reflète le ciel gris vue d'en haut et se
    // confond avec le sol) → le bleu du fleuve ressort enfin
    map: waterTex, transparent: true, opacity: 0.97, specular: 0x3f6b78, shininess: 60,
  }));
  ctx.scene.add(water);
  const shimmer = new THREE.Mesh(flatRibbon(WATER_Y + 0.03), new THREE.MeshPhongMaterial({
    map: waterTex2, transparent: true, opacity: 0.28, specular: 0x9fc4d0,
    shininess: 60, depthWrite: false,
  }));
  shimmer.userData.noShadow = true;
  ctx.scene.add(shimmer);
  ctx.updatables.push((dt) => {
    waterTex.offset.y -= dt * 0.018;
    waterTex2.offset.y += dt * 0.011;
    waterTex2.offset.x += dt * 0.004;
  });

  // Murs de quai : ruban vertical le long de chaque berge + colliders par pas
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x8a8274 });
  for (const out of [-1, 1]) {
    const pos = [];
    for (let z = z0; z < z1; z += STEP) {
      const za = z, zb = Math.min(z + STEP, z1);
      const xa = cxAt(za) + out * half, xb = cxAt(zb) + out * half;
      const yb = BED_Y, yt = 0.05;
      if (out < 0) {
        pos.push(xa, yb, za, xa, yt, za, xb, yt, zb, xa, yb, za, xb, yt, zb, xb, yb, zb);
      } else {
        pos.push(xa, yt, za, xa, yb, za, xb, yb, zb, xa, yt, za, xb, yb, zb, xb, yt, zb);
      }
      ctx.colliders.push({
        minX: Math.min(xa, xb) - 0.35, maxX: Math.max(xa, xb) + 0.35,
        minY: BED_Y - 0.1, maxY: 0.02,
        minZ: za - 0.1, maxZ: zb + 0.1,
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    ctx.scene.add(new THREE.Mesh(g, wallMat));

    // Escaliers de quai : pour remonter quand on est tombé à l'eau
    for (const sz of [-56, 56]) {
      if (sz < z0 + 4 || sz > z1 - 4) continue;
      const bx = cxAt(sz) + out * half;
      for (let i = 0; i < 5; i++) {
        addBox(ctx, {
          x: bx - out * (0.9 + (4 - i) * 0.85), y: BED_Y, z: sz,
          w: 1.1, h: 0.52 * (i + 1), d: 2.4, color: 0x9a9284,
        });
      }
    }
  }

  // Parapets le long des berges (bas, non bloquants : on peut sauter à l'eau),
  // troués au droit des ponts
  const gaps = [...bridgesZ].sort((a, b) => a - b);
  const GAP = 6.2;
  const pMin = Math.max(z0, -parapetHalf), pMax = Math.min(z1, parapetHalf);
  const parapetMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });
  for (const out of [-1, 1]) {
    for (let z = pMin; z < pMax; z += STEP) {
      if (gaps.some((gz) => Math.abs(z + STEP / 2 - gz) < GAP)) continue;
      const za = z, zb = Math.min(z + STEP, pMax);
      const xa = cxAt(za) + out * half, xb = cxAt(zb) + out * half;
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 1.05, Math.hypot(xb - xa, zb - za) + 0.3), parapetMat
      );
      seg.position.set((xa + xb) / 2, 0.52, (za + zb) / 2);
      seg.rotation.y = -Math.atan2(xb - xa, zb - za);
      ctx.scene.add(seg);
    }
  }
  } // fin !bridgesOnly

  // Ponts surélevés (au centre courbe du fleuve) : tablier + rampes + piles
  const DECK_Y = 1.25;
  const pileMat = new THREE.MeshLambertMaterial({ color: 0x7a7264 });
  const bridgeStepMat = new THREE.MeshLambertMaterial({ color: 0xb3a68c });
  for (const bz of bridgesZ) {
    const bcx = cxAt(bz);

    // --- Vraie eau OSM (masque) : pont PERPENDICULAIRE au tracé local et
    // longueur MESURÉE berge à berge — fini les tabliers de travers qui
    // dépassent trop (ou pas assez) du lit.
    if (ctx.waterMask) {
      const m = (cxAt(bz + 10) - cxAt(bz - 10)) / 20; // pente locale dx/dz
      const yaw = Math.atan(m);
      const px = Math.cos(yaw), pz = -Math.sin(yaw); // axe du tablier
      const reach = (dir) => {
        let s = 2;
        while (s < half + 60 && ctx.waterMask.isWater(bcx + dir * px * s, bz + dir * pz * s)) s += 2;
        return s;
      };
      const endR = reach(1), endL = reach(-1);
      const OVER = 5.5; // le tablier mord sur chaque berge
      const len = endL + endR + OVER * 2;
      const midS = (endR - endL) / 2; // centre réel du fleuve à ce z
      const cx0 = bcx + px * midS, cz0 = bz + pz * midS;
      const place = (mesh, s, y) => {
        mesh.position.set(cx0 + px * s, y, cz0 + pz * s);
        mesh.rotation.y = yaw;
        mesh.userData.noShadow = false;
        ctx.scene.add(mesh);
      };
      // Vrai pont de pierre (arches, piles à becs, balustrade, lampadaires)
      ctx.bridgeLamps = ctx.bridgeLamps ?? [];
      ctx.bridgeLamps.push(...buildStoneBridge(ctx, {
        cx0, cz0, yaw, len, over: OVER, deckY: DECK_Y, bedY: BED_Y, waterY: WATER_Y,
      }));
      // Collision : AABB englobante du tablier tourné (marchable dessus)
      const ex = Math.abs(px) * len / 2 + Math.abs(pz) * 4.75;
      const ez = Math.abs(pz) * len / 2 + Math.abs(px) * 4.75;
      ctx.colliders.push({
        minX: cx0 - ex, maxX: cx0 + ex, minY: BED_Y, maxY: DECK_Y + 0.2,
        minZ: cz0 - ez, maxZ: cz0 + ez,
      });
      // Rampes d'accès en escalier aux deux extrémités (sur la berge)
      for (const dir of [-1, 1]) {
        const s0 = dir * (len / 2 - OVER / 2);
        for (let i = 1; i <= 6; i++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(0.9, i * 0.275, 9.5), bridgeStepMat);
          place(step, s0 + dir * (4.2 + (6 - i) * 0.85), (i * 0.275) / 2);
          const sx = cx0 + px * (s0 + dir * (4.2 + (6 - i) * 0.85));
          const sz2 = cz0 + pz * (s0 + dir * (4.2 + (6 - i) * 0.85));
          ctx.colliders.push({
            minX: sx - 0.8, maxX: sx + 0.8, minY: 0, maxY: i * 0.275,
            minZ: sz2 - 4.9, maxZ: sz2 + 4.9,
          });
        }
      }
      continue;
    }
    addBox(ctx, { x: bcx, y: DECK_Y, z: bz, w: W + 9, h: 0.4, d: 9.5, color: 0x8b8f99 });
    for (const [edge, out] of [[bcx - half, -1], [bcx + half, 1]]) {
      for (let i = 1; i <= 6; i++) {
        addBox(ctx, { x: edge + out * (4.7 + (6 - i) * 0.8), z: bz, w: 0.85, h: i * 0.275, d: 9.5, color: 0x7d828c });
      }
      const slopeLen = Math.hypot(5.3, 1.65);
      const slope = new THREE.Mesh(
        new THREE.BoxGeometry(slopeLen, 0.12, 9.5),
        new THREE.MeshLambertMaterial({ color: 0x848a94 })
      );
      slope.position.set(edge + out * 6.75, 0.85, bz);
      slope.rotation.z = -out * Math.atan2(1.65, 5.3);
      ctx.scene.add(slope);
    }
    for (const zr of [bz - 4.4, bz + 4.4]) {
      addBox(ctx, { x: bcx, y: DECK_Y + 0.4, z: zr, w: W + 9, h: 0.95, d: 0.4, color: 0x6f7884 });
    }
    for (const px of [bcx - W / 3, bcx + W / 3]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, DECK_Y - BED_Y, 8), pileMat);
      pile.position.set(px, (DECK_Y + BED_Y) / 2, bz);
      ctx.scene.add(pile);
    }
    if (withArcs && bz === 0) {
      const archMat = new THREE.MeshLambertMaterial({ color: 0x8a93a5 });
      for (const zr of [bz - 4.4, bz + 4.4]) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(((W + 9) / 2) * 0.92, 0.18, 8, 24, Math.PI), archMat
        );
        arc.scale.y = 0.42;
        arc.position.set(bcx, DECK_Y + 0.6, zr);
        ctx.scene.add(arc);
        for (let k = -2; k <= 2; k++) {
          const hgt = 5.6 * 0.42 * Math.cos(k / 3.4) * 2.3;
          const cable = new THREE.Mesh(new THREE.BoxGeometry(0.08, Math.max(0.6, hgt), 0.08), archMat);
          cable.position.set(bcx + k * 4.2, DECK_Y + 0.6 + Math.max(0.6, hgt) / 2, zr);
          ctx.scene.add(cable);
        }
      }
    }
  }
}

// Compose le terrain : lit des fleuves en contrebas + colline éventuelle
// (+ Confluence : pointe de terre entre les deux fleuves, puis fleuve unique).
// À appeler après buildFourviere (qui pose ctx.terrainHeight = colline).
export function composeRiverTerrain(ctx, bands, extraRects = [], conf = null) {
  const prev = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    // Zone de Confluence : la pointe de terre est du sol, tout le reste (les
    // deux fleuves qui convergent + le fleuve unique au sud) est de l'eau
    if (conf && z >= conf.zStart && z <= conf.zEnd && x > conf.xL && x < conf.xR) {
      const cxc = (conf.x0 + conf.x1) / 2;
      if (z <= conf.zTip) {
        const halfW = ((conf.x1 - conf.x0) / 2) * (conf.zTip - z) / (conf.zTip - conf.zStart);
        if (Math.abs(x - cxc) < halfW - 0.4) return 0; // pointe de terre
      }
      return BED_Y;
    }
    for (const b of bands) {
      // Fleuve courbe : eau si on est à moins d'une demi-largeur du tracé
      if (Math.abs(x - riverCx(b, z)) < riverHalf(b) - 0.35) return BED_Y;
    }
    for (const r of extraRects) {
      if (x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return BED_Y;
    }
    return prev ? prev(x, z) : 0;
  };
}

function makeAsphaltTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#70757f';
  g.fillRect(0, 0, 128, 128);
  // Taches larges très subtiles (usure) puis grain fin
  for (let i = 0; i < 18; i++) {
    const v = 88 + Math.random() * 26;
    g.fillStyle = `rgba(${v}, ${v + 4}, ${v + 10}, ${0.05 + Math.random() * 0.05})`;
    const r = 10 + Math.random() * 26;
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 900; i++) {
    const v = 85 + Math.random() * 50;
    g.fillStyle = `rgba(${v + 8}, ${v + 12}, ${v + 20}, 0.4)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.6, 1.6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Toits : tuiles rondes lyonnaises (terre cuite) et zinc, partagés entre bâtiments
let tileRoofMat = null;
function getTileRoofMat() {
  if (tileRoofMat) return tileRoofMat;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#a8543c';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 10) {
    // Rangée de tuiles : ombre du recouvrement + arrondis
    g.fillStyle = 'rgba(60, 26, 18, 0.4)';
    g.fillRect(0, y + 8, 128, 2);
    for (let x = 0; x < 128; x += 12) {
      const v = Math.random();
      g.fillStyle = `rgba(${180 + v * 40}, ${95 + v * 25}, ${70 + v * 18}, 0.5)`;
      g.fillRect(x + (y % 20 === 0 ? 0 : 6), y, 10, 8);
      g.fillStyle = 'rgba(70, 30, 20, 0.25)';
      g.fillRect(x + (y % 20 === 0 ? 10 : 4), y, 2, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tileRoofMat = new THREE.MeshLambertMaterial({ map: tex });
  return tileRoofMat;
}

let zincRoofMat = null;
function getZincRoofMat() {
  if (zincRoofMat) return zincRoofMat;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#5b626f';
  g.fillRect(0, 0, 128, 128);
  // Joints debout verticaux du zinc
  for (let x = 0; x < 128; x += 16) {
    g.fillStyle = 'rgba(30, 34, 42, 0.5)';
    g.fillRect(x, 0, 2, 128);
    g.fillStyle = 'rgba(200, 210, 224, 0.18)';
    g.fillRect(x + 2, 0, 1.5, 128);
  }
  for (let i = 0; i < 300; i++) {
    const v = 90 + Math.random() * 40;
    g.fillStyle = `rgba(${v}, ${v + 6}, ${v + 14}, 0.2)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2.5, 2.5);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  zincRoofMat = new THREE.MeshLambertMaterial({ map: tex });
  return zincRoofMat;
}

// Toit-terrasse gravillonné partagé (face supérieure de tous les immeubles)
let flatRoofMat = null;
function getFlatRoofMat() {
  if (flatRoofMat) return flatRoofMat;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#8a8478';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 500; i++) {
    const v = 115 + Math.random() * 50;
    g.fillStyle = `rgba(${v}, ${v - 4}, ${v - 12}, 0.45)`;
    g.fillRect(Math.random() * 64, Math.random() * 64, 1.4, 1.4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  flatRoofMat = new THREE.MeshLambertMaterial({ map: tex });
  return flatRoofMat;
}

// Gravier stabilisé rose de la place Bellecour
function makeGravelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#c98f60';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 30; i++) {
    const v = Math.random();
    g.fillStyle = `rgba(${170 + v * 40}, ${115 + v * 30}, ${75 + v * 25}, 0.12)`;
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, 10 + Math.random() * 24, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 1400; i++) {
    const v = Math.random();
    g.fillStyle = `rgba(${150 + v * 90}, ${100 + v * 70}, ${65 + v * 50}, 0.5)`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 1.4, 1.4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Canopée : taches de verts variés, pour donner un aspect boisé aux collines
export function makeForestTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = '#33512a';
  g.fillRect(0, 0, 256, 256);
  // Gros bouquets d'arbres bien contrastés (lisibles même de loin)
  for (let i = 0; i < 240; i++) {
    const v = Math.random();
    g.fillStyle = `rgba(${40 + v * 75}, ${80 + v * 75}, ${35 + v * 45}, ${0.6 + v * 0.4})`;
    const r = 7 + Math.random() * 16;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, r, 0, Math.PI * 2);
    g.fill();
  }
  // Ombres entre les frondaisons
  for (let i = 0; i < 160; i++) {
    g.fillStyle = `rgba(14, 26, 12, ${0.25 + Math.random() * 0.3})`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 8, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

// Dalles de trottoir claires avec grain
function makeSidewalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#7e838c';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 400; i++) {
    const v = 110 + Math.random() * 50;
    g.fillStyle = `rgba(${v}, ${v + 3}, ${v + 8}, 0.4)`;
    g.fillRect(Math.random() * 64, Math.random() * 64, 1.3, 1.3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makeWaterTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  // Bleu de fleuve naturel : profond et légèrement gris, PAS turquoise (le
  // tone mapping ACES tirait l'ancien cyan saturé vers le vert). Toujours
  // assez distinct du sol pour repérer l'eau de loin.
  g.fillStyle = '#2a5f96';
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(16, 48, 96, ${0.1 + Math.random() * 0.12})`;
    g.beginPath();
    g.arc(Math.random() * 64, Math.random() * 64, 8 + Math.random() * 16, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 36; i++) {
    g.strokeStyle = `rgba(${140 + Math.random() * 50}, ${175 + Math.random() * 40}, ${215}, ${0.06 + Math.random() * 0.1})`;
    g.lineWidth = 1 + Math.random() * 1.5;
    const y = Math.random() * 64;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(20, y + 4, 44, y - 4, 64, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Péniches qui remontent lentement les fleuves
export function buildPeniches(ctx, bands = [SAONE, RHONE]) {
  const wrap = (ctx.worldBound ?? 140) + 14;
  const configs = [
    { river: bands[0], offset: -5, z: -60, speed: 2.2, hull: 0x7a3b30 },
    { river: bands[0], offset: 5, z: 70, speed: -1.8, hull: 0x2f4f3e },
    { river: bands[1] ?? bands[0], offset: -7, z: 20, speed: 2.6, hull: 0x3e3f59 },
    { river: bands[1] ?? bands[0], offset: 6, z: -90, speed: -2.0, hull: 0x6e5a2e },
  ];
  for (const cfg of configs) {
    const group = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.1, 16),
      new THREE.MeshLambertMaterial({ color: cfg.hull })
    );
    hull.position.y = 0.55;
    group.add(hull);
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.25, 12),
      new THREE.MeshLambertMaterial({ color: 0x9aa0a8 })
    );
    deck.position.y = 1.2;
    deck.position.z = 1;
    group.add(deck);
    // Cabine surbaissée : la péniche passe sous les tabliers des ponts
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(3, 1.15, 3),
      new THREE.MeshLambertMaterial({ color: 0xe5e1d4 })
    );
    cabin.position.set(0, 1.55, -5.5);
    group.add(cabin);

    group.position.set(riverCx(cfg.river, cfg.z) + cfg.offset, WATER_Y + 0.05, cfg.z);
    if (cfg.speed < 0) group.rotation.y = Math.PI;
    ctx.scene.add(group);

    ctx.updatables.push((dt) => {
      group.position.z += cfg.speed * dt;
      if (group.position.z > wrap) group.position.z = -wrap;
      if (group.position.z < -wrap) group.position.z = wrap;
      // Suit le tracé du fleuve + oriente la coque dans le sens du méandre
      const z = group.position.z;
      group.position.x = riverCx(cfg.river, z) + cfg.offset;
      const slope = riverCx(cfg.river, z + 4) - riverCx(cfg.river, z - 4);
      group.rotation.y = (cfg.speed < 0 ? Math.PI : 0) - Math.atan2(slope, 8) * Math.sign(cfg.speed);
      group.position.y = WATER_Y + 0.05 + Math.sin(performance.now() / 900 + cfg.z) * 0.04;
    });
  }
}

// La Confluence : la Presqu'île se termine en une vraie pointe de terre
// entre le Rhône et la Saône, qui se rejoignent au bout pour continuer en un
// seul fleuve vers le sud. Musée des Confluences en cristal + jetpack.
// Paramétrée pour servir la ville procédurale ET le mode OSM.
export function buildConfluence(ctx, {
  xL = SAONE.minX, xR = RHONE.maxX,
  x0 = SAONE.maxX, x1 = RHONE.minX,
  zStart = CONFLUENCE_Z, zTip = CONFLUENCE_Z + 90, zEnd = 280,
} = {}) {
  const cx = (x0 + x1) / 2;
  const W = xR - xL;      // largeur totale (fleuve unique au sud)
  const L = zEnd - zStart;
  const cz = zStart + L / 2;

  // Grand plan d'eau + lit sur toute la largeur : les deux fleuves fusionnent
  const bed = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L),
    new THREE.MeshLambertMaterial({ color: 0x27352b })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.set((xL + xR) / 2, BED_Y + 0.01, cz);
  ctx.scene.add(bed);
  const waterTex = makeWaterTexture();
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(18, 20);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L),
    new THREE.MeshPhongMaterial({
      map: waterTex, transparent: true, opacity: 0.93,
      specular: 0xbdd9e2, shininess: 90,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set((xL + xR) / 2, WATER_Y, cz);
  ctx.scene.add(water);
  ctx.updatables.push((dt) => { waterTex.offset.y -= dt * 0.012; });

  // --- Pointe de terre (langue de la Presqu'île) : triangle engazonné -----
  const tipGeo = new THREE.BufferGeometry();
  tipGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    x0, 0.03, zStart, x1, 0.03, zStart, cx, 0.03, zTip,
  ], 3));
  tipGeo.setIndex([0, 1, 2]);
  tipGeo.computeVertexNormals();
  if (tipGeo.attributes.normal.getY(0) < 0) tipGeo.setIndex([0, 2, 1]);
  tipGeo.computeVertexNormals();
  const tip = new THREE.Mesh(
    tipGeo,
    new THREE.MeshLambertMaterial({ color: 0x5c7d4a }) // parc de la Confluence
  );
  ctx.scene.add(tip);

  // Parc de la Confluence : quelques arbres le long de la pointe
  const parkSpots = [];
  for (let i = 0; i < 7; i++) {
    const t = (i + 1) / 9;
    const zz = zStart + (zTip - zStart) * t;
    const halfW = ((x1 - x0) / 2) * (1 - t);
    parkSpots.push([cx + (i % 2 ? 1 : -1) * halfW * 0.55, zz, 0.85]);
  }
  plantTrees(ctx, parkSpots, { leaf: 0x4a7038, seed: 3 });

  // Berges en pierre le long des deux flancs diagonaux de la pointe
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x8a8274 });
  for (const sx of [x0, x1]) {
    const dx = cx - sx, dz = zTip - zStart;
    const len = Math.hypot(dx, dz);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.7, -BED_Y + 0.05, len), wallMat);
    wall.position.set((sx + cx) / 2, (BED_Y + 0.05) / 2, (zStart + zTip) / 2);
    wall.rotation.y = -Math.atan2(dx, dz);
    ctx.scene.add(wall);
    // Parapet bas au-dessus de la berge
    const par = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, len), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }));
    par.position.set((sx + cx) / 2, 0.5, (zStart + zTip) / 2);
    par.rotation.y = -Math.atan2(dx, dz);
    ctx.scene.add(par);
  }

  // Musée des Confluences : grand nuage de verre posé vers la base de la
  // pointe, là où la Presqu'île reste assez large.
  buildConfluenceMuseum(ctx, { x: cx, z: zStart + 35, scale: 0.78 });

  // Au bout de la pointe : le JETPACK, posé sur son socle lumineux
  buildJetpackPad(ctx, cx, zTip - 6);
}

// Grand Musée des Confluences réutilisable dans la ville procédurale et sur
// la vraie emprise OSM. Le volume est volontairement ample : à l'échelle 1/2
// de la carte, ses 64 m correspondent à l'effet monumental du bâtiment réel.
export function buildConfluenceMuseum(ctx, { x, z, y = 0, scale = 1 } = {}) {
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0x9fc9dc, specular: 0xffffff, shininess: 110,
    transparent: true, opacity: 0.78, depthWrite: false,
  });
  const darkGlass = new THREE.MeshPhongMaterial({
    color: 0x315768, specular: 0xccecff, shininess: 95,
    transparent: true, opacity: 0.88,
  });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0xaeb8c3 });
  const darkSteel = new THREE.MeshLambertMaterial({ color: 0x515d68 });
  const museum = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(64, 1.4, 34), darkSteel);
  plinth.position.y = 0.7;
  museum.add(plinth);

  // Nuage central suspendu et volumes facettés asymétriques.
  const hull = new THREE.Mesh(new THREE.BoxGeometry(48, 13, 25), glassMat);
  hull.position.set(2, 10.5, 0);
  hull.rotation.z = 0.08;
  hull.rotation.x = -0.04;
  museum.add(hull);
  const cloudA = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 1), glassMat);
  cloudA.scale.set(1.75, 0.72, 1.05);
  cloudA.position.set(18, 13.5, 1);
  museum.add(cloudA);
  const cloudB = new THREE.Mesh(new THREE.IcosahedronGeometry(8.5, 1), glassMat);
  cloudB.scale.set(1.4, 0.82, 1.15);
  cloudB.position.set(-17, 12, -1);
  museum.add(cloudB);

  // Le cristal d'entrée, grande proue transparente tournée vers la pointe.
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(10, 0), darkGlass);
  crystal.scale.set(1.15, 1.45, 0.82);
  crystal.position.set(-24, 18, 0);
  crystal.rotation.z = 0.32;
  museum.add(crystal);

  const spike = new THREE.Mesh(new THREE.BoxGeometry(24, 3.4, 13), steelMat);
  spike.position.set(24, 17, 0);
  spike.rotation.z = -0.18;
  museum.add(spike);

  // Pilotis et diagonales de la charpente visibles derrière le verre.
  for (const [lx, lz] of [[-23, -10], [-8, -10], [10, -10], [25, -10], [-23, 10], [-8, 10], [10, 10], [25, 10]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.68, 8, 8), darkSteel);
    leg.position.set(lx, 4, lz);
    museum.add(leg);
  }
  for (const s of [-1, 1]) {
    for (let bx = -20; bx <= 20; bx += 10) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 13, 0.28), steelMat);
      beam.position.set(bx, 11, s * 12.65);
      beam.rotation.z = (bx / 20) * 0.18;
      museum.add(beam);
    }
  }

  museum.scale.setScalar(scale);
  museum.position.set(x, y, z);
  ctx.scene.add(museum);
  ctx.colliders.push({
    minX: x - 42 * scale, maxX: x + 42 * scale,
    minY: y, maxY: y + 42 * scale,
    minZ: z - 17 * scale, maxZ: z + 17 * scale,
  });
  ctx.interactables.push({
    x, z: z + 20 * scale, r: 8 * scale,
    label: 'E — Musée des Confluences',
    action: () => ctx.notify?.('🏛️ Le nuage de cristal, posé là où la Saône embrasse le Rhône.'),
  });
  ctx.pois?.push({ id: 'musee', nom: 'Musée des Confluences', emoji: '🏛️', x, z });
}

// Socle + modèle low-poly du jetpack + halo + interaction « Enfiler le jetpack ».
// Réutilisable : à la Confluence (extérieur) comme dans la salle d'arcade.
// `y` = hauteur du sol (0 par défaut ; le socle et le modèle s'y posent).
export function buildJetpackPad(ctx, x, z, y = 0) {
  ctx.pois?.push({
    id: `jetpack:${Math.round(x)},${Math.round(z)}`,
    nom: 'Jetpack', emoji: '🚀', x, z,
  });
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.8, 0.25, 10),
    new THREE.MeshLambertMaterial({ color: 0x2f3542, emissive: 0x101828 })
  );
  pad.position.set(x, y + 0.13, z);
  ctx.scene.add(pad);
  // Modèle low-poly : dossard + deux bonbonnes + tuyères
  const jet = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0xd23b3b });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a2e36 });
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.3), dark);
  pack.position.y = 1.2;
  jet.add(pack);
  for (const dx of [-0.42, 0.42]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.7, 5, 8), metal);
    tank.position.set(dx, 1.2, 0);
    jet.add(tank);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.25, 6), dark);
    nozzle.position.set(dx, 0.7, 0);
    jet.add(nozzle);
  }
  jet.position.set(x, y + 0.25, z);
  ctx.scene.add(jet);
  // Halo pour le repérer de loin
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeLampHaloTexture(), color: 0x66aaff, transparent: true,
    opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.set(5, 5, 1);
  halo.position.set(x, y + 1.6, z);
  halo.userData.noShadow = true;
  ctx.scene.add(halo);
  ctx.updatables.push((dt) => {
    jet.rotation.y += dt * 0.8; // tourne doucement sur le socle
  });
  ctx.interactables.push({
    x, z, r: 3,
    label: 'E — Enfiler le jetpack 🚀',
    action: () => ctx.onJetpackPickup?.(),
  });
}

// Traboules secrètes : des arches de pierre discrètes qui téléportent d'un
// quartier à l'autre, comme les vrais passages cachés des immeubles lyonnais.
// À découvrir en explorant — aucune n'est indiquée sur le HUD.
// Traboules par défaut de la ville procédurale. En mode OSM, cityReal fournit
// ses propres paires (les positions sûres diffèrent). `y` est la hauteur du
// sol au point donné (0 par défaut, la valeur du terrain sur la colline).
export function proceduralTraboules() {
  return [
    {
      a: { x: -38, z: 6, ry: Math.PI / 2 },
      b: { x: -30, z: -118, ry: 0 },
      loreAB: '🚪 Tu as traboulé jusqu’aux pentes ! Les canuts passaient par là.',
      loreBA: '🚪 Retour à Bellecour par la traboule des canuts.',
    },
    {
      a: { x: -119, z: 2, ry: Math.PI / 2 },
      b: { x: -192, z: -8, ry: Math.PI / 2, y: Math.max(0, hillHeight(-192, -8)) },
      loreAB: '🚪 La ficelle des pauvres : cette traboule grimpe à Fourvière !',
      loreBA: '🚪 Descente express : te voilà au pied du Vieux Lyon.',
    },
    {
      a: { x: 48.5, z: -40, ry: -Math.PI / 2 },
      // Flanc droit de la salle d'arcade (côté est), pas devant la porte
      b: { x: 13, z: -70, ry: Math.PI / 2 },
      loreAB: '🚪 Raccourci de gone : direct à la salle d’arcade.',
      loreBA: '🚪 Sortie secrète de l’arcade, quai du Rhône.',
    },
  ];
}

export function buildTraboules(ctx, PAIRS) {
  const stone = new THREE.MeshLambertMaterial({ color: 0x7d7468 });
  const lintelMat = new THREE.MeshLambertMaterial({ color: 0x6b6257 });
  const portalMat = new THREE.MeshBasicMaterial({ color: 0x0a0714 });
  const glowTex = makeLampHaloTexture();
  const glowMats = [];

  function buildArch(spot) {
    const baseY = spot.y ?? 0;
    const g = new THREE.Group();
    for (const dx of [-1.1, 1.1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.1, 0.5), stone);
      pillar.position.set(dx, 1.55, 0);
      g.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3, 0.55, 0.6), lintelMat);
    lintel.position.y = 3.3;
    g.add(lintel);
    const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 3.05), portalMat);
    portal.position.y = 1.52;
    g.add(portal);
    const back = portal.clone();
    back.rotation.y = Math.PI;
    g.add(back);
    // Lueur violette la nuit : la traboule se repère de loin après le coucher
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x9a5cff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(5, 5, 1);
    glow.position.y = 1.8;
    glowMats.push(glow.material);
    g.add(glow);
    g.position.set(spot.x, baseY, spot.z);
    g.rotation.y = spot.ry;
    ctx.scene.add(g);
  }

  function teleportTo(spot, lore) {
    ctx.rideTick?.(spot.x, spot.y ?? 0, spot.z + 2.2);
    audio.traboule();
    ctx.notify?.(lore);
  }

  PAIRS.forEach((pair, ti) => {
    ctx.pois?.push({ id: `traboule${ti}`, nom: 'Traboule secrète', emoji: '🚪', x: pair.a.x, z: pair.a.z });
  });
  for (const pair of PAIRS) {
    buildArch(pair.a);
    buildArch(pair.b);
    ctx.interactables.push({
      x: pair.a.x, z: pair.a.z, r: 2.6,
      label: 'E — Traboule secrète…',
      action: () => teleportTo(pair.b, pair.loreAB),
    });
    ctx.interactables.push({
      x: pair.b.x, z: pair.b.z, r: 2.6,
      label: 'E — Traboule secrète…',
      action: () => teleportTo(pair.a, pair.loreBA),
    });
  }

  ctx.updatables.push(() => {
    const op = Math.max(0, (ctx.env?.night ?? 0) * 1.2 - 0.2) * 0.6;
    for (const m of glowMats) m.opacity = op;
  });
}

// Le silure géant du Rhône : toutes les 4 minutes (horloge partagée, donc
// tous les joueurs le voient ensemble), un poisson-chat de 14 m remonte le
// fleuve, dos et nageoire hors de l'eau. So bad it's good.
export function buildSilure(ctx, band) {
  const APPEAR_MS = 4 * 60 * 1000;
  const SWIM_MS = 38 * 1000;
  const span = (ctx.worldBound ?? 140) + 30;

  const fish = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: 0x3d4a3a });
  const belly = new THREE.MeshLambertMaterial({ color: 0x6a7360 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 8, 6, 10), skin);
  body.rotation.x = Math.PI / 2;
  fish.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.9, 10, 8), skin);
  head.scale.set(1, 0.75, 1.1);
  head.position.z = -4.6;
  fish.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 6), belly);
  jaw.scale.set(0.95, 0.5, 1);
  jaw.position.set(0, -0.7, -4.9);
  fish.add(jaw);
  // Nageoire dorsale bien visible hors de l'eau
  const fin = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 4), skin);
  fin.scale.z = 0.25;
  fin.position.set(0, 1.9, -0.5);
  fish.add(fin);
  // Queue
  const tail = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.4, 6), skin);
  tail.rotation.x = -Math.PI / 2;
  tail.scale.x = 0.35;
  tail.position.z = 6.2;
  fish.add(tail);
  // Moustaches de silure
  const whiskerMat = new THREE.MeshLambertMaterial({ color: 0x2a332a });
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, 2.6, 4), whiskerMat);
    w.position.set(side * 1.6, 0.2, -5.6);
    w.rotation.z = side * 1.1;
    w.rotation.x = 0.5;
    fish.add(w);
  }
  fish.visible = false;
  fish.traverse((o) => { o.userData.noShadow = true; });
  ctx.scene.add(fish);

  // --- CHASSE AU SILURE : le monstre est attaquable pendant sa remontée.
  // Les dégâts sont arbitrés par le serveur (HP partagée entre tous les
  // joueurs, un seul vainqueur par passage — même motif que la Quenelle).
  let deadRound = -1;
  let deadAt = 0;
  let weakToastRound = -1;
  const roundOf = () => Math.floor(Date.now() / APPEAR_MS);
  const onHit = () => {
    if (!fish.visible || roundOf() === deadRound) return;
    ctx.onSilureHit?.(); // branché par main.js (envoi ws + dégâts de l'arme)
  };
  for (const part of [body, head, tail]) {
    part.userData.onHit = onHit;
    ctx.shootables.push(part);
  }
  // Sillage en V : deux traînées claires couchées sur l'eau derrière la
  // bête — l'eau cesse d'être une nappe inerte quand le monstre passe.
  const wake = new THREE.Group();
  const wakeMat = new THREE.MeshBasicMaterial({
    color: 0xcfe8f2, transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 1.1).translate(8, 0, 0), wakeMat
    );
    arm.rotation.x = -Math.PI / 2;
    arm.rotation.z = Math.PI / 2 + s * 0.3; // le V s'ouvre vers l'arrière (+z)
    arm.userData.noShadow = true;
    wake.add(arm);
  }
  wake.visible = false;
  ctx.scene.add(wake);

  ctx.silure = {
    // de sortie et pas encore vaincu (la pêche : il mord plus, fishing.js)
    get active() { return fish.visible && roundOf() !== deadRound; },
    applyServerMsg(msg) {
      const round = roundOf();
      if (Math.abs(Number(msg.round) - round) > 1) return; // vieux passage
      if (msg.dead) {
        deadRound = round;
        deadAt = Date.now();
        ctx.notify?.(`🎣 ${msg.by} a vaincu le silure géant ! (+${msg.xp ?? 120} XP du coup de grâce)`);
      } else if (msg.hp != null && msg.max && weakToastRound !== round && msg.hp < msg.max * 0.5) {
        weakToastRound = round;
        ctx.notify?.('🐟 Le silure faiblit ! Tous sur lui !');
      }
    },
  };

  let announced = false;
  ctx.updatables.push(() => {
    const t = Date.now() % APPEAR_MS;
    if (t >= SWIM_MS) {
      fish.visible = false;
      wake.visible = false;
      announced = false;
      return;
    }
    const k = t / SWIM_MS; // 0..1 le long du fleuve
    const wig = Math.sin(t / 180) * 0.5;
    const fz = -span + k * span * 2;

    // Vaincu ce passage-ci : ventre en l'air, il coule puis disparaît
    if (roundOf() === deadRound) {
      wake.visible = false;
      const sink = (Date.now() - deadAt) / 1000 * 0.7;
      if (sink > 7) { fish.visible = false; return; }
      fish.visible = true;
      fish.position.set(riverCx(band, fz), WATER_Y - 0.6 - sink, fz);
      fish.rotation.set(0, Math.PI, Math.PI); // ventre en l'air
      return;
    }

    fish.visible = true;
    fish.rotation.set(0, Math.PI + wig * 0.18, 0); // remonte vers le nord
    if (!announced) {
      announced = true;
      ctx.notify?.('🐟 Le silure géant est de sortie ! Il est ATTAQUABLE — premier coup de grâce gagne. (regarde le fleuve)');
    }
    fish.position.set(riverCx(band, fz) + wig * 2, WATER_Y - 1.2 + Math.sin(t / 400) * 0.25, fz);
    tail.rotation.y = Math.sin(t / 120) * 0.5;
    // Le V du sillage suit la bête au ras de l'eau
    wake.visible = true;
    wake.position.set(fish.position.x, WATER_Y + 0.05, fish.position.z);
    wake.rotation.y = fish.rotation.y;
    wakeMat.opacity = 0.22 + Math.sin(t / 300) * 0.06;
  });
}

// Grande roue de Bellecour
export function buildGrandeRoue(ctx) {
  const x = 20 * MAP.k, z = 20 * MAP.k;
  ctx.pois?.push({ id: 'roue', nom: 'La Grande Roue', emoji: '🎡', x, z });
  const R = 7.5;
  const hubY = R + 2;

  // Pylônes
  const pylonMat = new THREE.MeshLambertMaterial({ color: 0xdfe3e8 });
  for (const dx of [-1.6, 1.6]) {
    const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, hubY, 8), pylonMat);
    pylon.position.set(x + dx, hubY / 2, z);
    pylon.rotation.z = dx > 0 ? -0.12 : 0.12;
    ctx.scene.add(pylon);
  }

  // Roue (tourne autour de l'axe X)
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(R, 0.16, 8, 36),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222a3a })
  );
  wheel.add(rim);
  const spokeMat = new THREE.MeshLambertMaterial({ color: 0xc5ccd6 });
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, R * 2, 0.1), spokeMat);
    spoke.rotation.z = (i / 6) * Math.PI;
    spoke.userData.cityPart = true;
    wheel.add(spoke);
  }
  const cabinMat = new THREE.MeshLambertMaterial({ color: 0xd9534f });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.9), cabinMat);
    cabin.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
    cabin.userData.cityPart = true;
    wheel.add(cabin);
  }
  const holder = new THREE.Group();
  holder.add(wheel);
  holder.rotation.y = Math.PI / 2; // axe de rotation le long de X (face à l'est-ouest)
  holder.position.set(x, hubY, z);
  ctx.scene.add(holder);

  // --- Tour de Grande Roue : le joueur reste dans sa cabine tant qu'il
  // n'appuie pas sur « Descendre » (l'interactable suit la cabine, le prompt
  // E reste donc affiché pendant tout le tour). Rotation purement visuelle
  // (non synchronisée entre clients) : on peut l'accélérer sans rien casser.
  const anchor = new THREE.Object3D();
  anchor.position.set(R, 0, 0); // cabine d'angle 0
  wheel.add(anchor);
  const cabinWorld = new THREE.Vector3();
  let riding = false;

  const gate = {
    x, z: z + 3.2, r: 3.6,
    label: 'E — Monter dans la Grande Roue',
    action: () => {
      if (!riding) {
        riding = true;
        gate.label = 'E — Descendre de la Grande Roue';
        ctx.notify?.('🎡 Tu tournes au-dessus de Bellecour — appuie sur E quand tu veux descendre.');
      } else {
        dismount();
        ctx.notify?.('🎡 Retour au plancher des gones !');
      }
    },
  };
  function dismount() {
    riding = false;
    gate.label = 'E — Monter dans la Grande Roue';
    gate.x = x;
    gate.z = z + 3.2;
    ctx.rideTick?.(x, 0, z + 3.2); // dépose au pied de la roue
  }

  ctx.updatables.push((dt) => {
    const speed = riding ? 0.35 : 0.12;
    wheel.rotation.z += dt * speed;
    if (!riding) return;
    anchor.getWorldPosition(cabinWorld);
    ctx.rideTick?.(cabinWorld.x, cabinWorld.y - 0.45, cabinWorld.z);
    // L'interactable voyage avec la cabine (portée 2D depuis le joueur)
    gate.x = cabinWorld.x;
    gate.z = cabinWorld.z;
  });

  ctx.abortRides?.push(() => {
    if (!riding) return;
    riding = false;
    gate.label = 'E — Monter dans la Grande Roue';
    gate.x = x;
    gate.z = z + 3.2;
  });
  ctx.interactables.push(gate);

  // Socle (collision)
  addInvisibleWall(ctx, { x, z, w: 4.5, h: 3, d: 2.5 });
}

// Fontaine (clin d'œil à Bartholdi)
export function buildFountain(ctx) {
  const x = -22 * MAP.k, z = 12 * MAP.k;
  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.8, 0.7, 14),
    new THREE.MeshLambertMaterial({ color: 0xbab2a2 })
  );
  basin.position.set(x, 0.35, z);
  ctx.scene.add(basin);
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(2.35, 14),
    new THREE.MeshPhongMaterial({
      color: 0x2e7d8c, emissive: 0x14464f,
      specular: 0xbdd9e2, shininess: 90,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(x, 0.66, z);
  ctx.scene.add(water);
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.55, 1.6, 10),
    new THREE.MeshLambertMaterial({ color: 0xaaa294 })
  );
  column.position.set(x, 1.4, z);
  ctx.scene.add(column);
  const jet = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 1.6, 10),
    new THREE.MeshLambertMaterial({
      color: 0xe6f3f7, emissive: 0x5a747c, transparent: true, opacity: 0.6,
    })
  );
  jet.position.set(x, 2.8, z);
  ctx.scene.add(jet);
  ctx.updatables.push((dt) => {
    void dt;
    const s = 0.9 + Math.sin(performance.now() / 300) * 0.12;
    jet.scale.set(s, 1 + Math.sin(performance.now() / 410) * 0.1, s);
  });
  ctx.colliders.push({
    minX: x - 2.8, maxX: x + 2.8, minY: 0, maxY: 1.0, minZ: z - 2.8, maxZ: z + 2.8,
  });
}

// Mobilier urbain : bancs et stations Vélo'v
export function buildStreetFurniture(ctx) {
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x5d4632 });
  const ironMat = new THREE.MeshLambertMaterial({ color: 0x2c2f36 });
  const benchSpots = [
    [-14, BELLECOUR.minZ + 4], [4, BELLECOUR.minZ + 4],
    [-14, BELLECOUR.maxZ - 4], [4, BELLECOUR.maxZ - 4],
    [SAONE.maxX + 6, 30], [SAONE.maxX + 6, -40],
    [RHONE.minX - 6, 50], [RHONE.minX - 6, -30],
  ];
  for (const [bx, bz] of benchSpots) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.5), woodMat);
    seat.position.set(bx, 0.48, bz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 0.08), woodMat);
    back.position.set(bx, 0.78, bz - 0.24);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 0.4), ironMat);
    legs.position.set(bx, 0.24, bz);
    seat.userData.cityPart = back.userData.cityPart = legs.userData.cityPart = true;
    ctx.scene.add(seat, back, legs);
    ctx.colliders.push({
      minX: bx - 0.95, maxX: bx + 0.95, minY: 0, maxY: 0.85, minZ: bz - 0.3, maxZ: bz + 0.3,
    });
  }

  // Stations Vélo'v (rouge emblématique)
  const veloMat = new THREE.MeshLambertMaterial({ color: 0xc0392b });
  for (const [sx, sz] of [[34, BELLECOUR.maxZ + 3], [-38, BELLECOUR.minZ - 3]]) {
    for (let i = 0; i < 5; i++) {
      const bike = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 1.4), veloMat);
      bike.position.set(sx + i * 0.65, 0.55, sz);
      bike.userData.cityPart = true;
      ctx.scene.add(bike);
      const wheelF = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 10), ironMat);
      wheelF.rotation.y = Math.PI / 2;
      wheelF.position.set(sx + i * 0.65, 0.3, sz + 0.5);
      wheelF.userData.cityPart = true;
      ctx.scene.add(wheelF);
    }
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.06), veloMat);
    sign.position.set(sx + 1.3, 2.2, sz - 0.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), ironMat);
    pole.position.set(sx + 1.3, 1.1, sz - 0.8);
    sign.userData.cityPart = pole.userData.cityPart = true;
    ctx.scene.add(sign, pole);
    ctx.colliders.push({
      minX: sx - 0.4, maxX: sx + 3.4, minY: 0, maxY: 0.9, minZ: sz - 0.4, maxZ: sz + 0.4,
    });
  }
}

function makeRoadTexture() {
  // Bande de route sombre avec ligne centrale en pointillés
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#31363f';
  g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 200; i++) {
    const v = 40 + Math.random() * 30;
    g.fillStyle = `rgba(${v}, ${v + 4}, ${v + 12}, 0.5)`;
    g.fillRect(Math.random() * 64, Math.random() * 128, 1.5, 1.5);
  }
  g.fillStyle = '#cdd2b8';
  g.fillRect(29, 12, 6, 44); // pointillé central
  g.fillRect(29, 76, 6, 44);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildRoads(ctx) {
  const tex = makeRoadTexture();
  // [cx, cz, largeur, longueur, le long de X ?]
  const segments = [
    [-119, 0, 9, 30, true],   // EW : Vieux Lyon
    [-11, 0, 9, 132, true],   // EW : Presqu'île (entre les deux fleuves)
    [111, 0, 9, 96, true],    // EW : rive gauche du Rhône
    [12, -75.5, 9, 119, false], // NS : nord de Bellecour
    [12, 69, 9, 82, false],     // NS : sud de Bellecour (jusqu'à la Confluence)
    [-50, -75.5, 9, 119, false],
    [-50, 69, 9, 82, false],
    [110, -70, 9, 130, false],  // NS : Part-Dieu
  ];
  for (const [cx, cz, w, len, alongX] of segments) {
    const t = tex.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, Math.max(1, Math.round(len / 9)));
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, len),
      new THREE.MeshLambertMaterial({ map: t })
    );
    mesh.rotation.x = -Math.PI / 2;
    if (alongX) mesh.rotation.z = Math.PI / 2;
    // Hauteurs distinctes pour éviter le scintillement aux croisements
    mesh.position.set(cx, alongX ? 0.015 : 0.018, cz);
    ctx.scene.add(mesh);
  }

  // Passages piétons aux abords de Bellecour
  const cwTex = makeCrosswalkTexture();
  for (const [cx, cz] of [[12, -13], [12, 25], [-50, -13], [-50, 25]]) {
    const cw = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 3.2),
      new THREE.MeshLambertMaterial({ map: cwTex, transparent: true })
    );
    cw.rotation.x = -Math.PI / 2;
    cw.position.set(cx, 0.02, cz);
    ctx.scene.add(cw);
  }
}

function makeCrosswalkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgba(230, 232, 226, 0.85)';
  for (let x = 4; x < 128; x += 22) g.fillRect(x, 2, 12, 44);
  return new THREE.CanvasTexture(canvas);
}

function buildSkyline(ctx, rand) {
  // Silhouette urbaine au-delà de la zone jouable : 1 seul draw call
  const positions = [];
  for (let i = 0; i < 70; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 165 + rand() * 110;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (x < -130) continue; // tout l'ouest est à Fourvière, jouable désormais
    positions.push([x, z, 10 + rand() * 16, 15 + rand() * 40]);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  // Texture de fenêtres quasi blanche, teintée par instance : les tours
  // lointaines lisent comme des immeubles et non comme des blocs nus
  const skyTex = makeSkylineTexture();
  const mat = new THREE.MeshLambertMaterial({ map: skyTex });
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  positions.forEach(([x, z, w, h], i) => {
    m.makeScale(w, h, w);
    m.setPosition(x, 0, z);
    inst.setMatrixAt(i, m);
    // Teintes délavées vers le bleu : perspective atmosphérique
    c.setHSL(0.58, 0.09, 0.38 + rand() * 0.12);
    inst.setColorAt(i, c);
  });
  inst.instanceMatrix.needsUpdate = true;
  ctx.scene.add(inst);
}

// Grille de fenêtres sombres sur fond clair (multiplié par la teinte du matériau)
export function makeSkylineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 122; y += 10) {
    for (let x = 5; x < 58; x += 9) {
      const lit = Math.random() < 0.08;
      g.fillStyle = lit ? 'rgba(255, 214, 140, 0.9)' : 'rgba(30, 40, 55, 0.5)';
      g.fillRect(x, y, 5, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Bar à terrasse de quai : plancher bois, tables + parasols, guirlande,
// PNJ installés, et une enceinte qui joue une boucle procédurale (volume
// selon la distance — voir music.js, coût quasi nul de loin).
export function buildTerrasse(ctx, x, z, ry, nom, trackId, rand = makeRand(nom.length * 97 + 31)) {
  const g = new THREE.Group();
  const bois = new THREE.MeshLambertMaterial({ color: 0x8a6640 });
  const boisFonce = new THREE.MeshLambertMaterial({ color: 0x5f4429 });
  const add = (geo, mat, px, py, pz, rry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    m.rotation.y = rry;
    g.add(m);
    return m;
  };

  // Plancher + petite clôture
  add(new THREE.BoxGeometry(15, 0.3, 9), bois, 0, 0.15, 0);
  for (const [fx, fz, fw, fd] of [[0, -4.4, 15, 0.18], [-7.4, 0, 0.18, 9], [7.4, 0, 0.18, 9]]) {
    add(new THREE.BoxGeometry(fw, 0.9, fd), boisFonce, fx, 0.75, fz);
  }

  // Comptoir + enseigne + auvent rayé
  add(new THREE.BoxGeometry(5.4, 1.15, 1.1), boisFonce, 0, 0.85, 3.6);
  const enseigne = add(
    new THREE.PlaneGeometry(6.4, 1.1),
    new THREE.MeshBasicMaterial({ map: makeTextTexture(nom, { color: '#ffd56b' }), transparent: true }),
    0, 2.6, 3.9, Math.PI
  );
  enseigne.userData.noShadow = true;
  const auvent = add(
    new THREE.BoxGeometry(6.4, 0.08, 2.4),
    new THREE.MeshLambertMaterial({ color: 0xc0392b }),
    0, 2.75, 3.2
  );
  auvent.rotation.x = 0.28; // pente vers les clients

  // L'enceinte du bar, posée sur le comptoir
  const hp = add(new THREE.BoxGeometry(0.55, 0.8, 0.45), new THREE.MeshLambertMaterial({ color: 0x23262d }), 1.9, 1.85, 3.6);
  const cone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.22, 0.06, 10),
    new THREE.MeshLambertMaterial({ color: 0x555b66 })
  );
  cone.rotation.x = Math.PI / 2;
  cone.position.set(1.9, 1.9, 3.3);
  g.add(cone);
  void hp;

  // Tables rondes + parasols + tabourets
  const spots = [[-4.6, 0.6], [-0.6, -1.4], [3.9, 0.4]];
  const parasolCol = [0xd9534f, 0xe8c33a, 0x4da6ff];
  spots.forEach(([tx, tz], i) => {
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.8, 6), boisFonce, tx, 0.7, tz);
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.07, 10), bois, tx, 1.12, tz);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), boisFonce, tx, 1.9, tz);
    const p = add(
      new THREE.ConeGeometry(1.5, 0.55, 8),
      new THREE.MeshLambertMaterial({ color: parasolCol[i % 3] }),
      tx, 2.8, tz
    );
    p.rotation.y = rand() * Math.PI;
    for (const a of [0.6, 2.4, 4.2]) {
      add(new THREE.CylinderGeometry(0.22, 0.26, 0.55, 6), bois,
        tx + Math.cos(a + i) * 1.15, 0.55, tz + Math.sin(a + i) * 1.15);
    }
  });

  // Guirlande lumineuse au-dessus de la terrasse (chaude, visible de nuit)
  const bulbGeo = new THREE.SphereGeometry(0.07, 5, 5);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const b = new THREE.Mesh(bulbGeo, bulbMat);
    b.position.set(-6.6 + t * 13.2, 3 - Math.sin(t * Math.PI) * 0.35 + 0.35, -3.9);
    b.userData.noShadow = true;
    g.add(b);
  }

  // Les habitués : PNJ posés entre les tables (statiques, zéro coût de tick)
  const chemises = [0xb0413e, 0x3d6b9e, 0x7a5ba8, 0x4e7a4a];
  spots.forEach(([tx, tz], i) => {
    const h = buildHuman({ shirt: chemises[i % chemises.length] });
    h.group.position.set(tx + 0.9, 0.3, tz + 0.5);
    h.group.rotation.y = Math.atan2(tx + 0.9 - tx, tz + 0.5 - tz) + Math.PI; // face à la table
    g.add(h.group);
    upgradeInPlace(ctx, h, (i % 2 ? CROWD.f : CROWD.m)[i % 6], { talk: true, selfAnimated: false });
  });
  const barman = buildHuman({ shirt: 0xe8e3d8 });
  upgradeInPlace(ctx, barman, CROWD.m[4], { selfAnimated: false });
  barman.group.position.set(-0.8, 0.3, 4.4);
  barman.group.rotation.y = Math.PI; // face aux clients
  g.add(barman.group);

  g.position.set(x, 0, z);
  g.rotation.y = ry;
  ctx.scene.add(g);

  // Collider : le plancher, une marche de 0,3 m qu'on grimpe tout seul
  // (boîte carrée englobante : la terrasse peut être orientée)
  ctx.colliders.push({
    minX: x - 7.6, maxX: x + 7.6, minY: 0, maxY: 0.3, minZ: z - 7.6, maxZ: z + 7.6,
  });

  // Musique d'ambiance : démarre à l'approche, volume selon la distance
  const src = createMusicSource();
  let started = false;
  ctx.updatables.push(() => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d > 60) { if (started) src.setVolume(0); return; }
    if (!started) { started = true; src.setVolume(0); src.start(trackId); }
    src.setVolume(gainForDistance(d, 0.45, 42));
  });

  ctx.interactables.push({
    x, z, r: 7,
    label: `E — ${nom}`,
    action: () => ctx.notify?.(`🍷 ${nom} — ici on refait le monde en musique, gone.`),
  });
}

export function buildBellecour(ctx, rect = BELLECOUR, real = false) {
  const w = rect.maxX - rect.minX, d = rect.maxZ - rect.minZ;
  const cx = (rect.minX + rect.maxX) / 2, cz = (rect.minZ + rect.maxZ) / 2;
  // Gravier stabilisé rose-rouge caractéristique de la place
  const gravelTex = makeGravelTexture();
  gravelTex.repeat.set(Math.max(6, Math.round(w / 6.4)), Math.max(5, Math.round(d / 6.3)));
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    // grain photo de près (render/matieres.js) sur le gravier peint
    withMatiere(new THREE.MeshLambertMaterial({ map: gravelTex }), 'sol', { size: 3.5, bump: 0.55, mix: 0.8, chroma: 0.2 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(cx, 0.02, cz);
  ctx.scene.add(plaza);

  // Statue équestre de Louis XIV (le « Roi de bronze » de Bellecour)
  const K = MAP.k; // gabarit de la place réglé à l'échelle 0,5
  buildLouisXIV(ctx, -2 * K, 6 * K);
  if (!real) return;

  // --- Version à l'échelle (vrai Lyon) : allées, jardin ouest, bancs -----
  const pathMat = withMatiere(new THREE.MeshLambertMaterial({ color: 0xd8cfba }), 'sol', { size: 3, bump: 0.5, mix: 0.8, chroma: 0.1 });
  const mkPath = (px, pz, pw, pd) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), pathMat);
    p.name = 'allee-bellecour'; // gardée hors de bakeSmallDecor (matière de près)
    p.rotation.x = -Math.PI / 2;
    p.position.set(px, 0.035, pz);
    ctx.scene.add(p);
  };
  mkPath(cx, cz, w, 8); // grande allée est-ouest
  mkPath(cx - w / 4, cz, 7, d);
  mkPath(cx + w / 4, cz, 7, d);

  // PRAIRIE À L'EST de la place (comme en vrai) : grande pelouse, parterres
  // fleuris et la statue de Saint-Exupéry
  const rand = makeRand(1900);
  // Pelouse TONDUE EN BANDES (deux verts alternés) : se lit comme du gazon
  // sans texture. Le gazon ne roussit pas à l'automne → noSeason. Tout ce
  // petit décor est fusionné avant le premier rendu (bakeSmallDecor).
  const evergreen = (color) => {
    const m = new THREE.MeshLambertMaterial({ color });
    m.userData.noSeason = true;
    return m;
  };
  // grain d'herbe photo de près (render/matieres.js) : les bandes sont
  // fusionnées en 2 maillages nommés, que bakeSmallDecor laisse tels quels
  const lawnMats = [evergreen(0x55803f), evergreen(0x4c7538)]
    .map((m) => withMatiere(m, 'herbe', { size: 2.5, bump: 0.45, mix: 0.85, chroma: 0.2 }));
  const lawnD = d - 10, bandes = Math.max(6, Math.round(lawnD / 5));
  const bandGeos = [[], []];
  for (let i = 0; i < bandes; i++) {
    const g = new THREE.PlaneGeometry(30 * K, lawnD / bandes);
    g.rotateX(-Math.PI / 2);
    g.translate(rect.maxX - 17 * K, 0.03, cz - lawnD / 2 + (i + 0.5) * (lawnD / bandes));
    bandGeos[i % 2].push(g);
  }
  bandGeos.forEach((list, k) => {
    if (!list.length) return;
    const lawn = new THREE.Mesh(mergeGeometries(list), lawnMats[k]);
    lawn.name = 'pelouse-bellecour';
    lawn.receiveShadow = true;
    ctx.scene.add(lawn);
  });
  // Parterres à la française : bordure de buis, terre, et massifs de fleurs
  // en anneaux de couleur (petits dômes à 20 triangles, matériaux partagés)
  const buisMat = evergreen(0x3d6431);
  const terreMat = new THREE.MeshLambertMaterial({ color: 0x5b4636 });
  const fleurMats = [0xd94f6b, 0xe8c33a, 0xf2efe6, 0xc23bb0].map((c) => new THREE.MeshLambertMaterial({ color: c }));
  const fleurGeo = new THREE.IcosahedronGeometry(0.3, 0);
  const feuilleGeo = new THREE.IcosahedronGeometry(0.34, 0);
  for (const bz of [cz - 17 * K, cz + 17 * K]) {
    const bx = rect.maxX - 17 * K;
    const terre = new THREE.Mesh(new THREE.BoxGeometry(21, 0.3, 11), terreMat);
    terre.position.set(bx, 0.15, bz);
    ctx.scene.add(terre);
    for (const [ox, oz, w2, d2] of [[0, -5.75, 22, 0.5], [0, 5.75, 22, 0.5], [-10.75, 0, 0.5, 11], [10.75, 0, 0.5, 11]]) {
      const buis = new THREE.Mesh(new THREE.BoxGeometry(w2, 0.55, d2), buisMat);
      buis.position.set(bx + ox, 0.28, bz + oz);
      ctx.scene.add(buis);
    }
    for (let ix = 0; ix < 22; ix++) {
      for (let iz = 0; iz < 11; iz++) {
        const fx = (ix - 10.5) * 0.93 + (rand() - 0.5) * 0.3, fz = (iz - 5) * 0.93 + (rand() - 0.5) * 0.3;
        // anneaux elliptiques : cœur, deux couronnes, bord
        const e = Math.hypot(fx / 10.2, fz / 5.2);
        const ring = e < 0.3 ? 0 : e < 0.58 ? 1 : e < 0.84 ? 2 : 3;
        const feuille = rand() < 0.18;
        const f = new THREE.Mesh(feuille ? feuilleGeo : fleurGeo, feuille ? buisMat : fleurMats[ring]);
        const k = 0.8 + rand() * 0.45;
        f.scale.set(k, k * 0.75, k);
        f.rotation.y = rand() * 6.28;
        f.position.set(bx + fx, 0.36 + k * 0.1, bz + fz);
        ctx.scene.add(f);
      }
    }
  }
  // Colonne Saint-Exupéry et son Petit Prince (vraie statue à Bellecour)
  const sx = rect.maxX - 17 * K, sz = cz;
  addBox(ctx, { x: sx, y: 0, z: sz, w: 1.6, h: 0.6, d: 1.6, color: 0xb0a896 });
  const colonne = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.55, 5.2, 10),
    new THREE.MeshLambertMaterial({ color: 0xcac2b0 })
  );
  colonne.position.set(sx, 3.2, sz);
  ctx.scene.add(colonne);
  // Aviateur assis au sommet + Petit Prince doré, sculptés (world/statue.js),
  // un peu agrandis pour se lire depuis la place
  const saintEx = buildSaintExupery();
  saintEx.position.set(sx, 5.8, sz);
  saintEx.scale.setScalar(1.5);
  saintEx.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ctx.scene.add(saintEx);
  ctx.pois?.push({ id: 'saintex', nom: 'Saint-Exupéry et le Petit Prince', emoji: '✈️', x: sx, z: sz });
  ctx.interactables.push({
    x: sx, z: sz, r: 5,
    label: 'E — Saluer Saint-Exupéry',
    action: () => ctx.notify?.('✈️ Antoine de Saint-Exupéry, gone de Lyon. « Dessine-moi un mouton. »'),
  });

  // Bancs le long de la grande allée
  for (let i = 0; i < 8; i++) {
    const bxp = rect.minX + 20 * K + i * ((w - 40 * K) / 7);
    for (const s of [-1, 1]) {
      addBox(ctx, { x: bxp, y: 0, z: cz + s * 6.4, w: 2.4, h: 0.55, d: 0.7, color: 0x7a5c3d });
    }
  }
}

function buildLouisXIV(ctx, x, z) {
  ctx.pois?.push({ id: 'roi', nom: 'Statue de Louis XIV', emoji: '👑', x, z });
  const stone = new THREE.MeshLambertMaterial({ color: 0x9b9384 });
  const stoneLight = new THREE.MeshLambertMaterial({ color: 0xb0a896 });

  // --- Piédestal monumental (double base étagée + fût + corniche) ---
  const ped = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.6, 4.8), stoneLight);
  base.position.y = 0.3;
  ped.add(base);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 4.0), stone);
  base2.position.y = 0.85;
  ped.add(base2);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.8, 3.1), stone);
  shaft.position.y = 2.5;
  ped.add(shaft);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.45, 3.7), stoneLight);
  cornice.position.y = 4.1;
  ped.add(cornice);
  ped.position.set(x, 0, z);
  ctx.scene.add(ped);
  ctx.colliders.push({ minX: x - 3.4, maxX: x + 3.4, minY: 0, maxY: 4.3, minZ: z - 2.4, maxZ: z + 2.4 });

  // Plaque gravée sur le fût (face sud)
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.1),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('LOUIS XIV', { color: '#d8c98e' }), transparent: true })
  );
  plaque.position.set(x, 2.5, z + 1.57);
  ctx.scene.add(plaque);

  // Bornes de pierre en ellipse autour du monument
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const px = x + Math.cos(a) * 5.6, pz = z + Math.sin(a) * 4.4;
    const borne = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.85, 8), stoneLight);
    borne.position.set(px, 0.42, pz);
    ctx.scene.add(borne);
    const boule = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), stone);
    boule.position.set(px, 0.95, pz);
    ctx.scene.add(boule);
  }

  // --- Statue de bronze (cheval + cavalier), agrandie, au sommet ---
  const st = new THREE.Group();
  st.position.set(x, 4.3, z);
  st.scale.setScalar(1.3);

  // Cheval et cavalier sculptés d'un seul tenant (world/statue.js)
  st.add(buildRoyalStatue());
  st.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ctx.scene.add(st);

  // --- LA COLÈRE DU ROI : éclairs en zigzag + grand flash ----------------
  const boltMat = new THREE.MeshBasicMaterial({ color: 0xeaf4ff });
  const bolts = new THREE.Group();
  const boltRand = makeRand(451);
  for (let b = 0; b < 3; b++) {
    const bolt = new THREE.Group();
    let px = x + (boltRand() - 0.5) * 20, py = 78, pz = z + (boltRand() - 0.5) * 20;
    const tx = x + (boltRand() - 0.5) * 2, tz = z + (boltRand() - 0.5) * 2;
    const STEPS = 8;
    for (let i = 0; i < STEPS; i++) {
      const t = (i + 1) / STEPS;
      const nx = px + (tx - px) / (STEPS - i) + (boltRand() - 0.5) * 14 * (1 - t);
      const ny = py - (py - 7) / (STEPS - i);
      const nz = pz + (tz - pz) / (STEPS - i) + (boltRand() - 0.5) * 14 * (1 - t);
      const len = Math.hypot(nx - px, ny - py, nz - pz);
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.3 * (1 - t * 0.5), len, 0.3 * (1 - t * 0.5)), boltMat
      );
      seg.position.set((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2);
      seg.lookAt(nx, ny, nz);
      seg.rotateX(Math.PI / 2);
      bolt.add(seg);
      px = nx; py = ny; pz = nz;
    }
    bolt.visible = false;
    bolts.add(bolt);
  }
  ctx.scene.add(bolts);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeLampHaloTexture(), color: 0xdcecff, transparent: true,
    opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  flash.scale.set(60, 60, 1);
  flash.position.set(x, 10, z);
  flash.userData.noShadow = true;
  ctx.scene.add(flash);

  // Easter egg « VIVE LE ROI » : 5 balles sur la statue → LA FOUDRE s'abat
  // (éclairs + tonnerre), le Roi se cabre, la Garde Royale charge. 30 s de
  // cooldown.
  let roiHits = 0;
  let roiCooldownUntil = 0;
  let roiAnim = -1; // temps d'animation en cours (-1 = inactif)
  const BASE_Y = 4.3; // hauteur de la statue sur le piédestal monumental
  const baseRotY = st.rotation.y;
  st.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.onHit = () => {
      const now = performance.now();
      if (now < roiCooldownUntil || roiAnim >= 0) return;
      roiHits += 1;
      if (roiHits >= 5) {
        roiHits = 0;
        roiCooldownUntil = now + 30000;
        roiAnim = 0;
        audio.thunder();
        ctx.notify?.('👑⚡ « ON NE TIRE PAS SUR LE ROI, GONE ! »');
        ctx.onRoi?.();
      }
    };
    ctx.shootables.push(o);
  });
  ctx.updatables.push((dt) => {
    if (roiAnim < 0) return;
    const prev = roiAnim;
    roiAnim += dt;
    const D = 1.6;
    if (prev < 0.75 && roiAnim >= 0.75) audio.thunder(); // second roulement
    if (roiAnim >= D) {
      roiAnim = -1;
      st.position.y = BASE_Y;
      st.rotation.set(0, baseRotY, 0);
      for (const b of bolts.children) b.visible = false;
      flash.material.opacity = 0;
      return;
    }
    const k = Math.sin((roiAnim / D) * Math.PI);
    st.position.y = BASE_Y + k * 0.9; // le cheval se cabre
    st.rotation.z = k * 0.38;
    st.rotation.y = baseRotY + Math.sin(roiAnim * 14) * 0.05; // frémissement
    // Éclairs stroboscopiques pendant la première seconde + flash qui décroît
    for (const b of bolts.children) {
      b.visible = roiAnim < 1.05 && Math.random() < 0.42;
    }
    flash.material.opacity = Math.max(0, 0.95 - roiAnim * 0.9) * (0.55 + Math.random() * 0.45);
  });
}

function buildBuildings(ctx, rand) {
  const reserved = [
    { minX: BELLECOUR.minX - 6, maxX: BELLECOUR.maxX + 6, minZ: BELLECOUR.minZ - 6, maxZ: BELLECOUR.maxZ + 6 },
    { minX: ARCADE.x - ARCADE.w / 2 - 8, maxX: ARCADE.x + ARCADE.w / 2 + 8, minZ: ARCADE.z - ARCADE.d / 2 - 12, maxZ: ARCADE.z + ARCADE.d / 2 + 12 },
    { minX: RANGE.x - RANGE.width / 2 - 8, maxX: RANGE.x + RANGE.width / 2 + 8, minZ: RANGE.backZ - 8, maxZ: RANGE.counterZ + 12 },
    // Marge large : quais + avenues + stationnement — aucun bâtiment ne
    // déborde sur l'eau, la chaussée ou les voitures garées
    { minX: SAONE.minX - 18, maxX: SAONE.maxX + 18, minZ: -300, maxZ: 300 },
    { minX: RHONE.minX - 18, maxX: RHONE.maxX + 18, minZ: -300, maxZ: 300 },
    { minX: -300, maxX: 300, minZ: -9, maxZ: 9 }, // axe est-ouest (ponts)
    { minX: MUR_PEINT.x - 26, maxX: MUR_PEINT.x + 26, minZ: MUR_PEINT.z - 12, maxZ: MUR_PEINT.z + 16 },
    { minX: 105, maxX: 130, minZ: -65, maxZ: -25 }, // tour Part-Dieu
    { minX: -400, maxX: -127, minZ: -300, maxZ: 300 }, // pied de Fourvière
    // Pointe de la Confluence : plan d'eau + Musée des Confluences
    { minX: SAONE.maxX, maxX: RHONE.minX, minZ: CONFLUENCE_Z - 34, maxZ: 300 },
  ];
  const isReserved = (x, z, half) =>
    reserved.some((r) =>
      x + half > r.minX && x - half < r.maxX && z + half > r.minZ && z - half < r.maxZ
    );

  const lots = [];
  const antennaMat = new THREE.MeshLambertMaterial({ color: 0x444a55 });
  const acMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });

  // Enseignes néon type Confluence : ternes le jour, éclatantes la nuit
  const NEON_NAMES = [
    'BOUCHON', 'LE GONE', 'CHEZ PAULETTE', 'QUENELLE D’OR', 'PRALINE ROSE',
    'BAR GUIGNOL', 'LA FENOTTE', 'CAFÉ DES CANUTS', 'LE MÂCHON', 'HÔTEL',
    'TRABOULE CLUB', 'PIZZA DES PENTES',
  ];
  const NEON_COLORS = ['#ff3df0', '#00ffd5', '#ffe14d', '#4dff6a', '#ff7a4d', '#4da6ff'];
  const neonMats = [];
  const neonGlows = [];
  const neonGlowTex = makeLampHaloTexture();
  function addNeonSign(x, z, w, d, rand) {
    const name = NEON_NAMES[Math.floor(rand() * NEON_NAMES.length)];
    const color = NEON_COLORS[Math.floor(rand() * NEON_COLORS.length)];
    const sw = Math.min(w * 0.7, 6.5);
    const sy = 4.2 + rand() * 2.2;
    const mat = new THREE.MeshBasicMaterial({
      map: makeTextTexture(name, {
        color, width: 256, height: 64,
        font: 'bold 34px "Courier New", monospace',
      }),
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 0.25), mat);
    const face = Math.floor(rand() * 4);
    if (face === 0) sign.position.set(x, sy, z + d / 2 + 0.06);
    else if (face === 1) { sign.position.set(x, sy, z - d / 2 - 0.06); sign.rotation.y = Math.PI; }
    else if (face === 2) { sign.position.set(x + w / 2 + 0.06, sy, z); sign.rotation.y = Math.PI / 2; }
    else { sign.position.set(x - w / 2 - 0.06, sy, z); sign.rotation.y = -Math.PI / 2; }
    sign.userData.noShadow = true;
    ctx.scene.add(sign);
    neonMats.push(mat);
    // Halo coloré derrière l'enseigne, la nuit uniquement
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: neonGlowTex, color: new THREE.Color(color), transparent: true,
      opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(sw * 1.7, sw * 0.8, 1);
    glow.position.copy(sign.position);
    ctx.scene.add(glow);
    neonGlows.push(glow.material);
  }

  for (let gx = -126; gx <= 126; gx += 24) {
    for (let gz = -126; gz <= 126; gz += 24) {
      const x = gx + (rand() - 0.5) * 4;
      const z = gz + (rand() - 0.5) * 4;
      const w = 12 + rand() * 6;
      const d = 12 + rand() * 6;
      if (isReserved(x, z, Math.max(w, d) / 2 + 1)) continue;
      // Croix-Rousse (nord) et Vieux Lyon (ouest) : immeubles plus hauts/serrés
      const tall = z < -90 || x < -104;
      const h = (tall ? 12 : 8) + rand() * (tall ? 14 : 12);
      const color = new THREE.Color(PALETTE[Math.floor(rand() * PALETTE.length)]);
      const mesh = addBox(ctx, { x, z, w, h, d, color, taggable: true });
      paintFacade(mesh, rand, h);
      // Corniche / toit débordant
      addBox(ctx, { x, y: h, z, w: w + 0.8, h: 0.45, d: d + 0.8, color: 0x7d6a58, collider: false });
      lots.push({ x, z, w, d });

      // Silhouettes variées pour casser le côté cubique
      const style = rand();
      if (style < 0.32) {
        // Étage en retrait (attique)
        const tw = w * 0.62, td = d * 0.62, th = 2.6 + rand() * 2.4;
        const top = addBox(ctx, {
          x: x + (rand() - 0.5) * (w - tw) * 0.4,
          y: h + 0.45,
          z: z + (rand() - 0.5) * (d - td) * 0.4,
          w: tw, h: th, d: td,
          color, collider: false,
        });
        paintFacade(top, rand, th + 4);
        addBox(ctx, {
          x: top.position.x, y: h + 0.45 + th, z: top.position.z,
          w: tw + 0.6, h: 0.35, d: td + 0.6, color: 0x7d6a58, collider: false,
        });
      } else if (style < 0.62) {
        // Toiture en pente (tuiles lyonnaises ou zinc parisien)
        const roofH = 2.2 + rand() * 2.2;
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry((w + 0.8) / Math.SQRT2, roofH, 4),
          rand() < 0.65 ? getTileRoofMat() : getZincRoofMat()
        );
        roof.rotation.y = Math.PI / 4;
        roof.scale.z = (d + 0.8) / (w + 0.8);
        roof.position.set(x, h + 0.45 + roofH / 2, z);
        ctx.scene.add(roof);
      }

      // Détails de toit (pas de collider : purement décoratif)
      if (rand() < 0.45) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2 + rand() * 3, 5), antennaMat);
        ant.position.set(x + (rand() - 0.5) * w * 0.5, h + 1.4, z + (rand() - 0.5) * d * 0.5);
        ctx.scene.add(ant);
      }
      if (rand() < 0.35) {
        const ac = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 1.2), acMat);
        ac.position.set(x + (rand() - 0.5) * w * 0.4, h + 0.8, z + (rand() - 0.5) * d * 0.4);
        ctx.scene.add(ac);
      }
      // Cheminées lyonnaises
      if (rand() < 0.5) {
        const chim = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.4, 0.6),
          new THREE.MeshLambertMaterial({ color: 0xb05a4a }));
        chim.position.set(x + (rand() - 0.5) * w * 0.5, h + 1.1, z + (rand() - 0.5) * d * 0.5);
        ctx.scene.add(chim);
      }
      // Enseigne néon sur ~1 immeuble sur 4
      if (rand() < 0.26 && h >= 8) addNeonSign(x, z, w, d, rand);
    }
  }

  // Les néons s'embrasent à la nuit tombée (et restent ternes le jour)
  ctx.updatables.push(() => {
    const night = ctx.env?.night ?? 0;
    const on = Math.max(0, night * 1.2 - 0.2);
    const v = 0.3 + 0.7 * on;
    for (const m of neonMats) m.color.setScalar(v);
    for (const m of neonGlows) m.opacity = on * 0.5;
  });

  // Trottoirs : un seul InstancedMesh pour tous les îlots
  const walkGeo = new THREE.PlaneGeometry(1, 1);
  walkGeo.rotateX(-Math.PI / 2);
  const walkTex = makeSidewalkTexture();
  walkTex.repeat.set(8, 8);
  const walk = new THREE.InstancedMesh(
    walkGeo,
    new THREE.MeshLambertMaterial({ map: walkTex }),
    lots.length
  );
  const m = new THREE.Matrix4();
  lots.forEach((lot, i) => {
    m.makeScale(lot.w + 5, 1, lot.d + 5);
    m.setPosition(lot.x, 0.012, lot.z);
    walk.setMatrixAt(i, m);
  });
  walk.instanceMatrix.needsUpdate = true;
  ctx.scene.add(walk);
}

// Façade : texture canvas par immeuble, style haussmannien lyonnais —
// bandeaux d'étage, fenêtres hautes encadrées de pierre avec garde-corps
// fer forgé, balcon filant, rez-de-chaussée commerçant avec auvent coloré.
const AWNING_COLORS = ['#8c2f39', '#2f5d47', '#31466b', '#6d4a2f', '#484f5c'];
function paintFacade(mesh, rand, buildingH) {
  const { width, height, depth } = mesh.geometry.parameters;
  const W = 192, H = 384;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const baseColor = mesh.material.color;
  g.fillStyle = '#' + baseColor.getHexString();
  g.fillRect(0, 0, W, H);

  // Grain de pierre (léger bruit clair/foncé)
  for (let i = 0; i < 700; i++) {
    const a = 0.04 + rand() * 0.06;
    g.fillStyle = rand() < 0.5 ? `rgba(255,250,240,${a})` : `rgba(70,60,45,${a})`;
    g.fillRect(rand() * W, rand() * H, 2 + rand() * 3, 2 + rand() * 3);
  }

  const storeH = Math.min(80, Math.round(H * (3.4 / buildingH))); // rez-de-chaussée
  const rows = Math.max(2, Math.floor(height / 3));
  const cols = Math.max(2, Math.floor(Math.max(width, depth) / 2.8));
  const usableH = H - storeH - 14;
  const ch = usableH / rows, cw = W / cols;
  const balconyRow = rows >= 4 ? rows - 2 : -1; // balcon filant au « 2e étage »

  for (let r = 0; r < rows; r++) {
    const rowY = 14 + r * ch;
    // Bandeau de refend entre étages (joint + rehaut de lumière)
    g.fillStyle = 'rgba(90, 78, 60, 0.35)';
    g.fillRect(0, rowY - 2, W, 2);
    g.fillStyle = 'rgba(255, 252, 244, 0.30)';
    g.fillRect(0, rowY, W, 1.5);

    for (let c = 0; c < cols; c++) {
      const wx = c * cw + cw * 0.24;
      const wy = rowY + ch * 0.16;
      const ww = cw * 0.52, wh = ch * 0.62;

      // Encadrement en pierre saillante (clair, ombré à droite/dessous)
      g.fillStyle = 'rgba(250, 246, 236, 0.85)';
      g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      g.fillStyle = 'rgba(80, 70, 55, 0.4)';
      g.fillRect(wx + ww + 1, wy - 3, 2, wh + 6);
      g.fillRect(wx - 3, wy + wh + 1, ww + 6, 2);

      // Vitre : dégradé de reflet de ciel, parfois fenêtre allumée
      const lit = rand() < 0.14;
      if (lit) {
        const gl = g.createLinearGradient(0, wy, 0, wy + wh);
        gl.addColorStop(0, '#ffe3a6');
        gl.addColorStop(1, '#e8ab5e');
        g.fillStyle = gl;
      } else {
        const gl = g.createLinearGradient(0, wy, 0, wy + wh);
        gl.addColorStop(0, '#7e8fa3');
        gl.addColorStop(0.45, '#48586b');
        gl.addColorStop(1, '#2e3947');
        g.fillStyle = gl;
      }
      g.fillRect(wx, wy, ww, wh);
      if (!lit) {
        // Reflet diagonal
        g.fillStyle = 'rgba(190, 212, 232, 0.20)';
        g.beginPath();
        g.moveTo(wx, wy);
        g.lineTo(wx + ww * 0.65, wy);
        g.lineTo(wx, wy + wh * 0.65);
        g.closePath();
        g.fill();
      }
      // Croisée à la française (meneau + 2 traverses)
      g.fillStyle = 'rgba(246, 242, 232, 0.95)';
      g.fillRect(wx + ww / 2 - 1.2, wy, 2.4, wh);
      g.fillRect(wx, wy + wh * 0.36 - 1, ww, 2);
      g.fillRect(wx, wy + wh * 0.72 - 1, ww, 2);

      // Garde-corps fer forgé (balconnet) sauf sur le balcon filant
      if (r !== balconyRow) {
        g.strokeStyle = 'rgba(28, 30, 34, 0.75)';
        g.lineWidth = 1.2;
        const ry0 = wy + wh - ch * 0.14;
        g.beginPath();
        g.moveTo(wx - 2, ry0);
        g.lineTo(wx + ww + 2, ry0);
        g.stroke();
        g.lineWidth = 0.8;
        for (let bx = wx; bx <= wx + ww; bx += 4) {
          g.beginPath();
          g.moveTo(bx, ry0);
          g.lineTo(bx, wy + wh);
          g.stroke();
        }
      }
      // Appui de fenêtre (ombre portée)
      g.fillStyle = 'rgba(0, 0, 0, 0.22)';
      g.fillRect(wx - 4, wy + wh + 3, ww + 8, 2.5);
    }

    // Balcon filant : dalle claire + longue grille sur toute la largeur
    if (r === balconyRow) {
      const by = rowY + ch * 0.78;
      g.fillStyle = 'rgba(245, 240, 228, 0.9)';
      g.fillRect(0, by + ch * 0.14, W, 4);
      g.strokeStyle = 'rgba(26, 28, 32, 0.8)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, by - ch * 0.1);
      g.lineTo(W, by - ch * 0.1);
      g.stroke();
      g.lineWidth = 0.8;
      for (let bx = 2; bx < W; bx += 4) {
        g.beginPath();
        g.moveTo(bx, by - ch * 0.1);
        g.lineTo(bx, by + ch * 0.14);
        g.stroke();
      }
    }
  }

  // Corniche moulurée en haut (double bande claire + ombre)
  g.fillStyle = 'rgba(255, 252, 244, 0.5)';
  g.fillRect(0, 0, W, 7);
  g.fillStyle = 'rgba(70, 60, 46, 0.35)';
  g.fillRect(0, 7, W, 3);

  // Rez-de-chaussée : soubassement pierre + devantures
  const gy = H - storeH;
  g.fillStyle = 'rgba(158, 146, 122, 0.9)'; // pierre de soubassement
  g.fillRect(0, gy, W, storeH);
  for (let i = 0; i < 120; i++) {
    const a = 0.05 + rand() * 0.07;
    g.fillStyle = rand() < 0.5 ? `rgba(255,250,240,${a})` : `rgba(60,52,40,${a})`;
    g.fillRect(rand() * W, gy + rand() * storeH, 3, 3);
  }
  // Deux vitrines + une porte
  const awning = AWNING_COLORS[Math.floor(rand() * AWNING_COLORS.length)];
  for (const [sx, sw] of [[10, 62], [86, 56]]) {
    // Enseigne au-dessus de la vitrine
    g.fillStyle = awning;
    g.fillRect(sx - 4, gy + 4, sw + 8, 13);
    g.fillStyle = 'rgba(255, 244, 214, 0.85)';
    for (let tx = sx + 4; tx < sx + sw - 6; tx += 9) {
      g.fillRect(tx, gy + 8, 6, 5); // lettres stylisées
    }
    // Vitrine sombre reflétante
    const gl = g.createLinearGradient(0, gy + 19, 0, H - 6);
    gl.addColorStop(0, '#3d4756');
    gl.addColorStop(1, '#191f28');
    g.fillStyle = gl;
    g.fillRect(sx, gy + 19, sw, storeH - 25);
    g.fillStyle = 'rgba(190, 212, 232, 0.14)';
    g.beginPath();
    g.moveTo(sx, gy + 19);
    g.lineTo(sx + sw * 0.5, gy + 19);
    g.lineTo(sx, H - 6 - (storeH - 25) * 0.4);
    g.closePath();
    g.fill();
    // Auvent en toile au-dessus (bande + festons)
    g.fillStyle = awning;
    g.fillRect(sx - 3, gy + 17, sw + 6, 5);
    for (let fx = sx - 3; fx < sx + sw + 3; fx += 8) {
      g.beginPath();
      g.arc(fx + 4, gy + 22, 4, 0, Math.PI);
      g.fill();
    }
  }
  // Porte cochère en bois
  g.fillStyle = '#4a3624';
  g.fillRect(150, gy + 19, 26, storeH - 19);
  g.fillStyle = 'rgba(255, 240, 210, 0.25)';
  g.fillRect(152, gy + 22, 10, storeH - 26);
  g.fillRect(164, gy + 22, 10, storeH - 26);

  // Ombre au pied du mur (faux ambient occlusion)
  const grad = g.createLinearGradient(0, gy - 26, 0, H);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.3)');
  g.fillStyle = grad;
  g.fillRect(0, gy - 26, W, storeH + 26);
  // AO vertical léger sur les angles du bâtiment
  for (const [ex, dir] of [[0, 1], [W, -1]]) {
    const ecg = g.createLinearGradient(ex, 0, ex + dir * 14, 0);
    ecg.addColorStop(0, 'rgba(0,0,0,0.18)');
    ecg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = ecg;
    g.fillRect(Math.min(ex, ex + dir * 14), 0, 14, H);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // Façades sur les 4 côtés, vrai toit-terrasse dessus (ordre BoxGeometry :
  // +x, -x, +y (toit), -y, +z, -z) — fini les fenêtres coupées sans toit
  const facadeMat = new THREE.MeshLambertMaterial({ map: tex });
  const roof = getFlatRoofMat();
  mesh.material = [facadeMat, facadeMat, roof, roof, facadeMat, facadeMat];
}

export function buildMurPeint(ctx) {
  // Grande fresque murale à taguer, hommage à la Fresque des Lyonnais :
  // fenêtres en trompe-l'œil et personnages célèbres peints sur le mur.
  // Vrai Lyon : peinte À PLAT sur la façade OSM retenue (cityReal.js).
  const fw = ctx.fresqueWall;
  if (fw) {
    const ex = (fw.x2 - fw.x1) / fw.len, ez = (fw.z2 - fw.z1) / fw.len;
    const ox = -ez, oz = ex; // normale extérieure (murs en sens horaire)
    const w = Math.min(fw.len - 0.6, 34);
    const h = Math.min(fw.h - 1, 16);
    const mx = (fw.x1 + fw.x2) / 2, mz = (fw.z1 + fw.z2) / 2;
    const ry = Math.atan2(ox, oz);
    const fresque = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.25),
      new THREE.MeshLambertMaterial({ map: makeFresqueTexture() })
    );
    fresque.position.set(mx + ox * 0.14, fw.yBase + 0.3 + h / 2, mz + oz * 0.14);
    fresque.rotation.y = ry;
    fresque.userData.taggable = true;
    ctx.taggables.push(fresque);
    ctx.scene.add(fresque);
    ctx.pois?.push({ id: 'fresque', nom: 'Fresque des Lyonnais', emoji: '🎨', x: mx + ox * 6, z: mz + oz * 6 });
    return;
  }
  const { x, z, w, h } = MUR_PEINT;
  const wall = addBox(ctx, {
    x, z, w, h, d: 2.5, taggable: true,
    material: new THREE.MeshLambertMaterial({ map: makeFresqueTexture() }),
  });
  void wall;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 2.4),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('MUR DES LYONNAIS', { color: '#ffb347' }), transparent: true })
  );
  sign.position.set(x, h + 1.6, z + 1.3);
  ctx.scene.add(sign);
}

// La ficelle : funiculaire entre le pied du Vieux Lyon et l'esplanade de
// Fourvière. La cabine n'est pas synchronisée entre clients (comme la Grande
// Roue) : chacun voit sa propre montée, aucun trafic réseau.
// A = gare basse, B = gare haute (esplanade) — THREE.Vector3
export function buildFunicular(ctx, A, B) {
  ctx.pois?.push({ id: 'ficelle', nom: 'La ficelle (funiculaire)', emoji: '🚋', x: A.x, z: A.z });
  const dir = B.clone().sub(A);
  const RIDE_S = 12;

  // Voie : une poutre inclinée + pylônes plantés dans la pente
  const railMat = new THREE.MeshLambertMaterial({ color: 0x4a4f58 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.22, dir.length()), railMat);
  rail.position.copy(A).addScaledVector(dir, 0.5);
  rail.lookAt(B);
  ctx.scene.add(rail);
  for (const t of [0.16, 0.36, 0.56, 0.76]) {
    const p = A.clone().addScaledVector(dir, t);
    const gy = Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0);
    const h = Math.max(0.6, p.y - gy);
    const pyl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, h, 6), railMat);
    pyl.position.set(p.x, gy + h / 2, p.z);
    ctx.scene.add(pyl);
  }

  // Quais de gare + enseigne
  const quaiMat = new THREE.MeshLambertMaterial({ color: 0x8d8676 });
  for (const s of [A, B]) {
    const quai = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 6), quaiMat);
    quai.position.set(s.x, s.y - 0.55, s.z + 3.4);
    ctx.scene.add(quai);
  }
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 1.3),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('LA FICELLE', { color: '#ffe14d' }), transparent: true })
  );
  sign.position.set(A.x, 3.4, A.z + 6.2);
  ctx.scene.add(sign);

  // Cabine rouge de la ficelle
  const cabin = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xb03a30 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.1, 3.6), red);
  body.position.y = 1.25;
  cabin.add(body);
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x9fc4d8 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.8, 3.0), glassMat);
  glass.position.y = 1.7;
  cabin.add(glass);
  const roofC = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 3.7),
    new THREE.MeshLambertMaterial({ color: 0x6e2a24 }));
  roofC.position.y = 2.4;
  cabin.add(roofC);
  cabin.position.copy(A);
  ctx.scene.add(cabin);

  let t = 0; // 0 = gare basse, 1 = gare haute
  let riding = 0; // 0 : à quai, +1 : montée, -1 : descente
  const pos = new THREE.Vector3();

  ctx.updatables.push((dt) => {
    if (riding === 0) return;
    t = Math.max(0, Math.min(1, t + (riding * dt) / RIDE_S));
    pos.copy(A).addScaledVector(dir, t);
    cabin.position.copy(pos);
    if (t >= 1 || t <= 0) {
      const arrived = riding > 0;
      riding = 0;
      if (arrived) {
        const ex = B.x, ez = B.z + 3.4;
        ctx.rideTick?.(ex, Math.max(0, ctx.terrainHeight?.(ex, ez) ?? 0), ez);
        ctx.notify?.('🚋 Terminus Fourvière ! La basilique est à deux pas.');
      } else {
        ctx.rideTick?.(A.x, 0, A.z + 3.4);
        ctx.notify?.('🚋 Terminus Vieux Lyon, tout le monde descend !');
      }
    } else {
      ctx.rideTick?.(pos.x, pos.y + 0.3, pos.z);
    }
  });
  ctx.abortRides?.push(() => { riding = 0; });

  ctx.interactables.push({
    x: A.x, z: A.z + 3.4, r: 3.6,
    label: 'E — Prendre la ficelle (funiculaire)',
    action: () => {
      if (riding) return;
      t = 0;
      riding = 1;
      ctx.notify?.('🚋 La ficelle s’ébranle… direction Fourvière !');
    },
  });
  ctx.interactables.push({
    x: B.x, z: B.z + 3.4, r: 4,
    label: 'E — Redescendre en ficelle',
    action: () => {
      if (riding) return;
      t = 1;
      riding = -1;
      ctx.notify?.('🚋 Descente sur le Vieux Lyon, accroche-toi gone.');
    },
  });
}

// Fresque des Lyonnais version low-poly : mur crème, fenêtres en trompe-l'œil,
// et personnages naïfs peints aux balcons avec leur nom.
// Fresque des Lyonnais (12/12/2026) : façade en trompe-l'œil peinte en
// 2048 × 1024 (1024 × 512 en tactile), hasard à GRAINE FIXE (la même chez
// tous — l'ancienne version en 512 × 256 tirait Math.random) : 3 étages de
// fenêtres à balcon où se penchent des figures lyonnaises naïves (silhouettes
// à attributs, pas des portraits), rez-de-chaussée à boutiques peintes.
function makeFresqueTexture() {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const S = touch ? 0.5 : 1;
  const W = 2048 * S, H = 1024 * S;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.scale(S, S);
  const rnd = makeRand(1978); // année de la 1re fresque de CitéCréation
  const R = (a, b) => a + (b - a) * rnd();

  // ciel peint au-dessus de la corniche et toit de tuiles
  const sky = g.createLinearGradient(0, 0, 0, 120);
  sky.addColorStop(0, '#8db4d6');
  sky.addColorStop(1, '#cfe0ea');
  g.fillStyle = sky;
  g.fillRect(0, 0, 2048, 120);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 7; i++) {
    const x = R(0, 2048), y = R(20, 70);
    for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + k * 28, y + R(-6, 6), R(26, 44), R(10, 16), 0, 0, Math.PI * 2); g.fill(); }
  }
  g.fillStyle = '#a9553e';
  g.fillRect(0, 84, 2048, 36);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < 2048; x += 22) g.fillRect(x, 84, 2, 36);
  // lucarnes
  for (let c = 0; c < 7; c++) {
    const x = 146 + c * 293;
    g.fillStyle = '#e9dcc3'; g.fillRect(x - 34, 46, 68, 74);
    g.fillStyle = '#7d8a96'; g.beginPath(); g.moveTo(x - 44, 50); g.lineTo(x, 18); g.lineTo(x + 44, 50); g.fill();
    g.fillStyle = '#2f3a45'; g.fillRect(x - 20, 64, 40, 50);
  }

  // façade : enduit crème + grain + chaînages
  g.fillStyle = '#ecdcbf';
  g.fillRect(0, 120, 2048, 904);
  for (let i = 0; i < 26000; i++) {
    const a = R(0.02, 0.07);
    g.fillStyle = rnd() < 0.5 ? `rgba(255,250,240,${a})` : `rgba(110,85,60,${a})`;
    g.fillRect(R(0, 2048), R(120, 1024), 2, 2);
  }
  // corniche et cordons
  const cordon = (y, h) => {
    g.fillStyle = '#d9c6a2'; g.fillRect(0, y, 2048, h);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y, 2048, 3);
    g.fillStyle = 'rgba(60,40,20,0.25)'; g.fillRect(0, y + h, 2048, 6);
  };
  cordon(120, 26);

  // FIGURES (attributs naïfs, pas de portraits) : nom, habit, peau, cheveux,
  // attribut
  const FIG = [
    { n: 'GUIGNOL', b: '#b53a2b', hair: '#3a2617', a: 'guignol' },
    { n: 'GNAFRON', b: '#5b3f2a', hair: '#cfcfcf', a: 'gnafron' },
    { n: 'BOCUSE', b: '#f7f5ef', hair: '#bdbdbd', a: 'toque' },
    { n: 'LOUIS LUMIÈRE', b: '#40495a', hair: '#2a2420', a: 'camera' },
    { n: 'AUGUSTE LUMIÈRE', b: '#4b4038', hair: '#2a2420', a: 'barbe' },
    { n: 'SAINT-EXUPÉRY', b: '#7d6440', hair: '#3a2c1e', a: 'aviateur' },
    { n: 'AMPÈRE', b: '#34507a', hair: '#e0e0e0', a: 'pile' },
    { n: 'JACQUARD', b: '#6a3d5c', hair: '#d8d8d8', a: 'metier' },
    { n: 'LA MÈRE BRAZIER', b: '#2e2e33', hair: '#6b6b6b', a: 'tablier' },
    { n: 'L\'ABBÉ PIERRE', b: '#3b3b3b', hair: '#e6e6e6', a: 'beret' },
    { n: 'PUVIS DE CHAVANNES', b: '#6e5a3c', hair: '#cfcfcf', a: 'palette' },
    { n: 'UNE FENOTTE', b: '#a0528f', hair: '#7a3a1d', a: 'fleurs' },
    { n: 'UN CANUT', b: '#8a6a3a', hair: '#4a3020', a: 'soie' },
    { n: 'LE GONE', b: '#2f6e4f', hair: '#c48a3a', a: 'ballon' },
  ];
  const skin = ['#efcfae', '#e6bf98', '#d9a77e', '#c88f66'];
  const slots = [];
  for (let f = 0; f < 3; f++) for (let c = 0; c < 7; c++) slots.push([f, c]);
  // 14 figures sur 21 fenêtres : tirage déterministe
  for (let i = slots.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [slots[i], slots[k]] = [slots[k], slots[i]]; }
  const who = new Map();
  FIG.forEach((fg, i) => who.set(slots[i].join(','), fg));

  const figure = (fg, cx, by) => {
    const sk = skin[Math.floor(rnd() * skin.length)];
    // bras accoudés au garde-corps
    g.fillStyle = fg.b;
    g.beginPath(); g.roundRect(cx - 50, by - 22, 100, 26, 12); g.fill();
    // buste
    g.beginPath(); g.roundRect(cx - 36, by - 92, 72, 80, 20); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(cx + 10, by - 90, 26, 76);
    // mains
    g.fillStyle = sk;
    g.beginPath(); g.arc(cx - 46, by - 9, 9, 0, Math.PI * 2); g.arc(cx + 46, by - 9, 9, 0, Math.PI * 2); g.fill();
    // cou + tête
    g.fillRect(cx - 9, by - 104, 18, 16);
    g.beginPath(); g.ellipse(cx, by - 126, 24, 28, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(120,60,40,0.18)'; g.beginPath(); g.ellipse(cx + 9, by - 124, 12, 24, 0, 0, Math.PI * 2); g.fill();
    // cheveux
    g.fillStyle = fg.hair;
    g.beginPath(); g.ellipse(cx, by - 144, 25, 13, 0, Math.PI, 0); g.fill();
    // yeux, sourire
    g.fillStyle = '#2a211b';
    g.fillRect(cx - 10, by - 130, 5, 5); g.fillRect(cx + 5, by - 130, 5, 5);
    g.strokeStyle = '#7a3b2a'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, by - 118, 8, 0.2, Math.PI - 0.2); g.stroke();
    const A = fg.a;
    if (A === 'guignol') {
      g.fillStyle = '#2b2118'; g.beginPath(); g.moveTo(cx - 34, by - 146); g.quadraticCurveTo(cx, by - 186, cx + 34, by - 146); g.fill();
      g.fillStyle = '#3a2617'; g.fillRect(cx - 6, by - 150, 30, 8); // natte
    } else if (A === 'gnafron') {
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(cx, by - 118, 6, 0, Math.PI * 2); g.fill(); // nez rouge
      g.fillStyle = '#4a2b1a'; g.fillRect(cx - 28, by - 160, 56, 12);
      g.fillStyle = '#7a1e3a'; g.fillRect(cx + 38, by - 60, 14, 36); // pot de beaujolais
    } else if (A === 'toque') {
      g.fillStyle = '#ffffff'; g.fillRect(cx - 20, by - 186, 40, 36);
      g.beginPath(); g.arc(cx - 12, by - 186, 14, 0, Math.PI * 2); g.arc(cx + 12, by - 186, 14, 0, Math.PI * 2); g.arc(cx, by - 196, 15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b5fa8'; g.fillRect(cx - 36, by - 92, 72, 10); // col bleu-blanc-rouge
      g.fillStyle = '#c0392b'; g.fillRect(cx + 12, by - 92, 24, 10);
    } else if (A === 'camera') {
      g.fillStyle = '#5b3a22'; g.fillRect(cx + 30, by - 72, 40, 30);
      g.fillStyle = '#1e1e22'; g.beginPath(); g.arc(cx + 76, by - 57, 9, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(cx + 40, by - 80, 10, 0, Math.PI * 2); g.arc(cx + 62, by - 80, 10, 0, Math.PI * 2); g.fill();
    } else if (A === 'barbe') {
      g.fillStyle = fg.hair; g.beginPath(); g.moveTo(cx - 18, by - 118); g.quadraticCurveTo(cx, by - 86, cx + 18, by - 118); g.fill();
    } else if (A === 'aviateur') {
      g.fillStyle = '#5d4632'; g.beginPath(); g.arc(cx, by - 134, 26, Math.PI, 0); g.fill();
      g.fillStyle = '#9ecbe0'; g.fillRect(cx - 20, by - 146, 16, 9); g.fillRect(cx + 4, by - 146, 16, 9);
      g.fillStyle = '#e9e2d0'; g.fillRect(cx - 36, by - 94, 72, 8); // écharpe
      // le Petit Prince sur l'épaule (silhouette)
      g.fillStyle = '#5a8f4f'; g.beginPath(); g.roundRect(cx - 74, by - 64, 22, 30, 6); g.fill();
      g.fillStyle = '#e8c33a'; g.beginPath(); g.arc(cx - 63, by - 72, 9, 0, Math.PI * 2); g.fill();
    } else if (A === 'pile') {
      g.fillStyle = '#b08d57'; for (let k = 0; k < 4; k++) g.fillRect(cx + 34, by - 30 - k * 12, 22, 9);
      g.strokeStyle = '#e0b23a'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 45, by - 78); g.lineTo(cx + 38, by - 92); g.lineTo(cx + 50, by - 96); g.lineTo(cx + 42, by - 110); g.stroke();
    } else if (A === 'metier') {
      g.fillStyle = '#7a5a36'; g.fillRect(cx + 34, by - 80, 6, 60); g.fillRect(cx + 66, by - 80, 6, 60); g.fillRect(cx + 34, by - 80, 38, 6);
      g.strokeStyle = '#e9d9a8'; g.lineWidth = 1.5; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(cx + 42 + k * 4, by - 74); g.lineTo(cx + 42 + k * 4, by - 22); g.stroke(); }
    } else if (A === 'tablier') {
      g.fillStyle = '#ffffff'; g.fillRect(cx - 24, by - 76, 48, 58);
      g.fillStyle = '#d9b07a'; g.beginPath(); g.ellipse(cx + 54, by - 30, 20, 10, 0, 0, Math.PI * 2); g.fill(); // volaille demi-deuil
    } else if (A === 'beret') {
      g.fillStyle = '#1f1f22'; g.beginPath(); g.ellipse(cx, by - 152, 30, 10, -0.15, 0, Math.PI * 2); g.fill();
      g.fillStyle = fg.hair; g.beginPath(); g.moveTo(cx - 20, by - 116); g.quadraticCurveTo(cx, by - 78, cx + 20, by - 116); g.fill();
      g.fillStyle = '#4a4a4a'; g.fillRect(cx - 40, by - 96, 80, 14); // pèlerine
    } else if (A === 'palette') {
      g.fillStyle = '#c9a36a'; g.beginPath(); g.ellipse(cx + 54, by - 50, 24, 16, 0.4, 0, Math.PI * 2); g.fill();
      for (const [dx, dy, col] of [[-8, -6, '#c0392b'], [4, -10, '#2c6e8f'], [12, 2, '#e0b23a'], [-2, 6, '#3e7d4f']]) { g.fillStyle = col; g.beginPath(); g.arc(cx + 54 + dx, by - 50 + dy, 4, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#1f1f22'; g.beginPath(); g.ellipse(cx, by - 152, 28, 9, 0, 0, Math.PI * 2); g.fill();
    } else if (A === 'fleurs') {
      g.fillStyle = '#7a3a1d'; g.beginPath(); g.ellipse(cx, by - 140, 32, 22, 0, Math.PI, 0); g.fill();
      for (let k = 0; k < 6; k++) { g.fillStyle = ['#e74c3c', '#f1c40f', '#ecf0f1', '#e67e22'][k % 4]; g.beginPath(); g.arc(cx + 40 + (k % 3) * 10, by - 34 - Math.floor(k / 3) * 10, 6, 0, Math.PI * 2); g.fill(); }
    } else if (A === 'soie') {
      g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(cx - 60, by - 10); g.bezierCurveTo(cx - 70, by + 40, cx - 40, by + 70, cx - 52, by + 110); g.lineTo(cx - 38, by + 110); g.bezierCurveTo(cx - 26, by + 70, cx - 56, by + 40, cx - 44, by - 10); g.fill();
      g.fillStyle = '#1f1f22'; g.fillRect(cx - 28, by - 160, 56, 10);
    } else if (A === 'ballon') {
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + 56, by - 36, 15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b5fa8'; g.beginPath(); g.arc(cx + 56, by - 36, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c0392b'; g.fillRect(cx - 36, by - 72, 72, 10);
    }
  };

  // 3 étages de 7 fenêtres à balcon
  const cw = 2048 / 7;
  const floorY = [160, 382, 604];
  for (let f = 0; f < 3; f++) {
    for (let c = 0; c < 7; c++) {
      const cx = c * cw + cw / 2, y0 = floorY[f] + 18, ww = 132, wh = 160;
      // encadrement mouluré + clef
      g.fillStyle = '#dccba7'; g.fillRect(cx - ww / 2 - 16, y0 - 16, ww + 32, wh + 22);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(cx - ww / 2 - 16, y0 - 16, 6, wh + 22);
      g.fillStyle = '#cdb98f'; g.beginPath(); g.moveTo(cx - 14, y0 - 16); g.lineTo(cx + 14, y0 - 16); g.lineTo(cx + 9, y0 + 8); g.lineTo(cx - 9, y0 + 8); g.fill();
      // vide de la fenêtre : intérieur sombre + rideau
      const fg = who.get(f + ',' + c);
      const gl = g.createLinearGradient(0, y0, 0, y0 + wh);
      gl.addColorStop(0, fg ? '#5c4632' : '#3d4a56');
      gl.addColorStop(1, fg ? '#2c2219' : '#25303a');
      g.fillStyle = gl; g.fillRect(cx - ww / 2, y0, ww, wh);
      // ébrasement à l'ombre (lumière de gauche)
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(cx + ww / 2 - 12, y0, 12, wh); g.fillRect(cx - ww / 2, y0, ww, 10);
      if (fg) {
        g.fillStyle = '#c9b48a'; g.fillRect(cx - ww / 2, y0, 22, wh - 30); g.fillRect(cx + ww / 2 - 22, y0, 22, wh - 30);
        g.save();
        g.translate(cx, y0 + wh - 20);
        g.scale(0.86, 0.86);
        figure(fg, 0, 0);
        g.restore();
      } else {
        // fenêtre fermée : croisée + reflet de ciel, volets à demi tirés
        g.fillStyle = 'rgba(170,200,220,0.35)'; g.beginPath(); g.moveTo(cx - ww / 2, y0 + wh); g.lineTo(cx - ww / 2 + 50, y0); g.lineTo(cx - ww / 2 + 80, y0); g.lineTo(cx - ww / 2 + 30, y0 + wh); g.fill();
        g.fillStyle = '#e8dcc6'; g.fillRect(cx - 3, y0, 6, wh); g.fillRect(cx - ww / 2, y0 + wh * 0.42, ww, 5);
        const vo = R(0.3, 0.9);
        g.fillStyle = '#5f7f6a';
        g.fillRect(cx - ww / 2 - 4, y0, 34 * vo, wh); g.fillRect(cx + ww / 2 + 4 - 34 * vo, y0, 34 * vo, wh);
        g.fillStyle = 'rgba(0,0,0,0.18)'; for (let ly = y0 + 6; ly < y0 + wh; ly += 9) { g.fillRect(cx - ww / 2 - 4, ly, 34 * vo, 2); g.fillRect(cx + ww / 2 + 4 - 34 * vo, ly, 34 * vo, 2); }
      }
      // balcon en fer forgé
      const by = y0 + wh - 4;
      g.fillStyle = '#c4b08a'; g.fillRect(cx - ww / 2 - 26, by, ww + 52, 12);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(cx - ww / 2 - 26, by + 12, ww + 52, 6);
      g.strokeStyle = '#26272b'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx - ww / 2 - 22, by - 42); g.lineTo(cx + ww / 2 + 22, by - 42); g.stroke();
      g.lineWidth = 2;
      for (let bx = cx - ww / 2 - 18; bx <= cx + ww / 2 + 18; bx += 12) { g.beginPath(); g.moveTo(bx, by - 42); g.lineTo(bx, by); g.stroke(); }
      for (let bx = cx - ww / 2 - 6; bx < cx + ww / 2 + 6; bx += 36) { g.beginPath(); g.arc(bx + 12, by - 22, 9, 0, Math.PI * 2); g.stroke(); }
      // pot de géraniums sur un balcon sur trois
      if (rnd() < 0.35) {
        g.fillStyle = '#b4573a'; g.fillRect(cx - ww / 2 - 20, by - 60, 30, 18);
        for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#3e7d4f' : '#e74c3c'; g.beginPath(); g.arc(cx - ww / 2 - 18 + k * 7, by - 64 - (k % 2) * 6, 6, 0, Math.PI * 2); g.fill(); }
      }
      // nom peint sous le balcon
      if (fg) {
        // cartouche sous le balcon (avant : caché par l'étage suivant)
        g.font = 'bold 19px Georgia, serif';
        g.textAlign = 'center';
        const tw = g.measureText(fg.n).width + 18;
        g.fillStyle = 'rgba(245,236,216,0.9)';
        g.fillRect(cx - tw / 2, by + 18, tw, 22);
        g.fillStyle = '#6b4a32';
        g.fillText(fg.n, cx, by + 35);
      }
    }
    cordon(floorY[f] + 214, 8);
  }

  // rez-de-chaussée : boutiques peintes
  const gy = 830;
  cordon(gy - 4, 14);
  const shops = [
    ['LIBRAIRIE', '#2f5d47'], ['BOUCHON', '#7a2230'], ['SOIERIES', '#3b4f7a'],
    ['CAFÉ DES GONES', '#5a3a22'], ['GUIGNOL', '#a8543c'], ['PÂTISSERIE', '#6a3d5c'], ['QUENELLES', '#2f6e6e'],
  ];
  shops.forEach(([nom, col], c) => {
    const cx = c * cw + cw / 2, x0 = cx - cw / 2 + 18, x1 = cx + cw / 2 - 18;
    g.fillStyle = col; g.fillRect(x0, gy + 14, x1 - x0, 46);
    g.font = 'bold 26px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = '#f2e3bf';
    g.fillText(nom, cx, gy + 47);
    // vitrine + store rayé
    g.fillStyle = '#2a3440'; g.fillRect(x0 + 10, gy + 74, x1 - x0 - 20, 150);
    g.fillStyle = 'rgba(200,220,235,0.25)'; g.fillRect(x0 + 18, gy + 80, 30, 140);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#f2e3bf' : col; g.fillRect(x0 + k * (x1 - x0) / 8, gy + 60, (x1 - x0) / 8, 22); }
    // étalage
    for (let k = 0; k < 6; k++) { g.fillStyle = ['#e0b23a', '#c0392b', '#ecf0f1', '#8e44ad', '#27ae60'][Math.floor(rnd() * 5)]; g.fillRect(x0 + 24 + k * 30, gy + 186 - R(0, 30), 22, 30); }
  });
  // soubassement
  g.fillStyle = '#b8a587'; g.fillRect(0, 1004, 2048, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  return tex;
}

// Colline de Fourvière, recalée à l'ouest : elle n'avale plus le Vieux Lyon
// ni la Saône maintenant qu'on peut la gravir.
export const HILL = { cx: -215, cz: -20, cy: -4, rx: 90, ry: 38.5, rz: 110 };
export function hillHeight(x, z) {
  const u = (x - HILL.cx) / HILL.rx;
  const v = (z - HILL.cz) / HILL.rz;
  const d = 1 - u * u - v * v;
  return d <= 0 ? 0 : HILL.cy + HILL.ry * Math.sqrt(d);
}

// Fourvière complète et JOUABLE, paramétrée par un ellipsoïde `def`
// ({cx, cz, cy, rx, ry, rz}) : colline boisée grimpable (fonction de hauteur
// analytique), basilique et tour métallique solides, esplanade avec point de
// vue, et la ficelle (funiculaire) sur le flanc est. Utilisée par la ville
// procédurale ET par le mode OSM.
export function buildFourviere(ctx, def) {
  const h = (x, z) => {
    const u = (x - def.cx) / def.rx;
    const v = (z - def.cz) / def.rz;
    const d = 1 - u * u - v * v;
    return d <= 0 ? 0 : def.cy + def.ry * Math.sqrt(d);
  };
  const hill = new THREE.Mesh(
    new THREE.SphereGeometry(70, 24, 16),
    new THREE.MeshLambertMaterial({ map: makeForestTexture() })
  );
  hill.scale.set(def.rx / 70, def.ry / 70, def.rz / 70);
  hill.position.set(def.cx, def.cy, def.cz);
  ctx.scene.add(hill);
  ctx.terrainHeight = h;

  // Esplanade : point de vue sur tout Lyon, au sud de la basilique
  const ex = def.cx + 23, ez = def.cz + 9;
  ctx.interactables.push({
    x: ex, z: ez, r: 7,
    label: 'E — Admirer Lyon depuis Fourvière',
    action: () => ctx.notify?.('🌇 Tout Lyon à tes pieds, gone. La plus belle vue du monde, et c’est pas négociable.'),
  });

  // Basilique Notre-Dame de Fourvière — nef allongée EST-OUEST, comme la
  // vraie : depuis la ville on voit son long profil, la rosace et la Vierge
  // dorée qui regardent Lyon.
  const bx = def.cx + 10, bz = def.cz - 5;
  const by = Math.max(0, h(bx, bz)) - 2.2;
  const basGroup = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xe8e2d5 });
  const cream = new THREE.MeshLambertMaterial({ color: 0xc7bba4 });
  // Nef (longue en x)
  const nave = new THREE.Mesh(new THREE.BoxGeometry(30, 11, 15), white);
  nave.position.y = 5.5;
  basGroup.add(nave);
  // Toit en bâtière : boîte pivotée de 45°, moitié basse noyée dans la nef
  const gable = new THREE.Mesh(new THREE.BoxGeometry(27, 10.6, 10.6), cream);
  gable.rotation.x = Math.PI / 4;
  gable.position.y = 11;
  basGroup.add(gable);
  // 4 tours octogonales aux angles + flèches
  for (const [tx, tz] of [[-13, -6.5], [13, -6.5], [-13, 6.5], [13, 6.5]]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 17, 8), white);
    tower.position.set(tx, 8.5, tz);
    basGroup.add(tower);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.8, 4.5, 8), cream);
    top.position.set(tx, 19.2, tz);
    basGroup.add(top);
  }
  // Rosace face à la ville (façade est)
  const rose = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 12),
    new THREE.MeshLambertMaterial({ color: 0x2f4a7a, emissive: 0x14213a })
  );
  rose.position.set(15.05, 7.5, 0);
  rose.rotation.y = Math.PI / 2;
  basGroup.add(rose);
  // Chapelle Saint-Thomas accolée + Vierge dorée qui veille sur Lyon
  const chapel = new THREE.Mesh(new THREE.CylinderGeometry(2, 2.2, 13, 8), white);
  chapel.position.set(16.5, 6.5, -9);
  basGroup.add(chapel);
  const gold = new THREE.MeshPhongMaterial({
    color: 0xd9b44a, emissive: 0x6a5010, specular: 0xffe9a0, shininess: 60,
  });
  const virgin = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 3.2, 6), gold);
  virgin.position.set(16.5, 14.6, -9);
  basGroup.add(virgin);
  const virginHead = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), gold);
  virginHead.position.set(16.5, 16.5, -9);
  basGroup.add(virginHead);
  basGroup.position.set(bx, by, bz);
  ctx.scene.add(basGroup);
  ctx.colliders.push({
    minX: bx - 16, maxX: bx + 18, minY: by - 2, maxY: by + 13,
    minZ: bz - 9, maxZ: bz + 9,
  });

  // Tour métallique de Fourvière, au NORD de la basilique (à droite vue
  // depuis la ville) : vrai treillis — pieds évasés, deux plateformes,
  // fût et antenne, comme la « petite tour Eiffel » lyonnaise.
  const mx = def.cx + 18, mz = def.cz - 48;
  const my = Math.max(0, h(mx, mz)) - 1;
  const metal = new THREE.MeshLambertMaterial({ color: 0x6b5a4a });
  const tower = new THREE.Group();
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 14.5, 0.4), metal);
    leg.position.set(sx * 2.1, 7, sz * 2.1);
    leg.rotation.z = -sx * 0.17;
    leg.rotation.x = sz * 0.17;
    tower.add(leg);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 10.5, 0.3), metal);
    upper.position.set(sx * 0.85, 18.5, sz * 0.85);
    upper.rotation.z = -sx * 0.07;
    upper.rotation.x = sz * 0.07;
    tower.add(upper);
  }
  // Croisillons horizontaux + plateformes
  for (const [py, ps] of [[6.5, 3.4], [13.8, 2.6], [23.5, 1.6]]) {
    const ring = new THREE.Mesh(new THREE.BoxGeometry(ps, 0.35, ps), metal);
    ring.position.y = py;
    tower.add(ring);
  }
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8, 1.1), metal);
  shaft.position.y = 27.5;
  tower.add(shaft);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 7, 5), metal);
  antenna.position.y = 35;
  tower.add(antenna);
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xff4040 })
  );
  beacon.position.y = 38.6;
  tower.add(beacon);
  tower.position.set(mx, my, mz);
  ctx.scene.add(tower);
  ctx.colliders.push({ minX: mx - 2.6, maxX: mx + 2.6, minY: my - 2, maxY: my + 38, minZ: mz - 2.6, maxZ: mz + 2.6 });

  // La ficelle : du pied du flanc est jusqu'à l'esplanade
  const A = new THREE.Vector3(def.cx + def.rx + 3, 0.7, def.cz);
  const bY = Math.max(0, h(def.cx + 19.5, def.cz + 8));
  const B = new THREE.Vector3(def.cx + 19.5, bY + 0.3, def.cz + 8);
  buildFunicular(ctx, A, B);
}

function buildLandmarks(ctx, rand) {
  // Fourvière jouable (colline, basilique, ficelle…)
  buildFourviere(ctx, HILL);

  // Tour Part-Dieu « Le Crayon » : fût cylindrique quadrillé de fenêtres,
  // couronne technique claire et pointe pyramidale — sa vraie silhouette
  const towerTex = makeSkylineTexture();
  towerTex.wrapS = towerTex.wrapT = THREE.RepeatWrapping;
  towerTex.repeat.set(10, 7);
  const crayonBody = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 62, 18),
    new THREE.MeshLambertMaterial({ map: towerTex, color: 0xb05a4a })
  );
  crayonBody.position.set(116, 31, -45);
  ctx.scene.add(crayonBody);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(9.4, 9.4, 2.4, 18),
    new THREE.MeshLambertMaterial({ color: 0xd8cfc2 })
  );
  crown.position.set(116, 62, -45);
  ctx.scene.add(crown);
  const crayonTip = new THREE.Mesh(
    new THREE.ConeGeometry(9, 14, 18),
    new THREE.MeshLambertMaterial({ color: 0x8d4538 })
  );
  crayonTip.position.set(116, 63.2 + 7, -45);
  ctx.scene.add(crayonTip);
  addInvisibleWall(ctx, { x: 116, z: -45, w: 18, h: 62, d: 18 });
  ctx.pois?.push({ id: 'crayon', nom: 'Le Crayon (Part-Dieu)', emoji: '✏️', x: 116, z: -45 });
  void rand;
}

function buildDecor(ctx, rand) {
  // Arbres : alignements réguliers autour de Bellecour (comme les vraies
  // allées de platanes) et le long des quais. Le spawn (x≈0, côté sud)
  // reste dégagé pour laisser voir la place et la statue en arrivant.
  const treeSpots = [];
  for (let x = BELLECOUR.minX + 2; x <= BELLECOUR.maxX - 2; x += 7) {
    treeSpots.push([x, BELLECOUR.minZ - 3]);
    if (Math.abs(x) > 6) treeSpots.push([x, BELLECOUR.maxZ + 3]); // trouée au spawn
  }
  for (let i = 0; i < 13; i++) {
    const z = -120 + i * 18; // ≤ 96 : on s'arrête avant la Confluence
    treeSpots.push([SAONE.maxX + 4, z]);
    treeSpots.push([RHONE.minX - 4, z]);
  }
  // Houppiers partagés et instanciés (voir world/trees.js)
  const spots = [];
  let ti = 0;
  for (const [x, z] of treeSpots) {
    if (Math.abs(z) < 7) continue; // pas sur l'axe des ponts
    ti += 1;
    spots.push([x, z, 0.85 + ((ti * 37) % 10) / 26]); // variation déterministe simple
  }
  plantTrees(ctx, spots, { leaf: 0x4f7d3a, seed: 11 });

  // Lampadaires : Bellecour, quais et grands axes (voir buildLamps)
  const lampSpots = [];
  for (let i = 0; i < 8; i++) {
    const x = BELLECOUR.minX + 6 + i * 8.2;
    lampSpots.push([x, BELLECOUR.minZ + 1.5], [x, BELLECOUR.maxZ - 1.5]);
  }
  for (let i = 0; i < 6; i++) {
    const z = -100 + i * 40;
    if (Math.abs(z) < 7) continue;
    lampSpots.push([SAONE.maxX + 6.5, z], [RHONE.minX - 6.5, z]);
  }
  const inPlaza = (x, z) =>
    x > BELLECOUR.minX - 4 && x < BELLECOUR.maxX + 4 &&
    z > BELLECOUR.minZ - 4 && z < BELLECOUR.maxZ + 4;
  const inRiver = (x) =>
    (x > SAONE.minX - 4 && x < SAONE.maxX + 4) ||
    (x > RHONE.minX - 4 && x < RHONE.maxX + 4);
  // Axes est-ouest (z = ±6.5 de la route centrale), en quinconce
  for (let x = -126; x <= 126; x += 26) {
    if (inRiver(x)) continue;
    lampSpots.push([x, -6.5], [x + 13, 6.5]);
  }
  // Axes nord-sud
  for (const rx of [12, -50, 110, -119]) {
    for (let z = -124; z <= 124; z += 26) {
      if (Math.abs(z) < 10 || inPlaza(rx + 6.5, z) || inPlaza(rx - 6.5, z)) continue;
      lampSpots.push([rx + (((z + 124) / 26) % 2 === 0 ? 6.5 : -6.5), z]);
    }
  }
  buildLamps(ctx, lampSpots);
}

// Lampadaires mutualisés (les deux modes de ville) : mâts et globes en
// InstancedMesh, halos nocturnes en un unique nuage de Points additif
// → 3 draw calls quel que soit le nombre de lampadaires.
export function buildLamps(ctx, spots, { furniture = true } = {}) {
  const n = spots.length;
  if (n === 0) return;
  // CANDÉLABRE DE STYLE (15/12/2026) : fût de fonte tourné (pied mouluré,
  // bague, collerette) et lanterne à quatre pans sous un chapeau — c'était un
  // cylindre noir coiffé d'une boule blanche, allumée même en plein jour.
  // Fonte vert sombre, vitres grises le jour, ambre la nuit (bulbMat).
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x1f2a25 });
  const poles = new THREE.InstancedMesh(lampPoleGeometry(), poleMat, n);
  // au-delà de 120 m, un fût de 15 cm fait un ou deux pixels : le cylindre
  // à 6 pans d'avant suffit (~350 triangles par candélabre sinon)
  const farPoleGeo = new THREE.CylinderGeometry(0.07, 0.15, 4.9, 6);
  farPoleGeo.translate(0, 2.45, 0);
  const polesFar = new THREE.InstancedMesh(farPoleGeo, poleMat, n);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe3a0 });
  const bulbDay = new THREE.Color(0x6a7478), bulbNight = new THREE.Color(0xffe3a0);
  const bulbs = new THREE.InstancedMesh(
    lanternGlassGeometry(), // lanterne à 4 pans, de près seulement
    bulbMat,
    n
  );
  // au-delà de 70 m, un globe de 56 cm fait quelques pixels : 20 triangles
  // suffisent (un millier de globes à portée = 80 k triangles sinon)
  const bulbsFar = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), bulbMat, n);
  const m = new THREE.Matrix4();
  const haloPos = [];
  spots.forEach(([x, z, gy = 0], i) => {
    // gy = altitude du sol (lampadaires posés sur les collines)
    m.makeTranslation(x, gy, z);
    poles.setMatrixAt(i, m);
    polesFar.setMatrixAt(i, m);
    m.makeTranslation(x, gy + 4.5, z);
    bulbs.setMatrixAt(i, m);
    bulbsFar.setMatrixAt(i, m);
    haloPos.push(x, gy + 4.4, z);
  });
  poles.instanceMatrix.needsUpdate = true;
  polesFar.instanceMatrix.needsUpdate = true;
  bulbs.instanceMatrix.needsUpdate = true;
  bulbsFar.instanceMatrix.needsUpdate = true;
  ctx.scene.add(poles, polesFar, bulbs, bulbsFar);
  // mâts : invisibles au loin ; globes : la nuit, les halos (Points) prennent
  // le relais au-delà
  lodInstances(poles, { maxD: 120 });
  lodInstances(polesFar, { minD: 120, maxD: 500 });
  lodInstances(bulbs, { maxD: 70 });
  lodInstances(bulbsFar, { minD: 70, maxD: 700 });

  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  const haloMat = new THREE.PointsMaterial({
    map: makeLampHaloTexture(), size: 7, sizeAttenuation: true,
    transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.userData.noShadow = true;
  ctx.scene.add(halos);

  // Flaques de lumière AU SOL sous chaque lampadaire : la nuit cesse d'être
  // un aplat noir entre les halos. Même texture radiale chaude, plan posé à
  // ras du sol, additif — zéro vraie lumière (règle perf).
  // (décalage de profondeur plus fort que celui de la chaussée et des
  // trottoirs — polygonOffset -2 — sinon les flaques passaient DESSOUS et ne
  // se voyaient que sur les places)
  const poolMat = new THREE.MeshBasicMaterial({
    map: makeLampHaloTexture(), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
  });
  const pools = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), poolMat, n
  );
  // CHAUSSÉE MOUILLÉE (10/12/2026) : sous la pluie, la flaque de lumière
  // s'étire en traînée vers l'œil, comme le reflet d'un lampadaire sur un sol
  // trempé (allongée ×3,2, amincie, avancée vers la caméra) — même maillage,
  // calcul dans le vertex shader, aucune passe en plus
  const poolWet = { value: 0 };
  poolMat.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = poolWet;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWet;')
      .replace('#include <project_vertex>', `
        vec4 pwW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        vec3 pcW = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec2 pRel = pwW.xz - pcW.xz;
        vec2 pV = cameraPosition.xz - pcW.xz;
        pV = length(pV) > 0.01 ? normalize(pV) : vec2(0.0, 1.0);
        float pA = dot(pRel, pV);
        vec2 pPerp = pRel - pA * pV;
        pRel = pV * (pA * (1.0 + 2.2 * uWet) + 3.5 * uWet) + pPerp * (1.0 - 0.5 * uWet);
        pwW.xz = pcW.xz + pRel;
        vec4 mvPosition = viewMatrix * pwW;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  poolMat.customProgramCacheKey = () => 'flaques-lampadaires-mouillees';
  // posées DANS la pente (normale du terrain) : sur les collines, une
  // flaque horizontale se coupait dans le sol ou flottait
  const H = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const nrm = new THREE.Vector3(), qq = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  const pv = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  spots.forEach(([x, z, gy = 0], i) => {
    nrm.set(H(x - 2, z) - H(x + 2, z), 4, H(x, z - 2) - H(x, z + 2)).normalize();
    qq.setFromUnitVectors(UPV, nrm);
    m.compose(pv.set(x, gy + 0.12, z), qq, ONE);
    pools.setMatrixAt(i, m);
  });
  pools.instanceMatrix.needsUpdate = true;
  pools.userData.noShadow = true;
  pools.renderOrder = 2; // après les sols
  ctx.scene.add(pools);

  ctx.updatables.push(() => {
    bulbMat.color.lerpColors(bulbDay, bulbNight, Math.min(1, Math.max(0, (ctx.env?.night ?? 0) * 1.6 - 0.3)));
    haloMat.opacity = Math.max(0, (ctx.env?.night ?? 0) * 1.2 - 0.2) * 0.6;
    halos.visible = haloMat.opacity > 0.01;
    poolWet.value = roadWetness();
    poolMat.opacity = haloMat.opacity * (1.1 + 0.5 * poolWet.value); // flaques franches : on voit où on marche
    pools.visible = halos.visible;
  });

  if (furniture) buildLampFurniture(ctx, spots); // ville OSM : world/mobilier.js
}

// Fût du candélabre, pied au sol (y = 0) → chapeau de la lanterne (~4,9 m)
function lampPoleGeometry() {
  const prof = [
    [0.0, 0], [0.21, 0], [0.21, 0.1], [0.17, 0.16], [0.15, 0.3], [0.13, 0.5], [0.165, 0.56],
    [0.165, 0.62], [0.1, 0.7], [0.085, 0.78], [0.075, 2.4], [0.065, 3.7], [0.095, 3.76], [0.095, 3.86],
    [0.055, 3.92], [0.05, 4.0], [0.13, 4.06], [0.13, 4.1], [0.0, 4.1],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const parts = [new THREE.LatheGeometry(prof, 8)];
  // chapeau de la lanterne (pyramide à 4 pans) et pointe
  const cap = new THREE.CylinderGeometry(0.03, 0.27, 0.2, 4, 1);
  cap.rotateY(Math.PI / 4);
  cap.translate(0, 4.88, 0);
  const tip = new THREE.CylinderGeometry(0.0, 0.035, 0.16, 4);
  tip.translate(0, 5.06, 0);
  // montants de la lanterne aux quatre coins
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const post = new THREE.BoxGeometry(0.025, 0.62, 0.025);
    post.rotateZ(0.13);
    post.rotateY(-a);
    post.translate(Math.cos(a) * 0.17, 4.47, Math.sin(a) * 0.17);
    parts.push(post);
  }
  parts.push(cap, tip);
  return mergeGeometries(parts.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
    return ng;
  }));
}

// Vitres de la lanterne : tronc de pyramide à 4 pans + fond (centrée sur
// y = 0 → posée à 4,5 m, entre la collerette et le chapeau)
function lanternGlassGeometry() {
  const g = new THREE.CylinderGeometry(0.235, 0.13, 0.62, 4, 1);
  g.rotateY(Math.PI / 4);
  g.translate(0, -0.03, 0);
  return g;
}

// Mobilier urbain le long des axes éclairés : une poubelle près d'un
// lampadaire sur trois, un banc sur cinq — purement décoratif (pas de
// collision), instancié, placement dérivé de l'INDEX (déterministe).
function buildLampFurniture(ctx, spots) {
  const bins = [], benches = [];
  spots.forEach(([x, z, gy = 0], i) => {
    const h = (i * 2654435761) >>> 0;
    if (i % 3 === 0) bins.push([x + 1.1 + (h % 5) * 0.1, gy, z + 0.9, (h % 63) / 10]);
    if (i % 5 === 2) benches.push([x - 1.3, gy, z + 1.1, ((h >> 3) % 63) / 10]);
  });
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
  const ONE = new THREE.Vector3(1, 1, 1);
  if (bins.length) {
    const mesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.32, 0.28, 0.9, 7),
      new THREE.MeshLambertMaterial({ color: 0x3d5240 }), bins.length
    );
    bins.forEach(([x, gy, z, ry], i) => {
      q.setFromEuler(e.set(0, ry, 0));
      m.compose(new THREE.Vector3(x, gy + 0.45, z), q, ONE);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    ctx.scene.add(mesh);
  }
  if (benches.length) {
    const wood = new THREE.MeshLambertMaterial({ color: 0x7a5a38 });
    const seat = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.09, 0.55), wood, benches.length);
    const back = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.5, 0.08), wood, benches.length);
    benches.forEach(([x, gy, z, ry], i) => {
      q.setFromEuler(e.set(0, ry, 0));
      m.compose(new THREE.Vector3(x, gy + 0.48, z), q, ONE);
      seat.setMatrixAt(i, m);
      // dossier : décalé vers l'arrière DANS le repère du banc (via ry)
      const bx = x - Math.sin(ry) * 0.26, bz = z - Math.cos(ry) * 0.26;
      m.compose(new THREE.Vector3(bx, gy + 0.78, bz), q, ONE);
      back.setMatrixAt(i, m);
    });
    seat.instanceMatrix.needsUpdate = true;
    back.instanceMatrix.needsUpdate = true;
    ctx.scene.add(seat, back);
  }
}

// Halo doux de réverbère (dégradé radial chaud)
function makeLampHaloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // ambre chaud (sodium/LED lyonnaise), cœur moins brûlé, chute douce
  grad.addColorStop(0, 'rgba(255, 196, 120, 0.75)');
  grad.addColorStop(0.22, 'rgba(255, 176, 96, 0.42)');
  grad.addColorStop(0.55, 'rgba(255, 160, 80, 0.12)');
  grad.addColorStop(1, 'rgba(255, 150, 70, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
