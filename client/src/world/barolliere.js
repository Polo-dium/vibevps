// CHÂTEAU DE LA BAROLLIÈRE (24/12/2026, Polo : « il y a un château, il faudra le mettre en bas de la
// montée… parce qu'il est quand même joli ») — sur sa terrasse au-dessus de la vallée : quadrilatère
// autour d'une cour, QUATRE TOURS D'ANGLE CARRÉES à toit en pavillon et une cinquième dans l'angle de la
// cour, portail du XVIIe à bossages, arcades au sud et à l'ouest, puits au milieu. Emprise et cap relevés
// dans OpenStreetMap ; élévations dessinées d'après la description publiée, en mètres réels.
import * as THREE from 'three';
import { Kit, monumentMaterials, roofGeo, roundShape } from './monuments.js';

// centre et cap du quadrilatère (emprise OSM : 45 × 37 m, axes à 45° du nord ; mur de la terrasse aussi)
const CX = -1509.2, CZ = -86.4, C45 = Math.SQRT1_2;
const AX = C45, AZ = -C45; // u vers le nord-est (la montagne), v vers le sud-est
const U0 = 17.5, V0 = 15.5, AVANT = 24; // demi-côtés ; profondeur de la terrasse devant l'entrée
const dansPad = (p, x, z, m = 0) => Math.abs((x - p.x) * p.ux + (z - p.z) * p.uz) < p.hl + m && Math.abs((z - p.z) * p.ux - (x - p.x) * p.uz) < p.hw + m;

export const BAROLLIERE = {
  terrasse: { x: CX - AX * 9, z: CZ - AZ * 9, ux: AX, uz: AZ, hl: U0 + AVANT / 2 + 2.6, hw: V0 + 8.6, talus: 2.5 },
  /** le bâtiment OSM remplacé (les communs, à côté, restent) */
  sauter: (b) => Math.hypot(b.p[0] + 1523.4, b.p[1] + 68.9) < 0.6,
  dedans: (x, z) => dansPad(BAROLLIERE.terrasse, x, z, 1),
};

export function buildBarolliere(ctx, H) {
  const y0 = H(CX, CZ), k = new Kit(ctx, CX, CZ, y0, AX, AZ), mats = monumentMaterials(ctx);
  // murs en biais : une boîte tournée par volume (celles du Kit, droites, déborderaient d'un mètre)
  k.solid = (u0, u1, ya, yb, v0, v1) => {
    const [x, z] = k.world((u0 + u1) / 2, (v0 + v1) / 2), hl = (u1 - u0) / 2, hw = (v1 - v0) / 2, q = Math.hypot(hl, hw);
    ctx.colliders.push({ minX: x - q, maxX: x + q, minZ: z - q, maxZ: z + q, minY: y0 + ya, maxY: y0 + yb, obb: [x, z, Math.atan2(AX, AZ), hl, hw] });
  };
  const OR = 0xe3c48c, OR2 = 0xd6b276, TAILLE = 0xeadbb8, TU = 0xb98a6e, BOIS = 0x4a2f1c, NOIR = 0x14110e, VOLET = 0x6d7f78;
  const h1 = 9.4, d = 7.4; // hauteur des ailes, profondeur
  const uC0 = -U0 + d, uC1 = U0 - d, vC0 = -V0 + d, vC1 = V0 - d; // la cour
  const toit = (len, wid, ht, u, v, y, ry = 0, hip = 0) => k.add('tuile', roofGeo(len, wid, ht, hip), { u, v, y, ry, color: TU, uvScale: [8, 6.4] });
  const mur = (u0, u1, y, y1, v0, v1, c = OR, o) => k.box('stone', u0, u1, y, y1, v0, v1, c, o);
  // baie : chambranle de pierre claire, vitre, volets ; n = [du, dv] normale sortante
  const baie = (u, v, n, y, w, hh, { volets = true, cintre = false } = {}) => {
    const lu = Math.abs(n[1]), lv = Math.abs(n[0]), e = (a, b, ya, yb, s0, s1, m, c) => { // a..b le long du mur, s0..s1 vers dehors
      const uu = [u + lu * a + n[0] * s0, u + lu * b + n[0] * s1], vv = [v + lv * a + n[1] * s0, v + lv * b + n[1] * s1];
      if (m === 'vitre') k.add('vitre', new THREE.PlaneGeometry(b - a, yb - ya), { u: u + lu * (a + b) / 2 + n[0] * s1, v: v + lv * (a + b) / 2 + n[1] * s1, y: (ya + yb) / 2, ry: Math.atan2(n[0], n[1]), keepUV: true, color: 0xffffff });
      else k.box(m, Math.min(...uu), Math.max(...uu), ya, yb, Math.min(...vv), Math.max(...vv), c);
    };
    e(-w / 2 - 0.2, w / 2 + 0.2, y + hh, y + hh + 0.28, 0, 0.12, 'stone', TAILLE);
    e(-w / 2 - 0.26, w / 2 + 0.26, y - 0.2, y, 0, 0.18, 'stone', TAILLE);
    for (const s of [-1, 1]) e(s * (w / 2 + 0.1) - 0.1, s * (w / 2 + 0.1) + 0.1, y, y + hh, 0, 0.1, 'stone', TAILLE);
    e(-w / 2, w / 2, y, y + hh, 0, 0.03, 'vitre');
    if (volets && !cintre) for (const s of [-1, 1]) e(s * (w * 0.75 + 0.22) - w / 4, s * (w * 0.75 + 0.22) + w / 4, y, y + hh, 0, 0.07, 'plain', VOLET);
  };
  // ---- terrasse : mur de soutènement et balustrade côté vallée (sud-ouest)
  const tU0 = -U0 - AVANT, tV = V0 + 9;
  mur(tU0 - 0.5, tU0 + 0.5, -14, 0.95, -tV, tV, OR2, { collide: true });
  for (let v = -tV + 1; v <= tV - 0.9; v += (2 * tV - 2) / 6) { k.box('stone', tU0 - 1.5, tU0, -14, -1.6, v - 0.65, v + 0.65, OR); k.box('stone', tU0 - 1.6, tU0, -1.6, -1.2, v - 0.75, v + 0.75, TAILLE); } // contreforts
  k.box('stone', tU0 - 0.62, tU0 + 0.62, 0.95, 1.1, -tV, tV, TAILLE);
  for (const s of [-1, 1]) { mur(tU0, -U0 - 2.2, -12, 0.95, s * tV - 0.4, s * tV + 0.4, OR2, { collide: true }); k.box('stone', tU0, -U0 - 2.2, 0.95, 1.08, s * tV - 0.5, s * tV + 0.5, TAILLE); }
  k.box('paving', tU0, -U0, -0.4, 0.03, -tV, tV, 0xcdb894);
  k.box('paving', uC0, uC1, -0.4, 0.04, vC0, vC1, 0xc9b48e);
  // ---- quatre ailes : murs extérieurs et de cour, planchers aveugles
  const aile = (u0, u1, v0, v1) => mur(u0, u1, -2.5, h1, v0, v1, OR, { collide: true });
  aile(-U0, U0, -V0, vC0); aile(-U0, U0, vC1, V0);                       // nord-ouest et sud-est
  aile(uC1, U0, vC0, vC1);                                              // fond, côté montagne
  for (const s of [-1, 1]) mur(-U0, uC0, -2.5, h1, s > 0 ? 1.7 : vC0, s > 0 ? vC1 : -1.7, OR, { collide: true }); // façade d'entrée, percée du passage
  mur(-U0, uC0, 4.3, h1, -1.7, 1.7, OR);
  k.box('paving', -U0, uC0, -0.4, 0.035, -1.7, 1.7, 0xb9a47e);
  // cordon et corniche
  for (const [u0, u1, v0, v1] of [[-U0 - 0.14, U0 + 0.14, -V0 - 0.14, -V0], [-U0 - 0.14, U0 + 0.14, V0, V0 + 0.14], [-U0 - 0.14, -U0, -V0, V0], [U0, U0 + 0.14, -V0, V0]]) { k.box('stone', u0, u1, 4.75, 5.0, v0, v1, TAILLE); k.box('stone', u0, u1, h1 - 0.35, h1, v0, v1, TAILLE); }
  // toits : quatre longs pans de tuiles autour de la cour
  toit(2 * U0 + 1.2, d + 1.3, 2.7, 0, -V0 + d / 2, h1); toit(2 * U0 + 1.2, d + 1.3, 2.7, 0, V0 - d / 2, h1);
  toit(2 * V0 - 2 * d + 3, d + 1.3, 2.7, -U0 + d / 2, 0, h1, Math.PI / 2); toit(2 * V0 - 2 * d + 3, d + 1.3, 2.7, U0 - d / 2, 0, h1, Math.PI / 2);
  // ---- tours : carrées, un étage de plus, toit en pavillon et épi
  const tour = (u, v, c, ht, bas = -3.5) => {
    mur(u - c, u + c, bas, ht, v - c, v + c, OR2, { collide: true });
    for (const y of [4.75, 9.1, ht - 0.35]) k.box('stone', u - c - 0.12, u + c + 0.12, y, y + 0.28, v - c - 0.12, v + c + 0.12, TAILLE);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let y = 0.2, i = 0; y < ht - 0.6; y += 0.62, i++) { const w = i % 2 ? 0.42 : 0.62; k.box('stone', u + a * (c + 0.03), u + a * (c - w), y, y + 0.5, v + b * (c + 0.03), v + b * (c - 0.42), TAILLE); } // chaînes d'angle
    k.add('tuile', new THREE.ConeGeometry((c + 0.55) * Math.SQRT2, 5.2, 4, 1).rotateY(Math.PI / 4), { u, v, y: ht + 2.6, color: TU, uvScale: [8, 6.4] });
    k.add('plain', new THREE.CylinderGeometry(0.05, 0.12, 1.5, 6), { u, v, y: ht + 5.7, color: 0x3a3d40 });
    k.add('plain', new THREE.SphereGeometry(0.2, 8, 6), { u, v, y: ht + 5.4, color: 0x3a3d40 });
  };
  const tc = 3.3, oT = 1.1;
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const u = a * (U0 - tc + oT), v = b * (V0 - tc + oT);
    tour(u, v, tc, 13.6);
    for (const y of [1.3, 5.9, 10.2]) { baie(u + a * tc, v, [a, 0], y, 1.05, y > 9 ? 1.5 : 2, { volets: false }); baie(u, v + b * tc, [0, b], y, 1.05, y > 9 ? 1.5 : 2, { volets: false }); }
  }
  tour(uC1 - 1.9, vC1 - 1.9, 1.95, 14.8, -1); // la cinquième, dans l'angle de la cour (escalier)
  for (const y of [2.4, 6.6, 11]) { baie(uC1 - 3.85, vC1 - 1.9, [-1, 0], y, 0.8, 1.3, { volets: false }); baie(uC1 - 1.9, vC1 - 3.85, [0, -1], y, 0.8, 1.3, { volets: false }); }
  // ---- fenêtres : façades extérieures
  for (const u of [-6.4, -2.1, 2.1, 6.4]) for (const s of [-1, 1]) { baie(u, s * V0, [0, s], 1.2, 1.15, 2.1); baie(u, s * V0, [0, s], 5.8, 1.15, 2.2); }
  for (const v of [-7, 7]) { baie(-U0, v, [-1, 0], 1.2, 1.15, 2.1); baie(-U0, v, [-1, 0], 5.8, 1.15, 2.3); }
  baie(-U0, 0, [-1, 0], 5.8, 1.5, 2.7);
  for (const v of [-6.4, -2.1, 2.1, 6.4]) { baie(U0, v, [1, 0], 1.2, 1.15, 2.1); baie(U0, v, [1, 0], 5.8, 1.15, 2.2); }
  // balcon de fer forgé au-dessus du portail
  k.box('stone', -U0 - 1.1, -U0, 5.35, 5.6, -1.9, 1.9, TAILLE);
  for (let v = -1.85; v <= 1.86; v += 0.185) k.box('plain', -U0 - 1.07, -U0 - 1.03, 5.6, 6.55, v - 0.02, v + 0.02, 0x17181a);
  k.box('plain', -U0 - 1.1, -U0 - 1.0, 6.5, 6.58, -1.9, 1.9, 0x17181a);
  // ---- portail à bossages : piédroits à refends, arc, clé
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) k.box('stone', -U0 - (i % 2 ? 0.28 : 0.42), -U0 + 0.1, i * 0.58, i * 0.58 + 0.5, s * 1.7, s * (i % 2 ? 2.55 : 2.85), TAILLE);
  {
    const sh = new THREE.Shape(); sh.moveTo(-2.85, 0); sh.lineTo(-2.85, 2.35); sh.lineTo(2.85, 2.35); sh.lineTo(2.85, 0); sh.lineTo(1.7, 0); sh.absarc(0, 0, 1.7, 0, Math.PI, false); sh.lineTo(-2.85, 0);
    for (const [u, dep] of [[-U0 - 0.32, 0.45], [uC0 - 0.12, 0.3]]) k.add('stone', new THREE.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -dep), { u, v: 0, y: 2.6, ry: -Math.PI / 2, color: TAILLE });
    k.box('stone', -U0 - 0.5, -U0, 4.2, 4.95, -0.3, 0.3, TAILLE);
    // vantaux de chêne ouverts contre les murs du passage
    for (const s of [-1, 1]) k.box('plain', -U0 + 0.5, -U0 + 2.1, 0.05, 3.9, s * 1.62, s * 1.7, BOIS);
  }
  // ---- cour : arcades (deux côtés), portes et fenêtres (les deux autres), puits
  const arc = (long, n) => { // panneau d'arcade percé de n baies cintrées
    const sh = new THREE.Shape(); sh.moveTo(-long / 2, 0); sh.lineTo(long / 2, 0); sh.lineTo(long / 2, 4.5); sh.lineTo(-long / 2, 4.5); sh.closePath();
    const p = long / n;
    for (let i = 0; i < n; i++) { const c = -long / 2 + p * (i + 0.5), r = p / 2 - 0.34, h = new THREE.Path(); h.moveTo(c - r, 0.02); h.lineTo(c - r, 3.9 - r); h.absarc(c, 3.9 - r, r, Math.PI, 0, true); h.lineTo(c + r, 0.02); h.closePath(); sh.holes.push(h); }
    return new THREE.ExtrudeGeometry(sh, { depth: 0.45, bevelEnabled: false, curveSegments: 8 });
  };
  const cu = uC1 - uC0, cv = vC1 - vC0;
  k.add('stone', arc(cu, 4), { u: 0, v: vC1 - 2.2, y: 0, color: TAILLE }); // côté sud-est
  k.add('stone', arc(cv, 4), { u: uC0 + 2.2, v: 0, y: 0, ry: Math.PI / 2, color: TAILLE }); // côté sud-ouest (entrée)
  k.box('stone', uC0, uC1, 4.4, 4.75, vC1 - 2.3, vC1, TAILLE); k.box('stone', uC0, uC0 + 2.75, 4.4, 4.75, vC0, vC1, TAILLE);
  for (const [u0, u1, v0, v1] of [[uC0, uC1, vC1 - 2.25, vC1 - 2.1], [uC0 + 2.6, uC0 + 2.75, vC0, vC1]]) { k.box('stone', u0, u1, 4.75, 5.55, v0, v1, OR2); k.box('stone', u0 - 0.05, u1 + 0.05, 5.55, 5.68, v0 - 0.05, v1 + 0.05, TAILLE); } // parapet de la galerie
  for (const u of [-4.8, -1.2, 2.4]) { baie(u, vC1, [0, -1], 5.5, 1.1, 2.1, { volets: false }); baie(u, vC0, [0, 1], 1.0, 1.1, 2.1, { volets: false }); baie(u, vC0, [0, 1], 5.8, 1.1, 2.1, { volets: false }); }
  for (const v of [-4.2, 0]) { baie(uC1, v, [-1, 0], 1.0, 1.1, 2.1, { volets: false }); baie(uC1, v, [-1, 0], 5.8, 1.1, 2.1, { volets: false }); }
  k.add('stone', new THREE.CylinderGeometry(1.05, 1.15, 0.95, 14, 1, true), { u: -0.6, v: -1.2, y: 0.5, color: TAILLE });
  k.add('stone', new THREE.TorusGeometry(1.02, 0.14, 6, 18).rotateX(Math.PI / 2), { u: -0.6, v: -1.2, y: 0.98, color: TAILLE });
  k.add('plain', new THREE.CircleGeometry(0.95, 14).rotateX(-Math.PI / 2), { u: -0.6, v: -1.2, y: 0.35, color: NOIR });
  for (const s of [-1, 1]) k.add('plain', new THREE.CylinderGeometry(0.045, 0.045, 2.2, 6), { u: -0.6 + s, v: -1.2, y: 1.9, color: 0x232527 });
  k.add('plain', new THREE.TorusGeometry(1, 0.04, 5, 14, Math.PI), { u: -0.6, v: -1.2, y: 3.0, color: 0x232527 });
  k.solid(-1.7, 0.5, 0, 1, -2.3, -0.1);
  const g = k.build(mats, 'chateau-barolliere', 0.6);
  void roundShape;
  const [px, pz] = k.world(-U0 - 9, 0);
  ctx.pois?.push({ id: 'barolliere', nom: 'Château de la Barollière', emoji: '🏰', x: px, z: pz });
  // la nuit, les tours s'éclairent avec la pierre des monuments (matériau `stone`)
  return g;
}
