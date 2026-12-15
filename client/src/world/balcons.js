import * as THREE from 'three';
import { facadeBal } from '../render/facade.js';

// BALCONS FILANTS EN VOLUME (15/12/2026, « effet waouh » vu de la rue) :
// les balcons haussmanniens des 2e et 5e étages n'étaient que PEINTS sur la
// façade (render/facade.js). De près, ils sortent maintenant du mur : dalle
// de pierre en saillie de 64 cm, garde-corps de fer forgé ajouré (barreaux,
// lisses, frise d'anneaux) dessiné dans le shader, main courante, retours aux
// deux bouts — avec leur ombre portée sur la façade.
// Même tirage que la peinture : `balconSeeds` refait EXACTEMENT le hachage
// entier de la teinte du mur (hbF / hbF2 de facade.js) ; le shader des
// façades efface sa peinture sous `facadeBal.value` mètres (fondu jusqu'à
// × 1,25), là où le volume prend le relais. UN InstancedMesh (une instance
// par tronçon de ≤ 12 m d'un étage de mur, ~150 000 en tout), relu autour
// du joueur par cases de 64 m (9 000 au plus à la fois).

const NEAR = 130;          // peinture effacée en deçà (facade.js)
const CHUNK = 12;          // longueur max d'une instance (portée calculée à son début)
const DEPTH = 0.64, RAIL = 0.98;

// Graine de la teinte : c8 = arrondi de la couleur de sommet (float32) sur
// 8 bits, comme le shader. Calcul exact en entiers.
export function balconSeeds(c) {
  const q = (v) => Math.floor(Math.fround(Math.fround(Math.fround(v) * 255) + 0.5));
  const r = q(c.r), g = q(c.g), b = q(c.b);
  return [((r * 7 + g * 13 + b * 29) % 100) * 0.01, ((r * 11 + g * 5 + b * 17 + 37) % 100) * 0.01];
}

// Géométrie d'un mètre de balcon : x le long du mur (0..1, étiré par
// l'instance), y vers le haut (0 = dessus de la dalle), z vers la rue.
// aBal : x = pièce (0 dalle, 1 garde-corps ajouré, 2 fer plein), y = 1 si la
// coordonnée du motif est x (étiré), 0 si c'est z (retours)
function balconGeometry() {
  const pos = [], nor = [], bal = [];
  const quad = (a, b, c, d, n, part, alongX) => {
    // aBal.z = 1 sous la dalle : la lumière du sol (hemiGround) la rendait ocre
    for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); bal.push(part, alongX, n[1] < -0.5 ? 1 : 0); }
  };
  const box = (x0, x1, y0, y1, z0, z1, part) => {
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0], part, 1);   // dessus
    quad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0], part, 1);  // dessous
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], part, 1);   // nez
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], part, 1);  // bouts
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], part, 1);
  };
  box(0, 1, -0.13, 0, 0, DEPTH, 0);                  // dalle
  box(0, 1, -0.2, -0.13, 0, DEPTH - 0.06, 0);        // larmier sous la dalle
  const zr = DEPTH - 0.05;
  quad([0, 0, zr], [1, 0, zr], [1, RAIL, zr], [0, RAIL, zr], [0, 0, 1], 1, 1); // garde-corps
  for (const x of [0.004, 0.996]) quad([x, 0, 0], [x, 0, zr], [x, RAIL, zr], [x, RAIL, 0], [x < 0.5 ? -1 : 1, 0, 0], 1, 0); // retours
  box(0, 1, RAIL, RAIL + 0.045, zr - 0.035, zr + 0.035, 2); // main courante
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aBal', new THREE.Float32BufferAttribute(bal, 3));
  return g;
}

const VERT_DECL = /* glsl */ `
attribute vec3 aBal;
varying vec3 vBal; // pièce, u (m), v (m)
varying float vBalUnder;
`;
const VERT_MAIN = /* glsl */ `
{
  float sx = length(instanceMatrix[0].xyz);
  vBal = vec3(aBal.x, aBal.y > 0.5 ? position.x * sx : position.z, position.y);
  vBalUnder = aBal.z;
}
`;
// fer forgé : barreaux tous les 12 cm, lisses basse / haute / doubles autour
// d'une frise d'anneaux ; au loin les barreaux s'élargissent (pas de moiré)
const FRAG_IRON = /* glsl */ `
varying vec3 vBal;
varying float vBalUnder;
float balFar = 0.0; // 0 de près → 1 au loin (garde-corps plein, couleur adoucie)
bool balIron() {
  if (vBal.x < 0.5 || vBal.x > 1.5) return true;
  float u = vBal.y, v = vBal.z;
  float fw = max(fwidth(u), 1e-4);
  // barreaux jamais plus fins qu'un pixel ; quand ils couvrent la moitié du
  // motif (vers 35 m), le garde-corps devient un bandeau plein dont la
  // couleur mêle le fer et le mur (comme la peinture de facade.js)
  balFar = smoothstep(0.045, 0.07, fw);
  if (fw > 0.06) return true;
  float w = max(0.018, fw);
  float d = abs(fract(u / 0.12) - 0.5) * 0.12;
  bool bar = d < w * 0.5 && (v < 0.6 || v > 0.76);
  bool lisse = v < 0.07 || v > ${(RAIL - 0.05).toFixed(2)} || abs(v - 0.6) < max(0.015, fw) || abs(v - 0.76) < max(0.015, fw);
  float cx = (floor(u / 0.24) + 0.5) * 0.24;
  bool ring = abs(length(vec2(u - cx, v - 0.68)) - 0.055) < max(0.011, fw);
  return bar || lisse || ring;
}
`;

function patch(depth) {
  return (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_IRON)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (!balIron()) discard;');
    if (!depth) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
if (vBal.x > 0.5) diffuseColor.rgb = mix(vec3(0.045, 0.05, 0.055), diffuseColor.rgb * 0.55, vBal.x < 1.5 ? balFar * 0.6 : 0.0);
else diffuseColor.rgb *= mix(vec3(1.05, 1.04, 1.0), vec3(0.62, 0.64, 0.7), vBalUnder);`);
    }
  };
}

// INSTANCES DE PRÈS : enregistrements à plat (D : 7 Float32 par tronçon —
// x, y, z de départ, dx, dz le long du mur, nx, nz vers la rue ; C : teinte
// sur 3 octets), rangés par cases de 64 m. Autour du joueur, seules les cases
// voisines sont relues et les tronçons à portée recopiés en tête du tampon
// affiché (CAP au plus, les plus proches d'abord). lodInstances parcourrait
// toute la ville à chaque pas.
// stride 8 : la 8e valeur est l'échelle verticale (descentes d'eau, fenetres.js)
export function nearInstancer(ctx, D, C, geo, mat, { R, CAP, name, depthMat = null, shadow = true, stride: S = 7 }) {
  const N = D.length / S, CELL = 64;
  const cells = new Map();
  for (let i = 0; i < N; i++) {
    const mx = D[i * S] + D[i * S + 3] / 2, mz = D[i * S + 2] + D[i * S + 4] / 2;
    const k = Math.floor(mx / CELL) * 65536 + Math.floor(mz / CELL);
    let l = cells.get(k);
    if (!l) cells.set(k, (l = []));
    l.push(i);
  }
  for (const [k, l] of cells) cells.set(k, Int32Array.from(l));
  const im = new THREE.InstancedMesh(geo, mat, CAP);
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  im.count = 0;
  im.name = name;
  im.castShadow = shadow;
  im.receiveShadow = true;
  if (depthMat) im.customDepthMaterial = depthMat;
  im.frustumCulled = false;
  ctx.scene.add(im);
  let px = Infinity, pz = Infinity, timer = 0;
  const near = [];
  const refresh = (p) => {
    px = p.x; pz = p.z;
    near.length = 0;
    const c0x = Math.floor((p.x - R) / CELL), c1x = Math.floor((p.x + R) / CELL);
    const c0z = Math.floor((p.z - R) / CELL), c1z = Math.floor((p.z + R) / CELL);
    for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
      for (const i of cells.get(cx * 65536 + cz) ?? []) {
        const mx = D[i * S] + D[i * S + 3] / 2, mz = D[i * S + 2] + D[i * S + 4] / 2;
        const d2 = (mx - p.x) ** 2 + (mz - p.z) ** 2;
        if (d2 < R * R) near.push(d2, i);
      }
    }
    let idx = [];
    for (let k = 0; k < near.length; k += 2) idx.push(k);
    if (idx.length > CAP) idx = idx.sort((a, b) => near[a] - near[b]).slice(0, CAP);
    const dst = im.instanceMatrix.array, cdst = im.instanceColor.array;
    idx.forEach((k, j) => {
      const i = near[k + 1], o = i * S, t = j * 16;
      // colonnes : (dx, 0, dz) le long du mur, (0, 1, 0), (nx, 0, nz) vers la rue
      dst[t] = D[o + 3]; dst[t + 1] = 0; dst[t + 2] = D[o + 4]; dst[t + 3] = 0;
      dst[t + 4] = 0; dst[t + 5] = S > 7 ? D[o + 7] : 1; dst[t + 6] = 0; dst[t + 7] = 0;
      dst[t + 8] = D[o + 5]; dst[t + 9] = 0; dst[t + 10] = D[o + 6]; dst[t + 11] = 0;
      dst[t + 12] = D[o]; dst[t + 13] = D[o + 1]; dst[t + 14] = D[o + 2]; dst[t + 15] = 1;
      cdst[j * 3] = C[i * 3] / 255; cdst[j * 3 + 1] = C[i * 3 + 1] / 255; cdst[j * 3 + 2] = C[i * 3 + 2] / 255;
    });
    im.count = idx.length;
    im.instanceMatrix.needsUpdate = true;
    im.instanceColor.needsUpdate = true;
  };
  ctx.updatables.push((dt) => {
    timer -= dt;
    if (timer > 0) return;
    timer = 0.3;
    const p = ctx.playerPos?.();
    if (!p) return;
    // en avion, plus rien à voir de près : on vide
    if (ctx.inHiFi || p.y - Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0) > 70) { if (im.count) { im.count = 0; px = Infinity; } return; }
    if (Math.abs(p.x - px) + Math.abs(p.z - pz) > 6) refresh(p);
  });
  return { im, N, vus: () => im.count };
}

// MURS MITOYENS : un mur dont un AUTRE mur passe à moins de 40 cm,
// parallèle, est collé au voisin — ses balcons et sa corniche seraient dans
// l'immeuble d'à côté. Index des murs à plat (ctx.wallFlat) en cases de 8 m.
export function partyTest(ctx) {
  if (ctx.__partyTest) return ctx.__partyTest;
  const WF = ctx.wallFlat ?? [], G = 8, wg = new Map();
  const wk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
  for (let i = 0; i < WF.length; i += 6) {
    const mx = (WF[i] + WF[i + 2]) / 2, mz = (WF[i + 1] + WF[i + 3]) / 2;
    const k = wk(mx, mz);
    let l = wg.get(k);
    if (!l) wg.set(k, (l = []));
    l.push(i);
  }
  const memo = new Map();
  const test = (x1, z1, x2, z2) => {
    const key = `${x1.toFixed(2)},${z1.toFixed(2)},${x2.toFixed(2)},${z2.toFixed(2)}`;
    if (memo.has(key)) return memo.get(key);
    const len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    let cover = 0, res = false;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const gx = Math.floor(mx / G), gz = Math.floor(mz / G), rr = Math.ceil(len / 2 / G) + 1;
    out: for (let a = gx - rr; a <= gx + rr; a++) for (let b = gz - rr; b <= gz + rr; b++) {
      for (const i of wg.get(a * 65536 + b) ?? []) {
        const ax = WF[i], az = WF[i + 1], bx = WF[i + 2], bz = WF[i + 3];
        // le mur lui-même (mêmes bouts, dans un sens ou l'autre)
        if ((Math.abs(ax - x1) + Math.abs(az - z1) + Math.abs(bx - x2) + Math.abs(bz - z2) < 1e-3) ||
            (Math.abs(ax - x2) + Math.abs(az - z2) + Math.abs(bx - x1) + Math.abs(bz - z1) < 1e-3)) continue;
        const l2 = Math.hypot(bx - ax, bz - az);
        if (l2 < 0.3 || Math.abs(((bx - ax) * uz - (bz - az) * ux) / l2) > 0.1) continue; // pas parallèle
        // écart en travers, puis recouvrement le long du mur
        if (Math.abs((ax - x1) * uz - (az - z1) * ux) > 0.4) continue;
        const ta = (ax - x1) * ux + (az - z1) * uz, tb = (bx - x1) * ux + (bz - z1) * uz;
        cover += Math.max(0, Math.min(len, Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb)));
        if (cover > len * 0.5) { res = true; break out; }
      }
    }
    memo.set(key, res);
    return res;
  };
  return (ctx.__partyTest = test);
}

// Liste de murs (10 valeurs : x1, z1, x2, z2, y, nx, nz, r, g, b) → tronçons
// de ≤ CHUNK m, prolongés de `ext` m à chaque bout (corniches : les angles se
// rejoignent), teinte × `tint`
function chunkWalls(L, party, ext = 0, tint = 1) {
  const rec = [], rgb = [];
  let skipped = 0;
  for (let i = 0; i < L.length; i += 10) {
    let x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3];
    const y = L[i + 4], nx = L[i + 5], nz = L[i + 6];
    if (party(x1, z1, x2, z2)) { skipped++; continue; }
    let dx = x2 - x1, dz = z2 - z1;
    let len = Math.hypot(dx, dz);
    // repère direct : x × y = z doit sortir du mur, sinon on part de l'autre bout
    if (-dz * nx + dx * nz < 0) { x1 = x2; z1 = z2; dx = -dx; dz = -dz; }
    if (ext) {
      const ux = dx / len, uz = dz / len;
      x1 -= ux * ext; z1 -= uz * ext;
      len += 2 * ext; dx = ux * len; dz = uz * len;
    }
    const n = Math.max(1, Math.ceil(len / CHUNK));
    for (let k = 0; k < n; k++) {
      rec.push(x1 + (dx * k) / n, y, z1 + (dz * k) / n, dx / n, dz / n, nx, nz);
      rgb.push(Math.min(255, L[i + 7] * 255 * tint), Math.min(255, L[i + 8] * 255 * tint), Math.min(255, L[i + 9] * 255 * tint));
    }
  }
  return { D: new Float32Array(rec), C: new Uint8Array(rgb), skipped };
}

export function buildBalcons(ctx) {
  const party = partyTest(ctx);
  const stats = {};
  const L = ctx.balcons;
  if (L?.length) {
    const { D, C, skipped } = chunkWalls(L, party);
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = patch(false);
    mat.customProgramCacheKey = () => 'balcons';
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depthMat.onBeforeCompile = patch(true);
    depthMat.customProgramCacheKey = () => 'balcons-ombre';
    const r = nearInstancer(ctx, D, C, balconGeometry(), mat, { R: NEAR * 1.3, CAP: 9000, name: 'balcons-filants', depthMat });
    facadeBal.value = NEAR;
    Object.assign(stats, { murs: L.length / 10, mitoyens: skipped, instances: r.N, vus: r.vus });
  }
  ctx.balconsStats = stats;
  ctx.balcons = null;
  buildCorniches(ctx, party);
  return stats.instances ?? 0;
}

// CORNICHES ET BANDEAUX MOULURÉS (15/12/2026) : le haut des murs et le
// cordon au-dessus du rez-de-chaussée, en volume de près — profil tiré le
// long du mur (talon, denticules, larmier, doucine) ; denticules et modillons
// dessinés dans le shader (motif en mètres le long du mur), ombre portée sur
// la façade. Au palier Élevé, la corniche simple des toits (roofs.js) est
// noyée dedans.
const PROFILES = {
  // [z (sortie du mur), y (par rapport au haut du mur)], de bas en haut ;
  // classe de face : 0 pierre, 1 denticules, 2 sous-face du larmier
  corniche: [
    [[0, -0.62], 0], [[0.06, -0.6], 0], [[0.07, -0.52], 0], [[0.12, -0.48], 0],
    [[0.18, -0.46], 1], [[0.18, -0.32], 2], [[0.48, -0.3], 0], [[0.5, -0.28], 0],
    [[0.5, -0.1], 0], [[0.44, -0.07], 0], [[0.4, 0.02], 0], [[0.3, 0.08], 0], [[-0.1, 0.08], 0],
  ],
  bandeau: [
    [[0, -0.2], 0], [[0.05, -0.18], 0], [[0.1, -0.12], 0], [[0.13, -0.1], 0],
    [[0.13, 0.02], 0], [[0.1, 0.05], 0], [[0, 0.07], 0],
  ],
};
function profileGeometry(prof) {
  const pos = [], nor = [], cls = [];
  for (let i = 0; i + 1 < prof.length; i++) {
    const [[z0, y0]] = prof[i], [[z1, y1], c] = prof[i + 1];
    // normale du segment dans le plan (z, y), tournée vers l'extérieur
    let nz = y1 - y0, ny = -(z1 - z0);
    const l = Math.hypot(nz, ny) || 1;
    nz /= l; ny /= l;
    const quad = [[0, y0, z0], [1, y0, z0], [1, y1, z1], [0, y1, z1]];
    // ordre anti-horaire vu de l'extérieur
    const tri = (a, b, d) => { for (const p of [a, b, d]) { pos.push(...p); nor.push(0, ny, nz); cls.push(c, 1, 0); } };
    tri(quad[0], quad[1], quad[2]); tri(quad[0], quad[2], quad[3]);
  }
  // bouts : polygone du profil fermé contre le mur, aux deux extrémités
  const poly = prof.map(([p]) => new THREE.Vector2(p[0], p[1]));
  const tris = THREE.ShapeUtils.triangulateShape(poly, []);
  for (const x of [0, 1]) {
    for (const [a, b, d] of tris) {
      let P = [poly[a], poly[b], poly[d]].map((v) => [x, v.y, v.x]);
      // sens du triangle : normale +x au bout 1, −x au bout 0
      const nx = (P[1][1] - P[0][1]) * (P[2][2] - P[0][2]) - (P[1][2] - P[0][2]) * (P[2][1] - P[0][1]);
      if ((nx > 0) !== (x === 1)) P = [P[0], P[2], P[1]];
      for (const p of P) { pos.push(...p); nor.push(x ? 1 : -1, 0, 0); cls.push(0, 0, 0); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aCor', new THREE.Float32BufferAttribute(cls, 3));
  return g;
}
function cornichePatch(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aCor;\nvarying vec3 vCor;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
vCor = vec3(aCor.x, aCor.y > 0.5 ? position.x * length(instanceMatrix[0].xyz) : 0.0, position.y);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCor;')
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  float u = vCor.y, fw = max(fwidth(u), 1e-4);
  // denticules : un creux sombre tous les 16 cm (moyenné au loin)
  float den = smoothstep(0.35 - fw * 6.0, 0.35 + fw * 6.0, abs(fract(u / 0.16) - 0.5));
  den = mix(den, 0.3, clamp(fw * 12.0 - 0.4, 0.0, 1.0));
  if (vCor.x > 0.5 && vCor.x < 1.5) diffuseColor.rgb *= 1.0 - 0.5 * den;
  // sous-face du larmier : modillons tous les 60 cm, le reste dans l'ombre
  if (vCor.x > 1.5) {
    float mod = step(0.36, abs(fract(u / 0.6) - 0.5));
    diffuseColor.rgb *= mix(0.55, 0.95, mix(mod, 0.4, clamp(fw * 4.0 - 0.4, 0.0, 1.0)));
  }
}`);
}

function buildCorniches(ctx, party) {
  const L = ctx.corniches;
  ctx.corniches = null;
  if (!L?.length) return;
  const split = { corniche: [], bandeau: [] };
  for (let i = 0; i < L.length; i += 11) split[L[i + 10] ? 'bandeau' : 'corniche'].push(...L.slice(i, i + 10));
  const stats = {};
  for (const [kind, list] of Object.entries(split)) {
    if (!list.length) continue;
    const prof = PROFILES[kind];
    const ext = kind === 'corniche' ? 0.5 : 0.14;
    const { D, C } = chunkWalls(list, party, ext, 1.06);
    const geo = profileGeometry(prof);
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = cornichePatch;
    mat.customProgramCacheKey = () => 'corniches';
    const r = nearInstancer(ctx, D, C, geo, mat, {
      R: kind === 'corniche' ? 190 : 140, CAP: kind === 'corniche' ? 11000 : 8000, name: kind === 'corniche' ? 'corniches' : 'bandeaux',
    });
    stats[kind] = { instances: r.N, vus: r.vus };
  }
  ctx.cornichesStats = stats;
}
