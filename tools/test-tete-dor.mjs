import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Scene } from 'three';
import { barques, marquerSerres, batirParc } from '../client/src/world/teteDor.js';
import { rescaleOsm } from '../shared/osmScale.js';

globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
const { buildWaterMask } = await import('../client/src/world/cityReal.js');
const carte = new URL('../client/public/lyon-osm.json', import.meta.url);
const data = existsSync(carte) && JSON.parse(readFileSync(carte));
if (data) rescaleOsm(data, 1, 1);
const mask = data && buildWaterMask(data.waterPolys, data.bound);

test('Barques synchronisées, aucune sur un masque sec', (tst) => {
  const eau = { isWater: () => true };
  const t = 1797144550000;
  tst.mock.method(Date, 'now', () => t);
  assert.deepEqual(barques(eau, 1), barques(eau, 1, t));
  assert.notDeepEqual(barques(eau, 1, t), barques(eau, 1, t + 1000));
  assert.deepEqual(barques({ isWater: () => false }, 1, t), []);
});

test('Les six trajets restent sur le lac OSM pendant des tours complets', { skip: !data }, () => {
  for (let t = 0; t < 215000; t += 125) {
    const poses = barques(mask, 1, t);
    assert.equal(poses.length, 6);
    for (const { x, z, ry } of poses) {
      for (const a of [-1.5, 1.5])
        for (const b of [-3.6, 2]) {
          assert.ok(mask.isWater(x + a * Math.cos(ry) + b * Math.sin(ry), z - a * Math.sin(ry) + b * Math.cos(ry)));
        }
      assert.ok(Math.hypot(x - 1517, z + 2512) > 55);
    }
  }
});

test('Serres OSM, passages, éclairage, visibilité et budget', { skip: !data }, () => {
  const presents = marquerSerres(data);
  assert.deepEqual(presents, [true, true, true]);
  assert.equal(data.buildings.filter((b) => b.serre && b.monument).length, 3);
  const ctx = {
    scene: new Scene(),
    detail: 'moyen',
    terrainHeight: (x, z) => (mask.isWater(x, z) ? -4 : 0),
    waterMask: mask,
    pois: [],
    colliders: [],
    updatables: [],
    env: { night: 0 },
  };
  batirParc(ctx, data, presents, -1.6);
  assert.equal(ctx.pois.length, 3);
  assert.equal(ctx.colliders.filter((c) => c.seg).length, 10);
  const [porte, , ile] = ctx.pois;
  const flotte = ctx.scene.getObjectByName('Barques de la Tête d’Or');
  assert.ok(flotte.isInstancedMesh);
  assert.equal(flotte.count, 0);
  ctx.updatables.forEach((f) => f());
  assert.equal(flotte.count, 6);
  assert.equal(ctx.terrainHeight(ile.x, ile.z + 60), -4);
  assert.ok(
    !ctx.colliders.some((c) => porte.x >= c.minX && porte.x <= c.maxX && porte.z >= c.minZ && porte.z <= c.maxZ),
  );
  for (let i = 0; i < 130; i++) assert.ok(ctx.terrainHeight(ile.x - i, ile.z) >= 0);
  let calls = 0,
    tris = 0;
  ctx.scene.traverse((o) => {
    if (!o.isMesh) return;
    const passes = o.castShadow ? 2 : 1;
    calls += passes;
    tris += ((passes * o.geometry.attributes.position.count) / 3) * (o.count ?? 1);
  });
  assert.ok(calls <= 10 && tris <= 80000, JSON.stringify({ calls, tris }));
  const glass = ctx.scene.getObjectByName('Grandes serres').children.find((o) => o.userData.vitrageParc);
  ctx.updatables.forEach((f) => f());
  const day = glass.material.emissiveIntensity;
  ctx.env.night = 1;
  ctx.playerPos = () => ({ x: 0, z: 0 });
  ctx.updatables.forEach((f) => f());
  assert.ok(glass.material.emissiveIntensity > day);
  assert.ok(ctx.scene.children.every((g) => !g.visible));
});

test('Construction sans controls avant le premier déplacement', () => {
  const ctx = {
    scene: new Scene(),
    detail: 'moyen',
    terrainHeight: () => 0,
    waterMask: { isWater: () => true },
    colliders: [],
    updatables: [],
    playerPos() {
      throw new Error('Contrôles non initialisés');
    },
  };
  batirParc(ctx, { scale: 1, hScale: 0.8, buildings: [] }, [], -1.6);
  assert.ok(ctx.extraTreeSpots.length > 30);
  assert.equal(ctx.scene.getObjectByName('Barques de la Tête d’Or').count, 0);
});
