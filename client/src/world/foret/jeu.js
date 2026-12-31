// « LA DERNIÈRE GRAINE DE LA SAÔNE » — ce qui se joue dans le val : l'Oreille-de-lune qui guide, le pacte avec un
// Veilleur et sa monture, la plante aux crocs et le Pistil-Pop, les araignées, les trois cristaux, le gardien, la
// graine, la passe noyée, la fuite. Règles et étapes : shared/foret-quete.js ; plan : shared/foret-plan.js.
// D'après la mission du prototype V12 (PR #163, sources de GPT) ; déplacements, vie, commandes et mains sont ceux du jeu.
// Tout se calcule en repère du VAL (local) ; `O` = place du val dans le monde.
import * as THREE from 'three';
import * as P from '../../../../shared/foret-plan.js';
import * as Q from '../../../../shared/foret-quete.js';
import { state } from '../../state.js';
import { audio } from '../../audio.js';
import { ouvrirChoix } from '../../ui/choix.js';
import { suivreMains, brasTenant } from '../../player/mains.js';
import { surface } from './ciel.js';
import { creerChant } from './chant.js';
import { withFill } from '../../player/arms.js';
import { creerAraignees } from './araignee.js';
import { geoQuartz, tailler } from './quartz.js';
import { creerMarcheurs } from './marcheurs.js';

const { E } = Q, { sin, cos, hypot, atan2, min, max, abs, PI } = Math, tactile = matchMedia('(pointer: coarse)').matches, CLE = 'lyon_foret';
const borne = (a, b, x) => min(b, max(a, x)), versAngle = (a, b, k) => a + atan2(sin(b - a), cos(b - a)) * k;

export function creerJeu(ctx, { O, decor, betes, sons, U, scene, quitter }) {
  const G = decor.groupe, notify = (...a) => ctx.notify?.(...a);
  let q = Q.lire((() => { try { return localStorage.getItem(CLE); } catch { return null; } })()); q.e = Q.gardee(q.e); if (q.e === E.RENDRE) q.e = E.FINIE;
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(q)); } catch { /* stockage refusé */ } };
  let t = 0, tEtape = 0, x = 0, y = 0, z = 0, cap = 0, bouge = false, repos = 0, soin = 0; // le joueur, en local

  // ---------- sous-titres (film) et objectif
  const css = document.createElement('style');
  css.textContent = `#foret-dit{position:fixed;left:50%;bottom:max(128px,calc(env(safe-area-inset-bottom) + 118px));transform:translateX(-50%);max-width:min(620px,74vw);text-align:center;font:600 17px/1.4 system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 14px #000;pointer-events:none;z-index:22;opacity:0;transition:opacity .35s}
#foret-cap{position:fixed;left:50%;top:max(58px,calc(env(safe-area-inset-top) + 52px));transform:translateX(-50%);display:flex;align-items:center;gap:7px;padding:3px 11px 3px 8px;border-radius:14px;background:rgba(6,18,20,.42);color:#ffe3a1;font:700 14px/1.3 system-ui,sans-serif;pointer-events:none;z-index:21;opacity:0;transition:opacity .3s}#foret-cap i{font-style:normal;font-size:15px;line-height:1;display:inline-block}
#foret-air{position:fixed;left:50%;bottom:max(46px,calc(env(safe-area-inset-bottom) + 40px));transform:translateX(-50%);display:none;gap:9px;pointer-events:none;z-index:21}#foret-air.v{display:flex}#foret-air i{width:46px;height:46px;border-radius:12px;border:2px solid #ffffff40;background:#04100ecc;color:#ffffff70;font:700 22px/44px system-ui,sans-serif;text-align:center;font-style:normal;display:flex;align-items:center;justify-content:center}#foret-air i img{width:40px;height:40px;filter:drop-shadow(0 0 3px var(--c)) drop-shadow(0 0 1px var(--c))}#foret-air i.l{border-color:#ffe3a1;box-shadow:0 0 12px #ffe3a1aa}#foret-air i.ok{border-color:#7dffb0;background:#0d3a24cc}
#foret-coince{position:fixed;left:50%;top:max(96px,calc(env(safe-area-inset-top) + 90px));transform:translateX(-50%);display:none;padding:9px 16px;border:0;border-radius:18px;background:#ffe3a1;color:#1a1a12;font:700 14px system-ui,sans-serif;z-index:23}
#foret-dit.v{color:#ffd9a0;font-style:italic}#foret-voile{position:fixed;inset:0;background:#dfeef0;opacity:0;pointer-events:none;z-index:30;transition:opacity .5s}`;
  document.head.append(css); const sous = document.createElement('div'); sous.id = 'foret-dit'; const voile = document.createElement('div'); voile.id = 'foret-voile'; document.body.append(sous, voile);
  let finDit = 0; const dit = (s, d = 3.4, voix = s.startsWith('«')) => { sous.textContent = s; sous.className = voix ? 'v' : ''; sous.style.opacity = 1; finDit = t + d; };
  function objectif() {
    const [titre0, aide] = Q.TEXTES[q.e], titre = q.e === E.CRISTAUX ? `${titre0} (${Q.bits(q.cri)}/3)` : titre0, items = Q.ACTES.map(([label], i) => ({ label, done: q.e >= (Q.ACTES[i + 1]?.[1] ?? E.FINIE) }));
    const bonus = [Q.bits(q.ecl) ? `éclats ${Q.bits(q.ecl)}/3` : '', Q.bits(q.plu) ? `plumes ${Q.bits(q.plu)}/3` : ''].filter(Boolean).join(' · ');
    ctx.setLieuQuest?.({ icon: '🌱', title: titre, items, hint: aide + (bonus ? ` — bonus : ${bonus}` : '') });
  }
  function etape(e) {
    if (e <= q.e) return; q.e = e; tEtape = t; garder(); objectif(); dit(Q.TEXTES[e][0] + '.', 3.2); audio.reward?.(); navigator.vibrate?.(30);
    if (e === E.FUIR) debutFuite(); if (e === E.RENDRE) finFuite(); placerPromis();
  }

  // ---------- séparation : personne ne traverse un tronc
  function separer(p, marge) {
    for (const [a, b, r, , h] of decor.murs) { if (abs(a - p.x) > r + marge || abs(b - p.z) > r + marge || (p.haut ?? -99) > h) continue; const d = hypot(a - p.x, b - p.z); if (d < r + marge) { p.x = a + (d ? (p.x - a) / d : 1) * (r + marge); p.z = b + (d ? (p.z - b) / d : 0) * (r + marge); } }
    const l = hypot(p.x, p.z) / (P.RAYON - 3); if (l > 1) { p.x /= l; p.z /= l; }
  }
  // ---------- bêtes
  const faune = []; const bete = (x0, z0, douce) => { const p = { x: x0, z: z0 }; separer(p, 1.4); const b = betes.creer(p.x, p.z, douce); faune.push(b); return b; };
  const guide = bete(...P.OREILLES[0], true); for (const o of P.OREILLES.slice(1)) bete(...o, true);
  const promis = bete(...P.VEILLEURS[0], false); for (const v of P.VEILLEURS.slice(1)) bete(...v, false);
  const gardien = betes.creer(P.ANTRE.x, P.ANTRE.z, false); gardien.irisDe(0xfff3c4); const chair = []; gardien.racine.traverse((m) => { if (m.isMesh && !m.parent.userData.oeil) chair.push(m); }); gardien.racine.scale.setScalar(1.85);
  // (31/12/2026, Polo : « les yeux apparaissent, et vu qu'on l'a déjà [monté], ça casse la surprise ») : ce n'est plus la même
  // bête en rouge. Un ancêtre blanc comme l'os, énorme, des cristaux plein l'échine ; et avant lui, le noir ouvre des yeux PARTOUT.
  { const os = new Map(); for (const m of chair) { if (m === gardien.ombre || m.material.isMeshBasicMaterial) continue; let k = os.get(m.material); if (!k) { k = m.material.clone(); const o = m.material, p = o.userData.shaderPatch ?? o.onBeforeCompile; k.onBeforeCompile = (sh, r) => { p?.(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float gr = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(vec3(0.16, 0.15, 0.2), vec3(0.86, 0.83, 0.74), smoothstep(0.005, 0.16, gr)); }').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.34, 0.33, 0.4);'); }; k.userData = { ...o.userData, shaderPatch: k.onBeforeCompile, shaderPatchKey: `${o.userData.shaderPatchKey ?? ''}|os` }; k.customProgramCacheKey = () => `${o.customProgramCacheKey?.() ?? ''}|os`; os.set(m.material, k); } m.material = k; }
    const g = geoQuartz(true), mq = tailler(new THREE.MeshBasicMaterial({ color: 0xffd98a })); for (let i = 0; i < 7; i++) { const c = new THREE.Mesh(g, mq), u = i / 6 * 2 - 1, k = 0.34 + 0.3 * (1 - u * u); c.position.set(0.16 * sin(i * 2.4), 0.5 + 0.12 * (1 - u * u), -u * 0.72 - 0.12); c.scale.set(k * 0.7, k, k * 0.7); c.rotation.set(-0.35 - u * 0.4, i, 0.3 * sin(i * 2.4)); c.userData.noCull = true; gardien.corps.add(c); chair.push(c); } }
  // les yeux du noir : des paires de points ouvertes une à une sur les parois, et refermées d'un coup
  const regards = (() => { const N = 26, p = new Float32Array(N * 6), k = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const a = i * 2.4, r = 10.6 + 1.6 * sin(i * 5.1), X = -101 + r * cos(a), Z = -132 + r * sin(a), h = P.sol(-101, -132) + 1.1 + 4.2 * ((i * 0.618) % 1), e = 0.13 + 0.09 * ((i * 0.37) % 1); for (const s of [0, 1]) { p.set([X - sin(a) * e * (s * 2 - 1), h, Z + cos(a) * e * (s * 2 - 1)], (i * 2 + s) * 3); k[i * 2 + s] = i / N; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('rang', new THREE.BufferAttribute(k, 1));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, map: { value: decor.etincelle } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float rang; uniform float k; varying float f; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); f=smoothstep(rang*.72,rang*.72+.05,k)*(1.-smoothstep(.93,.96,k)); gl_PointSize=f*clamp(125./-q.z,3.,18.); gl_Position=projectionMatrix*q; }', fragmentShader: 'uniform sampler2D map; varying float f; void main(){ gl_FragColor=vec4(vec3(1.,.9,.62)*texture2D(map,gl_PointCoord).a*f*1.5,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; m.userData.noCull = m.userData.noTile = true; G.add(m); return m; })();
  if (q.e > E.PARLER) { promis.lie = true; promis.irisDe(0x6afeff); } if (q.e > E.GARDIEN) { gardien.lie = true; gardien.irisDe(0x6afeff); }
  function placerPromis() { if (!promis.lie || M.on) return; const a = Q.attend(q.e); if (hypot(promis.x - x, promis.z - z) > 24 || q.e >= E.PASSE) { promis.x = a.x; promis.z = a.z; separer(promis, 0.8); } promis.y = P.sol(promis.x, promis.z); promis.etat = 'ami'; }
  const changer = (b, e, d = 0) => { b.etat = e; b.chrono = d; };
  const dist = (b) => hypot(x - b.x, z - b.z), pan = (b) => borne(-1, 1, sin(atan2(x - b.x, z - b.z) - cap));
  // cercles du pacte
  const pacte = new THREE.Group(); G.add(pacte); pacte.visible = false; const anneaux = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 60).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0x8dfff0, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); m.userData.noCull = true; pacte.add(m); return m; });
  let invoque = null, face = null; const blesser = (n, qui) => { ctx.morsure?.(n, qui); };

  function rencontre(b, dt) {
    const d = dist(b) || 0.01, dx = (x - b.x) / d, dz = (z - b.z) / d; b.racine.visible = d < 72 && !P.sousVoute(x, z) && !ctx.nage?.dessous; if (!b.racine.visible && b !== guide) { if (!b.lie) changer(b, 'veille'); return; }
    b.chrono -= dt; let v = 0;
    if (b === guide && q.e === E.SUIVRE) return mener(b, dt);
    if (b.douce) {
      if (d < 16 && d > 2.75 && !M.on) { v = min(5, (d - 2.68) * 4); changer(b, 'course'); }
      else if (d <= 2.75) { if (b.etat !== 'accueil') { sons.coup('douce', 0.5, 0, pan(b), 1.05); if (t > soin) { soin = t + 22; ctx.requinquer?.(); dit('L’Oreille-de-lune te soigne.', 2); } } changer(b, 'accueil'); } else changer(b, 'veille');
    } else if (!b.lie && !M.on && !invoque && t >= repos && q.e >= E.PARLER) {
      if (b.etat === 'veille' && d < (b === promis ? 27 : 19) && b.chrono <= 0) { changer(b, 'alerte', 1.25); sons.coup('grogne-0', 0.9, d, pan(b)); dit('Il baisse les cornes… Ne bouge plus.', 2.2); }
      else if (b.etat === 'alerte' && b.chrono <= 0) { changer(b, 'charge', 3.6); b.fuite = false; sons.coup('rugit', 0.8, d, pan(b)); }
      if (b.etat === 'charge') {
        if (bouge) b.fuite = true;
        if (d <= 4.7) {
          if (b.fuite) { blesser(24, 'un Veilleur'); changer(b, 'recul', 1.5); dit('Le choc te repousse. Reste immobile dès qu’il charge.', 3.4); audio.thud?.(); } else { changer(b, 'face', 9); dit(tactile ? '« Tu n’as pas fui. Parle. »' : '« Tu n’as pas fui. Parle. »', 8); sons.coup('grogne-1', 0.6, 0, pan(b), 0.8); }
        } else if (b.chrono < 0) changer(b, 'veille', 2); else v = 13;
      } else if (b.etat === 'face' && (bouge || b.chrono < 0 || d > 5.6)) { changer(b, 'recul', 1.5); dit('Il reprend son élan.', 1.8); } else if (b.etat === 'recul') { v = -5; if (b.chrono < 0) changer(b, 'veille', 1.4); }
    } else if (!b.lie && b !== invoque) changer(b, 'veille');
    if (b.lie && !b.douce && d < 3.6) v = -4; // (il se recule : on ne se retrouve pas dans ses côtes)
    b.vm = (b.vm ?? 0) + (v - (b.vm ?? 0)) * min(1, dt * 7); if (abs(b.vm) < 0.05) b.vm = 0; v = b.vm; b.x += dx * v * dt; b.z += dz * v * dt; if (v) separer(b, b.douce ? 0.2 : 0.6);
    b.y += (max(-0.12, P.sol(b.x, b.z)) - b.y) * min(1, dt * 10); if (d < 40) b.cap = versAngle(b.cap, atan2(dx, dz), min(1, dt * 6)); betes.poser(b, t, dt, v);
  }
  // le guide : il court devant, se retourne, attend
  const CHEMIN = [[-2, 194], [-5, 180], [-7, 166], [-8.6, 152], [-10.5, 141], [-15, 126], [-25, 112]]; let pas = 0;
  function mener(b, dt) {
    const d = dist(b), c = CHEMIN[pas], e = hypot(c[0] - b.x, c[1] - b.z) || 0.01; let v = 0, but = atan2(x - b.x, z - b.z);
    if (d < 9.5) { v = min(8.5, 3 + (9.5 - d)); but = atan2(c[0] - b.x, c[1] - b.z); if (e < 1.6) { if (pas < CHEMIN.length - 1) pas++; else v = 0; } b.etat = 'course'; } else b.etat = d < 14 ? 'accueil' : 'veille';
    if (v) { b.x += (c[0] - b.x) / e * v * dt; b.z += (c[1] - b.z) / e * v * dt; separer(b, 0.3); } b.y = max(0, P.sol(b.x, b.z)); b.cap = versAngle(b.cap, but, min(1, dt * 7)); betes.poser(b, t, dt, v);
    if ((b.cri = (b.cri ?? 3) - dt) < 0) { b.cri = 6 + Math.random() * 5; sons.coup('douce', 0.5, d, pan(b), 1.05); }
  }
  // ---------- LE GARDIEN DE L'ANTRE : des yeux partout dans le noir, puis plus rien, puis LUI ; il ne juge que l'immobilité
  let eveil = 0, echecs = 0, tire = false; const dansAntre = () => hypot(x + 101, z + 132) < 13.5 && y < 6;
  function veillerAntre(dt) {
    const b = gardien; if (b.lie) { b.racine.visible = hypot(x + 101, z + 132) < 40; b.x += (-101 - b.x) * dt; b.z += (-122.5 - b.z) * dt; b.y = P.sol(b.x, b.z); b.cap = versAngle(b.cap, atan2(x - b.x, z - b.z), dt * 2); chair.forEach((m) => { m.visible = true; }); if (b.racine.visible) betes.poser(b, t, dt, 0); return; }
    if (q.e < E.GARDIEN || !dansAntre() || t < repos) { eveil = 0; tire = false; b.racine.visible = regards.visible = false; b.x = P.ANTRE.x; b.z = P.ANTRE.z; changer(b, 'veille'); return; }
    b.racine.visible = true; const avant = eveil; eveil += dt; const NOIR = 3.1; regards.visible = eveil < NOIR; regards.material.uniforms.k.value = eveil / NOIR; b.racine.visible = eveil > NOIR + 0.35; chair.forEach((m) => { m.visible = true; }); if (avant < NOIR + 0.35 && eveil >= NOIR + 0.35) { sons.coup('rugit', 1, 0, pan(b), 0.62); audio.thud?.(); navigator.vibrate?.([60, 40, 120]); }
    if (avant < 0.4 && eveil >= 0.4) sons.coup('grogne-0', 0.8, 0, pan(b), 0.7);
    const d = dist(b) || 0.01, dx = (x - b.x) / d, dz = (z - b.z) / d; let v = 0; b.cap = atan2(dx, dz); b.chrono -= dt;
    if (b.etat === 'veille' && eveil > 4.4 && b.chrono <= 0) { changer(b, 'alerte', 3); dit(echecs > 1 ? 'Lâche les commandes. Ne tire pas.' : '« Tu es venu voler mon trésor ? »', 3); }
    else if (b.etat === 'alerte' && b.chrono <= 0) { changer(b, 'charge', 3.4); b.fuite = false; sons.coup('rugit', 1, 0, pan(b), 0.85); }
    else if (b.etat === 'charge') {
      if (bouge) b.fuite = true;
      if (d > 4.6) v = 11; else if (b.fuite || tire) { echecs++; blesser(25, 'le gardien de l’antre'); changer(b, 'recul', 2); tire = false; dit(echecs === 1 ? '« J’entends tes pas. Peux-tu écouter les miens ? »' : 'Reste immobile pendant toute la charge.', 3.6); audio.thud?.(); }
      else { changer(b, 'face', 12); dit('« Tu restes… Alors, que viens-tu chercher ? »', 9); sons.coup('grogne-1', 0.6, 0, 0, 0.75); }
    } else if (b.etat === 'face' && (bouge || b.chrono <= 0)) changer(b, 'recul', 1.8);
    else if (b.etat === 'recul') { b.x += (P.ANTRE.x - b.x) * dt * 3; b.z += (P.ANTRE.z - b.z) * dt * 3; if (b.chrono <= 0) changer(b, 'veille', 0.7); }
    b.vm = (b.vm ?? 0) + (v - (b.vm ?? 0)) * min(1, dt * 8); v = b.vm; b.x += dx * v * dt; b.z += dz * v * dt; b.y = P.sol(b.x, b.z); betes.poser(b, t, dt, v);
  }

  // ---------- LA MONTURE : on dirige au regard, SAUT = le bond
  const M = { on: false, x: 0, y: 0, z: 0, v: 0, vy: 0, air: false, cap: 0, eye: 0, pousse: 1 };
  function monter() {
    if (M.on || ctx.nage?.actif) return; const b = promis; Object.assign(M, { on: true, x: b.x, y: b.y, z: b.z, v: 0, vy: 0, air: false, cap: b.cap + PI, eye: 1.62, tSaut: 1 }); b.racine.visible = true;
    ctx.rangerArme?.(); ctx.setLook?.(M.cap, -0.06); ctx.rideFollow?.(suivreMonture); ctx.sansCorps = true; if (tactile) document.body.classList.add('foret-monte'); M.yo = b.y;
    dit(tactile ? 'Dirige au regard. SAUT : le bond.' : 'Dirige au regard, Z pour galoper. ESPACE : le bond.', 4); sons.coup('grogne-1', 0.5, 0, 0, 1.1);
  }
  const _oeil = { x: 0, y: 0, z: 0, eye: 0.4, pitch: 0, roll: 0 };
  function suivreMonture(dt) { // (au même instant que la caméra : la bête ne traîne jamais derrière l'œil)
    if (dt > 0 && M.on) chevaucher(min(dt, 0.05)); // sa physique se joue ICI, avec le dt de CETTE image : jouée après la caméra, elle saccadait dès que les images n'avaient pas la même durée
    const b = promis; b.x = M.x; b.y = M.yo; b.z = M.z; b.cap = M.cap + PI; b.enVol = M.air; b.tangage = M.air ? borne(-0.3, 0.34, -M.vy * 0.024) : 0;
    b.racine.position.set(b.x, b.y, b.z); b.racine.rotation.y = b.cap;
    const h = 3.62 + (M.air ? 0 : 0.04 * sin(b.phase * 2) * borne(0, 1, M.v / 8)), c = M.cap; _oeil.x = M.x + sin(c) * 0.95 + O.x; _oeil.z = M.z + cos(c) * 0.95 + O.z; _oeil.y = M.yo + h - 0.4; _oeil.roll = M.roulis ?? 0; return _oeil;
  }
  function descendre(jete = false) {
    if (!M.on) return; M.on = false; ctx.rideFollow?.(null); ctx.sansCorps = false; document.body.classList.remove('foret-monte'); const b = promis; changer(b, 'ami'); b.enVol = false; b.tangage = 0;
    const X = jete ? M.x : M.x + cos(M.cap) * 3.3, Z = jete ? M.z : M.z - sin(M.cap) * 3.3; (ctx.rideTick ?? ctx.teleport)?.(X + O.x, jete ? M.y + 0.6 : P.sol(X, Z) + 0.05, Z + O.z);
  }
  ctx.abortRides?.push(() => { if (M.on) { M.on = false; ctx.rideFollow?.(null); ctx.sansCorps = false; document.body.classList.remove('foret-monte'); promis.enVol = false; } });
  let sautAvant = false;
  // LE BOND (31/12/2026, Polo : « j'ai appuyé sur sauter, il a pas sauté par-dessus ») : appuyé trop tôt, l'appel est
  // GARDÉ et part au bord ; l'élan est calé sur la largeur à franchir. Il suffit donc d'appuyer en arrivant.
  const devant = (d) => P.fenteD(M.x - sin(M.cap) * d, M.z - cos(M.cap) * d), bordDevant = () => { for (let d = 0; d <= Q.APPEL; d += 0.5) if (devant(d) < 0.4) return d; return null; };
  function bondir() {
    M.appel = 0; M.air = true; M.vy = Q.BOND; M.elan = 1.16; M.volV = 0; const D = Q.largeur(devant); if (D) M.volV = max(M.v * 1.16, Q.elan(D, M.y - P.sol(M.x - sin(M.cap) * D, M.z - cos(M.cap) * D)));
    sons.coup('grogne-1', 0.7, 0, 0, 1.25); navigator.vibrate?.(25);
  }
  function chevaucher(dt) {
    const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 }, l = ctx.lookYaw?.() ?? 0, n = min(1, hypot(ax.fwd, ax.strafe)), saut = !!ctx.jumpHeld?.(), VG = Q.galop(q.plu) * (q.e === E.FUIR ? 1.06 : 1);
    if (!M.air) {
      const veut = n > 0.12 ? l + atan2(-ax.strafe, ax.fwd) : l; if (n > 0.12 || M.v < 0.5) { const c0 = M.cap; M.cap = versAngle(M.cap, veut, 1 - Math.exp(-dt * (M.v > 3 ? 3.4 : 5))); M.roulis = (M.roulis ?? 0) + (borne(-0.07, 0.07, atan2(sin(M.cap - c0), cos(M.cap - c0)) / dt * 0.035) - (M.roulis ?? 0)) * min(1, dt * 5); }
      M.v += ((n > 0.12 ? VG * n : 0) - M.v) * (1 - Math.exp(-dt * (n > 0.12 ? 1.5 : 3)));
      const bord = (saut && !sautAvant) || M.appel ? bordDevant() : null;
      if (M.appel && (bord === null || t - M.appel > 2.5)) M.appel = 0; if (saut && !sautAvant) { if (bord !== null && bord > 2) M.appel = t; else bondir(); }
      if (M.appel && !M.air) { M.v += (VG - M.v) * min(1, dt * 4); if (bord !== null && bord <= max(1.6, M.v * dt * 1.5)) bondir(); }
    } else { if (saut && !sautAvant && M.vy < 0 && M.elan === 1 && t - (M.chute ?? -9) < 0.4) bondir(); M.vy -= Q.GRAVITE * dt; }
    sautAvant = saut; const v = M.air && M.volV ? M.volV : M.v * (M.air ? M.elan ?? 1 : 1), nx = M.x - sin(M.cap) * v * dt, nz = M.z - cos(M.cap) * v * dt, p = { x: nx, z: nz, haut: M.y }; separer(p, 1.05);
    const g0 = P.sol(M.x, M.z); let g = P.sol(p.x, p.z);
    const interdit = P.grotteD(p.x, p.z).d < 1.5 || (P.passeD(p.x, p.z).d < 0.5 && g < -1) || (!M.air && g - g0 > 1.25 * max(0.02, hypot(p.x - M.x, p.z - M.z))) || (M.air && g > M.y + 1.6);
    if (interdit) { M.v *= Math.exp(-dt * 9); g = g0; } else { if (hypot(p.x - nx, p.z - nz) > 0.05) M.v *= Math.exp(-dt * 5); M.x = p.x; M.z = p.z; }
    if (M.air) { M.y += M.vy * dt; if (M.y <= g && M.vy < 0) { if (g < -0.55) { M.chu = true; return; } M.y = g; if (M.vy < -9) { audio.thud?.(); navigator.vibrate?.(35); } M.air = false; M.vy = 0; M.volV = 0; } }
    else if (g < -1.1) { M.chu = true; return; } else { if (g < M.y - 0.9) { M.air = true; M.vy = -1; M.elan = 1; M.volV = 0; M.chute = t; } else M.y += (g - M.y) * min(1, dt * 14); }
    M.yo = M.air ? M.y : (M.yo ?? M.y) + (M.y - (M.yo ?? M.y)) * min(1, dt * 9); betes.poser(promis, t, dt, M.air ? 0.01 : M.v > 0.6 ? M.v : 0, true); /* (le relief lissé : plus de coups de cahot) */
    // au bord de la Fente : le conseil arrive à temps
    if (!M.air) { const f = min(devant(9), devant(13)); if (f < 1 && !M.appel && M.v > 7 && (M.averti ?? 0) < t) { M.averti = t + 6; dit('SAUTE !', 1.1); } }
  }
  function tomber() { // dans l'eau : il rejoint la rive sans nous, on nage jusqu'à une grève
    const sud = M.z > P.fenteZ(M.x), gx = P.GREVES.reduce((a, b) => (abs(b - M.x) < abs(a - M.x) ? b : a)); descendre(true); promis.x = sud || q.e < E.CHANTER ? gx : M.x; promis.z = P.fenteZ(promis.x) + 30; separer(promis, 0.8); promis.y = P.sol(promis.x, promis.z);
    dit('Raté ! Nage jusqu’à la plage : il t’y attend.', 5);
  }

  // ---------- LA PLANTE AUX CROCS, LE PISTIL-POP
  const { piece, groupe, fuseau } = betes, B = P.PLANTE, by = P.sol(B.x, B.z), fleur = groupe(G, B.x, by, B.z), gueule = groupe(fleur, 0, 1.6, 0), machoires = []; fleur.scale.setScalar(1.35);
  fuseau(fleur, 0x4a923a, [[0, 0, 0], [0.25, 0.62, -0.2], [0, 1.6, 0]], [0.29, 0.21, 0.23]);
  for (const d of [-1, 1]) { piece(fleur, 0x81b848, d * 0.69, 0.51, 0, 0.94, 0.18, 0.39).rotation.z = d * 0.52; const m = groupe(gueule); machoires.push(m); piece(m, 0xcc3957, 0, d * 0.27, 0.26, 0.88, 0.37, 0.77); piece(m, 0x711441, 0, d * 0.055, 0.33, 0.77, 0.1, 0.75); for (let j = -2; j <= 2; j++) piece(m, 0xffefb5, j * 0.26, -d * 0.074, 1 - 0.063 * j * j, 0.084, 0.19, 0.09, betes.pointe).rotation.x = d > 0 ? PI : 0; }
  const sac = piece(gueule, 0xc0ff43, 0, 0, 0.5, 0.36, 0.33, 0.36, betes.boule, true);
  const ronce = (x0, z0, lx, lz, n, h, col = 0x423052, gem = 0xc189fd) => { const g = groupe(G, x0, P.sol(x0, z0), z0); for (let k = 0; k <= n; k++) { const u = k / n * 2 - 1; fuseau(g, col, [[lx * u, -0.4, lz * u], [lx * u + 0.2, h * 0.33, lz * u + 0.45], [lx * u, h * 0.66, lz * u - 0.35], [lx * u, h, lz * u + 0.2]], [0.3, 0.22, 0.15, 0.06]); if (gem) piece(g, gem, lx * u + 0.24, 1.6 + 0.45 * sin(k * 2), lz * u, 0.09, 0.18, 0.09, new THREE.OctahedronGeometry(), true); } betes.regrouper(g, `r${x0}`); g.traverse((o) => { o.userData.noCull = true; }); g.userData.y0 = g.position.y; return g; };
  const cloison = (g, ax, az, bx, bz) => { const c = { minX: min(ax, bx) + O.x - 0.4, maxX: max(ax, bx) + O.x + 0.4, minZ: min(az, bz) + O.z - 0.4, maxZ: max(az, bz) + O.z + 0.4, minY: -3, maxY: 11, seg: [ax + O.x, az + O.z, bx + O.x, bz + O.z], noClimb: true }; ctx.colliders.push(c); g.userData.c = c; };
  const epines = ronce(B.x, B.z - 1.6, 4.4, 0, 8, 3.4, 0x367142, 0); cloison(epines, B.x - 5, B.z - 1.6, B.x + 5, B.z - 1.6);
  const R = P.RACINES, rx = 0.6, rz = 4.6, racines = ronce(R.x, R.z, rx, rz, 8, 6.4, 0x4a3a2c, 0x8dfff0); cloison(racines, R.x - rx, R.z - rz, R.x + rx, R.z + rz);
  const verrou = ronce(-88.6, -126.6, 2, -4.6, 9, 6.2, 0x33283f, 0xff8f6b); cloison(verrou, -86.4, -131.6, -90.8, -121.6); const ronces = ronce(-115.8, -133, 0, 6, 11, 6); cloison(ronces, -115.8, -139.5, -115.8, -126.5); const rideau = ronce(-124.5, -133, 0, 5, 8, 6.6, 0x345752, 0); cloison(rideau, -124.5, -138.5, -124.5, -127.5);
  const grille = ronce(-154.4, -68.6, 5.4, -1.8, 9, 5, 0x2f4a4a, 0x7dfff0); grille.position.y = -4.1; grille.userData.y0 = -4.1; // la passe noyée, fermée jusqu'à la plongée
  const ouvrir = (g, dt, on) => { if (!on || g.userData.parti) return; if (g.userData.c) { ctx.colliders.remove?.(g.userData.c) ?? retirer(g.userData.c); g.userData.c = null; sons.coup('visqueux', 0.4, 0, 0, 0.4); } g.position.y -= dt * 3.2; if (g.position.y < g.userData.y0 - 7.5) { g.userData.parti = true; g.visible = false; } };
  const retirer = (c) => { const i = ctx.colliders.indexOf?.(c); if (i >= 0) ctx.colliders.splice(i, 1); else { c.maxY = -99; c.minY = -100; } };
  // l'outil, dans la main du joueur : petit, il ne mange plus l'écran
  const outil = new THREE.Group(); outil.visible = false; ctx.camera.add(outil); const main = new THREE.Group(), arme = groupe(outil), baton = groupe(outil); outil.add(main); const poing = new THREE.Group(), penche = groupe(outil); penche.add(poing); penche.rotation.x = -0.32; /* deux prises, poignet dans l'axe de l'avant-bras (31/12/2026, Polo : « mets-le plus droit ») */
  suivreMains((s) => { if (!s) return; main.clear(); try { main.add(brasTenant(s, true, 0.017, new THREE.Vector3(0.2, 0.05, 1), withFill).groupe); poing.clear(); poing.add(brasTenant(s, true, 0.017, new THREE.Vector3(0.5, 0.05, 1), withFill).groupe); } catch (e) { console.warn('[forêt] main', e); } main.rotation.z = poing.rotation.z = -PI / 2; for (const m of [main, poing]) m.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); });
  piece(baton, 0x6e4526, 0, 0.1, 0, 0.019, 0.3, 0.02); piece(baton, 0x82cd56, 0.03, 0.33, 0, 0.05, 0.02, 0.022).rotation.z = 0.64; baton.rotation.x = -0.32;
  piece(arme, 0x4d3020, 0, -0.004, 0.002, 0.0155, 0.062, 0.0165); piece(arme, 0x4bba70, 0, 0.062, -0.05, 0.036, 0.034, 0.098); piece(arme, 0xc9ff38, 0, 0.088, 0.012, 0.03, 0.03, 0.03, betes.boule, true); for (let k = 0; k < 8; k++) piece(arme, k % 2 ? 0xff7454 : 0xffbb39, 0.04 * sin(k * PI / 4), 0.068 + 0.04 * cos(k * PI / 4), -0.128, 0.018, 0.036, 0.015).rotation.z = -k * PI / 4; piece(arme, 0x622048, 0, 0.068, -0.134, 0.026, 0.026, 0.03);
  outil.traverse((o) => { o.userData.noCull = true; o.frustumCulled = false; if (o.isMesh) o.castShadow = false; });
  const graine = groupe(outil, -0.32, 0.03, -0.1); piece(graine, 0xffdb73, 0, 0, 0, 0.032, 0.05, 0.032, betes.boule, true); graine.visible = false;
  const boules = [0, 1, 2, 3].map(() => { const o = piece(G, 0xd4ff47, 0, 0, 0, 0.11, 0.11, 0.11, betes.boule, true); o.visible = false; o.userData.noCull = true; return { o, k: 1 }; }), acide = piece(G, 0xbaff28, 0, 0, 0, 0.26, 0.26, 0.26, betes.boule, true); acide.visible = false; acide.userData.noCull = true;
  const marcheurs = creerMarcheurs({ G, dit, sons, bouge: () => bouge, fini: () => { dit('Ils n’étaient que dans ta tête.', 4.5); etapeMuette(E.GARDIEN); } });
  const chant = creerChant({ G, O, decor, betes, ctx, dit, sons, etat: () => q.e, joueur: () => ({ x, z, cap, monte: M.on }), fini: () => etape(E.ENTRER) });
  let cycle = 0, jet = null, coup = -9, pret = 0; const pres = () => hypot(x - B.x, z - B.z), combat = () => q.arme < 2 && pres() < 10 && z > B.z - 1 && abs(q.e - E.ENTRER) < 1;

  // ---------- ARAIGNÉES (modèle de GPT)
  const troupe = creerAraignees(G, P.ARAIGNEES.length, decor.eclairer, ctx.detail === 'eleve');
  const araignees = P.ARAIGNEES.map(([ax, az]) => { const g = new THREE.Object3D(); g.position.set(ax, P.sol(ax, az) + 0.42, az); return { g, pas: ax, amp: 0, x: ax, z: az, y: g.position.y, vie: true, mord: 0, mort: 0, dedans: P.sousVoute(ax, az) }; });
  function ramper(dt) {
    if (q.e > E.CRISTAUX) { for (const b of araignees) if (b.vie) { b.vie = false; b.mort = 0.7; } } /* les cristaux allumés, elles filent : place aux marcheurs */
    for (const b of araignees) {
      if (b.mort > 0) { b.mort -= dt; b.g.rotation.x += dt * 7; b.g.position.y += (b.mort - 0.35) * dt * 6; b.g.scale.setScalar(max(0.01, b.mort / 0.7)); if (b.mort <= 0) b.g.visible = false; continue; }
      if (!b.vie) continue; const d = hypot(x - b.x, z - b.z); b.g.visible = d < 46 && !ctx.nage?.dessous; if (!b.g.visible) continue;
      const chasse = q.arme >= 2 && d < 10 && P.sousVoute(x, z) === b.dedans && !dansAntre() && t >= repos && !M.on && !ctx.nage?.actif;
      if (chasse && !b.vu) { b.vu = true; sons.coup('insecte', 0.9, d, pan(b), 0.7); }
      if (chasse && d > 1.25) { const v = 2.5 * dt / d, p = { x: b.x + (x - b.x) * v, z: b.z + (z - b.z) * v }; separer(p, 0.3); if (!b.dedans || P.grotteD(p.x, p.z).d < -0.6) { b.x = p.x; b.z = p.z; } if ((b.bruit = (b.bruit ?? 0) - dt) < 0) { b.bruit = 0.5 + Math.random() * 0.5; sons.coup('insecte', 0.45, d, pan(b), 0.8 + Math.random() * 0.4); } }
      b.y = P.sol(b.x, b.z) + 0.45; b.g.position.set(b.x, b.y + 0.03 * sin(t * 12), b.z); b.g.rotation.y = atan2(x - b.x, z - b.z); b.amp += ((chasse && d > 1.25 ? 1 : 0.08) - b.amp) * min(1, dt * 8); b.pas += dt * (chasse ? 15 : 2.2);
      if (chasse && d < 1.55 && t > b.mord) { b.mord = t + 1.8; blesser(9, 'une araignée du val'); sons.coup('visqueux', 0.7, 0, pan(b)); }
    }
    let vues = 0; for (const [i, b] of araignees.entries()) { if (b.g.visible) vues++; troupe.poser(i, b.g, b.pas, b.amp); } troupe.fini(vues);
  }
  // ---------- LES TROIS CRISTAUX : éteints, ils pulsent ; touchés, ils éclairent la salle
  const quartz = geoQuartz(true), cristaux = P.CRISTAUX.map(([a, b, h], i) => { const g = groupe(G, a, P.sol(a, b) + h, b), m = new THREE.Mesh(quartz, tailler(new THREE.MeshBasicMaterial({ color: 0x3b7f8c }))); m.scale.set(0.95, 1.05, 0.95); g.add(m); const l = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: decor.halo, color: 0x5fdcff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(l); tigeA(a, b, h); g.traverse((o) => { o.userData.noCull = true; }); return { g, m, l, i, x: a, z: b, y: P.sol(a, b) + h, on: !!(q.cri & (1 << i)) || q.e > E.CRISTAUX, eclat: 0 }; });
  function tigeA(a, b, h) { const s = P.sol(a, b); fuseau(G, 0x4a5566, [[a, s - 0.4, b], [a + 0.15, s + h * 0.4, b - 0.1], [a, s + h - 0.8, b]], [0.62, 0.34, 0.12]).userData.noCull = true; }
  const lotus = groupe(G, P.GRAINE.x, P.sol(P.GRAINE.x, P.GRAINE.z) + 1.35, P.GRAINE.z); for (let k = -6; k <= 6; k++) { const p = groupe(lotus); p.rotation.y = k * 2.4; piece(p, k % 2 ? 0x54fcd3 : 0x88befc, 0, -0.3, 0.57, 0.21, 0.15, 0.58, betes.boule, true).rotation.x = -0.48; } piece(lotus, 0xffdb73, 0, 0.26, 0, 0.29, 0.47, 0.29, betes.boule, true); { const l = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: decor.halo, color: 0xffcf6a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); lotus.add(l); lotus.userData.halo = l; } lotus.traverse((o) => { o.userData.noCull = true; });

  // ---------- tirer : le bâton, puis le Pistil-Pop (dans l'axe du regard, une petite aide pour ce qui est tout près de l'axe)
  const _o = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
  function frapper() {
    if (state.overlayOpen || M.on || ctx.nage?.actif || t < pret || invoque) return; pret = t + 0.36; coup = t;
    if (q.arme < 2) {
      if (q.e === E.CHANTER && chant.pres()) { audio.swingOf?.('baton'); chant.frapperDevant(cap); return; }
      if (q.arme === 1 && pres() < 5.2) { cueillir(); return; } audio.swingOf?.('baton'); if (pres() > 4.8 || !combat()) return;
      if (cycle < 1.7) { dit('Attends qu’elle crache !', 1.3); return; } touches++; sons.coup('visqueux', 0.9, 0, 0, 0.8); navigator.vibrate?.(30); if (touches >= 3) { q.arme = 1; garder(); dit('Elle est sonnée. Cueille sa fleur !', 3); sons.coup('rugit', 0.5, 0, 0, 1.6); } else dit(touches === 1 ? 'Bien ! Encore.' : 'Encore un coup !', 1.2); return;
    }
    ctx.camera.getWorldDirection(_v); ctx.camera.getWorldPosition(_o); _o.x -= O.x; _o.z -= O.z; let but = null, bd = 34, br = 0;
    const essai = (a, b, c, r, f) => { _c.set(a, b, c).sub(_o); const l = _c.dot(_v); if (l < 0.4 || l > bd) return; const e = Math.sqrt(max(0, _c.lengthSq() - l * l)); if (e < r + l * 0.035) { bd = l; br = f; but = [a, b, c]; } };
    for (const b of araignees) if (b.vie && b.g.visible) essai(b.x, b.y, b.z, 0.75, () => { b.vie = false; b.mort = 0.7; sons.coup('visqueux', 0.9, 0, pan(b), 0.7); });
    for (const c of cristaux) if (!c.on && q.e >= E.ENTRER) essai(c.x, c.y, c.z, 0.95, () => allumer(c));
    if (dansAntre() && !gardien.lie && q.e === E.GARDIEN) { tire = true; if (gardien.racine.visible) essai(gardien.x, gardien.y + 1.4, gardien.z, 1.6, () => { dit('« Ton attaque ne me blesse pas. Pourquoi la lever contre moi ? »', 3); if (gardien.etat === 'face') changer(gardien, 'recul', 1.4); }); }
    if (q.e === E.MARCHEURS && x < -62) marcheurs.tirer();
    for (const b of faune) if (!b.douce && !b.lie && b.racine.visible) essai(b.x, b.y + 1.4, b.z, 1.4, () => { if (b.etat === 'face') changer(b, 'recul', 1.4); });
    const s = boules.find((k) => k.k >= 1) ?? boules[0]; outil.getWorldPosition(_c); s.a = [_c.x - O.x, _c.y, _c.z - O.z]; s.b = but ?? [_o.x + _v.x * 26, _o.y + _v.y * 26, _o.z + _v.z * 26]; s.k = 0; s.d = max(0.06, (but ? bd : 26) / 42); s.f = but ? br : null; s.o.visible = true;
    sons.coup('visqueux', 0.55, 0, 0.1, 1.5); audio.plouf?.(0.12); navigator.vibrate?.(12);
  }
  let touches = 0;
  function cueillir() { q.arme = 2; garder(); audio.reward?.(); dit('Pistil-Pop ! Vise les araignées et tire.', 4); fleur.visible = false; navigator.vibrate?.(40); }
  function allumer(c) { if (c.on) return; c.on = true; c.eclat = 1; q.cri |= 1 << c.i; garder(); objectif(); audio.joue?.('cristal', { vol: 0.9, rate: 0.8 + 0.2 * Q.bits(q.cri) }); navigator.vibrate?.(40); if (q.cri === 7 && q.e <= E.CRISTAUX) { if (q.e < E.CRISTAUX) q.e = E.CRISTAUX; etape(E.MARCHEURS); marcheurs.preparer(); } else dit(`Cristal ${Q.bits(q.cri)}/3`, 1.6); }
  state.tirAppui = frapper; if (!tactile) addEventListener('mousedown', (e) => { if (e.button === 0 && state.pointerLocked && state.tirAppui === frapper) frapper(); });

  function plante(dt) {
    fleur.visible = q.arme < 2; ouvrir(epines, dt, q.arme >= 2); if (!fleur.visible && !jet) { acide.visible = false; return; }
    if (q.arme < 1 && combat()) {
      const avant = cycle; cycle = (cycle + dt) % 4.2; gueule.rotation.y = versAngle(gueule.rotation.y, atan2(x - B.x, z - B.z), dt * 5); if (avant < 0.15 && cycle >= 0.15) sons.coup('grogne-1', 0.45, pres(), 0, 1.9);
      if (avant < 1.7 && cycle >= 1.7) { jet = { x, z, y: y + 0.8, k: 0 }; sons.coup('visqueux', 0.9, pres(), 0, 0.5); dit(tactile ? 'Écarte-toi, puis TIR pour frapper !' : 'Écarte-toi, puis clic pour frapper !', 2); }
    } else cycle = 0;
    gueule.position.y = q.arme ? 0.46 : cycle >= 1.7 ? 0.88 : 1.55 + 0.18 * sin(t * 3); machoires.forEach((f, j) => { f.rotation.x = (j ? -1 : 1) * (cycle >= 1.7 ? 0.08 : 0.18 + 0.45 * cycle); }); sac.scale.setScalar(0.23 + 0.25 * min(cycle, 1.7));
    acide.visible = !!jet; if (jet) { const k = min(1, (jet.k += dt * 1.45)), h = by + 2.6; acide.position.set(B.x + (jet.x - B.x) * k, h + (jet.y - h) * k + 0.9 * sin(PI * k), B.z + (jet.z - B.z) * k); if (k === 1) { if (hypot(x - jet.x, z - jet.z) < 1.4 && !M.on) { blesser(20, 'la plante aux crocs'); dit('Acide ! Décale-toi dès que la boule part.', 2.6); } sons.coup('visqueux', 0.7, hypot(x - jet.x, z - jet.z), 0, 0.7); jet = null; } }
  }

  // ---------- BONUS : trois éclats, trois plumes ; un souffle porte jusqu'aux jardins
  const eclats = P.ECLATS.map((s) => { const g = groupe(G, s.x, P.sol(s.x, s.z) + 1.5, s.z); piece(g, 0xffcb74, 0, 0, 0, 0.3, 0.72, 0.3, new THREE.OctahedronGeometry(), true); const l = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: decor.halo, color: 0xffa64a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); g.add(l); g.userData.halo = l; g.traverse((o) => { o.userData.noCull = true; }); return { s, g }; });
  const plumes = P.JARDINS.map(([a, b, h, nom], i) => { const g = groupe(G, a, h + 1.1, b); fuseau(g, 0xffb978, [[0, -0.5, 0], [0.1, 0, 0], [0, 0.65, 0.1]], [0.02, 0.17, 0.01], 0.3, 0, true); g.traverse((o) => { o.userData.noCull = true; }); const c = surface(new THREE.CylinderGeometry(1.7, 2.1, 1, 24, 1, true).translate(0, 0.5, 0), 'float s=fb(vec2(st.x*9.+t*.35,st.y*5.-t*1.3)); gl_FragColor=vec4(vec3(.55,1.,.85),.34*smoothstep(.45,.8,s)*(1.-st.y)*smoothstep(0.,.05,st.y));', U, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const px = a + 5.6, pz = b + 1.5, y0 = P.sol(px, pz); c.position.set(px, y0, pz); c.scale.y = h - y0 + 1; c.userData.noCull = true; G.add(c); return { g, i, a, b, h, nom: nom[0], px, pz, y0, c }; });
  let souffle = null; const porter = () => { const s = souffle, k = s.k * s.k * (3 - 2 * s.k), e = P.doux(0.55, 1, s.k); return { x: s.px + (s.a + 1.2 - s.px) * e + O.x, y: s.y0 + (s.h + 1.4 - s.y0) * min(1, k * 1.15) - (s.k > 0.9 ? (s.k - 0.9) * 12 : 0), z: s.pz + (s.b - s.pz) * e + O.z, eye: 1.62, roll: 0.05 * sin(s.k * 9) }; };
  ctx.abortRides?.push(() => { if (souffle) { souffle = null; ctx.rideFollow?.(null); } });

  // ---------- LA BRUME QUI REFERME LA FORÊT
  const mur = surface(new THREE.CylinderGeometry(1, 1, 60, bas() ? 48 : 90, 1, true), 'float f=fb(vec2(st.x*46.,st.y*5.-t*.35)+vec2(t*.2,0.)); float g=fb(vec2(st.x*90.-t*.5,st.y*11.-t*.8)); float a=smoothstep(.98,.45,st.y+.5*(f-.5))*(.8+.2*g); gl_FragColor=vec4(mix(vec3(.05,.12,.17),vec3(.62,.86,.88),f*.8+g*.25)*(.45+.55*st.y+.3*g),a);', U, { transparent: true, depthWrite: false }); mur.visible = false; mur.renderOrder = 3; mur.userData.noCull = true; G.add(mur);
  function bas() { return ctx.detail === 'bas'; } let fuite = null;
  function debutFuite() { fuite = { R: Q.BRUME.depart, t: 0, pris: 0 }; mur.visible = true; placerPromis(); sons.coup('rugit', 0.7, 0, 0, 0.45); dit('« La forêt reprend ce qu’on lui prend. Monte ! »', 4.5, true); }
  function finFuite() { marcheurs.cacher(); fuite = null; mur.visible = false; ctx.brumeVal = 0; setTimeout(() => { if (q.e !== E.RENDRE) return; descendre(); finale(); }, 1900); }
  function fuir(dt) {
    const f = fuite; f.t += dt; const d = hypot(x - Q.BRUME.x, z - Q.BRUME.z); f.R = Q.avancerBrume(f.R, dt, d, f.t); mur.position.set(Q.BRUME.x, 22, Q.BRUME.z); mur.scale.set(f.R, 1, f.R);
    marcheurs.poursuite(dt, x, z, f.R, Q.BRUME); const marge = d - f.R; ctx.brumeVal = borne(0, 1, 1 - (marge + 2) / 26); f.pris = marge < 0 ? f.pris + dt : max(0, f.pris - dt); if (f.pris > 1.6) { f.pris = -99; revenir('La brume t’a rattrapé. Encore une fois !'); }
    if (marge < 18 && f.t > Q.BRUME.sursis + 1 && !ctx.nage?.actif && (f.cri ?? 0) < f.t) { f.cri = f.t + 7; sons.coup('grogne-0', 0.7, 6, borne(-1, 1, sin(atan2(Q.BRUME.x - x, Q.BRUME.z - z) + PI - cap)), 0.6); dit('Plus vite !', 1.2); }
  }
  function revenir(mot) {
    voile.style.opacity = 1; setTimeout(() => { for (const f of ctx.abortRides ?? []) { try { f(); } catch { /* le suivant */ } } M.on = false; const r = Q.reprise(q.e); ctx.teleport(r.x + O.x, P.sol(r.x, r.z) + 0.1, r.z + O.z, r.cap); ctx.setLook?.(r.cap, 0); if (q.e === E.FUIR) { fuite = { R: Q.BRUME.depart, t: 0, pris: 0 }; const a = Q.attend(q.e); promis.x = a.x; promis.z = a.z; } dit(mot, 4); voile.style.opacity = 0; }, 520);
  }
  ctx.repriseMission = () => { const r = Q.reprise(q.e); repos = t + 6; if (q.e === E.FUIR) { fuite = { R: Q.BRUME.depart, t: 0, pris: 0 }; } const a = Q.attend(q.e); if (promis.lie) { promis.x = a.x; promis.z = a.z; } jet = null; cycle = 0; return { x: r.x + O.x, y: P.sol(r.x, r.z) + 0.1, z: r.z + O.z, ry: r.cap }; };

  // ---------- interactions (une par sujet, posée là où il est)
  const I = (o) => { ctx.interactables.push(o); return o; }, loin = 1e9;
  const iVeil = I({ x: loin, z: loin, r: 5.6, y: 0, label: '', when: () => !!iVeil.quoi, action: () => { const k = iVeil.quoi; if (k === 'pacte') { invoque = face; changer(face, 'sort', 2.4); dit(face === gardien ? '« Par la sève et le courant, je jure de veiller avec toi. »' : '« Que la rivière se souvienne de nos deux noms. »', 2.6); audio.cloche?.(0.12, 0, 2.4); } else if (k === 'monter') monter(); else if (k === 'descendre') descendre(); } });
  const iSiffle = I({ x: loin, z: loin, r: 3, label: 'E — Siffler ton Veilleur', when: () => !!iSiffle.ok, action: () => { iSiffle.ok = false; promis.x = x + sin(cap) * 7; promis.z = z + cos(cap) * 7; separer(promis, 0.8); if (P.sol(promis.x, promis.z) < -0.4) { promis.x = x; promis.z = z + 4; } promis.y = P.sol(promis.x, promis.z); sons.coup('grogne-1', 0.6, 4, 0, 1.2); } });
  const iFleur = I({ x: B.x + O.x, z: B.z + O.z, r: 4.6, y: by + 1.2, get label() { return q.arme === 1 ? 'E — Cueillir la fleur' : 'E — Frapper avec le bâton'; }, when: () => q.arme < 2 && !M.on && q.e >= E.ENTRER, action: frapper });
  const iSeuil = I({ x: P.SEUIL.x + O.x, z: P.SEUIL.z + O.z, r: 5, y: P.sol(P.SEUIL.x, P.SEUIL.z) + 1.4, get label() { return q.e === E.RENDRE ? 'E — Emporter la graine à Lyon' : 'E — Repartir à Lyon'; }, when: () => !M.on && !fuite, action: () => (q.e === E.RENDRE ? finale() : ouvrirChoix({ titre: '🌳 L’arbre aux lanternes', texte: 'Il mène au bivouac de Couzon, au bord de la Saône.', options: [{ label: 'Repartir à Lyon', action: quitter }, ...(q.e === E.FINIE ? [{ label: 'Refaire la quête (les zombies reviennent jusqu’à la fin)', action: () => { q = { ...Q.neuve(), ecl: q.ecl, plu: q.plu, n: q.n, r: q.r + 1 }; garder(); location.reload(); } }] : [])], annuler: 'Rester dans la forêt' })) });
  const iSouffle = plumes.map((s) => I({ x: s.px + O.x, z: s.pz + O.z, r: 2.4, y: s.y0 + 1.1, label: 'E — Te laisser porter par le souffle', when: () => !souffle && !M.on && !ctx.nage?.actif && y < s.h - 3, action: () => { souffle = { ...s, k: 0 }; ctx.rideFollow?.(porter); audio.castWhoosh?.(); } }));
  void iFleur; void iSeuil; void iSouffle;
  function finale() {
    const premiere = !q.n; q.n++; q.graine = 1; q.libre = 1; q.e = E.FINIE; garder(); objectif(); ctx.gagnerSucces?.('graine'); audio.reward?.(); ctx.confettis?.(60);
    ouvrirChoix({ titre: '🌱 La dernière graine de la Saône', lecture: true, texte: `Elle est tiède, comme le pétale de Couzon.\nLe Veilleur t’a dit : « Il y a une serre, à la Tête d’Or, où l’on savait encore la planter. »\n\nEt les zombies de Lyon ? Ils étaient dans ta tête. La nuit, tu ne les verras plus. Les autres joueurs, si : tu les verras tirer dans le vide.\n${premiere ? '' : '\nTu connais le chemin, maintenant.'}\n${Q.bits(q.ecl) === 3 ? 'Ta montre a reculé de sept minutes.' : `Il reste ${3 - Q.bits(q.ecl)} éclat${3 - Q.bits(q.ecl) > 1 ? 's' : ''} dans le val.`}`, options: [{ label: 'Repartir à Lyon', action: quitter }], annuler: 'Rester explorer' });
  }

  // ---------- chaque image
  // ---------- OÙ ALLER (31/12/2026, Polo : « les lucioles qui suivent, c'est bizarre », « je vois pas où elle est, la
  // faille ») : une flèche et une distance sous la boussole, plus de lucioles accrochées au joueur. Dans la passe noyée,
  // une file de bulles POSÉE sur le chemin.
  const fleche = document.createElement('div'); fleche.id = 'foret-cap'; fleche.innerHTML = '<i>▲</i><b></b>'; document.body.append(fleche); let tCap = 0;
  const visee = () => {
    if (q.e === E.SUIVRE) return [faune[0].x, faune[0].z]; if (q.e === E.PARLER || (!M.on && (q.e === E.BONDIR || q.e === E.FUIR))) return [promis.x, promis.z];
    if (q.e === E.CRISTAUX) { const l = cristaux.filter((c) => !c.on).sort((a, b) => hypot(a.x - x, a.z - z) - hypot(b.x - x, b.z - z))[0]; return l ? [l.x, l.z] : null; }
    if (q.e === E.MARCHEURS) return [-78, -122]; if (q.e === E.GARDIEN) return [gardien.x, gardien.z]; if (q.e === E.GRAINE) return [P.GRAINE.x, P.GRAINE.z]; if (q.e === E.RENDRE) return [P.SEUIL.x, P.SEUIL.z]; return Q.cap(q.e, x, z);
  };
  // une colonne de lumière sur le cercle qui chante : on le voit de l'autre bout du plateau
  const phare = surface(new THREE.CylinderGeometry(1.5, 3, 74, 18, 1, true), 'float d=distance(oeil,v); float e=pow(abs(dot(normalize(cross(dFdx(v),dFdy(v))),normalize(oeil-v))),1.5); float b=.6+.4*n(vec2(st.x*18.,st.y*5.-t*.35)); gl_FragColor=vec4(vec3(.42,.95,.86)*b*pow(1.-st.y,1.4)*.34*smoothstep(7.,22.,d)*e,1.);', U, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  phare.position.set(P.CLAIRIERE.x, P.sol(P.CLAIRIERE.x, P.CLAIRIERE.z) + 36, P.CLAIRIERE.z); phare.renderOrder = 4; phare.userData.noCull = phare.userData.noTile = true; G.add(phare);
  // COINCÉ ? : on garde la trace des derniers endroits sûrs ; si l'on pousse sans avancer, un bouton y ramène
  let cielTourne = -1; const coince = document.createElement('button'); coince.id = 'foret-coince'; coince.textContent = '↺ Coincé ?'; document.body.append(coince); const traces = []; let bloque = 0, px0 = 0, pz0 = 0, tBloque = 0;
  coince.onclick = (e) => { e.stopPropagation(); const r = traces.length > 2 ? traces.splice(-3)[0] : null; coince.style.display = 'none'; bloque = 0; if (!r) return revenir('Te revoilà sur le chemin.'); if (M.on) Object.assign(M, { x: r[0], y: r[1], yo: r[1], z: r[2], v: 0, vy: 0, air: false }); else { if (ctx.nage?.actif) ctx.nage.sortir(false); (ctx.rideTick ?? ctx.teleport)?.(r[0] + O.x, r[1] + 0.1, r[2] + O.z); } };
  function tracer(dt) {
    { const k = q.e > E.ENTRER ? 1 : 0; if (k !== cielTourne && (cielTourne < 0 || !decor.ciel.visible || P.sousVoute(x, z) || k === 0)) { cielTourne = k; decor.ciel.userData.tourner(k ? -PI / 2 : 0, k ? 0.2 : 0); } }
    phare.visible = q.e === E.CHANTER; if ((tBloque -= dt) > 0) return; tBloque = 0.5; const s = P.sol(x, z), pente = hypot(P.sol(x + 0.8, z) - s, P.sol(x, z + 0.8) - s) / 0.8, bougeait = hypot(x - px0, z - pz0); px0 = x; pz0 = z;
    if (s > 0.2 && pente < 0.7 && !(M.on && M.air) && abs((M.on ? M.y : y) - s) < 0.6 && (!traces.length || hypot(traces.at(-1)[0] - x, traces.at(-1)[2] - z) > 5)) { traces.push([x, s, z]); if (traces.length > 14) traces.shift(); }
    bloque = bouge && bougeait < 0.35 && !state.overlayOpen ? bloque + 0.5 : max(0, bloque - 1); if (bloque >= 3.5) coince.style.display = 'block'; else if (bloque === 0 && bougeait > 1) coince.style.display = 'none';
  }
  function guider(dt) {
    tracer(dt);
    if ((tCap -= dt) > 0) return; tCap = 0.1; let b = visee(), air = false; if (ctx.nage?.dessous && P.plafond(x, z) < 50 && (ctx.nage.air < 0.55 || q.e !== E.PASSE)) { b = [[-168, -119], [P.BULLES.x, P.BULLES.z], [P.SOURCE.x, P.SOURCE.z]].sort((m, n) => hypot(m[0] - x, m[1] - z) - hypot(n[0] - x, n[1] - z))[0]; air = true; } const d = b ? hypot(b[0] - x, b[1] - z) : 0; if (b && P.sousVoute(x, z)) b = Q.relais(x, z, b);
    const on = b && (air || d > 4) && !state.overlayOpen; fleche.style.opacity = on ? 1 : 0; if (!on) return;
    fleche.firstChild.style.transform = `rotate(${(-(atan2(-(b[0] - x), -(b[1] - z)) - (ctx.lookYaw?.() ?? cap)) * 57.2958).toFixed(0)}deg)`; fleche.lastChild.textContent = air ? 'de l’air' : `${Math.round(d)} m`;
  }
  const chemin = [...P.PASSE.map(([a, b, , f, v]) => new THREE.Vector3(a, (f + v) / 2, b)), new THREE.Vector3(P.SOURCE.x, -1, P.SOURCE.z)], fil = new THREE.CatmullRomCurve3([new THREE.Vector3(P.LAC.x, -3.5, P.LAC.z), ...chemin]), NL = 54, gl = new THREE.BufferGeometry().setFromPoints(fil.getSpacedPoints(NL - 1));
  const ml = new THREE.PointsMaterial({ size: 0.13, map: decor.etincelle, color: 0xa8fbff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), lu = new THREE.Points(gl, ml); lu.frustumCulled = false; lu.userData.noCull = lu.userData.noTile = true; G.add(lu);
  function lucioles(dt) { guider(dt); ml.opacity += (((q.e === E.PLONGER || q.e === E.PASSE) && ctx.nage?.dessous ? 0.9 : 0) - ml.opacity) * min(1, dt * 2); lu.visible = ml.opacity > 0.02; lu.position.y = 0.06 * sin(t * 1.7); }
  let premier = true, galopT = 0, ondes = 0;
  function maj(dt, px, py, pz, yaw) {
    if (premier) { premier = false; objectif(); placerPromis(); if (q.e >= E.FUIR && q.e < E.RENDRE) debutFuite(); dit(q.e ? 'Le val t’attendait.' : 'Le val des Veilleurs', 3.5); if (!q.e) setTimeout(() => dit(tactile ? 'Une petite bête te regarde. Suis-la.' : 'Une petite bête te regarde. Suis-la.', 5), 4200); }
    t += dt; x = px; y = py; z = pz; cap = yaw; if (t > finDit) sous.style.opacity = 0; const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 }; bouge = hypot(ax.fwd, ax.strafe) > 0.14 || !!ctx.jumpHeld?.();
    if (Q.parPosition(q.e, x, z)) { if (q.e === E.ENTRER && q.arme < 2) { /* la plante d'abord */ } else if (q.e === E.PASSE) { if (!ctx.nage?.dessous) etape(E.FUIR); } else etape(q.e === E.ENTRER && q.cri === 7 ? E.MARCHEURS : q.e + 1); }
    if (q.e === E.PLONGER && ctx.nage?.actif && hypot(x - P.LAC.x, z - P.LAC.z) < P.LAC.rx + 2) etape(E.PASSE);
    if (M.chu) { M.chu = false; tomber(); } if (souffle && (souffle.k += dt / 3.2) >= 1) { const s = souffle; souffle = null; ctx.rideFollow?.(null); ctx.rideTick?.(s.a + 1.2 + O.x, s.h + 0.1, s.b + O.z); }
    for (const b of faune) if (!(M.on && b === promis)) rencontre(b, dt); veillerAntre(dt); if (abs(x) < 80 && z > 90 && z < 215) betes.volRaies(t, 0, 160);
    if (invoque) { const b = invoque, u = 1 - max(0, b.chrono) / 2.4; if (b === gardien) { /* (son chrono avance dans veillerAntre) */ } pacte.visible = true; pacte.position.set(b.x, b.y, b.z); pacte.rotation.y = t * 3; anneaux.forEach((d, p) => { d.position.y = ((u + p / 3) % 1) * 3.2; d.scale.setScalar(1.74 + 0.28 * sin(u * 9 + p)); }); if (b.chrono <= 0) sceller(b); }
    chant.maj(dt, t); lucioles(dt); if (q.e < E.ENTRER && pres() < 7 && (dort ?? -99) < t) { dort = t + 12; dit('La fleur dort, gueule fermée. On dirait qu’elle attend un air.', 4); }
    plante(dt); ramper(dt); ouvrir(racines, dt, q.e >= E.MARCHEURS); ouvrir(verrou, dt, q.e >= E.GARDIEN); if (q.e === E.MARCHEURS) marcheurs.scene(dt, t, x, z); ouvrir(grille, dt, q.e >= E.PLONGER); ouvrir(ronces, dt, gardien.lie); ouvrir(rideau, dt, q.e >= E.PLONGER);
    // cristaux, graine
    const nAll = cristaux.filter((c) => c.on).length; U.eveil.value += (nAll / 3 * (1 + 0.05 * sin(t * 2)) - U.eveil.value) * min(1, dt * 1.6);
    for (const c of cristaux) { c.eclat = max(0, c.eclat - dt * 0.8); c.g.visible = hypot(c.x - x, c.z - z) < 60; c.m.rotation.y = t * 0.5 + c.i; c.l.quaternion.copy(ctx.camera.quaternion); c.m.material.color.setHex(c.on ? 0xb8fff4 : 0x3b7f8c).multiplyScalar(c.on ? 1 : 0.7 + 0.5 * sin(t * 3 + c.i)); c.l.material.opacity = (c.on ? 0.75 : 0.22 + 0.14 * sin(t * 3 + c.i)) + c.eclat; c.l.scale.setScalar(c.on ? 1.5 + c.eclat * 2 : 0.8); }
    lotus.visible = q.e <= E.GRAINE; lotus.rotation.y = t * 0.6; lotus.userData.halo.quaternion.copy(ctx.camera.quaternion).premultiply(_q.setFromAxisAngle(_haut, -t * 0.6)); if (q.e === E.GRAINE && hypot(x - P.GRAINE.x, z - P.GRAINE.z) < 2.4) { audio.joue?.('cristal', { vol: 1, rate: 0.6 }); ctx.confettis?.(24); etape(E.PLONGER); setTimeout(() => dit('La dernière graine de la Saône. Elle bat, tout doucement.', 4.5), 1600); }
    if (fuite) fuir(dt);
    for (const { s, g } of eclats) { const pris = q.ecl & s.id; g.visible = !pris && hypot(s.x - x, s.z - z) < 90; if (!g.visible) continue; g.rotation.y = t; g.position.y = P.sol(s.x, s.z) + 1.55 + 0.25 * sin(t * 2 + s.id); g.userData.halo.quaternion.copy(ctx.camera.quaternion).premultiply(_q.setFromAxisAngle(_haut, -t)); if (hypot(s.x - x, s.z - z) < 3 && abs(y - g.position.y) < 4) { q.ecl |= s.id; garder(); objectif(); audio.reward?.(); ctx.confettis?.(16); dit(Q.bits(q.ecl) === 3 ? 'Trois éclats. Ta montre a reculé de sept minutes.' : `${s.nom[0]} · éclat ${Q.bits(q.ecl)}/3`, 4); } }
    for (const s of plumes) { s.g.visible = !(q.plu & (1 << s.i)) && hypot(s.a - x, s.b - z) < 80; s.g.rotation.y = t * 1.3; s.c.visible = hypot(s.px - x, s.pz - z) < 80 && !ctx.nage?.dessous; if (s.g.visible && hypot(s.a - x, s.b - z) < 2 && abs(y - s.h) < 2.5) { q.plu |= 1 << s.i; garder(); objectif(); audio.reward?.(); dit(`${s.nom} · plume ${Q.bits(q.plu)}/3 : ton Veilleur galope plus vite.`, 4); } }
    // invites
    face = [...faune, gardien].find((b) => b.etat === 'face' && dist(b) < 5.6) ?? null; const dp = dist(promis), libre = !invoque && !ctx.nage?.actif && !souffle;
    iVeil.quoi = M.on ? (!M.air && M.v < 2.5 ? 'descendre' : null) : face && libre ? 'pacte' : promis.lie && dp < 4.6 && libre && !P.sousVoute(x, z) ? 'monter' : null;
    const ou = M.on ? { x, z, y } : iVeil.quoi === 'pacte' ? face : promis; iVeil.x = ou.x + O.x; iVeil.z = ou.z + O.z; iVeil.y = M.on ? undefined : (ou.y ?? 0) + 1.5; iVeil.label = M.on ? 'E — Descendre' : iVeil.quoi === 'pacte' ? 'E — Lui parler' : 'E — Monter sur le Veilleur';
    if (promis.lie && !M.on && !iVeil.quoi && dp > 34 && !P.sousVoute(x, z) && z > -90 && !ctx.nage?.actif && !fuite && y < P.sol(x, z) + 1) { if (!iSiffle.ok && (iSiffle.t = (iSiffle.t ?? 0) + dt) > 3) iSiffle.ok = true; } else { iSiffle.ok = false; iSiffle.t = 0; } iSiffle.x = x + O.x; iSiffle.z = z + O.z;
    // projectiles, outil
    for (const s of boules) if (s.k < 1) { s.k = min(1, s.k + dt / s.d); s.o.position.set(...s.a.map((v, i) => v + (s.b[i] - v) * s.k)); if (s.k === 1) { s.o.visible = false; s.f?.(); s.f = null; } }
    const tient = !M.on && !ctx.nage?.actif && !souffle && (q.arme >= 2 || (q.e === E.ENTRER && pres() < 22) || (q.e === E.CHANTER && chant.pres())); outil.visible = tient && !state.overlayOpen; state.tirAppui = tient ? frapper : null; ctx.foretMains = tient || M.on; ctx.sansArmes = true; arme.visible = q.arme >= 2; baton.visible = penche.visible = !arme.visible; main.visible = arme.visible; graine.visible = false;
    if (outil.visible) { const k = max(0, sin(min(1, (t - coup) / 0.3) * PI)), as = ctx.camera.aspect ?? 1.8, m = hypot(ax.fwd, ax.strafe); outil.position.set(min(0.27, 0.15 * as) + 0.006 * cos(t * 5) * m, -0.265 + 0.006 * abs(sin(t * 5)) * m - (q.arme < 2 ? 0.02 : 0), -0.52 + 0.04 * k * (q.arme >= 2 ? 1 : -2)); outil.rotation.set((q.arme >= 2 ? 0.22 : -1.15) * k, 0.06, 0); }
    // plongeon, sons
    if ((ondes -= dt) < 0) ondes = 0; const dedans = P.sousVoute(x, z), riv = z > P.fenteZ(x) ? abs(x - P.riviere(z)) : abs(P.fenteD(x, z)) + 4; let ch = 0; for (const c of decor.cascades) ch = max(ch, 1 - hypot(c[0] - x, c[1] - y, c[2] - z) / (26 + c[3] * 2.4));
    galopT = M.on && !M.air ? borne(0, 1, M.v / 12) : 0; const nd = ctx.nage?.dessous;
    sons.regler({ torrent: dedans ? 0 : borne(0, 1, 1 - riv / 42) * 0.9, chute: max(0, ch) ** 1.4 * (dedans && x > -128 ? 0.35 : 1), gouttes: dedans ? 0.9 : 0, 'sous-eau': nd ? 1 : 0, galop: galopT, repit: fuite || M.on || dedans || nd ? 0 : q.e === E.RENDRE || q.e === E.FINIE || t < repos - 2 ? 1 : t - tEtape < 26 ? 0.8 : 0.25 }); sons.maj(dt, nd);
  }
  const _q = new THREE.Quaternion(), _haut = new THREE.Vector3(0, 1, 0);
  function sceller(b) {
    invoque = null; pacte.visible = false; b.lie = true; b.irisDe(0x6afeff); changer(b, 'ami'); audio.reward?.(); navigator.vibrate?.(50);
    if (b === gardien) { dit('« Je garde la dernière graine de la Saône. Va, je te la confie. »', 5.5); setTimeout(() => dit('« Les marcheurs de ta ville, c’est toi qui les portes. Laisse-les ici. »', 6), 6200); etapeMuette(E.GRAINE); }
    else if (b === promis) { dit('« Monte. Je connais le bord du monde. »', 4.5); etapeMuette(E.BONDIR); } else { dit('Le pacte est scellé. Il veille sur toi.', 4); repos = t + 1; ctx.requinquer?.(); }
  }
  const etapeMuette = (e) => { if (e <= q.e) return; q.e = e; tEtape = t; garder(); objectif(); audio.reward?.(); };
  return { maj, frapper, etape, monter, descendre, revenir, monture: M, promis, gardien, faune, cristaux, araignees, allumer, chant, marcheurs, get q() { return q; }, get t() { return t; }, get fuite() { return fuite; }, reprise: () => Q.reprise(q.e), dit };
}
