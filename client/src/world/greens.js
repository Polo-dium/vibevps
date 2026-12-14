// ESPACES VERTS RÉELS (11/12/2026, « poursuivre l'amélioration de la map ») :
// parcs, pelouses, bois, terrains de sport, cimetières, jardins ouvriers et
// aires de jeux d'OpenStreetMap (data.greens, exportés par
// tools/fetch-osm.mjs), plus les allées des parcs (data.paths). Avant, le
// parc de la Tête d'Or, les berges du Rhône, les squares et la Confluence
// sortaient en grands aplats de béton gris.
//
// Trois pièces, toutes bon marché :
//  - une CARTE D'OCCUPATION DU SOL (canvas peint une fois : R = pelouse,
//    G = sous-bois, B = stabilisé / sable) lue par le shader du terrain en
//    coordonnées monde — aucun triangle de plus, bords nets à ~3 m (6 m en
//    tactile) ;
//  - les ALLÉES en rubans drapés sur le maillage du sol (un seul maillage,
//    découpé en tuiles par render/tiles.js) ;
//  - des ARBRES dans les parcs et les bois, versés dans ctx.extraTreeSpots
//    (générateur dédié : la séquence rand() partagée ne bouge pas).
import * as THREE from 'three';
import { makeRand } from './layout.js';
import { currentSeason } from './seasons.js';

// [R, G, B] peints dans la carte (0-255) par sorte d'espace vert
const PAINT = {
  g: [255, 0, 0],     // pelouse, parc, jardin
  w: [0, 255, 0],     // bois
  c: [150, 0, 105],   // cimetière : pelouse et allées de gravier
  a: [150, 110, 0],   // jardins ouvriers : potagers et pelouse
  j: [70, 0, 200],    // aire de jeux : sable et pelouse
  pherbe: [255, 0, 0],
  psable: [0, 0, 255],
  pdur: [0, 0, 0],    // enrobé : le socle d'origine
};

function ringOf(p) {
  const r = [];
  for (let i = 0; i + 1 < p.length; i += 2) r.push([p[i], p[i + 1]]);
  return r;
}

function inRing(r, x, z) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i], [xj, zj] = r[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function ringArea(r) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, z1] = r[i], [x2, z2] = r[(i + 1) % r.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a / 2);
}

// --- Carte d'occupation du sol + patch du shader du terrain -----------------
function paintLandcover(ctx, greens, bound) {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const N = touch ? 1024 : 2048;
  const size = bound * 2;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  const s = N / size;
  const order = { g: 0, a: 1, c: 1, w: 2, j: 3, p: 4 }; // le plus précis en dernier
  const list = greens.slice().sort((a, b) => (order[a.k] ?? 0) - (order[b.k] ?? 0));
  for (const gr of list) {
    const col = PAINT[gr.k === 'p' ? 'p' + (gr.s ?? 'dur') : gr.k];
    if (!col) continue;
    g.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    g.beginPath();
    for (let i = 0; i + 1 < gr.p.length; i += 2) {
      const X = (gr.p[i] + bound) * s, Y = (gr.p[i + 1] + bound) * s;
      if (i === 0) g.moveTo(X, Y); else g.lineTo(X, Y);
    }
    g.closePath();
    g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; // données, pas une image
  tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function patchTerrain(ctx, tex, bound) {
  const mesh = ctx.terrainMesh;
  if (!mesh) return false;
  const mat = mesh.material;
  const season = currentSeason();
  // teintes de la saison (pelouses et sous-bois)
  const lawnHex = { hiver: 0x5d7646, automne: 0x62783f, printemps: 0x5a8a42, ete: 0x5a8240 }[season];
  ctx.greenLawnHex = lawnHex;
  const woodHex = season === 'hiver' ? 0x4a4434 : season === 'automne' ? 0x56492f : 0x35492b;
  const U = {
    uLand: { value: tex },
    uLandBox: { value: new THREE.Vector3(-bound, -bound, bound * 2) },
    uLawn: { value: new THREE.Color(lawnHex) },
    uWood: { value: new THREE.Color(woodHex) },
    uSand: { value: new THREE.Color(0xc2ad86) }, // stabilisé lyonnais (Bellecour, quais)
  };
  const patch = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLandXZ;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLandXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uLand;
uniform vec3 uLandBox;
uniform vec3 uLawn, uWood, uSand;
varying vec2 vLandXZ;
// part pelouse / sous-bois / stabilisé du pixel, relue par render/matieres.js
vec3 landW = vec3(0.0);
#define LAND_W landW
float landHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float landNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(landHash(i), landHash(i + vec2(1.0, 0.0)), f.x), mix(landHash(i + vec2(0.0, 1.0)), landHash(i + 1.0), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 luv = (vLandXZ - uLandBox.xy) / uLandBox.z;
  vec3 lc = texture2D(uLand, luv).rgb;
  float tot = lc.r + lc.g + lc.b;
  if (tot > 0.004 && luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) {
    // grain propre (le grain du sol d'origine est un dallage) : taches de
    // tonte et de piétinement, en coordonnées monde
    float n = landNoise(vLandXZ * 0.21) * 0.6 + landNoise(vLandXZ * 1.3) * 0.4;
    float n2 = landNoise(vLandXZ * 0.045);
    vec3 lawn = uLawn * (0.8 + n * 0.32) * mix(vec3(1.0), vec3(1.08, 1.04, 0.86), n2 * 0.6);
    vec3 wood = uWood * (0.75 + n * 0.45);
    vec3 sand = uSand * (0.88 + landNoise(vLandXZ * 2.7) * 0.18);
    vec3 mixC = (lawn * lc.r + wood * lc.g + sand * lc.b) / max(tot, 1e-3);
    diffuseColor.rgb = mix(diffuseColor.rgb, mixC, clamp(tot, 0.0, 1.0));
    landW = lc / max(tot, 1e-3) * clamp(tot, 0.0, 1.0);
  }
}`);
  };
  const prev = mat.userData.shaderPatch;
  const chained = prev ? (sh) => { prev(sh); patch(sh); } : patch;
  mat.userData.shaderPatch = chained;
  mat.userData.shaderPatchKey = (mat.userData.shaderPatchKey ?? '') + '|verts';
  mat.onBeforeCompile = chained;
  mat.customProgramCacheKey = () => 'terrain' + mat.userData.shaderPatchKey;
  mat.needsUpdate = true;
  return true;
}

// --- Hauteur EXACTE du maillage du sol (triangles du PlaneGeometry) ---------
// Les allées se posent sur ce que l'on voit, pas sur la fonction de hauteur
// (entre deux sommets distants de ~13 m, elles s'écarteraient de 50 cm).
function meshHeightFn(ctx) {
  const geo = ctx.terrainMesh?.geometry;
  const prm = geo?.parameters;
  if (!prm) return (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const pos = geo.attributes.position;
  const nx = prm.widthSegments, nz = prm.heightSegments;
  const W = prm.width, Hd = prm.height;
  const x0 = -W / 2, z0 = -Hd / 2, dx = W / nx, dz = Hd / nz;
  const yAt = (ix, iz) => pos.getY(iz * (nx + 1) + ix);
  return (x, z) => {
    const fx = (x - x0) / dx, fz = (z - z0) / dz;
    const ix = Math.min(nx - 1, Math.max(0, Math.floor(fx))), iz = Math.min(nz - 1, Math.max(0, Math.floor(fz)));
    const u = fx - ix, v = fz - iz;
    // PlaneGeometry : a (ix, iz), b (ix, iz+1), c (ix+1, iz+1), d (ix+1, iz) ;
    // triangles (a, b, d) et (b, c, d)
    const ya = yAt(ix, iz), yb = yAt(ix, iz + 1), yc = yAt(ix + 1, iz + 1), yd = yAt(ix + 1, iz);
    if (u + v <= 1) return ya + (yd - ya) * u + (yb - ya) * v;
    return yc + (yb - yc) * (1 - u) + (yd - yc) * (1 - v);
  };
}

function buildPaths(ctx, paths) {
  const H = meshHeightFn(ctx);
  const pos = [], col = [];
  const base = new THREE.Color(0xb9a37c), c = new THREE.Color();
  for (const pa of paths) {
    const r = ringOf(pa.p);
    if (r.length < 2) continue;
    const hw = Math.max(0.7, (pa.w ?? 2) / 2);
    // points densifiés tous les ~4 m (drapé)
    const pts = [];
    for (let i = 0; i + 1 < r.length; i++) {
      const [x1, z1] = r[i], [x2, z2] = r[i + 1];
      const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / 4));
      for (let k = 0; k < n; k++) pts.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n]);
    }
    pts.push(r[r.length - 1]);
    // teinte un peu différente d'une allée à l'autre (stabilisé, gravier)
    const hh = Math.abs(Math.sin(r[0][0] * 12.99 + r[0][1] * 78.23) * 43758.5) % 1;
    c.copy(base).offsetHSL(0, -0.05 + hh * 0.08, -0.04 + hh * 0.07);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 0.05) continue;
      const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
      const px = -uz * hw, pz = ux * hw;
      const y1 = H(x1, z1), y2 = H(x2, z2);
      if (y1 < -0.4 || y2 < -0.4) continue; // pas dans le lit des fleuves
      // rallonge d'une demi-largeur : pas de trou aux coudes
      const ax = x1 - ux * hw * 0.5, az = z1 - uz * hw * 0.5;
      const bx = x2 + ux * hw * 0.5, bz = z2 + uz * hw * 0.5;
      const o = 0.07;
      const qa = [ax + px, H(ax + px, az + pz) + o, az + pz], qb = [ax - px, H(ax - px, az - pz) + o, az - pz];
      const qc = [bx - px, H(bx - px, bz - pz) + o, bz - pz], qd = [bx + px, H(bx + px, bz + pz) + o, bz + pz];
      pos.push(...qa, ...qb, ...qc, ...qa, ...qc, ...qd);
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'allees-parcs';
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  return mesh;
}

// --- Arbres des parcs et des bois -------------------------------------------
function planTrees(ctx, data, greens, paths) {
  const rnd = makeRand(9093);
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  // allées : grille de segments (cellules de 20 m)
  const C = 20, pg = new Map();
  for (const pa of paths) {
    const r = ringOf(pa.p);
    for (let i = 0; i + 1 < r.length; i++) {
      const s = [r[i][0], r[i][1], r[i + 1][0], r[i + 1][1], (pa.w ?? 2) / 2 + 2];
      for (let x = Math.floor(Math.min(s[0], s[2]) / C); x <= Math.floor(Math.max(s[0], s[2]) / C); x++) {
        for (let z = Math.floor(Math.min(s[1], s[3]) / C); z <= Math.floor(Math.max(s[1], s[3]) / C); z++) {
          const k = x + ',' + z;
          if (!pg.has(k)) pg.set(k, []);
          pg.get(k).push(s);
        }
      }
    }
  }
  const onPath = (x, z) => {
    for (const s of pg.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
      if (Math.hypot(s[0] + ex * t - x, s[1] + ez * t - z) < s[4]) return true;
    }
    return false;
  };
  const bare = greens.filter((g) => g.k === 'p' || g.k === 'j').map((g) => {
    const r = ringOf(g.p);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { r, x0, x1, z0, z1 };
  });
  const onBare = (x, z) => bare.some((b) => x > b.x0 - 2 && x < b.x1 + 2 && z > b.z0 - 2 && z < b.z1 + 2 && inRing(b.r, x, z));
  const plans = Object.values(ctx.placePlans ?? {});
  const B = ctx.bellecourRect;
  // panorama de l'esplanade de Fourvière : rien devant le belvédère (les
  // jardins de la pente sont des espaces verts OSM, 11/12/2026)
  const BV = ctx.belvedere;
  const inView = (x, z) => BV && x > BV.x - 12 && x < BV.x + 170 && z > BV.z0 - 40 && z < BV.z1 + 40;
  const cand = [];
  // densité (m² par arbre) : parc 520, cimetière 700, jardins ouvriers 1000,
  // bois 130 en plaine (moitié moins sur les collines, déjà boisées par les balmes)
  for (const g of greens) {
    const per = g.k === 'g' ? 520 : g.k === 'c' ? 700 : g.k === 'a' ? 1000 : g.k === 'w' ? 130 : 0;
    if (!per) continue;
    const r = ringOf(g.p);
    const A = ringArea(r);
    if (A < 150) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const n = Math.round(A / per);
    for (let i = 0, tries = 0; i < n && tries < n * 3; tries++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), sc = 0.8 + rnd() * 0.55;
      if (!inRing(r, x, z)) continue;
      i++;
      const h = H(x, z);
      if (g.k === 'w' && h > 4 && rnd() > 0.55) continue; // collines : les balmes y plantent déjà
      cand.push([x, z, sc, h]);
    }
  }
  const onRoad = ctx.__greensRoadTest;
  const out = [];
  for (const t of cand) {
    const [x, z, , h] = t;
    if (h < -0.4 || ctx.waterMask?.isWater(x, z)) continue;
    if (onPath(x, z) || onBare(x, z) || onRoad?.(x, z) || ctx.onTram?.(x, z) || inView(x, z)) continue;
    if (ctx.reservedAt?.(x, z) || ctx.pentesCovers?.(x, z) || ctx.theatre?.covers(x, z)) continue;
    if (B && x > B.minX - 4 && x < B.maxX + 4 && z > B.minZ - 4 && z < B.maxZ + 4) continue;
    if (plans.some((p) => p.has?.(x, z))) continue; // places habillées : leurs propres platanes
    let hit = false;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, 2) : []) {
      if (x > b.minX - 1.5 && x < b.maxX + 1.5 && z > b.minZ - 1.5 && z < b.maxZ + 1.5) { hit = true; break; }
    }
    if (hit) continue;
    out.push([x, z, t[2], Math.max(0, h)]);
  }
  // plafond (perf mobile) : éclairci uniformément (le parc de la Tête d'Or,
  // loin du centre, garde ses arbres), un peu moins dans le cœur de ville
  const CAP = 4600;
  let kept = out;
  if (out.length > CAP) {
    const k = CAP / out.length;
    kept = out.filter(() => rnd() < k);
  }
  ctx.extraTreeSpots = [...(ctx.extraTreeSpots ?? []), ...kept];
  return kept.length;
}

export function buildGreens(ctx, data, { onRoad } = {}) {
  const greens = data.greens ?? [];
  const paths = data.paths ?? [];
  if (!greens.length || !ctx.terrainMesh) return null;
  const bound = ctx.worldBound;
  const tex = paintLandcover(ctx, greens, bound);
  patchTerrain(ctx, tex, bound);
  // pour l'herbe de près (world/grass.js) : carte, allées, rues, sol exact
  ctx.greenLand = { cv: tex.image, N: tex.image.width, bound };
  ctx.greenPaths = paths;
  ctx.greenOnRoad = onRoad;
  ctx.greenHeight = meshHeightFn(ctx);
  ctx.__greensRoadTest = onRoad;
  const allees = buildPaths(ctx, paths);
  const arbres = planTrees(ctx, data, greens, paths);
  delete ctx.__greensRoadTest;
  ctx.greensStats = { espaces: greens.length, allees: paths.length, arbres, trianglesAllees: allees ? allees.geometry.attributes.position.count / 3 : 0 };
  return ctx.greensStats;
}
