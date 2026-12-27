// Bruits des nuages en volume, PURS (worker nuages.worker.js, tests) : ils se répètent sans couture.
const N3 = 64;
const h3 = (x, y, z, s) => { let q = Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801 | 0) ^ Math.imul(z, 2798796415 | 0) ^ Math.imul(s, 958282613); q = Math.imul(q ^ (q >>> 15), 2246822519 | 0); q ^= q >>> 13; q = Math.imul(q, 3266489917 | 0); q ^= q >>> 16; return (q >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n, dou = (f) => f * f * f * (f * (f * 6 - 15) + 10), mel = (a, b, t) => a + (b - a) * t;
function boules(c, s) { // Worley : 1 au cœur d'une boule, 0 entre elles
  const P = new Float32Array(c * c * c * 3); for (let k = 0, q = 0; k < c; k++) for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) { P[q++] = h3(i, j, k, s); P[q++] = h3(i, j, k, s + 1); P[q++] = h3(i, j, k, s + 2); }
  return (u, v, w) => { const x = u * c, y = v * c, z = w * c, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let d = 9;
    for (let e = -1; e < 2; e++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (mod(k + e, c) * c * c + mod(j + b, c) * c + mod(i + a, c)) * 3, dx = i + a + P[q] - x, dy = j + b + P[q + 1] - y, dz = k + e + P[q + 2] - z, r = dx * dx + dy * dy + dz * dz; if (r < d) d = r; }
    return Math.max(0, 1 - Math.sqrt(d) * 1.05); };
}
function vagues(c, s) { // bruit de valeur lissé
  return (u, v, w) => { const x = u * c, y = v * c, z = w * c, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = dou(x - i), b = dou(y - j), e = dou(z - k), p = (l, m, n) => h3(mod(i + l, c), mod(j + m, c), mod(k + n, c), s);
    return mel(mel(mel(p(0, 0, 0), p(1, 0, 0), a), mel(p(0, 1, 0), p(1, 1, 0), a), b), mel(mel(p(0, 0, 1), p(1, 0, 1), a), mel(p(0, 1, 1), p(1, 1, 1), a), b), e); };
}
const etaler = (A) => { let a = 1e9, b = -1e9; for (const v of A) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < A.length; i++) A[i] = (A[i] - a) / (b - a); return A; };
const rangs = (A) => { const T = Float32Array.from(A).sort(), n = T.length; for (let i = 0; i < n; i++) { let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (T[m] < A[i]) a = m + 1; else b = m; } A[i] = a / n; } return A; };
/** forme (r) et bourgeons (g), N3³ ; puis la carte des régions 256² (r : couverture, g : hauteur des sommets) */
export function* cuire(n = N3, m = 256) {
  const F = new Float32Array(n * n * n), G = new Float32Array(n * n * n), v1 = vagues(4, 11), v2 = vagues(8, 12), v3 = vagues(16, 13), b1 = boules(4, 21), b2 = boules(8, 24), b3 = boules(14, 27), b4 = boules(20, 30);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n, w = k / n, q = (k * n + j) * n + i, B1 = b1(u, v, w), B2 = b2(u, v, w), B3 = b3(u, v, w), V = v1(u, v, w) * 0.55 + v2(u, v, w) * 0.3 + v3(u, v, w) * 0.15;
      F[q] = V * 0.5 + (B1 * 0.6 + B2 * 0.3 + B3 * 0.1) * 0.9; G[q] = B2 * 0.5 + B3 * 0.3 + b4(u, v, w) * 0.2;
    }
    yield;
  }
  etaler(F); etaler(G); yield;
  const V = new Uint8Array(n * n * n * 2); for (let q = 0; q < F.length; q++) { V[q * 2] = 255 * F[q]; V[q * 2 + 1] = 255 * G[q]; } yield;
  const C = new Float32Array(m * m), S = new Float32Array(m * m), c1 = vagues(5, 41), c2 = vagues(11, 42), c3 = vagues(23, 43), c4 = vagues(47, 44), s1 = vagues(7, 51), s2 = vagues(19, 52);
  for (let j = 0; j < m; j++) { for (let i = 0; i < m; i++) { const u = i / m, v = j / m, q = j * m + i; C[q] = c1(u, v, 0) * 0.45 + c2(u, v, 0) * 0.28 + c3(u, v, 0) * 0.17 + c4(u, v, 0) * 0.1; S[q] = s1(u, v, 0) * 0.65 + s2(u, v, 0) * 0.35; } if (j % 32 === 31) yield; }
  rangs(C); rangs(S); const W = new Uint8Array(m * m * 4); for (let q = 0; q < C.length; q++) { W[q * 4] = 255 * C[q]; W[q * 4 + 1] = 255 * S[q]; W[q * 4 + 3] = 255; }
  return { V, W, n, m };
}
