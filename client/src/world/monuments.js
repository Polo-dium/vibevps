import { withMatiere } from '../render/matieres.js';
import * as THREE from 'three';
import { buildInterieurSaintJean, PORTE } from './cathedrale.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lyonXZ } from './squares.js';
import { makeRand } from './layout.js';
import { sculpt, paint } from '../render/sculpt.js';
import { detail } from '../render/detail.js';
import { landmarkFog } from '../render/atmosphere.js';

// MONUMENTS DE LA PRESQU'ÎLE ET DU VIEUX LYON (ville OSM). Les données OSM
// n'ont que des empreintes + une hauteur : la cathédrale Saint-Jean, l'Hôtel
// de Ville ou l'Opéra sortaient en immeubles de trois étages à fenêtres
// carrées. On repère leur empreinte (un point GPS à l'intérieur), on la retire
// de la ville extrudée (b.monument, voir buildOsmBuildings) et on bâtit à la
// place le vrai profil, orienté sur l'axe principal de l'empreinte :
//   - cathédrale Saint-Jean : façade plate à trois portails et rosace,
//     deux tours carrées, tours du transept, nef haute, abside à chapelles ;
//   - église Saint-Nizier : deux clochers à flèche gothique ;
//   - Hôtel de Ville : quadrilatère à cour, pavillons d'angle coiffés
//     d'ardoise, beffroi à dôme et horloge face aux Terreaux ;
//   - Opéra : socle néoclassique à arcades, huit Muses sur l'attique, voûte
//     de verre noir de Jean Nouvel qui rougeoie la nuit ;
//   - Palais de Justice : péristyle des 24 colonnes face à la Saône ;
//   - Hôtel-Dieu : avant-corps et grand dôme de Soufflot côté Rhône (ajouté
//     sur l'immeuble OSM, gardé tel quel).
// Tout est fusionné par matériau : ~5 draw calls par monument, zéro asset.
//
// Échelle : l'emprise au sol de la ville OSM est à 1/2, les hauteurs des
// immeubles sont à peu près réelles. Les monuments gardent ~0,6 × leur vraie
// hauteur : ils dominent la rue sans écraser leur emprise.

const UP = new THREE.Vector3(0, 1, 0);
// Tuile de la façade à fenêtres : 2 travées × 2 niveaux
const FAC = [5.2, 8];

// ---------------------------------------------------------------- textures

// Pierre de taille : assises régulières, blocs de longueurs variées, joints
// fins, coulures d'usure. Une tuile = 3 m. Teintée par couleur de sommet.
export function ashlarTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(4411);
  g.fillStyle = '#e4ddcf';
  g.fillRect(0, 0, S, S);
  const CH = 32; // 8 assises par tuile (≈ 37 cm)
  for (let r = 0; r < S / CH; r++) {
    let x = -rand() * 60;
    while (x < S) {
      const w = 44 + rand() * 54;
      const v = 228 + (rand() - 0.5) * 20;
      g.fillStyle = `rgb(${v},${v - 4},${v - 11})`;
      // le bloc qui déborde à droite est repeint à gauche (tuile sans raccord)
      for (const off of [0, -S]) g.fillRect(x + off + 1, r * CH + 1, w - 2, CH - 2);
      x += w;
    }
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(70,62,50,0.10)' : 'rgba(255,255,248,0.10)';
    g.fillRect(rand() * S, rand() * S, 2, 2);
  }
  // coulures verticales (pluie sur la pierre)
  for (let i = 0; i < 14; i++) {
    const x = rand() * S, w = 3 + rand() * 10;
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, 'rgba(60,55,48,0.10)');
    grd.addColorStop(1, 'rgba(60,55,48,0)');
    g.fillStyle = grd;
    g.fillRect(x, 0, w, S * (0.4 + rand() * 0.6));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

// Façade classique : 2 travées × 2 niveaux par tuile (5,2 m × 8 m) —
// hautes fenêtres à encadrement mouluré, allège, corniche d'étage. La carte
// émissive n'éclaire que certaines vitres, comme les immeubles la nuit.
function classicTextures() {
  const W = 256, H = 394;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    return [c, c.getContext('2d')];
  };
  const [c, g] = mk();
  const [ce, ge] = mk();
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, W, H);
  g.fillStyle = '#e2d9c6';
  g.fillRect(0, 0, W, H);
  // refends (joints horizontaux en creux)
  g.fillStyle = 'rgba(120,108,90,0.25)';
  for (let y = 0; y < H; y += 24) g.fillRect(0, y, W, 2);
  const lit = [[true, false], [false, true]];
  for (let fl = 0; fl < 2; fl++) {
    const y0 = fl * (H / 2);
    // bandeau d'étage
    g.fillStyle = '#efe8d8';
    g.fillRect(0, y0 + H / 2 - 14, W, 10);
    g.fillStyle = 'rgba(90,80,64,0.35)';
    g.fillRect(0, y0 + H / 2 - 4, W, 3);
    for (let b = 0; b < 2; b++) {
      const x0 = b * (W / 2);
      const wx = x0 + 34, ww = W / 2 - 68, wy = y0 + 34, wh = H / 2 - 74;
      // encadrement + fronton plat
      g.fillStyle = '#f2ecdf';
      g.fillRect(wx - 9, wy - 9, ww + 18, wh + 16);
      g.fillRect(wx - 14, wy - 20, ww + 28, 9);
      g.fillStyle = 'rgba(80,70,55,0.35)';
      g.fillRect(wx - 14, wy - 11, ww + 28, 2);
      // vitre + petits bois
      const grd = g.createLinearGradient(0, wy, 0, wy + wh);
      grd.addColorStop(0, '#3e4a5a');
      grd.addColorStop(1, '#232a35');
      g.fillStyle = grd;
      g.fillRect(wx, wy, ww, wh);
      g.fillStyle = '#d9d2c2';
      g.fillRect(wx + ww / 2 - 2, wy, 4, wh);
      for (let k = 1; k < 4; k++) g.fillRect(wx, wy + (wh * k) / 4 - 1.5, ww, 3);
      // allège à balustres
      g.fillStyle = '#ece5d4';
      g.fillRect(wx - 6, wy + wh + 6, ww + 12, 18);
      g.fillStyle = 'rgba(90,80,64,0.4)';
      for (let k = 0; k < 6; k++) g.fillRect(wx + 2 + k * (ww / 6), wy + wh + 9, 3, 12);
      if (lit[fl][b]) {
        ge.fillStyle = '#ffd9a0';
        ge.fillRect(wx, wy, ww, wh);
        ge.fillStyle = '#000';
        ge.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        for (let k = 1; k < 4; k++) ge.fillRect(wx, wy + (wh * k) / 4 - 1.5, ww, 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const emi = new THREE.CanvasTexture(ce);
  emi.colorSpace = THREE.SRGBColorSpace;
  for (const t of [tex, emi]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { tex, emi };
}

// Vitraux : moitié gauche = rosace (pétales rayonnants autour d'un oculus),
// moitié droite = verrière de lancette (losanges bleus et rouges, plombs).
function vitrailTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S * 2; c.height = S;
  const g = c.getContext('2d');
  const rand = makeRand(912);
  const COLS = ['#1f3f9c', '#2a56c4', '#a3202c', '#c8962a', '#2f7a52', '#5a2a86'];
  g.fillStyle = '#10142a';
  g.fillRect(0, 0, S * 2, S);
  // rosace
  const cx = S / 2, cy = S / 2;
  for (let ring = 3; ring >= 0; ring--) {
    const r0 = 22 + ring * 26, n = 8 + ring * 4;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0);
      g.arc(cx, cy, r0 + 24, a0 + 0.04, a1 - 0.04);
      g.closePath();
      g.fillStyle = COLS[(k + ring * 2) % COLS.length];
      g.fill();
      g.strokeStyle = '#0b0b10';
      g.lineWidth = 4;
      g.stroke();
    }
  }
  g.beginPath();
  g.arc(cx, cy, 22, 0, Math.PI * 2);
  g.fillStyle = '#d8b040';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#0b0b10';
  g.beginPath();
  g.arc(cx, cy, S / 2 - 6, 0, Math.PI * 2);
  g.stroke();
  // lancettes
  const L = 32;
  for (let j = -1; j < S / L + 1; j++) {
    for (let i = -1; i < S / L + 1; i++) {
      const x = S + i * L + (j % 2 ? L / 2 : 0), y = j * L * 0.75;
      g.beginPath();
      g.moveTo(x, y - L / 2); g.lineTo(x + L / 2, y); g.lineTo(x, y + L / 2); g.lineTo(x - L / 2, y);
      g.closePath();
      const t = rand();
      g.fillStyle = t < 0.5 ? COLS[t < 0.25 ? 0 : 1] : COLS[2 + Math.floor(rand() * 4)];
      g.fill();
      g.strokeStyle = '#0b0b10';
      g.lineWidth = 3;
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Voûte de l'Opéra : lames de verre sombre, fentes de lumière rouge
function louverTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 16) {
    g.fillStyle = '#ff2f14';
    g.fillRect(0, y + 10, 64, 4);
  }
  g.fillStyle = '#000';
  g.fillRect(30, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// -------------------------------------------------------------- géométrie

// Profil d'arc brisé (gothique) de largeur w, hauteur h, base à y = 0
export function pointedShape(w, h) {
  const s = new THREE.Shape();
  const hs = Math.max(0, h - w * 0.8); // naissance de l'arc
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, hs);
  s.quadraticCurveTo(w / 2, hs + (h - hs) * 0.62, 0, h);
  s.quadraticCurveTo(-w / 2, hs + (h - hs) * 0.62, -w / 2, hs);
  s.closePath();
  return s;
}

// Vitre de fenêtre (UV 0..1 sur la baie) : reflet du ciel gris-bleu en haut,
// verre sombre en bas, voilage clair sur les bords, trait de lumière en biais
// — au lieu d'un trou noir. Graine fixe, aucun hasard.
export function vitreTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#9aa9b4');
  gr.addColorStop(0.28, '#5f6e79');
  gr.addColorStop(0.62, '#2d363e');
  gr.addColorStop(1, '#20262c');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 256);
  // voilage tiré sur les côtés (on devine l'intérieur)
  for (const [x0, x1] of [[0, 26], [102, 128]]) {
    const v = g.createLinearGradient(x0, 0, x1, 0);
    const fort = 'rgba(214,206,190,0.38)', doux = 'rgba(214,206,190,0.06)';
    v.addColorStop(0, x0 ? doux : fort);
    v.addColorStop(1, x0 ? fort : doux);
    g.fillStyle = v;
    g.fillRect(x0, 40, x1 - x0, 216);
  }
  // trait de lumière en biais
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(120,135,150,0.22)';
  g.beginPath(); g.moveTo(30, 0); g.lineTo(62, 0); g.lineTo(18, 256); g.lineTo(-14, 256); g.fill();
  g.fillStyle = 'rgba(120,135,150,0.12)';
  g.beginPath(); g.moveTo(78, 0); g.lineTo(88, 0); g.lineTo(44, 256); g.lineTo(34, 256); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// UV d'une géométrie ramenées à 0..1 sur sa boîte (x, y) : une baie de
// n'importe quelle taille reçoit la vitre entière
export function normUV(g) {
  g.computeBoundingBox();
  const b = g.boundingBox, p = g.attributes.position;
  const w = Math.max(1e-6, b.max.x - b.min.x), h = Math.max(1e-6, b.max.y - b.min.y);
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = (p.getX(i) - b.min.x) / w;
    uv[i * 2 + 1] = (p.getY(i) - b.min.y) / h;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Plein cintre (arcades de l'Opéra, porte cochère)
export function roundShape(w, h) {
  const s = new THREE.Shape();
  const r = w / 2, hs = Math.max(0, h - r);
  s.moveTo(-r, 0);
  s.lineTo(r, 0);
  s.lineTo(r, hs);
  s.absarc(0, hs, r, 0, Math.PI, false);
  s.closePath();
  return s;
}

// Fronton / gâble : prisme triangulaire (base w, hauteur h, épaisseur d),
// face avant vers +z, base à y = 0
export function gableGeo(w, h, d) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

// Verrière de lancette : UV recalées dans la moitié droite de la texture
// des vitraux (la moitié gauche est la rosace)
function lancet(w, h) {
  const g = new THREE.ShapeGeometry(pointedShape(w, h), 6);
  const p = g.attributes.position.array, uv = g.attributes.uv.array;
  for (let i = 0; i < uv.length / 2; i++) {
    uv[i * 2] = 0.5 + (p[i * 3] / w + 0.5) * 0.5;
    uv[i * 2 + 1] = p[i * 3 + 1] / h;
  }
  return g;
}

// Verrière en plein cintre (basilique de Fourvière, néo-byzantine) : même
// moitié de texture que les lancettes
export function roundLancet(w, h) {
  const g = new THREE.ShapeGeometry(roundShape(w, h), 8);
  const p = g.attributes.position.array, uv = g.attributes.uv.array;
  for (let i = 0; i < uv.length / 2; i++) {
    uv[i * 2] = 0.5 + (p[i * 3] / w + 0.5) * 0.5;
    uv[i * 2 + 1] = p[i * 3 + 1] / h;
  }
  return g;
}

// Prisme de toit à deux pans (faîtage le long de x), base y = 0. `hip` > 0 :
// croupes aux deux bouts (toit en pavillon).
export function roofGeo(len, wid, h, hip = 0) {
  const hw = wid / 2, hl = len / 2;
  const r = Math.max(0, hl - hip);
  const P = [
    [-hl, 0, -hw], [hl, 0, -hw], [hl, 0, hw], [-hl, 0, hw], // base
    [-r, h, 0], [r, h, 0], // faîtage
  ];
  const T = [
    [0, 4, 5], [0, 5, 1], // pan nord (-z)
    [3, 2, 5], [3, 5, 4], // pan sud (+z)
    [0, 3, 4], [1, 5, 2], // croupes / pignons
  ];
  const pos = [];
  for (const t of T) for (const i of t) pos.push(...P[i]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  // sens des faces : on s'assure que chaque normale pointe vers l'extérieur
  const p = geo.attributes.position.array;
  const out = [];
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i], ay = p[i + 1], az = p[i + 2];
    const ux = p[i + 3] - ax, uy = p[i + 4] - ay, uz = p[i + 5] - az;
    const vx = p[i + 6] - ax, vy = p[i + 7] - ay, vz = p[i + 8] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (ax + p[i + 3] + p[i + 6]) / 3, my = (ay + p[i + 4] + p[i + 7]) / 3 - h * 0.3, mz = (az + p[i + 5] + p[i + 8]) / 3;
    if (nx * mx + ny * my + nz * mz < 0) out.push(ax, ay, az, p[i + 6], p[i + 7], p[i + 8], p[i + 3], p[i + 4], p[i + 5]);
    else out.push(...p.slice(i, i + 9));
  }
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g2.computeVertexNormals();
  return g2;
}

// Chantier d'un monument : repère local (u = axe principal, v = travers,
// y = haut, origine au sol), géométries accumulées par matériau, colliders
// découpés en cellules (AABB monde serrées même quand le bâtiment est en
// biais). Partagé avec les passerelles (world/passerelles.js).
export class Kit {
  // sc = { k, kh } : monument écrit pour l'ancienne carte (sol × 0,5,
  // hauteurs × 0,6), agrandi à la construction (ville à l'échelle 1:1)
  constructor(ctx, x, z, y0, ax, az, sc = null) {
    this.ctx = ctx;
    this.o = [x, y0, z];
    this.a = [ax, az];
    this.k = sc?.k ?? 1;
    this.kh = sc?.kh ?? 1;
    this.basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(ax * this.k, 0, az * this.k), new THREE.Vector3(0, this.kh, 0), new THREE.Vector3(-az * this.k, 0, ax * this.k)
    ).setPosition(x, y0, z);
    this.parts = new Map();
  }

  world(u, v) {
    const [ax, az] = this.a;
    u *= this.k; v *= this.k;
    return [this.o[0] + ax * u - az * v, this.o[2] + az * u + ax * v];
  }

  // geo en coordonnées de pièce (centrée) ; rotation puis translation dans
  // le repère local. UV recalculées en local (sauf keepUV) : chaque face
  // droite reçoit la texture à l'échelle `uvScale` m par tuile (ou
  // [largeur, hauteur] pour la façade à fenêtres).
  add(key, geo, { u = 0, y = 0, v = 0, rx = 0, ry = 0, rz = 0, color = 0xffffff, keepUV = false, uvScale = 3 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    m.setPosition(u, y, v);
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    if (!keepUV || !g.attributes.uv) {
      const p = g.attributes.position.array, nn = g.attributes.normal.array;
      const [su, sv] = Array.isArray(uvScale) ? uvScale : [uvScale, uvScale];
      const uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const nx = Math.abs(nn[i * 3]), ny = Math.abs(nn[i * 3 + 1]), nz = Math.abs(nn[i * 3 + 2]);
        const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2];
        if (ny > 0.75) { uv[i * 2] = px / su; uv[i * 2 + 1] = pz / su; }
        else if (nx >= nz) { uv[i * 2] = pz / su; uv[i * 2 + 1] = py / sv; }
        else { uv[i * 2] = px / su; uv[i * 2 + 1] = py / sv; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const col = new THREE.Color(color);
    const ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    g.applyMatrix4(this.basis);
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }

  // Pavé [u0,u1] × [y0,y1] × [v0,v1] ; collide : volume plein praticable
  box(key, u0, u1, y0, y1, v0, v1, color, { collide = false, uvScale, sans = '' } = {}) {
    // bornes dans n'importe quel ordre (murs symétriques écrits s·v0, s·v1)
    if (u1 < u0) [u0, u1] = [u1, u0];
    if (v1 < v0) [v0, v1] = [v1, v0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    const bg = new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0);
    // `sans` : faces retirées, E O H B S N (+u −u +y −y +v −v) — vues de l'intérieur, elles feraient cloison
    if (sans) bg.setIndex([...bg.index.array].filter((_, i) => !sans.includes('EOHBSN'[(i / 6) | 0])));
    this.add(key, bg, {
      u: (u0 + u1) / 2, y: (y0 + y1) / 2, v: (v0 + v1) / 2, color, uvScale,
    });
    // la texture à fenêtres couvrait aussi le DESSUS du pavé : un damier de
    // fenêtres couché sur les toits (Hôtel de Ville, Opéra…), vu d'en haut
    if (key === 'facade') this.add('slate', new THREE.BoxGeometry(u1 - u0, 0.12, v1 - v0), {
      u: (u0 + u1) / 2, y: y1 + 0.06, v: (v0 + v1) / 2, color: 0x7d858c,
    });
    if (collide) this.solid(u0, u1, y0, y1, v0, v1);
    return this;
  }

  solid(u0, u1, y0, y1, v0, v1) {
    const nu = Math.max(1, Math.ceil((u1 - u0) / 4)), nv = Math.max(1, Math.ceil((v1 - v0) / 4));
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const a0 = u0 + ((u1 - u0) * i) / nu, a1 = u0 + ((u1 - u0) * (i + 1)) / nu;
        const b0 = v0 + ((v1 - v0) * j) / nv, b1 = v0 + ((v1 - v0) * (j + 1)) / nv;
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [uu, vv] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]) {
          const [x, z] = this.world(uu, vv);
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }
        this.ctx.colliders.push({ minX, maxX, minZ, maxZ, minY: this.o[1] + y0 * this.kh, maxY: this.o[1] + y1 * this.kh });
      }
    }
  }

  build(mats, name, fogK = 0.5) {
    const group = new THREE.Group();
    group.name = name;
    // Repère de la ville : visible de loin, jamais masqué par le culler du
    // petit décor (world/culling.js)
    group.userData.noCull = true;
    for (const [key, geos] of this.parts) {
      const geo = mergeGeometries(geos);
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mats[key]);
      mesh.castShadow = key !== 'glass' && key !== 'vault';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    // perspective aérienne des repères : on les devine encore au loin
    this.ctx.scene.add(landmarkFog(group, fogK));
    return group;
  }
}

// ----------------------------------------------------------- empreintes

export function insideRing(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function ringArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(a) / 2;
}

// Repère orienté d'une empreinte : direction des murs, puis étendue
// [u0,u1] × [v0,v1] le long de cet axe (u = la plus grande dimension, ou
// l'axe le plus proche de `prefer` quand la façade est connue).
export function frameOf(p, prefer = null) {
  let cx = 0, cz = 0, L = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const l = Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]);
    cx += ((p[i] + p[j]) / 2) * l; cz += ((p[i + 1] + p[j + 1]) / 2) * l; L += l;
  }
  cx /= L; cz /= L;
  // Direction de mur dominante, repliée modulo 90° (murs perpendiculaires) :
  // chaque arête vote pour sa propre direction, pondérée par sa longueur
  let best = 0, bestS = -Infinity;
  for (let k = 0; k < 90; k++) {
    const t = (k * Math.PI) / 180;
    const c = Math.cos(t), s = Math.sin(t);
    let score = 0;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1];
      const l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const along = Math.abs((dx * c + dz * s) / l), across = Math.abs((-dx * s + dz * c) / l);
      score += l * Math.pow(Math.max(along, across), 8);
    }
    if (score > bestS) { bestS = score; best = t; }
  }
  let ax = Math.cos(best), az = Math.sin(best);
  const ext = () => {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - cx, dz = p[i + 1] - cz;
      const u = dx * ax + dz * az, v = -dx * az + dz * ax;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    return { u0, u1, v0, v1 };
  };
  let e = ext();
  // u = la plus grande dimension
  if (prefer) {
    // u = l'axe de mur le plus proche de la direction voulue (façade connue)
    if (Math.abs(-az * prefer[0] + ax * prefer[1]) > Math.abs(ax * prefer[0] + az * prefer[1])) {
      [ax, az] = [-az, ax]; e = ext();
    }
  } else if (e.v1 - e.v0 > e.u1 - e.u0) { [ax, az] = [-az, ax]; e = ext(); }
  return { cx, cz, ax, az, ...e };
}

// Recentre un repère sur le milieu de son étendue et oriente u vers (dx, dz)
export function orient(f, dx, dz) {
  let { ax, az } = f;
  let { u0, u1, v0, v1 } = f;
  if (ax * dx + az * dz < 0) { ax = -ax; az = -az; [u0, u1] = [-u1, -u0]; [v0, v1] = [-v1, -v0]; }
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
  return {
    x: f.cx + ax * um - az * vm, z: f.cz + az * um + ax * vm,
    ax, az, L: u1 - u0, W: v1 - v0,
  };
}

// Sol sous l'emprise : le plus bas (les fondations s'enterrent ailleurs)
function groundUnder(ctx, fr) {
  let y = Infinity;
  for (const su of [-0.5, 0, 0.5]) {
    for (const sv of [-0.5, 0, 0.5]) {
      const x = fr.x + fr.ax * su * fr.L - fr.az * sv * fr.W;
      const z = fr.z + fr.az * su * fr.L + fr.ax * sv * fr.W;
      y = Math.min(y, ctx.terrainHeight?.(x, z) ?? 0);
    }
  }
  return Math.max(0, y);
}

// ------------------------------------------------------------- matériaux

// Matériaux partagés des monuments (une seule fois par partie)
export function monumentMaterials(ctx) {
  return (ctx.__monumentMats ??= makeMaterials(ctx));
}

// Tuiles canal vues de loin (toits bas des monuments, 21/12/2026) : 8 × 6,4 m par
// image, rangs de 40 cm, tuiles de 20 cm nuancées une à une (graine fixe), taches de
// lichen ; claire (elle module la couleur de sommet). u le long de la gouttière.
function tuileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  let sd = 20261221;
  const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const cw = 512 / 40, rh = 512 / 16;
  for (let r = 0; r < 16; r++) {
    for (let q = 0; q < 40; q++) {
      const v = 178 + rnd() * 62, w = rnd();
      g.fillStyle = `rgb(${v | 0},${(v * (0.9 + w * 0.08)) | 0},${(v * (0.8 + w * 0.14)) | 0})`;
      g.fillRect(q * cw, r * rh, cw + 1, rh + 1);
      g.fillStyle = 'rgba(40,22,14,0.30)'; g.fillRect(q * cw, r * rh, 1.6, rh); // creux entre deux couverts
      g.fillStyle = 'rgba(255,240,220,0.16)'; g.fillRect(q * cw + cw * 0.4, r * rh, cw * 0.3, rh); // dos éclairé
    }
    g.fillStyle = 'rgba(30,16,10,0.34)'; g.fillRect(0, r * rh, 512, 2.2); // ressaut du rang
  }
  for (let i = 0; i < 26; i++) { // lichens et tuiles remplacées
    const x = rnd() * 512, y = rnd() * 512, rr = 14 + rnd() * 46;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, rnd() < 0.5 ? 'rgba(70,64,50,0.22)' : 'rgba(255,225,190,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// roofGeo + UV de tuiles en MÈTRES (kk = mètres par unité du repère) : u le long de la
// gouttière de chaque pan, v dans la pente ; à poser avec `keepUV: true`
function tileRoofGeo(len, wid, h, hip, kk) {
  const g = roofGeo(len, wid, h, hip);
  const p = g.attributes.position.array, n = g.attributes.normal.array, uv = new Float32Array((p.length / 3) * 2);
  for (let i = 0; i < p.length / 3; i++) {
    const pan = Math.abs(n[i * 3 + 2]) >= Math.abs(n[i * 3]); // pan (le long de x) ou croupe
    const a = pan ? p[i * 3] : p[i * 3 + 2], d = pan ? wid / 2 - Math.abs(p[i * 3 + 2]) : len / 2 - Math.abs(p[i * 3]);
    uv[i * 2] = (a * kk) / 8; uv[i * 2 + 1] = (Math.hypot(d * kk, p[i * 3 + 1] * kk) ) / 6.4;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function makeMaterials(ctx) {
  const ashlar = ashlarTexture();
  const { tex, emi } = classicTextures();
  const vit = vitrailTexture();
  const mats = {
    // MISE EN LUMIÈRE (plan lumière lyonnais) : la nuit, la pierre des
    // monuments s'éclaire d'un projecteur chaud (émissif lu dans la texture
    // de l'appareil, pour garder les joints)
    stone: new THREE.MeshLambertMaterial({
      map: ashlar, vertexColors: true, emissive: 0xffd9a8, emissiveMap: ashlar, emissiveIntensity: 0,
    }),
    paving: new THREE.MeshLambertMaterial({ map: ashlar, vertexColors: true }),
    facade: new THREE.MeshLambertMaterial({
      map: tex, vertexColors: true, emissive: 0xffffff, emissiveMap: emi, emissiveIntensity: 0,
    }),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
    tuile: new THREE.MeshLambertMaterial({ map: tuileTexture(), vertexColors: true }),
    slate: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8b24a, metalness: 0.9, roughness: 0.3, emissive: 0x2a1e06 }),
    glass: new THREE.MeshLambertMaterial({
      map: vit, emissive: 0xffffff, emissiveMap: vit, emissiveIntensity: 0.08, side: THREE.DoubleSide,
    }),
    vault: new THREE.MeshStandardMaterial({
      color: 0x16181d, metalness: 0.7, roughness: 0.25,
      emissive: 0xffffff, emissiveMap: louverTexture(), emissiveIntensity: 0, side: THREE.DoubleSide,
    }),
    muse: new THREE.MeshLambertMaterial({ vertexColors: true }),
    // vitres des fenêtres (UV 0..1 par baie, normUV) : reflet du ciel
    vitre: new THREE.MeshLambertMaterial({ map: vitreTexture(), vertexColors: true }),
    inscription: new THREE.MeshLambertMaterial({ map: inscriptionTexture('PALAIS DE JUSTICE') }),
  };
  // GRAIN DE PIERRE DE PRÈS (render/matieres.js, 14/12/2026) : surface de grès
  // photographiée (sa seule lumière) sur l'appareil dessiné, projetée sur le
  // plan de chaque face (le dessus des corniches et le dallage comme un sol)
  for (const k of ['stone', 'paving', 'muse']) withMatiere(mats[k], 'pierre', { wall: true, size: 2.4, bump: 0.55, mix: 0.7, chroma: 0, far: 70 });
  ctx.updatables.push(() => {
    const night = ctx.env?.night ?? 0;
    mats.facade.emissiveIntensity = Math.max(0, night * 1.1 - 0.1) * 0.75;
    mats.stone.emissiveIntensity = Math.max(0, night - 0.2) * 0.42;
    mats.glass.emissiveIntensity = 0.08 + night * 0.9;
    // la voûte de Nouvel s'embrase en rouge à la tombée du jour
    mats.vault.emissiveIntensity = night * 1.6;
  });
  return mats;
}

// ----------------------------------------------------------- monuments

const STONE_SJ = 0xf4e3c0; // pierre dorée de Saint-Jean
const SLATE = 0x535b66;
const TILE_ROOF = 0x9a6a52;
const DARK = 0x2a2420;

// Église gothique (Saint-Jean, Saint-Nizier). u = 0 au centre, façade à
// l'ouest (u négatif), chevet à l'est.
// anneau en arc brisé (voussure) : contour extérieur puis intérieur, d'un seul tenant
function anneauBrise(wo, ho, wi, hi) {
  const pts = (w, h) => pointedShape(w, h).getPoints(6).slice(1).filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-5);
  const arc = (w, h) => { const p = pts(w, h); while (p.length && p[p.length - 1].y < 1e-6) p.pop(); if (p[0].y > 1e-6) p.unshift(new THREE.Vector2(w / 2, 0)); p.push(new THREE.Vector2(-w / 2, 0)); return p; };
  return new THREE.Shape([...arc(wo, ho), ...arc(wi, hi).reverse()]);
}

function gothicChurch(k, L, W, o) {
  const { stone = STONE_SJ, nave = 18, aisle = 9, tower = 24, spire = 0, roof = TILE_ROOF, roofH = 3.2, portals = 3, spireTint = null, niche = false, ouvert = false } = o;
  const plein = { collide: !ouvert, sans: ouvert ? 'B' : '' };
  // volume percé par le transept (Saint-Jean, u de −0,2 à 4,4) : trois tronçons sans cloison entre eux
  const vaisseau = (u0, u1, y0, y1, v, haut) => {
    if (!ouvert) return k.box('stone', u0, u1, y0, y1, -v, v, stone, { collide: true });
    k.box('stone', u0, -0.2, y0, y1, -v, v, stone, { sans: 'EB' });
    k.box('stone', -0.2, 4.4, y0, y1, -v, v, stone, { sans: haut });
    k.box('stone', 4.4, u1, y0, y1, -v, v, stone, { sans: 'OB' });
  }; // `ouvert` : on y entre, les murs sont posés par cathedrale.js
  const uF = -L / 2 + 2.2;                  // nu de la façade
  const uA = L / 2 - Math.min(W * 0.45, 7); // départ de l'abside
  const nw = Math.min(W * 0.48, 9);         // largeur de la nef haute
  const hw = W / 2;
  const ow = hw - 1.5;                      // nu des bas-côtés
  // bas-côtés + chapelles latérales, toits en appentis
  vaisseau(uF + 1, uA, -3, aisle, ow, 'EOHB');
  const pw = ow - nw / 2 + 0.8;
  for (const s of [-1, 1]) {
    for (const [a, b] of ouvert ? [[uF + 1, -0.2], [4.4, uA]] : [[uF + 1, uA]]) k.add('slate', new THREE.BoxGeometry(b - a, 0.35, pw / Math.cos(0.32)), {
      u: (a + b) / 2, y: aisle + Math.tan(0.32) * pw / 2, v: s * (nw / 2 + pw / 2 - (ouvert ? -0.08 : 0.4)),
      rx: s * 0.32, color: roof,
    });
  }
  // nef haute et son toit
  vaisseau(uF + 1, uA + 0.5, aisle - 1, nave, nw / 2, 'EOBSN');
  k.add('slate', roofGeo(uA - uF, nw + 0.8, roofH, 0), { u: (uF + uA) / 2 + 0.5, y: nave, color: roof });
  k.box('stone', uF + 1, uA + 0.5, nave - 0.4, nave, -nw / 2 - 0.3, nw / 2 + 0.3, stone);
  // travées : contreforts à pinacle, arcs-boutants, vitraux
  const bay = 4.2;
  const nb = Math.floor((uA - uF - 3) / bay);
  const dv = ow - nw / 2, dy = nave - 2.5 - (aisle + 1.8);
  const fly = Math.hypot(dv, dy);
  for (let i = 0; i <= nb; i++) {
    const u = uF + 3 + i * bay;
    for (const s of [-1, 1]) {
      k.box('stone', u - 0.45, u + 0.45, -1, aisle + 2.4, s * ow - 0.75, s * ow + 0.75, stone);
      k.add('stone', new THREE.ConeGeometry(0.55, 2, 4), { u, y: aisle + 3.4, v: s * ow, ry: Math.PI / 4, color: stone });
      // arc-boutant : du contrefort au mur haut de la nef
      if (!ouvert || u < -0.5 || u > 4.6) k.add('stone', new THREE.BoxGeometry(0.45, 0.55, fly - (ouvert ? 0.5 : 0)), {
        u, y: aisle + 1.8 + dy / 2, v: s * (nw / 2 + dv / 2 + (ouvert ? 0.25 : 0)), rx: s * Math.atan2(dy, dv), color: stone,
      });
      if (i < nb) {
        const um = u + bay / 2;
        // claire-voie (nef haute) et fenêtre de bas-côté
        if (!ouvert || um < 0 || um > 4.2) k.add('glass', lancet(1.6, 4.8), { u: um, y: aisle + 0.4, v: s * (nw / 2 + 0.05), ry: s > 0 ? 0 : Math.PI, keepUV: true });
        k.add('glass', lancet(1.8, 4.4), { u: um, y: 2.2, v: s * (ow + 0.05), ry: s > 0 ? 0 : Math.PI, keepUV: true });
      }
    }
  }
  // chevet : abside polygonale (8 pans) + couronne de chapelles basses
  const ra = nw / 2 + 0.2;
  k.add('stone', ouvert ? new THREE.CylinderGeometry(ra, ra, nave + 3, 4, 1, false, 0, Math.PI) : new THREE.CylinderGeometry(ra, ra, nave + 3, 8), { u: uA, y: (nave - 3) / 2, color: stone });
  k.add('slate', new THREE.ConeGeometry(ra + 0.4, roofH + 0.6, 8), { u: uA, y: nave + (roofH + 0.6) / 2, color: roof });
  const rc = Math.min(ow, ra + 3.2);
  k.add('stone', new THREE.CylinderGeometry(rc, rc, aisle + 3, 10, 1, false, 0, Math.PI), { u: uA, y: (aisle - 3) / 2, color: stone });
  k.add('slate', new THREE.ConeGeometry(rc + 0.3, 2.2, 10, 1, !!ouvert, 0, Math.PI), { u: uA, y: aisle + 1.1, color: roof });
  if (!ouvert) k.solid(uA, uA + ra, -3, nave, -ra * 0.8, ra * 0.8);
  const ap = ra * Math.cos(Math.PI / 8) + 0.05;
  for (let i = 0; i < 4; i++) {
    const t = ((i + 0.5) * Math.PI) / 4; // centres des pans tournés vers l'est
    k.add('glass', lancet(1.3, 4.6), { u: uA + Math.sin(t) * ap, y: aisle + 0.9, v: Math.cos(t) * ap, ry: t, keepUV: true });
  }

  // tours du transept (Saint-Jean), sur les bas-côtés, de part et d'autre
  if (o.transept) {
    const ut = ouvert ? 2.1 : uF + (uA - uF) * 0.62;
    for (const s of [-1, 1]) {
      const tv = s * (nw / 2 + 2.1);
      if (ouvert) k.box('stone', ut - 2.3, ut + 2.3, aisle - 0.6, nave, tv - 2.3, tv + 2.3, stone, { sans: s > 0 ? 'HBN' : 'HBS' });
      k.box('stone', ut - 2.3, ut + 2.3, ouvert ? nave - 0.1 : -2, nave + 3.4, tv - 2.3, tv + 2.3, stone, { collide: !ouvert });
      if (ouvert) { // rose du transept, contreforts au pied de la tour
        const g = new THREE.CircleGeometry(1.55, 24), uv = g.attributes.uv.array;
        for (let i = 0; i < uv.length; i += 2) uv[i] *= 0.5;
        k.add('glass', g, { u: ut, y: 12.2, v: tv + s * 2.34, ry: s > 0 ? 0 : Math.PI, keepUV: true });
        k.add('stone', new THREE.TorusGeometry(1.66, 0.2, 6, 24), { u: ut, y: 12.2, v: tv + s * 2.34, color: stone });
        for (const d of [-2.3, 2.3]) k.box('stone', ut + d - 0.35, ut + d + 0.35, aisle, nave + 2.6, tv + s * 2.1, tv + s * 2.75, stone);
      }
      k.box('stone', ut - 2.6, ut + 2.6, nave + 3.4, nave + 3.9, tv - 2.6, tv + 2.6, stone);
      k.add('plain', new THREE.ShapeGeometry(pointedShape(1, 2.8), 6), { u: ut - 2.33, y: nave - 0.5, v: tv, ry: -Math.PI / 2, color: DARK });
    }
  }

  // ---- façade occidentale : écran plat, portails, rosace, galerie, tours
  // largeur de façade bornée par l'emprise RÉELLE au droit de la façade
  // (o.frontHalf) : à Saint-Jean elle débordait sur la Manécanterie voisine
  const fw = Math.min(Math.min(W, 22) / 2, o.frontHalf ?? Infinity);
  const fh = nave + 1.5;
  const uf = uF - 1.2; // plan de la façade
  if (ouvert) { // portail central percé : deux trumeaux, un linteau, un seuil
    const d = ouvert.demi / k.k, h = (ouvert.h + 0.16) / k.kh;
    for (const s of [-1, 1]) k.box('stone', uf, uF + 1.4, -3, fh, s * d, s * fw, stone);
    k.box('stone', uf, uF + 1.4, h, fh, -d, d, stone);
    k.box('stone', uf - 0.7, uF + 1.4, -3, 0.09, -d, d, stone);
  } else k.box('stone', uf, uF + 1.4, -3, fh, -fw, fw, stone, { collide: true });
  // pignon central derrière la galerie
  k.add('stone', gableGeo(nw + 1.2, 3.2, 1.2), { u: uF - 0.4, y: fh, ry: -Math.PI / 2, color: stone });
  // galerie de colonnettes entre deux cordons
  for (let i = -6; i <= 6; i++) {
    k.box('stone', uf - 0.3, uf, fh - 3.6, fh - 1.2, i * (fw / 7) - 0.12, i * (fw / 7) + 0.12, stone);
  }
  k.box('stone', uf - 0.4, uf, fh - 1.2, fh - 0.8, -fw, fw, stone);
  k.box('stone', uf - 0.4, uf, fh - 4, fh - 3.6, -fw, fw, stone);
  // rosace dans son cercle de pierre
  // TROIS PORTAILS (Saint-Jean, 21/12/2026, capture de Polo : « de gros trucs
  // devant la rosace ») : les deux contreforts passaient DEVANT une rosace de
  // 12 m. La travée centrale est bornée par les contreforts (± 0,33 fw, plus
  // minces), la rosace y tient (~8 m, comme la vraie), le portail central
  // aussi ; les portails latéraux se centrent sous les tours.
  const bvC = fw * 0.33, bwC = 0.4;
  const rr = portals === 3 ? Math.max(1.4, bvC - bwC - 0.12)
    : Math.min(3.2, nw * 0.38, Math.max(1.8, (fw - 2 * Math.min(2.6, fw * 0.27)) * 0.9));
  const ry = fh - 4.6 - rr;
  const rose = new THREE.CircleGeometry(rr, 28);
  const ruv = rose.attributes.uv.array;
  for (let i = 0; i < ruv.length; i += 2) ruv[i] *= 0.5;
  k.add('glass', rose, { u: uf - 0.04, y: ry, ry: -Math.PI / 2, keepUV: true });
  k.add('stone', new THREE.TorusGeometry(rr + 0.15, 0.3, 6, 28), { u: uf - 0.1, y: ry, ry: -Math.PI / 2, color: stone });
  // portails : voussures emboîtées (la plus grande contre le mur), vantaux
  // sombres, gâble pointu au-dessus
  const pvS = (bvC + bwC + fw) / 2; // milieu entre le contrefort et le bord de la façade
  const pv = portals === 1 ? [0] : [-pvS, 0, pvS];
  // contreforts de façade entre les portails, à pinacles (11/12/2026)
  if (portals === 3) {
    for (const bv of [-bvC, bvC]) {
      k.box('stone', uf - 0.9, uf, -1, fh - 4.2, bv - bwC, bv + bwC, stone);
      k.add('stone', new THREE.ConeGeometry(0.5, 3.2, 4), { u: uf - 0.45, y: fh - 4.2 + 1.6, v: bv, ry: Math.PI / 4, color: stone });
      // niches vides (statues brisées par les huguenots en 1562)
      k.add('plain', new THREE.ShapeGeometry(pointedShape(0.7, 1.9), 6), { u: uf - 0.92, y: 4.6, v: bv, ry: -Math.PI / 2, color: 0x6c6253 });
    }
  }
  // Saint-Nizier : grand portail Renaissance en cul-de-four (Philibert
  // Delorme) — arc en plein cintre profond, caissons, voûte en quart de sphère
  if (niche) {
    const nw2 = 4.6, nh = 8.2;
    k.add('plain', new THREE.ShapeGeometry(roundShape(nw2 * 2, nh), 10), { u: uf - 0.05, y: 0, ry: -Math.PI / 2, color: 0x8c8070 });
    // coquille du cul-de-four : demi-disque clair à nervures rayonnantes
    k.add('plain', new THREE.CircleGeometry(nw2 - 0.1, 16, 0, Math.PI), { u: uf - 0.07, y: nh - nw2, ry: -Math.PI / 2, color: 0xcdbfa6 });
    for (let r = 1; r < 8; r++) {
      const a = (r / 8) * Math.PI;
      k.add('stone', new THREE.BoxGeometry(0.2, nw2 - 0.4, 0.18), {
        u: uf - 0.12, y: nh - nw2 + Math.sin(a) * (nw2 - 0.4) / 2, v: -Math.cos(a) * (nw2 - 0.4) / 2, rx: -(Math.PI / 2 - a), color: 0xbfb197,
      });
    }
    for (const d of [-nw2 - 0.5, nw2 + 0.5]) {
      k.add('stone', new THREE.CylinderGeometry(0.35, 0.4, nh - nw2, 10), { u: uf - 0.6, y: (nh - nw2) / 2, v: d, color: stone });
    }
  }
  pv.forEach((v, i) => {
    const w = portals === 1 ? 3.8 : i === 1 ? Math.min(3.8, 2 * (bvC - bwC) - 1.15) : Math.min(3, 2 * (fw - pvS) - 1.3);
    const h = w * 1.6;
    if (portals === 3) { const uf = uF - 1.2 - (i === 1 ? 0 : 0.2); // (22/12/2026) voussures qui s'enfoncent vers la porte, tympan, vantaux
      for (let r = 0; r < 3; r++) {
        const g = 0.5 - r * 0.17, q = 0.33 - r * 0.17, ep = 0.78 - r * 0.24;
        k.add('stone', new THREE.ExtrudeGeometry(anneauBrise(w + g * 2, h + g, w + Math.max(0, q) * 2, h + Math.max(0, q)), { depth: ep, bevelEnabled: false, curveSegments: 6 }), {
          u: uf, y: 0, v, ry: -Math.PI / 2, color: r % 2 ? 0xc9bb9c : stone,
        });
      }
      const D = i === 1 && ouvert ? { d: ouvert.demi / k.k, h: (ouvert.h + 0.16) / k.kh } : { d: w * 0.36, h: h * 0.6 };
      const T = pointedShape(w, h), n = new THREE.Path();
      n.moveTo(-D.d, 0.002); n.lineTo(-D.d, D.h); n.lineTo(D.d, D.h); n.lineTo(D.d, 0.002); n.closePath(); T.holes.push(n);
      k.add('stone', new THREE.ShapeGeometry(T, 6), { u: uf - 0.05, y: 0, v, ry: -Math.PI / 2, color: 0xd8ccb2 });
      k.box('stone', uf - 0.2, uf, D.h, D.h + 0.22, v - D.d - 0.12, v + D.d + 0.12, 0xbfb092);
      // scènes du tympan : trois figures en relief sous l'arc
      for (const d of [-0.9, 0, 0.9]) k.add('stone', new THREE.CapsuleGeometry(0.11, d ? 0.3 : 0.5, 3, 6), { u: uf - 0.08, y: D.h + (d ? 0.48 : 0.6), v: v + d * w * 0.24, color: 0xcbbd9f });
      if (!(i === 1 && ouvert)) {
        k.box('plain', uf - 0.03, uf + 0.05, 0, D.h, v - D.d, v + D.d, 0x4a3524);
        k.box('plain', uf - 0.07, uf - 0.02, 0, D.h, v - 0.03, v + 0.03, 0x241a12);
        for (const f of [0.18, 0.5, 0.82]) k.box('plain', uf - 0.06, uf - 0.02, D.h * f, D.h * f + 0.06, v - D.d + 0.06, v + D.d - 0.06, 0x2a2320);
      }
      k.add('stone', gableGeo(w + 1.0, h * 0.3 + 1.5, 0.3), { u: uf + 0.1, y: h * 0.7, v, ry: -Math.PI / 2, color: 0xe2d6bc });
      // médaillons sculptés des ébrasements (la vraie façade en compte des centaines)
      for (const sd of [-1, 1]) for (let c = 0; c < 2; c++) for (let l = 0; l < 6; l++) k.add('stone', new THREE.CylinderGeometry(0.075, 0.085, 0.03, 8), { u: uf - 0.8 + c * 0.24, y: 0.3 + l * 0.3, v: v + sd * (w / 2 + 0.415 - c * 0.17), rz: Math.PI / 2, color: 0xbfb092 });
      return;
    }
    for (let r = 0; r < 3; r++) {
      const ww = w + (2 - r) * 0.5, hh = h + (2 - r) * 0.45;
      k.add('stone', new THREE.ExtrudeGeometry(pointedShape(ww, hh), { depth: 0.22, bevelEnabled: false, curveSegments: 6 }), {
        u: uf - r * 0.22, y: 0, v, ry: -Math.PI / 2, color: r % 2 ? 0xd2c6ac : stone,
      });
    }
    // vantaux de chêne cloutés (au lieu d'un vide noir)
    k.add('plain', new THREE.ShapeGeometry(pointedShape(w - 0.25, h - 0.2), 6), { u: uf - 0.68, y: 0, v, ry: -Math.PI / 2, color: 0x4a3524 });
    k.box('plain', uf - 0.72, uf - 0.66, 0, h - 0.9, v - 0.05, v + 0.05, 0x241a12);
    k.box('plain', uf - 0.72, uf - 0.66, h * 0.32, h * 0.32 + 0.1, v - (w - 0.4) / 2, v + (w - 0.4) / 2, 0x241a12);
    if (!niche) k.add('stone', gableGeo(w + 1.4, 2, 0.5), { u: uf - 0.3, y: h + 0.5, v, ry: -Math.PI / 2, color: stone });
  });
  // tours de façade : carrées et tronquées à balustrade (Saint-Jean) ou
  // coiffées d'une flèche à clochetons (Saint-Nizier). Demi-côté `th`
  // proportionné à la façade (Saint-Jean : tours de ~8 m, façade de 30 m)
  const th = Math.min(2.6, fw * 0.27) - (ouvert ? 0.1 : 0), tb = ouvert ? uF + 3.6 : uF + 4; // (ouvert : rien ne dépasse dans la nef)
  for (const s of [-1, 1]) {
    const tv = s * (fw - th);
    k.box('stone', uf - 0.2, tb, -3, tower, tv - th, tv + th, stone, plein);
    k.box('stone', uf - 0.4, uF + 4.2, tower - 5.2, tower - 4.8, tv - th - 0.2, tv + th + 0.2, stone);
    k.box('stone', uf - 0.4, tb + 0.2, tower * 0.45 - 0.2, tower * 0.45 + 0.2, tv - th - 0.2, tv + th + 0.2, stone);
    for (const d of [-1, 1]) {
      k.add('plain', new THREE.ShapeGeometry(pointedShape(th * 0.42, 3.2), 6), {
        u: uf - 0.23, y: tower - 4.5, v: tv + d * th * 0.46, ry: -Math.PI / 2, color: DARK,
      });
      k.add('plain', new THREE.ShapeGeometry(pointedShape(th * 0.34, 2.4), 6), {
        u: uf - 0.23, y: tower * 0.45 + 1.2, v: tv + d * th * 0.46, ry: -Math.PI / 2, color: 0x4a4339,
      });
    }
    const tc = (uf - 0.2 + uF + 4) / 2;
    if (spire) {
      // flèche nord de Saint-Nizier en BRIQUE ROSE (XVe s.), sud en pierre (1856)
      const sc = spireTint && s < 0 ? spireTint : stone;
      k.add('stone', new THREE.ConeGeometry(th * 0.8, spire, 8), { u: tc, y: tower + spire / 2, v: tv, ry: Math.PI / 8, color: sc });
      // lucarnes de flèche et galerie à la base
      for (let q = 0; q < 4; q++) {
        const a = (q * Math.PI) / 2;
        k.add('stone', gableGeo(th * 0.5, 1.8, 0.4), { u: tc + Math.sin(a) * th * 0.67, y: tower + 2.4, v: tv + Math.cos(a) * th * 0.67, ry: a, color: sc });
      }
      k.box('stone', tc - th - 0.15, tc + th + 0.15, tower - 0.2, tower + 0.5, tv - th - 0.15, tv + th + 0.15, stone);
      for (const [du, dvv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        k.add('stone', new THREE.ConeGeometry(0.45, 2.6, 4), { u: tc + du * th * 0.85, y: tower + 1.3, v: tv + dvv * th * 0.85, color: stone });
      }
      k.add('gold', new THREE.BoxGeometry(0.16, 1.5, 0.16), { u: tc, y: tower + spire + 0.6, v: tv });
      k.add('gold', new THREE.BoxGeometry(0.16, 0.16, 0.9), { u: tc, y: tower + spire + 0.8, v: tv });
    } else {
      // terrasse à balustrade ajourée (Saint-Jean)
      k.box('stone', uf - 0.4, uF + 4.2, tower, tower + 0.35, tv - th - 0.2, tv + th + 0.2, stone);
      const n = Math.max(3, Math.round((2 * th) / 0.55));
      for (let q = 0; q <= n; q++) {
        const off = -th - 0.05 + ((2 * th + 0.1) * q) / n;
        for (const a2 of [uf - 0.3, uF + 4.1]) {
          k.box('stone', a2 - 0.12, a2 + 0.12, tower + 0.35, tower + 1.2, tv + off - 0.12, tv + off + 0.12, stone);
        }
      }
      const nu = Math.max(3, Math.round((uF + 4.4 - uf) / 0.55));
      for (let q = 0; q <= nu; q++) {
        const bb = uf - 0.3 + ((uF + 4.4 - uf) * q) / nu;
        for (const sv of [-1, 1]) k.box('stone', bb - 0.12, bb + 0.12, tower + 0.35, tower + 1.2, tv + sv * (th + 0.1) - 0.12, tv + sv * (th + 0.1) + 0.12, stone);
      }
      k.box('stone', uf - 0.4, uF + 4.2, tower + 1.2, tower + 1.45, tv - th - 0.2, tv + th + 0.2, stone);
      k.box('slate', tc - th * 0.7, tc + th * 0.7, tower, tower + 0.9, tv - th * 0.7, tv + th * 0.7, SLATE);
    }
  }
}

function buildSaintJean(k, fr) {
  gothicChurch(k, Math.min(fr.L, 48), Math.min(fr.W, 22), { transept: true, nave: 18, aisle: 9.5, tower: 23.5, frontHalf: fr.frontHalf, ouvert: PORTE });
}

function buildSaintNizier(k, fr) {
  gothicChurch(k, Math.min(fr.L, 44), Math.min(fr.W, 19), {
    stone: 0xe0cdb4, nave: 16, aisle: 8.5, tower: 22, spire: 17, roof: SLATE, roofH: 5.5, portals: 1,
    spireTint: 0xc98f7a, niche: true,
  });
}

// Hôtel de Ville : quadrilatère à cour d'honneur, beffroi face aux Terreaux
// (u négatif = ouest), façade de Mansart côté Comédie
// ÉGLISE À CLOCHER-PORCHE (11/12/2026) : Saint-Paul et Ainay (romanes),
// Saint-Georges (néogothique de Bossan). Nef et bas-côtés, baies en plein
// cintre (ou brisées), abside en hémicycle, clocher-porche au milieu de la
// façade, tour-lanterne à la croisée. Repère réduit (Kit agrandit ×K, ×KH).
const BRICK = 0xb8735a;
function porchChurch(k, L, W, o) {
  const {
    stone = 0xe6d8bf, nave = 11, aisle = 6.5, roof = TILE_ROOF, gothic = false,
    tower = 14, tw = 3.2, spire = 'pyramide', spireH = 6, spireTint = null,
    lantern = null, brick = false, towerAt = 'porche', couronne = false,
  } = o;
  // towerAt 'chevet' : clocher dressé sur le chœur, juste avant l'abside
  // (Saint-Georges : abside, chœur et clocher bâtis d'abord, 1844-1859 ; la
  // nef et la façade sans tour viennent en 1869)
  const chevetTower = towerAt === 'chevet';
  const arch = gothic ? pointedShape : roundShape;
  const uF = -L / 2 + 1.5;                   // nu de la façade
  const uA = L / 2 - Math.min(W * 0.4, 6);   // départ de l'abside
  const nw = Math.min(W * 0.46, 7.5), ow = W / 2 - 0.8;
  // bas-côtés + appentis
  k.box('stone', uF, uA, -3, aisle, -ow, ow, stone, { collide: true });
  const pw = ow - nw / 2 + 0.6;
  for (const s of [-1, 1]) {
    k.add('slate', new THREE.BoxGeometry(uA - uF, 0.3, pw / Math.cos(0.3)), {
      u: (uF + uA) / 2, y: aisle + Math.tan(0.3) * pw / 2, v: s * (nw / 2 + pw / 2 - 0.3), rx: s * 0.3, color: roof,
    });
  }
  // nef haute, toit, corniche à modillons
  k.box('stone', uF, uA + 0.4, aisle - 1, nave, -nw / 2, nw / 2, stone, { collide: true });
  k.add('slate', roofGeo(uA - uF, nw + 0.8, 2.8, 0), { u: (uF + uA) / 2, y: nave, color: roof });
  k.box('stone', uF, uA + 0.4, nave - 0.35, nave, -nw / 2 - 0.25, nw / 2 + 0.25, stone);
  // travées : lésènes, baies (claire-voie et bas-côtés)
  const bay = 4;
  const nb = Math.max(2, Math.floor((uA - uF - 2) / bay));
  for (let i = 0; i <= nb; i++) {
    const u = uF + 1 + i * ((uA - uF - 2) / nb);
    for (const s of [-1, 1]) {
      k.box('stone', u - 0.3, u + 0.3, -1, aisle - 0.2, s * ow - 0.2, s * ow + 0.25, stone);
      if (i < nb) {
        const um = u + (uA - uF - 2) / nb / 2;
        const g1 = gothic ? lancet(1.3, 3.6) : roundLancet(1.2, 3.0);
        const g2 = gothic ? lancet(1.4, 3.4) : roundLancet(1.2, 2.6);
        k.add('glass', g1, { u: um, y: aisle + 0.6, v: s * (nw / 2 + 0.05), ry: s > 0 ? 0 : Math.PI, keepUV: true });
        k.add('glass', g2, { u: um, y: 2, v: s * (ow + 0.05), ry: s > 0 ? 0 : Math.PI, keepUV: true });
      }
    }
  }
  // chevet : abside en hémicycle + absidioles
  const ra = nw / 2 + 0.2;
  k.add('stone', new THREE.CylinderGeometry(ra, ra, nave + 2.5, 14, 1, false, 0, Math.PI), { u: uA, y: (nave - 3) / 2 + 0.25, color: stone });
  k.add('slate', new THREE.ConeGeometry(ra + 0.4, 2.6, 14, 1, false, 0, Math.PI), { u: uA, y: nave - 0.5 + 1.3, color: roof });
  for (const s of [-1, 1]) {
    k.add('stone', new THREE.CylinderGeometry(1.8, 1.8, aisle + 2, 10, 1, false, 0, Math.PI), { u: uA, y: (aisle - 3) / 2 + 0.5, v: s * (ow - 1.8), color: stone });
    k.add('slate', new THREE.ConeGeometry(2.1, 1.6, 10, 1, false, 0, Math.PI), { u: uA, y: aisle - 1 + 0.8, v: s * (ow - 1.8), color: roof });
  }
  k.solid(uA, uA + ra, -3, nave, -ra * 0.8, ra * 0.8);
  for (let i = 0; i < 3; i++) {
    const t = ((i + 1) * Math.PI) / 4;
    const g = gothic ? lancet(1.1, 3.6) : roundLancet(1.0, 3.0);
    k.add('glass', g, { u: uA + Math.sin(t) * (ra + 0.05), y: 3.5, v: Math.cos(t) * (ra + 0.05), ry: t, keepUV: true });
  }

  // façade : mur, pignon, portails latéraux
  k.box('stone', uF - 0.6, uF + 0.4, -3, nave + 0.4, -ow, ow, stone, { collide: true });
  k.add('stone', gableGeo(W - 1.2, 3.4, 0.8), { u: uF - 0.2, y: nave + 0.4, ry: -Math.PI / 2, color: stone });
  for (const s of [-1, 1]) {
    const v = s * (tw + (ow - tw) / 2);
    k.add('stone', new THREE.ExtrudeGeometry(arch(2.6, 3.8), { depth: 0.3, bevelEnabled: false, curveSegments: 6 }), { u: uF - 0.6, y: 0, v, ry: -Math.PI / 2, color: 0xd2c6ac });
    k.add('plain', new THREE.ShapeGeometry(arch(2.0, 3.4), 6), { u: uF - 0.92, y: 0, v, ry: -Math.PI / 2, color: 0x4a3a2a });
    k.add('glass', gothic ? lancet(1.1, 2.6) : roundLancet(1.0, 2.2), { u: uF - 0.62, y: 5.2, v, ry: -Math.PI / 2, keepUV: true });
  }

  // clocher-porche (ou clocher du chœur)
  const tu0 = chevetTower ? uA - 0.6 - 2 * tw : uF - 2.6;
  const tu1 = chevetTower ? uA - 0.6 : uF + 2.2, tc = (tu0 + tu1) / 2;
  k.box('stone', tu0, tu1, chevetTower ? nave - 2 : -3, tower, -tw, tw, stone, { collide: !chevetTower });
  if (chevetTower) {
    // façade sans tour : grand portail au milieu, rose au-dessus
    for (let r = 0; r < 3; r++) {
      k.add('stone', new THREE.ExtrudeGeometry(arch(3.6 - r * 0.45, 5.6 - r * 0.3), { depth: 0.25, bevelEnabled: false, curveSegments: 8 }), {
        u: uF - 0.85 + r * 0.25, y: 0, ry: -Math.PI / 2, color: r % 2 ? 0xd2c6ac : stone,
      });
    }
    k.add('plain', new THREE.ShapeGeometry(arch(2.4, 4.6), 8), { u: uF - 0.62, y: 0, ry: -Math.PI / 2, color: 0x4a3524 });
    k.add('glass', new THREE.CircleGeometry(Math.min(2.2, nw * 0.3), 20), { u: uF - 0.62, y: nave - 3.2, ry: -Math.PI / 2 });
    k.add('stone', new THREE.RingGeometry(Math.min(2.2, nw * 0.3), Math.min(2.2, nw * 0.3) + 0.35, 20), { u: uF - 0.64, y: nave - 3.2, ry: -Math.PI / 2, color: 0xd2c6ac });
  }
  // porche ouvert : arc + vantaux au fond
  for (let r = 0; r < (chevetTower ? 0 : 3); r++) {
    k.add('stone', new THREE.ExtrudeGeometry(arch(3.4 - r * 0.45, 5.2 - r * 0.3), { depth: 0.25, bevelEnabled: false, curveSegments: 8 }), {
      u: tu0 - 0.25 + r * 0.25, y: 0, ry: -Math.PI / 2, color: r % 2 ? 0xd2c6ac : stone,
    });
  }
  if (!chevetTower) k.add('plain', new THREE.ShapeGeometry(arch(2.2, 4.4), 8), { u: tu0 - 0.27 + 0.75, y: 0, ry: -Math.PI / 2, color: 0x3f2f22 });
  // étages : cordons, baies géminées sur les trois faces libres
  const levels = chevetTower ? [(nave + 1.4) / tower, 0.8] : gothic ? [0.42, 0.66] : [0.45, 0.7];
  for (const f of levels) {
    const y = tower * f;
    k.box('stone', tu0 - 0.15, tu1 + 0.15, y - 0.25, y, -tw - 0.15, tw + 0.15, stone);
    if (brick) k.box('plain', tu0 - 0.06, tu1 + 0.06, y + 0.25, y + 0.55, -tw - 0.06, tw + 0.06, BRICK);
    for (const d of [-0.75, 0.75]) {
      const g = new THREE.ShapeGeometry(arch(0.85, 2.4), 6);
      k.add('plain', g, { u: tu0 - 0.02, y: y + 0.7, v: d, ry: -Math.PI / 2, color: DARK });
      if (chevetTower) k.add('plain', g, { u: tu1 + 0.02, y: y + 0.7, v: d, ry: Math.PI / 2, color: DARK });
      for (const s of [-1, 1]) k.add('plain', g, { u: tc + d, y: y + 0.7, v: s * (tw + 0.02), ry: s > 0 ? 0 : Math.PI, color: DARK });
    }
  }
  if (brick) {
    // décor de briques en losanges et damier (clocher d'Ainay)
    for (const yy of [tower * 0.32, tower * 0.88]) {
      for (let q = -2; q <= 2; q++) {
        k.add('plain', new THREE.BoxGeometry(0.5, 0.5, 0.06), { u: tu0 - 0.04, y: yy, v: q * 1.1, rx: Math.PI / 4, ry: -Math.PI / 2, color: BRICK });
      }
    }
  }
  const top = tower;
  k.box('stone', tu0 - 0.25, tu1 + 0.25, top - 0.3, top + 0.2, -tw - 0.25, tw + 0.25, stone);
  const sc = spireTint ?? stone;
  if (spire === 'pyramide') {
    // pyramide de pierre et ses quatre pyramidions d'angle (Ainay)
    k.add('stone', new THREE.ConeGeometry(tw * 1.25, spireH, 4), { u: tc, y: top + spireH / 2, ry: Math.PI / 4, color: sc });
    for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      k.add('stone', new THREE.ConeGeometry(0.75, 2.4, 4), { u: tc + du * (tw - 0.5), y: top + 1.2, v: dv * (tw - 0.5), ry: Math.PI / 4, color: sc });
    }
  } else {
    // flèche octogonale (Saint-Paul : bois et ardoise, 1875 ; Saint-Georges :
    // pierre ajourée de Bossan) et clochetons
    k.add(spireTint ? 'slate' : 'stone', new THREE.ConeGeometry(tw * 0.85, spireH, 8), { u: tc, y: top + spireH / 2, ry: Math.PI / 8, color: sc });
    for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      k.add('stone', new THREE.ConeGeometry(0.4, 2.8, 4), { u: tc + du * (tw - 0.3), y: top + 1.4, v: dv * (tw - 0.3), color: stone });
    }
    for (let q = 0; q < 4; q++) {
      const a = (q * Math.PI) / 2;
      k.add('stone', gableGeo(tw * 0.6, 2.2, 0.35), { u: tc + Math.sin(a) * tw * 0.72, y: top + 0.2, v: Math.cos(a) * tw * 0.72, ry: a, color: stone });
    }
    if (couronne) { // couronne de pierre ajourée aux deux tiers de la flèche, balustrade et pinacles d'angle (photo de Polo, 26/12/2026)
      const yc = top + spireH * 0.6, r = tw * 0.85 * 0.4 + 0.24;
      for (const [y, h] of [[yc - 0.12, 0.16], [yc + 0.62, 0.1]]) k.add('stone', new THREE.CylinderGeometry(r + 0.06, r, h, 8), { u: tc, y, ry: Math.PI / 8, color: 0xfaf4e6 });
      for (let q = 0; q < 8; q++) { const a = (q * Math.PI) / 4, u = tc + Math.sin(a) * r, v = Math.cos(a) * r;
        k.add('stone', gableGeo(0.55, 0.62, 0.1), { u, y: yc + 0.62, v, ry: a, color: 0xfaf4e6 }); for (const s of [-1, 1]) k.add('stone', new THREE.BoxGeometry(0.08, 0.72, 0.08), { u: u + Math.cos(a) * s * 0.17, y: yc + 0.26, v: v - Math.sin(a) * s * 0.17, ry: a, color: 0xfaf4e6 });
        const b = a + Math.PI / 8, R = r * 1.12; k.add('stone', new THREE.ConeGeometry(0.11, 1.9, 4), { u: tc + Math.sin(b) * R, y: yc + 0.75, v: Math.cos(b) * R, ry: b, color: 0xfaf4e6 }); }
      for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2; for (let j = -5; j <= 5; j++) k.add('stone', new THREE.BoxGeometry(0.1, 0.6, 0.1), { u: tc + Math.sin(a) * tw + Math.cos(a) * j * tw / 5.5, y: top + 0.5, v: Math.cos(a) * tw - Math.sin(a) * j * tw / 5.5, color: stone }); k.add('stone', new THREE.BoxGeometry(tw * 2, 0.12, 0.2), { u: tc + Math.sin(a) * tw, y: top + 0.85, v: Math.cos(a) * tw, ry: a, color: stone }); }
      for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.add('stone', new THREE.BoxGeometry(0.5, 2.2, 0.5), { u: tc + du * (tw - 0.15), y: top + 1.1, v: dv * (tw - 0.15), color: stone }); k.add('stone', new THREE.ConeGeometry(0.42, 2.4, 4), { u: tc + du * (tw - 0.15), y: top + 3.4, v: dv * (tw - 0.15), ry: Math.PI / 4, color: 0xfaf4e6 }); }
    }
    k.add('gold', new THREE.BoxGeometry(0.14, 1.3, 0.14), { u: tc, y: top + spireH + 0.5 });
    k.add('gold', new THREE.BoxGeometry(0.14, 0.14, 0.8), { u: tc, y: top + spireH + 0.7 });
  }

  // tour-lanterne de la croisée
  if (lantern) {
    const lu = uA - 3.2, lr = Math.min(nw / 2 + 0.6, 4);
    if (lantern === 'octo') {
      // Saint-Paul : deux étages octogonaux en retrait + lanternon (1833)
      k.add('stone', new THREE.CylinderGeometry(lr, lr, 4, 8).rotateY(Math.PI / 8), { u: lu, y: nave + 2, color: stone });
      k.add('stone', new THREE.CylinderGeometry(lr - 0.7, lr - 0.7, 3.2, 8).rotateY(Math.PI / 8), { u: lu, y: nave + 5.6, color: stone });
      for (const [y, r, h] of [[nave + 1.6, lr, 2.2], [nave + 5.2, lr - 0.7, 1.9]]) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4, ap = r * Math.cos(Math.PI / 8) + 0.03;
          k.add('plain', new THREE.ShapeGeometry(roundShape(0.7, h), 6), { u: lu + Math.sin(a) * ap, y, v: Math.cos(a) * ap, ry: a, color: DARK });
        }
      }
      k.add('slate', new THREE.ConeGeometry(lr - 0.4, 1.6, 8).rotateY(Math.PI / 8), { u: lu, y: nave + 8.0, color: roof });
      k.add('stone', new THREE.CylinderGeometry(0.6, 0.7, 1.6, 8), { u: lu, y: nave + 9.4, color: stone });
      k.add('slate', new THREE.ConeGeometry(0.85, 1.4, 8), { u: lu, y: nave + 10.9, color: roof });
    } else {
      // Ainay : lanterne carrée, arcatures, toit en pavillon bas
      k.box('stone', lu - lr * 0.8, lu + lr * 0.8, nave - 1, nave + 3.6, -lr * 0.8, lr * 0.8, stone);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        for (const d of [-0.9, 0.9]) {
          const tx = Math.cos(a), tz = -Math.sin(a);
          k.add('plain', new THREE.ShapeGeometry(roundShape(0.7, 1.8), 6), {
            u: lu + Math.sin(a) * (lr * 0.8 + 0.02) + tx * d, y: nave + 1.0, v: Math.cos(a) * (lr * 0.8 + 0.02) + tz * d, ry: a, color: DARK,
          });
        }
      }
      if (brick) k.box('plain', lu - lr * 0.8 - 0.05, lu + lr * 0.8 + 0.05, nave + 3.0, nave + 3.3, -lr * 0.8 - 0.05, lr * 0.8 + 0.05, BRICK);
      k.add('slate', new THREE.ConeGeometry(lr * 1.2, 2.2, 4), { u: lu, y: nave + 3.6 + 1.1, ry: Math.PI / 4, color: roof });
    }
  }
}

function buildSaintPaul(k, fr) {
  porchChurch(k, Math.min(fr.L, 32), Math.min(fr.W, 15), {
    stone: 0xe2d4b8, nave: 11, aisle: 6.5, tower: 15, tw: 2.6, spire: 'fleche', spireH: 13, spireTint: SLATE,
    lantern: 'octo', couronne: true,
  });
}

function buildSaintGeorges(k, fr) {
  porchChurch(k, Math.min(fr.L, 30), Math.min(fr.W, 13), {
    stone: 0xe4ddd0, nave: 12, aisle: 7, gothic: true, tower: 22, tw: 2.4, spire: 'fleche', spireH: 18,
    roof: SLATE, spireTint: 0x5f6672, // pierre claire, flèche gris ardoise
    towerAt: 'chevet', // clocher au bord de l'eau, sur le chœur (vu par Polo)
  });
}

function buildAinay(k, fr) {
  porchChurch(k, Math.min(fr.L, 32), Math.min(fr.W, 17), {
    stone: 0xd8c7a8, nave: 9.5, aisle: 6, tower: 13.2, tw: 2.8, spire: 'pyramide', spireH: 5.7,
    lantern: 'carre', brick: true,
  });
}

// FAÇADE CLASSIQUE EN PIERRE DE TAILLE (21/12/2026, « encore plus proche de
// la vraie ville ») : l'Hôtel de Ville était un pavé blanc à fenêtres bleues
// peintes. Un pan de mur F = { axis: 'u' | 'v' (axe de la normale), sign,
// n (plan du mur), t0, t1 (le long), top (corniche) } en repère du monument ;
// tout le dessin est écrit en MÈTRES RÉELS : rez-de-chaussée à refends percé
// de baies cintrées, étage noble à chambranles et frontons alternés,
// second étage, pilastres entre les travées, corniche et balustrade.
// `skip(t)` (m réels, centre de travée) laisse une travée nue (porte).
function classicFront(k, F, { skip = null, bays = null } = {}) {
  const KK = k.k, KH = k.kh;
  const STONE = 0xe6d9bd, LIGHT = 0xf1e7d0, JOINT = 0xb3a68c, FRAME = 0xd9d4c8;
  const N = F.n * KK, t0 = F.t0 * KK, t1 = F.t1 * KK, Ht = F.top * KH, len = t1 - t0;
  const s = Ht / 21.7; // niveaux réglés pour un corps de 21,7 m
  const pb = (key, a, b, y0, y1, d0, d1, color) => {
    if (F.axis === 'u') k.box(key, (N + F.sign * d0) / KK, (N + F.sign * d1) / KK, y0 / KH, y1 / KH, a / KK, b / KK, color);
    else k.box(key, a / KK, b / KK, y0 / KH, y1 / KH, (N + F.sign * d0) / KK, (N + F.sign * d1) / KK, color);
  };
  const ry = F.axis === 'u' ? F.sign * Math.PI / 2 : (F.sign > 0 ? 0 : Math.PI);
  const planeG = (key, g, t, y, d, color = 0xffffff, keepUV = true) => {
    g.scale(1 / KK, 1 / KH, 1);
    const o = F.axis === 'u' ? { u: (N + F.sign * d) / KK, y: y / KH, v: t / KK } : { u: t / KK, y: y / KH, v: (N + F.sign * d) / KK };
    k.add(key, g, { ...o, ry, color, keepUV });
  };
  const y1 = 6.0 * s, y2 = 13.0 * s, y3 = 18.6 * s;
  // soubassement, cordons, entablement, corniche, balustrade
  pb('stone', t0, t1, 0, 0.9, 0, 0.16, STONE);
  pb('stone', t0, t1, y1 - 0.35, y1, 0, 0.24, LIGHT);
  pb('stone', t0, t1, y2 - 0.28, y2, 0, 0.16, LIGHT);
  pb('stone', t0, t1, y3, y3 + 0.3, 0, 0.18, LIGHT);
  pb('stone', t0 - 0.3, t1 + 0.3, Ht - 0.95, Ht - 0.5, 0, 0.32, LIGHT);
  pb('stone', t0 - 0.5, t1 + 0.5, Ht - 0.5, Ht, 0, 0.6, LIGHT);
  pb('stone', t0, t1, Ht, Ht + 0.22, 0.02, 0.42, LIGHT);
  pb('plain', t0, t1, Ht + 0.22, Ht + 0.98, 0.16, 0.26, 0xcfc3a8); // balustres (bandeau ajouré de loin)
  pb('stone', t0, t1, Ht + 0.98, Ht + 1.16, 0.06, 0.4, LIGHT);
  // refends du rez-de-chaussée
  for (let y = 1.5; y < y1 - 0.6; y += 0.64) pb('plain', t0, t1, y, y + 0.06, 0, 0.012, JOINT);
  const n = bays ?? Math.max(1, Math.round(len / 3.7)), w = len / n;
  for (let i = 0; i <= n; i++) {
    // pilastres de l'étage noble au second, dés de balustrade au-dessus
    const tb = t0 + i * w, a = Math.max(t0, tb - 0.36), b = Math.min(t1, tb + 0.36);
    pb('stone', a, b, y1, y3, 0, 0.17, LIGHT);
    pb('stone', a - 0.08, b + 0.08, y3 - 0.42, y3, 0, 0.24, LIGHT);
    pb('stone', a - 0.06, b + 0.06, y1, y1 + 0.4, 0, 0.22, LIGHT);
    pb('stone', a, b, Ht + 0.2, Ht + 1.2, 0.04, 0.42, LIGHT);
  }
  for (let i = 0; i < n; i++) {
    const tc = t0 + (i + 0.5) * w;
    if (skip?.(tc)) continue;
    const ww = Math.min(1.7, w * 0.46);
    // rez-de-chaussée : baie cintrée, appui, archivolte en léger relief
    const ha = 3.9 * s;
    planeG('stone', new THREE.ShapeGeometry(roundShape(ww + 0.5, ha + 0.25), 8), tc, 1.0, 0.03, LIGHT, false);
    planeG('vitre', normUV(new THREE.ShapeGeometry(roundShape(ww, ha), 8)), tc, 1.0, 0.05);
    pb('stone', tc - ww / 2 - 0.25, tc + ww / 2 + 0.25, 0.82, 1.0, 0, 0.2, LIGHT);
    pb('plain', tc - 0.035, tc + 0.035, 1.0, 1.0 + ha - ww / 2, 0.05, 0.09, FRAME);
    pb('plain', tc - ww / 2, tc + ww / 2, 1.0 + ha - ww / 2 - 0.035, 1.0 + ha - ww / 2 + 0.035, 0.05, 0.09, FRAME);
    // étage noble : grande croisée, chambranle, fronton triangulaire ou cintré
    const n0 = y1 + 0.9 * s, n1 = y1 + 5.3 * s;
    planeG('vitre', normUV(new THREE.PlaneGeometry(ww, n1 - n0).translate(0, (n1 - n0) / 2, 0)), tc, n0, 0.04);
    pb('stone', tc - ww / 2 - 0.22, tc - ww / 2, n0, n1, 0, 0.13, LIGHT);
    pb('stone', tc + ww / 2, tc + ww / 2 + 0.22, n0, n1, 0, 0.13, LIGHT);
    pb('stone', tc - ww / 2 - 0.34, tc + ww / 2 + 0.34, n1, n1 + 0.3, 0, 0.2, LIGHT);
    pb('stone', tc - ww / 2 - 0.3, tc + ww / 2 + 0.3, n0 - 0.2, n0, 0, 0.26, LIGHT);
    if (i % 2 === 0) planeG('stone', gableGeo(ww + 0.9, 0.62, 0.22), tc, n1 + 0.3, 0.1, LIGHT, false);
    else {
      const c = (ww + 0.9) / 2, arc = new THREE.Shape();
      arc.moveTo(-c, 0); arc.quadraticCurveTo(0, 1.1, c, 0); arc.closePath();
      planeG('stone', new THREE.ExtrudeGeometry(arc, { depth: 0.22, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.11), tc, n1 + 0.3, 0.1, LIGHT, false);
    }
    pb('plain', tc - 0.035, tc + 0.035, n0, n1, 0.04, 0.08, FRAME);
    pb('plain', tc - ww / 2, tc + ww / 2, n0 + (n1 - n0) * 0.72 - 0.035, n0 + (n1 - n0) * 0.72 + 0.035, 0.04, 0.08, FRAME);
    // second étage : croisée plus basse, encadrement plat
    const m0 = y2 + 0.9 * s, m1 = y2 + 4.1 * s, w2 = ww * 0.9;
    planeG('vitre', normUV(new THREE.PlaneGeometry(w2, m1 - m0).translate(0, (m1 - m0) / 2, 0)), tc, m0, 0.04);
    pb('stone', tc - w2 / 2 - 0.18, tc - w2 / 2, m0, m1, 0, 0.1, LIGHT);
    pb('stone', tc + w2 / 2, tc + w2 / 2 + 0.18, m0, m1, 0, 0.1, LIGHT);
    pb('stone', tc - w2 / 2 - 0.26, tc + w2 / 2 + 0.26, m1, m1 + 0.24, 0, 0.15, LIGHT);
    pb('stone', tc - w2 / 2 - 0.24, tc + w2 / 2 + 0.24, m0 - 0.16, m0, 0, 0.2, LIGHT);
    pb('plain', tc - 0.03, tc + 0.03, m0, m1, 0.04, 0.08, FRAME);
  }
}

// Toit « à l'impériale » des pavillons (profil en cloche à 4 pans, arêtes
// dans les angles) : hw = demi-côté, h = hauteur
function imperialRoof(hw, h) {
  const prof = [[1.0, 0], [1.04, 0.08], [0.98, 0.24], [0.82, 0.44], [0.58, 0.64], [0.36, 0.8], [0.24, 0.92], [0.2, 1]];
  const pts = prof.map(([a, b]) => new THREE.Vector2(a * hw * Math.SQRT2, b * h));
  pts.push(new THREE.Vector2(0.001, h));
  // facettes franches : les normales lissées d'un tour à 4 pans en faisaient une bulle
  const g = new THREE.LatheGeometry(pts, 4).rotateY(Math.PI / 4).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

function buildHotelDeVille(k, fr) {
  const L = Math.min(fr.L, 66), W = Math.min(fr.W, 34);
  const H = 13, WING = 8;
  const u0 = -L / 2, u1 = L / 2, v0 = -W / 2, v1 = W / 2;
  const C = 0xe6d9bd; // pierre dorée claire (le corps était blanc, fenêtres peintes)
  const wing = (a0, a1, b0, b1, h = H) => {
    k.box('stone', a0, a1, -3, h, b0, b1, C, { collide: true });
    // toit d'ardoise à brisis (mansarde) : prisme bas à croupes
    const along = a1 - a0 >= b1 - b0;
    const len = along ? a1 - a0 : b1 - b0, wid = along ? b1 - b0 : a1 - a0;
    k.add('slate', roofGeo(len + 0.6, wid + 0.6, 3.6, wid / 2), {
      u: (a0 + a1) / 2, y: h, v: (b0 + b1) / 2, ry: along ? 0 : Math.PI / 2, color: SLATE,
    });
  };
  wing(u0, u0 + WING + 2, v0, v1, H + 1);         // aile des Terreaux (plus haute)
  wing(u1 - WING, u1, v0, v1);                    // aile de la Comédie
  wing(u0 + WING + 2, u1 - WING, v0, v0 + WING);  // aile nord
  wing(u0 + WING + 2, u1 - WING, v1 - WING, v1);  // aile sud
  // cour d'honneur pavée
  k.box('stone', u0 + WING + 2, u1 - WING, -0.2, 0.06, v0 + WING, v1 - WING, 0xb8b0a0);
  // pavillons d'angle coiffés à l'impériale, lanternon doré
  const PV = 4.6, PH = H + 2.5;
  for (const [a, b] of [[u0 + 4, v0 + 4], [u0 + 4, v1 - 4], [u1 - 4, v0 + 4], [u1 - 4, v1 - 4]]) {
    k.box('stone', a - PV, a + PV, -3, PH, b - PV, b + PV, C, { collide: true });
    k.add('slate', imperialRoof(PV + 0.1, 8.6), { u: a, y: PH + 0.7, v: b, color: SLATE });
    k.add('stone', new THREE.CylinderGeometry(0.6, 0.68, 1.3, 8), { u: a, y: PH + 9.9, v: b, color: 0xefe8d8 });
    k.add('gold', new THREE.ConeGeometry(0.55, 1.5, 8), { u: a, y: PH + 11.3, v: b });
  }
  // avant-corps central des Terreaux : porte cochère, horloge, beffroi
  const ub = u0 - 0.9;
  k.box('stone', ub, u0 + WING, -3, H + 3, -5.5, 5.5, C, { collide: true });
  k.add('plain', new THREE.ShapeGeometry(roundShape(3.4, 4.1), 8), { u: ub - 0.06, y: 0, ry: -Math.PI / 2, color: DARK }); // sous le cordon de l'étage noble
  // bas-relief équestre d'Henri IV (doré) au-dessus de la porte
  // dans un tympan cintré en creux — c'était un grand rectangle jaune
  k.add('stone', new THREE.ShapeGeometry(roundShape(5.2, 4.3), 10), { u: ub - 0.07, y: 5.0, ry: -Math.PI / 2, color: 0xf3ead6 });
  k.add('plain', new THREE.ShapeGeometry(roundShape(4.5, 3.8), 10), { u: ub - 0.1, y: 5.2, ry: -Math.PI / 2, color: 0xa39a84 });
  k.box('gold', ub - 0.2, ub - 0.11, 5.5, 7.6, -1.25, 1.25);
  // fronton triangulaire
  k.add('stone', gableGeo(11.6, 2.8, 1.2), { u: ub + 0.5, y: H + 3, ry: -Math.PI / 2, color: 0xeee6d4 });
  // FAÇADES en pierre de taille : les quatre côtés, pavillons en avant-corps
  const PO = 0.6, pe = 2 * PV - PO; // saillie des pavillons, leur largeur vue d'un côté
  // place des Terreaux (ouest) : pavillon, aile, avant-corps (porte au centre), aile, pavillon
  classicFront(k, { axis: 'u', sign: -1, n: u0 - PO, t0: v0 - PO, t1: v0 + pe, top: PH }, { bays: 3 });
  classicFront(k, { axis: 'u', sign: -1, n: u0, t0: v0 + pe, t1: -5.5, top: H + 1 });
  classicFront(k, { axis: 'u', sign: -1, n: ub, t0: -5.5, t1: 5.5, top: H + 3 }, { bays: 3, skip: (t) => Math.abs(t) < 1 });
  classicFront(k, { axis: 'u', sign: -1, n: u0, t0: 5.5, t1: v1 - pe, top: H + 1 });
  classicFront(k, { axis: 'u', sign: -1, n: u0 - PO, t0: v1 - pe, t1: v1 + PO, top: PH }, { bays: 3 });
  // place de la Comédie (est)
  classicFront(k, { axis: 'u', sign: 1, n: u1 + PO, t0: v0 - PO, t1: v0 + pe, top: PH }, { bays: 3 });
  classicFront(k, { axis: 'u', sign: 1, n: u1, t0: v0 + pe, t1: v1 - pe, top: H });
  classicFront(k, { axis: 'u', sign: 1, n: u1 + PO, t0: v1 - pe, t1: v1 + PO, top: PH }, { bays: 3 });
  // rues Puits-Gaillot (nord) et Joseph-Serlin (sud)
  for (const sg of [-1, 1]) {
    const nv = sg < 0 ? v0 : v1;
    classicFront(k, { axis: 'v', sign: sg, n: nv + sg * PO, t0: u0 - PO, t1: u0 + pe, top: PH }, { bays: 3 });
    classicFront(k, { axis: 'v', sign: sg, n: nv, t0: u0 + pe, t1: u1 - pe, top: H });
    classicFront(k, { axis: 'v', sign: sg, n: nv + sg * PO, t0: u1 - pe, t1: u1 + PO, top: PH }, { bays: 3 });
  }
  // beffroi : socle carré, horloge, tambour, dôme d'ardoise, lanterne
  const bu = u0 + 4.2;
  k.box('stone', bu - 3, bu + 3, H + 3, H + 9, -3, 3, 0xefe8d8, { collide: true });
  k.add('plain', new THREE.CircleGeometry(1.5, 24), { u: bu - 3.03, y: H + 6, ry: -Math.PI / 2, color: 0xf4f1e6 });
  k.add('gold', new THREE.TorusGeometry(1.55, 0.12, 4, 24), { u: bu - 3.05, y: H + 6, ry: -Math.PI / 2 });
  // aiguilles : l'heure du jeu (cycle de 10 min) — figées, c'est un décor
  k.add('plain', new THREE.BoxGeometry(0.08, 1.1, 0.14), { u: bu - 3.1, y: H + 6.4, rz: 0, color: 0x111111 });
  k.add('plain', new THREE.BoxGeometry(0.08, 0.14, 0.8), { u: bu - 3.1, y: H + 6, v: 0.3, color: 0x111111 });
  k.add('stone', new THREE.CylinderGeometry(2.4, 2.6, 3.2, 8), { u: bu, y: H + 10.6, color: 0xefe8d8 });
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) * Math.PI * 2) / 8;
    k.add('plain', new THREE.ShapeGeometry(roundShape(0.9, 2), 6), {
      u: bu + Math.sin(t) * 2.38, y: H + 9.4, v: Math.cos(t) * 2.38, ry: t, color: DARK,
    });
  }
  const dome = new THREE.SphereGeometry(2.7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  k.add('slate', dome, { u: bu, y: H + 12.2, color: SLATE });
  k.add('stone', new THREE.CylinderGeometry(0.7, 0.8, 2, 8), { u: bu, y: H + 15.6, color: 0xefe8d8 });
  k.add('gold', new THREE.ConeGeometry(0.75, 1.6, 8), { u: bu, y: H + 17.4 });
  k.add('gold', new THREE.SphereGeometry(0.3, 8, 6), { u: bu, y: H + 18.4 });
}

// PALAIS SAINT-PIERRE (musée des Beaux-Arts, 21/12/2026) : ancienne abbaye des
// Dames de Saint-Pierre, côté sud de la place des Terreaux — quatre ailes en
// pierre de taille autour d'un jardin-cloître (pelouses, allées en croix,
// bassin rond, statue), toits de tuiles bas derrière la balustrade, belvédère
// au milieu de la façade des Terreaux. C'était un pavé d'enduit à 163 sommets.
// u = est, v = sud : la place est côté −v.
function buildPalaisSaintPierre(k, fr) {
  const L = Math.min(fr.L, 56), W = Math.min(fr.W, 48);
  const H = 12, WING = 7.5;
  const u0 = -L / 2, u1 = L / 2, v0 = -W / 2, v1 = W / 2;
  const C = 0xe3d6ba, TILE = 0xa96b55;
  const wing = (a0, a1, b0, b1) => {
    k.box('stone', a0, a1, -3, H, b0, b1, C, { collide: true });
    const along = a1 - a0 >= b1 - b0;
    const len = along ? a1 - a0 : b1 - b0, wid = along ? b1 - b0 : a1 - a0;
    k.add('tuile', tileRoofGeo(len - 0.4, wid - 0.4, 2.3, wid / 2, k.k), {
      u: (a0 + a1) / 2, y: H + 0.1, v: (b0 + b1) / 2, ry: along ? 0 : Math.PI / 2, color: TILE, keepUV: true,
    });
    // faîtage scellé au mortier
    if (len - wid > 1) k.box('plain', ...(along
      ? [a0 + wid / 2, a1 - wid / 2, H + 2.32, H + 2.46, (b0 + b1) / 2 - 0.12, (b0 + b1) / 2 + 0.12]
      : [(a0 + a1) / 2 - 0.12, (a0 + a1) / 2 + 0.12, H + 2.32, H + 2.46, b0 + wid / 2, b1 - wid / 2]), 0x9a7a66);
  };
  wing(u0, u1, v0, v0 + WING);               // aile des Terreaux
  wing(u0, u1, v1 - WING, v1);               // aile sud
  wing(u0, u0 + WING, v0 + WING, v1 - WING); // aile ouest
  wing(u1 - WING, u1, v0 + WING, v1 - WING); // aile est
  // belvédère au milieu de la façade des Terreaux
  k.box('stone', -4.5, 4.5, H, H + 3.2, v0 + 0.6, v0 + WING - 0.6, 0xeee4cc);
  k.add('tuile', tileRoofGeo(9.6, WING - 0.6, 1.5, (WING - 0.6) / 2, k.k), { u: 0, y: H + 3.2, v: v0 + WING / 2, color: TILE, keepUV: true });
  for (let i = -1; i <= 1; i++) {
    k.add('plain', new THREE.ShapeGeometry(roundShape(1.5, 2.1), 6), { u: i * 2.8, y: H + 0.7, v: v0 + 0.56, ry: Math.PI, color: DARK });
  }
  // jardin du cloître
  const ca = u0 + WING, cb = u1 - WING, cc = v0 + WING, cd = v1 - WING;
  k.box('plain', ca, cb, -0.2, 0.05, cc, cd, 0x587f45);
  k.box('paving', ca, cb, -0.2, 0.08, -0.9, 0.9, 0xcbbf9f);
  k.box('paving', -0.9, 0.9, -0.2, 0.08, cc, cd, 0xcbbf9f);
  k.box('paving', ca, cb, -0.2, 0.07, cc, cc + 1.6, 0xcbbf9f);
  k.box('paving', ca, cb, -0.2, 0.07, cd - 1.6, cd, 0xcbbf9f);
  k.box('paving', ca, ca + 1.6, -0.2, 0.07, cc, cd, 0xcbbf9f);
  k.box('paving', cb - 1.6, cb, -0.2, 0.07, cc, cd, 0xcbbf9f);
  k.add('stone', new THREE.CylinderGeometry(2.6, 2.7, 0.45, 20), { u: 0, y: 0.22, v: 0, color: 0xd9d0bb });
  k.add('plain', new THREE.CylinderGeometry(2.3, 2.3, 0.06, 20), { u: 0, y: 0.44, v: 0, color: 0x4f7f86 });
  k.add('stone', new THREE.CylinderGeometry(0.35, 0.45, 1.1, 8), { u: 0, y: 0.95, v: 0, color: 0xe6dcc6 });
  k.add('muse', museGeometry(0.075), { u: 0, y: 1.5, v: 0 });
  // FAÇADES : la place (porte au milieu), les trois rues, puis le cloître
  const odd = (len) => { const n = Math.max(3, Math.round((len * k.k) / 3.7)); return n % 2 ? n : n + 1; };
  k.add('plain', new THREE.ShapeGeometry(roundShape(2.6, 3.6), 8), { u: 0, y: 0, v: v0 - 0.07, ry: Math.PI, color: DARK });
  classicFront(k, { axis: 'v', sign: -1, n: v0, t0: u0, t1: u1, top: H }, { bays: odd(L), skip: (t) => Math.abs(t) < 1 });
  classicFront(k, { axis: 'v', sign: 1, n: v1, t0: u0, t1: u1, top: H });
  classicFront(k, { axis: 'u', sign: -1, n: u0, t0: v0, t1: v1, top: H });
  classicFront(k, { axis: 'u', sign: 1, n: u1, t0: v0, t1: v1, top: H });
  const wide = (len) => Math.max(3, Math.round((len * k.k) / 5.2));
  classicFront(k, { axis: 'v', sign: 1, n: cc, t0: ca, t1: cb, top: H }, { bays: wide(cb - ca) });
  classicFront(k, { axis: 'v', sign: -1, n: cd, t0: ca, t1: cb, top: H }, { bays: wide(cb - ca) });
  classicFront(k, { axis: 'u', sign: 1, n: ca, t0: cc, t1: cd, top: H }, { bays: wide(cd - cc) });
  classicFront(k, { axis: 'u', sign: -1, n: cb, t0: cc, t1: cd, top: H }, { bays: wide(cd - cc) });
}

// Une Muse drapée (statue de l'attique de l'Opéra), sculptée une fois
const museCache = new Map();
// cellLow : finesse imposée (statues vues de loin : basilique), sinon selon
// le palier
export function museGeometry(cellLow = null) {
  const cell = cellLow ?? (detail.high ? 0.035 : 0.05);
  if (museCache.has(cell)) return museCache.get(cell);
  const museGeo = paint(sculpt([
    // socle + robe tombante évasée
    { t: 'box', c: [0, 0.08, 0], h: [0.32, 0.08, 0.32], round: 0.02, k: 0.02 },
    { t: 'cone', a: [0, 0.16, 0], b: [0, 1.05, 0], r1: 0.3, r2: 0.17, k: 0.08 },
    { t: 'ell', c: [0, 1.25, 0], r: [0.19, 0.24, 0.13], k: 0.08 },
    // tête, chignon
    { t: 'cone', a: [0, 1.45, 0], b: [0, 1.55, 0], r1: 0.06, r2: 0.055, k: 0.03 },
    { t: 'ell', c: [0, 1.66, 0.01], r: [0.09, 0.11, 0.1], k: 0.03 },
    { t: 'sphere', c: [0, 1.73, -0.07], r: 0.06, k: 0.03 },
    // un bras levé (lyre, flambeau…), l'autre le long du drapé
    { t: 'cone', a: [0.17, 1.38, 0], b: [0.3, 1.66, 0.05], r1: 0.055, r2: 0.045, k: 0.04 },
    { t: 'cone', a: [0.3, 1.66, 0.05], b: [0.33, 1.95, 0.02], r1: 0.045, r2: 0.04, k: 0.03 },
    { t: 'ell', c: [0.34, 2.0, 0.02], r: [0.06, 0.1, 0.04], k: 0.02 },
    { t: 'cone', a: [-0.17, 1.38, 0], b: [-0.21, 1.02, 0.06], r1: 0.055, r2: 0.045, k: 0.04 },
  ], { cell }), [new THREE.Color(0xe9e2d2)]);
  museCache.set(cell, museGeo);
  return museGeo;
}

// Opéra : socle de 1831 + voûte de verre en demi-cylindre (axe u)
function buildOpera(k, fr, mats, ctx, name) {
  const L = Math.min(fr.L, 32), W = Math.min(fr.W, 23);
  const HB = 14.5;
  const u0 = -L / 2;
  k.box('facade', -L / 2, L / 2, -3, HB, -W / 2, W / 2, 0xf1ece0, { collide: true, uvScale: FAC });
  // rez-de-chaussée à arcades (péristyle) sur la façade et les côtés
  const n = Math.max(5, Math.round(W / 3.4));
  for (let i = 0; i < n; i++) {
    const v = -W / 2 + ((i + 0.5) / n) * W;
    k.add('plain', new THREE.ShapeGeometry(roundShape(2.2, 4.6), 8), { u: u0 - 0.05, y: 0, v, ry: -Math.PI / 2, color: 0x2b211b });
  }
  const m = Math.round(L / 3.4);
  for (let i = 0; i < m; i++) {
    const u = -L / 2 + ((i + 0.5) / m) * L;
    for (const s of [-1, 1]) {
      k.add('plain', new THREE.ShapeGeometry(roundShape(2.2, 4.6), 8), { u, y: 0, v: s * (W / 2 + 0.05), ry: s > 0 ? 0 : Math.PI, color: 0x2b211b });
    }
  }
  // bandeau, corniche, attique
  k.box('stone', u0 - 0.4, L / 2 + 0.4, 5.2, 5.8, -W / 2 - 0.4, W / 2 + 0.4, 0xf6f1e6);
  k.box('stone', u0 - 0.6, L / 2 + 0.6, HB - 0.6, HB, -W / 2 - 0.6, W / 2 + 0.6, 0xf6f1e6);
  // voûte : demi-cylindre noir, pignons vitrés
  const R = W / 2 - 0.3;
  // Les UV du cylindre (u autour, v le long) sont permutées : les lames
  // courent le long de la voûte, fentes horizontales vues de côté
  const vault = new THREE.CylinderGeometry(R, R, L - 0.6, 28, 1, true, 0, Math.PI);
  const vuv = vault.attributes.uv.array;
  for (let i = 0; i < vuv.length; i += 2) [vuv[i], vuv[i + 1]] = [vuv[i + 1] * 4, vuv[i] * 6];
  k.add('vault', vault, { u: 0, y: HB, rz: Math.PI / 2, keepUV: true });
  // pignons vitrés en demi-disque, mêmes lames horizontales
  for (const s of [-1, 1]) {
    const cap = new THREE.CircleGeometry(R, 28, 0, Math.PI);
    const cuv = cap.attributes.uv.array;
    for (let i = 0; i < cuv.length; i += 2) { cuv[i] *= 4; cuv[i + 1] *= 3; }
    k.add('vault', cap, { u: s * (L / 2 - 0.3), y: HB, ry: s > 0 ? Math.PI / 2 : -Math.PI / 2, keepUV: true });
  }
  k.solid(-L / 2, L / 2, HB, HB + R, -R * 0.5, R * 0.5);
  // les huit Muses sur l'attique, face à la Comédie
  const g = museGeometry();
  const geos = [];
  for (let i = 0; i < 8; i++) {
    const v = -W / 2 + 1.4 + (i / 7) * (W - 2.8);
    const [x, z] = k.world(u0 + 0.2, v);
    const mtx = new THREE.Matrix4()
      .makeRotationY(Math.atan2(-k.a[0], -k.a[1]))
      .scale(new THREE.Vector3(1.25 * k.k, 1.25 * k.kh, 1.25 * k.k))
      .setPosition(x, k.o[1] + HB * k.kh, z);
    const c = g.clone();
    c.applyMatrix4(mtx);
    geos.push(c);
  }
  const muses = new THREE.Mesh(mergeGeometries(geos), mats.muse);
  muses.castShadow = true;
  muses.name = name + ' — Muses';
  muses.userData.noCull = true;
  ctx.scene.add(muses);
}

// Dôme de Soufflot sur l'Hôtel-Dieu, au milieu de la façade du Rhône.
// Origine du repère = nu de la façade, v positif = vers le fleuve.
// L'immeuble OSM reste en place : on n'ajoute que l'avant-corps et le dôme.
function buildHotelDieuDome(k, h) {
  const C = 0xece4d2;
  // avant-corps à colonnes et fronton, en légère saillie sur le quai
  k.box('facade', -8, 8, -3, h + 2.5, -2, 1.2, 0xffffff, { collide: true, uvScale: FAC });
  for (let i = 0; i < 6; i++) {
    k.add('stone', new THREE.CylinderGeometry(0.42, 0.48, h - 3.5, 10), { u: -6.5 + i * 2.6, y: 3.5 + (h - 3.5) / 2, v: 1.7, color: C });
  }
  k.box('stone', -8.4, 8.4, 3, 3.5, -2, 2.3, C);
  k.box('stone', -8.4, 8.4, h, h + 0.7, -2, 2.3, C);
  k.add('stone', gableGeo(17.4, 3.2, 1.4), { u: 0, y: h + 0.7, v: 1.5, color: C });
  // tambour à fenêtres, dôme d'ardoise à nervures dorées, lanterne
  const y = h + 2.5, dv = -6.5;
  k.add('stone', new THREE.CylinderGeometry(6.6, 6.6, 3, 16), { u: 0, y: y + 1.5, v: dv, color: C });
  k.add('stone', new THREE.CylinderGeometry(5.4, 5.6, 4.2, 16), { u: 0, y: y + 5.1, v: dv, color: C });
  const ap = 5.5 * Math.cos(Math.PI / 16) + 0.06;
  for (let i = 0; i < 16; i++) {
    const t = ((i + 0.5) * Math.PI * 2) / 16;
    k.add('plain', new THREE.ShapeGeometry(roundShape(1, 2.4), 6), {
      u: Math.sin(t) * ap, y: y + 3.8, v: dv + Math.cos(t) * ap, ry: t, color: 0x2a3038,
    });
  }
  const dome = new THREE.SphereGeometry(5.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1);
  k.add('slate', dome, { u: 0, y: y + 7.2, v: dv, color: 0x4b545e });
  for (let i = 0; i < 8; i++) {
    const rib = new THREE.TorusGeometry(5.95, 0.08, 3, 12, Math.PI / 2).scale(1, 1.25, 1);
    k.add('gold', rib, { u: 0, y: y + 7.2, v: dv, ry: (i / 8) * Math.PI * 2 });
  }
  k.add('stone', new THREE.CylinderGeometry(1.1, 1.2, 2.6, 8), { u: 0, y: y + 15.9, v: dv, color: C });
  k.add('slate', new THREE.ConeGeometry(1.3, 1.6, 8), { u: 0, y: y + 18, v: dv, color: 0x4b545e });
  k.add('gold', new THREE.SphereGeometry(0.35, 8, 6), { u: 0, y: y + 19.1, v: dv });
  k.add('gold', new THREE.BoxGeometry(0.14, 1.4, 0.14), { u: 0, y: y + 20, v: dv });
}

// Inscription gravée de l'attique (lettres sombres sur la pierre)
function inscriptionTexture(text) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#e6dfcf';
  g.fillRect(0, 0, c.width, c.height);
  g.font = 'bold 62px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.fillText(text, c.width / 2 + 2, c.height / 2 + 3);
  g.fillStyle = '#4a4236';
  g.fillText(text, c.width / 2, c.height / 2 + 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Façades de pierre du Palais de Justice sur la rue Saint-Jean (arrière,
// u = uBack) et ses deux flancs (rue de la Bombarde, rue du Palais-de-
// Justice) — Baltard, 1835-1847 : rez-de-chaussée à refends percé
// d'arcades, cordon, étage noble à hautes fenêtres sous corniche, pilastres
// entre les travées, petites baies d'attique, grande corniche. Au milieu
// de la façade arrière, avant-corps et grande porte, les deux allégories
// (la Force et la Justice) au-dessus. Écrit en MÈTRES RÉELS, converti dans
// le repère du Kit (ancienne carte).
function palaisFacades(k, uBack, uEnd, W, top) {
  const KK = k.k, KH = k.kh;
  const Ht = top * KH;                         // hauteur réelle du corps
  const STONE = 0xe9e1cf, RUST = 0xddd3bf, LIGHT = 0xf3ecdc;
  const FRAME = 0xdcd7cd, IRON = 0x24282c;
  // côté : 'back' (normale −u) ou ±1 (normale ±v). (t, n) réels → repère
  const faces = [
    { t0: -W / 2 * KK, t1: W / 2 * KK, back: true },
    { t0: uBack * KK, t1: uEnd * KK, s: 1 },
    { t0: uBack * KK, t1: uEnd * KK, s: -1 },
  ];
  for (const F of faces) {
    const len = F.t1 - F.t0;
    const nu = F.back ? uBack * KK : W / 2 * KK;  // nu du mur (réel)
    // pavé réel : t (le long), y, n (hors du mur, > 0 = vers la rue)
    const pb = (key, t0, t1, y0, y1, n0, n1, color) => {
      if (F.back) k.box(key, (nu - n1) / KK, (nu - n0) / KK, y0 / KH, y1 / KH, t0 / KK, t1 / KK, color);
      else k.box(key, t0 / KK, t1 / KK, y0 / KH, y1 / KH, F.s * (nu + n0) / KK, F.s * (nu + n1) / KK, color);
    };
    const plane = (key, shape, t, y, n, color) => {
      const g = new THREE.ShapeGeometry(shape, 8).scale(1 / KK, 1 / KH, 1);
      if (F.back) k.add(key, g, { u: (nu - n) / KK, y: y / KH, v: t / KK, ry: -Math.PI / 2, color });
      else k.add(key, g, { u: t / KK, y: y / KH, v: F.s * (nu + n) / KK, ry: F.s > 0 ? 0 : Math.PI, color });
    };
    // géométrie plane écrite en mètres réels (x le long du mur, y vers le
    // haut), UV gardées (vitres en normUV)
    const planeG = (key, g, t, y, n, color = 0xffffff) => {
      g.scale(1 / KK, 1 / KH, 1);
      const o = F.back
        ? { u: (nu - n) / KK, y: y / KH, v: t / KK, ry: -Math.PI / 2 }
        : { u: t / KK, y: y / KH, v: F.s * (nu + n) / KK, ry: F.s > 0 ? 0 : Math.PI };
      k.add(key, g, { ...o, color, keepUV: true });
    };
    // fenêtre à la française : vitre, dormant, meneau, traverse d'imposte,
    // petits bois (au lieu d'une plaque noire)
    const fenetre = (tc, y0, y1, w, n, rangs) => {
      planeG('vitre', normUV(new THREE.PlaneGeometry(w, y1 - y0).translate(0, (y1 - y0) / 2, 0)), tc, y0, n);
      const b = 0.07, m = n + 0.05, h0 = tc - w / 2, h1 = tc + w / 2;
      pb('plain', h0, h1, y0, y0 + b, n, m, FRAME);
      pb('plain', h0, h1, y1 - b, y1, n, m, FRAME);
      pb('plain', h0, h0 + b, y0, y1, n, m, FRAME);
      pb('plain', h1 - b, h1, y0, y1, n, m, FRAME);
      const ht = y0 + (y1 - y0) * 0.78;
      pb('plain', tc - 0.035, tc + 0.035, y0, rangs > 1 ? y1 : ht, n, m, FRAME);
      if (rangs > 1) pb('plain', h0, h1, ht - 0.035, ht + 0.035, n, m, FRAME);
      for (let r = 1; r < rangs; r++) {
        const yy = y0 + ((ht - y0) * r) / rangs;
        pb('plain', h0, h1, yy - 0.015, yy + 0.015, n, n + 0.03, FRAME);
      }
    };
    // éventail de petits bois dans un demi-cercle (impostes cintrées)
    const eventail = (tc, yc, r, n, nb) => {
      for (let i = 1; i < nb; i++) {
        const a = (Math.PI * i) / nb - Math.PI / 2;
        const g = new THREE.BoxGeometry(0.045, r, 0.04).translate(0, r / 2, 0.02).rotateZ(a);
        planeG('plain', g, tc, yc, n, FRAME);
      }
    };
    // rez-de-chaussée à refends : assises de 55 cm alternées en saillie
    for (let y = 0, i = 0; y < 6.2; y += 0.55, i++) {
      pb('stone', F.t0 - 0.3, F.t1 + (F.back ? 0.3 : 0), Math.max(-3 * KH, y - (i ? 0 : 3)), Math.min(6.2, y + 0.5), 0, i % 2 ? 0.22 : 0.28, RUST);
    }
    pb('stone', F.t0 - 0.35, F.t1, 6.2, 6.75, 0, 0.4, LIGHT);         // cordon
    pb('stone', F.t0 - 0.5, F.t1, Ht - 3.2, Ht - 2.5, 0, 0.75, LIGHT); // grande corniche
    pb('stone', F.t0 - 0.3, F.t1, Ht - 3.6, Ht - 3.2, 0, 0.4, STONE);  // frise
    pb('stone', F.t0 - 0.2, F.t1, Ht - 0.35, Ht + 0.15, 0, 0.3, LIGHT); // couronnement de l'attique
    // travées de ~5,4 m
    const nb = Math.max(3, Math.round(len / 5.4));
    const bay = len / nb;
    const mid = (nb - 1) / 2;
    for (let i = 0; i < nb; i++) {
      const tc = F.t0 + (i + 0.5) * bay;
      const centre = F.back && Math.abs(i - mid) < 1.6; // avant-corps
      // pilastre entre deux travées (étage noble)
      if (i > 0) pb('stone', F.t0 + i * bay - 0.35, F.t0 + i * bay + 0.35, 6.75, Ht - 3.6, 0, 0.16, LIGHT);
      if (centre) continue;
      // arcade du rez-de-chaussée : archivolte en saillie (son intrados
      // donne la profondeur de la baie), fenêtre cintrée à imposte en
      // éventail, grille de fer sur le bas, appui, clé
      const RI = 1.05, RO = 1.38, HS = 4.3 - RI;
      const arc = new THREE.Shape();
      arc.moveTo(-RO, 0); arc.lineTo(-RI, 0); arc.lineTo(-RI, HS);
      arc.absarc(0, HS, RI, Math.PI, 0, true);
      arc.lineTo(RI, 0); arc.lineTo(RO, 0); arc.lineTo(RO, HS);
      arc.absarc(0, HS, RO, 0, Math.PI, false);
      arc.closePath();
      planeG('stone', new THREE.ExtrudeGeometry(arc, { depth: 0.16, bevelEnabled: false, curveSegments: 10 }), tc, 0.9, 0.28, LIGHT);
      planeG('vitre', normUV(new THREE.ShapeGeometry(roundShape(2 * RI, 4.3), 10)), tc, 0.9, 0.29);
      pb('plain', tc - RI, tc + RI, 0.9, 0.97, 0.29, 0.34, FRAME);
      pb('plain', tc - RI, tc - RI + 0.07, 0.9, 0.9 + HS, 0.29, 0.34, FRAME);
      pb('plain', tc + RI - 0.07, tc + RI, 0.9, 0.9 + HS, 0.29, 0.34, FRAME);
      pb('plain', tc - 0.035, tc + 0.035, 0.9, 0.9 + HS, 0.29, 0.34, FRAME);
      pb('plain', tc - RI, tc + RI, 0.9 + HS - 0.04, 0.9 + HS + 0.04, 0.29, 0.34, FRAME);
      eventail(tc, 0.9 + HS, RI, 0.29, 4);
      for (let gx = -RI + 0.13; gx < RI - 0.05; gx += 0.15) pb('plain', tc + gx - 0.013, tc + gx + 0.013, 0.9, 3.35, 0.38, 0.41, IRON);
      for (const gy of [1.0, 2.2, 3.3]) pb('plain', tc - RI + 0.04, tc + RI - 0.04, gy, gy + 0.05, 0.375, 0.415, IRON);
      pb('stone', tc - RO - 0.1, tc + RO + 0.1, 0.72, 0.9, 0, 0.44, LIGHT);
      pb('stone', tc - 0.26, tc + 0.26, 0.9 + HS + RI - 0.2, 0.9 + HS + RO + 0.35, 0, 0.5, LIGHT);
      // étage noble : haute fenêtre, chambranle, appui, corniche sur consoles
      fenetre(tc, 8.1, 12.6, 1.7, 0.02, 4);
      pb('stone', tc - 1.1, tc - 0.85, 8.1, 12.6, 0, 0.14, LIGHT);
      pb('stone', tc + 0.85, tc + 1.1, 8.1, 12.6, 0, 0.14, LIGHT);
      pb('stone', tc - 1.1, tc + 1.1, 12.6, 12.85, 0, 0.14, LIGHT);
      pb('stone', tc - 1.25, tc + 1.25, 7.85, 8.1, 0, 0.3, LIGHT);
      pb('stone', tc - 1.35, tc + 1.35, 13.15, 13.45, 0, 0.42, LIGHT);
      pb('stone', tc - 1.25, tc + 1.25, 12.85, 13.15, 0, 0.26, STONE);
      // second étage : fenêtre plus courte, chambranle et appui
      fenetre(tc, 15.6, 19.0, 1.5, 0.02, 3);
      pb('stone', tc - 0.95, tc - 0.75, 15.6, 19.0, 0, 0.12, LIGHT);
      pb('stone', tc + 0.75, tc + 0.95, 15.6, 19.0, 0, 0.12, LIGHT);
      pb('stone', tc - 0.95, tc + 0.95, 19.0, 19.3, 0, 0.16, LIGHT);
      pb('stone', tc - 1.1, tc + 1.1, 15.35, 15.6, 0, 0.26, LIGHT);
      // baie d'attique
      fenetre(tc, Ht - 2.15, Ht - 0.9, 1.4, 0.02, 1);
      pb('stone', tc - 0.9, tc + 0.9, Ht - 2.3, Ht - 2.15, 0, 0.12, LIGHT);
    }
    if (!F.back) continue;
    // avant-corps de la rue Saint-Jean : grande porte, colonnes engagées,
    // fronton bas, les deux allégories assises au-dessus de la porte
    const cw = bay * 1.6;
    pb('stone', -cw, cw, -3, Ht - 2.5, 0, 0.9, STONE);
    // grande porte : vantaux de chêne à panneaux sous une imposte vitrée
    plane('plain', roundShape(3.6, 7.2), 0, 0, 0.92, 0x2b2825);
    // imposte vitrée en demi-lune, petits bois en éventail
    const lune = new THREE.Shape();
    lune.moveTo(-1.55, 0); lune.lineTo(1.55, 0); lune.absarc(0, 0, 1.55, 0, Math.PI, false); lune.closePath();
    planeG('vitre', normUV(new THREE.ShapeGeometry(lune, 12)), 0, 5.6, 0.95);
    eventail(0, 5.6, 1.55, 0.95, 6);
    pb('plain', -1.75, 1.75, 0, 5.3, 0.9, 1.0, 0x5a3e28);
    pb('plain', -0.05, 0.05, 0, 5.3, 1.0, 1.04, 0x2a1d12);
    for (const sx of [-1, 1]) for (const yy of [0.6, 2.9]) pb('plain', sx * 0.25, sx * 1.5, yy, yy + 1.9, 1.0, 1.05, 0x4a3220);
    pb('stone', -1.95, 1.95, 5.3, 5.6, 0.9, 1.1, LIGHT);
    pb('stone', -0.4, 0.4, 6.6, 7.6, 0.9, 1.25, LIGHT);
    for (const sx of [-1, 1]) {
      for (const tt of [cw * 0.5, cw * 0.9]) {
        const g = new THREE.CylinderGeometry(0.42, 0.46, Ht - 3.6 - 6.75, 12).scale(1 / KK, 1 / KH, 1 / KK);
        k.add('stone', g, { u: (nu - 1.25) / KK, y: (6.75 + (Ht - 3.6 - 6.75) / 2) / KH, v: sx * tt / KK, color: LIGHT });
        // piédestal sur le cordon, chapiteau sous la frise
        pb('stone', sx * tt - 0.65, sx * tt + 0.65, 6.2, 6.75, 0.9, 1.9, LIGHT);
        pb('stone', sx * tt - 0.62, sx * tt + 0.62, Ht - 4.15, Ht - 3.6, 0.9, 1.88, LIGHT);
      }
      // niche et allégorie (Force à gauche, Justice à droite)
      plane('plain', roundShape(2.0, 4.4), sx * cw * 0.7, 8.4, 0.93, 0x6f675b);
      const g = museGeometry().clone().scale(1.5 / KK, 1.5 / KH, 1.5 / KK);
      k.add('muse', g, { u: (nu - 1.25) / KK, y: 8.5 / KH, v: sx * cw * 0.7 / KK, ry: -Math.PI / 2 + sx * 0.25, color: 0xe9e2d2 });
    }
    pb('stone', -cw - 0.3, cw + 0.3, Ht - 3.6, Ht - 2.5, 0.9, 1.95, LIGHT); // entablement sur les colonnes
    // fronton surbaissé au-dessus de l'avant-corps
    const fr = new THREE.Shape();
    fr.moveTo(-cw - 0.4, 0); fr.lineTo(cw + 0.4, 0); fr.lineTo(0, 2.4); fr.closePath();
    const fg = new THREE.ExtrudeGeometry(fr, { depth: 1.1, bevelEnabled: false }).scale(1 / KK, 1 / KH, 1 / KK);
    k.add('stone', fg, { u: (nu - 0.05) / KK, y: (Ht - 2.5) / KH, v: 0, ry: -Math.PI / 2, color: LIGHT });
  }
}

// Palais de Justice historique, « les 24 colonnes » : bloc néoclassique
// sur le quai Romain-Rolland, péristyle de 24 colonnes corinthiennes face
// à la Saône (u positif = est), perron sur toute la largeur, attique
// gravé, et la rangée de coupoles de la salle des pas perdus sur le toit.
function buildPalaisJustice(k, fr) {
  const L = Math.min(fr.L, 46), W = Math.min(fr.W, 46);
  const C = 0xeee7d6;
  const uFront = L / 2;           // bord du perron, sur le nu de l'empreinte
  const uCol = uFront - 3.4;      // axe des colonnes
  const uWall = uFront - 6.2;     // mur du fond du péristyle
  const H = 14;
  // corps du palais : pierre de taille (15/12/2026 — c'était la façade
  // blanche à grandes fenêtres de l'atelier, toit COMPRIS : vu de Fourvière,
  // un damier de fenêtres couché sur le toit)
  k.box('stone', -L / 2, uWall, -3, H + 1.5, -W / 2, W / 2, 0xe9e1cf, { collide: true });
  k.box('slate', -L / 2 + 0.6, uWall - 0.6, H + 1.5, H + 1.75, -W / 2 + 0.6, W / 2 - 0.6, 0x5c646b); // terrasse de plomb
  palaisFacades(k, -L / 2, uWall, W, H + 1.5);
  // perron : sept marches sur toute la largeur du péristyle
  const SW = W / 2 - 1;
  for (let i = 0; i < 7; i++) {
    k.box('stone', uWall, uFront - i * 0.42, -1, 0.22 * (i + 1), -SW, SW, 0xd9d1bf, { collide: true });
  }
  const ys = 0.22 * 7; // stylobate
  // portes du fond du péristyle
  for (let i = -2; i <= 2; i++) {
    k.add('plain', new THREE.ShapeGeometry(roundShape(2.2, 4.6), 8), {
      u: uWall + 0.05, y: ys, v: i * 6.5, ry: Math.PI / 2, color: 0x2a221c,
    });
  }
  // les 24 colonnes, fût, base, chapiteau évasé
  const colH = 10.6;
  const n = 24;
  for (let i = 0; i < n; i++) {
    const v = -SW + 0.8 + (i / (n - 1)) * (2 * SW - 1.6);
    k.add('stone', new THREE.CylinderGeometry(0.42, 0.5, colH, 12), { u: uCol, y: ys + 0.3 + colH / 2, v, color: C });
    k.box('stone', uCol - 0.62, uCol + 0.62, ys, ys + 0.3, v - 0.62, v + 0.62, C);
    k.add('stone', new THREE.CylinderGeometry(0.68, 0.44, 0.75, 12), { u: uCol, y: ys + 0.3 + colH + 0.37, v, color: 0xf4eee0 });
    k.solid(uCol - 0.5, uCol + 0.5, ys, ys + colH, v - 0.5, v + 0.5);
  }
  // entablement, corniche, attique avec l'inscription
  const ye = ys + 0.3 + colH + 0.75;
  k.box('stone', uWall, uCol + 0.9, ye, ye + 1.7, -SW - 0.4, SW + 0.4, C, { collide: true });
  k.box('stone', uWall, uCol + 1.4, ye + 1.7, ye + 2.2, -SW - 0.9, SW + 0.9, 0xf4eee0);
  k.box('stone', uWall - 2, uCol, ye + 2.2, ye + 4.4, -SW + 1, SW - 1, C, { collide: true });
  k.add('inscription', new THREE.PlaneGeometry(SW * 1.4, 1.3), { u: uCol + 0.02, y: ye + 3.3, ry: Math.PI / 2, keepUV: true });
  // toit : terrasse et rangée de coupoles d'ardoise (salle des pas perdus)
  for (let i = 0; i < 6; i++) {
    const v = -W / 2 + W * ((i + 0.5) / 6);
    k.add('stone', new THREE.CylinderGeometry(2.3, 2.3, 1.2, 12), { u: -L * 0.08, y: H + 2.1, v, color: C });
    const d = new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1);
    k.add('slate', d, { u: -L * 0.08, y: H + 2.7, v, color: 0x55606b });
    k.add('stone', new THREE.CylinderGeometry(0.35, 0.4, 0.8, 8), { u: -L * 0.08, y: H + 4.7, v, color: C });
  }
  // la Justice et sa balance, dorées, au-dessus de l'inscription
  k.add('gold', new THREE.ConeGeometry(0.5, 2.2, 8), { u: uCol - 0.8, y: ye + 5.5 });
  k.add('gold', new THREE.SphereGeometry(0.28, 8, 6), { u: uCol - 0.8, y: ye + 6.85 });
  k.add('gold', new THREE.BoxGeometry(0.08, 0.08, 1.6), { u: uCol - 0.8, y: ye + 6.4 });
}

// ------------------------------------------------------------- entrée

// [id, nom, lat, lon (point DANS l'empreinte), aire min. (m² à l'échelle)]
const DEFS = [
  ['saint-jean', 'Cathédrale Saint-Jean', 45.76073, 4.82757, 400],
  ['saint-nizier', 'Église Saint-Nizier', 45.76478, 4.83367, 300],
  ['hotel-de-ville', 'Hôtel de Ville', 45.76765, 4.83518, 800],
  ['opera', 'Opéra de Lyon', 45.76781, 4.83651, 300],
  ['hotel-dieu', 'Grand Hôtel-Dieu', 45.75874, 4.83643, 3000],
  ['palais-justice', 'Palais de Justice (les 24 colonnes)', 45.76172, 4.82814, 800],
  ['palais-saint-pierre', 'Palais Saint-Pierre (musée des Beaux-Arts)', 45.7669, 4.8336, 1500],
  // (11/12/2026) coordonnées publiées des édifices
  ['saint-paul', 'Église Saint-Paul', 45.766645, 4.827077, 300],
  ['saint-georges', 'Église Saint-Georges', 45.757672, 4.825471, 200],
  ['ainay', "Basilique Saint-Martin d'Ainay", 45.753713, 4.827259, 350],
];

// Repère les empreintes, les retire de la ville extrudée et bâtit les
// monuments. À appeler AVANT buildOsmBuildings (qui saute b.monument).
export function buildMonuments(ctx, data) {
  const scale = data.scale ?? 0.5;
  const K = scale / 0.5, KH = (data.hScale ?? 0.6) / 0.6, SC = { k: K, kh: KH };
  // repère réduit à l'ancienne échelle : le Kit l'agrandit (SC)
  const small = (fr) => ({ ...fr, L: fr.L / K, W: fr.W / K });
  const found = [];
  for (const [id, nom, lat, lon, minArea] of DEFS) {
    const [px, pz] = lyonXZ(lat, lon, scale);
    let best = null;
    for (const b of data.buildings) {
      if (b.p.length < 6 || !insideRing(b.p, px, pz)) continue;
      const a = ringArea(b.p);
      if (a >= minArea * K * K && (!best || a > best.a)) best = { b, a };
    }
    if (best) found.push({ id, nom, b: best.b });
  }
  if (!found.length) return;
  const mats = monumentMaterials(ctx);
  ctx.monumentFrames = {};

  for (const { id, nom, b } of found) {
    // le péristyle des 24 colonnes regarde la Saône, à l'est
    const f = frameOf(b.p, id === 'palais-justice' || id === 'ainay' ? [1, 0] : null); // Ainay : emprise presque carrée, nef est-ouest
    if (id === 'hotel-dieu') {
      // u le long de l'immeuble, v (perpendiculaire) tourné vers le Rhône
      let { ax, az } = f;
      if (-az < 0) { ax = -ax; az = -az; }
      const fr = orient(f, ax, az);
      // nu de la façade : dernier croisement du contour depuis le centre
      const sx = -az, sz = ax;
      let t = -Infinity;
      for (let i = 0, j = b.p.length - 2; i < b.p.length; j = i, i += 2) {
        const ex = b.p[i] - b.p[j], ez = b.p[i + 1] - b.p[j + 1];
        const den = sx * ez - sz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const qx = b.p[j] - fr.x, qz = b.p[j + 1] - fr.z;
        const tt = (qx * ez - qz * ex) / den, w = (qx * sz - qz * sx) / den;
        if (tt > 0 && w >= 0 && w <= 1) t = Math.max(t, tt);
      }
      if (!Number.isFinite(t)) t = fr.W / 2;
      const mx = fr.x + sx * t, mz = fr.z + sz * t;
      const y0 = Math.max(0, ctx.terrainHeight?.(mx, mz) ?? 0);
      const k = new Kit(ctx, mx, mz, y0, ax, az, SC);
      buildHotelDieuDome(k, Math.max(12, b.h / KH));
      k.build(mats, nom);
      ctx.pois?.push({ id, nom, emoji: '🏛️', x: mx, z: mz });
      continue;
    }
    // Retire l'empreinte et tout ce qui est posé dedans (tours, cours…)
    b.monument = true;
    for (const o of data.buildings) {
      if (o === b || o.monument) continue;
      let cx = 0, cz = 0;
      for (let i = 0; i < o.p.length; i += 2) { cx += o.p[i]; cz += o.p[i + 1]; }
      cx /= o.p.length / 2; cz /= o.p.length / 2;
      if (insideRing(b.p, cx, cz)) o.monument = true;
    }
    // u vers l'est : façade à l'ouest (églises orientées, Terreaux, Comédie)
    // (Saint-Georges aussi : entrée rue Saint-Georges à l'ouest, abside et
    // clocher sur le quai Fulchiron — d'après Polo, 11/12/2026)
    const frReal = orient(f, 1, 0);
    // Tours de façade décrites À PART dans OSM (Saint-Jean : deux carrés de
    // 20 m posés devant la façade, hors du contour principal) : elles
    // sortaient en immeubles à fenêtres devant la cathédrale (11/12/2026)
    let towerHalf = 0;
    if (['saint-jean', 'saint-nizier', 'saint-paul', 'saint-georges', 'ainay'].includes(id)) {
      for (const o of data.buildings) {
        if (o === b || o.p.length > 12) continue; // (déjà retirées : on les mesure quand même)
        let cx = 0, cz = 0;
        for (let i = 0; i < o.p.length; i += 2) { cx += o.p[i]; cz += o.p[i + 1]; }
        cx /= o.p.length / 2; cz /= o.p.length / 2;
        const dx = cx - frReal.x, dz = cz - frReal.z;
        const u = dx * frReal.ax + dz * frReal.az, v = -dx * frReal.az + dz * frReal.ax;
        if (u > -frReal.L / 2 - 4 * K && u < -frReal.L / 2 + 12 * K && Math.abs(v) < frReal.W / 2) {
          o.monument = true;
          // la façade s'arrête au nu extérieur de ces tours (Saint-Jean :
          // ~30 m, elle en faisait 44 et mordait sur la Manécanterie)
          for (let i = 0; i < o.p.length; i += 2) {
            const ddx = o.p[i] - frReal.x, ddz = o.p[i + 1] - frReal.z;
            towerHalf = Math.max(towerHalf, Math.abs(-ddx * frReal.az + ddz * frReal.ax));
          }
        }
      }
    }
    const y0 = groundUnder(ctx, frReal);
    const k = new Kit(ctx, frReal.x, frReal.z, y0, frReal.ax, frReal.az, SC);
    const fr = small(frReal);
    // demi-largeur de l'emprise dans les 10 premiers mètres (façade)
    {
      let half = 0;
      const P = b.p;
      for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) {
        for (let t = 0; t <= 8; t++) {
          const x = P[j] + ((P[i] - P[j]) * t) / 8, z = P[j + 1] + ((P[i + 1] - P[j + 1]) * t) / 8;
          const dx = x - frReal.x, dz = z - frReal.z;
          const u = dx * frReal.ax + dz * frReal.az, v = -dx * frReal.az + dz * frReal.ax;
          if (u < -frReal.L / 2 + 10 * K) half = Math.max(half, Math.abs(v));
        }
      }
      if (half > 4 * K) fr.frontHalf = half / K;
      if (towerHalf > 6 * K) fr.frontHalf = towerHalf / K;
    }
    ctx.monumentFrames[id] = { L: fr.L, W: fr.W, frontHalf: fr.frontHalf, x: fr.x, z: fr.z, ax: fr.ax, az: fr.az }; // (bancs)
    // dallage sur toute l'emprise OSM : plus de terre nue entre le
    // monument et les rues voisines
    k.box('paving', -fr.L / 2 - 1, fr.L / 2 + 1, -0.4, 0.03, -fr.W / 2 - 1, fr.W / 2 + 1, 0xa39b8c);
    let emoji = '⛪';
    if (id === 'saint-jean') buildSaintJean(k, fr);
    else if (id === 'saint-nizier') buildSaintNizier(k, fr);
    else if (id === 'saint-paul') buildSaintPaul(k, fr);
    else if (id === 'saint-georges') buildSaintGeorges(k, fr);
    else if (id === 'ainay') buildAinay(k, fr);
    else if (id === 'hotel-de-ville') { buildHotelDeVille(k, fr); emoji = '🏛️'; }
    else if (id === 'opera') { buildOpera(k, fr, mats, ctx, nom); emoji = '🎭'; }
    else if (id === 'palais-justice') { buildPalaisJustice(k, fr); emoji = '⚖️'; }
    else if (id === 'palais-saint-pierre') { buildPalaisSaintPierre(k, fr); emoji = '🖼️'; }
    k.build(mats, nom);
    if (id === 'saint-jean') buildInterieurSaintJean(ctx, new Kit(ctx, frReal.x, frReal.z, y0, frReal.ax, frReal.az));
    ctx.pois?.push({ id, nom, emoji, x: fr.x, z: fr.z });
    if (id === 'saint-jean') {
      // La place Saint-Jean et sa fontaine s'étendent devant la façade
      const L = Math.min(frReal.L, 48 * K);
      const d = L / 2 + 12 * K;
      ctx.placeOverrides = ctx.placeOverrides ?? {};
      ctx.placeOverrides['Place Saint-Jean'] = [fr.x - fr.ax * d, fr.z - fr.az * d, Math.atan2(-fr.az, fr.ax)];
    }
  }
}
