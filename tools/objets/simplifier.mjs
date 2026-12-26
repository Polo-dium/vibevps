// Second allègement (tools/objets/cuire.py) : meshoptimizer ferme les pièces séparées et jette ce qui devient plus
// petit que l'erreur permise, là où les quadriques seules s'arrêtaient à 45 000 triangles. entrée / sortie : fichiers bruts.
import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const [, , lib, dos, but] = process.argv, { MeshoptSimplifier: S } = await import(pathToFileURL(lib)); await S.ready; S.useExperimentalFeatures = true;
const lire = (n, T) => { const b = fs.readFileSync(`${dos}/${n}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const P = lire('p.f32', Float32Array), I = lire('i.u32', Uint32Array), N = lire('n.f32', Float32Array);
const drap = ['Prune', 'Permissive']; let [i, e] = S.simplifyWithAttributes(I, P, 3, N, 3, [0.02, 0.02, 0.02], null, Number(but) * 3, 0.06, drap);
if (i.length > Number(but) * 3.6) [i, e] = S.simplify(i, P, 3, Number(but) * 3, 0.2, drap);
fs.writeFileSync(`${dos}/o.u32`, Buffer.from(i.buffer, i.byteOffset, i.byteLength)); console.log('meshopt', I.length / 3, '→', i.length / 3, 'erreur', e.toFixed(4));
