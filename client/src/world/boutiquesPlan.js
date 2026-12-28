// BOUTIQUES OÙ L'ON ENTRE (28/12/2026) — PUR (tools/test-commerces.mjs) : lesquelles, la pièce derrière la devanture, et
// le trou dans la façade. buildOsmBuildings (cityReal.js) perce le mur ; boutiques.js bâtit devanture et salle.
export const HAUT = 3.2; // hauteur ouverte (m)
// id, sorte de commerce, taille voulue de la salle [demi-largeur, profondeur], point de recherche (la plus proche)
const VOULUES = [
  { id: 'wagdo', sorte: 'wagdo', demi: 4.6, prof: 10.5 },
  { id: 'musique', sorte: 'musique', demi: 4.2, prof: 9.5 },
  { id: 'couteaux', sorte: 'couteaux', demi: 3.7, prof: 8 },
  { id: 'mode', sorte: 'mode', demi: 4.8, prof: 10.5 },
];
const MIN = { demi: 2.9, prof: 6.5 };

/** `C` = placerCommerces(…), `H(x, z)` = sol. Marque `mur.entree` et rend la liste des boutiques. */
export function choisirBoutiques(C, H) {
  const out = [];
  for (const V of VOULUES) {
    const cand = C.modules.filter((m) => m.sorte === V.sorte && m.w >= 5.4 && Math.hypot(m.x, m.z) < 900).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    for (const m of cand) {
      if (m.mur.entree) continue;
      const ux = m.nz, uz = -m.nx, dans = (a, p) => C.bati(m.x + ux * a - m.nx * p, m.z + uz * a - m.nz * p);
      // la pièce reste sous les immeubles : ses murs ne sortent jamais dans une cour ni dans la rue
      const colonne = (a, prof) => { for (let p = 0.35; p <= prof + 0.2; p += 0.4) if (!dans(a, p)) return false; return true; };
      let prof = V.prof; while (prof >= MIN.prof && !(colonne(-MIN.demi, prof) && colonne(0, prof) && colonne(MIN.demi, prof))) prof -= 0.5;
      if (prof < MIN.prof) continue;
      let a0 = -MIN.demi, a1 = MIN.demi;
      while (a0 > -V.demi && colonne(a0 - 0.3, prof)) a0 -= 0.2;
      while (a1 < V.demi && colonne(a1 + 0.3, prof)) a1 += 0.2;
      a0 = Math.min(a0, -m.w / 2); a1 = Math.max(a1, m.w / 2);
      let sol = H(m.x + m.nx * 0.9, m.z + m.nz * 0.9); const seuil = sol;
      for (const a of [a0, 0, a1]) for (const p of [0.4, prof / 2, prof]) sol = Math.max(sol, H(m.x + ux * a - m.nx * p, m.z + uz * a - m.nz * p));
      if (sol - seuil > 0.45) continue; // (pas de marche à grimper)
      const l = m.mur.mur.l, n = m.mur.n, sens = ux * m.mur.mur.dx + uz * m.mur.mur.dz > 0 ? 1 : -1;
      const e = { id: V.id, sorte: V.sorte, x: m.x, z: m.z, nx: m.nx, nz: m.nz, w: m.w, a0, a1, prof, sol: sol + 0.05, haut: HAUT, k: m.k, n, l, sens };
      m.mur.entree = e; out.push(e); break;
    }
  }
  return out;
}
/** trou dans CE sens du mur : fractions t0-t1, bas et haut */
export function ouvrirMur(e, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz, c = ((e.x - x1) * dx + (e.z - z1) * dz) / l2, d = e.w / 2 / Math.sqrt(l2);
  return { t0: Math.max(0, c - d), t1: Math.min(1, c + d), y0: e.sol, y1: e.sol + e.haut };
}
/** découpe un panneau de mur autour du trou : rend vrai s'il s'en est chargé (`poser` reçoit les morceaux) */
export function decouper(T, poser, ta, tb, ya, yb, ua, ub, va, vb) {
  const E = 1e-4, t0 = Math.max(ta, T.t0), t1 = Math.min(tb, T.t1), y0 = Math.max(ya, T.y0), y1 = Math.min(yb, T.y1);
  if (t1 - t0 < E || y1 - y0 < E) return false;
  const U = (t) => ua + ((ub - ua) * (t - ta)) / (tb - ta), V = (y) => va + ((vb - va) * (y - ya)) / (yb - ya);
  const p = (a, b, c, d) => { if (b - a > E && d - c > E) poser(a, b, c, d, U(a), U(b), V(c), V(d)); };
  p(ta, t0, ya, yb); p(t1, tb, ya, yb); p(t0, t1, ya, y0); p(t0, t1, y1, yb);
  return true;
}
