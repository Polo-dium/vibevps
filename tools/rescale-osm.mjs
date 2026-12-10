#!/usr/bin/env node
// Remet un lyon-osm.json existant à une autre échelle SANS repasser par
// Overpass (voir shared/osmScale.js pour le détail des champs).
//   node tools/rescale-osm.mjs [--scale 1] [--hscale 1] [fichier]
// Le client et le serveur font la même chose à la volée : ce script ne sert
// qu'à préparer un fichier une fois pour toutes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rescaleOsm } from '../shared/osmScale.js';
import { MAP_SCALE, MAP_HSCALE } from '../shared/quartiers.js';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  if (i < 0) return def;
  const v = Number(args[i + 1]);
  args.splice(i, 2);
  return v;
};
const SCALE = opt('--scale', MAP_SCALE);
const H_SCALE = opt('--hscale', MAP_HSCALE);
const file = args[0] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'public', 'lyon-osm.json');
if (!fs.existsSync(file)) { console.log(`Pas de carte ${file} : rien à faire.`); process.exit(0); }
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const from = `${d.scale ?? 0.5} / ${d.hScale ?? 0.6}`;
if (!rescaleOsm(d, SCALE, H_SCALE)) { console.log(`Déjà à l'échelle ${SCALE} / ${H_SCALE}.`); process.exit(0); }
fs.writeFileSync(file, JSON.stringify(d));
console.log(`OK : ${file} ${from} → ${SCALE} / ${H_SCALE}`);
