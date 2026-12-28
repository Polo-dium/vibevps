// TROUVER L'AUTOROUTE (28/12/2026, Polo : « j'ai pas trouvé l'autoroute ») : elle commence au bout du quai
// Charles-de-Gaulle, au nord-est du parc de la Tête d'Or, sur la rive GAUCHE du Rhône. Un repère toujours visible sur
// la carte (son tracé compris), dans la recherche et les activités, et des panneaux bleus tout le long du chemin, depuis
// Bellecour. Aucun fichier : les points viennent du vrai tracé (tools/autoroute), qui n'est pas encore chargé en ville.
import * as THREE from 'three';

export const ENTREE = { x: 2367, z: -3067, ux: 0.856, uz: 0.517 };
// chemin depuis Bellecour, tous les 250 m : quais Courmont et Moulin, pont, quais de la Tête d'Or et Charles-de-Gaulle
export const CHEMIN = [[397, 70], [442, -167], [486, -413], [500, -662], [490, -912], [478, -1162], [481, -1411], [542, -1631], [732, -1697], [840, -1922], [953, -2145], [1036, -2378], [1138, -2606], [1274, -2814], [1464, -2976], [1685, -3091], [1930, -3137], [2179, -3123], [2404, -3031], [2631, -2981], [2878, -3020], [3119, -3086], [3357, -3162], [3596, -3237]];
const PANNEAUX = [0, 2, 5, 7, 9, 11, 13, 15, 16, 17]; // rangs du chemin qui portent un panneau
const T = (fr, en) => (localStorage.getItem('lyon_lang') === 'en' ? en : fr);

/** `surRue(x, z)` : sur une chaussée quelconque */
export function buildEntreeAutoroute(ctx, surRue) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const fond = (y, h) => { g.fillStyle = '#e8ecef'; g.fillRect(0, y, 512, h); g.fillStyle = '#1550a8'; g.beginPath(); g.roundRect(8, y + 8, 496, h - 16, 18); g.fill(); g.fillStyle = '#fff'; };
  const fleche = (x, y) => { g.beginPath(); g.moveTo(x, y - 46); g.lineTo(x + 34, y - 6); g.lineTo(x + 12, y - 6); g.lineTo(x + 12, y + 46); g.lineTo(x - 12, y + 46); g.lineTo(x - 12, y - 6); g.lineTo(x - 34, y - 6); g.closePath(); g.fill(); };
  fond(0, 256); g.font = '700 74px Arial,sans-serif'; g.fillText('CHAMONIX', 290, 88); g.fillStyle = '#c4202c'; g.beginPath(); g.roundRect(196, 146, 176, 74, 10); g.fill(); g.fillStyle = '#fff'; g.font = '700 58px Arial,sans-serif'; g.fillText('A 42', 284, 186); fleche(62, 128);
  fond(256, 256); g.font = '700 62px Arial,sans-serif'; g.fillText('CHAMONIX', 256, 330); g.font = '700 44px Arial,sans-serif'; g.fillText('A 42  ·  217 km', 256, 406); g.font = '600 32px Arial,sans-serif'; g.fillText(T('Entrée de l’autoroute', 'Motorway entrance'), 256, 464);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 6;
  const pos = [], uv = [], col = [], quad = (a, b, h0, h1, U, k) => { const P = [[a[0], h0, a[1]], [b[0], h0, b[1]], [b[0], h1, b[1]], [a[0], h1, a[1]]], W = [[U[0], U[2]], [U[1], U[2]], [U[1], U[3]], [U[0], U[3]]]; for (const q of [0, 1, 2, 0, 2, 3]) { pos.push(...P[q]); uv.push(...W[q]); col.push(k, k, k); } };
  let n = 0;
  const poser = (x, z, ux, uz, grand) => {
    const y = ctx.terrainHeight?.(x, z) ?? 0, l = grand ? 2.6 : 1.35, h = l, y0 = y + (grand ? 2.6 : 2.1), dx = -uz, dz = ux; // (dx, dz) : la droite de qui roule vers (ux, uz)
    const A = [x - dx * l, z - dz * l], B = [x + dx * l, z + dz * l], gris = [0.005, 0.01, grand ? 0.02 : 0.52, grand ? 0.03 : 0.53], v = grand ? [0, 1, 0, 0.5] : [0, 1, 0.5, 1];
    quad(A, B, y0, y0 + h, v, 1); const e = 0.05; quad([B[0] + ux * e, B[1] + uz * e], [A[0] + ux * e, A[1] + uz * e], y0, y0 + h, gris, 0.55);
    for (const s of grand ? [-0.7, 0.7] : [0]) { const px = x + dx * l * s + ux * 0.03, pz = z + dz * l * s + uz * 0.03, r = 0.06; for (const [a, b, p, q] of [[-r, 0, r, 0], [r, 0, -r, 0], [0, -r, 0, r], [0, r, 0, -r]]) quad([px + a, pz + b], [px + p, pz + q], y - 0.3, y0 + h * 0.9, gris, 0.6); ctx.colliders.push({ minX: px - 0.1, maxX: px + 0.1, minZ: pz - 0.1, maxZ: pz + 0.1, minY: y, maxY: y0 + h }); }
    n++;
  };
  const libre = (x, z) => !surRue(x, z) && !ctx.waterMask?.isWater(x, z) && !ctx.onTram?.(x, z) && !(ctx.colliders.nearby?.(x, z, 1.2) ?? []).some((b) => x > b.minX - 0.9 && x < b.maxX + 0.9 && z > b.minZ - 0.9 && z < b.maxZ + 0.9);
  for (const i of [...PANNEAUX, -1]) {
    const grand = i < 0, [x, z] = grand ? [ENTREE.x - ENTREE.ux * 30, ENTREE.z - ENTREE.uz * 30] : CHEMIN[i], q = CHEMIN[Math.max(0, i) + 1]; let ux = ENTREE.ux, uz = ENTREE.uz; if (!grand) { const l = Math.hypot(q[0] - x, q[1] - z); ux = (q[0] - x) / l; uz = (q[1] - z) / l; }
    let fait = false; for (let a = 0; a <= 60 && !fait; a += 6) for (let d = 4; d < 22 && !fait; d += 0.8) if (libre(x + ux * a - uz * d, z + uz * a + ux * d)) { poser(x + ux * a - uz * (d + 0.4), z + uz * a + ux * (d + 0.4), ux, uz, grand); fait = true; } // à droite de la chaussée
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 })); m.name = 'panneaux-autoroute'; m.material.userData.noSeason = true; m.userData.noShadow = true; ctx.scene.add(m);
  // carte, recherche, activités : connue d'avance
  ctx.pois?.push({ id: 'autoroute-chamonix', nom: 'Autoroute de Chamonix — l’entrée (A42)', emoji: '🛣️', x: ENTREE.x - ENTREE.ux * 25, z: ENTREE.z - ENTREE.uz * 25, connu: true });
  (ctx.mapOverlays ??= []).push((k, sx, sz) => {
    k.save(); k.lineJoin = k.lineCap = 'round'; const L = [[ENTREE.x, ENTREE.z], ...CHEMIN.slice(18)]; for (const [w, s] of [[8, '#0d2f63'], [5, '#3f8cff']]) { k.beginPath(); L.forEach(([x, z], i) => (i ? k.lineTo(sx(x), sz(z)) : k.moveTo(sx(x), sz(z)))); k.lineWidth = w; k.strokeStyle = s; k.stroke(); }
    const X = sx(ENTREE.x), Z = sz(ENTREE.z), t = T('🛣️ Autoroute de Chamonix', '🛣️ Chamonix motorway'); k.font = '700 14px system-ui, sans-serif'; k.textAlign = 'left'; const w = k.measureText(t).width + 18; k.fillStyle = 'rgba(16,64,140,.94)'; k.fillRect(X + 10, Z + 8, w, 25); k.strokeStyle = '#dfe9f7'; k.lineWidth = 1.5; k.strokeRect(X + 10, Z + 8, w, 25); k.fillStyle = '#fff'; k.fillText(t, X + 19, Z + 26);
    k.beginPath(); k.arc(X, Z, 7, 0, 7); k.fillStyle = '#3f8cff'; k.fill(); k.lineWidth = 2; k.strokeStyle = '#fff'; k.stroke(); k.restore();
  });
  return n;
}
