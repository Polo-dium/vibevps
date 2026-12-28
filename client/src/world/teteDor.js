import { sentinelle } from './sentinelles.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt, paint } from '../render/sculpt.js';
import { Kit, insideRing, orient, frameOf } from './monuments.js';
import { lyonXZ } from './squares.js';
import { makeRand } from './layout.js';
import { buildLacLoisirs } from './lacLoisirs.js';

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

// position de l'île du Souvenir (bâtie à part par souvenir() : sol, pont,
// monument) — écartée de la reconstruction des îles du lac (cityReal.js)
export function ileSouvenirXZ(scale) {
  return lyonXZ(...ile, scale);
}

export function marquerSerres(data) {
  const centre = lyonXZ(...sites[0], data.scale);
  const parc = data.greens?.find((g) => g.k === 'g' && insideRing(g.p, ...centre))?.p;
  // Anciennes cartes sans le tag building=greenhouse.
  const petites = [
    [45.7754196, 4.8565954],
    [45.7733717, 4.8566853],
    [45.7754303, 4.8563676],
    [45.7730016, 4.8555069],
    [45.7729915, 4.8552666],
  ].map((p) => lyonXZ(...p, data.scale));
  if (parc)
    for (const b of data.buildings) {
      if (Math.abs(b.p[0] - centre[0]) > 1200 * data.scale || Math.abs(b.p[1] - centre[1]) > 2000 * data.scale)
        continue;
      let x = 0,
        z = 0;
      for (let i = 0; i < b.p.length; i += 2) {
        x += b.p[i];
        z += b.p[i + 1];
      }
      if (!insideRing(parc, (2 * x) / b.p.length, (2 * z) / b.p.length)) continue;
      b.parc = true;
      b.verriere = b.vitre || petites.some((pt) => insideRing(b.p, ...pt));
    }
  return sites.map(([lat, lon], index) => {
    const [x, z] = lyonXZ(lat, lon, data.scale);
    const b = data.buildings.find((o) => insideRing(o.p, x, z));
    if (b) {
      b.monument = b.serre = true;
      b.site = index;
    }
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
  // Raccord aux sommets OSM du pourtour, de chaque côté de la place.
  for (const signe of [-1, 1]) {
    const ligne =
      signe < 0
        ? [
            [1020.6, -2169.8],
            [1013.6, -2172.8],
          ]
        : [
            [1037.4, -2117.4],
            [1063, -2100],
          ];
    let a = [19 * signe, 0];
    for (const [X, Z] of ligne) {
      const dx = X - k.o[0] / k.k,
        dz = Z - k.o[2] / k.k;
      const [c, s] = k.a,
        b = [dx * c + dz * s, -dx * s + dz * c];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.68);
      for (let i = 0; i <= n; i++) {
        const u = a[0] + ((b[0] - a[0]) * i) / n,
          v = a[1] + ((b[1] - a[1]) * i) / n;
        poutre(k, [u, -0.25, v], [u, 2.7, v], i % 6 ? 0.075 : 0.19);
      }
      for (const h of [0.35, 2.3]) poutre(k, [a[0], h, a[1]], [b[0], h, b[1]], 0.13);
      const [x, z] = k.world(...a),
        [xx, zz] = k.world(...b);
      k.ctx.colliders.push({
        seg: [x, z, xx, zz],
        minX: Math.min(x, xx) - 0.15,
        maxX: Math.max(x, xx) + 0.15,
        minZ: Math.min(z, zz) - 0.15,
        maxZ: Math.max(z, zz) + 0.15,
        minY: k.o[1],
        maxY: k.o[1] + 2.7 * k.kh,
      });
      a = b;
    }
  }
  return k.build({ metal: opaque() }, 'Porte des Enfants du Rhône');
}

// Une enveloppe extérieure par travée, faces avant seulement. La section
// varie avec l'abscisse pour dessiner le renflement de la coupole centrale.
function serre(k, fin, annexe, w, profondeur) {
  const rand = makeRand(1901);
  const n = fin ? 36 : annexe ? 14 : 20,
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
    const r = annexe ? profondeur : profondeur * (0.72 + 0.28 * Math.max(dome, (Math.abs(u) / w - 0.75) * 4));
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
  const depth = annexe ? profondeur : profondeur * 0.72;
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

function assemblerSerres(k) {
  // Kit applique déjà les deux transformations en coordonnées monde.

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
  // Dégradé d'émission cuit dans les UV, aucune lumière sur le métal.
  const pixels = new Uint8Array([255, 220, 165, 255, 165, 100, 55, 255, 31, 18, 12, 255, 6, 4, 3, 255]);
  const lueur = new T.DataTexture(pixels, 1, 4);
  lueur.magFilter = lueur.minFilter = T.LinearFilter;
  lueur.needsUpdate = true;
  glass.emissiveMap = lueur;
  for (const geo of k.parts.get('glass')) {
    const { position, uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, (position.getY(i) - k.o[1]) / (12 * k.kh));
  }
  const g = k.build({ metal: mat, glass }, 'Grandes serres');
  const vitre = g.children.find((o) => o.material === glass);
  vitre.userData.noShadow = vitre.userData.vitrageParc = true;
  k.ctx.updatables.push(() => {
    const nuit = k.ctx.env?.night ?? 0;
    glass.emissiveIntensity = 0.02 + 2.4 * nuit;
  });
  return g;
}

// © OpenStreetMap, chemin 8134041 (ODbL), repli pour les anciennes cartes.
const contourOSM = [
  [45.7809139, 4.8518885],
  [45.7808712, 4.8518136],
  [45.7808032, 4.8516612],
  [45.7807598, 4.8515875],
  [45.7807109, 4.8515243],
  [45.7806229, 4.8514105],
  [45.7805278, 4.8512875],
  [45.7804607, 4.8511914],
  [45.7803407, 4.8510196],
  [45.7802542, 4.8508959],
  [45.7802179, 4.8508439],
  [45.7801902, 4.8508549],
  [45.7801494, 4.8509141],
  [45.7801368, 4.8509323],
  [45.7800932, 4.8508719],
  [45.7800854, 4.8508662],
  [45.7800773, 4.8508698],
  [45.7800746, 4.8508812],
  [45.7800787, 4.8508948],
  [45.78012, 4.8509559],
  [45.7800503, 4.8510551],
  [45.7799882, 4.8511417],
  [45.7799481, 4.8510828],
  [45.7799392, 4.8510765],
  [45.7799313, 4.8510815],
  [45.7799272, 4.8510919],
  [45.77993, 4.8511031],
  [45.7799701, 4.8511661],
  [45.7799468, 4.8512018],
  [45.7799424, 4.8512526],
  [45.779952, 4.8513148],
  [45.7799712, 4.8513626],
  [45.780008, 4.851432],
  [45.7800648, 4.8515084],
  [45.7801179, 4.8516033],
  [45.7802039, 4.8517176],
  [45.7802906, 4.8518328],
  [45.7803013, 4.8518471],
  [45.7804031, 4.852013],
  [45.7805336, 4.85216],
  [45.7806203, 4.8522219],
  [45.7806701, 4.8522358],
  [45.7807036, 4.8522356],
  [45.7807561, 4.8522193],
  [45.7808573, 4.8521507],
  [45.7809323, 4.8520998],
  [45.7809554, 4.852072],
  [45.7809571, 4.8520415],
  [45.7809406, 4.8519555],
];

function souvenir(k, niveau, contour) {
  const { ctx } = k,
    [x, y, z] = k.o,
    sc = k.k;
  const rand = makeRand(1930);
  const sol = ctx.terrainHeight;
  const points = (contour?.length > 2 && contour.every(Boolean) ? contour : contourOSM).map((p) => {
    const [X, Z] = lyonXZ(...p, sc);
    return new T.Vector2((X - x) / sc, (Z - z) / sc);
  });
  const anneau = points.flatMap((p) => [p.x, p.y]);
  const rive = -128;
  // pied du pont sur la berge (en pente douce depuis le 16/12/2026)
  const bout = Math.max(niveau + 0.4, sol(x + rive * sc, z)) + 0.1;
  const pont = (u) => y + (bout - y) * Math.min(1, Math.max(0, (-u - 16) / (-rive - 16)));
  ctx.terrainHeight = (X, Z) => {
    if (X < x + rive * sc || X > x + 70 * sc || Math.abs(Z - z) > 75 * sc) return sol(X, Z);
    const u = (X - x) / sc,
      v = (Z - z) / sc;
    if (u >= rive && u <= -16 && Math.abs(v) <= 2.1) return pont(u);
    if (insideRing(anneau, u, v)) return y;
    return sol(X, Z);
  };
  const h = (y - niveau + 1) / k.kh;
  const triangles = [];
  const sommet = (p, r = 1, a = 0) => [p.x * r, a, p.y * r];
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(points, []))
    triangles.push(...sommet(points[a]), ...sommet(points[c]), ...sommet(points[b]));
  if (!T.ShapeUtils.isClockWise(points)) points.reverse();
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    triangles.push(
      ...sommet(a),
      ...sommet(a, 1.14, -h),
      ...sommet(b),
      ...sommet(b),
      ...sommet(a, 1.14, -h),
      ...sommet(b, 1.14, -h),
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(triangles, 3));
  k.add('metal', geo, { color: 0x5d7140 });
  for (let i = 0; i < 180; i++) {
    const u = rand() * 110 - 55,
      v = rand() * 120 - 60;
    if (Math.abs(v) < 4 || (Math.abs(v) < 11 && Math.abs(u) < 14) || !insideRing(anneau, u / 0.93, v / 0.93)) continue;
    (ctx.extraTreeSpots ??= []).push([x + u * sc, z + v * sc, (2.2 + rand() * 1.25) * sc, y, i % 2 === 0]);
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
  // Un poilu veille devant les porteurs (modèle de Polo, 28/12/2026). Ton : le silence. Faits : même page.
  sentinelle(ctx, { nom: 'poilu', avatar: 'poilu', x: x + 1.3 * sc, y, z: z + 2.7 * sc, cap: Math.PI / 2, clips: [null, null, 'look'],
    look: { shirt: 0x7d93a3, pants: 0x7d93a3, hair: 0x3a2c1e, veste: false },
    etiquette: { label: 'E — Se recueillir', titre: 'Île du Souvenir', texte: 'Ici sont gravés les noms de 10 600 Lyonnais morts pendant la Première Guerre mondiale.\n\nLe monument est de l’architecte Tony Garnier. Les porteurs, qui soutiennent une dalle couverte d’un linceul, sont du sculpteur Jean-Baptiste Larrivé ; son frère Auguste a achevé l’œuvre après sa mort.\n\nCe soldat en capote bleu horizon veille sur eux.' } });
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

// CYGNES DU LAC (16/12/2026, « quelque chose de joli » à la Tête d'Or) :
// une petite colonie qui glisse lentement en boucles sur l'eau dormante —
// couples et solitaires, cous en S, becs orange. Corps sculpté (sculpt.js),
// UN InstancedMesh (1 draw call). Boucles choisies sur le masque d'eau
// (générateur à graine fixe : mêmes cercles chez tous), position calée sur
// Date.now() (même cygne au même endroit pour tous, aucun réseau).
const CYGNE = { CORPS: 0, TETE: 1, BEC: 2, NOIR: 3 };
function cygneGeometry(cell) {
  const { CORPS, TETE, BEC, NOIR } = CYGNE;
  return sculpt([
    { t: 'ell', c: [0, 0.24, 0.05], r: [0.3, 0.19, 0.6], slot: CORPS, k: 0.08 },
    { t: 'ell', c: [0, 0.34, 0.6], r: [0.14, 0.1, 0.2], rot: [0.5, 0, 0], slot: CORPS, k: 0.08 },
    { t: 'ell', c: [-0.17, 0.36, 0.14], r: [0.15, 0.14, 0.46], rot: [0.12, 0, 0], slot: CORPS, k: 0.07 },
    { t: 'ell', c: [0.17, 0.36, 0.14], r: [0.15, 0.14, 0.46], rot: [0.12, 0, 0], slot: CORPS, k: 0.07 },
    { t: 'cone', a: [0, 0.32, -0.4], b: [0, 0.72, -0.52], r1: 0.12, r2: 0.065, slot: CORPS, k: 0.06 },
    { t: 'cone', a: [0, 0.72, -0.52], b: [0, 1.02, -0.43], r1: 0.065, r2: 0.055, slot: CORPS, k: 0.04 },
    { t: 'ell', c: [0, 1.06, -0.5], r: [0.065, 0.07, 0.11], slot: TETE, k: 0.03 },
    { t: 'sphere', c: [0, 1.065, -0.6], r: 0.032, slot: NOIR, k: 0.012 },
    { t: 'cone', a: [0, 1.055, -0.61], b: [0, 1.02, -0.74], r1: 0.034, r2: 0.012, slot: BEC, k: 0.01 },
  ], { cell });
}

function cygnes(ctx, autour, niveau) {
  const M = ctx.waterMask;
  if (!M?.still) return;
  // eau DORMANTE seulement (lac), pas le Rhône voisin
  const eau = (x, z) => {
    const c = Math.floor((x + M.bound) / M.res), r = Math.floor((z + M.bound) / M.res);
    // (l'île du Souvenir est de l'eau dans le masque : son sol est plus haut)
    return c >= 0 && r >= 0 && c < M.n && r < M.n && M.still[r * M.n + c] === 1 && ctx.terrainHeight(x, z) < niveau - 0.3;
  };
  const rand = makeRand(1789);
  // boucles : cercles de 14 à 34 m entièrement sur l'eau, à 7 m des rives
  const boucles = [];
  for (let essai = 0; essai < 500 && boucles.length < 7; essai++) {
    const cx = autour[0] + (rand() - 0.5) * 900, cz = autour[1] + (rand() - 0.5) * 900, r = 14 + rand() * 20;
    let ok = boucles.every((b) => Math.hypot(b.cx - cx, b.cz - cz) > b.r + r + 25);
    for (let a = 0; ok && a < tau; a += 0.4)
      for (const rr of [r - 7, r, r + 7]) if (!eau(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr)) { ok = false; break; }
    if (ok) boucles.push({ cx, cz, r, sens: rand() < 0.5 ? 1 : -1, periode: (tau * r) / (0.28 + rand() * 0.12), phase: rand() * tau, couple: rand() < 0.75 });
  }
  if (!boucles.length) return;
  const n = boucles.reduce((s, b) => s + (b.couple ? 2 : 1), 0);
  const C = (h) => new T.Color(h);
  const pal = [];
  pal[CYGNE.CORPS] = C(0xf4f1ea); pal[CYGNE.TETE] = C(0xf6f3ec); pal[CYGNE.BEC] = C(0xe0702a); pal[CYGNE.NOIR] = C(0x1d1b1a);
  const geo = paint(cygneGeometry(ctx.detail === 'eleve' ? 0.026 : 0.036), pal);
  const mesh = new T.InstancedMesh(geo, opaque(), n);
  mesh.name = 'Cygnes du lac';
  mesh.userData.noCull = mesh.userData.teteDor = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), sc = new T.Vector3();
  const update = () => {
    const p = ctx.playerPos?.();
    mesh.visible = !p || Math.hypot(p.x - autour[0], p.z - autour[1]) < 1100;
    if (!mesh.visible) return;
    const t = Date.now() / 1000;
    let i = 0;
    for (const b of boucles) {
      for (let k = 0; k < (b.couple ? 2 : 1); k++) {
        // le second suit à 2,6 m, un peu à l'extérieur de la boucle
        const a = b.phase + (b.sens * tau * t) / b.periode - (k * 2.6 * b.sens) / b.r;
        const rr = b.r + k * 0.9;
        const x = b.cx + Math.cos(a) * rr, z = b.cz + Math.sin(a) * rr;
        // tangente (sens de nage) ; la tête regarde -z
        const vx = -Math.sin(a) * b.sens, vz = Math.cos(a) * b.sens;
        q.setFromAxisAngle(up, Math.atan2(-vx, -vz));
        const s = k ? 0.94 : 1;
        m.compose(pos.set(x, niveau - 0.11 + Math.sin(t * 1.3 + i) * 0.015, z), q, sc.set(s, s, s));
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  ctx.scene.add(mesh);
  ctx.updatables.push(update);
  ctx.cygnes = boucles; // (bancs d’essai)
}

// PIROGUE MONOXYLE (16/12/2026, souvenir de Polo) : chêne creusé d'un seul
// tronc, 11,80 m × 0,96 m, bords de 0,64 m, une extrémité mutilée ; datée
// des IVe-Ve siècles apr. J.-C. (carbone 14). Trouvée en 1862 près de
// Brégnier-Cordon (Ain) lors de l'endiguement du Rhône — PAS au fond du lac —
// elle a été exposée sous abri au parc de la Tête d'Or jusqu'en 2011 (musée
// Escale Haut-Rhône depuis). Sources : Guichet du Savoir (BM de Lyon),
// Wikipédia (Musée Escale Haut-Rhône). On la remet comme elle était : sous
// son abri au bord du lac, avec un panneau qui dit la vraie histoire.
const PIROGUE_TEXTE = '🛶 Pirogue monoxyle : un seul tronc de chêne creusé, 11,80 m de long pour 0,96 m de large, une trentaine de rameurs. Datée des IVe-Ve siècles (carbone 14). Trouvée en 1862 à Brégnier-Cordon (Ain) lors de l’endiguement du Rhône, exposée ici jusqu’en 2011, aujourd’hui au musée Escale Haut-Rhône.';

function coquePirogue() {
  // coque en sections le long de u (−5,9 poupe cassée → +5,9 proue)
  const L = 5.9, W = 0.48, H = 0.64, EP = 0.075, NS = 70, NM = 10;
  const h1 = (i, j) => { let h = Math.imul(i + 7, 374761393) ^ Math.imul(j + 3, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const larg = (u) => (u > 4.3 ? W * Math.sqrt(Math.max(0.02, 1 - ((u - 4.3) / (L - 4.3)) ** 2)) : u < -5.2 ? W * 0.94 : W);
  const pos = [], col = [];
  const C = (r, g, b) => [r, g, b];
  // chêne gorgé d'eau puis séché : brun-gris, veiné dans la longueur
  const bois = (u, a, k) => {
    const v = 0.78 + 0.22 * Math.sin(a * 23 + Math.sin(u * 1.7) * 2.2) * 0.5 + h1(Math.floor(u * 3), Math.floor(a * 9)) * 0.14;
    return k === 1 ? C(0.25 * v, 0.19 * v, 0.13 * v) : k === 2 ? C(0.52 * v, 0.44 * v, 0.34 * v) : C(0.38 * v, 0.3 * v, 0.21 * v);
  };
  // anneaux : [x, y] extérieur (k 0) et intérieur (k 1), de bord à bord
  const anneau = (u, iu) => {
    const w = larg(u), out = [], inn = [];
    // bord usé : le haut du bordé ondule de quelques centimètres
    const usure = (side) => H - 0.05 * h1(iu >> 2, side) - (u < -5.2 ? 0.12 * h1(iu, side + 5) : 0);
    for (let j = 0; j <= NM; j++) {
      const a = Math.PI * (j / NM); // 0 = bord gauche, π = bord droit
      const yl = usure(j < NM / 2 ? 0 : 1);
      out.push([-Math.cos(a) * w, yl * (1 - Math.sin(a) ** 1.6) + 0.0]);
      inn.push([-Math.cos(a) * Math.max(0.02, w - EP), yl - (yl - EP - 0.06) * Math.sin(a) ** 1.3]);
    }
    return { out, inn };
  };
  const quad = (a, b, c, d, ca, cb, cc, cd) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); col.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd); };
  let prev = null;
  for (let i = 0; i <= NS; i++) {
    const u = -L + (2 * L * i) / NS, r = anneau(u, i);
    if (prev) {
      for (let j = 0; j < NM; j++) {
        const P = (q, k) => [k.u, q[1], q[0]];
        const A = { u: prev.u }, B = { u };
        quad(P(prev.r.out[j], A), P(r.out[j], B), P(r.out[j + 1], B), P(prev.r.out[j + 1], A),
          bois(prev.u, j / NM, 0), bois(u, j / NM, 0), bois(u, (j + 1) / NM, 0), bois(prev.u, (j + 1) / NM, 0));
        quad(P(prev.r.inn[j + 1], A), P(r.inn[j + 1], B), P(r.inn[j], B), P(prev.r.inn[j], A),
          bois(prev.u, j / NM, 1), bois(u, j / NM, 1), bois(u, (j + 1) / NM, 1), bois(prev.u, (j + 1) / NM, 1));
      }
      // dessus des bordés (usé, plus clair)
      for (const j of [0, NM]) {
        const P = (q, uu) => [uu, q[1], q[0]];
        const o0 = P(prev.r.out[j], prev.u), o1 = P(r.out[j], u), i0 = P(prev.r.inn[j], prev.u), i1 = P(r.inn[j], u);
        const c = bois(u, j, 2);
        if (j === 0) quad(o0, i0, i1, o1, c, c, c, c); else quad(o0, o1, i1, i0, c, c, c, c);
      }
    }
    prev = { u, r };
  }
  // poupe cassée : paroi d'about (extérieur → intérieur), bois clair de cassure
  const r0 = anneau(-L, 0);
  for (let j = 0; j < NM; j++) {
    const P = (q) => [-L, q[1], q[0]];
    const c = C(0.55, 0.45, 0.33);
    quad(P(r0.out[j]), P(r0.inn[j]), P(r0.inn[j + 1]), P(r0.out[j + 1]), c, c, c, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function panneauPirogue() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 320;
  const g = cv.getContext('2d');
  g.fillStyle = '#1f3b2e'; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#d8c79a'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 300);
  g.fillStyle = '#efe3bf'; g.textAlign = 'center';
  g.font = 'bold 38px Georgia, serif'; g.fillText('PIROGUE MONOXYLE', 256, 66);
  g.font = '23px Georgia, serif';
  [['Chêne creusé d’un seul tronc'], ['11,80 m — une trentaine de rameurs'], ['IVe-Ve siècle après J.-C.'], ['Trouvée en 1862 à Brégnier-Cordon (Ain)'], ['lors de l’endiguement du Rhône']]
    .forEach(([t], i) => g.fillText(t, 256, 118 + i * 38));
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

function pirogue(ctx, ileXZ) {
  const M = ctx.waterMask;
  if (!M?.stillDist) return;
  const d = M.stillDist;
  // berge ouest, près du pied du pont de l'île du Souvenir (pas de hasard :
  // balayage dans un ordre fixe, premier emplacement libre)
  const P0 = [ileXZ[0] - 128, ileXZ[1]];
  const paths = (ctx.greenPaths ?? []).filter((pa) => Math.abs(pa.p[0] - P0[0]) < 400 && Math.abs(pa.p[1] - P0[1]) < 400);
  const surAllee = (x, z, m) => {
    for (const pa of paths) for (let i = 0; i + 3 < pa.p.length; i += 2) {
      const ax = pa.p[i], az = pa.p[i + 1], ex = pa.p[i + 2] - ax, ez = pa.p[i + 3] - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      if (Math.hypot(ax + ex * t - x, az + ez * t - z) < (pa.w ?? 2) / 2 + m) return true;
    }
    return false;
  };
  let spot = null;
  for (let r = 0; r < 160 && !spot; r += 4) {
    for (let a = 0; a < tau && !spot; a += r ? 4 / r : tau) {
      const x = P0[0] + Math.cos(a) * r, z = P0[1] + Math.sin(a) * r;
      const ds = d(x, z);
      if (!(ds > 6 && ds < 11) || M.isWater(x, z)) continue;
      const gx = d(x + 2, z) - d(x - 2, z), gz = d(x, z + 2) - d(x, z - 2), gl = Math.hypot(gx, gz);
      if (gl < 0.5) continue;
      const ax = -gz / gl, az = gx / gl; // le long de la rive
      let ok = true;
      for (const t of [-7.5, -3.5, 0, 3.5, 7.5]) for (const w of [-2.2, 2.2]) {
        const px = x + ax * t - az * w, pz = z + az * t + ax * w;
        if (M.isWater(px, pz) || d(px, pz) < 3 || surAllee(px, pz, 1.2)) ok = false;
      }
      if (ok && (ctx.colliders.nearby?.(x, z, 10) ?? []).some((b) => Math.abs(b.minX + b.maxX - 2 * x) < 20 && Math.abs(b.minZ + b.maxZ - 2 * z) < 20)) ok = false;
      if (ok) spot = { x, z, ax, az };
    }
  }
  if (!spot) return;
  const { x, z, ax, az } = spot;
  const y0 = ctx.terrainHeight(x, z);
  const k = new Kit(ctx, x, z, y0, ax, az);
  const zinc = 0x8a9096, poteau = 0x3d3a36;
  // abri : six poteaux, toit de zinc à deux pans, faîtage
  for (const u of [-6.6, 0, 6.6]) for (const v of [-1.55, 1.55]) {
    k.box('metal', u - 0.08, u + 0.08, -0.3, 2.75, v - 0.08, v + 0.08, poteau, { collide: true });
  }
  for (const s of [-1, 1]) {
    const pan = new T.BoxGeometry(14.2, 0.05, 2.05);
    k.add('metal', pan, { u: 0, y: 2.98, v: s * 0.95, rx: s * 0.28, color: zinc });
  }
  k.box('metal', -7.1, 7.1, 3.2, 3.28, -0.06, 0.06, 0x6f757b);
  for (const v of [-1.55, 1.55]) k.box('metal', -6.7, 6.7, 2.7, 2.8, v - 0.07, v + 0.07, poteau);
  // main courante basse tout autour (on regarde, on ne touche pas)
  for (const v of [-2.1, 2.1]) {
    k.box('metal', -7.3, 7.3, 0.82, 0.87, v - 0.025, v + 0.025, poteau);
    for (let u = -7.2; u <= 7.21; u += 1.8) k.box('metal', u - 0.025, u + 0.025, -0.2, 0.85, v - 0.025, v + 0.025, poteau);
  }
  for (const u of [-7.3, 7.3]) k.box('metal', u - 0.025, u + 0.025, 0.82, 0.87, -2.1, 2.1, poteau);
  k.solid(-7.3, 7.3, 0, 0.87, -2.12, -2.08);
  k.solid(-7.3, 7.3, 0, 0.87, 2.08, 2.12);
  k.solid(-7.32, -7.28, 0, 0.87, -2.1, 2.1);
  k.solid(7.28, 7.32, 0, 0.87, -2.1, 2.1);
  // sol de gravier sous l'abri et quatre berceaux de chêne sombre
  k.box('metal', -7.2, 7.2, -0.25, 0.03, -2.05, 2.05, 0xa39882);
  for (const u of [-4.6, -1.6, 1.6, 4.4]) {
    k.box('metal', u - 0.14, u + 0.14, 0, 0.32, -0.62, 0.62, 0x2e2620);
    k.box('metal', u - 0.12, u + 0.12, 0.32, 0.42, -0.62, -0.38, 0x2e2620);
    k.box('metal', u - 0.12, u + 0.12, 0.32, 0.42, 0.38, 0.62, 0x2e2620);
  }
  // lutrin du panneau, côté allée (la rive est derrière la coque)
  const cote = d(x - az * 3, z + ax * 3) > d(x + az * 3, z - ax * 3) ? -1 : 1;
  const vP = cote * 2.75;
  k.box('metal', 7.8, 7.9, -0.2, 0.95, vP - 0.05, vP + 0.05, poteau);
  const plaque = new T.PlaneGeometry(1.1, 0.69);
  k.add('panneau', plaque, { u: 7.85, y: 1.15, v: vP, ry: Math.PI / 2, rz: 0, rx: 0, color: 0xffffff, keepUV: true });
  k.add('metal', new T.BoxGeometry(0.04, 0.75, 1.16), { u: 7.83, y: 1.15, v: vP, color: 0x1b1b1b });
  const groupe = k.build({ metal: opaque(), panneau: new T.MeshLambertMaterial({ map: panneauPirogue() }) }, 'Pirogue monoxyle', 0.3);
  // la coque (couleurs de sommets : veinage, intérieur sombre, cassure claire)
  const coque = coquePirogue();
  coque.applyMatrix4(new T.Matrix4().makeTranslation(0, 0.42, 0));
  coque.applyMatrix4(k.basis);
  const mc = new T.Mesh(coque, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  mc.castShadow = mc.receiveShadow = true;
  mc.name = 'coque-pirogue';
  groupe.add(mc);
  groupe.userData.teteDor = true;
  // pas d'arbre planté sous l'abri (buildGreenery passe après)
  if (ctx.extraTreeSpots) ctx.extraTreeSpots = ctx.extraTreeSpots.filter((t) => Math.hypot(t[0] - x, t[1] - z) > 9.5);
  const lx = x + ax * 7.85 - az * vP, lz = z + az * 7.85 + ax * vP;
  ctx.interactables.push({ x: lx, z: lz, r: 3, label: 'E — Lire le panneau de la pirogue', action: () => ctx.notify?.(PIROGUE_TEXTE) });
  ctx.pois?.push({ id: 'pirogue', nom: 'Pirogue monoxyle', emoji: '🛶', x, z });
  ctx.pirogue = { x, z, ax, az, y: y0 };
}

export function batirParc(ctx, data, presents, niveau) {
  const scale = data.scale ?? 0.5,
    fin = ctx.detail === 'eleve';
  function kit(point, angle, id, nom, emoji, base) {
    const [x, z] = lyonXZ(...point, scale);
    if (id) ctx.pois?.push({ id, nom, emoji, x, z });
    return new Kit(ctx, x, z, base ?? Math.max(0, ctx.terrainHeight(x, z)), Math.cos(angle), Math.sin(angle), {
      k: scale,
      kh: data.hScale ?? scale,
    });
  }
  const entree = kit(porte, 1.47, 'porte-rhone', 'Porte des Enfants du Rhône', '🏛️');
  const monument = kit([45 + 46.633 / 60, 4 + 50.683 / 60], 0);
  // Place Leclerc, socle à degrés et groupe allégorique en bronze.
  for (const [r, a, b] of [
    [4, -0.5, 0.5],
    [3.5, 0.5, 1],
    [2.5, 1, 1.6],
    [2, 1.6, 5],
    [2.4, 5, 5.6],
  ])
    monument.box('metal', -r, r, a, b, -r, r, pierre, { collide: true });
  for (const s of [-1, 0, 1]) {
    const y = s ? 3 : 5.6,
      u = s * 2.35;
    monument.add('metal', new T.CylinderGeometry(0.52, 0.91, 3, 9), { u, y: y + 1.5, color: fer });
    monument.add('metal', new T.IcosahedronGeometry(0.48, 1), { u, y: y + 3.32, color: fer });
    for (const d of [-1, 1]) poutre(monument, [u, y + 2.6, 0], [u + d * 1.25, y + (s ? 1.8 : 3.6), 0.45], 0.37);
  }
  entree.parts.set('metal', monument.parts.get('metal'));
  const groups = [grille(entree, fin)];
  let nef;
  for (const b of data.buildings) {
    if (!presents[b.site] && !b.verriere) continue;
    const { x, z, ax, az, L, W } = orient(frameOf(b.p), 1, 0);
    const k = new Kit(ctx, x, z, Math.max(0, ctx.terrainHeight(x, z)), ax, az, { k: scale, kh: data.hScale ?? scale });
    const w = L / (2 * scale),
      d = W / (2 * scale);
    if (b.site === 0 || b.site === 1) {
      const principale = b.site === 0;
      if (principale) ctx.pois?.push({ id: 'grandes-serres', nom: 'Grandes serres', emoji: '🌴', x, z });
      serre(k, fin, !principale, w, d);
    } else {
      k.box('metal', -w, w, -0.4, 0.65, -d, d, pierre, { collide: true });
      k.box('glass', -w, w, 0.65, 4, -d, d, 0x83d5db);
      k.solid(-w, w, 0.65, 4, -d, d);
      const n = Math.ceil(w / 2);
      for (let i = 0; i <= n; i++) {
        const u = w * ((2 * i) / n - 1);
        for (const v of [-d, d]) poutre(k, [u, 0, v], [u, 4, v], 0.13);
        poutre(k, [u, 4, -d], [u, 4, d], 0.13);
      }
    }
    if (!nef) nef = k;
    else for (const [key, parts] of k.parts) nef.parts.get(key).push(...parts);
  }
  if (nef) groups.push(assemblerSerres(nef));
  if (ctx.waterMask?.isWater(...lyonXZ(...ile, scale))) {
    groups.push(souvenir(kit(ile, 0, 'ile-souvenir', 'Île du Souvenir', '🕊️', 0.15), niveau, data.ileSouvenir));
    flotte(ctx, scale, niveau);
    // décor d'agrément : une erreur ici ne doit jamais bloquer le chargement
    for (const f of [
      () => cygnes(ctx, lyonXZ(...ile, scale), niveau),
      () => pirogue(ctx, lyonXZ(...ile, scale)),
      () => buildLacLoisirs(ctx, { autour: lyonXZ(...ile, scale), niveau, pirogue: ctx.pirogue }),
    ]) {
      try { f(); } catch (e) { console.warn('Tête d’Or :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
    }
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
