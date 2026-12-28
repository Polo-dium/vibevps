import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHuman } from './human.js';
import { swapForAvatar } from './avatars.js';
import { makeGlowSprite } from './utils.js';
import { donnerVisage } from './visages.js';
import { PATRON_LINES } from './bouchon.js';
import { MARQUES, TITRE, dessinerAtlas } from './restoAtlas.js';

// LE BOUCHON DES GONES, POUR DE VRAI (23/12/2026, demande de Polo) : en bas de
// la montée du Chemin Neuf, à l'angle des rues de la Bombarde et Tramassac, le
// REZ-DE-CHAUSSÉE de l'immeuble OSM est ouvert : devanture, vitres, une porte par
// où l'on entre à pied (ni téléportation ni chargement), Dédé derrière son
// comptoir. Nom et décor inventés : aucune enseigne réelle.
//
//  - markBouchon(data), AVANT les immeubles : `b.resto`. buildOsmBuildings garde
//    ses étages, son toit, ses balcons, ne pose rien sous le 1er étage et range
//    l'emprise dans `ctx.bouchonResto`.
//  - buildRestoBouchon(ctx) : façades du bas, salle, sol, obstacles, personnages.
//    Repère de la salle : origine au coin de la rue, u le long de la rue
//    Tramassac (vers le sud), w vers l'intérieur, y depuis le sol de la salle.
//  - emprise introuvable (autre carte) : rien, et main.js garde la guinguette.
//
// Rendu : un atlas peint, trois maillages (dedans éclairé à la main, dehors au
// soleil, vitres). La salle n'est dessinée qu'à moins de VU mètres.

const COIN = [-450.4, -455]; // l'angle des deux rues, en mètres du jeu
const EP = 0.35;             // épaisseur des murs
const VU = 75;
const LARG = 8.8;            // profondeur de la salle depuis la rue Tramassac
const DROIT = 0.12;          // sin de l'écart toléré entre deux tronçons d'une même façade

const dedansPoly = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [d, e] = p[j];
    if ((b > z) !== (e > z) && x < ((d - a) * (z - b)) / (e - b) + a) c = !c;
  }
  return c;
};

// Les deux façades qui partent du coin : [longueur, direction] vers l'ouest de l'îlot et vers le nord
export function facades(pts) {
  let k = -1, best = 4;
  pts.forEach(([x, z], i) => { const d = Math.hypot(x - COIN[0], z - COIN[1]); if (d < best) { best = d; k = i; } });
  if (k < 0) return null;
  const suivre = (sens) => {
    const n = pts.length, o = pts[k];
    let i = (k + sens + n) % n;
    const d0 = [pts[i][0] - o[0], pts[i][1] - o[1]], l0 = Math.hypot(...d0);
    for (let e = 0; e < n; e++) {
      const s = (i + sens + n) % n, v = [pts[s][0] - pts[i][0], pts[s][1] - pts[i][1]], l = Math.hypot(...v);
      const croix = (d0[0] * v[1] - d0[1] * v[0]) / (l0 * l), dot = d0[0] * v[0] + d0[1] * v[1];
      if (Math.abs(croix) > DROIT || dot < 0) break;
      i = s;
    }
    const d = [pts[i][0] - o[0], pts[i][1] - o[1]], l = Math.hypot(...d);
    return { l, d: [d[0] / l, d[1] / l] };
  };
  const a = suivre(1), b = suivre(-1);
  const ouest = a.d[1] > b.d[1] ? a : b, nord = ouest === a ? b : a; // l'une descend au sud, l'autre part à l'est
  if (ouest.l < 11.5 || nord.l < 11 || ouest.d[1] < 0.7 || nord.d[0] < 0.6) return null;
  return { o: pts[k], ouest, nord };
}

export function markBouchon(data) {
  for (const b of data.buildings) {
    if (b.monument || b.auvent || b.pilotis) continue;
    if (Math.abs(b.p[0] - COIN[0]) > 60 || Math.abs(b.p[1] - COIN[1]) > 60) continue;
    const pts = [];
    for (let i = 0; i < b.p.length; i += 2) pts.push([b.p[i], b.p[i + 1]]);
    if (!facades(pts) || !dedansPoly(pts, COIN[0] + 4, COIN[1] + 7)) continue;
    b.resto = true;
    return true;
  }
  return false;
}
// lumière des deux façades sur le trottoir, la nuit (portes.js buildVitrinesNuit)
export function frontsBouchon(ctx) {
  const f = ctx.bouchonResto && facades(ctx.bouchonResto.pts);
  if (!f) return [];
  return [[f.ouest, 1], [f.nord, -1]].flatMap(([{ d, l }, s]) => [0.27, 0.68].map((k) => ({
    x: f.o[0] + d[0] * l * k, z: f.o[1] + d[1] * l * k, nx: -s * d[1], nz: s * d[0], w: l * 0.42, kind: 'salle',
  })));
}
// sol de la salle : au ras du trottoir devant la porte (le coin est le point haut)
export const solBouchon = (H) => H(COIN[0] - 0.6, COIN[1] + 1.6) + 0.14;

// ------------------------------------------------------------------ atelier
// (sert aussi à l'atelier de canut : `BLANC` = la case unie de SON atlas)
const BLANC = MARQUES.blanc;
export function atelier(lum, BLANC = MARQUES.blanc) {
  const pos = [], nor = [], uvs = [], col = [], c = new THREE.Color();
  // quadrilatère a (bas gauche) b (bas droite) c (haut droite) d (haut gauche), vu de face
  function quad(P, marque = BLANC, teinte = 0xffffff, k = 1) {
    const [a, b, d2, d] = P;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l; n[2] /= l;
    const [u0, v0, u1, v1] = marque;
    const T = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], Q = [a, b, d2, d];
    c.set(teinte);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...Q[i]); nor.push(...n); uvs.push(...T[i]);
      const L = (lum ? lum(Q[i], n) : 1) * k;
      const t = lum?.chaud?.(Q[i]) ?? 0; // lampes : un peu plus de rouge que de bleu
      col.push(c.r * (L + t), c.g * (L + t * 0.72), c.b * (L + t * 0.42));
    }
  }
  const vec = new THREE.Vector3(), nv = new THREE.Vector3();
  return {
    quad,
    // pavé droit dans le repère F (matrice) ; marque(s) : une case de l'atlas par grande face
    boite(x0, x1, y0, y1, z0, z1, teinte, { F = null, marque = BLANC, sans = '', k = 1 } = {}) {
      const p = (x, y, z) => { vec.set(x, y, z); if (F) vec.applyMatrix4(F); return [vec.x, vec.y, vec.z]; };
      const f = {
        E: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], O: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
        S: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], N: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
        H: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], B: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
      };
      for (const n in f) if (!sans.includes(n)) quad(f[n].map((q) => p(...q)), 'HB'.includes(n) ? BLANC : marque, teinte, k);
    },
    geo(g0, teinte, F = null) {
      const g = g0.index ? g0.toNonIndexed() : g0, a = g.attributes;
      c.set(teinte);
      const nm = F && new THREE.Matrix3().getNormalMatrix(F);
      for (let i = 0; i < a.position.count; i++) {
        vec.fromBufferAttribute(a.position, i); nv.fromBufferAttribute(a.normal, i);
        if (F) { vec.applyMatrix4(F); nv.applyMatrix3(nm).normalize(); }
        const p = [vec.x, vec.y, vec.z], n = [nv.x, nv.y, nv.z], L = lum ? lum(p, n) : 1, t = lum?.chaud?.(p) ?? 0;
        pos.push(...p); nor.push(...n); uvs.push((BLANC[0] + BLANC[2]) / 2, (BLANC[1] + BLANC[3]) / 2);
        col.push(c.r * (L + t), c.g * (L + t * 0.72), c.b * (L + t * 0.42));
      }
    },
    fin() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return g;
    },
  };
}

const TOUR = (pts, n = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
// pot lyonnais : 46 cl, cul de verre épais ; verre à pied ; ballon ; bouteille
const POT = () => TOUR([[0, 0], [0.043, 0], [0.043, 0.03], [0.037, 0.13], [0.019, 0.19], [0.019, 0.265], [0.024, 0.275]], 14);
const BOUTEILLE = () => TOUR([[0, 0], [0.038, 0], [0.038, 0.19], [0.014, 0.245], [0.014, 0.31], [0, 0.31]], 7);
const VERRE = () => TOUR([[0, 0], [0.032, 0], [0.032, 0.003], [0.005, 0.01], [0.005, 0.065], [0.029, 0.085], [0.036, 0.115], [0.033, 0.155]], 14);
// le vin dedans (le verre est transparent : on voit au travers, dessus comme dessous)
const VIN_POT = () => TOUR([[0, 0.032], [0.037, 0.032], [0.032, 0.13], [0.022, 0.165], [0, 0.166]], 12);
const VIN_VERRE = () => TOUR([[0, 0.074], [0.02, 0.074], [0.032, 0.1], [0.033, 0.118], [0, 0.119]], 12);
// l'intérieur d'une pièce tournée ouverte : mêmes faces, retournées
const DEDANS = (g0) => { const g = g0.toNonIndexed(), n = g.attributes.normal; for (const k in g.attributes) { const a = g.attributes[k], m = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let j = 0; j < m; j++) { const t = a.array[(i + 1) * m + j]; a.array[(i + 1) * m + j] = a.array[(i + 2) * m + j]; a.array[(i + 2) * m + j] = t; } } for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; return g; };

// Tablier du patron : bavette et taille, pris dans le buste (il suit ses gestes)
export function tablier(g, teinte = 0xf1ebdc, lueur = 0x6b6152) {
  const os = g.getObjectByName('Bip01_Spine1') ?? g.getObjectByName('Bip01_Spine');
  if (!os) return;
  const N = 14, L = 9, pos = [], idx = [];
  for (let j = 0; j <= L; j++) for (let i = 0; i <= N; i++) {
    const y = 0.72 + (0.62 * j) / L, bav = y > 1.02, k = bav ? 0.62 - (y - 1.02) * 0.5 : 1.05, a = (i / N - 0.5) * 2 * k;
    const r = 0.235 + 0.015 * Math.cos(a * 9) * (bav ? 0 : 1); // plis à la taille
    pos.push(Math.sin(a) * r * 1.12, y, -Math.cos(a) * r * 0.92 + 0.012);
  }
  for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) { const q = j * (N + 1) + i; idx.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: teinte, emissive: lueur, side: THREE.DoubleSide }));
  m.material.defines = { NO_SNOW: '' }; m.name = 'tablier';
  g.add(m); g.updateWorldMatrix(true, true); os.attach(m);
}

export function buildRestoBouchon(ctx, { notify, speak } = {}) {
  const R = ctx.bouchonResto, F0 = R && facades(R.pts);
  if (!F0) return false;
  const { o, ouest, nord } = F0, U = ouest.d, W = [U[1], -U[0]]; // W vers l'intérieur (est)
  const HAUT = R.haut - R.sol, PLAF = HAUT - 0.12;
  // --- repères ---------------------------------------------------------------
  // groupe : x = u, z = −w
  const G = new THREE.Group();
  G.position.set(o[0], R.sol, o[1]);
  G.rotation.y = Math.atan2(-U[1], U[0]);
  G.name = 'bouchon-des-gones';
  ctx.scene.add(G);
  const monde = (u, w) => [o[0] + U[0] * u + W[0] * w, o[1] + U[1] * u + W[1] * w];
  const local = (x, z) => [(x - o[0]) * U[0] + (z - o[1]) * U[1], (x - o[0]) * W[0] + (z - o[1]) * W[1]];
  const nu = nord.d[0] * U[0] + nord.d[1] * U[1], nw = nord.d[0] * W[0] + nord.d[1] * W[1];
  const SUD = Math.min(ouest.l - EP, 12.5);
  const bordN = (w) => (w * nu) / nw + EP / nw;       // mur nord, face intérieure, à la profondeur w
  // repère d'une façade : x le long, z vers la rue, y en haut
  const cadre = (du, dw, su, sw) => new THREE.Matrix4().makeBasis(new THREE.Vector3(du, 0, -dw), new THREE.Vector3(0, 1, 0), new THREE.Vector3(su, 0, -sw));
  // vus de la rue, l'ouest se lit vers le sud, le nord vers le coin
  const fO = { F: cadre(1, 0, 0, -1), l: ouest.l, sens: 1 };
  const nF = cadre(-nu, -nw, -nw, nu).setPosition(nu * nord.l, 0, -nw * nord.l); // x : du fond de la rue vers le coin
  const fN = { F: nF, l: nord.l, sens: -1 };

  // --- lumière de la salle, cuite ---------------------------------------------
  const TABLES = [[5.0, 1.75], [7.7, 1.75], [10.4, 1.75], [6.2, 4.3], [9.6, 4.3]];
  const pris = (u, w2, s) => (u === 5.0) || (u === 9.6 && s > 0); // places déjà occupées
  const CPT = { u0: 4.0, u1: 10.6, w: 6.65, l: 0.62 };
  const lampes = [...TABLES.map(([u, w]) => [u, 1.95, w]), [5, 2.2, 7], [7.3, 2.2, 7], [9.6, 2.2, 7], [2.3, 2.3, 4.6]];
  const lum = ([x, y, z], n) => {
    const w = -z;
    const deO = 0.42 * Math.exp(-Math.max(0, w) / 3.4) * (0.55 + 0.45 * Math.max(0, n[2])); // la rue Tramassac
    const deN = 0.3 * Math.exp(-Math.max(0, x - bordN(w)) / 3) * (0.55 + 0.45 * Math.max(0, -n[0]));
    const coins = 0.72 + 0.28 * Math.min(1, Math.min(y, PLAF - y) / 0.5 + 0.15);
    const face = n[1] > 0.5 ? 1 : n[1] < -0.5 ? 0.55 : 0.84 + 0.1 * n[0];
    return (0.34 + deO + deN) * coins * face;
  };
  lum.chaud = ([x, y, z]) => {
    let s = 0;
    for (const [a, b, c] of lampes) s += Math.exp(-((x - a) ** 2 + (y - b) ** 2 * 0.6 + (z + c) ** 2) / 1.5);
    return 0.4 * Math.min(1.3, s);
  };
  const D = atelier(lum), X = atelier(null), V = atelier(null), W2 = atelier(lum); // W2 : la verrerie, transparente

  // --- façades ----------------------------------------------------------------
  const BOIS = 0x9c3644, OR = 0xd8b25a, PIERRE = 0xe0cfa6;
  const VH = 2.38, VB = 0.62; // haut et bas des vitrines
  const OUV_O = [{ a: 1.05, b: 2.75, porte: true }, { a: 3.35, b: 5.75 }, { a: 6.3, b: 8.7 }, { a: 9.25, b: 11.45 }];
  const OUV_N = [{ a: 0.95, b: 3.35 }, { a: 3.9, b: 6.3 }, { a: 6.85, b: 8.35 }, { a: 9.5, b: nord.l - 0.9, volet: true }];
  const murs = []; // tronçons fermés au sol [façade, t0, t1]
  const facade = (f, ouv, nom) => {
    // abscisse comptée depuis le coin → x du repère de la façade
    const X0 = (t) => (f.sens > 0 ? t : f.l - t);
    const pave = (A, t0, t1, y0, y1, z0, z1, teinte, opt = {}) => { const a = X0(t0), b = X0(t1); A.boite(Math.min(a, b), Math.max(a, b), y0, y1, z0, z1, teinte, { F: f.F, ...opt }); };
    const pan = (A, t0, t1, y0, y1, z, marque, teinte = 0xffffff, dedans = false) => {
      const a = Math.min(X0(t0), X0(t1)), b = Math.max(X0(t0), X0(t1)), p = (x, y) => new THREE.Vector3(x, y, z).applyMatrix4(f.F).toArray();
      A.quad(dedans ? [p(b, y0), p(a, y0), p(a, y1), p(b, y1)] : [p(a, y0), p(b, y0), p(b, y1), p(a, y1)], marque, teinte);
    };
    // soubassement de pierre jusque sous la rue en pente (une case par ~1,2 m)
    const nb = Math.round(f.l / 1.25);
    for (let i = 0; i < nb; i++) for (let j = 0; j < 4; j++) {
      const t0 = (f.l * i) / nb, t1 = (f.l * (i + 1)) / nb;
      pan(X, t0, t1, -1.2 * (j + 1), -1.2 * j, 0, MARQUES.pierre, PIERRE);
    }
    pave(X, 0, f.l, -0.16, -0.04, 0, 0.07, 0xd2c096); // bandeau de pierre
    // soupiraux de la cave là où la rue est assez basse
    for (const o1 of ouv) if (!o1.porte) {
      const m = (o1.a + o1.b) / 2, p = new THREE.Vector3(X0(m), 0, 0.5).applyMatrix4(f.F), [wx, wz] = monde(p.x, -p.z);
      if (ctx.terrainHeight(wx, wz) < R.sol - 1.15) { pan(X, m - 0.45, m + 0.45, -0.92, -0.42, 0.012, MARQUES.soupirail); }
    }
    // piles, allèges, imposte : bois peint dehors, lambris et enduit dedans
    let t = 0;
    const plein = (t0, t1, y0, y1) => {
      if (t1 - t0 < 0.01) return;
      const n = Math.max(1, Math.round((t1 - t0) / 1.2)), haut = y0 > 1.5;
      for (let i = 0; i < n; i++) {
        const a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n;
        pan(X, a, b, y0, y1, 0.04, haut ? BLANC : MARQUES.panneau, BOIS);
        const a2 = Math.max(a, EP + 0.05); // au coin, le mur d'une façade ne traverse pas l'autre
        if (b <= a2) continue;
        if (haut) pan(D, a2, b, y0, y1, -EP, MARQUES.enduit, 0xffffff, true);
        else { pan(D, a2, b, y0, Math.min(1.1, y1), -EP, MARQUES.lambris, 0xffffff, true); if (y1 > 1.1) pan(D, a2, b, 1.1, y1, -EP, MARQUES.enduit, 0xffffff, true); }
      }
    };
    for (const w of [...ouv, { a: f.l, b: f.l }]) {
      plein(t, w.a, 0, VH);
      if (w.a < f.l) {
        const bas = w.porte ? 0 : VB;
        if (!w.porte) plein(w.a, w.b, 0, VB);
        // tableaux (épaisseur du mur) et tablette
        for (const s of [w.a, w.b]) pave(D, s - 0.03, s + 0.03, bas, VH, -EP - 0.02, 0.055, 0xa04a50);
        pave(X, w.a - 0.06, w.b + 0.06, bas - (w.porte ? 0.05 : 0.06), bas, -0.1, w.porte ? 0.3 : 0.12, w.porte ? 0xb9ab8c : 0x8f2c38);
        if (w.volet) for (let i = 0; i < 2; i++) { const m = (w.a + w.b) / 2; pan(X, i ? m : w.a, i ? w.b : m, VB, VH, 0.03, MARQUES.volet, 0x6b1f2a); }
        else if (!w.porte) {
          // petits bois : un meneau, une traverse, cadre
          const m = (w.a + w.b) / 2;
          for (const [a, b, c, d] of [[w.a, w.b, VH - 0.07, VH], [w.a, w.b, VB, VB + 0.07], [w.a, w.a + 0.07, VB, VH], [w.b - 0.07, w.b, VB, VH], [m - 0.03, m + 0.03, VB, VH], [w.a, w.b, 1.93, 1.98]]) pave(X, a, b, c, d, -0.09, -0.03, 0x94303c);
          pan(V, w.a, w.b, VB, VH, -0.06, MARQUES.vitre);
          pan(X, w.a + 0.1, m - 0.05, VB + 0.02, VB + 0.5, -0.2, MARQUES.rideau, 0xffffff);
          pan(X, m + 0.05, w.b - 0.1, VB + 0.02, VB + 0.5, -0.2, MARQUES.rideau, 0xffffff);
        } else {
          // les deux vantaux, grands ouverts vers la salle
          for (const [s, d] of [[w.a, 1], [w.b, -1]]) {
            const e = s + d * 0.045;
            pave(D, e - 0.022, e + 0.022, 0.02, 0.85, -EP - 0.78, -EP, 0x7c2430);
            for (const [y0, y1, z0, z1] of [[0.85, 0.93, -EP - 0.78, -EP], [2.26, 2.34, -EP - 0.78, -EP], [0.93, 2.26, -EP - 0.78, -EP - 0.7], [0.93, 2.26, -EP - 0.08, -EP]]) pave(D, e - 0.022, e + 0.022, y0, y1, z0, z1, 0x7c2430);
          }
        }
      }
      if (!w.volet || w.a >= f.l) murs.push([f, t, w.a]);
      if (!w.porte && w.a < f.l) murs.push([f, w.a, w.b]);
      t = w.b;
    }
    plein(0, f.l, VH, HAUT);
    // bandeau d'enseigne et corniche
    pave(X, 0.1, f.l - 0.1, VH + 0.1, VH + 0.62, 0.04, 0.13, 0x641a26);
    pave(X, 0, f.l, VH + 0.62, VH + 0.7, 0.02, 0.24, 0x7c2430);
    pave(X, 0.1, f.l - 0.1, VH + 0.07, VH + 0.1, 0.04, 0.15, OR);
    const m = nom, ht = 0.4, lt = ht * TITRE;
    pan(X, m - lt / 2, m + lt / 2, VH + 0.16, VH + 0.16 + ht, 0.136, MARQUES.enseigne);
    return { pan, pave };
  };
  const o1 = facade(fO, OUV_O, 6.4), n1 = facade(fN, OUV_N, 5.2);
  o1.pan(X, 2.86, 3.24, 1.2, 1.76, 0.05, MARQUES.carte);
  // plaque en drapeau à l'angle
  const drap = cadre(0, -1, -1, 0).setPosition(0.35, 0, 0.04); // perpendiculaire à la rue Tramassac
  X.boite(-0.03, 0.75, VH + 0.86, VH + 0.89, -0.012, 0.012, 0x1c1c1f, { F: drap });

  // --- la salle ---------------------------------------------------------------
  const nw1 = 7, nu1 = 10;
  const sommet = (i, j) => { const w = 0.02 + (LARG * j) / nw1, a = bordN(w) - 0.4; return [a + ((SUD - a) * i) / nu1, w]; };
  for (let j = 0; j < nw1; j++) for (let i = 0; i < nu1; i++) {
    const A = sommet(i, j), B = sommet(i + 1, j), C = sommet(i + 1, j + 1), E = sommet(i, j + 1);
    const q = (p, y) => [p[0], y, -p[1]];
    D.quad([q(A, 0), q(B, 0), q(C, 0), q(E, 0)], MARQUES.carreaux);
    D.quad([q(E, PLAF), q(C, PLAF), q(B, PLAF), q(A, PLAF)], MARQUES.plafond, 0xffffff, 1.35);
  }
  for (let u = 1.6; u < SUD; u += 1.75) D.boite(u - 0.09, u + 0.09, PLAF - 0.2, PLAF, -LARG, -EP, 0x8a6238, { sans: 'HNS', k: 1.25 });
  const mur = (a, b, sens) => { // panneaux de 1,2 m : lambris, cimaise, enduit
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.2);
    for (let i = 0; i < n; i++) {
      const p = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], P = p(i), Q = p(i + 1);
      const q = (y0, y1, m, k) => D.quad([[P[0], y0, -P[1]], [Q[0], y0, -Q[1]], [Q[0], y1, -Q[1]], [P[0], y1, -P[1]]], m, 0xffffff, k);
      q(0, 1.1, MARQUES.lambris); q(1.1, PLAF, MARQUES.enduit);
    }
  };
  mur([SUD, LARG], [SUD, 0]);                     // sud (vu de la salle, la rue est à droite)
  mur([bordN(LARG) - 0.3, LARG], [SUD, LARG]);    // est, derrière le comptoir
  // cadres au mur sud (dessins inventés), ardoise, horloge
  const tableau = (P, m, l, h, y, cadreT = 0x3a2416) => { // P(k) → point du mur, k le long
    const g = (e, d, marque, t) => D.quad([P(-l / 2 - e, y - h / 2 - e, d), P(l / 2 + e, y - h / 2 - e, d), P(l / 2 + e, y + h / 2 + e, d), P(-l / 2 - e, y + h / 2 + e, d)], marque, t, 1.15);
    g(0.05, 0.03, BLANC, cadreT); g(0, 0.036, m, 0xffffff);
  };
  const surSud = (w) => (k, y, d) => [SUD - d, y, -(w - k)], surEst = (u) => (k, y, d) => [u + k, y, -(LARG - d)];
  [[1.5, 0, 0.62, 0.8], [2.55, 1, 0.5, 0.62], [3.5, 2, 0.62, 0.8], [4.5, 3, 0.5, 0.62], [5.45, 4, 0.62, 0.8]].forEach(([w, i, l, h]) => tableau(surSud(w), MARQUES['cadre' + i], l, h, 1.92));
  tableau(surSud(7.2), MARQUES.ardoise, 0.95, 1.3, 1.85, 0x6b4a2c);
  // passe-plat de la cuisine : une lumière chaude derrière le comptoir
  D.quad([surEst(10.1)(-0.75, 1.15, 0.02), surEst(10.1)(0.75, 1.15, 0.02), surEst(10.1)(0.75, 1.95, 0.02), surEst(10.1)(-0.75, 1.95, 0.02)], MARQUES.cuisine, 0xffffff, 2.1);
  D.boite(9.25, 10.95, 1.08, 1.15, -LARG, -LARG + 0.24, 0xb9bdc2);
  // comptoir : bois, zinc, repose-pied de laiton
  const { u0, u1, w, l } = CPT;
  for (let i = 0; i < 6; i++) { const a = u0 + ((u1 - u0) * i) / 6, b = u0 + ((u1 - u0) * (i + 1)) / 6; D.quad([[a, 0, -(w - l / 2)], [b, 0, -(w - l / 2)], [b, 1.06, -(w - l / 2)], [a, 1.06, -(w - l / 2)]], MARQUES.lambris, 0xffe0c4); }
  D.boite(u0, u1, 0, 1.06, -(w + l / 2), -(w - l / 2) - 0.004, 0x5a3a22, { sans: 'SB' });
  D.boite(u0 - 0.06, u1 + 0.06, 1.06, 1.11, -(w + l / 2 + 0.04), -(w - l / 2 - 0.08), 0xc9cdd1);
  D.boite(u0, u1, 0.17, 0.2, -(w - l / 2 - 0.16), -(w - l / 2 - 0.13), OR);
  // étagères et bouteilles
  const VINS = [0x2c4a28, 0x54191f, 0x9c7a2e, 0x35301f, 0x7c2028];
  [1.32, 1.76, 2.2].forEach((y, e) => {
    D.boite(4.0, 8.7, y - 0.035, y, -LARG, -LARG + 0.26, 0x4a2f1c);
    for (let i = 0; i < 26; i++) {
      const h = (i * 7 + e * 11) % 13;
      if (h === 5 || h === 9) continue;
      D.geo(BOUTEILLE().scale(1, 0.9 + (h % 4) * 0.06, 1).translate(4.2 + i * 0.172, y, -LARG + 0.13), VINS[h % 5]);
    }
  });
  D.boite(4.0, 8.7, 0, 0.9, -LARG, -LARG + 0.42, 0x4d3220); D.boite(3.98, 8.72, 0.9, 0.94, -LARG, -LARG + 0.45, 0xa9adb1);
  // tireuse et pots sur le zinc
  D.geo(TOUR([[0, 0], [0.05, 0], [0.05, 0.02], [0.03, 0.05], [0.03, 0.42], [0.05, 0.45], [0, 0.5]], 10).translate(8.3, 1.11, -w), OR);
  for (const x of [-0.12, 0.12]) D.boite(8.3 + x - 0.012, 8.3 + x + 0.012, 1.42, 1.6, -w - 0.012, -w + 0.012, 0x1f1712);
  const pose = (x, y, z) => {
    for (const [g, dx, dz] of [[POT, 0, 0], [VERRE, 0.17, 0.06], [VERRE, -0.15, -0.05]]) W2.geo(g().translate(x + dx, y, z + dz), 0xffffff);
    D.geo(VIN_POT().translate(x, y, z), 0x5e1420); D.geo(VIN_VERRE().translate(x + 0.17, y, z + 0.06), 0x7a1c2a);
  };
  pose(5.1, 1.11, -w + 0.05); pose(9.7, 1.11, -w + 0.06);
  // tables : nappe vichy, pot, assiettes ; chaises de bistrot
  const chaise = (u, w2, s) => { // s : côté de la table (−1 / +1 le long de u)
    const x = u + s * 0.86;
    D.boite(x - 0.2, x + 0.2, 0.42, 0.46, -w2 - 0.2, -w2 + 0.2, 0x5b3821);
    for (const a of [-0.17, 0.17]) for (const b of [-0.17, 0.17]) D.boite(x + a - 0.016, x + a + 0.016, 0, 0.42, -w2 + b - 0.016, -w2 + b + 0.016, 0x4a2c19, { sans: 'HB' });
    const d = x + s * 0.19;
    for (const b of [-0.17, 0, 0.17]) D.boite(d - 0.014, d + 0.014, 0.46, 0.9, -w2 + b - 0.014, -w2 + b + 0.014, 0x4a2c19, { sans: 'B' });
    D.boite(d - 0.018, d + 0.018, 0.84, 0.93, -w2 - 0.2, -w2 + 0.2, 0x5b3821);
  };
  for (const [u, w2] of TABLES) {
    const x0 = u - 0.44, x1 = u + 0.44, z0 = -w2 - 0.44, z1 = -w2 + 0.44, H = 0.75;
    D.quad([[x0, H, z1], [x1, H, z1], [x1, H, z0], [x0, H, z0]], MARQUES.vichy);
    for (const n of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]]) {
      const [[a, b], [c, d]] = n, [a0, b0, a1, b1] = MARQUES.vichy;
      D.quad([[a, H - 0.2, b], [c, H - 0.2, d], [c, H, d], [a, H, b]], [a0, b0, a1, b0 + (b1 - b0) * 0.22]);
    }
    D.boite(u - 0.035, u + 0.035, 0, H - 0.02, -w2 - 0.035, -w2 + 0.035, 0x1e1e20, { sans: 'HB' });
    D.boite(u - 0.24, u + 0.24, 0, 0.035, -w2 - 0.24, -w2 + 0.24, 0x1e1e20, { sans: 'B' });
    if (pris(u, w2, -1) || pris(u, w2, 1)) pose(u, H, -w2 + 0.1);
    for (const s of [-1, 1]) {
      chaise(u, w2, s);
      if (!pris(u, w2, s)) { // place libre : une serviette, les couverts (repas.js apporte le reste)
        D.boite(u + s * 0.27 - 0.05, u + s * 0.27 + 0.05, H, H + 0.006, -w2 - 0.31, -w2 - 0.21, 0xf5efe2, { sans: 'B' });
        D.boite(u + s * 0.27 - 0.085, u + s * 0.27 + 0.085, H + 0.006, H + 0.01, -w2 - 0.265, -w2 - 0.255, 0xc9ccd0, { sans: 'B' });
        continue;
      }
      D.geo(new THREE.CylinderGeometry(0.115, 0.08, 0.016, 14).translate(u + s * 0.28, H + 0.01, -w2 - 0.06), 0xf3eee2); D.geo(new THREE.SphereGeometry(0.06, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.5, 0.8).translate(u + s * 0.28, H + 0.017, -w2 - 0.06), s > 0 ? 0xc98a3c : 0xd9b36a);
    }
  }
  // suspensions au-dessus des tables et du comptoir
  const tole = TOUR([[0.16, 0], [0.13, 0.05], [0.05, 0.11], [0.02, 0.15], [0.02, 0.18]], 14);
  for (const [a, b, c] of lampes) {
    D.geo(tole.clone().translate(a, b, -c), 0x7a1f2a);
    D.geo(DEDANS(tole).translate(a, b, -c), 0xfff3dc); // émail blanc : l'abat-jour vu de dessous n'avait pas d'intérieur
    D.geo(new THREE.SphereGeometry(0.055, 10, 6).translate(a, b + 0.02, -c), 0xffffff); // l'ampoule sature toute seule (lampe au centre)
    D.boite(a - 0.006, a + 0.006, b + 0.18, PLAF, -c - 0.006, -c + 0.006, 0x15110d, { sans: 'HB' });
  }
  // portemanteau près de la porte, tapis
  D.geo(new THREE.CylinderGeometry(0.02, 0.03, 1.8, 8).translate(1.05, 0.9, -3.3), 0x3a2416);
  D.geo(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 12).translate(1.05, 0.02, -3.3), 0x3a2416);
  D.geo(TOUR([[0.21, 0.55], [0.17, 1.2], [0.19, 1.45], [0.12, 1.58], [0.03, 1.62]], 12).scale(1, 1, 0.55).translate(1.05, 0, -3.3), 0x4d5c76);
  D.geo(new THREE.SphereGeometry(0.13, 10, 6, 0, 7, 0, 1.6).scale(1, 0.7, 1).translate(1.05, 1.8, -3.3), 0x5b5347);
  D.boite(1.15, 2.65, 0, 0.012, -1.6, -0.5, 0x5b3a2a, { sans: 'B' });

  // --- matériaux --------------------------------------------------------------
  const atlas = dessinerAtlas(ctx.detail === 'bas' ? 1024 : 2048);
  const sansNeige = (m) => { m.defines = { ...m.defines, NO_SNOW: '' }; return m; };
  const mDedans = sansNeige(new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true }));
  const mDehors = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
  mDehors.userData.leger = true;
  mDehors.emissive.setHex(0); mDehors.emissiveMap = atlas; // la nuit, la devanture est éclairée
  // (l'émissif de three ignore les couleurs de sommets : le bordeaux sortait blanc)
  const nuance = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;'); };
  mDehors.onBeforeCompile = nuance; mDehors.customProgramCacheKey = () => 'bouchon-dehors';
  mDehors.userData.shaderPatch = nuance; mDehors.userData.shaderPatchKey = 'bouchon-dehors'; // (repris par enhance.js)
  const mVitre = sansNeige(new THREE.MeshLambertMaterial({ map: atlas, transparent: true, opacity: 0.3, depthWrite: false }));
  const salle = new THREE.Group(); salle.name = 'bouchon-salle';
  const gD = D.fin(), gX = X.fin(), gV = V.fin();
  // verrerie : une seule nappe transparente, double face, plus franche au bord (Fresnel)
  const mVerre = sansNeige(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  mVerre.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vBord;').replace('#include <project_vertex>', '#include <project_vertex>\n  vBord = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz)));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBord;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= 0.16 + 0.84 * pow(vBord, 2.2); diffuseColor.rgb = min(diffuseColor.rgb * 1.7, vec3(1.0));');
  };
  mVerre.customProgramCacheKey = () => 'bouchon-verre';
  const verrerie = new THREE.Mesh(W2.fin(), mVerre);
  verrerie.name = 'bouchon-verrerie'; verrerie.renderOrder = 2;
  for (const k of ['noCull', 'noTile', 'noShadow']) verrerie.userData[k] = true;
  salle.add(verrerie);
  const dedans = new THREE.Mesh(gD, mDedans), dehors = new THREE.Mesh(gX, mDehors), vitres = new THREE.Mesh(gV, mVitre);
  for (const [m, n] of [[dedans, 'bouchon-dedans'], [dehors, 'bouchon-devanture'], [vitres, 'bouchon-vitres']]) { m.name = n; m.userData.noCull = true; m.userData.noTile = true; }
  dehors.castShadow = dehors.receiveShadow = true;
  dedans.userData.noShadow = vitres.userData.noShadow = true;
  salle.add(dedans);
  G.add(salle, dehors, vitres);
  // plaque ronde en drapeau, lisible des deux côtés
  const plaque = new THREE.Mesh(mergeGeometries([0, Math.PI].map((r) => { const g = new THREE.PlaneGeometry(0.62, 0.62), a = g.attributes.uv, [u2, v2, u3, v3] = MARQUES.plaque; for (let i = 0; i < 4; i++) a.setXY(i, u2 + (u3 - u2) * a.getX(i), v2 + (v3 - v2) * a.getY(i)); return g.rotateY(r).translate(0, 0, r ? -0.012 : 0.012); })), new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5 }));
  plaque.applyMatrix4(drap.clone().multiply(new THREE.Matrix4().makeTranslation(0.4, VH + 0.52, 0)));
  plaque.name = 'bouchon-plaque'; plaque.userData.noShadow = true;
  G.add(plaque);

  // --- gens --------------------------------------------------------------------
  const poser = (look, avatar, u, w2, yaw, opt) => {
    const hum = buildHuman(opt?.seated ? { ...look, seated: true } : look), h = hum.group;
    h.userData.hum = hum;
    h.position.set(u, 0, -w2); h.rotation.y = yaw;
    salle.add(h); swapForAvatar(ctx, h, avatar, { interieur: true, ...opt });
    return h;
  };
  const AU = Math.PI; // vers la rue Tramassac (+z du groupe)
  const DEDE = [5.9, 7.75];
  const patron = poser({ shirt: 0xf0ead8, pants: 0x39404e, hair: 0x6e6e6e, fem: false, veste: false, barbe: true, style: 'chauve' }, 'male_adult_03', DEDE[0], DEDE[1], AU,
    { pret: (a) => { tablier(a.group); ctx.visages.patron().catch(() => {}); } }); // (moustache tout de suite, pas au premier bonjour)
  donnerVisage(ctx, 'patron', () => patron.userData.avatar?.group, { apres: async (g) => { const m = (await import('./visage.js')).moustache(g); m?.material.emissive.setRGB(0.2, 0.165, 0.13); } });
  poser({ shirt: 0x4a6f8a }, 'male_adult_04', 5.0 - 0.8, 1.75, -Math.PI / 2, { seated: true });
  poser({ shirt: 0xa04848, fem: true }, 'female_adult_03', 5.0 + 0.8, 1.75, Math.PI / 2, { seated: true });
  poser({ shirt: 0x777a52, fem: true }, 'female_adult_01', 9.6 + 0.8, 4.3, Math.PI / 2, { seated: true });
  poser({ shirt: 0x8a5f88 }, 'male_adult_01', 9.2, 5.85, 0, { talk: true }); // un habitué accoudé au zinc

  // halos des lampes et lumière sur le trottoir
  for (const [a, b, c] of lampes) { const s = makeGlowSprite(0xffb765, 0.85, 0.55); s.position.set(a, b, -c); salle.add(s); }

  // --- obstacles ---------------------------------------------------------------
  const seg = (a, b, y0, y1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let i = 0; i < n; i++) {
      const p = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], [ax, az] = p(i), [bx, bz] = p(i + 1);
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.2, maxX: Math.max(ax, bx) + 0.2, minZ: Math.min(az, bz) - 0.2, maxZ: Math.max(az, bz) + 0.2, minY: R.sol + y0, maxY: R.sol + y1, seg: [ax, az, bx, bz], noClimb: true });
    }
  };
  for (const [f, t0, t1] of murs) if (t1 - t0 > 0.02) {
    const p = (t) => { const v = new THREE.Vector3(f.sens > 0 ? t : f.l - t, 0, -EP / 2).applyMatrix4(f.F); return monde(v.x, -v.z); };
    seg(p(t0), p(t1), -5, HAUT);
  }
  seg(monde(SUD + 0.15, 0), monde(SUD + 0.15, LARG + 0.2), -0.5, HAUT);
  seg(monde(SUD, LARG + 0.15), monde(bordN(LARG) - 0.4, LARG + 0.15), -0.5, HAUT);
  const cap = Math.atan2(-U[0], -U[1]);
  const bloc = (ua, ub, wa, wb, h) => { // boîte tournée (colShape.js : [cx, cz, cap, demi-longueur, demi-largeur])
    const [cx, cz] = monde((ua + ub) / 2, (wa + wb) / 2), hl = (ub - ua) / 2, hw = (wb - wa) / 2;
    const ex = Math.abs(U[0]) * hl + Math.abs(W[0]) * hw, ez = Math.abs(U[1]) * hl + Math.abs(W[1]) * hw;
    ctx.colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: R.sol, maxY: R.sol + h, obb: [cx, cz, cap, hl, hw] });
  };
  bloc(u0, u1 + 1.9, w - l / 2, w + l / 2, 1.11); // comptoir, et son portillon jusqu'au mur
  bloc(u0 - 0.1, u0 + 0.1, w, LARG, 1.11);
  for (const [u, w2] of TABLES) { bloc(u - 0.46, u + 0.46, w2 - 0.46, w2 + 0.46, 0.76); for (const s of [-1, 1]) bloc(u + s * 0.86 - 0.2, u + s * 0.86 + 0.2, w2 - 0.2, w2 + 0.2, 0.9); }
  // SOL : plat dans la salle pour qui a les pieds à ce niveau ; au-dessus (toit) comme avant
  const emprise = [[-0.02, -0.02], [SUD + 0.2, -0.02], [SUD + 0.2, LARG + 0.2], [bordN(LARG) - 0.4, LARG + 0.2]].map(([a, b]) => monde(a, b));
  const bx = [Math.min(...emprise.map((p) => p[0])), Math.max(...emprise.map((p) => p[0])), Math.min(...emprise.map((p) => p[1])), Math.max(...emprise.map((p) => p[1]))];
  const ici = (x, z) => x > bx[0] && x < bx[1] && z > bx[2] && z < bx[3] && dedansPoly(emprise, x, z);
  const avant = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => (x > bx[0] && x < bx[1] && z > bx[2] && z < bx[3] && (ctx.solY == null || (ctx.solY > R.sol - 1.2 && ctx.solY < R.sol + HAUT)) && dedansPoly(emprise, x, z) ? R.sol : avant(x, z));

  // --- jeu ---------------------------------------------------------------------
  const [px, pz] = monde(1.9, -0.9), [cx, cz] = monde(DEDE[0], w - l / 2 - 0.5);
  ctx.pois?.push({ id: 'bouchon', nom: 'Le Bouchon des Gones', emoji: '🍷', x: px, z: pz });
  const dansSalle = (p) => p.y > R.sol - 1 && p.y < R.sol + HAUT && ici(p.x, p.z);
  let ligne = 0;
  const gate = {
    origine: [cx, cz], x: cx, z: cz, y: R.sol + 1.35, r: 2.3, label: 'E — Causer avec Dédé',
    when: () => { const p = ctx.playerPos?.(); return !!p && dansSalle(p); },
    action: () => {
      const suite = () => PATRON_LINES[ligne++ % PATRON_LINES.length];
      if (ctx.talkTo?.('patron', { title: 'Dédé, patron du Bouchon des Gones', emoji: '🍷', fallback: suite })) return;
      const t = suite();
      notify?.(`🍷 « ${t} »`);
      speak?.(t, { pitch: 0.6, rate: 0.95, volume: 1 });
    },
  };
  ctx.interactables.push(gate);
  // s'asseoir, la quenelle, le rouge (repas.js)
  const places = TABLES.flatMap(([u, w2]) => [-1, 1].filter((s) => !pris(u, w2, s)).map((s) => ({ u, w: w2, s })));
  // (à part : chargé après la ville)
  import('./repas.js').then(({ createRepas }) => createRepas(ctx, { salle, places, patron, repos: DEDE, gate, sol: R.sol, dansSalle, mVerre })).catch((e) => console.warn('🍽️ Repas chez Dédé indisponible :', e?.message));
  // nuit de survie : une porte à clouer (survie.js)
  (ctx.refuges ??= []).push({ id: 'bouchon', nom: 'le Bouchon des Gones', x: monde(1.9, 0)[0], y: R.sol, z: monde(1.9, 0)[1], nx: -W[0], nz: -W[1], w: 1.7, h: VH, dedans: ici });
  ctx.bouchonSalle = { x: monde(6, 4)[0], z: monde(6, 4)[1], y: R.sol, dedans: dansSalle }; // musique (radiosVille.js)

  const jour = new THREE.Color(1, 0.985, 0.95), nuit = new THREE.Color(0.86, 0.68, 0.5);
  const nuitV = new THREE.Color(0x55606e);
  let etait = false;
  ctx.updatables.push(() => {
    const p = ctx.playerPos?.();
    if (!p) return;
    const d = Math.hypot(p.x - o[0], p.z - o[1]), n = ctx.env?.night ?? 0;
    salle.visible = d < VU && !ctx.inHiFi;
    mDedans.color.copy(jour).lerp(nuit, Math.min(1, n * 1.2));
    // au loin, la vitre cache une salle qui n'est pas dessinée
    mVitre.opacity = salle.visible ? 0.3 + 0.7 * Math.min(1, Math.max(0, (d - VU + 14) / 12)) : 1;
    mDehors.emissive.setRGB(0.2 * n, 0.15 * n, 0.09 * n);
    mVitre.color.setHex(0xffffff).lerp(nuitV, Math.min(1, n)); mVitre.emissive.setHex(n > 0.3 && !salle.visible ? 0x6a4420 : 0);
    const dans = dansSalle(p);
    ctx.sousBouchon = dans; // ni pluie ni neige (basilique.js le combine)
    if (dans && !etait) notify?.('🍷 Le Bouchon des Gones : ça sent la quenelle et le Côtes-du-Rhône.');
    etait = dans;
  });
  return { triangles: (gD.attributes.position.count + gX.attributes.position.count + gV.attributes.position.count) / 3, monde, local, salle, patron, sol: R.sol };
}
