// REMETTRE UNE SAUVEGARDE DE LA BASE (server/src/sauvegardeBase.js). Le jeu doit être ARRÊTÉ.
//   node tools/restaurer-base.mjs                    → la liste des copies
//   node tools/restaurer-base.mjs base-….db.gz       → la remet ; la base actuelle est mise de côté, jamais effacée
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { dateDe } from '../shared/sauvegardeBase.js';

const data = process.env.LYON_DATA || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'data'), dossier = path.join(data, 'sauvegardes'), nom = process.argv[2];
const liste = fs.existsSync(dossier) ? fs.readdirSync(dossier).filter((n) => dateDe(n) != null).sort().reverse() : [];
if (!nom) { console.log(liste.length ? liste.map((n) => `${n}   ${(fs.statSync(path.join(dossier, n)).size / 1e6).toFixed(1)} Mo   ${new Date(dateDe(n)).toLocaleString('fr-FR')}`).join('\n') : 'Aucune sauvegarde.'); process.exit(0); }
if (!liste.includes(nom)) { console.error('Sauvegarde inconnue :', nom); process.exit(1); }
const base = path.join(data, 'vibevps.db'), neuf = path.join(data, 'restauration.db'); fs.writeFileSync(neuf, zlib.gunzipSync(fs.readFileSync(path.join(dossier, nom))), { mode: 0o600 });
const c = new Database(neuf); const r = c.pragma('integrity_check', { simple: true }), n = r === 'ok' ? c.prepare('SELECT COUNT(*) n FROM players').get().n : 0; c.close(); if (r !== 'ok') { fs.rmSync(neuf, { force: true }); console.error('Copie abîmée, rien n’a été touché :', r); process.exit(1); }
if (fs.existsSync(base)) { // jeu encore en marche ? il tient la base : on ne passe pas
  const a = new Database(base, { timeout: 500 }); try { a.pragma('wal_checkpoint(TRUNCATE)'); a.pragma('locking_mode = EXCLUSIVE'); a.exec('BEGIN EXCLUSIVE; COMMIT'); } catch { a.close(); fs.rmSync(neuf, { force: true }); console.error('La base est utilisée : arrête le jeu d’abord.'); process.exit(1); } a.close();
}
const cote = `avant-restauration-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}`; for (const s of ['', '-wal', '-shm']) if (fs.existsSync(base + s)) fs.renameSync(base + s, path.join(data, `${cote}.db${s}`));
fs.renameSync(neuf, base); console.log(`Remis : ${nom} (${n} joueurs). L’ancienne base est gardée : ${cote}.db`);
