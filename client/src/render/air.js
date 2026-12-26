// L'AIR ENTRE L'ŒIL ET LE SOL, VU D'AVION (26/12/2026) — une seule loi pour tout ce qu'on voit de haut : sol, maisons,
// routes, eau, région, Alpes. Tout matériau lointain doit la porter : les immeubles de Lyon et l'eau ne l'avaient pas,
// un carré brun de 7 km se détachait vu de 14 km. L'air se raréfie en montant : un sommet se voit de bien plus loin
// que la plaine à la même distance.
import * as THREE from 'three';

export const AIR_U = {
  uAirHaut: { value: 0 },                                   // 0 au sol (la brume du jeu suffit) → 1 en altitude
  uAirTon: { value: new THREE.Color(0.8, 0.85, 0.9) },      // couleur de l'horizon
  uAirOeil: { value: new THREE.Vector3() },
  uNuit: { value: 1 },                                   // part des lumières de la ville qui passe (sous les nuages : presque rien)
};
export const AIR_PARS = `uniform float uAirHaut; uniform vec3 uAirTon, uAirOeil;
  float airK(vec3 p) { float a = max(uAirOeil.y, 0.0), b = max(p.y, 0.0), lo = min(a, b), hi = max(a, b), dh = hi - lo;
    float dens = dh > 1.0 ? 2600.0 * (exp(-lo / 2600.0) - exp(-hi / 2600.0)) / dh : exp(-lo / 2600.0);
    return uAirHaut * (1.0 - exp(-1.9 * dens * pow(distance(p, uAirOeil) / 42400.0, 1.5))); }`;
/** à poser après <colorspace_fragment> : le dôme du ciel écrit sa couleur telle quelle, sans ton ni espace de couleur —
 *  mêlé avant, l'air sortait presque blanc devant un ciel bleu ; `pos` = varying de la position dans le monde */
export const airDe = (pos) => `{ gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirTon, airK(${pos})); }`;
/** même voile sur un matériau quelconque qui ne le porte pas (Monts d'Or…), AVANT sa première compilation */
export function voilerAir(mat) {
  if (!mat || mat.userData.air || !(mat.isMeshLambertMaterial || mat.isMeshStandardMaterial || mat.isMeshBasicMaterial || mat.isMeshPhongMaterial)) return mat;
  mat.userData.air = true;
  const avant = mat.onBeforeCompile, cle = mat.customProgramCacheKey.bind(mat), k = cle(), patch = mat.userData.shaderPatch;
  const p = (base) => function voile(sh, r) {
    base?.call(mat, sh, r); Object.assign(sh.uniforms, { uAirHaut: AIR_U.uAirHaut, uAirTon: AIR_U.uAirTon, uAirOeil: AIR_U.uAirOeil });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAirP;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 aP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        aP = instanceMatrix * aP;
      #endif
      vAirP = (modelMatrix * aP).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAirP; ${AIR_PARS}`).replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${airDe('vAirP')}`);
  };
  mat.onBeforeCompile = p(avant); mat.customProgramCacheKey = () => `${k}|air`;
  if (patch) mat.userData.shaderPatch = p(patch); // (enhance.js, palier Élevé)
  return mat;
}
/** miroir JS (tests) */
export function airK(d, oeilY, y, haut = 1) {
  const lo = Math.max(0, Math.min(oeilY, y)), hi = Math.max(0, Math.max(oeilY, y)), dh = hi - lo, dens = dh > 1 ? (2600 * (Math.exp(-lo / 2600) - Math.exp(-hi / 2600))) / dh : Math.exp(-lo / 2600);
  return haut * (1 - Math.exp(-1.9 * dens * (d / 42400) ** 1.5));
}

/** photo aérienne → couleurs du jeu : un peu plus claire et plus chaude ; l'herbe d'été passe l'hiver (uCHiver) */
export const TON_PHOTO = `
    vec3 cTon(vec3 b) { b = pow(b, vec3(0.86)) * vec3(1.13, 1.06, 0.93); float l = dot(b, vec3(0.3, 0.6, 0.1)), vert = smoothstep(0.0, 0.05, b.g - max(b.r, b.b) * 0.96); b = mix(vec3(l), b, 1.16); return mix(b, vec3(l) * vec3(1.16, 1.02, 0.80), uCHiver * vert * 0.35); }`;
