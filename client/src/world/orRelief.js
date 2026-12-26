// RELIEF DES MONTS D'OR (24/12/2026) : grille IGN de 10 m + TERRASSEMENT des routes et des terrains
// (cour du château, stands, grille de départ). Module PUR (tools/test-montsdor.mjs).
// Une route tracée à flanc sur une grille penche autant que le versant (20 % : la voiture roulait
// sur deux roues). Ici la chaussée est posée À PLAT en travers à la hauteur du relief lissé sous son
// axe, puis un talus de TALUS mètres rejoint le versant. Même fonction pour le sol dessiné, les
// pieds, les roues, les murs et les arbres : `H(x, z)`.
const CASE = 16, TALUS = 7, BORD = 1.2;
const cle = (i, j) => (i + 4096) * 8192 + (j + 4096);
const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LARGEUR = (r) => (r.s ? 1.5 : r.w >= 8 ? 8 : r.w >= 7 ? 7 : r.w >= 5.5 ? 5.6 : r.w >= 4.5 ? 4.5 : 3);

/** near : { n, res, half, h } ; loin(x, z) : relief hors de l'emprise ; roads : voies OSM ;
 *  pads : [{ x, z, ux, uz, hl, hw, y?, talus? }] terrains mis à plat ; fin : { poids, lire } relief au
 *  mètre d'un site (carrière de Couzon : les routes y sont déjà terrassées, on n'y retouche pas) */
export function creerRelief(...a) { const it = creerReliefG(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
/** le même par tranches (`yield` = « tu peux rendre la main ») : world/orDansLyon.js */
export function* creerReliefG(near, loin, roads, { pads = [], largeur = LARGEUR, fin = null } = {}) {
  const { n, res, half, h } = near;
  // relief lissé (deux passes de moyenne 3 × 3) : une pente régulière n'est pas changée
  let L = h;
  for (let k = 0; k < 2; k++) {
    const o = Float32Array.from(L);
    for (let j = 1; j < n - 1; j++) { if (!(j & 31)) yield; for (let i = 1; i < n - 1; i++) {
      const c = j * n + i;
      o[c] = (L[c] * 4 + (L[c - 1] + L[c + 1] + L[c - n] + L[c + n]) * 2 + L[c - n - 1] + L[c - n + 1] + L[c + n - 1] + L[c + n + 1]) / 16;
    } }
    L = o;
  }
  const lire = (g, x, z) => {
    const fx = (x + half) / res, fz = (z + half) / res;
    const i = Math.max(0, Math.min(n - 2, Math.floor(fx))), j = Math.max(0, Math.min(n - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), k = j * n + i;
    return u >= v ? g[k] + (g[k + 1] - g[k]) * u + (g[k + n + 1] - g[k + 1]) * v : g[k] + (g[k + n + 1] - g[k + n]) * u + (g[k + n] - g[k]) * v;
  };
  const dans = (x, z) => Math.abs(x) < half && Math.abs(z) < half;
  const nu = (x, z) => {
    if (!dans(x, z)) return loin(x, z);
    const k = fin?.poids(x, z) ?? 0;
    return k >= 1 ? fin.lire(x, z) : k > 0 ? lire(h, x, z) * (1 - k) + fin.lire(x, z) * k : lire(h, x, z);
  };
  // tronçons rangés par cases (chacun dans toutes celles que touchent sa chaussée et son talus)
  const cases = new Map();
  const segs = [];
  let nr = 0;
  for (const r of roads) {
    if (!(++nr & 63)) yield;
    if (r.t || r.b) continue;
    const hw = largeur(r) / 2;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az, bx, bz] = [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]];
      if (Math.hypot(bx - ax, bz - az) < 0.05) continue;
      const s = { ax, az, bx, bz, hw, plat: !r.s && r.w >= 3, r };
      segs.push(s);
      const m = hw + BORD + TALUS;
      for (let a = Math.floor((Math.min(ax, bx) - m) / CASE); a <= Math.floor((Math.max(ax, bx) + m) / CASE); a++)
        for (let c = Math.floor((Math.min(az, bz) - m) / CASE); c <= Math.floor((Math.max(az, bz) + m) / CASE); c++) {
          const k = cle(a, c);
          const l = cases.get(k);
          if (l) l.push(s); else cases.set(k, [s]);
        }
    }
  }
  const P = pads.map((p) => ({ talus: 8, ...p, y: p.y ?? lire(L, p.x, p.z), r: Math.hypot(p.hl, p.hw) + (p.talus ?? 8) }));
  const proches = (x, z) => cases.get(cle(Math.floor(x / CASE), Math.floor(z / CASE)));
  const H = (x, z) => {
    let y = nu(x, z);
    if (!dans(x, z)) return y;
    const garde = 1 - (fin?.poids(x, z) ?? 0);
    if (garde <= 0) return y;
    const l = proches(x, z);
    if (l) {
      let w = 0, sw = 0, sy = 0;
      for (let i = 0; i < l.length; i++) {
        const s = l[i];
        if (!s.plat) continue;
        const ux = s.bx - s.ax, uz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / (ux * ux + uz * uz)));
        const px = s.ax + ux * t, pz = s.az + uz * t, d = Math.hypot(x - px, z - pz);
        const k = 1 - lisse(s.hw + BORD, s.hw + BORD + TALUS, d);
        if (k <= 0) continue;
        const q = k * k * k * k / (0.25 + d * d); // (l'axe le plus proche l'emporte ; aux carrefours, fondu)
        if (k > w) w = k;
        sw += q; sy += q * lire(L, px, pz);
      }
      if (w > 0) y += (sy / sw - y) * w * garde;
    }
    for (const p of P) {
      const dx = x - p.x, dz = z - p.z;
      if (dx * dx + dz * dz > p.r * p.r) continue;
      const a = Math.max(0, Math.abs(dx * p.ux + dz * p.uz) - p.hl), b = Math.max(0, Math.abs(dz * p.ux - dx * p.uz) - p.hw);
      y += (p.y - y) * (1 - lisse(0, p.talus, Math.hypot(a, b)));
    }
    return y;
  };
  /** distance au bord de la chaussée la plus proche (négative dessus), Infinity au-delà de ~8 m */
  const bordRoute = (x, z, sentiers = false) => {
    let m = Infinity;
    for (const s of proches(x, z) ?? []) {
      if (!s.plat && !sentiers) continue;
      const ux = s.bx - s.ax, uz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / (ux * ux + uz * uz)));
      m = Math.min(m, Math.hypot(x - s.ax - ux * t, z - s.az - uz * t) - s.hw);
    }
    return m;
  };
  /** une case de la grille touchée par un terrassement ? (sol redécoupé plus fin) */
  const touche = (x, z) => !!proches(x, z) || P.some((p) => Math.hypot(x - p.x, z - p.z) < p.r);
  return { H, nu, bordRoute, touche, segs, pads: P };
}

/** Bout à bout les tronçons dont le nom convient, depuis le point le plus proche de `depart`. */
export function enchainer(roads, choisir, depart) {
  const reste = roads.filter(choisir).map((r) => r.p);
  let best = null;
  reste.forEach((p, k) => { for (const fin of [0, 1]) { const x = p.at(fin ? -2 : 0), z = p.at(fin ? -1 : 1), d = Math.hypot(x - depart[0], z - depart[1]); if (!best || d < best.d) best = { d, k, fin }; } });
  if (!best) return [];
  const sens = (p) => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
  const t0 = reste.splice(best.k, 1)[0];
  const out = best.fin ? sens(t0) : t0.slice();
  for (let ok = true; ok;) {
    ok = false;
    for (let k = 0; k < reste.length; k++) {
      const p = reste[k], x = out.at(-2), z = out.at(-1);
      const a = Math.hypot(p[0] - x, p[1] - z) < 0.4, b = Math.hypot(p.at(-2) - x, p.at(-1) - z) < 0.4;
      if (!a && !b) continue;
      out.push(...(a ? p : sens(p)).slice(2));
      reste.splice(k, 1); ok = true; break;
    }
  }
  return out;
}

/** Tracé rééchantillonné au pas `pas`, angles adoucis (moyenne glissante sur ± `r` points). */
export function lisserTrace(p, pas = 2, r = 3) {
  const xs = [], zs = [];
  let reste = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
    let s = reste;
    for (; s < l; s += pas) { xs.push(p[i] + (dx * s) / l); zs.push(p[i + 1] + (dz * s) / l); }
    reste = s - l;
  }
  const f = (a) => a.map((_, i) => { const k = Math.min(r, i, a.length - 1 - i); let s = 0; for (let q = -k; q <= k; q++) s += a[i + q]; return s / (2 * k + 1); });
  return { xs: f(f(xs)), zs: f(f(zs)), step: pas };
}
