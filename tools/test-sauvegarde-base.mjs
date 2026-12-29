import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { JOURS, SEMAINES, aGarder, dateDe, dernier, nomDe } from '../shared/sauvegardeBase.js';

const J = 86_400_000, T = Date.UTC(2026, 11, 29, 10, 58);
test('nom ↔ date', () => { assert.equal(nomDe(T), 'base-2026-12-29T10-58.db.gz'); assert.equal(dateDe(nomDe(T)), T); assert.equal(dateDe('en-cours.db.gz'), null); assert.equal(dernier(['x', nomDe(T - J), nomDe(T)]), T); assert.equal(dernier([]), 0); });
test('une copie par jour pendant un an : 14 jours, puis une par semaine', () => {
  let l = []; for (let d = 0; d < 365; d++) { l.push(nomDe(T + d * J)); const S = aGarder(l); assert.ok(S.has(l.at(-1)), 'la dernière est toujours gardée'); l = l.filter((n) => S.has(n)); assert.ok(l.length <= JOURS + SEMAINES); }
  const ages = l.map((n) => Math.round((dateDe(l.at(-1)) - dateDe(n)) / J)); for (let d = 0; d < 14; d++) assert.ok(ages.includes(d)); assert.ok(Math.max(...ages) > 42, `la plus vieille a ${Math.max(...ages)} jours`);
});
test('serveur éteint longtemps : les anciennes copies restent', () => { const l = [0, 1, 2, 90].map((d) => nomDe(T + d * J)); assert.equal(aGarder(l).size, 4); });
test('redémarrages en rafale : une seule copie gardée par jour, la dernière', () => { const l = [0, 1, 2, 3].map((h) => nomDe(T + h * 3600e3)); assert.deepEqual([...aGarder(l)], [l[3]]); });

test('vraie base : copie pendant qu’on écrit, contrôle, restauration', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyon-base-')); process.env.LYON_DATA = dir;
  const { db } = await import('../server/src/db.js'), S = await import('../server/src/sauvegardeBase.js'), ins = db.prepare('INSERT INTO players (id, name, token, created_at) VALUES (?, ?, ?, 0)');
  for (let i = 0; i < 500; i++) ins.run(`p${i}`, `gone${i}`, `t${i}`); let n = 500; const t = setInterval(() => { ins.run(`p${n}`, `gone${n}`, `t${n}`); n++; }, 1);
  const r = await S.sauvegarder(T); clearInterval(t); assert.equal(r.ok, true, r.erreur); assert.ok(r.joueurs >= 500); assert.deepEqual(fs.readdirSync(S.dossier), [nomDe(T)]); assert.equal(fs.statSync(path.join(S.dossier, r.fichier)).mode & 0o77, 0, 'illisible aux autres comptes');
  const outil = (...a) => execFileSync(process.execPath, ['tools/restaurer-base.mjs', ...a], { env: { ...process.env, LYON_DATA: dir }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); assert.match(outil(), /base-2026-12-29/);
  db.exec('BEGIN IMMEDIATE'); assert.throws(() => outil(r.fichier), /arrête le jeu/); db.exec('ROLLBACK');
  db.exec('DELETE FROM players'); db.close(); assert.match(outil(r.fichier), /Remis/); const { default: D } = await import('better-sqlite3'), b = new D(path.join(dir, 'vibevps.db')); assert.equal(b.prepare('SELECT COUNT(*) n FROM players').get().n, r.joueurs); b.close(); assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('avant-restauration')));
  assert.throws(() => outil('base-inconnue.db.gz'), /inconnue/); fs.rmSync(dir, { recursive: true, force: true });
});
