import * as THREE from 'three';
import { ROTOR, ROTOR_PARS, ROTOR_PLIE } from '../render/ventRotor.js';

// HERBE DE PRÈS (14/12/2026, « l'effet waouh en se déplaçant ») : de vrais
// brins en relief sur les pelouses, autour du joueur seulement — touffes de
// 6 brins en TRIANGLES pleins (aucune transparence : pas de surcoût de
// remplissage), UN InstancedMesh replacé quand on a marché de 2,5 m, fondu
// en bord de champ (les brins rapetissent jusqu'à disparaître) et balancés
// par le vent dans le vertex shader. Normales vers le ciel : les brins
// s'éclairent comme le gazon dessous et s'y fondent.
// Où : pelouses-maillages (Bellecour, places — triangles relevés en
// coordonnées monde AVANT le découpage en tuiles) et pelouses des parcs
// (carte d'occupation de greens.js, hors allées, rues, tram, eau, bâti).
// Paliers Moyen (14 m) et Élevé (22 m) ; rien au palier Bas ; `?noherbe`.

const BLADES = 6;

function tuftGeometry() {
  const pos = [], col = [], nor = [];
  for (let i = 0; i < BLADES; i++) {
    const a = (i / BLADES) * Math.PI * 2 + (i % 2) * 0.4;
    const r = 0.035 + (i % 3) * 0.02; // pied du brin, un peu écarté du centre
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const w = 0.012 + (i % 2) * 0.006;
    const tx = -Math.sin(a) * w, tz = Math.cos(a) * w;
    const lean = 0.035 + (i % 3) * 0.015; // pointe penchée vers l'extérieur
    const h = 0.75 + (i % 4) * 0.12; // hauteur relative (× échelle d'instance)
    pos.push(cx - tx, 0, cz - tz, cx + tx, 0, cz + tz, cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean);
    // pied sombre (ombre du gazon), pointe claire et un peu paille
    col.push(0.42, 0.45, 0.38, 0.42, 0.45, 0.38, 1.3, 1.26, 0.92);
    // normale entre le ciel et la face du brin : il accroche un peu la
    // lumière sans trancher sur le gazon dessous
    const fx = Math.cos(a) * 0.45, fz = Math.sin(a) * 0.45, l = Math.hypot(fx, 1, fz);
    for (let k = 0; k < 3; k++) nor.push(fx / l, 1 / l, fz / l);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// petit hachage déterministe d'une cellule
function hash2(x, z, k) {
  let h = (x * 374761393 + z * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function buildGrass(ctx, scene, { detail = 'moyen', lawnMeshes = [], skipMeshes = [] } = {}) {
  if (detail === 'bas' || /[?&]noherbe/.test(location.search)) return null;
  const R = detail === 'eleve' ? 22 : 14;
  const STEP = detail === 'eleve' ? 0.3 : 0.36;
  const MAX = Math.ceil((Math.PI * R * R) / (STEP * STEP) * 1.05);

  // --- Pelouses-maillages : triangles monde dans une grille de 4 m --------
  const G = 4, tris = new Map(), skips = new Map();
  const index = (list, into) => { for (const m of list) {
    if (!m?.geometry?.attributes.position) continue;
    m.updateMatrixWorld(true);
    const p = m.geometry.attributes.position, idx = m.geometry.index;
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    // teinte du gazon : la couleur du matériau, sauf s'il est blanc et teint
    // par sa texture (pelouses des places) — on prend alors le vert moyen
    const color = m.material?.map ? 0x5a7d3f : (m.material?.color?.getHex?.() ?? 0x55803f);
    const n = idx ? idx.count : p.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, idx ? idx.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
      const t = [v[0].x, v[0].y, v[0].z, v[1].x, v[1].y, v[1].z, v[2].x, v[2].y, v[2].z, color];
      const x0 = Math.floor(Math.min(t[0], t[3], t[6]) / G), x1 = Math.floor(Math.max(t[0], t[3], t[6]) / G);
      const z0 = Math.floor(Math.min(t[2], t[5], t[8]) / G), z1 = Math.floor(Math.max(t[2], t[5], t[8]) / G);
      if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4000) continue; // (sécurité : triangle géant)
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = x * 100003 + z;
        let l = into.get(key);
        if (!l) into.set(key, (l = []));
        l.push(t);
      }
    }
  } };
  index(lawnMeshes, tris);
  index(skipMeshes, skips); // allées posées PAR-DESSUS la pelouse
  // hauteur et teinte du gazon-maillage sous (x, z), ou null
  const onLawnMesh = (x, z, map = tris) => {
    const l = map.get(Math.floor(x / G) * 100003 + Math.floor(z / G));
    if (!l) return null;
    for (const t of l) {
      const d = (t[5] - t[8]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[2] - t[8]);
      if (Math.abs(d) < 1e-9) continue;
      const a = ((t[5] - t[8]) * (x - t[6]) + (t[6] - t[3]) * (z - t[8])) / d;
      const b = ((t[8] - t[2]) * (x - t[6]) + (t[0] - t[6]) * (z - t[8])) / d;
      const c = 1 - a - b;
      if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue;
      return [a * t[1] + b * t[4] + c * t[7], t[9]];
    }
    return null;
  };

  // --- Pelouses des parcs (carte d'occupation de greens.js) ---------------
  const land = ctx.greenLand;
  let landR = null;
  if (land) {
    const d = land.cv.getContext('2d').getImageData(0, 0, land.N, land.N).data;
    landR = new Uint8Array(land.N * land.N);
    for (let i = 0; i < landR.length; i++) landR[i] = d[i * 4] > 200 && d[i * 4 + 1] < 60 ? 1 : 0; // pelouse pure
  }
  const onLand = (x, z) => {
    if (!landR) return false;
    const s = land.N / (land.bound * 2);
    const X = Math.floor((x + land.bound) * s), Y = Math.floor((z + land.bound) * s);
    if (X < 0 || Y < 0 || X >= land.N || Y >= land.N) return false;
    return landR[Y * land.N + X] === 1;
  };
  // allées des parcs : segments en grille de 20 m
  const C = 20, pg = new Map();
  for (const pa of ctx.greenPaths ?? []) {
    const r = pa.p;
    for (let i = 0; i + 3 < r.length; i += 2) {
      const s = [r[i], r[i + 1], r[i + 2], r[i + 3], (pa.w ?? 2) / 2 + 0.3];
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
  const blocked = (x, z) => {
    if (onPath(x, z) || ctx.pisteVtt?.sur(x, z, 0.3) || ctx.greenOnRoad?.(x, z) || ctx.onTram?.(x, z) || ctx.waterMask?.isWater(x, z)) return true;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, 1) : []) {
      if (b.maxY - b.minY > 0.25 && x > b.minX - 0.2 && x < b.maxX + 0.2 && z > b.minZ - 0.2 && z < b.maxZ + 0.2) return true;
    }
    return false;
  };
  const landHex = ctx.greenLawnHex ?? 0x5a8240;
  const landH = ctx.greenHeight ?? ((x, z) => ctx.terrainHeight?.(x, z) ?? 0);

  // --- Le champ -------------------------------------------------------------
  const U = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uR: { value: R } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.userData.noSeason = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, ROTOR);
    // double face SANS retourner la normale des faces arrière (elle
    // pointerait vers le sol : brins noirs)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uR;\nuniform vec3 uCam;' + ROTOR_PARS)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec3 ip = instanceMatrix[3].xyz;
  float d = distance(ip.xz, uCam.xz);
  float fade = 1.0 - smoothstep(uR * 0.55, uR, d); // bord du champ : le brin rapetisse
  float hh = transformed.y;
  transformed.y *= fade;
  // vent : rafales qui parcourent le gazon, la pointe seule bouge
  float w = sin(uTime * 1.9 + ip.x * 0.35 + ip.z * 0.22) * 0.6 + sin(uTime * 3.1 + ip.x * 1.3 - ip.z * 0.9) * 0.4;
  transformed.xz += vec2(0.8, 0.5) * w * 0.22 * hh * hh;
}` + ROTOR_PLIE(0.13, 'clamp(hh, 0.0, 1.0)').replace('#ifdef USE_INSTANCING', '#ifdef USE_INSTANCING\nfloat hh = position.y;'));
  };
  mat.customProgramCacheKey = () => 'herbe-pres';
  const geo = tuftGeometry();
  const im = new THREE.InstancedMesh(geo, mat, MAX);
  im.name = 'herbe-pres';
  im.frustumCulled = false;
  im.castShadow = false;
  im.receiveShadow = true;
  im.userData.noCull = true;
  im.count = 0;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(im);
  const mArr = im.instanceMatrix.array, cArr = im.instanceColor.array;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tp = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), cTmp = new THREE.Color();
  let lastX = Infinity, lastZ = Infinity;
  let lastMs = 0;
  // décision par case, gardée : en marchant, seules les cases du bord du
  // champ sont testées (12 ms → ~2 ms dans un parc)
  const cache = new Map();
  const NONE = 0;
  function cell(i, k) {
    const key = i * 1048576 + k;
    let c = cache.get(key);
    if (c !== undefined) return c;
    const x = (i + hash2(i, k, 1)) * STEP, z = (k + hash2(i, k, 2)) * STEP;
    let y, hex, tall;
    if (onLawnMesh(x, z, skips)) c = NONE;
    else {
      const lm = onLawnMesh(x, z);
      if (lm) { [y, hex] = lm; tall = 0.09; }
      else if (onLand(x, z) && !blocked(x, z)) { y = landH(x, z); hex = landHex; tall = 0.12; }
      if (y === undefined) c = NONE;
      else {
        // matrice et teinte calculées UNE fois pour la case
        const h3 = hash2(i, k, 3);
        q.setFromAxisAngle(up, h3 * Math.PI * 2);
        const sy = tall * (0.75 + 0.6 * hash2(i, k, 4));
        sc.set(0.8 + 0.5 * h3, sy, 0.8 + 0.5 * h3);
        tp.set(x, y + 0.01, z);
        m4.compose(tp, q, sc);
        cTmp.setHex(hex).multiplyScalar(0.92 + 0.22 * hash2(i, k, 5));
        c = { m: Float32Array.from(m4.elements), r: cTmp.r, g: cTmp.g, b: cTmp.b };
      }
    }
    if (cache.size > 120000) cache.clear();
    cache.set(key, c);
    return c;
  }
  function rebuild(px, pz) {
    const tb = performance.now();
    lastX = px; lastZ = pz;
    let n = 0;
    const i0 = Math.floor((px - R) / STEP), i1 = Math.floor((px + R) / STEP);
    const k0 = Math.floor((pz - R) / STEP), k1 = Math.floor((pz + R) / STEP);
    for (let i = i0; i <= i1 && n < MAX; i++) {
      for (let k = k0; k <= k1 && n < MAX; k++) {
        const cx = (i + 0.5) * STEP - px, cz = (k + 0.5) * STEP - pz;
        if (cx * cx + cz * cz > R * R) continue;
        const c = cell(i, k);
        if (c === NONE) continue;
        mArr.set(c.m, n * 16);
        cArr[n * 3] = c.r; cArr[n * 3 + 1] = c.g; cArr[n * 3 + 2] = c.b;
        n++;
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    lastMs = performance.now() - tb;
  }

  const t0 = performance.now();
  return {
    mesh: im,
    get count() { return im.count; },
    get ms() { return lastMs; }, // durée du dernier replacement (banc)
    update(pos) {
      U.uTime.value = (performance.now() - t0) / 1000;
      U.uCam.value.copy(pos);
      // en hauteur (toits, avion) : pas d'herbe
      const hidden = ctx.allureRapide || pos.y - (ctx.terrainHeight?.(pos.x, pos.z) ?? 0) > 12 || ctx.inHiFi || ctx.inPocket?.(pos.x, pos.z);
      im.visible = !hidden;
      if (hidden) return;
      if (Math.hypot(pos.x - lastX, pos.z - lastZ) > 2.5) rebuild(pos.x, pos.z);
    },
    rebuild,
  };
}
