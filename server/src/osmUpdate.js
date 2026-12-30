import fs from 'node:fs';
import { rescaleOsm } from '../../shared/osmScale.js';
import { MAP_SCALE, MAP_HSCALE } from '../../shared/quartiers.js';

// MISE À JOUR AUTOMATIQUE DE LA CARTE OSM
//
// Une GitHub Action (.github/workflows/osm-data.yml) régénère
// lyon-osm.json avec tools/fetch-osm.mjs et le publie sur la branche
// `osm-data` du dépôt (public). Au démarrage — donc à chaque déploiement —
// puis toutes les 6 h, le serveur récupère cette version et remplace
// client/public/lyon-osm.json si elle a changé : les améliorations du
// script (bâtiments à cours intérieures…) arrivent en prod sans relancer
// fetch-osm à la main sur le VPS. Le fichier est servi à chaque requête,
// pas besoin de redémarrer. OSM_AUTO_UPDATE=0 pour couper.
const DEFAULT_URL = 'https://raw.githubusercontent.com/Polo-dium/vibevps/osm-data/lyon-osm.json';
const EVERY_MS = 6 * 60 * 60 * 1000;

export function startOsmAutoUpdate(target) {
  // la carte locale aussi, dès le démarrage (VPS encore à l'ancienne échelle)
  try {
    if (fs.existsSync(target)) {
      const d = JSON.parse(fs.readFileSync(target, 'utf8'));
      if (rescaleOsm(d, MAP_SCALE, MAP_HSCALE)) {
        fs.writeFileSync(`${target}.tmp`, JSON.stringify(d));
        fs.renameSync(`${target}.tmp`, target);
        console.log(`Carte OSM locale remise à l'échelle ${MAP_SCALE}.`);
      }
    }
  } catch (err) { console.warn(`Remise à l'échelle de la carte locale ignorée : ${err.message}`); }
  if (process.env.OSM_AUTO_UPDATE === '0') return;
  const url = process.env.OSM_DATA_URL || DEFAULT_URL;
  const run = async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const data = JSON.parse(text);
      // Garde-fou : jamais remplacer une bonne carte par un fichier tronqué
      if (!Array.isArray(data.buildings) || data.buildings.length < 1000 || !Array.isArray(data.roads)) {
        throw new Error('fichier incomplet');
      }
      // carte publiée à une autre échelle que celle du jeu : remise à
      // l'échelle avant écriture (shared/osmScale.js)
      const out = rescaleOsm(data, MAP_SCALE, MAP_HSCALE) ? JSON.stringify(data) : text;
      const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
      if (current === out) return;
      const tmp = `${target}.tmp`;
      fs.writeFileSync(tmp, out);
      fs.renameSync(tmp, target); // atomique : jamais de fichier à moitié écrit servi
      console.log(`Carte OSM mise à jour depuis GitHub (${data.buildings.length} bâtiments).`);
    } catch (err) {
      console.warn(`Mise à jour OSM ignorée : ${err.message}`);
    }
  };
  run();
  setInterval(run, EVERY_MS).unref();
}

// VRAIS TOITS (client/src/world/toitsReels.js) : l'action toits.yml refait
// toits.bin après chaque nouvelle carte OSM (les immeubles y sont retrouvés
// par leur contour) et le publie sur la branche `toits-data`. Même
// principe : récupéré au démarrage puis toutes les 6 h dans server/data/
// (hors git : le pull du cron ne doit jamais buter sur un fichier modifié),
// servi en priorité sur celui du dépôt. TOITS_AUTO_UPDATE=0 pour couper.
const TOITS_URL = 'https://raw.githubusercontent.com/Polo-dium/vibevps/toits-data/toits.bin';
const IMMEUBLES_URL = 'https://raw.githubusercontent.com/Polo-dium/vibevps/batiments-data/batiments.bin'; // étages, murs, années (IGN) : mêmes clés, même principe
export const startImmeublesAutoUpdate = (target) => startToitsAutoUpdate(target, IMMEUBLES_URL, ['BAT1'], 'Immeubles');
export function startToitsAutoUpdate(target, url = process.env.TOITS_DATA_URL || TOITS_URL, formats = ['TOI3', 'TOI4'], nom = 'Toits') {
  if (process.env.TOITS_AUTO_UPDATE === '0') return;
  const run = async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!formats.includes(buf.toString('latin1', 0, 4)) || buf.readUInt32LE(4) < 1000) throw new Error('fichier inattendu');
      if (fs.existsSync(target) && fs.readFileSync(target).equals(buf)) return;
      fs.mkdirSync(target.replace(/[\\/][^\\/]+$/, ''), { recursive: true });
      fs.writeFileSync(`${target}.tmp`, buf);
      fs.renameSync(`${target}.tmp`, target);
      console.log(`${nom} mis à jour depuis GitHub (${buf.readUInt32LE(4)} immeubles).`);
    } catch (err) {
      console.warn(`Mise à jour ignorée (${nom}) : ${err.message}`);
    }
  };
  run();
  setInterval(run, EVERY_MS).unref();
}

// Mondes hors de Lyon (tools/fetch-ville.mjs, action villes.yml) : chaque
// ville publiée sur la branche `villes-data` est récupérée au démarrage puis
// toutes les 6 h dans server/data/villes/ (hors git). VILLES_AUTO_UPDATE=0
// pour couper.
export const VILLES = ['chamonix', 'montsdor'];
const VILLES_URL = 'https://raw.githubusercontent.com/Polo-dium/vibevps/villes-data/';
export function startVillesAutoUpdate(dir) {
  if (process.env.VILLES_AUTO_UPDATE === '0') return;
  const run = async () => {
    for (const id of VILLES) {
      const target = `${dir}/${id}.json`;
      try {
        const res = await fetch(`${VILLES_URL}${id}.json`, { signal: AbortSignal.timeout(180_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const head = JSON.parse(buf.toString('utf8'));
        if (head.ville !== id || !head.relief?.data) throw new Error('fichier inattendu');
        if (fs.existsSync(target) && fs.readFileSync(target).equals(buf)) continue;
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(`${target}.tmp`, buf);
        fs.renameSync(`${target}.tmp`, target);
        console.log(`Monde « ${id} » mis à jour depuis GitHub (${(buf.length / 1e6).toFixed(1)} Mo).`);
      } catch (err) {
        console.warn(`Mise à jour du monde « ${id} » ignorée : ${err.message}`);
      }
    }
  };
  run();
  setInterval(run, EVERY_MS).unref();
}

// Relief et photo entre Lyon et Chamonix (tools/alpes/alpes.py, branche `alpes-data`, ~40 Mo) : récupérés au démarrage
// puis vérifiés toutes les 6 h (ETag : rien n'est retéléchargé si rien n'a changé). ALPES_AUTO_UPDATE=0 pour couper.
const ALPES_URL = 'https://raw.githubusercontent.com/Polo-dium/vibevps/alpes-data/';
export function startAlpesAutoUpdate(dir) {
  if (process.env.ALPES_AUTO_UPDATE === '0') return;
  const run = async () => {
    for (const [nom, tete] of [['alpes.pak', 'ALP1'], ['alpes-loin.bin', 'ALL1']]) {
      const target = `${dir}/${nom}`, marque = `${target}.etag`;
      try {
        const etag = fs.existsSync(target) && fs.existsSync(marque) ? fs.readFileSync(marque, 'utf8') : '';
        const res = await fetch(`${ALPES_URL}${nom}`, { headers: etag ? { 'If-None-Match': etag } : {}, signal: AbortSignal.timeout(300_000) });
        if (res.status === 304) continue; if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer()); if (buf.subarray(0, 4).toString() !== tete) throw new Error('fichier inattendu');
        fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${target}.tmp`, buf); fs.renameSync(`${target}.tmp`, target); fs.writeFileSync(marque, res.headers.get('etag') ?? '');
        console.log(`Alpes : ${nom} mis à jour (${(buf.length / 1e6).toFixed(1)} Mo).`);
      } catch (err) { console.warn(`Mise à jour des Alpes (${nom}) ignorée : ${err.message}`); }
    }
  };
  run(); setInterval(run, EVERY_MS).unref();
}
