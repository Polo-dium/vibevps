// Le travail de sauvegardeBase.js, hors du fil du jeu (une base de quelques dizaines de Mo le bloquerait).
import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import Database from 'better-sqlite3';
import { aGarder, dateDe, nomDe } from '../../shared/sauvegardeBase.js';

const { base, dossier, maintenant } = workerData; const brut = path.join(dossier, 'en-cours.db'), menage = () => { for (const s of ['', '-wal', '-shm', '-journal']) fs.rmSync(brut + s, { force: true }); fs.rmSync(`${brut}.gz`, { force: true }); };
try {
  fs.mkdirSync(dossier, { recursive: true, mode: 0o700 }); menage();
  const taille = fs.statSync(base).size, d = fs.statfsSync(dossier), libre = d.bavail * d.bsize; if (libre < taille * 3 + 200e6) throw new Error(`disque presque plein (${Math.round(libre / 1e6)} Mo libres)`);
  // (VACUUM INTO : une seule lecture figée. `backup()` recommence à zéro à chaque écriture du jeu : il ne finissait jamais)
  const src = new Database(base, { readonly: true, fileMustExist: true }); try { src.prepare('VACUUM INTO ?').run(brut); } finally { src.close(); }
  const c = new Database(brut); let joueurs; try { const r = c.pragma('quick_check', { simple: true }); if (r !== 'ok') throw new Error(`copie illisible : ${r}`); joueurs = c.prepare('SELECT COUNT(*) n FROM players').get().n; c.pragma('journal_mode = DELETE'); } finally { c.close(); }
  await pipeline(fs.createReadStream(brut), zlib.createGzip({ level: 6 }), fs.createWriteStream(`${brut}.gz`, { mode: 0o600 }));
  const fichier = nomDe(maintenant); fs.renameSync(`${brut}.gz`, path.join(dossier, fichier)); const octets = fs.statSync(path.join(dossier, fichier)).size; menage();
  // le ménage, seulement une fois la nouvelle copie en place
  const l = fs.readdirSync(dossier), S = aGarder(l); for (const n of l) if (dateDe(n) != null && !S.has(n)) fs.rmSync(path.join(dossier, n), { force: true });
  parentPort.postMessage({ ok: true, fichier, octets, joueurs });
} catch (e) { try { menage(); } catch { /* rien */ } parentPort.postMessage({ ok: false, erreur: e.message }); }
