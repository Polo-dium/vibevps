// Les bêtes : mêmes troupes chez tous, au bon endroit, au bon moment ; modèles sains. node --test tools/test-animaux.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { troupesDe, emploi, ESPECES, ROBES, TROUPES, CASE, distanceFuite, capLibre } from '../client/src/world/animaux/regles.js';
import { PATRONS, tailler, reperes } from '../client/src/world/animaux/modeles.js';

const plaine = { foret: 0, pre: 1, ville: 0, eau: 0, vigne: 0, roche: 0, neige: 0, pente: 0.05, alt: 300, pres_ville: true, pres_bois: true };
const recenser = (m, o = {}) => { const n = {}; for (let j = -15; j < 15; j++) for (let i = -15; i < 15; i++) for (const t of troupesDe(i, j, { milieu: () => m, ...o })) { n[t.genre] = (n[t.genre] ?? 0) + 1; } return n; };

test('mêmes troupes à chaque calcul, dans leur case', () => {
  for (let k = 0; k < 60; k++) { const a = troupesDe(k, -k * 3, { milieu: () => plaine }), b = troupesDe(k, -k * 3, { milieu: () => plaine }); assert.deepEqual(a, b); for (const t of a) { assert.equal(Math.floor(t.x / CASE), k); assert.equal(Math.floor(t.z / CASE), 0 - k * 3); } }
});
test('chacun son milieu', () => {
  const pre = recenser(plaine), bois = recenser({ ...plaine, pre: 0, foret: 1 }), haut = recenser({ ...plaine, pre: 1, alt: 2100, pente: 0.6, pres_ville: false, pres_bois: false }, { saison: 'ete', region: 'alpes' }), hiver = recenser({ ...plaine, alt: 1800, pente: 0.6, neige: 1, pres_bois: false, pres_ville: false }, { saison: 'hiver' });
  for (const g of ['vaches', 'moutons', 'cochons', 'chevreuils']) assert.ok(pre[g] > 20, g); assert.ok(!pre.chevres && recenser({ ...plaine, pente: 0.2, chevres: true }).chevres > 20, 'chèvres : Monts d’Or seulement'); assert.ok(!pre.chamois && !pre.sangliers && !pre.biches);
  for (const g of ['sangliers', 'biches']) assert.ok(bois[g] > 100, g); assert.ok(!bois.vaches && !bois.chamois);
  for (const g of ['chamois', 'bouquetins', 'marmottes']) assert.ok(haut[g] > 50, g);
  assert.ok(hiver.chamois > 100 && !hiver.marmottes && !hiver.vaches && !hiver.moutons, 'l’hiver : ni marmottes ni vaches dans la neige');
  assert.deepEqual(recenser({ ...plaine, eau: 1 }), {}); assert.deepEqual(recenser({ ...plaine, pre: 0, ville: 1 }), {});
});
test('races : charolaises en plaine, tarines et montbéliardes dans les Alpes ; petits au printemps', () => {
  const noms = new Set(), alp = new Set(); let petits = 0;
  for (let i = 0; i < 300; i++) { for (const t of troupesDe(i, 2, { milieu: () => plaine })) if (t.genre === 'vaches') t.betes.forEach((b) => noms.add(b.nom)); for (const t of troupesDe(i, 2, { milieu: () => plaine, region: 'alpes' })) if (t.genre === 'vaches') { assert.equal(new Set(t.betes.map((b) => b.robe)).size, 1, 'un troupeau, une race'); t.betes.forEach((b) => alp.add(`${b.nom}${b.robe}`)); } for (const t of troupesDe(i, 9, { milieu: () => ({ ...plaine, pre: 0, foret: 1 }), saison: 'printemps' })) petits += t.betes.filter((b) => b.petit).length; }
  assert.deepEqual([...noms], ['charolaise']); assert.equal(alp.size, 3); assert.ok(petits > 50);
});
test('emploi du temps : commun, borné au pré, plus couché la nuit', () => {
  const t = troupesDe(0, 0, { milieu: () => plaine })[0] ?? { x: 50, z: 80, r: 26, betes: [] }, T = { ...t, r: 26 }; let jour = 0, nuit = 0;
  for (let k = 0; k < 4000; k++) { const b = { nom: 'vache', graine: (k % 97) / 97 }, ms = k * 91357, e = emploi(T, b, ms); assert.deepEqual(e, emploi(T, b, ms)); assert.ok(Math.hypot(e.x - T.x, e.z - T.z) < T.r * 1.6); jour += e.fait === 'couche'; nuit += emploi(T, b, ms, true).fait === 'couche'; }
  assert.ok(nuit > jour * 1.6, `${jour} ${nuit}`);
});
test('fuite : à couvert on approche, en engin tout détale ; un chat supporte qu’on marche', () => {
  const B = ESPECES.biche; assert.ok(distanceFuite(B, { vitesse: 1, accroupi: true }) < 15 && distanceFuite(B, { vitesse: 5 }) > 50 && distanceFuite(B, { engin: true }) > 50);
  for (const n of ['mouton', 'vache', 'chevre', 'cochon']) assert.ok(distanceFuite(ESPECES[n], { accroupi: true, vitesse: 1 }) < 1 && distanceFuite(ESPECES[n], { vitesse: 0 }) < 2, `${n} : à portée de caresse`);
  assert.equal(distanceFuite(ESPECES.chat, { vitesse: 1.5 }), 0); assert.ok(distanceFuite(ESPECES.chat, { vitesse: 6 }) > 3); assert.equal(distanceFuite(ESPECES.chien, { engin: true }), 0);
});
test('contourner', () => { assert.equal(capLibre(0, 0, 0, 2, () => true), 0); assert.ok(Math.abs(capLibre(0, 0, 0, 2, (x) => Math.abs(x) > 0.5)) > 0.2); assert.equal(capLibre(0, 0, 0, 2, () => false), null); });
test('chaque espèce a modèle, robe et mœurs ; maillage sain, pieds au sol', () => {
  for (const g of Object.values(TROUPES)) for (let h = 0; h < 1; h += 0.05) for (const r of ['plaine', 'alpes']) { const [nom] = g.qui(0, h, r, 'ete'); assert.ok(PATRONS[nom] && ESPECES[nom] && ROBES[nom], nom); }
  for (const nom of Object.keys(PATRONS)) { const g = tailler(nom, 2), R = reperes(nom); let bas = 1e9, haut = -1e9, patte = 0; assert.ok(ESPECES[nom], nom);
    for (let v = 0; v < g.n; v++) { const y = g.pos[v * 3 + 1]; assert.ok(Number.isFinite(y)); bas = Math.min(bas, y); haut = Math.max(haut, y); patte += g.aP[v * 4 + 1] > 0.5; assert.ok(Math.hypot(g.nor[v * 3], g.nor[v * 3 + 1], g.nor[v * 3 + 2]) > 60, `${nom} normale`); }
    assert.ok(Math.abs(bas) < R.h * 0.12, `${nom} pieds à ${bas.toFixed(3)}`); assert.ok(haut > R.h * 0.95, nom); assert.ok(patte > 20, nom); assert.ok(g.idx.length / 3 < 4500, `${nom} ${g.idx.length / 3} triangles de loin`); }
});
