// L'AIGUILLE DU MIDI (23/12/2026, demande de Polo : « il faudra mettre
// l'aiguille, le petit musée, la terrasse avec un beau point de vue ») —
// monde de Chamonix. Le relief IGN (grille de 20 m) s'arrête vers 3 782 m :
// les parois des pitons et tout ce qui est bâti dessus manquaient. Dessin
// INVENTÉ, d'après la disposition réelle (docs/AIGUILLE-DU-MIDI.md) :
//   - PITON NORD : rocher à pic, gare haute du téléphérique (la benne entre
//     dans le bâtiment, on descend sur le quai), salle d'exposition
//     (musee.js), terrasse de la vallée, grande terrasse sud ;
//   - PASSERELLE au-dessus du vide jusqu'au PITON CENTRAL ; galerie dans le
//     rocher, ascenseur de 65 m ;
//   - TERRASSE SOMMITALE à 3 842 m : garde-corps partout, sauf un portillon
//     et sa planche de départ (wingsuit.js), balcon de verre, longues-vues,
//     table d'orientation aux vrais azimuts ; la FLÈCHE au-dessus ;
//   - balcon qui tourne autour du piton jusqu'à la neige : sortie ski.
// y du monde = altitude réelle. Tout le bâti est fusionné : 9 appels au plus.
// PRATICABLE : `ctx.terrainHeight` rend le niveau le plus haut à moins de
// 1,2 m au-dessus des pieds (`ctx.solY`) ; sans `solY`, le relief nu.
import * as THREE from 'three';
import { Maille, roche, neigeDessus, caillebotis, bruit3 } from './aiguilleOutils.js';
import { buildMusee } from './musee.js';

const lambert = (o) => { const m = new THREE.MeshLambertMaterial(o); m.defines = { NO_SNOW: '' }; return m; }; // (la neige d'ici est la nôtre)
export const YA = 3777; // quais, passerelle, galerie
export const YT = 3842; // terrasse sommitale
const C = { x: 1390, z: 5009 }; // piton central
const N = { x: 1358, z: 4952, hx: 25, hz: 14.5 }; // piton nord (plateau)
const RT = 11.5; // rayon de la terrasse
const S = { x: 1368, z: 4964.6 }; // départ de la passerelle
const DP = (() => { const x = C.x - S.x, z = C.z - S.z, l = Math.hypot(x, z); return { x: x / l, z: z / l, l }; })();
const AP = Math.atan2(-DP.z, -DP.x); // angle du portail vu du centre
const CAP_SAUT = (78 * Math.PI) / 180; // cap du portillon (0 = nord, 90° = ouest) : passe au large du piton nord
const AS = Math.atan2(-Math.cos(CAP_SAUT), -Math.sin(CAP_SAUT)); // le même, en angle (x, z)
const AV = Math.PI * 0.42; // balcon de verre, au sud

// ------------------------------------------------------------ forme des pitons
// rayon « moyen » du piton central (sans le grain de la roche) : collisions, portail
const R = (a, y) => {
  const t = Math.max(0, Math.min(1, (y - 3772) / 69)); // élancé en haut, empâté au pied
  const pied = Math.max(0, (3774 - y) / 40);
  // deux éperons au sud-est et au sud-ouest : une aiguille, pas une tour
  const ep = (c) => Math.max(0, Math.cos(a - c)) ** 9, e = 13 * Math.pow(1 - t, 2.1) * (ep(0.85) + 0.8 * ep(2.35));
  return (9.7 + 10.8 * Math.pow(1 - t, 1.55) + 9 * pied + 13 * pied * pied) * (1 + 0.07 * Math.cos(2 * a + 1.1) + 0.045 * Math.cos(3 * a - 0.6)) + e;
};
// plateau du piton nord : superellipse, parois presque verticales qui s'évasent en bas
const RN = (a, y) => {
  const c = Math.abs(Math.cos(a)) / N.hx, s = Math.abs(Math.sin(a)) / N.hz;
  const r = Math.pow(c ** 3.4 + s ** 3.4, -1 / 3.4), u = Math.max(0, (YA - y) / 52);
  return r * (1 + 0.07 * u) + 13 * u * u + 0.4;
};
const inverse = (f, a, r, y0, y1) => { // hauteur où la paroi a le rayon r
  if (r <= f(a, y1)) return y1;
  if (r >= f(a, y0)) return -1e9;
  let lo = y0, hi = y1;
  for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (f(a, m) > r) lo = m; else hi = m; }
  return lo;
};

export function buildAiguille(ctx, data, { H, lum }) {
  const scene = ctx.scene;
  const cible = (data.peaks ?? []).find((p) => p[3] === 'Aiguille du Midi' && Math.hypot(p[0] - C.x, p[1] - C.z) < 60);
  if (!cible) return null; // (autre carte)
  const groupe = new THREE.Group();
  groupe.name = 'aiguille-du-midi';
  scene.add(groupe);
  const RP = R(AP, YA + 1.5); // rayon au portail
  const P = { x: C.x - DP.x * RP, z: C.z - DP.z * RP };

  // ------------------------------------------------------------ rocher
  // Trois échelles : arêtes et dièdres qui descendent jusqu'au pied, piliers,
  // cassures ; des vires çà et là (la paroi rentre d'un coup, la neige y tient).
  // Mailles irrégulières, facettes franches. `calme(a, y)` : 0 à 1, là où la
  // paroi doit suivre le bâti (galerie, balcon, terrasse).
  function piton({ cx, cz, f, y0, y1, nA, pas, graine, force = 1, calme }) {
    const nY = Math.max(4, Math.round((y1 - y0) / pas)) + 1, pts = [];
    const n3 = (a, y, k, ky, s) => bruit3(Math.cos(a) * k + 9.3, y * ky, Math.sin(a) * k + 5.1, graine + s);
    for (let j = 0; j < nY; j++) for (let i = 0; i < nA; i++) {
      const bord = j === 0 || j === nY - 1;
      const a = ((i + (bord ? 0 : (bruit3(i, j, 1, graine) - 0.5) * 0.62)) / nA) * Math.PI * 2;
      const y = y0 + ((y1 - y0) * (j + (bord ? 0 : (bruit3(i, j, 2, graine) - 0.5) * 0.75))) / (nY - 1);
      const bas = Math.min(1.6, 0.42 + (y1 - y) / 62), k0 = (calme?.(a, y) ?? 1) * force;
      const arete = 1 - 2 * Math.abs(n3(a, y, 1.55, 0.011, 1) - 0.5) - 0.62; // crêtes vives
      let d = arete * 7 * bas + (n3(a, y, 4.1, 0.03, 2) - 0.5) * 4.6 * Math.min(1, bas) + (n3(a, y, 10.5, 0.13, 3) - 0.5) * 2.3;
      const yb = (y + (n3(a, 0, 1.3, 1, 4) - 0.5) * 26) / 12.5, q = Math.floor(yb), vire = Math.max(0, n3(a, q * 5.3, 2.1, 1, 5) - 0.44) * 6.5;
      d += (yb - q - 0.5) * vire;
      const r = Math.max(1.2, f(a, y) + d * k0);
      pts.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
    }
    // normale adoucie de chaque sommet (rangée dans la couleur) : la neige suit la
    // forme de la paroi, pas le contour des triangles
    const nor = pts.map((_, k) => {
      const i = k % nA, j = (k - i) / nA, g = pts[j * nA + ((i + nA - 1) % nA)], d = pts[j * nA + ((i + 1) % nA)], b = pts[Math.max(0, j - 1) * nA + i], h = pts[Math.min(nY - 1, j + 1) * nA + i];
      const u = [d[0] - g[0], d[1] - g[1], d[2] - g[2]], v = [h[0] - b[0], h[1] - b[1], h[2] - b[2]];
      const n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n) || 1;
      return n.map((w) => 0.5 + (0.5 * w) / l);
    });
    const m = new Maille(), T = (a, b, c) => { for (const k of [a, b, c]) { m.p.push(...pts[k]); m.c.push(...nor[k]); } };
    for (let j = 0; j + 1 < nY; j++) for (let i = 0; i < nA; i++) {
      const i2 = (i + 1) % nA, a = j * nA + i, b = j * nA + i2, c = (j + 1) * nA + i2, e = (j + 1) * nA + i;
      if (bruit3(i, j, 7, graine) > 0.5) { T(a, c, b); T(a, e, c); } else { T(a, e, b); T(b, e, c); }
    }
    for (let i = 0; i < nA; i++) { m.p.push(cx, y1 - 0.05, cz, ...pts[(nY - 1) * nA + ((i + 1) % nA)], ...pts[(nY - 1) * nA + i]); for (let k = 0; k < 3; k++) m.c.push(0.5, 1, 0.5); }
    return m;
  }
  const doux = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rocher = new Maille();
  const ecartA = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  rocher.ajouter(piton({
    cx: C.x, cz: C.z, f: R, y0: 3716, y1: YT - 0.6, nA: 74, pas: 2.15, graine: 11,
    // (calme sous la terrasse, et autour du balcon de la galerie, côté nord)
    calme: (a, y) => Math.min(1 - 0.72 * doux(y, YT - 9, YT - 2), 1 - 0.88 * (1 - doux(ecartA(a, AP + 0.75), 1.25, 1.9)) * doux(y, YA - 6, YA - 2) * (1 - doux(y, YA + 3.5, YA + 8))),
  }));
  rocher.ajouter(piton({ cx: N.x, cz: N.z, f: RN, y0: 3690, y1: YA - 0.12, nA: 92, pas: 2.5, graine: 41, force: 0.9, calme: (a, y) => 1 - 0.85 * doux(y, YA - 9, YA - 1.5) }));
  // le gendarme : la pointe du piton nord, 3 795 m
  const G0 = { x: 1341.5, z: 4960 }, RG = (a, y) => { const t = Math.max(0, Math.min(1, (y - (YA - 6)) / 25)); return (8.4 * Math.pow(1 - t, 1.1) + 0.8) * (1 + 0.16 * Math.cos(2 * a - 0.5)); };
  rocher.ajouter(piton({ cx: G0.x, cz: G0.z, f: RG, y0: YA - 6, y1: YA + 18.5, nA: 24, pas: 1.7, graine: 71, force: 0.42 }));
  // portail : rien de la paroi dans la galerie
  const uPort = { a: new THREE.Vector4(P.x + DP.x * 3, P.z + DP.z * 3, DP.x, DP.z), b: new THREE.Vector4(9, 1.55, YA - 0.2, YA + 3.05) };
  const gRoc = rocher.geo();
  gRoc.setAttribute('aNd', gRoc.attributes.color); gRoc.deleteAttribute('color');
  const roc = new THREE.Mesh(gRoc, roche(lum, uPort));
  roc.name = 'aiguille-rocher';
  roc.castShadow = roc.receiveShadow = true;
  roc.userData.noCull = true; // (se voit de Chamonix)
  groupe.add(roc);

  // ------------------------------------------------------------ bâti
  const ext = new Maille(), sol = new Maille(), vit = new Maille(), lampes = new Maille(), verre = new Maille();
  const ACIER = [0.36, 0.38, 0.41], SOMBRE = [0.12, 0.13, 0.15], ALU = [0.62, 0.64, 0.67], BETON = [0.5, 0.49, 0.47], MELEZE = [0.34, 0.2, 0.11], GRILLE = [0.27, 0.28, 0.3], ROUGE = [0.55, 0.05, 0.04], JAUNE = [0.85, 0.6, 0.04], BLANC = [0.8, 0.81, 0.82], NUITV = [0.09, 0.13, 0.17];
  const cols = ctx.colliders;
  const mur = (ax, az, bx, bz, y0, y1, plus = {}) => cols.push({ minX: Math.min(ax, bx) - 0.3, maxX: Math.max(ax, bx) + 0.3, minZ: Math.min(az, bz) - 0.3, maxZ: Math.max(az, bz) + 0.3, minY: y0, maxY: y1, seg: [ax, az, bx, bz], ...plus });
  // garde-corps : montants tous les ~1,5 m, lisse, sous-lisses, panneau de grillage clair
  const garde = (pts, y, { h = 1.12, collision = true } = {}) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.5));
      for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; ext.boite(ax + (bx - ax) * t, y + h / 2, az + (bz - az) * t, 0.05, h, 0.05, ACIER, Math.atan2(bx - ax, bz - az)); }
      for (const [yy, e] of [[h, 0.07], [h * 0.68, 0.028], [h * 0.38, 0.028], [0.1, 0.05]]) ext.barre([ax, y + yy, az], [bx, y + yy, bz], e, e > 0.06 ? ALU : ACIER);
      if (collision) mur(ax, az, bx, bz, y - 0.4, y + h + 0.02);
    }
  };
  const dalle = (x0, x1, z0, z1, y, coul = GRILLE, ep = 0.22) => {
    sol.pave(x0, x1, y - ep, y, z0, z1, coul);
    ext.pave(x0 - 0.06, x1 + 0.06, y - ep - 0.16, y - ep, z0 - 0.06, z1 + 0.06, ACIER);
  };

  // --- gare : la halle où entre la benne
  const HX0 = 1352, HX1 = 1373, HZ0 = 4929, HZ1 = 4945, QZ = 4938, TOIT = YA + 10.4;
  {
    dalle(HX0, HX1, QZ, HZ1, YA, BETON, 0.35);
    // poutres du quai au-dessus du vide
    for (const x of [HX0 + 0.3, (HX0 + HX1) / 2, HX1 - 0.3]) { ext.pave(x - 0.3, x + 0.3, YA - 1.3, YA - 0.5, HZ0 + 0.2, HZ1, ACIER); ext.barre([x, YA - 1.2, HZ0 + 0.6], [x, YA - 11, QZ + 2.4], 0.42, ACIER); }
    // murs latéraux : soubassement de béton, bardage de mélèze, bandeau vitré
    for (const [x, s] of [[HX0, -1], [HX1, 1]]) {
      const portes = s < 0 ? [[4940.4, 4943]] : [];
      const z = [HZ0, ...portes.flat(), HZ1];
      for (let i = 0; i < z.length; i += 2) {
        ext.pave(x - 0.18, x + 0.18, YA - 1.2, YA + 3, z[i], z[i + 1], BETON);
        mur(x, z[i], x, z[i + 1], YA - 2, TOIT);
      }
      for (const [a, b] of portes) ext.pave(x - 0.18, x + 0.18, YA + 2.5, YA + 3, a, b, BETON);
      ext.pave(x - 0.14, x + 0.14, YA + 3, YA + 5.6, HZ0, HZ1, MELEZE);
      for (let k = 0; k < 11; k++) ext.pave(x + s * 0.14, x + s * 0.2, YA + 3, YA + 5.6, HZ0 + 0.4 + k * 1.5, HZ0 + 0.52 + k * 1.5, [0.22, 0.12, 0.06]);
      vit.pave(x - 0.05, x + 0.05, YA + 5.6, YA + 8.2, HZ0 + 0.2, HZ1 - 0.2, NUITV);
      for (let k = 0; k <= 8; k++) ext.pave(x - 0.12, x + 0.12, YA + 5.6, YA + 8.2, HZ0 + 0.1 + (k * 15.7) / 8, HZ0 + 0.24 + (k * 15.7) / 8, ACIER);
      ext.pave(x - 0.18, x + 0.18, YA + 8.2, TOIT, HZ0, HZ1, ALU);
    }
    // mur du fond (sud) : grande baie, porte vers la terrasse
    for (const [a, b] of [[HX0, 1359.4], [1365.6, HX1]]) { ext.pave(a, b, YA - 0.4, YA + 3, HZ1 - 0.16, HZ1 + 0.16, BETON); mur(a, HZ1, b, HZ1, YA - 2, TOIT); }
    ext.pave(HX0, HX1, YA + 3, YA + 4.2, HZ1 - 0.16, HZ1 + 0.16, ALU);
    vit.pave(HX0 + 0.2, HX1 - 0.2, YA + 4.2, YA + 8.6, HZ1 - 0.05, HZ1 + 0.05, NUITV);
    for (let k = 0; k <= 7; k++) ext.pave(HX0 + (k * 21) / 7 - 0.08, HX0 + (k * 21) / 7 + 0.08, YA + 4.2, YA + 8.6, HZ1 - 0.14, HZ1 + 0.14, ACIER);
    ext.pave(HX0, HX1, YA + 8.6, TOIT, HZ1 - 0.18, HZ1 + 0.18, ALU);
    // toit, débord au-dessus de la bouche ; linteau et piliers de la bouche
    ext.pave(HX0 - 0.9, HX1 + 0.9, TOIT, TOIT + 0.55, HZ0 - 2.2, HZ1 + 0.9, [0.25, 0.26, 0.28]);
    ext.pave(HX0, HX1, TOIT - 1.1, TOIT, HZ0 - 0.2, HZ0 + 0.3, ALU);
    for (const x of [HX0 + 0.35, HX1 - 0.35]) ext.pave(x - 0.45, x + 0.45, YA - 1.2, TOIT, HZ0 - 0.2, HZ0 + 0.7, ACIER);
    // poulies de renvoi et chemin de roulement, au-dessus des deux voies
    for (const x of [1359.3, 1365.7]) {
      ext.pave(x - 0.35, x + 0.35, YA + 7.9, YA + 8.3, HZ0, HZ1 - 0.8, SOMBRE);
      ext.cylindre(x, YA + 8.9, HZ1 - 2.6, 1.15, 0.35, 18, ROUGE, 'x');
      ext.pave(x - 0.2, x + 0.2, YA + 8.9, TOIT, HZ1 - 2.75, HZ1 - 2.45, ACIER);
    }
    // barrières du quai, banc, panneau
    for (const [a, b] of [[HX0 + 0.2, 1357.2], [1361.3, 1363.7], [1367.8, HX1 - 0.2]]) garde([[a, QZ + 0.1], [b, QZ + 0.1]], YA, { collision: false });
    mur(HX0, QZ, HX1, QZ, YA - 1, YA + 2.6); // (jamais dans la fosse)
    for (const x of [1359.3, 1365.7]) { ext.barre([x - 1.8, YA + 1, QZ + 0.1], [x + 1.8, YA + 1, QZ + 0.1], 0.06, JAUNE); sol.pave(x - 1.9, x + 1.9, YA, YA + 0.012, QZ + 0.05, QZ + 0.45, JAUNE); }
    for (const x of [1355, 1369.6]) { ext.boite(x, YA + 0.44, HZ1 - 0.6, 2.4, 0.07, 0.42, MELEZE); for (const k of [-0.9, 0.9]) ext.boite(x + k, YA + 0.21, HZ1 - 0.6, 0.08, 0.42, 0.36, ACIER); }
    for (let k = 0; k < 4; k++) lampes.boite(HX0 + 3.2 + k * 4.9, TOIT - 0.42, 4941.5, 0.16, 0.06, 5.4, [1, 0.93, 0.78]);
  }
  // --- terrasse sud (entre la gare et la passerelle)
  const TX0 = 1351.5, TX1 = 1381, TZ1 = 4965;
  dalle(TX0, TX1, HZ1, TZ1, YA);
  for (const [x, z, ax, az] of [[TX1, 4963.6, 1377, 4958], [TX1, 4952, 1377, 4951], [1374, TZ1, 1371, 4959], [1356, TZ1, 1357, 4959]]) ext.barre([x, YA - 0.4, z], [ax, YA - 9, az], 0.3, ACIER);
  garde([[HX1 + 0.1, HZ1 + 0.1], [TX1 - 0.1, HZ1 + 0.1], [TX1 - 0.1, TZ1 - 0.1], [S.x + 1.35, TZ1 - 0.1]], YA);
  garde([[S.x - 1.35, TZ1 - 0.1], [TX0 + 0.1, TZ1 - 0.1], [TX0 + 0.1, 4950.2]], YA);
  // --- terrasse de la vallée (au nord, en porte-à-faux au-dessus de Chamonix)
  const VX0 = 1335, VX1 = 1351.4, VZ0 = 4929.4, VZ1 = 4938.4;
  dalle(VX0, VX1, VZ0, VZ1, YA);
  for (const x of [1337, 1343.2, 1349.4]) { ext.barre([x, YA - 0.4, VZ0 + 0.8], [x, YA - 10, 4940.6], 0.34, ACIER); ext.pave(x - 0.16, x + 0.16, YA - 0.8, YA - 0.36, VZ0, VZ1 + 1, ACIER); }
  garde([[VX1 - 0.1, VZ0 + 0.1], [VX0 + 0.1, VZ0 + 0.1], [VX0 + 0.1, VZ1]], YA);

  // --- salle d'exposition (musee.js bâtit l'intérieur)
  const M = { x0: 1335, x1: 1351.5, z0: 4938.4, z1: 4950, h: 4.2 };
  {
    const T = 0.13, y1 = YA + M.h, portesN = [[1341.8, 1344.2]], portesE = [[4940.4, 4943], [4946.4, 4948.8]];
    const pan = (axe, c, a, b, portes, fen) => {
      const bornes = [a, ...portes.flat(), b];
      // (lames : seulement du côté dehors)
      const dehors = axe === 'z' ? (c < 4944 ? -1 : 1) : (c < 1343 ? -1 : 1), exterieur = 1;
      const pv = (u0, u1, v0, v1, coul, e = T, cote = 0) => { const a = cote ? (dehors < 0 ? c - e : c) : c - e, b = cote ? (dehors < 0 ? c : c + e) : c + e; return axe === 'z' ? ext.pave(u0, u1, v0, v1, a, b, coul) : ext.pave(a, b, v0, v1, u0, u1, coul); };
      for (let i = 0; i < bornes.length; i += 2) {
        const [u0, u1] = [bornes[i], bornes[i + 1]];
        const f = (fen ?? []).filter(([q0, q1]) => q0 >= u0 && q1 <= u1);
        let u = u0;
        for (const [q0, q1] of f) { pv(u, q0, YA - 0.4, y1, MELEZE); pv(q0, q1, YA - 0.4, YA + 1, MELEZE); pv(q0, q1, YA + 3, y1, MELEZE); verre.pave(...(axe === 'z' ? [q0, q1, YA + 1, YA + 3, c - 0.02, c + 0.02] : [c - 0.02, c + 0.02, YA + 1, YA + 3, q0, q1]), [1, 1, 1]); for (const q of [q0, (q0 + q1) / 2, q1]) pv(q - 0.04, q + 0.04, YA + 1, YA + 3, ACIER, T + 0.03); u = q1; }
        pv(u, u1, YA - 0.4, y1, MELEZE);
        // lames verticales
        for (let q = u0 + 0.35; q < u1; q += 0.7) if (!f.some(([q0, q1]) => q > q0 - 0.1 && q < q1 + 0.1)) pv(q, q + 0.05, YA - 0.4, y1, [0.2, 0.11, 0.06], T + 0.03, exterieur);
        if (axe === 'z') mur(u0, c, u1, c, YA - 1, y1 + 0.4); else mur(c, u0, c, u1, YA - 1, y1 + 0.4);
      }
      for (const [q0, q1] of portes) { pv(q0, q1, YA + 2.45, y1, MELEZE); for (const q of [q0, q1]) pv(q - 0.06, q + 0.06, YA, YA + 2.5, ACIER, T + 0.05); }
    };
    pan('z', M.z0, M.x0, M.x1, portesN, [[1336.4, 1340.4], [1345.8, 1350.2]]);
    pan('z', M.z1, M.x0, M.x1, [], []);
    pan('x', M.x0, M.z0, M.z1, [], [[4942, 4946.4]]);
    pan('x', M.x1, M.z0, M.z1, portesE, []);
    ext.pave(M.x0 - 0.7, M.x1 + 0.35, y1, y1 + 0.42, M.z0 - 0.9, M.z1 + 0.5, [0.25, 0.26, 0.28]);
    sol.pave(M.x0, M.x1, YA - 0.3, YA - 0.004, M.z0, M.z1, MELEZE);
  }

  // --- passerelle : tablier, garde-corps, poutre triangulée dessous
  const LB = DP.l - RP + 0.4, bx = -DP.z, bz = DP.x; // travers
  const surB = (t, v, y) => [S.x + DP.x * t + bx * v, y, S.z + DP.z * t + bz * v];
  {
    sol.ruban(surB(0, -1.25, YA), surB(0, 1.25, YA), surB(LB, 1.25, YA), surB(LB, -1.25, YA), 0.12, GRILLE);
    for (const v of [-1.3, 1.3]) {
      ext.barre(surB(0, v, YA - 0.16), surB(LB, v, YA - 0.16), 0.26, ACIER);
      ext.barre(surB(0, v * 0.45, YA - 1.9), surB(LB, v * 0.45, YA - 1.9), 0.16, ACIER);
      const n = 12;
      for (let k = 0; k <= n; k++) { const t = (LB * k) / n; ext.barre(surB(t, v, YA - 0.2), surB(Math.min(LB, t + LB / n / 2), v * 0.45, YA - 1.9), 0.09, ACIER); if (k < n) ext.barre(surB(t + LB / n / 2, v * 0.45, YA - 1.9), surB(t + LB / n, v, YA - 0.2), 0.09, ACIER); }
      const a = surB(0.2, v, 0), b = surB(LB, v, 0);
      garde([[a[0], a[2]], [b[0], b[2]]], YA);
    }
  }

  // --- portail et galerie dans le rocher
  const gal = (t, v, y) => [P.x + DP.x * t + bx * v, y, P.z + DP.z * t + bz * v]; // t : vers le centre
  const LG = RP - 2.1; // jusqu'aux portes de l'ascenseur
  const interieur = new Maille(); // (Basic : éclairage cuit)
  { // peau intérieure de la halle : béton clair, mélèze, plafond de bois ; réglettes au-dessus du quai, jour par la bouche
    const lu = (x, y, z) => 0.3 + 0.55 * Math.exp(-((z - 4941.5) ** 2) / 26) * (0.55 + 0.45 * Math.min(1, (y - YA) / 9)) + 0.42 * doux(z, 4941, HZ0);
    const pan = (P, u0, u1, v0, v1, col, nu = 6, nv = 4) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => P(u0 + ((u1 - u0) * a) / nu, v0 + ((v1 - v0) * b) / nv)); interieur.quadC(...q, ...q.map((p) => { const l = lu(...p); return [col[0] * l * 1.05, col[1] * l, col[2] * l * 0.93]; })); } };
    const BE = [0.62, 0.61, 0.58], ME = [0.5, 0.33, 0.19], PL = [0.42, 0.29, 0.18];
    for (const [x, porte] of [[HX0 + 0.2, true], [HX1 - 0.2, false]]) {
      const P = (z, y) => [x, y, z];
      pan(P, HZ0 + 0.7, porte ? 4940.4 : HZ1 - 0.2, YA - 0.2, YA + 3, BE); if (porte) { pan(P, 4943, HZ1 - 0.2, YA, YA + 3, BE, 2, 3); pan(P, 4940.4, 4943, YA + 2.45, YA + 3, BE, 2, 1); }
      pan(P, HZ0 + 0.7, HZ1 - 0.2, YA + 3, YA + 5.6, ME); pan(P, HZ0 + 0.7, HZ1 - 0.2, YA + 8.2, TOIT, BE, 6, 1);
    }
    for (const [a, b] of [[HX0, 1359.4], [1365.6, HX1]]) pan((x, y) => [x, y, HZ1 - 0.18], a, b, YA, YA + 3, BE, 3, 3);
    pan((x, y) => [x, y, HZ1 - 0.18], HX0, HX1, YA + 3, YA + 4.2, ME, 6, 1); pan((x, y) => [x, y, HZ1 - 0.2], HX0, HX1, YA + 8.6, TOIT, BE, 6, 1);
    pan((x, z) => [x, TOIT - 0.02, z], HX0, HX1, HZ0, HZ1, PL, 7, 6);
    for (let x = HX0 + 1.75; x < HX1; x += 1.75) pan((z, y) => [x, y, z], HZ0, HZ1, TOIT - 0.32, TOIT, [0.3, 0.2, 0.12], 6, 1);
  }
  {
    // cadre de béton qui déborde un peu de la paroi
    for (const v of [-1.75, 1.75]) ext.pan(gal(-0.7, v - 0.22, YA - 0.3), gal(-0.7, v + 0.22, YA - 0.3), gal(2.4, v + 0.22, YA - 0.3), gal(2.4, v - 0.22, YA - 0.3), 3.5, BETON);
    ext.pan(gal(-0.9, -2, YA + 3.02), gal(-0.9, 2, YA + 3.02), gal(2.4, 2, YA + 3.02), gal(2.4, -2, YA + 3.02), 0.5, BETON);
    const pas = 1.05, n = Math.ceil((LG + 0.4) / pas), W = 1.5;
    const lum0 = (t) => 0.34 + 0.66 * Math.abs(Math.cos((t / 3.15) * Math.PI)) ** 1.5; // une lampe tous les 3,15 m
    const G = (t, v, y, k) => [...gal(t, v, y), k];
    const NV = 7, arc = [];
    for (let k = 0; k <= NV; k++) { const a = Math.PI * (1 - k / NV); arc.push([Math.cos(a) * W, 2.05 + Math.sin(a) * 0.95]); }
    const prof = [[-W, 0], [-W, 1.05], ...arc, [W, 1.05], [W, 0]];
    for (let i = 0; i < n; i++) {
      const t0 = -0.4 + i * pas, t1 = Math.min(LG, t0 + pas);
      for (let k = 0; k + 1 < prof.length; k++) {
        const gr = (t, q) => { const h = bruit3(t * 0.9, q * 1.7, 3, 5), l = lum0(t) * (0.62 + 0.45 * h) * (0.62 + 0.38 * prof[q][1] / 3); return [0.44 * l, 0.47 * l, 0.52 * l]; };
        const bo = (t, q) => { const b = q > 0 && q < prof.length - 1 ? (bruit3(t * 1.3, q * 2.1, 9, 8) - 0.5) * 0.24 * doux(t, 2.4, 4.2) : 0; /* (lisse dans le cadre de béton : il ressortait dans la voûte) */ return gal(t, prof[q][0] * (1 + b * 0.5), YA + prof[q][1] + (q > 1 && q < prof.length - 2 ? b : 0)); };
        interieur.quadC(bo(t0, k), bo(t0, k + 1), bo(t1, k + 1), bo(t1, k), gr(t0, k), gr(t0, k + 1), gr(t1, k + 1), gr(t1, k));
      }
      const l0 = 0.17 + lum0(t0) * 0.1, l1 = 0.17 + lum0(t1) * 0.1;
      interieur.quadC(gal(t0, -W, YA + 0.004), gal(t1, -W, YA + 0.004), gal(t1, W, YA + 0.004), gal(t0, W, YA + 0.004), [l0, l0, l0 * 1.03], [l1, l1, l1 * 1.03], [l1, l1, l1 * 1.03], [l0, l0, l0 * 1.03]);
      if (i % 3 === 0 && t0 > 0) lampes.pan(gal(t0 + 0.05, -0.12, YA + 2.79), gal(t0 + 0.05, 0.12, YA + 2.79), gal(t0 + 0.85, 0.12, YA + 2.79), gal(t0 + 0.85, -0.12, YA + 2.79), 0.05, [1, 0.94, 0.8]);
    }
    // fond : portes de l'ascenseur (deux vantaux d'inox) et leur voyant
    const fond = (v0, v1, y0, y1, d, c) => interieur.quadC(gal(LG - d, v0, y0), gal(LG - d, v1, y0), gal(LG - d, v1, y1), gal(LG - d, v0, y1), c, c, c, c);
    fond(-W, W, YA, YA + 3.05, 0, [0.16, 0.17, 0.18]);
    fond(-1.05, -0.01, YA, YA + 2.25, 0.03, [0.52, 0.54, 0.56]); fond(0.01, 1.05, YA, YA + 2.25, 0.03, [0.47, 0.49, 0.51]);
    fond(-1.2, 1.2, YA + 2.25, YA + 2.42, 0.05, [0.3, 0.31, 0.32]); fond(-0.18, 0.18, YA + 2.5, YA + 2.68, 0.05, [0.3, 0.95, 0.45]);
    for (const v of [-W - 0.12, W + 0.12]) { const a = gal(-0.5, v, 0), b = gal(LG, v, 0); mur(a[0], a[2], b[0], b[2], YA - 1, YA + 3.2); }
    { const a = gal(LG, -W, 0), b = gal(LG, W, 0); mur(a[0], a[2], b[0], b[2], YA - 1, YA + 3.2); }
    // la galerie traverse le relief (il culmine ici à 3 782 m) : sol non dessiné dans son volume
    const c = gal(LG / 2, 0, 0);
    ctx.montagne.tube?.({ x: c[0], z: c[2], ux: DP.x, uz: DP.z, hl: LG / 2 + 1.5, hw: 1.9, y0: YA - 0.6, y1: YA + 4 });
  }

  // --- balcon autour du piton, jusqu'à la neige : sortie ski
  let AE = AP; // angle où la neige atteint le balcon
  const rB = (a) => R(a, YA + 0.5);
  while (AE < AP + 2.6 && H(C.x + Math.cos(AE) * (rB(AE) + 1.6), C.z + Math.sin(AE) * (rB(AE) + 1.6)) < YA - 0.35) AE += 0.02;
  const balcon = (a, r) => [C.x + Math.cos(a) * r, C.z + Math.sin(a) * r];
  const A0 = AP + 1.5 / RP;
  {
    const n = Math.max(6, Math.round((AE - A0) * 9)), rail = [];
    for (let k = 0; k < n; k++) {
      const a0 = A0 + ((AE - A0) * k) / n, a1 = A0 + ((AE - A0) * (k + 1)) / n;
      const [p0, q0, q1, p1] = [balcon(a0, rB(a0) - 1.6), balcon(a0, rB(a0) + 2.7), balcon(a1, rB(a1) + 2.7), balcon(a1, rB(a1) - 1.6)];
      sol.ruban([p0[0], YA, p0[1]], [q0[0], YA, q0[1]], [q1[0], YA, q1[1]], [p1[0], YA, p1[1]], 0.14, GRILLE);
      ext.barre([q0[0], YA - 0.2, q0[1]], [q1[0], YA - 0.2, q1[1]], 0.2, ACIER);
      if (k % 2 === 0) { const b = balcon(a0, rB(a0) + 0.1); ext.barre([q0[0], YA - 0.25, q0[1]], [b[0], YA - 3.4, b[1]], 0.16, ACIER); }
      rail.push(balcon(a0, rB(a0) + 2.6));
    }
    rail.push(balcon(AE - 0.02, rB(AE) + 2.6));
    garde(rail, YA);
    // raccord avec le portail : l'espace entre la passerelle et le balcon est plancher aussi
    const a = gal(-0.9, -1.35, YA), b = gal(-2.7, 1.3, YA), c = balcon(A0, rB(A0) + 2.7), d = balcon(A0, rB(A0) - 1.6);
    sol.ruban(gal(1, -1.35, YA), a, [...[c[0], YA, c[1]]], [d[0], YA, d[1]], 0.14, GRILLE);
    void b;
  }

  // --- terrasse sommitale
  const cT = (a, r, y) => [C.x + Math.cos(a) * r, y, C.z + Math.sin(a) * r];
  {
    const n = 48;
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
      sol.quad(cT(a0, 3.6, YT), cT(a1, 3.6, YT), cT(a1, RT, YT), cT(a0, RT, YT), GRILLE);
      ext.quad(cT(a0, RT, YT), cT(a1, RT, YT), cT(a1, RT, YT - 0.55), cT(a0, RT, YT - 0.55), ALU);
      ext.quad(cT(a0, RT, YT - 0.55), cT(a1, RT, YT - 0.55), cT(a1, 8, YT - 0.55), cT(a0, 8, YT - 0.55), SOMBRE);
      if (k % 4 === 0) ext.barre(cT(a0, RT - 0.3, YT - 0.5), cT(a0, R(a0, YT - 5) - 0.4, YT - 5.2), 0.24, ACIER);
    }
    // garde-corps : tout le tour, sauf le portillon et l'entrée du balcon de verre
    const trou = (a, c, l) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))) < l;
    const dS = 1.2 / 11.3, dV = 1.25 / 11.3;
    const arcs = [[AS + dS, AV - dV + (AV - dV < AS + dS ? Math.PI * 2 : 0)], [AV + dV, AS - dS + (AS - dS < AV + dV ? Math.PI * 2 : 0)]];
    for (const [a0, a1] of arcs) {
      const m = Math.max(3, Math.round((a1 - a0) * 11.3 / 1.5)), pts = [];
      for (let k = 0; k <= m; k++) { const q = cT(a0 + ((a1 - a0) * k) / m, 11.3, 0); pts.push([q[0], q[2]]); }
      garde(pts, YT);
    }
    void trou;
    // portillon grand ouvert, planche de départ rayée de jaune
    const sx = Math.cos(AS), sz = Math.sin(AS), tx = -sz, tz = sx, ps = (r, v, y) => [C.x + sx * r + tx * v, y, C.z + sz * r + tz * v];
    sol.ruban(ps(11.2, -0.85, YT), ps(11.2, 0.85, YT), ps(14.6, 0.85, YT), ps(14.6, -0.85, YT), 0.16, GRILLE);
    for (let k = 0; k < 7; k++) sol.ruban(ps(11.5 + k * 0.45, -0.85, YT + 0.008), ps(11.5 + k * 0.45, 0.85, YT + 0.008), ps(11.72 + k * 0.45, 0.85, YT + 0.008), ps(11.72 + k * 0.45, -0.85, YT + 0.008), 0.004, k % 2 ? [0.1, 0.1, 0.1] : JAUNE);
    for (const v of [-0.8, 0.8]) { ext.barre(ps(11, v, YT - 0.2), ps(14.5, v, YT - 0.2), 0.14, JAUNE); ext.barre(ps(14.2, v, YT - 0.25), ps(10.6, v, YT - 2.6), 0.12, ACIER); }
    for (const s of [-1, 1]) { const p0 = ps(11.3, s * 1.2, 0), p1 = ps(12.4, s * 1.55, 0); garde([[p0[0], p0[2]], [p1[0], p1[2]]], YT, { collision: true }); }
    // balcon de verre
    const vx = Math.cos(AV), vz = Math.sin(AV), pv = (r, v, y) => [C.x + vx * r - vz * v, y, C.z + vz * r + vx * v];
    const V0 = 11.15, V1 = 13.7, VW = 1.15;
    for (const [a, b] of [[pv(V0, -VW, 0), pv(V1, -VW, 0)], [pv(V1, -VW, 0), pv(V1, VW, 0)], [pv(V1, VW, 0), pv(V0, VW, 0)]]) {
      verre.quad([a[0], YT, a[2]], [b[0], YT, b[2]], [b[0], YT + 2.35, b[2]], [a[0], YT + 2.35, a[2]], [1, 1, 1]);
      mur(a[0], a[2], b[0], b[2], YT - 0.5, YT + 2.4);
      for (const q of [a, b]) ext.barre([q[0], YT - 0.1, q[2]], [q[0], YT + 2.4, q[2]], 0.05, ALU);
      ext.barre([a[0], YT + 2.38, a[2]], [b[0], YT + 2.38, b[2]], 0.05, ALU); ext.barre([a[0], YT - 0.03, a[2]], [b[0], YT - 0.03, b[2]], 0.06, ALU);
    }
    verre.quad(pv(V0, -VW, YT - 0.02), pv(V1, -VW, YT - 0.02), pv(V1, VW, YT - 0.02), pv(V0, VW, YT - 0.02), [1, 1, 1]);
    verre.quad(pv(V0, -VW, YT + 2.36), pv(V1, -VW, YT + 2.36), pv(V1, VW, YT + 2.36), pv(V0, VW, YT + 2.36), [1, 1, 1]);
    // longues-vues
    for (const a of [AS + 0.5, AS - 0.85, AV + 0.62]) {
      const p = cT(a, 10.6, YT), o = cT(a, 11.25, YT);
      ext.cylindre(p[0], YT + 0.62, p[2], 0.05, 1.24, 8, ACIER, 'y');
      ext.barre([p[0] - (o[0] - p[0]) * 0.5, YT + 1.3, p[2] - (o[2] - p[2]) * 0.5], [o[0], YT + 1.36, o[2]], 0.15, [0.06, 0.2, 0.3]);
      ext.barre([o[0], YT + 1.36, o[2]], [o[0] + (o[0] - p[0]) * 0.12, YT + 1.37, o[2] + (o[2] - p[2]) * 0.12], 0.19, SOMBRE);
    }
    // table d'orientation (pied ; le plateau gravé est à part)
    const q = cT(AV + 1.25, 8, YT);
    ext.cylindre(q[0], YT + 0.42, q[2], 0.22, 0.84, 10, BETON, 'y'); ext.cylindre(q[0], YT + 0.9, q[2], 0.78, 0.1, 24, ALU, 'y');
    cols.push({ minX: q[0] - 0.7, maxX: q[0] + 0.7, minZ: q[2] - 0.7, maxZ: q[2] + 0.7, minY: YT, maxY: YT + 0.95, obb: [q[0], q[2], 0, 0.6, 0.6] });
    tableOrientation(groupe, data, H, q[0], YT + 0.956, q[2]);
    // bancs contre l'édicule
    for (const a of [AS + 0.9, AS - 0.9, AV]) { const p = cT(a, 5.1, YT), t = Math.atan2(Math.cos(a), Math.sin(a)); ext.boite(p[0], YT + 0.45, p[2], 2, 0.07, 0.42, MELEZE, t); for (const k of [-0.75, 0.75]) { const m = [p[0] + Math.cos(t) * k, p[2] - Math.sin(t) * k]; ext.boite(m[0], YT + 0.21, m[1], 0.07, 0.42, 0.36, ACIER, t); } }
  }
  // --- édicule de l'ascenseur et FLÈCHE
  {
    const n = 16, r0 = 4.1, h0 = 3.5;
    const tour = (r, r2, y0, y1, c, k = n) => { for (let i = 0; i < k; i++) { const a0 = AP + ((i - 0.5) / k) * Math.PI * 2, a1 = AP + ((i + 0.5) / k) * Math.PI * 2; ext.quad(cT(a0, r, y0), cT(a1, r, y0), cT(a1, r2, y1), cT(a0, r2, y1), typeof c === 'function' ? c(i) : c); } };
    const couvre = (r, r2, y, c, k = n) => { for (let i = 0; i < k; i++) { const a0 = AP + ((i - 0.5) / k) * Math.PI * 2, a1 = AP + ((i + 0.5) / k) * Math.PI * 2; ext.quad(cT(a0, r, y), cT(a1, r, y), cT(a1, r2, y), cT(a0, r2, y), c); } };
    // (la face n° 0 regarde la passerelle : c'est la porte)
    tour(r0, r0, YT, YT + h0, (i) => (i === 0 ? SOMBRE : i % 2 ? [0.68, 0.69, 0.71] : BLANC));
    for (let i = 1; i < n; i += 1) { const a0 = AP + ((i - 0.36) / n) * Math.PI * 2, a1 = AP + ((i + 0.36) / n) * Math.PI * 2; vit.quad(cT(a0, r0 + 0.03, YT + 1.5), cT(a1, r0 + 0.03, YT + 1.5), cT(a1, r0 + 0.03, YT + 2.6), cT(a0, r0 + 0.03, YT + 2.6), NUITV); }
    { const pt = (v, y, r) => { const c = cT(AP, r * Math.cos(Math.PI / n), y); return [c[0] - Math.sin(AP) * v, y, c[2] + Math.cos(AP) * v]; };
      ext.quad(pt(-0.62, YT, r0 + 0.05), pt(-0.01, YT, r0 + 0.05), pt(-0.01, YT + 2.25, r0 + 0.05), pt(-0.62, YT + 2.25, r0 + 0.05), [0.6, 0.62, 0.64]);
      ext.quad(pt(0.01, YT, r0 + 0.05), pt(0.62, YT, r0 + 0.05), pt(0.62, YT + 2.25, r0 + 0.05), pt(0.01, YT + 2.25, r0 + 0.05), [0.54, 0.56, 0.58]);
      lampes.quad(pt(-0.6, YT + 2.42, r0 + 0.06), pt(0.6, YT + 2.42, r0 + 0.06), pt(0.6, YT + 2.56, r0 + 0.06), pt(-0.6, YT + 2.56, r0 + 0.06), [1, 0.92, 0.75]); }
    couvre(r0 + 0.55, 2.2, YT + h0 + 0.3, [0.3, 0.31, 0.33]); tour(r0 + 0.55, r0 + 0.55, YT + h0, YT + h0 + 0.3, ALU); couvre(r0, r0 + 0.55, YT + h0, ALU);
    { const m = 12; for (let i = 0; i < m; i++) { const a = cT((i / m) * Math.PI * 2, r0 - 0.05, 0), b = cT(((i + 1) / m) * Math.PI * 2, r0 - 0.05, 0); mur(a[0], a[2], b[0], b[2], YT - 0.5, YT + h0 + 0.4); } }
    // fût en tronc de cône à bagues, plateau technique, mât, pointe
    let y = YT + h0 + 0.3;
    const seg = (r, r2, h, c, k = 12) => { tour(r, r2, y, y + h, c, k); y += h; };
    seg(2.3, 1.75, 4.2, (i) => (i % 2 ? ALU : BLANC)); couvre(2.5, 1.7, y, ACIER, 12); tour(2.5, 2.5, y - 0.35, y, ACIER, 12);
    { const m = 12, h = 0.95; for (let i = 0; i < m; i++) { const a0 = (i / m) * Math.PI * 2, a1 = ((i + 1) / m) * Math.PI * 2; ext.barre(cT(a0, 2.4, y), cT(a0, 2.4, y + h), 0.05, ACIER); for (const q of [h, h / 2]) ext.barre(cT(a0, 2.4, y + q), cT(a1, 2.4, y + q), 0.04, ALU); } }
    // paraboles et antennes du plateau
    for (const [a, r, dy] of [[0.7, 0.62, 1.4], [2.9, 0.5, 2.1], [4.8, 0.7, 1.7]]) { const p = cT(a, 1.95, y + dy), q = cT(a, 2.4, y + dy); ext.barre(p, q, 0.12, ACIER); ext.disque(q, [Math.cos(a), 0, Math.sin(a)], r, 14, BLANC); }
    seg(1.3, 1.0, 4.6, (i) => (i % 2 ? [0.58, 0.6, 0.63] : ALU)); tour(1.25, 1.25, y - 0.15, y + 0.15, ACIER, 12); couvre(1.25, 0.6, y + 0.15, ACIER, 12);
    seg(0.68, 0.5, 3.4, ROUGE, 8); seg(0.5, 0.4, 2.6, BLANC, 8); seg(0.4, 0.3, 2.6, ROUGE, 8); seg(0.12, 0.05, 3.2, ACIER, 5);
    FLECHE.y = y;
  }
  FLECHE.x = C.x; FLECHE.z = C.z;

  // ------------------------------------------------------------ maillages
  const poser = (m, mat, nom, o = {}) => {
    if (!m.n) return null;
    const me = new THREE.Mesh(m.geo(), mat);
    me.name = nom;
    me.castShadow = !!o.ombre; me.receiveShadow = !!o.recoit;
    if (o.loin) me.userData.noCull = true;
    groupe.add(me);
    return me;
  };
  const mExt = neigeDessus(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  poser(ext, mExt, 'aiguille-bati', { ombre: true, recoit: true, loin: true });
  poser(sol, caillebotis(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), 'aiguille-planchers', { recoit: true, loin: true });
  const vMat = lambert({ vertexColors: true, side: THREE.DoubleSide, emissive: 0xffb867, emissiveIntensity: 0 });
  poser(vit, vMat, 'aiguille-vitres', { loin: true });
  const lMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mLampes = poser(lampes, lMat, 'aiguille-lampes');
  const mInt = poser(interieur, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'aiguille-galerie');
  const mVerre = poser(verre, lambert({ color: 0xcfe4ee, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), 'aiguille-verre');
  if (mVerre) mVerre.renderOrder = 4;
  // feu rouge de la flèche (nuit) : un halo additif, pas de lumière
  const feu = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,190,170,1)'); gr.addColorStop(0.25, 'rgba(255,50,30,.75)'); gr.addColorStop(1, 'rgba(255,20,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    s.position.set(C.x, FLECHE.y + 0.2, C.z); s.scale.setScalar(5); s.userData.noCull = true; s.name = 'aiguille-feu';
    groupe.add(s);
    return s;
  })();

  // ------------------------------------------------------------ collisions du rocher
  {
    const nA = 18;
    for (let y = 3744; y < YT - 1.5; y += 5.5) for (let i = 0; i < nA; i++) {
      const a0 = AP + ((i - 0.5) / nA) * Math.PI * 2, a1 = AP + ((i + 0.5) / nA) * Math.PI * 2;
      const y1 = Math.min(YT - 1.2, y + 5.5), r0 = R(a0, y1) - 0.4, r1 = R(a1, y1) - 0.4;
      const A = [C.x + Math.cos(a0) * r0, C.z + Math.sin(a0) * r0], B = [C.x + Math.cos(a1) * r1, C.z + Math.sin(a1) * r1];
      if (i === 0 && y < YA + 3 && y1 > YA - 0.2) { // le portail
        const g0 = gal(0, -1.62, 0), g1 = gal(0, 1.62, 0);
        const pr = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[2]);
        const [ga, gb] = pr(A, g0) < pr(A, g1) ? [g0, g1] : [g1, g0];
        mur(A[0], A[1], ga[0], ga[2], y, y1); mur(gb[0], gb[2], B[0], B[1], y, y1);
        continue;
      }
      mur(A[0], A[1], B[0], B[1], y, y1);
    }
    // parois du piton nord (on ne traverse pas le rocher en jetpack) et gendarme
    const nN = 20;
    for (let y = 3722; y < YA - 2; y += 9) for (let i = 0; i < nN; i++) {
      const a0 = (i / nN) * Math.PI * 2, a1 = ((i + 1) / nN) * Math.PI * 2, y1 = Math.min(YA - 1.4, y + 9), r0 = RN(a0, y1) - 0.6, r1 = RN(a1, y1) - 0.6;
      mur(N.x + Math.cos(a0) * r0, N.z + Math.sin(a0) * r0, N.x + Math.cos(a1) * r1, N.z + Math.sin(a1) * r1, y, y1);
    }
    for (let y = YA - 1; y < YA + 16; y += 5.7) for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2, a1 = ((i + 1) / 10) * Math.PI * 2, r0 = RG(a0, y + 5.7) - 0.2, r1 = RG(a1, y + 5.7) - 0.2;
      mur(G0.x + Math.cos(a0) * r0, G0.z + Math.sin(a0) * r0, G0.x + Math.cos(a1) * r1, G0.z + Math.sin(a1) * r1, y, y + 5.7);
    }
  }

  // ------------------------------------------------------------ niveaux praticables
  const rocherA = (x, z) => { // dessus du rocher à la verticale de (x, z), −1e9 sinon
    let y = -1e9;
    { const dx = x - C.x, dz = z - C.z, r = Math.hypot(dx, dz); if (r < 36) y = Math.max(y, inverse(R, Math.atan2(dz, dx), r, 3724, YT - 0.6)); }
    { const dx = x - N.x, dz = z - N.z, r = Math.hypot(dx, dz); if (r < 48) y = Math.max(y, inverse(RN, Math.atan2(dz, dx), r, 3694, YA - 0.12)); }
    { const dx = x - G0.x, dz = z - G0.z, r = Math.hypot(dx, dz); if (r < 11) { const g = inverse(RG, Math.atan2(dz, dx), r, YA - 6, YA + 18.5); if (g > YA) y = Math.max(y, g); } }
    return y;
  };
  const dansRect = (x, z, r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
  const RECTS = [[HX0, HX1, QZ, HZ1], [TX0, TX1, HZ1, TZ1], [VX0, VX1, VZ0, VZ1], [M.x0, M.x1, M.z0, M.z1]];
  const planchers = (x, z, y, out) => {
    if (RECTS.some((r) => dansRect(x, z, r))) out.push(YA);
    { const ex = x - S.x, ez = z - S.z, t = ex * DP.x + ez * DP.z, v = ex * bx + ez * bz; if (t > -0.5 && t < DP.l - 1.4 && Math.abs(v) < 1.6) out.push(YA); }
    const dx = x - C.x, dz = z - C.z, r = Math.hypot(dx, dz);
    if (r < 40) {
      const a = Math.atan2(dz, dx), rel = Math.atan2(Math.sin(a - AP), Math.cos(a - AP));
      if (rel > -0.03 && rel < AE - AP + 0.02 && r < rB(a) + 2.75 && r > rB(a) - 1.8) out.push(YA);
      if (r < RT) out.push(YT);
      const s = dx * Math.cos(AS) + dz * Math.sin(AS), sv = -dx * Math.sin(AS) + dz * Math.cos(AS);
      if (s > 11 && s < 14.7 && Math.abs(sv) < 1) out.push(YT);
      const g = dx * Math.cos(AV) + dz * Math.sin(AV), gv = -dx * Math.sin(AV) + dz * Math.cos(AV);
      if (g > 11 && g < 13.8 && Math.abs(gv) < 1.25) out.push(YT);
    }
    const ro = rocherA(x, z);
    if (ro > -1e8) out.push(ro);
  };
  const BOX = [1300, 1450, 4895, 5065];
  const _l = [];
  const niveau = (x, z, y, base) => {
    if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return base;
    _l.length = 0;
    planchers(x, z, y, _l);
    let best = base <= y + 1.2 ? base : -1e9;
    for (const h of _l) if (h <= y + 1.2 && h > best) best = h;
    return best > -1e8 ? best : base;
  };
  const avant = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => { const b = avant(x, z), y = ctx.solY; return y === undefined ? b : niveau(x, z, y, b); };
  // sol dur sous un engin volant (wingsuit, parapente) à la hauteur y
  ctx.montagne.solVol = (x, z, y) => niveau(x, z, y, H(x, z));
  // dans le rocher ou dans un bâtiment à la hauteur y ?
  ctx.montagne.dansRocher = (x, z, y) => {
    if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return false;
    if (rocherA(x, z) > y + 1.4) return true;
    if (y > YA - 1 && y < TOIT + 0.4 && x > HX0 - 0.6 && x < HX1 + 0.6 && z > HZ0 - 1 && z < HZ1 + 0.6) return true;
    if (y > YA - 1 && y < YA + 4.4 && dansRect(x, z, [M.x0 - 0.4, M.x1, M.z0 - 0.4, M.z1 + 0.4])) return true;
    const r = Math.hypot(x - C.x, z - C.z);
    return y > YT - 0.7 && y < YT + 9 && r < 4.3;
  };
  ctx.montagne.emprise = (x, z) => (x > BOX[0] + 25 && x < BOX[1] - 25 && z > BOX[2] + 20 && z < BOX[3] - 20 && rocherA(x, z) > -1e8);
  // gare haute : la benne entre dans la halle, on descend sur le quai (remontees.js)
  (ctx.montagne.gares ??= []).push({
    x: 1362.5, z: 4934.9, r: 12, y: YA + 7.65, alt: YA, y0: YA - 1.5, y1: YA + 5, rayon: 9,
    arrivee: { x: 1362.5, y: YA, z: 4940.6, yaw: Math.PI },
    texte: '🏔️ Aiguille du Midi, 3 777 m ! À droite le musée, en face la passerelle : l’ascenseur monte à la terrasse (3 842 m). Skis : par le balcon du piton central.',
  });

  // la télécabine panoramique (vers l'Italie) : sa petite gare sur l'arête
  {
    const px = 1436, pz = 4993.2, g = Math.min(H(px, pz), H(px + 5, pz), H(px, pz + 5), H(px - 5, pz)), y = H(px, pz) + 0.4, a = Math.atan2(218.7, 186.4); // cap de la ligne (vers le sud-est)
    const B = (x, yy, z, w, h, d, col, m = ext) => m.boite(px + x * Math.cos(a) + z * Math.sin(a), yy, pz - x * Math.sin(a) + z * Math.cos(a), w, h, d, col, a);
    B(0, (g - 3 + y) / 2, 0, 9, y - g + 3, 10, BETON); B(0, y + 2, -0.6, 8.6, 4, 8.8, MELEZE); B(0, y + 4.35, 0, 10, 0.5, 11, [0.25, 0.26, 0.28]);
    B(0, y + 5.9, 2.6, 5.4, 2.6, 5.4, ALU); B(0, y + 7.3, 2.6, 6, 0.3, 6, [0.25, 0.26, 0.28]); B(0, y + 5.9, 5.4, 4.2, 2.1, 0.1, SOMBRE);
    for (const s of [-1, 1]) B(s * 4.36, y + 2.3, -0.6, 0.06, 1.3, 7, NUITV, vit); B(0, y + 2.3, -5.03, 6, 1.3, 0.06, NUITV, vit);
    cols.push({ minX: px - 7, maxX: px + 7, minZ: pz - 7, maxZ: pz + 7, minY: g - 3, maxY: y + 7.4, obb: [px, pz, a, 5, 4.5] });
    ctx.montagne.gares.push({ x: px, z: pz, r: 14, sansPylone: 420, y: y + 6.1, alt: Math.round(H(px, pz)), generique: true });
  }

  // ------------------------------------------------------------ ascenseur
  const asc = ascenseur(groupe, ctx, { C, AP, gal, LG, cT });
  ctx.interactables.push(
    { x: gal(LG - 1.6, 0, 0)[0], z: gal(LG - 1.6, 0, 0)[2], y: YA + 1.2, y0: YA - 1, y1: YA + 3, r: 2.6, label: 'E — 🛗 Monter à la terrasse (3 842 m)', when: () => !asc.on, action: () => asc.partir(1) },
    { x: cT(AP, 5, 0)[0], z: cT(AP, 5, 0)[2], y: YT + 1.2, y0: YT - 1, y1: YT + 3, r: 2.4, label: 'E — 🛗 Descendre à la passerelle (3 777 m)', when: () => !asc.on, action: () => asc.partir(-1) },
  );
  const saut = { x: C.x + Math.cos(AS) * 11.4, z: C.z + Math.sin(AS) * 11.4 };
  ctx.interactables.push({ ...saut, y: YT + 1, y0: YT - 1, y1: YT + 3, r: 2.6, label: 'E — 🦅 Sauter en wingsuit', when: () => !asc.on && !ctx.wingsuit?.vole, action: () => ctx.wingsuit?.sauter({ x: C.x + Math.cos(AS) * 14.9, y: YT + 0.2, z: C.z + Math.sin(AS) * 14.9, yaw: CAP_SAUT }) });
  for (const a of [AS + 0.5, AS - 0.85, AV + 0.62]) {
    const p = cT(a, 10.2, YT);
    ctx.interactables.push({ x: p[0], z: p[2], y: YT + 1.3, y0: YT - 1, y1: YT + 3, r: 1.5, label: 'E — 🔭 Longue-vue', action: () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' })) });
  }

  // ------------------------------------------------------------ musée, POI, vie
  const musee = buildMusee(ctx, groupe, { M, YA, H, data });
  ctx.pois?.push({ id: 'aiguille-du-midi', nom: 'Aiguille du Midi (terrasse, musée)', emoji: '🗼', x: C.x, z: C.z });
  let t = 0;
  ctx.updatables.push((dt) => {
    const c = ctx.camera.position, d = Math.hypot(c.x - 1372, c.z - 4975), dy = Math.abs(c.y - 3800), pres = d < 260 && dy < 260;
    if (mInt) mInt.visible = pres;
    if (mLampes) mLampes.visible = d < 900;
    if (mVerre) mVerre.visible = d < 500;
    musee?.voir(d < 90 && Math.abs(c.y - YA) < 40);
    // à couvert (halle, musée, galerie, cabine) : ni flocons ni gouttes
    const p = ctx.playerPos?.();
    ctx.sousVoute = !!ctx.trainVoyage || !!ctx.sousCristalliere || !!p && d < 90 && (asc.on || (p.y > YA - 1 && p.y < YA + 6 && (dansRect(p.x, p.z, [HX0, HX1, HZ0 + 3, HZ1]) || dansRect(p.x, p.z, [M.x0, M.x1, M.z0, M.z1]) || Math.hypot(p.x - C.x, p.z - C.z) < RP - 1)));
    const nuit = ctx.env?.night ?? 0;
    vMat.emissiveIntensity = Math.max(0, nuit - 0.2) * 0.9;
    t += dt;
    feu.visible = nuit > 0.25;
    if (feu.visible) { const k = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.6)); feu.material.opacity = k; feu.scale.setScalar(Math.max(3, Math.hypot(d, c.y - FLECHE.y) * 0.012)); }
  });
  ctx.aiguille = {
    groupe, YA, YT, C, CAP_SAUT, saut, asc, musee,
    terrasse: { x: C.x + Math.cos(AS + 0.35) * 8.6, y: YT + 0.05, z: C.z + Math.sin(AS + 0.35) * 8.6, ry: CAP_SAUT },
    quai: { x: 1362.5, y: YA + 0.05, z: 4941.5, ry: Math.PI }, sortieSki: (() => { const [x, z] = balcon(AE + 0.12, rB(AE) + 2.4); return { x, z, y: H(x, z) }; })(),
    portail: P, RP, tri: [roc, ...groupe.children].reduce((s, m) => s + (m.geometry?.attributes?.position?.count ?? 0) / 3, 0) | 0,
  };
  return ctx.aiguille;
}
const FLECHE = { x: 0, y: 0, z: 0 };

// ------------------------------------------------------------ l'ascenseur
// Une cabine d'inox : on y entre, elle monte 65 m dans le rocher en ~9 s,
// l'altitude défile au-dessus de la porte.
function ascenseur(groupe, ctx, { C, AP, gal, LG, cT }) {
  const m = new Maille(), W = 1.15, HT = 2.35;
  const inox = (k) => [0.42 * k, 0.44 * k, 0.46 * k];
  const cap = Math.atan2(-Math.cos(AP), -Math.sin(AP)); // (la porte est en −z local)
  for (const [ax, az, bx, bz, k] of [[-W, W, W, W, 0.95], [-W, -W, -W, W, 0.8], [W, W, W, -W, 0.8], [W, -W, -W, -W, 0.7]]) {
    m.quadC([ax, 0, az], [bx, 0, bz], [bx, HT, bz], [ax, HT, az], inox(k * 0.62), inox(k * 0.62), inox(k * 1.15), inox(k * 1.15));
    m.quadC([ax * 0.985, 0.95, az * 0.985], [bx * 0.985, 0.95, bz * 0.985], [bx * 0.985, 1.02, bz * 0.985], [ax * 0.985, 1.02, az * 0.985], [0.7, 0.72, 0.74], [0.7, 0.72, 0.74], [0.7, 0.72, 0.74], [0.7, 0.72, 0.74]);
  }
  m.quad([-W, 0, -W], [W, 0, -W], [W, 0, W], [-W, 0, W], [0.13, 0.13, 0.14]); m.quad([-W, HT, -W], [W, HT, -W], [W, HT, W], [-W, HT, W], [0.75, 0.74, 0.7]);
  m.quad([-0.02, 0, -W + 0.02], [0.02, 0, -W + 0.02], [0.02, 2.1, -W + 0.02], [-0.02, 2.1, -W + 0.02], [0.08, 0.08, 0.09]);
  const cab = new THREE.Group();
  cab.name = 'aiguille-ascenseur';
  cab.add(new THREE.Mesh(m.geo(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), new THREE.MeshBasicMaterial({ map: tx }));
  ecran.position.set(0, 2.22, -W + 0.03);
  cab.add(ecran);
  cab.visible = false;
  cab.rotation.y = cap;
  groupe.add(cab);
  let vu = '';
  const ecrire = (s) => { if (s === vu) return; vu = s; const g = cv.getContext('2d'); g.fillStyle = '#0a0d10'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ffb347'; g.font = 'bold 44px ui-monospace, monospace'; g.textAlign = 'center'; g.fillText(s, 128, 47); tx.needsUpdate = true; };
  const E = { on: false, sens: 1, t: 0, T: 9, y: 0 };
  const follow = () => {
    if (!E.on) return null;
    const u = Math.min(1, E.t / E.T), k = u * u * (3 - 2 * u);
    E.y = E.sens > 0 ? YA + (YT - YA) * k : YT - (YT - YA) * k;
    cab.position.set(C.x, E.y, C.z);
    ecrire(`${E.sens > 0 ? '▲' : '▼'} ${Math.round(E.y).toLocaleString('fr-FR')} m`);
    return { x: C.x, y: E.y + 0.01, z: C.z, eye: 1.6 };
  };
  const finir = () => {
    E.on = false; cab.visible = false;
    ctx.rideFollow?.(null); ctx.hideSelfBody = false;
  };
  ctx.abortRides?.push(() => { if (E.on) finir(); });
  ctx.updatables.push((dt) => {
    if (!E.on) return;
    E.t += dt;
    if (E.t < E.T + 0.35) return;
    finir();
    const p = E.sens > 0 ? cT(AP, 5.2, YT) : gal(LG - 1.4, 0, YA);
    (ctx.rideTick ?? ctx.teleport)?.(p[0], (E.sens > 0 ? YT : YA) + 0.05, p[2]);
    ctx.setLook?.(E.sens > 0 ? cap : cap, 0);
    if (E.sens > 0) ctx.notify?.('🏔️ 3 842 m. Le Mont Blanc est juste derrière toi. Le portillon jaune : départ de wingsuit (E, ou X).', 7000);
  });
  E.partir = (sens) => {
    if (E.on) return;
    ctx.glisse?.retirer?.(); ctx.rangerArme?.();
    E.on = true; E.sens = sens; E.t = 0;
    cab.visible = true; ctx.hideSelfBody = true;
    ctx.setLook?.(cap, 0.05);
    ctx.rideFollow?.(follow);
  };
  return E;
}

// ------------------------------------------------------------ table d'orientation
// Les vrais azimuts des sommets nommés de la carte, gravés sur le plateau.
function tableOrientation(groupe, data, H, x, y, z) {
  const S0 = 1024, c = document.createElement('canvas'); c.width = c.height = S0;
  const g = c.getContext('2d'), m = S0 / 2;
  const gr = g.createRadialGradient(m, m, 40, m, m, m);
  gr.addColorStop(0, '#d9d3c4'); gr.addColorStop(1, '#a79f8d');
  g.fillStyle = gr; g.fillRect(0, 0, S0, S0);
  g.strokeStyle = '#3c3830'; g.lineWidth = 4; for (const r of [m - 14, m - 40, 92]) { g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke(); }
  const pris = [];
  const l = (data.peaks ?? []).filter((p) => p[3] && p[2] > 2500 && Math.hypot(p[0] - x, p[1] - z) > 500)
    .map((p) => ({ n: String(p[3]).split(' / ')[0], alt: p[2], d: Math.hypot(p[0] - x, p[1] - z), a: Math.atan2(p[0] - x, -(p[1] - z)) }))
    .sort((a, b) => (b.alt - b.d * 0.03) - (a.alt - a.d * 0.03));
  l.unshift({ n: 'Chamonix', alt: 1035, d: Math.hypot(x, z), a: Math.atan2(-x, z), ville: true });
  for (const p of l) {
    if (pris.length > 25) break;
    if (pris.some((q) => Math.abs(Math.atan2(Math.sin(q - p.a), Math.cos(q - p.a))) < 0.17)) continue;
    pris.push(p.a);
    g.save(); g.translate(m, m); g.rotate(p.a - Math.PI / 2);
    g.strokeStyle = p.ville ? '#7a2a16' : '#4b463c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(96, 0); g.lineTo(150, 0); g.moveTo(m - 40, 0); g.lineTo(m - 14, 0); g.stroke();
    const inv = Math.cos(p.a - Math.PI / 2) < 0;
    g.translate(158, 0); if (inv) g.rotate(Math.PI);
    g.textAlign = inv ? 'right' : 'left'; g.textBaseline = 'middle';
    g.fillStyle = p.ville ? '#7a2a16' : '#28251f'; g.font = `600 ${p.n === 'Mont Blanc' ? 32 : 25}px Georgia, serif`;
    const tx = p.n.length > 20 ? p.n.slice(0, 19) + '…' : p.n; g.fillText(tx, 0, -9, 300);
    g.font = '19px Georgia, serif'; g.fillText(`${Math.round(p.alt).toLocaleString('fr-FR')} m · ${(p.d / 1000).toFixed(1).replace('.', ',')} km`, 0, 15, 300);
    g.restore();
  }
  g.fillStyle = '#28251f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px Georgia, serif'; g.fillText('3 842 m', m, m + 4); g.font = '20px Georgia, serif'; g.fillText('N', m, m - 62); g.fillText('S', m, m + 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const p = new THREE.Mesh(new THREE.CircleGeometry(0.74, 40).rotateX(-Math.PI / 2), lambert({ map: t }));
  p.position.set(x, y, z); p.name = 'aiguille-orientation';
  groupe.add(p);
  void H;
}
