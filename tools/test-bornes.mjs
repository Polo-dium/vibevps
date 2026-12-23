// Bornes intégrées : labyrinthe entièrement mangeable, un appui au doigt = UN
// évènement clavier (compté deux fois, un quart de tour devenait un demi-tour).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const lire = (f) => fs.readFileSync(new URL(`../client/src/games/${f}`, import.meta.url), 'utf8');
test('Pac-Man : toutes les pastilles sont atteignables', () => {
  const M = eval(lire('builtin/pacman.js').match(/var MAZE = (\[[\s\S]*?\]);/)[1]), W = 19;
  assert.ok(M.every((l) => l.length === W));
  const vu = new Set(), f = [[9, 15]];
  while (f.length) { const [x, y] = f.pop(), c = (x + W) % W, k = `${c},${y}`; if (vu.has(k) || y < 0 || y >= M.length || '#=G'.includes(M[y][c])) continue; vu.add(k); f.push([c + 1, y], [c - 1, y], [c, y + 1], [c, y - 1]); }
  M.forEach((l, y) => [...l].forEach((ch, x) => { if (ch === '.' || ch === 'o') assert.ok(vu.has(`${x},${y}`), `${x},${y}`); }));
});
test('manette tactile : un seul envoi par appui', () => {
  const s = lire('shell.js'), pont = s.slice(s.indexOf('function withKeyBridge'), s.indexOf("window.addEventListener('message'"));
  assert.equal(pont.match(/dispatchEvent/g).length, 1);
});
test('Tetris : quatre quarts de tour distincts reviennent au départ', () => {
  const rot = eval(`(${lire('builtin/tetris.js').match(/function rotMat\(m\)\{[\s\S]*?\n  \}/)[0]})`), T = [[0, 1, 0], [1, 1, 1], [0, 0, 0]];
  let m = T; const vus = new Set();
  for (let i = 0; i < 4; i++) { m = rot(m); vus.add(JSON.stringify(m)); }
  assert.equal(vus.size, 4); assert.deepEqual(m, T);
});
