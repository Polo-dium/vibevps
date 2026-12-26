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
