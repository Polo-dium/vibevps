import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';
import { roadHalf } from './roadfit.js';

// MOBILIER URBAIN LYONNAIS (10/12/2026) : abribus TCL aux vrais arrêts de bus
// (OSM shelter=yes, plus un arrêt sur trois sans l'étiquette) et sur les quais
// de tram (ctx.shelterSpots, world/tram.js), colonnes Morris vert bouteille
// près des carrefours à feux du centre. Affiches peintes au canvas (pubs
// lyonnaises inventées), éclairées la nuit. Tout instancié : 4 draw calls
// pour les abribus, 2 pour les colonnes, portée d'affichage partout.

const POSTERS = [
  ['FÊTE DES', 'LUMIÈRES', '#1b2450', '#ffd45c'],
  ['GUIGNOL', 'CE SOIR !', '#a3202c', '#fff2c8'],
  ['QUENELLES', 'DE LA MÈRE', '#f1e6cf', '#7a2a18'],
  ['ALLEZ', "L'OL !", '#1d3f8f', '#ffffff'],
  ['BOUCHON', 'CHEZ GNAFRON', '#2c4a2a', '#f3d27a'],
  ['CONCERT', 'FOURVIÈRE', '#120d1e', '#ff5ac8'],
  ['VÉLO\'V', '1ʳᵉ ½ H OFFERTE', '#c4122f', '#ffffff'],
  ['MARCHÉ DE', 'NOËL CARNOT', '#0f4a3a', '#ffe08a'],
];

function posterAtlas() {
  const W = 128, H = 192, cv = document.createElement('canvas');
  cv.width = W * POSTERS.length; cv.height = H;
  const g = cv.getContext('2d');
  POSTERS.forEach(([a, b, bg, fg], i) => {
    const x0 = i * W;
    g.fillStyle = bg; g.fillRect(x0, 0, W, H);
    g.fillStyle = fg; g.globalAlpha = 0.18;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x0 + ((k * 53 + i * 31) % W), 40 + ((k * 71) % 120), 18 + k * 6, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    g.textAlign = 'center';
    g.font = 'bold 20px sans-serif'; g.fillText(a, x0 + W / 2, 112);
    g.font = 'bold 15px sans-serif'; g.fillText(b, x0 + W / 2, 136);
    g.fillRect(x0 + 24, 150, W - 48, 3);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Bande d'affiches qui fait le tour d'une colonne (u = 0..1 autour)
function morrisTexture() {
  const W = 512, H = 128, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#e9e0cc'; g.fillRect(0, 0, W, H);
  const n = 5;
  for (let i = 0; i < n; i++) {
    const [a, b, bg, fg] = POSTERS[(i * 3 + 1) % POSTERS.length];
    const x0 = (i * W) / n + 4, w = W / n - 8;
    g.fillStyle = bg; g.fillRect(x0, 6, w, H - 12);
    g.fillStyle = fg; g.textAlign = 'center';
    g.font = 'bold 15px sans-serif'; g.fillText(a, x0 + w / 2, 56);
    g.font = 'bold 12px sans-serif'; g.fillText(b, x0 + w / 2, 76);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

const colorize = (g, hex) => {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
};
const at = (g, x, y, z, rx = 0) => { if (rx) g.rotateX(rx); g.translate(x, y, z); return g; };

// Abribus : ouvert vers +z (la chaussée), fond vitré à z = −0,7
function shelterGeometries() {
  const frame = [
    at(new THREE.BoxGeometry(4.0, 0.12, 1.7), 0, 2.45, 0, -0.05), // toit
    at(new THREE.BoxGeometry(0.08, 2.4, 0.08), -1.95, 1.2, -0.72),
    at(new THREE.BoxGeometry(0.08, 2.4, 0.08), 1.95, 1.2, -0.72),
    at(new THREE.BoxGeometry(0.08, 2.4, 0.08), -1.95, 1.2, 0.3),
    at(new THREE.BoxGeometry(2.0, 0.06, 0.34), -0.6, 0.48, -0.5), // banc
    at(new THREE.BoxGeometry(1.25, 2.1, 0.16), 1.32, 1.15, 0.2), // caisson du panneau
  ].map((g) => colorize(g, 0x353b40));
  const glass = [
    at(new THREE.BoxGeometry(3.85, 2.0, 0.03), 0, 1.25, -0.72),
    at(new THREE.BoxGeometry(0.03, 2.0, 0.95), -1.95, 1.25, -0.22),
  ].map((g) => { g.deleteAttribute('uv'); return g; });
  // panneau publicitaire : deux faces (rue et abri), UV d'une affiche
  const ad = [];
  for (const sz of [1, -1]) {
    const p = new THREE.PlaneGeometry(1.1, 1.75);
    if (sz < 0) p.rotateY(Math.PI);
    p.translate(1.32, 1.2, 0.2 + sz * 0.085);
    ad.push(p);
  }
  return { frame: mergeGeometries(frame), glass: mergeGeometries(glass), ad: mergeGeometries(ad) };
}

function morrisGeometries() {
  const body = new THREE.CylinderGeometry(0.62, 0.62, 2.3, 20, 1, true);
  body.translate(0, 1.55, 0);
  const metal = [
    at(new THREE.CylinderGeometry(0.7, 0.75, 0.4, 20), 0, 0.2, 0),
    at(new THREE.CylinderGeometry(0.74, 0.66, 0.22, 20), 0, 2.8, 0),
    at(new THREE.SphereGeometry(0.66, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.9, 0),
    at(new THREE.CylinderGeometry(0.04, 0.09, 0.5, 8), 0, 3.75, 0),
  ].map((g) => { g.deleteAttribute('uv'); return g; });
  return { body, metal: mergeGeometries(metal) };
}

export function buildAbribusMorris(ctx, data) {
  const th = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const roads = data.roads ?? [];
  // index des tronçons de rue (orientation des abribus)
  const C = 30, grid = new Map();
  for (const r of roads) {
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const k = Math.floor((r.p[i] + r.p[i + 2]) / 2 / C) + ',' + Math.floor((r.p[i + 1] + r.p[i + 3]) / 2 / C);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], r]);
    }
  }
  const nearestRoad = (x, z) => {
    let best = null, bd = 25;
    for (let gx = Math.floor(x / C) - 1; gx <= Math.floor(x / C) + 1; gx++) {
      for (let gz = Math.floor(z / C) - 1; gz <= Math.floor(z / C) + 1; gz++) {
        for (const s of grid.get(gx + ',' + gz) ?? []) {
          if (s[4].w < 5.5) continue;
          const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
          const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
          const px = s[0] + ex * t, pz = s[1] + ez * t, d = Math.hypot(px - x, pz - z);
          if (d < bd) { bd = d; best = { px, pz, ex, ez, r: s[4] }; }
        }
      }
    }
    return best;
  };
  const blocked = (x, z, r = 1.2) => ctx.colliders.nearby?.(x, z, r)?.some((b) => b.maxY - b.minY > 2 && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r);
  const spots = [...(ctx.shelterSpots ?? [])];
  const hash = (a, b) => (Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1);
  for (const [x, z, sh] of data.busStops ?? []) {
    if (!sh && hash(x, z) > 0.33) continue;
    const r = nearestRoad(x, z);
    if (!r) continue;
    const l = Math.hypot(r.ex, r.ez) || 1;
    let nx = -r.ez / l, nz = r.ex / l;
    if ((x - r.px) * nx + (z - r.pz) * nz < 0) { nx = -nx; nz = -nz; }
    const off = roadHalf(r.r) + 1.5;
    const sx = r.px + nx * off, sz = r.pz + nz * off;
    if (ctx.waterMask?.isWater(sx, sz) || blocked(sx, sz)) continue;
    if (spots.some((o) => Math.hypot(o.x - sx, o.z - sz) < 12)) continue;
    spots.push({ x: sx, z: sz, y: th(sx, sz), yaw: Math.atan2(-nx, -nz) });
  }
  const out = { abribus: spots.length, morris: 0 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  if (spots.length) {
    const g = shelterGeometries();
    const atlas = posterAtlas();
    const adMat = new THREE.MeshBasicMaterial({ map: atlas });
    // chaque abribus son affiche : décalage d'UV par instance (couleur d'instance .r)
    adMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_INSTANCING_COLOR
        vMapUv.x = (vMapUv.x + floor(instanceColor.g * ${POSTERS.length}.0 + 0.5)) / ${POSTERS.length}.0;
        #endif`);
    };
    adMat.customProgramCacheKey = () => 'affiches-abribus';
    const frameMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    frameMat.userData.noSeason = true;
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x9fb8c4, transparent: true, opacity: 0.32, depthWrite: false });
    const meshes = [new THREE.InstancedMesh(g.frame, frameMat, spots.length), new THREE.InstancedMesh(g.glass, glassMat, spots.length), new THREE.InstancedMesh(g.ad, adMat, spots.length)];
    const c = new THREE.Color();
    spots.forEach((s, i) => {
      m.compose(v.set(s.x, s.y ?? th(s.x, s.z), s.z), q.setFromAxisAngle(up, s.yaw), one);
      for (const im of meshes) im.setMatrixAt(i, m);
      // r = luminosité (pilotée la nuit), g = indice d'affiche
      meshes[2].setColorAt(i, c.setRGB(1, (Math.floor(hash(s.x, s.z) * POSTERS.length) % POSTERS.length) / POSTERS.length, 1));
      // fond vitré : segment réel (seg) pour la voiture, boîte mince pour le piéton
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), y0 = s.y ?? th(s.x, s.z);
      const bx = s.x - fx * 0.72, bz = s.z - fz * 0.72, rx = fz * 1.95, rz = -fx * 1.95;
      ctx.colliders.push({ minX: Math.min(bx - rx, bx + rx) - 0.08, maxX: Math.max(bx - rx, bx + rx) + 0.08, minZ: Math.min(bz - rz, bz + rz) - 0.08, maxZ: Math.max(bz - rz, bz + rz) + 0.08, minY: y0, maxY: y0 + 2.3, seg: [bx - rx, bz - rz, bx + rx, bz + rz] });
    });
    for (const im of meshes) {
      im.frustumCulled = false;
      im.name = 'abribus';
      ctx.scene.add(im);
      lodInstances(im, { maxD: 260 });
    }
    meshes[0].castShadow = true;
    // la nuit, les caissons s'allument
    ctx.updatables.push(() => {
      const k = 0.62 + 0.55 * Math.min(1, (ctx.env?.night ?? 0) * 1.4);
      adMat.color.setScalar(k);
    });
  }

  // colonnes Morris : près d'un carrefour à feux sur quatre, au centre
  const feux = ctx.feuxSpots ?? [];
  const morris = [];
  for (let i = 0; i < feux.length; i++) {
    const f = feux[i];
    if (hash(f.x, f.z) > 0.22 || Math.hypot(f.x, f.z) > 2200) continue;
    const ux = Math.sin(f.yaw), uz = Math.cos(f.yaw);
    const x = f.x + Math.cos(f.yaw) * 1.6 + ux * 3.5, z = f.z - Math.sin(f.yaw) * 1.6 + uz * 3.5;
    if (ctx.waterMask?.isWater(x, z) || blocked(x, z, 0.9)) continue;
    if (morris.some((o) => Math.hypot(o[0] - x, o[1] - z) < 90)) continue;
    morris.push([x, z, hash(z, x) * 6.28]);
  }
  if (morris.length) {
    const g = morrisGeometries();
    const green = new THREE.MeshLambertMaterial({ color: 0x1f4a33 });
    const posters = new THREE.MeshLambertMaterial({ map: morrisTexture() });
    const ims = [new THREE.InstancedMesh(g.body, posters, morris.length), new THREE.InstancedMesh(g.metal, green, morris.length)];
    morris.forEach(([x, z, r], i) => {
      const y = th(x, z);
      m.compose(v.set(x, y, z), q.setFromAxisAngle(up, r), one);
      for (const im of ims) im.setMatrixAt(i, m);
      ctx.colliders.push({ minX: x - 0.7, maxX: x + 0.7, minZ: z - 0.7, maxZ: z + 0.7, minY: y, maxY: y + 3 });
    });
    for (const im of ims) {
      im.frustumCulled = false;
      im.castShadow = true;
      im.name = 'colonne-morris';
      ctx.scene.add(im);
      lodInstances(im, { maxD: 240 });
    }
    out.morris = morris.length;
  }
  return out;
}
