import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Dans Node on ne vérifie que les volumes et les repères de l'animation.
// Les véritables textures sont rendues par banc-silhouettes.mjs.
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const dessin = {
  fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
  createRadialGradient: () => ({ addColorStop() {} }),
  getImageData: (x, y, w, h) => pixels(w, h), createImageData: pixels, putImageData() {},
};
globalThis.document = { createElement: () => ({ getContext: () => dessin }) };
globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false }) };
const { buildWeaponModel, GRIPS, SIGHTS } = await import('../client/src/player/weapon.js');
const { muzzleOf } = await import('../client/src/player/barrelHeat.js');
for (const id of ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'kar98k', 'kar98ks', 'sniper']) {
  test('Géométrie et repères du modèle ' + id, () => {
    const objet = buildWeaponModel(id);
    const boite = new THREE.Box3().setFromObject(objet, true);
    let triangles = 0;
    objet.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry;
      triangles += (g.index ?? g.attributes.position).count / 3;
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
    });
    assert.ok(triangles >= 2000 && triangles <= 10000, String(triangles));
    assert.ok(boite.containsPoint(muzzleOf(objet)));
    const s = SIGHTS[id];
    assert.equal(Boolean(s), !['pompe', 'sniper', 'kar98ks'].includes(id));
    const mobile = objet.userData.mag;
    assert.equal(Boolean(mobile), ['ak', 'm4', 'm16', 'famas', 'mp5', 'sniper'].includes(id));
    if (mobile) {
      assert.ok(mobile.group.parent === objet);
      assert.ok(mobile.grab.toArray().every(Number.isFinite));
      assert.ok(Math.abs(mobile.axis.length() - 1) < 1e-6 && mobile.len > 0);
    }
    if (s) for (const i of [0, 2]) {
      const p = new THREE.Vector3(0, s[i + 1], -s[i]);
      assert.ok(boite.containsPoint(p), 'Repère de caméra hors champ du modèle');
    }
    for (const main of [GRIPS[id].l, GRIPS[id].r]) {
      const p = new THREE.Vector3(...main.pos);
      assert.ok(boite.containsPoint(p), 'Repère de main hors volume');
    }
  });
}
