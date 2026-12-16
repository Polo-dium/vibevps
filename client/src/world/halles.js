// VERRIÈRES DES HALLES (16/12/2026, gare de Perrache) : vue du quai, la
// sous-face d'une halle ouverte (passages.js, `b.auvent`) était un aplat
// noir à 15 m au-dessus des voies — tournée vers le bas, elle ne reçoit pas
// le soleil. On la dessine en VERRIÈRE : vitrage clair entre petits fers,
// pannes et grandes fermes de fer tous les 8 m, rangés sur le grand axe de
// la halle. Le vitrage est éclairé par le ciel (émissif réglé sur le jour),
// les fers restent sombres. Un seul maillage pour toutes les halles.
import * as THREE from 'three';

let tex = null;
function verriereTexture() {
  if (tex) return tex;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  // la case couvre 8 m × 8 m : x = le long de la halle, y = en travers
  const m = S / 8;
  g.fillStyle = '#cfdbe2';
  g.fillRect(0, 0, S, S);
  // léger voile : les vitres ne sont pas toutes aussi propres
  for (let i = 0; i < 8; i++) for (let j = 0; j < 16; j++) {
    const h = ((i * 73856093) ^ (j * 19349663)) >>> 0;
    g.fillStyle = `rgba(90,100,105,${0.04 + ((h % 97) / 97) * 0.12})`;
    g.fillRect(i * m, j * (m / 2), m, m / 2);
  }
  g.fillStyle = '#2a3035';
  for (let j = 0; j <= 16; j++) g.fillRect(0, j * (m / 2) - 1.5, S, 3); // petits fers (en travers : tous les 50 cm)
  for (let i = 0; i <= 4; i++) g.fillRect(i * 2 * m - 3, 0, 6, S); // pannes tous les 2 m
  g.fillStyle = '#1d2226';
  g.fillRect(0, 0, 14, S); g.fillRect(S - 14, 0, 14, S); // ferme principale (bords de la case)
  // arc de la ferme : treillis en croix de Saint-André
  g.strokeStyle = '#1d2226'; g.lineWidth = 4;
  for (let j = 0; j < 8; j++) {
    g.beginPath(); g.moveTo(0, j * m); g.lineTo(14, (j + 1) * m); g.moveTo(14, j * m); g.lineTo(0, (j + 1) * m); g.stroke();
  }
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function axe(p) {
  const m = p.length;
  let cx = 0, cz = 0;
  for (const [x, z] of p) { cx += x; cz += z; }
  cx /= m; cz /= m;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of p) { const dx = x - cx, dz = z - cz; sxx += dx * dx; szz += dz * dz; sxz += dx * dz; }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  return [Math.cos(th), Math.sin(th)];
}

// triangles de la sous-face (contour + trous déjà triangulés) : on les range
// et on calcule les UV en mètres sur le grand axe de la halle
export function addVerriere(ctx, pts, tris, all, y) {
  const L = (ctx.__verrieres ??= { pos: [], uv: [] });
  const [ux, uz] = axe(pts);
  for (const [a, b, c] of tris) {
    let A = all[a], B = all[b], C = all[c];
    const ny = (C.x - A.x) * (B.y - A.y) - (B.x - A.x) * (C.y - A.y);
    if (ny > 0) [B, C] = [C, B]; // normale vers le bas
    for (const V of [A, B, C]) {
      L.pos.push(V.x, y, V.y);
      L.uv.push((V.x * ux + V.y * uz) / 8, (-V.x * uz + V.y * ux) / 8);
    }
  }
}

export function buildVerrieres(ctx) {
  const L = ctx.__verrieres;
  delete ctx.__verrieres;
  if (!L?.pos.length) return 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2));
  geo.computeVertexNormals();
  const t = verriereTexture();
  const mat = new THREE.MeshLambertMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.7 });
  mat.userData.noSeason = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'halles-verrieres';
  ctx.scene.add(mesh);
  // jour : le ciel passe à travers le vitrage ; nuit : à peine un reflet
  ctx.updatables.push(() => {
    const k = 0.05 + 0.67 * (1 - Math.min(1, ctx.env?.night ?? 0));
    if (Math.abs(mat.emissiveIntensity - k) > 0.005) mat.emissiveIntensity = k;
  });
  return L.pos.length / 9;
}
