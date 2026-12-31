// LOTS VIVANTS (29/12/2026, relevé de la tablette de Polo : à Bellecour le processeur passe 21 ms par image à soumettre ~1 200
// dessins un par un). Les carrés de ville d'un même matériau partagent UN grand tampon sur la carte graphique ; à chaque rendu on
// trie nous-mêmes les carrés visibles et on les envoie d'un coup : UN réglage d'état pour tout le paquet, et non un par carré.
//   Rien ne change dans l'image : mêmes sommets, mêmes shaders (pas de BatchedMesh : aucune variante à compiler, aucune texture de
//   plus). three.js dessine la première plage et pose l'état ; les suivantes partent juste après (`onAfterRender`), par
//   WEBGL_multi_draw s'il existe, sinon une à une (l'ordre brut ne coûte presque rien).
//   Trois bandes de distance par paquet : du plus proche au plus loin, comme render/ordre.js (pixels cachés sautés).
//   La ville par carrés continue (render/carres.js) : un carré qui s'endort rend sa plage, un carré qui revient en reprend une.
//   Les originaux restent dans la scène, avec leurs sommets en mémoire : collisions, tags, masquages par distance.
// Un tampon plein grandit par copie sur la carte graphique. `?sanslots` coupe ; `ctx.lotsVivants.stats()`.
import * as THREE from 'three';
import { createPlages } from './plages.js';

const BANDES = [150, 600, Infinity], _sph = new THREE.Sphere(), _pv = new THREE.Matrix4(), _f = new THREE.Frustum(), _fo = new THREE.Frustum(), _c = new THREE.Vector3(), RIEN = THREE.Object3D.prototype.onBeforeRender;
const forme = (g) => JSON.stringify(Object.keys(g.attributes).sort().map((n) => { const a = g.attributes[n]; return [n, a.itemSize, a.normalized, a.array.constructor.name]; }));

export function createLotsVivants(ctx, { scene, renderer, position, portee, actif }) {
  const gl = renderer.getContext(); if (/[?&]sanslots/.test(location.search) || !gl.copyBufferSubData) return null;
  let multi = gl.getExtension('WEBGL_multi_draw'), TYPE = new Map([[Float32Array, gl.FLOAT], [Uint16Array, gl.UNSIGNED_SHORT], [Int16Array, gl.SHORT], [Uint8Array, gl.UNSIGNED_BYTE], [Int8Array, gl.BYTE], [Uint32Array, gl.UNSIGNED_INT], [Int32Array, gl.INT]]);
  const groupes = new Map(), S = { lots: 0, carres: 0, poses: 0, agrandis: 0, mo: 0, dessins: 0, plages: 0, pire: 0 };
  scene.traverse((o) => {
    if (!(o.userData.tileOf || o.userData.cityTile) || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.userData.enLot || Array.isArray(o.material) || o.material.transparent || o.children.length || o.customDepthMaterial || o.onBeforeRender !== RIEN) return;
    const g = o.geometry; if (!g.index || !g.attributes.position || g.groups.length || Object.keys(g.morphAttributes).length || Object.values(g.attributes).some((a) => !a.isBufferAttribute || a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute || !TYPE.has(a.array?.constructor))) return;
    o.updateWorldMatrix(true, false); const k = [o.material.id, o.renderOrder, o.castShadow, o.receiveShadow, o.layers.mask, forme(g), o.matrixWorld.elements.map((v) => Math.fround(v)).join()].join('/');
    (groupes.get(k) ?? groupes.set(k, []).get(k)).push(o);
  });

  const lots = [], de = new Map(), retard = []; // retard : vus par l'ombre avant d'être posés (jamais d'envoi en plein rendu), posés à l'image suivante
  for (const tuiles of groupes.values()) {
    if (tuiles.length < 4) continue; const t0 = tuiles[0], L = { t0, tuiles: [], attrs: [], sommets: null, indices: null, geo: null, bandes: [], ombre: t0.castShadow };
    for (const [nom, a] of Object.entries(t0.geometry.attributes)) L.attrs.push({ nom, taille: a.itemSize, norm: a.normalized, type: TYPE.get(a.array.constructor), octets: a.array.BYTES_PER_ELEMENT, T: a.array.constructor, tampon: null });
    const parents = (o) => { const P = []; for (let p = o.parent; p && p !== scene; p = p.parent) P.push(p); return P; };
    for (const o of tuiles) {
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); _sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      const e = { o, L, P: parents(o), x: _sph.center.x, y: _sph.center.y, z: _sph.center.z, r: _sph.radius, v: -1, nv: 0, i: 0, ni: 0, d: 0, vu: false };
      L.tuiles.push(e); de.set(o, e); o.userData.vivant = true; o.geometry.addEventListener('dispose', () => retirer(e));
    }
    L.geo = new THREE.BufferGeometry(); L.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); L.geo.name = 'lot-vivant';
    BANDES.forEach((_, b) => {
      const m = new THREE.Mesh(L.geo, t0.material); m.name = `lot ${t0.userData.tileOf?.name ?? 'immeubles'} ${b}`; m.renderOrder = t0.renderOrder; m.castShadow = t0.castShadow && b === 0; m.receiveShadow = t0.receiveShadow; m.layers.mask = t0.layers.mask;
      m.matrixAutoUpdate = false; m.matrix.copy(t0.matrixWorld); m.matrixWorld.copy(t0.matrixWorld); m.frustumCulled = false; m.visible = false; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); m.raycast = () => {};
      Object.assign(m.userData, { noCull: true, noTile: true, lotVivant: true }); const B = { m, D: new Int32Array(tuiles.length), N: new Int32Array(tuiles.length), n: 0, liste: [], ombre: [] };
      m.onBeforeRender = () => viser(L, B, B.liste); m.onAfterRender = () => suite(L, B);
      m.onBeforeShadow = (r, ob, cam, oc) => { _pv.multiplyMatrices(oc.projectionMatrix, oc.matrixWorldInverse); _fo.setFromProjectionMatrix(_pv); B.ombre.length = 0; for (const e of L.tuiles) if (e.vu) { _sph.center.set(e.x, e.y, e.z); _sph.radius = e.r; if (_fo.intersectsSphere(_sph)) { if (e.v >= 0) B.ombre.push(e); else retard.push(e); } } viser(L, B, B.ombre); };
      m.onAfterShadow = () => suite(L, B); L.bandes.push(B); scene.add(m);
    });
    lots.push(L);
  }
  if (!lots.length) return null;
  S.lots = lots.length; S.carres = de.size;

  // ---------- tampons
  const ATT = gl.COPY_WRITE_BUFFER;
  // (la première liaison d'un tampon fixe son genre, sommets ou indices : un tampon né en COPY_WRITE est refusé ensuite comme tampon d'indices)
  function neuf(octets, indices = false) {
    const b = gl.createBuffer(), vao = indices ? gl.getParameter(gl.VERTEX_ARRAY_BINDING) : null, cible = indices ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; if (vao) gl.bindVertexArray(null);
    while (gl.getError()); gl.bindBuffer(cible, b); gl.bufferData(cible, globalThis.__lotPlein ? 2 ** 40 : octets, gl.STATIC_DRAW); const rate = gl.getError(); gl.bindBuffer(cible, null); if (vao) gl.bindVertexArray(vao);
    if (rate) { gl.deleteBuffer(b); S.refus = (S.refus ?? 0) + 1; return null; } S.mo += octets / 1e6; return b;
  }
  const jeter = (b, octets) => { if (b) { gl.deleteBuffer(b); S.mo -= octets / 1e6; } };
  function brancher(L) { // (nouveaux attributs : three refait son montage)
    for (const a of L.attrs) { const A = new THREE.GLBufferAttribute(a.tampon, a.type, a.taille, a.octets, L.sommets.taille); A.normalized = a.norm; L.geo.setAttribute(a.nom, A); }
    L.geo.index = new THREE.GLBufferAttribute(L.ib, gl.UNSIGNED_INT, 1, 4, L.indices.taille);
  }
  // MÉMOIRE REFUSÉE (31/12/2026, capture de Polo : corniches et toits en l'air, plus un mur dans toute la ville) : un tampon qui grandit demande
  // l'ancien ET le nouveau à la fois ; refusé, le tampon restait vide et TOUT ce qu'il portait disparaissait, sans un mot. Désormais un paquet
  // refusé se dissout : ses carrés se dessinent un par un, comme avant les paquets ; il retente sa chance plus tard, d'abord en rendant l'ancien.
  function dissoudre(L) {
    for (const a of L.attrs) { if (a.tampon) { gl.deleteBuffer(a.tampon); if (L.sommets) S.mo -= (L.sommets.taille * a.taille * a.octets) / 1e6; a.tampon = null; } L.geo.deleteAttribute(a.nom); }
    if (L.ib) { gl.deleteBuffer(L.ib); if (L.indices) S.mo -= (L.indices.taille * 4) / 1e6; } L.ib = null; L.geo.index = null; L.sommets = L.indices = null;
    for (const e of L.tuiles) { if (e.v >= 0) S.poses--; e.v = -1; } L.solo = performance.now() + 60000 * 2 ** Math.min(3, L.refus = (L.refus ?? 0) + 1); S.dissous = (S.dissous ?? 0) + 1; console.warn('[lots vivants] mémoire refusée, paquet dissous :', L.bandes[0].m.name); ctx.boite?.noter?.(`mémoire graphique refusée, paquet « ${L.bandes[0].m.name} » dessiné carré par carré`);
  }
  /** place pour nv sommets et ni indices ; ce qui est déjà là est recopié d'un tampon à l'autre sans repasser par le processeur */
  function agrandir(L, nv, ni) {
    const av = L.sommets?.taille ?? 0, ai = L.indices?.taille ?? 0; if (av) S.agrandis++;
    if (nv > av) {
      for (const a of L.attrs) { const pas = a.taille * a.octets, b = neuf(nv * pas); if (!b) return false; if (a.tampon) { gl.bindBuffer(ATT, b); gl.bindBuffer(gl.COPY_READ_BUFFER, a.tampon); gl.copyBufferSubData(gl.COPY_READ_BUFFER, ATT, 0, 0, av * pas); gl.bindBuffer(gl.COPY_READ_BUFFER, null); jeter(a.tampon, av * pas); } a.tampon = b; }
      if (L.sommets) L.sommets.agrandir(nv); else L.sommets = createPlages(nv);
    }
    if (ni > ai) { const b = neuf(ni * 4, true); if (!b) return false; if (L.ib) { gl.bindBuffer(ATT, b); gl.bindBuffer(gl.COPY_READ_BUFFER, L.ib); gl.copyBufferSubData(gl.COPY_READ_BUFFER, ATT, 0, 0, ai * 4); gl.bindBuffer(gl.COPY_READ_BUFFER, null); jeter(L.ib, ai * 4); } L.ib = b; if (L.indices) L.indices.agrandir(ni); else L.indices = createPlages(ni); }
    gl.bindBuffer(ATT, null); brancher(L); return true;
  }
  let tampon = new Uint32Array(65536);
  function indices(L, e) {
    const src = e.o.geometry.index.array, n = src.length; if (tampon.length < n) tampon = new Uint32Array(n * 2); for (let i = 0; i < n; i++) tampon[i] = src[i] + e.v;
    gl.bindBuffer(ATT, L.ib); gl.bufferSubData(ATT, e.i * 4, tampon, 0, n);
  }
  /** le carré prend sa plage ; false s'il n'a plus de sommets (il dort) */
  function poser(e) {
    if (e.v >= 0) return true; if (e.L.solo) return false; const { L, o } = e, g = o.geometry, pos = g.attributes.position; if (!pos?.array || !g.index?.array) return false;
    const t = performance.now(), nv = pos.count, ni = g.index.count; g.dispose(); // (ses tampons à lui, s'il en avait)
    if (!L.sommets) { // d'emblée la place de tout ce qui est à portée, plus un quart
      const p = position(), P = portee() + 340; let sv = 0, si = 0, mv = 0, mi = 0; for (const q of L.tuiles) { const a = q.o.geometry.attributes.position, x = q.o.geometry.index; if (!a || !x) continue; mv = Math.max(mv, a.count); mi = Math.max(mi, x.count); if (Math.hypot(q.x - p.x, q.z - p.z) - q.r < P) { sv += a.count; si += x.count; } }
      if (!agrandir(L, Math.ceil(Math.max(sv * 1.25, mv * 2, nv)), Math.ceil(Math.max(si * 1.25, mi * 2, ni)))) { dissoudre(L); return false; }
    }
    let v = L.sommets.prendre(nv); if (v < 0) { if (!agrandir(L, Math.ceil(L.sommets.taille * 1.35 + nv), 0)) { dissoudre(L); return false; } v = L.sommets.prendre(nv); }
    let i = L.indices.prendre(ni); if (i < 0) { if (!agrandir(L, 0, Math.ceil(L.indices.taille * 1.35 + ni))) { dissoudre(L); return false; } i = L.indices.prendre(ni); }
    e.v = v; e.nv = nv; e.i = i; e.ni = ni;
    for (const a of L.attrs) { const src = g.attributes[a.nom].array; gl.bindBuffer(ATT, a.tampon); gl.bufferSubData(ATT, v * a.taille * a.octets, src, 0, nv * a.taille); }
    indices(L, e); gl.bindBuffer(ATT, null); S.poses++; S.pire = Math.max(S.pire, Math.round(performance.now() - t)); return true;
  }
  function retirer(e) { if (e.v < 0) return; e.L.sommets.rendre(e.v, e.nv); e.L.indices.rendre(e.i, e.ni); e.v = -1; S.poses--; }

  // ---------- dessin
  function viser(L, B, liste) { // la première plage passe par three, les autres dans `suite` ; deux carrés voisins dans le tampon = une plage
    let n = 0; const { D, N } = B; for (const e of liste) { if (n && D[n - 1] + N[n - 1] === e.i) N[n - 1] += e.ni; else { D[n] = e.i; N[n++] = e.ni; } }
    B.n = n; L.geo.drawRange.start = n ? D[0] : 0; L.geo.drawRange.count = n ? N[0] : 0;
  }
  const O4 = new Int32Array(4096);
  function suite(L, B) {
    const n = B.n; S.dessins++; S.plages += n; if (n < 2) return; const { D, N } = B; let tri = 0;
    for (let i = 1; i < n; i++) { O4[i] = D[i] * 4; tri += N[i]; }
    if (gl.getParameter(gl.ELEMENT_ARRAY_BUFFER_BINDING) !== L.ib) { S.sautes = (S.sautes ?? 0) + 1; return; } // (three n'a pas dessiné la première plage : carte graphique tout juste rendue)
    if (multi) multi.multiDrawElementsWEBGL(gl.TRIANGLES, N, 1, gl.UNSIGNED_INT, O4, 1, n - 1); else for (let i = 1; i < n; i++) gl.drawElements(gl.TRIANGLES, N[i], gl.UNSIGNED_INT, O4[i]);
    renderer.info.render.triangles += tri / 3;
  }

  // ---------- avant chaque rendu de la scène : les originaux s'effacent, leurs paquets prennent la place
  const caches = [], avant = scene.onBeforeRender, apres = scene.onAfterRender, parD = (a, b) => a.d - b.d; let dedans = false, pause = false;
  scene.onBeforeRender = function (r, s, cam, ...q) {
    avant.call(this, r, s, cam, ...q); if (pause || dedans || scene.overrideMaterial || !actif() || gl.isContextLost()) return; dedans = true; while (retard.length) poser(retard.pop());
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _f.setFromProjectionMatrix(_pv); _c.setFromMatrixPosition(cam.matrixWorld);
    for (const L of lots) {
      if (L.solo) { if (performance.now() < L.solo) continue; L.solo = 0; }
      let un = false; for (const B of L.bandes) { B.liste.length = 0; if (B.m.material !== L.t0.material) B.m.material = L.t0.material; } // (changement de palier : enhance.js échange les matériaux)
      for (const e of L.tuiles) {
        const o = e.o; e.vu = false; if (!o.visible) continue; let la = true; for (const p of e.P) if (!p.visible) { la = false; break; } if (!la || !o.geometry.index) continue; // (endormi : rien à dessiner)
        o.visible = false; caches.push(o); e.vu = un = true;
        const dx = e.x - _c.x, dy = e.y - _c.y, dz = e.z - _c.z; e.d = Math.sqrt(dx * dx + dy * dy + dz * dz) - e.r;
        if (o.frustumCulled) { _sph.center.set(e.x, e.y, e.z); _sph.radius = e.r; if (!_f.intersectsSphere(_sph)) continue; }
        if (L.solo) { o.visible = true; caches.pop(); e.vu = false; continue; }
        if (poser(e)) L.bandes[e.d < BANDES[0] ? 0 : e.d < BANDES[1] ? 1 : 2].liste.push(e);
      }
      if (L.solo) { for (const B of L.bandes) { B.liste.length = 0; B.m.visible = false; } for (const e of L.tuiles) if (e.vu) { e.vu = false; e.o.visible = true; } continue; } // (dissous à l'instant : ses carrés se dessinent eux-mêmes)
      for (const B of L.bandes) {
        const l = B.liste; if (l.length > 1) l.sort(parD); B.m.visible = l.length > 0 || (un && B.m.castShadow);
        if (B.m.visible) { const e = l[0] ?? L.tuiles[0]; B.m.boundingSphere.center.copy(e.o.geometry.boundingSphere.center); }
      }
    }
  };
  scene.onAfterRender = function (...q) {
    if (dedans) { for (const o of caches) o.visible = true; caches.length = 0; for (const L of lots) for (const B of L.bandes) B.m.visible = false; dedans = false; }
    apres.apply(this, q);
  };
  // carte graphique perdue puis rendue (onglet longtemps en arrière-plan) : three renvoie ses tampons tout seul, on refait les nôtres
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    multi = gl.getExtension('WEBGL_multi_draw'); S.mo = 0; S.poses = 0; for (const e of de.values()) e.v = -1;
    for (const L of lots) { L.sommets = L.indices = L.ib = null; for (const a of L.attrs) { a.tampon = null; L.geo.deleteAttribute(a.nom); } L.geo.index = null; }
  });
  return {
    /** carré revenu du sommeil (render/carres.js) : envoyé tout de suite, sans attendre d'être vu */
    poser(m) { const e = de.get(m); return !!e && actif() && poser(e); }, gere: (m) => de.has(m), pause(v) { pause = !!v; },
    stats: () => { let v = 0, l = 0; for (const L of lots) if (L.sommets) { v += L.sommets.taille; l += L.sommets.libre; } const r = { ...S, mo: Math.round(S.mo), rempli: v ? +((1 - l / v) * 100).toFixed(0) : 0, multi: !!multi }; S.dessins = S.plages = 0; return r; },
  };
}
