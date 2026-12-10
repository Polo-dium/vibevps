import * as THREE from 'three';
import { makeRand } from '../world/layout.js';

// EAU DES FLEUVES (Rhône, Saône) : un seul matériau PBR partagé.
//  - teinte de rivière (vert-gris profond), quasi lisse : le ciel
//    (scene.environment) s'y reflète selon l'angle — très peu à la
//    verticale, beaucoup en rasant (Fresnel du modèle PBR), et le soleil y
//    laisse une traînée d'éclats (spéculaire GGX du soleil, avivée par le
//    bloom du palier Élevé)
//  - vaguelettes : DEUX couches d'une même carte de normales tuilable,
//    échantillonnées en coordonnées MONDE (continuité parfaite d'un
//    polygone OSM à l'autre) et qui dérivent dans deux directions — les
//    rides se croisent comme sur un vrai fleuve
//  - au loin, les rides s'aplatissent et la surface devient un peu plus
//    mate : pas de scintillement, et la brume prend le relais
// Coût : deux lectures de texture par pixel d'eau, aucune passe en plus.

const SIZE = 256;

// Carte de normales calculée ANALYTIQUEMENT depuis une somme de sinus à
// fréquences entières (donc tuilable) — dérivées exactes, pas de bruit
// d'échantillonnage
function waveNormalTexture() {
  const rand = makeRand(918);
  const waves = [];
  for (let i = 0; i < 28; i++) {
    const ang = rand() * Math.PI * 2;
    const f = 1 + Math.floor(rand() * rand() * 14); // surtout des grandes rides
    const kx = Math.round(Math.cos(ang) * f), ky = Math.round(Math.sin(ang) * f);
    if (!kx && !ky) continue;
    waves.push({ kx, ky, a: 1 / Math.pow(Math.hypot(kx, ky), 1.25), ph: rand() * Math.PI * 2 });
  }
  const data = new Uint8Array(SIZE * SIZE * 4);
  const TAU = Math.PI * 2;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let dx = 0, dy = 0;
      for (const w of waves) {
        const p = (TAU * (w.kx * x + w.ky * y)) / SIZE + w.ph;
        const c = Math.cos(p) * w.a * TAU;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      const s = 0.09;
      const nx = -dx * s, ny = -dy * s;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * SIZE + x) * 4;
      data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

let shared = null;
// Distance à la rive (quais + piles de ponts), cuite une fois : écume et
// sillages. Texture R8 en coordonnées monde, branchée après les ponts.
const shore = { value: null };
const shoreInfo = { value: new THREE.Vector4(0, 0, 0, 0) }; // bound, taille, actif
export function setShoreMap(tex, bound, size = bound * 2) {
  shore.value = tex;
  shoreInfo.value.set(bound, size, 1, 0);
}

// REFLET DE LA VILLE (10/12/2026) : le cube photographié par
// world/farCity.js (ville lointaine aux paliers Moyen / Bas, quais et
// façades proches au palier Élevé quand on est près de l'eau) est relu dans
// la direction du rayon réfléchi — les façades d'en face se mirent dans le
// Rhône et la Saône, brisées par les rides.
const refl = { tex: { value: null }, p: { value: new THREE.Vector3() }, on: { value: 0 } };
export function setWaterReflection(tex, p, on) {
  refl.tex.value = tex;
  if (p) refl.p.value.copy(p);
  refl.on.value = on && tex ? 1 : 0;
}

export function riverWaterMaterial() {
  if (shared) return shared;
  const waveMap = waveNormalTexture();
  const time = { value: 0 };
  const night = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1f3a3c,
    roughness: 0.06,
    metalness: 0,
    envMapIntensity: 0.95,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.waveMap = { value: waveMap };
    shader.uniforms.waveTime = time;
    shader.uniforms.waterNight = night;
    shader.uniforms.shoreMap = shore;
    shader.uniforms.shoreInfo = shoreInfo;
    shader.uniforms.uRefl = refl.tex;
    shader.uniforms.uReflP = refl.p;
    shader.uniforms.uReflOn = refl.on;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D waveMap;
        uniform float waveTime;
        varying vec3 vWaterPos;
        uniform float waterNight;
        uniform sampler2D shoreMap;
        uniform vec4 shoreInfo;
        uniform samplerCube uRefl;
        uniform vec3 uReflP;
        uniform float uReflOn;
        vec3 wWaterN = vec3(0.0, 1.0, 0.0);
        // distance normalisée à la rive (0 = berge/pile, 1 = ≥ 16 m)
        float shoreD(vec2 p) {
          return texture2D(shoreMap, (p + shoreInfo.x) / shoreInfo.y).r;
        }`)
      // Rugosité qui monte avec la distance (anti-scintillement)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wDist = length(vWaterPos - cameraPosition);
        roughnessFactor = mix(roughnessFactor, 0.22, smoothstep(40.0, 420.0, wDist));`)
      // Normale : deux couches de rides qui dérivent en sens croisés
      .replace('#include <normal_fragment_maps>', `{
        vec2 p = vWaterPos.xz;
        // les deux fleuves coulent vers le sud (+z) : les rides suivent le
        // fil de l'eau, la petite couche plus vite que la grande
        vec3 n1 = texture2D(waveMap, p * 0.045 - waveTime * vec2(0.004, 0.02)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(waveMap, p * 0.13 - waveTime * vec2(-0.01, 0.055)).xyz * 2.0 - 1.0;
        vec2 slope = n1.xy * 0.26 + n2.xy * 0.16; // fleuve calme : rides fines
        slope *= mix(1.0, 0.18, smoothstep(25.0, 380.0, wDist));
        vec3 wn = normalize(vec3(slope.x, 1.0, slope.y));
        wWaterN = wn;
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
      }`);
  };
  // Les quais d'en face : un reflet RASANT (rayon réfléchi presque à
  // l'horizontale) rencontrerait les façades et la colline de l'autre rive,
  // pas le ciel. On l'assombrit vers une teinte pierre/verdure — c'est ce
  // qui fait « vraie rivière en ville » plutôt que « lac sous le ciel ».
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader) => {
    prev(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 vdir = normalize(vWaterPos - cameraPosition);
        vec3 rdir = reflect(vdir, wWaterN);
        float sky = smoothstep(0.03, 0.2, rdir.y);
        vec3 bank = vec3(0.16, 0.15, 0.12) * dot(reflectedLight.indirectSpecular, vec3(0.33)) * 2.2;
        reflectedLight.indirectSpecular = mix(bank, reflectedLight.indirectSpecular, sky);
        // façades et quais d'en face : le cube relu depuis son point de prise,
        // le rayon réfléchi supposé rencontrer le décor à ~250 m
        if (uReflOn > 0.5) {
          vec3 rq = normalize(vWaterPos + rdir * 250.0 - uReflP);
          // flou : trois relevés décalés par les rides (le reflet tremble)
          vec3 jt = vec3(wWaterN.x, 0.0, wWaterN.z) * 0.6;
          vec4 rc = (textureCube(uRefl, rq) + textureCube(uRefl, normalize(rq + jt * 0.05)) + textureCube(uRefl, normalize(rq - jt * 0.05))) / 3.0;
          float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-vdir, wWaterN), 0.0), 5.0);
          vec3 rcol = rc.rgb / max(rc.a, 1e-3);
          // seulement les reflets RASANTS sur l'eau éloignée (quais d'en face) :
          // sous les pieds, le rayon réfléchi plonge vers des objets proches
          // que le cube ne place pas au bon endroit
          float graze = smoothstep(0.16, 0.03, rdir.y) * smoothstep(25.0, 90.0, wDist);
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rcol * fr * 1.6, clamp(rc.a, 0.0, 1.0) * 0.85 * graze);
        }
        // ÉCUME : liseré au pied des quais et sillage en aval des piles de
        // ponts (échantillons décalés vers l'amont = traîne vers le sud)
        if (shoreInfo.z > 0.5) {
          vec2 p = vWaterPos.xz;
          float d0 = shoreD(p);
          float wake = min(shoreD(p - vec2(0.0, 7.0)), shoreD(p - vec2(0.0, 15.0)) + 0.15);
          float edge = 1.0 - smoothstep(0.0, 0.22, d0);
          float trail = (1.0 - smoothstep(0.0, 0.3, wake)) * 0.7;
          float n = texture2D(waveMap, p * 0.21 - waveTime * vec2(0.0, 0.09)).z;
          float m = texture2D(waveMap, p * 0.07 + waveTime * vec2(0.01, -0.03)).x;
          float foam = max(edge, trail) * smoothstep(0.36, 0.7, n * 0.6 + m * 0.5);
          foam *= 1.0 - smoothstep(60.0, 260.0, wDist);
          reflectedLight.indirectDiffuse += vec3(0.85, 0.9, 0.88) * foam * (1.0 - 0.75 * waterNight);
        }
        // NUIT : fenêtres éclairées et lampadaires des quais se reflètent en
        // colonnes dorées, étirées et brisées par les rides (le rayon
        // réfléchi tremble avec la normale). Colonnes indexées par l'azimut
        // du reflet : une silhouette de ville lointaine, sans rendu en plus.
        if (waterNight > 0.01) {
          float az = atan(rdir.z, rdir.x);
          float band = smoothstep(-0.01, 0.025, rdir.y) * smoothstep(0.17, 0.06, rdir.y);
          float c1 = az * 160.0;
          float h1 = fract(sin(floor(c1) * 91.7) * 43758.5453);
          float win = step(0.58, h1) * (0.4 + 0.6 * fract(h1 * 13.1)) * smoothstep(0.5, 0.15, abs(fract(c1) - 0.5));
          float c2 = az * 34.0;
          float h2 = fract(sin(floor(c2) * 47.3) * 24634.6345);
          float lamp = step(0.55, h2) * smoothstep(0.5, 0.08, abs(fract(c2) - 0.5))
            * smoothstep(-0.01, 0.02, rdir.y) * smoothstep(0.32, 0.08, rdir.y);
          // seulement sur l'eau éloignée (on y voit vraiment les quais en
          // reflet), atténué par l'angle : pas de zébrures sous les pieds
          float far = smoothstep(4.0, 26.0, wDist) * (1.0 - sky * 0.7);
          reflectedLight.indirectSpecular += (vec3(1.0, 0.66, 0.32) * win * band * 0.4 + vec3(1.0, 0.78, 0.5) * lamp * 1.1) * waterNight * far;
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'eau-fleuve';
  mat.userData.tick = (dt, n = 0) => { time.value += dt; night.value = globalThis.__forceNight ?? n; }; // (__forceNight : débogage)
  shared = mat;
  return mat;
}
