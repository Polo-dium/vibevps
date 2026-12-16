import * as T from 'three';
import { sculpt, paint } from '../render/sculpt.js';
import { Kit } from './monuments.js';
import { makeRand } from './layout.js';
import { state } from '../state.js';

// PÉDALOS ET BARQUES DU LAC DE LA TÊTE D'OR (16/12/2026, demande de Polo) :
//  - un EMBARCADÈRE (ponton de bois praticable) près du pont de l'île du
//    Souvenir, des pédalos à TÊTE DE CANARD amarrés le long, deux barques ;
//  - une flottille qui navigue en boucles sur l'eau dormante (pédalos avec
//    deux promeneurs, barques avec un rameur dont les rames battent), calée
//    sur Date.now() : mêmes bateaux au même endroit pour tous, aucun réseau ;
//  - on MONTE sur un pédalo amarré (E → deux choix : monter, ou demander
//    pourquoi une tête de canard — clin d'œil à OSS 117 : Rio ne répond plus,
//    la vraie réplique la première fois, une adaptation ensuite) ; à bord,
//    avancer / tourner au clavier, au joystick ou à la manette, on voit ses
//    JAMBES PÉDALER et le pédalier tourner ; E près de la berge = descendre.
// Tout est local (le pédalo pris n'est pas vu des autres joueurs).
// Draw calls : coques des pédalos, promeneurs, barques, rameurs, rames,
// ponton = 6, + 3 pour son propre pédalo. Rien au-delà de 1,1 km du lac.

const tau = Math.PI * 2;
const opaque = () => new T.MeshLambertMaterial({ vertexColors: true });

// --- Le pédalo à tête de canard (sculpté ; avant = −z, ligne d'eau y = 0) ---
const P = { CORPS: 0, BEC: 1, SIEGE: 2, OEIL: 3, PRUNELLE: 4, COQUE: 5 };
export function pedaloGeometry(cell) {
  const { CORPS, BEC, SIEGE, OEIL, PRUNELLE, COQUE } = P;
  return sculpt([
    // coque : deux flotteurs fondus en un ventre de canard
    { t: 'ell', c: [0, 0.16, 0.12], r: [0.74, 0.3, 1.28], slot: CORPS, k: 0.1 },
    { t: 'ell', c: [0, -0.02, 0.1], r: [0.66, 0.16, 1.18], slot: COQUE, k: 0.08 },
    // le cockpit, creusé dans le dos du canard
    { t: 'box', c: [0, 0.66, 0.22], h: [0.56, 0.36, 0.6], round: 0.1, sub: true, k: 0.06 },
    // banquette et dossier pour deux
    { t: 'box', c: [0, 0.4, 0.5], h: [0.56, 0.05, 0.2], round: 0.03, slot: SIEGE, k: 0.03 },
    { t: 'box', c: [0, 0.62, 0.72], h: [0.56, 0.2, 0.05], round: 0.03, rot: [-0.22, 0, 0], slot: SIEGE, k: 0.03 },
    // ailes repliées et queue relevée
    { t: 'ell', c: [-0.7, 0.36, 0.18], r: [0.09, 0.15, 0.62], slot: CORPS, k: 0.06 },
    { t: 'ell', c: [0.7, 0.36, 0.18], r: [0.09, 0.15, 0.62], slot: CORPS, k: 0.06 },
    { t: 'ell', c: [0, 0.46, 1.22], r: [0.32, 0.16, 0.26], rot: [0.65, 0, 0], slot: CORPS, k: 0.08 },
    // cou, tête, bec, yeux
    { t: 'cone', a: [0, 0.3, -0.82], b: [0, 1.12, -1.02], r1: 0.24, r2: 0.15, slot: CORPS, k: 0.12 },
    { t: 'sphere', c: [0, 1.3, -1.08], r: 0.27, slot: CORPS, k: 0.1 },
    { t: 'ell', c: [0, 1.24, -1.36], r: [0.15, 0.06, 0.17], slot: BEC, k: 0.04 },
    { t: 'sphere', c: [-0.17, 1.39, -1.22], r: 0.065, slot: OEIL, k: 0.02 },
    { t: 'sphere', c: [0.17, 1.39, -1.22], r: 0.065, slot: OEIL, k: 0.02 },
    { t: 'sphere', c: [-0.2, 1.4, -1.27], r: 0.032, slot: PRUNELLE, k: 0.01 },
    { t: 'sphere', c: [0.2, 1.4, -1.27], r: 0.032, slot: PRUNELLE, k: 0.01 },
  ], { cell });
}
export function pedaloPalette() {
  const C = (h) => new T.Color(h);
  const p = [];
  p[P.CORPS] = C(0xf3c533); p[P.BEC] = C(0xef7a1d); p[P.SIEGE] = C(0x2f6fb5);
  p[P.OEIL] = C(0xffffff); p[P.PRUNELLE] = C(0x151515); p[P.COQUE] = C(0xe9e4d6);
  return p;
}

// promeneurs assis (deux par pédalo qui navigue) : buste, bras, tête
function promeneurGeometry(cell) {
  return sculpt([
    { t: 'ell', c: [0, 0.32, 0], r: [0.19, 0.27, 0.13], slot: 0, k: 0.06 },
    { t: 'cone', a: [-0.18, 0.5, 0], b: [-0.2, 0.25, -0.22], r1: 0.055, r2: 0.045, slot: 0, k: 0.04 },
    { t: 'cone', a: [0.18, 0.5, 0], b: [0.2, 0.25, -0.22], r1: 0.055, r2: 0.045, slot: 0, k: 0.04 },
    { t: 'sphere', c: [0, 0.72, -0.01], r: 0.11, slot: 1, k: 0.05 },
    { t: 'ell', c: [0, 0.79, 0.02], r: [0.115, 0.07, 0.115], slot: 2, k: 0.03 },
  ], { cell });
}

// --- La barque à rames (coque bois, bancs) ---
function barqueGeometry() {
  const k = new Kit(null, 0, 0, 0, 1, 0);
  const contour = [[-0.52, 1.62], [-0.8, 0.65], [-0.79, -0.65], [-0.56, -1.31], [0, -1.95], [0.56, -1.31], [0.79, -0.65], [0.8, 0.65], [0.52, 1.62]];
  const faces = [];
  for (let i = 0; i < contour.length; i++) {
    const [x, z] = contour[i], [X, Z] = contour[(i + 1) % contour.length];
    const a = [x, 0.46, z], b = [X, 0.46, Z], c = [X * 0.78, -0.08, Z * 0.8], d = [x * 0.78, -0.08, z * 0.8];
    faces.push(...[a, b, c, a, c, d, c, b, a, d, c, a].flat());
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(faces, 3));
  k.add('m', geo, { color: 0x8c4a2c });
  k.box('m', -0.6, 0.6, 0, 0.08, -1.25, 1.2, 0xb8804a);
  for (const z of [-0.65, 0.2, 1.05]) k.box('m', -0.74, 0.74, 0.3, 0.37, z - 0.14, z + 0.14, 0xe7c38b);
  for (let i = 0; i < contour.length - 1; i++) {
    const [x, z] = contour[i], [X, Z] = contour[i + 1];
    const g = new T.BoxGeometry(0.07, 0.07, Math.hypot(X - x, Z - z));
    k.add('m', g, { u: (x + X) / 2, y: 0.47, v: (z + Z) / 2, ry: Math.atan2(X - x, Z - z), color: 0xf2e3c2 });
  }
  const parts = k.parts.get('m');
  const out = new T.BufferGeometry();
  const merged = mergeAll(parts);
  out.copy(merged);
  return out;
}
function mergeAll(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

// rameur (assis face à l'arrière, comme on rame) et rame
function rameurGeometry(cell) {
  return sculpt([
    { t: 'ell', c: [0, 0.32, 0], r: [0.2, 0.28, 0.14], slot: 0, k: 0.06 },
    { t: 'cone', a: [-0.19, 0.5, 0], b: [-0.32, 0.36, 0.3], r1: 0.055, r2: 0.045, slot: 0, k: 0.04 },
    { t: 'cone', a: [0.19, 0.5, 0], b: [0.32, 0.36, 0.3], r1: 0.055, r2: 0.045, slot: 0, k: 0.04 },
    { t: 'sphere', c: [0, 0.73, 0.01], r: 0.11, slot: 1, k: 0.05 },
    { t: 'ell', c: [0, 0.8, -0.01], r: [0.12, 0.06, 0.12], slot: 2, k: 0.03 },
  ], { cell });
}
function rameGeometry() {
  // de la dame de nage (origine) vers l'extérieur (+x), pelle au bout
  const manche = new T.CylinderGeometry(0.025, 0.025, 2.3, 6);
  manche.rotateZ(Math.PI / 2);
  manche.translate(0.85, 0, 0);
  const pelle = new T.BoxGeometry(0.45, 0.02, 0.15);
  pelle.translate(1.85, 0, 0);
  const list = [manche, pelle].map((g) => {
    const gg = g.toNonIndexed();
    const n = gg.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = 0.55; c[i * 3 + 1] = 0.36; c[i * 3 + 2] = 0.2; }
    gg.setAttribute('color', new T.BufferAttribute(c, 3));
    return gg;
  });
  return mergeAll(list);
}

// --- Jambes qui pédalent (son propre pédalo) : cuisse, tibia, chaussure ---
function membre(len, r1, r2, hex) {
  const g = new T.CylinderGeometry(r2, r1, len, 10, 1);
  g.rotateX(Math.PI / 2); // axe le long de +z
  g.translate(0, 0, len / 2);
  return new T.Mesh(g, new T.MeshLambertMaterial({ color: hex }));
}
function chaussure() {
  const g = new T.BoxGeometry(0.11, 0.09, 0.27);
  g.translate(0, 0.0, -0.06);
  return new T.Mesh(g, new T.MeshLambertMaterial({ color: 0xf2f2ee }));
}

// place de gauche du pédalo (repère du pédalo : avant = −z) — le joueur y est
// assis ; equipement.js recale le pédalo des joueurs distants depuis ce point
export const SIEGE_PEDALO = [-0.27, 0.46];

// RÉPLIQUES (Polo, 16/12/2026) : la première fois la vraie réplique du film
// (OSS 117 : Rio ne répond plus, 2009 — Hubert Bonisseur de La Bath), les
// fois suivantes l'adaptation du loueur de pédalos.
const REPLIQUE_FILM = '« Ce qui est difficile c’est la partie pédalo, c’est pas la partie canard. » — Hubert Bonisseur de La Bath';
const ADAPTATION = 'Le loueur : « La tête de canard ? Mais c’est rien, la tête de canard : un col, deux yeux, un bec, un mec la visse et puis voilà. Le génie, mon gone, c’est le pédalo. »';

export function buildLacLoisirs(ctx, { autour, niveau, pirogue }) {
  const M = ctx.waterMask;
  if (!M?.still || !ctx.scene) return null;
  const solBrut = ctx.terrainHeight;
  // eau dormante ET libre (pas l'île du Souvenir, pas son pont)
  const eau = (x, z) => {
    const c = Math.floor((x + M.bound) / M.res), r = Math.floor((z + M.bound) / M.res);
    return c >= 0 && r >= 0 && c < M.n && r < M.n && M.still[r * M.n + c] === 1 && solBrut(x, z) < niveau - 0.3;
  };
  const rand = makeRand(2009);
  const detail = ctx.detail === 'eleve' ? 0 : ctx.detail === 'bas' ? 2 : 1;

  // ---------------------------------------------------------- embarcadère
  // sur la berge, à 25-70 m de la pirogue : point de terre au bord de l'eau,
  // ponton tendu vers le large (sens = descente de la distance à l'eau)
  const d = M.stillDist;
  let emb = null;
  const P0 = pirogue ? [pirogue.x, pirogue.z] : [autour[0] - 120, autour[1]];
  for (let r = 25; r < 220 && !emb; r += 3) {
    for (let a = 0; a < tau && !emb; a += 3 / r) {
      const x = P0[0] + Math.cos(a) * r, z = P0[1] + Math.sin(a) * r;
      const ds = d(x, z);
      if (!(ds > 0.6 && ds < 3) || M.isWater(x, z)) continue;
      const gx = d(x + 2, z) - d(x - 2, z), gz = d(x, z + 2) - d(x, z - 2), gl = Math.hypot(gx, gz);
      if (gl < 0.5) continue;
      const ux = -gx / gl, uz = -gz / gl; // vers le large
      const px = -uz, pz = ux; // le long de la rive
      let ok = true;
      // ponton de 10 m, pédalos des deux côtés, puis un vrai plan d'eau devant
      // (pas un chenal sous le pont de l'île : on doit pouvoir manœuvrer)
      for (let t = 3; t <= 30 && ok; t += 2) for (const s of (t <= 13 ? [-4.2, 0, 4.2] : [-10, -5, 0, 5, 10])) {
        if (!eau(x + ux * t + px * s, z + uz * t + pz * s)) ok = false;
      }
      if (ok && (ctx.colliders.nearby?.(x, z, 6) ?? []).length) ok = false;
      if (ok) emb = { x, z, ux, uz, px, pz };
    }
  }
  const out = { embarcadere: emb, pedalos: 0, barques: 0 };
  ctx.lacLoisirs = out;
  if (!emb) return out;
  const yDeck = niveau + 0.42;
  {
    const k = new Kit(ctx, emb.x, emb.z, yDeck, emb.ux, emb.uz);
    // repère : u = vers le large, v = le long de la rive
    const L = 10;
    k.box('m', -1.5, L, -0.12, 0, -1.4, 1.4, 0x9a7650, { collide: false });
    for (let u = -1; u < L; u += 0.42) k.box('m', u, u + 0.36, 0, 0.015, -1.4, 1.4, 0xb08b60);
    for (let u = 0; u <= L; u += 2.5) for (const v of [-1.35, 1.35]) {
      k.box('m', u - 0.1, u + 0.1, -1.9, 0.5, v - 0.1, v + 0.1, 0x5c4630);
    }
    // bittes d'amarrage et petit guichet du loueur
    for (let u = 1.5; u < L; u += 2.6) for (const v of [-1.25, 1.25]) k.box('m', u - 0.07, u + 0.07, 0, 0.35, v - 0.07, v + 0.07, 0x2c2a28);
    k.box('m', -3.6, -1.6, 0, 2.3, -1.2, 1.2, 0x2f5d3a, { collide: true });
    k.box('m', -3.75, -1.45, 2.3, 2.45, -1.35, 1.35, 0xc23b2f);
    k.box('m', -1.62, -1.58, 0.9, 1.9, -0.9, 0.9, 0xe9ddb8);
    k.build({ m: opaque() }, 'Embarcadère du lac', 0.3);
    // le ponton est un sol praticable
    const ux = emb.ux, uz = emb.uz;
    ctx.terrainHeight = (x, z) => {
      const dx = x - emb.x, dz = z - emb.z, u = dx * ux + dz * uz, v = dx * emb.px + dz * emb.pz;
      if (u > -1.5 && u < L && Math.abs(v) < 1.4) return Math.max(yDeck, solBrut(x, z));
      return solBrut(x, z);
    };
    ctx.pois?.push({ id: 'embarcadere', nom: 'Embarcadère (pédalos)', emoji: '🦆', x: emb.x + ux * 4, z: emb.z + uz * 4 });
  }
  const sol = ctx.terrainHeight;
  const W = (u, v) => [emb.x + emb.ux * u + emb.px * v, emb.z + emb.uz * u + emb.pz * v];
  const capLarge = Math.atan2(-emb.ux, -emb.uz); // cap qui regarde le large (avant = −z)

  // ---------------------------------------------------- boucles de la flottille
  const boucles = [];
  const prises = [...(ctx.cygnes ?? [])];
  for (let essai = 0; essai < 700 && boucles.length < 9; essai++) {
    const cx = autour[0] + (rand() - 0.5) * 900, cz = autour[1] + (rand() - 0.5) * 900, r = 16 + rand() * 26;
    let ok = prises.every((b) => Math.hypot(b.cx - cx, b.cz - cz) > b.r + r + 12);
    for (let a = 0; ok && a < tau; a += 0.3) for (const rr of [r - 5, r, r + 5]) if (!eau(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr)) { ok = false; break; }
    if (!ok) continue;
    const b = { cx, cz, r, sens: rand() < 0.5 ? 1 : -1, v: 0.45 + rand() * 0.35, phase: rand() * tau, pedalo: boucles.length % 3 !== 2 };
    boucles.push(b); prises.push(b);
  }
  const navP = boucles.filter((b) => b.pedalo), navB = boucles.filter((b) => !b.pedalo);
  const AMARRES = 4;

  // ------------------------------------------------------------- géométries
  const cellP = [0.045, 0.07, 0.09][detail];
  const geoP = paint(pedaloGeometry(cellP), pedaloPalette());
  const pedalos = new T.InstancedMesh(geoP, opaque(), AMARRES + navP.length);
  pedalos.name = 'Pédalos canard';
  const promC = [new T.Color(0xd8483a), new T.Color(0x2c6fb0), new T.Color(0xf0f0ea), new T.Color(0x3e8f4e), new T.Color(0xe3a33a)];
  const palProm = [new T.Color(0xffffff), new T.Color(0xe0b493), new T.Color(0x4a3426)];
  const promeneurs = new T.InstancedMesh(paint(promeneurGeometry([0.035, 0.05, 0.06][detail]), palProm), opaque(), navP.length * 2);
  promeneurs.name = 'Promeneurs en pédalo';
  const geoB = barqueGeometry();
  const barques = new T.InstancedMesh(geoB, opaque(), 2 + navB.length);
  barques.name = 'Barques à rames';
  const rameurs = new T.InstancedMesh(paint(rameurGeometry([0.035, 0.05, 0.06][detail]), palProm), opaque(), Math.max(1, navB.length));
  rameurs.name = 'Rameurs';
  const rames = new T.InstancedMesh(rameGeometry(), opaque(), Math.max(1, navB.length * 2));
  rames.name = 'Rames';
  const tous = [pedalos, promeneurs, barques, rameurs, rames];
  for (const m of tous) {
    m.frustumCulled = false;
    m.userData.noCull = m.userData.teteDor = true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    ctx.scene.add(m);
  }
  let iCol = 0;
  for (let i = 0; i < navP.length * 2; i++) promeneurs.setColorAt(i, promC[(i * 3 + 1) % promC.length]);
  for (let i = 0; i < navB.length; i++) rameurs.setColorAt(i, promC[(i * 2 + 3) % promC.length]);
  for (let i = 0; i < AMARRES + navP.length; i++) {
    // quelques canards blancs ou bleus parmi les jaunes
    const c = i % 5 === 3 ? new T.Color(1.15, 1.25, 1.35) : i % 5 === 4 ? new T.Color(0.75, 0.95, 1.25) : new T.Color(1, 1, 1);
    pedalos.setColorAt(i, c);
    iCol++;
  }

  const ponton = (x, z) => {
    const dx = x - emb.x, dz = z - emb.z, u = dx * emb.ux + dz * emb.uz, v = dx * emb.px + dz * emb.pz;
    return u > -1.6 && u < 10.1 && Math.abs(v) < 1.5;
  };
  const libre = (x, z, h) => {
    const c = Math.cos(h), s = Math.sin(h);
    for (const [lx, lz] of [[-0.75, -1.3], [0.75, -1.3], [-0.75, 1.3], [0.75, 1.3], [0, -1.45]]) {
      const X = x + lx * c + lz * s, Z = z - lx * s + lz * c;
      if (!eau(X, Z) || ponton(X, Z)) return false;
    }
    return true;
  };
  // places à quai : pédalos À COUPLE d'un côté (flanc contre flanc, cul au
  // ponton, nez vers l'eau libre), barques de l'autre, le long du ponton
  // (la rive n'est pas forcément perpendiculaire au ponton : chaque place
  // est cherchée là où la coque tient entière dans l'eau libre)
  const places = (side) => {
    const h = Math.atan2(-emb.px * side, -emb.pz * side), res = [];
    const fx = -Math.sin(h), fz = -Math.cos(h);
    // la coque doit tenir, et aussi pouvoir sortir : 2,5 m devant, et en
    // tournant de 20° d'un côté comme de l'autre
    const sortie = (x, z) => libre(x, z, h) && libre(x + fx * 2.5, z + fz * 2.5, h) &&
      libre(x + fx * 1.2, z + fz * 1.2, h + 0.35) && libre(x + fx * 1.2, z + fz * 1.2, h - 0.35);
    for (let u = 1.2; u < 9.8 && res.length < AMARRES; u += 0.25) {
      for (const v of [2.95, 3.3, 3.7]) {
        const [x, z] = W(u, v * side);
        if (!sortie(x, z) || res.some((q) => Math.hypot(q.x - x, q.z - z) < 1.95)) continue;
        res.push({ x, z, h, pris: false });
        break;
      }
    }
    return res;
  };
  const A = places(1), B = places(-1);
  const sideP = A.length >= B.length ? 1 : -1;
  const quai = sideP === 1 ? A : B;
  const quaiB = [];
  for (let u = 9.6; u > 1 && quaiB.length < 2; u -= 0.5) {
    const [x, z] = W(u, -2.4 * sideP);
    if (eau(x, z) && eau(...W(u - 1.9, -2.4 * sideP)) && eau(...W(u + 1.9, -2.4 * sideP)) && quaiB.every(([a, b]) => Math.hypot(a - x, b - z) > 4.2)) quaiB.push([x, z]);
  }
  pedalos.count = quai.length + navP.length;
  barques.count = quaiB.length + navB.length;
  out.pedalos = pedalos.count;
  out.barques = barques.count;

  // ------------------------------------------------------------- animation
  const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v3 = new T.Vector3(), s1 = new T.Vector3(1, 1, 1);
  const off = new T.Vector3(), qq = new T.Quaternion(), xAxe = new T.Vector3(1, 0, 0), zAxe = new T.Vector3(0, 0, 1);
  const pose = (im, i, x, y, z, h) => {
    q.setFromAxisAngle(up, h);
    im.setMatrixAt(i, m4.compose(v3.set(x, y, z), q, s1));
  };
  const surBoucle = (b, t, retard = 0) => {
    const a = b.phase + (b.sens * b.v * t) / b.r - (b.sens * retard) / b.r;
    const x = b.cx + Math.cos(a) * b.r, z = b.cz + Math.sin(a) * b.r;
    const vx = -Math.sin(a) * b.sens, vz = Math.cos(a) * b.sens;
    return { x, z, h: Math.atan2(-vx, -vz) };
  };
  const loin = () => {
    const p = ctx.playerPos?.();
    return p && Math.hypot(p.x - autour[0], p.z - autour[1]) > 1100;
  };
  ctx.updatables.push(() => {
    const cache = loin();
    for (const m of tous) m.visible = !cache;
    if (cache) return;
    const t = Date.now() / 1000;
    let ip = 0, ipr = 0;
    for (const s of quai) {
      const bob = Math.sin(t * 1.1 + s.x) * 0.02;
      pose(pedalos, ip++, s.x, s.pris ? -100 : niveau + bob, s.z, s.h + Math.sin(t * 0.4 + s.z) * 0.03);
    }
    for (const b of navP) {
      const { x, z, h } = surBoucle(b, t);
      const bob = Math.sin(t * 1.3 + b.phase) * 0.025;
      pose(pedalos, ip++, x, niveau + bob, z, h);
      // deux promeneurs côte à côte sur la banquette
      for (const sx of [-0.27, 0.27]) {
        off.set(sx, 0.38, 0.42).applyAxisAngle(up, h);
        pose(promeneurs, ipr++, x + off.x, niveau + bob + off.y, z + off.z, h);
      }
    }
    let ib = 0, ir = 0, io = 0;
    for (const [x, z] of quaiB) pose(barques, ib++, x, niveau + Math.sin(t + x) * 0.02, z, capLarge);
    for (const b of navB) {
      const { x, z, h } = surBoucle(b, t);
      const bob = Math.sin(t * 1.2 + b.phase) * 0.025;
      pose(barques, ib++, x, niveau + bob, z, h);
      // le rameur est assis face à l'arrière (h + π)
      off.set(0, 0.32, 0.2).applyAxisAngle(up, h);
      pose(rameurs, ir++, x + off.x, niveau + bob + off.y, z + off.z, h + Math.PI);
      // rames : balayage d'avant en arrière, pelle levée au retour
      const ph = t * 2.2 + b.phase;
      // pelle dans l'eau pendant la passée, relevée au retour
      const balai = Math.sin(ph) * 0.55, baisse = 0.3 - Math.max(0, Math.cos(ph)) * 0.18;
      for (const cote of [-1, 1]) {
        off.set(cote * 0.78, 0.47, 0.1).applyAxisAngle(up, h);
        q.setFromAxisAngle(up, h + (cote > 0 ? 0 : Math.PI) + cote * balai);
        qq.setFromAxisAngle(zAxe, -baisse);
        q.multiply(qq);
        rames.setMatrixAt(io++, m4.compose(v3.set(x + off.x, niveau + bob + off.y, z + off.z), q, s1));
      }
    }
    for (const m of tous) m.instanceMatrix.needsUpdate = true;
  });
  void iCol; void xAxe;

  // ------------------------------------------------------ son propre pédalo
  const moi = new T.Group();
  moi.name = 'Mon pédalo';
  moi.visible = false;
  moi.add(new T.Mesh(paint(pedaloGeometry(0.035), pedaloPalette()), opaque()));
  // pédalier : axe, deux manivelles, deux pédales
  const AXE = new T.Vector3(0, 0.42, -0.22), MANI = 0.14;
  const pedalier = new T.Group();
  pedalier.position.copy(AXE);
  const fer = new T.MeshLambertMaterial({ color: 0x3a3d42 });
  const axeG = new T.CylinderGeometry(0.025, 0.025, 0.9, 8);
  axeG.rotateZ(Math.PI / 2);
  pedalier.add(new T.Mesh(axeG, fer));
  const manivelles = [];
  for (const sx of [-0.37, -0.17]) {
    const mani = new T.Mesh(new T.BoxGeometry(0.03, MANI, 0.035), fer);
    mani.geometry.translate(0, MANI / 2, 0);
    mani.position.x = sx;
    pedalier.add(mani);
    manivelles.push(mani);
  }
  // les manivelles tournent avec le pédalier (en opposition)
  manivelles[1].rotation.x = Math.PI;
  moi.add(pedalier);
  // jambes du joueur (place de gauche)
  const L1 = 0.46, L2 = 0.47;
  const HANCHE = [new T.Vector3(-0.37, 0.52, 0.36), new T.Vector3(-0.17, 0.52, 0.36)];
  const jambes = HANCHE.map(() => {
    const cuisse = membre(L1, 0.07, 0.055, 0x3b4f7a), tibia = membre(L2, 0.05, 0.04, 0x3b4f7a), pied = chaussure();
    const rotule = new T.Mesh(new T.SphereGeometry(0.058, 10, 8), cuisse.material);
    moi.add(cuisse, tibia, pied, rotule);
    return { cuisse, tibia, pied, rotule };
  });
  ctx.scene.add(moi);
  const ride = { on: false, x: 0, z: 0, h: 0, v: 0, w: 0, crank: 0, quai: null, since: 0 };
  const genou = new T.Vector3(), pedale = new T.Vector3(), dir = new T.Vector3();
  function poseJambes() {
    pedalier.rotation.x = -ride.crank;
    jambes.forEach((j, k) => {
      const ang = ride.crank + k * Math.PI;
      // pédale (repère du pédalo) : plan y-z, sur le cercle de la manivelle
      const sx = HANCHE[k].x;
      pedale.set(sx, AXE.y + Math.cos(ang) * MANI, AXE.z - Math.sin(ang) * MANI);
      const hanche = HANCHE[k];
      // genou : intersection des deux cercles, côté haut (genou plié vers le ciel)
      dir.subVectors(pedale, hanche);
      const D = Math.min(dir.length(), L1 + L2 - 0.005);
      const a = (L1 * L1 - L2 * L2 + D * D) / (2 * D), hk = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      dir.normalize();
      // perpendiculaire « vers le haut » dans le plan y-z de la jambe
      const nY = -dir.z, nZ = dir.y; // rotation de 90° dans (y, z)
      genou.set(hanche.x + dir.x * a, hanche.y + dir.y * a + nY * hk * Math.sign(nY || 1), hanche.z + dir.z * a + nZ * hk * Math.sign(nY || 1));
      j.cuisse.position.copy(hanche);
      j.cuisse.quaternion.setFromUnitVectors(zAxe, dir.copy(genou).sub(hanche).normalize());
      j.tibia.position.copy(genou);
      j.rotule.position.copy(genou);
      j.tibia.quaternion.setFromUnitVectors(zAxe, dir.copy(pedale).sub(genou).normalize());
      j.pied.position.copy(pedale);
      j.pied.rotation.set(0.15 * Math.cos(ang), 0, 0);
    });
  }
  // une coque de 2,6 × 1,5 m : coins testés contre l'eau libre (marge 0,4 m)
  const berge = () => {
    // un point de terre à moins de 4,5 m (pour descendre), le ponton compris
    let best = null, bd = 1e9;
    for (let a = 0; a < tau; a += 0.25) for (const r of [2, 3, 4.5]) {
      const x = ride.x + Math.cos(a) * r, z = ride.z + Math.sin(a) * r;
      if (M.isWater(x, z) && sol(x, z) < niveau + 0.3) continue;
      if (sol(x, z) < niveau - 0.3) continue;
      if (r < bd) { bd = r; best = [x, z]; }
    }
    return best;
  };

  // ------------------------------------------------- interaction et panneau
  const gate = { x: 1e9, z: 1e9, r: 2.6, label: 'E — Pédalo à tête de canard 🦆', action: () => (ride.on ? descendre() : ouvrirChoix()) };
  ctx.interactables?.push(gate);
  let proche = null;
  let panneau = null, clavier = null;
  function fermerChoix() {
    clavier?.abort();
    clavier = null;
    panneau?.remove();
    panneau = null;
    state.overlayOpen = false;
  }
  function ouvrirChoix() {
    if (!proche || panneau || ctx.isDriving?.()) return;
    const cible = proche;
    panneau = document.createElement('div');
    panneau.className = 'pedalo-choix';
    panneau.innerHTML = '<div class="pc-titre">🦆 Pédalo à tête de canard</div>';
    const bouton = (txt, fn) => {
      const b = document.createElement('button');
      b.textContent = txt;
      b.onclick = (e) => { e.stopPropagation(); fn(); };
      panneau.append(b);
    };
    bouton('1 — Monter', () => { fermerChoix(); monter(cible); });
    bouton('2 — Pourquoi un pédalo à tête de canard ?', () => { fermerChoix(); pourquoi(); });
    bouton('Échap — Laisser tomber', fermerChoix);
    document.body.append(panneau);
    state.overlayOpen = true;
    clavier = new AbortController();
    addEventListener('keydown', (e) => {
      const k = e.code;
      if (k === 'Digit1' || k === 'Numpad1') { e.preventDefault(); e.stopImmediatePropagation(); fermerChoix(); monter(cible); }
      else if (k === 'Digit2' || k === 'Numpad2') { e.preventDefault(); e.stopImmediatePropagation(); fermerChoix(); pourquoi(); }
      else if (k === 'Escape' || k === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); fermerChoix(); }
    }, { capture: true, signal: clavier.signal });
  }
  function pourquoi() {
    let n = 0;
    try { n = Number(localStorage.getItem('lyon_pedalo_canard') || 0); localStorage.setItem('lyon_pedalo_canard', String(n + 1)); } catch { /* stockage indisponible */ }
    ctx.notify?.(n === 0 ? `🦆 ${REPLIQUE_FILM}` : `🦆 ${ADAPTATION}`, 9000);
  }
  function monter(s) {
    if (ride.on || ctx.isDriving?.()) return;
    s.pris = true;
    ctx.rangerArme?.();
    Object.assign(ride, { on: true, x: s.x, z: s.z, h: s.h, v: 0, w: 0, crank: 0, quai: s, since: 0 });
    moi.visible = true;
    ctx.hideSelfBody = true;
    // position du joueur = la place de gauche, au niveau de la LIGNE D'EAU
    // (l'avatar vu par les autres s'assoit dessus, clip `sit`) ; œil à 1,32 m
    const siege = () => {
      off.set(SIEGE_PEDALO[0], 0, SIEGE_PEDALO[1]).applyAxisAngle(up, ride.h);
      return { x: ride.x + off.x, y: niveau + Math.sin(Date.now() / 900) * 0.015, z: ride.z + off.z, eye: 1.32 };
    };
    state.engin = { eq: 4, vry: ride.h }; // les autres joueurs voient le pédalo (controls.netState)
    ctx.rideFollow(siege);
    ctx.setLook?.(ride.h, -0.28);
    gate.label = 'E — Descendre du pédalo';
    ctx.notify?.('🦆 À l’eau, gone ! Avance / recule pour pédaler, gauche / droite pour tourner. E près de la berge pour descendre.', 7000);
  }
  function descendre(force = false) {
    if (!ride.on) return;
    const b = berge();
    if (!b && !force) { ctx.notify?.('🦆 Pédale jusqu’à la berge (ou au ponton) pour descendre.'); return; }
    ride.on = false;
    state.engin = null;
    ctx.rideFollow(null);
    ctx.hideSelfBody = false;
    moi.visible = false;
    // le pédalo reprend sa place à quai (le loueur s'en occupe)
    if (ride.quai) ride.quai.pris = false;
    const [x, z] = b ?? [emb.x - emb.ux * 2, emb.z - emb.uz * 2];
    ctx.rideTick?.(x, sol(x, z) + 0.05, z);
    gate.label = 'E — Pédalo à tête de canard 🦆';
  }
  // bancs d'essai : monter sur le premier pédalo libre, lire l'état
  out.monter = () => monter(quai.find((q) => !q.pris) ?? quai[0]);
  out.ride = ride;
  out.niveau = niveau;
  out.libre = (x, z, h) => libre(x, z, h);
  out.sondes = (x, z) => ({ eau: eau(x, z), sol: solBrut(x, z), ponton: ponton(x, z), still: M.stillDist?.(x, z) });
  out.ouEst = (i, pedalo = true) => {
    const b = (pedalo ? navP : navB)[i];
    return b && surBoucle(b, Date.now() / 1000);
  };
  ctx.abortRides?.push(() => { if (ride.on) descendre(true); fermerChoix(); });

  let timer = 0;
  ctx.updatables.push((dt) => {
    if (ride.on) {
      ride.since += dt;
      const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 };
      // pédaler : ~1,6 m/s en avant, plus lent en arrière ; inertie de l'eau
      const cible = ax.fwd > 0 ? ax.fwd * 1.65 : ax.fwd * 0.8;
      ride.v += (cible - ride.v) * Math.min(1, dt * (Math.abs(cible) > Math.abs(ride.v) ? 0.9 : 0.5));
      // gouvernail : tourne d'autant mieux qu'on avance, un peu à l'arrêt
      const wc = -ax.strafe * (0.25 + Math.min(1, Math.abs(ride.v)) * 0.4) * (ride.v < -0.05 ? -1 : 1);
      ride.w += (wc - ride.w) * Math.min(1, dt * 2.5);
      const h2 = ride.h + ride.w * dt;
      const x2 = ride.x - Math.sin(h2) * ride.v * dt, z2 = ride.z - Math.cos(h2) * ride.v * dt;
      const h0 = ride.h;
      // contre un obstacle : on garde ce qui passe (avancer sans tourner,
      // tourner sans avancer), sinon petit rebond — jamais collé pour de bon
      const x3 = ride.x - Math.sin(ride.h) * ride.v * dt, z3 = ride.z - Math.cos(ride.h) * ride.v * dt;
      if (libre(x2, z2, h2)) { ride.x = x2; ride.z = z2; ride.h = h2; }
      else if (libre(x3, z3, ride.h)) { ride.x = x3; ride.z = z3; ride.w *= 0.5; }
      else if (libre(ride.x, ride.z, h2)) { ride.h = h2; ride.v *= -0.25; }
      else { ride.v *= -0.25; ride.w *= 0.5; }
      if (ride.h !== h0) ctx.turnLook?.(ride.h - h0); // la tête tourne avec le canard
      if (state.engin) state.engin.vry = ride.h;
      // le pédalier suit la pédale (il tourne aussi en roue libre, lentement)
      ride.crank += (ride.v / 0.33) * dt + ax.fwd * dt * 1.2;
      const bob = Math.sin(Date.now() / 900) * 0.015;
      moi.position.set(ride.x, niveau + bob, ride.z);
      moi.rotation.set(Math.sin(Date.now() / 1300) * 0.012, ride.h, Math.sin(Date.now() / 1100) * 0.015);
      poseJambes();
      gate.x = ride.x; gate.z = ride.z;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    const p = ctx.playerPos?.();
    proche = null;
    if (p && !ctx.inHiFi && Math.hypot(p.x - emb.x, p.z - emb.z) < 25) {
      let best = 2.6 * 2.6;
      for (const s of quai) {
        const dd = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
        if (!s.pris && dd < best) { best = dd; proche = s; }
      }
    }
    if (proche) { gate.x = proche.x; gate.z = proche.z; } else { gate.x = 1e9; gate.z = 1e9; }
  });
  return out;
}
