// VOITURE ARRIVÉE D'UN AUTRE MONDE (cadre.js) : la voiture avec laquelle on
// sort d'un tunnel de passage — même modèle, même teinte. On peut en
// descendre (elle reste là) et y remonter (E). Sert à Chamonix et à Lyon ;
// la route des Alpes a sa propre voiture de course.
import * as THREE from 'three';
import { carSpec, carEye, takeSharedRig } from './carModels.js';
import { roadPose } from './roadPose.js';

export function voitureArrivee(ctx, { vmax = 1, acc = 1 } = {}) {
  const anchor = new THREE.Object3D();
  let rig = null, car = null, type = null;
  const cur = { x: 0, y: 0, z: 0, yaw: 0 };
  const poser = () => {
    const pz = roadPose(ctx.terrainHeight, cur.x, cur.z, cur.yaw, {});
    rig.group.position.set(cur.x, pz.y, cur.z);
    rig.group.rotation.set(pz.pitch ?? 0, cur.yaw, pz.roll ?? 0, 'YXZ');
    cur.y = pz.y;
  };
  const monter = () => {
    if (car || !rig || ctx.isDriving?.()) return;
    const S = carSpec(type);
    car = {
      heading: cur.yaw, speed: 0, thirdPerson: true, kind: type,
      maxSpeed: S.maxSpeed * vmax, acceleration: S.accel * acc,
      grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
      halfL: S.L / 2 + 0.07, halfW: S.W / 2, eye: carEye(type), rig,
    };
    anchor.position.set(cur.x, cur.y, cur.z);
    ctx.glisse?.retirer?.();
    ctx.rangerArme?.();
    ctx.startDrive?.(car, anchor);
  };
  const descendre = () => {
    if (!car) return;
    const q = ctx.playerPos?.();
    if (q) { cur.x = q.x; cur.z = q.z; }
    cur.yaw = car.heading;
    ctx.stopDrive?.(car, anchor);
    car = null;
    // (à Lyon, une autre voiture conduite entre-temps reprend le modèle partagé)
    if (rig.group.parent) poser();
  };
  ctx.abortRides?.push(() => { if (car) descendre(); });
  const gate = { x: 0, z: 0, r: 4, label: '', when: () => !!rig && (!!car || !ctx.isDriving?.()), action: () => (car ? descendre() : monter()) };
  ctx.interactables.push(gate);
  ctx.updatables.push(() => {
    if (!rig) return;
    if (car) { const q = ctx.playerPos?.(); if (q) { gate.x = q.x; gate.z = q.z; } gate.label = 'E — Couper le moteur et sortir'; }
    else { gate.x = cur.x; gate.z = cur.z; gate.label = 'E — 🏎️ Reprendre ta voiture'; }
  });
  return {
    get car() { return car; },
    // reposé au volant dans le tube : a = tube.arrivee(e), e = état transmis
    entrer(e, a) {
      type = typeof e.type === 'string' ? e.type : 'berline';
      try { if (!carSpec(type)) type = 'berline'; } catch { type = 'berline'; }
      if (car) descendre();
      rig = takeSharedRig(ctx.scene, type, Number.isFinite(e.teinte) ? e.teinte : 0xc8102e);
      cur.x = a.x; cur.z = a.z; cur.yaw = a.yaw;
      poser();
      monter();
      if (!car) return null;
      ctx.teleportVehicle?.(a.x, cur.y, a.z);
      car.heading = a.yaw;
      car.vx = a.vx; car.vz = a.vz; car.speed = a.vF;
      car.yawRate = 0; car.steer = 0; car.drifting = false; car.driftCharge = 0; // (stepCar ne les pose qu'à sa première image sans vitesse)
      car.camYaw = null;
      if (e.tp != null) car.thirdPerson = !!e.tp;
      ctx.tenirGaz?.(3000);
      return car;
    },
  };
}
