import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nearInstancer } from './balcons.js';
import { lodInstances } from '../render/instlod.js';

// LE REZ-DE-CHAUSSÉE VU DU TROTTOIR (15/12/2026) :
//  - PORTES COCHÈRES EN VOLUME : la porte reste peinte par render/facade.js
//    (vantaux en retrait par parallaxe, imposte en éventail) ; autour, la
//    pierre sort du mur : jambages, impostes, archivolte, clé de voûte,
//    seuil de granit et les deux CHASSE-ROUES (bornes coniques qui
//    protégeaient l'encadrement des moyeux des charrettes). Mêmes portes que
//    la peinture : hachage entier `doorHash` = celui du shader.
//  - LA NUIT, les vitrines éclairées posent une flaque de lumière chaude sur
//    le trottoir devant elles (quads additifs, comme les lanternes).

// Hachage de la porte cochère (render/facade.js : hd, wc.x = travée)
export function isDoorCell(k, c8, hbF2) {
  const h = (j) => {
    const dm = ((j % 97) + 97) % 97;
    return ((dm * dm * 7 + dm * 53 + c8[0] * 7 + c8[1] * 3 + c8[2] * 11) % 100) * 0.01;
  };
  // jamais deux portes côte à côte (la travée précédente n'en est pas une)
  return h(k - 1) >= 0.22 && (h(k) < 0.22 || (k === 1 && hbF2 > 0.4));
}

// Géométrie d'une travée de rez-de-chaussée : x le long du mur en fraction de
// travée (0..1, étirée à la largeur de la cellule), y en fraction de
// hauteur d'étage (étirée), z en mètres vers la rue.
// aPorte.x : 0 pierre étirée, 1 borne en mètres (centre aPorte.y), 2 seuil
// (y en mètres depuis le pied)
const AY = 0.6;
function porteGeometry() {
  const parts = [];
  const tag = (g, kind, cx = 0) => {
    g = g.index ? g.toNonIndexed() : g;
    if (g.attributes.uv) g.deleteAttribute('uv');
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = kind; a[i * 3 + 1] = cx; }
    g.setAttribute('aPorte', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  const box = (x0, x1, y0, y1, z1, kind = 0) => tag(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1).translate((x0 + x1) / 2, (y0 + y1) / 2, z1 / 2), kind);
  box(0.155, 0.225, 0, AY - 0.02, 0.08);  // jambages
  box(0.775, 0.845, 0, AY - 0.02, 0.08);
  box(0.135, 0.245, AY - 0.025, AY + 0.02, 0.12); // impostes
  box(0.755, 0.865, AY - 0.025, AY + 0.02, 0.12);
  box(0.462, 0.538, AY + 0.255, AY + 0.37, 0.15); // clé de voûte
  // archivolte : anneau entre les rayons 0,275 et 0,345 (repère de la
  // peinture : il suit le même arc, déformé avec la travée)
  {
    const N = 10, r0 = 0.275, r1 = 0.345, Z = 0.08, pos = [];
    const P = (r, a, z) => [0.5 + Math.cos(a) * r, AY + Math.sin(a) * r, z];
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < N; i++) {
      const a0 = Math.PI * (1 - i / N), a1 = Math.PI * (1 - (i + 1) / N);
      quad(P(r0, a0, Z), P(r0, a1, Z), P(r1, a1, Z), P(r1, a0, Z));  // face
      quad(P(r1, a0, Z), P(r1, a1, Z), P(r1, a1, 0), P(r1, a0, 0));  // extrados
      quad(P(r0, a1, Z), P(r0, a0, Z), P(r0, a0, 0), P(r0, a1, 0));  // intrados
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    tag(g, 0);
  }
  // seuil de granit : 14 cm de haut, 42 cm de profondeur (en mètres)
  tag(new THREE.BoxGeometry(0.62, 0.14, 0.42).translate(0.5, 0.07, 0.21), 2);
  // chasse-roues : bornes coniques de 65 cm, tête arrondie (en mètres)
  for (const cx of [0.115, 0.885]) {
    const pts = [[0.15, 0], [0.135, 0.12], [0.1, 0.52], [0.07, 0.63], [0.001, 0.665]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(pts, 6);
    g.translate(cx, 0, 0.17);
    tag(g, 1, cx);
  }
  return mergeGeometries(parts);
}

const VERT = /* glsl */ `
{
  float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
  vPorte = aPorte.x;
  // pièces modelées en mètres : on défait l'étirement de la travée
  if (aPorte.x > 1.5) transformed.y = position.y / sy;
  else if (aPorte.x > 0.5) {
    transformed.x = aPorte.y + (position.x - aPorte.y) / sx;
    transformed.y = position.y / sy;
  }
}`;
function portePatch(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aPorte;\nvarying float vPorte;')
    // normales des pièces en mètres : pré-étirées pour que la matrice
    // d'instance les rende justes
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
if (aPorte.x > 0.5) {
  objectNormal.y *= length(instanceMatrix[1].xyz);
  if (aPorte.x < 1.5) objectNormal.x *= length(instanceMatrix[0].xyz);
}`)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vPorte;')
    .replace('#include <color_fragment>', `#include <color_fragment>
// pierre de l'encadrement un peu plus claire que la façade ; granit gris
// pour le seuil et les bornes
if (vPorte > 0.5) diffuseColor.rgb = vec3(0.36, 0.355, 0.35);
else diffuseColor.rgb = min(diffuseColor.rgb * 1.08, vec3(1.0));`);
}

export function buildPortes(ctx, D, C) {
  if (!D.length) return null;
  const mat = new THREE.MeshLambertMaterial();
  mat.onBeforeCompile = portePatch;
  mat.customProgramCacheKey = () => 'portes-cocheres';
  // ombre : mêmes pièces en mètres que le rendu
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depthMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aPorte;\nvarying float vPorte;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
  };
  depthMat.customProgramCacheKey = () => 'portes-cocheres-ombre';
  return nearInstancer(ctx, new Float32Array(D), new Uint8Array(C), porteGeometry(), mat, {
    R: 90, CAP: 1200, name: 'portes-cocheres', stride: 8, depthMat,
  });
}

// ------------------------------------------------- lumière des vitrines
const TINT = {
  pain: 0xffc070, boites: 0xd8f5e0, presse: 0xffe0b0, livres: 0xffcf8a,
  salle: 0xffb060, fleurs: 0xffd8c8, cafe: 0xffbe70, mode: 0xfff0e0,
};
function poolTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    // y = 0 contre la vitrine, s'estompe vers la rue ; bords doux
    const t = y / 63, s = Math.abs(x / 31.5 - 1);
    const a = Math.pow(1 - t, 1.8) * (1 - Math.pow(s, 4)) * Math.min(1, t * 6 + 0.35);
    const i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * Math.max(0, a));
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildVitrinesNuit(ctx, fronts) {
  if (!fronts?.length) return;
  const mat = new THREE.MeshBasicMaterial({
    map: poolTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
  });
  // quad de 1 × 1 : x le long de la vitrine, z de la vitrine vers la rue
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  // la texture : v = 1 en haut de l'image = côté vitrine
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const im = new THREE.InstancedMesh(geo, mat, fronts.length);
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const sol = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  fronts.forEach((f, i) => {
    // couchée sur la pente du trottoir (à plat, elle le traversait en éclats)
    const W = Math.max(1.5, f.w * 0.85), gx = f.x + f.nx * 1.5, gz = f.z + f.nz * 1.5, tx = f.nz, tz = -f.nx;
    const dx = sol(gx + tx * W / 2, gz + tz * W / 2) - sol(gx - tx * W / 2, gz - tz * W / 2);
    const dz = (sol(f.x + f.nx * 3, f.z + f.nz * 3) - sol(f.x + f.nx * 0.5, f.z + f.nz * 0.5)) * 3.4 / 2.5;
    m.makeBasis(X.set(tx * W, dx, tz * W), UP, Z.set(f.nx * 3.4, dz, f.nz * 3.4));
    m.setPosition(f.x + f.nx * 0.05, sol(gx, gz) - dz * 1.45 / 3.4 + (Math.abs(dx) + Math.abs(dz) > 0.2 ? 0.21 : 0.13), f.z + f.nz * 0.05);
    im.setMatrixAt(i, m);
    im.setColorAt(i, col.set(TINT[f.kind] ?? 0xffc890));
  });
  im.name = 'vitrines-sol';
  im.renderOrder = 2;
  im.frustumCulled = false;
  im.userData.noShadow = true;
  im.userData.noCull = true;
  ctx.scene.add(im);
  lodInstances(im, { maxD: 160 });
  ctx.updatables.push(() => {
    const k = Math.max(0, Math.min(1, (ctx.env?.night ?? 0) * 1.25 - 0.2));
    mat.opacity = 0.75 * k;
    im.visible = k > 0.01 && !ctx.inHiFi;
  });
}
