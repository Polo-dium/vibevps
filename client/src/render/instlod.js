// Portée d'affichage par instance pour les InstancedMesh qui couvrent toute
// la ville (arbres, stores, enseignes, édicules…). Mettre une instance à
// l'échelle zéro ne coûte presque rien au CPU mais le GPU traite quand même
// tous ses sommets : 2 000 arbres lointains = 2,5 M triangles pour rien. Ici,
// on RANGE en tête les instances à portée (minD ≤ d < maxD du joueur) et on
// réduit im.count : le reste n'est plus du tout soumis au GPU.
// Réévalué 2 à 3 fois par seconde (assez pour un avion à 200 km/h).

const all = [];
// hauteur de vol au-dessus de la ville (0 au sol ; world/couronne.js) : à 800 m d'altitude, les bancs et les stores
// d'en dessous sont à 800 m, pas à 0 — ils partaient tous au GPU pour moins d'un pixel
export const vol = { h: 0 };
/** hauteur COMPTÉE : au-delà de 150 m elle pèse presque double — à 620 m il ne reste que la ville légère (28 images/s
 *  relevées à 826 m au-dessus de Lyon, de nuit, 26/12/2026) */
export const hauteurComptee = (h) => (h > 150 ? 150 + (h - 150) * 1.8 : h);
/** portée AU SOL quand on est en l'air : le cercle que coupe la sphère de portée `v` autour de l'œil (0 = plus rien) */
export const porteeAuSol = (v, h = vol.h) => (h > 0 ? (h < v ? Math.sqrt(v * v - h * h) : 0) : v);

// maxD : nombre ou fonction (ex. () => ctx.viewDistance)
export function lodInstances(im, { minD = 0, maxD = 400, vers = null } = {}) { // vers(p) : position du joueur dans le repère de la série
  const e = { im, n: im.count, mats: null, minD, maxD, vers, px: Infinity, pz: Infinity, lastMax: -1 };
  (im.userData ??= {}).lod = e;
  all.push(e);
  return e;
}

// bancs (?debug) : l'empreinte du monde lit les copies de référence
export const lodEntries = () => all;

// Copie de référence prise au PREMIER tri, pas à l'enregistrement : les
// saisons (world/seasons.js) recolorent les instances après la construction.
// Au-delà de GRID_MIN instances (arbres réels du LiDAR : plus de 100 000),
// elles sont rangées par cases de CELL m : seules les cases à portée sont
// parcourues, et seul le début du tampon (les instances gardées) repart au
// GPU (addUpdateRange) — avant, tout le tampon était renvoyé à chaque tri.
const GRID_MIN = 4000, CELL = 96;
function capture(e) {
  const { im, n } = e;
  e.mats = im.instanceMatrix.array.slice(0, n * 16);
  e.cols = im.instanceColor ? im.instanceColor.array.slice(0, n * 3) : null;
  e.xs = new Float32Array(n); e.zs = new Float32Array(n);
  for (let i = 0; i < n; i++) { e.xs[i] = e.mats[i * 16 + 12]; e.zs[i] = e.mats[i * 16 + 14]; }
  if (n >= GRID_MIN) {
    const cells = new Map();
    for (let i = 0; i < n; i++) {
      const k = Math.floor(e.xs[i] / CELL) * 65536 + Math.floor(e.zs[i] / CELL);
      let l = cells.get(k);
      if (!l) cells.set(k, (l = []));
      l.push(i);
    }
    e.cells = new Map();
    for (const [k, l] of cells) e.cells.set(k, Int32Array.from(l));
  }
}

function keep(e, i, k, dst, cdst) {
  dst.set(e.mats.subarray(i * 16, i * 16 + 16), k * 16);
  if (cdst) cdst.set(e.cols.subarray(i * 3, i * 3 + 3), k * 3);
  if (e.place) { e.place[i] = k; e.qui[k] = i; }
}

// Une instance qu'on déplace APRÈS la construction (décor cassé, world/casse.js) :
// sa copie de référence, et sa place du moment dans le tampon — sans retrier.
let dernier = null;
export function deplacerInstance(im, i, m4) {
  const e = im.userData.lod, tampon = im.instanceMatrix;
  let k = i;
  if (e) {
    if (!e.mats) capture(e);
    m4.toArray(e.mats, i * 16);
    e.xs[i] = m4.elements[12]; e.zs[i] = m4.elements[14];
    if (!e.place) { e.place = new Int32Array(e.n).fill(-1); e.qui = new Int32Array(e.n).fill(-1); if (dernier) trier(e, dernier, true); return; }
    k = e.place[i];
    if (k < 0 || k >= im.count || e.qui[k] !== i) return; // hors de portée : le prochain tri la prendra
  }
  m4.toArray(tampon.array, k * 16);
  tampon.addUpdateRange?.(k * 16, 16);
  tampon.needsUpdate = true;
}
export function lireInstance(im, i, m4) {
  const e = im.userData.lod;
  if (e && !e.mats) capture(e);
  return m4.fromArray(e ? e.mats : im.instanceMatrix.array, i * 16);
}

// Le tour des séries est ÉTALÉ (28/12/2026) : toutes d'un coup, c'était 56 ms sur la tablette de Polo en roulant. Chaque
// image en trie pour ~1,2 ms ; un tour complet au plus tous les 0,35 s. Au chargement (dt ≥ 1) : tout de suite.
let timer = 0, rang = 0;
export function updateInstanceLods(dt, p) {
  timer -= dt;
  if (!p) return;
  if (dt >= 1) { dernier = { x: p.x, z: p.z }; for (const e of all) trier(e, p); timer = 0.35; rang = 0; return; }
  if (rang === 0) { if (timer > 0) return; timer = 0.35; }
  dernier = { x: p.x, z: p.z };
  const fin = performance.now() + 1.2;
  while (rang < all.length) { trier(all[rang++], p); if ((rang & 3) === 0 && performance.now() > fin) return; }
  rang = 0;
}
function trier(e, p, force = false) {
  if (e.vers) p = e.vers(p);
  if (!e.mats) capture(e);
  const maxD = typeof e.maxD === 'function' ? e.maxD() : e.maxD;
  // on ne refait le tri que si l'on a bougé (ou la portée changé)
  if (!force && Math.abs(p.x - e.px) + Math.abs(p.z - e.pz) < (vol.h > 0 ? 24 : 6) && maxD === e.lastMax && Math.abs(vol.h - (e.ph ?? 0)) < 12) return;
  e.px = p.x; e.pz = p.z; e.lastMax = maxD; e.ph = vol.h;
  const lo = e.minD * e.minD - vol.h * vol.h, hi = maxD * maxD - vol.h * vol.h;
  if (hi <= 0) { e.im.count = 0; return; }
  const dst = e.im.instanceMatrix.array, cdst = e.im.instanceColor?.array;
  let k = 0;
  if (e.cells) {
    const c0x = Math.floor((p.x - maxD) / CELL), c1x = Math.floor((p.x + maxD) / CELL);
    const c0z = Math.floor((p.z - maxD) / CELL), c1z = Math.floor((p.z + maxD) / CELL);
    const span = (c1x - c0x + 1) * (c1z - c0z + 1);
    if (span < e.cells.size) {
      for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) {
        const l = e.cells.get(cx * 65536 + cz);
        if (!l) continue;
        for (let j = 0; j < l.length; j++) {
          const i = l[j], d2 = (e.xs[i] - p.x) ** 2 + (e.zs[i] - p.z) ** 2;
          if (d2 < lo || d2 >= hi) continue;
          keep(e, i, k++, dst, cdst);
        }
      }
    } else {
      for (const l of e.cells.values()) for (let j = 0; j < l.length; j++) {
        const i = l[j], d2 = (e.xs[i] - p.x) ** 2 + (e.zs[i] - p.z) ** 2;
        if (d2 < lo || d2 >= hi) continue;
        keep(e, i, k++, dst, cdst);
      }
    }
  } else {
    for (let i = 0; i < e.n; i++) {
      const d2 = (e.xs[i] - p.x) ** 2 + (e.zs[i] - p.z) ** 2;
      if (d2 < lo || d2 >= hi) continue;
      keep(e, i, k++, dst, cdst);
    }
  }
  e.im.count = k;
  const ma = e.im.instanceMatrix;
  if (k) { // rien à dessiner : rien à envoyer
    ma.clearUpdateRanges?.();
    ma.addUpdateRange?.(0, k * 16);
    ma.needsUpdate = true;
    if (cdst) {
      const ca = e.im.instanceColor;
      ca.clearUpdateRanges?.();
      ca.addUpdateRange?.(0, k * 3);
      ca.needsUpdate = true;
    }
  }
  if (e.im.frustumCulled && k) e.im.computeBoundingSphere();
}

// SÉRIES VIDES (28/12/2026) : une InstancedMesh à `count` 0 coûte quand même son dessin à three.js (programme, uniformes,
// tampons) — une trentaine par image à Bellecour, ombres en plus. On la retire par son masque de calques (sa visibilité
// appartient à d'autres) et on la rend à l'image même où elle se remplit.
const suivies = [], caches = new WeakMap(); let relu = 0;
export function masquerVides(scene, dt) {
  if ((relu -= dt) <= 0) { relu = 3; suivies.length = 0; scene.traverse((o) => { if (o.isInstancedMesh) suivies.push(o); }); }
  let n = 0;
  for (const o of suivies) {
    if (o.count === 0) { n++; if (o.layers.mask) { caches.set(o, o.layers.mask); o.layers.mask = 0; } } else if (o.layers.mask === 0 && caches.has(o)) { o.layers.mask = caches.get(o); caches.delete(o); }
  }
  return n;
}
