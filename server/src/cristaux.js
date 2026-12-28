// LES CRISTAUX DE CHAMONIX (24/12/2026) : ce que chacun a trouvé, fabriqué et porte.
// Règles communes dans shared/cristaux.js. Le client dit « j'ai ouvert ce four, tant
// de coups justes » ; le serveur vérifie que ce four est ouvert aujourd'hui, que le
// joueur est devant (position du WebSocket), qu'il ne l'a pas déjà vidé, et décide de
// ce qu'il en sort. Le stock n'est écrit nulle part : c'est ce qu'on a trouvé moins ce
// que les bijoux ont coûté — rien à désaccorder, rien à dupliquer.
import { db, q } from './db.js';
import { LAMES, PRIX, XP, coder } from '../../shared/sertissage.js';
import { COUPS, DECALAGE, DELAI, MINERAUX, PIECES, RAYON, foursDuJour, graineDe, jourDe, lieuDe, peut, recolte, site, tailleDe } from '../../shared/cristaux.js';

db.exec(`CREATE TABLE IF NOT EXISTS cristaux (
  player_id TEXT NOT NULL,
  jour INTEGER NOT NULL,
  four INTEGER NOT NULL,
  mineral INTEGER NOT NULL,
  n INTEGER NOT NULL,
  mm INTEGER NOT NULL,
  lieu TEXT NOT NULL,
  quand INTEGER NOT NULL,
  PRIMARY KEY (player_id, jour, four)
);
CREATE INDEX IF NOT EXISTS cristaux_beaux ON cristaux (mineral, mm DESC);
CREATE TABLE IF NOT EXISTS bijoux (
  player_id TEXT NOT NULL,
  piece INTEGER NOT NULL,
  quand INTEGER NOT NULL,
  PRIMARY KEY (player_id, piece)
);
CREATE TABLE IF NOT EXISTS bijoux_portes (
  player_id TEXT PRIMARY KEY,
  bj INTEGER NOT NULL DEFAULT 0
);
-- pierres serties sur les lames (shared/sertissage.js) : on ajoute, on n'efface jamais. La dernière de chaque lame se voit.
CREATE TABLE IF NOT EXISTS sertis (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL,
  lame INTEGER NOT NULL,
  mineral INTEGER NOT NULL,
  quand INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sertis_joueur ON sertis (player_id, id)`);

const c = {
  sommes: db.prepare(`SELECT mineral, SUM(n) AS n FROM cristaux WHERE player_id = ? GROUP BY mineral`),
  carnet: db.prepare(`SELECT mineral, n, mm, lieu, quand FROM cristaux WHERE player_id = ? ORDER BY quand DESC LIMIT 80`),
  fours: db.prepare(`SELECT COUNT(*) AS n FROM cristaux WHERE player_id = ?`),
  duJour: db.prepare(`SELECT four FROM cristaux WHERE player_id = ? AND jour = ?`),
  records: db.prepare(`SELECT mineral, MAX(mm) AS mm, lieu, quand FROM cristaux WHERE player_id = ? GROUP BY mineral`),
  ajouter: db.prepare(`INSERT OR IGNORE INTO cristaux (player_id, jour, four, mineral, n, mm, lieu, quand) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`),
  // la vitrine : la plus belle pointe de chaque minéral, tous joueurs (une par personne)
  vitrine: db.prepare(`SELECT p.name, c.mineral, MAX(c.mm) AS mm, c.lieu, c.quand FROM cristaux c JOIN players p ON p.id = c.player_id WHERE c.mineral = ? GROUP BY c.player_id ORDER BY mm DESC, c.quand LIMIT 3`),
  plusBelle: db.prepare(`SELECT MAX(mm) AS mm FROM cristaux WHERE mineral = ?`),
  pieces: db.prepare(`SELECT piece, quand FROM bijoux WHERE player_id = ? ORDER BY quand`),
  fabriquer: db.prepare(`INSERT OR IGNORE INTO bijoux (player_id, piece, quand) VALUES (?, ?, ?)`),
  sertis: db.prepare(`SELECT lame, mineral FROM sertis WHERE player_id = ? ORDER BY id`),
  sertir: db.prepare(`INSERT INTO sertis (player_id, lame, mineral, quand) VALUES (?, ?, ?, ?)`),
  bj: db.prepare(`SELECT bj FROM bijoux_portes WHERE player_id = ?`),
  porter: db.prepare(`INSERT INTO bijoux_portes (player_id, bj) VALUES (?, ?) ON CONFLICT(player_id) DO UPDATE SET bj = excluded.bj`),
};

/** les bijoux portés, un bit par pièce (0 : rien) */
export const bijouxDe = (playerId) => c.bj.get(playerId)?.bj ?? 0;
/** la pierre de chaque lame, en un entier (0 : aucune) — `st` sur le réseau */
export function sertisDe(playerId) { const P = LAMES.map(() => -1); for (const { lame, mineral } of c.sertis.all(playerId)) if (lame in P) P[lame] = mineral; return coder(P); }
const trouves = (id) => { const s = MINERAUX.map(() => 0); for (const r of c.sommes.all(id)) if (r.mineral in s) s[r.mineral] = r.n; return s; };
export function stockDe(id) {
  const s = trouves(id);
  for (const { piece } of c.pieces.all(id)) PIECES[piece]?.prix.forEach((p, k) => { s[k] -= p; });
  for (const { mineral } of c.sertis.all(id)) if (mineral in s) s[mineral] -= PRIX;
  return s.map((v) => Math.max(0, v));
}
export function etatCristaux(id, now = Date.now()) {
  const jour = jourDe(now);
  return {
    jour, faits: c.duJour.all(id, jour).map((r) => r.four),
    stock: stockDe(id), total: trouves(id), fours: c.fours.get(id).n,
    pieces: c.pieces.all(id), bj: bijouxDe(id), st: sertisDe(id),
    carnet: c.carnet.all(id), records: c.records.all(id),
    vitrine: MINERAUX.flatMap((_, k) => c.vitrine.all(k)),
  };
}

const erreur = (texte) => ({ erreur: texte });
const dernier = new Map(); // playerId → heure de la dernière récolte
/** `pos` : [x, y, z] du joueur telle que le réseau la connaît (Chamonix décalé), ou null */
export function recolter(id, { four, coups }, pos, now = Date.now()) {
  four = Math.floor(Number(four));
  const s = site(four), jour = jourDe(now);
  // (geste commencé juste avant minuit : le four d'hier compte encore dix minutes)
  const j = [jour, ...(jourDe(now - 600_000) < jour ? [jour - 1] : [])].find((d) => foursDuJour(d).some((f) => f.four === four));
  if (!s || j == null) return erreur('Ce four est refermé : de nouveaux s’ouvrent chaque jour.');
  if (!pos || Math.hypot(pos[0] - DECALAGE - s.x, pos[2] - s.z) > RAYON || Math.abs(pos[1] - s.y) > 40) return erreur('Tu n’es plus devant le four.');
  if (now - (dernier.get(id) ?? 0) < DELAI) return erreur('Doucement, reprends ton souffle.');
  const f = foursDuJour(j).find((x) => x.four === four);
  coups = Math.max(0, Math.min(COUPS, Math.floor(Number(coups) || 0)));
  const n = recolte(f.n, coups), mm = Math.round(tailleDe(f.mineral, graineDe(id), j, four, coups) * 10);
  const record = c.plusBelle.get(f.mineral)?.mm ?? 0, mien = c.records.all(id).find((r) => r.mineral === f.mineral)?.mm ?? 0;
  const premier = c.fours.get(id).n === 0;
  if (!c.ajouter.run(id, j, four, f.mineral, n, mm, lieuDe(four), now).changes) return erreur('Tu as déjà vidé ce four aujourd’hui.');
  dernier.set(id, now);
  if (dernier.size > 500) for (const [k, t] of dernier) if (now - t > DELAI) dernier.delete(k);
  const xpGain = MINERAUX[f.mineral].xp;
  q.addXp.run(xpGain, id);
  q.addScore.run(id, 'cristaux', trouves(id).reduce((a, b) => a + b, 0), null, now);
  return { ...etatCristaux(id, now), trouve: { four, mineral: f.mineral, n, mm, lieu: lieuDe(four), premier, record: mm > record, mien: mm > mien }, xpGain };
}
/** fabriquer une pièce : une fois chacune, si le stock le permet ; on la met tout de suite */
export function fabriquer(id, piece, now = Date.now()) {
  piece = Math.floor(Number(piece));
  if (!PIECES[piece]) return erreur('Pièce inconnue.');
  if (c.pieces.all(id).some((p) => p.piece === piece)) return erreur('Tu l’as déjà.');
  if (!peut(stockDe(id), piece)) return erreur('Il te manque des cristaux.');
  c.fabriquer.run(id, piece, now);
  c.porter.run(id, bijouxDe(id) | (1 << piece));
  q.addXp.run(PIECES[piece].xp, id);
  q.addScore.run(id, 'bijoux', c.pieces.all(id).length, null, now);
  return { ...etatCristaux(id, now), fait: piece, xpGain: PIECES[piece].xp };
}
/** choisir ce que l'on porte : seulement ce que l'on a fabriqué */
export function porterBijoux(id, bj) {
  bj = Math.floor(Number(bj));
  if (!(bj >= 0)) return null;
  let a = 0;
  for (const { piece } of c.pieces.all(id)) a |= 1 << piece;
  if (bj & ~a) return null;
  c.porter.run(id, bj);
  return etatCristaux(id);
}
/** sertir une pierre sur une lame : débitée d'un coup, l'ancienne pierre de cette lame est perdue */
export const sertir = db.transaction((id, { lame, mineral } = {}, now = Date.now()) => {
  lame = Math.floor(Number(lame)); mineral = Math.floor(Number(mineral));
  if (!LAMES[lame] || !MINERAUX[mineral]) return erreur('Lame ou pierre inconnue.');
  const avant = c.sertis.all(id), derniere = avant.filter((s) => s.lame === lame).at(-1);
  if (derniere?.mineral === mineral) return erreur('Cette lame porte déjà cette pierre.');
  if (stockDe(id)[mineral] < PRIX) return erreur('Il te manque ce cristal.');
  c.sertir.run(id, lame, mineral, now);
  const xpGain = derniere ? 0 : XP;
  if (xpGain) q.addXp.run(xpGain, id);
  return { ...etatCristaux(id, now), serti: { lame, mineral }, xpGain };
});
