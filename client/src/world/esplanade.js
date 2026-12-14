import { withMatiere } from '../render/matieres.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ashlarTexture } from './monuments.js';

// ESPLANADE DE FOURVIÈRE (13/12/2026) : le belvédère, carte postale de Lyon.
// Avant, le sol de la colline descendait en pente brune jusqu'au vide devant
// la basilique, sans garde-corps. Ici : une terrasse dallée PLANE au niveau
// du parvis, du chevet de la basilique au bord du belvédère, tenue par un
// mur de soutènement en pierre, une balustrade de pierre le long du vide et
// une table d'orientation au milieu du bord. Praticable (ctx.terrainHeight
// réécrit dans l'emprise), garde-corps en segments (colliders `seg`).
// 4 draw calls : dallage, maçonnerie, balustres, bronze de la table.

// Sens du bord : le vide est côté +x (est, vers la Saône et la Presqu'île).
export function buildEsplanade(ctx, { x0, x1, z0, z1, y }) {
  if (!(x1 - x0 > 6 && z1 - z0 > 10)) return null;
  const ground = ctx.terrainHeight;
  // fond des murs : le point le plus bas du terrain sous l'emprise
  let low = y;
  for (let x = x0; x <= x1 + 3; x += 2) for (let z = z0; z <= z1; z += 4) low = Math.min(low, ground(x, z));
  const foot = low - 1.5;

  const tex = ashlarTexture();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  // grain de pierre photo de près (render/matieres.js)
  const pavingMat = withMatiere(new THREE.MeshLambertMaterial({ map: tex, color: 0xd6ccba }), 'trottoir', { size: 2.2, bump: 0.35, mix: 0.6, chroma: 0 });
  const stoneMat = new THREE.MeshLambertMaterial({ map: tex, color: 0xd9cdb6 });
  for (const m of [pavingMat, stoneMat]) m.userData.noSeason = true;

  // UV en mètres (l'appareil de la texture fait ~3 m de côté)
  const uvMeters = (geo, axis) => {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y2 = p.getY(i), z = p.getZ(i);
      if (axis === 'y') uv.setXY(i, x / 3, z / 3);
      else if (axis === 'x') uv.setXY(i, z / 3, y2 / 3);
      else uv.setXY(i, x / 3, y2 / 3);
    }
    return geo;
  };

  // --- Dallage : plan en bandes de 4 m (calepinage) un peu au-dessus du mur
  const pave = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1).rotateX(-Math.PI / 2)
    .translate((x0 + x1) / 2, y + 0.04, (z0 + z1) / 2);
  uvMeters(pave, 'y');
  const paving = new THREE.Mesh(pave, pavingMat);
  paving.receiveShadow = true;
  paving.name = 'esplanade-fourviere';

  // --- Maçonnerie : mur de soutènement (face est + retours), bahut de la
  // balustrade, main courante, dés tous les 3 m, socle de la table
  const parts = [];
  const box = (ax, bx, ay, by, az, bz, axis) => {
    const g = new THREE.BoxGeometry(bx - ax, by - ay, bz - az).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
    parts.push(uvMeters(g, axis));
  };
  const T = 0.6; // épaisseur du mur
  box(x1 - T, x1, foot, y, z0, z1, 'x');               // mur de soutènement
  for (const z of [z0, z1]) box(x0 + 8, x1, foot, y, z - T / 2, z + T / 2, 'z'); // retours
  // balustrade : bahut (socle bas), main courante, dés
  const RAIL_X = x1 - T / 2;
  const runs = [
    { ax: RAIL_X, az: z0, bx: RAIL_X, bz: z1 },
    { ax: x0 + 8, az: z0, bx: RAIL_X, bz: z0 },
    { ax: x0 + 8, az: z1, bx: RAIL_X, bz: z1 },
  ];
  for (const r of runs) {
    const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
    const alongZ = Math.abs(r.bz - r.az) > Math.abs(r.bx - r.ax);
    const w = 0.42;
    const seg = (ya, yb, ww) => alongZ
      ? box(r.ax - ww / 2, r.ax + ww / 2, ya, yb, Math.min(r.az, r.bz), Math.max(r.az, r.bz), 'x')
      : box(Math.min(r.ax, r.bx), Math.max(r.ax, r.bx), ya, yb, r.az - ww / 2, r.az + ww / 2, 'z');
    seg(y, y + 0.22, w + 0.08);          // bahut
    seg(y + 0.92, y + 1.06, w + 0.1);    // main courante
    for (let s = 0; s <= len + 0.01; s += 3) {
      const t = len ? s / len : 0;
      const px = r.ax + (r.bx - r.ax) * t, pz = r.az + (r.bz - r.az) * t;
      box(px - 0.27, px + 0.27, y, y + 1.02, pz - 0.27, pz + 0.27, 'x'); // dé
    }
    // collision : on ne bascule pas dans le vide
    ctx.colliders.push({
      seg: [r.ax, r.az, r.bx, r.bz],
      minX: Math.min(r.ax, r.bx) - 0.3, maxX: Math.max(r.ax, r.bx) + 0.3,
      minZ: Math.min(r.az, r.bz) - 0.3, maxZ: Math.max(r.az, r.bz) + 0.3,
      minY: y, maxY: y + 1.06,
    });
  }
  // table d'orientation : socle en tronc de cône au milieu du bord
  const tz = (z0 + z1) / 2, tx = x1 - 3.2;
  const socle = new THREE.CylinderGeometry(0.42, 0.55, 1.0, 12).translate(tx, y + 0.5, tz);
  parts.push(uvMeters(socle, 'x'));
  const masonry = new THREE.Mesh(mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g)), stoneMat);
  masonry.castShadow = masonry.receiveShadow = true;
  masonry.name = 'esplanade-fourviere-murs';
  ctx.colliders.push({ minX: tx - 0.55, maxX: tx + 0.55, minZ: tz - 0.55, maxZ: tz + 0.55, minY: y, maxY: y + 1.1 });

  // --- Balustres (tournés) le long des trois côtés : une géométrie fusionnée
  // profil court (7 anneaux × 5 côtés = 70 triangles : ~390 balustres)
  const prof = [
    [0.085, 0], [0.05, 0.1], [0.095, 0.38], [0.055, 0.56], [0.045, 0.62], [0.085, 0.68], [0, 0.7],
  ].map(([r, h]) => new THREE.Vector2(r, h));
  const lathe = new THREE.LatheGeometry(prof, 5);
  const bal = [];
  for (const r of runs) {
    const len = Math.hypot(r.bx - r.ax, r.bz - r.az);
    for (let s = 0.4; s < len - 0.2; s += 0.3) {
      if (Math.abs(((s + 1.5) % 3) - 1.5) < 0.4) continue; // place des dés
      const t = s / len;
      bal.push(lathe.clone().translate(r.ax + (r.bx - r.ax) * t, y + 0.22, r.az + (r.bz - r.az) * t));
    }
  }
  const balusters = new THREE.Mesh(mergeGeometries(bal), stoneMat);
  balusters.castShadow = true;
  balusters.name = 'esplanade-fourviere-balustres';

  // --- Table d'orientation : disque de bronze incliné vers le panorama
  const disc = new THREE.CylinderGeometry(0.62, 0.62, 0.06, 28).rotateZ(-0.35).translate(tx, y + 1.05, tz);
  const plate = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 0.75, roughness: 0.42 }));
  plate.name = 'table-orientation';

  const group = new THREE.Group();
  group.name = 'Esplanade de Fourvière';
  group.add(paving, masonry, balusters, plate);
  ctx.scene.add(group);

  // praticable : la terrasse devient le sol (l'ancienne pente reste dessous)
  ctx.terrainHeight = (x, z) => (x >= x0 && x <= x1 - T && z >= z0 && z <= z1 ? Math.max(y, ground(x, z)) : ground(x, z));
  ctx.pois?.push({ id: 'belvedere-fourviere', nom: 'Belvédère de Fourvière', emoji: '🔭', x: tx - 4, z: tz });
  return group;
}
