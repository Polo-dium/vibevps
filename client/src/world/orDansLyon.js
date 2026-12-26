// LES MONTS D'OR DANS LYON (26/12/2026, Polo : « que ce soit la continuité de la map et que la map charge au
// besoin sans avoir de grosses pertes ») : plus de deuxième page ni de nuage. Quand on file vers le nord (ou qu'on
// décolle en avion), le monde des Monts d'Or se bâtit DANS celui de Lyon, à sa vraie place (shared/airs.js), par
// tranches de quelques millisecondes : le relief d'abord (on peut s'y poser), puis routes, maisons, bois, carrière
// et fort. Ses modules gardent leur repère : `decaleCtx` (decale.js) traduit. Entre les deux cartes, un kilomètre
// de campagne au vrai relief, aux teintes de la banlieue.
//   ctx.carteContinue = { etat, avance, charger(), emmener(), dedans(p), borner(p, lim), … }
// La page `?ville=montsdor` reste : course de côte, stand de tir, et appareils à peu de mémoire.
import * as THREE from 'three';
import { DECALAGE as D, REGION, CARRE, distanceCarre } from '../../../shared/airs.js';
import { creerSouffle, decaleCtx, derouler } from './decale.js';
import { banlieuePatch } from './banlieue.js';
import { compilerLot, attendrePrets } from '../render/prechauffe.js';
import { voilerAir } from '../render/air.js';
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { BED_Y } from './city.js';
import { EN } from '../i18n.js';

const T = (fr, en) => (EN ? en : fr), PLAINE = BED_Y - 0.6; // (niveau du disque de campagne : cityReal.js)
const lisse = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** par défaut sur les appareils qui en ont la mémoire ; `?deuxmondes` = l'ancien passage par le nuage */
export const possible = (ctx) => !ctx.ville && !!ctx.worldBound && !!ctx.terrainMesh && (navigator.deviceMemory ?? (matchMedia('(pointer: coarse)').matches ? 4 : 8)) > 4 && // (iPhone, iPad : mémoire non dite, onglet vite tué)
  !new URLSearchParams(location.search).has('deuxmondes');

export function createOrDansLyon(ctx, { renderer, scene, camera, controls, cible }) {
  if (!possible(ctx)) return null;
  const B = ctx.worldBound, solLyon = ctx.terrainHeight, gardeLyon = ctx.waterGuard;
  const C = { etat: 'repos', avance: 0, erreur: null, ms: 0, pose: 0, suivi: 0, longues: [], jalon: '', O: null };
  const pos = () => controls.position;
  const auCarre = (x, z) => x > CARRE.x0 && x < CARRE.x1 && z > CARRE.z0 && z < CARRE.z1;
  C.dedans = (p) => !!p && C.etat !== 'repos' && p.z < -B && p.x > REGION.x0 && p.x < REGION.x1 && p.z > REGION.z0;

  // ---------- file d'attente : ce qui se bâtit entre dans la scène pièce par pièce, shaders prêts
  const groupe = new THREE.Group(); groupe.name = 'monts-dor'; groupe.position.set(-D.x, -D.y, -D.z); groupe.visible = false;
  Object.assign(groupe.userData, { noCull: true, noTile: true, dansInterieur: true, sousScene: true });
  const file = [], vus = new Set(); let attente = false;
  scene.add(groupe); groupe.updateMatrixWorld(true);
  const proto = THREE.Object3D.prototype, mettre = (o) => proto.add.call(groupe, o), oter = (o) => proto.remove.call(groupe, o); // (lus à l'appel : render/freeze.js les enveloppe)
  groupe.add = (...L) => { file.push(...L); return groupe; };
  groupe.remove = (...L) => { for (const o of L) { const i = file.indexOf(o); if (i >= 0) file.splice(i, 1); else oter(o); } return groupe; };
  const cleDe = (m, mat) => `${mat.uuid}${m.isInstancedMesh ? 'i' : ''}${m.receiveShadow ? 'o' : ''}`;
  function poserSuivant() {
    if (attente || !file.length) return;
    const o = file[0], neuves = [];
    o.traverse((m) => { if (!m.material) return; for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { if (!renderer.properties.get(mat).currentProgram) voilerAir(mat); /* (vus de 14 km ils se détachaient en carré brun) */ const k = cleDe(m, mat); if (!vus.has(k)) { vus.add(k); neuves.push(m); } } });
    if (neuves.length) { // le programme d'abord, sans bloquer ; l'objet au tour suivant
      attente = true; const progs = new Set(); ctx.compilerPhoto?.(neuves, progs); const avant = renderer.getRenderTarget();
      renderer.setRenderTarget(cible?.() ?? null); try { compilerLot(renderer, neuves, camera, scene, progs); } finally { renderer.setRenderTarget(avant); }
      attendrePrets(renderer, progs, 8000).then(() => { attente = false; }); return;
    }
    file.shift(); mettre(o);
  }

  // ---------- le raccord : relief vrai entre Lyon et le carré des Monts d'Or, fondu dans la plaine au bord
  let R = null; // { xs, zs, h }
  const loinDe = (x, z) => ctx.couronne?.sol(x, z) ?? PLAINE; // (hors du raccord : la vraie campagne de couronne.js, sinon la plaine)
  const lyonAuBord = (x) => { const xb = Math.max(-B + 2, Math.min(B - 2, x)), h = Math.max(PLAINE, solLyon(xb, -B + 2)); return h + (PLAINE - h) * lisse(0, 320, Math.abs(x) - B); };
  function* batirRaccord(Hf) {
    const xs = [], zs = [];
    for (let x = REGION.x0; x < REGION.x1;) { xs.push(x); x += x < CARRE.x0 - 300 || x > CARRE.x1 + 300 ? 200 : 60; } xs.push(REGION.x1);
    for (let z = -B; z > REGION.z0;) { zs.push(z); z -= z > CARRE.z1 - 60 ? 30 : 160; } zs.push(REGION.z0);
    const n = xs.length, m = zs.length, h = new Float32Array(n * m), pos = new Float32Array(n * m * 3), idx = [];
    for (let j = 0; j < m; j++) { if (!(j & 1)) yield; for (let i = 0; i < n; i++) {
      const x = xs[i], z = zs[j], bord = Math.min(lisse(0, 1900, x - REGION.x0), lisse(0, 1900, REGION.x1 - x), lisse(0, 1900, z - REGION.z0));
      const autour = bord < 1 ? loinDe(x, z) : 0; let y = autour + (Math.max(PLAINE + 0.4, Hf(x + D.x, z + D.z) - D.y) - autour) * bord;
      const k = lisse(0, 340, -B - z); if (k < 1 && ctx.couronne?.sol(x, z) != null) y = ctx.couronne.sol(x, z) * (1 - k) + y * k; else if (k < 1) y = lyonAuBord(x) * (1 - k) + y * k;
      h[j * n + i] = y; const fond = Math.min(x - CARRE.x0, CARRE.x1 - x, z - CARRE.z0, CARRE.z1 - z); // (> 0 : sous le vrai sol)
      pos.set([x, fond > 0 ? y - 0.6 - 25 * lisse(40, 210, fond) : y, z], (j * n + i) * 3);
    } }
    for (let j = 0; j + 1 < m; j++) for (let i = 0; i + 1 < n; i++) {
      if (xs[i] > CARRE.x0 + 220 && xs[i + 1] < CARRE.x1 - 220 && zs[j] < CARRE.z1 - 220 && zs[j + 1] > CARRE.z0 + 220) continue; // (sous le vrai sol)
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, d, a, d, c);
    }
    yield;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    yield;
    R = { xs, zs, h, n, m };
    const mat = ctx.couronne?.etat !== 'echec' && ctx.couronne?.sol(0, -B - 900) != null ? Object.assign(ctx.couronne.matiere(), { couronne: true, userData: { noSeason: true, air: true } }) : banlieuePatch(new THREE.MeshLambertMaterial({ color: 0xffffff }), ctx); if (!mat.couronne) mat.defines = { FAR_CUT: '' };
    const M = new THREE.Mesh(g, mat); M.name = 'campagne-nord'; M.receiveShadow = true; Object.assign(M.userData, { noCull: true, noTile: true, noShadow: true });
    M.position.set(D.x, D.y, D.z); // (dans le groupe décalé : il parle, lui, en coordonnées de Lyon)
    return M;
  }
  const trouver = (L, v, sens) => { let a = 0, b = L.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (sens * (L[c] - v) <= 0) a = c; else b = c; } return a; };
  const raccord = (x, z) => {
    const i = trouver(R.xs, x, 1), j = trouver(R.zs, z, -1), u = Math.max(0, Math.min(1, (x - R.xs[i]) / (R.xs[i + 1] - R.xs[i]))), v = Math.max(0, Math.min(1, (z - R.zs[j]) / (R.zs[j + 1] - R.zs[j])));
    const k = j * R.n + i, a = R.h[k], b = R.h[k + 1], c = R.h[k + R.n], d = R.h[k + R.n + 1]; return u >= v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
  };

  // décor inventé qui occupait la place : cônes de collines et barres de banlieue
  function degager() {
    for (const nom of ['campagne-collines', 'banlieue-3d']) {
      const im = scene.getObjectByName(nom); if (!im) continue;
      const M = im.instanceMatrix.array, A = [[im.instanceMatrix, 16], ...(im.instanceColor ? [[im.instanceColor, 3]] : []), ...Object.values(im.geometry.attributes).filter((a) => a.isInstancedBufferAttribute).map((a) => [a, a.itemSize])]; let k = 0;
      for (let i = 0; i < im.count; i++) { const x = M[i * 16 + 12], z = M[i * 16 + 14]; if (z < -B - 20 && x > REGION.x0 && x < REGION.x1 && z > REGION.z0) { if (nom !== 'banlieue-3d' || auCarre(x, z)) continue; M[i * 16 + 13] = raccord(x, z) - 0.4; } /* (barres du raccord : reposées sur le vrai relief) */ if (k !== i) for (const [a, s] of A) a.array.copyWithin(k * s, i * s, i * s + s); k++; }
      im.count = k; for (const [a] of A) a.needsUpdate = true;
    }
  }

  // ---------- chargement
  const proche = () => distanceCarre(pos().x, pos().z);
  const tranches = []; // (bancs : durée de chaque tranche)
  const souffle = creerSouffle(() => globalThis.__orBudget ?? (proche() < 1200 ? 7 : state.driving ? 6 : 4.5), (ms) => { if (tranches.length < 20000) tranches.push(ms); if (ms > 20) C.longues.push([Math.round(ms), C.jalon, tranches.length]); }); // ms par image
  const lireDonnees = () => new Promise((ok, non) => {
    const w = new Worker(new URL('./orDonnees.worker.js', import.meta.url), { type: 'module' }), d = {};
    w.onmessage = ({ data: m }) => {
      if (m.t === 'grilles') { d.relief = m.near; d.far = m.far; } else if (m.t === 'liste') (d[m.k] ??= []).push(...m.l);
      else if (m.t === 'fin') { for (const k in m.d) if (!(k in d) || (!Array.isArray(m.d[k]) || m.d[k].length)) d[k] = m.d[k]; w.terminate(); ok(d); } else { w.terminate(); non(new Error(m.m)); }
    };
    w.onerror = (e) => { w.terminate(); non(e); }; w.postMessage(0);
  });
  async function charger() {
    if (C.etat !== 'repos') return C.fini; C.etat = 'charge'; const t0 = performance.now();
    C.fini = (async () => {
      const [data, { buildMontsDor }] = await Promise.all([lireDonnees(), import('./montsdor.js'), ctx.couronne?.charger()]); // (la campagne d'abord : le raccord s'y cale)
      const O = C.O = decaleCtx(ctx, D, { groupe }); O.souffle = souffle; O.jalon = (q) => { C.jalon = q; };
      souffle.repartir();
      O.solPret = async (Hf) => { // le sol existe : la carte s'ouvre
        const M = await derouler(batirRaccord(Hf), souffle);
        ctx.terrainHeight = (x, z) => {
          if (z > -B || x < REGION.x0 || x > REGION.x1 || z < REGION.z0) return solLyon(x, z);
          return auCarre(x, z) ? O.terrainHeight(x + D.x, z + D.z) - D.y : raccord(x, z);
        };
        const garde = (x, z, y = -1e9) => (z < -B ? auCarre(x, z) && !!O.waterGuard?.(x + D.x, z + D.z, y + D.y) : !!gardeLyon?.(x, z, y));
        Object.defineProperty(garde, 'paroi', { get: () => pos().z < -B }); controls.setWaterGuard(garde); ctx.waterGuard = garde;
        groupe.add(M); C.raccord = M; C.etat = 'sol'; degager();
        if (ctx.couronne?.sol(0, -B - 900) != null) { ctx.couronne.hauteurRaccord = (x, z) => (z < -B && x > REGION.x0 && x < REGION.x1 && z > REGION.z0 && !auCarre(x, z) ? raccord(x, z) : null); C.aCacher = true; ctx.couronne.refaire((x, z) => z < -B + 600 && x > REGION.x0 - 600 && x < REGION.x1 + 600); }
      };
      await buildMontsDor(O, data);
      C.etat = 'pret'; C.ms = Math.round(performance.now() - t0);
    })().catch((e) => { console.error('[monts d’or]', e); C.erreur = String(e?.stack ?? e); if (C.etat === 'charge') C.etat = 'echec'; });
    return C.fini;
  }
  C.charger = charger; C.file = file; C.groupe = groupe;

  // ---------- bord de la carte : ouvert au nord dès que le sol est là
  C.borner = (p, lim) => {
    const ouvert = C.etat === 'sol' || C.etat === 'pret';
    if (p.z >= -lim) return false;
    if (!ouvert) { if (C.etat === 'repos') charger(); return false; }
    const x0 = Math.max(CARRE.x0, REGION.x0) + 60, x1 = CARRE.x1 - 60, c = p.z > CARRE.z1 ? [Math.max(x0, -lim), x1] : [x0, x1];
    p.x = Math.max(c[0], Math.min(c[1], p.x)); p.z = Math.max(CARRE.z0 + 60, p.z); return true;
  };
  /** à pied, depuis le panneau ou le menu : on y est, dès que le sol tient */
  C.emmener = async () => {
    const avant = C.etat; if (avant === 'repos') ctx.notify?.(T('🍇 En route pour les Monts d’Or…', '🍇 Off to the Monts d’Or…'), 5000); charger();
    for (let k = 0; k < 600 && C.etat === 'charge'; k++) await new Promise((r) => setTimeout(r, 100));
    if (C.etat === 'echec' || C.etat === 'charge') return false;
    const [x, , z] = [-1860 - D.x, 0, 97 - D.z]; ctx.abortRides?.forEach?.((f) => f()); ctx.teleport?.(x, ctx.terrainHeight(x, z) + 0.3, z, 0); return true;
  };

  // ---------- chaque image
  let t = 0, voile = 1, voileVu = 1, loinDepuis = 0, dort = false;
  function dormir() { // loin, longtemps : la carte graphique est rendue ; au retour tout revient pièce par pièce
    dort = true; for (const o of [...groupe.children]) { oter(o); o.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh) m.geometry?.dispose(); }); file.push(o); }
  }
  ctx.updatables.push((dt) => {
    const p = pos(), d = distanceCarre(p.x, p.z), h = p.y - (ctx.solY ?? 0), actif = C.etat === 'sol' || C.etat === 'pret' || (C.etat === 'charge' && C.O?.taches.length);
    if ((t += dt) > 0.5) {
      t = 0; const ailleurs = ctx.inHiFi || ctx.dansCoco || state.tournage || cadre.enAttente || cadre.pause || ctx.inPocket?.(p.x, p.z);
      const vole = controls.vehicle?.plane && !controls.vehicle.remoteControl;
      if (C.etat === 'repos' && !ailleurs && p.x > REGION.x0 && p.x < REGION.x1 + 2500 && (vole ? h > 25 : h > 60 ? p.z < -900 : p.z < -1900)) charger();
      if (C.etat === 'pret') { loinDepuis = d > 4300 && !vole ? loinDepuis + 0.5 : 0; if (!dort && loinDepuis > 90) dormir(); if (dort && d < 4000) dort = false; }
    }
    if (!actif) return;
    const vu = C.etat !== 'charge' && !ctx.inHiFi && !ctx.dansCoco && !dort && d < 3400 + Math.max(0, h) * 4; if (groupe.visible !== vu) groupe.visible = vu;
    if (C.aCacher !== undefined) { const on = vu && !!C.raccord?.parent && (d < 400 || (C.solPret ||= !!(ctx.montsDor ?? C.O?.montsDor)?.solPret?.())); /* (vu de loin, la campagne reste tant que leur sol n'est pas posé en entier : un trou bleu ciel) */ if (on !== C.cachee) { C.cachee = on; ctx.couronne.cacher(...(on ? [[REGION.x0, REGION.x1, REGION.z0, -B], [CARRE.x0, CARRE.x1, CARRE.z0, CARRE.z1]] : [])); } }
    let q = performance.now(); if (!dort) { poserSuivant(); if (globalThis.__orBudget) for (let k = 0; k < 8; k++) poserSuivant(); /* (bancs) */ const w = performance.now() - q; if (w > C.pose) C.pose = w; q += w; }
    if (d < 3600 || C.etat !== 'pret') for (const f of C.O.taches) { try { f(dt); } catch (e) { if (!f.dit) { f.dit = true; console.error('[monts d’or]', e); } } }
    q = performance.now() - q; if (q > C.suivi) C.suivi = q;
    // la silhouette peinte à l'horizon s'efface devant le vrai relief
    voile += ((vu && d < 2600 ? 0 : 1) - voile) * Math.min(1, dt * 1.5); if (Math.abs(voile - voileVu) > 0.03 || (voile < 0.01 && voileVu > 0.02)) { voileVu = voile; ctx.horizon?.userData.voiler?.(voile, 0.80, 0.08); }
  });
  C.mesures = () => { const L = [...tranches].sort((a, b) => b - a); return { tranches: L.length, total: Math.round(L.reduce((a, b) => a + b, 0)), pires: L.slice(0, 12).map(Math.round), longues: C.longues, plus12: L.filter((v) => v > 12).length, pose: Math.round(C.pose), suivi: Math.round(C.suivi) }; };
  C.stats = () => ({ etat: C.etat, ms: C.ms, file: file.length, enfants: groupe.children.length, taches: C.O?.taches.length ?? 0, erreur: C.erreur, dort, bati: ctx.montsDor?.stats?.() ?? C.O?.montsDor?.stats?.() });
  return C;
}
