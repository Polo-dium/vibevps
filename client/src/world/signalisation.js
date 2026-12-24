// SIGNALISATION ET BORNES DES RUES (15/12/2026, « continue la map du point
// de vue piéton ») — ce qu'on voit à hauteur d'homme dans une vraie rue
// lyonnaise et qui manquait :
//   - SENS INTERDIT (disque rouge, barre blanche) des deux côtés à la SORTIE
//     de chaque rue à sens unique (road.o) qui débouche sur un carrefour,
//     tourné vers les voitures du carrefour ; à l'ENTRÉE, panneau bleu
//     « sens unique » (flèche blanche) sur la droite.
//   - POTEAUX D'INCENDIE rouges au bord du trottoir, tous les ~170 m.
//   - BOÎTES AUX LETTRES jaunes sur pied, tous les ~420 m (sans logo).
// Panneaux : UN atlas canvas (faces + blanc pour le mât et le dos, teinte
// par couleur de sommet), 2 InstancedMesh ; poteaux et boîtes : couleurs de
// sommets, 1 InstancedMesh chacun. `lodInstances` partout, 5 draw calls.
// Placement tiré de l'ordre du JSON et d'un hachage entier : aucun rand().
import { surCourse } from './routeFermee.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';
import { fiche, lier } from './casse.js';
import { roadHalf } from './roadfit.js';
import { inBelle } from './mobilier.js';

const H = (a, b) => Math.imul((a + 1) ^ Math.imul(b + 7, 0x27d4eb2d), 2654435761) >>> 0;

// Atlas 256 × 256 : sens interdit (haut gauche), sens unique (haut droite),
// blanc (bas) pour le mât et le dos, teintés par la couleur de sommet.
function signAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  // sens interdit : liseré blanc, disque rouge, barre blanche
  g.fillStyle = '#f4f2ee';
  g.beginPath(); g.arc(64, 64, 63, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c4161c';
  g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f7f5f0';
  g.fillRect(20, 54, 88, 20);
  // sens unique : carré bleu à liseré blanc, flèche blanche vers le haut
  g.fillStyle = '#f4f2ee';
  g.fillRect(128, 0, 128, 128);
  g.fillStyle = '#1d4f9c';
  g.fillRect(133, 5, 118, 118);
  g.fillStyle = '#f7f5f0';
  g.fillRect(183, 46, 18, 62);
  g.beginPath(); g.moveTo(192, 14); g.lineTo(222, 52); g.lineTo(162, 52); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const paint = (g, hex, uv) => {
  const ng = g.index ? g.toNonIndexed() : g;
  const n = ng.attributes.position.count, col = new Float32Array(n * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (uv) {
    // uv = [u0, v0, u1, v1] : les UV d'origine (0..1) ramenés dans la case
    const a = ng.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
  } else if (ng.attributes.uv) {
    const a = ng.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setXY(i, 0.5, 0.2); // zone blanche
  }
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) ng.deleteAttribute(k);
  return ng;
};

const GREY = 0x8a8d90, BACK = 0x9a9c9e;
const POLE_H = 2.25;

// Panneau sur mât (repère : face vers +z, pied à l'origine)
function signGeometry(kind) {
  const parts = [];
  const pole = new THREE.CylinderGeometry(0.03, 0.03, POLE_H + 0.6, 8);
  pole.translate(0, (POLE_H + 0.6) / 2, 0);
  parts.push(paint(pole, GREY));
  const cy = POLE_H + 0.3;
  if (kind === 'interdit') {
    const face = new THREE.CircleGeometry(0.325, 28);
    face.translate(0, cy, 0.045);
    parts.push(paint(face, 0xffffff, [0, 0.5, 0.5, 1]));
    const back = new THREE.CircleGeometry(0.325, 28);
    back.rotateY(Math.PI);
    back.translate(0, cy, 0.035);
    parts.push(paint(back, BACK));
  } else {
    const face = new THREE.PlaneGeometry(0.5, 0.5);
    face.translate(0, cy, 0.045);
    parts.push(paint(face, 0xffffff, [0.5, 0.5, 1, 1]));
    const back = new THREE.PlaneGeometry(0.5, 0.5);
    back.rotateY(Math.PI);
    back.translate(0, cy, 0.035);
    parts.push(paint(back, BACK));
  }
  // colliers de fixation
  for (const dy of [-0.18, 0.18]) {
    const b = new THREE.BoxGeometry(0.09, 0.035, 0.05);
    b.translate(0, cy + dy, 0.015);
    parts.push(paint(b, 0x5d6063));
  }
  return mergeGeometries(parts);
}

const bakeColors = (parts) => mergeGeometries(parts.map(([g, hex]) => {
  const ng = g.index ? g.toNonIndexed() : g;
  const n = ng.attributes.position.count, col = new Float32Array(n * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(ng.attributes)) if (!['position', 'normal', 'color'].includes(k)) ng.deleteAttribute(k);
  return ng;
}));

// Poteau d'incendie : fût rouge, tête en dôme, deux prises latérales et une
// grosse prise frontale (vers +z = la chaussée), socle
function hydrantGeometry() {
  const RED = 0xb3211c, DARK = 0x6e1411, CAP = 0x9a1b17;
  const p = [];
  const add = (g, hex, x = 0, y = 0, z = 0) => { g.translate(x, y, z); p.push([g, hex]); };
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 14), 0x5b5852, 0, 0.04, 0);
  add(new THREE.CylinderGeometry(0.105, 0.115, 0.7, 14), RED, 0, 0.43, 0);
  add(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 14), CAP, 0, 0.8, 0);
  const dome = new THREE.SphereGeometry(0.11, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  add(dome, RED, 0, 0.82, 0);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 6), DARK, 0, 0.94, 0);
  for (const s of [-1, 1]) {
    const g = new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10);
    g.rotateZ(Math.PI / 2);
    add(g, RED, s * 0.14, 0.6, 0);
    const c = new THREE.CylinderGeometry(0.052, 0.052, 0.025, 10);
    c.rotateZ(Math.PI / 2);
    add(c, DARK, s * 0.2, 0.6, 0);
  }
  const f = new THREE.CylinderGeometry(0.065, 0.065, 0.1, 12);
  f.rotateX(Math.PI / 2);
  add(f, RED, 0, 0.5, 0.13);
  const fc = new THREE.CylinderGeometry(0.075, 0.075, 0.03, 12);
  fc.rotateX(Math.PI / 2);
  add(fc, DARK, 0, 0.5, 0.19);
  return bakeColors(p);
}

// Boîte aux lettres jaune sur pied (face, fente vers +z), sans logo
function mailboxGeometry() {
  const YEL = 0xf2c200, YD = 0xc99f00, DARK = 0x1c1c1c;
  const p = [];
  const add = (g, hex, x = 0, y = 0, z = 0) => { g.translate(x, y, z); p.push([g, hex]); };
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), 0x4d5054, 0, 0.475, -0.05);
  add(new THREE.BoxGeometry(0.44, 0.52, 0.3), YEL, 0, 1.2, 0);
  // toit arrondi
  const roof = new THREE.CylinderGeometry(0.15, 0.15, 0.44, 12, 1, false, 0, Math.PI);
  roof.rotateZ(Math.PI / 2); // demi-cylindre couché le long de x, bombé vers le haut
  roof.scale(1, 0.45, 1);
  add(roof, YD, 0, 1.46, 0);
  add(new THREE.BoxGeometry(0.3, 0.025, 0.02), DARK, 0, 1.34, 0.155); // fente
  add(new THREE.BoxGeometry(0.34, 0.035, 0.03), YD, 0, 1.375, 0.16); // auvent de la fente
  add(new THREE.BoxGeometry(0.2, 0.12, 0.01), 0xf4f1e8, 0, 1.18, 0.153); // horaires des levées
  add(new THREE.BoxGeometry(0.36, 0.04, 0.012), 0x2a4f9a, 0, 1.04, 0.153); // bandeau bleu
  add(new THREE.BoxGeometry(0.46, 0.04, 0.32), YD, 0, 0.95, 0);
  return bakeColors(p);
}

export function buildSignalisation(ctx, data, { onRoad } = {}) {
  const roads = data.roads ?? [];
  const gy = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  const blocked = (x, z, r) => {
    if (ctx.waterMask?.isWater(x, z) || ctx.onBridge?.(x, z) || onRoad?.(x, z) || surCourse(x, z, 6.5)) return true;
    if (ctx.reservedAt?.(x, z) || ctx.theatre?.covers?.(x, z) || inBelle(ctx, x, z)) return true;
    for (const b of ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, r + 1) : []) {
      if (b.maxY < 0.3 || b.car) continue;
      if (b.seg) {
        const [ax, az, bx, bz] = b.seg, ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
        if (Math.hypot(x - ax - ex * t, z - az - ez * t) < r + 0.1) return true;
        continue;
      }
      if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true;
    }
    return false;
  };

  // nœuds du réseau : nombre de branches (pour reconnaître un carrefour)
  const key = (x, z) => Math.round(x * 2) * 100003 + Math.round(z * 2);
  const nodes = new Map();
  const armAt = (x, z, ri, half) => {
    const k = key(x, z);
    let nd = nodes.get(k);
    if (!nd) nodes.set(k, (nd = { arms: 0, roads: new Set(), half: 0 }));
    nd.arms++;
    nd.roads.add(ri);
    nd.half = Math.max(nd.half, half);
  };
  roads.forEach((r, ri) => {
    const p = r.p, n = p.length >> 1;
    if (n < 2 || r.m) return;
    const half = roadHalf(r);
    for (let i = 0; i < n; i++) {
      const arms = i === 0 || i === n - 1 ? 1 : 2;
      for (let a = 0; a < arms; a++) armAt(p[i * 2], p[i * 2 + 1], ri, half);
    }
  });

  const interdits = [], uniques = [], hydrants = [], boxes = [];
  const pole = (x, y, z, e) => ctx.colliders?.push({ minX: x - 0.06, maxX: x + 0.06, minY: y, maxY: y + 2.9, minZ: z - 0.06, maxZ: z + 0.06, casse: fiche('panneau', e) });

  roads.forEach((r, ri) => {
    const p = r.p, n = p.length >> 1;
    if (n < 2 || r.m || r.t) return;
    const half = roadHalf(r);
    let len = 0;
    for (let i = 0; i + 1 < n; i++) len += Math.hypot(p[i * 2 + 2] - p[i * 2], p[i * 2 + 3] - p[i * 2 + 1]);

    // --- Sens uniques : sortie (sens interdit) et entrée (sens unique)
    if (r.o && r.w >= 4.5 && len > 18) {
      // les arcs de giratoire (très courbés) n'ont pas de sens interdit
      const chord = Math.hypot(p[(n - 1) * 2] - p[0], p[(n - 1) * 2 + 1] - p[1]);
      if (chord > 0.85 * len) {
        for (const end of [0, n - 1]) {
          const nd = nodes.get(key(p[end * 2], p[end * 2 + 1]));
          if (!nd || nd.arms < 3 || nd.roads.size < 2) continue;
          // direction qui ENTRE dans la rue depuis le carrefour
          const j = end === 0 ? 1 : n - 2;
          const ex = p[end * 2], ez = p[end * 2 + 1];
          const dx = p[j * 2] - ex, dz = p[j * 2 + 1] - ez, l = Math.hypot(dx, dz);
          if (l < 6) continue;
          const ux = dx / l, uz = dz / l, lx = -uz, lz = ux; // lx, lz : côté sw[·][0]
          const exit = (r.o === 1) === (end === n - 1); // la circulation SORT par ce bout
          const seg = end === 0 ? 0 : n - 2;
          const sw = r.sw?.[seg] ?? [1.5, 1.5];
          const d = Math.min(l - 2, Math.max(nd.half, half) + 2.2);
          const yaw = Math.atan2(-ux, -uz); // face au carrefour
          const sides = exit ? [1, -1] : [1]; // entrée : à droite (= côté +l en ce repère)
          for (const s of sides) {
            if ((s > 0 ? sw[0] : sw[1]) < 0.7) continue;
            const off = half + Math.min(0.55, (s > 0 ? sw[0] : sw[1]) * 0.5);
            const x = ex + ux * d + lx * s * off, z = ez + uz * d + lz * s * off;
            if (blocked(x, z, 0.12)) continue;
            const y = gy(x, z);
            const e = [x, y, z, yaw];
            (exit ? interdits : uniques).push(e);
            pole(x, y, z, e);
          }
        }
      }
    }

    // --- Poteaux d'incendie et boîtes aux lettres, à l'abscisse curviligne
    if (r.w < 5.5) return;
    const hh = H(ri, 1);
    const want = [];
    for (let s = 40 + (hh % 120); s < len - 15; s += 170) want.push(['h', s]);
    for (let s = 120 + ((hh >> 8) % 300); s < len - 20; s += 420) want.push(['b', s]);
    if (!want.length) return;
    want.sort((a, b) => a[1] - b[1]);
    let acc = 0, w = 0;
    for (let i = 0; i + 1 < n && w < want.length; i++) {
      const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[i * 2 + 2], z2 = p[i * 2 + 3];
      const sl = Math.hypot(x2 - x1, z2 - z1);
      while (w < want.length && want[w][1] <= acc + sl) {
        const [kind, s] = want[w++];
        if (sl < 4) continue;
        const t = (s - acc) / sl, ux = (x2 - x1) / sl, uz = (z2 - z1) / sl;
        const side = (H(ri, Math.round(s)) & 1) ? 1 : -1;
        const swv = r.sw?.[i]?.[side > 0 ? 0 : 1] ?? 1.5;
        if (swv < (kind === 'b' ? 1.8 : 1.3)) continue;
        const nx = -uz * side, nz = ux * side; // vers le trottoir choisi
        const off = half + (kind === 'b' ? 0.6 : 0.45);
        const x = x1 + (x2 - x1) * t + nx * off, z = z1 + (z2 - z1) * t + nz * off;
        if (blocked(x, z, kind === 'b' ? 0.35 : 0.25)) continue;
        const y = gy(x, z);
        if (kind === 'h') {
          const e = [x, y, z, Math.atan2(-nx, -nz)];
          hydrants.push(e); // grosse prise vers la chaussée
          ctx.colliders?.push({ minX: x - 0.2, maxX: x + 0.2, minY: y, maxY: y + 0.95, minZ: z - 0.2, maxZ: z + 0.2, casse: fiche('incendie', e) });
        } else {
          const e = [x, y, z, Math.atan2(nx, nz)];
          boxes.push(e); // fente vers le trottoir
          ctx.colliders?.push({ minX: x - 0.25, maxX: x + 0.25, minY: y, maxY: y + 1.55, minZ: z - 0.25, maxZ: z + 0.25, casse: fiche('boite', e) });
        }
      }
      acc += sl;
    }
  });

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const signMat = new THREE.MeshLambertMaterial({ map: signAtlas(), vertexColors: true });
  const colMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const out = [];
  for (const [list, geo, mat, name, maxD] of [
    [interdits, signGeometry('interdit'), signMat, 'sens-interdits', 160],
    [uniques, signGeometry('unique'), signMat, 'sens-uniques', 140],
    [hydrants, hydrantGeometry(), colMat, 'poteaux-incendie', 90],
    [boxes, mailboxGeometry(), colMat, 'boites-lettres', 110],
  ]) {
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
    lier(list, im);
    out.push(im);
  }
  ctx.signalisation = { interdits: interdits.length, uniques: uniques.length, poteaux: hydrants.length, boites: boxes.length, list: { interdits, uniques, hydrants, boxes } };
  return out;
}
