import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { balconSeeds, nearInstancer, partyTest } from './balcons.js';
import { currentSeason } from './seasons.js';
import { buildPortes, isDoorCell } from './portes.js';

// LA FAÇADE VUE DU TROTTOIR (15/12/2026, « effet waouh » au ras du sol) :
//  - JARDINIÈRES aux appuis de fenêtre : bac (terre cuite, bois peint, zinc,
//    plastique blanc), touffe de feuillage qui retombe un peu sur le devant,
//    fleurs dessinées dans le shader (géraniums l'été ; cyclamens, bruyères et
//    petits persistants l'hiver). Certains immeubles sont « fleuris » (deux
//    fenêtres sur cinq), les autres presque pas.
//  - DESCENTES D'EAU PLUVIALE en zinc au bout des façades : cuvette sous la
//    corniche, colliers tous les 2 m, dauphin de fonte au pied qui se coude
//    vers le caniveau.
// Mêmes enregistrements de près que les balcons (nearInstancer de
// balcons.js : cases de 64 m, recopie autour du joueur) ; murs mitoyens
// écartés. Rien sur le réseau, aucun rand() : hachages entiers.

const FLOOR_M = 3; // = FLOOR_M de cityReal.js (largeur d'une travée de fenêtre)

// hachage entier → [0, 1[
function ih(a, b, c, d) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13) ^ Math.imul(c, 0x27d4eb2d), 0x165667b1) ^ Math.imul(d, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- géométries
// Jardinière d'un mètre : x le long du mur (étiré par l'instance à la largeur
// de la fenêtre), y vers le haut (0 = appui), z vers la rue.
// aJar.x : 0 bac, 1 feuillage
function jardiniereGeometry() {
  const parts = [];
  // bac : devant, dessous, bouts, rebord (le feuillage couvre la terre)
  {
    const pos = [], nor = [];
    const quad = (a, b, c, d, n) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); } };
    const x0 = 0.02, x1 = 0.98, y0 = -0.17, y1 = 0.0, z0 = 0.0, z1 = 0.2, zb = 0.18;
    quad([x0, y0, zb], [x1, y0, zb], [x1, y1, z1], [x0, y1, z1], [0, 0.1, 1]);            // devant (un peu évasé)
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, zb], [x0, y0, zb], [0, -1, 0]);            // dessous
    quad([x0, y0, z0], [x0, y0, zb], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);            // bouts
    quad([x1, y0, zb], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    quad([x0, y1, z1 - 0.025], [x0, y1, z1], [x1, y1, z1], [x1, y1, z1 - 0.025], [0, 1, 0]); // rebord
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aJar', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
    parts.push(g);
  }
  // feuillage : nappe bombée tirée le long du bac, hauteur irrégulière,
  // bord avant qui retombe (géraniums-lierres) ; bouchons aux deux bouts
  {
    const KX = 6, pos = [], idx = [];
    const hAt = (t) => 0.16 + 0.05 * Math.sin(t * 9.1 + 1.3) + 0.03 * Math.sin(t * 23.7 + 0.4);
    // traînes qui pendent sur le devant du bac (vu d'en bas, c'est ce qu'on voit)
    const trail = (t) => 0.07 + 0.13 * Math.max(0, Math.sin(t * 12.3 + 2.1)) + 0.05 * Math.max(0, Math.sin(t * 29.1));
    // profil (z, hauteur) de l'arrière vers le devant puis vers le bas
    const PROF = [[0.03, 0], [0.08, 0.85], [0.18, 0.95], [0.27, 0.45], [0.285, -0.2], [0.255, -1]];
    const KA = PROF.length - 1;
    for (let i = 0; i <= KX; i++) {
      const t = i / KX, x = -0.04 + 1.08 * t, h = hAt(t), tr = trail(t);
      for (let j = 0; j <= KA; j++) {
        const [z, f] = PROF[j];
        pos.push(x, f >= 0 ? f * h : j === KA ? -tr : -0.03, z + (j >= 4 ? 0.02 * Math.sin(t * 17 + j) : 0));
      }
    }
    for (let i = 0; i < KX; i++) for (let j = 0; j < KA; j++) {
      const a = i * (KA + 1) + j, b = a + KA + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    // bouchons : éventail depuis un point du milieu
    for (const [i, s] of [[0, 1], [KX, -1]]) {
      const c = pos.length / 3;
      pos.push(pos[i * (KA + 1) * 3], 0.0, 0.15);
      for (let j = 0; j < KA; j++) {
        const a = i * (KA + 1) + j;
        if (s > 0) idx.push(c, a + 1, a); else idx.push(c, a, a + 1);
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g = g.toNonIndexed();
    g.setAttribute('aJar', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(0).map((_, k) => (k % 3 === 0 ? 1 : 0)), 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// Descente d'eau : x le long du mur, y vers le haut, z vers la rue.
// aPipe.x = ancrage (0 étiré sur la hauteur, 1 en mètres depuis le pied,
// 2 en mètres sous le haut), aPipe.y = pièce (0 zinc, 1 fonte, 2 cuvette)
function descenteGeometry() {
  const parts = [];
  const tag = (g, anchor, part) => {
    g = g.index ? g.toNonIndexed() : g;
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { a[k * 3] = anchor; a[k * 3 + 1] = part; }
    g.setAttribute('aPipe', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  const Z = 0.08;
  // tuyau de zinc : de 1 m au-dessus du pied jusqu'à la cuvette
  tag(new THREE.CylinderGeometry(0.042, 0.042, 1, 6, 1, true).translate(0, 0.5, Z), 0, 0);
  // dauphin de fonte : 1,1 m droit puis coude vers le caniveau
  tag(new THREE.CylinderGeometry(0.052, 0.052, 1.0, 6, 1, true).translate(0, 0.62, Z), 1, 1);
  tag(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6, 1, true).translate(0, 1.1, Z), 1, 1);
  const coude = new THREE.CylinderGeometry(0.05, 0.056, 0.2, 6, 1, true);
  coude.rotateX(-0.95);
  tag(coude.translate(0, 0.08, Z + 0.075), 1, 1);
  // cuvette sous la corniche : boîte évasée vers le haut
  {
    const pos = [], nor = [];
    const quad = (a, b, c, d) => {
      const u = new THREE.Vector3().subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a));
      const v = new THREE.Vector3().subVectors(new THREE.Vector3(...d), new THREE.Vector3(...a));
      const n = u.cross(v).normalize();
      for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(n.x, n.y, n.z); }
    };
    const T = [[-0.13, 0, 0.01], [0.13, 0, 0.01], [0.13, 0, 0.21], [-0.13, 0, 0.21]];
    const B = [[-0.06, -0.22, 0.04], [0.06, -0.22, 0.04], [0.06, -0.22, 0.13], [-0.06, -0.22, 0.13]];
    quad(B[3], B[2], T[2], T[3]); // devant
    quad(B[2], B[1], T[1], T[2]); // côtés
    quad(B[0], B[3], T[3], T[0]);
    quad(B[0], B[1], B[2], B[3]); // fond
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    tag(g, 2, 2);
  }
  return mergeGeometries(parts);
}

// ------------------------------------------------------------------ shaders
const SEASON = {
  ete: { leaf: [0.13, 0.27, 0.08], dens: 0.7 },
  printemps: { leaf: [0.16, 0.31, 0.09], dens: 0.6 },
  automne: { leaf: [0.14, 0.24, 0.08], dens: 0.5 },
  hiver: { leaf: [0.08, 0.17, 0.08], dens: 0.55 },
};
const PALETTES = {
  ete: [0xd2232a, 0xe4412b, 0xd2232a, 0xe8579a, 0xc4246f, 0xf3efe8, 0xf08a6a, 0x8a3fa8],
  printemps: [0xd2232a, 0xe8579a, 0xf3efe8, 0xf2c230, 0x8a3fa8, 0xe4412b],
  automne: [0xd2232a, 0xe4412b, 0xd9731f, 0xc4246f, 0xf3efe8],
  hiver: [0xc0203a, 0xf2eee6, 0xe04a8a, 0xb05a9c, 0xc0203a],
};

const HASH = 'float jarH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }';
function jarPatch(season) {
  const S = SEASON[season] ?? SEASON.ete;
  const lf = S.leaf.map((v) => v.toFixed(3)).join(', ');
  return (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aJar;\nvarying vec4 vJar;\nvarying float vJarSeed;\n' + HASH)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vJar = vec4(aJar.x, position.x * length(instanceMatrix[0].xyz), position.y, position.z);
// graine sans sinus : sin() de grandes valeurs perd sa précision sur
// certains GPU (toutes les jardinières tiraient la même)
vJarSeed = jarH(mod(floor(instanceMatrix[3].xyz * 4.0), 4096.0) + 0.37);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vJar;
varying float vJarSeed;
${HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 flower = vColor.rgb;
  float sd = vJarSeed;
  if (vJar.x < 0.5) {
    // bac : terre cuite, bois peint vert, plastique blanc, zinc, bois brut
    vec3 bac = sd < 0.34 ? vec3(0.5, 0.22, 0.13) : sd < 0.55 ? vec3(0.13, 0.24, 0.15)
             : sd < 0.72 ? vec3(0.78, 0.76, 0.72) : sd < 0.88 ? vec3(0.38, 0.4, 0.41) : vec3(0.36, 0.23, 0.13);
    float lip = smoothstep(-0.03, -0.02, vJar.z);
    diffuseColor.rgb = bac * (0.82 + 0.18 * lip) * (0.9 + 0.1 * jarH(vec3(floor(vJar.y * 40.0), 3.0, sd * 17.0)));
  } else {
    // feuillage : taches claires / sombres ; fleurs = points dans une grille 3D
    vec3 p = vJar.yzw + sd * 7.3;
    vec3 leaf = vec3(${lf}) * (0.7 + 0.55 * jarH(floor(p / 0.045)));
    float dens = ${S.dens.toFixed(2)} * (0.55 + 0.9 * fract(sd * 13.7))${season === 'hiver' ? ' * step(0.2, fract(sd * 5.1))' : ''};
    vec3 q = p / 0.08, c = floor(q), fr = fract(q) - 0.5;
    vec3 off = (vec3(jarH(c + 1.7), jarH(c + 3.1), jarH(c + 5.3)) - 0.5) * 0.45;
    float d = length(fr - off) * 0.08;
    float fw = max(fwidth(vJar.y), 1e-4);
    float on = step(jarH(c), dens) * (1.0 - smoothstep(0.036 - fw, 0.036 + fw, d));
    // au loin, la moyenne : feuillage mêlé de la part de fleurs
    float far = clamp(fw * 14.0 - 0.5, 0.0, 1.0);
    vec3 near = mix(leaf, flower * (1.1 + 0.4 * jarH(c + 9.0)), on);
    vec3 avg = mix(vec3(${lf}) * 0.95, flower * 1.2, dens * 0.6);
    diffuseColor.rgb = mix(near, avg, far);
  }
}`);
  };
}

const PIPE_V = /* glsl */ `
{
  float sy = length(instanceMatrix[1].xyz);
  if (aPipe.x > 1.5) transformed.y = 1.0 + position.y / sy;
  else if (aPipe.x > 0.5) transformed.y = position.y / sy;
  vPipe = vec2(aPipe.y, transformed.y * sy);
}`;
function pipePatch(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aPipe;\nvarying vec2 vPipe;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + PIPE_V);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vPipe;')
    .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 zinc = vColor.rgb;
  float y = vPipe.y, fw = max(fwidth(y), 1e-4);
  // colliers tous les 2 m (sur le zinc), joints d'emboîtement entre les deux
  float dc = abs(fract(y / 2.0 + 0.5) - 0.5) * 2.0;
  float col = (1.0 - smoothstep(0.02, 0.02 + fw * 1.5, dc)) * step(1.5, y);
  float joint = (1.0 - smoothstep(0.006, 0.006 + fw, abs(fract(y / 2.0) - 0.5) * 2.0)) * 0.5;
  if (vPipe.x < 0.5) diffuseColor.rgb = zinc * (1.0 - joint * 0.4) * (1.0 - col * 0.75);
  else if (vPipe.x < 1.5) diffuseColor.rgb = vec3(0.075, 0.09, 0.085);
  else diffuseColor.rgb = zinc * 0.88;
}`);
}

// ------------------------------------------------------------------ pose
export function buildFenetres(ctx) {
  const L = ctx.murDecor;
  if (!L?.length) return;
  const party = partyTest(ctx);
  const season = currentSeason();
  const pal = (PALETTES[season] ?? PALETTES.ete).map((h) => new THREE.Color(h));
  const J = [], JC = [], P = [], PC = [], PD = [], PDC = [];
  let murs = 0, mitoyens = 0, devantures = 0;
  // devantures (cityReal.js) : pas de descente d'eau devant une vitrine
  const SG = 16, shops = new Map();
  for (const f of ctx.shopFronts ?? []) {
    const k = Math.floor(f.x / SG) * 65536 + Math.floor(f.z / SG);
    if (!shops.has(k)) shops.set(k, []);
    shops.get(k).push(f);
  }
  const onShop = (x, z) => {
    const gx = Math.floor(x / SG), gz = Math.floor(z / SG);
    for (let a = gx - 1; a <= gx + 1; a++) for (let b = gz - 1; b <= gz + 1; b++) {
      for (const f of shops.get(a * 65536 + b) ?? []) {
        const dx = x - f.x, dz = z - f.z;
        if (Math.abs(dx * f.nx + dz * f.nz) < 0.8 && Math.abs(-dx * f.nz + dz * f.nx) < f.w / 2 + 0.45) return true;
      }
    }
    return false;
  };
  const q8 = (v) => Math.floor(Math.fround(Math.fround(Math.fround(v) * 255) + 0.5));
  for (let i = 0; i < L.length; i += 16) {
    const x1 = L[i], z1 = L[i + 1], x2 = L[i + 2], z2 = L[i + 3];
    const wBase = L[i + 4], y1 = L[i + 5], vTop = L[i + 6], nx = L[i + 7], nz = L[i + 8];
    const g1 = L[i + 9], g2 = L[i + 10], projU0 = L[i + 11];
    const col = { r: L[i + 12], g: L[i + 13], b: L[i + 14] };
    // rue en pente (piedMurs.js) : pied et hauteur du rez-de-chaussée, travée par travée
    const pieds = L[i + 15] < 0 ? null : (k) => ctx.murPieds.slice(L[i + 15] + 2 * k, L[i + 15] + 2 * k + 2);
    murs++;
    if (party(x1, z1, x2, z2)) { mitoyens++; continue; }
    const len = Math.hypot(x2 - x1, z2 - z1);
    let ux = (x2 - x1) / len, uz = (z2 - z1) / len;
    const fh = (y1 - wBase) / vTop;
    const [balF, balF2] = balconSeeds(col);
    const r8 = q8(col.r), g8 = q8(col.g), b8 = q8(col.b);
    const fleuri = (r8 * 17 + g8 * 3 + b8 * 41 + 7) % 100 < 30;
    const ka = Math.round(x1 * 4), kb = Math.round(z1 * 4);
    // repère direct (x le long du mur, z vers la rue) : sinon on retourne x
    const flip = -uz * nx + ux * nz < 0;
    const sx = flip ? -ux : ux, sz = flip ? -uz : uz;

    // --- jardinières
    const cells = [];
    if (projU0 < 0) {
      const n = Math.max(1, Math.round(len / FLOOR_M)), cw = len / n;
      for (let k = 0; k < n; k++) cells.push([(k + 0.5) * cw, cw, k]);
    } else {
      const u1 = projU0 + len / FLOOR_M;
      for (let k = Math.ceil(projU0); k + 1 <= u1; k++) cells.push([(k + 0.5 - projU0) * FLOOR_M, FLOOR_M, k]);
    }
    // --- portes cochères en volume (même tirage que render/facade.js),
    // jamais derrière une devanture (son quad couvre le rez-de-chaussée)
    cells.forEach(([t, cw, k], rang) => {
      if (!isDoorCell(k, [r8, g8, b8], balF2)) return;
      const cx = x1 + ux * t, cz = z1 + uz * t;
      if (onShop(cx, cz)) return;
      const [pied, haut] = pieds ? pieds(projU0 < 0 ? rang : 0) : [wBase, fh];
      PD.push(cx - sx * cw / 2, pied, cz - sz * cw / 2, sx * cw, sz * cw, nx, nz, haut);
      PDC.push(col.r * 255, col.g * 255, col.b * 255);
    });
    for (let fl = 1; fl < vTop; fl++) {
      if (balF > 0.35 && (fl === 2 || (fl === 5 && balF2 > 0.4))) continue; // balcon filant
      for (const [t, cw, k] of cells) {
        const h = ih(ka, kb, k, fl);
        if (h >= (fleuri ? 0.36 : 0.025)) continue;
        const W = Math.min(1.6, cw * 0.5);
        const cx = x1 + ux * t, cz = z1 + uz * t;
        J.push(cx - sx * W / 2, wBase + (fl + 0.28) * fh, cz - sz * W / 2, sx * W, sz * W, nx, nz);
        const c = pal[Math.floor(ih(kb, ka, fl, k + 7) * pal.length)];
        JC.push(c.r * 255, c.g * 255, c.b * 255);
      }
    }

    // --- descente d'eau au début du mur (et à la fin des longues façades)
    const ends = [];
    if (len > 4 && ih(ka, kb, 99, 1) < 0.62) ends.push([0.24, g1]);
    if (len > 16 && ih(ka, kb, 99, 2) < 0.5) ends.push([len - 0.24, g2]);
    for (const [t, g] of ends) {
      const yb = pieds ? pieds(projU0 < 0 && t > 1 ? cells.length - 1 : 0)[0] : Math.max(wBase, Math.min(g, wBase + 1.5));
      const top = y1 - (y1 - wBase > 6 ? 0.62 : 0.06);
      if (top - yb < 3) continue;
      if (onShop(x1 + ux * t, z1 + uz * t)) { devantures++; continue; }
      P.push(x1 + ux * t, yb, z1 + uz * t, sx, sz, nx, nz, top - yb);
      // zinc gris, ou peint de la couleur de la façade
      const z = ih(ka, kb, 99, 3) < 0.6;
      const k = z ? [0.47, 0.5, 0.52] : [col.r * 0.8, col.g * 0.8, col.b * 0.8];
      PC.push(k[0] * 255, k[1] * 255, k[2] * 255);
    }
  }

  const stats = { murs, mitoyens, devantures };
  if (J.length) {
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = jarPatch(season);
    mat.customProgramCacheKey = () => 'jardinieres-' + season;
    const r = nearInstancer(ctx, new Float32Array(J), new Uint8Array(JC), jardiniereGeometry(), mat, {
      R: 65, CAP: 2500, name: 'jardinieres', shadow: false,
    });
    stats.jardinieres = { instances: r.N, vus: r.vus };
  }
  if (P.length) {
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = pipePatch;
    mat.customProgramCacheKey = () => 'descentes';
    const r = nearInstancer(ctx, new Float32Array(P), new Uint8Array(PC), descenteGeometry(), mat, {
      R: 90, CAP: 1500, name: 'descentes-eau', shadow: false, stride: 8,
    });
    stats.descentes = { instances: r.N, vus: r.vus };
  }
  const portes = buildPortes(ctx, PD, PDC);
  if (portes) stats.portes = { instances: portes.N, vus: portes.vus };
  ctx.fenetresStats = stats;
}
