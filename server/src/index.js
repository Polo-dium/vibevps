import './env.js'; // en premier : .env → process.env
import express from 'express';
import compression from 'compression';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { api } from './api.js';
import { setupWs } from './ws.js';
import { aiAvailable } from './ai.js';
import { getOgImage } from './ogImage.js';
import { startOsmAutoUpdate, startToitsAutoUpdate, startImmeublesAutoUpdate, startVillesAutoUpdate, VILLES, startAlpesAutoUpdate } from './osmUpdate.js';
import { creerAlpes } from './alpes.js';
import { demarrerSauvegardes } from './sauvegardeBase.js';
import { envoyerGz } from './fichiersGz.js';
import { startVoixAutoInstall, ttsAvailable } from './tts.js';
import { startWhisperAutoInstall, sttAvailable } from './stt.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);

const app = express();
app.disable('x-powered-by');
// L'état multijoueur et la carte OSM sont très compressibles. Cette couche
// protège aussi les déploiements où le reverse proxy n'active pas gzip/Brotli.
// .bin (arbres LiDAR, toits réels) : octet-stream n'est pas compressé par
// défaut, ces fichiers gagnent ~30 % en gzip
app.use(compression({ threshold: 1024, filter: (req, res) => /\.bin$/.test(req.path) || compression.filter(req, res) }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  // le monde préparé derrière celui qu'on voit tourne dans son PROPRE processus (client/public/monde.html) : il peut se construire sans figer l'autre
  if (req.query.iso === '1') res.setHeader('Document-Isolation-Policy', 'isolate-and-credentialless');
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use('/api', api);

// Vignette de partage (og:image), générée une fois et mise en cache mémoire
app.get('/og-image.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  res.end(getOgImage());
});

const distDir = path.join(__dirname, '..', '..', 'client', 'dist');
const publicOsm = path.join(__dirname, '..', '..', 'client', 'public', 'lyon-osm.json');
demarrerSauvegardes(); // une copie de la base par jour (sauvegardeBase.js)
startOsmAutoUpdate(publicOsm); // dernière carte publiée par la GitHub Action
const dataToits = path.join(__dirname, '..', 'data', 'toits.bin');
startToitsAutoUpdate(dataToits); // vrais toits refaits pour cette carte (action toits.yml)
const dataImmeubles = path.join(__dirname, '..', 'data', 'immeubles.bin');
startImmeublesAutoUpdate(dataImmeubles); // étages, murs, années (action batiments.yml)
const dataVilles = path.join(__dirname, '..', 'data', 'villes');
startVillesAutoUpdate(dataVilles); // mondes hors de Lyon (action villes.yml)

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Vignette personnalisée quand on arrive via un lien d'invitation
// (?ami=Pseudo) : le titre du lien annonce directement qui attend en jeu —
// c'est ce qui fait qu'un lien collé dans WhatsApp donne envie de cliquer.
// Simple remplacement de chaînes sur le HTML déjà buildé (aucun template
// engine à maintenir), donc doit rester avant `express.static` pour
// intercepter la racine avant qu'elle ne serve index.html telle quelle.
app.get('/', (req, res, next) => {
  const ami = typeof req.query.ami === 'string'
    ? req.query.ami.trim().slice(0, 16).replace(/[^\p{L}\p{N} _.-]/gu, '')
    : '';
  if (!ami) return next();
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return next();
  let html = fs.readFileSync(indexPath, 'utf8');
  const safeAmi = escapeHtml(ami);
  html = html
    .replace(/LYON ARCADE — Lyon en low-poly, multijoueur, dans ton navigateur/g,
      `${safeAmi} t’attend à Bellecour ! Rejoins-le sur LYON ARCADE`)
    .replace(/Tague Bellecour, pilote un avion, chevauche le silure, refais le monde en musique sur les quais[^"]*/g,
      `${safeAmi} est déjà en ville. Un clic pour le rejoindre — Lyon en low-poly, direct dans le navigateur.`)
    .replace(/<title>[^<]*<\/title>/, `<title>${safeAmi} t’attend en jeu — LYON ARCADE</title>`);
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.send(html);
});

// IMPORTANT : la carte OSM est servie EN PRIORITÉ depuis client/public (là où
// `node tools/fetch-osm.mjs` l'écrit), pas depuis le build. Ainsi, régénérer
// l'OSM prend effet tout de suite (au prochain redémarrage), sans avoir à
// relancer un build complet — sinon on continue de servir l'ancienne carte.
app.get('/lyon-osm.json', async (req, res) => {
  const distOsm = path.join(distDir, 'lyon-osm.json');
  const file = fs.existsSync(publicOsm) ? publicOsm : distOsm;
  // La carte change peu : une heure de cache évite 3 Mo à chaque visite,
  // tout en laissant les mises à jour OSM se propager rapidement.
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  if (await envoyerGz(req, res, file, 'application/json')) return;
  if (fs.existsSync(file)) res.sendFile(file);
  else res.status(404).end();
});

// Vrais toits : la version récupérée de la branche toits-data (accordée à la
// dernière carte OSM) passe avant celle du dépôt
for (const [nom, data] of [['toits.bin', dataToits], ['immeubles-v1.bin', dataImmeubles]]) app.get(`/${nom}`, async (req, res) => {
  const file = [data, path.join(__dirname, '..', '..', 'client', 'public', nom), path.join(distDir, nom)]
    .find((f) => fs.existsSync(f));
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  if (file && await envoyerGz(req, res, file, 'application/octet-stream')) return;
  if (file) res.type('application/octet-stream').sendFile(file);
  else res.status(404).end();
});

// Mondes hors de Lyon (?ville=chamonix) : la version récupérée de la branche
// villes-data, sinon celle déposée dans client/public/villes (dev)
app.get('/villes/:id.json', async (req, res) => {
  if (!VILLES.includes(req.params.id)) return res.status(404).end();
  const file = [path.join(dataVilles, `${req.params.id}.json`), path.join(__dirname, '..', '..', 'client', 'public', 'villes', `${req.params.id}.json`)]
    .find((f) => fs.existsSync(f));
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  if (file && await envoyerGz(req, res, file, 'application/json')) return;
  if (file) res.type('application/json').sendFile(file);
  else res.status(404).end();
});

// Relief et photo des Alpes, carreau par carreau (server/src/alpes.js)
const dataAlpes = path.join(__dirname, '..', 'data', 'alpes');
startAlpesAutoUpdate(dataAlpes);
creerAlpes([dataAlpes, path.join(__dirname, '..', '..', 'client', 'public', 'alpes')]).monter(app);

// Clips du concert déposés sur le serveur (tools/fetch-clip.mjs, hors git) :
// prioritaires sur ceux du dépôt, sans jamais bloquer le git pull du cron
// (revalidés à chaque fois : un clip remplacé doit passer tout de suite)
const clipHeaders = (res) => res.setHeader('Cache-Control', 'no-cache');
app.use('/clips', express.static(path.join(__dirname, '..', 'data', 'clips'), { setHeaders: clipHeaders }));

if (fs.existsSync(distDir)) {
  // Le code du jeu (2 Mo avant compression) et les arbres : mêmes octets pour tous
  app.get(/^\/(assets\/[\w.-]+\.(js|css|wasm)|arbres-lidar\.bin)$/, async (req, res, next) => {
    const file = path.join(distDir, req.path);
    if (!fs.existsSync(file)) return next();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    if (!await envoyerGz(req, res, file, path.extname(file) === '.bin' ? 'application/octet-stream' : path.extname(file))) next();
  });
  // Les assets JS/CSS ont un hash dans leur nom → cache long OK. Mais
  // index.html et lyon-osm.json NE DOIVENT PAS être mis en cache par le
  // navigateur, sinon on continue de charger l'ancien bundle après un
  // déploiement (symptôme : « c'est toujours pareil » malgré les mises à jour).
  app.use(express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) { // (toutes les pages : le cadre monde.html est resté un an en cache chez tout le monde du 19 au 29/12/2026)
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else if (filePath.includes(`${path.sep}clips${path.sep}`)) {
        clipHeaders(res); // remplaçables sur le serveur (fetch-clip.mjs)
      } else if (filePath.endsWith('lyon-osm.json')) {
        res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      } else {
        // Les fichiers Vite portent leur hash : ils sont immuables et peuvent
        // être gardés un an sans empêcher le prochain déploiement.
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  // Repli sur client/public : permet de déposer des fichiers (ex. panoramas
  // /pano/*.jpg) directement sur le VPS, servis sans rebuild.
  app.use(express.static(path.join(__dirname, '..', '..', 'client', 'public'), {
    setHeaders: (res, f) => res.setHeader('Cache-Control', f.endsWith('.html') ? 'no-cache, must-revalidate' : 'public, max-age=86400'),
  }));
  // un morceau de code absent est ABSENT : lui répondre la page d'accueil faisait passer l'erreur pour un fichier abîmé
  app.get(/^\/assets\//, (req, res) => { res.setHeader('Cache-Control', 'no-store'); res.status(404).type('text/plain').send('absent'); });
  app.get(/^\/(?!api|ws).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res
      .status(503)
      .send('Client non compilé. Lance « npm run build » à la racine du projet.');
  });
}

const server = http.createServer(app);
setupWs(server);

server.listen(PORT, () => {
  console.log(`VibeVPS — Lyon Arcade en écoute sur http://0.0.0.0:${PORT}`);
  console.log(
    aiAvailable()
      ? 'IA : active (clé Anthropic détectée) — bornes + dialogues des PNJ.'
      : 'Éditeur IA : INACTIF — définis ANTHROPIC_API_KEY (.env) pour les bornes et les dialogues des PNJ.'
  );
  console.log(ttsAvailable() ? 'Voix des PNJ : prêtes.' : 'Voix des PNJ : pas encore installées (voix du navigateur).');
  console.log(sttAvailable() ? 'Micro des PNJ : whisper.cpp prêt.' : 'Micro des PNJ : whisper.cpp absent.');
  startVoixAutoInstall();
  startWhisperAutoInstall();
});
