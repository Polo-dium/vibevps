// Pièces communes du fort : murs percés, plafonniers, meubles, écrans, obstacles. Tout s'ajoute à la
// `Coque` (lumière cuite) et aux `Enseignes` (atlas) de la salle en cours.
import * as THREE from 'three';
import { M, teinte } from './bati.js';

export const T = { // teintes du fort
  beton: 0xb4afa3, clair: 0xcfcabd, sombre: 0x4b5056, sol: 0x5d656b, solHangar: 0x5f6d66, roche: 0x9c8f7a,
  orange: 0xd4602a, jaune: 0xe2a81e, bleu: 0x1d5f73, vert: 0x4d6a4c, acier: 0x747c84, noir: 0x15181b, blanc: 0xe9ebe8, bois: 0x8b6239,
};
export const CHAUD = [1.0, 0.86, 0.66], NEUTRE = [1.0, 0.96, 0.88], FROID = [0.72, 0.88, 1.0];

export function creerOutils(ctx) {
  const blocs = []; // obstacles du fort (retirables : portes)
  const bloc = (x0, x1, y0, y1, z0, z1, o) => { const b = { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minY: y0, maxY: y1, minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), noClimb: true, ...o }; ctx.colliders.push(b); blocs.push(b); return b; };
  const seg = (ax, az, bx, bz, y0, y1) => bloc(Math.min(ax, bx) - 0.2, Math.max(ax, bx) + 0.2, y0, y1, Math.min(az, bz) - 0.2, Math.max(az, bz) + 0.2, { seg: [ax, az, bx, bz] });

  /** mur plan percé. normale : 'x+' 'x-' 'z+' 'z-' ; p : position ; a0..a1 le long ; trous [[a, b, h]] depuis y0 */
  function mur(C, normale, p, a0, a1, y0, y1, mat, c, { trous = [], pas = 1.7, solide = 0.5, bas = null } = {}) {
    const ax = normale[0], s = normale[1] === '+' ? 1 : -1;
    const pan = (a, b, u, v) => {
      if (b - a < 0.02 || v - u < 0.02) return;
      const L = b - a, H = [0, v - u, 0];
      const put = (o, U, u0) => C.plan(o, U, H, mat, c, { pas, uv0: [u0, u - y0] });
      if (ax === 'x') { if (s > 0) put([p, u, b], [0, 0, -L], -b); else put([p, u, a], [0, 0, L], a); } else if (s > 0) put([a, u, p], [L, 0, 0], a); else put([b, u, p], [-L, 0, 0], -b);
    };
    const mass = (a, b, u, v) => { if (!solide || b - a < 0.02 || v - u < 0.02) return; const q = p - s * solide; if (ax === 'x') bloc(p, q, u, v, a, b); else bloc(a, b, u, v, p, q); };
    let a = a0;
    for (const [t0, t1, h] of [...trous].sort((q, r) => q[0] - r[0])) { pan(a, t0, y0, y1); mass(a, t0, (bas ?? y0) - 0.5, y1); pan(t0, t1, y0 + h, y1); mass(t0, t1, y0 + h, y1); a = t1; }
    pan(a, a1, y0, y1); mass(a, a1, (bas ?? y0) - 0.5, y1);
  }
  /** encadrement d'une baie : piédroits et linteau, épaisseur e */
  function cadre(C, axe, p, centre, y, l, h, e, c = T.acier, ep = 0.28) {
    const f = (a0, a1, y0, y1) => (axe === 'x' ? C.pave(p - e / 2, p + e / 2, y0, y1, a0, a1, M.tole, c, { sans: '' }) : C.pave(a0, a1, y0, y1, p - e / 2, p + e / 2, M.tole, c, { sans: '' }));
    f(centre - l / 2 - ep, centre - l / 2 + 0.02, y, y + h + ep); f(centre + l / 2 - 0.02, centre + l / 2 + ep, y, y + h + ep); f(centre - l / 2, centre + l / 2, y + h - 0.02, y + h + ep);
  }
  /** rangées de plafonniers : dessine les tubes, rend les lampes à cuire et le dessin des reflets */
  function plafonniers({ x0, x1, z0, z1, y, nx, nz, demi = [0.11, 1.3], c = NEUTRE, i = 14, force = 3.2 }) {
    const px = (x1 - x0) / nx, pz = (z1 - z0) / nz, L = [], pts = [];
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) { const x = x0 + px * (a + 0.5), z = z0 + pz * (b + 0.5); pts.push([x, z]); L.push({ x, y: y - 0.12, z, c, i }); }
    const dessiner = (C, suspendu = 0.1) => {
      for (const [x, z] of pts) {
        C.pave(x - demi[0] - 0.07, x + demi[0] + 0.07, y - 0.09, y + 0.05, z - demi[1] - 0.06, z + demi[1] + 0.06, M.tole, T.sombre, { sans: 'B' });
        C.plan([x - demi[0], y - 0.09, z - demi[1]], [2 * demi[0], 0, 0], [0, 0, 2 * demi[1]], M.lueur, c.map((v) => v * force), { pas: 1e9 });
        if (suspendu > 0.2) for (const s of [-1, 1]) C.tube([x, y, z + s * demi[1] * 0.8], [x, y + suspendu, z + s * demi[1] * 0.8], 0.012, M.uni, T.noir, 4);
      }
    };
    return { lampes: L, dessiner, reflet: { grille: { o: pts[0], pas: [px, pz], demi }, plafond: y - 0.09, boite: [x0, x1, z0, z1], couleur: c.map((v) => v * force) } };
  }

  // ---------- petits meubles (repère local : devant = −z)
  const ombre = (E, x, y, z, l, p, cap = 0) => E.poser(E.case('ombre', 64, 64, (g) => { const d = g.createRadialGradient(32, 32, 4, 32, 32, 32); d.addColorStop(0, 'rgba(0,0,0,.62)'); d.addColorStop(0.55, 'rgba(0,0,0,.36)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); }), [x, y + 0.012, z], cap, l * 1.35, p * 1.45, { sol: true });
  const monde = (x, z, cap, a, b) => [x + a * Math.cos(cap) + b * Math.sin(cap), z - a * Math.sin(cap) + b * Math.cos(cap)];
  const chaise = (C, x, y, z, cap, c = T.noir) => {
    C.ici(x, y, z, cap);
    C.pave(-0.24, 0.24, 0.44, 0.52, -0.24, 0.24, M.uni, c, { sans: '' }); C.pave(-0.22, 0.22, 0.6, 1.12, 0.2, 0.27, M.uni, c, { sans: '' });
    C.tube([0, 0.08, 0], [0, 0.44, 0], 0.035, M.tole, T.acier, 6); C.pave(-0.03, 0.03, 0.5, 0.65, 0.2, 0.25, M.tole, T.acier);
    for (const a of [0, 1.257, 2.513, 3.77, 5.027]) C.tube([0, 0.09, 0], [Math.sin(a) * 0.28, 0.05, Math.cos(a) * 0.28], 0.022, M.tole, T.acier, 4);
    C.ici(null);
  };
  /** écran : boîtier + image de l'atlas ; (x, y, z) = centre de la dalle */
  const ecran = (C, E, x, y, z, cap, l, h, image, { pied = false } = {}) => {
    C.ici(x, y, z, cap);
    C.pave(-l / 2 - 0.03, l / 2 + 0.03, -h / 2 - 0.03, h / 2 + 0.03, 0, 0.05, M.uni, 0x121416, { sans: '' });
    if (pied) { C.pave(-0.03, 0.03, -h / 2 - 0.16, -h / 2, 0.02, 0.05, M.uni, 0x1b1e21, { sans: '' }); C.pave(-0.14, 0.14, -h / 2 - 0.17, -h / 2 - 0.15, -0.05, 0.12, M.uni, 0x1b1e21, { sans: '' }); }
    C.ici(null);
    const [ex, ez] = monde(x, z, cap, 0, -0.006);
    E.poser(image, [ex, y, ez], cap, l, h);
  };
  /** pupitre de l long : plan incliné, voyants, écrans ; l'opérateur est du côté +z local, regarde vers −z */
  const console_ = (C, E, x, y, z, cap, l, images, graine = 1) => {
    C.ici(x, y, z, cap);
    C.pave(-l / 2, l / 2, 0, 0.72, -0.42, 0.18, M.tole, 0x343b42, { sans: 'B' });
    C.pave(-l / 2 - 0.05, l / 2 + 0.05, 0.72, 0.77, -0.46, 0.42, M.tole, 0x59626b, { sans: '' });
    C.plan([-l / 2, 0.775, 0.36], [l, 0, 0], [0, 0.10, -0.34], M.tole, 0x23282d, { pas: 1e9 });
    let q = graine * 77 + 5; const R = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let a = -l / 2 + 0.12; a < l / 2 - 0.1; a += 0.075) for (let b = 0; b < 3; b++) { if (R() < 0.42) continue;
      const k = R(), col = k < 0.5 ? [0.10, 0.9, 0.55] : k < 0.72 ? [1.3, 0.6, 0.08] : k < 0.8 ? [1.4, 0.12, 0.08] : [0.35, 0.8, 1.3], zz = 0.30 - b * 0.09, yy = 0.777 + (0.36 - zz) * 0.294;
      C.plan([a, yy + 0.004, zz], [0.036, 0, 0], [0, 0.0103, -0.035], R() < 0.3 ? M.voyant : M.lueur, col, { pas: 1e9, k: R() }); }
    C.ici(null);
    images.forEach((im, i) => { const a = ((i + 0.5) / images.length - 0.5) * l, [ex, ez] = monde(x, z, cap, a, -0.18); ecran(C, E, ex, y + 1.16, ez, cap + Math.PI, 0.94, 0.55, im, { pied: true }); });
    ombre(E, x, y, z, l, 1.0, cap);
    const c = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap)), hx = (l / 2) * c + 0.5 * s, hz = (l / 2) * s + 0.5 * c;
    bloc(x - hx, x + hx, y - 0.3, y + 1.0, z - hz, z + hz, { noClimb: false });
  };
  const caisse = (C, E, x, y, z, cap, l, h, p, c = T.vert) => {
    C.ici(x, y, z, cap); C.pave(-l / 2, l / 2, 0.06, h, -p / 2, p / 2, M.tole, c, { sans: '', pas: 0.9 });
    for (const a of [-l / 2, l / 2 - 0.05]) C.pave(a - 0.012, a + 0.062, 0, h + 0.015, -p / 2 - 0.015, p / 2 + 0.015, M.tole, T.sombre, { sans: '' });
    C.pave(-l / 2, l / 2, h * 0.72, h * 0.74, -p / 2 - 0.012, p / 2 + 0.012, M.uni, T.noir, { sans: '' }); C.ici(null);
    ombre(E, x, y, z, l + 0.2, p + 0.2, cap);
    const c2 = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap)); bloc(x - (l * c2 + p * s) / 2, x + (l * c2 + p * s) / 2, y - 0.2, y + h, z - (l * s + p * c2) / 2, z + (l * s + p * c2) / 2, { noClimb: false });
  };
  const fut = (C, E, x, y, z, c = T.bleu) => { C.tour(x, z, [[0.29, y], [0.29, y + 0.29], [0.31, y + 0.3], [0.31, y + 0.33], [0.29, y + 0.34], [0.29, y + 0.62], [0.31, y + 0.63], [0.31, y + 0.66], [0.29, y + 0.67], [0.29, y + 0.9], [0.26, y + 0.9], [0.26, y + 0.87], [0, y + 0.87]], M.tole, c, { seg: 14 }); ombre(E, x, y, z, 0.8, 0.8); bloc(x - 0.28, x + 0.28, y, y + 0.9, z - 0.28, z + 0.28, { noClimb: false }); };
  const table = (C, E, x, y, z, cap, l, p, h = 0.75, c = T.bois, mat = M.bois) => {
    C.ici(x, y, z, cap); C.pave(-l / 2, l / 2, h - 0.05, h, -p / 2, p / 2, mat, c, { sans: '', pas: 1.2 });
    for (const a of [-l / 2 + 0.08, l / 2 - 0.08]) for (const b of [-p / 2 + 0.08, p / 2 - 0.08]) C.tube([a, 0, b], [a, h - 0.05, b], 0.025, M.tole, T.acier, 5); C.ici(null);
    ombre(E, x, y, z, l, p, cap); const c2 = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap)); bloc(x - (l * c2 + p * s) / 2, x + (l * c2 + p * s) / 2, y, y + h, z - (l * s + p * c2) / 2, z + (l * s + p * c2) / 2, { noClimb: false });
  };
  const banc = (C, E, x, y, z, cap, l, c = T.bois) => { C.ici(x, y, z, cap); C.pave(-l / 2, l / 2, 0.4, 0.46, -0.17, 0.17, M.bois, c, { sans: '' }); for (const a of [-l / 2 + 0.2, l / 2 - 0.2]) C.pave(a - 0.03, a + 0.03, 0, 0.4, -0.14, 0.14, M.tole, T.acier); C.ici(null); ombre(E, x, y, z, l, 0.4, cap); };
  const armoire = (C, E, x, y, z, cap, n, c = T.acier, h = 1.95) => { // casiers de 45 cm
    C.ici(x, y, z, cap); const l = n * 0.45; C.pave(-l / 2, l / 2, 0.06, h, -0.02, 0.48, M.tole, c, { sans: 'B', pas: 1 });
    for (let i = 0; i < n; i++) { const a = -l / 2 + i * 0.45; C.pave(a + 0.015, a + 0.435, 0.1, h - 0.03, -0.045, -0.02, M.tole, c, { sans: 'BS' }); for (const b of [1.6, 1.66, 1.72]) C.plan([a + 0.33, b, -0.047], [-0.2, 0, 0], [0, 0.02, 0], M.uni, T.noir, { pas: 1e9 }); C.pave(a + 0.36, a + 0.385, 0.95, 1.08, -0.07, -0.045, M.uni, T.noir, { sans: '' }); }
    C.ici(null); const [mx, mz] = monde(x, z, cap, 0, 0.23), c2 = Math.abs(Math.cos(cap)), s = Math.abs(Math.sin(cap)); ombre(E, mx, y, mz, l, 0.6, cap); bloc(mx - (l * c2 + 0.5 * s) / 2, mx + (l * c2 + 0.5 * s) / 2, y, y + h, mz - (l * s + 0.5 * c2) / 2, mz + (l * s + 0.5 * c2) / 2);
  };
  /** tuyau le long de points, avec colliers */
  const tuyau = (C, pts, r, c, { mat = M.tole, seg = 9 } = {}) => { for (let i = 0; i + 1 < pts.length; i++) { C.tube(pts[i], pts[i + 1], r, mat, c, seg); if (i) C.geo(new THREE.SphereGeometry(r * 1.02, seg, 6).translate(...pts[i]), mat, c); } };
  const gardeCorps = (C, ax, az, bx, bz, y, { solide = true, c = T.jaune } = {}) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.6));
    for (let i = 0; i <= n; i++) { const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k; C.tube([x, y, z], [x, y + 1.08, z], 0.028, M.tole, c, 6); }
    for (const h of [1.08, 0.58]) C.tube([ax, y + h, az], [bx, y + h, bz], 0.028, M.tole, c, 6);
    if (solide) seg(ax, az, bx, bz, y - 0.1, y + 1.1);
  };

  return { bloc, seg, blocs, mur, cadre, plafonniers, ombre, chaise, ecran, console: console_, caisse, fut, table, banc, armoire, tuyau, gardeCorps, monde, teinte };
}

// ---------- images d'écran, dessinées une fois dans l'atlas (graine fixe)
export function imagesEcran(E) {
  const V = '#46f0b0', B = '#66c8ff', O = '#ffb44a', F = '#04141a';
  let q = 12345; const R = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const fond = (g, w, h, t, c) => { g.fillStyle = F; g.fillRect(0, 0, w, h); g.fillStyle = c; g.globalAlpha = 0.85; g.fillRect(0, 0, w, 14); g.globalAlpha = 1; g.fillStyle = F; g.font = '700 11px ui-monospace, monospace'; g.textBaseline = 'middle'; g.fillText(t, 6, 8); };
  const W = 256, H = 150, im = (cle, f) => E.case(`ecran-${cle}`, W, H, f);
  return {
    courbes: im('courbes', (g, w, h) => { fond(g, w, h, 'VENTILATION · GALERIES', V); for (let k = 0; k < 3; k++) { g.strokeStyle = [V, B, O][k]; g.lineWidth = 2; g.beginPath(); let y = 50 + k * 30; for (let x = 0; x < w; x += 4) { y += (R() - 0.5) * 9; y = Math.max(22 + k * 32, Math.min(56 + k * 32, y)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }),
    texte: im('texte', (g, w, h) => { fond(g, w, h, 'JOURNAL DU FORT', B); g.font = '9px ui-monospace, monospace'; g.fillStyle = '#9fe0ff'; ['06:12  relève de la garde', '06:40  café : stock critique', '07:05  brume sur la Saône', '07:30  essai des portes : OK', '08:00  boule radar : 6 tr/min', '08:14  écho 27 : un pigeon', '08:15  écho 28 : un autre pigeon', '09:02  Rafale : plein fait', '09:40  tarte aux pralines : 0 restante', '10:00  RAS'].forEach((t, i) => g.fillText(t, 8, 28 + i * 12)); }),
    plan: im('plan', (g, w, h) => { fond(g, w, h, 'PLAN DU FORT', O); g.strokeStyle = O; g.lineWidth = 1.5; for (const [a, b, c, d] of [[10, 66, 60, 12], [96, 48, 46, 46], [84, 18, 70, 26], [142, 66, 60, 10], [152, 40, 20, 22], [180, 40, 20, 22], [152, 80, 20, 18], [180, 80, 20, 18], [98, 98, 42, 26], [112, 124, 14, 24]]) g.strokeRect(a, b, c, d); g.fillStyle = V; g.beginPath(); g.arc(119, 71, 3, 0, 7); g.fill(); }),
    radar: im('radar', (g, w, h) => { fond(g, w, h, 'BOULE · VEILLE', V); g.strokeStyle = V; g.globalAlpha = 0.5; for (const r of [18, 36, 54]) { g.beginPath(); g.arc(w / 2, 84, r, 0, 7); g.stroke(); } g.globalAlpha = 1; const d = g.createConicGradient?.(-0.6, w / 2, 84); if (d) { d.addColorStop(0, 'rgba(70,240,176,.6)'); d.addColorStop(0.12, 'rgba(70,240,176,0)'); d.addColorStop(1, 'rgba(70,240,176,0)'); g.fillStyle = d; g.beginPath(); g.arc(w / 2, 84, 54, 0, 7); g.fill(); } g.fillStyle = '#dfffee'; for (let i = 0; i < 6; i++) g.fillRect(w / 2 + (R() - 0.5) * 90, 84 + (R() - 0.5) * 90, 3, 3); }),
    barres: im('barres', (g, w, h) => { fond(g, w, h, 'ÉNERGIE · GROUPES 1 À 8', O); for (let i = 0; i < 8; i++) { const k = 40 + R() * 60; g.fillStyle = k > 88 ? O : V; g.fillRect(16 + i * 29, h - 12 - k, 18, k); } }),
    meteo: im('meteo', (g, w, h) => { fond(g, w, h, 'CIEL DE LYON', B); g.fillStyle = '#9fe0ff'; g.font = '700 30px system-ui'; g.fillText('−2°', 16, 62); g.font = '10px ui-monospace, monospace'; ['vent  ouest 12 km/h', 'visibilité  40 km', 'Mont Blanc : visible', 'brume : val de Saône'].forEach((t, i) => g.fillText(t, 100, 42 + i * 16)); g.strokeStyle = B; g.beginPath(); for (let x = 0; x < w; x += 3) g.lineTo(x, 122 + Math.sin(x * 0.06) * 9); g.stroke(); }),
    onde: im('onde', (g, w, h) => { fond(g, w, h, 'SOUCHE 0 · ACTIVITÉ', '#c6ff5a'); g.strokeStyle = '#c6ff5a'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += 2) g.lineTo(x, 84 + Math.sin(x * 0.21) * 24 * Math.exp(-(((x - 128) / 60) ** 2)) + (R() - 0.5) * 6); g.stroke(); }),
    coeur: im('coeur', (g, w, h) => { fond(g, w, h, 'LIT 2 · POULS 62', V); g.strokeStyle = V; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += 2) { const p = x % 64; g.lineTo(x, 84 - (p > 28 && p < 32 ? 40 : p > 32 && p < 36 ? -18 : p > 44 && p < 54 ? 8 : 0)); } g.stroke(); }),
  };
}
