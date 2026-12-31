import { AVANT, appuyer, avancer, creerBond, enSuspens, planer, sauter } from './bond.js';
import { baseFov, bordFov, setLoupe } from './fov.js';
import * as THREE from 'three';
import { closestOn, touchesXZ, WALL_R } from './colShape.js';
import { state } from '../state.js';
import { spawnPoint } from '../world/layout.js';
import { stepCar, impactCar } from './carPhysics.js';
import { avancerCaisse } from './carCollide.js';
import { CAR_KINDS } from './enginCodes.js';
import { chargeG, creerPilote, majPilote } from './chargeG.js';
import { pasHelico } from './volHelico.js';
import * as VOL from './vol.js';

const MOVE_SPEED = 6.5; // sprint automatique (−35 % : 10 m/s était injouable, demande de Polo 13/11/2026)
const ACCEL = 12; // réactivité des déplacements (adoucie avec la vitesse)
const JUMP_SPEED = 8.0; // élan plus doux (−22 %), saut ≈ 1,9 m avec GRAVITY 17
const SLIDE_TIME = 0.62; // glissade à l'atterrissage quand on pousse encore
const GRAVITY = 17; // chute moins sèche (saut plus lent)
const EYE_HEIGHT = 1.62;
const HALF_W = 0.35; // demi-largeur du joueur
const HEIGHT = 1.75;
const STEP_UP = 0.55; // hauteur de marche franchissable automatiquement

import { IS_TOUCH, MOBILE, TACTILE } from './entree.js';
export { IS_TOUCH, MOBILE, TACTILE };

export function createControls(camera, domElement, colliders, terrain = null) {
  const sp = spawnPoint();
  const pos = new THREE.Vector3(sp.x, sp.y, sp.z); // position des pieds
  const vel = new THREE.Vector3();
  let yaw = sp.ry;
  let pitch = 0;
  let onGround = true;
  const keys = new Set();
  // Entrées tactiles (mobile)
  const touchMove = { fwd: 0, strafe: 0 };
  const pedals = { gas: 0, brake: 0 }; // pédales tactiles de la voiture
  // Avion : manche gauche = gaz/lacet, manche droit = tangage/roulis.
  // Les gaz sont une commande de variation : le régime reste là où on l'a
  // réglé lorsque le pouce revient au centre.
  const touchPlane = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
  let wantJump = false;
  const bond = creerBond(); let sautAvant = false; // sauts enchaînés
  let jumpTouchHeld = false;
  // Mode véhicule : quand il est défini, update() conduit au lieu de marcher
  // ({ heading, speed, onHorn, onCrash } — la position reste `pos`)
  let vehicle = null;
  let bodyHalf = HALF_W; // s'élargit au volant
  // Mode jetpack : vol libre, propulsion sur Espace
  let flying = false;
  let hover = false; // HOLD : maintien d'altitude (glissière tactile)
  let flyThrust = false; // poussée active cette frame (pour les particules)
  let touchThrust = false; // bouton de poussée tactile
  let touchHandbrake = false; // bouton SAUT tactile au volant = frein à main
  // Objets temporaires réutilisés par la physique de vol (zéro allocation
  // par frame, important sur mobile).
  const planeEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const planeDelta = new THREE.Quaternion();
  const planeForward = new THREE.Vector3(0, 0, -1);
  const planeUp = new THREE.Vector3(0, 1, 0);
  const planeDesired = new THREE.Vector3();
  const planeCamTarget = new THREE.Vector3();
  // Vue embarquée des avions : regard libre du pilote (offsets de « cou »
  // clampés, relatifs à la cellule) + repères réutilisés chaque frame.
  let lookYaw = 0, lookPitch = 0;
  const headEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const headQuat = new THREE.Quaternion();
  const orbite = { yaw: 0, pitch: 0, retour: false }; // caméra de poursuite de l'avion
  const seatOffset = new THREE.Vector3();
  // Vue « pilote au sol » : zoom auto fluide jusqu'à ×3 quand le modèle
  // s'éloigne. camera.zoom multiplie aussi l'écart angulaire à l'axe : les
  // bras et la radiocommande (enfants de la caméra) compensent par une
  // échelle transverse (1/zoom, 1/zoom, 1) — voir arms.js.
  let rcZoomOn = false;
  function clearRcZoom() {
    if (!rcZoomOn) return;
    rcZoomOn = false;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  }
  // Chute libre après un saut d'avion en plein vol : vraie gravité (9,81),
  // parachute dirigeable sur ESPACE — ou mort à l'impact si trop rapide.
  let skydive = false;
  let parachute = false;
  let onParachuteCb = null;
  let onFallDeathCb = null;
  // Glissade : déclenchée à l'atterrissage d'un vrai saut si on pousse
  // encore vers l'avant — élan bonus, caméra qui s'abaisse, cap verrouillé.
  let slide = 0;
  // SPRINT TACTIQUE AUTOMATIQUE (07/12/2026, demande de Polo — avant :
  // double impulsion) : pleine course droit devant au sol pendant TAC_ARM s
  // → ×1,28 pendant TAC_MAX secondes au plus, l'arme à la verticale dans une
  // main (weapon.js). La réserve se refait deux fois moins vite qu'elle ne se
  // vide, et REDEVIENT PLEINE à chaque saut et à chaque glissade (comme dans
  // MW). Coupé par le tir, la visée, le rechargement (state.tacBlock),
  // l'accroupi et la glissade ; repart tout seul ensuite.
  const TAC_MAX = 3.5, TAC_BOOST = 1.28, TAC_ARM = 0.2;
  let tac = false, tacCharge = TAC_MAX, fwdHeld = 0;
  // EN L'AIR, le cap des touches reste celui du décollage : tourner la
  // caméra pendant un saut ne dévie plus la trajectoire (demande de Polo).
  let airYaw = 0;
  // Annulation de glissade : nouvel appui sur glissade / accroupi (ou le
  // bouton BAS en tactile) — on se relève, l'accroupi ne reprend qu'au
  // relâchement de la touche. Tirer et viser NE l'annulent PAS.
  let crouchTouchWas = false, noCrouchUntilRelease = false;
  // SE PENCHER (07/12/2026) : à l'épaule, collé à un angle de mur, l'œil
  // sort de 38 cm du côté libre et la caméra s'incline (main.js `findPeek`
  // → setLean). −1 = à gauche, 1 = à droite. Relayé aux autres (`ln`).
  let leanTarget = 0, lean = 0;
  // PLONGEON (façon MW) : glissade / accroupi EN L'AIR pendant une course →
  // on plonge en avant, on touche le sol en glissade allongée
  let diving = false;
  const slideDir = new THREE.Vector3();
  let slideCrouch = 0; // abaissement de caméra lissé
  // ACCROUPI : Maj maintenue (ou bouton BAS en tactile). Corps plus bas
  // (on passe sous la ligne de tir derrière une glissière béton), marche
  // lente, tir plus précis (weapon.js). Enclenché en pleine course, il
  // lance une glissade.
  const CROUCH_H = 1.15, CROUCH_DROP = 0.62;
  let crouched = false, crouchTouch = false, crouchWas = false, crouchAmt = 0, slideWas = false;
  let bodyH = HEIGHT;
  let lastMantle = 0; // dernière escalade de rebord (ms)
  let airTime = 0;
  // Sensation de marche : balancement de tête calé sur les pas, amorti à
  // l'atterrissage, marches lissées (localStorage lyon_bob = '0' pour couper)
  let bobPhase = 0, bobAmt = 0, landDip = 0, eyeY = null;
  let bobOn = true;
  let waterGuard = null;
  // ÉCHELLES : volumes { x0, x1, z0, z1, y0, y1, nx, nz } (n = sens « vers
  // l'échelle », celui où l'on regarde pour grimper) — tour de guet du poste avancé
  let ladders = [];
  let onLadder = null;
  let rideFollow = null; // () => {x, y, z} pendant un trajet (setRideFollow)
  try { bobOn = localStorage.getItem('lyon_bob') !== '0'; } catch { /* stockage indisponible */ }

  // SOURIS LIBRE : certains navigateurs d'Android (Samsung Internet) ne savent pas capturer la souris. Le regard suit alors le
  // curseur, et continue de tourner quand il touche un bord ; Échap ou un panneau rend le curseur.
  let libre = false, cx = 0, cy = 0;
  const sourisLibre = (on) => { if (libre === on) return; libre = on; state.pointerLocked = on || document.pointerLockElement === domElement; document.body.classList.toggle('souris-libre', on); };
  const repli = () => { if (MOBILE && !IS_TOUCH && !state.overlayOpen && document.pointerLockElement !== domElement) sourisLibre(true); };
  if (TACTILE) {
    const rendre = document.exitPointerLock; document.exitPointerLock = function () { sourisLibre(false); return rendre?.call(document); };
    document.addEventListener('pointerlockerror', repli);
    addEventListener('keydown', (e) => { if (e.code === 'Escape') sourisLibre(false); }, true);
  }
  function borderLook(dt) { // appelé à chaque image
    if (!libre) return; if (state.overlayOpen || state.chatOpen || IS_TOUCH) { sourisLibre(false); return; }
    const m = Math.min(innerWidth, innerHeight) * 0.07, k = (v, max) => (v < m ? v / m - 1 : v > max - m ? 1 - (max - v) / m : 0);
    const x = k(cx, innerWidth), y = k(cy, innerHeight); if (x || y) addLook(x * 900 * dt, y * 420 * dt);
  }
  domElement.addEventListener('click', (e) => {
    if (IS_TOUCH || state.overlayOpen || state.pointerLocked) return; cx = e.clientX; cy = e.clientY;
    if (!domElement.requestPointerLock) return repli();
    try { domElement.requestPointerLock()?.catch?.(repli); } catch { repli(); } if (MOBILE) setTimeout(repli, 600);
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === domElement) sourisLibre(false);
    state.pointerLocked = libre || document.pointerLockElement === domElement;
  });
  document.addEventListener('mousemove', (e) => {
    if (libre) { const dx = e.clientX - cx, dy = e.clientY - cy; cx = e.clientX; cy = e.clientY; addLook(dx, dy); return; }
    if (!state.pointerLocked) return;
    addLook(e.movementX, e.movementY);
  });
  // event.code = touche physique : ZQSD sur AZERTY = WASD physique, les deux marchent.
  window.addEventListener('keydown', (e) => {
    if (state.overlayOpen) return;
    keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && vehicle?.plane) vehicle.trigger = true;
    if (e.button === 2 && vehicle?.plane) recentrerVue(); // clic droit : la vue revient à sa place
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0 && vehicle?.plane) vehicle.trigger = false;
  });

  let carLookAt = 0;
  function recentrerVue() {
    if (!vehicle) return;
    if (vehicle.plane && vehicle.thirdPerson) { orbite.yaw = Math.atan2(Math.sin(orbite.yaw), Math.cos(orbite.yaw)); orbite.retour = true; } else { lookYaw = 0; lookPitch = 0; }
  }
  function addLook(dx, dy) {
    if (vehicle?.regarder) { vehicle.regarder(dx, dy); return; } // (char : la tourelle suit le regard, chars.js)
    if (vehicle && !vehicle.plane && vehicle.thirdPerson) {
      // Poursuite : on tourne AUTOUR de la voiture ; la vue se replace seule en roulant
      lookYaw = Math.atan2(Math.sin(lookYaw - dx * 0.0032), Math.cos(lookYaw - dx * 0.0032));
      lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0026, -0.75, 0.3);
      if (dx || dy) carLookAt = performance.now();
      return;
    }
    if (vehicle && !vehicle.plane && !vehicle.thirdPerson) {
      // Au volant, vue intérieure : la souris tourne la TÊTE (relative à la
      // voiture) ; elle revient d'elle-même face à la route (voir carSeatCam)
      lookYaw = THREE.MathUtils.clamp(lookYaw - dx * 0.0023, -2.3, 2.3);
      lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0023, -0.7, 0.6);
      if (dx || dy) carLookAt = performance.now();
      return;
    }
    if (vehicle?.plane) {
      // En vue embarquée, la souris tourne la TÊTE du pilote dans le cockpit
      // (limites d'un cou humain) ; dans les autres vues elle ne fait rien.
      const cockpitView = vehicle.remoteControl
        ? vehicle.camMode === 'fpv'
        : !vehicle.thirdPerson;
      if (cockpitView) {
        lookYaw = THREE.MathUtils.clamp(lookYaw - dx * 0.0023, -2.7, 2.7);
        lookPitch = THREE.MathUtils.clamp(lookPitch - dy * 0.0023, -1.05, 1.2);
      } else if (vehicle.thirdPerson) {
        // poursuite : on tourne autour de l'avion, la place choisie reste (recentrer : double appui)
        orbite.yaw -= dx * 0.0032; orbite.pitch = THREE.MathUtils.clamp(orbite.pitch - dy * 0.0026, -1.3, 1.1);
        orbite.retour = false;
      }
      return;
    }
    // aimFriction < 1 quand le réticule frôle une cible (voir weapon.js)
    if (dx || dy) state.lookAt = performance.now(); // (aide à la visée « rotation »)
    const k = 0.0023 * (state.aimFriction ?? 1) * (state.lookScale ?? 1); // (jumelles : plus lent)
    yaw -= dx * k;
    pitch -= dy * k;
    pitch = Math.max(state.pitchMin ?? (-Math.PI / 2 + 0.01), Math.min(Math.PI / 2 - 0.01, pitch));
  }

  function inputActive() {
    return !state.overlayOpen && (IS_TOUCH || state.pointerLocked || state.gamepadActive);
  }

  // Liste de colliders proches, rafraîchie à chaque frame (grille spatiale)
  let activeColliders = colliders;

  // Boîte droite, puis VRAIE forme au sol si le collider la porte (seg,
  // obb, poly : voir colShape.js) — un mur en biais ne déborde plus d'un
  // mètre et demi sur le trottoir (« murs invisibles », 11/12/2026)
  function overlaps(box) {
    return pos.y + bodyH > box.minY && pos.y < box.maxY && touchesXZ(box, pos.x, pos.z, bodyHalf);
  }
  // Assez de place pour se relever ? (rien entre la tête accroupie et debout)
  function canStandUp() {
    for (const box of activeColliders) {
      if (pos.y + HEIGHT > box.minY && pos.y + CROUCH_H < box.maxY &&
        touchesXZ(box, pos.x, pos.z, bodyHalf)) return false;
    }
    return true;
  }

  // ce qui arrête les pas sans être une boîte : lit des fleuves, falaises
  // (`waterGuard(x, z, y des pieds)` ; `.paroi` = vaut aussi en l'air)
  function garder(dt) {
    if (waterGuard(pos.x, pos.z, pos.y)) return;
    const ax = Math.sign(vel.x) * 0.35, az = Math.sign(vel.z) * 0.35;
    if (vel.x && waterGuard(pos.x + vel.x * dt + ax, pos.z, pos.y)) vel.x = 0;
    if (vel.z && waterGuard(pos.x + vel.x * dt, pos.z + vel.z * dt + az, pos.y)) vel.z = 0;
  }

  function resolveAxis(axis, delta) {
    if (delta === 0) return;
    pos[axis] += delta;
    const inCar = vehicle && !vehicle.plane;
    for (const box of activeColliders) {
      // en voiture, seuls les rebords bas (trottoirs…) se montent : les murs
      // et voitures garées sont l'affaire de moveCar (formes réelles) — leur
      // boîte droite, plus large qu'eux, ne doit jamais devenir un « sol »
      if (inCar && axis === 'y' && box.maxY > pos.y - delta + 0.6) continue;
      if (!overlaps(box)) continue;
      // on ne se pose que sur ce dont on vient d'AU-DESSUS : un contact au
      // cheveu près avec un mur (arrondi) nous posait sur son toit
      if (axis === 'y' && delta < 0 && (box.seg || box.obb) && box.maxY > pos.y - delta + STEP_UP) continue;
      if (axis === 'y') {
        if (delta < 0) {
          pos.y = box.maxY;
          vel.y = 0;
          onGround = true;
        } else {
          pos.y = box.minY - bodyH;
          vel.y = 0;
        }
      } else {
        // Petite marche : on monte automatiquement dessus
        const stepH = box.noClimb ? -1 : box.maxY - pos.y; // (béton de la démolition : jamais une marche)
        if (stepH > 0 && stepH <= STEP_UP && canStandAt(pos.x, box.maxY, pos.z, box)) {
          pos.y = box.maxY;
          onGround = true;
          continue;
        }
        // ESCALADE : en l'air contre un rebord à portée de main (jusqu'à
        // 1,3 m au-dessus des pieds), on se hisse — un second élan juste
        // suffisant pour passer le bord. Sauter contre un conteneur en
        // poussant vers lui suffit donc à grimper dessus.
        if (!onGround && !vehicle && !flying && stepH > STEP_UP && stepH <= 1.3 && vel.y > -7 &&
            performance.now() - lastMantle > 450 && canStandAt(pos.x, box.maxY + 0.02, pos.z, box)) {
          vel.y = Math.max(vel.y, Math.sqrt(2 * GRAVITY * (stepH + 0.3)));
          lastMantle = performance.now();
        }
        // plateforme de toit (poly) : jamais un mur, les façades s'en chargent
        if (box.poly) continue;
        // tronçon de façade / voiture tournée : sortie le long de la normale
        // de la vraie forme (on glisse le long d'un mur en biais)
        if (box.seg || box.obb) {
          const [px, pz, extra] = closestOn(box, pos.x, pos.z);
          const nx = pos.x - px, nz = pos.z - pz, d = Math.hypot(nx, nz), lim = bodyHalf + extra;
          if (d > 1e-4) {
            pos.x += (nx / d) * (lim - d);
            pos.z += (nz / d) * (lim - d);
            if (vehicle) hitWall = true;
            continue;
          }
          // centre DANS la forme (grand pas à 20 images/s en plein sprint) :
          // on ressort par la face d'où l'on vient. La boîte droite, plus bas,
          // éjectait à travers le mur.
          pos[axis] -= delta;
          const [qx, qz] = closestOn(box, pos.x, pos.z), ax = pos.x - qx, az = pos.z - qz, l = Math.hypot(ax, az);
          if (l > 1e-4) {
            pos[axis] += delta;
            const k = lim - ((pos.x - qx) * ax + (pos.z - qz) * az) / l;
            pos.x += (ax / l) * k; pos.z += (az / l) * k;
          }
          if (vehicle) hitWall = true;
          continue;
        }
        const half = bodyHalf;
        if (axis === 'x') {
          pos.x = delta > 0 ? box.minX - half : box.maxX + half;
        } else {
          pos.z = delta > 0 ? box.minZ - half : box.maxZ + half;
        }
        if (vehicle) hitWall = true;
      }
    }
  }

  function canStandAt(x, y, z, ignore) {
    for (const box of activeColliders) {
      if (box === ignore) continue;
      if (y + HEIGHT > box.minY && y < box.maxY && touchesXZ(box, x, z, bodyHalf)) return false;
    }
    return true;
  }

  // Collision latérale du véhicule pendant la frame en cours
  let hitWall = false;

  // CARROSSERIE contre le décor (voitures, Vélo'v) : trois CERCLES alignés
  // sur l'axe de la caisse (avant, milieu, arrière) — insensibles au cap,
  // contrairement aux carrés d'avant qui débordaient de 37 cm dans les rues
  // en biais. Et contre la VRAIE forme de l'obstacle quand elle est connue :
  // `seg` (tronçon de façade, cityReal.js : la boîte droite d'un mur en biais
  // dépassait d'un mètre et plus devant la façade), `obb` (voiture garée
  // tournée : [cx, cz, cap, demi-longueur, demi-largeur]) ; sinon la boîte.
  // Pas sous-découpés (≤ 35 cm), sortie le long de la normale, la vitesse
  // perd sa composante entrante (impactCar : rebond, frottement, rotation si
  // le choc est décentré). Les bordures basses (< 35 cm) ne bloquent pas : la
  // résolution verticale fait monter dessus.
  let crashCd = 0;
  let heurts = null; // voitures qu'on tape (world/heurts.js)
  let casse = null; // { casser, proches, pousser } (world/casse.js)
  // WALL_R, closestOn : forme réelle des obstacles (colShape.js)
  function moveCar(v, dt) {
    const guard = waterGuard && !waterGuard(pos.x, pos.z, pos.y) ? (x, z) => waterGuard(x, z, pos.y) : null;
    const allure = Math.hypot(v.vx, v.vz), libres = v.ecraser ? activeColliders.filter((b) => !(b.car && v.ecraser(b))) : activeColliders;
    const { impact, touche, voiture } = avancerCaisse(v, dt, pos, casse || heurts ? [...libres, ...(casse?.proches(pos) ?? []), ...(heurts?.proches(pos) ?? [])] : libres, guard, undefined, v.char && casse ? (b, w, p) => 0.2 * casse.casser(b, { ...w, vx: w.vx * 2.5, vz: w.vz * 2.5 }, p) : casse?.casser, heurts?.heurter); // (un char couche arbres et mobilier sans presque ralentir)
    casse?.pousser(v, pos);
    if (touche) hitWall = true;
    // filet : jamais dans le lit du fleuve en voiture — on revient au dernier point sec
    if (waterGuard && !waterGuard(pos.x, pos.z, pos.y)) v.sec = [pos.x, pos.z];
    else if (waterGuard && v.sec) { [pos.x, pos.z] = v.sec; v.vx *= -0.1; v.vz *= -0.1; }
    crashCd -= dt;
    if (impact > 3.5 && crashCd <= 0) {
      crashCd = 0.3;
      v.onCrash?.(impact, { voiture, frole: impact < 0.32 * allure });
    }
    v.impact = Math.max(v.impact ?? 0, impact);
  }

  // VUE INTÉRIEURE (H, ou d'office en décapotable / Vélo'v) : œil du
  // conducteur (siège de gauche, `v.eye` donné par le modèle), la tête suit
  // la voiture, prend un peu de son roulis et REGARDE DANS LA GLISSE — en
  // drift on voit où l'on va, pas le capot — puis revient face à la route
  // quand la glisse retombe. La souris tourne la tête (lookYaw / lookPitch),
  // qui se recentre seule 1,2 s après le dernier mouvement.
  const NEAR0 = camera.near, SEAT_NEAR = 0.03;
  const seatEu = new THREE.Euler(), seatV = new THREE.Vector3();
  // joystick, stick : fin près du centre, franc au bout (le clavier donne ±1)
  const volant = (s) => Math.sign(s) * Math.min(1, Math.abs(s)) ** 1.4;
  function carSeatCam(v, dt) {
    camera.up.set(0, 1, 0);
    const e = v.rig?.oeil ?? v.eye ?? (v.bike ? { x: 0, y: 1.55, z: 0.1 } : { x: -0.38, y: 1.24, z: 0 });
    // œil dans le repère de la caisse, penchée sur la pente (driveFx.js)
    seatEu.set(v.slopePitch ?? 0, v.heading, v.slopeRoll ?? 0, 'YXZ');
    seatV.set(e.x, e.y, e.z).applyEuler(seatEu);
    camera.position.set(pos.x + seatV.x, pos.y + seatV.y + (v.levee ?? 0), pos.z + seatV.z);
    const spd = Math.hypot(v.vx ?? 0, v.vz ?? 0);
    const slip = v.speed >= 0 && spd > 3 ? (v.slip ?? 0) : 0;
    const want = THREE.MathUtils.clamp(slip * (v.drifting ? 0.85 : 0.45), -1.1, 1.1);
    v.lookSlip = (v.lookSlip ?? 0) + (want - (v.lookSlip ?? 0)) * (1 - Math.exp(-(Math.abs(want) > Math.abs(v.lookSlip ?? 0) ? 7 : 3) * dt));
    if (performance.now() - carLookAt > 1200) {
      const k = 1 - Math.exp(-2.5 * dt);
      lookYaw -= lookYaw * k;
      lookPitch -= lookPitch * k;
    }
    const roll = (v.rig?.sway.rotation.z ?? 0) * 0.6 + (v.slopeRoll ?? 0) * (v.moto ? 0.38 : 1); // (à moto, la tête reste à demi droite)
    camera.rotation.order = 'YXZ';
    camera.rotation.set(lookPitch - (v.rig?.plongee ?? (v.moto ? 0.17 : 0.05)) + (v.slopePitch ?? 0), v.heading + lookYaw - v.lookSlip + (v.speed > 0 ? v.camVire = (v.camVire ?? 0) + (THREE.MathUtils.clamp((v.yawRate ?? 0) * 0.12, -0.16, 0.16) * (v.drifting ? 0 : 1) - (v.camVire ?? 0)) * (1 - Math.exp(-5 * dt)) : 0), roll);
    if (v._fov0 == null) v._fov0 = baseFov();
    // champ élargi de 6° (on voit tout le pare-brise) ; plan proche ramené à
    // 3 cm : à 10 cm il coupait le pavillon, et l'on voyait le ciel au-dessus
    const fov = (bordFov() ?? v._fov0 + 6) + (bordFov() > 125 ? 0 : Math.min(5, spd * 0.15));
    if (Math.abs(camera.fov - fov) > 0.05 || camera.near !== SEAT_NEAR) {
      camera.fov = fov; camera.near = SEAT_NEAR; camera.updateProjectionMatrix();
    }
  }

  // Caméra de poursuite : derrière la voiture, un peu tournée vers la
  // trajectoire en glisse (on voit où l'on va), recul et champ qui
  // s'ouvrent avec la vitesse, secousse au choc, et jamais dans un mur
  // (rabattue devant le premier obstacle entre la voiture et elle).
  function chaseCam(v, dt) {
    camera.up.set(0, 1, 0);
    const spd = Math.hypot(v.vx ?? 0, v.vz ?? 0);
    // (glisse > 0 = la voiture part à DROITE de son nez : trajectoire au cap − glisse)
    // Rapprocher la caméra sans toucher aux dimensions ni aux collisions.
    const framing = v.hillDrift ? 1 : v.drifting ? 0.65 : 0;
    v.driftFrame = (v.driftFrame ?? 0) + (framing-(v.driftFrame ?? 0))*(1-Math.exp(-4*dt));
    const zoom = v.driftFrame;
    // elle devance un peu le virage (sinon elle traînait derrière le nez)…
    const vire = v.speed > 1 && !v.drifting ? THREE.MathUtils.clamp((v.yawRate ?? 0) * 0.17, -0.3, 0.3) : 0;
    v.camVire = (v.camVire ?? 0) + (vire - (v.camVire ?? 0)) * (1 - Math.exp(-5 * dt));
    const target = v.heading + v.camVire - (v.speed >= 0 ? (v.slip ?? 0) * (0.5+0.22*zoom) : 0);
    if (v.camYaw == null) v.camYaw = target;
    let d = target - v.camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    v.camYaw += d * (1 - Math.exp(-5.5 * dt));
    // …la voiture s'échappe quand on accélère et revient sur nous au freinage
    const acc = dt > 0 ? THREE.MathUtils.clamp((spd - (v.camSpd ?? spd)) / dt, -30, 25) : 0;
    v.camSpd = spd;
    v.camAcc = (v.camAcc ?? 0) + (acc * 0.034 - (v.camAcc ?? 0)) * (1 - Math.exp(-4 * dt));
    if (performance.now() - carLookAt > 1300 && spd > 2) {
      const k = 1 - Math.exp(-3 * dt);
      lookYaw -= lookYaw * k; lookPitch -= lookPitch * k;
    }
    let dist = (v.camBack ?? 5.8) + Math.min(1.1, spd * 0.035) + v.camAcc - zoom*1.05;
    // la pente : la caméra descend avec la route derrière et regarde où elle monte
    const pente = v.slopePitch ?? 0;
    const up = (v.camUp ?? 2.1) - lookPitch * 3.4 - Math.tan(pente * Math.cos(lookYaw)) * dist * 0.55;
    const cy = v.camYaw + lookYaw, sx = Math.sin(cy), sz = Math.cos(cy);
    // hauteur lissée : les cahots de la chaussée ne secouent plus toute l'image
    if (v.camY == null || Math.abs(v.camY - pos.y) > 1.2) v.camY = pos.y;
    v.camY += (pos.y - v.camY) * (1 - Math.exp(-(9 + spd * 0.25) * dt));
    for (let t = 1.6; t <= dist; t += 0.5) {
      const x = pos.x + sx * t, z = pos.z + sz * t, y = pos.y + up * (t / dist);
      const inside = (colliders.nearby?.(x, z, 0.5) ?? []).some((b) =>
        !b.car && !b.poly && y > b.minY && y < b.maxY + 0.3 && touchesXZ(b, x, z, 0.3));
      if (inside) { dist = Math.max(1.6, t - 0.6); break; }
    }
    v.shake = Math.max((v.shake ?? 0) * Math.exp(-7 * dt), Math.min(0.35, (v.impact ?? 0) * 0.018));
    v.impact = 0;
    const tt = performance.now() * 0.05;
    const jx = Math.sin(tt * 1.7) * v.shake, jy = Math.sin(tt * 2.3 + 1) * v.shake * 0.6;
    const px = pos.x + sx * dist, pz = pos.z + sz * dist, solCam = terrain ? terrain(px, pz, pos.y) : pos.y;
    let py = v.camY + up * Math.min(1, dist / 5) + 0.4;
    if (Math.abs(solCam - pos.y) < 4) py = Math.max(py, solCam + 0.55); // jamais sous la chaussée
    camera.position.set(px + jx, py + jy, pz);
    camera.rotation.order = 'YXZ';
    camera.lookAt(pos.x - sx * 3.5, v.camY + 1.0 + Math.sin(pente * Math.cos(lookYaw)) * 3.5, pos.z - sz * 3.5);
    if (v.lean) camera.rotation.z += v.lean * 0.16; // (moto couchée : l'horizon suit un peu)
    if (v._fov0 == null) v._fov0 = baseFov();
    if (camera.near !== NEAR0) { camera.near = NEAR0; camera.updateProjectionMatrix(); }
    const fov = v._fov0 + Math.min(11, spd * spd * 0.009) - zoom*4; // (la vitesse se voit)
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  function update(dt) {
    borderLook(dt);
    // Transporté (ficelle…) : la position vient du véhicule À CET INSTANT,
    // ni gravité, ni collisions, ni lissage de l'œil — sinon la caméra
    // traînait une image derrière la cabine et tressautait
    if (rideFollow && !vehicle) {
      const p = rideFollow(dt);
      if (p) {
        pos.set(p.x, p.y, p.z);
        vel.set(0, 0, 0);
        onGround = true;
        airTime = 0;
        eyeY = pos.y + (p.eye ?? EYE_HEIGHT); // assis sur un banc : œil plus bas
        camera.position.set(pos.x, eyeY, pos.z);
        camera.rotation.order = 'YXZ';
        // figures à ski (glisse.js) : salto (tangage ajouté), vrille, roulis
        camera.rotation.set(pitch + (p.pitch ?? 0), yaw + (p.yawAdd ?? 0), p.roll ?? 0);
        wantJump = false;
        return;
      }
    }
    const active = inputActive();
    if (colliders.nearby) {
      activeColliders = colliders.nearby(pos.x, pos.z, vehicle && !vehicle.plane ? 6.5 : 4);
    }

    // Direction souhaitée dans le plan horizontal
    let fwd = 0, strafe = 0;
    if (active) {
      if (keys.has('KeyW') || (!vehicle?.plane && keys.has('ArrowUp'))) fwd += 1;
      if (keys.has('KeyS') || (!vehicle?.plane && keys.has('ArrowDown'))) fwd -= 1;
      if (keys.has('KeyD') || (!vehicle?.plane && keys.has('ArrowRight'))) strafe += 1;
      if (keys.has('KeyA') || (!vehicle?.plane && keys.has('ArrowLeft'))) strafe -= 1;
      fwd += touchMove.fwd;
      strafe += touchMove.strafe;
      if (vehicle && !vehicle.plane) fwd += pedals.gas - pedals.brake;
    }

    if (vehicle) {
      const v = vehicle;
      // Un modèle radiocommandé possède sa propre position/vitesse : le corps
      // du joueur reste au sol pendant que la caméra et la physique suivent
      // l'appareil. Les véhicules classiques continuent d'utiliser pos/vel.
      const craftPos = v.remoteControl ? v.position : pos;
      const craftVel = v.remoteControl ? v.velocity : vel;
      // Le terrain peut être NÉGATIF (lit des fleuves en contrebas)
      const gLevel = terrain ? terrain(craftPos.x, craftPos.z) : 0;

      if (v.plane) {
        // --- Avion 4 axes -------------------------------------------------
        // W/S ou manche gauche vertical : régime moteur persistant.
        // A/D ou manche gauche horizontal : lacet.
        // Flèches / manche droit : tangage et roulis continus, donc loopings
        // et tonneaux complets au lieu d'une simple montée artificielle.
        const clampInput = (n) => THREE.MathUtils.clamp(n, -1, 1);
        const lucide = active && !(v.pilote?.evanoui > 0); // (voile noir : les mains lâchent tout, chargeG.js)
        const mal = v.mal ?? 0, tMal = mal && performance.now() / 1000; // appareil touché (world/degats.js) : commandes molles, il se dandine
        const throttleCmd = lucide ? clampInput(fwd + touchPlane.throttle) : 0;
        const yawCmd = lucide ? clampInput(strafe + touchPlane.yaw) : 0;
        const pitchKeys = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
        const rollKeys = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
        const pitchCmd = (lucide ? clampInput(pitchKeys + touchPlane.pitch) : 0) * (1 - 0.35 * mal) + (mal && mal * 0.13 * Math.sin(tMal * 2.3));
        const rollCmd = (lucide ? clampInput(rollKeys + touchPlane.roll) : 0) * (1 - 0.35 * mal) + (mal && mal * 0.17 * Math.sin(tMal * 1.7 + 1));
        v.auSol = craftPos.y - gLevel < 0.35 && craftVel.length() < 2; // (posé et arrêté : il se répare)

        if (v.helico) { // hélicoptère : player/volHelico.js
          v.cmd = { collectif: throttleCmd * (1 - 0.4 * mal) - 0.1 * mal, lacet: yawCmd, tangage: pitchCmd, roulis: rollCmd };
          if (!v.q || Math.abs(v.orientation.x * v.q[0] + v.orientation.y * v.q[1] + v.orientation.z * v.q[2] + v.orientation.w * v.q[3]) < 1 - 1e-10) { v.q = v.orientation.lengthSq() > 0.5 ? v.orientation.toArray() : null; v.cap = undefined; } // (posé ailleurs : départ, autre monde)
          const enAir = craftPos.y - gLevel > 0.16; planeDesired.set(0, 2.3, 0).applyQuaternion(v.orientation);
          pasHelico(v, craftVel, v.cmd, dt, craftPos.y - gLevel);
          v.orientation.fromArray(v.q);
          if (enAir) { craftPos.add(planeDesired); craftPos.sub(planeDesired.set(0, 2.3, 0).applyQuaternion(v.orientation)); if (craftPos.y < gLevel) craftPos.y = gLevel; } // (il tourne autour de son centre, pas de ses roues)
          // vue de dos : la caméra garde l'horizon et le cap — un looping ou un tonneau se regarde, il ne se subit pas
          const cal = 1 - (v.voltige ?? 0); v.camT = (v.camT ?? 0) + ((v.pitch * 0.25 * cal) - (v.camT ?? 0)) * Math.min(1, dt * 6); v.camR = (v.camR ?? 0) + ((Math.abs(v.roll) < 1.4 ? v.roll : 0) * 0.35 * cal - (v.camR ?? 0)) * Math.min(1, dt * 6);
          (v.camQuat ??= new THREE.Quaternion()).setFromEuler(planeEuler.set(v.camT, v.cap, v.camR, 'YXZ'));
          if (v.figure) v.onFigure?.(v.figure);
          const Q = v.thirdPerson ? v.camQuat : v.orientation; planeForward.set(0, 0, -1).applyQuaternion(Q); planeUp.set(0, 1, 0).applyQuaternion(Q);
        } else {
        // PATROUILLE : le pilote automatique tient l'avion (world/escorte.js)
        const guide = v.guide && craftPos.y - gLevel > 0.5 && v.guide(dt, craftPos, v, craftVel, { tangage: pitchCmd, roulis: rollCmd, lacet: yawCmd }, lucide);
        if (guide) {
          planeEuler.setFromQuaternion(v.orientation, 'YXZ'); v.pitch = planeEuler.x; v.heading = planeEuler.y; v.roll = planeEuler.z;
          v.pitchRate = v.rollRate = v.yawRate = 0; planeForward.set(0, 0, -1).applyQuaternion(v.orientation).normalize(); planeUp.set(0, 1, 0).applyQuaternion(v.orientation).normalize();
          if (v.pilote) majPilote(v.pilote, dt, 1);
        } else {
        v.throttle = THREE.MathUtils.clamp((v.throttle ?? 0) + throttleCmd * 0.48 * dt, 0, 1);
        const hSol = craftPos.y - gLevel, maxSpeed = v.jet ? VOL.pointe(hSol) : v.maxSpeed ?? 68;
        const targetSpeed = (v.jet ? VOL.visee(v.throttle, hSol) : v.throttle * maxSpeed) * (1 - 0.3 * mal);
        const speedResponse = targetSpeed > v.speed ? (v.acceleration ?? 0.72) : 0.42;
        let gain = (targetSpeed - v.speed) * (1 - Math.exp(-speedResponse * dt));
        if (v.jet && gain > 0) gain = Math.min(gain, VOL.poussee(v.speed, v.throttle) * dt);
        v.speed = THREE.MathUtils.clamp(v.speed + gain, 0, maxSpeed * 1.06);
        const tenue = v.jet ? VOL.autorite(v.speed) : 1; // (charge bornée au-delà de 790 km/h)

        const grounded = craftPos.y <= gLevel + 0.16;
        const authority = THREE.MathUtils.clamp(v.speed / (v.controlSpeed ?? 18), 0.12, 1);
        const rateResponse = 1 - Math.exp(-5.5 * dt);
        v.pitchRate = (v.pitchRate ?? 0) +
          (pitchCmd * 1.5 * authority * tenue - (v.pitchRate ?? 0)) * rateResponse;
        // Manche à droite = aile droite qui descend, donc rotation Z négative.
        v.rollRate = (v.rollRate ?? 0) +
          (-rollCmd * 2.45 * authority - (v.rollRate ?? 0)) * rateResponse;
        v.yawRate = (v.yawRate ?? 0) +
          (-yawCmd * 0.95 * authority * tenue - (v.yawRate ?? 0)) * rateResponse;
        if (grounded) {
          // Sur la piste, le train impose encore un repère horizontal.
          v.pitch = (v.pitch ?? 0) + v.pitchRate * dt;
          v.roll = (v.roll ?? 0) + v.rollRate * dt;
          v.heading += v.yawRate * dt;
          v.roll *= Math.exp(-7 * dt);
          const takeoffSpeed = v.takeoffSpeed ?? 15;
          v.pitch = THREE.MathUtils.clamp(
            v.pitch, -0.08, v.speed > takeoffSpeed ? (v.groundPitchMax ?? 0.36) : 0.12
          );
          planeEuler.set(v.pitch, v.heading, v.roll, 'YXZ');
          v.orientation.setFromEuler(planeEuler);
        } else {
          // En vol, les trois rotations sont appliquées dans le REPÈRE LOCAL
          // de la cellule. Ainsi, après un roulis de 90°, tirer le manche
          // courbe la trajectoire horizontalement au lieu de monter sur un
          // axe fixe du monde. Le quaternion reste la source de vérité.
          planeEuler.set(
            v.pitchRate * dt,
            v.yawRate * dt,
            v.rollRate * dt,
            'YXZ'
          );
          planeDelta.setFromEuler(planeEuler);
          v.orientation.multiply(planeDelta).normalize();

          // Angles dérivés uniquement pour le réseau, l'interface et le
          // stationnement ; ils ne pilotent plus l'orientation en vol.
          planeEuler.setFromQuaternion(v.orientation, 'YXZ');
          v.pitch = planeEuler.x;
          v.heading = planeEuler.y;
          v.roll = planeEuler.z;
        }
        if (Math.abs(v.heading) > Math.PI * 2) v.heading %= Math.PI * 2;

        planeForward.set(0, 0, -1).applyQuaternion(v.orientation).normalize();
        planeUp.set(0, 1, 0).applyQuaternion(v.orientation).normalize();
        // Rafale : ce que le pilote encaisse
        if (v.pilote) majPilote(v.pilote, dt, grounded ? 1 : chargeG(planeUp.y, v.pitchRate, v.speed));

        const airflow = THREE.MathUtils.clamp(
          (v.speed - (v.stallSpeed ?? 10)) / (v.liftRange ?? 20), 0, 1
        );
        planeDesired.copy(planeForward).multiplyScalar(v.speed);
        // L'inertie augmente en vol ; au sol l'avion colle encore à la piste.
        const velocityResponse = grounded ? 8 : (v.velocityResponse ?? 1.7) + airflow * 1.8;
        craftVel.lerp(planeDesired, 1 - Math.exp(-velocityResponse * dt));
        if (!grounded) {
          // Sous la vitesse de portance, le nez reste contrôlable mais la
          // cellule s'enfonce franchement : vrai risque de décrochage.
          // À vitesse de portance, la trajectoire suit vraiment le nez sans
          // descente verticale artificielle. La chute revient au décrochage.
          craftVel.y -= (1 - airflow) * 14 * dt;
        } else if (craftVel.y < 0) {
          craftVel.y = 0;
        }
        }
        }
        wantJump = false;
      } else {
        // --- Voiture / Vélo'v : Z/S gaz et frein, Q/D volant, ESPACE frein à
        // main (dérapage ; simple frein sur un Vélo'v), K klaxon. Physique à
        // vitesse vectorielle et glisse : player/carPhysics.js
        const handbrake = active && (keys.has('Space') || touchHandbrake);
        (v.conduire ?? stepCar)(v, dt, { fwd: active ? Math.max(-1, Math.min(1, fwd)) : 0, steer: active ? volant(strafe) : 0, handbrake });
        if (active && keys.has('KeyK')) {
          if (!v._hornAt || performance.now() - v._hornAt > 350) {
            v._hornAt = performance.now();
            v.onHorn?.();
          }
        }
        wantJump = false;
        vel.y -= GRAVITY * dt;
      }

      if (!v.plane) {
        vel.x = v.vx;
        vel.z = v.vz;
      }

      onGround = false;
      hitWall = false;
      if (v.plane && v.remoteControl) {
        const ox = craftPos.x, oy = craftPos.y, oz = craftPos.z;
        craftPos.addScaledVector(craftVel, dt);
        const nextGround = terrain ? terrain(craftPos.x, craftPos.z) : 0;
        if (craftPos.y <= nextGround) {
          craftPos.y = nextGround;
          craftVel.y = Math.max(0, craftVel.y);
          onGround = true;
        }
        const ceiling = v.ceiling ?? 180;
        if (craftPos.y > ceiling) {
          craftPos.y = ceiling;
          craftVel.y = Math.min(craftVel.y, 0);
        }
        // Petite sphère de collision adaptée au modèle d'un mètre : elle peut
        // passer dans les rues, mais rebondit encore sur façades et obstacles.
        const r = v.collisionRadius ?? 0.38;
        for (const b of colliders.nearby?.(craftPos.x, craftPos.z, 2) ?? colliders) {
          if (craftPos.x + r > b.minX && craftPos.x - r < b.maxX &&
              craftPos.y + r > b.minY && craftPos.y - r < b.maxY &&
              craftPos.z + r > b.minZ && craftPos.z - r < b.maxZ) {
            hitWall = true;
            break;
          }
        }
        if (hitWall) {
          craftPos.set(ox, oy, oz);
          craftVel.multiplyScalar(0.08);
          v.speed *= 0.12;
          v.throttle *= 0.35;
          const now = performance.now();
          if (!v._lastCrashAt || now - v._lastCrashAt > 450) {
            v._lastCrashAt = now;
            v.onCrash?.();
          }
        }
      } else {
        // avion : la course de l'image en plusieurs pas près du sol (à Mach 1 on sauterait un immeuble)
        const nPas = v.plane && pos.y - gLevel < 320 ? VOL.pas(vel.length() * dt) : 1, dtP = dt / nPas;
        for (let k = 1; k < nPas && !hitWall; k++) {
          activeColliders = colliders.nearby ? colliders.nearby(pos.x, pos.z, 4) : colliders;
          resolveAxis('y', vel.y * dtP); const g = terrain ? terrain(pos.x, pos.z) : 0; if (pos.y <= g) { pos.y = g; vel.y = 0; onGround = true; }
          resolveAxis('x', vel.x * dtP); resolveAxis('z', vel.z * dtP);
        }
        if (nPas > 1) activeColliders = colliders.nearby ? colliders.nearby(pos.x, pos.z, 4) : colliders;
        resolveAxis('y', vel.y * dtP);
        if (pos.y <= gLevel || (state.plancher < 0 && pos.y - gLevel < 0.5)) { pos.y = gLevel; vel.y = 0; onGround = true; }
        const ceiling = v.ceiling ?? 520;
        if (v.plane && pos.y > ceiling) { pos.y = ceiling; vel.y = Math.min(vel.y, 0); }
        if (v.plane) {
          resolveAxis('x', vel.x * dtP);
          resolveAxis('z', vel.z * dtP);
          if (hitWall && Math.abs(v.speed) > 2.5) {
            v.speed *= 0.15; // rebond de tôle
            v.onCrash?.();
          } else if (hitWall) {
            v.speed = 0;
          }
        } else {
          moveCar(v, dt);
        }
      }

      if (v.plane) { // vu de derrière, en altitude : le plan proche recule, le lointain ne papillote plus (couronne.js)
        const haut = !v.remoteControl && pos.y - gLevel > 150, nv = !haut ? NEAR0 : v.thirdPerson ? 3 : 1; setLoupe(haut && !v.thirdPerson ? 10 : 1, v.groupe, !v.thirdPerson && !v.remoteControl);
        const cf = v.thirdPerson || v.remoteControl ? baseFov() : bordFov() ?? baseFov();
        if (camera.near !== nv || Math.abs(camera.fov - cf) > 0.01) { camera.near = nv; camera.fov = cf; camera.updateProjectionMatrix(); }
      }
      v.poser?.(dt, pos); // (moto : machine, pilote et œil posés au même instant)
      const viewPos = v.remoteControl ? v.position : pos;
      if (v.cadrer) { clearRcZoom(); v.cadrer(dt, camera, pos); return; }
      if (v.remoteControl && (v.camMode ?? 'sol') === 'sol') {
        // Vue d'aéromodélisme : la caméra reste dans les yeux du joueur
        // resté au sol avec la radiocommande, et suit le modèle du regard.
        // Le zoom accompagne en douceur l'éloignement du modèle.
        camera.up.set(0, 1, 0);
        camera.position.set(pos.x, pos.y + EYE_HEIGHT, pos.z);
        const dist = camera.position.distanceTo(viewPos);
        const targetZoom = THREE.MathUtils.clamp(dist / 40, 1, 3);
        camera.zoom += (targetZoom - camera.zoom) * (1 - Math.exp(-2.5 * dt));
        camera.updateProjectionMatrix();
        rcZoomOn = true;
        planeCamTarget.copy(viewPos);
        camera.lookAt(planeCamTarget);
      } else if (v.thirdPerson) {
        clearRcZoom();
        // Caméra de poursuite (berlines, avions) : derrière et au-dessus,
        // regard sur le véhicule — le braquage tourne la caméra avec le cap
        const back = v.camBack ?? 8.2, up = v.camUp ?? 3.4;
        if (v.plane && v.orientation) {
          // Caméra solidaire de la cellule : elle suit tangage et roulis,
          // indispensable pour lire un looping ou un tonneau.
          // ORBITE (addLook) : la même distance, le côté qu'on veut ; loin de
          // l'arrière, on vise l'avion lui-même et non plus sa route.
          if (orbite.retour) {
            const k = Math.exp(-7 * dt); orbite.yaw *= k; orbite.pitch *= k;
            if (Math.abs(orbite.yaw) + Math.abs(orbite.pitch) < 0.004) { orbite.yaw = orbite.pitch = 0; orbite.retour = false; }
          }
          const vise = v.camVise ?? 1.1, arriere = Math.max(0, Math.cos(orbite.yaw)) ** 2 * Math.max(0, Math.cos(orbite.pitch)) ** 2;
          const R = Math.hypot(back, up - vise), el = Math.max(-1.45, Math.min(1.45, Math.atan2(up - vise, back) - orbite.pitch)), cy = orbite.yaw;
          camera.up.copy(planeUp);
          seatOffset.set(Math.sin(cy) * Math.cos(el) * R, vise + Math.sin(el) * R, Math.cos(cy) * Math.cos(el) * R).applyQuaternion(v.camQuat ?? v.orientation);
          if (v.helico && v.camQuat) { planeDesired.set(0, 2.3, 0).applyQuaternion(v.orientation).sub(planeCamTarget.set(0, 2.3, 0).applyQuaternion(v.camQuat)); seatOffset.add(planeDesired); } else planeDesired.set(0, 0, 0); // (l'œil suit son centre : ses roues montent quand il se retourne)
          camera.position.copy(viewPos).add(seatOffset);
          const sol = (terrain ? terrain(camera.position.x, camera.position.z) : -1e9) + 0.6;
          if ((cy || orbite.pitch) && camera.position.y < sol) camera.position.y = sol; // (jamais sous la piste)
          planeCamTarget.copy(viewPos).add(planeDesired)
            .addScaledVector(planeForward, 8 * arriere)
            .addScaledVector(planeUp, vise);
          camera.lookAt(planeCamTarget);
        } else {
          chaseCam(v, dt);
        }
      } else if (v.plane && v.orientation) {
        // Vue embarquée : assis DANS le cockpit (siège défini par l'avion,
        // carlingue et ailes visibles autour), tête libre à la souris.
        clearRcZoom();
        const seat = v.cockpit ?? { x: 0, y: 0.2, z: 0 };
        seatOffset.set(seat.x, seat.y, seat.z);
        if (v.pilote) {
          // la tête s'enfonce sous les G et tremble dans le virage
          const G = v.pilote.G - 1, k = Math.max(0, Math.min(1, (Math.abs(G) - 2) / 6)) * 0.0022, t = performance.now() / 1000;
          (v.tete ??= new THREE.Vector3()).set(Math.sin(t * 61) * k, -Math.max(-0.02, Math.min(0.03, G * 0.0036)) + Math.sin(t * 83 + 1) * k, Math.max(0, G) * 0.0016);
          seatOffset.add(v.tete);
        }
        // LE CASQUE SE DÉPLACE (30/12/2026, demande de Polo) : en regardant de côté, on se penche vers la verrière — plus de vue dehors, moins
        // d'épaule et de bras. Rien face à la route (la visée tête haute reste dans l'axe) ; par-dessus l'épaule, on se penche à fond.
        { const [cote, avance] = v.pencher ?? [0.2, 0.05], a = Math.abs(lookYaw), q = Math.min(1, Math.max(0, (a - 0.22) / 1.1)), s = q * q * (3 - 2 * q), r = Math.min(1, Math.max(0, (a - 1.4) / 0.9)), k = 1 - Math.exp(-8 * dt), P = (v.buste ??= new THREE.Vector3());
          if (v.regard) P.multiplyScalar(1 - k); else { const c = typeof cote === 'number' ? cote : cote[lookYaw > 0 ? 0 : 1]; P.x += (-Math.sign(lookYaw) * c * s - P.x) * k; P.y += (0.015 * s + 0.05 * r - P.y) * k; P.z += (-avance * s - 0.1 * r - P.z) * k; } seatOffset.add(P); }
        if (v.regard) { const k = 1 - Math.exp(-9 * dt); lookYaw += (v.regard.yaw - lookYaw) * k; lookPitch += (v.regard.pitch - lookPitch) * k; } // (éjection : les yeux vont à la poignée)
        seatOffset.applyQuaternion(v.orientation);
        camera.position.copy(viewPos).add(seatOffset);
        headEuler.set(lookPitch, lookYaw, 0);
        headQuat.setFromEuler(headEuler);
        camera.quaternion.copy(v.orientation).multiply(headQuat);
        camera.up.copy(planeUp);
      } else {
        clearRcZoom();
        carSeatCam(v, dt);
      }
      return;
    }

    if (flying) {
      // --- Jetpack : ZQSD vole dans la direction du regard, Espace pousse
      // vers le haut, gravité douce sinon. Poussée = Espace maintenu.
      const sinF = Math.sin(yaw), cosF = Math.cos(yaw);
      let fx = (-sinF * fwd + cosF * strafe);
      let fz = (-cosF * fwd - sinF * strafe);
      const flen = Math.hypot(fx, fz);
      if (flen > 1) { fx /= flen; fz /= flen; }
      const FLY_SPEED = 16;
      const kf = 1 - Math.exp(-8 * dt);
      vel.x += (fx * FLY_SPEED - vel.x) * kf;
      vel.z += (fz * FLY_SPEED - vel.z) * kf;

      const thrusting = active && (keys.has('Space') || wantJump || touchThrust);
      flyThrust = thrusting;
      if (thrusting) {
        hover = false; // pousser reprend la main sur le maintien d'altitude
        vel.y += 26 * dt;
        vel.y = Math.min(vel.y, 15);
      }
      if (hover && !thrusting) {
        // HOLD : le jetpack tient l'altitude tout seul, on circule à plat
        vel.y += (0 - vel.y) * (1 - Math.exp(-7 * dt));
      } else {
        vel.y -= 11 * dt; // gravité de vol, plus douce
      }
      vel.y = Math.max(vel.y, -14);
      wantJump = false;

      onGround = false;
      resolveAxis('y', vel.y * dt);
      const gLev = terrain ? terrain(pos.x, pos.z, pos.y) : 0;
      if (pos.y <= gLev) { pos.y = gLev; vel.y = 0; onGround = true; }
      if (waterGuard?.paroi) garder(dt); // (falaise : on ne passe pas à travers en jetpack)
      resolveAxis('x', vel.x * dt);
      resolveAxis('z', vel.z * dt);

      camera.position.set(pos.x, pos.y + EYE_HEIGHT, pos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0);
      return;
    }

    if (skydive) {
      // --- Chute libre après avoir sauté d'un avion ----------------------
      if (active && (keys.has('Space') || wantJump) && !parachute) {
        parachute = true;
        onParachuteCb?.();
      }
      wantJump = false;
      if (parachute) {
        // Voile ouverte : descente plafonnée en douceur, dérive dirigeable
        // (ZQSD / joystick) dans la direction du regard.
        vel.y += (-6 - vel.y) * (1 - Math.exp(-1.8 * dt));
        const sinP = Math.sin(yaw), cosP = Math.cos(yaw);
        let fx = (-sinP * fwd + cosP * strafe);
        let fz = (-cosP * fwd - sinP * strafe);
        const fl = Math.hypot(fx, fz);
        if (fl > 1) { fx /= fl; fz /= fl; }
        const ks = 1 - Math.exp(-1.2 * dt);
        vel.x += (fx * 11 - vel.x) * ks;
        vel.z += (fz * 11 - vel.z) * ks;
      } else {
        vel.y -= 9.81 * dt; // vraie gravité terrestre, pas celle du jeu
        const drag = Math.exp(-0.12 * dt); // léger freinage aérodynamique
        vel.x *= drag;
        vel.z *= drag;
      }
      const impact = -vel.y;
      onGround = false;
      resolveAxis('y', vel.y * dt);
      const gSky = terrain ? terrain(pos.x, pos.z, pos.y) : 0;
      if (pos.y <= gSky) {
        pos.y = gSky;
        vel.y = 0;
        onGround = true;
        skydive = false;
        parachute = false;
        // Trop rapide à l'impact (voile fermée, ou ouverte trop tard) : mort.
        if (impact > 14) onFallDeathCb?.(impact);
      }
      resolveAxis('x', vel.x * dt);
      resolveAxis('z', vel.z * dt);
      camera.position.set(pos.x, pos.y + EYE_HEIGHT, pos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(pitch, yaw, 0);
      return;
    }

    // Accroupi ? (au sol seulement ; on ne se relève pas sous un obstacle)
    const shiftKey = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (!shiftKey) noCrouchUntilRelease = false;
    // À TERRE (mode zombies, state.zDown) : on rampe, ni saut ni glissade
    const downed = Boolean(state.zDown);
    const wantCrouch = (active && onGround && ((shiftKey && !noCrouchUntilRelease) || crouchTouch)) || (downed && onGround);
    const touchToggled = crouchTouch !== crouchTouchWas;
    crouchTouchWas = crouchTouch;
    // Touche de GLISSADE dédiée (Alt gauche par défaut, reconfigurable —
    // clavier ou bouton latéral de la souris) : glisse dès qu'on court, sans
    // passer par l'accroupi.
    const slideKeyRaw = active && keys.has('AltLeft');
    if (!onGround && active && !diving && !vehicle && !flying && airTime > 0.06 &&
        ((slideKeyRaw && !slideWas) || (shiftKey && !crouchWas)) && Math.hypot(vel.x, vel.z) > MOVE_SPEED * 0.8) {
      diving = true;
      const hsp = Math.hypot(vel.x, vel.z);
      const boost = Math.min(MOVE_SPEED * 1.75, hsp * 1.3) / hsp;
      vel.x *= boost; vel.z *= boost;
      vel.y = Math.min(vel.y, 1.5);
      state.diveAt = performance.now();
    }
    const slideKey = active && onGround && keys.has('AltLeft') && !downed;
    if (downed) slide = 0;
    const slideNow = slideKey && !slideWas;
    slideWas = slideKey;
    const shiftNow = shiftKey && !crouchWas && !noCrouchUntilRelease;
    let cancelled = false;
    if (slide > 0 && (slideNow || shiftNow || touchToggled)) {
      // ANNULATION : on se relève tout de suite, l'élan de course reste
      slide = 0;
      cancelled = true;
      crouchTouch = false; crouchTouchWas = false;
      if (shiftKey) noCrouchUntilRelease = true;
      if (canStandUp()) crouched = false;
    }
    const wantCrouchNow = !cancelled && wantCrouch;
    if (!cancelled && ((wantCrouchNow && !crouchWas) || slideNow) && fwd > 0.4 && slide <= 0 && Math.hypot(vel.x, vel.z) > MOVE_SPEED * (slideNow ? 0.45 : 0.7)) {
      // en pleine course : glissade (la réserve de sprint tactique se refait)
      slide = SLIDE_TIME;
      slideDir.set(vel.x, 0, vel.z).normalize();
      tacCharge = TAC_MAX;
    }
    crouchWas = shiftKey || crouchTouch;
    if (wantCrouchNow) crouched = true;
    else if (crouched && canStandUp()) crouched = false;
    bodyH = crouched ? CROUCH_H : HEIGHT;
    // On court moins vite à reculons (×0,8) ou en crabe (×0,85) que droit devant
    const dirScale = fwd < -0.3 ? 0.8 : Math.abs(fwd) < 0.3 && Math.abs(strafe) > 0.3 ? 0.85 : 1;
    const fwdOn = active && fwd > 0.85 && onGround && !crouched && slide <= 0;
    fwdHeld = fwdOn ? fwdHeld + dt : 0;
    if (!tac && fwdHeld > TAC_ARM && tacCharge > 0.8 && !state.tacBlock) tac = true;
    if (tac && (fwd < 0.6 || crouched || slide > 0 || state.tacBlock || tacCharge <= 0)) tac = false;
    tacCharge = tac ? tacCharge - dt : Math.min(TAC_MAX, tacCharge + dt * 0.5);
    const moveSpeed = MOVE_SPEED * (crouched && slide <= 0 ? 0.45 : 1) * (state.moveScale ?? 1) * dirScale * (tac ? TAC_BOOST : 1) * (downed ? 0.35 : 1);

    if (onGround) airYaw = yaw; // (en l'air : cap figé au décollage)
    const sin = Math.sin(airYaw), cos = Math.cos(airYaw);
    let dx = (-sin * fwd + cos * strafe);
    let dz = (-cos * fwd - sin * strafe);
    const len = Math.hypot(dx, dz);
    if (len > 1) { dx /= len; dz /= len; }

    // Accélération horizontale exponentielle (nerveuse mais fluide).
    // En glissade, le cap est verrouillé et l'élan bonus s'éteint tout seul.
    // En l'air, on garde son élan : le saut s'engage, il ne se pilote presque plus
    // SAUTS ENCHAÎNÉS (bond.js) : pousser de côté courbe le saut sans le freiner ; à l'impact, l'élan attend un
    // onzième de seconde qu'on ressaute
    const sautTenu = active && keys.has('Space'); if (active && (wantJump || (sautTenu && !sautAvant))) appuyer(bond); sautAvant = sautTenu;
    avancer(bond, dt, onGround);
    const course = MOVE_SPEED * (state.moveScale ?? 1), enVol = !onGround && active && !diving && !downed;
    const plane = enVol && planer(vel, yaw, strafe, fwd, course, dt);
    const garde = plane || (enVol && bond.n > 0 && fwd > -0.3) || (onGround && active && slide <= 0 && !crouched && enSuspens(bond) && Math.hypot(vel.x, vel.z) > course * 0.7 && fwd > -0.3 && (fwd || strafe || bond.appui <= AVANT)); // (touches relâchées une image ou deux à l'impact : l'élan reste)
    const k = garde ? 0 : 1 - Math.exp(-ACCEL * (onGround ? 1 : 0.3) * dt);
    if (slide > 0) {
      slide -= dt;
      // Fin de glissade à 1,0× (jamais sous la vitesse de course) : on se
      // relève sans creux de vitesse, la foulée reprend instantanément.
      const boost = MOVE_SPEED * (0.9 * Math.max(0, slide / SLIDE_TIME) + 1.0);
      vel.x += (slideDir.x * boost - vel.x) * k;
      vel.z += (slideDir.z * boost - vel.z) * k;
      if (fwd <= 0.05) slide = 0; // on cesse de pousser → fin de glissade
    } else {
      vel.x += (dx * moveSpeed - vel.x) * k;
      vel.z += (dz * moveSpeed - vel.z) * k;
    }

    if (active && (keys.has('Space') || wantJump || (onGround && bond.appui <= AVANT)) && onGround && (!crouched || canStandUp()) && !downed) {
      crouched = false;
      crouchTouch = false;
      bodyH = HEIGHT;
      const elan = sauter(bond, Math.hypot(vel.x, vel.z), MOVE_SPEED * (state.moveScale ?? 1));
      vel.y = JUMP_SPEED * (elan?.vy ?? 1); if (elan) { vel.x *= elan.k; vel.z *= elan.k; }
      onGround = false;
      slide = 0;
      tacCharge = TAC_MAX; // le saut recharge le sprint tactique
    }
    wantJump = false;
    // ÉCHELLE : dans son volume, on grimpe face à elle en avançant (on
    // descend en reculant, ou en avançant dos à elle) ; ni gravité ni saut.
    // Arrivé en haut, l'élan vers l'avant pose sur la plate-forme.
    onLadder = null;
    if (ladders.length && !vehicle && !flying) {
      for (const L of ladders) {
        if (pos.x < L.x0 || pos.x > L.x1 || pos.z < L.z0 || pos.z > L.z1 || pos.y < L.y0 - 0.05 || pos.y > L.y1 + 0.1) continue;
        onLadder = L;
        break;
      }
    }
    if (onLadder) {
      const L = onLadder;
      const face = -Math.sin(yaw) * L.nx - Math.cos(yaw) * L.nz;
      const climb = active ? fwd * (face > -0.25 ? 1 : -1) : 0;
      if (climb < -0.1 && pos.y <= L.y0 + 0.05) {
        onLadder = null; // au pied : on repart à pied
      } else if (active && (keys.has('Space') || wantJump)) {
        vel.x = -L.nx * 3; vel.z = -L.nz * 3; vel.y = 3.5; onLadder = null; // on saute de l'échelle
      } else {
        vel.y = climb * 3.6;
        crouched = false; slide = 0; diving = false;
        // collé à l'échelle tant qu'on n'est pas arrivé en haut
        if (pos.y < L.y1 - 0.5 || climb < 0) {
          vel.x *= 0.3; vel.z *= 0.3;
          if (pos.y > L.y0 + 0.3) {
            const cx = (L.x0 + L.x1) / 2, cz = (L.z0 + L.z1) / 2;
            vel.x += (cx - pos.x) * 6; vel.z += (cz - pos.z) * 6;
          }
        } else if (climb > 0) {
          // dernier barreau : on passe sur la plate-forme (marche automatique)
          vel.x = L.nx * 2.6; vel.z = L.nz * 2.6;
        }
        airTime = 0;
      }
    }
    if (!onLadder) vel.y -= GRAVITY * dt;

    const wasGrounded = onGround;
    const vyBefore = vel.y;
    onGround = false;
    resolveAxis('y', vel.y * dt);
    // Sol : terrain (colline de Fourvière, lit des fleuves en contrebas) ou 0
    const groundLevel = terrain ? terrain(pos.x, pos.z, pos.y) : 0;
    if (pos.y <= groundLevel) { pos.y = groundLevel; vel.y = 0; onGround = true; }
    // plancher qui descend (ascenseurs du fort) : les pieds le suivent
    else if (state.plancher < 0 && wasGrounded && vel.y <= 0 && pos.y - groundLevel < 0.5) { pos.y = groundLevel; vel.y = 0; onGround = true; }
    if (!onGround) {
      airTime += dt;
    } else {
      // Plongeon : on touche le sol en glissade allongée, quoi qu'on pousse
      if (!wasGrounded && diving) {
        diving = false;
        slide = SLIDE_TIME * 1.25;
        slideDir.set(vel.x, 0, vel.z).normalize();
        tacCharge = TAC_MAX;
        landDip = 0.2;
      // Atterrissage d'un vrai saut, ZQSD encore vers l'avant → glissade
      } else if (!wasGrounded && airTime > 0.22 && fwd > 0.4 && bond.appui > AVANT &&
          Math.hypot(vel.x, vel.z) > 6) {
        slide = SLIDE_TIME;
        slideDir.set(vel.x, 0, vel.z).normalize();
        tacCharge = TAC_MAX;
      }
      // Amorti d'atterrissage, selon la vitesse de chute
      if (!wasGrounded && airTime > 0.15) landDip = Math.min(0.24, -vyBefore * 0.016);
      airTime = 0;
    }
    // Parapet des quais : à pied, on ne descend pas dans le lit du fleuve en
    // marchant (on peut toujours y sauter exprès, et on en ressort à pied)
    if (waterGuard && (onGround || waterGuard.paroi)) garder(dt);
    resolveAxis('x', vel.x * dt);
    resolveAxis('z', vel.z * dt);

    // La caméra s'abaisse pendant la glissade — et se RELÈVE plus vite
    // qu'elle ne descend, pour enchaîner la course sans flottement
    slideCrouch += (((slide > 0) ? 0.72 : 0) - slideCrouch) *
      (1 - Math.exp(-(slide > 0 ? 10 : 16) * dt));
    // Œil : suit en douceur les petites montées (marches, trottoirs,
    // gradins), immédiat sinon (sauts, chutes, téléportations)
    crouchAmt += ((state.zDown ? CROUCH_DROP + 0.5 : crouched ? CROUCH_DROP : 0) - crouchAmt) * (1 - Math.exp(-14 * dt));
    const eyeTarget = pos.y + EYE_HEIGHT - Math.max(slideCrouch, crouchAmt);
    if (eyeY === null || !onGround || Math.abs(eyeTarget - eyeY) > 0.75) eyeY = eyeTarget;
    else {
      eyeY += (eyeTarget - eyeY) * (1 - Math.exp(-26 * dt));
      // jamais plus de 12 cm de retard (montée rapide d'un escalier)
      eyeY = Math.min(Math.max(eyeY, eyeTarget - 0.12), eyeTarget + 0.12);
    }
    // Balancement : une demi-oscillation par pas (même cadence que les
    // bruits de pas de main.js : un pas toutes les 3,3 m/vitesse s)
    const hs = Math.hypot(vel.x, vel.z);
    bobAmt += ((onGround && bobOn && slide <= 0 ? Math.min(1, hs / 10) : 0) - bobAmt) * (1 - Math.exp(-8 * dt));
    if (hs > 0.5) bobPhase += dt * (hs / 3.3) * Math.PI;
    landDip *= Math.exp(-9 * dt);
    const s1 = Math.sin(bobPhase);
    const up = (Math.abs(s1) - 0.6) * 0.05 * bobAmt - landDip;
    const side = s1 * 0.022 * bobAmt;
    lean += (leanTarget - lean) * (1 - Math.exp(-10 * dt));
    if (Math.abs(lean) < 1e-3 && !leanTarget) lean = 0;
    const lx = side + lean * 0.38;
    camera.position.set(pos.x + Math.cos(yaw) * lx, eyeY + up - Math.abs(lean) * 0.05, pos.z - Math.sin(yaw) * lx);
    camera.rotation.order = 'YXZ';
    // (state.rollDecor : la pièce penche, cocoPng.js)
    // (state.viewRoll : petit roulis de la caméra à chaque coup de feu, weapon.js)
    camera.rotation.set(pitch, yaw, -s1 * 0.006 * bobAmt + (state.viewRoll ?? 0) - lean * 0.14 + (state.rollDecor ?? 0) + (state.tangage || 0)); // (tangage : un verre de trop chez Dédé, repas.js)
  }

  return {
    update,
    addLook,
    // AIDE À LA VISÉE « rotation » (main.js) : petit pas de visée vers la cible
    nudgeLook(dYaw, dPitch) {
      yaw += dYaw;
      pitch = Math.max(state.pitchMin ?? (-Math.PI / 2 + 0.01), Math.min(Math.PI / 2 - 0.01, pitch + dPitch));
    },
    setLean(v) { leanTarget = vehicle || flying ? 0 : Math.max(-1, Math.min(1, v)); },
    get lean() { return lean; },
    get diving() { return diving; },
    get position() { return pos; },
    get yaw() { return yaw; },
    get pitch() { return pitch; },
    // cap imposé (descente de police : on se retourne vers les agents)
    setLook(y, p) {
      yaw = y;
      if (p !== undefined) pitch = Math.max(state.pitchMin ?? (-Math.PI / 2 + 0.01), Math.min(Math.PI / 2 - 0.01, p));
    },
    isMoving() { return Math.hypot(vel.x, vel.z) > 0.5; },
    // le joueur pousse une touche / le joystick de déplacement (se lever d'un banc)
    moveIntent() {
      return keys.has('KeyW') || keys.has('KeyS') || keys.has('KeyA') || keys.has('KeyD') ||
        keys.has('ArrowUp') || keys.has('ArrowDown') || Math.hypot(touchMove.fwd, touchMove.strafe) > 0.3;
    },
    // axes de déplacement voulus (clavier, joystick, manette) — pédalo du
    // parc de la Tête d'Or, pendant un trajet (rideFollow)
    moveAxes() {
      let fwd = 0, strafe = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
      fwd += touchMove.fwd;
      strafe += touchMove.strafe;
      return { fwd: Math.max(-1, Math.min(1, fwd)), strafe: Math.max(-1, Math.min(1, strafe)) };
    },
    speed() { return Math.hypot(vel.x, vel.z); },
    get onGround() { return onGround; },
    get crouched() { return crouched && !vehicle && !flying; },
    get sliding() { return slide > 0; },
    get tacSprint() { return tac && !vehicle && !flying; },
    get tacCharge() { return tacCharge / TAC_MAX; },
    // Bouton BAS (tactile) : bascule accroupi / debout
    toggleCrouch() { crouchTouch = !crouchTouch; return crouchTouch; },
    // Recul de l'arme : la visée monte (et dévie) — au joueur de compenser
    kick(dPitch, dYaw) {
      pitch = Math.max(state.pitchMin ?? (-Math.PI / 2 + 0.01), Math.min(Math.PI / 2 - 0.01, pitch + dPitch));
      yaw += dYaw;
    },
    // (x, z) → true si c'est le lit d'un fleuve (posé par la ville OSM)
    setWaterGuard(fn) { waterGuard = fn; },
    // échelles praticables (voir `ladders` plus haut)
    setLadders(list) { ladders = list ?? []; },
    get onLadder() { return Boolean(onLadder); },
    // fn() → position des pieds à chaque image (null pour descendre)
    setRideFollow(fn) { rideFollow = fn; },
    get porte() { return Boolean(rideFollow); }, // (banc, manège, train, bagarre)
    setPedals(gas, brake) {
      pedals.gas = gas;
      pedals.brake = brake;
    },
    setTouchMove(fwd, strafe) {
      touchMove.fwd = fwd;
      touchMove.strafe = strafe;
    },
    setTouchPlane(throttle, yaw, planePitch, roll) {
      touchPlane.throttle = THREE.MathUtils.clamp(throttle, -1, 1);
      touchPlane.yaw = THREE.MathUtils.clamp(yaw, -1, 1);
      touchPlane.pitch = THREE.MathUtils.clamp(planePitch, -1, 1);
      touchPlane.roll = THREE.MathUtils.clamp(roll, -1, 1);
    },
    setPlaneTrigger(on) {
      if (vehicle?.plane) vehicle.trigger = Boolean(on);
    },
    dropPlaneBomb() {
      if (vehicle?.plane && (vehicle.jet || vehicle.helico)) vehicle.dropBomb?.();
    },
    // Regard du pilote au doigt (mobile) : mêmes offsets de cou que la
    // souris — n'agit qu'en vue embarquée d'un avion (voir addLook).
    planeLook(dx, dy) {
      if (!vehicle?.plane) return;
      addLook(dx, dy);
    },
    // double appui : la caméra revient derrière l'avion (ou la tête droit devant)
    recentrerVue,
    get orbite() { return orbite; },
    togglePlaneCamera() {
      if (!vehicle?.plane) return null;
      lookYaw = 0;
      lookPitch = 0; // la tête se recentre à chaque changement de vue
      orbite.yaw = orbite.pitch = 0; orbite.retour = false;
      if (vehicle.remoteControl) {
        // Avion RC : trois vues en cycle — pilote au sol (réaliste, on suit
        // le modèle du regard), poursuite, puis caméra embarquée.
        const modes = ['sol', 'poursuite', 'fpv'];
        const next = modes[(modes.indexOf(vehicle.camMode ?? 'sol') + 1) % modes.length];
        vehicle.camMode = next;
        vehicle.thirdPerson = next === 'poursuite';
        return next;
      }
      vehicle.thirdPerson = !vehicle.thirdPerson;
      return vehicle.thirdPerson ? 'poursuite' : 'cockpit';
    },
    jump() { wantJump = true; },
    // saut tenu (clavier ESPACE, bouton SAUT maintenu) : saut chargé à ski
    jumpHeld() { return keys.has('Space') || jumpTouchHeld; },
    setJumpHeld(on) { jumpTouchHeld = !!on; },
    setCasse(c) { casse = c; },
    setHeurts(h) { heurts = h; },
    // Entrer/sortir du mode véhicule ({ heading, speed, onHorn, onCrash })
    setVehicle(v) {
      if (vehicle?.plane) vehicle.trigger = false;
      setLoupe(1); if (vehicle?._fov0 != null || vehicle?.plane || camera.near !== NEAR0) { if (vehicle?._fov0 != null || vehicle?.plane) camera.fov = baseFov(); camera.near = NEAR0; camera.updateProjectionMatrix(); }
      if (vehicle && !vehicle.plane) {
        // garée : plus de vitesse ni de glisse résiduelle au prochain départ
        vehicle.driftFrame = 0; vehicle.vx = null; vehicle.speed = 0; vehicle.camYaw = null; vehicle.lookSlip = 0; vehicle._fov0 = null;
      }
      touchHandbrake = false;
      vehicle = v;
      // (voiture : carré de la résolution VERTICALE plus petit que la caisse,
      // sinon un mur frôlé par moveCar se lisait comme un sol → toit)
      bodyHalf = !v ? HALF_W : v.plane ? 1.05 : Math.min(0.8, (v.halfW ?? (v.bike ? 0.35 : 0.9)) - 0.1);
      camera.up.set(0, 1, 0);
      clearRcZoom();
      lookYaw = 0;
      lookPitch = 0;
      orbite.yaw = orbite.pitch = 0; orbite.retour = false;
      if (v) {
        skydive = false;
        parachute = false;
        yaw = v.heading; // on regarde d'abord la route
        if (v.plane) {
          v.pitch = 0;
          v.roll = 0;
          v.pitchRate = 0;
          v.rollRate = 0;
          v.yawRate = 0;
          v.throttle = 0;
          v.pilote = v.jet && !v.remoteControl ? creerPilote() : null;
          v.orientation = new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, v.heading, 0, 'YXZ')
          );
        }
      } else {
        touchPlane.throttle = touchPlane.yaw = touchPlane.pitch = touchPlane.roll = 0;
      }
    },
    get vehicle() { return vehicle; },
    get flightTelemetry() {
      if (!vehicle?.plane) return null;
      const p = vehicle.remoteControl ? vehicle.position : pos;
      return {
        throttle: vehicle.throttle ?? 0,
        speed: vehicle.speed ?? 0,
        altitude: Math.max(0, p.y - (terrain ? terrain(p.x, p.z) : 0)),
        G: vehicle.pilote?.G,
        mach: vehicle.jet ? VOL.mach(vehicle.speed ?? 0, Math.max(0, p.y)) : null,
        pc: !!vehicle.jet && (vehicle.throttle ?? 0) > VOL.RAFALE.SEC,
      };
    },
    // Jetpack
    setFlying(on) {
      flying = on;
      if (!on) { flyThrust = false; hover = false; }
      if (on) { skydive = false; parachute = false; } // le jetpack rattrape la chute
    },
    setHover(on) { hover = Boolean(on) && flying; },
    get hovering() { return hover; },
    get flying() { return flying; },
    get flyThrust() { return flyThrust; },
    setTouchThrust(on) { touchThrust = on; },
    setHandbrake(on) { touchHandbrake = Boolean(on); },
    horn() { vehicle?.onHorn?.(); },
    // Voitures : H bascule poursuite ↔ intérieur (comme la vue des avions)
    toggleCarCamera() {
      const v = vehicle;
      if (!v || v.plane || v.bike) return null;
      v.thirdPerson = !v.thirdPerson;
      v.camYaw = null;
      lookYaw = 0;
      lookPitch = 0;
      return v.thirdPerson ? 'poursuite' : 'interieur';
    },
    // Accrochage venu d'ailleurs (trafic) : poussée + choc sur la voiture
    bumpVehicle(nx, nz, depth, other = 0) {
      const v = vehicle;
      if (!v || v.plane || v.vx == null || v.char) return; // (un char ne se pousse pas)
      pos.x += nx * depth;
      pos.z += nz * depth;
      const hit = impactCar(v, nx, nz, { autre: other * 0.9, voiture: true }) + other * 0.3;
      if (hit > 2.5 && crashCd <= 0) { crashCd = 0.3; v.onCrash?.(hit, { voiture: true }); }
      v.impact = Math.max(v.impact ?? 0, hit);
    },
    // Saut d'un avion en plein vol : on hérite d'une partie de sa vitesse.
    startSkydive(vx = 0, vy = 0, vz = 0) {
      skydive = true;
      parachute = false;
      onGround = false;
      vel.set(vx, vy, vz);
    },
    get skydiving() { return skydive; },
    get vitesse() { return vel; },
    get parachuteOpen() { return parachute; },
    // Éjection d'urgence : la voile s'ouvre toute seule.
    openParachute() {
      if (!skydive || parachute) return;
      parachute = true;
      onParachuteCb?.();
    },
    setSkydiveHooks({ onParachute, onFallDeath } = {}) {
      onParachuteCb = onParachute ?? null;
      onFallDeathCb = onFallDeath ?? null;
    },
    teleport(x, y, z, ry) {
      pos.set(x, y, z);
      vel.set(0, 0, 0);
      if (ry !== undefined) yaw = ry;
      skydive = false;
      parachute = false;
      diving = false; slide = 0; leanTarget = 0; lean = 0;
    },
    netState() {
      const s = {
        p: [Math.round(pos.x * 100) / 100, Math.round(pos.y * 100) / 100, Math.round(pos.z * 100) / 100],
        ry: Math.round(yaw * 1000) / 1000,
        m: this.isMoving() ? 1 : 0,
      };
      if (crouched && !vehicle && !flying) s.cr = 1; // accroupi (champ optionnel)
      // emote (world/emotes.js) : le corps garde le cap du début, seul le regard tourne
      if (state.emote && !vehicle) { s.em = state.emote.em; s.ry = Math.round(state.emote.yaw * 1000) / 1000; }
      if (state.bord && !vehicle) { s.vpx = Math.round(state.bord[0] * 1000) / 1000; s.vrz = Math.round(state.bord[1] * 1000) / 1000; if (state.bord[2]) s.vc = state.bord[2]; } // à bord d'un hélicoptère (world/equipage.js)
      if (state.gesteArme && !vehicle) s.ge = state.gesteArme; // recharge, coup, tour de couteau (weapon.js)
      if (Math.abs(lean) > 0.05) s.ln = Math.round(lean * 10); // penché (champ optionnel)
      if (state.tenue) s.tn = state.tenue; // tenue portée (shared/tenues.js)
      if (state.perkBits) s.pk = state.perkBits; // atouts visibles des autres (arène)
      // Au volant : les autres joueurs voient la voiture (champs optionnels,
      // ignorés par les anciens clients/serveurs). 2 = avion.
      if (vehicle && !vehicle.remoteControl) {
        s.veh = vehicle.plane ? 2 : vehicle.bike ? 3 : 1; // 3 = Vélo'v
        s.vry = Math.round(vehicle.heading * 1000) / 1000;
        if (vehicle.plane) {
          s.vpx = Math.round((vehicle.pitch ?? 0) * 1000) / 1000;
          s.vrz = Math.round((vehicle.roll ?? 0) * 1000) / 1000;
          s.vjet = vehicle.jet ? 1 : vehicle.police ? 3 : vehicle.helico ? 2 : 0; // (2 = Tigre, 3 = hélicoptère de police)
          if (vehicle.police && vehicle.phareCode) s.vc = vehicle.phareCode; // projecteur et sirène (shared/gestes-reseau.js)
          if (vehicle.auSol) s.ps = 1; // posé et arrêté (server/src/coques.js)
          s.tv = Math.round(performance.now()) % 1000000; // (instant de la mesure : vol régulier chez les autres)
        }
      }
      // ÉQUIPEMENT VISIBLE DES AUTRES (16/12/2026, Polo : « que tout le monde
      // voie tout ce qu'on utilise ») — bits : 1 jetpack en vol, 2 parachute
      // ouvert, 4 pédalo (state.engin, cap dans vry). Voiture : modèle (`vt`,
      // rang dans CAR_KINDS de world/equipement.js) et teinte (`vc`).
      const eq = (flying ? 1 : 0) | (parachute ? 2 : 0) | (state.engin?.eq ?? 0) | (state.telEq ?? 0);
      if (eq) s.eq = eq;
      // engin vu de dos (motoneige) : la caméra tourne autour, les autres doivent voir l'engin à SA place
      if (!vehicle && state.engin?.p) s.p = state.engin.p.map((v) => Math.round(v * 100) / 100);
      if (!vehicle && state.engin?.vry != null) s.vry = Math.round(state.engin.vry * 1000) / 1000;
      if (!vehicle && state.engin?.tang != null) { s.vpx = Math.round(state.engin.tang * 1000) / 1000; s.vrz = Math.round(state.engin.bank * 1000) / 1000; } // wingsuit : assiette du corps
      if (vehicle && !vehicle.remoteControl && !vehicle.plane && !vehicle.bike) {
        const kind = vehicle.rig?.type ?? vehicle.kind;
        const vt = CAR_KINDS.indexOf(kind);
        if (vt >= 0) s.vt = vt;
        if (vehicle.char) { s.vpx = Math.round(vehicle.tourelle * 1000) / 1000 || 0; s.vrz = Math.round(vehicle.elevation * 1000) / 1000 || 0; } // tourelle et canon
        const paint = vehicle.rig?.paint ?? vehicle.paint;
        if (typeof paint === 'number') s.vc = paint & 0xffffff;
      }
      // Enceinte portable allumée : les autres l'entendent (champ optionnel)
      // … et l'autoradio de sa voiture (world/radiosVille.js)
      if (state.boombox || state.radioAuto) s.mus = state.boombox || state.radioAuto;
      return s;
    },
  };
}
