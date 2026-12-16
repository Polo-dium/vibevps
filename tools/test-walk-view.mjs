import test from 'node:test';
import assert from 'node:assert/strict';
import { canFollow, clearFraction, createChase } from '../client/src/player/chase.js';
import { createDaylight } from '../client/src/render/daylight.js';

const eye = { x: 0, y: 1.65, z: 0 };
function rig() {
  const boxes = [];
  const ctx = { colliders: { nearby: () => boxes } };
  const camera = {
    position: { ...eye, clone() { return { ...this }; },
      copy(p) { this.set(p.x, p.y, p.z); },
      set(x, y, z) { Object.assign(this, { x, y, z }); } },
    rotation: { x: 0, y: 0 }, updateMatrixWorld() {},
  };
  return { ctx, boxes, camera, chase: createChase(ctx, camera) };
}
const wall = { minX: -4, maxX: 4, minY: 0, maxY: 4, minZ: 1.7, maxZ: 1.71 };

test('arène, véhicules et vues réservées', () => {
  assert.ok(canFollow({}, {}, {}));
  assert.equal(canFollow({ inHiFi: true }, {}, {}), false);
  for (const key of ['photoMode','tournage','killcam','weaponEquipped','tagMode','driving','rangeSession'])
    assert.equal(canFollow({}, { [key]: true }, {}), false);
  for (const key of ['vehicle','flying','parachuteOpen'])
    assert.equal(canFollow({}, {}, { [key]: true }), false);
  assert.equal(canFollow({}, {}, {}, true), false);
});

test('mur mince, plafond et terrain', () => {
  const { ctx, boxes } = rig();
  boxes.push(wall);
  const reach = clearFraction(ctx, eye, 0, 0, 3);
  assert.ok(reach > 0.4 && reach < 0.5);
  boxes[0] = { ...wall, minZ: -2, maxZ: 2, minY: 2.1 };
  assert.ok(clearFraction(ctx, eye, 0, 1, 0) < 0.3);
  boxes.length = 0;
  ctx.terrainHeight = () => 1;
  assert.ok(clearFraction(ctx, eye, 0, -1, 0) < 0.5);
});

test('repli immédiat, retour progressif et restitution des yeux', () => {
  const { chase, camera, boxes } = rig();
  const frame = () => {
    const visible = chase.begin(1/60, true, 0);
    const z = camera.position.z;
    chase.end();
    assert.deepEqual({ x: camera.position.x, y: camera.position.y, z: camera.position.z }, eye);
    return visible ? z : 0;
  };
  for (let i = 0; i < 90; i++) frame();
  assert.ok(frame() > 2.4);
  boxes.push(wall);
  const near = frame();
  assert.ok(near > 1 && near < 1.5);
  boxes.pop();
  const recovering = frame();
  assert.ok(recovering > near && recovering < 2);
  boxes.push({ ...wall, minZ: 0.35 });
  assert.equal(frame(), 0);
  assert.equal(chase.begin(0.01, false, 0), false);
});

test('adaptation progressive et neutralité en arène, de nuit et en mode classique', () => {
  const { ctx, boxes } = rig();
  const adapt = createDaylight(ctx);
  function frame(daylight = 1, enabled = true) {
    const renderer = { toneMappingExposure: 1 };
    adapt(1/60, eye, { daylight, sunDir: { x: 0, y: 0.3, z: 0.95 } }, renderer,
      { color: { r: 1, b: 1 } }, { color: { b: 1 }, groundColor: { r: 1 } }, { intensity: 1 }, enabled);
    return renderer.toneMappingExposure;
  }
  boxes.push(wall);
  const first = frame();
  for (let i = 0; i < 150; i++) frame();
  assert.ok(first < 1 && frame() > 1.12 && frame() <= 1.14);
  boxes.pop();
  for (let i = 0; i < 90; i++) frame();
  assert.ok(frame() < 0.97);
  assert.equal(frame(0), 1);
  assert.equal(frame(1, false), 1);
  ctx.inHiFi = true;
  assert.equal(frame(), 1);
});

test('cadrage PC et mobile avec une caméra Three.js', async () => {
  const { PerspectiveCamera, Vector3 } = await import('three');
  for (const [fov, aspect] of [[75, 16/9], [82, 9/16]]) {
    const camera = new PerspectiveCamera(fov, aspect, 0.1, 1000);
    camera.position.set(0, 1.7, 0);
    camera.rotation.set(0, 1.3, 0, 'YXZ');
    const chase = createChase(rig().ctx, camera);
    for (let i = 0; i < 100; i++) {
      chase.begin(1/60, true, 0);
      camera.updateMatrixWorld();
      if (i === 99) {
        for (const y of [0, 1.85]) {
          const point = new Vector3(0, y, 0).project(camera);
          assert.ok(Math.abs(point.x) < 0.9 && Math.abs(point.y) < 0.95);
        }
      }
      chase.end();
      assert.deepEqual(camera.position.toArray(), [0, 1.7, 0]);
    }
  }
});
