// UN CORPS QUI NE TREMBLE PAS À CENT KILOMÈTRES (30/12/2026, Polo : « en vue intérieure, le corps… comme si les fringues prenaient le
// vent »). three.js envoie les os en coordonnées du MONDE : au-dessus des Alpes, à 100 km de l'origine, un nombre de la carte graphique ne
// tombe juste qu'à 8 mm près, et chaque sommet s'arrondissait de son côté. Ici les os sont ramenés dans le repère du corps par le
// processeur (nombres deux fois plus longs) : la carte graphique ne voit plus que des distances de l'ordre du mètre.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _a = new THREE.Matrix4();
/** `m` : SkinnedMesh qui a son squelette à lui (SkeletonUtils.clone en donne un par maillage) */
export function osProches(m) {
  const sk = m.skeleton; if (!sk || sk.proche || !m.isSkinnedMesh) return m; sk.proche = true; const versMonde = m.bindMatrixInverse.clone();
  m.bindMode = THREE.DetachedBindMode; m.bindMatrixInverse.copy(m.bindMatrix).invert(); // la carte graphique défait bindMatrix ; tout le reste est dans les os
  sk.update = function () {
    _a.copy(m.matrixWorld).invert().premultiply(m.bindMatrix); const B = this.bones, I = this.boneInverses, T = this.boneMatrices;
    for (let i = 0; i < B.length; i++) _m.multiplyMatrices(_a, B[i] ? B[i].matrixWorld : _m.identity()).multiply(I[i]).toArray(T, i * 16);
    if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
  };
  // tirs et volumes (processeur) : la formule d'origine, avec l'inverse de la matrice du monde
  const base = m.updateMatrixWorld, os = m.applyBoneTransform;
  m.updateMatrixWorld = function (f) { base.call(this, f); versMonde.copy(this.matrixWorld).invert(); };
  m.applyBoneTransform = function (i, v) { const d = this.bindMatrixInverse; this.bindMatrixInverse = versMonde; try { return os.call(this, i, v); } finally { this.bindMatrixInverse = d; } };
  return m;
}
