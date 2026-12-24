// Rechargements (client/src/player/recharges.js) : durées, gestes sans saut,
// chargeur en place à la fin, bruits dans les temps.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
// (Node : ni DOM ni canvas — des bouchons suffisent, on ne dessine rien)
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const degrade = () => ({ addColorStop() {} });
const dessin = new Proxy({ createRadialGradient: degrade, createLinearGradient: degrade, getImageData: (x, y, w, h) => pixels(w, h), createImageData: pixels },
  { get: (t, k) => t[k] ?? (() => {}), set: () => true });
const element = () => new Proxy({ getContext: () => dessin, style: {} }, { get: (t, k) => t[k] ?? (() => element()), set: () => true });
globalThis.document = { createElement: element, addEventListener() {}, body: element(), getElementById: () => null, querySelector: () => null };
const rien = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : rien), apply: () => rien, construct: () => rien, set: () => true });
globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false }), AudioContext: rien };
globalThis.fetch = async () => ({ ok: false });
globalThis.addEventListener = () => {};
const { WEAPONS, GRIPS, buildWeaponModel, createWeapon } = await import('../client/src/player/weapon.js');
const { state } = await import('../client/src/state.js');
const { CHAMBRE, RECHARGES, TUBE, geste, transforme } = await import('../client/src/player/recharges.js');

const rep = (id, sc) => {
  const mag = buildWeaponModel(id).userData.mag, l = GRIPS[id].l;
  return { prise: l.pos, roulis: l.rot[2], grab: mag ? mag.grab.toArray() : sc.grab, pivot: mag ? mag.pivot.toArray() : [0, 0, 0], lev: sc.poignee, course: sc.course ?? 0, pompe: 0 };
};
const SCENES = Object.entries(RECHARGES).flatMap(([id, R]) => Object.entries(R).map(([nom, sc]) => [id, nom, sc]));

test('la durée affichée d’une arme est celle de son geste à sec ; plus court s’il restait des balles', () => {
  for (const [id, R] of Object.entries(RECHARGES)) {
    if (id === 'pompe') continue;
    assert.equal(WEAPONS[id].reload, R.vide.duree, id);
    if (R.entame) assert.ok(R.entame.duree < R.vide.duree * 0.8, id);
  }
  const p = WEAPONS.pompe;
  assert.ok(Math.abs(p.roundReload * p.mag + p.chambre - (CHAMBRE + 5 * TUBE)) < 1e-9);
});

for (const [id, nom, sc] of SCENES) {
  test(`${id} (${nom}) : la main ne saute jamais, l'arme revient en place`, () => {
    const r = rep(id, sc), dt = 1 / 240;
    let av = null;
    for (let t = 0; t <= sc.duree + 1e-9; t += dt) {
      if (sc.pompe) r.pompe = 0.09 * geste(sc, t, r).pompe;
      const g = geste(sc, t, r);
      for (const v of [...g.pose, ...g.main.pos, g.main.roulis, g.main.bras]) assert.ok(Number.isFinite(v));
      if (av) {
        const pas = Math.hypot(...g.main.pos.map((v, j) => v - av.main.pos[j]));
        assert.ok(pas < 0.045, `main : ${pas.toFixed(3)} m en un pas à ${t.toFixed(2)} s`);
        g.pose.forEach((v, j) => assert.ok(Math.abs(v - av.pose[j]) < 0.14, `pose ${j} à ${t.toFixed(2)} s`));
      }
      av = g;
    }
    // chargeur ou cartouche : montré avant d'être calé, exactement à sa place à la fin
    assert.ok(sc.vu < sc.cale && sc.cale < sc.duree);
    if (sc.saut) {
      assert.ok(sc.saut.t < sc.cale);
      assert.deepEqual(geste(sc, sc.cale, r).neuf.map((v) => Math.abs(v) < 1e-9), [true, true, true, true, true]);
    }
    if (id !== 'pompe') {
      const fin = geste(sc, sc.duree, r);
      assert.ok(fin.pose.every((v) => Math.abs(v) < 0.02));
      fin.main.pos.forEach((v, j) => assert.ok(Math.abs(v - r.prise[j]) < 1e-6));
      assert.equal(fin.levier, 0);
    }
    for (const [t] of sc.sons) assert.ok(t >= 0 && t < sc.duree);
  });
}

test('pompe : une cartouche enchaîne sur la suivante sans que la main saute', () => {
  const { premiere, suite, chambre } = RECHARGES.pompe, r = rep('pompe', suite);
  const fin = geste(premiere, TUBE, r).main.pos, debut = geste(suite, 0, r).main.pos;
  assert.ok(Math.hypot(...fin.map((v, j) => v - debut[j])) < 0.012);
  const c = geste(chambre, CHAMBRE, r).main.pos;
  c.forEach((v, j) => assert.ok(Math.abs(v - r.prise[j]) < 1e-9));
  assert.equal(geste(chambre, CHAMBRE, r).pompe, 0);
});

test('transforme : le bec du chargeur reste le point fixe de la bascule', () => {
  const p = [0.1, -0.03, -0.2], o = transforme(p, p, [0, 0, 0, 0.7, 0.3], [0, 0, 0]);
  o.forEach((v, j) => assert.ok(Math.abs(v - p[j]) < 1e-12));
});

test('doubles pistolets : deux tambours de 50, au plus 5 s de feu pour 2,6 s de rechargement', () => {
  const a = WEAPONS.akimbo;
  assert.equal(a.mag, 100); assert.equal(a.magSide, 50);
  const m = buildWeaponModel('akimbo');
  for (const s of [1, -1]) assert.ok(m.userData.sides[s].userData.mag.group.children.length > 0);
  // pas plus de temps de feu qu'avant (30 balles, 1,9 s) à un point près
  const feu = (n, r) => (n * 0.05) / (n * 0.05 + r);
  assert.ok(feu(100, a.reload) < feu(60, 1.9) + 0.06);
});

// ---- LE VRAI weapon.js, image par image
function arme(id) {
  const camera = new THREE.PerspectiveCamera(75, 1.5, 0.05, 100), scene = new THREE.Scene();
  scene.add(camera);
  state.pointerLocked = true;
  const j = { tirs: 0 };
  const w = createWeapon(camera, scene, [], { onAmmoChange(a, r) { j.balles = a; j.recharge = r; }, onShot() { j.tirs++; }, onGagDeath() {}, interludeRandom: () => 0.5 });
  w.give(id); w.equip(id);
  j.w = w; j.scene = scene;
  j.passer = (s) => { for (let t = 0; t < s - 1e-9; t += 1 / 120) { w.update(1 / 120, false); w.holder.updateMatrixWorld(true); w.holder.traverse((o) => { if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error('pose invalide'); }); } };
  j.tirer = () => { w.setTrigger(true); w.update(0.001, false); w.setTrigger(false); };
  j.vider = (n) => { for (let i = 0; i < n; i++) { j.tirer(); if (i < n - 1) j.passer(WEAPONS[id].fire + 0.01); } };
  j.passer(0.6);
  return j;
}

test('pompe vide : 1 cartouche à 0,94 s, puis une toutes les 0,36 s ; un nouvel appui coupe et tire', () => {
  const j = arme('pompe');
  j.vider(6);
  assert.equal(j.balles, 0);
  j.passer(0.9); assert.equal(j.balles, 0);
  for (let n = 1; n <= 3; n++) { j.passer(n === 1 ? 0.06 : TUBE); assert.equal(j.balles, n); }
  assert.ok(j.recharge);
  const avant = j.tirs;
  j.w.setTrigger(true); j.passer(0.03); j.w.setTrigger(false);
  assert.equal(j.tirs, avant + 1); assert.equal(j.balles, 2); assert.ok(!j.recharge);
});

test('pompe : détente restée enfoncée, on recharge tout ; il restait des balles, une seule par le dessous', () => {
  const j = arme('pompe');
  j.vider(5); j.passer(1);
  j.w.setTrigger(true); j.passer(0.05); // le 6e coup, sans relâcher
  j.passer(CHAMBRE + 2 * TUBE);
  assert.equal(j.balles, 3);
  j.w.setTrigger(false);
  j.passer(3 * TUBE + 0.05); assert.equal(j.balles, 6);
  j.tirer(); j.passer(1); j.w.reload(); j.passer(TUBE - 0.03); assert.equal(j.balles, 5);
  j.passer(0.06); assert.equal(j.balles, 6);
});

test('AK : 1,5 s à sec, 1,05 s sinon ; un seul chargeur jeté, tout en place même si l’on change d’arme', () => {
  const j = arme('ak');
  const jetes = () => j.scene.children.filter((o) => o.isGroup).length;
  j.vider(30);
  const n0 = jetes();
  j.passer(1.45); assert.equal(j.balles, 0);
  assert.equal(jetes(), n0 + 1);
  j.passer(0.07); assert.equal(j.balles, 30);
  j.vider(3); j.passer(0.3); j.w.reload(); j.passer(1.0); assert.equal(j.balles, 27); j.passer(0.07); assert.equal(j.balles, 30);
  // coupé au milieu du geste
  j.vider(30); j.passer(0.45);
  const m = j.w.holder.children.find((c) => c.userData.mag && c.userData.levier);
  assert.ok(!m.userData.mag.group.visible && m.userData.mag.neuf.visible);
  j.w.give('m4'); j.passer(0.1);
  assert.ok(m.userData.mag.group.visible && !m.userData.mag.neuf.visible);
  assert.equal(m.userData.levier.position.z, 0);
  assert.equal(j.w.holder.userData.geste, null);
});

test('doubles pistolets : 50 coups à droite, le gauche reste prêt, tambour plein 2,6 s plus tard', () => {
  const j = arme('akimbo');
  j.vider(50);
  assert.equal(j.balles, 50);
  j.passer(0.5); j.tirer(); // (le droit est hors champ : rien ne part de la main droite)
  assert.equal(j.balles, 50);
  j.w.setTrigger(true, 'l'); j.w.update(0.001, false); j.w.setTrigger(false, 'l');
  assert.equal(j.balles, 49);
  j.passer(2.15); assert.equal(j.balles, 99);
});
