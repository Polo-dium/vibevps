// HORDE (mode zombies de l'arène) — au-delà d'un budget de corps « complets »
// (avatars Rocketbox à 3 draw calls + animation squelettique sur le
// processeur), les zombies les plus éloignés sont dessinés par une FOULE
// INSTANCIÉE : 3 InstancedMesh (3 silhouettes de zombies) pour toute la
// horde, quelle que soit sa taille.
//
// Géométrie : l'humain sculpté de human.js (pièces fusionnées, chaque
// sommet lié à son os par skinIndex). Le squelette n'existe pas ici : la
// démarche est calculée dans le vertex shader — rotations autour de l'axe x
// aux vrais pivots (hanches, épaules, coudes, tronc), angles tirés de la
// phase et de l'amplitude de chaque instance (attribut `aAnim`).
//
// Le zombie garde son groupe dans remotes.js (position, accessoires du type,
// cibles de tir, ombre de contact) : seul son MODÈLE est masqué
// (`remotes.setCrowd`), et son animation n'est plus calculée.
import * as THREE from 'three';
import { buildHumanCoarse } from './human.js';
import { detail } from '../render/detail.js';

// pivots du squelette de human.js (repère des pieds)
const PIV = `
  const vec3 HIP_L = vec3(-0.105, 0.86, 0.0), HIP_R = vec3(0.105, 0.86, 0.0);
  const vec3 SH_L = vec3(-0.255, 1.41, 0.0), SH_R = vec3(0.255, 1.41, 0.0);
  const vec3 ELB = vec3(0.0, -0.285, 0.006), WAIST = vec3(0.0, 0.86, 0.0);
`;
// Une rotation autour de x (convention de human.js : x > 0 = vers l'avant
// pour un membre qui pend, x < 0 = tronc penché en avant)
const FUNCS = `
  vec3 hdRot(vec3 p, vec3 c, float a) {
    vec3 q = p - c; float s = sin(a), k = cos(a);
    return c + vec3(q.x, q.y * k - q.z * s, q.y * s + q.z * k);
  }
  vec3 hdRotN(vec3 n, float a) {
    float s = sin(a), k = cos(a);
    return vec3(n.x, n.y * k - n.z * s, n.y * s + n.z * k);
  }
`;

// Silhouettes : vêtements délavés, peau vert-de-gris (pas de hasard : mêmes
// zombies chez tous)
const LOOKS = [
  { shirt: 0x5b4b3e, pants: 0x2f343b, skin: 0x8c9e78, hair: 0x2a2620, fem: false, veste: false, barbe: false },
  { shirt: 0x6a4248, pants: 0x3a3330, skin: 0x93a07c, hair: 0x3a2b20, fem: true, veste: false, jupe: false },
  { shirt: 0x3e4a52, pants: 0x2c2c30, skin: 0x7f9470, hair: 0x1f1d1a, fem: false, veste: true, barbe: true },
];

export function createHorde(ctx, { remotes, camera, budget }) {
  const MAX = 48;
  const meshes = LOOKS.map((look) => {
    const h = buildHumanCoarse(look);
    const geo = h.mesh.geometry.clone();
    const aAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    aAnim.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAnim', aAnim);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    mat.defines = { NO_SNOW: '' };
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 aAnim; // phase, amplitude, éclair de touche, course
          attribute vec4 skinIndex;
          varying float vHit;
          ${PIV}
          ${FUNCS}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float hdB = skinIndex.x, hdPh = aAnim.x, hdAmp = aAnim.y, hdRun = aAnim.w;
          float hdSwing = sin(hdPh) * hdAmp;
          // tronc voûté (plus bas en course), qui oscille un peu
          float hdLean = -0.22 - 0.22 * hdRun + 0.04 * sin(hdPh * 2.0);
          // bras : tendus devant (marcheur), griffes basses qui battent (coureur)
          float hdSide = hdB == 4.0 || hdB == 6.0 ? 1.0 : -1.0;
          float hdArm = mix(1.35 + 0.08 * sin(hdPh * 0.5 + hdSide), 0.55 + hdSide * hdSwing * 0.9, hdRun);
          float hdFore = mix(0.12, 0.55, hdRun);
          float hdLeg = (hdB == 2.0 ? 1.0 : -1.0) * hdSwing * 0.62;
          float hdAng = 0.0;
          if (hdB == 1.0) hdAng = hdLean;
          else if (hdB == 2.0 || hdB == 3.0) hdAng = hdLeg;
          else if (hdB == 4.0 || hdB == 5.0) hdAng = hdArm + hdLean;
          else if (hdB >= 6.0) hdAng = hdFore + hdArm + hdLean;
          objectNormal = hdRotN(objectNormal, hdAng);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          {
            vec3 sh = hdB == 4.0 || hdB == 6.0 ? SH_L : SH_R;
            if (hdB == 1.0) transformed = hdRot(transformed, WAIST, hdLean);
            else if (hdB == 2.0) transformed = hdRot(transformed, HIP_L, hdLeg);
            else if (hdB == 3.0) transformed = hdRot(transformed, HIP_R, hdLeg);
            else if (hdB >= 4.0) {
              if (hdB >= 6.0) transformed = hdRot(transformed, sh + ELB, hdFore);
              transformed = hdRot(transformed, sh, hdArm);
              transformed = hdRot(transformed, WAIST, hdLean);
            }
            transformed.y += abs(cos(hdPh)) * 0.035 * hdAmp; // rebond du pas
            vHit = aAnim.z;
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHit;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(vHit);');
    };
    mat.customProgramCacheKey = () => 'horde';
    const im = new THREE.InstancedMesh(geo, mat, MAX);
    im.count = 0;
    im.frustumCulled = false; // l'arène est petite, le tri se ferait sur 48 boîtes
    im.castShadow = false;
    im.receiveShadow = false;
    im.userData.noShadow = true;
    im.userData.scale = [h.mesh.scale.x, h.mesh.scale.y, h.mesh.scale.z];
    im.name = 'horde';
    ctx.scene.add(im);
    return im;
  });

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const lookOf = (id) => {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return h % LOOKS.length;
  };
  let lastRank = 0, crowd = new Set();
  const stats = { full: 0, crowd: 0 };

  function update(active, dt = 1 / 60) {
    const now = performance.now() / 1000;
    if (!active) {
      if (crowd.size) { for (const id of crowd) remotes.setCrowd(id, false); crowd.clear(); }
      for (const im of meshes) im.count = 0;
      return;
    }
    const zs = remotes.zombies(); // [{ id, r }]
    // CLASSEMENT 4×/s : les plus proches de la caméra (et le boss, toujours)
    // gardent leur corps complet ; marge de 3 m pour ne pas faire clignoter
    // la frontière
    if (now - lastRank > 0.25) {
      lastRank = now;
      const cp = camera.position;
      const list = zs.map(({ id, r }) => {
        const p = r.human.group.position;
        let d = Math.hypot(p.x - cp.x, p.z - cp.z);
        if (crowd.has(id)) d += 3;
        if (r.size?.[1] > 2) d = -1; // le boss
        // un mort reste où il est (son corps tombe à sa façon)
        if ((r.deadUntil ?? 0) > now) d = crowd.has(id) ? 1e9 : -1;
        return { id, d };
      }).sort((a, b) => a.d - b.d);
      const keep = budget();
      const next = new Set();
      list.forEach((z, i) => { if (i >= keep) next.add(z.id); });
      for (const id of crowd) if (!next.has(id)) remotes.setCrowd(id, false);
      for (const id of next) if (!crowd.has(id)) remotes.setCrowd(id, true);
      crowd = next;
    }
    for (const im of meshes) im.count = 0;
    let n = 0;
    for (const { id, r } of zs) {
      if (!crowd.has(id)) continue;
      const g = r.human.group;
      const im = meshes[lookOf(id)];
      if (im.count >= MAX) continue;
      const i = im.count++;
      const sc = im.userData.scale, sz = r.size ?? [1, 1, 1];
      const dead = (r.deadUntil ?? 0) > now;
      let ry = g.rotation.y, pitch = 0;
      _p.copy(dead && r.deadPos ? r.deadPos : g.position);
      if (dead) {
        // à la renverse en 0,5 s, puis il s'enfonce
        const k = Math.min(1, (now - r.deadAt) / 0.5);
        pitch = -k * k * 1.5;
        ry = r.deadRy ?? ry;
        _p.y += k * 0.12 - Math.max(0, now - r.deadAt - 1.6) * 0.5;
      } else if (_p.y < -20) { im.count--; continue; } // rangé sous le sol (pas encore sorti)
      _e.set(pitch, ry, 0);
      _q.setFromEuler(_e);
      _s.set(sc[0] * sz[0], sc[1] * sz[1], sc[2] * sz[2]);
      _m.compose(_p, _q, _s);
      im.setMatrixAt(i, _m);
      const speed = dead ? 0 : (r.speed ?? 0);
      const run = speed > 2.7 ? 1 : 0;
      r.crowdPhase = (r.crowdPhase ?? (id.length * 1.7)) + Math.min(0.1, dt) * (2.2 + Math.min(speed, 6) * (run ? 1.9 : 1.6));
      const a = im.geometry.attributes.aAnim.array;
      a[i * 4] = r.crowdPhase;
      a[i * 4 + 1] = dead ? 0 : Math.min(1, speed / 1.6);
      a[i * 4 + 2] = Math.min(1, (r.hitFx ?? 0) * (r.hitFx ?? 0) * 1.4);
      a[i * 4 + 3] = run;
      n++;
    }
    for (const im of meshes) {
      if (!im.count) continue;
      im.instanceMatrix.needsUpdate = true;
      const at = im.geometry.attributes.aAnim;
      at.addUpdateRange(0, im.count * 4);
      at.needsUpdate = true;
    }
    stats.full = zs.length - crowd.size;
    stats.crowd = n;
  }
  return { update, stats };
}

// Budget de corps complets selon le palier (le reste passe dans la foule)
export function hordeBudget() {
  if (globalThis.__hordeBudget != null) return globalThis.__hordeBudget; // banc d'essai
  return detail.level === 'eleve' ? 14 : detail.level === 'bas' ? 4 : 8;
}
