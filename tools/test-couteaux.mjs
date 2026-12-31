// Paire d'armes (player/paire.js), tours de couteau (player/jeuCouteau.js), volume des Rafale en ronde
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creerPaire } from '../client/src/player/paire.js';
import { volumeSurvol } from '../client/src/world/patrouilleTrace.js';

test('paire : on alterne entre deux armes, en prendre une autre remplace celle qu’on tient', () => {
  const p = creerPaire(null), sac = ['ak', 'pistolet', 'pompe', 'm4'];
  assert.equal(p.autre('ak', sac), 'pistolet'); p.prendre('pistolet'); assert.equal(p.autre('pistolet', sac), 'ak');
  p.prendre('pompe'); assert.deepEqual(p.ids, ['ak', 'pompe']); assert.equal(p.autre('pompe', sac), 'ak');
  p.prendre('ak'); p.prendre('m4'); assert.deepEqual(p.ids, ['m4', 'pompe']); assert.equal(p.autre('m4', sac), 'pompe');
});
test('paire gardée : illisible ou d’un autre compte, rien ne casse', () => {
  assert.deepEqual(creerPaire({ a: 1 }).ids, ['ak', 'pistolet']); assert.deepEqual(creerPaire([3, 'm4', 'm4']).ids, ['m4']);
  const p = creerPaire(['bazooka', 'lance']); assert.equal(p.autre('ak', ['ak', 'couteau']), 'couteau'); assert.equal(p.autre('ak', ['ak']), null);
});
test('les codes d’armes ne bougent pas : les nouvelles arrivent EN FIN', () => {
  const s = readFileSync(new URL('../client/src/player/weapon.js', import.meta.url), 'utf8'), l = [...s.slice(s.indexOf('export const WEAPON_IDS')).split('];')[0].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert.equal(l.indexOf('kar98ks'), 17); assert.deepEqual(l.slice(18), ['papillon', 'karambit', 'pistolet', 'pistil']);
});
test('tours de couteau : ils partent de la prise et y reviennent, sans saut', async () => {
  const { TOURS, poseTour } = await import('../client/src/player/jeuCouteau.js');
  const plat = (P) => [...P.p, ...P.r, P.main?.[1] ?? 0, P.index, P.h, Math.sin(P.theta), Math.sin(P.psi), Math.sin(P.phi) * Math.max(P.index, P.vol), Math.sin(P.retour)];
  for (const [id, l] of Object.entries(TOURS)) for (const nom of Object.keys(l)) {
    const fin = poseTour(id, nom, 1);
    for (const v of plat(fin)) assert.ok(Math.abs(v) < 0.02, `${id} ${nom} finit à ${v}`);
    assert.ok(Math.cos(fin.theta) > 0.99 && Math.cos(fin.psi) > 0.99, `${id} ${nom} reste plié`);
    if (!l[nom].hors) for (const v of plat(poseTour(id, nom, 0))) assert.ok(Math.abs(v) < 0.02);
    let av = plat(poseTour(id, nom, 0)); const pas = 1 / (l[nom].d * 120);
    for (let u = pas; u <= 1; u += pas) { const c = plat(poseTour(id, nom, u)); for (let i = 0; i < 9; i++) assert.ok(Math.abs(c[i] - av[i]) < 0.13, `${id} ${nom} saute à ${u.toFixed(2)} (${i} : ${av[i].toFixed(2)} → ${c[i].toFixed(2)})`); av = c; }
  }
});
test('Rafale en ronde : grondement léger au loin, qui monte tout près', () => {
  assert.ok(volumeSurvol(3000) < 0.05 && volumeSurvol(770) <= 0.1); assert.ok(volumeSurvol(320) > 0.4); assert.ok(volumeSurvol(300, true) === 1);
});
