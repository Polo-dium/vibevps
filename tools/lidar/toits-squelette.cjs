#!/usr/bin/env node
// SQUELETTE DROIT des îlots de toits (tools/lidar/toits-jeu.py) — appelé en
// sous-processus : lit sur l'entrée standard [{ id, o: [[x, z]…], h: [[[x, z]…]…] }]
// (contour extérieur + cours, coordonnées JEU), écrit sur la sortie standard
// [{ id, f: [[[x, z, d]…]…] }] : un pan par arête, d = distance à la gouttière
// (hauteur du pan pour une pente de 1). Bibliothèque `straight-skeleton` 1.1
// (MIT, portage TypeScript pur de l'implémentation C# de reinterpretcat —
// PAS la v3, qui embarque CGAL). Échec sur un îlot → { id, err }.
const { SkeletonBuilder } = require('straight-skeleton');

const aire = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
};
const sens = (r, signe) => (Math.sign(aire(r)) === signe ? r : [...r].reverse());

let brut = '';
process.stdin.on('data', (c) => { brut += c; });
process.stdin.on('end', () => {
  const ilots = JSON.parse(brut);
  const sortie = [];
  for (const il of ilots) {
    // repère local (précision des calculs du squelette) ; extérieur dans le
    // sens trigonométrique, cours dans l'autre (convention GeoJSON)
    const [ox, oz] = il.o[0];
    const loc = (r) => r.map(([x, z]) => [x - ox, z - oz]);
    const anneaux = [sens(loc(il.o), 1), ...(il.h || []).map((r) => sens(loc(r), -1))];
    try {
      const s = SkeletonBuilder.BuildFromGeoJSON([anneaux]);
      const f = [];
      for (const e of s.Edges) {
        const poly = [];
        for (const p of e.Polygon) {
          const d = s.Distances.get(p);
          if (!Number.isFinite(d)) throw new Error('distance manquante');
          poly.push([+(p.X + ox).toFixed(3), +(p.Y + oz).toFixed(3), +d.toFixed(3)]);
        }
        if (poly.length >= 3) f.push(poly);
      }
      sortie.push({ id: il.id, f });
    } catch (err) {
      sortie.push({ id: il.id, err: String(err?.message || err).slice(0, 80) });
    }
  }
  process.stdout.write(JSON.stringify(sortie));
});
