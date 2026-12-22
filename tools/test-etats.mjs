import test from 'node:test';
import assert from 'node:assert/strict';
import { ligneEtat, texteLigne, messageZone, NEAR } from '../server/src/etats.js';

const base = { p: [1.234, 2, -3.456], ry: 0.12345, m: 1 };
// Lecture du client (remotes.js) : tout champ absent vaut 0
const lire = (txt) => { const [id, x, y, z, ry, m, veh = 0, vry = 0, mus = 0, vpx = 0, vrz = 0, vjet = 0, wpn = 0, cr = 0, pk = 0, ln = 0, eq = 0, vt = 0, vc = 0] = JSON.parse(txt); return { id, x, y, z, ry, m, veh, vry, mus, vpx, vrz, vjet, wpn, cr, pk, ln, eq, vt, vc }; };

test('à pied : ligne courte, relue à l’identique', () => {
  assert.equal(ligneEtat('ab', base), '["ab",1.23,2,-3.46,0.123,1]');
  assert.equal(lire(ligneEtat('ab', { ...base, m: 0 })).m, 0);
});
test('tous les champs arrivent, à leur place', () => {
  const e = { ...base, veh: 1, vry: 1.5, mus: 7, vpx: 0.1, vrz: -0.2, vjet: 1, wpn: 3, cr: 1, pk: 2, ln: -4, eq: 16, vt: 5, vc: 0xff00aa };
  const r = lire(ligneEtat('x', e));
  for (const k of Object.keys(e)) if (!['p', 'ry'].includes(k)) assert.equal(r[k], e[k], k);
});
test('un champ du milieu survit aux zéros de fin', () => {
  assert.equal(lire(ligneEtat('x', { ...base, wpn: 9 })).wpn, 9);
  assert.equal(texteLigne(['b', 0, 0, 0, 0, 0, 0, 0]), '["b",0,0,0,0,0]');
});
test('zones : proches et changés d’abord, tout le monde au tour lent', () => {
  const l = [
    { x: 0, z: 0, frais: true, txt: '["a",0,0,0,0,0]' },
    { x: 5, z: 0, frais: false, txt: '["b",5,0,0,0,0]' },
    { x: NEAR + 1, z: 0, frais: true, txt: '["c",221,0,0,0,0]' },
  ];
  const ids = (m) => JSON.parse(m).s.map((r) => r[0]).join('');
  assert.equal(ids(messageZone(l, 0, 0, false)), 'a');
  assert.equal(ids(messageZone(l, 0, 0, true)), 'abc');
  assert.equal(messageZone([l[1]], 0, 0, false), null);
});
