import * as THREE from 'three';
import { emoteDe } from '../../../shared/emotes.js';

// EMOTES DES HUMAINS SCULPTÉS (palier Bas, ou avatar pas encore chargé) : mêmes gestes que
// les avatars réalistes (avatars.js), écrits sur les quelques os de human.js. À appeler
// juste après `human.animate`. Sans emote : ne touche à rien.
let geoPoing = null, matPeau = null;
function poing() { // majeur tendu, posé au bout de l'avant-bras (les humains sculptés n'ont pas de doigts)
  geoPoing ??= [new THREE.SphereGeometry(0.06, 8, 6), new THREE.CapsuleGeometry(0.021, 0.14, 2, 6)];
  matPeau ??= new THREE.MeshLambertMaterial({ color: 0xcf9f7c });
  const g = new THREE.Group(), a = new THREE.Mesh(geoPoing[0], matPeau), b = new THREE.Mesh(geoPoing[1], matPeau);
  b.position.y = -0.12;
  g.add(a, b);
  g.position.y = -0.3;
  g.scale.setScalar(1.25);
  g.traverse((o) => { o.userData.noShadow = true; });
  return g;
}
// Les bras ne sont pas enfants du tronc (human.js) : quand le buste se penche, on le fait
// pivoter AUX HANCHES et l'on emmène les épaules avec lui — sinon les bras restent en l'air.
const HANCHE = new THREE.Vector3(0, 0.95, 0), _v = new THREE.Vector3();
function pencher(u, torso, bras) {
  u.emEpaules ??= bras.map((b) => b.position.clone());
  const q = torso.quaternion;
  torso.position.copy(HANCHE).sub(_v.copy(HANCHE).applyQuaternion(q));
  bras.forEach((b, i) => {
    b.position.copy(u.emEpaules[i]).sub(HANCHE).applyQuaternion(q).add(HANCHE);
    b.quaternion.premultiply(q);
  });
}
export function poseSculpte(h, em, now = performance.now()) {
  const u = h.group.userData, m = h.mesh;
  if (!m || !h.legL) return;
  if ((em | 0) !== (u.emVu | 0)) { u.emVu = em | 0; u.emT0 = now; }
  const E = emoteDe(em);
  if (!E) {
    if (u.emPose) { // on rend le corps comme on l'a trouvé (animate reprend bras et jambes)
      u.emPose = false; m.position.y = 0;
      for (const b of [h.torso, h.armL, h.armR, h.legL, h.legR]) { b.rotation.y = b.rotation.z = 0; }
      h.torso.rotation.x = 0; m.rotation.y = 0;
      h.torso.position.set(0, 0, 0);
      [h.armL, h.armR].forEach((b, i) => u.emEpaules && b.position.copy(u.emEpaules[i]));
      for (const p of u.emPoings ?? []) p.visible = false;
    }
    return;
  }
  u.emPose = true;
  const t = (now - u.emT0) / 1000, k = Math.min(1, t / 0.25), S = Math.sin, id = E.id;
  const { armL, armR, foreL, foreR, legL, legR, torso } = h;
  m.position.y = 0; m.rotation.y = 0;
  torso.rotation.set(0, 0, 0);
  for (const b of [armL, armR, legL, legR]) b.rotation.set(0, 0, 0);
  foreL.rotation.x = foreR.rotation.x = 0.12;
  for (const p of u.emPoings ?? []) p.visible = id === 'doigt';
  if (id === 'salut') { armR.rotation.set(0, 0, 2.5 * k); foreR.rotation.x = 0.2; armR.rotation.z += 0.28 * S(t * 9) * k; }
  else if (id === 'bravo') { armL.rotation.set(1.15 * k, 0, 0.22 + 0.16 * S(t * 16)); armR.rotation.set(1.15 * k, 0, -0.22 - 0.16 * S(t * 16)); foreL.rotation.x = foreR.rotation.x = 0.75; }
  else if (id === 'rire') { torso.rotation.x = -0.5 * k + 0.07 * S(t * 15); armL.rotation.x = armR.rotation.x = 0.75 * k; foreL.rotation.x = foreR.rotation.x = 0.9; m.position.y = -0.02 + 0.015 * S(t * 15); }
  else if (id === 'doigt') {
    u.emPoings ??= [h.foreR, h.foreL].map((f) => { const p = poing(); f.add(p); return p; });
    const c = 0.12 * Math.max(0, S(t * 11));
    armR.rotation.set((1.9 + c) * k, 0, 0.5 * k); foreR.rotation.x = 1.15 * k;
    u.emPoings[1].visible = t > 1.15;
    if (t > 1.15) { const k2 = Math.min(1, (t - 1.15) / 0.25); armL.rotation.set((1.9 + c) * k2, 0, -0.5 * k2); foreL.rotation.x = 1.15 * k2; }
  } else if (id === 'montrer') { armR.rotation.x = 1.52 * k; foreR.rotation.x = 0.03; }
  else if (id === 'assis') { m.position.y = -0.76 * k; legL.rotation.set(1.5 * k, 0, -0.42 * k); legR.rotation.set(1.5 * k, 0, 0.42 * k); armL.rotation.x = armR.rotation.x = 0.55 * k; foreL.rotation.x = foreR.rotation.x = 0.35; }
  else { // danses : même mesure, trois caractères
    const w = id === 'danse3' ? 9.5 : id === 'danse2' ? 6.2 : 7.6, a = S(t * w), b = S(t * w * 0.5);
    m.position.y = 0.05 * Math.abs(a) - 0.03; m.rotation.y = 0.35 * b;
    torso.rotation.set(id === 'danse3' ? -0.22 + 0.22 * a : 0, 0, 0.1 * b);
    legL.rotation.x = 0.32 * Math.max(0, a); legR.rotation.x = 0.32 * Math.max(0, -a);
    if (id === 'danse1') { armL.rotation.set(1.3 + 0.9 * a, 0, -0.35); armR.rotation.set(1.3 - 0.9 * a, 0, 0.35); foreL.rotation.x = foreR.rotation.x = 0.9; }
    else if (id === 'danse2') { armL.rotation.set(0.5, 0, -0.9 - 0.5 * b); armR.rotation.set(2.2 + 0.4 * b, 0, 0.5); foreL.rotation.x = 1; foreR.rotation.x = 0.4 + 0.3 * a; }
    else { armL.rotation.set(2.6 + 0.35 * a, 0, -0.35); armR.rotation.set(2.6 - 0.35 * a, 0, 0.35); foreL.rotation.x = foreR.rotation.x = 0.35; }
  }
  pencher(u, torso, [armL, armR]);
}
