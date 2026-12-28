// L'AUTOROUTE DE LYON À CHAMONIX : LECTURE DU TRACÉ (28/12/2026). Module PUR (tools/test-autoroute.mjs).
// Données de tools/autoroute/autoroute.py (BD TOPO et relief de l'IGN) : un profil tous les 16 m, dans le repère de
// Lyon (x est, z sud, mètres depuis Bellecour, altitudes NGF). s = abscisse depuis Bellecour, d = écart à l'axe de
// NOTRE chaussée, positif à droite quand on va vers Chamonix. L'autre chaussée est à d = −ec.
export const TUN = 1, PONT = 2, DOUBLE = 4, BRETELLE = 8;
export const RANGS = 21, RUPT = 1.35;
const T0 = [0, 0.05, 0.09, 0.13, 0.18, 0.24, 0.32, 0.42, 0.55, 0.74, 1];
/** rangs du sol en travers, en part de la demi-largeur du ruban */
export const D = [...T0.slice(1).reverse().map((v) => -v), ...T0];
/** demi-largeur du terre-plein sur laquelle on passe d'une chaussée à l'autre : elles sont parfois décalées de plusieurs mètres */
export const marche = (p) => Math.max(0.3, Math.min(1.6, (p.ec - p.ch) / 2 - 1.5));
/** demi-largeur d'un tube : le gabarit de tunnelDecor.js, plus large à trois voies */
export const largeTube = (p) => Math.max(5.6, p.ch / 2 + 1.4);

/** buf : trace.bin décompressé → colonnes brutes, à passer à creerTrace */
export function lireTrace(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3]) !== 'AUT1') throw new Error('tracé illisible');
  const n = v.getUint32(4, true), pas = v.getFloat32(8, true), km = v.getUint16(12, true), r = v.getUint16(14, true);
  let p = 16;
  const f32 = (k) => { const a = new Float32Array(k); for (let i = 0; i < k; i++, p += 4) a[i] = v.getFloat32(p, true); return a; };
  const i16 = (k) => { const a = new Int16Array(k); for (let i = 0; i < k; i++, p += 2) a[i] = v.getInt16(p, true); return a; };
  const cm = () => { const a = i16(n), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = a[i] / 100; return f; };
  const xz = f32(n * 2), y = f32(n), ec = cm(), oy = cm(), ch = cm(), dr = cm(), ga = cm(), de = cm();
  const fl = buf.slice(p, p + n); p += n;
  return { n, pas, km, xz, y, ec, oy, ch, dr, ga, de, fl, coupe: i16(n * r) };
}

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const crd = (a, b, c, d, t) => 0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t);
const lis = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { lis };

export function creerTrace(T) {
  const { n, pas, xz, y, ec, oy, ch, dr, ga, de, fl, coupe } = T, fin = (n - 1) * pas;
  const borne = (i) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  T.fin = fin;
  const dc = T.dc ??= de.slice(); // largeur du RELEVÉ (rangs du sol, photo) ; `de` : celle qu'on dessine, plus étroite aux portes de Lyon
  /** point de l'axe à l'abscisse s → { x, z, y, tx, tz (tangente), et les largeurs } */
  T.a = (s, o = {}) => {
    const u = Math.max(0, Math.min(n - 1.001, s / pas)), i = Math.floor(u), t = u - i, a = borne(i - 1), b = i, c = borne(i + 1), d = borne(i + 2);
    o.x = cr(xz[a * 2], xz[b * 2], xz[c * 2], xz[d * 2], t); o.z = cr(xz[a * 2 + 1], xz[b * 2 + 1], xz[c * 2 + 1], xz[d * 2 + 1], t);
    let tx = crd(xz[a * 2], xz[b * 2], xz[c * 2], xz[d * 2], t), tz = crd(xz[a * 2 + 1], xz[b * 2 + 1], xz[c * 2 + 1], xz[d * 2 + 1], t);
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; o.tx = tx; o.tz = tz;
    o.y = cr(y[a], y[b], y[c], y[d], t); o.pente = crd(y[a], y[b], y[c], y[d], t) / pas;
    const m = (A) => A[b] + (A[c] - A[b]) * t;
    o.ec = m(ec); o.oy = m(oy); o.ch = m(ch); o.dr = m(dr); o.ga = m(ga); o.de = m(de); o.dc = m(dc);
    return o;
  };
  // --- (x, z) → (s, d) : cases de 64 m
  const C = 64, cases = new Map(), cle = (a, b) => a * 65536 + b;
  for (let i = 0; i < n; i++) { const k = cle(Math.floor(xz[i * 2] / C), Math.floor(xz[i * 2 + 1] / C)); const L = cases.get(k); if (L) L.push(i); else cases.set(k, [i]); }
  const sur = (x, z, i, o) => { // projection sur les tronçons autour du profil i
    let best = 1e18;
    for (const k of [i - 1, i]) {
      if (k < 0 || k >= n - 1) continue;
      const ax = xz[k * 2], az = xz[k * 2 + 1], bx = xz[k * 2 + 2] - ax, bz = xz[k * 2 + 3] - az, L = bx * bx + bz * bz || 1, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L)), ex = x - ax - bx * t, ez = z - az - bz * t, q = ex * ex + ez * ez;
      if (q < best) { best = q; o.s = (k + t) * pas; }
    }
    return best;
  };
  const P = {};
  const affiner = (x, z, o) => { // sur la courbe lisse, deux corrections suffisent
    for (let k = 0; k < 2; k++) { T.a(o.s, P); o.s = Math.max(0, Math.min(fin, o.s + (x - P.x) * P.tx + (z - P.z) * P.tz)); }
    T.a(o.s, P); o.d = (x - P.x) * -P.tz + (z - P.z) * P.tx; o.long = (x - P.x) * P.tx + (z - P.z) * P.tz; o.p = P; return o;
  };
  /** abscisse et écart du point, ou null à plus de `max` m de l'axe ; `pres` : abscisse connue à l'instant d'avant */
  T.projeter = (x, z, max = 200, pres = null, o = {}) => {
    if (pres != null) { // on suit : le tracé peut repasser tout près de lui-même (bretelles)
      let i = Math.round(pres / pas), q = 1e18, b = -1;
      for (let k = Math.max(0, i - 14); k <= Math.min(n - 1, i + 14); k++) { const e = (x - xz[k * 2]) ** 2 + (z - xz[k * 2 + 1]) ** 2; if (e < q) { q = e; b = k; } }
      if (q < (max + pas) ** 2 && b > i - 14 && b < i + 14) { sur(x, z, b, o); affiner(x, z, o); return Math.abs(o.d) <= max ? o : null; }
    }
    const a = Math.floor(x / C), b = Math.floor(z / C); let q = 1e18, m = -1;
    for (let r = 0; r <= Math.ceil(max / C) + 1; r++) {
      if (m >= 0 && (r - 1) * C > Math.sqrt(q)) break;
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const L = cases.get(cle(a + i, b + j)); if (L) for (const k of L) { const e = (x - xz[k * 2]) ** 2 + (z - xz[k * 2 + 1]) ** 2; if (e < q) { q = e; m = k; } }
      }
    }
    if (m < 0 || q > (max + pas) ** 2) return null;
    sur(x, z, m, o); affiner(x, z, o); return Math.abs(o.d) <= max && Math.abs(o.long) < 4 ? o : null;
  };
  // --- cases de 256 m touchées par le ruban : tout le reste du monde est écarté en une lecture
  const larges = new Set(); for (let i = 0; i < n; i += 4) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) larges.add(cle(Math.floor((xz[i * 2] + a * 230) / 256), Math.floor((xz[i * 2 + 1] + b * 230) / 256)));
  T.pres = (x, z) => larges.has(cle(Math.floor(x / 256), Math.floor(z / 256)));
  // --- hauteurs
  const tun = (i) => i >= 0 && i < n && (fl[i] & TUN) !== 0;
  /** dans un tunnel, têtes comprises (les têtes sont SUR un profil) */
  T.tunnel = (s) => { const i = Math.max(0, Math.min(n - 2, Math.floor(s / pas))); return tun(i) && tun(i + 1); };
  T.pont = (s) => (fl[Math.max(0, Math.min(n - 1, Math.round(s / pas)))] & PONT) !== 0;
  /** profils entre lesquels lire le sol : on ne mêle jamais le dessus d'un tunnel et la route à ciel ouvert */
  T.rangs = (s) => { const u = Math.max(0, Math.min(n - 1.001, s / pas)), i = Math.floor(u), a = tun(i), b = tun(i + 1); return a === b ? [i, i + 1, u - i] : a ? [i + 1, i + 1, 0] : [i, i, 0]; };
  const lire = (i, f) => { const e = i * RANGS; let k = 0; while (k < RANGS - 2 && f > D[k + 1]) k++; const t = Math.max(0, Math.min(1, (f - D[k]) / (D[k + 1] - D[k]))); return (coupe[e + k] + (coupe[e + k + 1] - coupe[e + k]) * t) / 10; };
  /** le sol vu du profil i, au-dessus (ou au-dessous) de la chaussée ; p : largeurs au point. À ciel ouvert, l'accotement
   *  descend de 50 cm puis le talus épouse le terrain : entre deux rangs relevés, il perçait le bord de la chaussée */
  T.solRang = (i, d, p) => {
    const a = lire(i, d / p.dc); if (fl[i] & (TUN | PONT)) return a;
    const g = d < 0, e = g ? -p.ga - d : d - p.dr, base = g ? p.oy : 0;
    if (e <= 0) return base - 0.35; if (e < 1) return base - 0.5 * e;
    return Math.max(base - 0.5 - 0.75 * (e - 1), Math.min(base - 0.5 + 1.9 * (e - 1), a));
  };
  /** le sol (talus, vallée sous un pont, montagne sur un tunnel) à l'écart d */
  T.sol = (s, d, p = T.a(s, {})) => { const [i, j, t] = T.rangs(s), a = T.solRang(i, d, p); return p.y + (t ? a + (T.solRang(j, d, p) - a) * t : a); };
  /** la chaussée à l'écart d, altitude (les deux chaussées et le terre-plein) */
  T.chaussee = (d, p) => { if (p.ec <= 4) return p.y; const m = marche(p); return p.y + p.oy * lis(p.ec / 2 - m, p.ec / 2 + m, -d); };
  T.surPlate = (d, p, m = 0) => d <= p.dr + m && d >= -p.ga - m;
  /** dans lequel des deux tubes est-on ? 1 : le nôtre, −1 : l'autre, 0 : aucun */
  T.tube = (d, p) => (Math.abs(d) <= largeTube(p) ? 1 : p.ec > 4 && Math.abs(d + p.ec) <= largeTube(p) ? -1 : 0);
  /** altitude où l'on pose les pieds ; `pieds` : altitude de celui qui demande (undefined : objet posé) */
  T.pose = (s, d, p, pieds, sousTerre = false) => {
    if (T.tunnel(s)) {
      const t = T.tube(d, p), c = p.y + (t < 0 ? p.oy : 0);
      if (t && (pieds === undefined ? sousTerre : pieds < c + 6.4)) return c;
      return T.sol(s, d, p);
    }
    if (!T.surPlate(d, p, 0.4)) return T.sol(s, d, p);
    const c = T.chaussee(d, p);
    return T.pont(s) && pieds !== undefined && pieds < c - 1.6 ? Math.min(c, T.sol(s, d, p)) : c;
  };
  return T;
}

/** decor.bin, un morceau décompressé → { arbres: Float32 [s, d, h, conifère]…, maisons: [x, z, L, l, a, h, usage, r, g, b]…, cx, cz } */
export function lireDecor(o) {
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength), na = v.getUint32(0, true), nb = v.getUint32(4, true), cx = v.getFloat32(8, true), cz = v.getFloat32(12, true);
  let p = 16; const arbres = new Float32Array(na * 4), maisons = new Float32Array(nb * 10);
  for (let i = 0; i < na; i++, p += 6) { arbres[i * 4] = v.getUint16(p, true) / 60; arbres[i * 4 + 1] = v.getInt16(p + 2, true) / 60; arbres[i * 4 + 2] = o[p + 4] / 5; arbres[i * 4 + 3] = o[p + 5]; }
  for (let i = 0; i < nb; i++, p += 12) maisons.set([v.getInt16(p, true) / 10, v.getInt16(p + 2, true) / 10, o[p + 4] / 2, o[p + 5] / 2, (o[p + 6] / 256) * Math.PI, o[p + 7] / 4, o[p + 8], o[p + 9], o[p + 10], o[p + 11]], i * 10);
  return { arbres, maisons, cx, cz };
}
