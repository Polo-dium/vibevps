import * as THREE from 'three';

// PAVÉS EN RELIEF (13/12/2026, même principe que les tuiles canal de
// world/roofs.js) : UNE forme de pavés en mètres monde, deux usages —
//  - de près, parallaxe à occlusion dans ce relief analytique (aucune lecture
//    de texture : pierres bombées, joints creux, une pierre cache l'autre en
//    vue rasante) et normale tirée du relief ;
//  - au loin, l'image de la chaussée, CUITE depuis la même forme
//    (makePavesTexture) : le passage de l'un à l'autre ne se voit pas.
// Motif : rangs de 15 cm (x = rangées), pierres de ~20 cm aux joints
// décalés d'un rang sur l'autre et légèrement irréguliers, période 2,4 m
// (uv = monde / 2,4, cityReal.js). pavesH (JS) et PAVES_GLSL DOIVENT rester
// identiques.

const PER = 2.4, RR = 0.15, CW = 0.2, NC = 12, NR = 16;
const G = 0.009; // demi-joint
const HS = 0.014; // bombé d'une pierre
export const PAVES_RH = 0.03; // hauteur maximale du relief

const fract = (x) => x - Math.floor(x);
const mod = (a, n) => a - n * Math.floor(a / n);
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// hachage sans sinus (moins cher sur GPU ; f32 comme en GLSL pour que
// l'image cuite et le relief tirent les mêmes pierres)
const f32 = Math.fround;
const hash2 = (a, b) => {
  let x = fract(f32(a * 0.1031)), y = fract(f32(b * 0.1031)), z = x;
  const d = f32(x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33));
  x = f32(x + d); y = f32(y + d); z = f32(z + d);
  return fract(f32(f32(x + y) * z));
};

// bord gauche de la pierre k du rang r (joints irréguliers, ±5 cm)
const bord = (k, r) => k * CW + (hash2(mod(k, NC), mod(r, NR)) - 0.5) * CW * 0.5;

// → [hauteur, k, r] (k, r : indices de la pierre, ramenés à la période)
function pierre(x, y) {
  const r = Math.floor(y / RR);
  const xs = x + (mod(r, 2) ? CW / 2 : 0);
  let k = Math.floor(xs / CW);
  if (xs < bord(k, r)) k -= 1;
  else if (xs >= bord(k + 1, r)) k += 1;
  const a = bord(k, r), b = bord(k + 1, r);
  const ex = (xs - (a + b) / 2) / ((b - a) / 2 - G);
  const ey = (y - (r + 0.5) * RR) / (RR / 2 - G);
  const d4 = ex * ex * ex * ex + ey * ey * ey * ey;
  const j = hash2(mod(k, NC) + 3.1, mod(r, NR) + 5.7);
  // dessus presque plat, bords arrondis sur la moitié extérieure
  const d = Math.sqrt(Math.sqrt(d4));
  // chaque pierre un peu penchée (tassement), au hasard de la pierre
  const tx = hash2(mod(r, NR) + 1.3, mod(k, NC) + 8.1) - 0.5, ty = hash2(mod(k, NC) + 6.2, mod(r, NR) + 0.4) - 0.5;
  const h = d < 1 ? HS * (0.75 + 0.25 * j) * smooth(1, 0.5, d) + 0.004 * j + 0.004 * (ex * tx + ey * ty) + 0.002 : 0;
  return [h, mod(k, NC), mod(r, NR)];
}
export const pavesH = (x, y) => pierre(x, y)[0];

// couleur (linéaire) d'un point du pavé : granit gris-beige, pierre par
// pierre ; joints sablés sombres ; centre bombé un peu plus clair
function albedo(h, k, r) {
  if (h <= 0) return [0.075, 0.068, 0.058]; // joint de sable sale
  const v = hash2(k + 9.3, r + 1.7), w = hash2(r + 4.4, k + 2.2);
  const b = (0.14 + 0.09 * v) * (0.88 + 0.12 * Math.min(1, h / HS));
  return [b * (1.02 + 0.06 * w), b, b * (0.93 - 0.05 * w)];
}

export function makePavesTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const e = PER / S;
  const L = [0.3, 0.4, 0.866]; // lumière moyenne venue du ciel
  for (let py = 0; py < S; py++) {
    for (let px = 0; px < S; px++) {
      // flipY de three : le haut du canvas = v = 1
      const x = (px + 0.5) * e, y = (S - py - 0.5) * e;
      const [h, k, r] = pierre(x, y);
      const dx = (pavesH(x + e, y) - pavesH(x - e, y)) / (2 * e);
      const dy = (pavesH(x, y + e) - pavesH(x, y - e)) / (2 * e);
      const nl = Math.hypot(dx, dy, 1);
      const sh = Math.min(1.3, Math.max(0.4, ((-dx * L[0] - dy * L[1] + L[2]) / nl) / L[2]));
      const col = albedo(h, k, r);
      const o = (py * S + px) * 4;
      for (let i = 0; i < 3; i++) img.data[o + i] = Math.round(255 * Math.pow(Math.min(1, col[i] * sh), 1 / 2.2));
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

const PAVES_GLSL = /* glsl */ `
float pvHash(vec2 c) {
  vec3 p3 = fract(vec3(c.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float pvBord(float k, float r) { return k * ${CW} + (pvHash(vec2(mod(k, ${NC}.0), mod(r, ${NR}.0))) - 0.5) * ${CW * 0.5}; }
// x : hauteur, yz : pierre (k, r) ramenée à la période
vec3 pvPierre(vec2 m) {
  float r = floor(m.y / ${RR});
  float xs = m.x + (mod(r, 2.0) > 0.5 ? ${CW / 2} : 0.0);
  float k = floor(xs / ${CW});
  if (xs < pvBord(k, r)) k -= 1.0;
  else if (xs >= pvBord(k + 1.0, r)) k += 1.0;
  float a = pvBord(k, r), b = pvBord(k + 1.0, r);
  float ex = (xs - (a + b) * 0.5) / ((b - a) * 0.5 - ${G});
  float ey = (m.y - (r + 0.5) * ${RR}) / (${RR / 2 - G});
  float d4 = ex * ex * ex * ex + ey * ey * ey * ey;
  vec2 kr = vec2(mod(k, ${NC}.0), mod(r, ${NR}.0));
  float j = pvHash(kr + vec2(3.1, 5.7));
  float d = sqrt(sqrt(d4));
  float tx = pvHash(vec2(kr.y + 1.3, kr.x + 8.1)) - 0.5, ty = pvHash(vec2(kr.x + 6.2, kr.y + 0.4)) - 0.5;
  float h = d < 1.0 ? ${HS} * (0.75 + 0.25 * j) * smoothstep(1.0, 0.5, d) + 0.004 * j + 0.004 * (ex * tx + ey * ty) + 0.002 : 0.0;
  return vec3(h, kr);
}
`;

// Patch à enchaîner APRÈS celui de la chaussée mouillée (render/road.js) :
// la flaque aplatit ensuite la normale, comme sur l'image cuite.
// full : marche du rayon complète (palier Élevé) ; sinon (Moyen) un seul
// décalage de parallaxe borné + la normale du relief, ~4 évaluations.
export const pavesReliefPatch = (full) => (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${PAVES_GLSL}`)
    .replace('#include <map_fragment>', `#include <map_fragment>
float pvK = 0.0;
vec3 pvN = vec3(0.0);
#ifdef USE_MAP
{
  // mètres monde (uv = monde / 2,4)
  vec2 m = vMapUv * ${PER};
  vec2 s0 = dFdx(m), s1 = dFdy(m);
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec3 Nv = normalize(vNormal);
  vec3 q1p = cross(q1, Nv), q0p = cross(Nv, q0);
  vec3 Tv = q1p * s0.x + q0p * s1.x;
  vec3 Bv = q1p * s0.y + q0p * s1.y;
  // relief jusqu'à ~3 cm par pixel (rangs de 15 cm), image cuite au-delà
  pvK = 1.0 - smoothstep(0.016, 0.032, max(length(s0), length(s1)));
  if (pvK > 0.0) {
    Tv = normalize(Tv);
    Bv = normalize(Bv);
    vec3 Vv = -normalize(vViewPosition);
    vec3 Vt = vec3(dot(Vv, Tv), dot(Vv, Bv), max(dot(Vv, Nv), 0.12));
    const float RH = ${PAVES_RH};
    vec2 p = m;
    ${full ? `
    int steps = int(mix(16.0, 6.0, Vt.z));
    vec2 dm = -Vt.xy / Vt.z * (RH / float(steps));
    float dz = RH / float(steps);
    float z = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= steps || z >= RH - pvPierre(p).x) break;
      p += dm; z += dz;
    }
    vec2 st = -dm;
    float sz = -dz;
    for (int i = 0; i < 4; i++) {
      st *= 0.5; sz *= 0.5;
      p += st; z += sz;
      if (z >= RH - pvPierre(p).x) { st = -abs(st) * sign(dm); sz = -abs(sz); }
      else { st = abs(st) * sign(dm); sz = abs(sz); }
    }` : `
    p -= Vt.xy * (RH - pvPierre(m).x) * 0.7;`}
    vec3 pk = pvPierre(p);
    const float e = 0.004;
    float dhx = (pvPierre(p + vec2(e, 0.0)).x - pk.x) / e;
    float dhy = (pvPierre(p + vec2(0.0, e)).x - pk.x) / e;
    vec3 nt = normalize(vec3(-dhx, -dhy, 1.0));
    pvN = normalize(Tv * nt.x + Bv * nt.y + Nv * nt.z);
    // couleur (mêmes formules que albedo())
    vec3 alb = vec3(0.075, 0.068, 0.058);
    if (pk.x > 0.0) {
      float v = pvHash(pk.yz + vec2(9.3, 1.7)), w = pvHash(vec2(pk.z + 4.4, pk.y + 2.2));
      float b = (0.14 + 0.09 * v) * (0.88 + 0.12 * min(1.0, pk.x / ${HS}));
      alb = vec3(b * (1.02 + 0.06 * w), b, b * (0.93 - 0.05 * w));
    }
    // diffuseColor vaut déjà couleur × image ; on remplace l'image
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * alb, pvK);
  }
}
#endif`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (pvK > 0.0) normal = normalize(mix(normal, pvN, pvK));`);
};
