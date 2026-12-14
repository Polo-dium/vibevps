import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flattenColored, makeGlowSprite } from './utils.js';
import { detail } from '../render/detail.js';
import { makeRand } from './layout.js';
import { buildWeaponModel } from '../player/weaponModels.js';
import { WEAPONS } from '../player/weapon.js';
import { ARENA, FOB, fobXZ } from '../../../shared/arena-layout.js';

// POSTES DE COMBAT AVANCÉS DE L'ARÈNE — un par camp, adossé à la façade
// derrière sa base (plan : FOB dans shared/arena-layout.js, collisions dans
// `arenaBoxes()`). Style « base avancée » : bastions HESCO en toile de jute
// et grillage, filet de camouflage, plancher de palettes, MUR D'ARMES (les
// vrais modèles de l'arsenal accrochés au panneau, nom au pochoir dessous),
// table de commandement (console de match), établi de l'armurier (classe),
// TOUR DE GUET à échelle avec le Kar98k doré, et MORTIER dans son nid de
// sacs de sable (tir sur la carte, arbitré par le serveur : `mortar`).
//
// Budget : décor uni cuit en couleurs de sommets (1 draw call), bastions,
// filet, panneaux et sacs de sable texturés (1 chacun, les deux camps
// fusionnés), armes du mur fusionnées par matériau. Le camp est décrit pour
// l'OUEST ; l'est est le même groupe tourné d'un demi-tour autour du Roi.

const OX = ARENA.OFFSET;
export const RACK_IDS = ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'akimbo', 'kar98k', 'kar98ks', 'sniper', 'epee', 'dagues', 'lance', 'marteau'];
const TEAM_NAMES = ['GNAFRON', 'GUIGNOL'];
const TEAM_HEX = [0xd8402f, 0x2f76f0];

// --- Textures procédurales -------------------------------------------------------
function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const noise = (g, w, h, n, a, colors) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    g.globalAlpha = a * Math.random();
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  g.globalAlpha = 1;
};
// Bastion HESCO : toile beige tendue dans un grillage soudé, un module par
// tuile (1,05 m), coutures et taches de terre
function hescoTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#b9a67c'); grad.addColorStop(1, '#94815c');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    noise(g, w, h, 2600, 0.35, ['#6d5d40', '#cbb98e', '#806e4c']);
    // la toile bombe entre les fils : ombres douces en losange
    g.strokeStyle = 'rgba(60,50,32,0.55)'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = 'rgba(205,210,205,0.75)'; g.lineWidth = 1.5;
    for (let x = 1; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 1; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // montants d'angle du module
    g.fillStyle = 'rgba(70,72,70,0.9)'; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
    // coulures de boue en bas
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(70,55,35,${0.15 + Math.random() * 0.25})`;
      const x = Math.random() * w, ww = 10 + Math.random() * 40;
      g.fillRect(x, h - 20 - Math.random() * 60, ww, 90);
    }
  }, { repeat: true });
}
// Filet de camouflage : taches vertes/brunes, trous transparents (alphaTest)
function netTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cols = ['#3d4a2a', '#5a6437', '#4a3c26', '#2b3320', '#6b6a44'];
    for (let i = 0; i < 160; i++) {
      g.fillStyle = cols[i % cols.length];
      g.beginPath();
      const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 22;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2, rr = r * (0.6 + Math.random() * 0.6);
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.fill();
    }
    // trous du filet
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 140; i++) {
      g.beginPath();
      g.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }, { repeat: true });
}
// Toile de jute des sacs de sable
function burlapTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#a08c63'; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.35;
    for (let y = 0; y < h; y += 3) { g.fillStyle = y % 6 ? '#7d6b48' : '#bba77b'; g.fillRect(0, y, w, 1.5); }
    for (let x = 0; x < w; x += 3) { g.fillStyle = x % 6 ? '#8a7752' : '#c2b083'; g.fillRect(x, 0, 1.5, h); }
    g.globalAlpha = 1;
    noise(g, w, h, 600, 0.4, ['#5f5034', '#c9b88d']);
  }, { repeat: true });
}
// Panneau du mur d'armes : contreplaqué perforé, en-tête et noms au pochoir
// Panneau du mur d'armes : fond (bois perforé, en-tête) peint une fois, puis
// les ÉTIQUETTES repeintes par-dessus quand la progression change — sous
// chaque arme, son nom et les éliminations qui restent avant l'OR (le joueur
// revient ensuite le chercher au mur : voir fobUi.js).
// (le plan est tourné face à +x : la gauche de l'image est côté z1 — les
// armes sont rangées dans le même sens, de z1 vers z0)
export const RACK_ROWS = [1.78, 0.74]; // hauteur des deux rangées d'armes (m)
const RACK_LABEL_Y = [292, 482];      // centre des étiquettes (px, image de 512)
function rackBoard(ids) {
  const w = 2048, h = 512;
  const base = document.createElement('canvas');
  base.width = w; base.height = h;
  {
    const g = base.getContext('2d');
    g.fillStyle = '#7a6748'; g.fillRect(0, 0, w, h);
    noise(g, w, h, 9000, 0.25, ['#5d4d34', '#93805c']);
    // veines du bois
    g.strokeStyle = 'rgba(70,55,35,0.25)'; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      const y = Math.random() * h;
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 6);
      g.stroke();
    }
    // perforations
    g.fillStyle = 'rgba(25,20,14,0.75)';
    for (let y = 70; y < h; y += 26) for (let x = 14; x < w; x += 26) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
    // bandeau d'en-tête
    g.fillStyle = '#2f3524'; g.fillRect(0, 0, w, 60);
    g.fillStyle = '#e2c25a'; g.fillRect(0, 56, w, 4);
    g.font = '900 36px "Courier New", monospace';
    g.fillStyle = '#e8e2c8'; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText('★  ARMURERIE DU POSTE AVANCÉ — ÉLIMINE AVEC UNE ARME POUR LA PASSER EN OR  ★', w / 2, 30);
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let last = '';
  // progress(id) → { n, need, claimed } (ou null : étiquette seule)
  function draw(progress) {
    const info = ids.map((id) => progress?.(id) ?? null);
    const key = JSON.stringify(info);
    if (key === last) return;
    last = key;
    g.drawImage(base, 0, 0);
    g.textBaseline = 'middle'; g.textAlign = 'center';
    ids.forEach((id, i) => {
      const col = i % 7, row = Math.floor(i / 7);
      const x = ((col + 0.5) / 7) * w, y = RACK_LABEL_Y[row];
      const p = info[i];
      const nom = (WEAPONS[id]?.nom ?? id).toUpperCase().slice(0, 18);
      const gold = p && (p.claimed || p.n >= p.need);
      // plaque : nom + ligne de progression vers l'or
      g.fillStyle = gold ? 'rgba(58,40,6,0.92)' : 'rgba(20,18,12,0.88)';
      g.fillRect(x - 128, y - 26, 256, 52);
      if (gold) { g.strokeStyle = '#ffcf5a'; g.lineWidth = 3; g.strokeRect(x - 127, y - 25, 254, 50); }
      g.font = '900 23px "Courier New", monospace';
      g.fillStyle = gold ? '#ffd76a' : '#f0e6c0';
      g.fillText(nom, x, y - 11);
      if (!p) return;
      g.font = '900 17px "Courier New", monospace';
      if (p.claimed) {
        g.fillStyle = '#ffd76a';
        g.fillText('★ EN OR ★', x, y + 13);
      } else if (p.n >= p.need) {
        g.fillStyle = '#fff1a8';
        g.fillText('★ OR PRÊT — VISE + E', x, y + 13);
      } else {
        // jauge + reste à faire
        const left = p.need - p.n;
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x - 110, y + 5, 220, 16);
        g.fillStyle = '#c9952e'; g.fillRect(x - 110, y + 5, 220 * Math.min(1, p.n / p.need), 16);
        g.fillStyle = '#fff4d0';
        g.fillText(`OR : encore ${left} élim.`, x, y + 13);
      }
    });
    tex.needsUpdate = true;
  }
  draw(null);
  return { tex, draw };
}
// Écran de terminal (laptop durci) : texte vert sur fond sombre
function screenTexture(title, lines) {
  return canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = '#04120c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#39f2a6'; g.font = '900 22px "Courier New", monospace';
    g.fillText(title, 12, 30);
    g.fillRect(12, 38, w - 24, 2);
    g.font = '16px "Courier New", monospace'; g.fillStyle = '#7dffc8';
    lines.forEach((l, i) => g.fillText(l, 12, 64 + i * 22));
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, y, w, 1); }
  });
}
function signTexture(team) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#1d2216'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e2c25a'; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = team ? '#4f8dff' : '#ff5a4d';
    g.font = '900 30px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`POSTE AVANCÉ ${TEAM_NAMES[team]}`, w / 2, 46);
    g.fillStyle = '#e8e2c8'; g.font = '700 20px "Courier New", monospace';
    g.fillText('CLASSE · ARMURIER · MORTIER · TOUR', w / 2, 90);
  });
}

let _poolTex = null;
function poolTex() {
  if (_poolTex) return _poolTex;
  _poolTex = canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.4)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  }, { srgb: false });
  return _poolTex;
}

// Boîte dont les UV suivent les mètres (texture répétée sans étirement)
function meterBox(w, h, d, tile = 1.05) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const su = ax > 0.5 ? d : w, sv = ay > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * su / tile, uv.getY(i) * sv / tile);
  }
  return g;
}
// Sac de sable : ellipsoïde aplati, un peu cabossé (géométrie partagée)
function sandbagGeometry() {
  const g = new THREE.SphereGeometry(0.5, 12, 7);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // fond et dessus aplatis, coins pincés
    y = Math.sign(y) * Math.pow(Math.abs(y) * 2, 0.6) / 2;
    x *= 1 + 0.08 * Math.sin(z * 9);
    p.setXYZ(i, x * 0.62, y * 0.2, z * 0.34);
  }
  g.computeVertexNormals();
  return g;
}

// Fusionne les maillages d'un ou plusieurs groupes PAR MATÉRIAU (repère
// monde) — pour les armes du mur : quelques draw calls pour quatorze armes
export function bakeByMaterial(roots) {
  const byMat = new Map();
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      g.applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(g);
    });
  }
  const out = [];
  for (const [mat, geos] of byMat) {
    // mêmes attributs partout (uv / couleur manquants complétés)
    const needUv = geos.some((g) => g.attributes.uv), needCol = geos.some((g) => g.attributes.color);
    for (const g of geos) {
      const n = g.attributes.position.count;
      if (needUv && !g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
      if (needCol && !g.attributes.color) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      if (!needUv && g.attributes.uv) g.deleteAttribute('uv');
      if (!needCol && g.attributes.color) g.deleteAttribute('color');
    }
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos);
    if (merged) out.push(new THREE.Mesh(merged, mat));
  }
  return out;
}

// --- Construction (appelée par buildBellecourArena) ------------------------------
export function buildFobs(ctx, group) {
  const F = FOB;
  const lamCache = new Map();
  const lam = (color) => {
    if (!lamCache.has(color)) lamCache.set(color, new THREE.MeshLambertMaterial({ color }));
    return lamCache.get(color);
  };
  const hescoMat = new THREE.MeshLambertMaterial({ map: hescoTexture() });
  const netMat = new THREE.MeshLambertMaterial({ map: netTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
  const bagMat = new THREE.MeshLambertMaterial({ map: burlapTexture() });
  const bagGeo = sandbagGeometry();
  const bags = []; // matrices des sacs (repère monde)
  const hescoGeos = [], netGeos = [];
  const roots = [], weaponRoots = [];
  const rack = rackBoard(RACK_IDS); // panneau partagé par les deux camps
  const handles = { tubes: [], kars: [], screens: [], alarm: [{ mats: [], glows: [], k: 0, goal: 0 }, { mats: [], glows: [], k: 0, goal: 0 }] };
  const NEON = new THREE.Color(0.3, 2.2, 2.4), ALARM = new THREE.Color(2.8, 0.22, 0.16);
  const rand = makeRand(6969);
  const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

  for (const team of [0, 1]) {
    // repère du camp : le groupe ouest, ou le même tourné d'un demi-tour
    // (détaché pendant la construction : ses matrices « monde » sont alors
    // celles du repère de l'arène, comme le groupe `group` posé à OFFSET)
    const root = new THREE.Group();
    root.rotation.y = team ? Math.PI : 0;
    root.updateMatrixWorld(true);
    roots.push(root);
    const put = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz);
      root.add(mesh);
      return mesh;
    };
    const box = (w, h, d, color, x, y, z, ry = 0, rx = 0, rz = 0) => put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam(color)), x, y, z, rx, ry, rz);
    const cyl = (r0, r1, h, color, x, y, z, rx = 0, ry = 0, rz = 0, seg = 10) => put(new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), lam(color)), x, y, z, rx, ry, rz);
    // texturés : géométrie mise en place dans le repère monde, fusion plus bas
    const toWorld = (geo, x, y, z, ry = 0) => {
      geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
      geo.applyMatrix4(root.matrixWorld);
      return geo;
    };
    const hesco = (x0, x1, z0, z1) => {
      // bastions empilés sur 2 rangs (hauteur 2,2 m), léger décalage du rang du haut
      const w = x1 - x0, d = z1 - z0;
      for (const [y, ins] of [[0.55, 0], [1.65, 0.04]]) {
        hescoGeos.push(toWorld(meterBox(w - ins, 1.1, d - ins), (x0 + x1) / 2, y, (z0 + z1) / 2));
      }
    };
    const bag = (x, y, z, ry, s = 1) => {
      _p.set(x, y, z).applyMatrix4(root.matrixWorld);
      _q.setFromEuler(_e.set(0, ry + (team ? Math.PI : 0) + (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.06));
      _s.set(s, s, s);
      bags.push(new THREE.Matrix4().compose(_p.clone(), _q.clone(), _s.clone()));
    };
    // rangées de sacs le long d'un segment, sur n niveaux (appareillage décalé)
    const bagRow = (ax, az, bx, bz, levels, y0 = 0) => {
      const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax);
      const n = Math.max(1, Math.round(len / 0.6));
      for (let l = 0; l < levels; l++) {
        for (let i = 0; i < n + (l % 2 ? -1 : 0); i++) {
          const t = (i + 0.5 + (l % 2 ? 0.5 : 0)) / n;
          bag(ax + (bx - ax) * t, y0 + 0.1 + l * 0.19, az + (bz - az) * t, ry);
        }
      }
    };

    // --- Enceinte -----------------------------------------------------------
    hesco(F.x0, F.x1, F.z0, F.z0 + F.wallT);
    hesco(F.x0, F.x1, F.z1 - F.wallT, F.z1);
    hesco(F.x1 - F.wallT, F.x1, F.z0 + F.wallT, -F.door);
    hesco(F.x1 - F.wallT, F.x1, F.door, F.z1 - F.wallT);
    // sacs de sable couronnant les bastions de façade
    bagRow(F.x1 - 0.5, F.z0 + 1, F.x1 - 0.5, -F.door, 1, 2.2);
    bagRow(F.x1 - 0.5, F.door, F.x1 - 0.5, F.z1 - 1, 1, 2.2);
    // plancher de palettes et caillebotis
    // (dessus à 11 cm : il couvre les flaques de néon du trottoir, posées à 8 cm)
    box(F.x1 - F.x0 - 1, 0.11, F.z1 - F.z0 - 2, 0x5b4d36, (F.x0 + F.x1) / 2 - 0.5, 0.055, 0);
    for (let z = -5.5; z <= 5.5; z += 1.2) box(F.x1 - F.x0 - 1.2, 0.02, 0.12, 0x3e3426, (F.x0 + F.x1) / 2 - 0.5, 0.12, z);
    // filet de camouflage tendu sur perches
    const nx0 = F.x0 + 0.3, nx1 = F.x1 - 1.6, nz0 = F.z0 + 0.6, nz1 = F.z1 - 0.6;
    for (const [x, z] of [[nx0, nz0], [nx0, nz1], [nx1, nz0], [nx1, nz1], [nx1, 0]]) cyl(0.05, 0.06, 3.3, 0x4a4436, x, 1.65, z);
    {
      const ng = new THREE.PlaneGeometry(nx1 - nx0 + 1.2, nz1 - nz0 + 1.2, 10, 10);
      ng.rotateX(-Math.PI / 2);
      const p = ng.attributes.position, uv = ng.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        // il pend entre les perches
        const sag = 0.35 * Math.sin(((x / (nx1 - nx0 + 1.2)) + 0.5) * Math.PI) * Math.sin(((z / (nz1 - nz0 + 1.2)) + 0.5) * Math.PI);
        p.setY(i, -sag + 0.08 * Math.sin(x * 3.1 + z * 2.3));
        uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 6);
      }
      ng.computeVertexNormals();
      netGeos.push(toWorld(ng, (nx0 + nx1) / 2, 3.3, 0));
    }

    // --- Mur d'armes -------------------------------------------------------
    const R = F.rack, rw = R.z1 - R.z0;
    box(0.12, 2.9, rw + 0.3, 0x3a2f22, R.x - 0.14, 1.45, 0); // cadre
    for (const z of [R.z0 - 0.1, R.z1 + 0.1]) box(0.16, 3.0, 0.16, 0x2b2419, R.x - 0.05, 1.5, z);
    {
      const rt = rack.tex;
      // (éclairé par les projecteurs d'atelier : émissif tiré de sa propre texture)
      const board = new THREE.Mesh(new THREE.PlaneGeometry(rw, 2.7), new THREE.MeshLambertMaterial({ map: rt, emissive: 0xffe6c0, emissiveMap: rt, emissiveIntensity: 0.45 }));
      put(board, R.x - 0.07, 1.45, 0, 0, Math.PI / 2, 0); // (plan tourné : face vers +x)
      board.userData.noShadow = true;
      // projecteurs d'atelier au-dessus du panneau
      for (const z of [-3.5, 0, 3.5]) {
        box(0.35, 0.12, 0.5, 0x22262a, R.x + 0.35, 3.0, z);
        const gl = makeGlowSprite(0xfff1c8, 1.1, 0.55);
        put(gl, R.x + 0.4, 2.9, z);
      }
      // flaque de lumière chaude au pied du mur (disque additif, pas de vraie lumière)
      const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshBasicMaterial({
        map: poolTex(), color: 0xffc98a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      put(pool, R.x + 2.4, 0.135, 0, -Math.PI / 2, 0, 0);
      pool.userData.noShadow = true;
    }
    // les armes elles-mêmes (vrais modèles), accrochées de profil
    if (detail.level !== 'bas') {
      const wroot = new THREE.Group();
      root.add(wroot);
      RACK_IDS.forEach((id, i) => {
        const col = i % 7, row = Math.floor(i / 7);
        const m = buildWeaponModel(id);
        const bb = new THREE.Box3().setFromObject(m);
        const size = bb.getSize(new THREE.Vector3());
        const k = Math.min(1.25 / Math.max(0.01, size.z), 0.62 / Math.max(0.01, size.y), 1.4);
        m.scale.setScalar(k);
        const c = bb.getCenter(new THREE.Vector3()).multiplyScalar(k);
        // MÊME SENS que les étiquettes : le panneau regarde +x, sa gauche est
        // côté z1 (l'arme n°0 était à l'autre bout : noms et armes inversés)
        const z = R.z1 - (col + 0.5) * (rw / 7);
        // (panneau : rangée du haut au-dessus du milieu, celle du bas en dessous)
        const y = RACK_ROWS[row];
        m.position.set(R.x + 0.02 + size.x * k / 2 - c.x, y - c.y, z - c.z);
        wroot.add(m);
        // patère sous chaque arme
        box(0.12, 0.05, 0.05, 0x1d1f22, R.x + 0.04, y - size.y * k / 2 - 0.02, z - 0.25);
        box(0.12, 0.05, 0.05, 0x1d1f22, R.x + 0.04, y - size.y * k / 2 - 0.02, z + 0.25);
      });
      weaponRoots.push(wroot);
    }

    // --- Table de commandement (console de match) --------------------------------
    const T = F.table;
    box(0.9, 0.06, 1.8, 0x55583e, T.x, 0.78, T.z);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(0.05, 0.76, 0.05, 0x2c2e2a, T.x + sx * 0.38, 0.38, T.z + sz * 0.82);
    // ordinateur durci : coque, clavier, écran allumé
    box(0.42, 0.04, 0.55, 0x232526, T.x, 0.83, T.z - 0.2);
    box(0.04, 0.34, 0.55, 0x232526, T.x - 0.2, 1.0, T.z - 0.2, 0, 0, -0.25);
    {
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.3), new THREE.MeshBasicMaterial({ map: screenTexture('CONSOLE DE MATCH', ['> mode, bots, difficulté', '> E pour ouvrir', `> camp ${TEAM_NAMES[team]}`]), toneMapped: false }));
      put(scr, T.x - 0.175, 1.0, T.z - 0.2, 0, Math.PI / 2, 0);
      scr.rotateX(-0.25);
      scr.userData.noShadow = true;
      put(makeGlowSprite(0x39f2a6, 0.9, 0.35), T.x - 0.1, 1.0, T.z - 0.2);
    }
    // radio de campagne + carte dépliée
    box(0.3, 0.22, 0.4, 0x3d4430, T.x + 0.1, 0.92, T.z + 0.5);
    cyl(0.008, 0.008, 0.6, 0x111111, T.x + 0.2, 1.3, T.z + 0.62);
    box(0.5, 0.005, 0.7, 0xcfc4a0, T.x + 0.12, 0.815, T.z + 0.05, 0.12);

    // --- Établi de l'armurier (classe) -------------------------------------------
    const B = F.bench;
    box(0.9, 0.08, 1.8, 0x6d5434, B.x, 0.78, B.z);
    box(0.85, 0.04, 1.7, 0x4b3a24, B.x, 0.3, B.z);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(0.08, 0.78, 0.08, 0x3e2f1d, B.x + sx * 0.38, 0.39, B.z + sz * 0.8);
    box(0.2, 0.16, 0.14, 0x2d4a5e, B.x + 0.25, 0.9, B.z - 0.65); // étau
    box(0.36, 0.2, 0.6, 0xa33228, B.x - 0.1, 0.92, B.z + 0.45); // caisse à outils
    {
      const tab = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshBasicMaterial({ map: screenTexture('ARMURIER', ['> classe, atout', '> accessoires, camos', '> E pour ouvrir']), toneMapped: false }));
      put(tab, B.x - 0.05, 0.84, B.z - 0.1);
      tab.rotation.set(-Math.PI / 2 + 0.35, 0, 0);
      tab.rotateZ(Math.PI / 2);
      tab.userData.noShadow = true;
    }
    // caisses de munitions vert olive le long du mur nord
    for (let i = 0; i < 4; i++) {
      box(0.7, 0.36, 0.42, 0x4b5530, F.x1 - 2.2 - i * 0.8, 0.18 + (i % 2) * 0.0, F.z0 + 1.35);
      if (i < 2) box(0.7, 0.36, 0.42, 0x56603a, F.x1 - 2.6 - i * 0.8, 0.54, F.z0 + 1.35);
    }
    // groupe électrogène
    box(1.1, 0.75, 0.7, 0x6b7a3a, F.x0 + 1.3, 0.4, F.z1 - 1.6);
    box(0.9, 0.08, 0.5, 0x2a2c2a, F.x0 + 1.3, 0.82, F.z1 - 1.6);
    // drapeau du camp
    cyl(0.04, 0.05, 5.2, 0xb7b9b4, F.x1 - 0.6, 2.6, F.z1 - 0.6);
    {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85, 6, 1), new THREE.MeshLambertMaterial({ color: TEAM_HEX[team], side: THREE.DoubleSide }));
      put(cloth, F.x1 - 0.6, 4.7, F.z1 - 1.32, 0, Math.PI / 2, 0);
      cloth.userData.noShadow = true;
    }
    // enseigne au-dessus de l'entrée
    box(0.12, 0.7, 2.9, 0x1d2216, F.x1 - 0.45, 2.75, 0);
    for (const z of [-1.4, 1.4]) box(0.1, 0.6, 0.1, 0x2b2b2b, F.x1 - 0.45, 2.25, z);
    {
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), new THREE.MeshBasicMaterial({ map: signTexture(team), toneMapped: false }));
      put(sg, F.x1 - 0.38, 2.75, 0, 0, Math.PI / 2, 0);
      sg.userData.noShadow = true;
    }
    // néon cyan le long du haut de l'enceinte (ambiance de l'arène)
    for (const [z0, z1] of [[F.z0 + 1, -F.door], [F.door, F.z1 - 1]]) {
      const tube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, z1 - z0), new THREE.MeshBasicMaterial({ color: NEON.clone(), toneMapped: false }));
      put(tube, F.x1 + 0.03, 2.05, (z0 + z1) / 2);
      tube.userData.noShadow = true;
      handles.alarm[team].mats.push(tube.material);
    }
    // ALERTE (intrus dans le poste : fobUi.js → ctx.arenaFob.setAlarm) :
    // les néons virent au rouge et deux gyrophares s'allument à l'entrée
    for (const z of [-F.door - 0.2, F.door + 0.2]) {
      const gl = makeGlowSprite(0xff2a1a, 3.4, 1);
      put(gl, F.x1 - 0.2, 2.45, z);
      gl.visible = false;
      handles.alarm[team].glows.push(gl);
    }

    // --- Tour de guet --------------------------------------------------------------
    const W = F.tower, h = W.s / 2;
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      box(0.26, W.roof, 0.26, 0x55595c, W.x + sx * h, W.roof / 2, W.z + sz * h);
    }
    // croisillons (treillis) sur les trois faces sans échelle
    const brace = (ax, az, bx, bz) => {
      for (const [y0, y1] of [[0.3, 2.9], [2.9, 5.4], [5.4, 7.7]]) {
        for (const [ya, yb] of [[y0, y1], [y1, y0]]) {
          const len = Math.hypot(bx - ax, yb - ya, bz - az);
          const m = box(0.06, len, 0.06, 0x484c4f, (ax + bx) / 2, (ya + yb) / 2, (az + bz) / 2);
          m.lookAt(new THREE.Vector3(bx, yb, bz).applyMatrix4(root.matrixWorld));
          m.rotateX(Math.PI / 2);
        }
      }
    };
    brace(W.x - h, W.z - h, W.x - h, W.z + h);
    brace(W.x - h, W.z - h, W.x + h, W.z - h);
    brace(W.x - h, W.z + h, W.x + h, W.z + h);
    box(W.s + 0.2, 0.25, W.s + 0.2, 0x6a5a40, W.x, W.h - 0.125, W.z); // plancher
    for (let i = 0; i < 6; i++) box(W.s + 0.1, 0.02, 0.04, 0x4a3e2c, W.x, W.h + 0.005, W.z - h + 0.3 + i * 0.56);
    // garde-corps de sacs de sable (ouvert sur l'échelle)
    const top = W.h;
    bagRow(W.x - h + 0.2, W.z - h + 0.18, W.x + h - 0.2, W.z - h + 0.18, 5, top);
    bagRow(W.x - h + 0.2, W.z + h - 0.18, W.x + h - 0.2, W.z + h - 0.18, 5, top);
    bagRow(W.x - h + 0.18, W.z - h + 0.4, W.x - h + 0.18, W.z + h - 0.4, 5, top);
    bagRow(W.x + h - 0.18, W.z - h + 0.4, W.x + h - 0.18, F.ladder.z - 0.62, 5, top);
    bagRow(W.x + h - 0.18, F.ladder.z + 0.62, W.x + h - 0.18, W.z + h - 0.4, 5, top);
    // toit de tôle et projecteur
    box(W.s + 0.6, 0.12, W.s + 0.6, 0x6e7377, W.x, W.roof + 0.06, W.z, 0, 0.06);
    box(0.4, 0.3, 0.5, 0x23272a, W.x + h, W.roof - 0.25, W.z, 0, 0, -0.2);
    put(makeGlowSprite(0xeaf6ff, 1.6, 0.7), W.x + h + 0.2, W.roof - 0.3, W.z);
    // échelle (face est) : deux montants, barreaux tous les 30 cm
    const L = F.ladder;
    for (const dz of [-0.28, 0.28]) box(0.06, W.h + 1.1, 0.06, 0x8f9498, L.x - 0.3, (W.h + 1.1) / 2, L.z + dz);
    for (let y = 0.3; y < W.h; y += 0.3) box(0.035, 0.035, 0.56, 0xa4a9ad, L.x - 0.3, y, L.z);
    // KAR98K DORÉ sur son chevalet, au centre de la plate-forme
    {
      box(0.1, 0.9, 0.1, 0x3d3226, W.x - 0.4, top + 0.45, W.z);
      box(0.5, 0.06, 0.12, 0x3d3226, W.x - 0.4, top + 0.92, W.z);
      const kar = buildWeaponModel('kar98ks');
      const gold = new THREE.MeshStandardMaterial({ color: 0xffc23a, metalness: 1, roughness: 0.25, emissive: 0x3a2400 });
      const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a1f, metalness: 0.2, roughness: 0.5, emissive: 0x1a0d00 });
      kar.traverse((o) => {
        if (!o.isMesh) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        o.material = m?.transparent ? m : (m?.color && m.color.r > m.color.b * 1.6 ? wood : gold);
      });
      kar.scale.setScalar(0.9);
      put(kar, W.x - 0.4, top + 1.12, W.z, 0, 0, 0);
      const gl = makeGlowSprite(0xffcf5a, 2.4, 0.5);
      put(gl, W.x - 0.4, top + 1.12, W.z);
      handles.kars.push({ kar, gl, base: top + 1.12, team });
    }

    // --- Mortier dans son nid de sacs ------------------------------------------------
    const M = F.mortar;
    // fer à cheval de sacs (ouvert vers la place)
    {
      // sacs espacés de 0,55 m sur l'arc, 3 rangs, centrés à l'ouest
      const ring = M.r + 0.1, step = 0.55 / ring;
      for (let l = 0; l < 3; l++) {
        for (let aa = -Math.PI * 0.78 + (l % 2) * step / 2; aa <= Math.PI * 0.78; aa += step) {
          const ang = aa + Math.PI;
          bag(M.x + Math.cos(ang) * ring, 0.1 + l * 0.19, M.z + Math.sin(ang) * ring, -ang + Math.PI / 2);
        }
      }
    }
    cyl(0.32, 0.36, 0.06, 0x3c4130, M.x, 0.03, M.z); // plaque de base
    const tube = new THREE.Group();
    tube.position.set(M.x, 0.12, M.z);
    root.add(tube);
    {
      const tm = lam(0x3f4a2c);
      const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.25, 12), tm);
      t1.position.y = 0.62;
      const muz = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12), lam(0x2a3020));
      muz.position.y = 1.22;
      const pivot = new THREE.Group();
      pivot.add(t1, muz);
      pivot.rotation.z = -0.55; // incliné vers la place (+x)
      tube.add(pivot);
      tube.userData.pivot = pivot;
      // bipied et collier de pointage
      for (const dz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6), lam(0x2c3122));
        leg.position.set(0.42, 0.38, dz);
        leg.rotation.set(dz > 0 ? 0.32 : -0.32, 0, 0.25);
        tube.add(leg);
      }
      const coll = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.22), lam(0x23281b));
      coll.position.set(0.37, 0.72, 0);
      tube.add(coll);
      handles.tubes.push({ tube: pivot, team, kick: 0 });
    }
    // caisse d'obus ouverte
    box(0.7, 0.3, 0.45, 0x4b5530, M.x - 0.9, 0.15, M.z + 0.75);
    for (let i = 0; i < 4; i++) {
      cyl(0.045, 0.045, 0.42, 0x8f8a5a, M.x - 1.15 + i * 0.16, 0.38, M.z + 0.75, Math.PI / 2, 0, 0, 8);
    }
  }

  // --- Fusion ---------------------------------------------------------------------
  const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  // les armes du mur d'abord (elles quittent leurs groupes)
  if (weaponRoots.length) {
    for (const m of bakeByMaterial(weaponRoots)) {
      // matériaux propres au mur (ceux des armes en main restent intacts),
      // relevés d'un éclairage d'atelier : la nuit, le mur reste lisible
      m.material = m.material.clone();
      if (m.material.emissive && m.material.color) m.material.emissive.copy(m.material.color).multiplyScalar(0.28);
      m.userData.noShadow = true;
      m.name = 'mur-armes';
      group.add(m);
    }
    for (const w of weaponRoots) w.parent.remove(w);
  }
  // panneaux, écrans, sprites, kar doré, mortiers : gardés tels quels ; le reste (uni) cuit
  const keep = new Set();
  for (const root of roots) {
    root.traverse((o) => {
      if (o.isSprite || (o.isMesh && (o.material.map || o.material.isMeshBasicMaterial || o.material.isMeshStandardMaterial || o.material.side === THREE.DoubleSide))) keep.add(o);
    });
  }
  for (const h of handles.tubes) h.tube.parent.traverse((o) => keep.add(o));
  const plain = [];
  for (const root of roots) root.traverse((o) => { if (o.isMesh && !keep.has(o)) plain.push(o); });
  for (const root of roots) root.updateMatrixWorld(true);
  const baked = flattenColored(plain);
  if (baked) { baked.name = 'postes-avances'; group.add(shadowed(baked)); }
  for (const o of plain) o.parent?.remove(o);
  for (const root of roots) group.add(root); // ce qui reste : écrans, sprites, kar doré, mortiers
  const hescoMesh = new THREE.Mesh(mergeGeometries(hescoGeos), hescoMat);
  hescoMesh.name = 'bastions-hesco';
  group.add(shadowed(hescoMesh));
  const netMesh = new THREE.Mesh(mergeGeometries(netGeos), netMat);
  netMesh.userData.noShadow = true;
  group.add(netMesh);
  const bagMesh = new THREE.InstancedMesh(bagGeo, bagMat, bags.length);
  bags.forEach((m, i) => bagMesh.setMatrixAt(i, m));
  bagMesh.instanceMatrix.needsUpdate = true;
  bagMesh.computeBoundingSphere();
  bagMesh.name = 'sacs-de-sable';
  group.add(shadowed(bagMesh));

  // Kar98k dorés : ils tournent lentement sur leur chevalet ; recul des mortiers
  ctx.updatables.push((dt) => {
    if (!ctx.inHiFi) return;
    const t = performance.now() / 1000;
    for (const k of handles.kars) {
      // (il reste sur son chevalet : on peut revenir le prendre à chaque vie)
      k.kar.rotation.y = t * 0.8;
      k.kar.position.y = k.base + Math.sin(t * 1.7) * 0.04;
      k.gl.material.opacity = 0.35 + 0.2 * Math.sin(t * 3);
    }
    // alerte : fondu vers le rouge, pulsation, gyrophares
    for (const a of handles.alarm) {
      a.k += (a.goal - a.k) * Math.min(1, dt * 6);
      // (teinte d'abord, puis intensité : un mélange direct des deux couleurs
      // HDR passait par le blanc)
      const beat = 1 - a.k * 0.6 * (1 - Math.abs(Math.sin(t * 6)));
      for (const m of a.mats) m.color.copy(NEON).lerp(ALARM, a.k).multiplyScalar(beat);
      for (const [i, gl] of a.glows.entries()) {
        gl.visible = a.k > 0.05;
        gl.material.opacity = a.k * (0.35 + 0.6 * Math.max(0, Math.sin(t * 9 + i * Math.PI)));
      }
    }
    for (const m of handles.tubes) {
      if (m.kick <= 0) continue;
      m.kick = Math.max(0, m.kick - dt * 3);
      m.tube.position.x = -0.12 * m.kick;
      m.tube.position.y = -0.06 * m.kick;
    }
  });
  ctx.arenaFob = {
    fire(team) { const m = handles.tubes.find((x) => x.team === team); if (m) m.kick = 1; },
    // étiquettes du mur d'armes : progression vers l'or de chaque arme
    rackProgress(progress) { rack.draw(progress); },
    setAlarm(team, on) { if (handles.alarm[team]) handles.alarm[team].goal = on ? 1 : 0; },
  };
  return handles;
}

// Positions monde utiles (interactions, échelle, mortier)
export function fobWorld(team, x, z) {
  const [lx, lz] = fobXZ(team, x, z);
  return [OX + lx, lz];
}
