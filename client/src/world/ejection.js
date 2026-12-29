// ÉJECTION DU RAFALE (27/12/2026) : la mise en scène, d'après le vrai déroulé d'un siège éjectable.
//   0,0 s  les deux mains quittent les commandes et saisissent la poignée, entre les jambes ; on tire
//   0,7 s  la verrière se lève et le vent l'arrache
//   1,0 s  le canon puis la fusée sous le siège : vu de dehors, le siège jaillit, l'avion continue seul
//   2,4 s  petit parachute de freinage ; 4,2 s : le pilote se sépare du siège → chute libre (ESPACE : la grande voile),
//          voile automatique si l'on est bas ou si l'avion était criblé
// L'avion abandonné suit sa route puis s'écrase (aviation.js). `ctx.ejection` = { lancer(o), enCours }.
import * as THREE from 'three';
import { OEIL_RAFALE } from './rafale.js';
import { creerSiege, creerVerriere, creerFrein, creerPanache, CHARNIERE, POIGNEE } from './siegeEjectable.js';
import { state } from '../state.js';
import { EN } from '../i18n.js';

export const TEMPS = { poignee: 0.32, tire: 0.55, verriere: 0.7, depart: 1.0, fusee: 0.62, frein: 2.4, separation: 4.2 };
const T = (fr, en) => (EN ? en : fr), lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** mouvement du siège, PUR (tools/test-ejection.mjs) : s = { p, v }, haut = axe du siège, t depuis le départ */
export function pasSiege(s, haut, t, dt) {
  const pousse = t < TEMPS.fusee ? 82 * lisse(0, 0.06, t) : 0, air = 0.85 * lisse(0.18, 1.0, t) + (t > TEMPS.frein - TEMPS.depart ? 1.1 : 0), k = Math.exp(-air * dt);
  for (let i = 0; i < 3; i++) s.v[i] += haut[i] * pousse * dt; s.v[1] -= 9.81 * dt;
  s.v[0] *= k; s.v[2] *= k; s.v[1] *= Math.exp(-Math.min(air, 0.35) * dt); for (let i = 0; i < 3; i++) s.p[i] += s.v[i] * dt; return s;
}

export function createEjection(ctx, { scene, camera, controls, audio, ui }) {
  const O = { enCours: false, phase: null, get t() { return E?.t ?? null; } }; let E = null, siege = null, verriere = null, frein = null, casque = null; const panache = creerPanache(), debris = [];
  scene.add(panache.mesh);
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(), oeil = new THREE.Vector3(OEIL_RAFALE.x, OEIL_RAFALE.y, OEIL_RAFALE.z), HAUT = new THREE.Vector3(0, 1, 0);
  const local = (g, x, y, z, out) => out.set(x, y, z).add(oeil).applyMatrix4(g.matrixWorld), sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  function pieces(group) {
    const m = group.userData.siege?.() ?? null; if (!siege || (m && !siege.vrai)) { siege = creerSiege(m); siege.vrai = !!m; }
    verriere ??= creerVerriere(); frein ??= creerFrein();
    if (!casque) { // casque blanc à visière fumée, posé sur la tête du personnage
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.66), new THREE.MeshLambertMaterial({ color: 0xd9dcd8, side: THREE.DoubleSide })), v = new THREE.Mesh(new THREE.SphereGeometry(0.162, 18, 10, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.32, Math.PI * 0.26), new THREE.MeshPhongMaterial({ color: 0x12161a, specular: 0xffffff, shininess: 120, side: THREE.DoubleSide }));
      casque = new THREE.Group(); casque.add(c, v); casque.visible = false; casque.traverse((o) => { o.frustumCulled = false; Object.assign(o.userData, { noCull: true, noTile: true }); if (o.material) o.material.defines = { NO_SNOW: '' }; }); scene.add(casque);
    }
  }

  /** o : { car, group, sortir(), urgence } ; faux si ce n'est pas possible (l'ancien saut prend le relais) */
  O.lancer = (o) => {
    if (E || !o.car.jet || !o.car.orientation || ctx.inHiFi) return false;
    const L = ctx.updatables; if (L[L.length - 1] !== tick) { L.splice(L.indexOf(tick), 1); L.push(tick); } // (après l'avion : posés au même instant que lui)
    pieces(o.group); o.group.userData.poste?.(true); ctx.selfBodyLoad?.();
    E = { ...o, t: 0, dedans: !o.car.thirdPerson, siegeEnl: false, s: { p: [0, 0, 0], v: [0, 0, 0] }, q: new THREE.Quaternion(), cap: o.car.heading, cote: Math.random() < 0.5 ? -1 : 1, V0: new THREE.Vector3(), Pa: new THREE.Vector3(), cam: new THREE.Vector3(), vise: new THREE.Vector3(), prises: null };
    O.enCours = true; O.phase = 'poignee'; state.ejection = true; if (E.dedans) E.car.regard = { yaw: 0, pitch: -1.02 }; else ctx.cameraLibre = filmer;
    ui?.toast?.(T('💺 ÉJECTION !', '💺 EJECT!'), 1800); return true;
  };

  function detacherVerriere() {
    const g = E.group; g.userData.verriere?.(false); verriere.removeFromParent(); g.updateMatrix(); g.updateMatrixWorld(true); scene.add(verriere); verriere.visible = true;
    debris.push(verriere.d = { o: verriere, base: g, t: 0, libre: false, v: new THREE.Vector3(), w: new THREE.Vector3(-5, 1.6 * E.cote, 1.1 * E.cote), fin: 9 }); audio?.crash?.({ k: 5 });
  }
  function partir() { // le siège quitte l'avion ; le jeu passe du pilote au passager du siège
    const { group: g, s, q } = E; g.updateMatrix(); g.updateMatrixWorld(true); g.getWorldPosition(E.Pa); g.getWorldQuaternion(q); local(g, 0, 0, 0, v1); s.p = v1.toArray();
    E.V0.set(0, 0, -1).applyQuaternion(q).multiplyScalar(Math.max(8, E.car.speed)); s.v = E.V0.toArray(); E.car.regard = null;
    g.userData.siegeVisible?.(false); siege.groupe.removeFromParent(); scene.add(siege.groupe); siege.groupe.visible = true; E.siegeEnl = true;
    E.sortir(); ctx.rideFollow(suivre); ctx.cameraLibre = filmer; audio?.rocket?.(1);
  }
  const suivre = () => (E ? { x: E.s.p[0], y: E.s.p[1] - 1.62, z: E.s.p[2] } : null);

  /** caméra de dehors : d'abord avec l'avion, puis avec le siège */
  function filmer(cam) {
    if (!E) { ctx.cameraLibre = null; return; } const t = E.t - TEMPS.depart, c = E.cote;
    if (t < 0) { E.group.updateMatrix(); E.group.updateMatrixWorld(true); local(E.group, 4.6 * c, 1.3, -5.2 + 0.8 * E.t, E.cam); local(E.group, 0, -0.1, 0.1, E.vise); }
    else {
      const P = v1.fromArray(E.s.p), k = lisse(0.25, 1.15, t), a = E.cap + 0.35 * t * c, R = 5.2 + 0.9 * t; // l'avion au premier plan, puis on tourne autour du siège
      v2.copy(E.Pa); q1.copy(E.q0 ?? E.q); v3.set(4.6 * c, 1.3 + OEIL_RAFALE.y, -4.4 + OEIL_RAFALE.z).applyQuaternion(q1).add(v2); // (l'endroit de la caméra, porté par l'avion)
      E.cam.set(P.x + Math.sin(a + 2.3 * c) * R, P.y - 0.5 + 0.55 * t, P.z + Math.cos(a + 2.3 * c) * R).lerp(v3, 1 - k); E.vise.copy(P).addScaledVector(HAUT, -0.35);
      const se = Math.max(0, 1 - t / 1.4) * 0.09; E.cam.x += Math.sin(E.t * 91) * se; E.cam.y += Math.sin(E.t * 77 + 1) * se;
    }
    const g = sol(E.cam.x, E.cam.z) + 1.5; if (E.cam.y < g) E.cam.y = g; cam.position.copy(E.cam); cam.up.set(0, 1, 0); cam.lookAt(E.vise);
  }

  function pilote() { // le personnage, assis dans le siège, les mains sur la poignée
    const g = siege.groupe, p = v1.set(0, -1.30, 0.13).applyMatrix4(g.matrixWorld); e1.setFromQuaternion(g.quaternion, 'YXZ');
    ctx.selfPose = { x: p.x, y: p.y, z: p.z, yaw: e1.y, pitch: e1.x, roll: e1.z, sit: true, full: true, moto: true, mains: { l: [-0.075, 0.76, -0.40], r: [0.075, 0.76, -0.40] }, apres: coiffer };
  }
  function coiffer(corps) { // une fois le personnage posé pour cette image (selfBody.js) : le casque sur sa tête
    const g = siege.groupe, os = corps.bone?.('Bip01_Head'); casque.visible = !!os; if (os) { os.updateWorldMatrix(true, false); casque.position.setFromMatrixPosition(os.matrixWorld).addScaledVector(v2.set(0, 1, 0).applyQuaternion(g.quaternion), 0.10); casque.quaternion.copy(g.quaternion); }
  }

  function finir() {
    const { s, urgence } = E, h = s.p[1] - sol(s.p[0], s.p[2]); siege.feu.maj(0, 0); frein.visible = false;
    debris.push({ o: siege.groupe, t: 0, libre: true, v: new THREE.Vector3(...s.v).multiplyScalar(0.8).add(v1.set(0, -16, 0)), w: new THREE.Vector3(0.9, 0.5, 0.4), fin: 14 });
    ctx.selfPose = null; ctx.cameraLibre = null; ctx.rideFollow(null); casque.visible = false; E.group.userData.poste?.(false, true); state.ejection = false; O.enCours = false; O.phase = null;
    controls.teleport(s.p[0], Math.max(s.p[1] - 1.62, sol(s.p[0], s.p[2]) + 0.4), s.p[2], E.cap); ctx.setLook?.(E.cap, -0.75); controls.startSkydive(s.v[0], h < 6 ? 0 : s.v[1], s.v[2]); E = null;
    if (urgence || h < 420) { controls.openParachute(); ui?.toast?.(T('🪂 Séparation du siège : voile ouverte. Dirige-toi avec le joystick.', '🪂 Seat separated: canopy open. Steer with the stick.')); } else ui?.toast?.(T('🪂 Séparé du siège, chute libre ! ESPACE (ou SAUT) ouvre le parachute.', '🪂 Clear of the seat, free fall! SPACE (or JUMP) opens the parachute.'));
  }
  function annuler() { if (!E) return; E.car.regard = null; E.group.userData.poste?.(false); siege.groupe.visible = false; if (!debris.length) verriere.visible = false; frein.visible = false; casque.visible = false; siege.feu.maj(0, 0); if (E.siegeEnl) ctx.rideFollow(null); ctx.selfPose = null; ctx.cameraLibre = null; state.ejection = false; O.enCours = false; E = null; }
  ctx.abortRides?.push(annuler);

  const tick = (dt) => {
    const t0 = performance.now() / 1000; panache.maj(dt, t0, innerHeight * Math.min(2, devicePixelRatio) * 0.8, ctx.env?.daylight ?? 1);
    for (let i = debris.length - 1; i >= 0; i--) { // verrière et siège vide : ils tombent
      const d = debris[i]; d.t += dt;
      if (!d.libre) { // verrière : elle s'ouvre sur sa charnière arrière, puis le vent l'emporte
        d.base.updateMatrix(); d.base.updateMatrixWorld(true); local(d.base, ...CHARNIERE, d.o.position); d.base.getWorldQuaternion(d.o.quaternion); const k = Math.min(1, d.t / 0.2); d.o.quaternion.multiply(q2.setFromAxisAngle(v1.set(1, 0, 0), k * k * 0.95));
        if (k >= 1) { d.libre = true; d.v.set(0, 0, -1).applyQuaternion(d.base.quaternion).multiplyScalar(Math.max(8, E?.car.speed ?? 60)).add(v1.set(0, 17, 0).applyQuaternion(d.base.quaternion)); }
      } else { d.v.multiplyScalar(Math.exp(-(d.o === verriere ? 1.5 : 0.25) * dt)); d.v.y -= 9.81 * dt; d.o.position.addScaledVector(d.v, dt); d.o.quaternion.multiply(q2.setFromEuler(e1.set(d.w.x * dt, d.w.y * dt, d.w.z * dt))); }
      if (d.t > d.fin || d.o.position.y < sol(d.o.position.x, d.o.position.z) - 1) { d.o.visible = false; debris.splice(i, 1); }
    }
    if (!E) return; const avant = E.t; E.t += Math.min(dt, 0.05); const t = E.t, g = E.group, passe = (x) => avant < x && t >= x;
    if (!controls.vehicle && !E.siegeEnl) return annuler(); // (mort, voyage : l'avion n'est plus à nous)
    if (t < TEMPS.depart) {
      const tire = lisse(TEMPS.poignee, TEMPS.tire, t); g.userData.poignee?.(tire);
      if (E.dedans) { // les mains vont des commandes à la poignée
        g.updateMatrix(); g.updateMatrixWorld(true); const k = lisse(0, TEMPS.poignee, t), M = ctx.armsHold ?? g.userData.mains?.(); if (M) { const P = (E.prises ??= { l: [...M.l], r: [...M.r], axe: [1, 0, 0], axeR: [1, 0, 0] });
          for (const [c, x] of [['l', -0.034], ['r', 0.034]]) { local(g, POIGNEE[0] + x, POIGNEE[1] + 0.055 + 0.07 * tire, POIGNEE[2] + 0.05 * tire, v1); P[c] = v2.fromArray(M[c]).lerp(v1, k).toArray(); } v1.set(1, 0, 0).transformDirection(g.matrixWorld).toArray(P.axe); P.axeR = P.axe; P.corps = !!g.userData.corps?.(); if (P.corps) g.userData.tenir(P); ctx.armsHold = P; }
      }
      if (passe(TEMPS.tire)) { audio?.crash?.({ k: 2.5 }); if (E.dedans) E.car.regard = { yaw: 0, pitch: 0.30 }; }
      if (passe(TEMPS.verriere)) { O.phase = 'verriere'; detacherVerriere(); }
      if (!E.dedans && t < TEMPS.verriere) { g.userData.verriere?.(false); verriere.parent !== scene && scene.add(verriere); verriere.visible = true; g.updateMatrix(); g.updateMatrixWorld(true); local(g, ...CHARNIERE, verriere.position); g.getWorldQuaternion(verriere.quaternion); } // (encore fermée)
      if (!E.dedans) { g.updateMatrix(); g.updateMatrixWorld(true); siege.groupe.parent !== scene && scene.add(siege.groupe); siege.groupe.visible = true; g.userData.siegeVisible?.(false); local(g, 0, 0, 0, siege.groupe.position); g.getWorldQuaternion(siege.groupe.quaternion); siege.groupe.updateMatrix(); siege.groupe.updateMatrixWorld(true); pilote(); }
      return;
    }
    if (!E.siegeEnl) { O.phase = 'depart'; partir(); E.q0 = E.q.clone(); }
    // (à l'image du départ, il est encore dans l'avion : tous deux avancent à partir de la suivante)
    const neuf = !E.parti, k = t - TEMPS.depart; E.parti = true; if (neuf) dt = 0; v1.set(0, 1, 0).applyQuaternion(E.q); pasSiege(E.s, v1.toArray(), k, Math.min(dt, 0.05));
    if (E.s.p[1] < sol(E.s.p[0], E.s.p[2]) + 1.4) { E.s.p[1] = sol(E.s.p[0], E.s.p[2]) + 1.7; return finir(); }
    E.Pa.addScaledVector(E.V0, Math.min(dt, 0.05)); E.V0.y -= 9.81 * dt * 0.4; // (l'avion, pour la caméra)
    // le siège se redresse, un peu ballotté
    e1.set(0.10 * Math.sin(k * 5.3) * Math.exp(-k * 0.5) - 0.12, E.cap, 0.13 * Math.sin(k * 4.1 + 1) * Math.exp(-k * 0.4), 'YXZ'); E.q.slerp(q1.setFromEuler(e1), 1 - Math.exp(-(k < 0.35 ? 0.2 : 2.4) * dt)); e1.order = 'XYZ';
    const G = siege.groupe; G.position.fromArray(E.s.p); G.quaternion.copy(E.q); G.updateMatrix(); G.updateMatrixWorld(true); pilote();
    const feu = k < TEMPS.fusee ? 1 : Math.max(0, 1 - (k - TEMPS.fusee) / 0.14); siege.feu.maj(feu * lisse(0.02, 0.34, k), t0); // (le jet grandit à mesure que le siège sort du poste)
    if (feu > 0.05) for (let i = 0; i < 4; i++) { v1.set((i % 2 ? 0.13 : -0.13), -1.5 - i * 0.35, 0.12).applyMatrix4(G.matrixWorld); v2.fromArray(E.s.v).multiplyScalar(0.72).addScaledVector(v3.set(0, 1, 0).applyQuaternion(E.q), -26); v2.x += (Math.random() - 0.5) * 7; v2.z += (Math.random() - 0.5) * 7; panache.souffler(v1, v2, t0 - i * 0.004, 0.9 + Math.random() * 0.6, 1.5 + Math.random(), 1); }
    if (passe(TEMPS.frein)) { O.phase = 'frein'; frein.parent !== scene && scene.add(frein); audio?.crash?.({ k: 2, frole: true }); }
    if (t > TEMPS.frein) { const o = lisse(TEMPS.frein, TEMPS.frein + 0.35, t); frein.visible = true; v1.set(0, 0.2, 0.7).applyMatrix4(G.matrixWorld); frein.position.copy(v1); v2.fromArray(E.s.v).multiplyScalar(-1).normalize(); frein.quaternion.setFromUnitVectors(HAUT, v2); frein.scale.set(0.3 + 0.7 * o, 0.4 + 0.6 * o, 0.3 + 0.7 * o); }
    if (t > TEMPS.separation || (t > 2.6 && E.s.v[1] < -4 && E.s.p[1] - sol(E.s.p[0], E.s.p[2]) < 90)) finir();
  };
  ctx.updatables.push(tick);
  return (ctx.ejection = O);
}
