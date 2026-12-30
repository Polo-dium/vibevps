// SAPINS ET MÉLÈZES DE MONTAGNE, DE PRÈS (28/12/2026, d'après une photo de La Plagne envoyée par Polo) : les
// épicéas de Chamonix étaient quatre cônes empilés. À moins de `PRES` mètres de l'œil, chacun devient un vrai arbre :
// fût, une dizaine de couronnes de branches qui ploient (cartes pliées en deux, rameaux peints dans un canvas, neige
// posée dessus l'hiver), et les mélèzes de l'hiver sont nus et roux. Plus loin, la PHOTO de ces mêmes arbres
// (arbresLoin.js, deux triangles) jusqu'à la limite de la forêt, à la lumière du massif ; `U` = [x, z, rayon] où
// l'arbre détaillé remplace la photo. Quatre appels de dessin pour toute la forêt, moins de triangles que les cônes.
import * as THREE from 'three';
import { ROTOR, ROTOR_PARS, ROTOR_PLIE } from '../render/ventRotor.js';
import { imposteurArbre, FONDU1 } from './arbresLoin.js';
import { LUM_PARS, LUM_LIGHTS } from './montLumiere.js';

export const PRES = { eleve: 78, moyen: 56, bas: 30 };
const alea = (g) => () => { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; };

/** atlas 512 × 512 : en haut un rameau d'épicéa, en bas un rameau de mélèze ; la branche part de la gauche */
function rameaux(hiver, saison) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = alea(20281228); g.lineCap = 'round';
  const trait = (x0, y0, x1, y1, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // --- épicéa : axe, rameaux latéraux pendants, aiguilles serrées, puis paquets de neige
  const paquets = [], H = 128;
  trait(0, H, 490, H, 7, '#3b2c20');
  for (let k = 0; k < 46; k++) {
    const x = 8 + k * 10.6, s = k % 2 ? 1 : -1, l = (112 - 92 * (x / 512) ** 1.5) * (0.78 + r() * 0.34), a = 0.62 + r() * 0.28, ex = x + Math.cos(a) * l * 0.62, ey = H + s * Math.sin(a) * l * 1.05; trait(x, H, ex, ey, 3, '#3f3122');
    for (let q = 0; q < 26; q++) { const t = q / 26, px = x + (ex - x) * t, py = H + (ey - H) * t, n = 9 + r() * 7; for (const e of [-1, 1]) { const b = Math.atan2(ey - H, ex - x) + e * (0.75 + r() * 0.4), v = 34 + r() * 46; trait(px, py, px + Math.cos(b) * n, py + Math.sin(b) * n, 2.3, `rgb(${v * 0.62 | 0},${v * 1.12 + 10 | 0},${v * 0.72 | 0})`); } }
    if (r() < 0.5) paquets.push([x + (ex - x) * 0.45, H + (ey - H) * 0.45, l * 0.36, Math.atan2(ey - H, ex - x)]);
  }
  for (let q = 0; q < 60; q++) { const x = 380 + r() * 118, y = H + (r() - 0.5) * 40 * (1.15 - (x - 380) / 130); trait(x, y, x + 10 + r() * 8, y + (r() - 0.5) * 16, 2.2, '#2c4a30'); }
  if (hiver) for (const [x, y, l, a] of paquets) { g.save(); g.translate(x, y); g.rotate(a); for (let q = 0; q < 7; q++) { const v = 224 + r() * 28 | 0; g.fillStyle = `rgba(${v - 6},${v},${Math.min(255, v + 8)},0.96)`; g.beginPath(); g.ellipse((r() - 0.5) * l * 1.7, (r() - 0.5) * 9, l * (0.16 + r() * 0.2), 4.5 + r() * 5.5, 0, 0, 7); g.fill(); } g.restore(); }
  if (hiver) for (let x = 10; x < 470; x += 9) { if (r() < 0.45) continue; g.fillStyle = 'rgba(232,238,248,0.95)'; g.beginPath(); g.ellipse(x, H + (r() - 0.5) * 8, 8 + r() * 7, 3.5 + r() * 4, 0, 0, 7); g.fill(); }
  // --- mélèze : ramure fine et bosselée, nue et rousse l'hiver, sinon bouquets d'aiguilles tendres
  const M = 384, feuil = { printemps: [120, 158, 70], ete: [92, 128, 62], automne: [206, 142, 44] }[saison]; trait(0, M, 480, M, 6, '#5e4636');
  for (let k = 0; k < 62; k++) {
    const x = 6 + k * 7.6, s = k % 2 ? 1 : -1, l = (118 - 88 * (x / 512)) * (0.6 + r() * 0.5), a = 0.55 + r() * 0.45; let px = x, py = M, b = s * a;
    for (let q = 0; q < 7; q++) { const n = l / 7, X = px + Math.cos(b) * n, Y = py + Math.sin(b) * n; trait(px, py, X, Y, 4.6 - q * 0.4, `rgb(${108 + r() * 28 | 0},${94 + r() * 22 | 0},${82 + r() * 18 | 0})`); b += (r() - 0.5) * 0.5; const t = b + (r() < 0.5 ? 0.9 : -0.9), m = l * 0.2 * (0.6 + r() * 0.7); trait(X, Y, X + Math.cos(t) * m, Y + Math.sin(t) * m, 2.8, r() < 0.5 ? '#847364' : '#988672'); g.fillStyle = feuil ? `rgb(${feuil.map((v) => v * (0.75 + r() * 0.45) | 0).join(',')})` : '#6c5e52'; for (let z = 0; z < (feuil ? 5 : 1); z++) { g.beginPath(); g.arc(X + (r() - 0.5) * (feuil ? 20 : 3), Y + (r() - 0.5) * (feuil ? 20 : 3), feuil ? 4 + r() * 5 : 3.4, 0, 7); g.fill(); } px = X; py = Y; }
  }
  if (hiver) for (let x = 14; x < 450; x += 17) { g.fillStyle = 'rgba(232,238,248,0.9)'; g.beginPath(); g.ellipse(x + r() * 6, M - 2, 7 + r() * 6, 3 + r() * 2.5, 0, 0, 7); g.fill(); }
  // aplats lus par le fût (bois) dans la gouttière du milieu et du bas
  g.fillStyle = '#86715f'; g.fillRect(0, 250, 40, 14); g.fillStyle = '#8c7666'; g.fillRect(0, 500, 40, 12);
  // couleur prolongée sous le transparent (sinon liseré noir des mipmaps)
  const im = g.getImageData(0, 0, S, S), d = im.data; for (let y = 0; y < S; y++) { const f = y < 256 ? [30, 50, 34] : feuil ?? [112, 97, 84]; for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; if (d[o + 3] < 10) { d[o] = f[0]; d[o + 1] = f[1]; d[o + 2] = f[2]; } } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** même gabarit que les cônes de montagne.js : ~10,3 m de haut, 2,4 m de rayon au pied */
export function geoSapin(meleze) {
  const pos = [], nor = [], uv = [], col = [], r = alea(meleze ? 77 : 41), T = 10.3, tri = (P, N, U, C) => { for (let k = 0; k < 3; k++) { pos.push(...P[k]); nor.push(...N[k]); uv.push(...U[k]); col.push(...C[k]); } };
  const bout = [16 / 512, (meleze ? 507 : 257) / 512], brun = [1, 1, 1];
  for (const [y0, y1, a, b] of [[-0.6, 4, meleze ? 0.24 : 0.27, 0.17], [4, T - 0.2, 0.17, 0.03]]) for (let k = 0; k < 7; k++) {
    const A = (k / 7) * 6.2832, B = ((k + 1) / 7) * 6.2832, p = (h, R, t) => [Math.cos(t) * R, h, Math.sin(t) * R], n = (t) => [Math.cos(t), 0.1, Math.sin(t)], q = [p(y0, a, A), p(y1, b, A), p(y1, b, B), p(y0, a, B)], N = [n(A), n(A), n(B), n(B)];
    for (const [i, j, l] of [[0, 1, 2], [0, 2, 3]]) tri([q[i], q[j], q[l]], [N[i], N[j], N[l]], [bout, bout, bout], [brun, brun, brun]);
  }
  // cœur sombre : on ne voit pas le jour à travers un épicéa
  if (!meleze) for (let k = 0; k < 6; k++) { const A = (k / 6) * 6.2832, B = ((k + 1) / 6) * 6.2832, s = [0, T - 0.9, 0], a = [Math.cos(A) * 0.95, 1.7, Math.sin(A) * 0.95], b = [Math.cos(B) * 0.95, 1.7, Math.sin(B) * 0.95], n = (t) => [Math.cos(t), 0.3, Math.sin(t)], c = [0.17, 0.23, 0.19], v = [[0.3, 0.44], [0.08 + (k % 3) * 0.12, 0.06], [0.42 + (k % 2) * 0.14, 0.06]]; tri([s, b, a], [n((A + B) / 2), n(B), n(A)], v, [c, c, c]); }
  const etages = meleze ? 13 : 11;
  for (let e = 0; e < etages; e++) {
    const t = e / (etages - 1), y = (meleze ? 2.4 : 1.35) + (T - (meleze ? 3.0 : 1.75)) * t ** 0.94, L = (meleze ? 2.35 : 2.55) * (1 - t) ** 0.82 + 0.32, n = meleze ? 6 : e > 8 ? 5 : 7, tour = r() * 6.28;
    for (let k = 0; k < n; k++) {
      const a = tour + (k / n) * 6.2832 + (r() - 0.5) * 0.35, l = L * (0.84 + r() * 0.3), w = l * (meleze ? 0.56 : 0.5), ca = Math.cos(a), sa = Math.sin(a), mont = meleze ? 0.1 + t * 0.25 : -0.1 + t * 0.42, tomb = meleze ? -0.02 : -0.34 + t * 0.2, tw = (r() - 0.5) * 0.5;
      const P = (d, s, h) => [ca * d - sa * s, y + h + s * tw, sa * d + ca * s], N = (s, d) => { const v = [ca * d - sa * s * 0.7, 0.78, sa * d + ca * s * 0.7], q = Math.hypot(...v); return v.map((c) => c / q); };
      const v0 = meleze ? 0.5 : 0, V = (v) => v0 + 0.02 + v * 0.46, m = l * 0.52, hm = m * mont, hb = hm + (l - m) * tomb, pli = meleze ? 0 : -0.16 * w; // (arête au milieu : les bords retombent)
      const q = [[0.05, -1, 0], [0.05, 1, 0], [m, -1, hm], [m, 1, hm], [l, -1, hb], [l, 1, hb]].map(([d, s, h]) => ({ p: P(d, s * w * (d < 0.1 ? 0.6 : 1), h + pli), n: N(s * 0.9, 0.55), u: [d / l * 0.97 + 0.01, V(s > 0 ? 1 : 0)], c: [0.62 + 0.38 * (d / l)] })), ax = [[0.05, 0], [m, hm], [l, hb]].map(([d, h]) => ({ p: P(d, 0, h), n: N(0, 0.35), u: [d / l * 0.97 + 0.01, V(0.5)], c: [0.6 + 0.4 * (d / l)] }));
      const f = (A, B, C) => tri([A.p, B.p, C.p], [A.n, B.n, C.n], [A.u, B.u, C.u], [A, B, C].map((o) => [o.c[0], o.c[0], o.c[0]]));
      if (meleze) { f(q[0], q[1], q[2]); f(q[1], q[3], q[2]); f(q[2], q[3], q[4]); f(q[3], q[5], q[4]); } else for (let i = 0; i < 2; i++) { const g0 = q[i * 2], d0 = q[i * 2 + 1], g1 = q[i * 2 + 2], d1 = q[i * 2 + 3], a0 = ax[i], a1 = ax[i + 1]; f(g0, a0, g1); f(a0, a1, g1); f(a0, d0, a1); f(d0, d1, a1); }
    }
  }
  if (!meleze) for (const a of [0.3, 1.87]) { const ca = Math.cos(a), sa = Math.sin(a), w = 0.42, q = [[-w, T - 1.35], [w, T - 1.35], [0.02, T + 0.35]].map(([d, y]) => [ca * d, y, sa * d]); tri(q, q.map(() => [0, 1, 0]), [[0.55, 0.05], [0.55, 0.45], [0.96, 0.25]], [[1, 1, 1], [1, 1, 1], [1, 1, 1]]); } // cime
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

const enchainer = (mat, cle, f) => { const av = mat.onBeforeCompile, k = mat.customProgramCacheKey?.bind(mat); mat.onBeforeCompile = (sh, r) => { av?.call(mat, sh, r); f(sh); }; mat.customProgramCacheKey = () => `${k?.() ?? ''}|${cle}`; return mat; };

/** la forêt : `loin(meleze, n)` = photos instanciées ; `image(…)` tient les arbres détaillés autour de l'œil. `habiller(mat)` = lumière du massif */
export function creerSapins(ctx, { scene, saison, palier = 'moyen', lum, habiller }) {
  const hiver = saison === 'hiver', map = rameaux(hiver, saison), T = { value: 0 }, cap = palier === 'eleve' ? 420 : palier === 'bas' ? 90 : 260, rayon = PRES[palier] ?? 56, U = { value: new THREE.Vector3(1e9, 1e9, rayon) }, geos = [geoSapin(false), geoSapin(true)];
  const mat = habiller(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide })); mat.userData.noSeason = true; mat.defines = { ...mat.defines, NO_SNOW: '' };
  enchainer(mat, 'sapin', (sh) => {
    sh.uniforms.uT = T; Object.assign(sh.uniforms, ROTOR); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;' + ROTOR_PARS).replace('#include <begin_vertex>', `#include <begin_vertex>
      { float d = length(position.xz), ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17; transformed.y += sin(uT * 1.5 + ph + position.y * 0.7 + atan(position.z, position.x + 1e-4) * 2.0) * 0.028 * d; transformed.x += sin(uT * 0.8 + ph) * 0.0009 * position.y * position.y; }` + ROTOR_PLIE(0.55, 'clamp(length(position.xz) * 0.35 + position.y * 0.03, 0.0, 1.0)'));
    // une branche contre l'œil s'efface en tramé (on marche au travers)
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float d = length(vViewPosition); if (d < 2.2 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > smoothstep(0.7, 2.2, d)) discard; }').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); // (le dessous d'une branche n'est pas noir)
  });
  // photos : effacées là où l'arbre détaillé est posé (sans le fondu de Lyon), à l'ombre des versants
  const photos = geos.map((geo, m) => imposteurArbre(ctx.renderer, [{ geo, y: 0, map, test: 0.42, neige: 0 }], { noSeason: true, densite: m ? 1.35 : 1.15, cle: `-alpes${m}`, apres: (sh) => {
    sh.uniforms.uCache = U; Object.assign(sh.uniforms, lum.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCache; varying vec3 vMW;').replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; vMW = iW; if (distance(iP.xz, uCache.xy) < uCache.z) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMW; ${LUM_PARS}`).replace(`if ( vLoin < ${FONDU1.toFixed(1)} && uPres < 0.5 )`, 'if ( false )').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec2 mLumV = mLum(vMW);${LUM_LIGHTS}`);
  } }));
  const G = new THREE.Group(); G.name = 'sapins-pres'; G.userData.noCull = G.userData.noTile = true; scene.add(G);
  const ims = geos.map((geo, m) => { const im = new THREE.InstancedMesh(geo, mat, m ? cap >> 1 : cap); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = palier !== 'bas'; im.name = m ? 'melezes-pres' : 'epiceas-pres'; im.userData.noCull = im.userData.noTile = true; G.add(im); return im; });
  let ax = 1e9, az = 1e9, sale = true;
  return { U, ims, rayon, refaire: () => { sale = true; },
    loin: (m, n, nom) => { const im = new THREE.InstancedMesh(photos[m].geo, photos[m].mat, n); im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.frustumCulled = false; im.name = nom; im.userData.noCull = im.userData.noTile = true; scene.add(im); return im; },
    /** parcelles : [{ m: Float32 16 × n, c: Float32 3 × n, mel: Uint8 n }] (null : pas encore plantées) */
    image(dt, x, z, parcelles, visible) {
      T.value += dt; G.visible = visible; if (!visible) { if (U.value.x < 1e8) { U.value.set(1e9, 1e9, rayon); ax = 1e9; } return; }
      if (!sale && Math.hypot(x - ax, z - az) < 7) return; const L = parcelles(); if (!L) return; ax = x; az = z; sale = false; const n = [0, 0], pris = [];
      for (const P of L) for (let k = 0; k < P.mel.length; k++) { const o = k * 16, d = Math.hypot(P.m[o + 12] - x, P.m[o + 14] - z); if (d < rayon) pris.push([d, P, k]); }
      pris.sort((a, b) => a[0] - b[0]); let r = rayon;
      for (const [d, P, k] of pris) { const m = P.mel[k], im = ims[m]; if (n[m] >= im.instanceMatrix.count) { r = d; break; } im.instanceMatrix.array.set(P.m.subarray(k * 16, k * 16 + 16), n[m] * 16); im.instanceColor.array.set(P.c.subarray(k * 3, k * 3 + 3), n[m] * 3); n[m]++; }
      U.value.set(x, z, r); ims.forEach((im, m) => { im.count = n[m]; for (const [a, q] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n[m]) * q); a.needsUpdate = true; } });
    } };
}
