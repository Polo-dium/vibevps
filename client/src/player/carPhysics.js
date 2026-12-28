// CONDUITE ARCADE AVEC DÉRAPAGE (voitures et Vélo'v ; les avions ont la leur).
//
// La vitesse est un VECTEUR (v.vx, v.vz) distinct du cap (v.heading) : quand
// la voiture tourne plus vite que sa trajectoire, une vitesse latérale
// apparaît — c'est le dérapage. Chaque image :
//   1. on lit la vitesse dans le repère de la voiture (avant vF, côté vR) ;
//   2. moteur / freins / frottements agissent sur vF ;
//   3. l'adhérence ronge vR (forte en temps normal : la voiture suit son nez ;
//      faible au FREIN À MAIN ou en glisse : elle part en travers) ;
//   4. le volant fixe une vitesse de lacet visée (plus vive en glisse,
//      inversée en marche arrière) et un couple de rappel aligne doucement le
//      nez sur la trajectoire — contre-braquer tient l'angle, lâcher le
//      volant ramène la voiture droite ;
//   5. le vecteur est reconstruit dans l'ANCIEN repère, puis le cap tourne :
//      à l'image suivante, ce décalage se lit comme du glissement.
// Coup de pouce arcade : en glisse, les gaz récupèrent une partie de la
// vitesse latérale en vitesse avant (un beau drift ne tue pas l'élan) et
// l'angle est plafonné à ~70° (pas de toupie involontaire).
// ENCHAÎNEMENTS (11/12/2026, demande de Polo : « les transitions du drift
// vers la gauche, vers la droite doivent rester en drift ») : la glisse ne
// s'arrête plus au moment où l'angle repasse par zéro. Elle ne finit
// qu'après ~0,3 s d'angle quasi nul — et ce délai s'étire (×4) tant qu'on
// tient gaz + volant : un contre-braquage franc fait basculer la voiture de
// l'autre côté SANS reprendre l'adhérence (le « pendule »). Gaz = la glisse
// se tient (adhérence de glisse ×0,85), lever le pied = elle se referme
// (×1,7). Et dans les 0,6 s qui suivent une glisse, gaz + braquage franc à
// bonne vitesse la relancent tout de suite (sans les 0,55 s de charge).
// Un peu moins nerveux qu'au 10/12 : volant et lacet hors glisse adoucis,
// la voiture a du poids sans devenir pataude.
//
// DU POIDS SANS LOURDEUR (23/12/2026, feuille de route ; tools/banc-conduite.mjs) :
//   - FREINS : ils mordent en ~0,1 s et suivent l'adhérence (100 → 0 en ~15 m ;
//     c'était 8 m, un mur) ; reprises vives puis qui s'essoufflent ;
//   - VOLANT : le lacet est borné par ce que les pneus tiennent en travers
//     (`latMax`, ~2,8 g) : même vivacité en ville, un virage large à haute
//     vitesse au lieu d'un quart de tour ; le volant tourne aussi moins vite
//     quand on file (un petit coup au clavier ne fait plus changer de file) ;
//   - FREINER en virage élargit, LEVER LE PIED referme un peu la trajectoire ;
//   - PLUS DE DÉRAPAGE INVOLONTAIRE : plein gaz + plein volant n'y suffit plus.
//     On part en glisse au frein à main, ou d'un coup de frein suivi des gaz
//     en braquant (`appel`) ; les enchaînements ne changent pas ;
//   - `v.sol` (0..1, posé par driveFx.js) = adhérence de la chaussée : 1 au sec,
//     moins sous la pluie et sur la neige (freins, virages, glisse plus facile).
//
// Commandes : fwd (-1..1, Z/S), steer (-1..1, D = droite), handbrake (Espace).
// Champs lus sur le véhicule (tous facultatifs) : maxSpeed, acceleration,
// maxReverse, grip, driftGrip, turn, bike.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function stepCar(v, dt, { fwd = 0, steer = 0, handbrake = false } = {}) {
  const bike = Boolean(v.bike);
  const assist = !bike && !!v.hillDrift;
  const longue = clamp(v.longue ?? 0, 0, 1); // sur l'autoroute (world/autoroute.js) : dernier rapport long et moins d'air — 360 km/h en F1, 195 en coupé
  const maxF = (v.maxSpeed ?? 38) * (1 + 0.3 * longue);
  // réglage « nerveux » (10/12/2026, retour de Polo : conduite pataude) :
  // reprises, volant et lacet plus vifs, pivot dès les basses vitesses
  const accel = (v.acceleration ?? 18) * 1.16;
  const maxR = v.maxReverse ?? 11;
  const sol = clamp(v.sol ?? 1, 0.4, 1);
  const grip = (v.grip ?? (bike ? 14 : 8.5)) * 1.12 * sol;
  const driftGrip = bike ? grip : (v.driftGrip ?? 1.5);
  const turn = (v.turn ?? (bike ? 1.9 : 2.1)) * 1.18;
  if (v.vx == null || !Number.isFinite(v.vx)) {
    // première image au volant : vitesse héritée de v.speed le long du cap
    v.vx = -Math.sin(v.heading) * (v.speed ?? 0);
    v.vz = -Math.cos(v.heading) * (v.speed ?? 0);
    v.yawRate = 0; v.steer = 0; v.drifting = false; v.driftCharge = 0;
  }
  v.contactT = Math.max(0, (v.contactT ?? 0) - dt);
  v.freine = fwd < -0.2;
  // REBOND : le nez rejoint la nouvelle route (≤ 0,5 s), l'élan est gardé
  if (v.rebond && (v.freine || bike && handbrake)) v.rebond = null;
  if (v.rebond) {
    const R = v.rebond, reste = angle(R.cap - v.heading);
    R.t -= dt;
    if (R.t <= 0 || Math.abs(reste) < 0.05) { v.rebond = null; v.yawRate *= 0.3; } else {
      const tour = clamp(reste * 6, -2.8, 2.8);
      v.yawRate += (tour - v.yawRate) * (1 - Math.exp(-14 * dt));
      v.heading += v.yawRate * dt;
      const sp = Math.hypot(v.vx, v.vz), gaz = fwd > 0 ? accel * fwd * Math.max(0, 1 - (sp / maxF) ** 3) * 0.6 * dt : 0;
      if (sp > 0.1) { v.vx *= 1 + gaz / sp; v.vz *= 1 + gaz / sp; }
      const ax = -Math.sin(v.heading), az = -Math.cos(v.heading);
      v.steer += (clamp(steer, -1, 1) - v.steer) * (1 - Math.exp(-10 * dt));
      v.speed = v.vx * ax + v.vz * az;
      v.sideSpeed = v.vx * -az + v.vz * ax;
      v.slip = Math.atan2(v.sideSpeed, Math.max(Math.abs(v.speed), 0.5));
      v.drifting = false; v.driftCharge = 0; v.gripNow = grip;
      v.throttle = Math.max(0, fwd); v.braking = false; v.handbrake = Boolean(handbrake);
      return;
    }
  }
  const h = v.heading;
  const fx = -Math.sin(h), fz = -Math.cos(h); // avant
  const rx = Math.cos(h), rz = -Math.sin(h);  // droite
  let vF = v.vx * fx + v.vz * fz;
  let vR = v.vx * rx + v.vz * rz;

  // volant : progressif au clavier, retour plus rapide que l'aller
  const st = clamp(steer, -1, 1);
  const vite = clamp((Math.abs(vF) - 9) / 26, 0, 1); // 32 → 126 km/h
  const vif = bike || assist || v.drifting ? 10 : 10.5 - 5 * vite; // (en glisse : contre-braquage vif)
  v.steer += (st - v.steer) * (1 - Math.exp(-(st === 0 || st * v.steer < 0 ? 13 : vif) * dt));

  // 2. moteur, freins, frottements
  let braking = false;
  // PUISSANCE QUI ARRIVE EN DOUCEUR (`progressif`, l'hypersportive) : le pied
  // s'enfonce en ~0,5 s et la motricité borne la poussée au départ — elle tire
  // surtout là où les autres s'essoufflent
  let force = 1;
  if (v.progressif) {
    v.pied = (v.pied ?? 0) + ((fwd > 0 ? 1 : 0) - (v.pied ?? 0)) * (1 - Math.exp(-(fwd > 0 ? 2.6 : 9) * dt));
    force = v.pied * (0.55 + 0.45 * clamp(Math.abs(vF) / 24, 0, 1));
  }
  v.pedale = (v.pedale ?? 0) + ((fwd < 0 && vF > 0.6 || fwd > 0 && vF < -0.6 ? Math.abs(fwd) : 0) - (v.pedale ?? 0)) * (1 - Math.exp(-22 * dt));
  const frein = (v.brake ?? (bike ? 13 : 23)) * sol * v.pedale;
  if (fwd > 0) {
    if (vF < -0.6) { vF = Math.min(0, vF + frein * dt); braking = true; }
    else vF += accel * force * fwd * Math.max(0, 1 - Math.max(0, vF / maxF) ** (bike || assist ? 3 : 2)) * (v.drifting ? 0.85 : 1) * dt;
  } else if (fwd < 0) {
    if (vF > 0.6) { vF = Math.max(0, vF - frein * dt); braking = true; }
    else vF = Math.max(-maxR, vF + accel * 0.6 * fwd * dt);
  }
  const drag = (0.55 + (fwd > 0 && !bike ? 0.0035 : 0.008) * (fwd > 0 ? 1 - 0.6 * longue : 1) * vF * vF) * dt; // roulement + air (+ frein moteur)
  vF -= Math.sign(vF) * Math.min(Math.abs(vF), drag);
  if (handbrake && !bike) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 5.5 * dt);
  else if (handbrake && bike) { vF -= Math.sign(vF) * Math.min(Math.abs(vF), 18 * dt); braking = true; }
  if (Math.abs(vF) < 0.05 && fwd === 0) vF = 0;

  // 3. adhérence et entrée / sortie de glisse
  const spd = Math.hypot(vF, vR);
  const slip = Math.atan2(vR, Math.max(Math.abs(vF), 0.5));
  if (!bike) {
    v.sinceDrift = v.drifting ? 0 : (v.sinceDrift ?? 9) + dt;
    if (handbrake && spd > (assist ? 4 : 6)) v.drifting = true;
    // drift assisté (La Choulans) : gaz et volant suffisent
    if (assist && !v.drifting && fwd > 0.95 && Math.abs(v.steer) > 0.55 && vF > 9) {
      v.driftCharge += dt;
      if (v.driftCharge > 0.15) v.drifting = true;
    } else v.driftCharge = 0;
    // APPEL : on pile, puis on remet les gaz volant braqué — l'arrière part
    v.appel = v.pedale > 0.75 && vF > 9 ? 0.4 : Math.max(0, (v.appel ?? 0) - dt);
    if (!v.drifting && v.appel > 0 && fwd > 0.8 && Math.abs(v.steer) > 0.6 && vF > 8) { v.drifting = true; v.appel = 0; }
    // relance juste après une glisse (enchaînement raté d'un poil)
    if (!v.drifting && v.sinceDrift < 0.6 && fwd > 0.5 && Math.abs(v.steer) > 0.7 && vF > 0.4 * maxF) v.drifting = true;
    if (v.drifting && !handbrake) {
      // sortie : angle quasi nul DURABLEMENT, pas au passage par zéro
      const committed = fwd > 0.3 && Math.abs(v.steer) > 0.45;
      v.calmT = Math.abs(slip) < 0.12 ? (v.calmT ?? 0) + dt * (committed ? 0.25 : 1) : 0;
      if (v.calmT > 0.3 || spd < 3) v.drifting = false;
    } else v.calmT = 0;
  }
  // l'adhérence revient en douceur (pas de « coup de raquette » en sortie)
  // en glisse, les gaz la tiennent, lever le pied la referme
  const slideGrip = assist ? (fwd > 0.3 ? 1.18 : 2.9) : driftGrip * (fwd > 0.3 ? 0.85 : 1.7);
  v.gripNow = (v.gripNow ?? grip) + ((v.drifting ? slideGrip : grip) - (v.gripNow ?? grip)) * (1 - Math.exp(-(v.drifting ? 12 : 3.5) * dt));
  const lost = vR * (1 - Math.exp(-v.gripNow * dt));
  vR -= lost;
  // coup de pouce arcade : en glisse, les gaz rendent de l'élan vers l'avant
  if (v.drifting && fwd > 0 && vF > 0) vF = Math.min(maxF * 1.02, vF + Math.abs(lost) * 0.55);
  // angle de glisse plafonné (~70°)
  const maxSide = Math.abs(vF) * 2.7 + 1;
  if (Math.abs(vR) > maxSide) vR = Math.sign(vR) * maxSide;

  // Limiteur progressif sur les deux composantes : ralentit sans changer
  // la direction du mouvement, même en entrant très vite au frein à main.
  if (v.drifting && !bike) {
    const speed = Math.hypot(vF,vR);
    const limit = Math.min(maxF, assist ? 16 : 22);
    if (speed > limit) {
      const ratio = (limit+(speed-limit)*Math.exp(-5*dt))/speed;
      vF *= ratio;
      vR *= ratio;
    }
  }

  // 4. lacet : volant + rappel vers la trajectoire
  const speedK = clamp(spd / maxF, 0, 1);
  const steerMax = 1 - 0.42 * speedK; // moins de braquage à haute vitesse
  const dir = vF >= -0.3 ? 1 : -1;     // marche arrière : volant inversé
  const lowK = clamp(Math.abs(vF) / 3.5, 0, 1); // pas de rotation à l'arrêt
  let yawTarget = -v.steer * steerMax * turn * lowK * dir;
  if (!bike && !assist && !v.drifting) {
    // ce que les pneus tiennent en travers : freiner l'entame, lever le pied aide
    const charge = 1 - 0.28 * v.pedale + (fwd === 0 ? 0.08 : 0);
    const tenu = (v.latMax ? v.latMax * sol : 3.3 * grip) * charge / Math.max(1, Math.abs(vF));
    const libre = turn * lowK;
    yawTarget = -v.steer * dir * libre * tenu / Math.hypot(libre, tenu); // (passage en douceur)
  }
  if (v.drifting) yawTarget *= 1.32;
  yawTarget -= slip * (v.drifting ? 0.9 : 2.4) * clamp(spd / 8, 0, 1);
  if (handbrake && v.drifting) yawTarget -= v.steer * 0.9 * lowK; // frein à main : l'arrière décroche
  if (assist && v.drifting) {
    // Le volant choisit l'angle. Le rappel ferme la glisse au lâcher,
    // mais laisse traverser zéro en souplesse lors du contre-braquage.
    const wanted = -v.steer * (handbrake ? 0.80 : 0.62) * lowK * dir;
    yawTarget = clamp(wanted*1.9 + (wanted-slip)*2.65, -2.05, 2.05);
  }
  const resp = v.drifting ? 5.5 : 11;
  v.yawRate += (yawTarget - v.yawRate) * (1 - Math.exp(-resp * dt));

  // 5. vecteur reconstruit dans l'ancien repère, puis le cap tourne
  v.vx = fx * vF + rx * vR;
  v.vz = fz * vF + rz * vR;
  v.heading = h + v.yawRate * dt;
  if (v.heading > Math.PI * 4 || v.heading < -Math.PI * 4) v.heading %= Math.PI * 2;

  v.speed = vF;           // vitesse « au compteur » (réseau, moteur, HUD)
  v.slip = slip;          // angle de glisse (rad, + = la voiture part à droite)
  v.sideSpeed = vR;
  v.throttle = fwd > 0 ? fwd : 0;
  v.braking = braking || (handbrake && Math.abs(vF) > 1);
  v.handbrake = Boolean(handbrake);
}

// CHOC (22/12/2026, Polo : « on s'arrête net quand on tape quelque chose, il
// faudrait que ça réoriente et que ça fasse repartir »). L'ancienne règle
// multipliait la vitesse par 1 − 0,06 × vitesse d'impact à CHAQUE sous-pas et
// pour CHAQUE cercle de la caisse : une façade prise à 45° arrêtait la voiture.
//   - l'élan est REDIRIGÉ le long de l'obstacle et gardé à 97 % quand on frôle,
//     à 60 % de plein fouet, UNE fois par contact (0,3 s) ;
//   - de plein fouet, le côté est choisi : le volant, sinon l'élan qui restait,
//     sinon le côté du choc sur la caisse ;
// ADOUCI le même soir (Polo : « ça renvoie dans le décor ; que ça décale la
// voiture, 50-50, et qu'on continue un peu tout droit en se ralentissant ») :
// de plein fouet on perd plus de vitesse (56 %), on n'est plus éjecté du mur, et
// le nez ne fait que la moitié du chemin. Une autre VOITURE (`voiture`) se
// contourne : moitié tout droit, moitié de côté, cap dévié de 20° au plus.
//   - le nez tourne tout seul vers la nouvelle route (`v.rebond`, lu par
//     stepCar), puis le joueur reprend la main ; frein ou recul l'annulent.
// ENCORE MOINS RENVOYÉ (23/12/2026, Polo) : de plein fouet il reste 30 % de l'élan,
// le nez ne fait plus que le tiers du chemin, plus lentement, sans souffle du mur.
// `petit` : poteau, borne, banc… on le CONTOURNE (cap dévié d'un quart d'angle
// droit au plus, 82 % de l'élan). Renvoie la vitesse d'impact (son, score).
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function impactCar(v, nx, nz, { offset = 0, petit = false, autre = 0, voiture = false } = {}) {
  const vn = v.vx * nx + v.vz * nz;
  if (vn >= 0) return 0;
  const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
  const sp = Math.hypot(v.vx, v.vz);
  let tx = v.vx - vn * nx, tz = v.vz - vn * nz; // ce qui reste le long de l'obstacle
  const tl = Math.hypot(tx, tz);
  const arriere = v.vx * fx + v.vz * fz < 0;
  // au pas, en marche arrière ou en freinant : on s'appuie, sans repartir
  if (sp < 2 || arriere || v.freine) {
    v.vx = tx - vn * 0.12 * nx; v.vz = tz - vn * 0.12 * nz;
    v.speed = v.vx * fx + v.vz * fz;
    return -vn;
  }
  const dur = -vn / sp; // 0 = on frôle, 1 = de plein fouet
  const suite = (v.contactT ?? 0) > 0; // même contact : l'élan n'est plus repris
  if (tl > 0.12 * sp) { tx /= tl; tz /= tl; } else {
    // de face : à droite (+1) ou à gauche (−1) de la normale
    const dx = -nz, dz = nx, droite = dx * -fz + dz * fx >= 0 ? 1 : -1;
    const reste = tl > 0.01 * sp ? Math.sign(tx * dx + tz * dz) : 0; // (dans un angle : ressortir, pas revenir)
    const cote = suite && reste ? reste : suite && v.rebond ? v.rebond.cote : Math.abs(v.steer ?? 0) > 0.15 ? Math.sign(v.steer) * droite
      : tl > 0.03 * sp ? reste : offset < 0 ? -1 : 1;
    tx = dx * cote; tz = dz * cote;
  }
  const garde = suite ? 1 : 1 - (petit ? 0.2 : voiture ? 0.52 : 0.7) * dur ** 1.5 - 0.015;
  const s = Math.max(sp * garde, Math.min(sp, autre));
  // un souffle vers l'extérieur : la caisse décolle du mur au lieu de le râper
  if (voiture) { // moitié élan d'avant, moitié le long de l'autre caisse
    const mx = tx + v.vx / sp, mz = tz + v.vz / sp, l = Math.hypot(mx, mz) || 1;
    tx = mx / l; tz = mz / l;
  }
  const dehors = voiture ? 0 : suite ? 0.01 : 0.02, k = s / Math.hypot(1, dehors);
  v.vx = (tx + nx * dehors) * k; v.vz = (tz + nz * dehors) * k;
  if (!suite) v.contactT = 0.3;
  if (dur > 0.1 || suite) {
    let cap = Math.atan2(-(tx + nx * 0.06), -(tz + nz * 0.06));
    if (petit || voiture) { // on passe à côté puis on garde sa route
      const base = v.rebond?.base ?? v.heading;
      cap = base + clamp(angle(cap - base), voiture ? -0.22 : -0.28, voiture ? 0.22 : 0.28);
      v.rebond = { cap, t: 0.35, base, cote: v.rebond?.cote ?? Math.sign(tx * -nz + tz * nx) };
    } else v.rebond = { cap: dur > 0.55 && !suite ? v.heading + angle(cap - v.heading) * 0.35 : cap, t: 0.5, cote: Math.sign(tx * -nz + tz * nx) || 1 };
  }
  v.speed = v.vx * fx + v.vz * fz;
  return -vn;
}

/** vitesse de pointe RÉELLE (m/s) : là où les gaz égalent l'air et le roulement de stepCar */
export const vitesseDePointe = (maxSpeed, acceleration) => {
  const a = acceleration * 1.16;
  return Math.sqrt((a - 0.55) / (a / maxSpeed ** 2 + 0.0035));
};
