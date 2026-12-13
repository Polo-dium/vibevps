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

test('Le tri ignore la rive sèche et suit un demi-tour sans attendre le délai', () => {
  const ctx=quartier();
  ctx.camera=new THREE.PerspectiveCamera(60,1.6,0.1,900);
  ctx.camera.position.set(0,3,0);
  ctx.env.night=1;
  ajouterFeu(ctx,0,6,60,2,1,1,1);
  const mesh=installerReflets(ctx,[],-1.6,{});
  const update=()=>ctx.updatables.forEach(f=>f());
  update();
  assert.equal(mesh.geometry.instanceCount,0);
  ctx.camera.lookAt(0,2,60);
  update();
  assert.equal(mesh.geometry.instanceCount,1);
  const t=mesh.geometry.attributes.intervalle;
  assert.ok(t.getX(0)>0 && t.getY(0)<1 && t.getX(0)<t.getY(0));
  ctx.waterMask.isWater=()=>false;
  ctx.camera.position.x=4;
  update();
  assert.equal(mesh.geometry.instanceCount,0);
});

test('Plafond par palier, sélection stable sans altérer la liste des foyers', () => {
  for (const [detail, limite] of [['moyen', 400], ['eleve', 900]]) {
    const ctx = quartier(detail);
    ctx.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
    ctx.camera.position.set(0, 3, 0);
    ctx.env.night = 1;
    for (let i=0; i<1000; i++) ajouterFeu(ctx, i/100, 6, 60, 2, 1, 1, 1);
    const mesh = installerReflets(ctx, [], -1.6, {});
    const update = () => ctx.updatables.forEach(f=>f());
    for (let i=0;i<2;i++) {
      ctx.camera.lookAt(0, 2, 60);
      update();
      assert.equal(mesh.geometry.instanceCount, limite);
      const attr = mesh.geometry.attributes.foyer;
      assert.equal(attr.getX(0),0);
      assert.ok(Math.abs(attr.getX(limite-1)-(limite-1)/100)<0.001);
      ctx.camera.lookAt(0, 2, -60);
      update();
      assert.equal(mesh.geometry.instanceCount, 0);
    }
  }
});

test('Le budget de surface réduit la largeur en vue dense, les bornes restent finies', () => {
  const ctx=quartier();
  ctx.camera=new THREE.PerspectiveCamera(75,16/9,0.1,1000);
  ctx.camera.position.set(0,4,0);
  ctx.camera.lookAt(0,1,55);
  ctx.env.night=1;
  for(let i=0;i<220;i++) ajouterFeu(ctx,i/20-5.5,6,55,2,1,1,1);
  const mesh=installerReflets(ctx,[],-1.6,{});
  ctx.updatables.forEach(f=>f());
  const {finesse}=mesh.material.uniforms;
  assert.ok(finesse.value>0 && finesse.value<1);
  const t=mesh.geometry.attributes.intervalle;
  for(let j=0;j<mesh.geometry.instanceCount;j++) {
    assert.ok(t.getX(j)>=0 && t.getX(j)<t.getY(j) && t.getY(j)<=1);
  }
  ctx.camera.lookAt(0,1,-55);
  ctx.updatables.forEach(f=>f());
  assert.equal(finesse.value,1);
});
