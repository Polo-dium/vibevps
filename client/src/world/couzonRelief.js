// CARRIÈRE DE COUZON (24/12/2026, photos de Polo) — relief LiDAR à 1 m et parois. Module PUR
// (tools/test-couzon.mjs). `client/public/couzon.bin` est fabriqué par tools/lidar/couzon.py : le grand
// bloc descendu d'un seul tenant en octobre 1993 (28 × 15 m, 30 m de haut, sa forêt debout dessus) et
// la falaise d'où il s'est détaché, à leur vraie place.
export const RECT = { x0: 1980, x1: 2520, z0: -2160, z1: -1440 }; // multiples de 180 m depuis le coin du monde
export const BLOC = { x: 2267, z: -1709.5, pied: 212 };
const FONDU = 16; // raccord avec la grille de 10 m, au bord du rectangle
const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const h2 = (x, z, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const bruit = (x, y, s) => { // valeur lissée, −1..1
  const i = Math.floor(x), j = Math.floor(y), u = lisse(0, 1, x - i), v = lisse(0, 1, y - j);
  const a = h2(i, j, s), b = h2(i + 1, j, s), c = h2(i, j + 1, s), d = h2(i + 1, j + 1, s);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * 2 - 1;
};

export function decoderCouzon(buf) {
  const D = new DataView(buf);
  if (D.getUint32(0, false) !== 0x434f5531) throw new Error('couzon.bin : format inconnu');
  const x0 = D.getInt16(4, true), z0 = D.getInt16(6, true), nx = D.getUint16(8, true), nz = D.getUint16(10, true), base = D.getUint16(12, true), nF = D.getUint16(14, true), nB = D.getUint16(16, true);
  const n = nx * nz, bas = new Uint8Array(buf, 20, n), haut = new Uint8Array(buf, 20 + n, n), h = new Float32Array(n);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0, a = 0; i < nx; i++, k++) { a = (a + bas[k] + (haut[k] << 8)) & 65535; h[k] = base + a / 20; }
  const vx = Math.ceil(nx / 2), vz = Math.ceil(nz / 2), veg = new Uint8Array(buf, 20 + 2 * n, vx * vz);
  const li = new Float32Array(buf.slice(20 + 2 * n + vx * vz)), falaise = [], bloc = [];
  for (let i = 0; i < nF; i++) falaise.push([li[2 * i], li[2 * i + 1]]);
  for (let i = 0; i < nB; i++) bloc.push([li[2 * (nF + i)], li[2 * (nF + i) + 1]]);
  const lire = (x, z) => {
    const fx = Math.max(0, Math.min(nx - 1.001, x - x0 - 0.5)), fz = Math.max(0, Math.min(nz - 1.001, z - z0 - 0.5));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * v;
  };
  const dans = (x, z) => x > RECT.x0 && x < RECT.x1 && z > RECT.z0 && z < RECT.z1;
  const poids = (x, z) => (dans(x, z) ? lisse(0, FONDU, Math.min(x - RECT.x0, RECT.x1 - x, z - RECT.z0, RECT.z1 - z)) : 0);
  const vegAt = (x, z) => { const i = Math.floor((x - x0) / 2), j = Math.floor((z - z0) / 2); return i < 0 || j < 0 || i >= vx || j >= vz ? 0 : veg[j * vx + i] / 4; };
  let P = 0; // (le tour du bloc tourne dans le sens où la pierre est à main gauche)
  for (let i = 0; i < nB; i++) { const a = bloc[i], b = bloc[(i + 1) % nB]; P += a[0] * b[1] - b[0] * a[1]; }
  if (P > 0) bloc.reverse();
  const surBloc = (x, z) => { let k = false; for (let i = 0, j = nB - 1; i < nB; j = i++) { const a = bloc[i], b = bloc[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
  return { lire, dans, poids, vegAt, falaise, bloc, surBloc };
}

// ce que montre une cassure FRAÎCHE (ocre pêche) : la niche d'arrachement derrière le bloc et ses
// voisines, la face cachée du bloc. s = abscisse, z = position
const fraicheur = (x, z, estBloc, nx) => (estBloc ? lisse(0.15, -0.6, nx) : lisse(-1637, -1652, z) * lisse(-1775, -1745, z) * (0.62 + 0.45 * bruit(x * 0.09, z * 0.09, 41)));

/** PAROI dressée le long d'une ligne : grille colonnes × rangées de points en relief.
 *  La pierre est à gauche de la ligne, le vide à droite (normale sortante = (−dz, dx)).
 *  Rend { n, m, ferme, pos, coul, yb, yt, cx, cz, nx, nz, point(s, y), recul(s, y) } */
export function dresserParoi(...a) { const it = dresserParoiG(...a); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* dresserParoiG(H, ligne, { ferme = false, m = 64, estBloc = false } = {}) {
  const n = ligne.length, N = (i) => (ferme ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  const cx = new Float32Array(n), cz = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n), yb = new Float32Array(n), yt = new Float32Array(n), s = new Float32Array(n + 1);
  const R = estBloc ? 2 : 3;
  for (let i = 0; i < n; i++) {
    [cx[i], cz[i]] = ligne[i];
    const a = ligne[N(i - R)], b = ligne[N(i + R)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    nx[i] = -dz / l; nz[i] = dx / l;
  }
  for (let i = 0; i < n; i++) { const b = ligne[(i + 1) % n]; s[i + 1] = s[i] + (i + 1 < n || ferme ? Math.hypot(b[0] - cx[i], b[1] - cz[i]) : 0); }
  // du bord d'en haut au pied : on suit la pente raide de part et d'autre de la ligne
  const PAS = 0.5, dInt = new Float32Array(n), dExt = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!(i & 15)) yield;
    const h = (d) => H(cx[i] + nx[i] * d, cz[i] + nz[i] * d);
    let a = 0, b = 0;
    for (let k = 0, mou = 0; k < 26 && mou < 3; k++) { const q = h(-(k + 1) * PAS) - h(-k * PAS); if (q > 0.75) { a = (k + 1) * PAS; mou = 0; } else mou++; }
    for (let k = 0, mou = 0; k < 24 && mou < 3; k++) { const q = h(k * PAS) - h((k + 1) * PAS); if (q > 0.6) { b = (k + 1) * PAS; mou = 0; } else mou++; }
    dInt[i] = -a; dExt[i] = b; yt[i] = h(-a); yb[i] = h(b);
  }
  const flou = (A, r) => { const o = A.slice(); for (let i = 0; i < n; i++) { let t = 0; for (let k = -r; k <= r; k++) t += o[N(i + k)]; A[i] = t / (2 * r + 1); } };
  flou(yt, 1); flou(yb, 1);
  const couche = yt.slice(); // plan des couches : le bord d'en haut, très lissé
  for (let t = 0; t < 2; t++) flou(couche, estBloc ? 30 : 45);
  const col = m + 1, D = new Float32Array(n * col);
  for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) {
    if (!j && !(i & 7)) yield;
    const y = yb[i] + ((yt[i] - yb[i]) * j) / m;
    let d = dInt[i];
    for (let q = dExt[i]; q >= dInt[i]; q -= 0.25) if (H(cx[i] + nx[i] * q, cz[i] + nz[i] * q) >= y) { d = q; break; }
    D[i * col + j] = d;
  }
  for (let t = 0; t < 2; t++) { const o = D.slice(); for (let i = 0; i < n; i++) for (let j = 0; j <= m; j++) D[i * col + j] = Math.max(o[i * col + j] - 0.25, (o[N(i - 1) * col + j] + 2 * o[i * col + j] + o[N(i + 1) * col + j]) / 4); }
  // ce que le laser ne dit pas : bancs, joints, dalles en retrait, surplombs
  const pos = new Float32Array(n * col * 3), coul = new Float32Array(n * col * 4), relief = new Float32Array(n * col);
  for (let i = 0; i < n; i++) {
    if (!(i & 7)) yield;
    const S = s[i], bout = ferme ? 1 : Math.min(1, i / 8, (n - 1 - i) / 8), hp = yt[i] - yb[i];
    const pan = Math.floor(S / 6.5 + 0.8 * bruit(S * 0.05, 3, 7)), dalle = (h2(pan, 5, estBloc ? 3 : 2) - 0.5) * (estBloc ? 0.7 : 1.4);
    for (let j = 0; j <= m; j++) {
      const k = i * col + j, y = yb[i] + (hp * j) / m, p = couche[i] - y + 0.35 * bruit(S * 0.02, 1, 9); // profondeur sous le plan des couches
      const gris = lisse(35, 39, p + 1.6 * bruit(S * 0.09, y * 0.1, 12)) * (estBloc ? 0 : 1);
      const ep = gris > 0.5 ? 2.6 : 1.9, banc = Math.floor(p / ep), f = p / ep - banc;
      let r = 0.5 * (h2(banc, 1, 21) - 0.4) + 0.5 * (h2(banc, Math.floor(S / 4.3 + banc * 0.37), 22) - 0.5) + 0.2 * (h2(i, j, 23) - 0.5) - 0.12 * lisse(0.7, 1, f);
      r += dalle + 0.35 * bruit(S * 0.22, y * 0.16, 31) + gris * 0.55 * bruit(S * 0.42, y * 0.42, 33);
      for (const [q, e] of [[17.5, 1.1], [26, 0.8]]) { const u = p - q - 2.2 * bruit(S * 0.03, q, 14); if (u > 0 && u < 2.4) r -= e * (1 - u / 2.4) * lisse(0.1, 0.5, bruit(S * 0.06, q, 15)); } // surplombs
      r *= bout * lisse(0, 1.6, y - yb[i]) * lisse(-0.4, 2.2, yt[i] - y);
      const haut = lisse(1.4, 0, yt[i] - y);
      const d = D[k] + 0.32 + Math.max(-0.28, r + 0.18) * (1 - haut) - haut * 0.25;
      relief[k] = d;
      pos[k * 3] = cx[i] + nx[i] * d; pos[k * 3 + 1] = y - (j ? 0 : 0.8) + haut * 0.06; pos[k * 3 + 2] = cz[i] + nz[i] * d;
      // couleurs LINÉAIRES : calcaire blanc lité, cassure pêche, banc gris à coulées d'ocre
      const o = Math.max(0, Math.min(1, fraicheur(cx[i], cz[i], estBloc, nx[i]))) * (0.55 + 0.75 * bruit(S * 0.13, y * 0.08, 51)), t = 0.86 + 0.2 * h2(banc, 7, 61) + 0.10 * bruit(S * 0.5, y * 0.6, 62);
      const oc = lisse(0.25, 0.6, bruit(S * 0.35, y * 0.055, 71)) * gris, sale = lisse(0.25, 0.7, bruit(S * 0.27, y * 0.045, 81)) * 0.45 * (1 - o) * (1 - gris);
      let c = [0.63, 0.60, 0.52]; const mix = (b, q) => { c = c.map((v, e) => v + (b[e] - v) * q); };
      mix([0.37, 0.39, 0.40], sale); mix([0.68, 0.49, 0.29], o * (1 - gris * 0.4)); mix([0.155, 0.140, 0.120], gris * (1 - o * 0.55)); mix([0.36, 0.215, 0.09], oc * 0.6);
      const creux = Math.max(0.45, Math.min(1.12, 0.95 + (r - 0.05) * 0.55)) * (0.72 + 0.28 * lisse(0, 5, y - yb[i])) * t;
      for (let e = 0; e < 3; e++) coul[k * 4 + e] = c[e] * creux;
      coul[k * 4 + 3] = p;
    }
  }
  const recul = (S, y) => { // distance de la pierre à la ligne, interpolée ; S en colonnes
    const i0 = Math.floor(S), u = S - i0, a = N(i0), b = N(i0 + 1), g = (i) => { const t = Math.max(0, Math.min(m - 0.001, ((y - yb[i]) / Math.max(1, yt[i] - yb[i])) * m)), j = Math.floor(t), v = t - j; return relief[i * col + j] * (1 - v) + relief[i * col + j + 1] * v; };
    return g(a) * (1 - u) + g(b) * u;
  };
  const entre = (A, S) => { const i0 = Math.floor(S), u = S - i0; return A[N(i0)] * (1 - u) + A[N(i0 + 1)] * u; };
  const cadre = (S) => { const a = entre(nx, S), b = entre(nz, S), l = Math.hypot(a, b) || 1; return { x: entre(cx, S), z: entre(cz, S), nx: a / l, nz: b / l, yb: entre(yb, S), yt: entre(yt, S) }; };
  const point = (S, y) => { const c = cadre(S), d = recul(S, y); return [c.x + c.nx * d, y, c.z + c.nz * d]; };
  /** la colonne la plus proche d'un point, et sa distance */
  const proche = (x, z) => { let b = 1e9, k = 0; for (let i = 0; i < n; i++) { const q = (cx[i] - x) ** 2 + (cz[i] - z) ** 2; if (q < b) { b = q; k = i; } } return { S: k, d: Math.sqrt(b) }; };
  return { n, m, ferme, N, s, pos, coul, cx, cz, nx, nz, yb, yt, dInt, dExt, recul, point, cadre, proche };
}
