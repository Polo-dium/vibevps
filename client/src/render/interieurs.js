// VUS DE L'INTÉRIEUR (22/12/2026, Polo : « 20 images/s dans la basilique ») :
// sous la voûte de la basilique ou de la cathédrale, toute la ville partait
// quand même à la carte graphique, cachée derrière les murs. Ici, le
// temps du rendu, on ne garde que la salle, ce qui est à deux pas — et, si la
// grande porte est dans le champ, ce qui se voit À TRAVERS elle.
// ctx.interieurs : { dedans(p), porte: [x, y, z] | null, nx, nz (vers dehors), demi, h }
import * as THREE from 'three';

const PRES = 45; // m : l'édifice lui-même, les gens, les effets
const vues = new WeakMap(); // objet → { dx, dy, dz, r } : centre par rapport à son origine
const boite = new THREE.Box3(), sph = new THREE.Sphere();
/** étendue d'un objet de la scène, relative à son origine (en cache) */
export function volume(o) {
  let v = vues.get(o);
  if (v && (v.n == null || v.n === o.count)) return v; // (série triée par distance : son étendue bouge)
  // maillages qui couvrent la ville (instances sans tri, points, lots) : jamais « près »
  if (o.isInstancedMesh && o.count > 0 && o.count <= 3000) { // petite série (mobilier d'une salle) : sa vraie étendue
    o.computeBoundingSphere(); sph.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
    const e = o.matrixWorld.elements;
    v = { dx: sph.center.x - e[12], dy: sph.center.y - e[13], dz: sph.center.z - e[14], r: sph.radius, n: o.count };
  } else if (o.isInstancedMesh || o.isBatchedMesh || (o.isPoints && !o.frustumCulled)) v = { r: Infinity };
  else {
    if (o.isMesh || o.isPoints || o.isLine) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); }
    else { boite.setFromObject(o); if (boite.isEmpty()) return { dx: 0, dy: 0, dz: 0, r: 1 }; boite.getBoundingSphere(sph); }
    const e = o.matrixWorld.elements;
    v = Number.isFinite(sph.radius) ? { dx: sph.center.x - e[12], dy: sph.center.y - e[13], dz: sph.center.z - e[14], r: sph.radius } : { r: Infinity };
  }
  vues.set(o, v);
  return v;
}

// (un monde posé dans un autre — orDansLyon.js — compte par ses pièces, pas d'un bloc)
function* enfants(s) { for (const o of s.children) { yield o; if (o.userData.sousScene && o.visible) yield* o.children; } }

export function createInterieurs(ctx, { scene, camera }) {
  const champ = new THREE.Frustum(), mat = new THREE.Matrix4();
  const oeil = new THREE.Vector3(), c = new THREE.Vector3(), coins = [0, 1, 2, 3].map(() => new THREE.Vector3()), plans = [0, 1, 2, 3].map(() => new THREE.Plane());
  const caches = [], stats = { actif: false, caches: 0, porte: false };

  // pyramide œil → porte ; false si la porte est hors du champ de la caméra
  function parLaPorte(I) {
    if (!I.porte) return false; // (rien ne donne sur le jour)
    const [x, y, z] = I.porte, tx = -I.nz, tz = I.nx, d = I.demi + 0.4;
    sph.center.set(x, y + I.h / 2, z); sph.radius = Math.hypot(d, I.h / 2 + 0.4);
    champ.setFromProjectionMatrix(mat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // tout contre la porte (ou dans l'embrasure) : on voit presque tout
    const recul = (x - oeil.x) * I.nx + (z - oeil.z) * I.nz;
    if (recul < 1.5) return 'tout';
    coins[0].set(x - tx * d, y - 0.5, z - tz * d); coins[1].set(x + tx * d, y - 0.5, z + tz * d);
    coins[2].set(x + tx * d, y + I.h + 0.4, z + tz * d); coins[3].set(x - tx * d, y + I.h + 0.4, z - tz * d);
    // hors champ si les quatre coins sont du mauvais côté d'un même bord d'écran
    if (champ.planes.some((q) => coins.every((k) => q.distanceToPoint(k) < 0))) return false;
    for (let i = 0; i < 4; i++) {
      plans[i].setFromCoplanarPoints(oeil, coins[i], coins[(i + 1) % 4]);
      if (plans[i].distanceToPoint(sph.center) < 0) plans[i].negate();
    }
    return true;
  }
  const montrer = () => { for (const o of caches) o.visible = true; caches.length = 0; };

  return {
    stats, coupe: false, // (bancs)
    // juste avant le rendu (caméra à jour) ; `apres` remet tout en place
    avant() {
      stats.actif = false; stats.caches = 0;
      if (this.coupe || ctx.inHiFi || state0(ctx)) return;
      camera.getWorldPosition(oeil);
      // (les poches — traboules, crypte, café — sont hors carte : déjà légères)
      const I = ctx.interieurs?.find((q) => q.dedans(oeil));
      if (!I) return;
      const p = parLaPorte(I);
      stats.porte = !!p;
      if (p === 'tout') return;
      stats.actif = true;
      for (const o of enfants(scene)) {
        if (!o.visible || o.isLight || o === camera || o.userData.dansInterieur) continue;
        // ciel, horizon, astres : seulement par la porte
        if (o.renderOrder <= -4 || o.renderOrder >= 900) { if (!p) { o.visible = false; caches.push(o); } continue; }
        const v = volume(o);
        let garde;
        if (v.r === Infinity) garde = p;
        else {
          const e = o.matrixWorld.elements;
          c.set(e[12] + v.dx, e[13] + v.dy, e[14] + v.dz);
          garde = v.r < 90 && c.distanceTo(oeil) - v.r < PRES;
          if (!garde && p) garde = plans.every((q) => q.distanceToPoint(c) > -v.r);
        }
        if (!garde) { o.visible = false; caches.push(o); }
      }
      stats.caches = caches.length;
    },
    apres: montrer,
  };
}
const state0 = (ctx) => !!ctx.tournageSansFete; // (tournage : on ne touche à rien)
