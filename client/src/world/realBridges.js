import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildStoneBridge } from './bridge.js';
import { WATER_Y, BED_Y } from './city.js';
import { edgeDist, insidePoly } from './passerelles.js';
import { MAP, roadWidthOf } from './mapScale.js';

// LES VRAIS PONTS (ville OSM). Les rues OSM qui franchissent la Saône et le
// Rhône n'étaient que des rubans d'asphalte posés sur l'eau (on passait au
// travers), et des ponts de pierre génériques étaient semés à intervalles
// fixes, sans rapport avec les vrais. Ici chaque franchissement réel devient
// un pont de pierre à SA place, dans SON axe, de la largeur de sa chaussée,
// en dos d'âne :
//   - source : data.bridges (tools/fetch-osm.mjs : ways taguées bridge=*,
//     avec nom, structure, pont routier ou passerelle) ; à défaut (ancien
//     JSON), les tronçons de rue dont le milieu tombe dans l'eau ;
//   - le tablier est praticable : ctx.terrainHeight y renvoie la chaussée
//     cintrée (comme les gradins du théâtre), garde-corps en colliders ;
//   - le ruban de rue OSM n'est plus dessiné sur l'eau (ctx.onBridge), le
//     pont a sa propre chaussée ;
//   - les passerelles piétonnes partent vers world/passerelles.js.

const OVER = 6;          // le pont mord sur chaque quai
const MIN_WATER = 10;    // franchissement minimal (m)
const MAXLEN = 320;      // longueur maxi d'un tronçon (× MAP.k)

function key(n) {
  return String(n ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Tronçons d'une polyligne au-dessus de l'eau → franchissements candidats
function spansOf(p, w, meta, mask, polys) {
  const out = [];
  let i0 = -1;
  const n = p.length / 2;
  const flush = (i1) => {
    if (i0 < 0) return;
    const ax0 = p[i0 * 2], az0 = p[i0 * 2 + 1], bx = p[i1 * 2], bz = p[i1 * 2 + 1];
    i0 = -1;
    const len = Math.hypot(bx - ax0, bz - az0);
    if (len < MIN_WATER || len > MAXLEN * MAP.k) return;
    const ax = (bx - ax0) / len, az = (bz - az0) / len;
    // milieu de l'eau le long de l'axe : bords exacts sur les polygones
    const mx = (ax0 + bx) / 2, mz = (az0 + bz) / 2;
    if (!polys.some((r) => insidePoly(r, mx, mz))) return;
    let e1 = edgeDist(polys, mx, mz, ax, az), e2 = edgeDist(polys, mx, mz, -ax, -az);
    if (!Number.isFinite(e1) || !Number.isFinite(e2)) return;
    // way taguée pont, eau plus longue que le tronçon relevé (rive en biais, bretelle qui
    // quitte le pont) : on garde le tronçon, fitToWater le prolonge jusqu'au quai
    if (meta.souple) { e1 = Math.min(e1, len / 2 + 6); e2 = Math.min(e2, len / 2 + 6); }
    const water = e1 + e2;
    // une rue de quai qui longe le fleuve n'est pas un pont : le
    // franchissement doit tenir dans le tronçon
    if (water < MIN_WATER || water > len + 12 * MAP.k) return;
    // Rue NON taguée pont qui court DANS la longueur d'un bassin étroit (la
    // darse de la Confluence, 12/12/2026 : tablier de 210 m posé en long sur
    // l'eau) : un vrai franchissement a de l'eau loin de part et d'autre de
    // l'axe, ici on retrouve la rive à ~20 m. Mesure en travers au milieu.
    if (meta.untagged) {
      const p1 = edgeDist(polys, mx, mz, -az, ax), p2 = edgeDist(polys, mx, mz, az, -ax);
      const across = (Number.isFinite(p1) ? p1 : 1e9) + (Number.isFinite(p2) ? p2 : 1e9);
      if (across < water * 0.5) return;
    }
    out.push({
      cx: mx + (ax * (e1 - e2)) / 2, cz: mz + (az * (e1 - e2)) / 2,
      ax, az, half: water / 2, w, ...meta,
    });
  };
  for (let i = 0; i + 1 < n; i++) {
    const x = (p[i * 2] + p[i * 2 + 2]) / 2, z = (p[i * 2 + 1] + p[i * 2 + 3]) / 2;
    if (mask.isWater(x, z)) { if (i0 < 0) i0 = i; }
    else flush(i);
  }
  flush(n - 1);
  return out;
}

// Chaussées doubles (deux ways à sens unique sur un même pont) : on fusionne
// les franchissements parallèles et voisins en un seul pont plus large
function merge(spans) {
  const out = [];
  for (const s of spans) {
    // une voie piétonne marquée pont ET franchie par une passerelle : la
    // passerelle l'emporte (même endroit, même axe)
    const foot = out.find((t) => t.kind === 'foot' && s.kind === 'road' && s.w <= 4.5 &&
      Math.abs(t.ax * s.ax + t.az * s.az) > 0.94 && Math.hypot(t.cx - s.cx, t.cz - s.cz) < 12 * MAP.k);
    if (foot) continue;
    // (23/12/2026) deux ponts VOISINS de noms différents ne font pas un seul
    // pont : Kitchener-Marchand (33 m au nord de l'autoroute) était avalé par
    // celle-ci, sa rue finissait dans la Saône et La Choulans partait de l'eau
    const ecart = (t) => Math.abs(-(s.cx - t.cx) * t.az + (s.cz - t.cz) * t.ax);
    const o = out.find((t) => t.kind === s.kind &&
      Math.abs(t.ax * s.ax + t.az * s.az) > 0.94 &&
      Math.hypot(t.cx - s.cx, t.cz - s.cz) < 18 * MAP.k &&
      (key(t.n) === key(s.n) || ecart(t) < (t.wide ?? 2) + roadWidthOf(s.w) / 2 + 3));
    if (!o) { out.push({ ...s, wide: roadWidthOf(s.w) / 2 }); continue; }
    const d = Math.abs(-(s.cx - o.cx) * o.az + (s.cz - o.cz) * o.ax); // écart en travers
    o.wide = Math.max(o.wide, d / 2 + roadWidthOf(Math.max(o.w, s.w)) / 2);
    o.cx = (o.cx + s.cx) / 2; o.cz = (o.cz + s.cz) / 2;
    o.half = Math.max(o.half, s.half);
    o.n = o.n ?? s.n; o.s = o.s ?? s.s;
  }
  return out;
}

// OSM coupe souvent un pont en plusieurs ways (une par travée, ou à chaque
// changement de tag) : prises une à une, aucune ne couvre tout le
// franchissement et le pont routier disparaissait — seuls restaient ses
// trottoirs, bâtis en passerelles à escaliers (Kitchener-Marchand). On
// raboute donc les ways de même nature et même nom qui se touchent par un
// bout et se prolongent (< 45° de cassure).
function chainWays(ways) {
  const used = new Set();
  const endKey = (x, z) => Math.round(x) + ',' + Math.round(z);
  const ends = new Map();
  const ptsOf = (w) => w.p;
  ways.forEach((w, i) => {
    const p = ptsOf(w), n = p.length;
    for (const [x, z] of [[p[0], p[1]], [p[n - 2], p[n - 1]]]) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const k = endKey(x + dx, z + dz);
        let l = ends.get(k);
        if (!l) ends.set(k, (l = []));
        l.push(i);
      }
    }
  });
  const same = (a, b) => a.kind === b.kind && key(a.n) === key(b.n);
  const dirAt = (p, atEnd) => {
    const n = p.length;
    const [ax, az, bx, bz] = atEnd ? [p[n - 4], p[n - 3], p[n - 2], p[n - 1]] : [p[2], p[3], p[0], p[1]];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return [(bx - ax) / l, (bz - az) / l]; // vers l'extérieur
  };
  const out = [];
  ways.forEach((w0, i0) => {
    if (used.has(i0)) return;
    used.add(i0);
    let p = w0.p.slice();
    for (let pass = 0; pass < 2; pass++) {
      // pass 0 : on prolonge par la fin ; pass 1 : par le début
      for (let guard = 0; guard < 12; guard++) {
        const n = p.length;
        const [ex, ez] = pass === 0 ? [p[n - 2], p[n - 1]] : [p[0], p[1]];
        const [dx, dz] = dirAt(p, pass === 0);
        const cand = (ends.get(endKey(ex, ez)) ?? []).find((j) => {
          if (used.has(j) || !same(w0, ways[j])) return false;
          const q = ways[j].p, m = q.length;
          const startHit = Math.hypot(q[0] - ex, q[1] - ez) < 1.5;
          const endHit = Math.hypot(q[m - 2] - ex, q[m - 1] - ez) < 1.5;
          if (!startHit && !endHit) return false;
          // la way suivante doit repartir dans le prolongement
          const [qx, qz] = startHit ? dirAt(q, false) : dirAt(q, true);
          return -(qx * dx + qz * dz) > 0.7;
        });
        if (cand == null) break;
        used.add(cand);
        let q = ways[cand].p.slice();
        const m = q.length;
        const startHit = Math.hypot(q[0] - ex, q[1] - ez) < 1.5;
        if (pass === 0) {
          if (!startHit) q = reversePts(q);
          p = p.concat(q.slice(2));
        } else {
          if (startHit) q = reversePts(q);
          p = q.slice(0, m - 2).concat(p);
        }
      }
    }
    out.push({ ...w0, p });
  });
  return out;
}
function reversePts(p) {
  const r = [];
  for (let i = p.length - 2; i >= 0; i -= 2) r.push(p[i], p[i + 1]);
  return r;
}

// Tracé redécoupé tous les `pas` m : les tronçons OSM font jusqu'à 120 m, et l'eau n'est testée qu'en leur milieu
function redecoupe(p, pas = 5) {
  const r = [p[0], p[1]];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const k = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / pas));
    for (let j = 1; j <= k; j++) r.push(p[i] + ((p[i + 2] - p[i]) * j) / k, p[i + 1] + ((p[i + 3] - p[i + 1]) * j) / k);
  }
  return r;
}

export function collectBridgeSpans(ctx, data) {
  const mask = ctx.waterMask, polys = data.waterPolys;
  if (!mask || !polys?.length) return [];
  const spans = [];
  // Ways taguées bridge d'abord (noms, structure, passerelles), puis les
  // rues qui franchissent l'eau : rattrape un pont mal tagué, et c'est la
  // seule source des anciens JSON. merge() dédoublonne (le premier garde
  // son nom).
  // (24/12/2026, Polo passé au travers d'un pont) une chaussée sur deux du pont Churchill et de
  // l'autoroute à la Mulatière était écartée à un mètre près : aucun tablier dessous, on tombait
  // dans le fleuve. Un pont routier sans franchissement relevé est repris en détail.
  const repris = [];
  for (const b of chainWays(data.bridges ?? [])) {
    const meta = { kind: b.kind, n: b.n, s: b.s }, S = spansOf(b.p, b.w, meta, mask, polys);
    spans.push(...S);
    if (!S.length && b.kind === 'road') repris.push([b, spansOf(redecoupe(b.p), b.w, { ...meta, souple: true }, mask, polys)]);
  }
  for (const r of data.roads) spans.push(...spansOf(r.p, r.w, { kind: 'road', untagged: true }, mask, polys));
  // le détail ne sert que si une bonne part de la chaussée resterait sans tablier : un pont à deux
  // chaussées proches en a déjà un pour les deux
  const couvert = merge(spans), manque = (w) => {
    let n = 0, vide = 0;
    const p = redecoupe(w.p);
    for (let i = 0; i < p.length; i += 2) {
      if (!mask.isWater(p[i], p[i + 1])) continue;
      n++;
      if (!couvert.some((s) => s.kind === 'road' && Math.abs((p[i] - s.cx) * s.ax + (p[i + 1] - s.cz) * s.az) <= s.half + 30 &&
        Math.abs(-(p[i] - s.cx) * s.az + (p[i + 1] - s.cz) * s.ax) <= Math.max(4.75 * MAP.road, s.wide + 1.6 * MAP.k) - 1)) vide++;
    }
    return n && vide / n > 0.3;
  };
  for (const [w, S] of repris) if (manque(w)) spans.push(...S);
  const merged = merge(spans);
  // Trottoirs d'un pont routier tracés à part dans OSM (footway bridge=yes
  // nommée « Pont Wilson ») : ce ne sont pas des passerelles
  const roadSpans = merged.filter((s) => s.kind === 'road');
  return merged.filter((s) => s.kind !== 'foot' || !roadSpans.some((r) =>
    Math.abs(r.ax * s.ax + r.az * s.az) > 0.9 &&
    Math.abs(-(s.cx - r.cx) * r.az + (s.cz - r.cz) * r.ax) < r.wide + 8 * MAP.k &&
    Math.abs((s.cx - r.cx) * r.ax + (s.cz - r.cz) * r.az) < r.half + 10 * MAP.k));
}

// Ponts routiers : pierre en dos d'âne + chaussée praticable
export function buildRealBridges(ctx, spans) {
  const roads = spans.filter((s) => s.kind === 'road');
  const local = (d, x, z) => {
    const dx = x - d.cx, dz = z - d.cz;
    return [dx * d.ax + dz * d.az, -dx * d.az + dz * d.ax];
  };
  // emprises des passerelles (bâties par world/passerelles.js)
  const feet = spans.filter((s) => s.kind === 'foot').map((s) => ({ ...s, L2: s.half + 3, halfW: 2 }));
  if (!roads.length) {
    if (feet.length) ctx.onBridge = (x, z) => ctx.waterMask.isWater(x, z) && feet.some((d) => {
      const [u, v] = local(d, x, z);
      return Math.abs(u) <= d.L2 && Math.abs(v) <= d.halfW + 2;
    });
    return;
  }
  const natural = ctx.terrainHeight;
  const ground = (x, z) => Math.max(0, natural(x, z));
  const decks = [];
  ctx.bridgeLamps = ctx.bridgeLamps ?? [];
  ctx.bridgeMarks = [];
  const seen = new Set();
  for (const s of roads) {
    fitToWater(ctx.waterMask, s);
    const halfW = Math.max(4.75 * MAP.road, s.wide + 1.6 * MAP.k); // chaussée + trottoirs
    enjamber(natural, s, halfW);
    const L2 = s.half + OVER;
    const hump = Math.min(1.6, Math.max(0.6, 0.4 + s.half * 0.024));
    const base = Math.max(ground(s.cx - s.ax * L2, s.cz - s.az * L2), ground(s.cx + s.ax * L2, s.cz + s.az * L2)) + 0.04;
    const top = base;
    ctx.bridgeLamps.push(...buildStoneBridge(ctx, {
      cx0: s.cx, cz0: s.cz, yaw: Math.atan2(-s.az, s.ax), len: L2 * 2, over: OVER,
      deckY: top - 0.2, bedY: BED_Y, waterY: WATER_Y, halfW, hump,
    }));
    const deck = { ...s, L2, halfW, hump, top };
    decks.push(deck);
  }
  // Garde-corps (1,1 m) en tronçons de 4 m de part et d'autre — sauf là où
  // ils couperaient la chaussée d'un AUTRE tablier (ponts qui se croisent ou
  // se chevauchent : la voiture butait sur un mur invisible au milieu du
  // pont de l'Université)
  const onOtherDeck = (self, x, z) => decks.some((d) => {
    if (d === self) return false;
    const [u, v] = local(d, x, z);
    return Math.abs(u) <= d.L2 && Math.abs(v) <= d.halfW - 0.4;
  });
  for (const deck of decks) {
    const s = deck, { L2, halfW, top } = deck;
    for (let u = -L2; u < L2; u += 4) {
      const u1 = Math.min(L2, u + 4);
      const y = top + Math.max(deckHump(deck, u), deckHump(deck, u1));
      for (const sv of [-1, 1]) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [uu, vv] of [[u, sv * (halfW - 0.3)], [u1, sv * (halfW - 0.3)], [u, sv * halfW], [u1, sv * halfW]]) {
          const x = s.cx + s.ax * uu - s.az * vv, z = s.cz + s.az * uu + s.ax * vv;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }
        const mx = (minX + maxX) / 2, mz = (minZ + maxZ) / 2;
        if (onOtherDeck(deck, mx, mz)) continue;
        const vm = sv * (halfW - 0.15);
        ctx.colliders.push({ minX, maxX, minZ, maxZ, minY: y - 0.5, maxY: y + 1.1,
          // tracé réel du parapet (ponts en biais : la boîte droite mordait sur la chaussée)
          seg: [s.cx + s.ax * u - s.az * vm, s.cz + s.az * u + s.ax * vm, s.cx + s.ax * u1 - s.az * vm, s.cz + s.az * u1 + s.ax * vm] });
      }
    }
    const k = key(s.n);
    if (s.n && !seen.has(k)) {
      seen.add(k);
      ctx.pois?.push({ id: 'pont-' + k.replace(/\W+/g, '-'), nom: s.n, emoji: '🌉', x: s.cx, z: s.cz });
    }
  }
  // Le tablier est le sol : on marche (et roule) sur la chaussée cintrée
  // (15/12/2026) rejet par le cercle englobant et calcul sans tableau :
  // appelé des millions de fois au chargement
  for (const d of decks) d.R2 = d.L2 * d.L2 + d.halfW * d.halfW;
  // (17/12/2026, chargement) grille de 64 m : seuls les tabliers dont le
  // cercle touche la case sont testés, dans le même ordre — même hauteur
  const DG = 64, dgrid = new Map();
  decks.forEach((d, i) => {
    const R = Math.sqrt(d.R2);
    for (let gx = Math.floor((d.cx - R) / DG); gx <= Math.floor((d.cx + R) / DG); gx++)
      for (let gz = Math.floor((d.cz - R) / DG); gz <= Math.floor((d.cz + R) / DG); gz++) {
        const k = gx * 65536 + gz;
        (dgrid.get(k) ?? dgrid.set(k, []).get(k)).push(i);
      }
  });
  ctx.terrainHeight = (x, z) => {
    const cell = dgrid.get(Math.floor(x / DG) * 65536 + Math.floor(z / DG));
    if (!cell) return natural(x, z);
    for (let c = 0; c < cell.length; c++) {
      const d = decks[cell[c]], dx = x - d.cx, dz = z - d.cz;
      if (dx * dx + dz * dz > d.R2) continue;
      const u = dx * d.ax + dz * d.az, v = -dx * d.az + dz * d.ax;
      if (Math.abs(u) <= d.L2 && Math.abs(v) <= d.halfW) return d.top + deckHump(d, u);
    }
    return natural(x, z);
  };
  // Les rubans de rue OSM ne sont plus tracés sur l'eau d'un pont, ni sur un creux qu'il enjambe
  ctx.onBridge = (x, z) => {
    const eau = ctx.waterMask.isWater(x, z);
    if (!eau && !dgrid.has(Math.floor(x / DG) * 65536 + Math.floor(z / DG))) return false;
    if (!eau && natural(x, z) > -0.3) return false;
    return (eau ? [...decks, ...feet] : decks).some((d) => {
      const [u, v] = local(d, x, z);
      return Math.abs(u) <= d.L2 + 1 && Math.abs(v) <= d.halfW + 2;
    });
  };
  // sous les pieds : un tablier routier (ni arbre, ni lampadaire de quai, ni banc, ni buvette)
  ctx.surTablier = (x, z, m = 0.5) => decks.some((d) => {
    const dx = x - d.cx, dz = z - d.cz;
    return Math.abs(dx * d.ax + dz * d.az) <= d.L2 + m && Math.abs(-dx * d.az + dz * d.ax) <= d.halfW + m;
  });
  ctx.realBridges = decks;
  // marquage au sol de tous les tabliers : UN maillage
  if (ctx.bridgeMarks.length) {
    const mat = new THREE.MeshLambertMaterial({
      color: 0xdcdcd2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(mergeGeometries(ctx.bridgeMarks), mat);
    m.name = 'marquage-ponts';
    m.receiveShadow = true;
    m.userData.noShadow = true;
    ctx.scene.add(m);
  }
  ctx.bridgeMarks = null;
}

// Le franchissement mesuré sur les polygones d'eau peut s'arrêter sur une
// arête intérieure (polygones qui se chevauchent, îlot) : le tablier finissait
// alors au-dessus de l'eau, 10 m avant le quai (Kitchener-Marchand, rive
// droite). On recale chaque bout sur le MASQUE d'eau (celui du sol et du
// parapet) : on avance tant qu'il y a de l'eau, 25 m de plus au maximum.
function fitToWater(mask, s) {
  const reach = (sign) => {
    let u = 0, lastWater = 0;
    for (; u <= s.half + 25 * MAP.k; u += 1) {
      if (mask.isWater(s.cx + s.ax * sign * u, s.cz + s.az * sign * u)) lastWater = u;
      else if (u - lastWater > 6 && u > s.half - 4) break;
    }
    return Math.max(lastWater + 1, s.half);
  };
  const up = reach(1), un = reach(-1);
  const shift = (up - un) / 2;
  s.cx += s.ax * shift; s.cz += s.az * shift;
  s.half = (up + un) / 2;
}

// CREUX DERRIÈRE LE QUAI (24/12/2026) : rive gauche, le pont de la Guillotière passe aussi
// au-dessus du bassin des berges du Rhône, un plan d'eau à part, derrière la promenade basse.
// Le tablier s'arrêtait au fleuve, la chaussée continuait dessinée sur un trou de 2,60 m.
// Chaque bout avance tant que le sol est en creux sous lui, 45 m au plus.
function enjamber(sol, s, halfW) {
  const bout = (sign) => {
    let fin = s.half + OVER;
    for (let u = fin; u <= s.half + OVER + 45; u += 1) {
      let bas = 0;
      for (const v of [-0.7, -0.35, 0, 0.35, 0.7]) bas = Math.min(bas, sol(s.cx + s.ax * sign * u - s.az * halfW * v, s.cz + s.az * sign * u + s.ax * halfW * v));
      if (bas < -0.12) fin = u; else if (u - fin > 5) break;
    }
    return fin - OVER > s.half ? fin - OVER + 2 : s.half;
  };
  const up = bout(1), un = bout(-1), shift = (up - un) / 2;
  s.cx += s.ax * shift; s.cz += s.az * shift;
  s.half = (up + un) / 2;
}

function deckHump(d, u) {
  return d.hump * Math.max(0, 1 - (u / d.L2) ** 2);
}
