import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { marquerConfluence, batirConfluence } from '../client/src/world/confluence.js';
import { rescaleOsm } from '../shared/osmScale.js';

const carte = new URL('../client/public/lyon-osm.json', import.meta.url);

test('Emprises OSM de la Confluence et eau de la darse', { skip: !existsSync(carte) }, () => {
  const data = JSON.parse(readFileSync(carte));
  rescaleOsm(data, 1, 1);
  assert.deepEqual([...marquerConfluence(data)].sort(), ['musee', 'orange', 'vert']);
  const marqués = data.buildings.filter((b) => b.confluence);
  assert.ok(marqués.every((b) => b.monument));
  assert.ok(marqués.length >= 3 && marqués.length <= 7);
  const dedans = (x, z) =>
    data.waterPolys.some((ring) => {
      let inWater = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i],
          [c, d] = ring[j];
        if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inWater = !inWater;
      }
      return inWater;
    });
  assert.ok(dedans(-1210, 1710) && dedans(-1134, 1749) && dedans(-1050, 1810));
  assert.ok(!dedans(-1134, 1690) && !dedans(-1134, 1810));
});

function modèle() {
  const ctx = {
    scene: new THREE.Scene(),
    colliders: [],
    pois: [],
    interactables: [],
    updatables: [],
    waterMask: { isWater: (_, z) => z < 1900 },
    env: { night: 0 },
    playerPos: () => ({ x: 0, z: 0 }),
  };
  const sites = new Set(['musee', 'orange', 'vert']);
  batirConfluence(ctx, { scale: 1 }, sites, -1.6);
  return ctx;
}

test('Modèles déterministes, collisions, éclairage, coût maximal avec ombres', (t) => {
  // Seul le tracé du canvas est simulé. Géométries, matériaux et fusion sont réels.
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ fillRect() {}, beginPath() {}, arc() {}, fill() {} }) }),
  };
  t.after(() => {
    delete globalThis.document;
  });
  const a = modèle(),
    b = modèle();
  const empreinte = (ctx) => {
    const hash = createHash('sha256');
    ctx.scene.traverse((o) => {
      if (o.isMesh) for (const attr of Object.values(o.geometry.attributes)) hash.update(attr.array);
    });
    return hash.digest('hex');
  };
  assert.equal(empreinte(a), empreinte(b));
  assert.deepEqual(a.colliders, b.colliders);
  assert.ok(a.colliders.every((c) => c.minX < c.maxX && c.minY < c.maxY && c.minZ < c.maxZ));
  assert.equal(a.pois.filter((p) => p.id === 'musee').length, 1);
  const [p] = a.pois;
  assert.ok(!a.colliders.some((c) => p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ));
  let appels = 0,
    triangles = 0;
  a.scene.traverse((o) => {
    assert.ok(!o.isLight);
    if (!o.isMesh) return;
    const passes = o.userData.noShadow ? 1 : 2;
    appels += passes;
    triangles += (passes * o.geometry.attributes.position.count) / 3;
    assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
  });
  assert.equal(a.groupesConfluence.length, 4);
  assert.ok(appels <= 12 && triangles <= 80000, JSON.stringify({ appels, triangles }));
  a.env.night = 1;
  for (const update of a.updatables) update();
  assert.ok(a.groupesConfluence.every((g) => !g.visible));
  a.playerPos = () => p;
  for (const update of a.updatables) update();
  assert.ok(a.groupesConfluence.every((g) => g.visible));
});
