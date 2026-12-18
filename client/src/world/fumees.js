// FUMÉE DES CHEMINÉES (18/12/2026) : les chalets du bourg sont habités — une
// souche sur deux fume. UN nuage de points (12 bouffées par cheminée, les 600
// cheminées les plus proches du centre), tout est animé dans le shader :
// la bouffée monte, s'élargit, penche au vent d'ouest et s'efface. Rien sur
// le réseau, aucune lumière. Plus dense l'hiver ; grise le jour, à peine
// visible la nuit ; effacée au-delà de ~900 m.
import * as THREE from 'three';

const hash = (a, b) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function buildFumees(ctx, spots, hiver) {
  if (!spots?.length) return;
  const MAX = 600, N = 12;
  const list = spots.map((s) => [Math.hypot(s[0], s[2]), s]).sort((a, b) => a[0] - b[0]).slice(0, MAX).map((e) => e[1]);
  const pos = new Float32Array(list.length * N * 3), ph = new Float32Array(list.length * N * 2);
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i], h0 = hash(Math.round(s[0] * 10), Math.round(s[2] * 10));
    for (let j = 0; j < N; j++, k++) {
      pos[k * 3] = s[0]; pos[k * 3 + 1] = s[1]; pos[k * 3 + 2] = s[2];
      ph[k * 2] = (j + h0) / N;           // décalage dans le cycle
      ph[k * 2 + 1] = hash(i * 13 + j, 7); // graine de la bouffée
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 2));
  const U = { uT: { value: 0 }, uJour: { value: 1 }, uPx: { value: 600 }, uK: { value: hiver ? 1 : 0.55 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec2 aPh;
      uniform float uT, uPx;
      varying float vA;
      void main() {
        float t = fract(uT * 0.085 + aPh.x);
        vec3 p = position;
        float w = aPh.y * 6.2832;
        // monte en ralentissant, penche au vent d'ouest, ondule
        p.y += t * (9.0 + aPh.y * 3.0) - t * t * 2.0;
        p.x += t * t * (5.0 + aPh.y * 2.0) + sin(uT * 0.7 + w + t * 5.0) * 0.25 * t;
        p.z += cos(uT * 0.5 + w * 1.7 + t * 4.0) * 0.3 * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (1.3 + t * 4.6) / max(d, 1.0), 1.0, 220.0);
        vA = smoothstep(0.0, 0.1, t) * (1.0 - t) * (1.0 - smoothstep(500.0, 900.0, d));
      }`,
    fragmentShader: `
      uniform float uJour, uK;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float a = (1.0 - smoothstep(0.12, 0.5, length(q))) * vA * 0.8 * uK * mix(0.35, 1.0, uJour);
        if (a < 0.004) discard;
        // dessus éclairé, dessous plus gris
        vec3 c = mix(vec3(0.40, 0.43, 0.50), vec3(0.74, 0.76, 0.81), 0.5 - q.y) * mix(0.3, 1.0, uJour);
        gl_FragColor = vec4(c, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.name = 'fumees-cheminees';
  pts.renderOrder = 3;
  ctx.scene.add(pts);
  let t = 0;
  ctx.updatables.push((dt) => {
    t += dt;
    U.uT.value = t;
    U.uJour.value = 1 - Math.min(1, Math.max(0, ctx.env?.night ?? 0));
    const r = ctx.renderer, cam = ctx.camera;
    if (r && cam) U.uPx.value = r.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
  });
  ctx.fumees = { n: list.length };
}
