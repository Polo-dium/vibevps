// QUAIS SOUS LES RUES (23/12/2026, captures de Polo : « un mur invisible sur les
// quais », puis « je suis passé sous le quai »). Le masque d'eau a des mailles de
// 4 m tirées des polygones OSM ; une rue de quai élargie (roadfit.js) débordait de
// plusieurs mètres dessus : muret du quai en travers de la chaussée, parapet
// invisible sur la file de droite et lit du fleuve sous le bitume.
// Ici les mailles d'eau situées sous une chaussée carrossable qui LONGE la rive
// (trottoir et muret compris) sont rendues à la terre. Jamais sous un pont, ni
// pour une rue dont l'axe est loin de la rive. PUR : tools/test-quais.mjs.
const NOM = /^(quai|rue|place|cours|avenue|esplanade|montée|boulevard)\b/i;

export function rendreQuais(mask, roads, spans = [], { marge = 2.6, loin = 32 } = {}) {
  const { grid, n, res, bound } = mask, origine = grid.slice();
  const cel = (v) => Math.floor((v + bound) / res);
  const eau = (g, c, r) => c >= 0 && r >= 0 && c < n && r < n && g[r * n + c] === 1;
  // distance de la terre d'origine : vraie rive à moins de d mètres ?
  const pres = (x, z, d) => {
    const k = Math.ceil(d / res), c0 = cel(x), r0 = cel(z);
    for (let r = r0 - k; r <= r0 + k; r++) for (let c = c0 - k; c <= c0 + k; c++) {
      if (c < 0 || r < 0 || c >= n || r >= n || origine[r * n + c]) continue;
      const dx = Math.max(0, Math.abs((c + 0.5) * res - bound - x) - res / 2), dz = Math.max(0, Math.abs((r + 0.5) * res - bound - z) - res / 2);
      if (dx * dx + dz * dz <= d * d) return true;
    }
    return false;
  };
  const surPont = (x, z) => spans.some((s) => {
    const dx = x - s.cx, dz = z - s.cz;
    return Math.abs(dx * s.ax + dz * s.az) < s.half + 1 && Math.abs(-dx * s.az + dz * s.ax) < (s.wide ?? 4) + 3;
  });
  const rendues = new Set();
  let metres = 0;
  for (const road of roads) {
    // (piétonnes : seulement celles qui portent un nom de voie — les chemins
    // des bas-ports et des lacs, au ras de l'eau, restent où ils sont)
    if (road.b || road.t || (road.w < 5.5 && !(road.w >= 4.5 && NOM.test(road.n ?? '')))) continue;
    const p = road.p, half = (road.rw ?? road.w * 1.5) / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz);
      if (l < 0.5) continue;
      const nx = -dz / l, nz = dx / l, sw = road.sw?.[i / 2] ?? [2, 2], bord = half + Math.max(sw[0], sw[1]) + marge;
      for (let t = 0; t <= l; t += 1.5) {
        const x = ax + (dx * t) / l, z = az + (dz * t) / l;
        let mouille = false;
        for (let o = -bord; o <= bord && !mouille; o += 2) mouille = eau(origine, cel(x + nx * o), cel(z + nz * o));
        if (!mouille || surPont(x, z) || (eau(origine, cel(x), cel(z)) && !pres(x, z, loin))) continue;
        metres += 1.5;
        for (let o = -bord; o <= bord; o += 1.5) {
          const X = x + nx * o, Z = z + nz * o, c = cel(X), r = cel(Z);
          if (eau(grid, c, r) && !surPont(X, Z)) { grid[r * n + c] = 0; rendues.add(r * n + c); }
        }
      }
    }
  }
  // flaques enfermées entre la rue et l'ancienne rive (moins de ~600 m²)
  const vu = new Set();
  let flaques = 0;
  for (const k0 of rendues) for (const d of [1, -1, n, -n]) {
    const k1 = k0 + d;
    if (grid[k1] !== 1 || vu.has(k1)) continue;
    const pile = [k1], lac = [k1];
    vu.add(k1);
    while (pile.length && lac.length < 40) {
      const k = pile.pop();
      for (const e of [1, -1, n, -n]) if (grid[k + e] === 1 && !vu.has(k + e)) { vu.add(k + e); pile.push(k + e); lac.push(k + e); }
    }
    if (lac.length < 40) { for (const k of lac) { grid[k] = 0; } flaques++; }
  }
  return { mailles: rendues.size, metres: Math.round(metres), flaques, origine };
}
