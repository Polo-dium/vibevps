import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lodInstances } from '../render/instlod.js';

// TRAMWAY DE LYON (10/12/2026, demande de Polo) : les VRAIES voies du T1 /
// T2… (railway=tram exporté par tools/fetch-osm.mjs, chaque voie = une way),
// posées sur le sol réel :
//   - plateforme (gazon hors chaussée, béton sur la rue) + deux rails,
//     UN maillage pour toute la ville (redécoupé en tuiles par tiles.js) ;
//   - ligne aérienne : poteaux à console tous les ~32 m (InstancedMesh,
//     portée d'affichage) et fil de contact + porteur (UN LineSegments) ;
//   - rames Citadis (4 caisses articulées : 2 cabines, 2 caisses) qui
//     roulent, freinent et marquent l'arrêt aux vraies stations, horaire
//     calé sur Date.now() : la même rame au même endroit chez tous ;
//   - quais et abribus aux arrêts (world/abribus.js).
// 4 draw calls pour toutes les rames (caisses + vitres, cabines + caisses).
const V = 11; // m/s en ligne (~40 km/h)
const ACC = 1.1; // m/s²
const DWELL = 14; // s à quai
const MOD = 8.2; // longueur d'une caisse (m)
const NMOD = 4;

// ---------------------------------------------------------------- rames
function carGeometries() {
  const body = [], win = [];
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
    const L = MOD - 0.25;
    box(b, 2.4, 0.34, L, 0, 0.27, 0, 0x55585c); // jupe
    box(b, 2.4, 0.62, L, 0, 0.75, 0, 0xf2f2ef); // bas de caisse
    box(b, 2.42, 0.12, L, 0, 1.1, 0, 0xc4122f); // liseré rouge
    box(b, 2.4, 0.56, L, 0, 2.62, 0, 0xf2f2ef); // haut de caisse
    box(b, 2.1, 0.18, L - 0.4, 0, 2.99, 0, 0xb9bcc0); // toit
    box(w, 2.44, 1.06, L - 0.9, 0, 1.75, 0); // bandeau vitré (côtés)
    // portes : vitrage jusqu'au plancher, deux par caisse
    for (const dz of [-L * 0.22, L * 0.28]) box(w, 2.43, 1.95, 1.25, 0, 1.32, dz);
    if (cab) {
      // nez : pare-brise incliné, phare, front blanc arrondi par deux pans
      const zf = -L / 2;
      box(b, 2.2, 1.0, 0.5, 0, 0.75, zf - 0.22, 0xf2f2ef);
      box(b, 2.0, 0.5, 0.42, 0, 2.6, zf - 0.12, 0xf2f2ef);
      const ws = new THREE.BoxGeometry(2.1, 1.25, 0.12);
      ws.rotateX(-0.32);
      ws.translate(0, 1.85, zf - 0.38);
      ws.deleteAttribute('uv');
      w.push(ws);
      box(b, 0.36, 0.14, 0.06, -0.72, 1.0, zf - 0.49, 0xfff6d8); // phares
      box(b, 0.36, 0.14, 0.06, 0.72, 1.0, zf - 0.49, 0xfff6d8);
      box(b, 0.9, 0.22, 0.06, 0, 2.62, zf - 0.34, 0x16181a); // girouette
    } else {
      // pantographe (losange) sur les caisses intermédiaires
      for (const [a, y] of [[0.5, 3.35], [-0.5, 3.35]]) {
        const g = new THREE.BoxGeometry(0.06, 0.06, 1.5);
        g.rotateX(a);
        g.translate(0, y, 0);
        b.push(col(g, 0x2a2c2e));
      }
      box(b, 1.4, 0.05, 0.3, 0, 3.72, 0, 0x2a2c2e);
      box(b, 1.2, 0.22, 1.6, 0, 3.15, 1.6, 0x8e9196); // coffres de toit
    }
    return [mergeGeometries(b), mergeGeometries(w)];
  };
  return { cab: make(true), mid: make(false) };
}

// ---------------------------------------------------------------- voies
// Chaîne les ways bout à bout (extrémités à moins de 1,5 m, cap continu)
export function chainTracks(ways) {
  const segs = ways.map((w) => {
    const pts = [];
    for (let i = 0; i + 1 < w.p.length; i += 2) pts.push([w.p[i], w.p[i + 1]]);
    return pts;
  }).filter((p) => p.length >= 2);
  const used = new Array(segs.length).fill(false);
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  const dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const chains = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    let c = segs[i].slice();
    // on prolonge par la fin, puis par le DÉBUT (11/12/2026 : une chaîne
    // commencée au milieu d'une ligne n'en couvrait que la moitié, selon
    // l'ordre des ways dans le fichier OSM)
    for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) c.reverse();
    for (let grow = true; grow;) {
      grow = false;
      const end = c[c.length - 1], d0 = dir(c[c.length - 2], end);
      let best = -1, bestDot = 0.55, rev = false;
      for (let j = 0; j < segs.length; j++) {
        if (used[j]) continue;
        const s = segs[j];
        if (near(s[0], end)) { const d = dir(s[0], s[1]); const k = d[0] * d0[0] + d[1] * d0[1]; if (k > bestDot) { best = j; bestDot = k; rev = false; } }
        if (near(s[s.length - 1], end)) { const d = dir(s[s.length - 1], s[s.length - 2]); const k = d[0] * d0[0] + d[1] * d0[1]; if (k > bestDot) { best = j; bestDot = k; rev = true; } }
      }
      if (best >= 0) {
        used[best] = true;
        const s = rev ? segs[best].slice().reverse() : segs[best];
        c = c.concat(s.slice(1));
        grow = true;
      }
    }
    }
    chains.push(c);
  }
  return chains;
}

// Abscisse curviligne d'une polyligne + échantillonnage
export function arc(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = s[s.length - 1];
  const at = (d) => {
    d = Math.max(0, Math.min(L, d));
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= d) lo = m; else hi = m; }
    const t = (d - s[lo]) / ((s[hi] - s[lo]) || 1);
    return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
  };
  const project = (x, z) => {
    let best = Infinity, bs = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
      const d = Math.hypot(ax + ex * t - x, az + ez * t - z);
      if (d < best) { best = d; bs = s[i - 1] + t * Math.sqrt(l2); }
    }
    return [bs, best];
  };
  return { L, at, project };
}

// Hauteur de voie le long d'une polyligne : le sol, sauf au-dessus de l'eau
// sans tablier (pont Raymond-Barre, pont du tram seul) où l'on tend la voie
// en ligne droite d'une berge à l'autre
export function railProfile(a, th, wet) {
  const STEP = 2, n = Math.max(2, Math.ceil(a.L / STEP) + 1);
  const h = new Float32Array(n), w = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = Math.min(a.L, i * STEP);
    const [x, z] = a.at(d);
    // sens de la voie (rail.js : une voie en tranchée ne tire pas vers le bas
    // celle qui la croise par-dessus)
    const [x0, z0] = a.at(Math.max(0, d - 1)), [x1, z1] = a.at(Math.min(a.L, d + 1));
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    w[i] = wet(x, z) ? 1 : 0;
    h[i] = th(x, z, (x1 - x0) / l, (z1 - z0) / l);
  }
  for (let i = 0; i < n; i++) {
    if (!w[i]) continue;
    let j = i;
    while (j < n && w[j]) j++;
    const h0 = i > 0 ? h[i - 1] : (j < n ? h[j] : 0), h1 = j < n ? h[j] : h0;
    for (let k = i; k < j; k++) { w[k] = 2; h[k] = h0 + ((h1 - h0) * (k - i + 1)) / (j - i + 1); }
    i = j;
  }
  return {
    y: (d) => { const f = Math.max(0, Math.min(n - 1, d / STEP)), i = Math.floor(f), t = f - i; return h[i] * (1 - t) + h[Math.min(n - 1, i + 1)] * t; },
    over: (d) => w[Math.max(0, Math.min(n - 1, Math.round(d / STEP)))] === 2,
  };
}

// Horaire d'un passage : arrêts aux abscisses `stops` (croissantes)
function schedule(L, stops) {
  const marks = [0, ...stops.filter((s) => s > 20 && s < L - 20), L];
  const legs = [];
  let t = 0;
  for (let i = 1; i < marks.length; i++) {
    const d = marks[i] - marks[i - 1];
    let v = V, ta = V / ACC;
    if (d < V * ta) { v = Math.sqrt(d * ACC); ta = v / ACC; }
    const T = d / v + ta;
    legs.push({ s0: marks[i - 1], d, v, ta, t0: t, T });
    t += T + (i < marks.length - 1 ? DWELL : DWELL * 1.6);
  }
  const P = t;
  const pos = (tau) => {
    for (const g of legs) {
      if (tau < g.t0) return g.s0;
      const u = tau - g.t0;
      if (u <= g.T) {
        const { v, ta, T, d } = g;
        let x;
        if (u < ta) x = 0.5 * ACC * u * u;
        else if (u > T - ta) { const r = T - u; x = d - 0.5 * ACC * r * r; } else x = 0.5 * v * ta + v * (u - ta);
        return g.s0 + Math.max(0, Math.min(d, x));
      }
    }
    return L;
  };
  return { P, pos };
}

// Emprise des voies (pas de voiture garée sur la plateforme) : posée AVANT
// les voitures garées (cityReal.js)
export function makeTramTest(trams, margin = 2.2) {
  const C = 20, grid = new Map();
  for (const w of trams ?? []) {
    if (w.t) continue;
    for (let i = 0; i + 3 < w.p.length; i += 2) {
      const sg = [w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]];
      for (let x = Math.floor((Math.min(sg[0], sg[2]) - margin) / C); x <= Math.floor((Math.max(sg[0], sg[2]) + margin) / C); x++) {
        for (let z = Math.floor((Math.min(sg[1], sg[3]) - margin) / C); z <= Math.floor((Math.max(sg[1], sg[3]) + margin) / C); z++) {
          const k = x + ',' + z;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(sg);
        }
      }
    }
  }
  if (!grid.size) return null;
  return (x, z) => {
    for (const s of grid.get(Math.floor(x / C) + ',' + Math.floor(z / C)) ?? []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
      if (Math.hypot(s[0] + ex * t - x, s[1] + ez * t - z) < margin) return true;
    }
    return false;
  };
}

export function buildTram(ctx, data, { onRoad = () => false } = {}) {
  const ways = (data.trams ?? []).filter((w) => !w.t && w.p?.length >= 4);
  if (!ways.length) return null;
  const th = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const scene = ctx.scene;

  // ------------------------------------------------ plateforme + rails
  const plat = [], rails = [], grooves = [];
  const GA = 1.435 / 2 + 0.035;
  // sens trigo vu du dessus (11/12/2026) : les faces regardaient le SOL —
  // plateforme, ornières et rails du tram étaient invisibles d'en haut
  const quad = (arr, ax, az, bx, bz, w0, w1, ya, yb, nx, nz) => {
    arr.push(
      ax + nx * w0, ya, az + nz * w0, bx + nx * w1, yb, bz + nz * w1, bx + nx * w0, yb, bz + nz * w0,
      ax + nx * w0, ya, az + nz * w0, ax + nx * w1, ya, az + nz * w1, bx + nx * w1, yb, bz + nz * w1,
    );
  };
  const grassCol = new THREE.Color(0x4e6a3c), concCol = new THREE.Color(0x9a968c);
  const platCols = [];
  // index des points de voie (poteaux : ne pas les planter sur l'autre voie)
  const C = 8, tgrid = new Map();
  const wet = (x, z) => !!ctx.waterMask?.isWater(x, z) && !ctx.onBridge?.(x, z);
  const deckCol = new THREE.Color(0x9a958b);
  const wayArcs = [];
  for (const w of ways) {
    const pts = [];
    for (let i = 0; i + 1 < w.p.length; i += 2) pts.push([w.p[i], w.p[i + 1]]);
    const a = arc(pts);
    if (a.L < 1) continue;
    const prof = railProfile(a, th, wet);
    wayArcs.push({ a, prof });
    const n = Math.ceil(a.L / 3);
    for (let k = 0; k < n; k++) {
      const d0 = (k / n) * a.L, d1 = ((k + 1) / n) * a.L;
      const [x0, z0] = a.at(d0), [x1, z1] = a.at(d1);
      const len = Math.hypot(x1 - x0, z1 - z0) || 1;
      const nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
      const y0 = prof.y(d0), y1 = prof.y(d1);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const key = Math.floor(mx / C) + ',' + Math.floor(mz / C);
      if (!tgrid.has(key)) tgrid.set(key, []);
      tgrid.get(key).push([mx, mz]);
      const over = prof.over((d0 + d1) / 2);
      const c = over ? deckCol : onRoad(mx, mz) ? concCol : grassCol;
      quad(plat, x0, z0, x1, z1, -1.45, 1.45, y0 + 0.09, y1 + 0.09, nx, nz);
      for (let q = 0; q < 6; q++) platCols.push(c.r, c.g, c.b);
      if (over) {
        // tablier béton sous la voie : flancs de 0,9 m
        for (const sg of [-1, 1]) {
          const o = sg * 1.7;
          plat.push(
            x0 + nx * o, y0 + 0.03, z0 + nz * o, x1 + nx * o, y1 + 0.03, z1 + nz * o, x1 + nx * o, y1 - 0.9, z1 + nz * o,
            x0 + nx * o, y0 + 0.03, z0 + nz * o, x1 + nx * o, y1 - 0.9, z1 + nz * o, x0 + nx * o, y0 - 0.9, z0 + nz * o,
          );
          for (let q = 0; q < 6; q++) platCols.push(deckCol.r * 0.8, deckCol.g * 0.8, deckCol.b * 0.8);
        }
        quad(plat, x0, z0, x1, z1, 1.7, -1.7, y0 - 0.9, y1 - 0.9, nx, nz);
        for (let q = 0; q < 6; q++) platCols.push(deckCol.r * 0.6, deckCol.g * 0.6, deckCol.b * 0.6);
      }
      for (const sgn of [-1, 1]) {
        const o = sgn * GA;
        // ornière sombre (rail à gorge noyé dans la chaussée) puis champignon poli
        quad(grooves, x0, z0, x1, z1, o - 0.11, o + 0.11, y0 + 0.105, y1 + 0.105, nx, nz);
        quad(rails, x0, z0, x1, z1, o - 0.04, o + 0.04, y0 + 0.125, y1 + 0.125, nx, nz);
      }
    }
  }
  const mkMesh = (arr, mat, cols) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    if (cols) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.noShadow = true;
    m.userData.noTile = true; // rails fins : pas de redécoupage en tuiles (tiles.js)
    scene.add(m);
    return m;
  };
  const platMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
  platMat.userData.noSeason = true;
  mkMesh(plat, platMat, platCols).name = 'tram-plateforme';
  mkMesh(grooves, new THREE.MeshLambertMaterial({ color: 0x34363a, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })).name = 'tram-ornieres';
  mkMesh(rails, new THREE.MeshLambertMaterial({ color: 0xc9cdd2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })).name = 'tram-rails';

  // ------------------------------------------------ ligne aérienne
  const nearOther = (x, z, self) => {
    for (let gx = Math.floor(x / C) - 1; gx <= Math.floor(x / C) + 1; gx++) {
      for (let gz = Math.floor(z / C) - 1; gz <= Math.floor(z / C) + 1; gz++) {
        for (const [px, pz] of tgrid.get(gx + ',' + gz) ?? []) {
          if (Math.hypot(px - x, pz - z) < 1.7 && Math.hypot(px - self[0], pz - self[1]) > 0.5) return true;
        }
      }
    }
    return false;
  };
  const poles = [];
  const wire = [];
  for (const { a, prof } of wayArcs) {
    if (a.L < 8) continue;
    // fil de contact (6,2 m) et porteur (7 m), un point tous les 8 m
    let prev = null;
    for (let d = 0; d <= a.L + 0.01; d += Math.min(8, a.L)) {
      const [x, z] = a.at(d), y = prof.y(d);
      if (prev) wire.push(prev[0], prev[1] + 6.2, prev[2], x, y + 6.2, z, prev[0], prev[1] + 7.0, prev[2], x, y + 7.0, z);
      prev = [x, y, z];
    }
    for (let d = 6; d < a.L - 2; d += 32) {
      const [x, z] = a.at(d), [x2, z2] = a.at(d + 1);
      const l = Math.hypot(x2 - x, z2 - z) || 1, nx = -(z2 - z) / l, nz = (x2 - x) / l;
      let side = 1;
      let px = x + nx * 2.1, pz = z + nz * 2.1;
      if (nearOther(px, pz, [x, z])) { side = -1; px = x - nx * 2.1; pz = z - nz * 2.1; }
      if (nearOther(px, pz, [x, z])) continue; // entre deux voies trop serrées
      if (prof.over(d)) continue; // pas de poteau dans le fleuve
      // console tournée vers la voie
      poles.push([px, wet(px, pz) ? prof.y(d) : th(px, pz), pz, Math.atan2(-side * nx, -side * nz)]);
    }
  }
  if (wire.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    const lines = new THREE.LineSegments(g, wireMaterial(0x2b2d30));
    lines.name = 'tram-fils';
    lines.userData.noShadow = true;
    scene.add(lines);
  }
  if (poles.length) {
    // poteau + console : le bras part vers +z (tourné vers la voie)
    const parts = [];
    const mast = new THREE.CylinderGeometry(0.09, 0.13, 7.4, 8); mast.translate(0, 3.7, 0); parts.push(mast);
    const arm = new THREE.BoxGeometry(0.07, 0.07, 2.5); arm.translate(0, 7.0, 1.2); parts.push(arm);
    const tie = new THREE.BoxGeometry(0.05, 0.05, 2.6); tie.rotateX(-0.3); tie.translate(0, 6.6, 1.2); parts.push(tie);
    const geo = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x5c6266 }), poles.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    poles.forEach(([x, y, z, yaw], i) => { m.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), one); im.setMatrixAt(i, m); });
    im.frustumCulled = false;
    im.castShadow = true;
    im.name = 'tram-poteaux';
    scene.add(im);
    lodInstances(im, { maxD: 380 });
    for (const [x, y, z] of poles) ctx.colliders.push({ minX: x - 0.15, maxX: x + 0.15, minZ: z - 0.15, maxZ: z + 0.15, minY: y, maxY: y + 7 });
  }

  // ------------------------------------------------ lignes et horaires
  const stops = data.tramStops ?? [];
  const lines = chainTracks(ways).map((pts) => ({ pts, a: arc(pts) })).filter((l) => l.a.L > 350);
  for (const ln of lines) ln.prof = railProfile(ln.a, th, wet);
  const runs = [];
  for (const ln of lines) {
    const st = [];
    for (const [x, z] of stops) {
      const [s, d] = ln.a.project(x, z);
      if (d < 18 && !st.some((o) => Math.abs(o - s) < 60)) st.push(s);
    }
    st.sort((p, q) => p - q);
    // le quai se trouve sous la rame : la tête s'arrête 15 m après l'arrêt
    const head = st.map((s) => Math.min(ln.a.L, s + 15));
    const fwd = schedule(ln.a.L, head);
    const back = schedule(ln.a.L, head.map((s) => ln.a.L - s).reverse());
    const cycle = fwd.P + back.P;
    ln.stops = st;
    const n = Math.max(1, Math.min(3, Math.round(ln.a.L / 1300)));
    for (let k = 0; k < n; k++) runs.push({ ln, fwd, back, cycle, off: (k / n) * cycle + ln.a.L * 7.3 });
  }
  ctx.tramLines = lines;

  // ------------------------------------------------ quais + abribus
  const quai = [], quaiCol = [];
  const qc = new THREE.Color(0xb8b2a6), edge = new THREE.Color(0xe7c84a);
  ctx.shelterSpots = ctx.shelterSpots ?? [];
  for (const ln of lines) {
    for (const s0 of ln.stops) {
      const [x, z] = ln.a.at(s0), [x2, z2] = ln.a.at(s0 + 1);
      const l = Math.hypot(x2 - x, z2 - z) || 1, ux = (x2 - x) / l, uz = (z2 - z) / l, nx = -uz, nz = ux;
      let side = 1;
      if (nearOther(x + nx * 2.9, z + nz * 2.9, [x, z])) side = -1;
      if (nearOther(x + side * nx * 2.9, z + side * nz * 2.9, [x, z])) continue;
      const cx = x + side * nx * 2.75, cz = z + side * nz * 2.75, y = th(cx, cz);
      // dalle de 30 m × 2,4 m, bande podotactile jaune côté voie
      const g = new THREE.BoxGeometry(2.4, 0.2, 30);
      g.deleteAttribute('uv');
      const n = g.attributes.position.count, cols = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const c = g.attributes.position.getX(i) * side > 1.0 && g.attributes.position.getY(i) > 0 ? edge : qc;
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.rotateY(Math.atan2(ux, uz));
      g.translate(cx, y + 0.1, cz);
      quai.push(g);
      // abribus au fond du quai, ouvert vers la voie
      const bx = cx + side * nx * 0.55, bz = cz + side * nz * 0.55;
      ctx.shelterSpots.push({ x: bx, z: bz, y: y + 0.2, yaw: Math.atan2(-side * nx, -side * nz) });
    }
  }
  if (quai.length) {
    const mesh = new THREE.Mesh(mergeGeometries(quai), new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.material.userData.noSeason = true;
    mesh.receiveShadow = true;
    mesh.name = 'tram-quais';
    scene.add(mesh);
  }

  const { cab, mid } = carGeometries();
  const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  bodyMat.userData.noSeason = true;
  const glass = new THREE.MeshLambertMaterial({ color: 0x1b2328, emissive: 0xffd9a0, emissiveIntensity: 0 });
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
    im.name = 'tram-rame';
    scene.add(im);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v3 = new THREE.Vector3();
  const boxes = []; // caisses de la frame (bousculade du joueur)
  ctx.updatables.push((dt) => {
    const now = Date.now() / 1000;
    const p = ctx.playerPos?.();
    let nc = 0, nm = 0;
    boxes.length = 0;
    glass.emissiveIntensity = 0.9 * Math.min(1, Math.max(0, (ctx.env?.night ?? 0) * 1.6 - 0.2));
    for (const r of runs) {
      const L = r.ln.a.L;
      const tau = (((now + r.off) % r.cycle) + r.cycle) % r.cycle;
      let s, dirS;
      if (tau < r.fwd.P) { s = r.fwd.pos(tau); dirS = 1; } else { s = L - r.back.pos(tau - r.fwd.P); dirS = -1; }
      const [hx, hz] = r.ln.a.at(s);
      if (p && Math.hypot(hx - p.x, hz - p.z) > 700) continue;
      for (let i = 0; i < NMOD; i++) {
        const c = s - dirS * (i * MOD + MOD / 2);
        const [ax, az] = r.ln.a.at(c - dirS * 3), [bx, bz] = r.ln.a.at(c + dirS * 3);
        const x = (ax + bx) / 2, z = (az + bz) / 2;
        // avant de la caisse (−z local) vers le sens de marche ; la cabine de
        // queue est retournée (nez vers l'arrière)
        let yaw = Math.atan2(-(bx - ax), -(bz - az));
        const isCab = i === 0 || i === NMOD - 1;
        if (i === NMOD - 1) yaw += Math.PI;
        m4.compose(v3.set(x, r.ln.prof.y(c) + 0.13, z), q4.setFromAxisAngle(up, yaw), one);
        if (isCab) { ims[0].setMatrixAt(nc, m4); ims[1].setMatrixAt(nc, m4); nc++; } else { ims[2].setMatrixAt(nm, m4); ims[3].setMatrixAt(nm, m4); nm++; }
        boxes.push([x, z, yaw, r.ln.prof.y(c)]);
      }
    }
    ims[0].count = ims[1].count = nc;
    ims[2].count = ims[3].count = nm;
    for (const im of ims) im.instanceMatrix.needsUpdate = true;
    // le tram ne traverse pas le piéton : il le repousse sur le côté
    if (p && !ctx.drivenCar?.()) {
      for (const [x, z, yaw, by] of boxes) {
        const dx = p.x - x, dz = p.z - z;
        if (Math.abs(dx) + Math.abs(dz) > 8 || Math.abs(p.y - by - 1.5) > 2.2) continue;
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        const u = dx * fx + dz * fz, w = dx * -fz + dz * fx;
        if (Math.abs(u) < MOD / 2 && Math.abs(w) < 1.55) {
          const push = (1.55 - Math.abs(w)) * Math.sign(w || 1);
          p.x += -fz * push;
          p.z += fx * push;
        }
      }
    }
  });
  return { ways: ways.length, lines: lines.length, rames: runs.length, poteaux: poles.length, stops: lines.reduce((n, l) => n + l.stops.length, 0) };
}

// FILS AÉRIENS (tram, caténaire) : une ligne fait toujours 1 pixel, même à
// 2 km — vue de Fourvière, la ville était zébrée de traits noirs. Le fil
// s'efface entre 90 et 200 m (comme en vrai : invisible au loin).
export function wireMaterial(color) {
  const m = new THREE.LineBasicMaterial({ color, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWireD;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWireD = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWireD;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.a *= 1.0 - smoothstep(90.0, 200.0, vWireD);
        if (gl_FragColor.a < 0.01) discard;`);
  };
  m.customProgramCacheKey = () => 'fils-aeriens';
  return m;
}
