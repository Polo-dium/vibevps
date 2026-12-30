// Vol rapide et haut (player/vol.js, world/hauteur.js, world/culling.js) — node --test tools/test-vol.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import * as V from '../client/src/player/vol.js'; import { indigo, meteoEnBas, cielDuMoment } from '../client/src/world/hauteur.js';
import { chargeG } from '../client/src/player/chargeG.js';
const monter = (h, gaz, s) => { let v = 0; for (let t = 0; t < s; t += 1 / 60) { const c = V.visee(gaz, h); v += c > v ? Math.min((c - v) * (1 - Math.exp(-1.05 / 60)), V.poussee(v, gaz) / 60) : (c - v) * (1 - Math.exp(-0.42 / 60)); } return v; };
test('vitesse maximale : 1 390 km/h en bas, 1 912 en haut', () => { assert.ok(Math.abs(V.pointe(0) * 3.6 - 1390) < 3); assert.ok(Math.abs(V.pointe(12000) * 3.6 - 1912) < 3); assert.ok(V.mach(V.pointe(0), 0) > 1.1 && V.mach(V.pointe(11000), 11000) > 1.75); });
test('sans postcombustion on reste sous le mur du son', () => { for (const h of [0, 5000, 11000]) assert.ok(V.mach(V.visee(V.RAFALE.SEC, h), h) < 1); assert.ok(V.visee(0, 0) === 0); });
test('Mach 1 en moins de 15 s, pas en une seconde', () => { assert.ok(V.mach(monter(0, 1, 15), 0) > 1); assert.ok(monter(0, 1, 1) < 100); assert.ok(monter(0, 1, 60) > V.pointe(0) * 0.98); });
test('manche au ventre : 12 G au plus, quelle que soit la vitesse', () => { const max = chargeG(1, 1.5, 280); assert.ok(max > 11.8 && max < 12.2, max); for (let v = 220; v < 540; v += 20) assert.ok(chargeG(1, 1.5 * V.autorite(v), v) <= max + 1e-6); });
test('à Mach 1, aucun pas de collision ne dépasse 2,6 m (à 60 images/s)', () => { assert.ok(531 / 60 / V.pas(531 / 60) <= 2.6); assert.equal(V.pas(1), 1); });
test('haute altitude : le ciel fonce, la météo reste en bas', () => { assert.equal(indigo(1000), 0); assert.ok(indigo(15000) > 0.7); assert.equal(meteoEnBas(0), 1); assert.equal(meteoEnBas(1), 0); assert.equal(meteoEnBas(undefined), 1); });
test('l’avion qu’on pilote n’est jamais masqué par l’altitude', async () => { const { ecartHauteur } = await import('../client/src/world/culling.js'); assert.equal(ecartHauteur(900, 930, 931), 1); assert.equal(ecartHauteur(0, 930, 0), 0); assert.equal(ecartHauteur(900, 930, 30), 900); });

test('en altitude, la vraie ville se referme : rien au-dessus de la portée', async () => {
  const { porteeAuSol } = await import('../client/src/render/instlod.js');
  assert.equal(porteeAuSol(1000, 0), 1000); assert.ok(Math.abs(porteeAuSol(1000, 600) - 800) < 1e-6); assert.equal(porteeAuSol(1000, 2700), 0);
});

test('patrouille : tous les 3 ou 4 jours, tracé sans saut, bang après le passage', async () => {
  const { rondeA, poseRonde, poseFond, emission, RONDE, FOND } = await import('../client/src/world/patrouilleTrace.js');
  const J = 600000, jours = []; for (let n = 0; n < 70; n++) if (rondeA((n + RONDE.phase) * J + 1000) != null) jours.push(n);
  const ecarts = jours.slice(1).map((n, i) => n - jours[i]); assert.ok(ecarts.length > 15 && ecarts.every((e) => e === 3 || e === 4));
  let a = poseRonde(0); for (let s = 0.05; s < RONDE.duree; s += 0.05) { const b = poseRonde(s); assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[2] - a[2]) - RONDE.v * 0.05) < 0.5, `saut à ${s}`); a = b; }
  const passe = FOND.long / FOND.v, pose = (s, o) => poseFond(s, 1, o); assert.equal(emission(pose, passe, 40, 2, 0), null); // au-dessus de nous : encore rien
  const e = emission(pose, passe + 0.6, 40, 2, 0); assert.ok(e && e.d < 400);
});

test('nuages en volume : bruits sans couture, contrastés, couverture bien étalée', async () => {
  const { cuire } = await import('../client/src/world/nuagesBruit.js'); const f = cuire(24, 64); let r; do r = f.next(); while (!r.done); const { V, W, n, m } = r.value;
  const v = (i, j, k, c) => V[(((k % n) * n + (j % n)) * n + (i % n)) * 2 + c]; let couture = 0, dedans = 0, mn = 255, mx = 0;
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) { couture += Math.abs(v(n - 1, j, k, 0) - v(0, j, k, 0)); dedans += Math.abs(v(11, j, k, 0) - v(12, j, k, 0)); for (let i = 0; i < n; i++) { mn = Math.min(mn, v(i, j, k, 0)); mx = Math.max(mx, v(i, j, k, 0)); } }
  assert.ok(couture < dedans * 1.5, `couture ${couture} / ${dedans}`); assert.ok(mx - mn > 200);
  let s = 0; for (let i = 0; i < m * m; i++) s += W[i * 4]; const moy = s / (m * m); assert.ok(moy > 118 && moy < 138, `${moy}`); // (un rang : la moitié du ciel au-dessus de la moitié)
});

test('air : le sol se voile avec la distance, un sommet se voit de plus loin que la plaine', async () => {
  const { airK } = await import('../client/src/render/air.js');
  assert.ok(airK(5000, 3000, 0) < 0.1); assert.ok(airK(60000, 3000, 0) > 0.6); assert.ok(airK(120000, 10000, 4700) < airK(120000, 10000, 0) - 0.2);
});

test('au-dessus de 620 m de Lyon, plus rien de la vraie ville', async () => {
  const { porteeAuSol, hauteurComptee } = await import('../client/src/render/instlod.js');
  assert.equal(hauteurComptee(120), 120); assert.ok(porteeAuSol(1000, hauteurComptee(400)) > 700); assert.equal(porteeAuSol(1000, hauteurComptee(640)), 0);
});

test('la foudre de Louis XIV est reliée : une copie du contexte lit onRoi sur le vrai', async () => {
  const fs = await import('node:fs'); for (const f of ['utils.js', 'cityReal.js']) { const s = fs.readFileSync(new URL(`../client/src/world/${f}`, import.meta.url), 'utf8'); for (const m of s.matchAll(/^ {4}\.\.\.ctx,\n(.*\n)?(.*\n)?(.*\n)?/gm)) assert.match(m[0], /get onRoi/, f); }
});

test('ciel de beau temps : un moment sur deux sans nuage, jamais de saut, le même pour tous', () => {
  const t0 = 1.8e12, L = 540000; let vide = 0, n = 0; for (let i = 0; i < 4000; i++) { n++; if (cielDuMoment(t0 + i * L + L * 0.6) === 0) vide++; } assert.ok(Math.abs(vide / n - 0.5) < 0.04, `${vide / n}`);
  let a = cielDuMoment(t0); for (let s = 1; s < 7200; s++) { const b = cielDuMoment(t0 + s * 1000); assert.ok(Math.abs(b - a) < 0.01 && b >= 0 && b <= 0.34); a = b; }
});
