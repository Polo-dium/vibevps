// PLACE ANTONIN-PONCET ET CLOCHER DE LA CHARITÉ (14/12/2026, vu par Polo :
// « un bâtiment à la place du jardin dans la continuité de Bellecour, en
// face des PTT »).
//
// - Les parkings ENTERRÉS sont des `building` OSM : sous Antonin-Poncet
//   (53 × 54 m, immeuble de 21 m autour du clocher) et sous le jardin est de
//   Bellecour (99 × 118 m, grand toit plat gris entre la place et le Rhône). `markSousSol` (appelé
//   par main.js juste après rescaleOsm, AVANT l'ajustement des rues aux
//   façades) le marque `sousSol` + `monument` : buildOsmBuildings le saute
//   après ses rand() (séquence inchangée), roadfit, les places, la skyline
//   et les jardins l'ignorent. tools/fetch-osm.mjs ne l'exporte plus
//   (layer < 0, location=underground) : la liste ne sert qu'aux anciennes
//   cartes.
// - Le clocher (1665, ~45 m, seul vestige de l'hôpital de la Charité démoli
//   en 1934) sortait en tour d'appartements à fenêtres. `buildCharite`
//   (cityReal.js, après buildMonuments, AVANT buildOsmBuildings) le rebâtit
//   en pierre : fût carré à bossages, étages à pilastres et baies cintrées,
//   beffroi, horloge à quatre cadrans (1853), dôme à l'impériale d'ardoise,
//   lanterne, boule et croix. Repère en MÈTRES réels.
import * as THREE from 'three';
import { Kit, insideRing, monumentMaterials, frameOf, orient, roundShape } from './monuments.js';
import { lyonXZ } from './squares.js';

// [lat, lon, aire mini (m²), hauteur maxi (m)] : volume enterré dont le
// CENTRE (moyenne des sommets) est à moins de 12 m du point — le parking
// d'Antonin-Poncet contourne le clocher, le point n'est pas dans son contour
const SOUS_SOL = [
  [45.75641, 4.83392, 1000, 30], // parking Antonin-Poncet (autour du clocher)
  [45.75700, 4.83349, 3000, 30], // parking Bellecour (sous le jardin est de la place)
];
const CLOCHER = [45.75636, 4.83386]; // structurae / lyon.fr

function area(p) {
  let a = 0;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return Math.abs(a / 2);
}

export function markSousSol(data) {
  const scale = data.scale ?? 0.5, hs = data.hScale ?? 0.6;
  let n = 0;
  for (const [lat, lon, minA, maxH] of SOUS_SOL) {
    const [x, z] = lyonXZ(lat, lon, scale);
    for (const b of data.buildings ?? []) {
      if (b.p.length < 6 || b.h > maxH * hs) continue;
      let cx = 0, cz = 0;
      for (let i = 0; i < b.p.length; i += 2) { cx += b.p[i]; cz += b.p[i + 1]; }
      cx /= b.p.length / 2; cz /= b.p.length / 2;
      if (Math.hypot(cx - x, cz - z) > 12 * scale || area(b.p) < minA * scale * scale) continue;
      b.sousSol = true; b.monument = true; n++;
    }
  }
  return n;
}

export function buildCharite(ctx, data) {
  const scale = data.scale ?? 0.5, hs = data.hScale ?? 0.6;
  const [px, pz] = lyonXZ(CLOCHER[0], CLOCHER[1], scale);
  let tour = null;
  const dedans = [];
  for (const b of data.buildings ?? []) {
    if (b.sousSol || b.p.length < 6 || !insideRing(b.p, px, pz)) continue;
    dedans.push(b);
    if (b.h >= 30 * hs && area(b.p) < 400 * scale * scale && (!tour || b.h > tour.h)) tour = b;
  }
  if (!tour) return null;
  for (const b of dedans) b.monument = true; // la tour et son soubassement
  const fr = orient(frameOf(tour.p), 1, 0); // u vers l'est (le Rhône)
  const y0 = ctx.terrainHeight?.(fr.x, fr.z) ?? 0;
  const w = Math.max(3.5, Math.min(5.5, Math.min(fr.L, fr.W) / 2)); // demi-côté
  const k = new Kit(ctx, fr.x, fr.z, y0, fr.ax, fr.az, { k: scale, kh: hs });
  charite(k, w);
  const g = k.build(monumentMaterials(ctx), 'clocher-charite', 0.35);
  ctx.pois?.push({ id: 'charite', nom: 'Clocher de la Charité', emoji: '🔔', x: fr.x, z: fr.z });
  ctx.charite = { x: fr.x, z: fr.z, w, h: 45 };
  // monument de la place : rond de stabilisé centré dessus, pas de bosquet
  // autour, pas de statue de la République (style 'jardin' de squares.js)
  (ctx.placeMonuments ??= {})['Place Antonin-Poncet'] = { x: fr.x, z: fr.z, propre: true };
  return g;
}

const PIERRE = 0xe9dfca, CLAIR = 0xf3ecdc, JOINT = 0xb9ab90, NOIR = 0x221d19;
const ARDOISE = 0x4c5560;

// arc cintré sombre (baie, porte) sur les quatre faces, avec son encadrement
function baies(k, w, y, bw, bh, { frame = true, faces = [0, 1, 2, 3] } = {}) {
  for (const f of faces) {
    const a = (f * Math.PI) / 2;
    const su = Math.sin(a), sv = Math.cos(a);
    if (frame) {
      k.add('stone', new THREE.ExtrudeGeometry(roundShape(bw + 0.5, bh + 0.25), { depth: 0.12, bevelEnabled: false, curveSegments: 8 }),
        { u: su * (w - 0.02), y: y - 0.1, v: sv * (w - 0.02), ry: a, color: CLAIR });
    }
    k.add('plain', new THREE.ShapeGeometry(roundShape(bw, bh), 8), { u: su * (w + 0.12), y, v: sv * (w + 0.12), ry: a, color: NOIR });
  }
}

// Bandeau / corniche faisant le tour du fût
const ceinture = (k, w, y0, y1, d, c = CLAIR) => k.box('stone', -w - d, w + d, y0, y1, -w - d, w + d, c);

// Pilastres d'angle (dépassent de p sur les deux faces)
function pilastres(k, w, y0, y1, p = 0.22, l = 0.85) {
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    k.box('stone', su * (w - l), su * (w + p), y0, y1, sv * (w - l), sv * (w + p), CLAIR);
  }
}

// Profil d'un dôme carré « à l'impériale » : panse renflée puis col concave.
// Lathe à 4 côtés tournée de 45° : rayon = demi-côté × √2.
function domeImperial(hw, h, segs = 4) {
  const prof = [[1.0, 0], [1.05, 0.1], [1.0, 0.25], [0.84, 0.42], [0.6, 0.6], [0.36, 0.76], [0.22, 0.88], [0.17, 1]];
  const r = segs === 4 ? Math.SQRT2 : 1 / Math.cos(Math.PI / segs);
  const pts = prof.map(([s, t]) => new THREE.Vector2(s * hw * r, t * h));
  pts.push(new THREE.Vector2(0.001, h));
  const g = new THREE.LatheGeometry(pts, segs);
  g.rotateY(Math.PI / segs);
  return g;
}

function charite(k, w) {
  // soubassement et fût
  ceinture(k, w, -1.5, 0.8, 0.28, JOINT);
  k.box('stone', -w, w, -1.5, 30.6, -w, w, PIERRE, { collide: true });
  // 1er niveau à bossages : joints horizontaux en creux
  for (let y = 1.4; y < 8; y += 0.75) k.box('plain', -w - 0.03, w + 0.03, y, y + 0.07, -w - 0.03, w + 0.03, JOINT);
  // porte cintrée côté Bellecour (ouest) + oculus au-dessus
  baies(k, w, 0.8, 2.3, 4.6, { faces: [3] });
  ceinture(k, w, 8, 8.55, 0.32);
  // 2e niveau : pilastres, grandes baies
  pilastres(k, w, 8.55, 16);
  baies(k, w, 10.2, 1.5, 3.8);
  ceinture(k, w, 16, 16.5, 0.34);
  // 3e niveau : pilastres, baies plus courtes surmontées d'un oculus
  pilastres(k, w, 16.5, 23.4);
  baies(k, w, 18, 1.3, 2.7);
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2;
    k.add('plain', new THREE.CircleGeometry(0.45, 14), { u: Math.sin(a) * (w + 0.12), y: 22, v: Math.cos(a) * (w + 0.12), ry: a, color: NOIR });
  }
  // corniche puissante, balustrade d'angle
  ceinture(k, w, 23.4, 23.8, 0.3);
  ceinture(k, w, 23.8, 24.3, 0.55);
  // beffroi en retrait : grandes baies des cloches, pilastres jumelés
  const wb = w - 0.3;
  pilastres(k, wb, 24.3, 30.6, 0.25, 1.1);
  baies(k, wb, 24.9, 2.2, 3.4);
  // horloge à quatre cadrans (1853)
  for (let f = 0; f < 4; f++) {
    const a = (f * Math.PI) / 2, su = Math.sin(a), sv = Math.cos(a);
    const at = (d) => ({ u: su * (wb + d), y: 29.45, v: sv * (wb + d), ry: a });
    k.add('stone', new THREE.CircleGeometry(1.0, 24), { ...at(0.04), color: CLAIR });
    k.add('plain', new THREE.RingGeometry(0.78, 0.84, 24), { ...at(0.07), color: NOIR });
    k.add('plain', new THREE.CircleGeometry(0.76, 24), { ...at(0.06), color: 0xf4f0e4 });
    // aiguilles : 10 h 10
    k.add('plain', new THREE.BoxGeometry(0.05, 0.42, 0.02).translate(0, 0.2, 0), { ...at(0.09), rz: 0, color: NOIR });
    k.add('plain', new THREE.BoxGeometry(0.06, 0.6, 0.02).translate(0, 0.29, 0), { ...at(0.1), color: NOIR });
  }
  // entablement, balustrade et vases aux angles
  ceinture(k, wb, 30.6, 31.0, 0.35);
  ceinture(k, wb, 31.0, 31.35, 0.5);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    k.add('stone', new THREE.SphereGeometry(0.32, 10, 6), { u: su * (wb + 0.15), y: 31.85, v: sv * (wb + 0.15), color: CLAIR });
    k.box('stone', su * (wb + 0.15) - 0.25, su * (wb + 0.15) + 0.25, 31.35, 31.6, sv * (wb + 0.15) - 0.25, sv * (wb + 0.15) + 0.25, CLAIR);
  }
  // dôme à l'impériale (ardoise), arêtes soulignées
  k.add('slate', domeImperial(wb - 0.05, 6.9), { y: 31.35, color: ARDOISE });
  // lanterne octogonale ajourée, petit dôme, boule et croix
  k.add('stone', new THREE.CylinderGeometry(1.05, 1.15, 3, 8).rotateY(Math.PI / 8), { y: 39.7, color: CLAIR });
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, ap = 1.05 * Math.cos(Math.PI / 8) + 0.04;
    k.add('plain', new THREE.ShapeGeometry(roundShape(0.5, 1.7), 6), { u: Math.sin(a) * ap, y: 38.75, v: Math.cos(a) * ap, ry: a, color: NOIR });
  }
  k.add('stone', new THREE.CylinderGeometry(1.32, 1.32, 0.3, 8).rotateY(Math.PI / 8), { y: 41.3, color: CLAIR });
  k.add('slate', domeImperial(1.25, 2.1, 8), { y: 41.45, color: ARDOISE });
  k.add('gold', new THREE.SphereGeometry(0.3, 12, 8), { y: 43.85 });
  k.add('gold', new THREE.BoxGeometry(0.12, 1.2, 0.12), { y: 44.65 });
  k.add('gold', new THREE.BoxGeometry(0.12, 0.12, 0.7), { y: 44.85 });
}
