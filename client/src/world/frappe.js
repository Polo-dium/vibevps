// LA FRAPPE DES MONTS D'OR, ce qu'on voit et entend (25/12/2026) : corne d'alerte et compte à rebours, cinq
// missiles qui montent du nord-ouest et retombent sur la place, éclair, onde, champignon. Le serveur décide de
// tout (shared/arena-frappe.js, message `aevt` frappe / frappe-impact) ; ici, rien que du spectacle.
// Coût : 5 traînées + 5 têtes en vol, puis UN panneau dessiné par le shader et deux anneaux.
import * as THREE from 'three';
import { ARENA } from '../../../shared/arena-layout.js';
import { FRAPPE, IMPACTS } from '../../../shared/arena-frappe.js';
import { EN } from '../i18n.js';
import { makeGlowSprite } from './utils.js';

const DEPART = [-520, 40, -760]; // vers les Monts d'Or, derrière les façades
const HAUT = 430;                 // sommet de la courbe

export function createFrappe(ctx, { net, audio, controls, camera, getMyId }) {
  const G = new THREE.Group(); G.position.x = ARENA.OFFSET; G.visible = false; G.name = 'frappe'; G.userData.noCull = G.userData.noTile = true; ctx.scene.add(G);
  const voile = document.createElement('div'); voile.id = 'frappe-voile'; voile.style.cssText = 'position:fixed;inset:0;background:#fffaf0;opacity:0;pointer-events:none;z-index:34'; document.body.append(voile);
  const hud = document.createElement('div'); hud.id = 'frappe-hud'; hud.dataset.noi18n = '';
  hud.style.cssText = 'position:fixed;left:0;right:0;top:26%;text-align:center;pointer-events:none;z-index:36;color:#fff;font-family:system-ui,sans-serif;display:none;text-shadow:0 2px 14px #000';
  hud.innerHTML = '<div style="letter-spacing:.3em;font-size:clamp(11px,2vmin,17px);text-transform:uppercase"></div><b style="display:block;font-size:clamp(46px,14vmin,130px);line-height:1;font-weight:900;color:#ff5a3c;font-variant-numeric:tabular-nums"></b><small style="font-size:clamp(12px,2.2vmin,18px)"></small>';
  document.body.append(hud);
  const [titre, chiffre, sous] = hud.children;

  // ---------- missiles : une tête lumineuse, une traînée effilée couchée le long du vol
  const trGeo = new THREE.CylinderGeometry(1, 0, 1, 7, 1, true).translate(0, -0.5, 0); // pointe en bas, tête à l'origine
  { const n = trGeo.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const h = trGeo.attributes.position.getY(i) > -0.5 ? 1 : 0; c.set([h, h * 0.72, h * 0.4], i * 3); } trGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const trMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const missiles = IMPACTS.map(([x, z, tard], i) => {
    const m = new THREE.Mesh(trGeo, trMat), s = makeGlowSprite(0xffd9a0, 1, 1); s.material.fog = false; m.frustumCulled = s.frustumCulled = false; m.userData.noShadow = s.userData.noShadow = true; m.visible = s.visible = false; G.add(m, s);
    return { m, s, x, z, tard, gros: i === IMPACTS.length - 1, dx: (i - 2) * 46, tombe: true };
  });
  const P = (M, u, out) => { // courbe : montée, puis plongée de plus en plus raide
    const x0 = DEPART[0] + M.dx, z0 = DEPART[2] - M.dx * 0.6, k = u ** 0.86; return out.set(x0 + (M.x - x0) * k, DEPART[1] * (1 - u) + HAUT * 4 * u * (1 - u) * (1 - 0.35 * u) + 1.5 * u, z0 + (M.z - z0) * k);
  };

  // ---------- champignon : un panneau tourné vers l'œil, tout est dans le shader
  const U = { uT: { value: 0 }, uK: { value: 0 } };
  const champi = new THREE.Mesh(new THREE.PlaneGeometry(150, 130).translate(0, 63, 0), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `varying vec2 vP; varying float vD; uniform float uT, uK;
      float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
      void main() {
        float ouv = 1.0 - exp(-uT * 0.75), hc = 9.0 + 66.0 * (1.0 - exp(-uT * 0.42)), rc = 7.0 + 30.0 * ouv;
        // les volutes du chapeau s'enroulent : dehors elles descendent, au coeur elles montent
        vec2 c = vP - vec2(0.0, hc), tore = vec2(abs(c.x) - rc * 0.60, c.y + rc * 0.08);
        float an = 1.5 * (1.0 - exp(-uT * 0.55)) * exp(-dot(tore, tore) / (rc * rc * 0.16)); an *= -sign(c.x);
        vec2 r = vec2(tore.x * sign(c.x), tore.y); r = mat2(cos(an), -sin(an), sin(an), cos(an)) * r;
        vec2 q = vec2(r.x + sign(c.x) * rc * 0.60, r.y) + vec2(0.0, hc);
        float f = fbm(q * 0.085 + vec2(3.0, -uT * 0.22)), g = fbm(q * 0.21 + vec2(-uT * 0.15, 9.0));
        vec2 e = c / vec2(rc, rc * 0.60); e.y *= e.y < 0.0 ? 1.5 : 1.0;
        float chap = 1.0 - length(e);
        float rs = (3.6 + 2.2 * ouv) * (1.0 + 1.5 * exp(-vP.y * 0.10)), tige = vP.y < hc ? 1.0 - abs(vP.x + (g - 0.5) * 6.0) / rs : -1.0;
        float jupe = 1.0 - length((vP - vec2(0.0, 1.5)) / vec2(14.0 + 52.0 * ouv, 6.0 + 7.0 * ouv));
        float d = max(max(chap, tige * 0.55), jupe * 0.6) + (f - 0.5) * 0.95 + (g - 0.5) * 0.30;
        float a = smoothstep(0.02, 0.30, d);
        float chaud = exp(-uT * 0.42), coeur = clamp(d * 1.25 + (g - 0.45) * 0.9, 0.0, 1.3);
        vec3 fumee = mix(vec3(0.045, 0.036, 0.034), vec3(0.27, 0.19, 0.145), clamp(f * 1.25 + e.y * 0.16, 0.0, 1.0));
        vec3 feu = mix(vec3(0.42, 0.045, 0.01), mix(vec3(1.25, 0.30, 0.035), mix(vec3(1.6, 0.62, 0.12), vec3(2.6, 2.0, 1.2), exp(-uT * 1.1)), smoothstep(0.6, 1.2, coeur)), smoothstep(0.15, 0.75, coeur));
        vec3 col = mix(fumee * (0.75 + 1.2 * chaud), feu, clamp(chaud * 1.5 * smoothstep(0.22, 0.85, coeur) + 0.6 * chaud * chaud * chaud, 0.0, 1.0));
        a *= uK * smoothstep(3.0, 15.0, vD); if (a < 0.004) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  champi.renderOrder = 6; champi.frustumCulled = false; champi.userData.noShadow = true; champi.visible = false; G.add(champi);
  const anneau = (c) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.80, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.y = 0.5; m.visible = false; m.frustumCulled = false; m.userData.noShadow = true; G.add(m); return m; };
  // la place rougeoie sous le nuage (disque additif, aucune lumière ajoutée)
  const braise = new THREE.Mesh(new THREE.RingGeometry(0.01, 95, 40, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  { const q = braise.geometry.attributes.position, c = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { const k = (1 - Math.min(1, Math.hypot(q.getX(i), q.getZ(i)) / 95)) ** 1.6; c.set([k, k * 0.34, k * 0.07], i * 3); } braise.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  braise.position.y = 0.32; braise.visible = false; braise.frustumCulled = false; braise.userData.noShadow = true; G.add(braise);
  const onde = anneau(0xffe2b0), onde2 = anneau(0xff8a3c);

  // ---------- déroulé
  let F = null; // { t0 (instant de l'impact), qui, moi, sec, choc }
  const lueur = (k) => { voile.style.opacity = Math.max(0, Math.min(1, k)); };
  function fini() { F = null; G.visible = champi.visible = braise.visible = onde.visible = onde2.visible = false; for (const M of missiles) M.m.visible = M.s.visible = false; hud.style.display = 'none'; lueur(0); }
  function lancer(m) {
    fini(); F = { t0: performance.now() + (m.in ?? FRAPPE.compte), qui: m.name, moi: m.id === getMyId(), sec: 99, choc: false };
    for (const M of missiles) M.tombe = false; G.visible = true;
    titre.textContent = EN ? 'Strike from the Monts d’Or' : 'Frappe des Monts d’Or';
    sous.textContent = F.moi ? (EN ? '25 in a row. It’s yours.' : '25 d’affilée. Elle est à toi.') : (EN ? `Called in by ${m.name}` : `Lancée par ${m.name}`); hud.style.display = '';
    audio.corne?.(); audio.announce?.(EN ? 'Missiles inbound' : 'Missiles en approche');
  }
  function impact() {
    voile.style.background = '#fffaf0'; if (!F) lancer({ in: 0, name: '' }); F.t0 = performance.now(); F.choc = true; hud.style.display = 'none';
    for (const M of missiles) M.m.visible = M.s.visible = false;
    ctx.stopKillcam?.(); ctx.shockAt?.(ARENA.OFFSET, 6, 0); audio.cataclysme?.(); navigator.vibrate?.([300, 60, 500]);
  }
  net.on('aevt', (m) => { if (!ctx.inHiFi) return; if (m.k === 'frappe') lancer(m); else if (m.k === 'frappe-impact') impact(); });
  net.on('arena', (m) => { if (F?.choc && globalThis.__frappeT == null && m.st === 'play' && performance.now() - F.t0 > 6000) fini(); });

  const a = new THREE.Vector3(), b = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0);
  ctx.updatables.push((dt) => {
    if (!F) return; if (!ctx.inHiFi) return fini();
    // (banc d'essai : __frappeT fige l'instant, en secondes depuis l'impact)
    const fige = globalThis.__frappeT, now = fige != null ? F.t0 + fige * 1000 : performance.now(), t = (now - F.t0) / 1000;
    if (!F.choc) {
      const s = Math.max(0, Math.ceil(-t)); if (s !== F.sec) { F.sec = s; chiffre.textContent = s; if (s <= 5 && s > 0) audio.bip?.(s); if (s === 5) audio.whistle?.(0.25); }
      hud.style.opacity = 0.65 + 0.35 * Math.max(0, (-t) % 1); // bat à chaque seconde
      for (const M of missiles) {
        const u = 1 + (now - (F.t0 - M.tard)) / FRAPPE.vol, vole = u > 0 && u < 1; M.m.visible = M.s.visible = vole;
        if (vole) {
          P(M, u, a); P(M, Math.max(0, u - 0.006), b); const v = b.sub(a).negate().normalize(), k = M.gros ? 1.7 : 1, d = Math.hypot(a.x + ARENA.OFFSET - camera.position.x, a.y - camera.position.y, a.z - camera.position.z);
          M.m.position.copy(a); M.m.quaternion.setFromUnitVectors(haut, v); M.m.scale.set(1.1 * k + d * 0.0018, Math.min(120, 10 + u * 240), 1.1 * k + d * 0.0018); M.s.position.copy(a); M.s.scale.setScalar((9 + d * 0.022) * k);
        } else if (u >= 1 && !M.tombe && !M.gros) { M.tombe = true; ctx.boom?.([M.x + ARENA.OFFSET, 0.6, M.z]); controls.kick((Math.random() - 0.3) * 0.05, (Math.random() - 0.5) * 0.05); }
      }
      if (t > 1.5) fini(); // (message d'impact perdu)
      return;
    }
    // l'éclair, l'onde, le champignon
    // (l'éclair blanc, puis la poussière chaude qui passe sur toi)
    if (t < 1.1) { voile.style.background = '#fffaf0'; lueur(t < 0.15 ? 1 : 1 - (t - 0.15) / 0.95); }
    else { voile.style.background = 'radial-gradient(circle at 50% 45%, #b4501c, #2a1008)'; lueur(0.42 * Math.min(1, (t - 1.1) * 2.5) * Math.max(0, 1 - (t - 1.5) / 5)); }
    braise.visible = true; braise.material.opacity = 0.75 * Math.exp(-t * 0.32) * Math.max(0, 1 - t / 14);
    champi.visible = t > 0.05; U.uT.value = t; U.uK.value = Math.min(1, t * 3) * Math.max(0, Math.min(1, (15 - t) / 4));
    champi.rotation.y = Math.atan2(camera.position.x - ARENA.OFFSET, camera.position.z);
    for (const [m, r, v] of [[onde, 150, 1.4], [onde2, 105, 2.4]]) { const k = Math.min(1, t / v); m.visible = k < 1; m.scale.set(3 + r * (1 - (1 - k) ** 2), 1, 3 + r * (1 - (1 - k) ** 2)); m.material.opacity = 0.85 * (1 - k); }
    if (t < 3.2) { const k = 0.032 * Math.exp(-t * 1.1) * Math.min(3, dt * 60); controls.kick((Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
    if (t > 15) fini();
  });
  return { enCours: () => !!F, impactee: () => !!F?.choc && performance.now() - F.t0 < FRAPPE.fin + 500, lancer, impact, fini, G };
}
