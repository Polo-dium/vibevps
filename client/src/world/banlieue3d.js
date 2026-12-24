// BANLIEUE EN VOLUME (14/12/2026, suite de banlieue.js) : d'avion, la ville
// 3D s'arrêtait net au bord des données OSM et la banlieue peinte à plat
// commençait — une marche bien visible. Ici, sur une bande de 2,6 km autour
// de l'emprise, les BARRES des grands ensembles et les HANGARS des zones
// d'activité sortent du sol, posés EXACTEMENT sur les toits que le shader
// peint (même hachage, rejoué en flottants 32 bits), le reste (pavillons,
// jardins, rues) reste peint. UN InstancedMesh de boîtes sans fond
// (10 triangles), façades à fenêtres calculées dans le shader (étages de
// 2,9 m, travées de 3,2 m, moyennées au loin), quelques fenêtres allumées la
// nuit ; colliders `obb` là où le joueur peut marcher.
import * as THREE from 'three';
import { riverSD } from './banlieue.js';

const f = Math.fround;
const fract = (x) => f(x - Math.floor(x));
const mul = (a, b) => f(f(a) * f(b));
const add = (a, b) => f(f(a) + f(b));
// miroir de bnH (hachage de Dave Hoskins) en flottants 32 bits
function bnH(x, y) {
  const k = 0.1031;
  let a = fract(mul(x, k)), b = fract(mul(y, k)), c = a;
  const d = add(add(mul(a, add(b, 33.33)), mul(b, add(c, 33.33))), mul(c, add(a, 33.33)));
  a = add(a, d); b = add(b, d); c = add(c, d);
  return fract(mul(add(a, b), c));
}
function bnN(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = bnH(ix, iy), b = bnH(ix + 1, iy), c = bnH(ix, iy + 1), d = bnH(ix + 1, iy + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}
const bnF = (x, y) => bnN(x, y) * 0.5 + bnN(x * 2.03 + 7.1, y * 2.03 + 7.1) * 0.3 + bnN(x * 4.1 + 3.7, y * 4.1 + 3.7) * 0.2;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// densité urbaine du shader (sans la coupure des fleuves)
function urbanAt(x, z) {
  const r = Math.hypot(x, z);
  const east = smooth(-0.35, 0.5, x / Math.max(r, 1));
  let urb = 1 - smooth(3600, 6500 + 5500 * east, r);
  urb *= 0.55 + 0.45 * east;
  urb *= smooth(0.3, 0.5, bnF(x / 1800, z / 1800) * 0.8 + 0.35 * urb);
  return { urb, east };
}

// quartier et lot du shader au point (x, z)
function lotAt(x, z, east) {
  const jx = bnN(x / 900, z / 900), jz = bnN(x / 900 + 5, z / 900 + 5);
  const dcx = Math.floor(x / 650 + jx * 0.8), dcz = Math.floor(z / 650 + jz * 0.8);
  const hq = bnH(dcx, dcz), ht = bnH(dcx + 17.3, dcz + 17.3);
  const an = hq * 1.5708, ca = Math.cos(an), sa = Math.sin(an);
  const r = Math.hypot(x, z), dense = east * (1 - smooth(4200, 6800, r));
  const typ = ht < 0.58 - 0.45 * dense ? 0 : (ht < 0.82 + 0.1 * east ? 1 : 2);
  if (typ === 0) return null;
  const block = 120 + (190 - 120) * hq;
  const L = typ === 1 ? 42 : 65;
  const qx = ca * x - sa * z, qz = sa * x + ca * z;
  const lix = Math.floor(qx / L), liz = Math.floor(qz / L);
  return { dcx, dcz, an, ca, sa, typ, block, L, lix, liz };
}

export function buildBanlieue3D(ctx, data, bound) {
  if (!data?.buildings?.length) return null;
  let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
  for (const b of data.buildings) {
    const x = b.p[0], z = b.p[1];
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
    if (z < bz0) bz0 = z; if (z > bz1) bz1 = z;
  }
  const IN = 80, OUT = 2600;
  const outside = (x, z) => Math.max(bx0 - x, x - bx1, bz0 - z, z - bz1);
  const T = bound + 120; // demi-côté du maillage de terrain
  const hills = ctx.countryHills ?? [];
  const groundAt = (x, z) => {
    if (Math.abs(x) < T - 20 && Math.abs(z) < T - 20) return ctx.terrainHeight?.(x, z) ?? 0;
    let y = -3.2; // disque de campagne (BED_Y − 0,6)
    for (const h of hills) {
      // cône elliptique tourné (buildCountryside) : hauteur h·(1 − ρ)
      const dx = x - h.x, dz = z - h.z, c = Math.cos(-h.ang), s = Math.sin(-h.ang);
      const lx = (dx * c + dz * s) / h.w, lz = (-dx * s + dz * c) / h.wz;
      const rho = Math.hypot(lx, lz);
      if (rho < 1) y = Math.max(y, h.y0 + h.h * (1 - rho));
    }
    return y;
  };
  const seen = new Set();
  const items = [];
  const STEP = 18;
  for (let x = bx0 - OUT; x <= bx1 + OUT; x += STEP) {
    for (let z = bz0 - OUT; z <= bz1 + OUT; z += STEP) {
      const o = outside(x, z);
      if (o < IN || o > OUT) continue;
      const { urb, east } = urbanAt(x, z);
      if (urb < 0.5) continue;
      const lot = lotAt(x, z, east);
      if (!lot) continue;
      const key = `${lot.dcx},${lot.dcz},${lot.lix},${lot.liz}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const { an, ca, sa, typ, block, L, lix, liz } = lot;
      // tirages du shader : h1 (bâti ou non), h2 (teinte / hauteur)
      const bix = Math.floor(((lix + 0.5) * L) / block), biz = Math.floor(((liz + 0.5) * L) / block);
      const h1 = bnH(lix + bix * 0.37, liz + biz * 0.37);
      const h2 = bnH(lix * 1.7 + 3.1, liz * 1.7 + 3.1);
      if (h1 < (typ === 1 ? 0.3 : 0.2)) continue;
      // emprise dans le repère du quartier : barre 0,34 × 0,84 L, hangar 0,72 L
      const hx = (typ === 1 ? 0.17 : 0.36) * L, hz = (typ === 1 ? 0.42 : 0.36) * L;
      const cqx = (lix + 0.5) * L, cqz = (liz + 0.5) * L;
      // pas de bâti sur une rue peinte (bande de 6 m au bord des îlots)
      const sw = 3; // (un coin qui mord sur la rue passe : vu d'en haut, la rue reste lisible)
      let onStreet = false;
      for (const [ux, uz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
        const fx = (((cqx + ux * hx) % block) + block) % block, fz = (((cqz + uz * hz) % block) + block) % block;
        if (fx < sw || fx > block - sw || fz < sw || fz > block - sw) { onStreet = true; break; }
      }
      if (onStreet) continue;
      // retour au repère monde (q = R·p)
      const wx = ca * cqx + sa * cqz, wz = -sa * cqx + ca * cqz;
      if (outside(wx, wz) < IN) continue;
      // à portée du piéton (mur invisible à bound − 40) ces boîtes ne trompent personne : dans
      // cette bande elles ne sortent du sol que vues d'en haut. (24/12/2026, Polo : « texture
      // manquante en fond de map » : 600 m de rues peintes sans une maison, vus du Rafale)
      const bord = Math.abs(wx) < bound + 20 && Math.abs(wz) < bound + 20;
      // même quartier au centre du lot (le bord des quartiers est bruité)
      const back = lotAt(wx, wz, east);
      if (!back || back.dcx !== lot.dcx || back.dcz !== lot.dcz || back.lix !== lix || back.liz !== liz) continue;
      if (riverSD(wx, wz) < Math.max(hx, hz) + 25) continue;
      // le lot doit être aussi « en ville » pour le shader à son centre
      if (urbanAt(wx, wz).urb < 0.5) continue;
      let y0 = Infinity;
      for (const [ux, uz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const px = wx + ca * ux * hx + sa * uz * hz, pz = wz - sa * ux * hx + ca * uz * hz;
        y0 = Math.min(y0, groundAt(px, pz));
      }
      const H = typ === 1 ? 12 + Math.floor(h2 * 7) * 2.9 : 7 + h2 * 4;
      const roof = typ === 1
        ? [0.52, 0.5, 0.47].map((v) => v * (0.9 + 0.2 * h2))
        : (h2 < 0.6 ? [0.5, 0.51, 0.53] : [0.47, 0.516, 0.572]);
      items.push({ x: wx, z: wz, y0: y0 - 1.5, an, sx: hx * 2, sz: hz * 2, H: H + 1.5, roof, typ, h2, bord });
    }
  }
  if (!items.length) return null;

  // boîte sans fond, base à y = 0
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const idx = box.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) {
    const y = (k) => box.attributes.position.getY(idx[i + k]);
    if (y(0) === 0 && y(1) === 0 && y(2) === 0) continue; // face du dessous
    keep.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  box.setIndex(keep);
  const U = { uBanNight: { value: 0 }, uHaut: { value: 0 } };
  box.setAttribute('aBord', new THREE.InstancedBufferAttribute(Float32Array.from(items, (i) => (i.bord ? 1 : 0)), 1));
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBord;\nuniform float uHaut;\nvarying vec3 vBx;\nvarying vec3 vBn;\nvarying float vBk;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      // repère local en MÈTRES (échelle de l'instance) et normale locale
      vec3 bS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vBx = position * bS;
      vBn = normal;
      transformed.y *= mix(1.0, uHaut, aBord);
      vBk = instanceMatrix[3].x * 0.013 + instanceMatrix[3].z * 0.017;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vBx;
      varying vec3 vBn;
      varying float vBk;
      uniform float uBanNight;
      float bxH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float bxLit = 0.0;
      if (abs(vBn.y) < 0.5) {
        // façade : un ton sous le toit, fenêtres en grille (moyennée au loin)
        float along = abs(vBn.x) > 0.5 ? vBx.z : vBx.x;
        vec2 g = vec2(along / 3.2, (vBx.y - 1.5) / 2.9);
        vec2 fw = fwidth(g);
        vec2 fg = fract(g);
        float win = step(0.22, fg.x) * step(fg.x, 0.78) * step(0.3, fg.y) * step(fg.y, 0.8) * step(1.0, g.y);
        float k = smoothstep(0.35, 0.9, max(fw.x, fw.y));
        win = mix(win, 0.3 * step(1.0, g.y), k);
        // enduit de façade varié (crème, saumon, gris clair, jaune pâle),
        // pas la teinte du toit ; rez-de-chaussée plus sombre, acrotère clair
        float hv = fract(vBk * 7.13);
        vec3 wallT = hv < 0.35 ? vec3(0.62, 0.58, 0.5) : hv < 0.6 ? vec3(0.66, 0.5, 0.42) : hv < 0.82 ? vec3(0.55, 0.56, 0.57) : vec3(0.66, 0.6, 0.4);
        diffuseColor.rgb = wallT * (0.9 + 0.2 * fract(vBk * 3.7));
        diffuseColor.rgb *= vBx.y < 3.2 ? 0.7 : 1.0;
        float frame = step(0.16, fg.x) * step(fg.x, 0.84) * step(0.24, fg.y) * step(fg.y, 0.86) * step(1.0, g.y) * (1.0 - k);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.77, 0.74), max(frame - win, 0.0) * 0.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.085, 0.1), win * 0.85);
        float on = step(0.72, bxH(floor(g) + vec2(vBk, vBk * 1.7)));
        bxLit = win * mix(on, 0.14, k);
      }
      diffuseColor.rgb *= mix(1.0, 0.45, uBanNight);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vec3(1.0, 0.78, 0.5) * bxLit * uBanNight * 0.55;`);
  };
  mat.customProgramCacheKey = () => 'banlieue3d';
  mat.userData.noSeason = true;
  const mesh = new THREE.InstancedMesh(box, mat, items.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const walk = bound - 40; // le joueur à pied reste dans ce carré (mur invisible)
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, it.an);
    s.set(it.sx, it.H, it.sz);
    pos.set(it.x, it.y0, it.z);
    m.compose(pos, q, s);
    mesh.setMatrixAt(i, m);
    col.setRGB(it.roof[0], it.roof[1], it.roof[2]);
    mesh.setColorAt(i, col);
    if (!it.bord && Math.abs(it.x) < walk + 40 && Math.abs(it.z) < walk + 40) {
      const ex = Math.abs(Math.cos(it.an)) * it.sx / 2 + Math.abs(Math.sin(it.an)) * it.sz / 2;
      const ez = Math.abs(Math.sin(it.an)) * it.sx / 2 + Math.abs(Math.cos(it.an)) * it.sz / 2;
      ctx.colliders?.push({
        minX: it.x - ex, maxX: it.x + ex, minZ: it.z - ez, maxZ: it.z + ez,
        minY: it.y0, maxY: it.y0 + it.H,
        obb: [it.x, it.z, it.an, it.sz / 2, it.sx / 2],
      });
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false; // une seule boîte englobante pour 20 km : inutile
  mesh.name = 'banlieue-3d';
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true;
  ctx.scene.add(mesh);
  ctx.updatables?.push(() => {
    const y = ctx.camera?.position.y ?? 0, k = Math.max(0, Math.min(1, (y - 45) / 65));
    U.uHaut.value = k * k * (3 - 2 * k);
    U.uBanNight.value = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) / 0.5));
  });
  ctx.banlieue3d = { count: items.length, bars: items.filter((i) => i.typ === 1).length, bord: items.filter((i) => i.bord).length };
  return mesh;
}
