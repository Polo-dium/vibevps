import * as THREE from 'three';
import { lodInstances } from '../render/instlod.js';
import { NOMS, R, SELLE, TEINTES, geoGaree, mainsAuGuidon, makeMotoModel, materiau } from './motoModele.js';

// MOTOS 🏍️ (23/12/2026, feuille de route) : garées en ville, on les prend (E),
// on les repose où l'on veut. La physique est celle des voitures
// (player/carPhysics.js, `moto`) : plus vive, plus rapide, elle se couche dans
// les virages, l'arrière chasse au frein arrière. Vue de dos par défaut (le
// pilote est son vrai personnage, selfBody.js), H = à bord, les bras de la vue
// subjective au guidon. `poser()` est appelé par controls.js juste avant la
// caméra : machine, pilote et œil sont posés au même instant.
const G = 9.81, EMP = 1.44, ANGLE_MAX = 0.95;
const TACTILE = window.matchMedia?.('(pointer: coarse)').matches;
const AIDE = TACTILE ? 'GAZ et FREIN à droite, le joystick penche. DRIFT : frein arrière. CAM : vue à bord.' : 'Z/S gaz et frein, Q/D penche, Espace : frein arrière (l’arrière chasse), H : vue à bord, K klaxon.';

export function buildMotos(ctx) {
  const H = (x, z, y) => { if (y != null) ctx.solY = y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = undefined; return h; };
  const libre = (x, z, yaw) => {
    const y = H(x, z), fx = Math.sin(yaw), fz = Math.cos(yaw);
    if (y < -0.5) return false;
    for (const t of [-1.2, -0.6, 0, 0.6, 1.2]) {
      const X = x + fx * t, Z = z + fz * t;
      if (Math.abs(H(X, Z) - y) > 0.3 || ctx.greenOnRoad?.(X, Z) || ctx.onTram?.(X, Z) || ctx.waterMask?.isWater(X, Z) || ctx.cathedrale?.dedans(X, Z)) return false;
      for (const b of ctx.colliders.nearby?.(X, Z, 0.7) ?? []) if (b.maxY > y + 0.2 && b.minY < y + 1.8 && X > b.minX - 0.45 && X < b.maxX + 0.45 && Z > b.minZ - 0.45 && Z < b.maxZ + 0.45) return false;
    }
    return true;
  };
  const cherche = (x, z, r1 = 40) => {
    for (let r = 0; r < r1; r += 2.5) for (let a = 0; a < (r ? 14 : 1); a++) {
      const X = x + Math.cos((a / 14) * Math.PI * 2) * r, Z = z + Math.sin((a / 14) * Math.PI * 2) * r;
      for (const yaw of [0.3, 0.3 + Math.PI / 2]) if (libre(X, Z, yaw)) return [X, Z, yaw];
    }
    return null;
  };
  const motos = [];
  const boite = (v) => { const c = Math.abs(Math.cos(v.yaw)), s = Math.abs(Math.sin(v.yaw)), a = c * 0.35 + s * 1.05, b = s * 0.35 + c * 1.05; return { minX: v.x - a, maxX: v.x + a, minZ: v.z - b, maxZ: v.z + b, minY: v.y, maxY: v.y + 1.05, obb: [v.x, v.z, v.yaw, 1.05, 0.35] }; };
  const poserLa = (x, z, yaw) => {
    const v = { i: 0, t: motos.length % TEINTES.length, x, z, y: H(x, z), yaw };
    ctx.colliders.push(v.box = boite(v));
    motos.push(v);
  };
  // près des lieux connus, puis au bord des rues à côté des arceaux à vélos
  const lieux = ['roue', 'opera', 'hotel-de-ville', 'saint-jean', 'belvedere-fourviere', 'gros-caillou', 'croix-rousse', 'part-dieu', 'confluences', 'tete-dor', 'crayon']
    .map((id) => ctx.pois?.find((p) => p.id === id)).filter(Boolean).map((p) => [p.x + 9, p.z + 6]);
  // (de part et d'autre de la salle d'arcade, jamais devant sa porte)
  if (ctx.arcadeRepere) { const { monde, w, d } = ctx.arcadeRepere; lieux.unshift(monde(w / 2 + 3, d / 2 - 1), monde(-w / 2 - 3, d / 2 - 1)); }
  for (const [x, z] of lieux) { const s = cherche(x, z); if (s) poserLa(...s); }
  for (const [x, , z, ry] of ctx.mobilierRue?.racks ?? []) {
    if (motos.length >= 130) break;
    if (motos.some((m) => Math.hypot(m.x - x, m.z - z) < 170)) continue;
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    for (const d of [3.1, -3.1, 4.6, -4.6]) if (libre(x + ux * d, z + uz * d, ry)) { poserLa(x + ux * d, z + uz * d, ry); break; }
  }
  if (!motos.length) return null;
  const pres = motos[0];
  ctx.pois?.push({ id: 'motos', nom: 'Motos', emoji: '🏍️', x: pres.x, z: pres.z });

  // garées : deux finesses par teinte
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), t3 = new THREE.Vector3(), un = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const lods = TEINTES.map((_, t) => {
    const l = motos.filter((m) => m.t === t);
    l.forEach((m, i) => { m.i = i; });
    return [false, true].map((loin) => {
      const im = new THREE.InstancedMesh(geoGaree(t, loin), materiau(), Math.max(1, l.length));
      if (!l.length) im.count = 0;
      l.forEach((m) => im.setMatrixAt(m.i, m4.compose(t3.set(m.x, m.y, m.z), q.setFromAxisAngle(UP, m.yaw), un)));
      im.name = `motos-${loin ? 'loin' : 'pres'}`; im.castShadow = !loin; im.frustumCulled = false;
      ctx.scene.add(im);
      return lodInstances(im, loin ? { minD: 20, maxD: 130 } : { minD: 0, maxD: 20 });
    });
  });
  const ranger = (v, y) => {
    m4.compose(t3.set(v.x, y, v.z), q.setFromAxisAngle(UP, v.yaw), un);
    for (const lod of lods[v.t]) {
      if (lod.mats) { m4.toArray(lod.mats, v.i * 16); lod.xs[v.i] = v.x; lod.zs[v.i] = v.z; } else lod.im.setMatrixAt(v.i, m4);
      lod.px = Infinity;
    }
  };

  const rigs = [], ancre = { position: new THREE.Vector3() };
  let cur = null, near = null, car = null, rig = null, timer = 0, tour = 0, cabre = 0, lastV = 0;
  const eu = new THREE.Euler(0, 0, 0, 'YXZ'), va = new THREE.Vector3(), vb = new THREE.Vector3();
  const amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  function poser(dt, p) {
    const v = car, fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
    const spd = Math.hypot(v.vx ?? 0, v.vz ?? 0), vF = v.speed ?? 0;
    // penchée : l'angle qui équilibre le virage, davantage en glisse
    const lat = (v.yawRate ?? 0) * vF;
    const but = THREE.MathUtils.clamp(Math.atan(lat / (G * 1.9)) - (v.drifting ? (v.slip ?? 0) * 0.25 : 0), -ANGLE_MAX, ANGLE_MAX);
    v.lean = amorti(v.lean ?? 0, but, 8, dt);
    // la roue avant s'allège à l'accélération, la fourche plonge au freinage
    const acc = dt > 0 ? THREE.MathUtils.clamp((vF - lastV) / dt, -30, 30) : 0; lastV = vF;
    const leve = acc > 9 && vF > 1.5 && vF < 24 && !v.drifting && Math.abs(v.lean) < 0.3 ? 0.13 : THREE.MathUtils.clamp(acc * 0.0026, -0.06, 0.03);
    cabre = amorti(cabre, leve, leve > cabre ? 4.5 : 7, dt);
    const hA = H(p.x + fx * EMP / 2, p.z + fz * EMP / 2, p.y), hB = H(p.x - fx * EMP / 2, p.z - fz * EMP / 2, p.y);
    const pente = Math.atan2(hA - hB, EMP);
    v.slopePitch = amorti(v.slopePitch ?? 0, Math.abs(pente) < 0.6 ? pente : 0, 12, dt);
    v.slopeRoll = v.lean;
    v.sol = ctx.adherence?.(p.x, p.z) ?? 1;
    // cabrée : elle tourne autour du contact de la roue arrière
    rig.position.set(p.x, p.y + Math.sin(cabre) * EMP / 2 * (cabre > 0 ? 1 : 0), p.z);
    rig.rotation.set(v.slopePitch + cabre, v.heading, v.lean);
    tour += (vF / R) * dt;
    rig.userData.rouler(tour);
    const st = (v.steer ?? 0) * THREE.MathUtils.clamp(1 - spd / 22, 0.08, 1) + (v.drifting ? (v.slip ?? 0) * 0.7 : 0);
    rig.userData.braquer(st);
    rig.userData.feux(Math.min(1, (ctx.env?.night ?? 0) * 1.6), v.braking);
    ancre.position.copy(rig.position);
    // pilote et mains
    eu.set(rig.rotation.x, v.heading, v.lean);
    va.set(0, SELLE.y, SELLE.z).applyEuler(eu);
    const M = mainsAuGuidon(st), bord = !v.thirdPerson;
    ctx.selfPose = {
      moto: true, yaw: v.heading, anchorYaw: v.heading, x: rig.position.x + va.x, y: rig.position.y + va.y, z: rig.position.z + va.z,
      pitch: rig.rotation.x, roll: v.lean, sit: true, full: !bord, crouch: false, armL: !bord, armR: !bord,
      mains: bord ? null : { l: M[0].main, r: M[1].main },
    };
    if (bord) {
      const monde = (m) => { vb.fromArray(m.p).applyEuler(eu); return [rig.position.x + vb.x, rig.position.y + vb.y, rig.position.z + vb.z]; };
      vb.fromArray(M[1].axe).applyEuler(eu);
      const axe = vb.toArray();
      ctx.armsHold = { l: monde(M[0]), r: monde(M[1]), axe };
    } else ctx.armsHold = null;
  }

  const gate = {
    x: 1e9, z: 1e9, r: 2.6, label: '',
    action: () => {
      if (cur) { const a = ancre; const c = car; reposer(); ctx.stopDrive?.(c, a); return; }
      if (!near || ctx.isDriving?.()) return;
      cur = near;
      ctx.colliders.remove?.(cur.box);
      ranger(cur, -60);
      rig = rigs[cur.t] ??= makeMotoModel(cur.t);
      ctx.scene.add(rig);
      cabre = 0; lastV = 0;
      car = {
        heading: cur.yaw, speed: 0, thirdPerson: true, moto: true, kind: 'moto', paint: TEINTES[cur.t],
        maxSpeed: 52, acceleration: 19, latMax: 25, maxReverse: 3, brake: 24, grip: 10.5, driftGrip: 2.6, turn: 2.5,
        halfL: 1.05, halfW: 0.38, camBack: 4.5, camUp: 1.75, eye: { x: 0, y: 1.5, z: 0.24 }, poser,
      };
      ancre.position.set(cur.x, cur.y, cur.z);
      ctx.rangerArme?.();
      ctx.selfBodyLoad?.();
      gate.label = 'E — Descendre de la moto';
      ctx.startDrive?.(car, ancre);
      ctx.notify?.(`🏍️ Moto, ${NOMS[cur.t]} — ${AIDE}`);
    },
  };
  function reposer() {
    const p = ancre.position;
    cur.x = p.x; cur.z = p.z; cur.y = H(p.x, p.z, p.y); cur.yaw = car.heading;
    ranger(cur, cur.y);
    ctx.colliders.push(cur.box = boite(cur));
    ctx.scene.remove(rig);
    ctx.selfPose = null; ctx.armsHold = null;
    cur = car = null; timer = 0;
  }
  ctx.interactables.push(gate);
  ctx.abortRides?.push(() => { if (cur) reposer(); });
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    if (cur) { gate.x = p.x; gate.z = p.z; return; }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    near = null;
    let best = 7;
    if (!ctx.isDriving?.()) for (const v of motos) { const e = (v.x - p.x) ** 2 + (v.z - p.z) ** 2; if (e < best && Math.abs(v.y - p.y) < 2) { best = e; near = v; } }
    gate.x = near ? near.x : 1e9; gate.z = near ? near.z : 1e9; gate.y = near ? near.y + 0.9 : undefined;
    if (near) gate.label = `E — Prendre la moto (${NOMS[near.t]})`;
  });
  return ctx.motos = { liste: motos, prendre: (i) => { near = motos[i]; gate.action(); }, descendre: () => { if (cur) gate.action(); }, get car() { return car; } };
}
