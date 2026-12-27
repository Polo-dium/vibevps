// Grille d'altitude encodée (tools/fetch-ville.mjs) → mètres. PUR : lu par le jeu et par son worker.
export function decodeGrid(g) {
  if (g.h) return g; // grille déjà en mètres (monde généré : world/routeAlpes.js)
  const bin = atob(g.data);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = new Uint16Array(u8.buffer);
  const f = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) f[i] = a[i] / g.scale + g.base;
  return { n: g.n, res: g.res, half: g.half, h: f };
}
/** Le dernier rang de la grille (27/12/2026, capture de Polo) : le service d'altitude y rend le pays d'à côté — jusqu'à
 *  488 m trop haut au sud de Chamonix, un ruban bleu en l'air tout le long du raccord. Il est repris du pays d'avant. */
export function reparerBord(g) {
  const { n, h } = g, q = (i, j) => j * n + i;
  for (let t = 0; t < n; t++) { h[q(t, 0)] = 2 * h[q(t, 1)] - h[q(t, 2)]; h[q(t, n - 1)] = 2 * h[q(t, n - 2)] - h[q(t, n - 3)]; }
  for (let t = 0; t < n; t++) { h[q(0, t)] = 2 * h[q(1, t)] - h[q(2, t)]; h[q(n - 1, t)] = 2 * h[q(n - 2, t)] - h[q(n - 3, t)]; }
  return g;
}
