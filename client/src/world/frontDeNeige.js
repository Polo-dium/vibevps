// FRONT DE NEIGE (28/12/2026, d'après une photo de La Plagne envoyée par Polo) : au pied et en haut des remontées,
// une terrasse de bois au soleil — transats de toile rouge face à la pente, parasols refermés, comptoir à vin chaud,
// râtelier de skis, oriflammes. On s'y assoit (E), on boit quelque chose (E). Emplacements CHERCHÉS sur la carte (sol
// à peu près plat, ni route, ni bâtiment, ni voie) : les mêmes chez tous. Aucune marque, un seul maillage par terrasse.
import * as THREE from 'three';
import { Maille } from './aiguilleOutils.js';
import { lodInstances } from '../render/instlod.js';
import { EN } from '../i18n.js';

const L = 15, P = 9, T = (fr, en) => (EN ? en : fr); // largeur, profondeur de la terrasse
const BOIS = [[0.30, 0.19, 0.105], [0.26, 0.16, 0.09], [0.33, 0.215, 0.12]], ROUGE = [0.5, 0.035, 0.03], BLANC = [0.8, 0.78, 0.74], NEIGE = [0.86, 0.89, 0.95], FER = [0.16, 0.17, 0.18], SOMBRE = [0.12, 0.075, 0.045];
const VOILES = [[0.75, 0.05, 0.04], [0.95, 0.42, 0.03], [0.03, 0.2, 0.55], [0.95, 0.62, 0.05], [0.02, 0.36, 0.32]];
const hash = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** transats : [u, v] sur la terrasse (v > 0 vers la pente) */
export const TRANSATS = []; for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) TRANSATS.push([-5.6 + k * 1.5 + (r % 2) * 0.35, 2.6 - r * 2.15]);

/** cherche une place : { x, z, y, yaw } ou null. `libre(x, z)` : ni route ni mur ; `haut` = point regardé */
export function chercherPlace({ H, libre, mur = () => false, cx, cz, haut, rmin = 20, rmax = 75 }) {
  let best = null; const f0 = Math.atan2(haut[0] - cx, haut[1] - cz);
  for (let r = rmin; r <= rmax; r += 6) for (let a = 0; a < 20; a++) for (const e0 of [0, 0.6, -0.6, 1.2, -1.2]) {
    const x = cx + Math.sin(a * 0.314) * r, z = cz + Math.cos(a * 0.314) * r, yaw = f0 + e0; let lo = 1e9, hi = -1e9, ok = true; const c = Math.cos(yaw), s = Math.sin(yaw);
    if (best && r * 0.12 + Math.abs(e0) * 4 > best.note) continue;
    for (let i = -2; i <= 2 && ok; i++) for (let j = -2; j <= 2; j++) { const u = i * (L / 4 + 0.6), v = j * (P / 4 + 0.8), X = x + u * c + v * s, Z = z - u * s + v * c, y = H(X, Z); lo = Math.min(lo, y); hi = Math.max(hi, y); if (hi - lo > 2.1 || !libre(X, Z)) { ok = false; break; } }
    if (!ok) continue; let vue = Math.abs(e0) * 4; // (un immeuble devant les transats : on se tourne un peu, sinon on se pose ailleurs)
    for (let d = 9; d < 80; d += 5) if ([-0.22, 0, 0.22].some((e) => mur(x + Math.sin(yaw + e) * d, z + Math.cos(yaw + e) * d))) { vue += 14 - d * 0.12; break; }
    const note = (hi - lo) * 10 + r * 0.12 + vue; if (!best || note < best.note) best = { note, x, z, y: hi + 0.16, bas: lo, yaw };
  }
  return best;
}

function terrasse(q, H, neige, graine) {
  const m = new Maille(), c = Math.cos(q.yaw), s = Math.sin(q.yaw), W = (u, h, v) => [q.x + u * c + v * s, q.y + h, q.z - u * s + v * c], h = (u, v) => { const a = W(u, 0, v); return H(a[0], a[2]) - q.y; };
  const pave = (u0, u1, h0, h1, v0, v1, col) => m.coins([W(u0, h0, v0), W(u1, h0, v0), W(u1, h0, v1), W(u0, h0, v1)], [W(u0, h1, v0), W(u1, h1, v0), W(u1, h1, v1), W(u0, h1, v1)], col), barre = (a, b, e, col) => m.barre(W(...a), W(...b), e, col);
  // plancher, jupe, poteaux, marches côté pente
  for (let k = 0; k < 64; k++) { const u = -L / 2 + (k * L) / 64; pave(u + 0.007, u + L / 64 - 0.007, -0.05, 0, -P / 2, P / 2, BOIS[Math.floor(hash(k, graine) * 3)].map((c) => c * (0.88 + 0.24 * hash(graine, k)))); }
  const bas = q.bas - q.y - 0.5; for (const [u0, u1, v0, v1] of [[-L / 2, L / 2, -P / 2, -P / 2 + 0.06], [-L / 2, L / 2, P / 2 - 0.06, P / 2], [-L / 2, -L / 2 + 0.06, -P / 2, P / 2], [L / 2 - 0.06, L / 2, -P / 2, P / 2]]) pave(u0, u1, bas, -0.05, v0, v1, SOMBRE);
  for (let k = 1; k <= 3; k++) { const v = P / 2 + k * 0.34; if (h(0, v) < -0.17 * k + 0.02) pave(-1.6, 1.6, Math.min(h(0, v) - 0.2, -0.17 * k - 0.1), -0.17 * k, v - 0.34, v, BOIS[k % 3]); }
  // garde-corps au dos et sur les côtés, coussin de neige sur la lisse
  const lisse = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 1.9); for (let k = 0; k <= n; k++) { const u = a[0] + ((b[0] - a[0]) * k) / n, v = a[1] + ((b[1] - a[1]) * k) / n; pave(u - 0.045, u + 0.045, 0, 1.0, v - 0.045, v + 0.045, BOIS[1]); } for (const y of [0.42, 0.72]) barre([a[0], y, a[1]], [b[0], y, b[1]], 0.05, BOIS[2]); barre([a[0], 1.03, a[1]], [b[0], 1.03, b[1]], 0.11, BOIS[0]); if (neige) barre([a[0], 1.13, a[1]], [b[0], 1.13, b[1]], 0.1, NEIGE); };
  lisse([-L / 2 + 0.1, -P / 2 + 0.1], [L / 2 - 0.1, -P / 2 + 0.1]); lisse([-L / 2 + 0.1, -P / 2 + 0.1], [-L / 2 + 0.1, P / 2 - 0.1]); lisse([L / 2 - 0.1, -P / 2 + 0.1], [L / 2 - 0.1, P / 2 - 2.4]);
  // transats : châssis de hêtre, toile rouge à bande blanche qui ploie
  TRANSATS.forEach(([u, v], k) => {
    if (hash(graine, k) < 0.08) return; const e = 0.29, dv = (hash(k, graine) - 0.5) * 0.16, prof = [[0.62, 0.36], [0.3, 0.25], [0.02, 0.24], [-0.26, 0.42], [-0.5, 0.72], [-0.66, 1.0]], bl = BOIS[2].map((x) => x * 1.7); v += dv;
    for (const d of [-e, e]) { barre([u + d, 0.03, v - 0.5], [u + d, 0.4, v + 0.68], 0.045, bl); barre([u + d, 0.03, v + 0.42], [u + d, 1.03, v - 0.7], 0.045, bl); }
    for (const [a, b] of [[0.4, 0.68], [1.03, -0.7], [0.03, -0.5], [0.03, 0.42]]) barre([u - e, a, v + b], [u + e, a, v + b], 0.04, bl);
    for (let i = 0; i + 1 < prof.length; i++) { const [va, ha] = prof[i], [vb, hb] = prof[i + 1]; for (const [a, b, col] of [[-0.25, -0.07, ROUGE], [-0.07, 0.07, BLANC], [0.07, 0.25, ROUGE]]) m.quad(W(u + a, ha, v + va), W(u + b, ha, v + va), W(u + b, hb, v + vb), W(u + a, hb, v + vb), col); }
  });
  // parasols refermés, tonneaux-tables
  for (const [u, v] of [[-3.4, -3.4], [0.4, 1.6], [3.0, -3.1]]) { barre([u, 0, v], [u, 2.75, v], 0.055, FER); pave(u - 0.25, u + 0.25, 0, 0.09, v - 0.25, v + 0.25, FER); for (let k = 0; k < 8; k++) { const a = k * 0.7854, b = a + 0.7854; m.quad(W(u + Math.cos(a) * 0.2, 1.05, v + Math.sin(a) * 0.2), W(u + Math.cos(b) * 0.2, 1.05, v + Math.sin(b) * 0.2), W(u + Math.cos(b) * 0.045, 2.7, v + Math.sin(b) * 0.045), W(u + Math.cos(a) * 0.045, 2.7, v + Math.sin(a) * 0.045), k % 2 ? ROUGE : [0.4, 0.028, 0.024]); } }
  // comptoir : cabane de planches ouverte sur la terrasse, toit et neige
  const [k0, k1, w0, w1] = [4.2, 7.1, -4.1, -0.4]; pave(k1 - 0.08, k1, 0, 2.4, w0, w1, BOIS[1]); pave(k0, k1, 0, 2.4, w0, w0 + 0.08, BOIS[1]); pave(k0, k1, 0, 2.4, w1 - 0.08, w1, BOIS[1]); pave(k0, k0 + 0.1, 0, 1.05, w0, w1, BOIS[0]); pave(k0 - 0.22, k0 + 0.24, 1.05, 1.11, w0 + 0.05, w1 - 0.05, [0.42, 0.29, 0.17]); pave(k0 + 0.1, k1, 0, 0.03, w0, w1, SOMBRE);
  { const a = k0 - 0.75, mi = (k0 + k1) / 2, H0 = 2.4, H1 = 3.25; for (const [ua, ub] of [[a, mi], [k1 + 0.5, mi]]) { const f = (o, col) => m.coins([W(ua, H0 + o, w0 - 0.5), W(ub, H1 + o, w0 - 0.5), W(ub, H1 + o, w1 + 0.5), W(ua, H0 + o, w1 + 0.5)], [W(ua, H0 + o + 0.08, w0 - 0.5), W(ub, H1 + o + 0.08, w0 - 0.5), W(ub, H1 + o + 0.08, w1 + 0.5), W(ua, H0 + o + 0.08, w1 + 0.5)], col); f(0, SOMBRE); if (neige) { f(0.08, NEIGE); f(0.16, NEIGE); } } }
  for (const w of [w0 + 0.04, w1 - 0.04]) m.tri(W(k0, 2.4, w), W(k1, 2.4, w), W((k0 + k1) / 2, 3.2, w), BOIS[1]);
  for (let k = 0; k < 7; k++) { const v = w0 + 0.5 + k * 0.42, col = [[0.5, 0.03, 0.05], [0.7, 0.45, 0.1], [0.75, 0.72, 0.66]][k % 3]; pave(k0 - 0.1, k0 - 0.0, 1.11, 1.22, v, v + 0.09, col); } pave(k0 + 0.55, k0 + 1.0, 1.05, 1.5, w0 + 0.7, w0 + 1.2, [0.55, 0.3, 0.14]); // tasses, chaudron de cuivre
  // râtelier et skis plantés
  const rv = P / 2 - 0.45; barre([3.1, 0.85, rv], [6.9, 0.85, rv], 0.07, BOIS[0]); for (const u of [3.1, 5, 6.9]) barre([u, 0, rv], [u, 0.88, rv], 0.08, BOIS[0]);
  if (neige) for (let k = 0; k < 9; k++) { const u = 3.35 + k * 0.41, col = VOILES[(k + graine) % 5], y = 1.62 + hash(k, graine + 5) * 0.2; for (const d of [-0.055, 0.055]) { m.coins([W(u + d - 0.045, 0, rv + 0.12), W(u + d + 0.045, 0, rv + 0.12), W(u + d + 0.045, 0, rv + 0.14), W(u + d - 0.045, 0, rv + 0.14)], [W(u + d - 0.05, y, rv - 0.12), W(u + d + 0.05, y, rv - 0.12), W(u + d + 0.05, y, rv - 0.1), W(u + d - 0.05, y, rv - 0.1)], k % 3 ? col : BLANC); } }
  return m;
}

/** oriflammes : mât qui se cintre, voile de couleur ; elles battent dans le shader (aB = souplesse) */
function oriflammes(places, H) {
  const pos = [], col = [], bat = [], tri = (A, c) => A.forEach((a) => { pos.push(a[0], a[1], a[2]); bat.push(a[3] ?? 0); col.push(...c); });
  places.forEach(([x, z, a], k) => { const y = H(x, z) - 0.1, c = Math.cos(a), s = Math.sin(a), V = VOILES[k % 5], N = 9, bord = (t) => 4.4 * t, larg = (t) => 0.08 + 0.72 * Math.sin(Math.min(1, t * 1.25) * 1.5708) * (t > 0.82 ? Math.sqrt(Math.max(0, 1 - ((t - 0.82) / 0.18) ** 2)) : 1), pt = (d, h, f) => [x + c * d, y + h, z + s * d, f];
    for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, h0 = 0.75 + bord(t0) * 0.82, h1 = 0.75 + bord(t1) * 0.82, m = V.map((q) => q * (0.7 + 0.6 * t0)); if (i) { tri([pt(0, h0, 0), pt(larg(t0), h0, t0), pt(larg(t1), h1, t1)], m); tri([pt(0, h0, 0), pt(larg(t1), h1, t1), pt(0, h1, 0)], m); } }
    for (const d of [0]) { tri([pt(d - 0.02, 0, 0), pt(d + 0.02, 0, 0), pt(d + 0.012, 4.4, 0)], FER); tri([pt(d - 0.02, 0, 0), pt(d + 0.012, 4.4, 0), pt(d - 0.012, 4.4, 0)], FER); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(bat, 1)); g.computeVertexNormals(); return g;
}

export function buildFrontDeNeige(ctx, { H, data, landAt, season, matiere }) {
  const R = ctx.remontees; if (!R?.lines?.length || data.ville !== 'chamonix') return null;
  const neige = season === 'hiver', seg = []; for (const r of data.roads ?? []) if (!r.t) for (let i = 0; i + 3 < r.p.length; i += 2) seg.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], (r.w ?? 4) / 2 + 2.5]); for (const r of data.rails ?? []) if (!r.t) for (let i = 0; i + 3 < r.p.length; i += 2) seg.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], 5]);
  const poses = [], S = { places: poses, assis: null };
  const bouts = []; for (const l of R.lines) if (['cable_car', 'gondola', 'chair_lift'].includes(l.k)) { bouts.push([l.a0, l.a1, l, 0]); bouts.push([l.a1, l.a0, l, 1]); }
  bouts.sort((a, b) => Math.hypot(a[0][0], a[0][2]) - Math.hypot(b[0][0], b[0][2]));
  for (const [a, b, l, sommet] of bouts) {
    if (poses.length >= 7) break; const [cx, , cz] = a; if (poses.some((q) => Math.hypot(q.x - cx, q.z - cz) < 700) || H(cx, cz) > 2650) continue;
    const pres = seg.filter((q) => Math.min(Math.abs(q[0] - cx), Math.abs(q[2] - cx)) < 160 && Math.min(Math.abs(q[1] - cz), Math.abs(q[3] - cz)) < 160);
    const libre = (x, z) => { const G = landAt(x, z); if (!G || G.forest > 0.45 || G.water > 0.1 || G.glacier > 0.3 || G.rock > 0.6) return false; for (const [ax, az, bx, bz, m] of pres) { const ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); if (Math.hypot(ax + ux * t - x, az + uz * t - z) < m) return false; } for (const o of R.lines) for (const p of o.sup ?? []) if (Math.hypot(p[0] - x, p[1] - z) < 9) return false; for (const o of ctx.colliders.nearby?.(x, z, 2) ?? []) if (x > o.minX - 1.4 && x < o.maxX + 1.4 && z > o.minZ - 1.4 && z < o.maxZ + 1.4) return false; return true; };
    const mur = (x, z) => (ctx.colliders.nearby?.(x, z, 1.5) ?? []).some((o) => o.maxY - o.minY > 2.5 && x > o.minX - 1 && x < o.maxX + 1 && z > o.minZ - 1 && z < o.maxZ + 1);
    const q = chercherPlace({ H, libre, mur, cx, cz, haut: sommet ? [cx + 900, cz + 2600] : [b[0], b[2]] }); if (q) { q.nom = l.n; poses.push(q); }
  }
  if (!poses.length) return S;
  const mat = matiere(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); mat.userData.noSeason = true; const drap = []; let nT = 0;
  poses.forEach((q, i) => {
    const m = terrasse(q, H, neige, i * 13 + 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.p.map((v, k) => v - [q.x, q.y, q.z][k % 3]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.c, 3)); g.computeVertexNormals(); nT += m.n / 3;
    const o = new THREE.Mesh(g, mat); o.position.set(q.x, q.y, q.z); o.castShadow = o.receiveShadow = true; o.name = `front-de-neige-${i}`; o.userData.noTile = true; ctx.scene.add(o); q.mesh = o;
    const c = Math.cos(q.yaw), s = Math.sin(q.yaw), W = (u, v) => [q.x + u * c + v * s, q.z - u * s + v * c]; q.W = W;
    for (const [u, v, k] of [[-L / 2 - 1.3, P / 2 + 0.8, 0.4], [-L / 2 - 1.6, P / 2 - 2.6, 0.7], [L / 2 + 1.4, P / 2 + 0.6, 0.2], [-2.6, P / 2 + 2.2, 0.5], [2.6, P / 2 + 2.3, 0.3]]) drap.push([...W(u, v), -q.yaw + k]);
    const mur = (u0, v0, u1, v1, h) => { const a = W(u0, v0), b = W(u1, v1); ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.1, maxX: Math.max(a[0], b[0]) + 0.1, minZ: Math.min(a[1], b[1]) - 0.1, maxZ: Math.max(a[1], b[1]) + 0.1, minY: q.bas - 0.5, maxY: q.y + h, seg: [...a, ...b] }); };
    mur(-L / 2, -P / 2, L / 2, -P / 2, 1.1); mur(-L / 2, -P / 2, -L / 2, P / 2, 1.1); mur(L / 2, -P / 2, L / 2, P / 2 - 2.4, 1.1); mur(4.2, -4.1, 4.2, -0.4, 2.4); mur(4.2, -0.4, 7.1, -0.4, 2.4);
  });
  // panneau du comptoir
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const k = cv.getContext('2d'); k.fillStyle = '#3a2416'; k.fillRect(0, 0, 512, 128); k.strokeStyle = '#c9a25a'; k.lineWidth = 5; k.strokeRect(8, 8, 496, 112); k.fillStyle = '#f3e3bd'; k.font = '700 46px Georgia, serif'; k.textAlign = 'center'; k.fillText('LE PETIT SOLEIL', 256, 60); k.font = '30px Georgia, serif'; k.fillText('vin chaud · chocolat · tarte', 256, 102);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const pan = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshLambertMaterial({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.25, side: THREE.DoubleSide }), poses.length), M = new THREE.Matrix4(); pan.material.defines = { NO_SNOW: '' }; pan.name = 'enseignes-terrasse';
  poses.forEach((q, i) => { const [x, z] = q.W(4.08, -2.25); M.makeRotationY(q.yaw - Math.PI / 2).setPosition(x, q.y + 2.05, z); pan.setMatrixAt(i, M); }); ctx.scene.add(pan); lodInstances(pan, { maxD: 160 });
  const t = { value: 0 }, dm = matiere(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), av = dm.onBeforeCompile, cle = dm.customProgramCacheKey.bind(dm); dm.userData.noSeason = true;
  dm.onBeforeCompile = (sh, r) => { av.call(dm, sh, r); sh.uniforms.uTb = t; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aB; uniform float uTb;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float w = sin(uTb * 5.0 + position.y * 2.2 + position.x) * 0.12 * aB; transformed.x += w; transformed.z += w * 0.7; }'); }; dm.customProgramCacheKey = () => `${cle()}|drap`;
  const og = oriflammes(drap, H), of = new THREE.Mesh(og, dm); of.name = 'oriflammes'; of.userData.noCull = of.userData.noTile = true; of.castShadow = true; ctx.scene.add(of);
  S.triangles = Math.round(nT + og.attributes.position.count / 3);
  // plancher praticable
  const sol = ctx.terrainHeight; ctx.terrainHeight = (x, z) => { const y = sol(x, z); for (const q of poses) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue; const c = Math.cos(q.yaw), s = Math.sin(q.yaw), u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < L / 2 && v > -P / 2 && v < P / 2 + 1.05 && (v < P / 2 || Math.abs(u) < 1.6)) { const h = v < P / 2 ? q.y : Math.max(y, q.y - 0.17 * Math.ceil((v - P / 2) / 0.35)); if (h > y && (ctx.solY == null || ctx.solY > h - 1.2)) return h; } } return y; };
  // s'asseoir, commander : une interaction de chaque, posée sur la plus proche
  const it = { x: 1e9, z: 1e9, r: 1.5, label: '', action: () => (S.assis ? lever() : asseoir()) }, bar = { x: 1e9, z: 1e9, r: 1.9, label: T('E — Un vin chaud', 'E — A mulled wine'), action: () => { const D = [T('🍷 Cannelle, orange, et le Mont Blanc en face. Rien à redire.', '🍷 Cinnamon, orange, and Mont Blanc in front. Nothing to add.'), T('☕ Le chocolat est tellement épais que la cuillère tient debout.', '☕ The hot chocolate is so thick the spoon stands up.'), T('🥧 Tarte aux myrtilles. Tu as les dents bleues, maintenant.', '🥧 Blueberry pie. Your teeth are blue now.')]; ctx.toast?.(D[(S.n = (S.n ?? -1) + 1) % 3], 5000); } };
  ctx.interactables.push(it, bar); let choix = null, depuis = 0, tic = 0;
  function asseoir() { if (!choix || ctx.isDriving?.()) return; S.assis = choix; const { x, y, z, yaw } = choix; ctx.rideFollow?.(() => ({ x, y, z, eye: 0.92 })); ctx.setLook?.(yaw, 0.1); depuis = 0; it.label = T('E — Se lever', 'E — Stand up'); ctx.toast?.(T('😎 Dix minutes de soleil. Personne ne saura.', '😎 Ten minutes of sun. Nobody will know.'), 4500); }
  function lever() { const a = S.assis; if (!a) return; S.assis = null; ctx.rideFollow?.(null); ctx.rideTick?.(a.x + Math.sin(a.y0) * 0.95, a.y + 0.05, a.z + Math.cos(a.y0) * 0.95); }
  ctx.abortRides?.push(() => { if (S.assis) { S.assis = null; ctx.rideFollow?.(null); } });
  ctx.updatables.push((dt) => {
    t.value += dt; if (S.assis) { depuis += dt; it.x = S.assis.x; it.z = S.assis.z; if (depuis > 0.5 && ctx.moveIntent?.()) lever(); return; } if ((tic -= dt) > 0) return; tic = 0.25; const p = ctx.playerPos?.(); it.x = bar.x = 1e9; choix = null; if (!p) return;
    for (const q of poses) { if (Math.hypot(q.x - p.x, q.z - p.z) > 14 || Math.abs(p.y - q.y) > 2.5) continue; let d = 1.5; TRANSATS.forEach(([u, v]) => { const [x, z] = q.W(u, v), e = Math.hypot(x - p.x, z - p.z); if (e < d) { d = e; choix = { x: x - Math.sin(q.yaw) * 0.12, y: q.y, z: z - Math.cos(q.yaw) * 0.12, yaw: q.yaw + Math.PI, y0: q.yaw }; it.x = x; it.z = z; it.y = q.y + 0.6; it.label = T('E — S’allonger au soleil', 'E — Lie back in the sun'); } }); const [bx, bz] = q.W(4.0, -2.2); bar.x = bx; bar.z = bz; bar.y = q.y + 1.2; }
  });
  const vue = poses.reduce((a, b) => (b.note < a.note ? b : a)); // (sur la carte : la mieux placée)
  ctx.pois?.push({ id: 'front-de-neige', nom: T('Le Petit Soleil (terrasse)', 'Le Petit Soleil (terrace)'), emoji: '😎', x: vue.x, z: vue.z });
  return (ctx.frontDeNeige = S);
}
