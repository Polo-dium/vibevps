// ARMES EN FICHIER (27/12/2026, modèles de Polo : Meshy → tools/armes/) : l'arme modelée par le code
// (weaponModels.js) s'affiche tout de suite, le fichier la remplace dès qu'il est là. Même repère, mêmes pièces
// mobiles : le chargeur (`userData.mag`) et le levier (`userData.levier`) gardent leurs objets, donc les
// rechargements ne changent pas. En main : finesse complète ; chez les autres et au sol : version légère.
//   habillerArme(modele, id, { loin, apres }) ; balle() → { douille, ogive } (géométries + matériaux)
import * as THREE from 'three';
import { chargerGlb, geometriePlate } from '../render/glb.js';

const FICHES = {
  // fenetre : fond sombre derrière la culasse, vu quand elle recule [x, y, z, l, h, L] ; cartouche : la première, entre les lèvres
  ak: { pres: '/armes/ak.glb', loin: '/armes/ak-loin.glb', fenetre: [0.0045, 0.021, -0.246, 0.002, 0.026, 0.102], cartouche: [0, -0.0165, -0.232] },
  // d'un bloc, quel que soit le pivot où l'arme blanche est rangée (melee.js)
  epee: { pres: '/armes/epee.glb', loin: '/armes/epee-loin.glb', bloc: 'bloc-epee' },
};
export const aUnModele = (id) => Boolean(FICHES[id]);
const promesses = {};
const charger = (f) => (promesses[f] ??= chargerGlb(f).then((M) => Object.fromEntries(Object.entries(M).map(([n, o]) => [n, aplatir(o)]))).catch((e) => { console.warn('🔫 modèle non chargé :', e?.message); promesses[f] = null; return null; }));

/** géométrie en mètres (le fichier est compressé : positions entières + échelle), matière propre aux armes */
function aplatir(o) {
  const g = geometriePlate(o);
  const m = o.material.clone(); m.envMapIntensity = 1.1; m.userData = { photo: true }; m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  // à l'épaule l'œil rase le dessus de l'arme : sans ça, l'acier y devient un miroir blanc (weaponModels.js, patina)
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    float gunGraze = 0.12 + 0.88 * smoothstep(0.03, 0.4, saturate(dot(geometryNormal, geometryViewDir)));
    reflectedLight.indirectSpecular *= gunGraze; reflectedLight.directSpecular *= gunGraze;`).replace('#include <opaque_fragment>', 'if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * 0.3;\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => 'gunGraze|glb'; return { geo: g, mat: m };
}
const maille = (P) => { const o = new THREE.Mesh(P.geo, P.mat); o.castShadow = true; return o; };

/** repères du chargeur : axe de sortie, prise de la main, bec avant (mêmes calculs que weaponModels.js, bakeMag) */
function reperes(geo) {
  const p = geo.attributes.position, b = new THREE.Box3().setFromBufferAttribute(p), h = b.max.y - b.min.y, haut = new THREE.Vector3(), bas = new THREE.Vector3(), v = new THREE.Vector3(); let nh = 0, nb = 0, z = Infinity;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y > b.max.y - h * 0.18) { haut.add(v); nh++; z = Math.min(z, v.z); } if (v.y < b.min.y + h * 0.18) { bas.add(v); nb++; } }
  haut.divideScalar(nh || 1); bas.divideScalar(nb || 1); const grab = haut.clone().lerp(bas, 0.62); grab.x = b.min.x - 0.012;
  return { axis: bas.clone().sub(haut).normalize(), grab, len: haut.distanceTo(bas), pivot: new THREE.Vector3(haut.x, b.max.y, z), grabA: undefined, pivotA: undefined };
}

export async function habillerArme(modele, id, { loin = false, apres = null } = {}) {
  const F = FICHES[id]; if (!F) return false; const [M, B] = await Promise.all([charger(loin ? F.loin : F.pres), loin || F.bloc ? null : charger('/armes/balle.glb')]); if (!M) return false;
  const hote = F.bloc ? modele.getObjectByName(F.bloc) ?? modele : modele;
  const mag = modele.userData.mag, lev = modele.userData.levier, garde = new Set([mag?.group, lev]);
  // l'ancien corps s'en va ; ce qui n'en fait pas partie (lueur de bouche, manchon de chauffe) reste
  for (const o of [...hote.children]) if (!garde.has(o) && o !== mag?.neuf && o.isMesh && !o.material.isMeshBasicMaterial) hote.remove(o);
  if (mag?.neuf) { modele.remove(mag.neuf); mag.neuf = null; }
  hote.add(maille(M.corps));
  if (mag) { mag.group.clear(); mag.group.add(maille(M.chargeur)); if (B && F.cartouche) mag.group.add(...cartouche(B, F.cartouche)); Object.assign(mag, reperes(M.chargeur.geo)); }
  if (lev) { lev.clear(); if (M.levier) { lev.add(maille(M.levier)); if (F.fenetre) { const [x, y, z, l, h, L] = F.fenetre, f = new THREE.Mesh(new THREE.BoxGeometry(l, h, L), new THREE.MeshBasicMaterial({ color: 0x060607 })); f.position.set(x, y, z); modele.add(f); } } }
  modele.userData.muzzle = undefined; modele.userData.camoKey = undefined; modele.userData.fichier = loin ? 'loin' : 'pres'; apres?.(modele); return true;
}
/** douille + ogive assemblées (Polo a donné les deux) : pointe vers la bouche */
function cartouche(B, at) { return ['douille', 'ogive'].map((n) => { const g = B[n].geo.clone().translate(...at); return new THREE.Mesh(g, B[n].mat); }); }
let _balle = null;
/** { douille, ogive } : { geo, mat }, ou null tant qu'elles ne sont pas chargées */
export function balle() { if (!_balle) charger('/armes/balle.glb').then((B) => { if (B) _balle = B; }); return _balle; }
