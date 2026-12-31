// COMPILER SANS COUPURE (31/12/2026) : `npm run build` vidait client/dist pendant ~20 s puis en changeait tous les noms
// de code ; qui jouait ou ouvrait la page à ce moment perdait des morceaux du jeu (personnages, mondes chargés à la
// demande). On compile À CÔTÉ, on garde le code des versions des 7 derniers jours, puis on échange les dossiers.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

export const GARDE = 7 * 86400e3;
/** déplace dans `neuf` le code de l'ancienne version encore utile ; rend le nombre de fichiers gardés */
export function garderAncien(ancien, neuf, maintenant = Date.now()) {
  const de = path.join(ancien, 'assets'), vers = path.join(neuf, 'assets'); if (!fs.existsSync(de) || !fs.existsSync(vers)) return 0; let n = 0;
  for (const f of fs.readdirSync(de)) { const a = path.join(de, f), b = path.join(vers, f), s = fs.statSync(a); if (!s.isFile() || fs.existsSync(b) || maintenant - s.mtimeMs > GARDE) continue; fs.copyFileSync(a, b); fs.utimesSync(b, s.atime, s.mtime); n++; }
  return n;
}
/** l'échange : deux renommages, puis l'ancien s'en va */
export function echanger(dist, neuf) {
  const vieux = `${dist}-vieux`; fs.rmSync(vieux, { recursive: true, force: true }); if (fs.existsSync(dist)) fs.renameSync(dist, vieux);
  try { fs.renameSync(neuf, dist); } catch (e) { if (fs.existsSync(vieux)) fs.renameSync(vieux, dist); throw e; } fs.rmSync(vieux, { recursive: true, force: true });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client'), dist = path.join(root, 'dist'), neuf = path.join(root, 'dist-neuf');
  const { build } = await import('vite'); let pret = false;
  try { await build({ root, build: { outDir: 'dist-neuf', emptyOutDir: true } }); console.log(`Code des versions précédentes gardé : ${garderAncien(dist, neuf)} fichiers`); pret = true; echanger(dist, neuf); }
  catch (e) { // plus de place pour deux copies ? on compile comme avant
    fs.rmSync(neuf, { recursive: true, force: true }); if (e?.code !== 'ENOSPC' && !pret) { console.error(e); process.exit(1); }
    console.warn('Compilation directe :', e.message); await build({ root, build: { emptyOutDir: true } });
  }
}
