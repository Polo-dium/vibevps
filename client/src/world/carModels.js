import * as THREE from 'three';
import { habiller } from './hyperModele.js';
import { habillerF1 } from './f1Modele.js';
import { habillerGt } from './gtModele.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { detail } from '../render/detail.js';

// ATELIER DES VOITURES : modèles procéduraux (zéro fichier), communs au
// trafic, aux voitures garées, aux berlines et décapotables conduisibles et
// aux voitures des joueurs distants. Chaque modèle part de son PROFIL latéral
// (passages de roue découpés en arcs, capot, pare-brise incliné, coffre ou
// hayon) extrudé à arêtes arrondies, + bocal vitré, pavillon, montants,
// boucliers, calandre, optiques, plaques, rétros et jantes.
//
// Repère : AVANT en -z (comme le cap des contrôles : avancer = -z), roues
// au sol à y = 0, largeur en x.
//
// Couleurs de sommets + attribut `carFx` par pièce :
//   0 garniture (pneus, plastiques) · 1 CARROSSERIE (prend la teinte de
//   l'instance) · 2 phare · 3 feu arrière · 4 vitre · 5 chrome
// Le matériau (makeCarMaterial) ne teinte QUE la carrosserie — les phares
// restent blancs sur une voiture rouge —, allume phares et feux la nuit
// (carLights, piloté par driveFx.js) et, au palier Élevé, donne au vernis et
// aux vitres leurs reflets (rugosité / métal par pièce).

export const FX = { TRIM: 0, PAINT: 1, HEAD: 2, TAIL: 3, GLASS: 4, CHROME: 5, LAMP_H: 6, LAMP_T: 7, PNEU: 8, GRILLE: 9 };
// CALANDRE ET PRISES D'AIR (16/12/2026) : carFx 9 = motif dessiné DANS LE
// SHADER (repère de la voiture, en mètres) — couleur de sommet = gabarit :
// r = motif (0 lames, 1 nid d'abeille, 2 barrettes, 3 maille ; + 10 =
// antibrouillards aux bouts), g = demi-largeur (< 0 : cadre noir laqué, sinon
// chromé ; ≥ 5 : pas de cadre), b = y du centre ; fraction de carFx =
// demi-hauteur (cadre arrondi dessiné à l'intérieur du panneau).
const grilleFx = (hh) => FX.GRILLE + Math.min(0.49, hh);
// motif et cadre par modèle : [calandre, prise d'air basse, cadre chromé]
const GRILLE_STYLE = {
  citadine: [1, 1, false], berline: [0, 1, true], coupe: [3, 3, false], suv: [2, 1, true],
  utilitaire: [0, 0, true], sport: [1, 1, false], cabrio: [3, 1, true],
};
// carFx 8 = pneu : comme une garniture, mais sans l'occlusion du bas de caisse
// (elle le rendait noir d'encre)
// OPTIQUES EN BLOC (15/12/2026, Polo : « les phares font autocollant ») :
// carFx 6 (phare) / 7 (feu) = bloc optique dessiné DANS LE SHADER sous une
// glace : boîtier sombre, paraboles chromées et lentilles (phare), lames à LED
// et feu de recul (feu), signature lumineuse en trait, reflet de la glace.
// La couleur de sommet n'est pas une couleur mais le gabarit du bloc :
// r = bas, g = haut (y, repère voiture), b = abscisse du projecteur extérieur
// le long de la bande (s = |x| + profondeur depuis le bout) ; la partie
// fractionnaire de carFx = demi-longueur H / 10.
const lampFx = (code, H) => code + H / 10;
// CAISSE DESSINÉE (V18, 30/12/2026, Polo : « continue d'améliorer les voitures ») : portières, capot, hayon, boucliers, plis de tôle et dessin
// des optiques sont tracés par le shader d'après la cote du point dans la voiture (aucun triangle ; nets de près, moyennés de loin). Chaque
// modèle a son visage : `STYLES` donne son rang, écrit dans la fraction de carFx (carrosserie) et dans la couleur (optiques).
const STYLES = ['', 'citadine', 'berline', 'coupe', 'suv', 'utilitaire', 'sport', 'cabrio'];
const rangStyle = (type) => Math.max(0, STYLES.indexOf(type));
const tole = (type) => FX.PAINT + rangStyle(type) / 20;
export const carLights = { value: 0.15 }; // 0,15 de jour (feux de jour) → 1 la nuit
// vernis des carrosseries hors Élevé (`?novernis` pour comparer)
export const carVarnish = { value: /[?&]novernis/.test(globalThis.location?.search ?? '') ? 0 : 1 };

const TYRE = 0x15161a, RIM = 0xc3c8ce, GLASS = 0x2a3846, TRIM = 0x24272c, GRILLE = 0x111316;

function finish(geo, hex, fx) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const c = Array.isArray(hex) ? { r: hex[0], g: hex[1], b: hex[2] } : new THREE.Color(hex);
  const col = new Float32Array(n * 3), f = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; f[i] = fx; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('carFx', new THREE.BufferAttribute(f, 1));
  return g;
}

// Profil (z, y) extrudé sur la largeur, arêtes arrondies (biseau à 2 pas)
// Finesse en cours de construction : 0 complète (voiture conduite), 1 allégée
// (trafic, voitures garées proches), 2 lointaine (au-delà de ~110 m)
let LOD = 0;
let LITE = false;
// sans habitacle (voitures garées de près : vitres opaques, on ne voit pas dedans)
let NOINT = false;
function profile(shape, width, hex, fx, round = 0.05) {
  if (LOD === 2) round = 0;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - 2 * round), bevelEnabled: round > 0, bevelSize: round,
    bevelThickness: round, bevelSegments: LITE ? 1 : 2, curveSegments: LITE ? 4 : 7,
  });
  g.translate(0, 0, -(width - 2 * round) / 2);
  g.rotateY(-Math.PI / 2); // x du profil → z de la voiture, extrusion → x
  return finish(g, hex, fx);
}
const poly = (pts) => new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));

function box(w, h, d, x, y, z, hex, fx, rx = 0) {
  // au loin, seuls restent les volumes qui comptent (boucliers, optiques)
  if (LOD === 2 && fx !== FX.HEAD && fx !== FX.TAIL && w * h * d < 0.06) return finish(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([], 3)), hex, fx);
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return finish(g, hex, fx);
}

// Montant (pilier) entre deux points du profil, posé des deux côtés
function pillars(parts, z0, y0, z1, y1, side, hex, t = 0.08) {
  if (LOD === 2) return;
  const len = Math.hypot(z1 - z0, y1 - y0);
  const ang = Math.atan2(y1 - y0, z1 - z0);
  for (const s of [-1, 1]) {
    const g = new THREE.BoxGeometry(t, t, len + t * 0.5);
    g.rotateX(-ang);
    g.translate(s * side, (y0 + y1) / 2, (z0 + z1) / 2);
    parts.push(finish(g, hex, FX.PAINT));
  }
}

// Bas de caisse : profil complet avec les deux passages de roue en arc
function lowerShape(S) {
  const { L, gc, r, wf, wr, nose, hood, cowl, belt, deck, deckZ, tail, frontRake } = S;
  const ra = r, h = L / 2; // (le biseau de 7 cm élargit encore l'arche)
  const s = new THREE.Shape();
  s.moveTo(h - 0.06, gc);
  s.lineTo(wr + ra, gc); s.lineTo(wr + ra, r * 0.92);
  s.absarc(wr, r * 0.92, ra, 0, Math.PI, false);
  s.lineTo(wr - ra, gc);
  s.lineTo(wf + ra, gc); s.lineTo(wf + ra, r * 0.92);
  s.absarc(wf, r * 0.92, ra, 0, Math.PI, false);
  s.lineTo(wf - ra, gc);
  s.lineTo(-h + 0.08, gc);
  s.lineTo(-h, gc + 0.14);
  s.lineTo(-h, nose);
  s.lineTo(-h + frontRake, hood);            // nez → capot
  s.lineTo(cowl, belt);                      // capot → baie de pare-brise
  s.lineTo(deckZ, deck);                     // ligne de caisse → coffre / hayon
  s.lineTo(h - 0.1, tail);
  s.lineTo(h, tail - 0.1);
  s.lineTo(h, gc + 0.16);
  s.closePath();
  return s;
}

// --- COQUE LISSÉE (13/12/2026, demande de Polo : des voitures modernes,
// arrondies comme les modèles Quaternius) --------------------------------------
// La caisse n'est plus un profil extrudé (flancs plats, plan rectangulaire)
// mais un LOFT : des sections transversales le long de la voiture, reliées en
// bande. Chaque section : bas de caisse rentré, flanc bombé jusqu'à l'épaule,
// arrondi vers le dessus, dessus galbé (capot, coffre). En plan, l'avant et
// l'arrière s'arrondissent (super-ellipse NOSE / TAIL) ; en élévation, les arêtes du nez et
// de la poupe aussi. Les passages de roue sont des arcs dans le bas de la
// section (tunnel sombre au-dessus de la roue), les joints de portière des
// bandes sombres dans la peau. Le bocal vitré est un second loft, rentré vers
// le haut (« tumblehome ») : vitres latérales, montants peints sur l'arête,
// pavillon peint, pare-brise et lunette.
// Normales lissées sur la grille, couleur et carFx par quadrilatère.

// NEZ ET POUPE EN PLAN : quart de super-ellipse — la face n'est plus un mur
// plat à coins ronds mais un arc continu (le nez recule de ~5 cm à mi-
// largeur, ~20 cm au coin). bx : rentrée au bout, AZ : profondeur.
// (15/12/2026 : nez moins arrondi — à 0,8 la face ne gardait que 20 % de la
// largeur, la voiture avait l'air d'un savon)
const NOSE = { AZ: 0.34, bx: 0.56, n: 2.6 }, TAIL = { AZ: 0.28, bx: 0.5, n: 2.8 };
const planIn = (E, HW, d) => {
  if (d >= E.AZ) return 0;
  const t = 1 - d / E.AZ;
  return E.bx * HW * (1 - Math.pow(Math.max(0, 1 - Math.pow(t, E.n)), 1 / E.n));
};
const NOSE_RV = 0.045, FOOT_RV = 0.1; // arrondis en élévation (haut / bas des faces)

// Polyligne (z, y) dont les angles sont arrondis (Bézier quadratique de rayon
// radii[i] à l'angle i), rendue comme une fonction y(z) (z croissant).
function roundedLine(pts, radii, seg = 6) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]];
    const l0 = Math.hypot(c[0] - p[0], c[1] - p[1]), l1 = Math.hypot(n[0] - c[0], n[1] - c[1]);
    const rr = Math.min(radii[i - 1] ?? 0, l0 * 0.45, l1 * 0.45);
    if (rr <= 0) { out.push(c); continue; }
    const a = [c[0] + (p[0] - c[0]) * rr / l0, c[1] + (p[1] - c[1]) * rr / l0];
    const b = [c[0] + (n[0] - c[0]) * rr / l1, c[1] + (n[1] - c[1]) * rr / l1];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
  }
  out.push(pts[pts.length - 1]);
  const fn = (z) => {
    if (z <= out[0][0]) return out[0][1];
    for (let i = 1; i < out.length; i++) {
      if (z <= out[i][0]) {
        const [z0, y0] = out[i - 1], [z1, y1] = out[i];
        return z1 - z0 < 1e-6 ? y1 : y0 + (y1 - y0) * (z - z0) / (z1 - z0);
      }
    }
    return out[out.length - 1][1];
  };
  fn.corners = out.map((p) => p[0]);
  fn.knots = pts.map((p) => p[0]);
  return fn;
}
// rentrée d'un arrondi de rayon R à la distance d du bord (0 au-delà de R)
// maximum lissé (raccord arrondi sur ~2 cm au lieu d'une cassure)
const smax = (a, b, k = 0.02) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (a - b) / k)); return b + (a - b) * h + k * h * (1 - h) * 0.5; };
const roundIn = (R, d) => (d >= R ? 0 : R - Math.sqrt(Math.max(0, R * R - (R - d) * (R - d))));

// Grille de sections → géométrie non indexée (position, normale lissée,
// couleur, carFx). rings[i] = tableau de Vector3 de même longueur ;
// style(i, j) = [couleur, fx] du quadrilatère entre sections i, i+1 et
// points j, j+1 (null = pas de face).
function gridMesh(rings, style, normals = null) {
  const n = rings[0].length, pos = [];
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z);
  const idx = [];
  const quads = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const st = style(i, j);
      if (!st) continue;
      const a = i * n + j, b = (i + 1) * n + j, c = (i + 1) * n + j + 1, d = i * n + j + 1;
      idx.push(a, b, d, b, c, d);
      quads.push([st[0], st[1], i]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  // Normales lissées SANS les faces planes d'une section (z constant) : les
  // « jambes » des passages de roue (deux sections à la même cote) tiraient
  // les normales du flanc vers ±z — bandes claires / sombres verticales
  // au-dessus des arches. Ces faces gardent leur normale propre (plate).
  const nrm = new Float32Array(pos.length), flat = [];
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    A.fromArray(pos, a * 3); B.fromArray(pos, b * 3); Cc.fromArray(pos, c * 3);
    const n = B.clone().sub(A).cross(Cc.clone().sub(A));
    const len = n.length();
    const plane = Math.abs(A.z - B.z) < 1e-5 && Math.abs(A.z - Cc.z) < 1e-5;
    flat.push(plane ? n.clone().normalize() : null);
    if (plane || len < 1e-12) continue;
    for (const v of [a, b, c]) { nrm[v * 3] += n.x; nrm[v * 3 + 1] += n.y; nrm[v * 3 + 2] += n.z; }
  }
  // normales imposées (surface de la caisse, `shellNormals`)
  if (normals) rings.forEach((r, i) => r.forEach((_, j) => {
    const N = normals[i][j], v = (i * n + j) * 3;
    nrm[v] = N.x; nrm[v + 1] = N.y; nrm[v + 2] = N.z;
  }));
  for (let v = 0; v < nrm.length; v += 3) {
    const l = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
    nrm[v] /= l; nrm[v + 1] /= l; nrm[v + 2] /= l;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  const ng = g.toNonIndexed();
  const nn = ng.attributes.normal;
  flat.forEach((f, t) => { if (f) for (let k = 0; k < 3; k++) nn.setXYZ(t * 3 + k, f.x, f.y, f.z); });
  const m = ng.attributes.position.count;
  const col = new Float32Array(m * 3), f = new Float32Array(m), c = new THREE.Color();
  // section de chaque sommet du quadrilatère (ordre a, b, d, b, c, d)
  const ST = [0, 1, 0, 1, 1, 0];
  for (let q = 0; q < quads.length; q++) {
    const h = quads[q][0];
    for (let v = q * 6; v < q * 6 + 6; v++) {
      // gabarit brut (optiques) : tableau, ou fonction de la section (valeur
      // propre à chaque sommet : les traits des optiques ne font pas d'escalier)
      const hv = typeof h === 'function' ? h(quads[q][2] + ST[v - q * 6]) : h;
      if (Array.isArray(hv)) { c.r = hv[0]; c.g = hv[1]; c.b = hv[2]; } else c.set(hv);
      col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; f[v] = quads[q][1];
    }
  }
  ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
  ng.setAttribute('carFx', new THREE.BufferAttribute(f, 1));
  return ng;
}

// Polygone plan (fan) dans le plan z = cste, normale vers `nz` (±1)
function capMesh(loop, nz, hex, fx) {
  let cx = 0, cy = 0;
  for (const p of loop) { cx += p.x; cy += p.y; }
  cx /= loop.length; cy /= loop.length;
  const z = loop[0].z, pos = [];
  for (let k = 0; k < loop.length; k++) {
    const a = loop[k], b = loop[(k + 1) % loop.length];
    // l'ordre des sommets donne le sens de la face : on le règle sur nz
    const cross = (a.x - cx) * (b.y - cy) - (a.y - cy) * (b.x - cx);
    const flip = (cross > 0) !== (nz > 0);
    if (flip) pos.push(cx, cy, z, b.x, b.y, z, a.x, a.y, z);
    else pos.push(cx, cy, z, a.x, a.y, z, b.x, b.y, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return finish(g, hex, fx);
}

// Gabarit de coque commun à la caisse, au bocal et aux accessoires
function shellOf(S) {
  const H = S.L / 2 + 0.07, HW = S.W / 2;
  const top = roundedLine([
    [-H, S.nose + 0.09], [-H + S.frontRake + 0.07, S.hood + 0.07], [S.cowl, S.belt + 0.07],
    [S.deckZ, S.deck + 0.07], [H - 0.1, S.tail + 0.1], [H, S.tail - 0.01],
  ], [0.06, 0.2, 0.16, 0.08], LITE ? 3 : 6); // (bord d'attaque du capot plus net)
  // (15/12/2026 : roues plus grandes et au ras des ailes, passage plus serré —
// des roues petites et rentrées sous des arches larges faisaient « jouet »)
  const wheels = [S.wf, S.wr].map((wc) => ({ wc, ra: S.r + 0.065, cy: S.r * 0.96 }));
  const yb0 = S.gc - 0.03;
  const cabin0 = S.cowl - 0.05, cabin1 = S.open ? S.cowl + 1.75 : S.rearGlassBase[0] + 0.02;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const end = (z) => H - Math.abs(z);
  return {
    H, HW, wheels, top, cabin0, cabin1, end, clad: !!S.clad,
    // demi-largeur en plan (coins arrondis + léger évasement des ailes)
    hw(z) {
      let w = HW - planIn(z < 0 ? NOSE : TAIL, HW, end(z));
      for (const wh of wheels) {
        const d = Math.abs(z - wh.wc) / (wh.ra + 0.12);
        if (d < 1) w += 0.022 * (1 - d * d) * (1 - d * d); // (pente nulle au bord : plus de cassure)
      }
      return w;
    },
    // dessus de la caisse (arête du nez / de la poupe arrondie)
    yt(z) { return top(z) - roundIn(NOSE_RV, end(z)); },
    // bas de la section (hors passage de roue)
    yb0(z) { return yb0 + roundIn(FOOT_RV, end(z)); },
    // galbe du dessus (capot, coffre) : nul au-dessus de l'habitacle
    crown(z) { return (S.crown ?? 0.032) * (1 - sm(cabin0 - 0.25, cabin0, z) + sm(cabin1, cabin1 + 0.25, z)); },
    inArch(z) {
      for (const wh of wheels) if (Math.abs(z - wh.wc) < wh.ra) return wh;
      return null;
    },
    // AILES GALBÉES (15/12/2026) : relèvement du bord du dessus au-dessus
    // des roues. Le haut de l'arche passait AU-DESSUS du capot (sportive) :
    // chaque section était forcée à plat à la hauteur de l'arche, un
    // cylindre traversait tout le capot. L'aile monte au-dessus de l'arche
    // (+ galbe voulu `S.fender`) et le capot reste bas au milieu.
    fender(z) {
      let f = 0;
      for (const wh of wheels) {
        const dz = z - wh.wc, R = wh.ra + 0.03;
        const archY = dz * dz < R * R ? wh.cy + Math.sqrt(R * R - dz * dz) : -1;
        const need = archY + 0.05 - (top(z) - roundIn(NOSE_RV, end(z)) - 0.034);
        const L = wh.ra + 0.42, t = Math.abs(dz) / L;
        const bump = t < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * t) : 0;
        f = smax(smax(f, need), (S.fender ?? 0.02) * bump);
      }
      // (16/12/2026 : maxima LISSÉS — les Math.max cassaient la pente du dessus
      // de l'aile, le reflet y faisait des plis)
      return -smax(-0.14, -smax(0, f));
    },
  };
}

// Section de la caisse à la cote z, bas à yb (du bas de caisse gauche au
// bas de caisse droit, par le dessus). Indices des points du demi-profil :
// 0 bas de caisse, 1 pied du flanc, 2 épaule, 3 arrondi, 4 bord du dessus,
// (5 milieu du galbe), dernier = axe.
function shellRing(C, z, ybCut) {
  const { half, peak } = shellHalf(C, z);
  // prm[q] = [segment, t] : où tombe chaque point sur le profil NON coupé
  const prm = half.map((_, q) => [q, 0]);
  if (ybCut > C.yb0(z) + 1e-6) {
    let k = 0;
    while (k < peak && half[k + 1][1] < ybCut) k++;
    const k1 = Math.min(k + 1, peak);
    const [x0, y0] = half[k], [x1, y1] = half[k1];
    const t = y1 - y0 > 1e-6 ? Math.min(1, Math.max(0, (ybCut - y0) / (y1 - y0))) : 1;
    const cut = [x0 + (x1 - x0) * t, Math.max(ybCut, y0)];
    for (let q = 0; q <= k; q++) { half[q] = cut.slice(); prm[q] = k1 > k ? [k, t] : [k, 0]; }
  }
  const ring = [];
  for (let k = 0; k < half.length; k++) ring.push(new THREE.Vector3(-half[k][0], half[k][1], z));
  for (let k = half.length - 2; k >= 0; k--) ring.push(new THREE.Vector3(half[k][0], half[k][1], z));
  return { ring, nHalf: half.length, prm };
}

// NORMALES DE LA SURFACE (16/12/2026) : la moyenne des triangles d'une grille
// irrégulière (sections serrées autour des arches, points écrasés par la coupe
// au-dessus des roues) faisait des plis dans le reflet du flanc. On dérive le
// profil NON coupé : le long de z (différences de ±2,5 cm, ce qui lisse aussi
// les toutes petites cassures) et le long de la section.
function shellNormals(C, z, prm) {
  const h = 0.025, za = Math.max(-C.H, z - h), zb = Math.min(C.H, z + h);
  const A = shellHalf(C, za).half, B = shellHalf(C, zb).half, P = shellHalf(C, z).half;
  const n = P.length, at = (H, [q, t]) => {
    const a = H[q], b = H[Math.min(q + 1, n - 1)];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  return prm.map(([q, t]) => {
    // tangente de la section : le segment, ou la bissectrice à un sommet
    let tp;
    if (t > 0) tp = dir(P[q], P[q + 1]);
    else {
      const prev = q > 0 ? P[q - 1] : null;
      const next = q < n - 1 ? P[q + 1] : [-P[n - 2][0], P[n - 2][1]]; // l'axe : le symétrique
      const d1 = prev ? dir(prev, P[q]) : null, d2 = dir(P[q], next);
      tp = d1 ? [d1[0] + d2[0], d1[1] + d2[1]] : d2;
    }
    const pa = at(A, [q, t]), pb = at(B, [q, t]), dz = zb - za;
    const tz = [(pb[0] - pa[0]) / dz, (pb[1] - pa[1]) / dz, 1];
    // N = tp × tz (vers l'extérieur du côté +x)
    const N = new THREE.Vector3(tp[1] * tz[2], -tp[0] * tz[2], tp[0] * tz[1] - tp[1] * tz[0]);
    return N.normalize();
  });
}

function shellHalf(C, z) {
  // le profil est toujours tracé depuis le bas de caisse ; au-dessus d'un
  // passage de roue il est COUPÉ à la hauteur de l'arche (sinon la rentrée
  // du bas de caisse se tassait sur 10 cm au-dessus de la roue : une zone
  // tournée vers le sol, sombre, au-dessus de chaque arche)
  const yb = C.yb0(z);
  const hw = C.hw(z), yt = C.yt(z), cr = C.crown(z);
  const e = C.end(z), eAZ = z < 0 ? NOSE.AZ : TAIL.AZ;
  const re = Math.max(0, 1 - e / (eAZ + 0.15));
  const ys = yt - (0.24 + 0.14 * re * re * (3 - 2 * re)) * (yt - C.yb0(z));
  let half;
  // (SUV : le premier segment, en plastique noir, monte à 15 cm — il borde
  // aussi les passages de roue d'un « sourcil » sombre)
  const kb = C.clad ? 0.15 : 0;
  const F = C.fender(z), ysF = ys + F * 0.7; // l'épaule suit l'aile
  let peak;
  // (15/12/2026, « moins massives ») : bas de caisse RENTRÉ de 8 cm (la
  // roue affleure l'aile, le flanc fuit vers le sol), ARÊTE DE CARACTÈRE nette
  // à l'épaule (pli de 2 cm : la ligne claire qui court le long de la voiture)
  // et flanc haut qui se couche vers le vitrage — le flanc était un mur droit
  // de 60 cm d'une seule teinte, la voiture paraissait taillée dans un bloc.
  if (LOD === 2) { half = [[hw - 0.07, yb], [hw, ysF], [hw - 0.12, yt + F * 0.6]]; peak = 2; }
  else if (LITE) {
    half = [[hw - 0.075, yb], [hw - 0.04, yb + Math.max(0.06, kb)], [hw, ysF], [hw - 0.05, ysF + 0.6 * (yt + F - 0.03 - ysF)], [hw - 0.12, yt - 0.004 + F], [hw * 0.55, yt + cr * 0.7 + F * 0.15], [0, yt + cr]];
    peak = 4;
  } else {
    half = [[hw - 0.085, yb], [hw - 0.055, yb + Math.max(0.05, kb)], [hw - 0.016, yb + 0.5 * (ysF - yb)], [hw, ysF],
      [hw - 0.014, ysF + 0.022], [hw - 0.04, ysF + 0.6 * (yt + F - 0.03 - ysF)], [hw - 0.075, yt - 0.028 + F], [hw - 0.13, yt - 0.003 + F],
      [hw * 0.66, yt + cr * 0.6 + F * 0.45], [hw * 0.5, yt + cr * 0.78 + F * 0.08], [0, yt + cr]];
    peak = 7;
  }
  // sans inversion jusqu'au haut de l'aile ; au-delà le capot peut redescendre
  for (let k = 1; k <= peak; k++) half[k][1] = Math.max(half[k][1], half[k - 1][1]);
  for (let k = peak + 1; k < half.length; k++) half[k][1] = Math.max(half[k][1], yb + 0.02);
  return { half, peak };
}

// Bande des optiques dans le demi-profil de la caisse : [premier point, dernier
// point] (de l'épaule à l'arrondi du dessus)
const lampBand = () => (LOD === 2 ? [1, 2] : LITE ? [2, 4] : [3, 6]);
// segment du demi-profil à partir duquel on est sur le dessus (joints de malle)
const topSeg = () => (LOD === 2 ? 2 : LITE ? 4 : 7);

function lowerShell(S, C, seams, topSeams = []) {
  const parts = [];
  // cotes des sections : régulières, coins du profil, nez / poupe, joints
  const step = LOD === 2 ? 1.2 : LITE ? 0.65 : 0.12; // (finesse complète : 12 cm, sinon des bandes verticales dans les galbes)
  const zs = new Set();
  const n0 = Math.ceil((2 * C.H) / step);
  for (let k = 0; k <= n0; k++) zs.add(-C.H + (2 * C.H * k) / n0);
  const endD = LOD === 2 ? [0.05, 0.2] : LITE ? [0.012, 0.05, 0.12, 0.22, 0.34] : [0.004, 0.014, 0.03, 0.055, 0.09, 0.135, 0.19, 0.25, 0.32, 0.38];
  for (const d of endD) { zs.add(-C.H + d); zs.add(C.H - d); }
  if (LOD !== 2) for (const z of (LITE ? C.top.knots : C.top.corners)) if (Math.abs(z) < C.H - 0.01) zs.add(z);
  for (const z of seams) { zs.add(z - 0.006); zs.add(z + 0.006); }
  for (const z of topSeams) { zs.add(z - 0.005); zs.add(z + 0.005); }
  const archSeg = LOD === 2 ? 2 : LITE ? 6 : 8;
  const stations = [];
  for (const z of zs) {
    if (C.wheels.some((wh) => Math.abs(Math.abs(z - wh.wc) - wh.ra) < 0.004)) continue;
    const wh = C.inArch(z);
    const yb = wh ? Math.max(C.yb0(z), wh.cy + Math.sqrt(wh.ra * wh.ra - (z - wh.wc) ** 2)) : C.yb0(z);
    stations.push({ z, yb, o: 0 });
  }
  for (const wh of C.wheels) {
    for (let k = 0; k <= archSeg; k++) {
      const a = Math.PI * (1 - k / archSeg);
      const z = wh.wc + wh.ra * Math.cos(a);
      stations.push({ z, yb: wh.cy + wh.ra * Math.sin(a), o: 1 });
    }
    // jambes de l'arche : deux sections à la même cote (bas de caisse → arche)
    if (LOD === 2) continue;
    stations.push({ z: wh.wc - wh.ra, yb: C.yb0(wh.wc - wh.ra), o: 0 });
    stations.push({ z: wh.wc + wh.ra, yb: C.yb0(wh.wc + wh.ra), o: 2 });
  }
  stations.sort((a, b) => a.z - b.z || a.o - b.o);
  // nettoie les doublons trop proches (sauf jambes d'arche)
  const st = [];
  for (const s of stations) {
    const p = st[st.length - 1];
    if (p && Math.abs(s.z - p.z) < 0.0035 && Math.abs(s.yb - p.yb) < 0.005) continue;
    st.push(s);
  }
  const rings = [], nh = [], nrms = [];
  for (const s of st) {
    const r = shellRing(C, s.z, s.yb); rings.push(r.ring); nh.push(r.nHalf);
    const hn = shellNormals(C, s.z, r.prm), nHh = r.nHalf;
    const row = [];
    for (let k = 0; k < nHh; k++) row.push(new THREE.Vector3(-hn[k].x, hn[k].y, hn[k].z));
    for (let k = nHh - 2; k >= 0; k--) row.push(hn[k]);
    nrms.push(row);
  }
  const nH = nh[0], nR = rings[0].length;
  const sideSeg = (j) => (j < nH - 1 ? j : nR - 2 - j); // indice dans le demi-profil
  const arch0 = C.wheels[0].wc + C.wheels[0].ra, arch1 = C.wheels[1].wc - C.wheels[1].ra;
  // BLOC OPTIQUE (15/12/2026) : toute la bande épaule → arrondi du dessus,
  // dessinée par le shader (lampFx) — plus deux bandes peintes en aplat
  const [b0, b1] = lampBand(), HL = lampFx(FX.LAMP_H, C.H), TL = lampFx(FX.LAMP_T, C.H);
  const rg = 2 * rangStyle(C.type), TOLE = tole(C.type);
  const lampH = (ii) => [rings[ii][b0].y, rings[ii][b1].y, C.HW * 0.8 + rg];
  const lampT = (ii) => [rings[ii][b0].y, rings[ii][b1].y, C.HW * 0.78 + rg];
  parts.push(gridMesh(rings, (i, j) => {
    const zm = (st[i].z + st[i + 1].z) / 2, k = sideSeg(j);
    const d = C.H - Math.abs(zm);
    const inBand = k >= b0 && k < b1;
    if (zm < 0 && d < 0.24) {
      // avant : phares qui tournent dans le coin (la calandre est sur la face)
      if (inBand && d < 0.17) return [lampH, HL];
    }
    if (zm > 0 && d < 0.3) {
      // arrière : feux qui tournent sur l'aile, diffuseur sombre
      if (inBand && d < 0.26) return [lampT, TL];
    }
    if (!LITE && k < topSeg() - 1 && seams.some((s) => Math.abs(zm - s) < 0.006)) return [GRILLE, FX.TRIM];
    if (!LITE && k >= topSeg() - 1 && topSeams.some((s) => Math.abs(zm - s) < 0.005)) return [GRILLE, FX.TRIM];
    if (C.clad && LOD !== 2 && k === 0 && d > 0.28) return [0x2b2d31, FX.TRIM]; // SUV : plastique noir tout autour
    if (LOD !== 2 && k === 0 && zm > arch0 && zm < arch1) return [TRIM, FX.TRIM]; // bas de caisse
    return [0xffffff, TOLE];
  }, nrms));
  // dessous (et plafond des passages de roue) : bande sombre d'un bas de caisse à l'autre
  const under = rings.map((r) => [r[0], r[nR - 1]]);
  parts.push(gridMesh(under.map((u) => [u[1], u[0]]), () => [GRILLE, FX.TRIM]));
  // faces avant et arrière
  // avant : face peinte (bouclier) ; calandre, phares et prise d'air y sont
  // posés à part (bodyParts) — en noir, toute la face faisait un masque
  parts.push(capMesh(rings[0], -1, 0xffffff, TOLE));
  parts.push(capMesh(rings[rings.length - 1], 1, 0xffffff, TOLE));
  // passages de roue : caisson sombre derrière la roue (entre les deux roues)
  if (LOD !== 2) {
    for (const wh of C.wheels) {
      const hgt = wh.cy + wh.ra - 0.05 - S.gc;
      parts.push(box(S.W - 0.62, hgt, wh.ra * 1.6, 0, S.gc + hgt / 2 + 0.02, wh.wc, GRILLE, FX.TRIM));
    }
  }
  return parts;
}

// Bocal vitré lofté (voitures fermées)
function greenhouseShell(S, C) {
  const [rz0, rz1, ry] = S.roof;
  const [gz, gy] = S.rearGlassBase;
  const z0 = S.wsBase;
  const base = (z) => C.yt(z) - 0.02;
  const crest = roundedLine([[z0, base(z0)], [rz0, ry], [rz1, ry], [gz, Math.min(gy, base(gz))]], [0.16, 0.22], LITE ? 3 : 6);
  const roofBow = (z) => (z > rz0 && z < rz1 ? 0.02 * Math.sin(Math.PI * (z - rz0) / (rz1 - rz0)) : 0);
  const bz = S.van ?? rz0 + (rz1 - rz0) * (S.hatch ? 0.52 : 0.58);
  const cPillar = rz1 + (S.hatch ? 0.1 : 0.03);
  const zs = new Set([z0, rz0, rz1, gz]);
  const n = LOD === 2 ? 1 : LITE ? 2 : 5;
  for (let k = 1; k < n; k++) { zs.add(z0 + (rz0 - z0) * k / n); zs.add(rz0 + (rz1 - rz0) * k / n); zs.add(rz1 + (gz - rz1) * k / n); }
  if (!LITE) for (const z of crest.corners) if (z > z0 && z < gz) zs.add(z);
  if (LOD !== 2) { zs.add(bz - 0.045); zs.add(bz + 0.045); zs.add(cPillar); zs.add(cPillar - 0.035); zs.add(z0 + 0.13); }
  const list = [...zs].sort((a, b) => a - b).filter((z, i, a) => i === 0 || z - a[i - 1] > 0.004);
  // demi-section pleine finesse (habillage intérieur de l'utilitaire)
  const fullHalf = (z) => {
    const yb = base(z), yt = Math.max(yb, crest(z) + roofBow(z)), h = yt - yb;
    const gb = C.hw(z) - 0.11, gt = gb - 0.11 * Math.min(1, h / 0.5);
    return [[gb, yb], [gb - 0.04, yb + 0.5 * h], [gt + 0.012, yt - 0.045], [gt - 0.07, yt - 0.002], [0, yt + 0.025 * Math.min(1, h / 0.3)]];
  };
  const rings = list.map((z) => {
    const yb = base(z), yt = Math.max(yb, crest(z) + roofBow(z)), h = yt - yb;
    const gb = C.hw(z) - 0.11, gt = gb - 0.11 * Math.min(1, h / 0.5);
    // ENCADREMENT DES VITRES (15/12/2026) : joint noir au pied de la vitre
    // (lèche-vitre) et cadre noir sous la gouttière — sans eux la vitre
    // collait à la tôle comme une décalcomanie. Points : pied, haut du
    // joint, vitre, haut de la vitre, cadre, gouttière, axe du pavillon.
    const seal = Math.min(0.035, h * 0.12), frame = Math.min(0.022, h * 0.08);
    const half = LOD === 2
      ? [[gb, yb], [gt, yt - 0.02], [gt - 0.06, yt], [0, yt + 0.02]]
      : LITE
        ? [[gb, yb], [gb - 0.004, yb + seal], [gt + 0.004, yt - 0.02 - frame], [gt, yt - 0.02], [gt - 0.06, yt], [0, yt + 0.02]]
        : [[gb, yb], [gb - 0.004, yb + seal], [gb - 0.04, yb + 0.5 * h], [gt + 0.016, yt - 0.045 - frame], [gt + 0.012, yt - 0.045], [gt - 0.07, yt - 0.002], [0, yt + 0.025 * Math.min(1, h / 0.3)]];
    const ring = [];
    for (let k = 0; k < half.length; k++) ring.push(new THREE.Vector3(-half[k][0], half[k][1], z));
    for (let k = half.length - 2; k >= 0; k--) ring.push(new THREE.Vector3(half[k][0], half[k][1], z));
    return ring;
  });
  const nH = LOD === 2 ? 4 : LITE ? 6 : 7, nR = 2 * nH - 1;
  // vitre à habitacle dessiné (voitures sans habitacle modelé, finesses 0 et
  // 1) : la couleur porte le gabarit de l'habitacle (voir makeCarMaterial)
  const e = carEyeOf(S), zc1 = S.rearGlassBase[0] - 0.1;
  const rear = zc1 - (S.wsBase + 0.15) > 1.6 ? zc1 - 0.12 : 50;
  const VIT = (NOINT || (LITE && LOD === 1))
    ? [[2 + S.belt + 0.07, e.z, rear], FX.GLASS + S.roof[2] / 10]
    : [GLASS, FX.GLASS];
  return { geo: gridMesh(rings, (i, j) => {
    const zm = (list[i] + list[i + 1]) / 2, k = j < nH - 1 ? j : nR - 2 - j;
    const last = nH - 2; // segment du dessus
    if (k === last) return zm > rz0 && zm < rz1 ? [0xffffff, FX.PAINT] : VIT;
    if (k === last - 1) return [0xffffff, FX.PAINT]; // arête : montants, gouttières
    const vitre = LOD !== 2 && !(S.van && zm > S.van) && zm <= cPillar;
    // joint du pied et cadre du haut (vitres latérales seulement)
    if (vitre && (k === 0 || k === last - 2)) return [GRILLE, FX.TRIM];
    if (LOD !== 2 && Math.abs(zm - bz) < 0.045) return [GRILLE, FX.TRIM]; // montant B laqué noir
    // coin de rétroviseur (triangle noir au pied du montant A) et joint
    // vertical devant le montant C
    if (vitre && (zm < z0 + 0.13 || zm > cPillar - 0.035)) return [GRILLE, FX.TRIM];
    if (zm > cPillar) return [0xffffff, FX.PAINT]; // montant C
    if (S.van && zm > S.van) return [0xffffff, FX.PAINT]; // utilitaire : panneaux pleins
    return VIT;
  }), bz, crest, roofBow, fullHalf };
}

// --- Gabarits ----------------------------------------------------------------
// L longueur, W largeur, r rayon de roue, wf / wr centres des roues (z),
// nose/hood/belt/deck/tail : hauteurs ; cowl : base du pare-brise (z) ;
// roof : [zAvant, zArrière, hauteur] ; rearGlass : z de la base de la lunette.
const SPECS = {
  // citadine à hayon (la petite voiture de tous les jours)
  citadine: {
    L: 3.95, W: 1.74, r: 0.33, wf: -1.28, wr: 1.22, gc: 0.2, frontRake: 0.28,
    nose: 0.6, hood: 0.79, cowl: -1.0, belt: 0.92, deckZ: 1.8, deck: 0.97, tail: 0.97,
    roof: [0.0, 1.45, 1.48], wsBase: -1.0, rearGlassBase: [1.9, 0.99], hatch: true,
    maxSpeed: 34, accel: 17, grip: 9.5, driftGrip: 1.7, turn: 2.25,
  },
  // berline tricorps
  berline: {
    L: 4.55, W: 1.82, r: 0.35, wf: -1.45, wr: 1.38, gc: 0.2, frontRake: 0.34,
    nose: 0.6, hood: 0.8, cowl: -0.98, belt: 0.95, deckZ: 1.66, deck: 1.0, tail: 0.98,
    roof: [0.08, 1.08, 1.46], wsBase: -0.98, rearGlassBase: [1.64, 0.99],
    maxSpeed: 38, accel: 18, grip: 8.5, driftGrip: 1.45, turn: 2.1,
  },
  // coupé sportif : long capot, pavillon bas, becquet
  coupe: {
    L: 4.4, W: 1.88, r: 0.36, wf: -1.42, wr: 1.33, gc: 0.16, frontRake: 0.42,
    nose: 0.52, hood: 0.72, cowl: -0.62, belt: 0.86, deckZ: 1.76, deck: 0.93, tail: 0.91,
    roof: [0.36, 1.02, 1.34], wsBase: -0.62, rearGlassBase: [1.74, 0.93], spoiler: true, crown: 0.055, fender: 0.03,
    maxSpeed: 46, accel: 23, grip: 9, driftGrip: 1.25, turn: 2.2,
  },
  // SUV compact (le plus vendu en France) : garde au sol haute, bas de caisse
  // et passages de roue en plastique noir (`clad`), barres de toit, hayon
  suv: {
    L: 4.45, W: 1.85, r: 0.38, wf: -1.4, wr: 1.32, gc: 0.26, frontRake: 0.3,
    nose: 0.78, hood: 0.97, cowl: -0.86, belt: 1.08, deckZ: 1.98, deck: 1.11, tail: 1.1,
    roof: [0.06, 1.5, 1.62], wsBase: -0.86, rearGlassBase: [2.02, 1.12], hatch: true,
    clad: true, rails: true, crown: 0.04,
    maxSpeed: 35, accel: 15, grip: 8.2, driftGrip: 1.5, turn: 2.0,
  },
  // fourgonnette d'artisan : grand volume, vitres aux seules portes avant
  // (`van` : panneaux pleins derrière), porte latérale coulissante, arrière
  // presque vertical à deux battants
  utilitaire: {
    L: 4.35, W: 1.84, r: 0.34, wf: -1.42, wr: 1.42, gc: 0.2, frontRake: 0.36,
    nose: 0.74, hood: 1.0, cowl: -1.04, belt: 1.08, deckZ: 2.06, deck: 1.1, tail: 1.08,
    roof: [-0.22, 2.02, 1.88], wsBase: -1.04, rearGlassBase: [2.15, 1.12], hatch: true,
    van: 0.5, doors: [-0.99, 0.48, 1.42], crown: 0.02,
    maxSpeed: 30, accel: 12.5, grip: 8, driftGrip: 1.6, turn: 1.9,
  },
  // sportive à moteur central (15/12/2026, dessin INVENTÉ, aucun modèle de
  // marque) : nez très bas, habitacle avancé, pavillon court, capot moteur
  // long et plat derrière les vitres, poupe haute coupée net, gros becquet
  sport: {
    L: 4.35, W: 1.96, r: 0.36, wf: -1.42, wr: 1.38, gc: 0.13, frontRake: 0.62,
    nose: 0.47, hood: 0.66, cowl: -0.82, belt: 0.8, deckZ: 1.95, deck: 0.9, tail: 0.92,
    roof: [-0.12, 0.62, 1.24], wsBase: -0.82, rearGlassBase: [1.25, 0.9], spoiler: true, crown: 0.03, fender: 0.075,
    maxSpeed: 52, accel: 27, grip: 10, driftGrip: 1.3, turn: 2.3,
  },
  // HYPERSPORTIVE (23/12/2026) : son vrai modèle est un fichier (hyperModele.js) ;
  // ces cotes servent à la conduite, à la vue intérieure et de repli
  hyper: {
    L: 4.6, W: 1.96, r: 0.38, wf: -1.23, wr: 1.44, gc: 0.1, frontRake: 0.62,
    nose: 0.44, hood: 0.6, cowl: -0.82, belt: 0.72, deckZ: 2.05, deck: 0.9, tail: 0.92,
    roof: [-0.12, 0.62, 1.32], wsBase: -0.82, rearGlassBase: [1.25, 0.9], spoiler: true, crown: 0.03, fender: 0.075,
    maxSpeed: 70, accel: 20, progressif: true, taille: 1.08, grip: 11, driftGrip: 1.3, turn: 2.3,
  },
  // décapotable : pare-brise seul, habitacle ouvert
  cabrio: {
    L: 4.15, W: 1.8, r: 0.34, wf: -1.36, wr: 1.3, gc: 0.18, frontRake: 0.36,
    nose: 0.56, hood: 0.77, cowl: -0.72, belt: 0.88, deckZ: 1.74, deck: 0.92, tail: 0.92,
    open: true,
    maxSpeed: 40, accel: 19, grip: 9, driftGrip: 1.4, turn: 2.2,
  },
  // GT (24/12/2026) : coupé grand tourisme, modèle de Polo (gtModele.js) ; cotes de conduite et de repli
  gt: {
    L: 4.6, W: 1.92, r: 0.384, wf: -1.397, wr: 1.402, gc: 0.16, frontRake: 0.42,
    nose: 0.6, hood: 0.88, cowl: -0.82, belt: 0.97, deckZ: 1.95, deck: 1.02, tail: 1.02,
    roof: [-0.16, 1.05, 1.42], wsBase: -0.86, rearGlassBase: [1.8, 1.0], crown: 0.05, fender: 0.03,
    maxSpeed: 70, accel: 14, progressif: true, grip: 10, driftGrip: 1.2, turn: 2.2,
  },
};
// FORMULE 1 (27/12/2026) : modèles de Polo (f1Modele.js) ; cotes de conduite et de repli. Poids plume,
// appui et freins : elle vire et s'arrête comme rien d'autre ici, ~260 km/h en pointe
SPECS.f1 = {
  L: 4.66, W: 1.67, r: 0.32, wf: -1.35, wr: 1.72, gc: 0.06, frontRake: 0.62,
  nose: 0.4, hood: 0.52, cowl: -0.7, belt: 0.6, deckZ: 1.95, deck: 0.62, tail: 0.62,
  roof: [-0.05, 0.5, 1.02], wsBase: -0.7, rearGlassBase: [1.1, 0.64], spoiler: true, crown: 0.03, fender: 0.05,
  maxSpeed: 112, accel: 28, progressif: true, grip: 17, driftGrip: 1.6, turn: 2.45, brake: 34,
};
export const CAR_TYPES = Object.keys(SPECS);
export const carSpec = (type) => SPECS[type] ?? SPECS.berline;

function bodyParts(S, type = "berline") {
  const parts = [];
  const { W, belt, roof } = S;
  const C = shellOf(S); C.type = type;
  const { H, HW } = C;
  const cw = W - 0.2; // rentrée de caisse (bocal plus étroit)
  const bz = S.van ?? (roof ? roof[0] + (roof[1] - roof[0]) * (S.hatch ? 0.52 : 0.58) : 0);
  // joints de portière (bandes sombres dans la peau, pas en version allégée)
  const doors = S.doors ?? (S.open ? [S.cowl + 0.05, 0.75]
    : S.hatch ? [S.cowl + 0.05, bz - 0.02]
    : [S.cowl + 0.05, bz - 0.02, (bz + S.rearGlassBase[0]) / 2 + 0.1]);
  parts.push(...lowerShell(S, C, [], [])); // (portières et malle : tracées par le shader)
  if (S.open) {
    // habitacle ouvert : plancher sombre, deux baquets, tableau de bord, volant
    parts.push(box(cw - 0.1, 0.03, 1.7, 0, belt + 0.075, 0.25, 0x1a1b1f, FX.TRIM)); // (au-dessus du biseau)
    for (const x of [-0.42, 0.42]) {
      parts.push(box(0.52, 0.42, 0.14, x, belt + 0.24, 0.62, 0x2a2224, FX.TRIM, -0.18));
      parts.push(box(0.52, 0.12, 0.5, x, belt + 0.06, 0.4, 0x2a2224, FX.TRIM));
    }
    parts.push(box(cw - 0.1, 0.14, 0.3, 0, belt + 0.1, -0.42, 0x1a1b1f, FX.TRIM));
    const wheel = new THREE.TorusGeometry(0.17, 0.028, 5, 14);
    wheel.rotateX(-0.95); wheel.translate(-0.42, belt + 0.25, -0.24);
    parts.push(finish(wheel, 0x111214, FX.TRIM));
    // cadre du pare-brise (la vitre, transparente, est ajoutée à part par
    // createCarRig : opaque, elle aveuglait le conducteur en vue subjective)
    pillars(parts, S.cowl, belt, S.cowl + 0.34, belt + 0.44, cw / 2, 0xffffff, 0.06);
    parts.push(box(cw, 0.05, 0.06, 0, belt + 0.45, S.cowl + 0.35, 0xffffff, FX.PAINT));
    // arceaux chromés derrière les sièges
    for (const x of [-0.42, 0.42]) parts.push(box(0.05, 0.3, 0.05, x, belt + 0.3, 0.86, RIM, FX.CHROME));
  } else {
    const [rz0, rz1, ry] = roof;
    const [gz, gy] = S.rearGlassBase;
    const gh = greenhouseShell(S, C);
    parts.push(gh.geo);
    if (!LITE && !NOINT) {
      // vus de l'INTÉRIEUR (la peau n'a que des faces extérieures) : montants
      // et ciel de toit, cachés dehors derrière les vitres sombres
      const yAt = (z) => gh.crest(z) + gh.roofBow(z);
      for (const s of [-1, 1]) {
        // (collés à la vitre, juste sous l'arête du pavillon)
        const at = (z, k) => new THREE.Vector3(s * (C.hw(z) - 0.11 - 0.09 * k - 0.06), C.yt(z) - 0.02 + (yAt(z) - C.yt(z) + 0.02) * k - 0.08 * k, z);
        parts.push(beam(at(S.wsBase + 0.06, 0), at(rz0, 1), 0.03, TRIM)); // fin : il passe tout près de l’œil
        parts.push(beam(at(bz, 0), at(bz, 1), 0.06, TRIM));
        parts.push(beam(at(rz1, 1), at(gz - 0.03, 0.15), 0.07, TRIM));
        // longeron de toit : relie les montants entre eux et au ciel de toit
        // (23/12/2026, Polo : « les montants pas reliés au plafond »)
        parts.push(beam(at(rz0, 1).add(new THREE.Vector3(0, 0.02, -0.01)), at(rz1, 1).add(new THREE.Vector3(0, 0.02, 0.01)), 0.075, TRIM));
      }
      { // traverse au-dessus du pare-brise, d'un montant à l'autre
        const x = C.hw(rz0) - 0.26, y = yAt(rz0) - 0.065;
        parts.push(beam(new THREE.Vector3(-x, y, rz0), new THREE.Vector3(x, y, rz0), 0.075, TRIM));
      }
      const liner = new THREE.PlaneGeometry(2 * (C.hw((rz0 + rz1) / 2) - 0.27), rz1 - rz0 + 0.06);
      liner.rotateX(Math.PI / 2); // face vers le bas
      liner.translate(0, ry - 0.04, (rz0 + rz1) / 2);
      parts.push(finish(liner, 0x3a3b3f, FX.TRIM));
      if (S.van) vanCargo(parts, S, gh.fullHalf);
    }
    if (!LITE) {
      // jonc chromé sous les vitres
      for (const s of [-1, 1]) parts.push(box(0.02, 0.022, gz - S.wsBase - 0.25, s * (C.hw((gz + S.wsBase) / 2) - 0.105), C.yt((gz + S.wsBase) / 2) - 0.005, (gz + S.wsBase) / 2, RIM, FX.CHROME));
    }
    if (S.spoiler) {
      parts.push(box(W - 0.4, 0.04, 0.24, 0, C.yt(H - 0.2) + 0.15, H - 0.24, 0xffffff, FX.PAINT));
      for (const s of [-1, 1]) parts.push(box(0.05, 0.14, 0.08, s * (HW - 0.38), C.yt(H - 0.2) + 0.07, H - 0.22, TRIM, FX.TRIM));
    }
    // rétroviseurs : coque peinte en goutte (finesses 0 et 1), miroir sombre
    // tourné vers l'arrière, pied noir qui la relie à la portière (une boîte
    // seule flottait au-dessus de l'aile)
    for (const s of [-1, 1]) {
      const z = S.wsBase + 0.2, x = s * (C.hw(z) + 0.11), y = C.yt(z) + 0.075;
      if (LOD === 2) parts.push(boxYaw(0.15, 0.09, 0.1, x, y, z, s * 0.18, 0xffffff, FX.PAINT));
      else {
        // coque en pavé arrondi (une sphère aplatie faisait une boule sur
        // une tige), un peu plus large vers l'extérieur
        const sh = new RoundedBoxGeometry(0.22, 0.12, 0.085, LITE ? 1 : 2, 0.035);
        sh.translate(s * 0.012, 0, -0.008);
        sh.rotateY(s * 0.18); sh.translate(x, y, z);
        parts.push(finish(sh, 0xffffff, FX.PAINT));
        const gl = new THREE.PlaneGeometry(0.19, 0.095);
        gl.translate(s * 0.012, 0, 0.036);
        gl.rotateY(s * 0.18); gl.translate(x, y, z);
        parts.push(finish(gl, 0x30363d, FX.GLASS));
      }
      parts.push(box(0.15, 0.035, 0.05, s * (C.hw(z) + 0.035), C.yt(z) + 0.035, z + 0.02, TRIM, FX.TRIM));
    }
    // essuie-glaces au repos au pied du pare-brise (vus aussi du volant)
    if (LOD !== 2) {
      const y0 = C.yt(S.wsBase) - 0.02, k = (S.roof[2] - y0) / (S.roof[0] - S.wsBase);
      const on = (x, dz) => new THREE.Vector3(x, y0 + k * dz + 0.016, S.wsBase + dz);
      for (const x0 of [-0.66, -0.04]) parts.push(beam(on(x0, 0.035), on(x0 + 0.56, 0.085), 0.014, 0x16171a));
    }
    if (!LITE && !NOINT) interior(parts, S, cw, gz);
  }
  // poignées (dans le creux du flanc, sous l'épaule)
  if (!LITE) {
    for (const z of doors.slice(0, 2)) for (const s of [-1, 1]) {
      const zz = z + 0.32, yt = C.yt(zz);
      parts.push(box(0.025, 0.028, 0.15, s * (C.hw(zz) - 0.004), yt - 0.24 * (yt - C.yb0(zz)) - 0.02, zz, RIM, FX.CHROME));
    }
    // (16/12/2026) répétiteurs de clignotant orange derrière l'arche avant,
    // trappe à carburant (carré de tôle un ton plus sombre, en léger relief)
    // derrière l'arche arrière droite — les petits détails qu'on attend d'une
    // vraie voiture vue de près
    const [wf, wr] = C.wheels;
    const zr = wf.wc + wf.ra + 0.17, ytr = C.yt(zr), yr = ytr - 0.24 * (ytr - C.yb0(zr)) - 0.045;
    for (const s of [-1, 1]) parts.push(box(0.012, 0.026, 0.07, s * (C.hw(zr) - 0.004), yr, zr, 0xe2781c, FX.TRIM));
    const zt = wr.wc + wr.ra + 0.13;
    if (zt < C.H - 0.35) {
      const ytt = C.yt(zt), yb = C.yb0(zt), yf = Math.max(wr.cy + 0.1, yb + 0.55 * (ytt - yb) - 0.06);
      // seulement son JOUR (un carré de traits sombres collés à la tôle) : un
      // panneau plat posé sur le flanc bombé ressortait en carré d'une autre teinte
      const { half } = shellHalf(C, zt);
      const xAt = (y) => {
        for (let q = 0; q < half.length - 1; q++) {
          const [x0, y0] = half[q], [x1, y1] = half[q + 1];
          if (y >= y0 && y <= y1 && y1 > y0) return x0 + (x1 - x0) * (y - y0) / (y1 - y0);
        }
        return C.hw(zt) - 0.01;
      };
      const g = 0.075, e = 0.004;
      for (const dy of [-g, g]) parts.push(box(0.004, e, 0.15, xAt(yf + dy) + 0.0005, yf + dy, zt, GRILLE, FX.TRIM));
      for (const dz of [-g, g]) parts.push(box(0.004, 0.15, e, xAt(yf) + 0.0005, yf, zt + dz, GRILLE, FX.TRIM));
    }
  }
  if (S.hatch && !S.open) {
    // becquet de pavillon au-dessus de la lunette, avec le 3e feu stop
    const [, rz1, ry] = roof;
    parts.push(box(2 * (C.hw(rz1) - 0.36), 0.035, 0.2, 0, ry - 0.008, rz1 + 0.06, 0xffffff, FX.PAINT, 0.12));
    if (!LITE) parts.push(box(0.36, 0.02, 0.03, 0, ry - 0.008, rz1 + 0.15, 0xd0241a, FX.TAIL));
  }
  if (S.rails && !S.open) {
    // barres de toit (SUV) : deux longerons sur pieds, le long des arêtes du pavillon
    const [rz0, rz1, ry] = roof, zm = (rz0 + rz1) / 2, len = rz1 - rz0 + 0.3;
    for (const s of [-1, 1]) {
      const x = s * (C.hw(zm) - 0.36);
      parts.push(box(0.045, 0.035, len, x, ry + 0.055, zm, 0x2e3034, FX.TRIM));
      if (LOD !== 2) for (const z of [rz0 - 0.08, rz1 + 0.08]) parts.push(box(0.05, 0.07, 0.09, x, ry + 0.02, z, 0x2e3034, FX.TRIM));
    }
  }
  if (!LITE) {
    // catadioptres dans la jupe arrière
    for (const sx of [-1, 1]) parts.push(box(0.12, 0.03, 0.012, sx * HW * 0.55, C.yb0(H) + 0.09, H - 0.004, 0x9a1a12, FX.TAIL));
  }
  // FACES AVANT / ARRIÈRE : les optiques, la calandre et les lèvres sont des
  // bandes de la peau (lowerShell) ; restent les plaques et une barre chromée
  const lipY = C.yb0(0) + FOOT_RV * 0.55;
  // hauteur de la bande des optiques au bout de la voiture (même gabarit que
  // celui des coins : le bloc de la face prolonge celui de l'aile)
  const bandAt = (z) => {
    const r = shellRing(C, z, C.yb0(z)).ring, [b0, b1] = lampBand();
    return [r[b0].y, r[b1].y];
  };
  {
    // bandeau de feux qui traverse la poupe (la face centrale est plate)
    const [y0, y1] = bandAt(H - 0.01);
    parts.push(slab(2 * HW * (1 - TAIL.bx) + 0.08, Math.max(0.04, y1 - y0), 0.004, 0, (y0 + y1) / 2, H + 0.004, 0, [y0, y1, HW * 0.78 + 2 * rangStyle(type)], lampFx(FX.LAMP_T, H)));
  }
  if (!LITE) {
    // sortie d'échappement sous le diffuseur, côté gauche
    const ex = new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10);
    ex.rotateX(Math.PI / 2); ex.translate(-HW * 0.45, C.yb0(H) + 0.02, H - 0.04);
    parts.push(finish(ex, 0x26282b, FX.TRIM));
  }
  // OMBRE SOUS LA CAISSE : un aplat sombre sous le plancher, à l'intérieur
  // de l'empreinte (palier Bas : aucune ombre portée, la voiture flottait ;
  // vue du trottoir, le dessous d'une vraie voiture est noir)
  {
    const g = new THREE.PlaneGeometry(2 * HW - 0.3, 2 * H - 0.55);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.012, 0);
    parts.push(finish(g, 0x09090a, FX.TRIM));
  }
  // FACE AVANT (15/12/2026) : calandre au centre entre les phares, cadre
  // chromé fin, phares qui prolongent ceux des coins, prise d'air basse
  // sous la plaque — la face était un aplat noir sur toute la largeur
  {
    const z0 = -H + 0.0015, yt = C.yt(z0), yb = C.yb0(z0);
    const ys = yt - 0.38 * (yt - yb), fw = HW * (1 - NOSE.bx); // demi-largeur de la face plate
    const gy0 = ys + 0.01, gy1 = yt - 0.045, gw = fw * 0.9; // calandre large, jusqu'aux phares
    // (16/12/2026) panneaux à coins arrondis, motif, cadre et relief dessinés
    // par le shader (carFx 9) : le rectangle noir à cadre clair faisait plaque
    const [gs, is, chrome] = GRILLE_STYLE[type] ?? [0, 1, true];
    const gyc = (gy0 + gy1) / 2, ghh = (gy1 - gy0) / 2 + 0.012;
    if (LOD === 2) parts.push(slab(2 * gw, gy1 - gy0, 0.02, 0, gyc, -H - 0.005, Math.PI, GRILLE, FX.TRIM));
    else parts.push(roundPanel(2 * gw + 0.024, 2 * ghh, 0.05, 0, gyc, -H - 0.006, -1, [gs, chrome ? gw + 0.012 : -(gw + 0.012), gyc], grilleFx(ghh)));
    const iy = lipY + 0.1, iw = fw * 0.86;
    if (LOD === 2) parts.push(slab(2 * iw, 0.15, 0.02, 0, iy, -H - 0.004, Math.PI, GRILLE, FX.TRIM));
    else parts.push(roundPanel(2 * iw, 0.15, 0.06, 0, iy, -H - 0.005, -1, [is, -iw, iy], grilleFx(0.075)));
  }
  for (const z of [-H - 0.012, H + 0.012]) {
    const y = z < 0 ? lipY + 0.08 : lipY + 0.16;
    if (LOD !== 2) parts.push(slab(0.52, 0.12, 0.02, 0, y, z, z < 0 ? Math.PI : 0, 0xf2f2ee, FX.TRIM));
    if (!LITE) for (const s of [-1, 1]) parts.push(box(0.045, 0.114, 0.022, s * 0.235, y, z, 0x2442a6, FX.TRIM)); // bandes bleues
  }
  return parts;
}

// Panneau plat à coins arrondis dans le plan z (normale vers `nz`)
function roundPanel(w, h, r, x, y, z, nz, hex, fx) {
  const a = w / 2, b = h / 2, rr = Math.min(r, a, b), sh = new THREE.Shape();
  sh.moveTo(-a + rr, -b); sh.lineTo(a - rr, -b); sh.quadraticCurveTo(a, -b, a, -b + rr);
  sh.lineTo(a, b - rr); sh.quadraticCurveTo(a, b, a - rr, b); sh.lineTo(-a + rr, b);
  sh.quadraticCurveTo(-a, b, -a, b - rr); sh.lineTo(-a, -b + rr); sh.quadraticCurveTo(-a, -b, -a + rr, -b);
  const g = new THREE.ShapeGeometry(sh, LITE ? 2 : 4);
  if (nz < 0) g.rotateY(Math.PI);
  g.translate(x, y, z);
  return finish(g, hex, fx);
}

// Pièce plaquée sur une face (optique, calandre, plaque) : boîte pleine en
// finesse complète, simple panneau (2 triangles) tourné vers l'extérieur en
// version allégée. yaw : orientation de la normale (0 = +z, π = -z).
function slab(w, h, d, x, y, z, yaw, hex, fx) {
  if (!LITE) return boxYaw(w, h, d, x, y, z, yaw, hex, fx);
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateY(yaw);
  g.translate(x + Math.sin(yaw) * d / 2, y, z + Math.cos(yaw) * d / 2);
  return finish(g, hex, fx);
}
// Boîte tournée autour de la verticale
function boxYaw(w, h, d, x, y, z, yaw, hex, fx) {
  if (LOD === 2 && fx !== FX.HEAD && fx !== FX.TAIL && w * h * d < 0.06) return box(w, h, d, x, y, z, hex, fx);
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateY(yaw);
  g.translate(x, y, z);
  return finish(g, hex, fx);
}
// Poutre de section t entre deux points
function beam(a, b, t, hex) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const g = new THREE.BoxGeometry(t, t, len);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return finish(g, hex, FX.TRIM);
}

// HABITACLE (voiture conduite seulement, invisible derrière les vitres
// sombres) : vu de l'intérieur, la caisse extrudée n'a que des faces
// tournées vers l'extérieur — sans ces panneaux on voyait la route à travers
// les portières. Tableau de bord, compteurs (allumés la nuit, carFx phare),
// volant, sièges, contre-portes, plancher, plage arrière.
function interior(parts, S, cw, gz) {
  const belt = S.belt + 0.07; // dessus réel de la caisse (biseau de 7 cm)
  const IN = 0x26282c, SEAT = 0x33292b;
  const z0 = S.wsBase + 0.15, z1 = gz - 0.1, zc = (z0 + z1) / 2, len = z1 - z0;
  const e = carEyeOf(S);
  // La caisse est un volume plein jusqu'à la ligne de caisse : l'habitacle
  // est posé DESSUS (tapis sombre qui cache le dessus peint), volant à ~45 cm
  // de l'œil, œil sous le pavillon.
  // (largeurs rentrées : le bocal penche vers l'intérieur, les panneaux trop
  // larges perçaient le bas des vitres en un trait noir vu de dehors)
  parts.push(box(cw - 0.14, 0.02, len, 0, belt + 0.012, zc, 0x1b1c1f, FX.TRIM));               // tapis
  // planche de bord : son arête avant reste SOUS le pare-brise (elle le
  // traversait et dessinait une barre noire à sa base, vue de dehors)
  const ws = (z) => belt - 0.03 + (S.roof[2] - belt) * (z - S.wsBase) / (S.roof[0] - S.wsBase);
  const dz0 = S.wsBase + 0.3, dTop = Math.min(belt + 0.13, ws(dz0) - 0.04);
  parts.push(box(cw - 0.2, dTop - belt + 0.03, 0.42, 0, (dTop + belt - 0.03) / 2, dz0 + 0.21, IN, FX.TRIM)); // planche de bord
  // bloc compteurs : fond noir, deux cadrans cerclés de chrome (rétroéclairés
  // la nuit, carFx phare), aiguilles rouges (feux)
  parts.push(box(0.3, 0.09, 0.02, e.x, belt + 0.068, S.wsBase + 0.72, 0x0d0e10, FX.TRIM));
  for (const dx of [-0.072, 0.072]) {
    const dial = new THREE.CircleGeometry(0.05, 14);
    dial.translate(e.x + dx, belt + 0.072, S.wsBase + 0.732);
    parts.push(finish(dial, 0x6f7c88, FX.HEAD));
    const ring = new THREE.TorusGeometry(0.052, 0.005, 3, 14);
    ring.translate(e.x + dx, belt + 0.072, S.wsBase + 0.734);
    parts.push(finish(ring, RIM, FX.CHROME));
    const needle = new THREE.BoxGeometry(0.004, 0.04, 0.002);
    needle.translate(0, 0.018, 0); needle.rotateZ(dx < 0 ? 0.9 : -0.5);
    needle.translate(e.x + dx, belt + 0.072, S.wsBase + 0.737);
    parts.push(finish(needle, 0xd0241a, FX.TAIL));
  }
  parts.push(box(0.4, 0.04, 0.14, e.x, belt + 0.11, S.wsBase + 0.67, IN, FX.TRIM));           // visière des compteurs
  // écran central (éteint : vitre sombre ; bleuté la nuit) et aérateurs
  {
    const z = S.wsBase + 0.66, top = Math.min(dTop + 0.11, ws(z) - 0.03), y0 = dTop - 0.03;
    if (top - y0 > 0.06) {
      parts.push(box(0.27, top - y0, 0.03, 0, (top + y0) / 2, z, 0x111316, FX.TRIM, 0.18));
      parts.push(box(0.24, top - y0 - 0.025, 0.004, 0, (top + y0) / 2, z + 0.017, 0x1d3346, FX.HEAD, 0.18));
    }
    for (const x of [-0.09, 0.09, -(cw / 2 - 0.24), cw / 2 - 0.24]) {
      parts.push(box(0.1, 0.04, 0.012, x, dTop - 0.07, dz0 + 0.42, 0x0b0c0e, FX.TRIM));
      parts.push(box(0.11, 0.006, 0.014, x, dTop - 0.047, dz0 + 0.42, RIM, FX.CHROME));
    }
  }
  // volant : jante, moyeu (coussin) et trois branches, incliné vers le conducteur
  const wheelAt = (g) => { g.rotateX(-0.42); g.translate(e.x, belt + 0.05, S.wsBase + 0.86); return g; };
  parts.push(finish(wheelAt(new THREE.TorusGeometry(0.17, 0.022, 6, 20)), 0x141518, FX.TRIM));
  const hub = new THREE.CylinderGeometry(0.055, 0.06, 0.04, 12);
  hub.rotateX(Math.PI / 2);
  parts.push(finish(wheelAt(hub), 0x1c1d21, FX.TRIM));
  for (const [w, h, x, y] of [[0.11, 0.03, -0.1, 0], [0.11, 0.03, 0.1, 0], [0.03, 0.1, 0, -0.1]]) {
    const sp = new THREE.BoxGeometry(w, h, 0.014); sp.translate(x, y, 0);
    parts.push(finish(wheelAt(sp), 0x141518, FX.TRIM));
  }
  parts.push(finish(wheelAt(new THREE.CircleGeometry(0.018, 8).translate(0, 0, 0.021)), RIM, FX.CHROME)); // logo
  parts.push(box(0.05, 0.05, 0.3, e.x, belt + 0.0, S.wsBase + 0.76, 0x141518, FX.TRIM, -0.42)); // colonne
  parts.push(box(0.22, 0.12, 0.7, 0, belt + 0.06, zc - 0.1, IN, FX.TRIM));                    // console
  // Plafond du bocal à la cote z (pavillon puis lunette en pente) : les
  // dossiers de 62 cm dépassaient du toit de 15 à 25 cm (vus de dehors).
  const [, rz1, ry] = S.roof, [gz2, gy] = S.rearGlassBase;
  const ceil = (z) => (z <= rz1 ? ry : ry + (gy - ry) * Math.min(1, (z - rz1) / (gz2 - rz1)));
  const upTo = (w, top, z, d, tilt = 0) => {
    const y0 = belt - 0.01, y1 = Math.min(top, ceil(z + 0.06) - 0.06);
    if (y1 - y0 > 0.12) parts.push(box(w, y1 - y0, d, 0, (y0 + y1) / 2, z, SEAT, FX.TRIM, tilt));
  };
  for (const x of [e.x, -e.x]) {
    const n = parts.length;
    upTo(0.5, belt + 0.61, e.z + 0.32, 0.12, -0.12);                                            // dossiers
    if (parts.length > n) parts[n].translate(x, 0, 0);
    parts.push(box(0.5, 0.12, 0.5, x, belt + 0.07, e.z + 0.05, SEAT, FX.TRIM));               // assises
  }
  if (len > 1.6) upTo(cw - 0.2, belt + 0.455, z1 - 0.12, 0.14);                              // banquette
  for (const s of [-1, 1]) parts.push(box(0.04, 0.1, len, s * (cw / 2 - 0.1), belt + 0.05, zc, IN, FX.TRIM)); // contre-portes
  if (!S.open) {
    // rétroviseur intérieur, pendu en haut du pare-brise
    const [rz0, , ryy] = S.roof;
    parts.push(box(0.025, 0.06, 0.025, 0.02, ryy - 0.06, rz0 + 0.05, 0x1b1c1f, FX.TRIM));
    parts.push(box(0.21, 0.06, 0.03, 0.02, ryy - 0.115, rz0 + 0.06, 0x1b1c1f, FX.TRIM));
    parts.push(box(0.19, 0.045, 0.004, 0.02, ryy - 0.115, rz0 + 0.077, 0x8a96a2, FX.CHROME));
  }
  parts.push(box(cw - 0.22, 0.03, 0.4, 0, belt + 0.03, gz - 0.25, IN, FX.TRIM));              // plage arrière
}

// UTILITAIRE : les panneaux pleins du bocal n'ont que des faces extérieures —
// vu du siège, on voyait la rue à travers. Cloison de cabine derrière les
// sièges (avec sa petite vitre) et garnissage des flancs jusqu'à elle.
function vanCargo(parts, S, half) {
  const e = carEyeOf(S), zb = e.z + 0.52, IN = 0x34363a;
  const inset = (z) => half(z).map(([x, y]) => [Math.max(0, x - 0.03), y - 0.025]);
  // garnissage des flancs, du montant B à la cloison (faces vers l'intérieur)
  for (const s of [-1, 1]) {
    const zs = [S.van - 0.05, (S.van + zb) / 2, zb];
    const pos = [];
    for (let i = 0; i < zs.length - 1; i++) {
      const a = inset(zs[i]), b = inset(zs[i + 1]);
      for (let k = 0; k < 3; k++) {
        const p = [[a[k], zs[i]], [b[k], zs[i + 1]], [b[k + 1], zs[i + 1]], [a[k + 1], zs[i]]]
          .map(([[x, y], z]) => [s * x, y, z]);
        const tri = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (const t of tri) pos.push(...p[t]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push(finish(g, IN, FX.TRIM));
  }
  // cloison : la section du bocal à zb, du dessus de caisse au pavillon
  const h = inset(zb), sh = new THREE.Shape();
  const belt = S.belt + 0.05;
  sh.moveTo(-h[0][0], belt);
  for (let k = 0; k < h.length; k++) sh.lineTo(-h[k][0], Math.max(belt, h[k][1]));
  for (let k = h.length - 2; k >= 0; k--) sh.lineTo(h[k][0], Math.max(belt, h[k][1]));
  sh.lineTo(h[0][0], belt);
  const yw = (belt + h[2][1]) / 2 + 0.05;
  const wall = new THREE.ShapeGeometry(sh);
  wall.rotateY(Math.PI); // face vers l'avant (le conducteur)
  wall.translate(0, 0, zb);
  parts.push(finish(wall, IN, FX.TRIM));
  // petite vitre de cloison (posée devant, comme un hublot) dans son cadre
  const frame = new THREE.PlaneGeometry(0.7, 0.3);
  frame.rotateY(Math.PI); frame.translate(0, yw, zb - 0.006);
  parts.push(finish(frame, 0x1b1c1f, FX.TRIM));
  const pane = new THREE.PlaneGeometry(0.64, 0.24);
  pane.rotateY(Math.PI); pane.translate(0, yw, zb - 0.012);
  parts.push(finish(pane, GLASS, FX.GLASS));
}

// Œil du conducteur (siège de gauche), dans le repère de la voiture
function carEyeOf(S) {
  return S.open
    ? { x: -0.42, y: S.belt + 0.32, z: S.cowl + 0.95 }
    // (18/12/2026, Polo : « un gros truc violet » dans la sportive) : œil au
    // moins 24 cm au-dessus de la ligne de caisse — sous un pavillon de
    // 1,2 m il tombait au ras de la planche de bord et le capot peint
    // remplissait tout le bas du pare-brise
    : { x: -0.38, y: Math.min(S.roof[2] - 0.17, Math.max(Math.min(S.belt + 0.32, S.roof[2] - 0.24), S.belt + 0.24)), z: S.wsBase + 1.3 };
}
export const carEye = (type) => carEyeOf(carSpec(type));

// JANTES (16/12/2026) : un dessin par modèle — [dessin, teinte, étrier]
const RIM_STYLE = {
  hyper: ['y', 0x55585d, 0xb3261e], gt: ['cinq', 0x8d8a88, 0xb56a2e], f1: ['dix', 0x4a4c50, 0x222428],
  citadine: ['turbine', 0xa9aeb4, 0x3a3c40], berline: ['dix', 0xb7bcc2, 0x3a3c40],
  coupe: ['y', 0xa3a8ae, 0x9a1c18], suv: ['six', 0x666c73, 0x3a3c40],
  utilitaire: ['acier', 0x3a3c40, 0x2a2b2e], sport: ['y', 0x737980, 0xc8261c],
  cabrio: ['cinq', 0xa9aeb4, 0x3a3c40],
};
// Voile de jante (forme plane à trous, rayon R) selon le dessin
function rimShape(kind, R, seg) {
  // contours tracés à la main en segments (un arc complet à 2 subdivisions
  // tombait en losange) : cercle à 24 côtés, arcs des trous au pas de ~0,2 rad
  const TAU = Math.PI * 2, sh = new THREE.Shape();
  for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * TAU;
    if (k) sh.lineTo(Math.cos(a) * R, Math.sin(a) * R); else sh.moveTo(R, 0);
  }
  const arc = (h, r, a0, a1, first) => {
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 0.2));
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (first && !i) h.moveTo(x, y); else h.lineTo(x, y);
    }
  };
  // trou en secteur : entre les rayons r0 et r1, de l'angle a0 à a1 ; tw =
  // vrillage (l'angle avance avec le rayon : aubes de turbine)
  const sector = (a0, a1, r0, r1, tw = 0) => {
    const h = new THREE.Path();
    arc(h, r1, a0 + tw, a1 + tw, true);
    arc(h, r0, a1, a0, false);
    h.closePath();
    sh.holes.push(h);
  };
  if (kind === 'cinq') for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; sector(a + 0.24, a + TAU / 5 - 0.24, R * 0.36, R * 0.86); }
  else if (kind === 'six') for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; sector(a + 0.3, a + TAU / 6 - 0.3, R * 0.4, R * 0.84); }
  else if (kind === 'dix') for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; sector(a + 0.09, a + TAU / 10 - 0.09, R * 0.38, R * 0.88); }
  else if (kind === 'y') for (let k = 0; k < 5; k++) {
    // branches en Y : grand jour entre deux Y, petite fente dans la fourche
    const a = (k / 5) * TAU, w = TAU / 5;
    sector(a + 0.2, a + w * 0.5 - 0.11, R * 0.34, R * 0.88);
    sector(a + w * 0.5 + 0.11, a + w - 0.2, R * 0.34, R * 0.88);
    sector(a + w * 0.5 - 0.035, a + w * 0.5 + 0.035, R * 0.62, R * 0.88);
  }
  else if (kind === 'turbine') for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; sector(a + 0.07, a + TAU / 12 - 0.1, R * 0.44, R * 0.86, 0.22); }
  else if (kind === 'acier') for (let k = 0; k < 8; k++) {
    // jante tôle : petites ouïes rondes
    const a = (k / 8) * TAU, h = new THREE.Path(), cx = Math.cos(a) * R * 0.66, cy = Math.sin(a) * R * 0.66;
    for (let i = 0; i <= 8; i++) {
      const t = -(i / 8) * TAU, x = cx + Math.cos(t) * R * 0.09, y = cy + Math.sin(t) * R * 0.09;
      if (i) h.lineTo(x, y); else h.moveTo(x, y);
    }
    sh.holes.push(h);
  }
  return { sh, seg };
}

// Roue centrée à l'origine (axe x) : pneu + jante + moyeu
function wheelParts(type) {
  const r = carSpec(type).r;
  const [kind, RIMC, CAL] = RIM_STYLE[type] || RIM_STYLE.citadine;
  const face = (g, dx) => { g.rotateY(Math.PI / 2); g.translate(dx, 0, 0); return g; };
  if (LITE) {
    const tyre = new THREE.CylinderGeometry(r, r, 0.24, LOD === 2 ? 6 : 16, 1, LOD !== 2);
    tyre.rotateZ(Math.PI / 2);
    if (LOD === 2) return [finish(tyre, 0x202125, FX.PNEU)];
    // face extérieure (+x ; les roues de gauche sont tournées d'un demi-tour) :
    // flanc du pneu, cuvette sombre, puis la jante du modèle découpée dans un
    // disque (forme à trous)
    const ring = face(new THREE.RingGeometry(r * 0.64, r, 16, 1), 0.12);
    const dish = face(new THREE.CircleGeometry(r * 0.64, 16), 0.09);
    const { sh } = rimShape(kind, r * 0.62, 3);
    const spokes = face(new THREE.ShapeGeometry(sh, 2), 0.124);
    const hub = face(new THREE.CircleGeometry(r * 0.12, 8), 0.128);
    return [finish(tyre, 0x202125, FX.PNEU), finish(ring, 0x2a2b2f, FX.PNEU), finish(dish, 0x232529, FX.TRIM),
      finish(spokes, RIMC, FX.CHROME), finish(hub, 0x6c7178, FX.CHROME)];
  }
  // pneu : profil tourné (flancs bombés, épaulement arrondi) ; la bande de
  // roulement à part, plus noire que les flancs (gomme mate / flanc satiné)
  const w = 0.24, hw = w / 2;
  const side = [[r * 0.64, hw - 0.004], [r * 0.8, hw + 0.004], [r * 0.93, hw - 0.004], [r * 0.985, hw - 0.025], [r, hw - 0.055]];
  const lathe = (pts, n) => {
    const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n);
    g.rotateZ(-Math.PI / 2); // axe y → axe x
    return g;
  };
  // (ordre des points = sens des faces : l'ancien pneu tourné était à
  // l'envers — on en voyait l'intérieur, noir, à travers le flanc absent)
  const flancs = [lathe([...side].reverse(), 22), lathe(side.map(([a, b]) => [a, -b]), 22)];
  const tread = lathe([[r, -hw + 0.055], [r, hw - 0.055]], 22);
  // jante : fût sombre en retrait, frein (disque + étrier) visible entre les
  // branches, voile EXTRUDÉ (les branches ont une épaisseur : on voit leurs
  // flancs en biais), rebord, moyeu à 5 écrous
  const barrel = new THREE.CylinderGeometry(r * 0.64, r * 0.6, 0.2, 18, 1, true);
  barrel.rotateZ(Math.PI / 2);
  const back = face(new THREE.CircleGeometry(r * 0.6, 14), -0.06);
  const disc = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.024, 18);
  disc.rotateZ(Math.PI / 2); disc.translate(hw - 0.085, 0, 0);
  const caliper = new THREE.BoxGeometry(0.05, r * 0.26, r * 0.42);
  caliper.translate(hw - 0.06, r * 0.36, -r * 0.2);
  const { sh } = rimShape(kind, r * 0.62, 4);
  const voile = new THREE.ExtrudeGeometry(sh, { depth: 0.026, bevelEnabled: false, curveSegments: 2 }); // (2 : arcs à 4 points, le rebord cache le contour)
  voile.rotateY(Math.PI / 2); voile.translate(hw - 0.044, 0, 0);
  const lip = new THREE.TorusGeometry(r * 0.63, 0.011, 4, 22);
  lip.rotateY(Math.PI / 2); lip.translate(hw - 0.016, 0, 0);
  const hr = kind === 'acier' ? 0.3 : 0.15; // jante tôle : gros cache-moyeu
  const hub = new THREE.CylinderGeometry(r * hr, r * (hr + 0.02), 0.035, 14);
  hub.rotateZ(Math.PI / 2); hub.translate(hw - 0.0, 0, 0);
  // flancs gris anthracite (un pneu n'est pas un trou noir), rebord usiné clair
  const parts = [finish(flancs[0], 0x2a2b2f, FX.PNEU), finish(flancs[1], 0x2a2b2f, FX.PNEU), finish(tread, 0x1c1d20, FX.PNEU),
    finish(barrel, 0x1b1c1f, FX.TRIM), finish(back, 0x141517, FX.TRIM), finish(disc, 0x4e5054, FX.CHROME),
    finish(caliper, CAL, FX.TRIM), finish(voile, RIMC, FX.CHROME), finish(lip, kind === 'acier' ? RIMC : 0xb4b8bd, FX.CHROME),
    finish(hub, kind === 'acier' ? 0x8a8f96 : RIMC, FX.CHROME)];
  for (let k = 0; k < (kind === 'acier' ? 0 : 5); k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    const n = new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6);
    n.rotateZ(Math.PI / 2); n.translate(hw + 0.004, Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
    parts.push(finish(n, 0x9ea3a9, FX.CHROME));
  }
  return parts;
}
export function wheelSlots(type) {
  const S = carSpec(type);
  const x = S.W / 2 - 0.135;
  return [[-x, S.r, S.wf], [x, S.r, S.wf], [-x, S.r, S.wr], [x, S.r, S.wr]];
}

// Gabarits du dessin de la caisse, un par style (mètres, repère de la voiture) : A portières [avant, montant B, bord arrière (0 = deux portes),
// bas], B roues [avant, arrière, rayon du passage, hauteur d'axe], C [demi-longueur, demi-largeur, bas du bouclier, genre d'arrière : 0 malle,
// 1 hayon, 2 battants], D optiques [bas avant, haut avant, bas arrière, haut arrière], E [pied du pare-brise, pied de la lunette]
let gabarits = null;
function gabaritsCaisse() {
  if (gabarits) return gabarits;
  const V = () => STYLES.map(() => new THREE.Vector4()), G = { A: V(), B: V(), C: V(), D: V(), E: V() }, lod = LOD, lite = LITE; LOD = 0; LITE = false;
  STYLES.forEach((type, i) => {
    if (!i) return; const S = SPECS[type], C = shellOf(S), w = C.wheels, [b0, b1] = lampBand(); C.type = type;
    const bz = S.van ?? (S.roof ? S.roof[0] + (S.roof[1] - S.roof[0]) * (S.hatch ? 0.52 : 0.58) : 0), av = S.cowl + 0.05, deux = S.open || type === 'coupe' || type === 'sport';
    G.A[i].set(av, S.doors ? S.doors[1] : S.open ? 0.75 : deux ? bz + 0.14 : bz - 0.02, S.doors ? S.doors[2] : deux ? 0 : w[1].wc + 0.02, C.yb0(0) + 0.1);
    G.B[i].set(w[0].wc, w[1].wc, w[0].ra, w[0].cy); G.C[i].set(C.H, C.HW, C.yb0(C.H), S.van ? 2 : S.hatch ? 1 : 0);
    const a = shellRing(C, -C.H + 0.05, C.yb0(-C.H + 0.05)).ring, b = shellRing(C, C.H - 0.05, C.yb0(C.H - 0.05)).ring; G.D[i].set(a[b0].y, a[b1].y, b[b0].y, b[b1].y);
    G.E[i].set(S.cowl, S.open ? S.cowl + 1.75 : S.rearGlassBase[0], S.van ? 0.4 : S.clad ? 0.8 : 1, S.clad ? 0.085 : 0);
  });
  LOD = lod; LITE = lite; return (gabarits = G);
}

const cache = new Map();
// Géométrie complète (caisse + 4 roues) pour les InstancedMesh
// lod 1 : allégée (~700 triangles, la caisse garde sa silhouette) ;
// lod 2 : lointaine (~200 triangles : caisse, bocal, feux, pneus)
// ROUES QUI TOURNENT (16/12/2026) : `roll` = variante pour le trafic qui
// roule — chaque sommet porte `carWheel` (centre de sa roue, et 1 arrière /
// 2 avant ; caisse : pivot à hauteur d'essieu et 0). Le vertex shader
// (`CAR_ROLL`, makeCarMaterial({ roll: true })) fait tourner les roues,
// braque les roues avant et penche la caisse d'après l'attribut d'instance
// `carRoll` [rotation, braquage, tangage, roulis] posé par traffic.js.
export function carGeometry(type, lod = 1, roll = false) {
  const key = `${type}|${lod}${roll ? '|r' : ''}`;
  if (cache.has(key)) return cache.get(key);
  const S = carSpec(type);
  // finesse 0 ici = voitures garées de près : complète, sans habitacle
  LOD = lod; LITE = lod > 0; NOINT = lod === 0;
  const parts = bodyParts(S, type);
  const tag = (g, x, y, z, k) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([x, y, z, k], i * 4);
    g.setAttribute('carWheel', new THREE.BufferAttribute(a, 4));
    return g;
  };
  if (roll) for (const g of parts) tag(g, 0, S.r, 0, 0);
  for (const [x, y, z] of wheelSlots(type)) {
    for (const w of wheelParts(type)) {
      const g = w.clone();
      if (x < 0) g.rotateY(Math.PI); // jante vers l'extérieur
      parts.push(g.translate(x, y, z));
      if (roll) tag(g, x, y, z, z === S.wf ? 2 : 1);
    }
  }
  LOD = 0; LITE = false; NOINT = false;
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}
// Caisse seule et roue seule (voiture conduite : roues qui tournent)
export function carBodyGeometry(type) {
  const key = `${type}|body`;
  if (!cache.has(key)) cache.set(key, mergeGeometries(bodyParts(carSpec(type), type)));
  return cache.get(key);
}
export function carWheelGeometry(type) {
  const key = `${type}|wheel`;
  if (!cache.has(key)) cache.set(key, mergeGeometries(wheelParts(type)));
  return cache.get(key);
}

// Matériau commun : teinte d'instance sur la seule carrosserie, phares et
// feux lumineux, reflets par pièce (Élevé). `brake` : feux stop pilotables.
// lights : 'global' (trafic : phares la nuit), 'off' (voitures garées :
// éteintes), 'own' (voiture en pièces : allumée par driveFx quand on roule)
const matCache = new Map();
// `vitres` (voiture conduite, 31/12/2026) : 1 = tout sauf les vitres, 2 = les vitres seules, transparentes : on voit qui est au volant
export function makeCarMaterial({ own = false, lights = own ? 'own' : 'global', roll = false, vitres = 0, de = null } = {}) {
  const high = detail.high;
  const key = `${high}|${lights}|${roll}`;
  if (!own && matCache.has(key)) return matCache.get(key);
  const m = high
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, envMapIntensity: 0.9 })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  const uBrake = de?.userData.uBrake ?? { value: 0 };
  if (vitres === 2) { m.transparent = true; m.depthWrite = false; }
  const uLights = de?.userData.uLights ?? (lights === 'global' ? carLights : { value: 0 });
  m.userData.uBrake = uBrake;
  m.userData.uLights = uLights;
  if (high) m.defines = { CAR_PBR: '' };
  if (roll) m.defines = { ...(m.defines ?? {}), CAR_ROLL: '' };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCarLights = uLights;
    sh.uniforms.uCarBrake = uBrake;
    sh.uniforms.uCarNight = carLights;
    sh.uniforms.uCarVarnish = carVarnish;
    { const G = gabaritsCaisse(); for (const k in G) sh.uniforms[`uCar${k}`] = { value: G[k] }; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float carFx;\nvarying float vCarFx;\nvarying float vCarY;\nvarying vec3 vCarP;\nvarying vec3 vCarV;\nvarying vec3 vCarN;\nvarying vec3 vCarT;\nvarying float vCarDirt;\nfloat carH1( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }')
      .replace('#include <common>', `#include <common>
        #ifdef CAR_ROLL
          attribute vec4 carWheel;
          attribute vec4 carRoll; // rotation des roues, braquage, tangage, roulis
          mat3 carRollM() {
            if ( carWheel.w < 0.5 ) {
              float cp = cos( carRoll.z ), sp = sin( carRoll.z ), cr = cos( carRoll.w ), sr = sin( carRoll.w );
              return mat3( cr, sr, 0.0, -sr, cr, 0.0, 0.0, 0.0, 1.0 ) * mat3( 1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp );
            }
            float ca = cos( -carRoll.x ), sa = sin( -carRoll.x );
            mat3 rx = mat3( 1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca );
            if ( carWheel.w > 1.5 ) {
              float cs = cos( carRoll.y ), ss = sin( carRoll.y );
              return mat3( cs, 0.0, -ss, 0.0, 1.0, 0.0, ss, 0.0, cs ) * rx;
            }
            return rx;
          }
        #endif`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vCarN = objectNormal;
        #ifdef CAR_ROLL
          mat3 cRM = carRollM();
          objectNormal = cRM * objectNormal;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef CAR_ROLL
          transformed = carWheel.xyz + cRM * ( position - carWheel.xyz );
        #endif
        vCarFx = carFx;
        vCarY = transformed.y;
        vCarP = position;`)
      // direction du regard (œil → point) dans le repère de la voiture : sert
      // à voir l'habitacle dessiné derrière les vitres
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat3 cM = mat3( modelViewMatrix );
          #ifdef USE_INSTANCING
            cM = cM * mat3( instanceMatrix );
          #endif
          vCarV = transpose( cM ) * mvPosition.xyz;
          // SALISSURE propre à chaque voiture (tirée de sa teinte d'instance,
          // fixe même quand elle roule) : beaucoup de propres, quelques sales
          vCarT = vec3( 1.0 );
          #ifdef USE_INSTANCING_COLOR
            vCarT = instanceColor.xyz;
            float dh = carH1( dot( instanceColor, vec3( 4127.1, 3311.7, 2274.7 ) ) );
            vCarDirt = 0.12 + 0.88 * dh * dh;
          #else
            vCarDirt = 0.3;
          #endif
        }`)
      .replace('#include <color_vertex>', `
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          vColor = vec3( 1.0 );
        #endif
        #ifdef USE_COLOR
          vColor *= color;
        #endif
        #ifdef USE_INSTANCING_COLOR
          // seule la CARROSSERIE (carFx = 1) prend la teinte de l'instance
          vColor = mix( vColor, vColor * instanceColor.xyz, 1.0 - step( 0.5, abs( carFx - 1.0 ) ) );
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vCarFx;
        varying float vCarY;
        varying vec3 vCarP;
        varying vec3 vCarV;
        varying vec3 vCarN;
        varying vec3 vCarT;
        varying float vCarDirt;
        uniform vec4 uCarA[ 8 ], uCarB[ 8 ], uCarC[ 8 ], uCarD[ 8 ], uCarE[ 8 ];
        float cPt = 0.0, cMat = 0.0, cRel = 0.0; // part de tôle, plastique brut, relief (m)
        // trait de demi-largeur w à la distance d, qui pâlit quand il tient sous le pixel
        float cTr( float d, float w, float px ) { return ( 1.0 - smoothstep( w, w + px, abs( d ) ) ) * min( 1.0, 2.6 * w / px ); }
        float cIn( float sd, float px ) { return 1.0 - smoothstep( -0.6 * px, 0.6 * px, sd ); }
        float cRB( vec2 q, vec2 e, float r ) { vec2 d = abs( q ) - e + r; return length( max( d, 0.0 ) ) + min( max( d.x, d.y ), 0.0 ) - r; }
        float cSeg( vec2 p, vec2 a, vec2 b ) { vec2 u = p - a, v = b - a; return length( u - v * clamp( dot( u, v ) / dot( v, v ), 0.0, 1.0 ) ); }
        uniform float uCarLights;
        float carH1( float p ) { p = fract( p * 0.1031 ); p *= p + 33.33; p *= p + p; return fract( p ); }
        float carN1( float x ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( carH1( i ), carH1( i + 1.0 ), f ); }
        float carN2( vec2 q ) {
          vec2 i = floor( q ), f = fract( q ); f = f * f * ( 3.0 - 2.0 * f );
          float a = carH1( i.x + i.y * 57.0 ), b = carH1( i.x + 1.0 + i.y * 57.0 );
          float c = carH1( i.x + ( i.y + 1.0 ) * 57.0 ), d = carH1( i.x + 1.0 + ( i.y + 1.0 ) * 57.0 );
          return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y );
        }
        uniform float uCarBrake;
        uniform float uCarNight;
        uniform float uCarVarnish;
        // entrée d'un rayon dans une boîte (1e4 = manqué)
        float carBox( vec3 o, vec3 d, vec3 b0, vec3 b1 ) {
          vec3 inv = 1.0 / ( sign( d ) * max( abs( d ), vec3( 1e-5 ) ) );
          vec3 t0 = ( b0 - o ) * inv, t1 = ( b1 - o ) * inv;
          vec3 tn = min( t0, t1 ), tf = max( t0, t1 );
          float a = max( max( tn.x, tn.y ), tn.z ), b = min( min( tf.x, tf.y ), tf.z );
          return b > max( a, 0.0 ) ? max( a, 0.0 ) : 1e4;
        }
        // une boîte de plus dans la scène : garde la plus proche
        void carHit( inout float tb, inout vec3 cb, float t, vec3 c ) { if ( t < tb ) { tb = t; cb = c; } }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        cPt = 1.0 - step( 0.5, abs( vCarFx - 1.0 ) );
        int cK = cPt > 0.5 ? int( ( vCarFx - 1.0 ) * 20.0 + 0.5 ) : 0;
        if ( cK > 0 ) {
          vec4 A = uCarA[ cK ], B = uCarB[ cK ], C = uCarC[ cK ], D = uCarD[ cK ], E = uCarE[ cK ];
          float ax = abs( vCarP.x ), y = vCarP.y, z = vCarP.z, px = length( fwidth( vCarP ) ) + 1e-5, ln = 0.0, cl = 0.0;
          vec3 N = normalize( vCarN );
          float side = smoothstep( 0.45, 0.62, abs( N.x ) );
          float dV = distance( vec2( z, y ), vec2( B.x, B.w ) ), dR = distance( vec2( z, y ), vec2( B.y, B.w ) );
          // PORTIÈRES : bord avant, montant B, bord arrière qui contourne le passage de roue, bas de porte
          float zf = A.x + 0.07 * smoothstep( 0.62, 0.3, y ), zb = A.y + 0.03 * ( y - 0.6 ), fin = A.z > 0.0 ? A.z : zb;
          float haut = smoothstep( A.w - 0.004, A.w + 0.004, y );
          float ar = A.z > 0.0 ? max( z - A.z - 0.05 * ( y - 0.7 ), B.z + 0.075 - dR ) : z - zb;
          float w = 0.0032;
          ln = max( cTr( z - zf, w, px ), cTr( z - zb, w, px ) ) * haut;
          if ( A.z > 0.0 ) ln = max( ln, cTr( ar, w, px ) * step( zb, z ) * haut );
          ln = max( ln, cTr( y - A.w, w, px ) * step( zf, z ) * step( ar, 0.0 ) );
          if ( C.w > 1.5 ) ln = max( ln, 0.8 * cTr( y - ( D.x + 0.02 ), 0.005, px ) * step( A.z - 0.1, z ) * step( z, C.x - 0.3 ) ); // rail de la porte coulissante
          ln *= side; side = smoothstep( 0.1, 0.25, abs( N.x ) );
          // raccords des boucliers avec les ailes
          ln = max( ln, cTr( cSeg( vec2( z, y ), vec2( - C.x + 0.17, D.x ), vec2( B.x - B.z * 0.93, B.w + B.z * 0.4 ) ), w, px ) * side );
          ln = max( ln, cTr( cSeg( vec2( z, y ), vec2( C.x - 0.2, D.z - 0.02 ), vec2( B.y + B.z * 0.96, B.w + B.z * 0.32 ) ), w, px ) * side );
          cl = cTr( z - zf - 0.007, 0.003, px ) * haut * side;
          // CAPOT, MALLE / HAYON / BATTANTS
          float t = clamp( ( z + C.x ) / ( E.x + C.x ), 0.0, 1.0 );
          if ( z < E.x + 0.02 && N.y > 0.35 ) ln = max( ln, cTr( cRB( vec2( ax, z + C.x - 0.15 - 1.5 ), vec2( C.y * mix( 0.68, 0.8, t ), 1.5 ), 0.12 ), w, px ) );
          if ( z > C.x - 0.32 && side < 0.9 ) {
            float yp = C.z + ( C.w > 1.5 ? 0.12 : 0.27 );
            float sd = cRB( vec2( ax, y - yp - 0.6 ), vec2( C.y * ( C.w > 1.5 ? 0.86 : 0.7 ), 0.6 ), 0.07 );
            ln = max( ln, cTr( sd, 0.004, px ) );
            if ( C.w > 1.5 ) ln = max( ln, cTr( ax, 0.004, px ) * step( yp, y ) );
          } else if ( C.w < 0.5 && z > E.y - 0.05 && N.y > 0.35 ) ln = max( ln, max( cTr( ax - C.y * 0.7, w, px ), cTr( z - E.y - 0.06, w, px ) * step( ax, C.y * 0.7 ) ) );
          // BAS DE BOUCLIER en plastique brut : une seule courbe, plus haute au milieu
          float bout = C.x - abs( z );
          if ( bout < 0.3 || E.w > 0.0 ) {
            float k = 1.0 - smoothstep( C.y * 0.5, C.y * 0.78, ax ), yl = C.z + E.w + ( z < 0.0 ? 0.03 + 0.06 * k : 0.045 + 0.09 * k );
            cMat = max( cMat, cIn( y - yl, px ) * ( E.w > 0.0 ? 1.0 : 1.0 - smoothstep( 0.2, 0.26, bout ) ) );
          }
          // ouïes du bouclier avant, sous les phares : une forme nette, penchée vers la roue
          if ( z < 0.0 && bout < 0.3 && C.w < 1.5 ) {
            float s = ax + bout, yo = y - ( C.z + 0.17 ) - 0.28 * ( s - C.y * 0.86 );
            float sd = cRB( vec2( s - C.y * 0.86, yo ), vec2( 0.115, 0.048 ), 0.03 ), o = cIn( sd, px );
            float lam = mix( 0.5 + 0.5 * step( 0.5, fract( yo * 48.0 ) ), 0.72, smoothstep( 0.004, 0.012, px ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.03 ) * lam, o ); cMat = max( cMat, o );
            cl = max( cl, cTr( sd - 0.005, 0.004, px ) );
          }
          // PLIS DE TÔLE : creux au bas des portières, qui remonte vers l'arrière, et arête sous les vitres
          float fen = smoothstep( B.x + B.z, B.x + B.z + 0.3, z ) * ( 1.0 - smoothstep( B.y - B.z - 0.3, B.y - B.z, z ) );
          float yk = A.w + 0.13 + 0.12 * smoothstep( B.x, B.y, z ), dy = y - yk;
          cRel += side * E.z * ( - 0.016 * fen * ( dy > 0.0 ? exp( - dy * 9.0 ) : exp( dy * min( 60.0, 0.35 / px ) ) ) );
          // brut : grain mat
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.028, 0.029, 0.031 ), cMat * step( 0.001, cMat ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.06, ln );
          diffuseColor.rgb += ( vec3( 0.1 ) + diffuseColor.rgb * 0.35 ) * cl * ( 1.0 - ln ) * 0.6;
          cPt = 1.0 - max( cMat, ln * 0.85 );
        }
        {
          // OCCLUSION AMBIANTE du bas de caisse (carrosserie et garnitures,
          // hauteur dans le repère de la voiture) : la tôle fonce vers le
          // sol, la voiture se pose sur la chaussée au lieu de flotter
          float cAo = 1.0 - step( 1.5, vCarFx );
          diffuseColor.rgb *= mix( 1.0, mix( 0.56, 1.0, smoothstep( 0.05, 0.62, vCarY ) ), cAo );
        }
        // POUSSIÈRE ET SALETÉ (16/12/2026) : voile de poussière en bas de
        // caisse, en traînées horizontales (projections de la chaussée), plus
        // ou moins marqué selon la voiture ; la tôle salie perd son vernis
        float cDirt = 0.0;
        {
          float cP = max( cPt, cMat * 0.3 ) + 0.6 * ( 1.0 - step( 0.5, abs( vCarFx - 0.0 ) ) );
          if ( cP > 0.0 ) {
            float low = smoothstep( 0.74, 0.16, vCarY );
            float n = carN2( vec2( vCarP.z * 1.6 + vCarP.x * 0.4, vCarY * 11.0 ) ) * 0.6
              + carN2( vec2( vCarP.z * 5.0 - vCarP.x, vCarY * 30.0 ) ) * 0.4;
            cDirt = clamp( low * vCarDirt * ( 0.35 + 0.95 * n ), 0.0, 1.0 ) * min( cP, 1.0 );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.21, 0.19, 0.16 ), cDirt * 0.72 );
          }
        }
        // BLOCS OPTIQUES (carFx 6 phare, 7 feu) : gabarit dans la couleur de
        // sommet (bas, haut, abscisse du projecteur), H dans la fraction de carFx
        float cLH = 1.0 - step( 0.5, abs( vCarFx - 6.0 ) );
        float cLT = 1.0 - step( 0.5, abs( vCarFx - 7.0 ) );
        vec3 cLampE = vec3( 0.0 );
        if ( cLH + cLT > 0.5 ) {
          float lH = fract( vCarFx ) * 10.0;
          float y0 = vColor.r, y1 = vColor.g, st = floor( vColor.b * 0.5 ), sc = vColor.b - 2.0 * st, hors = 0.0, joint = 0.0;
          float hgt = max( y1 - y0, 0.02 );
          float dep = cLH > 0.5 ? vCarP.z + lH : lH - vCarP.z;
          float s = abs( vCarP.x ) + max( dep, 0.0 );
          float aa = 0.6 * ( fwidth( s ) + fwidth( vCarP.y ) ) + 1e-4;
          if ( cLH > 0.5 ) {
            // PHARE : boîtier sombre sous glace ; contour, projecteurs et signature de jour propres à chaque modèle
            float yc = y0 + hgt * 0.5, hb = hgt * 0.5, a = s - sc, v = vCarP.y - yc; // a : le long du bloc (+ vers l'aile), v : hauteur
            vec2 ce = vec2( -0.02, 0.0 ), e = vec2( 0.25, hb * 0.86 ); float pente = 0.14, R = min( 0.05, hgt * 0.3 ), nb = 2.0, pas = 2.9, dec = 0.0;
            if ( st < 1.5 ) { e = vec2( 0.2, hb * 0.92 ); ce.x = 0.02; pente = 0.22; R = min( 0.066, hgt * 0.36 ); nb = 1.0; }            // citadine : gros œil rond
            else if ( st < 2.5 ) { e = vec2( 0.26, hb * 0.6 ); ce.y = hb * 0.26; pente = 0.08; R = hb * 0.36; nb = 3.0; pas = 2.5; }   // berline : effilé, trois modules
            else if ( st < 3.5 ) { e = vec2( 0.24, hb * 0.66 ); ce.y = hb * 0.1; pente = 0.24; R = hb * 0.44; nb = 1.0; }                          // coupé : regard incliné
            else if ( st < 4.5 ) { e = vec2( 0.2, hb * 0.5 ); ce = vec2( 0.03, -hb * 0.34 ); pente = 0.05; R = hb * 0.38; }              // SUV : deux étages
            else if ( st < 5.5 ) { e = vec2( 0.17, hb * 0.98 ); ce.x = 0.05; pente = 0.03; R = min( 0.075, hgt * 0.4 ); nb = 1.0; }       // utilitaire : grand bloc simple
            else if ( st < 6.5 ) { e = vec2( 0.26, hb * 0.46 ); ce.y = hb * 0.2; pente = 0.3; R = hb * 0.32; nb = 3.0; pas = 2.4; }     // sportive : une fente
            vec2 q = vec2( a, v - pente * a ) - ce; float sd = cRB( q, e, min( e.y * 0.8, 0.035 ) );
            vec3 col = vec3( 0.02, 0.022, 0.026 ) + 0.03 * smoothstep( -e.y, e.y, q.y ); float lens = 0.0, drl = 0.0;
            for ( int i = 0; i < 3; i++ ) if ( float( i ) < nb ) {
              float d = length( q - vec2( e.x * ( st > 2.5 && st < 3.5 ? -0.12 : nb < 1.5 ? 0.12 : 0.42 ) - float( i ) * R * pas, st > 0.5 && st < 1.5 ? -0.1 * e.y : 0.0 ) );
              float bowl = 1.0 - smoothstep( R * 1.2 - aa, R * 1.2 + aa, d ), ln = 1.0 - smoothstep( R * 0.6 - aa, R * 0.6 + aa, d );
              col = mix( col, vec3( 0.16, 0.175, 0.19 ) + 0.34 * smoothstep( R * 0.5, R * 1.2, d ), bowl );
              col = mix( col, vec3( 0.03 ), 1.0 - smoothstep( 0.005 - aa, 0.005 + aa, abs( d - R * 0.66 ) ) );
              col = mix( col, vec3( 0.24, 0.27, 0.31 ) + 0.5 * smoothstep( R * 0.5, 0.0, length( q - vec2( e.x * ( st > 2.5 && st < 3.5 ? -0.12 : nb < 1.5 ? 0.12 : 0.42 ) - float( i ) * R * pas - R * 0.18, R * 0.22 ) ) ), ln ); lens = max( lens, ln );
              if ( st < 1.5 ) drl = max( drl, cTr( d - R * 1.32, 0.007, 1.6 * aa ) * step( -R * 0.4, q.y ) ); // demi-cercle de jour
            }
            if ( st > 1.5 && st < 2.5 ) drl = max( cTr( q.y + e.y * 0.78, 0.006, 1.6 * aa ), cTr( q.x - e.x * 0.9, 0.007, 1.6 * aa ) );
            else if ( st > 2.5 && st < 3.5 ) for ( int i = 0; i < 3; i++ ) drl = max( drl, cTr( q.x - 0.3 * q.y - e.x * 0.72 + float( i ) * 0.035, 0.0055, 1.6 * aa ) );
            else if ( st > 5.5 ) drl = cTr( q.y - e.y * 0.72, 0.006, 1.6 * aa );
            if ( st > 4.5 && st < 5.5 ) { float or = smoothstep( e.x * 0.58, e.x * 0.6, q.x ); col = mix( col, vec3( 0.62, 0.2, 0.03 ), or ); lens *= 1.0 - or; }
            float dans = cIn( sd, 2.0 * aa );
            if ( st > 3.5 && st < 4.5 ) { // le trait de jour, à part, tout en haut
              float s2 = cRB( vec2( a, v - pente * a - hb * 0.62 ), vec2( 0.27, hb * 0.17 ), hb * 0.15 ), d2 = cIn( s2, 2.0 * aa );
              col = mix( col, vec3( 0.05 ), d2 ); drl = cIn( s2 + 0.006, 2.0 * aa ); dans = max( dans, d2 ); sd = min( sd, s2 );
            }
            if ( st < 0.5 ) dans = 1.0;
            col = mix( col, vec3( 0.86, 0.88, 0.9 ), drl ); diffuseColor.rgb = col; hors = 1.0 - dans; joint = cTr( sd - 0.003, 0.0035, 2.0 * aa );
            cLampE = vec3( 1.0, 0.97, 0.9 ) * ( lens * uCarLights * 2.6 + drl * uCarLights * 2.2 ) * dans;
          } else {
            if ( st > 0.5 ) { int m = int( st + 0.5 ); y0 = uCarD[ m ].z; y1 = uCarD[ m ].w; hgt = y1 - y0; } // (même hauteur sur l'aile et sur le hayon : les lames se suivent)
            // FEU : glace rouge, lames à LED, recul ; contour propre à chaque modèle, la tôle du hayon reprend le reste de la bande
            float yc = y0 + hgt * 0.5, hb = hgt * 0.5, v = vCarP.y - yc, u = s / max( sc / 0.78, 0.1 ), sd = -1.0; vec2 q = vec2( s - sc, v ); // u : 1 = demi-largeur
            vec3 col = vec3( 0.2, 0.014, 0.012 ) * ( 0.8 + 0.2 * step( 0.5, fract( s * 18.0 ) ) ); float bar = 0.0, rev = 0.0, large = sc / 0.78;
            if ( st < 0.5 || st > 5.5 ) { // sportive, cabriolet : bandeau fin d'une aile à l'autre
              sd = abs( v - hb * 0.15 ) - hb * 0.52; bar = max( cTr( v - hb * 0.45, 0.007, 1.6 * aa ), 0.85 * cTr( v + hb * 0.15, 0.005, 1.6 * aa ) );
            } else if ( st < 1.5 ) { // citadine : deux blocs ronds sur l'aile, anneau de LED
              vec2 c = vec2( s - large * 1.0, v ); sd = cRB( c, vec2( large * 0.34, hb * 0.9 ), hb * 0.5 ); bar = cTr( sd + 0.022, 0.0065, 1.6 * aa ); rev = cIn( cRB( c + vec2( large * 0.16, hb * 0.3 ), vec2( 0.04, hb * 0.2 ), 0.012 ), 2.0 * aa );
            } else if ( st < 2.5 ) { // berline : lames effilées reliées par un jonc
              vec2 c = vec2( s - large * 1.0, v - hb * 0.18 ); sd = cRB( c, vec2( large * 0.46, hb * 0.6 ), hb * 0.3 ); bar = max( cTr( c.y - hb * 0.3, 0.0065, 1.6 * aa ), cTr( c.y + hb * 0.22, 0.005, 1.6 * aa ) ); rev = cIn( cRB( c + vec2( large * 0.33, hb * 0.02 ), vec2( 0.035, hb * 0.14 ), 0.01 ), 2.0 * aa );
              sd = min( sd, abs( v - hb * 0.18 ) - 0.007 );
            } else if ( st < 3.5 ) { // coupé : deux feux ronds de chaque côté
              float d1 = length( vec2( s - large * 0.56, v ) ), d2 = length( vec2( s - large * 0.88, v ) ), R = hb * 0.82, d = min( d1, d2 ); sd = d - R; bar = max( cTr( d - R * 0.72, 0.007, 1.6 * aa ), cIn( d - R * 0.28, 2.0 * aa ) * step( d2, d1 ) ); rev = cIn( d1 - R * 0.28, 2.0 * aa );
            } else if ( st < 4.5 ) { // SUV : trait de lumière sur toute la largeur, blocs en L sur les ailes
              float b = abs( v - hb * 0.62 ) - hb * 0.24, l = cRB( vec2( s - large * 1.06, v + hb * 0.04 ), vec2( large * 0.27, hb * 0.88 ), 0.02 ); sd = min( b, l ); bar = max( cTr( v - hb * 0.62, 0.008, 1.6 * aa ), cTr( s - large * 0.9, 0.007, 1.6 * aa ) * step( v, hb * 0.62 ) ); rev = cIn( cRB( vec2( s - large * 1.02, v + hb * 0.45 ), vec2( 0.05, hb * 0.16 ), 0.01 ), 2.0 * aa );
            } else { // utilitaire : colonne au bord des battants, trois étages
              vec2 c = vec2( s - large * 1.08, v ); sd = cRB( c, vec2( large * 0.2, hb * 0.98 ), 0.02 ); float e = v / hb; col = mix( col, vec3( 0.6, 0.2, 0.03 ), smoothstep( 0.3, 0.32, e ) ); rev = ( 1.0 - smoothstep( -0.36, -0.34, e ) ); bar = 0.35 * step( abs( e + 0.02 ), 0.32 );
            }
            col = mix( col, vec3( 0.8, 0.07, 0.05 ), bar ); col = mix( col, vec3( 0.56, 0.56, 0.58 ), rev ); diffuseColor.rgb = col;
            float dans = cIn( sd, 2.0 * aa ); hors = 1.0 - dans; joint = cTr( sd - 0.003, 0.0035, 2.0 * aa );
            cLampE = vec3( 1.0, 0.06, 0.04 ) * ( bar * ( 0.1 + uCarLights * 1.8 + uCarBrake * 2.0 ) + ( 1.0 - rev ) * uCarBrake * 0.9 ) * dans;
          }
          // hors du bloc : la tôle de la voiture, avec le jour autour de la glace
          vec3 peau = mix( vCarT, vCarT * 0.08, joint );
          diffuseColor.rgb = mix( diffuseColor.rgb, peau, hors ); cPt = hors * ( 1.0 - joint * 0.8 ); cLH *= 1.0 - hors; cLT *= 1.0 - hors;
        }
        // CALANDRE / PRISES D'AIR (carFx 9) : motif en mètres dans le repère
        // de la voiture, relief simulé (arête haute claire = le ciel, fond
        // noir), cadre arrondi chromé ou laqué, antibrouillards, et le motif se
        // fond en teinte moyenne quand ses mailles tiennent sous le pixel
        float cGr = 1.0 - step( 0.5, abs( floor( vCarFx + 0.001 ) - 9.0 ) );
        float cGrS = 0.0; // part brillante (reflet)
        if ( cGr > 0.5 ) {
          float st = vColor.r, gw = vColor.g, yc = vColor.b, hh = fract( vCarFx + 0.001 );
          bool fog = st > 9.5; if ( fog ) st -= 10.0;
          vec2 q = vec2( vCarP.x, vCarP.y - yc );
          float px = max( fwidth( q.x ), fwidth( q.y ) ) + 1e-5;
          float top = 0.0, hole = 0.0, per = 0.03;
          if ( st < 0.5 ) { // lames horizontales
            per = 0.03; float f = fract( q.y / per );
            hole = smoothstep( 0.52, 0.6, f ) * ( 1.0 - smoothstep( 0.94, 1.0, f ) );
            top = smoothstep( 0.32, 0.5, f ) * ( 1.0 - smoothstep( 0.5, 0.56, f ) );
          } else if ( st < 1.5 ) { // nid d'abeille
            per = 0.024; vec2 r = vec2( 1.0, 1.732 ) * per, h = r * 0.5;
            vec2 a = mod( q, r ) - h, b = mod( q - h, r ) - h;
            vec2 gv = dot( a, a ) < dot( b, b ) ? a : b;
            vec2 ag = abs( gv ); float d = max( dot( ag, normalize( vec2( 1.0, 1.732 ) ) ), ag.x );
            hole = 1.0 - smoothstep( per * 0.36, per * 0.42, d );
            top = ( 1.0 - hole ) * smoothstep( -0.002, 0.004, gv.y ) * 0.8;
          } else if ( st < 2.5 ) { // barrettes verticales
            per = 0.045; float f = fract( q.x / per );
            hole = smoothstep( 0.22, 0.3, f ) * ( 1.0 - smoothstep( 0.9, 0.98, f ) );
            top = smoothstep( 0.04, 0.12, f ) * ( 1.0 - smoothstep( 0.12, 0.22, f ) );
          } else { // maille en losanges
            per = 0.03; vec2 m = vec2( q.x + q.y, q.x - q.y ) / per;
            vec2 f = abs( fract( m ) - 0.5 );
            hole = smoothstep( 0.12, 0.2, min( f.x, f.y ) );
            top = ( 1.0 - hole ) * step( 0.0, fract( m.x ) - 0.5 ) * 0.7;
          }
          // de loin : la moyenne du motif
          float far = smoothstep( per * 0.18, per * 0.42, px );
          hole = mix( hole, 0.62, far ); top = mix( top, 0.12, far );
          vec3 col = mix( vec3( 0.075, 0.078, 0.085 ), vec3( 0.012 ), hole );
          col += vec3( 0.16, 0.17, 0.18 ) * top;
          cGrS = top * 0.5;
          // fond plus sombre près du cadre (profondeur) et cadre arrondi
          if ( abs( gw ) < 5.0 ) {
            vec2 e = vec2( abs( gw ), hh );
            vec2 dq = abs( q ) - e + 0.045; float sd = length( max( dq, 0.0 ) ) + min( max( dq.x, dq.y ), 0.0 ) - 0.045;
            col *= mix( 1.0, 0.55, smoothstep( -0.035, 0.0, sd ) );
            float fr = smoothstep( -0.016 - px, -0.016 + px, sd );
            vec3 frC = gw > 0.0 ? vec3( 0.55, 0.57, 0.6 ) + 0.25 * smoothstep( 0.0, hh, q.y ) : vec3( 0.03 ) + 0.06 * smoothstep( 0.0, hh, q.y );
            col = mix( col, frC, fr ); cGrS = mix( cGrS, gw > 0.0 ? 1.0 : 0.6, fr );
          }
          // antibrouillards ronds aux bouts de la prise d'air
          if ( fog ) {
            float fx = abs( abs( q.x ) - ( abs( gw ) - 0.075 ) ), d = length( vec2( fx, q.y ) );
            float ring = 1.0 - smoothstep( 0.04 - px, 0.04 + px, d );
            float lens = 1.0 - smoothstep( 0.03 - px, 0.03 + px, d );
            col = mix( col, vec3( 0.45, 0.47, 0.5 ), ring );
            col = mix( col, vec3( 0.2, 0.21, 0.22 ) + 0.25 * smoothstep( 0.03, -0.03, q.y - 0.01 ), lens );
            cGrS = max( cGrS, ring );
            cLampE += vec3( 1.0, 0.95, 0.85 ) * lens * max( 0.0, uCarLights - 0.4 ) * 1.6;
          }
          diffuseColor.rgb = col;
        }
        // HABITACLE DERRIÈRE LES VITRES (16/12/2026) : voitures sans habitacle
        // modelé (garées, trafic) — la vitre porte le gabarit (r = 2 + dessus
        // de caisse, g = z de l'œil du conducteur, b = z de la banquette,
        // fraction de carFx = pavillon / 10) ; le rayon du regard est lancé
        // dans une scène de boîtes : sièges, appuie-têtes, banquette, planche
        // de bord, volant, tapis, ciel de toit, et la rue de l'autre côté.
        vec3 cIntE = vec3( 0.0 );
        if ( vColor.r > 1.5 && abs( vCarFx - 4.0 ) < 0.5 ) {
          vec3 O = vCarP, D = normalize( vCarV );
          float bt = vColor.r - 2.0, ez = vColor.g, rz = vColor.b, ry = fract( vCarFx ) * 10.0 - 0.03;
          vec3 SEAT = vec3( 0.045, 0.034, 0.034 ), HEAD = vec3( 0.06, 0.05, 0.05 ), DASH = vec3( 0.018 );
          float tb = 1e4; vec3 cb = vec3( 0.0 );
          for ( int i = 0; i < 2; i++ ) {
            float x = i == 0 ? -0.38 : 0.38;
            carHit( tb, cb, carBox( O, D, vec3( x - 0.25, bt, ez + 0.26 ), vec3( x + 0.25, min( bt + 0.47, ry - 0.08 ), ez + 0.38 ) ), SEAT );
            carHit( tb, cb, carBox( O, D, vec3( x - 0.13, bt + 0.47, ez + 0.28 ), vec3( x + 0.13, min( bt + 0.66, ry - 0.05 ), ez + 0.37 ) ), HEAD );
            carHit( tb, cb, carBox( O, D, vec3( x - 0.25, bt, ez - 0.2 ), vec3( x + 0.25, bt + 0.13, ez + 0.3 ) ), SEAT * 1.2 );
          }
          if ( rz < 40.0 ) {
            carHit( tb, cb, carBox( O, D, vec3( -0.62, bt, rz - 0.07 ), vec3( 0.62, min( bt + 0.44, ry - 0.08 ), rz + 0.07 ) ), SEAT );
            for ( int i = 0; i < 2; i++ ) {
              float x = i == 0 ? -0.42 : 0.42;
              carHit( tb, cb, carBox( O, D, vec3( x - 0.12, bt + 0.44, rz - 0.06 ), vec3( x + 0.12, min( bt + 0.6, ry - 0.05 ), rz + 0.04 ) ), HEAD );
            }
          }
          carHit( tb, cb, carBox( O, D, vec3( -0.66, bt - 0.05, ez - 1.05 ), vec3( 0.66, bt + 0.13, ez - 0.58 ) ), DASH );
          // volant (anneau dans le plan z = ez − 0,44)
          if ( abs( D.z ) > 1e-4 ) {
            float tw = ( ez - 0.44 - O.z ) / D.z;
            vec2 q = ( O + D * tw ).xy - vec2( -0.38, bt + 0.05 );
            float rr = length( q );
            if ( tw > 0.0 && ( abs( rr - 0.165 ) < 0.022 || rr < 0.05 ) ) carHit( tb, cb, tw, vec3( 0.012 ) );
          }
          // tapis et ciel de toit
          if ( D.y < -1e-4 ) carHit( tb, cb, ( bt - O.y ) / D.y, vec3( 0.014 ) );
          if ( D.y > 1e-4 ) carHit( tb, cb, ( ry - O.y ) / D.y, vec3( 0.075, 0.072, 0.07 ) );
          // rien dans la voiture : on voit la rue à travers l'autre vitre
          vec3 rue = vec3( 0.22 );
          #ifdef USE_FOG
            rue = fogColor * 0.27;
          #endif
          vec3 ci = tb < 3.0 ? cb : rue;
          // ombre de l'habitacle : plus sombre vers le bas, éteint la nuit
          float lum = mix( 1.0, 0.12, uCarNight ) * ( tb < 3.0 ? mix( 0.55, 1.0, smoothstep( bt, ry, O.y + D.y * tb ) ) : 1.0 );
          cIntE = ci * lum * 1.6;
          diffuseColor.rgb = vec3( 0.012, 0.014, 0.017 );
        }`)
      // plis de tôle et creux : relief en mètres (cRel) → normale, d'après les dérivées à l'écran ; effacé de loin
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if ( cPt > 0.5 ) {
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
          float dt = dot( sx, r1 ), pas = length( fwidth( vViewPosition ) );
          vec3 g = sign( dt ) * ( dFdx( cRel ) * r1 + dFdy( cRel ) * r2 );
          if ( abs( dt ) > 1e-12 ) normal = normalize( mix( normal, normalize( abs( dt ) * normal - g ), 1.0 - smoothstep( 0.008, 0.025, pas ) ) );
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float cHead = 1.0 - step( 0.5, abs( vCarFx - 2.0 ) );
          float cTail = 1.0 - step( 0.5, abs( vCarFx - 3.0 ) );
          totalEmissiveRadiance += diffuseColor.rgb * ( cHead * uCarLights * 2.4
            + cTail * ( uCarLights * 1.3 + uCarBrake * 2.6 ) ) + cLampE
            // habitacle vu à travers la glace : effacé en incidence rasante
            + cIntE * ( 0.25 + 0.75 * clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ) );
        }
        #ifndef CAR_PBR
        {
          // REFLET DU CIEL sur les vitres (hors Élevé, qui a son envMap) : les
          // vitres n'étaient que des trous noirs. Plus clair sur les faces
          // tournées vers le ciel (pare-brise, lunette) et en incidence rasante,
          // éteint la nuit (uCarNight = feux de la ville, 0,15 de jour → 1).
          float cGlassR = 1.0 - step( 0.5, abs( vCarFx - 4.0 ) ) + 0.8 * ( cLH + cLT );
          if ( cGlassR > 0.0 ) {
            vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
            float sky = clamp( dot( normal, upV ), 0.0, 1.0 );
            float fres = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
            fres *= fres;
            float day = clamp( ( 1.0 - uCarNight ) / 0.85, 0.0, 1.0 );
            vec3 refl = mix( vec3( 0.42, 0.47, 0.52 ), vec3( 0.5, 0.62, 0.78 ), sky );
            totalEmissiveRadiance += refl * ( 0.03 + 0.11 * sky + 0.24 * fres ) * day;
          }
          // VERNIS de la carrosserie et chromes (hors Élevé) : le Lambert
          // rendait des voitures en plastique mat. Reflet du ciel (couleur de
          // la brume : suit la météo et la nuit) dans le rayon réfléchi, coupé
          // net à l'horizon — la ligne claire / sombre qui court sur les flancs
          // bombés —, fort en incidence rasante (Fresnel).
          float cPaintR = cPt;
          float cChromeR = 1.0 - step( 0.5, abs( vCarFx - 5.0 ) ) + cGrS; // + arêtes et cadre de la calandre
          float cGlassS = 1.0 - step( 0.5, abs( vCarFx - 4.0 ) ) + cLH + cLT; // glaces des optiques aussi
          if ( cPaintR + cChromeR + cGlassS > 0.0 ) {
            vec3 eyeV = normalize( vViewPosition );
            vec3 upW = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
            vec3 refV = reflect( -eyeV, normal );
            float elev = dot( refV, upW );
            float f5 = 1.0 - clamp( dot( normal, eyeV ), 0.0, 1.0 );
            f5 = f5 * f5 * f5 * f5 * f5;
            #ifdef USE_FOG
              vec3 skyC = fogColor;
            #else
              vec3 skyC = vec3( 0.55, 0.62, 0.72 );
            #endif
            // horizon clair, zénith plus profond
            vec3 skyR = mix( skyC * 1.1, skyC * 0.55 + vec3( 0.0, 0.03, 0.09 ) * ( 1.0 - uCarNight ), clamp( elev * 1.4, 0.0, 1.0 ) );
            // (transition douce : nette, elle suivait les triangles en dents de
            // scie le long de l’arête de caractère)
            float above = smoothstep( -0.09, 0.11, elev );
            // REFLET DE LA RUE (16/12/2026) : entre l'horizon et le ciel, une
            // ligne de toits (hauteur selon l'azimut du rayon réfléchi, en
            // repère MONDE) et des façades sombres à fenêtres claires — les
            // flancs et les vitres renvoient la rue au lieu d'un dégradé vide.
            vec3 rW = normalize( ( vec4( refV, 0.0 ) * viewMatrix ).xyz );
            float az = atan( rW.z, rW.x ) * 3.18; // ~10 unités par tour
            float sk = 0.13 + 0.11 * carN1( az * 0.9 );
            float fac = ( 1.0 - smoothstep( sk - 0.05, sk + 0.05, elev ) ) * above;
            vec2 wq = vec2( az * 2.6, elev * 22.0 );
            vec2 wf = abs( fract( wq ) - 0.5 );
            float win = step( wf.x, 0.22 ) * step( wf.y, 0.28 );
            // moyenné quand une fenêtre tient sous le pixel (pas de moiré)
            // (et effacé sur les galbes : le motif s'y froissait en plis)
            win = mix( win, 0.35, clamp( ( fwidth( wq.x ) + fwidth( wq.y ) ) * 5.0 - 0.25, 0.0, 1.0 ) );
            vec3 facC = skyC * mix( vec3( 0.37, 0.34, 0.31 ), vec3( 0.5, 0.54, 0.6 ), win );
            vec3 envC = mix( skyR, facC, fac );
            // les teintes sombres montrent plus le reflet (vernis noir, bleu nuit)
            float lumP = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
            float k = cPaintR * ( 0.06 + 0.62 * f5 ) * mix( 1.7, 0.75, clamp( lumP * 2.2, 0.0, 1.0 ) ) * ( 1.0 - cDirt * 0.85 )
              + cChromeR * ( 0.12 + 0.45 * f5 ) + cGlassS * fac * 0.08;
            totalEmissiveRadiance += envC * k * above * uCarVarnish;
            // sous l'horizon : la chaussée se reflète, le bas des flancs fonce
            diffuseColor.rgb *= 1.0 - ( cPaintR + cChromeR ) * ( 0.1 + 0.3 * f5 ) * ( 1.0 - above ) * uCarVarnish;
            // éclat du soleil (petit, net) sur la tôle, les chromes et les vitres
            #if NUM_DIR_LIGHTS > 0
              float glint = max( dot( refV, directionalLights[ 0 ].direction ), 0.0 );
              glint = glint * glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint; glint *= glint; // ^64
              totalEmissiveRadiance += directionalLights[ 0 ].color * glint * ( 0.35 * cPaintR + 0.6 * ( cChromeR + cGlassS ) ) * uCarVarnish;
              // reflet large du vernis (demi-vecteur) : la tôle « brille »
              // autour de l'éclat, comme un vernis et pas un plastique
              float sp = max( dot( normal, normalize( directionalLights[ 0 ].direction + eyeV ) ), 0.0 );
              sp = sp * sp; sp *= sp; sp *= sp; sp *= sp; sp *= sp; // ^32
              totalEmissiveRadiance += directionalLights[ 0 ].color * sp * ( 0.16 * cPaintR + 0.2 * cGlassS ) * uCarVarnish;
            #endif
          }
        }
        #endif`);
    if (vitres) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif ( abs( vCarFx - 4.0 ) ${vitres === 1 ? '<' : '>='} 0.5 ) discard;`)
      .replace('#include <opaque_fragment>', vitres === 1 ? '#include <opaque_fragment>' : '#include <opaque_fragment>\n{ float fV = 1.0 - abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) ); gl_FragColor.a = clamp( 0.3 + 0.7 * fV * fV * fV, 0.0, 0.95 ); }');
    if (high) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          {
            float cPaint = cPt;
            float cGlass = 1.0 - step( 0.5, abs( vCarFx - 4.0 ) );
            float cChrome = 1.0 - step( 0.5, abs( vCarFx - 5.0 ) );
            roughnessFactor = mix( roughnessFactor, 0.26, cPaint );
            roughnessFactor = mix( roughnessFactor, 0.05, cGlass );
            roughnessFactor = mix( roughnessFactor, 0.22, cChrome );
            roughnessFactor = mix( roughnessFactor, 0.08, cLH + cLT ); // glace des optiques
            roughnessFactor = mix( roughnessFactor, 0.85, cDirt ); // tôle salie : mate
          }`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          {
            metalnessFactor = mix( metalnessFactor, 0.42, cPt );
            metalnessFactor = mix( metalnessFactor, 0.95, 1.0 - step( 0.5, abs( vCarFx - 5.0 ) ) );
          }`);
    }
  };
  m.customProgramCacheKey = () => `carfx18${high ? 'H' : 'L'}${vitres || ''}`;
  if (!own) matCache.set(key, m);
  return m;
}

// Voiture « en pièces » pour la voiture CONDUITE (et les décapotables, les
// voitures des joueurs distants) : caisse sur un pivot de suspension (roulis,
// tangage), 4 roues sur des pivots (les avant braquent), feux stop.
// Un InstancedMesh d'UNE instance porte la teinte comme les autres voitures.
export function createCarRig(type, paint) {
  const S = carSpec(type);
  const mat = makeCarMaterial({ own: true, vitres: S.open ? 0 : 1 });
  mat.defines = { ...(mat.defines ?? {}), NO_SNOW: '' }; // on roule : la neige ne tient pas (ni sur les sièges)
  const group = new THREE.Group();
  const sway = new THREE.Group(); // suspension
  group.add(sway);
  const body = new THREE.InstancedMesh(carBodyGeometry(type), mat, 1);
  body.setMatrixAt(0, new THREE.Matrix4());
  body.setColorAt(0, new THREE.Color(paint));
  body.castShadow = true;
  body.receiveShadow = true;
  body.frustumCulled = false;
  sway.add(body);
  if (!S.open) { // les vitres à part, par-dessus : on voit l'habitacle et le conducteur (conducteur.js)
    const vm = makeCarMaterial({ own: true, vitres: 2, de: mat }); vm.defines = { ...(vm.defines ?? {}), NO_SNOW: '' };
    const V = new THREE.InstancedMesh(body.geometry, vm, 1); V.setMatrixAt(0, new THREE.Matrix4()); V.setColorAt(0, new THREE.Color(paint)); V.frustumCulled = false; V.renderOrder = 2; V.name = 'vitres'; body.add(V);
  }
  const wheelGeo = carWheelGeometry(type);
  const wheels = wheelSlots(type).map(([x, y, z], i) => {
    const pivot = new THREE.Group(); // braquage (y)
    pivot.position.set(x, y, z);
    const spin = new THREE.Mesh(wheelGeo, mat); // rotation (x)
    spin.castShadow = true;
    if (x < 0) spin.rotation.y = Math.PI; // jante toujours vers l'extérieur
    const roll = new THREE.Group();
    roll.add(spin);
    pivot.add(roll);
    group.add(pivot);
    return { pivot, roll, front: i < 2 };
  });
  if (S.open) {
    // pare-brise de la décapotable : vraie vitre (on regarde au travers)
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(S.W - 0.26, 0.46),
      new THREE.MeshBasicMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    glass.position.set(0, S.belt + 0.07 + 0.22, S.cowl + 0.17);
    glass.rotation.x = Math.atan2(0.34, 0.44); // penché vers l'arrière comme son cadre
    sway.add(glass);
  }
  let paint0 = paint;
  const rig = {
    type, spec: S, group, sway, body, wheels, material: mat,
    get paint() { return paint0; }, // relu par controls.netState : les autres voient la même teinte
    setPaint(hex) { paint0 = hex; body.setColorAt(0, new THREE.Color(hex)); body.instanceColor.needsUpdate = true; },
    setBrake(k) { mat.userData.uBrake.value = k; },
    setLights(k) { mat.userData.uLights.value = k; },
  };
  return type === 'hyper' ? habiller(rig) : type === 'gt' ? habillerGt(rig) : type === 'f1' ? habillerF1(rig) : rig;
}

// UNE voiture en pièces partagée pour la voiture qu'on conduit (berlines
// du trafic, voitures garées de parked.js) : recréée seulement si le modèle
// change, sinon repeinte. Les décapotables ont chacune la leur.
let shared = null;
export function takeSharedRig(scene, type, paint) {
  if (shared?.type !== type) {
    if (shared) scene.remove(shared.group);
    shared = createCarRig(type, paint);
  } else shared.setPaint(paint);
  scene.add(shared.group);
  return shared;
}

// Aide de conduite : au tactile, joystick = volant seulement + pédales
export const DRIVE_HELP = (window.matchMedia?.('(pointer: coarse)').matches)
  ? 'Joystick = volant, GAZ / FREIN à droite (frein maintenu à l’arrêt = marche arrière), DRIFT = frein à main, CAM = vue, 📻 = radio.'
  : 'ZQSD pour conduire, ESPACE = frein à main (drift), H = caméra, K = klaxon, B = radio.';
