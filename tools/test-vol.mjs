// Vol rapide et haut (player/vol.js, world/hauteur.js, world/culling.js) — node --test tools/test-vol.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as V from '../client/src/player/vol.js'; import { indigo, meteoEnBas } from '../client/src/world/hauteur.js';
import { chargeG } from '../client/src/player/chargeG.js';
const monter = (h, gaz, s) => { let v = 0; for (let t = 0; t < s; t += 1 / 60) { const c = V.visee(gaz, h); v += c > v ? Math.min((c - v) * (1 - Math.exp(-1.05 / 60)), V.poussee(v, gaz) / 60) : (c - v) * (1 - Math.exp(-0.42 / 60)); } return v; };
test('vitesse maximale : 1 390 km/h en bas, 1 912 en haut', () => { assert.ok(Math.abs(V.pointe(0) * 3.6 - 1390) < 3); assert.ok(Math.abs(V.pointe(12000) * 3.6 - 1912) < 3); assert.ok(V.mach(V.pointe(0), 0) > 1.1 && V.mach(V.pointe(11000), 11000) > 1.75); });
test('sans postcombustion on reste sous le mur du son', () => { for (const h of [0, 5000, 11000]) assert.ok(V.mach(V.visee(V.RAFALE.SEC, h), h) < 1); assert.ok(V.visee(0, 0) === 0); });
test('Mach 1 en moins de 15 s, pas en une seconde', () => { assert.ok(V.mach(monter(0, 1, 15), 0) > 1); assert.ok(monter(0, 1, 1) < 100); assert.ok(monter(0, 1, 60) > V.pointe(0) * 0.98); });
test('manche au ventre : la charge ne dépasse jamais celle de 790 km/h', () => { const max = chargeG(1, 1.5, 220); for (let v = 220; v < 540; v += 20) assert.ok(chargeG(1, 1.5 * V.autorite(v), v) <= max + 1e-6); });
test('à Mach 1, aucun pas de collision ne dépasse 2,6 m (à 60 images/s)', () => { assert.ok(531 / 60 / V.pas(531 / 60) <= 2.6); assert.equal(V.pas(1), 1); });
test('haute altitude : le ciel fonce, la météo reste en bas', () => { assert.equal(indigo(1000), 0); assert.ok(indigo(15000) > 0.7); assert.equal(meteoEnBas(0), 1); assert.equal(meteoEnBas(1), 0); assert.equal(meteoEnBas(undefined), 1); });
test('l’avion qu’on pilote n’est jamais masqué par l’altitude', async () => { const { ecartHauteur } = await import('../client/src/world/culling.js'); assert.equal(ecartHauteur(900, 930, 931), 1); assert.equal(ecartHauteur(0, 930, 0), 0); assert.equal(ecartHauteur(900, 930, 30), 900); });
