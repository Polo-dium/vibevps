import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt } from '../render/sculpt.js';
import { Kit, insideRing } from './monuments.js';
import { lyonXZ } from './squares.js';
import { makeRand } from './layout.js';

// Points intérieurs relevés sur les polygones et allées © OpenStreetMap
// https://www.openstreetmap.org/#map=18/45.77308/4.85482 (grandes et petites serres)
// https://www.openstreetmap.org/#map=18/45.77723/4.84585 (entrée, côté parc)
// Axe des allées insulaires OSM, au voisinage du repère publié sur
// https://fr.wikipedia.org/wiki/Monument_aux_morts_de_l%27%C3%AEle_du_Souvenir
const porte = [45.7772273, 4.845854];
const ile = [45.7804038, 4.8515321];
const sites = [
  [45.7730791, 4.8548153],
  [45.7732771, 4.8559226],
  [45.7732141, 4.8556522],
];
const tau = Math.PI * 2;
const fer = 0x153539,
  or = 0xe7ac41,
  pierre = 0xe4d5b9;
const opaque = () => new T.MeshLambertMaterial({ vertexColors: true });

export function marquerSerres(data) {
  return sites.map(([lat, lon]) => {
    const [x, z] = lyonXZ(lat, lon, data.scale);
    const b = data.buildings.find((o) => insideRing(o.p, x, z));
    if (b) b.monument = b.serre = true;
    return !!b;
  });
}

function poutre(k, a, b, d, color = fer) {
  const v = new T.Vector3(...b).sub(new T.Vector3(...a));
  const g = new T.BoxGeometry(d, v.length() + d * 0.3, d);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()));
  k.add('metal', g, { u: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, v: (a[2] + b[2]) / 2, color });
}

function grille(k, fin) {
  // Deux vantaux rabattus vers le parc. Les panneaux fixes s'abaissent vers les côtés.
  const fleuron = sculpt(
    [
      { t: 'ell', c: [0, 0.23, 0], r: [0.19, 0.48, 0.19] },
      ...[-1, 1].map((s) => ({ t: 'ell', c: [s * 0.19, 0, 0], r: [0.16, 0.26, 0.16], k: 0.1 })),
    ],
    { cell: fin ? 0.085 : 0.13 },
  );
  for (const s of [-1, 1]) {
    for (const [x, h] of [
      [5, 8.6],
      [12, 6.4],
      [19, 5.2],
    ]) {
      const u = s * x;
      k.box('metal', u - 0.8, u + 0.8, -0.5, h, -0.8, 0.8, pierre, { collide: true });
      for (const [y, w] of [
        [0, 1.06],
        [1, 0.94],
        [h - 1, 0.92],
        [h - 0.45, 1.08],
        [h, 0.91],
      ]) {
        k.box('metal', u - w, u + w, y, y + 0.32, -w, w, 0xb9ae97);
      }
      k.add('metal', new T.SphereGeometry(0.52, 10, 7), { u, y: h + 0.8, color: or });
      k.add('metal', fleuron, { u, y: h + 1.5, color: or });
      k.add('metal', new T.TorusGeometry(0.47, 0.086, 5, 18), { u, y: h - 2.25, v: 0.84, color: or });
    }
    for (const [a, b, h, drop, open] of [
      [5, 12, 7.3, 2.2],
      [12, 19, 5.1, 0.95],
      [0, 4.5, 7.4, 1, true],
    ]) {
      const pt = (t, y) => (open ? [s * 4.8, y, -t] : [s * t, y, 0]);
      const top = (t) => h - drop * Math.sin((((t - a) / (b - a)) * Math.PI) / 2);
      const n = Math.round((b - a) * (fin ? 4.4 : 2));
      for (let j = 0; j <= n; j++) {
        const t = a + ((b - a) * j) / n,
          y = top(t);
        poutre(k, pt(t, 0.14), pt(t, y + 0.32), 0.095);
        const [u, , v] = pt(t, 0);
        k.add('metal', new T.OctahedronGeometry(0.135).scale(1, 2.7, 1), { u, v, y: y + 0.46, color: or });
        if (j) {
          for (const dy of [0, -0.75]) poutre(k, pt(t, y + dy), pt(t - (b - a) / n, top(t - (b - a) / n) + dy), 0.14);
        }
        if (fin && j % 3 === 0)
          k.add('metal', new T.TorusGeometry(0.29, 0.045, 4, 14), {
            u,
            v,
            y: y - 0.38,
            ry: open ? Math.PI / 2 : 0,
            color: or,
          });
      }
      for (const y of [0.26, 1.1, 1.38]) poutre(k, pt(a, y), pt(b, y), 0.16);
      const [ua, , va] = pt(a, 0),
        [ub, , vb] = pt(b, 0);
      const [x, z] = k.world(ua, va);
      const [X, Z] = k.world(ub, vb);
      k.ctx.colliders.push({
        seg: [x, z, X, Z],
        minX: Math.min(x, X) - 0.16,
        maxX: Math.max(x, X) + 0.16,
        minZ: Math.min(z, Z) - 0.16,
        maxZ: Math.max(z, Z) + 0.16,
        minY: k.o[1],
        maxY: k.o[1] + h * k.kh,
      });
    }
  }
  return k.build({ metal: opaque() }, 'Porte des Enfants du Rhône');
}

// Une enveloppe extérieure par travée, faces avant seulement. La section
// varie avec l'abscisse pour dessiner le renflement de la coupole centrale.
function serre(k, fin, annexe, bande) {
  const rand = makeRand(1901);
  const w = annexe ? 23 : 34,
    n = fin ? 40 : annexe ? 18 : 24,
    m = fin ? 22 : 14;
  const metal = 0x27615a,
    verts = [0x347141, 0x86b54e, 0x1d664a, 0x529e57];
  if (!annexe) {
    // Avant-corps de la nef, deux portes et un éventail vitré en demi-lune.
    const face = -14.35;
    for (const s of [-1, 1]) {
      k.box('metal', s * 3.2 - 0.42, s * 3.2 + 0.42, 0, 6.6, face - 0.26, -13.3, pierre);
      k.box('metal', s * 3.2 - 0.65, s * 3.2 + 0.65, 5.9, 6.5, face - 0.45, -13, 0xe8d8ae);
      k.box('metal', s * 1.35 - 1.29, s * 1.35 + 1.29, 0, 2.1, face, face + 0.22, fer);
      for (const y of [0.35, 1.8, 5.6]) poutre(k, [0, y, face], [s * 2.7, y, face], 0.13, metal);
      for (const u of [0, 1.36, 2.7]) poutre(k, [s * u, 0, face], [s * u, 5.6, face], 0.14);
    }
    const arc = (a) => [3.23 * Math.cos(a), 6.36 + 3.23 * Math.sin(a), face];
    for (let i = 1; i <= 24; i++) {
      const t = (Math.PI * i) / 24;
      poutre(k, arc(t - Math.PI / 24), arc(t), 0.28, metal);
      if (i % 2 === 0) poutre(k, [0, 6.36, face], arc(t), 0.095, metal);
    }
    k.add('metal', new T.TorusGeometry(1.05, 0.12, 5, 20), { v: face - 0.15, y: 6.36, color: or });
    k.solid(-3.7, 3.7, 0, 7, face, -9);
  }
  const sections = [];
  const panes = [];
  for (let i = 0; i <= n; i++) {
    const u = w * ((2 * i) / n - 1);
    const dome = annexe ? 0 : Math.sqrt(Math.max(0, 1 - (u / 12) ** 2));
    const r = annexe ? (bande ? 23 : 19) : 10 + dome * 4 + Math.max(0, Math.abs(u) - 26) * 0.43;
    const h = annexe ? 5 : 8 + 8 * dome;
    const row = [[u, 0.8, -r]];
    for (let j = 0; j <= m; j++) {
      const t = (Math.PI * j) / m;
      row.push([u, 4 + h * Math.sin(t), -r * Math.cos(t)]);
    }
    row.push([u, 0.8, r]);
    sections.push(row);
    for (let j = 1; j < row.length; j++) {
      poutre(k, row[j - 1], row[j], i % 4 ? 0.115 : 0.23, metal);
      if (!i) continue;
      const prev = sections[i - 1];
      panes.push(...prev[j - 1], ...prev[j], ...row[j], ...prev[j - 1], ...row[j], ...row[j - 1]);
      if (fin || j % 2 || j === m + 1) poutre(k, prev[j], row[j], 0.1, metal);
    }
    if (i) {
      const prev = sections[i - 1];
      for (const j of [0, row.length - 1]) {
        const a = prev[j],
          b = row[j];
        k.box('metal', a[0], b[0], -0.6, 0.94, Math.min(a[2], b[2]) - 0.18, Math.max(a[2], b[2]) + 0.18, pierre);
      }
    }
  }
  for (const i of [0, n]) {
    const row = sections[i];
    for (let j = 1; j <= m; j++) {
      const a = row[j],
        b = row[j + 1],
        c = [a[0], 0.8, a[2]],
        d = [b[0], 0.8, b[2]];
      panes.push(...(i ? [a, b, d, a, d, c] : [a, d, b, a, c, d]).flat());
      poutre(k, a, c, 0.13, metal);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(panes, 3));
  k.add('glass', geo, { color: 0x83d5db });
  const depth = annexe ? (bande ? 23 : 19) : 10;
  k.box('metal', -w, w, -0.55, 0.84, -depth, depth, pierre, { collide: true });
  k.solid(-w, w, 0.84, annexe ? 8 : 11, -depth, depth);
  for (let i = 0; i < (annexe ? 56 : 76); i++) {
    const u = (rand() - 0.5) * (2 * w - 5),
      v = (rand() - 0.5) * (2 * depth - 5);
    const y = 1.6 + rand() * (annexe ? 3.8 : Math.abs(u) < 9 ? 11 : 6);
    poutre(k, [u, 0.8, v], [u, y, v], 0.24, 0x765034);
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4,
        l = 1.2 + rand();
      k.add('metal', new T.OctahedronGeometry(1).scale(0.78, 0.32, l), {
        u: u + l * 0.8 * Math.sin(a),
        v: v + l * 0.8 * Math.cos(a),
        y: y + j * 0.14,
        ry: a,
        rx: -0.38,
        color: verts[(i + j) % 4],
      });
    }
  }
}

function assemblerSerres(k, annexe) {
  // Kit applique déjà les deux transformations en coordonnées monde.
  if (annexe) for (const [key, parts] of annexe.parts) k.parts.get(key).push(...parts);
  const glass = new T.MeshPhongMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    shininess: 85,
    specular: 0xe9ffff,
    emissive: 0xffc674,
  });
  const mat = opaque();
  mat.emissive.setHex(0xf69438);
  const g = k.build({ metal: mat, glass }, 'Grandes serres');
  const vitre = g.children.find((o) => o.material === glass);
  vitre.userData.noShadow = vitre.userData.vitrageParc = true;
  k.ctx.updatables.push(() => {
    const nuit = k.ctx.env?.night ?? 0;
    glass.emissiveIntensity = 0.04 + 1.55 * nuit;
    mat.emissiveIntensity = 0.025 + 0.45 * nuit;
  });
  return g;
}

function souvenir(k, niveau) {
  const { ctx } = k,
    [x, y, z] = k.o,
    sc = k.k;
  const rand = makeRand(1930);
  // Même ellipse pour le plateau et la marche. Le tablier rejoint la rive ouest.
  const sol = ctx.terrainHeight;
  const bord = (u, v) => (u / 53) ** 2 + (v / 21) ** 2;
  const rive = -128;
  const bout = Math.max(0, sol(x + rive * sc, z)) + 0.1;
  const pont = (u) => y + (bout - y) * Math.min(1, Math.max(0, (-u - 16) / (-rive - 16)));
  ctx.terrainHeight = (X, Z) => {
    if (X < x + rive * sc || X > x + 55 * sc || Math.abs(Z - z) > 55 * sc) return sol(X, Z);
    const u = (X - x) / sc,
      v = (Z - z) / sc;
    if (u >= rive && u <= -16 && Math.abs(v) <= 2.1) return pont(u);
    return bord((u - v) * Math.SQRT1_2, (v + u) * Math.SQRT1_2) <= 1 ? y : sol(X, Z);
  };
  const h = (y - niveau) / sc + 1;
  k.add('metal', new T.CylinderGeometry(1, 1.08, h, 64).scale(53, 1, 21), {
    y: -h / 2,
    ry: Math.PI / 4,
    color: 0x739650,
  });
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36,
      r = 0.76 + 0.16 * rand();
    const u = (53 * Math.cos(a) + 21 * Math.sin(a)) * r * Math.SQRT1_2;
    const v = (21 * Math.sin(a) - 53 * Math.cos(a)) * r * Math.SQRT1_2;
    if (Math.abs(v) < 4 || (u < 0 && v > 0 && i % 3)) continue;
    const taille = 4 + rand() * 9;
    k.add('metal', new T.CylinderGeometry(0.25, 0.52, taille, 6), { u, v, y: taille / 2, color: 0x5e4936 });
    k.add('metal', new T.DodecahedronGeometry(1).scale(4, taille * 0.61, 4), {
      u,
      v,
      y: taille,
      color: [0x376744, 0x899e44, 0x20503d, 0x457553][i % 4],
    });
  }
  for (let i = 0; i < 16; i++) {
    const u = rive + 7 * i,
      a = (pont(u) - y) / sc,
      b = (pont(u + 7) - y) / sc;
    k.box('metal', u, u + 7, a - 0.44, a, -2.1, 2.1, 0xba9873);
    for (const v of [-2, 2]) {
      poutre(k, [u, a, v], [u, a + 1.1, v], 0.14);
      poutre(k, [u, a + 1, v], [u + 7, b + 1, v], 0.12);
      if (i % 2 === 0) poutre(k, [u, -h, v], [u, a, v], 0.46, 0x837f70);
    }
  }
  // Deux murs parallèles et un groupe sculpté, sans inscription fictive.
  const blanc = 0xeee9da;
  for (const s of [-1, 1]) {
    const v = s * 5;
    for (let j = 0; j < 5; j++) {
      k.box('metal', -10 + j * 0.44, 10, 0, 1.3 + j * 0.88, v - 1 + j * 0.12, v + 1 - j * 0.12, blanc);
    }
    k.solid(-10, 10, 0, 4.82, v - 1, v + 1);
  }
  k.box('metal', 3, 9, 0, 3, -4, 4, blanc, { collide: true });
  const figure = sculpt(
    [
      { t: 'ell', c: [0, 1.75, 0], r: [1, 2.4, 0.86] },
      { t: 'sphere', c: [-0.32, 4.32, 0], r: 0.66, k: 0.4 },
      { t: 'ell', c: [-0.83, 2, 0], r: [0.78, 1, 1.04], k: 0.4 },
    ],
    { cell: ctx.detail === 'eleve' ? 0.23 : 0.32 },
  );
  k.box('metal', 3.3, 6.7, 7.85, 8.48, -3.65, 3.65, blanc);
  for (const v of [-2.2, 0, 2.2]) k.add('metal', figure, { u: 5, y: 3, v, color: blanc });
  return k.build({ metal: opaque() }, 'Île du Souvenir');
}

// Ellipses disjointes au sud et au nord de l'île. Garde supplémentaire
// sur le masque réellement chargé, y compris les cellules voisines.
const routes = [
  [1310, -2285, 78, 26],
  [1430, -2360, 105, 24],
  [1510, -2430, 100, 23],
  [1630, -2580, 84, 21],
  [1740, -2650, 82, 24],
  [1805, -2725, 60, 21],
];
export function barques(mask, scale, now = Date.now()) {
  const poses = [];
  routes.forEach(([cx, cz, a, b], i) => {
    const t = ((now / 1000) * (i % 2 ? -1 : 1) * tau) / (145 + 13 * i) + i * 2;
    const x = (cx + a * Math.cos(t)) * scale,
      z = (cz + b * Math.sin(t)) * scale;
    for (const dx of [-4, 0, 4])
      for (const dz of [-4, 0, 4]) {
        if (!mask.isWater(x + dx * scale, z + dz * scale)) return;
      }
    poses.push({ x, z, ry: Math.atan2(-a * Math.sin(t), b * Math.cos(t)) + (i % 2 ? Math.PI : 0) });
  });
  return poses;
}

function flotte(ctx, scale, niveau) {
  const k = new Kit(ctx, 0, 0, 0, 1, 0);
  const coque = 0x974930;
  // Bordés évasés, proue effilée et deux bancs. Le sillage fait partie
  // de l'instance et reste au ras du plan d'eau, sans transparence.
  const contour = [
    [-0.52, -1.62],
    [-0.81, -0.65],
    [-0.79, 0.65],
    [-0.56, 1.31],
    [0, 1.95],
    [0.56, 1.31],
    [0.79, 0.65],
    [0.81, -0.65],
    [0.52, -1.62],
  ];
  const faces = [];
  for (let i = 0; i < contour.length; i++) {
    const [x, z] = contour[i],
      [X, Z] = contour[(i + 1) % contour.length];
    const a = [x, 0.52, z],
      b = [X, 0.52, Z],
      c = [X * 0.78, -0.08, Z * 0.8],
      d = [x * 0.78, -0.08, z * 0.8];
    faces.push(...[a, b, c, a, c, d, c, b, a, d, c, a].flat());
    poutre(k, a, b, 0.095, 0xfbe9cd);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(faces, 3));
  k.add('metal', geo, { color: coque });
  k.box('metal', -0.56, 0.56, 0, 0.1, -1.24, 1.12, 0xb87943);
  for (const s of [-1, 1]) {
    k.box('metal', -0.74, 0.74, 0.39, 0.47, s * 0.65 - 0.16, s * 0.65 + 0.16, 0xf5c982);
    poutre(k, [s * 0.78, 0.06, -0.85], [s * 1.47, 0.06, -3.6], 0.073, 0xb0dee1);
  }
  const mesh = new T.InstancedMesh(mergeGeometries(k.parts.get('metal')), opaque(), routes.length);
  mesh.name = 'Barques de la Tête d’Or';
  mesh.userData.noShadow = mesh.userData.noCull = mesh.userData.teteDor = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const m = new T.Matrix4(),
    s = new T.Vector3(scale, scale, scale);
  const update = () => {
    const p = ctx.playerPos?.();
    mesh.visible = !p || Math.hypot(p.x - 1510 * scale, p.z + 2450 * scale) < 1100 * scale;
    if (!mesh.visible) return;
    const poses = barques(ctx.waterMask, scale);
    mesh.count = poses.length;
    poses.forEach(({ x, z, ry }, i) => mesh.setMatrixAt(i, m.makeRotationY(ry).scale(s).setPosition(x, niveau, z)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  ctx.scene.add(mesh);
  mesh.count = 0;
  ctx.updatables.push(update);
}

export function batirParc(ctx, data, presents, niveau) {
  const scale = data.scale ?? 0.5,
    fin = ctx.detail === 'eleve';
  function kit(point, angle, id, nom, emoji, base) {
    const [x, z] = lyonXZ(...point, scale);
    if (id) ctx.pois?.push({ id, nom, emoji, x, z });
    return new Kit(ctx, x, z, base ?? Math.max(0, ctx.terrainHeight(x, z)), Math.cos(angle), Math.sin(angle), {
      k: scale,
      kh: scale,
    });
  }
  const groups = [grille(kit(porte, 1.47, 'porte-rhone', 'Porte des Enfants du Rhône', '🏛️'), fin)];
  const principale = presents[0] && kit(sites[0], -0.92, 'grandes-serres', 'Grandes serres', '🌴');
  const annexe = presents[1] && kit(sites[1], -0.13);
  if (principale) serre(principale, fin, false);
  if (annexe) serre(annexe, fin, true, presents[2]);
  if (principale || annexe) groups.push(assemblerSerres(principale || annexe, principale && annexe));
  if (ctx.waterMask?.isWater(...lyonXZ(...ile, scale))) {
    groups.push(souvenir(kit(ile, 0, 'ile-souvenir', 'Île du Souvenir', '🕊️', 0.15), niveau));
    flotte(ctx, scale, niveau);
  }
  for (const g of groups) {
    g.userData.teteDor = true;
    const center = g.children[0].geometry.boundingSphere.center;
    ctx.updatables.push(() => {
      const p = ctx.playerPos?.();
      if (p) g.visible = Math.hypot(p.x - center.x, p.z - center.z) < 1100 * scale;
    });
  }
}
