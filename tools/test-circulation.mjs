import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { profilRue, feu, doitSArreter, vitesseSure, trajetsEnConflit } from '../client/src/world/reglesTrafic.js';

test('Largeur libre : on ne se croise pas dans une ruelle, les axes vont plus vite', () => {
  assert.equal(profilRue(3.5, false, 5.5).alterne, true);
  assert.equal(profilRue(5.6, false, 5.5).alterne, false);
  assert.equal(profilRue(3.2, true, 5.5).alterne, false); // sens unique : personne en face
  const r = profilRue(3.5, false), m = profilRue(5.6, false), a = profilRue(9, false, 8);
  assert.ok(r.v < m.v && m.v < a.v && r.densite < m.densite && m.densite < a.densite);
});
test('Feux : phases opposées jamais vertes ensemble, arrêt au rouge', () => {
  for (let t = 0; t < 40000; t += 100) assert.ok(!(feu(0, t) === 'vert' && feu(0.5, t) !== 'rouge'));
  assert.equal(doitSArreter('rouge', 5, 8), true);
  assert.equal(doitSArreter('orange', 2, 10), false); // trop tard pour piler
  assert.equal(doitSArreter('orange', 20, 10), true);
  assert.equal(vitesseSure(0), 0);
});
test('Carrefour : deux trajets qui se coupent se gênent, deux parallèles non', () => {
  const l = (f) => Array.from({ length: 9 }, (_, i) => f(i * 2 - 8));
  assert.ok(trajetsEnConflit(l((t) => [t, 0]), l((t) => [0, t])));
  assert.ok(!trajetsEnConflit(l((t) => [t, 0]), l((t) => [t, 3.4])));
});
const carte = new URL('../client/public/lyon-osm.json', import.meta.url);
test('Vraie carte : le trafic ne se rentre pas dedans et épargne le piéton', { skip: !existsSync(carte) }, () => {
  for (const palier of ['moyen', 'bas']) {
    const r = JSON.parse(execFileSync('node', ['tools/banc-circulation.mjs', '--duree=90', `--palier=${palier}`], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }));
    assert.ok(r['collisions entre voitures / min'] < 2, `${palier} : ${r['collisions entre voitures / min']} collisions / min`);
    assert.equal(r['piéton immobile écrasé / min'], 0);
    assert.equal(r['arrêts de plus de 45 s'], 0);
  }
});
