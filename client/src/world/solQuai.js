import * as THREE from 'three';
// LE SOL S'ARRÊTE AU MURET (23/12/2026, quai Fulchiron) : le maillage du sol a un
// sommet tous les 13 m et suit le masque d'eau ; entre un sommet du quai et un
// sommet du lit, le triangle faisait une PENTE qui sortait de l'eau devant le
// muret (et creusait la promenade derrière). Ici chaque case traversée par la
// ligne du muret (ctx.quayContours) est redécoupée en K × K puis COUPÉE net sur
// cette ligne : sol à plat côté terre, lit du fleuve côté eau, la pierre du muret
// ferme la marche. Tests : tools/test-sol-quai.mjs.
const K = 4, SEAU = 16, PRES = 24;
export const COUPE = 0.2; // coupe sous le couvre-mur, 20 cm côté terre

// Distance signée au muret (> 0 : terre) ; null à plus de PRES mètres.
export function indexRive(contours) {
  const seaux = new Map(), cle = (i, j) => i * 100003 + j, segs = [];
  for (const { pts, perps, sgn } of contours) for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    if (L2 < 1e-6) continue;
    const s = { ax, az, dx, dz, L2, nx: (perps[i][0] + perps[i + 1][0]) * sgn, nz: (perps[i][1] + perps[i + 1][1]) * sgn };
    segs.push(s);
    const k = cle(Math.floor((ax + dx / 2) / SEAU), Math.floor((az + dz / 2) / SEAU));
    if (seaux.has(k)) seaux.get(k).push(s); else seaux.set(k, [s]);
  }
  const lire = (x, z) => {
    const ci = Math.floor(x / SEAU), cj = Math.floor(z / SEAU);
    let best = PRES * PRES, bs = null, bt = 0;
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) for (const s of seaux.get(cle(i, j)) ?? []) {
      const t = Math.min(1, Math.max(0, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.L2));
      const ex = x - s.ax - s.dx * t, ez = z - s.az - s.dz * t, d = ex * ex + ez * ez;
      if (d < best) { best = d; bs = s; bt = t; }
    }
    if (!bs) return null;
    const px = bs.ax + bs.dx * bt, pz = bs.az + bs.dz * bt, l = Math.hypot(bs.nx, bs.nz) || 1;
    const cote = (x - px) * bs.nx + (z - pz) * bs.nz >= 0 ? 1 : -1;
    return { d: Math.sqrt(best) * cote, px, pz, nx: bs.nx / l, nz: bs.nz / l };
  };
  return { lire, segs };
}

// Distance de l'eau (x, z) au muret dans la direction (dx, dz) : on avance de la distance
// signée à chaque pas (jamais au-delà du mur). Infinity : pas de muret avant `max`.
export function auMuret(rive, x, z, dx, dz, max = 260) {
  for (let t = 0, i = 0; t < max && i < 120; i++) {
    const r = rive.lire(x + dx * t, z + dz * t);
    if (r && r.d > -0.02) return t;
    t += r ? Math.max(0.05, -r.d * 0.98) : PRES * 0.8;
  }
  return Infinity;
}

// Hauteur du sol côté terre, y compris là où le masque d'eau (mailles de 4 m)
// mord sur le quai : on la prend un peu plus loin derrière le muret.
export function hauteurTerre(H, rive, lit) {
  return (x, z, r = rive.lire(x, z)) => {
    const h = H(x, z);
    if (h > lit + 0.5 || !r) return h > lit + 0.5 ? h : 0;
    for (const k of [1, 2.5, 4, 6, 9]) {
      const g = H(r.px + r.nx * k, r.pz + r.nz * k);
      if (g > lit + 0.5) return g;
    }
    return 0;
  };
}

// Cases du PlaneGeometry traversées par le muret : Set d'indices iz * S + ix.
export function casesRive(rive, W, S) {
  const step = W / S, half = W / 2, cases = new Set();
  for (const s of rive.segs) {
    const l = Math.hypot(s.dx, s.dz), n = Math.ceil(l / 0.5), nl = Math.hypot(s.nx, s.nz) || 1;
    for (let i = 0; i <= n; i++) for (const o of [0, COUPE + 0.15]) {
      const ix = Math.floor((s.ax + (s.dx * i) / n + (s.nx / nl) * o + half) / step), iz = Math.floor((s.az + (s.dz * i) / n + (s.nz / nl) * o + half) / step);
      if (ix >= 0 && iz >= 0 && ix < S && iz < S) cases.add(iz * S + ix);
    }
  }
  return cases;
}

// Remplace les cases de la rive. À appeler après toute autre découpe du sol et
// avant computeVertexNormals. `litC` : couleur du lit. Rend { cases, poser } :
// `poser()` refait les normales des sommets ajoutés.
export function couperAuQuai(geo, { cases, rive, terre, lit, litC }) {
  const { width: W, widthSegments: S } = geo.parameters, step = W / S, N1 = S + 1, half = W / 2, M = K + 1;
  const pos = geo.attributes.position, old = pos.count, noms = Object.keys(geo.attributes).filter((k) => k !== 'normal');
  const plus = Object.fromEntries(noms.map((k) => [k, []])), idx = [], G = geo.index.array;
  for (let i = 0; i < G.length; i += 3) {
    const cx = (pos.getX(G[i]) + pos.getX(G[i + 1]) + pos.getX(G[i + 2])) / 3, cz = (pos.getZ(G[i]) + pos.getZ(G[i + 1]) + pos.getZ(G[i + 2])) / 3;
    if (!cases.has(Math.floor((cz + half) / step) * S + Math.floor((cx + half) / step))) idx.push(G[i], G[i + 1], G[i + 2]);
  }
  const grilles = new Map(), estTerre = new Uint8Array(N1 * N1);
  for (const c of cases) { const a = ((c / S) | 0) * N1 + (c % S); for (const q of [a, a + 1, a + N1, a + N1 + 1]) estTerre[q] = pos.getY(q) > lit + 0.3 ? 1 : 0; }
  let total = 0;
  const sommet = (x, y, z, A, w, eau) => {
    // poids des coins de la bonne rive seulement : le brun du lit ne déteint pas sur le quai
    const p = w.map((v, i) => (estTerre[A[i]] === (eau ? 0 : 1) ? v + 1e-4 : 0)), t = p[0] + p[1] + p[2] + p[3];
    for (const k of noms) {
      const a = geo.attributes[k], m = a.itemSize;
      if (k === 'position') { plus[k].push(x, y, z); continue; }
      for (let j = 0; j < m; j++) {
        if (k === 'color' && eau) { plus[k].push(litC[j]); continue; }
        let v = 0;
        for (let i = 0; i < 4; i++) v += (k === 'uv' || !t ? w[i] : p[i] / t) * a.array[A[i] * m + j];
        plus[k].push(v);
      }
    }
    return old + total++;
  };
  for (const c of cases) {
    const ix = c % S, iz = (c / S) | 0, x0 = -half + ix * step, z0 = -half + iz * step;
    const A = [iz * N1 + ix, iz * N1 + ix + 1, (iz + 1) * N1 + ix, (iz + 1) * N1 + ix + 1];
    const vois = [ix > 0 && cases.has(c - 1), ix < S - 1 && cases.has(c + 1), cases.has(c - S), cases.has(c + S)];
    const d = new Float32Array(M * M), y = new Float32Array(M * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const u = i / K, v = j / K, x = x0 + u * step, z = z0 + v * step, r = rive.lire(x, z), q = j * M + i;
      const coin = (i === 0 || i === K) && (j === 0 || j === K);
      const w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      d[q] = r ? r.d - COUPE : estTerre[A[w.indexOf(Math.max(...w))]] ? PRES : -PRES;
      if (Math.abs(d[q]) < 0.02) d[q] = d[q] < 0 ? -0.02 : 0.02;
      const droit = (i === 0 && !vois[0]) || (i === K && !vois[1]) || (j === 0 && !vois[2]) || (j === K && !vois[3]);
      // bord partagé avec une case restée grande : sa ligne droite (aucune fente)
      if (coin && estTerre[A[(j ? 2 : 0) + (i ? 1 : 0)]]) y[q] = pos.getY(A[(j ? 2 : 0) + (i ? 1 : 0)]);
      else if (droit && !coin && A.every((a, n) => !w[n] || estTerre[a])) y[q] = w.reduce((s, p, n) => s + p * pos.getY(A[n]), 0);
      else y[q] = terre(x, z, r);
    }
    grilles.set(c, y);
    const deja = new Map();
    const prendre = (a, b, eau) => { // b : null = nœud a ; sinon coupe entre a et b (a < b)
      const k = (a * 64 + (b ?? 63)) * 2 + eau;
      if (deja.has(k)) return deja.get(k);
      const t = b === null ? 0 : d[a] / (d[a] - d[b]), e = b ?? a;
      const u = ((a % M) * (1 - t) + (e % M) * t) / K, v = (((a / M) | 0) * (1 - t) + ((e / M) | 0) * t) / K;
      const s = sommet(x0 + u * step, eau ? lit : y[a] * (1 - t) + y[e] * t, z0 + v * step, A, [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v], eau);
      deja.set(k, s);
      return s;
    };
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
      const q = j * M + i;
      for (const T of [[q, q + M, q + 1], [q + M, q + M + 1, q + 1]]) for (const eau of [0, 1]) {
        const dedans = (n) => (d[n] > 0) === !eau, f = [];
        for (let e = 0; e < 3; e++) {
          const a = T[e], b = T[(e + 1) % 3];
          if (dedans(a)) f.push(prendre(a, null, eau));
          if (dedans(a) !== dedans(b)) f.push(prendre(Math.min(a, b), Math.max(a, b), eau));
        }
        for (let e = 1; e + 1 < f.length; e++) idx.push(f[0], f[e], f[e + 1]);
      }
    }
  }
  for (const k of noms) {
    const a = geo.attributes[k], tab = new Float32Array((old + total) * a.itemSize);
    tab.set(a.array); tab.set(plus[k], old * a.itemSize);
    geo.setAttribute(k, new THREE.BufferAttribute(tab, a.itemSize));
    plus[k].length = 0;
  }
  geo.deleteAttribute('normal');
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  // hauteur du sol côté terre dans une case coupée (meshHeightFn de greens.js)
  geo.userData.quai = {
    n: cases.size, sommets: total,
    lire: (c, u, v) => {
      const g = grilles.get(c);
      if (!g) return null;
      const i = Math.min(K - 1, Math.max(0, Math.floor(u * K))), j = Math.min(K - 1, Math.max(0, Math.floor(v * K))), q = j * M + i;
      u = u * K - i; v = v * K - j;
      return u + v <= 1 ? g[q] + (g[q + 1] - g[q]) * u + (g[q + M] - g[q]) * v : g[q + M + 1] + (g[q + M] - g[q + M + 1]) * (1 - u) + (g[q + 1] - g[q + M + 1]) * (1 - v);
    },
  };
  return function poser() {
    const p = geo.attributes.position, n = geo.attributes.normal;
    for (let i = old; i < p.count; i++) {
      if (p.getY(i) <= lit + 0.01) { n.setXYZ(i, 0, 1, 0); continue; }
      const x = p.getX(i), z = p.getZ(i), dx = (terre(x + 1.5, z) - terre(x - 1.5, z)) / 3, dz = (terre(x, z + 1.5) - terre(x, z - 1.5)) / 3, l = 1 / Math.hypot(dx, 1, dz);
      n.setXYZ(i, -dx * l, l, -dz * l);
    }
  };
}
