// PAVILLON DE BELLECOUR (23/12/2026, demande de Polo : la salle d'arcade « inspirée de l'Office du
// tourisme, un très beau bâtiment », et plus un cube violet et bleu). Extérieur d'un pavillon du
// XIXe : soubassement, grandes baies cintrées à croisées, pilastres, entablement à denticules,
// attique, fronton sur un avant-corps à colonnes, toit de zinc à croupes et verrière. Dessin
// inventé d'après les descriptions (deux pavillons jumeaux, pierre, plain-pied, façade à fronton
// vers l'esplanade), pas une copie d'après photo.
//
// Sert deux fois : la salle d'arcade (porte ouverte) et son jumeau de l'ouest (fermé). Repère
// local : x le long de la façade, z vers la porte. Les MURS gardent leur nu à w/2 et d/2, hauteur
// 9 m : les tags posés sur l'ancienne salle s'y retrouvent. Pierre et zinc = matériaux des
// monuments (éclairés le soir) ; baies et enseigne = deux canvas maison.
import * as THREE from 'three';
import { Kit, monumentMaterials, roundShape, gableGeo, roofGeo } from './monuments.js';
import { colliderTourne } from './atelier.js';
import { withMatiere } from '../render/matieres.js';

// (pierre dorée relevée : la façade regarde le nord, elle est toujours à l'ombre)
const eclairer = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
const PIERRE = eclairer(0xf2d8a2, 1.5), CLAIR = eclairer(0xfbe9c2, 1.6), SOCLE = eclairer(0xbfae8c, 1.2), JOINT = 0xb9ab8c, BOISERIE = 0x2c4034, ZINC = 0x8b959d, LAITON = 0xc79a3c;
export const EPAIS = 0.6;

// Baie vue de la rue : le jour, reflet du ciel et rideaux ; la nuit, salle chaude derrière (émissif)
let texBaies = null;
function texturesBaie() {
  if (texBaies) return texBaies;
  const W = 256, H = 512, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [a, g] = mk(), [b, n] = mk();
  const ciel = g.createLinearGradient(0, 0, 0, H);
  ciel.addColorStop(0, '#8fa3b0'); ciel.addColorStop(0.35, '#5d6b72'); ciel.addColorStop(0.75, '#2e3331'); ciel.addColorStop(1, '#232522');
  g.fillStyle = ciel; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.10)';
  for (const [x, w] of [[30, 46], [96, 16], [150, 60]]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w - 120, H); g.lineTo(x - 120, H); g.fill(); }
  const chaud = n.createRadialGradient(W / 2, H * 0.32, 10, W / 2, H * 0.45, H * 0.62);
  chaud.addColorStop(0, '#ffe3ae'); chaud.addColorStop(0.45, '#f0a95a'); chaud.addColorStop(1, '#7a3a1c');
  n.fillStyle = chaud; n.fillRect(0, 0, W, H);
  // lustre et bornes en ombre chinoise
  n.strokeStyle = 'rgba(80,36,14,0.8)'; n.lineWidth = 4; n.beginPath(); n.moveTo(W / 2, 60); n.lineTo(W / 2, 150); n.ellipse(W / 2, 168, 46, 12, 0, 0, 7); n.stroke();
  n.fillStyle = '#fff4d2'; for (let i = -3; i <= 3; i++) { n.beginPath(); n.arc(W / 2 + i * 15, 158 + Math.abs(i) * 2, 4.5, 0, 7); n.fill(); }
  n.fillStyle = 'rgba(46,20,12,0.92)'; for (const [x, w, h] of [[18, 62, 150], [92, 66, 168], [172, 62, 150]]) n.fillRect(x, H - h, w, h);
  for (const [x, k, c] of [[27, 128, '#ff8a3c'], [102, 146, '#ffd24a'], [181, 128, '#57d18a']]) { n.fillStyle = c; n.fillRect(x, H - k, 46, 34); }
  // rideaux de velours retenus sur les côtés
  for (const [q, c1, c2] of [[g, '#5b2422', '#3a1615'], [n, '#8c2f24', '#4d1712']]) for (const s of [0, 1]) {
    q.save(); if (s) { q.translate(W, 0); q.scale(-1, 1); }
    q.fillStyle = c1; q.beginPath(); q.moveTo(0, 0); q.lineTo(78, 0); q.quadraticCurveTo(58, 200, 16, 300); q.quadraticCurveTo(30, 380, 26, H); q.lineTo(0, H); q.fill();
    q.strokeStyle = c2; q.lineWidth = 5; for (let i = 1; i < 5; i++) { q.beginPath(); q.moveTo(i * 15, 0); q.quadraticCurveTo(i * 12, 190, 6 + i * 2, 300); q.stroke(); }
    q.restore();
  }
  const T = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  return (texBaies = { jour: T(a), nuit: T(b) });
}
const uvPlein = (g) => {
  g.computeBoundingBox();
  const b = g.boundingBox, p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) - b.min.x) / (b.max.x - b.min.x); uv[i * 2 + 1] = (p.getY(i) - b.min.y) / (b.max.y - b.min.y); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
};
// arc surbaissé (anse) : demi-largeur, naissance à 0, flèche f
const anse = (hw, f, seg = 18) => { const s = new THREE.Shape(); s.moveTo(-hw, 0); for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; s.lineTo(Math.cos(a) * hw, Math.sin(a) * f); } s.closePath(); return s; };
const bague = (hw, f, e, seg = 18) => { const s = new THREE.Shape(); for (let i = 0; i <= seg; i++) { const a = Math.PI - (i / seg) * Math.PI; const q = [Math.cos(a) * (hw + e), Math.sin(a) * (f + e)]; if (i) s.lineTo(...q); else s.moveTo(...q); } for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI; s.lineTo(Math.cos(a) * hw, Math.sin(a) * f); } s.closePath(); return s; };

// plaque émaillée de l'enseigne, à lettres dorées et filet
function plaque(texte) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#1f2b24'; g.fillRect(0, 0, 1024, 160);
  g.strokeStyle = '#c9a14a'; g.lineWidth = 6; g.strokeRect(12, 12, 1000, 136); g.lineWidth = 2; g.strokeRect(24, 24, 976, 112);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 104px Georgia, "Times New Roman", serif';
  try { g.letterSpacing = '14px'; } catch { /* vieux navigateur */ }
  const or = g.createLinearGradient(0, 30, 0, 130); or.addColorStop(0, '#ffe9ad'); or.addColorStop(0.5, '#dcae4e'); or.addColorStop(1, '#a8792a');
  g.fillStyle = or; g.fillText(texte, 519, 86, 900);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// o : { x, z, yaw, w, d, h, porte (largeur), haut (hauteur du passage), ouvert, avant, flancs,
//       arriere (abscisses des baies par face), texte, nom }
export function batirPavillon(ctx, o) {
  const { x, z, yaw, w, d, h = 9, porte = 6, haut = 4, ouvert = true, avant = [], flancs = [], arriere = [], texte = '', nom = 'pavillon' } = o;
  const y0 = o.y ?? 0, co = Math.cos(yaw), si = Math.sin(yaw), t = EPAIS, HW = w / 2, HD = d / 2;
  const monde = (lx, lz) => [x + lx * co + lz * si, z - lx * si + lz * co];
  const mats = monumentMaterials(ctx), { jour, nuit } = texturesBaie();
  const matBaie = new THREE.MeshLambertMaterial({ map: jour, emissive: 0xffffff, emissiveMap: nuit, emissiveIntensity: 0, vertexColors: true });
  const matSigne = new THREE.MeshLambertMaterial({ map: texte ? plaque(texte) : null, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 });
  matSigne.emissiveMap = matSigne.map;
  const matVerre = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffbf72, emissiveIntensity: 0 });
  // pierre : celle des monuments, mais éclairée la nuit bien plus bas (à leur dose, une façade basse et
  // claire virait à l'aplat blanc) ; matériau à part, `withMatiere` reposé
  const pierre = new THREE.MeshLambertMaterial({ map: mats.stone.map, vertexColors: true, emissive: 0xffc489, emissiveMap: mats.stone.map, emissiveIntensity: 0 });
  withMatiere(pierre, 'pierre', { wall: true, size: 2.4, bump: 0.55, mix: 0.7, chroma: 0, far: 70 });
  const k = new Kit(ctx, x, z, y0, co, -si);

  // --- MURS (taguables) : boîtes au nu exact, un seul maillage -------------------------------
  const M = (u0, u1, a, b, v0, v1) => { k.box('mur', u0, u1, a, b, v0, v1, PIERRE); colliderTourne(ctx, monde, yaw, [u0, u1, y0 + a, y0 + b, v0, v1]); };
  M(-HW, HW, 0, h, -HD, -HD + t);
  M(-HW, -HW + t, 0, h, -HD + t, HD - t); M(HW - t, HW, 0, h, -HD + t, HD - t);
  M(-HW, -porte / 2, 0, h, HD - t, HD); M(porte / 2, HW, 0, h, HD - t, HD);
  M(-porte / 2, porte / 2, haut, h, HD - t, HD);
  if (!ouvert) colliderTourne(ctx, monde, yaw, [-porte / 2, porte / 2, y0, y0 + haut, HD - t, HD]);

  // --- faces : [axe, sens, nu, demi-longueur] ------------------------------------------------
  const F = { av: ['v', 1, HD, HW], ar: ['v', -1, HD, HW], est: ['u', 1, HW, HD], ouest: ['u', -1, HW, HD] };
  const pb = ([ax, s, n], key, a, b, h0, h1, d0, d1, c) => (ax === 'v' ? k.box(key, a, b, h0, h1, s * (n + d0), s * (n + d1), c) : k.box(key, s * (n + d0), s * (n + d1), h0, h1, a, b, c));
  const pg = ([ax, s, n], key, g, a, y, e, c = 0xffffff, keepUV = false) => k.add(key, g, { ...(ax === 'v' ? { u: a, v: s * (n + e) } : { u: s * (n + e), v: a }), y, ry: ax === 'v' ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2), color: c, keepUV });
  const extr = (shape, e) => new THREE.ExtrudeGeometry(shape, { depth: e, bevelEnabled: false, curveSegments: 10 });

  const BW = 2.5, APPUI = 1.0, HB = 4.35; // baie : largeur, appui, hauteur sous clé
  const baie = (f, a) => {
    const r = BW / 2, nais = APPUI + HB - r;
    pg(f, 'baie', uvPlein(new THREE.ShapeGeometry(roundShape(BW, HB), 14)), a, APPUI, 0.03, 0xffffff, true);
    // tableau en saillie : jambages, archivolte, clé, appui sur consoles
    for (const s of [-1, 1]) { pb(f, 'stone', a + s * r, a + s * (r + 0.3), APPUI, nais, 0, 0.2, CLAIR); pb(f, 'stone', a + s * r, a + s * (r + 0.36), nais - 0.12, nais + 0.08, 0, 0.26, CLAIR); }
    pg(f, 'stone', extr(bague(r, r, 0.34), 0.2), a, nais, 0, CLAIR);
    pb(f, 'stone', a - 0.19, a + 0.19, nais + r - 0.06, nais + r + 0.62, 0, 0.32, CLAIR);
    pb(f, 'stone', a - r - 0.42, a + r + 0.42, APPUI - 0.2, APPUI, 0, 0.32, CLAIR);
    for (const s of [-1, 1]) pb(f, 'stone', a + s * (r + 0.12) - 0.12, a + s * (r + 0.12) + 0.12, APPUI - 0.52, APPUI - 0.2, 0, 0.24, CLAIR);
    // menuiserie vert sombre : montants, traverses, éventail
    const bois = (a0, a1, b0, b1, e = 0.1) => pb(f, 'plain', a0, a1, b0, b1, 0.03, e, BOISERIE);
    bois(a - 0.05, a + 0.05, APPUI, nais + r - 0.03, 0.12); bois(a - r, a - r + 0.09, APPUI, nais); bois(a + r - 0.09, a + r, APPUI, nais);
    for (const y of [APPUI + 0.05, APPUI + 1.1, APPUI + 2.1, nais]) bois(a - r, a + r, y - (y === nais ? 0.07 : 0.03), y + (y === nais ? 0.07 : 0.03));
    for (const s of [-1, 1]) bois(a + s * r * 0.5 - 0.025, a + s * r * 0.5 + 0.025, APPUI, nais);
    for (const an of [0.25, 0.75]) { const g = new THREE.BoxGeometry(0.05, r - 0.05, 0.07).translate(0, r / 2, 0).rotateZ(-Math.PI / 2 + an * Math.PI); pg(f, 'plain', g, a, nais, 0.065, BOISERIE); }
  };
  const pilastre = (f, a, larg = 0.72, e = 0.16) => {
    pb(f, 'stone', a - larg / 2, a + larg / 2, 0.9, 6.42, 0, e, CLAIR);
    pb(f, 'stone', a - larg / 2 - 0.09, a + larg / 2 + 0.09, 0.9, 1.22, 0, e + 0.08, CLAIR);
    pb(f, 'stone', a - larg / 2 - 0.05, a + larg / 2 + 0.05, 5.96, 6.06, 0, e + 0.05, CLAIR);
    pb(f, 'stone', a - larg / 2 - 0.12, a + larg / 2 + 0.12, 6.2, 6.42, 0, e + 0.12, CLAIR);
    // table creuse sur le fût
    pb(f, 'stone', a - larg / 2 + 0.14, a + larg / 2 - 0.14, 1.6, 5.6, e, e + 0.03, PIERRE);
  };
  // soubassement, bandes de refends, entablement, attique ; `av` = avant-corps décalé de `s0`
  const ceinture = (f, a0, a1, s0 = 0, passage = 0) => {
    // (le soubassement s'arrête de part et d'autre de la porte)
    for (const [b0, b1] of passage ? [[a0, -passage], [passage, a1]] : [[a0, a1]]) { pb(f, 'stone', b0, b1, 0, 0.78, s0, s0 + 0.16, SOCLE); pb(f, 'stone', b0, b1, 0.78, 0.92, s0, s0 + 0.22, CLAIR); }
    pb(f, 'stone', a0, a1, 6.42, 6.78, s0, s0 + 0.14, CLAIR); pb(f, 'stone', a0, a1, 6.78, 6.86, s0, s0 + 0.2, CLAIR);
    pb(f, 'stone', a0, a1, 6.86, 7.24, s0, s0 + 0.1, PIERRE);
    pb(f, 'stone', a0, a1, 7.24, 7.34, s0, s0 + 0.24, CLAIR);
    const n = Math.max(1, Math.round((a1 - a0) / 0.36)), p = (a1 - a0) / n;
    for (let i = 0; i < n; i++) pb(f, 'stone', a0 + (i + 0.24) * p, a0 + (i + 0.76) * p, 7.34, 7.52, s0, s0 + 0.36, CLAIR);
    pb(f, 'stone', a0, a1, 7.52, 7.68, s0, s0 + 0.62, CLAIR); pb(f, 'stone', a0, a1, 7.68, 7.8, s0, s0 + 0.72, CLAIR);
  };
  const joints = (f, a0, a1) => { for (let y = 1.32; y < 6.3; y += 0.46) pb(f, 'plain', a0, a1, y, y + 0.035, 0, 0.012, JOINT); };
  const attique = (f, a0, a1, tables) => {
    pb(f, 'stone', a0, a1, 7.8, 7.98, 0, 0.1, CLAIR); pb(f, 'stone', a0 - 0.02, a1 + 0.02, 8.82, 9.06, -t - 0.04, 0.16, CLAIR);
    for (const [b0, b1] of tables) { pb(f, 'stone', b0, b1, 8.1, 8.18, 0, 0.07, CLAIR); pb(f, 'stone', b0, b1, 8.62, 8.7, 0, 0.07, CLAIR); pb(f, 'stone', b0, b0 + 0.08, 8.18, 8.62, 0, 0.07, CLAIR); pb(f, 'stone', b1 - 0.08, b1, 8.18, 8.62, 0, 0.07, CLAIR); }
  };
  const AC = porte / 2 + 1.35, SA = 0.4; // avant-corps : demi-largeur, saillie
  ceinture(F.av, -HW - 0.16, -AC); ceinture(F.av, AC, HW + 0.16);
  ceinture(F.ar, -HW - 0.16, HW + 0.16); ceinture(F.est, -HD, HD); ceinture(F.ouest, -HD, HD);
  joints(F.av, -HW, -AC); joints(F.av, AC, HW); joints(F.ar, -HW, HW); joints(F.est, -HD, HD); joints(F.ouest, -HD, HD);
  const poser = (f, L, demi) => {
    L.forEach((a) => baie(f, a));
    const bords = [-demi + 0.5, demi - 0.5];
    const S = [...L].sort((p, q) => p - q);
    for (let i = 0; i + 1 < S.length; i++) if (S[i + 1] - S[i] < 7) bords.push((S[i] + S[i + 1]) / 2);
    bords.forEach((a) => pilastre(f, a));
    attique(f, -demi - 0.1, demi + 0.1, S.map((a) => [a - 1.5, a + 1.5]));
  };
  poser(F.av, avant, HW); poser(F.ar, arriere, HW); poser(F.est, flancs, HD); poser(F.ouest, flancs, HD);

  // --- AVANT-CORPS : piles, colonnes engagées, enseigne, éventail, fronton --------------------
  for (const s of [-1, 1]) {
    const a0 = Math.min(s * porte / 2, s * AC), a1 = Math.max(s * porte / 2, s * AC), c = s * (porte / 2 + 0.68), v = HD + SA + 0.12;
    pb(F.av, 'stone', a0, a1, 0, 6.42, 0, SA, PIERRE); pb(F.av, 'stone', a0, a1, 0, 0.92, SA, SA + 0.5, SOCLE);
    k.add('stone', new THREE.LatheGeometry([[0.44, 0.92], [0.44, 1.04], [0.37, 1.1], [0.42, 1.2], [0.33, 1.28], [0.335, 2.8], [0.285, 5.72], [0.33, 5.78], [0.29, 5.86], [0.3, 5.98], [0.42, 6.12]].map(([r, y]) => new THREE.Vector2(r, y)), 20), { u: c, v, color: CLAIR });
    k.box('stone', c - 0.46, c + 0.46, 6.12, 6.42, v - 0.46, v + 0.46, CLAIR);
    colliderTourne(ctx, monde, yaw, [a0, a1, y0, y0 + 6.4, HD, HD + SA + 0.55]);
  }
  ceinture(F.av, -AC - 0.06, AC + 0.06, SA + 0.12, porte / 2);
  // (faux plafond du porche entre les piles)
  pb(F.av, 'stone', -porte / 2, porte / 2, 6.3, 6.42, 0, SA + 0.12, CLAIR);
  if (texte) {
    pb(F.av, 'plain', -porte / 2, porte / 2, haut, haut + 0.98, 0, 0.14, 0x1b241f);
    pg(F.av, 'signe', new THREE.PlaneGeometry(porte - 0.1, 0.9), 0, haut + 0.5, 0.15, 0xffffff, true);
    for (const y of [haut, haut + 0.94]) pb(F.av, 'plain', -porte / 2, porte / 2, y, y + 0.06, 0.14, 0.2, LAITON);
  }
  const yE = haut + 1.0, hE = 1.3; // éventail vitré
  pg(F.av, 'baie', uvPlein(new THREE.ShapeGeometry(anse(porte / 2 - 0.12, hE - 0.08))), 0, yE, 0.05, 0xffffff, true);
  pg(F.av, 'stone', extr(bague(porte / 2 - 0.14, hE - 0.1, 0.24), 0.22), 0, yE, 0, CLAIR);
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * Math.PI, px = Math.cos(a) * (porte / 2 - 0.2), py = Math.sin(a) * (hE - 0.14), l = Math.hypot(px, py);
    pg(F.av, 'plain', new THREE.BoxGeometry(l, 0.045, 0.06).translate(l / 2, 0, 0).rotateZ(Math.atan2(py, px)), 0, yE, 0.09, BOISERIE);
  }
  pg(F.av, 'plain', extr(anse(0.55, 0.42), 0.05), 0, yE, 0.06, BOISERIE);
  // fronton : tympan, corniches rampantes, médaillon doré
  const FL = 2 * AC + 1.5, FH = 1.95, yF = 7.8;
  pg(F.av, 'stone', gableGeo(FL - 0.9, FH - 0.32, 1.1), 0, yF, SA - 0.1, PIERRE);
  const pente = Math.atan2(FH, FL / 2), lr = Math.hypot(FH, FL / 2);
  for (const s of [-1, 1]) pg(F.av, 'stone', new THREE.BoxGeometry(lr + 0.2, 0.3, 1.5).translate(0, 0.02, 0).rotateZ(-s * pente), s * FL / 4, yF + FH / 2, SA + 0.12, CLAIR);
  pb(F.av, 'stone', -AC, AC, 7.8, 9.2, -t, SA - 0.5, PIERRE); // (raccord du fronton à l'attique)
  pg(F.av, 'stone', new THREE.TorusGeometry(0.62, 0.09, 8, 28), 0, yF + 0.76, SA + 0.47, CLAIR);
  pg(F.av, 'gold', new THREE.CylinderGeometry(0.56, 0.56, 0.05, 28).rotateX(Math.PI / 2), 0, yF + 0.76, SA + 0.46, LAITON);
  o.medaillon?.((g, a, y, e, c) => pg(F.av, 'stone', g, a, yF + 0.76 + y, SA + 0.49 + e, c));
  for (const s of [-1, 1]) k.add('stone', new THREE.LatheGeometry([[0.26, 0], [0.26, 0.12], [0.12, 0.2], [0.14, 0.3], [0.36, 0.62], [0.38, 0.78], [0.3, 0.86], [0.16, 0.9], [0.1, 1.02], [0.0001, 1.14]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { u: s * (HW - 0.35), y: 9.06, v: HD - 0.35, color: CLAIR });
  for (const s of [-1, 1]) k.add('stone', new THREE.LatheGeometry([[0.26, 0], [0.26, 0.12], [0.12, 0.2], [0.14, 0.3], [0.36, 0.62], [0.38, 0.78], [0.3, 0.86], [0.16, 0.9], [0.1, 1.02], [0.0001, 1.14]].map(([r, y]) => new THREE.Vector2(r, y)), 14), { u: s * (HW - 0.35), y: 9.06, v: -HD + 0.35, color: CLAIR });
  if (!ouvert) { // vantaux de chêne à panneaux
    pb(F.av, 'plain', -porte / 2, porte / 2, 0, haut, -0.25, -0.16, 0x4a3524);
    for (const s of [-1, 1]) for (const q of [0.06, 1.5]) for (const [b0, b1] of [[0.25, 1.2], [1.4, 3.7]]) pb(F.av, 'plain', s * (q + 0.1), s * (q + 1.25), b0, b1, -0.16, -0.1, 0x5d4530);
    pb(F.av, 'gold', -0.5, -0.42, 1.2, 1.5, -0.1, -0.04, LAITON); pb(F.av, 'gold', 0.42, 0.5, 1.2, 1.5, -0.1, -0.04, LAITON);
  }

  // --- TOITURE : zinc à croupes, couvre-joints, verrière, épis -------------------------------
  const TL = w - 1.1, TW = d - 1.1, TH = TW * 0.24, croupe = TW * 0.5;
  k.box('slate', -HW + 0.3, HW - 0.3, 8.6, 8.72, -HD + 0.3, HD - 0.3, 0x747d84);
  k.add('slate', roofGeo(TL, TW, TH, croupe), { y: 8.72, color: ZINC });
  const long = Math.atan2(TH, TW / 2), lp = Math.hypot(TH, TW / 2), fait = TL / 2 - croupe;
  for (let u = -fait; u <= fait + 0.01; u += (2 * fait) / Math.max(1, Math.round(fait / 0.42))) for (const s of [-1, 1]) {
    if (Math.abs(u) < fait * 0.62 + 0.2) k.add('slate', new THREE.BoxGeometry(0.05, 0.06, lp * 0.62).rotateX(s * long), { u, y: 8.74 + TH * 0.31, v: s * TW / 2 * 0.69, color: 0x7c868e });
    else k.add('slate', new THREE.BoxGeometry(0.05, 0.06, lp).rotateX(s * long), { u, y: 8.75 + TH / 2, v: s * TW / 4, color: 0x7c868e });
  }
  // verrière à deux pans sur le faîtage
  const VL = fait * 1.24, VW = TW * 0.32, yV = 8.72 + TH * (1 - 0.32) - 0.05;
  k.box('plain', -VL / 2, VL / 2, yV, yV + 0.62, -VW / 2, VW / 2, BOISERIE);
  k.add('verre', roofGeo(VL + 0.3, VW + 0.3, VW * 0.42, 0), { y: yV + 0.62, color: 0xb9cbd0 });
  const pv = Math.atan2(VW * 0.42, VW / 2 + 0.15), lv = Math.hypot(VW * 0.42, VW / 2 + 0.15), nv = Math.round(VL / 0.62);
  for (let i = 0; i <= nv; i++) for (const s of [-1, 1]) k.add('plain', new THREE.BoxGeometry(0.045, 0.07, lv).rotateX(s * pv), { u: -VL / 2 - 0.15 + ((VL + 0.3) * i) / nv, y: yV + 0.64 + VW * 0.21, v: s * (VW / 4 + 0.075), color: BOISERIE });
  k.box('plain', -VL / 2 - 0.2, VL / 2 + 0.2, yV + 0.6 + VW * 0.42, yV + 0.74 + VW * 0.42, -0.06, 0.06, BOISERIE);
  for (const s of [-1, 1]) k.add('gold', new THREE.LatheGeometry([[0.1, 0], [0.16, 0.1], [0.05, 0.22], [0.13, 0.42], [0.04, 0.6], [0.0001, 1.35]].map(([r, y]) => new THREE.Vector2(r, y)), 10), { u: s * fait, y: 8.72 + TH - 0.06, color: LAITON });
  colliderTourne(ctx, monde, yaw, [-HW - 0.3, HW + 0.3, y0 + 8.6, y0 + 9.05, -HD - 0.3, HD + 0.3], 5);
  for (const e of [0.3, 0.6]) colliderTourne(ctx, monde, yaw, [-TL / 2 + croupe * e, TL / 2 - croupe * e, y0 + 9, y0 + 8.72 + TH * e, -TW / 2 * (1 - e), TW / 2 * (1 - e)], 5);

  const g = k.build({ ...mats, stone: pierre, mur: pierre, baie: matBaie, signe: matSigne, verre: matVerre }, nom, 0.6);
  g.traverse((m) => { if (m.isMesh) m.userData.noTile = true; });
  // le premier maillage est celui des murs (première pièce posée) : lui seul reçoit les tags
  const murs = g.children[0];
  murs.name = `${nom}-murs`; murs.userData.taggable = true; ctx.taggables?.push(murs);
  ctx.updatables.push(() => {
    const n = ctx.env?.night ?? 0;
    matBaie.emissiveIntensity = Math.max(0, n - 0.12) * (ouvert ? 0.95 : 0.4);
    pierre.emissiveIntensity = Math.max(0, n - 0.2) * 0.13;
    matSigne.emissiveIntensity = 0.12 + n * 0.75;
    matVerre.emissiveIntensity = n * (ouvert ? 0.55 : 0.15);
  });
  return { groupe: g, monde, murs };
}
