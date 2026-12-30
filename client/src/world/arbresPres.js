// LES ARBRES EN VOLUME AUTOUR DE L'ŒIL, HORS DE LA VILLE (30/12/2026, Polo : « les arbres en dehors de la ville disparaissent quand on
// approche »). Les bois du pays de Lyon n'étaient que des photos d'arbres ; or une photo s'efface à moins de 150 m (arbresLoin.js) pour
// laisser la place au vrai, qui n'existait qu'en ville. Mêmes modèles que Lyon, une réserve fixe recopiée quand on avance.
import * as THREE from 'three';
import { bareCrownGeometry, bareCrownMaterial, bareTrunkGeometry, everCrownGeometry, everFoliageMaterial, planeBarkTexture, treeCrownGeometry, treeFoliageMaterial, treeTrunkGeometry } from './trees.js';
import { fonduProche, FONDU1 } from './arbresLoin.js';
import { currentSeason } from './seasons.js';

export const PRES = FONDU1 + 16;
/** `ajouter(mesh)` pose le maillage dans la scène ; `cap` arbres au plus. Un arbre = [x, y, z, hauteur, largeur, persistant 0/1, r, v, b] */
export function creerArbresPres(ajouter, cap = 1100) {
  const nu = currentSeason() === 'hiver', inst = (g, m, n, nom) => {
    const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.frustumCulled = false; im.name = nom; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    Object.assign(im.userData, { noCull: true, noTile: true, noShadow: true }); ajouter(im); return im;
  };
  const tM = fonduProche(new THREE.MeshLambertMaterial({ map: planeBarkTexture() }), 'tronc'), cM = fonduProche(nu ? bareCrownMaterial().clone() : treeFoliageMaterial(0x5b8a3f), nu ? 'nu' : 'feuillu'), eM = fonduProche(everFoliageMaterial(), 'cedre');
  tM.userData.noSeason = eM.userData.noSeason = true; if (nu) cM.userData.noSeason = true;
  const tronc = inst(nu ? bareTrunkGeometry() : treeTrunkGeometry(), tM, cap, 'bois-pres-troncs'), cour = inst(nu ? bareCrownGeometry() : treeCrownGeometry(), cM, cap, 'bois-pres-couronnes'), pers = inst(everCrownGeometry(), eM, cap >> 1, 'bois-pres-persistants');
  const poser = (im, k, sx, sy, x, y, z, r, g, b) => { const a = im.instanceMatrix.array, o = k * 16; a.fill(0, o, o + 16); a[o] = a[o + 10] = sx; a[o + 5] = sy; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; const c = im.instanceColor.array; c[k * 3] = r; c[k * 3 + 1] = g; c[k * 3 + 2] = b; };
  const finir = (im, n) => { im.count = n; if (!n) return; for (const [t, k] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { t.clearUpdateRanges(); t.addUpdateRange(0, n * k); t.needsUpdate = true; } };
  return {
    maillages: [tronc, cour, pers], n: 0,
    /** L : tous les arbres, à plat ; seuls ceux à moins de PRES mètres sont dressés */
    maj(L, px, pz, loin = false) {
      let n = 0, a = 0, b = 0; if (!loin) for (let o = 0; o < L.length && n < cap; o += 9) {
        const x = L[o], z = L[o + 2], dx = x - px, dz = z - pz; if (dx * dx + dz * dz > PRES * PRES) continue; const y = L[o + 1], s = L[o + 3], w = L[o + 4], e = L[o + 5], st = s ** 0.62, t = (Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 43758.5) % 1;
        if (e) poser(tronc, n++, st, s, x, y + 1.2 * s, z, 0.2, 0.12, 0.09); else poser(tronc, n++, st, s, x, y + 1.2 * s, z, 0.52 + t * 0.2, 0.46 + t * 0.18, 0.38 + t * 0.16);
        if (e) { if (b < cap >> 1) poser(pers, b++, w * 1.05, s * 1.1, x, y + 3.7 * s, z, L[o + 6], L[o + 7], L[o + 8]); } else poser(cour, a++, w, s * 0.95, x, y + 3.6 * s, z, L[o + 6], L[o + 7], L[o + 8]);
      }
      finir(tronc, n); finir(cour, a); finir(pers, b); this.n = n;
    },
  };
}
