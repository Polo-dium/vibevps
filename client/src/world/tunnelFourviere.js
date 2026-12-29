// LE TUNNEL DE FOURVIÈRE (28/12/2026, demande de Polo : « il y a trois routes qui arrivent en bas de Choulans, une qui
// monte, et puis le reste ça va dans un immeuble ») : les deux vrais tubes (ways OSM, 1,85 km), roulables de la Saône à
// Tassin. Les tunnels routiers sont retirés des rues au chargement ; ici on garde leur tracé, on creuse les bouches,
// et l'on roule dedans. Sous la colline, rien d'autre ne change : `ctx.terrainHeight` rend le sol du tube seulement à
// qui a les pieds dedans (ctx.solY) ; pour une rue ou un objet posé dessus, c'est la colline.
//   planTunnel (PUR, tools/test-tunnel-fourviere.mjs) → poserSol → creuser (terrain) → batirTunnel (fin de la ville)
import * as THREE from 'three';
import { roadHalf } from './roadfit.js';
import { TUN_CLE, TUN_HW, TUN_MUR, TUN_PAS, tunnelDecor } from './tunnelDecor.js';

const borne = (v, a, b) => Math.max(a, Math.min(b, v)), doux = (t) => t * t * (3 - 2 * t);
const PAS = 4, APPROCHE = 96, SORTIE = 26, RALLONGE = 20; // m : points de l'axe ; tranchée d'accès ; à l'ouest, au-delà du tube ; du bout OSM aux vraies rues (IGN)
const AVANCE = 7, MORD = 8.5; // m : la tête est posée 7 m avant le bout de la rue (la descente de Choulans passe juste derrière, par-dessus) ; le palier va jusqu'au bout du ruban
const PLAT = 6.4, TALUS = 3.2, COQUE = 0.8; // m : fond plat de part et d'autre de l'axe, raccord, épaisseur de la voûte
export const HAUT = TUN_CLE + COQUE + 0.3; // du sol du tube au-dessus de la coque

const long = (p) => { let s = 0; for (let k = 0; k + 3 < p.length; k += 2) s += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]); return s; };
/** les deux tubes, orientés tous les deux de la Saône (s = 0) vers l'ouest (s = L) ; `tous` : rues d'avant le tri */
export function planTunnel(tous, rues = tous) {
  const T = (tous ?? []).filter((r) => r.t && r.m && r.w >= 8 && long(r.p) > 1500 && /soleil|fourvi/i.test(r.n ?? '')); if (T.length !== 2) return null;
  const tubes = T.map((r) => {
    let q = []; for (let k = 0; k < r.p.length; k += 2) q.push([r.p[k], r.p[k + 1]]); const est = q[0][0] > q.at(-1)[0]; if (!est) q.reverse();
    { const a = q.at(-2), b = q.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); q.push([b[0] + ((b[0] - a[0]) / l) * (RALLONGE + SORTIE), b[1] + ((b[1] - a[1]) / l) * (RALLONGE + SORTIE)]); }
    // accès : les chaussées rapides bout à bout, en s'éloignant de la bouche
    const av = [], vus = new Set(); let [x, z] = q[0], n = 0;
    while (n < APPROCHE + 8) {
      const s = (rues ?? []).find((c) => !c.t && c.m && c.w >= 8 && !vus.has(c) && (Math.hypot(c.p[0] - x, c.p[1] - z) < 1.2 || Math.hypot(c.p.at(-2) - x, c.p.at(-1) - z) < 1.2)); if (!s) break; vus.add(s);
      const p = []; for (let k = 0; k < s.p.length; k += 2) p.push([s.p[k], s.p[k + 1]]); if (Math.hypot(p[0][0] - x, p[0][1] - z) >= 1.2) p.reverse(); for (const e of p.slice(1)) { n += Math.hypot(e[0] - x, e[1] - z); [x, z] = e; av.push(e); }
    }
    if (n < 30) { const a = q[1], b = q[0], l = Math.hypot(b[0] - a[0], b[1] - a[1]); av.push([b[0] + ((b[0] - a[0]) / l) * APPROCHE, b[1] + ((b[1] - a[1]) / l) * APPROCHE]); }
    const P = [...av.reverse(), ...q], S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const s0 = S[av.length] - AVANCE;
    const X = [], Z = [], D = [], fin = S.at(-1); let k = 0; for (let s = Math.max(0, s0 - APPROCHE); s < fin + 0.01; s += PAS) { while (k + 2 < P.length && S[k + 1] < s) k++; const t = borne((s - S[k]) / (S[k + 1] - S[k] || 1), 0, 1); X.push(P[k][0] + (P[k + 1][0] - P[k][0]) * t); Z.push(P[k][1] + (P[k + 1][1] - P[k][1]) * t); D.push(s - s0); }
    for (let tour = 0; tour < 2; tour++) for (const A of [X, Z]) { const B = A.slice(); for (let i = 1; i + 1 < A.length; i++) A[i] = (B[i - 1] + 2 * B[i] + B[i + 1]) / 4; }
    const N = X.length, ux = [], uz = []; for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1; ux.push((X[b] - X[a]) / l); uz.push((Z[b] - Z[a]) / l); }
    return { X, Z, D, ux, uz, N, L: fin - s0 - SORTIE, entreeEst: est, Y: null };
  });
  const G = new Map(), C = 16, cle = (a, b) => a * 65536 + b; tubes.forEach((t, e) => { for (let i = 0; i < t.N; i++) { const k = cle(Math.floor(t.X[i] / C), Math.floor(t.Z[i] / C)); (G.get(k) ?? G.set(k, []).get(k)).push(e, i); } });
  /** l'axe le plus proche à moins de ~16 m : { t (tube), s, d (de côté, > 0 à droite en allant vers l'ouest), i } */
  const pres = (x, z, o = {}) => {
    const a = Math.floor(x / C), b = Math.floor(z / C); let m = 400, e = -1, i = 0; for (let p = a - 1; p <= a + 1; p++) for (let q = b - 1; q <= b + 1; q++) { const l = G.get(cle(p, q)); if (l) for (let k = 0; k < l.length; k += 2) { const t = tubes[l[k]], d = (t.X[l[k + 1]] - x) ** 2 + (t.Z[l[k + 1]] - z) ** 2; if (d < m) { m = d; e = l[k]; i = l[k + 1]; } } }
    if (e < 0) return null; const t = tubes[e], dx = x - t.X[i], dz = z - t.Z[i]; o.t = t; o.i = i; o.s = t.D[i] + dx * t.ux[i] + dz * t.uz[i]; o.d = -dx * t.uz[i] + dz * t.ux[i]; return o;
  };
  const lire = (A, t, s) => { const f = borne((s - t.D[0]) / PAS, 0, t.N - 1.001), i = f | 0; return A[i] + (A[i + 1] - A[i]) * (f - i); };
  // les bretelles (accès des quais, sortie) partent de la bouche : chacune a son propre palier, qui remonte au sol
  const proches = (rues ?? []).filter((r) => !r.t && r.w >= 5.5 && r.p.some((v, k) => !(k & 1) && tubes.some((t) => Math.abs(v - t.X[0]) < 210 && Math.abs(r.p[k + 1] - t.Z[0]) < 210)));
  const bretelles = []; for (const t of tubes) {
    const noeud = ([x, z]) => { const q = pres(x, z, {}); return q && q.t === t && q.s < 14 && q.s > -30 && Math.abs(q.d) < 1.6 ? q.s : null; };
    for (const r of proches) {
      const a = noeud(r.p), b = noeud(r.p.slice(-2)); if ((a == null) === (b == null)) continue; let q = []; for (let k = 0; k < r.p.length; k += 2) q.push([r.p[k], r.p[k + 1]]); if (a == null) q.reverse();
      const X = [], Z = [], D = []; let n = 0; for (let k = 0; k + 1 < q.length && n < 70; k++) { const l = Math.hypot(q[k + 1][0] - q[k][0], q[k + 1][1] - q[k][1]), m = Math.max(1, Math.round(l / 2)); for (let e = 0; e < m && n + (l * e) / m < 70; e++) { X.push(q[k][0] + ((q[k + 1][0] - q[k][0]) * e) / m); Z.push(q[k][1] + ((q[k + 1][1] - q[k][1]) * e) / m); D.push(n + (l * e) / m); } n += l; }
      if (X.length > 6) bretelles.push({ t, s: a ?? b, X, Z, D, w: roadHalf(r) + 2.2, Y: null, b: [Math.min(...X) - 12, Math.max(...X) + 12, Math.min(...Z) - 12, Math.max(...Z) + 12] });
    }
  }
  const P = { tubes, pres, lire, surRue: (x, z, m = 0.5) => proches.some((r) => { for (let k = 0; k + 3 < r.p.length; k += 2) { const ex = r.p[k + 2] - r.p[k], ez = r.p[k + 3] - r.p[k + 1], u = borne(((x - r.p[k]) * ex + (z - r.p[k + 1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (Math.hypot(r.p[k] + ex * u - x, r.p[k + 1] + ez * u - z) < roadHalf(r) + m) return true; } return false; }), bretelles, y: (t, s) => lire(t.Y, t, s) }, o = {};
  /** 1 : tranchée ou palier à plat ; 2 : au-dessus des premiers mètres du tube ; 0 : ailleurs */
  P.bouche = (x, z) => { const q = pres(x, z, o); if (!q || Math.abs(q.d) > (q.s <= 0 ? PLAT + 3.8 : TUN_HW + 4.4)) return 0; if (q.s <= 0) return Math.abs(q.d) < PLAT ? 1 : 2; if (q.s < MORD) return 2; if (q.s >= q.t.L) return Math.abs(q.d) < PLAT ? 1 : 2; return q.s < 90 || q.s > q.t.L - 100 ? (lire(q.t.couvert, q.t, q.s) < 2.5 ? 2 : 0) : 0; };
  /** par-dessus les tubes, le sol passe sous les rubans des rues (creux et bosses serrés : il les perçait en plaques) */
  P.creuxRue = (x, z) => { const q = pres(x, z, o); if (!q) return 0; const s = q.s < q.t.L / 2 ? q.s : q.t.L - q.s; return s > MORD - 6 && s < 50 && P.surRue(x, z, 0.3) ? 0.22 : 0; };
  /** le sol de la colline n'est pas dessiné là où il passerait DANS le tube (y0, y1 : bas et haut du triangle) */
  P.trou = (x, z, y0, y1) => { const q = pres(x, z, o); if (!q || q.s < -1.2 || q.s > q.t.L + 1.2 || Math.abs(q.d) > TUN_HW + COQUE - 0.1) return false; const y = P.y(q.t, borne(q.s, 0, q.t.L)); return y0 < y + HAUT && y1 > y + (q.s > 0.5 && q.s < q.t.L - 0.5 ? -9 : 0.4); };
  P.etendre = (r) => { const O = tubes.map((t) => t.N - 1); return { x0: Math.min(r.x0, ...O.map((i, e) => tubes[e].X[i] - 20)), x1: Math.max(r.x1, ...tubes.map((t) => t.X[0] + 20)), z0: Math.min(r.z0, ...O.map((i, e) => tubes[e].Z[i] - 20)), z1: Math.max(r.z1, ...tubes.map((t) => t.Z[0] + 20)) }; };
  return P;
}

/** profil en long : à l'est la tranchée descend au niveau de la bouche ; dedans, pente régulière, toujours assez bas sous
 *  la colline (H : sol naturel) ; à l'ouest, au niveau des rues */
export function poserSol(P, H) {
  for (const t of P.tubes) {
    const h = t.X.map((x, i) => H(x, t.Z[i])), a = Math.max(0, h[0]), i0 = Math.round(-t.D[0] / PAS), iL = Math.round((t.L - t.D[0]) / PAS), creux = Math.min(...h.filter((_, i) => t.D[i] > MORD && t.D[i] < 30)), yE = borne(creux - HAUT - 0.15, a, a + 4.6), yW = h[iL];
    const Y = t.Y = t.D.map((s, i) => (s <= 0 ? a + (yE - a) * doux(borne(1 + s / -t.D[0], 0, 1)) : s < t.L ? yE + ((yW - yE) * s) / t.L : h[i]));
    // sous la colline : la voûte à 1,5 m au moins sous le sol, passé les premiers mètres ; 5 % de pente au plus
    for (let i = i0; i < iL; i++) if (t.D[i] > 30 && t.D[i] < t.L - 90) Y[i] = Math.min(Y[i], h[i] - HAUT - 0.6);
    for (let i = i0 + 1; i <= iL; i++) Y[i] = Math.min(Y[i], Y[i - 1] + 0.05 * PAS); for (let i = iL - 1; i >= i0; i--) Y[i] = Math.min(Y[i], Y[i + 1] + 0.05 * PAS);
    for (let i = 0, e = Y[i0] - yE; i < i0 && e < 0; i++) Y[i] += e * doux(borne(1 + t.D[i] / -t.D[0], 0, 1));
    for (let q = 0; q < 6; q++) { const B = Y.slice(); for (let i = i0 + 1; i < iL; i++) Y[i] = (B[i - 1] + B[i] + B[i + 1]) / 3; }
    for (let i = iL + 1, e = Y[iL] - h[iL]; i < t.N; i++) Y[i] = h[i] + e * Math.max(0, 1 - (i - iL) / (t.N - 1 - iL));
    t.couvert = h.map((v, i) => v - Y[i] - HAUT); // terre au-dessus de la coque (< 0 : la coque dépasse)
  }
  for (const b of P.bretelles) { const y0 = P.y(b.t, Math.min(0, b.s)), n = b.X.length - 1, y1 = H(b.X[n], b.Z[n]); b.Y = b.D.map((d) => y0 + (y1 - y0) * doux(d / b.D[n])); }
  return P;
}

/** la tranchée d'accès (est) et le palier de sortie (ouest), à plat en travers ; dans la colline, le sol naturel */
export function creuser(P, base, garde = null) {
  const B = []; for (const t of P.tubes) for (const f of [(s) => s < 44, (s) => s > t.L - 14]) { let a = [1e9, -1e9, 1e9, -1e9]; t.D.forEach((s, i) => { if (f(s)) a = [Math.min(a[0], t.X[i] - 19), Math.max(a[1], t.X[i] + 19), Math.min(a[2], t.Z[i] - 19), Math.max(a[3], t.Z[i] + 19)]; }); B.push(a); }
  const o = {};
  /** bretelle : seulement en creux, à plat en travers */
  const cote = (x, z, h) => {
    let m = h; for (const b of P.bretelles) { if (x < b.b[0] || x > b.b[1] || z < b.b[2] || z > b.b[3]) continue; let d = 1e9, i = 0; for (let k = 0; k < b.X.length; k++) { const e = (b.X[k] - x) ** 2 + (b.Z[k] - z) ** 2; if (e < d) { d = e; i = k; } } d = Math.sqrt(d); const k = doux(borne((d - b.w) / 3, 0, 1)); if (k < 1 && b.Y[i] < h) m = Math.min(m, b.Y[i] + (h - b.Y[i]) * k); }
    return m;
  };
  const axes = (x, z) => {
    const h = base(x, z); if (!B.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3])) return h;
    const q = P.pres(x, z, o); if (!q || q.s < q.t.D[0] - 1 || q.s > q.t.L + SORTIE) return h;
    // par-dessus les premiers mètres : jamais moins haut que la voûte (la descente de Choulans y passe)
    if (q.s > MORD && q.s < q.t.L - MORD) {
      if (q.s >= 44) return h; let m = h; // (les deux tubes comptent : au milieu, la plus haute voûte l'emporte sans marche)
      for (const t of P.tubes) { let e = 1e9, i = 0; for (let k = 0; k < t.N && t.D[k] < 60; k++) { const g = (t.X[k] - x) ** 2 + (t.Z[k] - z) ** 2; if (g < e) { e = g; i = k; } } const s = borne(t.D[i] + (x - t.X[i]) * t.ux[i] + (z - t.Z[i]) * t.uz[i], 0, 60), c = P.y(t, s) + HAUT + 0.3, k = borne((Math.sqrt(e) - TUN_HW - 1.6) / 10, 0, 1); if (c > h && k < 1 && !(k > 0 && garde?.(x, z))) m = Math.max(m, h + (c - h) * (1 - doux(k)) * borne((44 - s) / 10, 0, 1)); }
      return m;
    }
    const y = P.y(q.t, q.s), raide = doux(borne((Math.abs(h - y) - 0.6) / 0.7, 0, 1)), k = borne((Math.abs(q.d) - PLAT - 0.9 * raide) / (TALUS - 2.4 * raide), 0, 1), f = q.s > 0 ? borne((q.t.L + SORTIE - q.s) / 12, 0, 1) : 1; return h + (y + (h - y) * doux(k) - h) * f;
  };
  return (x, z) => { const h = axes(x, z); if (!P.bretelles.some((b) => x > b.b[0] && x < b.b[1] && z > b.b[2] && z < b.b[3])) return h; const q = P.pres(x, z, o); return q && q.s > MORD - 3 && Math.abs(q.d) < 12 ? h : cote(x, z, h); };
}
/** rubans de rues : retire ce qui pend DANS un tube (le trottoir de la rue du dessus, dont un coin tombe dans la tranchée) */
const SEPT = [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]];
export function degager(P, pos, uv, trottoir = false) {
  let w = 0, n = 0; const o = {}; for (let t = 0; t < pos.length; t += 9) {
    const q = P.pres((pos[t] + pos[t + 3] + pos[t + 6]) / 3, (pos[t + 2] + pos[t + 5] + pos[t + 8]) / 3, o), dans = q && q.s > 0.5 && q.s < 45 && Math.abs(q.d) < TUN_HW + COQUE; let ote = false; if (dans) { const y = P.y(q.t, q.s), a = Math.min(pos[t + 1], pos[t + 4], pos[t + 7]), b = Math.max(pos[t + 1], pos[t + 4], pos[t + 7]); ote = b > y + 0.55 && a < y + HAUT - 0.6;
      // la rue du dessus (passé le bout des chaussées qui entrent) : ses coins tombés dans la tranchée remontent sur la voûte
      if (b > y + HAUT - 0.6 || (ote && q.s > AVANCE + 0.4)) { ote = false; const d = (b > y + HAUT - 0.6 ? b : y + HAUT + 0.33) - 0.02; for (const k of [1, 4, 7]) if (pos[t + k] < y + HAUT + 0.2) pos[t + k] = Math.min(d, y + HAUT + 0.33); } }
    // un trottoir n'a rien à faire sur la chaussée du dessus : triangle testé en sept points
    if (trottoir && q && q.s > 0.5 && q.s < 60) for (const [a, b, c] of SEPT) if (P.surRue(pos[t] * a + pos[t + 3] * b + pos[t + 6] * c, pos[t + 2] * a + pos[t + 5] * b + pos[t + 8] * c, -0.6)) { ote = true; break; }
    if (ote) { n++; continue; } if (w !== t) { for (let k = 0; k < 9; k++) pos[w + k] = pos[t + k]; if (uv) for (let k = 0; k < 6; k++) uv[(w / 9) * 6 + k] = uv[(t / 9) * 6 + k]; } w += 9;
  }
  pos.length = w; if (uv) uv.length = (w / 9) * 6; return n;
}


/** un mur d'immeuble passe-t-il au-dessus d'un tube trop près du sol ? rend la hauteur où il doit commencer (0 : non) */
export function relever(P, x1, z1, x2, z2, pied) {
  let m = 0; const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 1.5)); for (let k = 0; k <= n; k++) { const q = P.pres(x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n); if (!q || q.s < 0 || q.s > q.t.L || Math.abs(q.d) > TUN_HW + COQUE) continue; const y = P.y(q.t, q.s) + HAUT; if (y > pied) m = Math.max(m, y + 0.1); }
  return m;
}

/** PARAPET (29/12/2026) entre la rue qui passe par-dessus et le vide des deux bouches : points [x, z, dehors x, dehors z, y] tous les
 *  mètres, au bord du palier, d'un flanc à l'autre, tant qu'il y a du vide devant. `H` : le sol vu de la rue */
export function bordHaut(P, H, S = MORD + 1.5) {
  const T = P.tubes.map((t) => { const i = Math.round(-t.D[0] / PAS); return { t, ux: t.ux[i], uz: t.uz[i], at: (s, d) => { const f = borne((s - t.D[0]) / PAS, 0, t.N - 1.001), k = f | 0, g = f - k; return [t.X[k] + (t.X[k + 1] - t.X[k]) * g - t.uz[k] * d, t.Z[k] + (t.Z[k + 1] - t.Z[k]) * g + t.ux[k] * d]; } }; });
  const A = T[0], dx = -A.uz, dz = A.ux; T.sort((a, b) => a.at(S, 0)[0] * dx + a.at(S, 0)[1] * dz - b.at(S, 0)[0] * dx - b.at(S, 0)[1] * dz); // (du tube de gauche à celui de droite, en allant vers l'ouest)
  const ec = T.length > 1 ? Math.hypot(T[1].at(S, 0)[0] - T[0].at(S, 0)[0], T[1].at(S, 0)[1] - T[0].at(S, 0)[1]) / 2 : 0, L = [];
  const vide = (e, d) => { const a = e.at(S, d), b = e.at(MORD - 4, d); return H(...a) - H(...b) > 0.7; }, point = (e, d) => { const [x, z] = e.at(S, d); return [x, z, -e.ux, -e.uz, H(x, z)]; };
  T.forEach((e, n) => { const g = n ? -ec + 1 : -17, h = n < T.length - 1 ? ec - 1 : 17; for (let d = g; d <= h; d++) if (Math.abs(d) < PLAT || vide(e, d)) L.push(point(e, d)); });
  for (const k of [2, 3]) for (let tour = 0; tour < 2; tour++) { const B = L.map((q) => q[k]); L.forEach((q, i) => { if (i && i + 1 < L.length) q[k] = (B[i - 1] + B[i] + B[i + 1]) / 3; }); }
  { const Y = L.map((q) => q[4]); L.forEach((q, i) => { let m = 0, c = 0; for (let j = Math.max(0, i - 3); j <= Math.min(L.length - 1, i + 3); j++) { m += Y[j]; c++; } q[4] = Math.max(m / c, Y[i] - 0.15); }); }
  return L;
}

/** le tout : maillages, murs, panneaux, sol. `socles` : bas des murs relevés [x1, z1, x2, z2, bas, haut] */
export function batirTunnel(ctx, P, socles = []) {
  const { prof, perim, PT, mVoute, mSol, mBeton, mNoir } = tunnelDecor(), G = new THREE.Group(); G.name = 'tunnel-fourviere'; Object.assign(G.userData, { noCull: true, noTile: true, dansInterieur: true }); ctx.scene.add(G);
  const poser = (m, nom, dedans = true) => { m.name = nom; Object.assign(m.userData, { noCull: true, noTile: true, noSeason: true, dansInterieur: dedans }); G.add(m); return m; };
  const geo = (pos, uv, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (idx) g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g; };
  const beton = [], blanc = [], quad = (A, a, b, c, d) => A.push(...a, ...b, ...c, ...a, ...c, ...d);
  const Hsol = ctx.terrainHeight, bouches = [];
  P.tubes.forEach((t, e) => {
    const at = (s, d, h) => { const i = borne((s - t.D[0]) / PAS, 0, t.N - 1.001), k = i | 0, f = i - k, ux = t.ux[k] + (t.ux[k + 1] - t.ux[k]) * f, uz = t.uz[k] + (t.uz[k + 1] - t.uz[k]) * f; return [t.X[k] + (t.X[k + 1] - t.X[k]) * f - uz * d, P.y(t, s) + h, t.Z[k] + (t.Z[k + 1] - t.Z[k]) * f + ux * d]; };
    t.at = at; const nS = Math.ceil(t.L / 6), ds = Array.from({ length: nS + 1 }, (_, i) => (i * t.L) / nS);
    const balayer = (S, pr, uvs) => { const pos = [], uv = [], idx = [], n = pr.length; S.forEach((s, r) => pr.forEach(([d, h], k) => { pos.push(...at(s, d, h)); uv.push(s / TUN_PAS, uvs?.[k] ?? 0); if (r && k) { const a = (r - 1) * n + k - 1, c = a + n; idx.push(a, a + 1, c, a + 1, c + 1, c); } })); return geo(pos, uv, idx); };
    t.voute = poser(new THREE.Mesh(balayer(ds, prof, perim.map((q) => q / PT)), mVoute), `fourviere-voute-${e}`); t.sol = poser(new THREE.Mesh(balayer([-2.5, ...ds, t.L + 2.5], [[TUN_HW, 0.04], [-TUN_HW, 0.04]], [0, 1]), mSol), `fourviere-sol-${e}`);
    for (let s = 1; s + 6 < t.L; s += 6) { for (const d of [-3.25, 3.25]) quad(blanc, at(s, d - 0.07, 0.06), at(s, d + 0.07, 0.06), at(s + 6, d + 0.07, 0.06), at(s + 6, d - 0.07, 0.06)); if (s % 12 < 6) quad(blanc, at(s, -0.06, 0.06), at(s, 0.06, 0.06), at(s + 3, 0.06, 0.06), at(s + 3, -0.06, 0.06)); }
    // la coque de béton, là où elle sort de terre
    const nu = []; for (let s = 0; s < t.L; s += PAS) { const c = P.lire(t.couvert, t, s); if (c < 0.6 && (s < MORD + 2 || s > t.L - 110)) nu.push(s); }
    const ext = [[-TUN_HW - COQUE, -1], [-TUN_HW - COQUE, HAUT - 1.6], [-TUN_HW + 1.2, HAUT], [TUN_HW - 1.2, HAUT], [TUN_HW + COQUE, HAUT - 1.6], [TUN_HW + COQUE, -1]];
    t.nu = [0, 0]; for (const s of nu) { if (s < 200) t.nu[0] = Math.max(t.nu[0], s + PAS); if (s > t.L - 250) t.nu[1] = Math.max(t.nu[1], t.L - s); for (let k = 0; k + 1 < ext.length; k++) quad(beton, at(s, ...ext[k]), at(Math.min(t.L, s + PAS), ...ext[k]), at(Math.min(t.L, s + PAS), ...ext[k + 1]), at(s, ...ext[k + 1])); }
    // têtes : un mur percé, et ses ailes qui descendent le long de la tranchée
    for (const [s, sens] of [[0, -1], [t.L, 1]]) {
      const W = TUN_HW + 3.4, HT = HAUT + 1.5, F = new THREE.Shape(); F.moveTo(-W, -1.5); F.lineTo(W, -1.5); F.lineTo(W, HT - 1.4); F.lineTo(TUN_HW, HT); F.lineTo(-TUN_HW, HT); F.lineTo(-W, HT - 1.4); F.closePath();
      const trou = new THREE.Path(); trou.moveTo(-TUN_HW, -0.6); prof.forEach(([d, h]) => trou.lineTo(d, h)); trou.lineTo(TUN_HW, -0.6); trou.closePath(); F.holes.push(trou);
      const E = new THREE.ExtrudeGeometry(F, { depth: 1, bevelEnabled: false }).toNonIndexed(), p = E.attributes.position; for (let k = 0; k < p.count; k++) beton.push(...at(s, p.getX(k), p.getY(k)).map((v, q) => v + [t.ux[s ? t.N - 1 - Math.round(SORTIE / PAS) : Math.round(-t.D[0] / PAS)], 0, t.uz[s ? t.N - 1 - Math.round(SORTIE / PAS) : Math.round(-t.D[0] / PAS)]][q] * sens * (p.getZ(k) - 0.1))); E.dispose();
      for (const c of [-1, 1]) for (let q = 0; q < (sens < 0 ? 12 : 6); q++) { // ailes
        const bd = () => PLAT, A = (m) => { const S = s + sens * m, w = bd(S), b = at(S, c * (w + 0.5), 0), g = at(S, c * (w + 2.4), 0); return [S, w, Math.max(0.35, Math.min(HT - 1.4, Hsol(g[0], g[2]) - b[1] + 0.35))]; }, [s1, w1, h1] = A(q * 4 + 0.6), [s2, w2, h2] = A(q * 4 + 4.6); if (sens > 0 && q * 4 + 4.6 > SORTIE - 2 || h1 + h2 < 1.3) continue;
        { const m = at((s1 + s2) / 2, c * ((w1 + w2) / 2 + 0.4), 0); if (P.surRue(m[0], m[2], 0.2)) continue; }
        const I = 0.2, O = 1.8, a = at(s1, c * (w1 + I), -0.6), b = at(s2, c * (w2 + I), -0.6), a1 = at(s1, c * (w1 + I), h1), b1 = at(s2, c * (w2 + I), h2), a2 = at(s1, c * (w1 + O), h1), b2 = at(s2, c * (w2 + O), h2), a3 = at(s1, c * (w1 + O), -0.6), b3 = at(s2, c * (w2 + O), -0.6); quad(beton, a, b, b1, a1); quad(beton, a1, b1, b2, a2); quad(beton, a3, b3, b2, a2); quad(beton, b, b1, b2, b3); quad(beton, a, a1, a2, a3);
        ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.4, maxX: Math.max(a[0], b[0]) + 0.4, minZ: Math.min(a[2], b[2]) - 0.4, maxZ: Math.max(a[2], b[2]) + 0.4, minY: Math.min(a[1], b[1]), maxY: Math.min(a1[1], b1[1]), seg: [(a[0] + a2[0]) / 2, (a[2] + a2[2]) / 2, (b[0] + b2[0]) / 2, (b[2] + b2[2]) / 2] });
      }
      for (const c of [-1, 1]) { const a = at(s, c * (TUN_HW + 0.3), 0), b = at(s, c * W, 0); ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.6, maxX: Math.max(a[0], b[0]) + 0.6, minZ: Math.min(a[2], b[2]) - 0.6, maxZ: Math.max(a[2], b[2]) + 0.6, minY: a[1] - 1, maxY: a[1] + HT - 1.4, seg: [a[0], a[2], b[0], b[2]] }); }
      const i = s ? t.N - 1 - Math.round(SORTIE / PAS) : Math.round(-t.D[0] / PAS), nx = t.ux[i] * sens, nz = t.uz[i] * sens; bouches.push({ t, s, sens, nx, nz, p: at(s, 0, 0) });
      const entree = (s === 0) === t.entreeEst; panneau(at(s, 0, TUN_CLE + 1.05), nx, nz, 1.02, 8.6, 1.5, entree ? ['TUNNEL DE FOURVIÈRE', s ? 'Lyon centre · Marseille  —  1 850 m' : 'Tassin · Paris  —  1 850 m'] : ['TUNNEL DE FOURVIÈRE', 'SENS INTERDIT'], entree ? '#1c4a8c' : '#a3232b');
      // vu de dehors, le fond est noir
      const f = poser(new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 1, TUN_CLE + 1.5), mNoir), 'fourviere-noir'), g = at(s - sens * 150, 0, TUN_CLE / 2); f.position.set(...g); { const j = borne(Math.round((s - sens * 150 - t.D[0]) / PAS), 0, t.N - 1); f.rotation.y = Math.atan2(t.ux[j], t.uz[j]); } bouches.at(-1).noir = f;
    }
  });
  // le mur de tête entre la rue du dessus et les bouches : parapet, couronnement qui déborde, parement jusqu'en bas
  const haut = P.bord ?? [], TETE = 3.2, EP = 0.45, GC = 1.05; for (let i = 0; i + 1 < haut.length; i++) {
    const [a, b] = [haut[i], haut[i + 1]]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 4) continue; const q = (p, m, y) => [p[0] + p[2] * m, y, p[1] + p[3] * m], bas = (p) => { const e = P.pres(p[0] + p[2] * TETE, p[1] + p[3] * TETE, {}); return e && Math.abs(e.d) < TUN_HW + COQUE - 0.2 ? P.y(e.t, Math.max(0, e.s)) + HAUT - 0.25 : (e ? P.y(e.t, Math.max(0, e.s)) : a[4] - 8) - 0.6; };
    quad(beton, q(a, 0, a[4] - 0.4), q(b, 0, b[4] - 0.4), q(b, 0, b[4] + GC), q(a, 0, a[4] + GC)); quad(beton, q(a, 0, a[4] + GC), q(b, 0, b[4] + GC), q(b, EP, b[4] + GC), q(a, EP, a[4] + GC)); quad(beton, q(b, EP, b[4] - 0.3), q(a, EP, a[4] - 0.3), q(a, EP, a[4] + GC), q(b, EP, b[4] + GC));
    quad(beton, q(a, EP, a[4] + 0.12), q(b, EP, b[4] + 0.12), q(b, TETE, b[4] + 0.05), q(a, TETE, a[4] + 0.05)); quad(beton, q(b, TETE, bas(b)), q(a, TETE, bas(a)), q(a, TETE, a[4] + 0.05), q(b, TETE, b[4] + 0.05));
    for (const [p, fin] of [[a, !i], [b, i + 2 === haut.length]]) if (fin) { quad(beton, q(p, 0, p[4] - 0.4), q(p, EP, p[4] - 0.4), q(p, EP, p[4] + GC), q(p, 0, p[4] + GC)); quad(beton, q(p, 0, bas(p)), q(p, TETE, bas(p)), q(p, TETE, p[4] + 0.05), q(p, 0, p[4] + 0.05)); }
    const A = q(a, EP / 2, 0), B = q(b, EP / 2, 0); ctx.colliders.push({ minX: Math.min(A[0], B[0]) - 0.3, maxX: Math.max(A[0], B[0]) + 0.3, minZ: Math.min(A[2], B[2]) - 0.3, maxZ: Math.max(A[2], B[2]) + 0.3, minY: Math.min(a[4], b[4]) - 0.4, maxY: Math.max(a[4], b[4]) + GC, seg: [A[0], A[2], B[0], B[2]] });
  }
  // sous un immeuble relevé : un socle de béton, percé là où passent les tubes
  for (const [x1, z1, x2, z2, bas, haut] of socles) {
    const L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / 0.6)); let deb = -1; for (let k = 0; k <= n; k++) {
      const m = (k + 0.5) / n, q = k < n ? P.pres(x1 + (x2 - x1) * m, z1 + (z2 - z1) * m) : null, plein = k < n && !(q && q.s > 0 && q.s < q.t.L && Math.abs(q.d) < TUN_HW + COQUE / 2); if (plein) { if (deb < 0) deb = k; continue; } if (deb < 0) continue;
      const [a, b] = [deb / n, k / n], A = [x1 + (x2 - x1) * a, z1 + (z2 - z1) * a], B = [x1 + (x2 - x1) * b, z1 + (z2 - z1) * b]; deb = -1; quad(beton, [A[0], bas, A[1]], [B[0], bas, B[1]], [B[0], haut, B[1]], [A[0], haut, A[1]]); ctx.colliders.pushMur?.(A[0], A[1], B[0], B[1], bas, haut);
    }
  }
  const mB = mBeton.clone(); mB.side = THREE.DoubleSide; const mb = poser(new THREE.Mesh(geo(beton), mB), 'fourviere-beton', false); mb.castShadow = mb.receiveShadow = true;
  poser(new THREE.Mesh(geo(blanc), new THREE.MeshBasicMaterial({ color: 0xc9c6bc, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), 'fourviere-lignes');
  function panneau([x, y, z], nx, nz, avance, l, h, [a, b], fond, pied = 0) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / l); const g = c.getContext('2d'), H = c.height; g.fillStyle = fond; g.fillRect(0, 0, 1024, H); g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(9, 9, 1006, H - 18); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const ecrire = (s, yy, px) => { do g.font = `700 ${px}px "Arial Narrow", Arial, sans-serif`; while (g.measureText(s).width > 930 && (px -= 3) > 24); g.fillText(s, 512, yy); }; ecrire(a, H * 0.35, H * 0.4); ecrire(b, H * 0.73, H * 0.27);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = poser(new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 })), 'fourviere-panneau', false); m.position.set(x + nx * avance, y + h / 2, z + nz * avance); m.rotation.y = Math.atan2(nx, nz);
    if (!pied) return; const tx = nz, tz = -nx, ac = new THREE.MeshLambertMaterial({ color: 0x8b8f92 }), dos = poser(new THREE.Mesh(new THREE.BoxGeometry(l, h, 0.06), ac), 'fourviere-dos', false); dos.position.set(x - nx * 0.05, y + h / 2, z - nz * 0.05); dos.rotation.y = m.rotation.y;
    for (const k of [-0.36, 0.36]) { const p = poser(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, pied + h, 8), ac), 'fourviere-mat', false), px = x + tx * l * k - nx * 0.14, pz = z + tz * l * k - nz * 0.14; p.position.set(px, y + (h - pied) / 2, pz); ctx.colliders.push({ minX: px - 0.1, maxX: px + 0.1, minZ: pz - 0.1, maxZ: pz + 0.1, minY: y - pied, maxY: y + h }); }
  }
  const A = P.tubes.find((t) => t.entreeEst) ?? P.tubes[0];
  { const [x, y, z] = A.at(-64, 8.2, 0), i = Math.round((-64 - A.D[0]) / PAS); panneau([x, Math.max(y, Hsol(x, z)) + 2.3, z], -A.ux[i], -A.uz[i], 0, 4.6, 1.7, ['TUNNEL DE FOURVIÈRE', '↑  Tassin · Paris'], '#1c4a8c', 2.4); }
  ctx.pois?.push({ id: 'tunnel-fourviere', nom: 'Tunnel de Fourvière', emoji: '🚘', x: A.at(-10, 0, 0)[0], z: A.at(-10, 0, 0)[2] });

  // ---------- on y roule
  const o = {}, o2 = {}, F = ctx.tunnelFv; let dedans = null; // le tube où est le joueur
  const sous = (x, z, y, m = 0) => { const q = P.pres(x, z, o); return q && q.s > 0 && q.s < q.t.L && Math.abs(q.d) < TUN_HW + 0.35 + m && y < P.y(q.t, q.s) + 5.2 ? q : null; };
  ctx.terrainHeight = (x, z) => {
    const sy = ctx.solY; if (sy === undefined ? dedans : sy > -1e8) {
      const q = P.pres(x, z, o); if (q && q.s > 0 && q.s < q.t.L) { const y = P.y(q.t, q.s), c = Math.abs(q.d); if (c < TUN_HW + 0.35 && (sy === undefined || sy < y + 5.2)) return y + 0.04; if (c < TUN_HW + COQUE && sy > y + 5.2) return Math.max(Hsol(x, z), P.lire(q.t.couvert, q.t, q.s) < 0.6 ? y + HAUT : -99); }
    }
    return Hsol(x, z);
  };
  const avant = ctx.dansTunnel; ctx.dansTunnel = (x, z) => (dedans && !!sous(x, z, -1e6)) || !!avant?.(x, z);
  // murs du tube : seulement autour du joueur (ils n'existent pas pour ce qui se pose sur la colline)
  let murs = [], mS = 1e9, mT = null; const oter = () => { for (const m of murs) ctx.colliders.remove(m); murs = []; mT = null; mS = 1e9; };
  const monter = (t, s) => { oter(); mT = t; mS = s; for (let a = Math.max(0, Math.floor((s - 130) / 10) * 10); a < Math.min(t.L, s + 130); a += 10) for (const c of [-1, 1]) { const p = t.at(a, c * (TUN_HW - 0.1), 0), q = t.at(Math.min(t.L, a + 10), c * (TUN_HW - 0.1), 0), m = { minX: Math.min(p[0], q[0]) - 0.3, maxX: Math.max(p[0], q[0]) + 0.3, minZ: Math.min(p[2], q[2]) - 0.3, maxZ: Math.max(p[2], q[2]) + 0.3, minY: Math.min(p[1], q[1]) - 1, maxY: Math.max(p[1], q[1]) + 5, seg: [p[0], p[2], q[0], q[2]] }; ctx.colliders.push(m); murs.push(m); } };
  const cam = new THREE.Vector3(); F.dedans = () => dedans; F.presOuest = () => !!dedans && dedans.L - F.s < 320; F.s = 0;
  const bouge = () => {
    const p = ctx.playerPos?.(); if (!p) return; const q = sous(p.x, p.z, p.y); dedans = q ? q.t : null; if (q) F.s = q.s;
    const v = q ?? (() => { const r = P.pres(p.x, p.z, o2); return r && (r.s > -40 && r.s <= 0 || r.s >= r.t.L && r.s < r.t.L + 26) && p.y < P.y(r.t, borne(r.s, 0, r.t.L)) + 5 ? r : null; })();
    if (!v) { if (murs.length) oter(); } else if (mT !== v.t || Math.abs(v.s - mS) > 50) monter(v.t, v.s);
    ctx.camera.getWorldPosition(cam); const c = sous(cam.x, cam.z, cam.y, 0.3); let voir = !!c; for (const b of bouches) { const d = Math.hypot(cam.x - b.p[0], cam.z - b.p[2]), k = !c && d < 420; b.noir.visible = !c; voir ||= k; } G.children.forEach((m) => { if (m.userData.dansInterieur && m.name !== 'fourviere-noir') m.visible = voir; });
    if (ctx.sousVoute !== undefined && dedans) ctx.sousVoute = true;
  };
  ctx.updatables.push(bouge);
  (ctx.interieurs ??= []).push({ nom: 'tunnel-fourviere', get b() { const t = dedans; return t && bouches.filter((e) => e.t === t).map((e) => [Math.abs(e.s - F.s), e]).sort((a, c) => a[0] - c[0])[0]; },
    dedans: (p) => { const q = sous(p.x, p.z, p.y); return !!q && q.s > 6 && q.s < q.t.L - 6; }, get porte() { const e = this.b; return e && e[0] < 330 ? e[1].p : null; }, get nx() { return this.b?.[1].nx ?? 0; }, get nz() { return this.b?.[1].nz ?? 0; }, demi: TUN_HW, h: TUN_CLE });
  return { parapet: haut.length, longueur: P.tubes.map((t) => Math.round(t.L)), coque: P.tubes.map((t) => t.nu.map(Math.round)), socles: socles.length, triangles: Math.round((beton.length + blanc.length) / 9), pente: P.tubes.map((t) => +Math.max(...t.Y.map((y, i) => (i ? Math.abs(y - t.Y[i - 1]) / PAS : 0))).toFixed(3)) };
}
