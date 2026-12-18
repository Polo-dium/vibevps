// BOSSES DES GLACIERS (18/12/2026, demande de Polo : « plus de monticules de
// neige sur le glacier pour avoir des sauts à prendre et faire des tricks »).
// Le relief est une grille de 20 m : trop lisse pour décoller. On pose donc,
// par hachage (mêmes bosses chez tous), des TREMPLINS de neige orientés dans
// la ligne de pente et des DÔMES, sur les glaciers à pente skiable.
//   - forme ANALYTIQUE (`profil`) AJOUTÉE au relief : la même fonction donne
//     le maillage (sommets = relief + bosse, fusionnés par carreau de 1 km ;
//     un plan local faisait une marche de 1,6 m là où le glacier se courbe) et
//     la hauteur du sol (`extra`, branchée dans le H de montagne.js : ski,
//     marche, motoneige, traces passent tous dessus) ;
//   - jalons orange aux deux bouts de la lèvre (on les voit venir de loin).
import * as THREE from 'three';
import { lodInstances } from '../render/instlod.js';

const CELL = 90; // une bosse au plus par case
const GRID = 48; // index spatial des bosses
const DROP = 0.15; // le plan de la bosse est enfoncé d'autant (le bord ne flotte pas)
const hash = (x, z, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sst = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// hauteur d'une bosse de taille 1 au point (u, v) : u dans le sens de la
// descente (la lèvre est en u = 0), v en travers. Type 0 = tremplin, 1 = dôme.
export function profil(type, u, v) {
  if (type === 1) {
    const r2 = (u * u * 0.64 + v * v) / 64;
    return r2 >= 1 ? 0 : 1.7 * (1 - r2) * (1 - r2);
  }
  if (u <= -14 || u >= 2.5) return 0;
  const w = 1 - sst((Math.abs(v) - 3.2) / 2.6);
  if (w <= 0) return 0;
  let a;
  if (u <= 0) { const t = (u + 14) / 14; a = Math.pow(t, 2.4); } else a = 1 - sst(u / 2.5);
  return 2.4 * a * w;
}
// emprise (u0, u1, demi-largeur) d'une bosse de taille 1
const EMPRISE = [[-15, 3.5, 6.4], [-10.5, 10.5, 8.4]];

// rangées en u du tremplin : serrées à la lèvre (une rangée EXACTEMENT sur
// elle, peinte en bleu comme dans un snowpark : on la voit venir)
const U_DOME = Array.from({ length: 13 }, (_, i) => -10.5 + 21 * i / 12);
const U_TREMPLIN = [-15, -14, -12.5, -11, -9.5, -8, -6.5, -5, -3.6, -2.4, -1.3, -0.55, 0, 0.45, 0.9, 1.4, 1.9, 2.5, 3.5];
/**
 * @param H0 relief nu (grille) ; @param neige (mat) => mat : pose la neige et
 * les ombres des versants (snowPatch de montagne.js).
 * @returns {{ extra: (x, z, base) => number, liste: object[] }}
 */
export function buildBosses(ctx, { H0, landAt, half, neige }) {
  const liste = [];
  const nC = Math.floor((half - 200) / CELL);
  for (let cj = -nC; cj < nC; cj++) for (let ci = -nC; ci < nC; ci++) {
    if (hash(ci, cj, 1) > 0.3) continue;
    const x = (ci + 0.2 + 0.6 * hash(ci, cj, 2)) * CELL, z = (cj + 0.2 + 0.6 * hash(ci, cj, 3)) * CELL;
    const L = landAt(x, z);
    if (!L || L.glacier < 0.6 || L.water > 0.1 || L.rock > 0.3) continue;
    const y0 = H0(x, z);
    const gx = (H0(x + 10, z) - H0(x - 10, z)) / 20, gz = (H0(x, z + 10) - H0(x, z - 10)) / 20, sl = Math.hypot(gx, gz);
    if (sl < 0.07 || sl > 0.5) continue;
    const dx = -gx / sl, dz = -gz / sl; // sens de la descente
    const type = hash(ci, cj, 4) < 0.72 ? 0 : 1;
    const hs = hash(ci, cj, 5), s = hs < 0.4 ? 0.8 : hs < 0.8 ? 1.05 : 1.5;
    // pente du plan local, et rejet des endroits tourmentés (séracs, ruptures)
    const R = 9 * s;
    const hu1 = H0(x + dx * R, z + dz * R), hu0 = H0(x - dx * R, z - dz * R), hv1 = H0(x - dz * R, z + dx * R), hv0 = H0(x + dz * R, z - dx * R);
    const gu = (hu1 - hu0) / (2 * R), gv = (hv1 - hv0) / (2 * R);
    if (Math.abs((hu1 + hu0) / 2 - y0) > 2 || Math.abs((hv1 + hv0) / 2 - y0) > 2 || Math.abs(gv) > 0.25) continue;
    // toute l'emprise sur le glacier
    if ((landAt(x - dx * 14 * s, z - dz * 14 * s)?.glacier ?? 0) < 0.5 || (landAt(x + dx * 25, z + dz * 25)?.glacier ?? 0) < 0.5) continue;
    liste.push({ x, z, y0, dx, dz, gu, gv, s, type });
  }

  // ---------- index spatial + hauteur
  const cells = new Map();
  const key = (i, j) => (i + 2048) * 4096 + (j + 2048);
  for (const b of liste) {
    const r = (b.type ? 11 : 16) * b.s;
    for (let j = Math.floor((b.z - r) / GRID); j <= Math.floor((b.z + r) / GRID); j++) for (let i = Math.floor((b.x - r) / GRID); i <= Math.floor((b.x + r) / GRID); i++) {
      const k = key(i, j);
      const a = cells.get(k);
      a ? a.push(b) : cells.set(k, [b]);
    }
  }
  const extra = (x, z, base) => {
    const a = cells.get(key(Math.floor(x / GRID), Math.floor(z / GRID)));
    if (!a) return base;
    let y = base;
    for (const b of a) {
      const ex = x - b.x, ez = z - b.z;
      const u = (ex * b.dx + ez * b.dz) / b.s, v = (-ex * b.dz + ez * b.dx) / b.s;
      const p = profil(b.type, u, v);
      if (p <= 0) continue;
      const yb = base + b.s * (p - DROP);
      if (yb > y) y = yb;
    }
    return y;
  };

  // ---------- maillages : relief + bosse, fusionnés par carreau de 1 km
  const mat = neige(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const NV = 8, TILE = 1000;
  const parTuile = new Map();
  for (const b of liste) {
    const k = key(Math.floor(b.x / TILE), Math.floor(b.z / TILE));
    parTuile.get(k)?.push(b) ?? parTuile.set(k, [b]);
  }
  const tuiles = [];
  for (const L of parTuile.values()) {
    let nV = 0, nI = 0;
    for (const b of L) { const nu = (b.type ? U_DOME : U_TREMPLIN).length; nV += nu * (NV + 1); nI += (nu - 1) * NV * 6; }
    const pos = new Float32Array(nV * 3), col = new Uint8Array(nV * 4), idx = nV > 65535 ? new Uint32Array(nI) : new Uint16Array(nI);
    let v0 = 0, io = 0, cx = 0, cz = 0;
    for (const b of L) {
      const us = b.type ? U_DOME : U_TREMPLIN, nu = us.length, hv = EMPRISE[b.type][2], s = b.s;
      cx += b.x / L.length; cz += b.z / L.length;
      for (let j = 0; j <= NV; j++) for (let i = 0; i < nu; i++) {
        const u = us[i], v = -hv + 2 * hv * j / NV, p = profil(b.type, u, v);
        const x = b.x + s * (u * b.dx - v * b.dz), z = b.z + s * (u * b.dz + v * b.dx), o = v0 + j * nu + i;
        pos[o * 3] = x; pos[o * 3 + 1] = H0(x, z) + s * (p - DROP); pos[o * 3 + 2] = z;
        // neige : blanche, un peu bleutée sur les flancs raides (relief lisible) ; lèvre peinte en bleu
        const tilt = Math.hypot(profil(b.type, u + 0.3, v) - profil(b.type, u - 0.3, v), profil(b.type, u, v + 0.3) - profil(b.type, u, v - 0.3)) / 0.6;
        const k = sst(tilt / 0.7);
        let r = 0.97 - 0.2 * k, g = 0.98 - 0.13 * k, bl = 1.0 - 0.04 * k;
        if (!b.type && u <= 0 && u >= -1.3 && Math.abs(v) < 4.4) { r = 0.05; g = 0.22; bl = 0.85; }
        col[o * 4] = r * 255; col[o * 4 + 1] = g * 255; col[o * 4 + 2] = bl * 255; col[o * 4 + 3] = 255;
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < nu - 1; i++) {
        const a = v0 + j * nu + i, c = a + nu;
        idx[io++] = a; idx[io++] = c; idx[io++] = a + 1; idx[io++] = a + 1; idx[io++] = c; idx[io++] = c + 1;
      }
      v0 += nu * (NV + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.name = 'bosses'; m.userData.noTile = true; m.userData.noCull = true; m.visible = false;
    ctx.scene.add(m);
    tuiles.push([m, cx, cz]);
  }
  let tT = 0;
  ctx.updatables.push((dt) => {
    if ((tT -= dt) > 0) return;
    tT = 0.5;
    const c = ctx.camera.position;
    for (const [m, x, z] of tuiles) m.visible = Math.hypot(x - c.x, z - c.z) < 1900;
  });
  const m4 = new THREE.Matrix4();
  const K = liste.filter((b) => b.type === 0);
  if (K.length) {
    // jalon : perche de 2,8 m et fanion (visibles de loin)
    const perche = new THREE.CylinderGeometry(0.07, 0.07, 2.8, 5).translate(0, 1.4, 0).toNonIndexed();
    const fanion = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 2.8, 0, 0, 2.1, 0, 0.9, 2.45, 0, 0, 2.8, 0, 0.9, 2.45, 0, 0, 2.1, 0], 3));
    fanion.computeVertexNormals();
    const pg = new THREE.BufferGeometry();
    for (const k of ['position', 'normal']) pg.setAttribute(k, new THREE.Float32BufferAttribute([...perche.attributes[k].array, ...fanion.attributes[k].array], 3));
    const pm = new THREE.MeshLambertMaterial({ color: 0xff6a10, emissive: 0x551c00 });
    const im = new THREE.InstancedMesh(pg, pm, K.length * 2);
    let n = 0;
    for (const b of K) for (const sg of [-1, 1]) {
      const v = sg * 5.6 * b.s, x = b.x - b.dz * v, z = b.z + b.dx * v;
      m4.makeRotationY(Math.atan2(-b.dz, b.dx)).setPosition(x, H0(x, z) - 0.1, z);
      im.setMatrixAt(n++, m4);
    }
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.name = 'bosses-jalons';
    ctx.scene.add(im);
    lodInstances(im, { maxD: 420 });
  }
  ctx.bosses = { n: liste.length, tremplins: K.length, liste };
  return { extra, liste };
}
