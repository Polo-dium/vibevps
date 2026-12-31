// L'AUTOROUTE DE LYON À CHAMONIX (28/12/2026, Polo : « la course de 40 minutes, elle va être incroyable ») : le vrai
// tracé — A42, A40 dite « des Titans », N205, Route Blanche —, ses viaducs, ses tunnels, son relief à un mètre et la
// photo de ses bords, chargés kilomètre par kilomètre autour du joueur. Données : tools/autoroute/autoroute.py.
// Présente dans trois pages (Lyon, « ciel », Chamonix) : on passe de l'une à l'autre en roulant (autoroutePassage.js).
//   ctx.autoroute = { etat, sur, s, d, T, J, charger(), stats(), placer(s, …), … }
import * as THREE from 'three';
import { CHAMONIX, lieu, versMonde } from '../../../shared/alpes.js';
import { masquer, demasquer, suivreMasque } from '../render/autorouteMasque.js';
import { lireTrace, creerTrace, lis, marche, RUPT, PONT, TUN } from './autorouteTrace.js';
import { barrieres, batirDessus, batirLot, batirTubes, maisons, matiereChaussee, matiereLot, nuitMaisons } from './autorouteDecor.js';
import { tunnelDecor } from './tunnelDecor.js';
import { creerArbres } from './autorouteArbres.js';
import { poserPanneaux } from './autoroutePanneaux.js';

const DEVANT = { bas: 3, moyen: 5, eleve: 8 }, DERRIERE = { bas: 1, moyen: 2, eleve: 2 };
const ouvrir = async (o) => new Uint8Array(await new Response(new Blob([o]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
const VERSION = 1; // des données : +1 quand client/public/autoroute change (les navigateurs les gardent un an)
const ENTREE = 4448, ENTREE_XZ = [2367, -3067]; // m depuis Bellecour ; où c'est en ville (entreeAutoroute.js)
const W = [0, 0.045, 0.11, 0.2, 0.3, 0.42, 0.57, 0.77, 1]; // colonnes du talus, en part de ce qui reste après l'accotement

export function createAutoroute(ctx, { renderer, scene, camera, controls, qualite }) {
  const monde = ctx.ville ?? 'lyon'; if (!['lyon', 'ciel', 'chamonix'].includes(monde) || !ctx.alpes || ctx.sansAutoroute || new URLSearchParams(location.search).has('noautoroute')) return null;
  const R = ctx.alpes.repere, palier = () => qualite?.() ?? 'moyen';
  const A = { etat: 'repos', sur: false, s: 0, d: 0, T: null, J: null, ici: null, debut: 0, fin: 0, erreur: null, ms: 0, monde };
  const G = new THREE.Group(); G.name = 'autoroute'; Object.assign(G.userData, { noCull: true, noTile: true, garderLoin: true, horsPanorama: true }); scene.add(G); G.updateMatrixWorld(true);
  const mettre = (g, o, ombre = false) => { Object.assign(o.userData, { noCull: true, noTile: true, garderLoin: true, noShadow: !ombre }); o.castShadow = ombre; THREE.Object3D.prototype.add.call(g, o); return o; };
  let T = null, decor = null; const morceaux = new Map(), textures = [];
  /** le sol d'à côté, celui qu'on voit au-delà du ruban */
  const autour = (x, z) => ctx.alpes.hauteur(x, z) ?? (monde === 'lyon' ? ctx.couronne?.sol?.(x, z) : monde === 'chamonix' && dansMassif(x, z) ? ctx.groundAt(x, z) : null) ?? null, dansMassif = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < CHAMONIX.demi - 20;

  // ---------- données
  A.charger = () => (A.promesse ??= (async () => {
    A.etat = 'charge'; const t0 = performance.now();
    try {
      const lire = async (u, f) => { const r = await fetch(`/autoroute/${u}?v=${VERSION}`); if (!r.ok) throw new Error(`${u} ${r.status}`); return f === 'json' ? r.json() : new Uint8Array(await r.arrayBuffer()); };
      const [J, z] = await Promise.all([lire('index.json', 'json'), lire('trace.bin')]), brut = lireTrace(await ouvrir(z));
      for (let i = 0; i < brut.n; i++) { const [x, zz] = versMonde(R, brut.xz[i * 2], brut.xz[i * 2 + 1]); brut.xz[i * 2] = x; brut.xz[i * 2 + 1] = zz; brut.y[i] += R.ty; }
      T = A.T = creerTrace(brut); A.J = J; bornes(); lire('decor.bin').then((o) => { decor = o; for (const M of morceaux.values()) M.aPlanter = true; }).catch((e) => console.warn('[autoroute]', e));
      A.panneaux = poserPanneaux(A, { G, mettre, lieu: (la, lo) => versMonde(R, ...lieu(la, lo)) });
      A.etat = 'pret'; A.ms = Math.round(performance.now() - t0);
    } catch (e) { console.warn('[autoroute]', e); A.erreur = String(e?.stack ?? e); A.etat = 'echec'; }
  })());
  /** la partie qui existe dans ce monde : à Lyon, elle commence où finissent les vraies rues ; à Chamonix, voir autorouteChamonix */
  function bornes() {
    const N = A.J.numeros, n205 = N.findIndex((q) => q[1] === 'N205'); A.debut = 0; A.fin = Math.min(T.fin, N[n205 + 1]?.[0] ?? T.fin); // (à l'entrée de Chamonix, les vraies rues du bourg prennent la suite)
    if (monde === 'chamonix') { // dans le massif, dont le sol est plus fin : juste la route et ses talus ; à la fin, au niveau de la rue
      let i = 0; while (i < T.n - 1 && !dansMassif(T.xz[i * 2], T.xz[i * 2 + 1])) i++; A.massif = i * T.pas;
      for (let k = Math.max(0, i - 40); k < T.n; k++) { const e = Math.max(T.ga[k], T.dr[k]) + 13; T.de[k] = T.de[k] + (Math.min(T.de[k], e) - T.de[k]) * lis(i - 40, i - 4, k); }
      const f = Math.round(A.fin / T.pas), e = ctx.terrainHeight(T.xz[f * 2], T.xz[f * 2 + 1]) + 0.02 - T.y[f]; for (let k = Math.max(0, f - 25); k < T.n; k++) T.y[k] += e * lis(f - 25, f - 1, k);
      const avant = ctx.montagne?.sansArbres; if (ctx.montagne) ctx.montagne.sansArbres = (x, z) => { if (T.pres(x, z)) { const o = T.projeter(x, z, 60, null, {}); if (o && o.s < A.fin && Math.abs(o.d + o.p.ec / 2) < o.p.ga - o.p.ec / 2 + 5 && !T.tunnel(o.s)) return true; } return !!avant?.(x, z); };
    }
    if (monde === 'lyon') {
      // fin des vraies rues (quai Charles-de-Gaulle) ; le Rhône est tout près : ruban étroit d'abord, il s'élargit en 1 500 m
      const i = Math.round(ENTREE / T.pas); A.debut = i * T.pas; for (let k = i; k < T.n && (k - i) * T.pas < 2600; k++) { const e = T.ga[k] + 9; T.de[k] = e + (T.de[k] - e) * lis(700, 2600, (k - i) * T.pas); }
      // dans l'emprise de la ville, dont le sol n'est pas troué : la route passe en léger remblai par-dessus ; au départ, au niveau du quai
      const B = ctx.worldBound, V = []; let j = i; for (; j < T.n && Math.max(Math.abs(T.xz[j * 2]), Math.abs(T.xz[j * 2 + 1])) < B + 60; j++) { let g = -1e9; for (const d of [-T.ga[j] - 8, -T.ga[j], 0, T.dr[j], T.dr[j] + 8]) { const p = T.a(j * T.pas, {}); g = Math.max(g, ctx.terrainHeight(p.x - p.tz * d, p.z + p.tx * d)); } V.push(g); }
      A.finVille = j * T.pas; const e = V.map((g, k) => Math.max(0, g + 0.15 + 1.05 * lis(16, 150, k * T.pas) - T.y[i + k])); e[0] = ctx.terrainHeight(T.xz[i * 2], T.xz[i * 2 + 1]) + 0.12 - T.y[i];
      const L = e.map((_, k) => { if (k < 3) return e[k]; let q = 0, n = 0; for (let m = Math.max(0, k - 5); m <= Math.min(e.length - 1, k + 5); m++) { q += Math.max(e[m], e[k]); n++; } return q / n; }), der = L.at(-1) ?? 0; for (let k = i; k < T.n && k < j + 30; k++) T.y[k] += k < j ? L[k - i] : der * (1 - lis(0, 30, k - j)); for (let k = Math.max(0, i - 40); k < i; k++) T.y[k] = T.y[i];
    }
  }

  // ---------- le sol qu'on foule
  const O = {}; let sol0 = ctx.terrainHeight;
  const projeter = (x, z, o) => (T.pres(x, z) ? T.projeter(x, z, 205, A.sur && Math.hypot(x - controls.position.x, z - controls.position.z) < 60 ? A.s : null, o) : null);
  const poser = (x, z) => {
    if (A.etat !== 'pret') return null; const o = projeter(x, z, O); if (!o || o.s < A.debut || o.s > A.fin || Math.abs(o.d) > o.p.de) return null;
    const pieds = ctx.solY; return T.pose(o.s, o.d, o.p, pieds === undefined ? undefined : pieds, A.sousTerre);
  };
  ctx.terrainHeight = (x, z) => poser(x, z) ?? sol0(x, z);
  /** un arbre à moins de 9 m (troupeaux : animaux/regions.js) */
  A.boise = (x, z, s) => { const L = morceaux.get(Math.floor(s / (T.km * T.pas)))?.arb; if (!L) return false; let n = 0; for (let i = 0; i < L.length; i += 7) if (Math.abs(L[i] - x) < 14 && Math.abs(L[i + 2] - z) < 14 && ++n > 1) return true; return false; };
  A.dansTunnel = (x, z) => { if (!A.sousTerre || A.etat !== 'pret') return false; const o = projeter(x, z, {}); return !!o && T.tunnel(o.s) && T.tube(o.d, o.p) !== 0; };
  { const avant = ctx.dansTunnel; ctx.dansTunnel = (x, z) => A.dansTunnel(x, z) || !!avant?.(x, z); }
  /** hors de la ville et sur le ruban : pas de mur invisible, mais on ne quitte pas les abords à pied */
  A.borner = (p) => {
    if (A.etat !== 'pret' || !T.pres(p.x, p.z)) return false; const o = projeter(p.x, p.z, {}); if (!o || o.s < A.debut - 80) return false;
    const m = o.p.de - 3; if (Math.abs(o.d) > m && Math.max(Math.abs(p.x), Math.abs(p.z)) > (monde === 'lyon' ? ctx.worldBound - 40 : 0) && monde === 'lyon') { const e = o.d - Math.sign(o.d) * m; p.x += o.p.tz * e; p.z -= o.p.tx * e; } return true;
  };

  // ---------- un kilomètre
  function* batir(k) {
    const M = { k, g: new THREE.Group(), pret: false, base: k * T.km * T.pas, s0: Math.max(A.debut, k * T.km * T.pas), s1: Math.min(A.fin, (k + 1) * T.km * T.pas), aPlanter: true, poses: -1 }, i0 = Math.round(M.s0 / T.pas), i1 = Math.round(M.s1 / T.pas); morceaux.set(k, M);
    const mi = T.a((M.s0 + M.s1) / 2, {}), ox = Math.round(mi.x), oy = Math.round(mi.y), oz = Math.round(mi.z); M.g.position.set(ox, oy, oz); M.g.name = `autoroute-${k}`; Object.assign(M.g.userData, { noCull: true, noTile: true, garderLoin: true }); M.g.visible = false; THREE.Object3D.prototype.add.call(G, M.g); M.g.updateMatrixWorld(true);
    const au = (s) => { const p = T.a(s, {}); return { p, P: (d, h, v = 0) => [p.x - p.tz * d + p.tx * v - ox, p.y + h - oy, p.z + p.tx * d + p.tz * v - oz] }; };
    const enlAir = (i) => M.massif && !!(T.fl[i] & PONT) && ctx.groundAt(T.xz[i * 2], T.xz[i * 2 + 1]) < T.y[i] - 4;
    M.au = au; M.O = [ox, oy, oz]; M.massif = monde === 'chamonix' && dansMassif(ox, oz);
    // --- sol : 9 colonnes de chaque côté, 3 au milieu (sous les ponts, au-dessus des tunnels), une jupe
    const rangs = []; for (let i = i0; i <= i1; i++) { const t = !!(T.fl[i] & TUN), a = i > 0 && !!(T.fl[i - 1] & TUN), b = i < T.n - 1 && !!(T.fl[i + 1] & TUN); if (t && !a && i > i0) rangs.push([i, i - 1], [i, i]); else if (t && !b && i < i1) rangs.push([i, i], [i, i + 1]); else rangs.push([i, i]); }
    const NC = 23, nr = rangs.length, pos = new Float32Array(nr * NC * 3), nor = new Int8Array(nr * NC * 4), rub = new Float32Array(nr * NC * 2), idx = []; M.bords = [];
    const col = (p, c) => { // c 0..22 : jupe, 9 à gauche, 3 au centre, 9 à droite, jupe
      if (c === 0) return -p.de - 9; if (c === 22) return p.de + 9; if (c <= 9) return -(p.ga + 1 + (p.de - p.ga - 1) * W[9 - c]); if (c >= 13) return p.dr + 1 + (p.de - p.dr - 1) * W[c - 13]; return c === 10 ? -p.ga * 0.6 : c === 11 ? -p.ec / 2 : -p.ec / 2 + 0.03;
    };
    for (let r = 0; r < nr; r++) {
      if ((r & 15) === 15) yield; const [i, src] = rangs[r], q = au(i * T.pas), p = q.p, i2 = i + 1 < T.n && !!(T.fl[i + 1] & TUN) === !!(T.fl[src] & TUN) ? i + 1 : i, i3 = i > 0 && !!(T.fl[i - 1] & TUN) === !!(T.fl[src] & TUN) ? i - 1 : i;
      const y2 = T.y[i2], y3 = T.y[i3], h = []; for (let c = 0; c < NC; c++) { const d = col(p, c); h.push(T.solRang(src, Math.max(-p.de, Math.min(p.de, d)), p) - (enlAir(src) ? 5 : 0)); } // (sous un pont du massif, son sol à lui reste : rues, rivière)
      for (let c = 0; c < NC; c++) {
        const d = col(p, c), v = r * NC + c, [x, y, z] = q.P(d, h[c]); pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
        const a = Math.max(1, c - 1), b = Math.min(21, c + 1), du = (h[b] - h[a]) / (col(p, b) - col(p, a) || 1), e = Math.max(-p.de, Math.min(p.de, d)), ds = i2 === i3 ? 0 : (y2 + T.solRang(i2 === i ? src : i2, e, p) - y3 - T.solRang(i3 === i ? src : i3, e, p)) / ((i2 - i3) * T.pas), K = 1.5, nx = K * (du * p.tz - ds * p.tx), nz = K * (-du * p.tx - ds * p.tz), l = Math.hypot(nx, 1, nz);
        nor[v * 4] = (nx / l) * 127; nor[v * 4 + 1] = 127 / l; nor[v * 4 + 2] = (nz / l) * 127; rub[v * 2] = (i - k * T.km) / T.km; const f = (T.fl[src] & PONT) && c >= 9 && c <= 13 ? (c < 12 ? -p.ga - 6 - 5 * (c - 9) : p.dr + 6 + 5 * (13 - c)) : d; // sous un pont, la photo montre le tablier : on prend celle d'à côté
        rub[v * 2 + 1] = Math.sign(f) * Math.min(1, Math.abs(f) / p.dc) ** (1 / RUPT);
      }
      M.bords.push(enlAir(src) ? null : [p.x - ox, p.z - oz, p.tx, p.tz, p.de]);
      if (r < nr - 1) for (let c = 0; c < NC - 1; c++) { // le milieu n'existe que sous un pont ou sur un tunnel ; pas de sol en travers d'une tête
        const j = rangs[r + 1][0], tete = j === i, f = T.fl[src] | T.fl[rangs[r + 1][1]]; if (c >= 9 && c <= 12 && (tete || !(f & (PONT | TUN)))) continue;
        const u = r * NC + c, w = u + NC; idx.push(u, u + 1, w + 1, u, w + 1, w);
      }
    }
    yield; // sens des faces : à droite de la route et vers le haut
    const gs = new THREE.BufferGeometry(); gs.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gs.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); gs.setAttribute('aRub', new THREE.BufferAttribute(rub, 2)); gs.setIndex(idx); gs.computeBoundingSphere(); gs.boundingSphere.radius += 20;
    M.u = { uFin: { value: ctx.alpes.vide }, uFk: { value: 0 } }; const ms = ctx.alpes.matiere(M.u, true); ms.side = THREE.DoubleSide; M.sol = mettre(M.g, new THREE.Mesh(gs, ms)); M.sol.name = 'autoroute-sol'; M.sol.receiveShadow = true; M.NC = NC; M.rangs = rangs;
    fetch(`/autoroute/p${String(k).padStart(3, '0')}.webp?v=${VERSION}`).then((r) => { if (!r.ok) throw new Error(`photo ${k} ${r.status}`); return r.blob(); }).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then((im) => { if (morceaux.get(k) !== M) { im.close(); return; } textures.push([M, im]); }).catch((e) => { A.erreur = String(e); });
    yield;
    // --- chaussée
    const ds = 8, ns = Math.round((M.s1 - M.s0) / ds), P = [], AV = [], AW = [], AM = [], I = [], NC2 = 6;
    for (let r = 0; r <= ns; r++) {
      const s = M.s0 + r * ds, q = au(s), p = q.p, mu = marche(p), c = [-p.ga - 1, -p.ga, -p.ec / 2 - mu, -p.ec / 2 + mu, p.dr, p.dr + 1], tun = T.tunnel(Math.min(s + 0.5, M.s1)) || T.tunnel(s - 0.5) ? 1 : 0, pt = T.pont(s) ? 1 : 0;
      if (p.ec < 4) { c[2] = -p.ga * 0.3; c[3] = p.dr * 0.3; }
      for (let j = 0; j < NC2; j++) { const d = c[j]; P.push(...q.P(d, T.chaussee(d, p) - p.y - ((j === 0 || j === 5) && !pt ? 0.5 : 0))); AV.push(d, s - M.base, p.ec, p.ch); AW.push(tun, pt, p.dr, p.ga); AM.push(mu, p.oy); }
      if (r < ns) for (let j = 0; j < NC2 - 1; j++) { const u = r * NC2 + j, w = u + NC2; I.push(u, u + 1, w + 1, u, w + 1, w); }
      if ((r & 31) === 31) yield;
    }
    const gc = new THREE.BufferGeometry(); gc.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gc.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(P.length / 3 * 4).map((_, i) => (i % 4 === 1 ? 127 : 0)), 4, true)); gc.setAttribute('aV', new THREE.Float32BufferAttribute(AV, 4)); gc.setAttribute('aW', new THREE.Float32BufferAttribute(AW, 4)); gc.setAttribute('aM', new THREE.Float32BufferAttribute(AM, 2)); gc.setIndex(I); gc.computeBoundingSphere();
    const mc = mettre(M.g, new THREE.Mesh(gc, matiereChaussee())); mc.name = 'autoroute-chaussee'; mc.receiveShadow = true; yield;
    // --- volumes
    const L = yield* batirLot(T, M.s0, M.s1, au, (s, d, p) => T.sol(s, d, p)), tubes = yield* batirTubes(T, M.s0, M.s1, au, L); yield* batirDessus(T, A.J, M.s0, M.s1, au, (s, d, p) => T.sol(s, d, p), L); yield;
    const gl = L.geo(); if (gl) { M.lot = mettre(M.g, new THREE.Mesh(gl, matiereLot())); M.lot.name = 'autoroute-ouvrages'; M.lot.receiveShadow = true; }
    if (tubes) { const DT = tunnelDecor(); DT.mVoute.side = THREE.DoubleSide; M.tubes = mettre(M.g, new THREE.Mesh(tubes, DT.mVoute)); M.tubes.name = 'autoroute-tubes'; }
    border(M); M.pret = true; M.g.visible = true;
    const pts = []; for (let i = i0; i <= i1; i++) { const m = i * T.pas < (A.finVille ?? 0) || enlAir(i) ? -400 : T.de[i] - 5; pts.push(T.xz[i * 2], T.xz[i * 2 + 1], m, m); } masquer(k, pts);
  }
  /** le bord du ruban prend la hauteur du sol voisin (les carreaux des Alpes arrivent après, et s'affinent) */
  function border(M) {
    if (!M.sol) return; M.poses = ctx.alpes.poses; const p = M.sol.geometry.attributes.position, a = p.array, n = M.NC, [ox, oy, oz] = M.O;
    M.bords.forEach((q, r) => { if (!q) return; const [x, z, tx, tz, de] = q; for (const [c, d, m] of [[1, -de, 1], [2, -de, 0], [21, de, 1], [20, de, 0]]) { const o = (r * n + c) * 3, wx = x - tz * d + ox, wz = z + tx * d + oz; if (!m) continue; const h = autour(wx, wz); M.brut ??= {}; const cle = r * n + c, y0 = (M.brut[cle] ??= a[o + 1]), v = (M.brut[cle + 1e6] ??= a[(cle + (c === 1 ? 1 : -1)) * 3 + 1]); if (h == null) continue; const e = h - oy - y0; a[o + 1] = y0 + e; a[(cle + (c === 1 ? 1 : -1)) * 3 + 1] = v + e * 0.32; a[(cle + (c === 1 ? -1 : 1)) * 3 + 1] = y0 + e - 7; } }); p.needsUpdate = true;
  }
  const lacher = (k) => { const M = morceaux.get(k); if (!M) return; demasquer(k); M.g.removeFromParent(); M.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); if (M.u && M.u.uFin.value !== ctx.alpes.vide) { M.u.uFin.value.image?.close?.(); M.u.uFin.value.dispose(); } M.sol?.material.dispose(); morceaux.delete(k); };

  // ---------- barrières : seulement autour du joueur
  let murs = [], murS = -1e9;
  function barrer() {
    for (const m of murs) ctx.colliders.remove(m); murs = []; murS = A.s; if (!A.sur) return; const pas = 12, s0 = Math.max(A.debut + 4, A.s - 120), s1 = Math.min(A.fin, A.s + 260); let a = null;
    for (let s = Math.floor(s0 / pas) * pas; s <= s1; s += pas) {
      const p = T.a(s, {}), t = T.tunnel(s + pas / 2) || T.tunnel(s), B = barrieres(p, t), b = B.map((d) => [p.x - p.tz * d, p.z + p.tx * d, T.chaussee(d, p)]);
      if (a && a.length === b.length) a.forEach((u, e) => { const v = b[e], y = Math.min(u[2], v[2]), m = { minX: Math.min(u[0], v[0]) - 0.3, maxX: Math.max(u[0], v[0]) + 0.3, minZ: Math.min(u[1], v[1]) - 0.3, maxZ: Math.max(u[1], v[1]) + 0.3, minY: y - 1.5, maxY: Math.max(u[2], v[2]) + (t ? 4 : 1.15), seg: [u[0], u[1], v[0], v[1]] }; ctx.colliders.push(m); murs.push(m); }); a = b;
    }
  }

  // ---------- chaque image
  const arbres = creerArbres(ctx, { G, mettre, renderer, palier }), etalons = { bas: 1.2, moyen: 2.5, eleve: 3 }; let chantier = null, tri = 0, guet = 3, Q = {}; A.arbres = arbres;
  ctx.updatables.push((dt) => {
    const pj = controls.position, ailleurs = ctx.inHiFi || ctx.dansCoco || ctx.inPocket?.(pj.x, pj.z);
    // À LYON, EN APPROCHANT (31/12/2026, Polo, en F1 : « on continue, mais on peut pas ») : seule la course contre la montre la demandait ;
    // qui venait en balade roulait sur la route du décor et butait sur le bord de la carte
    if (A.etat === 'repos' && monde === 'lyon' && !ailleurs && (guet -= dt) <= 0) { guet = 0.5; const g = ctx.guide?.active; if (Math.hypot(pj.x - ENTREE_XZ[0], pj.z - ENTREE_XZ[1]) < 2400 || (g && Math.hypot(g.x - ENTREE_XZ[0], g.z - ENTREE_XZ[1]) < 700)) A.charger(); }
    if (A.etat !== 'pret') return; const o = ailleurs ? null : projeter(pj.x, pj.z, Q), sur = !!o && o.s >= A.debut - 30 && Math.abs(o.d) < o.p.de + 5;
    A.sur = sur; A.proche = sur || (!ailleurs && !!o); if (o) { A.s = o.s; A.d = o.d; A.ici = o.p; }
    if (sur) { const c = T.chaussee(o.d, o.p); A.sousTerre = T.tunnel(o.s) && pj.y < c + 6.4 && T.tube(o.d, o.p) !== 0; } else A.sousTerre = false;
    { const v = controls.vehicle; if (v && !v.plane && (sur || v.longue)) v.longue = Math.max(0, Math.min(1, (v.longue ?? 0) + (sur ? dt / 5 : -dt / 2))); } // (carPhysics.js : la vitesse de pointe s'allonge sur l'autoroute)
    if (sur ? Math.abs(A.s - murS) > 40 : murs.length) barrer();
    if ((tri -= dt) <= 0) {
      tri = 0.25; const p = palier(), av = DEVANT[p] ?? 5, ar = DERRIERE[p] ?? 2; let voulus = [];
      const c = sur ? A.s : (T.pres(pj.x, pj.z) ? T.projeter(pj.x, pj.z, 205)?.s : null) ?? (monde === 'lyon' && T.xz && Math.hypot(pj.x - T.a(A.debut, {}).x, pj.z - T.a(A.debut, {}).z) < 1500 ? A.debut + 10 : null) ?? (A.prevu != null && !controls.vehicle ? A.prevu : null);
      if (c != null && !ailleurs) { const km = T.km * T.pas, k = Math.floor(c / km), v = controls.vehicle, sens = v && A.ici ? Math.sign((v.vx ?? 0) * A.ici.tx + (v.vz ?? 0) * A.ici.tz) || A.sens || 1 : 1; A.sens = sens; for (let e = 0; e <= av; e++) { voulus.push(k + e * sens); if (e && e <= ar) voulus.push(k - e * sens); } voulus = voulus.filter((q) => q >= 0 && q * km < T.fin && (q + 1) * km > A.debut && q * km < A.fin); }
      for (const [k, M] of morceaux) if (!voulus.includes(k) && M.pret && M !== chantier?.M) { lacher(k); arbres.oublier(k); }
      if (!chantier) { const k = voulus.find((q) => !morceaux.has(q)); if (k != null) { const g = batir(k); chantier = { g, k }; } }
      A.panneaux?.maj(); suivreMasque(pj.x, pj.z); G.visible = !ailleurs; nuitMaisons(lis(0.3, 0.7, ctx.env?.night ?? 0));
    }
    const t0 = performance.now(), ms = globalThis.__autoBudget ?? etalons[palier()] ?? 2.5;
    if (chantier) { do { if (chantier.g.next().done) { chantier = null; tri = 0; break; } } while (performance.now() - t0 < ms); }
    else if (textures.length) { const [M, im] = textures.shift(); if (morceaux.get(M.k) === M) { const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = palier() === 'bas' ? 4 : 8; t.needsUpdate = true; renderer.initTexture(t); M.u.uFin.value = t; M.fondu = true; } else im.close(); }
    else { const M = [...morceaux.values()].find((m) => m.pret && m.poses !== ctx.alpes.poses); if (M) border(M); }
    for (const M of morceaux.values()) if (M.fondu) { M.u.uFk.value = Math.min(1, M.u.uFk.value + dt * 2); if (M.u.uFk.value >= 1) M.fondu = false; }
    arbres.maj(T, morceaux, decor, A.J, autour, { ms, occupe: !!chantier, p: camera.position });
  });

  /** ce qu'il faut pour rouler tout de suite à l'abscisse s : le morceau et le suivant, bâtis d'un coup (arrivée d'une autre page) */
  A.immediat = (s, sens = 1) => {
    A.s = s; const km = T.km * T.pas, k = Math.floor(Math.max(0, Math.min(T.fin - 1, s)) / km); if (chantier) { while (!chantier.g.next().done); chantier = null; }
    for (const q of [k, k + sens]) if (q >= 0 && q * km < T.fin && !morceaux.has(q)) { const g = batir(q); while (!g.next().done); } suivreMasque(T.a(s, {}).x, T.a(s, {}).z); G.visible = true;
  };
  /** reposer un véhicule ou un piéton sur la route : { x, y, z, cap } (cap du jeu : 0 = nord, vers l'ouest positif) */
  A.point = (s, d = 0, sens = 1) => { const p = T.a(s, {}); return { x: p.x - p.tz * d, y: T.chaussee(d, p) + 0.02, z: p.z + p.tx * d, cap: Math.atan2(-p.tx * sens, -p.tz * sens), p }; };
  A.stats = () => ({ etat: A.etat, ms: A.ms, erreur: A.erreur, s: Math.round(A.s), d: +A.d.toFixed(1), sur: A.sur, sousTerre: !!A.sousTerre, morceaux: [...morceaux.values()].map((m) => [m.k, m.pret ? 1 : 0]).flat().length / 2, prets: [...morceaux.values()].filter((m) => m.pret).length, murs: murs.length, debut: A.debut, fin: A.fin, chantier: chantier?.k ?? null, arbres: arbres.stats() });
  A.morceaux = morceaux; A.fini = () => !chantier && A.etat === 'pret' && [...morceaux.values()].every((m) => m.pret && !m.aPlanter);
  return A;
}
