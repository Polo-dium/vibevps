// LE PILOTE VU DE DEHORS (28/12/2026, Polo : « les vitres très opaques… bien voir le pilote ») : l'aviateur assis au poste,
// mains sur les commandes, et la bulle de verre vue de l'extérieur. Rafale et Tigre ; montré seulement de près, et occupé.
import * as THREE from 'three';
import { avatarsEnabled, buildAvatar } from './avatars.js';

/** `oeil` : l'œil du pilote ; `mains` : { l, r } dans le repère de l'appareil → { groupe, maj(dt) } (chargé en fond) */
export function piloteAuPoste(parent, oeil, mains, { recul = 0.13, bas = 1.3 } = {}) {
  const O = { groupe: new THREE.Group(), pret: false, maj() {} }; O.groupe.visible = false; O.groupe.position.set(oeil.x, oeil.y - bas, oeil.z + recul); parent.add(O.groupe);
  if (avatarsEnabled()) buildAvatar('aviateur', { seated: true, exact: true }).then((a) => {
    const g = a.group, m = (p) => [p[0] - oeil.x, p[1] - oeil.y + bas, p[2] - oeil.z - recul]; g.userData.sit = true; g.userData.mains = { l: m(mains.l), r: m(mains.r), coude: [0.5, -1, 0.2] }; g.userData.garderLoin = true;
    g.traverse((o) => Object.assign(o.userData, { noShadow: true, noCull: true })); O.groupe.add(g); O.pret = true; O.maj = (dt) => { if (O.groupe.visible) a.animate(dt, 0); };
  }).catch(() => {});
  return O;
}
/** verre vu de l'extérieur : clair de face, le ciel dedans en rasant, une ligne de soleil sur le dessus */
export function verreDehors(couleur = 0xcfe4f0, a = 0.10, b = 0.62) {
  const m = new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 1, depthWrite: false }); m.defines = { NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vB; varying vec3 vNo;').replace('#include <project_vertex>', '#include <project_vertex>\nvec3 nB = normalize( normalMatrix * normal ); vNo = normal; vB = 1.0 - abs( dot( nB, normalize( mvPosition.xyz ) ) );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vB; varying vec3 vNo;').replace('#include <color_fragment>', `#include <color_fragment>\nfloat eclat = smoothstep( 0.965, 0.995, dot( normalize( vNo ), normalize( vec3( 0.42, 0.86, -0.28 ) ) ) ); diffuseColor.a = clamp( ${a.toFixed(2)} + ${b.toFixed(2)} * pow( vB, 3.0 ) + 0.55 * eclat, 0.0, 0.92 );`);
  };
  m.customProgramCacheKey = () => `verreDehors|${a}|${b}`; return m;
}
/** HABITACLE BORNÉ À LA COQUE, vu de dehors : il a été bâti pour l'œil du pilote et déborde. `test` = GLSL `bool dehors(vec3 p)`
 *  dans le repère de l'appareil ; `U.on` 0/1, `U.inv` = inverse de la matrice monde de l'appareil. */
export function borner(racine, U, test, nom) {
  const vus = new Set();
  racine.traverse((o) => { for (const m of [o.material].flat()) {
    if (!m || vus.has(m) || m.isShaderMaterial || m.isSpriteMaterial) continue; vus.add(m); const f = m.onBeforeCompile, k = m.customProgramCacheKey.bind(m), cle = k();
    m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); Object.assign(sh.uniforms, { uBoOn: U.on, uBoInv: U.inv }); sh.vertexShader = `varying vec3 vBo; uniform mat4 uBoInv;\n${sh.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvBo = ( uBoInv * modelMatrix * vec4( transformed, 1.0 ) ).xyz;'); sh.fragmentShader = `varying vec3 vBo; uniform float uBoOn;\n${sh.fragmentShader}`.replace('void main() {', `${test}\nvoid main() {\nif ( uBoOn > 0.5 && dehors( vBo ) ) discard;`); };
    m.customProgramCacheKey = () => `${cle}|bo-${nom}`; m.needsUpdate = true;
  } });
}
/** profil par points [z, valeur] (z décroissant) → expression GLSL */
export const profil = (P) => { const f = (v) => v.toFixed(3); let s = f(P.at(-1)[1]); for (let i = P.length - 2; i >= 0; i--) s = `( z > ${f(P[i + 1][0])} ? mix( ${f(P[i + 1][1])}, ${f(P[i][1])}, clamp( ( z - ${f(P[i + 1][0])} ) / ${f(P[i][0] - P[i + 1][0])}, 0.0, 1.0 ) ) : ${s} )`; return s; };
