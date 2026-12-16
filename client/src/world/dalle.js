// CENTRE D'ÉCHANGES DE PERRACHE (16/12/2026, demande de Polo : « sa vraie
// silhouette ») — dalle de béton des années 1970 posée sur l'autoroute.
// Repéré par couverts.js (`b.dalle` : une voie rapide passe dessous, grande
// emprise ; `b.monument` : l'immeuble générique consomme ses rand() puis est
// sauté). Rebâti ici dans le repère du grand axe de l'emprise (u le long, v
// en travers ; +v = vers le sud-ouest pour le CEP, Carnot est du côté −v) :
//  - rez-de-chaussée sur PILIERS entre les chaussées de l'autoroute ;
//  - DALLE piétonne à 7 m (dallage, parapet, sous-face éclairée) ;
//  - PARKING de 4 niveaux en retrait de 6 m (bandeaux de béton banché et
//    plateaux sombres éclairés au néon la nuit), enseigne PERRACHE ;
//  - deux TAMBOURS d'hélicoïdes aux bouts (bandes en spirale) ;
//  - ESCALIERS du sol à la dalle dans les avancées côté Carnot.
// Praticable : `ctx.terrainHeight` rend le sol, la dalle, le toit du parking
// ou la marche de l'escalier — le niveau le plus haut sous les pieds de
// celui qui demande (`ctx.solY`, cf. passagesSup.js). Sans `solY` (décor,
// lampadaires) ou au niveau de la rue (−1e9) : le sol, l'autoroute reste
// dessous. Aucun rand() : tout se déduit de l'emprise.
import * as THREE from 'three';

const SOL = -1e9;
const LEV = 3.5; // hauteur d'un niveau de parking
const S = 6; // pas des tranches le long du grand axe

function ringIn(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

function hash(i) {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// ------------------------------------------------------------ textures
const cache = {};
function canvasTex(key, w, h, draw, srgb = true) {
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return (cache[key] = t);
}
// béton banché : planches de 25 cm, trous de banche, coulures (4 m de côté)
const betonTex = () => canvasTex('beton', 256, 256, (g, w, h) => {
  g.fillStyle = '#aaa59c'; g.fillRect(0, 0, w, h);
  for (let j = 0; j < 16; j++) {
    const k = hash(j + 7) * 0.08;
    g.fillStyle = `rgba(70,65,58,${0.04 + k})`; g.fillRect(0, j * 16, w, 16);
    g.fillStyle = 'rgba(60,56,50,0.22)'; g.fillRect(0, j * 16, w, 1);
  }
  g.fillStyle = 'rgba(40,38,35,0.5)';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(32 + i * 64, 32 + j * 64, 2.2, 0, Math.PI * 2); g.fill(); }
  for (let i = 0; i < 14; i++) { // coulures sous les rives
    const x = hash(i * 3 + 1) * w, l = 30 + hash(i * 3 + 2) * 120;
    const gr = g.createLinearGradient(0, 0, 0, l);
    gr.addColorStop(0, 'rgba(55,52,48,0.22)'); gr.addColorStop(1, 'rgba(55,52,48,0)');
    g.fillStyle = gr; g.fillRect(x, 0, 3 + hash(i * 3 + 3) * 5, l);
  }
});
// dallage de la dalle : dalles de 1 m, joints (4 m de côté)
const dallageTex = () => canvasTex('dallage', 256, 256, (g, w, h) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const k = hash(i * 13 + j * 7 + 3);
    const c = Math.round(150 + k * 22);
    g.fillStyle = `rgb(${c},${c - 2},${c - 6})`; g.fillRect(i * 64, j * 64, 64, 64);
  }
  g.fillStyle = 'rgba(55,52,48,0.55)';
  for (let i = 0; i <= 4; i++) { g.fillRect(i * 64 - 1, 0, 2, h); g.fillRect(0, i * 64 - 1, w, 2); }
});
// façade de parking : case de 8 m × 3,5 m — bandeau plein de 1,1 m en bas,
// plateau sombre au-dessus, poteau de 60 cm à gauche ; néons au plafond
function parkingDraw(emit) {
  return (g, w, h) => {
    const band = Math.round(h * (1.1 / LEV)), pil = Math.round(w * (0.6 / 8));
    if (emit) {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#0d1114'; g.fillRect(pil, 0, w - pil, h - band);
      for (let i = 0; i < 4; i++) { g.fillStyle = '#dfe9ee'; g.fillRect(pil + 20 + i * 120, 6, 60, 5); }
      return;
    }
    g.fillStyle = '#1b1e21'; g.fillRect(0, 0, w, h - band);
    const gr = g.createLinearGradient(0, 0, 0, h - band); // plafond éclairé, sol sombre
    gr.addColorStop(0, 'rgba(120,125,128,0.5)'); gr.addColorStop(0.25, 'rgba(60,64,66,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h - band);
    for (let i = 0; i < 4; i++) { g.fillStyle = '#9aa3a8'; g.fillRect(pil + 20 + i * 120, 6, 60, 5); }
    // silhouettes de voitures garées (bas du plateau)
    for (let i = 0; i < 3; i++) {
      if (hash(i + 31) < 0.35) continue;
      const x = pil + 30 + i * 150, y = h - band - 34;
      g.fillStyle = `rgba(${40 + i * 20},${44 + i * 10},${50},0.9)`;
      g.fillRect(x, y + 10, 110, 24); g.fillRect(x + 22, y, 62, 14);
    }
    g.fillStyle = '#aaa59c'; g.fillRect(0, h - band, w, band); // bandeau
    g.fillStyle = 'rgba(60,56,50,0.35)'; g.fillRect(0, h - band, w, 2);
    g.fillStyle = 'rgba(60,56,50,0.18)'; g.fillRect(0, h - 3, w, 3);
    g.fillStyle = '#9d988f'; g.fillRect(0, 0, pil, h); // poteau
    g.fillStyle = 'rgba(40,38,35,0.35)'; g.fillRect(pil - 2, 0, 2, h - band);
  };
}
const parkingTex = () => canvasTex('parking', 512, 224, parkingDraw(false));
const parkingEmi = () => canvasTex('parkingE', 512, 224, parkingDraw(true));
// sous-face de la dalle : poutres tous les 4 m, réglettes au néon (8 m)
function plafondDraw(emit) {
  return (g, w, h) => {
    g.fillStyle = emit ? '#000' : '#6a6c6e'; g.fillRect(0, 0, w, h);
    if (!emit) { g.fillStyle = '#4d4f51'; g.fillRect(0, 0, w, 18); g.fillRect(0, h / 2, w, 18); }
    for (let i = 0; i < 4; i++) { g.fillStyle = emit ? '#e9f1f3' : '#c9cfd2'; g.fillRect(i * 64 + 20, h / 4, 24, 6); g.fillRect(i * 64 + 20, (3 * h) / 4, 24, 6); }
  };
}
const plafondTex = () => canvasTex('plafond', 256, 256, plafondDraw(false));
const plafondEmi = () => canvasTex('plafondE', 256, 256, plafondDraw(true));
// enseigne : lettres rouges sur caisson sombre, allumées la nuit
const enseigneTex = (mot) => canvasTex('ens-' + mot, 1024, 128, (g, w, h) => {
  g.fillStyle = '#23272b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8432f'; g.font = 'bold 96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(mot, w / 2, h / 2 + 4);
});

// ------------------------------------------------------------ bâtisseur
function builder() {
  const pos = [], uv = [];
  return {
    pos, uv,
    // quad a b c d (sens trigo vu de face) + uv
    quad(a, b, c, d, ta, tb, tc, td) {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(...ta, ...tb, ...tc, ...ta, ...tc, ...td);
    },
    tri(a, b, c, ta, tb, tc) { pos.push(...a, ...b, ...c); uv.push(...ta, ...tb, ...tc); },
    mesh(mat, name) {
      if (!pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.name = name;
      return m;
    },
  };
}

export function buildDalles(ctx, data) {
  const out = [];
  for (const b of data.buildings ?? []) if (b.dalle) out.push(buildDalle(ctx, data, b));
  return out;
}

function buildDalle(ctx, data, b) {
  const pts = [];
  for (let i = 0; i + 1 < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
  if (pts.length > 2 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
  const n = pts.length;
  let cx = 0, cz = 0;
  for (const [x, z] of pts) { cx += x; cz += z; }
  cx /= n; cz /= n;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of pts) { const dx = x - cx, dz = z - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(th), uz = Math.sin(th);
  const toU = (x, z) => (x - cx) * ux + (z - cz) * uz, toV = (x, z) => -(x - cx) * uz + (z - cz) * ux;
  const W = (u, v) => [cx + u * ux - v * uz, cz + u * uz + v * ux];
  let u0 = Infinity, u1 = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) {
    const u = toU(x, z);
    u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  // sol de base : le plus bas du contour, au niveau de la rue
  ctx.solY = SOL;
  let y0 = Infinity;
  for (const [x, z] of pts) y0 = Math.min(y0, ctx.terrainHeight(x, z));
  ctx.solY = undefined;
  if (!Number.isFinite(y0)) y0 = 0;
  const nLev = Math.max(2, Math.min(5, Math.round(((b.h ?? 21) - 7) / LEV)));
  const Y_UNDER = y0 + 6, Y_DALLE = y0 + 7, Y_TOP = Y_DALLE + nLev * LEV, PARA = 1.1;

  // chaussées qui passent dessous (piliers et escaliers les évitent)
  const lanes = [];
  for (const r of data.roads ?? []) {
    if (r.t || r.w < 5.5) continue; // chaussées seulement (les cheminements piétons arrivent aux escaliers)
    let dedans = false;
    for (let i = 0; i + 1 < r.p.length && !dedans; i += 2) dedans = ringIn(pts, r.p[i], r.p[i + 1]);
    if (!dedans) {
      for (let i = 0; i + 3 < r.p.length && !dedans; i += 2) dedans = ringIn(pts, (r.p[i] + r.p[i + 2]) / 2, (r.p[i + 1] + r.p[i + 3]) / 2);
    }
    if (dedans) lanes.push({ p: r.p, hw: r.w * 0.75 });
  }
  const laneDist = (x, z) => {
    let best = Infinity;
    for (const l of lanes) {
      const p = l.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], vx = p[i + 2] - ax, vz = p[i + 3] - az, L = vx * vx + vz * vz;
        const t = L ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L)) : 0;
        best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t) - l.hw);
      }
    }
    return best;
  };

  // tranches : étendue en travers à chaque abscisse
  const slices = [];
  for (let u = u0 + 3; u <= u1 - 3; u += S) {
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ua = toU(...pts[i]), ub = toU(...pts[j]);
      if ((ua > u) !== (ub > u)) {
        const t = (u - ua) / (ub - ua), va = toV(...pts[i]), vb = toV(...pts[j]);
        xs.push(va + (vb - va) * t);
      }
    }
    if (xs.length < 2) continue;
    xs.sort((a, c) => a - c);
    slices.push({ u, a: xs[0], b: xs.at(-1) });
  }
  // médiane glissante : les avancées (cages d'escalier) ne déforment pas le parking
  const med = (k, key) => {
    const l = [];
    for (let d = -2; d <= 2; d++) { const s = slices[k + d]; if (s) l.push(s[key]); }
    l.sort((a, c) => a - c);
    return l[l.length >> 1];
  };
  const blk = slices.map((s, k) => {
    const a = med(k, 'a') + 6, c = med(k, 'b') - 6;
    return { u: s.u, a, b: c, ok: s.u > u0 + 32 && s.u < u1 - 32 && c - a >= 14 };
  });
  const inBlock = (u, v) => {
    const k = Math.floor((u - blk[0]?.u) / S);
    const A = blk[k], B = blk[k + 1];
    if (!A || !B || !A.ok || !B.ok) return false;
    const t = (u - A.u) / S;
    return v > A.a + (B.a - A.a) * t && v < A.b + (B.b - A.b) * t;
  };

  // tambours des hélicoïdes aux deux bouts
  const drums = [];
  for (const ue of [u0 + 17, u1 - 17]) {
    const k = slices.reduce((bk, s, i) => (Math.abs(s.u - ue) < Math.abs(slices[bk].u - ue) ? i : bk), 0);
    const a = med(k, 'a'), c = med(k, 'b');
    const R = Math.min(12.5, (c - a) / 2 - 1.5);
    if (R < 6) continue;
    const [x, z] = W(ue, (a + c) / 2);
    drums.push({ x, z, R });
  }
  const inDrum = (x, z) => drums.some((d) => Math.hypot(x - d.x, z - d.z) < d.R);

  // escaliers : rectangle de 12 × 5 m dans l'emprise, hors chaussées et
  // hors parking, côté Carnot (−v) d'abord
  const stairs = [];
  const RUN = 12, SW = 5; // 40 marches de 17,5 × 30 cm
  const rectFree = (us, vc) => {
    for (let du = -0.6; du <= RUN + 0.6; du += 2) for (let dv = -SW / 2 - 0.6; dv <= SW / 2 + 0.6; dv += 1.2) {
      const [x, z] = W(us + du, vc + dv);
      if (!ringIn(pts, x, z) || laneDist(x, z) < 0.8 || inBlock(us + du, vc + dv) || inDrum(x, z)) return false;
    }
    return true;
  };
  const cand = [];
  for (let us = u0 + 2; us + RUN < u1 - 2; us += 2) {
    for (let vc = -80; vc <= 80; vc += 1) if (rectFree(us, vc)) cand.push({ us, vc });
  }
  cand.sort((p, q) => p.vc - q.vc || p.us - q.us);
  for (const c of cand) {
    if (stairs.some((s) => Math.abs(s.us - c.us) < 70)) continue;
    stairs.push(c);
    if (stairs.length >= 2) break;
  }
  const inStair = (u, v, m = 0) => stairs.find((s) => u > s.us - m && u < s.us + RUN + m && Math.abs(v - s.vc) < SW / 2 + m);

  // ---------------------------------------------------------- géométrie
  const beton = builder(), park = builder(), dal = builder(), plaf = builder(), ens = builder();
  const P = (u, v, y) => { const [x, z] = W(u, v); return [x, y, z]; };
  const area2 = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const sgn = area2 > 0 ? 1 : -1; // sens du contour

  // dalle : dessus (dallage), dessous (plafond éclairé), trous des escaliers
  const V2 = (x, z) => new THREE.Vector2(x, z);
  const contour = pts.map(([x, z]) => V2(x, z));
  const holes = stairs.map((s) => [[s.us - 0.3, s.vc - SW / 2 - 0.3], [s.us + RUN + 0.3, s.vc - SW / 2 - 0.3], [s.us + RUN + 0.3, s.vc + SW / 2 + 0.3], [s.us - 0.3, s.vc + SW / 2 + 0.3]].map(([u, v]) => V2(...W(u, v))));
  const all = [...contour, ...holes.flat()];
  for (const [ia, ib, ic] of THREE.ShapeUtils.triangulateShape(contour, holes)) {
    let A = all[ia], B = all[ib], C = all[ic];
    // y de la normale de (A, B, C) : on la veut vers le ciel
    const ny = (B.y - A.y) * (C.x - A.x) - (B.x - A.x) * (C.y - A.y);
    if (ny < 0) [B, C] = [C, B];
    dal.tri([A.x, Y_DALLE, A.y], [B.x, Y_DALLE, B.y], [C.x, Y_DALLE, C.y], [A.x / 4, A.y / 4], [B.x / 4, B.y / 4], [C.x / 4, C.y / 4]);
    // dessous, retourné ; plafond rangé sur le grand axe
    const tu = (Q) => [toU(Q.x, Q.y) / 8, toV(Q.x, Q.y) / 8];
    plaf.tri([A.x, Y_UNDER, A.y], [C.x, Y_UNDER, C.y], [B.x, Y_UNDER, B.y], tu(A), tu(C), tu(B));
  }
  // PASSERELLE vers la gare (16/12/2026) : le plus court chemin de la rive
  // de la dalle au bord d'une halle de gare (passages.js, `b.auvent`) qui ne
  // traverse aucun autre immeuble sur 5 m de large — galerie couverte au
  // niveau de la dalle, jusqu'au sol des voies sous la verrière (halles.js)
  const pont = planPasserelle(ctx, data, b, pts);
  const GAP = 2.6;
  // rive de la dalle + parapet (face extérieure, face intérieure, couvertine) ;
  // le parapet s'ouvre devant la passerelle
  const pieces = [];
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    if (pont) {
      const t = ((pont.p[0] - ax) * (bx - ax) + (pont.p[1] - az) * (bz - az)) / (L * L);
      const tc = Math.max(0, Math.min(1, t)), d = Math.hypot(ax + (bx - ax) * tc - pont.p[0], az + (bz - az) * tc - pont.p[1]);
      if (d < GAP) {
        const g = Math.sqrt(GAP * GAP - d * d) / L, t0 = t - g, t1 = t + g;
        if (t0 > 0.01) pieces.push([ax, az, ax + (bx - ax) * t0, az + (bz - az) * t0, true]);
        if (t1 < 0.99) pieces.push([ax + (bx - ax) * t1, az + (bz - az) * t1, bx, bz, true]);
        pieces.push([ax, az, bx, bz, false]); // la rive de béton, elle, reste entière
        continue;
      }
    }
    pieces.push([ax, az, bx, bz, true]);
  }
  const segs = [];
  for (const [ax, az, bx, bz, para] of pieces) {
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.05) continue;
    if (!para) {
      beton.quad([ax, Y_UNDER, az], [bx, Y_UNDER, bz], [bx, Y_DALLE, bz], [ax, Y_DALLE, az], [0, Y_UNDER / 4], [L / 4, Y_UNDER / 4], [L / 4, Y_DALLE / 4], [0, Y_DALLE / 4]);
      continue;
    }
    // normale extérieure
    const nx = (sgn * (bz - az)) / L, nz = (-sgn * (bx - ax)) / L;
    const ix = -nx * 0.25, iz = -nz * 0.25;
    const yT = Y_DALLE + PARA;
    beton.quad([ax, Y_UNDER, az], [bx, Y_UNDER, bz], [bx, yT, bz], [ax, yT, az], [0, Y_UNDER / 4], [L / 4, Y_UNDER / 4], [L / 4, yT / 4], [0, yT / 4]);
    beton.quad([bx + ix, Y_DALLE, bz + iz], [ax + ix, Y_DALLE, az + iz], [ax + ix, yT, az + iz], [bx + ix, yT, bz + iz], [0, 0], [L / 4, 0], [L / 4, PARA / 4], [0, PARA / 4]);
    beton.quad([ax, yT, az], [bx, yT, bz], [bx + ix, yT, bz + iz], [ax + ix, yT, az + iz], [0, 0], [L / 4, 0], [L / 4, 0.06], [0, 0.06]);
    segs.push([ax, az, bx, bz]);
    ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: Y_DALLE - 0.2, maxY: yT, seg: [ax, az, bx, bz] });
  }

  // piliers : sous la rive tous les 9 m et en grille entre les chaussées
  const piliers = [];
  const pilier = (x, z) => {
    if (laneDist(x, z) < 0.9 || piliers.some(([px, pz]) => Math.hypot(px - x, pz - z) < 5)) return;
    if (stairs.length && inStair(toU(x, z), toV(x, z), 1.2)) return;
    piliers.push([x, z]);
  };
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
    const L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L / 9));
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k, nx = (sgn * (bz - az)) / L, nz = (-sgn * (bx - ax)) / L;
      pilier(ax + (bx - ax) * t - nx * 0.8, az + (bz - az) * t - nz * 0.8);
    }
  }
  for (const s of slices) {
    if (Math.round(s.u - u0) % 12 > 3) continue;
    for (let v = s.a + 4; v < s.b - 4; v += 7) { const [x, z] = W(s.u, v); if (ringIn(pts, x, z)) pilier(x, z); }
  }
  const pr = 0.45;
  for (const [x, z] of piliers) {
    const c = [[-pr, -pr], [pr, -pr], [pr, pr], [-pr, pr]].map(([du, dv]) => [x + du * ux - dv * uz, z + du * uz + dv * ux]);
    for (let i = 0; i < 4; i++) {
      const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
      beton.quad([ax, y0, az], [bx, y0, bz], [bx, Y_UNDER, bz], [ax, Y_UNDER, az], [0, y0 / 4], [0.22, y0 / 4], [0.22, Y_UNDER / 4], [0, Y_UNDER / 4]);
    }
    ctx.colliders.push({ minX: x - 0.65, maxX: x + 0.65, minZ: z - 0.65, maxZ: z + 0.65, minY: y0 - 0.5, maxY: Y_UNDER });
  }

  // parking : murs des deux côtés, bouts, toit et acrotère
  const blockWall = (A, B, va, vb, side) => {
    // côté −v (side −1) : la face regarde −v ; côté +v : elle regarde +v
    const pa = (y) => P(A.u, va, y), pb = (y) => P(B.u, vb, y);
    const L = Math.hypot(B.u - A.u, vb - va);
    const lo = (Y_TOP - Y_DALLE) / LEV;
    const [q0, q1] = side < 0 ? [pb, pa] : [pa, pb];
    const su = A.u / 8, eu = su + L / 8;
    park.quad(q0(Y_DALLE), q1(Y_DALLE), q1(Y_TOP), q0(Y_TOP), [su, 0], [eu, 0], [eu, lo], [su, lo]);
    beton.quad(q0(Y_TOP), q1(Y_TOP), q1(Y_TOP + PARA), q0(Y_TOP + PARA), [su * 2, Y_TOP / 4], [eu * 2, Y_TOP / 4], [eu * 2, (Y_TOP + PARA) / 4], [su * 2, (Y_TOP + PARA) / 4]);
    const [ax, , az] = pa(0), [bx, , bz] = pb(0);
    ctx.colliders.push({ minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, minY: Y_DALLE, maxY: Y_TOP + PARA, seg: [ax, az, bx, bz] });
  };
  const blockEnd = (A, dir) => {
    const lo = (Y_TOP - Y_DALLE) / LEV, L = A.b - A.a;
    const [va, vb] = dir < 0 ? [A.a, A.b] : [A.b, A.a];
    park.quad(P(A.u, va, Y_DALLE), P(A.u, vb, Y_DALLE), P(A.u, vb, Y_TOP), P(A.u, va, Y_TOP), [0, 0], [L / 8, 0], [L / 8, lo], [0, lo]);
    beton.quad(P(A.u, va, Y_TOP), P(A.u, vb, Y_TOP), P(A.u, vb, Y_TOP + PARA), P(A.u, va, Y_TOP + PARA), [0, 0], [L / 4, 0], [L / 4, PARA / 4], [0, PARA / 4]);
    const [ax, az] = W(A.u, A.a), [bx, bz] = W(A.u, A.b);
    ctx.colliders.push({ minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, minY: Y_DALLE, maxY: Y_TOP + PARA, seg: [ax, az, bx, bz] });
  };
  let longest = null;
  for (let k = 0; k < blk.length; k++) {
    const A = blk[k], B = blk[k + 1];
    if (!A.ok) continue;
    const prevOk = blk[k - 1]?.ok;
    if (!prevOk) blockEnd(A, -1);
    if (!B?.ok) { blockEnd(A, 1); continue; }
    blockWall(A, B, A.a, B.a, -1);
    blockWall(A, B, A.b, B.b, 1);
    // toit : deux triangles, béton
    const r = [P(A.u, A.a, Y_TOP), P(B.u, B.a, Y_TOP), P(B.u, B.b, Y_TOP), P(A.u, A.b, Y_TOP)];
    const t = r.map((p) => [p[0] / 4, p[2] / 4]);
    beton.quad(r[0], r[1], r[2], r[3], t[0], t[1], t[2], t[3]); // béton double face
    if (!longest || A.b - A.a > longest.w) longest = { u: (A.u + B.u) / 2, a: A.a, w: A.b - A.a };
  }

  // tambours : cylindre à bandes en spirale (la case de façade montée d'un
  // niveau par tour), couvercle
  const segN = 32;
  for (const d of drums) {
    const lo = (Y_TOP - Y_DALLE) / LEV, per = (2 * Math.PI * d.R) / 8;
    for (let i = 0; i < segN; i++) {
      const a0 = (i / segN) * Math.PI * 2, a1 = ((i + 1) / segN) * Math.PI * 2;
      const p0 = [d.x + Math.cos(a0) * d.R, d.z + Math.sin(a0) * d.R], p1 = [d.x + Math.cos(a1) * d.R, d.z + Math.sin(a1) * d.R];
      const s0 = i / segN, s1 = (i + 1) / segN; // hélice : un niveau par tour
      park.quad([p1[0], Y_DALLE, p1[1]], [p0[0], Y_DALLE, p0[1]], [p0[0], Y_TOP, p0[1]], [p1[0], Y_TOP, p1[1]],
        [-s1 * per, s1], [-s0 * per, s0], [-s0 * per, lo + s0], [-s1 * per, lo + s1]);
      beton.quad([p1[0], Y_TOP, p1[1]], [p0[0], Y_TOP, p0[1]], [p0[0], Y_TOP + PARA, p0[1]], [p1[0], Y_TOP + PARA, p1[1]], [s1 * per * 2, 0], [s0 * per * 2, 0], [s0 * per * 2, 0.27], [s1 * per * 2, 0.27]);
      beton.tri([d.x, Y_TOP, d.z], [p1[0], Y_TOP, p1[1]], [p0[0], Y_TOP, p0[1]], [d.x / 4, d.z / 4], [p1[0] / 4, p1[1] / 4], [p0[0] / 4, p0[1] / 4]);
      if (i % 2 === 0) ctx.colliders.push({ minX: Math.min(p0[0], p1[0]) - 1.3, maxX: Math.max(p0[0], p1[0]) + 1.3, minZ: Math.min(p0[1], p1[1]) - 1.3, maxZ: Math.max(p0[1], p1[1]) + 1.3, minY: Y_DALLE, maxY: Y_TOP + PARA, seg: [p0[0], p0[1], d.x + Math.cos(((i + 2) / segN) * Math.PI * 2) * d.R, d.z + Math.sin(((i + 2) / segN) * Math.PI * 2) * d.R] });
    }
  }

  // escaliers : marches, limons pleins jusqu'au sol, garde-corps autour de
  // la trémie sur la dalle (sauf à l'arrivée)
  const STEPS = 40, rise = (Y_DALLE - y0) / STEPS, run = RUN / STEPS;
  for (const s of stairs) {
    const va = s.vc - SW / 2, vb = s.vc + SW / 2;
    for (let k = 0; k < STEPS; k++) {
      const ua = s.us + k * run, ub = ua + run, y = y0 + (k + 1) * rise;
      dal.quad(P(ua, va, y), P(ua, vb, y), P(ub, vb, y), P(ub, va, y), [0, 0], [SW / 4, 0], [SW / 4, run / 4], [0, run / 4]);
      beton.quad(P(ua, vb, y - rise), P(ua, va, y - rise), P(ua, va, y), P(ua, vb, y), [0, 0], [SW / 4, 0], [SW / 4, rise / 4], [0, rise / 4]);
    }
    for (const v of [va, vb]) {
      // limon : trapèze du sol jusqu'au nez des marches + 1 m de garde-corps
      beton.quad(P(s.us, v, y0), P(s.us + RUN, v, y0), P(s.us + RUN, v, Y_DALLE + 1), P(s.us, v, y0 + 1), [0, 0], [RUN / 4, 0], [RUN / 4, 2], [0, 0.25]);
      const [ax, az] = W(s.us, v), [bx, bz] = W(s.us + RUN, v);
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: y0 - 0.5, maxY: Y_DALLE + 1.0, seg: [ax, az, bx, bz] });
    }
    // garde-corps de la trémie, côtés longs et bas de l'escalier
    const rails = [[[s.us - 0.3, va - 0.3], [s.us + RUN + 0.3, va - 0.3]], [[s.us + RUN + 0.3, vb + 0.3], [s.us - 0.3, vb + 0.3]], [[s.us - 0.3, vb + 0.3], [s.us - 0.3, va - 0.3]]];
    for (const [[ua, vA], [ub, vB]] of rails) {
      const L = Math.hypot(ub - ua, vB - vA);
      beton.quad(P(ua, vA, Y_DALLE), P(ub, vB, Y_DALLE), P(ub, vB, Y_DALLE + PARA), P(ua, vA, Y_DALLE + PARA), [0, 0], [L / 4, 0], [L / 4, 0.27], [0, 0.27]);
      const [ax, az] = W(ua, vA), [bx, bz] = W(ub, vB);
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: Y_DALLE - 0.2, maxY: Y_DALLE + PARA, seg: [ax, az, bx, bz] });
    }
  }

  // enseigne PERRACHE sur le toit, face à Carnot (côté −v), lue de face :
  // le regard va vers +v, la droite de l'observateur est −u
  if (longest) {
    const Lp = 46, hp = 5.6, um = longest.u, v = longest.a + 1.2, yb = Y_TOP + PARA;
    const L = P(um + Lp / 2, v, yb), R = P(um - Lp / 2, v, yb);
    ens.quad(L, R, [R[0], yb + hp, R[2]], [L[0], yb + hp, L[2]], [0, 0], [1, 0], [1, 1], [0, 1]);
    const Rb = P(um - Lp / 2, v + 0.12, yb), Lb = P(um + Lp / 2, v + 0.12, yb); // dos du caisson
    beton.quad(Rb, Lb, [Lb[0], yb + hp, Lb[2]], [Rb[0], yb + hp, Rb[2]], [0, 0], [Lp / 4, 0], [Lp / 4, hp / 4], [0, hp / 4]);
    // pieds du caisson
    for (const f of [-0.4, 0, 0.4]) {
      const a = P(um + f * Lp, v + 0.4, Y_TOP), c = P(um + f * Lp, v + 2.6, Y_TOP);
      beton.quad(a, c, [c[0], yb + 0.2, c[2]], [a[0], yb + 0.2, a[2]], [0, 0], [0.5, 0], [0.5, 0.6], [0, 0.6]);
    }
  }

  // passerelle : tablier de 5 m, garde-corps vitré à montants d'acier,
  // auvent sur poteaux ; le tablier entre de 8 m sous la halle (sans
  // garde-corps) pour rejoindre le sol des voies
  const verre = builder(), acier = builder(), auv = builder();
  if (pont) {
    const { p, q } = pont, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, nx = -dz, nz = dx, HW = 2.5, EXT = 8, Lt = L + EXT;
    const at = (t, o, y) => [p[0] + dx * t + nx * o, y, p[1] + dz * t + nz * o];
    const yd = Y_DALLE, yb = Y_DALLE - 0.9;
    dal.quad(at(0, -HW, yd), at(0, HW, yd), at(Lt, HW, yd), at(Lt, -HW, yd), [0, 0], [HW / 2, 0], [HW / 2, Lt / 4], [0, Lt / 4]);
    beton.quad(at(0, -HW, yb), at(Lt, -HW, yb), at(Lt, HW, yb), at(0, HW, yb), [0, 0], [Lt / 4, 0], [Lt / 4, 1.25], [0, 1.25]);
    for (const o of [-HW, HW]) beton.quad(at(0, o, yb), at(Lt, o, yb), at(Lt, o, yd + 0.08), at(0, o, yd + 0.08), [0, yb / 4], [Lt / 4, yb / 4], [Lt / 4, yd / 4], [0, yd / 4]);
    // garde-corps vitrés + main courante, poteaux d'auvent tous les 6 m
    const RH = 1.1, ROOF = 3.3;
    for (const o of [-HW + 0.1, HW - 0.1]) {
      verre.quad(at(0, o, yd), at(L, o, yd), at(L, o, yd + RH), at(0, o, yd + RH), [0, 0], [L / 4, 0], [L / 4, 0.3], [0, 0.3]);
      acier.quad(at(0, o, yd + RH), at(L, o, yd + RH), at(L, o, yd + RH + 0.06), at(0, o, yd + RH + 0.06), [0, 0], [1, 0], [1, 1], [0, 1]);
      const [ax, , az] = at(0, o, 0), [bx, , bz] = at(L, o, 0);
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: yd - 0.2, maxY: yd + RH, seg: [ax, az, bx, bz] });
      for (let t = 0; t <= L + 0.01; t += L / Math.max(1, Math.round(L / 6))) {
        const w = 0.09;
        for (const [a, c] of [[[t - w, o - w], [t + w, o - w]], [[t + w, o - w], [t + w, o + w]], [[t + w, o + w], [t - w, o + w]], [[t - w, o + w], [t - w, o - w]]]) {
          acier.quad(at(a[0], a[1], yd), at(c[0], c[1], yd), at(c[0], c[1], yd + ROOF), at(a[0], a[1], yd + ROOF), [0, 0], [1, 0], [1, 1], [0, 1]);
        }
      }
    }
    // auvent : tôle légèrement bombée (deux pans), rive sombre
    // auvent de tôle : sous-face claire (lumière renvoyée par le tablier)
    const yr = yd + ROOF, w2 = (HW + 0.4) / 8;
    auv.quad(at(0, -HW - 0.4, yr), at(L, -HW - 0.4, yr), at(L, 0, yr + 0.35), at(0, 0, yr + 0.35), [-w2, 0], [-w2, L / 8], [0, L / 8], [0, 0]);
    auv.quad(at(0, 0, yr + 0.35), at(L, 0, yr + 0.35), at(L, HW + 0.4, yr), at(0, HW + 0.4, yr), [0, 0], [0, L / 8], [w2, L / 8], [w2, 0]);
    pont.L = L; pont.Lt = Lt; pont.dx = dx; pont.dz = dz;
  }

  // ---------------------------------------------------------- matériaux
  const mats = {
    beton: new THREE.MeshLambertMaterial({ map: betonTex(), side: THREE.DoubleSide }),
    park: new THREE.MeshLambertMaterial({ map: parkingTex(), emissiveMap: parkingEmi(), emissive: 0xffffff, emissiveIntensity: 0.2, side: THREE.DoubleSide }),
    dal: new THREE.MeshLambertMaterial({ map: dallageTex(), side: THREE.DoubleSide }),
    plaf: new THREE.MeshLambertMaterial({ map: plafondTex(), emissiveMap: plafondEmi(), emissive: 0xffffff, emissiveIntensity: 0.35, side: THREE.DoubleSide }),
    ens: new THREE.MeshLambertMaterial({ map: enseigneTex('PERRACHE'), emissiveMap: enseigneTex('PERRACHE'), emissive: 0xffffff, emissiveIntensity: 0.1 }),
    verre: new THREE.MeshLambertMaterial({ color: 0x9fb8c2, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    acier: new THREE.MeshLambertMaterial({ color: 0x55606a, side: THREE.DoubleSide }),
    auv: new THREE.MeshLambertMaterial({ map: plafondTex(), color: 0xc8ccd0, emissiveMap: plafondTex(), emissive: 0xffffff, emissiveIntensity: 0.55, side: THREE.DoubleSide }),
  };
  for (const m of Object.values(mats)) m.userData.noSeason = true;
  const group = new THREE.Group();
  group.name = 'centre-echanges';
  for (const [m, mat, name, shadow] of [[beton, mats.beton, 'cep-beton', true], [park, mats.park, 'cep-parking', true], [dal, mats.dal, 'cep-dalle', false], [plaf, mats.plaf, 'cep-plafond', false], [ens, mats.ens, 'cep-enseigne', false], [acier, mats.acier, 'cep-passerelle', true], [verre, mats.verre, 'cep-passerelle-verre', false], [auv, mats.auv, 'cep-passerelle-auvent', true]]) {
    const mesh = m.mesh(mat, name);
    if (!mesh) continue;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  ctx.scene.add(group);
  // nuit : plateaux du parking, sous-face et enseigne s'allument
  ctx.updatables?.push(() => {
    const nt = Math.min(1, Math.max(0, (ctx.env?.night ?? 0) * 1.4 - 0.15));
    mats.park.emissiveIntensity = 0.2 + 1.1 * nt;
    mats.plaf.emissiveIntensity = 0.35 + 0.9 * nt;
    mats.ens.emissiveIntensity = 0.1 + 1.6 * nt;
    mats.auv.emissiveIntensity = 0.55 - 0.3 * nt;
  });

  // ---------------------------------------------------------- praticable
  const prev = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    const g = prev(x, z);
    if (x < x0 - 1 || x > x1 + 1 || z < z0 - 1 || z > z1 + 1) return g;
    const s = ctx.solY;
    if (s === undefined || s < -1e8) return g; // décor, rue, autoroute : dessous
    const u = toU(x, z), v = toV(x, z);
    let best = g;
    const st = inStair(u, v, 0.05);
    if (st) {
      const h = y0 + Math.max(0, Math.min(1, (u - st.us) / RUN)) * (Y_DALLE - y0);
      if (h <= s + 1.2 && h > best) best = h;
    } else if (ringIn(pts, x, z) && Y_DALLE <= s + 1.2) best = Math.max(best, Y_DALLE);
    if ((inBlock(u, v) || inDrum(x, z)) && Y_TOP <= s + 1.2) best = Math.max(best, Y_TOP);
    return best;
  };
  if (pont) {
    // tablier de la passerelle (son emprise sort de celle de la dalle)
    const { p, dx, dz, Lt } = pont, prev2 = ctx.terrainHeight;
    ctx.terrainHeight = (x, z) => {
      const g = prev2(x, z), s = ctx.solY;
      if (s === undefined || s < -1e8 || Y_DALLE > s + 1.2) return g;
      const ex = x - p[0], ez = z - p[1], t = ex * dx + ez * dz, o = -ex * dz + ez * dx;
      return t > -0.5 && t < Lt && Math.abs(o) < 2.5 ? Math.max(g, Y_DALLE) : g;
    };
  }
  ctx.pois?.push({ id: 'centre-echanges', nom: "Centre d'échanges de Perrache", emoji: '🅿️', x: cx, z: cz });
  return { passerelle: pont ? { de: pont.p.map(Math.round), a: pont.q.map(Math.round), L: Math.round(pont.L) } : null, piliers: piliers.length, escaliers: stairs.map((s) => W(s.us, s.vc).map(Math.round)), tambours: drums.length, niveaux: nLev, dalle: Y_DALLE, toit: Y_TOP, chaussees: lanes.length };
}

// plus court chemin dalle → halle de gare, dégagé sur 5 m de large
function planPasserelle(ctx, data, b, pts) {
  const P = (bb) => { const o = []; for (let k = 0; k + 1 < bb.p.length; k += 2) o.push([bb.p[k], bb.p[k + 1]]); return o; };
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const R = 150, near = (o) => o.x1 > x0 - R && o.x0 < x1 + R && o.z1 > z0 - R && o.z0 < z1 + R;
  const box = (p) => { let a = Infinity, c = -Infinity, e = Infinity, f = -Infinity; for (const [x, z] of p) { a = Math.min(a, x); c = Math.max(c, x); e = Math.min(e, z); f = Math.max(f, z); } return { p, x0: a, x1: c, z0: e, z1: f }; };
  const halles = [], others = [];
  for (const o of data.buildings ?? []) {
    if (o === b || o.sousSol || o.railCanopy) continue;
    const bx = box(P(o));
    if (!near(bx)) continue;
    if (o.auvent && !o.monument) halles.push(bx); else others.push(bx);
  }
  if (!halles.length) return null;
  const sample = (p, st) => {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / st));
      for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
    }
    return out;
  };
  const blocked = (x, z) => {
    if (ringIn(pts, x, z)) return true;
    for (const o of others) if (x >= o.x0 && x <= o.x1 && z >= o.z0 && z <= o.z1 && ringIn(o.p, x, z)) return true;
    return false;
  };
  const cs = sample(pts, 2);
  let best = null;
  for (const H of halles) {
    const hs = sample(H.p, 2);
    for (const [px, pz] of cs) for (const [qx, qz] of hs) {
      const L = Math.hypot(qx - px, qz - pz);
      if (L < 4 || L > 140 || (best && L >= best.L)) continue;
      const dx = (qx - px) / L, dz = (qz - pz) / L;
      let ok = true;
      for (let t = 1.5; t < L - 0.5 && ok; t += 1) {
        for (const o of [-2.6, 0, 2.6]) if (blocked(px + dx * t - dz * o, pz + dz * t + dx * o)) { ok = false; break; }
      }
      if (ok) best = { L, p: [px, pz], q: [qx, qz] };
    }
  }
  return best;
}
