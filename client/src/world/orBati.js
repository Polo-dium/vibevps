// VILLAGES DES MONTS D'OR (24/12/2026) : maisons de pierre dorée à toit de tuiles canal, enduits ocre,
// pavillons, grands toits plats des zones d'activité, églises à clocher. Un maillage par carreau de
// 900 m, UN matériau : fenêtres, volets, portes, moellons et tuiles sont DESSINÉS PAR LE SHADER à
// partir de deux nombres par sommet (`uv`) — aucune image, rien à charger.
//   mur    : u = 64 × style + travée (0..n), v = étage (0 = pied) ; négatif = mur aveugle
//   toit   : u ≥ 4000 (mètres le long de la gouttière + 5000), v = mètres dans la pente
//   uni    : v < −50 (souches, rives, terrasses)
import * as THREE from 'three';
import { insetPolygon } from './roofs.js';
import { minRect } from './montagne.js';

const hash = (x, z) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const TUILE = 900; // côté d'un carreau de bâti (m)
const ETAGE = 2.9, TRAVEE = 3.5;
// styles : 0 à 7 = vieux village (moellons), 8 à 15 = enduit
const PIERRE = [[0.80, 0.63, 0.38], [0.84, 0.68, 0.44], [0.76, 0.58, 0.34], [0.82, 0.70, 0.50]];
const ENDUIT = [[0.86, 0.74, 0.55], [0.90, 0.82, 0.67], [0.84, 0.68, 0.50], [0.88, 0.78, 0.62], [0.82, 0.72, 0.60], [0.91, 0.87, 0.78], [0.80, 0.62, 0.44]];
const TUILES = [[0.60, 0.42, 0.33], [0.66, 0.47, 0.37], [0.55, 0.39, 0.31], [0.70, 0.53, 0.42], [0.59, 0.45, 0.37]];
const PLAT = [[0.46, 0.46, 0.45], [0.55, 0.54, 0.52], [0.38, 0.39, 0.40]];

const GLSL_PARS = `
  varying vec2 vOr; uniform float uOrNuit;
  float orH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float orN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(orH(i), orH(i + vec2(1, 0)), f.x), mix(orH(i + vec2(0, 1)), orH(i + vec2(1, 1)), f.x), f.y); }
  float orLit = 0.0, orVitre = 0.0;`;
const GLSL_COULEUR = `#include <color_fragment>
  if (vOr.y < -50.0) { /* uni */ }
  else if (vOr.x >= 4000.0) { // TUILES CANAL
    vec2 t = vec2(vOr.x - 5000.0, vOr.y);
    float px = max(length(vec2(dFdx(t.x), dFdy(t.x))), length(vec2(dFdx(t.y), dFdy(t.y))));
    float k = 1.0 - smoothstep(0.05, 0.17, px);
    float c = 0.5 + 0.5 * cos(t.x * 28.56), r = fract(t.y / 0.34);
    float id = orH(floor(vec2(t.x / 0.22, t.y / 0.34)));
    diffuseColor.rgb *= mix(1.0, (0.55 + 0.5 * c) * (0.72 + 0.28 * smoothstep(0.0, 0.22, r)) * (0.82 + 0.4 * id), k);
    diffuseColor.rgb *= 0.78 + 0.44 * orN(t * 0.45);
  } else {
    float st = floor(abs(vOr.x) / 64.0);
    vec2 q = vec2(mod(abs(vOr.x), 64.0), vOr.y), c = fract(q), ic = floor(q);
    vec2 m = vec2(q.x * ${TRAVEE.toFixed(1)}, q.y * ${ETAGE.toFixed(1)});
    float px = max(length(vec2(dFdx(m.x), dFdy(m.x))), length(vec2(dFdx(m.y), dFdy(m.y))));
    vec3 mur = diffuseColor.rgb;
    float vieux = step(st, 7.5);
    // moellons : rangs irréguliers de ~22 cm, joints clairs, pierres ocre à miel
    float rg = m.y / 0.23 + (orN(m * 1.3) - 0.5) * 0.7, ir = floor(rg);
    float pu = m.x / (0.34 + 0.2 * orH(vec2(ir, 3.0))) + orH(vec2(ir, 7.0)) * 5.0;
    vec2 pc = vec2(fract(pu), fract(rg)); float ph = orH(vec2(floor(pu), ir));
    float joint = smoothstep(0.0, 0.09, pc.x) * smoothstep(1.0, 0.91, pc.x) * smoothstep(0.0, 0.13, pc.y) * smoothstep(1.0, 0.87, pc.y);
    vec3 pierre = mur * (0.72 + 0.5 * ph) * mix(vec3(1.0), vec3(1.06, 0.97, 0.82), orH(vec2(ir, floor(pu))));
    pierre = mix(mur * 1.12, pierre, 0.35 + 0.65 * joint);
    mur = mix(mur, pierre, vieux * (1.0 - smoothstep(0.04, 0.16, px)));
    mur *= 0.90 + 0.2 * orN(m * 0.55);
    mur *= mix(0.80, 1.0, smoothstep(0.0, 0.9, m.y)); // pied de mur plus sombre
    diffuseColor.rgb = mur;
    if (vOr.x >= 0.0) {
      float h = orH(ic + st * 17.0), rdc = step(vOr.y, 1.0);
      bool porte = rdc > 0.5 && h > 0.72;
      float x = abs(c.x - 0.5) * 1.2, y0 = porte ? 0.0 : 0.30, y1 = 0.80;
      float hw = porte ? 0.17 : 0.155;
      float cadre = step(x, hw + 0.035) * step(y0 - 0.03, c.y) * step(c.y, y1 + 0.04);
      float baie = step(x, hw) * step(y0, c.y) * step(c.y, y1);
      float volet = porte ? 0.0 : step(hw + 0.02, x) * step(x, hw + 0.165) * step(y0, c.y) * step(c.y, y1);
      float sv = mod(st, 8.0);
      vec3 cv = sv < 1.0 ? vec3(0.20, 0.28, 0.25) : sv < 2.0 ? vec3(0.36, 0.43, 0.46) : sv < 3.0 ? vec3(0.26, 0.15, 0.09) : sv < 4.0 ? vec3(0.45, 0.47, 0.42) : sv < 5.0 ? vec3(0.17, 0.24, 0.33) : sv < 6.0 ? vec3(0.55, 0.52, 0.45) : sv < 7.0 ? vec3(0.30, 0.10, 0.08) : vec3(0.22, 0.31, 0.19);
      float lame = 1.0 - 0.3 * step(0.62, fract(c.y * 26.0)) * (1.0 - smoothstep(0.02, 0.09, px));
      bool clos = !porte && h < 0.13;
      vec3 pierreT = vec3(0.80, 0.69, 0.50);
      diffuseColor.rgb = mix(diffuseColor.rgb, pierreT * (0.9 + 0.2 * orN(m * 5.0)), cadre * 0.85);
      diffuseColor.rgb = mix(diffuseColor.rgb, cv * lame, clos ? 0.0 : volet);
      vec3 verre = mix(vec3(0.07, 0.085, 0.10), vec3(0.30, 0.37, 0.44), smoothstep(y0, y1, c.y + (h - 0.5) * 0.25));
      float croisee = max(step(x, 0.012), max(step(abs(c.y - (y0 + y1) * 0.5), 0.012), step(hw - 0.02, x)));
      verre = mix(verre, vec3(0.75, 0.73, 0.68), croisee);
      if (porte) verre = cv * (0.75 + 0.25 * step(0.012, x)) * mix(1.0, 0.8, step(0.55, fract(c.y * 3.5)));
      if (clos) verre = cv * lame * (0.75 + 0.25 * step(0.008, x));
      diffuseColor.rgb = mix(diffuseColor.rgb, verre, baie);
      orVitre = baie * (1.0 - croisee) * (porte || clos ? 0.0 : 1.0);
      orLit = orVitre * step(0.52, orH(ic * 3.1 + st + floor(vMur.xy * 0.05)));
    }
  }`;

export function materiauBati(patch = null) {
  const U = { uOrNuit: { value: 0 } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const p = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv2o; varying vec2 vOr; varying vec3 vMur;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOr = uv2o; vMur = position.xzy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMur;${GLSL_PARS}`)
      .replace('#include <color_fragment>', GLSL_COULEUR)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.66, 0.32) * orLit * uOrNuit * 0.85;');
    patch?.(sh);
  };
  mat.onBeforeCompile = p; mat.userData.shaderPatch = p;
  mat.customProgramCacheKey = () => 'or-bati'; mat.userData.shaderPatchKey = 'or-bati';
  mat.userData.noSeason = true;
  return { mat, U };
}

/** hauteur et genre d'un bâtiment sans étiquette (OSM : 96 % n'en ont pas) */
function gabarit(b, aire, r) {
  const L = r.a1 - r.a0, W = r.b1 - r.b0, min = Math.min(L, W);
  if (b.k === 'church' || b.k === 'chapel') return { h: b.k === 'church' ? 9 : 5.5, genre: 'eglise' };
  if (/^(garage|garages|shed|hut|cabin|carport)$/.test(b.k ?? '') || aire < 42) return { h: 2.6, genre: 'annexe' };
  if (aire > 1000 || /^(industrial|warehouse|retail|mall|commercial|hangar|sports_hall|stadium|greenhouse)$/.test(b.k ?? '')) return { h: Math.max(6, b.h !== 8 ? b.h : 7.5), genre: 'plat' };
  if (b.k === 'apartments' || b.k === 'office') return { h: b.h !== 8 ? b.h : 11.6, genre: b.k === 'office' ? 'plat' : 'maison' };
  if (b.h !== 8) return { h: b.h, genre: 'maison' };
  return { h: aire < 75 ? 3.2 : min < 6 ? 5.8 : 6.0, genre: 'maison' };
}

/** @returns { meshes, dans(x, z), pres(x, z) } */
export function* buildBati(ctx, data, { H, landAt, materiau, coeurs, sauter = () => false, half }) {
  const meshes = [], cases = new Map(), CASE = 32; // emprises par cases de 32 m : arbres, murs de collision à l'approche
  let B = null;
  const quad = (a, b, c, d, col, ua, ub, uc, ud) => { // a b c d dans le sens trigo vu de dehors
    const o = B.p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const v of [a, b, c, d]) { B.p.push(v[0], v[1], v[2]); B.n.push(nx, ny, nz); B.c.push(col[0], col[1], col[2]); }
    B.u.push(...ua, ...ub, ...uc, ...ud);
    B.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const UNI = [0, -99];
  const colonnes = [];
  let nB = 0;
  // carreau par carreau ; dans Lyon (orDansLyon.js), toujours le plus proche du joueur, et il paraît aussitôt
  const parCarreau = new Map();
  for (const [ib, b] of (data.buildings ?? []).entries()) {
    if (!(ib & 1023)) yield;
    if (sauter(b, ib)) continue;
    const n = b.p.length; let x = 0, z = 0; for (let i = 0; i < n; i += 2) { x += b.p[i]; z += b.p[i + 1]; } x /= n / 2; z /= n / 2;
    const k = Math.floor((x + half) / TUILE) * 1000 + Math.floor((z + half) / TUILE), L = parCarreau.get(k); if (L) L.push(b); else parCarreau.set(k, [b]);
  }
  const suivant = () => {
    let best = null, dm = Infinity; const p = ctx.monde && ctx.playerPos?.();
    for (const k of parCarreau.keys()) { const d = p ? Math.hypot((Math.floor(k / 1000) + 0.5) * TUILE - half - p.x, ((k % 1000) + 0.5) * TUILE - half - p.z) : -1; if (d < dm) { dm = d; best = k; } if (!p) break; }
    const L = parCarreau.get(best); parCarreau.delete(best); return L;
  };
  while (parCarreau.size) { let ib = 0; const lotDuCarreau = { p: [], n: [], c: [], u: [], i: [], x: 0, z: 0, k: 0 };
  for (const b of suivant()) {
    if (!(ib++ & 7)) yield;
    // contour sans doublon ni fermeture, sens trigo (aire > 0 dans le plan x, z → normale sortante = (dz, −dx))
    let ring = [];
    for (let i = 0; i < b.p.length; i += 2) { const q = ring.at(-1); if (!q || Math.hypot(q[0] - b.p[i], q[1] - b.p[i + 1]) > 0.12) ring.push([b.p[i], b.p[i + 1]]); }
    while (ring.length > 3 && Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) <= 0.12) ring.pop();
    if (ring.length < 3) continue;
    let aire = 0, cx = 0, cz = 0;
    ring.forEach(([x, z], i) => { const [a, c] = ring[(i + 1) % ring.length]; aire += (x * c - a * z) / 2; cx += x / ring.length; cz += z / ring.length; });
    if (aire < 0) { ring.reverse(); aire = -aire; }
    if (aire < 14 || Math.abs(cx) > half - 30 || Math.abs(cz) > half - 30) continue;
    const r = minRect(ring.flat());
    if (!r || Math.min(r.a1 - r.a0, r.b1 - r.b0) < 2.2) continue;
    const g = gabarit(b, aire, r);
    let lo = Infinity, hi = -Infinity;
    for (const [x, z] of ring) { const y = H(x, z); if (y < lo) lo = y; if (y > hi) hi = y; }
    const h0 = hash(Math.round(cx * 7), Math.round(cz * 7)), h1 = hash(Math.round(cx * 3) + 11, Math.round(cz * 3) + 5);
    // cœur d'un village : maisons hautes et serrées, en pierre
    let coeur = 0;
    for (const [x, z, rr] of coeurs) coeur = Math.max(coeur, 1 - Math.hypot(cx - x, cz - z) / rr);
    const vieux = g.genre === 'eglise' || (g.genre === 'maison' && (coeur > 0 ? h1 < 0.35 + coeur : h1 < 0.13));
    if (g.genre === 'maison' && coeur > 0.25 && b.h === 8 && aire > 60) g.h = h0 < 0.35 ? 8.7 : 6.2;
    const base = lo - 0.5, pied = Math.max(lo, hi - 1.6), eg = pied + g.h; // (adossée à la pente : la gouttière reste au-dessus du sol amont)
    const style = (vieux ? 0 : 8) + Math.floor(h0 * 8);
    const mur = vieux ? PIERRE[Math.floor(h1 * 40) % 4] : g.genre === 'plat' ? [0.74 + h0 * 0.16, 0.73 + h0 * 0.14, 0.70 + h0 * 0.12] : ENDUIT[Math.floor(h1 * 70) % 7];
    B = lotDuCarreau; B.x += cx; B.z += cz; B.k++; nB++;
    const nEt = Math.max(1, Math.round((eg - pied) / ETAGE)), vH = nEt, vB = -(pied - base) / ETAGE;
    const c = { ring, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: base, y1: eg };
    for (const [x, z] of ring) { c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); }
    for (let a = Math.floor(c.x0 / CASE); a <= Math.floor(c.x1 / CASE); a++) for (let d = Math.floor(c.z0 / CASE); d <= Math.floor(c.z1 / CASE); d++) { const k = a * 65536 + d; (cases.get(k) ?? cases.set(k, []).get(k)).push(c); }
    const col = mur.map((v) => Math.min(1, v * (0.93 + 0.14 * h0)));
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length], l = Math.hypot(bx - ax, bz - az);
      const n = g.genre === 'annexe' || g.genre === 'eglise' || l < 2.2 ? 0 : Math.min(62, Math.max(1, Math.round(l / TRAVEE)));
      // (mur aveugle : u négatif, la matière garde ses mètres)
      const u0 = n ? style * 64 : -style * 64 - 0.5, u1 = n ? style * 64 + n - 1e-3 : -style * 64 - 0.5 - Math.min(62, l / TRAVEE);
      quad([bx, base, bz], [ax, base, az], [ax, eg, az], [bx, eg, bz], col, [u1, vB], [u0, vB], [u0, vH], [u1, vH]);
    }
    // ---- toit
    let tc = TUILES[Math.floor(h1 * 50) % 5].map((v) => v * (0.88 + 0.24 * h0));
    const T = 5000 + Math.floor(h0 * 40) * 3;
    if (g.genre === 'plat') {
      const pts = ring.map(([x, z]) => new THREE.Vector2(x, z)), y = eg + 0.02, gr = PLAT[Math.floor(h1 * 30) % 3];
      const o = B.p.length / 3;
      for (const [x, z] of ring) { B.p.push(x, y, z); B.n.push(0, 1, 0); B.c.push(...gr); B.u.push(...UNI); }
      for (const [a, d, e] of THREE.ShapeUtils.triangulateShape(pts, [])) {
        const s = (pts[d].x - pts[a].x) * (pts[e].y - pts[a].y) - (pts[d].y - pts[a].y) * (pts[e].x - pts[a].x);
        if (s > 0) B.i.push(o + a, o + e, o + d); else B.i.push(o + a, o + d, o + e);
      }
      continue;
    }
    const pente = 0.36, deb = g.genre === 'annexe' ? 0.25 : 0.5;
    const { ux, uz } = r, P = (a, d) => [a * ux - d * uz, a * uz + d * ux];
    if (aire > 0.78 * r.area) {
      const long = r.a1 - r.a0 >= r.b1 - r.b0;
      // repère du toit : s le long du faîtage, t en travers
      const s0 = (long ? r.a0 : r.b0) - deb, s1 = (long ? r.a1 : r.b1) + deb, t0 = (long ? r.b0 : r.a0) - deb, t1 = (long ? r.b1 : r.a1) + deb;
      const Q = long ? (s, t) => P(s, t) : (s, t) => P(t, s), sg = long ? 1 : -1;
      const w = (t1 - t0) / 2, tm = (t0 + t1) / 2, y0 = eg - deb * pente, y1 = y0 + w * pente, lp = Math.hypot(w, w * pente);
      const croupe = g.genre === 'maison' && h1 > 0.42 && s1 - s0 > 2.4 * w ? w * 0.95 : 0;
      const V = (s, t, y) => { const [x, z] = Q(s, t); return [x, y, z]; };
      const f = (a, d, e, k, ...u) => (sg > 0 ? quad(a, d, e, k, tc, ...u) : quad(d, a, k, e, tc, u[1], u[0], u[3], u[2]));
      // deux pans (le sens suit l'orientation du repère)
      f(V(s1, t0, y0), V(s0, t0, y0), V(s0 + croupe, tm, y1), V(s1 - croupe, tm, y1), [T + s1 - s0, 0], [T, 0], [T + croupe, lp], [T + s1 - s0 - croupe, lp]);
      f(V(s0, t1, y0), V(s1, t1, y0), V(s1 - croupe, tm, y1), V(s0 + croupe, tm, y1), [T, 0], [T + s1 - s0, 0], [T + s1 - s0 - croupe, lp], [T + croupe, lp]);
      if (croupe) {
        f(V(s0, t0, y0), V(s0, t1, y0), V(s0 + croupe, tm, y1), V(s0 + croupe, tm, y1), [T, 0], [T + 2 * w, 0], [T + w, lp], [T + w, lp]);
        f(V(s1, t1, y0), V(s1, t0, y0), V(s1 - croupe, tm, y1), V(s1 - croupe, tm, y1), [T, 0], [T + 2 * w, 0], [T + w, lp], [T + w, lp]);
      } else { // pignons, au nu du mur
        const p0 = s0 + deb, p1 = s1 - deb, u = -style * 64 - 0.5, w2 = Math.min(30, w / TRAVEE), tc0 = tc;
        for (const [s, a, d] of [[p0, t0 + deb, t1 - deb], [p1, t1 - deb, t0 + deb]]) {
          const A = V(s, a, eg), D = V(s, d, eg), E = V(s, tm, y1 - 0.06);
          const ua = [u, nEt], ud = [u - 2 * w2, nEt], ue = [u - w2, nEt + (w * pente) / ETAGE];
          if (sg > 0) quad(A, D, E, E, col, ua, ud, ue, ue); else quad(D, A, E, E, col, ud, ua, ue, ue);
        }
        void tc0;
      }
      // sous-face des débords (bois clair : elle sortait noire)
      const tcG = tc; tc = [0.95, 0.80, 0.62];
      f(V(s0, t0, y0 - 0.02), V(s1, t0, y0 - 0.02), V(s1, t1, y0 - 0.02), V(s0, t1, y0 - 0.02), UNI, UNI, UNI, UNI);
      tc = tcG;
      if (g.genre === 'maison' && h0 < 0.7) { // souche de cheminée
        const s = s0 + croupe + (s1 - s0 - 2 * croupe) * (0.25 + h1 * 0.5), a = 0.34, e = 0.28, yb = y1 - 0.5, yt = y1 + 0.95, k = [[s - a, tm - e], [s + a, tm - e], [s + a, tm + e], [s - a, tm + e]];
        const cs = [0.70, 0.55, 0.40];
        for (let i = 0; i < 4; i++) { const m = k[i], n = k[(i + 1) % 4], A = V(...m, yb), D = V(...n, yb), E = V(...n, yt), F = V(...m, yt); if (sg > 0) quad(D, A, F, E, cs, UNI, UNI, UNI, UNI); else quad(A, D, E, F, cs, UNI, UNI, UNI, UNI); }
        const [A, D, E, F] = k.map((q) => V(...q, yt)); if (sg > 0) quad(D, A, F, E, [0.4, 0.26, 0.2], UNI, UNI, UNI, UNI); else quad(A, D, E, F, [0.4, 0.26, 0.2], UNI, UNI, UNI, UNI);
      }
      if (b.k === 'church') { // clocher de pierre dorée au bout de la nef : fût, chambre des cloches, flèche basse
        const s = h0 < 0.5 ? s0 + deb + 2.4 : s1 - deb - 2.4, e = 2.4, yt = eg + 11, cp = PIERRE[1], u7 = (2 * 2.4) / TRAVEE, ks = [[s - e, tm - e], [s + e, tm - e], [s + e, tm + e], [s - e, tm + e]], u = -128.5;
        const face = (A, D, E, F, cc, ...uu) => (sg > 0 ? quad(D, A, F, E, cc, ...uu) : quad(A, D, E, F, cc, ...uu));
        for (let i = 0; i < 4; i++) {
          const m = ks[i], n = ks[(i + 1) % 4];
          face(V(...m, base), V(...n, base), V(...n, yt), V(...m, yt), cp, [u, 0], [u - u7, 0], [u - u7, 7], [u, 7]);
          // baie géminée des cloches, en creux sombre
          const mx = (m[0] + n[0]) / 2, mt = (m[1] + n[1]) / 2, dx = (n[0] - m[0]) / (2 * e), dt = (n[1] - m[1]) / (2 * e), ox = dt * 0.03, ot = -dx * 0.03;
          for (const q of [-0.75, 0.75]) face(V(mx + dx * (q - 0.45) + ox, mt + dt * (q - 0.45) + ot, yt - 3.2), V(mx + dx * (q + 0.45) + ox, mt + dt * (q + 0.45) + ot, yt - 3.2), V(mx + dx * (q + 0.45) + ox, mt + dt * (q + 0.45) + ot, yt - 0.9), V(mx + dx * (q - 0.45) + ox, mt + dt * (q - 0.45) + ot, yt - 0.9), [0.07, 0.06, 0.05], UNI, UNI, UNI, UNI);
          const E2 = V(s, tm, yt + 4.4), A = V(m[0] + Math.sign(m[0] - s) * 0.35, m[1] + Math.sign(m[1] - tm) * 0.35, yt - 0.1), D = V(n[0] + Math.sign(n[0] - s) * 0.35, n[1] + Math.sign(n[1] - tm) * 0.35, yt - 0.1);
          face(A, D, E2, E2, tc, [T, 0], [T + 5.5, 0], [T + 2.7, 5.2], [T + 2.7, 5.2]);
        }
        colonnes.push({ x: Q(s, tm)[0], z: Q(s, tm)[1], y: yt });
      }
    } else {
      // plan en L, en T, contour découpé : pans vers l'intérieur puis terrasson de tuiles presque plat
      let d = 0, ins = null;
      for (const e of [3.4, 2.4, 1.5, 0.9]) { ins = insetPolygon(ring, e); if (ins) { d = e; break; } }
      const ext = insetPolygon(ring, -deb) ?? ring, y0 = eg - deb * pente, y1 = eg + d * pente;
      const haut = ins ?? ring;
      if (ins) for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length, l = Math.hypot(ext[j][0] - ext[i][0], ext[j][1] - ext[i][1]);
        quad([ext[j][0], y0, ext[j][1]], [ext[i][0], y0, ext[i][1]], [haut[i][0], y1, haut[i][1]], [haut[j][0], y1, haut[j][1]], tc, [T + l, 0], [T, 0], [T, d + deb], [T + l, d + deb]);
      }
      const pts = haut.map(([x, z]) => new THREE.Vector2(x, z)), o = B.p.length / 3, yy = ins ? y1 : eg + 0.02;
      for (const [x, z] of haut) { B.p.push(x, yy, z); B.n.push(0, 1, 0); B.c.push(...tc); B.u.push(T + (x - cx) * ux + (z - cz) * uz, 300 - (x - cx) * uz + (z - cz) * ux); }
      for (const [a, e, k] of THREE.ShapeUtils.triangulateShape(pts, [])) {
        const s = (pts[e].x - pts[a].x) * (pts[k].y - pts[a].y) - (pts[e].y - pts[a].y) * (pts[k].x - pts[a].x);
        if (s > 0) B.i.push(o + a, o + k, o + e); else B.i.push(o + a, o + e, o + k);
      }
    }
  }
  yield; const L = lotDuCarreau; if (L.k) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L.p), 3));
    yield; g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(L.n, (v) => Math.round(v * 32767)), 3, true));
    yield; g.setAttribute('color', new THREE.BufferAttribute(Uint8Array.from(L.c, (v) => Math.round(Math.min(1, v) ** 2.0 * 255)), 3, true));
    g.setAttribute('uv2o', new THREE.BufferAttribute(new Float32Array(L.u), 2));
    yield; g.setIndex(L.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(L.i), 1) : new THREE.BufferAttribute(new Uint16Array(L.i), 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materiau);
    m.name = 'maisons'; m.castShadow = m.receiveShadow = true;
    m.userData.c = [L.x / L.k, L.z / L.k]; m.userData.noTile = m.userData.noCull = true;
    ctx.scene.add(m); ctx.taggables?.push(m); meshes.push(m);
    L.p.length = L.n.length = L.c.length = L.u.length = L.i.length = 0;
  }
  }
  const dedans = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };
  /** un bâtiment à moins de `m` mètres ? */
  const pres = (x, z, m = 0) => {
    for (let a = Math.floor((x - m) / CASE); a <= Math.floor((x + m) / CASE); a++) for (let d = Math.floor((z - m) / CASE); d <= Math.floor((z + m) / CASE); d++) {
      for (const c of cases.get(a * 65536 + d) ?? []) {
        if (x < c.x0 - m || x > c.x1 + m || z < c.z0 - m || z > c.z1 + m) continue;
        if (dedans(c.ring, x, z)) return true;
        if (m) for (let i = 0; i < c.ring.length; i++) { const [ax, az] = c.ring[i], [bx, bz] = c.ring[(i + 1) % c.ring.length], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); if (Math.hypot(x - ax - ux * t, z - az - uz * t) < m) return true; }
      }
    }
    return false;
  };
  // MURS EN COLLISION à l'approche (une case de 32 m à la fois, jamais retirée) : 240 000 murs d'un
  // coup coûtaient des dizaines de Mo pour des villages où l'on n'ira pas
  const poses = new Set();
  const approcher = (x, z, R = 260) => {
    for (let a = Math.floor((x - R) / CASE); a <= Math.floor((x + R) / CASE); a++) for (let d = Math.floor((z - R) / CASE); d <= Math.floor((z + R) / CASE); d++) {
      for (const c of cases.get(a * 65536 + d) ?? []) {
        if (poses.has(c)) continue;
        poses.add(c);
        for (let i = 0; i < c.ring.length; i++) {
          const [ax, az] = c.ring[i], [bx, bz] = c.ring[(i + 1) % c.ring.length];
          ctx.colliders.push({ minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, minY: c.y0, maxY: c.y1 + 0.6, seg: [ax, az, bx, bz] });
        }
      }
    }
  };
  return { meshes, pres, approcher, n: nB, clochers: colonnes };
}
