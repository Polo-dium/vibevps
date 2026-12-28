import * as THREE from 'three';
import { roadHalf } from './roadfit.js';

// LA COLLINE DE FOURVIÈRE (21/12/2026, demande de Polo : « il faudrait que ça
// corresponde plus à comment c'est en vrai »). Le relief vient de l'IGN
// (shared/fourviere.js). Ici :
//   - planFourviere : où sont vraiment la basilique, l'esplanade et les deux
//     funiculaires (relevés d'OpenStreetMap, en mètres du jeu) ;
//   - terrasserRues : les montées (Chemin Neuf, Gourguillon, Saint-Barthélemy…)
//     étaient posées EN TRAVERS de la pente ; une rue se creuse à plat dans le
//     versant, talus de part et d'autre ;
//   - affinerSol : le maillage du sol a un sommet tous les 15 m, il ne pouvait
//     suivre ni une rue ni un mur — mailles de ~4 m là où il le faut, et là
//     seulement.

// Basilique : axe des quatre tours (OSM), façade à l'ouest sur la place, chevet
// à l'est au-dessus du jardin. (Elle était reculée de 36 m vers l'ouest, sur la
// place, et une esplanade inventée occupait sa vraie position.)
const T = [[-770, -517.4], [-772.2, -490.4], [-711.8, -510.5], [-714.4, -483.6]];
const mx = (a, b) => [(T[a][0] + T[b][0]) / 2, (T[a][1] + T[b][1]) / 2];

// L'ESPLANADE est au NORD de la basilique
const ESPLANADE = [[-765, -515], [-751, -512], [-736, -511], [-721, -509], [-716, -511], [-707, -513], [-703, -516], [-703, -527],
  [-700, -527], [-696, -530], [-692, -569], [-695, -573], [-722, -573], [-748, -575], [-757, -576], [-767, -526]];

// Place de Fourvière, jusqu'aux façades (parvis, gare du funiculaire, cour de la chapelle)
export const PLACE = [[-816, -474], [-816, -545], [-797, -540], [-774, -534], [-767, -526], [-765, -515], [-774, -505], [-776, -489], [-752, -482], [-752, -466], [-719, -462], [-719, -458], [-771, -461]];

export function dansPoly(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  }
  return c;
}

export function planFourviere(H) {
  const [wx, wz] = mx(0, 1), [ex, ez] = mx(2, 3), L = Math.hypot(ex - wx, ez - wz);
  const ax = (ex - wx) / L, az = (ez - wz) / L; // axe vers l'est
  // origine du dessin de basilique.js : tours à u = −35,4 et 24,6
  const x = (wx + ex) / 2 + ax * 5.4, z = (wz + ez) / 2 + az * 5.4;
  const P = {
    x, z, ax, az, y: H(x - ax * 50, z - az * 50) + 0.15, // seuil au niveau de la place
    local: (X, Z) => [(X - x) * ax + (Z - z) * az, -(X - x) * az + (Z - z) * ax],
    monde: (u, v) => [x + ax * u - az * v, z + az * u + ax * v],
    esplanade: { p: ESPLANADE, y: H(-728, -545) },
  };
  // nef et abside : le sol naturel reste sous le dallage
  const socle = (X, Z) => { const [u, v] = P.local(X, Z); return u > -47 && u < 36 && Math.abs(v) < 14; };
  P.sol = (X, Z, h) => {
    if (X < -800 || X > -670 || Z < -590 || Z > -455) return h;
    if (dansPoly(ESPLANADE, X, Z)) return P.esplanade.y;
    return socle(X, Z) ? Math.min(h, P.y - 0.5) : h;
  };
  // emprise bâtie (ni arbre ni buisson), et sol public (ni jardin clos, ni haie)
  P.bati = (X, Z) => { const [u, v] = P.local(X, Z); return (u > -49 && u < 43 && Math.abs(v) < 21.5) || (u > -33 && u < -6 && v > 12 && v < 26); };
  P.place = (X, Z) => X > -825 && X < -670 && Z > -590 && Z < -440 && (P.bati(X, Z) || dansPoly(ESPLANADE, X, Z) || dansPoly(PLACE, X, Z));
  P.fin = (X, Z) => X > -800 && X < -670 && Z > -590 && Z < -455; // sol à mailler fin
  return P;
}

// Rues terrassées : grille d'écarts de hauteur au pas de 2 m sur l'emprise
export function terrasserRues(roads, H, rect) {
  const R = 2, nx = Math.ceil((rect.x1 - rect.x0) / R) + 1, nz = Math.ceil((rect.z1 - rect.z0) / R) + 1;
  const num = new Float32Array(nx * nz), den = new Float32Array(nx * nz), top = new Float32Array(nx * nz);
  const TALUS = 5;
  let n = 0;
  for (const road of roads) {
    const p = road.p;
    let dedans = false;
    for (let i = 0; i < p.length && !dedans; i += 2) dedans = p[i] > rect.x0 && p[i] < rect.x1 && p[i + 1] > rect.z0 && p[i + 1] < rect.z1;
    if (!dedans) continue;
    // profil en long : hauteur de l'axe tous les ~1,5 m, lissée sur ±7 m
    const s = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), k = Math.max(1, Math.ceil(L / 1.5));
      const [g, d] = road.sw?.[i >> 1] ?? [1, 1];
      for (let q = i ? 1 : 0; q <= k; q++) {
        const x = p[i] + ((p[i + 2] - p[i]) * q) / k, z = p[i + 1] + ((p[i + 3] - p[i + 1]) * q) / k;
        s.push([x, z, H(x, z), Math.max(road.terrasse ?? 0, Math.min(roadHalf(road) + Math.max(g, d), 9) + 0.4)]);
      }
    }
    const M = s.length, y = new Float32Array(M);
    for (let i = 0; i < M; i++) {
      const a = Math.min(5, i, M - 1 - i); // (les bouts gardent la hauteur du carrefour)
      let t = 0;
      for (let q = -a; q <= a; q++) t += s[i + q][2];
      y[i] = t / (2 * a + 1);
    }
    n++;
    // chaque case prend la hauteur du point d'axe le plus proche
    for (let i = 0; i < M; i++) {
      const [x, z, , r] = s[i], F = r + TALUS;
      const i0 = Math.max(0, Math.ceil((x - F - rect.x0) / R)), i1 = Math.min(nx - 1, Math.floor((x + F - rect.x0) / R));
      const j0 = Math.max(0, Math.ceil((z - F - rect.z0) / R)), j1 = Math.min(nz - 1, Math.floor((z + F - rect.z0) / R));
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const d = Math.hypot(rect.x0 + k * R - x, rect.z0 + j * R - z);
        if (d > F) continue;
        const w = d <= r ? 1 : 1 - (d - r) / TALUS, q = j * nx + k;
        const p1 = 1 / (0.6 + d) ** 4; // le plus proche l'emporte
        num[q] += p1 * y[i]; den[q] += p1;
        if (w > top[q]) top[q] = w;
      }
    }
  }
  const ecart = num; // (tampon réutilisé)
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) {
    const q = j * nx + k;
    if (!den[q]) { ecart[q] = 0; continue; }
    const t = top[q] * top[q] * (3 - 2 * top[q]);
    ecart[q] = (num[q] / den[q] - H(rect.x0 + k * R, rect.z0 + j * R)) * t;
  }
  const lire = (g) => (x, z) => {
    const fx = (x - rect.x0) / R, fz = (z - rect.z0) / R;
    if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * nx + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + nx] * (1 - u) + g[k + nx + 1] * u) * v;
  };
  return { ecart: lire(ecart), surRue: lire(top), rues: n };
}

// Maillage fin : les cases du PlaneGeometry où `fin(x, z)` est vrai, ou bien où
// le sol s'écarte de plus de `tol` des deux grands triangles, sont redécoupées en
// K × K. Les bords partagés avec une case restée grande gardent sa ligne droite
// (aucune fente). `geo.userData.fin` : Map case → 1er sommet (hauteur exacte du
// maillage : meshHeightFn de greens.js).
// `tresFin(x, z)` : cases découpées en KF × KF (mailles de ~1 m, piste de VTT) ;
// contre une voisine en K × K, leur bord suit la ligne brisée de celle-ci.
const K = 4, KF = 16;
export function affinerSol(geo, H, { rect, fin, evite, trou, tol = 2, tresFin = null, zone = null }) { // (zone : seules les cases qu'elle garde sont examinées)
  const { width: W, widthSegments: S } = geo.parameters, step = W / S, N1 = S + 1, half = W / 2;
  const pos = geo.attributes.position, old = pos.count;
  const c0 = (v) => Math.max(0, Math.floor((v + half) / step)), c1 = (v) => Math.min(S - 1, Math.floor((v + half) / step));
  const cases = new Map(), pas = new Map(); // case → 1er sommet, → finesse
  let total = 0;
  const plat = (ix, iz, u, v) => {
    const a = pos.getY(iz * N1 + ix), b = pos.getY((iz + 1) * N1 + ix), c = pos.getY((iz + 1) * N1 + ix + 1), d = pos.getY(iz * N1 + ix + 1);
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
  for (let iz = c0(rect.z0); iz <= c1(rect.z1); iz++) for (let ix = c0(rect.x0); ix <= c1(rect.x1); ix++) {
    const x = -half + ix * step, z = -half + iz * step;
    if (zone && !zone(x, z, step)) continue;
    if (evite?.(x, z, step)) continue;
    let ok = false;
    for (let q = 0; q < 25 && !ok; q++) {
      const u = (q % 5) / 4, v = ((q / 5) | 0) / 4, X = x + u * step, Z = z + v * step;
      ok = fin(X, Z) || Math.abs(H(X, Z) - plat(ix, iz, u, v)) > tol;
    }
    let tf = false;
    if (tresFin) for (let q = 0; q < 81 && !tf; q++) tf = tresFin(x + ((q % 9) / 8) * step, z + (((q / 9) | 0) / 8) * step);
    if (!ok && !tf) continue;
    const k = tf ? KF : K;
    cases.set(iz * S + ix, old + total); pas.set(iz * S + ix, k);
    total += (k + 1) * (k + 1);
  }
  if (!cases.size) return 0;
  const n = old + total;
  const src = {}, dst = {};
  for (const k of Object.keys(geo.attributes)) {
    if (k === 'normal') continue;
    const a = geo.attributes[k];
    src[k] = a.array; dst[k] = new Float32Array(n * a.itemSize);
    dst[k].set(a.array);
  }
  const idx = [], G = geo.index.array;
  for (let c = 0; c < S * S; c++) if (!cases.has(c)) for (let q = 0; q < 6; q++) idx.push(G[c * 6 + q]);
  for (const [c, base] of cases) {
    const N = pas.get(c), r = N / K; // r > 1 : case très fine
    const ix = c % S, iz = (c / S) | 0, A = [iz * N1 + ix, iz * N1 + ix + 1, (iz + 1) * N1 + ix, (iz + 1) * N1 + ix + 1];
    const vois = [pas.get(c - 1), pas.get(c + 1), pas.get(c - S), pas.get(c + S)]; // O E N S (absent : voisine restée grande)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, q = base + j * (N + 1) + i, w = [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v];
      for (const k of Object.keys(src)) {
        const m = geo.attributes[k].itemSize;
        for (let t = 0; t < m; t++) dst[k][q * m + t] = w[0] * src[k][A[0] * m + t] + w[1] * src[k][A[1] * m + t] + w[2] * src[k][A[2] * m + t] + w[3] * src[k][A[3] * m + t];
      }
      const cotes = [i === 0 && 0, i === N && 1, j === 0 && 2, j === N && 3].filter((e) => e !== false);
      const coin = cotes.length === 2;
      if (coin || cotes.some((e) => !vois[e])) continue; // (bords : ligne droite de la grande voisine)
      const X = dst.position[q * 3], Z = dst.position[q * 3 + 2];
      if (r > 1 && cotes.length && vois[cotes[0]] === K) {
        // entre deux sommets de la voisine en K × K (ses coins sont ceux de la grande maille)
        const enX = cotes[0] >= 2, t = (enX ? i : j) / r, a = Math.min(K - 1, Math.floor(t)), f = t - a;
        const x0 = X - (enX ? (i / N) * step : 0), z0 = Z - (enX ? 0 : (j / N) * step);
        const bout = (e) => {
          if (e === 0 || e === K) { const g = enX ? A[(e ? 1 : 0) + (j === N ? 2 : 0)] : A[(i === N ? 1 : 0) + (e ? 2 : 0)]; return src.position[g * 3 + 1]; }
          return H(x0 + (enX ? (e / K) * step : 0), z0 + (enX ? 0 : (e / K) * step));
        };
        dst.position[q * 3 + 1] = bout(a) * (1 - f) + bout(a + 1) * f;
      } else dst.position[q * 3 + 1] = H(X, Z);
    }
    const Y = (q) => dst.position[q * 3 + 1];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = base + j * (N + 1) + i, f = [q, q + 1, q + N + 1, q + N + 2], y = f.map(Y);
      // bouche de tunnel : pas de sol devant le trou (funicular.js)
      if (trou?.(dst.position[q * 3] + step / N / 2, dst.position[q * 3 + 2] + step / N / 2, Math.min(...y), Math.max(...y))) continue;
      idx.push(q, q + N + 1, q + 1, q + N + 1, q + N + 2, q + 1);
    }
  }
  for (const k of Object.keys(dst)) geo.setAttribute(k, new THREE.BufferAttribute(dst[k], geo.attributes[k].itemSize));
  geo.deleteAttribute('normal'); // (refaite à la bonne taille par computeVertexNormals)
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  geo.userData.fin = { cases, K, pas, anciens: old };
  return cases.size;
}

// Normales des sommets ajoutés, tirées de la pente du sol (computeVertexNormals
// ferait une couture au bord de chaque case) ; les anciens sommets d'une case
// fine prennent la même.
export function normalesFines(geo, H) {
  const f = geo.userData.fin;
  if (!f) return;
  const pos = geo.attributes.position, nor = geo.attributes.normal, S = geo.parameters.widthSegments, N1 = S + 1;
  const poser = (i) => {
    const x = pos.getX(i), z = pos.getZ(i), dx = (H(x + 1.5, z) - H(x - 1.5, z)) / 3, dz = (H(x, z + 1.5) - H(x, z - 1.5)) / 3;
    const l = 1 / Math.hypot(dx, 1, dz);
    nor.setXYZ(i, -dx * l, l, -dz * l);
  };
  for (let i = f.anciens; i < pos.count; i++) poser(i);
  for (const c of f.cases.keys()) { const a = ((c / S) | 0) * N1 + (c % S); for (const q of [a, a + 1, a + N1, a + N1 + 1]) poser(q); }
}
