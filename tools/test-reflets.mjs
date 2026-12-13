import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ajouterFeu, fenetresQuai, installerReflets } from '../client/src/render/reflets.js';

function quartier(detail = 'moyen') {
  return {
    detail, env: { night: 0 }, updatables: [], scene: new THREE.Scene(),
    pois: [{ id: 'basilique', x: -250, z: 0 }], terrainHeight: () => 110,
    waterMask: { isWater: (x, z) => z >= 10 && z < 40 },
  };
}

function construire(ctx) {
  ajouterFeu(ctx, 10, 5, 15, 2, 1, 0.6, 0.3);
  return installerReflets(ctx, [[0, 0, 0], [1, 18, 3], [0, -180, 0]], -1.6, {});
}

test('Sources stables, lampes du quai et du pont, monument et exclusion des rues éloignées', () => {
  const mesh = construire(quartier());
  const geo = mesh.geometry;
  assert.equal(geo.instanceCount, 8);
  assert.equal(geo.index.count, 6);
  assert.ok(mesh.material.forceSinglePass && !mesh.material.depthWrite);
  assert.ok(mesh.userData.horsPanorama && mesh.userData.noShadow && mesh.userData.noCull);
  const a = geo.attributes.foyer;
  assert.equal(a.getY(2), 7.5);
  assert.equal(a.getY(3), 142);
  assert.ok(a.array.every(Number.isFinite));
  assert.deepEqual(a.array, construire(quartier()).geometry.attributes.foyer.array);
});

test('Les murs tournés vers la rue ne créent pas de reflets', () => {
  const ctx = quartier();
  const mur = cz => fenetresQuai(ctx, 0, 0, 60, 0, 60, 30, cz, 0, 18, 0, 20, 6, new THREE.Color(0xe4c398));
  mur(5);
  assert.equal(ctx.feuxRives, undefined);
  mur(-5);
  assert.ok(ctx.feuxRives.length > 0 && ctx.feuxRives.length <= 70);
});

test('Extinction de jour et en Bas, raccourcissement sous la pluie et le vent', () => {
  const bas = quartier('bas');
  assert.equal(construire(bas), undefined);
  assert.equal(bas.scene.children.length, 0);
  for (const palier of ['moyen', 'eleve']) {
    const ctx = quartier(palier);
    const mesh = construire(ctx);
    const actualiser = () => ctx.updatables.forEach(f => f());
    actualiser();
    assert.equal(mesh.visible, false);
    ctx.env.night = 1;
    actualiser();
    assert.equal(mesh.visible, true);
    for (const [storm, vent] of [[0, 0], [0.8, 0], [0, 1]]) {
      Object.assign(ctx.env, { storm, vent });
      actualiser();
      assert.equal(mesh.material.uniforms.agitation.value, Math.max(storm, vent));
    }
    ctx.palier = () => 'bas';
    actualiser();
    assert.equal(mesh.visible, false);
  }
});
