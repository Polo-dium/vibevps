import { withMatiere } from '../render/matieres.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ashlarTexture } from './monuments.js';

// ESPLANADE DE FOURVIÈRE (13/12/2026, remise à sa VRAIE place le 21/12) : le
// belvédère au NORD de la basilique (contour d'OpenStreetMap, colline.js) — la
// terrasse inventée devant le chevet a disparu, le jardin du Rosaire y commence.
// Dallage plan (le sol lui-même est aplani par colline.js), mur de soutènement et
// balustrade de pierre du côté du vide, table d'orientation. Garde-corps en
// colliders `seg`. 4 draw calls.
export function buildEsplanade(ctx, { p, y }) {
  const ground = ctx.terrainHeight;
  const tex = ashlarTexture();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pavingMat = withMatiere(new THREE.MeshLambertMaterial({ map: tex, color: 0xd6ccba }), 'trottoir', { size: 2.2, bump: 0.35, mix: 0.6, chroma: 0 });
  const stoneMat = new THREE.MeshLambertMaterial({ map: tex, color: 0xd9cdb6 });
  for (const m of [pavingMat, stoneMat]) m.userData.noSeason = true;

  // --- Dallage (UV en mètres)
  const pave = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y + 0.05, 0);
  { const a = pave.attributes.position, uv = pave.attributes.uv; for (let i = 0; i < a.count; i++) uv.setXY(i, a.getX(i) / 3, a.getZ(i) / 3); }
  const paving = new THREE.Mesh(pave, pavingMat);
  paving.receiveShadow = true;
  paving.name = 'esplanade-fourviere';

  // --- Balustrade : le long des bords où le sol tombe, avec une ouverture vers
  // le chemin du Rosaire
  const parts = [], bal = [];
  const barre = (a, b, o0, o1, ya, yb) => { // pavé le long de a → b, travers o0..o1
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    const g = new THREE.BoxGeometry(L, yb - ya, o1 - o0), P = g.attributes.position, uv = g.attributes.uv, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const s = P.getX(i), h = P.getY(i), t = P.getZ(i), haut = Math.abs(N.getY(i)) > 0.5, bout = Math.abs(N.getX(i)) > 0.5;
      uv.setXY(i, (bout ? t : s) / 3, (haut ? t : h + (ya + yb) / 2) / 3);
    }
    g.rotateY(-Math.atan2(dz, dx)).translate((a[0] + b[0]) / 2 - (dz / L) * (o0 + o1) / 2, (ya + yb) / 2, (a[1] + b[1]) / 2 + (dx / L) * (o0 + o1) / 2);
    parts.push(g.toNonIndexed());
  };
  const prof = [[0.085, 0], [0.05, 0.1], [0.095, 0.38], [0.055, 0.56], [0.045, 0.62], [0.085, 0.68], [0, 0.7]].map(([r, h]) => new THREE.Vector2(r, h));
  const lathe = new THREE.LatheGeometry(prof, 5);
  const runs = [[[-703, -524], [-703, -527]], [[-703, -527], [-700, -527]], [[-700, -527], [-696, -530]], [[-696, -530], [-692, -569]], [[-692, -569], [-694, -571.5]]];
  for (const [a, b] of runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    // pied du mur : le point le plus bas du terrain juste devant (l'est)
    let low = y;
    for (let s = 0; s <= L; s += 2) for (const d of [0.6, 2, 4]) low = Math.min(low, ground(a[0] + ux * s + d, a[1] + uz * s));
    barre(a, b, -0.3, 0.3, low - 1.5, y + 0.06);
    barre(a, b, -0.25, 0.25, y, y + 0.22);
    barre(a, b, -0.26, 0.26, y + 0.92, y + 1.06);
    const n = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= n; i++) { const s = (L * i) / n; barre([a[0] + ux * (s - 0.27), a[1] + uz * (s - 0.27)], [a[0] + ux * (s + 0.27), a[1] + uz * (s + 0.27)], -0.27, 0.27, y, y + 1.02); }
    for (let s = 0.45; s < L - 0.4; s += 0.3) {
      const r = (s / L) * n;
      if (Math.abs(r - Math.round(r)) * (L / n) > 0.38) bal.push(lathe.clone().translate(a[0] + ux * s, y + 0.22, a[1] + uz * s));
    }
    ctx.colliders.push({
      seg: [a[0], a[1], b[0], b[1]], minY: y, maxY: y + 1.06,
      minX: Math.min(a[0], b[0]) - 0.3, maxX: Math.max(a[0], b[0]) + 0.3, minZ: Math.min(a[1], b[1]) - 0.3, maxZ: Math.max(a[1], b[1]) + 0.3,
    });
  }
  // --- Table d'orientation, au milieu du belvédère (viewpoint OSM)
  const tx = -698.6, tz = -549.6;
  const socle = new THREE.CylinderGeometry(0.42, 0.55, 1.0, 12).translate(tx, y + 0.5, tz).toNonIndexed();
  parts.push(socle);
  ctx.colliders.push({ minX: tx - 0.55, maxX: tx + 0.55, minZ: tz - 0.55, maxZ: tz + 0.55, minY: y, maxY: y + 1.1 });
  const masonry = new THREE.Mesh(mergeGeometries(parts), stoneMat);
  masonry.castShadow = masonry.receiveShadow = true;
  masonry.name = 'esplanade-fourviere-murs';
  const balusters = new THREE.Mesh(mergeGeometries(bal), stoneMat);
  balusters.castShadow = true;
  balusters.name = 'esplanade-fourviere-balustres';
  const disc = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28).rotateZ(-0.35).translate(tx, y + 1.05, tz);
  const plate = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 0.75, roughness: 0.42 }));
  plate.name = 'table-orientation';
  const group = new THREE.Group();
  group.name = 'Esplanade de Fourvière';
  group.add(paving, masonry, balusters, plate);
  ctx.scene.add(group);
  ctx.pois?.push({ id: 'belvedere-fourviere', nom: 'Belvédère de Fourvière', emoji: '🔭', x: tx - 4, z: tz });
  return group;
}
