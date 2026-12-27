// VOL DE L'HÉLICOPTÈRE (27/12/2026, le Tigre de Polo). Module PUR (tools/test-helico.mjs). Il se pilote à l'assiette : pencher
// le nez fait avancer, pencher sur le côté fait virer, tout lâcher le remet à plat et le tient en stationnaire, à la
// même altitude. Manette / W-S : monter et descendre ; A-D : pivoter sur place.
export const TIGRE = { plafond: 4000, vmax: 82, monte: 12, descend: 10, lacet: 1.25, tangage: 0.42, roulis: 0.62, demarrage: 3.2 }; // m, m/s, rad
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), vers = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/** v : { heading, pitch, roll, yawRate, rotor 0..1, throttle } ; w : vitesse monde { x, y, z } modifiée sur place ;
 *  cmd : { collectif, lacet, tangage (+ = nez levé), roulis (+ = à droite) } de −1 à 1 ; h : hauteur au-dessus du sol */
export function pasHelico(v, w, cmd, dt, h) {
  const pose = h < 0.16, T = TIGRE; v.rotor = borne((v.rotor ?? 0) + dt / T.demarrage, 0, 1); const portance = v.rotor >= 0.92;
  const S = Math.sin(v.heading), C = Math.cos(v.heading); // avant = (−S, −C), droite = (C, −S)
  let av = -w.x * S - w.z * C, dr = w.x * C - w.z * S;
  const libre = (c) => 1 - Math.min(1, Math.abs(c) * 4);
  // manche lâché : il se cabre pour s'arrêter, puis se met à plat
  let tp = cmd.tangage * T.tangage + libre(cmd.tangage) * borne(av * 0.016, -0.26, 0.26), tr = -cmd.roulis * T.roulis + libre(cmd.roulis) * borne(dr * 0.03, -0.3, 0.3);
  if (pose || !portance) tp = tr = 0; v.pitch = vers(v.pitch ?? 0, tp, pose ? 6 : 2.6, dt); v.roll = vers(v.roll ?? 0, tr, pose ? 6 : 3.2, dt);
  // lacet : au pied, plus le virage penché quand il avance
  const vire = v.roll * 1.15 * borne(av / 34, 0, 1); v.yawRate = vers(v.yawRate ?? 0, pose && !(cmd.collectif > 0) ? 0 : -cmd.lacet * T.lacet * (1 - 0.45 * borne(av / T.vmax, 0, 1)) + vire, 4.5, dt); v.heading += v.yawRate * dt;
  if (portance) {
    const kav = 0.105 + 0.10 * libre(cmd.tangage), kdr = 0.35 + 1.1 * borne(av / 30, 0, 1); // l'air le freine de travers : il suit son nez
    av += (-Math.sin(v.pitch) * 21.2 - av * kav) * dt; dr += (-Math.sin(v.roll) * 13 - dr * kdr) * dt;
    let vz = cmd.collectif * (cmd.collectif > 0 ? T.monte : T.descend); if (vz < 0) vz = Math.max(vz, -(1.6 + Math.max(0, h) * 0.55)); // coussin d'air : on se pose, on ne s'écrase pas
    w.y = vers(w.y, vz, 2.4, dt);
  } else w.y = pose ? 0 : w.y - 9.81 * dt;
  if (pose) { if (!(cmd.collectif > 0.05)) { const f = Math.exp(-5 * dt); av *= f; dr *= f; w.y = Math.max(-0.8, w.y); } }
  const s = Math.sin(v.heading), c = Math.cos(v.heading); w.x = -av * s + dr * c; w.z = -av * c - dr * s;
  v.speed = Math.hypot(av, dr); v.avance = av;
  v.throttle = vers(v.throttle ?? 0, pose && !(cmd.collectif > 0) ? 0.25 * v.rotor : borne(0.55 + 0.35 * cmd.collectif + 0.4 * (Math.abs(v.pitch) + Math.abs(v.roll)), 0, 1), 3, dt); // effort du rotor (son, écran)
}
