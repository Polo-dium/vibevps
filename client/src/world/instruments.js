// INSTRUMENTS DES MUSICIENS DE RUE (28/12/2026) : guitare, contrebasse, accordéon chromatique à boutons, étui
// ouvert, tabouret. En mètres, tables et éclisses en vraies surfaces galbées, bois et filets peints dans un
// atlas à graine fixe. Repère d'un instrument à cordes : x du bouton d'attache vers la tête, z vers l'auditeur
// (0 = la table), y en travers. `prises` : là où vont les mains (world/musiciens.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const T = 512, hasard = (g) => () => { g = (Math.imul(g, 48271) >>> 0) % 2147483647; return g / 2147483647; };
// atlas : (0,0) table de guitare, (1,0) table de contrebasse, (0,1) bois sombre / érable, (1,1) aplats et façade d'accordéon
const CASE = { guitare: [0, 0], basse: [0.5, 0], dos: [0, 0.5], divers: [0.5, 0.5] };
let mat = null;
function matiere() {
  if (mat) return mat;
  const c = document.createElement('canvas'); c.width = c.height = T * 2; const g = c.getContext('2d'), r = hasard(1791), D = T;
  const fil = (x0, y0, w, h, fond, trait, n, k = 0.35, ond = 3) => { g.fillStyle = fond; g.fillRect(x0, y0, w, h); for (let i = 0; i < n; i++) { const x = x0 + r() * w, l = 0.5 + r() * 1.6, p = r() * 7; g.strokeStyle = trait; g.globalAlpha = k * (0.3 + 0.7 * r()); g.lineWidth = l; g.beginPath(); for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.011 + p) * ond, y0 + y); g.stroke(); } g.globalAlpha = 1; };
  const bord = (x0, y0, teinte, k) => { const q = g.createRadialGradient(x0 + D / 2, y0 + D / 2, D * 0.16, x0 + D / 2, y0 + D / 2, D * 0.62); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, teinte); g.globalAlpha = k; g.fillStyle = q; g.fillRect(x0, y0, D, D); g.globalAlpha = 1; };
  // guitare (la table occupe toute la case : u en travers, v le long)
  fil(0, 0, D, D, '#d9a45f', '#8a5423', 260, 0.32, 2); bord(0, 0, '#6e3210', 0.55);
  { const y = D * (1 - 0.335 / 0.5), x = D / 2, sx = D / 0.4, sy = D / 0.5; g.save(); g.translate(x, y); g.scale(sx, sy); for (const [R, e, col] of [[0.066, 0.0035, '#2a1408'], [0.0615, 0.004, '#efe0b8'], [0.057, 0.0035, '#2a1408']]) { g.strokeStyle = col; g.lineWidth = e; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke(); } g.fillStyle = '#120a06'; g.beginPath(); g.arc(0, 0, 0.05, 0, 7); g.fill(); g.fillStyle = 'rgba(70,24,10,0.9)'; g.beginPath(); g.ellipse(0.075, 0.055, 0.036, 0.08, -0.5, 0, 7); g.fill(); g.restore(); }
  // contrebasse : vernis roux, usé là où l'on joue ; ouïes en f, filets
  fil(D, 0, D, D, '#a9652c', '#4c220c', 300, 0.36, 3); bord(D, 0, '#2c1005', 0.8);
  { const X = (y) => D + D / 2 + y * D / 0.7, Y = (x) => D * (1 - x / 1.12); for (const s of [-1, 1]) { g.strokeStyle = '#150a05'; g.lineCap = 'round'; g.lineWidth = 11; g.beginPath(); g.moveTo(X(s * 0.085), Y(0.545)); g.bezierCurveTo(X(s * 0.055), Y(0.53), X(s * 0.075), Y(0.46), X(s * 0.118), Y(0.42)); g.bezierCurveTo(X(s * 0.16), Y(0.38), X(s * 0.18), Y(0.31), X(s * 0.145), Y(0.295)); g.stroke(); for (const [a, b] of [[0.094, 0.532], [0.138, 0.31]]) { g.fillStyle = '#150a05'; g.beginPath(); g.arc(X(s * a), Y(b), 10, 0, 7); g.fill(); } } const q = g.createRadialGradient(X(0.03), Y(0.62), 4, X(0.03), Y(0.62), 70); q.addColorStop(0, 'rgba(214,150,86,0.55)'); q.addColorStop(1, 'rgba(214,150,86,0)'); g.fillStyle = q; g.fillRect(D, 0, D, D); }
  // dos : acajou (moitié gauche), érable flammé (moitié droite)
  fil(0, D, D / 2, D, '#6a2f17', '#2c0f06', 160, 0.4, 2); fil(D / 2, D, D / 2, D, '#8b4a20', '#3c1808', 90, 0.25, 2); for (let i = 0; i < 46; i++) { g.globalAlpha = 0.13; g.fillStyle = i % 2 ? '#d99a55' : '#3a1507'; g.fillRect(D / 2, D + (i / 46) * D + r() * 5, D / 2, 6 + r() * 6); } g.globalAlpha = 1;
  // divers : 8 × 8 aplats en haut ; façade d'accordéon (nacre rouge, grille) dessous
  const plats = ['#18120e', '#efe6d0', '#b9bcc0', '#d8a640', '#2a1b12', '#7a1620', '#40210f', '#2b2d33', '#3d6e5a', '#6b1d2c', '#c9c2b2', '#0b0b0d']; plats.forEach((p, i) => { g.fillStyle = p; g.fillRect(D + (i % 8) * 64, D + Math.floor(i / 8) * 64, 64, 64); });
  { const x0 = D, y0 = D + 128, w = D, h = D - 128; const q = g.createLinearGradient(x0, y0, x0 + w, y0 + h); q.addColorStop(0, '#a3172a'); q.addColorStop(0.5, '#6d0c1b'); q.addColorStop(1, '#8f1424'); g.fillStyle = q; g.fillRect(x0, y0, w, h); for (let i = 0; i < 500; i++) { g.globalAlpha = 0.05 + 0.1 * r(); g.fillStyle = r() > 0.5 ? '#ff8f8f' : '#35040c'; g.beginPath(); g.ellipse(x0 + r() * w, y0 + r() * h, 3 + r() * 16, 2 + r() * 5, r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = '#d9b45a'; g.lineWidth = 5; g.strokeRect(x0 + 14, y0 + 14, w - 28, h - 28); g.fillStyle = '#18060a'; for (let i = 0; i < 7; i++) { g.beginPath(); g.roundRect(x0 + 60 + i * 58, y0 + 60 + Math.abs(i - 3) * 12, 30, h - 120 - Math.abs(i - 3) * 24, 14); g.fill(); } g.strokeStyle = 'rgba(230,205,140,0.8)'; g.lineWidth = 3; for (let i = 0; i < 7; i++) { g.beginPath(); g.roundRect(x0 + 60 + i * 58, y0 + 60 + Math.abs(i - 3) * 12, 30, h - 120 - Math.abs(i - 3) * 24, 14); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  mat = new THREE.MeshPhongMaterial({ map: t, specular: 0x4a4038, shininess: 46 }); mat.defines = { NO_SNOW: '' }; return mat;
}
const plat = (i) => [0.5 + ((i % 8) * 64 + 32) / 1024, 1 - (512 + Math.floor(i / 8) * 64 + 32) / 1024];
const NOIR = 0, IVOIRE = 1, ACIER = 2, LAITON = 3, EBENE = 4, GRENAT = 5, ACAJOU = 6, ARDOISE = 7, VERT = 8, VELOURS = 9, OS = 10, SUIE = 11;
function teinter(g, i) { const [u, v] = plat(i), a = g.attributes.uv.array; for (let k = 0; k < a.length; k += 2) { a[k] = u; a[k + 1] = v; } return g; }
const nu = (g) => { const h = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(h.attributes)) if (!['position', 'normal', 'uv'].includes(n)) h.deleteAttribute(n); return h; };
const boite = (x, y, z, w, h, d, i, rot = null) => { const g = new THREE.BoxGeometry(w, h, d); if (rot) g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]); return teinter(g.translate(x, y, z), i); };
const tige = (a, b, r0, r1, i, n = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r1, r0, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return teinter(g.translate(...A.add(B).multiplyScalar(0.5).toArray()), i); };
const boule = (x, y, z, r, i, n = 6) => teinter(new THREE.SphereGeometry(r, n + 2, n).translate(x, y, z), i);
const lisse = (P) => { const c = new THREE.CatmullRomCurve3(P.map(([x, w]) => new THREE.Vector3(x, w, 0)), false, 'centripetal'); return c.getSpacedPoints(64).map((p) => [p.x, Math.max(0, p.y)]); };

/** CAISSE à partir d'un demi-contour [x, demi-largeur] : table et dos bombés, éclisses. `ucase` : place dans l'atlas */
function caisse(profil, L, l, ep, bombe, ucase, erable) {
  const C = lisse(profil), M = 8, pos = [], nor = [], uv = [], idx = [];
  const nappe = (z, s, [u0, v0], ul, vl) => { const b = pos.length / 3; for (const [x, w] of C) for (let j = 0; j <= M; j++) { const q = (j / M) * 2 - 1, e = Math.min(1, w / (l * 0.6)); pos.push(x, w * q, z + s * bombe * (1 - q ** 4) * e); nor.push(0, q ** 3 * 0.35 * s * (bombe > 0.01 ? 1 : 0.1), s); uv.push(u0 + ul * (0.5 + (w * q) / l / 2 * s), v0 + (vl * x) / L); } for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < M; j++) { const a = b + i * (M + 1) + j, c = a + M + 1; s > 0 ? idx.push(a, c, a + 1, a + 1, c, c + 1) : idx.push(a, a + 1, c, a + 1, c + 1, c); } };
  const y0 = 1 - ucase[1] - 0.5; nappe(0, 1, [ucase[0], y0], 0.5, 0.5); const du = erable ? 0.25 : 0; nappe(-ep, -1, [du, 0], 0.25, 0.5);
  for (const s of [-1, 1]) { const b = pos.length / 3; C.forEach(([x, w], i) => { const p = C[Math.max(0, i - 1)], n = C[Math.min(C.length - 1, i + 1)], tx = n[0] - p[0], ty = n[1] - p[1], k = Math.hypot(tx, ty) || 1; for (const z of [0, -ep]) { pos.push(x, s * w, z); nor.push(-ty / k, (s * tx) / k, 0); uv.push(du + 0.02 + 0.2 * (z ? 1 : 0), (0.5 * x) / L); } }); for (let i = 0; i < C.length - 1; i++) { const a = b + i * 2; s < 0 ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  // filet clair au bord de la table
  const fu = plat(erable ? EBENE : IVOIRE); for (const s of [-1, 1]) { const b = pos.length / 3; for (const [x, w] of C) { pos.push(x, s * w, 0.0012, x, s * Math.max(0, w - 0.006), 0.0016 + (bombe > 0.01 ? 0.004 : 0)); nor.push(0, 0, 1, 0, 0, 1); uv.push(...fu, ...fu); } for (let i = 0; i < C.length - 1; i++) { const a = b + i * 2; s > 0 ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const memo = new Map(); const une = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const piece = (nom, L) => { const m = new THREE.Mesh(une(nom, () => mergeGeometries(L().map(nu))), matiere()); m.name = nom; m.castShadow = true; return m; };

export function guitare() {
  const g = piece('guitare', () => {
    const L = [caisse([[0, 0], [0.012, 0.09], [0.06, 0.168], [0.14, 0.195], [0.22, 0.165], [0.285, 0.128], [0.35, 0.132], [0.42, 0.143], [0.475, 0.115], [0.498, 0.05], [0.5, 0]], 0.5, 0.2, 0.105, 0.003, CASE.guitare, false)];
    const man = new THREE.CylinderGeometry(0.0255, 0.03, 0.31, 10, 1, false, -Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI).scale(1, 1, 0.8); L.push(teinter(man.translate(0.645, 0, 0.004), ACAJOU)); // manche demi-rond
    L.push(boite(0.6, 0, 0.0075, 0.4, 0.056, 0.007, EBENE), boite(0.8, 0, 0.012, 0.005, 0.052, 0.012, OS), boite(0.15, 0, 0.006, 0.03, 0.15, 0.01, EBENE), boite(0.155, 0, 0.0135, 0.004, 0.075, 0.006, OS));
    for (let i = 1; i <= 17; i++) { const x = 0.15 + 0.65 * 2 ** (-i / 12); if (x > 0.41) L.push(boite(x, 0, 0.0115, 0.0018, 0.054, 0.0016, LAITON)); if ([3, 5, 7, 9].includes(i)) L.push(boule(0.15 + 0.65 * (2 ** (-i / 12) + 2 ** (-(i - 1) / 12)) / 2, 0, 0.0105, 0.004, IVOIRE, 4)); }
    L.push(boite(0.895, 0, -0.012, 0.185, 0.074, 0.016, ACAJOU, [0, 0.16, 0])); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { L.push(tige([0.845 + i * 0.045, s * 0.03, -0.006 - i * 0.007], [0.845 + i * 0.045, s * 0.06, -0.016 - i * 0.007], 0.003, 0.003, ACIER, 5), boule(0.845 + i * 0.045, s * 0.064, -0.017 - i * 0.007, 0.0095, IVOIRE, 4), tige([0.845 + i * 0.045, s * 0.02, -0.004 - i * 0.007], [0.845 + i * 0.045, s * 0.02, 0.012 - i * 0.007], 0.0035, 0.0035, ACIER, 5)); }
    for (let i = 0; i < 6; i++) { const y = (i - 2.5) * 0.0092; L.push(boite(0.477, y * 0.92, 0.0165, 0.65, i < 3 ? 0.0013 : 0.0009, 0.0011, i < 3 ? LAITON : ACIER, [0, 0.0035, 0])); }
    return L;
  });
  g.userData.prises = { rosace: [0.3, 0, 0.02], sillet: 0.8, chevalet: 0.15, corde: 0.65 }; return g;
}
export function contrebasse() {
  const g = piece('contrebasse', () => {
    const L = [caisse([[0, 0], [0.015, 0.12], [0.08, 0.27], [0.2, 0.335], [0.33, 0.315], [0.415, 0.262], [0.43, 0.245], [0.45, 0.2], [0.55, 0.183], [0.65, 0.198], [0.67, 0.232], [0.69, 0.24], [0.8, 0.256], [0.92, 0.215], [1.02, 0.12], [1.09, 0.035], [1.12, 0]], 1.12, 0.35, 0.19, 0.026, CASE.basse, true)];
    const man = new THREE.CylinderGeometry(0.021, 0.032, 0.42, 12, 1, false, -Math.PI / 2, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI); L.push(teinter(man.rotateY(0.02).translate(1.29, 0, 0.03), ACAJOU), teinter(new THREE.CylinderGeometry(0.03, 0.045, 0.16, 12).rotateZ(-Math.PI / 2).translate(1.04, 0, -0.03), ACAJOU));
    L.push(boite(1.08, 0, 0.062, 0.84, 0.062, 0.016, NOIR, [0, 0.055, 0])); // touche d'ébène
    L.push(boite(0.4, 0, 0.088, 0.011, 0.14, 0.13, OS), boite(0.4, 0, 0.04, 0.024, 0.055, 0.05, EBENE), boite(0.2, 0, 0.085, 0.27, 0.085, 0.02, NOIR, [0, -0.16, 0]), tige([0, 0, -0.09], [-0.24, 0, -0.09], 0.008, 0.005, ACIER), boule(0.0, 0, -0.09, 0.026, NOIR), boule(-0.24, 0, -0.09, 0.011, NOIR));
    L.push(boite(1.565, 0, 0.022, 0.17, 0.052, 0.05, ACAJOU), boite(1.565, 0, 0.044, 0.13, 0.03, 0.012, NOIR)); // cheviller et volute
    for (let i = 0; i < 26; i++) { const a = i * 0.42, R = 0.052 - i * 0.0017; L.push(boule(1.675 + Math.cos(a) * R * 0.75, 0, -0.005 + Math.sin(a) * R * 0.75, 0.017 - i * 0.0002, ACAJOU, 4)); } L.push(teinter(new THREE.CylinderGeometry(0.034, 0.034, 0.05, 12).translate(1.675, 0, -0.005), ACAJOU));
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, x = 1.51 + i * 0.035; L.push(tige([x, s * 0.02, 0.02], [x, s * 0.07, 0.012], 0.005, 0.005, LAITON), boite(x, s * 0.085, 0.01, 0.034, 0.03, 0.007, LAITON)); const y = (i - 1.5) * 0.021; L.push(tige([0.31, y * 0.9, 0.105], [0.4, y * 1.2, 0.158], 0.0014, 0.0014, ACIER, 4), tige([0.4, y * 1.2, 0.158], [1.48, y * 0.55, 0.052], 0.0016 - i * 0.0001, 0.0014, ACIER, 4)); }
    return L;
  });
  g.userData.prises = { pince: [0.72, 0, 0.13], sillet: 1.48, chevalet: 0.4 }; return g;
}
/** accordéon : `ouvrir(k)` 0 → 1 tire le soufflet. Repère : x vers la droite du musicien, y en haut, −z devant */
export function accordeon() {
  const g = new THREE.Group(), H = 0.4, P = 0.2;
  const coffre = (s) => piece(s > 0 ? 'accordeon-droit' : 'accordeon-gauche', () => {
    const L = [], w = s > 0 ? 0.085 : 0.075; const face = new THREE.PlaneGeometry(H * 0.92, w * 0.9).rotateZ(Math.PI / 2).rotateY(Math.PI); // façade nacrée
    { const a = face.attributes.uv.array; for (let k = 0; k < a.length; k += 2) { a[k] = 0.5 + 0.5 * a[k]; a[k + 1] = 0.375 * a[k + 1]; } }
    L.push(boite(s * w / 2, 0, 0, w, H, P, GRENAT), face.translate(s * w / 2, 0, -P / 2 - 0.001)); for (const y of [-1, 1]) L.push(boite(s * w / 2, y * H * 0.495, 0, w + 0.004, 0.012, P + 0.006, LAITON)); L.push(boite(s * 0.002, 0, 0, 0.008, H + 0.006, P + 0.006, IVOIRE));
    if (s > 0) { L.push(boite(w + 0.018, 0, 0.02, 0.036, H * 0.94, 0.085, SUIE)); for (let c = 0; c < 5; c++) for (let i = 0; i < 19; i++) L.push(teinter(new THREE.CylinderGeometry(0.0062, 0.0068, 0.007, 7).rotateZ(-Math.PI / 2).translate(w + 0.039, -H * 0.42 + i * 0.0187 + (c % 2) * 0.009, -0.016 + c * 0.0165), (i * 3 + c * 2) % 7 < 3 ? NOIR : IVOIRE)); L.push(boite(w * 0.45, H / 2 + 0.012, 0, 0.05, 0.012, 0.09, LAITON)); }
    else { for (let c = 0; c < 6; c++) for (let i = 0; i < 17; i++) L.push(teinter(new THREE.CylinderGeometry(0.0045, 0.005, 0.006, 6).rotateZ(Math.PI / 2).translate(-w - 0.003, -H * 0.38 + i * 0.019 + c * 0.004, -0.05 + c * 0.017), c === 2 && i === 8 ? ACIER : IVOIRE)); const an = new THREE.TorusGeometry(0.13, 0.007, 5, 14, Math.PI).rotateZ(Math.PI / 2).scale(0.42, 1, 3.4); L.push(teinter(an.translate(-w + 0.004, 0, 0.055), SUIE)); }
    return L;
  });
  const d = coffre(1), q = coffre(-1); q.position.x = -0.1;
  const N = 13, souf = piece('accordeon-soufflet', () => { const L = [], n = new THREE.BufferGeometry(), pos = [], uv = [], id = []; const c1 = plat(ARDOISE), c2 = plat(GRENAT); for (let i = 0; i <= N * 2; i++) { const k = i % 2 ? 0.485 : 0.45, z = i % 2 ? 0.485 : 0.44; const x = -i / (N * 2); for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { pos.push(x, a * H * k, b * P * z); uv.push(...(i % 2 ? c2 : c1)); } } for (let i = 0; i < N * 2; i++) for (let f = 0; f < 4; f++) { const a = i * 4 + f, b = i * 4 + (f + 1) % 4; id.push(a, a + 4, b, b, a + 4, b + 4); } n.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); n.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); n.setIndex(id); const e = n.toNonIndexed(); e.computeVertexNormals(); L.push(e); return L; });
  souf.material = matiere().clone(); souf.material.side = THREE.DoubleSide; g.add(d, q, souf);
  g.userData.ouvrir = (k) => { const l = 0.07 + 0.2 * k; q.position.set(-l * Math.cos(0.32 * k), -l * 0.12 * k, l * 0.1 * k); q.rotation.set(0, -0.28 * k, 0.22 * k); souf.scale.x = l; souf.rotation.set(0, -0.14 * k, 0.12 * k); };
  g.userData.gauche = q; g.userData.ouvrir(0.4); return g;
}
/** bretelles de l'accordéon, sur les épaules (repère du musicien, y depuis le sol) */
export const bretelles = () => piece('bretelles', () => [-1, 1].map((s) => { const c = new THREE.CatmullRomCurve3([[0.07, 1.29, -0.13], [0.1, 1.42, -0.115], [0.125, 1.5, -0.02], [0.115, 1.45, 0.1], [0.08, 1.3, 0.135], [0.03, 1.12, 0.13]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z))); return teinter(new THREE.TubeGeometry(c, 22, 0.016, 5), SUIE); }));
/** étui ouvert par terre, quelques pièces dedans ; longueur selon l'instrument */
export function etui(L = 1.05, l = 0.42) {
  const g = piece(`etui-${L}`, () => {
    const B = [], h = 0.1, P = [[-L / 2, l * 0.34], [-L * 0.36, l * 0.5], [-L * 0.12, l * 0.42], [L * 0.05, l * 0.36], [L * 0.16, l * 0.15], [L * 0.45, l * 0.15], [L / 2, l * 0.1]];
    const forme = new THREE.Shape(); P.forEach(([x, w], i) => (i ? forme.lineTo(x, w) : forme.moveTo(x, w))); [...P].reverse().forEach(([x, w]) => forme.lineTo(x, -w)); forme.closePath();
    const fond = new THREE.ShapeGeometry(forme).rotateX(-Math.PI / 2); B.push(teinter(fond.clone().translate(0, 0.05, 0), VELOURS)); const pts = forme.getPoints();
    const bords = (dx, dy, dz, rot) => { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], e = Math.hypot(b.x - a.x, b.y - a.y); if (e < 1e-4) continue; const m = new THREE.BoxGeometry(e + 0.012, h, 0.012).rotateY(Math.atan2(b.y - a.y, b.x - a.x)).translate((a.x + b.x) / 2, h / 2, -(a.y + b.y) / 2); if (rot) m.rotateX(rot); B.push(teinter(m.translate(dx, dy, dz), SUIE)); } };
    bords(0, 0, 0); { const c = teinter(new THREE.ShapeGeometry(forme).rotateX(-Math.PI / 2).translate(0, 0.012, 0), VELOURS).rotateX(1.75); B.push(c.translate(0, l * 0.55 + 0.03, -l * 0.62)); bords(0, l * 0.55 + 0.03, -l * 0.62, 1.75); const dos = teinter(new THREE.ShapeGeometry(forme).rotateX(Math.PI / 2), SUIE).rotateX(1.75); B.push(dos.translate(0, l * 0.55 + 0.03, -l * 0.622)); }
    const r = hasard(77); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 0.11; B.push(teinter(new THREE.CylinderGeometry(0.0115, 0.0115, 0.0022, 9).rotateX((r() - 0.5) * 0.25).translate(-L * 0.28 + Math.cos(a) * d * 1.5, 0.0525 + r() * 0.004, Math.sin(a) * d), r() > 0.4 ? LAITON : ACIER)); }
    B.push(boite(-L * 0.2, 0.054, 0.06, 0.12, 0.001, 0.062, VERT, [0, 0.5, 0])); return B;
  }); return g;
}
export function tabouret() { return piece('tabouret', () => { const L = [teinter(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 20).translate(0, 0.445, 0), SUIE), teinter(new THREE.CylinderGeometry(0.172, 0.172, 0.012, 20).translate(0, 0.42, 0), ACIER)]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; L.push(tige([Math.cos(a) * 0.11, 0.42, Math.sin(a) * 0.11], [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], 0.011, 0.011, ACIER)); } const an = new THREE.TorusGeometry(0.155, 0.007, 5, 20).rotateX(Math.PI / 2).translate(0, 0.17, 0); L.push(teinter(an, ACIER)); return L; }); }
/** pièce, chapeau de la statue… : petits objets au même matériau */
export const petitePiece = () => piece('piece-de-monnaie', () => [teinter(new THREE.CylinderGeometry(0.0125, 0.0125, 0.0024, 12), LAITON)]);
