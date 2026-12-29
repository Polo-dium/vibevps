// GUERRE DES QUARTIERS (07/12/2026, demande de Polo) — chaque joueur choisit
// son quartier (son « crew ») et ses tags pèsent pour lui là où ils sont
// posés. Le quartier appartient au crew qui y pèse le plus. Rien ne bloque :
// tout le monde tague partout, la propriété donne des avantages.
// - Poids d'un tag : 1, divisé par deux tous les 3 jours (les absents perdent
//   la main doucement, sans remise à zéro brutale).
// - Plafond de 4 points par joueur et par quartier : c'est le NOMBRE de
//   joueurs d'un crew qui fait la différence, pas un seul acharné.
// - Défense : le crew natif d'un quartier y pèse × 1,5.
// - Propriété : au moins 1,5 point et 10 % d'avance ; sinon le tenant garde
//   la main s'il est encore dans les deux premiers (pas de bascule au hasard).
// Avantages : XP × 1,5 (tags et éliminations) dans un quartier tenu par son
// crew ; ses tags y résistent mieux (7 balles au lieu de 4) ; couronne de
// « Roi de Lyon » au crew qui tient le plus de quartiers.
import { db } from './db.js';
import { QUARTIER, QUARTIERS, quartierAt } from '../../shared/quartiers.js';

const DAY = 86_400_000;
const HALF_LIFE = 3 * DAY;
const CAP_PER_PLAYER = 4;
const HOME_BONUS = 1.5;
const MIN_SCORE = 1.5;
const CREW_CHANGE_MS = 7 * DAY;

for (const col of ['crew TEXT', 'crew_at INTEGER']) {
  try { db.exec(`ALTER TABLE players ADD COLUMN ${col}`); } catch { /* déjà là */ }
}
for (const col of ['quartier TEXT', 'crew TEXT']) {
  try { db.exec(`ALTER TABLE tags ADD COLUMN ${col}`); } catch { /* déjà là */ }
}

const st = {
  unplaced: db.prepare(`SELECT id, px, pz FROM tags WHERE quartier IS NULL`),
  setTagQ: db.prepare(`UPDATE tags SET quartier = ?, crew = ? WHERE id = ?`),
  live: db.prepare(`SELECT player_id, crew, quartier, created_at FROM tags
    WHERE hidden = 0 AND crew IS NOT NULL AND quartier IS NOT NULL`),
  members: db.prepare(`SELECT crew, COUNT(*) AS n FROM players WHERE crew IS NOT NULL GROUP BY crew`),
  setCrew: db.prepare(`UPDATE players SET crew = ?, crew_at = ? WHERE id = ?`),
  player: db.prepare(`SELECT crew, crew_at FROM players WHERE id = ?`),
  tagInfo: db.prepare(`SELECT crew, quartier FROM tags WHERE id = ?`),
};

// Tags d'avant la guerre : rangés dans leur quartier (sans crew, ils ne
// pèsent pour personne)
try {
  const put = db.transaction(() => {
    for (const t of st.unplaced.all()) st.setTagQ.run(quartierAt(t.px, t.pz) ?? '-', null, t.id);
  });
  put();
} catch (err) { console.error('Quartiers des anciens tags :', err.message); }

let owners = {}; // quartier → crew
let scores = {}; // quartier → [[crew, score], …] (3 premiers)
let members = {};
let king = null;
let broadcastFn = null;
let lastSig = '';

export function initTerritory(broadcast) {
  broadcastFn = broadcast;
  recompute(true);
  setInterval(() => recompute(false), 60_000).unref();
}

export function recompute(force = false) {
  const now = Date.now();
  const per = new Map(); // `${q}|${crew}|${player}` → poids
  for (const t of st.live.all()) {
    if (!QUARTIER[t.quartier] || !QUARTIER[t.crew]) continue;
    const k = `${t.quartier}|${t.crew}|${t.player_id}`;
    per.set(k, (per.get(k) ?? 0) + 0.5 ** ((now - t.created_at) / HALF_LIFE));
  }
  const byQ = {};
  for (const [k, w] of per) {
    const [q, crew] = k.split('|');
    const s = Math.min(CAP_PER_PLAYER, w) * (crew === q ? HOME_BONUS : 1);
    (byQ[q] ??= {})[crew] = (byQ[q][crew] ?? 0) + s;
  }
  const next = {}, nextScores = {};
  for (const { id } of QUARTIERS) {
    const ranked = Object.entries(byQ[id] ?? {}).sort((a, b) => b[1] - a[1]);
    nextScores[id] = ranked.slice(0, 3).map(([c, s]) => [c, Math.round(s * 10) / 10]);
    const [first, second] = ranked;
    const prev = owners[id] ?? null;
    if (first && first[1] >= MIN_SCORE && (!second || first[1] >= second[1] * 1.1)) next[id] = first[0];
    else if (prev && ranked.slice(0, 2).some(([c]) => c === prev) && (byQ[id]?.[prev] ?? 0) >= MIN_SCORE) next[id] = prev;
  }
  owners = next;
  scores = nextScores;
  members = Object.fromEntries(st.members.all().filter((r) => QUARTIER[r.crew]).map((r) => [r.crew, r.n]));
  const held = {};
  for (const c of Object.values(owners)) held[c] = (held[c] ?? 0) + 1;
  const top = Object.entries(held).sort((a, b) => b[1] - a[1]);
  king = top[0] && (!top[1] || top[0][1] > top[1][1]) ? top[0][0] : null;
  const sig = JSON.stringify([owners, nextScores]);
  if (force || sig !== lastSig) {
    lastSig = sig;
    broadcastFn?.({ t: 'qz', ...publicState() });
  }
}

let pendingT = null;
function soon() {
  clearTimeout(pendingT);
  pendingT = setTimeout(() => recompute(false), 3000);
}

export function publicState() {
  return { o: owners, s: scores, m: members, k: king };
}

/** le crew qui tient ce quartier (null : personne) */
export const proprietaire = (q) => owners[q] ?? null;

export function crewOf(playerId) {
  return st.player.get(playerId)?.crew ?? null;
}

// Choix du quartier (une fois par semaine) → { ok, crew } ou lève
export function setCrew(playerId, crew) {
  if (!QUARTIER[crew]) throw httpError(400, 'Quartier inconnu.');
  const p = st.player.get(playerId);
  if (p?.crew === crew) return { ok: true, crew };
  if (p?.crew && p.crew_at && Date.now() - p.crew_at < CREW_CHANGE_MS) {
    const j = Math.ceil((CREW_CHANGE_MS - (Date.now() - p.crew_at)) / DAY);
    throw httpError(409, `Tu as rejoint ${QUARTIER[p.crew].nom} récemment : changement possible dans ${j} jour(s).`);
  }
  st.setCrew.run(crew, Date.now(), playerId);
  soon();
  return { ok: true, crew };
}

// Tag posé : rangé dans son quartier, au nom du crew de son auteur
// → { quartier, crew, bonus } (bonus = quartier tenu par son crew)
export function onTagPlaced(tagId, playerId, x, z) {
  const quartier = quartierAt(x, z) ?? '-';
  const crew = crewOf(playerId);
  st.setTagQ.run(quartier, crew, tagId);
  soon();
  return { quartier, crew, bonus: Boolean(crew && owners[quartier] === crew) };
}
export function onTagRemoved() { soon(); }

// Balles pour arracher un tag : 7 si le tag est dans un quartier tenu par
// son crew et que le tireur n'en est pas, 4 sinon
export function tagHitsToBreak(tagId, shooterPlayerId) {
  const t = st.tagInfo.get(tagId);
  if (!t?.crew || owners[t.quartier] !== t.crew) return 4;
  return crewOf(shooterPlayerId) === t.crew ? 4 : 7;
}

// Bonus d'XP d'une élimination en ville : quartier tenu par son crew
export function homeTurf(playerId, x, z) {
  const crew = crewOf(playerId);
  return Boolean(crew && owners[quartierAt(x, z)] === crew);
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
