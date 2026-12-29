// LA BAGARRE (riposte.js) : un costaud arrivé dans le dos te pousse, tu tombes sur les fesses, ton arme t'échappe. Il
// cogne ; en martelant E (ou le bouton) tu te dégages et tu le mets par terre. Sinon il ramasse ton arme et te frappe
// avec la crosse, ta vue se ferme. Minutage et bornes : BAGARRE et creerLutte (shared/riposte.js). Tout est local ; les
// coups sont des `ouch`, la mort vient du serveur, comme partout.
import * as THREE from 'three';
import { EN } from '../i18n.js';
import { BAGARRE as B, creerLutte } from '../../../shared/riposte.js';
import { habillerArme } from '../player/armesGlb.js';
import { buildWeaponModel } from '../player/weapon.js';
import { armeDePoing } from './riposteHommes.js';

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), lisse = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

export function createBagarre(ctx, T, { controls, weapon, state, audio, coup, dire, onDegage, onFin }) {
  const voile = document.createElement('div'); voile.id = 'riposte-voile'; const btn = document.createElement('button'); btn.id = 'riposte-lutte'; btn.type = 'button'; const tactile = globalThis.matchMedia?.('(pointer: coarse)').matches;
  btn.innerHTML = `${tactile ? '✊ ' : '<b>E</b>'}<em style="font-style:normal"></em><span><i></i></span>`; btn.querySelector('em').textContent = EN ? (tactile ? 'Tap to break free!' : 'Mash to break free!') : tactile ? 'Tape pour te dégager !' : 'Martèle pour te dégager !'; document.body.append(voile, btn);
  let S = null; const appui = () => { if (!S || S.gagne != null || S.t < B.chute) return; S.lutte.appui(S.t); navigator.vibrate?.(12); };
  for (const t of ['touchstart', 'mousedown', 'pointerdown']) btn.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); if (t === 'pointerdown') appui(); }, { passive: false });
  addEventListener('keydown', (e) => { if (!S || e.target?.closest?.('input, textarea')) return; if (['KeyE', 'Space'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) appui(); } }, true);

  const arme = () => { if (!state.weaponEquipped) return null; const id = weapon.id; if (!id || ['quenelle', 'grenade'].includes(id)) return null; const g = new THREE.Group(), m = id === 'akimbo' ? armeDePoing() : buildWeaponModel(id); if (id !== 'akimbo') habillerArme(m, id, { loin: true }); m.position.set(0, 0, 0); g.add(m); g.rotation.order = 'YXZ'; g.traverse((o) => { o.userData.noCull = true; }); g.userData.noTile = true; return { id, g }; };

  /** H : le costaud, tout contre le joueur */
  function commencer(H) {
    if (S) return false; const p = controls.position, g = H.h.group.position, dx = p.x - g.x, dz = p.z - g.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, y0 = p.y;
    let k = 0; for (const e of [0.4, 0.8, 1.2]) if (!T.mur(p.x + ux * e, p.z + uz * e, p.y, 0.35) && Math.abs(T.sol(p.x + ux * e, p.z + uz * e, p.y) - p.y) < 0.5) k = e; else break; // (jamais dans un mur ni dans le fleuve)
    const x = p.x + ux * k, z = p.z + uz * k, A = arme();
    S = { H, t: 0, x0: p.x, z0: p.z, x, z, y0, y: T.sol(x, z, p.y), ux, uz, yaw0: controls.yaw, pitch0: controls.pitch, A, lutte: creerLutte(1), prochain: B.poings, n: 0, gagne: null, ferme: 0, veut: 0, choc: 0, roule: 0 };
    if (A) { ctx.rangerArme?.(); const cote = [uz * 0.75 + ux * 0.35, -ux * 0.75 + uz * 0.35], ax = x + cote[0], az = z + cote[1]; S.sol = [ax, T.sol(ax, az, y0) + 0.06, az]; S.dArme = [p.x - ux * 0.1, p.y + 1.15, p.z - uz * 0.1]; ctx.scene.add(A.g); }
    ctx.auTapis = true; ctx.rideFollow?.(suivre); voile.classList.add('on'); btn.classList.add('on'); audio.thud?.(); navigator.vibrate?.([60, 30, 90]); coup(4, 'costaud'); dire('pousse', H, true); H.geste = true; H.armer(null); H.apres = () => { if (!S || H.h.isAvatar || !S.bras) return; H.h.armR.rotation.x = S.bras[0]; H.h.armL.rotation.x = S.bras[1]; }; return true;
  }
  // l'œil : on part en arrière, on finit assis, les coudes au sol, tourné vers lui
  const suivre = () => {
    if (!S) return null; const k = lisse(S.t / B.chute), r = S.gagne != null ? 1 - lisse((S.t - S.gagne) / B.releve) : 1, j = k * r, c = S.choc;
    return { x: S.x0 + (S.x - S.x0) * k, y: S.y0 + (S.y - S.y0) * k, z: S.z0 + (S.z - S.z0) * k, eye: 1.62 - 0.96 * j - Math.sin(Math.min(1, S.t / B.chute) * Math.PI) * 0.1 + c * 0.03, pitch: -c * 0.16, yawAdd: S.roule * c * 0.2, roll: S.roule * (c * 0.22) + Math.sin(k * Math.PI) * 0.28 };
  };
  const voir = (dt) => { // la tête suit celui qui cogne
    const g = S.H.h.group.position, p = controls.position, a = Math.atan2(p.x - g.x, p.z - g.z), e = Math.atan2(Math.sin(a - controls.yaw), Math.cos(a - controls.yaw)), k = Math.min(1, dt * (S.t < B.chute ? 7 : 5)), b = S.H.h.isAvatar && S.H.h.group.userData.crouch ? 0.3 : 0.66; controls.setLook(controls.yaw + e * k, controls.pitch + (b - controls.pitch) * k);
  };
  const frappe = (dmg, k) => { S.choc = 1; S.roule = S.n++ % 2 ? 1 : -1; S.veut = Math.min(0.93, S.veut + k); coup(dmg, 'costaud', true); audio.thud?.(); navigator.vibrate?.(k > 0.12 ? [70, 30, 40] : 45); };
  const M = { r: new Array(9), l: new Array(9), prise: 1 }, met = (o, p, f, s) => { for (let i = 0; i < 3; i++) { o[i] = p[i]; o[i + 3] = f[i]; o[i + 6] = s[i]; } }, mel = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  /** gestes du costaud, repère de son groupe (−z devant) ; f : 0 → 1 = armé, frappé, revenu */
  function poings(f, droite) {
    const g = [[0.16, 1.02, -0.3], [-0.14, 0.98, -0.34]], c = f < 0 ? 0 : f < 0.45 ? -lisse(f / 0.45) * 0.45 : f < 0.62 ? -0.45 + 1.45 * ((f - 0.45) / 0.17) : 1 - lisse((f - 0.62) / 0.38), bout = droite ? [0.02, 0.86, -0.74] : [0.0, 0.86, -0.74], P = g.map((q, i) => ((i === 0) === droite ? mel(q, c < 0 ? [q[0] * 1.9, q[1] + 0.16, 0.02] : bout, Math.abs(c)) : q));
    met(M.r, P[0], [-0.1, -0.1, -1], [-1, 0.2, 0]); met(M.l, P[1], [0.1, -0.1, -1], [1, 0.2, 0]); return M;
  }
  function crosse(f) { // l'arme à deux mains, la crosse vers le bas de l'écran puis dans la figure
    const a = f < 0 ? 0.35 : f < 0.5 ? 0.35 + 0.65 * lisse(f / 0.5) : f < 0.64 ? 1 - 1 * ((f - 0.5) / 0.14) : 0.35 * lisse((f - 0.64) / 0.36), haut = a, y = 0.8 + 0.6 * haut, z = -0.5 + 0.24 * haut, G = S.A.g; if (G.parent !== S.H.h.group) S.H.h.group.add(G);
    G.position.set(0.04, y, z); G.rotation.set(0.42 - 0.8 * haut, Math.PI, 0); _e.copy(G.rotation); const q = new THREE.Quaternion().setFromEuler(_e), P = (v) => new THREE.Vector3(...v).applyQuaternion(q).add(G.position).toArray(), dir = (v) => new THREE.Vector3(...v).applyQuaternion(q).toArray();
    const long = !['akimbo', 'poing', 'couteau', 'papillon', 'karambit'].includes(S.A.id); met(M.r, P([0, -0.05, long ? 0.02 : 0.02]), dir([0, -0.3, -1]), dir([0, 1, -0.2])); met(M.l, P([0, -0.05, long ? -0.36 : -0.06]), dir([0, 0.4, -1]), dir([0, 1, 0.3])); return M;
  }
  function finir(mort = false) {
    if (!S) return; const { H, A } = S; S = null; ctx.auTapis = false; ctx.rideFollow?.(null); voile.classList.remove('on'); btn.classList.remove('on'); voile.style.setProperty('--k', 0); H.geste = false; H.apres = null; if (H.h) H.h.group.userData.mains = null; if (A) { A.g.removeFromParent(); if (!mort) ctx.degainer?.(); } onFin(H, mort);
  }
  function tic(dt) {
    if (!S) return; const { H, A } = S, g = H.h.group; S.t += dt; const t = S.t; S.choc *= Math.exp(-dt * 7); S.ferme += (S.veut - S.ferme) * Math.min(1, dt * 4); voir(dt); voile.style.setProperty('--k', S.ferme.toFixed(3)); voile.style.setProperty('--choc', (S.choc > 0.75 ? 0.25 : 0).toFixed(2));
    if (S.gagne != null) { if (t - S.gagne > B.releve) finir(); return; }
    // il s'approche du visage, s'accroupit pour cogner, se relève avec l'arme
    const cx = S.x - S.ux * 0.95, cz = S.z - S.uz * 0.95; if (t > 0.35) { g.position.x += (cx - g.position.x) * Math.min(1, dt * 4); g.position.z += (cz - g.position.z) * Math.min(1, dt * 4); } H.tourner(S.x, S.z, dt, 12);
    const armeLa = A && t > B.desarme, avec = A && t > B.crosses; g.userData.crouch = t > B.chute && !armeLa; H.vivant = true;
    if (A && !armeLa) { const k = Math.min(1, t / 0.5); A.g.position.set(...mel(S.dArme, S.sol, k)); A.g.position.y += Math.sin(k * Math.PI) * 0.3; A.g.rotation.set(k * 6.28, S.yaw0 + k * 2, k * Math.PI / 2); }
    if (armeLa && !S.dit) { S.dit = true; S.lutte.k *= 0.4; S.prochain = Math.max(S.prochain, B.crosses); dire('arrache', H, true); audio.magDrop?.(); }
    const pas = avec ? B.pasCrosse : B.pas, f = t < B.chute ? (t < 0.3 ? 0.62 : -1) : (t - S.prochain) / pas + 0.55; // (le coup porte quand f = 0,55)
    g.userData.mains = armeLa ? crosse(t > B.crosses - 0.6 ? Math.max(-1, Math.min(1, f)) : -1) : poings(t < 0.3 ? 0.5 + t : f < 0 || f > 1 ? -1 : f, S.n % 2 === 0);
    if (!H.h.isAvatar) { const c = t < 0.3 ? 1 : f < 0 || f > 1 ? 0 : f < 0.45 ? -lisse(f / 0.45) : f < 0.62 ? -1 + 2 * ((f - 0.45) / 0.17) : 1 - lisse((f - 0.62) / 0.38), d = S.n % 2 === 0; S.bras = armeLa ? [1.15 + 0.3 * Math.max(0, -c), 1.3 + 0.3 * Math.max(0, -c)] : [d ? 0.9 + c * 0.55 : 0.8, d ? 0.8 : 0.9 + c * 0.55]; } // (sculpté : les deux bras, sans poignets)
    if (t >= S.prochain) { S.prochain += pas; if (avec) frappe(B.crosse, 0.155); else frappe(t > B.crosses ? B.poing * 2 : B.poing, 0.075); }
    btn.querySelector('span i').style.transform = `scaleX(${S.lutte.k.toFixed(3)})`;
    if (S.lutte.tic(dt)) { S.gagne = t; S.veut = 0; btn.classList.remove('on'); dire('degage', H, true); audio.thud?.(); navigator.vibrate?.([30, 20, 60]); if (A) A.g.visible = false; onDegage(H, S.ux, S.uz); }
    else if (t > 22) finir(); // (serveur muet : on ne reste pas au sol)
  }
  ctx.abortRides?.push(() => finir(true));
  return { commencer, tic, finir, get en() { return S; } };
}
