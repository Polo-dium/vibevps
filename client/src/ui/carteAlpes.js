// LA CARTE HORS DE LYON (30/12/2026, Polo : « la carte de Chamonix, c'est tout noir, je galérais à retrouver Lyon ») : ce que
// ui/map.js dessine sous les rues, et les noms des lieux lointains.
//   de loin   la photo aérienne des Alpes, de Lyon au Cervin (world/alpes.js, déjà chargée en vol), ombrée par son relief :
//             la même dans les trois mondes (Lyon, le ciel, Chamonix), chacun dans son repère
//   de près   à Chamonix et sur la route des Alpes : relief ombré du massif, teinté par l'altitude, cuit par tranches
import { X0, Z0, X1, Z1, lieu, versMonde } from '../../../shared/alpes.js';
import { REPERES } from '../../../shared/reperesAlpes.js';

export const LARGE = 26; // mètres par pixel au-delà desquels on ne lit plus une ville : photo et grands noms seulement
export const CREDIT = 'photo et relief : IGN ; Sentinel-2 cloudless par EOX, données Copernicus modifiées';
const km = (d) => (d >= 9950 ? `${Math.round(d / 1000)} km` : d >= 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d)} m`);
export { km };

/** teinte (r, g, b) d'une altitude, ton sombre de la carte */
export function teinte(y, neige) {
  const P = [[500, 34, 54, 44], [1200, 40, 58, 46], [1900, 58, 66, 54], [2500, 78, 80, 78], [3100, 116, 126, 138], [4800, 176, 192, 208]]; let i = 0; while (i < P.length - 2 && y > P[i + 1][0]) i++;
  const a = P[i], b = P[i + 1], k = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))), c = [1, 2, 3].map((q) => a[q] + (b[q] - a[q]) * k), n = Math.max(0, Math.min(1, (y - neige) / 500)) * 0.35;
  return [c[0] + (190 - c[0]) * n, c[1] + (205 - c[1]) * n, c[2] + (220 - c[2]) * n];
}
/** éclairage d'une pente (dx, dz : montée par mètre vers l'est et vers le sud), soleil au nord-ouest comme sur toute carte */
export const ombre = (dx, dz) => { const l = Math.hypot(dx, dz, 1); return Math.max(0.35, Math.min(1.55, 0.42 + 0.85 * ((dx * 0.55 + dz * 0.55 + 0.63) / l))); };

export function creerCarteAlpes(ctx) {
  const A = () => ctx.alpes ?? null, C = { photo: null, relief: null };
  /** rectangle couvert, dans le repère du monde, ou null (carte de la ville seule) */
  C.etendue = () => { const a = A(); if (!a) return null; const [x0, z0] = versMonde(a.repere, X0, Z0), [x1, z1] = versMonde(a.repere, X1, Z1); return { x0, z0, x1, z1 }; };
  C.lieux = () => { const a = A(); return (C.l ??= !a ? [] : REPERES.map(([nom, lat, lon, alt, mont]) => { const [x, z] = versMonde(a.repere, ...lieu(lat, lon)); return { nom, x, z, alt, mont: !!mont }; })); };
  /** sommets et villages du massif où l'on est */
  C.locaux = () => { const d = ctx.montagne?.data; if (!d || ctx.ville === 'montsdor') return [];
    const RANG = { town: 9000, village: 8000, hamlet: 1500 }; // (les bourgs d'abord, puis les sommets par altitude, puis les hameaux)
    return (C.p ??= [...(d.places ?? []).map((p) => ({ nom: p[2], x: p[0], z: p[1], r: RANG[p[3]] ?? 1000 })), ...(d.peaks ?? []).map((p) => ({ nom: String(p[3] ?? '').split(' / ')[0], x: p[0], z: p[1], alt: p[2], mont: true, r: p[2] }))].filter((p) => p.nom).sort((a, b) => b.r - a.r)); };

  /** la photo des Alpes est-elle prête ? Sinon on la demande ; `quand` est appelé à son arrivée */
  C.demander = (quand) => { const a = A(); if (!a) return false; if (C.photo) return true; if (a.etat === 'pret') { cuire(a); return true; } if (a.etat !== 'echec' && !C.attend) { C.attend = true; a.charger().then(() => { if (a.etat === 'pret') quand(); }); } return false; };
  function cuire(a) {
    const { im, H, nx, nz, pas } = a.carte(), c = document.createElement('canvas'); c.width = 2048; c.height = Math.round((2048 * (Z1 - Z0)) / (X1 - X0)); const g = c.getContext('2d');
    if ('filter' in g) g.filter = 'brightness(1.25) saturate(0.9) contrast(0.9)'; g.drawImage(im, 0, 0, c.width, c.height); if ('filter' in g) g.filter = 'none';
    const o = document.createElement('canvas'); o.width = nx; o.height = nz; const q = o.getContext('2d'), I = q.createImageData(nx, nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, dx = (H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)]) / (2 * pas), dz = (H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i]) / (2 * pas), v = Math.max(0, Math.min(255, 118 * ombre(dx * 1.1, dz * 1.1) + 4)); I.data[k * 4] = I.data[k * 4 + 1] = I.data[k * 4 + 2] = v; I.data[k * 4 + 3] = 255; }
    q.putImageData(I, 0, 0); g.globalCompositeOperation = 'overlay'; g.imageSmoothingEnabled = true; g.drawImage(o, 0, 0, c.width, c.height); C.photo = c;
  }
  C.dessinerPhoto = (g, sx, sz) => { if (!C.photo) return false; const e = C.etendue(); g.imageSmoothingEnabled = true; g.drawImage(C.photo, sx(e.x0), sz(e.z0), sx(e.x1) - sx(e.x0), sz(e.z1) - sz(e.z0)); return true; };

  /** relief ombré du massif (générateur : une tranche par appel) */
  C.cuireRelief = function* () {
    const M = ctx.montagne; if (!M?.H || !['chamonix', 'route'].includes(ctx.ville)) return;
    const b = ctx.worldBound, n = Math.min(1200, Math.round(b / 10)), p = (2 * b) / n, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), I = g.createImageData(n, 1), h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) h[j * n + i] = M.H(-b + (i + 0.5) * p, -b + (j + 0.5) * p); if (j % 12 === 11) yield; }
    // (pentes prises sur 5 rangs : d'un rang à l'autre, le relevé fait des marches, la carte sortait rayée)
    const r = (k) => Math.max(0, Math.min(n - 1, k));
    for (let j = 0; j < n; j++) {
      const a = r(j - 2) * n, a1 = r(j - 1) * n, m = j * n, d1 = r(j + 1) * n, d = r(j + 2) * n;
      for (let i = 0; i < n; i++) { const t = teinte(h[m + i], M.snowLine ?? 2800), o = ombre((h[m + r(i + 2)] + 2 * h[m + r(i + 1)] - 2 * h[m + r(i - 1)] - h[m + r(i - 2)]) / (8 * p), (h[d + i] + 2 * h[d1 + i] - 2 * h[a1 + i] - h[a + i]) / (8 * p)); I.data[i * 4] = t[0] * o; I.data[i * 4 + 1] = t[1] * o; I.data[i * 4 + 2] = t[2] * o; I.data[i * 4 + 3] = 255; }
      g.putImageData(I, 0, j); if (j % 24 === 23) yield;
    }
    C.relief = { c, b };
  };

  /** noms sans chevauchement : ▲ sommets, ● villes */
  C.noms = (g, sx, sz, W, H, mpp) => {
    const loin = mpp > LARGE || !ctx.montagne, L = loin ? C.lieux() : C.locaux(), pris = []; if (!L.length || (loin && mpp < 14 && ctx.mapGeo)) return;
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let n = 0;
    for (const p of L) {
      const a = sx(p.x), b = sz(p.z); if (a < -40 || b < 0 || a > W || b > H) continue; const gros = p.nom === 'Lyon'; g.font = `${gros ? 700 : 600} ${gros ? 15 : 12}px system-ui, sans-serif`;
      const w = g.measureText(p.nom).width, r = [a - 7, b - 9, a + 11 + w, b + (p.alt && p.mont ? 20 : 9)]; if (pris.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue; pris.push(r);
      const col = p.mont ? '#ffffff' : '#ffd98a'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,14,20,0.9)'; g.fillStyle = col; g.beginPath(); if (p.mont) { g.moveTo(a, b - 6); g.lineTo(a + 6, b + 5); g.lineTo(a - 6, b + 5); g.closePath(); } else g.arc(a, b, gros ? 6 : 4, 0, 7); g.stroke(); g.fill();
      g.strokeText(p.nom, a + 9, b); g.fillText(p.nom, a + 9, b); if (p.mont && p.alt) { g.font = '500 10px system-ui, sans-serif'; const t = `${Math.round(p.alt).toLocaleString('fr-FR')} m`; g.strokeText(t, a + 9, b + 13); g.fillText(t, a + 9, b + 13); }
      if (++n > 60) break;
    }
    g.textBaseline = 'alphabetic';
  };
  C.sous = (px, py, sx, sz, mpp) => (mpp > LARGE || !ctx.montagne ? C.lieux() : C.locaux()).find((p) => Math.hypot(sx(p.x) - px, sz(p.z) - py) < 18) ?? null;
  return C;
}
