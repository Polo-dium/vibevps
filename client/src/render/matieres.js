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
    const get = (suf) => loader.loadAsync(`/matieres/${name}_${suf}.webp`);
    Promise.all([get('c'), get('n')]).then(([c, n]) => {
      for (const t of [c, n]) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
      }
      c.colorSpace = THREE.SRGBColorSpace;
      s.mean.value.copy(meanColor(c.image));
      s.c.value = c;
      s.n.value = n;
      for (const f of s.onLoad ?? []) f(c, n);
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
// layers = autres matières mêlées à celle-ci : [{ name, w, size, bump, mix,
// chroma }], `w` = expression GLSL du poids (0 à 1), évaluée après
// color_fragment : `LAND_W` (carte d'occupation du sol de greens.js : x
// pelouse, y sous-bois, z stabilisé ; vec3(0) sans elle) et `MAT_GREEN`
// (verdeur de la couleur de sommet) y sont disponibles. La matière de base
// prend le reste (1 − somme).
// wall = true : matériau de MUR — projection sur le plan de la face (le long
// du mur × hauteur, normale monde par sommet), relief dans ce plan ; `mask`
// = expression GLSL (0 à 1) qui dose le tout (ex. façades : pas sur les
// vitres) ; le bloc couleur se pose juste avant alphamap_fragment, APRÈS les
// patchs qui réécrivent diffuseColor (facade.js).
export function withMatiere(mat, name, opts = {}) {
  if (!matieresOn()) return mat;
  const L = [{ name, ...opts, w: null }, ...(opts.layers ?? [])].map((l) => ({
    name: l.name, w: l.w, size: l.size ?? 4, bump: l.bump ?? 0.6, mix: l.mix ?? 1,
    chroma: l.chroma ?? 1, s: setOf(l.name),
  }));
  for (const l of L) l.s.wanted = true;
  const far = opts.far ?? 60;
  const wall = !!opts.wall;
  const mask = opts.mask ?? '1.0';
  const f = (v) => Number(v).toFixed(3);
  const prev = mat.userData.shaderPatch;
  const key = (mat.userData.shaderPatchKey ?? 'm') + '|mat-' + L.map((l) => l.name).join('+') + (wall ? '|mur' : '') + (opts.local ? '|loc' : '');
  const patch = (sh) => {
    prev?.(sh);
    L.forEach((l, i) => {
      sh.uniforms['matC' + i] = l.s.c;
      sh.uniforms['matN' + i] = l.s.n;
      sh.uniforms['matM' + i] = l.s.mean;
      sh.uniforms['matO' + i] = l.s.on;
    });
    const decl = L.map((_, i) => `uniform sampler2D matC${i}, matN${i};\nuniform vec3 matM${i};\nuniform float matO${i};\nfloat matW${i};`).join('\n');
    // poids : couches explicites, puis la base prend le reste
    const weights = L.slice(1).map((l, j) => `matW${j + 1} = clamp(${l.w}, 0.0, 1.0);`).join('\n  ')
      + `\n  { float t = ${L.slice(1).map((_, j) => `matW${j + 1}`).join(' + ') || '0.0'};`
      + (L.length > 1 ? ` if (t > 1.0) { ${L.slice(1).map((_, j) => `matW${j + 1} /= t;`).join(' ')} t = 1.0; }` : '')
      + ` matW0 = 1.0 - t; }`;
    const colorTerms = L.map((l, i) => `  if (matW${i} > 0.004) {
    vec3 mc = matColor(matC${i}, matM${i}, matUV / ${f(l.size)}) / max(matM${i}, vec3(0.01));
    mc = mix(vec3(dot(mc, vec3(0.3, 0.59, 0.11))), mc, ${f(l.chroma)});
    mmod += matW${i} * mix(vec3(1.0), clamp(mc, 0.0, 2.5), matO${i} * ${f(l.mix)});
  } else mmod += matW${i} * vec3(1.0);`).join('\n');
    const normTerms = L.map((l, i) => `  if (matW${i} > 0.004) mslope += matW${i} * matO${i} * ${f(l.bump)} * matNormal(matN${i}, matC${i}, matM${i}, matUV / ${f(l.size)}).xy;`).join('\n');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMatP;\nvarying vec3 vMatN;\nvarying float vMatD;')
      .replace('#include <project_vertex>', `#include <project_vertex>
{
  vec4 mwp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    mwp = instanceMatrix * mwp;
  #endif
  vMatP = ${opts.local ? 'mwp.xyz' : '(modelMatrix * mwp).xyz'};
  vMatN = mat3(modelMatrix) * objectNormal;
  vMatD = -mvPosition.z;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#ifndef LAND_W
#define LAND_W vec3(0.0)
#endif
varying vec3 vMatP;
varying vec3 vMatN;
varying float vMatD;
float matMask;
vec2 matUV;
vec3 matTw, matTb; // directions monde des deux axes de la projection (sol : x, z ; mur : le long, vertical)
${decl}
// anti-répétition : deux relevés (le 2e tourné de ~37° et décalé), mêlés
// selon une tache très basse fréquence lue dans l'image elle-même (biais de mip)
const mat2 matR = mat2(0.8, -0.6, 0.6, 0.8);
float matMixW(sampler2D c, vec3 m, vec2 uv) { return smoothstep(0.45, 0.55, texture2D(c, uv * 0.031 + 0.17, 6.0).g / max(m.g, 0.01) * 0.5); }
vec2 matUv2(vec2 uv) { return matR * uv * 0.83 + vec2(0.37, 0.61); }
vec3 matColor(sampler2D c, vec3 m, vec2 uv) { return mix(texture2D(c, uv).rgb, texture2D(c, matUv2(uv)).rgb, matMixW(c, m, uv)); }
vec3 matNormal(sampler2D n, sampler2D c, vec3 m, vec2 uv) {
  vec3 a = texture2D(n, uv).xyz * 2.0 - 1.0;
  vec3 b = texture2D(n, matUv2(uv)).xyz * 2.0 - 1.0;
  b.xy = b.xy * matR; // pente ramenée dans le repère du monde (transposée)
  return mix(a, b, matMixW(c, m, uv));
}
float matFade() { return 1.0 - smoothstep(${f(far * 0.45)}, ${f(far)}, vMatD); }`)
      .replace(wall ? '#include <alphamap_fragment>' : '#include <color_fragment>', `${wall ? '' : '#include <color_fragment>'}
{
  ${wall ? `vec2 mh = vMatN.xz; float ml = length(mh);
  if (ml > 0.7 * length(vMatN)) { // face verticale : le long du mur × hauteur
    matTw = vec3(-mh.y, 0.0, mh.x) / ml; matTb = vec3(0.0, 1.0, 0.0);
    matUV = vec2(dot(vMatP, matTw), vMatP.y);
  } else { // dessus / dessous (corniche, appui, chaperon) : comme un sol
    matTw = vec3(1.0, 0.0, 0.0); matTb = vec3(0.0, 0.0, 1.0);
    matUV = vMatP.xz;
  }` : `matTw = vec3(1.0, 0.0, 0.0); matTb = vec3(0.0, 0.0, 1.0);
  matUV = vMatP.xz;`}
  matMask = clamp(${mask}, 0.0, 1.0);
  #ifdef USE_COLOR
    float MAT_GREEN = smoothstep(0.01, 0.06, vColor.g - max(vColor.r, vColor.b));
  #else
    float MAT_GREEN = 0.0;
  #endif
  ${weights}
  if (matFade() * matMask <= 0.0) { ${L.map((_, i) => `matW${i} = 0.0;`).join(' ')} } // loin : aucune lecture
  vec3 mmod = vec3(0.0);
${colorTerms}
  diffuseColor.rgb *= mix(vec3(1.0), mmod, matFade() * matMask);
}
${wall ? '#include <alphamap_fragment>' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // relief des granulats : plan du sol (x, z du monde) ramené dans la vue
  vec2 mslope = vec2(0.0);
${normTerms}
  vec3 mT = normalize((viewMatrix * vec4(matTw, 0.0)).xyz);
  vec3 mB = normalize((viewMatrix * vec4(matTb, 0.0)).xyz);
  normal = normalize(normal + (mslope.x * mT + mslope.y * mB) * matFade() * matMask);
}`);
  };
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = key;
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => key;
  return mat;
}

// Remplace la texture d'un matériau dont les UV sont DÉJÀ en mètres (murs des
// jardins : m / 3) par la photo `name` et ses normales, dès qu'elles sont
// chargées (une recompilation de ce seul matériau). La texture peinte reste
// en attendant, et pour toujours au palier Bas.
// normalOnly = garder la texture peinte, ne prendre de la photo que son relief.
export function swapMap(mat, name, { color = 0xffffff, normalScale = 1, normalOnly = false } = {}) {
  if (!matieresOn()) return mat;
  const s = setOf(name);
  s.wanted = true;
  (s.onLoad ??= []).push((c, n) => {
    // au palier Élevé, enhance.js a remplacé le matériau par une copie PBR
    for (const m of new Set([mat, mat.userData.enhanced].filter(Boolean))) {
      if (!normalOnly) { m.map = c; m.color.set(color); }
      m.normalMap = n;
      m.normalScale.set(normalScale, normalScale);
      if (m.isMeshStandardMaterial) { m.roughnessMap = null; m.roughness = 0.92; }
      m.needsUpdate = true;
    }
  });
  return mat;
}
