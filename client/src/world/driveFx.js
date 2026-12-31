import * as THREE from 'three';
import { audio } from '../audio.js';
import { carLights, wheelSlots } from './carModels.js';
import { leveeDe, roadPose } from './roadPose.js';
import { roadWetness } from '../render/road.js';
import { snowCover } from './weather.js';
import { creerTraces } from './tracesPneus.js';

// LA VOITURE QU'ON CONDUIT, VUE ET ENTENDUE (lit controls.vehicle, ne touche
// pas à la physique — player/carPhysics.js) :
//   · la voiture « en pièces » (createCarRig) suit le joueur : roues qui
//     tournent et braquent, caisse qui plonge au freinage, s'assied à
//     l'accélération et prend du roulis en virage / en glisse, feux stop ;
//   · TRACES DE PNEUS au sol (tracesPneus.js : rubans continus) et
//     FUMÉE des pneus (UN nuage de points) quand ça glisse ou freine fort ;
//   · crissement (audio.skid) dosé par la glisse ;
//   · SCORE DE DRIFT : la glisse tenue rapporte des points (angle × vitesse),
//     le multiplicateur monte toutes les 1,5 s, un choc fait tout perdre ;
//     record perso dans localStorage lyon_drift_best.
// Phares et feux de toutes les voitures : carLights, d'après la nuit.

const SMOKE = 90;

export function createDriveFx(ctx, controls, ui) {
  ctx.adherence = (x, z) => (ctx.dansTunnel?.(x, z) ? 1 : 1 - 0.2 * roadWetness() - (ctx.ville ? 0 : 0.25 * snowCover()));
  // --- traces de pneus ------------------------------------------------------
  const traces = creerTraces(ctx);
  const mark = traces.marquer, lever = traces.lever;

  // --- fumée des pneus -----------------------------------------------------
  const sPos = new Float32Array(SMOKE * 3), sAge = new Float32Array(SMOKE).fill(1);
  const sVel = new Float32Array(SMOKE * 3);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  smokeGeo.setAttribute('aAge', new THREE.BufferAttribute(sAge, 1));
  const smokeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 400 }, uLight: { value: 1 } },
    vertexShader: `
      attribute float aAge; varying float vAge; uniform float uScale;
      void main() {
        vAge = aAge;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aAge >= 1.0 ? 0.0 : uScale * (0.7 + aAge * 3.2) / max(0.5, -mv.z);
      }`,
    fragmentShader: `
      varying float vAge; uniform float uLight;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = clamp(1.0 - length(c) * 2.0, 0.0, 1.0);
        float a = r * r * (1.0 - vAge) * 0.62;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.82, 0.83, 0.86) * uLight, a);
      }`,
  });
  const smoke = new THREE.Points(smokeGeo, smokeMat);
  smoke.frustumCulled = false;
  smoke.userData.noShadow = true;
  ctx.scene.add(smoke);
  let smokeHead = 0;
  function puff(x, y, z, vx, vz) {
    const i = smokeHead;
    smokeHead = (smokeHead + 1) % SMOKE;
    sPos[i * 3] = x; sPos[i * 3 + 1] = y + 0.25; sPos[i * 3 + 2] = z;
    sVel[i * 3] = vx * 0.25 + (Math.random() - 0.5) * 1.2;
    sVel[i * 3 + 1] = 0.6 + Math.random() * 0.5;
    sVel[i * 3 + 2] = vz * 0.25 + (Math.random() - 0.5) * 1.2;
    sAge[i] = 0;
  }

  // --- score de drift ------------------------------------------------------
  const hud = document.createElement('div');
  hud.className = 'drift-hud';
  hud.style.cssText = 'position:fixed;left:50%;top:27%;transform:translateX(-50%);pointer-events:none;'
    + 'font:900 30px/1.1 system-ui,sans-serif;color:#fff;text-align:center;letter-spacing:.04em;'
    + 'text-shadow:0 0 14px #ff2fa0,0 2px 0 #000;opacity:0;transition:opacity .2s;z-index:30';
  document.body.appendChild(hud);
  // compteur : discret, en bas au milieu (voitures et motos)
  const compteur = document.createElement('div');
  compteur.id = 'compteur-auto';
  compteur.style.cssText = 'position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);pointer-events:none;display:none;'
    + 'font:800 30px/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#fff;text-align:center;text-shadow:0 1px 6px #000c;z-index:20';
  compteur.innerHTML = '<span data-noi18n></span><small style="display:block;font:600 10px/1.3 system-ui;letter-spacing:.12em;opacity:.75">KM/H</small>';
  document.body.appendChild(compteur);
  let affiche = -1;
  let chain = null;
  let best = Number(localStorage.getItem('lyon_drift_best') || 0);
  const verdict = (pts) => pts < 300 ? 'Petit dérapage de gone'
    : pts < 1500 ? 'Joli drift !' : pts < 4000 ? 'Drift lyonnais !' : 'Dérapage de légende — même Gnafron applaudit';
  function bank() {
    const pts = Math.round(chain.points);
    chain = null;
    hud.style.opacity = '0';
    if (pts < 60) return;
    const rec = pts > best;
    if (rec) { best = pts; try { localStorage.setItem('lyon_drift_best', String(best)); } catch { /* stockage plein ou bloqué */ } }
    ui.toast?.(`🏎️ ${verdict(pts)} +${pts.toLocaleString('fr-FR')} pts${rec ? ' — 🏆 record perso !' : ''}`);
    audio.reward?.();
  }

  // --- faisceau des phares au sol : nappe additive devant la voiture conduite
  // (la nuit et dans les tunnels ; aucune lumière dynamique)
  const beam = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const q = c.getContext('2d');
    q.fillStyle = '#000'; q.fillRect(0, 0, 128, 256);
    // v = 0 (bas du canvas) au pare-chocs, v = 1 au loin ; deux lobes qui se rejoignent
    for (const [cx, k] of [[44, 1], [84, 1], [64, 0.8]]) {
      const g = q.createRadialGradient(cx, 236, 2, cx, 150, 150);
      g.addColorStop(0, `rgba(255,244,214,${0.85 * k})`); g.addColorStop(0.35, `rgba(255,236,196,${0.34 * k})`); g.addColorStop(1, 'rgba(255,230,190,0)');
      q.globalCompositeOperation = 'lighter'; q.fillStyle = g; q.fillRect(0, 0, 128, 256);
    }
    const bord = q.createLinearGradient(0, 0, 128, 0);
    bord.addColorStop(0, '#000'); bord.addColorStop(0.22, 'rgba(0,0,0,0)'); bord.addColorStop(0.78, 'rgba(0,0,0,0)'); bord.addColorStop(1, '#000');
    q.globalCompositeOperation = 'source-over'; q.fillStyle = bord; q.fillRect(0, 0, 128, 256);
    // pas de coupure nette au ras du pare-chocs : le faisceau naît en 3 m
    const pied = q.createLinearGradient(0, 256, 0, 226);
    pied.addColorStop(0, '#000'); pied.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = pied; q.fillRect(0, 220, 128, 36);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(10, 30, 1, 6);
    geo.rotateX(-Math.PI / 2); geo.translate(0, 0, -15); // posée à plat, part du nez vers −z
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.name = 'phares-sol'; m.visible = false; m.renderOrder = 3; m.frustumCulled = false;
    m.userData.noCull = true;
    ctx.scene.add(m);
    return m;
  })();

  // --- OMBRE DE CONTACT sous la voiture lancée (28/12/2026) : la carte d'ombre n'est plus refaite qu'une image sur
  // deux, celle de la voiture sautillerait ; on la retire de la carte et on pose cette tache douce à la place
  const tache = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const q = c.getContext('2d'), im = q.createImageData(64, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const u = Math.max(0, Math.abs(i - 31.5) / 32 - 0.56) / 0.44, w = Math.max(0, Math.abs(j - 63.5) / 64 - 0.72) / 0.28, d = Math.min(1, Math.hypot(u, w)); im.data[(j * 64 + i) * 4 + 3] = 255 * (1 - d * d * (3 - 2 * d)); }
    q.putImageData(im, 0, 0); const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0x000000, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.name = 'ombre-voiture'; m.visible = false; m.renderOrder = 2; m.frustumCulled = false; m.userData.noCull = true; ctx.scene.add(m); return m;
  })();
  let sansOmbre = null; // pièces retirées de la carte d'ombre
  const ombreDe = (rig) => { if (sansOmbre && sansOmbre.rig !== rig) { for (const m of sansOmbre.L) m.castShadow = true; sansOmbre = null; tache.visible = false; } if (rig && !sansOmbre) { sansOmbre = { rig, L: [] }; rig.group.traverse((m) => { if (m.castShadow) { m.castShadow = false; sansOmbre.L.push(m); } }); } };

  // --- suspension (ressort amorti) -----------------------------------------
  const susp = { pitch: 0, pv: 0, roll: 0, rv: 0, lastVF: 0 };
  const pose = {};
  let wasDriving = null;
  const wp = new THREE.Vector3();

  ctx.updatables.push((dt) => {
    traces.maj(dt);
    carLights.value = 0.15 + 0.85 * Math.min(1, (ctx.env?.night ?? 0) * 1.3);
    smokeMat.uniforms.uScale.value = (innerHeight * 0.5) / Math.tan(THREE.MathUtils.degToRad(40));
    smokeMat.uniforms.uLight.value = 0.35 + 0.65 * (ctx.env?.daylight ?? 1);

    // fumée : vieillit même quand on a quitté la voiture
    let live = false;
    for (let i = 0; i < SMOKE; i++) {
      if (sAge[i] >= 1) continue;
      live = true;
      sAge[i] = Math.min(1, sAge[i] + dt / 1.6);
      sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
      sVel[i * 3] *= 1 - 1.5 * dt; sVel[i * 3 + 2] *= 1 - 1.5 * dt;
    }
    if (live) { smokeGeo.attributes.position.needsUpdate = true; smokeGeo.attributes.aAge.needsUpdate = true; }

    const v = controls.vehicle;
    const rig = v && !v.plane ? v.rig : null;
    if (wasDriving && wasDriving !== v) {
      // on vient de descendre : silence, chaîne de drift encaissée
      audio.skid?.(0);
      if (chain) bank();
      wasDriving.rig?.setBrake(0);
      wasDriving.rig?.setLights(0);
      wasDriving.rig?.setInterieur?.(false);
      wasDriving.rig?.pilote?.(false);
      beam.visible = false;
      for (let i = 0; i < 4; i++) lever(i);
    }
    wasDriving = v && !v.plane ? v : null;
    const kmh = v && !v.plane && !v.bike && !v.hillDrift && (v.thirdPerson || !rig?.oeil) ? Math.round(Math.hypot(v.vx ?? 0, v.vz ?? 0) * 3.6) : -1;
    if (kmh !== affiche) {
      if ((kmh < 0) !== (affiche < 0) || affiche === -1) compteur.style.display = kmh < 0 ? 'none' : 'block';
      if (kmh >= 0) compteur.firstChild.textContent = kmh;
      affiche = kmh;
    }
    if (v?.moto) {
      // moto (motos.js pose la machine) : phare, trace et fumée de la roue arrière
      const p = controls.position, vF = v.speed ?? 0, spd = Math.hypot(vF, v.sideSpeed ?? 0);
      const n = Math.max(ctx.dansTunnel?.(p.x, p.z) ? 0.5 : 0, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) * 2.2));
      beam.visible = n > 0.02;
      if (beam.visible) {
        beam.material.opacity = 0.34 * n;
        beam.position.set(p.x, p.y + 0.09 + (v.levee ?? 0), p.z);
        beam.rotation.set(v.slopePitch ?? 0, v.heading, 0, 'YXZ');
        beam.translateZ(-1);
      }
      const k = Math.max(THREE.MathUtils.clamp((Math.abs(v.sideSpeed ?? 0) - 2.2) / 6, 0, 1), v.handbrake && spd > 4 ? 0.7 : 0);
      audio.skid?.(k * Math.min(1, spd / 10));
      if (k > 0.12) {
        const x = p.x + Math.sin(v.heading) * 0.7, z = p.z + Math.cos(v.heading) * 0.7;
        mark(2, x, p.y, z, Math.min(1, k * 1.6), v.heading, 0.075);
        if (Math.random() < k * dt * 30) puff(x, p.y, z, v.vx ?? 0, v.vz ?? 0);
      } else lever(2);
      v.lastImpact = 0;
      return;
    }
    ombreDe(rig && ctx.allureRapide ? rig : null);
    if (!rig) { beam.visible = false; return; }

    const p = controls.position;
    // adhérence de la chaussée (carPhysics.js) : pluie, neige — sauf dans un tunnel
    v.sol = ctx.adherence(p.x, p.z);
    const g = rig.group;
    // posée sur la pente de la chaussée (roadPose.js) : tangage et roulis du
    // sol sous les roues, lissés ; la vue intérieure suit (controls.js
    // carSeatCam lit v.slopePitch / v.slopeRoll). Vélo : à plat.
    if (!v.bike) {
      const H = (x, z) => { ctx.solY = p.y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? p.y; ctx.solY = undefined; return h; };
      roadPose(H, p.x, p.z, v.heading, pose);
      const ok = Math.abs(pose.y - 0.05 - p.y) < 0.9 && Math.abs(pose.pitch) < 0.5 && Math.abs(pose.roll) < 0.5;
      const k = 1 - Math.exp(-12 * dt);
      v.slopePitch = (v.slopePitch ?? 0) + ((ok ? pose.pitch : 0) - (v.slopePitch ?? 0)) * k;
      v.slopeRoll = (v.slopeRoll ?? 0) + ((ok ? pose.roll : 0) - (v.slopeRoll ?? 0)) * k;
      // le ruban d'une rue est dessiné 5 à 35 cm au-dessus du sol (pentes, bosses entre deux essieux) : la caisse monte
      // juste assez pour qu'aucune roue ne s'y enfonce — une Formule 1 est à 4 cm du sol (28/12/2026, Polo : « je traversais la route »)
      const s = rig.spec ?? {}, hl = (s.wb ?? (s.L ?? 4.2) * 0.62) / 2, hw = (s.W ?? 1.8) * 0.42, haut = leveeDe(H, p, v.heading, v.slopePitch, v.slopeRoll, hl, hw);
      v.levee = (v.levee ?? haut) + (haut - (v.levee ?? haut)) * (1 - Math.exp(-(haut > (v.levee ?? 0) ? 26 : 9) * dt));
    } else v.slopePitch = v.slopeRoll = v.levee = 0;
    g.position.set(p.x, p.y + v.levee, p.z);
    g.rotation.set(v.slopePitch, v.heading, v.slopeRoll, 'YXZ');
    if (sansOmbre) { tache.visible = true; tache.position.copy(g.position); tache.position.y += 0.035; tache.quaternion.copy(g.quaternion); tache.scale.set((rig.spec.W ?? 1.8) * 1.16, 1, (rig.spec.L ?? 4.2) * 1.08); tache.material.opacity = 0.3 + 0.32 * (ctx.env?.daylight ?? 1); }
    const vF = v.speed ?? 0, vR = v.sideSpeed ?? 0, spd = Math.hypot(vF, vR);
    {
      const tun = ctx.dansTunnel?.(p.x, p.z) ? 0.5 : 0;
      const k = Math.max(tun, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) * 2.2));
      beam.visible = k > 0.02 && !v.bike;
      if (beam.visible) {
        beam.material.opacity = 0.42 * k;
        beam.position.set(p.x, p.y + 0.09, p.z);
        beam.rotation.set(v.slopePitch, v.heading, v.slopeRoll, 'YXZ');
        beam.translateZ(-(rig.spec.L ?? 4.2) / 2);
      }
    }

    // roues : rotation au sol, braquage des roues avant
    const r = rig.spec.r;
    for (const w of rig.wheels) {
      w.roll.rotation.x -= (vF / r) * dt;
      if (w.front) w.pivot.rotation.y = -(v.steer ?? 0) * 0.55;
    }
    // suspension : tangage d'après l'accélération, roulis d'après le virage
    const acc = THREE.MathUtils.clamp((vF - susp.lastVF) / Math.max(dt, 1e-3), -40, 40);
    susp.lastVF = vF;
    const pitchT = THREE.MathUtils.clamp(acc * 0.0045, -0.07, 0.05);
    const rollT = THREE.MathUtils.clamp(-(v.yawRate ?? 0) * vF * 0.0035 - vR * 0.004, -0.085, 0.085);
    for (const [k, t] of [['pitch', pitchT], ['roll', rollT]]) {
      const vk = k === 'pitch' ? 'pv' : 'rv';
      susp[vk] += ((t - susp[k]) * 110 - susp[vk] * 13) * dt;
      susp[k] += susp[vk] * dt;
    }
    rig.sway.rotation.set(susp.pitch, 0, susp.roll);
    rig.setBrake(v.braking ? 1 : 0);
    rig.setLights(carLights.value);
    rig.chargerCabine?.();
    rig.setInterieur?.(!v.thirdPerson); // (hypersportive : coque dehors, habitacle dedans)
    if (!v.thirdPerson) rig.tableau?.(dt, v, ctx);
    if (rig.pilote && (!rig._aBord || rig._tenue !== ctx.tenues?.tenue)) { rig._tenue = ctx.tenues?.tenue; rig.pilote(true, rig._tenue && rig._tenue.id !== 'soldat' ? rig._tenue.avatar : null); } // (toujours quelqu'un au volant, d'où que vienne la voiture)
    rig.animer?.(dt, v); // (Formule 1 : pilote et volant, vus aussi du dehors)

    // glisse : traces, fumée, crissement
    const slipK = THREE.MathUtils.clamp((Math.abs(vR) - 1.8) / 6, 0, 1);
    const brakeK = v.braking && Math.abs(vF) > 9 ? 0.6 : 0;
    const hbK = v.handbrake && spd > 4 ? 0.8 : 0;
    const k = v.bike ? 0 : Math.max(slipK, brakeK, hbK);
    audio.skid?.(k * Math.min(1, spd / 10));
    const slots = wheelSlots(rig.type);
    // (une trace commencée ne s'arrête qu'à fond de glisse retombée : pas de pointillés)
    slots.forEach(([x, , z], i) => {
      const rear = i >= 2;
      if (k > (traces.pose(i) ? 0.03 : 0.12) && spd > 1.2 && (rear || brakeK > 0)) {
        wp.set(x, 0, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, v.heading).add(p);
        mark(i, wp.x, p.y, wp.z, Math.min(1, 0.25 + k * 1.3), v.heading);
        if (rear && Math.random() < k * dt * 30) puff(wp.x, p.y, wp.z, v.vx ?? 0, v.vz ?? 0);
      } else lever(i);
    });

    // La Choulans a son propre compteur (progression réelle, portes).
    if (v.hillDrift) {
      if (chain) bank();
      hud.style.opacity = '0';
      v.lastImpact = 0;
      return;
    }
    // score
    if (!v.bike && v.drifting && spd > 7) {
      chain ??= { points: 0, time: 0, idle: 0 };
      chain.time += dt;
      chain.idle = 0;
      const mult = Math.min(5, 1 + Math.floor(chain.time / 1.5));
      chain.points += Math.abs(v.slip ?? 0) * spd * dt * 14 * mult;
      hud.textContent = `DRIFT ×${mult} · ${Math.round(chain.points).toLocaleString('fr-FR')} pts`;
      hud.style.opacity = '1';
    } else if (chain) {
      chain.idle += dt;
      if (chain.idle > 1.1) bank();
    }
    if (chain && (v.lastImpact ?? 0) > 7) {
      chain = null;
      hud.style.opacity = '0';
      ui.toast?.('💥 Tôle froissée — dérapage perdu !');
    }
    v.lastImpact = 0;
  });

  return {
    // choc signalé par main.js (onCrash) : brise la chaîne de drift
    impact(k) { const v = controls.vehicle; if (v) v.lastImpact = Math.max(v.lastImpact ?? 0, k ?? 0); },
  };
}
