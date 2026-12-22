// Rayons de soleil dans la brume, à travers les arbres (21/12/2026, demande
// de Polo). Pas de volumétrique : des NAPPES additives ancrées dans le monde,
// une par trouée du couvert, tendues du sol vers le soleil. Le vertex shader
// les oriente (axe = direction du soleil du moment, la nappe pivote autour de
// cet axe pour faire face à l'œil) ; le fragment y dessine plusieurs traits
// fins, la poussière qui dérive, et renforce la lumière quand on regarde
// VERS le soleil (diffusion vers l'avant). UN InstancedMesh, tous paliers.
// Les trouées sont tirées par hachage entier de la case (les mêmes chez
// tous), là où il y a des arbres autour (ctx.arbresSon) ; rien dans le bâti,
// sur l'eau, dans l'arène, les poches, ni en hauteur.
import * as THREE from 'three';

function hash2(x, z, k) {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(k, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const VERT = /* glsl */ `
attribute vec4 aBase; // x, y (sol), z, graine
attribute vec2 aDim;  // longueur (sous le couvert), demi-largeur
uniform vec3 uSun;
uniform vec3 uCam;
uniform float uR;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
varying float vFwd;
void main() {
  float L = aDim.x;
  vec3 p0 = aBase.xyz + uSun * (position.y * L);
  vec3 mid = aBase.xyz + uSun * (L * 0.4);
  vec3 side = normalize(cross(uSun, uCam - mid));
  vec3 wp = p0 + side * (position.x * aDim.y);
  vec3 toP = wp - uCam;
  float d = length(toP);
  // rien contre l'œil (la nappe y dégénère), fondu au bord du champ
  float dm = length(mid.xz - uCam.xz);
  vFade = smoothstep(2.5, 9.0, d) * (1.0 - smoothstep(uR * 0.7, uR, dm));
  vFwd = dot(toP / max(d, 0.001), uSun);
  vUv = position.xy;
  vSeed = aBase.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 uTint;
uniform float uK;
uniform float uTime;
varying vec2 vUv;
varying float vSeed;
varying float vFade;
varying float vFwd;
float h1(float n) { // hachage sans sinus
  n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n);
}
float n1(float x) {
  float i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(h1(i), h1(i + 1.0), f);
}
void main() {
  float u = vUv.x, v = vUv.y;
  float s0 = vSeed * 61.7;
  // plusieurs traits fins dans la nappe + un voile large
  float st = n1(u * 2.6 + s0) * 0.65 + n1(u * 7.3 + s0 * 1.7) * 0.35;
  st = smoothstep(0.42, 0.76, st);
  float prof = exp(-u * u * 2.6);
  float a = prof * (0.22 + 0.95 * st);
  // pied fondu dans le sol, tête perdue dans le feuillage
  a *= smoothstep(0.0, 0.12, v) * (1.0 - smoothstep(0.35, 0.92, v));
  // poussière qui dérive dans le faisceau
  a *= 0.8 + 0.3 * n1(v * 9.0 + u * 3.0 - uTime * 0.07 + s0);
  // diffusion vers l'avant : bien plus fort face au soleil
  float fw = max(vFwd, 0.0);
  float k = 0.28 + 1.5 * fw * fw * fw;
  vec3 col = uTint * (a * k * uK * vFade);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createRayons(ctx, { detail = 'moyen', env, tint } = {}) {
  if (typeof location !== 'undefined' && /[?&]norayons/.test(location.search)) return null;
  const A = ctx.arbresSon;
  if (!A || A.length < 30) return null;
  const R = detail === 'eleve' ? 85 : detail === 'bas' ? 48 : 66;
  const CAP = detail === 'eleve' ? 300 : detail === 'bas' ? 90 : 180;
  const STEP = 5.5;

  // densité d'arbres : grille de 12 m
  const G = 12, grid = new Map();
  for (let i = 0; i + 2 < A.length; i += 3) {
    const k = Math.floor(A[i] / G) * 100003 + Math.floor(A[i + 1] / G);
    grid.set(k, (grid.get(k) ?? 0) + 1);
  }
  const around = (x, z) => {
    const gi = Math.floor(x / G), gk = Math.floor(z / G);
    let n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) n += grid.get((gi + a) * 100003 + gk + b) ?? 0;
    return n;
  };

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const aBase = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  const aDim = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2);
  aBase.setUsage(THREE.DynamicDrawUsage);
  aDim.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBase', aBase);
  geo.setAttribute('aDim', aDim);
  geo.instanceCount = 0;
  const U = {
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Vector3() }, uR: { value: R },
    uTint: { value: new THREE.Color(1, 0.88, 0.69) }, uK: { value: 0 }, uTime: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // hors Élevé (image 8 bits) : mélange « écran » — le rayon s'ajoute sur le
    // sous-bois sombre et s'efface devant un fond déjà clair (ciel, façade au
    // soleil). Élevé (cible HDR, valeurs > 1) : addition simple, plus douce.
    blending: THREE.CustomBlending, blendSrc: detail === 'eleve' ? THREE.OneFactor : THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'rayons-soleil';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.userData.noCull = true;
  mesh.userData.repereJeu = false;
  mesh.visible = false;
  ctx.scene.add(mesh);

  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const cache = new Map();
  function cell(i, k) {
    const key = i * 1048576 + k;
    let c = cache.get(key);
    if (c !== undefined) return c;
    c = 0;
    const x = (i + 0.1 + 0.8 * hash2(i, k, 1)) * STEP, z = (k + 0.1 + 0.8 * hash2(i, k, 2)) * STEP;
    const n = around(x, z);
    // (22/12/2026, Polo : « plutôt sur les gros groupements ») vrais bois seulement :
    // ni arbres isolés, ni alignements de rue, ni petits jardins
    const p = n >= 14 ? 0.34 : n >= 10 ? 0.16 : 0;
    if (p > 0 && hash2(i, k, 3) < p
      && (ctx.occAt?.(x, z) ?? 0) !== 1 && !ctx.waterMask?.isWater(x, z) && !ctx.inPocket?.(x, z)) {
      c = [x, H(x, z) - 0.3, z, hash2(i, k, 4), 7 + 7 * hash2(i, k, 5), 0.7 + 1.5 * hash2(i, k, 6)];
    }
    if (cache.size > 60000) cache.clear();
    cache.set(key, c);
    return c;
  }

  let lastX = Infinity, lastZ = Infinity, count = 0, lastMs = 0;
  const near = [], sunAt = new THREE.Vector3();
  // Longueur du rayon : il part du sol vers le soleil et s'arrête dès qu'il
  // sortirait du couvert (plus haut que les houppiers au-dessus du sol LOCAL,
  // plus d'arbres autour) ou rentrerait dans la pente — sinon, sur une balme,
  // il filait dans le ciel ouvert au-dessus de la ville.
  function longueur(c, sun) {
    const sy = Math.max(sun.y, 0.15), Lmax = Math.min(c[4] / sy, 44), dt = Lmax / 7;
    let L = 0;
    for (let t = dt; t <= Lmax + 0.01; t += dt) {
      const x = c[0] + sun.x * t, z = c[2] + sun.z * t, up = c[1] + sy * t - H(x, z);
      if (up > c[4] + 1 || up < -0.5 || around(x, z) < 7) break;
      L = t;
    }
    return L;
  }
  function rebuild(px, pz, sun) {
    const tb = performance.now();
    lastX = px; lastZ = pz;
    sunAt.copy(sun);
    near.length = 0;
    const i0 = Math.floor((px - R) / STEP), i1 = Math.floor((px + R) / STEP);
    const k0 = Math.floor((pz - R) / STEP), k1 = Math.floor((pz + R) / STEP);
    for (let i = i0; i <= i1; i++) {
      for (let k = k0; k <= k1; k++) {
        const c = cell(i, k);
        if (c === 0) continue;
        const d2 = (c[0] - px) ** 2 + (c[2] - pz) ** 2;
        if (d2 < R * R) near.push([d2, c]);
      }
    }
    // au plafond : les plus proches d'abord
    if (near.length > CAP) near.sort((a, b) => a[0] - b[0]);
    count = 0;
    for (let m = 0; m < near.length && count < CAP; m++) {
      const c = near[m][1], L = longueur(c, sun), n = count;
      if (L < 5) continue;
      aBase.array[n * 4] = c[0]; aBase.array[n * 4 + 1] = c[1]; aBase.array[n * 4 + 2] = c[2]; aBase.array[n * 4 + 3] = c[3];
      aDim.array[n * 2] = L; aDim.array[n * 2 + 1] = c[5];
      count++;
    }
    aBase.needsUpdate = true;
    aDim.needsUpdate = true;
    geo.instanceCount = count;
    lastMs = performance.now() - tb;
  }

  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const api = {
    mesh,
    gain: 1, // (labo, bancs)
    get count() { return count; },
    get ms() { return lastMs; },
    get k() { return U.uK.value; },
    update(pos) {
      const sy = env?.sunDir?.y ?? 0;
      // soleil bas = rayons francs ; au zénith ils s'estompent ; ni couvert ni pluie
      const sun = ss(0.04, 0.16, sy) * (1 - 0.6 * ss(0.55, 0.92, sy));
      const meteo = (1 - Math.min(1, (env?.overcast ?? 0) * 1.2)) * (1 - Math.min(1, env?.storm ?? 0));
      const k = (env?.daylight ?? 1) * sun * meteo * (1 + 0.5 * (env?.dusk ?? 0));
      const haut = pos.y - Math.max(0, H(pos.x, pos.z)) > 60;
      const on = k > 0.02 && !haut && !ctx.inHiFi && !ctx.inPocket?.(pos.x, pos.z);
      mesh.visible = on;
      if (!on) return;
      // hors Élevé pas de bloom : un peu plus de présence
      U.uK.value = k * api.gain * (detail === 'eleve' ? 0.42 : 0.24);
      U.uSun.value.copy(env.sunDir);
      U.uCam.value.copy(pos);
      U.uTime.value = (performance.now() / 1000) % 3600;
      if (tint) U.uTint.value.copy(tint);
      if (Math.hypot(pos.x - lastX, pos.z - lastZ) > 4 || sunAt.dot(env.sunDir) < 0.9996) rebuild(pos.x, pos.z, env.sunDir);
    },
  };
  ctx.rayons = api;
  return api;
}
