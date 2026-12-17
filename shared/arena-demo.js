// MODE DÉMOLITION DE L'ARÈNE (17/12/2026, demande de Polo : « un mur au
// centre qu'on pourrait détruire à la grenade ou au lance-roquette pour
// accéder à la partie ennemie », « un gros bâtiment dans chaque camp qu'il
// faille détruire pour récupérer le drapeau »). Module PUR, lu par le
// serveur (autorité : quels morceaux tombent, grille et ligne de tir des
// bots) et par le client (morceaux à dessiner, colliders, physique Jolt).
//
// Trois ouvrages en béton découpés à l'avance (shared/fracture.js) :
//   0 — le MUR CENTRAL : deux pans le long de x = 0, du socle de Louis XIV
//       jusqu'aux façades (z = ±58) — 17/12/2026, Polo : « il faut qu'il
//       fasse toute l'arène et qu'on soit obligé de le casser pour passer ».
//       4,8 m : hors de portée d'un saut depuis un toit de conteneur (2,64 m
//       + 1,9 m) ; il coupe les deux escaliers posés sur x = 0 (z = ±24) ;
//   1, 2 — le QG de chaque camp (bunker fermé, toit de béton) : le DRAPEAU
//       est dedans, il faut l'éventrer pour aller le chercher.
// Une explosion libère les morceaux en place dans son rayon, puis tout ce
// qui ne tient plus (solidité par portée : sansAppuiPortee). Le serveur
// envoie la liste des morceaux tombés ; le client ne décide de rien.
//
// Repère d'un panneau (comme fracture.js) : x le long, y vers le haut
// (0 = pied), z dans l'épaisseur ; monde = o + Ry(yaw)·Rx(pitch)·local
// (même convention que THREE.Euler(pitch, yaw, 0, 'YXZ')).

import { fracturerMur, typerLiens, sansAppuiPortee } from './fracture.js';

export const DEMO = {
  // mur central (x = 0), un pan de chaque côté du socle de la statue
  mur: { z0: 2.97, z1: 58.3, h: 4.8, t: 0.55, taille: 0.82 },
  // QG du camp 0 (ouest) ; le camp 1 est le demi-tour (x, z) → (−x, −z)
  qg: { x0: -68.5, x1: -60.5, z0: -4, z1: 4, h: 3.6, t: 0.5, toit: 0.35, taille: 0.58 },
  // rayon de démolition selon l'arme (code WPN du serveur)
  // (grenade 100 : 2,3 m — elle rebondit sur le béton et saute souvent à un
  // mètre de lui ; à 1,55 m elle ne cassait presque rien, retour de Polo)
  rayon: { 100: 2.3, 101: 1.6, 102: 2.2, 104: 2.3, 113: 2.2 },
  rayonDefaut: 1.4,
  // roquette : souffle (dégâts) et cadence
  roquette: { R: 3.4, D: 85, cadence: 1500, vitesse: 55 },
};
// drapeau d'un camp : au milieu de son QG
export const demoDrapeau = (t) => {
  const x = (DEMO.qg.x0 + DEMO.qg.x1) / 2, z = (DEMO.qg.z0 + DEMO.qg.z1) / 2;
  return t ? [-x, -z] : [x, z];
};

// Panneaux de chaque ouvrage (bande = peinture de l'atlas côté client)
export function demoPanneaux() {
  const M = DEMO.mur, Q = DEMO.qg, out = [];
  const L = M.z1 - M.z0, zc = (M.z0 + M.z1) / 2;
  // mur central : deux pans le long de z (yaw π/2 : x local → −z monde)
  for (const s of [1, -1]) {
    out.push({ s: 0, bande: 'mur', w: L, h: M.h, t: M.t, taille: M.taille, seed: s > 0 ? 401 : 402, o: [0, 0, s * zc], yaw: Math.PI / 2, pitch: 0, sol: true, portee: 3 });
  }
  for (const team of [0, 1]) {
    const m = team ? -1 : 1, dy = team ? Math.PI : 0;
    const P = (o, yaw, w, h, t, extra) => out.push({ s: 1 + team, bande: 'qg', w, h, t, taille: Q.taille, o: [o[0] * m, o[1], o[2] * m], yaw: yaw + dy, pitch: 0, sol: true, portee: 3, ...extra });
    const cx = (Q.x0 + Q.x1) / 2, W = Q.x1 - Q.x0, D = Q.z1 - Q.z0, t = Q.t;
    P([cx, 0, Q.z0 + t / 2], 0, W, Q.h, t, { seed: 411 });                  // nord (pleine longueur)
    P([cx, 0, Q.z1 - t / 2], 0, W, Q.h, t, { seed: 412 });                  // sud
    P([Q.x0 + t / 2, 0, 0], Math.PI / 2, D - 2 * t, Q.h, t, { seed: 413 }); // ouest (entre les deux)
    P([Q.x1 - t / 2, 0, 0], Math.PI / 2, D - 2 * t, Q.h, t, { seed: 414 }); // est (face au centre)
    // toit : dalle posée sur les murs (pitch −π/2 : y local → −z monde)
    P([cx, Q.h + Q.toit / 2, Q.z1], 0, W, D, Q.toit, { seed: 415, pitch: -Math.PI / 2, sol: false, portee: 5, taille: 0.9 });
  }
  return out;
}

// repère du panneau → monde
export function versMonde(pn, x, y, z) {
  const cp = Math.cos(pn.pitch), sp = Math.sin(pn.pitch), cy = Math.cos(pn.yaw), sy = Math.sin(pn.yaw);
  const y1 = y * cp - z * sp, z1 = y * sp + z * cp;
  return [pn.o[0] + x * cy + z1 * sy, pn.o[1] + y1, pn.o[2] - x * sy + z1 * cy];
}

// Tous les morceaux, dans l'ordre des panneaux puis des cellules (le client
// et le serveur les numérotent pareil). Calculé une fois.
let cache = null;
export function construireDemo() {
  if (cache) return cache;
  const panneaux = demoPanneaux();
  const pieces = [];
  const structs = [];
  for (let pi = 0; pi < panneaux.length; pi++) {
    const pn = panneaux[pi];
    const f = fracturerMur({ w: pn.w, h: pn.h, taille: pn.taille, seed: pn.seed, bas: 1.6 });
    const base = pieces.length;
    for (const cell of f.cellules) {
      const c = versMonde(pn, cell.cx, cell.cy, 0);
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      let r = 0;
      for (const [x, y] of cell.poly) {
        for (const z of [-pn.t / 2, pn.t / 2]) {
          const w = versMonde(pn, x, y, z);
          for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], w[k]); b[k + 3] = Math.max(b[k + 3], w[k]); }
          r = Math.max(r, Math.hypot(x - cell.cx, y - cell.cy, z));
        }
      }
      pieces.push({ s: pn.s, panneau: pi, cell, c, r, b, sol: pn.sol && cell.sol, portee: pn.portee, voisins: cell.voisins.map((j) => base + j) });
    }
    (structs[pn.s] ??= { i0: base, i1: base }).i1 = pieces.length;
  }
  // voisins d'un panneau à l'autre : boîtes qui se touchent (3 cm)
  const e = 0.03;
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i];
    for (let j = i + 1; j < pieces.length; j++) {
      const b = pieces[j];
      if (a.panneau === b.panneau || a.s !== b.s) continue;
      if (a.b[0] - e > b.b[3] || b.b[0] - e > a.b[3] || a.b[1] - e > b.b[4] || b.b[1] - e > a.b[4] || a.b[2] - e > b.b[5] || b.b[2] - e > a.b[5]) continue;
      a.voisins.push(j); b.voisins.push(i);
    }
  }
  // boîte de chaque ouvrage (tri rapide des rayons)
  for (const st of structs) {
    st.b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = st.i0; i < st.i1; i++) for (let k = 0; k < 3; k++) { st.b[k] = Math.min(st.b[k], pieces[i].b[k]); st.b[k + 3] = Math.max(st.b[k + 3], pieces[i].b[k + 3]); }
  }
  const appui = pieces.map((p) => ({ c: p.c, voisins: p.voisins, sol: p.sol, portee: p.portee }));
  cache = { panneaux, pieces, structs, appui, liens: typerLiens(appui), n: pieces.length };
  return cache;
}

export const nouvelEtat = (D) => new Uint8Array(D.n).fill(1);

// Explosion en p (repère de l'arène) de rayon R : morceaux arrachés par le
// souffle (f) puis ceux qui ne tiennent plus (c). Modifie enPlace.
export function exploserDemo(D, enPlace, p, R) {
  const f = [];
  for (const st of D.structs) {
    const b = st.b, m = R + 1;
    if (p[0] < b[0] - m || p[0] > b[3] + m || p[1] < b[1] - m || p[1] > b[4] + m || p[2] < b[2] - m || p[2] > b[5] + m) continue;
    for (let i = st.i0; i < st.i1; i++) {
      if (!enPlace[i]) continue;
      const P = D.pieces[i];
      if (Math.hypot(P.c[0] - p[0], P.c[1] - p[1], P.c[2] - p[2]) <= R + P.r * 0.4) { enPlace[i] = 0; f.push(i); }
    }
  }
  if (!f.length) return { f, c: [] };
  const c = sansAppuiPortee(D.appui, D.liens, enPlace);
  for (const i of c) enPlace[i] = 0;
  return { f, c };
}

// Premier morceau en place touché par le segment a → b (fraction t, ou −1)
export function rayonDemo(D, enPlace, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let best = Infinity, bi = -1;
  const slab = (bx) => {
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(d[k]) < 1e-9) { if (a[k] < bx[k] || a[k] > bx[k + 3]) return -1; continue; }
      let u = (bx[k] - a[k]) / d[k], v = (bx[k + 3] - a[k]) / d[k];
      if (u > v) [u, v] = [v, u];
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      if (t0 > t1) return -1;
    }
    return t0;
  };
  for (const st of D.structs) {
    if (slab(st.b) < 0) continue;
    for (let i = st.i0; i < st.i1; i++) {
      if (!enPlace[i]) continue;
      const t = slab(D.pieces[i].b);
      if (t >= 0 && t < best) { best = t; bi = i; }
    }
  }
  return bi < 0 ? { t: -1, i: -1 } : { t: best, i: bi };
}

// Boîtes des morceaux en place, au format des collisions partagées
// (arenaBoxes : x0, x1, z0, z1, y0, y1) — grenades qui rebondissent
export function boitesDemo(D, enPlace) {
  const out = [];
  for (let i = 0; i < D.n; i++) {
    if (!enPlace[i]) continue;
    const b = D.pieces[i].b;
    out.push({ x0: b[0], x1: b[3], y0: b[1], y1: b[4], z0: b[2], z1: b[5] });
  }
  return out;
}

// Liste des morceaux tombés ↔ état (rattrapage d'un joueur qui arrive)
export const tombes = (enPlace) => { const o = []; for (let i = 0; i < enPlace.length; i++) if (!enPlace[i]) o.push(i); return o; };
