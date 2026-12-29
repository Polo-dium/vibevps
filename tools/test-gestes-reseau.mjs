// Gestes et projecteur vus des autres — node --test tools/test-gestes-reseau.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { COUP, RECHARGE, TOUR, TOURS_RESEAU, codeGeste, codePhare, geValide, lireGeste, lirePhare } from '../shared/gestes-reseau.js';
import { ligneEtat } from '../server/src/etats.js';
test('un geste tient dans un entier et revient entier', () => {
  for (const [g, d, n] of [[RECHARGE, 21, 1], [RECHARGE, 118, 3], [COUP, 6, 0], [COUP, 34, 2], [TOUR, 4, 1]]) { const c = codeGeste(g, d, n); assert.deepEqual(lireGeste(c), { genre: g, detail: d, n }); assert.equal(geValide(c), c); }
  for (const x of [0, -3, 5, 6, 7, 4096, 1e9, 'x', null, undefined, NaN]) assert.equal(geValide(x), 0, String(x));
  assert.notEqual(codeGeste(COUP, 2, 1), codeGeste(COUP, 2, 2));
});
test('rien sur le réseau quand les mains ne font rien', () => {
  const e = { p: [1, 2, 3], ry: 0, m: 0, wpn: 3 }; assert.equal(JSON.parse(ligneEtat('a', e)).length, 13); assert.equal(JSON.parse(ligneEtat('a', { ...e, ge: 9 })).at(-1), 9); assert.equal(JSON.parse(ligneEtat('a', { ...e, ge: 9 })).length, 23);
});
test('le projecteur : à moins d’un degré près', () => {
  for (let i = 0; i < 200; i++) { const a = i * 1.7, s = -1.5 + (i % 30) / 20, d = { x: Math.sin(a) * Math.cos(s), y: Math.sin(s), z: Math.cos(a) * Math.cos(s) }, c = codePhare(i % 2, i % 3 === 0, d), R = lirePhare(c); assert.ok(c >= 0 && c <= 0xffffff); assert.equal(R.on, !!(i % 2)); assert.equal(R.sirene, i % 3 === 0); assert.ok(R.d.x * d.x + R.d.y * d.y + R.d.z * d.z > Math.cos(0.0175)); }
});
test('chaque tour de couteau du jeu a son rang', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../client/src/player/jeuCouteau.js', import.meta.url), 'utf8'); const corps = src.slice(src.indexOf('export const TOURS'), src.indexOf('export const JOUABLES'));
  for (const [id, l] of Object.entries(TOURS_RESEAU)) { const bloc = corps.slice(corps.indexOf(`  ${id}: {`), corps.indexOf('\n  },', corps.indexOf(`  ${id}: {`))); assert.deepEqual([...bloc.matchAll(/^    (\w+): \{ d:/gm)].map((m) => m[1]).sort(), [...l].sort(), id); }
});
