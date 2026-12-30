// TRAÎNÉES DE FUMÉE EN RUBAN (30/12/2026, Polo : « les leurres… ça fait vraiment cheap ») : un seul maillage pour tous les
// leurres ; chaque ruban garde les points où le leurre est passé, s'élargit, se tord et se dissipe dans le shader. Les ronds
// de fumée d'avant laissaient des pointillés. Un point n'est écrit qu'une fois : rien à recalculer par image.
import * as THREE from 'three';

const BRUIT = `float tH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float tN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(tH(i), tH(i + vec2(1, 0)), f.x), mix(tH(i + vec2(0, 1)), tH(i + 1.0), f.x), f.y); }`;
export { BRUIT };
export function creerTrainees(scene, { max = 24, points = 44, duree = 6 } = {}) {
  const NV = max * points * 2, P = new Float32Array(NV * 3).fill(-1e6), T = new Float32Array(NV * 3), I = new Float32Array(NV * 4), idx = [];
  for (let r = 0; r < max; r++) for (let k = 0; k < points - 1; k++) { const a = (r * points + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(P, 3), aT = new THREE.BufferAttribute(T, 3), aI = new THREE.BufferAttribute(I, 4); // aI : côté, né à, longueur, graine
  g.setAttribute('position', aP); g.setAttribute('aT', aT); g.setAttribute('aI', aI); g.setIndex(idx); for (const a of [aP, aT, aI]) a.setUsage(THREE.DynamicDrawUsage);
  const U = { uT: { value: 0 }, uJour: { value: 1 }, uD: { value: duree } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aT; attribute vec4 aI; uniform float uT, uD; varying float vA, vL, vC, vG;
      void main() { float a = max(0.0, uT - aI.y), k = a / uD; vA = k; vL = aI.z; vC = aI.x; vG = aI.w;
        vec3 p = position + vec3(1.1, -0.35, 0.5) * a + vec3(sin(aI.z * 0.21 + aI.w * 9.0 + a * 0.7), sin(aI.z * 0.17 + a * 0.5), cos(aI.z * 0.19 + aI.w * 5.0 - a * 0.6)) * min(2.4, 0.34 * a);
        vec4 v = modelViewMatrix * vec4(p, 1.0); vec3 t = mat3(modelViewMatrix) * aT; vec3 c = cross(t, normalize(v.xyz)); float l = length(c); c = l > 1e-3 ? c / l : vec3(1.0, 0.0, 0.0);
        v.xyz += c * aI.x * (0.34 + 1.75 * sqrt(a)); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uJour; varying float vA, vL, vC, vG; ${BRUIT}
      void main() { if (vA >= 1.0) discard; float n = tN(vec2(vL * 0.55 + vG * 31.0, vC * 1.4 + vA * 3.0)) * 0.62 + tN(vec2(vL * 1.7 - vG * 17.0, vC * 3.1 - vA * 5.0)) * 0.38;
        float b = 1.0 - vC * vC, bord = smoothstep(0.0, 0.9, b + (n - 0.55) * 0.9), o = bord * (0.35 + 0.65 * n) * pow(1.0 - vA, 1.35) * 0.86;
        vec3 c = mix(vec3(0.60, 0.61, 0.64), vec3(0.97, 0.965, 0.95), clamp(0.5 + 0.5 * vC + (n - 0.5) * 0.9, 0.0, 1.0)) * (0.16 + 0.84 * uJour);
        float chaud = exp(-vA * 46.0); c = mix(c, vec3(1.7, 1.02, 0.46), chaud); gl_FragColor = vec4(c, min(1.0, o + chaud * bord * 0.5));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.name = 'trainees'; m.frustumCulled = false; m.visible = false; m.renderOrder = 5; Object.assign(m.userData, { noCull: true, noTile: true, noShadow: true, horsPanorama: true }); scene.add(m);
  const rubans = Array.from({ length: max }, () => ({ libre: true, n: 0, der: [0, 0, 0], L: 0, g: 0 })); let suivant = 0, fin = -1, t = 0;
  const ecrire = (r, k, p, d, L, ne) => { for (let s = 0; s < 2; s++) { const v = (r * points + k) * 2 + s; P.set(p, v * 3); T.set(d, v * 3); I[v * 4] = s ? 1 : -1; I[v * 4 + 1] = ne; I[v * 4 + 2] = L; I[v * 4 + 3] = rubans[r].g; } };
  const envoyer = (r) => { for (const [a, n] of [[aP, 3], [aT, 3], [aI, 4]]) { a.addUpdateRange(r * points * 2 * n, points * 2 * n); a.needsUpdate = true; } };
  return {
    mesh: m,
    ouvrir(p) { const r = suivant; suivant = (suivant + 1) % max; const R = rubans[r]; Object.assign(R, { n: 0, L: 0, g: Math.random(), der: [...p] }); for (let k = 0; k < points; k++) ecrire(r, k, p, [0, 1, 0], 0, t); envoyer(r); return r; },
    /** le leurre est là : la tête suit à chaque image, un point est laissé derrière tous les `pas` mètres */
    suivre(r, p, pas = 2.6) {
      const R = rubans[r], d = [p[0] - R.der[0], p[1] - R.der[1], p[2] - R.der[2]], D = Math.hypot(...d); if (D < 0.05) return; const u = d.map((q) => q / D);
      if (D > Math.max(pas, R.L * 0.035) && R.n < points - 2) { R.n++; R.L += D; R.der = [...p]; }
      const L = R.L + (R.der === p ? 0 : Math.hypot(p[0] - R.der[0], p[1] - R.der[1], p[2] - R.der[2])); for (let k = R.n; k < points; k++) ecrire(r, k, p, u, L, t); envoyer(r); fin = t + duree; m.visible = true;
    },
    maj(dt, jour) { t += dt; U.uT.value = t; U.uJour.value = jour; if (t > fin) m.visible = false; },
  };
}
