// FAÇADE DE LA BASILIQUE DE FOURVIÈRE D'APRÈS LES PHOTOS (31/12/2026, demande de Polo) : trois arcs sur colonnes de
// granit, loggia des huit anges, frise d'acanthes, fronton du vœu des échevins, beffrois à grandes baies.
// L'image vient de trois photos du domaine public, redressées dans le plan de la façade (tools/monuments/fourviere) :
// un pixel = 1 cm, donc les cotes lues dessus sont les cotes du bâtiment, une fois la largeur calée sur nos tours.
// Repère de l'image : X = v (sud), Y = hauteur comptée depuis le pied des anges, à `B` mètres du parvis.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { detail } from '../render/detail.js';

export const B = 20.4;            // pied des anges
const XW = 10.4, YH = 15.2, YB = -6.5; // cadre de l'image
const UF = -39.3;                 // nu de la façade
const ARC = [-6.02, 0, 6.02], YC = -5.92, R1 = 2.17, R2 = 3.08, R3 = 3.72; // arcs : centres, ouverture, archivolte
const NU = [(-6 + XW) / (2 * XW), (14.4 - YB) / (YH - YB)]; // pierre nue de l'image (à la place du ciel)
const ANGES = [-7, -5, -3, -1, 1, 3, 5, 7];

/** pose X, Y (image) sur la façade ; la saillie va vers la place (−u) */
function habiller(g, u, teinte = 1, garde = false) {
  const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position, n = p.count, P = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const X = p.getX(i), Y = p.getY(i), z = p.getZ(i);
    P[i * 3] = u - z; P[i * 3 + 1] = B + Y; P[i * 3 + 2] = X;
    U[i * 2] = (X + XW) / (2 * XW); U[i * 2 + 1] = (Y - YB) / (YH - YB);
    C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = teinte;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('color', new THREE.BufferAttribute(C, 3));
  o.computeVertexNormals();
  // tranches (dessous, côtés, intrados) : l'image s'y étirerait en traînées — elles prennent la pierre nue du coin de l'image
  const nn = o.attributes.normal;
  for (let i = 0; i < n; i++) if (Math.abs(nn.getX(i)) < 0.3 && !(garde && Math.abs(nn.getZ(i)) < 0.5)) { U[i * 2] = NU[0]; U[i * 2 + 1] = NU[1]; const h = Math.min(1, Math.max(0, (UF + 0.2 - P[i * 3]) / -3)); C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = teinte * (1 - 0.35 * h); }
  return o;
}
const forme = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
/** plaque : de la saillie `s0` (fond) à `s1` (devant) */
const plaque = (sh, s0, s1, t = 1) => habiller(new THREE.ExtrudeGeometry(sh, { depth: s1 - s0, bevelEnabled: false, curveSegments: 28 }).translate(0, 0, s0), UF, t);
const pave = (x0, x1, y0, y1, s0, s1, t = 1) => plaque(forme([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]), s0, s1, t);
/** moulure : profil [saillie, Y] tiré de x0 à x1, bouts fermés */
function moulure(x0, x1, pr, t = 1) {
  const g = [], fond = pr.map(([, y]) => [0, y]);
  const pos = []; const q = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < pr.length; i++) {
    const [s0, y0] = pr[i], [s1, y1] = pr[i + 1];
    q([x0, y0, s0], [x1, y0, s0], [x1, y1, s1], [x0, y1, s1]);
    q([x0, y0, fond[i][0]], [x0, y0, s0], [x0, y1, s1], [x0, y1, 0]); q([x1, y0, s0], [x1, y0, 0], [x1, y1, 0], [x1, y1, s1]);
  }
  const [sb, yb] = pr[0], [st, yt] = pr[pr.length - 1];
  q([x0, yb, 0], [x1, yb, 0], [x1, yb, sb], [x0, yb, sb]); q([x0, yt, st], [x1, yt, st], [x1, yt, 0], [x0, yt, 0]);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.push(habiller(b, UF, t, true)); return g[0];
}

function geometrie() {
  const G = [];
  // — le mur des trois arcs, épais comme le porche : l'intrados fait la voûte
  {
    const pts = [[-9.98, YB]], N = 26; // les ouvertures sont des échancrures du bord : rien ne ferme le dessous
    for (const c of ARC) { pts.push([c - R1, YB]); for (let i = 0; i <= N; i++) { const a = Math.PI - (Math.PI * i) / N; pts.push([c + Math.cos(a) * R1, YC + Math.sin(a) * R1]); } pts.push([c + R1, YB]); }
    pts.push([9.98, YB], [9.98, -0.05], [-9.98, -0.05]); const s = forme(pts);
    G.push(plaque(s, -3.2, 0));
    // archivoltes : la grande frise de feuilles, puis l'ourlet, en saillie l'une sur l'autre
    for (const [ra, rb, sa] of [[R1 + 0.13, R2, 0.1], [R2, R3, 0.3]]) for (const c of ARC) {
      const g = c - (c < -1 ? 3.7 : 3.01), d = c + (c > 1 ? 3.7 : 3.01), pts = [], N = 40;
      const borne = (x) => Math.min(d, Math.max(g, x)), bas = YB + 0.02;
      pts.push([borne(c - rb), bas]); for (let i = 0; i <= N; i++) { const a = Math.PI - (Math.PI * i) / N; pts.push([borne(c + Math.cos(a) * rb), YC + Math.sin(a) * rb]); }
      pts.push([borne(c + rb), bas], [borne(c + ra), bas]); for (let i = 0; i <= N; i++) { const a = (Math.PI * i) / N; pts.push([borne(c + Math.cos(a) * ra), YC + Math.sin(a) * ra]); }
      pts.push([borne(c - ra), bas]);
      const net = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-4);
      G.push(plaque(forme(net), 0, sa));
    }
  }
  // — corniche aux palmettes, sous la loggia
  G.push(moulure(-9.98, 9.98, [[0.02, -1.62], [0.16, -1.58], [0.2, -1.12], [0.3, -1.08], [0.34, -0.95], [0.62, -0.38], [0.72, -0.34], [0.74, -0.06], [0.5, -0.04]]));
  // — loggia : appui, socles, piles d'angle, linteau à consoles
  G.push(pave(-8.6, 8.65, -0.05, 0.32, -0.3, 0.3), pave(-9.98, -8.55, -0.05, 4.1, -2.6, 0.25), pave(8.62, 9.98, -0.05, 4.1, -2.6, 0.25));
  for (const x of ANGES) G.push(pave(x - 0.42, x + 0.42, -0.04, 0.62, -0.5, 0.5));
  {
    const bas = 3.72, haut = 4.32, pts = [[-9.98, 5], [-9.98, 4.08], [-8.55, 4.08]], K = 6;
    const arc = (x0, y0, x1, y1) => { for (let i = 1; i <= K; i++) { const a = (i / K) * (Math.PI / 2); pts.push(y1 > y0 ? [x1 + (x0 - x1) * Math.cos(a), y0 + (y1 - y0) * Math.sin(a)] : [x0 + (x1 - x0) * Math.sin(a), y1 + (y0 - y1) * Math.cos(a)]); } };
    arc(-8.55, 4.08, -8.0, haut);
    for (const x of ANGES) { pts.push([x - 0.68, haut]); arc(x - 0.68, haut, x - 0.34, bas); pts.push([x + 0.34, bas]); arc(x + 0.34, bas, x + 0.68, haut); }
    pts.push([8.0, haut]); arc(8.0, haut, 8.62, 4.08); pts.push([9.98, 4.08], [9.98, 5]);
    G.push(plaque(forme(pts), -0.75, 0.25));
  }
  // — entablement : filet, gorge d'acanthes, corniche
  G.push(moulure(-9.98, 9.98, [[0.25, 4.9], [0.42, 4.95], [0.45, 5.35], [0.2, 5.42], [0.22, 5.9], [0.36, 6.5], [0.62, 6.86], [0.74, 6.92], [0.8, 7.52], [0.5, 7.6]]));
  // — fronton : tympan en retrait, rampants et dés d'angle en saillie, croix
  G.push(plaque(forme([[-9.5, 7.55], [9.5, 7.55], [9.5, 10.2], [0, 13.2], [-9.5, 10.2]]), -0.9, -0.05));
  for (const s of [-1, 1]) {
    const m = (P) => (s < 0 ? P.map(([x, y]) => [-x, y]).reverse() : P);
    G.push(plaque(forme(m([[8.15, 7.55], [9.6, 7.55], [9.6, 10.35], [9.72, 10.6], [9.72, 11.35], [8.95, 11.62], [8.1, 11.35], [8.1, 10.6], [8.15, 10.35]])), -0.6, 0.45));
    G.push(plaque(forme(m([[0, 12.62], [7.2, 9.75], [8.15, 9.75], [8.15, 11.05], [7.6, 11.22], [0.35, 13.95], [0, 13.95]])), -0.9, 0.4)); // rampant à rosaces
  }
  G.push(plaque(forme([[-0.18, 12.7], [0.18, 12.7], [0.24, 14.2], [0.92, 14.25], [0.98, 14.85], [0.3, 14.95], [0.25, 15.18], [-0.25, 15.18], [-0.3, 14.95], [-0.92, 14.95], [-0.88, 14.3], [-0.24, 14.2]]), -0.2, 0.42));
  const g = mergeGeometries(G); return g;
}

/** les huit anges cariatides, en ronde-bosse gonflée depuis la silhouette de la photo (attend le vrai modèle 3D) */
function poserAnges(ctx, k, { ANGES, alaNuit }) {
  new THREE.TextureLoader().load('/photo/fourviere-ange-v1.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const NX = 22, NY = 44, c = document.createElement('canvas'); c.width = NX + 1; c.height = NY + 1;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, NX + 1, NY + 1); const A = x.getImageData(0, 0, NX + 1, NY + 1).data;
    const plein = (i, j) => i >= 0 && j >= 0 && i <= NX && j <= NY && A[(j * (NX + 1) + i) * 4 + 3] > 120, H = 3.16, W = H * t.image.width / t.image.height, pas = W / NX;
    const g = new THREE.PlaneGeometry(W, H, NX, NY), p = g.attributes.position;
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { // épaisseur = distance au bord, arrondie
      let d = 4.5; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) if (!plein(i + a, Math.min(NY, Math.max(0, j + b)))) d = Math.min(d, Math.hypot(a, b));
      const e = Math.min(1, d / 4.5); p.setZ(j * (NX + 1) + i, plein(i, j) ? 0.46 * Math.sqrt(e * (2 - e)) : 0);
    }
    g.computeVertexNormals(); p.needsUpdate = true;
    const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.22, 1.16), emissive: 0xffd9a8, emissiveMap: t, emissiveIntensity: 0 });
    const geos = ANGES.map((v) => g.clone().rotateY(-Math.PI / 2).translate(UF + 0.12, B + 0.6 + H / 2, v));
    const o = new THREE.Mesh(mergeGeometries(geos).applyMatrix4(k.basis), m); o.name = 'fourviere-anges'; o.castShadow = o.receiveShadow = true; o.userData.noTile = true; /* masqués de très loin */
    ctx.scene.add(o); alaNuit.push(m);
  });
}

/** porche, loggia et fronton : ce qui n'est pas dans l'image (sol, colonnes, fonds) va dans le Kit `k` */
export function facadeFourviere(ctx, k, { UW, ST, ST2, LEAD }) {
  // sol du porche, colonnes de granit gris-bleu et chapiteaux évasés
  const GR = 0x8b919b, SP = B + YB; // naissance des arcs
  k.box('paving', UF - 1.6, UW, -0.5, 0.05, -10, 10, 0xd9d2c2);
  const colonne = (u, v) => {
    k.box('stone', u - 0.85, u + 0.85, 0, 1.35, v - 0.85, v + 0.85, ST2);
    k.box('stone', u - 0.95, u + 0.95, 0, 0.35, v - 0.95, v + 0.95, ST2); k.box('stone', u - 0.92, u + 0.92, 1.2, 1.42, v - 0.92, v + 0.92, ST);
    k.add('stone', new THREE.CylinderGeometry(0.62, 0.82, 0.5, 20), { u, y: 1.66, v, color: ST });
    k.add('plain', new THREE.CylinderGeometry(0.54, 0.6, 10.2, 20), { u, y: 7, v, color: GR });
    const pr = [[0.56, 0], [0.66, 0.08], [0.56, 0.16], [0.6, 0.5], [0.78, 0.62], [0.66, 0.74], [0.76, 1.1], [1.0, 1.32], [0.98, 1.44]].map(([r, y]) => new THREE.Vector2(r, y));
    k.add('stone', new THREE.LatheGeometry(pr, 8).rotateY(Math.PI / 8), { u, y: 12.05, v, color: ST });
    k.box('stone', u - 0.95, u + 0.95, 13.45, SP + 0.02, v - 0.86, v + 0.86, ST);
    k.solid(u - 0.75, u + 0.75, 0, SP, v - 0.75, v + 0.75);
  };
  for (const v of [-9.05, -3.01, 3.01, 9.05]) { colonne(UF + 0.75, v); k.box('stone', UW - 0.55, UW, 0, SP + 0.02, v - 0.7, v + 0.7, ST); }
  // loggia : sol, fond, plafond ; au-dessus, le plein jusqu'au toit
  k.box('stone', UF + 0.02, UW, B - 0.6, B - 0.04, -9.98, 9.98, ST2);
  k.box('stone', UF + 2.6, UW, B - 0.05, B + 5, -9.98, 9.98, 0xb5a893);
  k.box('stone', UF + 0.75, UW, B + 4.33, B + 5, -9.98, 9.98, 0xa39681);
  k.box('stone', UF + 0.05, UW, B + 4.95, B + 7.56, -9.98, 9.98, ST);
  const s = new THREE.Shape(); s.moveTo(-9.3, 0); s.lineTo(9.3, 0); s.lineTo(9.3, 2.5); s.lineTo(0, 5.7); s.lineTo(-9.3, 2.5); s.closePath();
  k.add('slate', new THREE.ExtrudeGeometry(s, { depth: 9, bevelEnabled: false }), { u: UF + 0.85, y: B + 7.5, ry: Math.PI / 2, color: LEAD });
  k.solid(UF, UW, SP + 3, B + 0.02, -10, 10); k.solid(UF, UW, B + 4.4, B + 12, -10, 10);

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.27, 1.2) }) /* les creux de la photo assombrissent déjà */;
  const M = new THREE.Mesh(geometrie().applyMatrix4(k.basis), mat);
  M.name = 'fourviere-facade'; M.castShadow = M.receiveShadow = true; M.userData.noCull = M.userData.noTile = true; M.visible = false;
  // le relief sculpté du portail, au-dessus de la porte
  const mp = new THREE.MeshLambertMaterial({ color: new THREE.Color(1.15, 1.12, 1.06) });
  const pg = new THREE.BoxGeometry(0.4, 5.4, 6.4).translate(UW + 0.1, 5.4 + 2.7, 0), uv = pg.attributes.uv; // face −u : l'image
  for (let i = 0; i < uv.count; i++) if (((i / 4) | 0) !== 1) uv.setXY(i, 0.02, 0.98);
  const T = new THREE.Mesh(pg.applyMatrix4(k.basis), mp); T.name = 'fourviere-portail'; T.receiveShadow = true; T.userData.noCull = T.userData.noTile = true; T.visible = false;
  ctx.scene.add(M, T);
  const L = new THREE.TextureLoader();
  const charger = (f, m, mesh) => L.load(f, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = detail.high ? 8 : 4; t.generateMipmaps = true;
    m.map = t; m.emissive = new THREE.Color(0xffd9a8); m.emissiveMap = t; m.emissiveIntensity = 0; m.needsUpdate = true; mesh.visible = true;
  }, undefined, () => { mesh.visible = true; }); // sans l'image : pierre unie, jamais un trou
  charger('/photo/fourviere-facade-v1.webp', mat, M); charger('/photo/fourviere-portail-v1.webp', mp, T);
  const alaNuit = [mat, mp]; poserAnges(ctx, k, { ANGES, alaNuit });
  ctx.updatables?.push(() => { const e = Math.max(0, (ctx.env?.night ?? 0) - 0.2) * 0.42; for (const m of alaNuit) m.emissiveIntensity = e; });
}

/** beffroi : octogone à colonnes d'angle, grandes baies à abat-son, mâchicoulis, couronne ajourée, croix de métal */
export function beffroi(k, tu, tv, { TR, TH, oct, ST, ST2, DARK, LEAD, frame, baie }) {
  const y0 = 29.2, y1 = TH - 0.6, h = y1 - y0, ri = TR - 0.75, ap = ri * Math.cos(Math.PI / 8);
  k.add('stone', oct(ri, ri, h), { u: tu, y: y0 + h / 2, v: tv, color: ST });
  k.add('stone', oct(TR + 0.1, TR + 0.35, 0.9), { u: tu, y: y0 + 0.2, v: tv, color: ST2 });
  k.add('stone', oct(TR + 0.38, TR + 0.05, 0.9), { u: tu, y: y0 - 0.7, v: tv, color: ST });
  k.add('stone', oct(TR + 0.1, TR - 0.05, 1.3), { u: tu, y: y1 - 0.2, v: tv, color: ST });
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4, U = tu + Math.sin(a) * (TR - 0.35), V = tv + Math.cos(a) * (TR - 0.35);
    k.add('stone', new THREE.CylinderGeometry(0.42, 0.46, h - 3.4, 10), { u: U, y: y0 + 0.9 + (h - 3.4) / 2, v: V, color: ST });
    k.add('stone', new THREE.CylinderGeometry(0.62, 0.68, 0.7, 8), { u: U, y: y0 + 0.75, v: V, color: ST2 });
    k.add('stone', new THREE.CylinderGeometry(0.85, 0.45, 1.1, 8), { u: U, y: y1 - 2.3, v: V, color: ST2 });
    k.add('stone', new THREE.CylinderGeometry(0.8, 0.8, 1.6, 8), { u: U, y: y1 - 1.0, v: V, color: ST });
    const b = (i * Math.PI) / 4, sx = Math.sin(b), sz = Math.cos(b), fu = tu + sx * (ap + 0.03), fv = tv + sz * (ap + 0.03);
    k.add('stone', frame(1.9, h - 1.7, 0.55, 0.62), { u: fu, y: y0 + 0.6, v: fv, ry: b, color: ST });
    k.add('stone', frame(1.45, h - 2.3, 0.24, 0.3), { u: fu, y: y0 + 0.6, v: fv, ry: b, color: ST2 });
    k.add('plain', new THREE.ShapeGeometry(baie(1.45, h - 2.3), 8), { u: fu + sx * 0.02, y: y0 + 0.6, v: fv + sz * 0.02, ry: b, color: DARK });
    for (let j = 0; j < 9; j++) k.add('plain', new THREE.BoxGeometry(1.4, 0.07, 0.28), { u: fu + sx * 0.14, y: y0 + 1.7 + j * 0.92, v: fv + sz * 0.14, ry: b, rx: 0, color: 0x4a4b55 });
    // mâchicoulis : cinq corbeaux par pan, sous la couronne
    const ae = (TR + 0.35) * Math.cos(Math.PI / 8), l = 2 * (TR + 0.35) * Math.sin(Math.PI / 8);
    for (let j = 0; j < 5; j++) { const d = ((j + 0.5) / 5 - 0.5) * l; k.add('stone', new THREE.BoxGeometry(0.3, 1.3, 0.75), { u: tu + sx * (ae - 0.05) + sz * d, y: TH + 0.75, v: tv + sz * (ae - 0.05) - sx * d, ry: b, color: ST2 }); }
  }
  k.add('plain', oct(0.35, 0.85, 4.6), { u: tu, y: TH + 6.1, v: tv, color: 0x43474c });
  k.add('plain', new THREE.SphereGeometry(0.42, 10, 8), { u: tu, y: TH + 8.6, v: tv, color: 0x43474c });
  for (const [ry, rz, dv, dy] of [[0, 0, 0, 0.85], [0, Math.PI, 0, -0.5]]) k.add('plain', new THREE.CylinderGeometry(0.34, 0.14, 1.1, 10), { u: tu, y: TH + 9.9 + dy - 0.35, v: tv + dv, ry, rz, color: 0x43474c });
  for (const s of [-1, 1]) k.add('plain', new THREE.CylinderGeometry(0.34, 0.14, 1.2, 10), { u: tu, y: TH + 9.75, v: tv + s * 0.75, rx: s * Math.PI / 2, color: 0x43474c });
}
