// LES MONTS D'OR (`?ville=montsdor`, 24/12/2026, demande de Polo : « je vois la course de côte, le stand
// de tir et la base ») — monde à part bâti sur la vraie carte (tools/fetch-ville.mjs montsdor) : relief
// IGN à 10 m, routes terrassées (orRelief.js), villages de pierre dorée (orBati.js), bois (orArbres.js),
// Lyon au loin, réduit à ~12 000 volumes à leur vraie place, et les Alpes de l'horizon de Lyon.
// Chamonix a son propre moteur (montagne.js : neige, glaciers, chalets) ; on n'en reprend que la lecture
// du relief et la lumière des versants. Base militaire réelle ABSENTE des données (fetch-ville.mjs) :
// celle du jeu sera inventée. Carrière de Couzon et son grand bloc, relevés au laser : couzon.js.
import { voilerAir } from '../render/air.js';
import * as THREE from 'three';
import { DECALAGE } from '../../../shared/airs.js';
import { decodeGrid, sampler } from './montagne.js';
import { createLumiereG, LUM_PARS, LUM_LIGHTS } from './montLumiere.js';
import { decGLSL, derouler } from './decale.js';
import { creerReliefG, LARGEUR } from './orRelief.js';
import { buildBati, materiauBati } from './orBati.js';
import { buildArbres } from './orArbres.js';
import { animauxOr } from './animaux/regions.js';
import { buildHorizon, loadHorizon } from './horizon.js';
import { withMatiere } from '../render/matieres.js';
import { currentSeason } from './seasons.js';
import { preparerCote } from './coteVerdun.js';
import { buildBarolliere, BAROLLIERE } from './barolliere.js';
import { packMapGeo } from '../ui/mapGeo.js';
import { STAND, buildPanneauStand } from './standVerdun.js';
import { decoderCouzon, RECT } from './couzonRelief.js';
import { buildCouzon, BIV } from './couzon.js';
import { createGrimpe } from './grimpe.js';
import { buildBivouac } from './bivouac.js';
import { TERRAINS as FORT_TERRAINS, PERCES as FORT_PERCES, sansArbre as fortSansArbre } from './fort/plan.js';
import { buildFort } from './fort/index.js';

const TILE = 900, LODS = [10, 20, 45, 90], LOD_D = [420, 1700, 4000];
const LIFT = 0.11; // ruban de chaussée au-dessus du sol
// teintes linéaires : pré sombre, pré clair, sous-bois, canopée vue de loin, vigne
const T = {
  hiver: ['0.098, 0.112, 0.046', '0.205, 0.188, 0.098', '0.125, 0.088, 0.053', '0.098, 0.082, 0.064', '0.17, 0.125, 0.08'],
  printemps: ['0.070, 0.150, 0.026', '0.150, 0.235, 0.048', '0.080, 0.085, 0.034', '0.060, 0.105, 0.030', '0.13, 0.15, 0.06'],
  ete: ['0.085, 0.140, 0.030', '0.205, 0.200, 0.075', '0.070, 0.066, 0.030', '0.034, 0.066, 0.022', '0.075, 0.12, 0.03'],
  automne: ['0.095, 0.120, 0.034', '0.200, 0.185, 0.070', '0.170, 0.092, 0.036', '0.165, 0.092, 0.030', '0.26, 0.15, 0.04'],
};

export async function buildMontsDor(ctx, data) {
  // DANS LYON (26/12/2026, orDansLyon.js) : `ctx.monde` = le vrai ctx, `ctx.souffle` = rendre la main entre deux
  // tranches ; ni Lyon au loin, ni Alpes, ni course : la vraie ville est là. Sinon : seul sur sa page.
  const dansLyon = !!ctx.monde, souffle = ctx.souffle ?? null, faire = (it) => derouler(it, souffle);
  const pause = dansLyon ? async (quoi) => { const w = souffle(); if (w) await w; if (quoi) ctx.jalon(quoi); } : ctx.buildPause ?? (async () => {});
  let maisons = null, bois = null, site = null, couzonPret = !dansLyon; const routes = []; // (posés au fil de la construction)
  const scene = ctx.scene, half = data.bound, season = currentSeason();
  ctx.ville = data.ville;
  ctx.worldBound = half;
  const near = decodeGrid(data.relief), far = decodeGrid(data.far), Hf = sampler(far);

  // ---------- course et château d'abord : leurs terrains sont mis à plat dans le relief
  const cote = preparerCote(data);
  let couzon = null; // (fichier absent : la carrière garde le relief de 10 m, sans bloc ni parois)
  try { const r = await fetch('/couzon.bin'); if (r.ok) couzon = decoderCouzon(await r.arrayBuffer()); } catch (e) { console.warn('[Couzon]', e); }
  ctx.souffle?.repartir();
  const R = await faire(creerReliefG(near, Hf, data.roads, { fin: couzon, pads: [BAROLLIERE.terrasse, STAND.terrain, ...FORT_TERRAINS, ...(cote?.pads ?? [])] }));
  const { H } = R;
  ctx.groundAt = H;
  await pause('Le relief des Monts d’Or…', 72);

  await pause('carte');
  // ---------- carte d'occupation : A = bois / friche et vergers / roche ; B = prés / village / vignes
  const LS = 2048, px = LS / (2 * half);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = LS; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, LS, LS); g.globalCompositeOperation = 'lighter'; return [c, g]; };
  const [cA, gA] = mk(), [cB, gB] = mk();
  const LAND = {
    forest: [gA, 'rgb(255,0,0)'], scrub: [gA, 'rgb(110,200,0)'], orchard: [gA, 'rgb(0,255,0)'], rock: [gA, 'rgb(0,0,160)'], quarry: [gA, 'rgb(0,0,120)'],
    meadow: [gB, 'rgb(255,0,0)'], town: [gB, 'rgb(0,255,0)'], cemetery: [gB, 'rgb(0,160,0)'], vineyard: [gB, 'rgb(0,0,255)'],
  };
  for (const { k, p, holes } of data.land ?? []) {
    await pause();
    const L = LAND[k];
    if (!L) continue;
    const g = L[0];
    g.fillStyle = L[1]; g.beginPath();
    for (const r of [p, ...(holes ?? [])]) { for (let i = 0; i < r.length; i += 2) { const a = (r[i] + half) * px, b = (r[i + 1] + half) * px; i ? g.lineTo(a, b) : g.moveTo(a, b); } g.closePath(); }
    g.fill('evenodd');
  }
  { // LA CLAIRIÈRE DU FORT : là où l'on a coupé les arbres (vue sur Lyon, couloir d'envol), de l'herbe
    const i0 = Math.floor((-330 + half) * px), j0 = Math.floor((-330 + half) * px), w = Math.ceil(260 * px), h = Math.ceil(760 * px), a = gA.getImageData(i0, j0, w, h), b = gB.getImageData(i0, j0, w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i0 + i + 0.5) / px - half, z = (j0 + j + 0.5) / px - half; if (!fortSansArbre(x, z, -3)) continue;
      const q = (j * w + i) * 4; a.data[q] = 26; a.data[q + 1] = 60; b.data[q] = 230;
    }
    gA.putImageData(a, i0, j0); gB.putImageData(b, i0, j0);
  }
  const imgA = gA.getImageData(0, 0, LS, LS).data, imgB = gB.getImageData(0, 0, LS, LS).data;
  const landAt = (x, z) => {
    const i = Math.floor((x + half) * px), j = Math.floor((z + half) * px);
    if (i < 0 || j < 0 || i >= LS || j >= LS) return null;
    const k = (j * LS + i) * 4;
    return { bois: imgA[k] / 255, fruit: imgA[k + 1] / 255, roche: imgA[k + 2] / 255, pre: imgB[k] / 255, ville: imgB[k + 1] / 255, vigne: imgB[k + 2] / 255 };
  };
  cA.width = cB.width = 1; // (les images relevées suffisent : 32 Mo de toiles rendus)
  const texOf = (d) => { const t = new THREE.DataTexture(new Uint8Array(d.buffer), LS, LS, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  await pause('lumière');
  const lum = await faire(createLumiereG(ctx, near, half));
  const dir = new THREE.Vector3(0.5, 0.6, 0.42).normalize();
  const soleil = () => { const s = ctx.env?.sunDir; if (s) { dir.copy(s); if (s.y < 0.02) dir.multiplyScalar(-1); } return dir; };
  if (dansLyon) lum.doux = true; else lum.bakeNow(soleil());
  ctx.montagne = {
    H, data, season, snowLine: 1e9, landAt: (x, z) => { const L = landAt(x, z); return L && { forest: L.bois, glacier: 0, rock: L.roche, piste: 0, meadow: L.pre, town: L.ville, water: 0 }; },
    neigeAt: () => 0, lum, relief: R,
  };
  ctx.streetRoads = data.roads.filter((r) => !r.s && !r.t && (r.w ?? 0) >= 4.5);

  // ---------- matériau du sol
  const S = T[season] ?? T.ete, [lyx, lyz] = [(4.8320 - data.origin[1]) * 77548, (data.origin[0] - 45.7578) * 111132];
  const U = { ...lum.U, uA: { value: texOf(imgA) }, uB: { value: texOf(imgB) }, uHalf: { value: half }, uNuitV: { value: 0 },
    uPA: { value: FORT_PERCES.map((p) => new THREE.Vector3(p.x0, p.y0, p.z0)) }, uPB: { value: FORT_PERCES.map((p) => new THREE.Vector3(p.x1, p.y1, p.z1)) } };
  // (dans Lyon : la photo aérienne de couronne.js reprend au loin et le long du bord, d'un seul tenant avec le pays autour)
  const photo = dansLyon && ctx.monde.couronne?.etat === 'pret' ? ctx.monde.couronne : null; if (photo) Object.assign(U, photo.uniformesPhoto());
  const solMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  solMat.userData.noSeason = true;
  solMat.userData.shaderPatchKey = `or-sol-${season}${photo ? '-photo' : ''}`;
  solMat.userData.shaderPatch = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMW; varying vec3 vMN; varying float vMD;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvMW = (modelMatrix * vec4(transformed, 1.0)).xyz${decGLSL()}; vMN = objectNormal; vMD = -mvPosition.z;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMW; varying vec3 vMN; varying float vMD;
        uniform sampler2D uA, uB; uniform float uHalf, uNuitV; uniform vec3 uPA[2], uPB[2];
        float mH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float mN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mH(i), mH(i + vec2(1, 0)), f.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), f.x), f.y); }
        vec2 mLumV; vec4 orK = vec4(0.0); vec3 orEm = vec3(0.0);
        ${LUM_PARS} ${photo ? photo.glslPhoto : ''}`)
      .replace('#include <map_fragment>', `
        for (int k = 0; k < 2; k++) if (all(greaterThan(vMW, uPA[k])) && all(lessThan(vMW, uPB[k]))) discard; // (portail et piste du fort)
        {
          mLumV = mLum(vMW);
          vec2 uv = (vMW.xz + uHalf) / (2.0 * uHalf), w = vMW.xz;
          float dedans = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
          vec4 A = texture2D(uA, uv) * dedans, B = texture2D(uB, uv) * dedans;
          float mPx = max(length(dFdx(w)), length(dFdy(w))), up = clamp(normalize(vMN).y, 0.0, 1.0);
          float g1 = mN(w * 0.013), g2 = mix(mN(w * 0.11), 0.5, smoothstep(5.0, 14.0, mPx)), g3 = mix(mN(w * 0.9), 0.5, smoothstep(0.5, 2.0, mPx));
          // hors de la carte fine : bois sur les pentes, quartiers autour de Lyon
          float loinV = (1.0 - dedans) * smoothstep(11500.0, 6500.0, distance(w, vec2(${lyx.toFixed(1)}, ${lyz.toFixed(1)})) + (g1 - 0.5) * 5000.0);
          float bois = max(A.r, (1.0 - dedans) * (1.0 - loinV) * smoothstep(0.52, 0.60, mN(w * 0.0021) * 0.6 + mN(w * 0.0067) * 0.4 + (1.0 - up) * 1.6));
          bois = smoothstep(0.35, 0.65, bois + (mix(mN(w * 0.21), 0.5, smoothstep(2.0, 6.0, mPx)) - 0.5) * 0.4);
          // parcelles : une teinte par champ
          vec2 pa = mat2(0.94, 0.34, -0.34, 0.94) * w / vec2(118.0, 74.0); pa.x += 0.5 * mod(floor(pa.y), 2.0);
          float champ = mH(floor(pa));
          vec3 pre = mix(vec3(${S[0]}), vec3(${S[1]}), clamp(champ * 0.75 + g2 * 0.45 - 0.08, 0.0, 1.0));
          pre *= 0.86 + 0.28 * g3;
          vec3 col = pre;
          float lointain = smoothstep(260.0, 900.0, vMD);
          // vergers et friches ; vignes en rangs
          col = mix(col, mix(pre, vec3(${S[2]}), 0.55), A.g * (1.0 - A.r) * 0.7);
          float sens = mH(floor(w / 160.0)) > 0.5 ? dot(w, vec2(0.92, 0.39)) : dot(w, vec2(-0.39, 0.92));
          float rang = mix(smoothstep(0.24, 0.10, abs(fract(sens / 1.9) - 0.5)), 0.4, smoothstep(0.35, 0.95, mPx));
          col = mix(col, mix(vec3(0.23, 0.165, 0.10), vec3(${S[4]}), rang), B.b);
          // sous-bois : litière ; au loin la canopée peinte prend le relais des arbres
          vec3 lit = vec3(${S[2]}) * (0.62 + 0.76 * g3) * (0.8 + 0.4 * g2);
          float cime = mix(mN(w * 0.16 + 3.1), 0.5, smoothstep(2.5, 9.0, mPx)), cim2 = mix(mN(w * 0.035 + 9.0), 0.5, smoothstep(14.0, 40.0, mPx));
          vec3 cano = vec3(${S[3]}) * (0.55 + 0.6 * cime + 0.35 * cim2);
          cano = mix(cano, vec3(0.030, 0.050, 0.022), smoothstep(0.66, 0.8, mN(w * 0.05 + 40.0)) * 0.6);
          col = mix(col, mix(lit, cano, lointain), bois);
          // village : pelouses, allées de gravier
          float vil = max(B.g * (1.0 - A.r), loinV);
          col = mix(col, mix(pre * 0.92, vec3(0.30, 0.255, 0.18), smoothstep(0.45, 0.75, mN(w * 0.07 + 21.0)) * 0.55), vil * 0.8);
          if (loinV > 0.01) { // agglomération : îlots, toits et rues, moyennés avec la distance
            vec2 c = w / 34.0; float t = mH(floor(c)), rue = step(0.13, fract(c.x)) * step(0.13, fract(c.y)), k = 1.0 - smoothstep(12.0, 50.0, mPx);
            vec3 toit = t < 0.5 ? vec3(0.30, 0.15, 0.09) : t < 0.72 ? vec3(0.34, 0.33, 0.31) : t < 0.86 ? vec3(0.10, 0.13, 0.05) : vec3(0.42, 0.37, 0.29);
            vec3 moy = vec3(0.235, 0.185, 0.135) * (0.85 + 0.3 * g1);
            col = mix(col, mix(moy, mix(vec3(0.17), toit, rue), k), loinV * smoothstep(0.30, 0.42, mN(w * 0.0031) + loinV * 0.35));
            orEm = vec3(1.0, 0.62, 0.28) * step(0.88, mH(floor(w / 48.0) + 7.0)) * loinV * uNuitV * 0.30;
          }
          // PIERRE DORÉE : parois et talus raides, en bancs
          float roc = clamp(smoothstep(0.80, 0.66, up) + A.b * 1.5 * smoothstep(0.95, 0.78, up), 0.0, 1.0) * (1.0 - vil);
          float banc = mix(mN(vec2(vMW.y * 1.5 + g2 * 1.4, (w.x + w.y) * 0.02)), 0.5, smoothstep(0.3, 1.4, mPx));
          vec3 dor = mix(vec3(0.33, 0.215, 0.095), vec3(0.62, 0.46, 0.255), banc) * (0.72 + 0.5 * g3);
          col = mix(col, mix(dor, col, 0.25 * bois), roc);
          ${photo ? `{ vec2 pl = w - vec2(${DECALAGE.x.toFixed(1)}, ${DECALAGE.z.toFixed(1)}), bo = vec2(uHalf) - abs(w);
            float kp = max(smoothstep(500.0, 1700.0, vMD) * 0.9, smoothstep(420.0, 60.0, min(bo.x, bo.y))) * smoothstep(uCDemi.x - 100.0, uCDemi.x - 1300.0, max(abs(pl.x), abs(pl.y)));
            if (kp > 0.004) { col = mix(col, cPhotoPres(pl) * mix(1.0, 0.34, uCNuit), kp); roc *= 1.0 - kp; bois *= 1.0 - kp; } }` : ''}
          orK = vec4(max(0.0, 1.0 - bois) * (1.0 - roc) * (1.0 - B.b), bois * (1.0 - lointain) * (1.0 - roc), roc, 0.0);
          diffuseColor.rgb = col;
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += orEm;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LUM_LIGHTS}`);
  };
  solMat.onBeforeCompile = solMat.userData.shaderPatch;
  solMat.customProgramCacheKey = () => solMat.userData.shaderPatchKey;
  withMatiere(solMat, 'sol', { size: 3.5, bump: 0.5, chroma: 0.25, far: 70, layers: [{ name: 'herbe', w: 'orK.x', size: 2.6, bump: 0.7, chroma: season === 'hiver' ? 0.12 : 0.35 }, { name: 'sousbois', w: 'orK.y', size: 3, bump: 0.8, chroma: 0.4 }] });
  voilerAir(solMat); // (ses carreaux entrent plus tard dans leur groupe : la file d'orDansLyon.js ne les voit pas)

  await pause('sol');
  // ---------- terrain : carreaux de 900 m à quatre finesses ; de près, les cases touchées par une
  // route ou une terrasse sont redécoupées en 4 × 4 (2,5 m) : talus et accotements nets
  const NT = Math.ceil((2 * half) / TILE), T0 = -NT * TILE / 2;
  const terrain = new THREE.Group(); terrain.name = 'or-terrain'; scene.add(terrain);
  const carreau = function* (ti, tj, pas) {
    const x0 = T0 + ti * TILE, z0 = T0 + tj * TILE, m = Math.round(TILE / pas);
    const pos = [], nor = [], idx = [], W = m + 3, h = new Float32Array(W * W);
    for (let j = 0; j < W; j++) { if (!(j & 3)) yield; for (let i = 0; i < W; i++) h[j * W + i] = H(x0 + (i - 1) * pas, z0 + (j - 1) * pas); }
    const pt = (x, y, z, nx, ny, nz) => { const l = Math.hypot(nx, ny, nz); pos.push(x, y, z); nor.push(nx / l, ny / l, nz / l); return pos.length / 3 - 1; };
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { const k = (j + 1) * W + i + 1; pt(x0 + i * pas, h[k], z0 + j * pas, h[k - 1] - h[k + 1], 2 * pas, h[k - W] - h[k + W]); }
    const q = 4, s = pas / q;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      if (!i && !(j & 1)) yield;
      const a = j * (m + 1) + i, b = a + 1, d = a + m + 1, c = d + 1, x = x0 + i * pas, z = z0 + j * pas;
      if (couzon && couzonPret && x >= RECT.x0 && x < RECT.x1 && z >= RECT.z0 && z < RECT.z1) continue; // (sol au mètre près : couzon.js)
      let fin = false;
      if (pas === LODS[0] && (R.touche(x + 5, z + 5) || R.touche(x, z) || R.touche(x + pas - 0.01, z + pas - 0.01))) {
        const k = (j + 1) * W + i + 1, e = [h[k], h[k + 1], h[k + W], h[k + W + 1]];
        for (let v = 0; v <= q && !fin; v++) for (let u = 0; u <= q; u++) {
          const fu = u / q, fv = v / q, y = fu >= fv ? e[0] + (e[1] - e[0]) * fu + (e[3] - e[1]) * fv : e[0] + (e[3] - e[2]) * fu + (e[2] - e[0]) * fv;
          if (Math.abs(H(x + u * s, z + v * s) - y) > 0.07) { fin = true; break; }
        }
      }
      if (!fin) { idx.push(a, c, b, a, d, c); continue; }
      const o = pos.length / 3;
      for (let v = 0; v <= q; v++) for (let u = 0; u <= q; u++) { const X = x + u * s, Z = z + v * s; pt(X, H(X, Z), Z, H(X - 1.5, Z) - H(X + 1.5, Z), 3, H(X, Z - 1.5) - H(X, Z + 1.5)); }
      for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) { const A = o + v * (q + 1) + u, D = A + q + 1; idx.push(A, D + 1, A + 1, A, D, D + 1); }
    }
    // jupes contre les fentes entre deux finesses
    const bords = [[], [], [], []];
    for (let i = 0; i <= m; i++) { bords[0].push(i); bords[1].push(m * (m + 1) + i); bords[2].push(i * (m + 1)); bords[3].push(i * (m + 1) + m); }
    for (const e of bords) {
      const o = pos.length / 3;
      for (const v of e) { pos.push(pos[v * 3], pos[v * 3 + 1] - 6 - pas * 0.3, pos[v * 3 + 2]); nor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]); }
      for (let k = 0; k < m; k++) idx.push(e[k], o + k, e[k + 1], e[k + 1], o + k, o + k + 1, e[k], e[k + 1], o + k, e[k + 1], o + k + 1, o + k);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(nor, (v) => Math.round(v * 32767)), 3, true));
    g.setIndex(pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
    g.computeBoundingSphere();
    return g;
  };
  const tuiles = [];
  for (let j = 0; j < NT; j++) for (let i = 0; i < NT; i++) tuiles.push({ i, j, x: T0 + (i + 0.5) * TILE, z: T0 + (j + 0.5) * TILE, lod: -1, mesh: null, geos: [] });
  const dTuile = (t, x, z) => Math.hypot(Math.max(0, Math.abs(t.x - x) - TILE / 2), Math.max(0, Math.abs(t.z - z) - TILE / 2));
  const poser = (t, lod) => {
    if (t.lod === lod) return;
    if (!t.geos[lod]) { const it = carreau(t.i, t.j, LODS[lod]); let r; do r = it.next(); while (!r.done); t.geos[lod] = r.value; }
    if (!t.mesh) { t.mesh = new THREE.Mesh(t.geos[lod], solMat); t.mesh.receiveShadow = true; t.mesh.name = 'or-sol'; t.mesh.userData.noTile = t.mesh.userData.noCull = true; terrain.add(t.mesh); } else t.mesh.geometry = t.geos[lod];
    t.lod = lod;
  };
  // au plus un carreau refait par image (le plus proche d'abord), sauf au départ et après une téléportation
  let chantier = null; // dans Lyon : un carreau se refait par tranches de quelques ms
  const choisir = (x, z, chacun) => { // le carreau le plus proche dont la finesse n'est pas la bonne
    let best = null;
    for (const t of tuiles) {
      const d = dTuile(t, x, z), l = d < LOD_D[0] ? 0 : d < LOD_D[1] ? 1 : d < LOD_D[2] ? 2 : 3;
      if (t.lod === l || (t.lod === l - 1 && d < LOD_D[l - 1] + 140)) continue;
      if (chacun) poser(t, l); else { const k = d + (t.lod < 0 ? 0 : 9000); if (!best || k < best.k) best = { t, l, k }; } // (d'abord ce qui manque)
    }
    return best;
  };
  const suivreSol = (x, z, tout) => {
    if (dansLyon) {
      const t0 = performance.now();
      do {
        if (!chantier) { const b = choisir(x, z); if (!b) break; if (b.t.geos[b.l]) { poser(b.t, b.l); continue; } chantier = { ...b, it: carreau(b.t.i, b.t.j, LODS[b.l]) }; }
        const r = chantier.it.next(); if (r.done) { chantier.t.geos[chantier.l] = r.value; poser(chantier.t, chantier.l); chantier = null; }
      } while (performance.now() - t0 < 2.5);
    } else { const b = choisir(x, z, tout); if (b) poser(b.t, b.l); }
    if (!tout) for (const t of tuiles) if (t.geos[0] && t.lod > 1 && dTuile(t, x, z) > 2200) { t.geos[0].dispose(); t.geos[0] = null; }
  };

  // ---------- relief lointain (36 km), troué sous le monde fin
  if (!dansLyon) {
    const G = far, n = G.n, pos = [], nor = [], idx = [], dans = half - G.res;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -G.half + i * G.res, z = -G.half + j * G.res, nx = Hf(x - G.res, z) - Hf(x + G.res, z), nz = Hf(x, z - G.res) - Hf(x, z + G.res), l = Math.hypot(nx, 2 * G.res, nz);
      pos.push(x, Hf(x, z) - (Math.abs(x) < dans && Math.abs(z) < dans ? 60 : 1.5), z); nor.push(nx / l, (2 * G.res) / l, nz / l);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const x = -G.half + (i + 0.5) * G.res, z = -G.half + (j + 0.5) * G.res;
      if (Math.abs(x) < dans - G.res && Math.abs(z) < dans - G.res) continue;
      const a = j * n + i, d = a + n; idx.push(a, d + 1, a + 1, a, d, d + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, solMat); m.name = 'or-horizon'; m.frustumCulled = false; m.userData.noTile = m.userData.noCull = m.userData.noShadow = true; scene.add(m);
  }

  // ---------- chaque image
  const cam = () => ctx.camera?.position ?? { x: 0, y: 0, z: 0 };
  let at = null;
  const suivre = (tout) => {
    const p = cam();
    suivreSol(p.x, p.z, tout);
    bois?.suivre(p, 3, dansLyon);
    site?.suivre(p, tout);
    if (!at || Math.hypot(p.x - at.x, p.z - at.z) > 20) {
      at = { x: p.x, z: p.z };
      maisons?.approcher(p.x, p.z);
      const h = Math.max(0, p.y - H(p.x, p.z)), dM = 3600 + h * 4, dR = 2300 + h * (dansLyon ? 0.6 : 3); // (dans Lyon la photo aérienne les montre déjà)
      if (maisons) for (const m of maisons.meshes) m.visible = Math.hypot(m.userData.c[0] - p.x, m.userData.c[1] - p.z) < dM;
      for (const m of routes) { const B = m.userData.B; m.visible = Math.hypot(B.x - p.x, B.z - p.z) < (B.s ? 900 : dR) + TILE * 0.6; }
    }
  };
  const bati = materiauBati(), lyonU = { uNuitL: { value: 0 } };
  const image = () => {
    const p = cam(), saut = at && Math.hypot(p.x - at.x, p.z - at.z) > 400;
    suivre(saut && !dansLyon);
    const nuit = Math.max(0, (ctx.env?.night ?? 0) - 0.2) * 1.25;
    bati.U.uOrNuit.value = nuit; U.uNuitV.value = nuit; lyonU.uNuitL.value = nuit; if (lyonU.basilique) lyonU.basilique.emissiveIntensity = nuit * 0.5;
    lum.update(soleil());
  };
  if (dansLyon) { ctx.terrainHeight = H; ctx.updatables.push(image); await ctx.solPret(Hf); } // (le sol d'abord : on peut déjà s'y poser)

  // ---------- villages
  await pause('Les villages de pierre dorée…', 78);
  const coeurs = data.places.filter((p) => p[3] === 'village' || p[3] === 'hamlet').map((p) => [p[0], p[1], p[3] === 'village' ? 330 : 170]);
  const mm = await faire(buildBati(ctx, data, { H, landAt, materiau: bati.mat, coeurs, half, sauter: (b) => BAROLLIERE.sauter(b) })); maisons = mm; at = null;

  // ---------- routes et chemins
  await pause('Les routes…', 82);
  const rubans = new Map();
  {
    const ENR = [0.062, 0.062, 0.066], VIEUX = [0.092, 0.090, 0.088], TERRE = [0.24, 0.185, 0.115];
    for (const r of data.roads) {
      if (r.t || r.b) continue;
      if (souffle) { const s = souffle(); if (s) await s; }
      const p = r.p, w = LARGEUR(r) / 2, col = r.s ? TERRE : r.w >= 7 || r.ref ? ENR : r.w <= 3 ? [0.17, 0.15, 0.12] : VIEUX, lift = r.s ? 0.06 : LIFT + (r.ref ? 0.012 : 0);
      const pts = [];
      for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / (r.s ? 7 : 5)));
        if (l < 0.05) continue;
        for (let s = 0; s < n; s++) pts.push([p[i] + (dx * s) / n, p[i + 1] + (dz * s) / n]);
      }
      pts.push([p.at(-2), p.at(-1)]);
      let B = null, o = 0, kB = null;
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let ux = b[0] - a[0], uz = b[1] - a[1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
        const k = Math.floor((x + half) / TILE) * 100 + Math.floor((z + half) / TILE);
        const point = (L) => { for (const e of [-w, w]) { const X = x - uz * e, Z = z + ux * e; L.p.push(X, H(X, Z) + lift, Z); L.c.push(...col); } return L.p.length / 3 - 2; };
        const fin = (L, q) => L.i.push(q - 2, q - 1, q, q - 1, q + 1, q);
        if (B && k !== kB) { const q = point(B); fin(B, q); B = null; } else if (B) { o = point(B); fin(B, o); continue; }
        const K = k * 2 + (r.s ? 1 : 0);
        B = rubans.get(K); if (!B) rubans.set(K, (B = { p: [], c: [], i: [], x: T0 + (Math.floor(k / 100) + 0.5) * TILE, z: T0 + ((k % 100) + 0.5) * TILE, s: !!r.s }));
        kB = k; point(B);
      }
    }
  }
  const rMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const pMat = rMat.clone();
  withMatiere(rMat, 'asphalte', { size: 3, bump: 0.6, far: 60, chroma: 0.3 });
  withMatiere(pMat, 'sol', { size: 3, bump: 0.6, far: 50, chroma: 0.3 });
  for (const B of rubans.values()) {
    await pause();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
    g.setIndex(B.i); g.computeVertexNormals(); g.computeBoundingSphere();
    // (sens du tracé quelconque : la normale regarde toujours le ciel)
    const m = new THREE.Mesh(g, B.s ? pMat : rMat);
    m.name = 'or-routes'; m.receiveShadow = true; m.userData.noTile = m.userData.noCull = m.userData.noShadow = true; m.userData.B = B;
    scene.add(m); routes.push(m);
  }
  // la chaussée est le sol : 11 cm au-dessus du relief terrassé
  const base = (x, z) => { const y = H(x, z); if (Math.abs(x) > half || Math.abs(z) > half) return y; const d = R.bordRoute(x, z); return d < 0 ? y + LIFT * Math.min(1, -d / 0.4) : y; };
  ctx.terrainHeight = base;

  await pause('murets');
  // ---------- murs de pierre sèche et haies (relevés un à un dans OpenStreetMap)
  {
    const M = { p: [], n: [], c: [], i: [] }, box = (ax, az, bx, bz, e, ha, col) => {
      const l = Math.hypot(bx - ax, bz - az); if (l < 0.3) return;
      const ux = (bx - ax) / l, uz = (bz - az) / l, nx = -uz * e, nz = ux * e, ya = H(ax, az), yb = H(bx, bz);
      const f = (q, n) => { const o = M.p.length / 3; for (const v of q) { M.p.push(...v); M.n.push(...n); const k = 0.85 + 0.3 * ((Math.imul((v[0] * 9) | 0, 7919) ^ ((v[2] * 9) | 0)) & 7) / 7; M.c.push(col[0] * k, col[1] * k, col[2] * k); } M.i.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      f([[ax - nx, ya - 0.4, az - nz], [ax - nx, ya + ha, az - nz], [bx - nx, yb + ha, bz - nz], [bx - nx, yb - 0.4, bz - nz]], [uz, 0, -ux]);
      f([[bx + nx, yb - 0.4, bz + nz], [bx + nx, yb + ha, bz + nz], [ax + nx, ya + ha, az + nz], [ax + nx, ya - 0.4, az + nz]], [-uz, 0, ux]);
      f([[ax - nx, ya + ha, az - nz], [ax + nx, ya + ha, az + nz], [bx + nx, yb + ha, bz + nz], [bx - nx, yb + ha, bz - nz]], [0, 1, 0]);
    };
    for (const { k, p } of data.murets ?? []) { if (souffle) { const s = souffle(); if (s) await s; } for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = [p[i], p[i + 1], p[i + 2], p[i + 3]], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 8)), h = k === 'h' ? 1.7 : 1.35, e = k === 'h' ? 0.45 : 0.24;
      if (Math.max(Math.abs(ax), Math.abs(az)) > half - 10 || BAROLLIERE.dedans((ax + bx) / 2, (az + bz) / 2) || STAND.dedans((ax + bx) / 2, (az + bz) / 2, 4)) continue;
      for (let s = 0; s < n; s++) {
        const q = (t) => [ax + ((bx - ax) * t) / n, az + ((bz - az) * t) / n], [cx, cz] = q(s), [dx, dz] = q(s + 1);
        if (R.bordRoute((cx + dx) / 2, (cz + dz) / 2) < 0.35) continue; // (un portail : la route passe)
        box(cx, cz, dx, dz, e, h, k === 'h' ? [0.045, 0.075, 0.028] : [0.40, 0.29, 0.155]);
        const y = Math.min(H(cx, cz), H(dx, dz));
        ctx.colliders.push({ minX: Math.min(cx, dx) - e, maxX: Math.max(cx, dx) + e, minZ: Math.min(cz, dz) - e, maxZ: Math.max(cz, dz) + e, minY: y - 0.5, maxY: Math.max(H(cx, cz), H(dx, dz)) + h, seg: [cx, cz, dx, dz] });
      }
    } }
    if (M.p.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(M.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(M.c, 3)); g.setIndex(M.i);
      const m = new THREE.Mesh(g, withMatiere(new THREE.MeshLambertMaterial({ vertexColors: true }), 'moellons', { wall: true, size: 1.6, bump: 0.8, far: 60, chroma: 0.2 }));
      m.name = 'or-murets'; m.castShadow = m.receiveShadow = true; m.userData.noCull = true; scene.add(m);
    }
  }

  await pause('eaux');
  // ---------- eaux (Saône, étangs) : au niveau de leur point le plus bas
  {
    const pos = [], idx = [];
    const airePts = (p) => { let s = 0; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; s += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(s / 2); };
    for (const w of data.water ?? []) {
      if (dansLyon && ctx.monde.couronne?.etat === 'pret' && airePts(w.p) > 9000) continue; // (la Saône vient d'un seul tenant de couronne.js)
      const pts = []; let y = Infinity;
      for (let i = 0; i < w.p.length; i += 2) { pts.push(new THREE.Vector2(w.p[i], w.p[i + 1])); y = Math.min(y, H(w.p[i], w.p[i + 1])); }
      if (pts.length < 4) continue;
      const o = pos.length / 3;
      for (const q of pts) pos.push(q.x, y + 0.35, q.y);
      if (dansLyon) await pause();
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts, [])) { const s = (pts[b].x - pts[a].x) * (pts[c].y - pts[a].y) - (pts[b].y - pts[a].y) * (pts[c].x - pts[a].x); idx.push(o + a, o + (s > 0 ? c : b), o + (s > 0 ? b : c)); } // (face au ciel)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx);
    const mat = new (dansLyon ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ ...(dansLyon ? { color: new THREE.Color(0.22, 0.30, 0.32) } : { color: 0x4c5f56, roughness: 0.16, metalness: 0 }), /* (dans Lyon : la teinte des fleuves peints au-delà) */ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    mat.defines = { NO_SNOW: '' };
    if (dansLyon) mat.onBeforeCompile = (sh) => { // (la Saône du jeu s'arrête où commence celle de la ville)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEz;').replace('#include <project_vertex>', '#include <project_vertex>\nvEz = (modelMatrix * vec4(transformed, 1.0)).z;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEz;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (vEz > ${(-ctx.monde.worldBound).toFixed(1)}) discard;`);
    };
    const m = new THREE.Mesh(g, mat); m.name = 'or-eaux'; m.userData.noCull = m.userData.noTile = m.userData.noShadow = true; scene.add(m);
  }

  // ---------- LYON AU LOIN : un pavé par immeuble, à sa place et à sa hauteur
  await pause('Lyon, tout en bas…', 86);
  if (!dansLyon) {
    const L = data.loin ?? [], n = L.length / 6, geo = new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0);
    geo.setIndex([...geo.index.array].filter((_, i) => ((i / 6) | 0) !== 3)); // (sans fond)
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, lyonU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying float vT;').replace('#include <project_vertex>', '#include <project_vertex>\nvL = (instanceMatrix * vec4(transformed, 1.0)).xyz; vT = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; varying float vT; uniform float uNuitL;\nfloat lH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float lc = lH(floor(vec3(vL.x * 0.02, 0.0, vL.z * 0.02)));
          if (vT > 0.5) diffuseColor.rgb = lc < 0.62 ? vec3(0.34, 0.165, 0.095) * (0.8 + 0.5 * lc) : vec3(0.36, 0.35, 0.33);
          else diffuseColor.rgb *= 0.78 + 0.22 * step(0.42, fract(vL.y / 3.2));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vT < 0.5) totalEmissiveRadiance += vec3(1.0, 0.70, 0.38) * step(0.80, lH(floor(vec3(vL.x * 0.16, vL.y * 0.31, vL.z * 0.16)))) * uNuitL * 0.8;');
    };
    mat.customProgramCacheKey = () => 'or-lyon'; mat.userData.noSeason = true;
    const im = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    for (let i = 0; i < L.length; i += 6) {
      const x = L[i], z = L[i + 1];
      if (Math.abs(x) < half + 40 && Math.abs(z) < half + 40) continue; // (déjà bâti en détail)
      const h = L[i + 5];
      im.setMatrixAt(k, M.compose(v.set(x, Hf(x, z) - 3, z), q.setFromAxisAngle(Y, -L[i + 4] / 100), s.set(Math.max(3, L[i + 2]), h + 3, Math.max(3, L[i + 3]))));
      const t = ((Math.imul(x, 7919) ^ Math.imul(z, 104729)) >>> 0) % 100 / 100;
      im.setColorAt(k++, h > 60 ? c.setRGB(0.30, 0.33, 0.37) : c.setRGB(0.62 + t * 0.2, 0.50 + t * 0.18, 0.36 + t * 0.18));
    }
    im.count = k; im.name = 'lyon-au-loin'; im.frustumCulled = false; im.userData.noCull = im.userData.noTile = im.userData.noShadow = true;
    scene.add(im);
    // les deux repères de la colline : la basilique et la tour métallique
    const pose = (lat, lon) => { const x = (lon - data.origin[1]) * 77548, z = (data.origin[0] - lat) * 111132; return [x, Hf(x, z), z]; };
    const P = new THREE.MeshLambertMaterial({ color: 0xe8dfcc, emissive: 0xffd9a0, emissiveIntensity: 0 }), F = new THREE.MeshLambertMaterial({ color: 0x6b6f73 });
    const [bx, by, bz] = pose(45.76228, 4.82265), gB2 = new THREE.Group();
    const add = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.userData.noShadow = true; gB2.add(o); };
    add(new THREE.BoxGeometry(86, 30, 26), P, bx, by + 15, bz);
    for (const [a, b] of [[-38, -14], [-38, 14], [36, -14], [36, 14]]) add(new THREE.CylinderGeometry(4.6, 5.2, 48, 8), P, bx + a, by + 24, bz + b);
    const [tx, ty, tz] = pose(45.7637, 4.8225); add(new THREE.CylinderGeometry(1.2, 9, 86, 4), F, tx, ty + 43, tz);
    gB2.name = 'fourviere-au-loin'; gB2.userData.noCull = true; scene.add(gB2);
    lyonU.basilique = P;
  }
  // ALPES : l'horizon calculé depuis Lyon, sans ses deux plans proches (le vrai relief est là)
  if (!dansLyon) loadHorizon().then((d) => {
    if (!d) return;
    const a = Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0));
    for (let i = 0; i < d.n * 2; i++) a[i * 4] = 0;
    let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
    // (ici y = altitude vraie : l'œil de l'horizon compte 168 m de trop)
    buildHorizon(ctx, { ...d, h0: (d.h0 ?? 200) + 168, data: btoa(s) }, { season });
  }).catch((e) => console.warn('[horizon]', e));

  // ---------- château, puis bois (ils s'écartent de tout ce qui précède)
  await pause('Le château de la Barollière…', 88);
  try { buildBarolliere(ctx, H); } catch (e) { console.error('[Barollière]', e); }
  if (!dansLyon) buildPanneauStand(ctx, H, { x: -1749.5, z: -341, yaw: 2.2 });
  if (couzon) {
    await pause('La carrière de Couzon…', 89);
    try { site = await faire(buildCouzon(ctx, couzon, H, { solMat, lum })); } catch (e) { console.error('[Couzon]', e); }
    if (site) {
      try { site.bivouac = buildBivouac(ctx, H, BIV); } catch (e) { console.error('[bivouac]', e); }
      try { site.grimpe = createGrimpe(ctx, site, H); } catch (e) { console.error('[escalade]', e); }
      ctx.pois?.push({ id: 'couzon', nom: 'Le Bloc debout — carrière de Couzon', emoji: '🧗', x: 2288, z: -1698 });
    }
    // on ne traverse pas une falaise (ni ne se retrouve en haut d'un pas) : pieds, jetpack et roues
    if (site) ctx.waterGuard = (x, z, y = -1e9) => couzon.dans(x, z) && H(x, z) > y + 1.1;
    if (site) ctx.waterGuard.paroi = true;
    if (dansLyon) { // la carrière est là : le relief de 10 m qui tenait sa place s'ouvre
      couzonPret = true; chantier = null;
      for (const t of tuiles) if (Math.abs(t.x - (RECT.x0 + RECT.x1) / 2) < (TILE + RECT.x1 - RECT.x0) / 2 && Math.abs(t.z - (RECT.z0 + RECT.z1) / 2) < (TILE + RECT.z1 - RECT.z0) / 2) { for (const g of t.geos) g?.dispose(); t.geos = []; const l = t.lod; t.lod = -1; if (l >= 0) { await pause(); poser(t, l); } }
    }
  }
  await pause('Le fort des Gones…', 89.5);
  try { buildFort(ctx, H); } catch (e) { console.error('[fort]', e); }
  await pause('Les bois…', 90);
  const libre = (x, z, m) => R.bordRoute(x, z) > m && !mm.pres(x, z, m * 0.8 + 0.6) && !BAROLLIERE.dedans(x, z) && !STAND.dedans(x, z, m) && !fortSansArbre(x, z, m) && !(site && couzon.dans(x, z) && (site.pente(x, z) > 0.75 || site.pente(x + 2, z + 2) > 1.2 || couzon.surBloc(x, z) || (x > 2236 && x < 2284 && z > -1732 && z < -1636))) && !(cote?.pads ?? []).some((p) => Math.abs((x - p.x) * p.ux + (z - p.z) * p.uz) < p.hl + 3 && Math.abs((z - p.z) * p.ux - (x - p.x) * p.uz) < p.hw + 3);
  const bb = await faire(buildArbres(ctx, { H, landAt, season, half, libre, isoles: data.arbres })); bois = bb;
  animauxOr(ctx, { H, landAt, season, data, libre, D: dansLyon ? DECALAGE : null }); // vaches, moutons, cochons, sangliers, biches

  const depart = cote?.depart ?? { x: 0, z: 0, yaw: 0 };
  if (ctx.camera && !dansLyon) ctx.camera.position.set(depart.x, H(depart.x, depart.z) + 1.6, depart.z);
  if (!dansLyon) suivre(true);
  if (!dansLyon) ctx.updatables.push(image);
  ctx.villeSpawn = { x: depart.x, y: base(depart.x, depart.z) + 0.2, z: depart.z, ry: depart.yaw };
  for (const [x, z, k, nom] of data.lieux ?? []) if (nom && k === 'viewpoint') ctx.pois?.push({ id: `or-${nom}`, nom, emoji: '🔭', x, z });
  for (const [x, z, alt, nom] of data.peaks ?? []) if (alt > 0) ctx.pois?.push({ id: `or-${nom}`, nom: `${nom} · ${alt} m`, emoji: '⛰️', x, z });
  for (const [x, z, nom, k] of data.places) if (k === 'village' && Math.abs(x) < half && Math.abs(z) < half) ctx.pois?.push({ id: `or-${nom}`, nom, emoji: '🏘️', x, z });
  data.course = cote?.course ?? null;
  // CARTE (touche M) et guidage : mêmes tracés que Lyon ; l'eau est un masque pour la carte seule
  await pause('plan');
  try {
    const n = Math.floor(half / 5), grid = new Uint8Array(n * n), res = 10, xs = [];
    for (const w of data.water ?? []) {
      const p = w.p;
      let a = 1e9, b = -1e9;
      for (let i = 1; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); }
      for (let r = Math.max(0, Math.floor((a + half) / res)); r < n && -half + (r + 0.5) * res <= b; r++) {
        const z = -half + (r + 0.5) * res;
        xs.length = 0;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z)) xs.push(p[i] + ((z - p[i + 1]) / (p[j + 1] - p[i + 1])) * (p[j] - p[i]));
        xs.sort((u, v) => u - v);
        for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.round((xs[k] + half) / res - 0.5)); c < n && -half + (c + 0.5) * res <= xs[k + 1]; c++) grid[r * n + c] = 1;
      }
    }
    const G = { forest: 'w', scrub: 'w', cemetery: 'c', orchard: 'a', vineyard: 'a' };
    ctx.mapGeo = { ...packMapGeo({ ...data, bridges: [], roads: data.roads.filter((r) => !r.s), paths: data.roads.filter((r) => r.s && !r.t), greens: data.land.filter((l) => G[l.k]).map((l) => ({ k: G[l.k], p: l.p })) }, ctx), eau: { n, res, bound: half, grid } };
  } catch (e) { console.warn('[carte]', e); }
  ctx.montsDor = { couzon: site, stand: { range: STAND.range, y: H(STAND.terrain.x, STAND.terrain.z) }, R, maisons, bois, tuiles, cote, solPret: () => tuiles.every((t) => t.mesh), stats: () => ({ maisons: maisons.n, ...bois.stats() }) };
  console.info('🍇 Monts d’Or', JSON.stringify(ctx.montsDor.stats()));
  return ctx.montagne;
}
