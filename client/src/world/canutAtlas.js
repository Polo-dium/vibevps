import * as THREE from 'three';

// Atlas peint de l'atelier de canut (canutAtelier.js, metier.js) : tout est dessiné
// ici, à graine fixe. Compositions inventées, aucun portrait, aucun faux document.
const T = 1024;
const CASES = { // x, y, largeur, hauteur (px sur 1024)
  plancher: [0, 0, 256, 256], enduit: [256, 0, 256, 256], solives: [512, 0, 256, 256], crepi: [768, 0, 256, 256],
  pierre: [0, 256, 256, 256], chene: [256, 256, 256, 256], vantail: [512, 256, 192, 256], crochets: [704, 256, 160, 160], carton: [704, 420, 160, 40], volet: [868, 256, 156, 256],
  enseigne: [0, 512, 1024, 80],
  carte0: [0, 596, 210, 210], carte1: [214, 596, 210, 210], cartel0: [428, 596, 190, 250], cartel1: [622, 596, 190, 250], cartel2: [816, 596, 190, 250],
  vitre: [0, 812, 128, 200], rideau: [132, 812, 100, 120], peigne: [240, 812, 180, 30], tarif: [240, 852, 180, 160], blanc: [440, 870, 60, 60],
};
export const MARQUES = Object.fromEntries(Object.entries(CASES).map(([k, [x, y, w, h]]) => {
  const e = k === 'blanc' ? 16 : 1.5; // marge contre le débordement des niveaux de détail
  return [k, [(x + e) / T, 1 - (y + h - e) / T, (x + w - e) / T, 1 - (y + e) / T]];
}));

export function dessinerAtlas(taille) {
  const c = document.createElement('canvas');
  c.width = c.height = taille;
  const g = c.getContext('2d');
  g.scale(taille / T, taille / T);
  let s = 1831;
  const r = () => { s = (Math.imul(s, 48271) >>> 0) % 2147483647; return s / 2147483647; };
  const cadre = (nom, fn) => { const [x, y, w, h] = CASES[nom]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const plein = (col, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); };
  const grain = (n, w, h, cols, a, l) => { for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.fillStyle = cols[Math.floor(r() * cols.length)]; const k = l * (0.3 + r()); g.beginPath(); g.ellipse(r() * w, r() * h, k, k * (0.4 + r() * 0.6), r() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; };
  const veines = (n, w, h, col, a, vert = true) => { g.strokeStyle = col; for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.lineWidth = 0.5 + r() * 1.6; const x = r() * (vert ? w : h), d = (r() - 0.5) * 10; g.beginPath(); if (vert) { g.moveTo(x, 0); g.bezierCurveTo(x + d, h * 0.3, x - d, h * 0.7, x + d * 0.5, h); } else { g.moveTo(0, x); g.bezierCurveTo(w * 0.3, x + d, w * 0.7, x - d, w, x + d * 0.5); } g.stroke(); } g.globalAlpha = 1; };
  const texte = (t, x, y, font, col, max) => { g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.fillText(t, x, y, max); };

  plein('#fff', T, T);
  cadre('plancher', (w, h) => { // larges lames de sapin usées, clous
    for (let i = 0; i < 4; i++) { const l = w / 4; g.save(); g.translate(i * l, 0); g.beginPath(); g.rect(0, 0, l, h); g.clip(); plein(['#8d6a47', '#977350', '#856140', '#91704c'][i], l, h); veines(26, l, h, '#4f351f', 0.5); veines(12, l, h, '#c79d6e', 0.35); g.fillStyle = 'rgba(35,20,10,0.75)'; g.fillRect(0, 0, 2, h); const y = [40, 170, 90, 220][i]; g.fillRect(0, y, l, 2); g.fillStyle = '#2c2420'; for (const a of [10, l - 10]) { g.beginPath(); g.arc(a, y - 7, 1.8, 0, 7); g.arc(a, y + 9, 1.8, 0, 7); g.fill(); } g.restore(); }
    grain(60, w, h, ['#3a2817', '#b99467'], 0.12, 16);
  });
  cadre('enduit', (w, h) => { plein('#ddd3bd', w, h); grain(260, w, h, ['#c7b898', '#f0e8d6', '#b9aa8a'], 0.16, 26); g.strokeStyle = 'rgba(120,100,72,0.35)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 30; y += r() * 26; g.lineTo(x, y); } g.stroke(); } });
  cadre('solives', (w, h) => { // plafond « à la française » vu d'en dessous, entre les solives
    plein('#b89467', w, h); for (let i = 0; i < 5; i++) { g.fillStyle = ['#b28d60', '#bd996c', '#ac875a', '#b79266', '#ae8a5e'][i]; g.fillRect(0, (i * h) / 5, w, h / 5); g.fillStyle = 'rgba(40,22,8,0.6)'; g.fillRect(0, (i * h) / 5, w, 2.5); } veines(50, w, h, '#5b3b1e', 0.35, false);
  });
  cadre('crepi', (w, h) => { plein('#eee6d6', w, h); grain(420, w, h, ['#d9cdb6', '#fbf6ea', '#cbbd9f'], 0.24, 12); });
  cadre('pierre', (w, h) => { plein('#efe7d6', w, h); for (let j = 0; j < 3; j++) for (let i = -1; i < 3; i++) { const x = (i * w) / 2 + ((j % 2) * w) / 4, y = (j * h) / 3; g.fillStyle = ['#f3ecdc', '#e7ddc8', '#eee4d0', '#e2d7c0'][(i + 1 + j * 2) % 4]; g.fillRect(x, y, w / 2, h / 3); g.strokeStyle = 'rgba(110,95,70,0.55)'; g.lineWidth = 2.5; g.strokeRect(x, y, w / 2, h / 3); } grain(200, w, h, ['#a99a7c', '#fffaf0'], 0.22, 7); });
  cadre('chene', (w, h) => { plein('#f0e6d6', w, h); veines(90, w, h, '#7d5f3e', 0.5); veines(30, w, h, '#ffffff', 0.4); grain(18, w, h, ['#6b4c2c'], 0.25, 7); });
  cadre('vantail', (w, h) => { plein('#ececec', w, h); veines(40, w, h, '#8c8c8c', 0.35); for (const [y, k] of [[12, 0.34], [h * 0.42, 0.52]]) { g.lineWidth = 6; g.strokeStyle = '#8b8b8b'; g.strokeRect(20, y, w - 40, h * k); g.lineWidth = 2; g.strokeStyle = '#fff'; g.strokeRect(27, y + 7, w - 54, h * k - 14); } });
  cadre('volet', (w, h) => { plein('#e6e6e6', w, h); g.fillStyle = '#9a9a9a'; for (let y = 16; y < h - 16; y += 10) { g.fillRect(16, y, w / 2 - 22, 3.5); g.fillRect(w / 2 + 6, y, w / 2 - 22, 3.5); } g.fillStyle = '#6f6f6f'; g.fillRect(w / 2 - 1.5, 0, 3, h); });
  cadre('crochets', (w, h) => { // la mécanique vue de face : rangs de crochets et d'aiguilles
    plein('#2c2520', w, h); for (let i = 0; i < 24; i++) { const x = 8 + i * 6.2; g.fillStyle = i % 2 ? '#b9a06a' : '#8a744a'; g.fillRect(x, 10, 2, h - 22); g.beginPath(); g.arc(x + 2.5, 11, 3, Math.PI, 0); g.lineWidth = 1.6; g.strokeStyle = '#d8bf86'; g.stroke(); }
    for (let j = 0; j < 8; j++) { g.fillStyle = j % 2 ? '#6f5a38' : '#4b3c26'; g.fillRect(0, 34 + j * 13, w, 4); }
    g.fillStyle = '#7d5a34'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 9, w, 9);
  });
  cadre('carton', (w, h) => { // carton de Jacquard : un trou, le fil se lève
    plein('#e2cfa2', w, h); grain(30, w, h, ['#b99f6c', '#f4e6c4'], 0.3, 8); g.fillStyle = '#1b140d';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 20; i++) if (r() < 0.46) { g.beginPath(); g.arc(20 + i * 6.3, 8 + j * 8, 2.1, 0, 7); g.fill(); }
    for (const x of [8, w - 8]) { g.beginPath(); g.arc(x, h / 2, 3.6, 0, 7); g.fill(); }
    g.strokeStyle = '#6b4c2c'; g.lineWidth = 2; for (const x of [13, w - 13]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  });
  cadre('enseigne', (w, h) => { plein('#2f4a3e', w, h); g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowOffsetY = 3; g.shadowBlur = 3; texte('SOIERIE  ·  JOANNÈS, MAÎTRE CANUT', w / 2, h * 0.73, '700 52px Georgia, "Times New Roman", serif', '#ecd79a', w - 30); g.shadowColor = 'transparent'; });
  // MISES EN CARTE : le dessin d'une soie, reporté point par point sur papier quadrillé
  for (const [k, cols] of [[0, ['#7c1f33', '#c79a3a', '#2f3f63']], [1, ['#1f5344', '#8dba96', '#d9ab4a']]]) cadre(`carte${k}`, (w, h) => {
    plein('#efe6cf', w, h); const n = 30, q = (w - 20) / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.abs(i - 14.5), y = Math.abs(j - 14.5), d = Math.hypot(x, y), a = Math.atan2(y, x);
      const m = k ? (x + y < 5 ? 2 : Math.abs(Math.sin(a * 3 + d * 0.42)) > 0.72 && d < 14 ? 1 : d < 14 && (i + j) % 5 === 0 ? 0 : -1) : (d < 3.4 ? 1 : d < 13.5 && Math.cos(a * 8) > 0.35 + d * 0.03 ? 0 : (i * 7 + j * 3) % 29 === 0 ? 2 : -1);
      if (m >= 0) { g.fillStyle = cols[m]; g.fillRect(10 + i * q, 10 + j * q, q, q); }
    }
    g.strokeStyle = 'rgba(120,60,60,0.3)'; g.lineWidth = 0.7; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(10 + i * q, 10); g.lineTo(10 + i * q, h - 10); g.moveTo(10, 10 + i * q); g.lineTo(w - 10, 10 + i * q); g.stroke(); }
    g.strokeStyle = 'rgba(120,60,60,0.65)'; for (let i = 0; i <= n; i += 10) { g.beginPath(); g.moveTo(10 + i * q, 10); g.lineTo(10 + i * q, h - 10); g.moveTo(10, 10 + i * q); g.lineTo(w - 10, 10 + i * q); g.stroke(); }
  });
  // CARTELS d'aujourd'hui (l'atelier se visite) : faits vérifiés, docs/CANUTS.md
  const cartel = (nom, titre, lignes) => cadre(nom, (w, h) => {
    plein('#f3ecdc', w, h); g.strokeStyle = '#8a6b3c'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
    texte(titre, w / 2, 40, '700 21px Georgia, serif', '#7c1f33', w - 30); g.fillStyle = '#c79a3a'; g.fillRect(w / 2 - 34, 50, 68, 2);
    lignes.forEach((l, i) => texte(l, w / 2, 76 + i * 19, `${l.startsWith('«') ? 'italic ' : ''}15px Georgia, serif`, '#33291d', w - 24));
  });
  cartel('cartel0', 'LE MÉTIER', ['Bis : la pédale lève', 'la moitié des fils.', 'Tan : on repousse', 'le battant.', 'Claque : la navette', 'traverse et bute.', 'Pan : le battant', 'tasse la trame.']);
  cartel('cartel1', 'NOVEMBRE 1831', ['Des fabricants refusent', 'le tarif, le prix juste', 'du travail. Les canuts', 'prennent la ville.', '« Vivre en travaillant', 'ou mourir en', 'combattant »', 'Le tarif est annulé.']);
  cartel('cartel2', 'LES CARTONS', ['Vers 1804, Jacquard', 'fait lire le dessin', 'au métier : un trou,', 'le fil se lève.', 'Un seul tisseur suffit.', 'Babbage y pensera', 'pour sa machine', 'à calculer.']);
  cadre('vitre', (w, h) => { const d = g.createLinearGradient(0, 0, w, h); d.addColorStop(0, '#dcecf6'); d.addColorStop(0.4, '#8fa8b8'); d.addColorStop(0.5, '#c9dde8'); d.addColorStop(1, '#8aa2b2'); g.fillStyle = d; g.fillRect(0, 0, w, h); });
  cadre('rideau', (w, h) => { plein('#e9e2d2', w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(120,105,80,0.28)'; g.fillRect(x, 0, 3, h); } });
  cadre('peigne', (w, h) => { plein('#5b4a35', w, h); for (let x = 0; x < w; x += 3) { g.fillStyle = '#c9b98f'; g.fillRect(x, 5, 1.4, h - 10); } g.fillStyle = '#7d5a34'; g.fillRect(0, 0, w, 5); g.fillRect(0, h - 5, w, 5); });
  cadre('tarif', (w, h) => { // l'étagère : écheveaux de toutes les couleurs
    plein('#4a3422', w, h); const C = ['#7c1f33', '#c79a3a', '#1f4167', '#1f5344', '#e6dcc4', '#8a3f6b', '#d2703a', '#5f7fa8', '#8dba96', '#2b2b33'];
    for (let j = 0; j < 4; j++) { for (let i = 0; i < 9; i++) { const x = 4 + i * 19.4, y = 6 + j * 40; g.fillStyle = C[(i * 3 + j * 7) % 10]; g.beginPath(); g.roundRect(x, y, 17, 28, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1; for (let k = 3; k < 16; k += 3) { g.beginPath(); g.moveTo(x + k, y + 3); g.lineTo(x + k + 1, y + 25); g.stroke(); } g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 11, 17, 4); } g.fillStyle = '#7a5a3a'; g.fillRect(0, 35 + j * 40, w, 5); }
  });

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// FILS tendus, à trous (chaîne et arcades du métier) : traits fins verticaux
export function dessinerFils() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  for (let x = 1; x < 256; x += 4) { g.fillStyle = ['#efe6cf', '#dccfae', '#f7f0de'][(x >> 2) % 3]; g.fillRect(x, 0, 1.7, 64); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
