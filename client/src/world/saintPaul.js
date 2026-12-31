import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, ashlarTexture, gableGeo, monumentMaterials, museGeometry, normUV, roundShape } from './monuments.js';
import { withMatiere } from '../render/matieres.js';
import { buildHuman } from './human.js';
import { avatarsEnabled, swapForAvatar } from './avatars.js';
import { landmarkFog } from '../render/atmosphere.js';

// SAINT-PAUL D'APRÈS LES PHOTOS DE NUIT DE POLO (26/12/2026) :
//  - la GARE SAINT-PAUL (1876) : façade de la place refaite travée par travée (sept
//    arcades, avant-corps à horloge sous fronton, balcon filant, brisis d'ardoise à
//    lucarnes), perron, et le HALL : on y entre à pied, on ressort côté trains ;
//  - la MAISON CLAUDE DE BOURG (1516), 14 rue Lainerie : façade gothique flamboyante
//    à accolades posée devant le mur OSM, étage par étage.
//
//  marquerSaintPaul(data) AVANT buildTerrainMesh : emprises (gare = `b.monument`,
//  maison = `b.nu`, le mur sur rue reste aveugle) ; `ctx.gareSP` porte le plan : sol
//  du hall, `dedans`, `abaisse` (le sol de la ville passe dessous, cityReal.js).
//  buildSaintPaulPlace(ctx) APRÈS la ville : maillages, obstacles, sol praticable.
//
// Repère commun : u vers la DROITE de qui regarde la façade (le nord), v vers la place,
// y depuis le sol du hall (gare) ou le trottoir (maison). Mètres réels.
// LUMIÈRE DE NUIT : `eclairer(mat, lampes)` — quelques projecteurs calculés par pixel
// (normale, distance), sans aucune vraie lumière ajoutée. Aucune marque, aucune enseigne.

const GARE = [-379.6, -898.2, -381.8, -926.6]; // les deux bouts de la façade, sud puis nord
const MAISON = [-312.6, -801, -313.6, -806];
const HF = 5.95;      // sol du hall (celui de la place à son bout sud), altitude
const RDC = 6.1, E1 = 10.5, E2 = 14.1, CO = 15.5, TOIT = 19.3; // hauteurs au-dessus du hall
const HALL = { u0: -9.9, u1: 9.9, v0: -13.2, v1: -0.55, h: 5.5 };
const PASS = { u0: 0.4, u1: 4.6 };             // passage vers les trains
const PIERRE = 0xe9dec4, CLAIR = 0xf3ead4, JOINT = 0xb5a98f, ARDOISE = 0x49525e, FER = 0x23262b;

const proche = (p, i, x, z, d = 1.2) => Math.hypot(p[i] - x, p[i + 1] - z) < d;
const repere = ([sx, sz, nx, nz]) => { const l = Math.hypot(nx - sx, nz - sz); return { x: (sx + nx) / 2, z: (sz + nz) / 2, ax: (nx - sx) / l, az: (nz - sz) / l, L: l }; };
const versLocal = (R, x, z) => { const dx = x - R.x, dz = z - R.z; return [dx * R.ax + dz * R.az, -dx * R.az + dz * R.ax]; };

/** Marque les deux emprises ; rend le plan de la gare (null si la carte ne l'a pas). */
export function marquerSaintPaul(data) {
  const S = { gare: null, maison: null };
  for (const b of data.buildings) {
    const p = b.p; let a = -1, c = -1;
    for (let i = 0; i < p.length; i += 2) {
      if (!S.gare && proche(p, i, GARE[0], GARE[1])) a = i;
      if (!S.gare && proche(p, i, GARE[2], GARE[3])) c = i;
    }
    if (a >= 0 && c >= 0) {
      b.monument = true;
      const R = repere([p[a], p[a + 1], p[c], p[c + 1]]);
      const tour = []; // contour depuis le bout nord de la façade jusqu'au bout sud, par l'arrière
      for (let q = c; ; q = (q + 2) % p.length) { tour.push(versLocal(R, p[q], p[q + 1])); if (q === a) break; if (tour.length > p.length) return S; }
      S.gare = { ...R, sol: HF, tour: simplifier(tour) };
      continue;
    }
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length;
      for (const [q, r] of [[i, j], [j, i]]) if (!S.maison && proche(p, q, MAISON[0], MAISON[1]) && proche(p, r, MAISON[2], MAISON[3])) {
        b.nu = [p[i], p[i + 1], p[j], p[j + 1]];
        S.maison = { ...repere([p[q], p[q + 1], p[r], p[r + 1]]), b };
      }
    }
  }
  if (S.gare) {
    planGare(S.gare);
    S.gare.bouts = (data.rails ?? []).filter((r) => !r.t).flatMap((r) => { const p = r.p, n = p.length; return [[p[0], p[1], p[2], p[3]], [p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]; }).filter((e) => { const [u, v] = versLocal(S.gare, e[0], e[1]); return S.gare.quai && S.gare.surQuai(u, v, 6); });
    // la place : pavés posés sur un sol relevé de près, 12 cm plus bas (il les perçait par taches)
    const G = S.gare, P = (data.plazas ?? []).map((q) => q.p).filter((p) => p.some((_, i) => !(i % 2) && Math.hypot(p[i] - G.x - 25, p[i + 1] - G.z) < 45));
    G.pave = (x, z) => Math.hypot(x - G.x - 25, z - G.z) < 60 && P.some((p) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; });
    G.pres = (x, z) => Math.hypot(x - G.x - 22, z - G.z) < 42;
  }
  return S;
}
// petits ressauts (< 1,1 m) retirés : seuls les vrais angles restent
function simplifier(P) {
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = out[out.length - 1], b = P[i], c = P[i + 1];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1.1) continue;
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l;
    if (d > 0.5) out.push(b);
  }
  out.push(P[P.length - 1]);
  return out;
}
function planGare(G) {
  // mur du fond traversé par le passage : le premier rencontré depuis le milieu de celui-ci
  const m = (PASS.u0 + PASS.u1) / 2; let best = null;
  for (let i = 0; i + 1 < G.tour.length; i++) {
    const [a, b] = [G.tour[i], G.tour[i + 1]]; if ((a[0] - m) * (b[0] - m) >= 0) continue;
    const t = (m - a[0]) / (b[0] - a[0]), v = a[1] + (b[1] - a[1]) * t;
    if (v < HALL.v0 - 2 && (!best || v > best.v)) best = { i, v, a, b };
  }
  G.fond = best;
  if (best) { // quai transversal entre le bâtiment et les heurtoirs : [origine, le long, vers les voies, longueur, profondeur]
    const l = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]), du = (best.b[0] - best.a[0]) / l, dv = (best.b[1] - best.a[1]) / l;
    G.quai = { a: best.a, du, dv, t0: -2.5, t1: l - 2.6, p: 10.2, y: 1.05 };
    G.surQuai = (u, v, e = 0) => { const Q = G.quai, x = u - Q.a[0], y = v - Q.a[1], t = x * du + y * dv, d = -x * dv + y * du; return t > Q.t0 - e && t < Q.t1 + e && d > -e && d < Q.p + e; };
  } else G.surQuai = () => false;
  G.auFond = (u) => (best ? best.a[1] + ((u - best.a[0]) / (best.b[0] - best.a[0])) * (best.b[1] - best.a[1]) : HALL.v0);
  G.local = (x, z) => versLocal(G, x, z);
  G.monde = (u, v) => [G.x + G.ax * u - G.az * v, G.z + G.az * u + G.ax * v];
  G.zone = (u, v, e = 0) => (u > HALL.u0 - e && u < HALL.u1 + e && v > HALL.v0 - e && v < HALL.v1 + e ? 1
    : best && u > PASS.u0 - e && u < PASS.u1 + e && v <= HALL.v0 && v > G.auFond(u) - e ? 2 : 0);
  G.rampe = (v) => 1.05 * Math.max(0, Math.min(1, (HALL.v0 - 1 - v) / 7)); // le passage monte au niveau des voies
  G.dedans = (x, z) => { const [u, v] = versLocal(G, x, z); return Math.abs(u) < 14.2 && G.zone(u, v, 0.35) > 0; };
  /** hauteur du sol de la ville : ramené sous le plancher à l'intérieur */
  G.abaisse = (x, z, h) => {
    if (Math.abs(x - G.x) > 45 || Math.abs(z - G.z) > 40) return h;
    const [u, v] = versLocal(G, x, z), q = G.zone(u, v, 0.45);
    if (!q && G.surQuai(u, v, 0.3)) return Math.min(h, HF + G.quai.y - 0.2);
    return q ? Math.min(h, HF - 0.25 + (q === 2 ? G.rampe(v) : 0)) : h;
  };
  G.fin = (x, z) => { if (Math.abs(x - G.x) > 45 || Math.abs(z - G.z) > 40) return false; const [u, v] = versLocal(G, x, z); return G.zone(u, v, 1.5) > 0 || G.surQuai(u, v, 1.5); };
}

// ---------------------------------------------------------------- lumière de nuit
// lampes : [x, y, z (monde), portée, r, g, b, x, y, z (visée) ou rien] ; terme émissif, éteint le jour
export function eclairer(mat, lampes, U, cle) {
  const n = lampes.length, P = lampes.map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3])), C = lampes.map((l) => new THREE.Vector3(l[4], l[5], l[6]));
  const D = lampes.map((l) => { if (l.length < 10) return new THREE.Vector4(0, 0, 0, -2); const d = new THREE.Vector3(l[7] - l[0], l[8] - l[1], l[9] - l[2]).normalize(); return new THREE.Vector4(d.x, d.y, d.z, l[10] ?? 0.6); });
  const prev = mat.userData.shaderPatch;
  const patch = (sh) => {
    prev?.(sh);
    sh.uniforms.uSpP = { value: P }; sh.uniforms.uSpC = { value: C }; sh.uniforms.uSpD = { value: D }; sh.uniforms.uSpN = U.nuit;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uSpP[${n}]; uniform vec3 uSpC[${n}]; uniform vec4 uSpD[${n}]; uniform float uSpN;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uSpN > 0.01) for (int i = 0; i < ${n}; i++) {
          vec3 sl = (viewMatrix * vec4(uSpP[i].xyz, 1.0)).xyz + vViewPosition; float sd = length(sl); sl /= max(sd, 0.05);
          float k = max(0.0, dot(normal, sl) * 0.85 + 0.15) * pow(max(0.0, 1.0 - sd / uSpP[i].w), 1.7);
          if (uSpD[i].w > -1.5) k *= smoothstep(uSpD[i].w, uSpD[i].w + 0.3, dot(-sl, (viewMatrix * vec4(uSpD[i].xyz, 0.0)).xyz));
          totalEmissiveRadiance += diffuseColor.rgb * uSpC[i] * k * uSpN;
        }`);
  };
  mat.userData.shaderPatch = patch; mat.userData.shaderPatchKey = (mat.userData.shaderPatchKey ?? 'sp') + '|' + cle;
  mat.onBeforeCompile = patch; mat.customProgramCacheKey = () => mat.userData.shaderPatchKey;
  return mat;
}

const ANNEAU = (r0, r1, a0 = 0, a1 = Math.PI, n = 14, d = 0.1) => { // arc épais, base au centre
  const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: n });
};
const trou = (shape, pts) => { const h = new THREE.Path(); h.setFromPoints(pts); shape.holes.push(h); };
const arcade = (uc, y, w, h, n = 12) => { // contour d'une baie en plein cintre
  const r = w / 2, P = [new THREE.Vector2(uc - r, y), new THREE.Vector2(uc + r, y)];
  for (let i = 0; i <= n; i++) P.push(new THREE.Vector2(uc + Math.cos((Math.PI * i) / n) * r, y + h - r + Math.sin((Math.PI * i) / n) * r));
  return P;
};
const rectangle = (a, b, c, d) => [new THREE.Vector2(a, c), new THREE.Vector2(b, c), new THREE.Vector2(b, d), new THREE.Vector2(a, d)];
const mur = (a, b, c, d, trous, ep) => { const s = new THREE.Shape(rectangle(a, b, c, d)); for (const t of trous) trou(s, t); return new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false, curveSegments: 12 }); };

function toile(w, h, dessin) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; dessin(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const segment = (ctx, a, b, y0, y1) => ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.22, maxX: Math.max(a[0], b[0]) + 0.22, minZ: Math.min(a[1], b[1]) - 0.22, maxZ: Math.max(a[1], b[1]) + 0.22, minY: y0, maxY: y1, seg: [a[0], a[1], b[0], b[1]] });

// ======================================================================= la gare
// travées de la façade : [milieu, largeur, éclairée]
const BAIES = [[-11.9, 3.0, 0], [-7.8, 2.7, 1], [-3.8, 2.4, 1], [0, 2.4, 2], [3.8, 2.4, 1], [7.8, 2.7, 1], [11.9, 2.7, 0]];
const HB = 4.75; // haut des arcades
const PERRON = { u0: -5.6, u1: 7.2, pal: 1.9, n: 12, g: 0.32 }; // palier puis marches

function batirGare(ctx, S, G, mats, U) {
  const k = new Kit(ctx, G.x, G.z, HF, G.ax, G.az);
  const L2 = G.L / 2, AV = 0.55, a0 = -5.75, a1 = 5.75; // avant-corps
  const M = monMateriau(ctx, lampesGare(G), U, 'gareSP');
  const B = (key, u0, u1, y0, y1, v0, v1, c = PIERRE, o) => k.box(key, u0, u1, y0, y1, v0, v1, c, o);
  const nu = (u) => (u > a0 && u < a1 ? AV : 0);
  // --- murs de façade percés
  const fen = (uc, w, y, h) => rectangle(uc - w / 2, uc + w / 2, y, y + h);
  const etage = (a, b, q) => BAIES.filter(([u]) => u > a && u < b).map(([u]) => fen(u, q === 1 ? 1.35 : 1.25, q === 1 ? RDC + 0.55 : E1 + 0.55, q === 1 ? 2.75 : 2.25));
  for (const [a, b, d] of [[-L2, a0, 0.5], [a0, a1, 0.5 + AV], [a1, L2, 0.5]]) {
    const v0 = -0.5;
    k.add('pierre', mur(a, b, 0, RDC, BAIES.filter(([u]) => u > a && u < b).map(([u, w]) => arcade(u, 0, w, HB)), d), { v: v0, color: PIERRE });
    k.add('pierre', mur(a, b, RDC, CO, [...etage(a, b, 1), ...etage(a, b, 2)], d), { v: v0, color: CLAIR });
    B('pierre', a, b, -4.5, 0, v0, v0 + d + 0.1, 0xd6cbb2); // soubassement (la place descend vers le nord)
  }
  // --- rez-de-chaussée : bossages, archivoltes, claveaux et clés
  for (let y = 0.62; y < RDC - 0.7; y += 0.62) {
    let u = -L2;
    const arr = [...BAIES.map(([c, w]) => { const r = w / 2 + 0.42, ys = HB - w / 2; const x = y <= ys ? r : Math.sqrt(Math.max(0, r * r - (y - ys) ** 2)); return [c - x, c + x]; }), [L2, L2]];
    for (const [p, q] of arr) { if (p > u + 0.05) for (const [c, d] of decouper(u, p, a0, a1)) B('plat', c, d, y, y + 0.045, nu((c + d) / 2), nu((c + d) / 2) + 0.012, JOINT); u = q; }
  }
  for (const [c, w] of BAIES) {
    const r = w / 2, ys = HB - r, n = nu(c);
    k.add('pierre', ANNEAU(r, r + 0.36, 0, Math.PI, 14, 0.12), { u: c, y: ys, v: n - 0.02, color: CLAIR });
    for (const s of [-1, 1]) B('pierre', c + s * r, c + s * (r + 0.36), 0, ys, n - 0.02, n + 0.1, CLAIR);
    for (const s of [-1, 1]) B('pierre', c + s * (r - 0.02), c + s * (r + 0.44), ys - 0.16, ys, n, n + 0.17, CLAIR); // impostes
    for (let i = 1; i < 9; i++) { const t = (Math.PI * i) / 9; k.add('plat', new THREE.BoxGeometry(0.03, 0.36, 0.02), { u: c + Math.cos(t) * (r + 0.18), y: ys + Math.sin(t) * (r + 0.18), v: n + 0.105, rz: t - Math.PI / 2, color: JOINT }); }
    B('pierre', c - 0.2, c + 0.2, HB - 0.12, HB + (n ? 0.4 : 0.62), n, n + 0.22, CLAIR); // clé
    // menuiseries : porte ou grande baie à petits bois
    const porte = Math.abs(c) < 4.5, lum = !!BAIES.find((x) => x[0] === c)[2], bois = lum ? 0x5f7466 : 0x3c4a43, v = -0.3;
    for (const dx of w > 2.5 ? [-r + 0.05, -r / 2.6, r / 2.6, r - 0.05] : [-r + 0.05, 0, r - 0.05]) if (c !== 0 || dx) B('plat', c + dx - 0.045, c + dx + 0.045, 0, dx && Math.abs(dx) > r * 0.8 ? ys : HB - 0.06 - Math.abs(dx) * 0.4, v - 0.05, v + 0.05, bois);
    for (const y of c === 0 ? [2.45, 3.0, ys] : [0.95, 1.6, 2.45, 3.0, ys]) B('plat', c - r, c + r, y - 0.04, y + 0.04, v - 0.045, v + 0.045, bois);
    for (let i = 1; i < 6; i++) { const t = (Math.PI * i) / 6; k.add('plat', new THREE.BoxGeometry(0.04, r * 0.55, 0.05), { u: c + Math.cos(t) * r * 0.72, y: ys + Math.sin(t) * r * 0.72, v, rz: t - Math.PI / 2, color: bois }); }
    k.add('plat', ANNEAU(r * 0.42, r * 0.42 + 0.05, 0, Math.PI, 10, 0.05), { u: c, y: ys, v: v - 0.02, color: bois });
    if (!porte || c !== 0) B('plat', c - r, c + r, 0, 0.92, v - 0.04, v + 0.04, lum ? 0x6d8272 : 0x46554d); // allège de bois
    if (!lum) k.add('plat', new THREE.ShapeGeometry(roundShape(w, HB), 10), { u: c, y: 0, v: v - 0.06, color: 0x1a1f21 });
  }
  // --- cordon, frise, étages
  const long = (y0, y1, d, c = CLAIR, key = 'pierre') => { B(key, -L2 - 0.02, a0, y0, y1, 0, d, c); B(key, a0 - (d > 0.2 ? d - 0.1 : 0), a1 + (d > 0.2 ? d - 0.1 : 0), y0, y1, 0, AV + d, c); B(key, a1, L2 + 0.02, y0, y1, 0, d, c); };
  long(RDC - 0.42, RDC - 0.3, 0.14); long(RDC - 0.16, RDC, 0.34); long(E1 - 0.05, E1 + 0.08, 0.1); long(E2 + 0.02, E2 + 0.14, 0.12);
  long(CO - 0.42, CO - 0.22, 0.42); long(CO - 0.22, CO, 0.62);
  for (let u = -L2 + 0.15; u < L2; u += 0.42) B('pierre', u, u + 0.22, CO - 0.66, CO - 0.44, nu(u + 0.1), nu(u + 0.1) + 0.26, CLAIR); // denticules
  for (const u of [-L2 + 0.02, L2 - 0.62, a0 + 0.02, a1 - 0.62]) for (let y = 0; y < CO - 1; y += 0.62) B('pierre', u, u + (Math.round(y / 0.62) % 2 ? 0.6 : 0.46), y + 0.03, y + 0.6, nu(u + 0.3), nu(u + 0.3) + 0.06, CLAIR); // chaînes d'angle
  BAIES.forEach(([c], i) => {
    const n = nu(c);
    for (const [y, h, w, q] of [[RDC + 0.55, 2.75, 1.35, 1], [E1 + 0.55, 2.25, 1.25, 2]]) {
      const allume = q === 2 && (i === 2 || i === 3);
      k.add(allume ? 'chaud' : 'vitre', normUV(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)), { u: c, y, v: n - 0.28, keepUV: true, color: allume ? 0xffffff : 0x9fb0ba });
      for (const s of [-1, 1]) B('pierre', c + s * w / 2, c + s * (w / 2 + 0.2), y, y + h, n, n + 0.09, CLAIR);
      B('pierre', c - w / 2 - 0.2, c + w / 2 + 0.2, y + h, y + h + 0.2, n, n + 0.12, CLAIR);
      B('pierre', c - w / 2 - 0.26, c + w / 2 + 0.26, y - 0.14, y, n, n + 0.2, CLAIR);
      B('plat', c - 0.045, c + 0.045, y, y + h, n - 0.27, n - 0.2, 0xd8d6cb); B('plat', c - w / 2, c + w / 2, y + h * 0.7 - 0.03, y + h * 0.7 + 0.03, n - 0.27, n - 0.21, 0xd8d6cb);
      for (const s of [-1, 1]) B('plat', c + s * w / 2, c + s * (w / 2 - 0.07), y, y + h, n - 0.27, n - 0.2, 0xd8d6cb);
      if ((i + q) % 3 === 0) for (let j = 0; j < 7; j++) B('plat', c - w / 2, c + w / 2, y + h - 0.14 - j * 0.13, y + h - 0.05 - j * 0.13, n - 0.19, n - 0.16, 0x54595a); // store à lames
      if (q === 1) { // fronton triangulaire sur consoles
        for (const s of [-1, 1]) B('pierre', c + s * (w / 2 + 0.06), c + s * (w / 2 + 0.3), y + h + 0.1, y + h + 0.5, n, n + 0.3, CLAIR);
        B('pierre', c - w / 2 - 0.5, c + w / 2 + 0.5, y + h + 0.5, y + h + 0.62, n, n + 0.44, CLAIR);
        k.add('pierre', gableGeo(w + 1.0, 0.5, 0.26), { u: c, y: y + h + 0.62, v: n + 0.13, color: PIERRE });
        for (const s of [-1, 1]) k.add('pierre', new THREE.BoxGeometry(w / 2 + 0.62, 0.1, 0.46), { u: c + s * (w / 4 + 0.26), y: y + h + 0.92, v: n + 0.23, rz: -s * Math.atan2(0.5, w / 2 + 0.5), color: CLAIR });
      }
      // garde-corps de fer
      if (q === 2 || nu(c) === 0) { for (const yy of [0.12, 0.86]) B('plat', c - w / 2, c + w / 2, y + yy, y + yy + 0.035, n - 0.04, n, FER); for (let j = 0; j <= 8; j++) B('plat', c - w / 2 + (j * w) / 8 - 0.01, c - w / 2 + (j * w) / 8 + 0.01, y + 0.12, y + 0.88, n - 0.03, n - 0.01, FER); }
    }
  });
  // balcon filant de l'avant-corps
  B('pierre', a0 - 0.3, a1 + 0.3, RDC, RDC + 0.16, AV, AV + 1.0, CLAIR);
  for (const u of [a0 + 0.3, -1.9, 1.9, a1 - 0.3]) B('pierre', u - 0.16, u + 0.16, RDC - 0.62, RDC, AV, AV + 0.75, CLAIR);
  const gr = (l) => { const g = new THREE.PlaneGeometry(l, 0.95), q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setX(i, q.getX(i) * Math.round(l / 1.1)); return g; };
  k.add('grille', gr(a1 - a0 + 0.6), { u: (a0 + a1) / 2, y: RDC + 0.16 + 0.475, v: AV + 0.95, keepUV: true });
  for (const s of [-1, 1]) k.add('grille', gr(0.95), { u: s * (a1 + 0.27), y: RDC + 0.635, v: AV + 0.48, ry: s * Math.PI / 2, keepUV: true });
  B('plat', a0 - 0.3, a1 + 0.3, RDC + 1.1, RDC + 1.16, AV + 0.92, AV + 0.98, FER);
  k.add('nom', new THREE.PlaneGeometry(6.2, 0.5), { u: 0, y: RDC - 0.68, v: AV + 0.03, keepUV: true });
  // --- attique à horloge et grand fronton de l'avant-corps
  const Y0 = CO, YB = CO + 1.75, YH = CO + 5.1, hw = a1 + 0.25;
  { const s = new THREE.Shape([new THREE.Vector2(a0, Y0), new THREE.Vector2(a1, Y0), new THREE.Vector2(a1, YB), new THREE.Vector2(0, YH - 0.12), new THREE.Vector2(a0, YB)]);
    for (const u of [-3.9, 3.9]) trou(s, rectangle(u - 0.5, u + 0.5, Y0 + 0.45, Y0 + 1.7));
    k.add('pierre', new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false }), { v: AV - 0.9, color: CLAIR }); }
  for (const u of [-3.9, 3.9]) { B('plat', u - 0.5, u + 0.5, Y0 + 0.45, Y0 + 1.7, AV - 0.3, AV - 0.26, 0x1d2329); for (const s of [-1, 1]) B('pierre', u + s * 0.5, u + s * 0.66, Y0 + 0.35, Y0 + 1.8, AV, AV + 0.08, CLAIR); B('pierre', u - 0.75, u + 0.75, Y0 + 1.8, Y0 + 1.95, AV, AV + 0.14, CLAIR); }
  { const l = Math.hypot(hw, YH - YB), an = Math.atan2(YH - YB, hw);
    for (const s of [-1, 1]) for (const [dy, ep, d] of [[0, 0.24, 0.62], [-0.28, 0.16, 0.36]]) k.add('pierre', new THREE.BoxGeometry(l + 0.35, ep, d), { u: s * hw / 2, y: (YB + YH) / 2 + dy, v: AV + d / 2 - 0.12, rz: -s * an, color: CLAIR });
    for (let i = 1; i < 14; i++) for (const s of [-1, 1]) { const t = i / 14; k.add('pierre', new THREE.BoxGeometry(0.2, 0.18, 0.24), { u: s * hw * (1 - t), y: YB + (YH - YB) * t - 0.44, v: AV + 0.1, rz: -s * an, color: CLAIR }); } }
  const yc = Y0 + 2.05; // horloge
  k.add('pierre', new THREE.TorusGeometry(1.08, 0.15, 8, 30), { u: 0, y: yc, v: AV + 0.08, color: CLAIR });
  k.add('pierre', new THREE.TorusGeometry(1.32, 0.07, 6, 30), { u: 0, y: yc, v: AV + 0.05, color: CLAIR });
  // tympan sculpté : volutes, guirlandes, feuilles
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) { const t = j / 5, r = 0.42 - t * 0.24, u = s * (1.55 + t * 1.9), y = yc + 0.78 - t * 0.62; k.add('sculpt', new THREE.TorusGeometry(r * 0.62, r * 0.26, 6, 12, 5), { u, y, v: AV + 0.06, rz: s * (j * 0.7), color: CLAIR }); }
    for (let j = 0; j < 7; j++) { const a = 0.35 + j * 0.2; k.add('sculpt', new THREE.IcosahedronGeometry(0.15, 0).scale(1, 1.7, 0.7), { u: s * Math.sin(a) * 1.55, y: yc + Math.cos(a) * 1.55, v: AV + 0.1, rz: -s * a, color: CLAIR }); }
  }
  k.add('sculpt', new THREE.SphereGeometry(0.3, 10, 8).scale(1, 1.25, 0.8), { u: 0, y: yc + 1.75, v: AV + 0.16, color: CLAIR }); // écusson
  // --- autres murs : fenêtres simples aux deux rues et côté trains
  const T = G.tour, solDe = (u, v) => { const [x, z] = G.monde(u, v); return ctx.solNaturelSP(x, z) - HF; };
  const f = G.fond;
  for (let i = 0; i + 1 < T.length; i++) {
    const [a, b] = [T[i], T[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l, ry = Math.atan2(-dv, du);
    const P = (key, g, t, y, d, color, o = {}) => k.add(key, g, { u: a[0] + du * t - dv * d, v: a[1] + dv * t + du * d, y, ry, color, ...o });
    const n = Math.max(l > 2.6 ? 1 : 0, Math.round(l / 3.9)), e = l / Math.max(1, n);
    const troue = f?.i === i, tp = troue ? (f.a[0] - (PASS.u0 + PASS.u1) / 2) / (f.a[0] - f.b[0]) * l : 0;
    P('pierre', mur(0, l, -4.5, CO, troue ? [rectangle(tp - 1.6, tp + 1.6, 1.0, 4.1)] : [], 0.4), 0, 0, -0.4, PIERRE);
    for (const [y0, y1, d] of [[RDC - 0.16, RDC, 0.2], [CO - 0.42, CO - 0.2, 0.3], [CO - 0.2, CO, 0.46]]) P('pierre', new THREE.BoxGeometry(l + d, y1 - y0, d), l / 2, (y0 + y1) / 2, d / 2, CLAIR);
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) * e, s = solDe(a[0] + du * t - dv * 0.8, a[1] + dv * t + du * 0.8);
      for (const [y, h, w] of [[1.1, 2.9, 1.5], [RDC + 0.55, 2.6, 1.3], [E1 + 0.55, 2.1, 1.2]]) {
        if (s > y - 0.4 || (troue && y < 2 && Math.abs(t - tp) < 2.6)) continue;
        P('vitre', normUV(new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0)), t, y, 0.03, 0xaebcc4, { keepUV: true });
        for (const q of [-1, 1]) P('pierre', new THREE.BoxGeometry(0.2, h + 0.2, 0.1), t + q * (w / 2 + 0.1), y + h / 2, 0.05, CLAIR);
        P('pierre', new THREE.BoxGeometry(w + 0.6, 0.2, 0.16), t, y + h + 0.1, 0.08, CLAIR); P('pierre', new THREE.BoxGeometry(w + 0.5, 0.14, 0.2), t, y - 0.07, 0.1, CLAIR);
        P('plat', new THREE.BoxGeometry(0.07, h, 0.04), t, y + h / 2, 0.05, 0xd8d6cb); P('plat', new THREE.BoxGeometry(w, 0.06, 0.04), t, y + h * 0.7, 0.05, 0xd8d6cb);
      }
    }
    if (troue) { P('pierre', new THREE.BoxGeometry(3.9, 0.3, 0.3), tp, 4.3, 0.1, CLAIR); P('nomquai', new THREE.PlaneGeometry(2.6, 0.42), tp, 4.72, 0.05, 0xffffff, { keepUV: true }); G.sortie = [a[0] + du * tp, a[1] + dv * tp, -dv, du]; }
    // obstacles
    const p = (t) => G.monde(a[0] + du * t, a[1] + dv * t);
    if (troue) { segment(ctx, p(0), p(tp - 1.55), 0, HF + CO); segment(ctx, p(tp + 1.55), p(l), 0, HF + CO); segment(ctx, p(tp - 1.55), p(tp + 1.55), HF + 4.1, HF + CO); }
    else segment(ctx, p(0), p(l), 0, HF + CO);
  }
  // --- brisis d'ardoise sur tout le contour, terrasson de zinc, lucarnes
  const C = [[-L2, 0], ...[[L2, 0]], ...T.slice(1, -1)], D = retrait(C, 1.55), pos = [];
  for (let i = 0; i < C.length; i++) { const j = (i + 1) % C.length, [a, b, c, d] = [C[i], C[j], D[j], D[i]]; pos.push(a[0], CO, a[1], b[0], CO, b[1], c[0], TOIT, c[1], a[0], CO, a[1], c[0], TOIT, c[1], d[0], TOIT, d[1]); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.add('ardoise', g, { color: ARDOISE, uvScale: 2.4 }); }
  { const tri = THREE.ShapeUtils.triangulateShape(D.map((p) => new THREE.Vector2(p[0], p[1])), []), q = []; for (const [a, b, c] of tri) { const s = (D[b][0] - D[a][0]) * (D[c][1] - D[a][1]) - (D[b][1] - D[a][1]) * (D[c][0] - D[a][0]); for (const e of s > 0 ? [a, c, b] : [a, b, c]) q.push(D[e][0], TOIT, D[e][1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.computeVertexNormals(); k.add('ardoise', g, { color: 0x9aa7ab, uvScale: 3 });
    // on s'y pose (jetpack)
    for (const t of tri) { const w = t.map((e) => G.monde(...D[e])); ctx.colliders.push({ minX: Math.min(...w.map((p) => p[0])), maxX: Math.max(...w.map((p) => p[0])), minZ: Math.min(...w.map((p) => p[1])), maxZ: Math.max(...w.map((p) => p[1])), minY: HF + TOIT - 0.6, maxY: HF + TOIT, poly: w.flat() }); } }
  for (let i = 0; i < D.length; i++) { const j = (i + 1) % D.length, l = Math.hypot(D[j][0] - D[i][0], D[j][1] - D[i][1]); k.add('plat', new THREE.BoxGeometry(l, 0.22, 0.22), { u: (D[i][0] + D[j][0]) / 2, y: TOIT, v: (D[i][1] + D[j][1]) / 2, ry: Math.atan2(-(D[j][1] - D[i][1]), D[j][0] - D[i][0]), color: 0x7f8b90 }); }
  for (const [c] of BAIES) if (nu(c) === 0) { // lucarnes de pierre à couronnement cintré
    const y = CO, w = 1.7, h = 2.3, v = -0.1;
    { const s = new THREE.Shape(rectangle(-w / 2, w / 2, 0, h)); trou(s, rectangle(-0.5, 0.5, 0.45, 2.0)); k.add('pierre', new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: false }), { u: c, y, v: v - 0.35, color: CLAIR }); }
    B('ardoise', c - w / 2 + 0.08, c + w / 2 - 0.08, y, y + h, v - 2.0, v - 0.35, ARDOISE);
    B('plat', c - 0.5, c + 0.5, y + 0.45, y + 2.0, v - 0.24, v - 0.2, 0x20262b); B('plat', c - 0.03, c + 0.03, y + 0.45, y + 2.0, v - 0.2, v - 0.16, 0xcfcdc2); B('plat', c - 0.5, c + 0.5, y + 1.5, y + 1.56, v - 0.2, v - 0.16, 0xcfcdc2);
    for (const s of [-1, 1]) B('pierre', c + s * 0.62, c + s * 0.9, y, y + h, v, v + 0.12, CLAIR);
    B('pierre', c - 1.05, c + 1.05, y + h, y + h + 0.16, v - 0.4, v + 0.22, CLAIR);
    { const s = new THREE.Shape(); s.moveTo(-1.0, 0); s.absarc(0, -0.55, 1.14, Math.PI - 0.5, 0.5, true); s.closePath(); k.add('pierre', new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 12 }), { u: c, y: y + h + 0.16, v: v - 0.36, color: CLAIR });
      k.add('ardoise', new THREE.CylinderGeometry(1.0, 1.0, 1.7, 14, 1, true, -1.1, 2.2).rotateX(Math.PI / 2).rotateZ(0), { u: c, y: y + h - 0.35, v: v - 1.2, color: ARDOISE }); }
  }
  for (const [u, v] of [[-9.8, -6], [9.8, -6], [0, -9]]) { B('brique', u - 0.9, u + 0.9, TOIT - 0.4, TOIT + 1.7, v - 0.35, v + 0.35, 0x9a6b52); B('pierre', u - 1.0, u + 1.0, TOIT + 1.7, TOIT + 1.85, v - 0.45, v + 0.45, CLAIR); for (let j = -1; j <= 1; j++) k.add('brique', new THREE.CylinderGeometry(0.13, 0.16, 0.5, 8), { u: u + j * 0.5, y: TOIT + 2.1, v, color: 0xa9694c }); }
  // --- descentes d'eau, lanternes
  for (const u of [a0 - 0.18, a1 + 0.18]) k.add('plat', new THREE.CylinderGeometry(0.07, 0.07, CO + 1, 8), { u, y: CO / 2 - 0.5, v: 0.12, color: 0x8d8a7e });
  for (const u of LANTERNES) {
    B('plat', u - 0.05, u + 0.05, 2.35, 3.15, AV, AV + 0.05, FER); k.add('plat', new THREE.TorusGeometry(0.32, 0.03, 6, 14, Math.PI), { u, y: 2.72, v: AV + 0.32, ry: Math.PI / 2, rz: 0, color: FER });
    B('plat', u - 0.03, u + 0.03, 2.68, 2.74, AV, AV + 0.7, FER);
    k.add('lampe', new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6), { u, y: 3.0, v: AV + 0.66 }); k.add('plat', new THREE.ConeGeometry(0.22, 0.2, 6), { u, y: 3.31, v: AV + 0.66, color: FER });
  }
  // --- perron
  const pr = PERRON;
  B('dalle', pr.u0, pr.u1, -4.2, 0, 0, AV + pr.pal, 0xcfc6b0);
  for (let i = 0; i < pr.n; i++) B('dalle', pr.u0, pr.u1, -4.2, -(i + 1) * 0.165, AV + pr.pal + i * pr.g, AV + pr.pal + (i + 1) * pr.g, i % 2 ? 0xcbc2ac : 0xd3cab5);
  const bout = AV + pr.pal + pr.n * pr.g;
  for (const u of [pr.u0, pr.u1]) { // limons et mains courantes
    { const s = new THREE.Shape([new THREE.Vector2(0, -4.2), new THREE.Vector2(bout + 0.2, -4.2), new THREE.Vector2(bout + 0.2, -pr.n * 0.165 + 0.12), new THREE.Vector2(AV + pr.pal, 0.16), new THREE.Vector2(0, 0.16)]);
      k.add('pierre', new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false }), { u: u - 0.17, y: 0, v: 0, ry: -Math.PI / 2 + Math.PI, rx: 0, color: 0xd8ceb6 }); }
  }
  for (const u of [pr.u0, -1.7, 1.7, pr.u1]) { const l = Math.hypot(pr.n * pr.g, pr.n * 0.165), an = Math.atan2(pr.n * 0.165, pr.n * pr.g);
    k.add('plat', new THREE.CylinderGeometry(0.03, 0.03, l, 8), { u, y: 0.95 - pr.n * 0.0825, v: AV + pr.pal + pr.n * pr.g / 2, rx: Math.PI / 2 + an, color: 0xb9bdc0 });
    for (const t of [0, 0.5, 1]) k.add('plat', new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), { u, y: 0.47 - t * pr.n * 0.165, v: AV + pr.pal + t * pr.n * pr.g, color: 0xb9bdc0 }); }
  for (const u of [pr.u0, pr.u1]) segment(ctx, G.monde(u, 0.2), G.monde(u, bout), 0, HF + 0.95);
  // --- obstacles de la façade : la porte du milieu est ouverte
  const o = BAIES[3][1] / 2 - 0.1;
  segment(ctx, G.monde(-L2, 0), G.monde(-o, 0.3), 0, HF + CO); segment(ctx, G.monde(o, 0.3), G.monde(L2, 0), 0, HF + CO); segment(ctx, G.monde(-o, 0.3), G.monde(o, 0.3), HF + 4.2, HF + CO + 3);
  // --- quai transversal, bordure blanche et heurtoirs
  if (G.quai) {
    const Q = G.quai, ry = Math.atan2(-Q.dv, Q.du), at = (t, d) => ({ u: Q.a[0] + Q.du * t - Q.dv * d, v: Q.a[1] + Q.dv * t + Q.du * d, ry }), l = Q.t1 - Q.t0, tm = (Q.t0 + Q.t1) / 2;
    k.add('dalle', new THREE.BoxGeometry(l, 2.4, Q.p), { ...at(tm, Q.p / 2), y: Q.y - 1.2, color: 0xb9b2a4 }); k.add('plat', new THREE.BoxGeometry(l, 0.02, 0.18), { ...at(tm, Q.p - 0.5), y: Q.y + 0.01, color: 0xf2efe6 });
    for (const t of [2.2, 10.6]) { k.add('plat', new THREE.BoxGeometry(2.0, 0.07, 0.5), { ...at(t, 0.55), y: Q.y + 0.46, color: 0x7a5233 }); for (const s of [-0.8, 0.8]) k.add('plat', new THREE.BoxGeometry(0.08, 0.44, 0.44), { ...at(t + s, 0.55), y: Q.y + 0.22, color: FER }); }
    for (const e of G.bouts ?? []) { const [u, v] = versLocal(G, e[0], e[1]), [a, b] = versLocal(G, e[2], e[3]), r2 = Math.atan2(a - u, b - v), y = ctx.solNaturelSP(e[0], e[1]) - HF + 0.2;
      k.add('plat', new THREE.BoxGeometry(2.3, 0.34, 0.22), { u, y: y + 1.0, v, ry: r2, color: 0xc23a2c }); for (const s of [-0.75, 0.75]) { k.add('plat', new THREE.BoxGeometry(0.16, 1.5, 0.2), { u: u + Math.cos(r2) * s, y: y + 0.45, v: v - Math.sin(r2) * s, ry: r2, color: 0x4b4f54 }); k.add('plat', new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12).rotateX(Math.PI / 2), { u: u + Math.cos(r2) * s + Math.sin(r2) * 0.22, y: y + 1.0, v: v - Math.sin(r2) * s + Math.cos(r2) * 0.22, ry: r2, color: 0x2a2d31 }); } }
  }
  // --- hall
  const H = batirHall(ctx, G, mats, U);
  const g = finir(ctx, k, { pierre: M, dalle: M, sculpt: M, brique: M, vitre: mats.vitre, plat: mats.plain, ardoise: matArdoise(), lampe: U.lampe, chaud: U.chaud, grille: matGrille(),
    nom: matNom('GARE SAINT-PAUL', U, 0x6f6a5c), nomquai: matNom('VERS LA PLACE', U, 0x2c3a44) }, 'gare-saint-paul');
  // cadran et aiguilles, à l'heure de l'appareil
  const cad = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ map: cadran() })), aig = [[0.55, 0.075], [0.82, 0.05]].map(([l, w]) => new THREE.Mesh(new THREE.BoxGeometry(w, l, 0.02).translate(0, l / 2 - 0.08, 0), new THREE.MeshBasicMaterial({ color: 0x12161a })));
  const hor = new THREE.Group(); hor.name = 'gare-horloge'; hor.add(cad, ...aig); aig.forEach((m, i) => (m.position.z = 0.03 + i * 0.02));
  hor.applyMatrix4(k.basis.clone().multiply(new THREE.Matrix4().makeTranslation(0, yc, AV + 0.05))); hor.userData.noCull = true; ctx.scene.add(hor);
  return { groupe: g, hor, cad, aig, H };
}
const LANTERNES = [-5.0, 5.0];
const decouper = (a, b, c, d) => [[a, Math.min(b, c)], [Math.max(a, c), Math.min(b, d)], [Math.max(a, d), b]].filter(([p, q]) => q > p + 0.04);
/** contour rentré de d (angles à l'onglet) ; C dans le sens façade → nord → arrière */
function retrait(C, d) {
  const n = C.length, E = C.map((a, i) => { const b = C[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  return C.map((p, i) => { const a = E[(i + n - 1) % n], b = E[i], na = [a[1], -a[0]], nb = [b[1], -b[0]], k = 1 + na[0] * nb[0] + na[1] * nb[1], s = Math.min(2.2, 1 / Math.max(0.2, k)); return [p[0] + (na[0] + nb[0]) * d * s, p[1] + (na[1] + nb[1]) * d * s]; });
}
function lampesGare(G) {
  const m = (u, y, v) => { const [x, z] = G.monde(u, v); return [x, HF + y, z]; }, J = [0.8, 0.77, 0.3];
  return [[...m(LANTERNES[0], 3.0, 1.5), 9, ...J], [...m(LANTERNES[1], 3.0, 1.5), 9, ...J], [...m(-9.5, 1.5, 3), 13, 0.3, 0.29, 0.13], [...m(9.5, 1.5, 3), 13, 0.3, 0.29, 0.13], [...m(0, -1, 17), 34, 0.17, 0.145, 0.1]];
}
let _ashlar = null;
function monMateriau(ctx, lampes, U, cle) {
  const m = new THREE.MeshLambertMaterial({ map: (_ashlar ??= ashlarTexture()), vertexColors: true }); m.color.setScalar(1.16);
  return withMatiere(eclairer(m, lampes, U, cle), 'pierre', { wall: true, size: 2.4, bump: 0.55, mix: 0.7, chroma: 0, far: 70 });
}
let _ard = null;
const matArdoise = () => (_ard ??= new THREE.MeshLambertMaterial({ vertexColors: true, map: toile(256, 256, (g) => { // rangs d'ardoises
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < 16; j++) for (let i = -1; i < 13; i++) { const v = 190 + r() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 21.33 + (j % 2) * 10.6, j * 16, 20.4, 15); }
}) }));
let _gr = null;
const matGrille = () => { if (_gr) return _gr; const t = toile(256, 220, (g) => { // fonte à rinceaux
  g.clearRect(0, 0, 256, 220); g.strokeStyle = '#25282d'; g.lineWidth = 7; g.strokeRect(-8, 8, 272, 204); g.lineWidth = 5; for (let i = 0; i < 4; i++) { const x = 32 + i * 64; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 210); g.stroke(); g.beginPath(); g.arc(x - 16, 66, 14, 0, 7); g.arc(x + 16, 110, 14, 0, 7); g.arc(x - 16, 154, 14, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x - 30, 36); g.quadraticCurveTo(x, 60, x + 30, 36); g.moveTo(x - 30, 186); g.quadraticCurveTo(x, 162, x + 30, 186); g.stroke(); }
}); t.wrapS = THREE.RepeatWrapping; return (_gr = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide })); };
const matNom = (texte, U, c) => { const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: toile(1024, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = '600 72px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#' + c.toString(16).padStart(6, '0'); try { g.letterSpacing = '10px'; } catch { /* */ } g.fillText(texte, w / 2, h / 2 + 4, w - 20); }) }); m.emissiveMap = null; return m; };
const cadran = () => toile(256, 256, (g) => { g.fillStyle = '#f2eddc'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill(); g.translate(128, 128); g.fillStyle = g.strokeStyle = '#1a1e22'; g.font = '600 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { const a = (i * Math.PI) / 6; g.save(); g.rotate(a); g.fillText(t, 0, -92); g.restore(); }); for (let i = 0; i < 60; i++) { const a = (i * Math.PI) / 30; g.save(); g.rotate(a); g.fillRect(-1.5, -120, 3, i % 5 ? 6 : 12); g.restore(); } });

function finir(ctx, k, mats, nom) {
  const g = new THREE.Group(); g.name = nom; g.userData.noCull = true; let tri = 0;
  const par = new Map(); for (const [c, l] of k.parts) { const m = mats[c]; if (!par.has(m)) par.set(m, []); par.get(m).push(...l); }
  for (const [m, l] of par) { const geo = mergeGeometries(l); if (!geo) continue; tri += geo.attributes.position.count / 3; const o = new THREE.Mesh(geo, m); o.castShadow = !m.transparent; o.receiveShadow = true; g.add(o); }
  g.userData.triangles = tri; ctx.scene.add(landmarkFog(g, 0.6)); return g;
}

// ------------------------------------------------------------------- le hall
function batirHall(ctx, G, mats, U) {
  const pos = [], col = [], tex = [], { u0, u1, v0, v1, h } = HALL, CR = [0.86, 0.77, 0.58], c3 = new THREE.Color();
  // lumière cuite : six globes au plafond
  const GL = [-6.6, 0, 6.6].flatMap((u) => [-3.6, -9.8].map((v) => [u, h - 1.35, v]));
  const lum = (p, n) => { let s = 0.2; for (const g of GL) { const d = [g[0] - p[0], g[1] - p[1], g[2] - p[2]], l = Math.hypot(...d) || 1; s += (Math.max(0, (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l) * 0.8 + 0.1) * 1.75 / (2.2 + l * l * 0.34); } return Math.min(0.8, s); };
  const quad = (a, b, c, d, rgb, uv = null, div = 1) => { // a b c d dans le sens direct vu de face
    const N = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a)).cross(new THREE.Vector3().subVectors(new THREE.Vector3(...d), new THREE.Vector3(...a))).normalize().toArray();
    const at = (s, t) => [0, 1, 2].map((i) => (a[i] * (1 - s) + b[i] * s) * (1 - t) + (d[i] * (1 - s) + c[i] * s) * t);
    for (let i = 0; i < div; i++) for (let j = 0; j < div; j++) for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const S = (i + s) / div, T = (j + t) / div, p = at(S, T), L = lum(p, N); pos.push(...p); col.push(rgb[0] * L, rgb[1] * L, rgb[2] * L); tex.push(uv ? uv[0] + (uv[2] - uv[0]) * S : 0.002, uv ? uv[1] + (uv[3] - uv[1]) * T : 0.002); }
  };
  const R = (hex) => { c3.set(hex); return [c3.r, c3.g, c3.b]; };
  const bloc = (a, b, y0, y1, c, d, hex, faces = 'NSEOH') => { const q = Array.isArray(hex) ? hex : R(hex);
    if (faces.includes('S')) quad([a, y0, d], [b, y0, d], [b, y1, d], [a, y1, d], q); if (faces.includes('N')) quad([b, y0, c], [a, y0, c], [a, y1, c], [b, y1, c], q);
    if (faces.includes('E')) quad([b, y0, d], [b, y0, c], [b, y1, c], [b, y1, d], q); if (faces.includes('O')) quad([a, y0, c], [a, y0, d], [a, y1, d], [a, y1, c], q);
    if (faces.includes('H')) quad([a, y1, d], [b, y1, d], [b, y1, c], [a, y1, c], q); if (faces.includes('B')) quad([a, y0, c], [b, y0, c], [b, y0, d], [a, y0, d], q); };
  // atlas 1024 : damier du sol (0-0.5, 0.5-1), panneaux à droite
  const cel = { sol: [0.004, 0.504, 0.496, 0.996], dep: [0.504, 0.754, 0.996, 0.996], bil: [0.504, 0.633, 0.996, 0.746], plan: [0.004, 0.254, 0.246, 0.496], aff1: [0.254, 0.254, 0.371, 0.496], aff2: [0.379, 0.254, 0.496, 0.496], quai: [0.504, 0.508, 0.996, 0.621] };
  const W = [0.95, 0.92, 0.85];
  // sol en damier : une image par carré de 4 m
  for (let u = u0; u < u1 - 0.01; u += 3.96) for (let v = v0; v < v1 - 0.01; v += 4.2167) { const b = Math.min(u1, u + 3.96), d = Math.min(v1, v + 4.2167); quad([u, 0, d], [b, 0, d], [b, 0, v], [u, 0, v], W, cel.sol, 3); }
  quad([u0, h, v0], [u1, h, v0], [u1, h, v1], [u0, h, v1], CR, null, 6);
  const pl = 0.0; const murs = (a, b, div) => { quad([a[0], pl, a[1]], [b[0], pl, b[1]], [b[0], 1.15, b[1]], [a[0], 1.15, a[1]], R(0x6d7f70), null, div); quad([a[0], 1.15, a[1]], [b[0], 1.15, b[1]], [b[0], h, b[1]], [a[0], h, a[1]], CR, null, div); };
  murs([u0, v1], [u0, v0], 6); murs([u1, v0], [u1, v1], 6); murs([u0, v0], [PASS.u0, v0], 6); murs([PASS.u1, v0], [u1, v0], 5);
  quad([PASS.u0, 3.5, v0], [PASS.u1, 3.5, v0], [PASS.u1, h, v0], [PASS.u0, h, v0], CR, null, 3);
  // revers de la façade autour des baies (le mur extérieur est percé : on n'y ajoute que les piles)
  const B = BAIES.filter((x) => x[2]); let q = u0; for (const [c, w] of [...B, [u1 + 9, 18]]) { const e = Math.min(u1, c - w / 2); if (e > q) quad([e, 0, v1], [q, 0, v1], [q, h, v1], [e, h, v1], CR, null, 2); q = c + w / 2; }
  for (const [c, w] of B) { const r = w / 2, ys = HB - r, n = 10; for (let i = 0; i < n; i++) { const t0 = (Math.PI * i) / n, t1 = (Math.PI * (i + 1)) / n, A = [c + Math.cos(t0) * r, ys + Math.sin(t0) * r], D = [c + Math.cos(t1) * r, ys + Math.sin(t1) * r]; quad([A[0], A[1], v1], [D[0], D[1], v1], [D[0], h, v1], [A[0], h, v1], CR); } }
  // caissons, corniche, pilastres
  for (const u of [-9.6, -4.95, 0, 4.95, 9.6]) bloc(u - 0.16, u + 0.16, h - 0.3, h, v0, v1, CR, 'EOB'); for (const v of [-13.0, -6.9, -0.75]) bloc(u0, u1, h - 0.22, h, v - 0.16, v + 0.16, CR, 'NSB');
  for (const u of [-9.9, -5.2, 5.2, 9.9]) bloc(u - 0.22, u + 0.22, 0, h - 0.5, v0, v0 + 0.14, [1, 0.96, 0.84], 'SEO');
  for (const [a, b] of [[u0, u0 + 0.14], [u1 - 0.14, u1]]) for (const v of [-11, -6.9, -2.8]) bloc(a, b, 0, h - 0.5, v - 0.22, v + 0.22, [1, 0.96, 0.84], 'NSEO');
  // passage vers les trains : il monte d'un mètre
  const fd = (u) => G.auFond(u) + 0.4, y1 = G.rampe(-99), P0 = PASS.u0, P1 = PASS.u1, N = 9;
  for (let i = 0; i < N; i++) { const t = i / N, s = (i + 1) / N, va = [v0 + (fd(P0) - v0) * t, v0 + (fd(P1) - v0) * t], vb = [v0 + (fd(P0) - v0) * s, v0 + (fd(P1) - v0) * s];
    quad([P0, G.rampe(va[0]), va[0]], [P1, G.rampe(va[1]), va[1]], [P1, G.rampe(vb[1]), vb[1]], [P0, G.rampe(vb[0]), vb[0]], R(i % 2 ? 0xb9b09a : 0xc7bea8)); quad([P0, 3.5 + y1, vb[0]], [P1, 3.5 + y1, vb[1]], [P1, 3.5, va[1]], [P0, 3.5, va[0]], CR);
    quad([P0, -0.1, va[0]], [P0, -0.1, vb[0]], [P0, 4.6, vb[0]], [P0, 4.6, va[0]], CR); quad([P1, -0.1, vb[1]], [P1, -0.1, va[1]], [P1, 4.6, va[1]], [P1, 4.6, vb[1]], CR); }
  // guichet, à gauche en entrant (côté sud) : comptoir, vitres, enseigne
  bloc(u0, u0 + 1.5, 0, 1.08, -11.6, -5.4, 0x6b4a32); bloc(u0, u0 + 1.62, 1.08, 1.16, -11.7, -5.3, 0xd8cdb4); for (const v of [-11.5, -9.5, -7.5, -5.5]) bloc(u0 + 1.2, u0 + 1.3, 1.16, 2.6, v - 0.05, v + 0.05, 0x6b4a32); bloc(u0, u0 + 1.45, 2.6, 3.25, -11.6, -5.4, 0x37474a, 'NSEHB');
  quad([u0 + 1.46, 2.65, -5.5], [u0 + 1.46, 2.65, -11.5], [u0 + 1.46, 3.2, -11.5], [u0 + 1.46, 3.2, -5.5], [1.4, 1.4, 1.4], cel.bil);
  // tableau des départs au-dessus du passage, plan et affiches
  quad([P0 - 0.6, 3.62, v0 + 0.16], [P1 + 0.6, 3.62, v0 + 0.16], [P1 + 0.6, 5.1, v0 + 0.16], [P0 - 0.6, 5.1, v0 + 0.16], [1.5, 1.5, 1.5], cel.dep); bloc(P0 - 0.7, P1 + 0.7, 3.54, 5.18, v0, v0 + 0.14, 0x1c2226, 'SEOB');
  quad([-4.4, 1.3, v0 + 0.03], [-2.0, 1.3, v0 + 0.03], [-2.0, 3.6, v0 + 0.03], [-4.4, 3.6, v0 + 0.03], [1.15, 1.15, 1.15], cel.plan);
  quad([u1 - 0.03, 1.3, -10.2], [u1 - 0.03, 1.3, -8.9], [u1 - 0.03, 3.3, -8.9], [u1 - 0.03, 3.3, -10.2], [1.15, 1.15, 1.15], cel.aff1); quad([u1 - 0.03, 1.3, -5.6], [u1 - 0.03, 1.3, -4.3], [u1 - 0.03, 3.3, -4.3], [u1 - 0.03, 3.3, -5.6], [1.15, 1.15, 1.15], cel.aff2);
  // bancs de bois dos à dos, corbeille, distributeur de billets, bac à plantes
  const BANCS = [[-4.6, -5.2], [4.6, -5.2]];
  for (const [u, v] of BANCS) { for (const s of [-1, 1]) bloc(u - 1.5, u + 1.5, 0.4, 0.46, v + s * 0.05, v + s * 0.5, 0x8a5f3c, 'NSEOHB'); bloc(u - 1.5, u + 1.5, 0.46, 0.95, v - 0.035, v + 0.035, 0x7a5233); for (const e of [-1.35, 0, 1.35]) bloc(u + e - 0.04, u + e + 0.04, 0, 0.9, v - 0.45, v + 0.45, 0x2b2f33); }
  bloc(u1 - 0.75, u1, 0, 1.75, -7.9, -7.0, 0x2f5a78); quad([u1 - 0.76, 1.0, -7.8], [u1 - 0.76, 1.0, -7.1], [u1 - 0.76, 1.5, -7.1], [u1 - 0.76, 1.5, -7.8], [0.55, 1.0, 1.35]);
  bloc(u1 - 1.0, u1 - 0.2, 0, 0.55, -2.6, -1.4, 0xa8805c); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.12 + (i % 5) * 0.09, y = 0.6 + (i % 7) * 0.13, x = u1 - 0.6 + Math.cos(a) * r, z = -2 + Math.sin(a) * r * 1.5; quad([x - 0.12, y, z], [x + 0.12, y, z + 0.06], [x + 0.2, y + 0.5, z + 0.1], [x - 0.02, y + 0.55, z], R(i % 2 ? 0x4c7a45 : 0x6a9a55)); quad([x + 0.12, y, z + 0.06], [x - 0.12, y, z], [x - 0.02, y + 0.55, z], [x + 0.2, y + 0.5, z + 0.1], R(0x456e40)); }
  // lustres
  const V = []; for (const [u, y, v] of GL) { bloc(u - 0.02, u + 0.02, y + 0.2, h, v - 0.02, v + 0.02, 0x2b2f33); const s = new THREE.SphereGeometry(0.24, 14, 10).toNonIndexed(); const p = s.attributes.position; for (let i = 0; i < p.count; i++) { V.push(p.getX(i) + u, p.getY(i) + y, p.getZ(i) + v); } }
  for (let i = 0; i < V.length; i += 3) { pos.push(V[i], V[i + 1], V[i + 2]); col.push(1.6, 1.5, 1.25); tex.push(0.002, 0.002); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  const F = new THREE.Matrix4().makeBasis(new THREE.Vector3(G.ax, 0, G.az), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-G.az, 0, G.ax)).setPosition(G.x, HF, G.z);
  g.applyMatrix4(F); g.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, map: atlasHall(cel) }); mat.defines = { NO_SNOW: '' };
  const hall = new THREE.Mesh(g, mat); hall.name = 'gare-hall'; hall.userData.noCull = true; ctx.scene.add(hall);
  // vitrage des baies éclairées
  const vg = mergeGeometries(B.filter(([c]) => c !== 0).map(([c, w]) => new THREE.ShapeGeometry(roundShape(w, HB), 10).translate(c, 0, -0.34)).concat(new THREE.ShapeGeometry(roundShape(2.4, HB), 10).translate(0, 0, -0.34).applyMatrix4(new THREE.Matrix4()))); vg.applyMatrix4(F);
  const mV = new THREE.MeshLambertMaterial({ color: 0xb8c8cc, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), vitres = new THREE.Mesh(vg, mV); vitres.name = 'gare-vitres'; vitres.userData.noCull = true; vitres.renderOrder = 2; ctx.scene.add(vitres);
  // obstacles du dedans
  const m = G.monde, haut = HF + h;
  segment(ctx, m(u0, v1), m(u0, v0), HF - 1, haut); segment(ctx, m(u1, v0), m(u1, v1), HF - 1, haut); segment(ctx, m(u0, v0), m(P0, v0), HF - 1, haut); segment(ctx, m(P1, v0), m(u1, v0), HF - 1, haut);
  segment(ctx, m(P0, v0), m(P0, fd(P0)), HF - 1, haut); segment(ctx, m(P1, v0), m(P1, fd(P1)), HF - 1, haut);
  const cap = Math.atan2(-G.ax, -G.az);
  const obb = (ua, ub, va, vb, y) => { const [cx, cz] = m((ua + ub) / 2, (va + vb) / 2), hl = (ub - ua) / 2, hw = (vb - va) / 2, ex = Math.abs(G.ax) * hl + Math.abs(G.az) * hw, ez = Math.abs(G.az) * hl + Math.abs(G.ax) * hw; ctx.colliders.push({ minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, minY: HF, maxY: HF + y, obb: [cx, cz, cap, hl, hw] }); };
  obb(u0, u0 + 1.55, -11.6, -5.4, 2.6); for (const [u, v] of BANCS) obb(u - 1.5, u + 1.5, v - 0.5, v + 0.5, 0.95); obb(u1 - 0.8, u1, -7.9, -7.0, 1.8); obb(u1 - 1.05, u1 - 0.15, -2.6, -1.4, 0.9);
  // guichetière et voyageurs 
  const gens = new THREE.Group(); gens.name = 'gare-gens'; ctx.scene.add(gens);
  const poser = (nom, u, v, du, dv, look, assis) => { const hum = buildHuman(assis ? { ...look, seated: true } : look), g2 = hum.group, [x, z] = m(u, v), dx = G.ax * du - G.az * dv, dz = G.az * du + G.ax * dv;
    g2.position.set(x, HF, z); g2.userData.baseY = HF; g2.rotation.y = Math.atan2(-dx, -dz); gens.add(g2); swapForAvatar(ctx, g2, nom, { interieur: true, seated: !!assis }); };
  if (avatarsEnabled()) { // (au palier Bas les humains sculptés, sans lumière propre, sortiraient en ombres noires)
  poser('female_adult_04', u0 + 0.55, -8.5, 1, 0, { shirt: 0x37474a, pants: 0x23262b, hair: 0x4a3020, fem: true, veste: true });
  poser('male_adult_05', -5.4, -4.9, 0, 1, { shirt: 0x5c6470, pants: 0x3a3128, hair: 0x777068, veste: true }, true);
  poser('female_adult_02', 4.2, -5.5, 0, -1, { shirt: 0x8a4a4a, pants: 0x2c3340, hair: 0x2a1d14, fem: true }, true);
  }
  return { hall, vitres, mat, mV, gens, triangles: pos.length / 9 };
}
function atlasHall(cel) {
  const N = 1024;
  return toile(N, N, (g) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
    const dans = (c, f) => { const x = c[0] * N, y = (1 - c[3]) * N, w = (c[2] - c[0]) * N, h = (c[3] - c[1]) * N; g.save(); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
    let s = 1876; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    dans(cel.sol, (w, h) => { const n = 10, a = w / n, b = h / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = (i + j) % 2 ? 214 : 122, k = r() * 14 - 7; g.fillStyle = `rgb(${v + k},${v * 0.96 + k},${v * 0.88 + k})`; g.fillRect(i * a, j * b, a + 1, b + 1); g.strokeStyle = 'rgba(40,34,26,.35)'; g.lineWidth = 1.4; g.strokeRect(i * a, j * b, a, b); } });
    dans(cel.dep, (w, h) => { g.fillStyle = '#10161b'; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = '#ffd36b'; g.font = '700 30px Arial'; g.fillText('DÉPARTS', 14, 36); g.font = '600 24px "Courier New", monospace'; [['Sain-Bel', '1'], ['Brignais', '2'], ['Lozanne', '3'], ['L’Arbresle', '1'], ['Tassin', '2']].forEach(([d, v], i) => { const y = 76 + i * 36; g.fillStyle = '#18212a'; g.fillRect(8, y - 26, w - 16, 32); g.fillStyle = '#ffe9b8'; g.fillText(`${String(6 + i * 3).padStart(2, '0')} min`, 18, y); g.fillText(d, 150, y); g.fillText('voie ' + v, w - 120, y); }); });
    dans(cel.bil, (w, h) => { g.fillStyle = '#37474a'; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = '#f4ead0'; g.font = '600 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B I L L E T S', w / 2, h / 2 + 3); });
    dans(cel.quai, (w, h) => { g.fillStyle = '#26404f'; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = '#fff'; g.font = '600 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ACCÈS AUX TRAINS', w / 2, h / 2); });
    dans(cel.plan, (w, h) => { g.fillStyle = '#efe7d0'; g.fillRect(-2, -2, w + 4, h + 4); g.fillStyle = '#26404f'; g.font = '600 20px Arial'; g.fillText('Les lignes de l’Ouest', 14, 28); const L = [['#c0472f', [[200, 200], [160, 170], [110, 150], [60, 90], [30, 70]]], ['#3a7a4a', [[200, 200], [160, 170], [130, 205], [90, 225]]], ['#2f6fa8', [[200, 200], [160, 170], [140, 110], [150, 60]]]]; for (const [c, P] of L) { g.strokeStyle = c; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); for (const [x, y] of P) { g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke(); } } });
    const aff = (f1, f2, t1, t2, dessin) => (w, h) => { const G2 = g.createLinearGradient(0, 0, 0, h); G2.addColorStop(0, f1); G2.addColorStop(1, f2); g.fillStyle = G2; g.fillRect(-2, -2, w + 4, h + 4); dessin(w, h); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 19px Georgia, serif'; g.fillText(t1, w / 2, h - 34, w - 8); g.font = '14px Georgia, serif'; g.fillText(t2, w / 2, h - 14, w - 8); };
    dans(cel.aff1, aff('#f3b25a', '#7a3d2a', 'LES MONTS D’OR', 'pierre dorée', (w, h) => { g.fillStyle = '#6b7d3c'; g.beginPath(); g.moveTo(0, h * 0.6); g.quadraticCurveTo(w * 0.35, h * 0.3, w * 0.6, h * 0.5); g.quadraticCurveTo(w * 0.8, h * 0.38, w, h * 0.55); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(w * 0.7, h * 0.2, 15, 0, 7); g.fill(); g.fillStyle = '#7a3d2a'; g.fillRect(0, h - 58, w, 60); }));
    dans(cel.aff2, aff('#24476b', '#0f2238', 'GUIGNOL', 'ce soir, 20 h 30', (w, h) => { g.fillStyle = '#7b2a24'; g.fillRect(0, 0, 18, h - 58); g.fillRect(w - 18, 0, 18, h - 58); g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(w / 2, h * 0.38, 26, 0, 7); g.fill(); g.fillStyle = '#1a1512'; g.fillRect(w / 2 - 34, h * 0.38 - 32, 68, 14); g.fillRect(w / 2 - 22, h * 0.38 - 50, 44, 22); g.fillStyle = '#6b3f22'; g.fillRect(w / 2 - 26, h * 0.52, 52, 46); }));
  });
}

// ======================================================================= la maison de 1516
// u de −2,55 (contre l'immeuble voisin, en saillie) à +2,55 (coin libre à la Vierge)
function batirMaison(ctx, S, Mz, U) {
  const x = Mz.x, z = Mz.z, R = Mz, m = (u, v) => [R.x + R.ax * u - R.az * v, R.z + R.az * u + R.ax * v];
  const y0 = ctx.terrainHeight(...m(0, 1.0)), k = new Kit(ctx, x, z, y0, R.ax, R.az), L = Mz.L, a = -L / 2, b = L / 2;
  const haut = (Mz.haut ?? y0 + 18.2) - y0, P = 0xe2cfa6, C = 0xeedfbd, O = 0xc9b48a;
  const nv = [4.95, 4.95 + (haut - 4.95) * 0.285, 4.95 + (haut - 4.95) * 0.55, 4.95 + (haut - 4.95) * 0.79, haut]; // cordons
  const w3 = (u, y, v) => { const [X, Z] = m(u, v); return [X, y0 + y, Z]; };
  // projecteur posé au sol à droite, un autre à gauche, un filet pour le rez-de-chaussée
  const lampes = [[...w3(2.0, 1.2, 4.2), 21, 1.5, 1.05, 0.52, ...w3(0.6, 11.5, 0.3), 0.55], [...w3(-1.6, 3.5, 2.6), 13, 0.6, 0.4, 0.2, ...w3(-0.8, 9, 0.2), 0.4], [...w3(0, 3.6, 4.5), 9, 0.16, 0.11, 0.06]];
  const M = monMateriau(ctx, lampes, U, 'maison1516'), mats = monumentMaterials(ctx);
  const B = (key, u0, u1, ya, yb, v0, v1, c = P) => k.box(key, u0, u1, ya, yb, v0, v1, c);
  const EP = 0.46; // épaisseur de la façade posée devant le mur
  // --- rez-de-chaussée : grande arcade en anse de panier et petite porte du 14
  const arc = (uc, w, ys, f, n = 14) => { const Q = [new THREE.Vector2(uc - w / 2, 0), new THREE.Vector2(uc + w / 2, 0)]; for (let i = 0; i <= n; i++) { const t = (Math.PI * i) / n; Q.push(new THREE.Vector2(uc + Math.cos(t) * w / 2, ys + Math.sin(t) ** 0.8 * f)); } return Q; };
  const PO = [-1.93, 0.92, 2.15, 0.42], GA = [0.62, 3.25, 2.2, 0.78];
  k.add('p', mur(a, b, -1.6, nv[0], [arc(...PO), arc(...GA)], EP), { color: P });
  for (const [uc, w, ys, f] of [PO, GA]) for (const [e, d, v] of [[0.0, 0.16, EP - 0.03], [0.17, 0.15, EP - 0.06]]) { // archivoltes à claveaux
    const n = 13; for (let i = 0; i < n; i++) { const t0 = (Math.PI * i) / n, t1 = (Math.PI * (i + 1)) / n, pt = (t, q) => [uc + Math.cos(t) * (w / 2 + q), ys + Math.sin(t) ** 0.8 * (f + q)];
      const s = new THREE.Shape([pt(t0 + 0.008, e), pt(t0 + 0.008, e + d), pt(t1 - 0.008, e + d), pt(t1 - 0.008, e)].map((p) => new THREE.Vector2(...p))); k.add('p', new THREE.ExtrudeGeometry(s, { depth: 0.13 - e * 0.2, bevelEnabled: false }), { v, color: i % 2 ? C : O }); }
  }
  for (const [uc, w, ys] of [PO, GA]) for (const s of [-1, 1]) B('p', uc + s * w / 2, uc + s * (w / 2 + 0.16), 0, ys, EP - 0.03, EP + 0.08, C);
  B('plat', PO[0] - 0.46, PO[0] + 0.46, 0, 2.6, 0.14, 0.2, 0x4a3022); for (let i = 0; i < 4; i++) B('plat', PO[0] - 0.4 + i * 0.21, PO[0] - 0.24 + i * 0.21, 0.15, 2.05, 0.2, 0.225, 0x5a3b29); k.add('or', new THREE.SphereGeometry(0.035, 8, 6), { u: PO[0] + 0.3, y: 1.05, v: 0.26 });
  B('plat', GA[0] - GA[1] / 2, GA[0] + GA[1] / 2, 0, 3.05, 0.04, 0.08, 0x15181b); for (let i = 0; i < 4; i++) k.add('vitre', normUV(new THREE.PlaneGeometry(GA[1] / 4, 2.95)), { u: GA[0] - GA[1] / 2 + ((i + 0.5) * GA[1]) / 4, y: 1.48, v: 0.1, keepUV: true, color: 0x6f7a80 }); for (let i = 0; i <= 4; i++) B('plat', GA[0] - GA[1] / 2 + (i * GA[1]) / 4 - 0.045, GA[0] - GA[1] / 2 + (i * GA[1]) / 4 + 0.045, 0, 2.95, 0.12, 0.2, 0x2d3338); for (const y of [0.0, 0.62, 2.25]) B('plat', GA[0] - GA[1] / 2, GA[0] + GA[1] / 2, y, y + 0.09, 0.12, 0.2, 0x2d3338);
  k.add('n14', new THREE.PlaneGeometry(0.26, 0.2), { u: PO[0], y: 3.05, v: EP + 0.015, keepUV: true });
  // --- étages : une baie simple à gauche, deux baies doubles, sous accolades
  const GR = [[-1.98, 0.74, 1], [-0.63, 1.66, 2], [1.17, 1.66, 2]];
  for (let e = 0; e < 4; e++) {
    const ya = nv[e], yb = nv[e + 1], H = yb - ya, att = e === 3, base = ya + 0.2, hf = att ? H - 0.55 : H * 0.62, tr = base + hf * (att ? 0.56 : 0.6);
    const larges = GR.map(([c, w]) => rectangle(c - w / 2, c + w / 2, base, base + hf));
    // trois plans en retrait : l'embrasure se creuse en ressauts
    k.add('p', mur(a, b, ya, yb, larges, 0.14), { v: EP - 0.14, color: P });
    const carreaux = (j) => GR.flatMap(([c, w, n]) => Array.from({ length: n }, (_, i) => { const l = w / n, u0 = c - w / 2 + i * l, u1 = u0 + l; return [rectangle(u0 + j, u1 - j, base + j, tr - j), rectangle(u0 + j, u1 - j, tr + j, base + hf - j)]; }).flat());
    k.add('p', mur(a, b, ya, yb, carreaux(0.055), 0.15), { v: EP - 0.29, color: C }); k.add('p', mur(a, b, ya, yb, carreaux(0.105), 0.12), { v: EP - 0.41, color: O });
    for (const [c, w, n] of GR) for (let i = 0; i < n; i++) { const l = w / n, u = c - w / 2 + (i + 0.5) * l; for (const [p, q] of [[base, tr], [tr, base + hf]]) { const W = l - 0.21, h = q - p - 0.21; if (h < 0.1) continue;
      const lit = (e === 1 && c > 1) || (e === 3 && c < -1); k.add(lit ? 'chaud2' : 'vitre', normUV(new THREE.PlaneGeometry(W, h)), { u, y: (p + q) / 2, v: 0.07, keepUV: true, color: lit ? 0xffffff : 0x7f8b92 }); for (const s of [-1, 1]) B('plat', u + s * W / 2, u + s * (W / 2 - 0.045), (p + q) / 2 - h / 2, (p + q) / 2 + h / 2, 0.08, 0.12, 0xcfc7b0); for (const s of [-1, 1]) B('plat', u - W / 2, u + W / 2, (p + q) / 2 + s * h / 2, (p + q) / 2 + s * (h / 2 - 0.045), 0.08, 0.12, 0xcfc7b0); } }
    // meneaux et traverses en saillie, larmier de traverse
    for (const [c, w, n] of GR) { if (n === 2) { B('p', c - 0.04, c + 0.04, base, base + hf, EP - 0.16, EP - 0.03, C); B('p', c - 0.08, c + 0.08, base, base + 0.3, EP - 0.16, EP + 0.01, O); } B('p', c - w / 2, c + w / 2, tr - 0.05, tr + 0.05, EP - 0.2, EP + 0.02, C); }
    // cordon mouluré
    B('p', a - 0.02, b + 0.1, ya - 0.12, ya, 0, EP + 0.2, C); B('p', a - 0.02, b + 0.06, ya - 0.24, ya - 0.12, 0, EP + 0.1, O); B('p', a, b + 0.03, ya, ya + 0.1, EP, EP + 0.08, O);
    if (att) continue;
    const yt = base + hf;
    for (const [c, w] of GR) { // accolade : deux courbes qui se relèvent en pointe
      const hw = w / 2 + 0.1, f = Math.min(H - hf - 0.42, 0.3 + w * 0.3), n = 11, acc = (t) => { const s = t < 0.62 ? 0.52 * Math.sin((t / 0.62) * Math.PI / 2) : 0.52 + 0.48 * ((t - 0.62) / 0.38) ** 2.2; return [hw * (1 - t), yt - 0.06 + f * s]; };
      for (const s of [-1, 1]) for (const [d, ep, v, cc] of [[0, 0.085, 0.16, C], [-0.1, 0.06, 0.09, O]]) for (let i = 0; i < n; i++) { const [p, q] = [acc(i / n), acc((i + 1) / n)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); k.add('p', new THREE.BoxGeometry(l + 0.03, ep, v), { u: c + s * (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 + d, v: EP + v / 2 - 0.02, rz: s * -Math.atan2(q[1] - p[1], p[0] - q[0]), color: cc }); }
      for (const s of [-1, 1]) for (const t of w > 1 ? [0.18, 0.4, 0.6, 0.76, 0.9] : [0.3, 0.6, 0.86]) { const [p, q] = acc(t); feuille(k, c + s * p, q + 0.08, EP + 0.09, 0.085, s * (0.5 - t * 0.4), C); } // choux frisés
      for (const s of [-1, 1]) B('p', c + s * hw, c + s * (hw - 0.09), base, yt - 0.02, EP - 0.03, EP + 0.09, C);
      { const y = yt - 0.06 + f; k.add('p', new THREE.CylinderGeometry(0.028, 0.045, 0.34, 6), { u: c, y: y + 0.14, v: EP + 0.09, color: C }); for (const s of [-1, 1]) feuille(k, c + s * 0.08, y + 0.13, EP + 0.1, 0.075, s * 0.8, C); feuille(k, c, y + 0.36, EP + 0.1, 0.08, 0, C); } // fleuron
      { const y = yt + f * 0.33, r = w > 1 ? 0.15 : 0.1; k.add('p', new THREE.TorusGeometry(r, 0.028, 6, 16), { u: c, y, v: EP + 0.03, color: C }); k.add('p', new THREE.SphereGeometry(r * 0.46, 10, 8).scale(1, 1.25, 1), { u: c, y: y + r * 0.2, v: EP + 0.04, color: O }); k.add('p', new THREE.SphereGeometry(r * 0.72, 10, 6).scale(1, 0.55, 0.6), { u: c, y: y - r * 0.42, v: EP + 0.02, color: O }); } // médaillon à buste
    }
    for (const u of [-1.535, 0.27, 2.07]) { // pilastres cannelés à pinacle entre les baies
      for (const d of [-0.055, 0, 0.055]) B('p', u + d - 0.018, u + d + 0.018, base + 0.3, yt - 0.1, EP, EP + 0.12, C); B('p', u - 0.1, u + 0.1, base - 0.1, base + 0.3, EP, EP + 0.15, O); B('p', u - 0.1, u + 0.1, yt - 0.12, yt, EP, EP + 0.16, C);
      k.add('p', new THREE.CylinderGeometry(0.02, 0.075, yb - yt - 0.42, 4), { u, y: (yt + yb - 0.42) / 2, v: EP + 0.08, ry: Math.PI / 4, color: C }); for (const s of [-1, 1]) for (const t of [0.25, 0.5, 0.75]) feuille(k, u + s * 0.07, yt + (yb - yt - 0.42) * t, EP + 0.09, 0.055, s * 0.9, C); feuille(k, u, yb - 0.4, EP + 0.09, 0.07, 0, C);
    }
  }
  // couronnement et descente d'eau
  B('p', a - 0.02, b + 0.14, haut - 0.22, haut + 0.02, 0, EP + 0.26, C); B('p', a, b + 0.08, haut - 0.4, haut - 0.22, 0, EP + 0.12, O);
  k.add('plat', new THREE.CylinderGeometry(0.06, 0.06, haut - 0.3, 8), { u: a + 0.07, y: (haut - 0.3) / 2, v: EP + 0.1, color: 0x51606c }); for (let y = 1.4; y < haut; y += 2.6) k.add('plat', new THREE.CylinderGeometry(0.085, 0.085, 0.06, 8), { u: a + 0.07, y, v: EP + 0.1, color: 0x44525d });
  // Vierge au coin, sous son dais
  { const y = nv[1] + 0.16; k.add('p', new THREE.ConeGeometry(0.26, 0.5, 8).rotateX(Math.PI), { u: b + 0.06, y: y - 0.16, v: EP + 0.04, color: C }); k.add('m', museGeometry(0.045).clone().scale(0.44, 0.44, 0.44), { u: b + 0.06, y: y + 0.08, v: EP + 0.05, ry: 0.5, color: 0xefe6d2 }); k.add('p', new THREE.CylinderGeometry(0.25, 0.2, 0.16, 8), { u: b + 0.04, y: y + 1.5, v: EP, color: C }); k.add('p', new THREE.ConeGeometry(0.2, 0.55, 8), { u: b + 0.04, y: y + 1.84, v: EP, color: C }); }
  const g = finir(ctx, k, { p: M, m: M, plat: mats.plain, vitre: mats.vitre, or: mats.gold, chaud2: U.chaud, n14: new THREE.MeshLambertMaterial({ map: toile(128, 96, (c) => { c.fillStyle = '#1d3f86'; c.fillRect(0, 0, 128, 96); c.strokeStyle = '#e9edf3'; c.lineWidth = 5; c.strokeRect(6, 6, 116, 84); c.fillStyle = '#f3f5f8'; c.font = '700 62px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('14', 64, 51); }) }) }, 'maison-de-bourg');
  segment(ctx, m(a, EP - 0.15), m(b, EP - 0.15), y0 - 2, y0 + haut); segment(ctx, m(b + 0.1, 0), m(b + 0.1, EP - 0.1), y0 - 2, y0 + haut);
  return { groupe: g, y0, m };
}
const _f = new THREE.IcosahedronGeometry(1, 0);
function feuille(k, u, y, v, r, rz, color) { k.add('p', _f.clone().scale(r * 0.75, r * 1.25, r * 0.8), { u, y, v, rz: -rz, color }); }

// ======================================================================= pose
export function buildSaintPaulPlace(ctx, { notify } = {}) {
  const S = ctx.saintPaul; if (!S) return null;
  const mats = monumentMaterials(ctx);
  const U = { nuit: { value: 0 }, lampe: new THREE.MeshBasicMaterial({ color: 0xfff0b8 }), chaud: new THREE.MeshBasicMaterial({ map: toile(64, 96, (g) => { const l = g.createLinearGradient(0, 0, 0, 96); l.addColorStop(0, '#fff3cf'); l.addColorStop(0.5, '#f0cf92'); l.addColorStop(1, '#b98a4f'); g.fillStyle = l; g.fillRect(0, 0, 64, 96); g.fillStyle = 'rgba(255,250,235,.45)'; g.fillRect(0, 0, 14, 96); g.fillRect(50, 0, 14, 96); }) }) };
  const jourV = new THREE.Color(0x4a545c), nuitV = new THREE.Color(1, 0.94, 0.8), noir = new THREE.Color(0x2c2f2c);
  const st = { gare: null, maison: null };
  if (S.gare) st.gare = batirGare(ctx, S, S.gare, mats, U);
  if (S.maison) { st.maison = batirMaison(ctx, S, S.maison, U); }
  const G = S.gare, g = st.gare;
  if (G) {
    // SOL : hall, passage et perron pour qui a les pieds à ce niveau
    const avant = ctx.terrainHeight, pr = PERRON, AV = 0.55, fin = AV + pr.pal + pr.n * pr.g;
    ctx.terrainHeight = (x, z) => {
      if (Math.abs(x - G.x) > 40 || Math.abs(z - G.z) > 30) return avant(x, z);
      const [u, v] = versLocal(G, x, z), s = ctx.solY;
      if (v > -0.6 && u > pr.u0 && u < pr.u1 && v < fin) { const n = Math.max(0, Math.ceil((v - AV - pr.pal) / pr.g)), h = HF - n * 0.165, a = avant(x, z); return s == null || s > -1e8 ? Math.max(a, h) : a; }
      const q = v < 0.4 && G.zone(u, v, 0.4);
      if (!q) { if (!G.surQuai(u, v)) return avant(x, z); const h = HF + G.quai.y; return s != null && s < h - 1.4 && s > -1e8 ? avant(x, z) : h; }
      const h = HF + (q === 2 ? G.rampe(v) : 0); return (s != null && s < h - 1.3) || s > HF + CO - 2 ? avant(x, z) : h;
    };
    const [px, pz] = G.monde(0, 7.5); ctx.pois?.push({ id: 'gare-saint-paul', nom: 'Gare Saint-Paul', emoji: '🚉', x: px, z: pz });
    const [ix, iz] = G.monde(HALL.u0 + 2.2, -8.5);
    ctx.interactables.push({ x: ix, z: iz, y: HF + 1.3, r: 1.7, label: 'E — Lire l’affiche du guichet', when: () => ctx.sousGare, action: () => notify?.('🚉 Gare Saint-Paul, ouverte en 1876 : les trains de l’Ouest lyonnais partent d’ici vers Sain-Bel, Brignais et Lozanne. Le guichet, lui, est « momentanément » fermé.', 9000) });
    (ctx.refuges ??= []).push({ id: 'gare-saint-paul', nom: 'la gare Saint-Paul', x: G.monde(0, 0)[0], y: HF, z: G.monde(0, 0)[1], nx: -G.az, nz: G.ax, w: 2.2, h: 3, dedans: G.dedans });
  }
  if (st.maison) {
    const [px, pz] = st.maison.m(-0.6, 2.4); ctx.pois?.push({ id: 'maison-de-bourg', nom: 'Maison Claude de Bourg (1516)', emoji: '🏘️', x: px, z: pz });
    ctx.interactables.push({ x: st.maison.m(-1.2, 1.6)[0], z: st.maison.m(-1.2, 1.6)[1], y: st.maison.y0 + 1.5, r: 1.9, label: 'E — Regarder la façade de 1516', action: () => notify?.('🏘️ 14, rue Lainerie : la maison de Claude de Bourg, 1516. Accolades, choux frisés, petits bustes et une Vierge au coin : le gothique flamboyant à la mode lyonnaise.', 9000) });
  }
  let t = 9, etait = false;
  ctx.updatables.push((dt) => {
    const n = ctx.env?.night ?? 0; U.nuit.value = Math.max(0, Math.min(1, (n - 0.12) * 1.5));
    const p = ctx.playerPos?.(); if (!p) return;
    U.lampe.color.setHex(0x8d8a78).lerp(nuitV, U.nuit.value).multiplyScalar(1 + U.nuit.value * 0.5); U.chaud.color.copy(jourV).lerp(nuitV, U.nuit.value);
    if (!g) return;
    const d = Math.hypot(p.x - G.x, p.z - G.z), vu = d < 95 && !ctx.inHiFi;
    g.H.hall.visible = g.H.gens.visible = vu; g.H.mV.opacity = vu ? 0.16 + 0.84 * Math.max(0, Math.min(1, (d - 78) / 15)) : 1; g.H.mV.color.setHex(0xb8c8cc).lerp(noir, Math.min(1, n) * (vu ? 0.6 : 0)); g.H.mV.emissive.setHex(!vu && n > 0.3 ? 0xb09a55 : 0);
    g.H.mat.color.setRGB(1, 1 - 0.1 * U.nuit.value, 1 - 0.36 * U.nuit.value);
    g.cad.material.color.setHex(0xffffff).multiplyScalar(1 - 0.45 * Math.min(1, n));
    const dans = p.y > HF - 0.6 && p.y < HF + HALL.h && G.dedans(p.x, p.z); if (dans !== etait) { ctx.sousGare = dans; etait = dans; }
    if ((t += dt || 0.016) > 5) { t = 0; const h = new Date(), mn = h.getMinutes() + h.getSeconds() / 60; g.aig[0].rotation.z = -((h.getHours() % 12) + mn / 60) * Math.PI / 6; g.aig[1].rotation.z = -mn * Math.PI / 30; }
  });
  console.info('🚉 Saint-Paul', JSON.stringify({ gare: g?.groupe.userData.triangles, hall: g?.H.triangles, maison: st.maison?.groupe.userData.triangles }));
  return st;
}
