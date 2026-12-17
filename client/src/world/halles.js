// VERRIÈRES DES HALLES (16/12/2026, gare de Perrache) : vue du quai, la
// sous-face d'une halle ouverte (passages.js, `b.auvent`) était un aplat
// noir à 15 m au-dessus des voies — tournée vers le bas, elle ne reçoit pas
// le soleil. On la dessine en VERRIÈRE : vitrage clair entre petits fers,
// pannes et grandes fermes de fer tous les 8 m, rangés sur le grand axe de
// la halle. Le vitrage est éclairé par le ciel (émissif réglé sur le jour),
// les fers restent sombres. Un seul maillage pour toutes les halles.
import * as THREE from 'three';

let tex = null;
function verriereTexture() {
  if (tex) return tex;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  // la case couvre 8 m × 8 m : x = le long de la halle, y = en travers
  const m = S / 8;
  g.fillStyle = '#cfdbe2';
  g.fillRect(0, 0, S, S);
  // léger voile : les vitres ne sont pas toutes aussi propres
  for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) {
    const h = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    g.fillStyle = `rgba(90,100,105,${0.04 + ((h % 97) / 97) * 0.12})`;
    g.fillRect(i * m, j * (m / 2), m, m / 2);
  }
  g.fillStyle = '#2a3035';
  for (let j = 0; j <= 16; j++) g.fillRect(0, j * (m / 2) - 1.5, S, 3); // petits fers (en travers : tous les 50 cm)
  for (let i = 0; i <= 4; i++) g.fillRect(i * 2 * m - 3, 0, 6, S); // pannes tous les 2 m
  g.fillStyle = '#1d2226';
  g.fillRect(0, 0, 14, S); g.fillRect(S - 14, 0, 14, S); // ferme principale (bords de la case)
  // arc de la ferme : treillis en croix de Saint-André
  g.strokeStyle = '#1d2226'; g.lineWidth = 4;
  for (let j = 0; j < 8; j++) {
    g.beginPath(); g.moveTo(0, j * m); g.lineTo(14, (j + 1) * m); g.moveTo(14, j * m); g.lineTo(0, (j + 1) * m); g.stroke();
  }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function axe(p) {
  const m = p.length;
  let cx = 0, cz = 0;
  for (const [x, z] of p) { cx += x; cz += z; }
  cx /= m; cz /= m;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of p) { const dx = x - cx, dz = z - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  return [Math.cos(th), Math.sin(th)];
}

// triangles de la sous-face (contour + trous déjà triangulés) : on les range
// et on calcule les UV en mètres sur le grand axe de la halle
export function addVerriere(ctx, pts, tris, all, y) {
  (ctx.hallesInfo ??= []).push({ pts, y });
  const L = (ctx.__verrieres ??= { pos: [], uv: [] });
  const [ux, uz] = axe(pts);
  for (const [a, b, c] of tris) {
    let A = all[a], B = all[b], C = all[c];
    const ny = (C.x - A.x) * (B.y - A.y) - (B.x - A.x) * (C.y - A.y);
    if (ny > 0) [B, C] = [C, B]; // normale vers le bas
    for (const V of [A, B, C]) {
      L.pos.push(V.x, y, V.y);
      L.uv.push((V.x * ux + V.y * uz) / 8, (-V.x * uz + V.y * ux) / 8);
    }
  }
}

export function buildVerrieres(ctx) {
  const L = ctx.__verrieres;
  delete ctx.__verrieres;
  if (!L?.pos.length) return 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2));
  geo.computeVertexNormals();
  const t = verriereTexture();
  const mat = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.7 });
  mat.userData.noSeason = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'halles-verrieres';
  ctx.scene.add(mesh);
  // jour : le ciel passe à travers le vitrage ; nuit : à peine un reflet
  ctx.updatables.push(() => {
    const k = 0.05 + 0.67 * (1 - Math.min(1, ctx.env?.night ?? 0));
    if (Math.abs(mat.emissiveIntensity - k) > 0.005) mat.emissiveIntensity = k;
  });
  return L.pos.length / 9;
}

// ÉCLAIRAGE DES HALLES LA NUIT (16/12/2026) : la gare était noire. Sous
// chaque verrière, une grille de luminaires suspendus (réglette + tige)
// tous les 10 m le long de la halle et 7 m en travers, et une flaque de
// lumière additive sur le quai ou le ballast dessous. Appelé APRÈS buildRail
// (le sol des voies surélevées vient de `ctx.railTopAt`). Deux
// InstancedMesh par halle (rejet hors champ par halle), allumés la nuit.
let flaqueTex = null;
function flaque() {
  if (flaqueTex) return flaqueTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  flaqueTex = new THREE.CanvasTexture(c);
  return flaqueTex;
}

function dansContour(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function buildHallesNuit(ctx, data) {
  const H = ctx.hallesInfo ?? [];
  if (!H.length) return 0;
  // réglette (dessous lumineux) + tige sombre jusqu'à la charpente (longueur
  // propre à chaque halle : une échelle étirerait aussi la réglette)
  const col = (g, c) => g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(c).flat(), 3));
  const lampGeo = (L) => {
    const fix = new THREE.BoxGeometry(1.8, 0.14, 0.32), rod = new THREE.BoxGeometry(0.04, L, 0.04);
    rod.translate(0, 0.07 + L / 2, 0);
    col(fix, [1, 0.97, 0.9]); col(rod, [0.06, 0.06, 0.06]);
    return mergeSimple([fix, rod]);
  };
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x8c9196 });
  const poolMat = new THREE.MeshBasicMaterial({ map: flaque(), color: 0xffe6b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
  let n = 0;
  for (const h of H) {
    const [ux, uz] = axe(h.pts);
    let cx = 0, cz = 0;
    for (const [x, z] of h.pts) { cx += x; cz += z; }
    cx /= h.pts.length; cz /= h.pts.length;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of h.pts) {
      const u = (x - cx) * ux + (z - cz) * uz, v = -(x - cx) * uz + (z - cz) * ux;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const spots = [];
    for (let u = u0 + 5; u < u1 - 3; u += 10) for (let v = v0 + 3.5; v < v1 - 2; v += 7) {
      const x = cx + u * ux - v * uz, z = cz + u * uz + v * ux;
      if (!dansContour(h.pts, x, z)) continue;
      let sol = ctx.railTopAt?.(x, z);
      if (!Number.isFinite(sol)) sol = ctx.terrainHeight?.(x, z) ?? 0;
      spots.push([x, z, sol]);
    }
    if (!spots.length) continue;
    const sols = spots.map((p) => p[2]).sort((a, b) => a - b);
    const yl = Math.min(h.y - 1.2, sols[sols.length >> 1] + 7.5);
    const lamps = new THREE.InstancedMesh(lampGeo(h.y - yl), lampMat, spots.length);
    const pools = new THREE.InstancedMesh(poolGeo, poolMat, spots.length);
    q.setFromAxisAngle(up, -Math.atan2(uz, ux));
    spots.forEach(([x, z, sol], i) => {
      m4.compose(new THREE.Vector3(x, yl, z), q, sc.set(1, 1, 1));
      lamps.setMatrixAt(i, m4);
      m4.compose(new THREE.Vector3(x, sol + 0.62, z), q, sc.set(9, 1, 9));
      pools.setMatrixAt(i, m4);
    });
    lamps.name = 'halles-luminaires'; pools.name = 'halles-flaques';
    lamps.computeBoundingSphere(); pools.computeBoundingSphere();
    pools.renderOrder = 2;
    ctx.scene.add(lamps, pools);
    n += spots.length;
  }
  // SOL DES HALLES PRATICABLE : sous la verrière, on marche sur les quais
  // (dessus de la dalle de quai) et sur les voies (ballast, voies surélevées
  // comprises) — on y arrive par la passerelle du centre d'échanges (dalle.js).
  // Seulement pour qui a les pieds à moins de 1,2 m sous ce sol (`ctx.solY`) :
  // la rue qui passe sous le viaduc reste la rue.
  const quais = (ctx.quaisInfo ?? []).map((q) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of q.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { ...q, x0, x1, z0, z1 };
  });
  const boites = H.map((h) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of h.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { pts: h.pts, x0, x1, z0, z1 };
  });
  const dansHalle = (x, z) => boites.some((h) => x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1 && dansContour(h.pts, x, z));
  const solHalle = (x, z) => {
    let f = ctx.railTopAt(x, z) + 0.33;
    for (const q of quais) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && dansContour(q.pts, x, z)) f = Math.max(f, q.top);
    return f;
  };
  const prev = ctx.terrainHeight;
  if (prev && ctx.railTopAt) {
    ctx.terrainHeight = (x, z) => {
      const g = prev(x, z), s = ctx.solY;
      if (s === undefined || s < -1e8) return g;
      if (!dansHalle(x, z)) return g;
      const f = solHalle(x, z);
      return f > g + 1 && f <= s + 1.2 ? f : g;
    };
    try { n && (ctx.gardeCorpsHalles = gardeCorps(ctx, data, H, { dansHalle, solHalle, prev })); } catch (e) { console.warn('garde-corps des halles :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  }
  ctx.updatables.push(() => {
    const nt = Math.min(1, Math.max(0, (ctx.env?.night ?? 0) * 1.5 - 0.2));
    lampMat.color.setScalar(0.55 + 1.4 * nt);
    poolMat.opacity = 0.42 * nt;
    poolMat.visible = nt > 0.01;
  });
  return n;
}

// GARDE-CORPS DES HALLES (17/12/2026) : le sol des halles surélevées
// (quais et ballast, à ~7 m à Perrache) s'arrêtait au bord du contour — un
// pas de trop et on tombait dans la rue. Le long de chaque contour, tous les
// mètres : sol dedans (`solHalle`), sol dehors (toute la chaîne de
// `terrainHeight` avec les pieds à ce niveau : dalle, passerelle, autre
// halle). Plus d'un mètre de vide → garde-corps d'acier (montants tous les
// 2 m, lisse, sous-lisse, plinthe ; collider `seg`). Là où une voie sort de
// la halle, le garde-corps s'arrête à 1,7 m de l'axe (le train passe) et un
// collider ferme la brèche au niveau du quai seulement, signalée par deux
// panneaux « ACCÈS INTERDIT ». Un maillage par halle.
const PAS = 1, H_GC = 1.1, MARGE_VOIE = 1.7;
let panneauTex = null;
function panneau() {
  if (panneauTex) return panneauTex;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f2ee'; g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#c8102e'; g.fillRect(0, 0, 128, 30);
  g.fillStyle = '#fff'; g.font = 'bold 19px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('DANGER', 64, 16);
  g.fillStyle = '#1b1b1b'; g.font = 'bold 15px sans-serif';
  g.fillText('ACCÈS', 64, 48); g.fillText('INTERDIT', 64, 66);
  g.font = '10px sans-serif'; g.fillText('voies électrifiées', 64, 86);
  panneauTex = new THREE.CanvasTexture(c);
  panneauTex.colorSpace = THREE.SRGBColorSpace;
  return panneauTex;
}

// voie la plus proche : distance à l'axe et direction (null au-delà de `r`)
function voiesProches(rails, r) {
  const C = 20, grid = new Map();
  for (const w of rails ?? []) {
    if (w.t) continue;
    for (let i = 0; i + 3 < w.p.length; i += 2) {
      const s = [w.p[i], w.p[i + 1], w.p[i + 2], w.p[i + 3]];
      for (let x = Math.floor((Math.min(s[0], s[2]) - r) / C); x <= Math.floor((Math.max(s[0], s[2]) + r) / C); x++)
        for (let z = Math.floor((Math.min(s[1], s[3]) - r) / C); z <= Math.floor((Math.max(s[1], s[3]) + r) / C); z++) {
          const k = x * 100003 + z;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(s);
        }
    }
  }
  return (x, z) => {
    let best = null;
    for (const s of grid.get(Math.floor(x / C) * 100003 + Math.floor(z / C)) ?? []) {
      const ex = s[2] - s[0], ez = s[3] - s[1], l2 = ex * ex + ez * ez || 1;
      const t = Math.max(0, Math.min(1, ((x - s[0]) * ex + (z - s[1]) * ez) / l2));
      const d = Math.hypot(s[0] + ex * t - x, s[1] + ez * t - z);
      if (d < r && (!best || d < best.d)) { const l = Math.sqrt(l2); best = { d, ux: ex / l, uz: ez / l }; }
    }
    return best;
  };
}

function gardeCorps(ctx, data, H, { dansHalle, solHalle, prev }) {
  const voie = voiesProches(data?.rails, MARGE_VOIE);
  const acier = new THREE.MeshLambertMaterial({ color: 0x3d4a45 });
  const pMat = new THREE.MeshLambertMaterial({ map: panneau() });
  const stats = { metres: 0, breches: 0, brecheMax: 0, panneaux: 0, triangles: 0 };
  const solDehors = (x, z, f) => {
    const s = ctx.solY;
    ctx.solY = f;
    try { return ctx.terrainHeight(x, z); } finally { ctx.solY = s; }
  };
  const col = (ax, az, bx, bz, y0, y1) => ctx.colliders.push({ minX: Math.min(ax, bx) - 0.15, maxX: Math.max(ax, bx) + 0.15, minZ: Math.min(az, bz) - 0.15, maxZ: Math.max(az, bz) + 0.15, minY: y0, maxY: y1, seg: [ax, az, bx, bz] });
  for (const h of H) {
    const pts = h.pts, geos = [], pans = [];
    // pièce : [x, z, sol, type] tous les mètres ; type 1 = garde-corps, 2 = brèche de voie
    const morceaux = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L;
      let nx = -dz, nz = dx; // normale vers l'intérieur
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (!dansContour(pts, mx + nx * 0.5, mz + nz * 0.5)) { nx = -nx; nz = -nz; }
      const k = Math.max(1, Math.round(L / PAS));
      let run = null;
      const close = () => { if (run && run.pts.length > 1) morceaux.push(run); run = null; };
      for (let j = 0; j <= k; j++) {
        const t = j / k, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const ix = x + nx * 0.6, iz = z + nz * 0.6, ox = x - nx * 0.6, oz = z - nz * 0.6;
        const f = solHalle(ix, iz);
        let type = 0;
        if (f > prev(ix, iz) + 1 && !dansHalle(ox, oz) && solDehors(ox, oz, f) < f - 1) {
          // voie qui SORT de la halle : brèche ; voie qui LONGE le bord : le
          // garde-corps reste s'il laisse passer la caisse (1,5 m de l'axe)
          const v = voie(x, z);
          type = v && (Math.abs(v.ux * dx + v.uz * dz) < 0.85 || v.d < 1.5) ? 2 : 1;
        }
        if (!run || run.type !== type) {
          // le point de jonction appartient aux deux tronçons
          const last = run?.pts[run.pts.length - 1];
          close();
          run = { type, pts: last ? [last] : [], nx, nz };
        }
        run.pts.push([x, z, f]);
      }
      close();
    }
    for (const r of morceaux) {
      if (r.type === 0) continue;
      const p = r.pts;
      if (r.type === 2) {
        const [ax, az, fa] = p[0], [bx, bz, fb] = p[p.length - 1], f = Math.max(fa, fb);
        col(ax, az, bx, bz, f - 0.4, f + 2.4);
        stats.breches++;
        stats.brecheMax = Math.max(stats.brecheMax, Math.round(Math.hypot(bx - ax, bz - az)));
        continue;
      }
      // tronçons fusionnés tant que le sol ne change pas (même côté : alignés)
      const tr = [];
      for (let j = 0; j + 1 < p.length; j++) {
        const f = Math.max(p[j][2], p[j + 1][2]), l = tr[tr.length - 1];
        if (l && Math.abs(l[4] - f) < 0.03) { l[2] = p[j + 1][0]; l[3] = p[j + 1][1]; } else tr.push([p[j][0], p[j][1], p[j + 1][0], p[j + 1][1], f]);
      }
      for (const [ax, az, bx, bz, f] of tr) {
        const L = Math.hypot(bx - ax, bz - az);
        if (L < 0.05) continue;
        const yaw = Math.atan2(bx - ax, bz - az);
        const cx = (ax + bx) / 2, cz = (az + bz) / 2;
        for (const [w, hh, y, dy] of [[0.06, 0.06, H_GC, 0], [0.04, 0.04, 0.55, 0], [0.02, 0.16, 0.12, 0]]) {
          const g = new THREE.BoxGeometry(w, hh, L + 0.04);
          g.rotateY(yaw); g.translate(cx, f + y + dy, cz);
          geos.push(g);
        }
        stats.metres += L;
      }
      // montants tous les 2 m (+ les deux bouts)
      for (let j = 0; j < p.length; j += 2) {
        const [x, z, f] = p[j];
        const g = new THREE.BoxGeometry(0.06, H_GC, 0.06);
        g.translate(x, f + H_GC / 2, z);
        geos.push(g);
      }
      const [ex, ez, ef] = p[p.length - 1];
      if ((p.length - 1) % 2) { const g = new THREE.BoxGeometry(0.06, H_GC, 0.06); g.translate(ex, ef + H_GC / 2, ez); geos.push(g); }
      // collisions par tronçons de 4 m (au-dessus du garde-corps : on ne le saute pas)
      for (let j = 0; j + 1 < p.length; j += 4) {
        const e = Math.min(p.length - 1, j + 4);
        const f = Math.max(p[j][2], p[e][2]);
        col(p[j][0], p[j][1], p[e][0], p[e][1], f - 0.4, f + 2.4);
      }
    }
    // panneaux de part et d'autre de chaque brèche de voie
    for (let i = 0; i < morceaux.length; i++) {
      const r = morceaux[i];
      if (r.type !== 2) continue;
      for (const [x, z, f] of [r.pts[0], r.pts[r.pts.length - 1]]) {
        const tx = x + r.nx * 0.12, tz = z + r.nz * 0.12;
        if (pans.some(([px, pz]) => Math.hypot(px - tx, pz - tz) < 2)) continue;
        pans.push([tx, tz, f, Math.atan2(r.nx, r.nz)]);
      }
    }
    if (geos.length) {
      const m = new THREE.Mesh(mergeSimpleNoCol(geos), acier);
      m.name = 'halles-garde-corps';
      stats.triangles += m.geometry.index.count / 3;
      m.castShadow = false;
      ctx.scene.add(m);
    }
    if (pans.length) {
      const pg = [];
      // le dos et le mât prennent le blanc du bas de l'affiche
      const blanc = (g) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.1, 0.03); return g; };
      for (const [x, z, f, yaw] of pans) {
        const sx = Math.sin(yaw), sz = Math.cos(yaw);
        const plaque = new THREE.PlaneGeometry(0.6, 0.45);
        plaque.rotateY(yaw); plaque.translate(x, f + 1.45, z);
        const dos = blanc(new THREE.PlaneGeometry(0.6, 0.45));
        dos.rotateY(yaw + Math.PI); dos.translate(x - sx * 0.01, f + 1.45, z - sz * 0.01);
        const mat = blanc(new THREE.BoxGeometry(0.05, 1.7, 0.05));
        mat.translate(x - sx * 0.04, f + 0.85, z - sz * 0.04);
        pg.push(plaque, dos, mat);
      }
      const m = new THREE.Mesh(mergeSimpleNoCol(pg), pMat);
      m.name = 'halles-panneaux';
      ctx.scene.add(m);
      stats.panneaux += pans.length;
    }
  }
  stats.metres = Math.round(stats.metres);
  return stats;
}

function mergeSimpleNoCol(gs) {
  const pos = [], nor = [], uvs = [], idx = [];
  let off = 0;
  for (const g of gs) {
    const a = g.attributes;
    pos.push(...a.position.array); nor.push(...a.normal.array); uvs.push(...a.uv.array);
    for (const i of g.index.array) idx.push(i + off);
    off += a.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function mergeSimple(gs) {
  const pos = [], nor = [], col = [], idx = [];
  let off = 0;
  for (const g of gs) {
    const a = g.attributes;
    pos.push(...a.position.array); nor.push(...a.normal.array); col.push(...a.color.array);
    for (const i of g.index.array) idx.push(i + off);
    off += a.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
