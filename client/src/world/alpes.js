// LES ALPES, DE LYON AU CERVIN (27/12/2026, Polo : « connecter Chamonix et les Alpes ») : 287 × 172 km de vrai relief et
// de vraie photo aérienne, vus en vol — dans la page de Lyon comme dans celle de Chamonix, ce qui permet de passer de
// l'une à l'autre au-dessus de la même montagne (versChamonix.js). Données : tools/alpes/alpes.py, shared/alpes.js.
//   de loin   relief à 512 m, photo à 70 m : 2,3 Mo, chargés au premier vol, en 54 morceaux
//   de près   carreaux de 8 km, relief à 64 m, photo à 16 m : ~100 Ko chacun, une réserve FIXE de places réutilisées
// Le pays de Lyon (couronne.js) et le massif de Chamonix (montagne.js) gardent leur place : le sol y est troué.
//   ctx.alpes = { etat, montre, charger(), hauteur(x, z), repere, stats() }
import * as THREE from 'three';
import { MASQ_U, MASQ_PARS } from '../render/autorouteMasque.js';
import { AIR_U, AIR_PARS, NEIGE_U, NEIGE_PARS, TON_PHOTO } from '../render/air.js';
import { TUILE, NX, NZ, X0, Z0, X1, Z1, TROU, CHAMONIX, repere, versLyon, decoder } from '../../../shared/alpes.js';
import { currentSeason } from './seasons.js';
import { lisse } from './hauteur.js';
import { compilerLot, attendrePrets } from '../render/prechauffe.js';

const RELIEF = 1.7; // pentes accentuées pour la LUMIÈRE seulement : sur la neige, le relief ne se lit que par elle
const PAS_LOIN = 512, NLX = 561, NLZ = 337, BLOC = 64, PAS = 64, N = 129, JUPE = 320, MARGE = 131;
const PLACES = { bas: 14, moyen: 30, eleve: 46 }, PORTEE = { bas: 15000, moyen: 26000, eleve: 34000 };
// au-delà, une maille sur deux, puis une sur quatre : à 6,5 km, 64 m ne font plus que six pixels de l'image dessinée — la carte graphique payait
// des triangles plus petits que ce qu'elle sait remplir (30/12/2026)
const FIN = [6500, 16000], LOIN2 = 90000;
const ouvrir = async (o) => new Uint8Array(await new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const lire = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
/** [hauteurs compressées, image] d'un morceau : u32 longueur, zlib, webp */
const separer = (o, d = 0) => { const n = new DataView(o.buffer, o.byteOffset + d, 4).getUint32(0, true); return [o.subarray(d + 4, d + 4 + n), o.subarray(d + 4 + n)]; };
const photo = (o) => createImageBitmap(new Blob([o], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

export function createAlpes(ctx, { renderer, scene, camera, controls, qualite, cible }) {
  const monde = ctx.ville ?? 'lyon'; if (!['lyon', 'chamonix', 'ciel'].includes(monde) || !ctx.worldBound || typeof DecompressionStream === 'undefined' || new URLSearchParams(location.search).has('noalpes')) return null;
  const R = repere(monde), aLyon = monde !== 'chamonix', ciel = monde === 'ciel', S = { etat: 'repos', montre: false, erreur: null, ms: 0, repere: R, prets: 0, poses: 0 };
  const G = new THREE.Group(); G.name = 'alpes'; G.visible = false; Object.assign(G.userData, { noCull: true, noTile: true, noShadow: true, horsPanorama: true }); scene.add(G); G.updateMatrixWorld(true);
  const mettre = (o) => { Object.assign(o.userData, { noCull: true, noTile: true, noShadow: true }); o.renderOrder = 2; THREE.Object3D.prototype.add.call(G, o); };
  let version = '', existe = '', H = null, places = [], enCours = 0; const palier = () => qualite?.() ?? 'moyen';

  // ---------- matière : photo, neige de saison, bourgs la nuit, voile de l'air
  const vide = new THREE.DataTexture(new Uint8Array([90, 95, 80, 255]), 1, 1); vide.needsUpdate = true;
  const masque = new THREE.DataTexture(new Uint8Array(NX * NZ), NX, NZ, THREE.RedFormat); masque.magFilter = masque.minFilter = THREE.NearestFilter; masque.needsUpdate = true;
  const saison = currentSeason(), LIGNE = { hiver: 900, printemps: 1900, ete: 2950, automne: 2300 }[saison], LIGNE_CHAM = { hiver: 200, printemps: 1700, ete: 2900, automne: 2100 }[saison];
  const U = { uLoin: { value: vide }, uMasq: { value: masque }, uRep: { value: new THREE.Vector4(R.sx, R.sz, R.tx, R.tz) }, uRepY: { value: R.ty }, uTrou: { value: 0 }, uTrouC: { value: aLyon ? 0 : CHAMONIX.demi - 45 },
    uCNuit: { value: 0 }, uCHiver: { value: 0 }, uLig: { value: new THREE.Vector2(LIGNE, LIGNE_CHAM) }, ...AIR_U, ...NEIGE_U };
  const C0 = repere('chamonix'), cx = -C0.tx / C0.sx, cz = -C0.tz / C0.sz;
  /** `ruban` : le sol de l'autoroute (autoroute.js), sa photo déroulée le long de la route, le même ton que le reste */
  /*  `plein` : le même sans aucun `discard`. Un matériau troué n'écrit sa profondeur qu'à la fin : derrière une crête, tout ce qui est caché
   *  était quand même calculé, crête après crête (30/12/2026). Seuls les morceaux vraiment troués (Lyon, Chamonix, autoroute, relief fin posé
   *  dessus) gardent la version trouée : `choisir`. */
  function matiere(fin, ruban = false, plein = false) {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, fog: ruban }); m.defines = { NO_SNOW: '' }; m.userData.noSeason = true; m.userData.air = true;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, ruban ? {} : MASQ_U, fin ?? {});
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${ruban ? 'attribute vec2 aRub;' : ''} varying vec3 vAw; varying vec2 vAp; varying float vAn;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvAw = (modelMatrix * vec4(transformed, 1.0)).xyz; vAp = ' + (ruban ? 'aRub' : 'position.xz') + '; vAn = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vAw; varying vec2 vAp; varying float vAn; uniform sampler2D uLoin, uMasq; uniform vec4 uRep; uniform vec2 uLig; uniform float uRepY, uTrou, uTrouC, uCNuit, uCHiver; ${fin ? 'uniform sampler2D uFin; uniform float uFk;' : ''}
        ${AIR_PARS} ${NEIGE_PARS} ${TON_PHOTO} ${ruban ? '' : MASQ_PARS}
        float aH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float aN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aH(i), aH(i + vec2(1, 0)), f.x), mix(aH(i + vec2(0, 1)), aH(i + 1.0), f.x), f.y); }
        float aM(vec2 p) { return texture2D(uMasq, (p - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${(NX * TUILE).toFixed(1)}, ${(NZ * TUILE).toFixed(1)})).r; }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec2 aL = (vAw.xz - uRep.zw) / uRep.xy; // repère de Lyon
          ${ruban || plein ? '' : `if (sousAutoroute(vAw.xz)) discard;
          if (uTrou > 0.5 && max(abs(aL.x), abs(aL.y)) < uTrou) discard;
          if (uTrouC > 0.5 && max(abs(vAw.x), abs(vAw.z)) < uTrouC) discard;`}
          ${fin || plein ? '' : '{ const float E = 420.0; if (min(min(aM(aL + vec2(E, E)), aM(aL + vec2(-E, E))), min(aM(aL + vec2(E, -E)), aM(aL - vec2(E, E)))) > 0.5) discard; }'}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 aP = texture2D(uLoin, (aL - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${(NX * TUILE).toFixed(1)}, ${(NZ * TUILE).toFixed(1)})).rgb;
          float aDet = 1.0; ${fin ? `vec3 aP1 = texture2D(uFin, ${ruban ? 'vec2(vAp.x, vAp.y * 0.5 + 0.5)' : `vAp / ${TUILE.toFixed(1)} + 0.5`}).rgb; aDet = mix(1.0, clamp(dot(aP1, vec3(0.3, 0.6, 0.1)) / (dot(aP, vec3(0.3, 0.6, 0.1)) + 0.01), 0.55, 1.35), uFk); aP = mix(aP, aP1, uFk${ruban ? ' * (1.0 - 0.6 * smoothstep(0.86, 1.0, abs(vAp.y)))' : ''});` : ''}
          float aPx = max(length(dFdx(aL)), length(dFdy(aL))), aG = 0.0; // grain de près : la photo ne fait que 16 m par pixel
          if (aPx < 9.0) aG += (aN(aL * 0.13) - 0.5) * (1.0 - smoothstep(3.0, 9.0, aPx)) * 0.26; if (aPx < 1.6) aG += (aN(aL * 0.8) - 0.5) * (1.0 - smoothstep(0.4, 1.6, aPx)) * 0.34;
          ${ruban ? `{ // de près : herbe rase, mottes et cailloux (la photo ne descend pas sous le mètre)
            vec2 aQ2 = vec2(vAp.x * 1024.0, sign(vAp.y) * pow(abs(vAp.y), 1.35) * 200.0); float p1 = 1.0 - smoothstep(0.03, 0.16, aPx), p2 = 1.0 - smoothstep(0.12, 0.6, aPx), n1 = aN(aQ2 * vec2(9.0, 13.0)), n2 = aN(aQ2 * 2.3 + 7.0), n3 = aN(aQ2 * 0.45 + 3.0);
            aG += p1 * (n1 - 0.5) * 0.75 + p2 * ((n2 - 0.5) * 0.42 + (n3 - 0.5) * 0.25); float touffe = smoothstep(0.52, 0.78, n2 * 0.6 + n3 * 0.5) * p2; aP = mix(aP, aP * vec3(0.72, 0.86, 0.58), touffe * 0.7); aP = mix(aP, aP * vec3(1.18, 1.10, 0.92), smoothstep(0.66, 0.9, n1) * p1 * 0.5); }` : ''}
          vec3 aC = cTon(aP) * (1.0 + aG); float aAlt = vAw.y - uRepY;
          // neige de la saison : plus bas près du Mont-Blanc, ni sur les parois ni sous les sapins
          float aLg = mix(uLig.y, uLig.x, smoothstep(14000.0, 60000.0, distance(aL, vec2(${cx.toFixed(1)}, ${cz.toFixed(1)}))));
          float aS = aAlt < aLg - 490.0 ? 0.0 : aAlt > aLg + 740.0 ? 1.0 : smoothstep(aLg - 200.0, aLg + 450.0, aAlt + (aN(aL * 0.0021) - 0.5) * 420.0 + (aN(aL * 0.013) - 0.5) * 160.0), aLum = dot(aP, vec3(0.3, 0.6, 0.1));
          aS *= smoothstep(0.34, 0.60, vAn) * mix(0.16, 1.0, smoothstep(0.030, 0.105, aLum)) * mix(1.0 - smoothstep(-0.03, 0.02, aP.b - max(aP.r, aP.g) * 1.12), 1.0, smoothstep(700.0, 1100.0, aAlt)); // (lacs ; plus haut, le bleu de la photo n'est que de l'ombre)
          aC = mix(aC, vec3(0.62, 0.67, 0.74) * (1.0 + aG * 0.4) * mix(1.0, aDet, 0.55), aS * 0.94);
          diffuseColor.rgb = min(aC, vec3(0.80, 0.84, 0.90)) * mix(1.0, 0.32, uCNuit);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (uCNuit > 0.004) { float aMx = max(aP.r, max(aP.g, aP.b)), aV = smoothstep(0.10, 0.20, aMx) * (1.0 - smoothstep(0.17, 0.30, (aMx - min(aP.r, min(aP.g, aP.b))) / (aMx + 0.001))) * (1.0 - smoothstep(700.0, 1100.0, aAlt)); { vec2 aQ = floor(aL / 62.0); float aE = 1.0 - smoothstep(9.0, 26.0, aPx); aV *= mix(0.42, step(0.62, aH(aQ)) * 9.0 * (1.0 - smoothstep(3.0, 9.0, length((fract(aL / 62.0) - 0.25 - 0.5 * vec2(aH(aQ + 3.0), aH(aQ + 7.0))) * 62.0))), aE); } totalEmissiveRadiance += vec3(1.0, 0.66, 0.34) * aV * uCNuit * uNuit * ' + (ruban ? '0.0' : '0.075') + '; }')
        .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
          if (uNeige.x > 0.004) { // neige du jour : la même que sur le pays de Lyon, qui s'éclaircit par plaques entre 25 et 70 km
            float aD = length(aL) + (aN(aL * 0.00021) - 0.5) * 34000.0 + (aN(aL * 0.0011) - 0.5) * 9000.0, aLac = smoothstep(-0.03, 0.02, aP.b - max(aP.r, aP.g) * 1.12) * (1.0 - smoothstep(700.0, 1100.0, aAlt));
            gl_FragColor.rgb = neigeVue(gl_FragColor.rgb, vAn, neigeBois(aC * 1.7) * (1.0 - aS) * (1.0 - aLac) * (1.0 - smoothstep(30000.0, 62000.0, max(aD, length(aL) * 0.6))) * (0.93 + 0.14 * (aN(aL * 0.011) - 0.5))); }
          ${ruban ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirTon, airK(vAw));' : `{ float aB = min(min(aL.x - ${X0.toFixed(1)}, ${X1.toFixed(1)} - aL.x), min(aL.y - ${Z0.toFixed(1)}, ${Z1.toFixed(1)} - aL.y)); // le relief s'arrête dans la brume, pas en falaise
            vec3 aQ = vec3(vAw.x, vAw.y - uRepY, vAw.z); float aK = airK(vAw) / max(uAirHaut, 0.001); aK = max(aK, clamp(1.0 - uAirHaut * 3.0, 0.0, 1.0)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uAirTon, max(aK, 1.0 - smoothstep(0.0, 26000.0, aB))); }`}`)
        .replace('uniform float uRepY', 'uniform float uNuit, uRepY');
    };
    m.customProgramCacheKey = () => `alpes-${ruban ? 'ruban' : fin ? 'fin' : 'loin'}${plein ? '-plein' : ''}`; return m;
  }

  /** le relief fin est-il arrivé ici (repère du monde) ? */
  S.fin = (x, z) => { const [lx, lz] = versLyon(R, x, z); return !!carreaux.get(Math.floor((lz - Z0) / TUILE) * NX + Math.floor((lx - X0) / TUILE))?.pret; };
  S.matiere = matiere; S.vide = vide;
  /** pour la carte (ui/carteAlpes.js) : la photo d'ensemble et ses hauteurs */
  S.carte = () => ({ im: U.uLoin.value.image, H, nx: NLX, nz: NLZ, pas: PAS_LOIN });

  // ---------- hauteurs (repère du monde courant)
  const carreaux = new Map(); // « i,j » → place
  const bil = (h, w, u, v, n) => { const i = Math.max(0, Math.min(w - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v))), a = Math.max(0, Math.min(1, u - i)), b = Math.max(0, Math.min(1, v - j)), k = j * w + i; return a >= b ? h[k] + (h[k + 1] - h[k]) * a + (h[k + w + 1] - h[k + 1]) * b : h[k] + (h[k + w + 1] - h[k + w]) * a + (h[k + w] - h[k]) * b; };
  /** altitude NGF au point (repère de Lyon) : le carreau fin s'il est là, sinon de loin */
  const altitude = (x, z) => {
    const i = Math.floor((x - X0) / TUILE), j = Math.floor((z - Z0) / TUILE), P = carreaux.get(j * NX + i);
    if (P?.pret) return bil(P.h, N, (x - X0 - i * TUILE) / PAS, (z - Z0 - j * TUILE) / PAS, N);
    return H ? bil(H, NLX, (x - X0) / PAS_LOIN, (z - Z0) / PAS_LOIN, NLZ) : null;
  };
  const dedans = (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1;
  /** hauteur du sol des Alpes dans ce monde, ou null (pas chargées, hors du rectangle, ou ailleurs : Lyon, Chamonix) */
  S.hauteur = (x, z) => {
    if (S.etat !== 'pret') return null; const [lx, lz] = versLyon(R, x, z);
    if (!dedans(lx, lz) || (aLyon && ctx.couronne && Math.max(Math.abs(lx), Math.abs(lz)) < TROU) || (!aLyon && Math.max(Math.abs(x), Math.abs(z)) < CHAMONIX.demi)) return null;
    const a = altitude(lx, lz); return a == null ? null : a + R.ty;
  };
  // raccord avec le sol qui occupe le trou : même hauteur au bord, puis la vraie en un kilomètre
  const solAvant = ctx.terrainHeight;
  const raccord = (x, z, y) => { // x, z : repère de Lyon ; y : altitude
    const [wx, wz] = [x * R.sx + R.tx, z * R.sz + R.tz], D = aLyon ? TROU : CHAMONIX.demi, d = Math.max(Math.abs(wx), Math.abs(wz)) - D; if (d < -300 || d > 1100) return y;
    if (aLyon && ctx.couronne?.sol(0, D - 10) == null) return y;
    const bx = Math.max(-D + 4, Math.min(D - 4, wx)), bz = Math.max(-D + 4, Math.min(D - 4, wz)), la = (aLyon ? ctx.couronne.sol(bx, bz) : solAvant(bx, bz)) - R.ty, [ex, ez] = versLyon(R, bx, bz);
    return y + (la - (altitudeBrute(ex, ez) ?? la)) * (1 - lisse(0, 1100, d));
  };
  let altitudeBrute = altitude;

  // ---------- de loin : 54 morceaux de 32 km
  const grands = []; // { m, geos, cx, cz, r, f } (repère de Lyon)
  function batirLoin() {
    const mat = matiere(null), sansTrou = matiere(null, false, true);
    for (let bj = 0; bj * BLOC < NLZ - 1; bj++) for (let bi = 0; bi * BLOC < NLX - 1; bi++) {
      const nx = Math.min(BLOC, NLX - 1 - bi * BLOC), nz = Math.min(BLOC, NLZ - 1 - bj * BLOC), nv = (nx + 1) * (nz + 1), nt = nv + 2 * (nx + nz + 2), pos = new Float32Array(nt * 3), nor = new Int8Array(nt * 4); let k = 0;
      const ox = X0 + (bi * BLOC + nx / 2) * PAS_LOIN, oz = Z0 + (bj * BLOC + nz / 2) * PAS_LOIN;
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
        const a = bi * BLOC + i, b = bj * BLOC + j, q = b * NLX + a, dx = (RELIEF * 1.25 * (H[b * NLX + Math.min(NLX - 1, a + 1)] - H[b * NLX + Math.max(0, a - 1)])) / (2 * PAS_LOIN), dz = (RELIEF * 1.25 * (H[Math.min(NLZ - 1, b + 1) * NLX + a] - H[Math.max(0, b - 1) * NLX + a])) / (2 * PAS_LOIN), l = Math.hypot(dx, 1, dz);
        pos[k * 3] = (X0 + a * PAS_LOIN - ox) * R.sx; pos[k * 3 + 1] = H[q]; pos[k * 3 + 2] = (Z0 + b * PAS_LOIN - oz) * R.sz;
        nor[k * 4] = (-dx / l) * 127; nor[k * 4 + 1] = 127 / l; nor[k * 4 + 2] = (-dz / l) * 127;
      }
      // jupe au bord du morceau : son voisin n'a pas forcément la même maille
      const r = nx + 1, bords = [[(t) => t, nx, 1], [(t) => nz * r + t, nx, 0], [(t) => t * r, nz, 0], [(t) => t * r + nx, nz, 1]], debuts = []; let q = nv;
      for (const [f, n] of bords) { debuts.push(q); for (let t = 0; t <= n; t++, q++) { const a = f(t); pos[q * 3] = pos[a * 3]; pos[q * 3 + 1] = pos[a * 3 + 1] - JUPE * 1.5; pos[q * 3 + 2] = pos[a * 3 + 2]; nor.copyWithin(q * 4, a * 4, a * 4 + 4); } }
      const indice = (p) => {
        const L = []; for (let j = 0; j < nz; j += p) for (let i = 0; i < nx; i += p) { const a = j * r + i; L.push(a, a + p * r + p, a + p, a, a + p * r, a + p * r + p); }
        bords.forEach(([f, n, dehors], e) => { for (let t = 0; t < n; t += p) { const a = f(t), b = f(t + p), a2 = debuts[e] + t, b2 = a2 + p; if (dehors) L.push(a, b, a2, b, b2, a2); else L.push(a, a2, b, b, a2, b2); } });
        return new THREE.BufferAttribute(new Uint16Array(L), 1);
      };
      const P = new THREE.BufferAttribute(pos, 3), Q = new THREE.BufferAttribute(nor, 4, true), geos = [1, 2].map((p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', Q); g.setIndex(indice(p)); return g; });
      geos[0].computeBoundingSphere(); geos[1].boundingSphere = geos[0].boundingSphere; // (nx et nz sont pairs partout)
      const m = new THREE.Mesh(geos[0], mat); grands.push({ m, geos, cx: ox, cz: oz, r: Math.hypot(nx, nz) * PAS_LOIN / 2, f: 0, mats: [mat, sansTrou], b: [X0 + bi * BLOC * PAS_LOIN, Z0 + bj * BLOC * PAS_LOIN, X0 + (bi * BLOC + nx) * PAS_LOIN, Z0 + (bj * BLOC + nz) * PAS_LOIN] }); m.name = 'alpes-loin'; m.position.set(ox * R.sx + R.tx, R.ty, oz * R.sz + R.tz); mettre(m);
    }
  }

  // ---------- de près : places réutilisées
  const NV = N * N, NJ = 4 * N; let index = null; // index[f] : pas 1, 2, 4 (jupes comprises)
  function indices() {
    const bords = [(t) => t, (t) => (N - 1) * N + t, (t) => t * N, (t) => t * N + N - 1];
    return [1, 2, 4].map((p) => {
      const L = []; for (let j = 0; j < N - 1; j += p) for (let i = 0; i < N - 1; i += p) { const a = j * N + i, b = a + p, d = a + p * N, c = d + p; L.push(a, c, b, a, d, c); }
      bords.forEach((f, e) => { for (let t = 0; t < N - 1; t += p) { const a = f(t), b = f(t + p), a2 = NV + e * N + t, b2 = a2 + p; if (e === 0 || e === 3) L.push(a, b, a2, b, b2, a2); else L.push(a, a2, b, b, a2, b2); } });
      return new THREE.BufferAttribute(new Uint16Array(L), 1);
    });
  }
  function place() {
    index ??= indices(); const U1 = { uFin: { value: vide }, uFk: { value: 0 } }, mat = matiere(U1), mats = [mat, matiere(U1, false, true)], geos = [0, 1, 2].map(() => new THREE.BufferGeometry()), pos = new THREE.BufferAttribute(new Float32Array((NV + NJ) * 3), 3), nor = new THREE.BufferAttribute(new Int8Array((NV + NJ) * 4), 4, true);
    geos.forEach((g, f) => { g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setIndex(index[f]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1500, 0), 7000); });
    const m = new THREE.Mesh(geos[1], mat); m.name = 'alpes-pres'; m.visible = false; mettre(m);
    return { m, mats, geos, pos, nor, U: U1, h: new Float32Array(N * N), cle: -1, pret: false, f: 1 };
  }
  // (par tranches : un carreau d'un bloc coûtait 15 à 80 ms, une fois par seconde à Mach 1 — les à-coups du vol, 27/12/2026)
  function* remplir(P, i, j, B, im) { // B : 131 × 131 hauteurs, une maille de marge
    const A = P.pos.array, Q = P.nor.array, ox = X0 + i * TUILE, oz = Z0 + j * TUILE; let mn = 1e9, mx = -1e9; const bordTrou = aLyon ? Math.max(Math.abs(ox + TUILE / 2), Math.abs(oz + TUILE / 2)) < TROU + TUILE : Math.hypot((ox + TUILE / 2) * R.sx + R.tx, (oz + TUILE / 2) * R.sz + R.tz) < CHAMONIX.demi * 1.42 + TUILE;
    if (bordTrou) { const avant = altitudeBrute; altitudeBrute = (x, z) => { const u = (x - ox) / PAS + 1, v = (z - oz) / PAS + 1; return u >= 0 && v >= 0 && u <= MARGE - 1 && v <= MARGE - 1 ? bil(B, MARGE, u, v, MARGE) : avant(x, z); };
      const E = new Float32Array(B.length), locale = altitudeBrute; for (let b = 0; b < MARGE; b++) { for (let a = 0; a < MARGE; a++) E[b * MARGE + a] = raccord(ox + (a - 1) * PAS, oz + (b - 1) * PAS, B[b * MARGE + a]); if (b % 8 === 7) { altitudeBrute = avant; yield; altitudeBrute = locale; } } altitudeBrute = avant; B = E; }
    for (let b = 0; b < N; b++) { if (b % 24 === 23) yield; for (let a = 0; a < N; a++) {
      const k = b * N + a, q = (b + 1) * MARGE + a + 1, y = B[q], dx = (RELIEF * (B[q + 1] - B[q - 1])) / (2 * PAS), dz = (RELIEF * (B[q + MARGE] - B[q - MARGE])) / (2 * PAS), l = Math.hypot(dx, 1, dz);
      A[k * 3] = (a * PAS - TUILE / 2) * R.sx; A[k * 3 + 1] = P.h[k] = y; A[k * 3 + 2] = (b * PAS - TUILE / 2) * R.sz; Q[k * 4] = (-dx / l) * 127; Q[k * 4 + 1] = 127 / l; Q[k * 4 + 2] = (-dz / l) * 127; if (y < mn) mn = y; if (y > mx) mx = y;
    } }
    [(t) => t, (t) => (N - 1) * N + t, (t) => t * N, (t) => t * N + N - 1].forEach((f, e) => { for (let t = 0; t < N; t++) { const k = f(t), s = NV + e * N + t; A[s * 3] = A[k * 3]; A[s * 3 + 1] = A[k * 3 + 1] - JUPE; A[s * 3 + 2] = A[k * 3 + 2]; Q.copyWithin(s * 4, k * 4, k * 4 + 4); } });
    P.pos.needsUpdate = P.nor.needsUpdate = true; for (const g of P.geos) { g.boundingSphere.center.set(0, (mn + mx) / 2, 0); g.boundingSphere.radius = Math.hypot(TUILE / 2, TUILE / 2, (mx - mn) / 2 + JUPE); }
    yield; let t = P.U.uFin.value; if (t === vide) { t = P.U.uFin.value = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = palier() === 'bas' ? 2 : 4; } else { t.image?.close?.(); t.image = im; }
    t.needsUpdate = true; renderer.initTexture(t); yield;
    P.m.position.set((ox + TUILE / 2) * R.sx + R.tx, R.ty, (oz + TUILE / 2) * R.sz + R.tz); P.m.updateMatrixWorld(true); P.U.uFk.value = 0; P.pret = true; P.m.visible = true; S.poses++; masque.image.data[j * NX + i] = 255; masque.needsUpdate = true; choisir();
  }
  /** quels morceaux sont troués ? (rectangles x0, z0, x1, z1 dans le repère de Lyon) */
  const loinDe = (b, m) => Math.max(Math.max(b[0], -b[2], b[1], -b[3]), 0) > m; // le carré ±m autour de l'origine ne le touche pas
  const troue = (b) => {
    if (U.uTrou.value > 0.5 && !loinDe(b, U.uTrou.value)) return true; const w = [b[0] * R.sx + R.tx, b[1] * R.sz + R.tz, b[2] * R.sx + R.tx, b[3] * R.sz + R.tz];
    if (U.uTrouC.value > 0.5 && !loinDe(w, U.uTrouC.value)) return true;
    const a = MASQ_U.uAutoR.value, l = 1 / a.z; return a.w > 0.5 && w[2] > a.x && w[0] < a.x + l && w[3] > a.y && w[1] < a.y + l;
  };
  function choisir() {
    const prets = []; for (const P of places) if (P.pret) { const x = X0 + (P.cle % NX) * TUILE, z = Z0 + Math.floor(P.cle / NX) * TUILE, b = [x, z, x + TUILE, z + TUILE]; prets.push(b); P.m.material = P.mats[troue(b) ? 0 : 1]; }
    for (const B of grands) B.m.material = B.mats[troue(B.b) || prets.some((b) => b[0] < B.b[2] && b[2] > B.b[0] && b[1] < B.b[3] && b[3] > B.b[1]) ? 0 : 1];
  }
  const lacher = (P) => { if (P.cle < 0) return; masque.image.data[P.cle] = 0; masque.needsUpdate = true; carreaux.delete(P.cle); P.cle = -1; P.pret = false; P.m.visible = false; };
  const echecs = new Map();
  async function demander(P, i, j) {
    const cle = j * NX + i; P.cle = cle; P.pret = false; carreaux.set(cle, P); enCours++;
    try { const o = await lire(`/alpes/t/${i}_${j}.bin?v=${version}`), [z, w] = separer(o), [a, im] = await Promise.all([ouvrir(z), photo(w)]); if (P.cle !== cle) { im.close?.(); return; } aPoser.push([P, i, j, decoder(a, MARGE), im, cle]); } catch (e) { if (P.cle === cle) { carreaux.delete(cle); P.cle = -1; } echecs.set(cle, performance.now()); S.erreur = String(e); } finally { enCours--; }
  }
  const aPoser = []; let pose = null; // carreaux reçus ; celui qu'on est en train de poser
  const distance = (lx, lz, i, j) => { const x0 = X0 + i * TUILE, z0 = Z0 + j * TUILE; return Math.hypot(Math.max(x0 - lx, 0, lx - x0 - TUILE), Math.max(z0 - lz, 0, lz - z0 - TUILE)); };
  /** carreau tout entier sous le massif de Chamonix (sa page a mieux) */
  const cache = (i, j) => { if (aLyon) return false; let m = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) m = Math.max(m, Math.abs((X0 + (i + a) * TUILE) * R.sx + R.tx), Math.abs((Z0 + (j + b) * TUILE) * R.sz + R.tz)); return m < CHAMONIX.demi - 45; };
  function trier() {
    const p = camera.position, [lx, lz] = versLyon(R, p.x, p.z), n = PLACES[palier()] ?? 30, D = PORTEE[palier()] ?? 26000, sol = Math.max(0, p.y - R.ty - 400), V = [];
    for (const P of places) if (P.pret) { const i = P.cle % NX, j = (P.cle - i) / NX, d = Math.hypot(distance(lx, lz, i, j), sol * 0.8), f = d < FIN[0] ? 0 : d < FIN[1] ? 1 : 2; if (f !== P.f) { P.f = f; P.m.geometry = P.geos[f]; } }
    for (const B of grands) { const f = Math.hypot(B.cx - lx, B.cz - lz) - B.r > LOIN2 ? 1 : 0; if (f !== B.f) { B.f = f; B.m.geometry = B.geos[f]; } }
    const r = Math.ceil(D / TUILE), ci = Math.floor((lx - X0) / TUILE), cj = Math.floor((lz - Z0) / TUILE);
    for (let j = Math.max(0, cj - r); j <= Math.min(NZ - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(NX - 1, ci + r); i++) { const d = distance(lx, lz, i, j); if (d < D && existe[j * NX + i] === '1' && !cache(i, j)) V.push([d, i, j]); }
    V.sort((a, b) => a[0] - b[0]); V.length = Math.min(V.length, n); const voulu = new Set(V.map((v) => v[2] * NX + v[1]));
    for (const P of places) if (P.cle >= 0 && !voulu.has(P.cle)) { const i = P.cle % NX, j = (P.cle - i) / NX; if (distance(lx, lz, i, j) > D * 1.2 || places.length >= n) P.libre = true; else P.libre = false; } else P.libre = false;
    for (const [, i, j] of V) {
      if (enCours >= 3) break; const cle = j * NX + i; if (carreaux.has(cle) || performance.now() - (echecs.get(cle) ?? -1e9) < 15000) continue;
      let P = places.find((q) => q.cle < 0); if (!P && places.length < n) places.push((P = place())); if (!P) { P = places.find((q) => q.libre && q.pret); if (P) lacher(P); } if (!P) break; demander(P, i, j);
    }
    S.prets = places.reduce((s, P) => s + (P.pret ? 1 : 0), 0); choisir();
  }

  // ---------- chargement
  S.charger = () => (S.fini ??= (async () => {
    S.etat = 'charge'; const t0 = performance.now();
    try {
      const r = await fetch('/alpes/index.json'); if (!r.ok) throw new Error(`index ${r.status}`); const J = await r.json(); version = J.version; existe = J.carreaux;
      const o = await lire(`/alpes/loin.bin?v=${version}`); if (String.fromCharCode(...o.subarray(0, 4)) !== 'ALL1') throw new Error('Alpes illisibles');
      const [z, w] = separer(o, 4), [a, im] = await Promise.all([ouvrir(z), photo(w)]); H = decoder(a, NLX);
      const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; renderer.initTexture(t); U.uLoin.value = t;
      batirLoin(); while (places.length < 1) places.push(place());
      { // les quatre programmes d'avance, avant de montrer quoi que ce soit (sinon : une image figée au premier virage)
        const progs = new Set(), a = renderer.getRenderTarget(), L = [...grands[0].mats.map((m) => new THREE.Mesh(grands[0].geos[0], m)), ...places[0].mats.map((m) => new THREE.Mesh(places[0].geos[0], m))]; renderer.setRenderTarget(cible?.() ?? null);
        try { compilerLot(renderer, L, camera, scene, progs); } finally { renderer.setRenderTarget(a); } await attendrePrets(renderer, progs, 8000); }
      S.etat = 'pret'; S.ms = Math.round(performance.now() - t0);
    } catch (e) { console.warn('[alpes]', e); S.erreur = String(e?.stack ?? e); S.etat = 'echec'; }
  })());
  ctx.terrainHeight = (x, z) => S.hauteur(x, z) ?? solSuite(x, z);
  let solSuite = solAvant;

  // ---------- loin de Lyon, plus rien de la ville ne part à la carte graphique (~300 appels pour des points noirs à l'horizon) ;
  // au-delà de 75 km, le pays autour non plus : le relief de loin comble le trou
  const caches = { ville: null, pays: null };
  const masquer = (cle, tri) => { const M = []; for (const o of scene.children) { if (o === G || o.isLight || o.isCamera || o.isSprite || o.userData.garderLoin || !tri(o)) continue; o.traverse((m) => { if (m.layers.mask) { M.push([m, m.layers.mask]); m.layers.mask = 0; } }); } caches[cle] = M; };
  const rendre = (cle) => { for (const [m, k] of caches[cle] ?? []) if (m.layers.mask === 0) m.layers.mask = k; caches[cle] = null; };
  const PAYS = /^(couronne|lyon-loin|bron|monts-dor)/, CIEL = /^(ciel|mer-de-nuages|nuages|horizon|alpes|campagne|region|pluie|neige)/;
  /** deux mondes vont tenir à la fois dans la mémoire de la carte graphique : celui qu'on ne voit plus la rend (three.js
   *  renvoie tout seul, à la demande, ce qu'on reverrait en faisant demi-tour) */
  S.alleger = () => {
    const vus = new Set(); let n = 0; const jeter = (o) => { if (o && !vus.has(o)) { vus.add(o); o.dispose(); n++; } };
    for (const cle of ['ville', 'pays']) for (const [m] of caches[cle] ?? []) {
      if (!m.geometry || m.isBatchedMesh || m.isSkinnedMesh) continue; jeter(m.geometry); if (m.isInstancedMesh) jeter(m);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const t of [mat?.map, mat?.normalMap, mat?.emissiveMap, mat?.roughnessMap]) if (t?.isTexture && !(t.image instanceof ImageBitmap)) jeter(t);
    }
    S.allege = n; return n;
  };
  function eloigner(d) {
    if (!aLyon || ciel || (ctx.autoroute?.sur && !caches.ville) || (ctx.prechauffeEnCours?.() && !caches.ville)) return; const g = controls.vehicle?.groupe;
    if (!caches.ville && d > 15500) masquer('ville', (o) => o !== g && !PAYS.test(o.name) && !CIEL.test(o.name) && o.renderOrder >= 0 && o.renderOrder < 900); else if (caches.ville && d < 14500) rendre('ville');
    if (!caches.pays && d > 76000) masquer('pays', (o) => PAYS.test(o.name)); else if (caches.pays && d < 72000) rendre('pays');
  }

  // ---------- chaque image
  let t = 0; S.enVol = false;
  ctx.updatables.push((dt) => {
    const p = camera.position, v = controls.vehicle, avion = !!(v?.plane && !v.remoteControl), ailleurs = ctx.inHiFi || ctx.dansCoco || ctx.inPocket?.(p.x, p.z), loin = aLyon && Math.max(Math.abs(p.x), Math.abs(p.z)) > TROU;
    S.enVol = !ailleurs && (avion || !!controls.skydiving);
    if (S.etat === 'repos' && ((S.enVol && p.y - R.ty > (aLyon ? 330 : 0)) || ctx.autoroute?.sur)) S.charger();
    // à Lyon : en l'air, ou posé quelque part dans les Alpes ; à Chamonix : dès qu'on y est arrivé en volant, et jusqu'à la fin
    const h = p.y + (aLyon ? 0 : 1e6), sansPays = aLyon && !ciel && !loin && !!ctx.couronne && ctx.couronne.etat !== 'pret' && ctx.couronne.etat !== 'echec', on = S.etat === 'pret' && !ailleurs && (ciel || (h > 250 && !(sansPays && AIR_U.uAirHaut.value < 0.34)) || loin); // (tant que le pays de Lyon charge, le relief de loin le remplaçait — et passait PAR-DESSUS la ville, tout blanc, seuls les toits et les lumières dépassaient : capture de Polo, 30/12/2026)
    S.montre = on; if (G.visible !== on) G.visible = on;
    eloigner(on ? Math.max(Math.abs(p.x), Math.abs(p.z)) : 0); if (!on) return;
    { const k = !aLyon || caches.pays ? 0 : ctx.couronne?.etat === 'pret' ? TROU - 20 : ciel ? 0 : ctx.worldBound - 30; // (le trou : le pays de Lyon, ou la seule ville en attendant)
      if (k !== U.uTrou.value) { U.uTrou.value = k; choisir(); } } U.uCNuit.value = lisse(0.42, 0.86, ctx.env?.night ?? 0); U.uCHiver.value = saison === 'hiver' ? 1 : saison === 'automne' ? 0.5 : 0;
    if (!pose && aPoser.length) { const [P, i, j, B, im, cle] = aPoser.shift(); if (P.cle === cle) pose = [remplir(P, i, j, B, im), P, cle]; else im.close?.(); }
    if (pose) { const t0 = performance.now(); do { if (pose[1].cle !== pose[2] || pose[0].next().done) { pose = null; break; } } while (performance.now() - t0 < 2.5); }
    for (const P of places) if (P.pret && P.U.uFk.value < 1) P.U.uFk.value = Math.min(1, P.U.uFk.value + dt * 1.6);
    if ((t += dt) > 0.25) { t = 0; trier(); }
  });
  S.stats = () => ({ etat: S.etat, ms: S.ms, erreur: S.erreur, places: places.length, prets: S.prets, enCours, montre: S.montre });
  return S;
}
