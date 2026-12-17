// SOUS-BOIS EN VOLUME (17/12/2026, « les jardins et les forêts », Polo) :
// vues du jetpack, les balmes de Fourvière ressemblaient à un verger — des
// arbres espacés de 15 m sur une terre brune nue. Une vraie forêt lyonnaise,
// c'est d'abord un sous-étage : houx, lauriers, buis et fusains toujours
// verts, taillis de noisetiers et de cornouillers (nus l'hiver), fougères
// aigles rousses, bois mort couvert de mousse.
//
// Même principe que l'herbe de près (world/grass.js) : rien n'est stocké pour
// toute la ville. Une grille de cases de 2,6 m autour de la caméra ; chaque
// case décide UNE fois (hachage entier, aucun rand()) si elle porte une
// plante, laquelle, sa taille, sa matrice — gardé en cache, recopié dans 4
// InstancedMesh (persistants, taillis, fougères, bois mort) à chaque pas de
// 3 m. Densité = part « bois » de la carte des forêts (ctx.foretAt, cuite
// par greens.js). Hors des rues, allées, voies, eau, jardins clos, colliders.
//
// Les buissons (bushGeometry : la couronne à cartes de feuilles des arbres
// d'été, réduite) servent aussi aux arbustes des jardins (world/jardins.js),
// avec un lobe bosselé au loin (clumpFarGeometry). Tout se rétrécit au bord
// du champ (plus de « pop »).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { currentSeason } from './seasons.js';
import { bareCrownMaterial, treeCrownGeometry, treeFoliageMaterial } from './trees.js';

// petit hachage déterministe d'une case (même forme que grass.js)
function hash2(x, z, k) {
  let h = (x * 374761393 + z * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// --- Géométries --------------------------------------------------------------
// Lobe : icosaèdre subdivisé, bosselé (sinus de la DIRECTION : la position
// partagée de deux faces reçoit le même déplacement, pas de fissure), dessous
// aplati ; couleur = occlusion (sombre au pied, claire au sommet)
function lobe(cx, cy, cz, r, detail, s) {
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute('normal');
  ico.deleteAttribute('uv');
  const g = mergeVertices(ico);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const b = 1 + 0.17 * Math.sin(v.x * 5.1 + s) * Math.sin(v.y * 4.3 + s * 2.1) +
      0.09 * Math.sin(v.z * 9.7 + v.x * 7.1 + s * 3.3);
    v.multiplyScalar(r * b);
    if (v.y < -0.35 * r) v.y = -0.35 * r + (v.y + 0.35 * r) * 0.25;
    p.setXYZ(i, v.x + cx, v.y + cy, v.z + cz);
  }
  return g;
}

function shade(g, y0, y1) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const k = 0.42 + 0.58 * t * t * (3 - 2 * t);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

let bushGeo = null, clumpFar = null;
// buisson feuillu : la couronne à cartes de feuilles des arbres d'été
// (trees.js, ~164 triangles) réduite à ~1,9 × 1,4 m, posée à y = 0 — une
// boule lisse se lisait comme un ballon vert
export function bushGeometry() {
  if (bushGeo) return bushGeo;
  const g = treeCrownGeometry().clone();
  g.scale(0.5, 0.48, 0.5);
  g.translate(0, 0.62, 0);
  return (bushGeo = g);
}
// matériau des buissons : celui des couronnes (cartes en alphaTest, normales
// sphériques), rétréci au bord du champ du sous-bois (uR = 0 : jamais)
// position de la caméra PARTAGÉE (posée par le sous-bois à chaque image) :
// les arbustes des jardins s'effacent aussi quand on les traverse
const CAM = { value: new THREE.Vector3(1e9, 0, 1e9) };
export function bushMaterial(U = null, key = 'buisson') {
  const m = treeFoliageMaterial(0xffffff);
  m.userData.noSeason = true;
  const prev = m.onBeforeCompile;
  const u = U ?? { uCam: CAM, uR: { value: 0 } };
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCam;\nuniform float uR;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
{
  float dc = distance(instanceMatrix[3].xz, uCam.xz);
  // traversée : le buisson s'efface sous les pas (sinon des feuilles d'un
  // mètre devant l'œil) ; bord du champ du sous-bois
  float sk = smoothstep(0.4, 1.6, dc / max(0.6, length(instanceMatrix[0].xyz)));
  if (uR > 0.0) sk *= 1.0 - smoothstep(uR * 0.72, uR, dc);
  transformed *= sk;
}
#endif`);
  };
  m.customProgramCacheKey = () => key + (m.map ? '-cartes' : '-lobes');
  return m;
}
// version lointaine (un lobe détail 0, 20 triangles)
export function clumpFarGeometry() {
  if (clumpFar) return clumpFar;
  const g = lobe(0, 0.48, 0, 0.62, 0, 0.3);
  g.scale(1.1, 0.9, 1.1);
  g.computeVertexNormals();
  shade(g, 0, 1);
  return (clumpFar = g);
}

// fougère : 7 frondes arquées (bande de 3 segments chacune), ~42 triangles
function fernGeometry() {
  const pos = [], col = [], nor = [];
  const N = 7;
  for (let f = 0; f < N; f++) {
    const a = (f / N) * Math.PI * 2 + (f % 2) * 0.3, ca = Math.cos(a), sa = Math.sin(a);
    const L = 0.85 + (f % 3) * 0.1;
    const pts = [];
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const rr = t * L, y = 0.62 * Math.sin(t * Math.PI * 0.82) * (1 - 0.25 * t);
      const w = 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.02;
      pts.push([ca * rr - sa * w, y, sa * rr + ca * w, ca * rr + sa * w, y, sa * rr - ca * w, t]);
    }
    for (let k = 0; k < 3; k++) {
      const A = pts[k], B = pts[k + 1];
      const q = [[A[0], A[1], A[2], A[6]], [A[3], A[4], A[5], A[6]], [B[3], B[4], B[5], B[6]],
        [A[0], A[1], A[2], A[6]], [B[3], B[4], B[5], B[6]], [B[0], B[1], B[2], B[6]]];
      for (const [x, y, z, t] of q) {
        pos.push(x, y, z);
        nor.push(ca * 0.3, 0.95, sa * 0.3); // éclairées comme le sol : pas de faces noires
        const k2 = 0.55 + 0.45 * t;
        col.push(k2, k2, k2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// bois mort : tronc couché (7 pans, 1 m de long sur x), mousse sur le dessus
function logGeometry() {
  const g = new THREE.CylinderGeometry(0.17, 0.22, 1, 7, 1);
  g.rotateZ(Math.PI / 2);
  g.translate(0, 0.16, 0);
  g.deleteAttribute('uv');
  const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const moss = Math.max(0, n.getY(i)) * (Math.abs(n.getX(i)) < 0.5 ? 1 : 0);
    // brun-gris de l'écorce → vert de la mousse (couleurs linéaires)
    col[i * 3] = 0.16 - moss * 0.08; col[i * 3 + 1] = 0.12 + moss * 0.06; col[i * 3 + 2] = 0.09 - moss * 0.05;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// taillis d'hiver : trois cartes croisées de la bande « bouquet » de l'atlas
// des platanes nus (trees.js, mipmaps tramées), recto + verso, 12 triangles
function thicketGeometry() {
  const GUT = 1 / 3 / 8, U0 = 1 / 3 + GUT, U1 = 2 / 3 - GUT;
  const c0 = new THREE.Color(0x4a3a33), c1 = new THREE.Color(0x7a5a4a), c = new THREE.Color();
  const parts = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI + 0.2, sx = Math.cos(a) * 0.55, sz = Math.sin(a) * 0.55;
    const pos = [], uv = [], col = [], nor = [];
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      pos.push((u - 0.5) * 2 * sx, v, (u - 0.5) * 2 * sz);
      uv.push(U0 + u * (U1 - U0), 0.01 + v * 0.98);
      c.copy(c0).lerp(c1, v);
      col.push(c.r, c.g, c.b);
      nor.push(-sz * 0.5, 0.85, sx * 0.5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// --- Matériau des touffes ---------------------------------------------------
// Lambert à couleurs de sommets × couleur d'instance, grain de feuillage en
// coordonnées objet (bouquets de feuilles plus clairs / creux sombres),
// rétrécissement au bord du champ (uR = 0 : pas de bord, jardins)
export function foliageMaterial({ fern = false, U = null, key = 'feuillage' } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: fern ? THREE.DoubleSide : THREE.FrontSide });
  mat.userData.noSeason = true; // les teintes de saison sont posées ici
  const u = U ?? { uCam: { value: new THREE.Vector3() }, uR: { value: 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCam;\nuniform float uR;\nvarying vec3 vSbP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSbP = position * 5.5;
#ifdef USE_INSTANCING
vSbP += instanceMatrix[3].xyz * 1.7;
if (uR > 0.0) transformed *= 1.0 - smoothstep(uR * 0.72, uR, distance(instanceMatrix[3].xz, uCam.xz));
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vSbP;
float sbH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float sbN(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sbH(i), sbH(i + vec3(1, 0, 0)), f.x), mix(sbH(i + vec3(0, 1, 0)), sbH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(sbH(i + vec3(0, 0, 1)), sbH(i + vec3(1, 0, 1)), f.x), mix(sbH(i + vec3(0, 1, 1)), sbH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float lf = sbN(vSbP) * 0.62 + sbN(vSbP * 2.7) * 0.38;
  diffuseColor.rgb *= ${fern ? '0.82 + 0.36 * lf' : '0.62 + 0.62 * lf'};
}`);
    if (fern) {
      // double face sans retourner la normale (frondes noires vues de dessous)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    }
  };
  mat.customProgramCacheKey = () => key + (fern ? '-f' : '');
  return mat;
}

// --- Teintes de la saison (linéaires) -----------------------------------------
// (valeurs LINÉAIRES, × l'occlusion cuite : setHex les aurait passées en
// linéaire une 2e fois — des boules presque noires)
const PERSIST = [[0.085, 0.15, 0.055], [0.1, 0.17, 0.065], [0.12, 0.16, 0.08], [0.07, 0.13, 0.07], [0.13, 0.18, 0.085]]; // houx, laurier, buis, if, fusain
const FERN = { hiver: [0.19, 0.115, 0.07], automne: [0.26, 0.14, 0.06], printemps: [0.16, 0.26, 0.08], ete: [0.12, 0.22, 0.07] };

// --- Le sous-bois ----------------------------------------------------------
export function createSousBois(ctx, { detail = 'moyen' } = {}) {
  if (typeof location !== 'undefined' && /[?&]nosousbois/.test(location.search)) return null;
  if (!ctx.foretAt) return null;
  const R = detail === 'eleve' ? 78 : detail === 'bas' ? 34 : 56;
  const STEP = 2.6;
  const CAP = detail === 'eleve' ? 2400 : detail === 'bas' ? 600 : 1500;
  const season = currentSeason();
  const winter = season === 'hiver';
  const H = ctx.greenHeight ?? ((x, z) => ctx.terrainHeight?.(x, z) ?? 0);

  // allées : segments en grille de 20 m (comme grass.js)
  const C = 20, pg = new Map();
  for (const pa of ctx.greenPaths ?? []) {
    const r = pa.p;
    for (let i = 0; i + 3 < r.length; i += 2) {
      const s = [r[i], r[i + 1], r[i + 2], r[i + 3], (pa.w ?? 2) / 2 + 0.8];
      for (let x = Math.floor(Math.min(s[0], s[2]) / C); x <= Math.floor(Math.max(s[0], s[2]) / C); x++) {
        for (let z = Math.floor(Math.min(s[1], s[3]) / C); z <= Math.floor(Math.max(s[1], s[3]) / C); z++) {
          const k = x * 100003 + z;
          if (!pg.has(k)) pg.set(k, []);
          pg.get(k).push(s);
        }
      }
    }
  }
  const onPath = (x, z) => {
    for (const s of pg.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
      if (Math.hypot(s[0] + ex * t - x, s[1] + ez * t - z) < s[4]) return true;
    }
    return false;
  };
  const F = ctx.ficelle;
  const onFic = (x, z) => {
    if (!F) return false;
    const dx = F.B.x - F.A.x, dz = F.B.z - F.A.z;
    const t = Math.max(-0.1, Math.min(1.1, ((x - F.A.x) * dx + (z - F.A.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(F.A.x + dx * t - x, F.A.z + dz * t - z) < 9;
  };
  const blocked = (x, z) => {
    if (onPath(x, z) || ctx.greenOnRoad?.(x, z) || ctx.onTram?.(x, z) || ctx.waterMask?.isWater(x, z)) return true;
    if (ctx.gardenAt?.(x, z) || ctx.pentesCovers?.(x, z) || ctx.theatre?.covers(x, z) || onFic(x, z)) return true;
    if ((ctx.occAt?.(x, z) ?? 0) !== 0) return true;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, 1.5) : []) {
      if (b.maxY - b.minY > 0.25 && x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6) return true;
    }
    return false;
  };

  const U = { uCam: CAM, uR: { value: R } };
  const clumpMat = foliageMaterial({ U, key: 'sousbois' });
  const fernMat = foliageMaterial({ U, fern: true, key: 'sousbois' });
  const bushMat = bushMaterial(U, 'sousbois-buisson');
  const KINDS = [
    { name: 'sousbois-persistants', geo: bushGeometry(), mat: bushMat, cap: CAP },
    { name: 'sousbois-taillis', geo: winter ? thicketGeometry() : bushGeometry(), mat: winter ? bareCrownMaterial() : bushMat, cap: CAP },
    { name: 'sousbois-fougeres', geo: fernGeometry(), mat: fernMat, cap: CAP },
    { name: 'sousbois-bois-mort', geo: logGeometry(), mat: clumpMat, cap: Math.ceil(CAP / 6) },
  ];
  const meshes = KINDS.map((k) => {
    const im = new THREE.InstancedMesh(k.geo, k.mat, k.cap);
    im.name = k.name;
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    im.userData.noCull = true;
    im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.setColorAt(0, new THREE.Color(1, 1, 1));
    ctx.scene.add(im);
    return im;
  });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tp = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const fernC = new THREE.Color().setRGB(...FERN[season]);
  const cache = new Map();
  const NONE = 0;
  function cell(i, k) {
    const key = i * 1048576 + k;
    let c = cache.get(key);
    if (c !== undefined) return c;
    c = NONE;
    const x = (i + 0.15 + 0.7 * hash2(i, k, 1)) * STEP, z = (k + 0.15 + 0.7 * hash2(i, k, 2)) * STEP;
    const f = ctx.foretAt(x, z);
    if (f > 0.06 && hash2(i, k, 3) < Math.min(0.62, f * 0.72) && !blocked(x, z)) {
      const h4 = hash2(i, k, 4), h5 = hash2(i, k, 5), h6 = hash2(i, k, 6);
      // persistants 40 %, taillis 36 %, fougères 21 %, bois mort 3 %
      const kind = h4 < 0.4 ? 0 : h4 < 0.76 ? 1 : h4 < 0.97 ? 2 : 3;
      let y = H(x, z);
      q.setFromAxisAngle(up, h5 * Math.PI * 2);
      if (kind === 0) {
        const s = 0.75 + h6 * 1.0;
        sc.set(s * (0.9 + h5 * 0.4), s * (0.85 + hash2(i, k, 7) * 0.5), s * (1.2 - h5 * 0.3));
        y -= 0.12 * s;
        col.setRGB(...PERSIST[Math.floor(hash2(i, k, 8) * PERSIST.length)]).multiplyScalar(1.15 + h6 * 0.35);
      } else if (kind === 1) {
        if (winter) {
          const s = 1.0 + h6 * 1.2;
          sc.set(s * 1.1, s, s * 1.1);
          // noisetier gris-brun, cornouiller sanguin un peu rouge (un sur six)
          col.setRGB(1, 1, 1).multiplyScalar(0.85 + h5 * 0.3);
          if (hash2(i, k, 9) < 0.16) col.setRGB(1.12, 0.8, 0.74);
        } else {
          const s = 0.9 + h6 * 1.2;
          sc.set(s * 1.1, s * 1.15, s);
          y -= 0.12 * s;
          col.setRGB(0.13, 0.22, 0.07).multiplyScalar(0.9 + h5 * 0.35);
          if (season === 'automne') col.lerp(new THREE.Color(0.32, 0.17, 0.04), h6);
        }
      } else if (kind === 2) {
        const s = 0.55 + h6 * 0.5;
        sc.set(s, s * (0.8 + h5 * 0.4), s);
        col.copy(fernC).multiplyScalar(0.8 + h5 * 0.4);
      } else {
        const L = 2.2 + h6 * 2.4;
        sc.set(L, 0.8 + h5 * 0.5, 0.8 + h5 * 0.5);
        y -= 0.05;
        col.setRGB(1, 1, 1);
      }
      tp.set(x, y, z);
      m4.compose(tp, q, sc);
      c = { t: kind, m: Float32Array.from(m4.elements), r: col.r, g: col.g, b: col.b };
    }
    if (cache.size > 90000) cache.clear();
    cache.set(key, c);
    return c;
  }

  let lastX = Infinity, lastZ = Infinity, lastMs = 0;
  const counts = [0, 0, 0, 0];
  function rebuild(px, pz) {
    const tb = performance.now();
    lastX = px; lastZ = pz;
    counts.fill(0);
    const i0 = Math.floor((px - R) / STEP), i1 = Math.floor((px + R) / STEP);
    const k0 = Math.floor((pz - R) / STEP), k1 = Math.floor((pz + R) / STEP);
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const cx = (i + 0.5) * STEP - px, cz = (k + 0.5) * STEP - pz;
        if (cx * cx + cz * cz > R * R) continue;
        const c = cell(i, k);
        if (c === NONE) continue;
        const im = meshes[c.t];
        const n = counts[c.t];
        if (n >= KINDS[c.t].cap) continue;
        im.instanceMatrix.array.set(c.m, n * 16);
        const ca = im.instanceColor.array;
        ca[n * 3] = c.r; ca[n * 3 + 1] = c.g; ca[n * 3 + 2] = c.b;
        counts[c.t] = n + 1;
      }
    }
    meshes.forEach((im, t) => {
      im.count = counts[t];
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
    });
    lastMs = performance.now() - tb;
  }

  const api = {
    meshes,
    get counts() { return counts.slice(); },
    get ms() { return lastMs; },
    update(pos) {
      U.uCam.value.copy(pos);
      // en hauteur (avion, jetpack) : le sol peint suffit ; arène, poches
      const hidden = pos.y - Math.max(0, ctx.terrainHeight?.(pos.x, pos.z) ?? 0) > 45 || ctx.inHiFi || ctx.inPocket?.(pos.x, pos.z);
      for (const im of meshes) im.visible = !hidden;
      if (hidden) return;
      if (Math.hypot(pos.x - lastX, pos.z - lastZ) > 3) rebuild(pos.x, pos.z);
    },
    rebuild,
  };
  ctx.sousBois = api;
  return api;
}
