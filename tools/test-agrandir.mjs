// Agrandissement (client/src/render/agrandir.js) : le noyau, refait en JS, garde les aplats et ne déborde pas.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const src = fs.readFileSync(new URL('../client/src/render/agrandir.js', import.meta.url), 'utf8');
const { RECONSTRUIRE } = await import('../client/src/render/agrandir.js');
test('le nom des arguments des macros ne peut pas remplacer un .x ou un .y du shader', () => {
  for (const [, args] of RECONSTRUIRE.matchAll(/#define \w+\(([^)]*)\)/g)) for (const a of args.split(',')) assert.match(a.trim(), /_$/);
});
test('les poids des douze lectures ne s’annulent jamais (pas de pixel blanc ou noir)', () => {
  const b = Number(/exp\(-([\d.]+) \* r2\)/.exec(src)[1]), [ks, kl] = /vec2 k = vec2\(1\.0 \+ ([\d.]+) \* a, 1\.0 - ([\d.]+) \* a\)/.exec(src).slice(1).map(Number), T = [[0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2]];
  let min = 9; for (let fx = 0; fx < 1; fx += 0.05) for (let fy = 0; fy < 1; fy += 0.05) for (let an = 0; an < Math.PI; an += 0.2) for (const a of [0, 0.5, 1]) { let s = 0; for (const [i, j] of T) { const x = i - fx, y = j - fy, u = (x * Math.cos(an) + y * Math.sin(an)) * (1 + ks * a), v = (-x * Math.sin(an) + y * Math.cos(an)) * (1 - kl * a), r = Math.min(4, u * u + v * v); s += (1 - r) * Math.exp(-b * r); } min = Math.min(min, s); }
  assert.ok(min > 0.3, `somme minimale ${min}`);
});
