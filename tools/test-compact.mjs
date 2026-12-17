// node --test tools/test-compact.mjs — géométrie compacte (render/compact.js) :
// même image que la soupe d'origine passée par computeVertexNormals.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { soupGeometry } from '../client/src/render/compact.js';

function soup() {
  // murs (rectangles a,b,c / a,c,d), un toit en triangles isolés, deux
  // triangles non coplanaires qui ressemblent à un rectangle, une couleur > 1
  const pos = [], uv = [], col = [];
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const x1 = r() * 100, z1 = r() * 100, x2 = x1 + r() * 8, z2 = z1 + r() * 8, y0 = r() * 3, y1 = y0 + 3 + r() * 20;
    pos.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y0, z1, x2, y1, z2, x1, y1, z1);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    const c = [r(), r(), r()];
    for (let k = 0; k < 6; k++) col.push(...c);
  }
  for (let i = 0; i < 10; i++) {
    for (let k = 0; k < 3; k++) { pos.push(r() * 50, 20 + r() * 4, r() * 50); uv.push(r(), r()); col.push(r(), r(), r()); }
  }
  // faux rectangle plié
  pos.push(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0.5);
  uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  for (let k = 0; k < 6; k++) col.push(0.5, 0.5, 0.5);
  return { pos, uv, col };
}

test('même géométrie, normales et attributs que la soupe', () => {
  const { pos, uv, col } = soup();
  const ref = new THREE.BufferGeometry();
  ref.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ref.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  ref.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  ref.computeVertexNormals();
  const g = soupGeometry(pos, [['uv', uv, 2], ['color', col, 3]]);
  const back = g.toNonIndexed();
  assert.equal(back.attributes.position.count, ref.attributes.position.count);
  for (const name of ['position', 'uv', 'color', 'normal']) {
    const a = ref.attributes[name], b = back.attributes[name];
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) {
      const x = a.array[i * a.itemSize + k];
      const y = b.normalized ? b.getComponent(i, k) : b.array[i * b.itemSize + k];
      assert.ok(Math.abs(x - y) < (name === 'position' || name === 'uv' ? 1e-4 : 2e-4), `${name} ${i}.${k} : ${x} ≠ ${y}`);
    }
  }
  // 40 murs → 4 sommets chacun, le reste en triangles
  assert.equal(g.attributes.position.count, 40 * 4 + 10 * 3 + 6);
  assert.ok(g.attributes.color.array instanceof Uint16Array);
});

test('couleur hors de [0 ; 1] gardée en flottants', () => {
  const g = soupGeometry([0, 0, 0, 1, 0, 0, 0, 1, 0], [['color', [2, 0, 0, 2, 0, 0, 2, 0, 0], 3]]);
  assert.ok(g.attributes.color.array instanceof Float32Array);
  assert.equal(g.attributes.color.array[0], 2);
});

test('rectangles dans l’autre ordre (a,c,b / a,d,c)', () => {
  // pushQuad de rail.js : p0, p2, p1, p0, p3, p2
  const p = [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]];
  const pos = [...p[0], ...p[2], ...p[1], ...p[0], ...p[3], ...p[2]];
  const g = soupGeometry(pos, []);
  assert.equal(g.attributes.position.count, 4);
  const ref = new THREE.BufferGeometry();
  ref.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ref.computeVertexNormals();
  const back = g.toNonIndexed();
  for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) {
    assert.ok(Math.abs(back.attributes.position.getComponent(i, k) - ref.attributes.position.getComponent(i, k)) < 1e-6);
    assert.ok(Math.abs(back.attributes.normal.getComponent(i, k) - ref.attributes.normal.getComponent(i, k)) < 1e-4);
  }
});

test('tileBigMeshes : mêmes triangles, sommets fusionnés, 16 bits', async () => {
  const { tileBigMeshes } = await import('../client/src/render/tiles.js');
  const pos = [], col = [];
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16000; i++) { // 32 000 triangles sur 3 km
    const x = r() * 3000 - 1500, z = r() * 3000 - 1500, y = r() * 10;
    const P = [[x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1]];
    const order = i % 2 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const c = [r(), r(), r()];
    for (const k of order) { pos.push(...P[k]); col.push(...c); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  scene.add(mesh);
  const res = tileBigMeshes(scene);
  assert.equal(res.split, 1);
  // triangle → clé de position, valeurs couleur + normale comparées à 2e-4 près
  const tri = (g, t) => {
    const ids = [0, 1, 2].map((j) => (g.index ? g.index.getX(t * 3 + j) : t * 3 + j));
    const k = ids.map((i) => [0, 1, 2].map((c) => g.attributes.position.getComponent(i, c).toFixed(3)).join(',')).join(' ');
    const v = ids.flatMap((i) => [0, 1, 2].flatMap((c) => [g.attributes.color.getComponent(i, c), g.attributes.normal.getComponent(i, c)]));
    return [k, v];
  };
  const want = new Map();
  for (let t = 0; t < geo.attributes.position.count / 3; t++) { const [k, v] = tri(geo, t); want.set(k, v); }
  let verts = 0, n = 0;
  for (const m of mesh.userData.tiles) {
    const g = m.geometry;
    assert.ok(g.attributes.normal.array instanceof Int16Array && g.attributes.color.array instanceof Uint16Array);
    verts += g.attributes.position.count;
    for (let t = 0; t < g.index.count / 3; t++) {
      const [k, v] = tri(g, t);
      const w = want.get(k);
      assert.ok(w, `triangle inconnu ${k}`);
      v.forEach((x, i) => assert.ok(Math.abs(x - w[i]) < 2e-4, `${k} : ${x} ≠ ${w[i]}`));
      n++;
    }
  }
  assert.equal(n, want.size);
  assert.ok(verts <= 16000 * 4 + mesh.userData.tiles.length * 8, `sommets ${verts}`);
});
