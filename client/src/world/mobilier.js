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
      if (!blocked(x, z, 0.3)) bins.push([x, gy(x, z), z, Math.atan2(nx, nz)]);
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
        benches.push([x, gy(x, z), z, Math.atan2(-nx, -nz)]);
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
  return out;
}
