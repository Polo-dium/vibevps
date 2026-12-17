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
// GROSSES EXPLOSIONS (roquette, mortier, fût, frappe, singe — demande de
// Polo du 17/12/2026) : le mur est ÉVENTRÉ. Dans le trou on voit la pièce
// derrière (plancher, plafond, mur du fond, tranche de la dalle cassée :
// un rayon lancé dans une boîte, toujours sans triangle), les bandeaux et
// corniches en volume sont coupés (`cutPatch` sur le décor cuit d'arena.js)
// et leur morceau tombe, de gros blocs restent au pied du mur jusqu'à la
// manche suivante, un nuage de poussière s'étale, le néon voisin saute.
//
// Synchronisé sans message de plus : chaque client creuse le même cratère à
// partir des explosions qu'il reçoit déjà (`boom`, roquettes `rkt` / tir
// local à l'arrivée), toutes calées sur les mêmes points.

const OX = ARENA.OFFSET;
const FX = ARENA.W / 2 + 5, FZ = ARENA.D / 2 + 5; // plans des façades (arena.js : FACADE_GAP)
const FLOOR_M = 3;
const MAX = 12;
// [rayon du cratère, portée (distance explosion → façade), mur éventré]
const KIND = {
  r: [2.4, 3.0, 1], m: [2.0, 2.6, 1], b: [1.9, 2.5, 1], k: [2.2, 2.8, 1], q: [1.7, 2.3, 1],
  f: [1.1, 1.9, 0], x: [1.15, 1.9, 0], z: [1.2, 2.0, 0],
};
const CUT = 0.6; // part du rayon où le mur (et ce qui en sort) est arraché

// uniformes PARTAGÉS par les matériaux des façades et du décor cuit
// (arena.js) — repère de l'arène (le groupe est seul décalé de 20 km)
export const CRATERES = {
  cratL: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, -100, 0, 0.01)) },
  cratN: { value: 0 },
  cratT: { value: new Float32Array(MAX).fill(-1e3) }, // naissance (s)
  cratH: { value: new Float32Array(MAX) }, // 1 = façade en x, 2 = en z ; + 10 = éventré
  cratNow: { value: 0 },
};

// bord déchiré commun (le décor coupé suit le même contour que le trou)
const EDGE_GLSL = /* glsl */ `
float cratEdge(float th, float hh) {
  return ${CUT.toFixed(2)} + 0.05 * sin(3.0 * th + hh * 6.28) + 0.045 * sin(7.0 * th + hh * 17.0)
    + 0.03 * sin(13.0 * th + hh * 3.0) + 0.02 * sin(29.0 * th + hh * 11.0);
}
float cratSeed(vec3 c) { return fract(dot(floor(c * 10.0), vec3(0.0131, 0.0571, 0.0173)) * 7.3); }
`;

const GLSL = /* glsl */ `
vec3 cratGlow = vec3(0.0);
{
  float cr = 1e3; vec3 cC = vec3(0.0); float cAge = 1e3; float cH = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= cratN) break;
    vec4 c = cratL[i];
    float d = distance(vCrat, c.xyz) / c.w;
    if (d < cr) { cr = d; cC = c.xyz; cAge = cratNow - cratT[i]; cH = cratH[i]; }
  }
  if (cr < 1.25 && cAge < 1e3) {
    bool heavy = cH > 9.5;
    float ax = heavy ? cH - 10.0 : cH;
    vec3 dv = vCrat - cC;
    float s = dv.x + dv.z; // le long du mur (façades parallèles aux axes)
    float th = atan(dv.y, s);
    float hh = cratSeed(cC);
    vec2 sp = vec2(s, dv.y) * 5.0;
    float grain = fract(sin(dot(floor(sp), vec2(12.99, 78.23))) * 43758.55);
    // éventré : trou plus large, bord de briques plus mince
    float edge = cratEdge(th, hh) * (heavy ? 1.22 : 1.0) + 0.03 * (fract(sin(dot(floor(sp * 3.0), vec2(12.99, 78.23))) * 43758.55) - 0.5);
    vec2 fw = fract(vMapUv);
    bool win = vMapUv.x > -0.05 && fw.x > 0.24 && fw.x < 0.76 && fw.y > 0.25 && fw.y < 0.91;
    vec3 base = diffuseColor.rgb;
    float soot = smoothstep(1.2, edge + 0.04, cr) * (0.62 + 0.38 * grain);
    diffuseColor.rgb *= 1.0 - 0.8 * soot;
    facadeWinLight *= 1.0 - smoothstep(1.0, 0.7, cr);
    if (cr < edge) {
      facadeWinLight = vec3(0.0);
      float k = cr / edge; // 0 au centre, 1 au bord déchiré
      float hole = heavy ? 0.74 + 0.06 * sin(9.0 * th + hh * 5.0) : 0.27;
      if (heavy && k < hole) {
        // LA PIÈCE DERRIÈRE : rayon de vue lancé dans une boîte (étage
        // courant, 4 m de fond), plancher, plafond, mur du fond
        vec3 vd = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
        vec3 inw = ax < 1.5 ? vec3(sign(cC.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(cC.z));
        float dn = max(dot(vd, inw), 0.06);
        float yF = floor(vCrat.y / ${FLOOR_M.toFixed(1)}) * ${FLOOR_M.toFixed(1)};
        float t = 4.0 / dn; float hit = 0.0;
        if (vd.y < -1e-3) { float tf = (yF - vCrat.y) / vd.y; if (tf < t) { t = tf; hit = 1.0; } }
        if (vd.y > 1e-3) { float tc = (yF + 2.72 - vCrat.y) / vd.y; if (tc < t) { t = tc; hit = 2.0; } }
        vec3 q = vCrat + vd * t;
        vec3 room;
        if (hit == 1.0) {
          // plancher : lames de parquet sous les gravats
          float lame = step(0.5, fract((q.x + q.z) * 1.6));
          room = mix(vec3(0.17, 0.11, 0.07), vec3(0.22, 0.15, 0.09), lame);
          float grav = fract(sin(dot(floor(q.xz * 4.0), vec2(12.9, 78.2))) * 43758.5);
          room = mix(room, vec3(0.34, 0.31, 0.27), step(0.62, grav) * exp(-t * 0.25));
        } else if (hit == 2.0) {
          room = vec3(0.11, 0.105, 0.1); // plafond
        } else {
          // mur du fond : papier peint sombre, une porte noire
          float lc = q.x + q.z;
          room = vec3(0.24, 0.19, 0.15) * (0.92 + 0.08 * step(0.5, fract(lc * 2.5)));
          room *= 1.0 - 0.85 * step(abs(fract(lc * 0.21 + hh) - 0.5), 0.09) * step(q.y - yF, 2.1);
        }
        // une ampoule tient encore au plafond, au milieu de la pièce (lumière
        // chaude qui baisse avec la profondeur ; la lumière de la place
        // n'entre presque pas : la pièce est éclairée par l'émissif)
        vec3 lamp = cC + inw * 2.2; lamp.y = yF + 2.4;
        float lit = 0.22 + 1.15 / (1.0 + dot(q - lamp, q - lamp) * 0.45);
        room *= lit * exp(-t * 0.2);
        // tranche de la dalle de l'étage du dessus, cassée au milieu du trou
        float fy = vCrat.y - yF;
        if (fy > 2.72 && k > 0.32 + 0.12 * grain) {
          room = mix(vec3(0.42, 0.41, 0.39), vec3(0.2, 0.12, 0.08), step(0.82, fract(s * 3.3)));
        }
        diffuseColor.rgb = room * 0.5;
        // lueur des petits feux dans la pièce (puis plus rien)
        float fire = exp(-cAge * 0.12) * (0.6 + 0.4 * sin(cratNow * 9.0 + q.x * 3.0)) * step(hit, 1.5) * step(0.5, hit);
        cratGlow = room * vec3(1.0, 0.86, 0.66) * 0.3 + vec3(1.0, 0.42, 0.12) * fire * 0.35 * exp(-t * 0.4);
      } else if (win) {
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
        col *= mix(0.3, 1.0, smoothstep(hole - 0.17, 0.8, k)) * (1.0 - 0.35 * grain * (1.0 - k));
        // trou au centre : le mur est percé, on voit le noir de la pièce
        if (!heavy) col = mix(vec3(0.012), col, smoothstep(0.2, 0.34, k + 0.05 * sin(7.0 * th + hh * 9.0)));
        // bord de l'enduit arraché : une lèvre plus claire, cassée
        float lip = smoothstep(0.86, 0.97, k) * (0.6 + 0.4 * grain);
        diffuseColor.rgb = mix(col, base * 1.15 + 0.04, lip);
      }
      // braises au fond du trou les premières secondes (lisible la nuit)
      float hot = exp(-cAge * 0.45) * smoothstep(heavy ? 0.9 : 0.42, 0.12, k) * (0.55 + 0.45 * grain);
      cratGlow += vec3(1.0, 0.36, 0.08) * hot * 1.6;
    }
  }
}
`;

const DECL = `\nvarying vec3 vCrat;\nuniform vec4 cratL[${MAX}];\nuniform float cratT[${MAX}];\nuniform float cratH[${MAX}];\nuniform int cratN;\nuniform float cratNow;\n`;

// à chaîner APRÈS facadeShaderPatch (il lit facadeWinLight)
export function craterPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + DECL + EDGE_GLSL)
    .replace('#include <emissivemap_fragment>', GLSL + '\n#include <emissivemap_fragment>')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\ntotalEmissiveRadiance += cratGlow;');
}

// Décor cuit de l'arène (bandeaux, corniches, lucarnes…) : ce qui sort du
// mur dans le trou d'une façade éventrée disparaît (le morceau tombe, voir
// `bandeaux`). Seulement au-dessus de 2,5 m (le trottoir n'est jamais percé)
// et à moins de 1,2 m du plan de la façade.
export function cutPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + DECL + EDGE_GLSL)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vCrat.y > 2.5) {
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= cratN) break;
    if (cratH[i] < 9.5) continue;
    vec4 c = cratL[i];
    bool onX = cratH[i] < 11.5;
    float perp = onX ? abs(vCrat.x - c.x) : abs(vCrat.z - c.z);
    if (perp > 1.2) continue;
    vec2 dp = vec2(onX ? vCrat.z - c.z : vCrat.x - c.x, vCrat.y - c.y);
    if (length(dp) < c.w * cratEdge(atan(dp.y, dp.x), cratSeed(c.xyz)) * 1.22) discard;
  }
}`);
}

export function createFacadeDegats(ctx, { net, audio }) {
  let tete = 0, mode = null, st = null;
  const pending = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
  // ÉCLATS : petits morceaux d'enduit et de brique (UN InstancedMesh recyclé,
  // 6 à 9 s) ; BLOCS : gros morceaux de mur et tronçons de bandeau / corniche
  // (un 2e InstancedMesh de cubes unités étirés, couchés au pied du mur
  // jusqu'à la manche suivante) ; POUSSIÈRE : UN nuage de points.
  const N = 64, NB = 48, ND = 160;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  let mesh = null, blocs = null, poussiere = null;
  const mk = () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), sc: new THREE.Vector3(1, 1, 1), vie: 0, pose: false });
  const eclats = Array.from({ length: N }, mk);
  const gros = Array.from({ length: NB }, mk);
  const grains = Array.from({ length: ND }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), age: 0, vie: 0, a: 0 }));
  let prochain = 0, prochainB = 0, prochainD = 0;
  function maillage() {
    if (mesh || !ctx.arenaGroup) return mesh;
    mesh = new THREE.InstancedMesh(unit, mat, N);
    mesh.name = 'eclats-facades';
    blocs = new THREE.InstancedMesh(unit, mat, NB);
    blocs.name = 'blocs-facades';
    for (const im of [mesh, blocs]) {
      im.frustumCulled = false;
      im.castShadow = false;
      for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, _m.makeTranslation(0, -50, 0)); im.setColorAt(i, _c.set(0xcabca4)); }
      ctx.arenaGroup.add(im);
    }
    // poussière : points doux, alpha par sommet (couleur à 4 composantes)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3).fill(-50), 3));
    pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ND * 4), 4));
    poussiere = new THREE.Points(pg, new THREE.PointsMaterial({
      size: 2.0, map: tex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
    }));
    poussiere.name = 'poussiere-facades';
    poussiere.frustumCulled = false;
    poussiere.renderOrder = 3;
    ctx.arenaGroup.add(poussiere);
    return mesh;
  }

  function effacer() {
    CRATERES.cratN.value = 0;
    tete = 0;
    for (const e of eclats) { e.vie = 0; e.p.set(0, -50, 0); }
    for (const e of gros) { e.vie = 0; e.pose = false; e.p.set(0, -50, 0); }
    for (const d of grains) d.vie = 0;
    if (mesh) {
      for (let i = 0; i < N; i++) mesh.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
      for (let i = 0; i < NB; i++) blocs.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
      mesh.instanceMatrix.needsUpdate = blocs.instanceMatrix.needsUpdate = true;
    }
  }

  const rnd = (a, b) => a + Math.random() * (b - a);
  // un gros morceau (taille sx × sy × sz dans le repère du mur : x le long,
  // z hors du mur) part de p avec la vitesse v
  function bloc(p, sx, sy, sz, alongX, v, col, spin = 4) {
    const e = gros[prochainB++ % NB];
    e.p.copy(p); e.v.copy(v);
    e.sc.set(alongX ? sx : sz, sy, alongX ? sz : sx);
    e.r.set(0, 0, 0);
    e.w.set(rnd(-spin, spin), rnd(-spin, spin) * 0.3, rnd(-spin, spin));
    e.vie = 1; e.pose = false;
    blocs.setColorAt((prochainB - 1) % NB, _c.set(col).multiplyScalar(rnd(0.82, 1.05)));
    blocs.instanceColor.needsUpdate = true;
  }
  function nuage(c, nx, nz, R, n) {
    for (let j = 0; j < n; j++) {
      const d = grains[prochainD++ % ND];
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.7;
      d.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.4, Math.max(0.3, c.y + Math.sin(a) * r), c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.4);
      const f = rnd(0.4, 2.6);
      d.v.set(nx * f + rnd(-0.6, 0.6), rnd(-0.3, 0.9), nz * f + rnd(-0.6, 0.6));
      d.age = 0; d.vie = rnd(3.5, 6.5); d.a = rnd(0.25, 0.45);
    }
  }

  // explosion en p (repère de l'arène) : cratère si une façade est assez près
  function impact(p, k) {
    const K = KIND[k];
    if (!K || !ctx.inHiFi) return;
    const dx = FX - Math.abs(p.x), dz = FZ - Math.abs(p.z);
    const d = Math.min(dx, dz);
    if (d > K[1] || d < -3) return;
    const onX = dx < dz;
    const c = onX ? new THREE.Vector3(Math.sign(p.x) * FX, p.y, p.z) : new THREE.Vector3(p.x, p.y, Math.sign(p.z) * FZ);
    const heavy = K[2] === 1;
    c.y = Math.max(heavy ? 1.3 : 0.7, Math.min(30, p.y));
    const R = K[0] * (1 - 0.45 * Math.max(0, d) / K[1]);
    const slot = tete % MAX;
    CRATERES.cratL.value[slot].set(c.x, c.y, c.z, R);
    CRATERES.cratT.value[slot] = performance.now() / 1000;
    CRATERES.cratH.value[slot] = (onX ? 1 : 2) + (heavy ? 10 : 0);
    tete++;
    CRATERES.cratN.value = Math.min(MAX, tete);
    if (!maillage()) return;
    // normale vers la place
    const nx = onX ? -Math.sign(p.x) : 0, nz = onX ? 0 : -Math.sign(p.z);
    // éclats projetés hors du mur, puis qui tombent
    const n = Math.round(8 + R * (heavy ? 9 : 6));
    for (let j = 0; j < n; j++) {
      const e = eclats[prochain++ % N];
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.6;
      e.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.1, c.y + Math.sin(a) * r, c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.1);
      const f = 2 + Math.random() * 4.5;
      e.v.set(nx * f + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 3, nz * f + (Math.random() - 0.5) * 2.4);
      e.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      const sz = 0.06 + Math.random() * Math.random() * 0.22;
      e.sc.set(sz, sz * 0.55, sz * 0.8);
      e.vie = 6 + Math.random() * 3;
      mesh.setColorAt((prochain - 1) % N, _c.set(Math.random() < 0.55 ? 0xcabca4 : 0x7e3a24).multiplyScalar(0.8 + Math.random() * 0.3));
    }
    mesh.instanceColor.needsUpdate = true;
    nuage(c, nx, nz, R, heavy ? 30 : 8);
    if (!heavy) return;

    // MUR ÉVENTRÉ : la façade la plus proche (teinte de la pierre, hauteur)
    const run = (ctx.arenaRuns ?? []).find((rn) => onX
      ? Math.abs(rn.nx) > 0.5 && Math.abs(rn.ax - c.x) < 0.5 && c.z >= Math.min(rn.az, rn.bz) - 0.5 && c.z <= Math.max(rn.az, rn.bz) + 0.5
      : Math.abs(rn.nz) > 0.5 && Math.abs(rn.az - c.z) < 0.5 && c.x >= Math.min(rn.ax, rn.bx) - 0.5 && c.x <= Math.max(rn.ax, rn.bx) + 0.5);
    const stone = run?.stone ?? 0xc9b9a0;
    // gros blocs de maçonnerie (enduit dessus, brique dedans)
    const nb = 4 + Math.floor(R * 1.6);
    for (let j = 0; j < nb; j++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.55;
      const q = new THREE.Vector3(c.x + (onX ? 0 : Math.cos(a) * r) + nx * 0.3, c.y + Math.sin(a) * r * 0.8, c.z + (onX ? Math.cos(a) * r : 0) + nz * 0.3);
      const f = rnd(1.2, 4.2);
      bloc(q, rnd(0.25, 0.75), rnd(0.18, 0.5), rnd(0.2, 0.45), !onX,
        new THREE.Vector3(nx * f + rnd(-1, 1), rnd(0.5, 2.5), nz * f + rnd(-1, 1)),
        Math.random() < 0.5 ? stone : 0x86432a);
    }
    // bandeaux et corniches coupés par le trou (même calage qu'arena.js) :
    // le tronçon arraché tombe, d'un ou deux morceaux
    if (run) {
      const h = run.h, rc = R * CUT * 1.22;
      const bands = [[FLOOR_M + 0.02, 0.2, 0.3], [h - FLOOR_M, 0.16, 0.28], [h - 0.3, 0.2, 0.4], [h + 0.05, 0.42, 0.75]];
      for (const [y, hh, out] of bands) {
        const dy = y - c.y;
        if (Math.abs(dy) >= rc * 0.92) continue;
        const L = 2 * Math.sqrt(rc * rc - dy * dy);
        const parts = L > 1.6 ? 2 : 1;
        for (let j = 0; j < parts; j++) {
          const o = (j - (parts - 1) / 2) * L / parts;
          const q = new THREE.Vector3(c.x + nx * out / 2 + (onX ? 0 : o), y, c.z + nz * out / 2 + (onX ? o : 0));
          const f = rnd(0.6, 2.2);
          bloc(q, L / parts * 0.96, hh, out, !onX, new THREE.Vector3(nx * f, rnd(0, 1.2), nz * f), stone, 2.5);
        }
      }
    }
    // le néon de façade voisin saute (arenaNeon.js)
    ctx.neonBreakNear?.(new THREE.Vector3(c.x + OX, c.y, c.z), R * 1.1);
    const cam = ctx.camera?.position;
    const dist = cam ? Math.hypot(cam.x - (c.x + OX), cam.y - c.y, cam.z - c.z) : 0;
    if (dist < 90) audio?.rubble?.(0.8, dist);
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
      const g0 = 0.05 + e.sc.y * 0.5;
      if (e.p.y > g0 || e.v.y > 0) {
        e.v.y -= 9.8 * dt;
        e.p.addScaledVector(e.v, dt);
        e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt;
        if (e.p.y < g0) { // rebond mou sur la dalle
          e.p.y = g0;
          e.v.set(e.v.x * 0.35, -e.v.y * 0.25, e.v.z * 0.35);
          e.w.multiplyScalar(0.4);
          if (Math.abs(e.v.y) < 0.4) e.v.y = 0;
        }
      }
      const fin = e.vie <= 0 ? 0 : Math.min(1, e.vie / 0.6);
      if (fin) mesh.setMatrixAt(i, _m.compose(e.p, _q.setFromEuler(e.r), _s.copy(e.sc).multiplyScalar(fin)));
      else mesh.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
    }
    if (bouge) mesh.instanceMatrix.needsUpdate = true;
    // gros blocs : chute, un rebond, puis couchés à plat (jusqu'à la manche suivante)
    let bougeB = false;
    for (let i = 0; i < NB; i++) {
      const e = gros[i];
      if (!e.vie || e.pose) continue;
      bougeB = true;
      e.v.y -= 9.8 * dt;
      e.p.addScaledVector(e.v, dt);
      e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt;
      // jamais dans le mur : côté place du plan de la façade
      if (Math.abs(e.p.x) > FX - 0.3 && Math.abs(e.p.z) < FZ) e.p.x = Math.sign(e.p.x) * (FX - 0.3);
      if (Math.abs(e.p.z) > FZ - 0.3 && Math.abs(e.p.x) < FX) e.p.z = Math.sign(e.p.z) * (FZ - 0.3);
      const half = Math.min(e.sc.x, e.sc.y, e.sc.z) * 0.5;
      if (e.p.y < 0.05 + half && e.v.y < 0) {
        if (e.v.y < -3) { // rebond
          e.p.y = 0.05 + half;
          e.v.set(e.v.x * 0.45, -e.v.y * 0.22, e.v.z * 0.45);
          e.w.multiplyScalar(0.5);
        } else { // couché à plat, un peu de travers
          e.r.x = Math.round(e.r.x / Math.PI) * Math.PI + rnd(-0.09, 0.09);
          e.r.z = Math.round(e.r.z / Math.PI) * Math.PI + rnd(-0.09, 0.09);
          e.p.y = 0.05 + e.sc.y * 0.42;
          e.pose = true;
        }
      }
      blocs.setMatrixAt(i, _m.compose(e.p, _q.setFromEuler(e.r), e.sc));
    }
    if (bougeB) blocs.instanceMatrix.needsUpdate = true;
    // poussière : s'étale, retombe lentement, s'efface
    let bougeD = false;
    const pos = poussiere.geometry.attributes.position, col = poussiere.geometry.attributes.color;
    for (let i = 0; i < ND; i++) {
      const d = grains[i];
      if (d.vie <= 0) { if (col.getW(i) > 0) { col.setW(i, 0); bougeD = true; } continue; }
      d.age += dt;
      bougeD = true;
      if (d.age >= d.vie) { d.vie = 0; col.setW(i, 0); continue; }
      d.v.multiplyScalar(Math.exp(-dt * 0.9));
      d.v.y -= 0.12 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.4) d.p.y = 0.4;
      pos.setXYZ(i, d.p.x, d.p.y, d.p.z);
      const t = d.age / d.vie;
      col.setXYZW(i, 0.2, 0.19, 0.17, d.a * Math.min(1, d.age * 6) * (1 - t) * (1 - t));
    }
    if (bougeD) { pos.needsUpdate = true; col.needsUpdate = true; }
  });

  return { impact, effacer, get n() { return CRATERES.cratN.value; }, get blocs() { return gros.filter((e) => e.vie).length; } };
}
