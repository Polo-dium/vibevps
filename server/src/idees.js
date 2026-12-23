// PANNEAUX « IDÉES » ET « BUGS » (23/12/2026, demande de Polo) : les joueurs
// écrivent une proposition ou un bug, votent pour ou contre, et l'auteur est
// crédité et PRÉVENU quand elle est réalisée — tout de suite s'il est en ligne,
// sinon à sa prochaine connexion (table notices, gardée jusqu'à « vu »).
import { db } from './db.js';
import { filterChat, muteOf } from './moderation.js';

db.exec(`
CREATE TABLE IF NOT EXISTS ideas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  player_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'nouveau',
  reply TEXT NOT NULL DEFAULT '',
  status_at INTEGER,
  info TEXT NOT NULL DEFAULT '',
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS idea_votes (
  idea_id INTEGER NOT NULL, player_id TEXT NOT NULL, v INTEGER NOT NULL,
  PRIMARY KEY (idea_id, player_id)
);
CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL,
  created_at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_notices ON notices(player_id, seen);
`);

export const KINDS = ['idee', 'bug'];
export const STATUTS = ['nouveau', 'prevu', 'encours', 'fait', 'refuse'];
const MIN = 8, MAX = 400, GAP_MS = 30_000, PER_DAY = 12, LISTE = 300;

const st = {
  add: db.prepare(`INSERT INTO ideas (kind, text, player_id, created_at, info) VALUES (?, ?, ?, ?, ?)`),
  get: db.prepare(`SELECT * FROM ideas WHERE id = ?`),
  last: db.prepare(`SELECT MAX(created_at) AS t, SUM(created_at > ?) AS n FROM ideas WHERE player_id = ?`),
  list: db.prepare(`
    SELECT i.id, i.kind, i.text, i.created_at, i.status, i.status_at, i.reply, i.info, i.player_id, p.name AS auteur,
      COALESCE(SUM(v.v = 1), 0) AS pour, COALESCE(SUM(v.v = -1), 0) AS contre,
      COALESCE(MAX(CASE WHEN v.player_id = ? THEN v.v END), 0) AS moi
    FROM ideas i JOIN players p ON p.id = i.player_id LEFT JOIN idea_votes v ON v.idea_id = i.id
    WHERE i.hidden = 0
    GROUP BY i.id
    ORDER BY COALESCE(SUM(v.v), 0) DESC, i.created_at DESC LIMIT ${LISTE}`),
  vote: db.prepare(`INSERT INTO idea_votes (idea_id, player_id, v) VALUES (?, ?, ?)
    ON CONFLICT(idea_id, player_id) DO UPDATE SET v = excluded.v`),
  unvote: db.prepare(`DELETE FROM idea_votes WHERE idea_id = ? AND player_id = ?`),
  votes: db.prepare(`SELECT COALESCE(SUM(v = 1), 0) AS pour, COALESCE(SUM(v = -1), 0) AS contre FROM idea_votes WHERE idea_id = ?`),
  status: db.prepare(`UPDATE ideas SET status = ?, reply = ?, status_at = ? WHERE id = ?`),
  del: db.prepare(`DELETE FROM ideas WHERE id = ?`),
  delVotes: db.prepare(`DELETE FROM idea_votes WHERE idea_id = ?`),
  notice: db.prepare(`INSERT INTO notices (player_id, title, text, created_at) VALUES (?, ?, ?, ?)`),
  pending: db.prepare(`SELECT id, title, text FROM notices WHERE player_id = ? AND seen = 0 ORDER BY id LIMIT 5`),
  seen: db.prepare(`UPDATE notices SET seen = 1 WHERE id = ? AND player_id = ?`),
};

const erreur = (status, message) => Object.assign(new Error(message), { status });
const propre = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function lister(player) {
  return st.list.all(player.id).map(({ player_id, info, ...r }) => ({
    ...r, mien: player_id === player.id, ...(player.is_admin ? { info } : {}),
  }));
}

export function proposer(player, body = {}, now = Date.now()) {
  const kind = String(body.kind ?? '');
  if (!KINDS.includes(kind)) throw erreur(400, 'Panneau inconnu.');
  const mute = muteOf(player);
  if (mute) throw erreur(403, mute);
  const brut = propre(body.text, MAX + 1);
  if (brut.length < MIN) throw erreur(400, 'Un peu plus de détails, s’il te plaît.');
  if (brut.length > MAX) throw erreur(400, `${MAX} caractères au plus.`);
  const f = filterChat(brut);
  if (f.blocked) throw erreur(400, 'Ce texte n’est pas accepté ici.');
  const { t, n } = st.last.get(now - 86400_000, player.id);
  if (now - (t ?? 0) < GAP_MS) throw erreur(429, 'Doucement, une proposition à la fois !');
  if ((n ?? 0) >= PER_DAY) throw erreur(429, 'Assez de propositions pour aujourd’hui, reviens demain !');
  const id = Number(st.add.run(kind, f.text, player.id, now, propre(body.info, 160)).lastInsertRowid);
  st.vote.run(id, player.id, 1); // l'auteur soutient sa proposition
  return id;
}

export function voter(player, id, v) {
  const r = st.get.get(Number(id));
  if (!r || r.hidden) throw erreur(404, 'Cette proposition n’existe plus.');
  if (r.status === 'fait' || r.status === 'refuse') throw erreur(409, 'Les votes sont clos ici.');
  if (![1, 0, -1].includes(v)) throw erreur(400, 'Vote inconnu.');
  if (v) st.vote.run(r.id, player.id, v); else st.unvote.run(r.id, player.id);
  return { ...st.votes.get(r.id), moi: v };
}

// Décision (admin). Renvoie { playerId, notice } si l'auteur doit être prévenu.
export function decider(id, body = {}, now = Date.now()) {
  const r = st.get.get(Number(id));
  if (!r) throw erreur(404, 'Cette proposition n’existe plus.');
  if (body.action === 'supprimer') { st.delVotes.run(r.id); st.del.run(r.id); return {}; }
  const status = String(body.status ?? r.status);
  if (!STATUTS.includes(status)) throw erreur(400, 'Statut inconnu.');
  const reply = body.reply === undefined ? r.reply : propre(body.reply, 200);
  st.status.run(status, reply, status === r.status ? r.status_at : now, r.id);
  if (status === r.status || status === 'nouveau') return {};
  const bug = r.kind === 'bug', court = r.text.length > 90 ? `${r.text.slice(0, 88)}…` : r.text;
  const titre = {
    prevu: bug ? '📌 Ton bug est noté' : '📌 Ton idée est retenue',
    encours: bug ? '🔧 On corrige ton bug' : '🔧 Ton idée est en chantier',
    fait: bug ? '✅ Ton bug est corrigé, merci !' : '🎉 Ton idée est dans le jeu, merci !',
    refuse: bug ? 'Ton bug est classé' : 'Ton idée n’a pas été retenue',
  }[status];
  const texte = `« ${court} »${reply ? ` — ${reply}` : ''}${status === 'fait' ? ' Ton nom est inscrit sur le panneau, à la salle d’arcade.' : ''}`;
  const nid = Number(st.notice.run(r.player_id, titre, texte, now).lastInsertRowid);
  return { playerId: r.player_id, notice: { id: nid, title: titre, text: texte } };
}

export const avisEnAttente = (playerId) => st.pending.all(playerId);
export const avisVu = (playerId, id) => { st.seen.run(Number(id), playerId); };
