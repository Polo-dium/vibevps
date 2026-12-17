// GRILLE D'OCCUPATION DES JARDINS (17/12/2026, chargement) — fonction PURE,
// sans three.js : elle tourne dans un worker (occupation.worker.js) pendant
// que le fil principal bâtit les immeubles, les rues et les places, et sert
// de repli sur le fil principal. Résultat IDENTIQUE à l'ancienne
// `occupancy` de jardins.js (tools/test-occupation.mjs) : 0 libre, 1 bâti
// (+1 maille autour), 2 rue / trottoir.
//
// Entrée « paquet » (tableaux à plat, transférables) :
//   bp : Float64Array des sommets des bâtiments (x, z…), bo : Int32Array des
//        débuts (nb + 1) — bâtiments enterrés déjà écartés ;
//   rp : Float64Array des sommets des rues, ro : Int32Array des débuts,
//   rr : Float64Array du rayon de chaque rue (demi-chaussée + trottoir − 0,2) ;
//   bound, res.

export function packOccupation(data, bound, res, rayon) {
  let nb = 0, lb = 0;
  for (const b of data.buildings) if (!b.sousSol) { nb++; lb += b.p.length; }
  const bp = new Float64Array(lb), bo = new Int32Array(nb + 1);
  let k = 0, i = 0;
  for (const b of data.buildings) {
    if (b.sousSol) continue;
    bo[i++] = k;
    bp.set(b.p, k);
    k += b.p.length;
  }
  bo[i] = k;
  let lr = 0;
  for (const r of data.roads) lr += r.p.length;
  const rp = new Float64Array(lr), ro = new Int32Array(data.roads.length + 1), rr = new Float64Array(data.roads.length);
  k = 0; i = 0;
  for (const r of data.roads) {
    ro[i] = k;
    rr[i] = rayon(r);
    rp.set(r.p, k);
    k += r.p.length;
    i++;
  }
  ro[i] = k;
  return { bp, bo, rp, ro, rr, bound, res };
}

export function occupancyGrid({ bp, bo, rp, ro, rr, bound, res }) {
  const n = Math.ceil((2 * bound) / res);
  const g = new Uint8Array(n * n);
  const ci = (x) => Math.floor((x + bound) / res);
  // bâtiments : remplissage par rangées (+1 maille de part et d'autre)
  const xs = [];
  for (let bi = 0; bi + 1 < bo.length; bi++) {
    const s = bo[bi], e = bo[bi + 1];
    let z0 = Infinity, z1 = -Infinity;
    for (let i = s + 1; i < e; i += 2) { z0 = Math.min(z0, bp[i]); z1 = Math.max(z1, bp[i]); }
    for (let r = Math.max(0, ci(z0)); r <= Math.min(n - 1, ci(z1)); r++) {
      const z = -bound + (r + 0.5) * res;
      xs.length = 0;
      for (let i = s, j = e - 2; i < e; j = i, i += 2) {
        const za = bp[j + 1], zb = bp[i + 1];
        if ((za <= z && zb > z) || (zb <= z && za > z)) xs.push(bp[j] + ((bp[i] - bp[j]) * (z - za)) / (zb - za));
      }
      xs.sort((a, c) => a - c);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        for (let c = Math.max(0, ci(xs[q]) - 1); c <= Math.min(n - 1, ci(xs[q + 1]) + 1); c++) g[r * n + c] = 1;
      }
    }
  }
  // rues : disque d'échantillons au pas de la grille autour de chaque point
  // (tous les mètres). Les décalages du disque sont les mêmes valeurs que
  // l'ancienne double boucle (dx, dz de −r à r par pas de res) : on calcule
  // les colonnes et rangées une fois par point, et un point qui retombe sur
  // les mêmes colonnes ET rangées que le précédent ne marque rien de neuf.
  const dv = [];
  let pair = new Uint8Array(0);
  let cols = new Int32Array(0), rows = new Int32Array(0), pc = new Int32Array(0), pr = new Int32Array(0);
  for (let ri = 0; ri < rr.length; ri++) {
    const r = rr[ri];
    dv.length = 0;
    for (let d = -r; d <= r; d += res) dv.push(d);
    const m = dv.length;
    if (pair.length < m * m) {
      pair = new Uint8Array(m * m);
      cols = new Int32Array(m); rows = new Int32Array(m); pc = new Int32Array(m); pr = new Int32Array(m);
    }
    let any = false;
    for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) {
      const on = dv[a] * dv[a] + dv[b] * dv[b] > r * r ? 0 : 1;
      pair[a * m + b] = on;
      if (on) any = true;
    }
    if (!any) continue;
    let first = true;
    const s = ro[ri], e = ro[ri + 1];
    for (let i = s; i + 3 < e; i += 2) {
      const x1 = rp[i], z1 = rp[i + 1], x2 = rp[i + 2], z2 = rp[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.ceil(len / 1));
      for (let t = 0; t <= k; t++) {
        const x = x1 + ((x2 - x1) * t) / k, z = z1 + ((z2 - z1) * t) / k;
        let same = !first;
        for (let a = 0; a < m; a++) {
          const c = Math.floor((x + dv[a] + bound) / res), rw = Math.floor((z + dv[a] + bound) / res);
          if (c !== pc[a] || rw !== pr[a]) same = false;
          cols[a] = c; rows[a] = rw;
        }
        if (same) continue;
        first = false;
        for (let a = 0; a < m; a++) { pc[a] = cols[a]; pr[a] = rows[a]; }
        for (let a = 0; a < m; a++) {
          const c = cols[a];
          if (c < 0 || c >= n) continue;
          for (let b = 0; b < m; b++) {
            if (!pair[a * m + b]) continue;
            const rw = rows[b];
            if (rw < 0 || rw >= n) continue;
            const q = rw * n + c;
            if (g[q] === 0) g[q] = 2;
          }
        }
      }
    }
  }
  return { g, n };
}
