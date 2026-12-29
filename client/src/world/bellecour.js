// LA PLACE BELLECOUR DE LA VRAIE VILLE (23/12/2026, demande de Polo : « mettre les fontaines et
// les arbres comme en vrai, parce que là… »). Avant : trois allées inventées, une pelouse rayée à
// deux massifs sur tout l'est, une fontaine à vasques qui n'existe pas. Ici, d'après shared/
// bellecour.js : esplanade nue de gorrhe rouge, promenades de stabilisé clair au nord, à l'est et
// au sud, pavillon jumeau, bassin rond et bassin triangulaire à jets ceints de massifs, bandes de
// pelouse OSM du mail, kiosques à fleurs, Saint-Exupéry au sud-ouest. Les ARBRES viennent du LiDAR
// (cityReal.js buildGreenery) : doubles rangées au nord et à l'est, mail de tilleuls au sud.
//
// `ctx` est celui de belleCtx (cityReal.js) : tout s'écrit dans le repère droit (u, v) de la place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withMatiere } from '../render/matieres.js';
import { Atelier, matiereAtelier, colliderTourne } from './atelier.js';
import { batirPavillon } from './pavillon.js';
import { buildSaintExupery } from './statue.js';
import { tickFontaines, panache } from './fontaines.js';
import { currentSeason } from './seasons.js';
import { solVecu } from './bellecourSol.js';
import { PLAN, versPlace } from '../../../shared/bellecour.js';

// teinte du sable (valeurs linéaires) : la gorrhe est rose et poudreuse, le stabilisé du jeu sortait orange vif
const GORRHE = new THREE.Color(0.66, 0.89, 1.42);
const plan = (u0, u1, v0, v1, y) => new THREE.PlaneGeometry(u1 - u0, v1 - v0).rotateX(-Math.PI / 2).translate((u0 + u1) / 2, y, (v0 + v1) / 2);
const uvMetres = (g, k) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / k; uv[i * 2 + 1] = p.getZ(i) / k; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
const anneau = (pts, trous = []) => { const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))); for (const t of trous) s.holes.push(new THREE.Path(t.map(([x, y]) => new THREE.Vector2(x, y)))); return s; };
// polygone (u, v) à plat, face vers le ciel
const aPlat = (shape, y, seg = 1) => { const g = new THREE.ShapeGeometry(shape, seg); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), y, p.getY(i)); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); return g; };
const cercle = (u, v, r, n) => Array.from({ length: n }, (_, i) => [u + Math.cos((i / n) * 6.28319) * r, v + Math.sin((i / n) * 6.28319) * r]);
// polygone agrandi de `e` (convexe, pointes en onglet)
function elargir(pts, e) {
  const n = pts.length, aire = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(aire);
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const n1 = [p[1] - a[1], a[0] - p[0]], n2 = [b[1] - p[1], p[0] - b[0]], l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
    const N1 = n1.map((c) => (c / l1) * sg), N2 = n2.map((c) => (c / l2) * sg), k = 1 + N1[0] * N2[0] + N1[1] * N2[1];
    return [p[0] + ((N1[0] + N2[0]) / k) * e, p[1] + ((N1[1] + N2[1]) / k) * e];
  });
}
const h2 = (a, b) => ((Math.imul(Math.round(a * 8), 73856093) ^ Math.imul(Math.round(b * 8), 19349663)) >>> 0) / 4294967296;

export function buildPlaceBellecour(ctx, realCtx, B, { greens = [], gravier }) {
  const R = realCtx.belleRot, E = PLAN.esplanade, scene = ctx.scene;
  const poser = (geo, mat, nom, ombre = false) => { const m = new THREE.Mesh(geo, mat); m.name = nom; m.receiveShadow = true; m.castShadow = ombre; if (!ombre) m.userData.noShadow = true; scene.add(m); return m; };
  // --- SOLS : jamais l'un sur l'autre (vus d'avion, les couches superposées perçaient) -----------
  // (décalage CONSTANT : avec un facteur de pente, le sol passait devant tout ce qui est posé à plat)
  const cale = { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -60 };
  const W = 0.32; // bordure de granit
  poser(uvMetres(plan(E.u0, E.u1, E.v0, E.v1, 0.03), 6.4), withMatiere(solVecu(new THREE.MeshLambertMaterial({ map: gravier, color: GORRHE, ...cale }), { gorrhe: true }), 'sol', { size: 3.5, bump: 0.55, mix: 0.8, chroma: 0.2 }), 'gorrhe-bellecour');
  const clair = [[B.minX, B.maxX, B.minZ, E.v0 - W], [B.minX, B.maxX, E.v1 + W, B.maxZ], [B.minX, E.u0 - W, E.v0 - W, E.v1 + W], [E.u1 + W, B.maxX, E.v0 - W, E.v1 + W]];
  poser(uvMetres(mergeGeometries(clair.map((q) => plan(...q, 0.03))), 5), withMatiere(solVecu(new THREE.MeshLambertMaterial({ color: 0xb3a78c, ...cale }), {}), 'sol', { size: 3, bump: 0.5, mix: 0.85, chroma: 0.15 }), 'promenade-bellecour');
  const bord = [[E.u0 - W, E.u1 + W, E.v0 - W, E.v0], [E.u0 - W, E.u1 + W, E.v1, E.v1 + W], [E.u0 - W, E.u0, E.v0, E.v1], [E.u1, E.u1 + W, E.v0, E.v1]];
  poser(mergeGeometries(bord.map((q) => plan(...q, 0.034))), new THREE.MeshLambertMaterial({ color: 0x9b978e, ...cale }), 'bordure-bellecour');

  // --- BANDES DE PELOUSE du mail (vraies emprises OSM) : « pelouse-bellecour » (grass.js y fait
  // pousser l'herbe), bordées d'un fer. Rien sous les bassins ni les kiosques.
  const vert = new THREE.MeshLambertMaterial({ color: 0x55803f, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -90 }); vert.userData.noSeason = true;
  const bandes = [], fer = new Atelier();
  for (const g of greens) {
    if (g.k !== 'g') continue;
    const p = []; for (let i = 0; i < g.p.length; i += 2) p.push(versPlace(g.p[i], g.p[i + 1], R));
    if (p.length > 2 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.05) p.pop();
    if (p.length < 3 || p.some(([u, v]) => u < B.minX - 4 || u > B.maxX + 4 || v < E.v1 || v > B.maxZ + 16)) continue;
    bandes.push(aPlat(anneau(p), 0.05));
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3) fer.barre([a[0], 0.06, a[1]], [b[0], 0.06, b[1]], 0.05, 0x6f6a60, 4); });
  }
  if (bandes.length) { poser(mergeGeometries(bandes), withMatiere(vert, 'herbe', { size: 2.5, bump: 0.45, mix: 0.85, chroma: 0.2 }), 'pelouse-bellecour'); poser(fer.fin(), matiereAtelier(), 'bordures-pelouse'); }

  // --- BASSINS : margelle de pierre, eau, jets droits ; autour, massif d'arbustes et cannes ------
  const P = new Atelier(), mass = new Atelier(), jets = [], eaux = [], hiver = currentSeason() === 'hiver';
  const FEUILLE = hiver ? [0x55663f, 0x6a6644, 0x7d6142, 0x48603d] : [0x4f7a3c, 0x5f8a44, 0x6f9448, 0x3f6a38];
  const bassin = (bordInt, rond) => {
    const cl = (e) => (rond ? cercle(rond[0], rond[1], rond[2] + e, 40) : elargir(bordInt, e));
    // margelle : dessus, joue vers l'eau, joue dehors
    const m0 = cl(0), m1 = cl(0.42), m2 = cl(0.55), pied = cl(0.62), massif = cl(2.0), bordure = cl(2.12);
    P.add(aPlat(anneau(m2, [m0]), 0.46), 0xd8cfb9);
    const joue = (A, ya, Bp, yb, hex) => { const v = []; for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length, a = [A[i][0], ya, A[i][1]], b = [A[j][0], ya, A[j][1]], c = [Bp[j][0], yb, Bp[j][1]], d = [Bp[i][0], yb, Bp[i][1]]; v.push(...a, ...c, ...b, ...a, ...d, ...c, ...a, ...b, ...c, ...a, ...c, ...d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); P.add(g, hex); };
    joue(m2, 0.46, m1, 0.36, 0xc9bfa7); joue(m1, 0.36, pied, 0.0, 0xb9ae95); joue(m0, 0.46, m0, 0.05, 0x8f9a92);
    eaux.push(aPlat(anneau(m0), 0.33, 1));
    // massif : terre, bordure, touffes (hachage de la position : les mêmes chez tous)
    P.add(aPlat(anneau(massif, [pied]), 0.09), 0x5a4836); P.add(aPlat(anneau(bordure, [massif]), 0.11), 0x8d887c); joue(bordure, 0.11, bordure, 0.0, 0x807a6e);
    const dedans = (u, v, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > v) !== (poly[j][1] > v) && u < ((poly[j][0] - poly[i][0]) * (v - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };
    const xs = massif.map((p) => p[0]), ys = massif.map((p) => p[1]), in0 = cl(0.95), in1 = cl(1.72);
    for (let u = Math.min(...xs); u < Math.max(...xs); u += 0.5) for (let v = Math.min(...ys); v < Math.max(...ys); v += 0.5) {
      const a = h2(u, v), b = h2(v + 7, u - 3), x = u + (a - 0.5) * 0.35, z = v + (b - 0.5) * 0.35;
      if (!dedans(x, z, in1) || dedans(x, z, in0)) continue;
      const r = 0.3 + b * 0.18, g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.36 * h2(p.getX(i) * 9 + u, p.getZ(i) * 9 + p.getY(i) * 5 + v); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * (0.8 + a * 0.5), p.getZ(i) * k); }
      g.computeVertexNormals();
      mass.add(g.translate(x, 0.12 + r * 0.6, z), FEUILLE[Math.floor(a * 3.99)], { bas: 0.5 });
      if (a > 0.72 && !hiver) mass.add(new THREE.OctahedronGeometry(0.07).translate(x, 0.2 + r * 1.35, z), [0xf1ece0, 0xe0a8b8, 0xd8b24a][Math.floor(b * 2.99)]);
    }
  };
  const O = PLAN.rond, T = PLAN.triangle;
  bassin(null, [O.u, O.v, O.r]); bassin(T, null);
  const jet = (u, v, h) => jets.push([u, v, h]);
  jet(O.u, O.v, 4.6); for (const [u, v] of cercle(O.u, O.v, 2.5, 10)) jet(u, v, 2.1);
  { const c = [0, 1].map((i) => (T[0][i] + T[1][i] + T[2][i]) / 3); for (const [s, h] of [[0.62, 1.5], [0.32, 2.3]]) T.forEach((a, i) => { const b = T[(i + 1) % 3], n = s > 0.5 ? 5 : 2; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; jet(c[0] + (a[0] + (b[0] - a[0]) * t - c[0]) * s, c[1] + (a[1] + (b[1] - a[1]) * t - c[1]) * s, h); } }); jet(c[0], c[1], 3.4); }
  poser(P.fin(), matiereAtelier(), 'bassins-pierre', true); poser(mass.fin(), Object.assign(matiereAtelier(), { userData: { noSeason: true } }), 'bassins-massifs', true);
  poser(mergeGeometries(eaux), new THREE.MeshStandardMaterial({ color: 0x2f5256, roughness: 0.28, metalness: 0, envMapIntensity: 0.45 }), 'bassins-eau');
  // jets : UN InstancedMesh, hauteur animée par image quand on est à portée
  const lot = new THREE.InstancedMesh(panache(1, 0.11), new THREE.MeshLambertMaterial({ color: 0xeaf4f8, emissive: 0x5a7680, transparent: true, opacity: 0.55, depthWrite: false }), jets.length);
  lot.name = 'bassins-jets'; lot.userData.noShadow = true; lot.frustumCulled = false; scene.add(lot);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const [mx, mz] = R.apply(O.u + 46, O.v - 2); let t = 0;
  const animer = () => { jets.forEach(([u, v, h], i) => { const k = h * (0.86 + 0.09 * Math.sin(t * 3.1 + i * 1.7) + 0.05 * Math.sin(t * 7.3 + i)); lot.setMatrixAt(i, m4.compose(v3.set(u, 0.32, v), q0, s3.set(0.7 + h * 0.18, k, 0.7 + h * 0.18))); }); lot.instanceMatrix.needsUpdate = true; };
  animer();
  realCtx.updatables.push((dt) => {
    t += dt;
    tickFontaines(dt); // filets d'eau de TOUTES les fontaines de la ville (texture partagée)
    const p = realCtx.camera?.position; if (!p) return;
    const loin = Math.hypot(p.x - mx, p.z - mz); lot.visible = loin < 380; if (loin < 170) animer();
  });
  const solide = (c, y0, y1) => colliderTourne(realCtx, (a, b) => R.apply(a, b), R.yaw, [c[0], c[1], y0, y1, c[2], c[3]], 2);
  for (let a = 0; a < 16; a++) { const g = (a / 16) * Math.PI * 2, [u, v] = [O.u + Math.cos(g) * (O.r + 0.3), O.v + Math.sin(g) * (O.r + 0.3)]; solide([u - 0.95, u + 0.95, v - 0.95, v + 0.95], 0, 0.5); }
  for (let v = T[0][1]; v < T[2][1]; v += 1) { const k = (v - T[0][1]) / (T[2][1] - T[0][1]); solide([T[0][0] + (T[2][0] - T[0][0]) * k - 0.4, T[1][0] + (T[2][0] - T[1][0]) * k + 0.4, v - 0.4, v + 0.7], 0, 0.5); }
  realCtx.pois?.push({ id: 'bassins', nom: 'Bassins de Bellecour', emoji: '⛲', x: R.apply(O.u, O.v)[0], z: R.apply(O.u, O.v)[1] });

  // --- PAVILLON JUMEAU (sud-ouest) : fermé, façade nord sur l'esplanade ------------------------
  const J = PLAN.jumeau, [jx, jz] = R.apply(J.u, J.v);
  batirPavillon(realCtx, { x: jx, z: jz, yaw: R.yaw + J.tour, w: J.w, d: J.d, ouvert: false, avant: [-11, -6.6, 6.6, 11], flancs: [-4, 0, 4], arriere: [], texte: 'LE RECTANGLE', nom: 'pavillon-ouest' });

  // --- KIOSQUES À FLEURS du mail (emprises OSM) : édicules de bois vert, toit de zinc, seaux -----
  const K = new Atelier(), VERT = 0x47664f, OR = 0xb98d3a;
  for (const s of [-1, 1]) { K.pave(-2.6, 2.6, 0, 0.75, s * 1.6 - 0.08, s * 1.6 + 0.08, VERT); K.pave(s * 2.6 - 0.08, s * 2.6 + 0.08, 0, 2.55, -1.6, 1.6, VERT); }
  K.pave(-2.6, 2.6, 0.75, 2.55, 1.5, 1.6, VERT); K.pave(-2.55, 2.55, 0.05, 0.08, -1.55, 1.55, 0x8b7a60); K.pave(-2.5, 2.5, 0.75, 0.82, -1.9, -1.35, 0x8a6a48);
  for (const x of [-2.6, -0.87, 0.87, 2.6]) K.pave(x - 0.07, x + 0.07, 0.75, 2.55, -1.67, -1.53, VERT);
  K.pave(-3.0, 3.0, 2.55, 2.75, -2.1, 2.0, VERT); K.pave(-3.03, 3.03, 2.75, 2.81, -2.13, 2.03, OR);
  { const g = new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).scale(4.1, 1.0, 2.75).translate(0, 3.31, -0.05).toNonIndexed(); g.computeVertexNormals(); K.add(g, 0x8b959d); }
  K.tour([[0.12, 0], [0.16, 0.12], [0.04, 0.3], [0.0001, 0.6]], 8, OR, 0, 3.75, -0.05);
  const FL = [0xd8455c, 0xf2ecdf, 0xe8b93a, 0xc65a8a, 0xe07a3c, 0xa8323c];
  for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) {
    const x = -2.35 + i * 0.59, z = -2.2 - r * 0.5, y = r ? 0 : 0.28, c = FL[(i * 5 + r * 3) % 6];
    if (!r) K.pave(x - 0.24, x + 0.24, 0, 0.28, z - 0.2, z + 0.2, 0x6f5538);
    K.tour([[0.12, 0], [0.17, 0.32]], 8, 0x6f7a80, x, y, z);
    for (let f = 0; f < 6; f++) { const a = f * 1.05 + i, d = f ? 0.12 : 0; K.add(new THREE.IcosahedronGeometry(0.085, 0).translate(x + Math.cos(a) * d, y + 0.5 + (f % 3) * 0.05, z + Math.sin(a) * d), f % 4 === 3 ? 0x4d7440 : c); }
    K.add(new THREE.ConeGeometry(0.16, 0.22, 7).rotateX(Math.PI).translate(x, y + 0.4, z), 0x4d7440);
  }
  const kio = new THREE.InstancedMesh(K.fin(), matiereAtelier(), PLAN.kiosques.length);
  PLAN.kiosques.forEach(([u, v], i) => {
    kio.setMatrixAt(i, m4.makeTranslation(u, 0, v));
    solide([u - 2.7, u + 2.7, v - 1.7, v + 1.7], 0, 3); solide([u - 2.7, u + 2.7, v - 2.9, v - 1.7], 0, 0.5);
  });
  kio.name = 'kiosques-fleurs'; kio.castShadow = kio.receiveShadow = true; scene.add(kio);

  // --- SAINT-EXUPÉRY ET LE PETIT PRINCE : au sud-ouest, comme en vrai (il était au milieu de la pelouse)
  const S = PLAN.saintex, C = new Atelier();
  C.pave(S.u - 1.1, S.u + 1.1, 0, 0.22, S.v - 1.1, S.v + 1.1, 0xb0a896); C.pave(S.u - 0.8, S.u + 0.8, 0.22, 0.62, S.v - 0.8, S.v + 0.8, 0xc4bba7);
  C.tour([[0.62, 0], [0.62, 0.14], [0.52, 0.24], [0.5, 3.4], [0.45, 5.0], [0.5, 5.08], [0.62, 5.16], [0.62, 5.3], [0, 5.3]], 18, 0xe4ddcb, S.u, 0.6, S.v);
  poser(C.fin(), matiereAtelier(), 'saintex-colonne', true);
  const ex = buildSaintExupery(); ex.position.set(S.u, 5.9, S.v); ex.scale.setScalar(1.5); ex.rotation.y = Math.PI * 0.75;
  ex.traverse((o) => { if (o.isMesh) o.castShadow = true; }); scene.add(ex);
  solide([S.u - 0.85, S.u + 0.85, S.v - 0.85, S.v + 0.85], 0, 5.9);
  ctx.pois?.push({ id: 'saintex', nom: 'Saint-Exupéry et le Petit Prince', emoji: '✈️', x: S.u, z: S.v });
  ctx.interactables.push({ x: S.u, z: S.v, r: 5, label: 'E — Saluer Saint-Exupéry', action: () => ctx.notify?.('✈️ Antoine de Saint-Exupéry, gone de Lyon. « Dessine-moi un mouton. »') });
}

// Bancs de la place [x, y, z, cap] : versés dans le lot des bancs de rue (mobilier.js) — on s'y assoit
// comme ailleurs. Au bord des promenades, face à l'esplanade, et autour des bassins.
export function bancsBellecour(R) {
  const L = [], mettre = (u, v, regard) => { const [x, z] = R.apply(u, v); L.push([x, 0, z, regard + R.yaw]); };
  for (let u = -96; u <= 60; u += 19.5) if (Math.abs(u + 4) > 6) mettre(u, -62.4, 0);              // nord, face au sud
  for (let v = -50; v <= 14; v += 16) mettre(123.2, v, -Math.PI / 2);                               // est, face à l'ouest
  for (const u of [-54, -40, -28, 10, 26, 42, 58]) mettre(u, 30.4, Math.PI);                        // sud, face au nord
  const O = PLAN.rond; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; mettre(O.u + Math.cos(a) * (O.r + 3.6), O.v + Math.sin(a) * (O.r + 3.6), Math.atan2(-Math.cos(a), -Math.sin(a))); }
  for (const u of [42.5, 49]) mettre(u, 68.4, 0);
  return L;
}
