// CARRIÈRE DE COUZON (24/12/2026, demande et photos de Polo) : la falaise, le GRAND BLOC descendu debout
// avec sa forêt en 1993, la fissure derrière lui, les dalles couchées et l'éboulis. Relief LiDAR et parois :
// couzonRelief.js (pur). Ici le dessin ; l'escalade est dans grimpe.js, le bivouac du sommet dans
// bivouac.js. Trois couches : le sol au mètre près autour des ruptures (4 m ailleurs, 12 m au loin), les
// parois posées 30 cm devant lui (bancs, joints, surplombs), la végétation relevée par le laser.
import * as THREE from 'three';
import { RECT, BLOC, dresserParoiG, h2 } from './couzonRelief.js';
import { decGLSL } from './decale.js';
import { LUM_PARS, LUM_LIGHTS } from './montLumiere.js';
import { withMatiere } from '../render/matieres.js';
import { lodInstances } from '../render/instlod.js';
import { bushGeometry, bushMaterial, clumpFarGeometry } from './sousbois.js';
import { treeTrunkGeometry, planeBarkTexture } from './trees.js';

const GRAND = 4, FIN = 1, LOIN = 12, BOUT = 180; // mailles (m), côté d'un morceau de sol

export function* buildCouzon(ctx, C, H, { solMat, lum }) {
  const niveau = ctx.detail ?? 'moyen', G = new THREE.Group();
  G.name = 'couzon'; ctx.scene.add(G);

  // ---------- parois
  const falaise = yield* dresserParoiG(H, C.falaise, { m: 64 });
  const bloc = yield* dresserParoiG(H, C.bloc, { ferme: true, m: 40, estBloc: true });
  // le fond de la fissure ne voit presque pas le ciel
  const fissure = (x, y, z) => { const a = THREE.MathUtils.smoothstep(z, -1727.5, -1720) * (1 - THREE.MathUtils.smoothstep(z, -1702, -1694)); return a * (1 - THREE.MathUtils.smoothstep(y, 214, 243)); };
  for (const [P, k] of [[falaise, 0], [bloc, 1]]) for (let i = 0; i < P.pos.length / 3; i++) {
    const x = P.pos[i * 3], y = P.pos[i * 3 + 1], z = P.pos[i * 3 + 2];
    const f = (k ? 1 - THREE.MathUtils.smoothstep(x, 2261.5, 2264) : THREE.MathUtils.smoothstep(x, 2250, 2253)) * fissure(x, y, z) * 0.72;
    for (let e = 0; e < 3; e++) P.coul[i * 4 + e] *= 1 - f;
  }
  const roc = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, flatShading: true });
  roc.userData.noSeason = true;
  roc.userData.shaderPatchKey = 'couzon-roc';
  roc.userData.shaderPatch = (sh) => {
    Object.assign(sh.uniforms, lum.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 roc; varying vec4 vRoc; varying vec3 vMW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRoc = roc; vMW = (modelMatrix * vec4(transformed, 1.0)).xyz' + decGLSL() + ';');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vRoc; varying vec3 vMW; vec2 mLumV;
        float cH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + vec2(1, 1)), f.x), f.y); }
        ${LUM_PARS}`)
      .replace('#include <map_fragment>', `
        {
          mLumV = mLum(vMW);
          float p = vRoc.a, s = (vMW.x + vMW.z) * 0.8, px = max(length(dFdx(vMW)), length(dFdy(vMW)));
          float gris = smoothstep(35.0, 39.0, p);
          // joints des bancs (22 cm en haut, un mètre dans le banc gris), fissures verticales courtes
          float e = mix(0.22, 1.0, gris), q = p / e + (cN(vec2(s * 0.12, p * 0.4)) - 0.5) * 1.6, f = abs(fract(q) - 0.5);
          float g0 = cN(vec2(s * 0.9, p * 1.3));
          float jo = smoothstep(0.36, 0.5, f) * (0.35 + 0.65 * cN(vec2(s * 0.35, floor(q + 0.5) * 7.0))) * (1.0 - smoothstep(0.10, 0.38, px / e));
          float v = s / 3.1 + cH(vec2(floor(q), 3.0)) * 9.0 + g0 * 0.5, fi = smoothstep(0.475, 0.5, abs(fract(v) - 0.5)) * step(0.72, cH(vec2(floor(v), floor(q)))) * (1.0 - smoothstep(0.05, 0.16, px));
          float g = mix(cN(vec2(s * 1.6, p * 2.6)), 0.5, smoothstep(0.2, 0.9, px)), g2 = cN(vec2(s * 0.12, p * 0.10));
          vec3 c = vRoc.rgb * (0.80 + 0.40 * g) * (0.86 + 0.28 * g2);
          c *= 1.0 - 0.42 * jo * smoothstep(0.15, 0.6, g0); c *= 1.0 - 0.5 * fi;
          diffuseColor.rgb = c;
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LUM_LIGHTS}`);
  };
  roc.onBeforeCompile = roc.userData.shaderPatch;
  roc.customProgramCacheKey = () => roc.userData.shaderPatchKey;
  withMatiere(roc, 'pierre', { wall: true, size: 2.4, bump: 1.1, mix: 0.7, chroma: 0, far: 70 });
  const pans = [];
  const morceau = (P, a, b, pi, pj) => { // colonnes a..b, pas de colonne et de rangée
    const cols = [], rows = [], pos = [], col = [], idx = [];
    for (let i = a; i < b; i += pi) cols.push(i); cols.push(b);
    for (let j = 0; j < P.m; j += pj) rows.push(j); rows.push(P.m);
    const w = P.m + 1;
    // (une rangée de plus en haut, rentrée sous l'herbe, et une en bas, enfoncée : pas de jour avec le sol)
    for (const i of cols) for (const j of [-1, ...rows, P.m + 1]) {
      const c = P.N(i), k = c * w + Math.max(0, Math.min(P.m, j)), d = j < 0 ? 0.9 : j > P.m ? -2.2 : 0;
      pos.push(P.pos[k * 3] + P.nx[c] * d, P.pos[k * 3 + 1] + (j < 0 ? -1.6 : j > P.m ? -0.1 : 0), P.pos[k * 3 + 2] + P.nz[c] * d);
      col.push(P.coul[k * 4], P.coul[k * 4 + 1], P.coul[k * 4 + 2], P.coul[k * 4 + 3]);
    }
    const r = rows.length + 2;
    for (let i = 0; i < cols.length - 1; i++) for (let j = 0; j < r - 1; j++) { const k = i * r + j; idx.push(k, k + r, k + r + 1, k, k + r + 1, k + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('roc', new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  };
  const poserPans = function* (P, taille) {
    const n = P.ferme ? P.n : P.n - 1;
    for (let a = 0; a < n; a += taille) {
      yield;
      const b = Math.min(n, a + taille), i = P.N((a + b) >> 1), m = new THREE.Mesh(undefined, roc);
      m.name = 'couzon-roche'; m.castShadow = m.receiveShadow = true; m.userData.noTile = m.userData.noCull = true;
      const p = { m, x: P.cx[i], z: P.cz[i], fin: null, gros: P.ferme ? morceau(P, a, b, 2, 2) : morceau(P, a, b, 4, 4), faire: () => morceau(P, a, b, 1, 1), etat: 0 };
      m.geometry = p.gros; G.add(m); pans.push(p); ctx.taggables?.push(m);
    }
  };
  yield* poserPans(falaise, 48); yield* poserPans(bloc, 60);

  // ---------- sol : morceaux de 180 m
  const sols = [];
  const nrm = (x, z, e) => { const a = H(x - e, z) - H(x + e, z), b = H(x, z - e) - H(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, (2 * e) / l, b / l]; };
  const murs = new Uint8Array((RECT.x1 - RECT.x0) * (RECT.z1 - RECT.z0)); // cases d'un mètre que les parois recouvrent
  for (const P of [falaise, bloc]) for (let i = 0; i < P.n; i++) for (let d = P.dInt[i] - 0.5; d <= P.dExt[i] + 0.5; d += 0.5) for (const e of [0, 0.5]) {
    const x = Math.floor(P.cx[i] + P.nx[i] * d + P.nz[i] * e - RECT.x0), z = Math.floor(P.cz[i] + P.nz[i] * d - P.nx[i] * e - RECT.z0);
    if (x >= 0 && z >= 0 && x < RECT.x1 - RECT.x0 && z < RECT.z1 - RECT.z0) murs[z * (RECT.x1 - RECT.x0) + x] = 1;
  }
  // sous une paroi, le sol dessiné est rentré d'un mètre dans la roche (plus bas des neuf points
  // voisins) : il ne perce jamais, et ne laisse aucun jour
  const Hs = (x, z) => {
    const k = (Math.min(RECT.z1 - 1, z) - RECT.z0) * (RECT.x1 - RECT.x0) + Math.min(RECT.x1 - 1, x) - RECT.x0, y = H(x, z);
    if (!murs[k]) return y;
    let lo = y, hi = y;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = H(x + i, z + j); if (q < lo) lo = q; if (q > hi) hi = q; }
    return hi - lo > 2.2 ? lo : y;
  };
  const faireSol = (x0, z0, pas) => {
    const n = BOUT / pas, W = n + 1, pos = [], nor = [], idx = [], seuil = niveau === 'bas' ? 0.8 : 0.5;
    const pt = (x, y, z, e) => { pos.push(x, y, z); nor.push(...nrm(x, z, e)); return pos.length / 3 - 1; };
    const h = new Float32Array(W * W);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = x0 + i * pas, z = z0 + j * pas; h[j * W + i] = H(x, z); pt(x, h[j * W + i], z, Math.max(1, pas / 2)); }
    const q = pas / FIN, fin = new Uint8Array(n * n);
    const plat = (i, j, u, v) => { const k = j * W + i, a = h[k], b = h[k + 1], c = h[k + W], d = h[k + W + 1]; return u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v; };
    if (pas === GRAND) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let v = 0; v <= q && !fin[j * n + i]; v++) for (let u = 0; u <= q; u++) if (Math.abs(H(x0 + i * pas + u, z0 + j * pas + v) - plat(i, j, u / q, v / q)) > seuil) { fin[j * n + i] = 1; break; }
    const grossier = (i, j) => i >= 0 && j >= 0 && i < n && j < n && !fin[j * n + i];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * W + i;
      if (!fin[j * n + i]) { idx.push(a, a + W + 1, a + 1, a, a + W, a + W + 1); continue; }
      const o = pos.length / 3, X = x0 + i * pas, Z = z0 + j * pas;
      for (let v = 0; v <= q; v++) for (let u = 0; u <= q; u++) {
        // bord partagé avec une grande maille : sur son arête (pas de fente)
        const colle = (u === 0 && grossier(i - 1, j)) || (u === q && grossier(i + 1, j)) || (v === 0 && grossier(i, j - 1)) || (v === q && grossier(i, j + 1));
        pt(X + u * FIN, colle ? plat(i, j, u / q, v / q) : Hs(X + u * FIN, Z + v * FIN), Z + v * FIN, 1);
      }
      for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) { const A = o + v * (q + 1) + u, D = A + q + 1; idx.push(A, D + 1, A + 1, A, D, D + 1); }
    }
    for (const f of [(k) => k, (k) => n * W + k, (k) => k * W, (k) => k * W + n]) { // jupes
      const o = pos.length / 3;
      for (let k = 0; k <= n; k++) { const e = f(k); pos.push(pos[e * 3], pos[e * 3 + 1] - 10, pos[e * 3 + 2]); nor.push(nor[e * 3], nor[e * 3 + 1], nor[e * 3 + 2]); }
      for (let k = 0; k < n; k++) { const a = f(k), b = f(k + 1); idx.push(a, o + k, b, b, o + k, o + k + 1, a, b, o + k, b, o + k + 1, o + k); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(nor, (v) => Math.round(v * 32767)), 3, true));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  };
  for (let z = RECT.z0; z < RECT.z1; z += BOUT) for (let x = RECT.x0; x < RECT.x1; x += BOUT) {
    yield;
    const m = new THREE.Mesh(faireSol(x, z, LOIN), solMat);
    m.name = 'or-sol'; m.receiveShadow = true; m.userData.noTile = m.userData.noCull = true;
    G.add(m);
    sols.push({ m, x: x + BOUT / 2, z: z + BOUT / 2, gros: m.geometry, fin: null, faire: () => faireSol(x, z, GRAND), etat: 0 });
  }

  // ---------- dalles couchées (relevées au laser, bancs presque verticaux) et éboulis
  const gris = new THREE.MeshLambertMaterial({ vertexColors: true });
  gris.userData.noSeason = true;
  withMatiere(gris, 'pierre', { wall: true, size: 1.8, bump: 1, mix: 0.8, chroma: 0, far: 60 });
  const caillou = (sx, sy, sz, g0) => { // galet anguleux
    const g = new THREE.IcosahedronGeometry(0.62, 1), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = h2(Math.round(x * 30) * 7 + Math.round(y * 30), Math.round(z * 30), g0), e = 0.72 + 0.5 * r;
      p.setXYZ(i, Math.max(-0.46, Math.min(0.46, x * e)) * sx, Math.max(-0.4, Math.min(0.42, y * e)) * sy, Math.max(-0.46, Math.min(0.46, z * e)) * sz);
      const k = 0.85 + 0.3 * h2(Math.floor(i / 3), 1, g0); col.set([0.40 * k, 0.365 * k, 0.30 * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
  };
  // une dalle : pavé à facettes, sommet en biseau ; ses bancs, basculés avec elle, sont VERTICAUX
  const dalle = (sx, sy, sz, biais, g0) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 14, 12, 8), p = g.attributes.position, c = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const banc = Math.floor((x + 0.5) * 11), t = h2(banc, 3, g0) - 0.5, r = h2(Math.round(x * 14) * 31 + Math.round(y * 12), Math.round(z * 8), g0) - 0.5;
      const coin = Math.max(0, Math.abs(x) + Math.abs(z) - 0.86) * 0.55;
      x *= 1 - coin; z *= (1 - coin) * (1 + 0.10 * t);
      y = y > 0 ? y + (x * biais + 0.05 * t + 0.03 * r) * (y * 2) : y;
      const m = 1 - 0.13 * (y + 0.5);
      p.setXYZ(i, (x * m + 0.015 * r) * sx, y * sy, (z * m + 0.02 * r) * sz);
      const k = 0.86 + 0.5 * t * 0.6 + 0.2 * r;
      c.set([0.60 * k, 0.55 * k, 0.45 * k, (x + 0.5) * sx + 3 + g0], i * 4);
    }
    g.setAttribute('roc', new THREE.BufferAttribute(c, 4)); g.computeVertexNormals();
    return g;
  };
  for (const [x, z, sx, sy, sz, ry, rx, rz, biais, g0] of [[2255, -1669, 9.5, 12.6, 6.2, 0.34, 0.10, 0.14, 0.24, 5], [2256, -1656.6, 10.6, 12.2, 6.6, 0.10, -0.12, -0.10, -0.28, 8], [2254, -1645.4, 12.4, 13.4, 7.2, -0.14, 0.05, 0.10, 0.20, 13]]) {
    const m = new THREE.Mesh(dalle(sx, sy, sz, biais, g0), roc), y = H(x, z);
    m.position.set(x, y + sy / 2 - 2, z); m.rotation.set(rx, ry, rz, 'YXZ'); m.castShadow = m.receiveShadow = true; m.name = 'couzon-dalle'; m.userData.noCull = m.userData.noTile = true;
    G.add(m); ctx.taggables?.push(m);
    const q = Math.hypot(sx, sz) / 2; // (cap du collider : sens de l'avant, −z)
    ctx.colliders.push({ minX: x - q, maxX: x + q, minZ: z - q, maxZ: z + q, minY: y - 1, maxY: y + sy - 2.4, obb: [x, z, ry, sz * 0.46, sx * 0.46], noClimb: true });
  }
  const pose = (geo, mat, liste, nom, maxD, ombre = true, minD = 0) => { // liste : [x, y, z, échelle, cap, [r, v, b], écrasement, bascule]
    const im = new THREE.InstancedMesh(geo, mat, Math.max(1, liste.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    liste.forEach(([x, y, z, k, a, t, w = 1, bas = 0], i) => { im.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromEuler(e.set(bas, a, bas * 0.7)), s.set(k * w, k, k * w))); im.setColorAt(i, c.setRGB(...t)); });
    im.count = liste.length; im.name = nom; im.castShadow = ombre; im.receiveShadow = true; im.frustumCulled = false; im.userData.noCull = true; if (!ombre) im.userData.noShadow = true;
    G.add(im); lodInstances(im, { minD, maxD, vers: ctx.monde ? (p) => { const [x, , z] = ctx.ici(p.x, 0, p.z); return { x, z }; } : null });
    return im;
  };
  yield;
  const cailloux = [];
  const semer = (n, x0, x1, z0, z1, a, b, g0) => { for (let i = 0; i < n; i++) { const x = x0 + h2(i, 1, g0) * (x1 - x0), z = z0 + h2(i, 2, g0) * (z1 - z0), k = a + (b - a) * h2(i, 3, g0) ** 3; if (C.surBloc(x, z) || pente(x, z) > 1.1) continue; const t = 0.7 + 0.5 * h2(i, 4, g0), o = h2(i, 5, g0) < 0.3 ? [1.35, 1.05, 0.8] : [1, 1, 1]; cailloux.push([x, H(x, z) + k * 0.12, z, k, h2(i, 6, g0) * 6.3, o.map((q) => q * t), 1, (h2(i, 7, g0) - 0.5) * 1.2]); } };
  const pente = (x, z) => Math.hypot(H(x + 1, z) - H(x - 1, z), H(x, z + 1) - H(x, z - 1)) / 2;
  semer(260, 2239, 2266, -1694, -1638, 0.5, 3.4, 11); semer(70, 2254, 2262, -1726, -1694, 0.3, 1.5, 12); semer(60, 2262, 2284, -1730, -1690, 0.3, 1.8, 13);
  for (let i = 0; i < falaise.n; i += 2) { const k = 0.3 + 1.7 * h2(i, 9, 14) ** 3, d = falaise.dExt[i] + 0.5 + h2(i, 8, 14) * 5, x = falaise.cx[i] + falaise.nx[i] * d, z = falaise.cz[i] + falaise.nz[i] * d; if (!C.surBloc(x, z) && pente(x, z) < 1.1) cailloux.push([x, H(x, z) + k * 0.1, z, k, i, h2(i, 5, 14) < 0.5 ? [1.6, 1.4, 1.1] : [0.9, 0.9, 0.9], 1, h2(i, 7, 14)]); }
  for (let i = 0; i < bloc.n; i++) { const k = 0.35 + 1.1 * h2(i, 9, 15) ** 2, d = bloc.dExt[i] + 0.2 + h2(i, 8, 15) * 1.6, x = bloc.cx[i] + bloc.nx[i] * d, z = bloc.cz[i] + bloc.nz[i] * d; cailloux.push([x, H(x, z) + k * 0.05, z, k, i, h2(i, 5, 15) < 0.4 ? [1.5, 1.3, 1.0] : [1, 0.98, 0.94], 1, h2(i, 7, 15)]); }
  pose(caillou(1, 0.8, 0.9, 3), gris, cailloux, 'couzon-eboulis', 420);

  // ---------- végétation : ce que le laser a vu, là où il l'a vu
  const buis = [], arbres = [], accroches = [];
  const pousse = (x, z, hv, dessus) => {
    const y = H(x, z), i = Math.round(x * 3), j = Math.round(z * 3), t = h2(i, j, 21), a = h2(i, j, 22) * 6.3;
    const vert = [0.16 + t * 0.10, 0.23 + t * 0.10, 0.085 + t * 0.04];
    if (hv > 3.2 && h2(i, j, 23) < 0.6) arbres.push([x, y, z, Math.min(1.5, hv / 6.2), a, [0.13 + t * 0.07, 0.20 + t * 0.08, 0.10 + t * 0.04], dessus ? 1.1 : 1.25]);
    else buis.push([x, y - 0.1, z, Math.max(0.45, Math.min(1.35, hv / 1.8)), a, vert, 1.15]);
  };
  for (let z = -1724; z < -1696; z += 1.55) for (let x = 2259; x < 2277; x += 1.55) { // la petite forêt du sommet
    const i = Math.round(x * 7), j = Math.round(z * 7), X = x + (h2(i, j, 31) - 0.5) * 1.2, Z = z + (h2(i, j, 32) - 0.5) * 1.2;
    if (!C.surBloc(X, Z) || !C.surBloc(X + 0.9, Z) || !C.surBloc(X - 0.9, Z) || Math.hypot(X - BIV.x, Z - BIV.z) < 3.7 || Math.hypot(X - BIV.x - 4.6, Z - BIV.z + 3.6) < 1.5 || Math.hypot(X - BIV.x - 2.5, Z - BIV.z + 3.25) < 1.25 || Math.abs((Z - BIV.z) * 0.79 + (X - BIV.x) * 0.61) < 0.9 && X > BIV.x || h2(i, j, 33) > 0.6) continue;
    pousse(X, Z, 1 + 3.8 * h2(i, j, 34) ** 1.4, true);
  }
  for (const [dx, dz] of [[-2.5, 1.6], [0.7, 2.7], [1.9, -1.9]]) arbres.push([BIV.x + dx, H(BIV.x + dx, BIV.z + dz), BIV.z + dz, 1.25, dx, [0.17, 0.25, 0.10], 1.2, 2.75]); // les chênes du hamac
  for (let z = -2060; z < -1500; z += 3.4) for (let x = 2030; x < 2470; x += 3.4) {
    if (x === 2030) yield;
    const i = Math.round(x * 3), j = Math.round(z * 3), X = x + (h2(i, j, 41) - 0.5) * 2.6, Z = z + (h2(i, j, 42) - 0.5) * 2.6, hv = C.vegAt(X, Z);
    if (hv < 0.8 || C.surBloc(X, Z) || h2(i, j, 43) > 0.62) continue;
    const d = falaise.proche(X, Z).d; // près de la paroi et dans la carrière ; ailleurs les bois ordinaires suffisent
    if (d > (H(X, Z) > falaise.yt[falaise.proche(X, Z).S] - 6 ? 7 : 26) || pente(X, Z) > 1.6 || (ctx.montagne?.relief?.bordRoute(X, Z) ?? 9) < 1.5) continue;
    pousse(X, Z, Math.min(hv, d < 8 ? 4 : 8), false);
  }
  for (let i = 3; i < falaise.n - 3; i++) { // touffes accrochées aux bancs et au bord
    if (h2(i, 1, 51) < 0.55) { const d = falaise.dInt[i] - 0.4 - h2(i, 2, 51) * 1.4, x = falaise.cx[i] + falaise.nx[i] * d, z = falaise.cz[i] + falaise.nz[i] * d; buis.push([x, H(x, z) - 0.25, z, 0.5 + 0.7 * h2(i, 3, 51), i, [0.20, 0.25, 0.10], 1.2]); }
    if (h2(i, 4, 51) < 0.10) { const y = falaise.yb[i] + (falaise.yt[i] - falaise.yb[i]) * (0.35 + 0.6 * h2(i, 5, 51)), p = falaise.point(i, y); accroches.push([p[0], y - 0.15, p[2], 0.35 + 0.35 * h2(i, 6, 51), i, [0.19, 0.24, 0.09], 1.1]); }
  }
  // chênes verts et buis : une touffe pleine, et de près (80 m) des feuilles autour — vues de haut, les
  // feuilles seules montraient leur cœur noir
  const PRES = niveau === 'bas' ? 55 : 80, feuilles = bushMaterial(null, 'couzon-buisson'), touffe = new THREE.MeshLambertMaterial({ color: 0xffffff });
  touffe.userData.noSeason = true;
  // (une couronne = trois buissons : à l'échelle d'un arbre, une feuille ferait trente centimètres)
  const houppes = arbres.flatMap(([x, y, z, k, a, t, w, haut = 2.6]) => [0, 1, 2].map((i) => [x + Math.cos(a + i * 2.1) * 0.62 * k, y + (haut + (i === 2 ? 0.55 : 0)) * k, z + Math.sin(a + i * 2.1) * 0.62 * k, Math.min(1.25, k * 1.1), a + i, t, w])), tout = [...buis, ...houppes];
  const feuillu = bushGeometry().clone(), cf = feuillu.attributes.color;
  if (cf) { const c = Float32Array.from({ length: cf.count * 3 }, (_, i) => Math.max(0.78, cf.array[Math.floor(i / 3) * cf.itemSize + (i % 3)])); feuillu.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  yield;
  pose(feuillu, feuilles, tout, 'couzon-buissons', PRES, niveau !== 'bas');
  pose(clumpFarGeometry(), touffe, tout.map((q) => [...q.slice(0, 3), q[3] * 0.96, q[4], q[5].map((v) => v * 0.75), 1.2]), 'couzon-touffes', 1500, false);
  pose(clumpFarGeometry(), touffe, accroches.map((q) => [...q.slice(0, 5), q[5].map((v) => v * 0.62), 1.2]), 'couzon-accroches', 500, false);
  const tMat = new THREE.MeshLambertMaterial({ map: planeBarkTexture() });
  tMat.userData.noSeason = true;
  pose(treeTrunkGeometry(), tMat, arbres.map(([x, y, z, k, a]) => [x, y + 0.9 * k, z, k * 0.8, a, [0.42, 0.33, 0.27], 0.55]), 'couzon-troncs', 200);

  // ---------- finesse selon la distance : un morceau refait par image au plus
  const D1 = niveau === 'bas' ? 110 : niveau === 'eleve' ? 260 : 180, D2 = niveau === 'bas' ? 160 : 280;
  const suivre = (p, tout) => {
    const d = Math.hypot(Math.max(0, RECT.x0 - p.x, p.x - RECT.x1), Math.max(0, RECT.z0 - p.z, p.z - RECT.z1)), vu = d < 5200 + (ctx.monde ? Math.max(0, p.y - 260) * 12 : 0); // (d'avion : son sol n'est dessiné que par elle, un trou clair sinon)
    if (G.visible !== vu) G.visible = vu;
    if (!vu) return;
    let fait = 0;
    for (const [l, D, r] of [[sols, D2, BOUT * 0.6], [pans, D1, 26]]) for (const s of l) {
      const q = Math.hypot(s.x - p.x, s.z - p.z) - r, veut = q < D ? 1 : q > D + 60 ? 0 : s.etat;
      if (veut === s.etat) continue;
      if (veut && !s.fin) { if (fait && !tout) continue; s.fin = s.faire(); fait++; }
      s.m.geometry = veut ? s.fin : s.gros; s.etat = veut;
    }
    if (d > 1500) for (const s of [...sols, ...pans]) if (s.fin && !s.etat) { s.fin.dispose(); s.fin = null; }
  };
  return { groupe: G, falaise, bloc, suivre, pente, sols, pans, compte: { buis: buis.length, arbres: arbres.length, cailloux: cailloux.length } };
}

// la clairière du sommet (bivouac.js)
export const BIV = { x: 2265.6, z: -1713.6 };
export { BLOC };
