// Matrices figées (render/freeze.js) : un objet qui change de parent est encore suivi.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFreezer } from '../client/src/render/freeze.js';

test('objet ajouté après coup, passé d’un parent à l’autre par add puis attach', () => {
  const scene = new THREE.Scene(), a = new THREE.Group(), b = new THREE.Group(); a.position.x = 5; b.position.x = -3; scene.add(a, b);
  const f = createFreezer(scene), o = new THREE.Object3D(), x = () => { f.update(); scene.updateMatrixWorld(); return o.matrixWorld.elements[12]; };
  a.add(o); o.position.x = 1; assert.equal(x(), 6);
  b.attach(o); assert.ok(Math.abs(x() - 6) < 1e-9);
  o.position.x = 10; assert.equal(x(), 7, 'plus suivi après attach');
  a.add(o); assert.equal(x(), 15);
});
