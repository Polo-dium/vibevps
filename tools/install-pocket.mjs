#!/usr/bin/env node
// Installe Pocket TTS (Kyutai) et ses voix françaises pour les PNJ.
//   node tools/install-pocket.mjs [dossier] [voix...]
// Lancé tout seul par le serveur au démarrage (POCKET_AUTO_INSTALL=0 pour
// couper). Le fichier `pret` n'est écrit qu'après un essai réussi de chaque
// voix ; le modèle (~250 Mo) est téléchargé par le programme lui-même.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(process.argv[2] || path.join(root, 'server', 'data', 'pocket'));
// Archives de la version 4.0.1 (leurs fichiers portent encore le numéro 3.3.0), avec
// leur empreinte : un fichier remplacé en ligne ne serait pas exécuté.
const VERSION = '4.0.1';
const EMPREINTES = {
  'x86_64-unknown-linux-gnu': '9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559',
  'aarch64-unknown-linux-gnu': '2b9a727bffd86ea6d73370d675cbd91a7db118f11b7f5a60343c2d5da12b187a',
};
const voix = process.argv.slice(3);
if (process.platform !== 'linux') { console.error(`Plateforme non gérée (${process.platform}).`); process.exit(1); }
const infos = fs.readFileSync('/proc/cpuinfo', 'utf8');
const cible = `${{ x64: 'x86_64', arm64: 'aarch64' }[os.arch()]}-unknown-linux-gnu`;
if (!EMPREINTES[cible] || (os.arch() === 'x64' && !/\bavx2\b/.test(infos))) { console.error('Processeur non géré (il faut AVX2).'); process.exit(1); }
if (fs.statfsSync(path.join(root, 'server')).bavail * fs.statfsSync(path.join(root, 'server')).bsize < 1.5e9) { console.error('Moins de 1,5 Go libres sur le disque.'); process.exit(1); }

fs.mkdirSync(dir, { recursive: true });
const bin = path.join(dir, 'pocket-tts');
if (!fs.existsSync(bin)) {
  const nom = `pocket-tts-3.3.0-${cible}`;
  const url = `https://github.com/kyutai-labs/pocket-tts/releases/download/v${VERSION}/${nom}.tar.gz`;
  console.log(`Téléchargement de ${nom}…`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const tmp = fs.mkdtempSync(path.join(dir, 'tmp-'));
  const tgz = path.join(tmp, 'p.tgz');
  const archive = Buffer.from(await res.arrayBuffer());
  if (createHash('sha256').update(archive).digest('hex') !== EMPREINTES[cible]) throw new Error('empreinte inattendue');
  fs.writeFileSync(tgz, archive);
  execFileSync('tar', ['xzf', tgz, '-C', tmp]);
  const trouve = execFileSync('find', [tmp, '-type', 'f', '-name', 'pocket-tts']).toString().trim().split('\n')[0];
  if (!trouve) throw new Error('programme absent de l’archive');
  fs.renameSync(trouve, bin);
  fs.chmodSync(bin, 0o755);
  fs.rmSync(tmp, { recursive: true, force: true });
}
const essai = path.join(dir, 'essai.wav');
for (const v of voix.length ? voix : ['jean']) {
  execFileSync(bin, ['generate', '--language', 'french', '--quantize', '--voice', v, '--text', 'Salut les gones !', '--output-path', essai],
    { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'], timeout: 600_000, env: { ...process.env, HF_HOME: path.join(dir, 'hf') } });
  if (fs.statSync(essai).size < 10_000) throw new Error(`voix muette : ${v}`);
}
fs.rmSync(essai, { force: true });
fs.writeFileSync(path.join(dir, 'voix.txt'), `${voix.join('\n')}\n`);
fs.writeFileSync(path.join(dir, 'pret'), `${VERSION}\n`);
console.log(`Pocket TTS ${VERSION} prêt dans ${dir}`);
