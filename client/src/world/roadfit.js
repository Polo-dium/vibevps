// Ajustement des rues OSM aux façades réelles. OSM ne donne que l'axe des
// rues (largeur estimée par type : 3 à 8 m) : par endroits la chaussée
// mordait sur les immeubles, ailleurs un vide restait devant les façades.
// On mesure, par lancer de rayons sur les empreintes des bâtiments, la
// distance aux façades de chaque côté de chaque tronçon, puis :
//   - road.rw : largeur de chaussée rendue (resserrée si elle touche les
//     murs, élargie un peu sur les grands axes bordés de façades lointaines) ;
//   - road.sw : [gauche, droite] par tronçon, largeur des trottoirs jusqu'aux
//     façades (ruelles pavées : de mur à mur) ;
// road.w reste la CLASSE de la rue (seuils de circulation, stationnement…) ;
// les décalages latéraux (voitures garées, lampadaires…) lisent roadHalf().
// Le tracé n'est pas déplacé : carrefours et réseau restent connectés.
// Déterministe (même ville chez tout le monde, les tags restent en place).

import { MAP, roadWidthOf } from './mapScale.js';

const CELL = 8;
const REACH0 = 22; // au-delà, pas de façade « en vis-à-vis » (× MAP.k)
const SIDEWALK0 = 1.6; // trottoir par défaut (buildOsmRoads)
export const sidewalkDefault = () => SIDEWALK0 * (MAP.k > 1 ? 1.25 : 1);

export const roadHalf = (r) => (r.rw ?? roadWidthOf(r.w)) / 2;

export function fitRoadsToFacades(data, opts = {}) {
  const roads = data.roads ?? [], buildings = data.buildings ?? [];
  if (!roads.length || !buildings.length) return { roads: 0 };
  const REACH = REACH0 * MAP.k, SIDEWALK = sidewalkDefault(), K = MAP.k;
  // Index des arêtes de façade
  const ex = [], grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  for (const b of buildings) {
    const p = b.p, n = p.length >> 1;
    if (n < 3 || b.sousSol) continue;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[j * 2], z2 = p[j * 2 + 1];
      const e = ex.push(x1, z1, x2, z2) / 4 - 1;
      const c0 = Math.floor(Math.min(x1, x2) / CELL), c1 = Math.floor(Math.max(x1, x2) / CELL);
      const r0 = Math.floor(Math.min(z1, z2) / CELL), r1 = Math.floor(Math.max(z1, z2) / CELL);
      for (let cx = c0; cx <= c1; cx++) for (let cz = r0; cz <= r1; cz++) {
        const k = key(cx, cz);
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push(e);
      }
    }
  }
  // Distance jusqu'à la première façade le long d'un rayon (Infinity sinon)
  let stamp = 0;
  const seen = new Uint32Array(ex.length / 4);
  function cast(ox, oz, dx, dz) {
    stamp++;
    let best = Infinity;
    for (let s = 0; s <= REACH + CELL; s += CELL / 2) {
      if (s > best) break;
      const l = grid.get(key(Math.floor((ox + dx * s) / CELL), Math.floor((oz + dz * s) / CELL)));
      if (!l) continue;
      for (const e of l) {
        if (seen[e] === stamp) continue;
        seen[e] = stamp;
        const ax = ex[e * 4], az = ex[e * 4 + 1], bx = ex[e * 4 + 2], bz = ex[e * 4 + 3];
        const sx = bx - ax, sz = bz - az;
        const den = dx * sz - dz * sx;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - ox) * sz - (az - oz) * sx) / den; // le long du rayon
        const u = ((ax - ox) * dz - (az - oz) * dx) / den; // le long de l'arête
        if (t >= 0 && u >= 0 && u <= 1 && t < best) best = t;
      }
    }
    return best <= REACH ? best : Infinity;
  }
  const median = (a) => {
    if (!a.length) return Infinity;
    const s = [...a].sort((x, y) => x - y);
    return s[s.length >> 1];
  };

  // CHAUSSÉES SÉPARÉES (18/12/2026, montée de Choulans) : deux sens uniques
  // contraires côte à côte = une seule voie rapide à deux chaussées. Chacune
  // garde 2 files (plus 12 à 18 m : elles se chevauchaient, le trottoir de
  // l'une couvrait le bitume de l'autre), pas de trottoir côté terre-plein
  // (buildOsmRoads y pose un terre-plein et une glissière de béton), pas de
  // stationnement (parked.js), pas de piétons (passersby.js)
  const dual = markDualCarriageways(roads, cast);

  let fitted = 0;
  for (const road of roads) {
    const p = road.p, nseg = (p.length >> 1) - 1;
    if (nseg < 1) continue;
    let half0 = roadWidthOf(road.w) / 2;
    // LARGEUR RÉELLE quand OSM la donne (fetch-osm.mjs) : largeur de chaussée
    // `wd` (mètres réels), sinon nombre de voies `ln` × largeur de voie + files
    // de stationnement connues (`pk`) ou probables. Bornée autour de la classe
    // (une étiquette fausse ne fait pas une autoroute d'une ruelle).
    const real = MAP.k > 1 && (road.wd || road.ln);
    if (real) {
      let want;
      if (road.wd) want = road.wd / 2;
      else {
        const lw = road.w >= 8 ? 3.3 : road.w >= 7 ? 3.2 : 3.0;
        const np = road.pk != null ? ((road.pk & 1) + ((road.pk >> 1) & 1))
          : road.m || road.o || road.w >= 8 ? 0 : road.ln <= 2 ? 1 : 0;
        want = (road.ln * lw + np * 2.2 + (2 - np) * 0.4) / 2;
      }
      half0 = Math.max(2.4, Math.min(want, half0 * 1.8, 16));
    }
    if (road.dual) {
      // 2 files de 3,4 m (classe 8) ou 3 m, jamais au-delà de la moitié de
      // l'écart avec l'autre chaussée (moins le terre-plein)
      const gaps = [];
      for (let i = 0; i < nseg; i++) if (road.dv[i]) gaps.push(Math.abs(road.dv[i]) / 2 - 0.5);
      gaps.sort((a, b) => a - b);
      const g = gaps.length ? gaps[Math.floor(gaps.length * 0.1)] : Infinity;
      // (nombre de voies OSM connu : sa largeur, sinon 2 files)
      half0 = real ? Math.max(2.4, Math.min(half0, g)) : Math.max(2.8, Math.min(half0, road.w >= 8 ? 3.4 : 3.0, g));
    }
    const L = [], R = [], LM = [], RM = [];
    const allL = [], allR = [];
    for (let i = 0; i < nseg; i++) {
      const x1 = p[i * 2], z1 = p[i * 2 + 1], x2 = p[i * 2 + 2], z2 = p[i * 2 + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const sl = [], sr = [];
      if (len > 2) {
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const nx = -uz, nz = ux; // gauche (même normale que buildOsmRoads)
        // échantillons au cœur du tronçon (pas dans les carrefours)
        const k = Math.min(5, Math.max(1, Math.floor(len / 8)));
        for (let j = 0; j < k; j++) {
          const t = len * (0.2 + (0.6 * (j + 0.5)) / k);
          const x = x1 + ux * t, z = z1 + uz * t;
          const dl = cast(x, z, nx, nz), dr = cast(x, z, -nx, -nz);
          // axe collé à un mur (passage sous immeuble, erreur OSM) : ignoré
          if (dl < 0.8 || dr < 0.8) continue;
          sl.push(dl); sr.push(dr);
        }
      }
      L.push(median(sl)); R.push(median(sr));
      // façade la plus en retrait du tronçon, bouts compris (pavés de mur à
      // mur, plus bas) : rues de moins de 5,5 m seulement
      let fl = -Infinity, fr = -Infinity;
      if (road.w < 5.5 && len > 2) {
        const ux = (x2 - x1) / len, uz = (z2 - z1) / len;
        const n = Math.min(12, Math.max(2, Math.ceil(len / 3)));
        for (let j = 0; j < n; j++) {
          const t = len * (0.04 + (0.92 * (j + 0.5)) / n);
          const x = x1 + ux * t, z = z1 + uz * t;
          const dl = cast(x, z, -uz, ux), dr = cast(x, z, uz, -ux);
          if (dl < 0.8 || dr < 0.8) continue;
          // (une rue transversale ou une place au bout ne compte pas)
          if (dl - half0 <= 3.5 * K) fl = Math.max(fl, dl);
          if (dr - half0 <= 3.5 * K) fr = Math.max(fr, dr);
        }
      }
      LM.push(fl > 0 ? fl : Infinity); RM.push(fr > 0 ? fr : Infinity);
      allL.push(...sl.filter(Number.isFinite)); allR.push(...sr.filter(Number.isFinite));
    }
    const both = [];
    for (let i = 0; i < nseg; i++) if (Number.isFinite(L[i]) && Number.isFinite(R[i])) both.push(Math.min(L[i], R[i]));
    // Chaussée : une largeur par rue (bordures continues)
    let half = half0;
    if (road.w >= 5.5 && both.length && !road.dual) {
      const tight = [...both].sort((a, b) => a - b)[Math.floor(both.length * 0.25)];
      if (tight < half0 + 0.9) half = Math.max(2.0, tight - 0.9); // mord sur les murs → resserrée
      // grand axe élargi vers les façades — pas quand OSM donne la largeur
      else if (road.w >= 7 && !real) half = Math.min(half0 * 1.5, Math.max(half0, tight - 3.5 * K));
    }
    // Trottoirs (ou pavés de mur à mur) par tronçon et par côté
    const pave = road.w < 5.5;
    const dflt = pave ? 1.0 : SIDEWALK;
    // Façade proche : on comble jusqu'au mur. Façade en retrait (jardin,
    // cour, parvis) : trottoir normal, le sol du lieu reste visible.
    const fill = (d) => {
      if (!Number.isFinite(d)) return dflt;
      const room = d - half;
      if (pave) return room <= 3.5 * K ? Math.max(0.2, room) : dflt;
      // chaussée à sa largeur réelle (OSM) : les grands trottoirs plantés des
      // cours et avenues vont jusqu'aux façades (avant, la chaussée élargie
      // vers les murs les mangeait)
      return room <= (real ? 7.5 : 4.5) * K ? Math.max(0.6, room) : dflt;
    };
    if (opts.debug) road._d = L.map((d, i) => [d, R[i]]); // distances aux façades (tests)
    road.rw = half * 2;
    // Rues pavées (vieille ville) : jusqu'à la façade la PLUS en retrait du
    // tronçon (15/12/2026) — avec la médiane, un élargissement (devant une
    // boutique rue Saint-Jean, derrière le Palais de Justice) restait en
    // terre nue entre les pavés et le mur. Ce qui dépasse passe sous les
    // immeubles voisins, invisible.
    const fillPave = (d, dm) => (Number.isFinite(dm) && dm - half <= 3.5 * K ? Math.max(0.2, dm - half) : fill(d));
    road.sw = pave ? L.map((d, i) => [fillPave(d, LM[i]), fillPave(R[i], RM[i])]) : L.map((d, i) => [fill(d), fill(R[i])]);
    // côté terre-plein : pas de trottoir (dv > 0 = l'autre chaussée à gauche)
    if (road.dv) for (let i = 0; i < nseg; i++) if (road.dv[i]) road.sw[i][road.dv[i] > 0 ? 0 : 1] = 0;
    road.fd = L.map((d, i) => [d, R[i]]); // distance brute aux façades (Infinity = aucune) : lanternes.js
    if (half !== half0 || road.sw.some(([a, b]) => a !== dflt || b !== dflt)) fitted++;
  }
  return { roads: fitted, chaussees: dual };
}

// Tronçon par tronçon : l'autre chaussée la plus proche (sens unique de sens
// contraire, à peu près parallèle, à 3–28 m d'axe à axe, sans façade entre
// les deux). road.dv[i] = distance signée (> 0 : à gauche), road.dp[i] =
// indice de la rue d'en face (−1 : aucune). road.dual si au moins 35 % de
// la longueur en a une. Rues de classe ≥ 7, hors tunnels et rampes.
export function markDualCarriageways(roads, cast = null) {
  const G = 32, grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  const ok = (r) => r.o && r.w >= 7 && !r.t && !r.ps;
  roads.forEach((r, ri) => {
    if (!ok(r)) return;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const cx0 = Math.floor((Math.min(p[i], p[i + 2]) - 28) / G), cx1 = Math.floor((Math.max(p[i], p[i + 2]) + 28) / G);
      const cz0 = Math.floor((Math.min(p[i + 1], p[i + 3]) - 28) / G), cz1 = Math.floor((Math.max(p[i + 1], p[i + 3]) + 28) / G);
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
        const k = key(cx, cz);
        let l = grid.get(k);
        if (!l) grid.set(k, (l = []));
        l.push(ri, i);
      }
    }
  });
  let n = 0;
  roads.forEach((r, ri) => {
    if (!ok(r)) return;
    const p = r.p, nseg = (p.length >> 1) - 1;
    if (nseg < 1) return;
    const dv = new Float32Array(nseg), dp = new Int32Array(nseg).fill(-1);
    // sens de circulation : o = -1 → à rebours du tracé
    const sA = r.o < 0 ? -1 : 1;
    let lenAll = 0, lenDual = 0;
    for (let s = 0; s < nseg; s++) {
      const x1 = p[s * 2], z1 = p[s * 2 + 1], x2 = p[s * 2 + 2], z2 = p[s * 2 + 3];
      const len = Math.hypot(x2 - x1, z2 - z1);
      lenAll += len;
      if (len < 1) continue;
      const ux = (x2 - x1) / len, uz = (z2 - z1) / len, mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      let best = 28, bd = 0, bri = -1;
      const l = grid.get(key(Math.floor(mx / G), Math.floor(mz / G))) ?? [];
      for (let q = 0; q < l.length; q += 2) {
        const rj = l[q], j = l[q + 1];
        if (rj === ri) continue;
        const b = roads[rj], bp = b.p;
        const ax = bp[j], az = bp[j + 1], ex = bp[j + 2] - ax, ez = bp[j + 3] - az;
        const bl = Math.hypot(ex, ez);
        if (bl < 1) continue;
        const sB = b.o < 0 ? -1 : 1;
        // sens contraires et presque parallèles
        if (((ux * ex + uz * ez) / bl) * sA * sB > -0.8) continue;
        const t = ((mx - ax) * ex + (mz - az) * ez) / (bl * bl);
        if (t < -0.05 || t > 1.05) continue;
        const px = ax + ex * t, pz = az + ez * t;
        const d = Math.hypot(px - mx, pz - mz);
        if (d < 3 || d >= best) continue;
        // côté : produit vectoriel avec la normale gauche (-uz, ux)
        const side = (px - mx) * -uz + (pz - mz) * ux > 0 ? 1 : -1;
        // une façade entre les deux : deux rues distinctes
        if (cast && cast(mx, mz, (px - mx) / d, (pz - mz) / d) < d) continue;
        best = d; bd = d * side; bri = rj;
      }
      if (bri >= 0) { dv[s] = bd; dp[s] = bri; lenDual += len; }
    }
    if (lenDual > 0) { r.dv = dv; r.dp = dp; }
    if (lenAll > 0 && lenDual / lenAll >= 0.35) { r.dual = true; n++; }
  });
  return n;
}
