// DESSOUS DES VOITURES VENUES D'UN MODÈLE (hypersportive, GT) : leur caisse est une peau
// sans plancher. Le soleil passait dessous — l'ombre portée laissait une bande de sol
// éclairée au ras du pare-chocs et la voiture avait l'air de flotter (capture de Polo,
// 24/12/2026). Un plancher sombre qui fait de l'ombre, et une tache de contact douce au
// sol, à tous les paliers. Deux petits maillages, géométries et matériaux partagés.
import * as THREE from 'three';

let tache = null, plancher = null, carre = null;
function preparer() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'), im = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    // rectangle à bords très doux
    const u = Math.max(0, Math.abs((x + 0.5) / 32 - 1) - 0.52) / 0.48, v = Math.max(0, Math.abs((y + 0.5) / 64 - 1) - 0.72) / 0.28, d = Math.min(1, Math.hypot(u, v));
    im.data[(y * 64 + x) * 4 + 3] = 255 * 0.72 * (1 - d) ** 1.6;
  }
  g.putImageData(im, 0, 0);
  tache = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  tache.defines = { NO_SNOW: '' };
  plancher = new THREE.MeshBasicMaterial({ color: 0x050506, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }); plancher.defines = { NO_SNOW: '' };
  carre = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
}
/** L, W : la caisse ; h : hauteur du plancher */
export function dessousAuto(L, W, h = 0.2) {
  if (!carre) preparer();
  const a = new THREE.Mesh(carre, tache); a.scale.set(W + 0.5, 1, L + 0.55); a.position.y = 0.03; a.renderOrder = 1; a.userData.noShadow = true;
  const b = new THREE.Mesh(carre, plancher); b.scale.set(W - 0.42, 1, L - 0.5); b.position.y = h; b.castShadow = true;
  return [a, b];
}
