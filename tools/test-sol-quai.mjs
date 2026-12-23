// Le sol coupé net au muret des quais (world/solQuai.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const THREE = await import('three').catch(() => import(createRequire(new URL('../client/package.json', import.meta.url)).resolve('three')));
const { indexRive, hauteurTerre, casesRive, couperAuQuai, COUPE } = await import('../client/src/world/solQuai.js');

const LIT = -2.6, W = 208, S = 16;
const bord = (z) => Math.sin(z / 25) * 9; // eau pour x < bord(z)
function monde() {
  const pts = [], perps = [];
  for (let z = -104; z <= 104; z++) { pts.push([bord(z), z]); const p = Math.cos(z / 25) * 9 / 25, l = Math.hypot(1, p); perps.push([1 / l, -p / l]); }
  // le masque d'eau du jeu mord de 2 m sur le quai par endroits
  const H = (x, z) => (x < bord(z) + (Math.floor(z / 8) % 2 ? 2 : -1) ? LIT : 0.1);
  const rive = indexRive([{ pts, perps, sgn: 1 }]), terre = hauteurTerre(H, rive, LIT), cases = casesRive(rive, W, S);
  const geo = new THREE.PlaneGeometry(W, W, S, S).rotateX(-Math.PI / 2), pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = rive.lire(x, z);
    pos.setY(i, r && Math.abs(r.d) < 9 ? (r.d > COUPE ? terre(x, z, r) : LIT) : H(x, z));
    col[i * 3] = pos.getY(i) > -1 ? 1 : 0;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const poser = couperAuQuai(geo, { cases, rive, terre, lit: LIT, litC: [0, 0, 0] });
  geo.computeVertexNormals(); poser();
  return { geo, rive };
}
const tris = (geo) => { const p = geo.attributes.position, I = geo.index.array, o = []; for (let i = 0; i < I.length; i += 3) o.push([I[i], I[i + 1], I[i + 2]].map((q) => [p.getX(q), p.getY(q), p.getZ(q), q])); return o; };

test('aucune pente entre le quai et le lit, chaque côté à sa hauteur', () => {
  const { geo, rive } = monde();
  for (const t of tris(geo)) {
    const ys = t.map((s) => s[1]);
    assert.ok(Math.max(...ys) - Math.min(...ys) < 0.3, `pente ${ys}`);
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cz = (t[0][2] + t[1][2] + t[2][2]) / 3, r = rive.lire(cx, cz);
    if (r && Math.abs(r.d - COUPE) > 0.5) assert.equal(ys[0] > -1, r.d > 0, `${cx} ${cz} ${r.d}`);
  }
});
test('la surface couvre tout le carré, face au ciel, sans trou ni recouvrement', () => {
  const { geo } = monde();
  let aire = 0;
  for (const [a, b, c] of tris(geo)) { const s = ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2; assert.ok(s > -1e-3); aire += s; }
  assert.ok(Math.abs(aire - W * W) < 1, String(aire));
});
test('normales valides, couleur du quai non salie par le lit', () => {
  const { geo } = monde(), p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color;
  for (const t of tris(geo)) for (const [, y, , q] of t) {
    assert.ok(n.getY(q) > 0.9);
    if (y > -1) assert.ok(c.getX(q) > 0.95, String(c.getX(q)));
  }
  assert.ok(p.count < 2500);
});
