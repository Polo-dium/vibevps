// VRAIS TOITS DE LYON (17/12/2026, suite des arbres LiDAR : « s'approcher de
// Google Earth, en plus net », Polo). Données : volumes de toiture 3D 2018 de
// la Métropole de Lyon (Licence Ouverte 2.0, « Métropole de Lyon »), traités
// par tools/lidar/toits-jeu.py → client/public/toits.bin :
//   - hauteur de FAÇADE réelle (gouttière) de chaque immeuble OSM — les
//     deux tiers des hauteurs OSM étaient inventées (15 à 23 m au hasard) ;
//   - toit PLAT ou EN PENTE, et pour les toits en pente les PANS : squelette
//     droit de l'îlot (immeubles mitoyens de hauteur voisine réunis) découpé
//     par l'emprise — faîtages le long des rues, croupes aux angles, noues
//     vers les cours, pas de croupe contre un mur mitoyen. Chaque sommet porte
//     sa hauteur au-dessus de la gouttière.
// Le jeu retrouve l'immeuble par son centre (moyenne des sommets, au
// décimètre) et son nombre de sommets : si la carte OSM change, les immeubles
// qui ne correspondent plus gardent l'ancien toit. `?notoits` coupe.
import * as THREE from 'three';

export function chargerToits() {
  if (typeof location !== 'undefined' && /[?&]notoits\b/.test(location.search)) return Promise.resolve(null);
  return fetch('/toits.bin')
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((buf) => (buf ? lireToits(buf) : null))
    .catch(() => null);
}

// clé = SOMME des sommets au décimètre (entière : les coordonnées OSM sont
// au décimètre) et leur nombre
export const cleToit = (sx10, sz10, n) => sx10 + ',' + sz10 + ',' + n;

// clé d'un immeuble du fichier OSM (b.p = [x, z, x, z…])
export function cleBatiment(b) {
  const p = b.p, n = p.length >> 1;
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) { x += p[2 * i]; z += p[2 * i + 1]; }
  return cleToit(Math.round(x * 10), Math.round(z * 10), n);
}

// Pans rangés à plat : rec.fi = indices de tous les pans bout à bout,
// rec.fo = début de chaque pan (nf + 1 valeurs) — pas un tableau par pan
// (140 000 petits objets)
export function lireToits(buf) {
  const dv = new DataView(buf);
  const tag = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  // TOI4 = TOI3 + couleur relevée sur l'orthophoto 2023 (4 octets)
  if (tag !== 'TOI3' && tag !== 'TOI4') return null;
  const avecCouleur = tag === 'TOI4';
  const n = dv.getUint32(4, true);
  const map = new Map();
  let o = 8, pentes = 0;
  for (let i = 0; i < n; i++) {
    const sx = dv.getInt32(o, true), sz = dv.getInt32(o + 4, true);
    const np = dv.getUint16(o + 8, true);
    const cx = sx / 10 / np, cz = sz / 10 / np;
    const h = dv.getUint16(o + 10, true) / 100;
    const c = dv.getUint8(o + 12) * 0.03;
    const s = dv.getUint8(o + 13) / 100;
    o += 14;
    let rgb = null;
    if (avecCouleur) {
      if (dv.getUint8(o)) rgb = [dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)];
      o += 4;
    }
    const nv = dv.getUint16(o, true);
    o += 2;
    const x = new Float32Array(nv), z = new Float32Array(nv), y = new Float32Array(nv);
    let qx = 0, qz = 0;
    for (let k = 0; k < nv; k++) {
      qx += dv.getInt16(o, true);
      qz += dv.getInt16(o + 2, true);
      x[k] = cx + qx / 50;
      z[k] = cz + qz / 50;
      y[k] = dv.getUint8(o + 4) * 0.03;
      o += 5;
    }
    const nf = dv.getUint16(o, true);
    o += 2;
    const large = nv >= 256;
    // première passe : taille totale des indices
    let tot = 0, oo = o;
    for (let f = 0; f < nf; f++) { const kk = dv.getUint8(oo); tot += kk; oo += 1 + kk * (large ? 2 : 1); }
    const fi = new Uint16Array(tot), fo = new Uint16Array(nf + 1);
    let w = 0;
    for (let f = 0; f < nf; f++) {
      const kk = dv.getUint8(o++);
      fo[f] = w;
      for (let j = 0; j < kk; j++) {
        if (large) { fi[w++] = dv.getUint16(o, true); o += 2; } else fi[w++] = dv.getUint8(o++);
      }
    }
    fo[nf] = w;
    const rec = { h, c, s, x, z, y, fi, fo, rgb, pente: nf > 0 };
    if (rec.pente) pentes++;
    map.set(cleToit(sx, sz, np), rec);
  }
  map.stats = { immeubles: n, pentes };
  return map;
}

// Toit en pente d'un immeuble dans les accumulateurs de sa tuile de ville
// (tile.sp / suv / sc / sa : même matériau que les pans de roofs.js, atlas
// des tuiles ou du zinc), + pignons et marches le long des murs mitoyens
// (tile.wp : mur aveugle de la façade). Retourne { yTop } (faîtage).
export function toitReel(tile, rec, rings, y1, { roofColor, wallColor, zinc, aretes = null }) {
  const { x, z, y, fi, fo } = rec;
  let yTop = y1;
  for (let k = 0; k < y.length; k++) yTop = Math.max(yTop, y1 + y[k]);
  const atlas = zinc ? 2 / 3 : 1 / 3;
  const top = roofColor.clone().multiplyScalar(zinc ? 0.82 : 0.92);
  const v2 = [], bords = aretes && !zinc ? new Map() : null; // bords : arête partagée → pan déjà vu (tuiles faîtières, faitages.js)
  for (let nf = 0; nf + 1 < fo.length; nf++) {
    const f = fi.subarray(fo[nf], fo[nf + 1]);
    if (f.length < 3) continue;
    // plan du pan : direction de plus grande pente (pour les rangs de tuiles)
    let gx = 0, gz = 0, gy = 0;
    {
      const a = f[0];
      let best = 0;
      for (let i = 1; i + 1 < f.length; i++) {
        const b = f[i], c = f[i + 1];
        const ux = x[b] - x[a], uy = y[b] - y[a], uz = z[b] - z[a];
        const vx = x[c] - x[a], vy = y[c] - y[a], vz = z[c] - z[a];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz);
        if (l > best) { best = l; gx = nx / l; gy = ny / l; gz = nz / l; }
      }
      if (gy < 0) { gx = -gx; gy = -gy; gz = -gz; }
    }
    const plat = gy > 0.995;
    if (bords) for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length], k = a < b ? a * 65536 + b : b * 65536 + a, v = bords.get(k); if (!v) { bords.set(k, [gx, gy, gz, plat]); continue; }
      if (v[3] && plat) continue; let mx = 0, my = 0, mz = 0; for (const q of f) { mx += x[q]; my += y[q]; mz += z[q]; } mx = mx / f.length - x[a]; my = my / f.length - y[a]; mz = mz / f.length - z[a];
      if (v[0] * mx + v[1] * my + v[2] * mz > -0.05 || v[0] * gx + v[1] * gy + v[2] * gz > 0.985 || Math.hypot(x[a] - x[b], z[a] - z[b]) < 0.6) continue; // (creux : une noue, pas d'arête ; ou presque à plat)
      aretes.push(x[a], y1 + y[a], z[a], x[b], y1 + y[b], z[b], roofColor.r * 0.62, roofColor.g * 0.6, roofColor.b * 0.58);
    }
    // tuiles : rangs le long de la gouttière (perpendiculaires à la pente)
    let ex = 1, ez = 0;
    const gh = Math.hypot(gx, gz);
    if (!plat && gh > 1e-4) { ex = -gz / gh; ez = gx / gh; } else {
      // pan plat (terrasson) : rangs parallèles au plus long côté
      let best = 0;
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        const l = Math.hypot(x[b] - x[a], z[b] - z[a]);
        if (l > best) { best = l; ex = (x[b] - x[a]) / l; ez = (z[b] - z[a]) / l; }
      }
    }
    const pente = plat ? 1 : 1 / Math.max(0.2, gy); // longueur réelle le long de la pente
    const col = plat ? top : roofColor;
    v2.length = 0;
    for (const i of f) v2.push(new THREE.Vector2(x[i], z[i]));
    let tr;
    try { tr = THREE.ShapeUtils.triangulateShape(v2, []); } catch { continue; }
    for (const [ia, ib, ic] of tr) {
      let A = f[ia], B = f[ib], C = f[ic];
      // normale vers le ciel
      if ((z[B] - z[A]) * (x[C] - x[A]) - (x[B] - x[A]) * (z[C] - z[A]) < 0) [B, C] = [C, B];
      for (const q of [A, B, C]) {
        tile.sp.push(x[q], y1 + y[q], z[q]);
        tile.sc.push(col.r, col.g, col.b);
        const u = (x[q] * ex + z[q] * ez) / (zinc ? 1 : 2);
        const w = (-x[q] * ez + z[q] * ex) * pente / (zinc ? 1 : 1.6);
        tile.suv.push(u, w);
        tile.sa.push(atlas);
      }
    }
  }

  // Pignons et marches : là où le toit, le long d'un mur, monte au-dessus de
  // la gouttière (mur mitoyen : le pan continue chez le voisin, plus bas ou
  // de même hauteur — caché dans ce cas). Profil = sommets du toit posés sur
  // le mur (à 4 cm près), triés le long du mur.
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
      const L = Math.hypot(x2 - x1, z2 - z1);
      if (L < 0.1) continue;
      const dx = (x2 - x1) / L, dz = (z2 - z1) / L;
      const prof = [];
      let haut = false;
      for (let k = 0; k < x.length; k++) {
        const ex2 = x[k] - x1, ez2 = z[k] - z1;
        const t = ex2 * dx + ez2 * dz;
        if (t < -0.05 || t > L + 0.05) continue;
        if (Math.abs(-ex2 * dz + ez2 * dx) > 0.04) continue;
        prof.push([Math.max(0, Math.min(L, t)), y[k]]);
        if (y[k] > 0.05) haut = true;
      }
      if (!haut) continue;
      prof.sort((a, b) => a[0] - b[0]);
      if (prof[0][0] > 0.05) prof.unshift([0, 0]);
      if (prof[prof.length - 1][0] < L - 0.05) prof.push([L, 0]);
      for (let k = 0; k + 1 < prof.length; k++) {
        const [ta, ya] = prof[k], [tb, yb] = prof[k + 1];
        if (tb - ta < 0.01 || (ya < 0.02 && yb < 0.02)) continue;
        const ax = x1 + dx * ta, az = z1 + dz * ta, bx = x1 + dx * tb, bz = z1 + dz * tb;
        tile.wp.push(ax, y1, az, bx, y1, bz, bx, y1 + yb, bz, ax, y1, az, bx, y1 + yb, bz, ax, y1 + ya, az);
        tile.wuv.push(-0.9, -0.9, -0.6, -0.9, -0.6, -0.6, -0.9, -0.9, -0.6, -0.6, -0.9, -0.6);
        for (let q = 0; q < 6; q++) tile.wc.push(wallColor.r, wallColor.g, wallColor.b);
      }
    }
  }
  return { yTop, reel: true, inset: null };
}

// Hauteur du toit au-dessus de la gouttière en (x, z) : pan qui contient le
// point (contour en xz), plan passant par trois de ses sommets ; null dehors.
export function hauteurToit(rec, px, pz) {
  const { x, z, y, fi, fo } = rec;
  for (let nf = 0; nf + 1 < fo.length; nf++) {
    const f = fi.subarray(fo[nf], fo[nf + 1]);
    let dedans = false;
    for (let i = 0, j = f.length - 1; i < f.length; j = i++) {
      const xi = x[f[i]], zi = z[f[i]], xj = x[f[j]], zj = z[f[j]];
      if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) dedans = !dedans;
    }
    if (!dedans) continue;
    const a = f[0];
    for (let i = 1; i + 1 < f.length; i++) {
      const b = f[i], c = f[i + 1];
      const d = (z[b] - z[c]) * (x[a] - x[c]) + (x[c] - x[b]) * (z[a] - z[c]);
      if (Math.abs(d) < 1e-6) continue;
      const l1 = ((z[b] - z[c]) * (px - x[c]) + (x[c] - x[b]) * (pz - z[c])) / d;
      const l2 = ((z[c] - z[a]) * (px - x[c]) + (x[a] - x[c]) * (pz - z[c])) / d;
      return l1 * y[a] + l2 * y[b] + (1 - l1 - l2) * y[c];
    }
  }
  return null;
}

// Sol praticable sur les toits en pente : à qui a les pieds à moins de 1,2 m
// sous la surface (ctx.solY, comme la dalle de Perrache), le toit est le sol.
// liste = [{ rec, y1 }], index par cases de 32 m.
export function toitsPraticables(ctx, liste) {
  if (!liste.length) return;
  const C = 32, grille = new Map();
  for (const r of liste) {
    const { x, z } = r.rec;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < x.length; i++) {
      x0 = Math.min(x0, x[i]); x1 = Math.max(x1, x[i]);
      z0 = Math.min(z0, z[i]); z1 = Math.max(z1, z[i]);
    }
    r.box = [x0, x1, z0, z1];
    for (let gx = Math.floor(x0 / C); gx <= Math.floor(x1 / C); gx++) {
      for (let gz = Math.floor(z0 / C); gz <= Math.floor(z1 / C); gz++) {
        const k = gx * 100003 + gz;
        let l = grille.get(k);
        if (!l) grille.set(k, (l = []));
        l.push(r);
      }
    }
  }
  const prev = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    const g = prev(x, z);
    const s = ctx.solY;
    if (s === undefined || s < -1e8) return g;
    const l = grille.get(Math.floor(x / C) * 100003 + Math.floor(z / C));
    if (!l) return g;
    let best = g;
    for (const r of l) {
      const [x0, x1, z0, z1] = r.box;
      if (x < x0 || x > x1 || z < z0 || z > z1 || r.y1 > s + 1.2) continue;
      const h = hauteurToit(r.rec, x, z);
      if (h !== null && r.y1 + h <= s + 1.2 && r.y1 + h > best) best = r.y1 + h;
    }
    return best;
  };
  ctx.toitsPentus = liste.length;
}

// Couleur de toit relevée sur l'orthophoto 2023 (sRGB 0-255, médiane des
// pixels de l'emprise hors ombres et reflets) → couleur du jeu. La photo
// aérienne est voilée (brume, recul) : saturation relevée de 25 %. Zinc ou
// ardoise = gris ou bleuté peu saturé.
const _hsl = {};
export function couleurPhoto(rgb, k = { sat: 1.35, lum: 1.04 }) {
  const c = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  c.getHSL(_hsl, THREE.SRGBColorSpace);
  const zinc = _hsl.s < 0.13 || (_hsl.h > 0.42 && _hsl.h < 0.8 && _hsl.s < 0.35);
  c.setHSL(_hsl.h, Math.min(1, _hsl.s * k.sat), Math.min(0.85, _hsl.l * k.lum), THREE.SRGBColorSpace);
  return { couleur: c, zinc };
}
