// LE PAS DE PORTE DES COMMERCES (15/12/2026, la ville au ras du sol) : ce
// que chaque boutique sort sur le trottoir. Ardoises sur chevalet (menu du
// bouchon, pains de la boulangerie — à la craie, humour lyonnais), seaux du
// fleuriste en gradins, présentoir à journaux du tabac-presse, bac de
// livres d'occasion de la librairie, bacs d'arbustes taillés devant les
// autres. Les devantures sont relevées par buildOsmBuildings
// (`ctx.shopFronts` : milieu, normale vers la rue, largeur, commerce) ; ici,
// rien sur une chaussée, dans l'eau ni sur un obstacle déjà posé (bancs,
// terrasses…). Couleurs de sommets, UN InstancedMesh par objet (+ 2 pour
// les faces écrites des ardoises), `lodInstances` à 80 m. Choix par
// hachage de l'index de la devanture : aucun rand().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';
import { fiche, lier } from './casse.js';

const MAXD = 80;
const CASSE = { easel: 'chevalet', flowers: 'fleurs', press: 'presse', books: 'livres', planter: 'bac' }; // (casse.js)

// géométrie à couleurs de sommets ; repère : x le long de la façade, z vers
// la rue, y vers le haut, origine au sol
const P = () => {
  const parts = [];
  const put = (g, hex, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) => {
    g = g.index ? g.toNonIndexed() : g;
    g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new THREE.Color(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    parts.push(g);
  };
  const box = (w, h, d, hex, o) => put(new THREE.BoxGeometry(w, h, d), hex, o);
  return { parts, put, box, bake: () => mergeGeometries(parts) };
};

// graine fixe pour les petites variations (fleurs, livres, journaux)
function seeded(s) {
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

// --- chevalet : cadre de bois (les faces écrites sont un maillage à part)
const A_TILT = 0.2, A_H = 1.0, A_W = 0.6;
function easelFrame() {
  const g = P(), WOOD = 0x6b4a2c;
  const Hc = A_H * Math.cos(A_TILT), foot = A_H * Math.sin(A_TILT);
  const zAt = (y) => foot * (1 - y / Hc); // jambe : du pied (z = foot) au sommet (z = 0)
  for (const s of [-1, 1]) {
    for (const x of [-A_W / 2, A_W / 2]) {
      g.box(0.035, A_H, 0.03, WOOD, { x, y: Hc / 2, z: s * foot / 2, rx: -s * A_TILT });
    }
    g.box(A_W, 0.035, 0.03, WOOD, { y: Hc - 0.02, z: s * zAt(Hc - 0.02), rx: -s * A_TILT });
    g.box(A_W, 0.035, 0.03, WOOD, { y: 0.14, z: s * zAt(0.14), rx: -s * A_TILT });
  }
  return g.bake();
}
function easelBoards() {
  const g = P();
  const Hc = A_H * Math.cos(A_TILT), foot = A_H * Math.sin(A_TILT);
  for (const s of [-1, 1]) {
    const pl = new THREE.PlaneGeometry(A_W - 0.04, A_H - 0.22);
    if (s < 0) pl.rotateY(Math.PI);
    pl.rotateX(-s * A_TILT);
    const yc = (0.16 + (A_H - 0.06)) / 2 * Math.cos(A_TILT);
    pl.translate(0, yc, s * (foot * (1 - yc / Hc) + 0.02));
    g.put(pl, 0xffffff);
  }
  return g.bake();
}
function chalkTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#22272a'; g.fillRect(0, 0, 256, 384);
  // voile de craie effacée
  const r = seeded(77);
  g.fillStyle = 'rgba(230,230,220,0.05)';
  for (let i = 0; i < 60; i++) g.fillRect(r() * 256, r() * 384, 30 + r() * 80, 4 + r() * 10);
  g.textAlign = 'center';
  let y = 56;
  for (const [txt, size, col] of lines) {
    g.font = `italic bold ${size}px Georgia, serif`;
    g.fillStyle = col;
    g.fillText(txt, 128, y);
    y += size * 1.45;
  }
  g.strokeStyle = 'rgba(240,240,230,0.5)'; g.lineWidth = 3;
  g.strokeRect(12, 12, 232, 360);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const MENU = [
  ['Menu du jour', 32, '#f4f1e6'],
  ['~', 20, '#f4f1e6'],
  ['Tablier de sapeur', 24, '#f2d48a'],
  ['Quenelle Nantua', 24, '#f2d48a'],
  ['Cervelle de canut', 24, '#f2d48a'],
  ['Tarte aux pralines', 24, '#f2b8c6'],
  ['Pot de Côtes 9 €', 26, '#f4f1e6'],
];
const PAIN = [
  ['Ici on fait', 26, '#f4f1e6'],
  ['du VRAI pain', 30, '#f4f1e6'],
  ['Tradition 1,30 €', 26, '#f2d48a'],
  ['Brioche praline', 24, '#f2b8c6'],
  ['Coussin de Lyon', 24, '#9fd3a8'],
  ['Croissant 1,40 €', 24, '#f2d48a'],
];

// --- fleuriste : gradin de bois, seaux de zinc, bouquets
function flowerStand() {
  const g = P(), r = seeded(311);
  const COLS = [0xe04b7a, 0xf2c94c, 0xffffff, 0x9b59b6, 0xe8743b, 0xd9304f, 0xf7a1c4];
  g.box(1.5, 0.04, 0.42, 0x7a5a3a, { y: 0.3, z: 0.25 });
  g.box(1.5, 0.04, 0.42, 0x7a5a3a, { y: 0.62, z: -0.1 + 0.25 - 0.3 });
  for (const x of [-0.72, 0.72]) {
    g.box(0.05, 0.62, 0.05, 0x5a3e26, { x, y: 0.31, z: -0.1 });
    g.box(0.05, 0.3, 0.05, 0x5a3e26, { x, y: 0.15, z: 0.42 });
  }
  const bucket = (x, y, z) => {
    g.put(new THREE.CylinderGeometry(0.13, 0.1, 0.26, 10, 1, true), 0x9aa3a6, { x, y: y + 0.13, z });
    // bouquet : quelques boules de fleurs + tiges vertes
    const col = COLS[Math.floor(r() * COLS.length)];
    g.put(new THREE.CylinderGeometry(0.11, 0.12, 0.08, 8), 0x3f6e35, { x, y: y + 0.28, z });
    for (let k = 0; k < 7; k++) {
      const a = r() * Math.PI * 2, rr = r() * 0.1;
      g.put(new THREE.IcosahedronGeometry(0.045 + r() * 0.025, 0), k % 4 === 3 ? 0x4f8a43 : col,
        { x: x + Math.cos(a) * rr, y: y + 0.33 + r() * 0.12, z: z + Math.sin(a) * rr });
    }
  };
  for (let i = 0; i < 4; i++) bucket(-0.54 + i * 0.36, 0.32, 0.25);
  for (let i = 0; i < 4; i++) bucket(-0.54 + i * 0.36, 0.64, -0.05);
  for (let i = 0; i < 3; i++) bucket(-0.4 + i * 0.4, 0, 0.62);
  return g.bake();
}

// --- tabac-presse : présentoir à journaux (cadre de fer, titres en couleur)
function pressRack() {
  const g = P(), r = seeded(97);
  const IRON = 0x2a2f2c, PAPERS = [0xeeeeea, 0xe9e3d0, 0xd64b4b, 0x3a6db0, 0xf2c94c, 0xeeeeea];
  for (const x of [-0.42, 0.42]) {
    g.box(0.03, 1.25, 0.03, IRON, { x, y: 0.62, z: -0.12 });
    g.box(0.03, 0.03, 0.4, IRON, { x, y: 0.02, z: 0.05 });
  }
  for (let k = 0; k < 4; k++) {
    const y = 0.32 + k * 0.26;
    g.box(0.86, 0.02, 0.2, IRON, { y, z: 0.0 - k * 0.025 });
    for (let j = 0; j < 3; j++) {
      const c = PAPERS[Math.floor(r() * PAPERS.length)];
      g.box(0.26, 0.34, 0.015, c, { x: -0.28 + j * 0.28, y: y + 0.15, z: 0.07 - k * 0.025, rx: -0.22 });
      g.box(0.22, 0.05, 0.017, 0x1c1c1c, { x: -0.28 + j * 0.28, y: y + 0.28, z: 0.04 - k * 0.025, rx: -0.22 });
    }
  }
  g.box(0.9, 0.24, 0.03, 0xc43c35, { y: 1.33, z: -0.12 }); // fronton « PRESSE » (couleur)
  return g.bake();
}

// --- librairie : table à tréteaux et bac de livres d'occasion
function bookTable() {
  const g = P(), r = seeded(1789);
  const BOOKS = [0x7a3b2e, 0x2e4a6b, 0xc9a548, 0x4b6b3e, 0xe8e0d0, 0x8a2f45, 0x3a3a3a];
  g.box(1.3, 0.04, 0.6, 0x6b4a2c, { y: 0.78 });
  for (const x of [-0.55, 0.55]) for (const s of [-1, 1]) g.box(0.04, 0.8, 0.04, 0x4e3520, { x, y: 0.39, z: s * 0.22, rx: s * 0.18 });
  g.box(1.2, 0.18, 0.5, 0x8a6a44, { y: 0.89 });          // bac
  g.box(1.14, 0.17, 0.44, 0x3a2a1c, { y: 0.9 });         // fond
  for (let i = 0; i < 26; i++) {
    const w = 0.03 + r() * 0.025, x = -0.55 + i * 0.043;
    g.box(w, 0.22 + r() * 0.04, 0.17, BOOKS[Math.floor(r() * BOOKS.length)], { x, y: 1.0, z: 0.1, rz: (r() - 0.5) * 0.25 });
    g.box(w, 0.22 + r() * 0.04, 0.17, BOOKS[Math.floor(r() * BOOKS.length)], { x, y: 1.0, z: -0.12, rz: (r() - 0.5) * 0.25 });
  }
  return g.bake();
}

// --- bac d'arbuste taillé en boule (devant les autres commerces)
function planter() {
  const g = P();
  g.box(0.55, 0.5, 0.55, 0x3d4a45, { y: 0.25 });
  g.box(0.6, 0.06, 0.6, 0x2f3a36, { y: 0.52 });
  g.box(0.48, 0.04, 0.48, 0x3b2c20, { y: 0.53 });
  const ball = new THREE.IcosahedronGeometry(0.36, 1);
  const p = ball.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.08 * Math.sin(p.getX(i) * 23 + p.getY(i) * 17) * Math.cos(p.getZ(i) * 19);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.08, p.getZ(i) * k);
  }
  ball.computeVertexNormals();
  g.put(ball, 0x46703a, { y: 0.88 });
  return g.bake();
}

export function buildDevantures(ctx, { onRoad } = {}) {
  const fronts = ctx.shopFronts ?? [];
  if (!fronts.length) return null;
  const blocked = (x, z, r) => {
    if (ctx.waterMask?.isWater(x, z) || onRoad?.(x, z)) return true;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, r + 1) : []) {
      if (b.maxY < 0.25) continue;
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    }
    return false;
  };
  const gy = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const lists = { easel: [], boardMenu: [], boardPain: [], flowers: [], press: [], books: [], planter: [] };
  // [nom, demi-largeur, demi-profondeur, hauteur, décalage depuis la façade]
  const SIZE = { easel: [0.33, 0.25, 1.0, 0.95], flowers: [0.78, 0.45, 1.05, 0.5], press: [0.46, 0.22, 1.45, 0.45], books: [0.66, 0.32, 1.1, 0.6], planter: [0.3, 0.3, 1.25, 0.55] };
  const place = (kind, s, along, i) => {
    const [hw, hd, h, off] = SIZE[kind];
    const ux = s.nz, uz = -s.nx; // le long de la façade
    const x = s.x + ux * along + s.nx * (off + hd), z = s.z + uz * along + s.nz * (off + hd);
    // l'objet entier, et un passage de 1,2 m devant lui
    for (const [a, b] of [[0, 0], [-hw, 0], [hw, 0], [0, hd], [0, hd + 1.2]]) {
      if (blocked(x + ux * a + s.nx * b, z + uz * a + s.nz * b, 0.12)) return false;
    }
    const y = gy(x, z), ry = Math.atan2(s.nx, s.nz);
    const e = [x, y, z, ry];
    lists[kind].push(e);
    const c = Math.abs(ux) * hw + Math.abs(s.nx) * hd, d = Math.abs(uz) * hw + Math.abs(s.nz) * hd;
    ctx.colliders?.push({ minX: x - c, maxX: x + c, minY: y, maxY: y + h, minZ: z - d, maxZ: z + d, obb: [x, z, ry, hd, hw], casse: fiche(CASSE[kind], e) });
    return true;
  };
  fronts.forEach((s, i) => {
    const h = Math.imul(i + 3, 2654435761) >>> 0;
    const side = (h >> 4) & 1 ? 1 : -1;
    const along = side * Math.min(s.w * 0.32, 1.9);
    switch (s.kind) {
      case 'salle': case 'cafe':
        if (h % 3 !== 0 && place('easel', s, along, i)) lists.boardMenu.push(lists.easel[lists.easel.length - 1]);
        break;
      case 'pain':
        if (h % 2 === 0 && place('easel', s, along, i)) lists.boardPain.push(lists.easel[lists.easel.length - 1]);
        break;
      case 'fleurs': place('flowers', s, along * 0.5, i); break;
      case 'presse': if (h % 3 !== 2) place('press', s, along, i); break;
      case 'livres': if (h % 3 !== 2) place('books', s, along * 0.6, i); break;
      default:
        // bacs de part et d'autre de l'entrée, une devanture sur trois
        if (h % 3 === 0) { place('planter', s, -Math.min(s.w * 0.42, 2.4), i); place('planter', s, Math.min(s.w * 0.42, 2.4), i); }
    }
  });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  const out = {};
  const add = (list, geo, material, name) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach(([x, y, z, ry], k) => im.setMatrixAt(k, m.compose(v.set(x, y, z), q.setFromAxisAngle(UP, ry), one)));
    im.instanceMatrix.needsUpdate = true;
    im.name = name;
    im.castShadow = true;
    im.frustumCulled = false;
    ctx.scene.add(im);
    lodInstances(im, { maxD: MAXD });
    lier(list, im);
    out[name] = list.length;
  };
  add(lists.easel, easelFrame(), mat, 'devant-chevalets');
  const boards = easelBoards();
  add(lists.boardMenu, boards, new THREE.MeshLambertMaterial({ map: chalkTexture(MENU) }), 'devant-ardoises-menu');
  add(lists.boardPain, boards, new THREE.MeshLambertMaterial({ map: chalkTexture(PAIN) }), 'devant-ardoises-pain');
  add(lists.flowers, flowerStand(), mat, 'devant-fleurs');
  add(lists.press, pressRack(), mat, 'devant-presse');
  add(lists.books, bookTable(), mat, 'devant-livres');
  add(lists.planter, planter(), mat, 'devant-bacs');
  ctx.devantures = { ...out, lists };
  return out;
}
