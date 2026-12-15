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

export function buildBalcons(ctx) {
  const L = ctx.balcons;
  if (!L?.length) return 0;
  // MURS MITOYENS : un mur dont un AUTRE mur passe à moins de 40 cm,
  // parallèle, est collé au voisin — ses balcons seraient dans l'immeuble
  // d'à côté. Index des murs à plat (ctx.wallFlat) en cases de 8 m.
  const WF = ctx.wallFlat ?? [], G = 8, wg = new Map();
  const wk = (x, z) => Math.floor(x / G) * 65536 + Math.floor(z / G);
  for (let i = 0; i < WF.length; i += 6) {
    const mx = (WF[i] + WF[i + 2]) / 2, mz = (WF[i + 1] + WF[i + 3]) / 2;
    const k = wk(mx, mz);
    let l = wg.get(k);
    if (!l) wg.set(k, (l = []));
    l.push(i);
  }
  const party = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    let cover = 0;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
    const gx = Math.floor(mx / G), gz = Math.floor(mz / G), rr = Math.ceil(len / 2 / G) + 1;
    for (let a = gx - rr; a <= gx + rr; a++) for (let b = gz - rr; b <= gz + rr; b++) {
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
        if (cover > len * 0.5) return true;
      }
    }
    return false;
  };
  // découpe en tronçons de ≤ CHUNK m ; stockage compact : x, y, z, dx, dz,
  // nx, nz (Float32) + teinte sur 3 octets — la matrice se refait à la copie
  const rec = [], rgb = [];
  let party0 = 0;
  for (let i = 0; i < L.length; i += 10) {
    let x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3];
    const y = L[i + 4], nx = L[i + 5], nz = L[i + 6];
    if (party(x1, z1, x2, z2)) { party0++; continue; }
    let dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    // repère direct : x × y = z doit sortir du mur, sinon on part de l'autre bout
    if (-dz * nx + dx * nz < 0) { x1 = x2; z1 = z2; dx = -dx; dz = -dz; }
    const n = Math.max(1, Math.ceil(len / CHUNK));
    for (let k = 0; k < n; k++) {
      rec.push(x1 + (dx * k) / n, y, z1 + (dz * k) / n, dx / n, dz / n, nx, nz);
      rgb.push(L[i + 7] * 255, L[i + 8] * 255, L[i + 9] * 255);
    }
  }
  const geo = balconGeometry();
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = patch(false);
  mat.customProgramCacheKey = () => 'balcons';
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMat.onBeforeCompile = patch(true);
  depthMat.customProgramCacheKey = () => 'balcons-ombre';
  // Portée : les tronçons sont rangés par cases de 64 m ; autour du joueur,
  // seules les cases voisines sont relues et les tronçons à portée recopiés
  // en tête du tampon affiché (CAP au plus). lodInstances parcourrait toute
  // la ville à chaque pas.
  const D = new Float32Array(rec), C = new Uint8Array(rgb);
  const N = D.length / 7, CAP = 9000, CELL = 64, R = NEAR * 1.3;
  const cells = new Map();
  for (let i = 0; i < N; i++) {
    const mx = D[i * 7] + D[i * 7 + 3] / 2, mz = D[i * 7 + 2] + D[i * 7 + 4] / 2;
    const k = Math.floor(mx / CELL) * 65536 + Math.floor(mz / CELL);
    let l = cells.get(k);
    if (!l) cells.set(k, (l = []));
    l.push(i);
  }
  for (const [k, l] of cells) cells.set(k, Int32Array.from(l));
  const im = new THREE.InstancedMesh(geo, mat, CAP);
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  im.count = 0;
  im.name = 'balcons-filants';
  im.castShadow = true;
  im.receiveShadow = true;
  im.customDepthMaterial = depthMat;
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
        const mx = D[i * 7] + D[i * 7 + 3] / 2, mz = D[i * 7 + 2] + D[i * 7 + 4] / 2;
        const d2 = (mx - p.x) ** 2 + (mz - p.z) ** 2;
        if (d2 < R * R) near.push(d2, i);
      }
    }
    let idx = [];
    for (let k = 0; k < near.length; k += 2) idx.push(k);
    if (idx.length > CAP) idx = idx.sort((a, b) => near[a] - near[b]).slice(0, CAP);
    const dst = im.instanceMatrix.array, cdst = im.instanceColor.array;
    idx.forEach((k, j) => {
      const i = near[k + 1], o = i * 7, t = j * 16;
      // colonnes : (dx, 0, dz) le long du mur, (0, 1, 0), (nx, 0, nz) vers la rue
      dst[t] = D[o + 3]; dst[t + 1] = 0; dst[t + 2] = D[o + 4]; dst[t + 3] = 0;
      dst[t + 4] = 0; dst[t + 5] = 1; dst[t + 6] = 0; dst[t + 7] = 0;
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
    // en avion, plus rien à voir de près : on vide (la peinture reprend au-delà
    // de NEAR × 1,25 de l'œil)
    if (ctx.inHiFi || p.y - Math.max(0, ctx.terrainHeight?.(p.x, p.z) ?? 0) > 70) { if (im.count) { im.count = 0; px = Infinity; } return; }
    if (Math.abs(p.x - px) + Math.abs(p.z - pz) > 6) refresh(p);
  });
  facadeBal.value = NEAR;
  ctx.balconsStats = { murs: L.length / 10, mitoyens: party0, instances: N, vus: () => im.count };
  ctx.balcons = null;
  return N;
}
