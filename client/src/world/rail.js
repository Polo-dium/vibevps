import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';
import { arc, chainTracks, railProfile, wireMaterial } from './tram.js';
import { trenchWeights, buildTranchees, DEPTH } from './tranchees.js';

// CHEMIN DE FER (11/12/2026, « poursuivre l'amélioration de la carte ») :
// les VRAIES voies ferrées d'OSM (data.rails : Perrache, Part-Dieu, la ligne
// de Saint-Clair, les faisceaux de garage) — sans elles, leurs emprises
// sortaient en longues bandes de béton vides au milieu de la ville.
//   - ballast et traverses (UNE texture canvas), deux rails, passages à
//     niveau en béton là où la voie coupe une rue, tablier au-dessus de l'eau ;
//   - caténaire sur les voies électrifiées : mâts à console tous les ~55 m
//     (InstancedMesh, portée d'affichage), fil de contact + porteur ;
//   - quais de gare (data.platforms) ;
//   - TER qui circulent sur les grandes lignes et marquent l'arrêt aux quais,
//     horaire calé sur Date.now() : le même train au même endroit chez tous.
// 4 draw calls pour tous les trains.
const V = 17;      // m/s en ligne dans la ville (~60 km/h)
const ACC = 0.7;   // m/s²
const DWELL = 45;  // s à quai
const MOD = 25;    // longueur d'une voiture (m)
const NMOD = 3;

function ballastTexture() {
  const W = 64, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  // ballast : gravier gris-brun moucheté
  g.fillStyle = '#6c665d';
  g.fillRect(0, 0, W, H);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const v = 70 + rnd() * 80;
    g.fillStyle = `rgb(${v + 8},${v + 4},${v - 4})`;
    g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
  // 4 traverses béton par motif (0,6 m), sur la partie centrale (u 0,14 → 0,86)
  for (let k = 0; k < 4; k++) {
    const y = (k + 0.5) * (H / 4);
    g.fillStyle = '#8f8a82';
    g.fillRect(W * 0.14, y - 5, W * 0.72, 10);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(W * 0.14, y + 4, W * 0.72, 2);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Mur de remblai en pierre de taille (Perrache, Part-Dieu) : assises
// décalées, joints clairs, une arcature aveugle tous les 4 motifs
function stoneTexture() {
  const W = 128, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#cfc6b4';
  g.fillRect(0, 0, W, H);
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const rows = 8, rh = H / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0 : 16;
    for (let x = -off; x < W; x += 32) {
      const v = 175 + rnd() * 35;
      g.fillStyle = `rgb(${v},${v - 8},${v - 22})`;
      g.fillRect(x + 1, r * rh + 1, 30, rh - 2);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// TER (Régiolis aux couleurs régionales) : voiture de tête / voiture centrale
function trainGeometries() {
  const col = (g, hex) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const box = (arr, w, h, l, x, y, z, hex) => {
    const g = new THREE.BoxGeometry(w, h, l);
    g.translate(x, y, z);
    arr.push(hex == null ? (g.deleteAttribute('uv'), g) : col(g, hex));
  };
  const make = (cab) => {
    const b = [], w = [];
    const L = MOD - 0.4;
    box(b, 2.8, 0.55, L, 0, 0.75, 0, 0x2c2f33);   // châssis, bogies
    box(b, 2.95, 1.05, L, 0, 1.55, 0, 0xe9eae6);  // bas de caisse
    box(b, 2.97, 0.16, L, 0, 1.18, 0, 0x2b4a8c);  // bande bleue
    box(b, 2.95, 0.7, L, 0, 3.15, 0, 0xe9eae6);   // haut de caisse
    box(b, 2.6, 0.35, L - 0.6, 0, 3.66, 0, 0xb8bcc0); // toit et équipements
    box(w, 2.99, 1.0, L - 2.2, 0, 2.45, 0);       // bandeau vitré
    for (const dz of [-L * 0.3, L * 0.3]) box(w, 2.98, 2.0, 1.4, 0, 2.0, dz); // portes
    if (cab) {
      const zf = -L / 2;
      box(b, 2.7, 1.4, 1.6, 0, 1.6, zf - 0.7, 0xe9eae6);   // nez
      box(b, 2.71, 0.16, 1.62, 0, 1.18, zf - 0.7, 0xc4122f); // liseré rouge du nez
      const ws = new THREE.BoxGeometry(2.4, 1.3, 0.12);
      ws.rotateX(-0.55);
      ws.translate(0, 2.75, zf - 0.95);
      ws.deleteAttribute('uv');
      w.push(ws);
      box(b, 2.2, 0.6, 1.0, 0, 3.35, zf - 0.3, 0xe9eae6);
      box(b, 0.4, 0.16, 0.06, -0.9, 1.35, zf - 1.52, 0xfff6d8); // feux
      box(b, 0.4, 0.16, 0.06, 0.9, 1.35, zf - 1.52, 0xfff6d8);
    } else {
      // pantographe
      for (const a of [0.55, -0.55]) {
        const g = new THREE.BoxGeometry(0.07, 0.07, 1.7);
        g.rotateX(a);
        g.translate(0, 4.25, 0);
        b.push(col(g, 0x2a2c2e));
      }
      box(b, 1.7, 0.05, 0.3, 0, 4.7, 0, 0x2a2c2e);
    }
    return [mergeGeometries(b), mergeGeometries(w)];
  };
  return { cab: make(true), mid: make(false) };
}

export function buildRail(ctx, data, { onRoad = () => false, onWalk = onRoad } = {}) {
  const ways = (data.rails ?? []).filter((w) => !w.t && w.p?.length >= 4);
  if (!ways.length) return null;
  // sol NATUREL sous les ponts routiers au-dessus des voies (passagesSup.js :
  // ctx.solY très bas = « je suis dessous »)
  const th = (x, z) => {
    const s = ctx.solY;
    ctx.solY = -1e9;
    const h = ctx.terrainHeight?.(x, z) ?? 0;
    ctx.solY = s;
    return h;
  };
  const scene = ctx.scene;
  const wet = (x, z) => !!ctx.waterMask?.isWater(x, z) && !ctx.onBridge?.(x, z);

  // ------------------------------------------------ voies surélevées
  // Perrache, la Part-Dieu, la ligne de Saint-Clair… : les grandes lignes
  // traversent Lyon sur viaduc et remblai, les rues passent DESSOUS (voûtes
  // de Perrache). OSM marque `bridge` chaque franchissement : autour de ces
  // ponts la voie monte à RAIL_H, tenue à plat sur FLAT m (deux ponts à
  // moins de 2 × FLAT m l'un de l'autre restent reliés par le remblai) puis
  // redescend en rampe de ~2 % sur RAMP m. Champ de distance aux ponts
  // calculé une fois (transformée de distance en chanfrein, mailles de 10 m).
  const RAIL_H = 6.5, FLAT = 230, RAMP = 320;
  // POINTS BAS (16/12/2026, audit des voies) : là où OSM fait passer une
  // RUE sur un pont au-dessus des voies (passagesSup.js), la voie reste au
  // sol (on la remontait à 6,5 m si un pont ferroviaire était à moins de
  // 550 m : elle crevait le tablier routier). Rampe de LOW_RAMP m autour.
  const LOW_FLAT = 40, LOW_RAMP = 300;
  const fieldOf = (pts, R) => {
    if (!pts.length) return null;
    const CELL = 10;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    x0 -= R + CELL; z0 -= R + CELL; x1 += R + CELL; z1 += R + CELL;
    const W = Math.ceil((x1 - x0) / CELL) + 1, Hh = Math.ceil((z1 - z0) / CELL) + 1;
    const d = new Float32Array(W * Hh).fill(1e9);
    for (const [x, z] of pts) d[Math.round((z - z0) / CELL) * W + Math.round((x - x0) / CELL)] = 0;
    const D1 = CELL, D2 = CELL * Math.SQRT2;
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      let v = d[k];
      if (i > 0) v = Math.min(v, d[k - 1] + D1);
      if (j > 0) {
        v = Math.min(v, d[k - W] + D1);
        if (i > 0) v = Math.min(v, d[k - W - 1] + D2);
        if (i < W - 1) v = Math.min(v, d[k - W + 1] + D2);
      }
      d[k] = v;
    }
    for (let j = Hh - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) {
      const k = j * W + i;
      let v = d[k];
      if (i < W - 1) v = Math.min(v, d[k + 1] + D1);
      if (j < Hh - 1) {
        v = Math.min(v, d[k + W] + D1);
        if (i < W - 1) v = Math.min(v, d[k + W + 1] + D2);
        if (i > 0) v = Math.min(v, d[k + W - 1] + D2);
      }
      d[k] = v;
    }
    // distance interpolée (∞ hors de la grille)
    return (x, z) => {
      const fx = (x - x0) / CELL, fz = (z - z0) / CELL;
      if (fx < 0 || fz < 0 || fx >= W - 1 || fz >= Hh - 1) return Infinity;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * W + i;
      return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + W] * (1 - u) + d[k + W + 1] * u) * v;
    };
  };
  const elevAt = (() => {
    const pts = [];
    for (const w of ways) {
      if (!w.b) continue;
      for (let i = 0; i + 3 < w.p.length; i += 2) {
        const x1 = w.p[i], z1 = w.p[i + 1], x2 = w.p[i + 2], z2 = w.p[i + 3];
        const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 8));
        for (let k = 0; k <= n; k++) pts.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n]);
      }
    }
    const dB = fieldOf(pts, FLAT + RAMP);
    if (!dB) return () => 0;
    const dL = fieldOf(ctx.railPointsBas ?? [], LOW_FLAT + LOW_RAMP);
    const R = FLAT + RAMP;
    const sm = (t) => t * t * (3 - 2 * t);
    const f = (dd) => (dd <= FLAT ? 1 : dd >= R ? 0 : 1 - sm((dd - FLAT) / RAMP));
    const g = (dd) => (dd <= LOW_FLAT ? 0 : dd >= LOW_FLAT + LOW_RAMP ? 1 : sm((dd - LOW_FLAT) / LOW_RAMP));
    return (x, z) => RAIL_H * f(dB(x, z)) * (dL ? g(dL(x, z)) : 1);
  })();
  // Seuls les réseaux qui franchissent quelque chose montent (16/12/2026) :
  // le champ ci-dessus est spatial, et le petit train du parc de la Tête
  // d'Or, voisin d'une grande ligne sur pont, filait à 6,5 m sur un remblai
  // de pierre au milieu des pelouses. Voies reliées bout à bout ou en T (à
  // 3 m près) = un réseau ; un réseau sans aucun pont reste au sol.
  const upWay = (() => {
    const par = ways.map((_, i) => i);
    const find = (i) => (par[i] === i ? i : (par[i] = find(par[i])));
    const G = 6, vg = new Map();
    ways.forEach((w, wi) => {
      for (let i = 0; i + 1 < w.p.length; i += 2) {
        const k = Math.floor(w.p[i] / G) * 65536 + Math.floor(w.p[i + 1] / G);
        if (!vg.has(k)) vg.set(k, []);
        vg.get(k).push([w.p[i], w.p[i + 1], wi]);
      }
    });
    ways.forEach((w, wi) => {
      for (const i of [0, w.p.length - 2]) {
        const x = w.p[i], z = w.p[i + 1];
        for (let gx = Math.floor(x / G) - 1; gx <= Math.floor(x / G) + 1; gx++)
          for (let gz = Math.floor(z / G) - 1; gz <= Math.floor(z / G) + 1; gz++)
            for (const [px, pz, wj] of vg.get(gx * 65536 + gz) ?? [])
              if (wj !== wi && Math.hypot(px - x, pz - z) < 3) par[find(wi)] = find(wj);
      }
    });
    const ponts = new Set();
    ways.forEach((w, wi) => { if (w.b) ponts.add(find(wi)); });
    return ways.map((_, wi) => ponts.has(find(wi)));
  })();
  // TRANCHÉES (tranchees.js) : sous les rues-ponts restées au niveau du
  // quartier, la voie descend de DEPTH m ; poids le long du réseau ferré
  const TR = trenchWeights(ctx, ways);
  const trW = (x, z, ux, uz) => (TR ? TR.wAt(x, z, ux, uz) : 0);
  // élévation finale (négative en tranchée), sens de la voie si connu
  const elevOf = (up, x, z, ux, uz) => {
    const w = trW(x, z, ux, uz);
    return (1 - w) * (up ? elevAt(x, z) : 0) - w * DEPTH;
  };
  const elevW = (wi, x, z) => elevOf(upWay[wi], x, z);
  // même règle par position (trains, quais) : près d'une voie d'un réseau à pont
  const upGrid = new Set();
  ways.forEach((w, wi) => {
    if (!upWay[wi]) return;
    for (let i = 0; i + 3 < w.p.length; i += 2) {
      const x1 = w.p[i], z1 = w.p[i + 1], x2 = w.p[i + 2], z2 = w.p[i + 3];
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 6));
      for (let k = 0; k <= n; k++) upGrid.add(Math.floor((x1 + ((x2 - x1) * k) / n) / 12) * 65536 + Math.floor((z1 + ((z2 - z1) * k) / n) / 12));
    }
  });
  const upNear = (x, z) => {
    for (let gx = Math.floor(x / 12) - 1; gx <= Math.floor(x / 12) + 1; gx++)
      for (let gz = Math.floor(z / 12) - 1; gz <= Math.floor(z / 12) + 1; gz++) if (upGrid.has(gx * 65536 + gz)) return true;
    return false;
  };
  const thP = (x, z, ux, uz) => th(x, z) + elevOf(upNear(x, z), x, z, ux, uz);

  // ------------------------------------------------ ballast, rails, tablier
  const bal = [], balUv = [], balCol = [], rail = [], deck = [], via = [], viaCol = [], viaUv = [];
  // coins dans l'ordre de pushQuad ; uv en mètres (motif de 2,4 × 2,4 m)
  const pushUv = (uv) => viaUv.push(...uv[0], ...uv[2], ...uv[1], ...uv[0], ...uv[3], ...uv[2]);
  const stoneC = new THREE.Color(0xffffff), concreteC = new THREE.Color(0xa49d92);
  const GA = 1.435 / 2 + 0.035;
  const C = 8, tgrid = new Map();
  const white = [1, 1, 1], level = [1.25, 1.22, 1.15], shadeT = [0.6, 0.58, 0.56]; // passage à niveau : traverses noyées, béton clair
  // sens trigo vu du dessus (faces tournées vers le ciel)
  const pushQuad = (arr, p) => arr.push(...p[0], ...p[2], ...p[1], ...p[0], ...p[3], ...p[2]);
  const arcs = [];
  // REMBLAIS VOISINS (16/12/2026, Perrache) : deux voies surélevées
  // parallèles à 5 à 16 m l'une de l'autre laissaient entre leurs murs une
  // gorge de pierre de 6 m de fond — on y tombait. Pré-passe : profils de
  // toutes les voies et centres des tronçons en remblai, puis chaque côté
  // qui trouve une voisine comble la moitié de l'écart (dessus de gravier
  // à hauteur du couronnement, pas de mur dedans, murs de bout).
  const profs = ways.map((w, wi) => {
    const pts = [];
    for (let i = 0; i + 1 < w.p.length; i += 2) pts.push([w.p[i], w.p[i + 1]]);
    const a = arc(pts);
    if (a.L < 1) return null;
    const up = upWay[wi];
    return { a, prof: railProfile(a, (x, z, ux, uz) => th(x, z) + elevOf(up, x, z, ux, uz), wet) };
  });
  const RG = 8, remGrid = new Map();
  profs.forEach((P, wi) => {
    if (!P) return;
    const { a, prof } = P;
    const n = Math.ceil(a.L / 3);
    for (let k = 0; k < n; k++) {
      const d = ((k + 0.5) / n) * a.L, [x, z] = a.at(d);
      if (!prof.over(d) && elevW(wi, x, z) <= 0.5) continue;
      const key = Math.floor(x / RG) * 65536 + Math.floor(z / RG);
      if (!remGrid.has(key)) remGrid.set(key, []);
      remGrid.get(key).push(x, z, prof.y(d), wi);
    }
  });
  // distance à la voisine en remblai sur ce côté (0 = aucune)
  const voisine = (wi, x, z, nx, nz, y) => {
    for (let o = 5.4; o <= 16; o += 0.6) {
      const px = x + nx * o, pz = z + nz * o;
      const l = remGrid.get(Math.floor(px / RG) * 65536 + Math.floor(pz / RG));
      if (!l) continue;
      for (let i = 0; i < l.length; i += 4) {
        if (l[i + 3] === wi || Math.abs(l[i + 2] - y) > 1.2) continue;
        const dx = l[i] - x, dz = l[i + 1] - z, lat = dx * nx + dz * nz;
        if (lat > 4.8 && Math.abs(dx * nz - dz * nx) < 2.2 && Math.abs(lat - o) < 1.6) return lat;
      }
    }
    return 0;
  };
  const comble = { quads: 0 };
  for (let wi = 0; wi < ways.length; wi++) {
    const w = ways[wi];
    if (!profs[wi]) continue;
    const { a, prof } = profs[wi];
    arcs.push({ a, prof, e: !!w.e, y: !!w.y, wi });
    const n = Math.ceil(a.L / 3);
    const fillPrev = [0, 0]; // demi-écart comblé au tronçon précédent, par côté
    for (let k = 0; k < n; k++) {
      const d0 = (k / n) * a.L, d1 = ((k + 1) / n) * a.L;
      const [x0, z0] = a.at(d0), [x1, z1] = a.at(d1);
      const len = Math.hypot(x1 - x0, z1 - z0) || 1;
      const nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
      const y0 = prof.y(d0), y1 = prof.y(d1);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const key = Math.floor(mx / C) + ',' + Math.floor(mz / C);
      if (!tgrid.has(key)) tgrid.set(key, []);
      tgrid.get(key).push([mx, mz, wi]);
      const over = prof.over((d0 + d1) / 2);
      const eM = elevW(wi, mx, mz);
      const lvl = !over && Math.abs(eM) < 0.5 && onRoad(mx, mz) && !ctx.pontAuDessus?.(mx, mz);
      const hTop = lvl ? 0.1 : 0.3, hRail = hTop + 0.16;
      const P = (o, y, d, x, z) => [x + nx * o, y, z + nz * o];
      // plateforme : crête 3,4 m, talus jusqu'à 2,5 m de l'axe
      const v0 = d0 / 2.4, v1 = d1 / 2.4;
      const strips = lvl
        ? [[-1.7, 1.7, hTop, hTop, 0, 1]]
        : [[-2.5, -1.7, 0.03, hTop, 0, 0.1], [-1.7, 1.7, hTop, hTop, 0.06, 0.94], [1.7, 2.5, hTop, 0.03, 0.9, 1]];
      for (const [o0, o1, h0, h1, u0, u1] of strips) {
        pushQuad(bal, [P(o0, y0 + h0, d0, x0, z0), P(o0, y1 + h0, d1, x1, z1), P(o1, y1 + h1, d1, x1, z1), P(o1, y0 + h1, d0, x0, z0)]);
        balUv.push(u0, v0, u1, v1, u0, v1, u0, v0, u1, v0, u1, v1);
        // au fond d'une tranchée : moins de ciel, ballast dans l'ombre des murs
        const c = lvl ? level : eM < -2 ? shadeT : white;
        for (let q = 0; q < 6; q++) balCol.push(...c);
      }
      for (const sg of [-1, 1]) {
        const o = sg * GA;
        // champignon + âme côté extérieur
        pushQuad(rail, [P(o - 0.036, y0 + hRail, d0, x0, z0), P(o - 0.036, y1 + hRail, d1, x1, z1), P(o + 0.036, y1 + hRail, d1, x1, z1), P(o + 0.036, y0 + hRail, d0, x0, z0)]);
        const oo = o + sg * 0.036;
        pushQuad(rail, [P(oo, y0 + hTop, d0, x0, z0), P(oo, y1 + hTop, d1, x1, z1), P(oo, y1 + hRail, d1, x1, z1), P(oo, y0 + hRail, d0, x0, z0)]);
      }
      const fill = [0, 0];
      if (over || eM > 0.5) {
        // voies surélevées voisines : un seul ouvrage (remblai, viaduc, pont)
        const under = !over && (onRoad(mx, mz) || onRoad(x0, z0) || onRoad(x1, z1));
        for (const [si, sg] of [[0, -1], [1, 1]]) {
          const dv = voisine(wi, mx, mz, nx * sg, nz * sg, (y0 + y1) / 2);
          if (!dv) continue;
          fill[si] = dv / 2 + 0.05;
          const oa = sg * 2.6, ob = sg * fill[si];
          const [pa, pb] = sg > 0 ? [oa, ob] : [ob, oa];
          pushQuad(bal, [P(pa, y0 + 0.33, d0, x0, z0), P(pa, y1 + 0.33, d1, x1, z1), P(pb, y1 + 0.33, d1, x1, z1), P(pb, y0 + 0.33, d0, x0, z0)]);
          balUv.push(0, v0, 0.06, v1, 0, v1, 0, v0, 0.06, v0, 0.06, v1);
          for (let q = 0; q < 6; q++) balCol.push(0.82, 0.8, 0.76);
          if (over) {
            // pont à plusieurs voies : un seul tablier
            pushQuad(deck, [P(pb, y0 - 1.1, d0, x0, z0), P(pb, y1 - 1.1, d1, x1, z1), P(pa, y1 - 1.1, d1, x1, z1), P(pa, y0 - 1.1, d0, x0, z0)]);
          } else if (under) {
            // viaduc à plusieurs voies : une seule sous-face de béton
            pushQuad(via, [P(pb, y0 - 1.3, d0, x0, z0), P(pb, y1 - 1.3, d1, x1, z1), P(pa, y1 - 1.3, d1, x1, z1), P(pa, y0 - 1.3, d0, x0, z0)]);
            pushUv([[0, 0], [0, 0], [0, 0], [0, 0]]);
            for (let q = 0; q < 6; q++) viaCol.push(concreteC.r * 0.7, concreteC.g * 0.7, concreteC.b * 0.7);
          }
          comble.quads++;
        }
      }
      if (!over && eM > 0.5) {
        // VIADUC : la rue passe dessous (tablier de 1,3 m, sous-face à
        // RAIL_H − 1,3) ; ailleurs REMBLAI à murs de pierre jusqu'au sol
        const under = onRoad(mx, mz) || onRoad(x0, z0) || onRoad(x1, z1);
        // murs de bout du comblement (l'écart s'ouvre ou se referme)
        for (const [si, sg] of [[0, -1], [1, 1]]) {
          const fa = fillPrev[si], fb = fill[si];
          if ((fa > 0) === (fb > 0) || k === 0) continue;
          const of = Math.max(fa, fb), o0 = sg * 2.6, o1 = sg * of;
          const ax = x0 + nx * o0, az = z0 + nz * o0, bx = x0 + nx * o1, bz = z0 + nz * o1;
          const g = under ? y0 - 1.3 : Math.min(th(ax, az), th(bx, bz)) - 0.6; // viaduc : la rue passe dessous
          pushQuad(via, [[ax, y0 + 0.35, az], [bx, y0 + 0.35, bz], [bx, g, bz], [ax, g, az]]);
          pushUv([[0, (y0 + 0.35) / 2.4], [of / 2.4, (y0 + 0.35) / 2.4], [of / 2.4, g / 2.4], [0, g / 2.4]]);
          for (let q = 0; q < 6; q++) viaCol.push(stoneC.r, stoneC.g, stoneC.b);
          if (!under) ctx.colliders.push({ minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, minY: g - 0.4, maxY: y0 + 0.3, seg: [ax, az, bx, bz] });
        }
        for (const [si, sg] of [[0, -1], [1, 1]]) {
          if (fill[si]) continue; // côté comblé : pas de mur dans l'écart
          const o = sg * 2.6;
          const g0 = under ? y0 - 1.3 : th(x0 + nx * o, z0 + nz * o) - 0.6;
          const g1 = under ? y1 - 1.3 : th(x1 + nx * o, z1 + nz * o) - 0.6;
          pushQuad(via, [P(o, y0 + 0.35, d0, x0, z0), P(o, y1 + 0.35, d1, x1, z1), P(o, g1, d1, x1, z1), P(o, g0, d0, x0, z0)]);
          pushUv([[d0 / 2.4, (y0 + 0.35) / 2.4], [d1 / 2.4, (y1 + 0.35) / 2.4], [d1 / 2.4, g1 / 2.4], [d0 / 2.4, g0 / 2.4]]);
          const c = under ? concreteC : stoneC;
          for (let q = 0; q < 6; q++) viaCol.push(c.r, c.g, c.b);
        }
        if (under) {
          pushQuad(via, [P(2.6, y0 - 1.3, d0, x0, z0), P(2.6, y1 - 1.3, d1, x1, z1), P(-2.6, y1 - 1.3, d1, x1, z1), P(-2.6, y0 - 1.3, d0, x0, z0)]);
          pushUv([[0, 0], [0, 0], [0, 0], [0, 0]]);
          for (let q = 0; q < 6; q++) viaCol.push(concreteC.r * 0.7, concreteC.g * 0.7, concreteC.b * 0.7);
        }
        // couronnement du remblai (entre ballast et mur)
        for (const [oa, ob] of [[-2.6, -2.5], [2.5, 2.6]]) {
          pushQuad(via, [P(oa, y0 + 0.35, d0, x0, z0), P(oa, y1 + 0.35, d1, x1, z1), P(ob, y1 + 0.35, d1, x1, z1), P(ob, y0 + 0.35, d0, x0, z0)]);
          pushUv([[0, 0], [0, 0], [0, 0], [0, 0]]);
          for (let q = 0; q < 6; q++) viaCol.push(stoneC.r * 1.1, stoneC.g * 1.1, stoneC.b * 1.1);
        }
        // murs : on ne traverse pas le remblai à pied (un tronçon sur 4)
        if (!under && k % 4 === 0) {
          const xe = a.at(Math.min(a.L, d0 + 12)), ye = prof.y(Math.min(a.L, d0 + 12));
          for (const sg of [-1, 1]) {
            const o = sg * 2.6;
            const ax = x0 + nx * o, az = z0 + nz * o, bx = xe[0] + nx * o, bz = xe[1] + nz * o;
            ctx.colliders.push({
              minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25,
              minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25,
              minY: th(ax, az) - 1, maxY: Math.min(y0, ye) + 0.3, seg: [ax, az, bx, bz],
            });
          }
        }
      }
      fillPrev[0] = fill[0]; fillPrev[1] = fill[1];
      if (over) {
        // tablier béton du pont ferroviaire, flancs de 1,1 m
        for (const [si, sg] of [[0, -1], [1, 1]]) {
          if (fill[si]) continue; // côté comblé : tablier commun
          const o = sg * 2.6;
          pushQuad(deck, [P(o, y0 + 0.35, d0, x0, z0), P(o, y1 + 0.35, d1, x1, z1), P(o, y1 - 1.1, d1, x1, z1), P(o, y0 - 1.1, d0, x0, z0)]);
        }
        pushQuad(deck, [P(2.6, y0 - 1.1, d0, x0, z0), P(2.6, y1 - 1.1, d1, x1, z1), P(-2.6, y1 - 1.1, d1, x1, z1), P(-2.6, y0 - 1.1, d0, x0, z0)]);
        pushQuad(deck, [P(-2.6, y0 + 0.02, d0, x0, z0), P(-2.6, y1 + 0.02, d1, x1, z1), P(2.6, y1 + 0.02, d1, x1, z1), P(2.6, y0 + 0.02, d0, x0, z0)]);
      }
    }
  }
  const mk = (arr, mat, name, extra) => {
    if (!arr.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    extra?.(g);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.receiveShadow = true;
    m.userData.noShadow = true;
    scene.add(m);
    return m;
  };
  const balMat = new THREE.MeshLambertMaterial({ map: ballastTexture(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  balMat.userData.noSeason = true;
  mk(bal, balMat, 'rail-ballast', (g) => {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(balUv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(balCol, 3));
  });
  // rails : redécoupés en tuiles par tiles.js comme le ballast (sinon ~0,35 M
  // triangles dessinés partout, mesuré au palier Moyen le 11/12/2026)
  mk(rail, new THREE.MeshLambertMaterial({ color: 0xaeb3b8, side: THREE.DoubleSide }), 'rail-rails');
  mk(deck, new THREE.MeshLambertMaterial({ color: 0x8d887f, side: THREE.DoubleSide }), 'rail-tablier');
  const viaMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: stoneTexture(), side: THREE.DoubleSide });
  viaMat.userData.noSeason = true;
  const viaM = mk(via, viaMat, 'rail-viaduc', (g) => {
    g.setAttribute('color', new THREE.Float32BufferAttribute(viaCol, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(viaUv, 2));
  });
  if (viaM) viaM.castShadow = true;
  // MÉMOIRE (17/12/2026) : copiés dans les tampons de three. pushQuad / pushUv
  // sont des fermetures : sans ce vidage, le contexte de buildRail (gardé en
  // vie par les mises à jour des trains) retenait ~85 Mo de tableaux JS.
  for (const a of [bal, balUv, balCol, rail, deck, via, viaCol, viaUv]) a.length = 0;

  // ------------------------------------------------ caténaire
  // une AUTRE voie (way différente) passe-t-elle à moins de r m ?
  const nearOther = (x, z, self, r = 2.3) => {
    for (let gx = Math.floor(x / C) - 1; gx <= Math.floor(x / C) + 1; gx++) {
      for (let gz = Math.floor(z / C) - 1; gz <= Math.floor(z / C) + 1; gz++) {
        for (const [px, pz, wj] of tgrid.get(gx + ',' + gz) ?? []) {
          if (wj !== self && Math.hypot(px - x, pz - z) < r) return true;
        }
      }
    }
    return false;
  };
  const masts = [], wire = [];
  for (const { a, prof, e, wi } of arcs) {
    if (!e || a.L < 10) continue;
    let prev = null;
    for (let d = 0; d <= a.L + 0.01; d += Math.min(10, a.L)) {
      const [x, z] = a.at(d), y = prof.y(d);
      if (prev) wire.push(prev[0], prev[1] + 5.9, prev[2], x, y + 5.9, z, prev[0], prev[1] + 7.0, prev[2], x, y + 7.0, z);
      prev = [x, y, z];
    }
    for (let d = 10; d < a.L - 5; d += 55) {
      if (prof.over(d)) continue;
      const [x, z] = a.at(d), [x2, z2] = a.at(d + 1);
      const l = Math.hypot(x2 - x, z2 - z) || 1, nx = -(z2 - z) / l, nz = (x2 - x) / l;
      let side = 1, px = x + nx * 2.3, pz = z + nz * 2.3;
      if (nearOther(px, pz, wi)) { side = -1; px = x - nx * 2.3; pz = z - nz * 2.3; }
      if (nearOther(px, pz, wi)) continue; // faisceau serré : pas de mât entre les voies
      const ev = elevW(wi, px, pz);
      if (ev < 0.5 && onRoad(px, pz)) continue;
      if (ev < -0.5 && onWalk(px, pz)) continue; // tranchée : pas à travers le tablier d'une rue
      if (ctx.passageSupAt?.(px, pz, 1.5)) continue; // pas de mât à travers un pont routier
      masts.push([px, Math.abs(ev) > 0.5 ? prof.y(d) + 0.3 : th(px, pz), pz, Math.atan2(-side * nx, -side * nz)]);
    }
  }
  if (wire.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    const lines = new THREE.LineSegments(g, wireMaterial(0x2b2d30));
    lines.name = 'rail-fils';
    lines.userData.noShadow = true;
    scene.add(lines);
  }
  wire.length = 0;
  if (masts.length) {
    const parts = [];
    const mast = new THREE.BoxGeometry(0.28, 8.2, 0.22); mast.translate(0, 4.1, 0); parts.push(mast); // poutrelle en H
    const arm = new THREE.BoxGeometry(0.08, 0.08, 3.4); arm.translate(0, 7.2, 1.6); parts.push(arm);
    const tie = new THREE.BoxGeometry(0.06, 0.06, 3.5); tie.rotateX(-0.28); tie.translate(0, 6.6, 1.6); parts.push(tie);
    const iso = new THREE.CylinderGeometry(0.07, 0.07, 0.5, 6); iso.rotateX(Math.PI / 2); iso.translate(0, 7.2, 0.35); parts.push(iso);
    const geo = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x6a7076 }), masts.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    masts.forEach(([x, y, z, yaw], i) => { m.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), one); im.setMatrixAt(i, m); });
    im.frustumCulled = false;
    im.castShadow = true;
    im.name = 'rail-mats';
    scene.add(im);
    lodInstances(im, { maxD: 420 });
    for (const [x, y, z] of masts) ctx.colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, minY: y, maxY: y + 8 });
  }

  // ------------------------------------------------ quais de gare
  const quai = [], roofs = [], posts = [];
  const stations = []; // centres des quais (arrêts des trains)
  // Quai SANS voie de surface à côté = quai du MÉTRO (Bellecour, A et D, à
  // −10 m sous la place) ou de gare souterraine : OSM le tague aussi
  // railway=platform ; il sortait en quai + marquise sur poteaux au milieu
  // de la place (vu par Polo, 14/12/2026). On garde les quais dont le centre
  // est à moins de 15 m d'une voie hors tunnel.
  const nearSurfaceTrack = (x, z) => {
    for (const w of ways) {
      const p = w.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az;
        const l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
        if (Math.hypot(ax + ex * t - x, az + ez * t - z) < 15) return true;
      }
    }
    return false;
  };
  let quaisMetro = 0;
  // quai sous une halle de gare (passages.js, `b.auvent`) : la verrière le
  // couvre déjà, pas de marquise dessous (Perrache)
  const halles = (data.buildings ?? []).filter((b) => b.auvent && !b.monument);
  const sousHalle = (x, z) => halles.some((b) => {
    const p = b.p;
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
    }
    return c;
  });
  for (const q of data.platforms ?? []) {
    if (q.l || q.p.length < 6) continue;
    {
      let mx = 0, mz = 0;
      for (let i = 0; i + 1 < q.p.length; i += 2) { mx += q.p[i]; mz += q.p[i + 1]; }
      mx /= q.p.length / 2; mz /= q.p.length / 2;
      if (!nearSurfaceTrack(mx, mz)) { quaisMetro++; continue; }
    }
    const pts = [];
    for (let i = 0; i + 1 < q.p.length; i += 2) pts.push(new THREE.Vector2(q.p[i], -q.p[i + 1]));
    let cx = 0, cz = 0, y = -Infinity;
    for (const p of pts) { cx += p.x; cz += -p.y; y = Math.max(y, thP(p.x, -p.y)); }
    cx /= pts.length; cz /= pts.length;
    if (!Number.isFinite(y) || y < -0.4) continue;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.55, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    g.deleteAttribute('uv');
    quai.push(g);
    (ctx.quaisInfo ??= []).push({ pts: pts.map((v) => [v.x, -v.y]), top: y + 0.55 }); // sol des halles (halles.js)
    stations.push([cx, cz]);
    // MARQUISE (12/12/2026) : toit plat sur poteaux au-dessus des quais de
    // plus de 40 m — axe principal par l'ACP des sommets, poteaux sur l'axe
    let sxx = 0, szz = 0, sxz = 0;
    for (const p of pts) { const dx = p.x - cx, dz = -p.y - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const p of pts) {
      const dx = p.x - cx, dz = -p.y - cz, u = dx * ux + dz * uz, w = -dx * uz + dz * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w);
    }
    if (u1 - u0 > 40 && w1 - w0 > 2.5 && !sousHalle(cx, cz)) {
      const r = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.2, bevelEnabled: false });
      r.rotateX(-Math.PI / 2);
      r.translate(0, y + 0.55 + 3.8, 0);
      r.deleteAttribute('uv');
      roofs.push(r);
      const wm = (w0 + w1) / 2;
      for (let u = u0 + 6; u < u1 - 4; u += 12) posts.push([cx + ux * u - uz * wm, y + 0.55, cz + uz * u + ux * wm]);
    }
  }
  if (roofs.length) {
    const rm = new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshLambertMaterial({ color: 0x6d7680, emissive: 0x1a1e22, side: THREE.DoubleSide })); // dessous : jamais tout noir
    rm.name = 'rail-marquises';
    rm.castShadow = true;
    rm.receiveShadow = true;
    scene.add(rm);
    const pg = new THREE.CylinderGeometry(0.11, 0.13, 3.8, 6);
    pg.translate(0, 1.9, 0);
    const pim = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: 0x3e4a57 }), posts.length);
    const pm = new THREE.Matrix4();
    posts.forEach(([x, y, z], i) => { pm.makeTranslation(x, y, z); pim.setMatrixAt(i, pm); });
    pim.frustumCulled = false;
    pim.name = 'rail-poteaux-quais';
    scene.add(pim);
    lodInstances(pim, { maxD: 350 });
    for (const [x, y, z] of posts) ctx.colliders.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15, minY: y, maxY: y + 3.8 });
  }
  if (quai.length) {
    const mesh = new THREE.Mesh(mergeGeometries(quai), new THREE.MeshLambertMaterial({ color: 0xa9a49a }));
    mesh.name = 'rail-quais';
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
  }

  // ------------------------------------------------ lignes et horaires
  const main = ways.filter((w) => !w.y);
  const lines = chainTracks(main).map((pts) => ({ pts, a: arc(pts) })).filter((l) => l.a.L > 900);
  const runs = [];
  for (const ln of lines) {
    ln.prof = railProfile(ln.a, thP, wet);
    const st = [];
    for (const [x, z] of stations) {
      const [s, d] = ln.a.project(x, z);
      if (d < 14 && !st.some((o) => Math.abs(o - s) < 150)) st.push(s);
    }
    st.sort((p, q) => p - q);
    const sch = (stops) => {
      const marks = [0, ...stops.filter((s) => s > 60 && s < ln.a.L - 60), ln.a.L];
      const legs = [];
      let t = 0;
      for (let i = 1; i < marks.length; i++) {
        const d = marks[i] - marks[i - 1];
        let v = V, ta = V / ACC;
        if (d < V * ta) { v = Math.sqrt(d * ACC); ta = v / ACC; }
        const T = d / v + ta;
        legs.push({ s0: marks[i - 1], d, v, ta, t0: t, T });
        t += T + DWELL;
      }
      return {
        P: t,
        marks,
        // à quai ? → { k : rang de l'arrêt dans `marks`, left : s avant le départ }
        stop: (tau) => {
          for (let i = 0; i < legs.length; i++) {
            const g = legs[i], e = g.t0 + g.T;
            if (tau >= e && tau < e + DWELL) return { k: i + 1, left: e + DWELL - tau };
          }
          return null;
        },
        pos: (tau) => {
          for (const g of legs) {
            if (tau < g.t0) return g.s0;
            const u = tau - g.t0;
            if (u <= g.T) {
              const { v, ta, T, d } = g;
              const x = u < ta ? 0.5 * ACC * u * u : u > T - ta ? d - 0.5 * ACC * (T - u) ** 2 : 0.5 * v * ta + v * (u - ta);
              return g.s0 + Math.max(0, Math.min(d, x));
            }
          }
          return ln.a.L;
        },
      };
    };
    // le train s'arrête la tête 35 m après le centre du quai
    const head = st.map((s) => Math.min(ln.a.L, s + 35));
    const fwd = sch(head), back = sch(head.map((s) => ln.a.L - s).reverse());
    const cycle = fwd.P + back.P;
    const n = Math.max(1, Math.min(2, Math.round(ln.a.L / 2500)));
    for (let k = 0; k < n; k++) runs.push({ ln, fwd, back, cycle, off: (k / n) * cycle + ln.a.L * 3.1 });
  }
  ctx.railLines = lines;

  const { cab, mid } = trainGeometries();
  const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  bodyMat.userData.noSeason = true;
  const glass = new THREE.MeshLambertMaterial({ color: 0x1a2127, emissive: 0xfff0d0, emissiveIntensity: 0 });
  const maxCab = runs.length * 2, maxMid = runs.length * (NMOD - 2);
  const ims = [
    new THREE.InstancedMesh(cab[0], bodyMat, Math.max(1, maxCab)),
    new THREE.InstancedMesh(cab[1], glass, Math.max(1, maxCab)),
    new THREE.InstancedMesh(mid[0], bodyMat, Math.max(1, maxMid)),
    new THREE.InstancedMesh(mid[1], glass, Math.max(1, maxMid)),
  ];
  for (const im of ims) {
    im.frustumCulled = false;
    im.castShadow = true;
    im.count = 0;
    im.name = 'train';
    scene.add(im);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
  const boxes = [];
  // où en est un train : abscisse de la tête, sens, arrêt en cours
  const etat = (r, now) => {
    const L = r.ln.a.L;
    const tau = (((now + r.off) % r.cycle) + r.cycle) % r.cycle;
    if (tau < r.fwd.P) return { s: r.fwd.pos(tau), dirS: 1, stop: r.fwd.stop(tau), marks: r.fwd.marks, L };
    const t = tau - r.fwd.P;
    return { s: L - r.back.pos(t), dirS: -1, stop: r.back.stop(t), marks: r.back.marks, L };
  };
  // pose de la voiture i (0 = tête ; la dernière, une cabine, est retournée)
  const carPose = (r, s, dirS, i) => {
    const c = s - dirS * (i * MOD + MOD / 2);
    const [ax, az] = r.ln.a.at(c - dirS * 8), [bx, bz] = r.ln.a.at(c + dirS * 8);
    let yaw = Math.atan2(-(bx - ax), -(bz - az));
    if (i === NMOD - 1) yaw += Math.PI;
    return { x: (ax + bx) / 2, y: r.ln.prof.y(c) + 0.46, z: (az + bz) / 2, yaw, c };
  };
  // voyager en TER (terRide.js)
  ctx.ter = { runs, etat, carPose, MOD, NMOD, DWELL };
  ctx.updatables.push(() => {
    const now = Date.now() / 1000;
    const p = ctx.playerPos?.();
    let nc = 0, nm = 0;
    boxes.length = 0;
    glass.emissiveIntensity = 0.85 * Math.min(1, Math.max(0, (ctx.env?.night ?? 0) * 1.6 - 0.2));
    for (const r of runs) {
      if (ctx.trainVoyage?.ligne === r.ln) continue; // (la voie est prise par le train de Chamonix, trainVoyage.js)
      const { s, dirS } = etat(r, now);
      const [hx, hz] = r.ln.a.at(s);
      if (p && Math.hypot(hx - p.x, hz - p.z) > 900 && ctx.terRide?.r !== r) continue;
      for (let i = 0; i < NMOD; i++) {
        // la voiture où l'on est assis : ses volumes pleins (caisse basse,
        // haut de caisse) masqueraient l'habitacle de terRide.js
        if (ctx.terRide?.r === r && ctx.terRide.i === i) continue;
        const { x, y, z, yaw } = carPose(r, s, dirS, i);
        const isCab = i === 0 || i === NMOD - 1;
        m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(up, yaw), one);
        if (isCab) { ims[0].setMatrixAt(nc, m4); ims[1].setMatrixAt(nc, m4); nc++; } else { ims[2].setMatrixAt(nm, m4); ims[3].setMatrixAt(nm, m4); nm++; }
        boxes.push([x, z, yaw, y]);
      }
    }
    ims[0].count = ims[1].count = nc;
    ims[2].count = ims[3].count = nm;
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
    // le train repousse le piéton sur le côté (comme le tram)
    if (p && !ctx.drivenCar?.() && !ctx.terRide) {
      for (const [x, z, yaw, by] of boxes) {
        const dx = p.x - x, dz = p.z - z;
        if (Math.abs(dx) + Math.abs(dz) > 16 || Math.abs(p.y - by - 2) > 2.6) continue;
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        const u = dx * fx + dz * fz, w = dx * -fz + dz * fx;
        if (Math.abs(u) < MOD / 2 && Math.abs(w) < 1.8) {
          const push = (1.8 - Math.abs(w)) * Math.sign(w || 1);
          p.x += -fz * push;
          p.z += fx * push;
        }
      }
    }
  });
  // murs, fond et tabliers des voies en tranchée (tranchees.js)
  let tranchees = null;
  if (TR) {
    try { tranchees = buildTranchees(ctx, arcs, { th, onWalk, data, stone: stoneTexture() }); } catch (e) { console.warn('tranchées :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  }
  ctx.railElevAt = elevAt;
  ctx.railTopAt = thP; // dessus de plateforme réel (réseau à pont ou non)
  return { tranchees, comble: comble.quads, marquises: roofs.length, quaisMetro, voies: ways.length, lignes: lines.length, trains: runs.length, mats: masts.length, quais: quai.length, gares: stations.length };
}

// MARQUISES DE GARE CARTOGRAPHIÉES COMME DES BÂTIMENTS (13/12/2026) : à la
// Part-Dieu, Perrache, Saint-Paul, Jean-Macé…, les toits des quais sont des
// `building` OSM de 80 à 400 m de long et 15 à 23 m de « haut » — ils
// sortaient en murs d'immeubles géants plantés sur les voies, les trains
// roulaient dedans. Repérés AVANT buildOsmBuildings (cityReal.js) : emprise
// allongée (≥ 80 m, ≤ 32 m de large, rapport ≥ 5) dont l'axe a au moins 60 %
// de ses points au-dessus d'une voie ferrée → `b.monument` (l'immeuble
// consomme ses rand() puis est sauté : les tags ne bougent pas). Les vraies
// marquises basses viennent des quais OSM (buildRail, `rail-marquises`).
export function markRailCanopies(data) {
  const segs = [];
  for (const r of data.rails ?? []) for (let i = 0; i + 3 < r.p.length; i += 2) segs.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]]);
  if (!segs.length) return 0;
  const G = 50, grid = new Map();
  const key = (x, z) => Math.floor(x / G) + ',' + Math.floor(z / G);
  segs.forEach((s, i) => {
    const n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 20) + 1;
    for (let k = 0; k <= n; k++) {
      const t = k / n, kk = key(s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t);
      let set = grid.get(kk);
      if (!set) grid.set(kk, (set = new Set()));
      set.add(i);
    }
  });
  const distRail = (x, z) => {
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const set = grid.get((Math.floor(x / G) + dx) + ',' + (Math.floor(z / G) + dz));
      if (!set) continue;
      for (const i of set) {
        const [ax, az, bx, bz] = segs[i];
        const vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz;
        const t = L ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)) : 0;
        best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
      }
    }
    return best;
  };
  let n = 0;
  for (const b of data.buildings ?? []) {
    const p = b.p, m = p.length / 2;
    if (m < 3 || b.monument) continue;
    let cx = 0, cz = 0;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; }
    cx /= m; cz /= m;
    let sxx = 0, szz = 0, sxz = 0;
    for (let i = 0; i < p.length; i += 2) { const dx = p[i] - cx, dz = p[i + 1] - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
    const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let i = 0; i < p.length; i += 2) {
      const dx = p[i] - cx, dz = p[i + 1] - cz, u = dx * ux + dz * uz, v = -dx * uz + dz * ux;
      if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
    }
    const L = u1 - u0, W = v1 - v0;
    // bande étroite entre deux voies (≤ 10 m, ≥ 45 m : marquise de quai de
    // Perrache taguée immeuble de 20 m) — plus serrée sur la voie
    const etroit = L >= 45 && W <= 10;
    if ((L < 80 && !etroit) || W > 32 || L / W < 5) continue;
    let over = 0;
    const K = 12, marge = L < 80 ? 1.5 : 2;
    for (let j = 0; j <= K; j++) {
      const u = u0 + (L * j) / K;
      if (distRail(cx + ux * u, cz + uz * u) < W / 2 + marge) over++;
    }
    if (over / (K + 1) >= 0.6) { b.monument = true; b.railCanopy = true; n++; }
  }
  return n;
}
