import * as THREE from 'three';
import { ARENA } from '../../../shared/arena-layout.js';

// FAÇADES ABÎMÉES DE L'ARÈNE (17/12/2026, demande de Polo : « des
// démolitions mais moindres sur les bâtiments qui entourent l'arène »).
// Pas de fracture ici : une explosion contre un immeuble laisse un CRATÈRE
// dessiné par le shader des façades (aucun triangle, aucune décalque) —
// enduit arraché à bord déchiqueté, briques à nu qui s'enfoncent vers un
// trou sombre au centre, auréole de suie autour. Sur une FENÊTRE, jamais de
// briques (Polo : « qu'on ne voie pas des briques à la place de la
// fenêtre ») : la vitre est soufflée, il reste une profondeur noire et
// quelques éclats sur le bord, la lumière de la pièce s'éteint.
// Des éclats d'enduit et de brique tombent au pied du mur (UN InstancedMesh
// recyclé, chute balistique simple). 12 cratères au plus (les plus anciens
// s'effacent), tout disparaît à la manche suivante.
//
// Synchronisé sans message de plus : chaque client creuse le même cratère à
// partir des explosions qu'il reçoit déjà (`boom`, roquettes `rkt` / tir
// local à l'arrivée), toutes calées sur les mêmes points.

const OX = ARENA.OFFSET;
const FX = ARENA.W / 2 + 5, FZ = ARENA.D / 2 + 5; // plans des façades (arena.js : FACADE_GAP)
const MAX = 12;
// rayon du cratère et portée (distance explosion → façade) selon l'explosion
const KIND = { r: [2.1, 2.9], k: [1.5, 2.4], f: [1.1, 1.9], x: [1.15, 1.9], b: [1.45, 2.3], m: [1.35, 2.3], q: [0.9, 1.6], z: [1.2, 2.0] };

// uniformes PARTAGÉS par le matériau des façades (arena.js) — repère de
// l'arène (position objet des murs : le groupe est seul décalé de 20 km)
export const CRATERES = {
  cratL: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, -100, 0, 0.01)) },
  cratN: { value: 0 },
  cratT: { value: new Float32Array(MAX).fill(-1e3) }, // naissance (s)
  cratNow: { value: 0 },
};

const GLSL = /* glsl */ `
vec3 cratGlow = vec3(0.0);
{
  float cr = 1e3; vec3 cC = vec3(0.0); float cAge = 1e3;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= cratN) break;
    vec4 c = cratL[i];
    float d = distance(vCrat, c.xyz) / c.w;
    if (d < cr) { cr = d; cC = c.xyz; cAge = cratNow - cratT[i]; }
  }
  if (cr < 1.25 && cAge < 1e3) {
    vec3 dv = vCrat - cC;
    float s = dv.x + dv.z; // le long du mur (façades parallèles aux axes)
    float th = atan(dv.y, s);
    float hh = fract(dot(floor(cC * 10.0), vec3(0.0131, 0.0571, 0.0173)) * 7.3);
    float edge = 0.6 + 0.05 * sin(3.0 * th + hh * 6.28) + 0.045 * sin(7.0 * th + hh * 17.0) + 0.03 * sin(13.0 * th + hh * 3.0) + 0.02 * sin(29.0 * th + hh * 11.0);
    vec2 sp = vec2(s, dv.y) * 5.0;
    float grain = fract(sin(dot(floor(sp), vec2(12.99, 78.23))) * 43758.55);
    edge += 0.05 * (grain - 0.5); // éclats d'enduit : bord cassé par plaques
    vec2 fw = fract(vMapUv);
    bool win = vMapUv.x > -0.05 && fw.x > 0.24 && fw.x < 0.76 && fw.y > 0.25 && fw.y < 0.91;
    // suie : auréole irrégulière autour de l'impact

    vec3 base = diffuseColor.rgb;
    float soot = smoothstep(1.2, edge + 0.04, cr) * (0.62 + 0.38 * grain);
    diffuseColor.rgb *= 1.0 - 0.8 * soot;
    facadeWinLight *= 1.0 - smoothstep(1.0, 0.7, cr);
    if (cr < edge) {
      facadeWinLight = vec3(0.0);
      float k = cr / edge; // 0 au centre, 1 au bord déchiré
      if (win) {
        // vitre soufflée : profondeur noire, éclats de verre accrochés au bord
        float shard = step(0.62, fract(th * 2.6 + hh * 5.0)) * smoothstep(0.78, 1.0, k);
        diffuseColor.rgb = mix(vec3(0.010, 0.010, 0.012), vec3(0.11, 0.12, 0.13), shard);
      } else {
        // briques à nu (22 × 7,5 cm, rangs décalés), plus sombres vers le fond
        vec2 bp = vec2(s / 0.23, vCrat.y / 0.077);
        bp.x += 0.5 * mod(floor(bp.y), 2.0);
        vec2 bf = fract(bp);
        float joint = max(step(bf.x, 0.07), step(bf.y, 0.15));
        float hb = fract(sin(dot(floor(bp), vec2(41.3, 17.7))) * 24634.63);
        vec3 brick = mix(vec3(0.50, 0.21, 0.12), vec3(0.68, 0.33, 0.19), hb);
        vec3 col = mix(brick, vec3(0.36, 0.34, 0.31), joint);
        // les briques s'enfoncent : plus sombres vers le trou, un peu de suie
        col *= mix(0.3, 1.0, smoothstep(0.1, 0.8, k)) * (1.0 - 0.35 * grain * (1.0 - k));
        // trou au centre : le mur est percé, on voit le noir de la pièce
        col = mix(vec3(0.012), col, smoothstep(0.2, 0.34, k + 0.05 * sin(7.0 * th + hh * 9.0)));
        // bord de l'enduit arraché : une lèvre plus claire, cassée
        float lip = smoothstep(0.86, 0.97, k) * (0.6 + 0.4 * grain);
        diffuseColor.rgb = mix(col, base * 1.15 + 0.04, lip);
        // braises au fond du trou les premières secondes (lisible la nuit)
        float hot = exp(-cAge * 0.45) * smoothstep(0.42, 0.12, k) * (0.55 + 0.45 * grain);
        cratGlow = vec3(1.0, 0.36, 0.08) * hot * 1.6;
      }
    }
  }
}
`;

// à chaîner APRÈS facadeShaderPatch (il lit facadeWinLight)
export function craterPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vCrat;\nuniform vec4 cratL[${MAX}];\nuniform float cratT[${MAX}];\nuniform int cratN;\nuniform float cratNow;`)
    .replace('#include <emissivemap_fragment>', GLSL + '\n#include <emissivemap_fragment>')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\ntotalEmissiveRadiance += cratGlow;');
}

export function createFacadeDegats(ctx, { net }) {
  let tete = 0, mode = null, st = null;
  const pending = [];
  // éclats : UN InstancedMesh recyclé (enduit et brique)
  const N = 64;
  const geo = new THREE.BoxGeometry(1, 0.55, 0.8);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  let mesh = null;
  const eclats = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0.1, vie: 0 }));
  let prochain = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
  function maillage() {
    if (mesh || !ctx.arenaGroup) return mesh;
    mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.name = 'eclats-facades';
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    for (let i = 0; i < N; i++) { mesh.setMatrixAt(i, _m.makeTranslation(0, -50, 0)); mesh.setColorAt(i, _c.set(0xcabca4)); }
    ctx.arenaGroup.add(mesh);
    return mesh;
  }

  function effacer() {
    CRATERES.cratN.value = 0;
    tete = 0;
    for (const e of eclats) { e.vie = 0; e.p.set(0, -50, 0); }
  }

  // explosion en p (repère de l'arène) : cratère si une façade est assez près
  function impact(p, k) {
    const K = KIND[k];
    if (!K || !ctx.inHiFi) return;
    const dx = FX - Math.abs(p.x), dz = FZ - Math.abs(p.z);
    const d = Math.min(dx, dz);
    if (d > K[1] || d < -3) return;
    const c = dx < dz ? new THREE.Vector3(Math.sign(p.x) * FX, p.y, p.z) : new THREE.Vector3(p.x, p.y, Math.sign(p.z) * FZ);
    c.y = Math.max(0.7, Math.min(30, p.y));
    const R = K[0] * (1 - 0.45 * Math.max(0, d) / K[1]);
    const v = CRATERES.cratL.value[tete % MAX];
    v.set(c.x, c.y, c.z, R);
    CRATERES.cratT.value[tete % MAX] = performance.now() / 1000;
    tete++;
    CRATERES.cratN.value = Math.min(MAX, tete);
    // éclats projetés hors du mur, puis qui tombent
    if (!maillage()) return;
    const nx = dx < dz ? -Math.sign(p.x) : 0, nz = dx < dz ? 0 : -Math.sign(p.z);
    const n = Math.round(8 + R * 6);
    for (let j = 0; j < n; j++) {
      const e = eclats[prochain++ % N];
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.6;
      e.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.1, c.y + Math.sin(a) * r, c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.1);
      const f = 2 + Math.random() * 4.5;
      e.v.set(nx * f + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 3, nz * f + (Math.random() - 0.5) * 2.4);
      e.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      e.s = 0.06 + Math.random() * Math.random() * 0.22;
      e.vie = 6 + Math.random() * 3;
      mesh.setColorAt((prochain - 1) % N, _c.set(Math.random() < 0.55 ? 0xcabca4 : 0x7e3a24).multiplyScalar(0.8 + Math.random() * 0.3));
    }
    mesh.instanceColor.needsUpdate = true;
  }

  // ---------- réseau ----------
  net.on('arena', (m) => {
    const neuve = m.mode !== mode || (st === 'inter' && m.st === 'play');
    mode = m.mode; st = m.st;
    if (neuve) effacer();
  });
  net.on('boom', (m) => {
    if (!m.p || !KIND[m.k]) return;
    const p = new THREE.Vector3(m.p[0] - OX, m.p[1], m.p[2]);
    const delai = m.k === 'm' || m.k === 'q' ? m.in ?? 900 : 0;
    if (m.k === 'r') return; // (roquettes : à l'arrivée annoncée par `rkt`)
    pending.push({ at: performance.now() + delai, p, k: m.k });
  });
  net.on('rkt', (m) => {
    const a = new THREE.Vector3(m.a[0] - OX, m.a[1], m.a[2]), b = new THREE.Vector3(m.b[0] - OX, m.b[1], m.b[2]);
    pending.push({ at: performance.now() + Math.max(0, m.in ?? 0), p: b, k: 'r' });
    void a;
  });
  // ma roquette (le serveur ne me renvoie pas la mienne)
  const avant = ctx.onRocketFired;
  ctx.onRocketFired = (a, b) => {
    avant?.(a, b);
    const A = new THREE.Vector3(a[0] - OX, a[1], a[2]), B = new THREE.Vector3(b[0] - OX, b[1], b[2]);
    pending.push({ at: performance.now() + (A.distanceTo(B) / 55) * 1000, p: B, k: 'r' });
  };

  ctx.updatables.push((dt) => {
    if (!ctx.inHiFi) { if (CRATERES.cratN.value) effacer(); return; }
    const now = performance.now();
    CRATERES.cratNow.value = now / 1000;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (now < pending[i].at) continue;
      const e = pending.splice(i, 1)[0];
      impact(e.p, e.k);
    }
    if (!mesh) return;
    let bouge = false;
    for (let i = 0; i < N; i++) {
      const e = eclats[i];
      if (e.vie <= 0) continue;
      e.vie -= dt;
      bouge = true;
      if (e.p.y > 0.05 + e.s * 0.3 || e.v.y > 0) {
        e.v.y -= 9.8 * dt;
        e.p.addScaledVector(e.v, dt);
        e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt;
        if (e.p.y < 0.05 + e.s * 0.3) { // rebond mou sur la dalle
          e.p.y = 0.05 + e.s * 0.3;
          e.v.set(e.v.x * 0.35, -e.v.y * 0.25, e.v.z * 0.35);
          e.w.multiplyScalar(0.4);
          if (Math.abs(e.v.y) < 0.4) e.v.y = 0;
        }
      }
      const fin = e.vie <= 0 ? 0 : Math.min(1, e.vie / 0.6);
      mesh.setMatrixAt(i, _m.compose(fin ? e.p : _s.set(0, -50, 0), _q.setFromEuler(e.r), _s.clone().setScalar(e.s * fin || 0.001)));
    }
    if (bouge) mesh.instanceMatrix.needsUpdate = true;
  });

  return { impact, effacer, get n() { return CRATERES.cratN.value; } };
}
