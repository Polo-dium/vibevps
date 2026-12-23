import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// le vrai chemin serveur (tts.js, pocket.js) devant un faux moteur
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-'));
fs.copyFileSync(new URL('./voix/faux-moteur.mjs', import.meta.url), path.join(dir, 'pocket-tts.mjs'));
fs.writeFileSync(path.join(dir, 'pocket-tts'), `#!/bin/sh\nexec "${process.execPath}" "${dir}/pocket-tts.mjs" "$@"\n`, { mode: 0o755 });
fs.writeFileSync(path.join(dir, 'pret'), '');
process.env.POCKET_DIR = dir;
process.env.POCKET_PORT = String(18000 + (process.pid % 2000));
const { pocketReveiller, pocketPret, pocketArreter, VOIX_POCKET } = await import('../server/src/pocket.js');
const { registerLine, prepareLine, ttsFile, ttsFlux } = await import('../server/src/tts.js');
const CADENCE = Math.round(24000 * VOIX_POCKET.supporter[1]);

test('la voix sort du serveur pendant qu’elle se fabrique', async () => {
  pocketReveiller('supporter');
  for (let i = 0; i < 100 && !pocketPret(); i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(pocketPret());
  const ids = registerLine(`Première phrase du test ${Date.now()}. Et voilà la deuxième phrase.`, 'supporter');
  assert.equal(ids.length, 2);
  const t = Date.now();
  prepareLine(ids);
  const recus = [], quand = [];
  await new Promise((r) => { ttsFlux(ids[0], (son, cadence) => { if (!son) return r(); recus.push(son); quand.push(Date.now() - t); assert.equal(cadence, CADENCE); }); });
  assert.ok(quand[0] < quand.at(-1) - 200, `premier son trop tard : ${quand[0]} / ${quand.at(-1)} ms`);
  const fichier = fs.readFileSync(await ttsFile(ids[0]));
  assert.deepEqual(Buffer.concat(recus), fichier.subarray(44)); // rien de perdu entre deux morceaux
  assert.equal(fichier.readUInt32LE(24), CADENCE);
  assert.equal(fichier.readUInt32LE(40), 96000);
  assert.equal(await ttsFlux(ids[0], () => assert.fail('déjà prête')), false); // → le fichier
  const deux = await ttsFile(ids[1]);
  assert.ok(fs.statSync(deux).size > 90000);
  for (const f of [await ttsFile(ids[0]), deux]) fs.rmSync(f, { force: true });
  pocketArreter();
  fs.rmSync(dir, { recursive: true, force: true });
});
