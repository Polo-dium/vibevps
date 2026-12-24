// WINGSUIT (23/12/2026, demande de Polo : « faudra rajouter une wingsuit ») —
// monde de Chamonix. X (ou ☰ → Explorer → 🦅, ou E au portillon jaune de la
// terrasse de l'aiguille du Midi) : on saute, la combinaison se gonfle, on
// file vers la vallée. Même famille de touches que K (skis) et Y (parapente).
//   - Avancer = piquer, reculer = cabrer (on échange sa vitesse contre de
//     l'altitude), côtés = virer. Physique : wingsuitPhysique.js.
//   - SAUT ou Y : ouvrir la voile — on continue en parapente (glisse.js) et on
//     se pose. Trop bas, ou pas ouverte : on finit sur le ventre.
//   - Vue de dos qui tourne avec le regard (H : dans le casque), champ qui
//     s'élargit et vent selon la vitesse, traînées de vapeur aux mains.
//   - PROXIMITÉ : raser le relief compte des points ; bilan et record à
//     l'arrivée. Les autres voient la combinaison (EQ_WINGSUIT, equipement.js).
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { baseFov } from '../player/fov.js';
import { touchesXZ } from '../player/colShape.js';
import { EQ_WINGSUIT } from '../player/enginCodes.js';
import { nouvelleAile, pasAile } from './wingsuitPhysique.js';
import { makeWingsuitModel, poseAile, MAINS } from './wingsuitModele.js';

const CLE = 'lyon_wingsuit';
const lisse = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const nf = (v) => Math.round(v).toLocaleString('fr-FR');

export function buildWingsuit(ctx, H) {
  const scene = ctx.scene;
  const sol = (x, z, y) => ctx.montagne?.solVol?.(x, z, y) ?? H(x, z);
  const W = { M: null, vole: false, vue: 'dos', t: 0, d: 0, prox: 0, vMax: 0, y0: 0, hudT: 0, alerte: 0, proxT: 0, sec: 0, held: true };
  try { if (localStorage.getItem('lyon_wing_vue') === 'casque') W.vue = 'casque'; } catch { /* privé */ }
  let aile = null, trace = null;

  // ---------- traînées : deux rubans de vapeur aux mains
  const NT = 110;
  function creerTrace() {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(NT * 2 * 2 * 3), a = new Float32Array(NT * 2 * 2), idx = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i + 1 < NT; i++) { const o = (k * NT + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 1)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: 'attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main() { if (vA < 0.01) discard; gl_FragColor = vec4(0.95, 0.97, 1.0, vA); }',
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false; m.name = 'wingsuit-trainees'; m.userData.noCull = true; m.renderOrder = 5;
    scene.add(m);
    return { m, pts: [[], []], t: 0 };
  }
  const _m = new THREE.Vector3(), _d = new THREE.Vector3();
  function tracer(dt, P) {
    const M = W.M;
    trace.t -= dt;
    if (trace.t <= 0) {
      trace.t = 0.045;
      const f = Math.min(1, Math.max(0, (M.v - 24) / 30));
      for (const k of [0, 1]) {
        _m.set(k ? 0.62 : -0.62, 1.05, 0.05).applyEuler(aile.rotation).add(_d.set(P.x, P.y, P.z));
        trace.pts[k].unshift([_m.x, _m.y, _m.z, f, -M.vz / M.v, M.vx / M.v]);
        if (trace.pts[k].length > NT) trace.pts[k].pop();
      }
    }
    const pos = trace.m.geometry.attributes.position, al = trace.m.geometry.attributes.aA;
    for (const k of [0, 1]) for (let i = 0; i < NT; i++) {
      const p = trace.pts[k][i], o = (k * NT + i) * 2;
      if (!p) { al.array[o] = al.array[o + 1] = 0; continue; }
      const l = 0.025 + i * 0.0032, u = i / NT;
      pos.array.set([p[0] - p[4] * l, p[1], p[2] - p[5] * l, p[0] + p[4] * l, p[1], p[2] + p[5] * l], o * 3);
      al.array[o] = al.array[o + 1] = p[3] * 0.4 * (1 - u) * Math.min(1, i / 3);
    }
    pos.needsUpdate = al.needsUpdate = true;
  }

  // ---------- affichage
  const hud = document.createElement('div');
  hud.id = 'wing-hud';
  hud.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);padding:7px 15px;border-radius:14px;background:rgba(10,18,30,.62);color:#fff;font:600 15px system-ui,sans-serif;z-index:30;display:none;white-space:nowrap;text-align:center;text-shadow:0 1px 2px #000;cursor:pointer;line-height:1.35';
  hud.title = 'Changer de vue';
  document.body.appendChild(hud);
  const bouton = document.createElement('button');
  bouton.id = 'wing-voile';
  bouton.innerHTML = '🪂<small style="display:block;font:700 10px system-ui,sans-serif;margin-top:2px">OUVRIR</small>';
  bouton.style.cssText = 'position:fixed;right:max(18px,env(safe-area-inset-right));top:50%;transform:translateY(-50%);z-index:31;width:74px;height:74px;border-radius:50%;border:2px solid #ffd84d;background:rgba(20,26,34,.78);color:#ffd84d;font-size:28px;line-height:1;padding:0;display:none;touch-action:manipulation';
  document.body.appendChild(bouton);
  bouton.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); ouvrir(); });
  bouton.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  const changerVue = () => { W.vue = W.vue === 'dos' ? 'casque' : 'dos'; try { localStorage.setItem('lyon_wing_vue', W.vue); } catch { /* privé */ } };
  hud.addEventListener('click', changerVue);

  // ---------- caméra et corps, posés au même instant (controls.update lit `follow` avant la physique)
  let base = -0.2, recul = 3.4;
  const follow = () => {
    const M = W.M;
    if (!W.vole || !M) return null;
    const k = lisse(M.t / 1.1), att = 0.14 + 0.1 * Math.max(0, -M.tang); // le corps vole un peu cabré sur sa trajectoire
    const elev = (Math.PI / 2 - 0.25) * (1 - k) + (M.pente + att) * k;
    const P = poseAile(M.x, M.y, M.z, M.yaw, elev, M.bank * 0.95);
    aile.position.set(P.x, P.y, P.z); aile.rotation.set(P.rx, P.ry, P.rz, 'YZX');
    W.P = P;
    const dos = W.vue === 'dos';
    aile.userData.casque.visible = dos;
    ctx.selfPose = { x: P.x, y: P.y, z: P.z, yaw: P.ry, anchorYaw: P.ry, pitch: P.rx, roll: P.rz, ordre: 'YZX', full: dos, crouch: false, mains: MAINS };
    ctx.hideSelfBody = !dos;
    if (state.engin) { state.engin.vry = M.yaw; state.engin.p = [M.x, M.y, M.z]; state.engin.tang = elev; state.engin.bank = M.bank * 0.95; }
    const tr = Math.min(1, Math.max(0, (M.v - 40) / 30)), v = tr * tr * 0.012, tt = performance.now() * 0.05;
    const jx = Math.sin(tt * 1.7) * v, jy = Math.sin(tt * 2.3 + 1) * v;
    if (!dos) {
      _m.set(0, 1.74, -0.06).applyEuler(aile.rotation);
      return { x: P.x + _m.x + jx, y: P.y + _m.y - 1.5 + jy, z: P.z + _m.z, eye: 1.5, pitch: M.pente * 0.55, roll: -M.bank * 0.55 };
    }
    // (la caméra se tient plus haut qu'elle ne regarde : on voit le dos et les ailes, l'horizon reste dégagé)
    const L = ctx.lookYaw?.() ?? M.yaw, phi = Math.max(-1.45, Math.min(1.3, (ctx.lookPitch?.() ?? 0) + base - 0.24));
    const cx = M.x + Math.sin(L) * Math.cos(phi) * recul, cz = M.z + Math.cos(L) * Math.cos(phi) * recul;
    const cy = Math.max(M.y + 0.42 - Math.sin(phi) * recul, sol(cx, cz, M.y + 3) + 0.9);
    return { x: cx + jx, y: cy - 1.5 + jy, z: cz, eye: 1.5, pitch: base, roll: -M.bank * 0.3 };
  };

  // ---------- départ
  function partir(M) {
    ctx.glisse?.retirer?.();
    ctx.rangerArme?.();
    ctx.selfBodyLoad?.();
    if (!aile) { aile = makeWingsuitModel(0); scene.add(aile); trace = creerTrace(); }
    trace.pts = [[], []];
    aile.visible = trace.m.visible = true;
    Object.assign(W, { M, vole: true, t: 0, d: 0, prox: 0, vMax: 0, y0: M.y, hudT: 0, alerte: 0, held: true, x0: M.x, z0: M.z });
    base = -0.12; recul = 3.4;
    state.engin = { eq: EQ_WINGSUIT, vry: M.yaw, p: [M.x, M.y, M.z], tang: Math.PI / 2, bank: 0 };
    ctx.setLook?.(M.yaw, 0);
    ctx.rideFollow?.(follow);
    hud.style.display = 'block';
    bouton.style.display = matchMedia?.('(pointer: coarse)').matches ? 'block' : 'none';
    const tactile = matchMedia?.('(pointer: coarse)').matches;
    ctx.notify?.(tactile
      ? '🦅 Wingsuit ! Joystick : avant = piquer, arrière = cabrer, côtés = virer. 🪂 (ou SAUT) : ouvrir la voile.'
      : '🦅 Wingsuit ! Z = piquer, S = cabrer, Q / D = virer. ESPACE ou Y : ouvrir la voile. H : vue dans le casque.', 8000);
  }
  // du portillon de la terrasse (aiguilleMidi.js) : trois pas d'élan et le vide
  function sauter({ x, y, z, yaw }) {
    if (W.vole || empeche()) return;
    partir(nouvelleAile(x, y + 1, z, yaw, 8, 1.8));
  }
  const empeche = () => ctx.isDriving?.() || ctx.remontees?.ride?.l || ctx.motoneige?.enSelle || ctx.aiguille?.asc?.on;
  // X : là où l'on est — il faut du vide devant soi (ou déjà sous soi)
  function decoller() {
    if (W.vole) return ouvrir();
    if (empeche()) return;
    const G = ctx.glisse?.etat, p = G?.mode ? { x: G.x, y: G.y, z: G.z } : { ...(ctx.playerPos?.() ?? ctx.camera.position) };
    const yaw = ctx.lookYaw?.() ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw), haut = p.y - sol(p.x, p.z, p.y);
    if (G?.mode === 'vol') {
      if (haut < 160) return void ctx.notify?.('🦅 Trop bas pour larguer la voile : il faut au moins 160 m sous toi.', 4000);
      return partir(nouvelleAile(p.x, p.y, p.z, G.yaw, G.spd, G.vy));
    }
    if (haut > 45) return partir(nouvelleAile(p.x, p.y, p.z, yaw, Math.max(6, Math.hypot(G?.vx ?? 0, G?.vz ?? 0)), G?.vy ?? -4)); // déjà en l'air
    const A = ctx.aiguille;
    if (A && p.y > A.YT - 2 && Math.hypot(p.x - A.C.x, p.z - A.C.z) < 13) {
      if (Math.hypot(p.x - A.saut.x, p.z - A.saut.z) < 4.5) return sauter({ x: A.C.x - Math.sin(A.CAP_SAUT) * 14.9, y: A.YT + 0.2, z: A.C.z - Math.cos(A.CAP_SAUT) * 14.9, yaw: A.CAP_SAUT });
      return void ctx.notify?.('🦅 Le départ, c’est au portillon jaune, côté vallée : partout ailleurs il y a un garde-corps.', 4500);
    }
    const chute = (d) => p.y - sol(p.x + fx * d, p.z + fz * d, p.y);
    if (chute(28) < 14 || chute(75) < 46 || chute(150) < 95) {
      return void ctx.notify?.('🦅 Il faut une paroi devant toi, pas une pente douce. Le meilleur départ : la terrasse de l’aiguille du Midi (bouton ⛰️ ou téléphérique).', 6000);
    }
    partir(nouvelleAile(p.x + fx * 1.2, p.y + 1.2, p.z + fz * 1.2, yaw, 7, 2));
  }

  // ---------- fin du vol
  function ranger() {
    W.vole = false;
    aile.visible = trace.m.visible = false;
    ctx.selfPose = null; ctx.hideSelfBody = false; state.engin = null;
    hud.style.display = bouton.style.display = 'none';
    hud.style.color = '#fff';
    audio.wind?.(0);
    if (Math.abs(ctx.camera.fov - baseFov()) > 0.05) { ctx.camera.fov = baseFov(); ctx.camera.updateProjectionMatrix(); }
  }
  function bilan(pourquoi) {
    const M = W.M, d = Math.hypot(M.x - W.x0, M.z - W.z0), den = W.y0 - M.y;
    if (W.t < 4) return;
    const pts = Math.round(d * 0.5 + W.prox * 150 + W.vMax * 3.6 * 5);
    let rec = 0;
    try { rec = JSON.parse(localStorage.getItem(CLE) || '{}').pts ?? 0; } catch { /* privé */ }
    const mieux = pts > rec;
    if (mieux) { try { localStorage.setItem(CLE, JSON.stringify({ pts, d: Math.round(d), v: Math.round(W.vMax * 3.6), prox: Math.round(W.prox) })); } catch { /* privé */ } }
    W.dernier = { pts, d, den, prox: W.prox, vMax: W.vMax * 3.6, t: W.t };
    ctx.notify?.(`${pourquoi} ${(d / 1000).toFixed(1).replace('.', ',')} km en ${Math.round(W.t)} s, ${nf(den)} m de dénivelé, ${Math.round(W.vMax * 3.6)} km/h, ${Math.round(W.prox)} s au ras du relief — ${nf(pts)} points${mieux && rec ? ', RECORD !' : ''}`, 9000);
    if (mieux && rec) audio.trophy?.();
    ctx.submitScore?.('wingsuit', pts);
  }
  function ouvrir() {
    const M = W.M;
    if (!W.vole || W.t < 0.8) return;
    const h = M.y - sol(M.x, M.z, M.y);
    if (h < 14) return void ctx.notify?.('🪂 Trop bas pour ouvrir !', 2000);
    bilan('🪂 Voile ouverte.');
    ranger();
    ctx.glisse?.ouvrirVoile?.({ x: M.x, y: M.y, z: M.z, yaw: M.yaw, spd: Math.min(30, Math.hypot(M.vx, M.vz)), vy: M.vy });
    ctx.setLook?.(M.yaw, 0);
  }
  function toucher(nx, nz) {
    const M = W.M, y = sol(M.x, M.z, M.y + 6), g = 3, gx = (H(M.x + g, M.z) - H(M.x - g, M.z)) / (2 * g), gz = (H(M.x, M.z + g) - H(M.x, M.z - g)) / (2 * g), l = Math.hypot(gx, 1, gz);
    const choc = nx != null ? Math.hypot(M.vx, M.vz) : Math.max(0, -(M.vx * -gx + M.vy - M.vz * gz) / l);
    const dur = choc > 9;
    bilan(dur ? '💥 Aïe ! À plat ventre dans le décor.' : '🦅 Posé sur le ventre, en glissade !');
    ranger();
    ctx.rideFollow?.(null);
    if (dur) { audio.crash?.({ k: 1 }); navigator.vibrate?.([80, 40, 120]); }
    (ctx.rideTick ?? ctx.teleport)?.(nx ?? M.x, (nx != null ? sol(nx, nz, M.y) : y) + 0.2, nz ?? M.z);
    ctx.setLook?.(M.yaw, 0);
  }
  ctx.abortRides?.push(() => { if (W.vole) { ranger(); ctx.rideFollow?.(null); } });

  addEventListener('keydown', (e) => {
    if (e.repeat || state.overlayOpen || ctx.inHiFi || e.target?.matches?.('input,textarea,[contenteditable]')) return;
    if (W.vole && (e.code === 'KeyY' || e.code === 'KeyK' || e.code === 'KeyH' || e.code === 'KeyE')) {
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.code === 'KeyY') ouvrir(); else if (e.code === 'KeyH') changerVue();
      return;
    }
    if (e.code === 'KeyX' && !ctx.isDriving?.()) decoller();
  }, true);

  // ---------- à chaque image
  ctx.updatables.push((dt) => {
    if (!W.vole) return;
    dt = Math.min(dt, 0.05);
    const M = W.M, ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 }, yaw0 = M.yaw;
    pasAile(M, { tang: ax.fwd ?? 0, vire: ax.strafe ?? 0 }, dt);
    W.t += dt; W.d += Math.hypot(M.vx, M.vz) * dt; W.vMax = Math.max(W.vMax, M.v);
    const B = (ctx.worldBound ?? 11500) - 80;
    if (Math.abs(M.x) > B || Math.abs(M.z) > B) { M.x = Math.max(-B, Math.min(B, M.x)); M.z = Math.max(-B, Math.min(B, M.z)); M.yaw += Math.PI; M.vx *= -1; M.vz *= -1; }
    // SAUT : ouvrir la voile (il faut avoir relâché depuis le départ)
    const saut = ctx.jumpHeld?.() ?? false;
    if (saut && !W.held) { W.held = true; ouvrir(); if (!W.vole) return; }
    W.held = saut;
    // contact : relief, rocher, bâtiments, sapins
    const g = sol(M.x, M.z, M.y), h = M.y - g;
    if (h < 0.55) return toucher();
    if (ctx.montagne?.dansRocher?.(M.x, M.z, M.y)) { const r = 9 / Math.max(1, Math.hypot(M.vx, M.vz)); return toucher(M.x - M.vx * r, M.z - M.vz * r); }
    if (h < 45) {
      for (const b of ctx.colliders?.nearby?.(M.x, M.z, 2) ?? []) if (M.y > b.minY && M.y < b.maxY && touchesXZ(b, M.x, M.z, 0.5)) { const r = 4 / Math.max(1, Math.hypot(M.vx, M.vz)); return toucher(M.x - M.vx * r, M.z - M.vz * r); }
      if (h < 9) { const a = ctx.montagne?.arbreProche?.(M.x, M.z, 1.1); if (a) return toucher(); }
    }
    // au ras du relief : devant et dessous
    const v = Math.max(1, M.v), a1 = sol(M.x + M.vx * 0.35, M.z + M.vz * 0.35, M.y), ras = Math.min(h, Math.max(0, M.y - a1));
    const pres = ras < 28 && M.v > 26 && W.t > 5;
    W.proxT = pres ? W.proxT + dt : 0;
    if (pres) W.prox += dt * (ras < 12 ? 2 : 1);
    // sol qui arrive : où serai-je dans 1,5 / 3 / 4,5 s si je ne fais rien ?
    W.alerte -= dt;
    if (W.alerte <= 0) {
      W.alerte = 0.25;
      W.danger = 0;
      for (const [s, k] of [[1.6, 3], [3, 2], [5, 1]]) if (M.y + M.vy * s < sol(M.x + M.vx * s, M.z + M.vz * s, M.y) + 4) { W.danger = k; break; }
      if (W.danger >= 2 && !pres) audio.ping?.();
    }
    // le regard suit le cap ; la caméra s'éloigne et le champ s'ouvre avec la vitesse
    let d = M.yaw - yaw0; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
    base += (M.pente * 0.62 - 0.1 - base) * Math.min(1, dt * 2.2);
    recul += (3.2 + Math.min(1.2, Math.max(0, M.v - 30) * 0.03) - recul) * Math.min(1, dt * 1.6);
    const fov = baseFov() + Math.max(-3, Math.min(17, (M.v - 34) * 0.42)), cam = ctx.camera;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix(); }
    audio.wind?.(Math.min(1.25, Math.max(0, (v - 8) / 52)));
    if (W.P) tracer(dt, W.P);
    W.hudT -= dt;
    if (W.hudT <= 0) {
      W.hudT = 0.15;
      const vh = Math.hypot(M.vx, M.vz), fin = M.vy < -0.5 ? Math.min(9.9, vh / -M.vy).toFixed(1).replace('.', ',') : '↑';
      const l2 = W.danger >= 2 && h > 14 && !pres ? '⚠️ OUVRE LA VOILE !' : pres ? `🔥 AU RAS DU RELIEF ${W.proxT.toFixed(1).replace('.', ',')} s` : `sol −${nf(h)} m`;
      hud.style.color = W.danger >= 2 && !pres ? '#ffb347' : '#fff';
      hud.innerHTML = `🦅 ${Math.round(M.v * 3.6)} km/h · ${nf(M.y)} m · finesse ${fin}<br><span style="font-size:13px;opacity:.92">${l2}</span>`;
    }
  });

  ctx.wingsuit = { get vole() { return W.vole; }, etat: W, sauter, decoller, ouvrir, changerVue };
  return ctx.wingsuit;
}
