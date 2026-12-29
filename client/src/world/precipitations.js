// PLUIE, NEIGE ET IMPACTS (27/12/2026, Polo : « la pluie et la neige pourraient être améliorées, notamment les impacts au
// sol »). Tout se joue dans le shader : une boîte de gouttes ou de flocons ancrés dans le monde, repliée autour de l'œil qui
// REND (jeu, caméra cinéma, rétroviseur), aucun calcul par particule. Trois appels de dessin au plus.
//   gouttes  traits fins, longs de la vitesse RELATIVE pendant 1/50 s : en courant ou en volant la pluie vient de face ;
//   flocons  petites touffes floues qui se balancent, étirées par la vitesse, gros flocons doux tout près ;
//   impacts  sur le sol autour du joueur : une couronne de gouttelettes qui rejaillissent + un anneau qui s'ouvre
//            (larges ronds sur l'eau). Rien ne tombe sous un toit, un pont ou une halle (carte des hauteurs de la ville).
import * as THREE from 'three';

export const DENSITE = { eleve: { pluie: 6000, neige: 6000, impacts: 720 }, moyen: { pluie: 3800, neige: 4400, impacts: 440 }, bas: { pluie: 1700, neige: 2000, impacts: 190 } };
const BOITES = { pluie: [13, 44, 26], neige: [8, 25, 17] }; // demi-côtés des deux boîtes, hauteur du repli
const mod = (v, n) => ((v % n) + n) % n;

const QUAD = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };

const VERT = /* glsl */ `
  attribute vec4 a; attribute float b;
  uniform vec3 uCam, uModP, uModL, uVit, uVent; uniform float uT, uChute, uK, uPx, uDedans, uLoupe, uNeige, uCone;
  uniform sampler2D uTH; uniform vec4 uCarte; uniform vec3 uAv, uB;
  varying float vA; varying vec2 vQ; varying float vF; varying vec3 vR;
  void main() {
    bool loin = b > 0.42; float B = loin ? uB.y : uB.x; vec3 m = loin ? uModL : uModP;
    float k = 0.8 + 0.05 * floor(a.w * 9.0), H = uB.z; // (vitesses par paliers : la chute reste périodique)
    vec3 p = vec3(a.x * 2.0 * B, a.y * H, a.z * 2.0 * B);
    p.x += uVent.x; p.z += uVent.z; p.y -= uChute * k;
    p.x += uNeige * sin(uT * (0.7 + a.w) + a.x * 40.0) * 0.45; p.z += uNeige * cos(uT * (0.6 + a.y) + a.z * 40.0) * 0.4;
    vec3 r = vec3(mod(p.x - m.x, 2.0 * B) - B, mod(p.y - m.y, H) - H * 0.42, mod(p.z - m.z, 2.0 * B) - B);
    vec3 w = r + uCam; float d = length(r);
    vA = step(fract(b * 7.31 + a.w * 3.7), uK);
    if (uCarte.w > 0.0) { vec2 uv = vec2((w.x + uCarte.x) * uCarte.y, (uCarte.x - w.z) * uCarte.y); if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 && texture2D(uTH, uv).r - uCarte.z > w.y + 0.4) vA = 0.0; } // à l'abri
    vec3 v = vec3(uVit.x, uVit.y * k, uVit.z); float vn = length(v);
    vec3 n = normalize(r + 1e-4); vF = 0.0;
    if (uNeige < 0.5) {
      vec3 u = v / max(vn, 1e-3), c = normalize(cross(u, n)); float L = clamp(vn * 0.03, 0.10, 4.0), l = max(0.0022, d * uPx * 0.62);
      w += c * position.x * l + u * (position.y - 0.5) * L;
      vA *= clamp(0.0022 / l * 5.0, 0.34, 1.0) * smoothstep(0.35, 1.3, d) * (1.0 - smoothstep(B * 0.72, B, d)) * (0.55 + 0.45 * a.y);
      if (uCone > 0.0) vA *= 1.0 - uCone * smoothstep(0.93, 0.995, dot(n, uAv)) * (1.0 - smoothstep(10.0, 28.0, d));
      vQ = vec2(position.x, position.y);
    } else {
      float t = (0.012 + 0.018 * a.w * a.w) * (loin ? 1.7 : 1.0), l = max(t, d * uPx * 1.35);
      vec3 X = normalize(cross(vec3(0.0, 1.0, 0.001), n)), Y = cross(n, X); vec3 e = v * 0.014; e -= n * dot(e, n); // étirement par la vitesse
      float s = position.y * 2.0 - 1.0; w += (X * position.x + Y * s) * l + e * (0.5 * (dot(normalize(e + 1e-5), X) * position.x + dot(normalize(e + 1e-5), Y) * s));
      vA *= clamp(1.4 * t / l, 0.45, 1.0) * smoothstep(0.25, 1.1, d) * (1.0 - smoothstep(B * 0.7, B, d)) * (1.0 / (1.0 + 26.0 * length(e))) * (0.8 + 0.2 * sin(uT * 5.0 + a.x * 90.0));
      vF = smoothstep(2.6, 0.7, d); vQ = vec2(position.x, s);
    }
    if (uNeige > 0.5) vA = min(1.0, vA * 1.7);
    // HABITACLE : à Mach 1 un flocon s'étire sur plus de cinq mètres, né dehors il traversait la cabine — c'est chaque PIXEL trop
    // près de l'œil qui s'efface, le reste passe derrière la planche de bord. En altitude celle-ci est dessinée à la loupe
    // (player/fov.js : N fois plus grande et plus loin) : la neige aussi, sinon elle repassait devant.
    vR = w - uCam;
    if (d < uDedans) vA = 0.0;
    gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(uCam + vR * uLoupe, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uC; uniform float uNeige, uDedans; varying float vA; varying vec2 vQ; varying float vF; varying vec3 vR;
  void main() {
    if (dot(vR, vR) < uDedans * uDedans) discard;
    float a;
    if (uNeige < 0.5) a = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.25, vQ.y) * (1.0 - smoothstep(0.7, 1.0, vQ.y)) * 0.62;
    else { float r = length(vQ), g = atan(vQ.y, vQ.x); r *= 1.0 + 0.16 * sin(g * 3.0 + vA * 20.0) + 0.08 * sin(g * 7.0); a = mix(1.0 - smoothstep(0.35, 1.0, r), 0.55 * (1.0 - r) , vF); }
    a *= vA; if (a < 0.004) discard;
    gl_FragColor = vec4(uC, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Impact : quad 0 = anneau couché, quad 1 = couronne debout, face à l'œil. i = x, y, z, naissance ; j = durée, taille, graine, eau
const V_IMP = /* glsl */ `
  attribute vec4 i; attribute vec4 j; uniform float uT, uPx; uniform sampler2D uTH; uniform vec4 uCarte; varying vec2 vQ; varying float vT, vS, vE, vG, vD;
  void main() {
    vT = (uT - i.w) / j.x; vG = j.z; vE = j.w; vS = position.z; vec3 w = i.xyz; vec3 r = w - cameraPosition; float d = length(r); vD = clamp(0.0035 / (d * uPx), 0.25, 1.0) * (1.0 - smoothstep(20.0, 30.0, d));
    if (position.z < 0.5) { float R = j.y * (vE > 0.5 ? 3.4 : 1.0); w.xz += position.xy * R; vQ = position.xy; }
    else { vec3 X = normalize(vec3(-r.z, 0.0, r.x)); float R = j.y * 1.5; w += X * position.x * R; w.y += (position.y * 0.5 + 0.5) * R * 1.25; vQ = vec2(position.x, position.y * 0.5 + 0.5); }
    bool abri = false; if (uCarte.w > 0.0 && vE < 0.5) { vec2 uv = vec2((i.x + uCarte.x) * uCarte.y, (uCarte.x - i.z) * uCarte.y); abri = texture2D(uTH, uv).r - uCarte.z > i.y + 2.0; }
    if (abri || vT < 0.0 || vT > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec4 v = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * v;
    vec4 av = projectionMatrix * vec4(v.xyz * (1.0 - min(0.14, 0.5 / d)), 1.0); gl_Position.z = av.z / av.w * gl_Position.w; // (juste devant le sol : jamais à moitié enterré)
  }`;
const F_IMP = /* glsl */ `
  uniform vec3 uC; uniform float uT; varying vec2 vQ; varying float vT, vS, vE, vG, vD;
  float h(float n) { return fract(sin(n * 91.7 + vG * 47.3) * 437.58); }
  void main() {
    float a = 0.0;
    if (vS < 0.5) {
      float r = length(vQ), e = 0.035 - 0.012 * vE, q = vT * 0.95, w = max(0.03, fwidth(r) * 1.1);
      a = (1.0 - smoothstep(0.0, e + w, abs(r - q))) * (1.0 - vT) * (1.0 - vT) * (0.62 - 0.17 * vE);
      if (vE > 0.5) a += (1.0 - smoothstep(0.0, 0.02 + w, abs(r - q * 0.55))) * (1.0 - vT) * 0.22;
      else a += (1.0 - smoothstep(0.0, 0.5, r)) * (1.0 - smoothstep(0.0, 0.35, vT)) * 0.35; // la goutte s'écrase
    } else { // gouttelettes : tir en couronne, retombée
      float w = max(0.042, fwidth(vQ.x) * 1.1);
      for (int k = 0; k < 6; k++) { float n = float(k), vx = (h(n) * 2.0 - 1.0) * 0.95, vy = 1.5 + 1.6 * h(n + 9.0), t = vT * 1.15; vec2 c = vec2(vx * t, vy * t - 2.7 * t * t); if (c.y > -0.02) a = max(a, (1.0 - smoothstep(0.35 * w, w, length((vQ - c) * vec2(1.0, 0.7)))) * (0.95 - 0.5 * vT)); }
      a = max(a, (1.0 - smoothstep(0.0, 0.10, abs(vQ.x))) * (1.0 - smoothstep(0.0, 0.42 * (1.0 - vT), vQ.y)) * (1.0 - vT) * 0.7); // le jet du milieu
    }
    a *= vD; if (a < 0.01) discard; gl_FragColor = vec4(uC, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function creerPrecipitations(scene) {
  const n = 6000, A = new Float32Array(n * 4), B = new Float32Array(n); let s = 6007; const al = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) A[i * 4 + k] = al(); B[i] = al(); }
  const g = QUAD(); g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(B, 1)); g.instanceCount = 0;
  const vide = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); vide.needsUpdate = true;
  const U = { uCam: { value: new THREE.Vector3() }, uModP: { value: new THREE.Vector3() }, uModL: { value: new THREE.Vector3() }, uVit: { value: new THREE.Vector3(0, -30, 0) }, uVent: { value: new THREE.Vector3() }, uAv: { value: new THREE.Vector3(0, 0, -1) }, uB: { value: new THREE.Vector3(...BOITES.pluie) },
    uT: { value: 0 }, uChute: { value: 0 }, uK: { value: 0 }, uPx: { value: 0.0015 }, uDedans: { value: 0 }, uLoupe: { value: 1 }, uNeige: { value: 0 }, uCone: { value: 0 }, uTH: { value: vide }, uCarte: { value: new THREE.Vector4() }, uC: { value: new THREE.Color() } };
  const opts = { transparent: true, depthWrite: false, side: THREE.DoubleSide }, voile = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, ...opts }));
  // impacts : deux quads par instance (z = 0 anneau, z = 1 couronne)
  const N = 720, I = new Float32Array(N * 4).fill(-1e6), J = new Float32Array(N * 4).fill(1), gi = new THREE.InstancedBufferGeometry(), P = []; for (const z of [0, 1]) P.push(-1, -1, z, 1, -1, z, -1, 1, z, 1, 1, z); gi.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gi.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 6, 5, 7]);
  const ai = new THREE.InstancedBufferAttribute(I, 4), aj = new THREE.InstancedBufferAttribute(J, 4); ai.setUsage(THREE.DynamicDrawUsage); aj.setUsage(THREE.DynamicDrawUsage); gi.setAttribute('i', ai); gi.setAttribute('j', aj); gi.instanceCount = 0;
  const UI = { uT: { value: 0 }, uPx: U.uPx, uTH: U.uTH, uCarte: U.uCarte, uC: { value: new THREE.Color() } }, impacts = new THREE.Mesh(gi, new THREE.ShaderMaterial({ uniforms: UI, vertexShader: V_IMP, fragmentShader: F_IMP, ...opts }));
  voile.name = 'precipitations'; impacts.name = 'impacts-pluie'; for (const m of [voile, impacts]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 4; Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true, noSeason: true }); scene.add(m); }
  // l'œil est celui de la caméra qui rend : la boîte la suit, où qu'elle soit
  voile.onBeforeRender = (rend, sc, cam) => { const e = cam.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; U.uCam.value.set(x, y, z); const { x: P, y: L, z: H } = U.uB.value; U.uModP.value.set(mod(x, 2 * P), mod(y, H), mod(z, 2 * P)); U.uModL.value.set(mod(x, 2 * L), mod(y, H), mod(z, 2 * L)); U.uAv.value.set(-e[8], -e[9], -e[10]); U.uPx.value = 1 / (cam.projectionMatrix.elements[5] * 0.5 * (hauteurPx || 800)); voile.material.uniformsNeedUpdate = true; };
  let hauteurPx = 800, chute = 0, ventX = 0, ventZ = 0, T = 0; const vit = new THREE.Vector3(), rien = { x: 0, y: 0, z: 0 };
  return {
    voile, impacts, U,
    couper() { voile.visible = impacts.visible = false; },
    /** o : { palier, k (force 0-1), neige, jour (0-1), oeil, pieds, avant, vitesse, habitacle (m), cone, carte {tex, bound}, hauteur (px), sol(x, z) → { y, eau }, impacts } */
    maj(dt, o) {
      const D = DENSITE[o.palier] ?? DENSITE.moyen, b0 = o.neige ? BOITES.neige : BOITES.pluie, K = 2 * b0[0] * b0[1]; U.uB.value.fromArray(b0); T = (T + dt) % 3600; hauteurPx = o.hauteur;
      const v0 = o.neige ? 1.25 : 26, wx = o.neige ? 0.9 + 0.5 * Math.sin(T * 0.13) : 2.4, wz = o.neige ? 0.4 * Math.cos(T * 0.11) : 0.8;
      chute = (chute + v0 * dt) % (b0[2] * 20); ventX = (ventX + wx * dt) % K; ventZ = (ventZ + wz * dt) % K; const c = o.vitesse ?? rien;
      vit.set(wx - c.x, -v0 - c.y, wz - c.z); U.uVit.value.lerp(vit, 1 - Math.exp(-12 * dt)); U.uVent.value.set(ventX, 0, ventZ); U.uChute.value = chute; U.uT.value = T; U.uNeige.value = o.neige ? 1 : 0; U.uK.value = Math.min(1, 0.25 + 0.75 * o.k); U.uDedans.value = o.habitacle ?? 0; U.uLoupe.value = o.loupe ?? 1; U.uCone.value = o.cone ?? 0;
      if (o.carte) { U.uTH.value = o.carte.tex; U.uCarte.value.set(o.carte.bound, 1 / (2 * o.carte.bound), o.carte.base ?? 0, 1); } else U.uCarte.value.w = 0;
      const j = o.jour; if (o.neige) U.uC.value.setRGB(0.10 + 0.86 * j, 0.115 + 0.86 * j, 0.15 + 0.85 * j); else U.uC.value.setRGB(0.16 + 0.50 * j, 0.19 + 0.55 * j, 0.24 + 0.60 * j);
      g.instanceCount = Math.round((o.neige ? D.neige : D.pluie) * Math.min(1, 0.2 + o.k)); voile.visible = o.k > 0.01; UI.uT.value = T; UI.uC.value.copy(U.uC.value).multiplyScalar(1.25);
      const ni = o.neige || !o.impacts ? 0 : Math.round(D.impacts * Math.min(1, 0.15 + o.k)); impacts.visible = ni > 0; gi.instanceCount = ni; if (!ni) return;
      let a = 1e9, b = -1; const cap = Math.atan2(-o.avant.x, -o.avant.z), cx = c.x * 0.25, cz = c.z * 0.25; let reste = 60;
      for (let q = 0; q < ni && reste; q++) { const age = T - I[q * 4 + 3]; if (age >= 0 && age < J[q * 4]) continue; reste--; // une goutte nouvelle, plutôt devant soi, plus serrées tout près
        const an = cap + (Math.random() < 0.72 ? (Math.random() - 0.5) * 2.3 : (Math.random() - 0.5) * 6.28), r = 0.8 + 21 * Math.random() ** 1.5, x = o.pieds.x + cx - Math.sin(an) * r, z = o.pieds.z + cz - Math.cos(an) * r, h = o.sol(x, z); if (!h) { I[q * 4 + 3] = -1e6; continue; }
        I[q * 4] = x; I[q * 4 + 1] = h.y + 0.02; I[q * 4 + 2] = z; I[q * 4 + 3] = T + Math.random() * 0.05; J[q * 4] = h.eau ? 0.55 + Math.random() * 0.3 : 0.20 + Math.random() * 0.14; J[q * 4 + 1] = 0.045 + 0.05 * Math.random() ** 2; J[q * 4 + 2] = Math.random(); J[q * 4 + 3] = h.eau ? 1 : 0; a = Math.min(a, q); b = Math.max(b, q); }
      if (b >= 0) for (const t of [ai, aj]) { t.clearUpdateRanges(); t.addUpdateRange(a * 4, (b - a + 1) * 4); t.needsUpdate = true; }
    },
  };
}
