// DESCENTE DE POLICE (07/12/2026, demande de Polo) : un tag refusé par la
// modération (Claude Haiku, serveur) déclenche le message `police` { id, p, r }
// chez TOUS les clients proches. Une voiture de la police municipale pile
// derrière le tagueur, deux agents descendent, sirène deux-tons ; si c'est
// soi, la caméra se retourne de force vers eux, ils sommation puis tirent.
// La mort elle-même vient du serveur (`death`, 3,8 s après le message).
// Décor léger : 1 voiture (géométrie partagée), 2 humains sculptés, sprites
// additifs pour les gyrophares — tout est retiré au bout de 7 s.
import * as THREE from 'three';
import { buildHuman } from './human.js';
import { makeGlowSprite } from './utils.js';
import { buildWeaponModel } from '../player/weapon.js';
import { audio } from '../audio.js';
import { state } from '../state.js';

const RANGE = 140; // au-delà, rien à voir
const KILL_AT = 3.8; // le serveur tue à 3,8 s
const LIFE = 7;
const SHOTS = [2.45, 2.7, 3.0, 3.25, 3.5];
const SOMMATIONS = [
  'Police municipale ! Lâche cette bombe, gone !',
  'Police ! On t’a vu, gone. Les mains en l’air !',
  'Police municipale de Lyon ! Bouge plus !',
];

let carGeo = null;
function carParts() {
  if (carGeo) return carGeo;
  const white = new THREE.MeshLambertMaterial({ color: 0xf2f4f7 });
  const blue = new THREE.MeshLambertMaterial({ color: 0x1d3f9a });
  const glass = new THREE.MeshLambertMaterial({ color: 0x1b2430 });
  const black = new THREE.MeshLambertMaterial({ color: 0x15171b });
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f4f7'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#1d3f9a'; g.fillRect(0, 44, 256, 20);
  g.font = 'bold 40px "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('POLICE', 128, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.MeshBasicMaterial({ map: tex });
  carGeo = {
    white, blue, glass, black, label,
    body: new THREE.BoxGeometry(1.84, 0.62, 4.3),
    cabin: new THREE.BoxGeometry(1.62, 0.56, 2.2),
    stripe: new THREE.BoxGeometry(1.86, 0.14, 4.32),
    bar: new THREE.BoxGeometry(1.1, 0.12, 0.3),
    wheel: new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14).rotateZ(Math.PI / 2),
    door: new THREE.PlaneGeometry(1.5, 0.38),
  };
  return carGeo;
}

function buildCar() {
  const P = carParts();
  const car = new THREE.Group();
  const add = (geo, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    car.add(m);
    return m;
  };
  add(P.body, P.white, 0, 0.66, 0);
  add(P.stripe, P.blue, 0, 0.58, 0);
  add(P.cabin, P.glass, 0, 1.24, 0.15);
  add(P.bar, P.black, 0, 1.58, 0.15);
  for (const [x, z] of [[-0.86, 1.35], [0.86, 1.35], [-0.86, -1.35], [0.86, -1.35]]) add(P.wheel, P.black, x, 0.34, z);
  add(P.door, P.label, 0.931, 0.72, 0.2, Math.PI / 2);
  add(P.door, P.label, -0.931, 0.72, 0.2, -Math.PI / 2);
  const red = makeGlowSprite(0xff2a2a, 1.6, 0);
  red.position.set(-0.34, 1.66, 0.15);
  const blu = makeGlowSprite(0x2a5bff, 1.6, 0);
  blu.position.set(0.34, 1.66, 0.15);
  car.add(red, blu);
  car.userData.gyro = [red, blu];
  return car;
}

function buildCop(seed) {
  const h = buildHuman({
    shirt: seed ? 0x1c2a4d : 0x22305a, pants: 0x151b2e, skin: seed ? 0xd8b08a : 0x9a6a4a,
    hair: 0x1a1a22, style: 'casquette', fem: false, veste: seed ? 0x1c2a4d : 0x22305a, jupe: false, barbe: false,
  });
  const gun = buildWeaponModel('mp5');
  gun.position.set(0.02, -0.5, -0.06);
  gun.rotation.set(-1.15, 0, 0);
  const flash = makeGlowSprite(0xfff0b0, 0.9, 0);
  flash.position.set(0, 0, -0.5);
  gun.add(flash);
  h.armR.add(gun);
  h.flash = flash;
  return h;
}

export function createPolice(ctx, { scene, controls, remotes, ui, spray, getMyId }) {
  const raids = [];

  function groundY(x, z, fallback) {
    const y = ctx.terrainHeight?.(x, z);
    return Number.isFinite(y) ? y : fallback;
  }

  function start(msg) {
    const mine = msg.id === getMyId();
    const tp = mine ? controls.position : remotes.getPos(msg.id);
    if (!tp) return;
    const me = controls.position;
    if (!mine && Math.hypot(tp.x - me.x, tp.z - me.z) > RANGE) return;
    // Arrivée DERRIÈRE la cible (dos de la caméra pour soi)
    const yaw = mine ? controls.yaw : (remotes.getGroup(msg.id)?.rotation.y ?? 0);
    const bx = Math.sin(yaw), bz = Math.cos(yaw); // derrière = −(avant)
    const side = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const root = new THREE.Group();
    scene.add(root);
    const car = buildCar();
    const cx = tp.x + bx * 13, cz = tp.z + bz * 13;
    car.position.set(cx, groundY(cx, cz, tp.y), cz);
    car.rotation.y = yaw + Math.PI / 2; // en travers, comme un barrage
    root.add(car);
    const cops = [0, 1].map((i) => {
      const h = buildCop(i);
      const s = i ? 1 : -1;
      const x = tp.x + bx * 10.5 + side.x * s * 1.6, z = tp.z + bz * 10.5 + side.z * s * 1.6;
      h.group.position.set(x, groundY(x, z, tp.y), z);
      h.group.userData.baseY = h.group.position.y; // animate() y ramène le corps
      root.add(h.group);
      return { h, s, phase: i * 1.3 };
    });
    const raid = { id: msg.id, mine, root, car, cops, t: 0, t0: performance.now(), shot: 0, yaw0: mine ? controls.yaw : 0, pitch0: 0 };
    raids.push(raid);
    audio.siren?.(mine ? 1 : Math.max(0.15, 1 - Math.hypot(tp.x - me.x, tp.z - me.z) / RANGE), 4.2);
    if (mine) {
      spray?.setMode?.(false);
      state.policeHold = true;
      state.overlayOpen = true; // plus de déplacement ni de tir
      document.exitPointerLock?.();
      ui.toast(`🚨 POLICE ! Tag interdit (${msg.r ?? 'contenu interdit'}).`);
    }
  }

  const _t = new THREE.Vector3();
  function update(dt) {
    for (let k = raids.length - 1; k >= 0; k--) {
      const r = raids[k];
      // horloge RÉELLE : le pas de la boucle est plafonné (images lentes),
      // la scène doit rester calée sur la mort décidée par le serveur
      // (banc d'essai : globalThis.__policeT fige la scène à cet instant)
      const now = globalThis.__policeT ?? (performance.now() - r.t0) / 1000;
      dt = Math.max(0, now - r.t);
      r.t = now;
      const tp = r.mine ? controls.position : remotes.getPos(r.id);
      // gyrophares alternés
      const on = Math.floor(r.t * 6) % 2;
      r.car.userData.gyro[0].material.opacity = on ? 1 : 0.08;
      r.car.userData.gyro[1].material.opacity = on ? 0.08 : 1;
      for (const c of r.cops) {
        const g = c.h.group;
        if (tp) {
          _t.set(tp.x - g.position.x, 0, tp.z - g.position.z);
          const d = _t.length();
          g.rotation.y = Math.atan2(-_t.x, -_t.z); // les humains sculptés regardent −z
          // avancent jusqu'à 6 m de la cible, puis s'arrêtent en joue
          if (r.t < 2.1 && d > 6) {
            const v = Math.min(4.2 * dt, d - 6);
            g.position.addScaledVector(_t.normalize(), v);
            g.position.y = g.userData.baseY = groundY(g.position.x, g.position.z, g.position.y);
            c.phase += dt * 9;
            c.h.animate(c.phase, 4);
          } else {
            c.h.animate(c.phase, 0);
          }
        }
        // bras droit levé en joue à partir de 1,9 s
        const aim = Math.min(1, Math.max(0, (r.t - 1.9) / 0.35));
        c.h.armR.rotation.x = c.h.armR.rotation.x * (1 - aim) + 1.35 * aim;
        c.h.flash.material.opacity *= 0.6;
      }
      if (r.t > 1.25 && !r.spoke) {
        r.spoke = true;
        if (r.mine || (tp && Math.hypot(tp.x - controls.position.x, tp.z - controls.position.z) < 40)) {
          audio.speak?.(SOMMATIONS[Math.floor(Math.random() * SOMMATIONS.length)], { pitch: 0.75, rate: 1.15, volume: 1 });
        }
      }
      while (r.shot < SHOTS.length && r.t >= SHOTS[r.shot]) {
        const c = r.cops[r.shot % 2];
        c.h.flash.material.opacity = 1;
        const d = tp ? Math.hypot(c.h.group.position.x - controls.position.x, c.h.group.position.z - controls.position.z) : 60;
        audio.shotOf?.('mp5', Math.max(0.1, 1 - d / 120));
        if (r.mine) ui.damageFlash?.(false);
        r.shot++;
      }
      // Soi : la caméra se retourne vers les agents (0,25 → 1,15 s) et y reste
      if (r.mine && r.t < KILL_AT + 0.1) {
        const mid = r.cops[0].h.group.position.clone().lerp(r.cops[1].h.group.position, 0.5);
        const p = controls.position;
        const want = Math.atan2(-(mid.x - p.x), -(mid.z - p.z));
        let dy = want - controls.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        const k2 = r.t < 0.25 ? 0 : Math.min(1, dt * (r.t < 1.15 ? 4.5 : 12));
        controls.setLook(controls.yaw + dy * k2, controls.pitch * (1 - k2) + 0.02 * k2);
      }
      if (r.mine && r.t > KILL_AT + 0.35 && state.policeHold) release();
      if (r.t > LIFE) {
        scene.remove(r.root);
        raids.splice(k, 1);
      }
    }
  }

  function release() {
    state.policeHold = false;
    state.overlayOpen = false;
  }

  return { start, update, raids, get active() { return raids.length > 0; } };
}
