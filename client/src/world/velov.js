import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';
import { MAP } from './mapScale.js';
import { PLAN } from '../../../shared/bellecour.js';

// Vélo'v 🚲 : les vélos rouges en libre-service. Des stations aux points connus de
// la ville, chaque vélo s'emprunte (E), se conduit en vue subjective (guidon et
// panier devant soi) et se repose où l'on veut — il redevient alors empruntable
// sur place (les vélos ne sont pas synchronisés, comme les voitures).
// (21/12/2026) Deux stations de Bellecour étaient de simples BOÎTES ROUGES posées
// par buildStreetFurniture, sans rien à emprunter : il n'y a plus qu'un modèle,
// et toutes les stations passent par ici. Vélos garés (deux finesses) et bornettes = 3
// InstancedMesh pour toute la ville, UNE interaction posée sur le plus proche.
const RED = 0xc4262e, GREY = 0xb4bac0, DARK = 0x1d1f23, STEEL = 0x8d949b;

export function pieces() {
  const P = [];
  const add = (g, hex) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    P.push(g);
  };
  const tube = (a, b, r, hex, n = 6) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
    const g = new THREE.CylinderGeometry(r, r, d.length(), n, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    add(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), hex);
  };
  const box = (w, h, l, x, y, z, hex, rx = 0) => add(new THREE.BoxGeometry(w, h, l).rotateX(rx).translate(x, y, z), hex);
  return { P, add, tube, box, fin: () => mergeGeometries(P) };
}

const R = 0.335, ZR = 0.56; // rayon de roue, demi-empattement
let geos = null;
function bake() {
  // roue centrée sur l'axe x : pneu, jante, moyeu, rayons
  const w = pieces();
  w.add(new THREE.TorusGeometry(R - 0.025, 0.027, 6, 22).rotateY(Math.PI / 2), DARK);
  w.add(new THREE.TorusGeometry(R - 0.055, 0.012, 4, 22).rotateY(Math.PI / 2), GREY);
  w.tube([-0.045, 0, 0], [0.045, 0, 0], 0.035, STEEL, 8);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI; w.tube([i % 2 ? 0.012 : -0.012, Math.cos(a) * (R - 0.05), Math.sin(a) * (R - 0.05)], [i % 2 ? -0.012 : 0.012, -Math.cos(a) * (R - 0.05), -Math.sin(a) * (R - 0.05)], 0.0035, GREY, 3); }
  const roue = w.fin();
  // cadre bas « col de cygne » (avant en −z)
  const c = pieces(), F = -ZR, B = ZR;
  const cou = [[0, 0.86, F + 0.17], [0, 0.6, F + 0.26], [0, 0.43, F + 0.42], [0, 0.37, -0.02], [0, 0.36, 0.12]];
  for (let i = 0; i + 1 < cou.length; i++) c.tube(cou[i], cou[i + 1], 0.036, RED, 8);
  c.tube([0, 0.36, 0.12], [0, 0.84, 0.3], 0.028, RED, 8);       // tube de selle
  c.tube([0, 0.84, 0.3], [0, 0.95, 0.335], 0.016, STEEL);       // tige
  c.tube([0, 1.03, F + 0.12], [0, 0.72, F + 0.21], 0.024, STEEL, 8); // potence
  for (const s of [-1, 1]) {
    c.tube([s * 0.05, R, B], [s * 0.03, 0.36, 0.12], 0.012, RED);   // bases
    c.tube([s * 0.05, R, B], [s * 0.02, 0.72, 0.26], 0.011, RED);   // haubans
    c.tube([s * 0.055, R, F], [s * 0.03, 0.74, F + 0.2], 0.015, STEEL); // fourche
    // guidon relevé, poignées
    c.tube([0, 1.05, F + 0.12], [s * 0.2, 1.1, F + 0.13], 0.013, STEEL);
    c.tube([s * 0.2, 1.1, F + 0.13], [s * 0.3, 1.09, F + 0.3], 0.013, STEEL);
    c.tube([s * 0.3, 1.09, F + 0.27], [s * 0.315, 1.088, F + 0.4], 0.019, DARK);
    // manivelles et pédales
    c.tube([s * 0.07, 0.36, 0.12], [s * 0.09, 0.36 - s * 0.15, 0.12 + s * 0.06], 0.011, STEEL);
    c.box(0.09, 0.025, 0.09, s * 0.14, 0.36 - s * 0.15, 0.12 + s * 0.06, DARK);
  }
  // garde-boue rouges, garde-chaîne, plateau
  c.add(new THREE.TorusGeometry(R + 0.025, 0.028, 4, 12, 2.3).rotateY(Math.PI / 2).rotateX(-0.55).translate(0, R, B), RED);
  c.add(new THREE.TorusGeometry(R + 0.025, 0.026, 4, 9, 1.6).rotateY(Math.PI / 2).rotateX(-1.0).translate(0, R, F), RED);
  c.box(0.025, 0.1, 0.5, 0.06, 0.35, 0.33, DARK);
  c.add(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 12).rotateZ(Math.PI / 2).translate(0.06, 0.36, 0.12), STEEL);
  // selle
  c.box(0.2, 0.055, 0.13, 0, 0.975, 0.4, DARK); c.box(0.08, 0.05, 0.17, 0, 0.972, 0.26, DARK);
  // panier gris ajouré, feu
  for (const y of [0.86, 0.95, 1.04]) { for (const s of [-1, 1]) { c.box(0.012, 0.014, 0.25, s * 0.17, y, F - 0.12, GREY); c.box(0.34, 0.014, 0.012, 0, y, F - 0.12 + s * 0.125, GREY); } }
  for (const x of [-0.17, -0.057, 0.057, 0.17]) for (const s of [-1, 1]) c.box(0.012, 0.2, 0.012, x, 0.95, F - 0.12 + s * 0.125, GREY);
  c.box(0.34, 0.014, 0.25, 0, 0.85, F - 0.12, GREY);
  c.box(0.05, 0.05, 0.04, 0, 0.79, F - 0.03, 0xfff2c8); c.box(0.05, 0.04, 0.03, 0, 0.72, B + 0.23, 0xd21f1f);
  const cadre = c.fin();
  // de loin (> 22 m) : roues en anneaux simples, cadre, guidon, selle, panier
  const l = pieces();
  for (const z of [F, B]) l.add(new THREE.TorusGeometry(R - 0.03, 0.03, 3, 12).rotateY(Math.PI / 2).translate(0, R, z), DARK);
  l.tube(cou[0], cou[2], 0.036, RED, 4); l.tube(cou[2], cou[4], 0.036, RED, 4); l.tube([0, 0.36, 0.12], [0, 0.95, 0.335], 0.028, RED, 4);
  l.tube([0, R, B], [0, 0.36, 0.12], 0.02, RED, 3); l.tube([0, R, F], [0, 1.05, F + 0.12], 0.022, STEEL, 3);
  l.box(0.1, 0.03, 0.5, 0, 0.69, B, RED); l.box(0.62, 0.03, 0.04, 0, 1.09, F + 0.2, DARK); l.box(0.17, 0.05, 0.27, 0, 0.975, 0.34, DARK); l.box(0.34, 0.2, 0.25, 0, 0.95, F - 0.12, GREY);
  return { leger: l.fin(), cadre, roue, entier: mergeGeometries([cadre, roue.clone().translate(0, R, F), roue.clone().translate(0, R, B)]) };
}
const MAT = new THREE.MeshLambertMaterial({ vertexColors: true });

// Vélo en pièces (conduit, cyclistes, joueurs distants) : cadre + 2 roues qui
// tournent, `userData.roues`
export function buildVelovModel() {
  geos ??= bake();
  const g = new THREE.Group(), roues = [];
  g.add(new THREE.Mesh(geos.cadre, MAT));
  for (const z of [-ZR, ZR]) { const r = new THREE.Mesh(geos.roue, MAT); r.position.set(0, R, z); g.add(r); roues.push(r); }
  g.userData.roues = roues;
  return g;
}

const N = 6, PAS = 0.78; // vélos par station

export function buildVelovStations(ctx) {
  geos ??= bake();
  const poi = (id) => { const p = ctx.pois?.find((q) => q.id === id); return p ? [p.x, p.z] : null; };
  const H = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  // sol libre sur toute la longueur de la station ? (murs, bancs, chaussée, pente)
  const libre = (x, z, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), y = H(x, z);
    for (let k = -1; k <= N; k++) for (const l of [-0.9, 0, 0.9, 1.9]) {
      const a = (k - 0.5) * PAS, X = x + c * a + s * l, Z = z - s * a + c * l;
      if (ctx.cathedrale?.dedans(X, Z) || Math.abs(H(X, Z) - y) > 0.45 || ctx.greenOnRoad?.(X, Z) || ctx.onTram?.(X, Z) || ctx.waterMask?.isWater(X, Z)) return false;
      for (const b of ctx.colliders.nearby?.(X, Z, 0.6) ?? []) if (b.maxY > y + 0.25 && b.minY < y + 1.8 && X > b.minX - 0.3 && X < b.maxX + 0.3 && Z > b.minZ - 0.3 && Z < b.maxZ + 0.3) return false;
    }
    return true;
  };
  const cherche = ([x, z]) => {
    for (let r = 0; r < 45; r += 3) for (let a = 0; a < (r ? 12 : 1); a++) {
      const X = x + Math.cos((a / 12) * Math.PI * 2) * r, Z = z + Math.sin((a / 12) * Math.PI * 2) * r;
      for (const yaw of [0, Math.PI / 2]) if (libre(X, Z, yaw)) return [X, Z, yaw];
    }
    return null;
  };
  // Bellecour et les manèges d'abord ; la borne au sud de Bellecour reste la
  // DERNIÈRE (vtt.js y pose la navette vers la descente de la Sarra)
  const F = ctx.fourviere;
  const cibles = [
    ...(ctx.velovSpots ?? []),
    poi('roue')?.map((v, i) => v + [14, 10][i]), poi('musee')?.map((v, i) => v + [18, 0][i]),
    F ? [-800, -522] : null, F ? [-431, -236] : null, F ? [-806, -72] : null, F ? [-1236, 106] : null,
    poi('hotel-de-ville'), poi('saint-jean'), poi('opera'), poi('crayon'),
    ctx.airport && !ctx.airport.bron ? [ctx.airport.x - 40, ctx.airport.z - 60] : null,
  ].filter(Boolean);
  const stations = cibles.map(cherche).filter(Boolean)
    .filter((s, i, l) => !l.slice(0, i).some((t) => Math.hypot(t[0] - s[0], t[1] - s[1]) < 12));
  // (vraie ville : bord sud de l'esplanade, l'ancienne place tombe dans le mail de tilleuls)
  stations.push(ctx.belleRot ? [...ctx.belleRot.apply(...PLAN.navette), ctx.belleRot.yaw] : [-18 * MAP.k, 34 * MAP.k, 0]);

  const velos = [], docks = [];
  const boite = (v) => { const c = Math.abs(Math.cos(v.yaw)), s = Math.abs(Math.sin(v.yaw)), a = c * 0.22 + s * 0.85, b = s * 0.22 + c * 0.85; return { minX: v.x - a, maxX: v.x + a, minZ: v.z - b, maxZ: v.z + b, minY: v.y, maxY: v.y + 0.95, obb: [v.x, v.z, v.yaw, 0.85, 0.22] }; };
  const panneau = new THREE.MeshLambertMaterial({ color: 0xdfe6ec, emissive: 0x30414f });
  const rouge = new THREE.MeshLambertMaterial({ color: 0x8a2430 });
  for (const [x, z, yaw] of stations) {
    const c = Math.cos(yaw), s = Math.sin(yaw), y = H(x, z);
    const borne = new THREE.Group();
    borne.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.1, 0.3).translate(0, 1.05, 0), rouge), new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.32).translate(0, 1.55, 0), panneau));
    borne.position.set(x - c * PAS, y, z + s * PAS);
    borne.rotation.y = yaw;
    ctx.scene.add(borne);
    ctx.colliders.push({ minX: borne.position.x - 0.3, maxX: borne.position.x + 0.3, minZ: borne.position.z - 0.3, maxZ: borne.position.z + 0.3, minY: y, maxY: y + 2.1 });
    for (let k = 0; k < N; k++) {
      const X = x + c * k * PAS, Z = z - s * k * PAS;
      docks.push([X - s * 0.98, H(X, Z), Z - c * 0.98, yaw]);
      if (k === N - 1) continue; // une place libre
      const v = { i: velos.length, x: X, z: Z, y: H(X, Z), yaw };
      ctx.colliders.push(v.box = boite(v));
      velos.push(v);
    }
    ctx.pois?.push({ id: `velov-${Math.round(x)}`, nom: 'Station Vélo’v', emoji: '🚲', x, z });
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Vector3(), un = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const pose = (x, y, z, yaw) => m4.compose(t.set(x, y, z), q.setFromAxisAngle(UP, yaw), un);
  const instances = (geo, liste, nom, maxD, minD = 0) => {
    const im = new THREE.InstancedMesh(geo, MAT, liste.length);
    liste.forEach((v, i) => im.setMatrixAt(i, Array.isArray(v) ? pose(...v) : pose(v.x, v.y, v.z, v.yaw)));
    im.name = nom; im.castShadow = true; im.frustumCulled = false;
    ctx.scene.add(im);
    return lodInstances(im, { minD, maxD });
  };
  const d = pieces();
  d.box(0.16, 0.72, 0.2, 0, 0.36, 0, 0x4a4f56); d.box(0.18, 0.06, 0.24, 0, 0.75, 0, RED); d.box(0.05, 0.05, 0.14, 0, 0.6, 0.14, STEEL);
  const lods = [instances(geos.entier, velos, 'velov-gares', 22), instances(geos.leger, velos, 'velov-gares-loin', 110, 22)];
  instances(d.fin(), docks, 'velov-bornettes', 110);
  ctx.velovStats = { stations: stations.map((s) => s.slice(0, 2).map(Math.round)), velos: velos.length, triangles: geos.entier.attributes.position.count / 3 };

  const ranger = (v, x, y, z, yaw) => {
    pose(x, y, z, yaw);
    for (const lod of lods) {
      if (lod.mats) { m4.toArray(lod.mats, v.i * 16); lod.xs[v.i] = x; lod.zs[v.i] = z; } else lod.im.setMatrixAt(v.i, m4);
      lod.px = Infinity; // re-tri au prochain passage
    }
  };
  let cur = null, near = null, car = null, group = null, timer = 0;
  const gate = {
    x: 1e9, z: 1e9, r: 2.4, label: 'E — Emprunter le Vélo’v',
    action: () => {
      if (cur) { ctx.stopDrive?.(car, group); reposer(); return; }
      if (!near || ctx.isDriving?.()) return;
      cur = near;
      ctx.colliders.remove?.(cur.box);
      ranger(cur, cur.x, -60, cur.z, 0);
      group ??= buildVelovModel();
      group.position.set(cur.x, cur.y, cur.z);
      group.rotation.set(0, cur.yaw, 0);
      ctx.scene.add(group);
      car = { heading: cur.yaw, speed: 0, thirdPerson: false, bike: true, maxSpeed: 11, maxReverse: 3, acceleration: 9 };
      gate.label = 'E — Poser le Vélo’v';
      ctx.activeBike = group; // main.js y pose l'enceinte, dans le panier
      ctx.startDrive?.(car, group);
      ctx.notify?.('🚲 Vélo’v : Z/S pédale et freine, Q/D braque — repose-le où tu veux (E).');
    },
  };
  function reposer() {
    if (ctx.activeBike === group) ctx.activeBike = null;
    cur.x = group.position.x; cur.z = group.position.z; cur.y = H(cur.x, cur.z); cur.yaw = car.heading;
    ranger(cur, cur.x, cur.y, cur.z, cur.yaw);
    ctx.colliders.push(cur.box = boite(cur));
    ctx.scene.remove(group);
    gate.label = 'E — Emprunter le Vélo’v';
    cur = car = null; timer = 0;
  }
  ctx.interactables.push(gate);
  ctx.abortRides?.push(() => { if (cur) reposer(); });
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    if (cur) {
      group.position.set(p.x, p.y, p.z);
      group.rotation.set(0, car.heading, THREE.MathUtils.clamp(-car.speed * 0.004, -0.12, 0.12)); // léger penché
      for (const r of group.userData.roues) r.rotation.x -= (car.speed * dt) / R;
      gate.x = p.x; gate.z = p.z;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    near = null;
    let best = 9;
    for (const v of velos) { const e = (v.x - p.x) ** 2 + (v.z - p.z) ** 2; if (e < best && Math.abs(v.y - p.y) < 2.5) { best = e; near = v; } }
    gate.x = near ? near.x : 1e9; gate.z = near ? near.z : 1e9;
  });
}
