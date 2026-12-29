import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';

// ENSEIGNES EN DRAPEAU (15/12/2026, vues du trottoir) : avant, une boîte de
// couleur unie au bout d'une barre. Maintenant :
//  - potence de fer (platine, barre, jambe de force, deux crochets) ;
//  - CROIX VERTE des pharmacies (quadrillage de LED, pulse la nuit) ;
//  - CAROTTE rouge des tabacs (losange, « TABAC » vertical) ;
//  - plaque ronde à pictogramme pour les autres commerces (baguette et épi,
//    livre ouvert, cochon du bouchon, fleur, tasse fumante, ciseaux).
// Un atlas canvas (32 cases, index = rang dans SHOPS, commerces.js RANGS), lu dans le bon sens
// des deux côtés ; la nuit, l'image s'allume. 4 InstancedMesh.

const CELL = 128, COLS = 8, ROWS = 4;
const Y0 = 3.45; // centre de l'enseigne au-dessus du pied du mur

export function paintAtlas() {
  const c = document.createElement('canvas');
  c.width = CELL * COLS; c.height = CELL * ROWS;
  const g = c.getContext('2d');
  const cell = (i, fn) => {
    g.save();
    g.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL);
    g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip();
    fn(g);
    g.restore();
  };
  const disc = (bg, ring) => {
    g.fillStyle = ring; g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = bg;
    g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ring; g.lineWidth = 3;
    g.beginPath(); g.arc(64, 64, 51, 0, Math.PI * 2); g.stroke();
  };
  const label = (t, y, col, size = 15) => {
    g.fillStyle = col; g.font = `bold ${size}px Georgia, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, 64, y);
  };
  // 0 boulangerie : baguette et épi de blé
  cell(0, () => {
    disc('#f3e6c8', '#5a3a22');
    g.save(); g.translate(64, 58); g.rotate(-0.5);
    g.fillStyle = '#c98b3a';
    g.beginPath(); g.ellipse(0, 0, 40, 9, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8a5524'; g.lineWidth = 2.5;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * 13 - 5, -5); g.lineTo(k * 13 + 5, 4); g.stroke(); }
    g.restore();
    g.fillStyle = '#d9a35a';
    for (let k = 0; k < 6; k++) {
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(64 + s * 6, 34 + k * 7, 4, 7, s * 0.5, 0, Math.PI * 2); g.fill(); }
    }
    label('PAIN', 96, '#5a3a22', 17);
  });
  // 1 pharmacie : croix verte, quadrillage de diodes
  cell(1, () => {
    g.fillStyle = '#e9f2ea'; g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#1fb85a';
    g.fillRect(43, 8, 42, 112); g.fillRect(8, 43, 112, 42);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let x = 12; x < 120; x += 8) for (let y = 12; y < 120; y += 8) {
      if ((x > 43 && x < 85) || (y > 43 && y < 85)) { g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
    }
  });
  // 2 tabac : carotte rouge, lettres verticales
  cell(2, () => {
    g.fillStyle = '#d8332b'; g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, CELL, 6); g.fillRect(0, CELL - 6, CELL, 6);
    g.fillStyle = '#ffffff'; g.font = 'bold 17px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    'TABAC'.split('').forEach((ch, k) => g.fillText(ch, 64, 30 + k * 17));
  });
  // 3 librairie : livre ouvert
  cell(3, () => {
    disc('#2c3b2c', '#c9a548');
    g.fillStyle = '#e8dcb8';
    g.beginPath(); g.moveTo(64, 50); g.quadraticCurveTo(44, 40, 26, 46); g.lineTo(26, 80); g.quadraticCurveTo(44, 74, 64, 84); g.fill();
    g.beginPath(); g.moveTo(64, 50); g.quadraticCurveTo(84, 40, 102, 46); g.lineTo(102, 80); g.quadraticCurveTo(84, 74, 64, 84); g.fill();
    g.strokeStyle = '#7a6a48'; g.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.moveTo(32, 54 + k * 6); g.lineTo(58, 57 + k * 6); g.stroke();
      g.beginPath(); g.moveTo(70, 57 + k * 6); g.lineTo(96, 54 + k * 6); g.stroke();
    }
    label('LIVRES', 100, '#e8dcb8', 13);
  });
  // 4 bouchon : cochon rose (le bouchon lyonnais, c'est la cochonnaille)
  cell(4, () => {
    disc('#5c1d1d', '#f0d9a0');
    g.fillStyle = '#f0a8b4';
    g.beginPath(); g.ellipse(60, 62, 30, 20, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(90, 56, 12, 11, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(40, 74, 7, 14); g.fillRect(70, 74, 7, 14);
    g.fillStyle = '#e0889a';
    g.beginPath(); g.ellipse(100, 58, 5, 6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(86, 46); g.lineTo(92, 38); g.lineTo(95, 48); g.fill();
    g.strokeStyle = '#e0889a'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(28, 56, 5, 0, Math.PI * 1.6); g.stroke();
    g.fillStyle = '#3a2020'; g.beginPath(); g.arc(91, 53, 1.8, 0, Math.PI * 2); g.fill();
    label('BOUCHON', 102, '#f0d9a0', 13);
  });
  // 5 fleuriste : fleur
  cell(5, () => {
    disc('#f7eef2', '#3f5a3a');
    g.strokeStyle = '#5aa05a'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(64, 62); g.quadraticCurveTo(60, 86, 64, 104); g.stroke();
    g.fillStyle = '#5aa05a'; g.beginPath(); g.ellipse(52, 90, 10, 4, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e04b7a';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      g.beginPath(); g.ellipse(64 + Math.cos(a) * 15, 48 + Math.sin(a) * 15, 11, 7, a, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f2c94c'; g.beginPath(); g.arc(64, 48, 8, 0, Math.PI * 2); g.fill();
  });
  // 6 café : tasse fumante
  cell(6, () => {
    disc('#1f3242', '#f2cf72');
    g.fillStyle = '#efe5d1';
    g.beginPath(); g.moveTo(38, 54); g.lineTo(84, 54); g.lineTo(78, 86); g.lineTo(44, 86); g.fill();
    g.strokeStyle = '#efe5d1'; g.lineWidth = 5;
    g.beginPath(); g.arc(86, 66, 8, -1.3, 1.3); g.stroke();
    g.fillRect(32, 88, 58, 4);
    g.strokeStyle = 'rgba(239,229,209,0.8)'; g.lineWidth = 2.5;
    for (const x of [52, 64, 74]) { g.beginPath(); g.moveTo(x, 48); g.bezierCurveTo(x - 6, 40, x + 6, 34, x, 24); g.stroke(); }
    label('CAFÉ', 106, '#f2cf72', 13);
  });
  // 7 mode : ciseaux
  cell(7, () => {
    disc('#141414', '#e9e4dc');
    g.strokeStyle = '#e9e4dc'; g.lineWidth = 4;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(64, 60); g.lineTo(64 + s * 26, 28); g.stroke();
      g.beginPath(); g.arc(64 - s * 16, 82, 9, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(64, 60); g.lineTo(64 - s * 12, 74); g.stroke();
    }
    label('MODE', 106, '#e9e4dc', 12);
  });
  // 8 à 31 (28/12/2026) : le symbole du métier et son nom
  [['👔', 'TAILLEUR', '#e6e0d2', '#1d2a3a'], ['👞', 'CHAUSSEUR', '#efe3cf', '#4a2f22'], ['💍', 'BIJOUX', '#10231f', '#e3c777'], ['👓', 'OPTIQUE', '#eef3f6', '#1c5f86'],
    ['💈', 'COIFFEUR', '#f3e6ec', '#8f4d6b'], ['🌸', 'PARFUMS', '#f3eaf4', '#7a5486'], ['🛋️', 'MAISON', '#f2eee0', '#51604f'], ['🎨', 'GALERIE', '#ffffff', '#2a2a2a'],
    ['🍫', 'CHOCOLAT', '#f0dfc6', '#3a1f16'], ['🍷', 'VINS', '#efe2c8', '#4a1424'], ['🍎', 'ÉPICERIE', '#f4f0dc', '#2f6b3a'], ['🪙', 'BANQUE', '#e6ebf0', '#1c3a5c'],
    ['🛎️', 'HÔTEL', '#f2e6c8', '#6b1f2a'], ['🎸', 'MUSIQUE', '#f0e4cc', '#20242c'], ['💿', 'DISQUES', '#2a1f4a', '#8af0e0'], ['🔪', 'COUTEAUX', '#e4e4de', '#262a2c'],
    ['🍔', 'WAGDO', '#f7d766', '#8f1f22'], ['🥪', 'SNACK', '#fdf0d4', '#c0531f'], ['🍕', 'PIZZA', '#f6efe0', '#1f5a38'], ['🍜', 'CANTINE', '#fbe8c0', '#7a1f1f'],
    ['🧸', 'JOUETS', '#fff3d6', '#d8443c'], ['🚲', 'SPORT', '#eaf4f4', '#14505a'], ['📋', 'AGENCE', '#eceff1', '#4a5560'], ['🍺', 'BAR', '#16302a', '#f2cf72'],
  ].forEach(([e, t, fond, encre], k) => cell(8 + k, () => { disc(fond, encre); g.font = '46px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = encre; g.fillText(e, 64, 56); label(t, 95, encre, t.length > 8 ? 11 : 13); }));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Plaque d'épaisseur 2·t dont le contour (dz, y) est donné : deux faces
// lisibles dans le bon sens + tranche ; uv = position dans la case / R.
// Repère : x le long du mur (faces lisibles), y vers le haut, z vers la rue.
function slab(outline, t, R) {
  const pos = [], nor = [], uv = [];
  const pts = outline.map(([z, y]) => new THREE.Vector2(z, y));
  const tris = THREE.ShapeUtils.triangulateShape(pts, []);
  for (const s of [1, -1]) {
    for (const tri of tris) {
      let P = tri.map((k) => pts[k]);
      // vue depuis +x, la droite est −z : u croît vers −z (et l'inverse à −x)
      const area = (P[1].x - P[0].x) * (P[2].y - P[0].y) - (P[1].y - P[0].y) * (P[2].x - P[0].x);
      if ((area > 0) === (s > 0)) P = [P[0], P[2], P[1]];
      for (const p of P) {
        pos.push(s * t, p.y, p.x);
        nor.push(s, 0, 0);
        uv.push(0.5 - (s * p.x) / (2 * R), 0.5 + p.y / (2 * R));
      }
    }
  }
  // tranche (teinte du bord de la case)
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const nz = b.y - a.y, ny = -(b.x - a.x), l = Math.hypot(nz, ny) || 1;
    const q = [[t, a], [-t, a], [-t, b], [t, a], [-t, b], [t, b]];
    for (const [x, p] of q) { pos.push(x, p.y, p.x); nor.push(0, ny / l, nz / l); uv.push(0.02, 0.02); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function signGeometries() {
  const ZC = 0.62;
  const disc = [];
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; disc.push([ZC + Math.cos(a) * 0.36, Math.sin(a) * 0.36]); }
  const a = 0.125, b = 0.38;
  const cross = [[a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a], [-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a]]
    .map(([z, y]) => [ZC + z, y]);
  const carotte = [[ZC, 0.48], [ZC - 0.17, 0.04], [ZC - 0.14, -0.38], [ZC, -0.56], [ZC + 0.14, -0.38], [ZC + 0.17, 0.04]];
  // la case est centrée sur (ZC, 0) : décalage des uv
  const shift = (g, R) => {
    const p = g.attributes.position, u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) {
      if (u.getX(i) === 0.02 && u.getY(i) === 0.02) continue;
      const s = Math.sign(p.getX(i));
      u.setX(i, 0.5 - (s * (p.getZ(i) - ZC)) / (2 * R));
    }
    return g;
  };
  return {
    plaque: shift(slab(disc, 0.03, 0.36), 0.36),
    croix: shift(slab(cross, 0.05, 0.38), 0.38),
    carotte: shift(slab(carotte, 0.06, 0.56), 0.56),
  };
}

// potence : platine, barre, jambe de force, deux crochets (x le long du mur)
function potenceGeometry() {
  const parts = [];
  const box = (sx, sy, sz, x, y, z, rx = 0) => {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (rx) g.rotateX(rx);
    parts.push(g.translate(x, y, z).toNonIndexed());
  };
  box(0.05, 0.5, 0.03, 0, 0.3, 0.015);                    // platine
  box(0.035, 0.035, 0.98, 0, 0.5, 0.49);                  // barre
  const L = Math.hypot(0.55, 0.34);
  box(0.025, 0.025, L, 0, 0.33, 0.28, -Math.atan2(0.34, 0.55)); // jambe de force
  box(0.012, 0.16, 0.012, 0, 0.41, 0.48);                 // crochets
  box(0.012, 0.16, 0.012, 0, 0.41, 0.76);
  // volute au bout
  const t = new THREE.TorusGeometry(0.05, 0.012, 3, 6, Math.PI * 1.5);
  t.rotateY(Math.PI / 2);
  parts.push(t.translate(0, 0.45, 0.97).toNonIndexed());
  parts.forEach((g) => g.deleteAttribute('uv'));
  return mergeGeometries(parts);
}

export function buildEnseignes(ctx, flags, nightU) {
  if (!flags.length) return;
  const atlas = paintAtlas();
  const time = { value: 0 };
  ctx.updatables.push((dt) => { time.value = (time.value + dt) % 1000; });
  const mat = new THREE.MeshLambertMaterial({ map: atlas });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.signNight = nightU;
    sh.uniforms.signTime = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCell;')
      .replace('#include <color_vertex>', `#include <color_vertex>
// case de l'atlas dans la couleur d'instance (lodInstances la déplace avec
// la matrice ; un attribut à part resterait dans l'ancien ordre)
vCell = floor(instanceColor.r * 32.0 + 0.5);
vColor = vec3(1.0);
vMapUv = vec2((mod(vCell, ${COLS}.0) + clamp(uv.x, 0.01, 0.99)) / ${COLS}.0, 1.0 - (floor(vCell / ${COLS}.0) + 1.0 - clamp(uv.y, 0.01, 0.99)) / ${ROWS}.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float signNight;\nuniform float signTime;\nvarying float vCell;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // la nuit, l'image s'allume ; la croix de pharmacie pulse
  // (couleur au carré : la lueur garde sa teinte au lieu de virer au blanc)
  float k = signNight * 1.8;
  if (abs(vCell - 1.0) < 0.5) k *= 0.7 + 0.4 * sin(signTime * 2.6);
  totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * k;
}`);
  };
  mat.customProgramCacheKey = () => 'enseignes-v4';
  const geos = signGeometries();
  const groups = { plaque: [], croix: [], carotte: [] };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  const UP = new THREE.Vector3(0, 1, 0);
  const place = [];
  flags.forEach((s, i) => {
    const kind = s.shop === 1 ? 'croix' : s.shop === 2 ? 'carotte' : 'plaque';
    // vers un bout de la devanture (côté tiré par hachage), pas au milieu
    const ax = -s.nz, az = s.nx;
    const off = s.w > 1.6 ? (((i * 2654435761) >>> 0) % 2 ? 1 : -1) * Math.min(1.6, s.w / 2 - 0.45) : 0;
    const x = s.x + ax * off, z = s.z + az * off;
    q.setFromAxisAngle(UP, Math.atan2(s.nx, s.nz));
    m.compose(v.set(x, s.y + Y0, z), q, sc);
    place.push(m.clone());
    groups[kind].push([m.clone(), s.shop]);
  });
  for (const [kind, list] of Object.entries(groups)) {
    if (!list.length) continue;
    const geo = geos[kind];
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const c = new THREE.Color();
    list.forEach(([mm, shop], j) => { im.setMatrixAt(j, mm); im.setColorAt(j, c.setRGB(shop / 32, 0, 0, THREE.LinearSRGBColorSpace)); });
    im.name = 'enseignes-' + kind;
    im.castShadow = true;
    ctx.scene.add(im);
    // croix et carottes se repèrent de loin la nuit ; les plaques moins
    lodInstances(im, { maxD: kind === 'plaque' ? 250 : 500 });
  }
  const pot = new THREE.InstancedMesh(potenceGeometry(), new THREE.MeshLambertMaterial({ color: 0x1d2024 }), place.length);
  place.forEach((mm, j) => pot.setMatrixAt(j, mm));
  pot.name = 'enseignes-potences';
  ctx.scene.add(pot);
  lodInstances(pot, { maxD: 120 });
  ctx.enseignes = { plaques: groups.plaque.length, croix: groups.croix.length, carottes: groups.carotte.length };
}
