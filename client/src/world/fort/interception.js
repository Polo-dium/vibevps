// LE CIEL DE LYON (25/12/2026) : du balcon de la boule, on désigne du regard les engins du Couvre-Feu ; un
// intercepteur jaillit de la montagne et les cueille. Mission seulement, jamais dans le jeu libre. Aucun
// système réel : trois salves, un cercle qui verdit, un bouton. La Cloche (bouclier inventé) couvre la ville.
// Coût : sprites, traînées effilées et un dôme, rien d'autre ; tout est retiré à la fin.
import * as THREE from 'three';
import { CLOCHE, LYON, POSTE, SALVES, TIR, menace, placeMenace, rattrapable } from './rempartRegles.js';
import { makeGlowSprite } from '../utils.js';
import { state } from '../../state.js';
import { audio } from '../../audio.js';
import { EN } from '../../i18n.js';

const T = (fr, en) => (EN ? en : fr), SILOS = [[-152, -168], [-236, -176], [-118, -214]];

export function creerInterception(ctx, H) {
  const G = new THREE.Group(); G.name = 'fort-ciel'; G.visible = false; Object.assign(G.userData, { noCull: true, noTile: true, dansInterieur: true }); ctx.scene.add(G);
  const muet = (m) => { m.frustumCulled = false; m.userData.noShadow = true; m.visible = false; G.add(m); return m; };
  const lueur = (c, o = 1) => { const s = makeGlowSprite(c, 1, o); s.material.fog = false; s.material.depthWrite = false; return muet(s); };
  // traînée : cône effilé, tête à l'origine, couché le long du vol
  const cone = new THREE.CylinderGeometry(1, 0, 1, 7, 1, true).translate(0, -0.5, 0);
  const teindre = (r, g, b) => { const q = cone.clone(), n = q.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = q.attributes.position.getY(i) > -0.5 ? 1 : 0; c.set([r * k, g * k, b * k], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q; };
  const matT = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const gRouge = teindre(1, 0.34, 0.12), gBleu = teindre(0.55, 0.9, 1);
  const engins = Array.from({ length: 8 }, () => ({ tete: lueur(0xff6a2a), queue: muet(new THREE.Mesh(gRouge, matT)), m: null }));
  const tirs = Array.from({ length: 6 }, () => ({ tete: lueur(0xbff4ff), queue: muet(new THREE.Mesh(gBleu, matT)), on: false }));
  const eclats = Array.from({ length: 6 }, () => ({ coeur: lueur(0xffffff), halo: lueur(0xffb060), braises: Array.from({ length: 7 }, () => lueur(0xffc27a)), t: 1e9, p: new THREE.Vector3(), d: 1 }));
  // La Cloche : un dôme de lumière, presque invisible, qui sonne quand on la frappe
  const U = { uK: { value: 0 }, uP: { value: new THREE.Vector3() }, uT: { value: 9 }, uV: { value: 1 }, uO: { value: new THREE.Vector3(...POSTE) } };
  const cloche = muet(new THREE.Mesh(new THREE.SphereGeometry(CLOCHE.r, 56, 24, 0, 6.2832, 0, 1.45), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vP, vW; uniform vec3 uO; void main() { vP = position; vW = (modelMatrix * vec4(position, 1.0)).xyz - uO; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP, vW; uniform float uK, uT, uV; uniform vec3 uP;
      void main() { // une bulle : bords et nervures à peine visibles, l'onde quand elle encaisse
        vec2 nh = normalize(vP.xz + 1e-3), vh = normalize(vW.xz); float y = vP.y / ${CLOCHE.r.toFixed(1)}, bord = pow(1.0 - abs(dot(nh, vh)), 5.0) * (1.0 - y), haut = smoothstep(0.93, 1.0, y), a = atan(vP.z, vP.x) * 3.8197, n = smoothstep(0.045, 0.0, abs(fract(a) - 0.5)) * 0.5 + smoothstep(0.03, 0.0, abs(fract(y * 5.0) - 0.5)) * 0.4;
        float f = bord + haut * 0.5 + n * 0.35, d = distance(vP, uP) / ${CLOCHE.r.toFixed(1)}, o = exp(-pow((d - uT * 0.9) * 7.0, 2.0)) * exp(-uT * 1.5) * 2.4 + exp(-d * d * 60.0) * exp(-uT * 2.0) * 3.0;
        vec3 c = mix(vec3(1.0, 0.32, 0.12), vec3(1.0, 0.80, 0.42), uV); gl_FragColor = vec4(c * uK * (f * 0.10 + 0.006 + o * 0.5), 1.0);
        #include <colorspace_fragment>
      }` }))); cloche.position.set(LYON[0], LYON[1] - 120, LYON[2]); cloche.scale.y = CLOCHE.plat;

  // ---------- à l'écran
  let ui = null;
  const css = 'position:fixed;pointer-events:none;';
  function ecran() {
    ui = document.createElement('div'); ui.id = 'fort-viseur'; ui.dataset.noi18n = ''; ui.style.cssText = `${css}inset:0;z-index:29;font:600 14px system-ui,sans-serif;color:#eafcff`;
    ui.innerHTML = `<div style="${css}left:50%;top:50%;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;box-sizing:border-box;border:2px solid rgba(190,235,245,.6);transition:border-color .12s,transform .12s"></div>
      <div style="${css}left:0;right:0;top:calc(50% + 56px);text-align:center;text-shadow:0 1px 4px #000"></div>
      <div style="${css}left:0;right:0;top:9%;text-align:center;font-size:clamp(15px,2vmin + 7px,22px);text-shadow:0 1px 5px #000"></div>
      <div style="${css}left:14px;top:50%;font-size:26px;text-shadow:0 0 6px #000"></div><div style="${css}right:14px;top:50%;font-size:26px;text-shadow:0 0 6px #000"></div>`;
    ui.marques = engins.map(() => { const d = document.createElement('div'); d.style.cssText = `${css}left:0;top:0;width:38px;height:38px;margin:-19px 0 0 -19px;box-sizing:border-box;border:2px solid #ff8a4a;transform-origin:center;display:none`; ui.append(d); return d; });
    document.body.append(ui);
  }

  // ---------- déroulé
  let J = null; // partie en cours
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0), a3 = [], b3 = [];
  const poserTrainee = (m, p, q, larg) => { w.copy(p).sub(q); const l = w.length() || 1; m.position.copy(p); m.quaternion.setFromUnitVectors(haut, w.divideScalar(l)); m.scale.set(larg, l, larg); };
  function eclater(p, ami) {
    const e = eclats.reduce((x, y) => (y.t > x.t ? y : x)); e.t = 0; e.p.copy(p); e.d = p.distanceTo(eye); e.ami = ami; e.graine = Math.random() * 9;
    audio.explosion?.(); setTimeout(() => audio.thunder?.(0.35), 500); ctx.shockAt?.(p.x, p.y, p.z);
  }
  function lancerSalve(i) { J.i = i; J.t = -1.6; J.passes = i === J.reprise ? J.passes : J.passes; J.liste = Array.from({ length: SALVES[i].n }, (_, k) => ({ ...menace(i, k), k, etat: 'attente' })); for (const e of engins) e.m = null; J.dit = false; J.pause = 0; }
  function tirer() {
    if (!J || J.repos > 0 || J.pause > 0) return; const c = J.cible;
    if (!c || J.verrou < TIR.verrou) { audio.dud ? audio.dud() : audio.thud?.(); J.repos = 0.25; J.mot = T('Vise une lueur, attends le vert', 'Aim at a glow, wait for green'); J.motT = 1.6; return; }
    const s = tirs.find((q) => !q.on); if (!s) return; J.repos = TIR.repos; J.tires++;
    c.etat = 'pris'; const [x, z] = SILOS[J.tires % SILOS.length]; s.on = true; s.t = 0; s.c = c; s.a = new THREE.Vector3(x, H(x, z) + 1, z); s.b = new THREE.Vector3(...placeMenace(c, J.t - c.t0 + TIR.vol));
    s.m = new THREE.Vector3(x, s.a.y + 0.55 * s.a.distanceTo(s.b) * 0.4, z).lerp(s.b, 0.12); s.m.y = Math.max(s.m.y, s.a.y + 900);
    audio.rocket?.(0.8); ctx.kick?.(0.012, (Math.random() - 0.5) * 0.012); J.verrou = 0; J.cible = null;
  }
  const clic = (e) => { if (e.button === 0 && J && state.pointerLocked && !state.overlayOpen) { e.stopImmediatePropagation(); tirer(); } };
  const touche = (e) => { if (e.code === 'KeyE' && J && !e.repeat && !state.overlayOpen) { e.stopImmediatePropagation(); tirer(); } };
  function lancer(suite) {
    J = { i: 0, t: 0, coups: 0, passes: 0, tires: 0, verrou: 0, cible: null, repos: 0, pause: 0, liste: [], mot: '', motT: 0, suite, bons: 0, total: 0 };
    G.visible = cloche.visible = true; ecran(); ctx.rangerArme?.(); state.tirAppui = tirer;
    window.addEventListener('mousedown', clic, true); window.addEventListener('keydown', touche, true); lancerSalve(0);
  }
  function finir() {
    J = null; G.visible = false; for (const o of G.children) o.visible = false; ui?.remove(); ui = null; if (state.tirAppui === tirer) state.tirAppui = null; for (const s of tirs) s.on = false; for (const e of eclats) e.t = 1e9;
    window.removeEventListener('mousedown', clic, true); window.removeEventListener('keydown', touche, true);
  }
  const fleche = { g: 0, d: 0 };
  const tick = (dt) => {
    if (!J) return; const cam = ctx.camera; cam.getWorldPosition(eye); cam.getWorldDirection(dir);
    J.t += dt; J.repos -= dt; J.motT -= dt; const S = SALVES[J.i], tact = ctx.tactile?.() ?? 'ontouchstart' in window, cone_ = (tact ? TIR.coneTactile : TIR.cone);
    // ---------- engins
    let mieux = null, angle = cone_, reste = 0; fleche.g = fleche.d = 0; const W = innerWidth, Hh = innerHeight;
    for (const c of J.liste) {
      const t = J.t - c.t0; if (c.etat === 'attente' && t > 0 && J.pause <= 0) { const e = engins.find((q) => !q.m); if (e) { e.m = c; c.etat = 'vole'; c.e = e; } }
      if (c.etat === 'attente' || c.etat === 'vole' || c.etat === 'pris') reste++;
    }
    for (let i = 0; i < engins.length; i++) {
      const e = engins[i], c = e.m, mk = ui.marques[i]; if (!c) { e.tete.visible = e.queue.visible = false; mk.style.display = 'none'; continue; }
      const t = J.t - c.t0; placeMenace(c, t, a3); placeMenace(c, t - 2.4, b3); const d = Math.hypot(a3[0] - eye.x, a3[1] - eye.y, a3[2] - eye.z);
      e.tete.visible = e.queue.visible = true; e.tete.position.set(...a3); e.tete.scale.setScalar(d * (0.045 + 0.006 * Math.sin(J.t * 31 + i)));
      if (t > 0.05) poserTrainee(e.queue, e.tete.position, v.set(...b3), d * 0.0042);
      if (t >= c.T) { // il est passé : la Cloche encaisse
        e.m = null; c.etat = 'passe'; J.coups++; J.total++; U.uP.value.set(...a3).sub(cloche.position); U.uP.value.y /= CLOCHE.plat; U.uT.value = 0; eclater(e.tete.position, false); audio.cloche?.(0.9, 0.2, 0.7);
        if (J.coups >= CLOCHE.coups) { J.pause = 6.5; J.suite.echec?.(); for (const q of engins) q.m = null; for (const q of J.liste) q.etat = 'fini'; } else J.suite.rate?.(J.coups);
        mk.style.display = 'none'; continue;
      }
      // repère à l'écran
      v.set(...a3).project(cam); const devant = v.z < 1, sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * Hh, vu = devant && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      w.set(...a3).sub(eye).normalize(); const an = Math.acos(Math.min(1, w.dot(dir)));
      if (!vu && c.etat === 'vole') { const cote = w.x * -dir.z + w.z * dir.x; if (cote > 0) fleche.d++; else fleche.g++; }
      mk.style.display = vu ? '' : 'none'; const pris = c.etat === 'pris', ici = c === J.cible;
      if (vu) { mk.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) rotate(45deg) scale(${pris ? 0.6 : ici ? 1.15 : 0.9})`; mk.style.borderColor = pris ? '#8fe9ff' : ici && J.verrou >= TIR.verrou ? '#5dff9a' : '#ff8a4a'; mk.style.opacity = rattrapable(c, t) || pris ? 1 : 0.35; }
      if (c.etat === 'vole' && rattrapable(c, t) && an < angle) { angle = an; mieux = c; }
    }
    if (mieux !== J.cible) { J.cible = mieux; J.verrou = 0; } else if (mieux) { const av = J.verrou; J.verrou += dt; if (av < TIR.verrou && J.verrou >= TIR.verrou) audio.bipLaser?.(1); }
    // ---------- intercepteurs
    for (const s of tirs) {
      if (!s.on) { s.tete.visible = s.queue.visible = false; continue; }
      s.t += dt; const u = Math.min(1, s.t / TIR.vol) ** 1.35, f = (k, o) => { const q = 1 - k; return o.set(0, 0, 0).addScaledVector(s.a, q * q).addScaledVector(s.m, 2 * k * q).addScaledVector(s.b, k * k); };
      f(u, s.tete.position); const d = s.tete.position.distanceTo(eye); s.tete.visible = s.queue.visible = true; s.tete.scale.setScalar(Math.max(5, d * 0.04)); poserTrainee(s.queue, s.tete.position, f(Math.max(0, u - 0.2), v), Math.max(0.5, d * 0.0036));
      if (s.t >= TIR.vol) { s.on = false; if (s.c.etat === 'pris') { s.c.etat = 'fini'; if (s.c.e?.m === s.c) s.c.e.m = null; J.bons++; J.mot = T('Intercepté !', 'Intercepted!'); J.motT = 1.1; audio.hitmarker?.(true); } eclater(s.b, true); }
    }
    // ---------- éclats
    for (const e of eclats) {
      e.t += dt; const t = e.t, on = t < 2.6; e.coeur.visible = on && t < 0.5; e.halo.visible = on; for (const q of e.braises) q.visible = on; if (!on) continue;
      e.coeur.position.copy(e.p); e.coeur.scale.setScalar(e.d * 0.16 * Math.min(1, t * 9 + 0.3)); e.coeur.material.opacity = Math.max(0, 1 - t / 0.5);
      e.halo.position.copy(e.p); e.halo.scale.setScalar(e.d * (0.09 + 0.05 * Math.sqrt(t))); e.halo.material.opacity = 0.8 * Math.max(0, 1 - t / 2.2);
      e.braises.forEach((q, i) => { const an = e.graine + i * 0.9, r = e.d * 0.045 * (1 - Math.exp(-t * 2.2)); q.position.set(e.p.x + Math.cos(an) * r, e.p.y + Math.sin(an) * r * 0.8 - e.d * 0.006 * t * t, e.p.z + Math.sin(an * 1.7) * r); q.scale.setScalar(e.d * 0.012 * Math.max(0, 1 - t / 2.6)); });
    }
    // ---------- la Cloche
    U.uT.value += dt; U.uK.value += ((J.coups >= CLOCHE.coups ? 0.35 : 1) - U.uK.value) * Math.min(1, dt * 2); U.uV.value = 1 - J.coups / CLOCHE.coups;
    // ---------- salves
    if (J.pause > 0) { J.pause -= dt; if (J.pause <= 0) { J.coups = 0; lancerSalve(J.i); } }
    else if (!reste && !tirs.some((s) => s.on)) { if (J.i + 1 < SALVES.length) { lancerSalve(J.i + 1); J.t = -3.4; J.suite.salve?.(J.i); } else { const r = { bons: J.bons, passes: J.total }, f = J.suite.fin; J.finT = (J.finT ?? 1.6) - dt; if (J.finT <= 0) { finir(); f?.(r); return; } } }
    const [anneau, mot, tete, g, d] = ui.children, vert = J.verrou >= TIR.verrou && J.cible;
    anneau.style.borderColor = vert ? '#5dff9a' : J.cible ? '#ffd27a' : 'rgba(190,235,245,.6)'; anneau.style.transform = vert ? 'scale(.8)' : 'scale(1)';
    const m = J.motT > 0 ? J.mot : vert ? (tact ? T('TIR !', 'FIRE!') : T('Clic : intercepter', 'Click: intercept')) : ''; if (mot.textContent !== m) mot.textContent = m;
    const l = `${T('Salve', 'Salvo')} ${J.i + 1}/${SALVES.length} · 🚀 ${reste} · ${'🔔'.repeat(Math.max(0, CLOCHE.coups - J.coups))}`; if (tete.textContent !== l) tete.textContent = l;
    const fg = fleche.g ? `◀ ${fleche.g}` : '', fd = fleche.d ? `${fleche.d} ▶` : ''; if (g.textContent !== fg) g.textContent = fg; if (d.textContent !== fd) d.textContent = fd;
  };
  ctx.updatables.push(tick);
  return { lancer, finir, tirer, enCours: () => !!J, partie: () => J, tick, POSTE, G };
}
