// LA COURONNE DE LYON (26/12/2026, Polo : « les jonctions de map sont un peu pauvres visuellement, notamment le
// Rhône et la Saône qui s'arrêtent et reprennent ») : au-delà de la carte, le vrai pays jusqu'à 16 km — relief,
// photo aérienne, fleuves au bon endroit, ~100 000 immeubles et maisons à leur vraie hauteur, bois, routes éclairées
// la nuit — au lieu d'une banlieue inventée. Données IGN (Licence Ouverte 2.0) relevées par tools/couronne/.
// Chargée APRÈS l'arrivée en jeu, bâtie par tranches (decale.js `derouler`), un objet posé par image.
//   ctx.couronne = { etat, charger(), sol(x, z), matiere(), cacher(region), refaire(), stats() }
import * as THREE from 'three';
import { creerSouffle, derouler } from './decale.js';
import { creerArbresPres } from './arbresPres.js';
import { compilerLot, attendrePrets } from '../render/prechauffe.js';
import { riverWaterMaterial } from '../render/water.js';
import { BED_Y, WATER_Y } from './city.js';
import { state } from '../state.js';
import { cadre } from '../cadre.js';
import { currentSeason } from './seasons.js';
import { CHAMPS, MASQUE, TUILE_VILLE } from './lyonLoin.js';
import { MASQ_U, MASQ_PARS } from '../render/autorouteMasque.js';
import { AIR_U, AIR_PARS, airDe, NEIGE_U, NEIGE_PARS, TON_PHOTO as TON } from '../render/air.js';
import { vol, porteeAuSol, hauteurComptee } from '../render/instlod.js';
import { setFarCut } from '../render/atmosphere.js';
import { CHAMP, Y as Y_BRON, champ, local } from '../../../shared/bron.js';

const ZERO = 168; // altitude (NGF) du sol plat de Lyon dans le jeu (shared/airs.js : même référence)
const PLAINE = BED_Y - 0.6, TUILE = 1024;
const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hach = (i, j) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const image = async (nom, px) => { const r = await fetch(`/couronne/${nom}`); if (!r.ok) throw new Error(`${nom} ${r.status}`); const b = await r.blob(); return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(px ? { resizeWidth: px, resizeHeight: px, resizeQuality: 'high' } : {}) }); };
const u16 = (s) => { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return new Uint16Array(o.buffer); };

export function createCouronne(ctx, { renderer, scene, camera, controls, cible, qualite }) {
  if (ctx.ville || !ctx.worldBound || !ctx.terrainMesh || new URLSearchParams(location.search).has('nocouronne')) return null;
  const B = ctx.worldBound, solLyon = ctx.terrainHeight;
  const C = { etat: 'repos', erreur: null, ms: 0, triangles: 0 };
  const G = new THREE.Group(); G.name = 'couronne'; Object.assign(G.userData, { noCull: true, noTile: true }); scene.add(G); G.updateMatrixWorld(true);
  const GL = new THREE.Group(); GL.name = 'lyon-loin'; Object.assign(GL.userData, { noCull: true, noTile: true, horsPanorama: true }); scene.add(GL); GL.updateMatrixWorld(true); // (la vraie ville, en léger, au-delà de la portée de vue : lyonLoin.js)
  const mettre = (o) => { Object.assign(o.userData, { noCull: true, noTile: true, noShadow: true }); THREE.Object3D.prototype.add.call(o.userData.lyon ? GL : G, o); };
  const tranches = []; const souffle = creerSouffle(() => globalThis.__orBudget ?? (state.driving ? 4 : 5), (ms) => { if (tranches.length < 20000) tranches.push(ms); });
  const file = []; let attente = false; const vus = new Set();
  let D = null, L0, L1, N, PAS, alt, niv;

  // ---------- hauteurs
  const U = { uPlat: { value: new THREE.Vector3(1, 1, 1) },
    uCPres: { value: null }, uCLoin: { value: null }, uCEau: { value: null }, uCBron: { value: null }, uCBr: { value: new THREE.Vector4(1e7, 1e7, 1, 1) }, ...AIR_U, ...NEIGE_U, uCNuit: { value: 0 }, uCHiver: { value: 0 }, uCDemi: { value: new THREE.Vector2(8192, 16384) },
    uCB: { value: B }, uCOr: { value: new THREE.Vector4(0, 0, 0, 0) }, uCCar: { value: new THREE.Vector4(0, 0, 0, 0) }, uLy: { value: new THREE.Vector4(0, 0, 0, 0) }, uLyM: { value: null }, // (uLy : la vraie ville est dessinée dans ce cercle — x, z, rayon ; repris par les Monts d'Or : le sol jusqu'au bout du raccord, le bâti dans leur carré ; x0, x1, z0, z1)
  };
  U.uCBron.value = C.blanc = new THREE.DataTexture(new Uint8Array([90, 95, 80, 255]), 1, 1); C.blanc.needsUpdate = true;
  // l'air entre l'œil et le sol, vu de très haut : la même loi que la région au-delà (hauteCiel.js), sans couture à 16 km
  const AIR = airDe('vCW');
  C.air = { uAirHaut: U.uAirHaut, uAirTon: U.uAirTon, uAirOeil: U.uAirOeil };
  const lireG = (g, x, z) => { const u = Math.max(0, Math.min(N - 1.001, (x + L1) / PAS)), v = Math.max(0, Math.min(N - 1.001, (z + L1) / PAS)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + N] * (1 - a) + g[k + N + 1] * a) * b - ZERO; };
  const dehors = (x, z) => Math.max(Math.abs(x), Math.abs(z)) - B;
  /** niveau de l'eau : celui du jeu au bord de Lyon, le vrai plus loin */
  const eauY = (x, z) => { const d = dehors(x, z); return d <= 0 ? WATER_Y : WATER_Y + (lireG(niv, x, z) + 0.5 - WATER_Y) * lisse(0, 3000, d); };
  /** relief hors de la carte : le vrai, raccordé au sol de Lyon sur ~900 m, rabattu dans la plaine tout au bout */
  const relief = (x, z) => {
    const d = dehors(x, z), bx = Math.max(-B + 1, Math.min(B - 1, x)), bz = Math.max(-B + 1, Math.min(B - 1, z));
    if (d <= 0) return solLyon(bx, bz);
    let y = lireG(alt, x, z);
    if (d < 1100) y += (Math.max(WATER_Y + 1, solLyon(bx, bz)) - lireG(alt, bx, bz)) * (1 - lisse(0, 1100, d));
    y = Math.max(y, eauY(x, z) + 1.1); if (x > 7000) y += (Y_BRON - y) * champ(x, z); // (aérodrome de Bron : à plat)
    if (ctx.alpes) return y; // (les Alpes prennent la suite au même niveau : alpes.js)
    const bout = lisse(12600, L1 - 60, Math.max(Math.abs(x), Math.abs(z)));
    return y + (PLAINE + 0.5 - y) * bout;
  };
  /** hauteur du maillage dessiné (mêmes triangles que batirSol) : routes, maisons et roues s'y posent sans jour */
  const maille = (x, z) => {
    const g = C.grille; if (!g || Math.max(Math.abs(x), Math.abs(z)) < g.K) return relief(x, z);
    const u = (x + L1) / PAS, v = (z + L1) / PAS, i = Math.max(0, Math.min(N - 2, Math.floor(u))), j = Math.max(0, Math.min(N - 2, Math.floor(v))), a = u - i, b = v - j, k = j * N + i, H = g.H;
    return a + b < 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b);
  };
  C.sol = (x, z) => (alt ? maille(x, z) : null);
  ctx.terrainHeight = (x, z) => (alt && dehors(x, z) > 0 && Math.abs(x) < L1 && Math.abs(z) < L1 ? maille(x, z) : solLyon(x, z)); // (avions, jetpack)

  // ---------- matière du sol : photo aérienne (nette jusqu'à 8 km, floue au-delà), grain de près, nuit, fleuves percés
  const PARS = `
    uniform sampler2D uCPres, uCLoin, uCEau, uCBron; uniform vec4 uCBr; ${AIR_PARS} ${NEIGE_PARS} uniform float uCNuit, uCHiver, uCB; uniform vec2 uCDemi; uniform vec4 uCOr, uLy; varying vec3 vCL; flat varying vec3 vCO; vec3 vCW; // (vCW = position monde, recomposée au pixel : interpolée telle quelle, elle tremblait — le sol glissait sous les pieds)
    float cH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1, 0)), f.x), mix(cH(i + vec2(0, 1)), cH(i + 1.0), f.x), f.y); }
    float cEau(vec2 p) { return texture2D(uCEau, p / (2.0 * uCDemi.y) + 0.5).r * 255.0 - 127.5; } // distance à l'eau (m), négative dedans
    vec3 cPhoto(vec2 p) {
      vec3 b = texture2D(uCLoin, p / (2.0 * uCDemi.y) + 0.5).rgb; vec2 a = abs(p);
      float k = smoothstep(uCDemi.x - 40.0, uCDemi.x - 700.0, max(a.x, a.y)); if (k > 0.0) b = mix(b, texture2D(uCPres, p / (2.0 * uCDemi.x) + 0.5).rgb, k);
      vec2 e = (p - uCBr.xy) / uCBr.zw, w = min(e, 1.0 - e); float kb = smoothstep(0.0, 0.06, min(w.x, w.y)); if (kb > 0.0) b = mix(b, texture2D(uCBron, e).rgb, kb); // (photo à 2 m autour de l'aérodrome)
      float px = max(length(dFdx(p)), length(dFdy(p)));
      // grain de près : la photo ne fait que quelques mètres par pixel
      float g = 0.0; if (px < 8.0) g += (cN(p * 0.17) - 0.5) * (1.0 - smoothstep(2.0, 8.0, px)) * 0.22; if (px < 1.6) g += (cN(p * 0.9) - 0.5) * (1.0 - smoothstep(0.4, 1.6, px)) * 0.34;
      if (px < 0.3) g += (cN(p * 5.3) - 0.5) * (1.0 - smoothstep(0.06, 0.3, px)) * 0.34 + (cN(p * vec2(23.0, 17.0)) - 0.5) * (1.0 - smoothstep(0.02, 0.09, px)) * 0.38; // (herbe rase, au ras des roues)
      b *= 1.0 + g;
      return cTon(b);
    }`;
  // la photo est sombre et bleutée à côté des couleurs du jeu : un peu plus claire, plus chaude ; l'herbe d'été passe l'hiver
  C.glslTon = TON;
  C.glslPhoto = `uniform sampler2D uCPres; uniform float uCNuit, uCHiver; uniform vec2 uCDemi; ${TON} vec3 cPhotoPres(vec2 p) { return cTon(texture2D(uCPres, p / (2.0 * uCDemi.x) + 0.5).rgb); }`;
  C.uniformesBron = () => ({ uCBron: U.uCBron, uCBr: U.uCBr });
  C.photoBron = async (px) => { if (U.uCBron.value !== C.blanc) return; const r = await fetch('/bron/sol-bron.webp'); if (!r.ok) throw new Error(`sol-bron ${r.status}`); const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: px, resizeHeight: px, resizeQuality: 'high' }), t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; renderer.initTexture(t); U.uCBron.value = t; U.uCBr.value.set(6656, 1536, 4096, 4096); };
  C.uniformesPhoto = () => ({ uCPres: U.uCPres, uCNuit: U.uCNuit, uCHiver: U.uCHiver, uCDemi: U.uCDemi });
  const peindre = (mat, { trou = true, nom = '' } = {}) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, MASQ_U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCL; flat varying vec3 vCO;').replace('#include <project_vertex>', '#include <project_vertex>\nvCL = transformed; vCO = modelMatrix[3].xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uPlat; ${nom ? '' : MASQ_PARS}\n${PARS.replace('float cH(', `${TON}\n    float cH(`)}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vCW = vCL + vCO;
          ${nom ? '' : 'if (sousAutoroute(vCW.xz)) discard;'}
          ${trou && !nom ? 'if (uCOr.y > uCOr.x && vCW.x > uCOr.x && vCW.x < uCOr.y && vCW.z > uCOr.z && vCW.z < uCOr.w) discard;' : ''}
          ${nom === 'lyon' ? 'if (distance(vCW.xz, uLy.xy) + uLy.w * (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) < uLy.z) discard;' : ''}
          float cSd = cEau(vCW.xz); if (cSd < ${nom === 'lyon' ? '-7.0' : '1.5'}) discard;`) // (dans Lyon la berge des deux cartes diffère de quelques mètres : la photo passe sous l'eau, sinon un filet de ciel)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 cSol = cPhoto(vCW.xz); cSol = mix(cSol, vec3(0.055, 0.075, 0.035), 0.55 * smoothstep(26.0, 6.0, cSd)); // (berges plantées)
          diffuseColor.rgb = cSol * mix(1.0, 0.32, uCNuit)${nom === 'plat' ? ' * uPlat' : ''};`)
        .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\ngl_FragColor.rgb = neigeVue(gl_FragColor.rgb, ${nom === 'plat' ? '1.0' : '(vec4(normal, 0.0) * viewMatrix).y'}, neigeBois(cSol) * (0.93 + 0.14 * (cN(vCW.xz * 0.011) - 0.5)));\n${AIR}`);
    };
    mat.customProgramCacheKey = () => `couronne-sol${trou ? 't' : ''}${nom}`; mat.userData.noSeason = true; mat.defines = { ...mat.defines, NO_SNOW: '' };
    return mat;
  };
  /** sommets autour du centre de la pièce (précision des flottants : voir bron.js) */
  const recaler = (m) => { const c = m.geometry.boundingSphere.center, o = [c.x, c.y, c.z].map(Math.round); m.geometry.translate(-o[0], -o[1], -o[2]); m.geometry.computeBoundingSphere(); m.position.set(...o); return m; };
  let mSol = null; C.matiere = () => peindre(new THREE.MeshLambertMaterial({ color: 0xffffff }), { trou: false });

  // ---------- sol : grille de 102 m, plus une lisière fine le long du bord de Lyon
  function* batirSol() {
    mSol = peindre(new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const K = Math.round((B + 40) / PAS + 0.5) * PAS, i0 = Math.round((L1 - K) / PAS), i1 = N - 1 - i0, H = new Float32Array(N * N); // K : première ligne de la grille dehors
    for (let j = 0; j < N; j++) { yield; for (let i = 0; i < N; i++) if (!(i > i0 && i < i1 && j > i0 && j < i1)) H[j * N + i] = relief(i * PAS - L1, j * PAS - L1); }
    C.grille = { H, K };
    { // sous Lyon : la photo, là où ses tuiles lointaines ne sont plus dessinées (vu de très haut)
      const mat = peindre(new THREE.MeshBasicMaterial({ color: 0xffffff }), { nom: 'plat' }); // (sans lumière : les ombres de ville le prendraient pour un fond de vallée)
      // (et un ourlet qui plonge sous les voisins : vu de haut, on voyait le ciel sous leur bord)
      const g = new THREE.PlaneGeometry(2, 2, 3, 3).rotateX(-Math.PI / 2), gp = g.attributes.position;
      for (let q = 0; q < 16; q++) { const c = (e) => [-B - 700, -B, B, B + 700][e], a = q % 4, b = (q / 4) | 0; gp.setXYZ(q, c(a), a % 3 && b % 3 ? 0 : -30, c(b)); }
      const m = new THREE.Mesh(g, mat); m.position.y = PLAINE; m.name = 'couronne-dessous'; m.visible = false; C.dessous = m; file.push(m); }
    const T = 32; // mailles par carreau
    for (let tj = 0; tj < N - 1; tj += T) for (let ti = 0; ti < N - 1; ti += T) {
      yield; const pos = [], nor = [], idx = [], w = T + 1;
      for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
        const a = Math.min(N - 1, ti + i), b = Math.min(N - 1, tj + j), x = a * PAS - L1, z = b * PAS - L1, h = (p, q) => H[Math.max(0, Math.min(N - 1, q)) * N + Math.max(0, Math.min(N - 1, p))];
        pos.push(x, h(a, b), z); const nx = h(a - 1, b) - h(a + 1, b), nz = h(a, b - 1) - h(a, b + 1), l = Math.hypot(nx, 2 * PAS, nz); nor.push(nx / l, (2 * PAS) / l, nz / l);
      }
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const a = ti + i, b = tj + j; if (a >= N - 1 || b >= N - 1 || (a >= i0 && a < i1 && b >= i0 && b < i1)) continue; const k = j * w + i; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mSol); recaler(m); m.name = `couronne-sol-${ti / T}-${tj / T}`; file.push(m); C.triangles += idx.length / 3;
    }
    // lisière : quatre côtés, cinq rangs, un sommet tous les ~14 m comme le sol de Lyon
    const M = 2 * Math.round(B / 14), rangs = [-6, 0, 12, 34, 66, K - B];
    const bordGrille = (x, z) => { const u = (x + L1) / PAS, v = (z + L1) / PAS, i = Math.min(N - 2, Math.floor(u + 1e-6)), j = Math.min(N - 2, Math.floor(v + 1e-6)), a = u - i, b = v - j, k = j * N + i; return Math.abs(Math.abs(z) - K) < 0.01 ? H[Math.round(v) * N + i] * (1 - a) + H[Math.round(v) * N + i + 1] * a : H[j * N + Math.round(u)] * (1 - b) + H[(j + 1) * N + Math.round(u)] * b; };
    for (let c = 0; c < 4; c++) {
      const pos = [], idx = [], r = rangs.length;
      for (let q = 0; q < r; q++) { yield; const d = rangs[q], R = B + d; for (let i = 0; i <= M; i++) { const s = (i / M) * 2 - 1, [x, z] = c === 0 ? [s * R, -R] : c === 1 ? [R, s * R] : c === 2 ? [-s * R, R] : [-R, -s * R]; const y = q === r - 1 ? bordGrille(x, z) : d < 0 ? Math.max(solLyon(x, z), WATER_Y + 0.6) - 0.5 : relief(x, z); pos.push(x, y, z); } }
      for (let q = 0; q + 1 < r; q++) for (let i = 0; i < M; i++) { const a = q * (M + 1) + i, b = a + M + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mSol); recaler(m); m.name = `couronne-lisiere-${c}`; file.push(m); C.triangles += idx.length / 3;
    }
  }

  // ---------- fleuves : la même eau que dans Lyon
  function* batirEau() {
    let lot = null; // (~40 petits plans d'eau = ~40 dessins de plus par image : réunis par paquets)
    const clore = () => { if (!lot) return; const g = new THREE.BufferGeometry(), n = lot.pos.length / 3, nor = new Float32Array(n * 3); for (let i = 1; i < nor.length; i += 3) nor[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(lot.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(lot.idx); g.computeBoundingSphere(); const m = new THREE.Mesh(g, riverWaterMaterial()); m.name = 'couronne-eau'; m.userData.eau = true; file.push(m); C.triangles += lot.idx.length / 3; lot = null; };
    for (const P of [...D.eau].sort((a, b) => (Math.sign(a[0][0]) * 2 + Math.sign(a[0][1])) - (Math.sign(b[0][0]) * 2 + Math.sign(b[0][1])))) {
      yield; const an = P.map((r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; });
      const F = THREE.ShapeUtils.triangulateShape(an[0], an.slice(1)), V = an.flat(); lot ??= { pos: [], idx: [] }; const { pos, idx } = lot, o = pos.length / 3;
      for (const v of V) pos.push(v.x, eauY(v.x, v.y) + 0.012, v.y);
      for (const [a, b, c] of F) { const s = (V[b].x - V[a].x) * (V[c].y - V[a].y) - (V[b].y - V[a].y) * (V[c].x - V[a].x); idx.push(o + a, o + (s > 0 ? c : b), o + (s > 0 ? b : c)); }
      if (pos.length > 36000) clore();
    }
    clore();
  }

  // ---------- bâti : un parallélépipède (et son toit) par corps de bâtiment, 16 octets chacun
  function geoMaison() { // murs (4 faces), toit à quatre pans dont le faîtage reste au ras des murs quand il est plat
    const p = [], w = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], q = (...L) => p.push(...L.flat());
    for (let i = 0; i < 4; i++) { const a = w[i], b = w[(i + 1) % 4]; q([a[0], 0, a[1]], [a[0], 1, a[1]], [b[0], 1, b[1]], [a[0], 0, a[1]], [b[0], 1, b[1]], [b[0], 0, b[1]]); }
    const f0 = [-0.5, 2, 0], f1 = [0.5, 2, 0], h = w.map((v) => [v[0], 1.5, v[1]]); // (1,5 : bord du toit ; 2 : faîtage)
    q(h[0], f1, h[1], h[0], f0, f1, h[2], f0, h[3], h[2], f1, f0, h[1], f1, h[2], h[3], f0, h[0]);
    return new Float32Array(p);
  }
  const matiereBati = (lyon) => {
  const mBati = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  mBati.defines = lyon ? { NO_SNOW: '', LYON: '' } : { NO_SNOW: '' };
  mBati.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 iP; attribute float iY; attribute vec4 iD, iC; uniform vec4 uCCar;
      #ifdef LYON
      attribute vec4 iW; attribute vec2 iT; uniform sampler2D uLyM; varying vec3 vBw;
      #endif
       varying vec3 vBc; varying vec4 vBf; varying float vBh; varying vec3 vBo;`)
      .replace('#include <begin_vertex>', `
        float bG = floor(iC.x * 255.0 + 0.5), bPente = step(4.0, bG); vec4 bD = iD * 255.0; float bL = bD.x, bW = bD.y * 0.5, bA = bD.z / 256.0 * 3.14159265, bHt = bD.w * 0.5;
        vec2 bO = iP * 0.5; float toit = step(1.2, position.y), faite = step(1.8, position.y);
        vec3 q = vec3(position.x * bL, position.y < 0.5 ? -4.0 : bHt + faite * bPente * bW * 0.24, position.z * bW);
        if (faite > 0.5) q.x -= sign(position.x) * bPente * min(bL * 0.36, bW * 0.42);
        float debord = toit * (1.0 - faite) * bPente * 0.35; q.x += sign(position.x) * debord; q.z += sign(position.z) * debord;
        float bc = cos(bA), bs = sin(bA); vec3 transformed = vec3(q.x * bc - q.z * bs + bO.x, q.y + iY, q.x * bs + q.z * bc + bO.y);
        if (uCCar.y > uCCar.x && bO.x > uCCar.x && bO.x < uCCar.y && bO.y > uCCar.z && bO.y < uCCar.w) transformed = vec3(0.0, -900.0, 0.0);
        #ifdef LYON
        vBw = pow(iW.xyz, vec3(2.2)); if (texelFetch(uLyM, ivec2(iT + 0.5), 0).r > 0.5) transformed = vec3(0.0, -900.0, 0.0); // (sa vraie tuile est dessinée)
        #endif
        vBc = pow(iC.yzw, vec3(2.2)); float bN = step(0.49, abs(position.z)) ; vBf = vec4(0.0, q.y, toit, mod(bG, 4.0)); vBh = fract(sin(dot(iP, vec2(12.9898, 78.233))) * 43758.5453);
        vBo = transformed; vBf.x = gl_VertexID < 24 ? ((gl_VertexID / 6) % 2 == 0 ? q.x : q.z) : 0.0;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uCNuit, uNuit; ${AIR_PARS} ${NEIGE_PARS} varying vec3 vBc, vBo; varying vec4 vBf;
      #ifdef LYON
      varying vec3 vBw;
      #endif
      varying float vBh; float cH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float bLum = 0.0;
        #ifdef LYON
        if (vBf.z > 0.5) diffuseColor.rgb = vBc * vec3(0.60, 0.58, 0.57); // (la vraie couverture a ses tuiles et ses joints sombres : relevé sur les mêmes vues)
        #else
        if (vBf.z > 0.5) diffuseColor.rgb = pow(vBc, vec3(0.86)) * vec3(1.16, 1.06, 0.95) * mix(1.0, 0.5, uCNuit);
        #endif
        else {
          vec3 e = vBh < 0.30 ? vec3(0.62, 0.55, 0.43) : vBh < 0.55 ? vec3(0.60, 0.57, 0.52) : vBh < 0.75 ? vec3(0.66, 0.50, 0.36) : vBh < 0.9 ? vec3(0.50, 0.50, 0.49) : vec3(0.68, 0.64, 0.58);
          if (vBf.w > 1.5) e = mix(vec3(0.46, 0.47, 0.49), e, 0.25);
          #ifdef LYON
          e = vBw * 0.80;
          #endif
          vec2 u = vec2(vBf.x / 2.9, vBf.y / 3.0), f = fract(u); float px = max(length(dFdx(u)), length(dFdy(u))), net = 1.0 - smoothstep(0.35, 1.0, px);
          float fen = smoothstep(0.24, 0.28, f.x) * smoothstep(0.76, 0.72, f.x) * smoothstep(0.26, 0.30, f.y) * smoothstep(0.86, 0.82, f.y) * step(0.0, vBf.y);
          if (vBf.w > 1.5) fen = smoothstep(0.42, 0.46, f.y) * smoothstep(0.88, 0.84, f.y) * step(0.0, vBf.y);
          e *= mix(0.80, 1.0, smoothstep(-0.2, 3.0, vBf.y)); float pres = 1.0 - smoothstep(0.02, 0.09, px); vec2 c = abs(f - vec2(0.5, 0.56)) - vec2(0.24, 0.28); float bordF = 1.0 - smoothstep(0.045, 0.06, max(c.x, c.y)), croix = max(1.0 - smoothstep(0.010, 0.022, abs(f.x - 0.5)), 1.0 - smoothstep(0.010, 0.022, abs(f.y - 0.66)));
          e = mix(e, e * 1.16, bordF * (1.0 - fen) * net * step(vBf.w, 1.5)); e *= 1.0 - 0.10 * net * smoothstep(0.03, 0.0, f.y) ; // encadrements, bandeau d'étage
          vec3 vit = mix(vec3(0.07, 0.085, 0.10), vec3(0.24, 0.29, 0.34), smoothstep(0.25, 0.85, f.y) * (0.4 + 0.6 * cH2(floor(u) + 5.0))); vit = mix(vit, vec3(0.50, 0.48, 0.44), croix * pres * step(vBf.w, 1.5));
          if (vBf.w < 1.5 && cH2(floor(u) + vBh * 37.0) > 0.86) vit = mix(vec3(0.34, 0.36, 0.33), vec3(0.42, 0.33, 0.25), step(0.5, vBh)) * (0.9 + 0.1 * step(0.5, fract(f.y * 14.0))); // volets fermés
          e = mix(e, mix(vec3(0.10, 0.12, 0.14), vit, net), mix(0.20, fen * 0.92, net));
          float al = step(0.72 + 0.2 * step(1.5, vBf.w), cH2(floor(u) + vBh * 91.0)); bLum = mix(0.035, fen * al, net);
          diffuseColor.rgb = e * mix(1.0, 0.45, uCNuit);
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.70, 0.38) * bLum * uCNuit * 0.9 * uNuit;')
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\ngl_FragColor.rgb = neigeVue(gl_FragColor.rgb, vBf.z > 0.5 ? 1.0 : 0.0, 0.94);\n${airDe('vBo')}`);
  };
  mBati.customProgramCacheKey = () => `couronne-bati${lyon ? '-lyon' : ''}`; mBati.userData.noSeason = true;
  return mBati; };
  const mBati = matiereBati(false);
  const tuiles = []; let BD = null; // BD : { n, P (Int16 x, z), O (octets) }
  const pris = (x, z, r) => ctx.colliders.nearby(x, z, r + 4).some((c) => !c.car && !c.couronne && (c.maxY ?? 9) > (c.minY ?? 0) + 1.2 && c.minX < x + r && c.maxX > x - r && c.minZ < z + r && c.maxZ > z - r); // (déjà bâti par la carte : gare, tunnel…)
  const baseDe = (x, z) => { const h = ctx.terrainHeight(x, z); return dehors(x, z) < 0 ? h : C.hauteurRaccord?.(x, z) ?? maille(x, z); };
  // aérodrome de Bron (bron.js) : il apporte ses propres bâtiments ; ni route ni lampadaire de la couronne sur le terrain
  const surPiste = (x, z, r = 0, u0 = -430, u1 = 1800, v0 = -640, v1 = 190) => { if (!ctx.airport?.bron || x < 7300 || x > 9900 || z < 1500 || z > 5100) return false; const [u, v] = local(x, z); return u > u0 && u < u1 && v > v0 && v < v1; };
  const surBouche = (x, z, r) => { for (let q = 0; q < 8; q++) if (ctx.tunnelFv.bouche(x + Math.cos(q * 0.785) * r * 0.8, z + Math.sin(q * 0.785) * r * 0.8)) return true; return false; }; // (tunnel de Fourvière, côté ouest)
  /** les maisons au-delà de 8 km à l'est (public/bron) à la suite des autres : même format */
  const coller = ([a, b]) => { if (!b) return a; const n = new DataView(a).getUint32(4, true), m = new DataView(b).getUint32(4, true), t = new Uint8Array(8 + (n + m) * 12); t.set(new Uint8Array(a, 0, 8 + n * 12)); t.set(new Uint8Array(b, 8, m * 12), 8 + n * 12); new DataView(t.buffer).setUint32(4, n + m, true); return t.buffer; };
  function* batirBati(tampon) {
    const V = new DataView(tampon), n = V.getUint32(4, true), P = new Int16Array(n * 2), O = new Uint8Array(tampon), T = new Map();
    for (let i = 0; i < n; i++) { if (!(i & 4095)) yield; const o = 8 + i * 12; P[i * 2] = V.getInt16(o, true); P[i * 2 + 1] = V.getInt16(o + 2, true); const k = Math.floor((P[i * 2] / 2 + 8192) / TUILE) * 32 + Math.floor((P[i * 2 + 1] / 2 + 8192) / TUILE); (T.get(k) ?? T.set(k, []).get(k)).push(i); }
    BD = { n, P, O }; const base = new THREE.BufferAttribute(geoMaison(), 3), eau = ctx.waterMask; C.batiments = 0; C.colliders = 0;
    const L = [...T].map(([k, l]) => { const x = (Math.floor(k / 32) + 0.5) * TUILE - 8192, z = ((k % 32) + 0.5) * TUILE - 8192; return [Math.hypot(x, z), x, z, l]; }).sort((a, b) => a[0] - b[0]);
    for (const [, tx, tz, l] of L) {
      const iP = new Int16Array(l.length * 2), iY = new Float32Array(l.length), iD = new Uint8Array(l.length * 4), iC = new Uint8Array(l.length * 4), seuil = [0, 0]; let m = 0, hMax = 0;
      for (let q = 0; q < l.length; q++) {
        if (!(q & 63)) yield; const i = l[q], o = 8 + i * 12, x = P[i * 2] / 2, z = P[i * 2 + 1] / 2, a = O[o + 4], b = O[o + 5] / 2, an = (O[o + 6] / 256) * Math.PI, h = O[o + 7] / 2, d = dehors(x, z);
        if (surPiste(x, z) || ctx.foy?.sansPave(x, z) || ctx.tunnelFv?.bouche(x, z) || ctx.tunnelFv && d < 0 && surBouche(x, z, Math.max(a, b) / 2) || d < 0 && (eau?.isWater(x, z) || pris(x, z, Math.max(a, b) / 2))) continue;
        const c = Math.cos(an), s = Math.sin(an); let y = 1e9; for (const [u, v] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) y = Math.min(y, baseDe(x + u * a * c - v * b * s, z + u * a * s + v * b * c));
        iP[m * 2] = P[i * 2]; iP[m * 2 + 1] = P[i * 2 + 1]; iY[m] = y; iD.set(O.subarray(o + 4, o + 8), m * 4); iC.set(O.subarray(o + 8, o + 12), m * 4); m++; hMax = Math.max(hMax, y + h);
        const vol = a * b * h; if (vol > 900) seuil[0] = m; if (vol > 5000) seuil[1] = m;
        if (d < 40 || (z < -B && z > -B - 1400 && Math.abs(x) < 6000)) { const ex = (Math.abs(c) * a + Math.abs(s) * b) / 2, ez = (Math.abs(s) * a + Math.abs(c) * b) / 2; ctx.colliders?.add?.({ minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez, minY: y - 3, maxY: y + h, obb: [x, z, an, a / 2, b / 2], couronne: true }); C.colliders++; }
      }
      if (!m) continue; C.batiments += m;
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base); g.setAttribute('iP', new THREE.InstancedBufferAttribute(iP.slice(0, m * 2), 2)); g.setAttribute('iY', new THREE.InstancedBufferAttribute(iY.slice(0, m), 1)); g.setAttribute('iD', new THREE.InstancedBufferAttribute(iD.slice(0, m * 4), 4, true)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(iC.slice(0, m * 4), 4, true));
      g.instanceCount = m; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx, hMax / 2, tz), TUILE * 0.75 + hMax / 2 + 60);
      const M = new THREE.Mesh(g, mBati); M.name = `couronne-bati-${tx}-${tz}`; M.visible = false; tuiles.push({ M, tx, tz, n: m, seuil }); file.push(M);
    }
  }
  const poids = qualite?.() === 'bas' ? 0.55 : qualite?.() === 'moyen' ? 0.8 : 1;
  // au ras des rues, les maisons à plus de 5 km sont derrière les immeubles : 70 dessins par image pour rien (28/12/2026)
  function trierTuiles(x, y, z) { const ras = !ctx.ville && y < 30 && Math.max(Math.abs(x), Math.abs(z)) < (ctx.worldBound ?? 0) - 500; for (const t of tuiles) { const d = Math.max(0, Math.hypot(t.tx - x, t.tz - z, y > 400 ? y * 0.8 : 0) - TUILE * 0.6), k = (d / poids) * (ras && !t.lyon ? 2.2 : 1); if (t.lyon) { const dx = Math.abs(t.tx - x) + TUILE / 2, dz = Math.abs(t.tz - z) + TUILE / 2; if (Math.hypot(dx, dz) < (ctx.viewDistance ?? 0) - TUILE_VILLE) { t.M.visible = false; continue; } } // (toute en vraie ville)
      const n = k < 1700 ? t.n : k < 4200 ? t.seuil[0] : k < 11000 ? t.seuil[1] : 0; t.M.visible = n > 0 && !cache; if (n) t.M.geometry.instanceCount = n; } for (const [M, a, b] of rubans) M.visible = Math.hypot(a - x, b - z) - 1450 < 3600 * poids; }

  // ---------- LYON VU DE LOIN (lyonLoin.js) : sol en photo sur le vrai relief, immeubles en pavés
  const carnet = ctx.lyonLoin ?? null;
  function* batirLyon() {
    if (!carnet) return; const n = 200, pas = (2 * B) / n, w = n + 1, H = new Float32Array(w * w), mat = peindre(new THREE.MeshLambertMaterial({ color: 0xffffff }), { trou: false, nom: 'lyon' }), eau = ctx.waterMask;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { if (!(i & 31)) yield; const x = Math.max(-B + 1, Math.min(B - 1, i * pas - B)), z = Math.max(-B + 1, Math.min(B - 1, j * pas - B)); H[j * w + i] = eau?.isWater(x, z) ? WATER_Y - 0.6 : solLyon(x, z) - 0.3; }
    const T = 25; for (let tj = 0; tj < n; tj += T) for (let ti = 0; ti < n; ti += T) {
      yield; const pos = [], nor = [], idx = [], q = T + 1, h = (a, b) => H[Math.max(0, Math.min(n, b)) * w + Math.max(0, Math.min(n, a))];
      for (let j = 0; j < q; j++) for (let i = 0; i < q; i++) { const a = ti + i, b = tj + j, nx = h(a - 1, b) - h(a + 1, b), nz = h(a, b - 1) - h(a, b + 1), l = Math.hypot(nx, 2 * pas, nz); pos.push(a * pas - B, h(a, b), b * pas - B); nor.push(nx / l, (2 * pas) / l, nz / l); }
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const k = j * q + i; idx.push(k, k + q, k + 1, k + 1, k + q, k + q + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.name = `lyon-loin-sol-${ti / T}-${tj / T}`; m.userData.lyon = true; sols.push({ m, x: (ti + T / 2) * pas - B, z: (tj + T / 2) * pas - B, r: T * pas * 0.7072 }); file.push(m); C.triangles += idx.length / 3;
    }
    const M = new THREE.DataTexture(carnet.masque, MASQUE, MASQUE, THREE.RedFormat); M.needsUpdate = true; U.uLyM.value = M;
    const E = carnet.L, F = CHAMPS, K = new Map(), mur = matiereBati(true), base = new THREE.BufferAttribute(geoMaison(), 3); C.paves = E.length / F;
    for (let i = 0; i < E.length; i += F) { if (!(i % (F * 2048))) yield; const k = Math.floor(E[i] / TUILE + 32) * 64 + Math.floor(E[i + 1] / TUILE + 32); (K.get(k) ?? K.set(k, []).get(k)).push(i); }
    for (const [k, l] of K) {
      yield; l.sort((a, b) => E[b + 2] * E[b + 3] * E[b + 6] - E[a + 2] * E[a + 3] * E[a + 6]); const m = l.length, tx = (Math.floor(k / 64) - 31.5) * TUILE, tz = ((k % 64) - 31.5) * TUILE;
      const iP = new Int16Array(m * 2), iY = new Float32Array(m), iD = new Uint8Array(m * 4), iC = new Uint8Array(m * 4), iW = new Uint8Array(m * 4), iT = new Uint8Array(m * 2), seuil = [0, 0]; let hMax = 0;
      l.forEach((e, q) => {
        const o = (v) => Math.max(0, Math.min(255, Math.round(v))), c = E[e + 8], c2 = E[e + 9], vol = E[e + 2] * E[e + 3] * E[e + 6]; iP[q * 2] = Math.round(E[e] * 2); iP[q * 2 + 1] = Math.round(E[e + 1] * 2); iY[q] = E[e + 5]; hMax = Math.max(hMax, E[e + 5] + E[e + 6]);
        iD.set([o(E[e + 2]), o(E[e + 3] * 2), Math.round((((E[e + 4] / Math.PI) % 1) + 1) * 256) % 256, o(E[e + 6] * 2)], q * 4); iC.set([E[e + 7], c >> 16, (c >> 8) & 255, c & 255], q * 4); iW.set([c2 >> 16, (c2 >> 8) & 255, c2 & 255, 0], q * 4); iT[q * 2] = E[e + 10] % MASQUE; iT[q * 2 + 1] = Math.floor(E[e + 10] / MASQUE); if (vol > 700) seuil[0] = q + 1; if (vol > 4000) seuil[1] = q + 1;
      });
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', base); for (const [nom, t, d, nrm] of [['iP', iP, 2], ['iY', iY, 1], ['iD', iD, 4, true], ['iC', iC, 4, true], ['iW', iW, 4, true], ['iT', iT, 2]]) g.setAttribute(nom, new THREE.InstancedBufferAttribute(t, d, !!nrm));
      g.instanceCount = m; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(tx, hMax / 2, tz), TUILE * 0.75 + hMax / 2 + 60);
      const O = new THREE.Mesh(g, mur); O.name = `lyon-loin-bati-${tx}-${tz}`; O.visible = false; O.userData.lyon = true; tuiles.push({ M: O, tx, tz, n: m, seuil, lyon: true }); file.push(O);
    }
    E.length = 0; file.push('lyon');
  }
  const sols = [];

  // ---------- bois : les mêmes arbres que les collines de Lyon, autour de l'œil
  let bois = null, arbres = [], plante = null, px0 = 1e9, pz0 = 1e9;
  let eaux = null, verts = null, maisons = null, pres = null, semis = new Float32Array(0), ux = 1e9, uz = 1e9;
  /** ce qu'il y a là : { bois, vert, bati (une maison à moins de ~65 m), eau } (animaux/regions.js) */
  C.pays = (x, z) => {
    if (!bois || !verts || !BD) return null; const i = Math.floor(((x + L1) / (2 * L1)) * 1024), j = Math.floor(((z + L1) / (2 * L1)) * 1024); if (i < 0 || j < 0 || i > 1023 || j > 1023) return null;
    if (!maisons) { maisons = new Uint8Array(512 * 512); const k = 512 / (2 * L1); for (let n = 0; n < BD.n; n++) { const a = Math.floor((BD.P[n * 2] / 2 + L1) * k), b = Math.floor((BD.P[n * 2 + 1] / 2 + L1) * k); if (a >= 0 && b >= 0 && a < 512 && b < 512) maisons[b * 512 + a] = 1; } }
    const a = i >> 1, b = j >> 1; return { bois: auBois(x, z), vert: verts[j * 1024 + i] === 1, bati: maisons[b * 512 + a] === 1 };
  };
  /** hauteur de l'eau là, ou null (souffle des rotors) */
  C.eau = (x, z) => { if (!eaux) return null; const i = Math.floor(((x + L1) / (2 * L1)) * 1024), j = Math.floor(((z + L1) / (2 * L1)) * 1024); return i >= 0 && j >= 0 && i < 1024 && j < 1024 && eaux[j * 1024 + i] < 126 ? eauY(x, z) : null; };
  const auBois = (x, z) => { const i = Math.floor((x + 8192) / 8), j = Math.floor((z + 8192) / 8); return i >= 0 && j >= 0 && i < 2048 && j < 2048 && bois[j * 2048 + i] > 90; };
  function preparerBois() {
    const F = ctx.photosArbres; if (!F || !bois) return; const cap = Math.round(9000 * poids);
    arbres = [F.feuillu, F.persistant].map((q, e) => { const im = new THREE.InstancedMesh(q.geo, q.mat, e ? cap >> 1 : cap); im.name = `couronne-bois-${e}`; im.count = 0; im.frustumCulled = false; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 3), 3); file.push(im); return im; });
    pres = creerArbresPres((im) => file.push(im), Math.round(1300 * poids)); // (leurs vrais troncs et houppiers, à moins de 165 m)
  }
  function* planter(cx, cz) {
    const n = [0, 0], m = new THREE.Matrix4(), PASB = 11.5, R = Math.round(2300 * poids / PASB), ci = Math.round(cx / PASB), cj = Math.round(cz / PASB), tmp = arbres.map((im) => ({ M: new Float32Array(im.instanceMatrix.array.length), K: new Float32Array(im.instanceColor.array.length) }));
    const O = U.uCCar.value, S9 = []; let vu = 0;
    for (let r = 0; r <= R; r++) for (let q = r ? 8 * r : 1; q-- > 0;) { // du plus près au plus loin, par anneaux carrés
      if (!(++vu & 1023)) yield;
      const c = r ? Math.floor(q / (2 * r)) : 0, s = r ? (q % (2 * r)) - r : 0, i = ci + (c === 0 ? s : c === 1 ? r : c === 2 ? -s : -r), j = cj + (c === 0 ? -r : c === 1 ? s : c === 2 ? r : -s), h1 = hach(i, j), h2 = hach(i + 977, j - 311);
      const x = (i + h1 * 0.9) * PASB, z = (j + h2 * 0.9) * PASB; if (dehors(x, z) < 6 || !auBois(x, z) || (O.y > O.x && x > O.x && x < O.y && z > O.z && z < O.w)) continue;
      const h3 = hach(i - 71, j + 53), e = h3 < 0.16 ? 1 : 0, im = arbres[e]; if (n[e] >= im.instanceMatrix.count) continue;
      const k = 1.25 + h1 * 0.75, y = baseDe(x, z) - 0.4; m.makeScale(k * (e ? 0.85 : 1.15), k, k * (e ? 0.85 : 1.15)); m.setPosition(x, y, z); m.toArray(tmp[e].M, n[e] * 16);
      const T = e ? [0.15, 0.235, 0.125] : U.uCHiver.value > 0.6 ? [0.96, 0.94, 0.82] : U.uCHiver.value > 0.3 ? [1.5, 1.0, 0.5] : [0.36, 0.48, 0.24], v = 0.8 + 0.4 * h2; tmp[e].K.set(T.map((a) => a * v), n[e] * 3); n[e]++;
      if (Math.hypot(x - cx, z - cz) < 520) S9.push(x, y, z, k, k * (e ? 0.85 : 1.15), e, T[0] * v, T[1] * v, T[2] * v); // (la photo est refaite tous les 260 m)
    }
    arbres.forEach((im, e) => { im.instanceMatrix.array.set(tmp[e].M); im.instanceColor.array.set(tmp[e].K); im.count = n[e]; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }); C.arbres = n[0] + n[1]; semis = new Float32Array(S9); ux = 1e9;
  }

  // ---------- routes : rubans posés sur le sol (chaussée vraie, ligne d'axe de près), par carreaux de 2 km
  const mRoute = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); mRoute.userData.noSeason = true;
  mRoute.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, MASQ_U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; varying vec3 vR, vRw;').replace('#include <project_vertex>', '#include <project_vertex>\nvR = aR; vRw = vec3(position.xz, -mvPosition.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vR, vRw; ${AIR_PARS} ${MASQ_PARS} uniform float uCNuit; uniform vec4 uCCar;`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uCCar.y > uCCar.x && vRw.x > uCCar.x && vRw.x < uCCar.y && vRw.y > uCCar.z && vRw.y < uCCar.w) discard;\nif (sousAutoroute(vRw.xy)) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rx = abs(vR.x) * vR.z, rp = max(length(dFdx(vR.xy * vec2(vR.z, 1.0))), length(dFdy(vR.xy * vec2(vR.z, 1.0)))), rn = 1.0 - smoothstep(0.12, 0.6, rp);
        vec3 rc = mix(vec3(0.155, 0.155, 0.165), vec3(0.42, 0.40, 0.37), smoothstep(vR.z - 1.75, vR.z - 1.65, rx) * step(vRw.z, 900.0));
        if (vR.z > 4.4) rc = mix(rc, vec3(0.72), rn * (1.0 - smoothstep(0.06, 0.10, rx)) * step(0.55, fract(vR.y / 9.0)));
        diffuseColor.rgb = rc * mix(1.0, 0.36, uCNuit);`)
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>\n${airDe('vec3(vRw.x, 0.0, vRw.y)')}`);
  };
  mRoute.customProgramCacheKey = () => 'couronne-route';
  const rubans = [];
  function* batirRoutes() {
    const T = new Map(), TR = 2048;
    for (const r of D.routes) {
      yield; const w = r[1] / 4 + 1.7, P = []; // (demi-largeur : chaussée + trottoirs)
      for (let i = 2; i + 1 < r.length; i += 2) { if (P.length) { const [a, b] = P[P.length - 1], l = Math.hypot(r[i] - a, r[i + 1] - b), n = Math.ceil(l / 22); for (let q = 1; q < n; q++) P.push([a + ((r[i] - a) * q) / n, b + ((r[i + 1] - b) * q) / n]); } P.push([r[i], r[i + 1]]); }
      if (P.length < 2) continue; const m = P[P.length >> 1], k = Math.floor((m[0] + 8192) / TR) * 16 + Math.floor((m[1] + 8192) / TR); if (!T.has(k)) T.set(k, { p: [], a: [], i: [], x: (Math.floor((m[0] + 8192) / TR) + 0.5) * TR - 8192, z: (Math.floor((m[1] + 8192) / TR) + 0.5) * TR - 8192 });
      const G2 = T.get(k); let s = 0;
      let coupe = true;
      P.forEach(([x, z], q) => {
        if (surPiste(x, z, w, -60, 1760, -60, 60)) { coupe = true; return; }
        const a = P[Math.max(0, q - 1)], b = P[Math.min(P.length - 1, q + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if (q) s += Math.hypot(x - P[q - 1][0], z - P[q - 1][1]);
        const o = G2.p.length / 3; for (const e of [-1, 1]) { const X = x + nx * w * e, Z = z + nz * w * e; G2.p.push(X, Math.max(baseDe(X, Z), baseDe(x, z)) + (dehors(X, Z) < 0 ? 0.07 : 0.22), Z); G2.a.push(e, s, w); } if (!coupe) G2.i.push(o - 2, o - 1, o, o - 1, o + 1, o); coupe = false;
      });
    }
    for (const t of T.values()) {
      yield; const g = new THREE.BufferGeometry(), n = t.p.length / 3, nor = new Int8Array(n * 3); for (let i = 1; i < nor.length; i += 3) nor[i] = 127;
      g.setAttribute('position', new THREE.Float32BufferAttribute(t.p, 3)); yield; g.setAttribute('aR', new THREE.Float32BufferAttribute(t.a, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setIndex(t.i); g.computeBoundingSphere();
      const M = new THREE.Mesh(g, mRoute); M.name = `couronne-routes-${t.x}-${t.z}`; M.visible = false; rubans.push([M, t.x, t.z]); file.push(M);
    }
  }

  // ---------- la nuit : un point de lumière tous les ~40 m le long des vraies routes
  function* batirLampes() {
    const pos = [], col = [];
    for (const r of D.routes) { if (!(pos.length % 97)) yield; const imp = r[0], pas = imp < 3 ? 34 : imp < 5 ? 44 : 60, off = r[1] / 4 + 1; let acc = 0, c = 1;
      for (let i = 2; i + 3 < r.length; i += 2) { const dx = r[i + 2] - r[i], dz = r[i + 3] - r[i + 1], l = Math.hypot(dx, dz); if (l < 0.1) continue; let t = pas - acc; for (; t < l; t += pas) { c = -c; const x = r[i] + (dx * t - dz * off * c) / l, z = r[i + 1] + (dz * t + dx * off * c) / l; if (dehors(x, z) < 0 || surPiste(x, z, 0, -60, 1800, -330, 120)) continue; const h = hach(Math.round(x), Math.round(z)), K = h < 0.3 ? [0.82, 0.88, 1] : h < 0.7 ? [1, 0.62, 0.25] : [1, 0.78, 0.48], k = (imp < 4 ? 1 : 0.7) * (0.7 + 0.5 * h); pos.push(x, baseDe(x, z) + 6, z); col.push(K[0] * k, K[1] * k, K[2] * k); } acc = l - (t - pas); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); C.lampes = pos.length / 3;
    const M = new THREE.ShaderMaterial({ uniforms: { uNuit: AIR_U.uNuit, uN: U.uCNuit, uS: (C.uS = { value: 500 }), uCCar: U.uCCar }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 color; uniform float uN, uS, uNuit; uniform vec4 uCCar; varying vec3 vC; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z, px = clamp(2.6 * uS / max(d, 1.0), 1.5, 9.0), a = exp(-d / 6500.0) * uN * uNuit * min(1.0, px / 2.0); if (uCCar.y > uCCar.x && position.x > uCCar.x && position.x < uCCar.y && position.z > uCCar.z && position.z < uCCar.w) a = 0.0; vC = color * a; gl_PointSize = a > 0.003 ? px : 0.0; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float r = clamp(1.0 - dot(q, q) * 4.0, 0.0, 1.0); gl_FragColor = vec4(vC * (0.35 + 1.1 * r * r), 1.0); }' });
    const p = new THREE.Points(g, M); p.name = 'couronne-lampes'; p.visible = false; C.points = p; file.push(p);
  }

  // ---------- chargement
  const anciens = () => { // la banlieue inventée s'en va ; le disque de campagne ne reste qu'au-delà
    for (const nom of ['campagne-collines', 'banlieue-3d']) { const o = scene.getObjectByName(nom); if (o) { o.visible = false; o.removeFromParent(); o.geometry.dispose(); o.dispose?.(); } }
    if (ctx.banlieueBord) { ctx.banlieueBord.uCouPhoto.value = U.uCPres.value; ctx.banlieueBord.uCouK.value = 1; ctx.banlieueBord.uCouHiver.value = U.uCHiver.value; ctx.banlieueBord.uCouTrou.value = L1 - 80; }
  };
  /** monde caché : on fait venir les fichiers dans le cache du navigateur, on ne bâtit rien (deux mondes en mémoire) ; bâti dès qu'on est arrivé */
  C.prevenir = () => { C.presse = true; (async () => { for (const f of ['couronne.json', 'bati.bin', 'sol-pres.webp', 'sol-loin.webp', 'eau.png', 'bois.png']) await fetch(`/couronne/${f}`).then((r) => r.blob()).catch(() => {}); })(); };
  C.charger = () => (C.promesse ??= (async () => {
    C.etat = 'charge'; const t0 = performance.now(), q = qualite?.();
    const px = Math.min(renderer.capabilities.maxTextureSize, q === 'bas' ? 1024 : q === 'moyen' ? 2048 : 3072);
    const [d, tampon, pres, loin, eau, bo] = await Promise.all([fetch('/couronne/couronne.json').then((r) => { if (!r.ok) throw new Error(`couronne ${r.status}`); return r.json(); }), Promise.all(['/couronne/bati.bin', '/bron/bati-est.bin'].map((f, i) => fetch(f).then((r) => (r.ok || !i ? r.arrayBuffer() : null)).catch((e) => { if (!i) throw e; return null; }))).then(coller), image('sol-pres.webp', px), image('sol-loin.webp'), image('eau.png'), image('bois.png')]);
    D = d; L0 = d.pres; L1 = d.loin; N = d.n; PAS = (2 * L1) / (N - 1); await souffle();
    const dec = (s) => { const u = u16(s), f = new Float32Array(u.length); for (let i = 0; i < f.length; i++) f[i] = u[i] / 20 + 100; return f; }; const al = dec(d.relief); await souffle(); niv = dec(d.niveau); alt = al; /* (les deux ensemble : une lecture entre les deux plantait) */ d.relief = d.niveau = null;
    const tex = (im, srgb, mip = true, fmt = THREE.RGBAFormat) => { const t = new THREE.Texture(im); t.format = fmt; t.flipY = false; t.premultiplyAlpha = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.anisotropy = mip ? 4 : 1; t.needsUpdate = true; return t; };
    U.uCPres.value = tex(pres, true); U.uCLoin.value = tex(loin, true); U.uCEau.value = tex(eau, false, false, THREE.RedFormat); U.uCHiver.value = currentSeason() === 'hiver' ? 1 : currentSeason() === 'automne' ? 0.5 : 0;
    { const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bo, 0, 0); bois = new Uint8Array(2048 * 2048); for (let j = 0; j < 2048; j += 128) { const s = g.getImageData(0, j, 2048, 128).data; for (let i = 0; i < 2048 * 128; i++) bois[j * 2048 + i] = s[i * 4]; const w = souffle(); if (w) await w; } c.width = c.height = 1; }
    { const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(loin, 0, 0, 1024, 1024); const s = g.getImageData(0, 0, 1024, 1024).data; verts = new Uint8Array(1024 * 1024); for (let i = 0; i < verts.length; i++) { const r = s[i * 4], v = s[i * 4 + 1], b = s[i * 4 + 2]; verts[i] = v > b + 5 && v > r - 14 && v > 62 && v < 150 ? 1 : 0; } g.drawImage(eau, 0, 0, 1024, 1024); const e = g.getImageData(0, 0, 1024, 1024).data; eaux = new Uint8Array(1024 * 1024); for (let i = 0; i < eaux.length; i++) eaux[i] = e[i * 4]; c.width = c.height = 1; await souffle(); } // (prés et champs verts de la photo : animaux/)
    for (const t of [U.uCPres.value, U.uCLoin.value, U.uCEau.value]) { renderer.initTexture(t); await new Promise((r) => setTimeout(r, 30)); } souffle.repartir();
    await derouler(batirSol(), souffle); await derouler(batirEau(), souffle); file.push('anciens'); preparerBois();
    await derouler(batirLyon(), souffle); await derouler(batirBati(tampon), souffle); await derouler(batirRoutes(), souffle); await derouler(batirLampes(), souffle); D.routes = null;
    C.etat = 'pret'; C.ms = Math.round(performance.now() - t0);
  })().catch((e) => { console.error('[couronne]', e); C.erreur = String(e?.stack ?? e); C.etat = 'echec'; }));

  function poser() {
    if (attente || !file.length) return; const o = file[0];
    if (o === 'anciens') { file.shift(); anciens(); return; }
    if (o === 'lyon') { file.shift(); C.lyon = true; if (C.dessous) { C.dessous.removeFromParent(); C.dessous.geometry.dispose(); C.dessous = null; } return; }
    if (!vus.has(o.material.uuid + !!o.isInstancedMesh)) {
      vus.add(o.material.uuid + !!o.isInstancedMesh); attente = true; const progs = new Set(); ctx.compilerPhoto?.([o], progs); const a = renderer.getRenderTarget();
      renderer.setRenderTarget(cible?.() ?? null); try { compilerLot(renderer, [o], camera, scene, progs); } finally { renderer.setRenderTarget(a); } attendrePrets(renderer, progs, 8000).then(() => { attente = false; }); return;
    }
    file.shift(); mettre(o);
  }

  // ---------- les Monts d'Or arrivent (orDansLyon.js) : ils reprennent leur région
  C.cacher = (sol, carre) => { U.uCOr.value.set(...(sol ?? [0, 0, 0, 0])); U.uCCar.value.set(...(carre ?? [0, 0, 0, 0])); px0 = 1e9; };
  /** la hauteur du sol a changé dans une région : on y repose les bâtiments */
  C.refaire = async (dans) => { for (const t of tuiles) { if (!dans(t.tx, t.tz)) continue; const a = t.M.geometry.attributes, P = a.iP.array, Q = a.iD.array; for (let i = 0; i < t.n; i++) { if (!(i & 63)) { const w = souffle(); if (w) await w; } const x = P[i * 2] / 2, z = P[i * 2 + 1] / 2; if (dehors(x, z) <= 0) continue; const L = Q[i * 4] / 2, W = Q[i * 4 + 1] / 4, an = (Q[i * 4 + 2] / 256) * Math.PI, c = Math.cos(an), s = Math.sin(an); let y = 1e9; for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.min(y, baseDe(x + u * L * c - v * W * s, z + u * L * s + v * W * c)); a.iY.array[i] = y; } a.iY.needsUpdate = true; } };
  let lampes = null; const dirL = new THREE.Vector3();
  let t = 0, depuis = 0, cache = false, plan = null, tH = 0;
  /** en l'air (avion, jetpack haut, parachute) : plus de 110 m au-dessus du sol, jusqu'à 60 m en redescendant */
  C.enVol = false; C.lyon = false; C.clair = 0; let reveille = Infinity, tReveil = 0;
  /** la vraie ville s'arrête à `r` mètres de l'œil, la légère prend la suite (appelé à chaque image) */
  function couper(p) {
    const on = C.lyon && !cache && !ctx.villePhoto?.(); if (GL.visible !== on) GL.visible = on; C.lyonVisible = on; if (!on) return false;
    // (en montant, le cercle se referme : au-dessus de la portée, plus rien de la vraie ville, 26/12/2026)
    // jamais plus loin que ce qui est RÉVEILLÉ (render/carres.js) : à Mach 1 puis en sautant de l'avion, la vraie ville revenait carré par
    // carré alors que la légère s'effaçait déjà, un anneau vide de 300 m (capture de Polo, 30/12/2026)
    const t = performance.now(), pret = (ctx.carres?.pret ?? Infinity) - 30; reveille = pret < reveille ? pret : Math.min(pret, Math.max(0, reveille) + Math.min(0.1, (t - tReveil) / 1000) * 900); tReveil = t;
    const r = vol.h > 0 ? Math.max(0, Math.min(porteeAuSol(ctx.viewDistance ?? 800) - 90, reveille)) : Math.max(200, Math.min((ctx.viewDistance ?? 800) - 90, reveille)), W = Math.min(160, r * 0.14), rc = r > 1 ? r - W / 2 : -1;
    U.uLy.value.set(p.x, p.z, rc, W); setFarCut(p, r > 1 ? -rc : -0.01, ctx.camera?.position ?? camera.position, W);
    if (carnet.sale) { carnet.sale = false; U.uLyM.value.needsUpdate = true; }
    for (const s of sols) s.m.visible = Math.hypot(s.x - p.x, s.z - p.z) + s.r > r - W; return true;
  }
  C.couper = couper;
  const v2 = new THREE.Vector2();
  ctx.updatables.push((dt) => {
    const p = controls.position; depuis += dt;
    if (C.etat === 'repos') { if (depuis > (C.presse ? 1.5 : 6) && !cadre.enAttente && !cadre.pause && !ctx.inHiFi && !ctx.dansCoco && !(ctx.prechauffeEnCours?.())) C.charger(); return; }
    poser(); if (globalThis.__orBudget) for (let k = 0; k < 8; k++) poser();
    cache = !!(ctx.inHiFi || ctx.dansCoco || (ctx.sousVoute || ctx.dansTunnel?.(p.x, p.z)) && !ctx.tunnelFv?.presOuest?.()); // (à la sortie ouest de Fourvière, on revoit déjà le pays)
    if (G.visible === cache) G.visible = !cache;
    U.uCNuit.value = lisse(0.42, 0.86, ctx.env?.night ?? 0); if (C.points) { C.points.visible = U.uCNuit.value > 0.02; renderer.getDrawingBufferSize(v2); C.uS.value = v2.y / 2 / Math.tan((camera.fov * Math.PI) / 360); }
    // la photo aérienne sous Lyon : vue de l'extérieur ou de très haut seulement (dedans, elle cacherait celle de farCity.js)
    if (C.dessous) {
      C.dessous.visible = dehors(p.x, p.z) > 250 || p.y > 1100;
      // elle est peinte sans lumière : on lui donne celle que reçoit un sol plat, sinon un carré de 7 km se détachait vu de 15 km (capture de Polo, 26/12/2026)
      if (C.dessous.visible) { const v = U.uPlat.value.set(0, 0, 0); lampes ??= scene.children.filter((o) => o.isDirectionalLight || o.isHemisphereLight || o.isAmbientLight); for (const l of lampes) { if (!l.visible) continue; let k = l.intensity / Math.PI; if (l.isDirectionalLight) k *= Math.max(0, dirL.copy(l.position).sub(l.target.position).normalize().y); v.x += l.color.r * k; v.y += l.color.g * k; v.z += l.color.b * k; } }
    }
    if (C.lyon && (tH -= dt) <= 0) { tH = 0.2; const h = p.y - (ctx.terrainHeight(p.x, p.z) ?? 0) + (dehors(p.x, p.z) > 12000 ? 3000 : 0), av = controls.vehicle?.plane && !controls.vehicle.remoteControl, v = !ctx.inHiFi && h > (av ? (C.enVol ? 4 : 9) : C.enVol ? 60 : 110); /* (aux commandes, dès qu'on a quitté le sol : au ras des toits, la vraie ville restait dessinée jusqu'à 1 700 m) */ vol.h = v ? hauteurComptee(h) : 0; if (v !== C.enVol) { C.enVol = v; ctx.refairePortee?.(); } }
    if (C.lyon && C.clair < 1) { C.clair = Math.min(1, C.clair + dt / 4); ctx.refairePortee?.(); } // (la brume se lève en quatre secondes, pas d'un coup)
    if (pres && (semis.length || pres.n)) { const D = Math.hypot(p.x - ux, p.z - uz), haut = p.y - (ctx.terrainHeight(p.x, p.z) ?? 0) > 260; if (D > 12) { ux = p.x; uz = p.z; if (!haut || pres.n) pres.maj(semis, p.x, p.z, haut); } } // (volume et photo se relaient entre 124 et 150 m)
    if ((t += dt) < (C.enVol ? 0.2 : 0.4)) return; t = 0; trierTuiles(p.x, p.y, p.z);
    if (arbres.length && !plan && Math.hypot(p.x - px0, p.z - pz0) > 260 && Math.max(Math.abs(p.x), Math.abs(p.z)) > B - 2200) { px0 = p.x; pz0 = p.z; plan = derouler(planter(p.x, p.z), souffle).catch((e) => console.error(e)).then(() => { plan = null; }); }
  });
  C.stats = () => ({ etat: C.etat, ms: C.ms, erreur: C.erreur, file: file.length, triangles: C.triangles, batiments: C.batiments, colliders: C.colliders, arbres: C.arbres, lampes: C.lampes, tranches: tranches.length, pires: [...tranches].sort((a, b) => b - a).slice(0, 8).map(Math.round) });
  C.tranches = tranches; C.U = U;
  return C;
}
