// L'AUTOROUTE : PANNEAUX (28/12/2026). Bleus à lettres blanches (distances des vraies villes du parcours), bruns « on
// arrive quelque part » au dessin inventé, plaques de tunnel et de viaduc avec leur vraie longueur. Aucun logo de société.
import * as THREE from 'three';
import { matiereLot, Lot, ACIER, SOMBRE } from './autorouteDecor.js';

/** [nom, latitude, longitude] : villes du parcours, dans l'ordre */
export const VILLES = [['Montluel', 45.8517, 5.0570], ['Ambérieu', 45.9576, 5.3420], ['Pont-d’Ain', 46.0469, 5.3386], ['Nantua', 46.1531, 5.6068], ['Bellegarde', 46.1080, 5.8262], ['Saint-Julien', 46.1443, 6.0829], ['Annemasse', 46.1934, 6.2341], ['Bonneville', 46.0785, 6.4006], ['Cluses', 46.0604, 6.5803], ['Sallanches', 45.9360, 6.6310], ['Le Fayet', 45.9080, 6.7010], ['Chamonix', 45.9237, 6.8694]];
const BRUNS = [['Cité médiévale', 'de Pérouges', 45.9037, 5.1796, 'village'], ['Monts du', 'Bugey', 46.06, 5.42, 'monts'], ['Lac de', 'Nantua', 46.1531, 5.6068, 'lac'], ['Le Haut-Jura', '', 46.13, 5.72, 'sapins'], ['Vallée de', 'la Valserine', 46.1180, 5.8262, 'viaduc'], ['Le Salève', '', 46.1300, 6.1500, 'falaise'], ['Lac Léman', '', 46.1900, 6.2500, 'lac'], ['Les Aravis', '', 46.0650, 6.5000, 'cimes'], ['Pays du', 'Mont Blanc', 45.9700, 6.6350, 'mont'], ['Vallée de', 'Chamonix', 45.9200, 6.7400, 'mont']];
const LC = 256, HC = 128, COLS = 8, RANGS = 16;

function motif(g, x, y, w, h, m) { // silhouettes blanches sur fond brun, inventées
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f4ecdc'; const P = (L) => { g.beginPath(); L.forEach(([a, b], k) => (k ? g.lineTo(x + a * w, y + b * h) : g.moveTo(x + a * w, y + b * h))); g.closePath(); g.fill(); };
  if (m === 'lac') { P([[0, 0.55], [0.2, 0.25], [0.34, 0.42], [0.55, 0.12], [0.8, 0.45], [1, 0.3], [1, 0.6], [0, 0.6]]); g.fillStyle = '#9fc3d8'; for (let k = 0; k < 3; k++) g.fillRect(x + w * 0.08 * k, y + h * (0.68 + k * 0.1), w * (1 - 0.16 * k), h * 0.045); } else if (m === 'village') { P([[0.05, 1], [0.05, 0.6], [0.18, 0.45], [0.3, 0.6], [0.3, 0.5], [0.42, 0.5], [0.42, 0.25], [0.5, 0.02], [0.58, 0.25], [0.58, 0.55], [0.72, 0.4], [0.86, 0.55], [0.95, 0.7], [0.95, 1]]); g.fillStyle = '#6b4326'; for (const [a, b] of [[0.14, 0.7], [0.47, 0.35], [0.7, 0.7]]) g.fillRect(x + a * w, y + b * h, w * 0.06, h * 0.12); } else if (m === 'viaduc') { P([[0, 0.3], [1, 0.3], [1, 0.42], [0, 0.42]]); for (let k = 0; k < 5; k++) P([[0.06 + k * 0.21, 0.4], [0.12 + k * 0.21, 0.4], [0.13 + k * 0.21, 1], [0.05 + k * 0.21, 1]]); } else if (m === 'sapins') for (const [a, b] of [[0.2, 0.3], [0.48, 0.05], [0.77, 0.25]]) P([[a, b], [a + 0.09, b + 0.25], [a + 0.05, b + 0.25], [a + 0.13, b + 0.5], [a + 0.03, b + 0.5], [a + 0.03, b + 0.68], [a - 0.03, b + 0.68], [a - 0.03, b + 0.5], [a - 0.13, b + 0.5], [a - 0.05, b + 0.25], [a - 0.09, b + 0.25]]); else if (m === 'falaise') P([[0, 0.7], [0.15, 0.3], [0.85, 0.22], [0.95, 0.75], [1, 1], [0, 1]]);
  else if (m === 'monts') P([[0, 0.75], [0.25, 0.4], [0.5, 0.65], [0.72, 0.35], [1, 0.7], [1, 1], [0, 1]]); else if (m === 'cimes') P([[0, 1], [0.14, 0.45], [0.22, 0.6], [0.36, 0.2], [0.47, 0.5], [0.6, 0.12], [0.72, 0.52], [0.84, 0.3], [1, 1]]); else { P([[0, 1], [0.12, 0.62], [0.22, 0.7], [0.36, 0.34], [0.5, 0.1], [0.64, 0.12], [0.78, 0.42], [0.86, 0.36], [1, 0.8], [1, 1]]); g.fillStyle = '#6b4326'; g.beginPath(); g.moveTo(x + w * 0.36, y + h * 0.7); g.lineTo(x + w * 0.46, y + h * 0.42); g.lineTo(x + w * 0.52, y + h * 0.62); g.lineTo(x + w * 0.62, y + h * 0.4); g.lineTo(x + w * 0.68, y + h * 0.75); g.closePath(); g.fill(); }
  g.restore();
}

/** `lieu(lat, lon)` → position dans ce monde */
export function poserPanneaux(A, { G, mettre, lieu }) {
  const T = A.T, J = A.J, L = [], pres = (lat, lon) => { const [x, z] = lieu(lat, lon); let q = 1e18, m = 0; for (let i = 0; i < T.n; i += 4) { const e = (x - T.xz[i * 2]) ** 2 + (z - T.xz[i * 2 + 1]) ** 2; if (e < q) { q = e; m = i; } } return m * T.pas; };
  const V = VILLES.map(([n, a, b]) => [n, pres(a, b)]); A.villes = V;
  const km = (s, v) => Math.max(1, Math.round((v - s) / 1000));
  // distances : après chaque ville, les trois suivantes, sur un portique une fois sur deux
  V.forEach(([, s], k) => { const at = s + 2600, suite = V.slice(k + 1).filter((v) => v[1] > at + 2500); if (!suite.length || at > T.fin - 4000) return; const C = [suite[0], suite.length > 2 ? suite[1] : null, suite.at(-1)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i); L.push({ s: at, type: k % 2 ? 'bleu' : 'portique', lignes: C.map((v) => [v[0], km(at, v[1])]) }); });
  L.push({ s: 9500, type: 'portique', lignes: [['Ambérieu', km(9500, V[1][1])], ['Genève', km(9500, V[5][1]) + 8], ['Chamonix', km(9500, V.at(-1)[1])]] });
  L.push({ s: A.fin - 60, type: 'portique', lignes: [['CHAMONIX', '🏔'], ['Arrivée', '🏁']] }); // (la ligne du chrono : chronoChamonix.js)
  for (const [a, b, la, lo, m] of BRUNS) L.push({ s: Math.max(6000, pres(la, lo) - 1600), type: 'brun', a, b, m });
  for (const [s0, s1] of J.tunnels) if (s1 - s0 > 180) L.push({ s: s0 - 260, type: 'plaque', a: 'TUNNEL', b: `${(Math.round((s1 - s0) / 10) * 10).toLocaleString('fr-FR')} m`, m: 'tunnel' });
  for (const [s0, s1, h] of J.ponts) if (s1 - s0 > 260 && h > 14) L.push({ s: s0 - 90, type: 'plaque', a: 'VIADUC', b: `${(Math.round((s1 - s0) / 10) * 10).toLocaleString('fr-FR')} m`, m: 'viaduc' });
  for (const p of L) { let g = 0; while (g++ < 12 && p.s < A.fin - 100 && (T.tunnel(p.s) || T.tunnel(p.s + 40) || T.pont(p.s))) p.s -= 60; } L.sort((a, b) => a.s - b.s); L.length = Math.min(L.length, COLS * RANGS);
  // ---------- atlas
  const c = document.createElement('canvas'); c.width = LC * COLS; c.height = HC * RANGS; const g = c.getContext('2d'); g.textBaseline = 'middle';
  const texte = (t, x, y, w, px, al = 'left') => { let k = px; g.textAlign = al; do { g.font = `700 ${k}px "Arial Narrow",Arial,sans-serif`; k -= 1; } while (g.measureText(t).width > w && k > 12); g.fillText(t, x, y); };
  L.forEach((p, k) => {
    const x = (k % COLS) * LC, y = Math.floor(k / COLS) * HC, F = (f, b) => { g.fillStyle = b; g.fillRect(x, y, LC, HC); g.fillStyle = f; g.beginPath(); g.roundRect(x + 5, y + 5, LC - 10, HC - 10, 10); g.fill(); };
    if (p.type === 'brun') { F('#6b4326', '#f4ecdc'); motif(g, x + 14, y + 14, 92, 100, p.m); g.fillStyle = '#f4ecdc'; texte(p.a, x + 116, y + (p.b ? 46 : 64), 128, 27); if (p.b) texte(p.b, x + 116, y + 82, 128, 27); } else if (p.type === 'plaque') { F('#f3f3ee', '#1c1c1c'); g.fillStyle = '#1c1c1c'; if (p.m === 'tunnel') { g.beginPath(); g.moveTo(x + 24, y + 96); g.lineTo(x + 24, y + 64); g.arc(x + 58, y + 64, 34, Math.PI, 0); g.lineTo(x + 92, y + 96); g.closePath(); g.fill(); } else { g.fillRect(x + 20, y + 44, 76, 9); for (let e = 0; e < 3; e++) g.fillRect(x + 27 + e * 26, y + 50, 7, 46); } texte(p.a, x + 110, y + 48, 132, 30); texte(p.b, x + 110, y + 86, 132, 28); } else { F('#1450a0', '#ffffff'); g.fillStyle = '#fff'; const n = p.lignes.length; p.lignes.forEach(([t, d], e) => { const yy = y + 64 + (e - (n - 1) / 2) * 34; texte(t, x + 20, yy, 158, 28); texte(String(d), x + LC - 20, yy, 60, 28, 'right'); }); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.12 }); mat.userData.noSeason = true; mat.defines = { NO_SNOW: '' };
  L.forEach((p, k) => {
    const s = Math.max(0, p.s), q = T.a(s, {}), port = p.type === 'portique', l = port ? 5.6 : p.type === 'plaque' ? 2.4 : 4.4, h = l / 2, d = port ? 0.6 : q.dr + (p.type === 'plaque' ? 1.7 : 3.4), y0 = port ? 5.5 : p.type === 'plaque' ? 1.3 : 2.2, y = T.chaussee(Math.min(d, q.dr), q), o = new THREE.Group(); p.o = o; p.k = k;
    const X = [-q.tz, 0, q.tx], Z = [q.tx, 0, q.tz], P = (u, v, w) => [X[0] * u + Z[0] * w, v, X[2] * u + Z[2] * w], c0 = k % COLS, r0 = Math.floor(k / COLS), u0 = c0 / COLS, u1 = (c0 + 1) / COLS, v1 = 1 - r0 / RANGS, v0 = 1 - (r0 + 1) / RANGS;
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute([P(-l / 2, y0, -0.06), P(l / 2, y0, -0.06), P(l / 2, y0 + h, -0.06), P(-l / 2, y0 + h, -0.06)].flat(), 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(Array(4).fill([-Z[0], 0.15, -Z[2]]).flat(), 3)); ge.setIndex([0, 1, 2, 0, 2, 3]);
    const B = new Lot(), boite = (a, b, c1, d1, e, f, col) => { const C = [[a, e], [b, e], [b, f], [a, f]]; for (let j = 0; j < 4; j++) { const [u, w] = C[j], [u2, w2] = C[(j + 1) % 4]; B.quad(P(u, c1, w), P(u2, c1, w2), P(u2, d1, w2), P(u, d1, w), col); } B.quad(P(a, d1, e), P(b, d1, e), P(b, d1, f), P(a, d1, f), col); B.quad(P(a, c1, e), P(b, c1, e), P(b, c1, f), P(a, c1, f), col); };
    boite(-l / 2, l / 2, y0, y0 + h, -0.04, 0.04, [0.36, 0.37, 0.38]);
    if (port) { const a = q.dr + 0.7 - d, b = (q.ec > 4 ? -q.ch / 2 - 1.2 : -q.ga - 0.7) - d; for (const u of [a, b]) boite(u - 0.16, u + 0.16, -1.2, y0 + h + 0.3, 0.05, 0.37, ACIER); for (const v of [y0 + 0.5, y0 + h - 0.6]) boite(Math.min(a, b), Math.max(a, b), v, v + 0.26, 0.08, 0.34, ACIER); } else for (const u of [-l * 0.3, l * 0.3]) boite(u - 0.07, u + 0.07, -3.5, y0 + h - 0.1, 0.05, 0.19, SOMBRE);
    const a = new THREE.Mesh(ge, mat), b = new THREE.Mesh(B.geo(), matiereLot()); a.name = b.name = 'autoroute-panneau'; mettre(o, a); mettre(o, b); o.position.set(q.x - q.tz * d, y, q.z + q.tx * d); o.visible = false; Object.assign(o.userData, { noCull: true, noTile: true, garderLoin: true }); THREE.Object3D.prototype.add.call(G, o); o.updateMatrixWorld(true);
  });
  return { liste: L, mat, maj() { for (const p of L) p.o.visible = A.proche && Math.abs(p.s - A.s) < 1600 && p.s > A.debut && p.s < A.fin; } };
}
