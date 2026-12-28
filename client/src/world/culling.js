import * as THREE from 'three';
import { vol } from '../render/instlod.js';

/** écart de hauteur qui compte dans la distance : rien au sol ; en l'air, celui de l'OBJET — jusqu'au 26/12/2026 on
 *  prenait la hauteur du joueur, et l'avion qu'il pilotait s'effaçait au-dessus de 860 m (capture de Polo) */
export const ecartHauteur = (enHauteur, yJoueur, yObjet) => (enHauteur > 0 ? Math.min(enHauteur, Math.abs(yJoueur - yObjet)) : 0);

// MASQUAGE PAR DISTANCE DU PETIT DÉCOR
//
// Mesuré sur le Grand Lyon : les bâtiments ne coûtent que ~35 draw calls
// (ils sont groupés en tuiles, et three.js frustum-cull le reste), mais le
// petit décor en coûte ~700 — près de 2 700 meshes individuels (mobilier
// urbain, PNJ, bornes, terrasses, néons…), chacun son propre draw call.
// C'est LE poste qui met les petites configurations à genoux.
//
// On masque donc tout objet « petit » (rayon < BIG) au-delà de la portée de
// vue. Rien d'autre ne change : les colliders, les interactions et les tirs
// ne regardent pas la visibilité — seul le RENDU est coupé.
const BIG = 70; // au-delà, c'est du décor de fond (terrain, ville, ciel, collines)
const HYST = 60; // marge anti-clignotement à la frontière
// Taille apparente : au-delà de 100·r m, un objet de rayon r ne fait plus
// qu'une dizaine de pixels dans la brume — un passant (1 m) disparaît à
// 150 m, un kiosque (5 m) à 500 m. Un objet fait de beaucoup de pièces
// (n draw calls) part plus tôt, en 1/√n : un stand de 46 pièces de 9 m à
// ~375 m. En avion, c'était ~800 draw calls de petit décor jusqu'à 2 km.
// Plancher à 150 m.
const sizeView = (view, r, n = 1, k = 1) =>
  Math.min(view, Math.max(150 * Math.max(k, 0.6), r * 100 * k * Math.max(0.35, Math.min(1, Math.sqrt(8 / Math.max(1, n))))));

export function createDistanceCuller(scene, playerPos, part = () => 1) { // (part : render/allure.js)
  const items = [];
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();

  // On mesure chaque enfant direct de la scène (au démarrage, puis toutes
  // les 2 s pour ceux ajoutés plus tard : stands, modèles chargés à la
  // volée…). On retient le décalage entre son origine et le centre de son
  // volume englobant, pour que les objets qui BOUGENT (voitures, PNJ,
  // avions) restent correctement situés sans tout recalculer.
  const seen = new Set();
  function track(o) {
    if (o.isLight || o.isCamera || o.userData?.noCull) { seen.add(o); return; }
    // Volumes recalculés : une géométrie partagée (humains sculptés) dont la
    // boîte avait été mesurée VIDE avant d'être remplie restait invisible au
    // masquage — ~120 personnages dessinés jusqu'à 2,4 km.
    o.traverse((m) => {
      if (!m.geometry || m.isInstancedMesh) return;
      if (m.geometry.boundingBox?.isEmpty()) m.geometry.computeBoundingBox();
      if (m.geometry.boundingSphere && !(m.geometry.boundingSphere.radius > 0)) m.geometry.computeBoundingSphere();
    });
    o.updateWorldMatrix(true, true);
    box.setFromObject(o);
    if (box.isEmpty()) return; // pas encore rempli : on repassera
    seen.add(o);
    box.getBoundingSphere(sphere);
    if (!Number.isFinite(sphere.radius)) return;
    // Grand ensemble (place Bellecour : statue, bancs, bornes, massifs…) :
    // on descend d'un cran et on traite ses éléments un par un
    if (sphere.radius > BIG) {
      if (!o.isMesh && !o.isPoints) for (const c of o.children) track(c);
      return;
    }
    let n = 0;
    o.traverse((m) => { if (m.isMesh || m.isPoints || m.isLine) n++; });
    items.push({
      o,
      n,
      // décalage centre ↔ origine MONDE de l'objet (matrixWorld, tenue à
      // jour à chaque frame : vaut aussi pour les éléments d'un ensemble)
      ox: sphere.center.x - o.matrixWorld.elements[12],
      oy: sphere.center.y - o.matrixWorld.elements[13],
      oz: sphere.center.z - o.matrixWorld.elements[14],
      r: sphere.radius,
      shown: o.visible,
      // On ne touche jamais à un objet déjà masqué par une autre logique
      // (intérieur de l'arcade, avion pris par un autre joueur…) : on ne
      // gère que ceux qu'on a nous-mêmes masqués.
      owned: false,
    });
  }
  for (const o of scene.children) track(o);

  let timer = 0, rescan = 2;
  function update(dt, viewDistance) {
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    rescan -= 0.25;
    if (rescan <= 0) {
      rescan = 2;
      for (const o of scene.children) if (!seen.has(o)) track(o);
    }
    const p = playerPos();
    if (!p) return;
    const view0 = viewDistance ?? 99999, k = part() ?? 1;
    for (const it of items) {
      const cx = it.o.matrixWorld.elements[12] + it.ox;
      const cz = it.o.matrixWorld.elements[14] + it.oz;
      const d = Math.hypot(cx - p.x, cz - p.z, ecartHauteur(vol.h, p.y, it.o.matrixWorld.elements[13] + it.oy)) - it.r;
      const view = sizeView(view0, it.r, it.n, k);
      if (d > view + HYST) {
        if (it.o.visible) { it.o.visible = false; it.owned = true; }
      } else if (d < view && it.owned) {
        // forceHidden : un autre système veut cet objet masqué (avion pris
        // par un autre joueur…). On lui rend la main sans le réafficher.
        if (!it.o.userData?.forceHidden) it.o.visible = true;
        it.owned = false;
      }
    }
  }

  // Exposé pour les tests : permet de vérifier l'invariant « rien de masqué
  // par nous ne doit se trouver à portée de vue ».
  function audit(p, view) {
    let owned = 0, faute = 0, pireEcart = 0;
    const ex = [];
    for (const it of items) {
      if (!it.owned) continue;
      owned++;
      const cx = it.o.matrixWorld.elements[12] + it.ox;
      const cz = it.o.matrixWorld.elements[14] + it.oz;
      const d = Math.hypot(cx - p.x, cz - p.z) - it.r;
      const v = sizeView(view, it.r, it.n, part() ?? 1);
      if (d < v) {
        faute++;
        pireEcart = Math.max(pireEcart, v - d);
        if (ex.length < 5) {
          ex.push({
            type: it.o.type, nom: it.o.name || '(sans nom)', visible: it.o.visible,
            d: Math.round(d), r: Math.round(it.r),
            pos: [Math.round(it.o.position.x), Math.round(it.o.position.z)],
            centre: [Math.round(cx), Math.round(cz)],
            enfants: it.o.children?.length ?? 0,
          });
        }
      }
    }
    return { total: items.length, masques: owned, fautes: faute, pireEcart: Math.round(pireEcart), exemples: ex };
  }

  return { update, audit, count: items.length };
}

/** EN ALTITUDE (26/12/2026, tablette de Polo : 24 à 39 images/s au-dessus de Lyon) : les monuments, les ponts, les poches
 *  hors carte (traboules, cafés, crypte), marqués `noCull`, partaient tous au GPU, à 7 600 m comme au sol (~200 dessins).
 *  Au-dessus de 500 m on les retire dès qu'ils sont plus loin que 30 fois leur rayon ; la ville légère montre leur volume.
 *  Par le masque de CALQUES, pas par `visible` : beaucoup gèrent eux-mêmes leur visibilité. */
export function loinEnVol(d, r, vue) { return d - r > Math.max(vue, r * 30); }
export function createHautVol(scene, playerPos) {
  let liste = null, t = 0, actif = false;
  const box = new THREE.Box3(), sph = new THREE.Sphere();
  function relever() {
    liste = [];
    for (const o of scene.children) {
      const seul = o.isMesh && !o.userData.noCull; // grands maillages d'un bloc : les ponts de pierre seulement
      if (o.isLight || o.isCamera || o.isInstancedMesh || o.isBatchedMesh || o.isPoints || o.isLine || o.userData.lod || o.userData.eau || o.userData.tileOf || o.userData.lot) continue;
      if (seul ? o.material?.name !== 'pierre-pont' : !o.userData.noCull) continue;
      if (/^(couronne|lyon-loin|region|mer-de-nuages|campagne|ciel|horizon|banlieue)/.test(o.name) || o.userData.animer || o.userData.setInterieur) continue;
      let libre = false; o.traverse((m) => { if (m.isMesh && m.frustumCulled === false && !m.isInstancedMesh) libre = true; }); if (libre) continue; // (suit l'œil)
      box.setFromObject(o); if (box.isEmpty()) continue; box.getBoundingSphere(sph); if (!(sph.radius < 260)) continue;
      const e = o.matrixWorld.elements; liste.push({ o, ox: sph.center.x - e[12], oy: sph.center.y - e[13], oz: sph.center.z - e[14], r: sph.radius, cache: null });
    }
  }
  const montrer = (it) => { for (const [m, k] of it.cache) if (m.layers.mask === 0) m.layers.mask = k; it.cache = null; };
  return {
    update(dt, vue) {
      if ((t -= dt) > 0) return; t = 0.25;
      const haut = vol.h > 500; if (!haut && !actif) return;
      if (!haut) { actif = false; for (const it of liste) if (it.cache) montrer(it); return; }
      actif = true; if (!liste) relever(); const p = playerPos(); if (!p) return;
      for (const it of liste) {
        const e = it.o.matrixWorld.elements, loin = loinEnVol(Math.hypot(e[12] + it.ox - p.x, e[13] + it.oy - p.y, e[14] + it.oz - p.z), it.r, vue);
        if (loin && !it.cache) { it.cache = []; it.o.traverse((m) => { if (m.layers.mask) { it.cache.push([m, m.layers.mask]); m.layers.mask = 0; } }); } else if (!loin && it.cache) montrer(it);
      }
    },
    stats: () => ({ suivis: liste?.length ?? 0, caches: liste?.filter((i) => i.cache).length ?? 0 }),
  };
}
