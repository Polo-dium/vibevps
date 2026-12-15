// MOBILIER DES RUES (15/12/2026) — bancs lyonnais et corbeilles le long des
// lampadaires de la vraie ville. Avant (city.js, buildLampFurniture) : une
// boîte de bois tournée au hasard et un cylindre vert posés à un décalage
// FIXE en x / z du lampadaire, souvent sur la chaussée, et dessinés dans
// toute la ville. Ici chaque lampadaire porte sa rue (`spot.f` : sens de la
// rue u, côté trottoir / terre n, posé par lampSpotsOsm) : le banc tourne le
// dos à la façade (ou à la ville sur les quais : il regarde l'eau), la
// corbeille se pose au bord du trottoir. Rien sur une chaussée, dans un
// bâtiment ni dans l'eau. Une géométrie fusionnée à couleurs de sommets par
// objet, UN InstancedMesh chacun, `lodInstances` : 2 draw calls.
// Placement tiré de l'index du lampadaire (hachage entier) : aucun rand().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';

const box = (parts, w, h, d, x, y, z, hex, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  parts.push([g, hex]);
};

const bake = (parts) => {
  const geos = parts.map(([g, hex]) => {
    const c = new THREE.Color(hex);
    const ng = g.index ? g.toNonIndexed() : g;
    const n = ng.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color'].includes(k)) ng.deleteAttribute(k);
    return ng;
  });
  return mergeGeometries(geos);
};

// Banc à lattes de bois sur flasques de fonte. Repère : x le long du banc,
// z = +avant (côté assis), dos vers −z.
function benchGeometry() {
  const P = [];
  const WOOD = [0x8b6a44, 0x80613d, 0x93714a, 0x86663f];
  const IRON = 0x263029;
  for (let i = 0; i < 4; i++) box(P, 1.86, 0.035, 0.085, 0, 0.44, 0.17 - i * 0.11, WOOD[i]);
  // dossier incliné de 14°
  for (let i = 0; i < 3; i++) {
    const y = 0.58 + i * 0.12;
    box(P, 1.86, 0.085, 0.035, 0, y, -0.2 - (y - 0.5) * 0.25, WOOD[(i + 1) % 4], -0.24);
  }
  for (const sx of [-0.78, 0.78]) {
    box(P, 0.055, 0.44, 0.055, sx, 0.22, 0.17, IRON);            // pied avant
    box(P, 0.055, 0.9, 0.055, sx, 0.45, -0.24, IRON, -0.24);      // pied arrière + montant du dossier
    box(P, 0.05, 0.05, 0.5, sx, 0.405, -0.02, IRON);             // traverse sous l'assise
    box(P, 0.06, 0.04, 0.46, sx, 0.66, 0.0, IRON);               // accoudoir
    box(P, 0.045, 0.2, 0.045, sx, 0.55, 0.2, IRON);              // support d'accoudoir
  }
  return bake(P);
}

// Corbeille « Vigipirate » : poteau, cerceau, sac vert clair, petit toit.
function binGeometry() {
  const P = [];
  const post = new THREE.CylinderGeometry(0.028, 0.034, 1.02, 6);
  post.translate(0, 0.51, -0.24);
  P.push([post, 0x23302a]);
  const ring = new THREE.TorusGeometry(0.21, 0.014, 4, 14);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 0.9, 0);
  P.push([ring, 0x23302a]);
  const arm = new THREE.BoxGeometry(0.04, 0.03, 0.06);
  arm.translate(0, 0.9, -0.22);
  P.push([arm, 0x23302a]);
  const bag = new THREE.CylinderGeometry(0.205, 0.165, 0.62, 10, 1, true);
  bag.translate(0, 0.6, 0);
  P.push([bag, 0xa6bfa4]);
  const bottom = new THREE.CircleGeometry(0.165, 10);
  bottom.rotateX(Math.PI / 2);
  bottom.translate(0, 0.29, 0);
  P.push([bottom, 0x8fa88d]);
  const lid = new THREE.CylinderGeometry(0.06, 0.24, 0.07, 10);
  lid.translate(0, 0.99, 0);
  P.push([lid, 0x2b3a31]);
  return bake(P);
}

export function buildMobilier(ctx, spots, { onRoad } = {}) {
  const blocked = (x, z, r) => {
    if (ctx.waterMask?.isWater(x, z) || onRoad?.(x, z)) return true;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, r + 1) : []) {
      if (b.maxY < 0.3) continue;
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    }
    return false;
  };
  const gy = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const benches = [], bins = [];
  spots.forEach((s, i) => {
    const f = s.f;
    if (!f) return;
    const h = Math.imul(i + 1, 2654435761) >>> 0;
    const [x0, z0] = s;
    const { ux, uz, nx, nz, quai } = f;
    // corbeille : un lampadaire sur deux, au bord du trottoir
    if (h % 2 === 0) {
      const x = x0 + ux * 1.1 + nx * 0.25, z = z0 + uz * 1.1 + nz * 0.25;
      if (!blocked(x, z, 0.3)) {
        const y = gy(x, z);
        bins.push([x, y, z, Math.atan2(nx, nz)]);
        // collision : on ne traverse plus la corbeille (et elle arrête les balles)
        ctx.colliders?.push({ minX: x - 0.24, maxX: x + 0.24, minY: y, maxY: y + 1.02, minZ: z - 0.24, maxZ: z + 0.24 });
      }
    }
    // banc : un lampadaire sur trois en rue, deux sur trois sur les quais
    if (quai ? (h >> 4) % 3 !== 0 : (h >> 4) % 3 === 0) {
      const back = quai ? 0.4 : 1.0; // quai : vers la promenade ; rue : vers la façade
      const along = (h >> 9) % 2 ? 3.2 : -3.2;
      const x = x0 + ux * along + nx * back, z = z0 + uz * along + nz * back;
      // assise (1,9 × 0,6 m) + passage derrière le dossier libres
      if (!blocked(x, z, 0.5) && !blocked(x + ux * 0.9, z + uz * 0.9, 0.3) && !blocked(x - ux * 0.9, z - uz * 0.9, 0.3) &&
          !blocked(x + nx * 0.7, z + nz * 0.7, 0.2)) {
        // dos vers n : l'avant (+z local) regarde −n
        const y = gy(x, z), ry = Math.atan2(-nx, -nz);
        benches.push([x, y, z, ry]);
        // collision à la hauteur de l'ASSISE (0,5 m < marche de 0,55) : on
        // bute dessus, on peut monter debout dessus ; vraie forme tournée (obb)
        const c = Math.abs(Math.cos(ry)) * 0.95 + Math.abs(Math.sin(ry)) * 0.32;
        const d = Math.abs(Math.sin(ry)) * 0.95 + Math.abs(Math.cos(ry)) * 0.32;
        ctx.colliders?.push({ minX: x - c, maxX: x + c, minY: y, maxY: y + 0.5, minZ: z - d, maxZ: z + d, obb: [x, z, ry, 0.32, 0.95] });
      }
    }
  });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const out = [];
  for (const [list, geo, name, maxD] of [[benches, benchGeometry(), 'bancs', 150], [bins, binGeometry(), 'corbeilles', 110]]) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, ry], k) => {
      q.setFromAxisAngle(UP, ry);
      im.setMatrixAt(k, m.compose(v.set(x, y, z), q, one));
    });
    im.instanceMatrix.needsUpdate = true;
    im.name = name;
    im.castShadow = true;
    im.frustumCulled = false;
    ctx.scene.add(im);
    lodInstances(im, { maxD });
    out.push(im);
  }
  ctx.mobilierRue = { bancs: benches.length, corbeilles: bins.length, benches, bins }; // (bancs d’essai)
  sitOnBenches(ctx, benches);
  return out;
}

// S'ASSEOIR (15/12/2026, demande de Polo) : UNE interaction posée 4×/s sur le
// banc le plus proche (comme les voitures garées de parked.js). Assis : la
// position vient du banc (ctx.rideFollow, œil à 1,15 m), le regard part
// face à la rue / à l'eau et reste libre ; E ou une touche de déplacement
// relève. Rien sur le réseau : les autres voient le joueur debout au banc.
function sitOnBenches(ctx, benches) {
  if (!benches.length || !ctx.interactables || !ctx.rideFollow) return;
  const CELL = 20, grid = new Map(), gk = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
  for (const b of benches) {
    const k = gk(b[0], b[2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(b);
  }
  let near = null, seat = null, since = 0;
  const gate = { x: 1e9, z: 1e9, r: 1.9, label: 'E — S’asseoir', action: () => (seat ? stand() : sit()) };
  ctx.interactables.push(gate);
  // place assise : un peu devant le milieu de l'assise, décalée d'une place
  // (une personne déjà assise au milieu n'est pas modélisée)
  function sit() {
    if (!near || ctx.isDriving?.()) return;
    seat = near;
    const [x, y, z, ry] = seat;
    const p = ctx.playerPos?.();
    // la moitié du banc la plus proche du joueur
    const rx = Math.cos(ry), rz = -Math.sin(ry);
    const side = p && (p.x - x) * rx + (p.z - z) * rz < 0 ? -0.42 : 0.42;
    const sx = x + rx * side + Math.sin(ry) * 0.12, sz = z + rz * side + Math.cos(ry) * 0.12;
    ctx.rideFollow(() => ({ x: sx, y, z: sz, eye: 1.15 }));
    ctx.setLook?.(ry + Math.PI, -0.05);
    since = 0;
    gate.label = 'E — Se lever';
    ctx.notify?.('🪑 Tranquille, gone. On regarde passer les gens… (E ou un pas pour se lever)');
  }
  function stand() {
    if (!seat) return;
    const [x, y, z, ry] = seat;
    seat = null;
    ctx.rideFollow(null);
    // relevé devant le banc, pas dedans
    ctx.rideTick?.(x + Math.sin(ry) * 0.85, y + 0.05, z + Math.cos(ry) * 0.85);
    gate.label = 'E — S’asseoir';
  }
  ctx.abortRides?.push(() => { if (seat) { seat = null; ctx.rideFollow(null); gate.label = 'E — S’asseoir'; } });
  let timer = 0;
  ctx.updatables.push((dt) => {
    if (seat) {
      since += dt;
      // un pas ou le joystick : on se lève (pas dans la demi-seconde qui suit)
      if (since > 0.5 && ctx.moveIntent?.()) stand();
      gate.x = seat[0]; gate.z = seat[2];
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    const p = ctx.playerPos?.();
    near = null;
    if (p && !ctx.isDriving?.() && !ctx.inHiFi) {
      let best = 1.9 * 1.9;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        for (const b of grid.get(gk(p.x + i * CELL, p.z + j * CELL)) ?? []) {
          const d = (b[0] - p.x) ** 2 + (b[2] - p.z) ** 2;
          if (d < best && Math.abs(b[1] - p.y) < 1.2) { best = d; near = b; }
        }
      }
    }
    if (near) { gate.x = near[0]; gate.z = near[2]; } else { gate.x = 1e9; gate.z = 1e9; }
  });
}

// GRILLES D'ARBRES (15/12/2026) : au pied des platanes des trottoirs et des
// quais, la grille de fonte carrée à fentes concentriques (1,4 m) au lieu du
// tronc planté droit dans l'enrobé. Arbres à moins de 5 m du bord d'une rue
// (ou plantés sur un quai), hors pelouses, places habillées et collines ;
// grille tournée sur la rue la plus proche. UN InstancedMesh à plat, 90 m.
function grateTexture() {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#2c302d';
  g.fillRect(0, 0, S, S);
  const C = S / 2;
  // fentes : couronnes découpées par des rayons (le sol sombre dessous)
  g.strokeStyle = '#0c0d0c';
  for (let r = 34; r < 118; r += 13) {
    g.lineWidth = 6;
    const n = Math.round(r / 6);
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2 + 0.06, a1 = ((k + 1) / n) * Math.PI * 2 - 0.06;
      g.beginPath(); g.arc(C, C, r, a0, a1); g.stroke();
    }
  }
  // coins : fentes droites
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(C + sx * (104 + k * 7), C + sy * 120); g.lineTo(C + sx * 120, C + sy * (104 + k * 7));
      g.stroke();
    }
  }
  // cadre et trou du tronc
  g.strokeStyle = '#454a46'; g.lineWidth = 10; g.strokeRect(5, 5, S - 10, S - 10);
  g.fillStyle = '#17130f';
  g.beginPath(); g.arc(C, C, 26, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildTreeGrates(ctx, data) {
  const trees = ctx.treeSpots ?? [];
  if (!trees.length) return 0;
  // rues ≥ 5,5 m en grille de 16 m : [ax, az, bx, bz, demi-largeur]
  const G = 16, grid = new Map(), key = (x, z) => Math.floor(x / G) * 100003 + Math.floor(z / G);
  for (const r of data.roads ?? []) {
    if (r.w < 5.5) continue;
    const h = (r.rw ?? r.w * 1.5) / 2;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const s = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], h];
      for (let gx = Math.floor((Math.min(s[0], s[2]) - 8) / G); gx <= Math.floor((Math.max(s[0], s[2]) + 8) / G); gx++)
        for (let gz = Math.floor((Math.min(s[1], s[3]) - 8) / G); gz <= Math.floor((Math.max(s[1], s[3]) + 8) / G); gz++) {
          const k = gx * 100003 + gz;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(s);
        }
    }
  }
  // distance au BORD de la rue la plus proche et son cap
  const nearest = (x, z) => {
    let best = Infinity, dir = 0;
    for (const [ax, az, bx, bz, h] of grid.get(key(x, z)) ?? []) {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z) - h;
      if (d < best) { best = d; dir = Math.atan2(dx, dz); }
    }
    return [best, dir];
  };
  const land = ctx.greenLand;
  const px = land ? land.cv.getContext('2d').getImageData(0, 0, land.N, land.N).data : null; // lue une fois
  const green = (x, z) => {
    if (!px) return false;
    const s = land.N / (land.bound * 2);
    const X = Math.floor((x + land.bound) * s), Y = Math.floor((z + land.bound) * s);
    if (X < 0 || Y < 0 || X >= land.N || Y >= land.N) return false;
    const i = (Y * land.N + X) * 4;
    return px[i] > 60 || px[i + 1] > 60 || px[i + 2] > 60; // pelouse, sous-bois, stabilisé
  };
  const inPlace = (x, z) => Object.values(ctx.placePlans ?? {}).some((p) => p?.has?.(x, z));
  const quai = new Set(ctx.quaiTreeSpots ?? []);
  const list = [];
  for (const t of trees) {
    const [x, z, , ty = 0] = t;
    if (ty > 8) continue; // collines : jardins, balmes
    const [d, dir] = nearest(x, z);
    if (!(quai.has(t) || (d > 0.4 && d < 5))) continue;
    if (green(x, z) || inPlace(x, z)) continue;
    list.push([x, ty, z, dir]);
  }
  if (!list.length) return 0;
  const geo = new THREE.PlaneGeometry(1.4, 1.4);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({
    map: grateTexture(), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, y, z, dir], i) => {
    im.setMatrixAt(i, m.compose(v.set(x, y + 0.075, z), q.setFromAxisAngle(UP, dir), one));
  });
  im.instanceMatrix.needsUpdate = true;
  im.name = 'grilles-arbres';
  im.userData.noShadow = true;
  im.frustumCulled = false;
  ctx.scene.add(im);
  lodInstances(im, { maxD: 90 });
  ctx.grillesArbres = list.length;
  return list.length;
}
