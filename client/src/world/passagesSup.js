import * as THREE from 'three';
import { roadHalf } from './roadfit.js';

// PONTS ROUTIERS AU-DESSUS DES VOIES (16/12/2026, audit des voies demandé par
// Polo). OSM marque `bridge` les rues qui enjambent le chemin de fer (Gerland,
// Guillotière, Monplaisir…), mais le jeu ne bâtissait de ponts qu'au-dessus de
// l'eau : la rue restait au sol et coupait les voies (un passage à niveau
// imaginaire, les trains traversaient les voitures), ou la voie, remontée à
// 6,5 m par un pont ferroviaire voisin, passait PAR-DESSUS la rue (l'inverse
// de la réalité). Ici chaque « passage supérieur » (terme SNCF) devient :
//   - la voie reste au sol sous le pont : ctx.railPointsBas, lu par rail.js
//     (champ de distance qui rabat la voie surélevée autour) ;
//   - la rue monte sur une rampe (~5 % en moyenne) le long de son tracé OSM
//     prolongé par les rues qui la continuent, tablier plat au-dessus des
//     voies à CLEAR m, culées, piles entre les voies, garde-corps de béton ;
//   - le tablier et les rampes deviennent le sol (ctx.terrainHeight), MAIS
//     seulement pour qui est dessus : ctx.solY = hauteur des pieds de celui
//     qui demande (controls.js via main.js) ; plus de 2,5 m sous le tablier,
//     on garde le sol naturel (on passe dessous, les trains aussi : rail.js
//     demande avec ctx.solY très bas) ;
//   - les rues transversales restent au sol (buildOsmRoads demande le sol
//     naturel pour toute rue qui n'est pas sur la rampe, `road.ps`) ;
//   - trottoirs de la rampe ramenés à 2 m (au-delà ils retombaient en pente
//     jusqu'au sol, à l'extérieur du mur).
// Aucun rand() : tout vient des données.

const CLEAR = 7.7;      // dessus du tablier au-dessus des rails (sous-face à 6,6 m)
const SLAB = 1.1;       // épaisseur du tablier
const SLOPE = 0.05;     // pente moyenne des rampes (7,5 % au plus fort)
const NEED = 175;       // longueur de rampe cherchée de chaque côté
const SW = 2.0;         // trottoirs de la rampe
const PARA = 1.0;       // hauteur du garde-corps
const WALL = 0.35;      // épaisseur du garde-corps / mur
const TRENCH_MAX = 40;  // au-delà (faisceau large), la rue monte ; en deçà, la voie descend

function segs(p) {
  const o = [];
  for (let i = 0; i + 3 < p.length; i += 2) o.push([p[i], p[i + 1], p[i + 2], p[i + 3], i >> 1]);
  return o;
}
function inter(a, b) {
  const [x1, z1, x2, z2] = a, [x3, z3, x4, z4] = b;
  const den = (x2 - x1) * (z4 - z3) - (z2 - z1) * (x4 - x3);
  if (Math.abs(den) < 1e-9) return null;
  const t = ((x3 - x1) * (z4 - z3) - (z3 - z1) * (x4 - x3)) / den;
  const u = ((x3 - x1) * (z2 - z1) - (z3 - z1) * (x2 - x1)) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export function planPassagesSup(ctx, data) {
  const roads = data.roads ?? [];
  const rails = (data.rails ?? []).filter((r) => !r.t && r.p?.length >= 4);
  const natural = ctx.terrainHeight ?? (() => 0);
  const wet = (x, z) => !!ctx.waterMask?.isWater(x, z);
  if (!roads.length) return null;

  // index des sommets des rues (prolongement des chaînes)
  const G = 4, vgrid = new Map();
  roads.forEach((r, ri) => {
    for (let i = 0; i + 1 < r.p.length; i += 2) {
      const k = Math.floor(r.p[i] / G) * 65536 + Math.floor(r.p[i + 1] / G);
      (vgrid.get(k) ?? vgrid.set(k, []).get(k)).push([ri, i >> 1]);
    }
  });
  const railSegs = [];
  rails.forEach((w) => { for (const s of segs(w.p)) railSegs.push([...s, !!w.b]); });
  const railsNear = (x0, z0, x1, z1, m) => railSegs.filter((s) =>
    Math.max(s[0], s[2]) > x0 - m && Math.min(s[0], s[2]) < x1 + m && Math.max(s[1], s[3]) > z0 - m && Math.min(s[1], s[3]) < z1 + m);

  // ÉCHANGEURS (16/12/2026) : une rue-pont qui passe au-dessus d'AUTRES rues
  // (bretelles, boulevards en saut-de-mouton) prend le même chemin : rampes,
  // tablier, la rue du dessous reste au sol. Index des tronçons de rue.
  const RG = 32, rgrid = new Map();
  roads.forEach((r, ri) => {
    for (const sg of segs(r.p)) {
      for (let gx = Math.floor(Math.min(sg[0], sg[2]) / RG); gx <= Math.floor(Math.max(sg[0], sg[2]) / RG); gx++)
        for (let gz = Math.floor(Math.min(sg[1], sg[3]) / RG); gz <= Math.floor(Math.max(sg[1], sg[3]) / RG); gz++) {
          const k = gx * 65536 + gz;
          (rgrid.get(k) ?? rgrid.set(k, []).get(k)).push([...sg, ri]);
        }
    }
  });
  // croisements de la rue ri0 avec d'autres rues (hors carrefour : le point
  // ne tombe sur aucun sommet des deux tracés)
  const roadCrossings = (ri0, a) => {
    const out = [], seen = new Set();
    for (let gx = Math.floor(Math.min(a[0], a[2]) / RG); gx <= Math.floor(Math.max(a[0], a[2]) / RG); gx++)
      for (let gz = Math.floor(Math.min(a[1], a[3]) / RG); gz <= Math.floor(Math.max(a[1], a[3]) / RG); gz++)
        for (const t of rgrid.get(gx * 65536 + gz) ?? []) {
          const key = t[5] * 4096 + t[4];
          if (t[5] === ri0 || seen.has(key)) continue;
          seen.add(key);
          const f = inter(a, t);
          if (f == null) continue;
          const px = a[0] + (a[2] - a[0]) * f, pz = a[1] + (a[3] - a[1]) * f;
          const nearV = (q) => Math.hypot(q[0] - px, q[1] - pz) < 0.6 || Math.hypot(q[2] - px, q[3] - pz) < 0.6;
          if (nearV(a) || nearV(t)) continue;
          out.push({ f, t, ri: t[5] });
        }
    return out;
  };
  // emprises bâties (une rampe ne traverse pas un immeuble : Perrache)
  const BG = 40, bgrid = new Map();
  (data.buildings ?? []).forEach((b, bi) => {
    if (b.sousSol || b.auvent) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i + 1 < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]); x1 = Math.max(x1, b.p[i]); z0 = Math.min(z0, b.p[i + 1]); z1 = Math.max(z1, b.p[i + 1]); }
    for (let gx = Math.floor(x0 / BG); gx <= Math.floor(x1 / BG); gx++)
      for (let gz = Math.floor(z0 / BG); gz <= Math.floor(z1 / BG); gz++) {
        const k = gx * 65536 + gz;
        (bgrid.get(k) ?? bgrid.set(k, []).get(k)).push(bi);
      }
  });
  const inRing = (p, x, z) => {
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  const inBuilding = (x, z) => (bgrid.get(Math.floor(x / BG) * 65536 + Math.floor(z / BG)) ?? [])
    .some((bi) => inRing(data.buildings[bi].p, x, z));

  const used = new Set();
  const chains = [];
  roads.forEach((r0, ri0) => {
    if (!r0.b || used.has(ri0)) return;
    if (segs(r0.p).some((s) => wet((s[0] + s[2]) / 2, (s[1] + s[3]) / 2))) return; // pont sur l'eau : realBridges.js
    // la rue franchit-elle une voie ? (et la voie n'est pas elle-même sur un pont)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i + 1 < r0.p.length; i += 2) { x0 = Math.min(x0, r0.p[i]); x1 = Math.max(x1, r0.p[i]); z0 = Math.min(z0, r0.p[i + 1]); z1 = Math.max(z1, r0.p[i + 1]); }
    const near = railsNear(x0, z0, x1, z1, 2);
    let hit = false, onRailBridge = false, overRoad = false, overBridge = false;
    for (const s of segs(r0.p)) for (const t of near) if (inter(s, t) != null) { hit = true; if (t[5]) onRailBridge = true; }
    // rues franchies : seulement pour une rue carrossable (une passerelle
    // piétonne monte par des escaliers, pas par 150 m de rampe)
    if (r0.w >= 5.5) {
      for (const s of segs(r0.p)) for (const c of roadCrossings(ri0, s)) {
        if (roads[c.ri].b) overBridge = true; else overRoad = true;
      }
    }
    // voie elle-même sur un pont à cet endroit (deux étages) : on laisse ;
    // pareil pour une rue-pont qui croise une autre rue-pont (échangeur à
    // plusieurs niveaux : sans les couches OSM, on ne sait pas qui passe dessus)
    if ((!hit && !overRoad) || onRailBridge || overBridge) return;

    // CHAÎNE : la rue-pont, prolongée de part et d'autre par les rues qui la
    // continuent (moins de 45° de cassure), jusqu'à NEED m
    const pieces = [{ ri: ri0, idx: segs(r0.p).map((s) => s[4]), fwd: true }];
    used.add(ri0);
    let P = [];
    for (let i = 0; i + 1 < r0.p.length; i += 2) P.push([r0.p[i], r0.p[i + 1]]);
    const extend = (atEnd) => {
      let got = 0;
      for (let guard = 0; guard < 12 && got < NEED; guard++) {
        const n = P.length;
        const [ex, ez] = atEnd ? P[n - 1] : P[0];
        const [px, pz] = atEnd ? P[n - 2] : P[1];
        const dl = Math.hypot(ex - px, ez - pz) || 1;
        const dx = (ex - px) / dl, dz = (ez - pz) / dl;
        let best = null;
        for (let gx = Math.floor(ex / G) - 1; gx <= Math.floor(ex / G) + 1; gx++)
          for (let gz = Math.floor(ez / G) - 1; gz <= Math.floor(ez / G) + 1; gz++)
            for (const [rj, vj] of vgrid.get(gx * 65536 + gz) ?? []) {
              if (used.has(rj)) continue;
              const q = roads[rj].p, m = q.length >> 1;
              if (Math.hypot(q[vj * 2] - ex, q[vj * 2 + 1] - ez) > 1.2) continue;
              for (const step of [1, -1]) {
                const vk = vj + step;
                if (vk < 0 || vk >= m) continue;
                const fx = q[vk * 2] - q[vj * 2], fz = q[vk * 2 + 1] - q[vj * 2 + 1], fl = Math.hypot(fx, fz) || 1;
                const dot = (fx * dx + fz * dz) / fl;
                if (dot > 0.7 && (!best || dot > best.dot)) best = { rj, vj, step, dot };
              }
            }
        if (!best) break;
        used.add(best.rj);
        const q = roads[best.rj].p, m = q.length >> 1;
        const add = [], idx = [];
        let stop = false;
        for (let v = best.vj + best.step; v >= 0 && v < m; v += best.step) {
          // la rampe s'arrête avant l'eau (pont du fleuve) et avant un immeuble
          const a = add.length ? add[add.length - 1] : (atEnd ? P[P.length - 1] : P[0]);
          const mx = (a[0] + q[v * 2]) / 2, mz = (a[1] + q[v * 2 + 1]) / 2;
          if (wet(mx, mz) || wet(q[v * 2], q[v * 2 + 1]) || inBuilding(mx, mz)) { stop = true; break; }
          add.push([q[v * 2], q[v * 2 + 1]]);
          idx.push(best.step > 0 ? v - 1 : v); // tronçon d'origine
        }
        if (!add.length) break;
        for (let k = 0; k < add.length; k++) {
          const a = k ? add[k - 1] : (atEnd ? P[P.length - 1] : P[0]);
          got += Math.hypot(add[k][0] - a[0], add[k][1] - a[1]);
        }
        if (atEnd) P = P.concat(add); else P = add.reverse().concat(P);
        pieces.push({ ri: best.rj, idx, fwd: atEnd });
        if (stop) break;
      }
    };
    extend(true);
    extend(false);
    chains.push({ P, pieces, ri0, overRoad });
  });
  if (!chains.length) return null;

  // ---------------------------------------------------------------- profils
  const plans = [];
  const lowPts = [], trenchPts = [];
  let skipped = 0;
  for (const c of chains) {
    const P = c.P, n = P.length;
    const S = [0];
    for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = S[n - 1];
    // demi-largeur du mur par tronçon de chaîne (rue d'origine)
    const segRoad = [];
    const bridgeSeg = [];
    {
      // retrouver pour chaque tronçon de P la rue d'origine (par proximité)
      const ownerOf = (x, z) => {
        let best = null, bd = Infinity;
        for (const pc of c.pieces) {
          const p = roads[pc.ri].p;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
            const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
            const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
            const d = Math.hypot(ax + vx * t - x, az + vz * t - z);
            if (d < bd) { bd = d; best = [pc.ri, i >> 1]; }
          }
        }
        return best;
      };
      for (let i = 0; i + 1 < n; i++) {
        const o = ownerOf((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
        segRoad.push(o);
        bridgeSeg.push(!!roads[o[0]].b);
      }
    }
    const hwArr = segRoad.map((o) => roadHalf(roads[o[0]]) + SW + 0.3);
    const hwOf = (i) => hwArr[i];
    const hwMax = Math.max(...segRoad.map((_, i) => hwOf(i)));
    // franchissements des voies (tronçons de rue-pont seulement)
    const opens = [], chainLow = [];
    let roadOpen = false;
    for (let i = 0; i + 1 < n; i++) {
      if (!bridgeSeg[i]) continue;
      const a = [P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]];
      const sl = S[i + 1] - S[i] || 1;
      const ux = (a[2] - a[0]) / sl, uz = (a[3] - a[1]) / sl;
      const near = railsNear(Math.min(a[0], a[2]), Math.min(a[1], a[3]), Math.max(a[0], a[2]), Math.max(a[1], a[3]), 2);
      for (const t of near) {
        const f = inter(a, t);
        if (f == null) continue;
        const tl = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1;
        const sn = Math.abs(ux * (t[3] - t[1]) - uz * (t[2] - t[0])) / tl;
        const cs = Math.abs(ux * (t[2] - t[0]) + uz * (t[3] - t[1])) / tl;
        const e = Math.min(4 * hwOf(i), hwOf(i) * cs / Math.max(0.05, sn)) + 3.2 / Math.max(0.25, sn);
        const sc = S[i] + f * sl;
        opens.push([sc - e, sc + e]);
        chainLow.push([a[0] + (a[2] - a[0]) * f, a[1] + (a[3] - a[1]) * f]);
      }
      // rues franchies (échangeurs) : chaussée + trottoirs de la rue du dessous
      if (c.overRoad) {
        const inChain = new Set(c.pieces.map((pc) => pc.ri));
        for (const x of roadCrossings(segRoad[i][0], a)) {
          if (inChain.has(x.ri)) continue;
          const t = x.t, tl = Math.hypot(t[2] - t[0], t[3] - t[1]) || 1;
          const sn = Math.max(0.25, Math.abs(ux * (t[3] - t[1]) - uz * (t[2] - t[0])) / tl);
          const cs = Math.abs(ux * (t[2] - t[0]) + uz * (t[3] - t[1])) / tl;
          const e = Math.min(4 * hwOf(i), (hwOf(i) * cs) / sn) + (roadHalf(roads[x.ri]) + 2.4) / sn;
          const sc = S[i] + x.f * sl;
          opens.push([sc - e, sc + e]);
          roadOpen = true;
        }
      }
    }
    if (!opens.length) continue;
    let o0 = Math.max(0, Math.min(...opens.map((o) => o[0])));
    let o1 = Math.min(L, Math.max(...opens.map((o) => o[1])));
    // Pont court (quelques voies, 7e et 8e) : c'est la VOIE qui passe en
    // TRANCHÉE sous la rue restée au niveau des immeubles (tranchees.js).
    // Rampes seulement au-dessus d'un faisceau large (40 m et plus de voies)
    if (!roadOpen && o1 - o0 <= TRENCH_MAX) { trenchPts.push(...chainLow); continue; }
    // échangeur : il faut la place des deux rampes sur la terre ferme
    if (roadOpen && (o0 < 75 || L - o1 < 75)) { skipped++; continue; }
    lowPts.push(...chainLow);
    const lowRef = chainLow;
    const p0 = Math.max(0, o0 - 5), p1 = Math.min(L, o1 + 5);
    // sol naturel le long de l'axe, au mètre
    const at = (s) => {
      let i = 0;
      while (i < n - 2 && S[i + 1] < s) i++;
      const t = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i] || 1)));
      return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t, i];
    };
    const N = Math.ceil(L) + 1;
    const nat = new Float32Array(N);
    for (let k = 0; k < N; k++) { const [x, z] = at(Math.min(L, k)); nat[k] = natural(x, z); }
    let top = -Infinity;
    for (let k = Math.floor(o0); k <= Math.ceil(o1) && k < N; k++) top = Math.max(top, nat[k]);
    top += CLEAR;
    const natAt = (s) => nat[Math.max(0, Math.min(N - 1, Math.round(s)))];
    const Lr0 = Math.min(p0, Math.max(30, (top - natAt(Math.max(0, p0 - 120))) / SLOPE));
    const Lr1 = Math.min(L - p1, Math.max(30, (top - natAt(Math.min(L, p1 + 120))) / SLOPE));
    const h = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const s = Math.min(L, k), nv = nat[k];
      let t = 0;
      if (s < p0) t = Lr0 > 0 ? (p0 - s) / Lr0 : 1;
      else if (s > p1) t = Lr1 > 0 ? (s - p1) / Lr1 : 1;
      h[k] = Math.max(nv, top - (top - nv) * sm(t));
    }
    const hAt = (s) => {
      const f = Math.max(0, Math.min(N - 1, s)), i = Math.floor(f), t = f - i;
      return h[i] * (1 - t) + h[Math.min(N - 1, i + 1)] * t;
    };
    // partie surélevée (au-dessus de 5 cm)
    let e0 = 0, e1 = L;
    while (e0 < L && h[Math.round(e0)] - nat[Math.round(e0)] < 0.05) e0 += 1;
    while (e1 > 0 && h[Math.round(e1)] - nat[Math.round(e1)] < 0.05) e1 -= 1;
    plans.push({ P, S, L, N, h, nat, hAt, natAt, segRoad, hwOf, hwMax, o0, o1, p0, p1, e0, e1, top, pieces: c.pieces, ri0: c.ri0, roadOpen, lowRef });
  }
  // un échangeur à moins de 80 m d'une tranchée (même rue, autre tronçon) :
  // la rue y reste au niveau du quartier, on n'y monte pas
  for (let k = plans.length - 1; k >= 0; k--) {
    const pl = plans[k];
    if (!pl.roadOpen) continue;
    if (pl.P.some(([x, z]) => trenchPts.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 80))) {
      for (const q of pl.lowRef) { const j = lowPts.indexOf(q); if (j >= 0) lowPts.splice(j, 1); }
      plans.splice(k, 1);
      skipped++;
    }
  }
  // MÉMOIRE (17/12/2026) : index de construction, gardés en vie par
  // ctx.passageSupAt & co. (même contexte de fermeture)
  vgrid.clear(); rgrid.clear(); railSegs.length = 0;
  ctx.railPointsTranchee = trenchPts;
  ctx.echangeursEcartes = skipped;
  if (!plans.length) return null;
  ctx.railPointsBas = lowPts;

  // rues de la rampe : trottoirs ramenés à SW, marquées (sol du tablier)
  for (const pl of plans) {
    for (let i = 0; i + 1 < pl.P.length; i++) {
      const sMid = (pl.S[i] + pl.S[i + 1]) / 2;
      const up = Math.max(pl.hAt(pl.S[i]) - pl.natAt(pl.S[i]), pl.hAt(sMid) - pl.natAt(sMid), pl.hAt(pl.S[i + 1]) - pl.natAt(pl.S[i + 1]));
      if (up < 0.05) continue;
      const [ri, si] = pl.segRoad[i];
      const r = roads[ri];
      r.ps = 1;
      if (!r.sw) r.sw = [];
      const cur = r.sw[si] ?? [SW, SW];
      r.sw[si] = [Math.min(cur[0], SW), Math.min(cur[1], SW)];
    }
  }

  // ---------------------------------------------------- index + sol du tablier
  const C = 16, grid = new Map();
  let X0 = Infinity, X1 = -Infinity, Z0 = Infinity, Z1 = -Infinity;
  plans.forEach((pl, pi) => {
    for (let i = 0; i + 1 < pl.P.length; i++) {
      if (pl.S[i + 1] < pl.e0 - 2 || pl.S[i] > pl.e1 + 2) continue;
      const hw = pl.hwOf(i) + WALL + 2;
      const ax = pl.P[i][0], az = pl.P[i][1], bx = pl.P[i + 1][0], bz = pl.P[i + 1][1];
      X0 = Math.min(X0, ax - hw, bx - hw); X1 = Math.max(X1, ax + hw, bx + hw);
      Z0 = Math.min(Z0, az - hw, bz - hw); Z1 = Math.max(Z1, az + hw, bz + hw);
      for (let gx = Math.floor((Math.min(ax, bx) - hw) / C); gx <= Math.floor((Math.max(ax, bx) + hw) / C); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - hw) / C); gz <= Math.floor((Math.max(az, bz) + hw) / C); gz++) {
          const k = gx * 65536 + gz;
          (grid.get(k) ?? grid.set(k, []).get(k)).push([pi, i]);
        }
    }
  });
  // (s, v, plan, demi-largeur) du point de chaîne le plus proche
  const probe = (x, z, extra = 0, fn) => {
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return;
    const cell = grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C));
    if (!cell) return;
    for (const [pi, i] of cell) {
      const pl = plans[pi];
      const ax = pl.P[i][0], az = pl.P[i][1], bx = pl.P[i + 1][0], bz = pl.P[i + 1][1];
      const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
      const d = Math.hypot(ax + vx * t - x, az + vz * t - z);
      const hw = pl.hwOf(i);
      if (d > hw + extra) continue;
      const s = pl.S[i] + t * (pl.S[i + 1] - pl.S[i]);
      if (s < pl.e0 - extra || s > pl.e1 + extra) continue;
      fn(pl, s, d, hw);
    }
  };
  ctx.passagesSup = plans;
  // dans l'emprise d'une rampe / d'un tablier (stationnement, mâts…)
  ctx.passageSupAt = (x, z, marge = 0) => {
    let in_ = false;
    probe(x, z, WALL + marge, () => { in_ = true; });
    return in_;
  };
  // au-dessus des voies (partie ouverte du tablier) : pas de passage à niveau
  ctx.pontAuDessus = (x, z) => {
    let in_ = false;
    probe(x, z, WALL, (pl, s) => { if (s >= pl.o0 - 1 && s <= pl.o1 + 1) in_ = true; });
    return in_;
  };
  const prev = ctx.terrainHeight;
  // appelé des millions de fois au chargement : rejet par le cadre, sans fermeture
  ctx.terrainHeight = (x, z) => {
    const nv = prev(x, z);
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return nv;
    const cell = grid.get(Math.floor(x / C) * 65536 + Math.floor(z / C));
    if (!cell) return nv;
    let best = -Infinity;
    for (let c = 0; c < cell.length; c++) {
      const pl = plans[cell[c][0]], i = cell[c][1];
      const ax = pl.P[i][0], az = pl.P[i][1], vx = pl.P[i + 1][0] - ax, vz = pl.P[i + 1][1] - az;
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
      const dx = ax + vx * t - x, dz = az + vz * t - z;
      const hw = pl.hwOf(i);
      if (dx * dx + dz * dz > hw * hw) continue;
      const s = pl.S[i] + t * (pl.S[i + 1] - pl.S[i]);
      if (s < pl.e0 || s > pl.e1) continue;
      const v = pl.hAt(s);
      if (v > best) best = v;
    }
    if (best <= nv + 0.002) return nv;
    // dessous (plus de 2,5 m sous le tablier) : le sol naturel
    if (ctx.solY !== undefined && ctx.solY < best - 2.5) return nv;
    return best;
  };
  return plans;
}

// ------------------------------------------------------------------ décor
export function buildPassagesSup(ctx, plans, data) {
  if (!plans?.length) return null;
  const pos = [], col = [];
  const C_WALL = [0.78, 0.76, 0.71], C_CAP = [0.86, 0.84, 0.8], C_UNDER = [0.42, 0.41, 0.39], C_DECK = [0.5, 0.49, 0.47];
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // quadrilatère a b c d (dans l'ordre), couleurs par sommet
  const quad = (a, b, c2, d, ca, cb = ca, cc = cb, cd = ca) => {
    pos.push(...a, ...b, ...c2, ...a, ...c2, ...d);
    col.push(...ca, ...cb, ...cc, ...ca, ...cc, ...cd);
  };
  const rails = (data.rails ?? []).filter((r) => !r.t);
  const railD = (x, z) => {
    let best = Infinity;
    for (const w of rails) {
      const p = w.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
        if (Math.max(ax, bx) < x - 20 || Math.min(ax, bx) > x + 20 || Math.max(az, bz) < z - 20 || Math.min(az, bz) > z + 20) continue;
        const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
        best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
      }
    }
    return best;
  };
  const natural = (x, z) => {
    const s = ctx.solY;
    ctx.solY = -1e9;
    const v = ctx.terrainHeight(x, z);
    ctx.solY = s;
    return v;
  };
  let piles = 0;
  for (const pl of plans) {
    const { P, S } = pl;
    const n = P.length;
    // repère au point s : centre, tangente, normale (lissée aux coudes)
    const frame = (s) => {
      let i = 0;
      while (i < n - 2 && S[i + 1] < s) i++;
      const t = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i] || 1)));
      const x = P[i][0] + (P[i + 1][0] - P[i][0]) * t, z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      const dir = (j) => { const l = Math.hypot(P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]) || 1; return [(P[j + 1][0] - P[j][0]) / l, (P[j + 1][1] - P[j][1]) / l]; };
      let [ux, uz] = dir(i);
      // coude : mélange avec le tronçon voisin sur 3 m
      const segL = S[i + 1] - S[i];
      if (s - S[i] < 3 && i > 0) { const [px, pz] = dir(i - 1), w = 0.5 * (1 - (s - S[i]) / 3); ux = ux * (1 - w) + px * w; uz = uz * (1 - w) + pz * w; }
      else if (S[i + 1] - s < 3 && i < n - 2) { const [qx, qz] = dir(i + 1), w = 0.5 * (1 - (S[i + 1] - s) / 3); ux = ux * (1 - w) + qx * w; uz = uz * (1 - w) + qz * w; }
      const ul = Math.hypot(ux, uz) || 1;
      void segL;
      return { x, z, ux: ux / ul, uz: uz / ul, nx: -uz / ul, nz: ux / ul, hw: pl.hwOf(i) };
    };
    const open = (s) => s >= pl.o0 && s <= pl.o1;
    const STEP = 2;
    const sA = Math.max(0, pl.e0), sB = Math.min(pl.L, pl.e1);
    const samples = [];
    for (let s = sA; s <= sB + 0.001; s += STEP) samples.push(Math.min(s, sB));
    if (samples[samples.length - 1] < sB) samples.push(sB);
    // les bornes de la partie ouverte tombent sur un échantillon (culées nettes)
    for (const b of [pl.o0, pl.o1]) if (b > sA && b < sB && !samples.some((s) => Math.abs(s - b) < 0.05)) samples.push(b);
    samples.sort((a, b) => a - b);
    const F = samples.map((s) => {
      const f = frame(s), y = pl.hAt(s);
      const side = [-1, 1].map((sg) => {
        const o = sg * (f.hw + WALL);
        return natural(f.x + f.nx * o, f.z + f.nz * o);
      });
      return { s, ...f, y, side, op: open(s) };
    });
    const P3 = (f, v, y) => [f.x + f.nx * v, y, f.z + f.nz * v];
    for (let k = 0; k + 1 < F.length; k++) {
      const a = F[k], b = F[k + 1];
      const upA = a.y - Math.min(...a.side), upB = b.y - Math.min(...b.side);
      const midOpen = open((a.s + b.s) / 2);
      // dessus (sous la chaussée et les trottoirs) : comble le joint jusqu'au mur
      quad(P3(a, -a.hw, a.y), P3(b, -b.hw, b.y), P3(b, b.hw, b.y), P3(a, a.hw, a.y), C_DECK);
      if (Math.max(upA, upB) < 0.45) {
        // pied de rampe : simple bordure jusqu'au sol, pas de garde-corps
        for (const sg of [-1, 1]) {
          const ga = a.side[sg > 0 ? 1 : 0] - 0.1, gb = b.side[sg > 0 ? 1 : 0] - 0.1;
          quad(P3(a, sg * a.hw, a.y), P3(b, sg * b.hw, b.y), P3(b, sg * b.hw, gb), P3(a, sg * a.hw, ga), shade(C_WALL, 0.8));
        }
        continue;
      }
      for (const sg of [-1, 1]) {
        const vi = sg * a.hw, vo = sg * (a.hw + WALL), wi = sg * b.hw, wo = sg * (b.hw + WALL);
        const ta = a.y + PARA, tb = b.y + PARA;
        const ba = midOpen ? a.y - SLAB : a.side[sg > 0 ? 1 : 0] - 0.4;
        const bb = midOpen ? b.y - SLAB : b.side[sg > 0 ? 1 : 0] - 0.4;
        // face intérieure du garde-corps
        quad(P3(a, vi, a.y), P3(b, wi, b.y), P3(b, wi, tb), P3(a, vi, ta), shade(C_WALL, 0.9), shade(C_WALL, 0.9), C_WALL, C_WALL);
        // chaperon
        quad(P3(a, vi, ta), P3(b, wi, tb), P3(b, wo, tb), P3(a, vo, ta), C_CAP);
        // face extérieure jusqu'au sol (mur de rampe) ou à la sous-face (tablier)
        const kb = midOpen ? 0.82 : 0.62;
        quad(P3(a, vo, ta), P3(b, wo, tb), P3(b, wo, bb), P3(a, vo, ba), C_WALL, C_WALL, shade(C_WALL, kb), shade(C_WALL, kb));
        // corniche : un listel clair sous le garde-corps (lecture du tablier)
        quad(P3(a, vo + sg * 0.12, a.y + 0.05), P3(b, wo + sg * 0.12, b.y + 0.05), P3(b, wo + sg * 0.12, b.y - 0.35), P3(a, vo + sg * 0.12, a.y - 0.35), C_CAP);
        quad(P3(a, vo, a.y + 0.05), P3(b, wo, b.y + 0.05), P3(b, wo + sg * 0.12, b.y + 0.05), P3(a, vo + sg * 0.12, a.y + 0.05), C_CAP);
        // murs : on ne traverse ni le garde-corps ni le remblai
        const cx0 = a.x + a.nx * (sg * (a.hw + WALL / 2)), cz0 = a.z + a.nz * (sg * (a.hw + WALL / 2));
        const cx1 = b.x + b.nx * (sg * (b.hw + WALL / 2)), cz1 = b.z + b.nz * (sg * (b.hw + WALL / 2));
        ctx.colliders.push({
          minX: Math.min(cx0, cx1) - 0.2, maxX: Math.max(cx0, cx1) + 0.2, minZ: Math.min(cz0, cz1) - 0.2, maxZ: Math.max(cz0, cz1) + 0.2,
          minY: Math.min(ba, bb), maxY: Math.max(ta, tb), seg: [cx0, cz0, cx1, cz1],
        });
      }
      if (midOpen) {
        const v0 = -(a.hw + WALL), v1 = a.hw + WALL, w0 = -(b.hw + WALL), w1 = b.hw + WALL;
        quad(P3(a, v1, a.y - SLAB), P3(b, w1, b.y - SLAB), P3(b, w0, b.y - SLAB), P3(a, v0, a.y - SLAB), C_UNDER);
      }
    }
    // CULÉES aux deux bouts de la partie ouverte : mur en travers, du sol à la sous-face
    for (const b of [pl.o0, pl.o1]) {
      if (b <= sA + 0.5 || b >= sB - 0.5) continue;
      const f = frame(b), y = pl.hAt(b);
      const v = f.hw + WALL;
      const g0 = natural(f.x - f.nx * v, f.z - f.nz * v), g1 = natural(f.x + f.nx * v, f.z + f.nz * v);
      // légèrement en retrait côté remblai, avec un sommier saillant
      quad(P3(f, -v, g0 - 0.4), P3(f, v, g1 - 0.4), P3(f, v, y - SLAB), P3(f, -v, y - SLAB), shade(C_WALL, 0.6), shade(C_WALL, 0.6), shade(C_WALL, 0.85), shade(C_WALL, 0.85));
      const ax = f.x - f.nx * v, az = f.z - f.nz * v, bx = f.x + f.nx * v, bz = f.z + f.nz * v;
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.3, maxX: Math.max(ax, bx) + 0.3, minZ: Math.min(az, bz) - 0.3, maxZ: Math.max(az, bz) + 0.3,
        minY: Math.min(g0, g1) - 0.4, maxY: y - SLAB, seg: [ax, az, bx, bz] });
    }
    // PILES entre les voies (tablier de plus de 22 m), jamais sur une voie
    const span = pl.o1 - pl.o0;
    if (span > 22) {
      const nb = Math.floor(span / 16);
      for (let q = 1; q <= nb; q++) {
        const s = pl.o0 + (span * q) / (nb + 1);
        const f = frame(s), y = pl.hAt(s);
        const vs = f.hw > 7 ? [-(f.hw - 1.2), 0, f.hw - 1.2] : [-(f.hw - 1.2), f.hw - 1.2];
        for (const v of vs) {
          const x = f.x + f.nx * v, z = f.z + f.nz * v;
          if (railD(x, z) < 3.1) continue;
          const g = natural(x, z) - 0.3, r = 0.45;
          const c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b2]) => [x + f.ux * a + f.nx * b2, z + f.uz * a + f.nz * b2]);
          for (let e = 0; e < 4; e++) {
            const [p0x, p0z] = c[e], [p1x, p1z] = c[(e + 1) % 4];
            quad([p0x, g, p0z], [p1x, g, p1z], [p1x, y - SLAB, p1z], [p0x, y - SLAB, p0z], shade(C_WALL, 0.6), shade(C_WALL, 0.6), shade(C_WALL, 0.9), shade(C_WALL, 0.9));
          }
          ctx.colliders.push({ minX: x - 0.65, maxX: x + 0.65, minZ: z - 0.65, maxZ: z + 0.65, minY: g, maxY: y - SLAB });
          piles++;
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0xd8d2c6 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'passages-superieurs';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  return { ponts: plans.length, piles, triangles: pos.length / 9, points: ctx.railPointsBas?.length ?? 0 };
}
