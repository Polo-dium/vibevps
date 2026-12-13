import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

export const FX = { TRIM: 0, PAINT: 1, HEAD: 2, TAIL: 3, GLASS: 4, CHROME: 5 };
export const carLights = { value: 0.15 }; // 0,15 de jour (feux de jour) → 1 la nuit

const TYRE = 0x15161a, RIM = 0xc3c8ce, GLASS = 0x1b2530, TRIM = 0x24272c, GRILLE = 0x111316;

function finish(geo, hex, fx) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  g.clearGroups();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  const c = new THREE.Color(hex), col = new Float32Array(n * 3), f = new Float32Array(n);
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

// --- Gabarits ----------------------------------------------------------------
// L longueur, W largeur, r rayon de roue, wf / wr centres des roues (z),
// nose/hood/belt/deck/tail : hauteurs ; cowl : base du pare-brise (z) ;
// roof : [zAvant, zArrière, hauteur] ; rearGlass : z de la base de la lunette.
const SPECS = {
  // citadine à hayon (la petite voiture de tous les jours)
  citadine: {
    L: 3.95, W: 1.74, r: 0.31, wf: -1.28, wr: 1.22, gc: 0.2, frontRake: 0.28,
    nose: 0.66, hood: 0.86, cowl: -0.82, belt: 0.95, deckZ: 1.72, deck: 0.98, tail: 0.98,
    roof: [0.18, 1.42, 1.53], wsBase: -0.82, rearGlassBase: [1.88, 1.0], hatch: true,
    maxSpeed: 34, accel: 17, grip: 9.5, driftGrip: 1.7, turn: 2.25,
  },
  // berline tricorps
  berline: {
    L: 4.55, W: 1.82, r: 0.33, wf: -1.45, wr: 1.38, gc: 0.2, frontRake: 0.34,
    nose: 0.68, hood: 0.88, cowl: -0.72, belt: 0.98, deckZ: 1.55, deck: 1.0, tail: 1.0,
    roof: [0.3, 1.0, 1.52], wsBase: -0.72, rearGlassBase: [1.55, 1.0],
    maxSpeed: 38, accel: 18, grip: 8.5, driftGrip: 1.45, turn: 2.1,
  },
  // coupé sportif : long capot, pavillon bas, becquet
  coupe: {
    L: 4.4, W: 1.88, r: 0.34, wf: -1.42, wr: 1.33, gc: 0.16, frontRake: 0.42,
    nose: 0.56, hood: 0.78, cowl: -0.42, belt: 0.88, deckZ: 1.6, deck: 0.94, tail: 0.92,
    roof: [0.55, 0.98, 1.38], wsBase: -0.42, rearGlassBase: [1.62, 0.94], spoiler: true,
    maxSpeed: 46, accel: 23, grip: 9, driftGrip: 1.25, turn: 2.2,
  },
  // décapotable : pare-brise seul, habitacle ouvert
  cabrio: {
    L: 4.15, W: 1.8, r: 0.32, wf: -1.36, wr: 1.3, gc: 0.18, frontRake: 0.36,
    nose: 0.62, hood: 0.84, cowl: -0.55, belt: 0.92, deckZ: 1.7, deck: 0.94, tail: 0.94,
    open: true,
    maxSpeed: 40, accel: 19, grip: 9, driftGrip: 1.4, turn: 2.2,
  },
};
export const CAR_TYPES = Object.keys(SPECS);
export const carSpec = (type) => SPECS[type] ?? SPECS.berline;

function bodyParts(S) {
  const parts = [];
  const { L, W, r, belt, roof } = S;
  const h = L / 2;
  // caisse
  parts.push(profile(lowerShape(S), W, 0xffffff, FX.PAINT, 0.07));
  // bas de caisse et passages de roue soulignés (plastique sombre)
  parts.push(box(0.04, 0.1, (S.wr - S.wf) - 2 * (r + 0.1), W / 2 - 0.005, S.gc + 0.06, (S.wf + S.wr) / 2, TRIM, FX.TRIM));
  parts.push(box(0.04, 0.1, (S.wr - S.wf) - 2 * (r + 0.1), -W / 2 + 0.005, S.gc + 0.06, (S.wf + S.wr) / 2, TRIM, FX.TRIM));

  const cw = W - 0.2; // rentrée de caisse (bocal plus étroit)
  // (le biseau de la caisse la grandit de 7 cm : faces avant / arrière à ±(h + 0.07))
  const bz = roof ? roof[0] + (roof[1] - roof[0]) * (S.hatch ? 0.52 : 0.58) : 0;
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
    // bocal vitré (pare-brise, vitres latérales, lunette) + pavillon peint
    const [rz0, rz1, ry] = roof;
    const [gz, gy] = S.rearGlassBase;
    const greenhouse = poly([[S.wsBase, belt], [rz0, ry], [rz1, ry], [gz, gy]]);
    parts.push(profile(greenhouse, cw, GLASS, FX.GLASS, 0.04));
    parts.push(profile(poly([[rz0 + 0.03, ry - 0.05], [rz1 - 0.03, ry - 0.05], [rz1 - 0.06, ry + 0.025], [rz0 + 0.06, ry + 0.025]]), cw + 0.03, 0xffffff, FX.PAINT, 0.03));
    // montants A, B (et C sur la berline et le coupé)
    pillars(parts, S.wsBase, belt, rz0, ry, cw / 2 + 0.005, 0xffffff);
    if (!LITE) pillars(parts, bz, belt, bz, ry, cw / 2 + 0.005, 0xffffff, 0.09);
    pillars(parts, rz1, ry, gz, gy, cw / 2 + 0.005, 0xffffff, S.hatch ? 0.16 : 0.1);
    // jonc chromé sous les vitres
    if (!LITE) for (const s of [-1, 1]) parts.push(box(0.02, 0.025, gz - S.wsBase - 0.2, s * (cw / 2 + 0.01), belt + 0.02, (gz + S.wsBase) / 2, RIM, FX.CHROME));
    if (S.spoiler) {
      parts.push(box(W - 0.3, 0.04, 0.26, 0, S.deck + 0.22, h - 0.2, 0xffffff, FX.PAINT));
      for (const s of [-1, 1]) parts.push(box(0.05, 0.14, 0.08, s * (W / 2 - 0.35), S.deck + 0.13, h - 0.18, TRIM, FX.TRIM));
    }
    // rétroviseurs
    for (const s of [-1, 1]) parts.push(box(0.16, 0.1, 0.12, s * (W / 2 + 0.04), belt + 0.1, S.wsBase + 0.18, 0xffffff, FX.PAINT));
    if (!LITE) interior(parts, S, cw, gz);
  }
  // portières : joints sombres verticaux (pas sur la version allégée)
  if (!LITE) {
  const doors = S.open ? [S.cowl + 0.05, 0.75] : S.hatch ? [S.cowl + 0.05, bz - 0.02] : [S.cowl + 0.05, bz - 0.02, (bz + S.rearGlassBase[0]) / 2 + 0.1];
  for (const z of doors) for (const s of [-1, 1]) {
    parts.push(box(0.012, belt - S.gc - 0.2, 0.018, s * (W / 2 + 0.003), (belt + S.gc) / 2 + 0.05, z, GRILLE, FX.TRIM));
  }
  // poignées
  for (const z of doors.slice(0, 2)) for (const s of [-1, 1]) parts.push(box(0.03, 0.03, 0.16, s * (W / 2 + 0.005), belt - 0.1, z + 0.32, RIM, FX.CHROME));
  }
  // boucliers, calandre, optiques, plaques
  const fz = -h - 0.07, rz = h + 0.07; // faces avant / arrière réelles
  parts.push(box(W + 0.02, 0.22, 0.22, 0, S.gc + 0.12, fz + 0.06, TRIM, FX.TRIM));
  parts.push(box(W + 0.02, 0.22, 0.22, 0, S.gc + 0.12, rz - 0.06, TRIM, FX.TRIM));
  parts.push(box(W * 0.42, Math.max(0.08, S.nose - S.gc - 0.3), 0.05, 0, (S.nose + S.gc + 0.26) / 2, fz - 0.01, GRILLE, FX.TRIM));
  parts.push(box(W * 0.42, 0.025, 0.06, 0, S.nose - 0.08, fz - 0.02, RIM, FX.CHROME));
  for (const s of [-1, 1]) {
    parts.push(box(0.36, 0.12, 0.06, s * (W / 2 - 0.3), S.nose - 0.06, fz + 0.01, 0xf4f1e6, FX.HEAD));
    parts.push(box(0.4, 0.13, 0.06, s * (W / 2 - 0.26), S.tail - 0.08, rz + 0.01, 0xd9261c, FX.TAIL));
  }
  for (const z of [fz - 0.06, rz + 0.06]) {
    parts.push(box(0.52, 0.12, 0.02, 0, S.gc + 0.13, z, 0xf2f2ee, FX.TRIM));
    if (!LITE) parts.push(box(0.06, 0.12, 0.022, -0.23, S.gc + 0.13, z, 0x2442a6, FX.TRIM)); // bande bleue européenne
  }
  return parts;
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
  parts.push(box(cw - 0.02, 0.02, len, 0, belt + 0.012, zc, 0x1b1c1f, FX.TRIM));               // tapis
  parts.push(box(cw - 0.08, 0.16, 0.55, 0, belt + 0.05, S.wsBase + 0.42, IN, FX.TRIM));         // planche de bord
  parts.push(box(0.3, 0.07, 0.04, e.x, belt + 0.06, S.wsBase + 0.71, 0x5a3c22, FX.HEAD));      // compteurs
  parts.push(box(0.4, 0.04, 0.14, e.x, belt + 0.11, S.wsBase + 0.67, IN, FX.TRIM));           // visière des compteurs
  const wheel = new THREE.TorusGeometry(0.17, 0.022, 6, 20);
  wheel.rotateX(-0.42); wheel.translate(e.x, belt + 0.05, S.wsBase + 0.86);
  parts.push(finish(wheel, 0x141518, FX.TRIM));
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
  for (const s of [-1, 1]) parts.push(box(0.04, 0.12, len, s * (cw / 2 - 0.02), belt + 0.06, zc, IN, FX.TRIM)); // contre-portes
  parts.push(box(cw - 0.1, 0.03, 0.4, 0, belt + 0.03, gz - 0.25, IN, FX.TRIM));              // plage arrière
}

// Œil du conducteur (siège de gauche), dans le repère de la voiture
function carEyeOf(S) {
  return S.open
    ? { x: -0.42, y: S.belt + 0.32, z: S.cowl + 0.95 }
    : { x: -0.38, y: Math.min(S.belt + 0.32, S.roof[2] - 0.24), z: S.wsBase + 1.3 };
}
export const carEye = (type) => carEyeOf(carSpec(type));

// Roue centrée à l'origine (axe x) : pneu + jante + moyeu
function wheelParts(r) {
  const tyre = new THREE.CylinderGeometry(r, r, 0.24, LOD === 2 ? 6 : LITE ? 8 : 16);
  tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.256, LITE ? 6 : 10);
  rim.rotateZ(Math.PI / 2);
  if (LOD === 2) return [finish(tyre, TYRE, FX.TRIM)];
  if (LITE) return [finish(tyre, TYRE, FX.TRIM), finish(rim, RIM, FX.CHROME)];
  const hub = new THREE.CylinderGeometry(r * 0.18, r * 0.18, 0.27, 6);
  hub.rotateZ(Math.PI / 2);
  // rayons : 5 barres en étoile (lisibles quand la roue tourne)
  const spokes = [];
  for (let k = 0; k < 5; k++) {
    const b = new THREE.BoxGeometry(0.262, r * 1.1, 0.045);
    b.rotateX((k / 5) * Math.PI * 2);
    spokes.push(finish(b, 0x8d939a, FX.CHROME));
  }
  return [finish(tyre, TYRE, FX.TRIM), finish(rim, RIM, FX.CHROME), finish(hub, 0x55595f, FX.CHROME), ...spokes];
}
export function wheelSlots(type) {
  const S = carSpec(type);
  const x = S.W / 2 - 0.16;
  return [[-x, S.r, S.wf], [x, S.r, S.wf], [-x, S.r, S.wr], [x, S.r, S.wr]];
}

const cache = new Map();
// Géométrie complète (caisse + 4 roues) pour les InstancedMesh
// lod 1 : allégée (~700 triangles, la caisse garde sa silhouette) ;
// lod 2 : lointaine (~200 triangles : caisse, bocal, feux, pneus)
export function carGeometry(type, lod = 1) {
  const key = `${type}|${lod}`;
  if (cache.has(key)) return cache.get(key);
  const S = carSpec(type);
  LOD = lod; LITE = lod > 0;
  const parts = bodyParts(S);
  for (const [x, y, z] of wheelSlots(type)) {
    for (const w of wheelParts(S.r)) parts.push(w.clone().translate(x, y, z));
  }
  LOD = 0; LITE = false;
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  cache.set(key, g);
  return g;
}
// Caisse seule et roue seule (voiture conduite : roues qui tournent)
export function carBodyGeometry(type) {
  const key = `${type}|body`;
  if (!cache.has(key)) cache.set(key, mergeGeometries(bodyParts(carSpec(type))));
  return cache.get(key);
}
export function carWheelGeometry(type) {
  const key = `${type}|wheel`;
  if (!cache.has(key)) cache.set(key, mergeGeometries(wheelParts(carSpec(type).r)));
  return cache.get(key);
}

// Matériau commun : teinte d'instance sur la seule carrosserie, phares et
// feux lumineux, reflets par pièce (Élevé). `brake` : feux stop pilotables.
// lights : 'global' (trafic : phares la nuit), 'off' (voitures garées :
// éteintes), 'own' (voiture en pièces : allumée par driveFx quand on roule)
const matCache = new Map();
export function makeCarMaterial({ own = false, lights = own ? 'own' : 'global' } = {}) {
  const high = detail.high;
  const key = `${high}|${lights}`;
  if (!own && matCache.has(key)) return matCache.get(key);
  const m = high
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, envMapIntensity: 0.9 })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  const uBrake = { value: 0 };
  const uLights = lights === 'global' ? carLights : { value: 0 };
  m.userData.uBrake = uBrake;
  m.userData.uLights = uLights;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCarLights = uLights;
    sh.uniforms.uCarBrake = uBrake;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float carFx;\nvarying float vCarFx;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarFx = carFx;')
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
      .replace('#include <common>', '#include <common>\nvarying float vCarFx;\nuniform float uCarLights;\nuniform float uCarBrake;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float cHead = 1.0 - step( 0.5, abs( vCarFx - 2.0 ) );
          float cTail = 1.0 - step( 0.5, abs( vCarFx - 3.0 ) );
          totalEmissiveRadiance += diffuseColor.rgb * ( cHead * uCarLights * 2.4
            + cTail * ( uCarLights * 1.3 + uCarBrake * 2.6 ) );
        }`);
    if (high) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          {
            float cPaint = 1.0 - step( 0.5, abs( vCarFx - 1.0 ) );
            float cGlass = 1.0 - step( 0.5, abs( vCarFx - 4.0 ) );
            float cChrome = 1.0 - step( 0.5, abs( vCarFx - 5.0 ) );
            roughnessFactor = mix( roughnessFactor, 0.26, cPaint );
            roughnessFactor = mix( roughnessFactor, 0.05, cGlass );
            roughnessFactor = mix( roughnessFactor, 0.22, cChrome );
          }`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          {
            metalnessFactor = mix( metalnessFactor, 0.42, 1.0 - step( 0.5, abs( vCarFx - 1.0 ) ) );
            metalnessFactor = mix( metalnessFactor, 0.95, 1.0 - step( 0.5, abs( vCarFx - 5.0 ) ) );
          }`);
    }
  };
  m.customProgramCacheKey = () => `carfx${high ? 'H' : 'L'}`;
  if (!own) matCache.set(key, m);
  return m;
}

// Voiture « en pièces » pour la voiture CONDUITE (et les décapotables, les
// voitures des joueurs distants) : caisse sur un pivot de suspension (roulis,
// tangage), 4 roues sur des pivots (les avant braquent), feux stop.
// Un InstancedMesh d'UNE instance porte la teinte comme les autres voitures.
export function createCarRig(type, paint) {
  const S = carSpec(type);
  const mat = makeCarMaterial({ own: true });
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
  return {
    type, spec: S, group, sway, body, wheels, material: mat,
    setPaint(hex) { body.setColorAt(0, new THREE.Color(hex)); body.instanceColor.needsUpdate = true; },
    setBrake(k) { mat.userData.uBrake.value = k; },
    setLights(k) { mat.userData.uLights.value = k; },
  };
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
  ? 'Joystick = volant, GAZ / FREIN à droite (frein maintenu à l’arrêt = marche arrière), DRIFT = frein à main, CAM = vue.'
  : 'ZQSD pour conduire, ESPACE = frein à main (drift), H = caméra, K = klaxon.';
