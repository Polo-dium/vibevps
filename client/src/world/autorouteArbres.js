// L'AUTOROUTE : ARBRES ET MAISONS DES BORDS (28/12/2026). Les bois de la BD TOPO, à leur hauteur relevée ; les mêmes
// arbres que Lyon (trees.js) : en volume à moins de 150 m (une réserve recopiée quand on avance), en photo au-delà
// (arbresLoin.js), une série par kilomètre, posée une fois.
import * as THREE from 'three';
import { bareCrownGeometry, bareCrownMaterial, bareTrunkGeometry, everCrownGeometry, everFoliageMaterial, planeBarkTexture, treeCrownGeometry, treeFoliageMaterial, treeTrunkGeometry, NEIGE_NU, NEIGE_CEDRE } from './trees.js';
import { imposteurArbre, fonduProche, FONDU1 } from './arbresLoin.js';
import { currentSeason } from './seasons.js';
import { lireDecor, PONT } from './autorouteTrace.js';
import { maisons } from './autorouteDecor.js';

const ouvrir = async (o) => new Uint8Array(await new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const PLAFOND = { bas: 550, moyen: 1500, eleve: 2800 }, PRES = FONDU1 + 14, N = 7;
const hash = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function creerArbres(ctx, { G, mettre, renderer, palier }) {
  const saison = currentSeason(), nu = saison === 'hiver', S = { arbres: 0, maisons: 0, erreur: null }; let K = null, sale = false, chantier = null; const file = [], G2 = new THREE.Group(); G2.name = 'autoroute-arbres-pres'; Object.assign(G2.userData, { noCull: true, noTile: true, garderLoin: true }); THREE.Object3D.prototype.add.call(G, G2);
  const col = new THREE.Color();
  const teinte = (ever, t) => {
    if (ever) return col.setRGB(0.09 + t * 0.06, 0.17 + t * 0.07, 0.09 + t * 0.05);
    if (nu) { const k = 0.82 + t * 0.36; return col.setRGB(k * 0.96, k * (0.93 + t * 0.05), k * (0.78 + t * 0.08)); }
    if (saison === 'automne') return t < 0.4 ? col.setRGB(1.9, 0.85, 0.35) : t < 0.7 ? col.setRGB(1.5, 1.05, 0.45) : col.setRGB(1, 0.95, 0.8);
    return col.setHSL(0.27 + t * 0.07, 0.45, 0.3 + t * 0.12);
  };
  function modeles() {
    const ec = planeBarkTexture(), tG = nu ? bareTrunkGeometry() : treeTrunkGeometry(), cG = nu ? bareCrownGeometry() : treeCrownGeometry(), eG = everCrownGeometry();
    const tM = fonduProche(new THREE.MeshLambertMaterial({ map: ec }), 'tronc'), cM = fonduProche(nu ? bareCrownMaterial().clone() : treeFoliageMaterial(0x5b8a3f), nu ? 'nu' : 'feuillu'), eM = fonduProche(everFoliageMaterial(), 'cedre'); tM.userData.noSeason = eM.userData.noSeason = true; if (nu) cM.userData.noSeason = true;
    const lF = ctx.photosArbres?.feuillu ?? imposteurArbre(renderer, [{ geo: tG, y: 1.2, map: ec, coul: nu ? new THREE.Color(0.6, 0.55, 0.54) : new THREE.Color(1, 0.55, 0.6) }, { geo: cG, y: 3.6, sy: 0.95, map: cM.map, test: cM.map ? 0.5 : 0, neige: nu ? NEIGE_NU : 1 }], { color: cM.color, noSeason: nu, densite: nu ? 0.95 : 1.1 });
    const lE = ctx.photosArbres?.persistant ?? imposteurArbre(renderer, [{ geo: tG, y: 1.2, map: ec, coul: new THREE.Color(1, 0.44, 0.47) }, { geo: eG, y: 3.7, sy: 1.1, map: eM.map, test: eM.map ? 0.5 : 0, neige: eM.map ? NEIGE_CEDRE : 1 }], { noSeason: true });
    ctx.photosArbres ??= { feuillu: lF, persistant: lE };
    const inst = (g, m, n, nom) => { const im = mettre(G2, new THREE.InstancedMesh(g, m, n), true); im.count = 0; im.frustumCulled = false; im.name = nom; im.setColorAt(0, col.setRGB(1, 1, 1)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return im; }, cap = 900;
    K = { lF, lE, cap, tronc: inst(tG, tM, cap, 'autoroute-troncs'), cour: inst(cG, cM, cap, 'autoroute-couronnes'), pers: inst(eG, eM, cap, 'autoroute-persistants') };
  }
  const poser = (im, k, sx, sy, x, y, z) => { const a = im.instanceMatrix.array, o = k * 16; a.fill(0, o, o + 16); a[o] = sx; a[o + 5] = sy; a[o + 10] = sx; a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1; im.instanceColor.array.set([col.r, col.g, col.b], k * 3); };
  const finir = (im, n) => { im.count = n; for (const [b, t] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) { b.clearUpdateRanges(); b.addUpdateRange(0, Math.max(1, n) * t); b.needsUpdate = true; } };

  function* planter(T, M, Dc, autour) {
    const [ox, oy, oz] = M.O, max = PLAFOND[palier()] ?? 1500, n = Dc.arbres.length / 4, L = new Float32Array(Math.min(n, max) * N), p = {}; let m = 0, f = 0, e = 0; const saut = n > max ? max / n : 1;
    const solDe = (s, d) => { T.a(s, p); if (Math.abs(d) < p.de - 2) return T.sol(s, d, p); const x = p.x - p.tz * d, z = p.z + p.tx * d; return autour(x, z) ?? T.sol(s, Math.sign(d) * (p.de - 1), p); };
    for (let i = 0; i < n && m < L.length / N; i++) {
      if ((i & 63) === 63) yield; const s = M.base + Dc.arbres[i * 4], d = Dc.arbres[i * 4 + 1], h = Dc.arbres[i * 4 + 2], c = Dc.arbres[i * 4 + 3], v = hash(M.k * 4096 + i, 5); if (Math.abs(d) > 70 && v > saut) continue; if (s > M.s1 || s < M.s0 || (M.massif && Math.abs(d) > T.de[Math.round(s / T.pas)] - 1)) continue; // (dans le massif de Chamonix, montagne.js plante déjà les siens)
      const y = solDe(s, d); if ((T.fl[Math.round(s / T.pas)] & PONT) && y + h > p.y - 2 && Math.abs(d + p.ec / 2) < p.ga + 6) continue;
      const q = Math.max(0.55, Math.min(5, h / (c ? 7.4 : 6.6))); L.set([p.x - p.tz * d, y - 0.15, p.z + p.tx * d, q, c ? q ** 0.8 * 0.72 : q ** 0.85 * (0.85 + v * 0.3), c, hash(M.k * 4096 + i, 9)], m++ * N); if (c) e++; else f++;
    }
    M.arb = L.subarray(0, m * N); sale = true; yield;
    for (const [ever, k] of [[0, f], [1, e]]) {
      if (!k) continue; const src = ever ? K.lE : K.lF, im = new THREE.InstancedMesh(src.geo, src.mat, k); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(k * 3), 3); let j = 0;
      for (let i = 0; i < m; i++) { if ((i & 255) === 255) yield; const o = i * N; if (L[o + 5] !== ever) continue; teinte(ever, L[o + 6]); poser(im, j++, L[o + 4] * (ever ? 1.05 : 1), L[o + 3] * 0.98, L[o] - ox, L[o + 1] - oy, L[o + 2] - oz); }
      im.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 820); im.name = `autoroute-bois-${ever}`; mettre(M.g, im); im.updateMatrixWorld(true); yield;
    }
    const B = Dc.maisons, nb = B.length / 10; if (nb && !M.massif && !(ctx.couronne && Math.max(Math.abs(ox), Math.abs(oz)) < 16000)) {
      const clo = []; for (let i = 0; i < nb; i++) if (B[i * 10 + 6] === 1 && B[i * 10 + 2] > 13) clo.push(i);
      const im = maisons(nb + clo.length), iT = im.geometry.attributes.iT.array, X = [(M.s0 + M.s1) / 2]; void X; let k = 0; const [cx, cz] = M.centre(Dc);
      const une = (x, z, Lg, l, a, h, pente, r, g, b) => { const c = Math.cos(a), s = Math.sin(a); let y = 1e9; for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const px = x + (u * Lg * c - v * l * s) / 2, pz = z + (u * Lg * s + v * l * c) / 2; y = Math.min(y, M.hauteur(px, pz)); } const m4 = im.instanceMatrix.array, o = k * 16; m4.fill(0, o, o + 16); m4[o] = c; m4[o + 2] = s; m4[o + 5] = 1; m4[o + 8] = -s; m4[o + 10] = c; m4[o + 12] = x - ox; m4[o + 13] = y - 0.6 - oy; m4[o + 14] = z - oz; m4[o + 15] = 1; iT.set([Lg, h + 0.6, l, pente], k * 4); im.instanceColor.array.set([r / 255, g / 255, b / 255], k * 3); k++; };
      for (let i = 0; i < nb; i++) { if ((i & 15) === 15) yield; const o = i * 10, [x, z, Lg, l, a, h, u] = B.subarray(o, o + 7); une(x + cx, z + cz, Lg, l, a, h, u === 2 || l > 18 ? 0.1 : u === 1 ? 1.1 : h > 11 ? 0.3 : 0.62, B[o + 7], B[o + 8], B[o + 9]); }
      for (const i of clo) { const o = i * 10, [x, z, Lg, , a, h] = B.subarray(o, o + 7), e = Lg / 2 + 1.4; une(x + cx + Math.cos(a) * e, z + cz + Math.sin(a) * e, 4.4, 4.4, a, h * 1.55 + 5, 3.4, 92, 88, 92); }
      im.count = k; im.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 820); im.name = 'autoroute-maisons'; mettre(M.g, im); im.updateMatrixWorld(true); S.maisons += k;
    }
  }
  function pres(px, py, pz, morceaux) {
    G2.position.set(Math.round(px), Math.round(py), Math.round(pz)); G2.updateMatrixWorld(true); const gx = G2.position.x, gy = G2.position.y, gz = G2.position.z; let n = 0, a = 0, b = 0;
    for (const M of morceaux.values()) { const L = M.arb; if (!L || Math.hypot(M.O[0] - px, M.O[2] - pz) > 900) continue;
      for (let o = 0; o < L.length; o += N) { const dx = L[o] - px, dz = L[o + 2] - pz; if (dx * dx + dz * dz > PRES * PRES || n >= K.cap) continue; const x = L[o] - gx, y = L[o + 1] - gy, z = L[o + 2] - gz, s = L[o + 3], w = L[o + 4], e = L[o + 5], t = L[o + 6], st = s ** 0.62;
        if (e) col.setRGB(0.2, 0.12, 0.09); else col.setRGB(0.52 + t * 0.2, 0.46 + t * 0.18, 0.38 + t * 0.16); poser(K.tronc, n++, st, s, x, y + 1.2 * s, z); teinte(e, t); if (e) poser(K.pers, a++, w * 1.05, s * 1.1, x, y + 3.7 * s, z); else poser(K.cour, b++, w, s * 0.95, x, y + 3.6 * s, z); } }
    finir(K.tronc, n); finir(K.pers, a); finir(K.cour, b); S.arbres = n;
  }
  let ux = 1e9, uz = 1e9;
  return {
    maj(T, morceaux, decor, J, autour, { ms, occupe, p }) {
      if (decor) for (const M of morceaux.values()) if (M.pret && M.aPlanter && ((M.attend ??= performance.now()) < performance.now() - 8000 || !ctx.alpes.montre || [[0, 0], [600, 600], [-600, 600], [600, -600], [-600, -600]].every(([a, b]) => ctx.alpes.fin(M.O[0] + a, M.O[2] + b)))) { // (les versants d'abord : semés sur le relief de loin, les arbres flottaient)
        M.aPlanter = false; const [d, l] = J.decor[M.k] ?? [0, 0]; if (!l) continue;
        const o2 = {}; M.hauteur = (x, z) => { const o = T.projeter(x, z, 205, null, o2); return o && Math.abs(o.d) < o.p.de - 2 ? T.sol(o.s, o.d, o.p) : autour(x, z) ?? M.O[1]; };
        const i0 = M.k * T.km, ic = i0 + ((Math.min(T.n - 1, i0 + T.km) - i0 + 1) >> 1); M.centre = () => [T.xz[ic * 2], T.xz[ic * 2 + 1]];
        ouvrir(decor.subarray(d, d + l)).then((z) => { if (morceaux.get(M.k) === M) { K ?? modeles(); file.push([M, planter(T, M, lireDecor(z), autour)]); } }).catch((e) => { S.erreur = String(e); });
      }
      if (!chantier && file.length && !occupe) chantier = file.shift();
      if (chantier) { const t0 = performance.now(); do { if (morceaux.get(chantier[0].k) !== chantier[0]) { chantier = null; break; } if (chantier[1].next().done) { chantier = null; break; } } while (performance.now() - t0 < ms); }
      if (K && (sale || Math.hypot(p.x - ux, p.z - uz) > 14)) { sale = false; ux = p.x; uz = p.z; pres(p.x, p.y, p.z, morceaux); }
    },
    oublier() { sale = true; }, get occupe() { return !!chantier || file.length > 0; }, stats: () => ({ ...S, file: file.length + (chantier ? 1 : 0) }),
  };
}
