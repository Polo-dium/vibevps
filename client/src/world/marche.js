// MARCHER DEVANT QUELQU'UN (tiré des jumeaux de Bellecour, 30/12/2026) : le tracé à pied d'un point à un autre et le pas qui contourne
// ce qui gêne. Sert à qui emmène le joueur : jumeaux.js, passersby.js.
//   createMarche(ctx, hauteur) → { sol, mur, aller(d, x, z, vitesse, dt), tracer(ax, az, bx, bz) } ; d = { h, cote: ±1, v }
import { touchesXZ } from '../player/colShape.js';

export const tourner = (g, x, z, dt, k = 6) => { const e = Math.atan2(g.position.x - x, g.position.z - z) - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * k); };

/** hauteur() : y des pieds de ceux qui marchent (deux niveaux sous un pont) */
export function createMarche(ctx, hauteur) {
  const sol = (x, z, y) => { ctx.solY = y; const h = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0); ctx.solY = undefined; return h; };
  const mur = (x, z, y) => { for (const c of ctx.colliders.nearby?.(x, z, 1) ?? []) if (c.maxY > y + 0.45 && c.minY < y + 1.6 && touchesXZ(c, x, z, 0.32)) return true; return Boolean(ctx.waterMask?.isWater(x, z)); };
  function aller(d, x, z, vit, dt) { // un pas, en contournant ce qui gêne ; rend la distance qui reste
    const p = d.h.group.position, dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < 0.05 || vit <= 0) return l; const pas = Math.min(l, vit * dt), cap = Math.atan2(dx, dz);
    for (const e of d.cote > 0 ? [0, 0.6, 1.2, 1.8, -0.6, -1.2] : [0, -0.6, -1.2, -1.8, 0.6, 1.2]) { const s = Math.sin(cap + e), c = Math.cos(cap + e); if (mur(p.x + s * (pas + 0.25), p.z + c * (pas + 0.25), p.y)) continue; if (e) d.cote = Math.sign(e); tourner(d.h.group, p.x + s, p.z + c, dt, 9); p.x += s * pas; p.z += c * pas; d.v = vit; break; }
    p.y += (sol(p.x, p.z, p.y) - p.y) * Math.min(1, dt * 12); return l;
  }
  // à découvert d'un point à l'autre : ni bâtiment, ni eau, ni chaussée au milieu (une place se traverse, une rue se
  // longe). Un tronc, un poteau : `aller` les contourne.
  const degage = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.8); let y = sol(ax, az, hauteur()), gene = 0; for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (ctx.waterMask?.isWater(x, z) || ctx.greenOnRoad?.(x, z)) return false; gene = mur(x, z, y) ? gene + 1 : 0; if (gene > 1) return false; const h = sol(x, z, y); if (Math.abs(h - y) > 0.7) return false; y = h; } return true; };
  /** de près (< 230 m) : A* sur une grille de 1,5 m, calculée au fur et à mesure ; traverser une rue coûte cher, la suivre encore plus */
  function parLaPlace(ax, az, bx, bz) {
    const C = 1.5, M = 45, x0 = Math.min(ax, bx) - M, z0 = Math.min(az, bz) - M, W = Math.ceil((Math.abs(ax - bx) + 2 * M) / C), H = Math.ceil((Math.abs(az - bz) + 2 * M) / C), N = W * H;
    const g = new Float32Array(N).fill(Infinity), de0 = new Int32Array(N).fill(-1), cout = new Float32Array(N), clos = new Uint8Array(N), X = (n) => x0 + (n % W + 0.5) * C, Z = (n) => z0 + (Math.floor(n / W) + 0.5) * C, y = sol(ax, az, hauteur());
    const prix = (n) => (cout[n] ||= mur(X(n), Z(n), sol(X(n), Z(n), y)) ? Infinity : ctx.greenOnRoad?.(X(n), Z(n)) ? 5 : 1), but0 = Math.floor((bz - z0) / C) * W + Math.floor((bx - x0) / C), dep = Math.floor((az - z0) / C) * W + Math.floor((ax - x0) / C), h = (n) => Math.hypot(X(n) - bx, Z(n) - bz) / C;
    const T0 = [[h(dep), dep]], pousser = (f, n) => { let i = T0.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (T0[p][0] <= T0[i][0]) break; [T0[p], T0[i]] = [T0[i], T0[p]]; i = p; } }; g[dep] = 0;
    const tirer = () => { const r = T0[0], l = T0.pop(); if (T0.length) { T0[0] = l; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < T0.length && T0[k][0] < T0[m][0]) m = k; if (m === i) break; [T0[m], T0[i]] = [T0[i], T0[m]]; i = m; } } return r[1]; };
    while (T0.length) {
      const n = tirer(); if (clos[n]) continue; clos[n] = 1; if (n === but0 || h(n) < 2) { const L = [[bx, bz]]; for (let k = n; k >= 0; k = de0[k]) L.push([X(k), Z(k)]); return L.reverse(); }
      const cx = n % W, cz = (n / W) | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = cx + a, v = cz + b; if ((!a && !b) || u < 0 || v < 0 || u >= W || v >= H) continue; const m = v * W + u, p = prix(m); if (clos[m] || p === Infinity || (a && b && (prix(cz * W + u) === Infinity || prix(v * W + cx) === Infinity))) continue; const q = g[n] + p * (a && b ? 1.414 : 1); if (q < g[m]) { g[m] = q; de0[m] = n; pousser(q + h(m), m); } }
    }
    return null;
  }
  /** le tracé, coins coupés partout où la vue est libre */
  function tendre(P) { const L = [P[0]]; for (let i = 0; i < P.length - 1;) { let j = i + 1; for (let k = Math.min(P.length - 1, i + 60); k > j; k--) if (Math.hypot(P[k][0] - P[i][0], P[k][1] - P[i][1]) < 90 && degage(...P[i], ...P[k])) { j = k; break; } L.push(P[j]); i = j; } return L; }
  /** tracé [[x, z], …] : par la place si c'est tout près, sinon par les rues du guidage */
  const tracer = (ax, az, bx, bz) => { const P = (Math.hypot(bx - ax, bz - az) < 230 && parLaPlace(ax, az, bx, bz)) || ctx.guide?.chemin?.(ax, az, bx, bz) || [[bx, bz]]; return tendre([[ax, az], ...P]); };
  /** ce tracé se marche-t-il vraiment ? Joué d'avance, sans personne, au même pas (le graphe des rues passe parfois sous un
   *  immeuble muré). Rend le tracé débarrassé des points inutiles, ou null. */
  function faisable(R, y) {
    const position = { x: R[0][0], y, z: R[0][1] }, d = { h: { group: { position, rotation: { y: 0 } } }, cote: 1, v: 0 }; let i = 0, mieux = 1e9, sans = 0, long = 0; const L = R.reduce((s, q, k) => (k ? s + Math.hypot(q[0] - R[k - 1][0], q[1] - R[k - 1][1]) : 0), 0);
    for (let n = 0; n < 9000; n++) {
      while (i < R.length - 1 && Math.hypot(R[i][0] - position.x, R[i][1] - position.z) < 2.2) { i++; mieux = 1e9; sans = 0; }
      const l = Math.hypot(R[i][0] - position.x, R[i][1] - position.z); if (i === R.length - 1 && l < 2.6) return true; if (l < mieux - 0.05) { mieux = l; sans = 0; } else if (++sans > 60) return false; // (neuf mètres de détour sans approcher : coincé)
      aller(d, R[i][0], R[i][1], 3, 0.05); long += 0.15; if (long > L * 1.8 + 30) return false;
    }
    return false;
  }
  return { sol, mur, aller, tracer, faisable };
}
