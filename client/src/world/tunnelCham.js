// ARRIVÉE À CHAMONIX PAR LA ROUTE (19/12/2026) : on sort d'un VRAI tunnel de
// la Route Blanche (way OSM `tunnel`, côté Chamonix), au volant de la voiture
// partie de Lyon, et l'on descend la vallée jusqu'au bourg. Le tube part du
// portail réel et s'enfonce droit dans la montagne (tunnelDroit.js) ; le sol
// est percé devant la tête tant que le relief ne couvre pas la voûte.
// Dans le cadre (cadre.js), `ctx.entreeCadre` repose la voiture dans le tube
// à la même phase des luminaires que dans le tunnel des Chavants de la route.
import * as THREE from 'three';
import { TUN_HW, TUN_CLE, TUN_PAS } from './tunnelDecor.js';
import { tubeDroit } from './tunnelDroit.js';
import { carSpec, carEye, takeSharedRig, DRIVE_HELP } from './carModels.js';
import { roadPose } from './roadPose.js';
import { raccord } from './raccordAlpes.js';

export function buildTunnelCham(ctx, data, H, { notify } = {}) {
  // le plus long tunnel routier de la carte, hors tunnel du Mont-Blanc
  let best = null;
  for (const r of data.roads ?? []) {
    if (!r.t || (r.w ?? 0) < 7 || /mont.?blanc|monte bianco/i.test(r.n ?? '')) continue;
    const p = r.p;
    let L = 0;
    for (let i = 2; i < p.length; i += 2) L += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (L > 250 && (!best || L > best.L)) best = { r, L };
  }
  if (!best) return null;
  const p = best.r.p, n = p.length;
  // bout côté bourg (origine de la carte), sens où l'on s'enfonce
  const fin = Math.hypot(p[n - 2], p[n - 1]) < Math.hypot(p[0], p[1]);
  const x0 = fin ? p[n - 2] : p[0], z0 = fin ? p[n - 1] : p[1];
  let k = 2, ax = 0, az = 0;
  for (; k < n; k += 2) { // direction prise sur ~25 m
    const j = fin ? n - 2 - k : k;
    ax = p[j] - x0; az = p[j + 1] - z0;
    if (Math.hypot(ax, az) > 25) break;
  }
  const l = Math.hypot(ax, az) || 1, ux = ax / l, uz = az / l;
  const y0 = H(x0, z0);
  // où le relief couvre la voûte ; longueur tant qu'il la couvre
  let dC = -1, long = 0;
  for (let d = 4; d <= 3600; d += 4) {
    const couvert = H(x0 + ux * d, z0 + uz * d) > y0 + TUN_CLE + 1.5;
    if (dC < 0) { if (couvert) dC = d; else if (d > 160) return null; continue; }
    if (!couvert || Math.abs(x0 + ux * d) > data.half - 300 || Math.abs(z0 + uz * d) > data.half - 300) break;
    long = d;
  }
  if (dC < 0 || long < 500) return null;
  const tube = tubeDroit(ctx, {
    nom: 'tunnel-cham', x0, z0, y0, ux, uz, long, sens: -1, leve: 0.05,
    tete: { titre: 'TUNNEL DES CHAVANTS', sous: 'Lyon · route des Alpes ▲' },
  });
  // sol percé devant la tête, pas d'épicéas dans la bouche
  const hl = (dC + 14) / 2;
  ctx.montagne.trous?.([{ x: x0 + ux * (hl - 6), z: z0 + uz * (hl - 6), ux, uz, hl, hw: TUN_HW + 0.75 }]);
  const avant = ctx.montagne.sansArbres;
  ctx.montagne.sansArbres = (x, z) => { const [d, t] = tube.rep(x, z); return (d > -40 && d < dC + 20 && Math.abs(t) < 14) || !!avant?.(x, z); };
  ctx.pois?.push({ id: 'tunnel-chavants', nom: 'Tunnel des Chavants · route de Lyon', emoji: '🏁', x: x0, z: z0 });

  // ---------- la voiture arrivée de Lyon : on peut en descendre et y remonter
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
      maxSpeed: S.maxSpeed * 1.2, acceleration: S.accel * 1.1,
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
    poser();
  };
  ctx.abortRides?.push(() => { if (car) descendre(); });
  const gate = { x: 0, z: 0, r: 4, label: '', when: () => !!rig, action: () => (car ? descendre() : monter()) };
  ctx.interactables.push(gate);
  ctx.updatables.push(() => {
    if (!rig) return;
    if (car) { const q = ctx.playerPos?.(); if (q) { gate.x = q.x; gate.z = q.z; } gate.label = 'E — Couper le moteur et sortir'; }
    else { gate.x = cur.x; gate.z = cur.z; gate.label = 'E — 🏎️ Reprendre ta voiture'; }
  });
  // (cadre.js) reposé dans le tube, en route vers la sortie
  ctx.entreeCadre = (e) => {
    type = e.type ?? raccord?.type ?? 'berline';
    try { carSpec(type); } catch { type = 'berline'; }
    if (!carSpec(type)) type = 'berline';
    rig = takeSharedRig(ctx.scene, type, Number.isFinite(e.teinte) ? e.teinte : 0xc8102e);
    const av = Math.min(0.3, Math.max(0, (Date.now() - (e.date ?? Date.now())) / 1000));
    const D = Math.min(tube.LONG - 60, 264);
    // même phase : le tube défile à l'envers (sens −1), on roule vers d = 0
    const d = D - ((((e.d ?? 0) + D) % TUN_PAS) + TUN_PAS) % TUN_PAS - (e.vF ?? 0) * av;
    const tx = -ux, tz = -uz, o = Math.max(-(TUN_HW - 1.3), Math.min(TUN_HW - 1.3, e.o ?? 0));
    cur.x = x0 + ux * d + tz * o; cur.z = z0 + uz * d - tx * o;
    cur.yaw = Math.atan2(-tx, -tz) + (e.dh ?? 0);
    poser();
    monter();
    if (!car) return;
    ctx.teleportVehicle?.(cur.x, cur.y, cur.z);
    car.heading = cur.yaw;
    car.vx = tx * (e.vF ?? 0) + tz * (e.vL ?? 0);
    car.vz = tz * (e.vF ?? 0) - tx * (e.vL ?? 0);
    car.speed = e.vF ?? 0;
    car.yawRate = 0; car.steer = 0; car.drifting = false; car.driftCharge = 0; // (stepCar ne les pose qu'à sa première image sans vitesse)
    if (e.tp != null) car.thirdPerson = !!e.tp;
    ctx.tenirGaz?.(3000);
    notify?.(`🏔️ Vallée de Chamonix — le bourg est à ${Math.round(Math.hypot(x0, z0) / 100) / 10} km. ${DRIVE_HELP}`, 7000);
  };
  return { x: x0, z: z0, y: y0, ux, uz, long, couvert: dC, tube };
}
