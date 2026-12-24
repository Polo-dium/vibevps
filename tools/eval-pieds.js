// AUDIT DU PIED DES FAÇADES (banc-photos --eval=tools/eval-pieds.js) : pour chaque
// travée de chaque mur extérieur dégagé, écart entre le sol DESSINÉ devant (60 cm)
// et le pied du rez-de-chaussée peint. > 0 : enterré ; < 0 : il flotte.
(async () => {
  const { ctx } = window.__game;
  // (adresse du module partagé telle que Vite la sert)
  const adresse = (await (await fetch('/src/world/quartiersWar.js')).text()).match(/"([^"]*shared\/quartiers\.js[^"]*)"/)[1];
  const { quartierAt } = await import(/* @vite-ignore */ adresse);
  const { isDoorCell } = await import('/src/world/portes.js');
  const { balconSeeds, partyTest } = await import('/src/world/balcons.js');
  const L = ctx.auditMurs, party = partyTest(ctx);
  const q8 = (v) => Math.floor(Math.fround(Math.fround(Math.fround(v) * 255) + 0.5));
  const sol = (x, z) => { ctx.solY = -1e9; const a = ctx.terrainHeight(x, z), b = ctx.greenHeight?.(x, z) ?? a; ctx.solY = undefined; return Math.max(0, a, b); };
  const occ = ctx.occAt ?? (() => 0);
  const T = {}, noter = (cat, q, e, x, z, extra) => {
    const t = (T[cat] ??= { n: 0, enterre25: 0, enterre60: 0, enterre120: 0, flotte25: 0, flotte60: 0, parQ: {}, pires: [] });
    t.n++;
    if (e > 0.25) t.enterre25++; if (e > 0.6) t.enterre60++; if (e > 1.2) t.enterre120++;
    if (e < -0.25) t.flotte25++; if (e < -0.6) t.flotte60++;
    const p = (t.parQ[q] ??= [0, 0]); p[0]++; if (Math.abs(e) > 0.25) p[1]++;
    if (Math.abs(e) > 0.6) t.pires.push([+e.toFixed(2), Math.round(x), Math.round(z), ...extra]);
  };
  // pied d'une travée : wBase, ou le tableau des pieds par travée s'il existe
  const PAS = ctx.auditPieds ? 16 : 15, F = ctx.auditPieds; // (15 valeurs par mur avant le 23/12/2026)
  const pied = (i, k) => (F && L[i + 15] >= 0 ? F[L[i + 15] + 2 * (L[i + 11] < 0 ? k : 0)] : L[i + 4]);
  for (let i = 0; i < L.length; i += PAS) {
    const x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3], nx = L[i + 7], nz = L[i + 8];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 2 || party(x1, z1, x2, z2)) continue;
    const col = { r: L[i + 12], g: L[i + 13], b: L[i + 14] }, c8 = [q8(col.r), q8(col.g), q8(col.b)], [, f2] = balconSeeds(col);
    const n = Math.max(1, Math.round(len / 3));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      if (occ(x + nx * 2, z + nz * 2) === 1 || ctx.waterMask?.isWater(x + nx * 2, z + nz * 2)) continue;
      const e = sol(x + nx * 0.6, z + nz * 0.6) - pied(i, k), q = quartierAt(x, z), extra = [+len.toFixed(0), +nx.toFixed(2), +nz.toFixed(2)];
      noter('travee', q, e, x, z, extra);
      if (occ(x + nx * 4, z + nz * 4) === 2 || occ(x + nx * 2, z + nz * 2) === 2) noter('sur-rue', q, e, x, z, extra);
      if (L[i + 11] < 0 && isDoorCell(k, c8, f2)) noter('porte', q, e, x, z, extra);
    }
  }
  for (const f of ctx.shopFronts ?? []) if (f.y != null && occ(f.x + f.nx * 2, f.z + f.nz * 2) !== 1) noter('devanture', quartierAt(f.x, f.z), sol(f.x + f.nx * 0.6, f.z + f.nz * 0.6) - f.y, f.x, f.z, [+f.w.toFixed(1), +f.nx.toFixed(2), +f.nz.toFixed(2), f.kind]);
  for (const c of Object.keys(T)) {
    const t = T[c]; t.pires.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
    // pires espacés de 60 m
    const g = []; for (const p of t.pires) { if (g.length >= 14) break; if (g.every((o) => Math.hypot(o[1] - p[1], o[2] - p[2]) > 60)) g.push(p); }
    t.pires = g.map(String);
    t.parQ = Object.fromEntries(Object.entries(t.parQ).sort((a, b) => b[1][1] - a[1][1]).slice(0, 12).map(([q, [n, m]]) => [q, `${m}/${n}`]));
  }
  T.murs = ctx.mursStats;
  return T;
})()
