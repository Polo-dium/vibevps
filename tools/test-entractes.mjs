import test from 'node:test';
import assert from 'node:assert/strict';
import { createInterlude, gags } from '../client/src/player/entractes.js';

function setup(...rolls) {
  const events = [];
  let choose;
  const controller = createInterlude({
    show: ([icon]) => events.push(icon),
    clear() {},
    prompt(known, click) { events.push(known ? 'two' : 'one'); choose = click; },
    card: (retry, deluxe) => events.push(retry ? (deluxe ? 'paf' : 'clic') : 'pan'),
  }, () => events.push('death'), () => {
    assert.ok(rolls.length, 'tirage inattendu');
    return rolls.shift();
  });
  return { controller, events, click: retry => choose(retry) };
}

test('Seuils stricts et tirages indépendants', () => {
  const { controller: c, events } = setup(1 / 15, 0.01, 0.066, 0.0099);
  c.start('ak'); c.finish(true);
  assert.deepEqual(events, []);
  c.start('ak'); c.finish(true);
  assert.deepEqual(events, [gags.ak[0], 'one']);
});
test('Interruption, changement et mort externe annulent les événements en attente', () => {
  const { controller: c, events } = setup(1, 1, 1, 0);
  c.start('kar98ks'); c.finish(false);
  c.start('m4'); c.hide(); c.finish(true);
  c.start('m4'); c.finish(true); c.cancel(); c.tick(2);
  assert.deepEqual(events, ['one']);
  assert.ok(!c.blocked);
});
test('Un seul K.O., puis choix persistant pendant la session et variante arcade', () => {
  const { controller: c, events, click } = setup(1, 0, 1, 0, 1, 0);
  c.start('mp5'); c.finish(true);
  click(false); click(true); c.hide();
  assert.ok(c.blocked);
  c.tick(1); c.tick(1); c.tick(1); // retournement, regard, BANG (CUT.bang), mort (CUT.end)
  for (const id of ['m16', 'famas']) {
    c.start(id); c.finish(true); click(true); c.tick(1);
    assert.ok(!c.blocked);
  }
  assert.deepEqual(events, ['one', 'pan', 'death', 'two', 'paf', 'two', 'clic']);
});
test('TAP RACK possible dès la première panne, sans mort', () => {
  const { controller: c, events, click } = setup(1, 0);
  c.start('ak'); c.finish(true);
  click(true); c.tick(1);
  assert.deepEqual(events, ['one', 'clic']);
  assert.ok(!c.blocked);
});
test('Pas de panne en match (canJam faux)', () => {
  const events = [];
  const c = createInterlude({ show() {}, clear() {}, prompt() { events.push('prompt'); }, card() {} },
    () => events.push('death'), () => 0, () => false);
  c.start('ak'); c.finish(true);
  assert.deepEqual(events, []);
  assert.ok(!c.blocked);
});
test('Regarder dans le canon : BANG à CUT.bang, mort à CUT.end, pose appliquée', async () => {
  const THREE = await import('three');
  const { CUT } = await import('../client/src/player/entractes.js');
  const events = [];
  let choose;
  const c = createInterlude({ show() {}, clear() {}, prompt(k, ch) { choose = ch; }, card: () => events.push('pan') },
    () => events.push('death'), () => 0, () => true, () => events.push('bang'));
  c.start('ak'); c.finish(true); choose(false);
  assert.ok(c.cutting);
  const h = new THREE.Group();
  const muzzle = new THREE.Vector3(0.02, 0.01, -0.62);
  c.tick(CUT.bang - 0.05);
  assert.deepEqual(events, []);
  c.cutPose(h, 1, muzzle);
  // la bouche est devant l'œil, le canon tourné vers lui
  h.updateMatrix();
  const p = muzzle.clone().applyMatrix4(h.matrix);
  assert.ok(Math.abs(p.x) < 0.03 && p.z < -0.12 && p.z > -0.3, `bouche en ${p.toArray()}`);
  const axis = new THREE.Vector3(0, 0, -1).applyQuaternion(h.quaternion);
  assert.ok(axis.z > 0.9, 'le canon regarde la caméra');
  c.tick(0.1);
  assert.deepEqual(events, ['bang', 'pan']);
  c.tick(CUT.end);
  assert.deepEqual(events, ['bang', 'pan', 'death']);
  assert.ok(!c.blocked);
});
