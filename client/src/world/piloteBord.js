// LE PILOTE VU DE DEHORS (28/12/2026, Polo : « les vitres très opaques… bien voir le pilote ») : l'aviateur assis au poste,
// mains sur les commandes, et la bulle de verre vue de l'extérieur. Rafale et Tigre ; montré seulement de près, et occupé.
import * as THREE from 'three';
import { buildAvatar } from './avatars.js';
import { tenue } from '../tenues.js';

/** `oeil` : l'œil du pilote ; `mains` : { l, r } dans le repère de l'appareil → { groupe, maj(dt) } (chargé en fond) */
export function piloteAuPoste(parent, oeil, mains, { recul = 0.13, bas = 1.3, bord = null } = {}) {
  const O = { groupe: new THREE.Group(), pret: false, nom: null, maj(dt) { suivre(); this.vivre?.(dt); }, aBord(on) { suivre(); this.monter?.(on); }, tenir() {}, ecart: null, get corps() { return this.pret && this.groupe.visible && !!this.cale?.(); } };
  // SON PERSONNAGE (31/12/2026, Polo : « quel que soit le perso qu'on choisit ») : aux commandes de SON appareil (`userData.mien`, aviation.js), l'homme
  // qu'on voit porte sa tenue ; le soldat d'office garde la combinaison de vol, comme les autres pilotes. À tous les paliers : on ne pilote qu'un appareil.
  let voulu = null; const place0 = [oeil.x, oeil.y - bas, oeil.z + recul];
  function suivre() { const T = parent.userData.mien || parent.parent?.userData.mien ? tenue() : null, n = T && T.id !== 'soldat' ? T.avatar : 'aviateur'; if (n !== voulu) charger(voulu = n); } O.groupe.visible = false; O.groupe.position.set(oeil.x, oeil.y - bas, oeil.z + recul); parent.add(O.groupe);
  const charger = (nom) => buildAvatar(nom, { seated: true, exact: true }).then((a) => {
    if (nom !== voulu) return; O.groupe.children.slice().forEach((c) => c.removeFromParent()); O.groupe.position.set(...place0); O.nom = nom;
    const g = a.group, m = (p) => [p[0] - oeil.x, p[1] - oeil.y + bas, p[2] - oeil.z - recul]; g.userData.sit = true; g.userData.mains = { l: m(mains.l), r: m(mains.r), coude: [0.5, -1, 0.2] }; const dehors = g.userData.mains; g.userData.garderLoin = true;
    g.traverse((o) => Object.assign(o.userData, { noShadow: true, noCull: true })); O.groupe.add(g); O.pret = true; O.vivre = (dt) => { if (!O.groupe.visible) { g.userData.aBord = false; return; } g.userData.aBord = dedans; const M = g.userData.mains; if (dedans && base) for (const c of ['l', 'r']) for (let i = 0; i < 3; i++) M[c][i] = base[c][i] + (tenu ? tenu[c][i] - base[c][i] : (O.ecart?.[c][i] ?? 0) / g.scale.x); tenu = null; a.animate(dt, 0); g.visible = !dedans || !!base; };
    /** éjection : les deux mains là (monde), pour la prochaine image */
    let base = null, tenu = null; O.cale = () => !dedans || !!base; O.tenir = (P) => { if (!dedans || !base) return; tenu = {}; for (const c of ['l', 'r']) tenu[c] = g.worldToLocal(v.fromArray(P[c])).toArray(); };
    // À BORD, À LA PREMIÈRE PERSONNE (29/12/2026, Polo : « il faut le corps du pilote en première personne ») : le même homme, sans
    // sa tête (on est dedans), les mains sur les commandes ; les bras de la vue subjective s'effacent (`armsHold.corps`, main.js).
    const caches = ['Bip01_Head'].map((n) => a.bone(n)).filter(Boolean).map((b) => [b, b.scale.clone()]), B = bord ?? {};
    let dedans = false; g.traverse((o) => { o.frustumCulled = false; });
    const apres0 = g.userData.apres; g.userData.apres = (...q) => { apres0?.(...q); if (dedans) for (const [b] of caches) b.scale.setScalar(1e-4); };
    // `bord` = { hanche, pieds: { l, r } chevilles, genou, pointe, dos }, depuis l'œil : le bassin calé sur le siège, les pieds au palonnier
    const h = B.hanche ?? [0, -0.64, 0.05], v = new THREE.Vector3(), posture = B.pieds ? { bas: 0, recul: 0, dos: B.dos ?? -0.22, tete: 0, pieds: { l: [0, 0, 0], r: [0, 0, 0] }, genou: B.genou ?? [0.12, 1, -0.5], pointe: B.pointe ?? [0, 0.25, -1] } : null;
    const place = [oeil.x, oeil.y - bas, oeil.z + recul]; let cale = false;
    const caler = () => { const k = g.scale.x, os = a.bone('Bip01_L_Thigh'), od = a.bone('Bip01_R_Thigh'); if (!os || !od) return; g.updateMatrixWorld(true); const p = O.groupe.worldToLocal(os.getWorldPosition(v)).clone().add(O.groupe.worldToLocal(od.getWorldPosition(v))).multiplyScalar(0.5); O.groupe.position.set(oeil.x + h[0] - p.x, oeil.y + h[1] - p.y, oeil.z + h[2] - p.z);
      if (posture) for (const c of ['l', 'r']) posture.pieds[c] = [B.pieds[c][0] - h[0] + p.x, B.pieds[c][1] - h[1] + p.y, B.pieds[c][2] - h[2] + p.z].map((q) => q / k); { const d = O.groupe.position; g.userData.mains = { ...dehors, prise: B.prise ?? 0.6, l: (B.l ?? mains.l).map((q, i) => (i < 3 ? (q - d.getComponent(i)) / k : q)), r: (B.r ?? mains.r).map((q, i) => (i < 3 ? (q - d.getComponent(i)) / k : q)) }; base = { l: [...g.userData.mains.l], r: [...g.userData.mains.r] }; } cale = true; };
    O.monter = (on) => { if (on === dedans) { if (on && !cale) caler(); return; } dedans = g.userData.aBord = on; g.scale.setScalar(on ? B.taille ?? 1 : 1); cale = false; base = null; g.userData.mains = dehors; g.userData.posture = on ? posture : null; if (!on) { O.groupe.position.set(...place); for (const [b, s] of caches) b.scale.copy(s); } };
  }).catch((e) => { console.warn('[pilote]', nom, e?.message); setTimeout(() => { if (nom === voulu && !O.pret) voulu = null; }, 6000); }); // (réseau coupé : on redemande)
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
