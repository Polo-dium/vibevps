import * as THREE from 'three';
import { museGeometry } from './monuments.js';
import { makeRand } from './layout.js';
import { detail } from '../render/detail.js';

// INTÉRIEUR DE LA BASILIQUE DE FOURVIÈRE (22/12/2026) : c'étaient des murs gris, un
// aplat doré et un plafond noir. Mosaïques, voûte étoilée, marbres, vitraux, bancs,
// maître-autel sous baldaquin, couronnes de lumière. Compositions INVENTÉES dans
// l'esprit du lieu, pas une copie des œuvres.
// UNE image peinte (atlas canvas), UN matériau sans éclairage à ombres CUITES dans les
// couleurs de sommets : 3 draw calls, bâtis à la première approche (< 130 m), cachés au-delà.
// Repère local de la basilique : u vers le chevet, y vers le haut, v vers le sud.

const UO = -34.75, UC = 26, NV = 11.7, VT = 9.5; // façade, centre de l'abside, murs, nu des tours
const VC = 8.6, COLS = [-26, -17, -8, 1, 10];    // files de colonnes (mêmes colliders qu'avant)
const HC = 18.2, HV = 19, FL = 4.4;              // chapiteaux, naissance et flèche de la voûte
const RA = 11.6, YD = 12;                        // abside : rayon, naissance du cul-de-four

// cases de l'atlas (2048 × 2048) : [x, y, l, h]
const C = {
  mur0: [0, 0, 512, 1040], mur1: [512, 0, 512, 1040], mur2: [1024, 0, 512, 1040], mur3: [1536, 0, 512, 1040],
  abside: [0, 1040, 1024, 504], dome: [0, 1544, 1024, 504], voute: [1024, 1040, 512, 504], sol: [1536, 1040, 512, 504],
  marbre: [1024, 1544, 128, 504], orgue: [1152, 1544, 256, 256], autel: [1152, 1800, 256, 248],
  bas: [1408, 1544, 256, 256], or: [1408, 1800, 128, 248], blanc: [1536, 1800, 128, 248], bois: [1664, 1800, 128, 248],
  tapis: [1664, 1544, 128, 256], bleu: [1792, 1544, 256, 504],
};

const OR = '#d9a937', ORC = '#f2cf6b', ORF = '#8f6414', NUIT = '#1c2f66';

function peindre(S) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 2048 * S;
  const g = cv.getContext('2d'), rnd = makeRand(1872);
  g.scale(S, S);
  const dans = (c, f) => { const [x, y, w, h] = C[c]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const O = (x, y, r, c, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  const T = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); };
  const arc = (x, y, w, h) => { const r = w / 2; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x - r, y - h + r); g.arc(x, y - h + r, r, Math.PI, 0); g.lineTo(x + r, y); g.closePath(); };
  const etoile = (x, y, r, c, n = 8) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, q = i % 2 ? r * 0.4 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
  const marbre = (x, y, w, h, c, v) => {
    R(x, y, w, h, c);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = v; g.lineWidth = 1;
    for (let i = 0; i < 6; i++) { let a = x + rnd() * w, b = y - 5; g.globalAlpha = 0.25 + rnd() * 0.4; g.beginPath(); g.moveTo(a, b); while (b < y + h + 5) { a += (rnd() - 0.45) * 16; b += 6 + rnd() * 10; g.lineTo(a, b); } g.stroke(); }
    g.restore();
  };
  // rinceaux dorés
  const rinceau = (x0, x1, y, r, c) => { g.strokeStyle = c; g.lineWidth = r * 0.22; for (let x = x0, i = 0; x < x1; x += r * 2, i++) { const s = i % 2 ? 1 : -1; g.beginPath(); g.arc(x + r, y, r * 0.75, 0, Math.PI * 1.5 * s, s < 0); g.stroke(); O(x + r, y, r * 0.24, c); } };
  // personnage debout : robe, manteau, tête auréolée
  const saint = (x, y, h, robe, mant) => {
    O(x, y - h * 0.87, h * 0.14, ORF); O(x, y - h * 0.87, h * 0.125, '#fff0b8');
    T([[x - h * 0.1, y - h * 0.76], [x + h * 0.1, y - h * 0.76], [x + h * 0.19, y], [x - h * 0.19, y]], robe);
    T([[x - h * 0.11, y - h * 0.77], [x + h * 0.01, y - h * 0.74], [x - h * 0.06, y - h * 0.02], [x - h * 0.23, y]], mant);
    T([[x + h * 0.11, y - h * 0.77], [x + h * 0.05, y - h * 0.74], [x + h * 0.14, y - h * 0.3], [x + h * 0.23, y]], mant);
    O(x, y - h * 0.875, h * 0.076, '#5a3a22', h * 0.086);
    O(x, y - h * 0.85, h * 0.058, '#eac09a', h * 0.072);
    if (h > 90) for (const s of [-1, 1]) O(x + s * h * 0.024, y - h * 0.86, h * 0.009, '#3a2418');
    O(x - h * 0.03, y - h * 0.55, h * 0.035, '#e2b48c'); O(x + h * 0.04, y - h * 0.56, h * 0.035, '#e2b48c');
  };
  const vitrail = (x, y, w, h) => {
    g.save(); arc(x, y, w + 12, h + 6); g.fillStyle = ORF; g.fill(); arc(x, y, w, h); g.clip();
    R(x - w, y - h, w * 2, h, '#0e1d4d');
    const p = ['#2f63d8', '#1b3fa8', '#c92f35', '#e9b63a', '#3fa06a', '#5a8df0', '#7d2fa0'];
    const q = w / 5;
    for (let j = 0; j * q < h + q; j++) for (let i = -3; i <= 3; i++) { const a = x + (i + (j % 2) / 2) * q, b = y - j * q; T([[a, b - q * 0.92], [a + q * 0.46, b], [a, b + q * 0.92], [a - q * 0.46, b]], p[Math.floor(rnd() * p.length)]); }
    for (const t of [0.3, 0.68]) { O(x, y - h * t, w * 0.4, '#f1d27a'); O(x, y - h * t, w * 0.34, '#24479e'); saint(x, y - h * t + w * 0.3, w * 0.6, '#e8e4d4', '#c3333b'); }
    g.restore();
  };

  // --- MURS : lambris de marbre, grand tableau de mosaïque, deux lancettes
  for (let m = 0; m < 4; m++) dans('mur' + m, (w, h) => {
    R(0, 0, w, h, OR);
    for (let i = 0; i < 260; i++) { g.globalAlpha = 0.25; O(rnd() * w, rnd() * h, 3 + rnd() * 9, rnd() < 0.5 ? ORC : ORF); } g.globalAlpha = 1;
    // lambris (0 → 3,2 m)
    const L = h - 176;
    R(0, L, w, 176, '#efe7d6');
    for (let i = 0; i < 4; i++) { marbre(14 + i * 125, L + 26, 108, 118, ['#7c2f35', '#2f5a4a'][i % 2], '#e9d9c9'); g.strokeStyle = OR; g.lineWidth = 4; g.strokeRect(14 + i * 125, L + 26, 108, 118); }
    R(0, L, w, 12, '#c9a14a'); R(0, h - 20, w, 20, '#4b4a50');
    // frises
    for (const y of [L - 30, 442, 6]) { R(0, y, w, 26, NUIT); rinceau(0, w, y + 13, 11, ORC); R(0, y - 3, w, 4, ORF); R(0, y + 25, w, 4, ORF); }
    // tableau
    const x0 = 46, y0 = 492, W = w - 92, H = L - 50 - y0;
    R(x0 - 14, y0 - 14, W + 28, H + 28, '#6e1f2b'); R(x0 - 8, y0 - 8, W + 16, H + 16, ORC); R(x0 - 3, y0 - 3, W + 6, H + 6, ORF);
    g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip(); g.translate(x0, y0);
    const ciel = g.createLinearGradient(0, 0, 0, H); ciel.addColorStop(0, m === 3 ? '#16265c' : '#d9ab3d'); ciel.addColorStop(1, m === 3 ? '#3f6aa8' : '#f3dc98'); g.fillStyle = ciel; g.fillRect(0, 0, W, H);
    if (m === 0) { // bataille navale : galères sur une mer à vagues
      for (let i = 0; i < 5; i++) O(60 + i * 85, 40 + (i % 2) * 22, 46, '#fff3cf', 13);
      const nef = (x, y, s, voile, croix) => { T([[x - 70 * s, y - 16 * s], [x + 78 * s, y - 24 * s], [x + 56 * s, y + 14 * s], [x - 56 * s, y + 14 * s]], '#6b3a1c'); R(x - 60 * s, y - 14 * s, 122 * s, 4 * s, ORC); R(x - 2 * s, y - 118 * s, 4 * s, 108 * s, '#4a2812'); T([[x + 2 * s, y - 112 * s], [x + 54 * s, y - 44 * s], [x + 2 * s, y - 34 * s]], voile); T([[x - 4 * s, y - 100 * s], [x - 48 * s, y - 40 * s], [x - 4 * s, y - 30 * s]], voile); if (croix) { R(x + 12 * s, y - 72 * s, 5 * s, 26 * s, croix); R(x + 4 * s, y - 64 * s, 21 * s, 5 * s, croix); } g.strokeStyle = '#c99a55'; g.lineWidth = 2 * s; for (let i = -5; i < 6; i++) { g.beginPath(); g.moveTo(x + i * 10 * s, y); g.lineTo(x + i * 10 * s - 14 * s, y + 28 * s); g.stroke(); } };
      nef(300, 150, 0.7, '#c9762f'); nef(110, 170, 0.75, '#efe6cf', '#b32a30'); R(0, 182, W, H, '#2a6a94');
      nef(270, 236, 1.05, '#f4ecd8', '#b32a30'); nef(80, 262, 0.95, '#a8322f');
      for (let j = 0; j < 9; j++) { g.strokeStyle = ['#cfe6ea', '#174a72', '#66a5b8'][j % 3]; g.lineWidth = 4; g.beginPath(); for (let x = -20; x < W + 20; x += 24) g.arc(x + (j % 2) * 12, 268 + j * 11, 12, Math.PI, 0); g.stroke(); }
    } else if (m === 1) { // le vœu : procession aux cierges vers une chapelle
      T([[180, 120], [300, 40], [W, 90], [W, 210], [120, 210]], '#6f8f4f'); R(292, 8, 70, 62, '#e9e0cc'); T([[284, 10], [327, -26], [370, 10]], '#8d3b2c'); R(318, 34, 18, 36, '#4a2f20');
      R(0, 200, W, H, '#b99a62'); T([[0, H], [W, H], [330, 80], [300, 80], [60, 210]], '#d8c18c');
      const c = [['#8b1f2a', '#caa04a'], ['#27407e', '#e5dcc4'], ['#efe8d6', '#7a2430'], ['#3e6b4c', '#d6b45c'], ['#5b2a6d', '#e9dfc6']];
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) { const x = 40 + i * 66 + r * 38, y = 210 + (2 - r) * 0 + r * 62, s = 96 + r * 26, k = c[(i + r * 2) % 5]; saint(x, y, s, k[0], k[1]); R(x + s * 0.13, y - s * 0.78, 4, s * 0.42, '#fff6df'); O(x + s * 0.13 + 2, y - s * 0.81, 6, '#ffd35a', 10); }
    } else if (m === 2) { // l'arrivée par la Saône : barque, ville et collines
      T([[0, 130], [70, 60], [190, 96], [300, 40], [W, 100], [W, 200], [0, 200]], '#5f8a55');
      for (let i = 0; i < 12; i++) { const x = i * 36, y = 110 + ((i * 7) % 4) * 12; R(x, y, 32, 80, ['#e6cfa1', '#d8a878', '#efe2c4'][i % 3]); T([[x - 3, y], [x + 16, y - 16], [x + 35, y]], '#a9452f'); R(x + 8, y + 14, 6, 12, '#4b3a30'); R(x + 20, y + 14, 6, 12, '#4b3a30'); }
      R(0, 186, W, H, '#3b7f8e'); for (let j = 0; j < 10; j++) { g.globalAlpha = 0.6; R((j * 67) % W - 20, 200 + j * 16, 120, 4, '#cfe9e2'); } g.globalAlpha = 1;
      T([[50, 270], [370, 262], [326, 330], [104, 330]], '#6d3c1e'); R(56, 272, 310, 6, ORC); saint(150, 286, 130, '#f0e9d8', '#8b1f2a'); saint(212, 282, 150, '#c8a24a', '#27407e'); saint(276, 286, 126, '#efe8d6', '#3e6b4c'); R(328, 120, 5, 190, '#4a2812'); R(314, 146, 33, 5, '#4a2812');
    } else { // la nuit des lumières : la colline, ses lumignons, une grande étoile
      for (let i = 0; i < 60; i++) etoile(rnd() * W, rnd() * 170, 2 + rnd() * 4, '#fff1b8', 4);
      etoile(W * 0.72, 62, 56, '#ffe9a0', 12); etoile(W * 0.72, 62, 32, '#ffffff', 8);
      T([[0, 250], [110, 170], [210, 138], [320, 172], [W, 240], [W, H], [0, H]], '#24406a'); R(176, 96, 68, 60, '#f1e6cc'); for (const x of [168, 236]) { R(x, 80, 16, 76, '#fff4da'); R(x - 2, 76, 20, 6, OR); } T([[186, 98], [210, 78], [234, 98]], '#a7b0c4');
      for (let i = 0; i < 170; i++) { const x = rnd() * W, y = 190 + rnd() * (H - 190); O(x, y, 7, 'rgba(255,170,60,.35)'); O(x, y, 2.6, '#fff0b0'); }
    }
    g.restore();
    // deux lancettes et une rose
    for (const x of [148, w - 148]) vitrail(x, 424, 118, 330);
    O(w / 2, 118, 50, ORF); O(w / 2, 118, 43, '#1b3fa8'); for (let i = 0; i < 8; i++) { const a = i * 0.785; O(w / 2 + Math.cos(a) * 27, 118 + Math.sin(a) * 27, 11, ['#c92f35', '#e9b63a'][i % 2]); } O(w / 2, 118, 12, '#f4ecd0');
  });

  // --- ABSIDE : lambris, arcature à sept saints entre six vitraux
  dans('abside', (w, h) => {
    R(0, 0, w, h, OR); const L = h - 128;
    R(0, L, w, 128, '#efe7d6'); for (let i = 0; i < 26; i++) { marbre(4 + i * 39.4, L + 18, 32, 88, ['#7c2f35', '#2f5a4a', '#35507d'][i % 3], '#e9d9c9'); } R(0, L, w, 9, ORC); R(0, h - 14, w, 14, '#4b4a50');
    R(0, L - 30, w, 26, NUIT); rinceau(0, w, L - 17, 11, ORC); R(0, 4, w, 30, '#6e1f2b'); rinceau(0, w, 19, 12, ORC);
    const p = w / 13;
    for (let i = 0; i < 13; i++) {
      const x = (i + 0.5) * p;
      if (i % 2) vitrail(x, L - 44, 44, 270);
      else { arc(x, L - 40, p - 10, 290); g.fillStyle = ORF; g.fill(); arc(x, L - 40, p - 18, 284); g.fillStyle = ['#27488f', '#7a2430'][(i / 2) % 2]; g.fill(); for (let q = 0; q < 14; q++) etoile(x - 24 + rnd() * 48, L - 300 + rnd() * 90, 3, ORC, 4); saint(x, L - 48, 168, ['#f0e9d8', '#d8c18c', '#e6dcc6'][i % 3], ['#8b1f2a', '#3e6b4c', '#caa04a', '#5b2a6d'][(i / 2) % 4]); }
    }
  });
  // --- CUL-DE-FOUR : bas de la case = naissance, haut = sommet
  dans('dome', (w, h) => {
    const d = g.createLinearGradient(0, h, 0, 0); d.addColorStop(0, '#e8bf55'); d.addColorStop(0.55, OR); d.addColorStop(1, '#2a4a9c'); g.fillStyle = d; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) { g.globalAlpha = 0.35; T([[w / 2, h * 0.5], [w / 2 + Math.cos(i * 0.1745) * 900, h * 0.5 + Math.sin(i * 0.1745) * 900], [w / 2 + Math.cos(i * 0.1745 + 0.08) * 900, h * 0.5 + Math.sin(i * 0.1745 + 0.08) * 900]], '#fff0bf'); } g.globalAlpha = 1;
    for (let i = 0; i < 120; i++) etoile(rnd() * w, rnd() * h * 0.3, 3 + rnd() * 3, '#ffe9a0', 4);
    R(0, h - 34, w, 34, NUIT); rinceau(0, w, h - 17, 14, ORC); R(0, h - 40, w, 6, ORF);
    O(w / 2, h * 0.52, 74, '#f7e2a0', 178); O(w / 2, h * 0.52, 66, '#27488f', 168); for (let i = 0; i < 12; i++) { const a = i * 0.5236; etoile(w / 2 + Math.cos(a) * 58, h * 0.52 + Math.sin(a) * 150, 7, ORC, 6); }
    saint(w / 2, h * 0.52 + 128, 270, '#f6f1e4', '#3f6fc4');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = w / 2 + s * (150 + i * 118), y = h - 52, H = 190 - i * 14; T([[x, y - H * 0.7], [x + 58, y - H * 0.95], [x + 34, y - H * 0.2]], '#fff6e2'); T([[x, y - H * 0.7], [x - 58, y - H * 0.95], [x - 34, y - H * 0.2]], '#f0dcb4'); saint(x, y, H, ['#f0e9d8', '#e3c8c0', '#d6e0ea'][i], ['#b84a50', '#4a78b8', '#5d9a6c'][i]); }
  });
  // --- VOÛTE d'une travée : ciel étoilé, bandes dorées, médaillon
  dans('voute', (w, h) => {
    R(0, 0, w, h, NUIT); for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) etoile((i + 0.5 + (j % 2) * 0.5) * (w / 12), (j + 0.5) * (h / 12), 7, ORC, 6);
    for (const [x, y, W, H] of [[0, 0, w, 40], [0, h - 40, w, 40], [0, 0, 26, h], [w - 26, 0, 26, h]]) R(x, y, W, H, OR);
    rinceau(0, w, 20, 14, '#7a2430'); rinceau(0, w, h - 20, 14, '#7a2430');
    O(w / 2, h / 2, 150, ORF); O(w / 2, h / 2, 142, OR); O(w / 2, h / 2, 118, '#7a2430'); O(w / 2, h / 2, 108, '#2f5a9c');
    for (let i = 0; i < 16; i++) { const a = i * 0.3927; T([[w / 2 + Math.cos(a) * 104, h / 2 + Math.sin(a) * 104], [w / 2 + Math.cos(a + 0.2) * 52, h / 2 + Math.sin(a + 0.2) * 52], [w / 2 + Math.cos(a - 0.2) * 52, h / 2 + Math.sin(a - 0.2) * 52]], i % 2 ? ORC : '#f4ecd8'); }
    O(w / 2, h / 2, 46, OR); etoile(w / 2, h / 2, 40, '#fff6dc', 8);
  });
  // --- SOL : carreau de 4,5 m, marbres en étoile
  dans('sol', (w, h) => {
    marbre(0, 0, w, h, '#e6ddca', '#b9a98f'); g.save(); g.translate(w / 2, h / 2); g.scale(w / 512, h / 512);
    for (const [r, c] of [[236, '#6f2c33'], [222, '#e6ddca'], [206, '#33564b'], [170, '#e9e1d0']]) O(0, 0, r, c);
    for (let i = 0; i < 8; i++) { const a = i * 0.7854; T([[Math.cos(a) * 164, Math.sin(a) * 164], [Math.cos(a + 0.39) * 66, Math.sin(a + 0.39) * 66], [0, 0], [Math.cos(a - 0.39) * 66, Math.sin(a - 0.39) * 66]], i % 2 ? '#a8763a' : '#6f2c33'); }
    O(0, 0, 40, '#33564b'); O(0, 0, 24, '#e6ddca');
    for (const x of [-256, 256]) for (const y of [-256, 256]) { T([[x, y - 70], [x + 70, y], [x, y + 70], [x - 70, y]], '#33564b'); T([[x, y - 46], [x + 46, y], [x, y + 46], [x - 46, y]], '#a8763a'); }
    g.restore(); g.strokeStyle = 'rgba(60,45,30,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  });
  dans('marbre', (w, h) => { marbre(0, 0, w, h, '#7d9a95', '#dfeae4'); marbre(0, 0, w, h, 'rgba(50,84,88,.3)', '#b9cfc8'); marbre(0, 0, w, h, 'rgba(0,0,0,0)', '#3f5f5f'); for (const y of [0, h - 26]) R(0, y, w, 26, OR); });
  dans('orgue', (w, h) => { R(0, 0, w, h, '#3b2112'); for (let i = 0; i < 25; i++) { const t = Math.abs(i - 12) / 12, H = h * (0.62 + 0.28 * Math.abs(Math.cos(t * 4.7))), x = 8 + i * 9.7, d = g.createLinearGradient(x, 0, x + 9, 0); d.addColorStop(0, '#6d6a62'); d.addColorStop(0.35, '#f4f0e2'); d.addColorStop(1, '#77736a'); g.fillStyle = d; g.fillRect(x, h - H, 8.6, H - 30); T([[x + 1, h - 52], [x + 7.6, h - 52], [x + 4.3, h - 66]], '#26221c'); } R(0, h - 30, w, 30, '#5a3318'); rinceau(0, w, h - 15, 11, ORC); });
  dans('autel', (w, h) => { marbre(0, 0, w, h, '#f4efe3', '#c9bca2'); R(0, 0, w, 24, OR); R(0, h - 22, w, 22, OR); for (let i = 0; i < 5; i++) { arc(26 + i * 51, h - 30, 42, 172); g.fillStyle = OR; g.fill(); arc(26 + i * 51, h - 30, 34, 164); g.fillStyle = i === 2 ? '#7a2430' : '#27488f'; g.fill(); if (i !== 2) saint(26 + i * 51, h - 34, 118, '#f0e9d8', '#8b1f2a'); else { R(26 + 2 * 51 - 4, 70, 8, 130, ORC); R(26 + 2 * 51 - 14, 100, 28, 8, ORC); } } });
  dans('bas', (w, h) => { R(0, 0, w, h, '#24407f'); for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) etoile((i + 0.5) * w / 6, (j + 0.5) * h / 6, 9, ORC, 8); g.strokeStyle = OR; g.lineWidth = 22; g.strokeRect(0, 0, w, h); });
  dans('or', (w, h) => { R(0, 0, w, h, OR); for (let y = 0; y < h; y += 31) rinceau(0, w, y + 15, 11, ORF); });
  dans('blanc', (w, h) => R(0, 0, w, h, '#ffffff'));
  dans('bois', (w, h) => { R(0, 0, w, h, '#6b4326'); for (let i = 0; i < 40; i++) { g.globalAlpha = 0.3; R(0, rnd() * h, w, 1 + rnd() * 3, rnd() < 0.5 ? '#3d2413' : '#93633a'); } g.globalAlpha = 1; });
  dans('tapis', (w, h) => { R(0, 0, w, h, '#7d1f2b'); R(8, 0, 6, h, OR); R(w - 14, 0, 6, h, OR); for (let y = 0; y < h; y += 64) etoile(w / 2, y + 32, 20, '#a8434a', 8); });
  dans('bleu', (w, h) => { R(0, 0, w, h, OR); for (let y = 0; y < h; y += 84) { R(0, y, w, 34, NUIT); rinceau(0, w, y + 17, 13, ORC); } });
  // TESSELLES : grain de petits carreaux sur tout ce qui est mosaïque (pas les marbres)
  const t = document.createElement('canvas'); t.width = t.height = 128;
  const q = t.getContext('2d');
  for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { const v = rnd() - 0.5; q.fillStyle = v > 0 ? `rgba(255,248,220,${v * 0.38})` : `rgba(20,10,0,${-v * 0.42})`; q.fillRect(x, y, 3, 3); q.fillStyle = 'rgba(30,18,5,.16)'; q.fillRect(x + 3, y, 1, 4); q.fillRect(x, y + 3, 4, 1); }
  g.fillStyle = g.createPattern(t, 'repeat');
  for (const [x, y, w, h] of [[0, 0, 2048, 864], [0, 1040, 1024, 376], [0, 1544, 1024, 504], [1024, 1040, 512, 504], [1408, 1544, 256, 256], [1408, 1800, 128, 248], [1792, 1544, 256, 504]]) g.fillRect(x, y, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function construire(basis) {
  const P = [], UV = [], CO = [], L = []; // L : taches de lumière des vitraux (position, uv)
  const uvDe = (c, s, t) => { const [x, y, w, h] = C[c]; return [(x + 2.5 + s * (w - 5)) / 2048, 1 - (y + 2.5 + (1 - t) * (h - 5)) / 2048]; };
  const som = (p, c, s, t, k) => { P.push(...p); UV.push(...uvDe(c, s, t)); if (typeof k === 'number') CO.push(k, k, k); else CO.push(...k); };
  // quad a (bas gauche), b (bas droite), c (haut droite), d (haut gauche) ; ombre en bas / en haut
  const quad = (a, b, c, d, cell, { s0 = 0, s1 = 1, t0 = 0, t1 = 1, bas = 1, haut = bas } = {}) => {
    const v = [[a, s0, t0, bas], [b, s1, t0, bas], [c, s1, t1, haut], [d, s0, t1, haut]];
    for (const i of [0, 1, 2, 0, 2, 3]) som(v[i][0], cell, v[i][1], v[i][2], v[i][3]);
  };
  const boite = (u0, u1, y0, y1, v0, v1, cell, k = 1, o = {}) => {
    quad([u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1], cell, { ...o, bas: k * 0.62, haut: k * 0.8 });
    quad([u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0], cell, { ...o, bas: k * 0.62, haut: k * 0.8 });
    quad([u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0], cell, { ...o, bas: k * 0.75, haut: k * 0.95 });
    quad([u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1], cell, { ...o, bas: k * 0.55, haut: k * 0.7 });
    quad([u0, y1, v1], [u1, y1, v1], [u1, y1, v0], [u0, y1, v0], cell, { ...o, bas: k });
  };
  const geo = (g0, u, y, v, cell, teinte = [1, 1, 1], relief = 1) => {
    const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const k = 0.66 + relief * (0.24 * n.getY(i) - 0.16 * n.getX(i) + 0.08 * n.getZ(i));
      som([u + p.getX(i), y + p.getY(i), v + p.getZ(i)], cell, t ? Math.min(1, t.getX(i)) : 0.5, t ? Math.min(1, t.getY(i)) : 0.5, teinte.map((c) => c * k));
    }
  };

  // --- sol : carreaux de 4,5 m, découpés au bord de l'abside
  const bord = []; for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 24; bord.push([UC + Math.cos(a) * RA, Math.sin(a) * RA]); }
  const couper = (poly) => { // Sutherland-Hodgman contre le demi-disque (convexe)
    for (let i = 0; i < 24 && poly.length; i++) {
      const [ax, az] = bord[i], [bx, bz] = bord[i + 1], cote = ([x, z]) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
      const out = [];
      for (let j = 0; j < poly.length; j++) {
        const p = poly[j], q = poly[(j + 1) % poly.length], a = cote(p), b = cote(q);
        if (a >= 0) out.push(p);
        if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
      poly = out;
    }
    return poly;
  };
  const T = 4.68, Y = 0.07;
  for (let i = 0; i < 16; i++) for (let j = -3; j < 3; j++) {
    const u0 = UO + i * T, v0 = j * T;
    let poly = [[u0, v0], [u0 + T, v0], [u0 + T, v0 + T], [u0, v0 + T]].map(([u, v]) => [u, Math.max(-NV, Math.min(NV, v))]);
    if (u0 + T > UC) poly = couper(poly.map(([u, v]) => [u, v]).filter(Boolean));
    // (la partie avant UC d'un carreau à cheval est gardée : le demi-disque commence à UC)
    if (u0 < UC && u0 + T > UC) poly = [[u0, Math.max(-NV, v0)], [UC, Math.max(-NV, v0)], [UC, Math.min(NV, v0 + T)], [u0, Math.min(NV, v0 + T)]].concat([]);
    const om = (v) => 0.76 - 0.26 * Math.max(0, (Math.abs(v) - 7) / 5);
    for (let k = 1; k + 1 < poly.length; k++) for (const q of [poly[0], poly[k], poly[k + 1]]) som([q[0], Y, q[1]], 'sol', (q[0] - u0) / T, (q[1] - v0) / T, om(q[1]));
    if (u0 < UC && u0 + T > UC) { const reste = couper([[UC, v0], [u0 + T, v0], [u0 + T, v0 + T], [UC, v0 + T]]); for (let k = 1; k + 1 < reste.length; k++) for (const q of [reste[0], reste[k], reste[k + 1]]) som([q[0], Y, q[1]], 'sol', (q[0] - u0) / T, (q[1] - v0) / T, om(q[1])); }
  }
  for (let u = UO + 1; u < 27.5; u += 4) quad([u, Y + 0.02, 1.2], [u, Y + 0.02, -1.2], [u + 4, Y + 0.02, -1.2], [u + 4, Y + 0.02, 1.2], 'tapis', { bas: 0.95 });

  // --- murs : une travée peinte entre deux colonnes, retraits des tours
  const trav = [[-26, -17], [-17, -8], [-8, 1], [1, 10], [10, 19.1]];
  for (const s of [-1, 1]) {
    trav.forEach(([a, b], i) => quad([a, 0, s * NV], [b, 0, s * NV], [b, HV, s * NV], [a, HV, s * NV], 'mur' + ((i + (s > 0 ? 0 : 2)) % 4), { s0: s < 0 ? 0 : 1, s1: s < 0 ? 1 : 0, bas: 0.72, haut: 1 }));
    quad([-30, 0, s * NV], [-26, 0, s * NV], [-26, HV, s * NV], [-30, HV, s * NV], 'bleu', { bas: 0.6, haut: 0.9 });
    for (const [a, b] of [[UO, -30], [19.1, UC]]) quad([a, 0, s * VT], [b, 0, s * VT], [b, HV, s * VT], [a, HV, s * VT], 'bleu', { bas: 0.62, haut: 0.9 });
    for (const u of [-30, 19.1]) quad([u, 0, s * VT], [u, 0, s * NV], [u, HV, s * NV], [u, HV, s * VT], 'or', { bas: 0.5, haut: 0.75 });
    // entablement au-dessus des colonnes, plafond des bas-côtés
    for (let i = 0; i <= COLS.length; i++) {
      const a = i ? COLS[i - 1] : UO, b = COLS[i] ?? UC;
      boite(a, b, HC, HV, s * VC - 0.7, s * VC + 0.7, 'bleu', 0.95, { t0: 0.02, t1: 0.1 });
      quad([a, HV - 0.02, s * VC], [b, HV - 0.02, s * VC], [b, HV - 0.02, s * NV], [a, HV - 0.02, s * NV], 'bas', { bas: 0.72, haut: 0.5 });
    }
  }
  // façade : tribune et grand orgue au-dessus de la porte
  for (const s of [-1, 1]) quad([UO, 0, s * 3.2], [UO, 0, s * VT], [UO, HV, s * VT], [UO, HV, s * 3.2], 'mur1', { s0: 0.12, s1: 0.88, bas: 0.65, haut: 0.9 });
  quad([UO, 10, -3.2], [UO, 10, 3.2], [UO, 23.6, 3.2], [UO, 23.6, -3.2], 'or', { bas: 0.6, haut: 0.5 });
  quad([UO, HV, -VT], [UO, HV, VT], [UO, 23.6, VT], [UO, 23.6, -VT], 'bas', { bas: 0.7, haut: 0.4 });
  boite(UO, UO + 3.6, 10.6, 11.2, -8.4, 8.4, 'bois', 0.9);
  boite(UO + 3.4, UO + 3.6, 11.2, 12.2, -8.4, 8.4, 'or', 0.95);
  for (const [v0, v1, h] of [[-7.4, -3.2, 18.2], [-3.2, 3.2, 20.4], [3.2, 7.4, 18.2]]) { quad([UO + 2.1, 11.2, v1], [UO + 2.1, 11.2, v0], [UO + 2.1, h, v0], [UO + 2.1, h, v1], 'orgue', { bas: 0.8, haut: 1 }); quad([UO + 2.1, h, v1], [UO + 2.1, h, v0], [UO, h, v0], [UO, h, v1], 'bois'); }
  for (const s of [-1, 1]) for (const [v, h] of [[7.4, 18.2], [3.2, 20.4]]) quad([UO, 11.2, s * v], [UO + 2.1, 11.2, s * v], [UO + 2.1, h, s * v], [UO, h, s * v], 'bois', { bas: 0.6 });

  // vantaux de la grande porte, vus de dedans (le bronze du dehors sortait noir)
  for (const s of [-1, 1]) geo(new THREE.BoxGeometry(0.3, 8.44, 3.06).rotateY(s * 0.6), UO + 0.95, 4.22, s * 2.2, 'bois', [1.25, 1.15, 1.05]);

  // --- voûte : berceau elliptique, un ciel par travée, arcs doubleaux dorés
  const NA = 14, ell = (i, r = 0) => { const a = Math.PI - (Math.PI * i) / NA; return [HV + Math.sin(a) * (FL - r), Math.cos(a) * (VC - r)]; };
  const joints = [UO, ...COLS, 19, UC];
  for (let t = 0; t + 1 < joints.length; t++) for (let i = 0; i < NA; i++) {
    const [y0, v0] = ell(i), [y1, v1] = ell(i + 1), a = joints[t], b = joints[t + 1], f = b - a < 8 ? 0.42 : 1;
    const k = (n) => 0.62 + 0.38 * Math.sin((Math.PI * n) / NA);
    const s0 = (1 - f) / 2, s1 = 1 - s0;
    const V = [[a, y0, v0, s0, i / NA, k(i)], [b, y0, v0, s1, i / NA, k(i)], [b, y1, v1, s1, (i + 1) / NA, k(i + 1)], [a, y1, v1, s0, (i + 1) / NA, k(i + 1)]];
    for (const q of [0, 1, 2, 0, 2, 3]) som(V[q].slice(0, 3), 'voute', V[q][3], V[q][4], V[q][5]);
  }
  for (const u of [...COLS, 19, UC - 0.4]) for (let i = 0; i < NA; i++) {
    const [y0, v0] = ell(i, 0.45), [y1, v1] = ell(i + 1, 0.45), [Y0, V0] = ell(i, -0.08), [Y1, V1] = ell(i + 1, -0.08), s0 = i / NA, s1 = (i + 1) / NA;
    quad([u - 0.6, y0, v0], [u + 0.6, y0, v0], [u + 0.6, y1, v1], [u - 0.6, y1, v1], 'or', { t0: s0 * 0.9, t1: s1 * 0.9, bas: 0.95 });
    for (const e of [-0.6, 0.6]) quad([u + e, y0, v0], [u + e, Y0, V0], [u + e, Y1, V1], [u + e, y1, v1], 'or', { t0: s0, t1: s1, s1: 0.3, bas: e < 0 ? 0.85 : 0.6 });
  }
  // --- abside : mur courbe puis cul-de-four ; arc triomphal vu du chœur
  const NB = 26, NE = 8, AB = (a, y, r = RA) => [UC - 0.06 + Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < NB; i++) {
    const a0 = -Math.PI / 2 + (Math.PI * i) / NB, a1 = -Math.PI / 2 + (Math.PI * (i + 1)) / NB;
    quad(AB(a0, 0), AB(a1, 0), AB(a1, YD), AB(a0, YD), 'abside', { s0: i / NB, s1: (i + 1) / NB, bas: 0.8, haut: 1 });
    for (let j = 0; j < NE; j++) {
      const e0 = (Math.PI / 2) * (j / NE), e1 = (Math.PI / 2) * ((j + 1) / NE), r0 = RA * Math.cos(e0), r1 = RA * Math.cos(e1);
      quad(AB(a0, YD + RA * Math.sin(e0), r0), AB(a1, YD + RA * Math.sin(e0), r0), AB(a1, YD + RA * Math.sin(e1), r1), AB(a0, YD + RA * Math.sin(e1), r1), 'dome', { s0: i / NB, s1: (i + 1) / NB, t0: j / NE, t1: (j + 1) / NE, bas: 1, haut: 0.95 });
    }
  }
  for (const s of [-1, 1]) { quad([UC, 0, s * (VT - 0.03)], [UC, 0, s * (RA + 0.1)], [UC, HV, s * (RA + 0.1)], [UC, HV, s * (VT - 0.03)], 'or', { bas: 0.6, haut: 0.8 }); }

  // --- colonnes de marbre, bases, chapiteaux dorés
  const fut = new THREE.CylinderGeometry(0.66, 0.76, 15.6, 14, 1, true), chap = new THREE.CylinderGeometry(1.05, 0.66, 1.5, 14, 1, true), bague = new THREE.CylinderGeometry(0.86, 0.98, 0.35, 14, 1, true);
  for (const u of COLS) for (const s of [-1, 1]) {
    boite(u - 1, u + 1, 0, 0.75, s * VC - 1, s * VC + 1, 'blanc', 0.85);
    geo(bague, u, 0.92, s * VC, 'or'); geo(fut, u, 8.55, s * VC, 'marbre', [1.25, 1.22, 1.2]); geo(chap, u, 17.05, s * VC, 'or', [1.35, 1.3, 1.15]);
    boite(u - 1.1, u + 1.1, 17.8, HC, s * VC - 1.1, s * VC + 1.1, 'or', 1.05);
  }
  // --- bancs (assise, dossier, joues)
  for (let r = 0; r < 14; r++) for (const s of [-1, 1]) {
    const u = -21 + r * 2.3, a = s * 1.7, b = s * 6.9, v0 = Math.min(a, b), v1 = Math.max(a, b);
    boite(u, u + 0.45, 0.42, 0.5, v0, v1, 'bois', 1.1); boite(u - 0.08, u, 0.42, 0.98, v0, v1, 'bois', 1);
    for (const v of [v0, v1 - 0.08]) boite(u - 0.08, u + 0.45, 0.07, 0.62, v, v + 0.08, 'bois', 0.85);
  }
  // --- chœur : degrés, maître-autel, baldaquin, Vierge, chandeliers
  boite(28.4, 36.2, 0.07, 0.3, -5, 5, 'blanc', 0.7); boite(29.4, 35.4, 0.3, 0.55, -4, 4, 'blanc', 0.8);
  boite(31, 32.6, 0.55, 1.75, -2, 2, 'autel', 1.1); boite(30.85, 32.75, 1.75, 1.9, -2.2, 2.2, 'blanc', 1.05);
  const col = new THREE.CylinderGeometry(0.16, 0.19, 5.2, 10, 1, true);
  for (const u of [30.6, 34.6]) for (const v of [-2.6, 2.6]) { geo(col, u, 3.15, v, 'marbre', [0.95, 0.6, 0.62]); boite(u - 0.28, u + 0.28, 5.7, 6.05, v - 0.28, v + 0.28, 'or', 1.1); }
  boite(30.2, 35, 6.05, 6.7, -3, 3, 'bleu', 1.1, { t0: 0.02, t1: 0.1 });
  geo(new THREE.SphereGeometry(2.3, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), 32.6, 6.7, 0, 'or', [1.35, 1.3, 1.15]);
  boite(32.55, 32.65, 9, 10.2, -0.05, 0.05, 'or', 1.3); boite(32.55, 32.65, 9.6, 9.7, -0.35, 0.35, 'or', 1.3);
  boite(33, 34.2, 0.55, 2.3, -0.6, 0.6, 'autel', 1.05);
  geo(museGeometry(0.075).clone().scale(2.3, 2.3, 2.3).rotateY(-Math.PI / 2), 33.6, 2.3, 0, 'blanc', [0.86, 0.82, 0.74], 2);
  // chandelles : [u, y, v]
  const feux = [], cire = new THREE.CylinderGeometry(0.04, 0.05, 0.55, 6, 1, true), pied = new THREE.CylinderGeometry(0.05, 0.13, 0.5, 8, 1, true);
  for (const v of [-1.8, -1.2, -0.6, 0.6, 1.2, 1.8]) { geo(pied, 32.4, 2.15, v, 'or', [1.4, 1.35, 1.2]); geo(cire, 32.4, 2.65, v, 'blanc', [1.4, 1.35, 1.2]); feux.push([32.4, 3.02, v]); }
  // couronnes de lumière suspendues dans la nef
  for (const u of [-21.5, -3.5, 14.5]) {
    geo(new THREE.TorusGeometry(1.7, 0.09, 5, 28).rotateX(Math.PI / 2), u, 9.6, 0, 'or', [1.5, 1.4, 1.2]);
    boite(u - 0.02, u + 0.02, 11, 23, -0.02, 0.02, 'or', 0.7);
    for (let i = 0; i < 12; i++) {
      const a = i * 0.5236, x = Math.cos(a) * 1.7, z = Math.sin(a) * 1.7;
      geo(cire, u + x, 9.95, z, 'blanc', [1.4, 1.35, 1.2]); feux.push([u + x, 10.3, z]);
      if (i % 4 === 0) { const p = [u + x, 9.65, z], q = [u, 11.1, 0]; quad(p, [p[0] + 0.03, p[1], p[2] + 0.03], [q[0] + 0.03, q[1], q[2] + 0.03], q, 'or', { bas: 0.9 }); }
    }
  }
  // --- lumière des vitraux du sud, couchée sur le dallage
  trav.forEach(([a, b], i) => {
    for (const s of [0.29, 0.71]) {
      const u = a + (b - a) * (1 - s), w = 1.05, p = [[u - w - 1.2, 6.4], [u + w - 1.2, 6.4], [u + w - 3.4, -1.2], [u - w - 3.4, -1.2]];
      const [x, y] = C['mur' + (i % 4)], cx = s < 0.5 ? 148 : 364;
      const q = [[cx - 59, 424], [cx + 59, 424], [cx + 59, 94], [cx - 59, 94]].map(([X, Yy]) => [(x + X) / 2048, 1 - (y + Yy) / 2048]);
      for (const k of [0, 1, 2, 0, 2, 3]) L.push([p[k][0], 0.12, p[k][1], q[k][0], q[k][1]]);
    }
  });

  const B = (pos, uv, col) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g.applyMatrix4(basis);
  };
  return {
    decor: B(P, UV, CO), taches: B(L.flatMap((v) => v.slice(0, 3)), L.flatMap((v) => v.slice(3))), feux: B(feux.flat()), triangles: P.length / 9,
  };
}

function lueur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, 'rgba(255,250,225,1)'); d.addColorStop(0.12, 'rgba(255,214,130,.8)'); d.addColorStop(0.4, 'rgba(255,160,60,.18)'); d.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Colliders tout de suite (kit `k` de la basilique) ; le décor au premier passage à moins de 130 m. */
export function buildNef(ctx, k) {
  for (const u of COLS) for (const s of [-1, 1]) k.solid(u - 0.95, u + 0.95, 0, 19, s * VC - 0.95, s * VC + 0.95);
  for (let r = 0; r < 14; r++) for (const s of [-1, 1]) { const u = -21 + r * 2.3; k.solid(u - 0.08, u + 0.45, 0, 0.5, Math.min(s * 1.7, s * 6.9), Math.max(s * 1.7, s * 6.9)); }
  k.solid(28.4, 36.2, 0, 0.3, -5, 5); k.solid(29.4, 35.4, 0.3, 0.55, -4, 4); k.solid(31, 34.2, 0.55, 2.2, -2, 2);
  const basis = k.basis.clone(), [cx, cz] = k.world(-4, 0);
  const axe = [k.world(-40, 0), k.world(28, 0)]; // allée centrale (bancs d'essai)
  let grp = null, mat, matTache, matFeu;
  const batir = () => {
    const t0 = performance.now(), D = construire(basis), tex = peindre(detail.level === 'bas' ? 0.5 : 1);
    mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide, fog: false });
    matTache = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    matFeu = new THREE.PointsMaterial({ map: lueur(), size: 0.8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    grp = new THREE.Group();
    grp.name = 'Nef de Fourvière';
    grp.userData.noCull = true;
    grp.add(new THREE.Mesh(D.decor, mat), new THREE.Mesh(D.taches, matTache), new THREE.Points(D.feux, matFeu));
    grp.children[1].renderOrder = 2; grp.children[2].renderOrder = 3;
    for (const o of grp.children) { o.userData.noShadow = true; o.userData.noTile = true; }
    ctx.scene.add(grp);
    ctx.nef = { triangles: Math.round(D.triangles), ms: Math.round(performance.now() - t0), group: grp, axe };
  };
  ctx.updatables.push(() => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const pres = Math.hypot(p.x - cx, p.z - cz) < 130;
    if (!grp) { if (!pres) return; batir(); }
    grp.visible = pres;
    if (!pres) return;
    const j = ctx.env?.daylight ?? 1, couvert = Math.min(1, ctx.env?.overcast ?? 0);
    // le jour, lumière des verrières ; la nuit, les cierges seuls
    mat.color.setRGB(0.3 + 0.7 * j, 0.21 + 0.77 * j, 0.12 + 0.82 * j);
    matTache.opacity = 0.24 * j * (1 - 0.8 * couvert);
    matFeu.size = 0.8 + 0.06 * Math.sin(performance.now() / 130);
  });
}
