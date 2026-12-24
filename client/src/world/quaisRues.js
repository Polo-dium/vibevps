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

// LIT À SEC (24/12/2026, captures de Polo : bouquinistes au-dessus de l'eau, passerelle
// du Palais de Justice arrêtée avant le quai). Le lit des fleuves est « consolidé » le
// long d'une ligne centrale lissée (reinforceRiverWater) : il débordait de 4 à 18 m sur
// la rive par endroits, là où la nappe d'eau, elle, suit le contour OSM — on voyait le
// fond brun entre l'eau et le muret, et tout ce qui se pose au bord de l'eau (boîtes,
// passerelles) tombait dedans. Les mailles que le contour ne couvre pas à 80 % sont
// rendues à la terre : le muret est au bord de l'eau, jamais derrière. Fleuves
// seulement (les lacs ont leur bordure), et pas dans le prolongement du Rhône au sud
// de la carte. `axes` : [{ cx(z), half, zMin, zMax }].
export function rendreLitSec(mask, polys, axes, { couvert = 0.8, large = 120, fleuve = 1800, garde = null } = {}) {
  const { grid, n, res, bound } = mask, SUB = 4, part = new Float32Array(n * n);
  const lignes = new Map(); // ligne de balayage → intervalles d'eau
  const bassin = new Uint8Array(n * n); // mailles d'un petit plan d'eau (darse, lac) et leur bord : intactes
  for (const ring of polys) {
    const xs = new Map(), m = ring.length;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const petit = Math.max(x1 - x0, z1 - z0) < fleuve;
    for (let i = 0; i < m; i++) {
      let [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % m];
      if (az === bz) continue;
      if (az > bz) [ax, az, bx, bz] = [bx, bz, ax, az];
      // lignes z = -bound + (k + 0,5) × res / SUB comprises dans [az ; bz[
      const k0 = Math.max(0, Math.ceil(((az + bound) * SUB) / res - 0.5)), k1 = Math.min(n * SUB - 1, Math.ceil(((bz + bound) * SUB) / res - 0.5) - 1);
      for (let k = k0; k <= k1; k++) {
        const x = ax + ((bx - ax) * (-bound + ((k + 0.5) * res) / SUB - az)) / (bz - az);
        if (xs.has(k)) xs.get(k).push(x); else xs.set(k, [x]);
      }
    }
    for (const [k, l] of xs) {
      l.sort((a, b) => a - b);
      const t = lignes.get(k) ?? lignes.set(k, []).get(k);
      for (let i = 0; i + 1 < l.length; i += 2) {
        t.push([l[i], l[i + 1]]);
        if (!petit) continue;
        const r = Math.floor(k / SUB), a = Math.max(0, Math.floor((l[i] + bound) / res) - 1), b = Math.min(n - 1, Math.floor((l[i + 1] + bound) / res) + 1);
        for (let q = Math.max(0, r - 1); q <= Math.min(n - 1, r + 1); q++) bassin.fill(1, q * n + a, q * n + b + 1);
      }
    }
  }
  for (const [k, t] of lignes) {
    t.sort((a, b) => a[0] - b[0]);
    const ligne = Math.floor(k / SUB) * n;
    let fin = -Infinity;
    for (const [a0, b] of t) {
      const a = (Math.max(a0, fin) + bound) / res, z = (b + bound) / res; // en mailles, chevauchements comptés une fois
      fin = Math.max(fin, b);
      for (let c = Math.max(0, Math.floor(a)); c < n && c < z; c++) part[ligne + c] += Math.max(0, Math.min(z, c + 1) - Math.max(a, c)) / SUB;
    }
  }
  let mailles = 0;
  for (const { cx, half, zMin = -bound, zMax = bound } of axes) {
    for (let r = Math.max(0, Math.floor((zMin + bound) / res)); r < n && -bound + (r + 0.5) * res <= zMax + res; r++) {
      const z = -bound + (r + 0.5) * res, x = cx(z);
      const c0 = Math.max(0, Math.floor((x - half - large + bound) / res)), c1 = Math.min(n - 1, Math.floor((x + half + large + bound) / res));
      let mouille = false;
      for (let c = c0; c <= c1 && !mouille; c++) mouille = part[r * n + c] >= couvert;
      if (!mouille) continue; // pas de contour sur cette ligne : le lit consolidé reste
      for (let c = c0; c <= c1; c++) {
        const k = r * n + c;
        if (grid[k] !== 1 || part[k] >= couvert || bassin[k] || garde?.(-bound + (c + 0.5) * res, z)) continue;
        grid[k] = 0; mailles++;
      }
    }
  }
  return mailles;
}
