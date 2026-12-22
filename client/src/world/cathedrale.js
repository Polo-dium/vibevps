import * as THREE from 'three';
import { makeRand } from './layout.js';
import { detail } from '../render/detail.js';
import { state } from '../state.js';

// INTÉRIEUR DE LA CATHÉDRALE SAINT-JEAN (22/12/2026) : on entre à pied par le grand
// portail. Nef gothique à trois niveaux (grandes arcades, triforium, fenêtres hautes),
// voûtes d'ogives, transept à deux roses, chœur et abside à vitraux, et l'HORLOGE
// ASTRONOMIQUE dans le bras nord : son aiguille donne l'heure réelle, ses automates
// jouent à 12 h, 14 h, 15 h et 16 h (heure de l'appareil) ou quand on le demande.
// Vitraux et décors INVENTÉS dans l'esprit du lieu, pas une copie des œuvres.
// Deux images peintes (pierre qui se répète, atlas), ombres CUITES dans les couleurs
// de sommets, aucun éclairage : bâti à la première approche, caché au-delà de 130 m.
// Repère en MÈTRES : u vers le chevet (est), y depuis le dallage, v vers le sud.

const F = 0.16;                                           // dallage au-dessus du sol de la place
const UW = -36.7, UT = -31.6, UA = 30, RA = 8.3;          // revers de façade, fin des tours, abside
const BU = [-31.6, -25.2, -16.8, -8.4, 0, 8.4, 16.8, 25.2, 30]; // travées
const VN = 8.4, VP = 9.6, VE = 17.2, VNAR = 6.8;          // nu de la nef, revers, bas-côtés, narthex
const S1 = 7, H1 = 4.2, S2 = 8.4, H2 = 5.6, S3 = 19.5, H3 = 8.8; // arcades, bas-côtés, haute voûte
const TR = 4;                                             // travée du transept (0 à 8,4 m)
export const PORTE = { demi: 1.9, h: 4.8 };

// cases de l'atlas (2048 × 2048)
const C = {
  bas0: [0, 0, 256, 768], bas1: [256, 0, 256, 768], bas2: [512, 0, 256, 768], bas3: [768, 0, 256, 768],
  abs0: [1024, 0, 256, 768], abs1: [1280, 0, 256, 768], haut0: [1536, 0, 256, 768], haut1: [1792, 0, 256, 768],
  rose0: [0, 768, 512, 512], rose1: [512, 768, 512, 512], astro: [1024, 768, 512, 512], calen: [1536, 768, 512, 512],
  corps: [0, 1280, 512, 512], retable: [512, 1280, 512, 512], orgue: [1024, 1280, 512, 512], etage: [1536, 1280, 256, 512], porte: [1792, 1280, 256, 512],
  bois: [0, 1792, 256, 256], or: [256, 1792, 128, 256], tapis: [384, 1792, 128, 256], marbre: [512, 1792, 256, 256], blanc: [768, 1792, 128, 256], fonce: [896, 1792, 128, 256],
};

function peindre(S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048 * S;
  const g = cv.getContext('2d'), rnd = makeRand(1383);
  g.scale(S, S);
  const dans = (c, f) => { const [x, y, w, h] = C[c]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const O = (x, y, r, c, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  const cercle = (x, y, r, c, l) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  const pick = (a) => a[(rnd() * a.length) | 0];
  const BLEUS = ['#1d3fa8', '#2a56cc', '#16307f', '#3b78e0', '#1a4a9c'], ROUGES = ['#b3182a', '#d8283a', '#8e1020'], VERTS = ['#1f8a4c', '#2fae66'], JAUNES = ['#f2c230', '#ffdc6a'];
  // mosaïque de verres : fond d'un vitrail
  const verres = (w, h, t, fam) => {
    for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) {
      const r = rnd(); R(x, y, t, t, r < fam ? pick(BLEUS) : r < 0.88 ? pick(ROUGES) : r < 0.94 ? pick(VERTS) : pick(JAUNES));
      if (rnd() < 0.5) { g.fillStyle = pick(BLEUS); g.beginPath(); g.moveTo(x, y); g.lineTo(x + t, y); g.lineTo(x, y + t); g.fill(); }
    }
    g.strokeStyle = 'rgba(8,8,16,.85)'; g.lineWidth = 1.6;
    for (let y = 0; y <= h; y += t) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x <= w; x += t) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  };
  const gens = (x, y, h, robe, mant) => {
    O(x, y - h * 0.86, h * 0.15, '#f4cf55'); g.fillStyle = robe; g.beginPath(); g.moveTo(x - h * 0.12, y - h * 0.74); g.lineTo(x + h * 0.12, y - h * 0.74); g.lineTo(x + h * 0.22, y); g.lineTo(x - h * 0.22, y); g.fill();
    g.fillStyle = mant; g.beginPath(); g.moveTo(x + h * 0.13, y - h * 0.75); g.lineTo(x + h * 0.24, y); g.lineTo(x + h * 0.04, y); g.fill();
    O(x, y - h * 0.85, h * 0.085, '#f0cda8', h * 0.1); O(x - h * 0.05, y - h * 0.5, h * 0.045, '#f0cda8');
  };
  const medaillon = (x, y, r) => {
    O(x, y, r, '#f5d25c'); O(x, y, r * 0.93, '#0c1020'); O(x, y, r * 0.88, pick(BLEUS));
    g.save(); g.beginPath(); g.arc(x, y, r * 0.88, 0, 7); g.clip();
    R(x - r, y + r * 0.6, r * 2, r, '#1f8a4c');
    const n = 1 + ((rnd() * 3) | 0);
    for (let i = 0; i < n; i++) gens(x + (i - (n - 1) / 2) * r * 0.62, y + r * 0.68, r * 1.3, pick(['#d8283a', '#f7e9c8', '#7a3fa8', '#2fae66']), pick(['#f2c230', '#1d3fa8', '#b3182a']));
    g.restore();
  };
  const cadre = (w, h, c = '#cdbfa2', l = 14) => { g.strokeStyle = c; g.lineWidth = l; g.strokeRect(l / 2, l / 2, w - l, h - l); };
  for (let i = 0; i < 4; i++) dans('bas' + i, (w, h) => {
    verres(w, h, 16, 0.62); for (let y = 150; y < h - 60; y += 150) medaillon(w / 2, y, 66);
    R(w / 2 - 118, 0, 9, h, '#d8283a'); R(w / 2 + 109, 0, 9, h, '#d8283a'); for (let y = 6; y < h; y += 22) { O(w / 2 - 113, y, 3.4, '#ffe89a'); O(w / 2 + 113, y, 3.4, '#ffe89a'); }
  });
  for (let i = 0; i < 2; i++) dans('abs' + i, (w, h) => {
    verres(w, h, 14, 0.55); for (let y = 90; y < h; y += 122) { medaillon(w / 2, y, 56); for (const s of [-1, 1]) { O(w / 2 + s * 96, y + 60, 24, '#f5d25c'); O(w / 2 + s * 96, y + 60, 20, pick(ROUGES)); O(w / 2 + s * 96, y + 60, 8, '#ffe89a'); } }
  });
  // fenêtres hautes : grandes figures sous dais, fond de grisaille claire
  for (let i = 0; i < 2; i++) dans('haut' + i, (w, h) => {
    verres(w, h, 18, 0.7); g.fillStyle = 'rgba(214,226,240,.42)'; g.fillRect(0, 0, w, h);
    R(36, 190, w - 72, h - 240, '#16307f'); gens(w / 2, h - 70, 430, i ? '#d8283a' : '#f7e9c8', i ? '#2fae66' : '#7a3fa8');
    R(30, 184, w - 60, 12, '#f5d25c'); R(30, h - 60, w - 60, 12, '#f5d25c'); R(w / 2 - 3, 0, 6, 190, '#10131f');
  });
  for (let i = 0; i < 2; i++) dans('rose' + i, (w) => {
    const c = w / 2; R(0, 0, w, w, '#0a0c14'); O(c, c, c - 6, '#16307f');
    const n = 12, cf = i ? '#2a56cc' : '#d8283a';
    for (let k = 0; k < n; k++) {
      const a = (k * Math.PI * 2) / n;
      g.save(); g.translate(c, c); g.rotate(a);
      g.fillStyle = k % 2 ? cf : '#1d3fa8'; g.beginPath(); g.moveTo(0, -60); g.quadraticCurveTo(52, -150, 0, -196); g.quadraticCurveTo(-52, -150, 0, -60); g.fill();
      g.strokeStyle = '#0a0c14'; g.lineWidth = 6; g.stroke();
      O(0, -126, 15, '#f2c230'); O(0, -126, 9, '#b3182a');
      g.rotate(Math.PI / n); O(0, -216, 27, '#f5d25c'); O(0, -216, 22, k % 2 ? '#b3182a' : '#2fae66'); O(0, -216, 9, '#ffe89a');
      R(-3, -196, 6, 140, '#0a0c14'); g.restore();
    }
    O(c, c, 60, '#0a0c14'); medaillon(c, c, 52); cercle(c, c, c - 8, '#0a0c14', 12);
  });
  // --- horloge : astrolabe, calendrier perpétuel, corps, étages
  const chiffres = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  dans('astro', (w) => {
    const c = w / 2; R(0, 0, w, w, '#6d2a22'); for (const [x, y] of [[40, 40], [w - 40, 40], [40, w - 40], [w - 40, w - 40]]) { O(x, y, 30, '#d9a937'); O(x, y, 14, '#6d2a22'); }
    O(c, c, 250, '#d9a937'); O(c, c, 242, '#f6ecd2'); g.fillStyle = '#2a1c12'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 26px serif';
    for (let k = 0; k < 24; k++) { const a = ((k + 1) / 24) * Math.PI * 2 + Math.PI; g.save(); g.translate(c + Math.sin(a) * 222, c - Math.cos(a) * 222); g.rotate(a); g.fillText(chiffres[k % 12], 0, 0); g.restore(); }
    O(c, c, 200, '#1c3468'); O(c, c + 40, 150, '#2f5aa0'); g.beginPath(); g.arc(c, c, 200, 0.25, Math.PI - 0.25); g.fillStyle = '#15233f'; g.fill();
    for (let k = 0; k < 70; k++) O(c + (rnd() - 0.5) * 300, c + 20 + rnd() * 150, 1.6, '#ffe9a0');
    cercle(c, c, 200, '#d9a937', 5); cercle(c, c, 118, '#d9a937', 3); cercle(c, c + 34, 122, '#d9a937', 14);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283; O(c + Math.sin(a) * 122, c + 34 - Math.cos(a) * 122, 6, '#6d2a22'); }
  });
  dans('calen', (w) => {
    const c = w / 2; R(0, 0, w, w, '#6d2a22'); O(c, c, 250, '#d9a937'); O(c, c, 243, '#f6ecd2');
    g.strokeStyle = '#7a5a30'; g.lineWidth = 1; for (let k = 0; k < 366; k += 3) { const a = (k / 366) * 6.283; g.beginPath(); g.moveTo(c + Math.sin(a) * 200, c - Math.cos(a) * 200); g.lineTo(c + Math.sin(a) * (k % 15 ? 216 : 240), c - Math.cos(a) * (k % 15 ? 216 : 240)); g.stroke(); }
    g.fillStyle = '#7c1f18'; g.font = 'bold 19px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'].forEach((m, k) => { const a = ((k + 0.5) / 12) * 6.283; g.save(); g.translate(c + Math.sin(a) * 180, c - Math.cos(a) * 180); g.rotate(a); g.fillText(m, 0, 0); g.restore(); });
    for (const r of [200, 160, 104]) cercle(c, c, r, '#b98a2c', 3);
    for (let k = 0; k < 19; k++) { const a = (k / 19) * 6.283; O(c + Math.sin(a) * 132, c - Math.cos(a) * 132, 11, k % 2 ? '#1c3468' : '#b3182a'); }
    O(c, c, 60, '#1c3468'); O(c, c, 24, '#f2c230');
  });
  dans('corps', (w, h) => {
    R(0, 0, w, h, '#7a2e24'); for (let x = 0; x < w; x += 128) { R(x + 6, 10, 116, h - 20, '#5e2019'); g.strokeStyle = '#d9a937'; g.lineWidth = 4; g.strokeRect(x + 16, 22, 96, h - 44); O(x + 64, h / 2, 26, '#d9a937'); O(x + 64, h / 2, 19, '#1c3468'); O(x + 64, h / 2, 6, '#ffe9a0'); }
    R(0, 0, w, 12, '#d9a937'); R(0, h - 12, w, 12, '#d9a937');
  });
  dans('etage', (w, h) => {
    R(0, 0, w, h, '#1c3468'); R(0, 0, w, 16, '#d9a937'); R(0, h - 16, w, 16, '#d9a937');
    g.fillStyle = '#d9a937'; g.beginPath(); g.moveTo(34, h - 30); g.lineTo(34, 200); g.arc(w / 2, 200, w / 2 - 34, Math.PI, 0); g.lineTo(w - 34, h - 30); g.fill();
    g.fillStyle = '#0e1830'; g.beginPath(); g.moveTo(48, h - 30); g.lineTo(48, 200); g.arc(w / 2, 200, w / 2 - 48, Math.PI, 0); g.lineTo(w - 48, h - 30); g.fill();
    for (let k = 0; k < 26; k++) O(52 + rnd() * (w - 104), 130 + rnd() * 330, 2.4, '#ffe9a0');
  });
  dans('retable', (w, h) => {
    R(0, 0, w, h, '#8f6414'); R(12, 12, w - 24, h - 24, '#d9a937');
    for (let k = 0; k < 3; k++) { R(26 + k * 156, 40, 148, h - 80, k === 1 ? '#7c1f2c' : '#1c3468'); gens(100 + k * 156, h - 56, k === 1 ? 380 : 330, ['#f7e9c8', '#1d3fa8', '#d8283a'][k], ['#2fae66', '#f7e9c8', '#7a3fa8'][k]); }
  });
  dans('orgue', (w, h) => {
    R(0, 0, w, h, '#3c2415'); for (let k = 0; k < 5; k++) { const x = 14 + k * 98, H = k % 2 ? 300 : 430; R(x, h - H - 50, 90, H, '#241409'); for (let t = 0; t < 7; t++) { const hh = H - Math.abs(t - 3) * 34, gr = g.createLinearGradient(x + 4 + t * 12, 0, x + 15 + t * 12, 0); gr.addColorStop(0, '#6d7178'); gr.addColorStop(0.4, '#eef0f2'); gr.addColorStop(1, '#5a5e66'); g.fillStyle = gr; g.fillRect(x + 4 + t * 12, h - hh - 50, 11, hh); R(x + 7 + t * 12, h - 84, 5, 12, '#15110c'); } R(x - 2, h - H - 62, 94, 12, '#d9a937'); }
    R(0, h - 50, w, 50, '#4e301c'); R(0, h - 50, w, 6, '#d9a937');
  });
  dans('porte', (w, h) => { R(0, 0, w, h, '#4a3020'); for (let x = 0; x < w; x += 32) R(x, 0, 2.5, h, '#2a1a10'); for (let y = 40; y < h; y += 90) { R(0, y, w, 16, '#26221f'); for (let x = 12; x < w; x += 26) O(x, y + 8, 4, '#514a44'); } });
  dans('bois', (w, h) => { R(0, 0, w, h, '#6a4528'); for (let k = 0; k < 90; k++) { g.globalAlpha = 0.25; R(0, rnd() * h, w, 1 + rnd() * 2, rnd() < 0.5 ? '#3b2413' : '#8c6340'); } g.globalAlpha = 1; });
  dans('or', (w, h) => { const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, '#a87818'); l.addColorStop(0.5, '#ffe08a'); l.addColorStop(1, '#a87818'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
  dans('tapis', (w, h) => { R(0, 0, w, h, '#7d1722'); R(8, 0, 5, h, '#d9a937'); R(w - 13, 0, 5, h, '#d9a937'); for (let y = 16; y < h; y += 32) O(w / 2, y, 7, '#a83240'); });
  dans('marbre', (w, h) => { R(0, 0, w, h, '#e9e4da'); g.strokeStyle = '#a9a294'; for (let k = 0; k < 12; k++) { g.globalAlpha = 0.35; let x = rnd() * w, y = 0; g.beginPath(); g.moveTo(x, y); while (y < h) { x += (rnd() - 0.45) * 24; y += 12; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; });
  dans('blanc', (w, h) => R(0, 0, w, h, '#ffffff'));
  dans('fonce', (w, h) => R(0, 0, w, h, '#15110d'));
  void cadre;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// pierre de Lyon : assises de 40 cm sur 3,2 m, claire (la couleur vient des sommets)
function pierre() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'), rnd = makeRand(1180);
  for (let r = 0; r < 8; r++) {
    let x = -rnd() * 70;
    while (x < 512) { const w = 74 + rnd() * 70, v = 206 + rnd() * 40; g.fillStyle = `rgb(${v | 0},${(v * 0.965) | 0},${(v * (0.88 + rnd() * 0.05)) | 0})`; g.fillRect(x, r * 64, w, 64); g.fillStyle = 'rgba(70,58,42,.34)'; g.fillRect(x, r * 64, 2, 64); x += w; }
    g.fillStyle = 'rgba(70,58,42,.36)'; g.fillRect(0, r * 64, 512, 2);
  }
  for (let i = 0; i < 1500; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(60,48,30,.10)' : 'rgba(255,250,235,.14)'; g.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// profil d'un arc brisé : demi-largeur w, flèche h → hauteur en x, et x en fonction de la hauteur
const ogive = (w, h) => {
  const r = (h * h + w * w) / (2 * w);
  return { y: (x) => { const d = Math.min(w, Math.abs(x)) + r - w; return Math.sqrt(Math.max(0, r * r - d * d)); }, x: (y) => Math.max(0, w - r + Math.sqrt(Math.max(0, r * r - y * y))) };
};

const PIERRE = [0.62, 0.53, 0.40], NERV = [0.76, 0.66, 0.51], SOL = [0.44, 0.39, 0.33];

function construire(basis) {
  const sac = () => ({ p: [], t: [], c: [] });
  const A = sac(), B = sac(), T = sac(); // pierre, atlas, taches de lumière
  // LUMIÈRE CUITE : clarté venue des fenêtres hautes, pieds de murs et bas-côtés plus sombres
  const lum = (u, y, v, k = 1) => {
    const av = Math.abs(v), nef = av < VN + 0.3 || (u > -0.2 && u < 8.6);
    let l = nef ? 0.6 + 0.3 * Math.min(1, Math.max(0, y) / 20) : 0.5 + 0.12 * Math.min(1, y / 8) + 0.12 * Math.min(1, Math.max(0, av - 11) / 6);
    if (y > S3) l -= 0.16 * ((y - S3) / H3);
    if (y < 1.6) l *= 0.82 + 0.18 * (Math.max(0, y) / 1.6);
    if (u < UT) l *= 0.8;
    if (u > UA - 6) l += 0.08;
    return Math.min(1, l * k);
  };
  const pt = (s, [u, y, v], [a, b], col, k) => { const l = lum(u, y, v, k); s.p.push(u, y + F, v); s.t.push(a, b); s.c.push(col[0] * l, col[1] * l, col[2] * l); };
  const tri = (s, P, Q, col, k = 1) => { for (const i of [0, 1, 2]) pt(s, P[i], Q[i], col, k); };
  const quad = (s, P, Q, col, k) => { tri(s, [P[0], P[1], P[2]], [Q[0], Q[1], Q[2]], col, k); tri(s, [P[0], P[2], P[3]], [Q[0], Q[2], Q[3]], col, k); };
  const M = 1 / 3.2;
  // quad de pierre : UV en mètres le long du mur dominant
  const pq = (P, col = PIERRE, k = 1) => {
    const h = Math.max(...P.map((q) => q[1])) - Math.min(...P.map((q) => q[1])), du = Math.abs(P[0][0] - P[1][0]) + Math.abs(P[0][0] - P[2][0]), dv = Math.abs(P[0][2] - P[1][2]) + Math.abs(P[0][2] - P[2][2]);
    quad(A, P, P.map(([u, y, v]) => (h < 0.02 ? [u * M, v * M] : [(du >= dv ? u : v) * M, y * M])), col, k);
  };
  const uvc = (c, a, b) => { const [x, y, w, h] = C[c]; return [(x + 2 + a * (w - 4)) / 2048, 1 - (y + 2 + (1 - b) * (h - 4)) / 2048]; };
  const pan = (c, P, k = 1.4, col = [1, 1, 1], s = B) => quad(s, P, [uvc(c, 0, 0), uvc(c, 1, 0), uvc(c, 1, 1), uvc(c, 0, 1)], col, k);
  // pavé [u0,u1] × [y0,y1] × [v0,v1] : pierre (c = null) ou case de l'atlas
  const pave = (u0, u1, y0, y1, v0, v1, c = null, col = PIERRE, k = 1) => {
    const f = [
      [[[u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0]], 0.88], [[[u1, y0, v1], [u1, y0, v0], [u1, y1, v0], [u1, y1, v1]], 0.88],
      [[[u1, y0, v0], [u0, y0, v0], [u0, y1, v0], [u1, y1, v0]], 0.78], [[[u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1]], 0.94], [[[u0, y1, v0], [u0, y1, v1], [u1, y1, v1], [u1, y1, v0]], 1.08],
    ];
    for (const [P, q] of f) (c ? pan(c, P, q * k * 1.4, [1, 1, 1]) : pq(P, col, q * k));
  };
  const cyl = (u, v, r0, r1, y0, y1, n, col = PIERRE, c = null, k = 1) => {
    const m = Math.max(1, Math.round((y1 - y0) / 5));
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const ya = y0 + ((y1 - y0) * j) / m, yb = y0 + ((y1 - y0) * (j + 1)) / m, ra = r0 + ((r1 - r0) * j) / m, rb = r0 + ((r1 - r0) * (j + 1)) / m;
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, q = 0.86 + 0.16 * Math.cos((a + b) / 2 - 0.8);
      const P = [[u + Math.cos(a) * ra, ya, v + Math.sin(a) * ra], [u + Math.cos(b) * ra, ya, v + Math.sin(b) * ra], [u + Math.cos(b) * rb, yb, v + Math.sin(b) * rb], [u + Math.cos(a) * rb, yb, v + Math.sin(a) * rb]];
      if (c) pan(c, P, q * k * 1.4); else quad(A, P, [[a * r0 * M, ya * M], [b * r0 * M, ya * M], [b * r0 * M, yb * M], [a * r0 * M, yb * M]], col, q * k);
    }
  };
  // nervure à section triangulaire le long d'une suite de points
  const nervure = (pts, l, d, col = NERV, k = 1.06) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const cote = (j) => { const q = pts[Math.max(0, j - 1)], r = pts[Math.min(pts.length - 1, j + 1)]; const x = r[0] - q[0], z = r[2] - q[2], n = Math.hypot(x, z) || 1; return [-z / n, x / n]; };
      const [ax, az] = cote(i), [bx, bz] = cote(i + 1), D = (q) => [q[0], q[1] - d, q[2]];
      for (const s of [-1, 1]) quad(A, [[a[0] + ax * l * s, a[1], a[2] + az * l * s], [b[0] + bx * l * s, b[1], b[2] + bz * l * s], D(b), D(a)], [[0, 0], [0.3, 0], [0.3, 0.1], [0, 0.1]], col, k * (s > 0 ? 1 : 0.84));
    }
  };
  // cordon mural (le long de u) : trois faces, vers l'intérieur de la nef
  const cordon = (u0, u1, y, v, s, h = 0.28, e = 0.22) => { const w = v - s * e; for (let u = u0; u < u1 - 0.01; u += 4.2) { const z = Math.min(u1, u + 4.2); pq([[u, y, w], [z, y, w], [z, y + h, w], [u, y + h, w]], NERV, 1.05); pq([[u, y, v], [z, y, v], [z, y, w], [u, y, w]], NERV, 0.62); pq([[u, y + h, v], [z, y + h, v], [z, y + h, w], [u, y + h, w]], NERV, 1.12); } };
  // mur dans le plan v = cst (ou u = cst si `perp`), entre bas(x) et haut(x)
  const mur = (a, b, c, bas, haut, { n = 12, perp = false, col = PIERRE, k = 1, pas = 4 } = {}) => {
    for (let i = 0; i < n; i++) {
      // colonnes plus serrées aux naissances de l'arc, où il est raide
      const X = (q) => (n < 6 ? a + ((b - a) * q) / n : (a + b) / 2 - ((b - a) / 2) * Math.cos((q / n) * Math.PI)), x0 = X(i), x1 = X(i + 1), e = 1e-4;
      const l0 = bas(x0 + e), l1 = bas(x1 - e), h0 = haut(x0 + e) + 0.12, h1 = haut(x1 - e) + 0.12, // (dépasse derrière la voûte : pas de jour)
        m = Math.max(1, Math.round((Math.max(h0, h1) - Math.min(l0, l1)) / pas));
      const P = (x, y) => (perp ? [c, y, x] : [x, y, c]);
      for (let j = 0; j < m; j++) { const f = j / m, g = (j + 1) / m; pq([P(x0, l0 + (h0 - l0) * f), P(x1, l1 + (h1 - l1) * f), P(x1, l1 + (h1 - l1) * g), P(x0, l0 + (h0 - l0) * g)], col, k); }
    }
  };
  // baie en arc brisé posée sur un mur, encadrée d'une nervure saillante
  const baie = (c, x, y, w, h, plan, dir, { perp = false, k = 1.7, cadre = 0.24 } = {}) => {
    const o = ogive(w / 2, w * 0.95), hs = h - w * 0.95, N = 7, pts = [[-w / 2, 0]];
    for (let i = 0; i <= N; i++) { const q = -w / 2 + (w * i) / N; pts.push([q, hs + o.y(q)]); }
    pts.push([w / 2, 0]);
    const d = plan + dir * 0.06, P = ([a, b]) => (perp ? [d, y + b, x + a] : [x + a, y + b, d]), Q = ([a, b]) => uvc(c, a / w + 0.5, Math.min(1, b / h));
    for (let i = 1; i + 1 < pts.length; i++) tri(B, [P([0, h * 0.4]), P(pts[i]), P(pts[i + 1])], [Q([0, h * 0.4]), Q(pts[i]), Q(pts[i + 1])], [1, 1, 1], k);
    tri(B, [P([0, h * 0.4]), P(pts[pts.length - 1]), P(pts[0])], [Q([0, h * 0.4]), Q(pts[pts.length - 1]), Q(pts[0])], [1, 1, 1], k);
    tri(B, [P([0, h * 0.4]), P(pts[0]), P(pts[1])], [Q([0, h * 0.4]), Q(pts[0]), Q(pts[1])], [1, 1, 1], k);
    // ébrasement : bord extérieur sur le mur, bord intérieur contre le verre, en saillie
    const S = (q, r, e) => { const a = q[0] * (1 + (2 * r) / w), b = q[1] + (q[1] > 0 ? r : -r * 0.6); return perp ? [plan + dir * e, y + b, x + a] : [x + a, y + b, plan + dir * e]; };
    for (let i = 0; i + 1 < pts.length; i++) { pq([S(pts[i], 0, 0.08), S(pts[i + 1], 0, 0.08), S(pts[i + 1], cadre * 0.6, 0.3), S(pts[i], cadre * 0.6, 0.3)], NERV, 0.8); pq([S(pts[i], cadre * 0.6, 0.3), S(pts[i + 1], cadre * 0.6, 0.3), S(pts[i + 1], cadre * 1.4, 0.02), S(pts[i], cadre * 1.4, 0.02)], NERV, 1.08); }
  };
  const disque = (c, u, y, v, r, perp, dir, k = 1.7, n = 24, ap = 1) => {
    const P = (a, q = r) => (perp ? [u, y + Math.cos(a) * q * ap, v - dir * Math.sin(a) * q] : [u + dir * Math.sin(a) * q, y + Math.cos(a) * q * ap, v]);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; tri(B, [P(0, 0), P(a), P(b)], [uvc(c, 0.5, 0.5), uvc(c, 0.5 + Math.sin(a) / 2, 0.5 + Math.cos(a) / 2), uvc(c, 0.5 + Math.sin(b) / 2, 0.5 + Math.cos(b) / 2)], [1, 1, 1], k); }
  };
  const anneau = (u, y, v, r, l, perp, sail, ap = 1, n = 24) => {
    const P = (a, q, e) => (perp ? [u + e, y + Math.cos(a) * q * ap, v + Math.sin(a) * q] : [u + Math.sin(a) * q, y + Math.cos(a) * q * ap, v + e]);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; pq([P(a, r, 0.02 * sail), P(b, r, 0.02 * sail), P(b, r + l * 0.5, sail * 0.3), P(a, r + l * 0.5, sail * 0.3)], NERV, 0.8); pq([P(a, r + l * 0.5, sail * 0.3), P(b, r + l * 0.5, sail * 0.3), P(b, r + l, 0), P(a, r + l, 0)], NERV, 1.05); }
  };
  // VOÛTE D'OGIVES sur un rectangle : quatre voûtains tendus entre les nervures
  const voute = (u0, u1, v0, v1, S, H, { nl = 10, gros = 0.2 } = {}) => {
    const a = (u1 - u0) / 2, b = (v1 - v0) / 2, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, oa = ogive(a, H), ob = ogive(b, H), L = [];
    for (let j = 0; j <= nl; j++) { const h = H * Math.sin((j / nl) * Math.PI / 2); L.push([h, oa.x(h), ob.x(h)]); }
    L[nl][1] = L[nl][2] = 0;
    for (let j = 0; j < nl; j++) {
      const [h0, x0, z0] = L[j], [h1, x1, z1] = L[j + 1];
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const q = 0.96 - (s < 0 ? 0.05 : 0);
        pq([[cu + s * x0, S + h0, cv + t * b], [cu + s * x0, S + h0, cv + t * z0], [cu + s * x1, S + h1, cv + t * z1], [cu + s * x1, S + h1, cv + t * b]], PIERRE, q);
        pq([[cu + s * a, S + h0, cv + t * z0], [cu + s * x0, S + h0, cv + t * z0], [cu + s * x1, S + h1, cv + t * z1], [cu + s * a, S + h1, cv + t * z1]], PIERRE, q * 0.93);
      }
    }
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) nervure(L.map(([h, x, z]) => [cu + s * x, S + h, cv + t * z]), gros, gros * 1.7);
    cyl(cu, cv, gros * 2.4, gros * 1.6, S + H - gros * 2.2, S + H, 10, NERV); // clé
  };
  const arcV = (u, v0, v1, S, H, l, d) => { const b = (v1 - v0) / 2, o = ogive(b, H), c = (v0 + v1) / 2, P = []; for (let i = 0; i <= 16; i++) { const x = -b + (2 * b * i) / 16; P.push([u, S + o.y(x), c + x]); } nervure(P, l, d); };
  const arcU = (u0, u1, v, S, H, l, d) => { const a = (u1 - u0) / 2, o = ogive(a, H), P = []; for (let i = 0; i <= 12; i++) { const x = -a + (2 * a * i) / 12; P.push([(u0 + u1) / 2 + x, S + o.y(x), v]); } nervure(P, l, d); };

  // ---------------------------------------------------------------- dallage
  const dalle = (u0, u1, v0, v1, y, pas = 2.1) => { const nu = Math.max(1, Math.round((u1 - u0) / pas)), nv = Math.max(1, Math.round((v1 - v0) / pas)); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = u0 + ((u1 - u0) * i) / nu, b = u0 + ((u1 - u0) * (i + 1)) / nu, c = v0 + ((v1 - v0) * j) / nv, d = v0 + ((v1 - v0) * (j + 1)) / nv; pq([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], SOL, (i + j) % 2 ? 1.12 : 0.98); } };
  dalle(-42.6, UW, -PORTE.demi, PORTE.demi, 0); dalle(UW, UT, -VNAR, VNAR, 0); dalle(UT, UA, -VE, VE, 0);
  pave(17.4, UA, 0, MARCHE, -7.6, 7.6, null, SOL, 1.1); pave(17, 17.4, 0, MARCHE / 2, -7.6, 7.6, null, SOL, 1.15);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI, b = ((i + 1) / 8) * Math.PI; tri(A, [[UA, MARCHE, 0], [UA + Math.sin(a) * 7.9, MARCHE, Math.cos(a) * 7.9], [UA + Math.sin(b) * 7.9, MARCHE, Math.cos(b) * 7.9]], [[0, 0], [1, 0], [1, 1]], SOL, 1.1); }
  pan('tapis', [[17.6, MARCHE + 0.012, 0.9], [17.6, MARCHE + 0.012, -0.9], [27, MARCHE + 0.012, -0.9], [27, MARCHE + 0.012, 0.9]], 1.3);

  // ---------------------------------------------------------------- narthex, revers de façade
  const oN = ogive(VNAR, H3);
  const trou = (x) => (Math.abs(x) < PORTE.demi ? PORTE.h : 0);
  for (const [a, b] of [[-VNAR, -PORTE.demi], [-PORTE.demi, PORTE.demi], [PORTE.demi, VNAR]]) mur(a, b, UW, trou, (x) => S3 + oN.y(x), { n: 6, perp: true });
  for (const s of [-1, 1]) { mur(UW, UT, s * VNAR, () => 0, () => S3, { n: 2 }); pq([[-42.6, 0, s * PORTE.demi], [UW, 0, s * PORTE.demi], [UW, PORTE.h, s * PORTE.demi], [-42.6, PORTE.h, s * PORTE.demi]], PIERRE, 0.7); }
  pq([[-42.6, PORTE.h, -PORTE.demi], [-42.6, PORTE.h, PORTE.demi], [UW, PORTE.h, PORTE.demi], [UW, PORTE.h, -PORTE.demi]], PIERRE, 0.55);
  for (let i = 0; i < 12; i++) { const a = -VNAR + (2 * VNAR * i) / 12, b = -VNAR + (2 * VNAR * (i + 1)) / 12; pq([[UW, S3 + oN.y(a), a], [UW, S3 + oN.y(b), b], [UT, S3 + oN.y(b), b], [UT, S3 + oN.y(a), a]], PIERRE, 0.9); }
  // vantaux ouverts, rose occidentale, tribune d'orgue
  for (const s of [-1, 1]) pan('porte', [[UW + 0.05, 0.03, s * 2.0], [UW + 1.85, 0.03, s * 2.35], [UW + 1.85, PORTE.h - 0.1, s * 2.35], [UW + 0.05, PORTE.h - 0.1, s * 2.0]], 1.5);
  disque('rose0', UW + 0.1, 21.5, 0, 3.96, true, 1, 1.9, 28, 0.9); anneau(UW, 21.5, 0, 3.96, 0.7, true, 1, 0.9, 28);
  pave(UW, UT + 0.4, 8.6, 9.2, -VNAR, VNAR, null, NERV, 0.95); pq([[UW, 8.6, -VNAR], [UW, 8.6, VNAR], [UT + 0.4, 8.6, VNAR], [UT + 0.4, 8.6, -VNAR]], PIERRE, 0.6);
  for (let i = 0; i <= 16; i++) cyl(UT + 0.15, -6.4 + i * 0.8, 0.09, 0.09, 9.2, 10.1, 5, NERV);
  pave(UT, UT + 0.3, 10.1, 10.28, -VNAR, VNAR, null, NERV);
  pave(UW + 0.4, UW + 2.2, 9.2, 10.4, -4.2, 4.2, 'bois');
  for (const s of [-1, 1]) pan('orgue', [[UW + 1.7, 10.4, s < 0 ? -6.5 : 2.6], [UW + 1.7, 10.4, s < 0 ? -2.6 : 6.5], [UW + 1.7, 18, s < 0 ? -2.6 : 6.5], [UW + 1.7, 18, s < 0 ? -6.5 : 2.6]], 1.4);
  // mur diaphragme entre narthex et nef, fond ouest des bas-côtés
  const o3 = ogive(VN, H3);
  for (const s of [-1, 1]) { mur(s * VN, s * VP, UT, () => 0, () => 12, { n: 1, perp: true }); mur(s * VNAR, s * VN, UT, () => 0, (x) => S3 + o3.y(x), { n: 2, perp: true }); mur(s * VP, s * VE, UT + 0.02, () => 0, (x) => S2 + ogive((VE - VP) / 2, H2).y(x - s * (VP + VE) / 2), { n: 8, perp: true, k: 0.95 }); pan('retable', [[UT + 0.4, 1.4, s < 0 ? -15 : 11.8], [UT + 0.4, 1.4, s < 0 ? -11.8 : 15], [UT + 0.4, 4.6, s < 0 ? -11.8 : 15], [UT + 0.4, 4.6, s < 0 ? -15 : 11.8]], 1.35); pave(UT + 0.1, UT + 1.3, 0, 1.1, s * 13.4 - 1.5, s * 13.4 + 1.5, 'marbre'); }
  for (let i = 0; i < 12; i++) { const a = -VN + (2 * VN * i) / 12, b = -VN + (2 * VN * (i + 1)) / 12, q = (x) => S3 + (Math.abs(x) < VNAR ? oN.y(x) : 0); pq([[UT, q(a), a], [UT, q(b), b], [UT, S3 + o3.y(b), b], [UT, S3 + o3.y(a), a]], PIERRE, 0.9); }

  // ---------------------------------------------------------------- nef et bas-côtés
  const feux = [];
  for (let i = 0; i < 8; i++) {
    const u0 = BU[i], u1 = BU[i + 1], um = (u0 + u1) / 2, a = (u1 - u0) / 2, choeur = i === 7, transept = i === TR;
    const oh = ogive(a, H3), demi = Math.max(0.8, a - 1), oc = ogive(demi, Math.max(H1, demi)), ob = ogive(a, H2);
    voute(u0, u1, -VN, VN, S3, H3);
    arcV(u0, -VN, VN, S3, H3, 0.42, 0.42);
    for (const s of [-1, 1]) {
      const v = s * VN, w = s * VP, e = s * VE;
      if (transept) { // bras du transept : haut comme la nef, une rose au fond
        voute(u0, u1, Math.min(v, e), Math.max(v, e), S3, H3);
        arcU(u0, u1, v, S3, H3, 0.42, 0.42);
        mur(u0, u1, e, () => 0, (x) => S3 + oh.y(x - um));
        for (const uu of [u0, u1]) mur(Math.min(v, e), Math.max(v, e), uu, (x) => (Math.abs(x) > VP ? S2 + ogive((VE - VP) / 2, H2).y(Math.abs(x) - (VP + VE) / 2) : 0), (x) => S3 + ogive((VE - VN) / 2, H3).y(Math.abs(x) - (VN + VE) / 2), { n: 14, perp: true });
        disque(s < 0 ? 'rose1' : 'rose0', um, 20.4, e - s * 0.08, 3.1, false, -s, 1.9); anneau(um, 20.4, e, 3.1, 0.6, false, -s);
        for (const d of [-2.35, 0, 2.35]) if (s > 0 || d) baie(s > 0 ? 'bas' + ((d > 0) + 1) : 'bas0', um + d, 11.2, 1.5, 5, e, -s);
        cordon(u0, u1, 10.2, e, s); cordon(u0, u1, 16.6, e, s);
        if (s > 0) { pave(um - 2.2, um + 2.2, 0, 1.15, 15.6, 16.9, 'marbre'); pan('retable', [[um - 2, 1.4, 17], [um + 2, 1.4, 17], [um + 2, 5.4, 17], [um - 2, 5.4, 17]], 1.35); }
        continue;
      }
      if (choeur) { mur(u0, u1, v, () => 0, (x) => S3 + oh.y(x - um), { n: 6 }); baie('haut0', um, 13.6, 2.2, 7, v, -s); } else {
        const bas = (x) => { const d = Math.abs(x - um); return d < demi ? S1 + oc.y(x - um) : S1; };
        for (const [p, q, n] of [[u0, um - demi, 1], [um - demi, um + demi, 12], [um + demi, u1, 1]]) mur(p, q, v, bas, () => 12, { n });
        for (const [p, q, n] of [[u0, um - demi, 2], [um - demi, um + demi, 12], [um + demi, u1, 2]]) mur(p, q, w, bas, (x) => Math.max(bas(x) + 0.05, S2 + ob.y(x - um)), { n, k: 0.9 });
        for (let q = 0; q < 12; q++) { const x0 = um - demi * Math.cos((q / 12) * Math.PI), x1 = um - demi * Math.cos(((q + 1) / 12) * Math.PI); pq([[x0, S1 + oc.y(x0 - um), v], [x1, S1 + oc.y(x1 - um), v], [x1, S1 + oc.y(x1 - um), w], [x0, S1 + oc.y(x0 - um), w]], NERV, 0.74); }
        arcU(um - demi, um + demi, v - s * 0.02, S1, Math.max(H1, demi), 0.2, 0.2); arcU(um - demi, um + demi, s * 9, S1, Math.max(H1, demi), 0.26, 0.3);
        // triforium : galerie sombre derrière des colonnettes et leurs petits arcs
        const nt = Math.round((2 * a - 1.4) / 1.4), t0 = um - (nt * 1.4) / 2;
        mur(u0, u1, v, () => 12, () => 12.4, { n: 1 }); mur(u0, u1, v, () => 15.8, (x) => S3 + oh.y(x - um), { n: 12 });
        for (const [p, q] of [[u0, t0], [t0 + nt * 1.4, u1]]) mur(p, q, v, () => 12.4, () => 15.8, { n: 1 });
        pq([[t0, 12.4, w], [t0 + nt * 1.4, 12.4, w], [t0 + nt * 1.4, 15.8, w], [t0, 15.8, w]], PIERRE, 0.3);
        pq([[t0, 12.4, v], [t0 + nt * 1.4, 12.4, v], [t0 + nt * 1.4, 12.4, w], [t0, 12.4, w]], PIERRE, 0.5);
        const ot = ogive(0.58, 0.95);
        for (let q = 0; q < nt; q++) { const c = t0 + 0.7 + q * 1.4; mur(c - 0.7, c + 0.7, v, (x) => (Math.abs(x - c) < 0.58 ? 14.3 + ot.y(x - c) : 14.3), () => 15.8, { n: 8, k: 1.03 }); }
        for (let q = 0; q <= nt; q++) { cyl(t0 + q * 1.4, s * (VN + 0.12), 0.1, 0.1, 12.4, 14.1, 6, NERV); pave(t0 + q * 1.4 - 0.17, t0 + q * 1.4 + 0.17, 14.1, 14.3, s > 0 ? v - 0.05 : v - 0.3, s > 0 ? v + 0.3 : v + 0.05, null, NERV); }
        cordon(u0, u1, 11.9, v, s); cordon(u0, u1, 15.9, v, s);
        // fenêtres hautes : deux lancettes et un oculus
        for (const d of [-1, 1]) baie('haut' + ((i + (d > 0)) % 2), um + d * Math.min(1.35, a * 0.36), 16.9, 1.7, 5.4, v, -s);
        if (a > 3.5) { disque('rose' + (i % 2), um, 23.9, v - s * 0.07, 0.95, false, -s, 1.9, 14); anneau(um, 23.9, v, 0.95, 0.3, false, -s, 1, 14); }
      }
      // bas-côté : voûte, mur extérieur, verrière
      voute(u0, u1, Math.min(w, e), Math.max(w, e), S2, H2, { nl: 7, gros: 0.14 });
      arcV(u0, Math.min(w, e), Math.max(w, e), S2, H2, 0.28, 0.3);
      mur(u0, u1, e, () => 0, (x) => S2 + ob.y(x - um), { n: 10 });
      baie('bas' + ((i + (s > 0 ? 2 : 0)) % 4), um, 3.6, Math.min(3, a * 0.9), Math.min(3, a * 0.9) > 2.5 ? 7.8 : 6.4, e, -s);
      cordon(u0, u1, 2.7, e, s, 0.22, 0.16);
      if (choeur) mur(Math.min(w, e), Math.max(w, e), UA - 0.05, () => 0, (x) => S2 + ogive((VE - VP) / 2, H2).y(Math.abs(x) - (VP + VE) / 2), { n: 8, perp: true });
    }
  }
  // piles : gros fût, quatre colonnettes, base et chapiteau ; faisceaux jusqu'aux voûtes
  for (let i = 0; i < BU.length; i++) for (const s of [-1, 1]) {
    const u = BU[i], fin = i === 0 || i === BU.length - 1;
    if (!fin) {
      cyl(u, s * 9, 1.25, 1.12, 0, 0.55, 8, NERV, null, 0.95); cyl(u, s * 9, 0.78, 0.78, 0.55, 6.35, 12);
      for (const [du, dv] of [[0.8, 0], [-0.8, 0], [0, 0.8]]) cyl(u + du, s * 9 + s * dv, 0.2, 0.2, 0.55, 6.35, 6, NERV);
      cyl(u, s * 9, 0.92, 1.28, 6.35, 6.85, 12, NERV, null, 1.05); pave(u - 1.05, u + 1.05, 6.85, S1 + 0.02, s * 9 - 0.72, s * 9 + 0.72, null, NERV);
    }
    for (const [d, r] of [[0, 0.27], [-0.42, 0.15], [0.42, 0.15]]) { cyl(u + d, s * (VN - 0.12), r, r, fin ? 0 : 0.55, S3 - 0.5, 8, NERV); cyl(u + d, s * (VN - 0.12), r, r * 1.7, S3 - 0.5, S3, 8, NERV, null, 1.05); }
    cyl(u, s * (VE - 0.05), 0.26, 0.26, 0, S2 - 0.4, 8, NERV); cyl(u, s * (VE - 0.05), 0.26, 0.46, S2 - 0.4, S2, 8, NERV);
  }
  arcV(UA, -VN, VN, S3, H3, 0.42, 0.42);

  // ---------------------------------------------------------------- abside à quatre pans, deux étages de vitraux
  const co = [0, 1, 2, 3, 4].map((i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]), oa = ogive(RA, H3), NL = 9, hj = (j) => H3 * Math.sin((j / NL) * Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const [ax, az] = co[i], [bx, bz] = co[i + 1], P = (f, y, k = 1) => [UA + (ax + (bx - ax) * f) * RA * k, y, (az + (bz - az) * f) * RA * k];
    for (let j = 0; j < 6; j++) for (let q = 0; q < 3; q++) pq([P(q / 3, (S3 * j) / 6), P((q + 1) / 3, (S3 * j) / 6), P((q + 1) / 3, (S3 * (j + 1)) / 6), P(q / 3, (S3 * (j + 1)) / 6)], PIERRE, 1.02);
    for (let j = 0; j < NL; j++) { const r0 = oa.x(hj(j)) / RA, r1 = j === NL - 1 ? 0 : oa.x(hj(j + 1)) / RA; pq([P(0, S3 + hj(j), r0), P(1, S3 + hj(j), r0), P(1, S3 + hj(j + 1), r1), P(0, S3 + hj(j + 1), r1)], PIERRE, 0.94); }
    const nx = -(ax + bx) / 2, nz = -(az + bz) / 2, nn = Math.hypot(nx, nz), larg = Math.hypot(bx - ax, bz - az) * RA;
    const lame = (c, f, y, w, h) => { // lancette dans un pan en biais
      const o = ogive(w / 2, w * 0.95), hs = h - w * 0.95, E = (d, b, e) => { const q = P(f + d / larg, y + b); return [q[0] + (nx / nn) * e, q[1], q[2] + (nz / nn) * e]; }, pts = [[-w / 2, 0]];
      for (let q = 0; q <= 7; q++) { const x = -w / 2 + (w * q) / 7; pts.push([x, hs + o.y(x)]); } pts.push([w / 2, 0]);
      const m = [0, h * 0.4], U = ([d, b]) => uvc(c, d / w + 0.5, b / h);
      for (let q = 0; q < pts.length; q++) { const A0 = pts[q], B0 = pts[(q + 1) % pts.length]; tri(B, [E(...m, 0.1), E(...A0, 0.1), E(...B0, 0.1)], [U(m), U(A0), U(B0)], [1, 1, 1], 1.85); if (q < pts.length - 1) { const G = ([d, b], k) => [d * (1 + k / w), b + (b > 0 ? k / 2 : 0)]; pq([E(...A0, 0.1), E(...B0, 0.1), E(...G(B0, 0.35), 0.34), E(...G(A0, 0.35), 0.34)], NERV, 0.85); pq([E(...G(A0, 0.35), 0.34), E(...G(B0, 0.35), 0.34), E(...G(B0, 0.8), 0.02), E(...G(A0, 0.8), 0.02)], NERV, 1.08); } }
    };
    lame('abs' + (i % 2), 0.5, 2.9, 2.5, 8.8); for (const f of [0.3, 0.7]) lame('haut' + ((i + (f > 0.5)) % 2), f, 13.6, 1.5, 5.4);
    for (const y of [2.2, 12.4]) pq([P(0, y, 0.97), P(1, y, 0.97), P(1, y + 0.3, 0.97), P(0, y + 0.3, 0.97)], NERV, 1.05);
  }
  for (const [x, z] of co) { cyl(UA + x * (RA - 0.12), z * (RA - 0.12), 0.24, 0.24, 0, S3, 8, NERV); nervure([...Array(NL + 1)].map((_, j) => { const r = j === NL ? 0 : oa.x(hj(j)); return [UA + x * r, S3 + hj(j), z * r]; }), 0.2, 0.34); }

  // ---------------------------------------------------------------- mobilier
  for (const [u0, u1] of [[20, 25.4]]) for (const s of [-1, 1]) { // stalles
    pave(u0, u1, MARCHE, MARCHE + 0.5, s * 5.6, s * 7.4, 'bois'); pave(u0, u1, MARCHE, MARCHE + 2.6, s * 7.2, s * 7.5, 'bois');
    for (let u = u0; u <= u1 + 0.01; u += 0.9) pave(u - 0.05, u + 0.05, MARCHE + 0.5, MARCHE + 1.2, s * 5.8, s * 7.2, 'bois', PIERRE, 0.8);
  }
  pave(28, 30, MARCHE, MARCHE + 0.15, -3, 3, 'marbre'); pave(28.4, 29.6, MARCHE + 0.15, MARCHE + 1.15, -1.6, 1.6, 'marbre'); pave(28.3, 29.7, MARCHE + 1.15, MARCHE + 1.25, -1.75, 1.75, 'marbre', PIERRE, 1.15);
  pave(36.6, 37, MARCHE, MARCHE + 1.6, -0.6, 0.6, 'bois'); // cathèdre
  pave(28.94, 29.06, MARCHE + 1.25, MARCHE + 2.5, -0.06, 0.06, 'or'); pave(28.95, 29.05, MARCHE + 2.05, MARCHE + 2.17, -0.38, 0.38, 'or');
  for (const [u, v] of BANCS) for (const s of [-1, 1]) { const a = Math.min(s * v[0], s * v[1]), b = Math.max(s * v[0], s * v[1]); pave(u, u + 0.42, 0.42, 0.48, a, b, 'bois'); pave(u - 0.06, u, 0.42, 0.95, a, b, 'bois', PIERRE, 0.85); for (const z of [a, b - 0.08]) pave(u, u + 0.42, 0, 0.42, z, z + 0.08, 'bois', PIERRE, 0.7); }
  // cierges : autel, deux brûloirs, couronnes de lumière de la nef
  for (const s of [-1, 1]) for (const d of [0.7, 1.15]) { cyl(29, s * d, 0.035, 0.035, MARCHE + 1.25, MARCHE + 1.75, 5, [1, 1, 1], 'blanc'); feux.push([29, MARCHE + 1.83 + F, s * d]); }
  for (const [u, v] of [[14.6, 11.6], [-21, -15.6]]) { pave(u - 0.9, u + 0.9, 0.75, 0.85, v - 0.3, v + 0.3, 'fonce'); for (const q of [-0.8, 0.8]) cyl(u + q, v, 0.04, 0.04, 0, 0.75, 5, [1, 1, 1], 'fonce'); for (let q = 0; q < 14; q++) { const x = u - 0.78 + q * 0.12, z = v + ((q % 3) - 1) * 0.18, h = 0.12 + ((q * 7) % 5) * 0.03; cyl(x, z, 0.025, 0.025, 0.85, 0.85 + h, 4, [1, 1, 1], 'blanc'); feux.push([x, 0.92 + h + F, z]); } }
  for (const u of [-21, -12.6, -4.2, 12.6]) { const y = 6.2, n = 12; for (let q = 0; q < n; q++) { const a = (q / n) * 6.2832, b = ((q + 1) / n) * 6.2832, P = (t, yy) => [u + Math.cos(t) * 1.3, yy, Math.sin(t) * 1.3]; pan('or', [P(a, y), P(b, y), P(b, y + 0.2), P(a, y + 0.2)], 1.2); feux.push([u + Math.cos(a) * 1.3, y + 0.42 + F, Math.sin(a) * 1.3]); } pave(u - 0.02, u + 0.02, y + 0.2, S3 + H3 - 0.4, -0.02, 0.02, 'fonce'); }

  // ---------------------------------------------------------------- horloge astronomique (9,35 m)
  const { u: hu, v: hv } = HORLOGE, dv = hv + 1.15; // face tournée vers la nef
  pave(hu - 1.35, hu + 1.35, 0, 0.35, hv - 1.35, hv + 1.35, null, NERV);
  pave(hu - 1.1, hu + 1.1, 0.35, 5.2, hv - 1.1, hv + 1.1, 'corps');
  for (const y of [0.35, 2.75, 5.2]) pave(hu - 1.25, hu + 1.25, y, y + 0.16, hv - 1.25, hv + 1.25, 'or', PIERRE, 0.95);
  disque('calen', hu, 1.68, dv, 0.98, false, 1, 1.5, 28); disque('astro', hu, 4.05, dv, 1.02, false, 1, 1.5, 28);
  pave(hu - 0.85, hu + 0.85, 5.36, 6.7, hv - 0.85, hv + 0.85, 'etage'); pave(hu - 1.0, hu + 1.0, 6.7, 6.82, hv - 1.0, hv + 1.0, 'or');
  for (let q = 0; q < 8; q++) { const a = ((q - 0.5) * Math.PI) / 4, b = ((q + 0.5) * Math.PI) / 4, P = (t, y, r) => [hu + Math.sin(t) * r, y, hv + Math.cos(t) * r]; pan('etage', [P(a, 6.82, 0.72), P(b, 6.82, 0.72), P(b, 7.9, 0.72), P(a, 7.9, 0.72)]); }
  cyl(hu, hv, 0.95, 0.95, 7.86, 7.96, 16, PIERRE, 'or'); cyl(hu, hv, 0.95, 0.5, 7.96, 7.97, 16, PIERRE, 'or');
  for (let j = 0; j < 5; j++) { const r = (k) => 0.62 * Math.cos((k / 5) * 1.45), y = (k) => 8.05 + 0.72 * Math.sin((k / 5) * 1.45); cyl(hu, hv, r(j), r(j + 1), y(j), y(j + 1), 12, PIERRE, 'or', 0.92); }
  cyl(hu, hv, 0.62, 0.62, 7.96, 8.05, 12, PIERRE, 'or');
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { cyl(hu + x * 1.02, hv + z * 1.02, 0.09, 0.09, 5.36, 5.9, 6, PIERRE, 'or'); cyl(hu + x * 1.02, hv + z * 1.02, 0.12, 0.0, 5.9, 6.2, 6, PIERRE, 'or'); }
  for (const s of [-1, 1]) pave(hu + s * 1.75 - 0.03, hu + s * 1.75 + 0.03, 0, 1, hv + 2.2 - 0.03, hv + 2.2 + 0.03, 'or'); pave(hu - 1.75, hu + 1.75, 0.92, 0.97, hv + 2.18, hv + 2.22, 'tapis');

  // taches colorées des vitraux du midi, couchées sur le dallage
  BU.slice(0, 7).forEach((u, i) => { const m = (u + BU[i + 1]) / 2; for (const [c, z0, z1, l] of [['bas' + ((i + 2) % 4), 15.6, 11, 1.4], ['haut' + (i % 2), 5.6, -1.4, 1.9]]) { const y = 0.03, q = [[m - l / 2, y, z0], [m + l / 2, y, z0], [m + l / 2 - 1.4, y, z1], [m - l / 2 - 1.4, y, z1]]; pan(c, q, 1.6, [1, 1, 1], T); } });

  const geo = (s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); return g.applyMatrix4(basis); };
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(feux.flat(), 3));
  return { pierre: geo(A), decor: geo(B), taches: geo(T), feux: fg.applyMatrix4(basis), triangles: (A.p.length + B.p.length) / 9 };
}

const MARCHE = 0.36;
const HORLOGE = { u: 4.2, v: -14.4 };
const BANCS = [];
for (let u = -28.5; u < 15.5; u += 1.55) if (u < -1.6 || u > 9.6) BANCS.push([u, [1.5, 6.9]]);

// --- Automates : figurines en couleurs de sommets, une par pièce mobile -----------------
function automates(mat) {
  const G = new THREE.Group(), pose = (parts) => {
    const P = [], K = [];
    for (const [g, c, x = 0, y = 0, z = 0] of parts) { const n = g.toNonIndexed().translate(x, y, z), col = new THREE.Color(c), N = n.attributes.normal.array; P.push(...n.attributes.position.array); for (let i = 0; i < N.length; i += 3) { const l = 0.8 + 0.25 * N[i + 1] + 0.15 * N[i + 2]; K.push(col.r * l, col.g * l, col.b * l); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    const m = new THREE.Mesh(g, mat); G.add(m); return m;
  };
  const cone = (r, h, t = 0.02) => new THREE.CylinderGeometry(t, r, h, 8), boule = (r) => new THREE.SphereGeometry(r, 8, 6), bloc = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const ange = (robe) => [[cone(0.13, 0.42, 0.05), robe, 0, 0.21], [boule(0.075), '#f0cda8', 0, 0.5], [bloc(0.42, 0.26, 0.03), '#f7e6b0', 0, 0.36, -0.09], [boule(0.08), '#c98a2a', 0, 0.53, -0.02]];
  const o = {
    coq: pose([[boule(0.15).scale(0.75, 0.9, 1.25), '#d9a937', 0, 0.16], [boule(0.075), '#ffe08a', 0, 0.38, 0.16], [cone(0.03, 0.1), '#b3182a', 0, 0.48, 0.15], [cone(0.02, 0.08), '#6d2a22', 0, 0.38, 0.25], [bloc(0.03, 0.3, 0.2), '#a87818', 0, 0.32, -0.2], [cone(0.08, 0.1, 0.05), '#d9a937', 0, -0.02]]),
    ailes: pose([[bloc(0.02, 0.16, 0.22), '#ffe08a', 0.13, 0.02], [bloc(0.02, 0.16, 0.22), '#ffe08a', -0.13, 0.02]]),
    angeG: pose([...ange('#f7e9c8'), [bloc(0.06, 0.05, 0.2), '#f7e9c8', 0.1, 0.34, 0.1]]),
    sablier: pose([[cone(0.05, 0.09, 0.012), '#ffe9a0', 0, -0.045], [cone(0.012, 0.09, 0.05), '#ffe9a0', 0, 0.045], [bloc(0.12, 0.02, 0.12), '#6d2a22', 0, 0.1], [bloc(0.12, 0.02, 0.12), '#6d2a22', 0, -0.1]]),
    angeD: pose(ange('#d8e4f4')),
    baton: pose([[bloc(0.05, 0.05, 0.2), '#d8e4f4', 0, 0, 0.1], [bloc(0.015, 0.2, 0.015), '#ffe9a0', 0, 0.1, 0.2]]),
    garde: pose([[cone(0.1, 0.34, 0.07), '#b3182a', 0, 0.17], [boule(0.06), '#f0cda8', 0, 0.4], [cone(0.07, 0.1), '#1c3468', 0, 0.5], [bloc(0.015, 0.7, 0.015), '#d9a937', 0.13, 0.35]]),
    gabriel: pose(ange('#ffffff')),
    marie: pose([[cone(0.14, 0.36, 0.06), '#1d3fa8', 0, 0.18], [boule(0.07), '#f0cda8', 0, 0.43], [boule(0.085), '#f7f3ea', 0, 0.45, -0.025]]),
    colombe: pose([[boule(0.05).scale(0.8, 0.8, 1.4), '#ffffff'], [bloc(0.24, 0.015, 0.08), '#ffffff', 0, 0.02]]),
    aiguille: pose([[bloc(0.035, 0.86, 0.02), '#d9a937', 0, 0.37], [boule(0.085).scale(1, 1, 0.3), '#ffdf70', 0, 0.62], [boule(0.06).scale(1, 1, 0.4), '#6d2a22']]),
    date: pose([[bloc(0.03, 0.88, 0.02), '#7c1f18', 0, 0.4], [boule(0.05).scale(1, 1, 0.4), '#d9a937']]),
  };
  return { G, o };
}

// hymne à saint Jean (Ut queant laxis, d'où viennent les noms des notes), en demi-tons
const HYMNE = [0, 2, 5, 2, 4, 2, 2, 2, 0, 2, 4, 4];
export const DUREE_JEU = 24;

/** Murs, sol, porte et décor de la cathédrale. k : Kit en mètres (sans échelle). */
export function buildInterieurSaintJean(ctx, k) {
  const [ox, oy, oz] = k.o, [ax, az] = k.a, basis = k.basis.clone();
  const local = (x, z) => [(x - ox) * ax + (z - oz) * az, (z - oz) * ax - (x - ox) * az];
  // --- murs : de vrais segments (les pavés droits d'un édifice en biais bouchent la porte)
  const seg = (u0, v0, u1, v1, y0, y1, o = {}) => {
    const n = Math.max(1, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 5));
    for (let i = 0; i < n; i++) {
      const [a, b] = k.world(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * i) / n), [c, d] = k.world(u0 + ((u1 - u0) * (i + 1)) / n, v0 + ((v1 - v0) * (i + 1)) / n);
      ctx.colliders.push({ minX: Math.min(a, c) - 0.2, maxX: Math.max(a, c) + 0.2, minZ: Math.min(b, d) - 0.2, maxZ: Math.max(b, d) + 0.2, seg: [a, b, c, d], minY: oy + y0, maxY: oy + y1, ...o });
    }
  };
  const plateau = (u0, u1, v0, v1, y, e = 0.8) => { const poly = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => k.world(a, b)), X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]); ctx.colliders.push({ minX: Math.min(...X), maxX: Math.max(...X), minZ: Math.min(...Z), maxZ: Math.max(...Z), poly, minY: oy + y - e, maxY: oy + y }); };
  const NEF = 30, BAS = 15.8, TOUR = 39.2;
  for (const s of [-1, 1]) {
    seg(-42, s * 2.1, -42, s * 15.2, -5, 32.5); seg(-42, s * 2.1, UW, s * 2.1, -5, 32.5); // façade, jambage
    seg(UW, s * 2.1, UW, s * VNAR, -5, 32.5); seg(UW, s * (VNAR + 0.2), UT, s * (VNAR + 0.2), -5, TOUR); seg(-42, s * 15.2, UT, s * 15.2, -5, TOUR); // tours
    seg(UT, s * (VNAR + 0.2), UT, s * (VN + 0.3), -5, TOUR); seg(UT - 0.15, s * VP, UT - 0.15, s * VE, -5, TOUR);
    seg(-37.6, s * 15.2, -37.6, s * 18.8, -5, BAS); seg(-37.6, s * 18.8, UA, s * 18.8, -5, BAS); seg(UT, s * (VE + 0.2), UA, s * (VE + 0.2), -5, BAS); // bas-côtés
    seg(UA + 0.2, s * (VN + 0.2), UA + 0.2, s * 18.8, -5, BAS); seg(UT, s * 8.8, 0, s * 8.8, BAS - 3.6, NEF); seg(8.4, s * 8.8, UA, s * 8.8, BAS - 3.6, NEF); seg(25.2, s * 8.9, UA, s * 8.9, -5, NEF); // nef haute
    for (const u of [0, 8.4]) seg(u, s * 9, u, s * 18, BAS - 1, 36); seg(0, s * 17.6, 8.4, s * 17.6, BAS - 1, 36); // tours du transept
    plateau(-37.6, UA, s * 8.8, s * 19, BAS); plateau(-42.4, UT, s * 7, s * 15.2, TOUR); plateau(-0.6, 9, s * 8.4, s * 17.8, 36.5);
    for (const u of BU.slice(1, 8)) { const [x, z] = k.world(u, s * 9); ctx.colliders.push({ minX: x - 0.85, maxX: x + 0.85, minZ: z - 0.85, maxZ: z + 0.85, minY: oy, maxY: oy + 14 }); }
    for (const [u, v] of BANCS) seg(u + 0.18, s * v[0], u + 0.18, s * v[1], 0, F + 0.48);
    seg(20, s * 6.5, 25.4, s * 6.5, 0, F + 2.4);
  }
  seg(-42, -2.1, -42, 2.1, F + PORTE.h, 32.5); seg(UW, -2.1, UW, 2.1, F + PORTE.h, 32.5);
  plateau(-42.4, UW + 0.6, -7, 7, 32.5, 1.2); plateau(-37, UA + 6, -9, 9, NEF); plateau(UW, UT + 0.4, -VNAR, VNAR, F + 9.2, 0.6);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI, b = ((i + 1) / 6) * Math.PI; seg(UA + Math.sin(a) * 15.4, Math.cos(a) * 15.4, UA + Math.sin(b) * 15.4, Math.cos(b) * 15.4, -5, BAS); seg(UA + Math.sin(a) * 8.4, Math.cos(a) * 8.4, UA + Math.sin(b) * 8.4, Math.cos(b) * 8.4, -5, NEF); }
  seg(29, -1.4, 29, 1.4, 0, F + MARCHE + 1.2); seg(HORLOGE.u - 0.9, HORLOGE.v, HORLOGE.u + 0.9, HORLOGE.v, 0, 9.3); seg(HORLOGE.u - 0.9, HORLOGE.v - 0.8, HORLOGE.u + 0.9, HORLOGE.v - 0.8, 0, 9.3); seg(HORLOGE.u - 0.9, HORLOGE.v + 0.8, HORLOGE.u + 0.9, HORLOGE.v + 0.8, 0, 9.3);
  seg(HORLOGE.u - 1.75, HORLOGE.v + 2.2, HORLOGE.u + 1.75, HORLOGE.v + 2.2, 0, 1.1);

  // --- sol : dallage du portail à l'abside, deux marches au chœur
  const emprise = (u, v) => (Math.abs(v) < PORTE.demi + 0.2 && u > -42.7 && u <= UW) || (u > UW && u < UT && Math.abs(v) < VNAR + 0.2) || (u >= UT && u < UA && Math.abs(v) < VE + 0.3) || (u >= UA && Math.hypot(u - UA, v) < RA + 0.2);
  const terrain = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    if (Math.abs(x - ox) < 50 && Math.abs(z - oz) < 50) { const [u, v] = local(x, z); if (emprise(u, v)) return oy + F + (u > 17 && Math.abs(v) < 7.6 ? (u > 17.4 ? MARCHE : MARCHE / 2) : 0); }
    return terrain(x, z);
  };
  const dedans = (x, z) => { const [u, v] = local(x, z); return u > -41.4 && emprise(u, v); };
  {
    const [x, z] = k.world(-41.6, 0);
    (ctx.refuges ??= []).push({ id: 'cathedrale', nom: 'la cathédrale Saint-Jean', x, y: oy + F, z, nx: -ax, nz: -az, w: PORTE.demi * 2, h: PORTE.h, dedans });
    (ctx.interieurs ??= []).push({ nom: 'cathedrale', dedans: (p) => !!grp && p.y > oy - 1 && p.y < oy + 29 && dedans(p.x, p.z), porte: [x, oy + F, z], nx: -ax, nz: -az, demi: PORTE.demi, h: PORTE.h });
  }

  // --- rendu : à la première approche
  const [cx, cz] = k.world(-2, 0);
  // de loin, l'intérieur n'est pas dessiné : un fond noir ferme la porte
  const fond = new THREE.Mesh(new THREE.PlaneGeometry(PORTE.demi * 2 + 0.4, PORTE.h + 0.4).rotateY(-Math.PI / 2).translate(-41, PORTE.h / 2 + F, 0).applyMatrix4(basis), new THREE.MeshBasicMaterial({ color: 0x100c08, side: THREE.DoubleSide }));
  fond.userData.noShadow = true; fond.name = 'Porte de Saint-Jean, fond';
  ctx.scene.add(fond);
  let audio = null; // chargé à la demande (les tests importent ce module sans navigateur)
  let grp = null, mats, matTache, matFeu, matAuto, auto, jeu = -1, fige = null, sonne = 0, note = 0, vuH = -1;
  // en trois images : géométrie, vitraux peints, assemblage (0,2 s d'un bloc sinon)
  let D = null, tex = null, ms = 0;
  const batir = () => {
    const t0 = performance.now(), fin = () => { ms += performance.now() - t0; };
    if (!audio) import('../audio.js').then((m) => { audio = m.audio; });
    if (!D) { D = construire(basis); return fin(); }
    if (!tex) { tex = peindre(detail.level === 'bas' ? 0.5 : 1); return fin(); }
    const base = { vertexColors: true, side: THREE.DoubleSide, fog: false };
    mats = [new THREE.MeshBasicMaterial({ ...base, map: pierre() }), new THREE.MeshBasicMaterial({ ...base, map: tex })];
    matTache = new THREE.MeshBasicMaterial({ ...base, map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    matFeu = new THREE.PointsMaterial({ map: lueur(), size: 0.55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    matAuto = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    grp = new THREE.Group(); grp.name = 'Nef de Saint-Jean'; grp.userData.noCull = true;
    grp.add(new THREE.Mesh(D.pierre, mats[0]), new THREE.Mesh(D.decor, mats[1]), new THREE.Mesh(D.taches, matTache), new THREE.Points(D.feux, matFeu));
    grp.children[2].renderOrder = 2; grp.children[3].renderOrder = 3;
    auto = automates(matAuto);
    auto.G.applyMatrix4(basis.clone().multiply(new THREE.Matrix4().makeTranslation(HORLOGE.u, F, HORLOGE.v)));
    grp.add(auto.G);
    grp.traverse((o) => { o.userData.noShadow = true; o.userData.noTile = true; });
    ctx.scene.add(grp);
    animer(-1);
    Object.assign(ctx.cathedrale, { triangles: Math.round(D.triangles), ms: Math.round(ms + performance.now() - t0), group: grp });
    D = null;
  };
  // pose des automates à l'instant t du jeu (-1 : au repos)
  const animer = (t) => {
    const o = auto.o, on = t >= 0, r = (a, b) => (on ? Math.max(0, Math.min(1, (t - a) / (b - a))) : 0), ici = (m, x, y, z, ry = 0) => { m.position.set(x, y, z); m.rotation.set(0, ry, 0); };
    const cri = on && t > 1.5 && t < 7.5 ? Math.max(0, Math.sin(((t - 1.5) % 2) * Math.PI)) : 0; // trois chants
    ici(o.coq, 0, 8.82, 0); o.coq.rotation.x = -cri * 0.3; ici(o.ailes, 0, 9.0, 0); o.ailes.scale.set(1 + cri * 0.9, 1 + Math.abs(Math.sin(t * 26)) * cri * 0.6, 1);
    ici(o.angeG, -0.62, 5.36, 0.98, 0.3); ici(o.sablier, -0.5, 5.74, 1.2); o.sablier.rotation.z = r(0.2, 1.4) * Math.PI;
    ici(o.angeD, 0.62, 5.36, 0.98, -0.3); ici(o.baton, 0.55, 5.72, 1.06); o.baton.rotation.set(on && t > 7.5 && t < 19 ? Math.sin(t * 7) * 0.55 - 0.2 : 0.25, on && t > 7.5 && t < 19 ? Math.cos(t * 3.5) * 0.4 : 0, 0);
    const g = r(8, 20) * Math.PI * 2; ici(o.garde, Math.sin(g + 0.5) * 0.84, 7.96, Math.cos(g + 0.5) * 0.84, g + 0.5 + Math.PI / 2);
    const po = r(9, 11) * (1 - r(19, 21)); ici(o.gabriel, -0.45 + po * 0.22, 6.82, 0.7 + po * 0.24, 0.9); ici(o.marie, 0.34, 6.82, 0.86, -0.7 + po * 0.5);
    ici(o.colombe, 0.3, 7.82 - r(12, 15) * (1 - r(18, 20)) * 0.42, 1.0); o.gabriel.visible = po > 0.02; o.colombe.visible = on && t > 11.5 && t < 20.5;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60; // cadran de 24 h, midi en haut
    ici(o.aiguille, 0, 4.05, 1.19); o.aiguille.rotation.z = -((h - 12) / 24) * Math.PI * 2;
    const j = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5; ici(o.date, 0, 1.68, 1.19); o.date.rotation.z = -(j / 366) * Math.PI * 2;
  };
  const lancer = () => { if (jeu >= 0) return; jeu = 0; sonne = 0; note = 0; };
  ctx.cathedrale = { local, world: (u, v) => k.world(u, v), sol: oy + F, dedans, lancer, horloge: k.world(HORLOGE.u, HORLOGE.v), figer: (t) => { fige = t; } /* (bancs) */ };
  const [hx, hz] = k.world(HORLOGE.u, HORLOGE.v + 3.2);
  ctx.interactables.push({ id: 'horloge', x: hx, z: hz, r: 3.4, y0: oy - 1, y1: oy + 4, label: "E — Écouter l'horloge astronomique",
    action: () => { lancer(); ctx.notify?.("🕰️ Attestée dès 1379, c'est l'une des plus vieilles horloges astronomiques d'Europe. Vandalisée en 2013, elle rejoue depuis 2024 : à midi, 14 h, 15 h et 16 h.", 9000); } });
  let avant = false;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const dist = Math.hypot(p.x - cx, p.z - cz), pres = dist < 130;
    if (!grp && pres) batir();
    fond.visible = !pres || !grp;
    if (grp) grp.visible = pres;
    if (!pres || !grp) return;
    const ici = p.y > oy - 1 && p.y < oy + 29 && dedans(p.x, p.z);
    ctx.sousCathedrale = ici; // (ni neige ni pluie : basilique.js le combine)
    if (ici !== avant) { avant = ici; state.sanctuary = false; if (ici) ctx.notify?.(ctx.survie?.actif?.() ? '⛪ Saint-Jean t’abrite — barricade le portail !' : '⛪ Cathédrale Saint-Jean — ici on ne tague pas et on ne tire pas, gone.'); }
    if (ici) state.sanctuary = !ctx.survie?.actif?.(); // un refuge les nuits d'invasion : on s'y défend
    const j = ctx.env?.daylight ?? 1, couvert = Math.min(1, ctx.env?.overcast ?? 0), r = 0.34 + 0.66 * j, v = 0.25 + 0.72 * j, b = 0.16 + 0.76 * j;
    for (const m of mats) m.color.setRGB(r, v, b);
    matAuto.color.setRGB(r, v, b);
    matTache.opacity = 0.3 * j * (1 - 0.8 * couvert);
    matFeu.size = 0.55 + 0.05 * Math.sin(performance.now() / 130);
    // l'heure qui sonne : 12, 14, 15 et 16 h, à l'heure de l'appareil
    const d = new Date(), hh = d.getHours();
    if (d.getMinutes() === 0 && [12, 14, 15, 16].includes(hh) && vuH !== hh) { vuH = hh; lancer(); }
    if (dist > 60 && jeu < 0) return;
    if (jeu >= 0) {
      jeu += dt;
      const vol = Math.max(0, 1 - Math.hypot(p.x - ctx.cathedrale.horloge[0], p.z - ctx.cathedrale.horloge[1]) / (ici ? 70 : 28));
      while (sonne < 3 && jeu > 1.5 + sonne * 2) { sonne++; if (vol > 0) audio?.coq?.(0.5 * vol); }
      while (note < HYMNE.length && jeu > 8 + note * 0.85) { if (vol > 0) audio?.cloche?.(0.32 * vol, 0, 2.4 * 2 ** (HYMNE[note] / 12)); note++; }
      if (jeu > DUREE_JEU) jeu = -1;
    }
    auto.G.visible = ici || dist < 60;
    if (auto.G.visible) animer(fige ?? jeu);
  });
}

function lueur() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, 'rgba(255,250,225,1)'); d.addColorStop(0.12, 'rgba(255,214,130,.8)'); d.addColorStop(0.4, 'rgba(255,160,60,.18)'); d.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
