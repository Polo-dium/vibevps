// LAMPADAIRES DU BOURG (18/12/2026) : le centre de Chamonix n'avait aucun
// éclairage — la nuit, des façades à fenêtres allumées sur un sol noir. Le long
// des rues du bourg (≥ 4,5 m, hors sentiers et ponts), tous les ~34 m en
// quinconce : candélabre à crosse et lanterne (UN InstancedMesh, 240 m),
// flaque de lumière chaude sur la neige (disques additifs, 220 m) et halo de
// la lanterne en UN nuage de points visible de loin (la vallée s'allume vue
// d'un télécabine ou d'un parapente). Rien le jour hors les mâts.
import * as THREE from 'three';
import { lodInstances } from '../render/instlod.js';

const hash = (a, b) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function mat(geos) {
  // fusion simple de géométries non indexées (position + normale)
  geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const n = geos.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3);
  let o = 0;
  for (const g0 of geos) { const g = g0.index ? g0.toNonIndexed() : g0; P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  return out;
}

export function buildLampesBourg(ctx, data, H, landAt) {
  const MAX = 1500, R = 2200, PAS = 34, HAUT = 4.7;
  const cand = [];
  let ri = 0;
  for (const r of data.roads ?? []) {
    ri++;
    if (r.s || r.t || r.b || (r.w ?? 0) < 4.5) continue;
    const p = r.p, off = (r.w >= 7 ? 4.4 : r.w >= 5.5 ? 3.6 : 2.9);
    let acc = PAS * hash(ri, 11), k = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      while (acc < L) {
        const t = acc / L, sg = (k++ + ri) % 2 ? 1 : -1;
        const nx = -(bz - az) / L * sg, nz = (bx - ax) / L * sg;
        const x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
        acc += PAS;
        const d = Math.hypot(x, z);
        if (d > R || (landAt(x, z)?.town ?? 0) < 0.3) continue;
        cand.push([d, x, z, Math.atan2(-nx, -nz)]); // la crosse tend la lanterne vers la chaussée
      }
      acc -= L;
    }
  }
  cand.sort((a, b) => a[0] - b[0]);
  const spots = cand.slice(0, MAX);
  if (!spots.length) return null;
  const scene = ctx.scene;

  // ---------- mâts
  const fut = new THREE.CylinderGeometry(0.05, 0.085, HAUT, 6, 1, true); fut.translate(0, HAUT / 2, 0);
  const crosse = new THREE.BoxGeometry(0.05, 0.05, 0.75); crosse.translate(0, HAUT - 0.05, -0.36);
  const chapeau = new THREE.ConeGeometry(0.26, 0.16, 6); chapeau.translate(0, HAUT - 0.08, -0.72);
  const pole = new THREE.InstancedMesh(mat([fut, crosse, chapeau]), new THREE.MeshLambertMaterial({ color: 0x1c2126 }), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
  // ---------- flaques de lumière
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g2 = c.getContext('2d'), gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,196,120,1)'); gr.addColorStop(0.45, 'rgba(255,170,90,0.42)'); gr.addColorStop(1, 'rgba(255,150,70,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.PlaneGeometry(13, 13); disc.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false });
  const pools = new THREE.InstancedMesh(disc, poolMat, spots.length);
  const pos = new Float32Array(spots.length * 3), ph = new Float32Array(spots.length);
  spots.forEach(([, x, z, yaw], i) => {
    const y = H(x, z);
    m4.compose(v.set(x, y - 0.15, z), q.setFromAxisAngle(Y, yaw), s1); pole.setMatrixAt(i, m4);
    const lx = x - Math.sin(yaw) * 0.72, lz = z - Math.cos(yaw) * 0.72;
    m4.compose(v.set(lx, Math.max(y, H(lx, lz)) + 0.16, lz), q.identity(), s1); pools.setMatrixAt(i, m4);
    pos.set([lx, y + HAUT - 0.3, lz], i * 3); ph[i] = hash(i, 5);
  });
  pole.name = 'lampes-bourg'; pools.name = 'lampes-bourg-flaques'; pools.renderOrder = 2;
  for (const im of [pole, pools]) { im.frustumCulled = false; scene.add(im); }
  lodInstances(pole, { maxD: 240 });
  lodInstances(pools, { maxD: 220 });
  // ---------- halos (points)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  g.computeBoundingSphere();
  const U = { uNight: { value: 0 }, uPx: { value: 700 } };
  const halo = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPh; uniform float uNight, uPx; varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        gl_PointSize = clamp(uPx * 1.5 / d, 2.2, 46.0);
        vA = uNight * (0.85 + 0.15 * aPh) * (1.0 - smoothstep(4500.0, 7000.0, d));
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, r);
        gl_FragColor = vec4(vec3(1.0, 0.74, 0.42) * (a * a * 0.9 + smoothstep(0.3, 0.0, r) * 1.8) * vA, 1.0);
      }`,
  }));
  halo.name = 'lampes-bourg-halos'; halo.renderOrder = 3;
  scene.add(halo);
  ctx.updatables.push(() => {
    const k = Math.min(1, Math.max(0, ((ctx.env?.night ?? 0) - 0.2) * 3));
    U.uNight.value = k; halo.visible = pools.visible = k > 0.01;
    poolMat.opacity = k * 0.5;
    U.uPx.value = window.innerHeight * 0.9;
  });
  ctx.lampesBourg = { n: spots.length };
  return pole;
}
