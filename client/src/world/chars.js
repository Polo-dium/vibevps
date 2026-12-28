// CHAR LECLERC PILOTABLE (27/12/2026, modèle de Polo). Un à Bron, près du Tigre (à pied comme en char on y reste dans la
// clôture), un en ville, sur Bellecour. E pour monter, E à l'arrêt pour descendre.
//  - La TOURELLE suit le regard, à son rythme ; le rond montre où le canon pointe vraiment, le point au milieu où l'on regarde.
//  - TIR (clic, bouton OBUS) : un obus toutes les 3,5 s. H / CAM : dehors ou dans le viseur du tireur (grossi).
//  - Les voitures garées ou qui roulent finissent en crêpe. Les autres joueurs voient char, tourelle et obus (vt « char »,
//    vpx / vrz = tourelle et canon, `shot` avec o: 1). Conduite : player/charPhysics.js. Modèle : leclerc.js.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { baseFov } from '../player/fov.js';
import { state } from '../state.js';
import { stepChar } from '../player/charPhysics.js';
import { PLACES, CAP, Y as Y_BRON } from '../../../shared/bron.js';
import { aBron, toucher } from './aviation.js';
import { carGeometry, makeCarMaterial } from './carModels.js';
import { CANON, GABARIT, VISEUR, creerLeclerc } from './leclerc.js';
import '../ui/chars.css';

const RECHARGE = 3.5, ROT = { yaw: 0.95, pitch: 0.55, bas: -0.15, haut: 0.36 }, V_OBUS = 420, TACTILE = globalThis.matchMedia?.('(pointer: coarse)').matches;
const tourne = (a) => Math.atan2(Math.sin(a), Math.cos(a)), borne = (v, a, b) => Math.max(a, Math.min(b, v));

export function buildChars(ctx) {
  if (!aBron(ctx)) return null; const l = [creerChar(ctx, ...PLACES.char, CAP.est, Y_BRON)], rep = ctx.arcadeRepere;
  if (rep) { const [x, z] = rep.monde(rep.w / 2 + 30, rep.d / 2 + 46), p = place(ctx, x, z, rep.yaw); if (p) l.push(creerChar(ctx, ...p)); }
  ctx.leclerc = l[0]; return (ctx.leclercs = l);
}
/** emplacement libre et plat le plus proche : l'emprise du char, et de quoi partir droit devant (murs et arbres : les mêmes chez tous) */
function place(ctx, x0, z0, cap0) {
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  for (let r = 0; r < 90; r += 3) for (let a = 0; a < (r ? 16 : 1); a++) for (let k = 0; k < 4; k++) {
    const X = x0 + Math.cos(a * Math.PI / 8) * r, Z = z0 + Math.sin(a * Math.PI / 8) * r, cap = cap0 + k * Math.PI / 2, s = Math.sin(cap), c = Math.cos(cap), y = H(X, Z); let ok = y > -0.5;
    for (let l = -13; ok && l <= 5; l += 1.5) for (let t = -2.7; ok && t <= 2.7; t += 1.35) { const px = X + s * l + c * t, pz = Z + c * l - s * t; ok = Math.abs(H(px, pz) - y) < 0.3 && !ctx.onTram?.(px, pz) && !ctx.waterMask?.isWater(px, pz) && !(l > -6 && ctx.greenOnRoad?.(px, pz)) && !(ctx.colliders.nearby?.(px, pz, 1) ?? []).some((b) => b.maxY > y + 0.2 && b.minY < y + 3 && px > b.minX - 0.8 && px < b.maxX + 0.8 && pz > b.minZ - 0.8 && pz < b.maxZ + 0.8); }
    if (ok) return [X, Z, cap, y];
  } return null;
}

// ---------- écran, commun aux chars : point du regard, rond du canon et sa recharge ; viseur du tireur
let E = null, auPoste = null; // auPoste : le char qu'on conduit
function ecranChar() {
  if (E) return E; const hud = document.createElement('div'); hud.id = 'char-hud'; hud.dataset.noi18n = ''; hud.innerHTML = '<i id="char-optique"></i><i id="char-point"></i><i id="char-rond"></i><b id="char-tour"><u></u></b>'; document.body.append(hud);
  let bouton = null; if (TACTILE) { bouton = document.createElement('button'); bouton.id = 'char-obus'; bouton.dataset.noi18n = ''; bouton.innerHTML = 'OBUS<small></small>'; bouton.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); auPoste?.(); }, { passive: false }); document.body.append(bouton); }
  window.addEventListener('mousedown', (e) => { if (e.button === 0 && auPoste && state.pointerLocked && !state.overlayOpen) auPoste(); });
  return (E = { hud, bouton, rond: hud.querySelector('#char-rond'), tour: hud.querySelector('#char-tour u') });
}

function creerChar(ctx, x0, z0, cap0, sol) { // sol : hauteur de la place, tant que le terrain d'ici n'est pas arrivé (couronne.js le charge après)
  const H = (x, z, y) => { if (y != null) ctx.solY = y + 0.9; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = undefined; return h; };
  const g = creerLeclerc(), U = g.userData; Object.assign(U, { noCull: true, noTile: true }); ctx.scene.add(g);
  const V = { x: x0, z: z0, y: sol, cap: cap0, pitch: 0, roll: 0, box: null }, ancre = { position: new THREE.Vector3() };
  let car = null, vue = { yaw: 0, pitch: 0 }, charge = 0, cadre = 0, tVise = 0, distVise = 300;
  const cible = new THREE.Vector3(), p1 = new THREE.Vector3(), d1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), regard = new THREE.Vector3();
  const boite = () => { const L = GABARIT.L, W = GABARIT.W, c = Math.abs(Math.cos(V.cap)), s = Math.abs(Math.sin(V.cap)), ex = L * s + W * c, ez = L * c + W * s; return { minX: V.x - ex, maxX: V.x + ex, minY: V.y, maxY: V.y + GABARIT.H, minZ: V.z - ez, maxZ: V.z + ez, obb: [V.x, V.z, V.cap, L, W] }; };
  // assiette : le sol sous les quatre coins des chenilles
  const assiette = (x, z, y, cap) => { const fx = -Math.sin(cap), fz = -Math.cos(cap), rx = Math.cos(cap), rz = -Math.sin(cap), h = (a, b) => H(x + fx * a + rx * b, z + fz * a + rz * b, y), A = h(2.2, -1.3), B = h(2.2, 1.3), C = h(-2.2, -1.3), D = h(-2.2, 1.3); return [borne(Math.atan2(A + B - C - D, 8.8), -0.7, 0.7), borne(Math.atan2(B + D - A - C, 5.2), -0.6, 0.6)]; };
  let posee = false;
  const poseGare = () => { const h = H(V.x, V.z, V.y); posee = Math.abs(h - V.y) < 4; if (posee) V.y = h; [V.pitch, V.roll] = posee ? assiette(V.x, V.z, V.y, V.cap) : [0, 0]; if (V.box) ctx.colliders.remove?.(V.box); g.position.set(V.x, V.y, V.z); g.rotation.set(V.pitch, V.cap, V.roll, 'YXZ'); g.updateMatrix(); g.updateMatrixWorld(true); ctx.colliders.push(V.box = boite()); }; poseGare();

  const { hud, bouton, rond, tour } = ecranChar();

  // ---------- épaves aplaties : UN maillage par voiture écrasée, huit au plus
  const epaves = []; let peinture = null;
  function crepe(c) {
    peinture ??= makeCarMaterial({ lights: 'off' }); const m = new THREE.InstancedMesh(carGeometry(c.type, 1), peinture, 1); m.setColorAt(0, new THREE.Color(c.paint ?? 0x888888)); m.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y + 0.02, c.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - 0.5) * 0.08, c.yaw, (Math.random() - 0.5) * 0.12, 'YXZ')), new THREE.Vector3(1.14, 0.3, 1.05)));
    m.frustumCulled = false; m.castShadow = true; m.userData.noCull = true; ctx.scene.add(m); epaves.push({ m, t: 0 }); if (epaves.length > 8) { const o = epaves.shift(); ctx.scene.remove(o.m); o.m.dispose(); }
    audio.crash({ k: 20, voiture: true }); navigator.vibrate?.([50, 30, 70]); ctx.bruit?.(c.x, c.z, 60);
  }
  const dessous = (x, z, marge = 0) => { const p = ctx.playerPos(), dx = x - p.x, dz = z - p.z, c = Math.cos(car.heading), s = Math.sin(car.heading); return Math.abs(dx * c - dz * s) < GABARIT.W + 0.75 + marge && Math.abs(dx * s + dz * c) < GABARIT.L + 1.5 + marge; };

  const projette = (b) => Boolean(ctx.heurts && b?.prendre && !ctx.heurts.recemment(b) && Math.hypot(car.vx, car.vz) > 7);

  // ---------- obus
  const obus = []; let matObus = null, geoObus = null;
  function lancer(p, dir, loin, mien) { geoObus ??= new THREE.CylinderGeometry(0.07, 0.02, 3.2, 6).rotateX(-Math.PI / 2); matObus ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.5), toneMapped: false }); const m = new THREE.Mesh(geoObus, matObus); m.position.copy(p); m.quaternion.setFromUnitVectors(AVANT, dir); Object.assign(m.userData, { noShadow: true, noCull: true }); ctx.scene.add(m); obus.push({ m, d: dir.clone(), t: 0, reste: loin, mien }); }
  function eclater(p, mien) {
    const sautees = ctx.heurts?.exploser(p) ?? 0; if (!sautees) ctx.onRocketExplosion?.(p.clone()); else ctx.bruit?.(p.x, p.z, 90); const D = p.distanceTo(ctx.camera.position); if (D < 60) audio.explosion?.(1); else audio.explosionLoin?.(Math.max(0.05, 1 - D / 1500), 0); if (!mien) return;
    toucher(ctx, p, 7, { obus: true }); if (ctx.heurts) return; for (const a of ctx.trafficMoving ?? []) if (a.seg && Math.hypot(a.x - p.x, a.z - p.z) < 6.5 && Math.abs((a.y ?? 0) - p.y) < 6) { const c = { type: a.type, paint: a.paint, x: a.x, y: a.y, z: a.z, yaw: a.ry }; ctx.detruireVoiture?.(a); crepe(c); } for (const c of ctx.ecraserGarees?.(p.x, p.z, 5) ?? []) crepe(c);
  }
  function tirer() {
    if (!car || charge > 0) { if (car) audio.bipVerrou?.(3); return; } charge = RECHARGE; const dir = U.bouche(p1, d1).clone(), o = p1.clone(); let L = ctx.worldHit?.(o, dir, 1400) ?? 1400; for (const t of proches(o, dir, L)) L = Math.min(L, t);
    lancer(o, dir, L, true); U.recul(); cadre = 1; audio.tirChar?.(1); navigator.vibrate?.([70, 30, 40]); ctx.eclairChar?.(o, dir); ctx.bruit?.(o.x, o.z, 90); ctx.netSend?.({ t: 'shot', a: o.toArray(), b: o.clone().addScaledVector(dir, L).toArray(), o: 1 });
  }
  /** distances des véhicules et des joueurs traversés par le tir */
  function* proches(o, dir, L) { const l = [...(ctx.trafficMoving ?? []).filter((a) => a.seg).map((a) => [a.x, (a.y ?? 0) + 0.8, a.z, 1.9]), ...(ctx.autresJoueurs?.() ?? []).map((p) => [p.x, p.y + 1, p.z, 1.6])]; for (const [x, y, z, r] of l) { const t = (x - o.x) * dir.x + (y - o.y) * dir.y + (z - o.z) * dir.z; if (t < 4 || t > L) continue; if (Math.hypot(o.x + dir.x * t - x, o.y + dir.y * t - y, o.z + dir.z * t - z) < r) yield t; } }
  ctx.obusDesAutres = (a, b) => { const p = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(p), L = dir.length(); if (L < 1) return; lancer(p, dir.normalize(), L, false); const D = p.distanceTo(ctx.camera.position); if (D < 1500) audio.tirChar?.(Math.max(0.05, (1 - D / 1500) ** 2)); };

  // ---------- conduite
  const nouveau = () => ({
    heading: V.cap, speed: 0, vx: 0, vz: 0, yawRate: 0, steer: 0, thirdPerson: true, char: true, kind: 'char', paint: 0, maxSpeed: 20, halfL: GABARIT.L, halfW: GABARIT.W, slopePitch: V.pitch, slopeRoll: V.roll, sortie: { cote: -3, avant: 0 },
    conduire: stepChar,
    /** regard : libre tout autour, la caisse peut tourner dessous */
    regarder(dx, dy) { const k = this.thirdPerson ? 0.0026 : 0.0009; vue.yaw = tourne(vue.yaw - dx * k); vue.pitch = borne(vue.pitch - dy * k, -0.62, 0.42); },
    /** voiture garée sous les chenilles : lancé, il la projette d'abord ; rattrapée ou prise au pas, elle est écrasée et n'arrête plus */
    ecraser(b) { const o = b.obb; if (!o || b.epave || !dessous(o[0], o[1])) return false; if (projette(b)) return false; const c = ctx.heurts && b.prendre ? ctx.heurts.ecraser(b) : ctx.ecraserGaree?.(b); if (c) crepe(c); return !!c; },
    /** au contact de la caisse (heurts.js) : prise au pas, ou rattrapée après l'avoir projetée, elle finit en crêpe */
    broyer(b, coincee = false) { if (b.epave || (!coincee && (!ctx.heurts.rattrapee(b) || projette(b)))) return false; const c = ctx.heurts.ecraser(b); if (c) crepe(c); return !!c; },
    poser(dt, p) {
      const v = car, [a, b] = assiette(p.x, p.z, p.y, v.heading), k = 1 - Math.exp(-6 * dt), acc = dt > 0 ? borne((v.speed - (v._v ?? v.speed)) / dt, -14, 14) : 0; v._v = v.speed; v._acc = (v._acc ?? 0) + (acc - (v._acc ?? 0)) * (1 - Math.exp(-5 * dt));
      v.slopePitch += (a - v.slopePitch) * k; v.slopeRoll += (b - v.slopeRoll) * k; const choc = cadre * cadre * 0.05, dir = U.tourelle;
      g.position.set(p.x, p.y, p.z); g.rotation.set(v.slopePitch + v._acc * 0.0055 + choc * Math.cos(dir), v.heading, v.slopeRoll + choc * Math.sin(dir), 'YXZ'); ancre.position.copy(g.position);
      const w = v.yawRate * 1.3 * dt, d = v.speed * dt; U.avancer(d - w, d + w); // (à gauche le tour enlève, à droite il ajoute : yawRate > 0 = vers la gauche)
      // tourelle : vers le point regardé, à son rythme
      q1.setFromEuler(e1.set(g.rotation.x, g.rotation.y, g.rotation.z, 'YXZ')); p1.fromArray(CANON).applyQuaternion(q1).add(g.position); d1.copy(cible).sub(p1).applyQuaternion(q1.invert());
      const ty = Math.atan2(-d1.x, -d1.z), tp = Math.atan2(d1.y, Math.hypot(d1.x, d1.z)), pas = (de, but, max) => { const e = tourne(but - de); return de + Math.sign(e) * Math.min(Math.abs(e) * Math.min(1, dt * 9), max * dt); };
      U.tourelle = tourne(pas(U.tourelle, ty, ROT.yaw)); U.elevation = borne(pas(U.elevation, tp, ROT.pitch), ROT.bas, ROT.haut); v.tourelle = U.tourelle; v.elevation = U.elevation;
    },
    /** caméra : autour du char, ou dans le viseur ; elle regarde toujours où l'on veut */
    cadrer(dt, cam, p) {
      cam.up.set(0, 1, 0); cam.rotation.order = 'YXZ'; const dehors = this.thirdPerson, s = cadre * cadre * 0.02 * Math.sin(performance.now() * 0.09); cam.rotation.set(vue.pitch + s, vue.yaw, s * 0.5, 'YXZ'); cam.getWorldDirection(regard); this._fov0 ??= baseFov();
      if (dehors) {
        const but = p1.set(p.x, p.y + 3.7, p.z); let D = 12.5; const mur = ctx.worldHit?.(but, d1.copy(regard).negate(), D + 0.5) ?? 99; if (mur < D) D = Math.max(3.5, mur - 0.6); this._D = (this._D ?? D) + (D - (this._D ?? D)) * (1 - Math.exp(-(D < (this._D ?? D) ? 20 : 3) * dt)); cam.position.copy(but).addScaledVector(regard, -this._D); cam.position.y = Math.max(cam.position.y, H(cam.position.x, cam.position.z, p.y) + 0.7);
      } else { e1.set(0, U.tourelle, 0); p1.fromArray(VISEUR).applyEuler(e1); q1.setFromEuler(e1.set(g.rotation.x, g.rotation.y, g.rotation.z, 'YXZ')); cam.position.copy(p1.applyQuaternion(q1)).add(g.position); }
      const fov = dehors ? this._fov0 : 24; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
      // point regardé : premier mur ou sol au milieu de l'écran (12 fois par seconde), au-delà du char
      if ((tVise -= dt) <= 0) { tVise = 0.08; const d0 = dehors ? this._D + 5 : 3; distVise = d0 + Math.min(1300, ctx.worldHit?.(p1.copy(cam.position).addScaledVector(regard, d0), regard, 1300) ?? 1300); } cible.copy(cam.position).addScaledVector(regard, distVise);
    },
  });

  const gate = { x: V.x, z: V.z, y: V.y + 1.4, r: 4.6, label: 'E — Monter dans le Leclerc', action: () => {
    if (car) return descendre(true); if (ctx.isDriving?.()) return; ctx.colliders.remove?.(V.box); V.box = null; ctx.rangerArme?.(); car = nouveau(); ancre.position.set(V.x, V.y, V.z); vue.yaw = tourne(V.cap + U.tourelle); vue.pitch = -0.08; cible.set(V.x, V.y + 2, V.z).add(d1.set(-Math.sin(vue.yaw), 0, -Math.cos(vue.yaw)).multiplyScalar(200)); charge = 0; auPoste = tirer; U.charger();
    gate.label = 'E — Descendre du char'; ctx.startDrive?.(car, ancre); document.body.classList.add('char-drive'); hud.classList.add('on'); ctx.notify?.(TACTILE ? '🛡️ Leclerc : joystick et pédales pour rouler, glisse le doigt pour viser, OBUS pour tirer. CAM : viseur du tireur.' : '🛡️ Leclerc : ZQSD pour rouler (Q/D sur place : il pivote), souris pour viser, clic pour tirer, H : viseur du tireur.', 8000);
  } };
  function descendre(joueur) { const c = car; auPoste = null; V.x = ancre.position.x; V.z = ancre.position.z; V.y = ancre.position.y; V.cap = c.heading; car = null; poseGare(); gate.label = 'E — Monter dans le Leclerc'; document.body.classList.remove('char-drive'); hud.classList.remove('on', 'dedans'); U.canonVisible(true); if (joueur) ctx.stopDrive?.(c, ancre); }
  ctx.interactables.push(gate); ctx.abortRides?.push(() => { if (car) descendre(false); }); ctx.pois?.push({ id: `leclerc-${Math.round(x0)}`, nom: 'Char Leclerc', emoji: '🛡️', x: V.x, z: V.z });

  const ecran = (o, el) => { p1.copy(o).project(ctx.camera); const vu = p1.z < 1; el.style.display = vu ? 'block' : 'none'; if (vu) el.style.transform = `translate(${((p1.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p1.y) / 2 * innerHeight).toFixed(1)}px)`; };
  ctx.updatables.push((dt) => {
    charge = Math.max(0, charge - dt); cadre = Math.max(0, cadre - dt * 2.4); const o = ctx.camera.position, gp = g.position; U.animer(dt, car ? 0 : Math.hypot(o.x - gp.x, o.y - gp.y, o.z - gp.z));
    for (let i = obus.length - 1; i >= 0; i--) { const b = obus[i], L = Math.min(b.reste, V_OBUS * dt); b.m.position.addScaledVector(b.d, L); b.reste -= L; if (b.reste > 0) continue; ctx.scene.remove(b.m); obus.splice(i, 1); const loin = b.m.position.distanceTo(ctx.camera.position); if (loin < 1390 || !b.mien) eclater(b.m.position, b.mien); }
    for (let i = epaves.length - 1; i >= 0; i--) if ((epaves[i].t += dt) > 45) { ctx.scene.remove(epaves[i].m); epaves[i].m.dispose(); epaves.splice(i, 1); }
    if (!car) { if (!posee && (tVise -= dt) < 0) { tVise = 1; poseGare(); } gate.x = V.x; gate.z = V.z; gate.y = V.y + 1.4; return; } gate.x = gp.x; gate.z = gp.z; gate.y = undefined;
    if (ctx.heurts) { for (const b of ctx.traficProche?.(gp, 9) ?? []) if (dessous(b.obb[0], b.obb[1]) && !projette(b)) { const c = ctx.heurts.ecraser(b); if (c) crepe(c); } }
    else for (const a of ctx.trafficMoving ?? []) if (a.seg && Math.abs(a.y - gp.y) < 2.5 && dessous(a.x, a.z)) { const c = { type: a.type, paint: a.paint, x: a.x, y: a.y, z: a.z, yaw: a.ry }; ctx.detruireVoiture?.(a); crepe(c); }
    // le rond : là où l'obus tomberait
    U.bouche(p1, d1); const D = distVise; regard.copy(p1).addScaledVector(d1, Math.max(20, D - (car.thirdPerson ? 12 : 0))); ecran(regard, rond); const r = charge / RECHARGE; rond.style.setProperty('--k', `${((1 - r) * 360).toFixed(0)}deg`); rond.classList.toggle('pret', !r); hud.classList.toggle('dedans', !car.thirdPerson); U.canonVisible(car.thirdPerson); tour.style.transform = `rotate(${(-U.tourelle * 57.3).toFixed(1)}deg)`;
    if (bouton) { bouton.classList.toggle('pret', !r); bouton.firstElementChild.textContent = r ? `${charge.toFixed(1).replace('.', ',')} s` : 'prêt'; }
  });
  return { groupe: g, place: V, vue, monter: () => { if (!car) gate.action(); }, descendre: () => { if (car) gate.action(); }, tirer, get car() { return car; }, get charge() { return charge; }, epaves, obus };
}
const AVANT = new THREE.Vector3(0, 0, -1);
