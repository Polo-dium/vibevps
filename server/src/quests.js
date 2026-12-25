// QUÊTES À ÉTAPES (12/12/2026) : table générique `quests`, une ligne par
// joueur et par quête. Le serveur valide chaque passage d'étape par un UPDATE
// conditionnel (… WHERE step = n) : deux requêtes simultanées ne peuvent pas
// sauter une étape ni toucher deux fois une récompense. Rien du texte des
// conversations n'est stocké ici, seulement l'étape, des drapeaux et le choix.
//
// 1re quête : « Le Gone de trop » (proposition du ticket #27). Le même gone
// est peint sur la Fresque des Lyonnais et sur le Mur des Canuts.
//   0 rien → 1 cartes postales prêtées par Monsieur Gaspard (bouquiniste)
//   → drapeaux 1 = Fresque comparée, 2 = Mur des Canuts comparé
//   → 2 les deux moitiés de signature « G… » + « …NOL » en main
//   → 3 Guignol avoue, le joueur choisit : garder le secret / le raconter
//      (`ready_at` = maintenant + délai, réglable par GONE_DELAY_MIN)
//   → 4 chute au Café des Gones (Mère Fanchon), une seule fois.
import { db, q } from './db.js';

db.exec(`CREATE TABLE IF NOT EXISTS quests (
  player_id TEXT NOT NULL,
  quest TEXT NOT NULL,
  step INTEGER NOT NULL DEFAULT 0,
  flags INTEGER NOT NULL DEFAULT 0,
  choice TEXT,
  ready_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, quest)
)`);

const qq = {
  get: db.prepare(`SELECT * FROM quests WHERE player_id = ? AND quest = ?`),
  create: db.prepare(`INSERT OR IGNORE INTO quests (player_id, quest, step, flags, updated_at) VALUES (?, ?, 0, 0, ?)`),
  advance: db.prepare(`UPDATE quests SET step = ?, updated_at = ? WHERE player_id = ? AND quest = ? AND step = ?`),
  flag: db.prepare(`UPDATE quests SET flags = flags | ?, updated_at = ? WHERE player_id = ? AND quest = ? AND step = ?`),
  choose: db.prepare(`UPDATE quests SET step = 3, choice = ?, ready_at = ?, updated_at = ? WHERE player_id = ? AND quest = ? AND step = 2`),
  finish: db.prepare(`UPDATE quests SET step = 4, updated_at = ? WHERE player_id = ? AND quest = ? AND step = 3 AND ready_at <= ?`),
};

// étape d'une quête quelconque, sans la créer (0 = jamais commencée)
export const questStep = (playerId, quest) => qq.get.get(playerId, quest)?.step ?? 0;

/** quête d'une seule étape : vrai la première fois seulement */
export const REMPART_XP = 200;
export function finirUneFois(playerId, quest) {
  qq.create.run(playerId, quest, Date.now());
  return qq.advance.run(1, Date.now(), playerId, quest, 0).changes > 0;
}

export const GONE_XP = { choose: 40, finish: 80 };
export const GONE_ITEM = 'carte-gone';
const delayMs = () => {
  const m = Number(process.env.GONE_DELAY_MIN);
  return (Number.isFinite(m) && m >= 0 ? m : 120) * 60_000;
};

function row(playerId) {
  qq.create.run(playerId, 'gone', Date.now());
  return qq.get.get(playerId, 'gone');
}

export function goneState(playerId) {
  const r = row(playerId);
  const now = Date.now();
  return {
    step: r.step,
    flags: r.flags,
    choice: r.choice ?? null,
    ready: r.step === 3 && r.ready_at <= now,
    readyIn: r.step === 3 ? Math.max(0, r.ready_at - now) : null,
  };
}

const conflict = (msg) => Object.assign(new Error(msg), { status: 409 });

// action : 'cards' | 'half' (wall) | 'choose' (choice) | 'finish'
// → { state, xpGain, item }
export function goneAction(playerId, action, body = {}, giveItem) {
  const r = row(playerId);
  const now = Date.now();
  let xpGain = 0, item = null;
  if (action === 'cards') {
    if (r.step !== 0) throw conflict('Tu as déjà les cartes postales.');
    qq.advance.run(1, now, playerId, 'gone', 0);
  } else if (action === 'half') {
    const bit = { fresque: 1, canuts: 2 }[body.wall];
    if (!bit) throw Object.assign(new Error('Mur inconnu.'), { status: 400 });
    if (r.step !== 1) throw conflict('Rien à comparer pour l’instant.');
    qq.flag.run(bit, now, playerId, 'gone', 1);
    if ((qq.get.get(playerId, 'gone').flags & 3) === 3) qq.advance.run(2, now, playerId, 'gone', 1);
  } else if (action === 'choose') {
    const choice = body.choice === 'secret' ? 'secret' : body.choice === 'parle' ? 'parle' : null;
    if (!choice) throw Object.assign(new Error('Choix inconnu.'), { status: 400 });
    const info = qq.choose.run(choice, now + delayMs(), now, playerId, 'gone');
    if (!info.changes) throw conflict('Guignol attend autre chose de toi.');
    xpGain = GONE_XP.choose;
  } else if (action === 'finish') {
    const info = qq.finish.run(now, playerId, 'gone', now);
    if (!info.changes) throw conflict('La patronne n’a rien pour toi pour l’instant.');
    xpGain = GONE_XP.finish;
    if (r.choice === 'secret') { item = GONE_ITEM; giveItem?.(item); }
  } else {
    throw Object.assign(new Error('Action de quête inconnue.'), { status: 400 });
  }
  if (xpGain) q.addXp.run(xpGain, playerId);
  return { state: goneState(playerId), xpGain, item };
}

// Contexte donné à l'IA des PNJ concernés : SEULEMENT ce qu'ils savent à
// l'étape en cours (rien sur la suite, pour qu'ils ne vendent pas la mèche).
export function goneContext(playerId, npc) {
  if (!['bouquiniste', 'guignol', 'patronne'].includes(npc)) return '';
  const s = goneState(playerId);
  const GONE = 'un gamin en maillot vert avec un ballon, peint à une fenêtre';
  if (npc === 'bouquiniste') {
    if (s.step === 0) return `\nTu as deux cartes postales de Lyon : la Fresque des Lyonnais (quai Saint-Vincent) et le Mur des Canuts (Croix-Rousse). Sur les deux, le même gone : ${GONE}. Ça t'intrigue (comment peut-il habiter à deux endroits ?). Tu peux en parler si l'occasion se présente, sans insister ; le joueur peut te demander à les voir. Tu ne sais rien de plus.`;
    if (s.step === 1) return '\nTu as prêté tes deux cartes postales au joueur pour qu\'il les compare devant les deux murs peints. Tu ne sais rien de plus sur ce gone.';
    return '\nLe joueur enquête sur le gone de tes cartes postales. Tu ne connais pas la réponse.';
  }
  if (npc === 'guignol') {
    if (s.step === 2) return `\nLe joueur a reconstitué au dos de deux cartes postales une signature « G… » + « …NOL ». C'est TOI qui as peint ce gone (${GONE}) sur la Fresque des Lyonnais ET sur le Mur des Canuts, pour rigoler. S'il t'en parle, avoue-le en riant et demande-lui s'il gardera le secret ou s'il ira le raconter au café (il répond avec les boutons du jeu).`;
    if (s.step >= 3) return `\nTu as avoué au joueur avoir peint le même gone sur deux murs de Lyon. Il a choisi ${s.choice === 'secret' ? 'de garder ton secret, tu lui en es reconnaissant' : 'd\'aller le raconter au café, tu fais semblant d\'être vexé'}.`;
    return '';
  }
  // patronne : rien avant que la chute soit possible
  if (s.step === 3 && s.ready) {
    return s.choice === 'parle'
      ? '\nTout le café ne parle que du gone peint sur deux murs, qui aurait « deux appartements » : la rumeur vient de ce joueur. Tu peux le taquiner (la mairie lui réclamerait la taxe sur les logements vacants).'
      : '\nGuignol a laissé une enveloppe pour ce joueur au comptoir (une carte dédicacée) ; c\'est la première fois en trente ans qu\'il « ferme » quelque chose. Tu la lui remets avec un clin d\'œil.';
  }
  if (s.step === 4) return `\nTu connais l'histoire du gone peint sur deux murs ; ce joueur ${s.choice === 'parle' ? 'en a fait toute une rumeur' : 'a gardé le secret de Guignol'}.`;
  return '';
}
