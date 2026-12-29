// LA CHAUSSÉE ET LES MURS DE LA CHOULANS (28/12/2026, demande de Polo : « des textures au-dessus de la
// route… reprendre les murs extérieurs »). La montée était faite de bouts de rues, de trottoirs, de pavés et de
// terre-pleins empilés, et le sol du versant ressortait au travers. Ici, tout ce qui tombe dans le couloir de la course
// est découpé (rubans de rues, sol du terrain abaissé et maillé fin) et UNE chaussée continue le remplit, posée sur
// ctx.terrainHeight comme les roues. Dehors : murs de soutènement en pierre côté colline, parapet côté vide,
// muret ailleurs, et balises de virage bleues à l'extérieur des lacets.
import * as THREE from 'three';
import { choulans } from './choulans.js';
import { roadHalf } from './roadfit.js';
import { rubbleTexture } from './jardins.js';
import { swapMap } from '../render/matieres.js';

const PAS = 2, CASE = 8, borne = (v, a, b) => Math.max(a, Math.min(b, v)), h01 = (i, k = 0) => { let h = Math.imul(i + 17, 374761393) ^ Math.imul(k + 5, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const lisser = (A, n) => A.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - n); j <= Math.min(A.length - 1, i + n); j++) { s += A[j]; k++; } return s / k; });

/** le tracé (tous les 2 m, virages adoucis), sa largeur, et « suis-je dedans » ; AVANT le terrain */
export function planChoulans(roads, points = choulans.points) {
  let X = [], Z = [];
  for (let i = 0; i + 1 < points.length; i++) { const [ax, az] = points[i], [bx, bz] = points[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / PAS)); for (let k = 0; k < n; k++) { X.push(ax + ((bx - ax) * k) / n); Z.push(az + ((bz - az) * k) / n); } }
  X.push(points.at(-1)[0]); Z.push(points.at(-1)[1]); const bout = (A, B) => { B[0] = A[0]; B[B.length - 1] = A[A.length - 1]; return B; };
  X = bout(X, lisser(X, 2)); Z = bout(Z, lisser(Z, 2));
  const N = X.length, ux = new Float32Array(N), uz = new Float32Array(N), D = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1; ux[i] = (X[b] - X[a]) / l; uz[i] = (Z[b] - Z[a]) / l; D[i] = i ? D[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]) : 0; }
  for (let i = 0; i < N; i++) { const a = Math.max(0, i - 3), b = Math.min(N - 1, i + 3); R[i] = Math.atan2(ux[a] * uz[b] - uz[a] * ux[b], ux[a] * ux[b] + uz[a] * uz[b]) / Math.max(1, D[b] - D[a]); } // courbure (> 0 : tourne à droite)
  // sa rue (celle qu'on suit) donne la largeur et le sens unique ; les autres rues du voisinage
  const pres = [], x0 = Math.min(...X) - 30, x1 = Math.max(...X) + 30, z0 = Math.min(...Z) - 30, z1 = Math.max(...Z) + 30;
  for (const r of roads) for (let k = 0; k + 3 < r.p.length; k += 2) { const [ax, az, bx, bz] = r.p.slice(k, k + 4); if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(az, bz) < z0 || Math.min(az, bz) > z1) continue; const l = Math.hypot(bx - ax, bz - az); if (l > 0.05) pres.push({ ax, az, ux: (bx - ax) / l, uz: (bz - az) / l, l, h: roadHalf(r), o: r.o ?? 0, w: r.w, r }); }
  const surTroncon = (s, x, z, marge) => { const t = (x - s.ax) * s.ux + (z - s.az) * s.uz; if (t < -marge || t > s.l + marge) return Infinity; const c = borne(t, 0, s.l); return Math.hypot(x - s.ax - s.ux * c, z - s.az - s.uz * c); };
  let W = [], sens = []; const siennes = new Set();
  for (let i = 0; i < N; i++) { let b = null, bd = 2.6; for (const s of pres) { if (s.w < 5.5 || Math.abs(s.ux * ux[i] + s.uz * uz[i]) < 0.86) continue; const d = surTroncon(s, X[i], Z[i], 1); if (d < bd) { bd = d; b = s; } } if (b) siennes.add(b.r); W.push(b ? borne(b.h, 3.5, 5.2) : W.at(-1) ?? 3.6); sens.push(b ? b.o : sens.at(-1) ?? 0); }
  W = Float32Array.from(lisser(W, 5)); for (const r of siennes) r.terrasse = roadHalf(r) + 2.9; // (à plat jusqu'au pied des murs : colline.js)
  const G = new Map(), cle = (a, b) => a * 8192 + b;
  for (let i = 0; i < N; i++) { const k = cle(Math.floor(X[i] / CASE), Math.floor(Z[i] / CASE)); let t = G.get(k); if (!t) G.set(k, t = []); t.push(i); }
  /** point le plus proche de l'axe à moins de ~16 m : { i, d (distance), l (de côté, > 0 à droite) } */
  const out = { i: 0, d: 0, l: 0 };
  const pres16 = (x, z) => {
    const a = Math.floor(x / CASE), b = Math.floor(z / CASE); let bi = -1, bd = 1e9;
    for (let p = a - 2; p <= a + 2; p++) for (let q = b - 2; q <= b + 2; q++) { const t = G.get(cle(p, q)); if (t) for (const i of t) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    if (bi < 0) return null; const dx = x - X[bi], dz = z - Z[bi], av = dx * ux[bi] + dz * uz[bi]; out.i = bi; out.l = -dx * uz[bi] + dz * ux[bi]; out.d = Math.abs(av) > PAS * 1.2 ? Math.sqrt(bd) : Math.abs(out.l); return out;
  };
  const sep = prevoirSeparateur({ N, X, Z, ux, uz, D, W }, roads, siennes);
  return { sep, surSep: (x, z) => { if (!sep) return false; const p = pres16(x, z); return !!p && p.i >= sep.i0 - 2 && p.i <= sep.i1 + 2 && p.l < 0 && p.d < 15.5; },
    N, X, Z, ux, uz, D, R, W, sens, boite: [x0 + 24, x1 - 24, z0 + 24, z1 - 24], pres16, pres, surTroncon, siennes, debut: 0,
    dedans: (x, z, m = 0) => { const p = pres16(x, z); return !!p && p.d < W[p.i] + m; },
    /** (et un peu sous la chaussée d'à côté, dont le sol a été raccordé) de combien abaisser le SOL (maillage seulement) pour qu'il ne perce jamais la chaussée */
    creux: (x, z) => { const p = pres16(x, z); return p ? 0.24 * borne((W[p.i] + 1.95 - p.d) / 0.7, 0, 1) + 0.2 * borne((W[p.i] + 11 - p.d) / 1.5, 0, 1) : 0; } };
}

/** LE MUR DE BÉTON entre la chaussée qui monte et celle qui descend (28/12/2026, Polo : « il fait tout le long, jusqu'au
 *  croisement où soit on prend Choulans, soit on va en direction de Sainte-Foy ») : i0 → i1 (points de l'axe) et `l`,
 *  sa position de côté (< 0 : à gauche en montant) ; `f` : largeur du pied (les deux chaussées se touchent par endroits) */
export function prevoirSeparateur(P, roads, siennes = new Set()) {
  const noms = new Set([...siennes].map((r) => r.n).filter(Boolean)), S = []; if (!noms.size) return null;
  for (const r of roads) { if (siennes.has(r) || !r.o || r.w < 5.5 || !noms.has(r.n)) continue; for (let k = 0; k + 3 < r.p.length; k += 2) { const [ax, az, bx, bz] = r.p.slice(k, k + 4), l = Math.hypot(bx - ax, bz - az); if (l > 0.1) S.push({ ax, az, l, ux: ((bx - ax) / l) * Math.sign(r.o), uz: ((bz - az) / l) * Math.sign(r.o), dx: (bx - ax) / l, dz: (bz - az) / l, h: roadHalf(r) }); } }
  const E = new Float32Array(P.N).fill(NaN); // l'espace entre les deux bordures
  for (let i = 0; i < P.N; i++) for (const s of S) {
    if (s.ux * P.ux[i] + s.uz * P.uz[i] > -0.4) continue; const t = borne((P.X[i] - s.ax) * s.dx + (P.Z[i] - s.az) * s.dz, 0, s.l), x = s.ax + s.dx * t - P.X[i], z = s.az + s.dz * t - P.Z[i], d = Math.hypot(x, z), l = -x * P.uz[i] + z * P.ux[i];
    if (l > 0 || d > 25 || Math.abs(l) < d * 0.8) continue; const e = d - s.h - P.W[i]; if (e > -0.8 && e < 16.5 && !(E[i] < e)) E[i] = e;
  }
  let a0 = 0, b0 = -1; for (let a = 0; a < P.N;) { if (Number.isNaN(E[a])) { a++; continue; } let b = a, q = a; while (q + 1 < P.N && q - b < 6) { q++; if (!Number.isNaN(E[q])) b = q; } if (b - a > b0 - a0) { a0 = a; b0 = b; } a = b + 1; }
  if (b0 - a0 < 20) return null; for (let i = a0 + 1; i <= b0; i++) if (Number.isNaN(E[i])) E[i] = E[i - 1];
  const l = new Float32Array(P.N), f = new Float32Array(P.N), T = lisser([...E].map((v, i) => (i >= a0 && i <= b0 ? borne(v / 2, -0.3, 1.25) : 0)).slice(a0, b0 + 1), 4);
  for (let i = a0; i <= b0; i++) { l[i] = -(P.W[i] + T[i - a0]); f[i] = borne((T[i - a0] + 0.42) / 0.75, 0.55, 1); }
  return { i0: a0, i1: b0, l, f, espace: E };
}

/** le sol à plat en travers, d'un pied de mur à l'autre (colline.js ne terrasse que l'emprise de Fourvière) : rend la
 *  nouvelle hauteur du sol ; au-delà des murs, 2,8 m pour rejoindre la pente naturelle */
export function aplanirChoulans(P, base) {
  const brut = Array.from({ length: P.N }, (_, i) => base(P.X[i], P.Z[i])), Y = lisser(brut, 2).map((v, i) => (Math.abs(v - brut[i]) > 0.6 ? brut[i] : v)), B = P.boite;
  return (x, z) => {
    const h = base(x, z); if (x < B[0] - 6 || x > B[1] + 6 || z < B[2] - 6 || z > B[3] + 6 || h < -0.5) return h; // (boîte : 6 m de marge, le raccord en demande 10)
    const p = P.pres16(x, z); if (!p) return h; const k = borne((p.d - P.W[p.i] - 1.95) / 2.8, 0, 1); if (k >= 1) return h;
    const i = p.i, av = (x - P.X[i]) * P.ux[i] + (z - P.Z[i]) * P.uz[i]; if ((i === 0 && av < 0) || (i === P.N - 1 && av > 0)) return h;
    const j = av > 0 ? i + 1 : Math.max(0, i - 1), y = Y[i] + (Y[j] - Y[i]) * borne(Math.abs(av) / PAS, 0, 1); if (y < -0.5) return h;
    return y + (h - y) * k * k * (3 - 2 * k);
  };
}

/** retire d'une soupe de triangles (positions, uv facultatifs) ce qui tombe dans le couloir */
export function couperSoupe(P, pos, uv, yAxe, marge = () => 0.02) {
  const n = pos.length / 9, B = P.boite, plusP = [], plusU = [], pile = []; let garde = 0, coupes = 0;
  const cote = (a, i, j) => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 2] - a[j * 3 + 2]);
  // loin du couloir ? (centre à plus de sa largeur + le rayon du triangle)
  const loin = (cx, cy, cz, L) => { if (cx < B[0] - L || cx > B[1] + L || cz < B[2] - L || cz > B[3] + L) return true; const q = P.pres16(cx, cz); if (!q) return L < 16; return q.i < P.debut || q.d > P.W[q.i] + marge(q) + L * 0.67 + 0.05 || Math.abs(cy - yAxe(q.i)) > 3.5; };
  for (let t = 0; t < n; t++) {
    const o = t * 9, cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cy = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
    const L = Math.max(Math.hypot(pos[o] - pos[o + 3], pos[o + 2] - pos[o + 5]), Math.hypot(pos[o + 3] - pos[o + 6], pos[o + 5] - pos[o + 8]), Math.hypot(pos[o + 6] - pos[o], pos[o + 8] - pos[o + 2]));
    let touche = false;
    if (!loin(cx, cy, cz, L)) {
      const petits = []; pile.push([pos.slice(o, o + 9), uv ? uv.slice(t * 6, t * 6 + 6) : null]);
      while (pile.length) {
        const [a, b] = pile.pop(), mx = (a[0] + a[3] + a[6]) / 3, my = (a[1] + a[4] + a[7]) / 3, mz = (a[2] + a[5] + a[8]) / 3, C = [cote(a, 0, 1), cote(a, 1, 2), cote(a, 2, 0)], m = C.indexOf(Math.max(...C));
        if (loin(mx, my, mz, C[m])) { petits.push([a, b]); continue; }
        if (C[m] <= 0.7) { const q = P.pres16(mx, mz); if (q.d < P.W[q.i] + marge(q)) touche = true; else petits.push([a, b]); continue; }
        const i = m, j = (m + 1) % 3, k = (m + 2) % 3, v = (e) => [a[e * 3], a[e * 3 + 1], a[e * 3 + 2]], M = [0, 1, 2].map((c) => (a[i * 3 + c] + a[j * 3 + c]) / 2), w = (e) => [b[e * 2], b[e * 2 + 1]], um = b && [(b[i * 2] + b[j * 2]) / 2, (b[i * 2 + 1] + b[j * 2 + 1]) / 2];
        pile.push([[...v(i), ...M, ...v(k)], b && [...w(i), ...um, ...w(k)]], [[...M, ...v(j), ...v(k)], b && [...um, ...w(j), ...w(k)]]);
      }
      if (touche) { coupes++; for (const [a, b] of petits) { plusP.push(...a); if (b) plusU.push(...b); } }
    }
    if (touche) continue;
    if (garde !== t) { for (let c = 0; c < 9; c++) pos[garde * 9 + c] = pos[o + c]; if (uv) for (let c = 0; c < 6; c++) uv[garde * 6 + c] = uv[t * 6 + c]; }
    garde++;
  }
  if (coupes) { pos.length = garde * 9; for (const x of plusP) pos.push(x); if (uv) { uv.length = garde * 6; for (const x of plusU) uv.push(x); } }
  return coupes;
}

/** appelé par buildOsmRoads, juste avant d'en faire des maillages */
export function refaireChoulans(ctx, P, S) {
  const H = (x, z) => S.yAt(x, z), y0 = Array.from({ length: P.N }, (_, i) => H(P.X[i], P.Z[i])), yAxe = (i) => y0[i];
  while (P.debut < P.N && ctx.onBridge?.(P.X[P.debut], P.Z[P.debut])) P.debut++; P.debut = Math.min(P.N - 2, P.debut + 2);
  for (let i = S.plaques.length - 1; i >= 0; i--) if (P.dedans(S.plaques[i][1], S.plaques[i][3], 0.5)) S.plaques.splice(i, 1);
  const quad = (A, a, b, c, d, uv, U) => { A.push(...a, ...d, ...c, ...a, ...b, ...d); if (uv) uv.push(...U[0], ...U[3], ...U[2], ...U[0], ...U[1], ...U[3]); };
  const pt = (i, l, dy = 0) => { const x = P.X[i] - P.uz[i] * l, z = P.Z[i] + P.ux[i] * l; return [x, H(x, z) + dy, z]; };
  // autre rue à cet endroit (pas la nôtre) : ni bordure ni mur en travers
  const autreRue = (x, z, m) => P.pres.some((s) => !P.siennes.has(s.r) && P.surTroncon(s, x, z, m) < s.h + m) || P.pres.some((s) => P.siennes.has(s.r) && (() => { const q = P.pres16(x, z); return P.surTroncon(s, x, z, 0) < s.h + m && P.surTroncon(s, P.X[q?.i ?? 0], P.Z[q?.i ?? 0], 1) > 3; })());
  const M = prevoirMurs(ctx, P, H, y0, autreRue), mure = (i, k) => M[k].sorte[i] > 0; // k : 0 à gauche, 1 à droite
  let coupes = 0; for (const [p, u, large] of S.soupes) coupes += couperSoupe(P, p, u, yAxe, large ? (q) => (mure(q.i, q.l > 0 ? 1 : 0) ? 2.35 : 0.02) : undefined);
  // trottoir continu entre la bordure et le mur
  for (let i = P.debut; i + 1 < P.N; i++) for (const [k, s] of [[0, -1], [1, 1]]) {
    if (!mure(i, k) || !mure(i + 1, k)) continue; const c = (j, f) => pt(j, s * (P.W[j] + 0.22 + f * (M[k].off[j] - P.W[j] - 0.16)), 0.085), va = P.D[i] / 9, vb = P.D[i + 1] / 9;
    if (s > 0) quad(S.trottoir, c(i, 0), c(i, 1), c(i + 1, 0), c(i + 1, 1), S.trottoirUv, [[0, va], [0.18, va], [0, vb], [0.18, vb]]); else quad(S.trottoir, c(i, 1), c(i, 0), c(i + 1, 1), c(i + 1, 0), S.trottoirUv, [[0.18, va], [0, va], [0.18, vb], [0, vb]]);
  }
  // la chaussée : 6 bandes en travers, posée sur le sol des roues
  const K = 6;
  for (let i = P.debut; i + 1 < P.N; i++) {
    const va = P.D[i] / 9, vb = P.D[i + 1] / 9; for (let k = 0; k < K; k++) { const f = k / K, g = (k + 1) / K, L = (j, t) => (t * 2 - 1) * P.W[j]; quad(S.route, pt(i, L(i, f), 0.012), pt(i, L(i, g), 0.012), pt(i + 1, L(i + 1, f), 0.012), pt(i + 1, L(i + 1, g), 0.012), S.routeUv, [[f, va], [g, va], [f, vb], [g, vb]]); }
  }
  // marquage : rives continues, axe en tirets (3 m tous les 10 m)
  const bande = (A, i, a, b, dy) => quad(A, pt(i, a, dy), pt(i, b, dy), pt(i + 1, a, dy), pt(i + 1, b, dy));
  const libre = [-1, 1].map((s) => Array.from({ length: P.N }, (_, i) => { const l = s * (P.W[i] + 0.9), x = P.X[i] - P.uz[i] * l, z = P.Z[i] + P.ux[i] * l; return !autreRue(x, z, 0.2); }));
  for (let i = P.debut; i + 1 < P.N; i++) {
    if (i % 5 < 2) bande(S.lignes, i, -0.06, 0.06, 0.02);
    for (const [k, s] of [[0, -1], [1, 1]]) { if (!libre[k][i] || !libre[k][i + 1]) continue; const w = P.W[i]; bande(S.lignes, i, ...(s < 0 ? [-w + 0.3, -w + 0.42] : [w - 0.42, w - 0.3]), 0.02); }
  }
  // bordures de granit en volume (8 cm) et pied de talus : rien ne s'ouvre au bord de la chaussée
  for (let i = P.debut; i + 1 < P.N; i++) for (const [k, s] of [[0, -1], [1, 1]]) {
    if (!libre[k][i] || !libre[k][i + 1]) continue; const c = (j, l, dy) => pt(j, s * (P.W[j] + l), dy), q = (a, b, c2, d) => (s > 0 ? quad(S.bord, a, b, c2, d) : quad(S.bord, b, a, d, c2));
    q(c(i, 0, 0), c(i, 0.02, 0.09), c(i + 1, 0, 0), c(i + 1, 0.02, 0.09)); q(c(i, 0.02, 0.09), c(i, 0.24, 0.09), c(i + 1, 0.02, 0.09), c(i + 1, 0.24, 0.09)); q(c(i, 0.24, 0.09), c(i, 0.26, -0.3), c(i + 1, 0.24, 0.09), c(i + 1, 0.26, -0.3));
  }
  const separateur = P.sep && S.gba ? murCentral(ctx, P, H, M, S.gba) : 0;
  const stats = murs(ctx, P, H, y0, M); balises(ctx, P, H, autreRue);
  return (ctx.choulansRoute = { coupes, longueur: Math.round(P.D[P.N - 1] - P.D[P.debut]), separateur, ...stats });
}

// le mur central (profil routier en béton, 82 cm), d'un seul tenant, posé au bord de notre chaussée ; son pied descend
// jusqu'à la chaussée d'à côté, plus basse par endroits
const PROFIL = [[-0.3, 0], [-0.1, 0.3], [-0.08, 0.82], [0.08, 0.82], [0.1, 0.3], [0.3, 0]];
function murCentral(ctx, P, H, M, gba) {
  const { i0, i1, l, f } = P.sep, A = Math.max(i0, P.debut + 2), haut = (i) => M[0].sorte[i] === 3; let L = 0;
  const C = []; for (let i = A; i <= i1; i++) {
    const at = (m) => [P.X[i] - P.uz[i] * (l[i] + m), P.Z[i] + P.ux[i] * (l[i] + m)], [x, z] = at(0), y = H(x, z) - 0.1, bas = Math.min(y, H(...at(-0.9)) - 0.15), e = borne((Math.min(i - A, i1 - i) + 1.2) / 4, 0.3, 1); // (bouts abaissés)
    C.push({ x, z, y, P: [[-0.3, bas - y], ...PROFIL].map(([o, h]) => { const [px, pz] = at(o * f[i]); return [px, y + (h > 0 ? h * e : h), pz]; }) });
  }
  const bout = (Q, s) => { for (let k = 1; k + 1 < Q.length; k++) gba.push(...Q[0], ...(s > 0 ? [...Q[k], ...Q[k + 1]] : [...Q[k + 1], ...Q[k]])); };
  for (let j = 0; j + 1 < C.length; j++) {
    const a = C[j], b = C[j + 1], i = A + j; if (haut(i) && haut(i + 1)) { if (j && !haut(i - 1)) bout(a.P, 1); continue; } // (un vrai mur de soutènement sépare déjà)
    for (let k = 0; k + 1 < a.P.length; k++) gba.push(...a.P[k], ...b.P[k + 1], ...a.P[k + 1], ...a.P[k], ...b.P[k], ...b.P[k + 1]);
    if (!j) bout(a.P, -1); if (j + 2 === C.length) bout(b.P, 1); L += PAS;
    ctx.colliders.push({ minX: Math.min(a.x, b.x) - 0.3, maxX: Math.max(a.x, b.x) + 0.3, minZ: Math.min(a.z, b.z) - 0.3, maxZ: Math.max(a.z, b.z) + 0.3, minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) + 0.85, seg: [a.x, a.z, b.x, b.z] });
  }
  return L;
}

// ---------- murs
export function prevoirMurs(ctx, P, H, y0, autreRue, max = 6) { // (max : hauteur ; grandsAxes.js)
  const F = ctx.wallFlat ?? [], G = new Map(), cle = (a, b) => a * 8192 + b; // façades du voisinage, par cases de 12 m
  const B = P.boite, E = 26; // (hors de portée de l'axe : toute la ville est dans la liste)
  for (let k = 0; k + 5 < F.length; k += 6) { if ((F[k] < B[0] - E && F[k + 2] < B[0] - E) || (F[k] > B[1] + E && F[k + 2] > B[1] + E) || (F[k + 1] < B[2] - E && F[k + 3] < B[2] - E) || (F[k + 1] > B[3] + E && F[k + 3] > B[3] + E)) continue; const [a, b, c, d] = [F[k], F[k + 1], F[k + 2], F[k + 3]], n = Math.ceil(Math.hypot(c - a, d - b) / 6) || 1; for (let t = 0; t <= n; t++) { const x = a + ((c - a) * t) / n, z = b + ((d - b) * t) / n; if (!P.pres16(x, z)) continue; const q = cle(Math.floor(x / 12), Math.floor(z / 12)); let l = G.get(q); if (!l) G.set(q, l = []); if (l.at(-1) !== k) l.push(k); } }
  const facade = (x, z) => { let m = 1e9; for (let a = Math.floor(x / 12) - 1; a <= Math.floor(x / 12) + 1; a++) for (let b = Math.floor(z / 12) - 1; b <= Math.floor(z / 12) + 1; b++) for (const k of G.get(cle(a, b)) ?? []) { const ex = F[k + 2] - F[k], ez = F[k + 3] - F[k + 1], t = borne(((x - F[k]) * ex + (z - F[k + 1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); m = Math.min(m, Math.hypot(x - F[k] - ex * t, z - F[k + 1] - ez * t)); } return m; };
  const sortie = [];
  for (const s of [-1, 1]) {
    const off = [], sorte = [], haut = [];
    for (let i = 0; i < P.N; i++) {
      const l = P.W[i] + 1.75, at = (m) => { const q = s * (l + m); return [P.X[i] - P.uz[i] * q, P.Z[i] + P.ux[i] * q]; }, [x, z] = at(0), f = facade(x, z); off.push(l);
      if (i < P.debut + 6 || f < 1.6 || autreRue(x, z, 0.9) || autreRue(...at(1), 0.9) || P.pres16(x, z)?.d < l - 0.6) { sorte.push(0); haut.push(0); continue; }
      const m = Math.max(H(...at(4)), H(...at(6.5))) - y0[i], b = H(...at(6)) - y0[i];
      if (m > 1.1) { sorte.push(3); haut.push(borne(m + 0.35, 1.5, max)); } else if (b < -1.1) { sorte.push(2); haut.push(0.95); } else { sorte.push(f > 4 ? 1 : 0); haut.push(0.85); }
    }
    // on lisse : pas de mur qui change de sorte tous les deux mètres
    const S2 = sorte.map((v, i) => { if (!v) return 0; const c = [0, 0, 0, 0]; for (let j = Math.max(0, i - 5); j <= Math.min(P.N - 1, i + 5); j++) if (sorte[j]) c[sorte[j]]++; return c[3] >= 4 ? 3 : c[2] >= 4 ? 2 : c[1] ? 1 : v; });
    const L2 = haut.map((v, i) => { let t = 0, k = 0; for (let j = Math.max(0, i - 4); j <= Math.min(P.N - 1, i + 4); j++) if (S2[j]) { t += S2[j] === 3 ? Math.max(1.4, haut[j]) : haut[j] || 0.9; k++; } return k ? t / k : v; });
    // pas de bout de mur de moins de 9 m
    for (let a = 0; a < P.N;) { if (!S2[a]) { a++; continue; } let b = a; while (b + 1 < P.N && S2[b + 1]) b++; if (P.D[b] - P.D[a] < 9) for (let i = a; i <= b; i++) S2[i] = 0; a = b + 1; }
    if (s < 0 && P.sep) for (let i = P.sep.i0; i <= P.sep.i1; i++) if (S2[i] !== 3) S2[i] = 0; // (le mur de béton central y est)
    sortie.push({ off, sorte: S2, haut: L2 });
  }
  return sortie;
}
export function poserMurs(ctx, { V, C, T }, nom) {
  const maille = (A, mat, nom) => { if (!A.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(A.c, 3)); if (A.u) g.setAttribute('uv', new THREE.Float32BufferAttribute(A.u, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = nom; ctx.scene.add(m); return m; };
  const pierre = swapMap(new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(0.6, 0.85, 1.7), map: rubbleTexture(), vertexColors: true }), 'moellons', { color: new THREE.Color().setRGB(0.8, 1.3, 2.2) }); // (pierre grise et beige, pas la dorée des jardins)
  maille(V, pierre, `${nom}-murs`); maille(C, new THREE.MeshLambertMaterial({ color: 0xc9c2b2, vertexColors: true }), `${nom}-couvertines`); maille(T, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), `${nom}-talus`);
}
export const sacDeMurs = () => ({ V: { p: [], u: [], c: [] }, C: { p: [], c: [] }, T: { p: [], c: [] } });
/** `sac` : plusieurs rues versent leurs murs au même endroit, à poser d'un coup par `poserMurs` */
export function murs(ctx, P, H, y0, M, nom = 'choulans', sac = null) {
  const cle = (a, b) => a * 8192 + b;
  const { V, C, T } = sac ?? sacDeMurs(), zones = []; let n = 0; const long = { mur: 0, parapet: 0, muret: 0 };
  const EPAIS = 0.5;
  for (const [k0, s] of [[0, -1], [1, 1]]) {
    const { off, sorte: S2, haut: L2 } = M[k0];
    for (let a = 0; a < P.N;) {
      if (!S2[a]) { a++; continue; } let b = a; while (b + 1 < P.N && S2[b + 1]) b++;
      pan(a, b); a = b + 1;
    }
    function pan(a, b) {
      const pts = []; for (let i = a; i <= b; i++) {
        const q = s * off[i], x = P.X[i] - P.uz[i] * q, z = P.Z[i] + P.ux[i] * q, nx = -P.uz[i] * s, nz = P.ux[i] * s, y = Math.min(H(x, z), y0[i] + 0.4), top = y + L2[i] * borne((Math.min(i - a, b - i) + 2) / 5, 0.35, 1);
        const dehors = Math.min(H(x + nx * 1.2, z + nz * 1.2), H(x + nx * 3, z + nz * 3)); pts.push({ x, z, nx, nz, pied: y - 0.4, arr: Math.max(top - 7, Math.min(y - 0.4, dehors - 0.4)), top, d: P.D[i] }); zones.push(x, z);
        long[['', 'muret', 'parapet', 'mur'][S2[i]]] += PAS;
      }
      const tri = (A, p, q, r, c, u) => { A.p.push(...p, ...q, ...r); if (u) A.u.push(...u[0], ...u[1], ...u[2]); for (const k of c) A.c.push(...k); };
      const face = (A, p0, p1, q0, q1, k0, k1, u) => { // p : bas/haut au début, q : bas/haut à la fin ; ordre donné par le côté
        const f = (x, y, z, c, w) => tri(A, x, y, z, c, w); if (s > 0) { f(p0, p1, q1, [k0, k1, k1], u && [u[0], u[1], u[3]]); f(p0, q1, q0, [k0, k1, k0], u && [u[0], u[3], u[2]]); } else { f(p0, q1, p1, [k0, k1, k1], u && [u[0], u[3], u[1]]); f(p0, q0, q1, [k0, k0, k1], u && [u[0], u[2], u[3]]); } };
      const gris = (v) => [v * 1.0, v * 0.965, v * 0.9];
      for (let i = 0; i + 1 < pts.length; i++) {
        const A = pts[i], B = pts[i + 1], at = (p, m, y) => [p.x + p.nx * m, y, p.z + p.nz * m], fruit = (p) => 0.035 * (p.top - p.pied), E = 3; // (largeur d'une image de moellons, m)
        const g0 = 0.92 + 0.14 * h01(Math.floor(A.d / 14), s + 3), sale = 0.74 + 0.2 * h01(Math.floor(A.d / 3), s + 9), y1 = Math.min(A.top, B.top);
        const uv = (p, y) => [p.d / E, y / E];
        // parement : pied humide et sombre, haut taché de coulures
        const mi = (p) => p.pied + (p.top - p.pied) * 0.3;
        face(V, at(A, 0, A.pied), at(A, fruit(A) * 0.3, mi(A)), at(B, 0, B.pied), at(B, fruit(B) * 0.3, mi(B)), gris(g0 * 0.62), gris(g0), [uv(A, A.pied), uv(A, mi(A)), uv(B, B.pied), uv(B, mi(B))]);
        face(V, at(A, fruit(A) * 0.3, mi(A)), at(A, fruit(A), A.top), at(B, fruit(B) * 0.3, mi(B)), at(B, fruit(B), B.top), gris(g0), gris(g0 * (y1 - A.pied > 1.8 ? sale : 0.92)), [uv(A, mi(A)), uv(A, A.top), uv(B, mi(B)), uv(B, B.top)]);
        const fa = fruit(A) + EPAIS, fb = fruit(B) + EPAIS; // dos du mur
        face(V, at(B, fb, B.arr), at(B, fb, B.top), at(A, fa, A.arr), at(A, fa, A.top), gris(g0 * 0.8), gris(g0 * 0.9), [uv(B, B.arr), uv(B, B.top), uv(A, A.arr), uv(A, A.top)]);
        // couvertine de pierre de taille, qui déborde de 6 cm
        const c = gris(0.93 + 0.05 * h01(Math.floor(A.d / 2), s)), c2 = c.map((v) => v * 0.7), m0 = (p) => fruit(p) - 0.06, m1 = (p) => fruit(p) + EPAIS + 0.06, hc = 0.13;
        face(C, at(A, m0(A), A.top - 0.01), at(A, m0(A), A.top + hc), at(B, m0(B), B.top - 0.01), at(B, m0(B), B.top + hc), c2, c);
        face(C, at(A, m0(A), A.top + hc), at(A, m1(A), A.top + hc), at(B, m0(B), B.top + hc), at(B, m1(B), B.top + hc), c, c);
        face(C, at(B, m1(B), B.top - 0.01), at(B, m1(B), B.top + hc), at(A, m1(A), A.top - 0.01), at(A, m1(A), A.top + hc), c2, c);
        // derrière un mur de soutènement, la terre arrive en haut
        if (S2[a + i] === 3 && S2[a + i + 1] === 3) {
          const loin = (p) => { let m = 1.2; while (m < 9 && H(p.x + p.nx * m, p.z + p.nz * m) < p.top - 0.2) m += 0.5; return m; }, la = loin(A), lb = loin(B), v = 0.75 + 0.3 * h01(a + i, 4), h1 = [0.1 * v, 0.13 * v, 0.05 * v], h2 = [0.12 * v, 0.13 * v, 0.06 * v];
          face(T, at(A, fa - 0.05, A.top - 0.02), at(A, la, H(A.x + A.nx * la, A.z + A.nz * la) + 0.05), at(B, fb - 0.05, B.top - 0.02), at(B, lb, H(B.x + B.nx * lb, B.z + B.nz * lb) + 0.05), h1, h2);
        }
      }
      for (const [p, sens2] of [[pts[0], -1], [pts.at(-1), 1]]) { const at = (m, y) => [p.x + p.nx * m, y, p.z + p.nz * m], f = 0.035 * (p.top - p.pied), g = gris(0.75), u = [[0, p.pied / 3], [0, p.top / 3], [0.25, p.pied / 3], [0.25, p.top / 3]], q = [at(0, p.pied), at(f, p.top), at(EPAIS, p.pied), at(EPAIS + f, p.top)]; if (sens2 < 0) face(V, q[2], q[3], q[0], q[1], g, g, [u[2], u[3], u[0], u[1]]); else face(V, ...q, g, g, u); }
      for (let i = 0; i + 1 < pts.length; i += 2) { const A = pts[i], B = pts[Math.min(pts.length - 1, i + 2)], m = 0.25, seg = [A.x + A.nx * m, A.z + A.nz * m, B.x + B.nx * m, B.z + B.nz * m]; n++; ctx.colliders.push({ minX: Math.min(seg[0], seg[2]) - 0.3, maxX: Math.max(seg[0], seg[2]) + 0.3, minZ: Math.min(seg[1], seg[3]) - 0.3, maxZ: Math.max(seg[1], seg[3]) + 0.3, minY: Math.min(A.pied, B.pied), maxY: Math.min(A.top, B.top) + 0.12, seg }); }
    }
  }
  if (!sac) poserMurs(ctx, { V, C, T }, nom);
  // ni haie, ni arbre, ni clôture de jardin sur la chaussée ou contre les murs
  const Z = new Map(); for (let k = 0; k < zones.length; k += 2) { const q = cle(Math.floor(zones[k] / 6), Math.floor(zones[k + 1] / 6)); let l = Z.get(q); if (!l) Z.set(q, l = []); l.push(zones[k], zones[k + 1]); }
  const presMur = (x, z) => { for (let a = Math.floor(x / 6) - 1; a <= Math.floor(x / 6) + 1; a++) for (let b = Math.floor(z / 6) - 1; b <= Math.floor(z / 6) + 1; b++) { const l = Z.get(cle(a, b)); if (l) for (let k = 0; k < l.length; k += 2) if ((l[k] - x) ** 2 + (l[k + 1] - z) ** 2 < 12) return true; } return false; };
  const reserve = (x, z) => P.dedans(x, z, 1.9) || presMur(x, z); if (nom === 'choulans') ctx.choulansReserve = reserve;
  return { murs: long, colliders: n, reserve };
}

// ---------- balises de virage (bleues à chevron blanc), à l'extérieur des lacets : de vraies balises de route
function balises(ctx, P, H, autreRue) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  for (const [x, d] of [[0, 1], [64, -1]]) { g.fillStyle = '#eef0ee'; g.fillRect(x, 0, 64, 64); g.fillStyle = '#1b3f8f'; g.fillRect(x + 3, 3, 58, 58); g.fillStyle = '#f4f5f2'; g.beginPath(); const X = (v) => x + (d > 0 ? v : 64 - v); g.moveTo(X(16), 8); g.lineTo(X(32), 8); g.lineTo(X(50), 32); g.lineTo(X(32), 56); g.lineTo(X(16), 56); g.lineTo(X(34), 32); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const p = [], u = []; let n = 0, der = -99;
  const quad = (o, a, b, h0, h1, u0, u1) => { const Q = [[o[0] - a[0] * b, o[1] + h0, o[2] - a[1] * b], [o[0] + a[0] * b, o[1] + h0, o[2] + a[1] * b], [o[0] - a[0] * b, o[1] + h1, o[2] - a[1] * b], [o[0] + a[0] * b, o[1] + h1, o[2] + a[1] * b]], U = [[u0, 0.02], [u1, 0.02], [u0, 0.98], [u1, 0.98]]; for (const k of [0, 1, 3, 0, 3, 2]) { p.push(...Q[k]); u.push(...U[k]); } };
  for (let i = P.debut + 4; i < P.N - 6; i++) {
    if (Math.abs(P.R[i]) < 1 / 32 || P.D[i] - der < 5.5) continue; const s = P.R[i] > 0 ? -1 : 1, l = s * (P.W[i] + 0.95), x = P.X[i] - P.uz[i] * l, z = P.Z[i] + P.ux[i] * l; if (autreRue(x, z, 0.4)) continue; der = P.D[i]; n++;
    // face à qui monte, tournée d'un quart vers la route ; > 0 tourne à droite
    const vx = -P.ux[i] * 0.86 + P.uz[i] * s * 0.5, vz = -P.uz[i] * 0.86 - P.ux[i] * s * 0.5, a = [vz, -vx], o = [x, H(x, z), z], droite = P.R[i] > 0;
    quad(o, a, 0.3, 0.62, 1.22, droite ? 0.004 : 0.504, droite ? 0.496 : 0.996); quad([o[0] - vx * 0.03, o[1], o[2] - vz * 0.03], [-a[0], -a[1]], 0.3, 0.62, 1.22, 0.002, 0.004); // (dos : blanc uni)
    quad([o[0] - vx * 0.015, o[1], o[2] - vz * 0.015], a, 0.03, -0.1, 0.62, 0.002, 0.004); quad([o[0] - vx * 0.02, o[1], o[2] - vz * 0.02], [-a[0], -a[1]], 0.03, -0.1, 0.62, 0.002, 0.004);
  }
  if (!n) return; const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); G.computeVertexNormals();
  const m = new THREE.Mesh(G, new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 })); m.name = 'choulans-balises'; m.userData.noShadow = true; ctx.scene.add(m);
}
