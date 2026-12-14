import * as THREE from 'three';
import { detail } from './detail.js';

// MATIÈRES DE PRÈS (14/12/2026, demande de Polo : « l'effet waouh en se
// déplaçant », la règle zéro fichier est assouplie) — textures 1024 px
// couleur + normales (`client/public/matieres/<nom>_c.jpg` / `_n.jpg`,
// fabriquées par tools/matieres/gen.py en attendant des scans CC0), posées
// EN COORDONNÉES MONDE sur les sols proches, PAR-DESSUS la texture d'origine :
// la couleur module la teinte (ramenée à sa moyenne, la chaussée garde sa
// teinte, ses traces de roues et ses flaques), les normales font accrocher la
// lumière aux granulats. Fondu au-delà de `far` mètres (pas de moiré).
// Chargées EN FOND, quelques secondes après l'entrée en jeu : les shaders
// sont compilés dès le départ avec des textures neutres d'1 pixel, l'arrivée
// des vraies images ne recompile rien (uniformes partagés). Paliers Moyen et
// Élevé ; `?nomatieres` coupe (banc A/B).

const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
WHITE.needsUpdate = true;
const FLAT = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
FLAT.needsUpdate = true;

const sets = new Map(); // nom → { c, n, mean, on }
export const matieresOn = () => detail.level !== 'bas' && !/[?&]nomatieres/.test(location.search);

function setOf(name) {
  if (sets.has(name)) return sets.get(name);
  const s = { c: { value: WHITE }, n: { value: FLAT }, mean: { value: new THREE.Color(1, 1, 1) }, on: { value: 0 }, wanted: false };
  sets.set(name, s);
  return s;
}

let loader = null;
let started = false;
// Charge toutes les matières demandées, l'une après l'autre (pas de pic de
// bande passante au démarrage), puis les fait apparaître en fondu
export function startMatieres(renderer) {
  if (started || !matieresOn()) return;
  started = true;
  loader ??= new THREE.TextureLoader();
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 4);
  const queue = [...sets.entries()].filter(([, s]) => s.wanted);
  const next = () => {
    const item = queue.shift();
    if (!item) return;
    const [name, s] = item;
    const get = (suf) => loader.loadAsync(`/matieres/${name}_${suf}.jpg`);
    Promise.all([get('c'), get('n')]).then(([c, n]) => {
      for (const t of [c, n]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
      }
      c.colorSpace = THREE.SRGBColorSpace;
      s.mean.value.copy(meanColor(c.image));
      s.c.value = c;
      s.n.value = n;
      // fondu d'apparition (une seconde)
      const t0 = performance.now();
      const fade = () => {
        s.on.value = Math.min(1, (performance.now() - t0) / 1000);
        if (s.on.value < 1) requestAnimationFrame(fade);
      };
      fade();
    }).catch(() => {}).finally(() => setTimeout(next, 150));
  };
  next();
}

// couleur moyenne (linéaire) de l'image : le détail est divisé par elle,
// il module sans assombrir ni teinter la matière d'origine
function meanColor(img) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 16;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += lin(d[i]); gg += lin(d[i + 1]); b += lin(d[i + 2]); }
  const n = d.length / 4;
  return new THREE.Color(r / n, gg / n, b / n);
}

// Pose la matière `name` sur un matériau de SOL (faces vers le haut), en
// chaînant le patch de shader existant (userData.shaderPatch : chaussée
// mouillée, pavés…) — enhance.js le reprendra tel quel au palier Élevé.
// size = mètres par tuile ; bump = force du relief ; mix = part du détail ;
// chroma = part de la teinte de l'image (0 = sa seule lumière).
export function withMatiere(mat, name, { size = 4, bump = 0.6, mix = 1, far = 60, chroma = 1 } = {}) {
  if (!matieresOn()) return mat;
  const s = setOf(name);
  s.wanted = true;
  const prev = mat.userData.shaderPatch;
  const key = (mat.userData.shaderPatchKey ?? 'm') + '|mat-' + name;
  const patch = (sh) => {
    prev?.(sh);
    sh.uniforms.matC = s.c;
    sh.uniforms.matN = s.n;
    sh.uniforms.matMean = s.mean;
    sh.uniforms.matOn = s.on;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMatW;\nvarying float vMatD;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMatW = (modelMatrix * vec4(transformed, 1.0)).xz;\nvMatD = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D matC, matN;
uniform vec3 matMean;
uniform float matOn;
varying vec2 vMatW;
varying float vMatD;
// anti-répétition : deux relevés (le 2e tourné de ~37° et décalé), mêlés
// selon une tache très basse fréquence lue dans l'image elle-même
const mat2 matR = mat2(0.8, -0.6, 0.6, 0.8);
// tache très basse fréquence : l'image elle-même, relue très floue (biais de mip)
float matMixW(vec2 uv) { return smoothstep(0.45, 0.55, texture2D(matC, uv * 0.031 + 0.17, 6.0).g / max(matMean.g, 0.01) * 0.5); }
vec2 matUv2(vec2 uv) { return matR * uv * 0.83 + vec2(0.37, 0.61); }
vec3 matColor(vec2 uv) { return mix(texture2D(matC, uv).rgb, texture2D(matC, matUv2(uv)).rgb, matMixW(uv)); }
vec3 matNormal(vec2 uv) {
  vec3 a = texture2D(matN, uv).xyz * 2.0 - 1.0;
  vec3 b = texture2D(matN, matUv2(uv)).xyz * 2.0 - 1.0;
  b.xy = b.xy * matR; // pente ramenée dans le repère du monde (transposée)
  return mix(a, b, matMixW(uv));
}
float matFade() { return matOn * (1.0 - smoothstep(${(far * 0.45).toFixed(1)}, ${far.toFixed(1)}, vMatD)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 mc = matColor(vMatW / ${size.toFixed(2)}) / max(matMean, vec3(0.01));
  // chroma < 1 : on garde surtout la lumière de l'image, pas sa teinte
  mc = mix(vec3(dot(mc, vec3(0.3, 0.59, 0.11))), mc, ${chroma.toFixed(2)});
  diffuseColor.rgb *= mix(vec3(1.0), clamp(mc, 0.0, 2.5), matFade() * ${mix.toFixed(2)});
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // relief des granulats : plan du sol (x, z du monde) ramené dans la vue
  vec3 mtn = matNormal(vMatW / ${size.toFixed(2)});
  vec3 mT = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vec3 mB = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  normal = normalize(normal + (mtn.x * mT + mtn.y * mB) * ${bump.toFixed(2)} * matFade());
}`);
  };
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = key;
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => key;
  return mat;
}
