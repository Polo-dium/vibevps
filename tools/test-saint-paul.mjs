// Gare Saint-Paul, maison de 1516 et eaux du bord : sur la vraie carte si elle est là
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { marquerSaintPaul } from '../client/src/world/saintPaul.js';
import { completerEaux } from '../client/src/world/eauxBord.js';
import { rescaleOsm } from '../shared/osmScale.js';

const CARTE = 'client/public/lyon-osm.json', lire = () => { const d = JSON.parse(fs.readFileSync(CARTE, 'utf8')); rescaleOsm(d); return d; };
const sans = { skip: !fs.existsSync(CARTE) };

test('les deux emprises sont retrouvées, le hall traverse le bâtiment', sans, () => {
  const S = marquerSaintPaul(lire()), G = S.gare;
  assert.ok(G && S.maison, 'gare et maison');
  assert.ok(Math.abs(G.L - 28.5) < 1 && Math.abs(S.maison.L - 5.1) < 0.5);
  assert.ok(S.maison.b.nu && !S.maison.b.monument);
  assert.ok(G.fond && G.auFond(2.5) < -20 && G.auFond(2.5) > -30, 'sortie côté trains');
  // du perron au quai, on reste sur le plancher
  for (let v = -1; v > G.auFond(2.5) + 0.2; v -= 0.5) assert.ok(G.zone(2.5, v) > 0, 'v = ' + v);
  const [x, z] = G.monde(0, -5); assert.ok(G.dedans(x, z));
  assert.ok(G.abaisse(x, z, 9) < G.sol, 'le sol de la ville passe sous le hall');
  assert.equal(G.abaisse(...G.monde(0, 20), 4), 4, 'la place ne bouge pas');
  const [u, v] = G.local(...G.monde(3, -7)); assert.ok(Math.abs(u - 3) < 1e-6 && Math.abs(v + 7) < 1e-6);
});

test('carte sans Saint-Paul : rien ne casse', () => {
  const S = marquerSaintPaul({ buildings: [{ p: [0, 0, 10, 0, 10, 10, 0, 10] }] });
  assert.equal(S.gare, null); assert.equal(S.maison, null);
});

test('les fleuves touchent le bord de la carte', sans, () => {
  const d = lire(), n = d.waterPolys?.length; if (Math.round(d.bound) !== 3470 || !n) return; completerEaux(d);
  assert.equal(d.waterPolys.length, n + 3); completerEaux(d); assert.equal(d.waterPolys.length, n + 3, 'une seule fois');
});

test('couronne : fichiers présents et cohérents', () => {
  const D = JSON.parse(fs.readFileSync('client/public/couronne/couronne.json', 'utf8'));
  assert.ok(D.routes.length > 30000);
  assert.ok(fs.statSync('client/public/couronne/bati.bin').size > 1e6);
});
