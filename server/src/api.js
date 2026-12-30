import { TIME_ID, DRIFT_ID, LIMIT_MS } from '../../shared/choulans.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import { db, q, insertTagWithLimit } from './db.js';
import { aiAvailable, generateGame } from './ai.js';
import { npcTalk, npcForget, npcQuest, npcQuestDone, npcQuestCurrent, npcQuestCancel, voixDe, MISSION_XP } from './npcTalk.js';
import { ttsAvailable, ttsFile, ttsFlux } from './tts.js';
import { pocketReveiller } from './pocket.js';
import { sttAvailable, transcribe, validWav } from './stt.js';
import express from 'express';
import { dictionary as i18nDict, translate as i18nTranslate } from './i18n.js';
import { publicState as quartiersState, setCrew, crewOf, onTagPlaced, onTagRemoved } from './territory.js';
import { broadcast, policeRaid, kickPlayer, policeTag, sendToPlayer, setSanctionHook, annoncerSoie, annoncerBijoux, annoncerSertis, positionDe, patrouilles } from './ws.js';
import {
  badName, banOf, clientIp, ipHash, checkTagImage, recordTagRefusal, motifLabel, noTagOf,
  report, adminListing, adminDecide, adminSanction, setAge16, trimPlayerTags, sanction,
} from './moderation.js';

setSanctionHook((playerId, kind, hours, reason) => sanction(playerId, kind, hours, reason));
import { bumpDaily, getDailyStatus } from './daily.js';
import { lister as listerIdees, proposer as proposerIdee, voter as voterIdee, decider as deciderIdee, avisVu } from './idees.js';
import { imageDuTag, pionniers } from './pionniers.js';
import { reserveMonde, REFUS } from '../../shared/salle-reservee.js';
import { goneState, goneAction, questStep, GONE_ITEM, finirUneFois, REMPART_XP } from './quests.js';
import { etatCanuts, tisser, porter } from './canuts.js';
import { etatCristaux, recolter, fabriquer, porterBijoux, sertir } from './cristaux.js';
import { acheter, etatArgent, payerCourse, payerMission, recordAvant } from './argent.js';
import { CATALOGUE } from '../../shared/argent.js';
import { PIECES } from '../../shared/cristaux.js';
import { routesComptes, creerFrein } from './comptes.js';

export const api = Router();

const GAME_COOLDOWN_MS = 120_000;
const MAX_CUSTOM_GAMES = 30;
const MAX_IMAGE_BYTES = 400_000;
const INVENTORY_ITEMS = new Set([
  'jetpack', 'rc-plane', 'radio',
  'weapon:marteau', 'weapon:pompe', 'weapon:minigun', 'weapon:bazooka',
  'weapon:akimbo', // double pistolets (hors quête d'arsenal, volontairement)
  'weapon:sniper', // fusil de précision (idem)
  'weapon:baton', // le bâton de Guignol, gagné au castelet
  // École de pilotage : brevets délivrés côté client (progression douce,
  // pas d'enjeu compétitif), conservés avec le compte.
  'brevet-rc', 'brevet-avion',
  ...CATALOGUE.map((a) => a.id), // armes et accessoires de l'armurier
  GONE_ITEM, // carte dédicacée de Guignol (quête « Le Gone de trop »)
]);
// Objets de quête : versés par le serveur seulement, jamais par /me/inventory
const QUEST_ITEMS = new Set([GONE_ITEM, 'weapon:akimbo', ...CATALOGUE.map((a) => a.id)]); // (achetés chez l'armurier : argent.js)
const ARSENAL_ITEMS = [
  'weapon:marteau', 'weapon:pompe', 'weapon:minigun', 'weapon:bazooka', 'radio',
];
const ARSENAL_XP = 150;

function playerInventory(player) {
  try {
    const items = JSON.parse(player?.inventory || '[]');
    return Array.isArray(items)
      ? [...new Set(items.filter((id) => typeof id === 'string' && INVENTORY_ITEMS.has(id)))]
      : [];
  } catch {
    return [];
  }
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const player = token ? q.playerByToken.get(token) : null;
  if (!player) return res.status(401).json({ error: 'Non authentifié.' });
  const ban = banOf(player, null);
  if (ban) return res.status(403).json({ error: ban, banned: true });
  req.player = player;
  next();
}

function validImageDataUrl(data) {
  return (
    typeof data === 'string' &&
    /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(data) &&
    data.length <= MAX_IMAGE_BYTES
  );
}

// --- Joueurs -------------------------------------------------------------

// Le code secret (facultatif) protège le pseudo : haché avec l'id du joueur
// en sel, jamais stocké en clair.
function hashPin(playerId, pin) {
  return crypto.createHash('sha256').update(`${playerId}:${pin}`).digest('hex');
}
function validPin(pin) {
  return typeof pin === 'string' && pin.length >= 4 && pin.length <= 24;
}

const session = (p) => ({ id: p.id, name: p.name, token: p.token, inventory: playerInventory(p), arsenalQuest: p.arsenal_quest ?? 0 });
/** un nouveau joueur → { joueur } ou { status, error } */
function creerJoueur(nom, pin) {
  const name = String(nom ?? '').trim();
  if (!/^[\p{L}\p{N} _.-]{2,16}$/u.test(name)) return { status: 400, error: 'Pseudo invalide (2 à 16 caractères).' };
  if (q.playerByName.get(name)) return { status: 409, error: 'Ce pseudo est déjà pris.' };
  if (badName(name)) return { status: 400, error: 'Ce pseudo n’est pas accepté ici, choisis-en un autre.' };
  const id = crypto.randomUUID(), token = crypto.randomBytes(24).toString('hex');
  q.createPlayer.run(id, name, token, Date.now());
  if (pin) q.setPin.run(hashPin(id, pin), id);
  return { joueur: q.playerByToken.get(token) };
}
const freinCode = creerFrein(8), freinPseudo = creerFrein(60);

api.post('/register', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const pin = String(req.body?.pin ?? '').trim();
  if (pin && !validPin(pin)) {
    return res.status(400).json({ error: 'Code secret : 4 à 24 caractères.' });
  }
  const ip = ipHash(clientIp(req)), ipBan = banOf(null, ip);
  if (ipBan) return res.status(403).json({ error: ipBan, banned: true });
  const existing = q.playerByName.get(name);
  if (existing?.pin_hash) {
    // Pseudo protégé + bon code secret → c'est une CONNEXION
    const qui = `${ip}:${existing.id}`;
    if (pin && (freinCode.bloque(qui) || freinPseudo.bloque(existing.id))) return res.status(429).json({ error: 'Trop d’essais. Réessaie dans un quart d’heure.' });
    if (pin && existing.pin_hash === hashPin(existing.id, pin)) return res.json(session(existing));
    if (pin) { freinCode.rate(qui); freinPseudo.rate(existing.id); }
    return res.status(409).json({ error: pin ? 'Ce n’est pas le bon code secret.' : 'Ce pseudo est protégé — entre son code secret pour le récupérer.' });
  }
  if (existing?.google_id) return res.status(409).json({ error: 'Ce pseudo est protégé : connecte-toi avec Google pour le récupérer.' });
  const neuf = creerJoueur(name, pin);
  if (neuf.error) return res.status(neuf.status).json({ error: neuf.error });
  res.json(session(neuf.joueur));
});

routesComptes(api, {
  auth, session, creerJoueur, inventaire: playerInventory,
  joueurDe: (req) => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? q.playerByToken.get(h.slice(7)) ?? null : null; },
  bannis: (req, joueur = null) => banOf(joueur, joueur ? null : ipHash(clientIp(req))),
});

// Protéger (ou changer le code de) son pseudo une fois connecté
api.post('/me/pin', auth, (req, res) => {
  const pin = String(req.body?.pin ?? '').trim();
  if (!validPin(pin)) {
    return res.status(400).json({ error: 'Code secret : 4 à 24 caractères.' });
  }
  q.setPin.run(hashPin(req.player.id, pin), req.player.id);
  res.json({ ok: true });
});

api.get('/me', auth, (req, res) => {
  res.json({
    id: req.player.id,
    name: req.player.name,
    admin: Boolean(req.player.is_admin),
    protected: Boolean(req.player.pin_hash || req.player.google_id),
    code: Boolean(req.player.pin_hash), google: Boolean(req.player.google_id),
    inventory: playerInventory(req.player),
    arsenalQuest: req.player.arsenal_quest ?? 0,
    age16: Boolean(req.player.age16),
    crew: crewOf(req.player.id),
  });
});

// --- Traductions de l'interface (version anglaise, i18n.js) ---------------
api.get('/i18n/:lang', (req, res) => {
  const d = i18nDict(req.params.lang);
  if (!d) return res.status(404).json({ error: 'Langue inconnue.' });
  res.set('Cache-Control', 'no-cache').json({ dict: d });
});
api.post('/i18n/:lang', express.json({ limit: '64kb' }), async (req, res) => {
  try {
    res.json({ dict: await i18nTranslate(req.params.lang, req.body?.texts, ipHash(clientIp(req))) });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// --- Guerre des quartiers ---------------------------------------------------
api.get('/quartiers', (req, res) => {
  res.json(quartiersState());
});
api.post('/me/crew', auth, (req, res) => {
  try {
    res.json(setCrew(req.player.id, String(req.body?.crew ?? '')));
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Dialogues IA réservés aux 16 ans et plus (déclaration du joueur)
api.post('/me/age16', auth, (req, res) => {
  setAge16(req.player.id);
  res.json({ ok: true });
});

// Un objet est ajouté une seule fois. Le serveur garde la source de vérité
// afin que l'inventaire suive un pseudo protégé sur un nouvel appareil.
api.post('/me/inventory', auth, (req, res) => {
  const id = String(req.body?.id ?? '');
  if (!INVENTORY_ITEMS.has(id) || QUEST_ITEMS.has(id)) {
    return res.status(400).json({ error: 'Objet inconnu.' });
  }
  const inventory = playerInventory(req.player);
  if (!inventory.includes(id)) {
    inventory.push(id);
    q.setInventory.run(JSON.stringify(inventory), req.player.id);
  }
  res.json({ ok: true, inventory });
});

// Quête de l'armurier : le serveur vérifie les quatre armes et la radio avant de
// verser la récompense. L'UPDATE conditionnel rend les +150 XP impossibles à
// réclamer deux fois, même avec deux requêtes simultanées.
api.post('/quests/arsenal', auth, (req, res) => {
  const action = String(req.body?.action ?? '');
  let xpGain = 0;
  if (action === 'start') {
    q.startArsenalQuest.run(req.player.id);
  } else if (action === 'complete') {
    const fresh = q.playerById.get(req.player.id);
    if ((fresh?.arsenal_quest ?? 0) < 1) {
      return res.status(409).json({ error: 'Parle d’abord à l’armurier.' });
    }
    const inventory = playerInventory(fresh);
    const missing = ARSENAL_ITEMS.filter((id) => !inventory.includes(id));
    if (missing.length) {
      return res.status(409).json({ error: 'Il reste de l’équipement à retrouver.', missing });
    }
    const info = q.completeArsenalQuest.run(ARSENAL_XP, req.player.id);
    if (info.changes) xpGain = ARSENAL_XP;
  } else {
    return res.status(400).json({ error: 'Action de quête inconnue.' });
  }
  const player = q.playerById.get(req.player.id);
  res.json({
    ok: true,
    status: player.arsenal_quest ?? 0,
    xp: player.xp,
    xpGain,
  });
});

// Le porte-monnaie, l'armurier et les patrouilles (argent.js, patrouilles.js) : le client ne dit jamais un montant
api.get('/argent', auth, (req, res) => res.json(etatArgent(req.player.id)));
api.post('/argent/acheter', auth, (req, res) => {
  const out = acheter(req.player.id, String(req.body?.id ?? ''), playerInventory(q.playerById.get(req.player.id)), (inv) => q.setInventory.run(JSON.stringify(inv), req.player.id));
  if (out.erreur) return res.status(409).json({ error: out.erreur });
  res.json({ ...out, inventory: playerInventory(q.playerById.get(req.player.id)) });
});
api.post('/patrouille', auth, (req, res) => {
  if (req.body?.stop) return res.json({ ok: patrouilles.abandonner(req.player.id) });
  if (!positionDe(req.player.id)) return res.status(409).json({ error: 'Tu n’es pas en ligne.' });
  const out = patrouilles.commencer(req.player.id, String(req.body?.type ?? ''), q.playerProgress.get(req.player.id)?.xp ?? 0);
  if (out.erreur) return res.status(409).json({ error: out.erreur });
  res.json(out);
});

// L'atelier des canuts (canuts.js) : mètres de soie tissés et foulard porté
api.get('/canuts', auth, (req, res) => res.json(etatCanuts(req.player.id)));
api.post('/canuts/tisser', auth, (req, res) => {
  const out = tisser(req.player.id, req.body?.n, req.body?.q);
  if (out.palier) annoncerSoie(req.player.id, out.soie);
  if (out.metre) broadcast({ t: 'leaderboard', gameId: 'canuts', rows: q.leaderboard.all('canuts') });
  res.json({ ...out, xp: q.playerById.get(req.player.id).xp });
});
api.post('/canuts/foulard', auth, (req, res) => {
  const out = porter(req.player.id, req.body?.soie);
  if (!out) return res.status(400).json({ error: 'Cette soie n’est pas encore tissée.' });
  annoncerSoie(req.player.id, out.soie);
  res.json(out);
});

// Les cristaux de Chamonix (cristaux.js) : fours vidés, bijoux fabriqués et portés
api.get('/cristaux', auth, (req, res) => res.json(etatCristaux(req.player.id)));
const cristaux = (res, req, out) => (!out || out.erreur ? res.status(400).json({ error: out?.erreur ?? 'Tu n’as pas encore fabriqué ça.' })
  : res.json({ ...out, xp: q.playerById.get(req.player.id).xp }));
api.post('/cristaux/recolter', auth, (req, res) => {
  const out = recolter(req.player.id, req.body ?? {}, positionDe(req.player.id));
  if (!out.erreur) broadcast({ t: 'leaderboard', gameId: 'cristaux', rows: q.leaderboard.all('cristaux') });
  cristaux(res, req, out);
});
api.post('/cristaux/fabriquer', auth, (req, res) => {
  const out = fabriquer(req.player.id, req.body?.piece);
  if (!out.erreur) {
    annoncerBijoux(req.player.id, out.bj);
    broadcast({ t: 'leaderboard', gameId: 'bijoux', rows: q.leaderboard.all('bijoux') });
    // la cape et la couronne se fêtent : tout le monde l'apprend
    if (out.fait >= 3) broadcast({ t: 'bijou', p: req.player.name, m: out.fait, nom: PIECES[out.fait].nom });
  }
  cristaux(res, req, out);
});
// une pierre sertie sur une lame, chez le coutelier (shared/sertissage.js)
api.post('/cristaux/sertir', auth, (req, res) => {
  const out = sertir(req.player.id, req.body ?? {});
  if (!out.erreur) annoncerSertis(req.player.id, out.st);
  cristaux(res, req, out);
});
api.post('/cristaux/porter', auth, (req, res) => {
  const out = porterBijoux(req.player.id, req.body?.bj);
  if (out) annoncerBijoux(req.player.id, out.bj);
  cristaux(res, req, out);
});

// Quêtes à étapes (quests.js) : état, puis passages d'étape validés par le
// serveur. « Le Gone de trop » : cards → half (fresque|canuts) → choose
// (secret|parle) → finish (après le délai).
api.get('/quests', auth, (req, res) => {
  res.json({ gone: goneState(req.player.id), coco: questStep(req.player.id, 'coco') });
});
// Actes du fort des Gones : une récompense par acte, une seule fois (l'histoire elle-même est gardée sur l'appareil)
for (const acte of ['rempart', 'fleur']) api.post(`/quests/${acte}`, auth, (req, res) => {
  const xpGain = finirUneFois(req.player.id, acte) ? REMPART_XP : 0;
  if (xpGain) q.addXp.run(xpGain, req.player.id);
  res.json({ ok: true, xpGain, xp: q.playerById.get(req.player.id).xp });
});
api.post('/quests/gone', auth, (req, res) => {
  try {
    const out = goneAction(req.player.id, String(req.body?.action ?? ''), req.body ?? {}, (item) => {
      const inventory = playerInventory(q.playerById.get(req.player.id));
      if (!inventory.includes(item)) {
        inventory.push(item);
        q.setInventory.run(JSON.stringify(inventory), req.player.id);
      }
    });
    res.json({ ok: true, ...out, xp: q.playerById.get(req.player.id).xp });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// --- Administration -------------------------------------------------------

function adminOnly(req, res, next) {
  if (!req.player.is_admin) return res.status(403).json({ error: 'Réservé aux admins.' });
  next();
}

api.post('/admin/login', auth, (req, res) => {
  const key = process.env.ADMIN_KEY;
  if (!key) {
    return res.status(503).json({ error: "ADMIN_KEY n'est pas configurée sur le serveur." });
  }
  if (String(req.body?.key ?? '') !== key) {
    return res.status(403).json({ error: 'Clé admin incorrecte.' });
  }
  q.setAdmin.run(req.player.id);
  res.json({ ok: true });
});

// --- Modération (panneau admin, touche P) ---------------------------------
api.get('/admin/moderation', auth, adminOnly, (req, res) => {
  res.json(adminListing());
});

const SANCTION_TEXT = {
  mute: (u) => `🔇 Un modérateur t'a réduit au silence jusqu'au ${u}`,
  notag: (u) => `🎨 Un modérateur a confisqué ta bombe jusqu'au ${u}`,
};
const frDate = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });

api.post('/admin/moderation/:id', auth, adminOnly, (req, res) => {
  try {
    const out = adminDecide(req.params.id, String(req.body?.action ?? ''), {
      hours: req.body?.hours, reason: String(req.body?.reason ?? '').slice(0, 160),
    });
    if (out.broadcast) broadcast(out.broadcast);
    if (out.sanction) notifySanction(out.sanction.player, out.sanction.kind, out.sanction.until, out.sanction.reason);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

api.post('/admin/sanction', auth, adminOnly, (req, res) => {
  try {
    const kind = String(req.body?.kind ?? '');
    const reason = String(req.body?.reason ?? '').slice(0, 160);
    const out = adminSanction(req.body?.name, kind, req.body?.hours, reason);
    notifySanction(out.playerId, kind, out.until, reason);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Motif communiqué au joueur (DSA, art. 17) ; ban = déconnexion immédiate
function notifySanction(playerId, kind, until, reason) {
  const why = reason ? ` (${reason})` : '';
  if (kind === 'ban') kickPlayer(playerId, `Compte suspendu jusqu'au ${frDate(until)}${why}.`);
  else if (kind === 'lever') sendToPlayer(playerId, { t: 'modo', text: '✅ Tes sanctions ont été levées.' });
  else if (SANCTION_TEXT[kind]) sendToPlayer(playerId, { t: 'modo', text: `${SANCTION_TEXT[kind](frDate(until))}${why}.` });
}

api.delete('/tags/:id', auth, adminOnly, (req, res) => {
  const info = q.deleteTag.run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: 'Tag introuvable.' });
  broadcast({ t: 'tagDel', id: req.params.id });
  onTagRemoved();
  res.json({ ok: true });
});

api.delete('/tags', auth, adminOnly, (req, res) => {
  const info = q.deleteAllTags.run();
  broadcast({ t: 'tagsClear' });
  res.json({ ok: true, deleted: info.changes });
});

// --- État du monde -------------------------------------------------------

api.get('/state', (req, res) => {
  const games = q.listGames.all();
  const leaderboards = {};
  for (const g of games) leaderboards[g.id] = q.leaderboard.all(g.id);
  res.json({ games, tags: q.listTags.all(), leaderboards });
});

api.get('/games/:id', (req, res) => {
  const game = q.gameById.get(req.params.id);
  if (!game) return res.status(404).json({ error: 'Borne introuvable.' });
  res.json({
    id: game.id,
    title: game.title,
    builtin: Boolean(game.builtin),
    html: game.builtin ? null : game.html,
  });
});

// --- Scores --------------------------------------------------------------

api.post('/scores', auth, (req, res) => {
  const { gameId, score, accuracy } = req.body ?? {};
  const game = q.gameById.get(String(gameId ?? ''));
  if (!game) return res.status(404).json({ error: 'Borne introuvable.' });
  // (ces totaux-là, seul le serveur les compte : canuts.js, cristaux.js)
  if (['canuts', 'cristaux', 'bijoux'].includes(game.id)) return res.status(400).json({ error: 'Ce score se gagne autrement.' });

  const s = Math.floor(Number(score));
  if (!Number.isFinite(s) || s < 0 || s > 1_000_000_000) {
    return res.status(400).json({ error: 'Score invalide.' });
  }
  // Limites du parcours de 1,77 km. Le client mesure le passage des portes.
  if ((game.id === TIME_ID && s > LIMIT_MS - 15000) ||
      (game.id === DRIFT_ID && s > 100000)) {
    return res.status(400).json({ error: 'Résultat hors limites pour La Choulans.' });
  }
  let acc = null;
  if (accuracy !== undefined && accuracy !== null) {
    acc = Number(accuracy);
    if (!Number.isFinite(acc) || acc < 0 || acc > 100) acc = null;
  }

  const avant = recordAvant(req.player.id, game.id);
  q.addScore.run(req.player.id, game.id, s, acc, Date.now());
  // XP proportionnelle au score, bornée pour rester saine
  const xpGain = Math.max(2, Math.min(80, Math.floor(s / 100)));
  q.addXp.run(xpGain, req.player.id);
  const leaderboard = q.leaderboard.all(game.id);
  broadcast({ t: 'leaderboard', gameId: game.id, rows: leaderboard });
  const daily = bumpDaily(req.player.id, 'arcade');
  res.json({
    ok: true, leaderboard, xpGain, daily, argent: payerCourse(req.player.id, game.id, s, avant) ?? undefined,
    xp: q.playerProgress.get(req.player.id).xp,
  });
});

// Progression du joueur : XP + compteurs + meilleurs scores par borne
api.get('/progress', auth, (req, res) => {
  const p = q.playerProgress.get(req.player.id);
  const best = {};
  for (const row of q.bestScoresByPlayer.all(req.player.id)) {
    best[row.game_id] = row.score;
  }
  res.json({
    xp: p.xp,
    tagsPosted: p.tags_posted,
    kills: p.kills_total,
    best,
  });
});

api.get('/leaderboard/:gameId', (req, res) => {
  res.json({ rows: q.leaderboard.all(req.params.gameId) });
});

// --- Tags (graffiti) -----------------------------------------------------

api.post('/tag-images', auth, (req, res) => {
  const name = String(req.body?.name ?? 'tag').trim().slice(0, 24) || 'tag';
  const data = req.body?.data;
  if (!validImageDataUrl(data)) {
    return res.status(400).json({ error: 'Image de tag invalide ou trop lourde.' });
  }
  const id = crypto.randomUUID();
  q.createTagImage.run(id, req.player.id, name, data, Date.now());
  res.json({ id, name, data });
});

api.get('/tag-images', auth, (req, res) => {
  res.json({ images: q.tagImagesByPlayer.all(req.player.id) });
});

// Cadence des tags par compte (en plus du plafond global de 600)
const TAG_MIN_GAP_MS = 3000;
const TAG_PER_HOUR = 40;
const TAGS_PER_PLAYER = 25; // au-delà, son plus ancien tag s'efface
const tagRate = new Map(); // playerId → { last, hour, n }

api.post('/tags', auth, (req, res) => {
  const { image, p, quat, size } = req.body ?? {};
  const noTag = noTagOf(req.player);
  if (noTag) return res.status(403).json({ error: noTag });
  const now0 = Date.now();
  const rate = tagRate.get(req.player.id) ?? { last: 0, hour: now0, n: 0 };
  if (now0 - rate.last < TAG_MIN_GAP_MS) return res.status(429).json({ error: 'Doucement avec la bombe, gone !' });
  if (now0 - rate.hour > 3600_000) { rate.hour = now0; rate.n = 0; }
  if (rate.n >= TAG_PER_HOUR) return res.status(429).json({ error: 'Assez de tags pour cette heure, la bombe est vide !' });
  if (!validImageDataUrl(image)) {
    return res.status(400).json({ error: 'Image de tag invalide.' });
  }
  const pos = Array.isArray(p) ? p.map(Number) : [];
  const rot = Array.isArray(quat) ? quat.map(Number) : [];
  const sz = Number(size);
  if (
    pos.length !== 3 || rot.length !== 4 ||
    pos.some((v) => !Number.isFinite(v) || Math.abs(v) > 2000) ||
    rot.some((v) => !Number.isFinite(v) || Math.abs(v) > 1.001) ||
    !Number.isFinite(sz) || sz < 0.4 || sz > 6
  ) {
    return res.status(400).json({ error: 'Placement de tag invalide.' });
  }
  const chasseGardee = reserveMonde(...pos); // salle d'arcade et mur des pionniers
  if (chasseGardee) return res.status(403).json({ error: REFUS[chasseGardee] });

  rate.last = now0; rate.n++;
  tagRate.set(req.player.id, rate);
  const id = crypto.randomUUID();
  insertTagWithLimit([id, req.player.id, image, ...pos, ...rot, sz, Date.now()]);
  for (const old of trimPlayerTags(req.player.id, TAGS_PER_PLAYER)) broadcast({ t: 'tagDel', id: old });
  const tag = {
    id, image,
    px: pos[0], py: pos[1], pz: pos[2],
    qx: rot[0], qy: rot[1], qz: rot[2], qw: rot[3],
    size: sz,
    author: req.player.name,
  };
  broadcast({ t: 'tag', tag });

  // Guerre des quartiers : le tag pèse pour le crew de son auteur ; XP × 1,5
  // dans un quartier que son crew tient déjà
  const turf = onTagPlaced(id, req.player.id, pos[0], pos[2]);
  if (!turf.bonus) policeTag(req.player.id, turf.quartier, pos[0], pos[2]);
  const xpGain = turf.bonus ? 22 : 15;

  // Progression : +15 XP par tag, et la guerre de tags « ROI DU GRAFF »
  // réutilise le circuit des scores (score = total de tags posés)
  q.addXp.run(xpGain, req.player.id);
  q.bumpTagsPosted.run(req.player.id);
  const progress = q.playerProgress.get(req.player.id);
  q.addScore.run(req.player.id, 'graff', progress.tags_posted, null, Date.now());
  broadcast({ t: 'leaderboard', gameId: 'graff', rows: q.leaderboard.all('graff') });
  const daily = bumpDaily(req.player.id, 'tag');

  res.json({ tag, xp: progress.xp, xpGain, daily, quartier: turf.quartier, crew: turf.crew, bonus: turf.bonus });

  // MODÉRATION : le tag est déjà visible de tous ; Claude Haiku le regarde
  // juste après. Refusé → retiré partout, motif au joueur, et la police
  // municipale débarque (ws.js policeRaid).
  const author = req.player;
  checkTagImage(image).then((v) => {
    if (v.ok) return;
    const info = q.deleteTag.run(id);
    if (!info.changes) return;
    broadcast({ t: 'tagDel', id });
    onTagRemoved();
    const { notag } = recordTagRefusal({ ...tag, created_at: Date.now() }, author, v);
    const raison = `${motifLabel(v.motif)}${v.raison ? ` (${v.raison})` : ''}`;
    sendToPlayer(author.id, {
      t: 'modo',
      text: `🚨 Ton tag a été retiré : ${raison}. Tu peux contester (⚑ Signaler → Contester).${notag ? ' Bombe confisquée 24 h (3 refus cette semaine).' : ''}`,
    });
    policeRaid(author.id, motifLabel(v.motif));
  }).catch((err) => console.error('Modération du tag :', err?.message ?? err));
});

// --- Signalements (DSA : mécanisme de notification) -------------------------
api.post('/report', auth, (req, res) => {
  try {
    const out = report(req.player, req.body ?? {});
    if (out.hideTag) broadcast({ t: 'tagDel', id: out.hideTag });
    if (out.mute) sendToPlayer(out.mute, { t: 'modo', text: '🔇 Plusieurs joueurs t’ont signalé : silence pour 1 h, le temps qu’un modérateur regarde.' });
    res.json({ ok: true, message: out.message });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// --- Panneaux « idées » et « bugs » (idees.js) -------------------------------
const essai = (fn) => (req, res) => {
  try { res.json(fn(req) ?? { ok: true }); } catch (err) { res.status(err.status ?? 500).json({ error: err.message }); }
};
api.get('/idees', auth, essai((req) => ({ liste: listerIdees(req.player), admin: Boolean(req.player.is_admin) })));
api.post('/idees', auth, essai((req) => {
  const id = proposerIdee(req.player, req.body ?? {});
  broadcast({ t: 'idees' });
  return { ok: true, id };
}));
api.post('/idees/:id/vote', auth, essai((req) => voterIdee(req.player, req.params.id, Number(req.body?.v))));
api.post('/idees/:id/statut', auth, adminOnly, essai((req) => {
  const { playerId, notice } = deciderIdee(req.params.id, req.body ?? {});
  if (notice) sendToPlayer(playerId, { t: 'avis', ...notice });
  broadcast({ t: 'idees' });
}));
// le mur des pionniers (pionniers.js) : la liste, puis les tags un par un
api.get('/pionniers', auth, essai(() => ({ liste: pionniers() })));
api.get('/pionniers/tag/:id', auth, essai((req) => ({ image: imageDuTag(req.params.id) })));
api.post('/me/avis/:id', auth, essai((req) => avisVu(req.player.id, req.params.id)));

// --- Défis quotidiens ------------------------------------------------------

api.get('/daily', auth, (req, res) => {
  res.json(getDailyStatus(req.player.id));
});

// --- Génération IA de nouvelles bornes -----------------------------------

const gamesEnCours = new Set(); // créateurs dont une borne est en fabrication
api.post('/games', auth, async (req, res) => {
  if (!aiAvailable()) {
    return res.status(503).json({
      error: "L'éditeur IA est désactivé : ANTHROPIC_API_KEY n'est pas configurée sur le serveur.",
    });
  }
  const title = String(req.body?.title ?? '').trim();
  const prompt = String(req.body?.prompt ?? '').trim();
  if (title.length < 2 || title.length > 32) {
    return res.status(400).json({ error: 'Titre invalide (2 à 32 caractères).' });
  }
  if (prompt.length < 10 || prompt.length > 2000) {
    return res.status(400).json({ error: 'Description invalide (10 à 2000 caractères).' });
  }
  if (q.countCustomGames.get().n >= MAX_CUSTOM_GAMES) {
    return res.status(409).json({ error: 'La salle d’arcade est pleine (30 bornes créées).' });
  }
  const last = q.lastGameByCreator.get(req.player.id)?.t ?? 0;
  const wait = last + GAME_COOLDOWN_MS - Date.now();
  if (wait > 0) {
    return res.status(429).json({
      error: `Patiente ${Math.ceil(wait / 1000)}s avant de créer une nouvelle borne.`,
    });
  }

  // (19/12/2026) La génération dure 30 s à 2 min : la requête tenue ouverte
  // tombait en « Failed to fetch » (délai du mandataire) et clouait le joueur
  // devant le panneau. On répond TOUT DE SUITE ; la borne arrive par le
  // message `game` (à tous) + `gameDone` / `gameErr` (à son créateur).
  if (gamesEnCours.has(req.player.id)) {
    return res.status(429).json({ error: 'Ta borne précédente est encore en fabrication.' });
  }
  gamesEnCours.add(req.player.id);
  const createur = { id: req.player.id, name: req.player.name };
  res.status(202).json({ pending: true, title: title.toUpperCase() });
  (async () => {
    try {
      const html = await generateGame(title, prompt);
      const id = 'g_' + crypto.randomUUID().slice(0, 8);
      q.createGame.run(id, title.toUpperCase(), prompt, html, createur.id, Date.now());
      const meta = {
        id, title: title.toUpperCase(), builtin: 0, prompt,
        created_at: Date.now(), creator: createur.name,
      };
      broadcast({ t: 'game', game: meta });
      sendToPlayer(createur.id, { t: 'gameDone', title: meta.title, id });
    } catch (err) {
      console.error('Génération de borne échouée :', err);
      sendToPlayer(createur.id, { t: 'gameErr', title: title.toUpperCase(), error: 'La génération du jeu a échoué : ' + (err?.message ?? 'erreur inconnue') });
    } finally {
      gamesEnCours.delete(createur.id);
    }
  })();
});

// --- Dialogues avec les PNJ (Claude Haiku) + voix Piper -------------------

api.get('/npc/status', (req, res) => {
  res.json({ ai: aiAvailable(), tts: ttsAvailable(), stt: sttAvailable() });
});

api.post('/npc/talk', auth, async (req, res) => {
  const scene = req.body?.scene ?? {};
  try {
    const out = await npcTalk(req.player, String(req.body?.npc ?? ''), req.body?.message, {
      nuit: scene.nuit === true, pluie: scene.pluie === true, x: scene.x, z: scene.z, table: scene.table, appareil: scene.appareil, lieu: scene.lieu, lieux: scene.lieux, marche: scene.marche === true, argent: scene.argent, gps: scene.gps, lang: req.body?.lang === 'en' ? 'en' : 'fr', visage: req.body?.visage === true,
      micro: req.body?.micro === true, autres: req.body?.autres, // phrase dite au micro (shared/micro.js)
    });
    res.json(out);
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message, age: err.age || undefined });
  }
});

// Missions confiées par les PNJ (lieux réels envoyés par le client)
api.post('/npc/quest', auth, async (req, res) => {
  try {
    res.json(await npcQuest(req.player, String(req.body?.npc ?? ''), req.body?.places, req.body?.lang === 'en' ? 'en' : 'fr'));
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

api.get('/npc/quest', auth, (req, res) => {
  res.json({ mission: npcQuestCurrent(req.player) });
});

api.post('/npc/quest/cancel', auth, (req, res) => {
  npcQuestCancel(req.player);
  res.json({ ok: true });
});

api.post('/npc/quest/done', auth, (req, res) => {
  try {
    const out = npcQuestDone(req.player, String(req.body?.npc ?? ''));
    q.addXp.run(MISSION_XP, req.player.id);
    res.json({ ...out, argent: payerMission(req.player.id), xpGain: MISSION_XP, xp: q.playerProgress.get(req.player.id).xp });
  } catch (err) {
    res.status(err.status ?? 500).json({ error: err.message });
  }
});

// Dialogue ouvert : le moteur de voix se charge pendant le bonjour
api.post('/npc/open', auth, (req, res) => {
  const voix = voixDe(String(req.body?.npc ?? ''));
  if (voix) pocketReveiller(voix);
  res.json({ ok: true });
});

api.post('/npc/bye', auth, (req, res) => {
  npcForget(req.player, String(req.body?.npc ?? ''));
  res.json({ ok: true });
});

api.get('/tts/:id', async (req, res) => {
  try {
    // `?flux` : le son part au fil de sa fabrication (16 bits mono, cadence dans l'en-tête)
    if (req.query.flux !== undefined) {
      const suivi = await ttsFlux(req.params.id, (son, cadence) => {
        if (son && !res.headersSent) {
          res.set({ 'Content-Type': 'audio/l16', 'X-Cadence': String(cadence), 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
          res.flushHeaders();
        }
        if (res.destroyed) return; // parti entre-temps
        if (son) res.write(son); else res.end();
      });
      if (suivi) return;
    }
    const file = await ttsFile(req.params.id);
    if (!file) return res.status(404).json({ error: 'Réplique inconnue.' });
    res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    res.type('audio/wav').sendFile(file);
  } catch (err) {
    console.error('Synthèse vocale échouée :', err.message);
    res.status(500).json({ error: 'Synthèse vocale indisponible.' });
  }
});

// Micro → texte (whisper.cpp) : WAV 16 kHz mono envoyé brut, 15 s max
const sttLast = new Map(); // playerId → dernier envoi
api.post('/stt', auth, express.raw({ type: 'audio/wav', limit: '600kb' }), async (req, res) => {
  if (!sttAvailable()) return res.status(503).json({ error: 'Micro indisponible sur ce serveur.' });
  if (!validWav(req.body)) return res.status(400).json({ error: 'Audio invalide (WAV 16 kHz mono attendu).' });
  const now = Date.now();
  if (now - (sttLast.get(req.player.id) ?? 0) < 2500) {
    return res.status(429).json({ error: 'Doucement, une phrase à la fois !' });
  }
  sttLast.set(req.player.id, now);
  if (sttLast.size > 2000) sttLast.clear();
  try {
    res.json({ text: await transcribe(req.body) });
  } catch (err) {
    console.error('Transcription échouée :', err.message);
    res.status(500).json({ error: 'Je n’ai pas compris, réessaie.' });
  }
});
