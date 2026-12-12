import * as THREE from 'three';
import { makeRand } from './layout.js';

// MURS PEINTS (12/12/2026, « poursuivre l'amélioration de la map ») : le
// MUR DES CANUTS, plus grand trompe-l'œil d'Europe, à son vrai emplacement
// (angle boulevard des Canuts / rue Denfert-Rochereau, Croix-Rousse). La
// peinture est INVENTÉE dans l'esprit du mur (perspective de rue des pentes,
// immeubles aux grandes fenêtres de canuts, escalier central qui gravit la
// colline, habitants aux fenêtres) — pas une copie de l'œuvre de CitéCréation.
// Le mur est choisi parmi les vraies façades OSM pendant la construction des
// bâtiments (`ctx.murTargets`, cityReal.js), comme la Fresque des Lyonnais.

export const MURS = [
  { id: 'canuts', nom: 'Mur des Canuts', lat: 45.77794, lon: 4.82798, maxW: 38, maxH: 28 },
];

// Peinture procédurale (canvas 1024 × 768, hasard à graine fixe : la même
// chez tous)
function canutsTexture() {
  const W = 1024, H = 768;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const rnd = makeRand(1987);
  const VX = W * 0.5, VY = H * 0.3; // point de fuite (haut de la colline)

  // ciel peint et collines au loin
  const sky = g.createLinearGradient(0, 0, 0, VY + 40);
  sky.addColorStop(0, '#8fb6d8');
  sky.addColorStop(1, '#dfe8ec');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#b9b7a4';
  g.beginPath();
  g.moveTo(VX - 160, VY + 8);
  g.quadraticCurveTo(VX, VY - 30, VX + 160, VY + 8);
  g.fill();

  // façade en perspective : bord proche (x0) → point de fuite, n étages
  const facade = (side) => {
    const x0 = side < 0 ? 0 : W, xFar = VX + side * 120;
    const top0 = 30, bot0 = H, topF = VY - 70, botF = VY + 34;
    const lerp = (a, b, t) => a + (b - a) * t;
    const tint = side < 0 ? ['#e6c9a0', '#d9b48a', '#e9d6b5'] : ['#e8b9a0', '#f0d2b4', '#d6a98c'];
    // 5 immeubles successifs le long de la rue
    const cuts = [0, 0.38, 0.6, 0.76, 0.88, 1];
    for (let b = 0; b < 5; b++) {
      const t0 = cuts[b], t1 = cuts[b + 1];
      // profondeur → position écran (perspective : les immeubles rapetissent)
      const p = (t) => t / (t + 0.35) * 1.35;
      const xa = lerp(x0, xFar, p(t0)), xb = lerp(x0, xFar, p(t1));
      const ya0 = lerp(top0, topF, p(t0)) + (b % 2) * 18, yb0 = lerp(top0, topF, p(t1)) + (b % 2) * 18;
      const ya1 = lerp(bot0, botF, p(t0)), yb1 = lerp(bot0, botF, p(t1));
      g.fillStyle = tint[b % 3];
      g.beginPath();
      g.moveTo(xa, ya0); g.lineTo(xb, yb0); g.lineTo(xb, yb1); g.lineTo(xa, ya1);
      g.closePath(); g.fill();
      // corniche et toit de tuiles
      g.fillStyle = '#b5523a';
      g.beginPath();
      g.moveTo(xa, ya0 - 10); g.lineTo(xb, yb0 - 6); g.lineTo(xb, yb0); g.lineTo(xa, ya0);
      g.closePath(); g.fill();
      // hautes fenêtres de canuts (plafonds de 4 m pour les métiers Jacquard)
      const floors = 5, cols = Math.max(2, Math.round((xb - xa) * side * -1 / 70) || 2);
      for (let f = 0; f < floors; f++) {
        for (let c = 0; c < Math.abs(cols); c++) {
          const u0 = (c + 0.22) / Math.abs(cols), u1 = (c + 0.78) / Math.abs(cols);
          const v0 = (f + 0.18) / (floors + 0.6), v1 = (f + 0.72) / (floors + 0.6);
          const X = (u) => lerp(xa, xb, u);
          const Y = (u, v) => lerp(lerp(ya0, yb0, u) + 14, lerp(ya1, yb1, u) - (f === 0 ? 0 : 0), v);
          if (f === floors - 1) {
            // rez-de-chaussée : boutiques à store
            g.fillStyle = ['#2f5d47', '#8c2f39', '#31466b'][(b + c) % 3];
            g.beginPath();
            g.moveTo(X(u0), Y(u0, 0.84)); g.lineTo(X(u1), Y(u1, 0.84)); g.lineTo(X(u1), Y(u1, 0.88)); g.lineTo(X(u0), Y(u0, 0.88));
            g.fill();
            g.fillStyle = '#3a3a3e';
          } else {
            g.fillStyle = '#4a5560';
          }
          g.beginPath();
          g.moveTo(X(u0), Y(u0, v0)); g.lineTo(X(u1), Y(u1, v0)); g.lineTo(X(u1), Y(u1, v1)); g.lineTo(X(u0), Y(u0, v1));
          g.closePath(); g.fill();
          // volets
          g.fillStyle = '#7a8f6a';
          const sw = (u1 - u0) * 0.22;
          for (const [ua, ub] of [[u0 - sw, u0], [u1, u1 + sw]]) {
            g.beginPath();
            g.moveTo(X(ua), Y(ua, v0)); g.lineTo(X(ub), Y(ub, v0)); g.lineTo(X(ub), Y(ub, v1)); g.lineTo(X(ua), Y(ua, v1));
            g.fill();
          }
          // LE GONE (quête « Le Gone de trop ») : le même qu'à la Fresque des
          // Lyonnais — maillot vert à col rouge, cheveux roux, ballon —, à
          // une fenêtre fixe de l'immeuble de devant, côté gauche
          const theGone = side < 0 && b === 0 && f === 2 && c === 0;
          if (theGone) {
            const cx = X((u0 + u1) / 2), cy = Y((u0 + u1) / 2, v1);
            const s = Math.abs(X(u1) - X(u0)) * 0.34;
            g.fillStyle = '#2f6e4f';
            g.fillRect(cx - s * 0.62, cy - s * 1.35, s * 1.24, s * 1.35);
            g.fillStyle = '#c0392b';
            g.fillRect(cx - s * 0.62, cy - s * 1.35, s * 1.24, s * 0.18);
            g.fillStyle = '#e9c3a0';
            g.beginPath(); g.arc(cx, cy - s * 1.72, s * 0.44, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#c48a3a';
            g.beginPath(); g.ellipse(cx, cy - s * 1.98, s * 0.46, s * 0.22, 0, Math.PI, 0); g.fill();
            g.fillStyle = '#ffffff';
            g.beginPath(); g.arc(cx + s * 0.95, cy - s * 0.45, s * 0.36, 0, Math.PI * 2); g.fill();
            g.fillStyle = '#2b5fa8';
            g.beginPath(); g.arc(cx + s * 0.95, cy - s * 0.45, s * 0.14, 0, Math.PI * 2); g.fill();
          }
          // un habitant à la fenêtre une fois sur quatre
          if (f < floors - 1 && rnd() < 0.27 && !theGone) {
            const cx = X((u0 + u1) / 2), cy = Y((u0 + u1) / 2, v1);
            const s = Math.abs(X(u1) - X(u0)) * 0.32;
            g.fillStyle = ['#c0392b', '#2c6e8f', '#e0b23a', '#6b4f8a', '#3e7d4f'][Math.floor(rnd() * 5)];
            g.fillRect(cx - s * 0.6, cy - s * 1.3, s * 1.2, s * 1.3);
            g.fillStyle = '#e9c3a0';
            g.beginPath(); g.arc(cx, cy - s * 1.65, s * 0.42, 0, Math.PI * 2); g.fill();
          }
        }
      }
    }
  };
  facade(-1);
  facade(1);

  // l'escalier central qui gravit la colline
  const sx0 = W * 0.27, sx1 = W * 0.73, sTop = VY + 36;
  g.fillStyle = '#cfc4ae';
  g.beginPath();
  g.moveTo(sx0, H); g.lineTo(sx1, H); g.lineTo(VX + 34, sTop); g.lineTo(VX - 34, sTop);
  g.closePath(); g.fill();
  for (let k = 0; k < 46; k++) {
    const t = Math.pow(k / 46, 1.8); // marches de plus en plus serrées au loin
    const y = H - (H - sTop) * t;
    const hw = (sx1 - sx0) / 2 * (1 - t) + 34 * t;
    g.fillStyle = k % 2 ? '#b8ab93' : '#d8cdb8';
    g.fillRect(VX - hw, y - (1 - t) * 9, hw * 2, Math.max(1.5, (1 - t) * 9));
  }
  // rampes
  g.strokeStyle = '#2e2b28';
  g.lineWidth = 4;
  for (const sg of [-1, 1]) {
    g.beginPath();
    g.moveTo(VX + sg * (sx1 - sx0) / 2 * 0.86, H - 60);
    g.lineTo(VX + sg * 30, sTop - 14);
    g.stroke();
  }
  // passants dans l'escalier (plus petits en montant)
  for (let i = 0; i < 26; i++) {
    const t = Math.pow(rnd(), 1.4) * 0.92;
    const y = H - (H - sTop) * t - 4;
    const hw = (sx1 - sx0) / 2 * (1 - t) + 34 * t;
    const x = VX + (rnd() * 2 - 1) * hw * 0.8;
    const s = 22 * (1 - t) + 3;
    g.fillStyle = ['#c0392b', '#2c6e8f', '#e0b23a', '#6b4f8a', '#3e7d4f', '#d35400', '#34495e'][Math.floor(rnd() * 7)];
    g.fillRect(x - s * 0.35, y - s * 1.6, s * 0.7, s * 1.1);
    g.fillStyle = '#2d2d33';
    g.fillRect(x - s * 0.3, y - s * 0.5, s * 0.22, s * 0.5);
    g.fillRect(x + s * 0.08, y - s * 0.5, s * 0.22, s * 0.5);
    g.fillStyle = '#e9c3a0';
    g.beginPath(); g.arc(x, y - s * 1.85, s * 0.28, 0, Math.PI * 2); g.fill();
  }
  // grain de peinture murale
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,250,240,0.05)' : 'rgba(60,45,35,0.05)';
    g.fillRect(rnd() * W, rnd() * H, 2, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const PAINTERS = { canuts: canutsTexture };

// Distance du premier mur OSM (ctx.wallFlat) coupé par le rayon (x, z) +
// t·(dx, dz), t ∈ ]0,4 ; maxT]
function firstWall(W, x, z, dx, dz, maxT) {
  let best = maxT;
  for (let i = 0; i < W.length; i += 6) {
    const ax = W[i], az = W[i + 1], bx = W[i + 2], bz = W[i + 3];
    if (Math.max(ax, bx) < Math.min(x, x + dx * maxT) - 1 || Math.min(ax, bx) > Math.max(x, x + dx * maxT) + 1) continue;
    if (Math.max(az, bz) < Math.min(z, z + dz * maxT) - 1 || Math.min(az, bz) > Math.max(z, z + dz * maxT) + 1) continue;
    const sx = bx - ax, sz = bz - az;
    const den = dx * sz - dz * sx;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - x) * sz - (az - z) * sx) / den;
    const u = ((ax - x) * dz - (az - z) * dx) / den;
    if (t > 0.4 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best;
}

// Choisit, parmi les façades candidates proches du point GPS, celle qui
// donne sur une rue dégagée (le 1er essai tombait sur une cour de 18 m,
// invisible de la rue) : rayon le long de la normale, des deux côtés (le
// sens des contours OSM n'est pas garanti).
function pickWall(ctx, cands, onRoad) {
  const W = ctx.wallFlat ?? [];
  let best = null;
  for (const c of cands) {
    const ex = (c.x2 - c.x1) / c.len, ez = (c.z2 - c.z1) / c.len;
    const mx = (c.x1 + c.x2) / 2, mz = (c.z1 + c.z2) / 2;
    for (const sg of [1, -1]) {
      const ox = -ez * sg, oz = ex * sg;
      const free = firstWall(W, mx, mz, ox, oz, 70);
      let road = Infinity;
      for (let t = 2; t < Math.min(free, 35); t += 1.5) {
        if (onRoad(mx + ox * t, mz + oz * t)) { road = t; break; }
      }
      if (road === Infinity || free < 16) continue;
      const score = c.len + Math.min(free, 60) * 0.35 - c.dist * 0.5 - road * 0.2;
      if (!best || score > best.score) best = { ...c, ox, oz, score, free };
    }
  }
  return best;
}

// Pose les murs peints sur les façades retenues
export function buildMursPeints(ctx, onRoad) {
  const out = [];
  for (const m of MURS) {
    const fw = pickWall(ctx, ctx.murCands?.[m.id] ?? [], onRoad);
    if (!fw) continue;
    const { ox, oz } = fw;
    (ctx.murWalls ??= {})[m.id] = fw;
    const w = Math.min(fw.len - 0.4, m.maxW);
    const h = Math.min(fw.h - 0.6, m.maxH, w * 1.05);
    const mx = (fw.x1 + fw.x2) / 2, mz = (fw.z1 + fw.z2) / 2;
    const mat = new THREE.MeshLambertMaterial({ map: PAINTERS[m.id](), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mat.userData.noSeason = true;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(mx + ox * 0.08, fw.yBase + 0.2 + h / 2, mz + oz * 0.08);
    mesh.rotation.y = Math.atan2(ox, oz);
    mesh.name = 'mur-peint-' + m.id;
    mesh.receiveShadow = true;
    mesh.userData.taggable = true;
    ctx.taggables?.push(mesh);
    ctx.scene.add(mesh);
    ctx.pois?.push({ id: 'mur-' + m.id, nom: m.nom, emoji: '🖼️', x: mx + ox * 8, z: mz + oz * 8 });
    out.push(m.id);
  }
  return out;
}
