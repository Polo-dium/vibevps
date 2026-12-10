import * as THREE from 'three';
import { roadHalf } from './roadfit.js';
import { detail } from '../render/detail.js';
import { carGeometry, carSpec, makeCarMaterial } from './carModels.js';
import { lodInstances } from '../render/instlod.js';

// VOITURES GARÉES (ville OSM) : en créneau le long des rues qui ont un
// trottoir, d'un côté sur les rues moyennes, des deux sur les larges. Jamais
// dans un carrefour, sur un pont, dans l'eau ni sur une place. Modèles de
// l'atelier commun (carModels.js : citadines, berlines, quelques fourgons et
// coupés), teinte de carrosserie par instance. UN InstancedMesh par modèle et
// par finesse pour toute la ville, trié par distance (lodInstances) : version
// allégée à moins de NEAR m, version lointaine jusqu'à SHOW m — 8 draw calls
// au plus, quel que soit le nombre de voitures. Placement déterministe (hash).

const NEAR = 110;
const SHOW = 230;
// modèle tiré au hash : surtout des citadines, comme dans les rues de Lyon
const MIX = ['citadine', 'citadine', 'berline', 'citadine', 'berline', 'fourgon', 'citadine', 'coupe', 'berline', 'citadine'];

const PAINTS = [0xf2f2ef, 0xf2f2ef, 0x1d1f22, 0x7d8288, 0xb9bdc1, 0x23344f, 0x8e1f1c, 0xcfc3a5, 0x3e4f3c, 0x5a2f4a];

const hash = (n) => {
  let h = Math.imul(n | 0, 2654435761) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return h >>> 0;
};

// Côtés stationnés d'une rue (+1 / -1 le long de la normale gauche du tracé,
// ri = rang de la rue dans data.roads compté à partir de 1). Lu aussi par
// traffic.js : les voies de circulation se rangent À CÔTÉ des voitures garées.
export const PARK_W = 2.2; // largeur réservée au stationnement, bordure comprise
export function parkingSides(r, ri) {
  if (detail.level === 'bas' || r.w < 7 || roadHalf(r) < 3.2) return [];
  return r.w >= 10 ? [-1, 1] : [hash(ri) % 2 ? 1 : -1];
}

export function createParkedCars(ctx, roads) {
  if (detail.level === 'bas') return null;
  const nodeKey = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`;
  const nodes = new Map();
  for (const r of roads) {
    for (let i = 0; i + 1 < r.p.length; i += 2) {
      const k = nodeKey(r.p[i], r.p[i + 1]);
      const o = nodes.get(k) ?? { n: 0, w: 0 };
      o.n++; o.w = Math.max(o.w, r.w);
      nodes.set(k, o);
    }
  }
  const blocked = (x, z) => ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z) ||
    (ctx.parkRects ?? []).some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) ||
    (ctx.bellecourRect && ctx.belleRot && (() => {
      const B = ctx.bellecourRect;
      return x > B.minX - 30 && x < B.maxX + 30 && z > B.minZ - 30 && z < B.maxZ + 30 && insideBelle(ctx, x, z);
    })());
  // Chaussées des AUTRES rues (index de tronçons à 20 m) : une voiture garée
  // ne doit pas déborder sur la voie d'une rue voisine (rues doublées en deux
  // sens uniques parallèles, fourches) — c'était 3 % des points de voie.
  const SEG = 20, segIdx = new Map();
  const sk = (i, j) => i * 100003 + j;
  roads.forEach((r, k) => {
    if (r.w < 5) return;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const s = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], roadHalf(r), k + 1];
      const i0 = Math.floor(Math.min(s[0], s[2]) / SEG), i1 = Math.floor(Math.max(s[0], s[2]) / SEG);
      const j0 = Math.floor(Math.min(s[1], s[3]) / SEG), j1 = Math.floor(Math.max(s[1], s[3]) / SEG);
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) {
        if (!segIdx.has(sk(a, b))) segIdx.set(sk(a, b), []);
        segIdx.get(sk(a, b)).push(s);
      }
    }
  });
  const onOtherRoad = (x, z, own) => {
    for (const s of segIdx.get(sk(Math.floor(x / SEG), Math.floor(z / SEG))) ?? []) {
      if (s[5] === own) continue;
      const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
      if (Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) < s[4] - 0.3) return true;
    }
    return false;
  };
  const lists = new Map();
  const placed = (ctx.parkedCars = []); // (lu par les contrôles de concordance des voies)
  let total = 0, ri = 0;
  for (const r of roads) {
    ri++;
    const sides = parkingSides(r, ri);
    if (!sides.length) continue; // chaussée resserrée : pas la place de se garer
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 12) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      const tA = (nodes.get(nodeKey(x1, z1))?.n ?? 0) >= 2 ? (nodes.get(nodeKey(x1, z1)).w / 2 + 5) : 3;
      const tB = (nodes.get(nodeKey(x2, z2))?.n ?? 0) >= 2 ? (nodes.get(nodeKey(x2, z2)).w / 2 + 5) : 3;
      for (const sd of sides) {
        const off = roadHalf(r) - 1.15;
        for (let s = tA + 2.3, k = 0; s < len - tB - 2.3; s += 5.3, k++) {
          const hh = hash(ri * 7919 + i * 131 + k * 17 + (sd > 0 ? 5 : 0));
          if (hh % 100 < 28) continue; // places libres
          const x = x1 + ux * s - uz * off * sd, z = z1 + uz * s + ux * off * sd;
          if (blocked(x, z) || blocked(x + ux * 2, z + uz * 2) || blocked(x - ux * 2, z - uz * 2)) continue;
          if (onOtherRoad(x, z, ri) || onOtherRoad(x + ux * 2.1, z + uz * 2.1, ri) || onOtherRoad(x - ux * 2.1, z - uz * 2.1, ri)) continue;
          const y = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0) + 0.03;
          // le long de la rue, dans le sens de circulation du côté (l'avant
          // des modèles est en -z, d'où le demi-tour)
          const yaw = Math.atan2(ux, uz) + (sd > 0 ? Math.PI : 0) + ((hh >>> 8) % 7 - 3) * 0.012;
          const type = MIX[(hh >>> 20) % MIX.length];
          if (!lists.has(type)) lists.set(type, []);
          lists.get(type).push([x, y, z, yaw, PAINTS[(hh >>> 12) % PAINTS.length]]);
          placed.push({ x, z, yaw, type, ri });
          // solide : boîte englobante de la voiture tournée
          const S = carSpec(type), hl = S.L / 2 + 0.07, hw = S.W / 2;
          const ex = Math.abs(Math.sin(yaw)) * hl + Math.abs(Math.cos(yaw)) * hw;
          const ez = Math.abs(Math.cos(yaw)) * hl + Math.abs(Math.sin(yaw)) * hw;
          ctx.colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: y, maxY: y + 1.35, car: true });
          total++;
        }
      }
    }
  }
  const mat = makeCarMaterial({ lights: 'off' }); // garées : phares éteints
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const [type, list] of lists) {
    for (const lod of [1, 2]) {
      const im = new THREE.InstancedMesh(carGeometry(type, lod), mat, list.length);
      list.forEach(([x, y, z, yaw, paint], i) => {
        im.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(Y, yaw), one));
        im.setColorAt(i, col.setHex(paint));
      });
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false; // tri par distance (lodInstances), pas de sphère sur toute la ville
      im.castShadow = lod === 1;
      im.receiveShadow = lod === 1;
      im.userData.noShadow = lod !== 1;
      ctx.scene.add(im);
      lodInstances(im, lod === 1 ? { maxD: NEAR } : { minD: NEAR, maxD: SHOW });
    }
  }
  console.log(`🚗 Voitures garées : ${total}`);
  return { total };
}

// Bellecour (place tournée) : pas de stationnement sur la place elle-même
function insideBelle(ctx, x, z) {
  const B = ctx.bellecourRect, R = ctx.belleRot;
  const bcx = R.cx ?? (B.minX + B.maxX) / 2, bcz = R.cz ?? (B.minZ + B.maxZ) / 2;
  const c = Math.cos(R.yaw), sn = Math.sin(R.yaw);
  const dx = x - bcx, dz = z - bcz;
  const lx = bcx + dx * c - dz * sn, lz = bcz + dx * sn + dz * c;
  return lx > B.minX && lx < B.maxX && lz > B.minZ && lz < B.maxZ;
}
