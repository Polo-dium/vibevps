import * as THREE from 'three';

// Three valide les attributs du premier maillage, mais ignore les attributs
// supplémentaires des suivants. Séparer aussi les formats de stockage pour
// que les vues locales des sommets conservent leur type.
function layout(geo) {
  const attrs = geo.attributes;
  return JSON.stringify([!!geo.index, ...Object.keys(attrs).sort().map((name) => {
    const a = attrs[name];
    return [name, a.itemSize, a.normalized, a.array.constructor.name];
  })]);
}

// Regrouper par matériau sans rendre une tuile de plus. Les sources restent
// dans la scène pour la physique, les tags et les masquages par distance.
// BatchedMesh refait le test de sphère pour chaque caméra, ombres comprises.
export function batchCityTiles(ctx, renderer, quality) {
  // ESSAI AU PALIER ÉLEVÉ (22/12/2026) : `?lots` bâtit et allume les lots en
  // Élevé ; sans cette adresse, rien n'y change. Pas de bascule à chaud pour
  // comparer : elle enverrait la ville DEUX fois au GPU (onglet tué au banc).
  const essai = ctx.detail === 'eleve' && /[?&]lots\b/.test(globalThis.location?.search ?? '');
  if ((ctx.detail !== 'moyen' && !essai) || !renderer.extensions.has('WEBGL_multi_draw')) return;
  const enLots = (niveau) => niveau === 'moyen' || (essai && niveau === 'eleve');
  ctx.lotsEleve = essai;
  const { scene } = ctx;
  const groups = new Map();
  scene.traverse((o) => {
    if (!(o.userData.tileOf || o.userData.cityTile || o.userData.cityPart) ||
        !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) ||
        !o.geometry.attributes.position || Object.values(o.geometry.attributes).some(a => !a.isBufferAttribute || !a.array) ||
        Object.keys(o.geometry.morphAttributes).length || o.children.length || o.customDepthMaterial ||
        o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const key = [o.parent.id, o.material.id, o.renderOrder, o.castShadow, o.receiveShadow, o.userData.tileOf?.id, layout(o.geometry)].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(o);
  });
  const batches = [];
  for (const tiles of groups.values()) {
    if (tiles.length < 3) continue;
    const first = tiles[0];
    const vertices = tiles.reduce((n, o) => n + o.geometry.attributes.position.count, 0);
    const indices = tiles.reduce((n, o) => n + (o.geometry.index?.count ?? 0), 0);
    const batch = new THREE.BatchedMesh(tiles.length, vertices, indices, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    batch.userData.noCull = true;
    batch.frustumCulled = false; // chaque pièce est testée séparément
    batch.visible = false;
    // Construire le lot en entier avant de toucher aux tableaux des sources.
    try {
      for (const o of tiles) {
        const id = batch.addInstance(batch.addGeometry(o.geometry));
        o.updateMatrix();
        batch.setMatrixAt(id, o.matrix);
      }
    } catch (error) {
      batch.dispose();
      console.warn('Lot de ville incompatible, rendu individuel conservé', first.name, error);
      continue;
    }
    let offset = 0;
    for (const o of tiles) {
      const geo = o.geometry;
      // Géométries dédiées : garder une vue locale des sommets pour les
      // raycasts, au lieu de conserver deux copies en mémoire CPU.
      if (o.userData.cityTile || o.userData.tileOf) {
        for (const [name, attr] of Object.entries(geo.attributes)) {
          const start = offset * attr.itemSize;
          attr.array = batch.geometry.attributes[name].array.subarray(start, start + attr.array.length);
        }
      }
      offset += geo.attributes.position.count;
    }
    first.parent.add(batch);
    batches.push({ tiles, batch });
    // repérés par la préchauffe de la ville lointaine (farCity.js)
    batch.userData.lot = true;
    for (const o of tiles) o.userData.enLot = true;
  }

  // Libérer uniquement les tampons de géométrie devenus inutiles. Three
  // les recrée à la demande à partir des tableaux CPU. batch.dispose()
  // détruirait aussi les textures nécessaires au retour en Moyen.
  let grouped = enLots(quality.level);
  quality.onChange((_, level) => {
    const next = enLots(level);
    if (next === grouped) return;
    grouped = next;
    for (const { tiles, batch } of batches) {
      if (next) {
        for (const o of tiles) o.geometry.dispose();
      } else {
        batch.geometry.dispose();
      }
    }
  });

  // farCity masque les originaux par tranches avant chaque capture. Lire
  // leur visibilité à cet instant, puis la restituer avant son propre retour.
  const hidden = [];
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    if (!enLots(quality.level) || ctx.inHiFi || ctx.noBatches) return;
    for (const { tiles, batch } of batches) {
      let any = false;
      for (let i = 0; i < tiles.length; i++) {
        const o = tiles[i];
        batch.setVisibleAt(i, o.visible);
        if (!o.visible) continue;
        if (o.userData.cityPart === 'jet') batch.setMatrixAt(i, o.matrix);
        hidden.push(o);
        o.visible = false;
        any = true;
      }
      batch.visible = any;
    }
  };
  scene.onAfterRender = function (...args) {
    for (const o of hidden) o.visible = true;
    hidden.length = 0;
    for (const { batch } of batches) batch.visible = false;
    after.apply(this, args);
  };
}
