// Route des Alpes (client/src/world/routeAlpesGen.js) : monde généré de la
// course Lyon → Mont Blanc. node --test tools/test-route.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { genRouteData, SOMMETS } from '../client/src/world/routeAlpesGen.js';

const d = genRouteData();
const c = d.course;
const n = c.xs.length;
const Hn = (x, z) => {
  const { n: N, res, half, h } = d.relief;
  const fx = (x + half) / res, fz = (z + half) / res;
  const i = Math.max(0, Math.min(N - 2, Math.floor(fx))), j = Math.max(0, Math.min(N - 2, Math.floor(fz)));
  const u = fx - i, v = fz - j, k = j * N + i;
  const a = h[k], b = h[k + 1], cc = h[k + N], e = h[k + N + 1];
  return u >= v ? a + (b - a) * u + (e - b) * v : a + (e - cc) * u + (cc - a) * v;
};

test('déterministe', () => {
  const d2 = genRouteData();
  assert.equal(d2.course.xs.length, n);
  assert.equal(d2.buildings.length, d.buildings.length);
  assert.equal(d2.relief.h[12345], d.relief.h[12345]);
});

const enTunnel = (i, marge = 0) => c.tunnels.some((t) => i * c.step >= t.s0 - marge && i * c.step <= t.s1 + marge);

test('course d’une douzaine de kilomètres, portes dans l’ordre et hors des tunnels', () => {
  assert.ok(c.L > 9000 && c.L < 13000, `longueur ${c.L}`);
  for (const s of c.portes) assert.ok(!enTunnel(Math.round(s / c.step), 60), `porte en tunnel à ${s} m`);
  let prev = c.sDepart;
  for (const s of c.portes) { assert.ok(s > prev + 300); prev = s; }
  assert.ok(c.sArrivee > prev + 300);
});

test('route roulable : pente ≤ 14 %, rayon ≥ 60 m, jamais sous le sol', () => {
  for (let i = 5; i < n - 5; i++) {
    const g = Math.abs(c.ys[i + 5] - c.ys[i - 5]) / (10 * c.step);
    assert.ok(g <= 0.14, `pente ${g} à ${i * c.step} m`);
    const a1 = Math.atan2(c.zs[i] - c.zs[i - 5], c.xs[i] - c.xs[i - 5]), a2 = Math.atan2(c.zs[i + 5] - c.zs[i], c.xs[i + 5] - c.xs[i]);
    const da = Math.abs(((a2 - a1 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    assert.ok(5 * c.step / Math.max(da, 1e-6) >= 60, `virage serré à ${i * c.step} m`);
  }
  // le sol interpolé est plat en travers de la chaussée (± 3,5 m)
  for (let i = 2; i < n - 2; i += 7) {
    if (enTunnel(i)) continue;
    const tx = c.xs[i + 1] - c.xs[i - 1], tz = c.zs[i + 1] - c.zs[i - 1], l = Math.hypot(tx, tz);
    for (const o of [-3.5, 3.5]) {
      const y = Hn(c.xs[i] + tz / l * o, c.zs[i] - tx / l * o);
      assert.ok(Math.abs(y - c.ys[i]) < 0.6, `dévers ${y - c.ys[i]} à ${i * c.step} m`);
    }
  }
});

test('chalets et lac à l’écart de la chaussée', () => {
  const near = (x, z) => { let b = Infinity; for (let i = 0; i < n; i += 1) b = Math.min(b, Math.hypot(c.xs[i] - x, c.zs[i] - z)); return b; };
  for (const b of d.buildings) for (let k = 0; k < b.p.length; k += 2) assert.ok(near(b.p[k], b.p[k + 1]) > 6.5);
  for (let k = 0; k < d.water[0].p.length; k += 2) assert.ok(near(d.water[0].p[k], d.water[0].p[k + 1]) > 20);
  assert.ok(d.buildings.length >= 25);
});

test('le Mont Blanc domine l’horizon, visible de l’arrivée', () => {
  const f = d.far, at = (x, z) => f.h[Math.round((z + f.half) / f.res) * f.n + Math.round((x + f.half) / f.res)];
  const mb = SOMMETS[0];
  assert.equal(mb.nom, 'Mont Blanc');
  assert.ok(Math.abs(at(mb.x, mb.z) - 4807) < 120);
  for (let i = 0; i < f.h.length; i++) assert.ok(f.h[i] < 4950);
  // ligne de visée depuis l'arrivée : rien ne la coupe avant le massif
  const iA = Math.round(c.sArrivee / c.step);
  const x0 = c.xs[iA], z0 = c.zs[iA], y0 = c.ys[iA] + 1.6;
  const angMB = Math.atan2(4807 - y0, Math.hypot(mb.x - x0, mb.z - z0));
  for (let t = 0.05; t < 0.8; t += 0.01) {
    const x = x0 + (mb.x - x0) * t, z = z0 + (mb.z - z0) * t;
    const h = Math.abs(x) < d.bound && Math.abs(z) < d.bound ? Hn(x, z) : at(x, z);
    assert.ok(Math.atan2(h - y0, Math.hypot(x - x0, z - z0)) < angMB, `vue bouchée à t = ${t.toFixed(2)}`);
  }
});

test('trois tunnels : départ dedans, relief au-dessus du tube', () => {
  assert.equal(c.tunnels.length, 3);
  assert.equal(c.tunnels[0].s0, 0);
  assert.ok(c.sGrille > c.tunnels[0].s0 + 100 && c.sGrille < c.tunnels[0].s1 - 40, 'grille dans le tunnel de départ');
  assert.ok(c.sDepart > c.tunnels[0].s1 + 40 && c.sArrivee < c.tunnels[2].s0 - 100);
  for (const t of c.tunnels) {
    // (les 30 premiers mètres derrière une tête ouverte sont une galerie : sol arasé)
    const a = t.s0 === 0 ? 0 : t.s0 + 62, b = t.s1 >= c.L - 1 ? t.s1 - 4 : t.s1 - 62;
    for (let s = a; s <= b; s += 8) {
      const i = Math.max(1, Math.min(n - 2, Math.round(s / c.step))), tx = c.xs[i + 1] - c.xs[i - 1], tz = c.zs[i + 1] - c.zs[i - 1], l = Math.hypot(tx, tz);
      for (const o of [-6.5, 0, 6.5]) {
        const y = Hn(c.xs[i] + tz / l * o, c.zs[i] - tx / l * o);
        assert.ok(y - c.ys[i] > 11, `${t.nom} : ${(y - c.ys[i]).toFixed(1)} m de couverture à ${s} m`);
      }
    }
    // pas de marche aux têtes
    for (const s of [t.s0, t.s1]) { const i = Math.round(s / c.step); if (i > 2 && i < n - 3) assert.ok(Math.abs(c.ys[i + 1] - c.ys[i - 1]) < 0.6); }
  }
});

test('le Mont Blanc reste caché jusqu’à la sortie du tunnel du Châtelard', () => {
  const f = d.far, at = (x, z) => f.h[Math.round((z + f.half) / f.res) * f.n + Math.round((x + f.half) / f.res)];
  const mb = SOMMETS[0];
  // altitude en dessous de laquelle le massif est caché, à l'aplomb du sommet
  const cache = (i) => {
    const x0 = c.xs[i], z0 = c.zs[i], y0 = c.ys[i] + 1.3, D = Math.hypot(mb.x - x0, mb.z - z0);
    let a = -1;
    for (let t = 20; t < D - 5000; t += t < 4000 ? 15 : 120) {
      const x = x0 + (mb.x - x0) * t / D, z = z0 + (mb.z - z0) * t / D;
      a = Math.max(a, ((Math.abs(x) < d.bound && Math.abs(z) < d.bound ? Hn(x, z) : at(x, z)) - y0) / t);
    }
    return y0 + a * D;
  };
  const T = c.tunnels[1];
  for (let s = c.tunnels[0].s1 + 10; s < T.s0; s += 150) assert.ok(cache(Math.round(s / c.step)) > 4807, `sommet visible à ${s} m`);
  for (let s = T.s1 + 40; s < c.sArrivee; s += 150) assert.ok(cache(Math.round(s / c.step)) < 4650, `massif caché à ${s} m`);
});
