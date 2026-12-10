// Banc « voitures » en ville OSM.
//   node city.mjs concord <étiquette>  → chevauchements voies / voitures garées / bâti
//   node city.mjs shots <étiquette>    → captures de rue (voitures garées, trafic, berline)
import fs from 'node:fs';
import { launch, openGame } from './common.mjs';

const [mode = 'concord', label = 'run'] = process.argv.slice(2);
const auth = JSON.parse(fs.readFileSync('/home/claude/banc/auth.json', 'utf8'));
const OUT = '/home/claude/banc/out-car';
fs.mkdirSync(OUT, { recursive: true });

const { browser, context } = await launch();
const page = await openGame(context, auth);
await page.waitForFunction(() => window.__game?.ctx?.trafficNet, null, { timeout: 600000, polling: 1000 });
await page.evaluate(() => { window.__game.state.tournage = true; });
await page.waitForTimeout(4000);

if (mode === 'concord') {
  const res = await page.evaluate(() => {
    const { ctx } = window.__game;
    const net = ctx.trafficNet;
    const R = 0.95; // demi-largeur d'une voiture + marge
    let samples = 0, parkedHit = 0, solidHit = 0, water = 0;
    const touchedParked = new Set();
    const hitAt = [];
    for (const sg of net.segs) {
      if (sg.len < 2) continue;
      for (let t = 1; t < sg.len - 1; t += 2) {
        const x = sg.a[0] + sg.ux * t - sg.uz * sg.lane;
        const z = sg.a[1] + sg.uz * t + sg.ux * sg.lane;
        const y = ctx.terrainHeight?.(x, z) ?? 0;
        samples++;
        if (ctx.waterMask?.isWater(x, z) && !ctx.onBridge?.(x, z)) water++;
        let p = false, s = false;
        for (const b of ctx.colliders.nearby(x, z, 3)) {
          if (b.maxY < y + 0.25 || b.minY > y + 1.4) continue;
          const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
          if (dx * dx + dz * dz >= R * R) continue;
          if (b.car) { p = true; touchedParked.add(b); } else if (b.maxY - b.minY > 1.0) s = true;
        }
        if (p) { parkedHit++; if (hitAt.length < 400) hitAt.push([Math.round(x), Math.round(z)]); }
        if (s) solidHit++;
      }
    }
    const parkedTotal = ctx.colliders.boxes.filter((b) => b.car).length;
    return {
      segments: net.segs.length, samples, parkedHit, solidHit, water,
      parkedCarsTouched: touchedParked.size, parkedTotal,
      pctParked: +(100 * parkedHit / samples).toFixed(2), pctSolid: +(100 * solidHit / samples).toFixed(2),
      hitAt,
    };
  });
  const { hitAt, ...summary } = res;
  console.log('CONCORD', JSON.stringify(summary));
  fs.writeFileSync(`${OUT}/concord-${label}.json`, JSON.stringify(res));
} else if (mode === 'concord2') {
  const res = await page.evaluate(() => {
    const { ctx } = window.__game;
    const DIM = { citadine: [2.05, 0.87], berline: [2.35, 0.91], coupe: [2.27, 0.94], fourgon: [2.22, 0.92] };
    const rects = (ctx.parkedCars ?? []).map((c) => { const [hl, hw] = DIM[c.type] ?? [2.05, 0.87]; return { x: c.x, z: c.z, a: c.yaw, hl, hw, ri: c.ri }; });
    const grid = new Map(), C = 10, key = (i, j) => i * 100003 + j;
    for (const r of rects) { const k = key(Math.floor(r.x / C), Math.floor(r.z / C)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r); }
    // recouvrement de deux rectangles orientés (axes séparateurs)
    const axes = (r) => [[-Math.sin(r.a), -Math.cos(r.a)], [Math.cos(r.a), -Math.sin(r.a)]];
    const proj = (r, ax) => { const [f, s] = axes(r); const c = r.x * ax[0] + r.z * ax[1]; const e = r.hl * Math.abs(f[0] * ax[0] + f[1] * ax[1]) + r.hw * Math.abs(s[0] * ax[0] + s[1] * ax[1]); return [c - e, c + e]; };
    const overlap = (A, B) => { for (const ax of [...axes(A), ...axes(B)]) { const [a0, a1] = proj(A, ax), [b0, b1] = proj(B, ax); if (a1 <= b0 || b1 <= a0) return false; } return true; };
    const hitsParked = (car) => { const i0 = Math.floor(car.x / C), j0 = Math.floor(car.z / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(key(i0 + i, j0 + j)) ?? []) if (overlap(car, r)) return r; return null; };
    const hitsSolid = (car, y) => ctx.colliders.nearby(car.x, car.z, 3).find((b) => !b.car && b.maxY - b.minY > 1 && b.maxY > y + 0.3 && b.minY < y + 1.4 &&
      overlap(car, { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, a: 0, hl: (b.maxZ - b.minZ) / 2, hw: (b.maxX - b.minX) / 2 }));
    const wet = (x, z) => ctx.waterMask?.isWater(x, z) && !ctx.onBridge?.(x, z);
    function lanesOld() {
      const out = [];
      for (const road of ctx.trafficRoads) {
        if (road.w < 7) continue;
        const lane = Math.min(1.45, ((road.rw ?? road.w) / 2) * 0.45);
        for (let i = 0; i + 3 < road.p.length; i += 2) {
          const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
          const len = Math.hypot(x2 - x1, z2 - z1);
          if (len < 0.5 || wet((x1 + x2) / 2, (z1 + z2) / 2)) continue;
          const ways = road.o ? [[road.o, lane], [road.o, -lane]] : [[1, lane], [-1, lane]];
          for (const [dir, ln] of ways) {
            const a = dir > 0 ? [x1, z1] : [x2, z2], b = dir > 0 ? [x2, z2] : [x1, z1];
            out.push({ a, len, lane: ln, ux: (b[0] - a[0]) / len, uz: (b[1] - a[1]) / len });
          }
        }
      }
      return out;
    }
    function measure(segs) {
      let n = 0, parked = 0, solid = 0;
      const ends = [0, 0, 0], kinds = {}, sk = {};
      for (const sg of segs) {
        if (sg.len < 2) continue;
        for (let t = 1; t < sg.len - 1; t += 2) {
          const x = sg.a[0] + sg.ux * t - sg.uz * sg.lane, z = sg.a[1] + sg.uz * t + sg.ux * sg.lane;
          const car = { x, z, a: Math.atan2(sg.ux, sg.uz) + Math.PI, hl: 2.2, hw: 0.88 };
          n++;
          const hp = hitsParked(car);
          if (hp) {
            parked++;
            kinds[hp.ri === sg.ri ? 'memeRue' : 'autreRue'] = (kinds[hp.ri === sg.ri ? 'memeRue' : 'autreRue'] ?? 0) + 1;
            const e = Math.min(t, sg.len - t);
            ends[e < 4 ? 0 : e < 10 ? 1 : 2]++;
            const kk = `w${sg.w ?? '?'}${sg.oneway ? 'o' : ''}`; kinds[kk] = (kinds[kk] ?? 0) + 1;
          }
          const hs = hitsSolid(car, ctx.terrainHeight?.(x, z) ?? 0);
          if (hs) {
            solid++;
            const e = Math.min(t, sg.len - t);
            const area = (hs.maxX - hs.minX) * (hs.maxZ - hs.minZ);
            const kk = `${area < 1 ? 'petit<1m2' : area < 12 ? 'moyen<12m2' : 'grand'}${e < 6 ? '-carrefour' : ''}`;
            sk[kk] = (sk[kk] ?? 0) + 1;
            if (area >= 1 && area < 12) {
              const sig = Object.keys(hs).filter((k) => !/^(min|max)[XYZ]$/.test(k)).join(',') + ` h${Math.round(hs.maxY - hs.minY)} ${(hs.maxX - hs.minX).toFixed(1)}x${(hs.maxZ - hs.minZ).toFixed(1)}`;
              sk[sig] = (sk[sig] ?? 0) + 1;
            }
          }
        }
      }
      return { ends, kinds, solidKinds: sk, samples: n, parked, solid, pctParked: +(100 * parked / n).toFixed(2), pctSolid: +(100 * solid / n).toFixed(2) };
    }
    return { parkedCars: rects.length, ancien: measure(lanesOld()), nouveau: measure(ctx.trafficNet.segs) };
  });
  console.log('CONCORD2', JSON.stringify(res));
  fs.writeFileSync(`${OUT}/concord2-${label}.json`, JSON.stringify(res));
} else if (mode === 'debug1') {
  const res = await page.evaluate(() => {
    const { ctx } = window.__game;
    const out = [];
    const roads = ctx.trafficRoads;
    roads.forEach((r, idx) => {
      if (!r.o || r.w !== 8 || out.length > 6) return;
      const h = (r.rw ?? r.w) / 2;
      // voitures garées proches de ce tracé : coordonnée latérale
      const x1 = r.p[0], z1 = r.p[1], x2 = r.p[2], z2 = r.p[3], len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 20) return;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
      const near = ctx.parkedCars.filter((c) => { const dx = c.x - x1, dz = c.z - z1; const t = dx * ux + dz * uz; return t > 0 && t < len && Math.abs(-dx * uz + dz * ux) < 6; })
        .map((c) => +(-(c.x - x1) * uz + (c.z - z1) * ux).toFixed(2));
      const lanes = ctx.trafficNet.segs.filter((sg) => (sg.a[0] === x1 && sg.a[1] === z1) || (sg.a[0] === x2 && sg.a[1] === z2)).map((sg) => ({ dirPlus: sg.a[0] === x1, lane: +sg.lane.toFixed(2), roadCoord: +((sg.a[0] === x1 ? 1 : -1) * sg.lane).toFixed(2) }));
      if (near.length) out.push({ idx, h: +h.toFixed(2), o: r.o, nearParkedLateral: near, lanes });
    });
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
} else if (mode === 'perf') {
  // vue fixe dans une rue avec voitures garées et trafic : temps de trame + compteurs
  await page.evaluate(() => {
    const { ctx, controls } = window.__game;
    const p = controls.position;
    const parked = ctx.colliders.boxes.filter((b) => b.car)
      .map((b) => ({ b, d: Math.hypot((b.minX + b.maxX) / 2 - p.x, (b.minZ + b.maxZ) / 2 - p.z) })).sort((a, b) => a.d - b.d);
    const pb = parked[3].b, cx = (pb.minX + pb.maxX) / 2, cz = (pb.minZ + pb.maxZ) / 2;
    const w = { x: cx + 9, z: cz + 9, yaw: Math.atan2(9, 9), pitch: -0.2 };
    ctx.updatables.push(() => { controls.teleport(w.x, ctx.terrainHeight?.(w.x, w.z) ?? 0, w.z, w.yaw); controls.setLook(w.yaw, w.pitch); });
    localStorage.setItem('lyon_diag', '1');
  });
  await page.waitForTimeout(20000);
  const r = await page.evaluate(() => new Promise((res) => {
    const g = window.__game, d = [], c = [], t = []; let last = 0; const end = performance.now() + 25000;
    g.renderer.info.autoReset = false;
    const f = (ts) => { if (last) { d.push(ts - last); c.push(g.renderer.info.render.calls); t.push(g.renderer.info.render.triangles); } g.renderer.info.reset(); last = ts; if (ts < end) requestAnimationFrame(f); else res({ d, c, t }); };
    requestAnimationFrame(f);
  }));
  const q = (a, p) => { const s2 = [...a].sort((x, y) => x - y); return s2[Math.min(s2.length - 1, Math.floor(p * s2.length))]; };
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const out = { frames: r.d.length, median: Math.round(q(r.d, 0.5)), p95: Math.round(q(r.d, 0.95)), calls: Math.round(avg(r.c)), trisK: Math.round(avg(r.t) / 1000) };
  console.log('PERF', JSON.stringify(out));
  fs.writeFileSync(`${OUT}/perf-${label}.json`, JSON.stringify(out));
} else if (mode === 'shots') {
  await page.addStyleTag({ content: 'body > *:not(#app) { visibility: hidden !important; }' });
  // Points de vue : la 1re berline conduisible près du départ, puis une
  // rue avec voitures garées et trafic (voie la plus proche d'une voiture garée)
  const views = await page.evaluate((FIXED_RUE) => {
    const { ctx, controls } = window.__game;
    const p = controls.position;
    const spots = [...ctx.trafficNet.parkSpots].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const v = [];
    const s = spots[0];
    // à 7 m sur le côté, regard vers la voiture
    const side = (sp, d, back, h) => {
      const fx = -Math.sin(sp.ry), fz = -Math.cos(sp.ry);
      const rx = Math.cos(sp.ry), rz = -Math.sin(sp.ry);
      const cx = sp.x + rx * d + fx * back, cz = sp.z + rz * d + fz * back;
      const yaw = Math.atan2(-(sp.x - cx), -(sp.z - cz));
      return { x: cx, z: cz, yaw, pitch: h };
    };
    const free = (w) => !ctx.colliders.nearby(w.x, w.z, 2).some((b) => w.x > b.minX - 1 && w.x < b.maxX + 1 && w.z > b.minZ - 1 && w.z < b.maxZ + 1 && b.maxY - b.minY > 0.5);
    const cands = [[2.2, -8], [-2.2, -8], [2.2, 8], [-2.2, 8], [3, -6], [-3, -6], [4, 4], [-4, 4]].map(([d, b]) => ({ name: 'berline', ...side(s, d, b, -0.22) }));
    v.push(cands.find(free) ?? cands[0]);
    // rue passante avec stationnement : collider garé le plus proche du joueur
    const parked = ctx.colliders.boxes.filter((b) => b.car && b !== s.box)
      .map((b) => ({ b, d: Math.hypot((b.minX + b.maxX) / 2 - p.x, (b.minZ + b.maxZ) / 2 - p.z) }))
      .sort((a, b) => a.d - b.d);
    const pb = parked[3]?.b;
    if (FIXED_RUE) v.push({ name: 'rue', x: FIXED_RUE[0], z: FIXED_RUE[1], yaw: Math.atan2(9, 9), pitch: -0.28 });
    else if (pb) {
      const cx = (pb.minX + pb.maxX) / 2, cz = (pb.minZ + pb.maxZ) / 2;
      v.push({ name: 'rue', x: cx + 9, z: cz + 9, yaw: Math.atan2(9, 9), pitch: -0.28 });
    }
    window.__view = null;
    ctx.updatables.push(() => { const w = window.__view; if (!w) return; controls.teleport(w.x, w.y ?? (ctx.terrainHeight?.(w.x, w.z) ?? 0), w.z, w.yaw); controls.setLook(w.yaw, w.pitch); });
    return v;
  }, process.env.RUE ? process.env.RUE.split(',').map(Number) : null);
  for (const v of views) {
    await page.evaluate((w) => { window.__view = w; }, v);
    await page.waitForTimeout(9000);
    await page.screenshot({ path: `${OUT}/${v.name}-${label}.png`, timeout: 180000 });
    console.log('shot', v.name, JSON.stringify(v));
  }
}
await browser.close();
