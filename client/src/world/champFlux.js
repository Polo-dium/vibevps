// CARTES DES DISTANCES (« champs de flux ») : une grille de 2 m sur ±72 m autour
// d'un BUT, remplie en largeur depuis ce but ; on descend la pente pour le
// rejoindre en contournant les îlots par les vraies rues, culs-de-sac compris.
// Plusieurs buts à la fois (22/12/2026) : chaque zombie de l'invasion va là où IL
// croit trouver le joueur (sensZombies.js). Les champs sont gardés en cache par
// case de but et partagés : toute la meute en chasse n'en utilise qu'un.
// Module pur (ni three.js ni DOM) : tools/test-zombies-sens.mjs.
export const G = 2;
const HALF = 36, N = HALF * 2 + 1;

// solide(cx, cz) → case bloquée ? (à mettre en cache par l'appelant)
export function createChamps(solide, { max = 24 } = {}) {
  const champs = new Map();
  const queue = new Int32Array(N * N);
  let tour = 0;
  const api = { calculs: 0 };

  function remplir(c, cx, cz) {
    c.x0 = cx - HALF; c.z0 = cz - HALF;
    const f = c.f;
    f.fill(Infinity);
    const start = HALF * N + HALF;
    f[start] = 0;
    let qh = 0, qt = 0;
    queue[qt++] = start;
    while (qh < qt) {
      const k = queue[qh++], ci = k % N, cj = (k - ci) / N, d = f[k] + 1;
      for (let v = 0; v < 4; v++) {
        const ni = ci + (v === 0 ? 1 : v === 1 ? -1 : 0), nj = cj + (v === 2 ? 1 : v === 3 ? -1 : 0);
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (f[n] <= d || solide(c.x0 + ni, c.z0 + nj)) continue;
        f[n] = d;
        queue[qt++] = n;
      }
    }
    api.calculs++;
  }

  // champ vers (x, z) ; calculer = false : seulement s'il est déjà prêt
  api.vers = (x, z, calculer = true) => {
    const cx = Math.floor(x / G), cz = Math.floor(z / G), k = cx * 65536 + cz;
    let c = champs.get(k);
    if (!c) {
      if (!calculer) return null;
      if (champs.size >= max) {
        let vieux = null, kv = 0;
        for (const [q, v] of champs) if (!vieux || v.vu < vieux.vu) { vieux = v; kv = q; }
        champs.delete(kv);
        c = vieux;
      } else c = { f: new Float32Array(N * N), x0: 0, z0: 0, vu: 0 };
      remplir(c, cx, cz);
      champs.set(k, c);
    }
    c.vu = ++tour;
    return c;
  };
  api.at = (c, x, z) => {
    const i = Math.floor(x / G) - c.x0, j = Math.floor(z / G) - c.z0;
    return i < 0 || j < 0 || i >= N || j >= N ? Infinity : c.f[j * N + i];
  };
  // case voisine la plus proche du but (8 directions) → point à viser
  api.descente = (c, x, z, out) => {
    const f = c.f, ci = Math.floor(x / G) - c.x0, cj = Math.floor(z / G) - c.z0;
    if (ci < 1 || cj < 1 || ci >= N - 1 || cj >= N - 1) return false;
    let best = f[cj * N + ci], bi = -1, bj = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const v = f[(cj + dj) * N + ci + di];
      // en diagonale, seulement si les deux cases d'angle sont libres (pas de coin rogné)
      if (di && dj && (f[cj * N + ci + di] === Infinity || f[(cj + dj) * N + ci] === Infinity)) continue;
      if (v < best) { best = v; bi = ci + di; bj = cj + dj; }
    }
    if (bi < 0) return false;
    out[0] = (c.x0 + bi + 0.5) * G; out[1] = (c.z0 + bj + 0.5) * G;
    return true;
  };
  api.vider = () => champs.clear();
  return api;
}
