import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARENA } from '../../../shared/arena-layout.js';
import { FACADE_X, FACADE_Z, CUT, PIECE, DEGATS, brecheDe, gravats, ouverture, facadeBoites, repere, alea } from '../../../shared/arena-breche.js';

// FAÇADES ABÎMÉES DE L'ARÈNE (17/12/2026, demande de Polo : « des
// démolitions mais moindres sur les bâtiments qui entourent l'arène »).
// Pas de fracture ici : une explosion contre un immeuble laisse un CRATÈRE
// dessiné par le shader des façades (aucun triangle, aucune décalque) —
// enduit arraché à bord déchiqueté, briques à nu qui s'enfoncent vers un
// trou sombre au centre, auréole de suie autour. Sur une FENÊTRE, jamais de
// briques (Polo : « qu'on ne voie pas des briques à la place de la
// fenêtre ») : la vitre est soufflée, il reste une profondeur noire et
// quelques éclats sur le bord, la lumière de la pièce s'éteint.
// Des éclats d'enduit et de brique tombent au pied du mur (UN InstancedMesh
// recyclé, chute balistique simple). 12 cratères au plus (les plus anciens
// s'effacent), tout disparaît à la manche suivante.
//
// GROSSES EXPLOSIONS (roquette, mortier, fût, frappe, singe — demande de
// Polo du 17/12/2026) : le mur est ÉVENTRÉ. Dans le trou on voit la pièce
// derrière (plancher, plafond, mur du fond, tranche de la dalle cassée :
// un rayon lancé dans une boîte, toujours sans triangle), les bandeaux et
// corniches en volume sont coupés (`cutPatch` sur le décor cuit d'arena.js)
// et leur morceau tombe, de gros blocs restent au pied du mur jusqu'à la
// manche suivante, un nuage de poussière s'étale, le néon voisin saute.
//
// Synchronisé sans message de plus : chaque client creuse le même cratère à
// partir des explosions qu'il reçoit déjà (`boom`, roquettes `rkt` / tir
// local à l'arrivée), toutes calées sur les mêmes points.

const OX = ARENA.OFFSET;
const FX = FACADE_X, FZ = FACADE_Z; // plans des façades (arena.js : FACADE_GAP)
const FLOOR_M = 3;
const MAX = 16; // cratères en même temps (les pièces ouvertes gardent le leur)
const KIND = DEGATS; // [rayon, portée, mur éventré] (shared/arena-breche.js)

// uniformes PARTAGÉS par les matériaux des façades et du décor cuit
// (arena.js) — repère de l'arène (le groupe est seul décalé de 20 km)
export const CRATERES = {
  cratL: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, -100, 0, 0.01)) },
  cratN: { value: 0 },
  cratT: { value: new Float32Array(MAX).fill(-1e3) }, // naissance (s)
  cratH: { value: new Float32Array(MAX) }, // 1 = façade en x, 2 = en z ; + 10 = éventré ; + 30 = pièce ouverte
  cratG: { value: Array.from({ length: MAX }, () => new THREE.Vector2()) }, // passage : largeur, linteau
  cratNow: { value: 0 },
};

// bord déchiré commun (le décor coupé suit le même contour que le trou)
const EDGE_GLSL = /* glsl */ `
float cratEdge(float th, float hh) {
  return ${CUT.toFixed(2)} + 0.05 * sin(3.0 * th + hh * 6.28) + 0.045 * sin(7.0 * th + hh * 17.0)
    + 0.03 * sin(13.0 * th + hh * 3.0) + 0.02 * sin(29.0 * th + hh * 11.0);
}
float cratSeed(vec3 c) { return fract(dot(floor(c * 10.0), vec3(0.0131, 0.0571, 0.0173)) * 7.3); }
`;

const GLSL = /* glsl */ `
vec3 cratGlow = vec3(0.0);
{
  float cr = 1e3; vec3 cC = vec3(0.0); float cAge = 1e3; float cH = 0.0; vec2 cG = vec2(0.0);
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= cratN) break;
    vec4 c = cratL[i];
    float d = distance(vCrat, c.xyz) / c.w;
    if (d < cr) { cr = d; cC = c.xyz; cAge = cratNow - cratT[i]; cH = cratH[i]; cG = cratG[i]; }
  }
  if (cr < 1.25 && cAge < 1e3) {
    bool room = cH > 29.5;
    bool heavy = cH > 9.5;
    float ax = room ? cH - 30.0 : heavy ? cH - 10.0 : cH;
    vec3 dv = vCrat - cC;
    float s = mod(cH, 10.0) < 1.5 ? dv.z : dv.x; // le long du mur (façades parallèles aux axes)
    float th = atan(dv.y, s);
    float hh = cratSeed(cC);
    vec2 sp = vec2(s, dv.y) * 5.0;
    float grain = fract(sin(dot(floor(sp), vec2(12.99, 78.23))) * 43758.55);
    // éventré : trou plus large, bord de briques plus mince
    float edge = cratEdge(th, hh) * (heavy ? 1.22 : 1.0) + 0.03 * (fract(sin(dot(floor(sp * 3.0), vec2(12.99, 78.23))) * 43758.55) - 0.5);
    // PIÈCE OUVERTE : le trou et le passage jusqu'au trottoir sont vraiment
    // percés (la pièce bâtie derrière se voit, on y entre)
    if (room) {
      float jag = 0.07 * sin(vCrat.y * 7.0 + hh * 9.0) + 0.05 * sin(vCrat.y * 17.0 + hh * 3.0);
      float top = cG.y + 0.1 * sin(s * 5.0 + hh * 7.0) + 0.06 * sin(s * 13.0);
      bool porte = abs(s) < cG.x * 0.5 + 0.12 + jag && vCrat.y < top && vCrat.y > -1.0;
      if (porte || cr < edge * (0.74 + 0.06 * sin(9.0 * th + hh * 5.0))) discard;
    }
    vec2 fw = fract(vMapUv);
    bool win = vMapUv.x > -0.05 && fw.x > 0.24 && fw.x < 0.76 && fw.y > 0.25 && fw.y < 0.91;
    vec3 base = diffuseColor.rgb;
    float soot = smoothstep(1.2, edge + 0.04, cr) * (0.62 + 0.38 * grain);
    diffuseColor.rgb *= 1.0 - 0.8 * soot;
    facadeWinLight *= 1.0 - smoothstep(1.0, 0.7, cr);
    if (cr < edge) {
      facadeWinLight = vec3(0.0);
      float k = cr / edge; // 0 au centre, 1 au bord déchiré
      float hole = heavy ? 0.74 + 0.06 * sin(9.0 * th + hh * 5.0) : 0.27;
      if (heavy && k < hole) {
        // LA PIÈCE DERRIÈRE : rayon de vue lancé dans une boîte (étage
        // courant, 4 m de fond), plancher, plafond, mur du fond
        vec3 vd = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
        vec3 inw = ax < 1.5 ? vec3(sign(cC.x), 0.0, 0.0) : vec3(0.0, 0.0, sign(cC.z));
        float dn = max(dot(vd, inw), 0.06);
        float yF = floor(vCrat.y / ${FLOOR_M.toFixed(1)}) * ${FLOOR_M.toFixed(1)};
        float t = 4.0 / dn; float hit = 0.0;
        if (vd.y < -1e-3) { float tf = (yF - vCrat.y) / vd.y; if (tf < t) { t = tf; hit = 1.0; } }
        if (vd.y > 1e-3) { float tc = (yF + 2.72 - vCrat.y) / vd.y; if (tc < t) { t = tc; hit = 2.0; } }
        vec3 q = vCrat + vd * t;
        vec3 room;
        if (hit == 1.0) {
          // plancher : lames de parquet sous les gravats
          float lame = step(0.5, fract((q.x + q.z) * 1.6));
          room = mix(vec3(0.17, 0.11, 0.07), vec3(0.22, 0.15, 0.09), lame);
          float grav = fract(sin(dot(floor(q.xz * 4.0), vec2(12.9, 78.2))) * 43758.5);
          room = mix(room, vec3(0.34, 0.31, 0.27), step(0.62, grav) * exp(-t * 0.25));
        } else if (hit == 2.0) {
          room = vec3(0.11, 0.105, 0.1); // plafond
        } else {
          // mur du fond : papier peint sombre, une porte noire
          float lc = q.x + q.z;
          room = vec3(0.24, 0.19, 0.15) * (0.92 + 0.08 * step(0.5, fract(lc * 2.5)));
          room *= 1.0 - 0.85 * step(abs(fract(lc * 0.21 + hh) - 0.5), 0.09) * step(q.y - yF, 2.1);
        }
        // une ampoule tient encore au plafond, au milieu de la pièce (lumière
        // chaude qui baisse avec la profondeur ; la lumière de la place
        // n'entre presque pas : la pièce est éclairée par l'émissif)
        vec3 lamp = cC + inw * 2.2; lamp.y = yF + 2.4;
        float lit = 0.22 + 1.15 / (1.0 + dot(q - lamp, q - lamp) * 0.45);
        room *= lit * exp(-t * 0.2);
        // tranche de la dalle de l'étage du dessus, cassée au milieu du trou
        float fy = vCrat.y - yF;
        if (fy > 2.72 && k > 0.32 + 0.12 * grain) {
          room = mix(vec3(0.42, 0.41, 0.39), vec3(0.2, 0.12, 0.08), step(0.82, fract(s * 3.3)));
        }
        diffuseColor.rgb = room * 0.5;
        // lueur des petits feux dans la pièce (puis plus rien)
        float fire = exp(-cAge * 0.12) * (0.6 + 0.4 * sin(cratNow * 9.0 + q.x * 3.0)) * step(hit, 1.5) * step(0.5, hit);
        cratGlow = room * vec3(1.0, 0.86, 0.66) * 0.3 + vec3(1.0, 0.42, 0.12) * fire * 0.35 * exp(-t * 0.4);
      } else if (win) {
        // vitre soufflée : profondeur noire, éclats de verre accrochés au bord
        float shard = step(0.62, fract(th * 2.6 + hh * 5.0)) * smoothstep(0.78, 1.0, k);
        diffuseColor.rgb = mix(vec3(0.010, 0.010, 0.012), vec3(0.11, 0.12, 0.13), shard);
      } else {
        // briques à nu (22 × 7,5 cm, rangs décalés), plus sombres vers le fond
        vec2 bp = vec2(s / 0.23, vCrat.y / 0.077);
        bp.x += 0.5 * mod(floor(bp.y), 2.0);
        vec2 bf = fract(bp);
        float joint = max(step(bf.x, 0.07), step(bf.y, 0.15));
        float hb = fract(sin(dot(floor(bp), vec2(41.3, 17.7))) * 24634.63);
        vec3 brick = mix(vec3(0.50, 0.21, 0.12), vec3(0.68, 0.33, 0.19), hb);
        vec3 col = mix(brick, vec3(0.36, 0.34, 0.31), joint);
        // les briques s'enfoncent : plus sombres vers le trou, un peu de suie
        col *= mix(0.3, 1.0, smoothstep(hole - 0.17, 0.8, k)) * (1.0 - 0.35 * grain * (1.0 - k));
        // trou au centre : le mur est percé, on voit le noir de la pièce
        if (!heavy) col = mix(vec3(0.012), col, smoothstep(0.2, 0.34, k + 0.05 * sin(7.0 * th + hh * 9.0)));
        // bord de l'enduit arraché : une lèvre plus claire, cassée
        float lip = smoothstep(0.86, 0.97, k) * (0.6 + 0.4 * grain);
        diffuseColor.rgb = mix(col, base * 1.15 + 0.04, lip);
      }
      // braises au fond du trou les premières secondes (lisible la nuit)
      float hot = exp(-cAge * 0.45) * smoothstep(heavy ? 0.9 : 0.42, 0.12, k) * (0.55 + 0.45 * grain);
      cratGlow += vec3(1.0, 0.36, 0.08) * hot * 1.6;
    }
  }
}
`;

const DECL = `\nvarying vec3 vCrat;\nuniform vec4 cratL[${MAX}];\nuniform float cratT[${MAX}];\nuniform float cratH[${MAX}];\nuniform vec2 cratG[${MAX}];\nuniform int cratN;\nuniform float cratNow;\n`;

// à chaîner APRÈS facadeShaderPatch (il lit facadeWinLight)
export function craterPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + DECL + EDGE_GLSL)
    .replace('#include <emissivemap_fragment>', GLSL + '\n#include <emissivemap_fragment>')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\ntotalEmissiveRadiance += cratGlow;');
}

// Face INTÉRIEURE de la façade d'une pièce ouverte (vue de la pièce) :
// percée exactement comme la façade (passage + trou), repère de la place.
export function troucPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + DECL + EDGE_GLSL)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
for (int i = 0; i < ${MAX}; i++) {
  if (i >= cratN) break;
  if (cratH[i] < 29.5) continue;
  vec4 c = cratL[i];
  bool onX = cratH[i] < 31.5;
  if ((onX ? abs(vCrat.x - c.x) : abs(vCrat.z - c.z)) > 0.6) continue;
  float s = onX ? vCrat.z - c.z : vCrat.x - c.x;
  float dy = vCrat.y - c.y;
  float hh = cratSeed(c.xyz);
  float th = atan(dy, s);
  vec2 g = cratG[i];
  float jag = 0.07 * sin(vCrat.y * 7.0 + hh * 9.0) + 0.05 * sin(vCrat.y * 17.0 + hh * 3.0);
  float top = g.y + 0.1 * sin(s * 5.0 + hh * 7.0) + 0.06 * sin(s * 13.0);
  bool porte = abs(s) < g.x * 0.5 + 0.12 + jag && vCrat.y < top;
  float edge = cratEdge(th, hh) * 1.22;
  if (porte || length(vec2(s, dy)) / c.w < edge * (0.74 + 0.06 * sin(9.0 * th + hh * 5.0))) discard;
}`);
}

// Décor cuit de l'arène (bandeaux, corniches, lucarnes…) : ce qui sort du
// mur dans le trou d'une façade éventrée disparaît (le morceau tombe, voir
// `bandeaux`). Seulement au-dessus de 2,5 m (le trottoir n'est jamais percé)
// et à moins de 1,2 m du plan de la façade.
export function cutPatch(shader) {
  Object.assign(shader.uniforms, CRATERES);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCrat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCrat = transformed;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>' + DECL + EDGE_GLSL)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vCrat.y > 2.5) {
  for (int i = 0; i < ${MAX}; i++) {
    if (i >= cratN) break;
    if (cratH[i] < 9.5) continue;
    vec4 c = cratL[i];
    bool onX = mod(cratH[i], 10.0) < 1.5;
    float perp = onX ? abs(vCrat.x - c.x) : abs(vCrat.z - c.z);
    if (perp > 1.2) continue;
    vec2 dp = vec2(onX ? vCrat.z - c.z : vCrat.x - c.x, vCrat.y - c.y);
    if (length(dp) < c.w * cratEdge(atan(dp.y, dp.x), cratSeed(c.xyz)) * 1.22) discard;
  }
}`);
}

export function createFacadeDegats(ctx, { net, audio }) {
  let mode = null;
  const pending = [];
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
  // ÉCLATS : petits morceaux d'enduit et de brique (UN InstancedMesh recyclé,
  // 6 à 9 s) ; BLOCS : gravats des brèches (shared/arena-breche.js, mêmes
  // chez tous, avec collision : ils font couvert) et tronçons de bandeau /
  // corniche tombés (décor) — un 2e InstancedMesh de cubes unités étirés,
  // jusqu'à la manche suivante ; POUSSIÈRE : UN nuage de points.
  const N = 64, NB = 128, ND = 160, NG = 96; // (blocs 0..NG-1 : gravats, la suite : décor qui tombe)
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  let mesh = null, blocs = null, poussiere = null;
  const mk = () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), sc: new THREE.Vector3(1, 1, 1), vie: 0, pose: false, vol: null });
  const eclats = Array.from({ length: N }, mk);
  const gros = Array.from({ length: NB }, mk);
  const grains = Array.from({ length: ND }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), age: 0, vie: 0, a: 0 }));
  let prochain = 0, prochainB = 0, prochainD = 0, prochainG = 0;
  function maillage() {
    if (mesh || !ctx.arenaGroup) return mesh;
    mesh = new THREE.InstancedMesh(unit, mat, N);
    mesh.name = 'eclats-facades';
    blocs = new THREE.InstancedMesh(unit, mat, NB);
    blocs.name = 'blocs-facades';
    for (const im of [mesh, blocs]) {
      im.frustumCulled = false;
      im.castShadow = false;
      for (let i = 0; i < im.count; i++) { im.setMatrixAt(i, _m.makeTranslation(0, -50, 0)); im.setColorAt(i, _c.set(0xcabca4)); }
      ctx.arenaGroup.add(im);
    }
    // poussière : points doux, alpha par sommet (couleur à 4 composantes)
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.5, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(cv);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3).fill(-50), 3));
    pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ND * 4), 4));
    poussiere = new THREE.Points(pg, new THREE.PointsMaterial({
      size: 2.0, map: tex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
    }));
    poussiere.name = 'poussiere-facades';
    poussiere.frustumCulled = false;
    poussiere.renderOrder = 3;
    ctx.arenaGroup.add(poussiere);
    return mesh;
  }

  // ---------- cratères (uniformes partagés) ----------
  // les pièces ouvertes gardent leur cratère (sinon le mur se refermerait
  // à l'écran alors qu'on y passe) ; les autres tournent en anneau
  const garde = new Uint8Array(MAX);
  function slot(room) {
    const U = CRATERES;
    if (U.cratN.value < MAX) return U.cratN.value++;
    let best = -1;
    for (let i = 0; i < MAX; i++) if (!garde[i] && (best < 0 || U.cratT.value[i] < U.cratT.value[best])) best = i;
    if (best < 0) best = 0;
    garde[best] = room ? 1 : 0;
    return best;
  }
  function cratere(c, R, ax, heavy, room) {
    const i = slot(room);
    garde[i] = room ? 1 : 0;
    CRATERES.cratL.value[i].set(c.x, c.y, c.z, R);
    CRATERES.cratT.value[i] = performance.now() / 1000;
    CRATERES.cratH.value[i] = ax + (room ? 30 : heavy ? 10 : 0);
    if (room) CRATERES.cratG.value[i].set(room.w, room.haut);
    return i;
  }

  // ---------- brèches : gravats (collision), pièces, murs découpés ----------
  const breches = []; // { b, local, cols: [] }
  let pieces = null; // groupe des pièces bâties derrière les trous
  let facadeCols = null; // colliders des îlots en place (originaux ou découpés)
  let boites = []; // gravats + murs découpés (repère de la place)
  const colOf = (o) => ({ minX: o.x0 + OX, maxX: o.x1 + OX, minY: o.y0, maxY: o.y1, minZ: o.z0, maxZ: o.z1, gravats: true });

  function majBoites() {
    const srv = breches.filter((e) => !e.local);
    const ouvertes = srv.filter((e) => e.b.piece && ouverture(e.b)).map((e) => e.b);
    const g = srv.flatMap((e) => gravats(e.b, e.b.seed));
    boites = ouvertes.length ? g.concat(facadeBoites(ouvertes)) : g;
    ctx.debrisBoxes = boites.length ? boites : null; // (grenades, nades.js — comme le serveur)
    // îlots : les colliders d'origine, ou découpés autour des pièces
    const orig = ctx.arenaFacadeCols ?? [];
    for (const b of facadeCols ?? orig) ctx.colliders.remove?.(b);
    facadeCols = ouvertes.length ? facadeBoites(ouvertes).map(colOf) : orig;
    for (const b of facadeCols) ctx.colliders.push(b);
  }
  // balles : test exact (la marche de rayon par 1,5 m sauterait un bloc)
  ctx.rayDebris = (o, d, max) => {
    if (!boites.length || !ctx.inHiFi) return Infinity;
    const ox = o.x - OX;
    let best = Infinity;
    for (const b of boites) {
      let t0 = 0, t1 = max, ok = true;
      for (const [p0, dd, lo, hi] of [[ox, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
        if (Math.abs(dd) < 1e-9) { if (p0 < lo || p0 > hi) { ok = false; break; } continue; }
        let a = (lo - p0) / dd, c = (hi - p0) / dd;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < best) best = t0;
    }
    return best;
  };

  // matériaux des pièces (parquet, papier peint, plafond) : textures maison
  let matsPiece = null;
  function materiaux() {
    if (matsPiece) return matsPiece;
    const tex = (w, h, draw, rep) => {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      draw(cv.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(...rep);
      return t;
    };
    const rnd = alea(4242);
    const parquet = tex(256, 256, (g, w, h) => {
      for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -40 : 0; x < w; x += 80) {
        const k = 0.75 + rnd() * 0.35;
        g.fillStyle = `rgb(${110 * k | 0},${72 * k | 0},${42 * k | 0})`;
        g.fillRect(x, y, 79, 15);
      }
      g.fillStyle = 'rgba(90,85,78,0.55)'; // plâtre tombé
      for (let i = 0; i < 260; i++) g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 5, 1 + rnd() * 4);
    }, [2.4, 2]);
    const papier = tex(128, 256, (g, w, h) => {
      g.fillStyle = '#6a5c4a'; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) { g.fillStyle = '#5d503f'; g.fillRect(x, 0, 14, h); }
      g.fillStyle = '#7a6b57';
      for (let y = 8; y < h; y += 32) for (let x = 22; x < w; x += 32) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
      g.fillStyle = '#3c342b'; g.fillRect(0, h - 22, w, 22); // plinthe
      g.fillStyle = 'rgba(20,16,12,0.18)'; // suie
      for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.6, 4 + rnd() * 14, 0, 7); g.fill(); }
    }, [4, 1]);
    const plafond = tex(64, 64, (g, w, h) => {
      g.fillStyle = '#8c877f'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(40,36,32,0.22)';
      for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 4, 0, 7); g.fill(); }
    }, [3, 3]);
    const m = (map, k) => new THREE.MeshLambertMaterial({ map, side: THREE.BackSide, emissive: 0xffd9a8, emissiveMap: map, emissiveIntensity: k });
    matsPiece = { sol: m(parquet, 0.22), mur: m(papier, 0.2), plafond: m(plafond, 0.16) };
    return matsPiece;
  }
  // la pièce derrière le trou : boîte vue de l'intérieur, sans face avant
  function piece(b) {
    const o = ouverture(b);
    if (!o || !ctx.arenaGroup) return;
    pieces ??= Object.assign(new THREE.Group(), { name: 'pieces-breches' });
    if (!pieces.parent) ctx.arenaGroup.add(pieces);
    const M = materiaux();
    const W = PIECE.demi * 2, D = PIECE.fond, H = PIECE.plafond;
    const g = new THREE.BoxGeometry(W, H, D);
    // faces : +x −x +y −y +z −z ; la face +z sera tournée vers la place
    const grp = new THREE.Group();
    // murs (3 faces fusionnées), plafond, sol : 3 appels
    const faceGeo = (f) => {
      const gg = g.clone();
      const grpF = g.groups[f];
      gg.setIndex(Array.from(g.index.array.slice(grpF.start, grpF.start + grpF.count)));
      gg.clearGroups();
      return gg.toNonIndexed();
    };
    for (const [geo, mt] of [[mergeGeometries([0, 1, 5].map(faceGeo)), M.mur], [faceGeo(2), M.plafond], [faceGeo(3), M.sol]]) {
      const me = new THREE.Mesh(geo, mt);
      me.receiveShadow = true;
      grp.add(me);
    }
    // gravats, une chaise renversée et l'ampoule au bout de son fil : UN
    // maillage en couleurs de sommets
    const rnd = alea(b.seed ^ 77);
    const bouts = [];
    const piece0 = (geo, col, x, y, z, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const gq = geo.clone().toNonIndexed();
      gq.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(sx, sy, sz)));
      const n = gq.attributes.position.count, c = new THREE.Color(col), arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
      gq.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      for (const k of Object.keys(gq.attributes)) if (!['position', 'normal', 'color'].includes(k)) gq.deleteAttribute(k);
      bouts.push(gq);
    };
    for (let i = 0; i < 6; i++) {
      const s = 0.15 + rnd() * 0.35;
      piece0(unit, 0x8a8174, (rnd() - 0.5) * (W - 0.8), -H / 2 + s * 0.3, -D / 2 + 0.5 + rnd() * (D - 1), rnd() * 3, 0, s, s * 0.6, s * 0.9);
    }
    piece0(unit, 0x4a2f1c, PIECE.demi - 0.9, -H / 2 + 0.25, -D / 2 + 0.9, 0, 1.2, 0.45, 0.05, 0.45);
    piece0(unit, 0x111111, 0.3, H / 2 - 0.22, 0, 0, 0, 0.012, 0.4, 0.012);
    const decor = new THREE.Mesh(mergeGeometries(bouts), M.deco ??= new THREE.MeshLambertMaterial({ vertexColors: true }));
    grp.add(decor);
    const amp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M.amp ??= new THREE.MeshBasicMaterial({ color: 0xffd28a }));
    amp.position.set(0.3, H / 2 - 0.45, 0);
    grp.add(amp);
    // la façade vue de l'intérieur (percée comme dehors : troucPatch),
    // posée directement dans le repère de la place
    {
      const R1 = repere(b), ep = PIECE.mur;
      const [x0, z0] = R1.pos(o.s - PIECE.demi, -ep), [x1, z1] = R1.pos(o.s + PIECE.demi, -ep);
      const fg = new THREE.BufferGeometry();
      const p = [x0, 0.02, z0, x1, 0.02, z1, x1, H, z1, x0, 0.02, z0, x1, H, z1, x0, H, z0];
      const uv = [0, 0, W / 1.2, 0, W / 1.2, 1, 0, 0, W / 1.2, 1, 0, 1];
      fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      fg.computeVertexNormals();
      M.face ??= (() => {
        const m = new THREE.MeshLambertMaterial({ map: M.mur.map.clone(), side: THREE.DoubleSide, emissive: 0xffd9a8, emissiveIntensity: 0.2 });
        m.map.repeat.set(1, 1); m.map.needsUpdate = true;
        m.emissiveMap = m.map;
        m.onBeforeCompile = troucPatch;
        m.customProgramCacheKey = () => 'trou-piece';
        return m;
      })();
      const face = new THREE.Mesh(fg, M.face);
      face.name = 'piece-facade';
      pieces.add(face);
    }
    // place : centre de la pièce, face avant (+z) vers la place
    const R0 = repere(b);
    const [cx, cz] = R0.pos(o.s, -D / 2);
    grp.position.set(cx, H / 2 + 0.02, cz);
    grp.rotation.y = Math.atan2(R0.nx, R0.nz);
    pieces.add(grp);
  }

  // une brèche (du serveur : `brk` / `brkAll` ; locale : ma roquette hors
  // démolition, sans collision ni pièce). anim = elle vient d'exploser.
  function appliquer(b, { anim = true, local = false } = {}) {
    if (!maillage()) return;
    const c = new THREE.Vector3(...b.c);
    const ouv = !local && b.piece ? ouverture(b) : null;
    cratere(c, b.R, b.ax, true, ouv);
    const onX = b.ax === 1;
    const nx = onX ? -Math.sign(c.x) : 0, nz = onX ? 0 : -Math.sign(c.z);
    // la façade (teinte de la pierre, hauteur)
    const run = (ctx.arenaRuns ?? []).find((rn) => onX
      ? Math.abs(rn.nx) > 0.5 && Math.abs(rn.ax - c.x) < 0.5 && c.z >= Math.min(rn.az, rn.bz) - 0.5 && c.z <= Math.max(rn.az, rn.bz) + 0.5
      : Math.abs(rn.nz) > 0.5 && Math.abs(rn.az - c.z) < 0.5 && c.x >= Math.min(rn.ax, rn.bx) - 0.5 && c.x <= Math.max(rn.ax, rn.bx) + 0.5);
    const stone = run?.stone ?? 0xc9b9a0;
    const COL = [stone, 0x86432a, 0xb5aa96];
    // GRAVATS (les mêmes chez tous) : partent du trou, retombent à leur place
    const entry = { b, local };
    breches.push(entry);
    for (const o of gravats(b, b.seed)) {
      if (prochainG >= NG) break; // (plafond : 10 brèches × 8 blocs au plus)
      const gi = prochainG++;
      const e = gros[gi];
      const fin = new THREE.Vector3((o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, (o.z0 + o.z1) / 2);
      e.sc.set(o.x1 - o.x0, o.y1 - o.y0, o.z1 - o.z0);
      e.r.set(0, 0, 0);
      blocs.setColorAt(gi, _c.set(COL[o.col]).multiplyScalar(0.85 + ((o.x0 * 7.3 + o.z0 * 3.1) % 1 + 1) % 1 * 0.2));
      blocs.instanceColor.needsUpdate = true;
      if (anim) {
        const dep = new THREE.Vector3(c.x + nx * 0.25 + (onX ? 0 : (fin.x - c.x) * 0.3), c.y + (Math.random() - 0.4) * b.R * 0.6, c.z + nz * 0.25 + (onX ? (fin.z - c.z) * 0.3 : 0));
        e.vol = { dep, fin, t: 0, T: 0.45 + Math.sqrt(Math.max(0.1, dep.y - fin.y + 0.6)) * 0.28, w: new THREE.Vector3(Math.random() * 9 - 4.5, Math.random() * 3 - 1.5, Math.random() * 9 - 4.5) };
        e.p.copy(dep); e.pose = false;
      } else {
        e.vol = null; e.p.copy(fin); e.pose = true;
        blocs.setMatrixAt(gi, _m.compose(fin, _q.identity(), e.sc));
        blocs.instanceMatrix.needsUpdate = true;
      }
      e.vie = 1;
    }
    if (!local) {
      if (ouv) piece(b);
      majBoites();
    }
    if (!anim) return;
    // éclats, poussière, bandeaux et corniches qui tombent, néon qui saute
    const R = b.R;
    const n = Math.round(8 + R * 9);
    for (let j = 0; j < n; j++) {
      const e = eclats[prochain++ % N];
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.6;
      e.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.1, c.y + Math.sin(a) * r, c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.1);
      const f = 2 + Math.random() * 4.5;
      e.v.set(nx * f + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 3, nz * f + (Math.random() - 0.5) * 2.4);
      e.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      const sz = 0.06 + Math.random() * Math.random() * 0.22;
      e.sc.set(sz, sz * 0.55, sz * 0.8);
      e.vie = 6 + Math.random() * 3;
      mesh.setColorAt((prochain - 1) % N, _c.set(Math.random() < 0.55 ? 0xcabca4 : 0x7e3a24).multiplyScalar(0.8 + Math.random() * 0.3));
    }
    mesh.instanceColor.needsUpdate = true;
    nuage(c, nx, nz, R, 30);
    if (run) {
      const h = run.h, rc = R * CUT * 1.22;
      const bands = [[FLOOR_M + 0.02, 0.2, 0.3], [h - FLOOR_M, 0.16, 0.28], [h - 0.3, 0.2, 0.4], [h + 0.05, 0.42, 0.75]];
      for (const [y, hh, out] of bands) {
        const dy = y - c.y;
        if (Math.abs(dy) >= rc * 0.92) continue;
        const L = 2 * Math.sqrt(rc * rc - dy * dy);
        const parts = L > 1.6 ? 2 : 1;
        for (let j = 0; j < parts; j++) {
          const o = (j - (parts - 1) / 2) * L / parts;
          const q = new THREE.Vector3(c.x + nx * out / 2 + (onX ? 0 : o), y, c.z + nz * out / 2 + (onX ? o : 0));
          const f = rnd(0.6, 2.2);
          bloc(q, L / parts * 0.96, hh, out, !onX, new THREE.Vector3(nx * f, rnd(0, 1.2), nz * f), stone, 2.5);
        }
      }
    }
    ctx.neonBreakNear?.(new THREE.Vector3(c.x + OX, c.y, c.z), R * 1.1);
    const cam = ctx.camera?.position;
    const dist = cam ? Math.hypot(cam.x - (c.x + OX), cam.y - c.y, cam.z - c.z) : 0;
    if (dist < 90) audio?.rubble?.(0.8, dist);
  }

  function effacer() {
    CRATERES.cratN.value = 0;
    garde.fill(0);
    prochainG = 0;
    for (const e of eclats) { e.vie = 0; e.p.set(0, -50, 0); }
    for (const e of gros) { e.vie = 0; e.pose = false; e.vol = null; e.p.set(0, -50, 0); }
    for (const d of grains) d.vie = 0;
    if (mesh) {
      for (let i = 0; i < N; i++) mesh.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
      for (let i = 0; i < NB; i++) blocs.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
      mesh.instanceMatrix.needsUpdate = blocs.instanceMatrix.needsUpdate = true;
    }
    // brèches : murs d'origine, plus de gravats ni de pièces
    breches.length = 0;
    if (pieces) {
      for (const g of [...pieces.children]) { g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); pieces.remove(g); }
    }
    if (facadeCols) {
      for (const b of facadeCols) ctx.colliders.remove?.(b);
      for (const b of ctx.arenaFacadeCols ?? []) ctx.colliders.push(b);
      facadeCols = null;
    }
    boites = [];
    ctx.debrisBoxes = null;
  }

  const rnd = (a, b) => a + Math.random() * (b - a);
  // un morceau de décor qui tombe (taille sx × sy × sz dans le repère du
  // mur : x le long, z hors du mur), sans collision
  function bloc(p, sx, sy, sz, alongX, v, col, spin = 4) {
    const bi = NG + (prochainB++ % (NB - NG));
    const e = gros[bi];
    e.p.copy(p); e.v.copy(v); e.vol = null;
    e.sc.set(alongX ? sx : sz, sy, alongX ? sz : sx);
    e.r.set(0, 0, 0);
    e.w.set(rnd(-spin, spin), rnd(-spin, spin) * 0.3, rnd(-spin, spin));
    e.vie = 1; e.pose = false;
    blocs.setColorAt(bi, _c.set(col).multiplyScalar(rnd(0.82, 1.05)));
    blocs.instanceColor.needsUpdate = true;
  }
  function nuage(c, nx, nz, R, n) {
    for (let j = 0; j < n; j++) {
      const d = grains[prochainD++ % ND];
      const a = Math.random() * Math.PI * 2, r = Math.random() * R * 0.7;
      d.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.4, Math.max(0.3, c.y + Math.sin(a) * r), c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.4);
      const f = rnd(0.4, 2.6);
      d.v.set(nx * f + rnd(-0.6, 0.6), rnd(-0.3, 0.9), nz * f + rnd(-0.6, 0.6));
      d.age = 0; d.vie = rnd(3.5, 6.5); d.a = rnd(0.25, 0.45);
    }
  }

  // PETITE explosion (grenade, semtex, kamikaze) : cratère + éclats, rien
  // de durable. Les grosses passent par le serveur (`brk`).
  function impact(p, k) {
    const K = KIND[k];
    if (!K || !ctx.inHiFi) return;
    const b = brecheDe(p.x, p.y, p.z, k);
    if (!b) return;
    if (b.heavy) { b.seed = (Math.random() * 0x7fffffff) | 0; appliquer(b, { local: true }); return; }
    if (!maillage()) return;
    const c = new THREE.Vector3(...b.c);
    const onX = b.ax === 1;
    cratere(c, b.R, b.ax, false, null);
    const nx = onX ? -Math.sign(c.x) : 0, nz = onX ? 0 : -Math.sign(c.z);
    const n = Math.round(8 + b.R * 6);
    for (let j = 0; j < n; j++) {
      const e = eclats[prochain++ % N];
      const a = Math.random() * Math.PI * 2, r = Math.random() * b.R * 0.6;
      e.p.set(c.x + (nz ? Math.cos(a) * r : 0) + nx * 0.1, c.y + Math.sin(a) * r, c.z + (nx ? Math.cos(a) * r : 0) + nz * 0.1);
      const f = 2 + Math.random() * 4.5;
      e.v.set(nx * f + (Math.random() - 0.5) * 2.4, 1 + Math.random() * 3, nz * f + (Math.random() - 0.5) * 2.4);
      e.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      const sz = 0.06 + Math.random() * Math.random() * 0.22;
      e.sc.set(sz, sz * 0.55, sz * 0.8);
      e.vie = 6 + Math.random() * 3;
      mesh.setColorAt((prochain - 1) % N, _c.set(Math.random() < 0.55 ? 0xcabca4 : 0x7e3a24).multiplyScalar(0.8 + Math.random() * 0.3));
    }
    mesh.instanceColor.needsUpdate = true;
    nuage(c, nx, nz, b.R, 8);
  }

  // ---------- réseau ----------
  net.on('arena', (m) => { mode = m.mode; });
  net.on('brk', (m) => { if (m.b && ctx.inHiFi) appliquer(m.b); });
  let differe = null; // (reçu avant d'être entré dans l'arène)
  net.on('brkAll', (m) => {
    effacer();
    differe = null;
    if (ctx.inHiFi) for (const b of m.l ?? []) appliquer(b, { anim: false });
    else if (m.l?.length) differe = m.l;
  });
  net.on('boom', (m) => {
    if (!m.p || !KIND[m.k] || KIND[m.k][2]) return; // (les grosses : `brk` du serveur)
    pending.push({ at: performance.now(), p: new THREE.Vector3(m.p[0] - OX, m.p[1], m.p[2]), k: m.k });
  });
  // ma roquette hors démolition : le serveur ne la connaît pas → brèche
  // locale (décor seulement : ni collision ni pièce)
  const avant = ctx.onRocketFired;
  ctx.onRocketFired = (a, b) => {
    avant?.(a, b);
    if (mode === 'demolition') return;
    const A = new THREE.Vector3(a[0] - OX, a[1], a[2]), B = new THREE.Vector3(b[0] - OX, b[1], b[2]);
    pending.push({ at: performance.now() + (A.distanceTo(B) / 55) * 1000, p: B, k: 'r' });
  };

  ctx.updatables.push((dt) => {
    if (!ctx.inHiFi) { if (CRATERES.cratN.value || breches.length) effacer(); return; }
    if (differe && ctx.arenaGroup) { const l = differe; differe = null; for (const b of l) appliquer(b, { anim: false }); }
    const now = performance.now();
    CRATERES.cratNow.value = now / 1000;
    for (let i = pending.length - 1; i >= 0; i--) {
      if (now < pending[i].at) continue;
      const e = pending.splice(i, 1)[0];
      impact(e.p, e.k);
    }
    if (!mesh) return;
    let bouge = false;
    for (let i = 0; i < N; i++) {
      const e = eclats[i];
      if (e.vie <= 0) continue;
      e.vie -= dt;
      bouge = true;
      const g0 = 0.05 + e.sc.y * 0.5;
      if (e.p.y > g0 || e.v.y > 0) {
        e.v.y -= 9.8 * dt;
        e.p.addScaledVector(e.v, dt);
        e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt;
        if (e.p.y < g0) { // rebond mou sur la dalle
          e.p.y = g0;
          e.v.set(e.v.x * 0.35, -e.v.y * 0.25, e.v.z * 0.35);
          e.w.multiplyScalar(0.4);
          if (Math.abs(e.v.y) < 0.4) e.v.y = 0;
        }
      }
      const fin = e.vie <= 0 ? 0 : Math.min(1, e.vie / 0.6);
      if (fin) mesh.setMatrixAt(i, _m.compose(e.p, _q.setFromEuler(e.r), _s.copy(e.sc).multiplyScalar(fin)));
      else mesh.setMatrixAt(i, _m.makeTranslation(0, -50, 0));
    }
    if (bouge) mesh.instanceMatrix.needsUpdate = true;
    // gros blocs : les gravats volent du trou à LEUR place (fixée), les
    // morceaux de décor tombent, rebondissent, se couchent à plat
    let bougeB = false;
    for (let i = 0; i < NB; i++) {
      const e = gros[i];
      if (!e.vie || e.pose) continue;
      bougeB = true;
      if (e.vol) {
        const v = e.vol;
        v.t += dt;
        const k = Math.min(1, v.t / v.T);
        e.p.lerpVectors(v.dep, v.fin, k);
        e.p.y = v.dep.y + (v.fin.y - v.dep.y) * k * k + Math.sin(Math.PI * k) * 0.5;
        const sp = (1 - k) * v.T;
        e.r.set(v.w.x * sp, v.w.y * sp, v.w.z * sp);
        if (k >= 1) { e.r.set(0, 0, 0); e.p.copy(v.fin); e.pose = true; e.vol = null; }
        blocs.setMatrixAt(i, _m.compose(e.p, _q.setFromEuler(e.r), e.sc));
        continue;
      }
      e.v.y -= 9.8 * dt;
      e.p.addScaledVector(e.v, dt);
      e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt;
      // jamais dans le mur : côté place du plan de la façade
      if (Math.abs(e.p.x) > FX - 0.3 && Math.abs(e.p.z) < FZ) e.p.x = Math.sign(e.p.x) * (FX - 0.3);
      if (Math.abs(e.p.z) > FZ - 0.3 && Math.abs(e.p.x) < FX) e.p.z = Math.sign(e.p.z) * (FZ - 0.3);
      const half = Math.min(e.sc.x, e.sc.y, e.sc.z) * 0.5;
      if (e.p.y < 0.05 + half && e.v.y < 0) {
        if (e.v.y < -3) { // rebond
          e.p.y = 0.05 + half;
          e.v.set(e.v.x * 0.45, -e.v.y * 0.22, e.v.z * 0.45);
          e.w.multiplyScalar(0.5);
        } else { // couché à plat, un peu de travers
          e.r.x = Math.round(e.r.x / Math.PI) * Math.PI + rnd(-0.09, 0.09);
          e.r.z = Math.round(e.r.z / Math.PI) * Math.PI + rnd(-0.09, 0.09);
          e.p.y = 0.05 + e.sc.y * 0.42;
          e.pose = true;
        }
      }
      blocs.setMatrixAt(i, _m.compose(e.p, _q.setFromEuler(e.r), e.sc));
    }
    if (bougeB) blocs.instanceMatrix.needsUpdate = true;
    // poussière : s'étale, retombe lentement, s'efface
    let bougeD = false;
    const pos = poussiere.geometry.attributes.position, col = poussiere.geometry.attributes.color;
    for (let i = 0; i < ND; i++) {
      const d = grains[i];
      if (d.vie <= 0) { if (col.getW(i) > 0) { col.setW(i, 0); bougeD = true; } continue; }
      d.age += dt;
      bougeD = true;
      if (d.age >= d.vie) { d.vie = 0; col.setW(i, 0); continue; }
      d.v.multiplyScalar(Math.exp(-dt * 0.9));
      d.v.y -= 0.12 * dt;
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.4) d.p.y = 0.4;
      pos.setXYZ(i, d.p.x, d.p.y, d.p.z);
      const t = d.age / d.vie;
      col.setXYZW(i, 0.2, 0.19, 0.17, d.a * Math.min(1, d.age * 6) * (1 - t) * (1 - t));
    }
    if (bougeD) { pos.needsUpdate = true; col.needsUpdate = true; }
  });

  return {
    impact, effacer, appliquer,
    get n() { return CRATERES.cratN.value; },
    get blocs() { return gros.filter((e) => e.vie).length; },
    get breches() { return breches.map((e) => e.b); },
    get boites() { return boites; },
  };
}
