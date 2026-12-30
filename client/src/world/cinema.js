// CAMÉRA CINÉMA (27/12/2026, Polo : « une caméra cinématographique avec plusieurs vues et mouvements ») : on joue comme
// d'habitude et le jeu se filme tout seul, un plan après l'autre — passage devant une caméra posée, aile, travelling,
// grue, téléobjectif, vue large… F9, menu ☰ → Jouer → 🎥, menu N ; toucher l'écran, H ou CAM = plan suivant.
// La caméra du jeu n'est empruntée que le temps du rendu (`ctx.cameraLibre`, main.js) : pilotage, tirs, interactions et
// réseau gardent les yeux du joueur. Rien n'est chargé, rien n'est envoyé.
import * as THREE from 'three';
import { clearFraction } from '../player/chase.js';
import { state } from '../state.js';
import { EN } from '../i18n.js';

const T = (fr, en) => (EN ? en : fr), borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = (t) => { t = borne(t, 0, 1); return t * t * (3 - 2 * t); };
const RAD = Math.PI / 180;
/** champ (degrés) pour qu'un sujet de taille L vu à la distance d tienne `part` de la hauteur, PUR */
export const champ = (L, d, part, min, max) => borne((2 * Math.atan(L / (2 * part * Math.max(0.5, d)))) / RAD, min, max);
/** ordre des plans : tous passent avant qu'un seul revienne, jamais deux fois le même de suite, PUR */
export function tirage(noms, hasard = Math.random) { let sac = [], der = null; return () => { if (!sac.length) { sac = [...noms]; for (let i = sac.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [sac[i], sac[j]] = [sac[j], sac[i]]; } if (sac.length > 1 && sac[sac.length - 1] === der) sac.unshift(sac.pop()); } return (der = sac.pop()); }; }

// Un plan = { d : durée, sol : repère couché (vrai) ou lié à la machine, pose(S, t, c) → pose E.pos, E.vise, rend le champ }.
// S = sujet : P (centre), V (vitesse, m/s), v (norme), L (taille) ; l(x, y, z, out) = point du repère du sujet (−z devant),
// en multiples de sa taille ; c = ±1, le côté filmé ; t = temps du plan ; S.m = mémoire du plan.
const attache = (d, sol, a, b, f0, f1 = f0) => ({ d, sol, pose(S, t, c, E) { const k = doux(t / d); S.l(c * (a[0] + (b[0] - a[0]) * k), a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, E.pos); S.l(c * (a[3] + (b[3] - a[3]) * k), a[4] + (b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k, E.vise); return f0 + (f1 - f0) * k; } });
const orbite = (d, r, h0, h1, tour, f, sol = true) => ({ d, sol, pose(S, t, c, E) { const a = (S.m.a ??= c * (0.5 + Math.random() * 1.6)) + c * tour * t; S.l(Math.sin(a) * r, h0 + (h1 - h0) * doux(t / d), Math.cos(a) * r, E.pos); E.vise.copy(S.P); return f; } });
const passage = (d, avance, cote, haut, part, min, max) => ({ d, fixe: true, pose(S, t, c, E) { // caméra posée au bord de la route : le sujet arrive, passe, s'éloigne
  if (!S.m.p) { const q = Math.max(avance * S.L, S.v * d * 0.42), n = S.v > 1 ? E.a.copy(S.V).divideScalar(S.v) : S.l(0, 0, -1, E.a).sub(S.P).normalize(); S.m.p = S.P.clone().addScaledVector(n, q); S.m.p.x += -n.z * c * cote * S.L; S.m.p.z += n.x * c * cote * S.L; S.m.p.y += haut * S.L; }
  E.pos.copy(S.m.p); E.vise.copy(S.P); return champ(S.L, E.pos.distanceTo(S.P), part, min, max); } });
/** L'AVION QUI ARRIVE DE LOIN (30/12/2026, Polo : « il faut qu'elle dure plus longtemps, qu'on le voie passer à côté ») : la caméra est posée
 *  `T` secondes plus loin sur sa route, à quelques envergures ; tant qu'il n'est qu'un point, elle se recale sur son cap, pour qu'il passe tout près même s'il vire */
const survol = (d, T, cote, haut, part, min, max) => ({ d, fixe: true, loin: true, son: true, pose(S, t, c, E) {
  const m = S.m, n = S.v > 1 ? E.a.copy(S.V).divideScalar(S.v) : S.l(0, 0, -1, E.a).sub(S.P).normalize(), reste = T - t, dt = Math.min(0.1, t - (m.t ?? t)); m.t = t;
  if (!m.p || reste > 1.3) { const q = Math.max(3 * S.L, S.v * Math.max(0.1, m.p ? reste : T)), h = Math.hypot(n.x, n.z) || 1, x = S.P.x + n.x * q - (n.z / h) * c * cote * S.L, y = S.P.y + n.y * q + haut * S.L, z = S.P.z + n.z * q + (n.x / h) * c * cote * S.L; if (!m.p) m.p = new THREE.Vector3(x, y, z); else m.p.lerp(v3.set(x, y, z), 1 - Math.exp(-1.6 * dt)); }
  E.pos.copy(m.p); E.vise.copy(S.P); return champ(S.L, E.pos.distanceTo(S.P), part, min, max); } });
const v3 = new THREE.Vector3(), SON = 340;
/** CE QU'ON ENTEND D'ICI : le son part de l'appareil et met son temps. `H` = [t, x, y, z, …] du passé ; rend l'instant d'émission entendu à `t` au
 *  point p, ou null si rien n'est encore arrivé (plus vite que le son, l'avion passe en silence, puis claque). PUR (tools/test-cinema.mjs) */
export function entendu(H, t, p, c = SON) {
  for (let i = H.length - 4; i >= 0; i -= 4) if ((t - H[i]) * c >= Math.hypot(H[i + 1] - p.x, H[i + 2] - p.y, H[i + 3] - p.z)) return i;
  return null;
}
const large = (d, r, h, f, vit) => ({ d, sol: true, pose(S, t, c, E) { const a = (S.m.a ??= c * (1.1 + Math.random() * 0.7)) + c * vit * t; S.l(Math.sin(a) * r, h, Math.cos(a) * r, E.pos); E.vise.copy(S.P); E.vise.y += 0.03 * r * S.L; return f; } });
export const PLANS = {
  avion: { passage: survol(14, 6.5, 1.5, 0.22, 0.34, 5, 62), aile: attache(6.5, false, [0.72, 0.17, 0.62, -0.5, 0.02, -1.2], [0.60, 0.10, 0.70, -0.4, 0.02, -1.4], 58), orbite: orbite(8, 1.6, 0.10, 0.45, 0.26, 40), nez: attache(5.5, false, [0.32, -0.10, -1.45, 0, 0.02, 0], [0.62, 0.12, -1.15, 0, 0.04, 0.1], 38), derive: attache(5.5, false, [0.05, 0.44, 0.86, 0, 0.04, -2.2], [-0.05, 0.36, 0.80, 0, 0.02, -2.2], 66), escorte: large(7, 7, 0.9, 11, 0.045), dessus: attache(5.5, true, [0.35, 2.9, 0.5, 0, 0, -0.4], [-0.35, 2.2, 0.2, 0, 0, -0.5], 46), large: large(7, 24, 4.5, 24, 0.03) },
  auto: { passage: passage(4.6, 3.5, 0.95, -0.06, 0.36, 12, 62), roue: attache(5, false, [0.46, -0.02, 0.62, 0.20, 0.02, -2], [0.40, 0.0, 0.50, 0.24, 0.02, -2], 62), orbite: orbite(7, 1.75, 0.22, 0.50, 0.30, 44), avant: attache(5, false, [0.20, -0.02, -1.45, 0, 0.02, 0], [0.55, 0.16, -1.25, 0, 0.02, 0], 40), escorte: attache(6, true, [3.6, 0.12, -0.6, 0, 0, 0], [3.2, 0.25, 0.7, 0, 0, 0], 21), grue: attache(6.5, true, [0.35, 0.05, 1.5, 0, 0.05, -1], [0.1, 1.9, 2.6, 0, 0, -1.6], 54), drone: attache(5.5, true, [0.6, 4.4, 1.6, 0, 0, -0.5], [-0.6, 5.0, 0.6, 0, 0, -0.8], 42) },
  pied: { trepied: passage(6, 1.9, 0.9, 0.12, 0.30, 16, 46), recul: attache(6, true, [0.35, 0.05, -1.75, 0, 0.12, 0], [0.75, 0.22, -1.5, 0, 0.12, 0], 40), orbite: orbite(8, 1.7, 0.12, 0.45, 0.24, 42), portrait: attache(5, true, [0.42, 0.42, -0.72, 0, 0.40, 0], [0.62, 0.42, -0.52, 0, 0.40, 0], 32), grue: attache(7, true, [0.4, -0.3, 1.5, 0, 0.1, -1], [0.1, 2.6, 2.9, 0, 0.1, -2], 52), large: large(7, 11, 2.2, 17, 0.05), ras: attache(5, true, [0.55, -0.42, 1.15, 0, 0.2, -0.6], [0.25, -0.40, 1.3, 0, 0.25, -0.8], 58) },
};
const CSS = `#cinema-ui{position:fixed;inset:0;z-index:40;pointer-events:none;display:none}body.cinema #cinema-ui{display:block}
#cinema-ui i{position:absolute;left:0;right:0;height:7.5vh;background:#000}#cinema-ui i:first-child{top:0}#cinema-ui i:nth-child(2){bottom:0}
#cinema-ui div{position:absolute;top:calc(7.5vh + 10px);right:calc(12px + env(safe-area-inset-right));display:flex;gap:8px;opacity:.85;transition:opacity .6s}#cinema-ui.calme div{opacity:.16}
#cinema-ui button{pointer-events:auto;min-width:46px;height:42px;padding:0 12px;border-radius:21px;border:1px solid #fff5;background:#0009;color:#fff;font:600 14px system-ui}
body.cinema:not(.cinema-panneau)>div:not(#app):not(#cinema-ui):not(#touch-ui),body.cinema:not(.cinema-panneau) #hud{opacity:0!important}
body.cinema:not(.cinema-panneau)>button{opacity:.13!important}
body.cinema:not(.cinema-panneau) #touch-ui{opacity:.13;transition:opacity .5s}body.cinema:not(.cinema-panneau) #touch-ui:active{opacity:.4}`;

export function createCinema(ctx, { controls, ui, corps, audio = {} }) {
  const E = { pos: new THREE.Vector3(), vise: new THREE.Vector3(), a: new THREE.Vector3() }, S = { P: new THREE.Vector3(), V: new THREE.Vector3(), v: 0, L: 2, m: {} };
  const q = new THREE.Quaternion(), qs = new THREE.Quaternion(), qp = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), der = new THREE.Vector3(1e9, 0, 0), v0 = new THREE.Vector3(), d0 = new THREE.Vector3();
  let on = false, genre = null, tirer = null, nom = null, plan = null, t = 0, cote = 1, cache = 0, essais = 0, dos = null, calme = 0, vu = 0, bouche = false, T0 = 0;
  const boite = document.createElement('div'); boite.id = 'cinema-ui'; boite.innerHTML = '<i></i><i></i><div><button data-c="suite">⏭</button><button data-c="fin">✕</button></div>'; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st); document.body.append(boite);
  boite.querySelector('[data-c=suite]').onclick = (e) => { e.stopPropagation(); C.suivant(); }; boite.querySelector('[data-c=fin]').onclick = (e) => { e.stopPropagation(); C.basculer(false); };
  S.l = (x, y, z, out) => out.set(x, y, z).multiplyScalar(S.L).applyQuaternion(plan?.sol ? qp : qs).add(S.P);
  const possible = () => !(ctx.inHiFi || state.killcam || state.photoMode || state.tournage || state.tagMode || state.rangeSession || state.miniGame || ctx.dansCoco);

  // ---------- le son de la caméra posée : silence, bang, puis le grondement qui s'éloigne
  const H = []; let tH = 0, oui;
  function noter(dt) { tH += dt; H.push(tH, S.P.x, S.P.y, S.P.z); while (H.length > 4 && tH - H[0] > 16) H.splice(0, 4); }
  function ecouter(cam) {
    const i = plan?.son && genre === 'avion' && !controls.vehicle?.remoteControl ? entendu(H, tH, E.pos) : undefined; if (i === undefined) { if (oui !== undefined) { oui = undefined; audio.engineLoin?.(null); } return; }
    if (i === null) { oui = null; audio.engineLoin?.({ vol: 0, ton: 1, lp: 400, pan: 0 }); return; }
    const j = Math.max(0, i - 8), k = Math.min(H.length - 4, j + 8), dte = Math.max(1e-3, H[k] - H[j]), vx = (H[k + 1] - H[j + 1]) / dte, vy = (H[k + 2] - H[j + 2]) / dte, vz = (H[k + 3] - H[j + 3]) / dte; // (vitesse au départ du son)
    v0.set(H[i + 1], H[i + 2], H[i + 3]).sub(E.pos); const D = v0.length() || 1, vr = (vx * v0.x + vy * v0.y + vz * v0.z) / D, M = Math.hypot(vx, vy, vz) / SON;
    if (oui === null && M > 0.98 && t > 1) { audio.bang?.(Math.min(1.15, 0.35 + 26 / (20 + D))); navigator.vibrate?.(60); } oui = 1;
    const loin = Math.min(1, D / 2600), dr = v0.set(1, 0, 0).applyQuaternion(cam.quaternion), px = (H[i + 1] - E.pos.x) * dr.x + (H[i + 2] - E.pos.y) * dr.y + (H[i + 3] - E.pos.z) * dr.z;
    audio.engineLoin?.({ vol: 1.15 / (1 + (D / 150) ** 1.25), ton: Math.max(0.55, Math.min(1.45, SON / Math.max(120, SON + vr))), lp: 500 + 12000 * (1 - loin) ** 5, pan: Math.max(-0.85, Math.min(0.85, px / (D + 15))) });
  }
  function sujet(dt) {
    const v = controls.vehicle, p = controls.position, g = v?.plane ? 'avion' : v ? 'auto' : 'pied'; if (g !== genre) { genre = g; tirer = tirage(Object.keys(PLANS[g])); plan = null; der.set(1e9, 0, 0); }
    S.L = g === 'avion' ? (v.jet ? 15.3 : v.helico ? 14 : v.remoteControl ? 2.2 : 9) : g === 'auto' ? (v.moto || v.bike ? 2.3 : 4.5) : 1.75;
    S.P.set(p.x, p.y + (g === 'avion' ? (v.jet || v.helico ? 2.1 : 1) : g === 'auto' ? 0.7 : 0.95), p.z);
    if (ctx.selfPose?.x != null && g === 'pied') S.P.set(ctx.selfPose.x, ctx.selfPose.y + 0.95, ctx.selfPose.z);
    const saut = der.distanceToSquared(S.P) > (60 + 900 * dt) ** 2; if (saut) { plan = null; S.V.set(0, 0, 0); H.length = 0; } else if (dt > 0) S.V.lerp(v0.copy(S.P).sub(der).divideScalar(dt), 1 - Math.exp(-5 * dt)); der.copy(S.P); S.v = S.V.length();
    if (g === 'avion' && v.orientation) q.copy(v.orientation); else { const cap = v ? v.heading ?? controls.yaw : S.v > 0.8 ? Math.atan2(-S.V.x, -S.V.z) : ctx.selfPose?.yaw ?? controls.yaw; q.setFromEuler(eu.set(v?.slopePitch ?? 0, cap, v?.slopeRoll ?? 0)); }
    if (!plan) { qs.copy(q); } else qs.slerp(q, 1 - Math.exp(-(g === 'avion' ? 5 : 3.2) * dt)); eu.setFromQuaternion(qs, 'YXZ'); qp.setFromEuler(eu.set(0, eu.y, 0)); // (qp : le même cap, à plat)
  }
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  function degage() { // rien entre la caméra et le sujet ? (murs et relief ; en l'air, le relief seulement)
    d0.copy(E.pos).sub(S.P); const D = d0.length(), haut = S.P.y - sol(S.P.x, S.P.z) > 130, n = Math.max(1, Math.ceil(D / 4)); if (haut) { for (let i = 1; i <= 14; i++) { v0.copy(S.P).addScaledVector(d0, i / 14); if (v0.y < sol(v0.x, v0.z) + 0.5) return false; } return true; }
    const de = Math.min(D * 0.5, S.L * 0.62) / D; for (let i = 0; i < n && i < 60; i++) { const a = de + (1 - de) * (i / n); v0.copy(S.P).addScaledVector(d0, a); if (clearFraction(ctx, v0, (d0.x * (1 - de)) / n, (d0.y * (1 - de)) / n, (d0.z * (1 - de)) / n) < 1) return false; } return true;
  }
  function couper() { for (let i = 0; i < 6; i++) { nom = tirer(); plan = PLANS[genre][nom]; if (nom === 'passage' && S.v < 3) continue; if (genre === 'avion' && nom === 'passage' && S.v < 12) continue; if (genre === 'avion' && nom === 'dessus' && S.P.y - sol(S.P.x, S.P.z) < 4) continue; cote = -cote; t = 0; cache = 0; vu = 0; S.m = {}; qs.copy(q); plan.pose(S, 0, cote, E); relever(); if (degage()) return; } essais++; }
  function relever() { const h = sol(E.pos.x, E.pos.z) + (genre === 'avion' ? 1.6 : 0.32); if (E.pos.y < h) E.pos.y = h; }

  // étiquettes flottantes et balises : hors de l'image, le temps du rendu (comme au tournage)
  const reperes = [], caches = []; let trouve = 0;
  function chercher() { reperes.length = 0; ctx.scene.traverse((o) => { if (o.userData.repereJeu || (o.isSprite && (o.material.depthTest === false || o.userData.etiquette))) reperes.push(o); }); }
  filmer.fin = () => { for (const o of caches) o.visible = true; caches.length = 0; };
  function filmer(cam, dt) {
    if (!on) return; if ((trouve -= dt) < 0) { trouve = 12; chercher(); } for (const o of reperes) if (o.visible) { o.visible = false; caches.push(o); } if (!plan) couper(); T0 += dt;
    const f = plan.pose(S, t, cote, E); relever();
    if ((vu -= dt) < 0) { vu = 0.2; bouche = !degage(); } cache = bouche ? cache + dt : 0;
    const D = E.pos.distanceTo(S.P), tremble = 0.0016 * f; // caméra d'épaule : à peine vivante
    cam.position.copy(E.pos); cam.up.set(0, 1, 0); if (genre === 'avion' && !plan.sol && !plan.fixe) cam.up.applyQuaternion(qs);
    E.vise.x += Math.sin(T0 * 1.7) * tremble * D * 0.1; E.vise.y += Math.sin(T0 * 2.3 + 1) * tremble * D * 0.08; cam.lookAt(E.vise); cam.fov = f; cam.zoom = 1; cam.near = borne(D * 0.03, 0.08, 2.5); cam.updateMatrixWorld?.(); ecouter(cam);
    t += dt; if (t > plan.d || cache > 0.5 || (plan.fixe && !plan.loin && t > 1.5 && D > S.L * 26)) plan = null;
  }
  ctx.updatables.push((dt) => {
    if (!on) return; if (!possible()) return C.basculer(false);
    sujet(dt); noter(dt); if (!ctx.ejection?.enCours) ctx.cameraLibre = filmer; document.body.classList.toggle('cinema-panneau', !!state.overlayOpen); if ((calme -= dt) < 0) boite.classList.add('calme');
    if (controls.vehicle && !controls.vehicle.thirdPerson && !controls.vehicle.remoteControl && !controls.vehicle.bike) { dos ??= controls.vehicle; controls.vehicle.thirdPerson = true; } // (vu de dehors : habitacle fermé)
  });
  const reveil = () => { calme = 2.5; boite.classList.remove('calme'); }; addEventListener('pointerdown', () => on && reveil(), true);
  const C = { get on() { return on; }, get plan() { return nom; }, get genre() { return genre; }, PLANS,
    suivant() { reveil(); plan = null; }, choisir(n) { nom = n; plan = PLANS[genre]?.[n] ?? null; t = 0; S.m = {}; cache = 0; }, // (choisir : banc)
    basculer(v = !on) {
      if (v === on) return; if (v && !possible()) return ui?.toast?.(T('🎥 La caméra cinéma ne marche pas ici', '🎥 The cinema camera doesn’t work here'));
      on = v; state.cinema = on; document.body.classList.toggle('cinema', on); document.body.classList.remove('cinema-panneau');
      if (on) { corps?.(); genre = null; plan = null; reveil(); ui?.toast?.(T('🎥 Caméra cinéma : continue à jouer, elle te filme.', '🎥 Cinema camera: keep playing, it films you.')); }
      else { if (ctx.cameraLibre === filmer) ctx.cameraLibre = null; oui = undefined; H.length = 0; audio.engineLoin?.(null); if (dos && dos === controls.vehicle) dos.thirdPerson = false; dos = null; }
    } };
  addEventListener('lyon:cinema', () => C.basculer());
  return (ctx.cinema = C);
}
