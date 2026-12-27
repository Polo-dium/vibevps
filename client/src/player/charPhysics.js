// CONDUITE D'UN CHAR (27/12/2026) — PUR, joué par tools/test-char.mjs. 56 tonnes sur deux chenilles : il tourne sur place,
// prend son temps pour partir, ne dérape pas, et ralentit quand il braque. Mêmes champs que carPhysics.js (controls.js les lit).
export const CHAR = { vmax: 20, recul: 9, acc: 5.2, frein: 11, pivot: 0.95, virage: 0.52 };

export function stepChar(v, dt, { fwd = 0, steer = 0, handbrake = false }) {
  const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
  let vf = v.vx == null ? 0 : v.vx * fx + v.vz * fz; // (un choc a pu changer l'élan : on repart de la vitesse réelle, le long de la caisse)
  const pente = Math.sin(v.slopePitch ?? 0), but = fwd > 0 ? CHAR.vmax * (1 - 0.35 * Math.abs(v.yawRate ?? 0) / CHAR.virage * Math.min(1, Math.abs(vf) / 8)) : CHAR.recul;
  if (handbrake || fwd * vf < -0.3) vf -= Math.sign(vf) * Math.min(Math.abs(vf), CHAR.frein * dt);
  else if (Math.abs(fwd) > 0.05) { const u = Math.min(1, Math.abs(vf) / but); vf += fwd * CHAR.acc * (1.25 - u * u * 1.25) * dt; } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 3.4 * dt);
  if (Math.abs(vf) > but && fwd * vf > 0) vf -= Math.sign(vf) * 4 * dt;
  if (Math.abs(vf) > 0.2 || Math.abs(fwd) > 0.05) vf -= 9.81 * pente * 0.45 * dt;
  const k = Math.min(1, Math.abs(vf) / 9), tour = -steer * (CHAR.pivot + (CHAR.virage - CHAR.pivot) * k) * (vf < -0.5 ? -1 : 1); // (en marche arrière, l'arrière part du côté du volant, comme une voiture)
  v.yawRate = (v.yawRate ?? 0) + (tour - (v.yawRate ?? 0)) * (1 - Math.exp(-5 * dt)); if (Math.abs(v.yawRate) < 1e-3 && !steer) v.yawRate = 0;
  v.heading += v.yawRate * dt;
  v.vx = -Math.sin(v.heading) * vf; v.vz = -Math.cos(v.heading) * vf;
  Object.assign(v, { speed: vf, sideSpeed: 0, slip: 0, drifting: false, handbrake, steer, braking: handbrake || fwd * vf < -0.3, throttle: Math.min(1, Math.abs(fwd) + Math.abs(steer) * 0.7), rebond: 0 });
}
