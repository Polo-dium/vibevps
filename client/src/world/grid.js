// Grille spatiale pour les colliders AABB : indispensable quand la ville
// réelle apporte des milliers de bâtiments. Compatible avec l'API tableau
// (push + itération) utilisée par tous les modules.
const CELL = 12;
// clé NUMÉRIQUE de case (une clé texte « x,z » coûtait cher : appelée à
// chaque collision et des centaines de milliers de fois au chargement)
const gk = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

// MURS À PLAT (27/12/2026) : chaque tronçon de façade était un objet (boîte + `seg`), 550 000
// en tout — près de 200 Mo d'objets que le ramasse-miettes devait relire en jeu. `pushMur`
// range le mur en six nombres ; sa boîte n'est fabriquée que lorsqu'on s'en approche
// (`nearby`), la même que l'ancienne au bit près, et gardée tant qu'on reste dans le coin.
const GARDEES = 4000;

export class ColliderGrid {
  constructor() {
    this.boxes = [];
    this.cells = new Map(); // case → boîtes, ou RANGS (nombres) de tronçons de mur, dans l'ordre de pose
    this.murs = new Float64Array(6 * 4096); // x1, z1, x2, z2, bas, haut
    this.nMurs = 0;
    this.deb = new Int32Array(4096); // premier tronçon de chaque mur
    this.murDe = new Int32Array(16384); // tronçon → mur
    this.nTr = 0;
    this.vues = new Map(); // rang → boîte fabriquée
  }

  push(box) {
    // (rang dans la liste : retrait en temps constant — la démolition de
    // l'arène en retire par dizaines à chaque explosion)
    box.__gi = this.boxes.length;
    this.boxes.push(box);
    this.#ranger(box, box.minX, box.maxX, box.minZ, box.maxZ);
  }

  #ranger(quoi, minX, maxX, minZ, maxZ) {
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = gk(cx, cz);
        const arr = this.cells.get(key);
        if (arr) arr.push(quoi); else this.cells.set(key, [quoi]);
      }
    }
  }

  /** mur droit, découpé en tronçons de 4 m au plus, épais de 50 cm ; `minY` → `maxY` */
  pushMur(x1, z1, x2, z2, minY, maxY) {
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(len / 4)), w = this.nMurs++;
    if (w * 6 + 6 > this.murs.length) { const a = new Float64Array(this.murs.length * 2); a.set(this.murs); this.murs = a; }
    if (w >= this.deb.length) { const a = new Int32Array(this.deb.length * 2); a.set(this.deb); this.deb = a; }
    if (this.nTr + n > this.murDe.length) { const a = new Int32Array(Math.max(this.murDe.length * 2, this.nTr + n)); a.set(this.murDe); this.murDe = a; }
    this.murs[w * 6] = x1; this.murs[w * 6 + 1] = z1; this.murs[w * 6 + 2] = x2; this.murs[w * 6 + 3] = z2; this.murs[w * 6 + 4] = minY; this.murs[w * 6 + 5] = maxY;
    this.deb[w] = this.nTr;
    for (let k = 0; k < n; k++) {
      const ax = x1 + ((x2 - x1) * k) / n, az = z1 + ((z2 - z1) * k) / n, bx = x1 + ((x2 - x1) * (k + 1)) / n, bz = z1 + ((z2 - z1) * (k + 1)) / n;
      this.murDe[this.nTr] = w;
      this.#ranger(this.nTr++, Math.min(ax, bx) - 0.25, Math.max(ax, bx) + 0.25, Math.min(az, bz) - 0.25, Math.max(az, bz) + 0.25);
    }
  }

  // la boîte d'un tronçon (calcul de pushMur, à l'identique)
  #boite(i) {
    const w = this.murDe[i], M = this.murs, o = w * 6, k = i - this.deb[w], n = (w + 1 < this.nMurs ? this.deb[w + 1] : this.nTr) - this.deb[w];
    const x1 = M[o], z1 = M[o + 1], x2 = M[o + 2], z2 = M[o + 3];
    const ax = x1 + ((x2 - x1) * k) / n, az = z1 + ((z2 - z1) * k) / n, bx = x1 + ((x2 - x1) * (k + 1)) / n, bz = z1 + ((z2 - z1) * (k + 1)) / n;
    // seg : tracé réel du tronçon — les voitures s'y cognent (controls.js moveCar) au lieu de la
    // boîte droite, large devant un mur en biais
    return { minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minY: M[o + 4], maxY: M[o + 5], minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, seg: [ax, az, bx, bz] };
  }

  // Boîtes proches d'un point (rayon en mètres)
  nearby(x, z, r = 2) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    const out = [];
    if (this.vues.size > GARDEES) this.vues.clear();
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const arr = this.cells.get(gk(cx, cz));
        if (arr) {
          for (let b of arr) {
            if (typeof b === 'number') { let v = this.vues.get(b); if (!v) this.vues.set(b, v = this.#boite(b)); b = v; }
            if (!out.includes(b)) out.push(b);
          }
        }
      }
    }
    return out;
  }

  // Retire une boîte (ex. voiture garée convertie en voiture pilotable) ; les murs de la ville ne se retirent pas
  remove(box) {
    const i = this.boxes[box.__gi] === box ? box.__gi : this.boxes.indexOf(box);
    if (i < 0) return;
    const last = this.boxes.pop();
    if (last !== box) { this.boxes[i] = last; last.__gi = i; }
    const x0 = Math.floor(box.minX / CELL), x1 = Math.floor(box.maxX / CELL);
    const z0 = Math.floor(box.minZ / CELL), z1 = Math.floor(box.maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const arr = this.cells.get(gk(cx, cz));
        if (!arr) continue;
        const j = arr.indexOf(box);
        if (j >= 0) arr.splice(j, 1);
      }
    }
  }

  get length() { return this.boxes.length + this.nTr; }
  // toutes les boîtes, puis tous les murs (fabriqués au passage, non gardés)
  *[Symbol.iterator]() { yield* this.boxes; for (let i = 0; i < this.nTr; i++) yield this.#boite(i); }
}
