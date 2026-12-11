import * as THREE from 'three';

// Regrouper par matériau sans rendre une tuile de plus. Les sources restent
// dans la scène pour la physique, les tags et les masquages par distance.
// BatchedMesh refait le test de sphère pour chaque caméra, ombres comprises.
export function batchCityTiles(ctx, renderer, quality) {
  if (ctx.detail !== 'moyen' || !renderer.extensions.has('WEBGL_multi_draw')) return;
  const { scene } = ctx;
  const groups = new Map();
  scene.traverse((o) => {
    if (!(o.userData.tileOf || o.userData.cityTile || o.userData.cityPart) ||
        !o.isMesh || o.isInstancedMesh || o.children.length || o.customDepthMaterial ||
        o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const key = [o.parent.id, o.material.id, o.renderOrder, o.castShadow, o.receiveShadow, o.userData.tileOf?.id].join('/');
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
    let offset = 0;
    for (const o of tiles) {
      const geo = o.geometry;
      const id = batch.addInstance(batch.addGeometry(geo));
      o.updateMatrix();
      batch.setMatrixAt(id, o.matrix);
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
  }

  // farCity masque les originaux par tranches avant chaque capture. Lire
  // leur visibilité à cet instant, puis la restituer avant son propre retour.
  const hidden = [];
  const before = scene.onBeforeRender, after = scene.onAfterRender;
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    if (quality.level !== 'moyen' || ctx.inHiFi || ctx.noBatches) return;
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
