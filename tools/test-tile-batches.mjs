import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { batchCityTiles } from '../client/src/render/tileBatches.js';

function setup(detail = 'moyen', multi = true, prepare = () => {}) {
  const scene = new THREE.Scene();
  const ctx = { scene, detail };
  let notify;
  const quality = {
    level: detail,
    onChange(fn) { notify = fn; },
    set(level) { this.level = level; notify?.({}, level); },
  };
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
  prepare(tiles, scene);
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
    quality.set(level);
    scene.onBeforeRender();
    assert.ok(!batch.visible && tiles.every(o => o.visible));
    scene.onAfterRender();
  }
});

test('Une tuile de format différent reste individuelle, quel que soit son ordre', () => {
  for (const i of [0, 3]) {
    for (const variant of ['color', 'index', 'normalized', 'type']) {
      const { scene, batch, tiles } = setup('moyen', true, (list) => {
        const g = list[i].geometry;
        if (variant === 'color') g.setAttribute('color', g.attributes.normal.clone());
        if (variant === 'index') list[i].geometry = g.toNonIndexed();
        if (variant === 'normalized') g.attributes.uv.normalized = true;
        if (variant === 'type') g.setAttribute('uv', new THREE.Uint16BufferAttribute(g.attributes.uv.array, 2));
      });
      scene.onBeforeRender();
      assert.ok(batch.visible);
      assert.deepEqual(tiles.filter(o => o.visible), [tiles[i]]);
      scene.onAfterRender();
      assert.ok(tiles.every(o => o.visible));
    }
  }
});

test('Échec en cours de lot sans altérer les sources ni bloquer le lot suivant', (t) => {
  const proto = THREE.BatchedMesh.prototype;
  const add = proto.addGeometry;
  let n = 0;
  t.mock.method(proto, 'addGeometry', function (geo) {
    if (++n === 2) throw new Error('incompatibilité simulée');
    return add.call(this, geo);
  });
  const warn = t.mock.method(console, 'warn', () => {});
  const dispose = t.mock.method(proto, 'dispose');
  let original;
  const { scene, batch, tiles } = setup('moyen', true, (list, world) => {
    original = list[0].geometry.attributes.position.array;
    const mat = new THREE.MeshBasicMaterial();
    for (const o of list) {
      const extra = new THREE.Mesh(o.geometry.clone(), mat);
      extra.userData.cityTile = true;
      world.add(extra);
    }
  });
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(dispose.mock.callCount(), 1);
  assert.equal(tiles[0].geometry.attributes.position.array, original);
  scene.onBeforeRender();
  assert.ok(tiles.every(o => o.visible) && batch.visible);
  scene.onAfterRender();
});

test('Deux cycles libèrent les tampons sortants et préservent les données CPU', () => {
  const { quality, batch, tiles, scene } = setup();
  const data = tiles[0].geometry.attributes.position.array;
  let grouped = 0, sources = 0;
  batch.geometry.addEventListener('dispose', () => grouped++);
  for (const o of tiles) o.geometry.addEventListener('dispose', () => sources++);
  for (let i = 1; i <= 2; i++) {
    quality.set('eleve');
    quality.set('bas');
    assert.equal(grouped, i);
    assert.equal(sources, (i - 1) * tiles.length);
    quality.set('moyen');
    assert.equal(sources, i * tiles.length);
    assert.equal(tiles[0].geometry.attributes.position.array, data);
    scene.onBeforeRender();
    assert.ok(batch.visible);
    scene.onAfterRender();
  }
});
