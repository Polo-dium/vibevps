// Grille spatiale pour les colliders AABB : indispensable quand la ville
// réelle apporte des milliers de bâtiments. Compatible avec l'API tableau
// (push + itération) utilisée par tous les modules.
const CELL = 12;
// clé NUMÉRIQUE de case (une clé texte « x,z » coûtait cher : appelée à
// chaque collision et des centaines de milliers de fois au chargement)
const gk = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

export class ColliderGrid {
  constructor() {
    this.boxes = [];
    this.cells = new Map(); // "cx,cz" -> box[]
  }

  push(box) {
    this.boxes.push(box);
    const x0 = Math.floor(box.minX / CELL), x1 = Math.floor(box.maxX / CELL);
    const z0 = Math.floor(box.minZ / CELL), z1 = Math.floor(box.maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const key = gk(cx, cz);
        let arr = this.cells.get(key);
        if (!arr) {
          arr = [];
          this.cells.set(key, arr);
        }
        arr.push(box);
      }
    }
  }

  // Boîtes proches d'un point (rayon en mètres)
  nearby(x, z, r = 2) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    const out = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const arr = this.cells.get(gk(cx, cz));
        if (arr) {
          for (const b of arr) {
            if (!out.includes(b)) out.push(b);
          }
        }
      }
    }
    return out;
  }

  // Retire une boîte (ex. voiture garée convertie en voiture pilotable)
  remove(box) {
    const i = this.boxes.indexOf(box);
    if (i >= 0) this.boxes.splice(i, 1);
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

  get length() { return this.boxes.length; }
  [Symbol.iterator]() { return this.boxes[Symbol.iterator](); }
}
