// GÉOMÉTRIE DE LA CARTE (touche M) — relevée UNE fois après la construction
// de la ville OSM, rangée à plat (Float32Array) : emprises des immeubles,
// rues (classe, voie rapide, pont, nom), espaces verts, voies ferrées, tram,
// escaliers et allées des parcs, plus les étiquettes fixes (ponts, montées,
// arrêts de tram). Les données OSM d'origine peuvent ensuite être libérées
// (piège mémoire du 17/12/2026 : rien ne garde osmData en vie ici).

function packLines(list, get) {
  let n = 0, pts = 0;
  for (const it of list) { const p = get(it); if (p && p.length >= 4) { n++; pts += p.length; } }
  const xy = new Float32Array(pts), st = new Uint32Array(n + 1), box = new Float32Array(n * 4);
  let k = 0, o = 0;
  const src = [];
  for (const it of list) {
    const p = get(it);
    if (!p || p.length < 4) continue;
    st[k] = o;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i], z = p[i + 1];
      xy[o++] = x; xy[o++] = z;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    box[k * 4] = x0; box[k * 4 + 1] = z0; box[k * 4 + 2] = x1; box[k * 4 + 3] = z1;
    src.push(it);
    k++;
  }
  st[n] = o;
  return { n, xy, st, box, src };
}

// Largeur physique approchée d'une classe de rue (m) : à l'écran, la rue
// garde sa vraie largeur dès qu'on zoome
export const ROAD_M = { 3: 3, 4.5: 6, 5.5: 8, 7: 11, 8: 15 };

export function packMapGeo(data, ctx) {
  const flat = (p) => (Array.isArray(p?.[0]) ? p.flat() : p);
  const geo = {};
  const bld = packLines(data.buildings ?? [], (b) => (b.sousSol ? null : flat(b.p)));
  geo.bld = { n: bld.n, xy: bld.xy, st: bld.st, box: bld.box, h: Float32Array.from(bld.src, (b) => b.h ?? 12) }; // (h : maquette de coco.png)
  const roads = packLines(data.roads ?? [], (r) => (r.t ? null : flat(r.p)));
  geo.roads = {
    n: roads.n, xy: roads.xy, st: roads.st, box: roads.box,
    w: Float32Array.from(roads.src, (r) => r.w ?? 5.5),
    // 1 voie rapide, 2 pont, 4 sens unique
    f: Uint8Array.from(roads.src, (r) => (r.m ? 1 : 0) | (r.b ? 2 : 0) | (r.o ? 4 : 0)),
    names: roads.src.map((r) => r.n ?? r.nomPlaque ?? null),
  };
  const KG = { g: 0, w: 1, p: 2, c: 3, a: 4, j: 5, glacier: 6, eau: 7 };
  const greens = packLines(data.greens ?? [], (g) => flat(g.p));
  geo.greens = { n: greens.n, xy: greens.xy, st: greens.st, box: greens.box, k: Uint8Array.from(greens.src, (g) => KG[g.k] ?? 0) };
  // traits : 0 rail, 1 tram, 2 allée de parc, 3 escalier, 4 remontée mécanique, 5 piste de ski, 6 torrent
  const lines = [];
  for (const r of data.rails ?? []) if (!r.t) lines.push([0, r.p]);
  for (const t of data.trams ?? []) if (!t.t) lines.push([1, t.p]);
  for (const a of data.paths ?? []) lines.push([2, a.p]);
  for (const s of data.steps ?? []) lines.push([3, s.p, s.n]);
  for (const a of data.aerialways ?? []) lines.push([4, a.p, a.n]);
  for (const p of data.pistes ?? []) if (p.k === 'downhill' || p.k === 'sled') lines.push([5, p.p, p.n]);
  for (const r of data.rivers ?? []) lines.push([6, r.p]);
  const L = packLines(lines, (l) => flat(l[1]));
  geo.lines = { n: L.n, xy: L.xy, st: L.st, box: L.box, k: Uint8Array.from(L.src, (l) => l[0]), names: L.src.map((l) => l[2] ?? null) };
  // ponts nommés (étiquettes le long du tablier)
  const br = packLines((data.bridges ?? []).filter((b) => b.n), (b) => flat(b.p));
  geo.bridges = { n: br.n, xy: br.xy, st: br.st, box: br.box, names: br.src.map((b) => b.n) };
  // zones piétonnes + place Bellecour (rectangle tourné de la ville)
  const pl = [];
  for (const z of data.plazas ?? []) pl.push(flat(z.p));
  const R = ctx.bellecourRect, rot = ctx.belleRot;
  if (R && rot) pl.push([[R.minX, R.minZ], [R.maxX, R.minZ], [R.maxX, R.maxZ], [R.minX, R.maxZ]].flatMap(([x, z]) => rot.apply(x, z)));
  const P = packLines(pl, (p) => p);
  geo.plazas = { n: P.n, xy: P.xy, st: P.st, box: P.box };
  geo.tram = (data.tramStops ?? []).filter((s) => s[2]).map((s) => [s[0], s[1], s[2]]);
  geo.bound = data.bound ?? ctx.worldBound ?? 3000;
  return geo;
}

// Index de recherche fixe (rues, ponts, montées, arrêts) : un point par nom
export function streetIndex(geo) {
  const out = [];
  const best = new Map();
  const add = (pack, i, name, kind) => {
    if (!name) return;
    const a = pack.st[i], b = pack.st[i + 1];
    let len = 0;
    for (let k = a; k + 3 < b; k += 2) len += Math.hypot(pack.xy[k + 2] - pack.xy[k], pack.xy[k + 3] - pack.xy[k + 1]);
    const key = kind + name;
    const cur = best.get(key);
    // milieu du plus long tronçon qui porte le nom
    if (!cur || len > cur.len) {
      const m = a + (((b - a) / 2) & ~1);
      best.set(key, { nom: name, x: pack.xy[m], z: pack.xy[m + 1], kind, len });
    }
  };
  if (geo.roads) for (let i = 0; i < geo.roads.n; i++) add(geo.roads, i, geo.roads.names[i], 'rue');
  if (geo.bridges) for (let i = 0; i < geo.bridges.n; i++) add(geo.bridges, i, geo.bridges.names[i], 'pont');
  if (geo.lines) for (let i = 0; i < geo.lines.n; i++) if (geo.lines.k[i] === 3) add(geo.lines, i, geo.lines.names[i], 'montée');
  for (const v of best.values()) out.push(v);
  for (const [x, z, nom] of geo.tram ?? []) if (!out.some((o) => o.kind === 'tram' && o.nom === nom)) out.push({ nom, x, z, kind: 'tram' });
  return out;
}
