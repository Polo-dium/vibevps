import { AIR_U } from '../render/air.js';
import * as THREE from 'three';
import { roadHalf } from './roadfit.js';

// NAPPE DE LUMIÈRE (13/12/2026) : vue de Fourvière ou de la Croix-Rousse, la
// nuit, Lyon est une nappe de lampadaires orange. Les vrais lampadaires
// (buildLamps) sont plafonnés à ~4 200 pour toute la ville et leurs halos ne
// font que 3 pixels pâles à 1 km : la ville restait bleu sombre. Ici, UN
// nuage de points le long de TOUTES les rues (un point tous les ~30 m, en
// quinconce, à hauteur de lanterne), allumé la nuit seulement, qui ne prend
// le relais qu'au-delà de ~150 m (en deçà, les vrais lampadaires et leurs
// flaques suffisent). Taille d'écran bornée (au moins ~1,6 px : un point
// lointain reste visible), teinte sodium, un peu de LED blanche sur les
// grands axes, les quais plus denses. Déterministe (hachage de position,
// aucun rand()), 1 draw call, rien de jour (invisible).
export function buildCityGlow(ctx, roads) {
  if (!roads?.length) return null;
  const pos = [], col = [];
  const H = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const water = ctx.waterMask;
  const B = (ctx.worldBound ?? 3000) - 8;
  const hash = (x, z) => ((Math.imul(Math.floor(x * 3.1), 73856093) ^ Math.imul(Math.floor(z * 2.7), 19349663)) >>> 0) / 4294967296;
  const sodium = [1.0, 0.62, 0.25], warm = [1.0, 0.78, 0.48], led = [0.82, 0.88, 1.0];
  for (const road of roads) {
    if (road.w < 4.5) continue;
    const big = road.w >= 7;
    const step = big ? 26 : 34;
    const off = roadHalf(road) + 1.2;
    let acc = step * 0.5, side = 1;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.01) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      let t = step - acc;
      for (; t < len; t += step) {
        const x = x1 + ux * t - uz * off * side, z = z1 + uz * t + ux * off * side;
        side = -side;
        if (Math.abs(x) > B || Math.abs(z) > B) continue;
        if (water?.isWater(x, z)) continue;
        pos.push(x, H(x, z) + 5.2, z);
        const h = hash(x, z);
        const c = big && h < 0.22 ? led : h < 0.7 ? sodium : warm;
        // intensité propre (lampes plus ou moins vives), grands axes plus forts
        const k = (big ? 1.0 : 0.72) * (0.75 + 0.5 * hash(z, x));
        col.push(c[0] * k, c[1] * k, c[2] * k);
      }
      acc = len - (t - step);
    }
  }
  const n = pos.length / 3;
  if (!n) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const U = {
    uNight: { value: 0 }, uNuit: AIR_U.uNuit, // (sous les nuages, vues d'avion : presque rien ne passe)
    uScale: { value: 1 },   // hauteur de l'image / 2 / tan(champ / 2) × définition
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 color;
      uniform float uNight, uScale, uNuit;
      varying vec3 vCol;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        // relais des vrais lampadaires : rien avant 120 m, plein à 220 m ;
        // perspective aérienne : s'éteint doucement vers 5 km
        float a = smoothstep(120.0, 220.0, d) * exp(-d / 5200.0) * uNight * uNuit;
        // globe + halo d'environ 2,2 m vus à distance, jamais sous 1,6 px
        float px = clamp(2.2 * uScale / max(d, 1.0), 1.6, 6.0);
        vA = a * min(1.0, px / 2.0);
        vCol = color;
        gl_PointSize = a > 0.003 ? px : 0.0;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float r = clamp(1.0 - dot(q, q) * 4.0, 0.0, 1.0);
        gl_FragColor = vec4(vCol * vA * (0.35 + 1.1 * r * r), 1.0);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'nappe-de-lumiere';
  points.frustumCulled = false;
  points.userData.noShadow = true;
  points.userData.noCull = true;
  points.visible = false;
  ctx.scene.add(points);
  const size = new THREE.Vector2();
  ctx.updatables.push(() => {
    const night = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.42) / 0.44));
    U.uNight.value = night;
    points.visible = night > 0.01 && !ctx.inHiFi && !ctx.inPocket?.(ctx.camera?.position.x ?? 0, ctx.camera?.position.z ?? 0);
    const cam = ctx.camera, r = ctx.renderer;
    if (points.visible && cam && r) {
      r.getDrawingBufferSize(size);
      U.uScale.value = size.y / 2 / Math.tan((cam.fov * Math.PI) / 360);
    }
  });
  ctx.cityGlowCount = n;
  return points;
}
