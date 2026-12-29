// À BORD D'UN HÉLICOPTÈRE PILOTÉ PAR UN AUTRE (29/12/2026, demande de Polo). Règles et places : shared/equipage.js ; qui est
// assis où : le serveur (`bord` → `equip`, server/src/equipages.js).
//   tireur (Tigre)    : son viseur, une caméra sous le nez qui tient l'horizon, grossissante ; TIR = le canon, que la tourelle
//                       pointe où il regarde ; H / VUE : son poste, derrière le pilote. Le pilote garde roquettes et missiles.
//   copilote (police) : le siège de gauche et un deuxième projecteur (K / PHARE), qui suit son regard à lui.
//   porte (police)    : dans la soute, portes ouvertes : on marche d'une porte à l'autre, son arme en main, et l'on tire.
// Rien ne passe en plus sur le réseau que l'état habituel : `ry` = le regard ; vpx = son site (tireur, copilote) ; vpx, vrz = la
// place dans la soute ; vc = le projecteur du copilote. Chacun pose les passagers dans l'appareil tel qu'il le voit.
import * as THREE from 'three';
import { DEBATTEMENT, SIEGES, SOUTE, TIGRE, marcher, roleDe, siegeLibre, siegeSuivant } from '../../../shared/equipage.js';
import { codePhare, lirePhare } from '../../../shared/gestes-reseau.js';
import { creerPhare } from './phareAerien.js';

const APPROCHE = 6.5, OEIL = 1.62, VISEUR = [0, 1.28, -4.98], ZOOMS = [1, 3, 8], borne = (v, a, b) => Math.max(a, Math.min(b, v)), angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createEquipage(ctx, { net, remotes, controls, state, audio, camera, touch, moi }) {
  const E = new Map(); // pilote → [id | null, …]
  let R = null, dit = 0; // R : là où je suis — { h, s, vjet, role, l: [x, z], cap, P, vue, zoom, phare, tir, tTir }
  const phares = new Map(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _haut = new THREE.Vector3(0, 1, 0), vit = new THREE.Vector3(), avant = new THREE.Vector3(), dirV = new THREE.Vector3();
  const mien = () => ctx.monAppareil, groupeDe = (h) => { if (h === moi()) return mien()?.groupe ?? null; const r = remotes.brut(h); return r ? (r.police?.visible ? r.police : r.helico?.visible ? r.helico : null) : null; };
  const equipageDe = (g) => { for (const [h, l] of E) if (groupeDe(h) === g) return [h, l]; return null; };

  // --- l'interface ------------------------------------------------------------------------------
  let hud = null; const css = document.createElement('style');
  css.textContent = `body.a-bord #help{display:none!important}#bord-hud.porte{bottom:calc(92px + env(safe-area-inset-bottom))!important}#bord-hud{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:8px;align-items:center;z-index:21;font:600 13px system-ui,sans-serif;color:#eef4ff;pointer-events:none}
#bord-hud .dit{padding:7px 12px;border-radius:10px;background:rgba(8,14,24,.55);white-space:nowrap}#bord-hud button{pointer-events:auto;min-width:54px;padding:9px 11px;border-radius:10px;border:1px solid rgba(190,215,255,.35);background:rgba(12,22,38,.72);color:inherit;font:inherit;touch-action:manipulation}#bord-hud button.on{background:#e8c23a;color:#1a1405;border-color:#e8c23a}
#bord-viseur{position:fixed;inset:0;z-index:12;pointer-events:none;color:#8dffb0;font:600 13px ui-monospace,monospace;text-shadow:0 0 4px rgba(0,30,10,.9)}#bord-viseur i{position:absolute;left:50%;top:50%;background:#8dffb0;box-shadow:0 0 3px rgba(0,40,15,.9)}
#bord-viseur .cadre{position:absolute;inset:14% 22%;border:2px solid rgba(141,255,176,.55);clip-path:polygon(0 0,9% 0,9% 100%,0 100%,0 0,91% 0,100% 0,100% 100%,91% 100%,91% 0)}#bord-viseur .bas{position:absolute;left:0;right:0;top:calc(86% + 6px);text-align:center}#bord-viseur .haut{position:absolute;left:0;right:0;top:calc(14% - 22px);text-align:center}body.bord-viseur #crosshair{display:none!important}`;
  function monterHud() {
    if (!css.isConnected) document.head.append(css); hud?.remove(); document.getElementById('bord-viseur')?.remove(); hud = document.createElement('div'); hud.id = 'bord-hud'; hud.className = R.role;
    const B = [['dit', null, '']]; if (R.role === 'copilote') B.push(['phare', phare, 'PHARE']); if (R.role === 'tireur') B.push(['zoom', zoomer, '×1'], ['vue', changerVue, 'VUE']); if (R.vjet !== TIGRE) B.push(['place', changerPlace, 'PLACE']);
    for (const [k, f, t] of B) { const b = document.createElement(f ? 'button' : 'span'); b.className = k; b.textContent = t; if (f) b.addEventListener('click', (e) => { e.stopPropagation(); f(); }); hud.append(b); }
    document.body.append(hud); hud.querySelector('.dit').textContent = { tireur: 'Tireur', copilote: 'Copilote', porte: 'À la porte' }[R.role] + (touch ? '' : { tireur: ' · clic : canon · clic droit : zoom · H : ton poste', copilote: ' · K : projecteur · P : place', porte: ' · Q/D : changer de porte · P : place' }[R.role]);
    if (R.role === 'tireur') { const v = document.createElement('div'); v.id = 'bord-viseur'; v.dataset.noi18n = ''; v.innerHTML = '<div class="cadre"></div><i style="width:26px;height:2px;margin:-1px 0 0 -40px"></i><i style="width:26px;height:2px;margin:-1px 0 0 14px"></i><i style="width:2px;height:20px;margin:-34px 0 0 -1px"></i><i style="width:2px;height:20px;margin:14px 0 0 -1px"></i><i style="width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%"></i><div class="haut"></div><div class="bas"></div>'; document.body.append(v); }
    voirViseur();
  }
  const voirViseur = () => { const on = R?.role === 'tireur' && R.vue === 'viseur', v = document.getElementById('bord-viseur'); if (v) v.style.display = on ? '' : 'none'; document.body.classList.toggle('bord-viseur', on); };
  function phare() { if (R?.role !== 'copilote') return; R.phare = !R.phare; audio.click?.(); hud?.querySelector('.phare')?.classList.toggle('on', R.phare); }
  function poserZoom(z) { camera.zoom = z; camera.updateProjectionMatrix(); state.lookScale = 1 / z; }
  function zoomer() { if (R?.role !== 'tireur' || R.vue !== 'viseur') return; R.zoom = (R.zoom + 1) % ZOOMS.length; poserZoom(ZOOMS[R.zoom]); audio.click?.(); hud.querySelector('.zoom').textContent = `×${ZOOMS[R.zoom]}`; }
  function changerVue() { if (R?.role !== 'tireur') return; R.vue = R.vue === 'viseur' ? 'poste' : 'viseur'; R.zoom = 0; poserZoom(1); hud.querySelector('.zoom').textContent = '×1'; voirViseur(); }
  function changerPlace() { if (!R || R.vjet === TIGRE) return; const s = siegeSuivant(R.vjet, E.get(R.h), R.s); if (s < 0) ctx.notify?.('Toutes les places sont prises.', 1800); else net.send({ t: 'bord', h: R.h, s }); }

  // --- monter, changer de place, descendre --------------------------------------------------------
  const it = { x: 0, z: 0, r: 0, label: '', when: () => !state.driving, action() { if (R) { descendre(); return; } if (it.h != null) net.send({ t: 'bord', h: it.h, s: it.s }); } }; ctx.interactables.push(it);
  function asseoir(h, s, vjet) {
    const neuf = !R, role = roleDe(vjet, s), S = SIEGES[vjet][s], P = remotes.poseAppareil(h, { p: new THREE.Vector3(), q: new THREE.Quaternion(), cap: 0 }); if (!P) { net.send({ t: 'bord' }); return; }
    if (neuf) {
      for (const f of ctx.abortRides ?? []) if (f !== lacher) f(); // (une remontée, un banc… on n'est qu'à un endroit)
      if (controls.flying) ctx.couperVol?.(); audio.engineStart('helico');
    } else ranger();
    R = { h, s, vjet, role, l: S.pied ? [S.pied[0], S.pied[2]] : [0, 0], cap: P.cap, P, vue: role === 'tireur' ? 'viseur' : null, zoom: 0, phare: false, tir: false, tTir: 0, perdu: 0 };
    ctx.setLook(P.cap + (role === 'porte' ? -S.cote * Math.PI / 2 : 0), role === 'porte' ? -0.25 : role === 'tireur' ? -0.12 : -0.05); avant.copy(P.p); vit.set(0, 0, 0);
    if (role !== 'porte') { ctx.rangerArme?.(); ctx.hideSelfBody = true; } if (role === 'tireur') state.tirTenu = (on) => { if (R) R.tir = on; };
    ctx.rideFollow(suivre); monterHud(); document.body.classList.add('a-bord');
    const comment = { tireur: touch ? 'TIR : le canon suit ton regard. ZOOM et VUE en bas de l’écran.' : 'Clic : le canon suit ton regard. Clic droit : zoom. H : ton poste.', copilote: touch ? 'PHARE : ton projecteur suit ton regard.' : 'K : ton projecteur suit ton regard.', porte: touch ? 'Le joystick te mène d’une porte à l’autre. Sors ton arme, tu peux tirer.' : 'Q et D te mènent d’une porte à l’autre. Sors ton arme (1), tu peux tirer.' }[role];
    ctx.notify?.(`🚁 À bord avec ${remotes.nom(h) ?? 'le pilote'}, ${S.nom}. ${comment} E pour ${touch ? 'descendre' : 'descendre ou sauter'}.`, neuf ? 7000 : 3500);
  }
  function ranger() { // rend ce que la place tenait
    if (!R) return; const g = groupeDe(R.h); g?.userData.setPlace?.(null); if (R.role !== 'porte') ctx.hideSelfBody = false; state.tirTenu = null; ctx.selfPose = null; state.bord = null; if (camera.zoom !== 1) poserZoom(1); state.lookScale = undefined;
    const p = phares.get(moi()); p?.O.couper();
  }
  function quitter() { if (!R) return null; const q = R; ranger(); R = null; ctx.rideFollow(null); audio.engineStop(); hud?.remove(); hud = null; document.getElementById('bord-viseur')?.remove(); document.body.classList.remove('a-bord', 'bord-viseur'); return q; }
  function lacher() { if (R) { quitter(); net.send({ t: 'bord' }); } } ctx.abortRides?.push(lacher);
  /** par la porte : au sol à côté, en vol la chute libre avec l'élan de l'appareil */
  function descendre(motif = null) {
    const q = quitter(); if (!q) return; if (!motif) net.send({ t: 'bord' }); const cote = q.role === 'porte' ? (q.l[0] < 0 ? -1 : 1) : -1, z = q.role === 'porte' ? q.l[1] : q.role === 'tireur' ? -1.6 : -2.4;
    _v.set(cote * 2.5, 0.2, z).applyQuaternion(q.P.q).add(q.P.p); const sol = ctx.terrainHeight?.(_v.x, _v.z) ?? 0, haut = _v.y - sol > 4;
    controls.teleport(_v.x, haut ? _v.y : sol + 0.05, _v.z); if (haut) { const v = vit.length() > 90 ? 90 / vit.length() : 1; controls.startSkydive(vit.x * v, Math.min(0, vit.y), vit.z * v); }
    ctx.notify?.(`${motif ? `${motif} ` : ''}${haut ? `🪂 Chute libre ! ${touch ? 'SAUT' : 'ESPACE'} pour ouvrir le parachute.` : motif ? 'Tu descends.' : '🚁 Bon vent !'}`, 3500);
  }

  net.on('equip', (m) => {
    if (m.non) { if (it.h === m.h || R?.h === m.h) ctx.notify?.('🚁 Cette place vient d’être prise, ou l’appareil est trop loin.', 2400); return; }
    if (m.l?.length) E.set(m.h, m.l); else E.delete(m.h); const s = m.l?.indexOf(moi()) ?? -1;
    if (s >= 0) { const v = remotes.brut(m.h)?.buffer.at(-1)?.vjet; if (R?.h !== m.h || R.s !== s) asseoir(m.h, s, v); } else if (R?.h === m.h) descendre('Le pilote a quitté l’appareil.');
  });
  net.on('hello', () => { E.clear(); if (R) descendre('Connexion reprise.'); }); // (le serveur redit qui est à bord juste après)
  net.on('pleave', (m) => { E.delete(m.id); const p = phares.get(m.id); if (p) { p.O.couper(); for (const o of p.O.objets) { ctx.scene.remove(o); o.geometry.dispose(); o.material.dispose(); } phares.delete(m.id); } });

  // --- moi, à bord : appelé par controls.update, donc AVANT que l'appareil ne soit posé (même instant : remotes.poseAppareil) ---
  const rendu = { x: 0, y: 0, z: 0, eye: OEIL, pitch: 0, yawAdd: 0, roll: 0 };
  function suivre() {
    const P = remotes.poseAppareil(R.h, R.P); if (!P) return rendu; const S = SIEGES[R.vjet][R.s], viseur = R.vue === 'viseur';
    const d = angle(P.cap - R.cap); R.cap = P.cap; if (!viseur) ctx.turnLook(d); // (le viseur est stabilisé : il ne tourne pas avec l'appareil)
    let yaw = ctx.lookYaw(), pit = controls.pitch, rel = angle(yaw - P.cap);
    if (R.role === 'tireur') { const r = borne(rel, -DEBATTEMENT.cap, DEBATTEMENT.cap), p = borne(pit, DEBATTEMENT.bas, DEBATTEMENT.haut); if (r !== rel || p !== pit) { ctx.setLook(yaw + r - rel, p); yaw = ctx.lookYaw(); pit = p; rel = r; } }
    if (R.role === 'porte') _v.set(R.l[0], SOUTE.sol + SOUTE.oeil, R.l[1]); else _v.set(...(viseur ? VISEUR : S.oeil)); _v.applyQuaternion(P.q).add(P.p); rendu.x = _v.x; rendu.y = _v.y - rendu.eye; rendu.z = _v.z;
    if (viseur) rendu.pitch = rendu.yawAdd = rendu.roll = 0; else { _q.setFromEuler(_e.set(pit, rel, 0, 'YXZ')).premultiply(P.q); _e.setFromQuaternion(_q, 'YXZ'); rendu.pitch = _e.x - pit; rendu.yawAdd = angle(_e.y - yaw); rendu.roll = _e.z; }
    if (R.role === 'porte') { // son corps, à genoux dans la soute, penché avec elle
      _q2.setFromAxisAngle(_haut, rel).premultiply(P.q); _e.setFromQuaternion(_q2, 'YXZ'); _v.set(R.l[0], SOUTE.sol, R.l[1]).applyQuaternion(P.q).add(P.p); const B = (ctx.selfPose ??= {}); Object.assign(B, { x: _v.x + Math.sin(yaw) * 0.22, y: _v.y, z: _v.z + Math.cos(yaw) * 0.22, yaw: _e.y, pitch: _e.x, roll: _e.z, crouch: true });
    }
    return rendu;
  }
  function moiABord(dt) {
    const g = groupeDe(R.h), P = R.P; if (!g) { if ((R.perdu += dt) > 4) descendre('L’appareil a disparu.'); return; } R.perdu = 0;
    if (dt > 1e-4) { vit.lerp(_v.copy(P.p).sub(avant).divideScalar(dt), 1 - Math.exp(-5 * dt)); avant.copy(P.p); }
    const U = g.userData; U.setPlace?.(R.role === 'tireur' ? (R.vue === 'poste' ? 'tireur' : null) : R.role === 'copilote' ? 'copilote' : 'soute');
    const alt = Math.max(0, P.p.y - (ctx.terrainHeight?.(P.p.x, P.p.z) ?? 0)), v = vit.length(); audio.engineCabine(R.role !== 'porte', 1); audio.engineUpdate(Math.min(1, v / 82), 0.45 + Math.min(0.4, v / 160));
    _e.setFromQuaternion(P.q, 'YXZ'); U.tableau?.(dt, { rotor: 1, cap: P.cap, tangage: _e.x, roulis: _e.z, vitesse: v, alt, gaz: 0.6, nuit: ctx.env?.night, q: P.q, p: P.p, vel: vit, phare: R.phare, sirene: U.gyro, bombe: true });
    if (R.role === 'porte') { const A = controls.moveAxes(); if ((A.fwd || A.strafe) && !state.overlayOpen) { const a = ctx.lookYaw() - P.cap, dx = A.strafe * Math.cos(a) - A.fwd * Math.sin(a), dz = -A.strafe * Math.sin(a) - A.fwd * Math.cos(a); marcher(R.l, dx * dt * 1.5, dz * dt * 1.5, voisin()); } state.bord = [R.l[0], R.l[1], 0]; }
    else {
      camera.getWorldDirection(dirV); let code = 0;
      if (R.role === 'copilote') { eclairer(moi(), g, vise(U.projecteur(_o, 0), _d, 8), R.phare, dt); if (R.phare) code = codePhare(true, false, _d); }
      else canon(dt, g, P, alt);
      state.bord = [controls.pitch, 0, code];
    }
    it.x = controls.position.x; it.z = controls.position.z; it.r = 3; it.label = alt > 5 ? 'E — Sauter' : 'E — Descendre'; it.h = R.h;
  }
  const voisin = () => { const l = E.get(R.h); for (let i = 1; i < 3; i++) if (l?.[i] && i !== R.s) { const b = remotes.brut(l[i])?.buffer.at(-1); return b ? [b.vpx, b.vrz] : null; } return null; };
  /** direction, depuis `o`, de ce que vise le milieu de l'écran */
  function vise(o, out, saut) { const L = 700, D = Math.min(L, ctx.worldHit?.(_v.copy(camera.position).addScaledVector(dirV, saut), dirV, L) ?? L); return out.copy(dirV).multiplyScalar(D).add(_v).sub(o).normalize(); }
  function canon(dt, g, P, alt) {
    const U = g.userData; R.tTir -= dt; const o = U.bouches?.()[0]; if (!o) return; const d = vise(o, _d, 3); U.viser(d);
    if (R.tir && R.tTir <= 0 && !state.overlayOpen) { R.tTir = 0.09; ctx.onPlaneVolley?.([o], d, { helico: true }); }
    if ((dit -= dt) <= 0 && R.vue === 'viseur') { dit = 0.15; const v = document.getElementById('bord-viseur'), D = ctx.worldHit?.(_v.copy(camera.position).addScaledVector(dirV, 3), dirV, 2000) ?? 2000; if (v) { v.querySelector('.haut').textContent = String(Math.round(((-ctx.lookYaw() * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0'); v.querySelector('.bas').textContent = `×${ZOOMS[R.zoom]}   ${D < 1990 ? `${Math.round(D)} m` : '— m'}   ALT ${Math.round(alt)} m`; } }
  }
  function eclairer(id, g, d, on, dt) {
    let F = phares.get(id); if (!F) { if (!on) return; phares.set(id, F = { O: creerPhare(ctx, { nom: 'phare-copilote' }), d: d.clone() }); } if (!on && F.O.k < 0.01) return;
    F.d.lerp(d, Math.min(1, dt * 9)).normalize(); _v.copy(F.d); F.O.maj(dt, g.userData.projecteur(_o, 0), F.d, on, ctx.env?.night ?? 0);
  }

  // --- les autres, une fois tous les appareils posés -----------------------------------------------
  const pose = { x: 0, y: 0, z: 0 }; const vus = new Set();
  function poser(id, h, s, vjet, g, dt) {
    const r = remotes.brut(id), S = SIEGES[vjet][s]; if (!r || !S) return; vus.add(id); const A = r.human.group, b = r.buffer.at(-1), porte = S.role === 'porte', rel = angle((b?.ry ?? 0) - _e.setFromQuaternion(g.quaternion, 'YXZ').y);
    r.bord = porte ? 'porte' : 'assis';
    if (porte) { r.bordL ??= [S.pied[0], S.pied[2]]; const k = Math.min(1, dt * 9); r.bordL[0] += (borne(b?.vpx || S.pied[0], -SOUTE.x, SOUTE.x) - r.bordL[0]) * k; r.bordL[1] += (borne(b?.vrz || S.pied[2], SOUTE.z0, SOUTE.z1) - r.bordL[1]) * k; _v.set(r.bordL[0], SOUTE.sol, r.bordL[1]); }
    else { r.bordL = null; _v.set(S.oeil[0], S.oeil[1] - 1.3, S.oeil[2] + 0.13); }
    A.position.copy(_v.applyQuaternion(g.quaternion).add(g.position)); A.rotation.setFromQuaternion(_q.setFromAxisAngle(_haut, porte ? rel : 0).premultiply(g.quaternion), 'YXZ');
    if (S.role === 'copilote') { const F = lirePhare(b?.vc ?? 0, pose); eclairer(id, g, _d.set(F.d.x, F.d.y, F.d.z), F.on, dt); }
    else if (S.role === 'tireur') { _d.set(0, 0, -1).applyEuler(_e.set(b?.vpx ?? 0, b?.ry ?? 0, 0, 'YXZ')); g.userData.viser?.(_d); }
  }
  function apres(dt) {
    const l0 = new Set(vus); vus.clear();
    for (const [h, l] of E) {
      const g = groupeDe(h); if (!g) continue; const vjet = h === moi() ? mien().vjet : remotes.brut(h)?.buffer.at(-1)?.vjet; if (!SIEGES[vjet]) continue;
      g.userData.passagers = l.filter((x, i) => x && SIEGES[vjet][i]?.role === 'porte').length; l.forEach((id, s) => { if (id && id !== moi()) poser(id, h, s, vjet, g, dt); });
    }
    for (const id of l0) if (!vus.has(id)) { const r = remotes.brut(id); if (r) { r.bord = r.bordL = null; const A = r.human.group; A.rotation.set(0, A.rotation.y, 0); } phares.get(id)?.O.couper(); }
    for (const g of vides) if (!equipageDe(g)) { g.userData.passagers = 0; vides.delete(g); } for (const h of E.keys()) { const g = groupeDe(h); if (g) vides.add(g); }
    if (R) moiABord(dt); else chercher(dt);
  }
  const vides = new Set(); let tC = 0, invite = 0;
  function chercher(dt) {
    if ((tC -= dt) > 0) return; tC = 0.25; it.r = 0; it.h = null; if (state.driving || controls.flying || ctx.hideSelfBody) return; const p = controls.position; let m = APPROCHE;
    for (const a of remotes.enVol()) {
      if (!SIEGES[a.vjet]) continue; const d = Math.hypot(a.p[0] - p.x, a.p[2] - p.z); if (d > m || Math.abs(a.p[1] - p.y) > 3.5 || Math.hypot(...a.v) > 7) continue;
      const c = Math.cos(a.cap), s = Math.sin(a.cap), dx = p.x - a.p[0], dz = p.z - a.p[2], i = siegeLibre(a.vjet, E.get(a.id), [dx * c - dz * s, dx * s + dz * c]); if (i < 0) continue;
      m = d; it.h = a.id; it.s = i; it.x = a.p[0]; it.z = a.p[2]; it.y = a.p[1] + 1.8; it.r = APPROCHE; it.label = `E — Monter avec ${a.nom ?? 'le pilote'} (${SIEGES[a.vjet][i].nom})`;
    }
    if (it.h != null && performance.now() - invite > 60000) { invite = performance.now(); audio.ping?.(); }
  }

  window.addEventListener('keydown', (e) => {
    if (!R || state.overlayOpen || state.chatOpen || e.repeat || e.target?.matches?.('input,textarea,[contenteditable]')) return; const f = { KeyK: R.role === 'copilote' && phare, KeyH: R.role === 'tireur' ? changerVue : () => {}, KeyP: R.vjet !== TIGRE && changerPlace, KeyJ: () => {} }[e.code]; if (!f) return; e.stopImmediatePropagation(); e.preventDefault(); f();
  }, true);
  if (!touch) { window.addEventListener('mousedown', (e) => { if (R?.role !== 'tireur' || state.overlayOpen) return; if (e.button === 0) R.tir = true; if (e.button === 2) zoomer(); }); window.addEventListener('mouseup', (e) => { if (e.button === 0 && R) R.tir = false; }); }

  const tireurDe = (g) => { const e = equipageDe(g); return e && roleDe(remotes.brut(e[0]) ? remotes.brut(e[0]).buffer.at(-1)?.vjet : mien()?.vjet, 0) === 'tireur' ? e[1][0] : null; };
  return ctx.equipage = {
    apres, monter: (h, s) => net.send({ t: 'bord', h, s }), descendre: () => descendre(), get etat() { return R; }, get liste() { return E; }, changerPlace, changerVue, zoomer, phare,
    /** le canon de cet appareil est-il tenu par un tireur ? */
    visee: (g) => Boolean(tireurDe(g)), tireur: (g) => { const id = tireurDe(g); return id ? remotes.nom(id) : null; },
    ensemble: (id) => { const de = (x) => { for (const [h, l] of E) if (h === x || l.includes(x)) return h; return null; }, h = de(id); return h != null && h === de(moi()); },
  };
}
