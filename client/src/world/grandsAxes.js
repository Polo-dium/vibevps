// LES GRANDS AXES À PLAT (28/12/2026, captures de Polo : « au bout du quai, au nord, la route est complètement à 45
// degrés en travers, alors qu'il y a un gros mur et que la route est en bas »). Le relief de la carte est trop flou
// pour savoir où passe une rue : là où une colline tombe sur un quai, la chaussée suivait le versant. Ici, chaque grand
// axe trop penché en travers est repéré, posé à plat — au niveau du quai quand il en longe un —, et la colline est
// tenue par un mur de pierre. Même outillage que La Choulans (choulansRoute.js). Le repérage et le profil sont PURS
// (tools/test-grands-axes.mjs).
import { planChoulans, poserMurs, prevoirMurs, murs, sacDeMurs } from './choulansRoute.js';
import { roadHalf } from './roadfit.js';

const borne = (v, a, b) => Math.max(a, Math.min(b, v)), CASE = 48, cle = (a, b) => a * 8192 + b;
const lisser = (A, n) => A.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - n); j <= Math.min(A.length - 1, i + n); j++) { s += A[j]; k++; } return s / k; });
export const DEVERS = 0.14, TROTTOIR = 1.7;

/** longueur (m) et pire dévers d'une rue penchée en travers */
export function devers(road, H, passe = () => false) {
  const h = roadHalf(road), p = road.p; let long = 0, pire = 0;
  for (let k = 0; k + 3 < p.length; k += 2) {
    const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l = Math.hypot(ex, ez); if (l < 0.5) continue; const n = Math.max(1, Math.round(l / 6)), nx = (-ez / l) * h, nz = (ex / l) * h;
    for (let q = 0; q < n; q++) { const x = p[k] + (ex * (q + 0.5)) / n, z = p[k + 1] + (ez * (q + 0.5)) / n; if (passe(x, z)) continue; const d = Math.abs(H(x + nx, z + nz) - H(x - nx, z - nz)) / (2 * h); if (d > DEVERS) long += l / n; if (d > pire) pire = d; }
  }
  return { long, pire };
}

/** les rues mises bout à bout (même nœud, à peu près dans l'axe) : [{ points, rues }] */
export function chainer(rues) {
  const reste = new Set(rues), nd = (x, z) => `${Math.round(x * 4)},${Math.round(z * 4)}`, L = [];
  const bouts = (r) => [[r.p[0], r.p[1]], [r.p.at(-2), r.p.at(-1)]];
  for (const r0 of rues) {
    if (!reste.has(r0)) continue; reste.delete(r0); let pts = []; for (let k = 0; k < r0.p.length; k += 2) pts.push([r0.p[k], r0.p[k + 1]]); const mes = [r0];
    for (const fin of [1, 0]) for (;;) {
      const [a, b] = fin ? [pts.at(-2), pts.at(-1)] : [pts[1], pts[0]], ux = b[0] - a[0], uz = b[1] - a[1], ul = Math.hypot(ux, uz) || 1; let m = null, mc = 0.8, me = 0;
      for (const r of reste) bouts(r).forEach((q, e) => { if (nd(...q) !== nd(...b)) return; const o = e ? [r.p.at(-4), r.p.at(-3)] : [r.p[2], r.p[3]], vx = o[0] - q[0], vz = o[1] - q[1], c = (ux * vx + uz * vz) / ul / (Math.hypot(vx, vz) || 1); if (c > mc) { mc = c; m = r; me = e; } });
      if (!m) break; reste.delete(m); mes.push(m); const q = []; for (let k = 0; k < m.p.length; k += 2) q.push([m.p[k], m.p[k + 1]]); if (me) q.reverse(); if (fin) pts.push(...q.slice(1)); else pts = [...q.reverse().slice(0, -1), ...pts];
    }
    L.push({ points: pts, rues: mes });
  }
  return L;
}

/** hauteur de la chaussée le long de l'axe : celle du plat d'à côté (quai, autre chaussée déjà posée) s'il y en a un en
 *  contrebas, sinon celle du sol sous l'axe. `P` : N, X, Z, ux, uz, W, D */
export function profil(P, H) { // (`P.petite` : rue de versant, jamais descendue au niveau de la rue d'en bas)
  const N = P.N, axe = [], bas = [], a = [];
  for (let i = 0; i < N; i++) {
    const y = H(P.X[i], P.Z[i]); let m = null;
    if (!P.petite) for (const s of [-1, 1]) for (let d = P.W[i] + 2; d <= P.W[i] + 20; d += 2.5) {
      const at = (q) => H(P.X[i] - P.uz[i] * s * q, P.Z[i] + P.ux[i] * s * q), h = at(d); if (h > y - 0.5 || h < -0.3 || y - h > 15) continue; if (Math.abs(at(d + 4) - h) < 0.45 && (m === null || h < m)) m = h;
    }
    axe.push(y); bas.push(m === null ? 0 : 1); a.push(m === null ? y : m + 0.12);
  }
  const f = lisser(lisser(bas, 7), 4), A = lisser(axe, 6), n = lisser(bas, 9), B = lisser(a.map((v, i) => v * bas[i]), 9).map((v, i) => (n[i] > 0.02 ? v / n[i] : axe[i])), T = P.D[N - 1];
  return axe.map((y, i) => { const g = borne(f[i] * 1.5 - 0.15, 0, 1), v = A[i] * (1 - g) + B[i] * g, k = borne(Math.min(P.D[i], T - P.D[i]) / 12, 0, 1); return y + (v - y) * k * k * (3 - 2 * k); });
}

const LOIN = 30, C8 = 8, MA = 4, RM = MA * Math.SQRT1_2; // portée (m) de « le point de l'axe le plus proche »
/** comme P.pres16 (choulansRoute.js), mais jusqu'à 30 m : il faut voir l'autre chaussée du quai. Le sol est lu des millions
 *  de fois au chargement : chaque maille de 4 m retient, à la première question, les seuls points de l'axe qui peuvent
 *  être les plus proches (4 à 8), ou qu'il n'y en a pas */
export function presLoin(P) {
  const G = new Map(), M = new Map(), out = { i: 0, d: 0, l: 0 }, R = Math.ceil((LOIN + RM) / C8); for (let i = 0; i < P.N; i++) { const k = cle(Math.floor(P.X[i] / C8), Math.floor(P.Z[i] / C8)); let t = G.get(k); if (!t) G.set(k, (t = [])); t.push(i); }
  const maille = (p, q) => {
    const x = (p + 0.5) * MA, z = (q + 0.5) * MA, a = Math.floor(x / C8), b = Math.floor(z / C8), I = [], E = []; let m = LOIN + RM;
    for (let u = a - R; u <= a + R; u++) for (let v = b - R; v <= b + R; v++) { const t = G.get(cle(u, v)); if (t) for (const i of t) { const d = Math.hypot(P.X[i] - x, P.Z[i] - z); if (d < m + 2 * RM) { I.push(i); E.push(d); if (d < m) m = d; } } }
    const L = I.filter((_, k) => E[k] <= m + 2 * RM + 1e-6); return L.length && m < LOIN + RM ? L : null;
  };
  return (x, z) => {
    const p = Math.floor(x / MA), q = Math.floor(z / MA), k = cle(p, q); let L = M.get(k); if (L === undefined) M.set(k, (L = maille(p, q))); if (!L) return null;
    let bi = -1, bd = LOIN * LOIN; for (let e = 0; e < L.length; e++) { const i = L[e], d = (P.X[i] - x) ** 2 + (P.Z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bi < 0) return null; const dx = x - P.X[bi], dz = z - P.Z[bi], av = dx * P.ux[bi] + dz * P.uz[bi]; out.i = bi; out.l = -dx * P.uz[bi] + dz * P.ux[bi]; out.d = Math.abs(av) > 2.4 ? Math.sqrt(bd) : Math.abs(out.l); return out;
  };
}
/** les tronçons de rue du voisinage, rangés par cases de 16 m : `autour(x, z)` rend ceux qui passent à moins de ~`m` mètres */
export function rangerTroncons(P, m = 12) {
  const G = new Map(), C = 16, RIEN = []; for (const s of P.pres) { const x0 = Math.min(s.ax, s.ax + s.ux * s.l), x1 = Math.max(s.ax, s.ax + s.ux * s.l), z0 = Math.min(s.az, s.az + s.uz * s.l), z1 = Math.max(s.az, s.az + s.uz * s.l), e = s.h + m; for (let a = Math.floor((x0 - e) / C); a <= Math.floor((x1 + e) / C); a++) for (let b = Math.floor((z0 - e) / C); b <= Math.floor((z1 + e) / C); b++) { const k = cle(a, b); let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(s); } }
  return (x, z) => G.get(cle(Math.floor(x / C), Math.floor(z / C))) ?? RIEN;
}
/** une BUTTE entre la chaussée et du plat au même niveau (l'autre chaussée, le quai) n'existe pas : rend jusqu'où
 *  araser, compté depuis le bord de la chaussée (0 : pas de butte). `H(d)` : le sol à d mètres du bord, `y` la chaussée */
export function butte(H, y, max = 20) { let haut = false; for (let d = 1.5; d <= max; d += 1) { const h = H(d); if (h > y + 0.55) haut = true; else if (haut && h > -0.5 && Math.abs(H(d + 1.5) - h) < 0.5) return d + 0.5; } return 0; }

/** à faire AVANT les immeubles et les rues : rend { hauteur(x, z), axes, zone, fin, creux } ou null */
export function planAxes(roads, H0, { passe, exclu, classe = 5.5, escaliers = [] }) {
  const pris = []; let metres = 0;
  for (const r of roads) { if (r.w < classe || r.t || r.b || r.ps || r.p.length < 4 || exclu(r)) continue; const d = devers(r, H0, passe); if (d.long > 12 && d.pire > 0.16) { pris.push(r); r.devers = d.pire; metres += d.long; } }
  if (!pris.length) return null;
  const grande = (r) => r.w >= 7, chaines = [...chainer(pris.filter(grande)), ...chainer(pris.filter((r) => !grande(r)))];
  const plans = chaines.map(({ points, rues }) => {
    const mes = new Set(rues), P = planChoulans(roads, points); P.rues = rues; P.siennes = mes; P.petite = !grande(rues[0]); P.pres16 = presLoin(P); 
    { const [x0, x1, z0, z1] = P.boite; for (const e of escaliers) for (let k = 0; k + 3 < e.p.length; k += 2) { const ax = e.p[k], az = e.p[k + 1], l = Math.hypot(e.p[k + 2] - ax, e.p[k + 3] - az); if (l < 0.05 || ax < x0 - 40 || ax > x1 + 40 || az < z0 - 40 || az > z1 + 40) continue; P.pres.push({ ax, az, ux: (e.p[k + 2] - ax) / l, uz: (e.p[k + 3] - az) / l, l, h: (e.w ?? 2.5) / 2 + 0.7, o: 0, w: 3, r: e }); } } // (pas de mur devant un escalier)
    P.autour = rangerTroncons(P);
    // largeur, et de chaque côté jusqu'où le sol reste plat : le pied des façades quand il y en a (roadfit.js, `fd`),
    // sinon le trottoir — les immeubles du quai ont leur rez-de-chaussée au niveau de la rue
    const S = []; for (const r of rues) for (let k = 0; k + 3 < r.p.length; k += 2) { const ex = r.p[k + 2] - r.p[k], ez = r.p[k + 3] - r.p[k + 1], l = Math.hypot(ex, ez); if (l > 0.05) S.push({ ax: r.p[k], az: r.p[k + 1], ux: ex / l, uz: ez / l, l, h: roadHalf(r), fd: r.fd?.[k >> 1] }); }
    const W = [], pl = [[], []];
    for (let i = 0; i < P.N; i++) {
      let b = 1e9, q = S[0]; for (const s of S) { const t = borne((P.X[i] - s.ax) * s.ux + (P.Z[i] - s.az) * s.uz, 0, s.l), d = Math.hypot(P.X[i] - s.ax - s.ux * t, P.Z[i] - s.az - s.uz * t); if (d < b) { b = d; q = s; } }
      W.push(borne(q.h, 3, 8)); const sens = q.ux * P.ux[i] + q.uz * P.uz[i] > 0 ? 0 : 1; for (const c of [0, 1]) { const f = q.fd?.[c === 1 ? sens : 1 - sens] ?? Infinity; pl[c].push(f < q.h + 7 ? Math.max(1.95, f + 0.6 - q.h) : 1.95); } // (fd[0] : le côté l > 0 de la rue dans son sens)
    }
    P.W = Float32Array.from(lisser(W, 4)); P.plat = pl.map((L) => L.map((_, i) => { let m = 1.95; for (let j = Math.max(0, i - 3); j <= Math.min(P.N - 1, i + 3); j++) m = Math.max(m, L[j]); return m; }));
    let bas = 0; for (let i = 0; i < P.N; i += 4) bas += Math.min(...[-1, 1].map((s) => H0(P.X[i] - P.uz[i] * s * (P.W[i] + 9), P.Z[i] + P.ux[i] * s * (P.W[i] + 9)))); P.ordre = (bas * 4) / P.N; return P;
  }).filter((P) => P.N > 6)
    .sort((a, b) => a.petite - b.petite || a.ordre - b.ordre); // (les grands axes d'abord, puis du plus bas au plus haut : la chaussée haute se pose à côté de la basse)
  const G = new Map(); let faits = 0;
  const poser = (P, x, z, h) => {
    const p = P.pres16(x, z); if (!p || h < -0.5) return h; const i = p.i, l = p.l, k0 = p.d - P.W[i] - P.plat[l > 0 ? 1 : 0][i], av = (x - P.X[i]) * P.ux[i] + (z - P.Z[i]) * P.uz[i]; if ((i === 0 && av < 0) || (i === P.N - 1 && av > 0)) return h;
    const k = borne(k0 / P.raccord[l > 0 ? 1 : 0][i], 0, 1); if (k >= 1) return h; const j = borne(av > 0 ? i + 1 : i - 1, 0, P.N - 1), y = P.Y[i] + (P.Y[j] - P.Y[i]) * borne(Math.abs(av) / 2, 0, 1); return y + (h - y) * k * k * (3 - 2 * k);
  };
  const hauteur = (x, z, base = H0) => { let h = base(x, z); const L = G.get(cle(Math.floor(x / CASE), Math.floor(z / CASE))); if (L) for (const n of L) if (n < faits) h = poser(plans[n], x, z, h); return h; };
  plans.forEach((P, n) => {
    P.Y = profil(P, hauteur);
    P.plat = P.plat.map((L, c) => { const s = c ? 1 : -1, b = L.map((v, i) => butte((d) => { const q = s * (P.W[i] + d); return hauteur(P.X[i] - P.uz[i] * q, P.Z[i] + P.ux[i] * q); }, P.Y[i])); return L.map((v, i) => { let m = v; for (let j = Math.max(0, i - 2); j <= Math.min(P.N - 1, i + 2); j++) m = Math.max(m, b[j]); return m; }); });
    // une rue qui débouche : douze mètres pour la rejoindre au lieu d'un mur
    P.raccord = [-1, 1].map((s) => lisser(Array.from({ length: P.N }, (_, i) => { const d = P.W[i] + 5, x = P.X[i] - P.uz[i] * s * d, z = P.Z[i] + P.ux[i] * s * d; return P.autour(x, z).some((q) => !P.siennes.has(q.r) && q.w >= 4 && Math.abs(q.ux * P.ux[i] + q.uz * P.uz[i]) < 0.8 && P.surTroncon(q, x, z, 0) < q.h + 1) ? 9 : 2.8; }), 1));
    P.raide = [-1, 1].map((s) => Array.from({ length: P.N }, (_, i) => { const at = (d) => hauteur(P.X[i] - P.uz[i] * s * d, P.Z[i] + P.ux[i] * s * d) - P.Y[i], b = P.W[i] + P.plat[s > 0 ? 1 : 0][i]; return Math.max(at(b + 3), at(b + 6)) > 1 ? 1 : 0; }));
    for (let i = 0; i < P.N; i += 3) for (let a = Math.floor((P.X[i] - 34) / CASE); a <= Math.floor((P.X[i] + 34) / CASE); a++) for (let b = Math.floor((P.Z[i] - 34) / CASE); b <= Math.floor((P.Z[i] + 34) / CASE); b++) { const k = cle(a, b); let L = G.get(k); if (!L) G.set(k, (L = [])); if (!L.includes(n)) L.push(n); }
    faits = n + 1;
    for (const r of P.rues) if (r.sw) r.sw = r.sw.map((w) => w.map((v) => Math.min(v, TROTTOIR))); // (le trottoir s'arrête au mur)
  });
  const pres = (x, z) => G.get(cle(Math.floor(x / CASE), Math.floor(z / CASE)));
  return {
    plans, hauteur, pres, metres: Math.round(metres), rues: pris.length,
    zone: (x, z, pas) => !!(pres(x, z) || pres(x + pas, z) || pres(x, z + pas) || pres(x + pas, z + pas)),
    fin: (x, z) => !!pres(x, z)?.some((n) => { const p = plans[n].pres16(x, z); return p && p.d < plans[n].W[p.i] + plans[n].plat[p.l > 0 ? 1 : 0][p.i] + 8; }),
    // MAILLAGE du sol seulement (mailles de 3,75 m) : sous la chaussée 12 cm plus bas, et derrière un mur il ne remonte que
    // 3,8 m plus loin — sinon le premier triangle traversait le mur ; la terre que l'on voit en haut est posée par `murs`
    creux: (x, z) => {
      let m = 0; for (const n of pres(x, z) ?? []) {
        const P = plans[n], p = P.pres16(x, z); if (!p) continue; const c = p.l > 0 ? 1 : 0, d = p.d - P.W[p.i] - P.plat[c][p.i]; m = Math.max(m, 0.12 * borne(-d / 0.7, 0, 1));
        if (!P.raide[c][p.i] || d <= 0) continue; const r = P.raccord[c][p.i], S = (v) => { const k = borne(v / r, 0, 1); return k * k * (3 - 2 * k); }, a = S(d), b = S(d - 3.8); if (a < 0.02 || b > 0.999) continue; m = Math.max(m, Math.max(0, hauteur(x, z) - P.Y[p.i]) * (1 - b / a));
      }
      return m;
    },
  };
}

/** les murs, après les immeubles (buildOsmRoads) */
export function mursAxes(ctx, A, H) {
  const T = { murs: 0, metres: 0 }, reserves = [], sac = sacDeMurs();
  for (const P of A.plans) {
    const y0 = Array.from(P.Y), autre = (x, z, m) => P.autour(x, z).some((s) => !P.siennes.has(s.r) && P.surTroncon(s, x, z, m) < s.h + m);
    const M = prevoirMurs(ctx, P, H, y0, autre, 14); for (const c of M) c.sorte = c.sorte.map((v) => (v === 3 || (v === 2 && P.petite) ? v : 0)); // (côté colline ; côté vide, un parapet pour les rues de versant : les quais ont leur muret)
    const r = murs(ctx, P, H, y0, M, 'axes', sac); T.metres += r.murs.mur; T.parapets = (T.parapets ?? 0) + r.murs.parapet; T.murs += r.colliders; reserves.push(r.reserve);
  }
  poserMurs(ctx, sac, 'axes');
  const avant = ctx.choulansReserve; ctx.choulansReserve = (x, z) => { if (avant?.(x, z)) return true; const L = A.pres(x, z); if (L) for (const n of L) if (reserves[n](x, z)) return true; return false; }; // (les axes du coin seulement : cent mille arbres le demandent)
  return { ...T, metres: Math.round(T.metres), penches: A.metres, rues: A.rues, axes: A.plans.length, ms: A.ms };
}

/** GLISSIÈRES entre deux chaussées : on raboute les morceaux qui se suivent ; une file de moins de `mini` mètres, ou
 *  posée contre une autre plus longue (deux rues qui se croient chacune en face), n'est pas construite */
export function garderGlissieres(M, mini = 14) {
  const nd = (x, z) => `${Math.round(x * 2)},${Math.round(z * 2)}`, V = new Map(), pere = M.map((_, i) => i), rac = (i) => { while (pere[i] !== i) i = pere[i] = pere[pere[i]]; return i; };
  M.forEach(([a, b, c, d], i) => { for (const [x, z] of [[a, b], [c, d]]) for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const k = nd(x + p * 0.5, z + q * 0.5); const j = V.get(k); if (j !== undefined) pere[rac(i)] = rac(j); else if (!p && !q) V.set(k, i); } });
  const long = new Map(); M.forEach(([a, b, c, d], i) => { const r = rac(i); long.set(r, (long.get(r) ?? 0) + Math.hypot(c - a, d - b)); });
  const G = new Map(), C = 8, garde = []; const ordre = M.map((_, i) => i).filter((i) => long.get(rac(i)) >= mini).sort((i, j) => long.get(rac(j)) - long.get(rac(i)) || i - j);
  for (const i of ordre) {
    const [a, b, c, d] = M[i], mx = (a + c) / 2, mz = (b + d) / 2, r = rac(i); let double = false;
    for (let p = -1; p <= 1 && !double; p++) for (let q = -1; q <= 1 && !double; q++) for (const j of G.get(`${Math.floor(mx / C) + p},${Math.floor(mz / C) + q}`) ?? []) { if (rac(j) === r) continue; const [e, f, g, h] = M[j], ex = g - e, ez = h - f, t = borne(((mx - e) * ex + (mz - f) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (Math.hypot(e + ex * t - mx, f + ez * t - mz) < 1.6) { double = true; break; } }
    if (double) continue; garde.push(i); const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / C)); for (let t = 0; t <= n; t++) { const k = `${Math.floor((a + ((c - a) * t) / n) / C)},${Math.floor((b + ((d - b) * t) / n) / C)}`; let L = G.get(k); if (!L) G.set(k, (L = [])); if (L.at(-1) !== i) L.push(i); }
  }
  return garde.sort((i, j) => i - j).map((i) => M[i]);
}
