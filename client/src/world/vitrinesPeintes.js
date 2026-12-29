// LES DEVANTURES DE LYON (28/12/2026) : 24 commerces de plus dans l'atlas des vitrines (vitrines.js), pour les vrais
// commerces relevés (commerces.js). Noms de métier ou inventés, jamais une enseigne réelle ; le Wagdo est une parodie,
// avec son propre dessin. `g` : intérieur de la vitrine (W × H px, origine en haut). Graine fixe : `h(n)` ∈ [0 ; 1[.
export const DEVANTURES = [ // (rangs 8 à 31 de commerces.js RANGS, dans l'ordre)
  { nom: 'COSTUMES & CHEMISES', kind: 'homme', band: '#1d2a3a', ink: '#e6d9b8', awn: ['#1d2a3a', '#e6e0d2'], goods: ['#23304a', '#4a4a50', '#6b5a48', '#d9dfe6'] },
  { nom: 'CHAUSSEUR', kind: 'chaussures', band: '#4a2f22', ink: '#f0dcb4', awn: ['#6b4630', '#efe3cf'], goods: ['#5a3420', '#1f1c1c', '#a8693a', '#8a2f2f', '#e9e2d4'] },
  { nom: 'BIJOUTERIE', kind: 'bijoux', band: '#10231f', ink: '#e3c777', awn: ['#14332d', '#e9dfc4'], goods: ['#e3c777', '#d9dee4', '#b8433f', '#4c8f7a'] },
  { nom: 'OPTICIEN', kind: 'optique', band: '#e8edf0', ink: '#1c5f86', awn: ['#1c5f86', '#eef3f6'], goods: ['#1f1f22', '#8a4a24', '#2f6b8f', '#b83a4b', '#c9b27a'] },
  { nom: 'COIFFURE', kind: 'coiffeur', band: '#2b2430', ink: '#f3d7e2', awn: ['#8f4d6b', '#f3e6ec'], goods: ['#c9a0b4', '#2b2b30', '#e9e4ea', '#d2a24c'] },
  { nom: 'PARFUMERIE', kind: 'parfum', band: '#3d2b45', ink: '#f0dff0', awn: ['#7a5486', '#f3eaf4'], goods: ['#e7b7c4', '#cfe0ea', '#e9cf8a', '#b594cf', '#ffffff'] },
  { nom: 'ART DE VIVRE', kind: 'deco', band: '#51604f', ink: '#f4efdf', awn: ['#6f8069', '#f2eee0'], goods: ['#c98f5a', '#d8cdb8', '#5f7c8a', '#e8e1d2', '#8a5a3c'] },
  { nom: 'GALERIE D’ART', kind: 'galerie', band: '#f1efe9', ink: '#2a2a2a', awn: ['#2a2a2a', '#efece4'], goods: ['#c0533f', '#2f5d8a', '#e0b04a', '#4b7a57', '#262626'] },
  { nom: 'CHOCOLATIER', kind: 'chocolat', band: '#3a1f16', ink: '#efc98e', awn: ['#5a2f20', '#f0dfc6'], goods: ['#4a2416', '#7a4428', '#d98ea0', '#f0e2c8', '#c8433c'] },
  { nom: 'CAVE À VIN', kind: 'cave', band: '#4a1424', ink: '#f0d8a4', awn: ['#5c1a2c', '#efe2c8'], goods: ['#2c4a28', '#4a1822', '#8a6c2a', '#1f2a1c'] },
  { nom: 'ÉPICERIE', kind: 'epicerie', band: '#2f6b3a', ink: '#fdf3cf', awn: ['#2f7a40', '#f4f0dc'], goods: ['#e0782f', '#c43a30', '#7fae3c', '#f0c840', '#7a4b8a'] },
  { nom: 'BANQUE', kind: 'banque', band: '#1c3a5c', ink: '#ffffff', awn: ['#1c3a5c', '#e6ebf0'], goods: ['#e6ebf0', '#7fa3c4', '#1c3a5c'] },
  { nom: 'HÔTEL', kind: 'hotel', band: '#6b1f2a', ink: '#f2dc9e', awn: ['#7a2432', '#f2e6c8'], goods: ['#c9a548', '#7a2432', '#e9dfc8'] },
  { nom: 'INSTRUMENTS DE MUSIQUE', kind: 'musique', band: '#20242c', ink: '#f0b648', awn: ['#a8492c', '#f0e4cc'], goods: ['#c97a34', '#7a2f1e', '#1f1f24', '#d9b26a', '#2f5a78'] },
  { nom: 'DISQUES · JEUX · SON', kind: 'disques', band: '#2a1f4a', ink: '#8af0e0', awn: ['#4a3a8a', '#e8e4f4'], goods: ['#e0484f', '#f0c840', '#3fa0c8', '#7a5ad0', '#2b2b30'] },
  { nom: 'COUTELLERIE', kind: 'couteaux', band: '#262a2c', ink: '#d9dde0', awn: ['#3a4448', '#e4e4de'], goods: ['#6b4028', '#2a2420', '#d8c8a4', '#7a2f2a'] },
  { nom: 'WAGDO', kind: 'wagdo', band: '#8f1f22', ink: '#ffc93a', awn: ['#a82428', '#f7d766'], goods: ['#e8a23c', '#c9443a', '#f7d766', '#6b3a1e'] },
  { nom: 'SUR LE POUCE', kind: 'pouce', band: '#c0531f', ink: '#fff3d0', awn: ['#d0641f', '#fdf0d4'], goods: ['#d9a35a', '#7fae3c', '#c43a30', '#f0e0b8'] },
  { nom: 'TRATTORIA', kind: 'trattoria', band: '#1f5a38', ink: '#fbe9c8', awn: ['#2a7a4a', '#f6efe0'], goods: ['#c43a30', '#f2ead8', '#2a7a4a'] },
  { nom: 'CANTINE DU MONDE', kind: 'monde', band: '#7a1f1f', ink: '#ffd76a', awn: ['#a82a2a', '#fbe8c0'], goods: ['#e0453a', '#f0c040', '#3a2a22'] },
  { nom: 'JOUETS', kind: 'jouets', band: '#e0a92f', ink: '#7a1f2a', awn: ['#d8443c', '#fff3d6'], goods: ['#d8443c', '#3f8ac8', '#f0c840', '#58a85a', '#b06ac0'] },
  { nom: 'SPORT & VÉLO', kind: 'sport', band: '#14505a', ink: '#ffffff', awn: ['#1c6b78', '#eaf4f4'], goods: ['#e0602f', '#2f7ac8', '#f2f2f2', '#2b2b30', '#a8d03c'] },
  { nom: 'AGENCE', kind: 'agence', band: '#4a5560', ink: '#ffffff', awn: ['#5f6c78', '#eceff1'], goods: ['#e9edf0', '#c0cad2', '#7a94a8'] },
  { nom: 'BAR DES TRABOULES', kind: 'bar', band: '#16302a', ink: '#f2cf72', awn: ['#1f4a40', '#efe5d1'], goods: ['#c98b3a', '#7a2f2a', '#2f5a3c', '#e8d9a8'] },
];

export function peintres({ hash: h, shelves, goodsOnShelves, box }) {
  const plein = (g, W, H, c) => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
  const rond = (g, x, y, r, c, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2); g.fill(); };
  const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const spots = (g, W, n, c = 'rgba(255,240,205,.32)') => { for (let i = 0; i < n; i++) { const x = (W * (i + 0.5)) / n; poly(g, c, [x - 3, 0], [x + 3, 0], [x + 26, 90], [x - 26, 90]); } };
  const au = (S, n) => S.goods[Math.floor(h(n) * S.goods.length)];
  const silhouette = (g, x, y, k, haut, bas, peau = '#d8cfc4') => { // buste sur pied ou mannequin (k = échelle)
    rond(g, x, y, 6 * k, peau, 7.5 * k); g.fillStyle = peau; g.fillRect(x - 2.4 * k, y + 6 * k, 4.8 * k, 6 * k);
    poly(g, haut, [x - 15 * k, y + 13 * k], [x - 5 * k, y + 10 * k], [x + 5 * k, y + 10 * k], [x + 15 * k, y + 13 * k], [x + 13 * k, y + 32 * k], [x + 10 * k, y + 55 * k], [x - 10 * k, y + 55 * k], [x - 13 * k, y + 32 * k]);
    if (bas) { poly(g, bas, [x - 10 * k, y + 55 * k], [x + 10 * k, y + 55 * k], [x + 10 * k, y + 104 * k], [x + 1.5 * k, y + 104 * k], [x, y + 66 * k], [x - 1.5 * k, y + 104 * k], [x - 10 * k, y + 104 * k]); }
  };
  const table = (g, x, y, H, nappe) => { g.fillStyle = '#2f1f16'; g.fillRect(x + 23, y, 4, H - y); g.fillStyle = nappe; g.fillRect(x, y - 5, 50, 12); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, y + 4, 50, 3); };
  const lampion = (g, x, y, c) => { rond(g, x, y + 30, 26, 'rgba(255,190,110,.22)'); g.fillStyle = '#1a1512'; g.fillRect(x - 0.5, 0, 1, y - 8); rond(g, x, y, 9, c, 11); rond(g, x - 2, y - 2, 4, 'rgba(255,240,200,.55)', 6); };
  const croquis = (g, x, y, w, k, S, s) => { // un tableau (formes libres)
    g.fillStyle = '#1f1b18'; g.fillRect(x - 3, y - 3, w + 6, k + 6); g.fillStyle = '#f3efe4'; g.fillRect(x, y, w, k);
    g.save(); g.beginPath(); g.rect(x, y, w, k); g.clip();
    for (let i = 0; i < 6; i++) { g.globalAlpha = 0.85; if (h(s + i) < 0.5) rond(g, x + h(s + i * 3) * w, y + h(s + i * 5) * k, 5 + h(s + i * 7) * w * 0.3, au(S, s + i * 11)); else { g.fillStyle = au(S, s + i * 13); g.fillRect(x + h(s + i * 3) * w * 0.7, y + h(s + i * 5) * k * 0.7, 6 + h(s + i) * w * 0.5, 4 + h(s + i * 2) * k * 0.4); } }
    g.restore(); g.globalAlpha = 1;
  };
  const guitare = (g, x, y, c, k = 1, elec = false) => {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = '#3a2414'; g.fillRect(-2, -44, 4, 40); g.fillStyle = '#241710'; g.fillRect(-4, -54, 8, 11);
    if (elec) poly(g, c, [-14, -10], [-5, -3], [5, -3], [15, -13], [13, 6], [16, 24], [0, 29], [-16, 24], [-12, 6]);
    else { rond(g, 0, 2, 11, c, 10); rond(g, 0, 19, 15, c, 13); g.fillStyle = c; g.fillRect(-9, 2, 18, 14); rond(g, 0, 8, 4.4, '#1b120c'); }
    g.fillStyle = '#1b120c'; g.fillRect(-6, 20, 12, 2.5); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-1.4, -44, 0.7, 65); g.fillRect(0.8, -44, 0.7, 65);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-9, 12, 3, 12);
    g.restore();
  };
  return {
    homme(g, W, H, S) {
      plein(g, W, H, '#5a4a3a'); g.fillStyle = '#483a2d'; for (let x = 0; x < W; x += 36) g.fillRect(x, 0, 2, H); spots(g, W, 4);
      const ys = shelves(g, W * 0.3, H, 5, '#3a2b1e'); goodsOnShelves(g, W * 0.3, ys, S, 81, (q, x, y, r, c) => { box(q, x, y, 20, 7, c); box(q, x + 1, y - 8, 18, 6, '#e8ecef'); return 21; });
      [[0.45, 0], [0.66, 1], [0.87, 0]].forEach(([k, i]) => { const x = W * k; silhouette(g, x, 24, 1.05, S.goods[i], S.goods[i]); poly(g, '#f2f2f0', [x - 5, 35], [x + 5, 35], [x, 58]); poly(g, ['#8a2430', '#c9a548'][i], [x - 1.8, 38], [x + 1.8, 38], [x + 2.6, 55], [x, 59], [x - 2.6, 55]); });
    },
    chaussures(g, W, H, S) {
      plein(g, W, H, '#d9cdb8'); spots(g, W, 5, 'rgba(255,250,235,.4)'); const ys = shelves(g, W, H, 4, '#8a6a48');
      goodsOnShelves(g, W, ys, S, 91, (q, x, y, r, c) => { // souliers de profil, escarpins, bottines
        if (r < 0.35) { poly(q, c, [x, y], [x, y - 16], [x + 7, y - 16], [x + 9, y - 7], [x + 20, y - 4], [x + 21, y]); }
        else if (r < 0.65) { poly(q, c, [x, y - 10], [x + 3, y - 11], [x + 10, y - 5], [x + 20, y - 2], [x + 21, y], [x + 9, y], [x + 4, y - 5], [x + 2.5, y], [x + 1, y]); }
        else { poly(q, c, [x, y], [x, y - 8], [x + 6, y - 9], [x + 12, y - 5], [x + 21, y - 3], [x + 22, y]); q.fillStyle = 'rgba(0,0,0,.45)'; q.fillRect(x, y - 1.5, 22, 1.5); }
        return 23; });
    },
    bijoux(g, W, H, S) {
      plein(g, W, H, '#17332d'); spots(g, W, 6, 'rgba(255,245,215,.3)');
      for (let r = 0; r < 3; r++) { const y = H * (0.42 + r * 0.24); g.fillStyle = '#0d1f1b'; g.fillRect(0, y, W, 4); for (let x = 12 + (r % 2) * 14; x < W - 20; x += 40) { // bustes de velours et écrins
        if ((x + r) % 3 === 0) { poly(g, '#e9e2d2', [x, y], [x + 3, y - 22], [x + 9, y - 30], [x + 15, y - 30], [x + 21, y - 22], [x + 24, y]); g.strokeStyle = S.goods[0]; g.lineWidth = 1.4; g.beginPath(); g.arc(x + 12, y - 24, 7, 0.2, 2.94); g.stroke(); rond(g, x + 12, y - 16, 2.2, S.goods[2 + (x % 2)]); }
        else { g.fillStyle = '#e9e2d2'; g.fillRect(x, y - 10, 22, 10); for (let i = 0; i < 3; i++) { rond(g, x + 4 + i * 7, y - 11, 2.4, S.goods[i % 2]); rond(g, x + 4 + i * 7, y - 13, 1, '#ffffff'); } } } }
    },
    optique(g, W, H, S) {
      plein(g, W, H, '#f0f3f5'); const ys = shelves(g, W, H, 5, '#cfd8dd'); g.lineWidth = 1.8;
      goodsOnShelves(g, W, ys, S, 101, (q, x, y, r, c) => { q.strokeStyle = c; q.fillStyle = r < 0.4 ? 'rgba(40,50,60,.65)' : 'rgba(190,215,230,.5)'; for (const d of [5, 17]) { q.beginPath(); q.ellipse(x + d, y - 8, 4.6, 3.8, 0, 0, 7); q.fill(); q.stroke(); } q.beginPath(); q.moveTo(x + 9.6, y - 9); q.lineTo(x + 12.4, y - 9); q.stroke(); return 27; });
    },
    coiffeur(g, W, H, S) {
      plein(g, W, H, '#e6dfe4');
      for (let x = 18; x < W - 50; x += 92) { g.fillStyle = '#b9c6cd'; g.fillRect(x, 12, 56, 62); g.fillStyle = 'rgba(255,255,255,.55)'; poly(g, 'rgba(255,255,255,.4)', [x + 8, 12], [x + 24, 12], [x + 6, 74], [x, 74], [x, 40]); g.strokeStyle = '#8a6b78'; g.lineWidth = 3; g.strokeRect(x, 12, 56, 62);
        for (let i = 0; i < 6; i++) box(g, x + 4 + i * 8, 86, 5, 7 + h(x + i) * 6, au(S, x + i)); g.fillStyle = '#7a5a68'; g.fillRect(x - 4, 86, 64, 4);
        poly(g, '#2a2328', [x + 12, H - 14], [x + 12, H * 0.7], [x + 18, H * 0.62], [x + 44, H * 0.62], [x + 50, H * 0.7], [x + 50, H - 14]); g.fillStyle = '#b9bdc2'; g.fillRect(x + 28, H - 14, 6, 10); g.fillRect(x + 16, H - 5, 30, 4); }
    },
    parfum(g, W, H, S) {
      plein(g, W, H, '#f3e9f0'); spots(g, W, 5, 'rgba(255,255,255,.55)'); const ys = shelves(g, W, H, 4, '#d9c4d6');
      goodsOnShelves(g, W, ys, S, 111, (q, x, y, r, c) => { const w = 8 + r * 6, k = 12 + r * 10; q.globalAlpha = 0.85; q.fillStyle = c; q.fillRect(x, y - k, w, k); q.globalAlpha = 1; q.fillStyle = '#c9a548'; q.fillRect(x + w * 0.3, y - k - 5, w * 0.4, 5); q.fillStyle = 'rgba(255,255,255,.6)'; q.fillRect(x + 1.5, y - k + 2, 1.5, k - 5); return w + 2; });
    },
    deco(g, W, H, S) {
      plein(g, W, H, '#e2d8c6'); croquis(g, W * 0.42, 14, 60, 40, S, 7); g.fillStyle = '#b99a72'; g.fillRect(0, H - 12, W, 12);
      poly(g, S.goods[2], [18, H - 16], [18, H - 52], [26, H - 58], [106, H - 58], [114, H - 52], [114, H - 16]); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(18, H - 34, 96, 3); rond(g, 40, H - 42, 10, S.goods[0], 9); rond(g, 90, H - 42, 10, S.goods[3], 9);
      g.fillStyle = '#3a3028'; g.fillRect(142, 40, 3, H - 52); poly(g, '#f6e7bd', [126, 42], [134, 16], [153, 16], [161, 42]); rond(g, 143, 46, 30, 'rgba(255,225,150,.25)');
      const ys = [H * 0.42, H * 0.66, H - 12]; for (const y of ys) { g.fillStyle = '#8a6a48'; g.fillRect(W - 100, y, 92, 4); for (let x = W - 94; x < W - 20; x += 24) { const c = au(S, x + y); if (h(x * y) < 0.5) poly(g, c, [x + 4, y], [x, y - 14], [x + 6, y - 24], [x + 11, y - 24], [x + 17, y - 14], [x + 13, y]); else { rond(g, x + 8, y - 8, 8, c); g.fillStyle = '#5a7a4a'; for (let i = -2; i < 3; i++) g.fillRect(x + 8 + i * 3, y - 28 + Math.abs(i) * 4, 2, 14); } } }
    },
    galerie(g, W, H, S) {
      plein(g, W, H, '#f4f2ec'); spots(g, W, 3, 'rgba(255,250,225,.7)'); g.fillStyle = '#c9b79a'; g.fillRect(0, H - 14, W, 14);
      croquis(g, 20, 26, 62, 78, S, 21); croquis(g, 106, 34, 84, 56, S, 43); croquis(g, 214, 22, 54, 84, S, 67);
      g.fillStyle = '#ffffff'; g.fillRect(132, H - 44, 32, 32); poly(g, '#3a3a3a', [140, H - 44], [136, H - 62], [148, H - 58], [152, H - 78], [160, H - 60], [156, H - 44]);
    },
    chocolat(g, W, H, S) {
      plein(g, W, H, '#5a3424'); const ys = shelves(g, W, H, 3, '#c9a06a'); spots(g, W, 5);
      goodsOnShelves(g, W, ys, S, 121, (q, x, y, r, c) => { if (r < 0.45) { q.fillStyle = '#f0e2c8'; q.fillRect(x, y - 3, 30, 3); for (let i = 0; i < 4; i++) { rond(q, x + 5 + i * 6.6, y - 6, 3, au(S, x + i * 3)); if (i < 3) rond(q, x + 8 + i * 6.6, y - 11, 3, au(S, x + i * 7)); } return 31; } if (r < 0.75) { box(q, x, y, 22, 15, c); q.fillStyle = '#e3c777'; q.fillRect(x + 9, y - 15, 3, 15); q.fillRect(x, y - 9, 22, 2.5); return 23; } poly(q, c, [x, y], [x + 3, y - 20], [x + 15, y - 20], [x + 18, y]); q.fillStyle = 'rgba(255,255,255,.25)'; q.fillRect(x + 4, y - 18, 2, 16); return 19; });
    },
    cave(g, W, H, S) {
      plein(g, W, H, '#3a2a20'); for (let y = 10; y < H * 0.62; y += 17) for (let x = 6; x < W - 8; x += 15) { rond(g, x + 6, y + 6, 6.6, '#1c130d'); if (h(x * 7 + y) < 0.88) { rond(g, x + 6, y + 6, 5, au(S, x + y * 3)); rond(g, x + 6, y + 6, 2.6, h(x + y) < 0.5 ? '#8a2430' : '#c9a548'); } }
      const y0 = H - 10; g.fillStyle = '#8a5a34'; g.fillRect(0, y0, W, 10); for (let x = 12; x < W - 16; x += 26) { const c = au(S, x * 5); g.fillStyle = c; g.fillRect(x, y0 - 30, 11, 30); poly(g, c, [x, y0 - 30], [x + 3.6, y0 - 38], [x + 3.6, y0 - 50], [x + 7.4, y0 - 50], [x + 7.4, y0 - 38], [x + 11, y0 - 30]); g.fillStyle = '#efe6cf'; g.fillRect(x + 1, y0 - 22, 9, 11); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 1.5, y0 - 30, 1.4, 28); }
    },
    epicerie(g, W, H, S) {
      plein(g, W, H, '#6b5a40'); const ys = shelves(g, W, H * 0.6, 3, '#a8845a'); goodsOnShelves(g, W, ys, S, 131, (q, x, y, r, c) => { const w = 8 + r * 7; box(q, x, y, w, 10 + r * 9, c); q.fillStyle = 'rgba(255,255,255,.7)'; q.fillRect(x + 1.5, y - 8, w - 3, 4); return w; });
      for (let i = 0; i < 6; i++) { const x = 8 + i * (W - 12) / 6, c = S.goods[i % 5]; poly(g, '#8a6438', [x, H - 8], [x - 2, H - 34], [x + 42, H - 34], [x + 40, H - 8]); for (let k = 0; k < 16; k++) rond(g, x + 3 + (k % 6) * 7 + (k > 5 ? 3 : 0), H - 36 - Math.floor(k / 6) * 6, 4.6, c); for (let k = 0; k < 6; k++) rond(g, x + 2 + k * 7, H - 39, 1.4, 'rgba(255,255,255,.45)'); }
    },
    banque(g, W, H, S) {
      plein(g, W, H, '#dfe6ec'); g.fillStyle = '#c3cfd9'; g.fillRect(0, H * 0.62, W, H); g.fillStyle = '#8fa3b4'; g.fillRect(0, H * 0.6, W, 4);
      for (const x of [26, 118]) { g.fillStyle = '#1c3a5c'; g.fillRect(x, 28, 58, H - 40); g.fillStyle = '#9fd0e8'; g.fillRect(x + 10, 40, 38, 26); g.fillStyle = '#5c6b78'; g.fillRect(x + 14, 78, 30, 16); g.fillStyle = '#0d1a28'; g.fillRect(x + 12, 102, 34, 5); }
      for (let i = 0; i < 2; i++) { g.fillStyle = '#fbfbf8'; g.fillRect(200, 22 + i * 58, 66, 48); g.fillStyle = S.goods[1]; g.fillRect(204, 26 + i * 58, 58, 22); g.fillStyle = 'rgba(28,58,92,.7)'; g.fillRect(204, 53 + i * 58, 46, 3); g.fillRect(204, 60 + i * 58, 34, 3); }
    },
    hotel(g, W, H, S) {
      plein(g, W, H, '#6b4a36'); g.fillStyle = '#3f2a1e'; g.fillRect(0, H * 0.64, W, H); for (let i = 0; i < 24; i++) { const x = 90 + (i % 8) * 15, y = 22 + Math.floor(i / 8) * 20; g.fillStyle = '#4a3020'; g.fillRect(x, y, 12, 16); if (h(i * 9) < 0.7) { rond(g, x + 6, y + 5, 2, '#e3c777'); g.fillStyle = '#e3c777'; g.fillRect(x + 5.4, y + 5, 1.2, 8); } }
      g.fillStyle = '#8a5a38'; g.fillRect(74, H * 0.58, 160, H); g.fillStyle = '#d9c08a'; g.fillRect(70, H * 0.56, 168, 5); for (const x of [38, 262]) { rond(g, x, 46, 28, 'rgba(255,215,140,.35)'); poly(g, '#f7e6b8', [x - 13, 50], [x - 7, 28], [x + 7, 28], [x + 13, 50]); g.fillStyle = '#c9a548'; g.fillRect(x - 1.5, 50, 3, H); }
    },
    musique(g, W, H, S) {
      plein(g, W, H, '#6a4a34'); g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 12; y < H * 0.7; y += 12) g.fillRect(0, y, W, 1.5); spots(g, W, 5);
      for (let i = 0; i < 7; i++) guitare(g, 24 + i * 40, 62, S.goods[(i * 2) % 5], 0.98, i % 3 === 1);
      poly(g, '#17171a', [150, H - 8], [150, H - 52], [250, H - 52], [250, H - 8]); g.fillStyle = '#f4f1e8'; g.fillRect(156, H - 40, 88, 7); g.fillStyle = '#17171a'; for (let x = 160; x < 242; x += 6) if ((x / 6) % 7 < 5) g.fillRect(x, H - 40, 2.6, 4);
      for (const [x, y, r, c] of [[52, H - 28, 21, '#a8302c'], [92, H - 40, 12, '#a8302c'], [26, H - 44, 11, '#a8302c']]) { rond(g, x, y, r, c); rond(g, x, y, r * 0.82, '#efe9da'); } rond(g, 112, H - 66, 15, '#d9b24a', 3); rond(g, 14, H - 72, 13, '#d9b24a', 3);
    },
    disques(g, W, H, S) {
      plein(g, W, H, '#241c3c'); for (let r = 0; r < 2; r++) for (let x = 8; x < W - 34; x += 40) { const y = 12 + r * 42, c = au(S, x * 3 + r * 17); g.fillStyle = c; g.fillRect(x, y, 34, 34); rond(g, x + 17, y + 17, 11, 'rgba(20,18,28,.75)'); rond(g, x + 17, y + 17, 3.4, au(S, x + r + 5)); }
      for (let i = 0; i < 4; i++) { const x = 8 + i * 71; g.fillStyle = '#6b4a30'; g.fillRect(x, H - 40, 64, 34); for (let k = 0; k < 15; k++) { g.fillStyle = au(S, i * 31 + k); g.fillRect(x + 3 + k * 4, H - 48 + (k % 3), 3.2, 14); } }
    },
    couteaux(g, W, H, S) {
      plein(g, W, H, '#4a4f52'); g.fillStyle = '#6b2a2c'; g.fillRect(8, 10, W - 16, H * 0.56); spots(g, W, 5, 'rgba(235,245,255,.28)');
      for (let i = 0; i < 13; i++) { const x = 22 + i * 20.5, l = 26 + h(i * 7) * 20, c = au(S, i * 5); poly(g, '#dfe5e8', [x - 3.4, 20 + l], [x - 3.4, 30], [x + 1.5, 16], [x + 3.4, 24], [x + 3.4, 20 + l]); g.fillStyle = '#ffffff'; g.fillRect(x + 1.6, 26, 1, l - 8); g.fillStyle = '#c9a548'; g.fillRect(x - 4, 20 + l, 8, 2.6); g.fillStyle = c; g.fillRect(x - 3.6, 22.6 + l, 7.2, 21); rond(g, x, 28 + l, 0.9, '#e3c777'); rond(g, x, 38 + l, 0.9, '#e3c777'); }
      g.fillStyle = '#8a6a48'; g.fillRect(0, H - 16, W, 16); for (let i = 0; i < 4; i++) { const x = 22 + i * 70; poly(g, '#5a3a24', [x, H - 16], [x + 4, H - 44], [x + 40, H - 50], [x + 46, H - 16]); for (let k = 0; k < 4; k++) { g.fillStyle = '#1f1a18'; g.fillRect(x + 8 + k * 9, H - 62 + (k % 2) * 3, 5, 16); } }
    },
    wagdo(g, W, H, S) {
      plein(g, W, H, '#f3dfae'); g.fillStyle = '#a82428'; g.fillRect(0, H * 0.66, W, H); for (let i = 0; i < 4; i++) { const x = 8 + i * 71; g.fillStyle = '#2a1a16'; g.fillRect(x, 10, 64, 44); burger(x + 20, 34); g.fillStyle = '#ffc93a'; for (let k = 0; k < 3; k++) g.fillRect(x + 40, 20 + k * 9, 18 - k * 3, 3); }
      function burger(x, y) { rond(g, x, y - 4, 13, '#d08a3a', 9); g.fillStyle = '#6fa83c'; g.fillRect(x - 14, y, 28, 3); g.fillStyle = '#6b3a1e'; g.fillRect(x - 13, y + 3, 26, 5); g.fillStyle = '#ffc93a'; g.fillRect(x - 13, y + 2, 26, 1.6); g.fillStyle = '#d08a3a'; g.fillRect(x - 12, y + 8, 24, 5); for (let i = 0; i < 5; i++) rond(g, x - 7 + i * 3.5, y - 8 + (i % 2) * 2, 0.9, '#fff3d0'); }
      g.fillStyle = '#e9e4da'; g.fillRect(0, H * 0.62, W, 6); for (const x of [60, 150, 236]) { g.fillStyle = '#c9ccd0'; g.fillRect(x, H * 0.5, 26, 18); g.fillStyle = '#2b2b30'; g.fillRect(x + 3, H * 0.5 + 3, 20, 9); }
    },
    pouce(g, W, H, S) {
      plein(g, W, H, '#e9d6b0'); g.fillStyle = '#7a4a2a'; g.fillRect(0, H * 0.62, W, H); g.fillStyle = '#c9ccd0'; g.fillRect(0, H * 0.58, W, 6); g.fillStyle = 'rgba(210,230,240,.45)'; g.fillRect(6, H * 0.36, W - 12, H * 0.22);
      for (let x = 14; x < W - 40; x += 46) { rond(g, x + 16, H * 0.5, 18, '#d9a35a', 7); g.fillStyle = S.goods[1]; g.fillRect(x, H * 0.52, 32, 3); g.fillStyle = S.goods[2]; g.fillRect(x + 2, H * 0.54, 28, 2); }
      for (let i = 0; i < 3; i++) { const x = 14 + i * 92; g.fillStyle = '#26302c'; g.fillRect(x, 8, 80, 38); g.fillStyle = 'rgba(245,240,225,.8)'; for (let k = 0; k < 4; k++) g.fillRect(x + 8, 15 + k * 7, 40 + h(i * 7 + k) * 20, 2.4); }
    },
    trattoria(g, W, H, S) {
      plein(g, W, H, '#c98a5a'); g.fillStyle = '#8a4a34'; g.fillRect(0, H * 0.7, W, H); poly(g, '#9a5a40', [186, H], [186, 60], [200, 34], [250, 34], [264, 60], [264, H]); rond(g, 225, 82, 24, '#2a1410', 17); rond(g, 225, 88, 16, '#f08a2c', 9); rond(g, 225, 90, 9, '#ffd76a', 5);
      for (const x of [34, 94, 154]) lampion(g, x, 26, '#d8b26a'); for (const x of [10, 100]) { table(g, x, H * 0.72, H, '#f2ead8'); for (let i = 0; i < 5; i++) { g.fillStyle = '#c43a30'; g.fillRect(x + i * 10, H * 0.72 - 5, 5, 12); } rond(g, x + 25, H * 0.72 - 7, 14, '#e0a050', 3.6); rond(g, x + 25, H * 0.72 - 8, 11, '#c43a30', 2.6); }
      for (let i = 0; i < 9; i++) { g.fillStyle = '#e3c06a'; g.fillRect(16 + i * 18, 60, 2, 20 + (i % 3) * 4); }
    },
    monde(g, W, H, S) {
      plein(g, W, H, '#5a2420'); g.fillStyle = '#2a1a16'; g.fillRect(0, H * 0.7, W, H); g.strokeStyle = 'rgba(240,192,64,.35)'; g.lineWidth = 2; for (let x = 10; x < W; x += 30) { g.strokeRect(x, H * 0.34, 20, 24); g.strokeRect(x + 5, H * 0.34 + 5, 10, 14); }
      for (let i = 0; i < 6; i++) lampion(g, 26 + i * 48, 24 + (i % 2) * 10, S.goods[i % 2]); for (const x of [20, 110, 200]) { table(g, x, H * 0.74, H, '#3a2a22'); poly(g, '#e9e4da', [x + 10, H * 0.74 - 16], [x + 40, H * 0.74 - 16], [x + 33, H * 0.74 - 5], [x + 17, H * 0.74 - 5]); g.strokeStyle = '#c98b3a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + 22, H * 0.74 - 16); g.lineTo(x + 44, H * 0.74 - 32); g.moveTo(x + 27, H * 0.74 - 16); g.lineTo(x + 47, H * 0.74 - 29); g.stroke(); }
    },
    jouets(g, W, H, S) {
      plein(g, W, H, '#a8d8ec'); const ys = shelves(g, W, H, 3, '#e8c98a');
      goodsOnShelves(g, W, ys, S, 151, (q, x, y, r, c) => { if (r < 0.3) { rond(q, x + 10, y - 9, 8, '#b9854a', 9); rond(q, x + 10, y - 22, 6.4, '#b9854a'); rond(q, x + 5, y - 27, 2.6, '#b9854a'); rond(q, x + 15, y - 27, 2.6, '#b9854a'); rond(q, x + 10, y - 20.5, 2.6, '#f0dcb4'); return 21; } if (r < 0.55) { for (let i = 0; i < 3; i++) box(q, x + i * 3, y - i * 9, 10, 9, au(S, x + i * 13)); return 18; } if (r < 0.8) { rond(q, x + 9, y - 9, 9, c); q.fillStyle = 'rgba(255,255,255,.75)'; q.fillRect(x + 1, y - 11, 16, 3.4); return 19; } box(q, x, y - 3, 22, 8, c); box(q, x + 5, y - 11, 11, 6, c); rond(q, x + 5, y - 2.6, 2.6, '#222'); rond(q, x + 17, y - 2.6, 2.6, '#222'); return 23; });
    },
    sport(g, W, H, S) {
      plein(g, W, H, '#dbe4e6'); g.fillStyle = '#8fa8ae'; g.fillRect(0, H - 12, W, 12); const velo = (x, y, c) => { g.lineWidth = 2.6; g.strokeStyle = '#26282c'; for (const d of [0, 58]) { g.beginPath(); g.arc(x + d, y, 19, 0, 7); g.stroke(); } g.strokeStyle = c; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18, y - 30); g.lineTo(x + 48, y - 32); g.lineTo(x + 28, y); g.closePath(); g.moveTo(x + 28, y); g.lineTo(x + 16, y - 38); g.moveTo(x + 58, y); g.lineTo(x + 46, y - 42); g.lineTo(x + 56, y - 46); g.stroke(); };
      velo(30, H - 32, S.goods[0]); velo(150, H - 32, S.goods[1]); for (let i = 0; i < 6; i++) { const x = 16 + i * 46; poly(g, S.goods[i % 5], [x, 18], [x + 8, 12], [x + 20, 12], [x + 28, 18], [x + 24, 26], [x + 21, 24], [x + 21, 48], [x + 7, 48], [x + 7, 24], [x + 4, 26]); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x + 11, 26, 6, 10); }
    },
    agence(g, W, H, S) {
      plein(g, W, H, '#cfd6db'); g.fillStyle = '#aab6bf'; g.fillRect(0, H * 0.72, W, H); for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) { const x = 10 + i * 56, y = 10 + r * 48; g.fillStyle = '#ffffff'; g.fillRect(x, y, 46, 40); g.fillStyle = ['#8fb8d0', '#d9b98a', '#9cc08a', '#c8a0a8'][(i + r * 2) % 4]; g.fillRect(x + 3, y + 3, 40, 21); poly(g, 'rgba(60,70,80,.45)', [x + 8, y + 24], [x + 20, y + 11], [x + 32, y + 24]); g.fillStyle = 'rgba(50,60,70,.6)'; g.fillRect(x + 3, y + 28, 30, 2.4); g.fillRect(x + 3, y + 33, 20, 2.4); }
      for (const x of [40, 170]) { g.fillStyle = '#7a5a40'; g.fillRect(x, H * 0.78, 86, 5); g.fillRect(x + 6, H * 0.78, 4, H); g.fillRect(x + 76, H * 0.78, 4, H); g.fillStyle = '#26282c'; g.fillRect(x + 30, H * 0.78 - 20, 28, 17); }
    },
    bar(g, W, H, S) {
      plein(g, W, H, '#22302a'); g.fillStyle = 'rgba(190,205,205,.2)'; g.fillRect(20, 8, W - 40, H * 0.42); const ys = shelves(g, W, H * 0.52, 2, '#5a4030'); goodsOnShelves(g, W, ys, S, 161, (q, x, y, r, c) => { const k = 17 + r * 7; q.fillStyle = c; q.fillRect(x, y - k, 6, k); q.fillRect(x + 1.8, y - k - 6, 2.4, 7); q.fillStyle = '#efe6cf'; q.fillRect(x, y - k * 0.6, 6, 5); return 6; });
      g.fillStyle = '#7a4a2c'; g.fillRect(0, H * 0.66, W, H); g.fillStyle = '#c0c6ca'; g.fillRect(0, H * 0.63, W, 6); for (let i = 0; i < 3; i++) { const x = 120 + i * 14; g.fillStyle = '#d9b24a'; g.fillRect(x, H * 0.44, 4, H * 0.19); g.fillStyle = '#2a2a2a'; g.fillRect(x - 1, H * 0.38, 6, 12); } for (const x of [30, 84, 200, 250]) { g.fillStyle = '#8a2f2a'; g.fillRect(x - 11, H * 0.76, 22, 5); g.fillStyle = '#b9bdc2'; g.fillRect(x - 1.5, H * 0.78, 3, H); } for (const x of [54, 144, 234]) lampion(g, x, 20, '#e0a848');
    },
  };
}
