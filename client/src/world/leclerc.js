// CHAR LECLERC (27/12/2026, modèle de Polo : Meshy → tools/chars/leclerc.py) : caisse, tourelle et canon à part, galets et
// chenilles refaits en pièces mobiles (UN galet et UN maillon du modèle, répétés). creerLeclerc() → groupe ; nez en −z,
// chenilles à y = 0, axe de la tourelle à x = z = 0, 1 unité = 1 m.
//   userData : animer(dt, d), avancer(gauche, droite) (mètres), tourelle, elevation (rad), recul(), bouche(), charger()
import * as THREE from 'three';
import { detail } from '../render/detail.js';
import { chargerGlb, geometriePlate } from '../render/glb.js';

const FICHIERS = { pres: '/chars/leclerc.glb', loin: '/chars/leclerc-loin.glb' }, promesses = {};
const charger = (f) => (promesses[f] ??= chargerGlb(FICHIERS[f]).catch((e) => { console.warn('🛡️ Char non chargé :', e?.message); promesses[f] = null; return null; }));
// relevés sur le modèle (leclerc.py : reperes.json)
export const CANON = [0, 1.8055, -1.3608], BOUT = -5.0884, GABARIT = { L: 3.45, W: 1.74, H: 2.35 }, VISEUR = [0.62, 2.42, -1.55];
const VOIE = 1.2976, GALETS = [-1.7545, -0.9137, -0.0851, 0.7339, 1.5965, 2.481], Y_GALET = 0.3961, R_GALET = 0.32, PAS = 0.2537;
const K = 4.86, zy = (x, y) => [(x - 0.08) * K, (y + 0.3835) * K], POULIES = [[...zy(-0.445, -0.215), 0.35], [...zy(0.745, -0.222), 0.4]]; // poulie avant, barbotin arrière : [z, y, r]

// Contour de la chenille : enveloppe tendue autour des galets, de la poulie et du barbotin ; au sol elle court vers +z
const CONTOUR = (() => {
  const P = []; for (const [z, y, r] of [[GALETS[0], Y_GALET, Y_GALET], [GALETS[5], Y_GALET, Y_GALET], ...POULIES]) for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2; P.push([z + Math.cos(a) * r, y + Math.sin(a) * r]); }
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const croix = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const moitie = (L) => { const H = []; for (const p of L) { while (H.length > 1 && croix(H.at(-2), H.at(-1), p) <= 0) H.pop(); H.push(p); } H.pop(); return H; };
  const H = [...moitie(P), ...moitie([...P].reverse())], S = [0]; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length]; S.push(S[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return { H, S, long: S.at(-1), n: Math.round(S.at(-1) / PAS) };
})();
function surContour(s, out) { const { H, S, long } = CONTOUR; s = ((s % long) + long) % long; let lo = 0, hi = H.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } const a = H[lo], b = H[(lo + 1) % H.length], k = (s - S[lo]) / (S[lo + 1] - S[lo] || 1); out[0] = a[0] + (b[0] - a[0]) * k; out[1] = a[1] + (b[1] - a[1]) * k; return out; }

function matiere(src) {
  const std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale }); if (std) m.envMapIntensity = 0.7;
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb = pow(diffuseColor.rgb, vec3(0.9)) * ${std ? '1.12' : '1.2'};`).replace('#include <opaque_fragment>', 'if (any(isnan(outgoingLight)) || any(isinf(outgoingLight))) outgoingLight = diffuseColor.rgb * 0.3; outgoingLight = clamp(outgoingLight, 0.0, 12.0);\n#include <opaque_fragment>'); };
  m.customProgramCacheKey = () => `leclerc|${std}`; return m;
}
const geos = {}, geo = (M, n) => (geos[n] ??= geometriePlate(M[n]));
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), v3 = new THREE.Vector3(), e3 = new THREE.Vector3();

export function creerLeclerc() {
  const g = new THREE.Group(); g.name = 'leclerc'; const pres = new THREE.Group(), loin = new THREE.Group(), T = new THREE.Group(), Tl = new THREE.Group(), C = new THREE.Group(), tube = new THREE.Group();
  C.position.set(...CANON); C.add(tube); T.add(C); pres.add(T); loin.add(Tl); g.add(pres, loin); pres.visible = loin.visible = false;
  let okPres = false, okLoin = false, proche = false, roues = null, chenilles = null, rec = 0, sale = true; const d = [0, 0], dem = {}, a = [0, 0], b = [0, 0]; // d : mètres défilés à gauche, à droite
  const piece = (M, n) => { const o = M[n].clone(); o.material = matiere(M[n].material); o.castShadow = o.receiveShadow = true; return o; };
  const voir = () => { pres.visible = okPres && (proche || !okLoin); loin.visible = okLoin && !pres.visible; };
  const chargerPres = () => (dem.pres ??= charger('pres').then((M) => {
    if (!M) { dem.pres = null; return false; } pres.add(piece(M, 'caisse')); T.add(piece(M, 'tourelle')); tube.add(piece(M, 'canon'));
    roues = new THREE.InstancedMesh(geo(M, 'galet'), matiere(M.galet.material), 16); chenilles = new THREE.InstancedMesh(geo(M, 'maillon'), matiere(M.maillon.material), CONTOUR.n * 2);
    for (const o of [roues, chenilles]) { o.frustumCulled = false; o.castShadow = true; Object.assign(o.userData, { noCull: true }); pres.add(o); } okPres = sale = true; voir(); return true; }));
  const chargerLoin = () => (dem.loin ??= charger('loin').then((M) => { if (!M) { dem.loin = null; return false; } loin.add(piece(M, 'caisse')); Tl.add(piece(M, 'tourelle')); okLoin = true; voir(); return true; }));
  function train() {
    let i = 0; for (const c of [0, 1]) { const x = c ? VOIE : -VOIE; q.setFromAxisAngle(X, -d[c] / R_GALET); if (c) q.multiply(_demi); for (const z of GALETS) roues.setMatrixAt(i++, m4.compose(v3.set(x, Y_GALET, z), q, e3.set(1, 1, 1))); for (const [z, y, r] of POULIES) roues.setMatrixAt(i++, m4.compose(v3.set(x, y, z), q, e3.setScalar((r - 0.07) / R_GALET))); }
    const { n, long } = CONTOUR, pas = long / n; i = 0;
    for (const c of [0, 1]) for (let k = 0; k < n; k++) { const s = k * pas + (d[c] % pas); surContour(s - pas / 2, a); surContour(s + pas / 2, b); const tz = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tz, ty) || 1, uy = tz / l, uz = -ty / l; // (repère du maillon : x, dedans, sens de la marche)
      const z = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; m4.set(1, 0, 0, c ? VOIE : -VOIE, 0, uy, ty / l, y, 0, uz, tz / l, z, 0, 0, 0, 1); chenilles.setMatrixAt(i++, m4); }
    roues.instanceMatrix.needsUpdate = chenilles.instanceMatrix.needsUpdate = true; sale = false;
  }
  Object.assign(g.userData, {
    elevation: 0, tourelle: 0,
    /** mètres parcourus par chaque chenille depuis la dernière fois */
    avancer(gauche, droite) { if (!gauche && !droite) return; d[0] += gauche; d[1] += droite; sale = true; },
    animer(dt, dist) {
      if (dist < 1400) { chargerLoin(); if (dist < 170) chargerPres(); } const p = dist < (proche ? 120 : 105); if (p !== proche) { proche = p; voir(); }
      if (dist > 1600) return; T.rotation.y = Tl.rotation.y = this.tourelle; C.rotation.x = this.elevation; rec = Math.max(0, rec - dt * 1.7); tube.position.z = 0.62 * rec * rec;
      if (sale && pres.visible && roues) train();
    },
    recul() { rec = 1; },
    canonVisible(on) { tube.visible = on; }, // (dans le viseur, il barrait la vue)
    /** bout du canon et direction, dans le monde */
    bouche(p, dir) { g.updateMatrix(); g.updateMatrixWorld(true); C.updateWorldMatrix(true, false); p.set(0, 0, BOUT - CANON[2]).applyMatrix4(C.matrixWorld); return dir.set(0, 0, -1).transformDirection(C.matrixWorld); },
    pivot: (p) => { g.updateMatrixWorld(true); C.updateWorldMatrix(true, false); return p.setFromMatrixPosition(C.matrixWorld); },
    charger: () => Promise.all([chargerLoin(), chargerPres()]).then((r) => { proche = true; voir(); return r; }),
  });
  Object.defineProperty(g.userData, 'etat', { get: () => ({ okPres, okLoin, proche, maillons: CONTOUR.n }) });
  return g;
}
const _demi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
