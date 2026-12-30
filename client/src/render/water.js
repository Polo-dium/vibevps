import { AIR_U, AIR_PARS, airDe } from './air.js';
import * as THREE from 'three';
import { makeRand } from '../world/layout.js';
import { ROTOR } from './ventRotor.js';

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
  // pas de NEIGE au sol sur un fleuve (atmosphere.js) : la face plate tournée
  // vers le ciel se faisait blanchir par plaques à bords nets (16/12/2026)
  mat.defines = { NO_SNOW: '' };
  // vu d'avion (> 1 km), le fond du lit (1 m plus bas) perçait l'eau en
  // bandes : la profondeur n'y est plus précise qu'au mètre. Quelques pas de
  // profondeur d'avance pour l'eau — rien de visible de près (16/12/2026)
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = 0;
  mat.polygonOffsetUnits = -6;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.waveMap = { value: waveMap };
    shader.uniforms.waveTime = time;
    shader.uniforms.waterNight = night;
    shader.uniforms.shoreMap = shore;
    shader.uniforms.shoreInfo = shoreInfo;
    shader.uniforms.uRefl = refl.tex;
    shader.uniforms.uReflP = refl.p;
    shader.uniforms.uReflOn = refl.on; Object.assign(shader.uniforms, ROTOR);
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
        vec3 wWaterN = vec3(0.0, 1.0, 0.0); float wRot = 0.0; uniform vec4 uRotor[2]; uniform float uRotorT;
        // distance normalisée à la rive (0 = berge/pile, 1 = ≥ 16 m)
        float shoreD(vec2 p) {
          return texture2D(shoreMap, (p + shoreInfo.x) / shoreInfo.y).r;
        }
        // EAU DORMANTE (16/12/2026) : 1 sur les plans d'eau qui ne touchent
        // pas le bord de la carte (lac de la Tête d'Or), 0 sur les fleuves
        float stillW(vec2 p) {
          return shoreInfo.z > 0.5 && max(abs(p.x), abs(p.y)) < shoreInfo.x - 8.0 ? texture2D(shoreMap, (p + shoreInfo.x) / shoreInfo.y).g : 0.0;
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
        // (16/12/2026) rides ÉTIRÉES dans le sens du courant (lecture
        // anisotrope : 2,3 fois plus longues en z) et moins hautes — la Saône
        // et le Rhône sont lisses et miroitants, la grande houle d'avant
        // faisait une mer agitée
        // eau dormante (lac) : rides rondes, qui dérivent à peine sous le vent
        float wSt = stillW(p);
        vec3 n1 = texture2D(waveMap, p * mix(vec2(0.05, 0.022), vec2(0.034), wSt) - waveTime * mix(vec2(0.003, 0.016), vec2(0.004, 0.003), wSt)).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(waveMap, p * mix(vec2(0.17, 0.08), vec2(0.12), wSt) - waveTime * mix(vec2(-0.008, 0.05), vec2(-0.007, 0.006), wSt)).xyz * 2.0 - 1.0;
        // chaque couche s'efface quand un pixel couvre plusieurs de ses rides
        // (empreinte du pixel au sol, en mètres) : sinon, au loin et en rasant,
        // le motif se repliait en plaques à bords nets
        float wFp = max(length(dFdx(vWaterPos.xz)), length(dFdy(vWaterPos.xz)));
        vec2 slope = n1.xy * 0.12 * (1.0 - smoothstep(0.35, 1.4, wFp))
                   + n2.xy * 0.085 * (1.0 - smoothstep(0.08, 0.35, wFp));
        // SOUFFLE DU ROTOR (ventRotor.js) : cercles serrés qui filent vers l'extérieur sous un hélicoptère
        wRot = 0.0; for (int i = 0; i < 2; i++) { vec4 R = uRotor[i]; if (R.w > 0.0) { vec2 d = p - R.xz; float r = length(d); if (r < 34.0) {
          float k = R.w * smoothstep(1.0, 5.0, r) * (1.0 - smoothstep(13.0, 34.0, r)), g = n2.x * 5.0 + n1.y * 3.0, f = r - uRotorT * 8.0; vec2 u = d / max(r, 0.3); // (le motif file avec le rayon : pas de décalage selon la direction, qui se déchirerait avec le temps)
          float e1 = texture2D(waveMap, u * 0.62 + vec2(f * 0.043, f * 0.017)).x, e2 = texture2D(waveMap, u * 1.9 + vec2(f * 1.3 * 0.11, 0.4 - f * 1.3 * 0.05)).y;
          wRot = max(wRot, k * (0.12 + 0.88 * smoothstep(0.50, 0.78, e1 * 0.55 + e2 * 0.55 + 0.05 * sin(r * 1.6 - uRotorT * 12.0))));
          slope += d / max(r, 0.3) * k * (0.34 * sin(r * 2.3 - uRotorT * 15.0 + g) + 0.16 * sin(r * 5.1 - uRotorT * 27.0 - g)) * (1.0 - smoothstep(0.3, 1.1, wFp)); } } }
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
    Object.assign(shader.uniforms, { uAirHaut: AIR_U.uAirHaut, uAirTon: AIR_U.uAirTon, uAirOeil: AIR_U.uAirOeil }); // (air.js : les fleuves restaient noirs vus de très haut)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${AIR_PARS}`).replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${airDe('vWaterPos')}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      {
        vec3 vdir = normalize(vWaterPos - cameraPosition);
        vec3 rdir = reflect(vdir, wWaterN);
        // (16/12/2026) passage ciel → quais en DÉGRADÉ et pas tout à fait
        // jusqu'au sombre : avec un seuil net, chaque ride basculait d'un côté
        // ou de l'autre (grandes taches ciel / pierre)
        // eau dormante (lac de la Tête d'Or) : la rive d'en face est boisée,
        // le rayon réfléchi rasant y rencontre la lisière (≈ 4° au-dessus de
        // l'horizon à 300 m) et pas le ciel — sinon le fond du lac sortait
        // en bande beige, comme une plage
        // éclat du soleil et de la lune borné : une ride pile dans l'axe valait des
        // centaines, et le bloom en faisait un carré lumineux posé sur l'eau
        reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.8));
        float wStill = stillW(vWaterPos.xz);
        float sky = smoothstep(-0.04, 0.3, rdir.y - 0.07 * wStill);
        // CIEL REFLÉTÉ EN DÉGRADÉ (16/12/2026) : la carte d'environnement a un
        // horizon NET (ciel clair / sol sombre) ; chaque ride montrait l'un ou
        // l'autre à bord franc — des plaques claires sur tout le fleuve. Ciel
        // analytique : couleur de la brume à l'horizon (météo, heure) vers un
        // zénith plus profond, Fresnel de Schlick ; l'environnement ne garde
        // que 25 % (les reflets du soleil restent dans directSpecular)
        #ifdef USE_FOG
          vec3 wHor = fogColor;
        #else
          vec3 wHor = vec3(0.62, 0.7, 0.78);
        #endif
        wHor = mix(wHor, vec3(0.3, 0.4, 0.42) * dot(wHor, vec3(0.33)) * 1.6, 0.3); // l'eau verte teinte le reflet
        vec3 wSky = mix(wHor * 0.72, wHor * 0.48 + vec3(0.0, 0.025, 0.07) * (1.0 - waterNight), smoothstep(0.02, 0.7, rdir.y));
        float wF = 0.025 + 0.975 * pow(clamp(1.0 - dot(-vdir, wWaterN), 0.0, 1.0), 5.0);
        reflectedLight.indirectSpecular = mix(wSky * wF, reflectedLight.indirectSpecular, 0.3);
        vec3 bank = mix(vec3(0.16, 0.15, 0.12), vec3(0.11, 0.12, 0.09), wStill) * dot(reflectedLight.indirectSpecular, vec3(0.33)) * 2.2;
        reflectedLight.indirectSpecular = mix(mix(bank, reflectedLight.indirectSpecular, 0.3), reflectedLight.indirectSpecular, sky);
        // façades et quais d'en face : le cube relu depuis son point de prise,
        // le rayon réfléchi supposé rencontrer le décor à ~250 m
        if (uReflOn > 0.5) {
          vec3 rq = normalize(vWaterPos + rdir * 250.0 - uReflP);
          // flou : trois relevés décalés par les rides (le reflet tremble)
          vec3 jt = vec3(wWaterN.x, 0.0, wWaterN.z) * 0.6;
          vec4 rc = (textureCube(uRefl, rq) + textureCube(uRefl, normalize(rq + jt * 0.05)) + textureCube(uRefl, normalize(rq - jt * 0.05))) / 3.0;
          float fr = 0.04 + 0.96 * pow(clamp(1.0 - dot(-vdir, wWaterN), 0.0, 1.0), 5.0);
          vec3 rcol = rc.rgb / max(rc.a, 1e-3);
          // seulement les reflets RASANTS sur l'eau éloignée (quais d'en face) :
          // sous les pieds, le rayon réfléchi plonge vers des objets proches
          // que le cube ne place pas au bon endroit
          float graze = (1.0 - smoothstep(0.04, 0.24, rdir.y)) * smoothstep(18.0, 70.0, wDist);
          // seulement ce qui est AU-DESSUS de l'horizon de la photo (façades
          // d'en face) : en dessous, elle a pris l'eau et le sol dans la
          // brume, des plaques pâles à bords nets sur le fleuve
          graze *= smoothstep(-0.025, 0.01, rq.y);
          reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rcol * fr * 1.6, clamp(rc.a, 0.0, 1.0) * 0.85 * graze);
        }
        // OMBRES DE VILLE (ombresVille.js) : à l'ombre des quais, des ponts et
        // des immeubles, l'eau trouble ne diffuse plus le soleil et son reflet
        // du ciel se creuse un peu
        reflectedLight.indirectDiffuse *= mix(0.55, 1.0, cityShRaw);
        reflectedLight.indirectSpecular *= mix(0.78, 1.0, cityShRaw);
        // ÉCUME : liseré au pied des quais et sillage en aval des piles de
        // ponts (échantillons décalés vers l'amont = traîne vers le sud)
        if (shoreInfo.z > 0.5) {
          vec2 p = vWaterPos.xz;
          float d0 = shoreD(p);
          float wake = min(shoreD(p - vec2(0.0, 7.0)), shoreD(p - vec2(0.0, 15.0)) + 0.15);
          float edge = (1.0 - smoothstep(0.0, 0.22, d0)) * (1.0 - stillW(p));
          // pas de traîne en aval des rives sur l'eau dormante (le lac
          // sortait strié de grandes plaques blanches)
          float trail = (1.0 - smoothstep(0.0, 0.3, wake)) * 0.7 * (1.0 - stillW(p));
          // traîne seulement EN AVAL d'un obstacle (pile de pont : la rive est
          // en amont, pas à côté) — le long d'un quai parallèle au courant
          // elle peignait une bande blanche de 5 m (darse de la Confluence,
          // 18/12/2026)
          trail *= smoothstep(0.12, 0.4, d0 - wake);
          // (27/12/2026 : le motif lisait la composante « vers le haut » de la carte, toujours proche de 1 — l'écume
          // sortait en aplat blanc de 10 m devant chaque avancée de quai, bien visible d'hélicoptère)
          // (30/12/2026, Polo : « les motifs sur l'eau » : hors de Lyon la carte des rives n'existe pas, sa lecture bloquée au bord disait « rive »
          // partout — l'écume couvrait le Rhône d'un motif de tissu. Rien hors de la carte ; et le grain se lit tordu, à deux échelles tournées)
          float wDans = 1.0 - smoothstep(shoreInfo.x - 60.0, shoreInfo.x - 8.0, max(abs(p.x), abs(p.y)));
          vec2 pt = p + (texture2D(waveMap, p * 0.013 - waveTime * vec2(0.0, 0.006)).xy - 0.5) * 9.0;
          float n = texture2D(waveMap, pt * vec2(0.23, 0.11) - waveTime * vec2(0.0, 0.07)).y;
          float m = texture2D(waveMap, vec2(pt.x * 0.8 - pt.y * 0.6, pt.x * 0.6 + pt.y * 0.8) * 0.083 + waveTime * vec2(0.01, -0.03)).x;
          float foam = max(edge, trail) * smoothstep(0.52, 0.80, n * 0.58 + m * 0.52) * 0.6 * wDans;
          foam *= 1.0 - smoothstep(40.0, 170.0, wDist);
          reflectedLight.indirectDiffuse += vec3(0.85, 0.9, 0.88) * foam * (1.0 - 0.75 * waterNight);
        }
        reflectedLight.indirectDiffuse += vec3(0.80, 0.86, 0.87) * wRot * 0.34 * (1.0 - 0.75 * waterNight); // embruns au ras de l'eau
        // Contenir les éclats du ciel pour garder lisibles les feux des rives.
        reflectedLight.indirectSpecular *= 1.0 - 0.56 * waterNight;
        reflectedLight.directSpecular *= 1.0 - 0.66 * waterNight;
      }`);
  };
  mat.customProgramCacheKey = () => 'eau-fleuve';
  mat.userData.tick = (dt, n = 0) => { time.value += dt; night.value = globalThis.__forceNight ?? n; }; // (__forceNight : débogage)
  mat.userData.reflets = { rides: { value: waveMap }, temps: time, rive: shore, grille: shoreInfo };
  shared = mat;
  return mat;
}
