// GANTS DES PILOTES (28/12/2026, modèles de Polo → tools/pilotes/gants.py) : une main gauche
// à doigts articulés, la droite en miroir. Repère du gant : x vers le bout des doigts, y vers
// le pouce, z sort de la paume, origine au poignet, mètres. `gant_noir` est prêt, pas branché.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { chargerScene } from '../render/glb.js';
import { detail } from '../render/detail.js';

// Mains sur le volant des F1 : place dans le repère du volant (matrice par colonnes), puis par doigt (pouce,
// index… petit doigt) et par phalange [plier, écarter, vriller] en radians — sortie de `gants.py prise`.
export const PRISE_VOLANT = {
  rouge: { pose: [0.3597, 0.1599, -0.9193, 0, 0.0623, 0.9789, 0.1946, 0, 0.931, -0.1273, 0.3422, 0, -0.192, -0.003, 0.0788, 1], doigts: [[-0.39, 0.27, 0.15], [1, 0, 0], [1, 0, 0], [1.36, -0.1, 0], [1.38, 0, 0], [1, 0, 0], [1.04, -0.02, 0], [1.33, 0, 0], [0.75, 0, 0], [1.01, 0.04, 0], [1.13, 0, 0], [0.7, 0, 0], [0.61, 0.14, 0], [1.66, 0, 0], [0.75, 0, 0]] },
  bleu: { pose: [0.3597, 0.1599, -0.9193, 0, 0.0623, 0.9789, 0.1946, 0, 0.931, -0.1273, 0.3422, 0, -0.1829, -0.0043, 0.0822, 1], doigts: [[-0.7, 0.25, -0.25], [0.68, 0, 0], [1, 0, 0], [0.57, -0.1, 0], [1.27, 0, 0], [0.81, 0, 0], [0.6, -0.02, 0], [1.09, 0, 0], [0.84, 0, 0], [0.86, 0.04, 0], [1.17, 0, 0], [0.74, 0, 0], [0.81, 0.14, 0], [1.21, 0, 0], [0.81, 0, 0]] },
};
const promesses = {};
const charger = (nom) => (promesses[nom] ??= chargerScene(`/avatars/gant_${nom}.glb`).catch((e) => { console.warn('🧤 Gant non chargé :', e?.message); promesses[nom] = null; return null; }));
const mats = new Map();
function matiere(src) {
  if (mats.has(src)) return mats.get(src);
  const m = detail.high ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap });
  m.side = THREE.DoubleSide; m.normalScale = new THREE.Vector2(0.8, 0.8); m.defines = { ...(m.defines ?? {}), NO_SNOW: '' }; mats.set(src, m); return m;
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), DERRIERE = new THREE.Vector3(-1, 0, 0);

/** une paire posée d'après `prise` → { groupe, poignets : { l, r } (matrices), manchettes(coudeL, coudeR) } ou null */
export async function paireDeGants(nom, prise) {
  const S = await charger(nom); if (!S) return null;
  const groupe = new THREE.Group(), poignets = {}, manches = {}; groupe.name = 'gants';
  for (const c of ['l', 'r']) {
    const cote = new THREE.Group(), main = new THREE.Group(), g = clone(S); if (c === 'r') cote.scale.x = -1;
    main.matrixAutoUpdate = false; main.matrix.fromArray(prise.pose); main.add(g); cote.add(main); groupe.add(cote);
    g.traverse((o) => { if (o.isSkinnedMesh) { o.material = matiere(o.material); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    prise.doigts.forEach(([p, e, v], i) => { const o = g.getObjectByName(`D${Math.floor(i / 3)}${i % 3}`); o?.quaternion.multiply(_q.setFromEuler(_e.set(0, 0, e, 'ZYX'))).multiply(_q.setFromEuler(_e.set(0, -p, 0))).multiply(_q.setFromEuler(_e.set(v, 0, 0))); });
    manches[c] = g.getObjectByName('Manchette'); poignets[c] = _m.makeScale(c === 'r' ? -1 : 1, 1, 1).multiply(main.matrix).clone();
  }
  return { groupe, poignets,
    /** la manchette suit l'avant-bras : coudes en coordonnées du monde */
    manchettes(l, r) { for (const [c, p] of [['l', l], ['r', r]]) { const o = manches[c]; if (!o || !p) continue; o.parent.updateWorldMatrix(true, false); _v.copy(p).applyMatrix4(_m.copy(o.parent.matrixWorld).invert()).normalize(); _q.setFromUnitVectors(DERRIERE, _v); const a = 2 * Math.acos(Math.min(1, Math.abs(_q.w))); o.quaternion.identity().slerp(_q, Math.min(1, 1.3 / Math.max(1e-3, a))); } },
  };
}
