import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { monumentMaterials } from './monuments.js';
import { eclairer } from './saintPaul.js';
import { withMatiere } from '../render/matieres.js';
import { currentSeason } from './seasons.js';
import { bushGeometry, bushMaterial } from './sousbois.js';
import { bareCrownGeometry, bareCrownMaterial, bareTrunkGeometry, everCrownGeometry, everFoliageMaterial, planeBarkTexture, treeCrownGeometry, treeFoliageMaterial, treeTrunkGeometry } from './trees.js';

// LA MAISON DE LA GRANDE RUE, À SAINTE-FOY-LÈS-LYON (31/12/2026, demande de Polo).
// Au-delà de la carte détaillée, la ville est faite de pavés simplifiés (world/couronne.js) ; ici, une
// vraie maison d'angle les remplace : façade d'enduit ocre rosé sur la rue, porte à losanges, mur dont le
// chaperon plonge vers un grand portail à piliers, pignon nord à fronton, toits de tuiles, voisine à
// boutique, et derrière, le jardin clos (pelouse, grand arbre rond, prunier pourpre, massifs).
// Volumes, travées et hauteurs relevés à l'œil sur des vues de rue et du ciel ; tout est redessiné ici,
// aucune image reprise. Ce qui ne se voit pas de la rue (perron, façade du jardin) est imaginé.
//
// Repère : u vers le NORD le long de la rue, v vers la RUE (l'est), origine = angle nord-est de la maison,
// y depuis le trottoir. Mètres réels. planFoy() est pur : cityReal.js y lit où ne pas planter d'arbre.

const O = [-2172.8, 2519.0], AX = 0.114, AZ = -0.99348;
const EAVE = 10.9, MA = { u0: -7.3, u1: 0, v0: -16.5, v1: 0 }, MB = { u0: -16.3, u1: -7.3, v0: -17.2, v1: 0 }, MC = { u0: -24, u1: -16.3, v0: -17.2, v1: 0 }, MG = { u0: 12.2, u1: 26, v0: -10, v1: 0.2 };
const JARDIN = { u0: -24.4, u1: 7.4, v0: -52, v1: -17 };
const local = (x, z) => { const dx = x - O[0], dz = z - O[1]; return [dx * AX + dz * AZ, -dx * AZ + dz * AX]; };
const monde = (u, v) => [O[0] + AX * u - AZ * v, O[1] + AZ * u + AX * v];
const dans = (r, u, v, e = 0) => u > r.u0 - e && u < r.u1 + e && v > r.v0 - e && v < r.v1 + e;
const lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Où sont la maison, ses voisines et le jardin (pur). */
export function planFoy() {
  return {
    local, monde,
    /** pas d'arbre relevé ici : les cimes du LiDAR y sont des toits, et le jardin est planté à la main */
    sansArbre: (x, z) => { if (Math.abs(x - O[0]) > 70 || Math.abs(z - O[1]) > 60) return false; const [u, v] = local(x, z); return (u > -36 && u < 7.4 && v > -52 && v < 4) || dans(MG, u, v, 1); },
    /** pavés de la couronne remplacés par la maison et ses voisines (le centre du pavé) */
    sansPave: (x, z) => { if (Math.abs(x - O[0]) > 50 || Math.abs(z - O[1]) > 40) return false; const [u, v] = local(x, z); return (u > -26 && u < 7.4 && v > -50 && v < 0.5) || dans(MG, u, v, 1); },
  };
}

// ---------------------------------------------------------------- l'atlas : menuiseries, ferronneries, boutique
const A = 1024;
const C = { fen: [0, 0, 160, 320], porteF: [160, 0, 160, 320], volet: [320, 0, 96, 320], voletBrun: [416, 0, 96, 320], porte: [512, 0, 176, 320], garage: [688, 0, 336, 320], boutique: [0, 320, 640, 320], persienne: [640, 320, 224, 256], numero: [864, 320, 80, 64], bis: [864, 484, 120, 64], sens: [944, 320, 80, 80], vantail: [0, 640, 256, 384], rail: [256, 640, 192, 144], vert: [448, 640, 320, 224], petite: [768, 640, 128, 160], grille: [256, 784, 192, 224], velux: [896, 640, 128, 160], vitrine2: [448, 864, 448, 160], blanc: [900, 420, 60, 60] };
function atlas() {
  const cv = document.createElement('canvas'), ce = document.createElement('canvas'); cv.width = cv.height = A; ce.width = ce.height = A / 2;
  const g = cv.getContext('2d'), e = ce.getContext('2d'); e.fillStyle = '#000'; e.fillRect(0, 0, A, A); e.scale(0.5, 0.5);
  let sd = 3069110; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const dansCase = (n, f) => { const [x, y, w, h] = C[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const lueur = (n, f) => { const [x, y, w, h] = C[n]; e.save(); e.beginPath(); e.rect(x, y, w, h); e.clip(); e.translate(x, y); f(w, h); e.restore(); };
  const bois = (c, x, y, w, h, n = 14) => { R(c, x, y, w, h); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,235,210'},${0.03 + rnd() * 0.07})`; g.fillRect(x + rnd() * w, y, 1 + rnd() * 3, h); } };
  const vitre = (x, y, w, h) => { const q = g.createLinearGradient(x, y, x + w * 0.4, y + h); q.addColorStop(0, '#5d6f80'); q.addColorStop(0.5, '#33404c'); q.addColorStop(1, '#1f272e'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(235,238,240,0.30)'; g.fillRect(x, y, w * 0.3, h); g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x + w * 0.5, y); g.lineTo(x + w * 0.8, y); g.lineTo(x + w * 0.4, y + h); g.lineTo(x + w * 0.1, y + h); g.fill(); };
  const chaud = (x, y, w, h) => { const q = e.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#ffcf86'); q.addColorStop(1, '#a8642a'); e.fillStyle = q; e.fillRect(x, y, w, h); };
  const croisee = (n, cols, rangs, cadre, blanc = '#e9e6de') => { dansCase(n, (w, h) => { R(blanc, 0, 0, w, h); R('rgba(0,0,0,0.25)', 0, 0, w, 3); for (let b = 0; b < 2; b++) { const x0 = b ? w / 2 + cadre * 0.35 : cadre, lw = w / 2 - cadre * 1.35, ph = (h - cadre * 2) / rangs, pw = lw / cols; for (let i = 0; i < cols; i++) for (let j = 0; j < rangs; j++) vitre(x0 + i * pw + 2, cadre + j * ph + 2, pw - 4, ph - 4); } R('rgba(60,50,40,0.35)', w / 2 - 1, 0, 2, h); }); lueur(n, (w, h) => { for (let b = 0; b < 2; b++) { const x0 = b ? w / 2 + cadre * 0.35 : cadre, lw = w / 2 - cadre * 1.35, ph = (h - cadre * 2) / rangs, pw = lw / cols; for (let i = 0; i < cols; i++) for (let j = 0; j < rangs; j++) chaud(x0 + i * pw + 2, cadre + j * ph + 2, pw - 4, ph - 4); } }); };
  croisee('fen', 1, 3, 12); croisee('porteF', 2, 6, 11, '#f0eee8'); croisee('petite', 1, 1, 10);
  const lames = (n, c, ombre) => dansCase(n, (w, h) => { bois(c, 0, 0, w, h, 8); for (const [a, b] of [[14, h * 0.47], [h * 0.53, h - 14]]) { R(ombre, 12, a, w - 24, b - a); for (let y = a + 2; y < b - 4; y += 11) { R(c, 12, y, w - 24, 7); R('rgba(255,255,255,0.18)', 12, y, w - 24, 2); } } R('#3a3a38', 0, 40, 26, 5); R('#3a3a38', 0, h - 46, 26, 5); });
  lames('volet', '#9fb0b3', '#5c6a6c'); lames('voletBrun', '#7f8488', '#3f4346');
  // la porte de la maison : bois rouge sombre, grands losanges de marqueterie, imposte à barreaux
  dansCase('porte', (w, h) => {
    bois('#5b2a20', 0, 0, w, h, 26); R('#2a1512', 10, 10, w - 20, 46); for (let i = 0; i < 9; i++) R('#6d3527', 14 + i * ((w - 28) / 8.4), 10, 7, 46);
    R('#3d1c16', 0, 60, w, 7); g.save(); g.beginPath(); g.rect(12, 74, w - 24, h - 86); g.clip();
    const mx = w / 2, my = 74 + (h - 86) / 2; for (let k = 11; k > 0; k--) { g.fillStyle = k % 2 ? '#6a3024' : '#54251c'; const q = k * 19; g.beginPath(); g.moveTo(mx, my - q * 1.35); g.lineTo(mx + q, my); g.lineTo(mx, my + q * 1.35); g.lineTo(mx - q, my); g.fill(); g.strokeStyle = 'rgba(20,8,5,0.55)'; g.lineWidth = 2; g.stroke(); }
    g.strokeStyle = '#2b120d'; g.lineWidth = 6; g.beginPath(); g.moveTo(12, 74); g.lineTo(w - 12, h - 12); g.moveTo(w - 12, 74); g.lineTo(12, h - 12); g.stroke(); g.restore();
    g.strokeStyle = '#34170f'; g.lineWidth = 5; g.strokeRect(10, 72, w - 20, h - 82); R('#c9a24e', w - 34, h * 0.6, 8, 26);
  });
  // la porte de garage : quatre vantaux de bois verni, petits jours en haut
  dansCase('garage', (w, h) => { for (let i = 0; i < 4; i++) { const x = (i * w) / 4; bois('#7c4520', x, 0, w / 4, h, 16); R('#3b1f0e', x, 0, 3, h); R('#1d1a18', x + 16, 14, w / 4 - 32, 58); R('#7c4520', x + w / 8 - 3, 14, 6, 58); for (const [a, b] of [[86, 118], [216, 92]]) { R('rgba(30,12,4,0.55)', x + 12, a, w / 4 - 24, b); bois('#86501f', x + 16, a + 5, w / 4 - 32, b - 10, 6); } } });
  // la boutique de la voisine : boiserie gris bleuté, vitrine, porte grillagée ; enseigne inventée
  dansCase('boutique', (w, h) => {
    bois('#a3a7aa', 0, 0, w, h, 10); R('#7d8892', 0, 66, w, 6); R('#a7b1b9', 0, 0, w, 5); g.strokeStyle = '#74808a'; g.lineWidth = 3; g.strokeRect(20, 12, w - 40, 46);
    g.fillStyle = '#c79f4c'; g.font = '600 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ÉPICERIE FINE', w / 2, 37);
    vitre(36, 88, 250, 170); g.fillStyle = '#6b4a2c'; for (let y = 140; y < 250; y += 38) g.fillRect(44, y, 234, 5); for (let i = 0; i < 42; i++) { const x = 48 + rnd() * 220, y = 140 + Math.floor(rnd() * 3) * 38, q = 8 + rnd() * 12; R(['#b5532f', '#d9b25a', '#7c8f4c', '#e6dcc4', '#8c3a34'][i % 5], x, y - q, 9 + rnd() * 6, q); }
    R('#7d8892', 156, 84, 7, 178); g.strokeStyle = '#6f7a84'; g.strokeRect(36, 270, 250, 40);
    for (const x of [320, 520]) { g.strokeStyle = '#6f7a84'; g.lineWidth = 4; g.strokeRect(x, 88, 84, 222); g.beginPath(); g.moveTo(x + 8, 150); g.quadraticCurveTo(x + 42, 112, x + 76, 150); g.lineTo(x + 76, 300); g.lineTo(x + 8, 300); g.closePath(); g.stroke(); }
    R('#20262b', 420, 84, 84, 230); g.strokeStyle = '#c9ccce'; g.lineWidth = 1.6; for (let i = -16; i < 16; i++) { g.beginPath(); g.moveTo(420 + i * 12, 84); g.lineTo(420 + i * 12 + 130, 314); g.moveTo(504 - i * 12, 84); g.lineTo(504 - i * 12 - 130, 314); g.save(); g.beginPath(); g.restore(); }
    g.save(); g.beginPath(); g.rect(420, 84, 84, 230); g.clip(); for (let i = -20; i < 20; i++) { g.beginPath(); g.moveTo(420 + i * 13, 84); g.lineTo(420 + i * 13 + 130, 314); g.moveTo(504 - i * 13, 84); g.lineTo(504 - i * 13 - 130, 314); g.stroke(); } g.restore(); R('#8f9aa4', 412, 80, 8, 236); R('#8f9aa4', 504, 80, 8, 236);
  });
  lueur('boutique', () => { const q = e.createLinearGradient(0, 88, 0, 258); q.addColorStop(0, '#e0a558'); q.addColorStop(1, '#6d4420'); e.fillStyle = q; e.fillRect(36, 88, 250, 170); });
  dansCase('persienne', (w, h) => { for (let i = 0; i < 4; i++) { const x = (i * w) / 4; bois('#8b9189', x, 0, w / 4, h, 5); R('#4e534d', x + 7, 12, w / 4 - 14, h - 24); for (let y = 14; y < h - 16; y += 10) { R('#8b9189', x + 7, y, w / 4 - 14, 6); R('#a5aba2', x + 7, y, w / 4 - 14, 2); } R('#3e423d', x, 0, 2, h); } });
  g.clearRect(...C.numero); dansCase('numero', (w, h) => { g.fillStyle = '#23201d'; g.font = 'bold 52px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('30', w / 2, h / 2 + 3); });
  g.clearRect(...C.bis); dansCase('bis', (w, h) => { g.fillStyle = '#23201d'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = 'bold 50px Georgia, serif'; g.fillText('30', 6, h / 2 + 3); g.font = 'italic bold 30px Georgia, serif'; g.fillText('bis', 66, h / 2 + 8); });
  g.clearRect(...C.sens); dansCase('sens', (w) => { g.fillStyle = '#e8e8e4'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 1, 0, 7); g.fill(); g.fillStyle = '#b3202a'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 4, 0, 7); g.fill(); g.fillStyle = '#efefec'; g.fillRect(14, w / 2 - 7, w - 28, 14); });
  // un vantail du portail : bas plein à losanges, haut ajouré en croisillons
  g.clearRect(...C.vantail); dansCase('vantail', (w, h) => {
    const F = '#4c2a20', H2 = h * 0.52; R('#53301f', 0, H2, w, h - H2); g.save(); g.beginPath(); g.rect(14, H2 + 14, w - 28, h - H2 - 28); g.clip(); g.strokeStyle = 'rgba(25,10,6,0.75)'; g.lineWidth = 5; for (let i = -6; i < 8; i++) { g.beginPath(); g.moveTo(i * 52, H2); g.lineTo(i * 52 + 130, h); g.moveTo(i * 52 + 130, H2); g.lineTo(i * 52, h); g.stroke(); } g.restore();
    g.strokeStyle = F; g.lineWidth = 9; for (let i = -6; i < 8; i++) { g.beginPath(); g.moveTo(i * 46, 0); g.lineTo(i * 46 + 92, H2); g.moveTo(i * 46 + 92, 0); g.lineTo(i * 46, H2); g.stroke(); }
    for (const [x, y, a, b] of [[0, 0, w, 14], [0, H2 - 7, w, 14], [0, h - 14, w, 14], [0, 0, 14, h], [w - 14, 0, 14, h]]) R(F, x, y, a, b); R('rgba(255,200,160,0.12)', 0, 0, w, 3);
  });
  // garde-corps en éventail des hautes fenêtres
  g.clearRect(...C.rail); dansCase('rail', (w, h) => { const F = '#22211f'; g.strokeStyle = F; g.lineWidth = 5; for (let k = 0; k < 4; k++) { const x = (k + 0.5) * (w / 4); for (const a of [-0.75, -0.38, 0, 0.38, 0.75]) { g.beginPath(); g.moveTo(x, h - 10); g.lineTo(x + Math.sin(a) * 40, h - 10 - Math.cos(a) * (h - 30)); g.stroke(); } g.beginPath(); g.arc(x, h * 0.46, w / 8, Math.PI, 0); g.stroke(); } R(F, 0, 0, w, 9); R(F, 0, h - 12, w, 8); R(F, 0, 0, 7, h); R(F, w - 7, 0, 7, h); });
  dansCase('vert', (w, h) => { bois('#7f9d8f', 0, 0, w, h, 24); for (let i = 0; i < 4; i++) { const x = (i * w) / 4; for (const [a, b] of [[16, 86], [114, 96]]) { R('#5f7a6e', x + 14, a, w / 4 - 28, b); R('#8aa89a', x + 18, a + 5, w / 4 - 36, b - 9); } } R('#4a5f56', w / 2 - 2, 0, 4, h); });
  dansCase('grille', (w, h) => { vitre(0, 0, w, h); R('#d8d4ca', 0, 0, w, 10); R('#d8d4ca', w / 2 - 5, 0, 10, h); R('#d8d4ca', 0, 0, 9, h); R('#d8d4ca', w - 9, 0, 9, h); for (let i = 0; i < 9; i++) R('#2b2d30', 8 + i * (w / 8.4), 0, 5, h); R('#2b2d30', 0, h * 0.5, w, 5); });
  dansCase('velux', (w, h) => { R('#3b3f43', 0, 0, w, h); const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#93a9bd'); q.addColorStop(1, '#4d5c6a'); g.fillStyle = q; g.fillRect(9, 9, w - 18, h - 18); }); lueur('velux', (w, h) => { e.fillStyle = '#8a5a2a'; e.fillRect(9, 9, w - 18, h - 18); });
  dansCase('vitrine2', (w, h) => { bois('#4f5b4a', 0, 0, w, h, 8); vitre(24, 34, 200, 100); vitre(320, 34, 104, 100); R('#39432f', 240, 30, 64, 128); vitre(248, 38, 48, 76); });
  dansCase('blanc', (w, h) => R('#fff', 0, 0, w, h));
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const emi = new THREE.CanvasTexture(ce); emi.colorSpace = THREE.SRGBColorSpace; return { map, emi };
}
// enduit taché par la pluie, à l'échelle du mètre (une image = 6 m)
function enduitTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'); g.fillStyle = '#f1f1f1'; g.fillRect(0, 0, 512, 512);
  let sd = 77; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 260; i++) { const x = rnd() * 512, y = rnd() * 512, r = 14 + rnd() * 60, q = g.createRadialGradient(x, y, 0, x, y, r), c = rnd() < 0.55 ? '120,104,92' : '255,255,255'; q.addColorStop(0, `rgba(${c},${0.03 + rnd() * 0.05})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.setTransform(1, 0, 0, 1, dx, dy); g.fillRect(x - r, y - r, r * 2, r * 2); } }
  g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 46; i++) { const x = rnd() * 512; g.fillStyle = `rgba(110,92,80,${0.03 + rnd() * 0.05})`; g.fillRect(x, rnd() * 300, 1 + rnd() * 4, 60 + rnd() * 200); }
  const im = g.getImageData(0, 0, 512, 512), d = im.data; for (let i = 0; i < d.length; i += 4) { const k = (rnd() - 0.5) * 13; d[i] += k; d[i + 1] += k; d[i + 2] += k; } g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ---------------------------------------------------------------- petit atelier : quads rangés par matière
class Atelier {
  constructor() { this.m = new Map(); this.c = new THREE.Color(); }
  sac(k) { let s = this.m.get(k); if (!s) this.m.set(k, (s = { p: [], n: [], t: [], c: [] })); return s; }
  /** quatre coins (sens direct vu de dehors), texture et teinte par coin */
  quad(k, P, T, coul, bas = 1, haut = bas) {
    const s = this.sac(k), [a, b, c, d] = P, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...n) || 1; this.c.set(coul);
    for (const i of [0, 1, 2, 0, 2, 3]) { const p = P[i], q = i < 2 ? bas : haut, N = [n[0] / l, n[1] / l, n[2] / l]; s.p.push(...monde(p[0], p[2]).toSpliced(1, 0, p[1])); s.n.push(AX * N[0] - AZ * N[2], N[1], AZ * N[0] + AX * N[2]); s.t.push(...(T ? T[i] : [0, 0])); s.c.push(this.c.r * q, this.c.g * q, this.c.b * q); }
  }
  tri(k, P, T, coul) { this.quad(k, [P[0], P[1], P[2], P[2]], T && [T[0], T[1], T[2], T[2]], coul); }
  geo(k) { const s = this.m.get(k); if (!s) return null; const g = new THREE.BufferGeometry(); for (const [nom, v, n] of [['position', s.p, 3], ['normal', s.n, 3], ['uv', s.t, 2], ['color', s.c, 3]]) g.setAttribute(nom, new THREE.Float32BufferAttribute(v, n)); g.computeBoundingSphere(); return g; }
}
// une FACE de mur : origine (u, v), sens « vers la droite, vu de dehors » ; pt(t, y, d) = d mètres devant le mur
const face = (u, v, du, dv) => { const l = Math.hypot(du, dv); du /= l; dv /= l; return { L: l, pt: (t, y, d = 0) => [u + du * t - dv * d, y, v + dv * t + du * d] }; };
const uvCase = (n, miroir) => { const [x, y, w, h] = C[n], e = 1.5, a = (x + e) / A, b = (x + w - e) / A, c = 1 - (y + h - e) / A, d = 1 - (y + e) / A; return miroir ? [[b, c], [a, c], [a, d], [b, d]] : [[a, c], [b, c], [b, d], [a, d]]; };

/** Bâtit la maison. o : { }. Rend { sol, dedans } ou null hors de Lyon. */
export function buildMaisonSteFoy(ctx) {
  if (!ctx.foy || !ctx.terrainHeight) return null;
  const terrain = ctx.terrainHeight, nu = (u, v) => { const s = ctx.solY; ctx.solY = undefined; const h = terrain(...monde(u, v)); ctx.solY = s; return h; };
  const Y0 = Math.max(nu(0, 0.6), nu(-7, 0.6)) + 0.1, W = new Atelier(), night = { value: 0 };
  const OCRE = 0xf2c6a2, OCREB = 0xf4cfac, BEIGE = 0xe8d6b8, PIERRE = 0xecdcc4, GRIS = 0xa5a8ad, FER = 0x2a2a2a, TUILE = 0xbd9682, TUILEB = 0xb28b78;

  // ----- sol : la rue, l'allée qui monte derrière le portail, la terrasse du jardin
  /** hauteur du sol refait (au-dessus du trottoir), ou null */
  const sol = (u, v) => {
    const n = nu(u, v) - Y0; let y;
    if (v > 0.02 || (v > -2.3 && u > 0 && u < 12.2)) { if (u < -24 || u > 12.2 || v > 0.96) return null; return n + 0.2; }
    if (u > 0 && u < 7.4 && v > -17) y = 1.7 * lisse(-2.4, -15, v) + 0.12;
    else if (dans(JARDIN, u, v)) y = 1.7 + 0.12 + 1.25 * lisse(-17, -50, v);
    else return null;
    return Math.max(y, n + 0.22);
  };
  const bande = (k, u0, u1, v0, v1, pas, coul, d = 0, nuance = null) => {
    const nuU = Math.max(1, Math.round((u1 - u0) / pas)), nV = Math.max(1, Math.round((v1 - v0) / pas));
    for (let i = 0; i < nuU; i++) for (let j = 0; j < nV; j++) {
      const a = u0 + ((u1 - u0) * i) / nuU, b = u0 + ((u1 - u0) * (i + 1)) / nuU, c = v0 + ((v1 - v0) * j) / nV, e = v0 + ((v1 - v0) * (j + 1)) / nV;
      const m = sol((a + b) / 2, (c + e) / 2); if (m === null) continue; if (nuance && nuance((a + b) / 2, (c + e) / 2) === null) continue;
      const P = [[a, e], [b, e], [b, c], [a, c]].map(([u, v]) => [u, (sol(u * 0.999 + ((a + b) / 2) * 0.001, v * 0.999 + ((c + e) / 2) * 0.001) ?? m) + d, v]);
      W.quad(k, P, P.map((p) => [p[0] / 4, p[2] / 4]), nuance ? nuance((a + b) / 2, (c + e) / 2) : coul);
    }
  };
  bande('mineral', -24, 12.2, 0.02, 0.95, 1, 0xa39d94, 0.02); // (la chaussée est celle de la couronne)
  bande('mineral', 0, 12.2, -2.3, 0.02, 0.6, 0x96918a, 0.02);
  // allée rosée, puis gravier entre la maison et la pelouse
  bande('mineral', 0, 7.4, -17, -2.3, 0.75, 0xb28a78);
  const hach = (a, b) => { let h = (Math.imul(Math.round(a * 8), 374761393) + Math.imul(Math.round(b * 8), 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const hiver = currentSeason() === 'hiver', VERT = hiver ? 0x7c8a50 : 0x6b8f45, V2 = new THREE.Color();
  const allee = (u, v) => v > -20.4 || u > 4.6;
  bande('mineral', JARDIN.u0, JARDIN.u1, -52, -17, 0.6, 0, 0, (u, v) => (allee(u, v) ? V2.set(u > 4.6 ? 0xb28a78 : 0xc2b196).multiplyScalar(0.94 + hach(u, v) * 0.1).getHex() : null));
  bande('herbe', JARDIN.u0, JARDIN.u1, -52, -17, 0.6, 0, 0, (u, v) => (allee(u, v) ? null : V2.setScalar(1).multiplyScalar(0.9 + hach(u, v) * 0.05).getHex()));

  for (let v = -20; v > -45; v -= 0.8) { // sentier de gravier posé sur la pelouse
    const C2 = (w) => -4 + 1.6 * Math.sin(w * 0.2), w = v - 0.8, P = [[C2(v) - 0.6, v], [C2(v) + 0.6, v], [C2(w) + 0.6, w], [C2(w) - 0.6, w]].map(([a, b]) => [a, sol(a, b) + 0.035, b]);
    W.quad('mineral', P, P.map((p) => [p[0] / 4, p[2] / 4]), 0xc2b196, 0.95 + hach(v, 3) * 0.05);
  }

  // ----- murs percés
  const UVM = (P) => P.map((p) => [(p[0] + p[2]) / 6, p[1] / 6]);
  /** mur de y0 à y1 sur la longueur F.L, percé des baies données ; base salie, haut à l'ombre du toit */
  const mur = (F, y0, y1, baies = [], coul = OCRE, t0 = 0, t1 = F.L) => {
    const T = [t0, t1], Y = [y0, y1]; for (const y of [0.55, 1.2, y1 - 0.35]) if (y > y0 && y < y1) Y.push(y); for (const b of baies) { T.push(b.t0, b.t1); Y.push(b.y0, b.y1); }
    for (const l of [T, Y]) l.sort((a, b) => a - b); const teinte = (y) => 0.8 + 0.2 * lisse(-0.2, 1.2, y) - 0.13 * lisse(y1 - 0.4, y1, y);
    for (let i = 0; i + 1 < T.length; i++) for (let j = 0; j + 1 < Y.length; j++) {
      const a = T[i], b = T[i + 1], c = Y[j], d = Y[j + 1]; if (b - a < 0.005 || d - c < 0.005) continue; const tm = (a + b) / 2, ym = (c + d) / 2;
      if (baies.some((q) => tm > q.t0 && tm < q.t1 && ym > q.y0 && ym < q.y1)) continue;
      const P = [F.pt(a, c), F.pt(b, c), F.pt(b, d), F.pt(a, d)]; W.quad('enduit', P, UVM(P), coul, teinte(c), teinte(d));
    }
    for (const b of baies) baie(F, b, coul);
  };
  const boite = (k, F, t0, t1, y0, y1, d0, d1, coul, T = null) => { // pavé collé à une face
    const q = (a, b, c, d) => W.quad(k, [a, b, c, d], T ?? (k === 'enduit' ? UVM([a, b, c, d]) : null), coul), p = F.pt;
    q(p(t0, y0, d1), p(t1, y0, d1), p(t1, y1, d1), p(t0, y1, d1)); q(p(t1, y0, d1), p(t1, y0, d0), p(t1, y1, d0), p(t1, y1, d1)); q(p(t0, y0, d0), p(t0, y0, d1), p(t0, y1, d1), p(t0, y1, d0));
    q(p(t0, y1, d1), p(t1, y1, d1), p(t1, y1, d0), p(t0, y1, d0)); q(p(t0, y0, d0), p(t1, y0, d0), p(t1, y0, d1), p(t0, y0, d1));
  };
  const plaque = (F, n, t0, t1, y0, y1, d, coul = 0xffffff, k = 'atlas', miroir = false) => W.quad(k, [F.pt(t0, y0, d), F.pt(t1, y0, d), F.pt(t1, y1, d), F.pt(t0, y1, d)], uvCase(n, miroir), coul);
  function baie(F, b, coul) {
    const { t0, t1, y0, y1, prof = 0.2 } = b, p = F.pt, J = b.cadre ?? PIERRE;
    const R4 = [[p(t0, y0), p(t0, y0, -prof), p(t0, y1, -prof), p(t0, y1)], [p(t1, y0, -prof), p(t1, y0), p(t1, y1), p(t1, y1, -prof)], [p(t0, y1, -prof), p(t1, y1, -prof), p(t1, y1), p(t0, y1)], [p(t0, y0), p(t1, y0), p(t1, y0, -prof), p(t0, y0, -prof)]];
    for (const [i, P] of R4.entries()) W.quad('enduit', P, UVM(P), J, i === 2 ? 0.62 : 0.86);
    plaque(F, b.fond, t0, t1, y0, y1, -prof, b.teinte ?? 0xffffff, b.eteint ? 'atlasN' : 'atlas');
    if (b.nue) return; const w = b.bord ?? 0.13; // encadrement plat, un ton plus clair, et appui
    boite('enduit', F, t0 - w, t0, y0, y1 + w, 0, 0.025, J); boite('enduit', F, t1, t1 + w, y0, y1 + w, 0, 0.025, J); boite('enduit', F, t0, t1, y1, y1 + w, 0, 0.025, J);
    if (b.appui !== false) boite('enduit', F, t0 - w - 0.06, t1 + w + 0.06, y0 - 0.12, y0, 0, 0.12, J);
    if (b.volets) { const l = (t1 - t0) / 2 + 0.02, n = b.volets; for (const [a, m] of [[t0 - l - 0.05, false], [t1 + 0.05, true]]) { boite('uni', F, a, a + l, y0 + 0.02, y1 + 0.02, 0.03, 0.065, n === 'volet' ? 0x93a4a7 : 0x6d7276); plaque(F, n, a, a + l, y0 + 0.02, y1 + 0.02, 0.07, b.vc ?? 0xffffff, 'atlasN', m); } }
    if (b.rail) plaque(F, 'rail', t0, t1, y0 + 0.02, y0 + 0.82, 0.02, 0xffffff, 'atlasN');
  }
  const oeil = (F, t, y, r = 0.21) => { const n = 14; for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, q = (s, k, d) => F.pt(t + Math.cos(s) * r * k, y + Math.sin(s) * r * k, d); W.tri('uni', [F.pt(t, y, 0.012), q(a, 1, 0.012), q(b, 1, 0.012)], null, 0x1b1c1e); W.quad('enduit', [q(a, 1, 0.03), q(a, 1.35, 0.03), q(b, 1.35, 0.03), q(b, 1, 0.03)], [[0, 0], [0.02, 0], [0.02, 0.02], [0, 0.02]], PIERRE, 0.95); } };
  // gouttière (demi-rond simplifié) et descente
  const tube = (a, b, r, coul, n = 5) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((q) => q / l), h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]], lx = Math.hypot(...x), X = x.map((q) => q / lx), Yv = [w[1] * X[2] - w[2] * X[1], w[2] * X[0] - w[0] * X[2], w[0] * X[1] - w[1] * X[0]]; const c = (o, s) => [0, 1, 2].map((i) => o[i] + (X[i] * Math.cos(s) + Yv[i] * Math.sin(s)) * r); for (let i = 0; i < n; i++) { const s = (i / n) * 6.2832, t = ((i + 1) / n) * 6.2832; W.quad('uni', [c(a, s), c(a, t), c(b, t), c(b, s)], null, coul); } };

  // ----- la maison (30 bis) : trois niveaux sur la rue
  const FEN = { fond: 'fen' }, est = face(MA.u0, 0, 1, 0); est.L = MA.u1 - MA.u0;
  const E = (u) => u - MA.u0; // abscisse sur la façade de la rue
  mur(est, -1, EAVE, [
    { t0: E(-5.45), t1: E(-2.95), y0: 0.02, y1: 2.62, fond: 'garage', prof: 0.55, appui: false, eteint: true }, { t0: E(-1.95), t1: E(-0.5), y0: 0.62, y1: 2.5, fond: 'persienne', prof: 0.12, eteint: true },
    { t0: E(-4.95), t1: E(-3.95), y0: 3.15, y1: 5.3, fond: 'fen', rail: true, teinte: 0xf4f4f4 }, { t0: E(-1.75), t1: E(-0.75), y0: 3.15, y1: 5.3, fond: 'fen', rail: true, eteint: true },
    { t0: E(-4.8), t1: E(-4.0), y0: 6.7, y1: 8.4, fond: 'fen', volets: 'volet' },
  ]); oeil(est, E(-2.2), 9.75);
  for (const [a, b] of [[E(-2.0), E(-0.45)]]) boite('enduit', est, a - 0.1, b + 0.1, 0.02, 0.3, 0, 0.22, 0xb9ab95);
  // pignon nord, au-dessus de l'allée : trois travées, fronton au milieu
  const N = face(0, 0, 0, -1); N.L = 16.5; const PV = { volets: 'volet' };
  mur(N, -1, EAVE, [
    { t0: 3.45, t1: 4.5, y0: 3.25, y1: 5.1, ...FEN, ...PV }, { t0: 8.4, t1: 9.5, y0: 2.95, y1: 5.15, fond: 'porteF', appui: false, teinte: 0xd8c9b6 }, { t0: 12.8, t1: 13.9, y0: 2.95, y1: 5.1, fond: 'porteF', ...PV, appui: false },
    { t0: 3.45, t1: 4.5, y0: 6.95, y1: 9.0, ...FEN, ...PV }, { t0: 8.45, t1: 9.45, y0: 6.95, y1: 9.0, ...FEN, eteint: true }, { t0: 12.85, t1: 13.85, y0: 6.95, y1: 9.0, fond: 'volet', prof: 0.06, eteint: true },
  ]); oeil(N, 3.2, 10.05); oeil(N, 14.2, 10.05);
  { // fronton : fenêtre du comble, joues, toit à deux pans
    const a = 6.5, b = 11.4, m = (a + b) / 2, h = 12.05, s = 13.05; mur(N, EAVE, h, [{ t0: m - 0.42, t1: m + 0.42, y0: 10.62 + 0.3, y1: h - 0.02, fond: 'fen', nue: true, prof: 0.12 }], OCRE, a, b);
    W.tri('enduit', [N.pt(a, h), N.pt(b, h), N.pt(m, s)], [[0, 0], [0.8, 0], [0.4, 0.17]], OCRE); for (const [t, q] of [[a, 1], [b, -1]]) { const P = [N.pt(t, EAVE, 0), N.pt(t, EAVE, -3), N.pt(t, h, -3), N.pt(t, h, 0)]; W.quad('enduit', q > 0 ? [P[1], P[0], P[3], P[2]] : P, UVM(P), OCRE, 0.9); }
    boite('enduit', N, m - 0.62, m - 0.42, 10.95, h, 0, 0.03, PIERRE); boite('enduit', N, m + 0.42, m + 0.62, 10.95, h, 0, 0.03, PIERRE);
    const pente = (s - h) / (m - a), e = 0.42; for (const q of [-1, 1]) { const g = (t, d) => N.pt(m + q * t, s + 0.12 - t * pente, d), w = m - a + e, P = [g(w, -3.7), g(w, e), g(0, e), g(0, -3.7)], L = Math.hypot(w, w * pente); W.quad('tuile', q > 0 ? [P[1], P[0], P[3], P[2]] : P, q > 0 ? [[0.5, 0], [0, 0], [0, L / 6.4], [0.5, L / 6.4]] : [[0, 0], [0.5, 0], [0.5, L / 6.4], [0, L / 6.4]], TUILE);
      W.quad('uni2', P.map((p) => [p[0], p[1] - 0.07, p[2]]), null, 0xc9bca6);
      const r = [g(w, e), g(0, e)], P2 = [[r[0][0], r[0][1] - 0.2, r[0][2]], [r[1][0], r[1][1] - 0.2, r[1][2]], r[1], r[0]]; W.quad('uni2', P2, null, 0xe6ddcc); }
  }
  // marquise de bois au-dessus de la porte, perron et rampe
  { const y = 5.55, t0 = 7.7, t1 = 10.2; W.quad('uni2', [N.pt(t0, y - 0.35, 1.35), N.pt(t1, y - 0.35, 1.35), N.pt(t1, y + 0.1, 0), N.pt(t0, y + 0.1, 0)], null, 0x5f6d74); for (const t of [t0 + 0.12, (t0 + t1) / 2, t1 - 0.12]) { tube(N.pt(t, y - 0.95, 0.02), N.pt(t, y - 0.36, 1.2), 0.045, 0x5a4a3c); tube(N.pt(t, y - 0.4, 0), N.pt(t, y - 0.4, 1.3), 0.05, 0x5a4a3c); } tube(N.pt(t0, y - 0.38, 1.32), N.pt(t1, y - 0.38, 1.32), 0.05, 0x5a4a3c); }
  { const yP = 2.86, pD = 1.7; boite('enduit', N, 7.4, 16.5, -0.5, yP, 0, pD, 0xcdbfa8); boite('uni', N, 7.35, 16.5, yP, yP + 0.07, 0, pD + 0.06, 0xb8ad9b);
    const n = 10, b0 = sol(1, -4.2) ?? 0; for (let i = 0; i < n; i++) boite('uni', N, 4.4 + i * 0.3, 7.4, -0.3, b0 + ((yP + 0.07 - b0) * (i + 1)) / (n + 1), 0, pD - 0.1, 0xbfb4a2);
    const fer = (a, b) => tube(a, b, 0.018, FER, 4); for (let t = 7.5; t < 16.5; t += 0.3) fer(N.pt(t, yP, pD), N.pt(t, yP + 0.95, pD)); fer(N.pt(7.45, yP + 0.95, pD), N.pt(16.5, yP + 0.95, pD)); for (let i = 0; i < n; i++) { const t = 4.55 + i * 0.3, y = b0 + ((yP - b0) * (i + 1)) / (n + 1); fer(N.pt(t, y, pD - 0.1), N.pt(t, y + 0.95, pD - 0.1)); } fer(N.pt(4.5, b0 + 1.15, pD - 0.1), N.pt(7.45, yP + 0.95, pD - 0.1)); }
  // façade du jardin (l'ouest), que la rue ne montre pas : imaginée d'après les autres
  const O1 = face(0, MA.v0, -1, 0); O1.L = 7.3; mur(O1, -1, EAVE, [{ t0: 1.1, t1: 2.2, y0: 2.95, y1: 5.1, fond: 'porteF', ...PV, appui: false }, { t0: 1.1, t1: 2.2, y0: 6.95, y1: 9, ...FEN, ...PV }, { t0: 4.9, t1: 6, y0: 6.95, y1: 9, ...FEN, ...PV }]);
  // annexe basse côté jardin, à toit d'une pente
  { const a = { u0: -7.6, u1: -3.4, v0: -22.4, v1: -16.5 }, h = 4.3; const FN = face(a.u1, a.v1, 0, -1), FO = face(a.u1, a.v0, -1, 0), FS = face(a.u0, a.v0, 0, 1); FN.L = FS.L = 5.9; FO.L = 4.2; mur(FN, 0, h, [{ t0: 2, t1: 3.1, y0: 2, y1: 4, fond: 'porteF', appui: false }], OCREB); mur(FO, 0, h, [{ t0: 1.3, t1: 2.9, y0: 2.6, y1: 3.9, fond: 'fen' }], OCREB); mur(FS, 0, h, [], OCREB);
    const pan = [[a.u0 - 0.2, h, a.v0 - 0.35], [a.u1 + 0.3, h, a.v0 - 0.35], [a.u1 + 0.3, h + 1.5, a.v1], [a.u0 - 0.2, h + 1.5, a.v1]]; W.quad('tuile', [pan[1], pan[0], pan[3], pan[2]], [[0.55, 0], [0, 0], [0, 1], [0.55, 1]], TUILEB); W.tri('enduit', [[a.u1, h, a.v1], [a.u1, h, a.v0], [a.u1, h + 1.42, a.v1]], [[0, 0], [1, 0], [0, 0.3]], OCREB); W.tri('enduit', [[a.u0, h, a.v0], [a.u0, h, a.v1], [a.u0, h + 1.42, a.v1]], [[0, 0], [1, 0], [1, 0.3]], OCREB); }

  // ----- toits
  const BORD = 0.45, sousToit = (F, t0, t1, y) => { W.quad('uni2', [F.pt(t0, y - 0.02, 0), F.pt(t1, y - 0.02, 0), F.pt(t1, y - 0.02, BORD), F.pt(t0, y - 0.02, BORD)].reverse(), null, 0xc9bca6); boite('uni', F, t0, t1, y - 0.1, y + 0.05, BORD - 0.02, BORD + 0.11, 0xcfc3ae); };
  const pan = (P, coul = TUILE) => { // coins : gouttière gauche, droite, haut droit, haut gauche ; tuiles rangées le long de la gouttière
    const [a, b, c, d] = P, w = Math.hypot(b[0] - a[0], b[2] - a[2]), e = [(b[0] - a[0]) / w, (b[2] - a[2]) / w], T = P.map((p) => { const x = p[0] - a[0], z = p[2] - a[2], t = x * e[0] + z * e[1], q = Math.hypot(x - e[0] * t, z - e[1] * t, p[1] - a[1]); return [t / 8, q / 6.4]; }); W.quad('tuile', [a, b, c, d], T, coul); };
  { // la maison : quatre pans, faîtage dans la profondeur
    const h = EAVE, r = 2.05, m = (MA.u0 + MA.u1) / 2, a = MA.u0, b = MA.u1 + BORD, c = MA.v0 - BORD, d = MA.v1 + BORD, f1 = [m, h + r, d - 4], f0 = [m, h + r, c + 4], hb = h;
    pan([[a - 0.05, hb, d], [b, hb, d], f1, f1]); pan([[b, hb, c], [a - 0.05, hb, c], f0, f0]); pan([[a - 0.05, hb, c], [a - 0.05, hb, d], f1, f0]);
    const g = -6.1, k = -11.8; // pan nord coupé par le fronton
    pan([[b, hb, d], [b, hb, g], [m, h + r, g], f1]); pan([[b, hb, k], [b, hb, c], f0, [m, h + r, k]]);
    for (const [p, q] of [[f1, f0], [f1, [b, hb, d]], [f0, [b, hb, c]], [f1, [a, hb, d]], [f0, [a, hb, c]]]) tube([p[0], p[1] + 0.03, p[2]], [q[0], q[1] + 0.03, q[2]], 0.085, 0xa8705a, 6);
    sousToit(est, -0.05, 7.3 + BORD, h); sousToit(N, -BORD, 6.05, h); sousToit(N, 11.85, 16.5 + BORD, h); sousToit(O1, -BORD, 7.3, h);
    boite('brique', face(-5.6, -4.4, 1, 0), 0, 0.95, h + 0.6, h + 3.3, -0.6, 0, 0xa8604a); boite('uni', face(-5.65, -4.35, 1, 0), 0, 1.05, h + 3.3, h + 3.42, -0.7, 0, 0xc7b9a4); for (const u of [-5.35, -4.95]) tube([u, h + 3.4, -4.7], [u, h + 3.85, -4.7], 0.11, 0xb56a4c, 7);
    boite('brique', face(-1.9, -12.6, 1, 0), 0, 0.8, h + 0.5, h + 2.9, -0.6, 0, 0xa8604a);
    for (const u of [-7.15]) tube([u, 0.1, 0.09], [u, h - 0.1, 0.09], 0.055, 0x474b4e); tube([0.09, 0.2, -0.35], [0.09, h - 0.1, -0.35], 0.055, 0xcfae92); tube([0.09, 2.9, -16.2], [0.09, h - 0.1, -16.2], 0.055, 0xcfae92);
  }
  // ----- la voisine à boutique et la suivante
  const voisine = (r, h, rise, coul, baies, decor) => {
    const L = r.u1 - r.u0, F = face(r.u0, r.v1, 1, 0); F.L = L; mur(F, -1, h, baies, coul); decor?.(F);
    const G = face(r.u1, r.v0, -1, 0); G.L = L; const n = Math.floor(L / 2.9), q = []; for (let i = 0; i < n; i++) { const t = ((i + 0.5) * L) / n; q.push({ t0: t - 0.5, t1: t + 0.5, y0: 6.3, y1: 8, ...FEN, ...PV, eteint: i % 2 > 0 }, { t0: t - 0.5, t1: t + 0.5, y0: 3, y1: 5, ...FEN, ...PV, eteint: i % 2 === 0 }); } mur(G, 0, h, q, coul);
    const S = face(r.u0, r.v0, 0, 1); S.L = r.v1 - r.v0; mur(S, -1, h, [], coul); const K = face(r.u1, r.v1, 0, -1); K.L = S.L; mur(K, -1, h, [], coul);
    const m = (r.v0 + r.v1) / 2, d = r.v1 + BORD, c = r.v0 - BORD, a = r.u0 - 0.12, b = r.u1 + 0.02, s = h + rise; pan([[a, h, d], [b, h, d], [b, s, m], [a, s, m]], TUILE); pan([[b, h, c], [a, h, c], [a, s, m], [b, s, m]], TUILEB); tube([a, s + 0.03, m], [b, s + 0.03, m], 0.085, 0xa8705a, 6);
    for (const u of [r.u0, r.u1]) W.tri('enduit2', [[u, h, r.v0], [u, h, r.v1], [u, s - 0.1, m]], [[0, 0], [2.8, 0], [1.4, 0.4]], coul);
    sousToit(F, 0, L, h); sousToit(G, 0, L, h); tube([r.u0 + 0.12, 0.1, r.v1 + 0.09], [r.u0 + 0.12, h - 0.1, r.v1 + 0.09], 0.055, 0x53585b);
    return { F, G, m, s, d, c, h };
  };
  const PG = { volets: 'voletBrun' }, V = (t, y0, y1, o) => ({ t0: t - 0.48, t1: t + 0.48, y0, y1, fond: 'fen', ...o });
  const vb = voisine(MB, 10.1, 2.7, OCREB, [V(1.7, 4.3, 6.1, PG), V(4.6, 4.3, 6.1, { ...PG, eteint: true }), V(7.4, 4.3, 6.1, PG), V(1.7, 7.5, 8.9, { eteint: true }), V(4.6, 7.5, 8.9, PG), V(7.4, 7.5, 8.9, { eteint: true })], (F) => { // boutique en boiserie
    boite('uni', F, 0.5, 8.3, 0.02, 3.5, 0, 0.16, 0xa3a7aa); plaque(F, 'boutique', 0.55, 8.25, 0.05, 3.45, 0.17); boite('uni', F, 0.4, 8.4, 3.5, 3.62, 0, 0.32, 0x969a9d);
  });
  const vc = voisine(MC, 9.2, 2.5, BEIGE, [V(1.9, 3.9, 5.6, PG), V(5.6, 3.9, 5.6, PG), V(1.9, 6.9, 8.2, { eteint: true }), V(5.6, 6.9, 8.2, {})], (F) => { boite('uni', F, 0.7, 7.1, 0.02, 2.9, 0, 0.12, 0x4b5746); plaque(F, 'vitrine2', 0.75, 7.05, 0.05, 2.85, 0.13); });
  const velux = (r, w, u, q, est2) => { const m = w.m, dv = (est2 ? w.d - m : w.c - m), y = (k) => w.s - (w.s - w.h) * k + 0.07, P = est2 ? [[u, y(q + 0.13), m + dv * (q + 0.13)], [u + 0.85, y(q + 0.13), m + dv * (q + 0.13)], [u + 0.85, y(q), m + dv * q], [u, y(q), m + dv * q]] : [[u + 0.85, y(q + 0.13), m + dv * (q + 0.13)], [u, y(q + 0.13), m + dv * (q + 0.13)], [u, y(q), m + dv * q], [u + 0.85, y(q), m + dv * q]]; W.quad('atlas', P, uvCase('velux'), 0xffffff); void r; };
  velux(MB, vb, -14.6, 0.35, false); velux(MB, vb, -11.2, 0.35, false); velux(MB, vb, -9.4, 0.55, true); velux(MC, vc, -20.6, 0.4, false);
  for (const [u, v, h] of [[-13, -7.6, 12.2], [-19.5, -9.8, 11.6]]) { boite('brique', face(u, v, 1, 0), 0, 1.3, h - 0.8, h + 1.7, -0.6, 0, 0xa8604a); boite('uni', face(u - 0.05, v + 0.05, 1, 0), 0, 1.4, h + 1.7, h + 1.82, -0.7, 0, 0xc7b9a4); }
  boite('tuile', face(-24.2, -17.4, 1, 0), 0, 3.6, 3.6, 3.7, -4.6, 0, TUILEB, [[0, 0], [0.45, 0], [0.45, 0.6], [0, 0.6]]); { const F = face(-20.8, -17.2, 0, -1); F.L = 4.5; mur(F, 0, 3.6, [{ t0: 1.4, t1: 2.5, y0: 1.6, y1: 3.4, fond: 'vert', nue: true, eteint: true, prof: 0.06 }], BEIGE); const G = face(-20.8, -21.7, -1, 0); G.L = 3.4; mur(G, 0, 3.6, [], BEIGE); }
  // ----- la maison grise de l'autre côté du portail
  { const L = MG.u1 - MG.u0, h = 6.7, CR = 0xdcd3c0, F = face(MG.u0, MG.v1, 1, 0); F.L = L; const VN = { volets: 'voletBrun', vc: 0x43464c, cadre: CR };
    mur(F, -1, h, [{ t0: 1.5, t1: 2.9, y0: 1.15, y1: 2.45, fond: 'grille', cadre: CR, eteint: true }, { t0: 4.6, t1: 5.6, y0: 0.05, y1: 2.45, fond: 'porte', appui: false, cadre: CR, eteint: true }, { t0: 8, t1: 9.4, y0: 1.15, y1: 2.45, fond: 'grille', cadre: CR, eteint: true }, V(2.2, 4.15, 5.75, VN), V(6.9, 4.15, 5.75, { ...VN, eteint: true }), V(11.2, 4.15, 5.75, VN)], GRIS);
    for (const [a, b] of [[0, 0.45], [L - 0.45, L]]) boite('enduit', F, a, b, 0, h, 0, 0.03, CR); boite('enduit', F, 0, L, 3.35, 3.55, 0, 0.08, CR);
    const S = face(MG.u0, MG.v0, 0, 1); S.L = MG.v1 - MG.v0; mur(S, -1, h, [V(4.4, 4.15, 5.6, { cadre: CR, eteint: true })], 0xd8cdb8); const K = face(MG.u1, MG.v1, 0, -1); K.L = S.L; mur(K, -1, h, [], GRIS); const G = face(MG.u1, MG.v0, -1, 0); G.L = L; mur(G, -1, h, [V(3, 4.1, 5.6, { eteint: true }), V(9, 4.1, 5.6, {})], 0xd8cdb8);
    const m = (MG.v0 + MG.v1) / 2, d = MG.v1 + BORD, c = MG.v0 - BORD, s = h + 1.75; pan([[MG.u0 - 0.2, h, d], [MG.u1, h, d], [MG.u1, s, m], [MG.u0 - 0.2, s, m]], TUILE); pan([[MG.u1, h, c], [MG.u0 - 0.2, h, c], [MG.u0 - 0.2, s, m], [MG.u1, s, m]], TUILEB); for (const u of [MG.u0, MG.u1]) W.tri('enduit2', [[u, h, MG.v0], [u, h, MG.v1], [u, s - 0.1, m]], [[0, 0], [1.6, 0], [0.8, 0.3]], u === MG.u0 ? 0xd8cdb8 : GRIS); sousToit(F, 0, L, h); boite('brique', face(17, m - 0.4, 1, 0), 0, 0.9, s - 0.5, s + 1, -0.6, 0, 0xa8604a);
  }

  // ----- le mur de la rue : porte du 30 bis, chaperon qui plonge, grand portail
  const G1 = [3.5, -2.27], G2 = [6.72, -2.25], M1 = face(0, 0, G1[0], G1[1]); // du coin de la maison au premier pilier
  const hm = (t) => (t < 2.55 ? 3.95 - 0.06 * t : 3.8 - 0.62 * lisse(2.55, 3.25, t)); // haut du mur : il plonge en doucine
  {
    const p = M1.pt, t0 = 0.95, t1 = 2.05, yb = 0.05, yh = 2.75, n = 26, LM = M1.L;
    const bas = (a, b, c, d) => { const P = [p(a, c), p(b, c), p(b, d[1]), p(a, d[0])]; W.quad('enduit', P, UVM(P), OCRE, c < 0.5 ? 0.82 : 0.95, 1); };
    bas(0, t0, -1, [hm(0), hm(t0)]); bas(t0, t1, yh, [hm(t0), hm(t1)]); for (let i = 0; i < n; i++) { const a = t1 + ((LM - t1) * i) / n, b = t1 + ((LM - t1) * (i + 1)) / n; bas(a, b, -1, [hm(a), hm(b)]); }
    const dos = (a, b, c, d) => { const P = [p(b, c, -0.38), p(a, c, -0.38), p(a, d[0], -0.38), p(b, d[1], -0.38)]; W.quad('enduit', P, UVM(P), OCRE, 0.9); }; dos(0, t0, -1, [hm(0), hm(t0)]); dos(t0, t1, yh, [hm(t0), hm(t1)]); for (let i = 0; i < 12; i++) { const a = t1 + ((LM - t1) * i) / 12, b = t1 + ((LM - t1) * (i + 1)) / 12; dos(a, b, -1, [hm(a), hm(b)]); }
    baie(M1, { t0, t1, y0: yb, y1: yh, fond: 'porte', prof: 0.24, appui: false, eteint: true, bord: 0.17 }); boite('uni', M1, t0 - 0.2, t1 + 0.2, -0.3, 0.14, 0, 0.35, 0xa79c8b); plaque(M1, 'porte', t1, t0, yb, yh, -0.39, 0x8a7a70, 'atlasN');
    for (let i = 0; i < 34; i++) { const a = (LM * i) / 34, b = (LM * (i + 1)) / 34, q = (t, y, d) => p(t, hm(t) + y, d); W.quad('uni', [q(a, 0, 0.1), q(b, 0, 0.1), q(b, 0.11, 0.1), q(a, 0.11, 0.1)], null, 0x8d8171); W.quad('uni', [q(a, 0.11, 0.1), q(b, 0.11, 0.1), q(b, 0.2, -0.19), q(a, 0.2, -0.19)], null, 0xa39786); W.quad('uni', [q(b, 0.11, -0.48), q(a, 0.11, -0.48), q(a, 0.2, -0.19), q(b, 0.2, -0.19)], null, 0x968a79); W.quad('uni', [q(b, 0, 0.1), q(a, 0, 0.1), q(a, 0, -0.48), q(b, 0, -0.48)].reverse(), null, 0x7c705f); }
    plaque(M1, 'bis', t1 + 0.26, t1 + 0.8, 2.05, 2.34, 0.012, 0xffffff, 'atlasN');
    tube(p(2.95, 1.35, 0), p(2.95, 1.36, 0.1), 0.02, FER); boite('uni', M1, 2.7, 3.02, 1.2, 1.5, 0, 0.09, 0x8d9698);
  }
  const pilier = (u, v, h = 3.35) => { const F = face(u - 0.36, v + 0.34, 1, 0), F2 = (e) => face(u - 0.36 - e, v + 0.34 + e, 1, 0), P = (e, a, b, c) => { const q = F2(e); boite('enduit', q, 0, 0.72 + 2 * e, a, b, -(0.68 + 2 * e), 0, c); }; P(0, -1, h, OCREB); P(0.06, -1, 0.45, 0xc9ab8d); P(0.05, h - 0.32, h - 0.24, PIERRE); P(0.04, h, h + 0.1, PIERRE); P(0.12, h + 0.1, h + 0.22, 0xcdbd9f); P(0.2, h + 0.22, h + 0.42, 0xc7b697); P(0.1, h + 0.42, h + 0.5, 0xb7a789); };
  pilier(...G1); pilier(...G2); plaque(face(G2[0] - 0.36, G2[1] + 0.34, 1, 0), 'numero', 0.18, 0.54, 1.75, 2.05, 0.012, 0xffffff, 'atlasN');
  { const F = face(G1[0] + 0.36, G1[1], 1, 0.006), w = (G2[0] - G1[0] - 0.72) / 2; for (const i of [0, 1]) { plaque(F, 'vantail', i * w + 0.01, (i + 1) * w - 0.01, 0.12, 2.95, 0, 0xffffff, 'fer', !!i); tube(F.pt((i + (i ? 0.02 : 0.98)) * w, 0.1), F.pt((i + (i ? 0.02 : 0.98)) * w, 2.98), 0.035, 0x4c2a20); } tube(F.pt(0, 2.95), F.pt(2 * w, 2.95), 0.03, 0x4c2a20); }
  // au-delà du portail : muret, haie au-dessus, portail vert à pointes, poteau de bois et ses fils
  { const F = face(7.08, -2.15, 1.3, 0.35); mur(F, -1, 2.75, [], OCREB); boite('uni', F, 0, F.L, 2.75, 2.92, -0.4, 0.07, 0x9a8e7d); const H = face(8.32, -1.62, 3.88, 0.6); const w = H.L; boite('enduit', H, -0.05, 0.28, -1, 2.55, -0.35, 0.02, 0xcbb692); boite('enduit', H, w - 0.28, w, -1, 2.55, -0.35, 0.02, 0xcbb692); plaque(H, 'vert', 0.28, w - 0.28, 0.1, 2.35, -0.12, 0xffffff, 'fer'); for (let t = 0.36; t < w - 0.3; t += 0.16) W.quad('uni2', [H.pt(t - 0.035, 2.34, -0.12), H.pt(t + 0.035, 2.34, -0.12), H.pt(t + 0.004, 2.56, -0.12), H.pt(t - 0.004, 2.56, -0.12)], null, 0x6f8c7f); }
  { const p = [7.7, -3.5], h = 10.6; tube([p[0], -0.5, p[1]], [p[0] + 0.12, h, p[1]], 0.13, 0x5d5145, 7); const fil = (a, b, f) => { let q = a; for (let i = 1; i <= 10; i++) { const t = i / 10, r = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - f * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; tube(q, r, 0.014, 0x1f1f20, 3); q = r; } }; fil([p[0] + 0.1, h - 0.9, p[1]], [0.05, 6.2, -0.1], 0.5); fil([p[0] + 0.1, h - 1.3, p[1]], [0.05, 6.1, -0.1], 0.8); fil([p[0] + 0.1, h - 0.7, p[1]], [15, 7.4, -3], 0.4); }
  // lampadaire en col de cygne à l'angle, panneau de sens interdit, plaque de regard
  const LAMPE = [-0.42, 5.75, 1.0];
  { const u = LAMPE[0], z = 0xffffff; let q = [u, 6.15, 0.05]; for (let i = 1; i <= 9; i++) { const a = Math.PI * (i / 9), r = [u, 6.15 + Math.sin(a) * 0.45, 0.05 + 0.475 * (1 - Math.cos(a))]; tube(q, r, 0.032, 0x4d5358, 6); q = r; } boite('uni', est, E(u) - 0.07, E(u) + 0.07, 5.85, 6.45, 0, 0.06, 0x4d5358); const n = 14, y = LAMPE[1]; for (const [r0, y0, r1, y1] of [[0.06, y + 0.42, 0.11, y + 0.24], [0.11, y + 0.24, 0.36, y - 0.02]]) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, c = (s, r, h) => [u + Math.cos(s) * r, h, 1 + Math.sin(s) * r]; W.quad('uni2', [c(b, r1, y1), c(a, r1, y1), c(a, r0, y0), c(b, r0, y0)], null, 0x565d62); } for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; W.tri('verre', [[u, y - 0.09, 1], [u + Math.cos(a) * 0.24, y, 1 + Math.sin(a) * 0.24], [u + Math.cos(b) * 0.24, y, 1 + Math.sin(b) * 0.24]], null, z); }
    tube([1.15, 0, 0.1], [1.15, 2.75, 0.1], 0.03, 0x8d9294, 7); const S = face(0.83, 0.15, 1, 0.12); plaque(S, 'sens', 0, 0.64, 2.05, 2.69, 0, 0xffffff, 'atlasN'); }

  // ----- murs du jardin, muret de pierre, salon, serre à bois
  const cloture = (a, b, h, coul, k = 'pierre') => { const F = face(a[0], a[1], b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(F.L / 2.5)); for (let i = 0; i < n; i++) { const t0 = (F.L * i) / n, t1 = (F.L * (i + 1)) / n, m = F.pt((t0 + t1) / 2, 0, -0.15), y = (sol(m[0], m[2]) ?? sol(m[0] - 0.8, m[2]) ?? sol(m[0] + 0.8, m[2]) ?? nu(m[0], m[2]) - Y0) + h; for (const [c, d] of [[0.17, 1], [-0.17, -1]]) { const P = d > 0 ? [F.pt(t0, -2.5, c), F.pt(t1, -2.5, c), F.pt(t1, y, c), F.pt(t0, y, c)] : [F.pt(t1, -2.5, c), F.pt(t0, -2.5, c), F.pt(t0, y, c), F.pt(t1, y, c)]; W.quad(k, P, P.map((q) => [(Math.abs(q[0]) + Math.abs(q[2])) / 2.4, q[1] / 2.4]), coul, 0.72, 1); } boite('uni', F, t0 - 0.02, t1 + 0.02, y, y + 0.1, -0.24, 0.24, 0x988c7b); } };
  cloture([7.3, -2.4], [7.3, -52], 1.75, 0xe2d2b6); cloture([7.3, -52], [-24.4, -52], 1.7, 0xe2d2b6); cloture([-24.4, -52], [-24.4, -21.8], 1.75, 0xe2d2b6); cloture([-10.6, -34.6], [-7.6, -27], 0.55, 0xd8c8ac);
  { const u = -13.3, v = -35, y = sol(u, v), B = 0xf2efe8; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, b = ((i + 1) / 16) * 6.2832, c = (s, r, h) => [u + Math.cos(s) * r, y + h, v + Math.sin(s) * r]; W.tri('uni2', [c(b, 0.62, 0.74), c(a, 0.62, 0.74), [u, y + 0.75, v]], null, B); W.quad('uni2', [c(b, 0.62, 0.68), c(a, 0.62, 0.68), c(a, 0.62, 0.74), c(b, 0.62, 0.74)], null, B); } tube([u, y, v], [u, y + 0.72, v], 0.04, B, 6);
    for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.5, cu = u + Math.cos(a) * 1.15, cv = v + Math.sin(a) * 1.15, F = face(cu + Math.sin(a) * 0.23 - Math.cos(a) * 0.0, cv - Math.cos(a) * 0.23, -Math.sin(a), Math.cos(a)), ys = sol(cu, cv); boite('uni', F, 0, 0.46, ys + 0.42, ys + 0.46, -0.22, 0.24, B); boite('uni', F, 0, 0.46, ys + 0.5, ys + 0.9, -0.24, -0.2, B); for (const [t, d] of [[0.03, -0.2], [0.43, -0.2], [0.03, 0.2], [0.43, 0.2]]) tube(F.pt(t, ys, d), F.pt(t, ys + 0.44, d), 0.018, B, 4); } }
  { const F = face(-19.8, -40.4, 1, 0.5), y = sol(-19, -40); for (const d of [0, 0.16, 0.32]) boite('uni', F, 0, 1.7, y + 0.42, y + 0.46, d, d + 0.13, 0x8a6a48); for (const k of [0, 0.16]) boite('uni', F, 0, 1.7, y + 0.6 + k, y + 0.72 + k, -0.06, -0.02, 0x8a6a48); for (const t of [0.12, 1.5]) boite('uni', F, t, t + 0.08, y, y + 0.88, -0.05, 0.45, 0x2f3331); }

  // ---------------------------------------------------------------- matières et maillages
  const { map, emi } = atlas(), mm = monumentMaterials(ctx), E2 = enduitTex(), ds = THREE.DoubleSide, L = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const P3 = (u, y, v) => { const [x, z] = monde(u, v); return [x, Y0 + y, z]; };
  const lampes = [[...P3(LAMPE[0], LAMPE[1] - 0.1, 1.15), 15, 2.6, 1.75, 0.95], [...P3(1.4, 5.0, -8.9), 9, 1.5, 0.95, 0.45], [...P3(5.1, 3.6, -2.0), 8, 1.1, 0.72, 0.36], [...P3(-10, 3.0, -24), 13, 1.0, 0.68, 0.34], [...P3(-12, 3.4, 1.6), 9, 0.9, 0.72, 0.5]];
  const U = { nuit: night }, nuitee = (m) => { m.userData.noSeason = true; return eclairer(m, lampes, U, 'foy'); };
  const mats = {
    enduit: nuitee(withMatiere(L({ map: E2 }), 'enduit', { wall: true, size: 2.6, bump: 0.6, mix: 0.5, chroma: 0, far: 60 })), enduit2: nuitee(L({ map: E2, side: ds })),
    tuile: nuitee(L({ map: mm.tuile.map })), uni: nuitee(L({})), uni2: nuitee(L({ side: ds })), brique: nuitee(L({ map: E2 })),
    atlas: nuitee(L({ map, emissive: 0xffffff, emissiveMap: emi, emissiveIntensity: 0 })), atlasN: nuitee(L({ map, alphaTest: 0.5, side: ds })), fer: null,
    pierre: nuitee(withMatiere(L({}), 'moellons', { wall: true, size: 2.2, bump: 0.8, mix: 1, chroma: 0.6, far: 70 })),
    mineral: nuitee(withMatiere(L({}), 'sol', { size: 3, bump: 0.6, chroma: 0.25, far: 60 })), herbe: nuitee(withMatiere(L({ color: VERT }), 'herbe', { size: 3, bump: 0.7, chroma: 0.5, far: 60 })),
    verre: new THREE.MeshBasicMaterial({ color: 0xfff0d2, side: ds }),
  }; mats.fer = mats.atlasN;
  const G = new THREE.Group(); G.name = 'maison-sainte-foy'; G.userData.noCull = true; const parMat = new Map();
  for (const k of W.m.keys()) { const g = W.geo(k), m = mats[k]; parMat.set(m, [...(parMat.get(m) ?? []), g]); }
  let tri = 0; for (const [m, l] of parMat) { const g = l.length > 1 ? mergeGeometries(l) : l[0]; const M = new THREE.Mesh(g, m), sol3 = [mats.mineral, mats.herbe].includes(m); M.position.y = Y0; M.castShadow = !sol3 && m !== mats.verre; M.receiveShadow = true; M.userData.noTile = true; if (m === mats.herbe) M.name = 'pelouse-foy'; if (m === mats.mineral) M.name = 'allee-foy'; if (sol3) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; } g.computeBoundingSphere(); tri += g.attributes.position.count / 3; G.add(M); }

  // ----- plantations : positions, hauteurs et largeurs relevées par le LiDAR (h, r), essences choisies d'après les vues
  const arbres = [ // u, v, hauteur, rayon, essence
    [0.5, -24, 11.75, 6.2, 'rond'], [-11.5, -25, 9.2, 3.6, 'nu'], [-6.4, -34.5, 7.5, 3.7, 'pourpre'], [-22.4, -43.9, 8.5, 4.6, 'cedre'], [-8.1, -44.4, 7.25, 4, 'nu'], [-2.1, -41.8, 7, 4.1, 'nu'], [-1.3, -34.9, 5.75, 2.2, 'rond'], [-22, -35.1, 5.5, 3, 'rond'], [4.2, -48.5, 9.6, 3.6, 'cedre'], [-15.5, -49.6, 9, 3.4, 'cedre'], [-19, -28.5, 5.2, 2.4, 'nu'],
  ];
  const mat4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), HAUT = new THREE.Vector3(0, 1, 0), coul = new THREE.Color(), poser = (im, i, u, y, v, sx, sy, a) => { const [x, z] = monde(u, v); im.setMatrixAt(i, mat4.compose(new THREE.Vector3(x, Y0 + y, z), Q.setFromAxisAngle(HAUT, a), new THREE.Vector3(sx, sy, sx))); };
  const serie = (nom, geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, Math.max(1, n)); im.name = `foy-${nom}`; im.count = n; im.castShadow = true; im.receiveShadow = true; G.add(im); return im; };
  const feuillu = (hiver ? bareCrownMaterial() : treeFoliageMaterial(0x5f8c42)), rond = treeFoliageMaterial(0x567c45), tronc = new THREE.MeshLambertMaterial({ map: planeBarkTexture() }); rond.userData.noSeason = true; tronc.userData.noSeason = true;
  const parEssence = { rond: [], nu: [], cedre: [] }; for (const t of arbres) parEssence[t[4] === 'pourpre' ? 'nu' : t[4]].push(t);
  const troncs = serie('troncs', treeTrunkGeometry(), tronc, parEssence.rond.length + parEssence.cedre.length + (hiver ? 0 : parEssence.nu.length)), troncsNus = serie('troncs-nus', bareTrunkGeometry(), tronc, hiver ? parEssence.nu.length : 0); let kt = 0, kn = 0;
  // arbre rond et touffu : plusieurs houppiers sans leur noyau (étiré, il sortait en boule noire vu d'en dessous)
  const touffes = (h, r) => { const n = r > 5 ? 17 : 8, e = r > 5 ? 0.55 : 0.6, out = [[0, 0, 0]]; for (let i = 0; i < n - 1; i++) { const y = 1 - (2 * (i + 0.5)) / (n - 1), a = i * 2.39996, q = Math.sqrt(1 - y * y); out.push([Math.cos(a) * q * r * e, y * h * 0.21, Math.sin(a) * q * r * e]); } return out; };
  const sansNoyau = () => { const g = treeCrownGeometry(); if (!rond.map) return g; const c = new THREE.BufferGeometry(), n = g.attributes.position.count - 240; for (const k of Object.keys(g.attributes)) { const a = g.attributes[k]; c.setAttribute(k, new THREE.BufferAttribute(a.array.slice(0, n * a.itemSize), a.itemSize)); } return c; };
  for (const [ess, l] of Object.entries(parEssence)) {
    if (ess === 'rond') { const P = l.flatMap(([u, v, h, r]) => touffes(h, r).map((t) => [u, v, h, r, t])), im = serie('rond', sansNoyau(), rond, P.length); for (const [u, v, h] of l) { const s = h / 6.5, st = s ** 0.7; poser(troncs, kt++, u, (sol(u, v) ?? 0) - 0.15 + 1.2 * s, v, st, s, hach(u, v) * 6.28); }
      P.forEach(([u, v, h, r, t], i) => { const q = hach(i * 7, h), k = (r * (r > 5 ? 0.62 : 0.6)) / 2.2; poser(im, i, u + t[0], (sol(u, v) ?? 0) + 0.62 * h + t[1], v + t[2], k, k * 1.05, q * 6.28); im.setColorAt(i, coul.setScalar(0.86 + q * 0.26 + (t[1] / h) * 0.6)); }); continue; }
    if (!l.length) continue; const nus = ess === 'nu' && hiver, im = serie(ess, ess === 'cedre' ? everCrownGeometry() : nus ? bareCrownGeometry() : treeCrownGeometry(), ess === 'cedre' ? everFoliageMaterial() : feuillu, l.length); if (ess === 'cedre') im.material.userData.noSeason = true;
    l.forEach(([u, v, h, r, e], i) => { const s = h / 6.5, sx = r / 2.2, st = s ** 0.7, a = hach(u, v) * 6.28, y = (sol(u, v) ?? 0) - 0.15; poser(nus ? troncsNus : troncs, nus ? kn++ : kt++, u, y + 1.2 * s, v, st, s, a); poser(im, i, u, y + 3.6 * s, v, sx, s, a);
      im.setColorAt(i, ess === 'cedre' ? coul.setRGB(0.17, 0.25, 0.14) : nus ? (e === 'pourpre' ? coul.setRGB(0.62, 0.46, 0.46) : coul.setRGB(0.85, 0.82, 0.78)) : e === 'pourpre' ? coul.setRGB(0.95, 0.32, 0.5) : coul.setRGB(0.92 + hach(v, u) * 0.16, 1, 0.92)); });
  }
  // massifs : le long des murs, au pied du muret, lierre qui déborde près du portail
  const B = []; const massif = (u0, v0, u1, v1, pas, s, T) => { const l = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(l / pas)); for (let i = 0; i <= n; i++) { const q = hach(u0 + i, v0 - i), w = hach(i * 3 + u1, v1), u = u0 + ((u1 - u0) * i) / n + (q - 0.5) * 0.5, v = v0 + ((v1 - v0) * i) / n + (w - 0.5) * 0.5; B.push([u, v, s * (0.75 + 0.5 * q), T[Math.floor(w * T.length) % T.length], 0]); } };
  const VS = [0x2f4a2a, 0x3d5a30, 0x4a5f36], FL = hiver ? [0x3f5434, 0x54603c] : [0x9db384, 0x5d7c46, 0xb7ab9f, 0x55753f];
  massif(6.4, -19, 6.4, -51, 1.5, 1.5, VS); massif(5, -51, -23.5, -51, 1.6, 1.6, VS); massif(-23.4, -49, -23.4, -23, 1.7, 1.45, VS); massif(-20.5, -27, -17, -31, 1.1, 1.05, FL); massif(-10.9, -34, -8, -27.4, 1, 0.75, FL); massif(-1.2, -19.6, 4, -19.4, 1.1, 0.8, FL); massif(-7.9, -23.4, -12, -21, 1.1, 0.9, FL);
  for (const [u, v, y, s] of [[7.6, -2.5, 2.6, 0.8], [8.2, -2.4, 2.5, 0.95], [8.9, -2.7, 1.9, 1.2], [10.1, -3.2, 1.2, 1.6], [11.3, -3.4, 1.3, 1.6], [11.9, -1.8, 2.0, 0.7], [7.2, -5, 1.9, 1.2], [7.3, -7.5, 1.9, 1.3]]) B.push([u, v, s, VS[1], y]);
  { const im = serie('massifs', bushGeometry(), bushMaterial(null, 'jardins-buisson'), B.length); B.forEach(([u, v, s, c, y], i) => { poser(im, i, u, y || (sol(u, v) ?? 0) - 0.05, v, s, s * 0.95, hach(u, v) * 6.28); im.setColorAt(i, coul.set(c).multiplyScalar(0.95 + hach(v, u) * 0.4)); }); }

  // ----- la nuit : halo du lampadaire et des lanternes (points additifs, aucune vraie lumière)
  { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,232,190,1)'); q.addColorStop(0.18, 'rgba(255,205,135,0.55)'); q.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    G.userData.halos = [[LAMPE[0], LAMPE[1] - 0.12, 1, 2.3], [3.5, 4.1, -2.0, 0.9], [6.72, 4.1, -2.0, 0.9], [0.35, 5.0, -8.9, 0.8]].map(([u, y, v, s]) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); m.position.set(...P3(u, y, v)); m.scale.setScalar(s); m.visible = false; G.add(m); return m; }); }
  ctx.scene.add(G);

  // ----- obstacles (`foy` : les pavés voisins de la couronne ne doivent pas les prendre pour des immeubles)
  const seg = (a, b, y0, y1) => { const [ax, az] = monde(...a), [bx, bz] = monde(...b); ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: Y0 + y0, maxY: Y0 + y1, seg: [ax, az, bx, bz], couronne: true }); };
  const bloc = (r, y1, y0 = -2) => { const [x, z] = monde((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2), a = (r.u1 - r.u0) / 2, b = (r.v1 - r.v0) / 2, ex = Math.abs(AX) * a + Math.abs(AZ) * b, ez = Math.abs(AZ) * a + Math.abs(AX) * b; ctx.colliders.push({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: Y0 + y0, maxY: Y0 + y1, obb: [x, z, Math.atan2(AZ, AX), a, b], couronne: true }); };
  bloc(MA, EAVE + 1); bloc(MB, 11.2); bloc(MC, 10.2); bloc(MG, 7.4); bloc({ u0: -7.6, u1: -3.4, v0: -22.4, v1: -16.5 }, 4.6); bloc({ u0: -24.2, u1: -20.8, v0: -21.8, v1: -17.2 }, 3.7); bloc({ u0: 0, u1: 1.7, v0: -16.5, v1: -7.4 }, 2.93); for (let i = 0; i < 5; i++) bloc({ u0: 0, u1: 1.6, v0: -7.4, v1: -4.4 - i * 0.6 }, 0.35 + (2.6 * (i + 1)) / 5.5);
  seg([0, -0.19], [3.45, -2.4], -2, 4); seg([3.14, -2.25], [7.1, -2.25], -2, 3); seg([7.08, -2.3], [8.4, -1.9], -2, 2.9); seg([8.3, -1.75], [12.2, -1.1], -2, 2.5); seg([7.3, -2.4], [7.3, -52], -2, 4.6); seg([7.3, -52], [-24.4, -52], -2, 4.8); seg([-24.4, -52], [-24.4, -21.8], -2, 4.7); seg([-10.6, -34.6], [-7.6, -27], 1, 2.9);
  for (const [u, v, h] of arbres) { const [x, z] = monde(u, v), r = 0.16 + h * 0.018; ctx.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, minY: Y0, maxY: Y0 + h * 0.5, couronne: true }); }
  // le sol refait n'existe que pour qui a les pieds dessus : routes et décor gardent le terrain nu
  const boite0 = { x0: O[0] - 60, x1: O[0] + 12, z0: O[1] - 20, z1: O[1] + 34 };
  ctx.terrainHeight = (x, z) => { const h = terrain(x, z), s = ctx.solY; if (s == null || s < -1e8 || x < boite0.x0 || x > boite0.x1 || z < boite0.z0 || z > boite0.z1) return h; const [u, v] = local(x, z), y = sol(u, v); return y === null ? h : Math.max(h, Y0 + y); };

  let vu = true; ctx.updatables.push(() => {
    const p = ctx.playerPos?.(), n = ctx.env?.night ?? 0; night.value = lisse(0.3, 0.8, n) * 0.9; mats.atlas.emissiveIntensity = night.value * 1.15; mats.verre.color.setRGB(0.35 + 0.65 * night.value, 0.34 + 0.56 * night.value, 0.32 + 0.38 * night.value);
    for (const h of G.userData.halos) { h.visible = night.value > 0.03; h.material.opacity = night.value * 0.85; }
    const d = p ? Math.hypot(p.x - O[0], p.z - O[1]) : 0, on = !ctx.inHiFi && !ctx.dansCoco && d < Math.max(700, ctx.viewDistance ?? 700); if (on !== vu) { vu = on; G.visible = on; }
  });
  return { groupe: G, sol, Y0, monde, triangles: Math.round(tri), arbres: arbres.length, massifs: B.length };
}
