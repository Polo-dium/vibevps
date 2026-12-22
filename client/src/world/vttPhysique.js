// PILOTAGE DU VTT (22/12/2026) — module PUR. L'ancienne course tenait le vélo
// sur un rail (« la course se fait toute seule ») : ici on TIENT le guidon. La
// vitesse est un vecteur, le vélo tourne tant que les pneus accrochent : trop
// vite dans une épingle, on élargit et on sort. On freine avant, on s'appuie
// sur les virages relevés, on pompe la pente, on saute. Tests : tools/test-vtt.mjs.

const G = 9.81;
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

export function nouveauVtt(x, y, z, yaw) {
  return { x, y, z, yaw, vx: 0, vz: 0, vy: 0, vf: 0, vl: 0, air: false, airT: 0, dir: 0, pitch: 0, roll: 0, penche: 0, whip: 0, whipMax: 0, flip: 0, flipV: 0, flipArm: false,
    charge: 0, chute: 0, choc: 0, tour: 0, glisse: 0, evt: null };
}

// sol moyen sous l'empattement : les marches d'escalier deviennent une pente
export function solVelo(H, x, z, fx, fz) {
  return (H(x - fx * 0.6, z - fz * 0.6) + H(x - fx * 0.3, z - fz * 0.3) + H(x, z) + H(x + fx * 0.3, z + fz * 0.3) + H(x + fx * 0.6, z + fz * 0.6)) / 5;
}

// cmd : { pedale 0..1, frein 0..1, dir −1..1 (droite > 0), saut bool, av −1..1 (axe avant, pour les figures) }
// env : { H(x, z), adh(x, z) → adhérence 0..1 (terre battue 0,85, herbe 0,6…) }
export function pasVtt(R, dt, cmd, env) {
  R.evt = null;
  const fx = -Math.sin(R.yaw), fz = -Math.cos(R.yaw), rx = -fz, rz = fx;
  const H = (x, z) => solVelo(env.H, x, z, fx, fz);
  R.dir += (cmd.dir - R.dir) * Math.min(1, dt * 9);
  if (R.chute > 0) {
    R.chute -= dt;
    const k = Math.exp(-3.2 * dt);
    R.vx *= k; R.vz *= k;
    if (R.chute <= 0) { R.vx = R.vz = 0; R.evt = 'debout'; }
  }
  let vf = R.vx * fx + R.vz * fz, vl = R.vx * rx + R.vz * rz;
  const pente = (H(R.x + fx, R.z + fz) - H(R.x - fx, R.z - fz)) / 2;
  const devers = (env.H(R.x + rx * 0.8, R.z + rz * 0.8) - env.H(R.x - rx * 0.8, R.z - rz * 0.8)) / 1.6;
  const mu = env.adh?.(R.x, R.z) ?? 0.85;
  if (!R.air) {
    const libre = R.chute <= 0, cosP = 1 / Math.sqrt(1 + pente * pente);
    vf -= G * pente * cosP * dt;
    if (libre) {
      if (cmd.pedale > 0.05 && vf < 12.5) vf += cmd.pedale * (5.2 / (1 + Math.max(0, vf) * 0.2)) * dt;
      if (cmd.frein > 0.05) { const f = cmd.frein * 9.5 * Math.min(1, mu + 0.15) * dt; vf = vf > 0 ? Math.max(0, vf - f) : cmd.pedale > 0 ? vf : Math.max(-1.6, vf - 1.5 * cmd.frein * dt); }
    }
    const res = (0.22 + (1 - mu) * 1.8 + 0.0105 * vf * vf) * dt;
    vf = Math.abs(vf) > res ? vf - Math.sign(vf) * res : 0;
    if (Math.abs(vf) < 0.35 && cmd.pedale < 0.05 && Math.abs(pente) < 0.12) vf = 0; // pied à terre
    // VIRAGE : l'accélération latérale est bornée par l'accroche ; un appui
    // (dévers qui monte vers l'extérieur) en donne plus, un dévers fuyant en retire
    const sens = Math.sign(R.dir) || 1, appui = borne(-devers * sens, -0.35, 0.75);
    const aMax = G * Math.max(0.2, mu * 0.92 + appui * 1.1);
    const v = Math.max(0, vf);
    const voulu = Math.abs(R.dir) * Math.min(2.3, 1.1 + v * 0.35) * Math.min(1, v / 1.2);
    const tient = aMax / Math.max(v, 1.5);
    const derape = cmd.frein > 0.45 && Math.abs(R.dir) > 0.5 && v > 4; // frein + guidon : l'arrière passe
    R.tour = sens * Math.min(voulu, tient * (derape ? 1.5 : 1));
    // guidon au-delà de l'accroche : l'avant élargit, on dérive vers l'extérieur
    const exces = Math.max(0, voulu * v - aMax);
    vl -= sens * exces * (derape ? 0.55 : 0.3) * dt;
    vl -= G * devers * 0.25 * dt;
    vl *= Math.exp(-(derape ? 3 : 7) * dt);
    R.glisse = Math.min(1, Math.abs(vl) / 2.5 + (derape ? 0.6 : 0));
    vf -= Math.min(vf, exces * 0.12 * dt);
    R.yaw -= R.tour * dt;
    R.penche += (Math.atan2(R.tour * v, G) - R.penche) * Math.min(1, dt * 8);
    // saut : on se tasse (appui maintenu), on se détend au relâcher
    if (libre && cmd.saut) R.charge = Math.min(0.45, R.charge + dt);
    R.vf = vf; R.vl = vl;
    const c = -Math.sin(R.yaw), d = -Math.cos(R.yaw);
    R.vx = c * vf - d * vl; R.vz = d * vf + c * vl;
  } else {
    R.airT += dt;
    R.charge = 0;
    if (Math.abs(cmd.av ?? 0) < 0.3) R.flipArm = true;
    const cf = R.flipArm && R.airT > 0.15 && Math.abs(cmd.av ?? 0) > 0.5 ? -cmd.av * 5.6 : 0;
    R.flipV += (cf - R.flipV) * Math.min(1, dt * 6);
    R.flip += R.flipV * dt;
    // (le vélo se remet dans l'axe tout seul quand le sol approche)
    const bas = R.y + R.vy * 0.22 - 0.24 < H(R.x + R.vx * 0.22, R.z + R.vz * 0.22);
    const cw = R.airT > 0.12 && !bas ? cmd.dir * 0.95 : 0;
    R.whip += (cw - R.whip) * Math.min(1, dt * (Math.abs(cw) > Math.abs(R.whip) ? 5 : 8));
    R.whipMax = Math.max(R.whipMax, Math.abs(R.whip));
    R.vf = vf; R.vl = vl; R.glisse = 0;
  }
  let nx = R.x + R.vx * dt, nz = R.z + R.vz * dt;
  if (env.choc) [nx, nz] = env.choc(R, nx, nz);
  const g = H(nx, nz);
  if (!R.air) {
    let detente = 0;
    if (!cmd.saut && R.charge > 0) { detente = 1.9 + (R.charge / 0.45) * 2.3; R.charge = 0; }
    const suivi = pente * vf; // vitesse verticale du sol suivi
    if (detente) R.vy = Math.max(suivi, 0) + detente;
    // ENVOL : si l'on partait en balle maintenant, serait-on nettement au-dessus du
    // sol dans un dixième de seconde ? (une lèvre, une crête — pas une marche)
    const T = 0.11, balle = R.y + R.vy * dt - 0.5 * G * dt * dt;
    if (detente || (Math.hypot(R.vx, R.vz) > 4 && R.y + R.vy * T - 0.5 * G * T * T - H(R.x + R.vx * T, R.z + R.vz * T) > 0.045)) {
      R.air = true; R.airT = 0; R.y = Math.max(balle, g); R.whipMax = 0; R.flipV = 0; R.flipArm = false; R.evt = 'envol';
      R.vy -= G * dt;
    } else { R.vy = borne((g - R.y) / dt, suivi - 3, suivi + 1.2); R.y = g; }
  } else {
    R.vy -= G * dt;
    R.y += R.vy * dt;
    if (R.y <= g && R.airT < 0.14 && R.vy > 0) R.y = g; // (la roue arrière quitte la lèvre)
    else if (R.y <= g) {
      const choc = Math.max(0, pente * vf - R.vy);
      const tours = Math.round(R.flip / (2 * Math.PI)), reste = R.flip - tours * 2 * Math.PI;
      R.y = g; R.air = false; R.vy = pente * vf;
      R.choc = Math.min(1, choc / 9);
      R.saut = { t: R.airT, tours, whip: R.whipMax, choc };
      if (choc > 11.5 || Math.abs(reste) > 1.15 || Math.abs(R.whip) > 0.9) { tomber(R); } else {
        R.evt = 'reception';
        if (choc > 5) { const kk = 1 - Math.min(0.3, (choc - 5) * 0.045); R.vx *= kk; R.vz *= kk; }
      }
      R.flip = R.chute > 0 ? 0 : reste; R.flipV = 0;
    }
  }
  R.x = nx; R.z = nz;
  R.choc = Math.max(0, R.choc - dt * 3);
  if (!R.air) { const q = Math.exp(-9 * dt); R.flip *= q; R.whip *= q; }
  const vh = Math.hypot(R.vx, R.vz);
  const tp = R.air ? Math.atan2(R.vy, Math.max(5, vh)) * 0.75 : Math.atan(pente);
  R.pitch += (tp - R.pitch) * Math.min(1, dt * (R.air ? 3.5 : 14));
  R.roll = -R.penche * (R.air ? 0.6 : 0.85);
  return R;
}

export function tomber(R) { if (R.chute > 0) return; R.chute = 1.3; R.evt = 'chute'; R.air = false; R.whip = 0; R.charge = 0; }
