// BOUTIQUES OÙ L'ON ENTRE (28/12/2026) — PUR (tools/test-commerces.mjs) : lesquelles, la pièce derrière la devanture, et
// le trou dans la façade. buildOsmBuildings (cityReal.js) perce le mur ; boutiques.js bâtit devanture et salle.
export const HAUT = 3.2; // hauteur ouverte (m)
// id, sorte de commerce, taille voulue de la salle [demi-largeur, profondeur], point de recherche (la plus proche)
const VOULUES = [
  { id: 'wagdo', sorte: 'wagdo', demi: 4.6, prof: 10.5 },
  { id: 'musique', sorte: 'musique', demi: 4.2, prof: 9.5 },
  { id: 'couteaux', sorte: 'couteaux', demi: 3.7, prof: 8 },
  { id: 'armes', sorte: 'homme', type: 'armes', demi: 4, prof: 8.5 }, // (vraie armurerie dans OpenStreetMap ; enseigne inventée)
  { id: 'mode', sorte: 'mode', demi: 4.8, prof: 10.5 },
];
const MIN = { demi: 2.9, prof: 6.5 };

/** `C` = placerCommerces(…), `H(x, z)` = sol. Marque `mur.entree` et rend la liste des boutiques. */
export function choisirBoutiques(C, H) {
  const out = [];
  for (const V of VOULUES) {
    const cand = C.modules.filter((m) => m.sorte === V.sorte && (!V.type || m.type === V.type) && m.w >= 4 && Math.hypot(m.x, m.z) < 900).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    if (!cand.length) console.info?.('🛍️ aucun', V.sorte, JSON.stringify(C.modules.filter((m) => m.sorte === V.sorte).slice(0, 4).map((m) => [Math.round(m.x), Math.round(m.z), +m.w.toFixed(1)])));
    for (const m of cand) {
      if (m.mur.entree) continue;
      const ux = m.nz, uz = -m.nx, dans = (a, p) => C.bati(m.x + ux * a - m.nx * p, m.z + uz * a - m.nz * p);
      // la pièce reste sous les immeubles : ses murs ne sortent jamais dans une cour ni dans la rue
      const colonne = (a, prof) => { for (let p = 0.35; p <= prof + 0.2; p += 0.4) if (!dans(a, p)) return false; return true; };
      let prof = V.prof; while (prof >= MIN.prof && !(colonne(-MIN.demi, prof) && colonne(0, prof) && colonne(MIN.demi, prof))) prof -= 0.5;
      if (prof < MIN.prof) { console.info?.('🛍️', V.id, Math.round(m.x), Math.round(m.z), 'trop peu de place'); continue; }
      let a0 = -MIN.demi, a1 = MIN.demi;
      while (a0 > -V.demi && colonne(a0 - 0.3, prof)) a0 -= 0.2;
      while (a1 < V.demi && colonne(a1 + 0.3, prof)) a1 += 0.2;
      a0 = Math.min(a0, -m.w / 2); a1 = Math.max(a1, m.w / 2);
      let sol = H(m.x + m.nx * 0.9, m.z + m.nz * 0.9); const seuil = sol;
      const fonds = [0.4, prof * 0.5, prof], cotes = [a0, 0, a1];
      for (const a of cotes) for (const p of fonds) sol = Math.max(sol, H(m.x + ux * a - m.nx * p, m.z + uz * a - m.nz * p));
      if (sol - seuil > 0.75) { console.info?.('🛍️', V.id, 'trop haut', (sol - seuil).toFixed(2)); continue; }
      const l = m.mur.mur.l, n = m.mur.n, sens = ux * m.mur.mur.dx + uz * m.mur.mur.dz > 0 ? 1 : -1;
      const e = { id: V.id, sorte: V.sorte, x: m.x, z: m.z, nx: m.nx, nz: m.nz, w: m.w, a0, a1, prof, sol: sol + 0.05, seuil, haut: HAUT, k: m.k, n, l, sens };
      m.mur.entree = m.mur.mur.entree = e; out.push(e);
      // tous les murs qui passent dans la pièce s'ouvrent : la façade sur la largeur du module, les mitoyens sur toute la salle
      const R = Math.hypot(Math.max(-a0, a1), prof) + 2, vus = new Set(), W = m.mur.mur;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const a of C.murs(m.x - m.nx * prof / 2 + i * R / 2, m.z - m.nz * prof / 2 + j * R / 2)) {
        if (vus.has(a)) continue; vus.add(a);
        const L = (x, z) => [(x - m.x) * ux + (z - m.z) * uz, (x - m.x) * m.nx + (z - m.z) * m.nz], [p0, q0] = L(a[0], a[1]), [p1, q1] = L(a[2], a[3]);
        const facade = (a[0] === W.x1 && a[1] === W.z1 && a[2] === W.x2 && a[3] === W.z2);
        const B = facade ? [-m.w / 2, m.w / 2, -9, 9] : [a0 - 0.05, a1 + 0.05, -prof - 0.05, -0.02]; let t0 = 0, t1 = 1; // Liang-Barsky
        for (const [d, lo, hi, o] of [[p1 - p0, B[0], B[1], p0], [q1 - q0, B[2], B[3], q0]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; } const u = (lo - o) / d, v = (hi - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (!facade && q0 + (q1 - q0) * t0 > -0.9 && q0 + (q1 - q0) * t1 > -0.9) continue; // (la façade d'à côté, un peu en retrait)
        if (t1 - t0 > 0.002) C.percer(a, { t0, t1, y0: facade ? e.sol : e.sol - 3, y1: e.sol + e.haut });
      }
      break;
    }
  }
  return out;
}
/** le mur sans ses ouvertures : morceaux [t0, t1, bas, haut] (obstacles, impacts) */
export function morceaux(trous, bas, haut) {
  const out = []; let t = 0;
  for (const T of trous) { if (T.t0 - t > 0.002) out.push([t, T.t0, bas, haut]); if (haut > T.y1) out.push([T.t0, T.t1, T.y1, haut]); t = Math.max(t, T.t1); }
  if (1 - t > 0.002) out.push([t, 1, bas, haut]); return out;
}
const J = 0.012; // les morceaux se recouvrent d'un cheveu : bord à bord, le ciel passait par points
/** découpe un panneau de mur autour du premier trou qu'il touche : vrai s'il s'en est chargé (`poser` reçoit les morceaux) */
export function decouper(trous, poser, ta, tb, ya, yb, ua, ub, va, vb) {
  const E = 0.002, Y = 0.03;
  for (const T of trous) {
    const t0 = Math.max(ta, T.t0), t1 = Math.min(tb, T.t1), y0 = Math.max(ya, T.y0), y1 = Math.min(yb, T.y1);
    if (t1 - t0 < E || y1 - y0 < Y) continue;
    const U = (t) => ua + ((ub - ua) * (t - ta)) / (tb - ta), V = (y) => va + ((vb - va) * (y - ya)) / (yb - ya);
    const p = (a, b, c, d) => { if (b - a > 1e-5 && d - c > 1e-4) poser(a, b, c, d, U(a), U(b), V(c), V(d)); };
    if (t0 > ta) p(ta, t0, ya, yb); if (t1 < tb) p(t1, tb, ya, yb); if (y0 > ya) p(t0, t1, ya, y0 + J); if (y1 < yb) p(t0, t1, y1 - J, yb);
    return true;
  }
  return false;
}
