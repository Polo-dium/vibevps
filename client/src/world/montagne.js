// MONDES DE MONTAGNE (18/12/2026, demande de Polo : « commencer par Chamonix,
// au pied du Mont Blanc, avec les vrais reliefs ») — tout le monde d'une
// ville hors de Lyon, bâti depuis le JSON de tools/fetch-ville.mjs (mètres
// réels, x = est, z = sud, origine = centre de la ville) :
//   - RELIEF : grille fine (20 m) découpée en carreaux de 1 km à trois
//     finesses (20 / 40 / 80 m) choisies selon la distance, jupes contre les
//     fentes ; horizon (grille de 250 m jusqu'à ~45 km) en un maillage troué
//     au milieu. `ctx.terrainHeight` = MÊME interpolation que le carreau fin
//     (deux triangles par maille, diagonale (i, j) → (i + 1, j + 1)) : on
//     marche exactement sur ce qu'on voit.
//   - SOL peint dans le shader : carte d'occupation OSM (forêts, glaciers,
//     roche, éboulis, prés, bourg, routes) cuite dans deux canevas en
//     coordonnées monde, + altitude et pente : neige selon la saison (en
//     hiver jusqu'au fond de vallée, jamais sur les parois), roche des
//     aiguilles, glaciers bleutés à crevasses, forêts sombres.
//   - CHALETS : empreintes OSM, soubassement de pierre et étage de bois,
//     fenêtres à volets, toit à deux pans sur le rectangle minimal (neige
//     dessus l'hiver), fenêtres allumées la nuit ; colliders `seg`.
//   - ROUTES drapées (rubans par carreau), sentiers, Arve et eaux.
//   - ÉPICÉAS instanciés autour de la caméra dans les forêts (deux finesses,
//     neige sur les branches l'hiver) ; au loin la forêt est peinte au sol.
//   - NOMS DES SOMMETS (Mont Blanc, Aiguille du Midi…) en étiquettes.
// Aucun module lyonnais : main.js appelle buildMontagne à la place de
// buildRealCity (?ville=chamonix).
import { decodeGrid, reparerBord } from './orGrille.js';
import { NEIGE_U, NEIGE_PARS, SOLEIL_NEIGE, JOUR, chargerNeige, rueEnneigee } from './neigeSol.js';
import { detail } from '../render/detail.js';
import { voilerAir } from '../render/air.js';
import * as THREE from 'three';
import { currentSeason } from './seasons.js';
import { buildRemontees } from './remontees.js';
import { buildGlisse } from './glisse.js';
import { createLumiere, LUM_PARS, LUM_LIGHTS } from './montLumiere.js';
import { buildGuirlandes } from './guirlandes.js';
import { buildLampesBourg } from './lampesBourg.js';
import { buildFumees } from './fumees.js';
import { buildBosses } from './bosses.js';
import { buildMotoneiges } from './motoneige.js';
import { buildTunnelCham } from './tunnelCham.js';
import { MASQ_U, MASQ_PARS } from '../render/autorouteMasque.js';
import { autorouteDisponible, parLeTunnel } from './autoroutePrevue.js';
import { toitDeQuai } from './garesCham.js';
import { buildAiguille } from './aiguilleMidi.js';
import { buildWingsuit } from './wingsuit.js';
import { buildPrairie } from './prairie.js';
import { animauxMontagne } from './animaux/regions.js';
import { creerSapins } from './sapins.js';
import { buildFrontDeNeige } from './frontDeNeige.js';
import { buildCristaux } from './cristaux.js';
import { buildCristalliere } from './cristalliere.js';

const TILE = 1000; // carreau de terrain (m)
const LODS = [20, 40, 80];
// les aiguilles ne se lisent qu'en finesse 20 / 40 m : on la garde loin
const LOD_D = [4200, 11000]; // au-delà : finesse suivante
const SKIRT = 60;

// ------------------------------------------------------------ relief
import { packMapGeo } from '../ui/mapGeo.js';
export { decodeGrid } from './orGrille.js';
// interpolation à deux triangles par maille (même découpe que les carreaux)
export function sampler(G) {
  const { n, res, half, h } = G;
  return (x, z) => {
    const fx = (x + half) / res, fz = (z + half) / res;
    let i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0) i = 0; if (j < 0) j = 0; if (i > n - 2) i = n - 2; if (j > n - 2) j = n - 2;
    const u = Math.min(1, Math.max(0, fx - i)), v = Math.min(1, Math.max(0, fz - j));
    const k = j * n + i;
    const h00 = h[k], h10 = h[k + 1], h01 = h[k + n], h11 = h[k + n + 1];
    return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
  };
}

// ------------------------------------------------------------ outils
const hash = (x, z) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const SNOW_LINE = { hiver: 0, printemps: 1700, ete: 2900, automne: 2300 };
const LIGNE = { value: 0 }; // (uniforme partagé : posé par buildMontagne)

// rectangle d'aire minimale d'un contour (côtés pris dans les arêtes)
export function minRect(p) {
  let best = null;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    const dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], L = Math.hypot(dx, dz);
    if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < p.length; k += 2) {
      const a = p[k] * ux + p[k + 1] * uz, b = -p[k] * uz + p[k + 1] * ux;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uz, a0, a1, b0, b1 };
  }
  return best;
}

// fenêtres de chalet : volets, croisée ; coin blanc pour les toits
function windowTextures() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const e = document.createElement('canvas'); e.width = e.height = S;
  const g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  // fenêtre au milieu de la cellule (2,6 m × 2,8 m), volets de part et d'autre
  const wx = 96, wy = 70, ww = 64, wh = 110;
  g.fillStyle = '#6b4a2b'; g.fillRect(wx - 40, wy, 34, wh); g.fillRect(wx + ww + 6, wy, 34, wh); // volets
  g.fillStyle = '#4d331d';
  for (let k = 0; k < 7; k++) { g.fillRect(wx - 40, wy + 6 + k * 15, 34, 4); g.fillRect(wx + ww + 6, wy + 6 + k * 15, 34, 4); }
  g.fillStyle = '#e9e4da'; g.fillRect(wx - 6, wy - 6, ww + 12, wh + 12); // encadrement
  g.fillStyle = '#2b3a47'; g.fillRect(wx, wy, ww, wh);
  g.fillStyle = '#e9e4da'; g.fillRect(wx + ww / 2 - 3, wy, 6, wh); g.fillRect(wx, wy + wh * 0.45, ww, 5);
  ge.fillStyle = '#ffb35c'; ge.fillRect(wx, wy, ww, wh);
  ge.fillStyle = '#000'; ge.fillRect(wx + ww / 2 - 3, wy, 6, wh); ge.fillRect(wx, wy + wh * 0.45, ww, 5);
  // balcon de bois sous la fenêtre de l'étage (bande sombre)
  g.fillStyle = '#5a3d22'; g.fillRect(0, wy + wh + 30, S, 10);
  const t = new THREE.CanvasTexture(c), te = new THREE.CanvasTexture(e);
  for (const x of [t, te]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; }
  t.colorSpace = THREE.SRGBColorSpace; te.colorSpace = THREE.SRGBColorSpace;
  return { map: t, emissive: te };
}

// neige sur les faces tournées vers le ciel (toits, branches) : patch commun
// + lumière du massif (ombre portée du relief, occlusion du ciel :
// montLumiere.js) ; `planks` : bardage de planches sur les bois des chalets
function snowPatch(mat, snow, lum, opt = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = snow;
    sh.uniforms.uSnowLine = LIGNE; // (limite de la neige de la saison : rien dessous)
    Object.assign(sh.uniforms, lum.U); sh.uniforms.uJourN = JOUR;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vUp;\nvarying vec3 vMW;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUp = normal.y;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 mw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mw = instanceMatrix * mw;
        #endif
        vMW = (modelMatrix * mw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vUp;\nvarying vec3 vMW;\nuniform float uSnow, uSnowLine, uJourN;\nfloat mSnow = 0.0;\nvec2 mLumV;\nfloat mShop = 0.0;\nfloat mFlat = 0.0;\nfloat mDark = 0.0;\nfloat mGlass = 0.0;${LUM_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        mLumV = mLum(vMW);
        mSnow = uSnow * smoothstep(uSnowLine - 150.0, uSnowLine + 250.0, vMW.y);
        ${opt.planks ? `
        #ifdef USE_MAP
        {
          float wood = step(vColor.b * 1.7, vColor.r) * step(0.9, sampledDiffuseColor.g);
          float py = vMW.y / 0.22, pl = fract(py);
          float tint = fract(sin(floor(py) * 12.9898) * 43758.5453);
          diffuseColor.rgb *= mix(1.0, (0.84 + 0.24 * tint) * (0.68 + 0.32 * smoothstep(0.0, 0.14, pl)), wood);
        }
        #endif` : ''}
        ${opt.planks ? `
        #ifdef USE_MAP
        if (vMapUv.x > 500.0 && vMapUv.y > 0.0 && vMapUv.y < 1.0 && abs(vUp) < 0.3) {
          vec2 sc = fract(vMapUv); float sid = floor(vMapUv.x);
          float sh = fract(sin(mod(sid, 89.0) * 12.9898) * 43758.5453);
          float bay = step(0.07, sc.x) * step(sc.x, 0.93) * step(0.15, sc.y) * step(sc.y, 0.73);
          float mont = step(abs(sc.x - 0.5), 0.014) + step(abs(sc.y - 0.6), 0.012);
          float band = step(0.76, sc.y) * step(sc.y, 0.94) * step(0.03, sc.x) * step(sc.x, 0.97);
          vec3 store = sh < 0.3 ? vec3(0.50, 0.11, 0.09) : sh < 0.55 ? vec3(0.09, 0.27, 0.20) : sh < 0.8 ? vec3(0.11, 0.18, 0.36) : vec3(0.62, 0.50, 0.30);
          vec3 vit = mix(vec3(0.09, 0.11, 0.14), vec3(0.30, 0.38, 0.46), smoothstep(0.2, 0.73, sc.y));
          vec3 scol = vColor * 0.9;
          scol = mix(scol, vec3(0.30, 0.30, 0.32), step(sc.y, 0.15) * 0.7);
          scol = mix(scol, vec3(0.16, 0.13, 0.11), bay);
          scol = mix(scol, vit, bay * (1.0 - min(1.0, mont)));
          scol = mix(scol, store * (0.82 + 0.18 * step(0.5, fract(sc.x * 9.0))), band);
          diffuseColor.rgb = scol;
          mFlat = 1.0; mGlass = bay * (1.0 - min(1.0, mont));
          mShop = bay * (1.0 - min(1.0, mont)) * (0.12 + 0.88 * step(0.22, sh)) * (0.45 + 0.55 * smoothstep(0.15, 0.73, sc.y)) * (0.8 + 0.2 * step(0.5, fract(sc.x * 4.0 + sh)));
        }
        #endif` : ''}
        ${opt.planks ? `
        #ifdef USE_MAP
        // ÉTAGES : volets fermés par-ci par-là (tous les chalets) ; grands
        // immeubles (style tiré par immeuble, rangé dans le décalage de u) :
        // volets de couleur, balcons de bois filants ou par fenêtre, bandeaux
        if (vMapUv.x > 0.5 && vMapUv.y > 0.0 && abs(vUp) < 0.3 && !(vMapUv.x > 500.0 && vMapUv.y < 1.0)) {
          vec2 fc = fract(vMapUv), ic = floor(vMapUv);
          bool imm = vMapUv.x > 500.0;
          float bk = imm ? floor((vMapUv.x - 1000.0) / 256.0) : 0.0;
          float ch = fract(sin(dot(mod(ic, 113.0), vec2(41.17, 17.93))) * 24634.63);
          float inY = step(0.297, fc.y) * step(fc.y, 0.727);
          float volet = inY * (step(abs(fc.x - 0.2855), 0.0665) + step(abs(fc.x - 0.7145), 0.0665));
          float vitre = inY * step(abs(fc.x - 0.5), 0.125);
          float sk = mod(bk, 5.0);
          vec3 vcol = !imm ? vec3(0.147, 0.068, 0.024) * vColor * 2.2 : sk < 0.5 ? vec3(0.147, 0.068, 0.024) : sk < 1.5 ? vec3(0.035, 0.11, 0.065) : sk < 2.5 ? vec3(0.17, 0.035, 0.03) : sk < 3.5 ? vec3(0.10, 0.15, 0.22) : vec3(0.42, 0.41, 0.37);
          float lames = clamp(sampledDiffuseColor.r / 0.147, 0.45, 1.0);
          if (imm) diffuseColor.rgb = mix(diffuseColor.rgb, vcol * lames, volet);
          if (ch < 0.11) { // volets fermés : plus de vitre, plus de lumière
            diffuseColor.rgb = mix(diffuseColor.rgb, vColor, volet);
            diffuseColor.rgb = mix(diffuseColor.rgb, vcol * (0.72 + 0.28 * step(0.3, fract(fc.y * 17.0))) * (1.0 - 0.5 * step(abs(fc.x - 0.5), 0.006)), vitre);
            mDark = max(mDark, inY); mFlat = max(mFlat, inY * step(abs(fc.x - 0.5), 0.3));
          }
          float slate = step(abs(vColor.r - 0.33), 0.02) * step(abs(vColor.b - 0.40), 0.02);
          if (imm && vMapUv.y >= 1.0 && slate < 0.5) {
            // (la bande de balcon peinte dans la texture ne vaut que pour les chalets)
            diffuseColor.rgb = mix(diffuseColor.rgb, vColor, step(abs(fc.y - 0.16), 0.03)); mFlat = max(mFlat, step(abs(fc.y - 0.16), 0.04));
            float bs = mod(bk, 4.0);
            // (style 0 : balcons filants en VOLUME, posés par montagne.js — rien à peindre)
            float bal = bs < 0.5 ? 0.0 : bs < 1.5 ? step(abs(fc.x - 0.5), 0.36) : 0.0;
            if (bs < 0.5) diffuseColor.rgb *= mix(1.0, 0.72, smoothstep(0.8, 1.0, fc.y));
            if (bal > 0.5) {
              diffuseColor.rgb *= mix(1.0, 0.7, smoothstep(0.86, 1.0, fc.y)); // ombre du balcon du dessus
              if (fc.y < 0.325) {
                float pk = fc.x * 13.0, ph = fract(sin((floor(pk) + ic.x * 13.0) * 12.9898) * 43758.5453);
                vec3 bois = vec3(0.21, 0.115, 0.05) * (0.8 + 0.3 * ph) * (0.62 + 0.38 * step(0.13, fract(pk)));
                bois = mix(bois, vec3(0.12, 0.065, 0.03), step(0.262, fc.y));       // main courante
                bois = mix(bois, vec3(0.045, 0.04, 0.04), step(fc.y, 0.035));       // dalle
                bois = mix(bois, mix(bois, vec3(0.93, 0.95, 1.0), mSnow), step(0.3, fc.y)); // neige sur la lisse
                diffuseColor.rgb = bois; mDark = 1.0; mFlat = 1.0;
              }
            } else if (fc.y < 0.035 && bs > 0.5) diffuseColor.rgb *= 1.16; // bandeau d'étage
          }
        }
        #endif` : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 1.0), smoothstep(0.45, 0.85, vUp) * mSnow);`)
      // relief et brillance de la copie PBR (palier Élevé) : pas de gaufrage tiré
      // de la texture de fenêtre là où le shader a repeint, vitrines lisses
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (mFlat > 0.5) normal = nonPerturbedNormal;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, mix(0.9, 0.42, mGlass), mFlat);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LUM_LIGHTS}${SOLEIL_NEIGE('smoothstep(0.45, 0.85, vUp) * mSnow')}`);
    // chaque fenêtre a sa lampe : ~55 % allumées, teinte un peu variée (elles l'étaient toutes, à l'identique)
    if (opt.planks) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_MAP
      { vec2 wc = floor(vMapUv); float wh = fract(sin(dot(mod(wc, 97.0), vec2(12.9898, 78.233))) * 43758.5453);
        totalEmissiveRadiance *= (1.0 - mDark) * step(0.45, wh) * mix(vec3(1.0, 0.82, 0.6), vec3(1.0, 1.0, 0.92), fract(wh * 7.0));
        if (mShop > 0.0) totalEmissiveRadiance = emissive * vec3(1.0, 0.74, 0.44) * mShop * 0.3; }
      #ifdef STANDARD
        totalEmissiveRadiance *= mix(1.0, 0.6, step(0.001, mShop)); // palier Élevé : le halo (bloom) les faisait flamber
      #endif
      #endif`);
  };
  mat.customProgramCacheKey = () => 'montagne-neige5' + (opt.planks ? '-b' : '');
  // palier Élevé : enhance.js remplace un Lambert texturé (les chalets) par une
  // copie PBR et ne reprend QUE `userData.shaderPatch` — sans lui la copie
  // perdait neige des toits, ombres des versants, bardage, boutiques et fenêtres
  // (ces matériaux ont LEUR neige : pas la neige au sol globale d'atmosphere.js,
  // dont la normale tirée des dérivées dessinait des rangées de tirets sur les rues du bourg)
  mat.defines = { ...(mat.defines ?? {}), NO_SNOW: '' };
  mat.userData.shaderPatch = mat.onBeforeCompile;
  mat.userData.shaderPatchKey = 'montagne-neige5' + (opt.planks ? '-b' : '');
  return mat;
}

// ------------------------------------------------------------ monde
export async function buildMontagne(ctx, data) {
  const pause = ctx.buildPause ?? (async () => {});
  const scene = ctx.scene;
  const half = data.bound;
  ctx.ville = data.ville;
  ctx.sansAutoroute = data.ville === 'chamonix' && (parLeTunnel() || !(await autorouteDisponible()));
  if (data.ville === 'chamonix' && !ctx.sansAutoroute) data.roads = data.roads.filter((r) => !(r.w >= 8 && /route blanche/i.test(r.n ?? ''))); // (autoroute.js la dessine, avec ses viaducs et ses tunnels)
  ctx.worldBound = half;
  const near = data.relief.h ? decodeGrid(data.relief) : reparerBord(decodeGrid(data.relief)), far = decodeGrid(data.far);
  const Hn = sampler(near), Hf = sampler(far);
  // relief nu (grille) ; H = relief + bosses de neige des glaciers (bosses.js)
  const H0 = (x, z) => (Math.abs(x) <= half && Math.abs(z) <= half ? Hn(x, z) : Hf(x, z));
  let bosseAt = null;
  const H = (x, z) => {
    const b = Math.abs(x) <= half && Math.abs(z) <= half ? Hn(x, z) : Hf(x, z);
    return bosseAt ? bosseAt(x, z, b) : b;
  };
  ctx.groundAt = H;
  // le joueur marche sur le relief (et ce que d'autres modules réécrivent)
  ctx.terrainHeight = (x, z) => H(x, z);
  const season = currentSeason();
  const snowLine = SNOW_LINE[season];
  LIGNE.value = snowLine;
  const snowU = { value: 1 }; // (la quantité vient de l'altitude : limite de saison)
  ctx.montagne = { H, snowLine, season, data };
  // trottoirs de sortie des zombies (invasion.js, bourg seulement)
  ctx.streetRoads = (data.roads ?? []).filter((r) => !r.s && !r.t && (r.w ?? 0) >= 4.5);

  await pause('Le relief du massif…', 70);
  // ---------- carte d'occupation du sol (2 canevas : R forêt / G glacier /
  // B roche ; R pré / G bourg et routes / B eau)
  const LS = 2048, px = LS / (2 * half);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = LS; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, LS, LS); return [c, g]; };
  const [cA, gA] = mk(), [cB, gB] = mk();
  const toPx = (x, z) => [(x + half) * px, (z + half) * px];
  const polyPath = (g, p, holes) => {
    g.beginPath();
    const ring = (r) => { for (let i = 0; i < r.length; i += 2) { const [a, b] = toPx(r[i], r[i + 1]); i ? g.lineTo(a, b) : g.moveTo(a, b); } g.closePath(); };
    ring(p);
    for (const h of holes ?? []) ring(h);
  };
  const LAND = {
    forest: [gA, 'rgb(255,0,0)'], glacier: [gA, 'rgb(0,255,0)'], rock: [gA, 'rgb(0,0,255)'], scree: [gA, 'rgb(0,0,150)'],
    town: [gB, 'rgb(0,130,0)'], // (canal R du second canevas : les PISTES)
  };
  for (const { k, p, holes } of data.land ?? []) {
    const L = LAND[k];
    if (!L) continue;
    L[0].globalCompositeOperation = 'lighter';
    L[0].fillStyle = L[1];
    polyPath(L[0], p, holes);
    L[0].fill('evenodd');
  }
  gA.globalCompositeOperation = gB.globalCompositeOperation = 'source-over';
  // routes (canal G du second canevas, plein) et eaux (B)
  gB.globalCompositeOperation = 'lighter';
  gB.lineCap = gB.lineJoin = 'round';
  for (const r of data.roads ?? []) {
    if (r.t || r.s) continue; // sentiers : rubans 3D de près seulement
    const w = r.w >= 7 ? 8 : r.w >= 5.5 ? 6 : 4;
    gB.strokeStyle = 'rgb(0,255,0)';
    gB.lineWidth = Math.max(1, w * px);
    gB.beginPath();
    for (let i = 0; i < r.p.length; i += 2) { const [a, b] = toPx(r.p[i], r.p[i + 1]); i ? gB.lineTo(a, b) : gB.moveTo(a, b); }
    gB.stroke();
  }
  // pistes de descente : trace damée (canal R), ~30 m de large
  gB.strokeStyle = 'rgb(255,0,0)';
  for (const pi of data.pistes ?? []) {
    if (pi.k !== 'downhill' && pi.k !== 'sled') continue;
    gB.lineWidth = Math.max(1.5, 30 * px);
    gB.beginPath();
    for (let i = 0; i < pi.p.length; i += 2) { const [a, b] = toPx(pi.p[i], pi.p[i + 1]); i ? gB.lineTo(a, b) : gB.moveTo(a, b); }
    gB.stroke();
  }
  gB.fillStyle = 'rgb(0,0,255)';
  for (const w of data.water ?? []) { polyPath(gB, w.p, w.holes); gB.fill('evenodd'); }
  gB.strokeStyle = 'rgb(0,0,255)';
  for (const r of data.rivers ?? []) {
    gB.lineWidth = Math.max(1, r.w * px);
    gB.beginPath();
    for (let i = 0; i < r.p.length; i += 2) { const [a, b] = toPx(r.p[i], r.p[i + 1]); i ? gB.lineTo(a, b) : gB.moveTo(a, b); }
    gB.stroke();
  }
  gB.globalCompositeOperation = 'source-over';
  const imgA = gA.getImageData(0, 0, LS, LS).data, imgB = gB.getImageData(0, 0, LS, LS).data;
  const landAt = (x, z) => {
    const i = Math.floor((x + half) * px), j = Math.floor((z + half) * px);
    if (i < 0 || j < 0 || i >= LS || j >= LS) return null;
    const k = (j * LS + i) * 4;
    return { forest: imgA[k] / 255, glacier: imgA[k + 1] / 255, rock: imgA[k + 2] / 255, piste: imgB[k] / 255, meadow: 0, town: imgB[k + 1] / 255, water: imgB[k + 2] / 255 };
  };
  ctx.montagne.landAt = landAt;
  // NEIGE SKIABLE en (x, z), 0 à 1 : même règle que le shader du sol (limite de
  // saison, pentes, glaciers, neige des pistes au printemps) — glisse, motoneiges
  ctx.montagne.neigeAt = (x, z) => {
    if (snowLine <= 0) return 1;
    const y = H(x, z), L = landAt(x, z), sst = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const k = sst(snowLine - 150, snowLine + 250, y + (season === 'printemps' ? (L?.piste ?? 0) * 450 : 0));
    return Math.max(k, (L?.glacier ?? 0) > 0.4 ? sst(2000, 2500, y) : 0);
  };
  const texOf = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    t.flipY = false; // rangée 0 du canevas = nord (z = −half) = v 0
    return t;
  };
  const tA = texOf(cA), tB = texOf(cB);

  // ---------- lumière du massif (ombres des versants, occlusion du ciel)
  const lum = createLumiere(ctx, near, half);
  const lightDir = new THREE.Vector3(0.5, 0.6, 0.42).normalize();
  const sunNow = () => {
    const sd = ctx.env?.sunDir;
    if (sd) { lightDir.copy(sd); if (sd.y < 0.02) lightDir.multiplyScalar(-1); }
    return lightDir;
  };
  lum.bakeNow(sunNow());
  ctx.montagne.lum = lum;

  // ---------- matériau du sol
  const U = {
    ...lum.U, ...NEIGE_U, uJourN: JOUR, uCamW: { value: new THREE.Vector3() }, uGlowK: { value: 0 }, uDayK: { value: 1 },
    uLandA: { value: tA }, uLandB: { value: tB }, uHalf: { value: half },
    uSnowLine: { value: snowLine }, uSnow: snowU,
    // TÊTES DE TUNNEL (route des Alpes) : boîtes où le sol n'est pas dessiné
    // (centre x, z + axe unitaire ; demi-longueur, demi-largeur) — posées par routeAlpes.js
    uTunA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    uTunB: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(0, 0)) },
    // TUBES DROITS (tunnelDroit.js) : volume où le sol n'est pas dessiné — ni
    // les jupes des carreaux ni un ravin ne traversent le tube, la montagne
    // au-dessus reste (axe comme uTunA ; demi-longueur, demi-largeur, bas, haut)
    uTubA: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    uTubB: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) },
  };
  let nTubes = 0;
  ctx.montagne.tube = (t) => { if (nTubes > 2) return; U.uTubA.value[nTubes].set(t.x, t.z, t.ux, t.uz); U.uTubB.value[nTubes++].set(t.hl, t.hw, t.y0, t.y1); };
  // (dernière case : le volume du train où l'on est assis, qui suit la voie — trainVoyage.js)
  ctx.montagne.tubeMobile = (t) => { if (t) { U.uTubA.value[2].set(t.x, t.z, t.ux, t.uz); U.uTubB.value[2].set(t.hl, t.hw, t.y0, t.y1); } else U.uTubB.value[2].set(0, 0, 0, 0); };
  ctx.montagne.trous = (list) => list.slice(0, 4).forEach((t, k) => { U.uTunA.value[k].set(t.x, t.z, t.ux, t.uz); U.uTunB.value[k].set(t.hl, t.hw); });
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  // TEINTES DE LA SAISON (23/12/2026, Polo : « une version été, Chamonix, où il
  // n'y aura plus de neige en bas ; si on suit la saison à Lyon, il faut la
  // suivre à Chamonix ») : [pré sombre, pré clair, alpage sombre, alpage clair,
  // forêt vue de loin, sous-bois], valeurs linéaires ; l'hiver est inchangé
  const T = {
    hiver: ['0.185, 0.160, 0.105', '0.285, 0.245, 0.165', '0.235, 0.205, 0.150', '0.335, 0.295, 0.225', '0.028, 0.062, 0.04', '0.028, 0.062, 0.04'],
    printemps: ['0.12, 0.225, 0.05', '0.22, 0.32, 0.085', '0.25, 0.25, 0.12', '0.36, 0.33, 0.19', '0.040, 0.085, 0.034', '0.10, 0.115, 0.045'],
    ete: ['0.105, 0.19, 0.045', '0.20, 0.275, 0.08', '0.20, 0.235, 0.09', '0.31, 0.30, 0.155', '0.032, 0.070, 0.030', '0.085, 0.10, 0.04'],
    automne: ['0.21, 0.20, 0.07', '0.33, 0.27, 0.11', '0.265, 0.175, 0.07', '0.36, 0.262, 0.125', '0.036, 0.066, 0.032', '0.15, 0.10, 0.045'],
  }[season];
  const enHiver = season === 'hiver';
  const troue = data.ville === 'chamonix'; // (l'autoroute a son propre sol : autoroute.js)
  groundMat.customProgramCacheKey = () => 'montagne-sol13-' + data.ville + '-' + season;
  // la neige du sol est peinte ici (altitude, pente) : pas la neige au sol
  // globale (atmosphere.js), dont la normale tirée des dérivées dessinait
  // des rangées de tirets sombres sur les facettes du relief, qui
  // apparaissaient et disparaissaient avec les chutes de neige
  groundMat.defines = { NO_SNOW: '' };
  groundMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, troue ? MASQ_U : {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMW;\nvarying vec3 vMN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvMW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvMN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMW; varying vec3 vMN;
        uniform sampler2D uLandA, uLandB; uniform float uHalf, uSnowLine, uSnow; ${troue ? MASQ_PARS : ''}
        uniform vec4 uTunA[4]; uniform vec2 uTunB[4]; uniform vec4 uTubA[3]; uniform vec4 uTubB[3];
        float mH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float mN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mH(i), mH(i + vec2(1, 0)), f.x), mix(mH(i + vec2(0, 1)), mH(i + vec2(1, 1)), f.x), f.y); }
        float mF(vec2 p) { return mN(p) * 0.5 + mN(p * 2.07 + 17.0) * 0.3 + mN(p * 4.3 + 41.0) * 0.2; }
        uniform vec3 uCamW; uniform float uGlowK, uDayK;
        vec2 mLumV; float mSnowK = 0.0, mPisteK = 0.0, mCorK = 0.0, mDist = 0.0, mFin = 1.0; vec2 mCor = vec2(1.0, 0.0); vec3 mExtra = vec3(0.0);
        ${LUM_PARS}
${NEIGE_PARS(detail.level !== 'bas')}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${true ? `${troue ? 'if (sousAutoroute(vMW.xz)) discard;' : ''}
        for (int i = 0; i < 4; i++) {
          vec2 q = vMW.xz - uTunA[i].xy;
          if (abs(dot(q, uTunA[i].zw)) < uTunB[i].x && abs(dot(q, vec2(-uTunA[i].w, uTunA[i].z))) < uTunB[i].y) discard;
        }
        for (int i = 0; i < 3; i++) {
          vec2 q = vMW.xz - uTubA[i].xy;
          if (vMW.y > uTubB[i].z && vMW.y < uTubB[i].w && abs(dot(q, uTubA[i].zw)) < uTubB[i].x && abs(dot(q, vec2(-uTubA[i].w, uTubA[i].z))) < uTubB[i].y) discard;
        }` : ''}
        {
          vec2 uv = (vMW.xz + uHalf) / (2.0 * uHalf);
          float inMap = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
          vec4 A = texture2D(uLandA, uv) * inMap, B = texture2D(uLandB, uv) * inMap;
          float alt = vMW.y, up = clamp(vMN.y, 0.0, 1.0);
          mDist = length(vMW - uCamW);
          float n1 = mF(vMW.xz * 0.02), n2 = mF(vMW.xz * 0.15);
          float mPx = max(length(dFdx(vMW.xz)), length(dFdy(vMW.xz))); // empreinte du pixel au sol (m)
          n2 = mix(n2, 0.5, smoothstep(5.0, 16.0, mPx));
          // forêt hors carte : sous la limite des arbres, sur les pentes douces
          float piste = B.r;
          float forest = (1.0 - piste) * max(A.r, (1.0 - inMap) * smoothstep(1900.0, 1700.0, alt) * smoothstep(0.55, 0.75, up) * mix(step(0.45, n1), 0.58, smoothstep(9.0, 26.0, mPx)));
          // l'hiver, de près, le sol des forêts est de la NEIGE (les épicéas y sont en volume) :
          // la teinte sombre de la forêt ne revient qu'au loin (Polo : « la neige est un peu verte »)
          // (neige : sous la limite de saison ; au printemps les pistes gardent la leur 450 m plus bas)
          float snowA = smoothstep(uSnowLine - 150.0, uSnowLine + 250.0, alt + (n1 - 0.5) * 260.0${season === 'printemps' ? ' + piste * 450.0' : ''});
          forest *= mix(1.0 - 0.85 * snowA, 1.0, smoothstep(140.0, 520.0, mDist));
          float rock = max(A.b, smoothstep(0.78, 0.6, up)); // parois : roche
          // couleurs de base
          vec3 meadow = mix(vec3(${T[0]}), vec3(${T[1]}), n2);
          vec3 alpine = mix(vec3(${T[2]}), vec3(${T[3]}), n2); // pelouses rases d'altitude
          vec3 col = mix(meadow, alpine, smoothstep(${enHiver ? '1900.0, 2400.0' : '1500.0, 2200.0'}, alt + (n1 - 0.5) * 300.0));
          ${enHiver ? '' : `// prés fauchés par parcelles, mottes et sentes de vaches ; pistes : une bande d'herbe rase plus claire
          { float pc = mH(floor(vMW.xz * 0.011 + n1 * 1.6)); col *= 0.86 + 0.26 * pc * smoothstep(1700.0, 1300.0, alt) + 0.12 * mN(vMW.xz * 0.9) * (1.0 - smoothstep(60.0, 260.0, mDist));
            col = mix(col, vec3(${T[1]}), piste * 0.32);
            // de près : brins, mousses et terre entre les touffes
            float hf = mN(vMW.xz * 2.3) * 0.45 + mN(vMW.xz * 7.1 + 5.0) * 0.3 + mN(vMW.xz * vec2(17.0, 23.0)) * 0.25;
            col *= mix(1.0, 0.62 + 0.76 * hf, 1.0 - smoothstep(0.04, 0.5, mPx)); }`}
          // granite gris des aiguilles (strates claires / sombres), éboulis plus clairs
          vec3 granite = mix(vec3(0.28, 0.29, 0.32), vec3(0.48, 0.48, 0.50), n2) * (0.8 + 0.35 * mF(vMW.xz * 0.045 + vMW.y * 0.012));
          vec3 scree = mix(vec3(0.44, 0.45, 0.47), vec3(0.56, 0.56, 0.58), n2);
          float screeW = clamp(A.b * 2.0 - 0.6, 0.0, 1.0) * step(A.b, 0.7);
          col = mix(col, mix(granite, scree, screeW), clamp(rock, 0.0, 1.0));
          // forêt vue de loin : houppiers sombres, cimes poudrées de neige
          float canopy = mN(vMW.xz * 0.33 + 3.1);
          { // au loin, une cime tient sous le pixel : bouquets, puis teinte unie (sinon la vallée grésillait en points blancs)
            canopy = mix(canopy, mix(0.36 + 0.34 * mN(vMW.xz * 0.045 + 7.7), 0.56, smoothstep(9.0, 30.0, mPx)), smoothstep(1.0, 3.2, mPx)); }
          vec3 forestC = mix(vec3(${T[4]}) * (0.7 + 0.6 * n2)${enHiver ? '' : ' * (0.62 + 0.76 * canopy)'}, vec3(0.50, 0.56, 0.62), smoothstep(0.5, 0.85, canopy) * 0.5 * snowA * smoothstep(250.0, 900.0, mDist));
          ${enHiver ? '' : `// mélèzes : par bouquets, clairs au printemps, en or l'automne ; de près, tapis d'aiguilles
          { float mel = smoothstep(0.50, 0.66, mN(vMW.xz * 0.006 + 40.0)) * smoothstep(0.36, 0.72, mix(mN(vMW.xz * 0.21 + 9.0), 0.55, smoothstep(3.0, 10.0, mPx))) * smoothstep(1000.0, 1350.0, alt);
            forestC = mix(forestC, ${season === 'automne' ? 'vec3(0.42, 0.215, 0.03)' : season === 'printemps' ? 'vec3(0.11, 0.19, 0.045)' : 'vec3(0.065, 0.125, 0.036)'} * (0.7 + 0.6 * canopy), mel * 0.8);
            forestC = mix(mix(vec3(${T[5]}), vec3(0.12, 0.075, 0.045), mN(vMW.xz * 0.7)), forestC, smoothstep(45.0, 220.0, mDist)); }`}
          col = mix(col, forestC, clamp(forest, 0.0, 1.0));
          // (de près, les rubans 3D portent la chaussée : la carte, à 11 m par pixel,
          // peignait tout le centre en gris — le bourg garde sa neige tassée)
          float road = smoothstep(0.75, 0.95, B.g) * ${data.ville === 'route' ? 'smoothstep(140.0, 520.0, mDist)' : 'smoothstep(250.0, 900.0, mDist)'}, // (route des Alpes : de près le ruban 3D seul — la carte à 3,4 m par pixel bordait la chaussée de dents de scie)
          town = smoothstep(0.3, 0.5, B.g) * (1.0 - road);
          ${enHiver ? 'col = mix(col, vec3(0.42, 0.41, 0.40), town * 0.6);' : `// bourg : le cœur est pavé ; autour, les chalets ont leurs jardins et leurs haies
          { float jar = smoothstep(260.0, 520.0, length(vMW.xz) + (n1 - 0.5) * 320.0), h2 = mN(vMW.xz * 0.055 + 13.0);
            vec3 pave = vec3(0.36, 0.345, 0.325) * (0.86 + 0.28 * mix(0.5, mN(vMW.xz * 3.1), 1.0 - smoothstep(0.08, 0.6, mPx)));
            { vec2 dl = abs(fract(vMW.xz / vec2(1.2, 0.8) + vec2(0.0, 0.0)) - 0.5); pave *= 1.0 - 0.16 * step(0.485, max(dl.x, dl.y)) * (1.0 - smoothstep(0.02, 0.1, mPx)); }
            vec3 jard = mix(vec3(${T[0]}), vec3(${T[1]}), h2) * (0.8 + 0.4 * mix(0.5, mN(vMW.xz * 0.31 + 3.0), 1.0 - smoothstep(3.0, 9.0, mPx)));
            jard = mix(jard, vec3(${T[4]}) * 1.7, smoothstep(0.66, 0.78, mN(vMW.xz * 0.12 + 31.0)) * 0.75); // haies, bosquets
            col = mix(col, mix(pave, jard, jar * 0.86), town); }`}
          col = mix(col, vec3(0.30, 0.30, 0.31), road); // chaussée déneigée
          // NEIGE : sous la limite de saison, retenue par les pentes douces ;
          // sur les parois elle ne tient que dans les couloirs (bruit)
          ${enHiver ? `// (l'hiver, une pente de 45° garde sa neige : l'herbe n'y perce que par plaques nettes, aux ruptures)
          float hold = smoothstep(0.57, 0.67, up + (n2 - 0.5) * 0.22 + (mix(0.5, mN(vMW.xz * 0.9 + 3.0), 1.0 - smoothstep(1.0, 4.0, mPx)) - 0.5) * 0.10);` : 'float hold = smoothstep(0.62, 0.86, up + (n2 - 0.5) * 0.18);'}
          float snow = snowA * hold * uSnow * (1.0 - road) * (1.0 - town * (0.12 + 0.1 * n2));
          snow = max(snow, smoothstep(3300.0, 3800.0, alt) * smoothstep(0.55, 0.75, up + (n2 - 0.5) * 0.2)); // neiges éternelles
          // forêt enneigée : les épicéas restent sombres, un voile seulement
          snow *= 1.0 - forest * 0.92;
          // pistes damées : toujours enneigées l'hiver (neige de culture), plus lisses
          snow = max(snow, piste * smoothstep(1800.0, 600.0, uSnowLine) * smoothstep(0.35, 0.7, up));
          // RELIEF DE LA NEIGE (neigeSol.js) : pentes pour la lumière, creux bleutés et crêtes claires pour la couleur
          float cang = floor(atan(vMN.z, vMN.x) / 0.7854 + 0.5) * 0.7854; mCor = vec2(-sin(cang), cos(cang)); // (stries dans la ligne de pente, ramenée à 4 directions : phase stable)
          float foule = town * (1.0 - piste) * smoothstep(700.0, 300.0, length(vMW.xz));
          if (snow > 0.02 && forest < 0.9) neigeRelief(vMW.xz, mPx, smoothstep(1500.0, 2700.0, alt), piste, foule, mCor);
          vec3 snowC = mix(vec3(0.62, 0.67, 0.75), vec3(0.72, 0.745, 0.78), up * 0.7 + n2 * 0.3);
          snowC *= mix(vec3(0.72, 0.82, 0.96), vec3(1.14, 1.11, 1.07), smoothstep(0.10, 0.90, mCreux));
          snowC = mix(snowC, snowC * vec3(0.90, 0.88, 0.86), foule); // neige piétinée, un peu salie
          // alpenglow : au lever et au coucher, les hautes neiges rosissent
          float glow = uGlowK * smoothstep(1400.0, 3200.0, alt);
          snowC = mix(snowC, vec3(1.0, 0.58, 0.44), glow * 0.7);
          col = mix(col, snowC, clamp(snow, 0.0, 1.0));
          col = mix(col, mix(snowC, forestC, forest), (1.0 - inMap) * smoothstep(9.0, 26.0, mPx) * snowA * uSnow); // (horizon : ni prés ni terre sous la neige, seulement elle et les bois)
          // glaciers : blanc bleuté, crevasses en travers de la pente, séracs sur les ruptures
          if (A.g > 0.02) {
            vec2 cr = crevasse(vMW, vMN, mPx) * smoothstep(0.35, 0.75, A.g) * (1.0 - piste);
            float vive = smoothstep(0.93, 0.80, up) * (0.35 + 0.65 * n2); // glace vive des ruptures de pente
            vec3 ice = mix(snowC, vec3(0.46, 0.62, 0.74) * (0.75 + 0.5 * mCreux), vive * 0.8);
            col = mix(col, ice, A.g * (0.55 + 0.45 * hold));
            col = mix(col, vec3(0.035, 0.115, 0.19), cr.x * 0.92); col = mix(col, vec3(0.90, 0.93, 0.96), cr.y * 0.55);
          }
          col = mix(col, vec3(0.20, 0.27, 0.28), B.b); // eau (le ruban d'eau passe dessus de près)
          diffuseColor.rgb = col;
          mLumV = mLum(vMW);
          mSnowK = clamp(snow, 0.0, 1.0) * (1.0 - A.g * 0.5) * (1.0 - B.b) * (1.0 - forest);
          mPisteK = piste;
          // EMPREINTE DU PIXEL au sol (m) : tout le détail fin s'efface dès qu'il passe sous le pixel (les « bandes noires » de Polo, 18/12/2026)
          mFin = 1.0 - smoothstep(0.05, 0.2, mPx);
          // cristaux qui scintillent au soleil (de près, selon l'angle de vue)
          vec3 Vw = normalize(uCamW - vMW);
          // cases d'environ 3 pixels quelle que soit la distance (puissances de 2 :
          // le semis ne nage pas), éteintes en vue rasante où elles s'étirent
          float lvl = exp2(floor(log2(220.0 / max(mDist, 0.6))));
          vec2 cellS = floor(vMW.xz * lvl);
          float h1 = mH(cellS + lvl), h2 = mH(cellS + 71.3 + lvl);
          float ph = fract(h1 + dot(Vw, vec3(h2 * 7.0 + 3.0, 5.0, 9.0 - h2 * 6.0)) * 2.2);
          vec2 inC = fract(vMW.xz * lvl) - 0.5;
          float spk = smoothstep(0.965, 1.0, ph) * step(0.72, h2) * smoothstep(0.5, 0.15, length(inC)) * (1.0 - smoothstep(18.0, 60.0, mDist)) * smoothstep(0.06, 0.3, abs(Vw.y)) * mFin;
          mExtra = vec3(1.0, 0.96, 0.88) * spk * mSnowK * mLumV.r * uDayK * 0.9;
          // les hautes neiges encore au soleil s'embrasent quand la vallée est déjà dans l'ombre
          mExtra += vec3(1.0, 0.42, 0.26) * glow * mSnowK * mLumV.r * 0.22;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          if (mSnowK > 0.02) { // (pentes déjà fondues selon la taille du pixel)
            vec3 nW = normalize(vMN / max(vMN.y, 0.25) - vec3(mPente.x, 0.0, mPente.y) * mSnowK);
            normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          }
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mExtra;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LUM_LIGHTS}${SOLEIL_NEIGE('mSnowK * (1.0 - uGlowK * 0.7)')}`);
  };

  // ---------- carreaux de terrain
  const NT = Math.ceil((2 * half) / TILE);
  const T0 = -NT * TILE / 2;
  const terrain = new THREE.Group();
  terrain.name = 'montagne-terrain';
  scene.add(terrain);
  const normalAt = (x, z, e) => {
    const nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e);
    const l = Math.hypot(nx, 2 * e, nz);
    return [nx / l, (2 * e) / l, nz / l];
  };
  function tileGeometry(ti, tj, step) {
    const x0 = T0 + ti * TILE, z0 = T0 + tj * TILE, m = Math.round(TILE / step);
    const nv = (m + 1) * (m + 1);
    const nSk = 4 * m * 2; // jupes
    const pos = new Float32Array((nv + 4 * (m + 1)) * 3), nor = new Float32Array(pos.length);
    let k = 0;
    for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) {
      const x = x0 + i * step, z = z0 + j * step, y = H(x, z), n = normalAt(x, z, Math.max(20, step / 2));
      pos.set([x, y, z], k * 3); nor.set(n, k * 3); k++;
    }
    const idx = [];
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const a = j * (m + 1) + i, b = a + 1, d = a + m + 1, c = d + 1;
      idx.push(a, c, b, a, d, c);
    }
    // jupes : un rang de sommets 60 m plus bas sous chaque bord
    const edges = [
      [...Array(m + 1).keys()].map((i) => i), // nord (j = 0)
      [...Array(m + 1).keys()].map((i) => m * (m + 1) + i), // sud
      [...Array(m + 1).keys()].map((j) => j * (m + 1)), // ouest
      [...Array(m + 1).keys()].map((j) => j * (m + 1) + m), // est
    ];
    for (const e of edges) {
      const base = k;
      for (const v of e) {
        pos.set([pos[v * 3], pos[v * 3 + 1] - (Math.max(Math.abs(pos[v * 3]), Math.abs(pos[v * 3 + 2])) > half - 1 ? 8 : SKIRT), pos[v * 3 + 2]], k * 3); // (au bord du massif, les Alpes prennent la suite)
        nor.set([nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]], k * 3);
        k++;
      }
      for (let q = 0; q < e.length - 1; q++) {
        const a = e[q], b = e[q + 1], a2 = base + q, b2 = base + q + 1;
        idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2); // deux faces : jupe visible des deux côtés
      }
    }
    void nSk;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  const tiles = [];
  for (let tj = 0; tj < NT; tj++) for (let ti = 0; ti < NT; ti++) {
    const t = { ti, tj, cx: T0 + (ti + 0.5) * TILE, cz: T0 + (tj + 0.5) * TILE, lod: -1, mesh: null, geos: [] };
    tiles.push(t);
  }
  voilerAir(groundMat); // (survolé : le même air que les Alpes autour, alpes.js)
  // En vol, une rangée entière de carreaux change de finesse d'un coup (quelques millisecondes chacun) : faits un peu par
  // image, au plus près d'abord ; en attendant, l'ancienne finesse reste affichée (27/12/2026)
  let aRaffiner = [], fines = [];
  function raffiner(ms) { const t0 = performance.now(); while (aRaffiner.length && performance.now() - t0 < ms) { const t = aRaffiner.shift(); if (t.veut !== t.lod) setLod(t, t.veut); } }
  function setLod(t, lod) {
    if (t.lod === lod) return;
    if (!t.geos[lod]) t.geos[lod] = tileGeometry(t.ti, t.tj, LODS[lod]);
    if (!t.mesh) {
      t.mesh = new THREE.Mesh(t.geos[lod], groundMat);
      t.mesh.receiveShadow = true;
      t.mesh.userData.montagne = 1;
      terrain.add(t.mesh);
    } else t.mesh.geometry = t.geos[lod];
    t.lod = lod;
    // la finesse la plus fine ne se garde que sur les 140 derniers carreaux qui l'ont eue
    if (lod === 0) { const i = fines.indexOf(t); if (i >= 0) fines.splice(i, 1); fines.push(t); if (fines.length > 140) { const k = fines.findIndex((u) => u.lod !== 0); if (k >= 0) { const [u] = fines.splice(k, 1); u.geos[0].dispose(); u.geos[0] = null; } } }
  }
  const camPos = () => ctx.camera?.position ?? new THREE.Vector3();
  const updateTiles = (cx, cz, tout = false) => {
    const haut = ctx.alpes?.enVol ? Math.max(0, camPos().y - H(cx, cz) - 300) : 0; // (vu de haut, le pas de 40 m suffit)
    for (const t of tiles) {
      const d = Math.max(0, Math.hypot(t.cx - cx, t.cz - cz, haut) - TILE * 0.7);
      t.veut = d < LOD_D[0] ? 0 : d < LOD_D[1] ? 1 : 2; t.d = d;
    }
    aRaffiner = tiles.filter((t) => t.veut !== t.lod).sort((a, b) => a.d - b.d); if (tout) raffiner(Infinity);
  };
  updateTiles(0, 0, true);
  let lastTile = new THREE.Vector2(0, 0);
  ctx.updatables.push(() => {
    const p = camPos();
    if (Math.hypot(p.x - lastTile.x, p.z - lastTile.y) > (ctx.alpes?.enVol ? 400 : 120)) { const saut = Math.hypot(p.x - lastTile.x, p.z - lastTile.y) > 3000; lastTile.set(p.x, p.z); updateTiles(p.x, p.z, saut && !ctx.alpes?.enVol); }
    if (aRaffiner.length) raffiner(ctx.alpes?.enVol ? 4 : 6);
  });

  await pause('L’horizon des Alpes…', 74);
  // ---------- horizon : grille lointaine, trouée sous le monde fin
  {
    const G = far, n = G.n, step = 1;
    const pos = [], nor = [], idx = [], map = new Int32Array(n * n).fill(-1);
    const inner = half - G.res; // le monde fin recouvre l'intérieur
    for (let j = 0; j < n; j += step) for (let i = 0; i < n; i += step) {
      const x = -G.half + i * G.res, z = -G.half + j * G.res;
      map[j * n + i] = pos.length / 3;
      const inside = Math.abs(x) < inner && Math.abs(z) < inner;
      pos.push(x, Hf(x, z) - (inside ? 30 : 0), z);
      const nx = Hf(x - G.res, z) - Hf(x + G.res, z), nz = Hf(x, z - G.res) - Hf(x, z + G.res), l = Math.hypot(nx, 2 * G.res, nz);
      nor.push(nx / l, (2 * G.res) / l, nz / l);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const x = -G.half + (i + 0.5) * G.res, z = -G.half + (j + 0.5) * G.res;
      if (Math.abs(x) < inner - G.res && Math.abs(z) < inner - G.res) continue;
      const a = map[j * n + i], b = map[j * n + i + 1], d = map[(j + 1) * n + i], c = map[(j + 1) * n + i + 1];
      idx.push(a, c, b, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, groundMat);
    m.name = 'montagne-horizon';
    m.frustumCulled = false;
    // jamais découpé en tuiles de ville (render/tiles.js) : elles sont
    // masquées au-delà de la portée de vue, l'horizon disparaissait
    m.userData.noTile = 1;
    scene.add(m);
  }

  await pause('Les chalets…', 78);
  // ---------- chalets
  const win = windowTextures();
  const bMat = snowPatch(new THREE.MeshLambertMaterial({
    vertexColors: true, map: win.map, emissive: 0xffffff, emissiveMap: win.emissive, emissiveIntensity: 0,
  }), snowU, lum, { planks: true });
  const bTiles = new Map(); // carreau → tampons
  const bucket = (x, z) => {
    const k = Math.floor((x - T0) / TILE) + Math.floor((z - T0) / TILE) * 1000;
    let b = bTiles.get(k);
    if (!b) bTiles.set(k, (b = { pos: [], nor: [], col: [], uv: [], cx: 0, cz: 0, n: 0 }));
    return b;
  };
  const STONE = [0.72, 0.69, 0.64], PLASTER = [0.86, 0.84, 0.78], WOOD = [0.42, 0.27, 0.15], WOOD2 = [0.55, 0.36, 0.2];
  const ROOF = [0.30, 0.30, 0.32], ROOF2 = [0.36, 0.25, 0.20], SOCLE = [0.5, 0.48, 0.45], NEIGE = [0.95, 0.97, 1.0], RAMBARDE = [0.34, 0.21, 0.11];
  const hiver = season === 'hiver';
  // enduits du bourg : crèmes, ocre pâle, rose saumon, gris bleuté (ils étaient tous du même blanc cassé)
  const PLASTERS = [[0.86, 0.84, 0.78], [0.90, 0.84, 0.68], [0.88, 0.77, 0.68], [0.79, 0.83, 0.86], [0.92, 0.90, 0.86], [0.84, 0.79, 0.64], [0.82, 0.86, 0.78]];
  const ARDOISE = [0.33, 0.35, 0.40];
  const DALLE = [0.34, 0.33, 0.33];
  const fumees = []; // [x, y, z] des souches de cheminée qui fument
  let nB = 0;
  for (const b of data.buildings ?? []) {
    const p = b.p;
    if (p.length < 6) continue;
    let cx = 0, cz = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.length; i += 2) { cx += p[i]; cz += p[i + 1]; const y = H(p[i], p[i + 1]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    cx /= p.length / 2; cz /= p.length / 2;
    if (Math.abs(cx) > half - 50 || Math.abs(cz) > half - 50) continue;
    if (data.ville === 'chamonix' && Math.hypot(cx - 1390, cz - 4990) < 130) continue; // (sommet de l'aiguille du Midi : aiguilleMidi.js)
    if (toitDeQuai(data, b)) continue; // (marquises des gares : garesCham.js)
    const r = minRect(p);
    // murs, passages couverts et auvents tagués building : pas de chalet
    if (!r || Math.min(r.a1 - r.a0, r.b1 - r.b0) < 3.5 || r.area < 16) continue;
    const B = bucket(cx, cz);
    const h = Math.min(b.h ?? 8, 40);
    // chalet adossé à la pente : le toit reste au-dessus du sol côté amont
    // (sinon la pente le recouvrait : « des chalets sans toit », Polo)
    const y0 = lo - 0.6, eave = Math.max(lo + h, hi + 2.6);
    const hb = hash(Math.round(cx * 7), Math.round(cz * 7));
    const upperWood = h <= 14 && hb > 0.15;
    // murs : rez en pierre / enduit, étages en bois (chalet) ou enduit
    // contour sans doublons ni point de fermeture : ShapeUtils les supporte
    // mal (toits plats absents ou troués, retour de Polo du 18/12/2026)
    const ring = [];
    for (let i = 0; i < p.length; i += 2) {
      const q = ring.at(-1);
      if (!q || Math.hypot(q[0] - p[i], q[1] - p[i + 1]) > 0.05) ring.push([p[i], p[i + 1]]);
    }
    while (ring.length > 3 && Math.hypot(ring[0][0] - ring.at(-1)[0], ring[0][1] - ring.at(-1)[1]) <= 0.05) ring.pop();
    let area = 0;
    for (let i = 0; i < ring.length; i++) { const [a, c] = ring[i], [d, e] = ring[(i + 1) % ring.length]; area += a * e - d * c; }
    const ccw = area > 0;
    // socle de pierre aveugle sous le rez quand le terrain plonge (gare du
    // Brévent : 30 m de fenêtres au-dessus du vide) : les étages partent du haut
    const base = Math.max(lo, eave - h);
    // GRANDS IMMEUBLES DU BOURG (hôtels, résidences : plan en L / U ou plus de
    // 900 m², au moins 9 m, sol « bourg ») : rez-de-chaussée de boutiques dessiné
    // par le shader (u décalé de 1 000), étages enduits, comble d'ardoise
    const plat = Math.abs(area) / 2 < 0.8 * r.area || r.area > 900;
    // (boutiques : aussi les grands chalets du cœur du bourg, à moins de 900 m du centre)
    const hotel = h >= 8 && (landAt(cx, cz)?.town ?? 0) > 0.3 && ((plat && h >= 9) || (r.area > 220 && Math.hypot(cx, cz) < 900));
    // (+ 256 cellules × style de l'immeuble : volets, balcons — lu par le shader)
    const styleK = Math.floor(hash(Math.round(cx * 5) + 3, Math.round(cz * 5) + 9) * 8);
    const uB = hotel ? (1000 + 256 * styleK) * 2.6 : 0;
    const enduit = PLASTERS[Math.floor(hash(Math.round(cx * 3) + 11, Math.round(cz * 3) + 5) * PLASTERS.length)];
    const split = base + (hotel ? 2.8 : Math.min(3.2, h * 0.45));
    const comble = hotel && plat && eave - split > 6.5 ? eave - 2.8 : eave;
    const wall = (ax, az, bx, bz, ya, yb, col, uOff) => {
      const L = Math.hypot(bx - ax, bz - az);
      let nx = (bz - az) / L, nz = -(bx - ax) / L;
      if (!ccw) { nx = -nx; nz = -nz; }
      const plain = uOff < 0;
      const u0 = plain ? 0.02 : (uOff + uB) / 2.6, u1 = plain ? 0.02 : (uOff + uB + L) / 2.6, v0 = plain ? 0.02 : (ya - base) / 2.8, v1 = plain ? 0.02 : (yb - base) / 2.8;
      const P = [[ax, ya, az, u0, v0], [bx, ya, bz, u1, v0], [bx, yb, bz, u1, v1], [ax, ya, az, u0, v0], [bx, yb, bz, u1, v1], [ax, yb, az, u0, v1]];
      const order = ccw ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
      for (const o of order) {
        const q = P[o];
        B.pos.push(q[0], q[1], q[2]); B.nor.push(nx, 0, nz); B.col.push(...col); B.uv.push(q[3], q[4]);
      }
    };
    let uAcc = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.2) continue;
      // le rez (fenêtres comprises) puis l'étage
      if (base > lo + 0.5) wall(ax, az, bx, bz, y0, base, SOCLE, -1);
      wall(ax, az, bx, bz, base > lo + 0.5 ? base : y0, split, hotel ? enduit : hb > 0.5 ? STONE : enduit, uAcc);
      wall(ax, az, bx, bz, split, comble, upperWood ? (hb > 0.6 ? WOOD : WOOD2) : enduit, uAcc);
      if (comble < eave) wall(ax, az, bx, bz, comble, eave, ARDOISE, uAcc);
      // BALCONS FILANTS EN VOLUME (style 0 mod 4) : dalle en saillie de 85 cm et
      // garde-corps de bois à chaque étage — le shader ne les peint plus à plat
      if (hotel && styleK % 4 === 0 && L > 3) {
        let nx = (bz - az) / L, nz = -(bx - ax) / L;
        if (!ccw) { nx = -nx; nz = -nz; }
        const D = 0.85, RH = 0.95, TH = 0.12, ox = nx * D, oz = nz * D;
        const q2 = (a, b2, c2, d, col) => {
          const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]];
          let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
          for (const [seq, sg] of [[[a, b2, c2, a, c2, d], 1], [[a, c2, b2, a, d, c2], -1]]) for (const v of seq) { B.pos.push(...v); B.nor.push(n[0] * sg, n[1] * sg, n[2] * sg); B.col.push(...col); B.uv.push(0.02, 0.02); }
        };
        for (let yf = split; yf + 1.6 < comble; yf += 2.8) {
          q2([ax, yf, az], [bx, yf, bz], [bx + ox, yf, bz + oz], [ax + ox, yf, az + oz], DALLE);
          q2([ax + ox, yf - TH, az + oz], [bx + ox, yf - TH, bz + oz], [bx + ox, yf + RH, bz + oz], [ax + ox, yf + RH, az + oz], RAMBARDE);
          q2([ax, yf - TH, az], [ax + ox, yf - TH, az + oz], [ax + ox, yf + RH, az + oz], [ax, yf + RH, az], RAMBARDE);
          q2([bx, yf - TH, bz], [bx + ox, yf - TH, bz + oz], [bx + ox, yf + RH, bz + oz], [bx, yf + RH, bz], RAMBARDE);
          // lisse (dessus : la neige s'y pose)
          q2([ax + ox * 0.9, yf + RH, az + oz * 0.9], [bx + ox * 0.9, yf + RH, bz + oz * 0.9], [bx + ox * 1.06, yf + RH, bz + oz * 1.06], [ax + ox * 1.06, yf + RH, az + oz * 1.06], RAMBARDE);
        }
      }
      uAcc += L;
      ctx.colliders.push({ minX: Math.min(ax, bx) - 0.3, maxX: Math.max(ax, bx) + 0.3, minZ: Math.min(az, bz) - 0.3, maxZ: Math.max(az, bz) + 0.3, minY: y0, maxY: eave + 1, seg: [ax, az, bx, bz] });
    }
    // toit plat (terrasse) pour les grands volumes et les plans en L / U : un
    // toit à deux pans sur leur rectangle couvrirait les cours et les rues
    if (Math.abs(area) / 2 < 0.8 * r.area || r.area > 900) {
      const pts = ring.map(([x, z]) => new THREE.Vector2(x, z));
      const tris = THREE.ShapeUtils.triangulateShape(pts, []);
      const yr = eave + 0.15 + (hiver ? 0.38 : 0);
      if (hiver) for (let i = 0; i < ring.length; i++) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length]; if (Math.hypot(bx - ax, bz - az) > 0.2) wall(ax, az, bx, bz, eave, yr, NEIGE, -1); }
      for (const [a, b2, c] of tris) {
        for (const k of [a, c, b2]) { B.pos.push(pts[k].x, yr, pts[k].y); B.nor.push(0, 1, 0); B.col.push(...ROOF); B.uv.push(0.02, 0.02); }
      }
      // le sens des triangles dépend du sens du contour : on vérifie le premier
      const n0 = B.pos.length - tris.length * 9;
      if (tris.length) {
        const P = B.pos, ax = P[n0], az = P[n0 + 2], bx = P[n0 + 3], bz = P[n0 + 5], cx2 = P[n0 + 6], cz2 = P[n0 + 8];
        const ny = (bz - az) * (cx2 - ax) - (bx - ax) * (cz2 - az); // composante y de (b−a)×(c−a)
        if (ny < 0) for (let t = n0; t < P.length; t += 9) for (let q = 0; q < 3; q++) { const tmp = P[t + 3 + q]; P[t + 3 + q] = P[t + 6 + q]; P[t + 6 + q] = tmp; }
      }
      B.cx += cx; B.cz += cz; B.n++;
      nB++;
      continue;
    }
    // toit à deux pans sur le rectangle minimal, débord de 0,8 m
    const o = 0.8;
    const along = r.a1 - r.a0 >= r.b1 - r.b0; // faîtage sur le grand côté
    const ux = r.ux, uz = r.uz, vx = -r.uz, vz = r.ux;
    const A0 = r.a0 - o, A1 = r.a1 + o, B0 = r.b0 - o, B1 = r.b1 + o;
    const P = (a, bb) => [a * ux + bb * vx, a * uz + bb * vz];
    const span = along ? (r.b1 - r.b0) / 2 : (r.a1 - r.a0) / 2;
    const rise = Math.min(span * 0.5, 6);
    const ridge = eave + rise;
    const rc = hb > 0.75 ? ROOF2 : ROOF;
    const ctrAB = P((r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2), ctr = [ctrAB[0], eave - 1.5, ctrAB[1]];
    const tri = (q, cc) => {
      const [a, b2, c] = q;
      const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      let l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
      let pts = [a, b2, c];
      // face tournée vers l'extérieur (pans et pignons) : depuis le cœur du volume
      const gx = (a[0] + b2[0] + c[0]) / 3 - ctr[0], gy = (a[1] + b2[1] + c[1]) / 3 - ctr[1], gz = (a[2] + b2[2] + c[2]) / 3 - ctr[2];
      if (n[0] * gx + n[1] * gy + n[2] * gz < 0) { pts = [a, c, b2]; n = n.map((v) => -v); }
      for (const v of pts) { B.pos.push(...v); B.nor.push(...n); B.col.push(...cc); B.uv.push(0.02, 0.02); }
    };
    if (along) {
      const [a, bq] = [A0, A1];
      const c0 = P(a, B0), c1 = P(bq, B0), c2 = P(bq, B1), c3 = P(a, B1), m0 = P(a, (B0 + B1) / 2), m1 = P(bq, (B0 + B1) / 2);
      const e = eave - 0.25;
      const V = (xy, y) => [xy[0], y, xy[1]];
      tri([V(c0, e), V(m1, ridge), V(c1, e)], rc); tri([V(c0, e), V(m0, ridge), V(m1, ridge)], rc);
      tri([V(c3, e), V(c2, e), V(m1, ridge)], rc); tri([V(c3, e), V(m1, ridge), V(m0, ridge)], rc);
      // pignons (bois)
      tri([V(c0, e), V(c3, e), V(m0, ridge)], WOOD); tri([V(c1, e), V(m1, ridge), V(c2, e)], WOOD);
    } else {
      const c0 = P(A0, B0), c1 = P(A1, B0), c2 = P(A1, B1), c3 = P(A0, B1), m0 = P((A0 + A1) / 2, B0), m1 = P((A0 + A1) / 2, B1);
      const e = eave - 0.25;
      const V = (xy, y) => [xy[0], y, xy[1]];
      tri([V(c0, e), V(m0, ridge), V(m1, ridge)], rc); tri([V(c0, e), V(m1, ridge), V(c3, e)], rc);
      tri([V(c1, e), V(m1, ridge), V(m0, ridge)], rc); tri([V(c1, e), V(c2, e), V(m1, ridge)], rc);
      tri([V(c0, e), V(m0, ridge), V(c1, e)], WOOD); tri([V(c3, e), V(c2, e), V(m1, ridge)], WOOD);
    }
    // NEIGE EN ÉPAISSEUR (hiver) : une couche de 40 cm posée sur les deux
    // pans, avec ses rives blanches (égouts et rives de pignon)
    {
      const V = (xy, y) => [xy[0], y, xy[1]];
      const e = eave - 0.25, t = hiver ? 0.32 + hb * 0.22 : 0;
      const c = along ? [P(A0, B0), P(A1, B0), P(A1, B1), P(A0, B1)] : [P(A0, B0), P(A0, B1), P(A1, B1), P(A1, B0)];
      const m = along ? [P(A0, (B0 + B1) / 2), P(A1, (B0 + B1) / 2)] : [P((A0 + A1) / 2, B0), P((A0 + A1) / 2, B1)];
      // c0-c1 et c3-c2 = égouts, m0-m1 = faîtage (c0, c3 du côté de m0)
      const quad = (a, b2, c2, d, col) => { tri([a, b2, c2], col); tri([a, c2, d], col); };
      if (t) {
        const save = ctr[1]; ctr[1] = eave - 1.5;
        quad(V(c[0], e + t), V(c[1], e + t), V(m[1], ridge + t), V(m[0], ridge + t), NEIGE);
        quad(V(c[3], e + t), V(c[2], e + t), V(m[1], ridge + t), V(m[0], ridge + t), NEIGE);
        quad(V(c[0], e), V(c[1], e), V(c[1], e + t), V(c[0], e + t), NEIGE);
        quad(V(c[3], e), V(c[2], e), V(c[2], e + t), V(c[3], e + t), NEIGE);
        for (const [p0, p1] of [[c[0], m[0]], [c[3], m[0]], [c[1], m[1]], [c[2], m[1]]]) quad(V(p0, e), V(p1, ridge), V(p1, ridge + t), V(p0, e + t), NEIGE);
        ctr[1] = save;
      }
      // BALCON de bois sous le pignon le plus dégagé (côté aval), chalets à étage de bois
      const gw = along ? r.b1 - r.b0 : r.a1 - r.a0;
      if (upperWood && gw > 5 && eave - split > 2.3) {
        // les deux pignons : milieu de la façade, direction sortante
        const gA = along ? [P(r.a0, (r.b0 + r.b1) / 2), [-ux, -uz]] : [P((r.a0 + r.a1) / 2, r.b0), [-vx, -vz]];
        const gB = along ? [P(r.a1, (r.b0 + r.b1) / 2), [ux, uz]] : [P((r.a0 + r.a1) / 2, r.b1), [vx, vz]];
        const [g0, gd] = H(gA[0][0] + gA[1][0] * 4, gA[0][1] + gA[1][1] * 4) <= H(gB[0][0] + gB[1][0] * 4, gB[0][1] + gB[1][1] * 4) ? gA : gB;
        const sx = -gd[1], sz = gd[0], hw = gw / 2 - 0.35, dp = 1.05, yb = split + 0.05, th = 0.14, rh = 0.95;
        const at = (s, o2, y) => [g0[0] + sx * s + gd[0] * o2, y, g0[1] + sz * s + gd[1] * o2];
        const both = (a, b2, c2, d, col) => {
          const n = (() => { const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]]; const v = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...v) || 1; return v.map((q2) => q2 / l); })();
          for (const [seq, sg] of [[[a, b2, c2, a, c2, d], 1], [[a, c2, b2, a, d, c2], -1]]) for (const v of seq) { B.pos.push(...v); B.nor.push(n[0] * sg, n[1] * sg, n[2] * sg); B.col.push(...col); B.uv.push(0.02, 0.02); }
        };
        both(at(-hw, 0, yb), at(hw, 0, yb), at(hw, dp, yb), at(-hw, dp, yb), WOOD); // plancher (dessus / dessous)
        both(at(-hw, dp, yb - th), at(hw, dp, yb - th), at(hw, dp, yb + rh), at(-hw, dp, yb + rh), RAMBARDE); // garde-corps
        both(at(-hw, 0, yb - th), at(-hw, dp, yb - th), at(-hw, dp, yb + rh), at(-hw, 0, yb + rh), RAMBARDE);
        both(at(hw, 0, yb - th), at(hw, dp, yb - th), at(hw, dp, yb + rh), at(hw, 0, yb + rh), RAMBARDE);
      }
    }
    // SOUCHE DE CHEMINÉE près du faîtage (2 chalets sur 3) ; une sur deux fume
    {
      const hc = hash(Math.round(cx * 9) + 31, Math.round(cz * 9) + 17);
      if (hc < 0.66 && r.area < 1600) {
        const m0 = along ? P(A0, (B0 + B1) / 2) : P((A0 + A1) / 2, B0), m1 = along ? P(A1, (B0 + B1) / 2) : P((A0 + A1) / 2, B1);
        const k = 0.28 + hc * 0.5, qx = m0[0] + (m1[0] - m0[0]) * k, qz = m0[1] + (m1[1] - m0[1]) * k;
        const dx = (m1[0] - m0[0]), dz = (m1[1] - m0[1]), dl = Math.hypot(dx, dz) || 1, ex = dx / dl * 0.45, ez = dz / dl * 0.45;
        const y0c = ridge - 0.9, y1c = ridge + 1.7;
        const c4 = [[qx - ex + ez, qz - ez - ex], [qx + ex + ez, qz + ez - ex], [qx + ex - ez, qz + ez + ex], [qx - ex - ez, qz - ez + ex]];
        const save = [ctr[0], ctr[1], ctr[2]]; ctr[0] = qx; ctr[1] = (y0c + y1c) / 2; ctr[2] = qz;
        for (let i = 0; i < 4; i++) { const a = c4[i], b2 = c4[(i + 1) % 4]; tri([[a[0], y0c, a[1]], [b2[0], y0c, b2[1]], [b2[0], y1c, b2[1]]], STONE); tri([[a[0], y0c, a[1]], [b2[0], y1c, b2[1]], [a[0], y1c, a[1]]], STONE); }
        ctr[1] = y0c;
        tri([[c4[0][0], y1c, c4[0][1]], [c4[1][0], y1c, c4[1][1]], [c4[2][0], y1c, c4[2][1]]], STONE); tri([[c4[0][0], y1c, c4[0][1]], [c4[2][0], y1c, c4[2][1]], [c4[3][0], y1c, c4[3][1]]], STONE);
        ctr[0] = save[0]; ctr[1] = save[1]; ctr[2] = save[2];
        if (hc < 0.34) fumees.push([qx, y1c + 0.1, qz]);
      }
    }
    B.cx += cx; B.cz += cz; B.n++;
    nB++;
  }
  const bMeshes = [];
  for (const B of bTiles.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, bMat);
    m.castShadow = m.receiveShadow = true;
    m.name = 'chalets';
    m.userData.c = [B.cx / B.n, B.cz / B.n];
    scene.add(m);
    bMeshes.push(m);
    ctx.taggables?.push(m);
  }

  await pause('Les routes et l’Arve…', 82);
  // ---------- routes drapées (par carreau, cachées au loin)
  const rBuckets = new Map();
  const rb = (x, z) => {
    const k = Math.floor((x - T0) / TILE) + Math.floor((z - T0) / TILE) * 1000;
    let b = rBuckets.get(k);
    if (!b) rBuckets.set(k, (b = { pos: [], col: [], c: [T0 + (Math.floor((x - T0) / TILE) + 0.5) * TILE, T0 + (Math.floor((z - T0) / TILE) + 0.5) * TILE] }));
    return b;
  };
  const ASPH_W = [0.115, 0.118, 0.13], BANK = [0.80, 0.83, 0.88];
  const ASPH = [0.17, 0.17, 0.18], DIRT = [0.45, 0.40, 0.33], DIRT_W = [0.82, 0.84, 0.88];
  const ribbon = (p, w, col, lift, flat, bank) => {
    // rééchantillonné tous les 8 m, posé sur le relief
    const pts = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.ceil(L / 8));
      for (let s = 0; s < n; s++) pts.push([ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n]);
    }
    pts.push([p[p.length - 2], p[p.length - 1]]);
    const yA = flat ? H(pts[0][0], pts[0][1]) : 0, yB = flat ? H(pts.at(-1)[0], pts.at(-1)[1]) : 0;
    // en travers : chaussée seule, ou chaussée + deux accotements qui passent
    // en dégradé de l'enrobé mouillé à la neige repoussée par le chasse-neige
    // (route des Alpes : chaussée pleine largeur, puis 2,4 m de fondu vers la neige)
    const bIn = data.ville === 'route' ? -0.15 : 0.8, bOut = data.ville === 'route' ? 2.4 : 0.7;
    const cross = bank ? [[-(w / 2 + bOut), bank], [-(w / 2 - bIn), col], [w / 2 - bIn, col], [w / 2 + bOut, bank]] : [[-w / 2, col], [w / 2, col]];
    // travers en ONGLET : deux tronçons voisins partagent EXACTEMENT les mêmes
    // sommets (chacun le sien : la neige perçait en fines lignes blanches à chaque raccord)
    const N = pts.map((q, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const u = (e, f) => { const x = f[0] - e[0], z = f[1] - e[1], l = Math.hypot(x, z); return l > 0.01 ? [x / l, z / l] : null; };
      const d0 = u(a, q) ?? u(q, b) ?? [1, 0], d1 = u(q, b) ?? d0;
      let x = -(d0[1] + d1[1]), z = d0[0] + d1[0];
      const l = Math.hypot(x, z);
      if (l < 0.6) return [-d1[1], d1[0]]; // (demi-tour : pas d'onglet)
      x /= l; z /= l;
      const k = 1 / Math.max(0.7, -d1[1] * x + d1[0] * z);
      return [x * k, z * k];
    });
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.05) continue;
      const [nx, nz] = N[i], [mx, mz] = N[i + 1];
      const Y = (x, z, t) => (flat ? yA + (yB - yA) * t : H(x, z)) + lift;
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
      const B = rb((ax + bx) / 2, (az + bz) / 2);
      for (let c = 0; c + 1 < cross.length; c++) {
        const [o0, c0] = cross[c], [o1, c1] = cross[c + 1];
        const q = [[ax + nx * o0, az + nz * o0, t0, c0], [ax + nx * o1, az + nz * o1, t0, c1], [bx + mx * o1, bz + mz * o1, t1, c1], [bx + mx * o0, bz + mz * o0, t1, c0]];
        for (const k of [0, 2, 1, 0, 3, 2]) { const [x, z, t, cc] = q[k]; B.pos.push(x, Y(x, z, t), z); B.col.push(...cc); }
      }
    }
  };
  // LA CHAUSSÉE EST LE SOL : le ruban est posé 14 à 17 cm au-dessus du relief,
  // les roues (et les pieds) s'y enfonçaient d'autant. Index par cases de 32 m.
  const chaussees = new Map(), CASE = 32;
  const LIFT = data.ville === 'route' ? 0.165 : 0.14;
  const indexer = (p, hw) => {
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = [p[i], p[i + 1], p[i + 2], p[i + 3], hw], m = hw + 0.4;
      for (let a = Math.floor((Math.min(s[0], s[2]) - m) / CASE); a <= Math.floor((Math.max(s[0], s[2]) + m) / CASE); a++)
        for (let c = Math.floor((Math.min(s[1], s[3]) - m) / CASE); c <= Math.floor((Math.max(s[1], s[3]) + m) / CASE); c++) {
          const k = a * 65536 + c;
          (chaussees.get(k) ?? chaussees.set(k, []).get(k)).push(s);
        }
    }
  };
  const surChaussee = (x, z) => {
    const l = chaussees.get(Math.floor(x / CASE) * 65536 + Math.floor(z / CASE));
    let best = 0;
    if (l) for (const [ax, az, bx, bz, hw] of l) {
      const ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
      const k = (hw + 0.4 - Math.hypot(x - ax - ux * t, z - az - uz * t)) / 0.4; // (bord adouci sur 40 cm)
      if (k > best) { best = k; if (k >= 1) return LIFT; }
    }
    return best * LIFT;
  };
  ctx.terrainHeight = (x, z) => H(x, z) + surChaussee(x, z);
  for (const r of data.roads ?? []) {
    if (r.t) continue;
    if (!r.s && !r.b) indexer(r.p, (r.w >= 8 ? 8.5 : r.w >= 7 ? 7 : r.w >= 5.5 ? 6 : r.w >= 4.5 ? 4.5 : 3.2) / 2 + (hiver ? (data.ville === 'route' ? 2.4 : 0.7) : 0));
    // l'hiver, plus haut que les alpages, un sentier est sous la neige (la voie normale du Mont Blanc sortait en ruban bleu)
    if (r.s && hiver && H(r.p[0], r.p[1]) + H(r.p.at(-2), r.p.at(-1)) > 3800) continue;
    const w = r.s ? 1.6 : r.w >= 8 ? 8.5 : r.w >= 7 ? 7 : r.w >= 5.5 ? 6 : r.w >= 4.5 ? 4.5 : 3.2;
    ribbon(r.p, w, r.s ? (season === 'hiver' ? DIRT_W : DIRT) : (hiver ? ASPH_W : ASPH), r.s ? 0.1 : LIFT, !!r.b, hiver && !r.s && !r.b ? BANK : null);
  }
  // voies ferrées (Mont-Blanc Express, Montenvers, Tramway du Mont-Blanc) :
  // ballast + bande sombre des traverses et des rails
  for (const r of data.rails ?? []) {
    if (r.t) continue;
    ribbon(r.p, 3.4, [0.36, 0.33, 0.29], 0.16, !!r.b);
    ribbon(r.p, 1.25, [0.16, 0.13, 0.11], 0.2, !!r.b);
  }
  // (double face : selon le sens du tracé le ruban regardait le sol — la route
  // des Alpes n'avait JAMAIS son ruban, seulement la chaussée peinte en dents de scie)
  const rMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  snowPatch(rMat, { value: 0 }, lum); // ombre des versants sur la chaussée aussi (pas de neige)
  if (data.ville === 'chamonix') { // la vieille chaussée s'efface sous la vraie autoroute
    const avantR = rMat.onBeforeCompile; rMat.onBeforeCompile = (sh, r) => { avantR.call(rMat, sh, r); Object.assign(sh.uniforms, MASQ_U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMq;').replace('#include <project_vertex>', '#include <project_vertex>\nvMq = (modelMatrix * vec4(transformed, 1.0)).xz;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMq; ${MASQ_PARS}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (sousAutoroute(vMq)) discard;'); }; rMat.userData.shaderPatch = rMat.onBeforeCompile;
  }
  rMat.customProgramCacheKey = () => 'montagne-route3-' + data.ville; if (hiver && data.ville !== 'route') rueEnneigee(rMat);
  const rMeshes = [];
  for (const B of rBuckets.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, rMat);
    m.receiveShadow = true;
    m.name = 'routes';
    m.userData.c = B.c;
    scene.add(m);
    rMeshes.push(m);
  }
  // l'Arve et les eaux : rubans / surfaces posés sur le relief
  {
    const wPos = [];
    for (const r of data.rivers ?? []) {
      if (r.w < 6) continue;
      const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.1) continue;
        const nx = -(bz - az) / L * r.w / 2, nz = (bx - ax) / L * r.w / 2;
        const v = [[ax - nx, az - nz], [ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz]].map(([x, z]) => [x, H(x, z) + 0.35, z]);
        for (const k of [0, 2, 1, 0, 3, 2]) wPos.push(...v[k]);
      }
    }
    for (const w of data.water ?? []) {
      const pts = [];
      for (let i = 0; i < w.p.length; i += 2) pts.push(new THREE.Vector2(w.p[i], w.p[i + 1]));
      if (pts.length < 3) continue;
      const tris = THREE.ShapeUtils.triangulateShape(pts, []);
      for (const [a, b, c] of tris) for (const k of [a, c, b]) wPos.push(pts[k].x, H(pts[k].x, pts[k].y) + 0.3, pts[k].y);
    }
    if (wPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      g.computeVertexNormals();
      // eau glaciaire de l'Arve : gris-vert laiteux, peu de reflet
      const wm = new THREE.MeshStandardMaterial({ color: 0x6f8a86, roughness: 0.25, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      wm.defines = { NO_SNOW: '' };
      const m = new THREE.Mesh(g, wm);
      m.name = 'eaux';
      scene.add(m);
    }
  }

  await pause('Les forêts d’épicéas…', 86);
  // ---------- épicéas et mélèzes autour de la caméra (sapins.js : en volume de près, en photo au-delà)
  const detailLevel = ctx.detail ?? 'moyen';
  const R1 = detailLevel === 'eleve' ? 520 : detailLevel === 'bas' ? 220 : 380;
  const R2 = detailLevel === 'eleve' ? 2200 : detailLevel === 'bas' ? 900 : 1500;
  const CAP1 = 9000, CAP2 = 40000, sapins = creerSapins(ctx, { scene, saison: season, palier: detailLevel, lum, habiller: (m) => snowPatch(m, { value: 0 }, lum) });
  const nearT = [sapins.loin(0, CAP1, 'epiceas'), sapins.loin(1, CAP1 >> 1, 'melezes')], farT = [sapins.loin(0, CAP2, 'epiceas-loin'), sapins.loin(1, CAP2 >> 1, 'melezes-loin')];
  // MÉLÈZES parmi les épicéas : vert tendre, or l'automne, nus et roux l'hiver (par bouquets, plus nombreux en montant)
  const cT = new THREE.Color(); // (la couleur est dans les rameaux ; ici, la nuance de chacun)
  const estMeleze = (i, j, x, z) => hash(i + 5, j + 11) < (hash(Math.floor(x / 90), Math.floor(z / 90) + 501) > (season === 'hiver' ? 0.56 : 0.62) ? 0.62 : 0.09);
  const teinteArbre = (i, j, mel) => { const v = 0.78 + hash(i + 3, j + 77) * 0.4, w = hash(i + 9, j + 41); return mel ? cT.setRGB(v * (1.02 + w * 0.12), v, v * (0.9 + w * 0.08)) : cT.setRGB(v * (0.94 + w * 0.12), v, v * 0.98); };
  const treeOk = (x, z) => {
    const L = landAt(x, z);
    if (!L || ctx.montagne.sansArbres?.(x, z)) return 0; // (têtes de tunnel de la route des Alpes)
    const y = H(x, z);
    if (y > 2150 || L.glacier > 0.3 || L.rock > 0.5 || L.water > 0.2 || L.town > 0.4 || L.piste > 0.3) return 0;
    const nUp = normalAt(x, z, 6)[1];
    if (nUp < 0.55) return 0;
    const lim = 1 - Math.max(0, (y - 1850) / 300);
    return Math.max(L.forest, 0.03) * lim;
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  // PAR PARCELLES (27/12/2026, à-coups de Polo en Rafale dans la vallée) : toute la forêt à 2 200 m à la ronde était
  // retirée au sort d'un bloc tous les 60 à 220 m — à Mach 1, deux fois par seconde, ~200 000 cases. Chaque parcelle de
  // 16 × 16 cases est calculée UNE fois, gardée, et recopiée ; les nouvelles se font un peu par image, au plus près d'abord.
  let treeAt = new THREE.Vector2(1e9, 1e9), interdit = null;
  const PC = 16, foret = (step, ims, cap, max) => {
    const S = PC * step, gardees = new Map(); let L = [], sale = false, reste = 0, bati = 0;
    const parcelle = (ci, cj) => {
      const M = [], C = [], E = [];
      for (let j = cj * PC; j < (cj + 1) * PC; j++) for (let i = ci * PC; i < (ci + 1) * PC; i++) {
        const hx = hash(i, j), hz = hash(j + 7919, i + 104729), x = (i + hx) * step, z = (j + hz) * step, k = treeOk(x, z);
        if (k <= 0 || hash(i * 3 + 1, j * 5 + 2) > k) continue;
        const sc = 0.75 + hash(i + 31, j + 17) * 0.75;
        m4.compose(v3.set(x, H(x, z) - 0.2, z), q.setFromAxisAngle(Y, hx * 6.28), s3.set(sc, sc * (0.9 + hz * 0.35), sc)); for (let e = 0; e < 16; e++) M.push(m4.elements[e]);
        const e = estMeleze(i, j, x, z), c = teinteArbre(i, j, e); C.push(c.r, c.g, c.b); E.push(e ? 1 : 0);
      }
      return { m: new Float32Array(M), c: new Float32Array(C), mel: new Uint8Array(E), vu: 0 };
    };
    return {
      /** les parcelles à moins de r mètres du point (null si l'une manque encore) */
      autour(x, z, r) { const o = []; for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) { const P = gardees.get(i * 65536 + j); if (!P) return null; o.push(P); } return o; },
      get reste() { return reste; }, get n() { return ims[0].count + ims[1].count; }, vider() { gardees.clear(); L = []; for (const im of ims) im.count = 0; },
      /** parcelles voulues : entre rmin et R du point, des plus proches aux plus lointaines */
      viser(cx, cz, R, rmin) {
        const c0 = Math.floor(cx / S), d0 = Math.floor(cz / S), r = Math.ceil(R / S) + 1; L = [];
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot((c0 + i + 0.5) * S - cx, (d0 + j + 0.5) * S - cz); if (d < R && d >= rmin) L.push([d, c0 + i, d0 + j]); }
        L.sort((u, v) => u[0] - v[0]); sale = true; reste = 1;
      },
      avancer(ms) {
        if (!reste && !sale) return; const t0 = performance.now(); let fait = 0; reste = 0;
        for (const [, i, j] of L) { const cle = i * 65536 + j; if (gardees.has(cle)) continue; if (performance.now() - t0 > ms) { reste++; continue; } gardees.set(cle, parcelle(i, j)); fait++; }
        if (fait) sale = true; if (!sale || (reste && t0 - bati < 250)) return; // (recopiées quatre fois par seconde au plus)
        const n = [0, 0]; sale = false; bati = t0;
        for (const [, i, j] of L) { const P = gardees.get(i * 65536 + j); if (!P) continue; P.vu = t0; for (let k = 0; k < P.mel.length; k++) { const e = P.mel[k], im = ims[e], q = n[e]; if (q >= (e ? cap >> 1 : cap)) continue; const A = im.instanceMatrix.array, B = im.instanceColor.array, o = k * 16, p = q * 16; for (let t = 0; t < 16; t++) A[p + t] = P.m[o + t]; B[q * 3] = P.c[k * 3]; B[q * 3 + 1] = P.c[k * 3 + 1]; B[q * 3 + 2] = P.c[k * 3 + 2]; n[e]++; } }
        ims.forEach((im, e) => { im.count = n[e]; for (const [a, k] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n[e]) * k); a.needsUpdate = true; } });
        if (gardees.size > max) for (const [k, P] of gardees) if (P.vu !== t0) { gardees.delete(k); if (gardees.size <= max * 0.8) break; }
      },
    };
  };
  const pres1 = foret(6.5, nearT, CAP1, 400), loin2 = foret(9.5, farT, CAP2, 2600);
  const plantAround = (cx, cz) => {
    if (interdit !== ctx.montagne.sansArbres) { interdit = ctx.montagne.sansArbres; pres1.vider(); loin2.vider(); sapins.refaire(); }
    pres1.viser(cx, cz, R1, 0); loin2.viser(cx, cz, R2, R1 * 0.92);
  };
  // tronc le plus proche (même tirage que la plantation proche, pas de 6,5 m) :
  // les skieurs s'y cognent (glisse.js) → [x, z, distance] ou null
  ctx.montagne.arbreProche = (x, z, r = 2) => {
    const step = 6.5;
    let best = null;
    for (let j = Math.floor((z - r) / step) - 1; j <= Math.floor((z + r) / step); j++) {
      for (let i = Math.floor((x - r) / step) - 1; i <= Math.floor((x + r) / step); i++) {
        const tx = (i + hash(i, j)) * step, tz = (j + hash(j + 7919, i + 104729)) * step;
        const d = Math.hypot(tx - x, tz - z);
        if (d > r || (best && d >= best[2])) continue;
        const k = treeOk(tx, tz);
        if (k <= 0 || hash(i * 3 + 1, j * 5 + 2) > k) continue;
        best = [tx, tz, d];
      }
    }
    return best;
  };
  ctx.updatables.push(() => {
    const p = camPos();
    // en altitude, la forêt lointaine suffit (rien de proche à planter)
    const hs = p.y - H(p.x, p.z); if (hs > 1500) { if (pres1.n || loin2.n) { for (const im of [...nearT, ...farT]) im.count = 0; treeAt.set(1e9, 1e9); } sapins.image(0, 0, 0, null, false); return; } // (survolé très haut : la forêt peinte suffit)
    const d = Math.hypot(p.x - treeAt.x, p.z - treeAt.y), v = ctx.alpes?.enVol ? ctx.vitesseMonde : null; // (à Mach 1 on plante devant soi)
    if (d > (hs > 250 || v ? 220 : 60) + (v ? Math.hypot(v.x, v.z) * 1.2 : 0)) { treeAt.set(p.x, p.z); plantAround(p.x + (v?.x ?? 0) * 1.2, p.z + (v?.z ?? 0) * 1.2); }
    // (les sapins détaillés, à moins de 60 m de l'œil : à 300 km/h ou de plus haut, leurs photos suffisent — un cinquième de l'image en Rafale)
    const ms = d > 1500 ? 60 : 2.2; pres1.avancer(ms); loin2.avancer(ms); sapins.image(1 / 60, p.x, p.z, () => pres1.autour(p.x, p.z, sapins.rayon), hs < 130 && !(v && Math.hypot(v.x, v.z) > 70)); ctx.montagne.arbres = [pres1.n, loin2.n, sapins.ims[0].count, sapins.ims[1].count]; // (arrivée, téléportation : presque tout de suite)
  });

  // ---------- portée : chalets et routes cachés au loin ; nuit
  const nightU = () => ctx.env?.night ?? 0;
  ctx.updatables.push(() => {
    const p = camPos();
    const hAbove = p.y - H(p.x, p.z);
    const dB = 2600 + hAbove * 3, dR = 1800 + hAbove * 2;
    for (const m of bMeshes) m.visible = Math.hypot(m.userData.c[0] - p.x, m.userData.c[1] - p.z) < dB;
    for (const m of rMeshes) m.visible = Math.hypot(m.userData.c[0] - p.x, m.userData.c[1] - p.z) < dR;
    bMat.emissiveIntensity = Math.max(0, nightU() - 0.25) * 1.2;
    // lumière du massif : œil, alpenglow, ombre des versants refaite par tranches
    U.uCamW.value.copy(p);
    const sd = ctx.env?.sunDir;
    chargerNeige(); JOUR.value = U.uDayK.value = sd ? Math.min(1, Math.max(0, sd.y * 8)) : 1;
    U.uGlowK.value = sd ? Math.min(1, Math.max(0, 1 - Math.abs(sd.y - 0.1) / 0.3)) * U.uDayK.value : 0;
    lum.update(sunNow(), ctx.alpes?.enVol ? 1.2 : 2.5);
  });

  await pause('Les sommets…', 90);
  // ---------- noms des sommets (les plus hauts, étiquettes à taille fixe)
  const peaks = [...(data.peaks ?? [])].filter((pk) => pk[2] >= 2500).sort((a, b) => b[2] - a[2]);
  const shown = [];
  for (const pk of peaks) {
    if (shown.length >= 16) break;
    if (shown.some((o) => Math.hypot(o[0] - pk[0], o[1] - pk[1]) < 1200)) continue;
    shown.push(pk);
  }
  for (const [x, z, ele, name0] of shown) {
    // « Mont Blanc / Monte Bianco » → « Mont Blanc » ; le Mont Blanc en doré,
    // plus gros : on ne le confond plus avec le Mont Maudit, plus proche
    const name = String(name0).split(' / ')[0];
    const roi = name === 'Mont Blanc';
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = `bold ${roi ? 46 : 40}px system-ui, sans-serif`; g.textAlign = 'center';
    g.lineWidth = 8; g.strokeStyle = 'rgba(10,20,40,0.8)';
    const label = `${roi ? '👑 ' : ''}${name} ${ele.toLocaleString('fr-FR')} m`;
    g.strokeText(label, 256, 56); g.fillStyle = roi ? '#ffd84d' : '#fff'; g.fillText(label, 256, 56);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, sizeAttenuation: false, fog: false, transparent: true }));
    sp.scale.set(roi ? 0.2 : 0.16, roi ? 0.0375 : 0.03, 1);
    sp.position.set(x, H(x, z) + 60, z);
    sp.name = 'sommet';
    sp.userData.repereJeu = 1;
    scene.add(sp);
    ctx.pois?.push({ id: 'sommet-' + name, nom: name, emoji: roi ? '👑' : '🏔️', x, z });
  }
  await pause('Les remontées mécaniques…', 92);
  // bosses de neige des glaciers (sauts) : elles entrent dans H avant tout ce qui glisse
  try { if (data.ville !== 'route') bosseAt = buildBosses(ctx, { H0, landAt, half, neige: (m) => snowPatch(m, snowU, lum) }).extra; } catch (e) { console.warn('[bosses]', e); }
  // l'aiguille du Midi (rocher, gare haute, passerelle, terrasse, musée) : AVANT les remontées, qui s'y arrêtent
  try { if (data.ville === 'chamonix') buildAiguille(ctx, data, { H, lum }); } catch (e) { console.warn('[aiguille du Midi]', e); }
  try { buildRemontees(ctx, data, H); } catch (e) { console.warn('[remontées]', e); }
  try { buildFrontDeNeige(ctx, { H, data, landAt, season, matiere: (m) => snowPatch(m, { value: 0 }, lum) }); } catch (e) { console.warn('[front de neige]', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); }
  try { buildGlisse(ctx, data, H); } catch (e) { console.warn('[glisse]', e); }
  try { if (data.ville !== 'route') buildWingsuit(ctx, H); } catch (e) { console.warn('[wingsuit]', e); }
  try { if (!hiver) buildPrairie(ctx, { H, landAt, season, snowLine, normalAt, roads: data.roads }); } catch (e) { console.warn('[prairie]', e); }
  animauxMontagne(ctx, { H, landAt, season, data }); // chamois, bouquetins, biches, vaches…
  try { if (hiver && data.ville !== 'route') buildGuirlandes(ctx, data, H, landAt); } catch (e) { console.warn('[guirlandes]', e); }
  try { if (data.ville !== 'route') buildLampesBourg(ctx, data, H, landAt); } catch (e) { console.warn('[lampes]', e); }
  // fours à cristaux du jour (cristaux.js), et la boutique de Séraphine (cristalliere.js)
  try { if (data.ville === 'chamonix') buildCristaux(ctx, { H, patch: (m) => snowPatch(m, { value: 0 }, lum), neige: (y) => (y > Math.max(snowLine, 1) || hiver ? 1 : 0) }); } catch (e) { console.warn('[cristaux]', e); }
  try { if (data.ville === 'chamonix') buildCristalliere(ctx, { H, patch: (m) => snowPatch(m, snowU, lum), hiver }); } catch (e) { console.warn('[cristallière]', e); }
  try { buildFumees(ctx, fumees, hiver); } catch (e) { console.warn('[fumees]', e); }
  // la carte (touche M) et le guidage par les rues et les sentiers : « tout noir » jusqu'au 30/12/2026 (les Monts d'Or posent la leur)
  if (data.ville !== 'montsdor') try {
    const SOL = { forest: 'w', scrub: 'w', glacier: 'glacier' };
    ctx.mapGeo = packMapGeo({ buildings: data.buildings, roads: data.roads.filter((r) => !r.s), paths: data.roads.filter((r) => r.s && !r.t), rails: data.rails, aerialways: data.aerialways, pistes: data.pistes, rivers: data.rivers, bound: half,
      greens: [...(data.land ?? []).filter((l) => SOL[l.k]).map((l) => ({ k: SOL[l.k], p: l.p })), ...(data.water ?? []).map((w) => ({ k: 'eau', p: w.p }))] }, ctx);
  } catch (e) { console.warn('[carte]', e); }
  ctx.montagne.stats = { remontees: ctx.remontees?.lines.length ?? 0, chalets: nB, routes: (data.roads ?? []).length, sommets: shown.length, carreaux: tiles.length };
  console.info('🏔️ Montagne', JSON.stringify(ctx.montagne.stats));
  // départ : le centre du bourg, posé sur le relief
  // (point de rue le plus proche du centre : jamais dans un chalet)
  let sp = [0, 0], bd = Infinity;
  for (const r of data.roads ?? []) {
    if (r.s || r.t || r.w < 4.5) continue;
    for (let i = 0; i < r.p.length; i += 2) {
      const d = Math.hypot(r.p[i], r.p[i + 1]);
      if (d < bd) { bd = d; sp = [r.p[i], r.p[i + 1]]; }
    }
  }
  // regard le long de la rue, du côté du Mont Blanc (sud)
  let ry = Math.PI, bestDot = -2;
  for (const r of data.roads ?? []) {
    if (r.s || r.t) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      if (Math.hypot(r.p[i] - sp[0], r.p[i + 1] - sp[1]) > 1 && Math.hypot(r.p[i + 2] - sp[0], r.p[i + 3] - sp[1]) > 1) continue;
      for (const sg of [1, -1]) {
        const dx = (r.p[i + 2] - r.p[i]) * sg, dz = (r.p[i + 3] - r.p[i + 1]) * sg, L = Math.hypot(dx, dz) || 1;
        if (dz / L > bestDot) { bestDot = dz / L; ry = Math.atan2(-dx, -dz); }
      }
    }
  }
  ctx.villeSpawn = { x: sp[0], y: H(sp[0], sp[1]) + 0.2, z: sp[1], ry };
  try { if (data.ville !== 'route') buildMotoneiges(ctx, data, H, landAt); } catch (e) { console.warn('[motoneiges]', e); }
  // l'autoroute passe par ce tunnel : il ne mène à la route des Alpes que si l'on en vient (autoroutePrevue.js)
  try { if (data.ville === 'chamonix' && ctx.sansAutoroute) ctx.tunnelCham = buildTunnelCham(ctx, data, H, { notify: ctx.notify }); } catch (e) { console.warn('[tunnel des Chavants]', e); }
  return ctx.montagne;
}
