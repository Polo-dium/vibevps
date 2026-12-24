// Le fort des Gones (client/src/world/fort/plan.js) : couvert par la montagne, praticable, relié.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as P from '../client/src/world/fort/plan.js';

const e = { monte: P.YB, verre: P.YB };
const DATA = new URL('../client/public/villes/montsdor.json', import.meta.url);
let H = null;
if (fs.existsSync(DATA)) {
  const g = JSON.parse(fs.readFileSync(DATA)).relief, b = Buffer.from(g.data, 'base64'), a = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), v = (i, j) => a[j * g.n + i] / g.scale + g.base;
  H = (x, z) => { const c = (x + g.half) / g.res, r = (z + g.half) / g.res, i = Math.floor(c), j = Math.floor(r), f = c - i, k = r - j; return (v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - k) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * k; };
}

test('la montagne couvre chaque salle (hors portail, bouche et sommet)', { skip: !H }, () => {
  for (const s of Object.values(P.SALLES)) {
    if (s.dehors || s.id === 'verre') continue;
    for (let x = s.x0; x <= s.x1; x += 4) for (let z = s.z0; z <= s.z1; z += 4) {
      if (x < -366 || z > 56) continue; // (bouts en béton, à l’air libre)
      const top = (s.puits ? s.puits[1] : P.solDe(s, x, z, e) + s.h) + 0.8;
      assert.ok(H(x, z) > top, `${s.id} dépasse du sol en ${x},${z} : ${H(x, z).toFixed(1)} < ${top.toFixed(1)}`);
    }
  }
});

test('dehors, au-dessus du fort, on ne tombe pas dedans', { skip: !H }, () => {
  for (const s of Object.values(P.SALLES)) {
    if (s.dehors) continue;
    for (let x = s.x0; x <= s.x1; x += 5) for (let z = s.z0; z <= s.z1; z += 5) {
      if (x < -366 || z > 50 || s.id === 'verre') continue;
      const q = P.salleA(x, H(x, z), z, e);
      assert.ok(!q || q.dehors || q.id === 'verre', // (cage de l’ascenseur : close jusqu’à la ronde)
         `${s.id} : le marcheur du sommet tombe dans ${q?.id}`);
    }
  }
});

test('on va à pied du portail à la piste, au commandement et à toutes les salles', () => {
  const vu = new Set(), file = [[-374, P.YA, P.CZ, 'haut']], cle = (x, y, z) => `${Math.round(x)},${Math.round(y)},${Math.round(z)}`;
  // (deux étages : le plateau du monte-charge en haut, puis en bas)
  const parcourir = (depart, et) => {
    const q = [depart]; vu.add(cle(...depart));
    while (q.length) {
      const [x, y, z] = q.pop();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = P.solFort(x + dx, y, z + dz, et);
        if (s == null || Math.abs(s - y) > 0.75) continue;
        const k = cle(x + dx, s, z + dz);
        if (!vu.has(k)) { vu.add(k); salles.add(P.salleA(x + dx, s, z + dz, et).id); q.push([x + dx, s, z + dz]); }
      }
    }
  };
  const salles = new Set();
  parcourir(file[0].slice(0, 3), { monte: P.YA, verre: P.YB });
  assert.ok(salles.has('monte') && !salles.has('galerie'));
  parcourir([-284, P.YB, P.CZ], { monte: P.YB, verre: P.YB });
  parcourir([P.AX, P.YR, P.CZ], { monte: P.YB, verre: P.YR });
  for (const id of Object.keys(P.SALLES)) assert.ok(salles.has(id), `salle injoignable : ${id}`);
});

test('chaque repère de l’histoire tombe dans une salle, les pieds au sol', () => {
  for (const [id, [x, y, z]] of Object.entries(P.LIEUX)) {
    if (id === 'parvis') continue;
    const s = P.salleA(x, y, z, { monte: id === 'monteHaut' ? P.YA : P.YB, verre: P.YB });
    assert.ok(s, id);
    assert.ok(Math.abs(P.solDe(s, x, z, { monte: P.YA, verre: P.YB }) - y) < 0.5, `${id} : sol à ${P.solDe(s, x, z, e)}`);
  }
});
