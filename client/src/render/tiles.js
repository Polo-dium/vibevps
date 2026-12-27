import * as THREE from 'three';

// DÉCOUPAGE EN TUILES DES MAILLAGES À L'ÉCHELLE DE LA VILLE.
// Pavés, trottoirs, murs et haies des jardins, escaliers, sol… sont chacun
// UN maillage fusionné de 40 000 à 200 000 triangles qui couvre toute la
// carte : sa sphère englobante contient toujours la caméra, il n'est donc
// JAMAIS trié — le GPU en traite chaque triangle à chaque image (et une
// seconde fois dans la carte d'ombre), même ceux qui sont à 2 km dans le dos.
// Ici, juste avant le premier rendu, chacun est redistribué en tuiles
// carrées (mêmes matériau, drapeaux d'ombre et userData) : three.js ne
// dessine plus que celles qui sont dans le champ, et la carte d'ombre celles
// qui touchent sa boîte de 190 m. Plus de draw calls, beaucoup moins de
// triangles. L'original quitte la scène mais reste vivant (les références
// que le monde garde vers lui — hauteur du sol, tags — continuent de marcher).
// Tuiles de 520 m : mesuré à Bellecour, des tuiles de 260 m ajoutaient 400
// draw calls pour 0,5 M de triangles en moins — trop cher côté processeur.
const allTiles = [];

export function tileBigMeshes(scene, { minTris = 30000, minRadius = 350, size = 520, lists = [], garder = () => true } = {}) {
  let split = 0, made = 0;
  for (const o of [...scene.children]) {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) continue;
    if (o.userData.cityTile || o.userData.noTile || o.children.length) continue;
    const g = o.geometry;
    const pos = g?.attributes?.position;
    if (!pos || pos.isInterleavedBufferAttribute) continue;
    if ((g.groups?.length ?? 0) > 1 || Object.keys(g.morphAttributes ?? {}).length) continue;
    const idx = g.index?.array ?? null;
    const nTri = (idx ? idx.length : pos.count) / 3;
    if (nTri < minTris) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere.radius < minRadius) continue;
    const names = Object.keys(g.attributes);
    if (names.some((n) => g.attributes[n].isInterleavedBufferAttribute)) continue;

    // Les tuiles débordent loin derrière la photo de la ville lointaine
    // (world/farCity.js) : leur matériau s'efface au-delà (render/atmosphere.js)
    if (!o.material.defines?.FAR_CUT && o.material.fog !== false) {
      o.material.defines = { ...(o.material.defines ?? {}), FAR_CUT: '' };
      o.material.needsUpdate = true;
    }
    // Triangles rangés par tuile (d'après leur centre, en x/z)
    const P = pos.array, st = pos.itemSize;
    // MÉMOIRE (17/12/2026) : dans une « soupe » (sans index), deux triangles
    // a,b,c / a,c,d aux sommets partagés IDENTIQUES (tous attributs) sont un
    // rectangle : leurs sommets en double pointent sur le premier → 4 sommets
    // au lieu de 6 dans la tuile, même image.
    const ali = idx ? null : quadAliases(g, names, nTri);
    const buckets = new Map();
    for (let t = 0; t < nTri; t++) {
      let a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
      if (ali) { a = ali[a]; b = ali[b]; c = ali[c]; }
      const cx = (P[a * st] + P[b * st] + P[c * st]) / 3;
      const cz = (P[a * st + 2] + P[b * st + 2] + P[c * st + 2]) / 3;
      const key = Math.floor(cx / size) * 4096 + Math.floor(cz / size);
      let list = buckets.get(key);
      if (!list) buckets.set(key, list = []);
      list.push(a, b, c);
    }
    if (buckets.size < 3) continue;

    const packs = packFormats(g);
    const tiles = [];
    // renumérotation par tableau d'entiers réutilisé (un Map par tuile
    // coûtait ~1 s au chargement) — mêmes numéros, même ordre
    const remap = new Int32Array(pos.count).fill(-1);
    for (const verts of buckets.values()) {
      // sommets compactés : chaque tuile ne garde que les siens
      const order = [];
      const index = new (verts.length > 65535 ? Uint32Array : Uint16Array)(verts.length);
      for (let i = 0; i < verts.length; i++) {
        let k = remap[verts[i]];
        if (k < 0) { k = order.length; remap[verts[i]] = k; order.push(verts[i]); }
        index[i] = k;
      }
      for (let i = 0; i < order.length; i++) remap[order[i]] = -1;
      const geo = new THREE.BufferGeometry();
      for (const name of names) {
        const src = g.attributes[name], n = src.itemSize;
        // normales et couleurs (dans [0 ; 1]) en entiers 16 bits normalisés
        const q = packs.get(name);
        const arr = q ? new q.type(order.length * n) : new src.array.constructor(order.length * n);
        for (let i = 0; i < order.length; i++) {
          const s = order[i] * n;
          if (q) for (let j = 0; j < n; j++) arr[i * n + j] = Math.round(src.array[s + j] * q.k);
          else for (let j = 0; j < n; j++) arr[i * n + j] = src.array[s + j];
        }
        geo.setAttribute(name, new THREE.BufferAttribute(arr, n, q ? true : src.normalized));
      }
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, o.material);
      m.name = o.name;
      m.userData = { ...o.userData, tileOf: o };
      m.castShadow = o.castShadow;
      m.receiveShadow = o.receiveShadow;
      m.renderOrder = o.renderOrder;
      m.position.copy(o.position);
      m.quaternion.copy(o.quaternion);
      m.scale.copy(o.scale);
      m.customDepthMaterial = o.customDepthMaterial;
      m.onBeforeRender = o.onBeforeRender;
      scene.add(m);
      tiles.push(m);
      allTiles.push(m);
    }
    scene.remove(o);
    o.userData.tiles = tiles;
    // l'original ne sera plus jamais dessiné : ses sommets (une 2e copie de toute la ville) sont rendus à la mémoire,
    // sauf ceux qu'on relit encore (le sol)
    if (!garder(o)) { if (!g.boundingBox) g.computeBoundingBox(); g.setIndex(null); for (const n of names) g.deleteAttribute(n); }
    // listes de cibles (tags, tirs) : les tuiles remplacent l'original
    for (const list of lists) {
      const i = list?.indexOf?.(o) ?? -1;
      if (i >= 0) list.splice(i, 1, ...tiles);
    }
    split++;
    made += tiles.length;
  }
  return { split, made };
}

// Sommets en double des rectangles d'une soupe (voir tileBigMeshes)
function quadAliases(g, names, nTri) {
  const n = nTri * 3, ali = new Int32Array(n);
  for (let i = 0; i < n; i++) ali[i] = i;
  const at = names.map((k) => g.attributes[k]);
  const same = (i, j) => {
    for (const a of at) {
      const A = a.array, z = a.itemSize;
      for (let k = 0; k < z; k++) if (A[i * z + k] !== A[j * z + k]) return false;
    }
    return true;
  };
  // deux triangles consécutifs qui partagent deux sommets, dans n'importe
  // quel ordre (a,b,c / a,c,d ; a,c,b / a,d,c…)
  for (let t = 0; t + 1 < nTri; t++) {
    const a = t * 3, b = a + 3;
    let hit = 0, m0 = -1, m1 = -1, k0 = -1, k1 = -1;
    for (let j = 0; j < 3 && hit < 2; j++) for (let k = 0; k < 3; k++) {
      if (k === k0) continue;
      if (same(a + k, b + j)) { if (hit === 0) { m0 = j; k0 = k; } else { m1 = j; k1 = k; } hit++; break; }
    }
    if (hit === 2) { ali[b + m0] = a + k0; ali[b + m1] = a + k1; t++; }
  }
  return ali;
}

// Normales (flottants dans [−1 ; 1]) et couleurs (dans [0 ; 1]) → 16 bits
function packFormats(g) {
  const out = new Map();
  const fits = (a, lo) => {
    if (!(a.array instanceof Float32Array) || a.normalized) return false;
    const A = a.array;
    for (let i = 0; i < A.length; i++) if (!(A[i] >= lo && A[i] <= 1)) return false;
    return true;
  };
  const n = g.attributes.normal, c = g.attributes.color;
  if (n && fits(n, -1)) out.set('normal', { type: Int16Array, k: 32767 });
  if (c && fits(c, 0)) out.set('color', { type: Uint16Array, k: 65535 });
  return out;
}

// Tuiles au-delà de la portée de vue (noyées dans la brume) : masquées.
// À appeler de temps en temps (2 fois par seconde suffisent).
const _c = new THREE.Vector3();
export function cullTiles(p, viewDistance) {
  for (const m of allTiles) {
    const bs = m.geometry.boundingSphere;
    _c.copy(bs.center).applyMatrix4(m.matrixWorld);
    const d = Math.hypot(_c.x - p.x, _c.z - p.z) - bs.radius;
    const on = d < viewDistance;
    if (m.visible !== on) m.visible = on;
  }
}

// Capture de la ville lointaine (world/farCity.js) : toutes les tuiles
// visibles le temps d'un rendu, puis retour à l'état d'avant
export function revealTiles(keep = null) {
  const hidden = [];
  for (const m of allTiles) if (!m.visible && (!keep || keep(m))) { m.visible = true; hidden.push(m); }
  return () => { for (const m of hidden) m.visible = false; };
}
