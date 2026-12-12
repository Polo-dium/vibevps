import * as THREE from 'three';
import { Kit, insideRing } from './monuments.js';
import { lyonXZ } from './squares.js';
import { makeRand } from './layout.js';

// Un point intérieur par emprise OSM. Les annexes du musée et le décroché
// nord du Cube Orange sont des polygones distincts dans la carte de Lyon.
const sites = {
  musee: [
    [45.73257, 4.81806],
    [45.73203, 4.81783],
    [45.73252, 4.81765],
    [45.73291, 4.81801],
  ],
  orange: [
    [45.73912, 4.81453],
    [45.73903, 4.81441],
  ],
  vert: [[45.73458, 4.81558]],
};

export function marquerConfluence(data) {
  const presents = new Set();
  for (const [site, points] of Object.entries(sites)) {
    for (const [lat, lon] of points) {
      const [x, z] = lyonXZ(lat, lon, data.scale);
      const b = data.buildings.find((o) => insideRing(o.p, x, z));
      if (!b) {
        if (!presents.has(site)) break;
        continue;
      }
      b.monument = true;
      b.confluence = site;
      presents.add(site);
    }
  }
  return presents;
}

// Les pièces sont construites en mètres, puis fusionnées par Kit.
// Façades opaques à reflets bleus : pas de tri de transparence sur mobile.
function materiaux(ctx) {
  const options = { vertexColors: true, side: THREE.DoubleSide };
  const acier = new THREE.MeshPhongMaterial({ ...options, specular: 0x8798ab, shininess: 28 });
  const glass = new THREE.MeshPhongMaterial({ ...options, specular: 0xcbefff, shininess: 65, emissive: 0x427b9d });
  const feu = new THREE.MeshLambertMaterial({ ...options, emissive: 0xffbd66 });
  ctx.updatables.push(() => {
    const nuit = ctx.env?.night ?? 0;
    glass.emissiveIntensity = 0.06 + 0.24 * nuit;
    feu.emissiveIntensity = 0.08 + 0.92 * nuit;
    acier.emissive.setRGB(0.026 * nuit, 0.035 * nuit, 0.05 * nuit);
  });
  return { acier, glass, feu };
}

function assembler(k, mats, name) {
  const g = k.build(mats, name, 0.42);
  g.userData.confluence = true;
  (k.ctx.groupesConfluence ??= []).push(g);
  for (const mesh of g.children) {
    if (
      mesh.material === mats.glass ||
      mesh.material === mats.feu ||
      mesh.material === mats.core ||
      mesh.material === mats.bois
    )
      mesh.userData.noShadow = true;
  }
  // Les captures de la ville lointaine voient le groupe comme les autres
  // monuments. Hors du quartier, ne pas soumettre les détails à la caméra.
  k.ctx.updatables.push(() => {
    const p = k.ctx.playerPos?.();
    if (p) g.visible = Math.hypot(p.x - k.o[0], p.z - k.o[2]) < Math.max(1300, k.ctx.viewDistance ?? 0);
  });
}

function panneau(k, mat, points, color) {
  const geo = new THREE.BufferGeometry();
  const [a, b, c, d] = points;
  geo.setAttribute('position', new THREE.Float32BufferAttribute((d ? [a, b, c, a, c, d] : points).flat(), 3));
  k.add(mat, geo, { color });
}

const verticale = new THREE.Vector3(0, 1, 0);
function poutre(k, a, b, r, color, mat = 'acier') {
  const delta = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
  const geo = new THREE.CylinderGeometry(r, r, delta.length(), 6);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(verticale, delta.normalize()));
  k.add(mat, geo, { u: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, v: (a[2] + b[2]) / 2, color });
}

const interpoler = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Verrière en pans triangulés. Les montants sont sur les arêtes réelles,
// y compris sur le toit incliné et la facade en porte-à-faux.
function verriere(k, a, b, c, d) {
  const n = Math.ceil(Math.hypot(...a.map((v, i) => v - b[i])) / 4);
  const gris = 0xbad1d8;
  for (let i = 0; i < n; i++) {
    const p = interpoler(a, b, i / n),
      q = interpoler(a, b, (i + 1) / n),
      s = interpoler(d, c, i / n),
      t = interpoler(d, c, (i + 1) / n);
    for (let j = 0; j < 5; j++) {
      const l = interpoler(p, s, j / 5),
        m = interpoler(q, t, j / 5),
        h = interpoler(p, s, (j + 1) / 5),
        f = interpoler(q, t, (j + 1) / 5);
      panneau(k, 'glass', [l, m, f, h], [0x2d6177, 0x437e91, 0x5893a6, 0x73acb8, 0x91bdca][j]);
      poutre(k, l, m, 0.065, gris);
      if ((i + j) % 3 === 0) poutre(k, l, f, 0.085, gris);
    }
    poutre(k, p, s, 0.105, gris);
  }
  poutre(k, c, d, 0.26, gris);
  poutre(k, b, c, 0.2, gris);
}

function musee(ctx, scale, mats) {
  const [x, z] = lyonXZ(45.7326, 4.81806, scale);
  const k = new Kit(ctx, x, z, 0, Math.cos(0.31), Math.sin(0.31), { k: scale, kh: scale });
  // Le Rhône est à droite (+u), la pointe au sud (+v). Les sections
  // décalées donnent les flancs pliés et le bec effilé au-dessus du jardin.
  const sections = [
    [-47, -17, 13, 16, 30, 1],
    [-29, -24, 24, 11, 38, -8],
    [-12, -27, 31, 9, 34, 10],
    [13, -31, 39, 10, 40, 4],
    [32, -32, 41, 12, 35, 15],
    [53, -38, 37, 11, 34, 5],
    [71, -26, 30, 14, 30, 9],
    [90, -4, 26, 23, 26, 17],
  ].map(([v, a, b, h, t, r]) => [
    [a + 6, h, v],
    [a, h + 5, v],
    [a + 2, t - 4, v],
    [r, t, v],
    [b - 2, t - 3, v],
    [b, h + 6, v],
    [b - 9, h, v],
  ]);
  const argent = [0x6a8294, 0x9caebd, 0xc3cdd5, 0xe1e7eb, 0xd4dce4, 0x859bab, 0x445667];
  for (let s = 1; s < sections.length; s++) {
    const a = sections[s - 1],
      b = sections[s];
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      panneau(k, 'acier', [a[i], a[j], b[i]], argent[i]);
      panneau(k, 'acier', [a[j], b[j], b[i]], new THREE.Color(argent[i]).multiplyScalar(s % 2 ? 0.86 : 1.08));
      if (i === 1 || i === 4) {
        for (let l = 1; l < 5; l++) poutre(k, interpoler(a[i], b[i], l / 5), interpoler(a[j], b[i], l / 5), 0.045, 0x61798b);
        poutre(k, a[j], b[j], 0.13, 0xe8c78b, 'feu');
      }
    }
  }
  for (const bout of [sections[0], sections.at(-1)]) {
    for (let i = 1; i < bout.length - 1; i++) panneau(k, 'acier', [bout[0], bout[i], bout[i + 1]], 0x90a7b3);
  }
  // Socle et piles inclinées. Le passage sous le nuage reste libre.
  k.box('acier', -22, 22, -2, 1.1, -48, 59, 0xabb4b8, { collide: true });
  for (const v of [-21, 6, 36, 55])
    for (const u of [-12, 13]) {
      poutre(k, [u, 0, v], [u + Math.sign(u) * 5, 16, v - 4], 1.28, 0x627686);
      poutre(k, [u, 0, v], [u - Math.sign(u) * 6, 16, v + 6], 0.78, 0xb6c1c6);
      k.solid(u - 1.3, u + 1.3, 0, 13, v - 1.3, v + 1.3);
    }
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    k.solid(
      Math.max(a[0][0], b[0][0]),
      Math.min(a[6][0], b[6][0]),
      Math.max(a[0][1], b[0][1]),
      Math.min(a[3][1], b[3][1]),
      a[0][2],
      b[0][2],
    );
  }
  const base = [
    [-15, 0, -68],
    [12, 0, -67],
    [19, 0, -38],
    [12, 0, -20],
    [-16, 0, -27],
    [-21, 0, -46],
  ];
  const toit = [
    [-20, 24, -79],
    [19, 31, -73],
    [29, 23, -47],
    [16, 20, -21],
    [-19, 27, -26],
    [-29, 19, -54],
  ];
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    verriere(k, base[i], base[j], toit[j], toit[i]);
    panneau(k, 'glass', [toit[i], toit[j], [1, 17, -50]], 0x6298ab);
    poutre(k, toit[i], [1, 17, -50], 0.28, 0xd3e0e5);
  }
  k.solid(-15, 12, 0, 24, -68, -28);
  k.box('acier', -10, 10, 6, 6.45, -76, -66, 0x475865);
  k.box('feu', -10, 10, 5.86, 6, -76, -75.5, 0xffdb9c);
  for (let i = 0; i < 8; i++)
    k.box('acier', -12, 12, 0, 0.14 * (i + 1), -79 + i, -78 + i, 0xc1bcb3, { collide: true });
  const rand = makeRand(7331);
  for (let i = 0; i < 22; i++) {
    const u = (i % 2 ? 1 : -1) * (8 + rand() * 11),
      v = 78 + rand() * 34;
    const [tx, tz] = k.world(u, v);
    if (ctx.waterMask?.isWater(tx, tz)) continue;
    const h = 3 + rand() * 4;
    poutre(k, [u, 0, v], [u, h, v], 0.16, 0x695343);
    k.add('acier', new THREE.DodecahedronGeometry(1.7 + rand()), {
      u,
      y: h,
      v,
      color: i % 3 ? 0x548047 : 0x8caa56,
    });
  }
  assembler(k, mats, 'Musée des Confluences');
  const [ex, ez] = k.world(0, -81);
  ctx.pois.push({ id: 'musee', nom: 'Musée des Confluences', emoji: '🏛️', x: ex, z: ez });
  ctx.interactables.push({
    x: ex,
    z: ez,
    r: 8 * scale,
    label: 'E — Musée des Confluences',
    action: () => ctx.notify?.('🏛️ Le nuage de cristal, posé là où la Saône embrasse le Rhône.'),
  });
}

// Résille peinte à l'échelle du panneau. Les grandes ouvertures, elles,
// traversent la peau et se prolongent en entonnoirs vers les vitrages.
function textureResille() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#493f40';
  const rand = makeRand(413);
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 40; i++) {
      const r = 2.2 + rand() * 2.9 + Math.sin(i * 0.36 + j * 0.61);
      c.beginPath();
      c.arc((i + 0.5) * 12.8, (j + 0.5) * 12.8, r, 0, Math.PI * 2);
      c.fill();
    }
  c.fillStyle = '#958885';
  for (let i = 0; i < 512; i += 128) {
    c.fillRect(0, i, 512, 2);
    c.fillRect(i, 0, 2, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function cube(ctx, scale, texture, vert) {
  const [x, z] = lyonXZ(...sites[vert ? 'vert' : 'orange'][0], scale);
  const k = new Kit(ctx, x, z, 0, Math.sin(0.145), Math.cos(0.145), { k: scale, kh: scale });
  const w = vert ? 27.5 : 15,
    d = vert ? 16 : 16.5,
    h = vert ? 29 : 26;
  const teinte = vert ? 0x9fe529 : 0xff6111;
  const ombre = vert ? 0x48650d : 0x9b2c08;
  const skin = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, side: THREE.DoubleSide });
  const core = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 42 });
  ctx.updatables.push(() => {
    const nuit = ctx.env?.night ?? 0;
    skin.emissive.setHex(teinte).multiplyScalar(nuit * 0.065);
    core.emissive.setRGB(0.016 * nuit, 0.021 * nuit, 0.029 * nuit);
  });
  const facade = new THREE.Shape();
  facade.moveTo(-w, 2.8);
  facade.lineTo(w, 2.8);
  facade.lineTo(w, h);
  facade.lineTo(-w, h);
  facade.closePath();
  const ouvertures = vert
    ? [
        [-13, 14, 10.8, 10],
        [11, 16, 10.4, 11],
      ]
    : [[1.8, 14.4, 11.8, 10.8]];
  for (const [u, y, rx, ry] of ouvertures) {
    const ouverture = new THREE.Path();
    ouverture.absellipse(u, y, rx, ry, 0, 2 * Math.PI, true);
    facade.holes.push(ouverture);
    const anneau = (i, t) => {
      const a = (i * Math.PI) / 24;
      return [
        u + rx * Math.cos(a) * (1 - 0.58 * t) - 3 * t,
        y + ry * Math.sin(a) * (1 - 0.51 * t) + 2 * t,
        d - 12 * t,
      ];
    };
    for (let i = 0; i < 48; i++) {
      for (let j = 0; j < 4; j++) {
        const a = anneau(i, j / 4),
          b = anneau(i + 1, j / 4);
        panneau(
          k,
          'core',
          [a, b, anneau(i + 1, (j + 1) / 4), anneau(i, (j + 1) / 4)],
          j === 0 ? teinte : j === 1 ? ombre : 0x214052,
        );
        poutre(k, a, b, 0.09, teinte, 'core');
      }
      if (i % 2 === 0) poutre(k, anneau(i, 0), anneau(i, 1), 0.065, 0x354151, 'core');
    }
  }
  k.add('skin', new THREE.ShapeGeometry(facade, 24), { v: d, color: teinte, uvScale: 11 });
  for (const cote of [-1, 1]) {
    k.add('skin', new THREE.PlaneGeometry(2 * d, h - 2.8), {
      u: cote * w,
      y: (h + 2.8) / 2,
      ry: (cote * Math.PI) / 2,
      color: teinte,
      uvScale: 11,
    });
  }
  k.box('skin', -w, w, 2.8, h, -d, -d + 0.3, teinte, { uvScale: 11 });
  k.box('core', -w, w, h - 0.2, h, -d, d, teinte);
  k.box('core', -w, w, 2.6, 2.8, -d, d, ombre);
  k.box('core', -w + 0.5, w - 0.5, -1, h - 0.3, -d + 0.4, d - 12.1, 0x1e3547, { collide: true });
  for (let i = -w + 1; i < w; i += 2.6) k.box('core', i, i + 0.12, 0, h - 0.3, d - 12.1, d - 12, 0x91afba);
  for (let j = 3; j < h; j += 4) k.box('core', -w, w, j, j + 0.25, d - 12.1, d - 12, 0xb6c4ca);
  for (let i = -w + 1; i < w; i += 5)
    k.box('core', i, i + 0.5, 0, 2.7, d - 1, d - 0.5, 0x374957, { collide: true });
  k.solid(-w, w, 2.8, h, d - 12, d);
  assembler(k, { skin, core }, vert ? 'Cube Vert' : 'Cube Orange');
}

function darse(ctx, scale, niveauEau) {
  const [x, z] = lyonXZ(45.74206, 4.8174, scale);
  if (!ctx.waterMask?.isWater(x, z)) return;
  const k = new Kit(ctx, x, z, niveauEau, Math.cos(0.526), Math.sin(0.526), { k: scale, kh: scale });
  // Pontons sur le bassin OSM existant et voiliers amarrés.
  k.box('bois', -31, 31, 0.1, 0.48, -1, 1, 0xb89c75);
  for (let i = 0; i < 6; i++) {
    const u = -26 + i * 10;
    k.box('bois', u, u + 0.85, 0.1, 0.45, 1, 14, 0xa88e6b);
    k.box('bois', u + 3, u + 6, 0, 1.1, 3, 12, 0xedeee8);
    k.box('bois', u + 3, u + 6, 0.65, 0.82, 3, 12, i % 2 ? 0x32667d : 0xaa3827);
    k.box('bois', u + 3.3, u + 5.7, 1.1, 2.2, 5, 9, 0x91acb3);
    poutre(k, [u + 4.5, 1, 7], [u + 4.5, 13 + (i % 3), 7], 0.08, 0xf2eee3, 'bois');
    poutre(k, [u + 4.5, 3, 7], [u + 4.5, 3, 12], 0.16, 0x244662, 'bois');
  }
  assembler(k, { bois: new THREE.MeshLambertMaterial({ vertexColors: true }) }, 'Darse de la Confluence');
}

export function batirConfluence(ctx, data, presents, niveauEau) {
  const scale = data.scale ?? 0.5;
  if (presents.has('musee')) musee(ctx, scale, materiaux(ctx));
  if (presents.has('vert') || presents.has('orange')) {
    const texture = textureResille();
    if (presents.has('orange')) cube(ctx, scale, texture, false);
    if (presents.has('vert')) cube(ctx, scale, texture, true);
  }
  darse(ctx, scale, niveauEau);
}
