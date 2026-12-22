import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ashlarTexture } from './monuments.js';
import { lyonXZ } from './squares.js';

// LES PENTES (ville OSM, vrai relief) : ce qui fait gravir Lyon à pied.
//   - Escaliers : chaque `highway=steps` OSM (data.steps, tools/fetch-osm.mjs)
//     devient un vrai escalier de pierre posé sur la pente — marches de
//     ~16 cm, paliers, limons et main courante. À défaut (ancien JSON), les
//     tronçons de voies piétonnes très raides en reçoivent un.
//   - Montée de la Grande-Côte : en haut de la montée pavée, le jardin en
//     terrasses (murs de soutènement, pelouses, escalier central) et le
//     balcon-panorama sur la Presqu'île et Fourvière.
// On marche VRAIMENT sur les marches : ctx.terrainHeight renvoie la hauteur
// de la marche dans l'emprise des escaliers et des terrasses (comme le
// tablier des ponts), sans un seul collider de plus.

const RISE = 0.16;      // hauteur de marche (m jeu)
const LANDING = 10;     // un palier toutes les N marches
const STONE = 0xd6cbb4;
const STEP_STONE = 0xc4b9a2;

// Index spatial des emprises praticables (segments épais à hauteur fixe)
// (15/12/2026) clé NUMÉRIQUE et cadre englobant : `at` est appelé des
// millions de fois au chargement (ctx.terrainHeight) — la clé texte
// « i,j » coûtait ~2,5 s sur un PC moyen
function makeIndex() {
  const C = 4, cells = new Map();
  const items = [];
  const key = (i, j) => (i + 32768) * 65536 + (j + 32768);
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  return {
    add(it) {
      items.push(it);
      const r = it.half + 0.5;
      const x0 = Math.floor((Math.min(it.ax, it.bx) - r) / C), x1 = Math.floor((Math.max(it.ax, it.bx) + r) / C);
      const z0 = Math.floor((Math.min(it.az, it.bz) - r) / C), z1 = Math.floor((Math.max(it.az, it.bz) + r) / C);
      bx0 = Math.min(bx0, x0 * C); bx1 = Math.max(bx1, (x1 + 1) * C);
      bz0 = Math.min(bz0, z0 * C); bz1 = Math.max(bz1, (z1 + 1) * C);
      for (let i = x0; i <= x1; i++) {
        for (let j = z0; j <= z1; j++) {
          const k = key(i, j);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(it);
        }
      }
    },
    // hauteur du sol praticable en (x, z), ou null
    at(x, z) {
      if (x < bx0 || x > bx1 || z < bz0 || z > bz1) return null;
      const list = cells.get(key(Math.floor(x / C), Math.floor(z / C)));
      if (!list) return null;
      let best = null;
      for (const it of list) {
        if (it.rect) {
          if (x >= it.rect[0] && x <= it.rect[1] && z >= it.rect[2] && z <= it.rect[3]) best = Math.max(best ?? -Infinity, it.y);
          continue;
        }
        const ex = it.bx - it.ax, ez = it.bz - it.az;
        const l2 = ex * ex + ez * ez || 1;
        const t = ((x - it.ax) * ex + (z - it.az) * ez) / l2;
        if (t < 0 || t > 1) continue;
        const d = Math.hypot(it.ax + ex * t - x, it.az + ez * t - z);
        if (d <= it.half) best = Math.max(best ?? -Infinity, it.y);
      }
      return best;
    },
    get size() { return items.length; },
  };
}

// Pièce orientée : boîte de longueur `len` le long de (ax, az), largeur w,
// du sol y0 au dessus y1, centrée en (cx, cz)
function slab(len, w, y0, y1, cx, cz, ax, az) {
  const g = new THREE.BoxGeometry(len, Math.max(0.02, y1 - y0), w);
  g.rotateY(-Math.atan2(az, ax));
  g.translate(cx, (y0 + y1) / 2, cz);
  return g;
}

/**
 * Escalier drapé sur la pente le long d'une polyligne [[x, z], …].
 * Remplit `parts` (géométries par matériau) et `idx` (sol praticable).
 * Renvoie { climb, len, top: [x, z] } ou null si la pente est trop douce.
 */
function stairway(ground, pts, width, parts, idx, { minClimb = 0.8, cheeks = true } = {}) {
  // ré-échantillonnage tous les 0,45 m le long du tracé
  const S = [];
  const corner = []; // échantillons posés sur un COUDE du tracé (> 25°)
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[i + 1];
    const l = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.ceil(l / 0.45));
    for (let k = i ? 1 : 0; k <= n; k++) {
      S.push([x1 + ((x2 - x1) * k) / n, z1 + ((z2 - z1) * k) / n]);
      let c = false;
      if (k === n && i + 2 < pts.length) {
        const [x3, z3] = pts[i + 2];
        const l2 = Math.hypot(x3 - x2, z3 - z2);
        c = l > 0.01 && l2 > 0.01 && ((x2 - x1) * (x3 - x2) + (z2 - z1) * (z3 - z2)) / (l * l2) < Math.cos(0.44);
      }
      corner.push(c);
    }
  }
  if (S.length < 3) return null;
  let y = S.map(([x, z]) => ground(x, z));
  // on monte toujours : le bas de l'escalier en premier
  if (y[0] > y[y.length - 1]) { S.reverse(); y.reverse(); corner.reverse(); }
  const climb = y[y.length - 1] - y[0];
  if (climb < minClimb) return null;
  // profil lissé et monotone, jamais SOUS le sol (le lissage creusait les
  // bosses : les marches disparaissaient dans l'herbe) — marge de 15 cm
  // pour le maillage du terrain, plus grossier que la fonction de hauteur
  const raw = y.slice();
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i + 1 < y.length; i++) y[i] = (y[i - 1] + y[i] * 2 + y[i + 1]) / 4;
  for (let i = 0; i < y.length; i++) {
    const [x, z] = S[i];
    y[i] = Math.max(y[i], raw[i], ground(x - 1, z), ground(x + 1, z), ground(x, z - 1), ground(x, z + 1)) + 0.25;
  }
  for (let i = 1; i < y.length; i++) y[i] = Math.max(y[i], y[i - 1]);
  // LARGEUR LIBRE (22/12/2026, capture de Polo) : dans une pente en travers, le sol et
  // ses pavés passaient PAR-DESSUS la moitié de la volée, et le limon ressortait plus
  // loin en lame isolée. Chaque côté s'arrête où le sol dépasse la marche (valeur tenue
  // par la plupart des marches, 70 cm au moins ; 20 cm de marge : la marche retarde sur
  // le profil et les pavés sont posés sur le sol) ; `off` = décalage du milieu.
  const libre = (s) => {
    const r = [];
    for (let i = 1; i + 1 < S.length; i++) {
      const dx = S[i + 1][0] - S[i - 1][0], dz = S[i + 1][1] - S[i - 1][1], l = Math.hypot(dx, dz) || 1;
      let d = 0.6;
      while (d < width / 2 && ground(S[i][0] - (dz / l) * s * (d + 0.2), S[i][1] + (dx / l) * s * (d + 0.2)) < y[i] - 0.2) d += 0.2;
      r.push(Math.min(d, width / 2));
    }
    r.sort((a, b) => a - b);
    return Math.max(0.7, r[Math.floor(r.length * 0.1)] ?? width / 2);
  };
  const gM = libre(-1), gP = libre(1), off = (gP - gM) / 2;
  width = gM + gP;
  // marches : une contremarche dès que le profil dépasse le niveau courant
  const half = width / 2;
  let level = y[0], start = 0, count = 0;
  const treads = [];
  for (let i = 1; i < S.length; i++) {
    const last = i === S.length - 1;
    // coude du tracé : la marche s'arrête là (palier), sinon elle coupait
    // l'angle en dalle de biais (17/12/2026, capture de Polo)
    if (corner[i] && !last && y[i] - level < RISE && i > start) {
      treads.push([start, i, level]);
      start = i;
      continue;
    }
    if (y[i] - level >= RISE || last) {
      treads.push([start, i, level]);
      const n = Math.max(1, Math.floor((y[i] - level) / RISE));
      level += n * RISE;
      count++;
      // palier : la marche suivante est plus longue (on « saute » un pas)
      start = i;
      if (count % LANDING === 0 && i + 3 < S.length) { i += 2; }
    }
  }
  let len = 0;
  for (const [a, b, lv] of treads) {
    const [xa, za] = S[a], [xb, zb] = S[b];
    const l = Math.hypot(xb - xa, zb - za);
    if (l < 0.05) continue;
    len += l;
    const ax = (xb - xa) / l, az = (zb - za) / l;
    const px = -az * off, pz = ax * off; // milieu de la volée
    const cx = (xa + xb) / 2 + px, cz = (za + zb) / 2 + pz;
    const gLow = Math.min(ground(xa, za), ground(xb, zb), ground(xa + px - az * half, za + pz + ax * half), ground(xa + px + az * half, za + pz - ax * half));
    // bloc de la marche (+ nez de marche qui déborde de 3 cm)
    parts.step.push(slab(l + 0.06, width, gLow - 0.5, lv, cx, cz, ax, az));
    idx.add({ ax: xa + px, az: za + pz, bx: xb + px, bz: zb + pz, half, y: lv });
  }
  // limons de pierre de part et d'autre : rampants continus (une pièce
  // inclinée toutes les ~8 marches au lieu d'un bloc par marche ; moins quand la
  // volée tourne : la corde s'écartait des marches, on voyait les pavés entre deux)
  if (cheeks) {
    const droit = (t, e) => {
      const [x0, z0] = S[treads[t][0]], [x1, z1] = S[treads[e][0]], l = Math.hypot(x1 - x0, z1 - z0) || 1;
      for (let i = t + 1; i < e; i++) { const [x, z] = S[treads[i][0]]; if (Math.abs((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / l > 0.08) return false; }
      return true;
    };
    for (let t = 0, pas = 8; t < treads.length; t += pas) {
      pas = 8;
      while (pas > 1 && !droit(t, Math.min(treads.length - 1, t + pas))) pas--;
      const a = treads[t], b = treads[Math.min(treads.length - 1, t + pas)];
      const [xa, za] = S[a[0]], [xb, zb] = S[b === a ? a[1] : b[0]];
      const ya = a[2] + 0.45, yb = (b === a ? a[2] : b[2]) + 0.45;
      const l = Math.hypot(xb - xa, zb - za);
      if (l < 0.2) continue;
      const ax = (xb - xa) / l, az = (zb - za) / l;
      const tilt = Math.atan2(yb - ya, l);
      for (const s of [-1, 1]) {
        const ox = -az * (off + s * (half + 0.15)), oz = ax * (off + s * (half + 0.15));
        const g = new THREE.BoxGeometry(Math.hypot(l, yb - ya) + 0.3, 1.6, 0.3);
        g.translate(0, -0.8, 0);
        g.rotateZ(tilt);
        g.rotateY(-Math.atan2(az, ax));
        g.translate((xa + xb) / 2 + ox, (ya + yb) / 2, (za + zb) / 2 + oz);
        parts.stone.push(g);
      }
    }
  }
  // main courante sur un côté : points au départ de chaque marche, décalés
  // côté gauche de la marche ; on la COUPE aux coudes (au-delà de 30°) — avant,
  // un tube joignait des points à 3 marches d'écart et traversait l'escalier
  // en diagonale à chaque lacet (17/12/2026, capture de Polo). Les tronçons
  // alignés sont fusionnés (peu de tubes).
  const rail = [];
  for (const [a, b, lv] of treads) {
    const [xa, za] = S[a], [xb, zb] = S[b];
    const l = Math.hypot(xb - xa, zb - za) || 1;
    const dx = (xb - xa) / l, dz = (zb - za) / l;
    rail.push({ x: xa - dz * (off + half - 0.1), y: lv + 1.0, z: za + dx * (off + half - 0.1), dx, dz });
  }
  const tube = (a, b) => {
    const d = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z);
    const l = d.length();
    if (l < 0.1) return;
    const g = new THREE.CylinderGeometry(0.035, 0.035, l, 4, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.iron.push(g);
  };
  const post = (a) => {
    const g = new THREE.CylinderGeometry(0.03, 0.03, 1.0, 4, 1, true);
    g.translate(a.x, a.y - 0.5, a.z);
    parts.iron.push(g);
  };
  let run = 0, lastPost = -9;
  for (let i = 1; i <= rail.length; i++) {
    const turn = i < rail.length && rail[i].dx * rail[i - 1].dx + rail[i].dz * rail[i - 1].dz < Math.cos(0.52);
    const far = i < rail.length && Math.hypot(rail[i].x - rail[i - 1].x, rail[i].z - rail[i - 1].z) > 3.5;
    // fin d'une volée droite : un tube de run à i − 1, poteaux aux bouts
    if (i === rail.length || turn || far || i - run >= 8) {
      if (i - 1 > run) {
        tube(rail[run], rail[i - 1]);
        if (run - lastPost >= 4) { post(rail[run]); lastPost = run; }
        post(rail[i - 1]); lastPost = i - 1;
      }
      run = turn || far ? i : i - 1;
    }
  }
  const [xe, ze] = S[S.length - 1];
  return { climb, len, top: [xe, ze], bottom: S[0] };
}

// Jardin en terrasses en haut de la montée de la Grande-Côte : rect
// [x0, x1] × [z0, z1] (le bas au sud, z1), étagé du bas vers le haut (nord)
function terraceGarden(ground, rect, parts, idx, n = 5) {
  const [x0, x1, z0, z1] = rect;
  const cxm = (x0 + x1) / 2;
  const depth = (z1 - z0) / n;
  let prevTop = null;
  const levels = [];
  for (let k = 0; k < n; k++) {
    // terrasse k : du sud (k = 0, en bas) au nord
    const za = z1 - (k + 1) * depth, zb = z1 - k * depth;
    let top = -Infinity, low = Infinity;
    for (let x = x0; x <= x1; x += 2) {
      for (let z = za; z <= zb; z += 2) {
        const h = ground(x, z);
        top = Math.max(top, h); low = Math.min(low, h);
      }
    }
    top += 0.25; // remblai : la pelouse passe partout au-dessus du sol
    if (prevTop != null) top = Math.max(top, prevTop + 0.6);
    levels.push({ za, zb, top, low });
    // massif de terre + pelouse (bande de gravier au pied du mur suivant)
    parts.lawn.push(slab(x1 - x0 - 3.6, zb - za - 1.6, low - 1, top, cxm, (za + zb) / 2 + 0.3, 1, 0));
    parts.gravel.push(slab(x1 - x0, 1.6, low - 1, top + 0.02, cxm, za + 0.8, 1, 0));
    parts.gravel.push(slab(x1 - x0, zb - za, low - 1.2, top - 0.02, cxm, (za + zb) / 2, 1, 0));
    // mur de soutènement au sud de la terrasse (face à la pente), couronné
    // d'une tablette, et murs latéraux
    const wallBase = prevTop ?? (low - 0.6);
    parts.stone.push(slab(x1 - x0 + 0.6, 0.6, Math.min(wallBase, low) - 1, top + 0.55, cxm, zb, 1, 0));
    parts.cap.push(slab(x1 - x0 + 0.8, 0.8, top + 0.55, top + 0.68, cxm, zb, 1, 0));
    for (const xs of [x0, x1]) parts.stone.push(slab(zb - za, 0.6, low - 1, top + 0.4, xs, (za + zb) / 2, 0, 1));
    idx.add({ rect: [x0, x1, za, zb], ax: x0, az: za, bx: x1, bz: zb, half: 0, y: top });
    prevTop = top;
  }
  return levels;
}

// Pentes de la ville OSM. À appeler APRÈS le maillage du sol, les rues et
// les bâtiments (colliders), avant les arbres.
export function buildPentes(ctx, data) {
  if (!ctx.hasRelief) return;
  const natural = ctx.terrainHeight;
  const ground = (x, z) => Math.max(0, natural(x, z));
  const idx = makeIndex();
  const parts = { step: [], stone: [], cap: [], iron: [], lawn: [], gravel: [], wall: [] };
  const scale = data.scale ?? 0.5;

  // --- Montée de la Grande-Côte : jardin en terrasses + panorama
  const gc = ctx.grandeCote;
  if (gc) {
    const [x0, x1, z0, z1] = gc.rect;
    const levels = terraceGarden(ground, gc.rect, parts, idx);
    // escalier central qui relie les terrasses (une volée par mur)
    const xm = (x0 + x1) / 2;
    for (let k = 0; k < levels.length; k++) {
      const L = levels[k], below = k ? levels[k - 1].top : ground(xm, z1 + 2);
      const n = Math.max(2, Math.ceil((L.top - below) / RISE));
      const run = n * 0.34;
      for (let i = 0; i < n; i++) {
        const y = below + ((i + 1) * (L.top - below)) / n;
        const za = L.zb + run - (i + 1) * 0.34, zb = L.zb + run - i * 0.34;
        parts.step.push(slab(3.2, zb - za + 0.04, Math.min(below, L.low) - 1, y, xm, (za + zb) / 2, 1, 0));
        idx.add({ rect: [xm - 1.6, xm + 1.6, za, zb], ax: xm, az: za, bx: xm, bz: zb, half: 0, y });
      }
    }
    // balcon-panorama au sommet : dallage, balustrade face au sud
    const top = levels[levels.length - 1].top;
    for (let x = x0 + 0.6; x <= x1 - 0.6; x += 0.45) {
      const b = new THREE.CylinderGeometry(0.07, 0.09, 0.62, 6);
      b.translate(x, top + 0.31 + 0.55, levels[levels.length - 1].zb - 0.1);
      parts.cap.push(b);
    }
    parts.cap.push(slab(x1 - x0, 0.3, top + 1.17, top + 1.29, xm, levels[levels.length - 1].zb - 0.1, 1, 0));
    // table d'orientation au centre du belvédère
    const tz = (levels[levels.length - 1].za + levels[levels.length - 1].zb) / 2;
    const ped = new THREE.CylinderGeometry(0.45, 0.6, 1.0, 10);
    ped.translate(xm, top + 0.5, tz);
    parts.stone.push(ped);
    const tab = new THREE.CylinderGeometry(0.8, 0.8, 0.08, 20);
    tab.rotateX(-0.35);
    tab.translate(xm, top + 1.05, tz);
    parts.iron.push(tab);
    ctx.pois?.push({ id: 'grande-cote', nom: 'Montée de la Grande-Côte (panorama)', emoji: '🌄', x: xm, z: tz });
    ctx.interactables?.push({
      x: xm, z: tz, r: 2.5, label: 'E — Table d\'orientation',
      action: () => ctx.notify?.('🌄 Face à toi : la Presqu\'île, Fourvière et sa basilique, et par beau temps le Mont Blanc. Les canuts montaient ça tous les jours, gone !'),
    });
  }

  // --- Escaliers OSM (ou, à défaut, voies piétonnes très raides)
  const named = new Set();
  let nStairs = 0;
  const stairsSrc = Array.isArray(data.steps) && data.steps.length
    ? data.steps.map((s) => ({ p: s.p, w: Math.max(2, Math.min(5, s.w ?? 2.4)), n: s.n }))
    : data.roads.filter((r) => r.w === 4.5).map((r) => ({ p: r.p, w: 3.2, steepOnly: true }));
  const inGarden = (x, z) => gc && x > gc.rect[0] - 2 && x < gc.rect[1] + 2 && z > gc.rect[2] - 2 && z < gc.rect[3] + 2;
  for (const st of stairsSrc) {
    const pts = [];
    for (let i = 0; i + 1 < st.p.length; i += 2) pts.push([st.p[i], st.p[i + 1]]);
    if (pts.length < 2 || pts.some(([x, z]) => inGarden(x, z))) continue;
    // voies piétonnes : seulement les tronçons à plus de 18 % de pente
    const runs = [];
    if (st.steepOnly) {
      let cur = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const [xa, za] = pts[i], [xb, zb] = pts[i + 1];
        const l = Math.hypot(xb - xa, zb - za);
        const steep = l > 2 && Math.abs(ground(xb, zb) - ground(xa, za)) / l > 0.18;
        if (steep) { if (!cur.length) cur.push(pts[i]); cur.push(pts[i + 1]); }
        else if (cur.length) { runs.push(cur); cur = []; }
      }
      if (cur.length) runs.push(cur);
    } else runs.push(pts);
    for (const run of runs) {
      if (run.some(([x, z]) => ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z))) continue;
      const r = stairway(ground, run, st.w, parts, idx, { minClimb: st.steepOnly ? 1.2 : 0.5 });
      if (!r) continue;
      nStairs++;
      // sur la carte : les montées et traboules seulement (une notification
      // par escalier nommé noyait l'écran en traversant les pentes)
      if (st.n && !named.has(st.n) && /^(mont[ée]e|.*traboule)/i.test(st.n) && r.climb > 2) {
        named.add(st.n);
        ctx.pois?.push({ id: 'escalier-' + st.n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\W+/g, '-'), nom: st.n, emoji: '🪜', x: r.bottom[0], z: r.bottom[1] });
      }
    }
  }

  // --- Maillages (un par matériau)
  const stoneTex = ashlarTexture();
  const mats = {
    step: new THREE.MeshLambertMaterial({ color: STEP_STONE, map: stoneTex }),
    stone: new THREE.MeshLambertMaterial({ color: STONE, map: stoneTex }),
    wall: new THREE.MeshLambertMaterial({ color: 0xc9bda3, map: stoneTex }),
    cap: new THREE.MeshLambertMaterial({ color: 0xe6dcc6 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2b2f33, metalness: 0.7, roughness: 0.45 }),
    lawn: new THREE.MeshLambertMaterial({ color: 0x5a8a45 }),
    gravel: new THREE.MeshLambertMaterial({ color: 0xc9bfa6 }),
  };
  mats.lawn.userData.noSeason = true;
  for (const [key, geos] of Object.entries(parts)) {
    if (!geos.length) continue;
    const prepared = geos.map((g) => {
      const ng = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal') ng.deleteAttribute(k);
      return ng;
    });
    const geo = mergeGeometries(prepared);
    // UV en mètres projetées selon la face (pierre de taille à l'échelle)
    const p = geo.attributes.position, nrm = geo.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(nrm.getX(i)), ny = Math.abs(nrm.getY(i)), nz = Math.abs(nrm.getZ(i));
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (ny > 0.7) { uv[i * 2] = x / 3; uv[i * 2 + 1] = z / 3; }
      else if (nx > nz) { uv[i * 2] = z / 3; uv[i * 2 + 1] = y / 3; }
      else { uv[i * 2] = x / 3; uv[i * 2 + 1] = y / 3; }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.castShadow = key !== 'lawn' && key !== 'gravel';
    mesh.receiveShadow = true;
    mesh.name = 'pentes-' + key;
    ctx.scene.add(mesh);
  }

  // --- On marche sur les marches et les terrasses
  ctx.pentesCovers = (x, z) => idx.at(x, z) != null;
  if (idx.size) {
    ctx.terrainHeight = (x, z) => {
      const h = idx.at(x, z);
      return h ?? natural(x, z);
    };
  }
  ctx.pentesStats = { stairs: nStairs, named: named.size, walls: parts.wall.length };
  return ctx.pentesStats;
}

// Emprise du jardin de la Grande-Côte (à réserver AVANT les bâtiments OSM) :
// en haut de la montée, entre la montée pavée et la rue transversale
export function planGrandeCote(scale = 0.5) {
  const [x, z] = lyonXZ(45.77245, 4.83246, scale); // milieu du jardin
  const K = scale / 0.5; // gabarit réglé à l'échelle 0,5
  const rect = [x - 15 * K, x + 15 * K, z - 24 * K, z + 26 * K];
  return { rect, reserve: { minX: rect[0] - 1, maxX: rect[1] + 1, minZ: rect[2] - 1, maxZ: rect[3] + 1 } };
}
