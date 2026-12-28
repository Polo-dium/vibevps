// L'AUTOROUTE : MATIÈRES ET VOLUMES d'un kilomètre de route (28/12/2026). Tout ce qui se répète est dans UN maillage par
// kilomètre (`Lot` : glissières, murets, viaducs, têtes de tunnel, bornes) ou instancié (arbres, maisons). Le marquage
// n'est pas une géométrie : la chaussée le dessine d'après l'écart à l'axe. Repère : celui du morceau (origine O).
import * as THREE from 'three';
import { AIR_U, AIR_PARS, airDe, NEIGE_U, NEIGE_PARS } from '../render/air.js';
import { largeTube } from './autorouteTrace.js';
import { tunnelDecor } from './tunnelDecor.js';

export const TIRET = 12.8, PAS_TUBE = 12.8; // 1 024 m en tient un nombre entier : le motif ne saute pas d'un morceau à l'autre
const BRUIT = `float rH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float rN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + 1.0), f.x), f.y); }`;

let mCh = null;
/** aV : écart à l'axe, abscisse dans le morceau, écart de l'autre chaussée, largeur des voies ; aW : tunnel, pont, bord droit, bord gauche */
export function matiereChaussee() {
  if (mCh) return mCh;
  const m = mCh = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); m.defines = { NO_SNOW: '' }; m.userData.noSeason = m.userData.air = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, AIR_U, NEIGE_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aV, aW; attribute vec2 aM; varying vec2 vMu; varying vec4 vV, vW; varying vec3 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvV = aV; vW = aW; vMu = aM; vP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vV, vW; varying vec2 vMu; varying vec3 vP; ${AIR_PARS} ${NEIGE_PARS} ${BRUIT}
      float trait(float x, float w, float px) { return clamp((w * 0.5 - abs(x)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px + 0.15); }
      float tiret(float s, float per, float len, float ps) { float f = fract(s / per) * per; return mix(clamp(f / ps + 0.5, 0.0, 1.0) * clamp((len - f) / ps + 0.5, 0.0, 1.0), len / per, smoothstep(0.25, 0.8, ps / per)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ec = vV.z, ch = vV.w, X = vV.x, s = vV.y, dbl = step(4.0, ec), autre = dbl * step(X, -0.5 * ec), x = mix(X, -(X + ec), autre), h = 0.5 * ch;
        float px = max(length(vec2(dFdx(X), dFdy(X))), 1e-3), ps = max(length(vec2(dFdx(s), dFdy(s))), 1e-3), n = max(1.0, floor(ch / 3.5 + 0.5)), lw = ch / n;
        // enrobé : gravillons de près, bandes de roulement plus sombres, reprises de chantier
        float g = (rN(vec2(X, s) * 38.0) - 0.5) * (1.0 - smoothstep(0.012, 0.06, max(px, ps))), nn = rN(vec2(X * 0.35, s * 0.045 + autre * 40.0)), pl = step(0.72, rN(vec2(floor((x + h) / lw) * 7.3 + autre * 31.0, floor(s / 128.0) * 3.7)));
        float vx = (fract((x + h) / lw) - 0.5) * lw, roul = smoothstep(0.55, 0.0, abs(abs(vx) - 0.85)) * step(abs(x), h);
        vec3 c = vec3(0.128, 0.130, 0.137) * (0.92 + 0.22 * nn) * mix(1.0, 0.80, pl) * (1.0 - 0.13 * roul) * (1.0 + g * 0.75);
        c = mix(c, vec3(0.165, 0.165, 0.168) * (0.94 + 0.16 * nn + g * 0.7), smoothstep(h + 0.15, h + 0.35, x) * dbl); // bande d'arrêt, plus claire
        float tpc = dbl * smoothstep(-h - 0.75, -h - 0.95, x) * (1.0 - vW.x) * (1.0 - vW.y); // terre-plein
        float bord = max(smoothstep(0.0, 0.25, X - vW.z), smoothstep(0.0, 0.25, -X - vW.w)) * (1.0 - vW.x) * (1.0 - vW.y);
        vec3 terre = mix(vec3(0.225, 0.205, 0.170), vec3(0.120, 0.135, 0.062), smoothstep(0.35, 0.65, rN(vec2(X * 1.3, s * 0.4)) + 0.15)) * (0.85 + 0.3 * rN(vec2(X, s) * 6.0));
        c = mix(c, terre, max(tpc, bord)); c = mix(c, vec3(0.40, 0.39, 0.365) * (0.85 + 0.25 * rN(vec2(s * 0.7, X * 5.0))), dbl * step(abs(X + 0.5 * ec), vMu.x) * smoothstep(0.5, 0.9, abs(vMu.y)) * (1.0 - vW.x)); // chaussées décalées : mur de béton entre les deux
        // marquage : rive droite 39 / 13, rive gauche continue, voies en traits de 3 m
        float k = clamp(floor((x + h) / lw + 0.5), 1.0, n - 1.0), b = 0.0;
        if (n > 1.5) b = max(b, trait(x + h - k * lw, 0.16, px) * tiret(s, ${TIRET.toFixed(1)}, 3.2, ps));
        b = max(b, trait(x - h, 0.23, px) * mix(1.0, tiret(s, 51.2, 38.4, ps), dbl)); b = max(b, trait(x + h, 0.21, px));
        c = mix(c, vec3(0.74, 0.74, 0.70) * (0.86 + 0.2 * rN(vec2(X * 9.0, s * 3.0))), b * 0.92);
        diffuseColor.rgb = c;`)
      .replace('#include <opaque_fragment>', `
        { float q = (fract(s / ${PAS_TUBE.toFixed(1)}) - 0.5) * ${PAS_TUBE.toFixed(1)}; outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.0, 0.90, 0.74) * (0.75 + 2.1 * exp(-q * q / 9.0) * (0.45 + 0.55 * smoothstep(0.5, 4.5, abs(x)))), vW.x); }
        #include <opaque_fragment>`)
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        gl_FragColor.rgb = neigeVue(gl_FragColor.rgb, 1.0, (max(tpc, bord) * 0.8 + 0.06 * nn) * (1.0 - vW.x));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirTon, airK(vP) * (1.0 - vW.x));`);
  };
  m.customProgramCacheKey = () => 'autoroute-chaussee';
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
  return m;
}

let mLot = null;
export function matiereLot() {
  if (mLot) return mLot;
  const m = mLot = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.userData.noSeason = m.userData.air = true; m.defines = { NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, AIR_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${AIR_PARS} ${BRUIT}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float q = max(length(dFdx(vP)), length(dFdy(vP))); diffuseColor.rgb *= 0.90 + 0.2 * mix(rN(vec2(vP.x + vP.z, vP.y) * 1.7), 0.5, smoothstep(0.2, 0.8, q)); }')
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${airDe('vP')}`);
  };
  m.customProgramCacheKey = () => 'autoroute-lot'; return m;
}

/** faces à plat, une couleur chacune */
export class Lot {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  quad(a, b, c, d, col) { // sens direct vu de dehors
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, k = this.p.length / 3; x /= l; y /= l; z /= l;
    this.p.push(...a, ...b, ...c, ...d); for (let e = 0; e < 4; e++) { this.n.push(x, y, z); this.c.push(col[0], col[1], col[2]); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, col) { this.quad(a, b, c, c, col); }
  geo() {
    if (!this.p.length) return null; const g = new THREE.BufferGeometry(), N = new Int8Array(this.n.length / 3 * 4), C = new Uint8Array(this.c.length / 3 * 4);
    for (let k = 0; k * 3 < this.n.length; k++) for (let e = 0; e < 3; e++) { N[k * 4 + e] = this.n[k * 3 + e] * 127; C[k * 4 + e] = Math.min(255, this.c[k * 3 + e] * 255); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}
export const ACIER = [0.47, 0.49, 0.51], BETON = [0.52, 0.51, 0.48], BETON2 = [0.40, 0.395, 0.375], BLANC = [0.8, 0.8, 0.78], ROUGE = [0.62, 0.05, 0.04], SOMBRE = [0.16, 0.17, 0.18];

/** où passent les barrières, d'après les largeurs du point : droite, gauche, et le terre-plein (une ou deux lignes) */
export function barrieres(p, tunnel) {
  if (tunnel) { const w = largeTube(p) - 0.35; return p.ec > 4 ? [w, -w, -p.ec + w, -p.ec - w] : [w, -w]; }
  const L = [p.dr - 0.3, -p.ga + 0.3]; if (p.ec > 4) { const g = Math.abs(p.oy) > 0.9 ? 1.05 : 1.5; if (p.ec - p.ch < 9 && g === 1.5) L.push(-p.ec / 2); else L.push(-p.ch / 2 - g, -p.ec + p.ch / 2 + g); } return L;
}

/** volumes d'un kilomètre : glissières, muret central, viaducs, têtes de tunnel. `au(s)` → { P(d, h), p } dans le repère du morceau */
export function* batirLot(T, s0, s1, au, sol) {
  const L = new Lot(), PAS = 8, Q = []; for (let s = s0; s < s1 - 0.1; s += PAS) Q.push(s); Q.push(s1);
  const A = Q.map((s) => { const a = au(s); a.s = s; a.pont = T.pont(s); return a; });
  for (let k = 0; k < A.length - 1; k++) {
    if ((k & 7) === 7) yield;
    const a = A[k], b = A[k + 1], m = (a.s + b.s) / 2; if (T.tunnel(m)) continue; const pont = a.pont && b.pont, h = (q, d) => T.chaussee(d, q.p) - q.p.y;
    const ligne = (da, db, y0, y1, ep, col) => { // lisse d'une barrière : face vers la route, dos, dessus
      const ha = h(a, da), hb = h(b, db); L.quad(a.P(da, ha + y0), b.P(db, hb + y0), b.P(db, hb + y1), a.P(da, ha + y1), col); if (ep) { L.quad(a.P(da + ep, ha + y0), b.P(db + ep, hb + y0), b.P(db + ep, hb + y1), a.P(da + ep, ha + y1), col); L.quad(a.P(da, ha + y1), b.P(db, hb + y1), b.P(db + ep, hb + y1), a.P(da + ep, ha + y1), col); }
    };
    const poteau = (q, d, y1, l, col, y0 = -0.4) => { const hh = h(q, d); for (const [u, v, c, e] of [[-l, -l, l, -l], [l, -l, l, l], [l, l, -l, l], [-l, l, -l, -l]]) L.quad(q.P(d + u, hh + y0, v), q.P(d + c, hh + y0, e), q.P(d + c, hh + y1, e), q.P(d + u, hh + y1, v), col); };
    const Ba = barrieres(a.p), Bb = barrieres(b.p);
    for (let e = 0; e < Math.min(Ba.length, Bb.length); e++) {
      const da = Ba[e], db = Bb[e], sens = e === 0 || (e === 3) ? 1 : -1;
      if (e === 2 && Ba.length === 3) { // muret central en béton, évasé au pied
        for (const g of [1, -1]) { const ha = h(a, da), hb = h(b, db); let y = -0.1, w = 0.34; for (const [y1, w1] of [[0.08, 0.33], [0.32, 0.18], [0.86, 0.1]]) { L.quad(a.P(da + g * w, ha + y), b.P(db + g * w, hb + y), b.P(db + g * w1, hb + y1), a.P(da + g * w1, ha + y1), BETON); y = y1; w = w1; } }
        L.quad(a.P(da - 0.1, h(a, da) + 0.86), b.P(db - 0.1, h(b, db) + 0.86), b.P(db + 0.1, h(b, db) + 0.86), a.P(da + 0.1, h(a, da) + 0.86), BETON); continue;
      }
      if (pont && e < 2) { // garde-corps de viaduc : longrine de béton et trois lisses
        ligne(da, db, -0.3, 0.32, sens * 0.42, BETON); for (const y of [0.5, 0.78, 1.06]) ligne(da + sens * 0.18, db + sens * 0.18, y, y + 0.11, sens * 0.09, ACIER); poteau(a, da + sens * 0.24, 1.18, 0.06, ACIER, 0.3);
      } else { // glissière à deux ondes
        ligne(da, db, 0.44, 0.52, 0, ACIER); ligne(da - sens * 0.06, db - sens * 0.06, 0.52, 0.575, 0, [0.58, 0.6, 0.62]); ligne(da, db, 0.575, 0.625, 0, [0.36, 0.38, 0.4]); ligne(da - sens * 0.06, db - sens * 0.06, 0.625, 0.68, 0, [0.58, 0.6, 0.62]); ligne(da, db, 0.68, 0.76, 0, ACIER); poteau(a, da + sens * 0.09, 0.72, 0.05, SOMBRE);
      }
    }
    if (!pont && k % 6 === 0) for (const [d, g] of [[a.p.dr + 0.35, 1], [-a.p.ga - 0.35, -1]]) { poteau(a, d, 0.95, 0.07, BLANC); poteau(a, d - g * 0.02, 0.84, 0.075, ROUGE, 0.70); }
  }
  yield;
  // ---------- viaducs : une poutre-caisson par chaussée, piles hautes
  for (let k = 0; k < A.length - 1; k++) {
    const a = A[k], b = A[k + 1]; if (!(a.pont && b.pont) || T.tunnel((a.s + b.s) / 2)) continue; if ((k & 15) === 15) yield;
    const tabliers = (p) => (p.ec > 4 ? (p.ec - p.ch > 9 ? [[-p.ch / 2 - 2.2, p.dr + 0.3, 0], [-p.ga - 0.3, -p.ec + p.ch / 2 + 2.2, p.oy]] : [[-p.ga - 0.3, p.dr + 0.3, 0]]) : [[-p.ga - 0.3, p.dr + 0.3, 0]]), TA = tabliers(a.p), TB = tabliers(b.p); if (TA.length !== TB.length) continue;
    const prof = Math.min(sol(a.s, a.p.dr / 2, a.p) - a.p.y, sol(b.s, b.p.dr / 2, b.p) - b.p.y), H = prof < -14 ? Math.min(4.2, 2 + -prof * 0.05) : 1.5;
    TA.forEach(([g, d, o], e) => {
      const [g2, d2, o2] = TB[e], C = (g, d, o) => { const r = Math.min(2.6, (d - g) * 0.24); return [[d, o + 0.02], [d, o - 0.75], [d - r, o - 1.1], [d - r - 0.7, o - H], [g + r + 0.7, o - H], [g + r, o - 1.1], [g, o - 0.75], [g, o + 0.02]]; }, U = C(g, d, o), V = C(g2, d2, o2);
      for (let j = 0; j < 7; j++) L.quad(a.P(...U[j]), b.P(...V[j]), b.P(...V[j + 1]), a.P(...U[j + 1]), j === 0 || j === 6 ? BETON : j === 3 ? [0.26, 0.255, 0.245] : BETON2);
      // piles : portée selon la hauteur de la vallée
      const port = prof < -30 ? 64 : prof < -12 ? 48 : 24; if (Math.round(a.s) % port !== 8) return; const mi = (g + d) / 2, yb = o - H, ys = sol(a.s, mi, a.p) - a.p.y - 2; if (yb - ys < 2.5) return;
      const hp = yb - ys, w0 = Math.min(3.4, (d - g) * 0.26), w1 = w0 * (1 + hp * 0.006), e0 = 0.75 + hp * 0.008, e1 = e0 + hp * 0.012, pan = (y, w, q) => [[-w, -q * 0.6], [-w * 0.72, -q], [w * 0.72, -q], [w, -q * 0.6], [w, q * 0.6], [w * 0.72, q], [-w * 0.72, q], [-w, q * 0.6]].map(([u, v]) => a.P(mi + u, y, v)), bas = pan(ys, w1, e1), haut = pan(yb - 1.2, w0, e0), tete = pan(yb, w0 * 1.25, e0 * 1.3);
      for (let j = 0; j < 8; j++) { const j2 = (j + 1) % 8; L.quad(bas[j], bas[j2], haut[j2], haut[j], BETON2); L.quad(haut[j], haut[j2], tete[j2], tete[j], BETON); }
    });
  }
  yield;
  return L;
}

const ENROBE = [0.17, 0.172, 0.18], HERBE = [0.20, 0.23, 0.115];
/** les routes qui passent par-dessus, à leur vraie place : [abscisse, angle, largeur, hauteur] (index.json `dessus`) */
export function* batirDessus(T, J, s0, s1, au, sol, L) {
  for (const [s, an, w, h] of J.dessus ?? []) {
    if (s < s0 || s >= s1 || T.tunnel(s) || T.pont(s)) continue; const a = au(s), p = a.p, c = Math.cos(an), n = Math.sin(an), q = (u, e, y) => a.P(u * n + e * c, y, u * c - e * n), g = Math.sign(n) > 0 ? 1 : -1; if (p.de < p.ga + 20) continue;
    const u0 = -(p.ga + 7.5) / Math.abs(n), u1 = (p.dr + 7.5) / Math.abs(n), W = w / 2, b = h - 1.05, bo = (x0, x1, e0, e1, y0, y1, col, haut = col) => { const A = (u, e, y) => q(u * g, e, y); L.quad(A(x0, e0, y0), A(x1, e0, y0), A(x1, e0, y1), A(x0, e0, y1), col); L.quad(A(x1, e1, y0), A(x0, e1, y0), A(x0, e1, y1), A(x1, e1, y1), col); L.quad(A(x1, e0, y0), A(x1, e1, y0), A(x1, e1, y1), A(x1, e0, y1), col); L.quad(A(x0, e1, y0), A(x0, e0, y0), A(x0, e0, y1), A(x0, e1, y1), col); L.quad(A(x0, e0, y1), A(x1, e0, y1), A(x1, e1, y1), A(x0, e1, y1), haut); L.quad(A(x0, e1, y0), A(x1, e1, y0), A(x1, e0, y0), A(x0, e0, y0), [0.24, 0.24, 0.23]); };
    bo(u0, u1, -W, W, b, h, BETON, ENROBE); for (const e of [-W, W - 0.12]) { bo(u0, u1, e, e + 0.12, h, h + 0.22, BETON2); for (const y of [0.5, 0.75, 1.0]) bo(u0, u1, e + 0.03, e + 0.09, h + y, h + y + 0.05, ACIER); }
    const piles = [(p.dr + 1.6) / Math.abs(n), -(p.ga + 1.6) / Math.abs(n)]; if (p.ec - p.ch > 2.4) piles.push(-p.ec / 2 / Math.abs(n)); for (const u of piles) for (const e of w > 7 ? [-W * 0.55, W * 0.55] : [0]) bo(u - 0.35, u + 0.35, e - 0.45, e + 0.45, -1.2, b, BETON2); yield;
    for (const [ub, sg] of [[u1, 1], [u0, -1]]) { // remblai d'approche : il redescend vers le terrain
      let av = null; const N = 6; for (let k = 0; k <= N; k++) { const u = ub + sg * k * 13, d = u * Math.abs(n), dd = Math.max(-p.de + 2, Math.min(p.de - 2, d)), y0 = sol(s, dd, p) - p.y, y = Math.max(y0 + 0.1, h - (k * 13) * 0.075 * (k ? 1 : 0)), t = Math.max(0, y - y0) * 1.5 + 0.6, A = (e, yy) => q(u * g, e, yy), R = [A(-W - t, y0 - 0.5), A(-W, y), A(W, y), A(W + t, y0 - 0.5)]; if (av) { const V = sg > 0 ? [av, R] : [R, av]; for (let j = 0; j < 3; j++) L.quad(V[0][j], V[1][j], V[1][j + 1], V[0][j + 1], j === 1 ? ENROBE : HERBE); } else L.quad(...(sg > 0 ? [R[3], R[0], R[1], R[2]] : [R[0], R[3], R[2], R[1]]), BETON2); av = R; if (y <= y0 + 0.15 && k) break; } }
    yield;
  }
}

/** tubes d'un kilomètre (un par chaussée), et têtes de béton là où l'on entre ou sort */
export function* batirTubes(T, s0, s1, au, L) {
  const D = tunnelDecor(), V = [], N = [], UV = [], I = [], PAS = 8, n = D.prof.length; let avant = null;
  for (let s = s0; s < s1 + 0.1; s += PAS) {
    const dans = T.tunnel(Math.min(s, s1 - 0.01)) || T.tunnel(s - 0.01); if (!dans) { avant = null; continue; }
    const a = au(s), w = largeTube(a.p), axes = a.p.ec > 4 ? [[0, 0], [-a.p.ec, a.p.oy]] : [[0, 0]], ici = V.length / 3;
    for (const [d, o] of axes) for (let k = 0; k < n; k++) { V.push(...a.P(d + (D.prof[k][0] * w) / 5.6, o + D.prof[k][1])); N.push(0, 1, 0); UV.push(s / PAS_TUBE, D.perim[k] / D.PT); }
    if (avant && avant.n === axes.length && T.tunnel(s - PAS / 2)) for (let e = 0; e < axes.length; e++) for (let k = 0; k < n - 1; k++) { const p = avant.ici + e * n + k, q = ici + e * n + k; I.push(p, q, q + 1, p, q + 1, p + 1); }
    avant = { ici, n: axes.length }; if ((V.length / 3) % 1200 < 30) yield;
  }
  if (L) for (let i = Math.round(s0 / T.pas); i <= Math.round(s1 / T.pas); i++) { // têtes : posées sur un profil
    const s = i * T.pas, g = T.tunnel(s - 1), d = T.tunnel(s + 1); if (g === d || (s >= s1 && s1 < T.fin)) continue; yield;
    const a = au(s), w = largeTube(a.p), sens = d ? -1 : 1, dx = a.p.dr + 9, gx = -a.p.ga - 9, axes = a.p.ec > 4 ? [[0, 0], [-a.p.ec, a.p.oy]] : [[0, 0]], F = new THREE.Shape(); F.moveTo(gx, -1.5); F.lineTo(dx, -1.5); F.lineTo(dx - 4, 8.4); F.lineTo(dx - 7, 10.8); F.lineTo(gx + 7, 10.8); F.lineTo(gx + 4, 8.4); F.closePath();
    for (const [q, o] of axes) { const t = new THREE.Path(); D.prof.forEach(([u, v], k) => (k ? t.lineTo(q + (u * w) / 5.6, o + v) : t.moveTo(q + (u * w) / 5.6, o + v - 0.6))); t.lineTo(q + w, o - 0.6); t.closePath(); F.holes.push(t); }
    const G = new THREE.ShapeGeometry(F), p = G.attributes.position.array, x = G.index.array; for (let k = 0; k < x.length; k += 3) L.tri(...[0, 1, 2].map((e) => a.P(p[x[k + e] * 3], p[x[k + e] * 3 + 1], sens * 0.35)), BETON); G.dispose();
    const cour = [[gx, -1.5], [gx + 4, 8.4], [gx + 7, 10.8], [dx - 7, 10.8], [dx - 4, 8.4], [dx, -1.5]]; for (let k = 0; k < 5; k++) { const [u, v] = cour[k], [u2, v2] = cour[k + 1]; L.quad(a.P(u, v, sens * 1.1), a.P(u2, v2, sens * 1.1), a.P(u2, v2, -sens * 2.5), a.P(u, v, -sens * 2.5), [0.62, 0.61, 0.58]); L.quad(a.P(u, v, sens * 1.1), a.P(u2, v2, sens * 1.1), a.P(u2, v2 - 0.7, sens * 1.1), a.P(u, v - 0.7, sens * 1.1), [0.62, 0.61, 0.58]); }
    for (const [q, o] of axes) for (let k = 0; k < D.prof.length - 1; k++) { const [u, v] = D.prof[k], [u2, v2] = D.prof[k + 1], e = 1.12, f = w / 5.6, m = (y) => 3.4 + (y - 3.4) * e; L.quad(a.P(q + u * f, o + v, sens * 0.9), a.P(q + u2 * f, o + v2, sens * 0.9), a.P(q + u2 * f * e, o + (v2 > 3.4 ? m(v2) : v2), sens * 0.9), a.P(q + u * f * e, o + (v > 3.4 ? m(v) : v), sens * 0.9), [0.66, 0.65, 0.61]); L.quad(a.P(q + u * f, o + v, sens * 0.9), a.P(q + u2 * f, o + v2, sens * 0.9), a.P(q + u2 * f, o + v2, 0), a.P(q + u * f, o + v, 0), BETON2); }
  }
  if (!I.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

// ---------- maisons : une boîte et son toit, dessinés d'après quatre nombres
let mMai = null, gMai = null;
export function maisons(n) {
  if (!gMai) { // position.y : 0 pied, 1 gouttière, 2 faîtage
    const V = [], F = [], face = (a, b, c, d, f) => { for (const q of [a, b, c, a, c, d]) { V.push(...q); F.push(f); } }, B = (x, y, z) => [x, y, z];
    face(B(-1, 0, 1), B(1, 0, 1), B(1, 1, 1), B(-1, 1, 1), 0); face(B(1, 0, -1), B(-1, 0, -1), B(-1, 1, -1), B(1, 1, -1), 0); face(B(1, 0, 1), B(1, 0, -1), B(1, 1, -1), B(1, 1, 1), 1); face(B(-1, 0, -1), B(-1, 0, 1), B(-1, 1, 1), B(-1, 1, -1), 1);
    face(B(-1, 1, 1), B(1, 1, 1), B(1, 2, 0), B(-1, 2, 0), 2); face(B(1, 1, -1), B(-1, 1, -1), B(-1, 2, 0), B(1, 2, 0), 2); face(B(1, 1, 1), B(1, 1, -1), B(1, 2, 0), B(1, 2, 0), 1); face(B(-1, 1, -1), B(-1, 1, 1), B(-1, 2, 0), B(-1, 2, 0), 1);
    gMai = new THREE.BufferGeometry(); gMai.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); gMai.setAttribute('aF', new THREE.Float32BufferAttribute(F, 1)); gMai.computeVertexNormals();
    mMai = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide }); mMai.defines = { NO_SNOW: '' }; mMai.userData.noSeason = mMai.userData.air = true; mMai.userData.uNuitM = { value: 0 };
    mMai.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, AIR_U, NEIGE_U, { uNuitM: mMai.userData.uNuitM });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aF; attribute vec4 iT; varying vec3 vP, vM; varying vec4 vI; varying vec3 vToit;')
        .replace('#include <begin_vertex>', 'float faite = step(1.5, position.y), av = step(1.5, aF) * (1.0 - faite); vec3 transformed = vec3(position.x * (iT.x * 0.5 + step(1.5, aF) * 0.35), min(position.y, 1.0) * iT.y + faite * iT.z * iT.w * 0.5 - av * 0.35 * iT.w, position.z * (iT.z * 0.5 + av * 0.35)); vM = vec3(aF < 0.5 ? position.x * iT.x * 0.5 : position.z * iT.z * 0.5, transformed.y, aF); vI = vec4(iT.y, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453), iT.w, 0.0);')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vToit = instanceColor;').replace('#include <color_vertex>', '');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vM; varying vec4 vI; varying vec3 vToit; uniform float uNuitM; ${AIR_PARS} ${NEIGE_PARS} ${BRUIT}`)
        .replace('#include <color_fragment>', `float q = max(length(dFdx(vM.xy)), length(dFdy(vM.xy))), pres = 1.0 - smoothstep(0.12, 0.5, q), toit = step(1.5, vM.z), nuitF = 0.0; vec3 mur = mix(vec3(0.60, 0.54, 0.43), vec3(0.66, 0.63, 0.57), vI.y); mur = mix(mur, vec3(0.56, 0.45, 0.32), step(0.8, vI.y));
          vec2 c = vec2(vM.x / 2.6 + 20.5, vM.y / 2.75), f = fract(c); float fen = step(0.30, f.x) * step(f.x, 0.70) * step(0.30, f.y) * step(f.y, 0.80) * step(vM.y, vI.x - 0.4) * step(0.0, vM.y), al = step(0.62, rH(floor(c) + floor(vI.y * 97.0)));
          float volet = (step(0.14, f.x) - step(0.30, f.x) + step(0.70, f.x) - step(0.86, f.x)) * step(0.28, f.y) * step(f.y, 0.82) * step(vM.y, vI.x - 0.4) * step(0.0, vM.y);
          mur = mix(mur, vec3(0.10, 0.12, 0.14), fen * mix(0.22, 1.0, pres)); mur = mix(mur, mix(vec3(0.20, 0.27, 0.22), vec3(0.32, 0.18, 0.12), step(0.5, vI.y)), volet * mix(0.2, 1.0, pres)); nuitF = fen * al * (1.0 - toit);
          vec3 t = pow(max(vToit, vec3(0.02)), vec3(2.2)) * 1.25; t *= 0.92 + 0.16 * mix(0.5, step(0.5, fract(vM.y * 3.2)), pres); diffuseColor.rgb = mix(mur, t, toit);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.70, 0.36) * nuitF * uNuitM * 0.8;')
        .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\ngl_FragColor.rgb = neigeVue(gl_FragColor.rgb, toit, 0.94);\n${airDe('vP')}`);
    };
    mMai.customProgramCacheKey = () => 'autoroute-maison';
  }
  const im = new THREE.InstancedMesh(gMai.clone(), mMai, n); im.geometry.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); return im;
}
export const nuitMaisons = (k) => { if (mMai) mMai.userData.uNuitM.value = k; };

