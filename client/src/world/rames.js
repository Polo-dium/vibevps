// RAMES vues de dehors (24/12/2026) : le train rouge de la vallée et celui de
// la mer de Glace, à quai. Dessin inventé, sans marque : caisse galbée, baies
// vitrées, portes, cabines arrondies, bogies. Une géométrie par rame, couleurs
// de sommets, posée le long de la voie (chaque voiture suit la courbe).
import * as THREE from 'three';
import { Maille } from './aiguilleOutils.js';

const ROUGE = [0.47, 0.03, 0.035], CREME = [0.78, 0.74, 0.64], TOIT = [0.27, 0.28, 0.3], VITRE = [0.035, 0.05, 0.065], NOIR = [0.045, 0.047, 0.05], FEU = [1, 0.95, 0.8];
export const LIVREES = { vallee: { bas: ROUGE, haut: CREME, porte: CREME, filet: [0.85, 0.83, 0.78] }, glace: { bas: [0.42, 0.025, 0.03], haut: [0.42, 0.025, 0.03], porte: [0.33, 0.02, 0.025], filet: CREME } };
// demi-section : [x, y au-dessus du rail]
const SEC = [[1.24, 0.5], [1.37, 0.98], [1.39, 2.0], [1.36, 2.98], [1.27, 3.28], [0.82, 3.56], [0, 3.66]];

// voiture de longueur L, avant en −z ; `cab` : −1 cabine devant, +1 derrière, 0 aucune
export function voitureGeo(m, L, cab, V) {
  const h = L / 2, portes = [-L * 0.3, L * 0.3], zs = [];
  const pas = 1.75, dedans = (z) => portes.some((p) => Math.abs(z - p) < 0.72);
  const mur0 = -h + (cab < 0 ? 2.3 : 0.5), mur1 = h - (cab > 0 ? 2.3 : 0.5);
  const cassures = new Set([-h, h, mur0, mur1, ...portes.flatMap((p) => [p - 0.72, p + 0.72, p - 0.05, p + 0.05])]);
  for (let z = mur0; z < mur1; z += pas) { cassures.add(z); cassures.add(z + 0.22); }
  if (cab) for (const e of [0, 0.35, 0.8, 1.5]) cassures.add(cab < 0 ? -h + e : h - e);
  for (const z of [...cassures].sort((a, b) => a - b)) if (!zs.length || z - zs.at(-1) > 0.03) zs.push(z);
  // rétrécissement du nez : largeur, et le haut de la caisse recule (pare-brise couché)
  const nez = (z) => { if (!cab) return 0; const e = cab < 0 ? z + h : h - z; return e < 1.5 ? (1 - e / 1.5) ** 2 : 0; };
  const pt = (z, k, s) => { const [x, y] = SEC[k], n = nez(z), r = Math.max(0, y - 1.5) * 0.36 * n; return [s * x * (1 - 0.2 * n), y - (k > 3 ? 0.32 * n : 0), z - cab * r]; };
  for (let i = 0; i + 1 < zs.length; i++) {
    const z0 = zs[i], z1 = zs[i + 1], zc = (z0 + z1) / 2, por = dedans(zc), hors = zc < mur0 || zc > mur1, cabine = cab && (cab < 0 ? zc < mur0 : zc > mur1);
    const t = (zc - mur0) / pas, plein = t - Math.floor(t) < 0.22 / pas;
    for (const s of [-1, 1]) for (let k = 0; k + 1 < SEC.length; k++) {
      const joint = por && portes.some((p) => Math.abs(zc - p) < 0.05);
      let c = k === 0 ? NOIR : k === 1 ? V.bas : k === 3 ? V.haut : TOIT;
      if (k === 2) c = por ? VITRE : hors && !cabine ? V.haut : cabine ? (Math.abs(Math.abs(zc) - h) < 1.5 ? VITRE : V.bas) : plein ? V.haut : VITRE;
      if (por && k >= 1 && k <= 3 && !(k === 2)) c = V.porte;
      if (joint && k >= 1 && k <= 3) c = NOIR;
      const a = pt(z0, k, s), b = pt(z1, k, s), d = pt(z1, k + 1, s), e = pt(z0, k + 1, s);
      if (s > 0) m.quad(a, e, d, b, c); else m.quad(a, b, d, e, c);
    }
    if (!hors) for (const s of [-1, 1]) m.pave(Math.min(s * 1.395, s * 1.405), Math.max(s * 1.395, s * 1.405), 1.84, 1.95, z0, z1, V.filet);
  }
  // bouts
  for (const s of [-1, 1]) {
    const z = s * h, c = cab === s;
    for (let k = 0; k + 1 < SEC.length; k++) {
      const a = pt(z, k, -1), b = pt(z, k, 1), d = pt(z, k + 1, 1), e = pt(z, k + 1, -1), col = c ? (k === 0 ? NOIR : k === 1 ? V.bas : k === 2 || k === 3 ? VITRE : TOIT) : NOIR;
      if (s < 0) m.quad(a, e, d, b, col); else m.quad(a, b, d, e, col);
    }
    if (c) {
      for (const x of [-0.72, 0.72]) m.pave(x - 0.17, x + 0.17, 1.12, 1.3, Math.min(z, z + s * 0.03), Math.max(z, z + s * 0.03), FEU);
      m.pave(-0.9, 0.9, 0.55, 0.8, Math.min(z, z + s * 0.12), Math.max(z, z + s * 0.12), NOIR); // attelage, chasse-corps
      m.pave(-0.75, 0.75, 0.2, 0.5, Math.min(z - s * 0.4, z), Math.max(z - s * 0.4, z), NOIR);
      m.barre([0, 2.0, z + s * 0.01], [0, 2.95, z - s * 0.42], 0.05, V.bas);
    } else m.pave(-0.7, 0.7, 0.8, 2.9, Math.min(z, z + s * 0.32), Math.max(z, z + s * 0.32), NOIR); // soufflet
  }
  // dessous et bogies
  m.pave(-1.15, 1.15, 0.42, 0.62, -h + 0.8, h - 0.8, NOIR);
  for (const zb of [-h + 3.4, h - 3.4]) {
    m.pave(-1.05, 1.05, 0.28, 0.52, zb - 1.35, zb + 1.35, NOIR);
    for (const dz of [-0.95, 0.95]) for (const x of [-0.74, 0.74]) m.cylindre(x, 0.42, zb + dz, 0.4, 0.13, 10, [0.1, 0.1, 0.105], 'x');
  }
  // toit : climatisation, pantographe replié
  m.pave(-0.62, 0.62, 3.6, 3.84, -2.4, 0.6, [0.34, 0.35, 0.37]);
  if (cab) { m.pave(-0.5, 0.5, 3.6, 3.72, 2.2 * -cab - 0.7, 2.2 * -cab + 0.7, NOIR); for (const x of [-0.42, 0.42]) m.barre([x, 3.74, 2.2 * -cab - 0.65], [x * 0.6, 3.98, 2.2 * -cab + 0.6], 0.05, NOIR); }
}

// rame de n voitures centrée en d0 sur la voie ; rend { mesh, boites } (boîtes tournées pour les collisions)
export function rame(voie, d0, { n = 3, L = 24.6, livree = 'vallee', nom = 'rame' } = {}) {
  const g = new THREE.Group(), boites = [];
  const mat = (rame.mat ??= new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (let i = 0; i < n; i++) {
    const cle = `${livree}|${L}|${i === 0 ? -1 : i === n - 1 ? 1 : 0}`;
    const geo = ((rame.cache ??= new Map()).get(cle) ?? (() => { const m = new Maille(); voitureGeo(m, L, i === 0 ? -1 : i === n - 1 ? 1 : 0, LIVREES[livree]); const x = m.geo(); rame.cache.set(cle, x); return x; })());
    const d = d0 + ((n - 1) / 2 - i) * (L + 0.62), e = L * 0.34; // (i = 0 : la plus loin, avant vers d croissant)
    const [ax, az] = voie.at(d - e), [bx, bz] = voie.at(d + e), ya = voie.y(d - e), yb = voie.y(d + e);
    const c = new THREE.Mesh(geo, mat);
    c.position.set((ax + bx) / 2, (ya + yb) / 2 + 0.12, (az + bz) / 2);
    c.rotation.set(Math.atan2(yb - ya, 2 * e), Math.atan2(-(bx - ax), -(bz - az)), 0, 'YXZ');
    c.castShadow = c.receiveShadow = true;
    g.add(c);
    boites.push([c.position.x, c.position.z, c.rotation.y, L / 2, 1.38, c.position.y]);
  }
  g.name = nom;
  return { groupe: g, boites };
}
