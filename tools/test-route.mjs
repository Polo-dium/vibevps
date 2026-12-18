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

test('course « pas trop longue », portes dans l’ordre', () => {
  assert.ok(c.L > 3800 && c.L < 5200, `longueur ${c.L}`);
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
  const x0 = c.xs[n - 1], z0 = c.zs[n - 1], y0 = c.ys[n - 1] + 1.6;
  const angMB = Math.atan2(4807 - y0, Math.hypot(mb.x - x0, mb.z - z0));
  for (let t = 0.05; t < 0.8; t += 0.01) {
    const x = x0 + (mb.x - x0) * t, z = z0 + (mb.z - z0) * t;
    const h = Math.abs(x) < d.bound && Math.abs(z) < d.bound ? Hn(x, z) : at(x, z);
    assert.ok(Math.atan2(h - y0, Math.hypot(x - x0, z - z0)) < angMB, `vue bouchée à t = ${t.toFixed(2)}`);
  }
});
