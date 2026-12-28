// DES HOMMES DIFFÉRENTS À PARTIR D'UN SEUL MODÈLE (28/12/2026, Polo : « que ce soit pas des copies conformes,
// sans que je te refasse des modèles 3D »). Chaque variante part du modèle de Polo et change ce qui fait un
// homme : la FORME (nez, mâchoire, joues, ventre, carrure : sommets déplacés, copie des seules positions), la
// PEAU, les cheveux, les sourcils, l'âge, une cicatrice (texture repeinte texel par texel d'après sa place sur
// la tête), et la BARBE en vrais poils (couches de la peau du visage poussées vers dehors, percées de brins par
// le shader : elle suit la mâchoire). Une variante = une texture, partagée par ceux qui la portent.
//   varier(human, 'garde_royal', 2)            le n° 2
//   varier(human, 'soldat', varianteDe(pseudo)) celui de ce pseudo, le même chez tous
import * as THREE from 'three';
import { buste, repos } from './soie.js';

// Repères du visage, en cm, depuis l'os de la tête : bouche (hauteur, avancée), sourcils, yeux, dessous du nez
const TETES = {
  garde_royal: { bouche: [0.8, 11.6], sourcil: 8.5, oeil: 6.9, nez: 2.8, cou: -6.4, tignasse: [-4.2, -9], mains: true, moustache: true },
  soldat: { bouche: [4.6, 13.4], sourcil: 8.2, oeil: 6.8, nez: 2.3, cou: -17 },
  poilu: { bouche: [1.9, 13.8], sourcil: 8.6, oeil: 7.1, nez: 2.7, cou: -11, tignasse: [-11.5, -1], mains: true, moustache: true },
};
const CHEVEUX = { brun: [62, 42, 30], noir: [46, 39, 36], chatain: [104, 72, 46], blond: [178, 132, 84], roux: [120, 70, 42], gris: [146, 140, 133], blanc: [214, 208, 198], poudre: [226, 222, 214] };
const PEAUX = { claire: [1.03, 0.99, 0.97], rose: [1.03, 0.93, 0.9], mate: [0.88, 0.8, 0.7], hale: [0.95, 0.85, 0.75], brune: [0.68, 0.57, 0.5], noire: [0.57, 0.47, 0.41] };
// taille ; peau ; poil (cheveux, sourcils, barbe) ; barbe [forme, longueur cm, densité] ; rase : la moustache du
// modèle effacée ; forme : nez, menton, machoire, joues, ventre, carrure (cm) ; age 0..1 ; rouge ; cicatrice ; galon
export const VARIANTES = {
  garde_royal: [
    { nom: 'La Tulipe', taille: 1.03, peau: 'rose', cheveux: 'poudre', poil: 'gris', barbe: ['bacchantes', 2.4, 1], rase: true, forme: { nez: 0.7, joues: 0.7, machoire: 0.5, ventre: 5.5, carrure: 1 }, age: 0.85, rouge: 1, galon: [226, 178, 78] },
    { nom: 'La Violette', taille: 0.965, peau: 'claire', cheveux: 'blond', poil: 'blond', rase: true, forme: { nez: 0.35, menton: -0.5, machoire: -0.55, joues: -0.2, ventre: -1.2, carrure: -1.4 }, rouge: 0.35 },
    { nom: 'Brin-d’Amour', taille: 1.055, peau: 'rose', cheveux: 'roux', poil: 'roux', barbe: ['pleine', 3.4, 1], rase: true, forme: { nez: 0.2, machoire: 0.6, joues: 0.4, ventre: 1.5, carrure: 2.2 }, rouge: 0.5, use: 0.6 },
    { nom: 'La Rapière', taille: 1.0, peau: 'mate', cheveux: 'noir', poil: 'noir', barbe: ['bouc', 1.7, 1], rase: true, forme: { nez: 0.75, menton: 0.5, machoire: -0.4, joues: -0.7, ventre: -1 }, age: 0.4, cicatrice: 1 },
    { nom: 'Sans-Souci', taille: 0.98, peau: 'hale', cheveux: 'gris', poil: 'gris', barbe: ['pleine', 1.0, 0.95], rase: true, forme: { nez: 0.5, joues: -0.4, ventre: 2.5 }, age: 1, use: 1 },
    { nom: 'Fanfan', taille: 1.02, peau: 'noire', cheveux: 'poudre', poil: 'noir', rase: true, forme: { nez: -0.25, machoire: 0.25, carrure: 0.8 } },
    { nom: 'Belle-Humeur', taille: 0.975, peau: 'claire', cheveux: 'chatain', poil: 'chatain', barbe: ['collier', 1.5, 1], rase: true, forme: { nez: -0.3, joues: 0.9, machoire: 0.4, ventre: 3.5 }, rouge: 0.6, use: 0.4 },
  ],
  soldat: [
    { tel: true }, // le modèle tel quel
    { peau: 'claire', poil: 'chatain', barbe: ['pleine', 0.9, 1], forme: { nez: 0.3, machoire: 0.3 }, age: 0.35 },
    { peau: 'noire', poil: 'noir', barbe: ['pleine', 0.22, 0.7], forme: { nez: -0.25, machoire: 0.3, carrure: 0.8 } },
    { peau: 'rose', poil: 'blond', barbe: ['bacchantes', 1.2, 1], forme: { nez: 0.4, menton: 0.3 }, rouge: 0.35 },
    { peau: 'rose', poil: 'roux', barbe: ['pleine', 2.2, 1], forme: { machoire: 0.5, joues: 0.3, carrure: 1.4 }, rouge: 0.4 },
    { peau: 'mate', poil: 'noir', barbe: ['pleine', 0.3, 0.8], forme: { nez: 0.6, joues: -0.4 }, peinture: 1 },
    { peau: 'hale', poil: 'gris', barbe: ['pleine', 0.55, 0.95], forme: { nez: 0.5, joues: -0.3, ventre: 1.5 }, age: 1, cicatrice: 1 },
    { peau: 'brune', poil: 'noir', barbe: ['bouc', 0.5, 0.9], forme: { nez: 0.2, menton: 0.3 }, peinture: 0.7 },
  ],
  poilu: [
    { tel: true },
    { peau: 'hale', poil: 'brun', barbe: ['pleine', 2.2, 1], rase: true, forme: { nez: 0.3 }, age: 0.6 },
    { peau: 'rose', poil: 'gris', barbe: ['bacchantes', 1.8, 1], rase: true, forme: { nez: 0.6, joues: -0.3 }, age: 1, rouge: 0.4 },
    { peau: 'claire', poil: 'blond', rase: true, forme: { nez: -0.2, machoire: -0.4, menton: -0.3 } },
    { peau: 'mate', poil: 'noir', barbe: ['pleine', 1.2, 1], rase: true, forme: { nez: 0.5, machoire: 0.3 }, age: 0.4 },
  ],
};
export function varianteDe(texte, nom = 'soldat') {
  const L = VARIANTES[nom]; if (!L) return 0; let h = 7; for (const c of String(texte)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; h ^= h >>> 13;
  const R = L.map((v, i) => i).filter((i) => nom === 'soldat' || !/noire|brune/.test(L[i].peau)); return R[(h >>> 0) % R.length]; // (mains nues : celles de la vue subjective sont claires, mains.js)
}

const souffler = () => globalThis.scheduler?.yield?.() ?? new Promise((r) => setTimeout(r, 0));
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bosse = (d2) => Math.exp(-d2);
const alea = (x, y, z) => { let h = (Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// OÙ POUSSE LA BARBE (0 à 1), x = travers, y = hauteur, f = avancée, en cm depuis la bouche. Même calcul dans
// le shader des poils (BARBE_GLSL) : les deux doivent rester identiques.
const FORMES = { pleine: 0, collier: 1, bouc: 2, bacchantes: 3 };
export function pousse(forme, x, y, f) {
  const a = Math.abs(x);
  const levres = sm(1.2, 0.85, Math.hypot(a / 2.9, (y + 0.15) / 0.95)); // (rien sur la bouche)
  const grand = forme === 3 ? 1 : 0, bout = 3.7 + 1.1 * grand; // moustache : un arc qui s'affine vers les coins
  const moustache = sm(1, 0.55, Math.abs(y - 1.75 + (0.1 + 0.03 * grand) * a * a) / Math.max(0.05, 1.05 - 0.17 * a)) * sm(bout + 0.5, bout - 0.6, a) * sm(-5, -3.4, f);
  if (forme === 3) return moustache * (1 - 0.6 * levres);
  if (forme === 2) return Math.max(moustache, sm(1.1, 0.7, Math.hypot(a / 2.5, (y + 3.9) / 2.6)) * sm(-6, -4.5, f), 0.75 * sm(1, 0.5, Math.abs(a - 3.3 - 0.12 * y) / 0.55) * sm(1, 0.3, y) * sm(-4.2, -3, y)) * (1 - levres);
  const haut = f < -7 ? 6 : f < -3.5 ? 6 - (f + 7) * 1.25 : 1.6; // limite sur la joue
  const m = sm(haut + 0.8, haut - 0.9, y) * sm(-10.4, -9, f) * sm(-6.8, -5.4, y - Math.max(0, -f - 3.5) * 0.75) * (1 - levres);
  return forme === 1 ? m * Math.max(sm(-3, -4, y), sm(4.6, 5.8, a - 0.25 * (y + 2))) : Math.max(m * (1 - sm(3.6, 2.6, a) * sm(0.4, 1, y)), moustache * (1 - levres));
}
const BARBE_GLSL = `
  float vsm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
  float pousse(float x, float y, float f) {
    float a = abs(x), levres = vsm(1.2, 0.85, length(vec2(a / 2.9, (y + 0.15) / 0.95)));
    #if FORME == 3
      const float grand = 1.0;
    #else
      const float grand = 0.0;
    #endif
    float bout = 3.7 + 1.1 * grand, moustache = vsm(1.0, 0.55, abs(y - 1.75 + (0.1 + 0.03 * grand) * a * a) / max(0.05, 1.05 - 0.17 * a)) * vsm(bout + 0.5, bout - 0.6, a) * vsm(-5.0, -3.4, f);
    #if FORME == 3
      return moustache * (1.0 - 0.6 * levres);
    #elif FORME == 2
      return max(max(moustache, vsm(1.1, 0.7, length(vec2(a / 2.5, (y + 3.9) / 2.6))) * vsm(-6.0, -4.5, f)), 0.75 * vsm(1.0, 0.5, abs(a - 3.3 - 0.12 * y) / 0.55) * vsm(1.0, 0.3, y) * vsm(-4.2, -3.0, y)) * (1.0 - levres);
    #else
      float haut = f < -7.0 ? 6.0 : f < -3.5 ? 6.0 - (f + 7.0) * 1.25 : 1.6;
      float m = vsm(haut + 0.8, haut - 0.9, y) * vsm(-10.4, -9.0, f) * vsm(-6.8, -5.4, y - max(0.0, -f - 3.5) * 0.75) * (1.0 - levres);
      #if FORME == 1
        return m * max(vsm(-3.0, -4.0, y), vsm(4.6, 5.8, a - 0.25 * (y + 2.0)));
      #else
        return max(m * (1.0 - vsm(3.6, 2.6, a) * vsm(0.4, 1.0, y)), moustache * (1.0 - levres));
      #endif
    #endif
  }`;

// --- repère de la tête : positions de liaison → (x, y, f) en cm depuis la bouche ------------------------------
function repere(nom, model) {
  const R = repos(model), B = R && buste(R); if (!B) return null;
  const k = R.unite('Bip01_Head') / 100, T = TETES[nom].bouche; // (unités de liaison par cm)
  const M = new THREE.Matrix4().makeBasis(B.x.clone().multiplyScalar(k), B.y.clone().multiplyScalar(k), B.z.clone().multiplyScalar(-k)).setPosition(B.tete.clone().addScaledVector(B.y, T[0] * k).addScaledVector(B.z, -T[1] * k));
  const taille = R.P('Bip01_Spine').applyMatrix4(M.clone().invert()), ep = R.P('Bip01_R_UpperArm').applyMatrix4(M.clone().invert());
  return { sk: R.sk, M, Mi: M.clone().invert(), k, ceinture: taille, epaule: ep };
}
const caches = new Map(); // « modèle » → { P : positions en cm depuis la bouche, tete, main : poids par sommet, base : pixels }
export function relever(nom, model) {
  if (caches.has(nom)) return caches.get(nom);
  const rep = repere(nom, model); if (!rep) return null;
  const g = rep.sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count, v = new THREE.Vector3();
  const os = rep.sk.skeleton.bones.map((b) => (/Head|Neck|Jaw|Mouth|Eye|Lip|Cheek|Nose|Tongue|Brow/i.test(b.name) ? 1 : /Hand|Finger/i.test(b.name) ? 2 : 0));
  const P = new Float32Array(n * 3), tete = new Float32Array(n), main = new Float32Array(n);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(rep.Mi).toArray(P, i * 3); for (let c = 0; c < 4; c++) { const o = os[si.getComponent(i, c)], w = sw.getComponent(i, c); if (o === 1) tete[i] += w; else if (o === 2) main[i] += w; } }
  const idx = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i);
  const c = { ...rep, sk: null, P, tete, main, idx, base: null, peau: null };
  caches.set(nom, c); return c;
}

// --- la peinture ---------------------------------------------------------------------------------------------
function pixels(C, tex) {
  if (C.base) return C.base;
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); setTimeout(() => { C.base = null; }, 20000); return (C.base = x.getImageData(0, 0, c.width, c.height));
}
const peauDe = (r, g, b) => sm(18, 38, r - b) * sm(95, 140, r) * sm(0.52, 0.66, g / (r + 1)) * (r >= g ? 1 : 0); // ni laine rouge, ni toile blanche
async function peindre(nom, C, tex, V) {
  const B = pixels(C, tex), W = B.width, H = B.height, D = new Uint8ClampedArray(B.data), T = TETES[nom], uv = C.uv, { P, tete, main, idx } = C, fy = tex.flipY;
  // couleur moyenne de la peau de la joue : bouche les trous quand on rase
  if (!C.peau) { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < tete.length; i++) { const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], f = P[i * 3 + 2]; if (tete[i] < 0.9 || x > 5.5 || x < 2 || y < 2.5 || y > 5 || f < -6) continue; const o = (Math.min(H - 1, Math.floor((fy ? 1 - uv.getY(i) : uv.getY(i)) * H)) * W + Math.min(W - 1, Math.floor(uv.getX(i) * W))) * 4, r = D[o], g = D[o + 1], b = D[o + 2]; if (peauDe(r, g, b) < 0.8) continue; s[0] += r; s[1] += g; s[2] += b; n++; } C.peau = n ? s.map((q) => q / n) : [212, 172, 154]; }
  const G = PEAUX[V.peau] ?? [1, 1, 1], chev = CHEVEUX[V.cheveux ?? V.poil], poil = CHEVEUX[V.poil], F = V.barbe ? FORMES[V.barbe[0]] : -1, dens = V.barbe?.[2] ?? 0, age = V.age ?? 0, rouge = V.rouge ?? 0;
  const px = [0, 0, 0, 0]; for (let i = 3; i < D.length; i += 4) D[i] = 0; // (alpha = là où il y a de la PEAU : la barbe ne pousse pas sur la jugulaire)
  const texel = (o, x, y, f, enTete) => {
    let r = D[o], g = D[o + 1], b = D[o + 2]; const a = Math.abs(x), L = 0.3 * r + 0.59 * g + 0.11 * b;
    let s = peauDe(r, g, b);
    if (enTete) {
      if (V.rase && a < 5.2 && y > -1.5 && y < 3.4 && f > -5) { // la moustache peinte redevient de la peau
        const w = sm(5.2, 4.3, a) * sm(-1.5, -0.9, y) * sm(3.2, 2.7, y + 0.5 * sm(2, 1, a)) * sm(-4.6, -3.6, f), n = 0.97 + 0.05 * alea(x * 12, y * 12, 5);
        // la bouche redessinée : elle était à moitié sous la moustache
        const e = Math.max(0, 1 - (a / 2.55) ** 2), hl = 0.15 + 0.62 * e * (1 - 0.16 * bosse((x / 0.5) ** 2)), bl = 0.15 - 0.85 * Math.sqrt(e), lev = sm(-0.12, 0.12, hl - y) * sm(-0.14, 0.14, y - bl) * (e > 0 ? 1 : 0), trait = bosse(((y - 0.15 + 0.12 * (a / 2.5) ** 2) / 0.1) ** 2) * sm(2.75, 2.3, a), om = (1 - 0.1 * bosse((x / 0.45) ** 2) * sm(0.8, 1.3, y)) * (1 - 0.12 * bosse(((y + 1.05) / 0.35) ** 2 + (x / 2) ** 2)) * n;
        const q = [0, 1, 2].map((c) => C.peau[c] * om * (1 - lev * [0.12, 0.34, 0.33][c]) * (1 - 0.5 * trait));
        r += (q[0] - r) * w; g += (q[1] - g) * w; b += (q[2] - b) * w; s = Math.max(s, w);
      }
      const brunP = sm(120, 80, L) * (r >= b - 6 ? 1 : 0) * (r - b < 60 ? 1 : 0);
      if (y > T.sourcil - 1 && y < T.sourcil + 1.2 && f > -6 && a < 6.6) { const w = sm(175, 110, L) * 0.85, q = 0.55 + L / 260; r += (poil[0] * q - r) * w; g += (poil[1] * q - g) * w; b += (poil[2] * q - b) * w; }
      else if (T.tignasse && f < T.tignasse[0] && y > T.tignasse[1] && brunP > 0 && y < 7.4 + 0.16 * (f + 11.6) && a < 8.6) { const q = V.cheveux === 'poudre' ? 0.72 + L / 210 : 0.55 + L / 95, w = brunP; r += (chev[0] * q - r) * w; g += (chev[1] * q - g) * w; b += (chev[2] * q - b) * w; if (w > 0.5) s = 0; }
      if (V.galon && y > 8.2 && s < 0.3 && Math.abs(r - b) < 40 && L > 95) { const q = L / 205; r = V.galon[0] * q; g = V.galon[1] * q; b = V.galon[2] * q; }
    }
    px[3] = enTete ? 255 * s : 0;
    if (s > 0.02) {
      const q = 1 + (G[0] < 0.7 ? 0.35 * (L / 200 - 0.8) : 0); // (peaux sombres : le modelé un peu plus marqué)
      r *= 1 + (G[0] * q - 1) * s; g *= 1 + (G[1] * q - 1) * s; b *= 1 + (G[2] * q - 1) * s;
      if (enTete) {
        const nez = bosse((x / 1.7) ** 2 + ((y - T.nez - 1.3) / 1.6) ** 2) * sm(-2, 0, f), pom = bosse(((a - 4.4) / 1.7) ** 2 + ((y - T.nez - 0.6) / 1.5) ** 2);
        const k = rouge * s * (0.85 * nez + 0.7 * pom) * (G[0] < 0.7 ? 0.3 : 1) * (0.8 + 0.4 * alea(x * 9, y * 9, 3)); g *= 1 - 0.26 * k; b *= 1 - 0.24 * k; r *= 1 + 0.03 * k;
        if (age > 0) { // sillons du nez à la bouche, poches, pattes d'oie, plis du front et du cou, taches
          const sil = bosse(((a - 2.6 - (T.nez + 0.9 - y) * 0.42) / 0.22) ** 2) * sm(-1.8, -0.4, y) * sm(T.nez + 1.4, T.nez + 0.4, y), poche = bosse(((y - T.oeil + 1.25 + 0.06 * (a - 3.2) ** 2) / 0.17) ** 2) * bosse(((a - 3.2) / 1.5) ** 2);
          const oie = a > 5.2 && a < 7 ? bosse((((y - T.oeil) / (a - 4.2)) * 3.2 - Math.round(((y - T.oeil) / (a - 4.2)) * 3.2)) ** 2 * 26) * sm(1.6, 0.6, Math.abs(y - T.oeil)) * 0.6 : 0, front = y > T.sourcil + 1 ? bosse(((((y + 0.1 * Math.sin(x * 1.3)) * 1.25) % 1) - 0.5) ** 2 * 60) * 0.7 : 0;
          const e = age * s * Math.min(1, sil * 0.85 + poche * 0.6 + oie + front); r *= 1 - 0.27 * e; g *= 1 - 0.36 * e; b *= 1 - 0.38 * e;
          const t = age * s * 0.1 * sm(0.62, 0.8, alea(Math.round(x * 2.3), Math.round(y * 2.3), 9)); g *= 1 - t; b *= 1 - t * 1.4;
        }
        if (V.cicatrice) { const u = (x - 4.3) - (y - 4) * 0.28, e = bosse((u / 0.13) ** 2) * sm(0.8, 1.4, y) * sm(7, 6.2, y) * s, c = bosse((u / 0.42) ** 2) * sm(0.6, 1.4, y) * sm(7.2, 6.2, y) * s; r += (238 * G[0] - r) * e * 0.7; g += (190 * G[1] - g) * e * 0.6; b += (182 * G[2] - b) * e * 0.6; g *= 1 - 0.12 * c; b *= 1 - 0.1 * c; }
        if (V.peinture) { // peinture de camouflage, étalée au doigt
          const u = x * 0.36 + y * 0.52 + 0.35 * Math.sin(x * 0.9 + y * 0.4), g0 = 0.85 + 0.3 * alea(x * 4, y * 4, 2), v = sm(0.05, 0.75, Math.sin(u + 0.6)) * 0.72 * g0 * V.peinture * s, m = sm(0.35, 0.95, Math.sin(u + 3.4)) * 0.6 * g0 * V.peinture * s;
          r += (58 - r) * v; g += (64 - g) * v; b += (42 - b) * v; r += (52 - r) * m; g += (42 - g) * m; b += (34 - b) * m;
        }
        if (F >= 0) { // le dessous de la barbe : peau ombrée, naissance des poils
          let w = pousse(F, x, y, f) * s * dens; w = sm(0.05, 0.95, w * (0.55 + 0.9 * alea(x * 16, y * 7, f * 7))) * 0.8; r += (poil[0] * 0.62 * Math.min(1, 0.55 + G[0] * 0.5) - r) * w; g += (poil[1] * 0.6 * Math.min(1, 0.55 + G[0] * 0.5) - g) * w; b += (poil[2] * 0.6 * Math.min(1, 0.55 + G[0] * 0.5) - b) * w;
        } else if (V.rase || nom === 'soldat') { const w = 0.1 * pousse(0, x, y, f) * s * (age + 0.6); r *= 1 - w; g *= 1 - w * 0.9; b *= 1 - w * 0.7; } // joue rasée du matin
      }
    }
    px[0] = r; px[1] = g; px[2] = b;
  };
  const vu = new Uint8Array(W * H); let t0 = performance.now();
  for (let t = 0; t < idx.length; t += 3) {
    const i = idx[t], j = idx[t + 1], k = idx[t + 2], ym = Math.min(P[i * 3 + 1], P[j * 3 + 1], P[k * 3 + 1]), th = (Math.min(tete[i], tete[j], tete[k]) > 0.4 && ym > T.cou) || (ym > T.cou && Math.max(P[i * 3 + 1], P[j * 3 + 1], P[k * 3 + 1]) < 0 && Math.abs(P[i * 3]) < 9), mn = T.mains && Math.min(main[i], main[j], main[k]) > 0.4; if (!th && !mn) continue;
    if (th && Math.max(P[i * 3 + 1], P[j * 3 + 1], P[k * 3 + 1]) > 22 && !V.galon) continue;
    const X = [i, j, k].map((q) => uv.getX(q) * W), Y = [i, j, k].map((q) => (fy ? 1 - uv.getY(q) : uv.getY(q)) * H), d = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(d) < 1e-6) continue;
    // (débord d'un texel et demi : sinon l'ancienne couleur reparaît en liseré aux coutures)
    const x0 = Math.max(0, Math.floor(Math.min(...X) - 2)), x1 = Math.min(W - 1, Math.ceil(Math.max(...X) + 2)), y0 = Math.max(0, Math.floor(Math.min(...Y) - 2)), y1 = Math.min(H - 1, Math.ceil(Math.max(...Y) + 2)), bord = 2.2 / Math.sqrt(Math.abs(d));
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const a = xx + 0.5 - X[0], b = yy + 0.5 - Y[0], v = (a * (Y[2] - Y[0]) - (X[2] - X[0]) * b) / d, w = ((X[1] - X[0]) * b - a * (Y[1] - Y[0])) / d, u = 1 - v - w, m = Math.min(u, v, w); if (m < -bord) continue;
      const q = yy * W + xx, deja = vu[q]; if (deja === 2 || (deja && m < 0)) continue; if (deja) { D[q * 4] = B.data[q * 4]; D[q * 4 + 1] = B.data[q * 4 + 1]; D[q * 4 + 2] = B.data[q * 4 + 2]; } vu[q] = m < 0 ? 1 : 2;
      texel(q * 4, P[i * 3] * u + P[j * 3] * v + P[k * 3] * w, P[i * 3 + 1] * u + P[j * 3 + 1] * v + P[k * 3 + 1] * w, P[i * 3 + 2] * u + P[j * 3 + 2] * v + P[k * 3 + 2] * w, th); D[q * 4] = px[0]; D[q * 4 + 1] = px[1]; D[q * 4 + 2] = px[2]; D[q * 4 + 3] = px[3];
    }
    if (performance.now() - t0 > 5) { await souffler(); t0 = performance.now(); } // (jamais une image figée : on peint par petits bouts)
  }
  const t = new THREE.DataTexture(D, W, H); // (même sens que l'image d'origine : les octets partent tels quels)
  t.flipY = fy; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = tex.anisotropy; t.channel = tex.channel; t.needsUpdate = true;
  t.onUpdate = () => { t.image = { data: null, width: W, height: H }; t.onUpdate = null; }; // (la copie en mémoire est rendue)
  return t;
}

// --- la forme ------------------------------------------------------------------------------------------------
function deformer(nom, C, o) {
  if (!o) return null; const T = TETES[nom], { P, tete, ceinture: Q, epaule: E, k } = C, out = new Float32Array(P.length), v = new THREE.Vector3(), r = new THREE.Vector3(), N = P.length / 3;
  for (let i = 0; i < N; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], f = P[i * 3 + 2], a = Math.abs(x), s = Math.sign(x); let dx = 0, dy = 0, df = 0;
    if (tete[i] > 0.5 && f > -11 && y < T.sourcil + 1) {
      const nz = bosse((x / 1.5) ** 2 + ((y - T.nez - 1.5) / 1.9) ** 2) * sm(-0.6, 1.2, f); df += (o.nez ?? 0) * 1.25 * nz; dy -= (o.nez ?? 0) * 0.45 * nz; dx += s * Math.min(1, a) * (o.nez ?? 0) * 0.28 * nz;
      const mt = bosse((x / 2.6) ** 2 + ((y + 4.4) / 1.9) ** 2) * sm(-6, -2, f); dy -= (o.menton ?? 0) * 0.9 * mt; df += (o.menton ?? 0) * 0.7 * mt;
      const mc = bosse(((a - 5.6) / 2.4) ** 2 + ((y + 2.4) / 2.6) ** 2); dx += s * (o.machoire ?? 0) * mc;
      const jo = bosse(((a - 4.8) / 1.9) ** 2 + ((y - 1.8) / 2) ** 2) * sm(-9, -6, f); dx += s * (o.joues ?? 0) * 0.75 * jo; df += (o.joues ?? 0) * 0.4 * jo;
    } else if (tete[i] < 0.3 && a < E.x + 1.5) { // (les bras gardent leur place : prises d'arme inchangées)
      const u = y - Q.y - 4, dev = f - Q.z, l = Math.hypot(x, dev) || 1, ve = bosse((u / 13) ** 2) * sm(-8, 6, dev) * (o.ventre ?? 0); dx += (x / l) * ve * 0.7; df += (dev / l) * ve;
      const ca = (o.carrure ?? 0) * bosse(((y - E.y + 9) / 15) ** 2) * sm(3, 9, a) * sm(E.x + 1.5, E.x - 5, a) * 0.6; dx += s * ca; df += Math.sign(dev) * ca * 0.5;
    }
    v.set(x + dx, y + dy, f + df).applyMatrix4(C.M); r.copy(v).toArray(out, i * 3);
  }
  return new THREE.BufferAttribute(out, 3);
}

// --- les poils -----------------------------------------------------------------------------------------------
function poils(nom, C, geo, V) {
  const [forme, long] = V.barbe, F = FORMES[forme], { P, tete, idx } = C, N = long < 0.4 ? 3 : long < 1.2 ? 6 : 11, norm = geo.attributes.normal, pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
  const rang = new Map(), S = [], I = [];
  for (let t = 0; t < idx.length; t += 3) { // les triangles du visage que la barbe touche (sommets, milieux et centre)
    const v = [idx[t], idx[t + 1], idx[t + 2]]; if (v.some((q) => tete[q] < 0.5 || P[q * 3 + 2] < -13)) continue; let m = 0;
    for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.34, 0.33, 0.33], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) m = Math.max(m, pousse(F, ...[0, 1, 2].map((e) => P[v[0] * 3 + e] * a + P[v[1] * 3 + e] * b + P[v[2] * 3 + e] * c)));
    if (m < 0.05) continue; for (const q of v) { if (!rang.has(q)) { rang.set(q, S.length); S.push(q); } I.push(rang.get(q)); }
  }
  if (!S.length) return null; const n = S.length, g = new THREE.BufferGeometry(), at = (T, k) => new T(n * N * k), p = at(Float32Array, 3), t = at(Float32Array, 3), h = at(Float32Array, 1), no = at(Float32Array, 3), uu = at(Float32Array, 2), uv = C.uv, b = at(si.array.constructor, 4), w = at(sw.array.constructor, 4), id = [];
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), bas = new THREE.Vector3(0, 1, 0).transformDirection(C.M);
  for (let c = 0; c < N; c++) for (let i = 0; i < n; i++) {
    const q = S[i], o = c * n + i, H = (c + 0.6) / N; nn.fromBufferAttribute(norm, q).normalize(); v.fromBufferAttribute(pos, q);
    const l = long * C.k * H, x = P[q * 3], y = P[q * 3 + 1], m = F === 3 || y > 0.2 ? 0.55 : 1; // (moustache : plus rase que la barbe)
    v.addScaledVector(nn, l * m * (F === 3 ? 0.75 : 0.7)).addScaledVector(bas, -l * H * (F === 3 ? 0.5 : 0.55) * m); if (F === 3) v.addScaledVector(new THREE.Vector3(1, 0, 0).transformDirection(C.M), Math.sign(x) * l * H * Math.min(1, Math.abs(x) / 3) * 0.9); // les pointes partent sur les côtés
    v.toArray(p, o * 3); nn.toArray(no, o * 3); t[o * 3] = x; t[o * 3 + 1] = y; t[o * 3 + 2] = P[q * 3 + 2]; h[o] = H; uu[o * 2] = uv.getX(q); uu[o * 2 + 1] = uv.getY(q); for (let e = 0; e < 4; e++) { b[o * 4 + e] = si.array[q * 4 + e]; w[o * 4 + e] = sw.array[q * 4 + e]; }
  }
  for (let c = 0; c < N; c++) for (const i of I) id.push(i + c * n);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3)); g.setAttribute('aT', new THREE.BufferAttribute(t, 3)); g.setAttribute('aU', new THREE.BufferAttribute(uu, 2)); g.setAttribute('aH', new THREE.BufferAttribute(h, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(b, 4, si.normalized)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, sw.normalized)); g.setIndex(id); return g;
}
function matierePoil(V, tex) {
  const c = CHEVEUX[V.poil], m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace), side: THREE.DoubleSide }), F = FORMES[V.barbe[0]], uD = { value: V.barbe[2] };
  m.defines = { NO_SNOW: '', FORME: F };
  m.onBeforeCompile = (s) => {
    s.uniforms.uDens = uD; s.uniforms.uPeau = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aT; attribute float aH; attribute vec2 aU; varying vec2 vU; varying vec3 vT; varying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vH = aH; vU = aU;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vT; varying float vH; varying vec2 vU; uniform sampler2D uPeau; uniform float uDens; ${BARBE_GLSL}
      float ph(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { // un brin par case : 0,8 mm de large, couché vers le bas ; plus fin vers la pointe
        float m = pousse(vT.x, vT.y, vT.z) * uDens * smoothstep(0.3, 0.7, texture2D(uPeau, vU).a), ang = atan(vT.x, vT.z + 11.0) * 11.0, u = ang * 12.0 + vH * 1.1 * sin(vT.y * 2.1 + ang), col = floor(u), q = vT.y * 2.6 + ph(vec2(col, 7.0)) * 9.0, lig = floor(q);
        if (m < 0.12 + 0.62 * ph(vec2(col + 13.0, floor(vT.y * 1.3)))) discard; // (bords clairsemés, jamais une découpe)
        float brin = ph(vec2(col + 91.0, lig + 57.0)), larg = 1.0 - abs(fract(u) - 0.5) * 2.0, net = clamp(1.4 - fwidth(u) * 0.75, 0.0, 1.0);
        float lon = mix(0.78, 0.5 + 0.5 * brin, net) * smoothstep(0.1, 0.9, m);
        if (vH > lon || mix(0.6, larg, net) < 0.12 + 0.75 * vH / max(lon, 0.05) * 0.8) discard;
        diffuseColor.rgb *= (0.66 + 0.5 * vH) * mix(1.0, 0.68 + 0.64 * ph(vec2(col, lig + 3.0)), net);
      }`);
  };
  m.customProgramCacheKey = () => `poil${F}`; return m;
}

const faites = new Map(); // « modèle|n° » → { tex, position, poils, mat }
/** Donne à cet humain (avatar déjà bâti) le visage et la carrure de la variante `n`. `joueur` : ni taille ni ventre changés. */
export async function varier(human, nom, n, { joueur = false } = {}) {
  const L = VARIANTES[nom]; if (!L || !human?.model || !human.isAvatar) return null; const v = ((n % L.length) + L.length) % L.length, V = L[v]; if (V.tel) { human.variante = v; return V; } const cle = `${nom}|${v}|${joueur ? 1 : 0}`;
  const C = relever(nom, human.model); if (!C) return null; let sk = null; human.model.traverse((o) => { if (o.isSkinnedMesh && !sk && o.name !== 'barbe') sk = o; }); const mat = [].concat(sk.material)[0]; C.uv ??= sk.geometry.attributes.uv;
  if (!faites.has(cle)) faites.set(cle, (async () => {
    const jumeau = faites.get(`${nom}|${v}|${joueur ? 0 : 1}`), forme = V.forme && (joueur ? { ...V.forme, ventre: 0 } : V.forme);
    const tex = jumeau ? (await jumeau).tex : await peindre(nom, C, mat.map, V), position = deformer(nom, C, forme);
    let geo = sk.geometry; if (position) { geo = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(sk.geometry.attributes)) geo.setAttribute(k, k === 'position' ? position : a); geo.setIndex(sk.geometry.index); for (const q of sk.geometry.groups) geo.addGroup(q.start, q.count, q.materialIndex); }
    const pg = V.barbe ? poils(nom, C, geo, V) : null; return { tex, geo, pg, mat: pg ? matierePoil(V, tex) : null };
  })());
  const o = await faites.get(cle);
  for (const m of [].concat(sk.material)) { m.map = o.tex; if (V.use) usure(m, V.use, C); m.needsUpdate = true; } sk.geometry = o.geo; // (boîte de tir : celle prise au repos, posée sur le maillage)
  human.model.getObjectByName('barbe')?.removeFromParent();
  if (o.pg) { const b = new THREE.SkinnedMesh(o.pg, o.mat); b.name = 'barbe'; b.position.copy(sk.position); b.quaternion.copy(sk.quaternion); b.scale.copy(sk.scale); b.bind(sk.skeleton, sk.bindMatrix); b.frustumCulled = false; b.castShadow = false; b.userData.noShadow = true; b.raycast = () => {}; sk.parent.add(b); }
  if (!joueur && V.taille) human.group.scale.setScalar(V.taille);
  human.variante = v; return V;
}
// Uniforme qui a servi : poussière qui monte des souliers, drap passé
function usure(m, k, C) {
  const prev = m.onBeforeCompile, cle = m.customProgramCacheKey?.bind(m), uk = { value: k }, sol = { value: new THREE.Vector3(...[0, 1, 2].map((e) => C.Mi.elements[e * 4 + 1])) }, y0 = { value: C.Mi.elements[13] };
  m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.uUse = uk; s.uniforms.uUseN = sol; s.uniforms.uUseY = y0; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uUseN; uniform float uUseY; varying vec3 vUse;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUse = vec3(position.x, dot(uUseN, position) + uUseY, position.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uUse; varying vec3 vUse;').replace('#include <map_fragment>', `#include <map_fragment>
      { float un = sin(vUse.x * 0.61 + 1.3) * sin(vUse.z * 0.53) + 0.6 * sin(vUse.x * 1.9 + vUse.y * 0.7) * sin(vUse.y * 1.3), ub = smoothstep(-95.0, -165.0, vUse.y + un * 7.0) * uUse; // (hauteur en cm sous la bouche)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.245, 0.18) * (0.35 + dot(diffuseColor.rgb, vec3(0.7))), ub * 0.5);
        float ul = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(ul) * 1.1 + 0.008, uUse * (vUse.y < -9.0 && vUse.y > -150.0 ? 0.16 + 0.06 * un : 0.0)); }`); };
  m.customProgramCacheKey = () => `${cle ? cle() : ''}|use`;
}
