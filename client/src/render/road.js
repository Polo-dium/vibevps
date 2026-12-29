import { dampFloor, rainAmount } from '../world/weather.js';

// CHAUSSÉE MOUILLÉE ET FLAQUES : patch de shader des sols de rue (asphalte,
// pavés). Après une averse (horloge partagée de world/weather.js), la
// chaussée fonce et devient satinée, puis sèche lentement ; des flaques —
// surtout le long des caniveaux — deviennent de vrais miroirs du ciel au
// palier Élevé (rugosité ~0 → reflets de scene.environment). Aux autres
// paliers, elles restent des zones sombres. Aucun coût hors du shader.

const wet = { value: 0 };
// RONDS DE PLUIE dans les flaques (07/12/2026) : heure et force de l'averse
const rippleT = { value: 0 }, rippleRain = { value: 0 };
/** uniformes partagés de la pluie au sol (bellecourSol.js) */
export const PLUIE_U = { roadWet: wet, roadTime: rippleT, roadRain: rippleRain };
export const roadWetness = () => wet.value; // (gerbes d'eau des impacts : impacts.js)

// Séchage : monte en ~30 s sous la pluie, sèche en ~4 min
export function tickRoadWetness(dt) {
  rippleT.value = (performance.now() / 1000) % 1000;
  rippleRain.value = Math.min(1, rainAmount() * 1.4);
  if (globalThis.__forceWet != null) { wet.value = globalThis.__forceWet; return; } // (débogage)
  const target = rainAmount() > 0.05 ? 1 : dampFloor(); // couvert lyonnais : humide
  const rate = target > wet.value ? 1 / 30 : 1 / 240;
  wet.value += Math.sign(target - wet.value) * Math.min(Math.abs(target - wet.value), dt * rate);
}

// Chaussée détrempée d'un coup (arrivée dans l'arène sous l'orage) : rend
// l'ancienne valeur, à rétablir en repartant.
export function setRoadWetness(v) {
  const prev = wet.value;
  wet.value = Math.max(0, Math.min(1, v));
  return prev;
}

const NOISE = /* glsl */ `
uniform float roadWet, roadTime, roadRain;
varying vec2 vRoadW;
float roadHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float roadNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(roadHash(i), roadHash(i + vec2(1, 0)), f.x),
             mix(roadHash(i + vec2(0, 1)), roadHash(i + vec2(1, 1)), f.x), f.y);
}`;

// gutter : u de la texture = travers de la chaussée (0..1) → flaques au bord
// flood : flaques plus nombreuses (arène détrempée : 0,15)
export function roadShaderPatch(gutter, flood = 0) {
  return (shader) => {
    shader.uniforms.roadWet = wet;
    shader.uniforms.roadTime = rippleT;
    shader.uniforms.roadRain = rippleRain;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoadW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
float roadPuddle = 0.0;
#ifdef USE_MAP
{
  vec2 q = vMapUv * ${gutter ? 'vec2(2.6, 2.4)' : 'vec2(0.7)'};
  float n = roadNoise(q) * 0.62 + roadNoise(q * 3.7 + 11.0) * 0.38;
  ${gutter ? 'float edge = max(smoothstep(0.16, 0.0, vMapUv.x), smoothstep(0.84, 1.0, vMapUv.x));' : 'float edge = 0.0;'}
  float th = mix(0.88, 0.7, roadWet) - edge * 0.22 - ${flood.toFixed(3)} * roadWet;
  roadPuddle = smoothstep(th, th + 0.05, n);
  diffuseColor.rgb *= mix(1.0, 0.6, max(roadWet * 0.75, roadPuddle * 0.9));
}
#endif
// Ronds de pluie : une goutte par cellule de ~45 cm, un anneau qui s'élargit
float roadRipple = 0.0;
vec2 roadRipDir = vec2(0.0);
if (roadRain > 0.02 && roadPuddle > 0.02) {
  vec2 rp = vRoadW * 2.2;
  vec2 ci = floor(rp), cf = fract(rp) - 0.5;
  float h = roadHash(ci);
  float ph = fract(roadTime * (0.8 + 0.6 * h) + h * 7.0);
  vec2 c = vec2(roadHash(ci + 1.3), roadHash(ci + 2.7)) * 0.36 - 0.18;
  vec2 dv = cf - c;
  float d = length(dv);
  float ring = smoothstep(0.045, 0.0, abs(d - ph * 0.4)) * (1.0 - ph) * step(h, 0.15 + 0.8 * roadRain);
  roadRipple = ring * roadPuddle;
  roadRipDir = dv / max(d, 1e-3);
  diffuseColor.rgb += roadRipple * 0.07;
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(mix(normal, nonPerturbedNormal, roadPuddle));
if (roadRipple > 0.0) normal = normalize(normal + (viewMatrix * vec4(roadRipDir.x, 0.0, roadRipDir.y, 0.0)).xyz * roadRipple * 0.5);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.26, roadWet * 0.8);
roughnessFactor = mix(roughnessFactor, 0.03, roadPuddle);`)
      // Reflet rasant = les façades d'en face, pas le ciel : on l'assombrit
      // (le ciel ne se reflète que vers le haut de la flaque)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 rv = reflect(-geometryViewDir, normal);
  float ry = inverseTransformDirection(rv, viewMatrix).y;
  float sky = smoothstep(0.18, 0.5, ry);
  vec3 bati = vec3(0.13, 0.12, 0.11) * dot(reflectedLight.indirectSpecular, vec3(0.33)) * 1.6;
  reflectedLight.indirectSpecular = mix(bati, reflectedLight.indirectSpecular, sky);
}`);
  };
}
