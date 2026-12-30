// Étages, murs et années des immeubles (world/immeubles.js) : lecture du fichier et règles.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { hauteurEtage, lireImmeubles, marquerImmeubles, residence } from '../client/src/world/immeubles.js';
const lire = (p) => { const b = fs.readFileSync(new URL(p, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
test('le fichier se lit, valeurs dans les bornes', () => {
  const M = lireImmeubles(lire('../client/public/immeubles-v1.bin')); assert.ok(M.size > 15000);
  let etg = 0; for (const [e, m, an, u] of M.values()) { if (e) etg++; assert.ok(e <= 60 && m <= 9 && (an === 0 || (an > 1780 && an < 2036)) && u <= 7); } assert.ok(etg > 15000);
});
test('hauteur d’étage : la vraie quand elle tient debout, sinon celle de l’époque', () => {
  assert.equal(hauteurEtage({ etg: 6 }, 24), 4); assert.equal(hauteurEtage({ etg: 2, an: 1880 }, 24), 3.5); assert.equal(hauteurEtage({ etg: 30, an: 1970 }, 24), 2.85); assert.equal(hauteurEtage({}, 24), 3); assert.equal(hauteurEtage({ y: 1990 }, 20), 2.85);
});
test('résidences : logements d’après-guerre, jamais dans le secteur sauvegardé ni en pierre', () => {
  const b = { us: 1, an: 1965, mur: 3 }; assert.equal(residence(b, 20, false), 1); assert.equal(residence(b, 20, true), 0); assert.equal(residence({ ...b, mur: 0 }, 20, false, true), 0); assert.equal(residence(b, 20, false, true), 1); assert.equal(residence({ ...b, mur: 1 }, 20, false), 0); assert.equal(residence({ ...b, an: 2010 }, 20, false), 3); assert.equal(residence({ ...b, us: 2 }, 20, false), 0); assert.equal(residence({ ...b, an: 1900 }, 20, false), 0);
});
test('les immeubles de la carte sont retrouvés', { skip: !fs.existsSync(new URL('../client/public/lyon-osm.json', import.meta.url)) }, async () => {
  const d = JSON.parse(fs.readFileSync(new URL('../client/public/lyon-osm.json', import.meta.url))); const { rescaleOsm } = await import('../shared/osmScale.js'); const { MAP_SCALE, MAP_HSCALE } = await import('../shared/quartiers.js'); rescaleOsm(d, MAP_SCALE, MAP_HSCALE);
  const n = marquerImmeubles(d.buildings, lireImmeubles(lire('../client/public/immeubles-v1.bin'))); assert.ok(n > 15000, `${n} retrouvés`);
});
