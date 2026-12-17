import * as THREE from 'three';
import { roadHalf } from './roadfit.js';

// VOIES EN TRANCHÉE (16/12/2026, audit des voies). Dans les 7e et 8e
// arrondissements, plusieurs lignes traversent les quartiers en contrebas :
// les rues restent au niveau des immeubles et passent sur de petits ponts
// (OSM : rue `bridge` au-dessus de la voie, sans rampe autour). Le jeu les
// croisait à niveau (voitures et trains au même endroit) ou montait la voie
// au-dessus de la rue. Ici :
//   - trenchWeights : la profondeur suit la VOIE (distance le long du réseau
//     ferré depuis chaque pont, Dijkstra sur les ways reliées par un nœud
//     commun) — une ligne qui passe AU-DESSUS (pont ferroviaire, sans nœud
//     commun) n'est pas entraînée dans le trou ; poids 1 jusqu'à FLAT m du
//     pont, puis remontée douce sur RAMP m ;
//   - buildTranchees : murs de soutènement le long du faisceau (le mur entre
//     deux voies voisines est retiré), fond de ballast, muret + collision au
//     bord, tablier de chaque rue qui franchit (sous-face, rives, garde-corps),
//     sol du quartier PERCÉ au-dessus (masque relu par le shader du terrain),
//     et ctx.terrainHeight : le fond de la tranchée, sauf sur le tablier pour
//     qui est dessus (ctx.solY, cf. passagesSup.js).

export const DEPTH = 7.7;   // dessus du ballast sous le niveau de la rue
const FLAT = 150, RAMP = 360;
const RT = 3.3;             // demi-largeur de la tranchée autour d'une voie
const RM = 3.0;             // demi-largeur du trou dans le sol (sous le mur)
const SOL = -1e9;           // ctx.solY « au niveau de la rue » (rail.js, rues)

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function trenchWeights(ctx, ways) {
  const src = ctx.railPointsTranchee ?? [];
  if (!src.length) return null;
  // échantillons tous les 2 m le long de chaque way
  const X = [], Z = [], way = [], adj = [];
  const vtx = new Map(); // nœuds OSM (sommets d'origine) → échantillons
  const link = (a, b, d) => { adj[a].push(b, d); adj[b].push(a, d); };
  const first = [];
  ways.forEach((w, wi) => {
    const p = w.p;
    let prev = -1;
    first.push(X.length);
    for (let i = 0; i + 1 < p.length; i += 2) {
      const x = p[i], z = p[i + 1];
      if (prev >= 0) {
        const x0 = X[prev], z0 = Z[prev], L = Math.hypot(x - x0, z - z0), n = Math.max(1, Math.ceil(L / 2));
        for (let k = 1; k <= n; k++) {
          const id = X.length;
          X.push(x0 + ((x - x0) * k) / n); Z.push(z0 + ((z - z0) * k) / n); way.push(wi); adj.push([]);
          link(prev, id, L / n);
          prev = id;
        }
      } else {
        prev = X.length;
        X.push(x); Z.push(z); way.push(wi); adj.push([]);
      }
      const key = Math.round(x * 4) * 1e6 + Math.round(z * 4);
      const l = vtx.get(key);
      if (l) { for (const o of l) link(o, prev, 0); l.push(prev); } else vtx.set(key, [prev]);
    }
  });
  const N = X.length;
  const C = 8, grid = new Map();
  for (let i = 0; i < N; i++) {
    const k = Math.floor(X[i] / C) * 65536 + Math.floor(Z[i] / C);
    (grid.get(k) ?? grid.set(k, []).get(k)).push(i);
  }
  const near = (x, z, r, fn) => {
    for (let gx = Math.floor((x - r) / C); gx <= Math.floor((x + r) / C); gx++)
      for (let gz = Math.floor((z - r) / C); gz <= Math.floor((z + r) / C); gz++)
        for (const i of grid.get(gx * 65536 + gz) ?? []) fn(i);
  };
  // Dijkstra (tas binaire) depuis les points de franchissement
  const dist = new Float64Array(N).fill(Infinity); // (Float32 : arrondi + arêtes nulles = boucle sans fin)
  const heap = [];
  const push = (i, d) => {
    heap.push([d, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  for (const [x, z] of src) near(x, z, 2.5, (i) => {
    const d = Math.hypot(X[i] - x, Z[i] - z);
    if (d < 2.5 && d < dist[i]) { dist[i] = d; push(i, d); }
  });
  const MAXD = FLAT + RAMP;
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i] || d > MAXD) continue;
    const a = adj[i];
    for (let k = 0; k < a.length; k += 2) {
      const j = a[k], nd = d + a[k + 1];
      if (nd < dist[j]) { dist[j] = nd; push(j, nd); }
    }
  }
  const W = new Float32Array(N);
  for (let i = 0; i < N; i++) W[i] = dist[i] <= FLAT ? 1 : 1 - sm((dist[i] - FLAT) / RAMP);
  // MÉMOIRE (17/12/2026) : wAt ne lit que les échantillons de poids > 0 et
  // le premier voisin de chacun. Graphe et tas vidés (fermetures gardées en
  // vie par le rail), grille refaite sans les échantillons à poids nul.
  const nxt = new Int32Array(N);
  for (let i = 0; i < N; i++) nxt[i] = adj[i][0] ?? -1;
  adj.length = 0; heap.length = 0; vtx.clear();
  for (const [k, l] of grid) {
    const f = l.filter((i) => W[i] > 0);
    if (f.length) grid.set(k, f); else grid.delete(k);
  }
  // poids au point (x, z), sur la voie la plus proche (dans le sens donné si
  // connu : une voie qui croise par-dessus n'hérite pas du poids)
  const wAt = (x, z, ux, uz) => {
    let best = 2.6, w = 0;
    near(x, z, 2.6, (i) => {
      if (W[i] <= 0) return;
      const d = Math.hypot(X[i] - x, Z[i] - z);
      if (d >= best) return;
      if (ux !== undefined) {
        // direction de la voie à cet échantillon
        const j = nxt[i];
        if (j < 0) return;
        const dx = X[j] - X[i], dz = Z[j] - Z[i], l = Math.hypot(dx, dz);
        if (l > 0.01 && Math.abs(dx * ux + dz * uz) / l < 0.8) return;
      }
      best = d; w = W[i];
    });
    return w;
  };
  let n = 0;
  for (let i = 0; i < N; i++) if (W[i] > 0.99) n++;
  return { wAt, metres: n * 2 };
}

// ------------------------------------------------------------------ décor
export function buildTranchees(ctx, arcs, { th, onWalk, data, stone }) {
  // tronçons de voie en contrebas (2 m)
  const pieces = [];
  arcs.forEach((r, ai) => {
    const { a, prof } = r;
    for (let d = 0; d < a.L - 0.01; d += 2) {
      const d1 = Math.min(a.L, d + 2);
      const [ax, az] = a.at(d), [bx, bz] = a.at(d1);
      const ya = prof.y(d), yb = prof.y(d1), ga = th(ax, az), gb = th(bx, bz);
      if (ga - ya < 0.2 && gb - yb < 0.2) continue;
      if (prof.over((d + d1) / 2)) continue;
      pieces.push({ ax, az, bx, bz, ya, yb, ga, gb, ai });
    }
  });
  if (!pieces.length) return null;
  const C = 10, grid = new Map();
  let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
  pieces.forEach((p, pi) => {
    X0 = Math.min(X0, p.ax, p.bx); X1 = Math.max(X1, p.ax, p.bx); Z0 = Math.min(Z0, p.az, p.bz); Z1 = Math.max(Z1, p.az, p.bz);
    for (let gx = Math.floor((Math.min(p.ax, p.bx) - RT) / C); gx <= Math.floor((Math.max(p.ax, p.bx) + RT) / C); gx++)
      for (let gz = Math.floor((Math.min(p.az, p.bz) - RT) / C); gz <= Math.floor((Math.max(p.az, p.bz) + RT) / C); gz++) {
        const k = gx * 65536 + gz;
        (grid.get(k) ?? grid.set(k, []).get(k)).push(pi);
      }
  });
  X0 -= RT + 2; X1 += RT + 2; Z0 -= RT + 2; Z1 += RT + 2;
  // fond de tranchée au point (null hors de la tranchée)
  const floorAt = (x, z, r = RT, skipArc = -1) => {
    const cell = grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C));
    if (!cell) return null;
    let best = r, y = null;
    for (const pi of cell) {
      const p = pieces[pi];
      if (p.ai === skipArc) continue;
      const vx = p.bx - p.ax, vz = p.bz - p.az, l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - p.ax) * vx + (z - p.az) * vz) / l2));
      const d = Math.hypot(p.ax + vx * t - x, p.az + vz * t - z);
      if (d < best) { best = d; y = p.ya + (p.yb - p.ya) * t; }
    }
    return y;
  };

  const pos = [], col = [];
  const quad = (a, b, c2, d, ca, cb = ca, cc = cb, cd = ca) => {
    pos.push(...a, ...b, ...c2, ...a, ...c2, ...d);
    col.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd);
  };
  // murs de soutènement en pierre de taille (même appareil que les remblais
  // de rail.js), uv en mètres : u le long du mur, v en hauteur
  const wPos = [], wCol = [], wUv = [];
  const wallQuad = (a, b, c2, d, ua, ub, ca, cb = ca, cc = cb, cd = ca) => {
    wPos.push(...a, ...b, ...c2, ...a, ...c2, ...d);
    wCol.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd);
    const S = 2.4;
    wUv.push(ua / S, a[1] / S, ub / S, b[1] / S, ub / S, c2[1] / S, ua / S, a[1] / S, ub / S, c2[1] / S, ua / S, d[1] / S);
  };
  const C_WALL = [0.74, 0.71, 0.66], C_CAP = [0.84, 0.82, 0.78], C_FLOOR = [0.24, 0.23, 0.21], C_UNDER = [0.4, 0.39, 0.37];
  const W_STONE = [0.86, 0.84, 0.8];
  const k_ = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  // -------------------------------------------------------- tabliers des rues
  const decks = [];
  // (et la plateforme du tram : il franchit la voie sur le même pont)
  const trams = (data.trams ?? []).filter((t) => !t.t && t.p?.length >= 4).map((t) => ({ p: t.p, tram: true }));
  for (const r of [...(data.roads ?? []), ...trams]) {
    const hw = r.tram ? 4.2 : Math.min(9, roadHalf(r) + 2.4);
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      if (Math.max(ax, bx) < X0 || Math.min(ax, bx) > X1 || Math.max(az, bz) < Z0 || Math.min(az, bz) > Z1) continue;
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      // portions du tronçon au-dessus de la tranchée (axe, et les deux rives)
      let t0 = Infinity, t1 = -Infinity;
      for (let t = 0; t <= L; t += 0.5) {
        const x = ax + ux * t, z = az + uz * t;
        for (const v of [-hw, 0, hw]) {
          if (floorAt(x - uz * v, z + ux * v, RT + 0.3) != null) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
        }
      }
      if (t0 > t1) continue;
      t0 = Math.max(0, t0 - 1.2); t1 = Math.min(L, t1 + 1.2);
      let fl = Infinity;
      for (let t = t0; t <= t1; t += 1) for (const v of [-hw, 0, hw]) {
        const f = floorAt(ax + ux * t - uz * v, az + uz * t + ux * v, RT + 0.3);
        if (f != null) fl = Math.min(fl, f);
      }
      if (!Number.isFinite(fl)) fl = -1e9;
      // franchit-il vraiment une voie (pont) ou longe-t-il la tranchée ?
      let crosses = false;
      for (let t = t0; t <= t1 && !crosses; t += 0.5) {
        const f = floorAt(ax + ux * t, az + uz * t, 0.8);
        if (f != null) crosses = true;
      }
      decks.push({ ax, az, ux, uz, t0, t1, hw, fl, crosses, L });
    }
  }
  const onDeck = (x, z) => decks.some((d) => {
    const dx = x - d.ax, dz = z - d.az, u = dx * d.ux + dz * d.uz, v = -dx * d.uz + dz * d.ux;
    return u >= d.t0 && u <= d.t1 && Math.abs(v) <= d.hw + 0.4;
  });
  for (const d of decks) {
    const P = (u, v, y) => [d.ax + d.ux * u - d.uz * v, y, d.az + d.uz * u + d.ux * v];
    const gA = th(d.ax + d.ux * d.t0, d.az + d.uz * d.t0), gB = th(d.ax + d.ux * d.t1, d.az + d.uz * d.t1);
    const v0 = -d.hw, v1 = d.hw, o = 0.3;
    // sous-face à 1,1 m, jamais sous le fond (pied de rampe, tranchée peu profonde)
    const uA = Math.max(gA - 1.1, d.fl + 0.05), uB = Math.max(gB - 1.1, d.fl + 0.05);
    // dessus (sous la chaussée : bouche le trou du sol entre trottoirs)
    quad(P(d.t0, v0, gA + 0.02), P(d.t1, v0, gB + 0.02), P(d.t1, v1, gB + 0.02), P(d.t0, v1, gA + 0.02), [0.5, 0.49, 0.47]);
    // sous-face
    quad(P(d.t0, v1 + o, uA), P(d.t1, v1 + o, uB), P(d.t1, v0 - o, uB), P(d.t0, v0 - o, uA), C_UNDER);
    for (const sg of [-1, 1]) {
      // rue qui LONGE la tranchée (sa chaussée déborde sur l'emprise) : un
      // seul garde-corps, côté voies — l'autre côté reste ouvert sur le trottoir
      if (!d.crosses) {
        const tm = (d.t0 + d.t1) / 2, [ex, , ez] = P(tm, sg * d.hw, 0);
        if (floorAt(ex, ez, RT + 0.3) == null) continue;
      }
      const vi = sg * d.hw, vo = sg * (d.hw + o);
      // garde-corps : face intérieure, chaperon, rive extérieure jusqu'à la sous-face
      quad(P(d.t0, vi, gA), P(d.t1, vi, gB), P(d.t1, vi, gB + 1.0), P(d.t0, vi, gA + 1.0), k_(C_WALL, 0.9));
      quad(P(d.t0, vi, gA + 1.0), P(d.t1, vi, gB + 1.0), P(d.t1, vo, gB + 1.0), P(d.t0, vo, gA + 1.0), C_CAP);
      quad(P(d.t0, vo, gA + 1.0), P(d.t1, vo, gB + 1.0), P(d.t1, vo, uB), P(d.t0, vo, uA), C_WALL, C_WALL, k_(C_WALL, 0.8), k_(C_WALL, 0.8));
      // bouts du garde-corps
      for (const [t, g, u] of [[d.t0, gA, uA], [d.t1, gB, uB]]) quad(P(t, vi, g + 1.0), P(t, vo, g + 1.0), P(t, vo, u), P(t, vi, u), k_(C_WALL, 0.85));
      const [x0, , z0] = P(d.t0, sg * (d.hw + o / 2), 0), [x1, , z1] = P(d.t1, sg * (d.hw + o / 2), 0);
      ctx.colliders.push({ minX: Math.min(x0, x1) - 0.2, maxX: Math.max(x0, x1) + 0.2, minZ: Math.min(z0, z1) - 0.2, maxZ: Math.max(z0, z1) + 0.2,
        minY: Math.min(uA, uB), maxY: Math.max(gA, gB) + 1.0, seg: [x0, z0, x1, z1] });
    }
  }

  // ------------------------------------------------- murs, muret, fond
  let murs = 0;
  for (const p of pieces) {
    const L = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1;
    const nx = -(p.bz - p.az) / L, nz = (p.bx - p.ax) / L;
    // fond (ballast autour et entre les voies)
    quad([p.ax - nx * RT, p.ya + 0.01, p.az - nz * RT], [p.bx - nx * RT, p.yb + 0.01, p.bz - nz * RT],
      [p.bx + nx * RT, p.yb + 0.01, p.bz + nz * RT], [p.ax + nx * RT, p.ya + 0.01, p.az + nz * RT], C_FLOOR);
    for (const sg of [-1, 1]) {
      const ax = p.ax + nx * RT * sg, az = p.az + nz * RT * sg, bx = p.bx + nx * RT * sg, bz = p.bz + nz * RT * sg;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      // mur intérieur à un faisceau : une autre voie en contrebas tout près
      if (floorAt(mx, mz, RT - 0.15, p.ai) != null) continue;
      const ga = th(ax, az), gb = th(bx, bz);
      if (ga - p.ya < 0.2 && gb - p.yb < 0.2) continue;
      murs++;
      const deck = onDeck(mx, mz);
      const ha = deck ? 0 : 0.9;
      // mur de soutènement (+ muret au-dessus hors tablier), pied assombri
      const ua = (ax * (p.bx - p.ax) + az * (p.bz - p.az)) / L, ub = ua + L;
      wallQuad([ax, p.ya - 0.1, az], [bx, p.yb - 0.1, bz], [bx, gb + ha, bz], [ax, ga + ha, az], ua, ub, k_(W_STONE, 0.55), k_(W_STONE, 0.55), W_STONE, W_STONE);
      if (!deck) {
        const ox = nx * 0.3 * sg, oz = nz * 0.3 * sg;
        quad([ax, ga + ha, az], [bx, gb + ha, bz], [bx + ox, gb + ha, bz + oz], [ax + ox, ga + ha, az + oz], C_CAP);
        quad([ax + ox, ga + ha, az + oz], [bx + ox, gb + ha, bz + oz], [bx + ox, gb - 0.05, bz + oz], [ax + ox, ga - 0.05, az + oz], C_WALL);
      }
      const cx0 = ax + nx * 0.15 * sg, cz0 = az + nz * 0.15 * sg, cx1 = bx + nx * 0.15 * sg, cz1 = bz + nz * 0.15 * sg;
      ctx.colliders.push({ minX: Math.min(cx0, cx1) - 0.2, maxX: Math.max(cx0, cx1) + 0.2, minZ: Math.min(cz0, cz1) - 0.2, maxZ: Math.max(cz0, cz1) + 0.2,
        minY: Math.min(p.ya, p.yb) - 0.2, maxY: deck ? Math.max(ga, gb) - 1.1 : Math.max(ga, gb) + ha, seg: [cx0, cz0, cx1, cz1] });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0xd6d0c4 }));
  mesh.name = 'tranchees';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  if (wPos.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    wg.computeVertexNormals();
    const wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ vertexColors: true, map: stone ?? null, side: THREE.DoubleSide }));
    wm.name = 'tranchees-murs';
    wm.castShadow = true;
    wm.receiveShadow = true;
    ctx.scene.add(wm);
  }

  // ------------------------------------------ trou dans le sol du quartier
  const RES = 1;
  const MW = Math.ceil((X1 - X0) / RES), MH = Math.ceil((Z1 - Z0) / RES);
  const mask = new Uint8Array(MW * MH);
  for (const p of pieces) {
    const i0 = Math.max(0, Math.floor((Math.min(p.ax, p.bx) - RM - X0) / RES)), i1 = Math.min(MW - 1, Math.ceil((Math.max(p.ax, p.bx) + RM - X0) / RES));
    const j0 = Math.max(0, Math.floor((Math.min(p.az, p.bz) - RM - Z0) / RES)), j1 = Math.min(MH - 1, Math.ceil((Math.max(p.az, p.bz) + RM - Z0) / RES));
    const vx = p.bx - p.ax, vz = p.bz - p.az, l2 = vx * vx + vz * vz || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = X0 + (i + 0.5) * RES, z = Z0 + (j + 0.5) * RES;
      const t = Math.max(0, Math.min(1, ((x - p.ax) * vx + (z - p.az) * vz) / l2));
      if (Math.hypot(p.ax + vx * t - x, p.az + vz * t - z) < RM) mask[j * MW + i] = 255;
    }
  }
  const tex = new THREE.DataTexture(mask, MW, MH, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const tm = ctx.terrainMesh;
  if (tm?.material) {
    const mat = tm.material;
    const U = { uTrMask: { value: tex }, uTrBox: { value: new THREE.Vector4(X0, Z0, MW * RES, MH * RES) } };
    const patch = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vTrXZ;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvTrXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uTrMask;\nuniform vec4 uTrBox;\nvarying vec2 vTrXZ;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{
  vec2 tuv = (vTrXZ - uTrBox.xy) / uTrBox.zw;
  if (tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0 && texture2D(uTrMask, tuv).r > 0.5) discard;
}`);
    };
    const prev = mat.userData.shaderPatch;
    const chained = prev ? (sh) => { prev(sh); patch(sh); } : patch;
    mat.userData.shaderPatch = chained;
    mat.userData.shaderPatchKey = (mat.userData.shaderPatchKey ?? '') + '|tranchee';
    mat.onBeforeCompile = chained;
    mat.customProgramCacheKey = () => 'terrain' + mat.userData.shaderPatchKey;
    mat.needsUpdate = true;
  }

  // ----------------------------------------------------- sol praticable
  const prevH = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    const nv = prevH(x, z);
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return nv;
    const sy = ctx.solY;
    if (sy === SOL) return nv; // au niveau de la rue (voies, rubans de rue)
    const f = floorAt(x, z, RT - 0.05);
    if (f == null || f > nv - 0.2) return nv;
    if (onDeck(x, z)) {
      // sur le tablier, sauf pour qui est déjà en bas
      if (sy === undefined || sy > nv - 2.5) return nv;
    }
    return f;
  };
  ctx.tranchees = { pieces: pieces.length, murs, tabliers: decks.length, longes: decks.filter((d) => !d.crosses).map((d) => [Math.round(d.ax), Math.round(d.az), Math.round(d.t1 - d.t0)]), triangles: (pos.length + wPos.length) / 9 };
  return ctx.tranchees;
}
