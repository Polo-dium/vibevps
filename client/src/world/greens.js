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
import { MAP } from './mapScale.js';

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

// CHARGEMENT (17/12/2026) : un grand polygone (Tête d'Or : des milliers de
// sommets) est testé pour chaque arbre candidat. Ses côtés sont rangés par
// bande de z une fois (cache) ; le test ne lit que ceux de la bande du point,
// avec EXACTEMENT le même calcul (parité des croisements) — même résultat.
const ringIdx = new WeakMap();
function ringIndex(r) {
  let ix = ringIdx.get(r);
  if (ix) return ix;
  const n = r.length, X = new Float64Array(n), Z = new Float64Array(n);
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { X[i] = r[i][0]; Z[i] = r[i][1]; z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const B = Math.max(1, Math.min(512, n >> 1)), k = B / Math.max(1e-9, z1 - z0);
  const bin = (z) => Math.min(B - 1, Math.max(0, Math.floor((z - z0) * k)));
  const cnt = new Int32Array(B + 1);
  for (let i = 0, j = n - 1; i < n; j = i++) for (let b = bin(Math.min(Z[i], Z[j])); b <= bin(Math.max(Z[i], Z[j])); b++) cnt[b + 1]++;
  for (let b = 0; b < B; b++) cnt[b + 1] += cnt[b];
  const fill = cnt.slice(0, B), E = new Int32Array(cnt[B]);
  for (let i = 0, j = n - 1; i < n; j = i++) for (let b = bin(Math.min(Z[i], Z[j])); b <= bin(Math.max(Z[i], Z[j])); b++) E[fill[b]++] = i;
  ix = { X, Z, z0, z1, bin, cnt, E, n };
  ringIdx.set(r, ix);
  return ix;
}
function inRing(r, x, z) {
  if (r.length < 24) {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, zi] = r[i], [xj, zj] = r[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }
  const { X, Z, z0, z1, bin, cnt, E, n } = ringIndex(r);
  if (!(z >= z0 && z <= z1)) return false; // hors de la bande : aucun croisement
  let inside = false;
  const b = bin(z);
  for (let e = cnt[b]; e < cnt[b + 1]; e++) {
    const i = E[e], j = i === 0 ? n - 1 : i - 1;
    const xi = X[i], zi = Z[i], xj = X[j], zj = Z[j];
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
  // îles des lacs (cityReal.js carveLakeIslands) : pelouse sous les espaces
  // verts qui y sont posés
  const il = ctx.ilesLac;
  if (il?.cells?.length) {
    g.fillStyle = 'rgb(255,0,0)';
    const half = (il.res / 2 + 1) * s;
    for (let i = 0; i < il.cells.length; i += 2) g.fillRect((il.cells[i] + bound) * s - half, (il.cells[i + 1] + bound) * s - half, half * 2, half * 2);
  }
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
  const woodHex = season === 'hiver' ? 0x575238 : season === 'automne' ? 0x56492f : 0x35492b;
  const U = {
    uLand: { value: tex },
    uLandBox: { value: new THREE.Vector3(-bound, -bound, bound * 2) },
    uLawn: { value: new THREE.Color(lawnHex) },
    uWood: { value: new THREE.Color(woodHex) },
    uSand: { value: new THREE.Color(0xc2ad86) }, // stabilisé lyonnais (Bellecour, quais)
    // canopée vue de loin (paintCanopy, posée après la plantation)
    uCanopy: { value: canopyVide() },
    uCanD: { value: new THREE.Color({ hiver: 0x7a6e66, automne: 0x8a6a3a, printemps: 0x587c3a, ete: 0x4d6c34 }[season]) },
    uCanE: { value: new THREE.Color(0x2e4a35) },
    // FORÊTS (17/12/2026) : part « bois » de chaque pixel (bois OSM, balmes,
    // parcs boisés), cuite par paintCanopy → sol forestier et canopée continue
    uIvy: { value: new THREE.Color(0x26381c) },
    uIvyK: { value: season === 'hiver' ? 0.62 : 0.4 },
  };
  ctx.__canopyU = U;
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
uniform sampler2D uCanopy;
uniform vec3 uCanD, uCanE;
uniform vec3 uIvy;
uniform float uIvyK;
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
  // SOL FORESTIER (17/12/2026) : les balmes de Fourvière et de la
  // Croix-Rousse sortaient en terre brune unie entre des arbres espacés —
  // litière marbrée, tapis de LIERRE (vert sombre toute l'année, c'est lui
  // qui fait le sous-bois lyonnais l'hiver), sol assombri sous les houppiers ;
  // la photo de sous-bois (render/matieres.js) suit landW.y
  float fo = 0.0;
  if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) fo = texture2D(uCanopy, luv).b;
  if (fo > 0.02) {
    float fw = smoothstep(0.04, 0.55, fo) * (1.0 - landW.x) * (1.0 - landW.z);
    float f1 = landNoise(vLandXZ * 0.33), f2 = landNoise(vLandXZ * 1.6), f3 = landNoise(vLandXZ * 0.07);
    vec3 lit = uWood * (0.7 + f2 * 0.42) * mix(vec3(1.0), vec3(1.14, 0.96, 0.78), f3);
    float ivy = smoothstep(0.46, 0.6, f1 * 0.62 + f2 * 0.28 + (f3 - 0.5) * 0.5);
    vec3 sol = mix(lit, uIvy * (0.72 + f2 * 0.55), ivy * uIvyK) * (1.0 - 0.16 * fw);
    diffuseColor.rgb = mix(diffuseColor.rgb, sol, fw);
    landW = vec3(landW.x, max(landW.y, fw), landW.z);
  }
  // CANOPÉE VUE DE LOIN (16/12/2026) : au-delà de ~110 m les arbres ne sont
  // plus que deux panneaux croisés (presque invisibles d'en haut, et l'hiver
  // leurs rameaux s'évaporent) — le sol des bois sortait en grands aplats de
  // litière brune. La couverture des houppiers (carte cuite à la plantation,
  // R feuillus, G persistants) est peinte sur le sol, en houppiers ronds
  // (bruit à l'échelle d'une couronne), seulement au loin
  #ifdef USE_FOG
  if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) {
    vec2 cn = texture2D(uCanopy, luv).rg;
    float cf = smoothstep(100.0, 190.0, vFogDepth);
    // bois et balmes : canopée continue au loin, même là où les arbres
    // plantés sont épars (plafond des instances)
    float fl = smoothstep(0.08, 0.6, fo) * (1.0 - landW.x) * 0.8;
    cn = max(cn, vec2(0.46, 0.54) * fl);
    float cov = cn.r + cn.g;
    // dans les bois, la canopée peinte commence plus près (le sous-bois en
    // volume couvre le sol jusqu'à ~60 m)
    cf = max(cf, smoothstep(50.0, 120.0, vFogDepth) * fl * 1.25);
    if (cov * cf > 0.003) {
      float cr = landNoise(vLandXZ * 0.31) * 0.65 + landNoise(vLandXZ * 0.9) * 0.35;
      float vis = smoothstep(0.42, 0.72, cr * 0.55 + cov * 0.62);
      vec3 cc = (uCanD * cn.r + uCanE * cn.g) / max(cov, 1e-3);
      cc *= 0.62 + cr * 0.62;
      diffuseColor.rgb = mix(diffuseColor.rgb, cc, vis * cf * min(1.0, cov * 1.25));
    }
  }
  #endif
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

function canopyVide() {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
}

// Carte de couverture des houppiers (R feuillus, G persistants), 1024 px
// sur toute la carte (~7 m par pixel) : chaque arbre dépose l'aire de sa
// couronne dans sa case, couverture = 1 − exp(−aire / aire du pixel), flou
// léger. Appelée par buildGreenery une fois les arbres placés.
export function paintCanopy(ctx, spots, ever) {
  const U = ctx.__canopyU;
  if (!U || !spots?.length) return 0;
  const N = 1024, bound = ctx.worldBound, size = bound * 2, px = size / N;
  const acc = new Float32Array(N * N * 2);
  spots.forEach((t, i) => {
    const [x, z] = t, s = t.sx ?? t[2] ?? 1; // arbres du LiDAR : couronne relevée
    const c = Math.floor(((x + bound) / size) * N), r = Math.floor(((z + bound) / size) * N);
    if (c < 0 || r < 0 || c >= N || r >= N) return;
    const rad = (ever[i] ? 2.4 : 2.9) * s;
    acc[(r * N + c) * 2 + (ever[i] ? 1 : 0)] += Math.PI * rad * rad;
  });
  // flou léger par dispersion (seules les cases plantées sont parcourues)
  const blur = new Float32Array(N * N * 2), pa = px * px, out = new Uint8Array(N * N * 2);
  for (let k = 0; k < N * N * 2; k++) {
    const v = acc[k];
    if (!v) continue;
    const ch = k & 1, cell = k >> 1, c = cell % N, r = (cell - c) / N;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
      blur[(rr * N + cc) * 2 + ch] += v * (dr || dc ? (dr && dc ? 0.06 : 0.12) : 0.28);
    }
  }
  for (let k = 0; k < N * N * 2; k++) if (blur[k]) out[k] = Math.round(255 * (1 - Math.exp(-blur[k] / pa * 1.1)));
  // UNE texture pour la canopée (R, G) ET la carte des forêts (B) — 21/12/2026 :
  // le sol comptait 17 textures au palier Élevé, les GPU à 16 unités (iPad)
  // perdaient la dernière : carte d'occupation illisible, sol en aplats
  const fo = foretMap(ctx, N);
  const rgba = new Uint8Array(N * N * 4);
  for (let k = 0; k < N * N; k++) {
    rgba[k * 4] = out[k * 2]; rgba[k * 4 + 1] = out[k * 2 + 1]; rgba[k * 4 + 2] = fo ? fo[k] : 0; rgba[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(rgba, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  U.uCanopy.value = t;
  delete ctx.__canopyU;
  return spots.length;
}

// --- Carte des FORÊTS (17/12/2026, « les jardins et les forêts », Polo) -----
// Part « bois » de chaque pixel (~7 m) : bois OSM (canal G de la carte
// d'occupation), parcs boisés (ctx.parkRects : Rosaire) et BALMES — pentes
// fortes des collines (> ~22 %) — moins le bâti et les rues (grille
// d'occupation des jardins, ctx.occAt) ; les jardins clos et les places n'en
// gardent qu'un tiers. Sert au shader du sol (litière, lierre, canopée
// continue au loin) et au sous-bois en volume (world/sousbois.js,
// ctx.foretAt). Aucun rand() : la carte ne dépend que des données.
function foretMap(ctx, N) {
  const t0 = performance.now();
  const bound = ctx.worldBound, size = bound * 2, px = size / N;
  const H = meshHeightFn(ctx);
  // bois OSM : canal G pur de la carte d'occupation, ramenée à N
  let woods = null;
  const land = ctx.greenLand;
  if (land?.cv && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const g = c.getContext('2d');
    g.drawImage(land.cv, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data;
    woods = new Uint8Array(N * N);
    for (let i = 0; i < woods.length; i++) woods[i] = d[i * 4 + 1] > 120 && d[i * 4] < 90 ? d[i * 4 + 1] : 0;
  }
  const KH = MAP.kh;
  const parks = ctx.parkRects ?? [];
  const occ = ctx.occAt;
  const plans = Object.values(ctx.placePlans ?? {});
  const raw = new Float32Array(N * N);
  let n = 0;
  for (let r = 0; r < N; r++) {
    const z = -bound + (r + 0.5) * px;
    for (let c = 0; c < N; c++) {
      const x = -bound + (c + 0.5) * px, i = r * N + c;
      let f = woods ? woods[i] / 255 : 0;
      if (parks.some((p) => x > p.minX && x < p.maxX && z > p.minZ && z < p.maxZ)) f = 1;
      const h = H(x, z);
      if (h < -0.3) continue; // lit des fleuves
      if (h > 2.5 * KH) {
        const sl = Math.hypot(H(x + 5, z) - H(x - 5, z), H(x, z + 5) - H(x, z - 5)) / 10;
        const t = Math.min(1, Math.max(0, (sl - 0.16) / 0.18));
        f = Math.max(f, t * t * (3 - 2 * t));
      }
      if (f <= 0) continue;
      if (occ) {
        let bati = 0, rue = 0;
        for (const dx of [-0.33, 0, 0.33]) for (const dz of [-0.33, 0, 0.33]) {
          const o = occ(x + dx * px, z + dz * px);
          if (o === 1) bati++; else if (o === 2) rue++;
        }
        f *= Math.max(0, 1 - bati * 0.2 - rue * 0.1);
      }
      if (ctx.gardenAt?.(x, z)) f *= 0.35;
      if (ctx.theatre?.covers(x, z) || ctx.pentesCovers?.(x, z)) f = 0;
      else if (plans.some((p) => p.has?.(x, z))) f *= 0.3;
      if (f > 0) { raw[i] = Math.min(1, f * 1.35); n++; }
    }
  }
  if (!n) return null;
  // flou léger (bords doux, ivresse du pixel)
  const out = new Uint8Array(N * N);
  for (let r = 1; r < N - 1; r++) {
    for (let c = 1; c < N - 1; c++) {
      const i = r * N + c;
      const v = raw[i] * 0.4 + (raw[i - 1] + raw[i + 1] + raw[i - N] + raw[i + N]) * 0.1 +
        (raw[i - N - 1] + raw[i - N + 1] + raw[i + N - 1] + raw[i + N + 1]) * 0.05;
      if (v > 0.004) out[i] = Math.round(Math.min(1, v) * 255);
    }
  }
  // lecture côté JS (sous-bois en volume), bilinéaire
  ctx.foretAt = (x, z) => {
    const fx = (x + bound) / px - 0.5, fz = (z + bound) / px - 0.5;
    const c = Math.floor(fx), r = Math.floor(fz);
    if (c < 0 || r < 0 || c >= N - 1 || r >= N - 1) return 0;
    const u = fx - c, v = fz - r, i = r * N + c;
    return ((out[i] * (1 - u) + out[i + 1] * u) * (1 - v) + (out[i + N] * (1 - u) + out[i + N + 1] * u) * v) / 255;
  };
  ctx.foretStats = { pixels: n, ha: Math.round((n * px * px) / 10000), ms: Math.round(performance.now() - t0) };
  return out;
}

// --- Hauteur EXACTE du maillage du sol (triangles du PlaneGeometry) ---------
// Les allées se posent sur ce que l'on voit, pas sur la fonction de hauteur
// (entre deux sommets distants de ~13 m, elles s'écarteraient de 50 cm).
export function meshHeightFn(ctx) {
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
    let u = fx - ix, v = fz - iz;
    const quai = geo.userData.quai?.lire(iz * nx + ix, u, v); // case coupée au muret (solQuai.js)
    if (quai != null) return quai;
    // case redécoupée (colline de Fourvière, colline.js affinerSol)
    const fin = geo.userData.fin, b0 = fin?.cases.get(iz * nx + ix);
    if (b0 !== undefined) {
      const K = fin.pas.get(iz * nx + ix), i = Math.min(K - 1, Math.max(0, Math.floor(u * K))), j = Math.min(K - 1, Math.max(0, Math.floor(v * K)));
      u = u * K - i; v = v * K - j;
      const q = b0 + j * (K + 1) + i, a = pos.getY(q), d = pos.getY(q + 1), b = pos.getY(q + K + 1), c = pos.getY(q + K + 2);
      return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
    }
    // PlaneGeometry : a (ix, iz), b (ix, iz+1), c (ix+1, iz+1), d (ix+1, iz) ;
    // triangles (a, b, d) et (b, c, d)
    const ya = yAt(ix, iz), yb = yAt(ix, iz + 1), yc = yAt(ix + 1, iz + 1), yd = yAt(ix + 1, iz);
    if (u + v <= 1) return ya + (yd - ya) * u + (yb - ya) * v;
    return yc + (yb - yc) * (1 - u) + (yd - yc) * (1 - v);
  };
}

const _terre = new THREE.Color(0x5e5546);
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
    // sentier des collines (sous les arbres) : terre battue sombre — le stabilisé clair des
    // parcs de plaine y traçait des traits blancs dans le bois vu d'en haut (21/12/2026)
    {
      const m = r[r.length >> 1], th = ctx.terrainHeight;
      if (th && Math.max(th(r[0][0], r[0][1]), th(m[0], m[1])) > 8) c.lerp(_terre, 0.6);
    }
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
  const grands = []; // parcs paysagers (plantés à part, voir landscapePark)
  // densité (m² par arbre) : parc 520, cimetière 700, jardins ouvriers 1000,
  // bois 130 en plaine (moitié moins sur les collines, déjà boisées par les balmes)
  for (const g of greens) {
    const per = g.k === 'g' ? 520 : g.k === 'c' ? 700 : g.k === 'a' ? 1000 : g.k === 'w' ? 130 : 0;
    if (!per) continue;
    const r = ringOf(g.p);
    const A = ringArea(r);
    if (A < 150) continue;
    // grand parc (Tête d'Or…) : les tirages de rnd() restent faits à
    // l'identique (les autres espaces verts ne bougent pas), ses arbres
    // viennent de la composition paysagère
    const grand = g.k === 'g' && A > GRAND_PARC;
    if (grand) grands.push(r);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const n = Math.round(A / per);
    for (let i = 0, tries = 0; i < n && tries < n * 3; tries++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), sc = 0.8 + rnd() * 0.55;
      if (!inRing(r, x, z)) continue;
      i++;
      const h = H(x, z);
      if (g.k === 'w' && h > 4 && rnd() > 0.55) continue; // collines : les balmes y plantent déjà
      if (!grand) cand.push([x, z, sc, h]);
    }
  }
  const onRoad = ctx.__greensRoadTest;
  const libre = (x, z, h) => {
    if (h < -0.4 || ctx.waterMask?.isWater(x, z)) return false;
    if (onPath(x, z) || onBare(x, z) || onRoad?.(x, z) || ctx.onTram?.(x, z) || inView(x, z)) return false;
    if (ctx.reservedAt?.(x, z) || ctx.pentesCovers?.(x, z) || ctx.theatre?.covers(x, z)) return false;
    if (B && x > B.minX - 4 && x < B.maxX + 4 && z > B.minZ - 4 && z < B.maxZ + 4) return false;
    if (plans.some((p) => p.has?.(x, z))) return false; // places habillées : leurs propres platanes
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, 2) : []) {
      if (x > b.minX - 1.5 && x < b.maxX + 1.5 && z > b.minZ - 1.5 && z < b.maxZ + 1.5) return false;
    }
    return true;
  };
  const out = [];
  for (const t of cand) {
    const [x, z, , h] = t;
    if (!libre(x, z, h)) continue;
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
  // parcs paysagers : après le plafond (budget à part, ils ne l'éclaircissent pas)
  const bois = greens.filter((g) => g.k === 'w').map((g) => ringOf(g.p));
  const stats = [];
  grands.forEach((r, i) => {
    const t = landscapePark(ctx, r, 7001 + i * 31, libre, H, bois);
    stats.push(t.stats);
    kept.push(...t.arbres);
  });
  ctx.parcsPaysagers = stats;
  ctx.extraTreeSpots = [...(ctx.extraTreeSpots ?? []), ...kept];
  return kept.length;
}

// --- Parcs paysagers (16/12/2026, « faire quelque chose de joli » à la Tête
// d'Or) ----------------------------------------------------------------------
// Un grand parc n'est pas un verger : arbres tirés au hasard partout = pelouse
// piquetée. Composition « à l'anglaise » : lisière boisée le long des grilles,
// bosquets serrés séparés par de grandes prairies ouvertes, quelques arbres
// isolés majestueux au milieu des pelouses, groupes de cèdres (verts l'hiver),
// rives du lac plantées avec des trouées pour la vue. Tout vient de deux
// champs de bruit à graine fixe (hachage entier) : bosquets et clairières ont
// des formes naturelles, aucun Math.random, la séquence rand() partagée ne
// bouge pas. Arbres versés dans ctx.extraTreeSpots ([x, z, échelle, sol,
// persistant]).
export const GRAND_PARC = 150000; // m² (15 ha)
const PAS = 6.5; // maille des candidats (m)
const MAX_PARC = 3200; // arbres au plus par parc (perf mobile)

function hash2(i, j, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
// bruit de valeur lissé (0..1), échelle en mètres
export function parkNoise(x, z, ech, s) {
  const u = x / ech, v = z / ech;
  const i = Math.floor(u), j = Math.floor(v);
  let fu = u - i, fv = v - j;
  fu = fu * fu * (3 - 2 * fu);
  fv = fv * fv * (3 - 2 * fv);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
}
const lisse = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function landscapePark(ctx, r, seed, libre, H, bois) {
  const rnd = makeRand(seed);
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  // distance au bord du parc : segments rangés par cases de 40 m
  const C = 40, seg = new Map();
  for (let i = 0; i < r.length; i++) {
    const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length];
    for (let cx = Math.floor((Math.min(ax, bx) - 45) / C); cx <= Math.floor((Math.max(ax, bx) + 45) / C); cx++)
      for (let cz = Math.floor((Math.min(az, bz) - 45) / C); cz <= Math.floor((Math.max(az, bz) + 45) / C); cz++) {
        const k = cx * 65536 + cz;
        if (!seg.has(k)) seg.set(k, []);
        seg.get(k).push([ax, az, bx, bz]);
      }
  }
  const bord = (x, z) => {
    let d = 45;
    for (const [ax, az, bx, bz] of seg.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) ?? []) {
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z));
    }
    return d;
  };
  // distance à l'eau (lac) : chanfrein sur le masque d'eau, dans l'emprise
  const M = ctx.waterMask;
  let eau = () => Infinity;
  if (M) {
    const { res, bound, n } = M;
    const c0 = Math.max(0, Math.floor((x0 - 40 + bound) / res)), c1 = Math.min(n - 1, Math.floor((x1 + 40 + bound) / res));
    const r0 = Math.max(0, Math.floor((z0 - 40 + bound) / res)), r1 = Math.min(n - 1, Math.floor((z1 + 40 + bound) / res));
    const w = c1 - c0 + 1, h = r1 - r0 + 1, d = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = M.grid[(r0 + j) * n + c0 + i] ? 0 : 1e6;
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
    eau = (x, z) => {
      const i = Math.floor((x + bound) / res) - c0, j = Math.floor((z + bound) / res) - r0;
      if (i < 0 || j < 0 || i >= w || j >= h) return Infinity;
      return d[j * w + i] * res - res * 0.5;
    };
  }
  const dansBois = (x, z) => bois.some((b) => inRing(b, x, z));
  const arbres = [];
  let lisiere = 0, bosquets = 0, isoles = 0, rives = 0, cedres = 0;
  for (let z = z0 + PAS / 2; z < z1; z += PAS) {
    for (let x = x0 + PAS / 2; x < x1; x += PAS) {
      const px = x + (rnd() - 0.5) * PAS * 0.9, pz = z + (rnd() - 0.5) * PAS * 0.9;
      const tire = rnd(), taille = rnd(), sorte = rnd();
      if (!inRing(r, px, pz)) continue;
      const dB = bord(px, pz), dE = eau(px, pz);
      if (dE < 3) continue;
      // bosquets : bruit à deux octaves (masses de 60 à 120 m, bords découpés)
      const nb = parkNoise(px, pz, 95, seed) * 0.72 + parkNoise(px, pz, 28, seed + 1) * 0.28;
      const pBosquet = lisse(0.56, 0.66, nb) * 0.62;
      // lisière : ceinture dense le long des grilles, qui s'efface vers 40 m
      const pLisiere = (1 - lisse(14, 42, dB)) * 0.7 * (0.55 + 0.45 * parkNoise(px, pz, 40, seed + 2));
      // rives du lac : arbres au bord de l'eau, trouées pour la vue
      const vue = parkNoise(px, pz, 55, seed + 3);
      const pRive = (1 - lisse(6, 20, dE)) * lisse(0.38, 0.5, vue) * 0.55;
      // prairie : quelques arbres isolés, à bonne distance de tout
      const pIsole = 0.012;
      // bois du parc (OSM) : déjà plantés par la boucle des bois, trop clair
      // pour une futaie (vu d'en haut, un grand aplat de litière) — on serre
      const pBois = dansBois(px, pz) ? 0.4 : 0;
      const p = Math.max(pBosquet, pLisiere, pRive, pIsole, pBois);
      if (tire >= p) continue;
      const h = H(px, pz);
      // berge en pente du lac (cityReal.js) : le sol y descend sous −0,4 m
      if (!libre(px, pz, dE < 20 ? Math.max(h, 0) : h)) continue;
      const genre = p === pIsole ? 'isole' : p === pRive ? 'rive' : p === pLisiere ? 'lisiere' : 'bosquet';
      // cèdres en groupes (bruit lent) + quelques-uns isolés dans les prairies
      const nc = parkNoise(px, pz, 130, seed + 4);
      const ever = genre === 'isole' ? sorte < 0.45 : genre === 'rive' ? sorte < 0.08 : sorte < lisse(0.55, 0.72, nc) * 0.85 + 0.06;
      // échelles : arbres isolés majestueux, bosquets serrés et hauts
      const sc = genre === 'isole' ? 1.45 + taille * 0.5 : genre === 'rive' ? 0.95 + taille * 0.45 : 0.9 + taille * 0.55;
      arbres.push([px, pz, sc, Math.max(0, h), ever]);
      if (genre === 'isole') isoles++; else if (genre === 'rive') rives++; else if (genre === 'lisiere') lisiere++; else bosquets++;
      if (ever) cedres++;
    }
  }
  // plafond : éclaircir uniformément (sans toucher aux isolés)
  let kept = arbres;
  if (arbres.length > MAX_PARC) {
    const k = (MAX_PARC - isoles) / (arbres.length - isoles);
    kept = arbres.filter((t) => t[2] >= 1.45 || rnd() < k);
  }
  return { arbres: kept, stats: { arbres: kept.length, tires: arbres.length, lisiere, bosquets, isoles, rives, cedres } };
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
