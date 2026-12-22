# VibeVPS — Lyon Arcade

Une ville 3D explorable inspirée de Lyon, jouable dans le navigateur, en
multijoueur temps réel :

- 🏙️ **Ville low-poly inspirée de Lyon** : la Presqu'île entre Rhône et Saône,
  la place Bellecour et sa statue, les ponts, la colline de Fourvière et sa
  basilique, la tour Part-Dieu « le Crayon », le mur peint façon Croix-Rousse.
- 🕹️ **Salle d'arcade** où l'on entre librement : Tetris, Pacman, Snake,
  Breakout sur de vraies bornes, avec **leaderboards** partagés.
- 🤖 **Éditeur de mini-jeux IA** : décris un jeu sur la borne « CRÉER », Claude
  Sonnet le code, et la nouvelle borne apparaît dans la salle pour tout le
  monde (jeux exécutés dans des iframes sandboxées).
- 🎨 **Tags / graffiti** : un éditeur de dessin intégré, et tu sprayes tes tags
  sur les murs de la ville et de la salle — visibles par tous, persistés.
- 🔫 **Stand de tir** : AK-47, cibles qui surgissent, score et précision.
- 👥 **Multijoueur** : les autres joueurs sont visibles en temps réel
  (WebSocket), pseudo simple sans mot de passe.

**Vision et feuille de route** : [`docs/VISION-VIBE-LYON.md`](docs/VISION-VIBE-LYON.md)
(document unique) · **contribuer** : [`AGENTS.md`](AGENTS.md)

## Lancer sur le VPS

```bash
npm install          # installe la racine + client + serveur (workspaces)
npm run build        # compile le client (client/dist)
cp .env.example .env # puis renseigne ANTHROPIC_API_KEY dans .env
npm start            # sert le jeu sur http://0.0.0.0:3000
```

Le serveur lit lui-même `.env` à la racine (`server/src/env.js`) : pas besoin
d'`export`, et le redémarrage par le cron de déploiement garde la clé.

Avec `ANTHROPIC_API_KEY` : création de bornes par IA (Claude Sonnet) et
conversations libres avec les PNJ (Claude Haiku : patron du bouchon, patronne
du Café des Gones, marchands, bouquiniste). Sans la clé, tout fonctionne avec
les répliques fixes et la borne « CRÉER » renvoie un message explicite.

Voix des PNJ : au premier démarrage, le serveur installe tout seul
[Piper](https://github.com/rhasspy/piper) et quatre voix françaises dans
`server/data/piper/` (~150 Mo, tâche de fond, `PIPER_AUTO_INSTALL=0` pour
couper ; à la main : `node tools/install-piper.mjs`). Sans Piper, les PNJ
parlent avec la synthèse vocale du navigateur.

Micro (parler aux PNJ, bouton 🎤 ou Tab dans le dialogue) : whisper.cpp est
compilé tout seul au démarrage dans `server/data/whisper/` si `git`, `cmake`
et `g++` sont installés (`apt install -y build-essential cmake git`), avec le
modèle `small-q5_1` (~190 Mo). À la main : `node tools/install-whisper.mjs`.

Pour un service persistant, par exemple avec systemd :

```ini
[Unit]
Description=VibeVPS Lyon Arcade
After=network.target

[Service]
WorkingDirectory=/opt/vibevps
EnvironmentFile=/opt/vibevps/.env
ExecStart=/usr/bin/node server/src/index.js
Restart=always

[Install]
WantedBy=multi-user.target
```

## Développement

```bash
npm install
npm run dev   # serveur API sur :3000 + Vite sur :5173 (proxy /api et /ws)
```

## Contrôles

| Touche | Action |
|---|---|
| ZQSD / WASD | Se déplacer (clavier physique : marche en AZERTY et QWERTY) |
| Shift | Sprint |
| Espace | Saut |
| E | Interagir (bornes, stand de tir, borne « CRÉER ») |
| F | Sprayer le tag équipé sur le mur visé |
| T | Ouvrir l'éditeur de tags |
| 1 | Sortir / ranger l'AK-47 |
| R | Recharger |
| L | Classements de tous les jeux |
| P | Panneau admin (modération des tags) |
| X | (admin) Supprimer le graffiti visé |
| Échap | Fermer le panneau ouvert |

## Mode admin

Définis `ADMIN_KEY` dans l'environnement du serveur, puis en jeu : touche **P**,
entre la clé. Une fois admin : vise un tag et appuie sur **X** pour le
supprimer (synchronisé chez tous les joueurs), ou utilise le bouton « Supprimer
tous les tags » du panneau P. Le statut admin est lié à ton pseudo (persistant).

## Architecture

```
server/   Node + Express + ws + SQLite (better-sqlite3)
  src/index.js   serveur HTTP + statique + WebSocket
  src/api.js     REST : pseudos, scores, tags, génération IA
  src/ws.js      positions des joueurs (15 Hz), broadcast tags/bornes/scores
  src/ai.js      appel Claude Sonnet (claude-sonnet-4-6) en streaming
  src/db.js      schéma SQLite + requêtes préparées

client/   Vite + Three.js
  src/world/     ville de Lyon (génération déterministe), arcade, stand de tir
  src/player/    contrôleur FPS (collisions AABB + step-up), AK-47, joueurs distants
  src/tags/      éditeur de dessin 2D + spray de décals
  src/games/     shell iframe sandboxée + 4 jeux intégrés
  src/ui/        HUD, classements, créateur de borne IA
```

**Contrat des jeux** (intégrés comme générés par IA) : un document HTML
autonome dans une iframe `sandbox="allow-scripts"`, qui envoie
`postMessage({type:'arcade:score', score})` en fin de partie. Le shell
soumet alors le score au serveur, qui met à jour le leaderboard et le
diffuse à tous les joueurs connectés.

## Vrai Lyon (données OpenStreetMap)

Le jeu peut remplacer la ville procédurale par le **vrai centre de Lyon**
(empreintes réelles des bâtiments et rues, de Bellecour aux Terreaux,
échelle 1:2). Une seule commande, à lancer sur le serveur :

```bash
node tools/fetch-osm.mjs && npm run build && systemctl restart vibevps
```

Le fichier `client/public/lyon-osm.json` est généré localement (il n'est pas
versionné) et embarqué dans chaque build. Sans ce fichier, le jeu garde la
ville procédurale. Données © les contributeurs OpenStreetMap (ODbL).

**Mise à jour automatique** : la GitHub Action `.github/workflows/osm-data.yml`
régénère ce fichier (à chaque modification de `tools/fetch-osm.mjs`) et le
publie sur la branche `osm-data`. Le serveur le récupère au démarrage puis
toutes les 6 h (`server/src/osmUpdate.js`) — plus besoin de relancer
`fetch-osm` à la main. `OSM_AUTO_UPDATE=0` dans `.env` pour désactiver.

⚠️ Après le passage à la vraie ville, les anciens tags posés sur la ville
procédurale flotteront dans le vide : purge-les via le panneau admin (P).
