// Sens de l'eau des fontaines (retour de Polo du 23/12/2026 : « l'eau avait l'air de remonter »).
// On prend les VRAIES géométries et le VRAI tickFontaines : pour chaque triangle des nappes et des
// filets, un point fixe de la texture doit perdre de la hauteur entre deux images.
import test from 'node:test';
import assert from 'node:assert/strict';

const g2d = new Proxy({}, { get: (o, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => g2d }) };
const THREE = await import('three');
const { batirFontaine, tickFontaines } = await import('../client/src/world/fontaines.js');

for (const [nom, kind, o] of [['Jacobins', 'vasques', { R: 5, statues: true, jets: 12 }], ['Saint-Jean', 'saintjean', {}], ['ville procédurale', 'vasques', { R: 3.1, jets: 6 }]]) {
  test(`${nom} : l'eau descend partout`, () => {
    const f = batirFontaine(kind, { pool: new THREE.MeshBasicMaterial(), jet: new THREE.MeshBasicMaterial() }, o);
    let eau = null; f.group.traverse((m) => { if (m.isMesh && m.material.map && m.material.transparent) eau = m; });
    assert.ok(eau, 'maillage des nappes');
    const t = eau.material.map, a = t.offset.y; tickFontaines(1 / 60); let d = t.offset.y - a; d -= Math.round(d); // décalage d'une image
    const p = eau.geometry.attributes.position, uv = eau.geometry.attributes.uv; let n = 0, pire = -Infinity;
    for (let i = 0; i < p.count; i += 3) {
      // hauteur en fonction de v dans le triangle : y = y0 + Gu·(u − u0) + Gv·(v − v0)
      const [u1, v1, y1] = [uv.getX(i + 1) - uv.getX(i), uv.getY(i + 1) - uv.getY(i), p.getY(i + 1) - p.getY(i)], [u2, v2, y2] = [uv.getX(i + 2) - uv.getX(i), uv.getY(i + 2) - uv.getY(i), p.getY(i + 2) - p.getY(i)];
      const det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-9) continue;
      const Gv = (u1 * y2 - u2 * y1) / det;
      // le motif lu à v + décalage se retrouve à v − d à l'image suivante
      pire = Math.max(pire, -d * Gv); n++;
    }
    assert.ok(n > 100); assert.ok(pire < 0, `un filet remonte de ${pire} m par image`);
  });
}
