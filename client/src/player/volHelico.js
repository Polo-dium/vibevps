// VOL DE L'HÉLICOPTÈRE (27/12/2026, le Tigre de Polo). Module PUR (tools/test-helico.mjs). Deux façons d'y répondre au
// manche, sans rien à choisir (« on devrait pouvoir faire des saltos arrière, des tonneaux, comme un vrai hélico de
// combat ») :
//   manche jusqu'aux 4/5   il donne une ASSIETTE : pencher le nez fait avancer, pencher de côté fait virer ;
//   à fond, tiré ou de côté   il donne une VITESSE DE ROTATION, sans limite : looping (en vitesse, la trajectoire suit
//                          le nez), salto arrière (à l'arrêt, il tourne sur lui-même), tonneau. Poussé à fond : il
//                          pique franchement mais ne passe pas sur le nez ;
//   tout lâcher             il se redresse par le plus court chemin, freine et tient le stationnaire à la même altitude.
// Manette / W-S : monter et descendre ; A-D : pivoter. La vérité est le quaternion `v.q` ; heading, pitch et roll (YXZ)
// n'en sont que la lecture (réseau, écrans, stationnement).
export const TIGRE = { plafond: 4000, vmax: 82, monte: 12, descend: 10, lacet: 1.35, tangage: 0.46, pique: 0.55, roulis: 0.86, salto: 2.0, tonneau: 2.9, demarrage: 3.2 }; // m, m/s, rad, rad/s
const borne = (v, a, b) => Math.max(a, Math.min(b, v)), vers = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const doux = (a, b, v) => { const t = borne((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const autour = (x, y, z, an) => { const l = Math.hypot(x, y, z); if (l < 1e-9) return [0, 0, 0, 1]; const s = Math.sin(an / 2) / l; return [x * s, y * s, z * s, Math.cos(an / 2)]; };
const tourner = (q, x, y, z) => { const [a, b, c, d] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + d * tx + b * tz - c * ty, y + d * ty + c * tx - a * tz, z + d * tz + a * ty - b * tx]; };
export const depuisAngles = (cap, tang, roul) => mul(mul(autour(0, 1, 0, cap), autour(1, 0, 0, tang)), autour(0, 0, 1, roul));

/** v : { heading, pitch, roll, q, yawRate, rotor 0..1, throttle } ; w : vitesse monde { x, y, z } modifiée sur place ;
 *  cmd : { collectif, lacet, tangage (+ = nez levé), roulis (+ = à droite) } de −1 à 1 ; h : hauteur au-dessus du sol.
 *  v.voltige 0..1 : part de voltige (caméra, son) ; v.figure : nom de la figure qui vient d'être bouclée, une image */
export function pasHelico(v, w, cmd, dt, h) {
  const pose = h < 0.16, T = TIGRE; v.rotor = borne((v.rotor ?? 0) + dt / T.demarrage, 0, 1); const portance = v.rotor >= 0.92;
  let q = v.q ??= depuisAngles(v.heading ?? 0, v.pitch ?? 0, v.roll ?? 0);
  const haut = tourner(q, 0, 1, 0), nez = tourner(q, 0, 0, -1), dte = tourner(q, 1, 0, 0), droit = haut[1] > 0.25;
  // cap : celui du nez, gardé tel quel tant qu'il est à la verticale ou sur le dos
  if (droit && Math.hypot(nez[0], nez[2]) > 0.45) v.cap = Math.atan2(-nez[0], -nez[2]); v.cap ??= v.heading ?? 0;
  const S = Math.sin(v.cap), C = Math.cos(v.cap); // avant = (−S, −C), droite = (C, −S)
  let av = -w.x * S - w.z * C, dr = w.x * C - w.z * S;
  const libre = (c) => 1 - Math.min(1, Math.abs(c) * 4), actif = portance && !pose;
  const aT = actif ? doux(0.82, 0.97, cmd.tangage) : 0, aR = actif ? doux(0.84, 0.98, Math.abs(cmd.roulis)) : 0;

  // --- assiette voulue (repère du cap) : là où doit pointer le mât ; manche lâché, il se cabre pour s'arrêter
  const part = (c, k) => borne(c / k, -1, 1);
  let tp = 0, tr = 0;
  if (actif && droit) {
    tp = (cmd.tangage > 0 ? part(cmd.tangage, 0.82) * T.tangage : part(cmd.tangage, 1) * T.pique) + libre(cmd.tangage) * borne(av * 0.016, -0.26, 0.26);
    tr = part(cmd.roulis, 0.84) * T.roulis - libre(cmd.roulis) * borne(dr * 0.03, -0.3, 0.3);
  }
  const hx = S * Math.tan(tp) + C * Math.tan(tr), hz = C * Math.tan(tp) - S * Math.tan(tr), hl = Math.hypot(hx, 1, hz);
  // écart entre le mât et cette direction, dans le repère de la machine → rotation la plus courte
  const inv = [-q[0], -q[1], -q[2], q[3]], e = tourner(inv, hx / hl, 1 / hl, hz / hl), el = Math.hypot(e[0], e[2]), an = Math.atan2(el, e[1]);
  const k = pose ? 6 : 3.4, mx = droit ? 2.4 : 3.2, om = Math.min(mx, an * k) / Math.max(1e-6, el);
  let vt = e[2] * om, vr = el < 1e-4 && e[1] < 0 ? mx : -e[0] * om; // (tout à fait sur le dos : on repart par le côté)
  // --- voltige : l'axe à fond tourne sans limite, l'autre ne se corrige que ventre en bas
  const tient = doux(0.1, 0.5, haut[1]);
  if (aR && !aT) vt *= 1 - aR * (1 - tient * 0.6); if (aT) vr *= 1 - aT * (1 - tient);
  vt = vt * (1 - aT) + T.salto * aT; vr = vr * (1 - aR) - Math.sign(cmd.roulis) * T.tonneau * aR;
  const nerf = pose ? 9 : 7; v.vt = vers(v.vt ?? 0, vt, nerf, dt); v.vr = vers(v.vr ?? 0, vr, nerf, dt);
  // lacet : au pied, plus le virage penché quand il avance
  const penche = droit ? Math.atan2(dte[1], haut[1]) : 0, vire = Math.sin(penche) * 1.2 * borne(av / 34, 0, 1) * (1 - aR);
  v.yawRate = vers(v.yawRate ?? 0, pose && !(cmd.collectif > 0) ? 0 : -cmd.lacet * T.lacet * (1 - 0.45 * borne(av / T.vmax, 0, 1)) + vire, 4.5, dt);
  q = mul(q, autour(v.vt, 0, v.vr, Math.hypot(v.vt, v.vr) * dt)); q = droit ? mul(autour(0, 1, 0, v.yawRate * dt), q) : mul(q, autour(0, 1, 0, v.yawRate * dt));
  { const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l; } v.q = q; if (droit) v.cap += v.yawRate * dt;

  // --- forces. `vol` = 1 : vol ordinaire (altitude tenue) ; 0 : voltige (le mât pousse là où il pointe)
  const vol = doux(0.05, 0.55, haut[1]) * (1 - aT); v.voltige = vers(v.voltige ?? 0, 1 - vol, 6, dt);
  if (portance) {
    if (vol < 1) {
      const V = Math.hypot(w.x, w.y, w.z), suit = doux(13, 30, V) * (aT ? 1 : 0.35);
      if (suit > 0) { const [x, y, z] = tourner(autour(dte[0], dte[1], dte[2], v.vt * dt * suit), w.x, w.y, w.z); w.x = x; w.y = y; w.z = z; } // en vitesse, la trajectoire suit le nez
      // poussée du mât : forte ventre en bas, presque nulle sur le dos (il réduit le pas), et de quoi monter en entrant
      const P = (haut[1] > 0 ? 15.5 : 1.5) * (1 - vol), g = 9.81 * 0.62 * (1 - vol), fr = Math.exp(-0.14 * dt * (1 - vol)); w.x *= fr; w.y *= fr; w.z *= fr;
      w.x += haut[0] * P * 0.5 * dt; w.y += (haut[1] * P - g) * dt; w.z += haut[2] * P * 0.5 * dt;
      av = -w.x * S - w.z * C; dr = w.x * C - w.z * S;
    }
    const pen = droit ? Math.asin(borne(nez[1], -1, 1)) : 0, kav = 0.105 + 0.10 * libre(cmd.tangage), kdr = 0.35 + 1.1 * borne(av / 30, 0, 1); // l'air le freine de travers : il suit son nez
    av += (-Math.sin(borne(pen, -T.pique, T.pique)) * 16.4 - av * kav) * dt * vol; dr += (-Math.sin(borne(penche, -0.8, 0.8)) * 12 - dr * kdr) * dt * vol;
    let vz = cmd.collectif * (cmd.collectif > 0 ? T.monte : T.descend); if (vz < 0) vz = Math.max(vz, -(1.6 + Math.max(0, h) * 0.55)); // coussin d'air : on se pose, on ne s'écrase pas
    w.y = vers(w.y, vz, 2.4 * vol, dt);
  } else w.y = pose ? 0 : w.y - 9.81 * dt;
  if (pose) { if (!(cmd.collectif > 0.05)) { const f = Math.exp(-5 * dt); av *= f; dr *= f; w.y = Math.max(-0.8, w.y); } }
  const s = Math.sin(v.cap), c = Math.cos(v.cap); w.x = -av * s + dr * c; w.z = -av * c - dr * s;

  // --- lectures : angles YXZ, vitesse, figure bouclée
  const f = tourner(q, 0, 0, -1), u = tourner(q, 0, 1, 0), r = tourner(q, 1, 0, 0); v.pitch = Math.asin(borne(f[1], -1, 1)); v.heading = Math.abs(f[1]) < 0.999 ? Math.atan2(-f[0], -f[2]) : v.cap; v.roll = Math.atan2(r[1], u[1]);
  v.speed = Math.hypot(av, dr); v.avance = av; v.figure = null;
  v.tourT = aT > 0.5 || !droit ? (v.tourT ?? 0) + v.vt * dt : 0; v.tourR = aR > 0.5 || !droit ? (v.tourR ?? 0) + v.vr * dt : 0;
  if (v.tourT > 5.9) { v.figure = v.speed > 24 ? 'Looping' : 'Salto arrière'; v.tourT -= Math.PI * 2; } else if (Math.abs(v.tourR) > 5.9) { v.figure = 'Tonneau'; v.tourR -= Math.sign(v.tourR) * Math.PI * 2; }
  v.throttle = vers(v.throttle ?? 0, pose && !(cmd.collectif > 0) ? 0.25 * v.rotor : borne(0.55 + 0.35 * cmd.collectif + 0.4 * Math.min(1, an) + 0.3 * Math.max(aT, aR), 0, 1), 3, dt); // effort du rotor (son, écran)
}
