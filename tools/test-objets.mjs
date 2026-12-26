// Objets importés du fort (client/public/objets, tools/objets/cuire.py) : fichiers lisibles, légers, à leur taille réelle.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
const D = path.join(import.meta.dirname, '../client/public/objets'), src = fs.readFileSync(path.join(import.meta.dirname, '../client/src/world/fort/objets.js'), 'utf8');
// (lireObjets seul : le module entier demande three.js et le navigateur)
const lireObjets = new Function(`${src.slice(src.indexOf('export function lireObjets'), src.indexOf('export function meublerObjets')).replace('export ', '')}; return lireObjets;`)();
const TAILLE = { lit: [2.3, 0.9], radio: [1.35, 2.3], table: [0.9, 0.9], leve: [1.3, 1.15], servante: [0.6, 1.05], moteur: [1.2, 0.85] };
for (const lot of ['infirmerie', 'atelier']) test(`lot ${lot}`, () => {
  const b = fs.readFileSync(`${D}/${lot}.bin`), R = lireObjets(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); let tri = 0;
  for (const [nom, f] of Object.entries(R)) {
    const n = f.p.length / 3, lo = [9, 9, 9], hi = [-9, -9, -9]; tri += f.i.length / 3; assert.equal(f.i.length % 3, 0); assert.ok(f.i.every((v) => v < n)); assert.equal(f.n.length, n * 4); assert.equal(f.uv.length, n * 2);
    f.p.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); assert.ok(Math.abs(lo[1]) < 0.01, `${nom} posé au sol`); assert.ok(Math.abs(hi[0] - lo[0] - TAILLE[nom][0]) < 0.08 && Math.abs(hi[1] - TAILLE[nom][1]) < 0.08, `${nom} ${hi}`);
    let nul = 0; for (let i = 0; i < n; i++) if (Math.hypot(f.n[i * 4], f.n[i * 4 + 1], f.n[i * 4 + 2]) < 60) nul++; assert.equal(nul, 0, `${nom} : normales nulles (écran noir au palier Élevé)`);
  }
  assert.ok(tri < 18000, String(tri)); assert.ok(b.length + fs.statSync(`${D}/${lot}.webp`).size < 1e6);
});
test('crédit CC BY', () => { assert.match(fs.readFileSync(`${D}/SOURCES.md`, 'utf8'), /NVIDIA[\s\S]*CC BY 4\.0[\s\S]*Modifiés/); assert.match(fs.readFileSync(path.join(D, '../../src/ui/map.js'), 'utf8'), /NVIDIA SimReady, CC BY 4\.0/); });
