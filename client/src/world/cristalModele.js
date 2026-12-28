import * as THREE from 'three';
import { MINERAUX } from '../../../shared/cristaux.js';

// LES CRISTAUX, EN VOLUME (24/12/2026) : pointes de quartz à six pans, octaèdres de
// fluorite, gwindel (quartz vrillé), et la bouche d'un four dans le granite. Zéro
// fichier. Un maillage par minéral et par variante, une seule matière : la couleur
// vient des sommets, l'éclat d'un bout de shader (chaque facette répond à l'angle de
// vue, comme dans une vraie pierre) — ni transparence, ni lumière ajoutée.

export const aleas = (g0) => { let s = (g0 * 7919 + 13) % 2147483647; return () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; }; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// --- la matière ---------------------------------------------------------------
let mat = null;
export const uEclat = { value: 0 }; // horloge, posée par world/cristaux.js
export function matiereCristal() {
  if (mat) return mat;
  mat = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0xffffff, shininess: 90, emissive: 0x000000 });
  mat.defines = { NO_SNOW: '' }; mat.userData.sharp = true; // (les camouflages d'armes la laissent telle quelle)
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uEclat = uEclat;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uEclat;
      float crH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 crV = normalize(vViewPosition);
        float crF = pow(1.0 - clamp(dot(normal, crV), 0.0, 1.0), 2.5);
        // une facette s'allume quand le regard passe dans son axe : elle « répond »
        vec3 crN = floor(normal * 9.0 + 0.5);
        float crB = crH(crN + 7.0);
        float crP = pow(abs(sin(dot(crV, crN) * 1.7 + crB * 6.28 + uEclat * 0.35)), 14.0);
        vec3 crC = diffuseColor.rgb;
        totalEmissiveRadiance += crC * (0.1 + 0.42 * crB * crB) + mix(crC, vec3(0.7, 0.82, 0.95), 0.4) * crF * 0.5 + mix(crC, vec3(1.0, 0.97, 0.92), 0.6) * crP * 0.55;
      }`);
  };
  mat.customProgramCacheKey = () => 'cristal1';
  return mat;
}

// --- les formes -----------------------------------------------------------------
export const TEINTES = { // [racine, pointe]
  roche: [[0.2, 0.24, 0.28], [0.46, 0.6, 0.72]],
  fume: [[0.05, 0.032, 0.022], [0.2, 0.115, 0.06]],
  fluorite: [[0.36, 0.02, 0.07], [0.8, 0.1, 0.2]],
  gwindel: [[0.09, 0.06, 0.045], [0.3, 0.2, 0.13]],
};
export class Soupe {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, ca, cb, cc) { for (const [v, k] of [[a, ca], [b, cb], [c, cc]]) { this.p.push(v.x, v.y, v.z); this.c.push(k[0], k[1], k[2]); } }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
}
const mele = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** une pointe de quartz : prisme à six pans inégaux, terminée en pyramide décentrée */
export function pointe(S, { o, dir, R, L, teinte, r, plat = 1, roulis = 0 }) {
  const d = dir.clone().normalize(), a = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  const x = a.clone().cross(d).normalize(), y = d.clone().cross(x);
  const [c0, c1] = teinte, k = [], bas = [], haut = [], ep = L - R * (1.5 + r() * 0.6);
  for (let i = 0; i < 6; i++) k.push(0.84 + r() * 0.3);
  for (let i = 0; i < 6; i++) {
    const t = roulis + (i * Math.PI) / 3, u = x.clone().multiplyScalar(Math.cos(t) * R * k[i]).addScaledVector(y, Math.sin(t) * R * k[i] * plat);
    bas.push(o.clone().add(u)); haut.push(o.clone().addScaledVector(u, 0.93).addScaledVector(d, ep + (r() - 0.5) * R * 0.5));
  }
  const bout = o.clone().addScaledVector(d, L).addScaledVector(x, (r() - 0.5) * R * 0.5).addScaledVector(y, (r() - 0.5) * R * 0.5 * plat);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6, m = mele(c0, c1, 0.75);
    S.tri(bas[i], bas[j], haut[j], c0, c0, m); S.tri(bas[i], haut[j], haut[i], c0, m, m);
    S.tri(haut[i], haut[j], bout, m, m, c1);
  }
}
/** un octaèdre de fluorite, faces à peine creusées de gradins */
export function octaedre(S, o, R, teinte, r) {
  const e = new THREE.Euler(r() * 3, r() * 3, r() * 3), P = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)].map((v) => v.applyEuler(e).multiplyScalar(R).add(o));
  const [c0, c1] = teinte;
  for (const [a, b, c] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) {
    const m = P[a].clone().add(P[b]).add(P[c]).multiplyScalar(1 / 3), k = mele(c0, c1, 0.3 + r() * 0.7);
    S.tri(P[a], P[b], m, c1, c0, k); S.tri(P[b], P[c], m, c0, c1, k); S.tri(P[c], P[a], m, c1, c1, k);
  }
}
/** un gwindel : pointes plates serrées comme un peigne, chacune un peu plus tournée */
function gwindel(S, o, L, teinte, r, n = 13) {
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5, ang = t * 1.25, l = L * (0.52 + 0.1 * r()) * (1 - 1.1 * t * t);
    const d = V(0, Math.cos(ang), Math.sin(ang));
    pointe(S, { o: o.clone().add(V(t * L * 1.25, 0, 0)).addScaledVector(d, -l * 0.5), dir: d, R: L * 0.075, L: l, teinte, r, plat: 0.6, roulis: 0.26 });
    pointe(S, { o: o.clone().add(V(t * L * 1.25, 0, 0)).addScaledVector(d, l * 0.35), dir: d.clone().negate(), R: L * 0.072, L: l * 0.98, teinte, r, plat: 0.6, roulis: 0.26 });
  }
}

const cache = new Map();
const garder = (cle, f) => { let g = cache.get(cle); if (!g) cache.set(cle, g = f()); return g; };
/** LA belle pièce, celle qu'on sort à la main et qu'on expose : ~`1` de haut, posée sur y = 0 */
export const bellePiece = (mineral) => garder(`belle${mineral}`, () => {
  const S = new Soupe(), r = aleas(31 + mineral), id = MINERAUX[mineral].id, T = TEINTES[id];
  if (id === 'gwindel') { gwindel(S, V(0, 0.42, 0), 0.9, T, r); return S.geo(); }
  if (id === 'fluorite') {
    for (let i = 0; i < 5; i++) pointe(S, { o: V((r() - 0.5) * 0.4, -0.04, (r() - 0.5) * 0.3), dir: V((i - 2) * 0.35, 1, (r() - 0.5) * 0.7), R: 0.09, L: 0.42 + r() * 0.2, teinte: TEINTES.fume, r });
    octaedre(S, V(0.03, 0.42, 0.12), 0.34, T, r); octaedre(S, V(-0.3, 0.2, 0.12), 0.19, T, r); octaedre(S, V(0.32, 0.16, 0.05), 0.15, T, r);
    return S.geo();
  }
  pointe(S, { o: V(0, -0.02, 0), dir: V(0.05, 1, 0.04), R: 0.17, L: 1, teinte: T, r });
  for (const [x, z, h] of [[-0.2, 0.08, 0.62], [0.22, 0.05, 0.5], [0.05, 0.22, 0.38], [-0.1, -0.18, 0.45], [0.18, -0.16, 0.3]]) pointe(S, { o: V(x * 0.7, -0.02, z * 0.7), dir: V(x * 1.3, 1, z * 1.3), R: 0.06 + h * 0.09, L: h, teinte: T, r });
  return S.geo();
});
/** le tapis de cristaux qui double la fente du four (repère de `bouche`, plus bas) */
export const tapis = (mineral) => garder(`tapis${mineral}`, () => {
  const S = new Soupe(), r = aleas(77 + mineral * 5), id = MINERAUX[mineral].id, T = id === 'roche' ? TEINTES.roche : TEINTES.fume;
  for (let i = 0; i < 170; i++) {
    const sol = i % 5 < 3, x = (r() * 2 - 1) * 1.45, m = fente(x), z = FACE - 0.15 - r() * 0.75;
    if (m < 0.06) continue;
    const y = FENTE + (sol ? -1 : 1) * m * (0.95 + (FACE - z) * 0.05), h = (0.07 + 0.2 * r() * r()) * (0.6 + m * 1.9);
    pointe(S, { o: V(x, y, z), dir: V((r() - 0.5) * 0.9, sol ? 1 : -1, 0.25 + r() * 0.8), R: h * (0.19 + r() * 0.09), L: h, teinte: T, r });
  }
  if (id === 'fluorite') for (let i = 0; i < 9; i++) { const x = (r() * 2 - 1) * 1.05; octaedre(S, V(x, FENTE - fente(x) * 0.8, FACE - 0.2 - r() * 0.45), 0.04 + r() * 0.045, TEINTES.fluorite, r); }
  return S.geo();
});

// --- la bouche du four ------------------------------------------------------------
// Repère : z vers l'aval (vers qui regarde), y depuis la vire où l'on se tient.
export const FACE = 0.55, FENTE = 0.98, VIRE = 2.15, PENTE_VIRE = 0.62; // VIRE : demi-largeur à plat, puis elle descend vers la pente
/** demi-hauteur de la fente en x : une bouche couchée, comme dans le massif */
export const fente = (x) => 0.3 * Math.max(0, 1 - (x / 1.65) ** 2) ** 0.7 * (1 + 0.16 * Math.sin(x * 5.1 + 1));
const bruit = (x, y) => Math.sin(x * 2.1 + y * 1.3) * 0.5 + Math.sin(x * 4.7 - y * 3.9 + 1.7) * 0.3 + Math.sin(x * 9.3 + y * 7.1 + 4) * 0.2;
/** un rocher de granite fendu, et la vire devant ; `neige` : 0 à 1 sur le dessus */
export const bouche = (neige) => garder(`bouche${neige > 0.5 ? 1 : 0}`, () => {
  const S = new Soupe(), NU = 46, NV = 58, P = [];
  const profil = [[0.62, -0.9], [0.6, -0.2], [FACE, 0.45], [FACE + 0.02, 0.98], [FACE, 1.5], [0.35, 2.1], [-0.1, 2.65], [-1.4, 3.05], [-3.1, 3.1], [-5.2, 2.7]];
  const lire = (t) => { const q = t * (profil.length - 1), i = Math.min(profil.length - 2, Math.floor(q)), f = q - i; return [profil[i][0] + (profil[i + 1][0] - profil[i][0]) * f, profil[i][1] + (profil[i + 1][1] - profil[i][1]) * f]; };
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const u = (i / NU) * 2 - 1, x = u * 3.1, v = (j / NV) ** 1.12, [z0, y0] = lire(v);
    const bord = Math.abs(u) ** 5, b = bruit(x * 1.1, y0 * 1.4 + z0);
    let z = z0 - bord * 2.4 + b * 0.16, y = y0 - bord * Math.max(0, y0) * 0.5 + bruit(z0 * 2 + 3, x) * 0.1;
    // la fente : la paroi rentre d'un bon mètre
    const m = fente(x), e = m > 0.02 && z0 > 0 ? 1 - THREE.MathUtils.smoothstep(Math.abs(y0 - FENTE), m * 0.72, m * 1.25 + 0.03) : 0;
    z -= e * 1.05; P.push([V(x, y, z), e, b, Math.abs(y0 - FENTE) - m]);
  }
  const coul = (q, n, z) => { // z : profondeur moyenne de la facette (au fond de la fente, le noir)
    const [p, e, b, f] = q, g = 0.38 + b * 0.07;
    let c = [g * 1.03, g * 0.98, g * 0.92];
    c = mele(c, [0.46, 0.33, 0.2], 0.5 * Math.max(0, Math.min(1, (b - 0.15) * 2.4))); // coulures de rouille
    c = mele(c, [0.23, 0.24, 0.25], 0.6 * Math.max(0, Math.min(1, (-b - 0.3) * 2.4)));
    if (f > 0 && f < 0.16 && Math.abs(p.x) < 1.9 && p.z > -0.2) c = mele(c, [0.82, 0.8, 0.76], 0.75 * (1 - f / 0.16)); // la veine de quartz
    if (p.z > -0.8 && Math.abs(p.x) < 1.75) c = mele(c, [0.05, 0.042, 0.038], Math.min(1, Math.max(e * 1.1, (FACE - 0.06 - z) * 3.4 * (Math.abs(p.y - FENTE) < 0.45 ? 1 : 0))));
    if (neige > 0.5 && n.y > 0.6 && e < 0.1 && (f > 5 || Math.abs(p.y - FENTE) > 0.62)) c = [0.88, 0.92, 0.97];
    return c;
  };
  const face = (a, b, c) => { const n = b[0].clone().sub(a[0]).cross(c[0].clone().sub(a[0])).normalize(), z = (a[0].z + b[0].z + c[0].z) / 3; S.tri(a[0], b[0], c[0], coul(a, n, z), coul(b, n, z), coul(c, n, z)); };
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = j * (NU + 1) + i, a = P[k], b = P[k + 1], c = P[k + NU + 2], d = P[k + NU + 1]; face(a, b, c); face(a, c, d); }
  // la vire : dalle bossue, bord cassé, qui plonge sous la pente
  const Q = [], MU = 28, MV = 9;
  for (let j = 0; j <= MV; j++) for (let i = 0; i <= MU; i++) {
    const u = (i / MU) * 2 - 1, t = j / MV, x = u * (4.9 + 0.2 * bruit(t * 3, u)), dehors = Math.max(0, t - 0.62) / 0.38;
    const y = -0.02 - 0.05 * Math.abs(bruit(x, t * 4)) - dehors ** 1.4 * 3.2 - Math.max(0, Math.abs(x) - VIRE) * PENTE_VIRE - Math.max(0, Math.abs(u) - 0.92) * 9;
    Q.push([V(x, y, 0.2 + Math.min(t, 0.62) * 4 + dehors * 0.5 + 0.12 * bruit(u * 4, t * 3)), 0, bruit(x * 1.5, t * 5), 9]);
  }
  for (let j = 0; j < MV; j++) for (let i = 0; i < MU; i++) { const k = j * (MU + 1) + i, a = Q[k], b = Q[k + 1], c = Q[k + MU + 2], d = Q[k + MU + 1]; face(a, d, c); face(a, c, b); }
  return S.geo();
});
let roc = null;
export function matiereRoc() { return roc ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); }
