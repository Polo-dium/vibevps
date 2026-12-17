// Portée d'affichage par instance pour les InstancedMesh qui couvrent toute
// la ville (arbres, stores, enseignes, édicules…). Mettre une instance à
// l'échelle zéro ne coûte presque rien au CPU mais le GPU traite quand même
// tous ses sommets : 2 000 arbres lointains = 2,5 M triangles pour rien. Ici,
// on RANGE en tête les instances à portée (minD ≤ d < maxD du joueur) et on
// réduit im.count : le reste n'est plus du tout soumis au GPU.
// Réévalué 2 à 3 fois par seconde (assez pour un avion à 200 km/h).

const all = [];

// maxD : nombre ou fonction (ex. () => ctx.viewDistance)
export function lodInstances(im, { minD = 0, maxD = 400 } = {}) {
  const e = { im, n: im.count, mats: null, minD, maxD, px: Infinity, pz: Infinity, lastMax: -1 };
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
}

let timer = 0;
export function updateInstanceLods(dt, p) {
  timer -= dt;
  if (timer > 0 || !p) return;
  timer = 0.35;
  for (const e of all) {
    if (!e.mats) capture(e);
    const maxD = typeof e.maxD === 'function' ? e.maxD() : e.maxD;
    // on ne refait le tri que si l'on a bougé (ou la portée changé)
    if (Math.abs(p.x - e.px) + Math.abs(p.z - e.pz) < 6 && maxD === e.lastMax) continue;
    e.px = p.x; e.pz = p.z; e.lastMax = maxD;
    const lo = e.minD * e.minD, hi = maxD * maxD;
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
}
