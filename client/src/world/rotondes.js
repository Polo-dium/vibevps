import * as THREE from 'three';
import { lodInstances } from '../render/instlod.js';
import { landmarkFog } from '../render/atmosphere.js';

// IMMEUBLES 1900 D'ANGLE (16/12/2026, d'après une photo de Polo prise à
// Villeurbanne : rotonde d'angle, pierre sculptée, balcons de fer forgé,
// toit mansardé, petit dôme). Le FÛT de la rotonde est un mur de la tuile
// de buildOsmBuildings (cityReal.js : même façade, fenêtres et lumières) ;
// ici la pierre et le zinc qui l'habillent, relevés dans `ctx.rotondes`
// ({ x, z, R, yBase, y1, yT, floors, tint }) :
//  - corniche moulurée au niveau de la corniche de l'immeuble et en tête du
//    tambour (anneaux tournés, étirés au rayon de chaque rotonde) ;
//  - dôme à l'impériale en zinc à côtes, lanternon et épi doré ;
//  - balcons de pierre en couronne aux 2e et 5e étages (comme les balcons
//    filants de la ville), garde-corps de fer forgé AJOURÉ (alphaTest).
// UN InstancedMesh par pièce (5 draw calls au plus), `lodInstances` ; les
// dômes restent visibles de loin (repères sur les toits).

const TAU = Math.PI * 2;

function latheColored(points, segs, colorAt) {
  const geo = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  // LatheGeometry : (segs + 1) colonnes de points.length sommets
  for (let i = 0; i < pos.count; i++) {
    const col0 = Math.floor(i / points.length), row = i % points.length;
    colorAt(c, col0, row, segs);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// corniche : talon, larmier en saillie, doucine (repère R = 1, y en mètres)
function cornicheGeometry() {
  const P = [[0.97, -0.42], [1.03, -0.42], [1.04, -0.3], [1.07, -0.24], [1.08, -0.16],
    [1.14, -0.1], [1.15, 0.0], [1.15, 0.06], [1.1, 0.1], [0.97, 0.12]];
  const stone = new THREE.Color(0xe2d8c5), shade = new THREE.Color(0xb9ae9a);
  return latheColored(P, 24, (c, _col, row) => c.copy(row <= 1 || row === 4 ? shade : stone));
}

// dôme à l'impériale : bulbe de zinc à côtes, lanternon, épi (R = 1)
function domeGeometry(segs = 20) {
  const P = [[1.0, 0.0], [1.0, 0.08], [0.97, 0.28], [0.9, 0.52], [0.8, 0.74], [0.66, 0.94],
    [0.5, 1.1], [0.32, 1.22], [0.2, 1.27], [0.2, 1.3], [0.23, 1.33], [0.23, 1.36],
    [0.19, 1.37], [0.19, 1.56], [0.24, 1.6], [0.24, 1.64], [0.13, 1.72], [0.06, 1.8],
    [0.035, 1.84], [0.05, 1.9], [0.03, 1.96], [0.012, 2.25], [0.0, 2.3]];
  const zinc = new THREE.Color(0x5d6673), rib = new THREE.Color(0x454d58);
  const lant = new THREE.Color(0xd8cebb), win = new THREE.Color(0x2a3038), gold = new THREE.Color(0xc79a3e);
  return latheColored(P, segs, (c, col0, row) => {
    if (row >= 17) c.copy(gold);
    else if (row >= 12) c.copy(row >= 13 && row <= 14 && col0 % 4 !== 0 ? win : lant); // baies du lanternon
    else if (row >= 9) c.copy(lant);
    else c.copy(col0 % 4 === 0 ? rib : zinc); // côtes du dôme
  });
}

// dôme vu de loin (au-delà de 260 m) : même silhouette, 10 côtés, ~150 triangles
function domeFarGeometry() {
  const P = [[1.0, 0.0], [0.95, 0.35], [0.8, 0.74], [0.5, 1.1], [0.2, 1.27],
    [0.21, 1.6], [0.1, 1.76], [0.03, 1.9], [0.0, 2.3]];
  const zinc = new THREE.Color(0x58616d), lant = new THREE.Color(0xd8cebb), gold = new THREE.Color(0xc79a3e);
  return latheColored(P, 10, (c, _col, row) => c.copy(row >= 7 ? gold : row >= 5 ? lant : zinc));
}

// balcon : dalle de pierre en couronne (rayon R = 1 → R + 0,62 m à R = 2,6)
function dalleGeometry() {
  const P = [[0.98, 0.0], [1.24, 0.0], [1.25, 0.05], [1.25, 0.16], [0.98, 0.16]];
  const stone = new THREE.Color(0xdcd1bc), under = new THREE.Color(0x9f9686);
  return latheColored(P, 24, (c, _col, row) => c.copy(row <= 1 ? under : stone));
}

// garde-corps de fer forgé : barreaux, lisses, frise de volutes (canvas)
let ferTex = null;
function ferTexture() {
  if (ferTex) return ferTex;
  const W = 256, H = 128, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  g.lineWidth = 7; // lisses
  for (const y of [5, 34, 122]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.lineWidth = 4; // barreaux
  for (let x = 8; x < W; x += 16) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x, 122); g.stroke(); }
  g.lineWidth = 3.5; // volutes entre les deux lisses hautes
  for (let x = 0; x < W; x += 32) {
    g.beginPath(); g.arc(x + 8, 19, 9, Math.PI * 0.1, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.arc(x + 24, 19, 9, Math.PI * 1.1, Math.PI * 2.9); g.stroke();
  }
  // fleurons au milieu des barreaux
  for (let x = 16; x < W; x += 32) { g.beginPath(); g.arc(x, 78, 7, 0, TAU); g.stroke(); }
  ferTex = new THREE.CanvasTexture(cv);
  ferTex.wrapS = THREE.RepeatWrapping;
  ferTex.anisotropy = 4;
  return ferTex;
}
function gardeCorpsGeometry() {
  // bande ouverte à 1,22 R, 1,0 m de haut ; u : 22 motifs sur le tour
  const geo = new THREE.CylinderGeometry(1.22, 1.22, 1.0, 32, 1, true);
  geo.translate(0, 0.66, 0);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 22);
  return geo;
}

export function buildRotondes(ctx) {
  const list = ctx.rotondes ?? [];
  if (!list.length || !ctx.scene) return null;
  const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const mk = (geo, mat, n, name, maxD, minD = 0) => {
    const im = new THREE.InstancedMesh(geo, mat, n);
    im.name = name;
    im.frustumCulled = false;
    im.castShadow = true;
    im.receiveShadow = true;
    ctx.scene.add(im);
    im.userData.k = 0;
    im.userData.maxD = maxD;
    im.userData.minD = minD;
    return im;
  };
  const put = (im, x, y, z, sx, sy, sz, ry = 0) => {
    q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ry);
    im.setMatrixAt(im.userData.k++, m4.compose(p.set(x, y, z), q, sc.set(sx, sy, sz)));
  };
  let nBal = 0;
  for (const r of list) for (const fl of [2, 5]) if (fl < r.floors - 0.5) nBal++;
  const corn = mk(cornicheGeometry(), lam(), list.length * 2, 'rotondes-corniches', 330);
  const dome = mk(domeGeometry(), lam(), list.length, 'rotondes-domes', 260);
  const domeLoin = mk(domeFarGeometry(), lam(), list.length, 'rotondes-domes-loin', 1400, 260);
  domeLoin.castShadow = false;
  const dalle = mk(dalleGeometry(), lam(), Math.max(1, nBal), 'rotondes-balcons', 250);
  const fer = mk(gardeCorpsGeometry(), new THREE.MeshLambertMaterial({
    color: 0x1d2024, map: ferTexture(), alphaTest: 0.5, side: THREE.DoubleSide,
  }), Math.max(1, nBal), 'rotondes-garde-corps', 220);
  fer.castShadow = false;
  for (const r of list) {
    const turn = ((r.x * 7.31 + r.z * 3.17) % 1) * TAU; // côtes du dôme pas toutes alignées
    put(corn, r.x, r.y1, r.z, r.R, 1, r.R);
    put(corn, r.x, r.yT, r.z, r.R, 1, r.R);
    put(dome, r.x, r.yT + 0.12, r.z, r.R * 1.04, r.R * 1.04, r.R * 1.04, turn);
    put(domeLoin, r.x, r.yT + 0.12, r.z, r.R * 1.04, r.R * 1.04, r.R * 1.04, turn);
    const fh = (r.y1 - r.yBase) / Math.max(1, r.floors);
    for (const fl of [2, 5]) {
      if (fl >= r.floors - 0.5) continue;
      const y = r.yBase + (fl + 0.1) * fh - 0.16;
      put(dalle, r.x, y, r.z, r.R, 1, r.R);
      put(fer, r.x, y + 0.16, r.z, r.R, 1, r.R, turn);
    }
  }
  for (const im of [corn, dome, domeLoin, dalle, fer]) {
    im.count = im.userData.k;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    lodInstances(im, { minD: im.userData.minD, maxD: im.userData.maxD });
  }
  landmarkFog?.(domeLoin, 0.7);
  // ville lointaine (paliers Moyen / Bas, farCity.js) : TOUS les dômes dans
  // la photo à 360°, sinon les toits lointains les perdraient
  const tous = new THREE.InstancedMesh(domeLoin.geometry, domeLoin.material, list.length);
  tous.instanceMatrix.array.set(domeLoin.instanceMatrix.array.subarray(0, list.length * 16));
  tous.frustumCulled = false;
  tous.visible = false;
  tous.name = 'rotondes-domes-photo';
  ctx.scene.add(tous);
  (ctx.farCityExtras ??= []).push(tous);
  const stats = { rotondes: list.length, balcons: nBal };
  ctx.rotondesStats = stats;
  return stats;
}
