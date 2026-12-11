import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { batchCityTiles } from '../client/src/render/tileBatches.js';

function setup(detail = 'moyen', multi = true) {
  const scene = new THREE.Scene();
  const ctx = { scene, detail };
  const quality = { level: detail };
  const mat = new THREE.MeshLambertMaterial();
  const tiles = [-2, 0, 2, 100].map((x) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    o.position.set(x, 0, -5);
    o.userData.cityTile = true;
    o.castShadow = true;
    scene.add(o);
    return o;
  });
  const renderer = { extensions: { has: () => multi }, coordinateSystem: THREE.WebGLCoordinateSystem };
  batchCityTiles(ctx, renderer, quality);
  scene.updateMatrixWorld(true);
  return { scene, ctx, quality, tiles, renderer, batch: scene.children.find(o => o.isBatchedMesh) };
}

test('Palier élevé, bas et absence de WEBGL_multi_draw', () => {
  for (const [level, ext] of [['eleve', true], ['bas', true], ['moyen', false]]) {
    assert.equal(setup(level, ext).batch, undefined);
  }
});

test('Visibilité, frustum, cible de raycast et restauration après chaque vue', () => {
  const { scene, tiles, renderer, batch } = setup();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 30);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
  assert.equal(ray.intersectObjects(tiles)[0].object, tiles[1]);
  tiles[0].visible = false;
  scene.onBeforeRender();
  assert.ok(batch.visible && batch.castShadow);
  assert.ok(tiles.every(o => !o.visible));
  assert.equal(batch.getVisibleAt(0), false);
  assert.equal(batch.getVisibleAt(1), true);
  batch.onBeforeRender(renderer, scene, camera, batch.geometry, batch.material);
  assert.equal(batch._multiDrawCount, 2);
  scene.onAfterRender();
  assert.deepEqual(tiles.map(o => o.visible), [false, true, true, true]);
  assert.equal(batch.visible, false);
  tiles[0].visible = true;
  scene.onBeforeRender();
  assert.equal(batch.getVisibleAt(0), true);
  scene.onAfterRender();
});

test('Retour au rendu original pour arène et changement de palier', () => {
  const { scene, ctx, quality, batch, tiles } = setup();
  for (const [level, arena] of [['moyen', true], ['eleve', false], ['bas', false]]) {
    ctx.inHiFi = arena;
    quality.level = level;
    scene.onBeforeRender();
    assert.ok(!batch.visible && tiles.every(o => o.visible));
    scene.onAfterRender();
  }
});
