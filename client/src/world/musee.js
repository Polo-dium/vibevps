// LA SALLE D'EXPOSITION de l'aiguille du Midi (23/12/2026, demande de Polo :
// « le petit musée, avec les alpinistes qui ont fait l'histoire de la
// vallée »). Huit panneaux DESSINÉS (jamais le portrait d'une vraie personne),
// deux vitrines d'objets d'époque modelés simplement, un relief du massif au
// vrai relief du jeu. Lumière cuite dans les couleurs (MeshBasicMaterial) :
// la même salle à tous les paliers, de jour comme de nuit. Bâtie à la première
// approche. Textes : museeTextes.js.
import * as THREE from 'three';
import { Maille, bruit3 } from './aiguilleOutils.js';
import { PANNEAUX, VITRINES } from './museeTextes.js';
import { ouvrirChoix } from '../ui/choix.js';

const LP = 2.7, HP = 1.35, YP = 1.68; // panneau : largeur, hauteur, milieu

export function buildMusee(ctx, groupe, { M, YA, H, data }) {
  const T = 0.24, x0 = M.x0 + T, x1 = M.x1 - T, z0 = M.z0 + T, z1 = M.z1 - T, y0 = YA + 0.002, y1 = YA + M.h - 0.02;
  // panneaux : [x, z, normale x, normale z] (milieu, face vers la salle)
  const CIM = { x0: 1341.9, x1: 1345.1, z: 4944.9 }; // cimaise au milieu
  const POSES = [
    [x1 - 0.06, 4944.7, -1, 0],
    [1348.7, z1 - 0.06, 0, -1], [1345.0, z1 - 0.06, 0, -1], [1341.3, z1 - 0.06, 0, -1], [1337.6, z1 - 0.06, 0, -1],
    [x0 + 0.06, 4948.2, 1, 0], [x0 + 0.06, 4940.2, 1, 0],
    [(CIM.x0 + CIM.x1) / 2, CIM.z - 0.14, 0, -1],
  ];
  const TAB = { x: 1338.6, z: 4944.6, c: 1.3, y: 0.62 }; // relief du massif
  const VIT = [{ x: 1348.3, z: 4942.0, w: 0.75, l: 1.7 }, { x: 1343.4, z: 4947.5, w: 1.9, l: 0.75 }];

  // collisions et interactions : posées tout de suite
  const cols = ctx.colliders;
  const bloc = (x, z, w, l, h) => cols.push({ minX: x - w / 2 - 0.05, maxX: x + w / 2 + 0.05, minZ: z - l / 2 - 0.05, maxZ: z + l / 2 + 0.05, minY: YA, maxY: YA + h, obb: [x, z, 0, l / 2, w / 2] });
  bloc(TAB.x, TAB.z, TAB.c * 2 + 0.3, TAB.c * 2 + 0.3, 1.1);
  for (const v of VIT) bloc(v.x, v.z, v.w, v.l, 1.3);
  bloc((CIM.x0 + CIM.x1) / 2, CIM.z, CIM.x1 - CIM.x0, 0.24, 3);
  const CLE = 'lyon_musee_midi';
  let lus = new Set();
  try { lus = new Set(JSON.parse(localStorage.getItem(CLE) || '[]')); } catch { /* privé */ }
  const lire = (p, i) => {
    ouvrirChoix({ titre: i >= 0 ? `${p.an} · ${p.titre}` : p.titre, texte: p.long, lecture: true, options: [], annuler: 'E — Continuer la visite' });
    if (i < 0 || lus.has(p.id)) return;
    lus.add(p.id);
    try { localStorage.setItem(CLE, JSON.stringify([...lus])); } catch { /* privé */ }
    const n = PANNEAUX.filter((q) => lus.has(q.id)).length;
    ctx.notify?.(n === PANNEAUX.length ? '🎓 Huit panneaux sur huit : tu pourrais mener la visite !' : `📖 ${n} / ${PANNEAUX.length} panneaux lus`, 3500);
  };
  const point = (x, z, y, r, label, action) => ctx.interactables.push({ x, z, y: YA + y, y0: YA - 1, y1: YA + 3, r, label, action });
  PANNEAUX.forEach((p, i) => { const [x, z, nx, nz] = POSES[i]; point(x + nx * 0.9, z + nz * 0.9, YP, 1.5, `E — 📖 ${p.an} · ${p.titre}`, () => lire(p, i)); });
  point(VIT[0].x, VIT[0].z, 1.05, 1.55, 'E — 💎 La vitrine du cristallier', () => lire(VITRINES[0], -1));
  point(VIT[1].x, VIT[1].z, 1.05, 1.5, 'E — 🪢 Le matériel d’autrefois', () => lire(VITRINES[1], -1));
  point(TAB.x, TAB.z, 0.9, 2.3, 'E — 🗺️ Le massif en miniature', () => lire(VITRINES[2], -1));

  let salle = null;
  function batir() {
    salle = new THREE.Group();
    salle.name = 'aiguille-musee';
    groupe.add(salle);
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    // lumière : ambiance chaude, un projecteur au-dessus de chaque panneau,
    // le jour qui entre par les baies du nord
    const eclat = (x, y, z) => {
      let l = 0.36 + 0.12 * Math.max(0, 1 - (y - YA) / 5);
      for (const [px, pz] of POSES) { const d2 = (x - px) ** 2 + (z - pz) ** 2, dy = y - YA - YP - 0.25; l += 0.62 * Math.exp(-d2 / 2.2 - dy * dy / 1.5); }
      l += 0.3 * Math.exp(-((z - z0) ** 2) / 5) * Math.exp(-((y - YA - 1.4) ** 2) / 4);
      return l;
    };
    const m = new Maille();
    const teinte = (c, x, y, z, g = 0) => { const l = eclat(x, y, z) * (1 + g); return [c[0] * l * 1.04, c[1] * l, c[2] * l * 0.94]; };
    // murs en cellules (lumière par sommet), percés aux portes et fenêtres
    const MUR = [0.62, 0.5, 0.36], bornes = (a, b, l) => { const s = new Set([a, b, ...l.flat()]); let v = a; while (v < b) { s.add(+v.toFixed(3)); v += 0.55; } return [...s].filter((q) => q >= a && q <= b).sort((p, q) => p - q); };
    const mur = (axe, c, a, b, trous) => {
      const us = bornes(a, b, trous.map((t) => [t[0], t[1]])), vs = [0, 0.5, 1, 1.5, 2, 2.45, 3, 3.5, M.h - 0.02];
      const P = (u, v) => (axe === 'z' ? [u, YA + v, c] : [c, YA + v, u]);
      for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
        const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2;
        if (trous.some((t) => u > t[0] && u < t[1] && v > t[2] && v < t[3])) continue;
        const g = (bruit3(Math.floor(u / 0.2) * 3.1, 1, c, 3) - 0.5) * 0.22; // une planche sur l'autre
        const q = [P(us[i], vs[j]), P(us[i + 1], vs[j]), P(us[i + 1], vs[j + 1]), P(us[i], vs[j + 1])];
        m.quadC(...q, ...q.map((p) => teinte(MUR, ...p, g)));
      }
    };
    mur('z', z0, x0, x1, [[1341.8, 1344.2, 0, 2.45], [1336.4, 1340.4, 1, 3], [1345.8, 1350.2, 1, 3]]);
    mur('z', z1, x0, x1, []);
    mur('x', x0, z0, z1, [[4942, 4946.4, 1, 3]]);
    mur('x', x1, z0, z1, [[4940.4, 4943, 0, 2.45], [4946.4, 4948.8, 0, 2.45]]);
    // parquet et plafond
    for (let x = x0; x < x1 - 0.01; x += 0.52) for (let z = z0; z < z1 - 0.01; z += 1.1) {
      const xb = Math.min(x1, x + 0.52), zb = Math.min(z1, z + 1.1), g = (bruit3(x * 2, z * 0.4, 5, 7) - 0.5) * 0.35;
      const q = [[x, y0, z], [xb, y0, z], [xb, y0, zb], [x, y0, zb]];
      m.quadC(...q, ...q.map((p) => teinte([0.34, 0.24, 0.16], p[0], p[1] + 0.6, p[2], g)));
      const r = q.map((p) => [p[0], y1, p[2]]);
      m.quadC(...r, ...r.map((p) => teinte([0.17, 0.155, 0.14], p[0], p[1] - 1.6, p[2], g * 0.4)));
    }
    // objets : couleur × orientation de chaque face × lumière du lieu
    const cuit = (o, x, z, k = 1) => {
      const l = eclat(x, YA + 1.4, z) * 1.15 * k, a = o.p;
      for (let i = 0; i < a.length; i += 9) {
        const u = [a[i + 3] - a[i], a[i + 4] - a[i + 1], a[i + 5] - a[i + 2]], v = [a[i + 6] - a[i], a[i + 7] - a[i + 1], a[i + 8] - a[i + 2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], d = Math.hypot(...n) || 1;
        const f = l * (0.62 + 0.42 * Math.abs(n[1]) / d + 0.16 * Math.abs(n[0]) / d);
        for (let q = 0; q < 9; q++) o.c[i + q] *= f;
      }
      m.ajouter(o);
    };
    const NOIR = [0.07, 0.07, 0.075], ACIER = [0.5, 0.52, 0.55], BOIS = [0.42, 0.27, 0.15], CHENE = [0.3, 0.19, 0.1], CHANVRE = [0.62, 0.5, 0.31], CUIR = [0.2, 0.11, 0.06], LAITON = [0.75, 0.56, 0.22];
    // rails et projecteurs
    { const o = new Maille(); for (const z of [z0 + 1.6, z1 - 1.6]) { o.pave(x0 + 0.4, x1 - 0.4, y1 - 0.12, y1 - 0.06, z - 0.03, z + 0.03, NOIR); for (let x = x0 + 1; x < x1; x += 1.9) { o.cylindre(x, y1 - 0.26, z, 0.06, 0.2, 8, NOIR); o.cylindre(x, y1 - 0.37, z, 0.05, 0.02, 8, [3.2, 2.9, 2.2]); } } cuit(o, 1343, 4944); }
    // cimaise
    { const o = new Maille(); o.pave(CIM.x0, CIM.x1, YA, YA + 2.75, CIM.z - 0.11, CIM.z + 0.11, [0.2, 0.24, 0.27]); cuit(o, 1343.5, 4944.9, 0.9); }
    // cadres des panneaux
    for (const [x, z, nx, nz] of POSES) { const o = new Maille(); const w = nx ? 0.05 : LP + 0.12, d = nx ? LP + 0.12 : 0.05; o.boite(x + (nx ? -nx * 0.03 : 0), YA + YP, z + (nz ? -nz * 0.03 : 0), w, HP + 0.12, d, CHENE); cuit(o, x + nx, z + nz); }
    // --- maquette du massif : 11 km sur 2,6 m, au vrai relief
    {
      const o = new Maille(); o.pave(TAB.x - TAB.c - 0.12, TAB.x + TAB.c + 0.12, YA, YA + TAB.y, TAB.z - TAB.c - 0.12, TAB.z + TAB.c + 0.12, CHENE); cuit(o, TAB.x, TAB.z);
      const N = 84, E = 11000, X = -5200, Z = -700, k = (2 * TAB.c) / E, land = ctx.montagne?.landAt;
      const ech = (x, z) => [TAB.x - TAB.c + (x - X) * k, YA + TAB.y + 0.02 + (H(x, z) - 950) * k * 1.05, TAB.z - TAB.c + (z - Z) * k];
      const pts = [], cc = [];
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const x = X + (E * i) / N, z = Z + (E * j) / N, y = H(x, z), L = land?.(x, z), s = E / N;
        const gx = (H(x + s, z) - H(x - s, z)) / (2 * s), gz = (H(x, z + s) - H(x, z - s)) / (2 * s), l = Math.hypot(gx, 1, gz);
        let c = L?.town > 0.3 ? [0.62, 0.55, 0.48] : L?.forest > 0.4 && y < 2150 ? [0.13, 0.24, 0.13] : y < 2300 ? [0.36, 0.42, 0.2] : [0.4, 0.38, 0.36];
        const ng = Math.max(L?.glacier ?? 0, y > 2900 ? Math.min(1, (y - 2900) / 500) * (1 / l > 0.72 ? 1 : 0.15) : 0);
        c = c.map((v, q) => v + ([0.93, 0.95, 0.98][q] - v) * ng);
        const lu = 0.42 + 0.75 * Math.max(0, (gx * 0.55 + 0.7 + gz * 0.35) / l); // lumière rasante du nord-ouest
        pts.push(ech(x, z)); cc.push(c.map((v) => v * lu));
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, c = d + 1; m.quadC(pts[a], pts[b], pts[c], pts[d], cc[a], cc[b], cc[c], cc[d]); }
      // bords
      for (let i = 0; i < N; i++) for (const [a, b] of [[i, i + 1], [N * (N + 1) + i, N * (N + 1) + i + 1], [i * (N + 1), (i + 1) * (N + 1)], [i * (N + 1) + N, (i + 1) * (N + 1) + N]]) { const p = pts[a], q = pts[b], y = YA + TAB.y, g = [0.16, 0.13, 0.1]; m.quadC([p[0], y, p[2]], [q[0], y, q[2]], q, p, g, g, g, g); }
      // fil rouge : le chemin de 1786, à peu près (montagne de la Côte, Grands Mulets, Grand Plateau)
      const og = data.origin ?? [45.9237, 6.8694], ll = (la, lo) => [(lo - og[1]) * 111320 * Math.cos((og[0] * Math.PI) / 180), (og[0] - la) * 110574];
      const mb = (data.peaks ?? []).find((p) => /^Mont Blanc( \/|$)/.test(p[3] ?? '')) ?? [-327, 10112];
      const voie = [[0, 0], ll(45.905, 6.846), ll(45.8905, 6.8455), ll(45.8795, 6.8500), ll(45.8690, 6.8610), ll(45.8560, 6.8570), ll(45.8450, 6.8600), ll(45.8385, 6.8600), [mb[0], mb[1]]];
      const f = new Maille(); let av = null;
      for (let i = 0; i + 1 < voie.length; i++) for (let s = 0; s < 7; s++) { const t = s / 7, x = voie[i][0] + (voie[i + 1][0] - voie[i][0]) * t, z = voie[i][1] + (voie[i + 1][1] - voie[i][1]) * t, p = ech(x, z); p[1] += 0.012; if (av) f.barre(av, p, 0.009, [0.85, 0.07, 0.05]); av = p; }
      const epingle = (x, z, c) => { const p = ech(x, z); f.barre(p, [p[0], p[1] + 0.13, p[2]], 0.006, ACIER); f.geometrie(new THREE.SphereGeometry(0.02, 8, 6), new THREE.Matrix4().makeTranslation(p[0], p[1] + 0.14, p[2]), c); };
      epingle(0, 0, [0.15, 0.45, 0.85]); epingle(1390, 5009, [1, 0.78, 0.1]); epingle(mb[0], mb[1], [0.85, 0.07, 0.05]);
      m.ajouter(f);
    }
    // --- vitrines : socle, objets, cage de verre
    const verre = new Maille();
    for (const v of VIT) {
      const o = new Maille(); o.boite(v.x, YA + 0.4, v.z, v.w, 0.8, v.l, [0.2, 0.24, 0.27]); o.boite(v.x, YA + 0.81, v.z, v.w - 0.06, 0.02, v.l - 0.06, [0.62, 0.58, 0.5]); cuit(o, v.x, v.z, 1.1);
      const h = 0.5, a = v.w / 2 - 0.01, b = v.l / 2 - 0.01, y = YA + 0.8;
      for (const [p, q] of [[[-a, -b], [a, -b]], [[a, -b], [a, b]], [[a, b], [-a, b]], [[-a, b], [-a, -b]]]) verre.quad([v.x + p[0], y, v.z + p[1]], [v.x + q[0], y, v.z + q[1]], [v.x + q[0], y + h, v.z + q[1]], [v.x + p[0], y + h, v.z + p[1]], [1, 1, 1]);
      verre.quad([v.x - a, y + h, v.z - b], [v.x + a, y + h, v.z - b], [v.x + a, y + h, v.z + b], [v.x - a, y + h, v.z + b], [1, 1, 1]);
    }
    const Y = YA + 0.82, mt = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    { // 1 : quartz, baromètre, thermomètre, carnet
      const v = VIT[0], o = new Maille();
      const quartz = (x, z, s, n, c) => { for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? 0.035 * s : 0, h = (0.16 - 0.012 * i) * s, t = mt(x + Math.cos(a) * r, Y + 0.005, z + Math.sin(a) * r, Math.sin(a) * 0.4 * (i ? 1 : 0.1), a, -Math.cos(a) * 0.4 * (i ? 1 : 0.1)); o.geometrie(new THREE.CylinderGeometry(0.018 * s, 0.021 * s, h, 6).translate(0, h / 2, 0), t, c); o.geometrie(new THREE.ConeGeometry(0.018 * s, 0.035 * s, 6).translate(0, h + 0.017 * s, 0), t, c.map((q) => q * 1.25)); } };
      quartz(v.x - 0.08, v.z - 0.55, 1.5, 7, [0.36, 0.29, 0.25]); quartz(v.x + 0.17, v.z - 0.3, 0.9, 5, [0.78, 0.8, 0.84]); quartz(v.x + 0.12, v.z - 0.66, 0.8, 4, [0.6, 0.42, 0.46]);
      o.boite(v.x - 0.02, Y + 0.03, v.z + 0.16, 0.13, 0.03, 0.62, BOIS); o.barre([v.x - 0.02, Y + 0.055, v.z - 0.12], [v.x - 0.02, Y + 0.055, v.z + 0.4], 0.013, [0.75, 0.78, 0.8]); o.cylindre(v.x - 0.02, Y + 0.06, v.z + 0.42, 0.035, 0.03, 12, LAITON); // baromètre
      o.boite(v.x + 0.2, Y + 0.02, v.z + 0.12, 0.06, 0.02, 0.36, LAITON); o.barre([v.x + 0.2, Y + 0.035, v.z - 0.03], [v.x + 0.2, Y + 0.035, v.z + 0.26], 0.008, [0.7, 0.1, 0.08]);
      o.boite(v.x - 0.05, Y + 0.012, v.z + 0.64, 0.3, 0.02, 0.21, [0.86, 0.81, 0.68], 0.25); o.boite(v.x - 0.05, Y + 0.003, v.z + 0.64, 0.33, 0.006, 0.23, CUIR, 0.25);
      cuit(o, v.x, v.z, 1.25);
    }
    { // 2 : corde, piolet, crampons, lanterne, chaussures à clous
      const v = VIT[1], o = new Maille();
      for (let k = 0; k < 6; k++) o.geometrie(new THREE.TorusGeometry(0.15 - (k % 3) * 0.012, 0.014, 6, 22).rotateX(Math.PI / 2), mt(v.x - 0.68 + (k % 2) * 0.012, Y + 0.016 + k * 0.021, v.z + 0.02, 0.05 * (k % 2)), CHANVRE);
      o.barre([v.x - 0.42, Y + 0.02, v.z + 0.22], [v.x + 0.42, Y + 0.05, v.z + 0.22], 0.03, BOIS); // piolet
      o.barre([v.x + 0.42, Y + 0.05, v.z + 0.22], [v.x + 0.5, Y + 0.04, v.z + 0.05], 0.02, ACIER); o.barre([v.x + 0.42, Y + 0.05, v.z + 0.22], [v.x + 0.46, Y + 0.05, v.z + 0.33], 0.034, ACIER); o.barre([v.x - 0.42, Y + 0.02, v.z + 0.22], [v.x - 0.5, Y + 0.018, v.z + 0.22], 0.012, ACIER);
      for (const s of [0, 0.17]) { // crampons
        for (const d of [-0.045, 0.045]) o.barre([v.x - 0.3 + s, Y + 0.05, v.z + d - 0.05], [v.x - 0.3 + s, Y + 0.05, v.z + d - 0.05 + 0.001], 0.001, ACIER);
        o.geometrie(new THREE.TorusGeometry(0.06, 0.006, 5, 14).scale(0.8, 1.7, 1).rotateX(Math.PI / 2), mt(v.x - 0.3 + s, Y + 0.05, v.z - 0.12), [0.32, 0.3, 0.29]);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; o.barre([v.x - 0.3 + s + Math.cos(a) * 0.048, Y + 0.05, v.z - 0.12 + Math.sin(a) * 0.1], [v.x - 0.3 + s + Math.cos(a) * 0.05, Y + 0.004, v.z - 0.12 + Math.sin(a) * 0.104], 0.009, [0.32, 0.3, 0.29]); }
      }
      { const x = v.x + 0.1, z = v.z - 0.1; o.boite(x, Y + 0.015, z, 0.12, 0.03, 0.12, NOIR); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.barre([x + a * 0.05, Y + 0.03, z + b * 0.05], [x + a * 0.05, Y + 0.19, z + b * 0.05], 0.009, NOIR); o.cylindre(x, Y + 0.08, z, 0.018, 0.08, 8, [0.9, 0.86, 0.75]); o.cylindre(x, Y + 0.13, z, 0.006, 0.025, 6, [4, 2.6, 0.9]); o.geometrie(new THREE.ConeGeometry(0.09, 0.07, 4).rotateY(Math.PI / 4), mt(x, Y + 0.225, z), NOIR); o.geometrie(new THREE.TorusGeometry(0.03, 0.005, 5, 12), mt(x, Y + 0.28, z), NOIR); }
      for (const s of [0, 0.17]) { const x = v.x + 0.55 + s, z = v.z - 0.02; o.boite(x, Y + 0.022, z, 0.1, 0.028, 0.3, NOIR); o.geometrie(new THREE.SphereGeometry(0.055, 10, 8).scale(0.95, 0.85, 1.7), mt(x, Y + 0.06, z - 0.06), CUIR); o.cylindre(x, Y + 0.13, z + 0.07, 0.052, 0.16, 10, CUIR); for (let k = 0; k < 5; k++) for (const d of [-0.04, 0.04]) o.boite(x + d, Y + 0.004, z - 0.12 + k * 0.06, 0.012, 0.01, 0.012, ACIER); for (let k = 0; k < 4; k++) o.barre([x - 0.03, Y + 0.09 + k * 0.025, z + 0.015 + k * 0.004], [x + 0.03, Y + 0.09 + k * 0.025, z + 0.015 + k * 0.004], 0.006, [0.75, 0.7, 0.6]); }
      cuit(o, v.x, v.z, 1.3);
    }
    // --- dos de la cimaise : vieux skis, raquettes, alpenstock, corde
    {
      const o = new Maille(), z = CIM.z + 0.15;
      for (const [x, a] of [[1342.45, 0.05], [1342.72, -0.04]]) { const P = (t) => [x + Math.sin(a) * t, YA + 0.1 + t, z + (t > 2.05 ? (t - 2.05) ** 2 * 2.4 : 0)]; for (let k = 0; k < 9; k++) o.barre(P(k * 0.26), P(k * 0.26 + 0.262), 0.075, [0.5, 0.3, 0.13]); o.boite(x + Math.sin(a) * 1.05, YA + 1.15, z + 0.05, 0.1, 0.12, 0.03, CUIR); }
      for (const x of [1343.55, 1344.0]) { o.geometrie(new THREE.TorusGeometry(0.17, 0.013, 6, 24).scale(1, 1.75, 1), mt(x, YA + 1.5, z), BOIS); for (let k = -3; k <= 3; k++) { const h = Math.sqrt(1 - (k / 4) ** 2) * 0.165; o.barre([x - h, YA + 1.5 + k * 0.07, z], [x + h, YA + 1.5 + k * 0.07, z], 0.007, CHANVRE); } for (const d of [-0.07, 0, 0.07]) o.barre([x + d, YA + 1.24, z], [x + d, YA + 1.76, z], 0.007, CHANVRE); }
      o.barre([1344.6, YA + 0.05, z + 0.02], [1344.75, YA + 2.35, z - 0.02], 0.034, BOIS); o.barre([1344.6, YA + 0.05, z + 0.02], [1344.592, YA - 0.0, z + 0.02], 0.016, ACIER);
      cuit(o, 1343.5, 4946.5, 1.1);
    }
    // --- banc
    { const o = new Maille(); o.boite(1348.6, YA + 0.44, 4947.4, 1.5, 0.08, 0.42, BOIS); for (const k of [-0.6, 0.6]) o.boite(1348.6 + k, YA + 0.2, 4947.4, 0.08, 0.4, 0.38, NOIR); cuit(o, 1348.6, 4947.4); }

    const me = new THREE.Mesh(m.geo(), mat);
    me.name = 'aiguille-musee-salle';
    salle.add(me);
    const ve = new THREE.Mesh(verre.geo(), new THREE.MeshBasicMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    ve.renderOrder = 4; salle.add(ve);
    // --- panneaux : une seule texture, un seul maillage
    const tx = new THREE.CanvasTexture(peindre()); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    const p = [], uv = [];
    POSES.forEach(([x, z, nx, nz], i) => {
      const rx = nz, rz = -nx; // droite du panneau vue de face
      const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / 4, q = (s, t) => { p.push(x + rx * s * LP / 2, YA + YP + t * HP / 2, z + rz * s * LP / 2); uv.push(u0 + (s + 1) / 4, v1 - 0.25 + (t + 1) / 8); };
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) q(s, t);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const pa = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
    pa.name = 'aiguille-panneaux'; salle.add(pa);
  }
  return {
    voir(on) { if (on && !salle) { try { batir(); } catch (e) { console.warn('[musée]', e); salle = new THREE.Group(); } } if (salle) salle.visible = on; },
    get lus() { return lus.size; }, POSES, x0, x1, z0, z1,
  };
}

// ------------------------------------------------------------ les dessins
// Affiches au trait, trois ou quatre encres par panneau ; silhouettes de dos
// ou de profil, sans visage.
function peindre() {
  const W = 1024, Hh = 512, c = document.createElement('canvas'); c.width = 2048; c.height = 2048;
  const g = c.getContext('2d');
  PANNEAUX.forEach((p, i) => {
    g.save();
    g.translate((i % 2) * W, Math.floor(i / 2) * Hh);
    g.beginPath(); g.rect(0, 0, W, Hh); g.clip();
    g.fillStyle = '#efe6d3'; g.fillRect(0, 0, W, Hh);
    // image à gauche (400 px)
    g.save(); g.beginPath(); g.rect(0, 0, 400, Hh); g.clip();
    (DESSINS[p.dessin] ?? DESSINS.premiere)(g, 400, Hh);
    g.restore();
    // texte
    g.fillStyle = '#a8321f'; g.font = '900 128px Georgia, "Times New Roman", serif'; g.textBaseline = 'alphabetic'; g.fillText(p.an, 436, 138);
    g.fillStyle = '#23303a'; let t = 52; do { g.font = `700 ${t}px Georgia, "Times New Roman", serif`; t -= 2; } while (g.measureText(p.titre).width > 550 && t > 30); g.fillText(p.titre, 438, 206);
    g.fillRect(438, 226, 96, 6);
    g.font = '400 36px Georgia, "Times New Roman", serif';
    let l = '', y = 284;
    for (const mot of p.court.split(' ')) { const n = l ? `${l} ${mot}` : mot; if (g.measureText(n).width > 548) { g.fillText(l, 438, y); y += 46; l = mot; } else l = n; }
    g.fillText(l, 438, y);
    // papier : piqûres et bord assombri
    const v = g.createRadialGradient(W / 2, Hh / 2, 260, W / 2, Hh / 2, 640); v.addColorStop(0, 'rgba(90,60,20,0)'); v.addColorStop(1, 'rgba(90,60,20,.22)'); g.fillStyle = v; g.fillRect(0, 0, W, Hh);
    g.restore();
  });
  return c;
}
const ciel = (g, w, h, a, b) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, a); r.addColorStop(1, b); g.fillStyle = r; g.fillRect(0, 0, w, h); };
const poly = (g, pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
// le dôme du Mont Blanc et ses épaules, face éclairée puis ombre
const montBlanc = (g, y, k = 1, o = 0) => {
  poly(g, [[-20, y + 190], [40, y + 90], [95, y + 60], [140, y + 22], [205, y], [262, y + 14], [300, y + 52], [352, y + 78], [430, y + 170], [430, y + 400], [-20, y + 400]].map(([a, b]) => [a * k + o, b]), '#f4f7fa');
  poly(g, [[205, y], [262, y + 14], [300, y + 52], [352, y + 78], [430, y + 170], [430, y + 400], [190, y + 400], [232, y + 210], [196, y + 120], [224, y + 60]].map(([a, b]) => [a * k + o, b]), '#b9cbdc');
};
// silhouette de marcheur : hauteur h, pieds en (x, y), pente a ; jupe, bâton, sac, chapeau
const marcheur = (g, x, y, h, { jupe, baton = true, sac, chapeau = 'large', c = '#23303a', sens = 1, foulard } = {}) => {
  g.save(); g.translate(x, y); g.scale((h / 100) * sens, h / 100); g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
  if (jupe) { g.beginPath(); g.moveTo(-7, -56); g.quadraticCurveTo(-14, -25, -21, -4); g.lineTo(19, -4); g.quadraticCurveTo(12, -28, 8, -56); g.fill(); g.lineWidth = 6; g.beginPath(); g.moveTo(-7, -4); g.lineTo(-8, 0); g.moveTo(8, -4); g.lineTo(11, 0); g.stroke(); }
  else { g.lineWidth = 9; g.beginPath(); g.moveTo(0, -50); g.lineTo(-9, -26); g.lineTo(-14, -2); g.moveTo(1, -50); g.lineTo(11, -29); g.lineTo(9, -5); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(-14, -2); g.lineTo(-7, -1); g.moveTo(9, -5); g.lineTo(16, -4); g.stroke(); }
  g.beginPath(); g.moveTo(-9, -52); g.lineTo(-8, -76); g.quadraticCurveTo(0, -83, 9, -75); g.lineTo(9, -52); g.fill();
  g.lineWidth = 6; g.beginPath(); g.moveTo(6, -73); g.lineTo(17, -60); g.lineTo(24, -66); g.stroke();
  g.beginPath(); g.arc(2, -88, 7, 0, 7); g.fill();
  if (chapeau === 'large') { g.beginPath(); g.ellipse(2, -92, 14, 3.2, -0.08, 0, 7); g.fill(); g.fillRect(-5, -101, 14, 9); }
  else if (chapeau === 'bonnet') { g.beginPath(); g.arc(1, -90, 9, Math.PI * 0.95, Math.PI * 2.1); g.fill(); }
  if (sac) { g.fillStyle = sac; g.beginPath(); g.roundRect(-20, -78, 13, 25, 4); g.fill(); }
  if (foulard) { g.strokeStyle = foulard; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -79); g.quadraticCurveTo(-14, -80, -24, -72); g.stroke(); }
  if (baton) { g.strokeStyle = '#7a5a36'; g.lineWidth = 3; g.beginPath(); g.moveTo(24, -98); g.lineTo(25, 2); g.stroke(); }
  g.restore();
};
const flocons = (g, w, h, n, s) => { g.fillStyle = 'rgba(255,255,255,.92)'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc((bruit3(i, 1, s) * 7919) % w, (bruit3(i, 2, s) * 7907) % h, 1.5 + bruit3(i, 3, s) * 3, 0, 7); g.fill(); } };
const DESSINS = {
  premiere(g, w, h) { ciel(g, w, h, '#2f5f8a', '#f2c793'); montBlanc(g, 110); poly(g, [[-10, 430], [90, 372], [190, 330], [262, 262], [330, 250], [410, 226], [410, 520], [-10, 520]], '#dfe8f0'); marcheur(g, 196, 336, 92, { sac: '#a8321f' }); marcheur(g, 286, 262, 92, { sac: '#4d6b4a', chapeau: 'large' }); g.fillStyle = '#ffe9b8'; g.beginPath(); g.arc(330, 92, 30, 0, 7); g.fill(); },
  marie(g, w, h) { ciel(g, w, h, '#7fb0cf', '#e9eef0'); montBlanc(g, 60, 1.1, -30); poly(g, [[-10, 420], [130, 380], [260, 392], [410, 350], [410, 520], [-10, 520]], '#e6edf3'); marcheur(g, 178, 400, 230, { jupe: true, chapeau: 'bonnet', foulard: '#a8321f' }); marcheur(g, 340, 376, 120, { sac: '#4d6b4a', c: '#3d4c58' }); },
  cordee(g, w, h) { ciel(g, w, h, '#d98f5c', '#f6e2bd'); poly(g, [[-10, 330], [60, 210], [96, 240], [150, 110], [196, 190], [236, 150], [300, 270], [410, 200], [410, 520], [-10, 520]], '#6f7f92'); poly(g, [[150, 110], [196, 190], [170, 200], [140, 170]], '#e6edf3'); poly(g, [[-10, 470], [120, 440], [260, 372], [410, 322], [410, 520], [-10, 520]], '#eef3f7'); const P = [[38, 462], [116, 440], [196, 404], [274, 366], [352, 340]]; g.strokeStyle = '#a8321f'; g.lineWidth = 3; g.beginPath(); P.forEach(([x, y], i) => (i ? g.quadraticCurveTo(x - 38, y - 6, x, y - 48) : g.moveTo(x, y - 48))); g.stroke(); P.forEach(([x, y], i) => marcheur(g, x, y, 88, { sac: i % 2 ? '#4d6b4a' : '#7a5a36' })); },
  henriette(g, w, h) { ciel(g, w, h, '#24344f', '#e8a86a'); g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) g.fillRect((i * 97) % w, (i * 41) % 150, 2.5, 2.5); montBlanc(g, 150); poly(g, [[-10, 460], [140, 400], [230, 392], [410, 440], [410, 520], [-10, 520]], '#dfe8f0'); marcheur(g, 184, 404, 210, { jupe: true, foulard: '#d9a93a' }); g.strokeStyle = '#f2e6c8'; g.lineWidth = 5; g.beginPath(); g.arc(322, 96, 44, 0, 7); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(322, 96); g.lineTo(322 + 22, 96 + 14); g.moveTo(322, 96); g.lineTo(322 + 34, 96); g.stroke(); }, // 13 h 15
  hiver(g, w, h) { ciel(g, w, h, '#8fa6b8', '#dfe6ea'); montBlanc(g, 90); poly(g, [[-10, 440], [130, 400], [250, 340], [410, 300], [410, 520], [-10, 520]], '#f7fafc'); marcheur(g, 110, 416, 104, { c: '#3d4c58', sac: '#7a5a36', chapeau: 'bonnet' }); marcheur(g, 206, 372, 112, { jupe: true, chapeau: 'bonnet', foulard: '#a8321f' }); marcheur(g, 302, 330, 104, { sac: '#4d6b4a', chapeau: 'bonnet' }); flocons(g, w, h, 90, 3); },
  vallot(g, w, h) { ciel(g, w, h, '#1f4c78', '#a9cbe0'); montBlanc(g, 40, 1.25, -60); poly(g, [[-10, 372], [120, 330], [410, 300], [410, 520], [-10, 520]], '#eef3f7'); poly(g, [[176, 236], [342, 226], [342, 318], [176, 328]], '#8a5c33'); for (let k = 0; k < 8; k++) { g.fillStyle = 'rgba(40,24,10,.35)'; g.fillRect(176 + k * 21, 232, 2, 96); } poly(g, [[160, 240], [259, 178], [360, 228], [342, 230], [259, 192], [176, 246]], '#4a3420'); poly(g, [[176, 236], [259, 184], [342, 226]], '#a3703f'); g.fillStyle = '#23303a'; g.fillRect(200, 262, 30, 58); g.fillStyle = '#ffd98a'; g.fillRect(262, 258, 44, 30); g.strokeStyle = '#23303a'; g.lineWidth = 4; g.beginPath(); g.moveTo(330, 226); g.lineTo(330, 140); g.moveTo(312, 146); g.lineTo(348, 146); g.stroke(); for (let i = 0; i < 5; i++) marcheur(g, 26 + i * 38, 470 - i * 24, 66, { sac: '#a3703f', c: '#2c3b47' }); },
  annapurna(g, w, h) { ciel(g, w, h, '#1d3b5c', '#f0b27a'); poly(g, [[-10, 360], [70, 250], [120, 270], [214, 70], [256, 140], [290, 124], [410, 330], [410, 520], [-10, 520]], '#f4f7fa'); poly(g, [[214, 70], [256, 140], [290, 124], [410, 330], [410, 520], [220, 520], [250, 300], [208, 190], [232, 130]], '#a9bccd'); poly(g, [[-10, 470], [140, 440], [410, 470], [410, 520], [-10, 520]], '#23303a'); g.strokeStyle = '#a8321f'; g.setLineDash([9, 9]); g.lineWidth = 4; g.beginPath(); g.moveTo(70, 450); g.lineTo(120, 380); g.lineTo(108, 320); g.lineTo(168, 236); g.lineTo(190, 150); g.lineTo(212, 74); g.stroke(); g.setLineDash([]); g.lineWidth = 4; g.strokeStyle = '#23303a'; g.beginPath(); g.moveTo(214, 72); g.lineTo(214, 34); g.stroke(); poly(g, [[214, 34], [246, 42], [214, 54]], '#a8321f'); poly(g, [[250, 452], [292, 402], [336, 456]], '#d98f3a'); poly(g, [[292, 402], [306, 454], [336, 456]], '#a8652a'); },
  cable(g, w, h) { ciel(g, w, h, '#2b6ea3', '#cfe3ee'); poly(g, [[150, 520], [176, 330], [196, 300], [204, 196], [226, 176], [240, 116], [262, 112], [276, 180], [300, 214], [308, 300], [350, 390], [410, 430], [410, 520]], '#6b6f78'); poly(g, [[240, 116], [262, 112], [276, 180], [300, 214], [308, 300], [350, 390], [270, 400], [262, 260], [244, 190]], '#a5744d'); poly(g, [[196, 300], [204, 250], [222, 262], [230, 310]], '#f4f7fa'); g.strokeStyle = '#d7dde2'; g.lineWidth = 7; g.beginPath(); g.moveTo(251, 114); g.lineTo(251, 40); g.stroke(); g.strokeStyle = '#a8321f'; g.lineWidth = 7; g.beginPath(); g.moveTo(251, 66); g.lineTo(251, 40); g.stroke(); g.fillStyle = '#23303a'; g.fillRect(168, 226, 40, 24); g.strokeStyle = '#23303a'; g.lineWidth = 3; g.beginPath(); g.moveTo(170, 232); g.quadraticCurveTo(80, 330, -10, 470); g.moveTo(170, 240); g.quadraticCurveTo(86, 342, -10, 486); g.stroke(); g.fillStyle = '#a8321f'; g.beginPath(); g.roundRect(58, 380, 50, 46, 6); g.fill(); g.fillStyle = '#cfe3ee'; g.fillRect(64, 388, 38, 18); g.strokeStyle = '#23303a'; g.lineWidth = 4; g.beginPath(); g.moveTo(83, 380); g.lineTo(83, 350); g.stroke(); },
};
