import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA, CANS, WALKS, MASTS, arenaBoxes } from '../../../shared/arena-layout.js';
import { makeRand } from './layout.js';
import { detail } from '../render/detail.js';

// NUIT NÉON DE L'ARÈNE 🌃 (demande de Polo, 07/12/2026 : viser le rendu des
// shooters « Unreal » qui tournent sur X — nuit bleu pétrole, tubes cyan,
// lampes au sodium orangées, brume épaisse traversée de faisceaux, braises
// qui volent, sol trempé qui renvoie tout).
//
// Aucune vraie lumière ajoutée (règle du projet) : tout est émissif ou
// additif, fusionné par matériau.
//  - TUBES : cœurs en couleurs HDR (> 1 : le bloom du palier Élevé les fait
//    baver) — 1 draw call ; halos additifs peints autour (la lueur reste
//    visible sans bloom, paliers Bas et Moyen) — 1 draw call
//  - FAISCEAUX : cônes ouverts au shader « volume » (plus francs là où l'œil
//    traverse le plus de cône, fondus vers le sol, poussière qui défile) —
//    projecteurs de toit cyan + mâts du dépôt au sodium — 1 draw call
//  - BRUME : bancs de brouillard en panneaux qui ne pivotent qu'autour de la
//    verticale, teintés par la lumière voisine, fondus au sol et près de
//    l'œil — 1 draw call (instancié)
//  - BRAISES ET POUSSIÈRES : Points animés entièrement dans le shader — 1 draw
//    call, rien de recalculé côté processeur
//  - FLAQUES CYAN au pied des tubes : disques additifs — 1 draw call
// La brume de l'arène (FogExp2) est posée par weather.js (`ARENA_FOG`) et
// relue ici pour fondre les effets additifs, qui ne passent pas par le fog.

export const ARENA_FOG = 0.0093; // (0,0105 avant le 17/12/2026 : un peu plus de netteté au loin)

const CYAN = new THREE.Color(0.22, 0.86, 1.0);
const ICE = new THREE.Color(0.62, 0.9, 1.0);
const AMBER = new THREE.Color(1.0, 0.5, 0.16);
const PINK = new THREE.Color(1.0, 0.28, 0.78);

// Uniformes partagés par tous les effets de l'arène
const U = {
  uTime: { value: 0 },
  uFog: { value: ARENA_FOG },
  uGain: { value: 1 },
};

const FOG_GLSL = /* glsl */`
  float arenaFog(float d) { float k = uFog * d; return exp(-k * k); }
`;

// NÉONS CASSABLES (07/12/2026) : une balle qui frôle un tube y laisse un
// « point de casse » (8 au plus, recyclés) — le tube grésille, s'éteint sur
// ~1,5 m pendant 6 s puis se rallume en clignotant. Tout se joue dans le
// shader des cœurs et des halos (positions MONDE), rien ne passe au réseau.
const BREAKS = 8;
const uBreak = { value: Array.from({ length: BREAKS }, () => new THREE.Vector4(0, -999, 0, -99)) };
const BREAK_GLSL = /* glsl */`
  uniform vec4 uBreak[${BREAKS}];
  float neonAlive(vec3 p, float now) {
    float k = 1.0;
    for (int i = 0; i < ${BREAKS}; i++) {
      vec4 b = uBreak[i];
      float dt = now - b.w;
      if (dt < 0.0 || dt > 7.0) continue;
      float r = distance(p, b.xyz);
      if (r > 1.7) continue;
      float f;
      if (dt < 0.45) f = step(0.45, fract(sin(floor(dt * 40.0) * 12.9898) * 43758.5)); // grésille
      else if (dt < 6.2) f = 0.03;                                                     // éteint
      else f = step(0.4, fract(sin(floor(dt * 30.0) * 78.233) * 43758.5));             // repart
      k = min(k, mix(f, 1.0, smoothstep(1.2, 1.7, r)));
    }
    return k;
  }
`;

// --- Textures ---------------------------------------------------------------
// Halo de tube : gaussienne en travers (v), bouts adoucis (u)
function haloTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    const v = (y + 0.5) / 64 - 0.5;
    const gy = Math.exp(-v * v * 30) * 0.75 + Math.exp(-v * v * 420) * 0.25;
    for (let x = 0; x < 64; x++) {
      const u = (x + 0.5) / 64;
      const gx = Math.min(1, Math.min(u, 1 - u) * 14);
      const a = Math.round(255 * gy * gx);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = a;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// Bruit de brume : bruit de valeurs fractal, répétable (sans couture)
function noiseTexture(seed) {
  const S = 128;
  const rand = makeRand(seed);
  const grid = (n) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = rand();
    return (x, y) => {
      const fx = x * n, fy = y * n;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => a[((j % n + n) % n) * n + ((i % n + n) % n)];
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
      const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
      return top + (bot - top) * sy;
    };
  };
  const octaves = [grid(4), grid(8), grid(16), grid(32)];
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let v = 0, amp = 0.5;
      for (const o of octaves) { v += o(x / S, y / S) * amp; amp *= 0.5; }
      v = Math.max(0, Math.min(1, (v - 0.22) * 1.6));
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(v * 255);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// --- Matériaux ----------------------------------------------------------------
// Additif simple (halos, lavis sur les murs, flaques) : couleur de sommet ×
// texture, fondu dans la brume de l'arène
function additiveMaterial(map, gain = 1, breakable = false) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uTime: U.uTime, uFog: U.uFog, uGain: U.uGain, uLocal: { value: gain }, uBreak },
    vertexShader: /* glsl */`
      attribute vec3 color;
      varying vec2 vUv; varying vec3 vCol; varying float vDist; varying vec3 vWp;
      void main() {
        vUv = uv; vCol = color;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        vDist = distance(wp.xyz, cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D map; uniform float uGain, uLocal, uFog, uTime;
      varying vec2 vUv; varying vec3 vCol; varying float vDist; varying vec3 vWp;
      ${FOG_GLSL}
      ${breakable ? BREAK_GLSL : ''}
      void main() {
        float a = texture2D(map, vUv).r;
        a *= smoothstep(0.6, 5.0, vDist); // (de tout près, un halo n'est qu'un aplat)
        ${breakable ? 'a *= neonAlive(vWp, uTime);' : ''}
        gl_FragColor = vec4(vCol * a * uGain * uLocal * arenaFog(vDist), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// Faisceau « volumique » ANALYTIQUE (07/12/2026 : l'ancien shader de
// facettes laissait des traits le long des rayons et virait à l'aplat blanc
// quand on regardait dans l'axe). Le cône n'est plus qu'une enveloppe (faces
// ARRIÈRE seulement : chaque pixel une fois, et ça marche l'œil dedans) ; la
// lumière se calcule par pixel : plus courte distance entre le rayon de vue
// (œil → pixel) et l'axe du faisceau, gaussienne rapportée au rayon local du
// cône à cet endroit. Aucune facette, aucun trait, bord parfaitement doux.
// Attributs par sommet (constants sur un faisceau) : aSrc, aAx (unitaire),
// aGeo = (longueur, rayon source, rayon bout).
function shaftMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uFog: U.uFog, uGain: U.uGain },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute vec3 aSrc; attribute vec3 aAx; attribute vec3 aGeo;
      varying vec3 vCol; varying vec3 vW; varying vec3 vSrc; varying vec3 vAx; varying vec3 vGeo;
      void main() {
        vCol = color; vGeo = aGeo;
        vSrc = (modelMatrix * vec4(aSrc, 1.0)).xyz;
        vAx = normalize(mat3(modelMatrix) * aAx);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain, uFog;
      varying vec3 vCol; varying vec3 vW; varying vec3 vSrc; varying vec3 vAx; varying vec3 vGeo;
      ${FOG_GLSL}
      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = vW - ro;
        float rl = max(length(rd), 1e-3);
        rd /= rl;
        vec3 ax = normalize(vAx);
        float L = vGeo.x;
        // plus courte distance entre le segment de vue et l'axe
        vec3 w0 = ro - vSrc;
        float b = dot(rd, ax), d = dot(rd, w0), e = dot(ax, w0);
        float den = max(1.0 - b * b, 1e-4);
        float s = clamp((b * e - d) / den, 0.0, rl);
        float t = clamp(dot(ro + rd * s - vSrc, ax), 0.0, L);
        s = clamp(dot(vSrc + ax * t - ro, rd), 0.0, rl);
        float dist = length(ro + rd * s - (vSrc + ax * t));
        float u = clamp(t / L, 0.0, 1.0);
        float r = mix(vGeo.y, vGeo.z, u);
        float q = dist / max(r, 1e-3);
        // l'enveloppe du cône est 1,6 × (source) → 1,4 × (bout) le rayon utile :
        // la lumière doit y être NULLE, sinon les faisceaux HDR laissaient une
        // lueur à bord franc sur toute la silhouette du cône (le « dôme »
        // derrière Louis XIV, retour de Polo du 17/12/2026)
        float env = mix(1.6, 1.4, u);
        float beam = exp(-q * q * 2.4) * (1.0 - smoothstep(0.62 * env, 0.92 * env, q));
        // fondu vers le bout, naissance douce à la lentille (pas de pow sur
        // un négatif : u est clampé — un NaN noircirait l'écran via le bloom)
        float fall = pow(1.0 - u, 1.05) * smoothstep(0.0, 0.06, u);
        // le point le plus lumineux tout contre l'œil : on l'éteint (sinon
        // aplat blanc plein écran quand on se tient dans le faisceau)
        float near = smoothstep(2.0, 14.0, s);
        float fog = mix(1.0, arenaFog(s), 0.75);
        vec3 c = vCol * beam * fall * near * fog * uGain;
        gl_FragColor = vec4(min(c, vec3(1.5)), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  });
}

// --- Construction -------------------------------------------------------------
// opts : { runs: [{ ax, az, bx, bz, h, nx, nz }] façades des immeubles,
//          halfW, halfD, fz, fx }
export function dressArenaNeon(ctx, group, { runs = [], halfW, halfD } = {}) {
  const rand = makeRand(6909);
  const { CL, CH, CW, GROUND } = ARENA;
  const halo = haloTexture();
  const noise = noiseTexture(4242);

  const cores = [];   // tubes : boîtes fines, couleur HDR
  const halos = [];   // halos / lavis : quads additifs
  const pools = [];   // flaques au sol : [x, z, r, couleur, force]
  const shafts = [];  // faisceaux : cônes
  const hazes = [];   // bancs de brume : [x, y, z, taille, couleur, force]

  const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0);
  const colorize = (g, col, k) => {
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = col.r * k; arr[i * 3 + 1] = col.g * k; arr[i * 3 + 2] = col.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };

  // Tube de A à B (épaisseur th), cœur HDR d'intensité k
  const segs = []; // tubes [ax, ay, az, bx, by, bz] (repère du groupe) : néons cassables
  const tube = (ax, ay, az, bx, by, bz, col, k = 3.2, th = 0.07) => {
    segs.push([ax, ay, az, bx, by, bz]);
    _a.set(ax, ay, az); _b.set(bx, by, bz);
    _d.subVectors(_b, _a);
    const len = _d.length();
    if (len < 0.05) return;
    const g = new THREE.BoxGeometry(len, th, th);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    _q.setFromUnitVectors(X, _d.normalize());
    g.applyMatrix4(_m.compose(_a.add(_b).multiplyScalar(0.5), _q, _s));
    cores.push(colorize(g.toNonIndexed(), col, k));
  };

  // Quad de halo le long de A→B, tourné vers (nx, nz) (ou vers le haut si
  // up = true), largeur w en travers. v0..v1 : tranche de la gaussienne.
  const haloQuad = (ax, ay, az, bx, by, bz, nx, ny, nz, w, col, k = 1, v0 = 0, v1 = 1, ext = 0.4) => {
    _a.set(ax, ay, az); _b.set(bx, by, bz);
    const dir = new THREE.Vector3().subVectors(_b, _a);
    const len = dir.length();
    if (len < 0.05) return;
    dir.normalize();
    const n = new THREE.Vector3(nx, ny, nz).normalize();
    const side = new THREE.Vector3().crossVectors(n, dir).normalize(); // en travers, dans le plan
    if (side.y < -1e-3) side.negate(); // v0 toujours en bas
    const p = [];
    const corner = (t, s) => {
      const base = t < 0.5 ? _a : _b;
      const e = t < 0.5 ? -ext : ext;
      p.push(base.x + dir.x * e + side.x * s + n.x * 0.04, base.y + dir.y * e + side.y * s + n.y * 0.04, base.z + dir.z * e + side.z * s + n.z * 0.04);
    };
    // s : -w/2 (v0) → +w/2 (v1)
    corner(0, -w / 2); corner(1, -w / 2); corner(1, w / 2); corner(0, w / 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, v0, 1, v0, 1, v1, 0, v1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    halos.push(colorize(g.toNonIndexed(), col, k));
  };

  // --- 1. Façades : bandeau cyan au-dessus des rez-de-chaussée, lavis sur
  // le mur, liseré sous les corniches, montants verticaux aux mitoyens
  runs.forEach((r, i) => {
    const { ax, az, bx, bz, h, nx, nz } = r;
    const o = 0.34;
    const y = 2.82;
    tube(ax + nx * o, y, az + nz * o, bx + nx * o, y, bz + nz * o, CYAN, 3.4);
    haloQuad(ax + nx * o, y, az + nz * o, bx + nx * o, y, bz + nz * o, nx, 0, nz, 1.3, CYAN, 0.75);
    // lavis : la lumière du tube coule sur le mur jusqu'au trottoir
    haloQuad(ax + nx * 0.06, y * 0.5 + 0.05, az + nz * 0.06, bx + nx * 0.06, y * 0.5 + 0.05, bz + nz * 0.06,
      nx, 0, nz, y - 0.1, CYAN, 0.32, 0.02, 0.5, 0);
    // et sur le haut du mur, plus court
    haloQuad(ax + nx * 0.06, y + 0.7, az + nz * 0.06, bx + nx * 0.06, y + 0.7, bz + nz * 0.06,
      nx, 0, nz, 1.4, CYAN, 0.22, 0.5, 0.98, 0);
    const len = Math.hypot(bx - ax, bz - az);
    for (let t = 4; t < len - 2; t += 7.5) {
      const u = t / len;
      pools.push([ax + (bx - ax) * u + nx * 2.2, az + (bz - az) * u + nz * 2.2, 4.2, CYAN, 0.55]);
    }
    // liseré de corniche (silhouette des toits dans la brume)
    const yc = h - 0.52;
    const col = i % 5 === 2 ? AMBER : CYAN;
    tube(ax + nx * 0.45, yc, az + nz * 0.45, bx + nx * 0.45, yc, bz + nz * 0.45, col, 2.6, 0.06);
    haloQuad(ax + nx * 0.45, yc, az + nz * 0.45, bx + nx * 0.45, yc, bz + nz * 0.45, nx, 0, nz, 1.6, col, 0.55);
    // montant vertical au mitoyen, un sur deux
    if (i % 2 === 0) {
      const vx = ax + nx * 0.4, vz = az + nz * 0.4;
      const c2 = i % 4 === 0 ? CYAN : AMBER;
      tube(vx, 3.4, vz, vx, h - 1.2, vz, c2, 2.0, 0.05);
      haloQuad(vx, 3.4, vz, vx, h - 1.2, vz, nx, 0, nz, 0.6, c2, 0.3, 0, 1, 0.2);
    }
  });

  // --- 2. Conteneurs : arêtes hautes des piles en cyan, quelques
  // soubassements orangés (lumière rasante sur la dalle trempée)
  const isTop = (c) => !CANS.some((o) => o[3] === c[3] + 1 && Math.hypot(o[0] - c[0], o[1] - c[1]) < 3.2);
  CANS.forEach((c, i) => {
    const [x, z, q, lv] = c;
    const alongX = q % 2 === 0;
    const hx = alongX ? CL / 2 : CW / 2, hz = alongX ? CW / 2 : CL / 2;
    const y0 = GROUND + lv * CH;
    if (isTop(c) && i % 3 !== 1) {
      const y = y0 + CH - 0.05;
      for (const s of [-1, 1]) {
        if (alongX) {
          tube(x - hx + 0.15, y, z + s * (hz + 0.02), x + hx - 0.15, y, z + s * (hz + 0.02), CYAN, 1.7, 0.045);
          haloQuad(x - hx + 0.15, y, z + s * (hz + 0.02), x + hx - 0.15, y, z + s * (hz + 0.02), 0, 0, s, 0.7, CYAN, 0.28);
        } else {
          tube(x + s * (hx + 0.02), y, z - hz + 0.15, x + s * (hx + 0.02), y, z + hz - 0.15, CYAN, 1.7, 0.045);
          haloQuad(x + s * (hx + 0.02), y, z - hz + 0.15, x + s * (hx + 0.02), y, z + hz - 0.15, s, 0, 0, 0.7, CYAN, 0.28);
        }
      }
      hazes.push([x, y0 + CH + 1.5, z, 9, CYAN, 0.28]);
    }
    if (lv === 0 && i % 3 === 0) {
      const y = GROUND + 0.16, s = i % 2 ? 1 : -1;
      const col = i % 4 === 0 ? PINK : AMBER;
      if (alongX) {
        tube(x - hx + 0.3, y, z + s * (hz + 0.05), x + hx - 0.3, y, z + s * (hz + 0.05), col, 3.0, 0.06);
        haloQuad(x - hx + 0.3, y + 0.25, z + s * (hz + 0.06), x + hx - 0.3, y + 0.25, z + s * (hz + 0.06), 0, 0, s, 0.8, col, 0.32, 0.0, 0.62);
        pools.push([x, z + s * (hz + 1.4), 3.4, col, col === PINK ? 0.22 : 0.32]);
      } else {
        tube(x + s * (hx + 0.05), y, z - hz + 0.3, x + s * (hx + 0.05), y, z + hz - 0.3, col, 3.0, 0.06);
        haloQuad(x + s * (hx + 0.06), y + 0.25, z - hz + 0.3, x + s * (hx + 0.06), y + 0.25, z + hz - 0.3, s, 0, 0, 0.8, col, 0.32, 0.0, 0.62);
        pools.push([x + s * (hx + 1.4), z, 3.4, col, col === PINK ? 0.22 : 0.32]);
      }
    }
  });

  // --- 3. Passerelles : réglettes cyan sous le tablier, des deux côtés
  {
    const topY = GROUND + CH;
    for (const [x0, z0, x1, z1] of WALKS) {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (const s of [-1, 1]) {
        const ox = alongX ? 0 : s * 0.62, oz = alongX ? s * 0.62 : 0;
        const y = topY - 0.22;
        tube(x0 + ox, y, z0 + oz, x1 + ox, y, z1 + oz, CYAN, 2.8, 0.05);
        haloQuad(x0 + ox, y, z0 + oz, x1 + ox, y, z1 + oz, alongX ? 0 : s, 0, alongX ? s : 0, 0.9, CYAN, 0.45);
      }
    }
  }

  // --- 4. Projecteurs de toit : faisceaux cyan qui plongent dans le dépôt
  // (la grande lumière froide de la référence, venue d'en haut à gauche)
  const shaftGeo = (sx, sy, sz, tx, ty, tz, r0, r1, col, k) => {
    _a.set(sx, sy, sz); _b.set(tx, ty, tz);
    const L = _a.distanceTo(_b);
    // enveloppe 40 % plus large que le rayon « utile » : la gaussienne
    // s'éteint avant le bord, jamais de liseré
    // FERMÉ aux deux bouts : la lumière se calcule le long du rayon de vue
    // (quelle que soit la face touchée) — ouvert, le bout du cône laissait
    // un trou sans lumière quand on se tenait dedans (le « dôme »)
    const g = new THREE.CylinderGeometry(r0 * 1.6, r1 * 1.4, L, 24, 1, false);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const n = g.attributes.position.count;
    const ax = new THREE.Vector3().subVectors(_b, _a).normalize();
    const src = new Float32Array(n * 3), axa = new Float32Array(n * 3), geo = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      src.set([sx, sy, sz], i * 3); axa.set([ax.x, ax.y, ax.z], i * 3); geo.set([L, r0, r1], i * 3);
    }
    // axe Y du cylindre (haut = source) → direction source → cible
    _d.copy(ax).negate();
    _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d);
    g.applyMatrix4(_m.compose(_a.clone().add(_b).multiplyScalar(0.5), _q, _s));
    g.setAttribute('aSrc', new THREE.BufferAttribute(src, 3));
    g.setAttribute('aAx', new THREE.BufferAttribute(axa, 3));
    g.setAttribute('aGeo', new THREE.BufferAttribute(geo, 3));
    shafts.push(colorize(g, col, k));
  };
  const PROJ = [
    // [x, y, z] sur la corniche (nord / ouest), [x, z] visé sur la dalle
    [[-48, 21, -halfD - 4.6], [-30, 4]],
    [[-14, 21.5, -halfD - 4.6], [-6, 10]],
    [[26, 21, -halfD - 4.6], [18, 6]],
    [[-halfW - 4.6, 20, -18], [-46, -8]],
    [[-halfW - 4.6, 20, 20], [-40, 16]],
    [[halfW + 4.6, 20.5, 6], [44, -2]],
  ];
  for (const [[sx, sy, sz], [tx, tz]] of PROJ) {
    shaftGeo(sx, sy, sz, tx, 0, tz, 0.45, 4.2, ICE, 1.3);
    // boîtier + lentille HDR
    tube(sx - 0.45, sy, sz, sx + 0.45, sy, sz, ICE, 6.0, 0.5);
    hazes.push([sx + (tx - sx) * 0.55, sy * 0.45, sz + (tz - sz) * 0.55, 18, ICE, 0.22]);
  }
  // Mâts du dépôt : lampes au sodium (cônes orangés, plus courts)
  for (const [mx, mz] of MASTS) {
    const toward = Math.atan2(-mx, -mz);
    const sx = mx + Math.sin(toward) * 0.6, sz = mz + Math.cos(toward) * 0.6;
    shaftGeo(sx, 12.9, sz, mx + Math.sin(toward) * 4.6, 0, mz + Math.cos(toward) * 4.6, 0.3, 3.6, AMBER, 1.2);
    hazes.push([mx + Math.sin(toward) * 4, 4.5, mz + Math.cos(toward) * 4, 13, AMBER, 0.15]);
  }

  // --- 5. Bancs de brume à hauteur d'homme sur toute la place
  // (palier Bas : pas de bancs de brume — beaucoup de recouvrement à l'écran)
  const nHaze = detail.level === 'bas' ? 0 : detail.high ? 26 : 14;
  for (let i = 0; i < 26; i++) {
    if (i >= nHaze) { rand(); rand(); rand(); rand(); rand(); continue; }
    const x = (rand() - 0.5) * (halfW * 2 - 20), z = (rand() - 0.5) * (halfD * 2 - 24);
    const warm = MASTS.some(([mx, mz]) => Math.hypot(mx - x, mz - z) < 16);
    hazes.push([x, 2.2 + rand() * 2.5, z, 14 + rand() * 12, warm ? AMBER : CYAN, 0.12 + rand() * 0.08]);
  }
  // le long des façades, là où les bandeaux éclairent
  for (const r of runs) {
    if (rand() < (detail.high ? 0.45 : 0.75)) continue;
    const u = 0.3 + rand() * 0.4;
    hazes.push([r.ax + (r.bx - r.ax) * u + r.nx * 4, 3.2, r.az + (r.bz - r.az) * u + r.nz * 4, 13, CYAN, 0.18]);
  }

  const meshes = [];
  const add = (mesh, name) => {
    mesh.name = name;
    mesh.userData.noShadow = true;
    mesh.userData.noCull = true; // (petit décor : pas de masquage par distance)
    mesh.renderOrder = 2;
    group.add(mesh);
    meshes.push(mesh);
    return mesh;
  };

  // Cœurs des tubes : opaques, couleurs HDR, pris dans la brume du jeu
  const coreMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  coreMat.onBeforeCompile = (sh) => {
    sh.uniforms.uBreak = uBreak;
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNeonW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNeonW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNeonW;\nuniform float uTime;\n${BREAK_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= max(0.06, neonAlive(vNeonW, uTime));');
  };
  coreMat.customProgramCacheKey = () => 'neonBreak';
  add(new THREE.Mesh(mergeGeometries(cores), coreMat), 'neon-tubes').renderOrder = 0;
  add(new THREE.Mesh(mergeGeometries(halos), additiveMaterial(halo, 1, true)), 'neon-halos');
  // Balle qui frôle un tube (main.js onBullet) : point de casse, renvoie le
  // point touché (monde) ou null. Distance segment de tir ↔ segment de tube.
  let segW = null, nextBreak = 0;
  const _p = new THREE.Vector3(), _q2 = new THREE.Vector3();
  const initSeg = () => {
    if (segW) return;
    group.updateWorldMatrix(true, false);
    segW = segs.map(([ax, ay, az, bx, by, bz]) => {
      const a = new THREE.Vector3(ax, ay, az).applyMatrix4(group.matrixWorld);
      const b = new THREE.Vector3(bx, by, bz).applyMatrix4(group.matrixWorld);
      return [a, b.sub(a)]; // origine, vecteur
    });
  };
  ctx.neonHit = (o, d, dist) => {
    initSeg();
    let best = null, bestT = Infinity;
    for (const [a, v] of segW) {
      // plus courte distance entre o + d·s (0..dist) et a + v·t (0..1)
      const w0x = o.x - a.x, w0y = o.y - a.y, w0z = o.z - a.z;
      const bb = d.x * v.x + d.y * v.y + d.z * v.z, cc = v.x * v.x + v.y * v.y + v.z * v.z;
      const dd = d.x * w0x + d.y * w0y + d.z * w0z, ee = v.x * w0x + v.y * w0y + v.z * w0z;
      const den = cc - bb * bb;
      let sN = den > 1e-6 ? (bb * ee - cc * dd) / den : 0;
      sN = Math.max(0, Math.min(dist, sN));
      let t = (ee + bb * sN) / cc;
      t = Math.max(0, Math.min(1, t));
      sN = Math.max(0, Math.min(dist, -(dd - bb * t)));
      _p.set(o.x + d.x * sN, o.y + d.y * sN, o.z + d.z * sN);
      _q2.set(a.x + v.x * t, a.y + v.y * t, a.z + v.z * t);
      if (_p.distanceToSquared(_q2) < 0.2 * 0.2 && sN < bestT) { bestT = sN; best = _q2.clone(); }
    }
    if (!best) return null;
    // (un point déjà cassé tout près : on ne relance pas le compte à rebours)
    const now = U.uTime.value;
    if (uBreak.value.some((b) => now - b.w < 6 && b.distanceTo(new THREE.Vector4(best.x, best.y, best.z, b.w)) < 1)) return null;
    uBreak.value[nextBreak].set(best.x, best.y, best.z, now);
    nextBreak = (nextBreak + 1) % BREAKS;
    return best;
  };
  // Explosion contre une façade (facadeDegats.js) : le tube le plus proche
  // de p (monde) à moins de r saute — il grésille et s'éteint comme sous une
  // balle. Rend le point cassé ou null.
  ctx.neonBreakNear = (p, r) => {
    initSeg();
    let best = null, bd = r * r;
    for (const [a, v] of segW) {
      const cc = v.x * v.x + v.y * v.y + v.z * v.z;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * v.x + (p.y - a.y) * v.y + (p.z - a.z) * v.z) / cc));
      _q2.set(a.x + v.x * t, a.y + v.y * t, a.z + v.z * t);
      const d2 = _q2.distanceToSquared(p);
      if (d2 < bd) { bd = d2; best = _q2.clone(); }
    }
    if (!best) return null;
    uBreak.value[nextBreak].set(best.x, best.y, best.z, U.uTime.value);
    nextBreak = (nextBreak + 1) % BREAKS;
    return best;
  };
  // (palier Bas : pas de faisceaux — grandes surfaces additives à l'écran)
  if (detail.level !== 'bas') add(new THREE.Mesh(mergeGeometries(shafts), shaftMaterial()), 'faisceaux');

  // Flaques colorées au sol
  {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.38)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    const geos = pools.map(([x, z, r, col, k]) => {
      const pg = new THREE.PlaneGeometry(r * 2, r * 2);
      pg.rotateX(-Math.PI / 2);
      pg.translate(x, 0.082, z);
      pg.deleteAttribute('normal');
      return colorize(pg.toNonIndexed(), col, k * 0.5);
    });
    const m = add(new THREE.Mesh(mergeGeometries(geos), additiveMaterial(new THREE.CanvasTexture(c), 1)), 'flaques-neon');
    m.material.side = THREE.FrontSide;
    m.material.polygonOffset = true; m.material.polygonOffsetFactor = -3; m.material.polygonOffsetUnits = -3;
  }

  // Brume : panneaux instanciés, tournés vers l'œil autour de la verticale
  if (detail.level !== 'bas' && hazes.length) {
    const base = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('uv', base.attributes.uv);
    const n = hazes.length;
    const off = new Float32Array(n * 4), tint = new Float32Array(n * 3);
    hazes.forEach(([x, y, z, s, col, k], i) => {
      off.set([x, y, z, s], i * 4);
      tint.set([col.r * k, col.g * k, col.b * k], i * 3);
    });
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
    geo.instanceCount = n;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
    const mat = new THREE.ShaderMaterial({
      uniforms: { noise: { value: noise }, uTime: U.uTime, uFog: U.uFog, uGain: U.uGain },
      vertexShader: /* glsl */`
        attribute vec4 aOff; attribute vec3 aTint;
        varying vec2 vUv; varying vec3 vTint; varying float vY; varying float vDist; varying float vSeed;
        void main() {
          vUv = uv; vTint = aTint; vSeed = fract(aOff.x * 0.137 + aOff.z * 0.071);
          vec3 c = (modelMatrix * vec4(aOff.xyz, 1.0)).xyz;
          vec3 toCam = cameraPosition - c; toCam.y = 0.0;
          vec3 fwd = length(toCam) > 0.001 ? normalize(toCam) : vec3(0.0, 0.0, 1.0);
          vec3 right = vec3(fwd.z, 0.0, -fwd.x);
          vec3 wp = c + right * position.x * aOff.w + vec3(0.0, 1.0, 0.0) * position.y * aOff.w * 0.6;
          vY = wp.y; vDist = distance(wp, cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D noise; uniform float uTime, uGain, uFog;
        varying vec2 vUv; varying vec3 vTint; varying float vY; varying float vDist; varying float vSeed;
        ${FOG_GLSL}
        void main() {
          vec2 p = vUv - 0.5;
          float r = length(p * vec2(1.0, 1.25));
          float shape = 1.0 - smoothstep(0.12, 0.5, r);
          float n1 = texture2D(noise, vUv * 0.9 + vec2(uTime * 0.008 + vSeed, vSeed * 3.1)).r;
          float n2 = texture2D(noise, vUv * 1.7 - vec2(uTime * 0.013, vSeed)).r;
          float d = shape * (0.35 + 0.9 * n1 * n2 * 1.6);
          d *= smoothstep(0.0, 1.6, vY);               // pas d'arête au ras du sol
          d *= smoothstep(4.0, 16.0, vDist);           // pas de panneau dans l'œil
          d *= mix(1.0, arenaFog(vDist), 0.6);
          gl_FragColor = vec4(vTint * d * uGain * 0.7, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const m = add(new THREE.Mesh(geo, mat), 'brume');
    m.frustumCulled = false;
  }

  // Braises (ambre) et poussières (cyan) : tout le mouvement est dans le shader
  {
    const N = detail.level === 'bas' ? 500 : 1400;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rand() - 0.5) * (halfW * 2 - 12);
      pos[i * 3 + 1] = rand() * 16;
      pos[i * 3 + 2] = (rand() - 0.5) * (halfD * 2 - 16);
      const ember = rand() < 0.55;
      // vitesse de montée, phase, taille, type (1 = braise)
      seed[i * 4] = ember ? 0.5 + rand() * 1.4 : 0.05 + rand() * 0.25;
      seed[i * 4 + 1] = rand() * 6.283;
      seed[i * 4 + 2] = ember ? 0.05 + rand() * 0.07 : 0.035 + rand() * 0.04;
      seed[i * 4 + 3] = ember ? 1 : 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uFog: U.uFog, uGain: U.uGain, uPx: { value: 800 } },
      vertexShader: /* glsl */`
        attribute vec4 aSeed; uniform float uTime, uPx;
        varying vec3 vCol; varying float vA; varying float vDist;
        void main() {
          float t = uTime;
          vec3 p = position;
          float h = 16.0;
          p.y = mod(position.y + t * aSeed.x, h);
          float sw = aSeed.w > 0.5 ? 1.4 : 0.6;
          p.x += sin(t * 0.7 + aSeed.y) * sw + sin(t * 1.9 + aSeed.y * 2.0) * 0.25;
          p.z += cos(t * 0.6 + aSeed.y * 1.3) * sw;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vec4 mv = viewMatrix * wp;
          vDist = -mv.z;
          float edge = smoothstep(0.0, 1.5, p.y) * (1.0 - smoothstep(h - 4.0, h, p.y));
          float flick = aSeed.w > 0.5 ? 0.55 + 0.45 * sin(t * 9.0 + aSeed.y * 7.0) : 1.0;
          vA = edge * flick;
          vCol = aSeed.w > 0.5 ? vec3(2.6, 1.15, 0.35) : vec3(0.35, 0.75, 1.0);
          gl_PointSize = clamp(aSeed.z * uPx / max(0.5, vDist), 1.0, 24.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform float uGain, uFog;
        varying vec3 vCol; varying float vA; varying float vDist;
        ${FOG_GLSL}
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = dot(c, c) * 4.0;
          float a = exp(-d * 3.5) * vA * smoothstep(0.6, 2.5, vDist) * mix(1.0, arenaFog(vDist), 0.7);
          gl_FragColor = vec4(vCol * a * uGain, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    add(pts, 'braises');
    ctx.updatables.push(() => {
      if (!ctx.inHiFi) return;
      const cam = ctx.camera;
      const H = ctx.renderer?.domElement?.height ?? window.innerHeight;
      // demi-hauteur d'écran en pixels / tan(fov/2)
      const fov = (cam?.fov ?? 75) * Math.PI / 360;
      mat.uniforms.uPx.value = (H / 2) / Math.tan(fov);
    });
  }

  // VAPEUR DES GRILLES (07/12/2026) : bouches d'égout fumantes au sol de
  // la dalle — grilles cuites en 1 maillage, volutes en UN nuage de points
  // animé tout entier dans le shader (aucun calcul par image côté JS)
  {
    const vr = makeRand(1312);
    const obst = arenaBoxes().filter((b) => b.y0 < 2);
    const vents = [];
    for (let tries = 0; tries < 400 && vents.length < 8; tries++) {
      const x = (vr() - 0.5) * (ARENA.PAD_W - 12), z = (vr() - 0.5) * (ARENA.PAD_D - 8);
      const clear = obst.every((b) => x < b.x0 - 2.5 || x > b.x1 + 2.5 || z < b.z0 - 2.5 || z > b.z1 + 2.5);
      if (clear && vents.every(([vx, vz]) => Math.hypot(vx - x, vz - z) > 14)) vents.push([x, z]);
    }
    // grilles : fonte sombre à barreaux (texture canvas)
    const gc = document.createElement('canvas');
    gc.width = 64; gc.height = 48;
    const gg = gc.getContext('2d');
    gg.fillStyle = '#060708'; gg.fillRect(0, 0, 64, 48);
    gg.fillStyle = '#3a3d40';
    gg.fillRect(0, 0, 64, 4); gg.fillRect(0, 44, 64, 4); gg.fillRect(0, 0, 4, 48); gg.fillRect(60, 0, 4, 48);
    for (let x = 9; x < 60; x += 7) gg.fillRect(x, 4, 3, 40);
    const gt = new THREE.CanvasTexture(gc);
    gt.colorSpace = THREE.SRGBColorSpace;
    const grates = vents.map(([x, z]) => {
      const g = new THREE.PlaneGeometry(1.3, 0.95);
      g.rotateX(-Math.PI / 2);
      g.translate(x, GROUND + 0.1, z);
      return g;
    });
    if (grates.length) add(new THREE.Mesh(mergeGeometries(grates), new THREE.MeshLambertMaterial({ map: gt })), 'grilles').renderOrder = 0;
    const per = detail.level === 'bas' ? 7 : 14;
    const n = vents.length * per;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 2);
    vents.forEach(([x, z], v) => {
      for (let i = 0; i < per; i++) {
        const k = v * per + i;
        pos[k * 3] = x; pos[k * 3 + 1] = GROUND + 0.1; pos[k * 3 + 2] = z;
        seed[k * 2] = i / per + vr() * 0.05; seed[k * 2 + 1] = vr() * 6.28;
      }
    });
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    vg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    const uPx = { value: 800 };
    const vm = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uFog: U.uFog, uGain: U.uGain, uPx },
      vertexShader: /* glsl */`
        attribute vec2 aSeed; uniform float uTime, uPx; varying float vA; varying float vDist;
        void main() {
          float ph = fract(uTime * 0.22 + aSeed.x);
          vec3 p = position;
          p.y += ph * 3.4;
          p.x += sin(aSeed.y + ph * 3.0) * ph * 0.7 + ph * 0.5; // dérive (vent d'orage)
          p.z += cos(aSeed.y * 1.7 + ph * 2.0) * ph * 0.6;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vDist = distance(wp.xyz, cameraPosition);
          vA = sin(ph * 3.14159) * (1.0 - ph * 0.6);
          gl_Position = projectionMatrix * viewMatrix * wp;
          gl_PointSize = clamp((0.5 + 1.9 * ph) * uPx / max(0.5, vDist), 1.0, 220.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uFog, uGain; varying float vA; varying float vDist;
        ${FOG_GLSL}
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float d = clamp(1.0 - dot(c, c) * 4.0, 0.0, 1.0);
          float a = d * d * vA * 0.16 * smoothstep(0.8, 3.0, vDist) * arenaFog(vDist) * min(uGain, 1.6);
          if (a < 0.003) discard;
          gl_FragColor = vec4(vec3(0.62, 0.74, 0.8), a);
        }`,
      transparent: true, depthWrite: false,
    });
    const vp = new THREE.Points(vg, vm);
    vp.frustumCulled = false;
    if (n) add(vp, 'vapeur');
    ctx.updatables.push(() => {
      if (!ctx.inHiFi) return;
      const H = ctx.renderer?.domElement?.height ?? window.innerHeight;
      uPx.value = (H / 2) / Math.tan(((ctx.camera?.fov ?? 75) * Math.PI) / 360);
    });
  }

  // Le temps et la brume des effets suivent le jeu (dans l'arène seulement)
  ctx.updatables.push(() => {
    if (!ctx.inHiFi) return;
    U.uTime.value = (performance.now() / 1000) % 3600;
    const fog = ctx.scene.fog;
    U.uFog.value = fog?.isFogExp2 ? fog.density : ARENA_FOG;
    // éclair d'orage : les faisceaux et la brume pâlissent sous le flash
    // (sans le bloom du palier Élevé, les lueurs additives portent seules
    // l'ambiance : un peu plus franches)
    U.uGain.value = (detail.high ? 1 : 1.4) + 0.6 * (ctx.env?.flash ?? 0);
  });

  return { meshes };
}
