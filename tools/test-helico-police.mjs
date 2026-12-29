// Ronde de l'hélicoptère de police : continue, vitesse d'hélicoptère, posé au bon endroit. node --test tools/test-helico-police.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CYCLE, DEPART, FIN, piste } from '../client/src/world/rondePoliceTrace.js';
import { PLACES, Y } from '../shared/bron.js';
import { genreDe } from '../shared/missiles.js';
const base = [PLACES['police-ronde'][0], Y, PLACES['police-ronde'][1]];
test('au sol avant le départ et après le retour, sans saut entre deux cycles', () => {
  for (const t of [0, DEPART - 1, FIN + 1, CYCLE - 0.01, CYCLE]) { const p = piste(t, base, [0, 0, 0]); assert.ok(Math.hypot(p[0] - base[0], p[1] - base[1], p[2] - base[2]) < 0.01, `t=${t}`); }
});
test('jamais plus de 85 m/s, et il survole vraiment Lyon', () => {
  let a = piste(0, base, [0, 0, 0]), ville = 0, vmax = 0;
  for (let t = 0.5; t < CYCLE; t += 0.5) { const b = piste(t, base, [0, 0, 0]), v = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.5; vmax = Math.max(vmax, v); if (Math.hypot(b[0], b[2]) < 2500) ville += 0.5; a = b; }
  assert.ok(vmax < 85, `vmax ${vmax}`); assert.ok(ville > 280, `${ville} s sur la ville`);
});
test('l’hélicoptère de police n’a pas de missiles', () => assert.equal(genreDe(3), null));
