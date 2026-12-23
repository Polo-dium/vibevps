import * as THREE from 'three';
import { NOMS, R, SELLE, TEINTES, mainsAuGuidon, makeMotoModel } from './motoModele.js';

// CONDUIRE UNE MOTO, dans n'importe quel monde (Lyon : motos.js ; route des
// Alpes et Chamonix : machine.js). `nouvelle()` rend le véhicule attendu par
// controls.js ; `poser()`, appelé juste avant la caméra, met la machine, le
// pilote (selfBody.js) et l'œil en place au même instant.
const G = 9.81, EMP = 1.44, ANGLE_MAX = 0.95;
const TACTILE = globalThis.matchMedia?.('(pointer: coarse)').matches;
export const AIDE_MOTO = TACTILE ? 'GAZ et FREIN à droite, le joystick penche. DRIFT : frein arrière. CAM : vue à bord.' : 'Z/S gaz et frein, Q/D penche, Espace : frein arrière (l’arrière chasse), H : vue à bord, K klaxon.';
export const VMAX = 52, ACC = 19;
/** rang de la teinte la plus proche connue (0 si inconnue) */
export const rangTeinte = (hex) => Math.max(0, TEINTES.indexOf(hex));

export function creerConduiteMoto(ctx) {
  const H = (x, z, y) => { ctx.solY = y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = undefined; return h; };
  const rigs = [], ancre = { position: new THREE.Vector3() };
  let car = null, rig = null, tour = 0, cabre = 0, lastV = 0;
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

  return {
    ancre,
    /** t : rang de la teinte ; vmax, acc : facteurs (route de montagne fermée) */
    nouvelle(t, cap, { vmax = 1, acc = 1 } = {}) {
      rig = rigs[t] ??= makeMotoModel(t);
      ctx.scene.add(rig);
      cabre = 0; lastV = 0;
      ctx.rangerArme?.();
      ctx.selfBodyLoad?.();
      return car = {
        heading: cap, speed: 0, thirdPerson: true, moto: true, kind: 'moto', paint: TEINTES[t],
        maxSpeed: VMAX * vmax, acceleration: ACC * acc, latMax: 25, maxReverse: 3, brake: 24, grip: 10.5, driftGrip: 2.6, turn: 2.5,
        halfL: 1.05, halfW: 0.38, camBack: 4.5, camUp: 1.75, eye: { x: 0, y: 1.5, z: 0.24 }, poser,
      };
    },
    /** descendu : la machine en pièces quitte la scène, le corps et les bras sont rendus */
    finir() {
      if (rig) ctx.scene.remove(rig);
      ctx.selfPose = null; ctx.armsHold = null;
      car = rig = null;
    },
  };
}
