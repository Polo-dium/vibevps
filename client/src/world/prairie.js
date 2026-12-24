// LA VALLÉE SANS NEIGE (23/12/2026, demande de Polo : « une version été,
// Chamonix, où il n'y aura plus de neige en bas ») — printemps, été, automne :
//   - HERBE ET FLEURS autour de la caméra (deux InstancedMesh, triangles
//     pleins), sur les prés et les alpages libres de neige ; marguerites et
//     boutons d'or l'été, crocus au printemps, touffes blondes l'automne,
//     rhododendrons entre 1 650 et 2 250 m ;
//   - TROUPEAUX de vaches aux mêmes endroits chez tous (hachage).
// Rien l'hiver. Palier Bas : champ plus court.
import * as THREE from 'three';
import { Maille } from './aiguilleOutils.js';
import { lodInstances } from '../render/instlod.js';

const hash = (x, z, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const HERBE = { printemps: [0.19, 0.33, 0.07], ete: [0.17, 0.27, 0.065], automne: [0.36, 0.28, 0.10] };
// [part, couleur] des fleurs de plaine ; rhododendrons à part
const FLEURS = {
  printemps: [[0.5, [0.42, 0.22, 0.72]], [0.8, [0.88, 0.86, 0.80]], [1, [0.85, 0.62, 0.04]]],
  ete: [[0.42, [0.88, 0.87, 0.80]], [0.78, [0.88, 0.62, 0.03]], [0.9, [0.30, 0.16, 0.62]], [1, [0.72, 0.20, 0.36]]],
  automne: [[0.6, [0.42, 0.24, 0.55]], [1, [0.62, 0.42, 0.16]]],
};

export function buildPrairie(ctx, { H, landAt, season, normalAt, roads }) {
  const detail = ctx.detail ?? 'moyen';
  const R = detail === 'eleve' ? 40 : detail === 'bas' ? 18 : 30, PAS = detail === 'eleve' ? 0.52 : detail === 'bas' ? 0.7 : 0.58;
  const MAX = Math.ceil((Math.PI * R * R) / (PAS * PAS) * 1.05), MAXF = Math.ceil(MAX * 0.22);
  const U = { uCam: { value: new THREE.Vector3() }, uR: { value: R }, uT: { value: 0 } };
  const patch = (m) => {
    m.defines = { NO_SNOW: '' };
    m.userData.noSeason = true;
    m.customProgramCacheKey = () => 'prairie1';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCam; uniform float uR, uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec3 o = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            transformed *= 1.0 - smoothstep(uR * 0.62, uR * 0.97, distance(o.xz, uCam.xz));
            transformed.x += position.y * position.y * 0.5 * sin(uT * 1.7 + o.x * 0.31 + o.z * 0.23) * 0.35; }`);
      // (éclairées comme le pré dessous : pas de face noire)
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    };
    return m;
  };
  // touffe : 9 brins penchés en gerbe, pied sombre ; normales vers le ciel
  const brins = () => {
    const p = [], c = [];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.03 + (i % 3) * 0.06, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.013 + (i % 2) * 0.007, h = 0.13 + ((i * 5) % 7) * 0.036, l = 0.05 + (i % 3) * 0.05;
      p.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * l, h, z + Math.sin(a) * l);
      c.push(0.5, 0.52, 0.45, 0.5, 0.52, 0.45, 1.3, 1.25, 1);
    }
    return [p, c];
  };
  const geo = ([p, c]) => { const g = new THREE.BufferGeometry(), n = new Float32Array(p.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  // bouquet : 4 fleurs plates au bout de tiges fines
  const bouquet = () => {
    const p = [], c = [];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.9 + 0.4, x = Math.cos(a) * 0.09 * (1 + (i % 2)), z = Math.sin(a) * 0.09 * (1 + (i % 2)), h = 0.22 + (i % 3) * 0.06, r = 0.032;
      for (let k = 0; k < 5; k++) { const b = (k / 5) * Math.PI * 2, d = ((k + 1) / 5) * Math.PI * 2; p.push(x, h + 0.004, z, x + Math.cos(d) * r, h + 0.012, z + Math.sin(d) * r, x + Math.cos(b) * r, h + 0.012, z + Math.sin(b) * r); c.push(1.1, 0.95, 0.4, 1, 1, 1, 1, 1, 1); }
    }
    return [p, c];
  };
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const herbe = new THREE.InstancedMesh(geo(brins()), mat, MAX), fleurs = new THREE.InstancedMesh(geo(bouquet()), mat, MAXF);
  for (const [im, n] of [[herbe, 'prairie-herbe'], [fleurs, 'prairie-fleurs']]) { im.count = 0; im.frustumCulled = false; im.name = n; im.userData.noCull = true; im.setColorAt(0, new THREE.Color(1, 1, 1)); ctx.scene.add(im); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
  const base = HERBE[season] ?? HERBE.ete, fl = FLEURS[season] ?? FLEURS.ete;
  // semé rangée par rangée dans des tampons à part (2 ms par image au plus),
  // puis montré d'un coup : jamais d'à-coup, même en voiture
  const A = { m: new Float32Array(MAX * 16), c: new Float32Array(MAX * 3) }, F = { m: new Float32Array(MAXF * 16), c: new Float32Array(MAXF * 3) };
  const N = Math.ceil(R / PAS);
  let ax = 1e9, az = 1e9, W = null;
  const semer = () => {
    const { i0, j0 } = W, j = W.j++;
    for (let i = -N; i <= N; i++) {
      if (i * i + j * j > N * N || W.n >= MAX) continue;
      const ci = i0 + i, cj = j0 + j, h0 = hash(ci, cj, 1), x = (ci + h0) * PAS, z = (cj + hash(ci, cj, 2)) * PAS;
      const L = landAt(x, z);
      if (!L || (L.town > 0.28 && (h0 > 0.4 || x * x + z * z < 270000)) || L.water > 0.1 || L.rock > 0.45 || L.glacier > 0.2 || (L.forest > 0.5 && h0 > 0.22)) continue;
      if (ctx.montagne.neigeAt(x, z) > 0.35) continue;
      const y = H(x, z), dessus = ctx.terrainHeight(x, z);
      if (dessus > y + 0.05 || y > 2650) continue; // (route, quai)
      const k = L.piste > 0.4 ? 0.62 : 0.8 + hash(ci, cj, 3) * 0.75, haut = y > 1900 ? 0.6 : 1;
      if (normalAt(x, z, 4)[1] < 0.62) continue;
      m4.compose(v.set(x, y - 0.02, z), q.setFromAxisAngle(Y, h0 * 6.28), s.set(1.25 * k, k * haut, 1.25 * k));
      m4.toArray(A.m, W.n * 16);
      const t = 0.8 + hash(ci, cj, 4) * 0.45, sec = Math.max(0, Math.min(1, (y - 1500) / 700)) * 0.5;
      A.c.set([base[0] * t * (1 + sec), base[1] * t * (1 - sec * 0.1), base[2] * t], W.n++ * 3);
      // fleurs par taches
      const tache = hash(Math.floor(x / 7), Math.floor(z / 7), 9);
      if (W.f < MAXF && L.forest < 0.4 && hash(ci, cj, 5) < (tache > 0.55 ? 0.3 : 0.05)) {
        const h = hash(ci, cj, 6) * 0.35 + hash(Math.floor(x / 7), Math.floor(z / 7), 10) * 0.65, rhodo = y > 1650 && y < 2250 && season === 'ete' && tache > 0.7;
        const c = rhodo ? [0.62, 0.05, 0.16] : fl.find((e) => h <= e[0])[1];
        m4.compose(v.set(x, y - 0.02, z), q, s.set(rhodo ? 2 : 1.2, haut * (0.9 + h * 0.4), rhodo ? 2 : 1.2));
        m4.toArray(F.m, W.f * 16); F.c.set(c, W.f++ * 3);
      }
    }
  };
  const montrer = () => {
    for (const [im, B, k] of [[herbe, A, W.n], [fleurs, F, W.f]]) {
      im.instanceMatrix.array.set(B.m.subarray(0, k * 16)); im.instanceColor.array.set(B.c.subarray(0, k * 3));
      im.count = k; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    }
    W = null;
  };
  ctx.updatables.push((dt) => {
    const c = ctx.camera.position;
    U.uCam.value.copy(c); U.uT.value += dt;
    const bas = c.y - H(c.x, c.z) < 45;
    herbe.visible = fleurs.visible = bas;
    if (!bas) { W = null; ax = 1e9; return; }
    if (!W && Math.hypot(c.x - ax, c.z - az) > R * 0.14) { ax = c.x; az = c.z; W = { i0: Math.floor(ax / PAS), j0: Math.floor(az / PAS), j: -N, n: 0, f: 0 }; }
    if (W) { const t0 = performance.now(); do semer(); while (W.j <= N && performance.now() - t0 < 2); if (W.j > N) montrer(); }
  });

  // ---------- troupeaux : prés de la vallée et alpages, jamais sur une route
  const vaches = [];
  const rue = (x, z) => { for (const r of roads ?? []) { if (r.t) continue; for (let i = 0; i + 1 < r.p.length; i += 2) if (Math.abs(r.p[i] - x) < 14 && Math.abs(r.p[i + 1] - z) < 14) return true; } return false; };
  const C = 620, nC = 11;
  for (let cj = -nC; cj < nC; cj++) for (let ci = -nC; ci < nC; ci++) {
    if (hash(ci, cj, 21) > 0.42 || vaches.length > 420) continue;
    for (let e = 0; e < 5; e++) {
      const x = (ci + hash(ci, cj, 30 + e)) * C, z = (cj + hash(ci, cj, 40 + e)) * C, L = landAt(x, z), y = H(x, z);
      if (!L || y > 2150 || L.forest > 0.1 || L.town > 0.15 || L.rock > 0.2 || L.water > 0.05 || L.glacier > 0.05 || normalAt(x, z, 12)[1] < 0.9 || ctx.montagne.neigeAt(x, z) > 0.1 || rue(x, z)) continue;
      const n = 4 + Math.floor(hash(ci, cj, 22) * 7), cap = hash(ci, cj, 23) * 6.28;
      for (let k = 0; k < n; k++) {
        const a = hash(ci * 31 + k, cj, 24) * 6.28, r = 4 + hash(ci, cj * 31 + k, 25) * 20, vx = x + Math.cos(a) * r, vz = z + Math.sin(a) * r, l = landAt(vx, vz);
        if (!l || l.forest > 0.2 || l.town > 0.2 || l.water > 0.05 || normalAt(vx, vz, 6)[1] < 0.84 || rue(vx, vz) || vaches.some((o) => Math.hypot(o.x - vx, o.z - vz) < 2.6)) continue;
        vaches.push({ x: vx, z: vz, yaw: cap + (hash(ci + k, cj, 26) - 0.5) * 2.2, broute: hash(ci, cj + k, 27) < 0.66 });
      }
      break;
    }
  }
  const geoVache = (broute) => { // tarine : robe fauve, extrémités sombres, cloche
    const m = new Maille(), fa = [0.36, 0.17, 0.065], cl = [0.52, 0.32, 0.17], so = [0.035, 0.028, 0.024], or = [0.62, 0.42, 0.08];
    const E = (x, y, z, a, b, c, col, rx = 0) => m.geometrie(new THREE.SphereGeometry(1, 9, 7), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(a, b, c)), col);
    E(0, 1.02, 0.05, 0.36, 0.36, 0.86, fa); E(0, 0.86, 0.1, 0.33, 0.28, 0.66, cl); E(0, 1.1, 0.72, 0.29, 0.28, 0.27, fa);
    const [ty, tz, cy, cz, rx] = broute ? [0.36, -1.28, 0.78, -0.98, 0.95] : [1.3, -1.25, 1.2, -0.92, -0.35];
    E(0, cy, cz, 0.16, 0.2, 0.36, fa, rx); E(0, ty, tz, 0.13, 0.15, 0.24, fa, broute ? 0.9 : 0.25); E(0, ty - 0.07, tz - (broute ? 0.1 : 0.2), 0.1, 0.09, 0.09, so);
    for (const s of [-1, 1]) { m.barre([s * 0.08, ty + 0.12, tz + 0.05], [s * 0.2, ty + 0.27, tz + 0.02], 0.035, [0.7, 0.66, 0.55]); E(s * 0.17, ty + 0.07, tz + 0.08, 0.09, 0.03, 0.05, fa); for (const z of [-0.52, 0.62]) { m.barre([s * 0.19, 0.85, z], [s * 0.18, 0.08, z], 0.13, fa); m.barre([s * 0.18, 0.1, z], [s * 0.18, 0, z], 0.14, so); } }
    m.barre([0, 1.15, 0.94], [0, 0.45, 1.02], 0.045, so); E(0, cy - 0.24, cz - 0.02, 0.07, 0.08, 0.07, or); E(0, 0.62, 0.42, 0.13, 0.1, 0.15, [0.62, 0.42, 0.36]);
    return m.geo();
  };
  const vm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  vm.defines = { NO_SNOW: '' };
  for (const b of [true, false]) {
    const l = vaches.filter((e) => e.broute === b);
    if (!l.length) continue;
    const im = new THREE.InstancedMesh(geoVache(b), vm, l.length);
    l.forEach((e, k) => {
      const y = H(e.x, e.z), n = normalAt(e.x, e.z, 1.5);
      q.setFromUnitVectors(Y, v.set(n[0], n[1], n[2])).multiply(new THREE.Quaternion().setFromAxisAngle(Y, e.yaw));
      im.setMatrixAt(k, m4.compose(v.set(e.x, y - 0.03, e.z), q, s.setScalar(0.94 + hash(k, 3, 28) * 0.14)));
      ctx.colliders.push({ minX: e.x - 1.1, maxX: e.x + 1.1, minZ: e.z - 1.1, maxZ: e.z + 1.1, minY: y - 0.3, maxY: y + 1.4, obb: [e.x, e.z, e.yaw, 0.95, 0.36] });
    });
    im.castShadow = true; im.name = 'vaches-alpage';
    ctx.scene.add(im);
    lodInstances(im, { maxD: 420 });
  }
  ctx.montagne.prairie = { herbe, fleurs, vaches };
  return ctx.montagne.prairie;
}
