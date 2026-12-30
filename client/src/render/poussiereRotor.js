// CE QUE LE ROTOR SOULÈVE (30/12/2026, Polo : « la poussière de l'hélicoptère, ça fait vraiment cheap ») : poussière, neige ou
// embruns. Deux couches, deux dessins : une NAPPE de cinq peaux posées sur le sol (elle en suit le relief) où la matière file en
// filets vers l'extérieur, et des VOLUTES qui s'enroulent au bout, taillées dans du bruit et fondues dans le sol — plus de
// ronds coupés net par le terrain. Une volute n'est écrite qu'une fois, le shader fait le reste.
import * as THREE from 'three';
import { BRUIT } from './trainees.js';

const PEAUX = 5, ANG = 40, RAY = 11, R0 = 1.5, R1 = 25, N = 220;
const LUM = 'uniform float uJour, uSoleil; vec3 eclairer(vec3 c, float h) { return c * (0.10 + 0.72 * uJour) * mix(0.62, 1.06, clamp(h, 0.0, 1.0)); }';
/** `hauteur(x, z)` : le sol ou l'eau */
export function creerPoussiere(scene, hauteur) {
  const U = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uK: { value: 0 }, uCoul: { value: new THREE.Color(0.6, 0.53, 0.43) }, uOp: { value: 0.5 }, uJour: { value: 1 }, uSoleil: { value: 1 }, uGrain: { value: 0 } };
  const divers = { noCull: true, noTile: true, noShadow: true, horsPanorama: true };
  // ---------- la nappe
  const nv = PEAUX * (ANG + 1) * RAY, P = new Float32Array(nv * 3), A = new Float32Array(nv * 2), idx = [];
  const iv = (c, r, a) => (c * RAY + r) * (ANG + 1) + a, ray = (r) => R0 + (R1 - R0) * (r / (RAY - 1)) ** 1.25;
  for (let c = 0; c < PEAUX; c++) for (let r = 0; r < RAY; r++) for (let a = 0; a <= ANG; a++) { const k = iv(c, r, a), t = (a / ANG) * Math.PI * 2; P[k * 3] = Math.cos(t) * ray(r); P[k * 3 + 2] = Math.sin(t) * ray(r); A[k * 2] = c / (PEAUX - 1); A[k * 2 + 1] = ray(r); if (r < RAY - 1 && a < ANG) idx.push(k, k + 1, iv(c, r + 1, a), k + 1, iv(c, r + 1, a + 1), iv(c, r + 1, a)); }
  const g = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(P, 3); aP.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', aP); g.setAttribute('aN', new THREE.BufferAttribute(A, 2)); g.setIndex(idx);
  const nappe = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec2 aN; uniform vec3 uC; varying vec3 vP; varying vec2 vN; varying float vD;
      void main() { float r = aN.y; float ep = 0.18 + 2.1 * smoothstep(5.0, 21.0, r); vec3 p = vec3(position.x, position.y + 0.12 + aN.x * ep, position.z); vP = p; vN = aN; vec4 v = viewMatrix * vec4(p + vec3(uC.x, 0.0, uC.z), 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uT, uK, uOp, uGrain; uniform vec3 uCoul; varying vec3 vP; varying vec2 vN; varying float vD; ${BRUIT} ${LUM}
      void main() { float r = length(vP.xz); vec2 d = vP.xz / max(r, 0.01); float a = atan(d.y, d.x), f = uT * 15.0;
        // les filets : bruit étiré le long du rayon, qui file ; tordu par un bruit large
        float w = tN(vP.xz * 0.22 + uT * vec2(0.9, -0.7)); vec2 c0 = d * 9.0 + (w - 0.5) * 2.4;
        float n = tN(vec2(c0.x * 1.7 + c0.y * 0.6, c0.y * 1.7 - c0.x * 0.6) + vec2((r - f) * 0.32, (r - f) * 0.11)) * 0.55
                + tN(c0 * 3.6 + vec2((r - f * 1.25) * 0.55, 7.0 - (r - f * 1.25) * 0.23)) * 0.30 + tN(c0 * 7.3 + vec2((r - f * 1.4) * 1.3, 3.0 + (r - f * 1.4) * 0.6)) * 0.15;
        float seuil = 0.36 + 0.34 * vN.x, o = smoothstep(seuil, seuil + 0.34, n) * smoothstep(1.8, 6.0, r) * (1.0 - smoothstep(12.0, 24.5, r + (w - 0.5) * 8.0));
        o *= uK * uOp * (0.62 - 0.36 * vN.x) * smoothstep(0.4, 2.6, vD);
        if (o < 0.004) discard; vec3 c = eclairer(uCoul, 0.35 + 0.65 * vN.x + (n - 0.5) * 0.5); c += uGrain * step(0.93, tH(floor(c0 * 26.0 + vec2(r - f) * vec2(9.0, 5.0)))) * 0.35;
        gl_FragColor = vec4(c, o);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  // ---------- les volutes : quads tournés vers l'œil
  const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = N;
  const a1 = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), a2 = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-99), 4), a3 = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); for (const a of [a1, a2, a3]) a.setUsage(THREE.DynamicDrawUsage); // départ + pente ; né à, durée, taille, graine ; sens x, z, vitesse, force
  q.setAttribute('aP', a1); q.setAttribute('aV', a2); q.setAttribute('aS', a3);
  const volutes = new THREE.Mesh(q, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aP, aV, aS; uniform float uT; varying vec2 vQ; varying float vA, vG, vH, vF, vD;
      void main() { float s = uT - aV.x, a = s / aV.y; vA = a; vG = aV.w; vF = aS.w; if (a < 0.0 || a > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float x = aS.z * (1.0 - exp(-1.5 * s)) / 1.5, R = aV.z * (0.55 + 1.5 * sqrt(a)); // (file au ras du sol, ralentit, monte et s'enroule)
        float sol = aP.y + aP.w * x, monte = 3.4 * a * a * (1.2 - 0.5 * a) + R * 0.35; vec3 c = vec3(aP.x + aS.x * x, sol + monte, aP.z + aS.y * x);
        float t = aV.w * 6.28 + s * (aV.w > 0.5 ? 0.9 : -0.9); vec2 p = mat2(cos(t), sin(t), -sin(t), cos(t)) * position.xy; vQ = position.xy;
        vec4 v = viewMatrix * vec4(c, 1.0); v.xy += p * R; vH = dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), vec3(p * R, 0.0)) + monte; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uOp; uniform vec3 uCoul; varying vec2 vQ; varying float vA, vG, vH, vF, vD; ${BRUIT} ${LUM}
      void main() { float r = length(vQ); if (r > 1.0) discard; vec2 g = vQ * 1.5 + vG * 41.0; float w = tN(g * 1.3 + vA * 1.2);
        float n = tN(g * 1.1 + w * 0.9) * 0.5 + tN(g * 2.7 - w + vA) * 0.32 + tN(g * 6.1) * 0.18, corps = 1.0 - r + (n - 0.5) * 1.15, o = smoothstep(0.08, 0.72, corps);
        o *= smoothstep(-0.1, 1.5, vH) * smoothstep(0.0, 0.1, vA) * pow(1.0 - vA, 1.5) * uOp * vF * 0.85 * smoothstep(0.8, 4.0, vD); if (o < 0.004) discard;
        gl_FragColor = vec4(eclairer(uCoul, 0.42 + 0.3 * vQ.y + (n - 0.45) * 1.1), o);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  nappe.name = 'rotor-nappe'; volutes.name = 'rotor-volutes'; nappe.renderOrder = 4; volutes.renderOrder = 5;
  for (const m of [nappe, volutes]) { m.frustumCulled = false; m.visible = false; Object.assign(m.userData, divers); scene.add(m); }
  let i = 0, t = 0, fin = -1, reste = 0, x0 = 1e9, z0 = 1e9, k = 0, sale = 0;
  return {
    nappe, volutes, U,
    /** s : { x, z, f 0..1 } le souffle le plus proche, ou null ; genre : { coul, op, grain } */
    maj(dt, s, genre, jour) {
      t += dt; U.uT.value = t % 900; if (t % 900 < dt) { fin = -1; a2.array.fill(-99); a2.needsUpdate = true; t %= 900; } U.uJour.value = jour;
      const but = s?.f ?? 0; k += (but - k) * Math.min(1, dt * 3.2); U.uK.value = k; if (genre) { U.uCoul.value.lerp(genre.coul, Math.min(1, dt * 4)); U.uOp.value += (genre.op - U.uOp.value) * Math.min(1, dt * 4); U.uGrain.value = genre.grain ?? 0; }
      nappe.visible = k > 0.02; volutes.visible = t < fin; if (!s) return;
      U.uC.value.set(s.x, 0, s.z); sale += dt;
      if (nappe.visible && (Math.abs(s.x - x0) + Math.abs(s.z - z0) > 0.35 && sale > 0.05 || sale > 1)) { // le sol sous la nappe
        sale = 0; x0 = s.x; z0 = s.z; for (let r = 0; r < RAY; r++) for (let a = 0; a <= ANG; a++) { const b = iv(0, r, a) * 3, y = a === ANG ? P[iv(0, r, 0) * 3 + 1] : hauteur(s.x + P[b], s.z + P[b + 2]); for (let c = 0; c < PEAUX; c++) P[iv(c, r, a) * 3 + 1] = y; } aP.needsUpdate = true;
      }
      if (but < 0.05) return; reste += dt * 62 * but; let n = Math.min(6, Math.floor(reste)); reste = Math.min(1, reste - n); if (!n) return; const d = i;
      for (; n > 0; n--) { const a = Math.random() * Math.PI * 2, c = Math.cos(a), b = Math.sin(a), r = 5 + Math.random() * 5, x = s.x + c * r, z = s.z + b * r, y = hauteur(x, z), y2 = hauteur(x + c * 9, z + b * 9), v = 13 + Math.random() * 8;
        a1.array.set([x, y, z, Math.max(-0.7, Math.min(0.9, (y2 - y) / 9))], i * 4); a2.array.set([t, 1.5 + Math.random() * 1.1, 1.1 + Math.random() * 1.5, Math.random()], i * 4); a3.array.set([c, b, v, 0.55 + 0.45 * Math.random()], i * 4); i = (i + 1) % N; }
      for (const a of [a1, a2, a3]) { a.clearUpdateRanges(); if (i > d) a.addUpdateRange(d * 4, (i - d) * 4); a.needsUpdate = true; } fin = t + 2.7; volutes.visible = true;
    },
  };
}
