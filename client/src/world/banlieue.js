// BANLIEUE LOINTAINE (14/12/2026, « une map à effet waouh ») : au-delà de
// la carte, le sol de campagne (buildCountryside) n'était qu'un disque vert
// uni — depuis le belvédère de Fourvière ou en avion, Lyon finissait au milieu
// d'une prairie. Ce patch peint, dans le shader du disque et en coordonnées
// MONDE, le tissu de l'agglomération : quartiers orientés chacun à leur façon
// (cellules de 650 m), îlots et rues, pavillons à toits de tuiles et jardins,
// barres des grands ensembles, toits des zones d'activité ; plus dense dans
// la plaine de l'Est (Villeurbanne, Bron, Vénissieux), plus vert sur les
// monts de l'Ouest ; puis des champs en patchwork, haies et bois. La nuit,
// les rues s'allument (points sodium) : la nappe de lumière continue jusqu'à
// l'horizon. Aucun triangle, aucune texture : tout est calculé par pixel, et
// moyenné quand un pixel couvre plus qu'un lot (fwidth) — rien ne grésille.
// Repère : x = est, z = sud, origine Bellecour.
import * as THREE from 'three';

const GLSL = /* glsl */`
varying vec2 vBanW;
uniform float uBanNight;
float bnH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float bnN(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bnH(i), bnH(i + vec2(1.0, 0.0)), f.x), mix(bnH(i + vec2(0.0, 1.0)), bnH(i + 1.0), f.x), f.y);
}
float bnF(vec2 p) { return bnN(p) * 0.5 + bnN(p * 2.03 + 7.1) * 0.3 + bnN(p * 4.1 + 3.7) * 0.2; }
// bande de largeur w (même unité que f, f dans [0;1[) au bord de la cellule,
// moyennée quand le pixel (fw, même unité) devient plus large qu'elle
float bnBand(vec2 f, float w, float fw) {
  vec2 b = smoothstep(w - fw, w + fw, f) * smoothstep(w - fw, w + fw, 1.0 - f + w);
  float m = 1.0 - b.x * b.y;
  float avg = 1.0 - (1.0 - 2.0 * w) * (1.0 - 2.0 * w);
  return mix(m, avg, smoothstep(0.25, 0.6, fw));
}
const vec3 BN_TUILE = vec3(0.50, 0.29, 0.21);
const vec3 BN_ARDOISE = vec3(0.40, 0.41, 0.44);
const vec3 BN_BETON = vec3(0.52, 0.50, 0.47);
const vec3 BN_TOLE = vec3(0.50, 0.51, 0.53);
const vec3 BN_JARDIN = vec3(0.27, 0.34, 0.19);
const vec3 BN_ARBRE = vec3(0.15, 0.22, 0.12);
const vec3 BN_RUE = vec3(0.30, 0.30, 0.31);
const vec3 BN_PARKING = vec3(0.42, 0.42, 0.42);
// couleur du sol à la position p (m), pixel de fw m ; lum = éclairage nocturne
vec3 banlieue(vec2 p, float fw, out float lum) {
  float r = length(p);
  float east = smoothstep(-0.35, 0.5, p.x / max(r, 1.0));
  // densité : plaine de l'Est urbanisée loin, Ouest plus vert, trous (parcs,
  // terrains, champs) en bruit de 1,8 km
  float urb = 1.0 - smoothstep(3600.0, 6500.0 + 5500.0 * east, r);
  urb *= mix(0.55, 1.0, east);
  urb *= smoothstep(0.3, 0.5, bnF(p / 1800.0) * 0.8 + 0.35 * urb);
  // quartier : orientation, maille d'îlot, nature
  vec2 dc = floor(p / 650.0 + vec2(bnN(p / 900.0), bnN(p / 900.0 + 5.0)) * 0.8);
  float hq = bnH(dc), ht = bnH(dc + 17.3);
  float an = hq * 1.5708;
  float ca = cos(an), sa = sin(an);
  vec2 q = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
  // 0 pavillons, 1 grands ensembles, 2 zones d'activité (plus au sud-est)
  float typ = ht < 0.58 ? 0.0 : (ht < 0.82 + 0.1 * east ? 1.0 : 2.0);
  float block = typ == 0.0 ? mix(70.0, 110.0, hq) : mix(120.0, 190.0, hq);
  vec2 bq = q / block, bi = floor(bq), bf = fract(bq);
  float street = bnBand(bf, 6.0 / block, fw / block);
  // lot : maison, barre ou hangar
  float L = typ == 0.0 ? 15.0 : (typ == 1.0 ? 42.0 : 65.0);
  vec2 lq = q / L, li = floor(lq), lf = fract(lq);
  float h1 = bnH(li + bi * 0.37), h2 = bnH(li * 1.7 + 3.1);
  vec3 bati, avg;
  if (typ == 0.0) {
    // maison au milieu du lot, jardin autour, un arbre de temps en temps
    vec2 e = abs(lf - 0.5);
    float house = step(max(e.x, e.y), 0.24 + 0.08 * h2) * step(0.12, h1);
    vec3 roof = h2 < 0.72 ? BN_TUILE * (0.85 + 0.3 * h1) : BN_ARDOISE;
    float tree = step(0.62, bnH(floor(q / 6.0))) * (1.0 - house);
    bati = mix(mix(BN_JARDIN, BN_ARBRE, tree), roof, house);
    avg = mix(BN_JARDIN * 0.85, BN_TUILE, 0.3);
  } else if (typ == 1.0) {
    // barres : bandes longues dans un sens, pelouses et parkings entre elles
    float bar = step(abs(lf.x - 0.5), 0.17) * step(abs(lf.y - 0.5), 0.42) * step(0.3, h1);
    vec3 entre = h2 < 0.5 ? BN_JARDIN : BN_PARKING;
    bati = mix(entre, BN_BETON * (0.9 + 0.2 * h2), bar);
    avg = mix(mix(BN_JARDIN, BN_PARKING, 0.5), BN_BETON, 0.25);
  } else {
    vec2 e = abs(lf - 0.5);
    float hall = step(max(e.x, e.y), 0.36) * step(0.2, h1);
    vec3 toit = h2 < 0.6 ? BN_TOLE : mix(BN_TOLE, vec3(0.45, 0.52, 0.6), 0.6);
    bati = mix(BN_PARKING, toit, hall);
    avg = mix(BN_PARKING, BN_TOLE, 0.55);
  }
  bati = mix(bati, avg, smoothstep(0.15 * L, 0.6 * L, fw));
  vec3 ville = mix(bati, BN_RUE, street);
  // campagne : champs en patchwork (orientés par quartier), haies, bois
  vec2 fq = q / 230.0, fi = floor(fq);
  float hf = bnH(fi + 41.0);
  vec3 champ = hf < 0.4 ? vec3(0.36, 0.42, 0.25) : (hf < 0.7 ? vec3(0.42, 0.36, 0.26) : vec3(0.48, 0.47, 0.34));
  champ = mix(champ, vec3(0.42, 0.42, 0.3), smoothstep(40.0, 160.0, fw));
  float haie = bnBand(fract(fq), 3.0 / 230.0, fw / 230.0);
  champ = mix(champ, BN_ARBRE * 1.2, haie * 0.7);
  float bois = smoothstep(0.55, 0.62, bnF(p / 1300.0 + 11.0) + 0.12 * (1.0 - east));
  champ = mix(champ, BN_ARBRE * (0.9 + 0.3 * bnN(p / 40.0)), bois);
  // éclairage : lampadaires tous les ~30 m le long des rues, moyennés au loin
  vec2 lp = fract(q / 30.0) - 0.5;
  float spot = smoothstep(0.18, 0.05, length(lp)) ;
  // (au loin, la moyenne d'un semis de points : un fin quadrillage orangé ;
  // trop fort, la banlieue sortait en désert éclairé)
  float lampes = mix(spot * street * 1.6, street * 0.14, smoothstep(4.0, 14.0, fw));
  lum = lampes * urb * (typ == 2.0 ? 1.4 : 1.0);
  return mix(champ, ville, urb);
}
`;

// `cut` : demi-côté du carré (centré sur l'origine) couvert par le terrain
// de la ville — la coupure de la ville lointaine (FAR_CUT, atmosphere.js)
// n'efface le disque QUE là-dessous (où la photo montre le vrai sol) ; au-delà
// la banlieue est toujours dessinée (la photo n'a rien à cette distance).
export function banlieuePatch(material, ctx, { cut = 0 } = {}) {
  const U = { uBanNight: { value: 0 }, uBanCut: { value: cut } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBanW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 banP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
      banP = instanceMatrix * banP;
      #endif
      vBanW = (modelMatrix * banP).xz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBanCut;')
      .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace(
        'if ( fcA > fogCut.w && fcA > abs( fcD.y ) ) discard;',
        'if ( fcA > fogCut.w && fcA > abs( fcD.y ) && max( abs( vBanW.x ), abs( vBanW.y ) ) < uBanCut ) discard;'))
      .replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float banLum = 0.0;
      float banFw = max(length(vec2(dFdx(vBanW.x), dFdy(vBanW.x))), length(vec2(dFdx(vBanW.y), dFdy(vBanW.y))));
      // la nuit le sol s'éteint plus que la ville (pas d'enduits clairs ni
      // de toits sombres pour équilibrer) : sinon un désert gris sous la lune
      diffuseColor.rgb = banlieue(vBanW, banFw, banLum) * mix(1.0, 0.4, uBanNight);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.62, 0.3) * banLum * uBanNight * 1.6;`);
  };
  material.customProgramCacheKey = () => 'banlieue';
  // le shader monde garde sa couleur : pas de teinte de saison
  material.color.set(0xffffff);
  material.userData.noSeason = true;
  ctx.updatables?.push(() => {
    U.uBanNight.value = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) / 0.5));
  });
  return material;
}

// Même tissu sur le BORD du terrain de la ville (carré de la carte, hors de
// l'emprise des données OSM) : sans ça, Lyon était cerclé d'une couronne de
// prairie verte entre la dernière rue et le disque de campagne. Poids par
// sommet `aBan` (1 = campagne hors emprise, 0 = ville / eau / parcs),
// effacé à moins de ~250 m de l'œil : de près, un lotissement peint à plat
// ne trompe personne (on y garde la prairie). Chaîné sur userData.shaderPatch
// (matières de près, carte des espaces verts : voir greens.js / matieres.js).
export function banlieueTerrain(mat, ctx) {
  const U = { uBanNight: { value: 0 } };
  const prev = mat.userData.shaderPatch;
  const patch = (sh) => {
    prev?.(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBan;\nvarying vec2 vBanW;\nvarying float vBanK;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
      vec3 banWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vBanW = banWp.xz;
      #ifdef USE_FOG
      vBanK = aBan * smoothstep(150.0, 400.0, length(banWp - fogCam));
      #else
      vBanK = aBan;
      #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL + '\nvarying float vBanK;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float banLum = 0.0;
      if (vBanK > 0.004) {
        float banFw = max(length(vec2(dFdx(vBanW.x), dFdy(vBanW.x))), length(vec2(dFdx(vBanW.y), dFdy(vBanW.y))));
        vec3 banC = banlieue(vBanW, banFw, banLum);
        diffuseColor.rgb = mix(diffuseColor.rgb, banC * mix(1.0, 0.4, uBanNight), vBanK);
        banLum *= vBanK;
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.62, 0.3) * banLum * uBanNight * 1.6;`);
  };
  const key = (mat.userData.shaderPatchKey ?? '') + '|banlieue';
  mat.userData.shaderPatch = patch;
  mat.userData.shaderPatchKey = key;
  mat.onBeforeCompile = patch;
  mat.customProgramCacheKey = () => key;
  ctx.updatables?.push(() => {
    U.uBanNight.value = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) / 0.5));
  });
  return mat;
}
