// LES GARES DE LA VALLÉE (24/12/2026, demandes de Polo : arriver en gare de
// Chamonix à bord du train, « le train qui va jusqu'au Montenvers ») :
//   - CHAMONIX-MONT-BLANC : quai couvert entre les deux voies, devant la vraie
//     gare (emprise OSM) ; train pour Lyon (trainVoyage.js) ;
//   - TRAIN DU MONTENVERS : la vraie voie à crémaillère (OSM, 5 km, 1 041 →
//     1 913 m), ses tunnels et ses viaducs ; on monte à bord (~3 min, SAUT
//     maintenu : plus vite) ;
//   - MONTENVERS : quai-terrasse au bord du vide, au-dessus de la mer de Glace.
// Rames à quai vues de dehors : rames.js. Tout est repéré sur les données :
// carte sans ces lignes = rien.
import * as THREE from 'three';
import { chainTracks, arc } from './tram.js';
import { Maille, bruit3 } from './aiguilleOutils.js';
import { creerTrain, creerLiaison, profilVoie, tubeVoie } from './trainVoyage.js';
import { rame } from './rames.js';

const ACIER = [0.27, 0.3, 0.33], BETON = [0.52, 0.51, 0.48], PIERRE = [0.42, 0.4, 0.37], CLAIR = [0.74, 0.73, 0.7], JAUNE = [0.85, 0.62, 0.05], BOIS = [0.33, 0.2, 0.11], NOIR = [0.05, 0.05, 0.055], TOIT = [0.24, 0.25, 0.27];

const milieu = (p) => { let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; } return [x / (p.length / 2), z / (p.length / 2)]; };
/** Auvents et abris de quai d'OSM remplacés ici par de vraies marquises (montagne.js en faisait des chalets). */
export function toitDeQuai(data, b) {
  if (b.k === 'train_station') return false;
  if (b.k !== 'roof') { // abri tout en longueur : moins de 4,5 m de large
    if (b.p.length > 10) return false;
    let m = 1e9;
    for (let i = 0; i + 3 < b.p.length; i += 2) m = Math.min(m, Math.hypot(b.p[i + 2] - b.p[i], b.p[i + 3] - b.p[i + 1]));
    if (m > 4.5) return false;
  }
  const [x, z] = milieu(b.p), g = (data.buildings ?? []).filter((o) => o.k === 'train_station' && /Chamonix/.test(o.n ?? ''));
  return g.some((o) => { const q = milieu(o.p); return Math.hypot(q[0] - x, q[1] - z) < 45; });
}

export function buildGaresCham(ctx, { data, H, notify }) {
  const gareB = (re) => (data.buildings ?? []).find((b) => b.k === 'train_station' && re.test(b.n ?? ''));
  const ligne = (re) => {
    const ways = (data.rails ?? []).filter((r) => re.test(r.n ?? ''));
    const pts = chainTracks(ways).sort((p, q) => arc(q).L - arc(p).L)[0];
    return pts ? { a: arc(pts), ways } : null;
  };
  const GM = gareB(/Mont-Blanc/), GT = gareB(/Montenvers/), LM = ligne(/Saint-Gervais/), LT = ligne(/Montenvers/);
  if (!GM || !LM) return null;
  const scene = ctx.scene, ext = new Maille(), cols = ctx.colliders;
  const groupe = new THREE.Group();
  groupe.name = 'gares-cham';
  // voie(d) : d = 0 au milieu du quai, dans le sens `s` de l'arc
  const voieDe = (L, s0, s, prof) => ({ at: (d) => { const q = s0 + s * d; if (q >= 0 && q <= L.a.L) return L.a.at(q); const b = q < 0 ? 0 : L.a.L, i = q < 0 ? 4 : L.a.L - 4, [x, z] = L.a.at(b), [x1, z1] = L.a.at(i), l = Math.hypot(x - x1, z - z1) || 1, e = q < 0 ? -q : q - L.a.L; return [x + ((x - x1) / l) * e, z + ((z - z1) / l) * e]; }, y: (d) => prof.y(s0 + s * d) + 0.12 });
  const repere = (voie, d) => { const [ax, az] = voie.at(d - 3), [bx, bz] = voie.at(d + 3), l = Math.hypot(bx - ax, bz - az) || 1, [x, z] = voie.at(d); return { x, z, tx: (bx - ax) / l, tz: (bz - az) / l, y: voie.y(d) }; };
  // point à `e` m de l'axe (e > 0 : à droite quand on regarde vers d croissant)
  const P = (voie, d, e, y = 0) => { const r = repere(voie, d); return [r.x - r.tz * e, r.y + y, r.z + r.tx * e]; };
  const mur = (a, b, y0, y1) => cols.push({ minX: Math.min(a[0], b[0]) - 0.3, maxX: Math.max(a[0], b[0]) + 0.3, minZ: Math.min(a[2], b[2]) - 0.3, maxZ: Math.max(a[2], b[2]) + 0.3, minY: y0, maxY: y1, seg: [a[0], a[2], b[0], b[2]] });

  // ---------- quais praticables : bandes le long d'une voie
  const quais = [];
  function quai(voie, d0, d1, e0, e1, { top = 0.62, jupe = 1.2, dalle = CLAIR, sol = BETON, soutien = PIERRE } = {}) {
    const n = Math.max(1, Math.ceil((d1 - d0) / 6)), s = e1 > e0 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const a = d0 + ((d1 - d0) * k) / n, b = d0 + ((d1 - d0) * (k + 1)) / n;
      const Q = (d, e, y = top) => P(voie, d, e, y), G = (d, e) => { const q = P(voie, d, e); return [q[0], Math.min(H(q[0], q[2]) - 0.5, q[1] + top - jupe), q[2]]; };
      const bande = (u, v, c, y = top) => { const q = [Q(a, u, y), Q(b, u, y), Q(b, v, y), Q(a, v, y)]; if (s > 0) q.reverse(); ext.quad(...q, c); };
      bande(e0, e0 + s * 0.32, dalle); bande(e0 + s * 0.32, e0 + s * 0.42, JAUNE);
      // grandes dalles, chacune sa nuance
      const e2 = e0 + s * 0.42, m = Math.max(1, Math.round(Math.abs(e1 - e2) / 1.5)), h = Math.max(1, Math.round((b - a) / 1.5));
      for (let i = 0; i < m; i++) for (let j = 0; j < h; j++) {
        const u = e2 + ((e1 - e2) * i) / m, v = e2 + ((e1 - e2) * (i + 1)) / m, d = a + ((b - a) * j) / h, f = a + ((b - a) * (j + 1)) / h, l = 0.88 + 0.24 * bruit3(d * 3.7, u * 5.3, k, 3);
        const q = [Q(d, u), Q(f, u), Q(f, v), Q(d, v)]; if (s > 0) q.reverse(); ext.quad(...q, sol.map((c) => c * l));
      }
      for (const [e, dir] of [[e0, -s], [e1, s]]) { const q = [Q(a, e), Q(b, e), G(b, e), G(a, e)]; if (dir > 0) q.reverse(); ext.quad(...q, soutien); }
    }
    for (const d of [d0, d1]) { const q = [P(voie, d, e0, top), P(voie, d, e1, top)], b = q.map((p) => [p[0], Math.min(H(p[0], p[2]) - 0.5, p[1] - jupe), p[2]]); ext.quad(q[0], q[1], b[1], b[0], soutien); ext.quad(q[1], q[0], b[0], b[1], soutien); }
    const cx = P(voie, (d0 + d1) / 2, (e0 + e1) / 2);
    quais.push({ voie, d0, d1, e0: Math.min(e0, e1), e1: Math.max(e0, e1), top, x: cx[0], z: cx[2], r: (d1 - d0) / 2 + Math.abs(e1 - e0) });
  }
  // plate-forme de la voie en gare : ballast au niveau du train, deux rails
  function plateforme(voie, d0, d1) {
    const n = Math.ceil((d1 - d0) / 5);
    for (let k = 0; k < n; k++) {
      const a = d0 + ((d1 - d0) * k) / n, b = d0 + ((d1 - d0) * (k + 1)) / n, q = [P(voie, a, 1.75, 0.1), P(voie, b, 1.75, 0.1), P(voie, b, -1.75, 0.1), P(voie, a, -1.75, 0.1)];
      ext.quad(...q, [0.31, 0.29, 0.26]);
      for (const e of [-1.75, 1.75]) { const u = [P(voie, a, e, 0.1), P(voie, b, e, 0.1)], g = u.map((p) => [p[0], Math.min(H(p[0], p[2]) - 0.4, p[1] - 0.3), p[2]]), w = [u[0], u[1], g[1], g[0]]; ext.quad(...(e > 0 ? w.reverse() : w), PIERRE); }
      for (const e of [-0.55, 0.55]) ext.barre(P(voie, a, e, 0.17), P(voie, b, e, 0.17), 0.09, [0.2, 0.19, 0.18]);
    }
  }
  const dansQuai = (q, x, z) => { // abscisse et écart, par quelques projections
    if (Math.hypot(x - q.x, z - q.z) > q.r) return null;
    let d = (q.d0 + q.d1) / 2;
    for (let k = 0; k < 4; k++) { const r = repere(q.voie, d); d += (x - r.x) * r.tx + (z - r.z) * r.tz; d = Math.max(q.d0 - 1, Math.min(q.d1 + 1, d)); }
    const r = repere(q.voie, d), e = -(x - r.x) * r.tz + (z - r.z) * r.tx;
    return d >= q.d0 && d <= q.d1 && e >= q.e0 && e <= q.e1 ? r.y + q.top : null;
  };
  // marquise : poteaux au milieu, deux pans légèrement relevés, sous-face claire
  function marquise(voie, d0, d1, e, demi, h = 3.7) {
    const n = Math.ceil((d1 - d0) / 6);
    for (let k = 0; k < n; k++) {
      const a = d0 + ((d1 - d0) * k) / n, b = d0 + ((d1 - d0) * (k + 1)) / n;
      for (const s of [-1, 1]) {
        const q = [P(voie, a, e, h), P(voie, b, e, h), P(voie, b, e + s * demi, h + 0.42), P(voie, a, e + s * demi, h + 0.42)], u = q.map((p) => [p[0], p[1] + 0.16, p[2]]);
        if (s > 0) { ext.quad(...q, [0.6, 0.5, 0.38]); ext.quad(u[3], u[2], u[1], u[0], TOIT); } else { ext.quad(q[3], q[2], q[1], q[0], [0.6, 0.5, 0.38]); ext.quad(...u, TOIT); }
        const r = [q[2], q[3], u[3], u[2]]; ext.quad(...(s < 0 ? r : r.reverse()), ACIER);
      }
    }
    for (let d = d0 + 4; d < d1 - 2; d += 10) {
      const p = P(voie, d, e, 0.6), t = P(voie, d, e, h);
      ext.barre(p, t, 0.2, ACIER);
      for (const s of [-1, 1]) ext.barre([t[0], t[1] - 0.9, t[2]], P(voie, d, e + s * demi * 0.7, h + 0.26), 0.09, ACIER);
      cols.push({ minX: p[0] - 0.16, maxX: p[0] + 0.16, minZ: p[2] - 0.16, maxZ: p[2] + 0.16, minY: p[1], maxY: p[1] + 3, obb: [p[0], p[2], 0, 0.16, 0.16] }); // (obb : jamais posé sur son sommet)
    }
    for (let d = d0 + 9; d < d1 - 4; d += 20) { // bancs de mélèze, dos à dos
      const r = repere(voie, d), a = Math.atan2(r.tx, r.tz), p = P(voie, d, e, 0.62);
      for (const [y, w] of [[0.46, 0.44], [0.8, 0.05]]) ext.boite(p[0], p[1] + y, p[2], w, y > 0.6 ? 0.42 : 0.07, 2, BOIS, a);
      for (const k of [-0.75, 0.75]) ext.boite(p[0] + r.tx * k, p[1] + 0.22, p[2] + r.tz * k, 0.4, 0.44, 0.07, ACIER, a);
      cols.push({ minX: p[0] - 1.1, maxX: p[0] + 1.1, minZ: p[2] - 1.1, maxZ: p[2] + 1.1, minY: p[1], maxY: p[1] + 0.5, obb: [p[0], p[2], a, 1, 0.25] });
    }
  }
  const panneau = (voie, d, e, texte, h = 2.95, l = 4.4) => { // nom de la gare, lu des deux côtés
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#17407c'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.fillRect(0, 116, 1024, 12);
    g.textAlign = 'center'; g.textBaseline = 'middle'; let t = 78; do g.font = `700 ${t}px system-ui, sans-serif`; while (g.measureText(texte).width > 960 && (t -= 4) > 30);
    g.fillText(texte, 512, 62);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const r = repere(voie, d), p = P(voie, d, e, h), mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, l / 8), mat); m.position.set(p[0] - r.tz * 0.04 * s, p[1], p[2] + r.tx * 0.04 * s); m.rotation.y = Math.atan2(-r.tz * s, r.tx * s); groupe.add(m); }
    for (const k of [-l * 0.42, l * 0.42]) ext.barre([p[0] + r.tx * k, p[1] + l / 16, p[2] + r.tz * k], [p[0] + r.tx * k, p[1] + 1, p[2] + r.tz * k], 0.05, ACIER);
  };
  // tête de tunnel en pierre, galerie qui dépasse un peu, fond noir (caché à bord)
  const fonds = [];
  function tete(voie, d, s, long = 12) { // s : sens où l'on s'enfonce
    const r = repere(voie, d), a = Math.atan2(r.tx, r.tz), B = (e, y, t, w, h, l, c) => ext.boite(r.x - r.tz * e + r.tx * t * s, r.y + y, r.z + r.tx * e + r.tz * t * s, w, h, l, c, a);
    for (const e of [-3.25, 3.25]) { B(e, 2.2, 0.5, 1.5, 6.8, 1.6, PIERRE); B(e * 1.35, 0.9, -0.9, 0.6, 4.2, 3.2, PIERRE); }
    B(0, 6.05, 0.5, 8, 1.7, 1.6, PIERRE); B(0, 7.02, 0.4, 8.6, 0.28, 2, CLAIR);
    for (let k = -4; k <= 4; k++) { const t = (k / 9) * Math.PI, x = Math.sin(t) * 2.72, y = 2.5 + Math.cos(t) * 2.78; B(x, y, -0.36, 0.42, 0.42, 0.24, CLAIR); }
    for (const e of [-3, 3]) B(e, 2.2, long / 2, 1, 5.4, long, PIERRE);
    B(0, 5.55, long / 2, 7, 0.9, long, PIERRE);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(6, 6.4), new THREE.MeshBasicMaterial({ color: 0x040506, side: THREE.DoubleSide, fog: false }));
    f.position.set(r.x + r.tx * s * 2.2, r.y + 2.6, r.z + r.tz * s * 2.2); f.rotation.y = a;
    groupe.add(f); fonds.push(f);
  }
  // viaduc de pierre à arches, sous une voie tendue entre deux bords
  function viaduc(voie, d0, d1) {
    const L = d1 - d0, n = Math.max(1, Math.round(L / 11)), w = 2.1, pas = L / n, ep = 1.7, R = pas / 2 - ep / 2;
    const fond = (d) => { const q = P(voie, d, 0); return Math.min(H(q[0], q[2]) - 1.5, q[1] - 2.2); };
    for (let k = 0; k < n; k++) {
      const c = d0 + (k + 0.5) * pas, N = 8;
      for (let i = 0; i < N; i++) {
        const u0 = -pas / 2 + (pas * i) / N, u1 = -pas / 2 + (pas * (i + 1)) / N;
        const bas = (u) => { const q = P(voie, c + u, 0), sol = fond(c + u); if (Math.abs(u) >= R) return sol; return Math.max(sol, q[1] - 1.15 - (R - Math.sqrt(Math.max(0, R * R - u * u)))); };
        const [y0, y1] = [bas(u0), bas(u1)], A = P(voie, c + u0, 0), B = P(voie, c + u1, 0);
        for (const s of [-1, 1]) {
          const a = P(voie, c + u0, s * w), b = P(voie, c + u1, s * w), q = [[a[0], y0, a[2]], [b[0], y1, b[2]], [b[0], B[1] - 0.05, b[2]], [a[0], A[1] - 0.05, a[2]]];
          ext.quad(...(s > 0 ? q : q.reverse()), PIERRE);
        }
        const a = P(voie, c + u0, -w), b = P(voie, c + u1, -w), e = P(voie, c + u1, w), f = P(voie, c + u0, w);
        ext.quad([b[0], y1, b[2]], [e[0], y1, e[2]], [f[0], y0, f[2]], [a[0], y0, a[2]], [0.3, 0.29, 0.27]);
        ext.quad([f[0], A[1] - 0.05, f[2]], [e[0], B[1] - 0.05, e[2]], [b[0], B[1] - 0.05, b[2]], [a[0], A[1] - 0.05, a[2]], [0.36, 0.33, 0.29]);
        for (const s of [-1, 1]) { const p = P(voie, c + u0, s * (w - 0.12), 0.5), q = P(voie, c + u1, s * (w - 0.12), 0.5); ext.barre(p, q, 0.24, CLAIR); }
      }
    }
  }
  const garde = (pts) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.6)); for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t; ext.barre([x, y, z], [x, y + 1.1, z], 0.07, ACIER); } for (const [h, e] of [[1.12, 0.1], [0.74, 0.035], [0.4, 0.035]]) ext.barre([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], e, h > 1 ? BOIS : ACIER); mur(a, b, Math.min(a[1], b[1]) - 0.5, Math.max(a[1], b[1]) + 1.14); } };

  const train = creerTrain(ctx);
  const rames = [];
  const poserRame = (voie, d, o) => {
    const r = rame(voie, d, o);
    groupe.add(r.groupe); rames.push(r);
    for (const [x, z, yaw, hl, hw, y] of r.boites) cols.push({ minX: x - hl, maxX: x + hl, minZ: z - hl, maxZ: z + hl, minY: y, maxY: y + 3.6, obb: [x, z, yaw, hl, hw] });
    return r;
  };

  // ================= Chamonix-Mont-Blanc
  const [gx, gz] = milieu(GM.p), [sM] = LM.a.project(gx, gz), profM = profilVoie(LM.a, H, LM.ways);
  const versAval = LM.a.at(sM + 600)[0] < LM.a.at(sM)[0] ? 1 : -1; // la vallée descend vers l'ouest : vers Lyon
  const vM = voieDe(LM, sM, versAval, profM), r0 = repere(vM, 0);
  const cM = Math.sign(-(gx - r0.x) * r0.tz + (gz - r0.z) * r0.tx) || 1; // côté de la gare
  quai(vM, -46, 46, cM * 1.62, cM * 8.2);
  marquise(vM, -44, 44, cM * 4.9, 3);
  for (const d of [-26, 26]) panneau(vM, d, cM * 4.9, 'CHAMONIX-MONT-BLANC');
  const RM = poserRame(vM, 0, { n: 3, livree: 'vallee', nom: 'rame-vallee' });
  const D = 2750;
  tete(vM, D, 1, 42);
  const quaiM = P(vM, -5, cM * 3.4, 0.65); // entre deux poteaux de la marquise
  const capM = Math.atan2(-(-r0.tz * cM), -(r0.tx * cM)); // dos au train
  const liaison = creerLiaison(ctx, train, {
    voie: vM, D, ville: null, ici: 'Chamonix-Mont-Blanc', la: 'Lyon-Part-Dieu', tissu: 0x7d2027,
    // vers Chamonix le Mont Blanc est à droite de la marche ; au retour, à gauche
    cote: -1, vmax: 33,
    infos: ['🏙️ Retour à Lyon : tags, arène, bornes d’arcade, avions…', '🥖 3 h 40 de train en vrai, avec un changement à Saint-Gervais. Ici, on a un très long tunnel.', '🏔️ Le relief que tu viens de voir est le vrai (IGN).'],
    quai: () => [quaiM, capM],
    surRoute: (on) => { RM.groupe.visible = !on; for (const f of fonds) f.visible = !on; },
  });
  ctx.interactables.push({ x: quaiM[0], z: quaiM[2], y: quaiM[1] + 1.2, r: 24, label: 'E — 🚆 Train pour Lyon (Part-Dieu)', when: () => !train.T, action: () => liaison.partir() });
  ctx.pois?.push({ id: 'gare-chamonix', nom: 'Gare de Chamonix · train pour Lyon', emoji: '🚆', x: quaiM[0], z: quaiM[2] });

  // ================= Montenvers – mer de Glace
  let montenvers = null;
  if (GT && LT) {
    const [tx, tz] = milieu(GT.p), [sB] = LT.a.project(tx, tz);
    const haut = H(...LT.a.at(0)) > H(...LT.a.at(LT.a.L)) ? 0 : LT.a.L, s = haut ? 1 : -1; // vers le sommet
    const prof = profilVoie(LT.a, H, LT.ways, 3), LG = Math.abs(haut - sB), dH = LG - 62; // tête de ligne : 62 m avant le heurtoir
    // les deux gares sont à plat
    const plat = (d) => { const f = (c, w) => { const k = Math.max(0, Math.min(1, (w + 40 - Math.abs(d - c)) / 40)); return k * k * (3 - 2 * k); }; return [f(0, 26), f(dH, 40)]; };
    const brut = voieDe(LT, sB, s, prof), sommet = (c, w) => { let m = -1e9; for (let d = c - w; d <= c + w; d += 4) m = Math.max(m, H(...brut.at(d))); return m + 0.2; }, yB = sommet(0, 22), yH = sommet(dH, 34); // (jamais le relief au-dessus de la voie à quai)
    const vT = { at: brut.at, y: (d) => { const [a, b] = plat(d); return brut.y(d) * (1 - a) * (1 - b) + yB * a + yH * b; } };
    // en bas : quai du côté de la gare, toit ouvert au-dessus
    const rb = repere(vT, 0), cT = Math.sign(-(tx - rb.x) * rb.tz + (tz - rb.z) * rb.tx) || 1;
    quai(vT, -20, 20, cT * 1.6, cT * 5.6); marquise(vT, -18, 18, cT * 3.8, 2.6);
    panneau(vT, 6, cT * 3.8, 'MONTENVERS – MER DE GLACE');
    const R1 = poserRame(vT, 0, { n: 2, L: 14.6, livree: 'glace', nom: 'rame-montenvers' });
    // en haut : quai-terrasse côté vide
    const rh = repere(vT, dH), pente = (e) => H(rh.x - rh.tz * e, rh.z + rh.tx * e), cH = pente(24) < pente(-24) ? 1 : -1, W = 15;
    quai(vT, dH - 34, dH + 34, cH * 1.6, cH * W, { top: 0.62, soutien: PIERRE, sol: [0.47, 0.455, 0.42] });
    plateforme(vT, dH - 44, dH + 44); plateforme(vT, -24, 24);
    const bord = []; for (let d = dH - 33.6; d <= dH + 33.7; d += 8.4) bord.push(P(vT, d, cH * (W - 0.3), 0.62));
    garde([P(vT, dH - 33.7, cH * 3, 0.62), ...bord, P(vT, dH + 33.7, cH * 3, 0.62)]);
    marquise(vT, dH - 16, dH + 16, cH * 3.9, 2.5);
    panneau(vT, dH - 6, cH * 3.9, 'MONTENVERS 1 913 m');
    const R2 = poserRame(vT, dH, { n: 2, L: 14.6, livree: 'glace', nom: 'rame-montenvers-haut' });
    // tunnels et viaducs de la vraie ligne
    const tubes = [];
    for (const g of prof.plages) {
      const a = (g.s0 - sB) * s, b = (g.s1 - sB) * s, d0 = Math.min(a, b), d1 = Math.max(a, b);
      if (d1 < 30 || d0 > dH - 45) continue;
      if (g.t && d1 - d0 > 12) { const t = tubeVoie(vT, d0, d1); t.visible = false; groupe.add(t); tubes.push({ d0, d1, t }); tete(vT, d0, 1, Math.min(9, (d1 - d0) / 2)); tete(vT, d1, -1, Math.min(9, (d1 - d0) / 2)); } else if (g.b && d1 - d0 > 20) viaduc(vT, d0, d1);
    }
    const aBord = (on) => { R1.groupe.visible = R2.groupe.visible = !on; for (const f of fonds) f.visible = !on; for (const t of tubes) t.t.visible = on; };
    const alt = (y) => `${Math.round(y).toLocaleString('fr-FR')} m`;
    const monter = (up) => {
      if (train.T || ctx.isDriving?.()) return;
      const fin = up ? dH : 0;
      aBord(true);
      let ecrit = 0;
      const T = train.embarquer({
        voie: vT, sens: up ? 1 : -1, d: up ? 0 : dH, fin, vmax: 25, acc: 0.9, frein: 1.2, attente: 2.2, tissu: 0x7d2027, cote: up ? -1 : 1, regard: [up ? 0.75 : -0.75, -0.06],
        abandon: () => aBord(false),
        pas(dt) {
          T.sombre = tubes.some((t) => T.d > t.d0 + 6 && T.d < t.d1 - 6);
          if ((ecrit -= dt) < 0 && T.etat === 'route') { ecrit = 1.5; train.ecrire(up ? 'Montenvers – mer de Glace' : 'Chamonix', `Altitude ${alt(vT.y(T.d))} · crémaillère · pente ${Math.round(Math.abs(vT.y(T.d + 10) - vT.y(T.d - 10)) * 5)} %`); }
        },
        arret() { ctx.notify?.(up ? '🚉 Montenvers, 1 913 m. La mer de Glace est sous la terrasse, les Drus en face. E ou avance pour descendre.' : '🚉 Chamonix ! E ou avance pour descendre.', 8000); },
        descendre() {
          const V = up ? dH : 0, c = up ? cH : cT, p = P(vT, V, c * (up ? 7.5 : 3), 0.65), r = repere(vT, V);
          aBord(false); train.debarquer(p, Math.atan2(r.tz * c, -r.tx * c));
        },
      });
      ctx.notify?.(up ? '🚂 Train du Montenvers : 5 km de crémaillère, 870 m de montée. SAUT maintenu : plus vite.' : '🚂 On redescend à Chamonix. SAUT maintenu : plus vite.', 6500);
    };
    const pb = P(vT, 0, cT * 3.4, 0.65), ph = P(vT, dH, cH * 4.2, 0.65);
    ctx.interactables.push(
      { x: pb[0], z: pb[2], y: pb[1] + 1.2, r: 13, label: 'E — 🚂 Train du Montenvers → mer de Glace (1 913 m)', when: () => !train.T, action: () => monter(true) },
      { x: ph[0], z: ph[2], y: ph[1] + 1.2, y0: ph[1] - 2, y1: ph[1] + 5, r: 9, label: 'E — 🚂 Redescendre à Chamonix', when: () => !train.T, action: () => monter(false) },
    );
    // table de lecture au bord : où l'on est, sans jargon
    const pl = P(vT, dH + 14, cH * (W - 1.4), 0.62);
    ext.boite(pl[0], pl[1] + 0.5, pl[2], 0.3, 1, 0.3, ACIER); ext.boite(pl[0], pl[1] + 1.04, pl[2], 1.3, 0.08, 0.9, CLAIR, Math.atan2(rh.tx, rh.tz));
    ctx.interactables.push({ x: pl[0], z: pl[2], y: pl[1] + 1.1, y0: pl[1] - 1, y1: pl[1] + 3, r: 2.4, label: 'E — 🧭 La mer de Glace', action: () => ctx.notify?.('🧊 La mer de Glace : 12 km de glace, des hauts bassins jusqu’à la langue, près de 200 m d’épaisseur. Au XIXe siècle elle descendait jusqu’aux hameaux de la vallée ; elle s’affaisse d’année en année. Le train, lui, monte ici depuis 1909.', 12000) });
    ctx.pois?.push({ id: 'train-montenvers', nom: 'Train du Montenvers · mer de Glace', emoji: '🚂', x: pb[0], z: pb[2] }, { id: 'montenvers', nom: 'Montenvers · terrasse de la mer de Glace', emoji: '🧊', x: ph[0], z: ph[2] });
    montenvers = { voie: vT, dH, monter, bas: pb, haut: ph, cH, terrasse: { x: P(vT, dH, cH * 11)[0], y: ph[1], z: P(vT, dH, cH * 11)[2], ry: Math.atan2(rh.tz * cH, -rh.tx * cH) }, tubes: tubes.length, prof };
  }

  const g = ext.geo(), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const M = new THREE.Mesh(g, mat);
  M.name = 'gares-bati'; M.castShadow = M.receiveShadow = true;
  groupe.add(M);
  scene.add(groupe);

  // ni épicéa sur les voies de la vallée, ni sur les quais
  if (ctx.montagne) {
    const cases = new Map(), C8 = 12, cle = (i, j) => (i + 4000) * 8192 + j + 4000;
    for (const r of data.rails ?? []) if (!r.t) for (let i = 0; i + 3 < r.p.length; i += 2) {
      const g = r.p.slice(i, i + 4), i0 = Math.floor((Math.min(g[0], g[2]) - 6) / C8), i1 = Math.floor((Math.max(g[0], g[2]) + 6) / C8), j0 = Math.floor((Math.min(g[1], g[3]) - 6) / C8), j1 = Math.floor((Math.max(g[1], g[3]) + 6) / C8);
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) { const k = cle(a, b); (cases.get(k) ?? cases.set(k, []).get(k)).push(g); }
    }
    const deja = ctx.montagne.sansArbres;
    ctx.montagne.sansArbres = (x, z) => {
      for (const [ax, az, bx, bz] of cases.get(cle(Math.floor(x / C8), Math.floor(z / C8))) ?? []) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < 30) return true;
      }
      return quais.some((q) => dansQuai(q, x, z) != null) || !!deja?.(x, z);
    };
  }
  const avant = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    const h = avant(x, z), y = ctx.solY;
    if (y === undefined) return h;
    let m = h;
    for (const q of quais) { const t = dansQuai(q, x, z); if (t != null && t > m && t < y + 1.2) m = t; }
    return m;
  };
  const cadreAvant = ctx.entreeCadre;
  ctx.entreeCadre = (e) => (e?.porte === 'train' ? liaison.arriver(e) : cadreAvant?.(e));
  void notify;
  return (ctx.garesCham = { train, liaison, montenvers, vM, quai: { x: quaiM[0], y: quaiM[1], z: quaiM[2], ry: capM }, D });
}
