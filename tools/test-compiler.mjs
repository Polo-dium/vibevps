// Mettre à jour le jeu sans rien casser chez ceux qui jouent : dossiers échangés, ancien code gardé, chargements repris.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { GARDE, echanger, garderAncien } from './compiler.mjs'; import { garder, reessayer } from '../client/src/render/reessai.js';
test('le code d’hier reste servi, celui d’il y a dix jours s’en va, le neuf n’est jamais écrasé', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-')), A = path.join(d, 'dist'), N = path.join(d, 'dist-neuf'), ecrit = (f, t, age = 0) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); const m = (Date.now() - age) / 1000; fs.utimesSync(f, m, m); };
  ecrit(path.join(A, 'assets/main-a.js'), 'hier', 86400e3); ecrit(path.join(A, 'assets/vieux.js'), 'x', GARDE + 3 * 86400e3); ecrit(path.join(A, 'assets/commun.js'), 'ancien'); ecrit(path.join(A, 'index.html'), 'ancien'); ecrit(path.join(N, 'assets/commun.js'), 'neuf'); ecrit(path.join(N, 'index.html'), 'neuf');
  assert.equal(garderAncien(A, N), 1); echanger(A, N); const lit = (f) => fs.readFileSync(path.join(A, f), 'utf8');
  assert.equal(lit('index.html'), 'neuf'); assert.equal(lit('assets/commun.js'), 'neuf'); assert.equal(lit('assets/main-a.js'), 'hier'); assert.ok(!fs.existsSync(path.join(A, 'assets/vieux.js'))); assert.deepEqual(fs.readdirSync(d), ['dist']); fs.rmSync(d, { recursive: true });
});
test('un modèle raté est redemandé ; un échec définitif n’est pas retenu', async () => {
  let n = 0; assert.equal(await reessayer(async () => { if (++n < 3) throw Error('502'); return 'là'; }, [1, 1, 1]), 'là'); assert.equal(n, 3);
  const M = new Map(); let k = 0; const f = () => garder(M, 'a', async () => { if (++k === 1) throw Error('raté'); return k; }); await assert.rejects(f()); await new Promise((r) => setTimeout(r, 5)); assert.equal(await f(), 2); assert.equal(await f(), 2);
});
