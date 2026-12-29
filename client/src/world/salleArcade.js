// INTÉRIEUR DE LA SALLE D'ARCADE (23/12/2026, demande de Polo : « un contraste, très beau bâtiment
// avec équipement gamer à l'intérieur ») : parquet en point de Hongrie, lambris de noyer, panneaux
// à moulures, plafond à caissons percé d'une verrière, trois lustres, banquettes de cuir — et par
// contraste, des tubes au néon ambre et rouge. Lumière CUITE dans les images (MeshBasicMaterial) :
// la salle a le même éclat de jour et de nuit, à tous les paliers. Une dizaine d'appels de dessin,
// et seulement quand on est à moins de 55 m de la porte (arcade.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Atelier } from './atelier.js';
import { roundShape } from './monuments.js';

const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const image = (c, rep = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const hasard = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

// point de Hongrie : bandes de lames à 45°, une image = 2,4 m
function parquet() {
  const N = 512, [c, g] = toile(N, N), r = hasard(1852), B = N / 4, L = N / 16;
  g.fillStyle = '#5d3f26'; g.fillRect(0, 0, N, N);
  for (let b = 0; b < 4; b++) for (let i = -9; i < 17; i++) {
    const s = b % 2 ? 1 : -1, y = i * L, x0 = b * B, x1 = x0 + B, m = r(), teinte = [128 + m * 34, 88 + m * 26, 52 + m * 18];
    g.beginPath();
    g.moveTo(x0, y + (s > 0 ? 0 : B)); g.lineTo(x1, y + (s > 0 ? B : 0)); g.lineTo(x1, y + (s > 0 ? B : 0) + L - 1.6); g.lineTo(x0, y + (s > 0 ? 0 : B) + L - 1.6); g.closePath();
    g.fillStyle = `rgb(${teinte.map(Math.round)})`; g.fill();
    g.save(); g.clip(); g.strokeStyle = 'rgba(50,28,12,0.20)'; g.lineWidth = 1;
    for (let k = 0; k < 4; k++) { const o = 3 + k * 7 + r() * 4; g.beginPath(); g.moveTo(x0, y + (s > 0 ? 0 : B) + o); g.lineTo(x1, y + (s > 0 ? B : 0) + o); g.stroke(); }
    g.restore();
  }
  // (raccord : la dernière bande redouble la première une image plus bas)
  return image(c, true);
}

// un panneau de mur : 5,2 m de large × 8 m de haut
function mur() {
  const W = 512, H = 788, [c, g] = toile(W, H), px = W / 5.2, Y = (m) => H - m * (H / 8), r = hasard(77);
  const cadre = (x0, x1, y0, y1, clair, fonce, e = 7) => {
    g.lineWidth = e; g.strokeStyle = fonce; g.strokeRect(x0 + 2, y0 + 2, x1 - x0, y1 - y0); g.strokeStyle = clair; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.lineWidth = 1.5; g.strokeStyle = fonce; g.strokeRect(x0 + e, y0 + e, x1 - x0 - 2 * e, y1 - y0 - 2 * e);
  };
  const haut = g.createLinearGradient(0, 0, 0, Y(2.5)); haut.addColorStop(0, '#6f7f66'); haut.addColorStop(0.35, '#9aa687'); haut.addColorStop(1, '#7d8b70');
  g.fillStyle = haut; g.fillRect(0, 0, W, Y(2.5));
  cadre(0.62 * px, W - 0.62 * px, Y(6.5), Y(2.95), '#ead9ae', '#4e5a45');
  // pilastre crème à cheval sur le raccord
  for (const x of [0, W]) { g.fillStyle = '#d9cba9'; g.fillRect(x - 0.3 * px, Y(7.2), 0.6 * px, Y(2.5) - Y(7.2)); g.fillStyle = 'rgba(90,72,40,0.35)'; for (const d of [-0.16, -0.05, 0.06, 0.17]) g.fillRect(x + d * px, Y(6.7), 3, Y(2.9) - Y(6.7)); g.fillStyle = '#c9a14a'; g.fillRect(x - 0.36 * px, Y(7.0), 0.72 * px, 10); }
  g.fillStyle = '#e4d8b9'; g.fillRect(0, 0, W, Y(7.2)); g.fillStyle = '#c9a14a'; g.fillRect(0, Y(7.2), W, 5); g.fillRect(0, Y(7.55), W, 3);
  // lambris de noyer
  const bois = g.createLinearGradient(0, Y(2.5), 0, H); bois.addColorStop(0, '#7a4f2f'); bois.addColorStop(1, '#442a18');
  g.fillStyle = bois; g.fillRect(0, Y(2.5), W, H - Y(2.5));
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(30,14,4,${0.05 + r() * 0.08})`; g.fillRect(r() * W, Y(2.5) + r() * 60, 1 + r() * 2, 240); }
  g.fillStyle = '#c9a14a'; g.fillRect(0, Y(2.5) - 3, W, 5); g.fillStyle = '#5e3a20'; g.fillRect(0, Y(2.42), W, 9);
  for (let i = 0; i < 3; i++) { const x0 = (0.42 + i * 1.5) * px; cadre(x0, x0 + 1.36 * px, Y(2.12), Y(0.42), '#a06f43', '#2c190c', 5); }
  g.fillStyle = '#2d1a0d'; g.fillRect(0, Y(0.24), W, H);
  return image(c, true);
}

// caissons du plafond : une image = 2,6 m
function caissons() {
  const N = 256, [c, g] = toile(N, N);
  g.fillStyle = '#e2d6b8'; g.fillRect(0, 0, N, N);
  for (const [m, k] of [[20, '#b9a982'], [26, '#efe5cb'], [34, '#a4936c'], [40, '#cfc19c']]) { g.fillStyle = k; g.fillRect(m, m, N - 2 * m, N - 2 * m); }
  g.translate(N / 2, N / 2);
  for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = '#c9a14a'; g.beginPath(); g.ellipse(0, -30, 9, 22, 0, 0, 7); g.fill(); g.fillStyle = '#8f6e2b'; g.beginPath(); g.ellipse(0, -30, 3, 16, 0, 0, 7); g.fill(); }
  g.fillStyle = '#e8c878'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
  return image(c, true);
}

// croisée et rideaux vus de dedans (fond transparent)
function croisee() {
  const W = 256, H = 446, [c, g] = toile(W, H);
  g.strokeStyle = '#26382d'; g.lineWidth = 9; g.strokeRect(3, 3, W - 6, H - 6); g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H);
  for (const y of [128, 232, 338]) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
  g.lineWidth = 5; g.beginPath(); for (const x of [W / 4, W * 0.75]) { g.moveTo(x, 128); g.lineTo(x, H); } for (const a of [0.25, 0.75]) { g.moveTo(W / 2, 128); g.lineTo(W / 2 - Math.cos(a * Math.PI) * 128, 128 - Math.sin(a * Math.PI) * 128); } g.stroke();
  for (const s of [0, 1]) {
    g.save(); if (s) { g.translate(W, 0); g.scale(-1, 1); }
    g.fillStyle = '#8d2b27'; g.beginPath(); g.moveTo(0, 0); g.lineTo(104, 0); g.quadraticCurveTo(88, 190, 22, 268); g.quadraticCurveTo(46, 340, 40, H); g.lineTo(0, H); g.fill();
    g.strokeStyle = '#5c1716'; g.lineWidth = 5; for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 17, 0); g.quadraticCurveTo(i * 14, 170, 5 + i * 3, 266); g.quadraticCurveTo(i * 6 + 6, 340, i * 7, H); g.stroke(); }
    g.fillStyle = '#d2a94e'; g.fillRect(0, 262, 30, 11); g.restore();
  }
  return image(c);
}

// enseigne au néon : une manette, trait lumineux ambre et rouge
function neonManette() {
  const [c, g] = toile(1024, 512);
  g.fillStyle = '#12140f'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#b98d3a'; g.lineWidth = 12; g.strokeRect(10, 10, 1004, 492); g.lineCap = g.lineJoin = 'round';
  const trait = (coul, f) => { for (const [l, a] of [[44, 0.10], [26, 0.22], [14, 0.9]]) { g.globalAlpha = a; g.strokeStyle = coul; g.lineWidth = l; g.beginPath(); f(); g.stroke(); } g.globalAlpha = 1; g.strokeStyle = '#fff6e2'; g.lineWidth = 5; g.beginPath(); f(); g.stroke(); };
  trait('#ffa02e', () => { g.moveTo(330, 120); g.bezierCurveTo(420, 90, 604, 90, 694, 120); g.bezierCurveTo(800, 150, 850, 330, 838, 400); g.bezierCurveTo(824, 460, 740, 440, 690, 340); g.bezierCurveTo(640, 300, 384, 300, 334, 340); g.bezierCurveTo(284, 440, 200, 460, 186, 400); g.bezierCurveTo(174, 330, 224, 150, 330, 120); });
  trait('#ff4a34', () => { g.moveTo(350, 168); g.lineTo(350, 256); g.moveTo(306, 212); g.lineTo(394, 212); });
  for (const [x, y, k] of [[672, 170, '#ff4a34'], [672, 254, '#ffd04a'], [630, 212, '#57d18a'], [714, 212, '#ffa02e']]) trait(k, () => { g.moveTo(x + 17, y); g.arc(x, y, 17, 0, 6.3); });
  return image(c);
}

// partie en cours sur les postes : une course au couchant, inventée
function ecranDePartie() {
  const [c, g] = toile(256, 148), ciel = g.createLinearGradient(0, 0, 0, 80);
  ciel.addColorStop(0, '#3a2030'); ciel.addColorStop(0.6, '#d9562e'); ciel.addColorStop(1, '#ffc35a'); g.fillStyle = ciel; g.fillRect(0, 0, 256, 80);
  g.fillStyle = '#ffe6a0'; g.beginPath(); g.arc(150, 70, 20, 0, 7); g.fill(); g.fillStyle = '#2a1a22'; g.beginPath(); g.moveTo(0, 80); for (let x = 0; x <= 256; x += 16) g.lineTo(x, 62 - 14 * Math.abs(Math.sin(x * 0.05)) - (x % 48 ? 0 : 8)); g.lineTo(256, 80); g.fill();
  g.fillStyle = '#5b4a35'; g.fillRect(0, 80, 256, 68); g.fillStyle = '#3b3b3f'; g.beginPath(); g.moveTo(118, 80); g.lineTo(138, 80); g.lineTo(250, 148); g.lineTo(6, 148); g.fill();
  g.fillStyle = '#f2ead2'; for (const [y, w, h] of [[86, 2, 6], [98, 3, 9], [116, 5, 16]]) g.fillRect(128 - w / 2, y, w, h);
  g.fillStyle = '#b3201f'; g.fillRect(100, 112, 56, 20); g.fillStyle = '#7a1414'; g.fillRect(108, 100, 40, 14); g.fillStyle = '#ffd24a'; g.fillRect(102, 118, 8, 5); g.fillRect(146, 118, 8, 5); g.fillStyle = '#101010'; g.fillRect(100, 130, 12, 8); g.fillRect(144, 130, 12, 8);
  g.fillStyle = '#fff'; g.font = '700 15px system-ui, sans-serif'; g.fillText('2/3', 10, 20); g.fillText('187 km/h', 180, 140);
  return image(c);
}

// o : { w, d, t, avant, arriere, flancs } — abscisses des baies (repère local de la salle)
export function decorerSalle(ctx, o) {
  const { w, d, t = 0.6, avant = [], arriere = [], flancs = [], nuit: heure = () => 0 } = o;
  const X = w / 2 - t - 0.03, Z = d / 2 - t - 0.03, H = 8, // (3 cm devant les murs du pavillon)
    G = new THREE.Group(), sc = ctx.scene;
  G.name = 'salle-ancienne'; sc.add(G);
  const poser = (geo, mat, nom) => { const m = new THREE.Mesh(geo, mat); m.name = nom; m.userData.noShadow = true; G.add(m); return m; };
  const fixe = (map, o2 = {}) => new THREE.MeshBasicMaterial({ map, ...o2 });
  // lumière cuite par sommet : plus chaude sous les lustres, plus sourde dans les angles
  const eclat = (geo, f) => { const p = geo.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); a[i * 3] = k; a[i * 3 + 1] = k * 0.965; a[i * 3 + 2] = k * 0.9; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const lustres = [-9, 0, 9];
  const foyer = (x, z) => lustres.reduce((s, l) => s + Math.exp(-((x - l) ** 2 + (z + 0.3) ** 2) / 26), 0);

  const sol = new THREE.PlaneGeometry(2 * X, 2 * Z, 24, 12).rotateX(-Math.PI / 2).translate(0, 0.06, 0);
  { const p = sol.attributes.position, uv = sol.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.4, p.getZ(i) / 2.4); }
  poser(eclat(sol, (x, y, z) => 0.5 + 0.5 * Math.min(1, foyer(x, z))), fixe(parquet(), { vertexColors: true }), 'salle-parquet');

  const pans = [], pan = (l, x, z, ry) => {
    const g = new THREE.PlaneGeometry(l, H, Math.round(l / 1.3), 6).translate(0, H / 2, 0), n = Math.max(1, Math.round(l / 5.2)), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * n);
    pans.push(g.rotateY(ry).translate(x, 0, z));
  };
  pan(2 * X, 0, -Z, 0); pan(2 * Z, X, 0, -Math.PI / 2); pan(2 * Z, -X, 0, Math.PI / 2);
  for (const s of [-1, 1]) pan(X - 3, s * (3 + X) / 2, Z, Math.PI);
  { // au-dessus de la porte
    const g = new THREE.PlaneGeometry(6, H - 4.4, 5, 4).translate(0, (H + 4.4) / 2, 0), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * (6 / 5.2), (4.4 + uv.getY(i) * (H - 4.4)) / H);
    pans.push(g.rotateY(Math.PI).translate(0, 0, Z));
  }
  poser(eclat(mergeGeometries(pans), (x, y, z) => { const coin = Math.min(1, (X - Math.abs(x) + Z - Math.abs(z)) / 3); return (0.62 + 0.2 * coin) * (0.8 + 0.3 * Math.exp(-((y - 5.4) ** 2) / 8)); }), fixe(mur(), { vertexColors: true }), 'salle-murs');

  // plafond à caissons autour de la verrière
  const VX = 8.6, VZ = 1.9, plaf = [], dalle = (x0, x1, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 6, 4).rotateX(Math.PI / 2).translate((x0 + x1) / 2, H, (z0 + z1) / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.6 + 0.5, p.getZ(i) / 2.6 + 0.5); plaf.push(g); };
  dalle(-X, X, -Z, -VZ); dalle(-X, X, VZ, Z); dalle(-X, -VX, -VZ, VZ); dalle(VX, X, -VZ, VZ);
  poser(eclat(mergeGeometries(plaf), (x, y, z) => 0.6 + 0.3 * Math.min(1, foyer(x, z))), fixe(caissons(), { vertexColors: true }), 'salle-plafond');
  const ciel = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const vues = [new THREE.PlaneGeometry(2 * VX, 2 * VZ).rotateX(Math.PI / 2).translate(0, H + 0.5, 0)], rid = [];
  // baies : la vitre (teintée par l'heure) et, devant, croisée et rideaux
  const baie = (x, z, ry) => {
    const g = new THREE.ShapeGeometry(roundShape(2.5, 4.35), 14); g.deleteAttribute('uv');
    vues.push(g.translate(0, 1, 0.02).rotateY(ry).translate(x, 0, z).toNonIndexed());
    rid.push(new THREE.PlaneGeometry(2.7, 4.45).translate(0, 3.2, 0.06).rotateY(ry).translate(x, 0, z));
  };
  avant.forEach((a) => baie(a, Z, Math.PI)); arriere.forEach((a) => baie(a, -Z, 0));
  flancs.forEach((a) => { baie(X, a, -Math.PI / 2); baie(-X, a, Math.PI / 2); });
  vues[0] = vues[0].toNonIndexed(); vues[0].deleteAttribute('uv');
  poser(mergeGeometries(vues), ciel, 'salle-vitres');
  poser(mergeGeometries(rid), fixe(croisee(), { alphaTest: 0.5 }), 'salle-rideaux');

  // moulures, encadrements des baies, corniche, fers de la verrière, tapis, banquettes, lustres
  const A = new Atelier(), CREME = 0xd8caa6, OR = 0xc2953c, LAITON = 0xb98d3a;
  for (const s of [-1, 1]) {
    A.pave(-X, X, 7.3, 7.62, s * Z - 0.24, s * Z + 0.24, CREME); A.pave(-X, X, 7.62, 8, s * Z - 0.42, s * Z + 0.42, 0xe6dabb); A.pave(-X, X, 7.24, 7.3, s * Z - 0.27, s * Z + 0.27, OR);
    A.pave(s * X - 0.24, s * X + 0.24, 7.3, 7.62, -Z, Z, CREME); A.pave(s * X - 0.42, s * X + 0.42, 7.62, 8, -Z, Z, 0xe6dabb); A.pave(s * X - 0.27, s * X + 0.27, 7.24, 7.3, -Z, Z, OR);
    A.pave(-VX - 0.25, VX + 0.25, H - 0.22, H + 0.5, s * (VZ + 0.12) - 0.13, s * (VZ + 0.12) + 0.13, CREME); A.pave(s * (VX + 0.12) - 0.13, s * (VX + 0.12) + 0.13, H - 0.22, H + 0.5, -VZ, VZ, CREME);
    A.pave(-VX - 0.27, VX + 0.27, H - 0.27, H - 0.21, s * (VZ + 0.12) - 0.16, s * (VZ + 0.12) + 0.16, OR);
    // chambranle de la porte
    A.pave(s * 3.12 - 0.14, s * 3.12 + 0.14, 0, 4.2, Z - 0.1, Z + 0.1, CREME);
  }
  A.pave(-3.4, 3.4, 4.02, 4.4, Z - 0.16, Z + 0.1, CREME); A.pave(-3.45, 3.45, 4.4, 4.46, Z - 0.2, Z + 0.1, OR);
  for (let i = -6; i <= 6; i++) A.pave(i * (VX / 6.5) - 0.03, i * (VX / 6.5) + 0.03, H + 0.36, H + 0.46, -VZ, VZ, 0x26382d);
  A.pave(-VX, VX, H + 0.36, H + 0.46, -0.03, 0.03, 0x26382d);
  // tapis rouge de l'entrée
  A.pave(-2.1, 2.1, 0.06, 0.075, 3.9, Z + 0.6, 0x5c1719); for (const s of [-1, 1]) A.pave(s * 1.86 - 0.05, s * 1.86 + 0.05, 0.075, 0.079, 3.9, Z + 0.6, OR);
  // banquette de cuir capitonné, contre le mur de façade
  for (const cx of [10.4]) {
    A.pave(cx - 1.5, cx + 1.5, 0.12, 0.44, Z - 1.0, Z - 0.12, 0x6a3420); A.pave(cx - 1.5, cx + 1.5, 0.44, 0.52, Z - 1.02, Z - 0.3, 0x7d4027);
    A.pave(cx - 1.62, cx + 1.62, 0.44, 0.98, Z - 0.34, Z - 0.06, 0x74391f);
    A.barre([cx - 1.66, 0.98, Z - 0.22], [cx + 1.66, 0.98, Z - 0.22], 0.13, 0x7f4228, 10);
    for (const s of [-1, 1]) { A.pave(cx + s * 1.6 - 0.12, cx + s * 1.6 + 0.12, 0.12, 0.7, Z - 1.0, Z - 0.1, 0x65301c); A.barre([cx + s * 1.6, 0.7, Z - 1.02], [cx + s * 1.6, 0.7, Z - 0.1], 0.13, 0x7f4228, 10); for (const z of [Z - 0.9, Z - 0.2]) A.barre([cx + s * 1.45, 0, z], [cx + s * 1.45, 0.14, z], 0.04, LAITON, 6); }
    for (let i = 0; i < 7; i++) A.add(new THREE.SphereGeometry(0.025, 6, 4).translate(cx - 1.32 + i * 0.44, 0.76, Z - 0.35), LAITON);
    ctx.colliders?.push({ minX: cx - 1.75, maxX: cx + 1.75, minY: 0, maxY: 0.52, minZ: Z - 1.05, maxZ: Z });
  }
  // deux postes de jeu (le troisième a cédé la place au bureau de Jean-Mi : world/geek.js) contre le mur de façade : bureau, écran, clavier, tour, fauteuil baquet
  const ecrans = [];
  for (const cx of [-12.9, -10.6]) {
    const zb = Z - 0.42, NOIR = 0x1b1c1e, ROUGE = 0xb3282a;
    A.pave(cx - 0.95, cx + 0.95, 0.72, 0.77, zb - 0.4, zb + 0.4, 0x54331d); A.pave(cx - 0.95, cx + 0.95, 0.7, 0.72, zb - 0.41, zb + 0.41, LAITON);
    for (const s of [-1, 1]) A.pave(cx + s * 0.86 - 0.04, cx + s * 0.86 + 0.04, 0, 0.7, zb - 0.34, zb + 0.34, NOIR);
    A.pave(cx - 0.42, cx + 0.42, 0.95, 1.45, zb + 0.12, zb + 0.17, NOIR); A.pave(cx - 0.05, cx + 0.05, 0.77, 1.0, zb + 0.14, zb + 0.2, NOIR); A.pave(cx - 0.16, cx + 0.16, 0.77, 0.785, zb + 0.04, zb + 0.26, NOIR);
    A.pave(cx - 0.3, cx + 0.12, 0.77, 0.795, zb - 0.26, zb - 0.12, NOIR); A.pave(cx + 0.24, cx + 0.31, 0.77, 0.8, zb - 0.24, zb - 0.13, NOIR);
    A.pave(cx + 0.56, cx + 0.78, 0.77, 1.2, zb - 0.2, zb + 0.24, NOIR); A.pave(cx + 0.6, cx + 0.74, 0.82, 1.15, zb - 0.206, zb - 0.2, 0xffa52e, 0);
    ecrans.push(new THREE.PlaneGeometry(0.8, 0.46).rotateY(Math.PI).translate(cx, 1.2, zb + 0.115));
    const zf = zb - 0.95; // fauteuil, dos à la salle
    A.pave(cx - 0.25, cx + 0.25, 0.44, 0.54, zf - 0.24, zf + 0.26, NOIR); A.pave(cx - 0.23, cx + 0.23, 0.54, 1.28, zf - 0.28, zf - 0.18, NOIR);
    for (const s of [-1, 1]) { A.pave(cx + s * 0.26 - 0.04, cx + s * 0.26 + 0.04, 0.5, 1.12, zf - 0.27, zf - 0.13, ROUGE); A.pave(cx + s * 0.3 - 0.03, cx + s * 0.3 + 0.03, 0.66, 0.7, zf - 0.14, zf + 0.16, NOIR); }
    A.barre([cx, 0.12, zf], [cx, 0.44, zf], 0.035, 0x8a8d90, 8);
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; A.barre([cx, 0.13, zf], [cx + Math.cos(a) * 0.3, 0.06, zf + Math.sin(a) * 0.3], 0.025, NOIR, 5); }
    ctx.colliders?.push({ minX: cx - 0.95, maxX: cx + 0.95, minY: 0, maxY: 1.2, minZ: zb - 0.42, maxZ: Z });
    ctx.colliders?.push({ minX: cx - 0.3, maxX: cx + 0.3, minY: 0, maxY: 1.2, minZ: zf - 0.3, maxZ: zf + 0.28 });
  }
  poser(mergeGeometries(ecrans), fixe(ecranDePartie()), 'salle-ecrans');
  const amp = [];
  for (const lx of lustres) {
    const y = 5.5, z = -0.3;
    A.barre([lx, y + 0.5, z], [lx, H + 0.4, z], 0.018, LAITON, 5);
    A.tour([[0.0001, -0.5], [0.1, -0.42], [0.05, -0.3], [0.16, -0.12], [0.2, 0.05], [0.07, 0.2], [0.11, 0.42], [0.03, 0.56]], 10, LAITON, lx, y, z);
    for (const [R, dy, n] of [[1.05, 0, 10], [0.62, 0.42, 6]]) {
      A.add(new THREE.TorusGeometry(R, 0.022, 5, 30).rotateX(Math.PI / 2).translate(lx, y + dy, z), LAITON);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, px = lx + Math.cos(a) * R, pz = z + Math.sin(a) * R;
        A.barre([lx + Math.cos(a) * 0.12, y + dy - 0.05, z + Math.sin(a) * 0.12], [px, y + dy, pz], 0.012, LAITON, 4);
        A.barre([px, y + dy, pz], [px, y + dy + 0.16, pz], 0.026, 0xefe6cf, 6);
        A.add(new THREE.ConeGeometry(0.03, 0.12, 5).rotateX(Math.PI).translate(px, y + dy - 0.1, pz), 0xf4efe2);
        amp.push(new THREE.SphereGeometry(0.05, 7, 6).scale(1, 1.6, 1).translate(px, y + dy + 0.24, pz));
      }
    }
  }
  poser(A.fin(), new THREE.MeshBasicMaterial({ vertexColors: true }), 'salle-moulures');
  poser(mergeGeometries(amp), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.1, 1.3) }), 'salle-ampoules');

  // PAR CONTRASTE : tubes au néon sous la corniche et manette au mur du fond
  const tubes = [], tube = (l, x, y, z, ry) => tubes.push(new THREE.CylinderGeometry(0.028, 0.028, l, 6).rotateZ(Math.PI / 2).rotateY(ry).translate(x, y, z));
  tube(2 * X - 0.5, 0, 7.12, -Z + 0.14, 0); tube(2 * X - 0.5, 0, 7.12, Z - 0.14, 0);
  poser(mergeGeometries(tubes), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.5, 0.07) }), 'salle-neon-ambre');
  tubes.length = 0;
  tube(2 * Z - 0.5, X - 0.14, 7.12, 0, Math.PI / 2); tube(2 * Z - 0.5, -X + 0.14, 7.12, 0, Math.PI / 2);
  poser(mergeGeometries(tubes), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.12, 0.06) }), 'salle-neon-rouge');
  poser(new THREE.PlaneGeometry(5.4, 2.7).translate(0, 5.35, -Z + 0.12), fixe(neonManette()), 'salle-neon-manette');
  // l'heure se lit aux fenêtres
  const jour = new THREE.Color(0.93, 0.95, 0.95), nuit = new THREE.Color(0.05, 0.07, 0.12);
  ctx.updatables.push(() => { if (sc.visible) ciel.color.copy(jour).lerp(nuit, Math.min(1, heure() * 1.3)); });
  return G;
}
