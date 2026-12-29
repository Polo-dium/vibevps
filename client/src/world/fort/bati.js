// Atelier du fort (24/12/2026) : chaque salle = UN maillage à lumière CUITE (aucune vraie lampe), un seul
// programme de shader pour tout le fort. `Coque` accumule murs, voûtes et meubles, calcule l'éclairement de
// chaque sommet d'après les plafonniers de la salle (plus une ombre dans les angles), et le shader ajoute la
// matière (béton banché, roche, sol ciré, tôle, carrelage) et le REFLET des plafonniers dans les sols cirés :
// le rayon réfléchi est coupé avec le plafond, dont on connaît le dessin des lampes. Uv en mètres.
import { decGLSL } from '../decale.js';
import * as THREE from 'three';

export const M = { beton: 0, cire: 1, roche: 2, tole: 3, lueur: 4, uni: 5, carreau: 6, grille: 7, bois: 8, voyant: 9 };
export const TOUR = '4.4'; // vitesse des gyrophares (rad/s), murs et faisceaux (effets.js)
export const K = 4; // plage des couleurs cuites (0 à 4), rangées sur 16 bits

const GRIS = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); GRIS.needsUpdate = true;
const COMMUN = { uT: { value: 0 }, uTexB: { value: GRIS }, uTexR: { value: GRIS }, uOeil: { value: new THREE.Vector3() } };
export const horloge = COMMUN.uT;
let textures = false;
export function chargerTextures(aniso = 4) {
  if (textures) return;
  textures = true;
  const L = new THREE.TextureLoader();
  for (const [u, nom] of [['uTexB', 'trottoir'], ['uTexR', 'pierre']]) {
    L.load(`/matieres/${nom}_c.webp`, (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; COMMUN[u].value = t; });
  }
}

const PARS = `
  varying vec3 vP, vNf; varying vec2 vQ; varying vec3 vCuit; varying vec2 vFx;
  uniform float uT, uAl, uJus, uMot; uniform sampler2D uTexB, uTexR; uniform vec3 uOeil, uLum, uLc, uMur; uniform vec4 uLt, uLs, uBo, uGy; uniform float uPl;
  // GYROPHARES : deux taches rouges opposées qui font le tour de la salle (uGy : centre, pas en x et en z), alerte pleine seulement
  float fGyro(vec3 p) { if (uAl < 0.55) return 0.0; vec2 d = p.xz - uGy.xy; d -= uGy.zw * floor(d / uGy.zw + 0.5); float a = atan(d.y, d.x) - uT * ${TOUR}, r = length(d), R = min(26.0, 0.5 * min(uGy.z, uGy.w)); return pow(abs(cos(a)), 22.0) * smoothstep(0.6, 3.0, r) * (1.0 - smoothstep(0.4 * R, R, r)) * smoothstep(0.55, 1.0, uAl); }
  float fH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float fN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1, 0)), f.x), mix(fH(i + vec2(0, 1)), fH(i + vec2(1, 1)), f.x), f.y); }
  // ce que voit un rayon réfléchi : les plafonniers, sinon plafond et murs sombres
  vec3 fReflet(vec3 p, vec3 r, float flou) {
    float ry = max(r.y, 0.02), t = (uPl - p.y) / ry; vec2 h = p.xz + r.xz * t;
    vec2 e = max(uBo.xy - h, h - uBo.zw); float dehors = max(e.x, e.y);
    float b = 0.05 + flou * (0.6 + t * 0.35), m;
    if (uMot > 0.5) m = smoothstep(uLs.x + b, uLs.x - b * 0.4, abs(length(h - uLt.xy) - uLt.z));
    else { vec2 q = (h - uLt.xy) / uLt.zw; q = (q - floor(q + 0.5)) * uLt.zw; vec2 d = abs(q) - uLs.xy; m = (1.0 - smoothstep(-b * 0.4, b, d.x)) * (1.0 - smoothstep(-b * 0.4, b, d.y)); }
    m *= 1.0 - smoothstep(-0.2, 0.4 + b, dehors);
    vec3 mur = uMur * (0.55 + 0.45 * smoothstep(30.0, 0.0, dehors));
    return mix(mur, uLc / (1.0 + flou * 2.2), m) * step(-0.02, r.y);
  }`;
const CORPS = `
  {
    vec2 q = vQ; float m = floor(vFx.x + 0.5), px = max(length(dFdx(q)), length(dFdy(q))), pres = 1.0 - smoothstep(0.010, 0.045, px), moyen = 1.0 - smoothstep(0.05, 0.25, px);
    vec3 c = vCuit * ${K.toFixed(1)}; float g = 0.0, flou = 0.0; vec3 em = vec3(0.0); vec2 gN = vec2(0.0);
    if (m < 0.5) { // BÉTON BANCHÉ : panneaux de 2,40 × 1,20, trous d'écarteurs, coulures
      float t = dot(texture2D(uTexB, q / 2.7).rgb, vec3(0.333)), t2 = dot(texture2D(uTexB, q.yx / 11.3 + 0.37).rgb, vec3(0.333));
      c *= 0.55 + 0.52 * (t * 0.7 + t2 * 1.0) / 0.85;
      vec2 p = q / vec2(2.4, 1.2), f = fract(p), bd = min(f, 1.0 - f) * vec2(2.4, 1.2); float id = fH(floor(p));
      c *= 0.93 + 0.14 * id;
      c *= 1.0 - 0.42 * moyen * (1.0 - smoothstep(0.004, 0.018 + px, min(bd.x, bd.y)));
      vec2 tr = abs(abs(f - 0.5) * vec2(2.4, 1.2) - vec2(0.72, 0.32)); float d = length(tr);
      c *= 1.0 - 0.75 * pres * (1.0 - smoothstep(0.018, 0.026 + px, d));
      c *= 1.0 - 0.22 * smoothstep(0.55, 0.85, fN(vec2(q.x * 1.7, q.y * 0.16))) * step(abs(vNf.y), 0.6);
    } else if (m < 1.5) { // SOL CIRÉ : résine, joints de dilatation, traces de roues
      float t = dot(texture2D(uTexB, q / 5.3).rgb, vec3(0.333)), u = fN(q * 0.55), v = fN(q * vec2(0.24, 3.1));
      c *= 0.80 + 0.30 * t + 0.10 * (u - 0.5); vec2 f = abs(fract(q / 6.0) - 0.5) * 6.0;
      c *= 1.0 - 0.45 * moyen * smoothstep(2.982 - px, 2.994, max(f.x, f.y));
      g = 0.85 - 0.45 * u * v; flou = 0.06 + 0.32 * u * u; gN = (vec2(fN(q * 1.9), fN(q * 1.9 + 7.0)) - 0.5) * 0.012;
    } else if (m < 2.5) { // ROCHE : gros bancs, relief éclairé d'en haut
      // roche abattue : éclats à facettes (cellules), chacune penchée à sa façon et éclairée d'en haut
      float a = dot(texture2D(uTexR, q / 3.1).rgb, vec3(0.333)), b = dot(texture2D(uTexR, (q + vec2(0.0, 0.05)) / 3.1).rgb, vec3(0.333)), tot = 0.0, bord = 1.0;
      for (int k = 0; k < 2; k++) { float ech = k == 0 ? 0.62 : 1.9; vec2 w = q * vec2(1.0, 1.35) * ech + 0.5 * vec2(fN(q * 0.9), fN(q * 0.9 + 9.0)) + float(k) * 17.0, i = floor(w), f = fract(w); float d1 = 9.0, d2 = 9.0; vec2 id = i, r1 = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = g + vec2(fH(i + g), fH(i + g + 31.0)) - f; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; id = i + g; r1 = o; } else if (d < d2) d2 = d; }
        float pk = k == 0 ? 1.0 : moyen, inc = fH(id + 3.0) - 0.42; tot += pk * (k == 0 ? 0.52 : 0.26) * (inc + 0.9 * r1.y * (fH(id + 7.0) - 0.2) + 0.5 * r1.x * (fH(id + 11.0) - 0.5)); bord *= 1.0 - pk * (k == 0 ? 0.34 : 0.16) * smoothstep(0.09, 0.0, sqrt(d2) - sqrt(d1)) * smoothstep(0.42, 0.75, fN(q * 0.7 + 21.0)); }
      c *= (0.42 + 0.95 * a) * (0.84 + 0.32 * fN(q * 0.13)) * bord * clamp(1.0 + tot + 3.0 * (a - b) * pres, 0.35, 1.6);
      c *= mix(vec3(0.94, 0.98, 1.04), vec3(1.12, 0.98, 0.80), smoothstep(0.35, 0.75, fN(vec2(q.x * 0.10, q.y * 0.42 + fN(q * 0.2) * 1.5))));
    } else if (m < 3.5) { // TÔLE PEINTE
      c *= 0.94 + 0.12 * fN(q * 6.0); g = 0.42; flou = 0.5;
    } else if (m < 4.5) { // LUEUR (obéit à l'éclairage de la salle)
      em = c * uLum * mix(vec3(1.0), vec3(1.5, 0.10, 0.05) * uJus, uAl); c = vec3(0.0);
    } else if (m < 5.5) { // UNI
    } else if (m < 6.5) { // CARRELAGE
      vec2 f = fract(q / 0.3), bd = min(f, 1.0 - f) * 0.3; float id = fH(floor(q / 0.3));
      c *= 0.95 + 0.08 * id; c *= 1.0 - 0.35 * pres * (1.0 - smoothstep(0.003, 0.008 + px, min(bd.x, bd.y)));
      g = 0.62; flou = 0.16; gN = (vec2(id, fract(id * 7.3)) - 0.5) * 0.010;
    } else if (m < 7.5) { // CAILLEBOTIS
      vec2 f = abs(fract(q / vec2(0.05, 0.12)) - 0.5); float o = max(smoothstep(0.30, 0.38, f.x), smoothstep(0.40, 0.46, f.y));
      c *= mix(0.55, mix(0.18, 1.0, o), pres); g = 0.25; flou = 0.7;
    } else if (m < 8.5) { // BOIS
      float v = fN(q * vec2(1.3, 22.0)), l = fH(vec2(floor(q.y / 0.14), 3.0)); c *= 0.72 + 0.32 * v + 0.18 * l;
      c *= 1.0 - 0.4 * pres * (1.0 - smoothstep(0.002, 0.006 + px, min(fract(q.y / 0.14), 1.0 - fract(q.y / 0.14)) * 0.14)); g = 0.22; flou = 0.4;
    } else { em = c * (0.72 + 0.28 * step(0.3, fract(uT * (0.25 + vFx.y * 1.7) + vFx.y * 13.0))); c = vec3(0.0); } // VOYANTS : clignotent chacun à leur rythme
    vec3 cB = c; c *= uLum * mix(vec3(1.0), vec3(0.95, 0.16, 0.10) * (0.35 + 0.85 * uJus), uAl); c += (cB + 0.02) * vec3(3.4, 0.30, 0.16) * fGyro(vP);
    if (g > 0.0) {
      vec3 v = normalize(vP - uOeil), n = normalize(vNf); if (dot(v, n) > 0.0) n = -n;
      n = normalize(n + vec3(gN.x, 0.0, gN.y) * moyen);
      float f = 0.045 + 0.955 * pow(1.0 - max(0.0, -dot(v, n)), 5.0); vec3 rf = fReflet(vP, reflect(v, n), flou);
      c += rf * f * g * uLum * mix(vec3(1.0), vec3(1.2, 0.10, 0.06) * uJus, uAl);
    }
    diffuseColor.rgb = c + em;
  }`;

/** matériau d'une salle ; `lampes` : dessin du plafond pour les reflets */
export function matiereFort(reglage = {}) {
  const U = {
    ...COMMUN, uAl: { value: 0 }, uJus: { value: 1 }, uLum: { value: new THREE.Color(1, 1, 1) }, uMot: { value: 0 },
    uLt: { value: new THREE.Vector4(0, 0, 6, 6) }, uLs: { value: new THREE.Vector4(0.12, 1.5, 0, 0) }, uBo: { value: new THREE.Vector4(-1e4, -1e4, 1e4, 1e4) }, uGy: { value: new THREE.Vector4(-195, -262, 1e4, 1e4) },
    uPl: { value: 1e4 }, uLc: { value: new THREE.Color(3, 3, 3) }, uMur: { value: new THREE.Color(0.10, 0.10, 0.11) },
  };
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  m.userData = { U, noSeason: true };
  m.defines = { NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cuit; attribute vec2 fx; varying vec3 vP, vNf, vCuit; varying vec2 vQ, vFx;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwP = instanceMatrix * wP;\n#endif\nwP = modelMatrix * wP; vP = wP.xyz' + decGLSL() + '; vNf = mat3(modelMatrix) * normal; vCuit = cuit; vFx = fx; vQ = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <map_fragment>', CORPS);
  };
  m.customProgramCacheKey = () => 'fort';
  const p = reglage;
  if (p.grille) { U.uLt.value.set(...p.grille.o, ...p.grille.pas); U.uLs.value.set(p.grille.demi[0], p.grille.demi[1], 0, 0); }
  if (p.cercle) { U.uMot.value = 1; U.uLt.value.set(p.cercle.x, p.cercle.z, p.cercle.r, 0); U.uLs.value.set(p.cercle.demi, 0, 0, 0); }
  if (p.boite) U.uBo.value.set(p.boite[0], p.boite[2], p.boite[1], p.boite[3]);
  if (p.plafond != null) U.uPl.value = p.plafond;
  if (p.couleur) U.uLc.value.setRGB(...p.couleur);
  if (p.mur) U.uMur.value.setRGB(...p.mur);
  return m;
}

/** objets importés (objets.js) : image (couleur + brillance dans l'alpha : au-delà de 0,5, métal), éclairement de la salle
 *  cuit par sommet, mêmes alerte et reflets que ses murs */
export function matiereObjet(salle, tex) {
  const U = salle.userData.U, m = new THREE.MeshBasicMaterial({ map: tex, fog: false }); m.userData = { noSeason: true }; m.defines = { NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 cuit; varying vec3 vP, vNf, vCuit; varying vec2 vQ, vFx;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvP = (modelMatrix * vec4(transformed, 1.0)).xyz' + decGLSL() + '; vNf = mat3(modelMatrix) * normal; vCuit = cuit; vQ = vFx = vec2(0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <map_fragment>', `{
      vec4 t = texture2D(map, vMapUv); vec3 alb = t.rgb, c = alb * vCuit * ${K.toFixed(1)} * uLum * mix(vec3(1.0), vec3(0.95, 0.16, 0.10) * (0.35 + 0.85 * uJus), uAl) + alb * vCuit * ${K.toFixed(1)} * vec3(3.4, 0.30, 0.16) * fGyro(vP);
      float met = step(0.5, t.a), poli = met > 0.5 ? (t.a - 0.52) / 0.46 : t.a / 0.46, flou = 0.10 + 0.9 * (1.0 - clamp(poli, 0.0, 1.0));
      vec3 v = normalize(vP - uOeil), n = normalize(vNf); if (dot(v, n) > 0.0) n = -n;
      float f = pow(1.0 - max(0.0, -dot(v, n)), 5.0); vec3 k = mix(vec3(0.04) + 0.6 * f * poli, alb * 1.3 + 0.10 + 0.5 * f, met), r = reflect(v, n);
      vec3 env = r.y > 0.0 ? fReflet(vP, r, flou) : uMur * 0.7 + vCuit * 0.25;
      diffuseColor = vec4(c * mix(1.0, 0.55, met) + env * k * (0.25 + 0.75 * poli) * uLum * mix(vec3(1.0), vec3(1.2, 0.10, 0.06) * uJus, uAl), 1.0); }`);
  };
  m.customProgramCacheKey = () => 'fort-objet';
  return m;
}

const lin = new THREE.Color();
export const teinte = (h) => { lin.setHex(h); return [lin.r, lin.g, lin.b]; };
const crans = (L, pas) => { // subdivision serrée près des angles : l'ombre y est nette
  if (!(pas < 1e6) || L < 0.5) return [0, L];
  if (L < 2.4) return [0, L / 2, L];
  const out = [0, 0.28, 0.85], n = Math.max(1, Math.round((L - 1.7) / pas));
  for (let i = 1; i < n; i++) out.push(0.85 + ((L - 1.7) * i) / n);
  out.push(L - 0.85, L - 0.28, L);
  return out;
};

export class Coque {
  /** lampes : [{ x, y, z, c: [r, g, b], i, dir? }] ; amb : couleur ambiante ; murs : plans qui assombrissent
   *  [[axe, position, sens]] ou boite [x0, x1, y0, y1, z0, z1] */
  constructor({ lampes = [], amb = [0.10, 0.11, 0.12], boite = null, plans = null } = {}) {
    this.lampes = lampes; this.amb = amb;
    this.plans = plans ?? (boite ? [[0, boite[0], 1], [0, boite[1], -1], [1, boite[2], 1], [1, boite[3], -1], [2, boite[4], 1], [2, boite[5], -1]] : []);
    this.pos = []; this.nor = []; this.cui = []; this.fx = []; this.uv = []; this.idx = [];
    this.rep = null; // repère courant : { x, y, z, c, s } (meubles tournés)
  }
  /** repère local d'un meuble : origine et cap (−z local = devant), jusqu'à `ici(null)` */
  ici(x, y, z, cap = 0) { this.rep = x === null ? null : { x, y, z, c: Math.cos(cap), s: Math.sin(cap) }; return this; }
  eclat(p, n) {
    let r = this.amb[0], g = this.amb[1], b = this.amb[2], ao = 1;
    for (const [a, v, s] of this.plans) { if (n[a] * s > 0.85) continue; const d = Math.max(0, (p[a] - v) * s); ao *= 1 - 0.40 * Math.exp(-d / 0.45) - 0.20 * Math.exp(-d / 2.2); }
    r *= 0.75 + 0.25 * n[1]; g *= 0.75 + 0.25 * n[1]; b *= 0.75 + 0.25 * n[1];
    for (const l of this.lampes) {
      const dx = l.x - p[0], dy = l.y - p[1], dz = l.z - p[2], d2 = dx * dx + dy * dy + dz * dz + 0.35, d = Math.sqrt(d2);
      const cn = (n[0] * dx + n[1] * dy + n[2] * dz) / d; // (demi-Lambert : la salle renvoie la lumière)
      const w = Math.max(0, cn * 0.8 + 0.2), cd = l.libre ? 1 : 0.25 + 0.75 * Math.max(0, dy / d), k = (l.i * w * cd) / d2;
      r += l.c[0] * k; g += l.c[1] * k; b += l.c[2] * k;
    }
    return [r * ao, g * ao, b * ao];
  }
  v(p, n, q, mat, c, k = 0) {
    if (this.rep) { const R = this.rep; p = [R.x + p[0] * R.c + p[2] * R.s, R.y + p[1], R.z - p[0] * R.s + p[2] * R.c]; n = [n[0] * R.c + n[2] * R.s, n[1], -n[0] * R.s + n[2] * R.c]; }
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(q[0], q[1]); this.fx.push(mat, k);
    if (mat === M.lueur || mat === M.voyant) this.cui.push(c[0], c[1], c[2]);
    else { const e = this.eclat(p, n); this.cui.push(c[0] * e[0], c[1] * e[1], c[2] * e[2]); }
    return this.pos.length / 3 - 1;
  }
  /** panneau : coin o, côtés u et v (la face regarde vers u × v) */
  plan(o, u, v, mat, c, { pas = 1.6, k = 0, uv0 = [0, 0] } = {}) {
    if (typeof c === 'number') c = teinte(c);
    const lu = Math.hypot(...u), lv = Math.hypot(...v), n = [(u[1] * v[2] - u[2] * v[1]) / (lu * lv), (u[2] * v[0] - u[0] * v[2]) / (lu * lv), (u[0] * v[1] - u[1] * v[0]) / (lu * lv)];
    const A = crans(lu, pas), B = crans(lv, pas), b0 = this.pos.length / 3;
    for (const b of B) for (const a of A) this.v([o[0] + (u[0] * a) / lu + (v[0] * b) / lv, o[1] + (u[1] * a) / lu + (v[1] * b) / lv, o[2] + (u[2] * a) / lu + (v[2] * b) / lv], n, [uv0[0] + a, uv0[1] + b], mat, c, k);
    const w = A.length;
    for (let j = 0; j + 1 < B.length; j++) for (let i = 0; i + 1 < w; i++) { const e = b0 + j * w + i; this.idx.push(e, e + 1, e + w + 1, e, e + w + 1, e + w); }
    return this;
  }
  /** pavé vu de dehors ; `sans` : faces absentes parmi E O H B S N (est, ouest, haut, bas, sud, nord) */
  pave(x0, x1, y0, y1, z0, z1, mat, c, { sans = 'B', pas = 1e9, k = 0 } = {}) {
    const X = x1 - x0, Y = y1 - y0, Z = z1 - z0, o = { pas, k };
    if (!sans.includes('E')) this.plan([x1, y0, z1], [0, 0, -Z], [0, Y, 0], mat, c, o);
    if (!sans.includes('O')) this.plan([x0, y0, z0], [0, 0, Z], [0, Y, 0], mat, c, o);
    if (!sans.includes('H')) this.plan([x0, y1, z1], [X, 0, 0], [0, 0, -Z], mat, c, o);
    if (!sans.includes('B')) this.plan([x0, y0, z0], [X, 0, 0], [0, 0, Z], mat, c, o);
    if (!sans.includes('S')) this.plan([x0, y0, z1], [X, 0, 0], [0, Y, 0], mat, c, o);
    if (!sans.includes('N')) this.plan([x1, y0, z0], [-X, 0, 0], [0, Y, 0], mat, c, o);
    return this;
  }
  /** profil [[a, h]…] tiré le long d'un axe ('x' ou 'z') de d0 à d1 autour de `centre` ; vu de l'intérieur */
  voute(axe, centre, y, prof, d0, d1, mat, c, { pas = 2, dehors = false, matDe = null } = {}) {
    if (typeof c === 'number') c = teinte(c);
    const ds = [d0]; const n = Math.max(1, Math.round((d1 - d0) / pas)); for (let i = 1; i <= n; i++) ds.push(d0 + ((d1 - d0) * i) / n);
    const N = prof.length, arc = [0]; for (let i = 1; i < N; i++) arc.push(arc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const s = dehors ? 1 : -1, b0 = this.pos.length / 3;
    for (const d of ds) for (let i = 0; i < N; i++) {
      const a = prof[Math.max(0, i - 1)], b = prof[Math.min(N - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      // (profil parcouru de −a vers +a par le haut : la normale sortante est à gauche)
      const na = (-ty / l) * s, nh = (tx / l) * s, p = axe === 'z' ? [centre + prof[i][0], y + prof[i][1], d] : [d, y + prof[i][1], centre + prof[i][0]];
      this.v(p, axe === 'z' ? [na, nh, 0] : [0, nh, na], [d, arc[i]], matDe ? matDe(d, i) : mat, c);
    }
    for (let j = 0; j + 1 < ds.length; j++) for (let i = 0; i + 1 < N; i++) {
      const e = b0 + j * N + i, f = e + N;
      if ((axe === 'z') !== dehors) this.idx.push(e, e + 1, f, e + 1, f + 1, f); else this.idx.push(e, f, e + 1, e + 1, f, f + 1);
    }
    return this;
  }
  /** tour de révolution autour d'un axe vertical ; profil [[r, y]…] de bas en haut, vu de dehors (ou `dedans`) */
  tour(cx, cz, prof, mat, c, { seg = 24, dedans = false, a0 = 0, a1 = Math.PI * 2, k = 0 } = {}) {
    if (typeof c === 'number') c = teinte(c);
    const N = prof.length, b0 = this.pos.length / 3, s = dedans ? -1 : 1, arc = [0]; for (let i = 1; i < N; i++) arc.push(arc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    for (let j = 0; j <= seg; j++) { const a = a0 + ((a1 - a0) * j) / seg, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < N; i++) { const p = prof[Math.max(0, i - 1)], q = prof[Math.min(N - 1, i + 1)], dr = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dr, dy) || 1, r = Math.max(1e-3, prof[i][0]);
        this.v([cx + ca * r, prof[i][1], cz + sa * r], [(ca * dy * s) / l, (-dr * s) / l, (sa * dy * s) / l], [a * Math.max(1, prof[0][0], r * 0.5), arc[i]], mat, c, k); } }
    for (let j = 0; j < seg; j++) for (let i = 0; i + 1 < N; i++) { const e = b0 + j * N + i, f = e + N; if (dedans) this.idx.push(e, f, e + 1, e + 1, f, f + 1); else this.idx.push(e, e + 1, f, e + 1, f + 1, f); }
    return this;
  }
  /** n'importe quelle géométrie de three.js */
  geo(g, mat, c, k = 0) {
    if (typeof c === 'number') c = teinte(c);
    const P = g.attributes.position, N = g.attributes.normal, b0 = this.pos.length / 3;
    for (let i = 0; i < P.count; i++) { const p = [P.getX(i), P.getY(i), P.getZ(i)]; this.v(p, [N.getX(i), N.getY(i), N.getZ(i)], [p[0] + p[2] * 0.7, p[1]], mat, c, k); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(b0 + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.idx.push(b0 + i);
    g.dispose?.();
    return this;
  }
  /** tube droit de a vers b */
  tube(a, b, r, mat, c, seg = 8, k = 0) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, l, seg, 1, seg < 6);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.geo(g, mat, c, k);
  }
  get triangles() { return this.idx.length / 3; }
  fin(materiau, nom) {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3;
    // (sommets autour d'un centre : à 600 m d'altitude la précision simple suffit, pas les demi-flottants)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(this.nor, (v) => Math.round(v * 32767)), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('cuit', new THREE.BufferAttribute(Uint16Array.from(this.cui, (v) => Math.round(Math.min(1, Math.max(0, v / K)) * 65535)), 3, true));
    g.setAttribute('fx', new THREE.BufferAttribute(new Float32Array(this.fx), 2));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    for (const k of ['pos', 'nor', 'uv', 'cui', 'fx', 'idx']) this[k].length = 0;
    const m = new THREE.Mesh(g, materiau);
    m.name = nom; m.matrixAutoUpdate = false;
    Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true });
    m.onBeforeRender = (r, s, cam) => { COMMUN.uOeil.value.setFromMatrixPosition(cam.matrixWorld); };
    return m;
  }
}

// ---------- enseignes et affichettes : UN atlas pour tout le fort
const AW = 2048, AH = 2560;
export class Enseignes {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = AW; this.c.height = AH; this.g = this.c.getContext('2d');
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.t, transparent: true, alphaTest: 0.02, fog: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mat.defines = { NO_SNOW: '' };
    this.libres = [{ x: 0, y: 0, w: AW + 2, h: AH + 2 }]; this.cases = new Map();
  }
  /** réserve w × h pixels et appelle peindre(g, w, h) ; rend [u0, v0, u1, v1] */
  case(cle, w, h, peindre) {
    if (this.cases.has(cle)) return this.cases.get(cle);
    // rectangles libres : le plus juste où ça tient (rangées l'une après l'autre, l'atlas débordait :
    // les dernières salles visitées restaient sans affiches)
    let R = null, dm = Infinity; const W = w + 2, HH = h + 2;
    for (const q of this.libres) { const d = Math.min(q.w - W, q.h - HH); if (q.w >= W && q.h >= HH && d < dm) { dm = d; R = { x: q.x, y: q.y }; } }
    if (!R) { console.warn('[fort] atlas des enseignes plein', cle); return [0, 0, 0.001, 0.001]; }
    const L = [], bouts = (q) => { // ce qui reste de chaque rectangle entamé
      if (R.x >= q.x + q.w || R.x + W <= q.x || R.y >= q.y + q.h || R.y + HH <= q.y) return L.push(q);
      if (R.x > q.x) L.push({ ...q, w: R.x - q.x }); if (R.x + W < q.x + q.w) L.push({ ...q, x: R.x + W, w: q.x + q.w - R.x - W });
      if (R.y > q.y) L.push({ ...q, h: R.y - q.y }); if (R.y + HH < q.y + q.h) L.push({ ...q, y: R.y + HH, h: q.y + q.h - R.y - HH });
    };
    this.libres.forEach(bouts);
    this.libres = L.filter((a, i) => !L.some((b, k) => k !== i && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (k < i || a.w !== b.w || a.h !== b.h)));
    const g = this.g; g.save(); g.translate(R.x, R.y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); peindre(g, w, h); g.restore();
    const r = [R.x / AW, 1 - (R.y + h) / AH, (R.x + w) / AW, 1 - R.y / AH];
    this.t.needsUpdate = true; this.cases.set(cle, r);
    return r;
  }
  texte(txt, { fond = null, encre = '#f3efe2', bord = null, w = 512, h = 96, police = 800, taille = 0.62, famille = 'system-ui, sans-serif', sous = null } = {}) {
    return this.case(`${txt}|${fond}|${encre}|${w}x${h}`, w, h, (g) => {
      if (fond) { g.fillStyle = fond; g.fillRect(0, 0, w, h); }
      if (bord) { g.strokeStyle = bord; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10); }
      g.fillStyle = encre; g.textAlign = 'center'; g.textBaseline = 'middle';
      let s = h * taille * (sous ? 0.68 : 1); do g.font = `${police} ${s}px ${famille}`; while (g.measureText(txt).width > w - 26 && (s -= 2) > 10);
      g.fillText(txt, w / 2, sous ? h * 0.38 : h * 0.53);
      if (sous) { s = h * 0.24; do g.font = `600 ${s}px ${famille}`; while (g.measureText(sous).width > w - 26 && (s -= 1) > 8); g.fillText(sous, w / 2, h * 0.76); }
    });
  }
  debut() { this.pos = []; this.uv = []; return this; }
  /** pose une case : centre [x, y, z], cap (la face regarde vers −z tourné de `cap`) ou `sol: true` (à plat, haut vers le cap) */
  poser(r, [x, y, z], cap, l, h, { sol = false } = {}) {
    const c = Math.cos(cap), s = Math.sin(cap), P = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const u = (-a * l) / 2, v = (b * h) / 2; // (vue de devant, la gauche de l'image est à gauche)
      P.push(sol ? [x - u * c - v * s, y, z + u * s - v * c] : [x + u * c, y + v, z - u * s]);
    }
    const U = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    for (const k of [0, 1, 2, 0, 2, 3]) { this.pos.push(...P[k]); this.uv.push(...U[k]); }
    return this;
  }
  fin(nom) {
    if (!this.pos?.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.name = nom; m.matrixAutoUpdate = false; Object.assign(m.userData, { noShadow: true, noCull: true, noTile: true }); m.renderOrder = 2;
    this.pos = this.uv = null;
    return m;
  }
}
