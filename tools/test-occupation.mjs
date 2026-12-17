// node --test tools/test-occupation.mjs — grille d'occupation des jardins
// (client/src/world/occupation.js) : IDENTIQUE à l'ancienne fonction de
// jardins.js, sur des données inventées et, si elle est là, sur la vraie
// carte (client/public/lyon-osm.json, remise à l'échelle).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { occupancyGrid, packOccupation } from '../client/src/world/occupation.js';

const RES = 2, SIDE = 1.7;
// copie conforme de l'ancienne `occupancy` (avant le 17/12/2026)
function ancienne(data, bound, roadHalf) {
  const n = Math.ceil((2 * bound) / RES);
  const g = new Uint8Array(n * n);
  const ci = (x) => Math.floor((x + bound) / RES);
  for (const b of data.buildings) {
    if (b.sousSol) continue;
    const p = b.p;
    let z0 = Infinity, z1 = -Infinity;
    for (let i = 1; i < p.length; i += 2) { z0 = Math.min(z0, p[i]); z1 = Math.max(z1, p[i]); }
    for (let r = Math.max(0, ci(z0)); r <= Math.min(n - 1, ci(z1)); r++) {
      const z = -bound + (r + 0.5) * RES;
      const xs = [];
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const za = p[j + 1], zb = p[i + 1];
        if ((za <= z && zb > z) || (zb <= z && za > z)) xs.push(p[j] + ((p[i] - p[j]) * (z - za)) / (zb - za));
      }
      xs.sort((a, c) => a - c);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let c = Math.max(0, ci(xs[k]) - 1); c <= Math.min(n - 1, ci(xs[k + 1]) + 1); c++) g[r * n + c] = 1;
      }
    }
  }
  for (const road of data.roads) {
    const r = roadHalf(road) + SIDE - 0.2;
    for (let i = 0; i + 3 < road.p.length; i += 2) {
      const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
      const len = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.ceil(len / 1));
      for (let t = 0; t <= k; t++) {
        const x = x1 + ((x2 - x1) * t) / k, z = z1 + ((z2 - z1) * t) / k;
        for (let dx = -r; dx <= r; dx += RES) {
          for (let dz = -r; dz <= r; dz += RES) {
            if (dx * dx + dz * dz > r * r) continue;
            const c = Math.floor((x + dx + bound) / RES), rr = Math.floor((z + dz + bound) / RES);
            if (c >= 0 && rr >= 0 && c < n && rr < n && g[rr * n + c] === 0) g[rr * n + c] = 2;
          }
        }
      }
    }
  }
  return g;
}

const half = (r) => (r.rw ?? [3, 4.5, 5.5, 7, 8].indexOf(r.w) >= 0 ? r.w * 1.5 : r.w) / 2;

test('données inventées', () => {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const buildings = [], roads = [];
  for (let i = 0; i < 300; i++) {
    const cx = (rnd() - 0.5) * 900, cz = (rnd() - 0.5) * 900, w = 4 + rnd() * 30, d = 4 + rnd() * 30;
    buildings.push({ p: [cx - w, cz - d, cx + w, cz - d * rnd(), cx + w * rnd(), cz + d, cx - w, cz + d], sousSol: i % 37 === 0 });
  }
  for (let i = 0; i < 120; i++) {
    const p = [];
    let x = (rnd() - 0.5) * 1000, z = (rnd() - 0.5) * 1000;
    for (let k = 0; k < 2 + (rnd() * 6 | 0); k++) { p.push(x, z); x += (rnd() - 0.5) * 140; z += (rnd() - 0.5) * 140; }
    roads.push({ p, w: [3, 4.5, 5.5, 7, 8][i % 5], rw: i % 3 ? undefined : 4 + rnd() * 9 });
  }
  const data = { buildings, roads };
  const a = ancienne(data, 520, half);
  const { g } = occupancyGrid(packOccupation(data, 520, RES, (r) => half(r) + SIDE - 0.2));
  assert.equal(g.length, a.length);
  assert.ok(g.every((v, i) => v === a[i]));
});

const CARTE = new URL('../client/public/lyon-osm.json', import.meta.url);
test('vraie carte (si présente)', { skip: !fs.existsSync(CARTE) }, async () => {
  const { rescaleOsm } = await import('../shared/osmScale.js');
  const { MAP_SCALE, MAP_HSCALE } = await import('../shared/quartiers.js');
  const data = JSON.parse(fs.readFileSync(CARTE, 'utf8'));
  rescaleOsm(data, MAP_SCALE, MAP_HSCALE);
  data.roads = data.roads.filter((r) => !r.t);
  const bound = 3500;
  const t0 = performance.now();
  const a = ancienne(data, bound, half);
  const t1 = performance.now();
  const { g } = occupancyGrid(packOccupation(data, bound, RES, (r) => half(r) + SIDE - 0.2));
  const t2 = performance.now();
  console.log(`ancienne ${Math.round(t1 - t0)} ms, nouvelle ${Math.round(t2 - t1)} ms`);
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== g[i]) diff++;
  assert.equal(diff, 0);
});
