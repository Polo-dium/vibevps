// Graphe du GUIDAGE (world/guide.js) : nœuds = points des tracés OSM empaquetés
// par ui/mapGeo.js (rues hors voies rapides, allées, escaliers), arêtes le long
// des tracés. Module PUR (bancs Node : tools/test-guide.mjs).

export function buildGraph(geo) {
  const ids = new Map();
  const xs = [], zs = [];
  const edges = []; // paires (a, b, longueur) à plat
  const node = (x, z) => {
    const k = Math.round(x * 2) * 1e5 + Math.round(z * 2);
    let i = ids.get(k);
    if (i === undefined) { i = xs.length; ids.set(k, i); xs.push(x); zs.push(z); }
    return i;
  };
  const addPack = (p, keep) => {
    if (!p) return;
    for (let i = 0; i < p.n; i++) {
      if (!keep(i)) continue;
      let prev = -1;
      for (let k = p.st[i]; k < p.st[i + 1]; k += 2) {
        const n = node(p.xy[k], p.xy[k + 1]);
        if (prev >= 0 && prev !== n) edges.push(prev, n, Math.hypot(xs[n] - xs[prev], zs[n] - zs[prev]));
        prev = n;
      }
    }
  };
  addPack(geo.roads, (i) => !(geo.roads.f[i] & 1)); // pas sur les voies rapides
  addPack(geo.lines, (i) => geo.lines.k[i] >= 2); // allées et escaliers
  let N = xs.length;
  // composantes (union-find) : les allées des parcs et bien des escaliers ne
  // partagent aucun point avec les rues — chaque bout de réseau isolé est
  // raccordé au point le plus proche d'un autre réseau (≤ 15 m)
  const par = new Int32Array(N).map((_, i) => i);
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const deg0 = new Uint16Array(N);
  for (let e = 0; e < edges.length; e += 3) { par[find(edges[e])] = find(edges[e + 1]); deg0[edges[e]]++; deg0[edges[e + 1]]++; }
  const C0 = 15, g0 = new Map();
  for (let i = 0; i < N; i++) {
    const k = Math.floor(xs[i] / C0) * 1e5 + Math.floor(zs[i] / C0);
    let a = g0.get(k); if (!a) g0.set(k, (a = [])); a.push(i);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) {
      if (deg0[i] > 1) continue; // bouts seulement
      const ri = find(i);
      let best = -1, bd = C0 * C0;
      const gx = Math.floor(xs[i] / C0), gz = Math.floor(zs[i] / C0);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const n of g0.get((gx + a) * 1e5 + gz + b) ?? []) {
          if (find(n) === ri) continue;
          const d = (xs[n] - xs[i]) ** 2 + (zs[n] - zs[i]) ** 2;
          if (d < bd) { bd = d; best = n; }
        }
      }
      if (best >= 0) { edges.push(i, best, Math.sqrt(bd)); par[find(i)] = find(best); deg0[i]++; }
    }
  }
  // le plus grand réseau : on y accroche départ et arrivée
  const size = new Map();
  for (let i = 0; i < N; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1); }
  let mainR = -1, mainS = 0;
  for (const [r, sz] of size) if (sz > mainS) { mainS = sz; mainR = r; }
  const main = new Uint8Array(N);
  for (let i = 0; i < N; i++) main[i] = find(i) === mainR ? 1 : 0;
  const deg = new Uint32Array(N + 1);
  for (let e = 0; e < edges.length; e += 3) { deg[edges[e]]++; deg[edges[e + 1]]++; }
  const off = new Uint32Array(N + 1);
  for (let i = 0; i < N; i++) off[i + 1] = off[i] + deg[i];
  const to = new Uint32Array(off[N]), len = new Float32Array(off[N]);
  const fill = off.slice(0, N);
  for (let e = 0; e < edges.length; e += 3) {
    const a = edges[e], b = edges[e + 1], l = edges[e + 2];
    to[fill[a]] = b; len[fill[a]++] = l;
    to[fill[b]] = a; len[fill[b]++] = l;
  }
  // grille de recherche du nœud le plus proche (cases de 40 m)
  const C = 40, grid = new Map();
  for (let i = 0; i < N; i++) {
    const k = Math.floor(xs[i] / C) * 1e5 + Math.floor(zs[i] / C);
    let a = grid.get(k);
    if (!a) grid.set(k, (a = []));
    a.push(i);
  }
  const nearest = (x, z) => {
    let best = -1, bd = Infinity;
    const gx = Math.floor(x / C), gz = Math.floor(z / C);
    for (let r = 0; r <= 8 && best < 0; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const n of grid.get((gx + i) * 1e5 + gz + j) ?? []) {
          if (!main[n]) continue;
          const d = (xs[n] - x) ** 2 + (zs[n] - z) ** 2;
          if (d < bd) { bd = d; best = n; }
        }
      }
    }
    return best;
  };
  return { N, xs: Float32Array.from(xs), zs: Float32Array.from(zs), off, to, len, nearest, mainSize: mainS };
}

export function astar(G, s, t) {
  const { N, xs, zs, off, to, len } = G;
  const g = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [], hf = [];
  const h = (n) => Math.hypot(xs[n] - xs[t], zs[n] - zs[t]);
  const push = (n, f) => {
    let i = heap.length;
    heap.push(n); hf.push(f);
    while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; }
    heap[i] = n; hf[i] = f;
  };
  const pop = () => {
    const top = heap[0], n = heap.pop(), f = hf.pop(), L = heap.length;
    if (L) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= L) break;
        if (c + 1 < L && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= f) break;
        heap[i] = heap[c]; hf[i] = hf[c]; i = c;
      }
      heap[i] = n; hf[i] = f;
    }
    return top;
  };
  g[s] = 0; push(s, h(s));
  let guard = 0;
  while (heap.length && guard++ < 400000) {
    const c = pop();
    if (c === t) break;
    if (closed[c]) continue;
    closed[c] = 1;
    for (let e = off[c]; e < off[c + 1]; e++) {
      const n = to[e], ng = g[c] + len[e];
      if (ng < g[n]) { g[n] = ng; came[n] = c; push(n, ng + h(n)); }
    }
  }
  if (!Number.isFinite(g[t])) return null;
  const out = [];
  for (let n = t; n >= 0; n = came[n]) out.push([xs[n], zs[n]]);
  return out.reverse();
}

