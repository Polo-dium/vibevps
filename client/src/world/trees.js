import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail } from '../render/detail.js';

// ARBRES PARTAGÉS (les deux villes + Bellecour HD) : un houppier en grappe
// de lobes bosselés, ombré en couleurs de sommets (dessous sombre, cime
// éclairée = occlusion ambiante « cuite »), et un tronc qui se divise en
// charpentières qui montent dans le feuillage. Géométries uniques,
// partagées par tous les InstancedMesh — rayon ≈ 1,6 et hauteur 2,4 comme
// les primitives qu'elles remplacent (mêmes matrices d'instance).

function makeRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// FEUILLAGE EN CARTES (paliers Élevé et Moyen) : ~60 petits plans portant
// une grappe de feuilles découpées (texture canvas, alphaTest), répartis
// dans l'ellipsoïde du houppier, + un cœur sombre qui bouche les jours.
// Normales « sphériques » (du centre vers l'extérieur, un peu vers le ciel)
// : l'arbre s'éclaire comme un volume rond et doux, pas comme 60 plans.
// Moins de triangles que les lobes à facettes (≈150 contre ≈640), et une
// silhouette dentelée crédible. Mêmes dimensions que l'ancien houppier
// (mêmes matrices d'instance partout).
const CORE_UV = 0.02; // coin opaque de la texture réservé au cœur
let leafTex = null;
function leafTexture() {
  if (leafTex) return leafTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(777);
  // Fond transparent mais de la couleur moyenne des feuilles : les mipmaps
  // ne virent pas au noir sur les bords découpés
  g.fillStyle = 'rgba(205,210,195,0)';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    // Feuilles serrées au centre, plus éparses vers le bord de la grappe
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * S * 0.42;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const len = 14 + rand() * 16, wid = 6 + rand() * 6;
    const v = 185 + rand() * 70, warm = rand() * 20;
    g.save();
    g.translate(x, y);
    g.rotate(rand() * Math.PI * 2);
    g.fillStyle = `rgb(${v - 10 + warm},${v},${v - 25})`;
    g.beginPath();
    g.ellipse(0, 0, len / 2, wid / 2, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = `rgba(60,70,40,0.35)`; // nervure
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
    g.restore();
  }
  // Coin opaque pour le cœur sombre du houppier
  g.fillStyle = 'rgb(120,125,110)';
  g.fillRect(0, S - 12, 12, 12);
  leafTex = new THREE.CanvasTexture(c);
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.anisotropy = 4;
  return leafTex;
}

function cardsCrownGeometry(n) {
  const rand = makeRand(4243);
  const R = [1.9, 1.5, 1.9];
  const pos = [], nor = [], uv = [], col = [];
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const sphereN = (p) => v3(p.x / (R[0] * R[0]), p.y / (R[1] * R[1]) + 0.25, p.z / (R[2] * R[2])).normalize();
  const shade = (p) => {
    const rr = Math.hypot(p.x / R[0], p.y / R[1], p.z / R[2]);
    return THREE.MathUtils.clamp(0.72 + rr * 0.4 + (p.y / R[1]) * 0.14, 0.62, 1.28);
  };
  for (let i = 0; i < n; i++) {
    // Plutôt vers la surface (cœur rempli par le noyau sombre)
    const dir = v3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    const rr = 0.55 + 0.45 * Math.cbrt(rand());
    const c = v3(dir.x * R[0] * rr, dir.y * R[1] * rr, dir.z * R[2] * rr);
    const nrm = dir.clone().add(v3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(1.2)).normalize();
    const t1 = v3(0, 1, 0).cross(nrm);
    if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0);
    t1.normalize().applyAxisAngle(nrm, rand() * Math.PI * 2);
    const t2 = nrm.clone().cross(t1).normalize();
    const h = 0.6 + rand() * 0.25;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => c.clone().addScaledVector(t1, a * h).addScaledVector(t2, b * h));
    const uvs = [[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const p = corners[k];
      pos.push(p.x, p.y, p.z);
      const sn = sphereN(p);
      nor.push(sn.x, sn.y, sn.z);
      uv.push(...uvs[k]);
      const v = shade(p);
      col.push(v, v, v);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // Cœur sombre (bouche les trous entre les cartes)
  const core = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  core.scale(R[0] * 0.62, R[1] * 0.6, R[2] * 0.62);
  const cp = core.attributes.position;
  const cuv = new Float32Array(cp.count * 2).fill(CORE_UV);
  const ccol = new Float32Array(cp.count * 3).fill(0.45);
  core.setAttribute('uv', new THREE.BufferAttribute(cuv, 2));
  core.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
  core.computeVertexNormals();
  return mergeGeometries([geo, core]);
}

const useCards = () => detail.level !== 'bas';

// Matériau de feuillage assorti à treeCrownGeometry() (à utiliser partout)
export function treeFoliageMaterial(color) {
  if (!useCards()) return new THREE.MeshLambertMaterial({ color, flatShading: true, vertexColors: true });
  const m = new THREE.MeshLambertMaterial({
    color, vertexColors: true, map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide,
  });
  // Double face SANS retourner la normale côté envers : les normales
  // sphériques valent pour les deux faces d'une carte
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ''));
  };
  m.customProgramCacheKey = () => 'feuillage-cartes';
  return m;
}

let crownGeo = null;
export function treeCrownGeometry() {
  if (crownGeo) return crownGeo;
  if (useCards()) {
    crownGeo = cardsCrownGeometry(detail.high ? 64 : 42);
    return crownGeo;
  }
  const rand = makeRand(4242);
  const lobes = [
    [0, 0, 0, 1.15], [0.75, 0.25, 0.2, 0.8], [-0.7, 0.2, -0.25, 0.82], [0.15, 0.3, 0.8, 0.75],
    [-0.2, 0.35, -0.8, 0.72], [0.1, 0.85, 0.05, 0.78], [0.55, -0.35, -0.5, 0.6], [-0.5, -0.3, 0.55, 0.6],
  ];
  const parts = lobes.map(([x, y, z, r]) => {
    // 80 triangles par lobe en Élevé, 20 ailleurs (×8 lobes × centaines d'arbres)
    const g = new THREE.IcosahedronGeometry(r, detail.high ? 1 : 0);
    const p = g.attributes.position;
    // Bosselage déterministe : chaque sommet poussé/rentré un peu
    for (let i = 0; i < p.count; i++) {
      const k = 0.86 + rand() * 0.28;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.translate(x, y, z);
    return g.toNonIndexed();
  });
  const geo = mergeGeometries(parts);
  geo.scale(1.35, 1.25, 1.35);
  // Occlusion cuite : sombre en dessous et au cœur, clair en haut
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), r = Math.hypot(p.getX(i), p.getZ(i));
    const v = THREE.MathUtils.clamp(0.55 + (y + 1.2) * 0.22 + r * 0.06, 0.45, 1.12);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals(); // facettes (non indexé) = feuillage lisible
  crownGeo = geo;
  return geo;
}

let trunkGeo = null;
export function treeTrunkGeometry() {
  if (trunkGeo) return trunkGeo;
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.2, 0.32, 2.4, 8);
  parts.push(trunk);
  // Collet évasé au pied
  const flare = new THREE.CylinderGeometry(0.32, 0.46, 0.3, 8);
  flare.translate(0, -1.05, 0);
  parts.push(flare);
  // Charpentières : trois branches qui partent en biais dans le houppier
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const b = new THREE.CylinderGeometry(0.07, 0.13, 1.6, 6);
    b.translate(0, 0.8, 0);
    b.rotateZ(0.55);
    b.rotateY(a);
    b.translate(0, 0.9, 0);
    parts.push(b);
  }
  trunkGeo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  trunkGeo.computeVertexNormals();
  return trunkGeo;
}

// Tronc d'hiver : sans les amorces de charpentières du tronc d'été (sans
// feuillage, elles sortaient en moignons coupés net) — la couronne nue
// (bareCrownGeometry) porte ses propres charpentières.
let bareTrunkGeo = null;
export function bareTrunkGeometry() {
  if (bareTrunkGeo) return bareTrunkGeo;
  // le fût va jusqu'à la FOURCHE de la couronne nue (instance à 3,6 s,
  // fourche à −0,2 × 0,95 s → 2,2 au-dessus du centre du tronc)
  // (29/12/2026) fût LISSE à 12 pans, conicité vivante, empattements au pied : les normales étaient calculées à plat (sommets non partagés)
  const C = 12, R = [[-1.2, 0.47, 0.20], [-1.02, 0.39, 0.15], [-0.72, 0.325, 0.08], [0, 0.275, 0.05], [1.1, 0.205, 0.045], [2.25, 0.135, 0]];
  const pos = [], uv = [], ix = [];
  R.forEach(([y, r, c], j) => { for (let i = 0; i <= C; i++) {
    const a = ((i % C) / C) * Math.PI * 2, k = r * (1 + c * (Math.cos(a * 4 + 0.7) * 0.7 + Math.cos(a * 3 + 2.1 + y * 0.6) * 0.5));
    pos.push(Math.sin(a) * k, y, Math.cos(a) * k); uv.push(i / C, (y + 1.2) / 3.45);
    if (i < C && j + 1 < R.length) { const p = j * (C + 1) + i, q = p + C + 1; ix.push(p, p + 1, q + 1, p, q + 1, q); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; // couture : la première et la dernière colonne ont la même normale
  for (let j = 0; j < R.length; j++) { const p = j * (C + 1), q = p + C, v = new THREE.Vector3(n.getX(p) + n.getX(q), n.getY(p) + n.getY(q), n.getZ(p) + n.getZ(q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); }
  bareTrunkGeo = g.toNonIndexed(); // (l'imposteur et les instances attendent des sommets à plat)
  return bareTrunkGeo;
}

// PERSISTANTS DES COLLINES (14/12/2026) : un CÈDRE en étages au lieu du
// houppier rond des feuillus teinté sombre (il sortait en boule noire à bord
// dentelé sur les pentes de Fourvière, seul arbre vert de l'hiver). Six
// étages de plateaux de rameaux presque horizontaux qui rétrécissent vers la
// flèche (cône à facettes au seul palier Bas), couleurs de sommets :
// dessus des plateaux éclairé, dessous dans l'ombre. Origine et gabarit de
// l'ancien houppier persistant (matrices d'instance inchangées) ; ~130
// triangles. Palier Bas : cône à facettes.
let everGeo = null;
export function everCrownGeometry() {
  if (everGeo) return everGeo;
  const rand = makeRand(5150);
  const parts = [];
  const coneCol = (g, v) => {
    const n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(v), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).fill(CORE_UV), 2));
    return g;
  };
  // cœur : flèche conique (sert aussi de couronne au palier Bas)
  const core = new THREE.ConeGeometry(0.75, 4.6, 8, 1, true).toNonIndexed();
  core.translate(0, 1.0, 0);
  core.computeVertexNormals();
  // (le cœur ne sert qu'au palier Bas : sous les plateaux, ombré par eux, il
  // sortait en cône noir au milieu de l'arbre)
  if (!useCards()) parts.push(coneCol(core, 0.9));
  if (useCards()) {
    const pos = [], nor = [], uv = [], col = [];
    const TIERS = 6;
    for (let k = 0; k < TIERS; k++) {
      const t = k / (TIERS - 1);
      const y = -1.1 + t * 3.7 + (rand() - 0.5) * 0.15;
      const R = 0.45 + 1.85 * Math.pow(1 - t, 0.85);
      const nCards = Math.max(6, Math.round(12 - t * 6));
      const a0 = rand() * Math.PI * 2;
      for (let i = 0; i < nCards; i++) {
        const a = a0 + (i / nCards) * Math.PI * 2 + (rand() - 0.5) * 0.4;
        const L = R * (0.85 + rand() * 0.3), W = 1.1 + R * 0.45;
        // plateau : du tronc vers l'extérieur, légèrement retombant au bout
        const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const side = new THREE.Vector3(-out.z, 0, out.x);
        // deux nappes par rayon : une à plat qui retombe, une plus relevée
        // (le plateau a de l'épaisseur, vu de côté comme d'en dessous)
        const droop = (i % 2 ? 0.12 : -0.22) - rand() * 0.12;
        const base = new THREE.Vector3(out.x * 0.15, y, out.z * 0.15);
        const tip = base.clone().addScaledVector(out, L); tip.y += droop * L;
        const corners = [
          base.clone().addScaledVector(side, -W * 0.3), base.clone().addScaledVector(side, W * 0.3),
          tip.clone().addScaledVector(side, W * 0.5), tip.clone().addScaledVector(side, -W * 0.5),
        ];
        // normale : vers le ciel, un peu vers l'extérieur (le plateau prend la lumière)
        const n = out.clone().multiplyScalar(0.35); n.y = 1; n.normalize();
        const uvs = [[0.04, 0.03], [0.96, 0.03], [0.96, 0.97], [0.04, 0.97]];
        const shade = [0.62, 0.62, 1.12, 1.12].map((v) => v * (0.82 + 0.32 * t) * (0.92 + rand() * 0.16));
        for (const q of [0, 1, 2, 0, 2, 3]) { // une face : matériau double face, normale non retournée
          const p = corners[q];
          pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
          uv.push(...uvs[q]);
          col.push(shade[q], shade[q], shade[q]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    parts.push(g);
  }
  everGeo = mergeGeometries(parts);
  return everGeo;
}

// Rameaux de cèdre : une branchette en arête (axe + aiguilles en pinceaux),
// élargie vers le bout, dans une carte qui part du tronc (u = travers,
// v = du tronc vers la pointe).
let needleTex = null;
function needleTexture() {
  if (needleTex) return needleTex;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(818);
  g.fillStyle = 'rgba(190,200,185,0)';
  g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  // contour en éventail : étroit au tronc (bas), large au bout (haut)
  const halfW = (v) => S * (0.12 + 0.36 * Math.pow(v, 0.7));
  for (let b = 0; b < 9; b++) {
    const x0 = S / 2 + (rand() - 0.5) * S * 0.2, a = (rand() - 0.5) * 0.9;
    for (let i = 0; i < 70; i++) {
      const v = Math.pow(rand(), 0.6);
      const y = S - 4 - v * (S - 10);
      const x = x0 + Math.sin(a) * v * S * 0.6 + (rand() - 0.5) * 2 * halfW(v) * 0.85;
      if (Math.abs(x - S / 2) > halfW(v)) continue;
      // pinceau d'aiguilles : petites touffes de traits
      const lum = 150 + rand() * 90;
      g.strokeStyle = `rgb(${lum - 18},${lum},${lum - 22})`;
      g.lineWidth = 1.4;
      const n = 6 + Math.floor(rand() * 5);
      for (let k = 0; k < n; k++) {
        const ang = rand() * Math.PI * 2, len = 5 + rand() * 7;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len * 0.6); g.stroke();
      }
    }
  }
  g.fillStyle = 'rgb(110,118,104)';
  g.fillRect(0, S - 12, 12, 12); // coin opaque du cœur (CORE_UV)
  needleTex = new THREE.CanvasTexture(c);
  needleTex.colorSpace = THREE.SRGBColorSpace;
  needleTex.anisotropy = 4;
  return needleTex;
}

// Matériau des persistants : teinte portée par la couleur d'instance (le
// matériau reste blanc — la double teinte d'avant noircissait tout)
export function everFoliageMaterial() {
  if (!useCards()) return new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true });
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: needleTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ''));
  };
  m.defines = { ...m.defines, NEIGE_FEUILLAGE: NEIGE_CEDRE.toFixed(2) };
  m.customProgramCacheKey = () => 'cedre-cartes';
  return m;
}

// Plantation instanciée : spots = [[x, z, échelle, sol]...]. Même gabarit
// que l'arbre de la vraie ville (tronc centré à 1,2·s, houppier à 3,6·s).
export function plantTrees(ctx, spots, { leaf = 0x4f7d3a, seed = 7 } = {}) {
  if (!spots.length) return null;
  const rand = makeRand(seed);
  const trunks = new THREE.InstancedMesh(treeTrunkGeometry(),
    new THREE.MeshLambertMaterial({ color: 0x5d4632 }), spots.length);
  const crowns = new THREE.InstancedMesh(treeCrownGeometry(), treeFoliageMaterial(leaf), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  spots.forEach(([x, z, s = 1, y = 0], i) => {
    q.setFromAxisAngle(up, rand() * Math.PI * 2);
    m.compose(new THREE.Vector3(x, y + 1.2 * s, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + 3.6 * s, z), q, new THREE.Vector3(s, s * 0.95, s));
    crowns.setMatrixAt(i, m);
  });
  // La couleur du matériau porte déjà la teinte : les couleurs d'instance
  // ne sont que des variations relatives (≈ blanc ± 15 %).
  for (let i = 0; i < spots.length; i++) {
    const v = 0.85 + rand() * 0.3;
    crowns.setColorAt(i, col.setRGB(v * (0.95 + rand() * 0.1), v, v * (0.95 + rand() * 0.1)));
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  crowns.instanceColor.needsUpdate = true;
  trunks.castShadow = crowns.castShadow = true;
  trunks.receiveShadow = crowns.receiveShadow = true;
  ctx.scene.add(trunks, crowns);
  return { trunks, crowns };
}

// Platane d'hiver : couronne de branches nues en TROIS ordres — 5
// charpentières qui s'ouvrent en coupe, 3 branches chacune qui se courbent
// vers l'extérieur, 2 à 3 rameaux fins dont les pointes dessinent un dôme
// arrondi (la silhouette des platanes des quais). Couleurs de sommets :
// écorce claire tachetée olive/beige sur le gros bois, rameaux bruns. Origine
// = centre de l'ancien houppier, le tronc s'arrête ~1,2 m plus bas.
// ~520 triangles, une géométrie partagée par toutes les instances.
// part de neige qui tient sur les rameaux nus et sur les plateaux d'un cèdre :
// à 1, un houppier vu d'en haut sortait en confettis blancs, un cèdre en fantôme
export const NEIGE_NU = 0.38, NEIGE_CEDRE = 0.5;
let bareGeo = null;
export function bareCrownGeometry() {
  if (bareGeo) return bareGeo;
  const parts = [];
  const up = new THREE.Vector3(0, 1, 0);
  const cA = new THREE.Color(0xc9c2a8), cB = new THREE.Color(0x8f8a72), cT = new THREE.Color(0x5a4a3c);
  const limb = (a, b, r0, r1, sides, c0, c1) => {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, sides, 1, true);
    // couleur : bas → haut du segment
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(c0).lerp(c1, pos.getY(i) / L + 0.5);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // bois plein : toutes les coordonnées de texture dans la moitié OPAQUE
    // de l'atlas des rameaux (bareCrownMaterial)
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 / 6, 0.5);
    g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
    g.translate(a.x, a.y, a.z);
    parts.push(g);
  };
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // taches de l'écorce : chaque charpentière tire sa nuance
  const bark = () => cA.clone().lerp(cB, rnd() * 0.8);
  const twigs = []; // [départ, bout, largeur, hauteur, croisée] des cartes de rameaux
  const tips = []; // pointes du dôme : cartes de menu bois
  // Charpentières à DEUX étages (v3) : deux basses qui partent du fût et
  // s'ouvrent presque à plat, quatre hautes depuis la fourche — la couronne
  // est un ovoïde plein jusqu'en bas (avant : un V depuis un seul point, une
  // ombrelle d'acacia vue de la pelouse).
  const base = new THREE.Vector3(0, -1.25, 0), low = new THREE.Vector3(0, -0.75, 0), fork = new THREE.Vector3(0, -0.2, 0);
  // (âme mince : le FÛT monte jusqu'à la fourche — bareTrunkGeometry. La
  // couronne est élargie par instance (rayon relevé au LiDAR) bien plus que
  // le tronc : cette âme, à 17 cm, sortait en manchon plus gros que le fût)
  limb(base, low, 0.07, 0.07, 5, cA, cA);
  limb(low, fork, 0.07, 0.065, 5, cA, cA);
  // les pointes se posent sur un ovoïde (centre 0,6 m au-dessus du centre
  // d'instance, 2,2 m de rayon à plat, 2,3 m en hauteur)
  const C = new THREE.Vector3(0, 0.6, 0), RX = 2.2, RY = 2.3;
  const onShell = (p, k) => {
    const v = p.clone().sub(C);
    const e = Math.hypot(Math.hypot(v.x, v.z) / RX, v.y / RY);
    return C.clone().addScaledVector(v, k / Math.max(e, 1e-3));
  };
  const arms = [];
  for (let k = 0; k < 2; k++) arms.push({ from: low, a: k * Math.PI + 0.7 + rnd() * 0.5, out: 1.0 + rnd() * 0.3, rise: 0.45 + rnd() * 0.25, nb: 2, r0: 0.085 });
  for (let k = 0; k < 4; k++) arms.push({ from: fork, a: (k / 4) * Math.PI * 2 + 0.2 + rnd() * 0.5, out: 0.6 + rnd() * 0.35, rise: 1.05 + rnd() * 0.45, nb: 3, r0: 0.1 });
  for (const A of arms) {
    const t1 = new THREE.Vector3(A.from.x + Math.cos(A.a) * A.out, A.from.y + A.rise, A.from.z + Math.sin(A.a) * A.out);
    const c1 = bark();
    limb(A.from, t1, A.r0, A.r0 * 0.65, 5, cA, c1);
    twigs.push([A.from, t1, 2.4, 2.4, true]);
    for (let j = 0; j < A.nb; j++) {
      const b = A.a + (j - (A.nb - 1) / 2) * 0.6 + (rnd() - 0.5) * 0.3;
      const reach = 0.65 + rnd() * 0.45;
      const lift = A.nb === 2 ? 0.35 + rnd() * 0.35 : 0.75 + rnd() * 0.55;
      let t2 = new THREE.Vector3(t1.x + Math.cos(b) * reach, t1.y + lift, t1.z + Math.sin(b) * reach);
      // la branche reste DANS la couronne
      const sh = onShell(t2, 1);
      if (t2.distanceTo(C) > sh.distanceTo(C) * 0.8) t2 = onShell(t2, 0.8);
      limb(t1, t2, 0.05, 0.028, 4, c1, cB);
      twigs.push([t1, t2, 2.0, 2.2, false]);
      const nt = 3 + (rnd() < 0.5 ? 1 : 0);
      for (let m = 0; m < nt; m++) {
        const e = b + (m - (nt - 1) / 2) * 0.5 + (rnd() - 0.5) * 0.4;
        const guess = new THREE.Vector3(t2.x + Math.cos(e) * 0.8, t2.y + 0.4 + rnd() * 0.5, t2.z + Math.sin(e) * 0.8);
        // pointe ramenée sur l'ovoïde : couronne arrondie, pas en balai
        const tip = onShell(guess, 0.93 + rnd() * 0.07);
        limb(t2, tip, 0.022, 0.008, 3, cB, cT);
        tips.push(tip);
      }
    }
  }
  // RAMURE FINE (14/12/2026, v2 — « la moitié des feuilles et rien en
  // haut », Polo) : un platane d'hiver est une COQUILLE de menu bois au bout
  // des branches. Deux sortes de cartes : des bouquets dressés le long des
  // charpentières et des branches (ils montent du cœur vers le dôme) et un
  // fouillis de rameaux à CHAQUE POINTE du dôme, à plat sur sa surface — la
  // couronne se ferme jusqu'en haut, l'intérieur reste ajouré. Cartes
  // doublées dos à dos (même normale, vers le ciel et l'extérieur) : le
  // matériau est en FrontSide, un dos de carte ne sort plus noir. Atlas en
  // trois bandes (bois plein | bouquet | fouillis) séparées par des
  // gouttières : aucune bavure d'une bande sur l'autre, même en mip grossier
  // (avant, une colonne opaque montait au bord de chaque panneau).
  const twigC0 = new THREE.Color(0x544a47), twigC1 = new THREE.Color(0x786d6a);
  const GUT = 1 / 3 / 8;
  const BAND = { bouquet: [1 / 3 + GUT, 2 / 3 - GUT], fouillis: [2 / 3 + GUT, 1 - GUT] };
  const card = (base, dir, w, h, roll, band, nrm) => {
    const d = dir.clone().normalize();
    // axe de largeur : horizontal perpendiculaire à la carte, tourné de `roll`
    const side = new THREE.Vector3(-d.z, 0, d.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize().applyAxisAngle(d, roll);
    let n = nrm;
    if (!n) {
      const radial = new THREE.Vector3(base.x + d.x * h * 0.5, 0, base.z + d.z * h * 0.5);
      n = radial.lengthSq() > 1e-4 ? radial.normalize().multiplyScalar(0.75) : radial.set(0, 0, 0);
      n.y = 0.6; n.normalize();
    }
    const [U0, U1] = BAND[band];
    const pos = [], nor = [], uvs = [], col = [], c = new THREE.Color();
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = base.clone().addScaledVector(side, (u - 0.5) * w).addScaledVector(d, v * h);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      uvs.push(U0 + u * (U1 - U0), 0.01 + v * 0.98);
      c.copy(twigC0).lerp(twigC1, band === 'bouquet' ? v : 0.35 + 0.65 * Math.min(1, (p.y + 0.5) / 2.8));
      col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); // recto + verso
    parts.push(g);
  };
  for (const [from, to, w, h, crossed] of twigs) {
    const d = new THREE.Vector3().subVectors(to, from).normalize();
    d.y += 0.35; d.normalize(); // les rameaux montent plus que la branche
    // la carte part du DÉBUT de la branche : le voile couvre toute sa longueur
    const base = from.clone().lerp(to, 0.35);
    const roll = rnd() * Math.PI;
    card(base, d, w, h, roll, 'bouquet');
    if (crossed) card(base, d, w * 0.9, h * 0.95, roll + Math.PI / 2, 'bouquet');
  }
  // fouillis des pointes : carte centrée sur la pointe, à peu près tangente
  // au dôme (son « haut » suit la pente du dôme), un peu de travers
  const ctr = new THREE.Vector3(0, 0.6, 0);
  for (const tip of tips) {
    const out = tip.clone().sub(ctr).normalize();
    const d = up.clone().addScaledVector(out, -out.y);
    if (d.lengthSq() < 0.02) d.set(1, 0, 0);
    d.normalize().addScaledVector(out, (rnd() - 0.3) * 0.7).normalize();
    const sz = 1.35 + rnd() * 0.45;
    const n = out.clone().multiplyScalar(0.7); n.y += 0.55; n.normalize();
    card(tip.clone().addScaledVector(d, -sz * 0.5), d, sz, sz, (rnd() - 0.5) * 0.8, 'fouillis', n);
  }
  // les cylindres ouverts et les cartes portent leurs propres normales
  for (const p of parts) if (p.index === null) p.setIndex([...Array(p.attributes.position.count).keys()]);
  const g = mergeGeometries(parts);
  return (bareGeo = g);
}

// Mipmaps TRAMÉES pour une texture en alphaTest : chaque niveau est la
// moyenne exacte de l'alpha du niveau 0 (continue, jamais seuillée en
// cascade), puis tramée en tout-ou-rien (bruit fixe) — un pixel passe le
// seuil avec la probabilité de la densité de rameaux. De loin, un bouquet
// clairsemé devient un voile piqué, un bouquet dense un voile plus serré ;
// sans ça, les rameaux fins s'évaporaient (moyenne sous le seuil) ou, à
// couverture « conservée », se figeaient en pâtés à bord net (les ombrelles
// de la Tête d'Or). `zones` : bandes [x0, x1[ en fraction de largeur,
// réduites SÉPARÉMENT ; la chaîne s'arrête à `minW` pixels par zone.
export function coverageMips(cv, { zones = [[0, 1]], minW = 16 } = {}) {
  const W = cv.width, H = cv.height;
  const src = cv.getContext('2d').getImageData(0, 0, W, H);
  const d0 = src.data;
  for (let i = 0; i < d0.length; i += 4) { d0[i] = d0[i + 1] = d0[i + 2] = 255; } // couleur portée par les sommets
  const levels = [src];
  let al = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) al[i] = d0[i * 4 + 3] / 255;
  let w = W, h = H, seed = 9157;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (w > 1 && h > 1) {
    const nw = w >> 1, nh = h >> 1;
    if (zones.some(([a, b]) => (b - a) * nw < minW)) break;
    const na = new Float32Array(nw * nh);
    // moyenne 2 × 2, sans mélanger deux zones (colonnes paires/impaires du même côté)
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const i0 = 2 * y * w + 2 * x;
      na[y * nw + x] = (al[i0] + al[i0 + 1] + al[i0 + w] + al[i0 + w + 1]) / 4;
    }
    const out = new ImageData(nw, nh), od = out.data;
    for (let i = 0; i < nw * nh; i++) {
      od[i * 4] = od[i * 4 + 1] = od[i * 4 + 2] = 255;
      // trame : alpha 1 avec la probabilité de la densité (un peu renforcée :
      // le filtrage bilinéaire autour du seuil en reperd une part)
      od[i * 4 + 3] = rnd() < Math.min(1, na[i] * 1.15) ? 255 : 0;
    }
    levels.push(out);
    al = na; w = nw; h = nh;
  }
  const tex = new THREE.Texture(src);
  tex.mipmaps = levels;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Matériau partagé des platanes d'hiver : atlas 768 × 256 en trois bandes
// — bois plein (opaque, teinté par les couleurs de sommets) | bouquet de
// rameaux qui part du bas de la carte et s'ouvre en dôme | fouillis de
// rameaux sans direction (cartes des pointes) — et quelques boules de
// platane (les fruits restent tout l'hiver).
let bareMat = null;
export function bareCrownMaterial() {
  if (bareMat) return bareMat;
  const B = 256, W = 3 * B, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, B, H);
  g.strokeStyle = '#fff';
  g.lineCap = 'round';
  let seed = 2611;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const gut = B / 8;
  const balls = [];
  const stroke = (x, y, x2, y2, len, w) => {
    g.lineWidth = Math.max(1.1, w);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (rnd() - 0.5) * len * 0.25, (y + y2) / 2 + (rnd() - 0.5) * len * 0.15, x2, y2); g.stroke();
  };
  // bande 2 : bouquet dans une demi-ellipse posée sur le bas de la carte
  {
    const xa = B + gut, xb = 2 * B - gut, cx = (xa + xb) / 2, rx = (xb - xa) / 2 - 2;
    const inside = (x, y) => { const ex = (x - cx) / rx, ey = (H - 2 - y) / (H - 8); return ey >= 0 && ex * ex + ey * ey <= 1; };
    const branch = (x, y, a, len, w, depth) => {
      const x2 = x + Math.cos(a) * len, y2 = y - Math.sin(a) * len;
      if (!inside(x2, y2)) { if (rnd() < 0.05) balls.push([x, y]); return; }
      stroke(x, y, x2, y2, len, w);
      if (depth <= 0) { if (rnd() < 0.05) balls.push([x2, y2]); return; }
      const n = depth > 4 ? 2 : 2 + (rnd() < 0.3 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const sp = (i - (n - 1) / 2) * (0.42 + rnd() * 0.22);
        branch(x2, y2, a + sp + (rnd() - 0.5) * 0.12, len * (0.72 + rnd() * 0.1), w * 0.72, depth - 1);
      }
    };
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + (k - 1) * 0.5 + (rnd() - 0.5) * 0.15;
      branch(cx + (rnd() - 0.5) * 6, H - 3, a, 50 + rnd() * 10, 2.6, 7);
    }
  }
  // bande 3 : fouillis dans un disque — des brindilles qui partent de
  // quelques rameaux traversants, dans tous les sens (vu de face, le bout
  // d'une branche de platane est un buisson de petits rameaux)
  {
    const xa = 2 * B + gut, xb = 3 * B - gut, cx = (xa + xb) / 2, cy = H / 2, R = (xb - xa) / 2 - 2;
    const inside = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= R * R;
    const sprig = (x, y, a, len, w, depth) => {
      const x2 = x + Math.cos(a) * len, y2 = y - Math.sin(a) * len;
      if (!inside(x2, y2)) return;
      stroke(x, y, x2, y2, len, w);
      if (depth <= 0) { if (rnd() < 0.04) balls.push([x2, y2]); return; }
      for (let i = 0; i < 2; i++) sprig(x2, y2, a + (i ? 1 : -1) * (0.35 + rnd() * 0.35), len * (0.7 + rnd() * 0.12), w * 0.7, depth - 1);
    };
    for (let k = 0; k < 7; k++) {
      const a = rnd() * Math.PI * 2, r0 = R * (0.75 + rnd() * 0.2);
      // départ près du bord, vers l'intérieur : le disque se remplit sans cœur plein
      sprig(cx + Math.cos(a) * r0, cy - Math.sin(a) * r0, a + Math.PI + (rnd() - 0.5) * 0.9, 34 + rnd() * 10, 1.9, 5);
    }
  }
  // boules de platane pendues à un fil
  g.fillStyle = '#fff';
  g.lineWidth = 1;
  for (const [x, y] of balls) {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6); g.stroke();
    g.beginPath(); g.arc(x, y + 8, 2.6, 0, Math.PI * 2); g.fill();
  }
  const tex = coverageMips(cv, { zones: [[0, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 1]], minW: 16 });
  tex.anisotropy = 4;
  bareMat = new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, map: tex, alphaTest: 0.5 });
  bareMat.defines = { ...bareMat.defines, NEIGE_FEUILLAGE: NEIGE_NU.toFixed(2) };
  bareMat.userData.noSeason = true; // écorce et rameaux : rien à recolorer
  return bareMat;
}

// Écorce de platane : plaques qui s'écaillent (beige, olive, gris clair) —
// canvas procédural partagé par les troncs de la ville
let barkTex = null;
export function planeBarkTexture() {
  if (barkTex) return barkTex;
  // (29/12/2026) PLAQUES : l'écorce du platane tombe par écailles — bord franc, fine ombre dessous, le bois neuf crème ou vert d'eau
  const W = 256, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); g.fillStyle = '#928c75'; g.fillRect(0, 0, W, H);
  let seed = 4242; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tones = ['#aca58a', '#9f997d', '#878169', '#b7b196', '#7d7863', '#9a9477', '#c1bca4', '#8c8b70'];
  for (let i = 0; i < 230; i++) {
    const x = rnd() * W, y = rnd() * H, w = 7 + rnd() * rnd() * 34, h = w * (1.1 + rnd() * 1.3), a = rnd() * 0.7 - 0.35, n = 7 + ((rnd() * 5) | 0), R = Array.from({ length: n }, () => 0.68 + rnd() * 0.42), ton = tones[(rnd() * tones.length) | 0];
    for (const ox of [0, x < 60 ? W : x > W - 60 ? -W : null]) for (const oy of [0, y < 90 ? H : y > H - 90 ? -H : null]) {
      if (ox == null || oy == null) continue;
      const trace = (dx, dy, e) => { g.beginPath(); for (let k = 0; k <= n; k++) { const t = (k / n) * 6.28319, r = R[k % n], px = Math.cos(t) * w * 0.5 * r * e, py = Math.sin(t) * h * 0.5 * r * e, X = x + ox + dx + px * Math.cos(a) - py * Math.sin(a), Y = y + oy + dy + px * Math.sin(a) + py * Math.cos(a); k ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); g.fill(); };
      g.fillStyle = 'rgba(58,52,40,0.42)'; trace(1, 1.6, 1.05); g.fillStyle = ton; trace(0, 0, 1);
    }
  }
  for (let i = 0; i < 2600; i++) { const v = rnd(); g.fillStyle = v < 0.5 ? 'rgba(70,64,48,0.20)' : 'rgba(214,208,186,0.18)'; g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1 + rnd() * 4); }
  barkTex = new THREE.CanvasTexture(cv);
  barkTex.colorSpace = THREE.SRGBColorSpace;
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  return barkTex;
}
