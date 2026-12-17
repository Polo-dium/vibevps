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
// Commandes : fwd (-1..1, Z/S), steer (-1..1, D = droite), handbrake (Espace).
// Champs lus sur le véhicule (tous facultatifs) : maxSpeed, acceleration,
// maxReverse, grip, driftGrip, turn, bike.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function stepCar(v, dt, { fwd = 0, steer = 0, handbrake = false } = {}) {
  const bike = Boolean(v.bike);
  const assist = !bike && !!v.hillDrift;
  const maxF = v.maxSpeed ?? 38;
  // réglage « nerveux » (10/12/2026, retour de Polo : conduite pataude) :
  // reprises, volant et lacet plus vifs, pivot dès les basses vitesses
  const accel = (v.acceleration ?? 18) * 1.16;
  const maxR = v.maxReverse ?? 11;
  const grip = (v.grip ?? (bike ? 14 : 8.5)) * 1.12;
  const driftGrip = bike ? grip : (v.driftGrip ?? 1.5);
  const turn = (v.turn ?? (bike ? 1.9 : 2.1)) * 1.18;
  if (v.vx == null || !Number.isFinite(v.vx)) {
    // première image au volant : vitesse héritée de v.speed le long du cap
    v.vx = -Math.sin(v.heading) * (v.speed ?? 0);
    v.vz = -Math.cos(v.heading) * (v.speed ?? 0);
    v.yawRate = 0; v.steer = 0; v.drifting = false; v.driftCharge = 0;
  }
  const h = v.heading;
  const fx = -Math.sin(h), fz = -Math.cos(h); // avant
  const rx = Math.cos(h), rz = -Math.sin(h);  // droite
  let vF = v.vx * fx + v.vz * fz;
  let vR = v.vx * rx + v.vz * rz;

  // volant : progressif au clavier, retour plus rapide que l'aller
  const st = clamp(steer, -1, 1);
  v.steer += (st - v.steer) * (1 - Math.exp(-(st === 0 ? 13 : 10) * dt));

  // 2. moteur, freins, frottements
  let braking = false;
  if (fwd > 0) {
    if (vF < -0.6) { vF = Math.min(0, vF + 44 * dt); braking = true; }
    else vF += accel * fwd * Math.max(0, 1 - Math.max(0, vF / maxF) ** 3) * (v.drifting ? 0.85 : 1) * dt;
  } else if (fwd < 0) {
    if (vF > 0.6) { vF = Math.max(0, vF - 44 * dt); braking = true; }
    else vF = Math.max(-maxR, vF + accel * 0.6 * fwd * dt);
  }
  const drag = (0.55 + 0.008 * vF * vF) * dt; // roulement + air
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
    // « power slide » : plein gaz + plein braquage à bonne vitesse, tenus
    if (!v.drifting && fwd > 0.95 && Math.abs(v.steer) > (assist ? 0.55 : 0.85) && vF > (assist ? 9 : 0.62 * maxF)) {
      v.driftCharge += dt;
      if (v.driftCharge > (assist ? 0.15 : 0.55)) v.drifting = true;
    } else v.driftCharge = 0;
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

// Choc contre un obstacle de normale (nx, nz) : composante entrante annulée
// (petit rebond), frottement le long du mur, un peu de rotation si le choc
// est excentré. Renvoie la vitesse d'impact (m/s) pour le son et le score.
export function impactCar(v, nx, nz, { restitution = 0.22, offset = 0 } = {}) {
  const vn = v.vx * nx + v.vz * nz;
  if (vn >= 0) return 0;
  v.vx -= (1 + restitution) * vn * nx;
  v.vz -= (1 + restitution) * vn * nz;
  // frottement de tôle le long de la paroi
  const k = Math.max(0, 1 - 0.06 * Math.abs(vn));
  v.vx *= k; v.vz *= k;
  v.yawRate = (v.yawRate ?? 0) + clamp(offset * vn * 0.12, -2.5, 2.5);
  const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
  v.speed = v.vx * fx + v.vz * fz;
  return -vn;
}
