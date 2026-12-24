// Outils de l'aiguille du Midi (aiguilleMidi.js, musee.js) : un petit atelier
// de maillage en coordonnées MONDE (triangles à plat, couleurs de sommets,
// une seule géométrie à la fin) et les deux matières — granite, neige posée.
import * as THREE from 'three';
import { LUM_PARS } from './montLumiere.js';

// bruit de valeur 3D (déterministe), 0 à 1
const h3 = (x, y, z, s) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function bruit3(x, y, z, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi), w = f(z - zi), l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => h3(xi + i, yi + j, zi + k, s);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

export class Maille {
  constructor() { this.p = []; this.c = []; }
  get n() { return this.p.length / 3; }
  tri(a, b, c, col = null) { this.p.push(...a, ...b, ...c); if (col) this.c.push(...col, ...col, ...col); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  quadC(a, b, c, d, ca, cb, cc, cd) { this.p.push(...a, ...b, ...c, ...a, ...c, ...d); this.c.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd); }
  // huit coins : b0..b3 (dessous, dans l'ordre), h0..h3 (dessus)
  coins(b, h, col) {
    this.quad(b[0], b[1], b[2], b[3], col); this.quad(h[0], h[3], h[2], h[1], col);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(b[i], h[i], h[j], b[j], col); }
  }
  pave(x0, x1, y0, y1, z0, z1, col) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    this.coins([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], col);
  }
  boite(x, y, z, w, h, d, col, yaw = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), q = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + (a * c + b * s) / 2, z + (-a * s + b * c) / 2]);
    this.coins(q.map(([a, b]) => [a, y - h / 2, b]), q.map(([a, b]) => [a, y + h / 2, b]), col);
  }
  // barre de section carrée `e` de a à b
  barre(a, b, e, col) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = d.map((v) => v / l);
    let r = Math.abs(u[1]) > 0.95 ? [1, 0, 0] : [-u[2], 0, u[0]];
    const lr = Math.hypot(...r); r = r.map((v) => (v / lr) * e / 2);
    const t = [u[1] * r[2] - u[2] * r[1], u[2] * r[0] - u[0] * r[2], u[0] * r[1] - u[1] * r[0]];
    const q = (p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + r[0] * i + t[0] * j, p[1] + r[1] * i + t[1] * j, p[2] + r[2] * i + t[2] * j]);
    this.coins(q(a), q(b), col);
  }
  // dalle posée sous le quadrilatère a b c d (épaisseur ep)
  ruban(a, b, c, d, ep, col) { this.coins([a, b, c, d].map((p) => [p[0], p[1] - ep, p[2]]), [a, b, c, d], col); }
  // le même, monté de h au-dessus de sa base
  pan(a, b, c, d, h, col) { this.coins([a, b, c, d], [a, b, c, d].map((p) => [p[0], p[1] + h, p[2]]), col); }
  cylindre(x, y, z, r, h, n, col, axe = 'y') {
    const q = (a, v) => { const c = Math.cos(a) * r, s = Math.sin(a) * r; return axe === 'y' ? [x + c, y + v, z + s] : axe === 'x' ? [x + v, y + c, z + s] : [x + c, y + s, z + v]; };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      this.quad(q(a, -h / 2), q(b, -h / 2), q(b, h / 2), q(a, h / 2), col);
      for (const v of [-h / 2, h / 2]) { const m = axe === 'y' ? [x, y + v, z] : axe === 'x' ? [x + v, y, z] : [x, y, z + v]; this.tri(m, q(a, v), q(b, v), col); }
    }
  }
  disque(p, d, r, n, col) { // parabole : disque creux tourné vers d (horizontal)
    const t = [-d[2], 0, d[0]], q = (a, k, e) => [p[0] + t[0] * Math.cos(a) * r * k + d[0] * e, p[1] + Math.sin(a) * r * k, p[2] + t[2] * Math.cos(a) * r * k + d[2] * e];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; this.quad(q(a, 0.5, 0.02), q(b, 0.5, 0.02), q(b, 1, 0.17), q(a, 1, 0.17), col); this.tri(q(a, 0, -0.03), q(a, 0.5, 0.02), q(b, 0.5, 0.02), col); }
  }
  // géométrie three.js quelconque, placée par une matrice
  geometrie(g, m, col) {
    const k = g.index ? g.toNonIndexed() : g;
    if (m) k.applyMatrix4(m);
    const a = k.attributes.position.array, cc = k.attributes.color?.array;
    for (let i = 0; i < a.length; i++) this.p.push(a[i]);
    for (let i = 0; i < a.length / 3; i++) if (cc) this.c.push(cc[i * 3], cc[i * 3 + 1], cc[i * 3 + 2]); else this.c.push(...col);
  }
  ajouter(m) { for (const v of m.p) this.p.push(v); for (const v of m.c) this.c.push(v); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    if (this.c.length === this.p.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.p = []; this.c = [];
    return g;
  }
}

// (coordonnées ramenées à l'aiguille : à 5 km de l'origine du monde le hachage
// perdait ses décimales, le bruit sortait en tirets)
const BRUIT = `
  #define aP (vMW - vec3(1390.0, 3777.0, 5009.0))
  float aH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float aN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(aH(i), aH(i + vec2(1, 0)), f.x), mix(aH(i + vec2(0, 1)), aH(i + vec2(1, 1)), f.x), f.y); }`;
const POS = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vMW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvMW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
};

// GRANITE du massif : piliers gris et ocre (la protogine rouit au soleil),
// fissures verticales, dalles, neige sur les vires. Ombre des versants du
// relief au pied, pleine lumière en haut (la carte ne connaît que le relief).
export function roche(lum, port) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  m.defines = { NO_SNOW: '' };
  m.customProgramCacheKey = () => 'aiguille-roche3';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lum.U, { uPortA: { value: port.a }, uPortB: { value: port.b } });
    POS(sh);
    sh.vertexShader = sh.vertexShader.replace('varying vec3 vMW;', 'varying vec3 vMW; attribute vec3 aNd; varying vec3 vNd;').replace('#include <project_vertex>', '#include <project_vertex>\nvNd = aNd * 2.0 - 1.0;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(mix(normal, normalize((viewMatrix * vec4(vNd, 0.0)).xyz), 0.42)); // facettes adoucies : du granite, pas du papier froissé`)
      .replace('#include <common>', `#include <common>\nvarying vec3 vMW; varying vec3 vNd; uniform vec4 uPortA, uPortB; vec2 aLumV;${BRUIT}${LUM_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vMW.xz - uPortA.xy;
          if (vMW.y > uPortB.z && vMW.y < uPortB.w && abs(dot(q, uPortA.zw)) < uPortB.x && abs(dot(q, vec2(-uPortA.w, uPortA.z))) < uPortB.y) discard; }
        {
          vec3 N = normalize(cross(dFdx(vMW), dFdy(vMW)));
          vec3 Nl = normalize(vNd);
          vec2 q = abs(Nl.x) > abs(Nl.z) ? aP.zy : vec2(aP.x + 31.7, aP.y);
          float px = max(length(dFdx(vMW)), length(dFdy(vMW))), fin = 1.0 - smoothstep(0.12, 0.6, px);
          // protogine : blocs gris nuancés facette par facette, plaques ocre,
          // fissures et dièdres sombres, coulures ; rien d'un bardage régulier
          float loin = 1.0 - smoothstep(0.2, 1.2, px);
          vec2 w = q + vec2(aN(q * 0.11 + 2.0), aN(q * 0.09 + 7.0)) * 7.0;
          float masse = aN(w * vec2(0.13, 0.055)) * 0.65 + aN(w * vec2(0.42, 0.2) + 9.0) * 0.35;
          float grain = mix(0.5, aN(q * 6.0) * 0.45 + aN(q * 17.0) * 0.55, fin);
          float bloc = aH(floor(N.xz * 6.0 + 11.0) + floor(N.y * 5.0) * 3.7);
          float f1 = abs(fract(w.x * 0.17 + aN(w * vec2(0.2, 0.06)) * 1.3) - 0.5), f2 = abs(fract((w.y + w.x * 0.35) * 0.085 + aN(w * 0.14 + 4.0)) - 0.5);
          float fente = mix(1.0, smoothstep(0.0, 0.028, f1) * (0.45 + 0.55 * smoothstep(0.0, 0.02, f2)), 0.35 + 0.65 * loin);
          vec3 gris = mix(vec3(0.17, 0.175, 0.19), vec3(0.45, 0.445, 0.44), masse);
          vec3 ocre = mix(vec3(0.27, 0.19, 0.135), vec3(0.53, 0.42, 0.32), masse);
          float o = smoothstep(0.5, 0.74, aN(w * vec2(0.05, 0.03) + 3.0)) * (0.4 + 0.45 * smoothstep(-0.4, 0.8, N.z - N.x * 0.4));
          vec3 col = mix(gris, ocre, o) * (0.6 + 0.4 * fente) * (0.76 + 0.48 * grain) * (0.84 + 0.32 * bloc);
          // neige sur les vires et dans les couloirs : bords déchiquetés par le vent
          float nn = (aN(q * vec2(0.55, 0.9) + 4.0) - 0.5) * 0.5 + (aN(q * 2.6) - 0.5) * 0.26 * loin;
          float ny = mix(N.y, Nl.y, 0.6);
          float neige = smoothstep(0.30, 0.46, ny + nn * 0.62);
          neige = max(neige, smoothstep(0.62, 0.74, aN(q * vec2(0.4, 0.09) + 21.0) + nn * 0.35) * smoothstep(-0.02, 0.2, ny) * 0.92);
          col = mix(col, vec3(0.84, 0.865, 0.90), neige);
          diffuseColor.rgb = col;
        }
        aLumV = mix(mLum(vMW), vec2(1.0), smoothstep(3755.0, 3795.0, vMW.y));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse *= aLumV.r;
        reflectedLight.indirectDiffuse *= mix(1.0, aLumV.g, 0.8);`);
  };
  return m;
}

// neige posée sur tout ce qui regarde le ciel (toits, lisses, rebords) : à
// cette altitude elle ne fond guère
export function neigeDessus(m) {
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.customProgramCacheKey = () => 'aiguille-neige3';
  m.onBeforeCompile = (sh) => {
    POS(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMW;${BRUIT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 N = normalize(cross(dFdx(vMW), dFdy(vMW)));
          float k = smoothstep(0.55, 0.8, N.y) * (0.82 + 0.18 * smoothstep(0.2, 0.5, aN(aP.xz * 0.8)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.915), k); }`);
  };
  return m;
}

// CAILLEBOTIS d'acier : mailles de 6 × 3 cm et joints de panneaux dessinés en
// coordonnées monde (effacés quand elles tiennent sous le pixel), givre et
// neige tassée par plaques. Seulement sur le gris des tabliers.
export function caillebotis(m) {
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.customProgramCacheKey = () => 'aiguille-grille2';
  m.onBeforeCompile = (sh) => {
    POS(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMW;${BRUIT}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 N = normalize(cross(dFdx(vMW), dFdy(vMW)));
          float g = step(abs(vColor.r - 0.27), 0.012) * step(0.7, N.y);
          float px = max(length(dFdx(vMW.xz)), length(dFdy(vMW.xz)));
          vec2 a = abs(fract(aP.xz / vec2(0.066, 0.034)) - 0.5);
          float maille = mix(0.74, 0.34 + 0.86 * step(0.29, max(a.x, a.y * 0.92)), 1.0 - smoothstep(0.006, 0.022, px));
          vec2 p = abs(fract(aP.xz / vec2(1.02, 2.04)) - 0.5);
          float joint = 1.0 - 0.55 * step(0.488, max(p.x, p.y + 0.006)) * (1.0 - smoothstep(0.03, 0.12, px));
          vec3 c = diffuseColor.rgb * maille * joint * (0.88 + 0.24 * aN(aP.xz * 0.5));
          float t = aN(aP.xz * 0.42 + 5.0) * 0.7 + aN(aP.xz * 2.1) * 0.3;
          c = mix(c, vec3(0.80, 0.83, 0.87), smoothstep(0.6, 0.72, t) * (0.5 + 0.5 * smoothstep(0.2, 0.7, aN(aP.xz * 9.0))));
          diffuseColor.rgb = mix(diffuseColor.rgb, c, g); }`);
  };
  return m;
}
