// Remise à l'échelle d'une carte lyon-osm.json EN MÉMOIRE (données pures,
// lu par le client, le serveur et tools/rescale-osm.mjs). Toutes les
// grandeurs du fichier sont linéaires en SCALE (plan) et H_SCALE (hauteurs) :
// plan × k = scale / ancien : bâtiments (p, holes), rues (p), ponts (p),
// marches (p, w), espaces verts (p), allées (p, w), zones piétonnes (p), fleuves (minX, maxX, w, baseCx, half, center), polygones
// d'eau, collines (cx, cz, rx, rz), relief (res, half), bound, confluenceZ,
// poi ; hauteurs × kh : bâtiments (h), collines (ry, cap), relief (seul le
// diviseur `scale` change). road.w et bridge.w restent des CLASSES de voie.
// Renvoie true si la carte a changé. Idempotent (champs scale / hScale).
export function rescaleOsm(d, scale = 1, hScale = 1) {
  const s0 = d.scale ?? 0.5, h0 = d.hScale ?? 0.6;
  const k = scale / s0, kh = hScale / h0;
  if (Math.abs(k - 1) < 1e-9 && Math.abs(kh - 1) < 1e-9) return false;
  const r1 = (v) => Math.round(v * 10) / 10;
  const flat = (p) => p.map((v) => r1(v * k));
  for (const b of d.buildings ?? []) {
    b.p = flat(b.p);
    if (b.holes) b.holes = b.holes.map(flat);
    if (b.h != null) b.h = r1(b.h * kh);
  }
  for (const r of d.roads ?? []) r.p = flat(r.p);
  for (const b of d.bridges ?? []) b.p = flat(b.p);
  for (const st of d.steps ?? []) { st.p = flat(st.p); if (st.w != null) st.w = r1(st.w * k); }
  for (const t of d.trams ?? []) t.p = flat(t.p);
  // espaces verts et allées des parcs (11/12/2026)
  for (const g of d.greens ?? []) g.p = flat(g.p);
  for (const a of d.paths ?? []) { a.p = flat(a.p); if (a.w != null) a.w = r1(a.w * k); }
  // zones piétonnes (15/12/2026)
  for (const z of d.plazas ?? []) z.p = flat(z.p);
  // voies ferrées et quais de gare (11/12/2026)
  for (const r of d.rails ?? []) r.p = flat(r.p);
  for (const q of d.platforms ?? []) q.p = flat(q.p);
  for (const st of [...(d.tramStops ?? []), ...(d.busStops ?? [])]) { st[0] = r1(st[0] * k); st[1] = r1(st[1] * k); }
  for (const w of d.water ?? []) {
    for (const f of ['minX', 'maxX', 'w', 'baseCx', 'half']) if (w[f] != null) w[f] = r1(w[f] * k);
    if (w.center) w.center = w.center.map(([z, x]) => [r1(z * k), r1(x * k)]);
  }
  d.waterPolys = (d.waterPolys ?? []).map((ring) => ring.map(([x, z]) => [r1(x * k), r1(z * k)]));
  for (const h of d.hills ?? []) {
    for (const f of ['cx', 'cz', 'rx', 'rz']) if (h[f] != null) h[f] = r1(h[f] * k);
    for (const f of ['ry', 'cap']) if (h[f] != null) h[f] = r1(h[f] * kh);
  }
  if (d.relief) {
    d.relief.res *= k;
    d.relief.half *= k;
    d.relief.scale /= kh; // hauteur = valeur / scale : × kh sans réencoder
  }
  if (d.bound != null) d.bound = Math.ceil(d.bound * k);
  if (d.confluenceZ != null) d.confluenceZ = r1(d.confluenceZ * k);
  for (const [name, v] of Object.entries(d.poi ?? {})) if (Array.isArray(v)) d.poi[name] = v.map((c) => r1(c * k));
  d.scale = scale;
  d.hScale = hScale;
  return true;
}
