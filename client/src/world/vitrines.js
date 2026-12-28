// VITRINES (14/12/2026, « la ville au ras du sol ») : les devantures des
// rez-de-chaussée (un quad de ~6,4 × 3 m par commerce, cityReal.js) étaient
// une image de 192 × 128 px étirée, vitrine plate peinte avec son reflet.
//   - ATLAS 2048 × 2048 (1024 au palier Bas) : 32 commerces en cases de 512 × 256 (~80 px par
//     mètre, proportions du quad), pilastres de pierre, bandeau à lettres
//     dorées, vitrine, porte vitrée à imposte, soubassement à panneaux ;
//     l'intérieur de la vitrine est peint SANS reflet (fond, étagères,
//     marchandises selon le commerce) ;
//   - PROFONDEUR (`vitrinePatch`) : dans le rectangle de la vitrine, le
//     shader relit l'intérieur DÉCALÉ comme s'il était 0,9 m derrière la
//     vitre (décalage calculé avec les dérivées écran de la position et des
//     UV : exact sur un quad plan) ; ce qui sort du rectangle est
//     l'embrasure (côtés sombres). Reflet du ciel / de la brume selon
//     l'incidence (Fresnel) et deux traits de lumière sur le verre. La nuit
//     l'intérieur (carte émissive, relue au même décalage) s'allume.
// Rien d'autre ne change : mêmes UV, même maillage, aucun draw call.
import * as THREE from 'three';
import { peintres } from './vitrinesPeintes.js';

export const CW = 512, CH = 256; // une case
const COLS = 4, ROWS = 8; // 32 commerces (vitrinesPeintes.js)
// Rectangle de la vitrine dans la case (px, origine en haut à gauche)
export const VIT = { x0: 40, x1: 330, y0: 66, y1: 214 };

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }

function stone(g, x, y, w, h, base = '#a39d90') {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(40,36,30,.32)';
  for (let yy = y + 18; yy < y + h; yy += 20) g.fillRect(x, yy, w, 2);
  g.fillStyle = 'rgba(255,255,255,.10)';
  for (let yy = y + 20; yy < y + h; yy += 20) g.fillRect(x, yy, w, 1);
  const grd = g.createLinearGradient(x, 0, x + w, 0);
  grd.addColorStop(0, 'rgba(0,0,0,.18)'); grd.addColorStop(0.3, 'rgba(255,255,255,.06)'); grd.addColorStop(1, 'rgba(0,0,0,.22)');
  g.fillStyle = grd; g.fillRect(x, y, w, h);
}

// --- Marchandises (repère : rectangle intérieur W × H, origine en haut) --
function shelves(g, W, H, rows, wood = '#6b5640') {
  const ys = [];
  for (let r = 1; r <= rows; r++) {
    const y = Math.round((H - 14) * r / rows);
    ys.push(y);
    g.fillStyle = wood; g.fillRect(4, y, W - 8, 5);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(4, y + 5, W - 8, 4);
    g.fillStyle = 'rgba(255,230,190,.25)'; g.fillRect(4, y, W - 8, 1);
  }
  return ys;
}
function goodsOnShelves(g, W, ys, S, seed, draw) {
  let k = seed;
  for (const y of ys) {
    for (let x = 10; x < W - 14;) {
      const r = hash(k++);
      const w = draw(g, x, y, r, S.goods[Math.floor(hash(k++) * S.goods.length)]);
      x += w + 2 + Math.floor(hash(k++) * 4);
    }
  }
}
const box = (g, x, y, w, h, c) => {
  g.fillStyle = c; g.fillRect(x, y - h, w, h);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y - h, w, 2);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + w - 2, y - h, 2, h);
};
const PAINT = {
  pain(g, W, H, S) {
    const ys = shelves(g, W, H, 3, '#7a5a36');
    goodsOnShelves(g, W, ys, S, 11, (g2, x, y, r, c) => {
      if (r < 0.5) { // baguettes couchées en biais
        g2.save(); g2.translate(x + 14, y - 6); g2.rotate(-0.25);
        g2.fillStyle = c; g2.beginPath(); g2.ellipse(0, 0, 16, 4, 0, 0, Math.PI * 2); g2.fill();
        g2.strokeStyle = 'rgba(90,50,20,.6)'; g2.lineWidth = 1;
        for (let i = -10; i < 12; i += 6) { g2.beginPath(); g2.moveTo(i, -2); g2.lineTo(i + 3, 2); g2.stroke(); }
        g2.restore(); return 28;
      }
      g2.fillStyle = c; g2.beginPath(); g2.ellipse(x + 9, y - 7, 9, 7, 0, 0, Math.PI * 2); g2.fill(); // boule
      g2.fillStyle = 'rgba(255,240,200,.35)'; g2.beginPath(); g2.ellipse(x + 7, y - 10, 4, 2, 0, 0, Math.PI * 2); g2.fill();
      return 18;
    });
  },
  boites(g, W, H, S) {
    const ys = shelves(g, W, H, 4, '#d8dde0');
    goodsOnShelves(g, W, ys, S, 23, (g2, x, y, r, c) => { const w = 7 + Math.floor(r * 8), h = 10 + Math.floor(r * 14); box(g2, x, y, w, h, c); return w; });
  },
  presse(g, W, H, S) {
    // présentoir de journaux incliné + paquets derrière le comptoir
    const ys = shelves(g, W, H, 2, '#3a3a40');
    goodsOnShelves(g, W, [ys[0]], S, 37, (g2, x, y, r, c) => { box(g2, x, y, 6, 12 + r * 6, c); return 6; });
    for (let x = 8; x < W - 30; x += 26) {
      const c = S.goods[Math.floor(hash(x) * S.goods.length)];
      g.fillStyle = '#eeeae0'; g.fillRect(x, ys[1] - 30, 22, 30);
      g.fillStyle = c; g.fillRect(x + 2, ys[1] - 28, 18, 9);
      g.fillStyle = 'rgba(30,30,30,.55)'; for (let l = 0; l < 4; l++) g.fillRect(x + 3, ys[1] - 16 + l * 3, 14 - (l % 2) * 5, 1);
    }
  },
  livres(g, W, H, S) {
    const ys = shelves(g, W, H, 4, '#4a3524');
    goodsOnShelves(g, W, ys, S, 51, (g2, x, y, r, c) => {
      const w = 3 + Math.floor(r * 4), h = 18 + Math.floor(hash(x * 7 + y) * 12);
      g2.fillStyle = c; g2.fillRect(x, y - h, w, h);
      g2.fillStyle = 'rgba(220,190,110,.6)'; g2.fillRect(x, y - h + 3, w, 1); g2.fillRect(x, y - 5, w, 1);
      return w;
    });
  },
  salle(g, W, H, S) {
    // salle de bouchon : banquette, tables à nappe vichy, lampes
    g.fillStyle = '#5a2a22'; g.fillRect(0, H * 0.55, W, H * 0.45);
    for (let x = 20; x < W - 30; x += 70) {
      g.fillStyle = '#3a221a'; g.fillRect(x + 10, H * 0.74, 4, H * 0.26); g.fillRect(x + 44, H * 0.74, 4, H * 0.26);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#b22b2b' : '#f2ead8'; g.fillRect(x + i * 6, H * 0.68 + j * 5, 6, 5); }
      g.fillStyle = '#e9d28a'; g.beginPath(); g.arc(x + 27, H * 0.18, 7, 0, Math.PI); g.fill();
      g.fillStyle = 'rgba(255,220,150,.25)'; g.beginPath(); g.arc(x + 27, H * 0.22, 22, 0, Math.PI * 2); g.fill();
    }
    // rideau bistrot à mi-hauteur (côté vitre : non décalé, peint aussi)
  },
  fleurs(g, W, H, S) {
    g.fillStyle = '#2f4a2c'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 60; k++) {
      const x = hash(k * 3 + 1) * W, y = H * (0.25 + 0.65 * hash(k * 3 + 2));
      const c = S.goods[Math.floor(hash(k * 3 + 3) * S.goods.length)];
      g.fillStyle = '#4f8a3e'; g.fillRect(x - 1, y, 2, H - y);
      g.fillStyle = c; g.beginPath(); g.arc(x, y, 3 + hash(k) * 4, 0, Math.PI * 2); g.fill();
    }
    for (let x = 6; x < W - 20; x += 34) { g.fillStyle = '#8a8f96'; g.fillRect(x, H - 22, 22, 22); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, H - 22, 22, 2); }
  },
  cafe(g, W, H, S) {
    // comptoir en zinc, percolateur, bouteilles, miroir
    g.fillStyle = '#3a2a1e'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(200,210,215,.25)'; g.fillRect(W * 0.1, 8, W * 0.8, H * 0.35); // miroir
    const ys = shelves(g, W, H * 0.5, 2, '#5a4030');
    goodsOnShelves(g, W, ys, S, 71, (g2, x, y, r, c) => {
      g2.fillStyle = c; g2.fillRect(x, y - 16, 5, 16); g2.fillRect(x + 1, y - 21, 3, 5);
      g2.fillStyle = 'rgba(255,255,255,.35)'; g2.fillRect(x + 1, y - 14, 1, 10); return 5;
    });
    g.fillStyle = '#9aa3a8'; g.fillRect(0, H * 0.66, W, 6); // zinc
    g.fillStyle = '#6a4a32'; g.fillRect(0, H * 0.66 + 6, W, H * 0.34);
    g.fillStyle = '#c9ccd0'; g.fillRect(W * 0.62, H * 0.5, 30, 22); g.fillStyle = '#7a1f1f'; g.fillRect(W * 0.62 + 4, H * 0.5 + 4, 22, 6);
  },
  mode(g, W, H, S) {
    g.fillStyle = '#e9e4dc'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#8a8a8a'; g.fillRect(6, 16, W - 12, 2); // tringle
    for (let x = 14; x < W - 20; x += 22) {
      const c = S.goods[Math.floor(hash(x) * S.goods.length)];
      g.fillStyle = '#555'; g.fillRect(x + 8, 16, 1, 6);
      g.fillStyle = c; g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 18, 24); g.lineTo(x + 16, 70 + (x % 3) * 8); g.lineTo(x + 2, 70 + (x % 3) * 8); g.closePath(); g.fill();
    }
    // mannequins
    for (const x of [W * 0.3, W * 0.7]) {
      g.fillStyle = '#d8cfc4'; g.beginPath(); g.arc(x, H * 0.45, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = S.goods[1]; g.fillRect(x - 12, H * 0.45 + 8, 24, 40);
      g.fillStyle = '#2b2b30'; g.fillRect(x - 10, H * 0.45 + 48, 20, H * 0.55 - 52);
    }
  },
};
Object.assign(PAINT, peintres({ hash, shelves, goodsOnShelves, box }));

function drawShop(g, e, ox, oy, S, k) {
  const W = CW, H = CH;
  g.save(); e.save();
  g.translate(ox, oy); e.translate(ox, oy);
  g.beginPath(); g.rect(0, 0, W, H); g.clip();
  e.beginPath(); e.rect(0, 0, W, H); e.clip();
  e.fillStyle = '#000'; e.fillRect(0, 0, W, H);
  // Fond de pierre, pilastres
  stone(g, 0, 0, W, H, '#8f897d');
  stone(g, 0, 0, 28, H, '#a8a194');
  stone(g, W - 28, 0, 28, H, '#a8a194');
  // Bandeau en bois peint, moulures, lettres dorées
  g.fillStyle = S.band; g.fillRect(28, 6, W - 56, 46);
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(28, 6, W - 56, 3);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(28, 49, W - 56, 3);
  g.strokeStyle = 'rgba(201,165,72,.85)'; g.lineWidth = 2; g.strokeRect(36, 12, W - 72, 34);
  let px = 30;
  g.font = `bold ${px}px Georgia, serif`;
  while (px > 14 && g.measureText(S.nom).width > W - 110) { px -= 1; g.font = `bold ${px}px Georgia, serif`; }
  e.font = g.font;
  g.textAlign = e.textAlign = 'center';
  g.textBaseline = e.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(S.nom, W / 2 + 1.5, 31.5);
  g.fillStyle = S.ink; g.fillText(S.nom, W / 2, 30);
  e.fillStyle = S.ink; e.fillText(S.nom, W / 2, 30);
  // corniche sous le bandeau
  g.fillStyle = '#3b352e'; g.fillRect(24, 52, W - 48, 7);
  g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(24, 52, W - 48, 1);

  // Vitrine : INTÉRIEUR seul (le reflet et la profondeur sont dans le shader)
  const { x0, x1, y0, y1 } = VIT, IW = x1 - x0, IH = y1 - y0;
  g.save(); e.save();
  g.translate(x0, y0); e.translate(x0, y0);
  g.beginPath(); g.rect(0, 0, IW, IH); g.clip();
  e.beginPath(); e.rect(0, 0, IW, IH); e.clip();
  const back = g.createLinearGradient(0, 0, 0, IH);
  back.addColorStop(0, '#4a3e32'); back.addColorStop(0.7, '#2e261f'); back.addColorStop(1, '#1e1914');
  g.fillStyle = back; g.fillRect(0, 0, IW, IH);
  PAINT[S.kind](g, IW, IH, S);
  // éclairage intérieur : plus clair en haut au centre (spots)
  const lit = g.createRadialGradient(IW / 2, 0, 10, IW / 2, 0, IW * 0.8);
  lit.addColorStop(0, 'rgba(255,230,180,.22)'); lit.addColorStop(1, 'rgba(0,0,0,.25)');
  g.fillStyle = lit; g.fillRect(0, 0, IW, IH);
  // carte émissive : la même image, chaude et atténuée (la nuit)
  e.globalAlpha = 0.85; e.drawImage(g.canvas, ox + x0, oy + y0, IW, IH, 0, 0, IW, IH);
  e.globalAlpha = 1;
  e.fillStyle = 'rgba(255,170,80,.18)'; e.fillRect(0, 0, IW, IH);
  g.restore(); e.restore();
  // Châssis de la vitrine (bois peint) : dessiné AUTOUR du rectangle
  g.fillStyle = S.band;
  g.fillRect(x0 - 8, y0 - 8, IW + 16, 8); g.fillRect(x0 - 8, y1, IW + 16, 8);
  g.fillRect(x0 - 8, y0, 8, IH); g.fillRect(x1, y0, 8, IH);
  g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x0 - 8, y0 - 8, IW + 16, 2);
  // Soubassement à panneaux
  g.fillStyle = S.band; g.fillRect(x0 - 8, y1 + 8, IW + 16, H - y1 - 16);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2;
  for (let i = 0; i < 3; i++) g.strokeRect(x0 + i * IW / 3 + 6, y1 + 14, IW / 3 - 12, H - y1 - 28);
  // Porte vitrée à imposte
  const dx0 = 356, dx1 = 468, dy0 = 66, dy1 = 250;
  g.fillStyle = S.band; g.fillRect(dx0 - 8, dy0 - 8, dx1 - dx0 + 16, dy1 - dy0 + 8);
  g.fillStyle = '#20262b'; g.fillRect(dx0, dy0, dx1 - dx0, 26); // imposte
  e.fillStyle = '#2e2416'; e.fillRect(dx0 + 4, dy0 + 4, dx1 - dx0 - 8, 18);
  g.fillStyle = '#1c2226'; g.fillRect(dx0 + 8, dy0 + 34, dx1 - dx0 - 16, 104); // vitre de porte
  { // la nuit, la porte laisse voir une salle tamisée, plus sombre que la vitrine
    const de = e.createLinearGradient(0, dy0 + 34, 0, dy0 + 138);
    de.addColorStop(0, '#3e3020'); de.addColorStop(1, '#140e08');
    e.fillStyle = de; e.fillRect(dx0 + 8, dy0 + 34, dx1 - dx0 - 16, 104);
  }
  const gl = g.createLinearGradient(dx0, dy0 + 34, dx1, dy0 + 138);
  gl.addColorStop(0, 'rgba(170,200,220,.35)'); gl.addColorStop(0.55, 'rgba(60,80,100,.05)'); gl.addColorStop(1, 'rgba(170,200,220,.15)');
  g.fillStyle = gl; g.fillRect(dx0 + 8, dy0 + 34, dx1 - dx0 - 16, 104);
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.strokeRect(dx0 + 10, dy0 + 146, dx1 - dx0 - 20, dy1 - dy0 - 152);
  g.fillStyle = '#d6b45c'; g.fillRect(dx1 - 18, dy0 + 118, 5, 16); // poignée
  if (S.cross) for (const c of [g, e]) { c.fillStyle = '#2ecc71'; c.fillRect(dx0 + 40, dy0 + 70, 32, 10); c.fillRect(dx0 + 51, dy0 + 59, 10, 32); }
  if (S.carotte) for (const c of [g, e]) {
    c.fillStyle = '#e03a2f';
    c.beginPath(); c.moveTo(dx0 + 56, dy0 + 54); c.lineTo(dx0 + 70, dy0 + 74); c.lineTo(dx0 + 56, dy0 + 94); c.lineTo(dx0 + 42, dy0 + 74); c.closePath(); c.fill();
  }
  // Seuil
  g.fillStyle = '#5c584f'; g.fillRect(0, H - 8, W, 3);
  g.fillStyle = '#343331'; g.fillRect(0, H - 5, W, 5);
  g.restore(); e.restore();
}

export function makeShopfrontTexture(SHOPS, { reduit = false } = {}) {
  const W = CW * COLS, H = CH * ROWS;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const emi = document.createElement('canvas');
  emi.width = W; emi.height = H;
  // la lumière de la nuit (et tout l'atlas au palier Bas) à demi-définition : quatre fois moins de mémoire
  const moitie = (c) => { const d = document.createElement('canvas'); d.width = W / 2; d.height = H / 2; d.getContext('2d').drawImage(c, 0, 0, W / 2, H / 2); return d; };
  const g = canvas.getContext('2d'), e = emi.getContext('2d');
  SHOPS.forEach((S, k) => drawShop(g, e, (k % COLS) * CW, Math.floor(k / COLS) * CH, S, k));
  const tex = new THREE.CanvasTexture(reduit ? moitie(canvas) : canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const emiTex = new THREE.CanvasTexture(moitie(emi));
  emiTex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.emissive = emiTex;
  return tex;
}

// UV de la case k (marge d'un demi-texel)
export function shopCellUv(k) {
  const col = k % COLS, row = Math.floor(k / COLS);
  const u0 = col / COLS + 0.001, u1 = (col + 1) / COLS - 0.001;
  // CanvasTexture : flipY, la ligne 0 du canvas est en HAUT (v = 1)
  const v1 = 1 - row / ROWS - 0.001, v0 = 1 - (row + 1) / ROWS + 0.001;
  return [u0, u1, v0, v1];
}

// Profondeur de la vitrine (voir l'en-tête). Patch de MeshLambert /
// MeshStandard (map_fragment et emissivemap_fragment).
const GLSL = /* glsl */ `
uniform float uVitNight;
vec2 vitUv;
float vitIn;
vec3 vitRefl;
void vitrineSetup(vec2 uv, vec3 viewPos) {
  vitUv = uv; vitIn = 0.0; vitRefl = vec3(0.0);
  vec2 cellA = vec2(${COLS}.0, ${ROWS}.0);
  vec2 lc = fract(uv * cellA);
  // rectangle de la vitrine en coordonnées de case (v vers le haut)
  vec2 r0 = vec2(${(VIT.x0 / CW).toFixed(5)}, ${(1 - VIT.y1 / CH).toFixed(5)});
  vec2 r1 = vec2(${(VIT.x1 / CW).toFixed(5)}, ${(1 - VIT.y0 / CH).toFixed(5)});
  if (lc.x < r0.x || lc.x > r1.x || lc.y < r0.y || lc.y > r1.y) return;
  vitIn = 1.0;
  // repère du quad par dérivées écran : déplacement D sur le plan → ΔUV
  vec3 dp1 = dFdx(viewPos), dp2 = dFdy(viewPos);
  vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 V = normalize(-viewPos);            // surface → œil
  vec3 N = normalize(cross(dp1, dp2));
  if (dot(N, V) < 0.0) N = -N;
  float vn = max(dot(V, N), 0.12);
  float far = smoothstep(45.0, 25.0, length(viewPos)); // parallaxe de près seulement
  vec3 D = -(V - N * dot(V, N)) / vn * 0.9 * far;  // 0,9 m derrière la vitre
  float a11 = dot(dp1, dp1), a12 = dot(dp1, dp2), a22 = dot(dp2, dp2);
  float det = a11 * a22 - a12 * a12;
  vec2 off = vec2(0.0);
  if (det > 1e-14) {
    float b1 = dot(D, dp1), b2 = dot(D, dp2);
    float ka = (b1 * a22 - b2 * a12) / det, kb = (b2 * a11 - b1 * a12) / det;
    off = du1 * ka + du2 * kb;
  }
  vec2 cell0 = floor(uv * cellA) / cellA;
  vec2 q = lc + off * cellA;               // position dans la case, au fond
  // hors du fond : on voit l'embrasure (côtés, plafond, sol de la vitrine)
  vec2 e = max(r0 - q, q - r1);
  float side = step(0.0, max(e.x, e.y));
  q = clamp(q, r0 + 0.002, r1 - 0.002);
  vitUv = cell0 + q / cellA;
  vitIn = 1.0 + side;                      // 2 = embrasure
  // reflet : brume / ciel selon l'incidence, deux traits obliques
  float fres = 0.06 + 0.5 * pow(1.0 - vn, 3.0);
  float streak = smoothstep(0.035, 0.0, abs(fract((lc.x - r0.x) * 2.2 + (lc.y - r0.y) * 1.4) - 0.3)) * 0.12
               + smoothstep(0.02, 0.0, abs(fract((lc.x - r0.x) * 2.2 + (lc.y - r0.y) * 1.4) - 0.38)) * 0.07;
  vitRefl = vec3(fres + streak * (1.0 - uVitNight));
}
`;

export function vitrinePatch(night) {
  return (sh) => {
    sh.uniforms.uVitNight = night;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <map_fragment>', `
        vitrineSetup(vMapUv, -vViewPosition);
        #ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D(map, vitUv);
          if (vitIn > 1.5) sampledDiffuseColor.rgb *= 0.28; // embrasure dans l'ombre
          diffuseColor *= sampledDiffuseColor;
        #endif
        #ifdef USE_FOG
          vec3 vitSky = fogColor;
        #else
          vec3 vitSky = vec3(0.6, 0.68, 0.75);
        #endif
        if (vitIn > 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vitSky * 0.9, clamp(vitRefl.r, 0.0, 0.6));`)
      .replace('#include <emissivemap_fragment>', `
        #ifdef USE_EMISSIVEMAP
          vec4 emissiveColor = texture2D(emissiveMap, vitUv);
          if (vitIn > 1.5) emissiveColor.rgb *= 0.35;
          totalEmissiveRadiance *= emissiveColor.rgb;
        #endif`);
  };
}
