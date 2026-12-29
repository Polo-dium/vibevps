// LA VILLE PAR CARRÉS (27/12/2026) : un carré de ville trop loin pour être vu s'ENDORT. Ses tampons quittent la carte
// graphique, ses sommets partent dans un worker qui les compresse et les garde ; il revient, prêt, AVANT de rentrer
// dans la portée de vue (le réveil se fait dans le worker, l'image ne s'arrête pas). Avant, toute la ville restait en
// double en mémoire (carte graphique + tableaux de three) où que l'on soit : ~1 Go au palier Élevé.
//   concerné : les tuiles d'immeubles (`userData.cityTile`, cityReal.js) et des grands maillages (`tileOf`, tiles.js),
//   sauf au palier Moyen, où ils sont fondus en lots (tileBatches.js), et ce que la photo de la ville lointaine
//   dessine aux paliers Moyen et Bas (farCity.js : immeubles et sol).
// Endormi, un maillage garde sa place, sa sphère et ses drapeaux : seule sa géométrie est VIDE (three ne dessine ni ne
// touche rien). `?sanscarres` coupe ; `ctx.carres.stats()`.
import * as THREE from 'three';

const SORTIE = 320, RETOUR = 150; // au-delà de la portée de vue (m) : s'endort / se réveille
const MOTS = { Float32Array: 4, Uint32Array: 4, Int32Array: 4, Uint16Array: 2, Int16Array: 2, Uint8Array: 1, Int8Array: 1 };
const TYPES = { Float32Array, Uint32Array, Int32Array, Uint16Array, Int16Array, Uint8Array, Int8Array };

export function createCarres(ctx, { scene, renderer, position, portee, photo, lots = null }) {
  if (ctx.ville || !ctx.worldBound || typeof Worker === 'undefined' || typeof CompressionStream === 'undefined' || /[?&]sanscarres/.test(location.search)) return null;
  let w = null;
  try { w = new Worker(new URL('./carres.worker.js', import.meta.url), { type: 'module' }); } catch { return null; }
  const L = [], par = new Map(), de = new Map(), vues = new Map(), S = { carres: 0, dorment: 0, brut: 0, serre: 0, reveils: 0, pire: 0, echec: null };
  const _c = new THREE.Vector3();

  const propre = (a) => a?.array && a.isBufferAttribute && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && MOTS[a.array.constructor.name] &&
    a.array.byteOffset === 0 && a.array.byteLength === a.array.buffer.byteLength;
  scene.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || !(m.userData.tileOf || m.userData.cityTile) || m.userData.enLot || m.userData.noCull || m.children.length) return; // (noCull : les tours, repères vus de partout)
    const g = m.geometry; if (!g?.index || ![g.index, ...Object.values(g.attributes)].every(propre)) return;
    const jumeau = vues.get(g); if (jumeau) { jumeau.commun = true; return; } // (géométrie partagée : reste éveillée)
    if (!g.boundingSphere) g.computeBoundingSphere();
    m.updateWorldMatrix(true, false); _c.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld);
    const e = { id: L.length, m, g, x: _c.x, z: _c.z, r: g.boundingSphere.radius, etat: 0, d: 0, forme: null, photo: !!photo(m) }; // etat : 0 là, 1 part, 2 dort, 3 revient
    L.push(e); par.set(e.id, e); de.set(m, e); vues.set(g, e);
  });
  for (let i = L.length; i--;) if (L[i].commun) { de.delete(L[i].m); L.splice(i, 1); }
  vues.clear();
  S.carres = L.length;

  function endormir(e) {
    const { g } = e, noms = Object.keys(g.attributes), A = [g.index, ...noms.map((n) => g.attributes[n])];
    e.forme = { noms, d: A.map((a) => ({ type: a.array.constructor.name, taille: a.itemSize, norm: a.normalized })) };
    const T = A.map((a) => ({ b: a.array.buffer, mot: MOTS[a.array.constructor.name], pas: a.itemSize === 1 ? 3 : a.itemSize }));
    g.dispose(); // (carte graphique)
    g.setIndex(null); for (const n of noms) g.deleteAttribute(n);
    e.etat = 1; S.dorment++;
    w.postMessage({ t: 'dors', id: e.id, T }, T.map((t) => t.b));
  }
  function reveiller(e) { e.etat = 3; e.t0 = performance.now(); w.postMessage({ t: 'debout', id: e.id }); }
  // envoi à la carte graphique SANS rien dessiner (gamme de dessin vide) : sinon tout ce qui vient de se réveiller
  // partait d'un coup à la première image où on le voit
  const envoi = new THREE.Scene(), porte = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), oeil = new THREE.Camera();
  porte.frustumCulled = false; envoi.add(porte); envoi.matrixWorldAutoUpdate = false;
  function monter(g) {
    const n = g.drawRange.count, rt = renderer.getRenderTarget(), ac = renderer.autoClear, sm = renderer.shadowMap, sa = sm.autoUpdate, sn = sm.needsUpdate;
    porte.geometry = g; g.drawRange.count = 0; renderer.autoClear = false; sm.autoUpdate = false; sm.needsUpdate = false;
    try { renderer.render(envoi, oeil); } finally { g.drawRange.count = n; renderer.autoClear = ac; sm.autoUpdate = sa; sm.needsUpdate = sn; renderer.setRenderTarget(rt); }
  }
  const pretes = []; // revenues du worker, à reposer (un peu par image)
  function reposer({ id, B }) {
    const e = par.get(id), { noms, d } = e.forme;
    const A = B.map((b, i) => new THREE.BufferAttribute(new TYPES[d[i].type](b), d[i].taille, d[i].norm));
    e.g.dispose(); e.g.setIndex(A[0]); noms.forEach((n, i) => e.g.setAttribute(n, A[i + 1])); if (!lots?.poser(e.m)) monter(e.g); // (dans son lot : render/lotsVivants.js)
    e.etat = 0; e.forme = null; if (e.poids) { S.brut -= e.poids.brut; S.serre -= e.poids.serre; e.poids = null; } S.dorment--; S.reveils++; S.pire = Math.max(S.pire, Math.round(performance.now() - e.t0));
  }
  w.onmessage = ({ data }) => {
    if (data.t === 'debout') pretes.push(data);
    else if (data.t === 'dort') { S.brut += data.brut; S.serre += data.serre; const e = par.get(data.id); e.poids = data; if (e.etat === 1) e.etat = 2; }
    else if (data.t === 'erreur') { S.echec = data.m; console.warn('[carrés]', data.m); }
  };
  w.onerror = (e) => { S.echec = e.message ?? 'worker'; mort = true; O.pret = Infinity; };
  let mort = false, horloge = 0, image = 0, urgent = false, ox = null, oz = 0, vit = 0;

  const O = {
    /** jusqu'à quelle distance (m) la vraie ville est réveillée autour du joueur : au-delà, couronne.js garde la ville légère au lieu d'un trou */
    pret: Infinity,
    stats: () => ({ ...S, brut: Math.round(S.brut / 1e6), serre: Math.round(S.serre / 1e6), attente: O.attente() }),
    /** carrés demandés et pas encore posés */
    attente: () => { let n = pretes.length; for (const e of L) if (e.etat === 3) n++; else if (e.etat && e.d < portee()) n++; return n; },
    /** trop loin pour être gardé éveillé (ombresVille.js : à libérer dès qu'il a servi) */
    loin(m) { const e = de.get(m); if (!e || (e.photo && photo(null))) return false; const p = position(); return Math.hypot(e.x - p.x, e.z - p.z) - e.r > portee() + SORTIE; },
    update() {
      if (mort) return;
      const t = performance.now(), ms = Math.min(40, Math.max(urgent ? 12 : 2, (t - image) * 0.12)); image = t; // (un huitième de l'image, au moins 2 ms, 12 si l'on vient d'être posé là)
      while (pretes.length && performance.now() - t < ms) reposer(pretes.shift());
      const ds = (t - horloge) / 1000; if (ds < 0.2) return; horloge = t;
      const p = position(), P = portee(), garder = photo(null);
      if (ox != null) vit += (Math.min(600, Math.hypot(p.x - ox, p.z - oz) / ds) - vit) * 0.4; ox = p.x; oz = p.z;
      const avance = Math.min(700, vit * 2); // (en avion on réveille plus tôt)
      urgent = false; const venir = [], t1 = performance.now(); let pret = Infinity;
      for (const e of L) {
        e.d = Math.hypot(e.x - p.x, e.z - p.z) - e.r;
        if (e.etat && e.d < pret) pret = e.d;
        if (e.etat > 1 && e.d < 350) urgent = true; // (téléporté : ce qui est tout près passe avant la fluidité)
        if (e.etat === 2 && (e.d < P + RETOUR + avance || (garder && e.photo))) venir.push(e);
        else if (e.etat === 0 && e.d > P + SORTIE + avance && !(garder && e.photo) && performance.now() - t1 < 3) endormir(e);
      }
      O.pret = pret; venir.sort((a, b) => a.d - b.d); for (const e of venir.slice(0, 120)) reveiller(e);
    },
  };
  return O;
}
