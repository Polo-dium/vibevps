// Banc de la BORNE DES MONDES (server/src/worldArcade.js) : filtre des
// demandes, une session à la fois, quotas, budget du jour, jetons remis une
// seule fois. Tourne sans réseau : fournisseur simulé, pas de clé Anthropic.
//   node --test tools/test-monde.mjs
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

// Base jetable : le serveur range sa base à côté de son code, on travaille
// donc sur une copie du dossier server/ pour ne jamais toucher la vraie.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monde-'));
const root = path.resolve(import.meta.dirname, '..');
fs.cpSync(path.join(root, 'server', 'src'), path.join(tmp, 'server', 'src'), { recursive: true });
fs.cpSync(path.join(root, 'shared'), path.join(tmp, 'shared'), { recursive: true });
fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));

delete process.env.ANTHROPIC_API_KEY;
Object.assign(process.env, {
  WORLD_PROVIDER: 'simu', WORLD_SESSION_SEC: '60', WORLD_DAILY_SEC: '150',
  WORLD_PLAYER_DAILY: '2', WORLD_COOLDOWN_SEC: '1', PIPER_AUTO_INSTALL: '0', WHISPER_AUTO_INSTALL: '0',
});

let w;
before(async () => { w = await import(path.join(tmp, 'server', 'src', 'worldArcade.js')); });

const instant = { async build(job) { return { image: null, connect: { kind: 'simu', maxSec: job.maxSec } }; } };
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const P = (n) => ({ id: n, name: `Gone${n}` });
async function until(player, id, phases) {
  for (let i = 0; i < 100; i++) {
    const s = w.worldSession(player, id);
    if (phases.includes(s.phase)) return s;
    await tick();
  }
  throw new Error('phase jamais atteinte');
}

test('filtre : tailles, haine, liste des mondes', async () => {
  for (const bad of ['court', 'x'.repeat(301), 'une plage avec des gens nus au soleil', 'un donjon de torture sanglant',
    'défilé nazi dans une ville en ruine', 'heil hitler sur la lune', 'une école avec des lolis', 'attentat dans un métro bondé']) {
    assert.equal((await w.checkPrompt(bad)).ok, false, bad);
  }
  for (const good of ['une cité sous-marine en verre, bancs de poissons lumineux', 'Lyon en 2200, traboules néon sous la pluie',
    'un désert de sel violet avec des baleines volantes', 'station spatiale abandonnée, couloirs envahis de plantes',
    'champ de bataille futuriste, robots géants à l’horizon']) {
    const v = await w.checkPrompt(good);
    assert.equal(v.ok, true, good);
    assert.equal(v.via, 'mots-seuls');
  }
});

test('une session à la fois, jetons remis une seule fois, relâchée à la fin', async () => {
  w._resetForTests(); w._setProviderForTests(instant);
  const { id } = w.startWorld(P(1), 'une forêt de champignons géants bleus');
  assert.throws(() => w.startWorld(P(2), 'un volcan de glace sous deux lunes'), /prise par Gone1/);
  assert.throws(() => w.startWorld(P(1), 'un volcan de glace sous deux lunes'), /déjà un monde/);
  const s = await until(P(1), id, ['pret']);
  assert.equal(s.connect.maxSec, 60);
  assert.equal(w.worldSession(P(1), id).connect, undefined, 'billet à usage unique');
  assert.equal(w.worldSession(P(2), id), null, 'la session des autres est invisible');
  assert.equal(w.worldStatus().busy.name, 'Gone1');
  assert.equal(w.endWorld(P(2), id), false);
  assert.equal(w.endWorld(P(1), id), true);
  assert.equal(w.worldStatus().busy, null);
});

test('demande refusée : borne libérée tout de suite, rien de dépensé', async () => {
  w._resetForTests(); w._setProviderForTests(instant);
  const { id } = w.startWorld(P(1), 'un donjon de torture sanglant');
  const s = await until(P(1), id, ['refus']);
  assert.match(s.error, /ne passe pas/);
  assert.equal(w.worldStatus().busy, null);
  assert.equal(w.budgetLeft(), 150);
});

test('quota par joueur, délai entre deux voyages, budget du jour', async () => {
  w._resetForTests(); w._setProviderForTests(instant);
  const go = async (p) => { const { id } = w.startWorld(p, 'une forêt de champignons géants bleus'); await until(p, id, ['pret']); w.endWorld(p, id); };
  await go(P(1));
  assert.equal(w.budgetLeft(), 90);
  assert.throws(() => w.startWorld(P(1), 'un volcan de glace sous deux lunes'), /Patiente/);
  await tick(1050);
  await go(P(1));
  assert.equal(w.budgetLeft(), 30);
  await tick(1050);
  assert.throws(() => w.startWorld(P(1), 'un volcan de glace sous deux lunes'), /voyages du jour/);
  // Il reste 30 s de budget : moins qu'une session → fermé pour tout le monde
  assert.throws(() => w.startWorld(P(3), 'un volcan de glace sous deux lunes'), /budget du jour/);
});

test('fournisseur en panne : erreur propre, borne libérée, budget intact', async () => {
  w._resetForTests();
  w._setProviderForTests({ async build() { throw new Error('503 fournisseur'); } });
  const { id } = w.startWorld(P(4), 'une forêt de champignons géants bleus');
  const s = await until(P(4), id, ['erreur']);
  assert.match(s.error, /pas pu être créé/);
  assert.equal(w.worldStatus().busy, null);
  assert.equal(w.budgetLeft(), 150);
});

test('borne éteinte par défaut', async () => {
  w._resetForTests();
  process.env.WORLD_PROVIDER = '';
  assert.equal(w.worldAvailable(), false);
  assert.throws(() => w.startWorld(P(5), 'une forêt de champignons géants bleus'), /éteinte/);
  process.env.WORLD_PROVIDER = 'happyoyster';
  assert.equal(w.worldAvailable(), false, 'sans clé ni espace de travail');
  process.env.WORLD_PROVIDER = 'simu';
});
