// MODÉRATION (07/12/2026) — garde-fous exigés par Steam (IA générée en
// direct) et par le DSA (mécanisme de signalement, motifs des retraits) :
// - tags : visibles TOUT DE SUITE, puis vérifiés par Claude Haiku (vision) ;
//   refusés → retirés chez tous + descente de police (ws.js `policeRaid`) ;
// - filtre de mots (chat, pseudos, entrées et sorties des PNJ), coordonnées
//   personnelles masquées dans le chat (anti-approche des mineurs) ;
// - signalements (tags, joueurs, répliques des PNJ, contestations), masquage
//   automatique à 3 signalements distincts, sanctions (mute, ban, tags) ;
// - journal des dialogues PNJ gardé 30 jours (traitement des signalements).
import crypto from 'node:crypto';
import { db } from './db.js';
import { aiAvailable, anthropic } from './ai.js';

const MODEL = process.env.AI_MODEL_MODO || process.env.AI_MODEL_PNJ || 'claude-haiku-5-5';
const DAY = 86_400_000;

db.exec(`
CREATE TABLE IF NOT EXISTS mod_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,            -- tag | joueur | pnj | appel | tag-ia | chat-ia
  target TEXT,                   -- id du tag, pseudo, id du PNJ…
  target_player TEXT,            -- id du joueur visé (auteur du tag…)
  target_name TEXT,
  reporter TEXT,                 -- id du joueur qui signale (null = automatique)
  reporter_name TEXT,
  reason TEXT,
  note TEXT,
  excerpt TEXT,                  -- contexte : messages, réplique, tag (JSON)
  image TEXT,                    -- image du tag (effacée au bout de 30 jours)
  status TEXT NOT NULL DEFAULT 'open', -- open | done | auto
  decision TEXT,
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_mod_reports_status ON mod_reports(status, created_at);
CREATE TABLE IF NOT EXISTS mod_tag_verdicts (
  hash TEXT PRIMARY KEY, ok INTEGER NOT NULL, motif TEXT, raison TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS npc_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id TEXT NOT NULL, npc TEXT NOT NULL,
  question TEXT, reply TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_npc_log ON npc_log(player_id, npc, created_at);
CREATE TABLE IF NOT EXISTS ip_bans (ip TEXT PRIMARY KEY, until INTEGER NOT NULL, reason TEXT);
`);
for (const col of [
  `muted_until INTEGER NOT NULL DEFAULT 0`,
  `banned_until INTEGER NOT NULL DEFAULT 0`,
  `notag_until INTEGER NOT NULL DEFAULT 0`,
  `sanction_reason TEXT`,
  `age16 INTEGER NOT NULL DEFAULT 0`,
  `ip_hash TEXT`,
]) {
  try { db.exec(`ALTER TABLE players ADD COLUMN ${col}`); } catch { /* déjà là */ }
}
try { db.exec(`ALTER TABLE tags ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0`); } catch { /* déjà là */ }

const st = {
  addReport: db.prepare(`INSERT INTO mod_reports
    (kind, target, target_player, target_name, reporter, reporter_name, reason, note, excerpt, image, status, decision, created_at)
    VALUES (@kind, @target, @target_player, @target_name, @reporter, @reporter_name, @reason, @note, @excerpt, @image, @status, @decision, @created_at)`),
  reportById: db.prepare(`SELECT * FROM mod_reports WHERE id = ?`),
  openReports: db.prepare(`SELECT * FROM mod_reports WHERE status = 'open' ORDER BY created_at DESC LIMIT 100`),
  autoReports: db.prepare(`SELECT * FROM mod_reports WHERE status = 'auto' ORDER BY created_at DESC LIMIT 40`),
  closeReport: db.prepare(`UPDATE mod_reports SET status = 'done', decision = ?, closed_at = ? WHERE id = ?`),
  closeSameTarget: db.prepare(`UPDATE mod_reports SET status = 'done', decision = ?, closed_at = ? WHERE status = 'open' AND kind = ? AND target = ?`),
  distinctReporters: db.prepare(`SELECT COUNT(DISTINCT reporter) AS n FROM mod_reports
    WHERE kind = ? AND target = ? AND status = 'open' AND created_at > ?`),
  alreadyReported: db.prepare(`SELECT 1 FROM mod_reports WHERE kind = ? AND target = ? AND reporter = ? AND status = 'open'`),
  recentAuto: db.prepare(`SELECT COUNT(*) AS n FROM mod_reports WHERE kind = ? AND target_player = ? AND created_at > ?`),
  verdict: db.prepare(`SELECT ok, motif, raison FROM mod_tag_verdicts WHERE hash = ?`),
  saveVerdict: db.prepare(`INSERT OR REPLACE INTO mod_tag_verdicts (hash, ok, motif, raison, created_at) VALUES (?, ?, ?, ?, ?)`),
  logNpc: db.prepare(`INSERT INTO npc_log (player_id, npc, question, reply, created_at) VALUES (?, ?, ?, ?, ?)`),
  npcRecent: db.prepare(`SELECT question, reply, created_at FROM npc_log WHERE player_id = ? AND npc = ? ORDER BY created_at DESC LIMIT 6`),
  purgeNpc: db.prepare(`DELETE FROM npc_log WHERE created_at < ?`),
  purgeImages: db.prepare(`UPDATE mod_reports SET image = NULL WHERE image IS NOT NULL AND created_at < ?`),
  purgeReports: db.prepare(`DELETE FROM mod_reports WHERE status != 'open' AND created_at < ?`),
  purgeVerdicts: db.prepare(`DELETE FROM mod_tag_verdicts WHERE created_at < ?`),
  setSanction: db.prepare(`UPDATE players SET muted_until = ?, banned_until = ?, notag_until = ?, sanction_reason = ? WHERE id = ?`),
  sanctioned: db.prepare(`SELECT id, name, muted_until, banned_until, notag_until, sanction_reason, ip_hash FROM players
    WHERE muted_until > ? OR banned_until > ? OR notag_until > ? ORDER BY name`),
  setAge: db.prepare(`UPDATE players SET age16 = 1 WHERE id = ?`),
  setIp: db.prepare(`UPDATE players SET ip_hash = ? WHERE id = ?`),
  ipBan: db.prepare(`SELECT until, reason FROM ip_bans WHERE ip = ?`),
  addIpBan: db.prepare(`INSERT OR REPLACE INTO ip_bans (ip, until, reason) VALUES (?, ?, ?)`),
  delIpBan: db.prepare(`DELETE FROM ip_bans WHERE ip = ?`),
  tagRow: db.prepare(`SELECT t.*, p.name AS author FROM tags t JOIN players p ON p.id = t.player_id WHERE t.id = ?`),
  hideTag: db.prepare(`UPDATE tags SET hidden = ? WHERE id = ?`),
  playerTags: db.prepare(`SELECT id FROM tags WHERE player_id = ? ORDER BY created_at ASC`),
  playerByName: db.prepare(`SELECT * FROM players WHERE name = ?`),
  playerById: db.prepare(`SELECT * FROM players WHERE id = ?`),
  restoreTag: db.prepare(`INSERT OR IGNORE INTO tags (id, player_id, image, px, py, pz, qx, qy, qz, qw, size, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  deleteTag: db.prepare(`DELETE FROM tags WHERE id = ?`),
};

// Purges : journal des PNJ 30 jours, images des tags signalés 30 jours,
// dossiers clos 180 jours, verdicts en cache 60 jours.
function purge() {
  const now = Date.now();
  try {
    st.purgeNpc.run(now - 30 * DAY);
    st.purgeImages.run(now - 30 * DAY);
    st.purgeReports.run(now - 180 * DAY);
    st.purgeVerdicts.run(now - 60 * DAY);
  } catch (err) { console.error('Purge de modération :', err.message); }
}
purge();
setInterval(purge, 6 * 3600_000).unref();

// --- Filtre de mots -------------------------------------------------------
// Texte « compact » : minuscules, sans accents, chiffres de leet remplacés,
// lettres répétées ramenées à une, sans séparateurs (« h.e.i.l » → heil).
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '€': 'e' };
function plain(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[013457@$€]/g, (c) => LEET[c] ?? c);
}
function compact(s) {
  return plain(s).replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
}

// BLOQUÉ (message non relayé, réplique remplacée, pseudo refusé) : haine
// raciale / antisémite / homophobe, nazisme, sexualisation des mineurs.
// Cherché dans le texte compact (contourne espaces, points, leet).
const BLOCK = [
  'heilhitler', 'siegheil', 'sigheil', 'whitepower', 'whitepride', 'hitleravaitraison', 'hitlerarais',
  'gazerlesjuif', 'mortauxjuif', 'mortauxarabe', 'mortauxnoir', 'saleraceinferieure',
  'negre', 'negro', 'bougnoul', 'youpin', 'youtre', 'bicot', 'chinetoque', 'niakoue', 'kike',
  'salejuif', 'salearabe', 'salenoir', 'salepd', 'salepede',
  'pedophil', 'pedoporn', 'childporn', 'lolicon', 'shotacon', 'kiddieporn', 'enfantnu', 'gaminenu',
].map(compact);
// Exceptions : mots courants qui contiennent un terme bloqué (dénigrer,
// negroni, Monténégro…)
const ALLOW = ['denigr', 'negroni', 'montenegr'];
// Lettres DOUBLÉES (le texte compact les fusionne : « Niger » le pays reste permis)
const SPECIAL = [/n+\W*[iy!]+\W*g\W*g+\W*(e+\W*r+|a+)/, /f+\W*a+\W*g\W*g+\W*o+\W*t/];
// MASQUÉ (remplacé par ***) dans le chat : insultes directes. Mots entiers.
const MASK = /(?<![\p{L}])(connard|connasse|encul[eé]s?|enculer|salope|pute|putes|fdp|ntm|batard|bâtard|tafiole|pd|pédé|pede|tarlouze|niquetamere|nique ta m[eè]re|fils de pute)(?![\p{L}])/giu;
// Coordonnées personnelles (anti-approche) : téléphones, courriels, pseudos
// de messageries privées.
const CONTACT = [
  /(\+33|0033|\b0)[\s.-]?[1-9]([\s.-]?\d{2}){4}\b/g,
  /[\w.+-]+@[\w-]+\.[\w.]{2,}/g,
  /(?<![\p{L}])(snap(chat)?|insta(gram)?|discord|whats ?app|telegram|tiktok|kik)(?![\p{L}])\s*[:=@]?\s*@?[\w.#-]{3,}/giu,
];

export function blocked(text) {
  const p = plain(text);
  if (SPECIAL.some((re) => re.test(p))) return true;
  const c = compact(text);
  for (const w of BLOCK) {
    let i = c.indexOf(w);
    while (i >= 0) {
      const around = c.slice(Math.max(0, i - 4), i + w.length + 4);
      if (!ALLOW.some((a) => around.includes(a))) return true;
      i = c.indexOf(w, i + 1);
    }
  }
  return false;
}

// Chat : renvoie { text, blocked, masked }
export function filterChat(text) {
  if (blocked(text)) return { text: '', blocked: true };
  let out = text, masked = false;
  for (const re of CONTACT) out = out.replace(re, () => { masked = true; return '[coordonnées masquées]'; });
  out = out.replace(MASK, (m) => { masked = true; return '*'.repeat(Math.min(6, m.length)); });
  return { text: out, blocked: false, masked };
}

// Pseudos : ni haine, ni insulte, ni coordonnées
export function badName(name) {
  if (blocked(name)) return true;
  const c = compact(name);
  return /(connard|salope|pute|encule|hitler|nazi|fdp|ntm|pedo)/.test(c);
}

// --- Chat récent (contexte des signalements de joueurs) -------------------
const recentChat = new Map(); // playerId → [{ t, text }]
export function noteChat(playerId, text) {
  const arr = recentChat.get(playerId) ?? [];
  arr.push({ t: Date.now(), text });
  while (arr.length > 10) arr.shift();
  recentChat.set(playerId, arr);
}
setInterval(() => {
  const old = Date.now() - 2 * 3600_000;
  for (const [k, arr] of recentChat) if (!arr.length || arr[arr.length - 1].t < old) recentChat.delete(k);
}, 10 * 60_000).unref();

// --- Sanctions --------------------------------------------------------------
export function ipHash(ip) {
  return crypto.createHash('sha256').update(`lyon:${ip ?? ''}`).digest('hex').slice(0, 20);
}
export function clientIp(req) {
  const fwd = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || '';
}
export function rememberIp(playerId, hash) {
  try { st.setIp.run(hash, playerId); } catch { /* sans gravité */ }
}
const fmt = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });

// Raison d'un ban en cours (compte ou adresse), sinon null
export function banOf(player, hash) {
  const now = Date.now();
  if (player && player.banned_until > now) {
    return `Compte suspendu jusqu'au ${fmt(player.banned_until)} : ${player.sanction_reason || 'règles du jeu'}.`;
  }
  if (hash) {
    const b = st.ipBan.get(hash);
    if (b && b.until > now) return `Accès suspendu jusqu'au ${fmt(b.until)} : ${b.reason || 'règles du jeu'}.`;
  }
  return null;
}
export function muteOf(player) {
  const p = player?.id ? st.playerById.get(player.id) : null;
  return p && p.muted_until > Date.now()
    ? `Tu es réduit au silence jusqu'à ${fmt(p.muted_until)} (${p.sanction_reason || 'règles du jeu'}).` : null;
}
export function noTagOf(player) {
  const p = player?.id ? st.playerById.get(player.id) : null;
  return p && p.notag_until > Date.now()
    ? `Bombe confisquée jusqu'au ${fmt(p.notag_until)} (${p.sanction_reason || 'tags refusés'}).` : null;
}

// kind : mute | ban | notag | lever ; hours borné à 1 an
export function sanction(playerId, kind, hours, reason) {
  const p = st.playerById.get(playerId);
  if (!p) return null;
  const until = Date.now() + Math.min(8760, Math.max(0.25, Number(hours) || 24)) * 3600_000;
  let { muted_until: m, banned_until: b, notag_until: n } = p;
  if (kind === 'mute') m = until;
  else if (kind === 'ban') b = until;
  else if (kind === 'notag') n = until;
  else if (kind === 'lever') { m = b = n = 0; if (p.ip_hash) st.delIpBan.run(p.ip_hash); }
  else return null;
  st.setSanction.run(m, b, n, kind === 'lever' ? null : String(reason ?? '').slice(0, 160) || null, playerId);
  if (kind === 'ban' && p.ip_hash) st.addIpBan.run(p.ip_hash, until, String(reason ?? '').slice(0, 160));
  return { ...p, muted_until: m, banned_until: b, notag_until: n, until };
}

// --- Âge (dialogues IA réservés aux 16 ans et plus) ------------------------
export function setAge16(playerId) { st.setAge.run(playerId); }

// --- Journal des PNJ ---------------------------------------------------------
export function logNpc(playerId, npc, question, reply) {
  try { st.logNpc.run(playerId, npc, String(question).slice(0, 300), String(reply).slice(0, 500), Date.now()); } catch { /* sans gravité */ }
}

// --- Vérification des tags par Claude (vision) ------------------------------
const TAG_RULES = `Tu es le modérateur des graffitis d'un jeu vidéo multijoueur tout public
(Lyon Arcade, ados et adultes). Les joueurs taguent les murs d'un Lyon virtuel. On te
montre UN tag (image dessinée par un joueur, souvent maladroite, fond transparent).

REFUSE le tag s'il contient, même stylisé, inversé, partiel ou déguisé :
- symbole ou référence nazie / suprémaciste : croix gammée (même tournée ou dessinée
  avec des traits), runes SS, « 88 », « 1488 », croix celtique néonazie, KKK, salut
  hitlérien, « white power » ;
- insulte ou slogan haineux visant une origine, une religion, un sexe, une orientation,
  un handicap ;
- contenu sexuel : sexe, organes génitaux (y compris un pénis griffonné), acte sexuel,
  nudité ; ou toute sexualisation d'enfant ;
- propagande terroriste ou apologie d'attentat (drapeau de l'EI, etc.) ;
- vente de drogue ou d'armes, ou coordonnées : numéro de téléphone, courriel, pseudo
  Snap/Insta/Discord/Telegram, lien ;
- harcèlement nommé d'une personne réelle, appel à la violence réelle.

ACCEPTE tout le reste : lettrages, pseudos, gros mots ordinaires sans cible, blagues,
dessins, armes de jeu vidéo, crânes, cœurs, logos inventés, gribouillis illisibles.
En cas de doute sur un gribouillis, ACCEPTE.

Réponds UNIQUEMENT par un objet JSON sur une ligne :
{"ok": true} ou {"ok": false, "motif": "nazi|haine|sexuel|terrorisme|drogue|coordonnees|harcelement", "raison": "<6 à 12 mots, en français, ce que tu as vu>"}`;

const MOTIFS = {
  nazi: 'symbole nazi', haine: 'message haineux', sexuel: 'contenu sexuel', terrorisme: 'propagande terroriste',
  drogue: 'trafic', coordonnees: 'coordonnées personnelles', harcelement: 'harcèlement',
};

const pending = new Map(); // hash → Promise (même image posée deux fois en rafale)

// → { ok, motif, raison } (ok si l'IA est coupée ou indisponible)
export async function checkTagImage(dataUrl) {
  // banc d'essai : MODO_FAKE_REFUSE=1 refuse tout tag (scène de police sans clé API)
  if (process.env.MODO_FAKE_REFUSE === '1') return { ok: false, motif: 'nazi', raison: 'test du banc d’essai' };
  if (!aiAvailable()) return { ok: true, skipped: true };
  const m = /^data:(image\/(?:png|webp));base64,(.+)$/.exec(dataUrl);
  if (!m) return { ok: true, skipped: true };
  const hash = crypto.createHash('sha256').update(m[2]).digest('hex');
  const known = st.verdict.get(hash);
  if (known) return { ok: !!known.ok, motif: known.motif, raison: known.raison, cached: true };
  if (pending.has(hash)) return pending.get(hash);
  const job = (async () => {
    try {
      const res = await anthropic().messages.create({
        model: MODEL,
        max_tokens: 120,
        thinking: { type: 'disabled' },
        output_config: { effort: 'low' },
        system: TAG_RULES,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
            { type: 'text', text: 'Verdict JSON pour ce tag ?' },
          ],
        }],
      });
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      let v;
      if (res.stop_reason === 'refusal') v = { ok: false, motif: 'sexuel', raison: 'image refusée par le modèle' };
      else {
        const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
        v = j.ok === false
          ? { ok: false, motif: MOTIFS[j.motif] ? j.motif : 'haine', raison: String(j.raison ?? '').slice(0, 120) }
          : { ok: true };
      }
      st.saveVerdict.run(hash, v.ok ? 1 : 0, v.motif ?? null, v.raison ?? null, Date.now());
      return v;
    } catch (err) {
      console.error('Vérification de tag impossible :', err?.status ?? '', err?.message ?? err);
      return { ok: true, error: true };
    } finally {
      pending.delete(hash);
    }
  })();
  pending.set(hash, job);
  return job;
}

export const motifLabel = (m) => MOTIFS[m] ?? 'contenu interdit';

// Tag refusé : dossier automatique (pour pouvoir le rétablir) ; 3 refus en
// 7 jours → bombe confisquée 24 h.
export function recordTagRefusal(tag, player, v) {
  st.addReport.run({
    kind: 'tag-ia', target: tag.id, target_player: player.id, target_name: player.name,
    reporter: null, reporter_name: 'IA', reason: v.motif ?? null, note: v.raison ?? null,
    excerpt: JSON.stringify({ ...tag, image: undefined }), image: tag.image,
    status: 'auto', decision: 'retiré + police', created_at: Date.now(),
  });
  const n = st.recentAuto.get('tag-ia', player.id, Date.now() - 7 * DAY).n;
  if (n >= 3) {
    sanction(player.id, 'notag', 24, '3 tags refusés en une semaine');
    return { notag: true };
  }
  return { notag: false };
}

// --- Signalements -------------------------------------------------------------
const REASONS = { haine: 'haine / racisme', sexuel: 'contenu sexuel', harcelement: 'harcèlement',
  mineur: 'mise en danger d\'un mineur', triche: 'triche', spam: 'spam', autre: 'autre' };
const reportQuota = new Map(); // reporter → { hour, n }

// Renvoie { ok, message, hideTag?, mute? } ou lève { status, message }
export function report(player, body = {}) {
  const kind = String(body.kind ?? '');
  if (!['tag', 'joueur', 'pnj', 'appel', 'idee'].includes(kind)) throw httpError(400, 'Signalement inconnu.');
  const reason = REASONS[body.reason] ? body.reason : 'autre';
  const note = String(body.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const now = Date.now();
  const qd = reportQuota.get(player.id) ?? { hour: now, n: 0 };
  if (now - qd.hour > 3600_000) { qd.hour = now; qd.n = 0; }
  if (qd.n >= 12) throw httpError(429, 'Tu as déjà beaucoup signalé cette heure-ci, merci !');
  qd.n++; reportQuota.set(player.id, qd);

  const row = {
    kind, target: null, target_player: null, target_name: null,
    reporter: player.id, reporter_name: player.name, reason, note,
    excerpt: null, image: null, status: 'open', decision: null, created_at: now,
  };
  const out = { ok: true, message: 'Merci, signalement envoyé à la modération.' };

  if (kind === 'tag') {
    const tag = st.tagRow.get(String(body.target ?? ''));
    if (!tag) throw httpError(404, 'Ce tag n’existe plus.');
    if (tag.player_id === player.id) throw httpError(400, 'C’est ton propre tag !');
    if (st.alreadyReported.get('tag', tag.id, player.id)) return { ok: true, message: 'Déjà signalé, merci.' };
    Object.assign(row, {
      target: tag.id, target_player: tag.player_id, target_name: tag.author, image: tag.image,
      excerpt: JSON.stringify(publicTag(tag)),
    });
    st.addReport.run(row);
    // 3 joueurs différents → masqué chez tous en attendant la décision
    if (!tag.hidden && st.distinctReporters.get('tag', tag.id, now - 7 * DAY).n >= 3) {
      st.hideTag.run(1, tag.id);
      out.hideTag = tag.id;
      out.message = 'Merci : ce tag est masqué en attendant la modération.';
    }
    return out;
  }
  if (kind === 'joueur') {
    const target = st.playerByName.get(String(body.target ?? '').slice(0, 20));
    if (!target) throw httpError(404, 'Joueur introuvable (les bots ne se signalent pas).');
    if (target.id === player.id) throw httpError(400, 'Tu ne peux pas te signaler toi-même.');
    if (st.alreadyReported.get('joueur', target.name, player.id)) return { ok: true, message: 'Déjà signalé, merci.' };
    Object.assign(row, {
      target: target.name, target_player: target.id, target_name: target.name,
      excerpt: JSON.stringify(recentChat.get(target.id) ?? []),
    });
    st.addReport.run(row);
    // 3 joueurs différents en une heure → silence 1 h, en attendant la décision
    if (st.distinctReporters.get('joueur', target.name, now - 3600_000).n >= 3 && target.muted_until < now) {
      sanction(target.id, 'mute', 1, 'signalé par plusieurs joueurs');
      out.mute = target.id;
    }
    return out;
  }
  if (kind === 'idee') { // proposition d'un panneau (idees.js)
    const x = db.prepare(`SELECT i.id, i.text, i.player_id, p.name FROM ideas i JOIN players p ON p.id = i.player_id WHERE i.id = ?`).get(Number(body.target));
    if (!x) throw httpError(404, 'Cette proposition n’existe plus.');
    if (x.player_id === player.id) throw httpError(400, 'C’est ta propre proposition !');
    const cle = String(x.id);
    if (st.alreadyReported.get('idee', cle, player.id)) return { ok: true, message: 'Déjà signalé, merci.' };
    Object.assign(row, { target: cle, target_player: x.player_id, target_name: x.name, excerpt: JSON.stringify([{ text: x.text }]) });
    st.addReport.run(row);
    if (st.distinctReporters.get('idee', cle, now - 7 * DAY).n >= 3) db.prepare(`UPDATE ideas SET hidden = 1 WHERE id = ?`).run(x.id);
    return out;
  }
  if (kind === 'pnj') {
    const npc = String(body.target ?? '').slice(0, 24);
    Object.assign(row, {
      target: npc,
      excerpt: JSON.stringify({ replique: String(body.reply ?? '').slice(0, 500), journal: st.npcRecent.all(player.id, npc) }),
    });
    st.addReport.run(row);
    return out;
  }
  // appel : contestation d'une décision (tag retiré, silence, bombe confisquée…)
  if (!note) throw httpError(400, 'Explique en quelques mots ce que tu contestes.');
  Object.assign(row, { target: player.name, target_player: player.id, target_name: player.name });
  st.addReport.run(row);
  return { ok: true, message: 'Contestation envoyée : un humain va regarder.' };
}

function publicTag(t) {
  return { id: t.id, px: t.px, py: t.py, pz: t.pz, qx: t.qx, qy: t.qy, qz: t.qz, qw: t.qw, size: t.size, author: t.author, player_id: t.player_id, created_at: t.created_at };
}

// --- Administration ---------------------------------------------------------------
export function adminListing() {
  const now = Date.now();
  const parse = (r) => {
    let excerpt = null;
    try { excerpt = r.excerpt ? JSON.parse(r.excerpt) : null; } catch { excerpt = r.excerpt; }
    return { ...r, excerpt };
  };
  return {
    open: st.openReports.all().map(parse),
    auto: st.autoReports.all().map(parse),
    sanctions: st.sanctioned.all(now, now, now).map((p) => ({
      id: p.id, name: p.name, reason: p.sanction_reason,
      mute: p.muted_until > now ? p.muted_until : 0,
      ban: p.banned_until > now ? p.banned_until : 0,
      notag: p.notag_until > now ? p.notag_until : 0,
    })),
    reasons: REASONS,
  };
}

// Décision sur un dossier → { ok, broadcast?: message à diffuser, kick?: playerId }
export function adminDecide(id, action, opts = {}) {
  const r = st.reportById.get(Number(id));
  if (!r) throw httpError(404, 'Dossier introuvable.');
  const now = Date.now();
  const res = { ok: true };
  const close = (decision) => {
    if (r.status === 'open') st.closeSameTarget.run(decision, now, r.kind, r.target);
    st.closeReport.run(decision, now, r.id);
  };
  if (action === 'classer') { close('classé sans suite'); return res; }
  if (action === 'supprimer') {
    if (!r.target || !r.kind.startsWith('tag')) throw httpError(400, 'Rien à supprimer.');
    st.deleteTag.run(r.target);
    res.broadcast = { t: 'tagDel', id: r.target };
    close('tag supprimé');
    return res;
  }
  if (action === 'retablir') {
    if (!r.kind.startsWith('tag')) throw httpError(400, 'Rien à rétablir.');
    const t = st.tagRow.get(r.target);
    if (t) {
      st.hideTag.run(0, t.id);
      res.broadcast = { t: 'tag', tag: { ...publicTag(t), image: t.image } };
    } else {
      // tag retiré par l'IA : reposé tel quel (image gardée 30 jours)
      let x = null;
      try { x = JSON.parse(r.excerpt); } catch { /* */ }
      if (!x || !r.image) throw httpError(410, 'Image expirée, impossible de le reposer.');
      st.restoreTag.run(r.target, r.target_player, r.image, x.px, x.py, x.pz, x.qx, x.qy, x.qz, x.qw, x.size, now);
      res.broadcast = { t: 'tag', tag: { id: r.target, image: r.image, px: x.px, py: x.py, pz: x.pz, qx: x.qx, qy: x.qy, qz: x.qz, qw: x.qw, size: x.size, author: r.target_name } };
    }
    close('rétabli');
    return res;
  }
  if (['mute', 'ban', 'notag'].includes(action)) {
    if (!r.target_player) throw httpError(400, 'Aucun joueur visé par ce dossier.');
    const s = sanction(r.target_player, action, opts.hours, opts.reason || REASONS[r.reason] || r.reason);
    if (!s) throw httpError(404, 'Joueur introuvable.');
    if (action === 'ban') res.kick = r.target_player;
    res.sanction = { player: r.target_player, kind: action, until: s.until, reason: opts.reason || REASONS[r.reason] || r.reason };
    close(`${action} ${Math.round(Number(opts.hours) || 24)} h`);
    return res;
  }
  throw httpError(400, 'Action inconnue.');
}

export function adminSanction(name, kind, hours, reason) {
  const p = st.playerByName.get(String(name ?? ''));
  if (!p) throw httpError(404, 'Joueur introuvable.');
  const s = sanction(p.id, kind, hours, reason);
  if (!s) throw httpError(400, 'Sanction inconnue.');
  return { ok: true, playerId: p.id, until: s.until, kind };
}

export function trimPlayerTags(playerId, max) {
  const ids = st.playerTags.all(playerId).map((r) => r.id);
  const gone = ids.slice(0, Math.max(0, ids.length - max));
  for (const id of gone) st.deleteTag.run(id);
  return gone;
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}
