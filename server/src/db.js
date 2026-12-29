import { TIME_ID, DRIFT_ID } from '../../shared/choulans.js';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAP_SCALE, MAP_HSCALE } from '../../shared/quartiers.js';
import { rescaleOsm } from '../../shared/osmScale.js';
import { demenagerTag } from '../../shared/bellecour.js';
import { collineFourviere, reliefVille } from '../../shared/fourviere.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.LYON_DATA || path.join(__dirname, '..', 'data'); // (LYON_DATA : base à part, tests)
fs.mkdirSync(dataDir, { recursive: true });
export const dossierDonnees = dataDir;

export const db = new Database(path.join(dataDir, 'vibevps.db'));
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  builtin INTEGER NOT NULL DEFAULT 0,
  prompt TEXT,
  html TEXT,
  creator_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  accuracy REAL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (player_id) REFERENCES players(id),
  FOREIGN KEY (game_id) REFERENCES games(id)
);
CREATE INDEX IF NOT EXISTS idx_scores_game ON scores(game_id, score DESC);

CREATE TABLE IF NOT EXISTS tag_images (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL,
  image TEXT NOT NULL,
  px REAL NOT NULL, py REAL NOT NULL, pz REAL NOT NULL,
  qx REAL NOT NULL, qy REAL NOT NULL, qz REAL NOT NULL, qw REAL NOT NULL,
  size REAL NOT NULL,
  created_at INTEGER NOT NULL
);

-- Défis quotidiens : compteurs du jour par joueur (remis à zéro chaque
-- nouvelle date, une ligne par jour joué — pas de purge nécessaire, le
-- volume reste minuscule).
CREATE TABLE IF NOT EXISTS daily_progress (
  player_id TEXT NOT NULL,
  date TEXT NOT NULL,
  tag INTEGER NOT NULL DEFAULT 0,
  kill INTEGER NOT NULL DEFAULT 0,
  arcade INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, date)
);
`);

// Bornes intégrées : le HTML vit côté client, on ne stocke que les
// métadonnées pour les leaderboards et l'affichage.
const BUILTINS = [
  ['tetris', 'TETRIS'],
  ['pacman', 'PACMAN'],
  ['snake', 'SNAKE'],
  ['breakout', 'BREAKOUT'],
  ['shooting-range', 'STAND DE TIR'],
  ['pvp', 'DUELS DE RUE'],
  ['graff', 'ROI DU GRAFF'], // guerre de tags : score = total de tags posés
  // Course chrono : score = 36000 − dixièmes de seconde (MAX = meilleur temps)
  [TIME_ID, 'LA CHOULANS · CHRONO'],
  [DRIFT_ID, 'LA CHOULANS · DRIFT'],
  ['grand-prix', 'GRAND PRIX DE LYON'],
  ['grand-prix-ciel', 'GRAND PRIX DU CIEL'], // même barème, mais en avion
  ['petanque', 'PÉTANQUE DE BELLECOUR'], // score = 2000 − cm du cochonnet
  ['vtt-sarra', 'VTT · LA SARRA'], // descentes à VTT, même barème que les courses
  ['vtt-fourviere', 'VTT · FOURVIÈRE'],
  ['vtt-pentes', 'VTT · LES PENTES'],
  ['parkour', 'PARKOUR DES TOITS'], // 36000 − dixièmes, comme les courses
  ['route-mont-blanc', 'LYON → MONT BLANC'], // course de la route des Alpes, même barème (1er tracé, 4,6 km)
  ['route-alpes', 'LYON → MONT BLANC'], // tracé long à trois tunnels (19/12/2026), même barème
  ['cote-verdun', 'COURSE DE CÔTE · MONTS D’OR'], // Limonest → Mont Verdun (24/12/2026), même barème
  ['cote-verdun-moto', 'COURSE DE CÔTE · MONTS D’OR · MOTO'],
  ['route-alpes-moto', 'LYON → MONT BLANC · MOTO'], // le même tracé, à moto
  ['bellecour-chamonix', 'BELLECOUR – CHAMONIX · AUTOROUTE'], // la vraie autoroute, 221 km (28/12/2026) : 72000 − dixièmes
  ['bellecour-chamonix-f1', 'BELLECOUR – CHAMONIX · F1'],
  ['bellecour-chamonix-moto', 'BELLECOUR – CHAMONIX · MOTO'],
  ['wingsuit', 'WINGSUIT À CHAMONIX'], // points d'un vol (distance, proximité, vitesse)
  ['ski-chamonix', 'DESCENTES DE CHAMONIX'], // points d'une descente (dénivelé, figures, vitesse)
  ['invasion', 'INVASION DES GONES'], // zombies dégommés en une nuit
  ['canuts', 'LES CANUTS · CM DE SOIE'], // longueur tissée, à vie (canuts.js)
  ['cristaux', 'CRISTALLIERS DE CHAMONIX'], // cristaux rapportés, à vie (cristaux.js)
  ['bijoux', 'LES BIJOUX DU MASSIF'], // pièces fabriquées chez Séraphine, sur 5
  ['peche', 'CONCOURS DE PÊCHE'], // taille du poisson en cm
  ['koth', 'ROI DE LA COLLINE'], // secondes tenues dans la zone en un tour
];
const insertBuiltin = db.prepare(
  `INSERT OR IGNORE INTO games (id, title, builtin, created_at) VALUES (?, ?, 1, ?)`
);
for (const [id, title] of BUILTINS) insertBuiltin.run(id, title, Date.now());

// Migrations : colonnes ajoutées au fil des versions
for (const col of [
  `is_admin INTEGER NOT NULL DEFAULT 0`,
  `xp INTEGER NOT NULL DEFAULT 0`,
  `tags_posted INTEGER NOT NULL DEFAULT 0`,
  `kills_total INTEGER NOT NULL DEFAULT 0`,
  `pin_hash TEXT`, // code secret (haché) pour retrouver son pseudo ailleurs
  `streak_current INTEGER NOT NULL DEFAULT 0`, // défis quotidiens : série en cours
  `streak_best INTEGER NOT NULL DEFAULT 0`,
  `streak_last_date TEXT`, // dernier jour où les 3 défis ont été bouclés
  `inventory TEXT NOT NULL DEFAULT '[]'`, // objets trouvés, conservés avec le compte
  `arsenal_quest INTEGER NOT NULL DEFAULT 0`, // 0 à prendre, 1 active, 2 terminée
]) {
  try {
    db.exec(`ALTER TABLE players ADD COLUMN ${col}`);
  } catch { /* colonne déjà présente */ }
}

// tags masqués par la modération (3 signalements) : voir moderation.js
try { db.exec(`ALTER TABLE tags ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0`); } catch { /* déjà là */ }

// ÉCHELLE DE LA CARTE (10/12/2026 : ville à l'échelle 1:1, demande de Polo).
// Les tags posés sur l'ancienne carte (sol × 0,5, hauteurs × 0,6) suivent
// leurs murs : x, z × (nouvelle / ancienne échelle), y × idem en hauteur.
// Une seule fois (table meta), dans une transaction ; quartier recalculé
// au démarrage de territory.js (tags.quartier remis à NULL).
db.exec(`CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
{
  const row = db.prepare(`SELECT v FROM meta WHERE k = 'map_scale'`).get();
  const [s0, h0] = (row?.v ?? '0.5,0.6').split(',').map(Number);
  if (s0 !== MAP_SCALE || h0 !== MAP_HSCALE) {
    const k = MAP_SCALE / s0, kh = MAP_HSCALE / h0;
    db.transaction(() => {
      db.prepare(`UPDATE tags SET px = px * ?, pz = pz * ?, py = py * ?`).run(k, k, kh);
      try { db.exec(`UPDATE tags SET quartier = NULL`); } catch { /* colonne pas encore créée */ }
      db.prepare(`INSERT OR REPLACE INTO meta (k, v) VALUES ('map_scale', ?)`).run(`${MAP_SCALE},${MAP_HSCALE}`);
    })();
    console.log(`🗺️ Tags remis à l'échelle de la carte : sol ×${k}, hauteurs ×${kh.toFixed(3)}`);
  }
}

// VRAIE COLLINE DE FOURVIÈRE (21/12/2026, shared/fourviere.js) : le relief de l'IGN
// remplace celui du SRTM, le sol monte de 5 à 20 m selon l'endroit. Les tags posés
// avant suivent leurs murs, une seule fois.
if (!db.prepare(`SELECT v FROM meta WHERE k = 'relief_fourviere'`).get()) {
  try {
    const lire = (f) => JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'public', f), 'utf8'));
    const carte = lire('lyon-osm.json'), C = collineFourviere(lire('fourviere.json'));
    rescaleOsm(carte, MAP_SCALE, MAP_HSCALE);
    const avant = reliefVille(carte.relief), maj = db.prepare(`UPDATE tags SET py = py + ? WHERE id = ?`);
    let n = 0;
    db.transaction(() => {
      for (const t of db.prepare(`SELECT id, px, py, pz FROM tags`).all()) {
        const w = t.py > -50 ? C.w(t.px, t.pz) : 0, d = w * (C.h(t.px, t.pz) - avant(t.px, t.pz));
        if (Math.abs(d) > 0.05) { maj.run(d, t.id); n++; }
      }
      db.prepare(`INSERT INTO meta (k, v) VALUES ('relief_fourviere', '1')`).run();
    })();
    console.log(`⛰️ Colline de Fourvière : ${n} tags remis à la hauteur du nouveau relief`);
  } catch (e) { console.warn('Tags de Fourvière non recalés (nouvel essai au prochain démarrage) :', e.message); }
}

// PLACE BELLECOUR REFAITE (23/12/2026, shared/bellecour.js) : la salle d'arcade a déménagé et le mur
// du stand de tir a disparu — les tags posés dessus suivent, une seule fois.
if (!db.prepare(`SELECT v FROM meta WHERE k = 'place_bellecour'`).get()) {
  const maj = db.prepare(`UPDATE tags SET px = @px, py = @py, pz = @pz, qx = @qx, qy = @qy, qz = @qz, qw = @qw WHERE id = @id`);
  let n = 0;
  db.transaction(() => {
    for (const t of db.prepare(`SELECT id, px, py, pz, qx, qy, qz, qw FROM tags`).all()) {
      const b = demenagerTag(t);
      if (b) { maj.run({ ...b, id: t.id }); n++; }
    }
    db.prepare(`INSERT INTO meta (k, v) VALUES ('place_bellecour', '1')`).run();
  })();
  console.log(`🏛️ Place Bellecour : ${n} tags déplacés avec leurs murs`);
}

const MAX_TAGS = 600;

export const q = {
  createPlayer: db.prepare(
    `INSERT INTO players (id, name, token, created_at) VALUES (?, ?, ?, ?)`
  ),
  playerByName: db.prepare(`SELECT * FROM players WHERE name = ?`),
  playerByToken: db.prepare(`SELECT * FROM players WHERE token = ?`),
  setPin: db.prepare(`UPDATE players SET pin_hash = ? WHERE id = ?`),
  setInventory: db.prepare(`UPDATE players SET inventory = ? WHERE id = ?`),
  startArsenalQuest: db.prepare(
    `UPDATE players SET arsenal_quest = 1 WHERE id = ? AND arsenal_quest = 0`
  ),
  completeArsenalQuest: db.prepare(
    `UPDATE players SET arsenal_quest = 2, xp = xp + ? WHERE id = ? AND arsenal_quest = 1`
  ),

  listGames: db.prepare(
    `SELECT g.id, g.title, g.builtin, g.prompt, g.created_at, p.name AS creator
     FROM games g LEFT JOIN players p ON p.id = g.creator_id
     ORDER BY g.created_at ASC`
  ),
  gameById: db.prepare(`SELECT * FROM games WHERE id = ?`),
  createGame: db.prepare(
    `INSERT INTO games (id, title, builtin, prompt, html, creator_id, created_at)
     VALUES (?, ?, 0, ?, ?, ?, ?)`
  ),
  countCustomGames: db.prepare(`SELECT COUNT(*) AS n FROM games WHERE builtin = 0`),
  lastGameByCreator: db.prepare(
    `SELECT MAX(created_at) AS t FROM games WHERE creator_id = ?`
  ),

  addScore: db.prepare(
    `INSERT INTO scores (player_id, game_id, score, accuracy, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ),
  leaderboard: db.prepare(
    `SELECT p.name, MAX(s.score) AS score, s.accuracy
     FROM scores s JOIN players p ON p.id = s.player_id
     WHERE s.game_id = ?
     GROUP BY s.player_id
     ORDER BY score DESC
     LIMIT 10`
  ),

  createTagImage: db.prepare(
    `INSERT INTO tag_images (id, player_id, name, data, created_at) VALUES (?, ?, ?, ?, ?)`
  ),
  tagImagesByPlayer: db.prepare(
    `SELECT id, name, data, created_at FROM tag_images WHERE player_id = ? ORDER BY created_at DESC`
  ),
  tagImageById: db.prepare(`SELECT * FROM tag_images WHERE id = ?`),

  createTag: db.prepare(
    `INSERT INTO tags (id, player_id, image, px, py, pz, qx, qy, qz, qw, size, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ),
  listTags: db.prepare(
    `SELECT t.id, t.image, t.px, t.py, t.pz, t.qx, t.qy, t.qz, t.qw, t.size, p.name AS author
     FROM tags t JOIN players p ON p.id = t.player_id
     WHERE t.hidden = 0
     ORDER BY t.created_at ASC`
  ),
  countTags: db.prepare(`SELECT COUNT(*) AS n FROM tags`),
  pruneOldestTag: db.prepare(
    `DELETE FROM tags WHERE id = (SELECT id FROM tags ORDER BY created_at ASC LIMIT 1)`
  ),

  setAdmin: db.prepare(`UPDATE players SET is_admin = 1 WHERE id = ?`),
  tagById: db.prepare(`SELECT id FROM tags WHERE id = ?`),
  deleteTag: db.prepare(`DELETE FROM tags WHERE id = ?`),
  deleteAllTags: db.prepare(`DELETE FROM tags`),

  // Progression : XP et compteurs cumulés
  addXp: db.prepare(`UPDATE players SET xp = xp + ? WHERE id = ?`),
  bumpTagsPosted: db.prepare(`UPDATE players SET tags_posted = tags_posted + 1 WHERE id = ?`),
  bumpKills: db.prepare(`UPDATE players SET kills_total = kills_total + 1 WHERE id = ?`),
  playerProgress: db.prepare(
    `SELECT xp, tags_posted, kills_total FROM players WHERE id = ?`
  ),
  bestScoresByPlayer: db.prepare(
    `SELECT game_id, MAX(score) AS score FROM scores WHERE player_id = ? GROUP BY game_id`
  ),

  // Défis quotidiens
  playerById: db.prepare(`SELECT * FROM players WHERE id = ?`),
  dailyProgress: db.prepare(
    `SELECT tag, kill, arcade FROM daily_progress WHERE player_id = ? AND date = ?`
  ),
  bumpDailyProgress: db.prepare(
    `INSERT INTO daily_progress (player_id, date, tag, kill, arcade) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(player_id, date) DO UPDATE SET
       tag = tag + excluded.tag, kill = kill + excluded.kill, arcade = arcade + excluded.arcade`
  ),
  setStreak: db.prepare(
    `UPDATE players SET streak_current = ?, streak_best = ?, streak_last_date = ? WHERE id = ?`
  ),
};

export function insertTagWithLimit(args) {
  const tx = db.transaction(() => {
    if (q.countTags.get().n >= MAX_TAGS) q.pruneOldestTag.run();
    q.createTag.run(...args);
  });
  tx();
}
