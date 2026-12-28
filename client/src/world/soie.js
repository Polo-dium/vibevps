import * as THREE from 'three';
import { PALIERS } from '../../../shared/canuts.js';

// LES SOIES DES CANUTS (24/12/2026) : cinq motifs peints à graine fixe (inventés),
// et le FOULARD que porte l'avatar de celui qui les a tissés. Le rang porté vient
// du serveur (`so` à l'arrivée d'un joueur, message `soie` quand il en change) :
// tout le monde voit le foulard des autres, et le sien en baissant les yeux.
// Un seul maillage par foulard, géométrie et matières partagées.

const T = 256;
const hasard = (g0) => { let s = g0; return () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; }; };
// dessine `f` aux neuf positions qui font déborder un motif d'un bord sur l'autre
const partout = (g, x, y, f) => { for (const a of [-T, 0, T]) for (const b of [-T, 0, T]) { g.save(); g.translate(x + a, y + b); f(g); g.restore(); } };
const feuille = (g, l, w) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(w, -l * 0.45, 0, -l); g.quadraticCurveTo(-w, -l * 0.45, 0, 0); g.fill(); };

const PEINTRES = {
  raye(g) { // bandes grenat, ivoire et or, de largeurs inégales
    g.fillStyle = '#efe4cb'; g.fillRect(0, 0, T, T);
    for (const [x, l, c] of [[0, 44, '#7c1f33'], [50, 5, '#c79a3a'], [62, 5, '#c79a3a'], [92, 18, '#2f3f63'], [128, 44, '#7c1f33'], [178, 5, '#c79a3a'], [190, 5, '#c79a3a'], [220, 18, '#2f3f63']]) { g.fillStyle = c; g.fillRect(x, 0, l, T); }
  },
  chevron(g) { // losanges emboîtés, bleu de Prusse et ivoire
    g.fillStyle = '#1f4167'; g.fillRect(0, 0, T, T);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) partout(g, i * 128 + 64, j * 128 + 64, (q) => {
      for (const [r, c] of [[62, '#e9dfc6'], [52, '#1f4167'], [42, '#8fb0c4'], [30, '#1f4167'], [18, '#d9ab4a'], [9, '#7c1f33']]) { q.fillStyle = c; q.beginPath(); q.moveTo(0, -r); q.lineTo(r, 0); q.lineTo(0, r); q.lineTo(-r, 0); q.fill(); }
    });
  },
  feuillage(g) { // damas : feuilles ton sur ton, vert et or pâle
    g.fillStyle = '#1f5344'; g.fillRect(0, 0, T, T);
    for (const [x, y, s] of [[64, 150, 1], [192, 22, -1], [192, 278, -1], [64, -106, 1]]) partout(g, x, y, (q) => {
      q.strokeStyle = '#9fc6a4'; q.lineWidth = 4; q.beginPath(); q.moveTo(0, 60); q.quadraticCurveTo(26 * s, 0, 0, -66); q.stroke();
      for (let i = 0; i < 5; i++) for (const c of [-1, 1]) { q.save(); q.translate(12 * s * Math.sin(1.4 + i * 0.6), 44 - i * 24); q.rotate(c * (1.05 - i * 0.1)); q.fillStyle = (i + (c > 0 ? 1 : 0)) % 2 ? '#8dba96' : '#5f9a7c'; feuille(q, 42 - i * 4, 15); q.restore(); }
      q.fillStyle = '#e3cd8c'; q.beginPath(); q.arc(0, -72, 9, 0, 7); q.fill();
    });
  },
  soleil(g) { // soleils d'or sur bleu nuit
    g.fillStyle = '#16203f'; g.fillRect(0, 0, T, T);
    const r = hasard(11);
    for (let i = 0; i < 46; i++) { const a = r(); partout(g, r() * T, r() * T, (q) => { q.fillStyle = a > 0.7 ? '#f0d98a' : '#6f7fb0'; q.fillRect(-1.5, -1.5, 3, 3); }); }
    for (const [x, y, k] of [[64, 64, 1], [192, 192, 1], [192, 64, 0.42], [64, 192, 0.42]]) partout(g, x, y, (q) => {
      q.scale(k, k);
      for (let i = 0; i < 16; i++) { q.save(); q.rotate((i * Math.PI) / 8); q.fillStyle = i % 2 ? '#e0a93c' : '#f3cf6e'; q.translate(0, -19); feuille(q, i % 2 ? 24 : 37, 6); q.restore(); }
      q.fillStyle = '#f3cf6e'; q.beginPath(); q.arc(0, 0, 17, 0, 7); q.fill();
      q.fillStyle = '#b9762a'; q.beginPath(); q.arc(0, 0, 11, 0, 7); q.fill(); q.fillStyle = '#ffe9a8'; q.beginPath(); q.arc(0, 0, 6, 0, 7); q.fill();
    });
  },
  brocart(g) { // grand façonné : médaillons d'or sur cramoisi
    g.fillStyle = '#6d0f22'; g.fillRect(0, 0, T, T);
    for (const [x, y] of [[0, 0], [128, 128]]) partout(g, x, y, (q) => {
      q.strokeStyle = '#d9a63c'; q.lineWidth = 5; q.beginPath(); q.moveTo(0, -92); q.bezierCurveTo(64, -58, 64, 58, 0, 92); q.bezierCurveTo(-64, 58, -64, -58, 0, -92); q.stroke();
      q.lineWidth = 2; q.strokeStyle = '#f7dd92'; q.beginPath(); q.moveTo(0, -80); q.bezierCurveTo(52, -50, 52, 50, 0, 80); q.bezierCurveTo(-52, 50, -52, -50, 0, -80); q.stroke();
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) for (const c of [-1, 1]) { q.save(); q.scale(1, s); q.rotate(c * (0.35 + i * 0.32)); q.translate(0, -8); q.fillStyle = i % 2 ? '#c9902e' : '#f0c65c'; feuille(q, 50 - i * 8, 9); q.restore(); }
        q.save(); q.scale(1, s); q.translate(0, -52); q.fillStyle = '#ffe7a3'; q.beginPath(); q.arc(0, 0, 8, 0, 7); q.fill(); q.restore();
      }
      q.fillStyle = '#ffe7a3'; q.beginPath(); q.arc(0, 0, 13, 0, 7); q.fill(); q.fillStyle = '#6d0f22'; q.beginPath(); q.arc(0, 0, 7, 0, 7); q.fill(); q.fillStyle = '#f0c65c'; q.beginPath(); q.arc(0, 0, 3.5, 0, 7); q.fill();
    });
    for (let i = 0; i < 64; i++) { g.fillStyle = 'rgba(240,198,92,0.4)'; g.fillRect((i % 8) * 32 + ((i >> 3) % 2) * 16, (i >> 3) * 32, 3, 3); }
  },
};

const toiles = new Map(), textures = new Map(), matieres = new Map();
/** canvas 256 × 256 du motif (rang 1 à 5), répétable */
export function toile(rang) {
  const id = PALIERS[rang - 1]?.id;
  if (!id) return null;
  if (toiles.has(rang)) return toiles.get(rang);
  const c = document.createElement('canvas'); c.width = c.height = T;
  const g = c.getContext('2d');
  PEINTRES[id](g);
  for (let y = 0; y < T; y += 2) { g.fillStyle = y % 4 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.07)'; g.fillRect(0, y, T, 1); } // le grain de la trame
  toiles.set(rang, c);
  return c;
}
export function textureSoie(rang) {
  if (textures.has(rang)) return textures.get(rang);
  const t = new THREE.CanvasTexture(toile(rang));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  textures.set(rang, t);
  return t;
}
function matiere(rang) {
  if (matieres.has(rang)) return matieres.get(rang);
  const m = new THREE.MeshPhongMaterial({ map: textureSoie(rang), specular: 0x3f3a33, shininess: 26, side: THREE.DoubleSide, emissive: 0x2a2622, emissiveMap: textureSoie(rang) });
  m.defines = { NO_SNOW: '' };
  matieres.set(rang, m);
  return m;
}

// --- le foulard ------------------------------------------------------------
// En mètres, repère du porteur : x à sa droite, y vers le haut, z vers l'arrière ;
// origine à la base du cou. Deux tours, un nœud, deux pans sur la poitrine.
let forme = null;
function foulardGeo() {
  if (forme) return forme;
  const pos = [], uv = [], idx = [];
  const nappe = (N, M, f, ku, kv) => { // surface paramétrée (i le long, j en travers)
    const b = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { pos.push(...f(i / N, j / M)); uv.push((j / M) * kv, (i / N) * ku); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = b + i * (M + 1) + j; idx.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); }
  };
  // tours du cou : boudins aplatis, plissés, plus bas devant que derrière
  for (const [r, dy, e, ph] of [[0.088, 0.005, 0.03, 0], [0.079, 0.042, 0.026, 1.7]]) nappe(26, 8, (s, t) => {
    const a = s * Math.PI * 2, c = t * Math.PI * 2, pli = 1 + 0.12 * Math.sin(a * 5 + ph + c);
    const R = r + Math.cos(c) * e * 0.72 * pli;
    return [Math.sin(a) * R * 1.04, dy + Math.sin(c) * e * pli + 0.03 * Math.cos(a) - 0.016, Math.cos(a) * R - 0.012 - 0.018 * Math.max(0, -Math.cos(a))];
  }, 3.2, 0.7);
  // nœud
  nappe(10, 8, (s, t) => { const a = s * Math.PI, c = t * Math.PI * 2; return [Math.sin(a) * Math.cos(c) * 0.036, -0.052 + Math.cos(a) * 0.032, -0.128 + Math.sin(a) * Math.sin(c) * 0.027]; }, 0.3, 0.6);
  // pans : ils s'évasent et suivent la poitrine
  for (const [sx, l, ph] of [[-1, 0.33, 0], [1, 0.27, 2]]) nappe(9, 5, (s, t) => {
    const w = 0.026 + 0.04 * Math.min(1, s * 1.6), x = (t - 0.5) * 2 * w;
    return [sx * (0.014 + 0.05 * s) + x, -0.06 - s * l, -0.136 - 0.05 * Math.sin(Math.min(1, s * 1.5) * 1.5) + 0.008 * Math.sin(t * 7 + ph + s * 3) - 0.004 * sx];
  }, 1.1, 0.42);
  forme = new THREE.BufferGeometry();
  forme.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  forme.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  forme.setIndex(idx);
  forme.computeVertexNormals();
  return forme;
}

// Ce que l'on porte se pose d'après le squelette au REPOS (matrices de liaison) : cela
// tombe juste quelle que soit la pose du moment. `repos(model)` : les os au repos,
// `attacher(os, origine, x, y, z)` : matrice d'un repère EN MÈTRES → cet os. Sert aussi
// aux bijoux de cristal (bijoux.js).
const _m = new THREE.Matrix4();
export function repos(model) {
  let sk = null;
  model.traverse((o) => { if (o.isSkinnedMesh && !sk && o.skeleton?.bones.some((b) => b.name === 'Bip01_Neck')) sk = o; });
  if (!sk) return null;
  const { bones, boneInverses } = sk.skeleton, rang = (n) => bones.findIndex((b) => b.name === n);
  const P = (n) => { const i = rang(n); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(_m.copy(boneInverses[i]).invert()); };
  const ech = (m) => new THREE.Vector3().setFromMatrixScale(m).x || 1;
  model.updateWorldMatrix(true, true);
  // mètres → unités de liaison (échelle du modèle ; ne dépend pas de la pose)
  const kDe = (i) => (model.parent ? ech(model.parent.matrixWorld) : 1) / ech(_m.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]));
  return {
    sk, P, existe: (n) => rang(n) >= 0, unite: (n) => kDe(rang(n)),
    attacher(nom, o, x, y, z) {
      const i = rang(nom), k = kDe(i);
      const rep = new THREE.Matrix4().makeBasis(x.clone().multiplyScalar(k), y.clone().multiplyScalar(k), z.clone().multiplyScalar(k)).setPosition(o);
      return { os: bones[i], mat: new THREE.Matrix4().multiplyMatrices(boneInverses[i], rep), rep };
    },
  };
}
/** le buste au repos : { nom de l'os, cou, x (droite), y (haut), z (arrière) } */
export function buste(R) {
  const cou = R.P('Bip01_Neck'), tete = R.P('Bip01_Head'), bas = R.P('Bip01_Spine'), bg = R.P('Bip01_L_UpperArm'), bd = R.P('Bip01_R_UpperArm');
  const nom = ['Bip01_Spine2', 'Bip01_Spine1', 'Bip01_Spine'].find(R.existe);
  if (!cou || !tete || !bas || !bg || !bd || !nom) return null;
  const x = bd.clone().sub(bg).normalize(), y = tete.clone().sub(bas); y.addScaledVector(x, -y.dot(x)).normalize();
  return { nom, cou, tete, x, y, z: x.clone().cross(y), larg: bd.distanceTo(bg) };
}
function attache(model) {
  const R = repos(model), B = R && buste(R);
  return B ? R.attacher(B.nom, B.cou, B.x, B.y, B.z) : null;
}

/** Met (rang 1 à 5), change ou retire (0) le foulard d'un humain : avatar ou sculpté. */
export function mettreFoulard(human, rang) {
  const g = human?.group;
  if (!g) return null;
  let f = g.userData.foulard;
  if (!PALIERS[rang - 1]) { if (f) f.visible = false; return null; }
  if (!f) {
    f = new THREE.Mesh(foulardGeo(), matiere(rang));
    f.name = 'foulard'; f.userData.noShadow = true; f.frustumCulled = false; f.matrixAutoUpdate = false;
    if (human.model) {
      const a = attache(human.model);
      if (!a) return null;
      f.matrix.copy(a.mat).multiply(_m.makeTranslation(0, 0.012, 0));
      a.os.add(f);
    } else { f.matrix.makeScale(1.32, 1.12, 1.3).setPosition(0, 1.575, -0.025); g.add(f); } // (palier Bas : humain sculpté)
    g.userData.foulard = f;
  }
  f.material = matiere(rang); f.visible = true;
  return f;
}

// L'ÉCHARPE DE KÉVIN (28/12/2026) : la même forme, tricotée à rayures rouges et bleues, sans écusson ni nom
let tricot = null;
export function mettreEcharpe(human) {
  const f = mettreFoulard(human, 1); if (!f) return null;
  if (!tricot) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'), T = ['#c3202f', '#17337f', '#c3202f', '#eceae2', '#17337f', '#c3202f', '#17337f', '#eceae2'];
    T.forEach((t, i) => { g.fillStyle = t; g.fillRect(0, i * 32, 64, 32); }); g.globalAlpha = 0.16; for (let y = 0; y < 256; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < 64; x += 4) { g.fillStyle = (x + y) % 8 ? '#000' : '#fff'; g.fillRect(x, y, 2, 3); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    tricot = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }); tricot.userData.noSeason = true;
  }
  f.material = tricot; f.name = 'echarpe'; f.matrix.scale(new THREE.Vector3(1.22, 1.14, 1.2)); return f;
}
