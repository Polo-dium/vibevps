// Carrière de Couzon : relief LiDAR, bloc, fissure et parois (node --test tools/test-couzon.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decoderCouzon, dresserParoi, RECT } from '../client/src/world/couzonRelief.js';
import { creerRelief } from '../client/src/world/orRelief.js';

const b = fs.readFileSync(new URL('../client/public/couzon.bin', import.meta.url));
const C = decoderCouzon(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const F = dresserParoi(C.lire, C.falaise, { m: 64 }), B = dresserParoi(C.lire, C.bloc, { ferme: true, m: 40, estBloc: true });

test('le bloc tient debout : ~30 m de haut, 28 × 16 m, détaché de la falaise', () => {
  const xs = C.bloc.map((p) => p[0]), zs = C.bloc.map((p) => p[1]);
  const l = Math.max(...zs) - Math.min(...zs), w = Math.max(...xs) - Math.min(...xs), haut = C.lire(2264, -1712) - C.lire(2284, -1712);
  assert.ok(l > 26 && l < 32 && w > 14 && w < 20, `${l} × ${w}`);
  assert.ok(haut > 27 && haut < 34, `${haut} m`);
  for (let z = -1720; z <= -1702; z += 3) { // la fissure est ouverte sur toute la longueur du bloc
    let lo = 1e9; for (let x = 2253; x < 2262; x += 0.5) lo = Math.min(lo, C.lire(x, z));
    assert.ok(lo < 224, `fissure bouchée en z ${z} : ${lo}`);
  }
  assert.ok(C.surBloc(2267, -1710) && !C.surBloc(2257, -1710) && !C.surBloc(2290, -1710));
});
test('la falaise derrière lui fait deux fois sa hauteur', () => {
  const { S } = F.proche(2272, -1748), c = F.cadre(S);
  assert.ok(c.yt - c.yb > 50 && c.yt - c.yb < 70, `${c.yt - c.yb}`);
  assert.ok(c.nx > 0.7, 'elle regarde la Saône (est)');
});
test('parois : normales vers le vide, points finis, jamais repliées de plus d’un mètre', () => {
  for (const P of [F, B]) {
    assert.ok(P.pos.every(Number.isFinite) && P.coul.every(Number.isFinite));
    let mal = 0;
    for (let i = 0; i < P.n; i += 3) {
      const o = C.lire(P.cx[i] + P.nx[i] * 7, P.cz[i] + P.nz[i] * 7), d = C.lire(P.cx[i] - P.nx[i] * 5, P.cz[i] - P.nz[i] * 5);
      if (P === F ? o > d : o > P.yt[i] + 1 && P.nx[i] > -0.5 && P.nz[i] > -0.5) mal++; // (faces ouest et nord du bloc : la falaise est en face)
      for (const q of [0.2, 0.5, 0.8]) assert.ok(Math.abs(P.recul(i, P.yb[i] + (P.yt[i] - P.yb[i]) * q)) < 15);
    }
    assert.ok(mal < P.n / 60, `${mal} colonnes à l'envers`);
  }
});
test('le relief fin se raccorde sans marche à la grille de 10 m', () => {
  const n = 901, near = { n, res: 10, half: 4500, h: new Float32Array(n * n).fill(230) };
  const R = creerRelief(near, () => 230, [], { fin: C });
  assert.equal(R.H(RECT.x0 - 1, -1800), 230);
  assert.ok(Math.abs(R.H(RECT.x0 + 0.2, -1800) - 230) < 0.5);
  assert.ok(Math.abs(R.H(2267, -1710) - C.lire(2267, -1710)) < 1e-4);
});
