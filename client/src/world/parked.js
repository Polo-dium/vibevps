import * as THREE from 'three';
import { surCourse } from './routeFermee.js';
import { roadHalf } from './roadfit.js';
import { detail } from '../render/detail.js';
import { carGeometry, carSpec, carEye, makeCarMaterial, takeSharedRig, DRIVE_HELP } from './carModels.js';
import { deplacerInstance, lodInstances } from '../render/instlod.js';
import { MAP } from './mapScale.js';
import { roadPose } from './roadPose.js';

// VOITURES GARÉES (ville OSM) : en créneau le long des rues qui ont un
// trottoir, d'un côté sur les rues moyennes, des deux sur les larges. Jamais
// dans un carrefour, sur un pont, dans l'eau ni sur une place. Modèles de
// l'atelier commun (carModels.js : citadines, berlines, quelques coupés), teinte de carrosserie par instance. UN InstancedMesh par modèle et
// par finesse pour toute la ville, trié par distance (lodInstances) : version
// allégée à moins de NEAR m, version lointaine jusqu'à SHOW m — 8 draw calls
// au plus, quel que soit le nombre de voitures. Placement déterministe (hash).

// finesse 0 (complète sans habitacle, ~6 500 triangles, < 20 m) à hauteur de piéton ;
// pas au palier Bas (rendu logiciel, vieux PC)
const CLOSE = detail.level === 'bas' ? 0 : 20;
const NEAR = 110;
const SHOW = 230;
// modèle tiré au hash : surtout des citadines, comme dans les rues de Lyon
// (SUV et utilitaires : un sur cinq et un sur treize environ, comme en ville)
const MIX = ['citadine', 'citadine', 'berline', 'citadine', 'suv', 'berline', 'citadine', 'citadine', 'coupe',
  'suv', 'berline', 'citadine', 'utilitaire', 'suv', 'citadine', 'berline', 'suv', 'citadine', 'sport'];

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
  if (detail.level === 'bas') return [];
  // voie rapide, chaussées séparées (roadfit.js) : jamais de stationnement
  if (r.m || r.dual) return [];
  // stationnement connu d'OSM (fetch-osm.mjs : pk = 4 + 1 gauche + 2 droite) :
  // les côtés dits, tant qu'il reste la place de rouler (une file en sens
  // unique, deux sinon) — sinon on retire un côté
  if (r.pk != null && MAP.k > 1) {
    const h = roadHalf(r);
    let s = [];
    if (r.pk & 1) s.push(1);
    if (r.pk & 2) s.push(-1);
    const need = r.o ? 2.8 : 5.6;
    while (s.length && 2 * h - s.length * PARK_W - (2 - s.length) * 0.4 < need) s = s.length === 2 ? [hash(ri) % 2 ? 1 : -1] : [];
    return s;
  }
  if (MAP.k > 1) {
    // ville à l'échelle réelle : rues de quartier stationnées aussi, des deux
    // côtés quand la chaussée (ajustée aux façades) dépasse 10 m
    const h = roadHalf(r);
    if (r.w < 5.5 || h < 3.6) return [];
    return h >= 5 ? [-1, 1] : [hash(ri) % 2 ? 1 : -1];
  }
  if (r.w < 7 || roadHalf(r) < 3.2) return [];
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
  const blocked = (x, z) => ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z) || ctx.onTram?.(x, z) || ctx.passageSupAt?.(x, z) ||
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
  let prendre = null; // (posé sur chaque obstacle, world/heurts.js ; donné par driveAnyParked)
  const placed = (ctx.parkedCars = []); // (lu aussi par les contrôles de concordance des voies)
  const carBox = (c) => {
    const S = carSpec(c.type), hl = S.L / 2 + 0.07, hw = S.W / 2;
    const ex = Math.abs(Math.sin(c.yaw)) * hl + Math.abs(Math.cos(c.yaw)) * hw;
    const ez = Math.abs(Math.cos(c.yaw)) * hl + Math.abs(Math.sin(c.yaw)) * hw;
    return { minX: c.x - ex, maxX: c.x + ex, minZ: c.z - ez, maxZ: c.z + ez, minY: c.y, maxY: c.y + (S.roof ? S.roof[2] : 1.35), car: true,
      obb: [c.x, c.z, c.yaw, hl, hw], prendre: (b) => prendre?.(b) ?? null }; // forme tournée (moveCar)
  };
  // sol de la rue (pas un tablier au-dessus, pas une dalle) : solY au niveau de la rue
  const groundAt = (x, z) => {
    ctx.solY = -1e9;
    const h = ctx.terrainHeight?.(x, z) ?? 0;
    ctx.solY = undefined;
    return h;
  };
  let total = 0, ri = 0;
  for (const r of roads) {
    ri++;
    const sides = parkingSides(r, ri);
    if (!sides.length) continue; // chaussée resserrée : pas la place de se garer
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const x1 = r.p[i], z1 = r.p[i + 1], x2 = r.p[i + 2], z2 = r.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 12 || r.dv?.[i >> 1]) continue; // tronçon le long d'une autre chaussée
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
          if (surCourse(x, z, 13)) continue; // La Choulans : route de course
          if (onOtherRoad(x, z, ri) || onOtherRoad(x + ux * 2.1, z + uz * 2.1, ri) || onOtherRoad(x - ux * 2.1, z - uz * 2.1, ri)) continue;
          // le long de la rue, dans le sens de circulation du côté (l'avant
          // des modèles est en -z, d'où le demi-tour)
          const yaw = Math.atan2(ux, uz) + (sd > 0 ? Math.PI : 0) + ((hh >>> 8) % 7 - 3) * 0.012;
          // posée sur la chaussée : hauteur, tangage et roulis (roadPose.js)
          const { y, pitch, roll } = roadPose(groundAt, x, z, yaw, {});
          const type = MIX[(hh >>> 20) % MIX.length];
          if (!lists.has(type)) lists.set(type, []);
          lists.get(type).push([x, y, z, yaw, PAINTS[(hh >>> 12) % PAINTS.length], pitch, roll]);
          const pc = { x, y, z, yaw, pitch, roll, type, ri, i: lists.get(type).length - 1, paint: PAINTS[(hh >>> 12) % PAINTS.length] };
          pc.box = carBox(pc); // solide : boîte englobante de la voiture tournée
          ctx.colliders.push(pc.box);
          placed.push(pc);
          total++;
        }
      }
    }
  }
  const mat = makeCarMaterial({ lights: 'off' }); // garées : phares éteints
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color(), eu = new THREE.Euler();
  const lods = new Map(); // modèle → [entrées lodInstances finesses 0, 1, 2]
  for (const [type, list] of lists) {
    lods.set(type, []);
    for (const lod of CLOSE ? [0, 1, 2] : [1, 2]) {
      const im = new THREE.InstancedMesh(carGeometry(type, lod), mat, list.length);
      im.userData.auRetro = true; // (render/retros.js)
      list.forEach(([x, y, z, yaw, paint, pitch, roll], i) => {
        im.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one));
        // nuance propre à chaque voiture (±4 %) : deux voitures de la même
        // teinte ne sont plus identiques, et le shader en tire leur salissure
        const h = Math.imul((i + 1) * 2654435761, type.length * 40503 + 7) >>> 0;
        im.setColorAt(i, col.setHex(paint).multiplyScalar(0.96 + 0.08 * ((h % 1000) / 1000)));
      });
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false; // tri par distance (lodInstances), pas de sphère sur toute la ville
      im.castShadow = lod < 2;
      im.receiveShadow = lod < 2;
      im.userData.noShadow = lod === 2;
      ctx.scene.add(im);
      lods.get(type).push(lodInstances(im, lod === 0 ? { maxD: CLOSE } : lod === 1 ? { minD: CLOSE, maxD: NEAR } : { minD: NEAR, maxD: SHOW }));
    }
  }
  console.log(`🚗 Voitures garées : ${total}`);
  prendre = driveAnyParked(ctx, placed, lods, carBox);
  return { total };
}

// TOUTES LES VOITURES GARÉES SE CONDUISENT : UNE seule interaction qui se
// pose 4×/s sur la voiture garée la plus proche du joueur à pied (index à
// 20 m) — pas 1 200 entrées dans ctx.interactables. Au volant, l'instance est
// rangée sous le sol dans ses deux finesses (copie de référence de
// lodInstances, re-tri forcé) et la voiture en pièces partagée prend le
// relais ; à la descente, la MÊME instance est reposée là où l'on s'arrête.
function driveAnyParked(ctx, placed, lods, carBox) {
  const CELL = 20, grid = new Map(), gk = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
  const file = (c) => { const k = gk(c.x, c.z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c); };
  const unfile = (c) => { const a = grid.get(gk(c.x, c.z)); const j = a?.indexOf(c) ?? -1; if (j >= 0) a.splice(j, 1); };
  placed.forEach(file);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // réécrit la matrice de référence d'une voiture (les deux finesses)
  const eu = new THREE.Euler();
  function setRef(c, x, y, z, yaw, pitch = 0, roll = 0) {
    m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one);
    for (const e of lods.get(c.type)) {
      if (e.mats) {
        m4.toArray(e.mats, c.i * 16);
        e.xs[c.i] = x; e.zs[c.i] = z;
      } else {
        e.im.setMatrixAt(c.i, m4); // pas encore triée : la copie se fera dessus
      }
      e.px = Infinity; // re-tri au prochain passage
    }
  }
  const NAME = { citadine: 'la citadine', berline: 'la berline', coupe: 'le coupé', sport: 'la sportive', suv: 'le SUV', utilitaire: 'l’utilitaire' };
  // char (chars.js) : la voiture disparaît d'ici, une épave aplatie la remplace là-bas
  const retirer = (c) => { unfile(c); ctx.colliders.remove?.(c.box); setRef(c, 0, -60, 0, 0); if (near === c) near = null; return { type: c.type, paint: c.paint, x: c.x, y: c.y, z: c.z, yaw: c.yaw }; };
  ctx.ecraserGaree = (b) => { const c = (grid.get(gk((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)) ?? []).find((k) => k.box === b); return c ? retirer(c) : null; };
  ctx.ecraserGarees = (x, z, r) => { const l = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of [...(grid.get(gk(x + i * CELL, z + j * CELL)) ?? [])]) if (Math.hypot(c.x - x, c.z - z) < r) l.push(retirer(c)); return l; };
  // tapée ou visée par un obus (heurts.js) : elle quitte l'index le temps de bouger
  const poignee = (c) => {
    unfile(c); if (near === c) { near = null; gate.x = gate.z = 1e9; } c.chez ??= [c.x, c.z, c.y, c.yaw, c.pitch, c.roll];
    const bouger = (x, y, z, yaw, pitch, roll) => { m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one); for (const e of lods.get(c.type)) deplacerInstance(e.im, c.i, m4); };
    return { type: c.type, paint: c.paint, pitch: c.pitch, roll: c.roll, chez: c.chez, bouger,
      poser(b, o) { c.x = o.x; c.y = o.y; c.z = o.z; c.yaw = o.yaw; c.pitch = o.pitch; c.roll = o.roll; c.box = b; setRef(c, c.x, c.y, c.z, c.yaw, c.pitch, c.roll); file(c); },
      cacher() { bouger(0, -60, 0, 0, 0, 0); },
      revenir() { [c.x, c.z, c.y, c.yaw, c.pitch, c.roll] = c.chez; setRef(c, c.x, c.y, c.z, c.yaw, c.pitch, c.roll); ctx.colliders.push(c.box = carBox(c)); file(c); } };
  };
  let near = null, cur = null, car = null;
  const anchor = { position: new THREE.Vector3() };
  const gate = {
    x: 1e9, z: 1e9, r: 3.1, label: '',
    action: () => (cur ? park(true) : take()),
  };
  ctx.interactables.push(gate);

  function take() {
    if (!near || ctx.isDriving?.()) return;
    cur = near;
    unfile(cur);
    ctx.colliders.remove?.(cur.box);
    setRef(cur, 0, -60, 0, 0);
    const S = carSpec(cur.type);
    car = {
      heading: cur.yaw, speed: 0, thirdPerson: true, kind: cur.type,
      maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn,
      halfL: S.L / 2 + 0.07, halfW: S.W / 2, eye: carEye(cur.type),
      rig: takeSharedRig(ctx.scene, cur.type, cur.paint),
    };
    car.rig.group.position.set(cur.x, cur.y, cur.z);
    car.rig.group.rotation.y = cur.yaw;
    anchor.position.set(cur.x, cur.y, cur.z);
    gate.label = 'E — Couper le moteur et sortir';
    ctx.startDrive?.(car, anchor);
    ctx.notify?.(`🚗 ${NAME[cur.type] ?? 'la voiture'} — ${DRIVE_HELP}`);
  }
  function park(byPlayer) {
    const p = ctx.playerPos?.();
    if (p) { cur.x = p.x; cur.y = p.y; cur.z = p.z; }
    cur.yaw = car.heading;
    // reposée sur le sol au niveau où l'on descend (rue, pont, dalle)
    {
      const H = (x, z) => { ctx.solY = cur.y + 0.5; const h = ctx.terrainHeight?.(x, z) ?? 0; ctx.solY = undefined; return h; };
      const pz = roadPose(H, cur.x, cur.z, cur.yaw, {});
      if (Math.abs(pz.y - cur.y) < 1.5) { cur.y = pz.y; cur.pitch = pz.pitch; cur.roll = pz.roll; } else cur.pitch = cur.roll = 0;
    }
    ctx.scene.remove(car.rig.group);
    setRef(cur, cur.x, cur.y, cur.z, cur.yaw, cur.pitch, cur.roll);
    cur.box = carBox(cur);
    ctx.colliders.push(cur.box);
    file(cur);
    if (byPlayer) ctx.stopDrive?.(car, anchor);
    cur = null; car = null;
  }
  ctx.abortRides?.push(() => { if (cur) park(false); });

  let timer = 0;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    if (cur) { // au volant : l'interaction suit la voiture
      anchor.position.set(p.x, p.y, p.z);
      gate.x = p.x; gate.z = p.z;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    near = null;
    if (!ctx.isDriving?.()) {
      let best = 9;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const c of grid.get(gk(p.x + i * CELL, p.z + j * CELL)) ?? []) {
          const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
          if (d < best && Math.abs(c.y - p.y) < 2) { best = d; near = c; }
        }
      }
    }
    if (near) {
      gate.x = near.x; gate.z = near.z;
      gate.label = `E — Prendre ${NAME[near.type] ?? 'la voiture'}`;
    } else { gate.x = 1e9; gate.z = 1e9; }
  });
  return (b) => { const [x, z] = b.obb, c = (grid.get(gk(x, z)) ?? []).find((k) => k.box === b); return c ? poignee(c) : null; };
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
