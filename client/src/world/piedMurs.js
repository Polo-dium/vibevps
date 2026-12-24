// PIED DES FAÇADES EN PENTE (23/12/2026, retour de Polo : « des fenêtres, des
// entrées à moitié dans le sol »). PUR, testé par tools/test-pieds.mjs.
// Avant, tout un mur prenait UN niveau de rez-de-chaussée, au mieux celui de son
// bout le plus BAS et jamais plus haut que le centre de l'immeuble : une façade
// de 30 m dans une rue à 10 % avait ses portes sous le trottoir, et le côté amont
// d'un immeuble était enterré tout entier.
// Comme en vrai dans les pentes : les ÉTAGES restent de niveau sur toute la
// façade (premier plancher un étage au-dessus du bout le plus HAUT de la rue), et
// c'est le rez-de-chaussée qui descend travée par travée avec le trottoir — un
// peu plus haut de plafond, puis un étage de plus quand la place y est.

// Profil d'un mur : `sol(t)` = hauteur du trottoir devant le mur (t de 0 à 1), n
// travées, y1 = haut du mur, etage = hauteur d'étage visée.
//  → { haut (sol au bout haut), vTop, fh, plat, g[k] pied de la travée, h[k] hauteur
//    de son rez-de-chaussée, nb[k] étages glissés sous le premier plancher }
export const PLAT = 0.24; // en dessous, le trottoir est dit de niveau
export function profilMur(sol, n, y1, etage) {
  const plafond = y1 - Math.min(2.7, etage); // un rez-de-chaussée entier tient toujours
  const g = new Array(n);
  let bas = Infinity, haut = -Infinity;
  for (let k = 0; k < n; k++) {
    g[k] = Math.min(plafond, sol((k + 0.5) / n));
    if (g[k] < bas) bas = g[k];
    if (g[k] > haut) haut = g[k];
  }
  const plat = haut - bas <= PLAT;
  if (plat) haut = (haut + bas) / 2;
  const vTop = Math.max(1, Math.round((y1 - haut) / etage)), fh = (y1 - haut) / vTop;
  if (plat) return { haut, vTop, fh, plat };
  // travées voisines presque de niveau : même seuil (moins de triangles)
  for (let a = 0; a < n;) {
    let b = a + 1, lo = g[a], hi = g[a];
    while (b < n && Math.max(hi, g[b]) - Math.min(lo, g[b]) <= PLAT) { lo = Math.min(lo, g[b]); hi = Math.max(hi, g[b]); b++; }
    for (; a < b; a++) g[a] = (lo + hi) / 2;
  }
  const h = new Array(n), nb = new Array(n);
  for (let k = 0; k < n; k++) {
    const H = haut + fh - g[k];
    nb[k] = Math.max(0, Math.floor(H / fh - 0.8));
    const reste = H - nb[k] * fh;           // de 0,8 à 1,8 étage
    h[k] = reste <= 1.38 * fh ? reste : 1.2 * fh; // au-delà : un bandeau de pierre au-dessus
  }
  return { haut, vTop, fh, plat, g, h, nb };
}

// Panneaux du mur : poser(t0, t1, yBas, yHaut, u0, u1, v0, v1). `y0` = bas de la jupe
// enterrée. Rangées de render/facade.js : v ∈ [0 ; 1[ rez-de-chaussée, v < 0 jupe,
// u < 0 pierre pleine ; les étages glissés dessous prennent les rangées 60 et plus
// (tirages à part, et jamais la 2e ni la 5e : balcons filants).
// `pleine` : rez-de-chaussée en pierre nue (des devantures le couvrent : une porte
// peinte dépassait au-dessus d'elles).
export function panneauxMur(P, n, y0, y1, u0, u1, poser, pleine = false) {
  if (P.plat) return poser(0, 1, y0, y1, u0, u1, -(P.haut - y0) / P.fh, P.vTop);
  const plancher = P.haut + P.fh, U = (k) => u0 + ((u1 - u0) * k) / n;
  if (P.vTop > 1) poser(0, 1, plancher, y1, u0, u1, 1, P.vTop);
  for (let a = 0; a < n;) {
    let b = a + 1;
    while (b < n && P.g[b] === P.g[a]) b++;
    const g = P.g[a], h = P.h[a], sous = plancher - P.nb[a] * P.fh;
    if (pleine) poser(a / n, b / n, y0, sous, -0.9, -0.6, 0, (sous - y0) / P.fh);
    else poser(a / n, b / n, y0, g + h, U(a), U(b), -(g - y0) / h, 1);
    if (!pleine && sous - g - h > 0.02) poser(a / n, b / n, g + h, sous, -0.9, -0.6, 0, (sous - g - h) / P.fh);
    a = b;
  }
  for (let a = 0; a < n;) {
    let b = a + 1;
    while (b < n && P.nb[b] === P.nb[a]) b++;
    if (P.nb[a]) poser(a / n, b / n, plancher - P.nb[a] * P.fh, plancher, U(a), U(b), 60, 60 + P.nb[a]);
    a = b;
  }
}
