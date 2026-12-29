// LA NEIGE DU SOL DE MONTAGNE (29/12/2026, demande de Polo : « avancer sur la neige de Chamonix ») — elle n'était qu'une nappe crème
// sans relief. Ici, tout ce qui la rend lisible, en GLSL, lu par le sol de montagne.js :
//   · congères (5 à 18 m) et vaguelettes de vent à crête vive (sastrugi), en ALTITUDE surtout ; dérivées ANALYTIQUES du bruit :
//     une seule évaluation donne la hauteur et la pente (avant : trois évaluations par différences finies) ;
//   · de près, un vrai scan de neige vierge, et de neige piétinée dans le bourg (Poly Haven, CC0) : pentes en R, G, nuance en B ;
//   · le soleil du jeu est jaune (la pierre de Lyon) : sur la neige il est ramené vers le blanc, sinon elle sort couleur sable ;
//   · crevasses en travers de la pente : elles suivent les LIGNES D'ALTITUDE, largeur en mètres, cœur bleu nuit.
// Tout s'efface quand il passe sous le pixel. Palier Bas : ni scan, ni vaguelettes.
import * as THREE from 'three';
import { matieresOn } from '../render/matieres.js';

const plat = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; };
export const NEIGE_U = { uNeigeN: { value: plat() }, uNeigeT: { value: plat() }, uNeigeOn: { value: 0 } };
export const JOUR = { value: 1 }; // 1 en plein jour, 0 la nuit (posé par montagne.js)

let lance = false;
/** Les deux scans, une fois en jeu ; ils apparaissent en fondu, sans rien recompiler. */
export function chargerNeige(aniso = 4) {
  if (lance || !matieresOn()) return; lance = true;
  const L = new THREE.TextureLoader();
  Promise.all(['neige_n', 'neigefoulee_n'].map((n) => L.loadAsync(`/matieres/${n}.webp`))).then((T) => {
    T.forEach((t, i) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; NEIGE_U[i ? 'uNeigeT' : 'uNeigeN'].value = t; });
    const t0 = performance.now(), monter = () => { NEIGE_U.uNeigeOn.value = Math.min(1, (performance.now() - t0) / 1000); if (NEIGE_U.uNeigeOn.value < 1) requestAnimationFrame(monter); }; monter();
  }).catch(() => {});
}

/** Le soleil jaune ramené vers le blanc sur la neige (`k` : part de neige, expression GLSL). */
export const SOLEIL_NEIGE = (k) => `
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(0.90, 1.0, 1.40), clamp(${k}, 0.0, 1.0) * uJourN);`;

export const NEIGE_PARS = (fin) => /* glsl */ `
        uniform sampler2D uNeigeN, uNeigeT; uniform float uNeigeOn, uJourN;
        vec2 mPente = vec2(0.0); float mCreux = 0.5;
        // bruit de valeur et sa dérivée : x = valeur, yz = pente
        vec3 mNd(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
          float a = mH(i), b = mH(i + vec2(1, 0)), c = mH(i + vec2(0, 1)), k = a - b - c + mH(i + vec2(1, 1));
          return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * vec2(b - a + k * u.y, c - a + k * u.x)); }
        // px : empreinte du pixel (m) ; vent : 0 en vallée, 1 sur les crêtes ; dam : piste damée ; foule : bourg ; cor : sens des stries
        void neigeRelief(vec2 p, float px, float vent, float dam, float foule, vec2 cor) {
          float libre = (1.0 - dam * 0.9) * (1.0 - foule * 0.8);
          float k = libre * (1.0 - smoothstep(1.2, 6.0, px)) * mix(0.42, 1.0, vent);
          if (k > 0.01) { // congères
            const vec2 F = vec2(0.055, 0.125); vec3 d = mNd(p * F + vec2(0.0, p.x * 0.012)), e = mNd(p * F * 2.7 + 19.0);
            mPente += (d.yz * F * 2.1 + e.yz * F * 2.7 * 0.62) * k; mCreux = mix(0.5, d.x * 0.7 + e.x * 0.3, k);
          }
          ${fin ? `
          k = libre * (1.0 - smoothstep(0.10, 0.55, px)) * (0.16 + 0.84 * vent);
          if (k > 0.01) { // vaguelettes du vent d'ouest : une pente douce au vent, une crête vive
            const vec2 F = vec2(0.42, 1.55); vec3 d = mNd(p * F + vec2(0.0, p.x * 0.11)); float r = 2.0 * d.x - 1.0, c = 1.0 - abs(r);
            float zone = smoothstep(0.30, 0.62, mN(p * 0.045 + 5.0)) * k;
            mPente -= sign(r) * 2.0 * d.yz * F * 0.062 * c * zone; mCreux += (c - 0.55) * 0.34 * zone;
          }
          k = uNeigeOn * (1.0 - smoothstep(0.05, 0.30, px));
          if (k > 0.01) { // scans : deux échelles pour la neige vierge, une pour la neige piétinée
            vec3 a = texture2D(uNeigeN, p / 5.2).xyz - 0.5, b = texture2D(uNeigeN, mat2(0.8, -0.6, 0.6, 0.8) * p / 1.9 + 0.37).xyz - 0.5; b.xy = b.xy * mat2(0.8, -0.6, 0.6, 0.8);
            vec3 t = foule > 0.02 ? texture2D(uNeigeT, p / 2.6).xyz - 0.5 : vec3(0.0);
            vec3 s = mix(a * vec3(1.35, 1.35, 1.6) + b * vec3(0.85, 0.85, 1.2), t * vec3(1.5, 1.5, 1.8), foule) * k * (1.0 - dam * 0.55);
            mPente -= s.xy; mCreux += s.z * 0.5;
          }` : ''}
          k = dam * (1.0 - smoothstep(0.04, 0.16, px));
          if (k > 0.01) { // velours côtelé : stries de 30 cm, un passage de dameuse tous les 5,4 m
            float t = dot(p, cor), ph = t * 21.0, pas = fract(t / 5.4), joint = smoothstep(0.045, 0.0, min(pas, 1.0 - pas));
            mPente += cor * (cos(ph) * 0.30 * (1.0 - joint) + (step(0.5, pas) * 2.0 - 1.0) * joint * 0.45) * k; mCreux += (sin(ph) * 0.20 * (1.0 - joint) - joint * 0.35) * k;
          }
        }
        // crevasses : x = profondeur (0 à 1), y = lèvre claire
        vec2 crevasse(vec3 w, vec3 n, float px) {
          float tg = length(n.xz) / max(n.y, 0.2); if (tg < 0.05) return vec2(0.0);
          float zone = smoothstep(0.52, 0.68, mN(w.xz * 0.0105 + 3.0)) * smoothstep(0.05, 0.16, tg);
          if (zone < 0.01) return vec2(0.0);
          float pas = 4.6, a = w.y / pas + (mN(w.xz * 0.017) - 0.5) * 1.5 + (mN(w.xz * 0.11 + 9.0) - 0.5) * 0.2, id = floor(a);
          float bout = mN(w.xz * 0.028 + id * 7.31); // chaque ligne est coupée en tronçons
          float larg = 2.6 * zone * smoothstep(0.50, 0.74, bout) * (0.45 + 0.55 * mH(vec2(id, 3.7)));
          float d = (fract(a) - 0.5) * pas / tg, bord = max(px, 0.12);
          float trou = clamp((larg * 0.5 - abs(d)) / bord + 0.5, 0.0, 1.0) * min(1.0, larg / bord) * step(0.12, larg);
          return vec2(trou, clamp(1.0 - abs(d - larg * 0.5 - 0.5) / 0.9, 0.0, 1.0) * step(0.12, larg) * (1.0 - trou) * (1.0 - smoothstep(0.6, 3.0, px)));
        }`;

const BRUIT = `
        float mH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float mN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mH(i), mH(i + vec2(1, 0)), f.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), f.x), f.y); }`;
/** RUES DÉNEIGÉES (hiver) : les rubans vont de l'enrobé à la neige par un dégradé de couleur de sommet — on en fait un bord mordu,
 *  de la bouillie grise au pied du bourrelet, un enrobé mouillé à restes de neige. À appeler APRÈS les autres patchs du matériau.
 *  (enrobé et neige tirent sur le bleu ; ballast, sentiers et traverses sur le brun : pas touchés) */
export function rueEnneigee(mat) {
  const avant = mat.onBeforeCompile, cle = mat.customProgramCacheKey;
  mat.onBeforeCompile = (sh, r) => {
    avant.call(mat, sh, r); Object.assign(sh.uniforms, NEIGE_U, { uJourN: JOUR });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uNeigeT; uniform float uNeigeOn; float rNeige = 0.0; vec2 rPente = vec2(0.0);${BRUIT}`)
      .replace('#include <lights_fragment_begin>', `
        if (vColor.b > vColor.r) normal = normalize(normal - (viewMatrix * vec4(rPente.x, 0.0, rPente.y, 0.0)).xyz);
        #include <lights_fragment_begin>`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
        if (vColor.b > vColor.r) {
          vec2 p = vMW.xz; float px = max(length(dFdx(p)), length(dFdy(p))), pres = 1.0 - smoothstep(0.08, 0.5, px);
          float k = clamp((vColor.g - 0.118) / 0.71, 0.0, 1.0), g = mix(0.5, mN(p * 5.3) * 0.6 + mN(p * 13.0 + 7.0) * 0.4, pres), gros = mN(p * 0.55 + 4.0);
          vec3 t = (texture2D(uNeigeT, p / 2.6).xyz - 0.5) * uNeigeOn * pres;
          rNeige = smoothstep(0.30, 0.46, k + (g - 0.5) * 0.42 + (gros - 0.5) * 0.30 + t.z * 0.3);
          float film = smoothstep(0.60, 0.86, gros * 0.55 + g * 0.45 + k * 0.5) * 0.55; // restes de neige sur l'enrobé
          vec3 enrobe = vec3(0.088, 0.090, 0.098) * (0.72 + 0.56 * g) * (0.86 + 0.28 * gros);
          vec3 bouillie = vec3(0.30, 0.295, 0.30) * (0.75 + 0.5 * g);
          vec3 neige = vec3(0.77, 0.80, 0.85) * (0.86 + 0.28 * g + t.z * 0.5);
          vec3 c = mix(enrobe, bouillie, max(film, smoothstep(0.04, 0.30, k + (g - 0.5) * 0.2) * 0.9));
          diffuseColor.rgb = mix(c, mix(bouillie * 1.5, neige, smoothstep(0.42, 0.72, k + (g - 0.5) * 0.3)), rNeige);
          rPente = t.xy * (0.25 + 1.3 * rNeige) + vec2(mN(p * 5.3 + vec2(0.2, 0.0)) - mN(p * 5.3), mN(p * 5.3 + vec2(0.0, 0.2)) - mN(p * 5.3)) * (0.35 + 1.1 * rNeige) * pres;
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOLEIL_NEIGE('rNeige')}`);
  };
  mat.customProgramCacheKey = () => cle.call(mat) + '|rue-neige';
  return mat;
}
