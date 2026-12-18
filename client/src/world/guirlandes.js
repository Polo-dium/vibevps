// GUIRLANDES DE NOËL DU BOURG (18/12/2026) : l'hiver, des guirlandes
// d'ampoules tendues en travers des rues du centre de Chamonix, allumées à la
// tombée du jour. UN nuage de points additifs (une chaînette de 13 ampoules
// tous les ~26 m de rue, 9 000 points au plus), scintillement dans le shader,
// rien le jour, rien sur le réseau.
import * as THREE from 'three';

const hash = (a, b) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const TEINTES = [[1.0, 0.78, 0.42], [1.0, 0.86, 0.6], [1.0, 0.3, 0.22], [0.45, 0.8, 1.0], [0.5, 1.0, 0.55], [1.0, 0.78, 0.42]];

export function buildGuirlandes(ctx, data, H, landAt) {
  const pos = [], col = [], ph = [];
  const MAX = 900, R = 1300, PAS = 18, N = 15;
  // points d'accroche le long des rues du bourg, les plus proches du centre gardés
  const cand = [];
  let ri = 0;
  for (const r of data.roads ?? []) {
    ri++;
    if (r.s || r.t || r.b || (r.w ?? 0) < 3) continue; // rues piétonnes du centre comprises
    const p = r.p;
    let acc = PAS * hash(ri, 3);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      while (acc < L) {
        const t = acc / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        acc += PAS;
        const d = Math.hypot(x, z);
        if (d > R || (landAt(x, z)?.town ?? 0) < 0.3) continue;
        cand.push([d, x, z, -(bz - az) / L, (bx - ax) / L, r.w >= 7 ? 7.5 : 6.2, ri]);
      }
      acc -= L;
    }
  }
  cand.sort((a, b) => a[0] - b[0]);
  let n = 0;
  for (const [, x, z, nx, nz, hw, rj] of cand.slice(0, MAX)) {
    const y0 = H(x, z) + 6.2, g = n % 3 === 0 ? -1 : n % TEINTES.length; // 1 sur 3 multicolore
    for (let k = 0; k < N; k++) {
      const u = (k / (N - 1)) * 2 - 1;
      pos.push(x + nx * hw * u, y0 - 0.9 * (1 - u * u), z + nz * hw * u);
      col.push(...(g < 0 ? TEINTES[2 + ((k + n) % 3)] : TEINTES[g % 2]));
      ph.push(hash(n * 31 + k, rj));
    }
    n++;
  }
  if (!n) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  g.computeBoundingSphere();
  const U = { uT: { value: 0 }, uNight: { value: 0 }, uPx: { value: 700 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: `
      attribute float aPh; uniform float uT, uNight, uPx; varying vec3 vC; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        float tw = 0.75 + 0.25 * sin(uT * (1.5 + aPh * 3.0) + aPh * 40.0);
        gl_PointSize = clamp(uPx * 0.5 / d, 2.0, 26.0);
        vA = uNight * tw * (1.0 - smoothstep(500.0, 900.0, d));
        vC = color;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(vC * (a * a * 1.2 + smoothstep(0.35, 0.0, r) * 1.6) * vA, 1.0);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.name = 'guirlandes';
  pts.renderOrder = 3;
  ctx.scene.add(pts);
  ctx.updatables.push((dt) => {
    const night = ctx.env?.night ?? 0;
    U.uNight.value = Math.min(1, Math.max(0, (night - 0.22) * 3));
    pts.visible = U.uNight.value > 0.01;
    U.uT.value += dt;
    U.uPx.value = (ctx.renderer?.domElement?.height ?? window.innerHeight) * 0.9;
  });
  ctx.guirlandes = { n };
  return pts;
}
