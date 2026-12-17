import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flattenColored, makeGlowSprite } from './utils.js';
import { treeCrownGeometry, treeFoliageMaterial } from './trees.js';
import { makeRand } from './layout.js';
import { makeFacadeTexture, makeFacadeEmissive } from './cityReal.js';
import { buildRoyalStatue } from './statue.js';
import { facadeShaderPatch } from '../render/facade.js';
import { craterPatch, cutPatch } from './facadeDegats.js';
import { roadShaderPatch } from '../render/road.js';
import { createFloorMirror } from '../render/mirror.js';
import { enhanceScene } from '../render/enhance.js';
import { detail } from '../render/detail.js';
import { dressArenaNeon } from './arenaNeon.js';
import { buildFobs } from './arenaFob.js';
import {
  ARENA, CANS, CRATES, WALKS, STAIRS, WALK_W, WALK_T, STEP_D, STEP_H, STEP_W, JERSEYS, HAZARDS, BARRELS, PALLETS, CONES, FORKLIFTS, MASTS, TREES,
  CONSOLE, FUTS, FUT, arenaBoxes,
} from '../../../shared/arena-layout.js';

// L'ARÈNE DE BELLECOUR ⛈️ (carte haute fidélité de world/hifi.js)
//
// La place fermée devient une arène de tir sous l'orage : un dépôt de
// conteneurs débarqué du port Édouard-Herriot s'est installé autour de
// Louis XIV. Couverts à toutes les hauteurs (conteneurs empilés où l'on
// grimpe, glissières béton, chariot élévateur), dalle d'enrobé détrempée
// qui renvoie le ciel, mâts d'éclairage allumés sous la pluie.
//
// Autour, les immeubles de la place : les MÊMES façades vivantes que la
// ville (render/facade.js : vitres en retrait, persiennes, balcons filants,
// rez-de-chaussée à bossages), découpées immeuble par immeuble avec leurs
// corniches, toits à la Mansart, lucarnes et souches de cheminée.
//
// Budget : ~12 draw calls pour tout le lieu. Le décor fixe est cuit en
// couleurs de sommets, les conteneurs sont UN InstancedMesh, les murs UN
// maillage. Placement 100 % déterministe (makeRand) : mêmes couverts chez
// tous les joueurs.

const FLOOR_M = 3;      // hauteur d'étage (même calage que la ville)
const { W, D, CL, CH, CW } = ARENA; // (plan partagé avec le serveur : shared/arena-layout.js)
const FACADE_GAP = 5;   // trottoir entre la bordure de la place et les façades
const ROOF_RUN = 2.4, ROOF_RISE = 3.4, BLOCK_DEPTH = 13;

export function buildBellecourArena(ctx, group, OFFSET) {
  const halfW = W / 2, halfD = D / 2;
  const rand = makeRand(6902); // 69002 : le 2e arrondissement, à un zéro près
  const statics = new THREE.Group(); // tout le décor fixe, cuit à la fin
  const mats = new Map();
  const lam = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color }));
    return mats.get(color);
  };
  const put = (mesh, x, y, z, ry = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    statics.add(mesh);
    return mesh;
  };
  const box = (w, h, d, color) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color));
  const cyl = (rt, rb, h, seg, color) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), lam(color));
  const collide = (x0, x1, z0, z1, y0, y1, metal = false, fut = undefined) => {
    const b = {
      minX: OFFSET + Math.min(x0, x1), maxX: OFFSET + Math.max(x0, x1),
      minY: y0, maxY: y1,
      minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1),
      metal, // tôle : étincelles sous les balles (render/impacts.js)
      fut,   // numéro du fût explosif (une balle dessus → message `fut`, main.js)
    };
    ctx.colliders.push(b);
    return b;
  };
  const shadow = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };

  // --- Sols ---------------------------------------------------------------
  // Trottoir de pierre sous toute l'emprise, gravier rouge de Bellecour,
  // puis la dalle d'enrobé du dépôt. Gravier et enrobé se mouillent
  // (render/road.js) : flaques-miroirs au palier Élevé.
  // FLAQUES-MIROIRS (render/mirror.js) : le sol reflète vraiment l'arène
  // (conteneurs, néons, façades) — paliers Moyen et Élevé
  const mirror = detail.level !== 'bas' && ctx.renderer && ctx.camera
    ? (ctx.floorMirror ??= createFloorMirror(ctx, { y: 0.045, scale: detail.high ? 0.5 : 0.33, every: detail.high ? 1 : 3 }))
    : null;
  const groundPlane = (w, d, tex, tile, y, key) => {
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (d / tile));
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    const road = roadShaderPatch(false, key === 'arenaPad' ? 0.24 : 0.1);
    const patch = mirror ? (sh) => { road(sh); mirror.patch(sh); } : road;
    if (mirror) key += '|miroir';
    mat.userData.shaderPatch = patch;
    mat.userData.shaderPatchKey = key;
    mat.onBeforeCompile = patch;
    mat.customProgramCacheKey = () => key;
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.receiveShadow = true;
    group.add(m);
    mirror?.sols.push(m); // masqué pendant la prise du reflet (il lit sa cible)
    return m;
  };
  {
    // dalle SANS face du dessous : vue d'en bas par la caméra des
    // flaques-miroirs (render/mirror.js), elle masquait tout le reflet
    const slab = box(W + FACADE_GAP * 2 + 2, 0.3, D + FACADE_GAP * 2 + 2, 0xb9b3a6);
    const gs = slab.geometry, bottom = gs.groups[3]; // faces : +x −x +y −y +z −z
    const idx = [...gs.index.array].filter((_, i) => i < bottom.start || i >= bottom.start + bottom.count);
    gs.setIndex(idx); gs.clearGroups();
    put(slab, 0, -0.14, 0);
  }
  groundPlane(W, D, makeGravelTexture(rand), 6, 0.02, 'arenaGravel');
  const PAD_W = 138, PAD_D = 62;
  groundPlane(PAD_W, PAD_D, makeAsphaltTexture(rand), 5, 0.045, 'arenaPad');
  // Marquage au sol jaune du dépôt (liseré + travées)
  const paint = 0xd9a81e;
  for (const sz of [-PAD_D / 2 + 0.6, PAD_D / 2 - 0.6]) put(box(PAD_W - 1.2, 0.02, 0.22, paint), 0, 0.062, sz);
  for (const sx of [-PAD_W / 2 + 0.6, PAD_W / 2 - 0.6]) put(box(0.22, 0.02, PAD_D - 1.2, paint), sx, 0.062, 0);
  for (let x = -60; x <= 60; x += 20) {
    if (Math.abs(x) < 8) continue;
    for (const sz of [-1, 1]) put(box(0.16, 0.02, 9, 0xd8d6cf), x, 0.062, sz * (PAD_D / 2 - 6));
  }

  // MARQUAGES PEINTS du dépôt : UNE texture transparente sur toute la dalle
  // (lettres de zone, flèches de circulation, passages zébrés, cercles de
  // danger autour des fûts explosifs, raison sociale) — peinture usée,
  // éclairée comme le sol. 1 draw call.
  {
    const PX = 14; // pixels par mètre
    const c = document.createElement('canvas');
    c.width = PAD_W * PX; c.height = PAD_D * PX;
    const g = c.getContext('2d');
    // repère de la dalle : (x, z) en mètres, origine au centre
    g.translate(c.width / 2, c.height / 2);
    g.scale(PX, PX);
    g.lineCap = 'butt';
    const WHITE = 'rgba(228, 226, 216, 0.82)', YELLOW = 'rgba(226, 176, 40, 0.88)';
    // voies de circulation : pointillés le long des deux grandes allées
    g.strokeStyle = WHITE; g.lineWidth = 0.16; g.setLineDash([2.2, 2.2]);
    for (const z of [-22.6, 22.6]) { g.beginPath(); g.moveTo(-64, z); g.lineTo(64, z); g.stroke(); }
    g.setLineDash([]);
    // flèches de sens (ouest → est au nord, est → ouest au sud)
    const arrow = (x, z, dir) => {
      g.save(); g.translate(x, z); g.scale(dir, 1); g.fillStyle = WHITE;
      g.beginPath();
      g.moveTo(-2.2, -0.3); g.lineTo(0.6, -0.3); g.lineTo(0.6, -0.95); g.lineTo(2.4, 0); g.lineTo(0.6, 0.95); g.lineTo(0.6, 0.3); g.lineTo(-2.2, 0.3);
      g.closePath(); g.fill(); g.restore();
    };
    for (const x of [-48, -16, 16, 48]) { arrow(x, -26.6, 1); arrow(x, 26.6, -1); }
    // lettres de zone, lisibles depuis le portail (sud)
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const letter = (txt, x, z, h, color = WHITE) => {
      g.font = `900 ${h}px "Arial Narrow", Arial, sans-serif`;
      g.fillStyle = color; g.fillText(txt, x, z);
    };
    letter('A', -52, -1, 9); letter('B', 52, 1, 9); letter('C', -22, 27.2, 4.2); letter('D', 22, -27.2, 4.2);
    letter('DÉPÔT QUENELLE LINE · PORT ÉDOUARD-HERRIOT', 0, 29.6, 1.25, YELLOW);
    letter('ROULEZ AU PAS · GONES EN LIBERTÉ', 0, -29.6, 1.25, YELLOW);
    // passages zébrés aux deux bouts de l'allée du portail et devant les bases
    const zebra = (x, z, w, d, alongX) => {
      g.fillStyle = WHITE;
      const n = Math.floor((alongX ? w : d) / 1);
      for (let i = 0; i < n; i += 2) {
        if (alongX) g.fillRect(x - w / 2 + i, z - d / 2, 0.55, d); else g.fillRect(x - w / 2, z - d / 2 + i, w, 0.55);
      }
    };
    zebra(0, 25.2, 9, 3, true); zebra(0, -25.2, 9, 3, true);
    zebra(-64.5, 0, 3, 11, false); zebra(64.5, 0, 3, 11, false);
    // cercles de danger autour des fûts explosifs (rayon de l'explosion… en plus petit)
    for (const [x, z] of FUTS) {
      g.strokeStyle = YELLOW; g.lineWidth = 0.28; g.setLineDash([0.9, 0.6]);
      g.beginPath(); g.arc(x, z, 1.5, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
    // cases hachurées « stationnement interdit » au pied de la statue
    g.strokeStyle = YELLOW; g.lineWidth = 0.2;
    for (const sx of [-1, 1]) {
      g.save(); g.beginPath(); g.rect(sx * 9.5 - 3, -4, 6, 8); g.clip();
      for (let k = -14; k < 14; k += 1.4) { g.beginPath(); g.moveTo(sx * 9.5 - 3 + k, -4); g.lineTo(sx * 9.5 - 3 + k + 8, 4); g.stroke(); }
      g.restore();
      g.strokeRect(sx * 9.5 - 3, -4, 6, 8);
    }
    // usure : la peinture s'écaille par plaques (gomme)
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(0,0,0,${0.25 + rand() * 0.5})`;
      const w = 0.2 + rand() * 1.6;
      g.fillRect((rand() - 0.5) * PAD_W, (rand() - 0.5) * PAD_D, w, 0.1 + rand() * 0.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PAD_W, PAD_D), new THREE.MeshLambertMaterial({
      map: tex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    m.rotation.x = -Math.PI / 2; // (le haut du canvas = le nord, z négatif)
    m.position.y = 0.058;
    m.receiveShadow = true;
    m.userData.noShadow = true;
    m.name = 'marquages';
    group.add(m);
  }

  // Bordure de pierre de la place
  for (const [sx, sz, bw, bd] of [
    [0, -halfD, W, 1.6], [0, halfD, W, 1.6],
    [-halfW, 0, 1.6, D], [halfW, 0, 1.6, D],
  ]) {
    put(box(bw, 0.24, bd, 0xd8d2c2), sx, 0.12, sz);
  }

  // --- Les immeubles de la place -------------------------------------------
  const wall = { p: [], uv: [], c: [] };
  const wallColor = new THREE.Color();
  // Quad de mur orienté vers (nx, nz) ; u0 < 0 = mur aveugle pour le shader
  const wallQuad = (ax, az, bx, bz, y0, y1, nx, nz, u0, u1, v0, v1) => {
    if (-(bz - az) * nx + (bx - ax) * nz < 0) { [ax, bx] = [bx, ax]; [az, bz] = [bz, az]; }
    wall.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az);
    wall.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    for (let k = 0; k < 6; k++) wall.c.push(wallColor.r, wallColor.g, wallColor.b);
  };
  const wallTri = (a, b, c2) => {
    wall.p.push(...a, ...b, ...c2);
    wall.uv.push(-0.9, a[1] / FLOOR_M, -0.6, b[1] / FLOOR_M, -0.6, c2[1] / FLOOR_M);
    for (let k = 0; k < 3; k++) wall.c.push(wallColor.r, wallColor.g, wallColor.b);
  };
  const TINTS = [0xefe4cf, 0xe6d6ba, 0xdccbb0, 0xeddccb, 0xd8c6a6, 0xe9d7c1, 0xe2cfb6];
  const ZINC = [0x5d6875, 0x66717d, 0x56616e];
  const roofQuads = []; // pans de zinc : [a, b, c, d, couleur]
  const runs = [];      // façades (bandeaux néon : arenaNeon.js)

  // Une rangée d'immeubles le long d'un côté. (ox, oz) = départ de la ligne
  // de façade, (dx, dz) = sens de marche, (nx, nz) = normale vers la place.
  const row = (ox, oz, dx, dz, nx, nz, length) => {
    let t = 0, prevH = 0;
    while (t < length - 0.01) {
      let w = 13 + Math.floor(rand() * 4) * 3; // 13 à 22 m : travées entières
      if (length - t - w < 11) w = length - t;
      const floors = 6 + Math.floor(rand() * 3);
      const h = floors * FLOOR_M;
      wallColor.set(TINTS[Math.floor(rand() * TINTS.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.04);
      const zinc = ZINC[Math.floor(rand() * ZINC.length)];
      const ax = ox + dx * t, az = oz + dz * t;
      const bx = ox + dx * (t + w), bz = oz + dz * (t + w);
      const cols = Math.max(1, Math.round(w / FLOOR_M));
      wallQuad(ax, az, bx, bz, 0, h, nx, nz, 0, cols, 0, floors);
      runs.push({ ax, az, bx, bz, h, nx, nz, stone: wallColor.clone().multiplyScalar(0.96).getHex() });
      // Pignons (murs mitoyens aveugles) : visibles au-dessus du voisin
      const yTop = h + ROOF_RISE;
      for (const [px, pz, sgn] of [[ax, az, -1], [bx, bz, 1]]) {
        const qx = px - nx * BLOCK_DEPTH, qz = pz - nz * BLOCK_DEPTH;
        const rx = px - nx * ROOF_RUN, rz = pz - nz * ROOF_RUN;
        wallQuad(px, pz, qx, qz, 0, h, dx * sgn, dz * sgn, -0.9, -0.6, 0, floors);
        wallQuad(rx, rz, qx, qz, h, yTop, dx * sgn, dz * sgn, -0.9, -0.6, floors, floors + 1);
        const tri = [[px, h, pz], [rx, h, rz], [rx, yTop, rz]];
        // sens du triangle : même orientation que la normale voulue
        const e1x = tri[1][0] - tri[0][0], e1z = tri[1][2] - tri[0][2];
        const facing = (0 * 0 - e1z * (yTop - h)) * dx * sgn + (e1x * (yTop - h)) * dz * sgn;
        if (facing < 0) wallTri(tri[0], tri[2], tri[1]); else wallTri(tri[0], tri[1], tri[2]);
      }
      // Corniche, bandeau du rez-de-chaussée, bandeau d'attique
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const along = Math.abs(dx) > 0.5;
      const band = (y, hh, out, color) => put(
        box(along ? w : out, hh, along ? out : w, color),
        mx + nx * out / 2, y, mz + nz * out / 2
      );
      const stone = wallColor.clone().multiplyScalar(0.96).getHex();
      band(h + 0.05, 0.42, 0.75, stone);
      band(h - 0.3, 0.2, 0.4, stone);
      band(FLOOR_M + 0.02, 0.2, 0.3, stone);
      band(h - FLOOR_M, 0.16, 0.28, stone);
      // Toit à la Mansart : brisis de zinc + terrasson
      const s0 = [ax, h + 0.2, az], s1 = [bx, h + 0.2, bz];
      const s2 = [bx - nx * ROOF_RUN, yTop, bz - nz * ROOF_RUN], s3 = [ax - nx * ROOF_RUN, yTop, az - nz * ROOF_RUN];
      roofQuads.push([s0, s1, s2, s3, zinc]);
      roofQuads.push([s3, s2,
        [bx - nx * BLOCK_DEPTH, yTop, bz - nz * BLOCK_DEPTH],
        [ax - nx * BLOCK_DEPTH, yTop, az - nz * BLOCK_DEPTH], 0x4d5661]);
      // Lucarnes à l'aplomb des travées (une sur deux pour les plus larges)
      const ry = along ? 0 : Math.PI / 2;
      for (let c2 = 0; c2 < cols; c2++) {
        const u = (c2 + 0.5) / cols;
        const lx = ax + (bx - ax) * u - nx * 0.75, lz = az + (bz - az) * u - nz * 0.75;
        put(box(1.25, 1.7, 1.5, stone), lx, h + 1.15, lz, ry);
        put(box(0.8, 1.05, 0.08, 0x2c333d), lx + nx * 0.76, h + 1.2, lz + nz * 0.76, ry);
        put(box(1.45, 0.14, 1.7, zinc), lx, h + 2.06, lz, ry);
      }
      // Souches de cheminée sur les mitoyens
      const chim = (px, pz) => {
        const cx = px - nx * (ROOF_RUN + 1.6), cz = pz - nz * (ROOF_RUN + 1.6);
        put(box(along ? 0.9 : 2.6, 2.3, along ? 2.6 : 0.9, 0xa5654a), cx, yTop + 1.15, cz);
        for (const o of [-0.8, 0, 0.8]) {
          put(cyl(0.14, 0.17, 0.5, 6, 0xb97a5b), cx + (along ? 0 : o), yTop + 2.5, cz + (along ? o : 0));
        }
      };
      if (t > 0 || prevH === 0) chim(ax + dx * 0.5, az + dz * 0.5);
      prevH = h;
      t += w;
    }
  };
  const fz = halfD + FACADE_GAP, fx = halfW + FACADE_GAP;
  const ext = fx + BLOCK_DEPTH;
  row(-ext, -fz, 1, 0, 0, 1, ext * 2);   // nord
  row(ext, fz, -1, 0, 0, -1, ext * 2);   // sud
  row(-fx, fz, 0, -1, 1, 0, fz * 2);     // ouest
  row(fx, -fz, 0, 1, -1, 0, fz * 2);     // est
  // (îlots : remplacés par des boîtes découpées quand une brèche ouvre une
  // pièce — facadeDegats.js, shared/arena-breche.js `facadeBoites`)
  ctx.arenaFacadeCols = [
    collide(-ext, ext, -fz - BLOCK_DEPTH, -fz, 0, 40),
    collide(-ext, ext, fz, fz + BLOCK_DEPTH, 0, 40),
    collide(-fx - BLOCK_DEPTH, -fx, -fz, fz, 0, 40),
    collide(fx, fx + BLOCK_DEPTH, -fz, fz, 0, 40),
  ];

  {
    const facadeTex = makeFacadeTexture();
    facadeTex.wrapS = facadeTex.wrapT = THREE.RepeatWrapping;
    const emiTex = makeFacadeEmissive();
    const wallMat = new THREE.MeshLambertMaterial({
      map: facadeTex, vertexColors: true,
      emissive: 0xffffff, emissiveMap: emiTex, emissiveIntensity: 0,
    });
    // façades + cratères des explosions (facadeDegats.js)
    const patch = (sh) => { facadeShaderPatch(sh); craterPatch(sh); };
    wallMat.userData.shaderPatch = patch;
    wallMat.userData.shaderPatchKey = 'facade|crat';
    wallMat.onBeforeCompile = patch;
    wallMat.customProgramCacheKey = () => 'facade|crat';
    // Nuit néon (arenaNeon.js) : les fenêtres sont allumées en permanence
    ctx.updatables.push(() => {
      if (!ctx.inHiFi) return;
      wallMat.emissiveIntensity = 0.85;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(wall.p, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(wall.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(wall.c, 3));
    geo.computeVertexNormals();
    const walls = shadow(new THREE.Mesh(geo, wallMat));
    walls.userData.taggable = true;
    ctx.taggables?.push(walls);
    group.add(walls);
  }
  for (const [a, b, c2, d, color] of roofQuads) {
    // sens des triangles : la normale d'un pan de toit regarde vers le haut
    const ny = (b[2] - a[2]) * (c2[0] - a[0]) - (b[0] - a[0]) * (c2[2] - a[2]);
    const v = ny >= 0 ? [...a, ...b, ...c2, ...a, ...c2, ...d] : [...a, ...c2, ...b, ...a, ...d, ...c2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    statics.add(new THREE.Mesh(g, lam(color)));
  }

  // --- Arbres et lampadaires de la place -----------------------------------
  // (houppiers texturés : hors cuisson, UN InstancedMesh)
  const crownMat = treeFoliageMaterial(0x4a7a3c);
  const crowns = [];
  for (const [tx, sz, jitter] of TREES) {
    put(cyl(0.26, 0.36, 3.2, 8, 0x4f3c2c), tx, 1.6, sz);
    crowns.push([tx, sz, jitter * 6, 1.4 + rand() * 0.35]);
  }
  {
    const im = new THREE.InstancedMesh(treeCrownGeometry(), crownMat, crowns.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    crowns.forEach(([x, z, ry, k], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      im.setMatrixAt(i, m.compose(p.set(x, 5.2, z), q, sc.setScalar(k)));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(shadow(im));
  }
  const glows = [];
  const globes = [];
  for (const sz of [-halfD + 9.5, halfD - 9.5]) {
    for (let x = -halfW + 14; x <= halfW - 14; x += 22) {
      put(cyl(0.5, 0.62, 0.5, 8, 0x30353c), x, 0.25, sz);
      put(cyl(0.11, 0.18, 5.2, 8, 0x262b31), x, 2.85, sz);
      put(cyl(0.34, 0.2, 0.4, 8, 0x262b31), x, 5.6, sz);
      globes.push(new THREE.SphereGeometry(0.36, 12, 10).translate(x, 6.05, sz));
    }
  }

  // --- Louis XIV, sculpté (world/statue.js), sur son socle -----------------
  put(box(9.4, 0.5, 7.4, 0xc9c1ae), 0, 0.25, 0);
  put(box(8.6, 0.5, 6.6, 0xd3ccb9), 0, 0.75, 0);
  put(box(7.2, 2.9, 5.2, 0xbdb49e), 0, 2.45, 0);
  put(box(6.6, 0.12, 4.6, 0xa9a08b), 0, 2.45, 0.34);
  put(box(7.9, 0.4, 5.9, 0xd3ccb9), 0, 4.1, 0);
  const king = buildRoyalStatue();
  king.position.set(0, 4.3, 0);
  king.scale.setScalar(1.3);
  king.traverse((o) => { if (o.isMesh) shadow(o); });
  group.add(king);

  // --- Le dépôt de conteneurs ----------------------------------------------
  // (disposition : shared/arena-layout.js)
  const cans = CANS;
  const CAN_TINTS = [0xc2523f, 0x4a86b8, 0x5a9a78, 0xd9803c, 0xb4bac0, 0x3f74a8, 0xa8483e, 0xdcb445, 0x6f9aa0];
  const canGeo = containerGeometry();
  const canMat = new THREE.MeshLambertMaterial({ map: makeContainerTexture(rand) });
  const canMesh = shadow(new THREE.InstancedMesh(canGeo, canMat, cans.length));

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const tint = new THREE.Color();
  const UP = new THREE.Vector3(0, 1, 0);
  cans.forEach(([x, z, q, lv], i) => {
    // les étages ne sont pas tout à fait d'aplomb : empilés par un grutier pressé
    const skew = lv ? (rand() - 0.5) * 0.06 : 0;
    q4.setFromAxisAngle(UP, q * Math.PI / 2 + skew + (i % 2 ? Math.PI : 0));
    m4.compose(v3.set(x, 0.05 + lv * CH + CH / 2, z), q4, one);
    canMesh.setMatrixAt(i, m4);
    // (×1,4 : l'atlas est assombri pour que le marquage blanc ressorte sur la couleur)
    tint.set(CAN_TINTS[Math.floor(rand() * CAN_TINTS.length)]).offsetHSL(0, 0, (rand() - 0.5) * 0.06).multiplyScalar(1.4);
    canMesh.setColorAt(i, tint);
  });
  canMesh.instanceMatrix.needsUpdate = true;
  canMesh.instanceColor.needsUpdate = true;
  canMesh.computeBoundingSphere();
  canMesh.userData.taggable = true;
  ctx.taggables?.push(canMesh);
  group.add(canMesh);
  // MODE DÉMOLITION (world/demolition.js) : un conteneur cabossé est
  // remplacé par sa version en tôle déformable — l'instance est rangée
  // sous le sol le temps de la manche, puis remise
  ctx.arenaGroup = group;
  {
    const orig = new Map(), _m = new THREE.Matrix4(), _c = new THREE.Color();
    ctx.arenaCans = {
      map: canMat.map,
      couleur: (i) => { canMesh.getColorAt(i, _c); return _c.clone(); },
      // pose d'origine (les étages sont un peu de biais)
      matrice: (i) => { if (orig.has(i)) return orig.get(i).clone(); canMesh.getMatrixAt(i, _m); return _m.clone(); },
      cacher(i) {
        if (orig.has(i)) return;
        canMesh.getMatrixAt(i, _m);
        orig.set(i, _m.clone());
        canMesh.setMatrixAt(i, _m.clone().setPosition(CANS[i][0], -60, CANS[i][1]));
        canMesh.instanceMatrix.needsUpdate = true;
      },
      remettre() {
        for (const [i, m] of orig) canMesh.setMatrixAt(i, m);
        orig.clear();
        canMesh.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // Ombres de contact : une tache sombre aux bords fondus sous chaque
  // conteneur posé au sol (1 draw call, tous paliers) — ils ne flottent plus
  {
    const sc = document.createElement('canvas');
    sc.width = 128; sc.height = 64;
    const sg = sc.getContext('2d');
    // (flou par ombre portée du canvas : marche partout, Safari compris)
    sg.shadowColor = 'rgba(0,0,0,0.62)';
    sg.shadowBlur = 12;
    sg.shadowOffsetX = 200;
    sg.fillStyle = '#000';
    sg.fillRect(16 - 200, 14, 96, 36);
    const grounded = cans.filter((c) => c[3] === 0);
    const geo = new THREE.PlaneGeometry(CL + 2.0, CW + 1.9);
    geo.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }), grounded.length);
    grounded.forEach(([x, z, q], i) => {
      q4.setFromAxisAngle(UP, q * Math.PI / 2);
      im.setMatrixAt(i, m4.compose(v3.set(x, 0.064, z), q4, one));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.userData.noShadow = true;
    group.add(im);
  }

  // Marchepieds : une caisse et un fût au pied de quelques piles → on monte
  const crate = (x, z, s = 1.1, color = 0x8a6a42) => {
    put(box(s, s, s, color), x, 0.05 + s / 2, z, (rand() - 0.5) * 0.3);
    for (const dy of [0.12, s - 0.12]) put(box(s + 0.06, 0.08, s + 0.06, 0x6f5433), x, 0.05 + dy, z);
  };
  const pallet = (x, z) => {
    for (const dz of [-0.45, 0, 0.45]) put(box(1.2, 0.1, 0.12, 0x9b7b52), x, 0.1, z + dz);
    for (let i = 0; i < 5; i++) put(box(0.2, 0.03, 1.02, 0xab8a5e), x - 0.5 + i * 0.25, 0.165, z);
  };
  // Glissière béton (profil New Jersey extrudé)
  const jerseyGeo = (() => {
    const s = new THREE.Shape();
    const pts = [[-0.3, 0], [0.3, 0], [0.3, 0.18], [0.13, 0.42], [0.08, 0.84], [-0.08, 0.84], [-0.13, 0.42], [-0.3, 0.18]];
    s.moveTo(...pts[0]);
    for (const p of pts.slice(1)) s.lineTo(...p);
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.4, bevelEnabled: false });
    g.translate(0, 0, -1.2);
    return g;
  })();
  const jersey = (x, z, q, n = 1) => {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2.46;
      const jx = x + (q ? o : 0), jz = z + (q ? 0 : o);
      const m = new THREE.Mesh(jerseyGeo, lam(i % 2 ? 0xb4b1a9 : 0xa9a69e));
      put(m, jx, 0.05, jz, q ? Math.PI / 2 : 0);
    }
  };
  // Bloc de chantier rayé jaune et noir
  const hazard = (x, z, q) => {
    for (let i = 0; i < 6; i++) {
      put(box(q ? 0.3 : 0.7, 1.1, q ? 0.7 : 0.3, i % 2 ? 0x1b1c1f : 0xe2b01f), x + (q ? (i - 2.5) * 0.3 : 0), 0.6, z + (q ? 0 : (i - 2.5) * 0.3));
    }
  };
  const cone = (x, z) => {
    put(box(0.36, 0.04, 0.36, 0x1c1d20), x, 0.07, z, rand());
    put(cyl(0.035, 0.15, 0.52, 10, 0xe8601c), x, 0.35, z);
    put(cyl(0.085, 0.108, 0.1, 10, 0xf2f0ea), x, 0.36, z);
  };
  const barrel = (x, z, color) => {
    put(cyl(0.3, 0.3, 0.9, 12, color), x, 0.5, z);
    for (const dy of [0.2, 0.5, 0.8]) put(cyl(0.315, 0.315, 0.04, 12, 0x2a2d31), x, 0.05 + dy, z);
  };
  // Chariot élévateur (le Fenwick du dépôt)
  const forklift = (x, z, ry) => {
    const g = new THREE.Group();
    const add = (m, px, py, pz) => { m.position.set(px, py, pz); g.add(m); };
    const Y = 0xe3b21c, K = 0x1d1e21;
    add(box(1.15, 0.6, 1.9, Y), 0, 0.62, 0);
    add(box(1.15, 0.75, 0.6, 0x2a2c30), 0, 0.95, -0.85); // contrepoids
    add(box(0.9, 0.12, 0.7, K), 0, 1.0, 0.05);            // siège
    add(box(0.9, 0.5, 0.1, K), 0, 1.25, -0.3);
    for (const [px, pz] of [[-0.5, -0.45], [0.5, -0.45], [-0.5, 0.75], [0.5, 0.75]]) add(box(0.07, 1.3, 0.07, K), px, 1.55, pz);
    add(box(1.14, 0.06, 1.34, K), 0, 2.22, 0.15);         // toit de protection
    for (const px of [-0.36, 0.36]) add(box(0.1, 2.5, 0.12, K), px, 1.4, 1.05); // mât
    add(box(0.82, 0.1, 0.12, K), 0, 2.6, 1.05);
    add(box(0.9, 0.5, 0.06, 0x3a3d42), 0, 0.5, 1.14);     // tablier
    for (const px of [-0.28, 0.28]) add(box(0.1, 0.05, 1.1, 0x8a8d92), px, 0.2, 1.7); // fourches
    for (const [px, pz, r] of [[-0.58, 0.6, 0.32], [0.58, 0.6, 0.32], [-0.55, -0.7, 0.26], [0.55, -0.7, 0.26]]) {
      const w = cyl(r, r, 0.24, 14, 0x17181a);
      w.rotation.z = Math.PI / 2;
      add(w, px, r, pz);
    }
    add(box(0.12, 0.12, 0.06, 0xff7a1a), 0.4, 2.3, 0.8);  // gyrophare
    g.position.set(x, 0.05, z);
    g.rotation.y = ry;
    statics.add(g);
  };

  for (const c of CRATES) crate(...c);
  for (const j of JERSEYS) jersey(...j);
  for (const h of HAZARDS) hazard(...h);
  for (const b of BARRELS) barrel(...b);
  for (const p of PALLETS) pallet(...p);
  for (const c of CONES) cone(...c);
  for (const f of FORKLIFTS) forklift(...f);

  // Passerelles de caillebotis (tablier + garde-corps) et escaliers d'accès
  // aux toits des conteneurs — mêmes boîtes que les collisions (arena-layout)
  {
    const topY = ARENA.GROUND + ARENA.CH;
    for (const [x0, z0, x1, z1] of WALKS) {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ry = alongX ? 0 : Math.PI / 2;
      put(box(len, WALK_T, WALK_W, 0x4a4f55), mx, topY - WALK_T / 2, mz, ry);
      for (const sd of [-1, 1]) {
        const ox = alongX ? 0 : sd * (WALK_W / 2 - 0.04), oz = alongX ? sd * (WALK_W / 2 - 0.04) : 0;
        put(box(len, 0.05, 0.05, 0xe2b01f), mx + ox, topY + 1.0, mz + oz, ry);   // main courante jaune
        put(box(len, 0.04, 0.04, 0x2b2e33), mx + ox, topY + 0.5, mz + oz, ry);   // lisse
        const n = Math.max(2, Math.round(len / 2.2));
        for (let i = 0; i <= n; i++) {
          const t = (i / n - 0.5) * (len - 0.1);
          put(box(0.05, 1.0, 0.05, 0x2b2e33), mx + ox + (alongX ? t : 0), topY + 0.5, mz + oz + (alongX ? 0 : t));
        }
      }
    }
    for (const [x, z, dx, dz] of STAIRS) {
      for (let k = 0; k < 5; k++) {
        const c = STEP_D * (k + 0.5), h = Math.min(topY, STEP_H * (5 - k));
        put(box(dx ? STEP_D : STEP_W, h, dx ? STEP_W : STEP_D, k % 2 ? 0x50555b : 0x5b6066), x + dx * c, h / 2, z + dz * c);
        put(box(dx ? 0.08 : STEP_W, 0.03, dx ? STEP_W : 0.08, 0xe2b01f), x + dx * (c + STEP_D / 2 - 0.05), h + 0.016, z + dz * (c + STEP_D / 2 - 0.05)); // nez de marche
      }
    }
  }

  // Console de match (réglages de la partie : world/arenaMatch.js)
  put(box(0.9, 1.1, 0.6, 0x2b2e33), CONSOLE.x, 0.55, CONSOLE.z);
  put(box(0.8, 0.5, 0.08, 0x14161a), CONSOLE.x, 1.3, CONSOLE.z - 0.2, 0);
  put(box(0.7, 0.4, 0.02, 0x1fd6b4), CONSOLE.x, 1.3, CONSOLE.z - 0.25, 0);
  put(box(1.0, 0.06, 0.7, 0xe2b01f), CONSOLE.x, 1.12, CONSOLE.z);

  // Toutes les collisions des obstacles, d'un coup (mêmes boîtes côté serveur)
  for (const b of arenaBoxes()) collide(b.x0, b.x1, b.z0, b.z1, b.y0, b.y1, Boolean(b.metal), b.fut);

  // --- Mâts d'éclairage du dépôt -------------------------------------------
  const lampHeads = [];
  for (const [mx, mz] of MASTS) {
    put(box(1.1, 0.6, 1.1, 0x8f8c84), mx, 0.3, mz);
    put(cyl(0.12, 0.2, 13, 8, 0x4b5057), mx, 6.8, mz);
    put(box(2.6, 0.14, 0.14, 0x4b5057), mx, 13.2, mz);
    const toward = Math.atan2(-mx, -mz);
    for (const o of [-0.95, 0, 0.95]) {
      const hx = mx + Math.cos(toward) * o, hz = mz - Math.sin(toward) * o;
      put(box(0.6, 0.42, 0.3, 0x2b2e33), hx, 13.05, hz, toward);
      lampHeads.push(new THREE.PlaneGeometry(0.5, 0.32)
        .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.35, toward, 0, 'YXZ')))
        .translate(hx + Math.sin(toward) * 0.16, 13.02, hz + Math.cos(toward) * 0.16));
    }
    const glow = makeGlowSprite(0xffa04a, 10, 0.75); // sodium
    glow.position.set(mx + Math.sin(toward) * 0.5, 13, mz + Math.cos(toward) * 0.5);
    glow.userData.noShadow = true;
    group.add(glow);
    glows.push(glow);
  }

  // (faisceaux des mâts : cônes « volumiques » au sodium, world/arenaNeon.js)

  // Globes et projecteurs : émissifs (hors cuisson), fusionnés → 2 draw calls
  const globeMat = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  for (const [geos, mat] of [[globes, globeMat], [lampHeads, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) })]]) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.userData.noShadow = true;
    group.add(m);
  }

  // --- Portail doré du retour, au sud ----------------------------------------
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.26, 10, 28), ringMat);
  ring.position.set(0, 3.2, halfD - 12);
  ring.userData.noShadow = true;
  group.add(ring);
  const veil = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  veil.position.copy(ring.position);
  veil.userData.noShadow = true;
  group.add(veil);

  // --- FÛTS EXPLOSIFS ---------------------------------------------------------
  // Rouges, étiquetés « Beaujolais nouveau — inflammable ». Intacts : UN
  // InstancedMesh ; éventrés : un autre (carcasse noircie, même emprise que
  // la boîte de collision). Le serveur dit lesquels sont intacts (champ `x`
  // de l'instantané `arena`, `boom` `k: 'b'`) → `ctx.arenaFuts`. On range les
  // instances utiles en tête et on réduit `count` (jamais d'échelle zéro).
  {
    const live = FUTS.map(() => true);
    const sideGeo = new THREE.CylinderGeometry(FUT.r, FUT.r, FUT.h, 16);
    {
      // couvercles : un aplat pris dans le bas de la texture (cerclage sombre)
      const uv = sideGeo.attributes.uv, idx = sideGeo.index;
      for (const gr of sideGeo.groups.slice(1)) {
        for (let k = gr.start; k < gr.start + gr.count; k++) uv.setXY(idx.getX(k), 0.5, 0.015);
      }
      sideGeo.clearGroups();
    }
    const intact = shadow(new THREE.InstancedMesh(sideGeo, new THREE.MeshLambertMaterial({ map: makeFutTexture() }), FUTS.length));
    // carcasse : tôle déchirée (bord haut en dents de scie), ouverte, noircie
    const wreckGeo = new THREE.CylinderGeometry(FUT.r * 1.12, FUT.r * 0.96, FUT.h * 0.8, 12, 1, true);
    {
      const pos = wreckGeo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        if (pos.getY(k) < 0) continue;
        const a = Math.atan2(pos.getZ(k), pos.getX(k));
        pos.setY(k, pos.getY(k) - 0.22 * (0.5 + 0.5 * Math.sin(a * 5 + 1)) - 0.1 * (0.5 + 0.5 * Math.sin(a * 11)));
        pos.setX(k, pos.getX(k) * (1.12 + 0.1 * Math.sin(a * 3)));
        pos.setZ(k, pos.getZ(k) * (1.12 + 0.1 * Math.cos(a * 4)));
      }
      wreckGeo.computeVertexNormals();
    }
    const wreck = shadow(new THREE.InstancedMesh(wreckGeo, new THREE.MeshLambertMaterial({ color: 0x1d1a18, side: THREE.DoubleSide }), FUTS.length), false);
    const embers = FUTS.map(([x, z]) => {
      const sp = makeGlowSprite(0xff7a2a, 3, 0);
      sp.position.set(x, 1.15, z); // au-dessus de la carcasse (au centre, elle le masquerait)
      sp.visible = false;
      group.add(sp);
      return { sp, at: -1e9 };
    });
    const refresh = () => {
      let a = 0, b = 0;
      FUTS.forEach(([x, z], i) => {
        q4.setFromAxisAngle(UP, i * 2.4);
        if (live[i]) intact.setMatrixAt(a++, m4.compose(v3.set(x, 0.05 + FUT.h / 2, z), q4, one));
        else wreck.setMatrixAt(b++, m4.compose(v3.set(x, 0.05 + FUT.h * 0.4, z), q4, one));
      });
      intact.count = a; wreck.count = b;
      for (const im of [intact, wreck]) { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); }
    };
    refresh();
    group.add(intact, wreck);
    ctx.arenaFuts = {
      // boîtes de collision des fûts (test de tir exact, main.js) et leur état
      boxes: FUTS.map(([x, z], i) => ({
        fut: i, minX: OFFSET + x - FUT.r, maxX: OFFSET + x + FUT.r, minY: 0, maxY: FUT.h + 0.05, minZ: z - FUT.r, maxZ: z + FUT.r,
      })),
      live: (i) => live[i],
      // états reçus du serveur : 1 = intact
      sync(states) {
        let changed = false;
        FUTS.forEach((_, i) => { const v = states[i] !== 0; if (v !== live[i]) { live[i] = v; changed = true; } });
        if (changed) refresh();
      },
      blow(i) {
        if (!(i >= 0 && i < FUTS.length)) return;
        embers[i].at = performance.now();
        if (live[i]) { live[i] = false; refresh(); }
      },
    };
    ctx.updatables.push(() => {
      if (!ctx.inHiFi) return;
      const now = performance.now();
      for (const e of embers) {
        const t = (now - e.at) / 7000; // braises : 7 s
        e.sp.visible = t < 1;
        if (t < 1) e.sp.material.opacity = 0.75 * (1 - t) * (0.8 + 0.2 * Math.sin(now / 60 + e.sp.position.x));
      }
    });
  }

  // --- ENSEIGNES NÉON ----------------------------------------------------------
  // Six commerces au pied des façades et deux enseignes de toit sur les
  // piles de trois conteneurs : tubes peints dans UN atlas, quads additifs
  // fusionnés (1 draw call), fond sombre cuit avec le décor. Chacune pose une
  // flaque de couleur au sol (maillage des flaques de lumière, plus bas).
  const pools = []; // flaques de lumière au sol : [x, z, rayon, r, g, b]
  let neonMat = null;
  {
    const SIGNS = [
      // [x, y, z, nx, nz, largeur, hauteur, couleur de la flaque]
      [-45, 4.3, -fz, 0, 1, 8.8, 2.2, 0xffb347],  // 0 Chez Gnafron
      [22, 4.3, -fz, 0, 1, 8.8, 2.2, 0xff4a3d],   // 1 Tabac
      [-30, 4.3, fz, 0, -1, 8.8, 2.2, 0x3fe0ff],  // 2 Café des Gones
      [42, 4.3, fz, 0, -1, 8.8, 2.2, 0x45f08a],   // 3 Pharmacie
      [-fx, 4.3, 12, 1, 0, 8.8, 2.2, 0xff4fd8],   // 4 Arcade
      [fx, 4.3, -12, -1, 0, 8.8, 2.2, 0xffe14a],  // 5 Quenelles 24/24
    ];
    const quads = [];
    const tmpC = new THREE.Color();
    const quad = (x, y, z, nx, nz, w, h, cell) => {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv, col = cell % 2, rw = Math.floor(cell / 2);
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) * 0.5, 1 - (rw + 1 - uv.getY(k)) * 0.25);
      g.deleteAttribute('normal');
      g.rotateY(Math.atan2(nx, nz));
      g.translate(x, y, z);
      quads.push(g);
    };
    SIGNS.forEach(([x, y, z, nx, nz, w, h, color], i) => {
      const ry = Math.atan2(nx, nz);
      put(box(w + 0.5, h + 0.4, 0.16, 0x101216), x + nx * 0.1, y, z + nz * 0.1, ry);
      quad(x + nx * 0.2, y, z + nz * 0.2, nx, nz, w, h, i);
      tmpC.set(color);
      pools.push([x + nx * 4.5, z + nz * 4.5, 8, tmpC.r * 0.55, tmpC.g * 0.55, tmpC.b * 0.55]);
    });
    // Enseignes de toit, lisibles des deux côtés
    const roofY = ARENA.GROUND + 3 * CH;
    [[-62, -7, 6, 0xff4fd8], [62, 7, 7, 0xffb347]].forEach(([x, z, cell, color]) => {
      const w = 5.6, h = 1.4, y = roofY + 0.5 + h / 2;
      put(box(w + 0.3, h + 0.25, 0.12, 0x101216), x, y, z);
      for (const dx of [-2.2, 2.2]) put(box(0.1, 0.5, 0.1, 0x2b2e33), x + dx, roofY + 0.25, z);
      quad(x, y, z + 0.08, 0, 1, w, h, cell);
      quad(x, y, z - 0.08, 0, -1, w, h, cell);
      tmpC.set(color);
      for (const s2 of [-1, 1]) pools.push([x, z + s2 * 4.5, 5.5, tmpC.r * 0.4, tmpC.g * 0.4, tmpC.b * 0.4]);
    });
    neonMat = new THREE.MeshBasicMaterial({
      map: makeNeonAtlas(), transparent: true, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    });
    const neon = new THREE.Mesh(mergeGeometries(quads), neonMat);
    neon.userData.noShadow = true;
    neon.name = 'neons';
    group.add(neon);
  }

  // --- FLAQUES DE LUMIÈRE au sol : sous les mâts, les lampadaires et les
  // néons. Disques additifs fondus, fusionnés (1 draw call, aucune vraie
  // lumière) : la dalle détrempée se lit enfin la nuit.
  let poolMat = null;
  {
    for (const [mx, mz] of MASTS) {
      const toward = Math.atan2(-mx, -mz);
      pools.push([mx + Math.sin(toward) * 4.2, mz + Math.cos(toward) * 4.2, 11, 1, 0.58, 0.24]);
    }
    for (const sz of [-halfD + 9.5, halfD - 9.5]) {
      for (let x = -halfW + 14; x <= halfW - 14; x += 22) pools.push([x, sz, 5, 0.7, 0.42, 0.18]);
    }
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const geos = pools.map(([x, z, r, cr, cg, cb]) => {
      const pg = new THREE.PlaneGeometry(r * 2, r * 2);
      pg.rotateX(-Math.PI / 2);
      pg.translate(x, 0.078, z);
      pg.deleteAttribute('normal');
      pg.setAttribute('color', new THREE.Float32BufferAttribute([cr, cg, cb, cr, cg, cb, cr, cg, cb, cr, cg, cb], 3));
      return pg;
    });
    poolMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), poolMat);
    mesh.userData.noShadow = true;
    mesh.name = 'flaques-lumiere';
    group.add(mesh);
  }

  // Cuisson du décor fixe : un millier de pièces → un seul draw call
  const baked = flattenColored(statics);
  if (baked) {
    // bandeaux et corniches arrachés par les grosses explosions (facadeDegats.js)
    baked.material.userData.shaderPatch = cutPatch;
    baked.material.userData.shaderPatchKey = 'crat-cut';
    baked.material.onBeforeCompile = cutPatch;
    baked.material.customProgramCacheKey = () => 'crat-cut';
    group.add(shadow(baked));
  }
  // façades de l'arène (bandeaux à arracher, teinte de la pierre)
  ctx.arenaRuns = runs;

  // Palier Élevé : passe matière (relief et rugosité tirés des textures,
  // sols PBR → flaques-miroirs, tôle ondulée en relief)
  if (detail.high) {
    enhanceScene(group, 8);
    // tôle peinte mouillée : un peu de satiné sur les conteneurs
    canMesh.material.roughness = 0.7;
    canMesh.material.envMapIntensity = 0.9;
  }

  // Postes de combat avancés des deux camps (world/arenaFob.js)
  buildFobs(ctx, group);

  // Nuit néon : tubes, faisceaux, brume, braises (world/arenaNeon.js)
  dressArenaNeon(ctx, group, { runs, halfW, halfD });

  // NUIT NÉON permanente (main.js `updateEnvironment`) : lampes au sodium
  // franches, flaques de lumière pleines, néons qui grésillent parfois
  ctx.updatables.push(() => {
    if (!ctx.inHiFi) return;
    globeMat.color.setRGB(2.4, 1.3, 0.5);
    for (const g of glows) g.material.opacity = 0.8;
    if (poolMat) poolMat.opacity = 0.62;
    // néons : un grésillement de temps en temps (même instant chez tous)
    if (neonMat) {
      const t = Date.now() % 9000;
      const buzz = t < 420 && Math.floor(t / 70) % 2 ? 0.45 : 1;
      neonMat.opacity = buzz;
    }
    ring.material.opacity = 0.7 + 0.3 * Math.abs(Math.sin(Date.now() / 700));
  });

  return {
    group,
    // On arrive dos au portail, face au dépôt et à la statue
    spawn: { x: 0, y: 0, z: halfD - 18, ry: 0 },
    portal: { x: 0, z: halfD - 12 },
  };
}

// Conteneur : boîte dont les UV piochent dans l'atlas (flancs ondulés avec
// marquage / portes à crémones / toit)
function containerGeometry() {
  const g = new THREE.BoxGeometry(CL, CH, CW);
  const uv = g.attributes.uv;
  // BoxGeometry : faces +x, -x, +y, -y, +z, -z (4 sommets chacune)
  const zone = [[0.75, 1.0], [0.5, 0.75], [0.5, 0.75], [0.5, 0.75], [0, 0.5], [0, 0.5]];
  const vz = [[0, 1], [0, 1], [0.5, 0.56], [0.5, 0.56], [0, 1], [0, 1]];
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i,
        zone[f][0] + uv.getX(i) * (zone[f][1] - zone[f][0]),
        vz[f][0] + uv.getY(i) * (vz[f][1] - vz[f][0]));
    }
  }
  return g;
}

// Atlas 1024×256 en niveaux de gris clairs (teinté par la couleur
// d'instance) : [flanc ondulé + marquage | bout plein | portes]
function makeContainerTexture(rand) {
  const Wt = 1024, Ht = 256;
  const c = document.createElement('canvas');
  c.width = Wt; c.height = Ht;
  const g = c.getContext('2d');
  g.fillStyle = '#e6e6e6';
  g.fillRect(0, 0, Wt, Ht);
  // Tôle ondulée : nervures verticales, crête claire / creux sombre
  const ribs = (x0, x1, pitch) => {
    for (let x = x0; x < x1; x += pitch) {
      const gr = g.createLinearGradient(x, 0, x + pitch, 0);
      gr.addColorStop(0, '#fbfbfb');
      gr.addColorStop(0.3, '#ececec');
      gr.addColorStop(0.5, '#b6b6b6');
      gr.addColorStop(0.72, '#d0d0d0');
      gr.addColorStop(1, '#f4f4f4');
      g.fillStyle = gr;
      g.fillRect(x, 0, Math.min(pitch, x1 - x), Ht);
    }
  };
  ribs(0, 512, 16);
  ribs(512, 768, 16);
  // Cadre : longerons haut et bas, montants d'angle
  const frame = (x0, x1) => {
    g.fillStyle = '#b4b4b4';
    g.fillRect(x0, 0, x1 - x0, 12);
    g.fillRect(x0, Ht - 14, x1 - x0, 14);
    g.fillRect(x0, 0, 9, Ht);
    g.fillRect(x1 - 9, 0, 9, Ht);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(x0, 12, x1 - x0, 3);
    g.fillRect(x0, Ht - 17, x1 - x0, 3);
  };
  frame(0, 512); frame(512, 768);
  // La tôle est assombrie d'un tiers AVANT le marquage (la teinte d'instance
  // est remontée d'autant) : les lettres blanches ressortent sur la couleur
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(0, 0, 768, Ht);
  // Marquage d'armateur (blanc cassé, pochoir) + matricule
  g.fillStyle = 'rgba(255,255,255,0.96)';
  g.font = '900 64px "Arial Narrow", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.fillText('QUENELLE', 34, 92);
  g.font = '700 30px "Arial Narrow", Arial, sans-serif';
  g.fillText('LINE — LYON', 36, 140);
  g.font = '700 17px monospace';
  g.fillText('GONU 690 002 1', 360, 40);
  g.fillText('22G1', 440, 62);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 4; i++) g.fillRect(36 + i * 22, 168, 14, 14);
  // Portes : deux vantaux, quatre crémones, plaque
  const dx0 = 768, dx1 = 1024;
  g.fillStyle = '#d2d2d2';
  g.fillRect(dx0, 0, dx1 - dx0, Ht);
  for (let x = dx0 + 14; x < dx1 - 10; x += 30) {
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.fillRect(x, 16, 12, Ht - 34);
  }
  frame(dx0, dx1);
  g.fillStyle = '#8a8a8a';
  g.fillRect((dx0 + dx1) / 2 - 2, 12, 4, Ht - 26);
  for (const bx of [dx0 + 44, dx0 + 100, dx1 - 104, dx1 - 48]) {
    g.fillStyle = '#f6f6f6';
    g.fillRect(bx, 14, 6, Ht - 30);
    g.fillStyle = '#7d7d7d';
    g.fillRect(bx - 6, Ht * 0.52, 18, 8);
    g.fillRect(bx - 3, 20, 12, 7);
    g.fillRect(bx - 3, Ht - 30, 12, 7);
  }
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.fillRect(dx0, 0, dx1 - dx0, Ht);
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.font = '700 13px monospace';
  g.fillText('MAX GROSS 30 480 KG', dx1 - 118, 70);
  g.fillText('TARE     2 200 KG', dx1 - 118, 88);
  // Usure : coulures de rouille sous les longerons, éraflures, crasse au sol
  for (let i = 0; i < 70; i++) {
    const x = rand() * Wt, len = 20 + rand() * 90;
    const gr = g.createLinearGradient(0, 12, 0, 12 + len);
    gr.addColorStop(0, `rgba(96, 52, 26, ${0.22 + rand() * 0.25})`);
    gr.addColorStop(1, 'rgba(96, 52, 26, 0)');
    g.fillStyle = gr;
    g.fillRect(x, 12, 2 + rand() * 5, len);
  }
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(${rand() < 0.5 ? '70,40,22' : '245,245,245'}, ${0.15 + rand() * 0.25})`;
    g.fillRect(rand() * Wt, 20 + rand() * (Ht - 50), 6 + rand() * 30, 1 + rand() * 3);
  }
  const dirt = g.createLinearGradient(0, Ht - 60, 0, Ht);
  dirt.addColorStop(0, 'rgba(40, 34, 28, 0)');
  dirt.addColorStop(1, 'rgba(40, 34, 28, 0.42)');
  g.fillStyle = dirt;
  g.fillRect(0, Ht - 60, Wt, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Gravier rouge lyonnais : grain fin, quelques cailloux plus clairs
function makeGravelTexture(rand) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#a5694a';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    const v = 110 + rand() * 90;
    g.fillStyle = `rgba(${v}, ${v * 0.66}, ${v * 0.5}, 0.5)`;
    g.fillRect(rand() * S, rand() * S, 2, 2);
  }
  for (let i = 0; i < 400; i++) {
    g.fillStyle = 'rgba(222, 200, 176, 0.5)';
    g.fillRect(rand() * S, rand() * S, 3, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Enrobé du dépôt : granulats, reprises plus sombres, fissures, taches d'huile
function makeAsphaltTexture(rand) {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#63666b'; // (plus clair : mouillé, l'ancien enrobé virait au noir)
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const x = rand() * S, y = rand() * S, r = 50 + rand() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const d = rand() < 0.5;
    gr.addColorStop(0, d ? 'rgba(30,31,34,0.35)' : 'rgba(110,110,108,0.2)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  }
  for (let i = 0; i < 26000; i++) {
    const v = 40 + rand() * 110;
    g.fillStyle = `rgba(${v}, ${v}, ${v + 4}, 0.4)`;
    g.fillRect(rand() * S, rand() * S, 1.5, 1.5);
  }
  g.strokeStyle = 'rgba(18, 18, 20, 0.6)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {
    let x = rand() * S, y = rand() * S;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 9; k++) {
      x += (rand() - 0.5) * 60; y += (rand() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = rand() * S, y = rand() * S, r = 10 + rand() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(12,12,14,0.55)');
    gr.addColorStop(1, 'rgba(12,12,14,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Fût explosif : rouge, bandeau « Beaujolais nouveau », losange « flamme »
function makeFutTexture() {
  const Wt = 512, Ht = 256;
  const c = document.createElement('canvas');
  c.width = Wt; c.height = Ht;
  const g = c.getContext('2d');
  g.fillStyle = '#b3261d';
  g.fillRect(0, 0, Wt, Ht);
  // cerclages et reflets verticaux de la tôle
  for (const y of [0, 78, 170, Ht - 10]) { g.fillStyle = '#5e1611'; g.fillRect(0, y, Wt, 10); }
  for (let x = 0; x < Wt; x += 64) {
    const gr = g.createLinearGradient(x, 0, x + 64, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.10)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0.10)');
    gr.addColorStop(1, 'rgba(255,255,255,0.10)');
    g.fillStyle = gr;
    g.fillRect(x, 0, 64, Ht);
  }
  // deux étiquettes opposées
  for (const x0 of [0, Wt / 2]) {
    g.fillStyle = '#f3ead2';
    g.fillRect(x0 + 18, 96, 220, 66);
    g.fillStyle = '#7a1712';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '900 26px "Arial Narrow", Arial, sans-serif';
    g.fillText('BEAUJOLAIS', x0 + 160, 116);
    g.font = '700 17px "Arial Narrow", Arial, sans-serif';
    g.fillText('NOUVEAU · 69°', x0 + 160, 142);
    // losange de danger avec flamme
    g.save();
    g.translate(x0 + 56, 129);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#e8601c';
    g.fillRect(-21, -21, 42, 42);
    g.strokeStyle = '#1b1c1f'; g.lineWidth = 3;
    g.strokeRect(-21, -21, 42, 42);
    g.restore();
    g.fillStyle = '#1b1c1f';
    g.beginPath();
    g.moveTo(x0 + 56, 112);
    g.quadraticCurveTo(x0 + 72, 132, x0 + 62, 144);
    g.quadraticCurveTo(x0 + 56, 150, x0 + 50, 144);
    g.quadraticCurveTo(x0 + 40, 132, x0 + 56, 112);
    g.fill();
  }
  g.fillStyle = '#5e1611'; // aplat des couvercles (v ≈ 0)
  g.fillRect(0, Ht - 10, Wt, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Atlas des enseignes néon : 2 colonnes × 4 lignes de 512 × 128 px, tubes
// tracés au contour (halo par ombre portée du canvas), sur fond noir
// (mélange additif : le noir ne dessine rien)
function makeNeonAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 512);
  g.lineJoin = g.lineCap = 'round';
  g.textBaseline = 'middle';
  const tube = (draw, color, blur = 14) => {
    // halo large, puis tube coloré, puis cœur presque blanc
    g.shadowColor = color; g.shadowBlur = blur;
    g.strokeStyle = color; g.lineWidth = 3.4; draw();
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.2; draw();
  };
  const text = (str, x, y, px, color, align = 'center', max = 440) => {
    g.font = `${px > 40 ? '700' : '700 italic'} ${px}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = align;
    if (px > 40) {
      // grandes lettres : tube au contour, lettres bien espacées
      try { g.letterSpacing = '5px'; } catch { /* vieux navigateur */ }
      tube(() => g.strokeText(str, x, y, max), color, 10);
      try { g.letterSpacing = '0px'; } catch { /* idem */ }
    } else {
      // petite ligne : lettres pleines (un contour s'empâterait de loin)
      g.shadowColor = color; g.shadowBlur = 7; g.fillStyle = color;
      g.fillText(str, x, y, max);
      g.shadowBlur = 0;
    }
  };
  const cell = (i, fn) => {
    g.save();
    g.beginPath();
    g.rect((i % 2) * 512, Math.floor(i / 2) * 128, 512, 128);
    g.clip();
    g.translate((i % 2) * 512, Math.floor(i / 2) * 128);
    fn();
    g.restore();
  };
  cell(0, () => { text('CHEZ GNAFRON', 256, 50, 56, '#ffb347'); text('bouchon lyonnais', 256, 102, 30, '#ff5fa2'); });
  cell(1, () => {
    tube(() => { g.beginPath(); g.moveTo(70, 22); g.lineTo(104, 64); g.lineTo(70, 106); g.lineTo(36, 64); g.closePath(); g.stroke(); }, '#ff4a3d');
    text('TABAC', 300, 64, 84, '#ff4a3d', 'center', 340);
  });
  cell(2, () => { text('CAFÉ DES GONES', 256, 48, 52, '#3fe0ff'); text('ouvert même sous l’orage', 256, 102, 30, '#ff5fa2'); });
  cell(3, () => {
    tube(() => { g.beginPath(); for (const [x, y] of [[52, 46], [72, 46], [72, 26], [100, 26], [100, 46], [120, 46], [120, 78], [100, 78], [100, 100], [72, 100], [72, 78], [52, 78]]) g.lineTo(x, y); g.closePath(); g.stroke(); }, '#45f08a');
    text('PHARMACIE', 318, 64, 54, '#45f08a', 'center', 350);
  });
  cell(4, () => { text('ARCADE', 256, 48, 78, '#ff4fd8'); text('← bornes & flippers', 256, 104, 30, '#3fe0ff'); });
  cell(5, () => { text('QUENELLES 24/24', 256, 48, 48, '#ffe14a'); text('sauce Nantua à volonté', 256, 102, 30, '#3fe0ff'); });
  cell(6, () => { text('LYON', 130, 64, 84, '#ff4fd8', 'center', 210); text('ARCADE', 362, 64, 84, '#3fe0ff', 'center', 270); });
  cell(7, () => { text('ICI C’EST LYON', 256, 64, 58, '#ffb347'); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
