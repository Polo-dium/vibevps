import * as THREE from 'three';

// Atlas peint du Bouchon des Gones (restoBouchon.js) : tout est dessiné ici, à
// graine fixe. Compositions inventées, aucun portrait, aucune marque.
const T = 1024;
const CASES = { // x, y, largeur, hauteur (px sur 1024)
  carreaux: [0, 0, 256, 256], lambris: [256, 0, 256, 256], enduit: [512, 0, 256, 256], plafond: [768, 0, 256, 256],
  pierre: [0, 256, 256, 256], panneau: [256, 256, 256, 256], volet: [512, 256, 256, 256], vichy: [768, 256, 256, 256],
  enseigne: [0, 512, 1024, 96],
  ardoise: [0, 608, 187, 256], cadre0: [192, 608, 124, 160], cadre1: [322, 608, 124, 160], cadre2: [452, 608, 124, 160],
  cadre3: [582, 608, 124, 160], cadre4: [712, 608, 124, 160], plaque: [842, 608, 160, 160],
  rideau: [192, 774, 128, 90], soupirail: [330, 774, 128, 70], cuisine: [470, 774, 190, 100], carte: [670, 774, 110, 160],
  vitre: [790, 774, 200, 200], blanc: [200, 880, 40, 40],
};
export const MARQUES = Object.fromEntries(Object.entries(CASES).map(([k, [x, y, w, h]]) => {
  const e = k === 'blanc' ? 12 : 1.5; // marge contre le débordement des niveaux de détail
  return [k, [(x + e) / T, 1 - (y + h - e) / T, (x + w - e) / T, 1 - (y + e) / T]];
}));
export const TITRE = 1024 / 96;

export function dessinerAtlas(taille) {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const g = c.getContext('2d');
  g.scale(taille / T, taille / T);
  let s = 5;
  const r = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; };
  const cadre = (nom, fn) => { const [x, y, w, h] = CASES[nom]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const plein = (col, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); };
  const grain = (n, w, h, cols, a, l) => { for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.fillStyle = cols[Math.floor(r() * cols.length)]; const k = l * (0.3 + r()); g.beginPath(); g.ellipse(r() * w, r() * h, k, k * (0.4 + r() * 0.6), r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; };
  const veines = (n, w, h, col, a) => { g.strokeStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.lineWidth = 0.6 + r() * 1.6; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 8 - 4, h / 3, x + r() * 8 - 4, (2 * h) / 3, x + r() * 6 - 3, h); g.stroke(); } g.globalAlpha = 1; };
  const texte = (t, x, y, font, col, max) => { g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.fillText(t, x, y, max); };

  plein('#fff', T, T);
  // CARREAUX DE CIMENT : 4 par case, étoile rouge et gris sur crème
  cadre('carreaux', (w, h) => {
    plein('#d9cbb0', w, h);
    for (let i = 0; i < 4; i++) {
      const q = w / 2; g.save(); g.translate((i % 2) * q, (i >> 1) * q);
      g.fillStyle = ['#d8caae', '#d2c3a6', '#dccfb5', '#d5c7ab'][i]; g.fillRect(0, 0, q, q);
      g.translate(q / 2, q / 2);
      for (let k = 0; k < 4; k++) {
        g.rotate(Math.PI / 2);
        g.fillStyle = '#8d3a34'; g.beginPath(); g.moveTo(0, 0); g.lineTo(q * 0.13, -q * 0.17); g.lineTo(0, -q * 0.4); g.lineTo(-q * 0.13, -q * 0.17); g.fill();
        g.fillStyle = '#56605f'; g.beginPath(); g.moveTo(q / 2, -q / 2); g.lineTo(q * 0.22, -q / 2); g.quadraticCurveTo(q * 0.25, -q * 0.25, q / 2, -q * 0.22); g.fill();
      }
      g.fillStyle = '#d9cbb0'; g.beginPath(); g.arc(0, 0, q * 0.055, 0, 7); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(70,58,44,0.55)'; g.lineWidth = 1.6; g.strokeRect((i % 2) * q, (i >> 1) * q, q, q);
    }
    grain(160, w, h, ['#6b5d49', '#f1e8d6'], 0.16, 9);
  });
  // LAMBRIS : plinthe, deux panneaux moulurés, cimaise
  cadre('lambris', (w, h) => {
    plein('#6d4527', w, h); veines(70, w, h, '#3b2212', 0.4); veines(30, w, h, '#a06c3e', 0.35);
    g.fillStyle = '#4b2d18'; g.fillRect(0, h - 26, w, 26); g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, 13); g.fillStyle = 'rgba(25,12,5,0.5)'; g.fillRect(0, 13, w, 4); g.fillRect(0, h - 29, w, 3);
    for (const x of [14, w / 2 + 7]) {
      const l = w / 2 - 21, y = 34, k = h - 78;
      g.lineWidth = 5; g.strokeStyle = 'rgba(28,14,6,0.65)'; g.strokeRect(x, y, l, k); g.strokeStyle = 'rgba(205,150,96,0.5)'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, l - 10, k - 10);
    }
  });
  cadre('enduit', (w, h) => { plein('#e2c68e', w, h); grain(240, w, h, ['#c9a566', '#f1deb2', '#b98f55'], 0.12, 26); });
  cadre('plafond', (w, h) => { plein('#d9c9a6', w, h); for (let i = 0; i < 6; i++) { g.fillStyle = ['#d6c5a1', '#dccdac', '#cfbd97'][i % 3]; g.fillRect((i * w) / 6, 0, w / 6, h); g.fillStyle = 'rgba(60,40,20,0.5)'; g.fillRect((i * w) / 6, 0, 1.6, h); } veines(40, w, h, '#8f7a55', 0.22); });
  cadre('pierre', (w, h) => {
    plein('#f0e9da', w, h);
    for (let j = 0; j < 3; j++) for (let i = -1; i < 3; i++) { const x = i * w / 2 + (j % 2) * w / 4, y = (j * h) / 3; g.fillStyle = ['#f4eedf', '#e9e0cd', '#efe6d3', '#e4dac5'][(i * 3 + j * 5 + 9) % 4]; g.fillRect(x + 2, y + 2, w / 2 - 4, h / 3 - 4); g.fillStyle = 'rgba(80,66,44,0.35)'; g.fillRect(x, y, 2, h / 3); g.fillRect(x, y, w / 2, 2); }
    grain(200, w, h, ['#a99a7c', '#fffaf0'], 0.22, 7);
  });
  // PANNEAU de devanture : blanc, teinté par la couleur de sommet
  cadre('panneau', (w, h) => { plein('#eee', w, h); veines(30, w, h, '#aaa', 0.25); for (const [y, k] of [[14, 0.52], [h * 0.6, 0.34]]) { g.lineWidth = 7; g.strokeStyle = '#8d8d8d'; g.strokeRect(20, y + 4, w - 40, h * k); g.lineWidth = 3; g.strokeStyle = '#fff'; g.strokeRect(27, y + 11, w - 54, h * k - 14); } });
  cadre('volet', (w, h) => { plein('#e6e6e6', w, h); for (let y = 16; y < h - 16; y += 11) { g.fillStyle = '#9a9a9a'; g.fillRect(20, y, w - 40, 4); g.fillStyle = '#fff'; g.fillRect(20, y + 4, w - 40, 2); } g.strokeStyle = '#8a8a8a'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6); g.strokeRect(17, 13, w - 34, h - 26); });
  cadre('vichy', (w, h) => { plein('#f3ecdf', w, h); g.fillStyle = 'rgba(176,34,44,0.62)'; const n = 8, q = w / n / 2; for (let i = 0; i < n; i++) { g.fillRect(i * 2 * q, 0, q, h); g.fillRect(0, i * 2 * q, w, q); } });
  cadre('enseigne', (w, h) => {
    plein('#641a26', w, h);
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowOffsetY = 3; g.shadowBlur = 3;
    texte('✦  LE BOUCHON DES GONES  ✦', w / 2, h * 0.74, '700 64px Georgia, "Times New Roman", serif', '#e8c268', w - 30);
    g.shadowColor = 'transparent';
  });
  cadre('ardoise', (w, h) => {
    plein('#20261f', w, h); grain(60, w, h, ['#5a625a'], 0.25, 24);
    texte('Le menu du gone', w / 2, 30, 'italic 700 20px Georgia, serif', '#f3efdf');
    g.fillStyle = '#d9c98c'; g.fillRect(34, 40, w - 68, 1.5);
    ['Salade lyonnaise', 'Quenelle de brochet', 'Tablier de sapeur', 'Andouillette', 'Cervelle de canut', 'Tarte aux pralines'].forEach((t, i) => texte(t, w / 2, 68 + i * 26, '16px Georgia, serif', i % 2 ? '#e9dfc0' : '#f6f2e6', w - 16));
    texte('Le pot : 46 cl', w / 2, h - 18, 'italic 15px Georgia, serif', '#e2a6a0');
  });
  // CADRES : cinq petites images sépia
  const fond = (w, h, a, b) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, a); d.addColorStop(1, b); g.fillStyle = d; g.fillRect(0, 0, w, h); };
  const marge = (w, h) => { g.strokeStyle = '#f0e7d0'; g.lineWidth = 16; g.strokeRect(0, 0, w, h); };
  cadre('cadre0', (w, h) => { // la colline et le fleuve
    fond(w, h, '#e9d6ab', '#c49a64'); g.fillStyle = '#7d5a3a'; g.beginPath(); g.moveTo(0, h * 0.6); g.quadraticCurveTo(w * 0.4, h * 0.32, w, h * 0.56); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#50371f'; for (const x of [0.4, 0.5]) g.fillRect(w * x, h * 0.3, 5, 28); g.fillRect(w * 0.38, h * 0.38, 26, 18);
    g.fillStyle = '#d9bd8b'; g.fillRect(0, h * 0.72, w, h); g.strokeStyle = '#50371f'; g.lineWidth = 4; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(18 + i * 30, h * 0.78, 13, Math.PI, 0); g.stroke(); } marge(w, h);
  });
  cadre('cadre1', (w, h) => { // la marionnette au bâton
    fond(w, h, '#8f3a34', '#5d1f22'); g.fillStyle = '#2c1a12'; g.beginPath(); g.moveTo(w * 0.25, h); g.lineTo(w * 0.4, h * 0.5); g.lineTo(w * 0.62, h * 0.5); g.lineTo(w * 0.78, h); g.fill();
    g.fillStyle = '#e6bf92'; g.beginPath(); g.ellipse(w * 0.51, h * 0.4, 16, 19, 0, 0, 7); g.fill(); g.fillStyle = '#17100c'; g.beginPath(); g.ellipse(w * 0.51, h * 0.29, 21, 8, 0, 0, 7); g.fill(); g.fillRect(w * 0.42, h * 0.2, 22, 14);
    g.fillRect(w * 0.45, h * 0.38, 3, 4); g.fillRect(w * 0.56, h * 0.38, 3, 4); g.strokeStyle = '#17100c'; g.lineWidth = 2; g.beginPath(); g.arc(w * 0.51, h * 0.42, 7, 0.4, 2.7); g.stroke();
    g.strokeStyle = '#c89a55'; g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.72, h * 0.3); g.lineTo(w * 0.8, h * 0.85); g.stroke(); marge(w, h);
  });
  cadre('cadre2', (w, h) => { fond(w, h, '#f0dfb6', '#dfc48c'); texte('MÂCHON', w / 2, 40, '700 22px Georgia, serif', '#7a1f2a', w - 30); texte('dès 9 h', w / 2, 60, 'italic 16px Georgia, serif', '#4a2c19'); g.fillStyle = '#6a1a24'; g.beginPath(); g.moveTo(w * 0.36, 140); g.lineTo(w * 0.38, 96); g.lineTo(w * 0.45, 76); g.lineTo(w * 0.55, 76); g.lineTo(w * 0.62, 96); g.lineTo(w * 0.64, 140); g.fill(); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(w * 0.41, 98, 4, 34); marge(w, h); });
  cadre('cadre3', (w, h) => { // la photo de famille
    fond(w, h, '#cdb68a', '#a3855a'); for (const [x, y, k] of [[0.3, 0.45, 1], [0.52, 0.4, 1.1], [0.73, 0.46, 1], [0.42, 0.62, 0.75], [0.63, 0.63, 0.75]]) { g.fillStyle = '#4b3520'; g.beginPath(); g.ellipse(w * x, h * y + 38 * k, 15 * k, 30 * k, 0, 0, 7); g.fill(); g.fillStyle = '#dcbf95'; g.beginPath(); g.arc(w * x, h * y, 9 * k, 0, 7); g.fill(); } marge(w, h);
  });
  cadre('cadre4', (w, h) => { fond(w, h, '#2b4663', '#8fb0c4'); g.fillStyle = '#d9c08a'; g.fillRect(0, h * 0.72, w, h); g.fillStyle = '#38402f'; g.beginPath(); g.moveTo(w * 0.14, h * 0.72); g.quadraticCurveTo(w * 0.5, h * 0.86, w * 0.88, h * 0.7); g.lineTo(w * 0.84, h * 0.62); g.lineTo(w * 0.16, h * 0.62); g.fill(); texte('RHÔNE', w / 2, 38, '700 22px Georgia, serif', '#f3e6c4'); texte('& SAÔNE', w / 2, 58, '700 18px Georgia, serif', '#f3e6c4'); marge(w, h); });
  cadre('plaque', (w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#641a26'; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 3, 0, 7); g.fill(); g.strokeStyle = '#e0b85e'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 10, 0, 7); g.stroke();
    g.fillStyle = '#f0e3c4'; g.beginPath(); g.moveTo(60, 116); g.lineTo(62, 78); g.lineTo(72, 58); g.lineTo(72, 36); g.lineTo(88, 36); g.lineTo(88, 58); g.lineTo(98, 78); g.lineTo(100, 116); g.fill(); g.fillStyle = '#a8283a'; g.fillRect(65, 80, 30, 30);
    texte('BOUCHON', w / 2, 137, '700 17px Georgia, serif', '#e8c268');
  });
  cadre('rideau', (w, h) => { plein('#e9e2d2', w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(120,105,80,0.28)'; g.fillRect(x, 6, 3, h); } g.fillStyle = '#b0222c'; for (let x = 3; x < w; x += 12) for (const y of [20, 32]) g.fillRect(x, y, 6, 6); g.fillStyle = '#c9a24e'; g.fillRect(0, 0, w, 5); });
  cadre('soupirail', (w, h) => { plein('#d6cbb3', w, h); g.fillStyle = '#17150f'; g.fillRect(8, 8, w - 16, h - 16); g.fillStyle = '#5c5f61'; for (let x = 18; x < w - 12; x += 15) g.fillRect(x, 8, 5, h - 16); g.fillRect(8, h / 2 - 2, w - 16, 4); });
  cadre('cuisine', (w, h) => { fond(w, h, '#ffe2ac', '#e0a258'); g.fillStyle = '#8b8f92'; g.fillRect(0, 26, w, 4); for (const [x, k] of [[28, 13], [64, 10], [96, 14], [132, 11], [164, 9]]) { g.fillStyle = '#9b5a34'; g.beginPath(); g.arc(x, 30 + k + 6, k, 0, 7); g.fill(); g.fillStyle = '#5d3018'; g.fillRect(x - 1.5, 26, 3, 9); } g.fillStyle = '#7d8286'; g.fillRect(0, h - 22, w, 22); g.fillStyle = '#c9cdd0'; g.fillRect(24, h - 42, 34, 20); g.fillRect(110, h - 36, 46, 14); });
  cadre('carte', (w, h) => { plein('#2c1810', w, h); g.fillStyle = '#f5edda'; g.fillRect(8, 8, w - 16, h - 16); texte('La carte', w / 2, 32, 'italic 700 18px Georgia, serif', '#7a1f2a'); g.fillStyle = '#6d6253'; for (let i = 0; i < 9; i++) g.fillRect(20 + (i % 3) * 5, 44 + i * 11, w - 40 - (i % 3) * 10, 2.4); });
  cadre('vitre', (w, h) => { const d = g.createLinearGradient(0, 0, w, h); d.addColorStop(0, '#dcecf6'); d.addColorStop(0.4, '#8fa8b8'); d.addColorStop(0.5, '#c9dde8'); d.addColorStop(0.62, '#7e97a7'); d.addColorStop(1, '#5f7482'); g.fillStyle = d; g.fillRect(0, 0, w, h); });

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
