import { avisEnAttente } from './idees.js';
import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';
import { q, db } from './db.js';
import { bumpDaily } from './daily.js';
import { createArena } from './arena.js';
import { createCoco } from './coco.js';
import { creerLasers } from './laser.js';
import { creerMissiles } from './missiles.js';
import { creerCoques } from './coques.js';
import { LASER } from '../../shared/guidage.js';
import { creerTelephone } from './telephone.js';
import { initTerritory, tagHitsToBreak, onTagRemoved, homeTurf, crewOf } from './territory.js';
import { creerPoliceQuartier } from './policeQuartier.js';
import { ligneEtat, texteLigne, messageZone } from './etats.js';
import { soieDe } from './canuts.js';
import { bijouxDe, sertisDe } from './cristaux.js';
import { creerEquipages } from './equipages.js';
import { createPatrouilles } from './patrouilles.js';
import { geValide } from '../../shared/gestes-reseau.js';
import { emValide } from '../../shared/emotes.js';
import { tnValide } from '../../shared/tenues.js';
import { banOf, clientIp, ipHash, rememberIp, filterChat, noteChat, muteOf } from './moderation.js';

const TICK_MS = 66; // ~15 Hz
const QUENELLE_ROUND_MS = 5 * 60 * 1000; // rotation de la Quenelle dorée
const QUENELLE_XP = 150;
const SILURE_ROUND_MS = 4 * 60 * 1000; // passage du silure géant
const SILURE_SWIM_MS = 38 * 1000; // fenêtre où il est attaquable
const SILURE_HP = 700; // relevé avec le barème de dégâts (AK 20)
const SILURE_XP = 120;
const HIT_DAMAGE = 25;
const HIT_MIN_INTERVAL_MS = 45; // cadence max côté serveur (FAMAS 65 ms, akimbo/minigun 50 ms : à 75 ms des balles se perdaient)
const SHOT_MIN_INTERVAL_MS = 60;
const TAG_HITS_TO_BREAK = 4;
const TAG_HIT_MIN_INTERVAL_MS = 45;
const BOMB_RADIUS = 50;
const BOMB_MIN_INTERVAL_MS = 3000;
const CHAT_RANGE = 32; // portée du chat de proximité (mètres)
const CHAT_MIN_INTERVAL_MS = 500; // anti-spam
const MAX_MESSAGE = 256 * 1024; // octets : aucun message du jeu n'approche (ws accepte 100 Mo par défaut)
// Connexion qui ne suit plus : au-delà, on saute ses positions (elles seraient
// périmées à l'arrivée) ; les événements (morts, scores…) partent toujours
const RETARD_MAX = 256 * 1024;
// Connexion muette (téléphone dans un tunnel, tablette éteinte) : un ping toutes
// les 25 s, coupée si rien n'est revenu au ping suivant. Le joueur fantôme
// restait debout en ville jusqu'à l'abandon de TCP (~15 min).
const PING_MS = 25000;

/** @type {Map<string, object>} */
const players = new Map();
const laser = creerLasers({ players, crewOf, sendTo: (e, o) => sendTo(e, o) }); // guidage laser du Rafale (laser.js)
const missiles = creerMissiles({ players, sendTo: (e, o) => sendTo(e, o), blesser: blesserParMissile }); // missiles guidés et leurres (missiles.js)
const coques = creerCoques({ players, sendTo: (e, o) => { if (e) sendTo(e, o); }, pres: (p, r, o, sauf) => broadcastNear(p, r, o, sauf), crediter: appareilPerdu }); // avions et hélicoptères touchés (coques.js)
const tel = creerTelephone({ players, crewOf, sendTo: (e, o) => sendTo(e, o) }); // appels entre membres d'un crew (telephone.js)
const police = creerPoliceQuartier({ players, sendTo: (e, o) => sendTo(e, o), broadcast, broadcastNear, occupe: (id) => Boolean(coco?.has(id)) }); // police de quartier (policeQuartier.js)
const equipages = creerEquipages({ players, broadcast, sendTo: (e, o) => sendTo(e, o) }); // tireur, copilote, passagers des hélicoptères (equipages.js)
const patrouilles = createPatrouilles({ envoyer: (id, o) => sendToPlayer(id, o) }); // patrouilles payées (patrouilles.js)
let wss = null;
let quenelleClaimedRound = -1; // un seul gagnant par tour de Quenelle dorée
let silureRound = -1, silureHp = 0, silureDead = false; // HP partagée du silure
const tagDamage = new Map(); // tagId -> nombre d'impacts reçus
// Avions de l'aérodrome, partagés entre tous : id -> { x, z, ry, heldBy }.
// x/z/ry restent null tant que personne n'a jamais reposé l'avion (encore à
// son emplacement de parking d'origine, connu de chaque client sans le
// serveur) ; heldBy = id du joueur qui l'a pris, ou null s'il est au sol.
const planes = new Map();
const MAX_PLANE_ID_LEN = 24;

// Arène de Bellecour : matchs et bots simulés par le serveur (arena.js)
let arena = null;
let coco = null; // mini-jeu à deux « coco.png » (coco.js), hors du monde

export function setupWs(httpServer) {
  wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: MAX_MESSAGE });
  arena = createArena({ players, broadcast, q });
  coco = createCoco({ players, sendTo, log: db });
  initTerritory(broadcast);

  wss.on('connection', (ws, req) => {
    let id = null;
    const ipH = ipHash(clientIp(req));
    ws.vivant = true;
    ws.on('pong', () => { ws.vivant = true; });

    ws.on('message', (raw) => {
      ws.vivant = true;
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.t === 'join' && !id) {
        const player = q.playerByToken.get(String(msg.token ?? ''));
        if (!player) {
          ws.send(JSON.stringify({ t: 'error', error: 'Token invalide.' }));
          ws.close();
          return;
        }
        const ban = banOf(player, ipH);
        if (ban) {
          ws.send(JSON.stringify({ t: 'error', error: ban, banned: true }));
          ws.close();
          return;
        }
        rememberIp(player.id, ipH);
        id = crypto.randomUUID().slice(0, 8);
        const entry = {
          ws,
          name: player.name,
          playerId: player.id,
          p: [0, 2, 0],
          ry: 0,
          m: 0,
          dirty: false,
          hp: 100,
          kills: 0,
          lastHitAt: 0,
          lastShotAt: 0,
          lastTagHitAt: 0,
          lastBombAt: 0,
          lastChatAt: 0,
          lastDamagedAt: 0,
          so: soieDe(player.id), bj: bijouxDe(player.id), st: sertisDe(player.id),
        };
        const others = [...players.entries()].map(([oid, o]) => ({
          id: oid, name: o.name, p: o.p, ry: o.ry, so: o.so || undefined, bj: o.bj || undefined, st: o.st || undefined, // ce qu'il porte : foulard (canuts.js), bijoux et pierres des lames (cristaux.js)
        }));
        others.push(...arena.roster()); // les bots de l'arène sont des « joueurs »

        // Lien d'invitation (?ami=Pseudo) : si l'ami est déjà en ligne, on
        // renvoie sa position pour que le nouveau venu atterrisse à côté de
        // lui, et on le prévient directement — l'arrivée par lien devient
        // instantanée, ni recherche ni rendez-vous à l'aveugle.
        let friend = null;
        const wantedAmi = String(msg.ami ?? '').trim().toLowerCase().slice(0, 16);
        if (wantedAmi) {
          for (const [oid, o] of players) {
            if (o.name.toLowerCase() === wantedAmi) { friend = { id: oid, name: o.name, p: o.p }; break; }
          }
        }

        players.set(id, entry);
        const planeList = [...planes.entries()].map(([pid, s]) => ({
          id: pid, x: s.x, z: s.z, ry: s.ry, heldBy: s.heldBy,
        }));
        ws.send(JSON.stringify({ t: 'hello', id, players: others, friend, planes: planeList }));
        laser.accueillir(id, entry); equipages.accueillir(entry); patrouilles.reprendre(player.id);
        // idée réalisée, bug corrigé… pendant son absence (idees.js)
        for (const a of avisEnAttente(player.id)) ws.send(JSON.stringify({ t: 'avis', ...a }));
        // un joueur immobile ne renvoie plus rien : le nouveau venu reçoit tout
        // de suite l'état complet de chacun (arme, voiture, équipement…)
        const tous = [...players].filter(([oid, o]) => oid !== id && o.txt).map(([, o]) => o.txt);
        if (tous.length) ws.send(`{"t":"states","s":[${tous.join(',')}]}`);
        broadcast({ t: 'pjoin', id, name: player.name, p: entry.p, ry: 0, so: entry.so || undefined, bj: entry.bj || undefined, st: entry.st || undefined }, id);
        if (friend) {
          const friendEntry = players.get(friend.id);
          if (friendEntry?.ws.readyState === friendEntry.ws.OPEN) {
            friendEntry.ws.send(JSON.stringify({ t: 'friendArrived', name: player.name }));
          }
        }
        return;
      }

      if (!id) return;
      const me = players.get(id);
      if (!me) return;

      if (msg.t === 's') {
        const p = Array.isArray(msg.p) ? msg.p.map(Number) : null;
        const ry = Number(msg.ry);
        if (!p || p.length !== 3 || p.some((v) => !Number.isFinite(v))) return;
        if (!Number.isFinite(ry)) return;
        me.p = p;
        me.ry = ry;
        me.m = msg.m ? 1 : 0;
        // Véhicule (optionnel) : relayé pour afficher la voiture chez les autres
        // 0 = à pied, 1 = voiture, 2 = avion, 3 = Vélo'v (champ optionnel,
        // borné — plafonné à 2 avant le 16/12/2026 : un cycliste passait
        // pour un AVION chez les autres)
        me.veh = Math.min(3, Math.max(0, Math.floor(Number(msg.veh) || 0)));
        // Ce qu'on utilise, vu par les autres (champs optionnels, bornés) :
        // `eq` bits (1 jetpack, 2 parachute, 4 pédalo… 256 wingsuit, 512 parapente : enginCodes.js), `vt` modèle de la
        // voiture, `vc` sa teinte — voir client/src/player/enginCodes.js
        me.eq = Math.min(2047, Math.max(0, Math.floor(Number(msg.eq) || 0)));
        me.vt = me.veh === 1 ? Math.min(15, Math.max(0, Math.floor(Number(msg.vt) || 0))) : 0;
        me.vc = me.veh === 1 || (me.veh === 2 && msg.vjet === 3) || (!me.veh && me.bord?.role === 'copilote') ? Math.min(0xffffff, Math.max(0, Math.floor(Number(msg.vc) || 0))) : 0;
        // Enceinte portable : morceau 1..4, 0 = coupée (optionnel, borné).
        // La quatrième piste est le vrai enregistrement de Clair de Lune.
        me.mus = Math.min(14, Math.max(0, Math.floor(Number(msg.mus) || 0))) // 1-4 boucles, 5-14 radios;
        const vry = Number(msg.vry);
        me.vry = Number.isFinite(vry) ? vry : 0;
        // Assiette de l'avion (champs optionnels rétro-compatibles) : permet
        // aux autres joueurs de voir loopings et tonneaux, pas un avion plat.
        const vpx = Number(msg.vpx), vrz = Number(msg.vrz);
        me.vpx = Number.isFinite(vpx) ? vpx : 0;
        me.vrz = Number.isFinite(vrz) ? vrz : 0;
        me.vjet = me.veh === 2 ? (msg.vjet === 2 || msg.vjet === 3 ? msg.vjet : msg.vjet ? 1 : 0) : 0; // 1 = Rafale, 2 = Tigre, 3 = hélicoptère de police
        me.tv = me.veh === 2 ? Math.min(999999, Math.max(0, Math.floor(Number(msg.tv) || 0))) : 0; // horloge de l'expéditeur
        me.tn = tnValide(msg.tn); // tenue (shared/tenues.js), optionnel
        if (me.vjet === 1 || me.vjet === 2) me.lastJetAt = Date.now();
        equipages.suivre(id, me);
        missiles.suivre(me, p, Date.now()); coques.suivre(me, msg);
        patrouilles.etat(me.playerId, me);
        // Arme tenue en main (optionnel, borné) : les autres la voient sur
        // l'avatar. 0 = rien en main. Voir WEAPON_IDS côté client.
        me.cr = msg.cr ? 1 : 0; // accroupi (optionnel)
        me.ge = me.veh ? 0 : geValide(msg.ge); // geste des mains (shared/gestes-reseau.js), optionnel
        me.em = emValide(msg.em); // emote en cours (shared/emotes.js), optionnel
        // atouts visibles des autres (bits : 1 = pied léger, 2 = fantôme) et
        // penché (−1..1 → −10..10), champs optionnels
        me.pk = Math.min(7, Math.max(0, Math.floor(Number(msg.pk) || 0)));
        me.ln = Math.min(10, Math.max(-10, Math.round(Number(msg.ln) || 0)));
        me.wpn = Math.min(30, Math.max(0, Math.floor(Number(msg.wpn) || 0)));
        me.dirty = true;
        return;
      }

      if (msg.t === 'bord') { equipages.recevoir(id, me, msg); return; }
      if (msg.t === 'coco') { coco.handle(id, msg); return; }
      if (coco.has(id) && ['hit', 'shot', 'bomb', 'ouch', 'laser', 'largue', 'mlock', 'mtir'].includes(msg.t)) return; // aucun combat dans le local
      // Trajectoire de balle, relayée aux autres pour les traceurs
      if (msg.t === 'shot') {
        const now = Date.now();
        if (now - me.lastShotAt < SHOT_MIN_INTERVAL_MS) return;
        const a = Array.isArray(msg.a) ? msg.a.map(Number) : null;
        const b = Array.isArray(msg.b) ? msg.b.map(Number) : null;
        if (!a || !b || a.length !== 3 || b.length !== 3) return;
        if ([...a, ...b].some((v) => !Number.isFinite(v) || Math.abs(v) > 400000)) return; // (Bron est à 9 km, Chamonix décalé de 60 : à 2 000, ces tirs ne partaient pas)
        me.lastShotAt = now;
        const aircraft = (me.veh === 2 || me.bord?.role === 'tireur') && msg.aircraft ? 1 : 0;
        // `s` : tir silencieux (silencieux monté : pas de point rouge au radar)
        // relayé aux joueurs à moins de 300 m (traceurs, sons : 120 m)
        const obus = msg.o && me.veh === 1 && me.vt === 10; // char (CAR_KINDS) : l'obus se voit et s'entend de loin
        broadcastNear(me.p, obus ? 1500 : 300, { t: 'shot', id, a, b, aircraft, s: msg.s ? 1 : undefined, o: obus ? 1 : undefined }, id);
        return;
      }

      // Les graffitis sont de vraies cibles : quatre balles les arrachent,
      // même si leur plan n'est plus posé contre une géométrie de mur. Le
      // serveur garde les dégâts partagés et exige un tir relayé juste avant.
      if (msg.t === 'tagHit') {
        const now = Date.now();
        if (now - me.lastTagHitAt < TAG_HIT_MIN_INTERVAL_MS) return;
        if (now - me.lastShotAt > 800) return;
        const tagId = String(msg.id ?? '');
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tagId)) return;
        me.lastTagHitAt = now;
        if (!q.tagById.get(tagId)) {
          tagDamage.delete(tagId);
          return;
        }
        const hits = (tagDamage.get(tagId) ?? 0) + 1;
        // guerre des quartiers : un tag défendu par son crew tient 7 balles
        if (hits < (tagHitsToBreak(tagId, me.playerId) ?? TAG_HITS_TO_BREAK)) {
          tagDamage.set(tagId, hits);
          return;
        }
        tagDamage.delete(tagId);
        const info = q.deleteTag.run(tagId);
        if (info.changes) { broadcast({ t: 'tagDel', id: tagId }); onTagRemoved(); }
        return;
      }

      if (msg.t === 'laser') { laser.poser(id, me, msg); return; }
      if (msg.t === 'largue') { if (Date.now() - (me.lastJetAt ?? 0) < 3000) laser.larguer(id, me, msg); return; }
      if (msg.t === 'mlock') { missiles.viser(id, me, msg); return; }
      if (msg.t === 'mtir') { missiles.tirer(id, me, msg); return; }
      if (msg.t === 'mleurre') { missiles.leurrer(id, me); return; }
      if (msg.t === 'mmur') { missiles.mur(id, msg); return; }
      if (msg.t === 'epave') { coques.epave(id, me, msg); return; }
      // Bombe du Mirage : le client transmet uniquement le point d'impact,
      // puis le serveur applique lui-même le rayon létal exact de 50 m à
      // tous les joueurs. Une bombe déjà lâchée reste valide si le pilote
      // quitte l'avion pendant sa chute.
      if (msg.t === 'bomb') {
        const now = Date.now();
        if (now - me.lastBombAt < BOMB_MIN_INTERVAL_MS) return;
        if (now - (me.lastJetAt ?? 0) > 15000) return;
        const p = Array.isArray(msg.p) ? msg.p.map(Number) : null;
        if (!p || p.length !== 3) return;
        if (p.some((v) => !Number.isFinite(v) || Math.abs(v) > 4000)) return;
        if (Math.hypot(p[0] - me.p[0], p[1] - me.p[1], p[2] - me.p[2]) > 2800) return;
        me.lastBombAt = now;
        broadcast({ t: 'explosion', p, by: id }, id);

        let awarded = 0;
        for (const [targetId, target] of players) {
          const distance = Math.hypot(
            target.p[0] - p[0], target.p[1] - p[1], target.p[2] - p[2]
          );
          if (distance > BOMB_RADIUS) continue;
          target.hp = 100;
          target.lastDamagedAt = now;
          const selfKill = target === me;
          if (!selfKill) {
            me.kills += 1;
            awarded += 1;
            try {
              q.addScore.run(me.playerId, 'pvp', me.kills, null, now);
              q.addXp.run(50, me.playerId);
              q.bumpKills.run(me.playerId);
              const daily = bumpDaily(me.playerId, 'kill');
              if (daily && me.ws.readyState === me.ws.OPEN) {
                me.ws.send(JSON.stringify({ t: 'daily', ...daily }));
              }
            } catch (err) {
              console.error('Score de bombardement non enregistré :', err);
            }
          }
          broadcast({
            t: 'death',
            id: targetId,
            by: selfKill ? null : id,
            byName: selfKill ? 'sa propre bombe' : me.name,
            victimName: target.name,
            kills: me.kills,
          });
        }
        // au but sur un point laser de son crew : le poseur touche sa part
        const poseur = laser.impact(id, me, p, awarded);
        if (poseur && awarded) { try { q.addXp.run(LASER.xp * awarded, poseur); } catch (err) { console.error('XP du laser :', err); } }
        if (awarded) {
          try {
            broadcast({ t: 'leaderboard', gameId: 'pvp', rows: q.leaderboard.all('pvp') });
          } catch (err) {
            console.error('Classement après bombardement indisponible :', err);
          }
        }
        return;
      }

      // Un joueur déclare avoir touché un autre joueur
      // Duel western : le défi doit être RÉCIPROQUE (chacun fait E sur
      // l'autre) pour démarrer — personne n'est téléporté contre son gré.
      if (msg.t === 'duel') {
        const targetId = String(msg.target ?? '');
        const target = players.get(targetId);
        if (!target || target === me) return;
        const now = Date.now();
        if (target.duelWant?.id === id && now - target.duelWant.at < 20000) {
          target.duelWant = null;
          me.duelWith = targetId;
          target.duelWith = id;
          const at = now + 6000; // décompte de 6 s avant « DÉGAINE ! »
          me.duelStart = target.duelStart = at;
          me.duelUntil = target.duelUntil = at + 90000;
          broadcast({ t: 'duel-start', a: targetId, an: target.name, b: id, bn: me.name, at });
        } else {
          me.duelWant = { id: targetId, at: now };
          if (target.ws.readyState === target.ws.OPEN) {
            target.ws.send(JSON.stringify({ t: 'duel-ask', from: id, name: me.name }));
          }
        }
        return;
      }

      if (msg.t === 'hit') {
        const now = Date.now();
        if (now - me.lastHitAt < HIT_MIN_INTERVAL_MS) return;
        me.lastHitAt = now;

        // Cible = bot de l'arène : même barème borné, dégâts gérés par arena.js
        const targetId = String(msg.target ?? '');
        if (arena.isBot(targetId)) {
          if (!arena.allowHit(id, targetId, now)) return;
          const raw = Math.max(1, Math.floor(Number(msg.dmg) || HIT_DAMAGE));
          if (raw > 55) {
            if (now - (me.lastBigHitAt ?? 0) < 900) return;
            me.lastBigHitAt = now;
          }
          arena.hitBot(id, targetId, raw > 55 ? Math.min(100, raw) : Math.min(55, raw), now);
          return;
        }
        const target = players.get(targetId);
        if (!target || target === me || equipages.ensemble(id, targetId)) return;
        if ((target.eq & 192) === 192) return; // en course de VTT (EQ_VTT | EQ_COURSE) : intouchable jusqu'à l'arrivée
        // Dans l'arène : pas de tir ami, arme imposée par le mode, bouclier d'apparition
        if (!arena.allowHit(id, targetId, now)) return;

        // Premier coup AU BUT pendant un duel : victoire immédiate (+30 XP)
        if (me.duelWith === String(msg.target) &&
            now > (me.duelStart ?? Infinity) && now < (me.duelUntil ?? 0)) {
          broadcast({
            t: 'duel-end',
            winner: id, winnerName: me.name,
            loser: String(msg.target), loserName: target.name,
          });
          q.addXp.run(30, me.playerId);
          me.duelWith = null;
          target.duelWith = null;
          return;
        }

        // Aux commandes d'un avion ou d'un hélicoptère, c'est l'appareil qui encaisse (coques.js)
        if (coques.tirer(id, me, targetId, target, msg, now)) return;

        // dmg optionnel selon l'arme (marteau → bazooka), borné : combiné à
        // la cadence max, un client trafiqué ne fait pas mieux qu'un bazooka.
        // Au-delà de 55 (fusil de précision, one-shot 100), une SECONDE
        // limite s'applique : 1,4 s minimum entre deux touches lourdes.
        const rawDmg = Math.max(1, Math.floor(Number(msg.dmg) || HIT_DAMAGE));
        let dmg;
        if (rawDmg > 55) {
          if (now - (me.lastBigHitAt ?? 0) < 900) return;
          me.lastBigHitAt = now;
          dmg = Math.min(100, rawDmg);
        } else {
          dmg = Math.min(55, rawDmg);
        }
        dmg = arena.absorb(targetId, dmg); // armure de canut (série de 7)
        // BOUCLIER (lance et bouclier en main, code 17) : de face (±65° du
        // regard), il ARRÊTE les balles ; un coup de lame passe à 40 %.
        // `m: 1` = coup de mêlée (champ optionnel). Le tireur entend le
        // bouclier sonner (`blk`, relayé à tous pour le son spatial).
        if (arena.shieldBlocks(target, me.p)) {
          if (!msg.m) {
            broadcast({ t: 'blk', id: msg.target, by: id });
            return;
          }
          dmg = Math.ceil(dmg * 0.4);
        }
        if (dmg <= 0) return;
        target.hp -= dmg;
        target.lastDamagedAt = now;
        if (target.hp > 0) {
          broadcast({ t: 'hp', id: msg.target, hp: target.hp, by: id });
          police.coup(id, me, targetId, target, now); // chez lui : les agents du quartier peuvent venir
        } else {
          target.hp = 100; // respawn
          me.kills += 1;
          try {
            q.addScore.run(me.playerId, 'pvp', me.kills, null, Date.now());
            // guerre des quartiers : XP × 1,5 sur le territoire de son crew
            q.addXp.run(homeTurf(me.playerId, me.p[0], me.p[2]) ? 75 : 50, me.playerId);
            q.bumpKills.run(me.playerId);
            broadcast({ t: 'leaderboard', gameId: 'pvp', rows: q.leaderboard.all('pvp') });
            // Défi quotidien « duels » : notifié seulement au tueur (les
            // autres champs de `daily` ne les concernent pas)
            const daily = bumpDaily(me.playerId, 'kill');
            if (daily && me.ws.readyState === me.ws.OPEN) {
              me.ws.send(JSON.stringify({ t: 'daily', ...daily }));
            }
          } catch (err) {
            console.error('Score PvP non enregistré :', err);
          }
          broadcast({
            t: 'death',
            id: msg.target,
            by: id,
            byName: me.name,
            victimName: target.name,
            kills: me.kills,
            // victime dans l'arène : elle y réapparaît (champ optionnel)
            sp: arena.playerDied(targetId, id, now) ?? undefined,
          });
        }
        return;
      }

      // Dégâts d'environnement auto-déclarés (la Garde Royale des PNJ…).
      // Borné et limité en cadence : au pire un tricheur se suicide.
      if (msg.t === 'ouch') {
        const now = Date.now();
        // Le gag ne cible que l'expéditeur et ne doit pas être absorbé
        // par les dégâts ordinaires reçus juste avant le carton PAN.
        const gag = msg.cause === 'curiosite';
        const clock = gag ? 'lastGagAt' : 'lastOuchAt';
        if (now - (me[clock] ?? 0) < (gag ? 1500 : 350)) return;
        me[clock] = now;
        const cap = gag || msg.cause === 'chute' ? 100 : 25;
        const dmg = Math.min(cap, Math.max(1, Math.floor(Number(msg.dmg) || 0)));
        me.hp -= dmg;
        me.lastDamagedAt = now;
        if (me.hp > 0) {
          broadcast({ t: 'hp', id, hp: me.hp });
        } else {
          me.hp = 100; // respawn
          broadcast({
            t: 'death',
            id,
            by: null,
            cause: gag ? 'curiosite' : undefined,
            byName: gag ? 'ta curiosité' : String(msg.by ?? 'la ville de Lyon').slice(0, 32),
            victimName: me.name,
            kills: 0,
            sp: arena.playerDied(id, null, now) ?? undefined,
          });
        }
        return;
      }

      // Balle dans un fût explosif de l'arène
      if (msg.t === 'fut') {
        arena.shootFut(id, msg, Date.now());
        return;
      }

      // Grenade ou fumigène lancé dans l'arène
      if (msg.t === 'nade') {
        arena.throwNade(id, msg, Date.now());
        return;
      }

      // Classe de l'arène (atout, séries choisies) et marquage d'équipe
      if (msg.t === 'akit') {
        arena.setKit(id, msg);
        return;
      }
      if (msg.t === 'ping') {
        arena.ping(id, msg, Date.now());
        return;
      }
      // Mortier d'un poste avancé, barricades et caisse mystère (zombies)
      if (msg.t === 'mortar') { arena.mortar(id, msg, Date.now()); return; }
      if (msg.t === 'rkt') { arena.rkt(id, msg, Date.now()); return; }
      if (msg.t === 'zrep') { arena.zrep(id, msg, Date.now()); return; }
      if (msg.t === 'zbox') { arena.zbox(id, Date.now()); return; }
      if (msg.t === 'zbuy') { arena.zbuy(id, msg, Date.now()); return; }
      if (msg.t === 'zrevive') { arena.zrevive(id, msg, Date.now()); return; }
      if (msg.t === 'zegg') { arena.zegg(id, msg, Date.now()); return; }
      if (msg.t === 'zking') { arena.zking(id, Date.now()); return; }
      if (msg.t === 'zbuild') { arena.zbuild(id, msg, Date.now()); return; }

      // Console de match de l'arène (mode, bots, difficulté, enchaînement)
      if (msg.t === 'arenaCfg') {
        arena.configure(id, msg, Date.now());
        return;
      }

      // Quenelle dorée : premier joueur du tour à la réclamer la gagne.
      // Le tour est calé sur Date.now() (même horloge que le client) ; on ne
      // vérifie pas la position (le serveur ne connaît pas le décor) — dégât
      // borné : au pire un tricheur gratte 150 XP toutes les 5 minutes.
      if (msg.t === 'quenelle') {
        const round = Math.floor(Date.now() / QUENELLE_ROUND_MS);
        // Tolérance ±1 tour : l'horloge du joueur peut être décalée de
        // quelques minutes par rapport au serveur — sans ça, il verrait la
        // quenelle mais ne pourrait JAMAIS la gagner. Le serveur reste seul
        // maître du tour effectivement réclamé (le sien).
        const asked = Math.floor(Number(msg.round));
        if (!Number.isFinite(asked) || Math.abs(asked - round) > 1) return;
        if (quenelleClaimedRound === round) {
          if (me.ws.readyState === me.ws.OPEN) {
            me.ws.send(JSON.stringify({ t: 'quenelle', taken: true, round }));
          }
          return;
        }
        quenelleClaimedRound = round;
        try {
          q.addXp.run(QUENELLE_XP, me.playerId);
        } catch (err) {
          console.error('XP quenelle non créditée :', err);
        }
        broadcast({ t: 'quenelle', by: me.name, round, xp: QUENELLE_XP });
        return;
      }

      // Chasse au silure : HP partagée entre tous les joueurs pendant la
      // fenêtre de nage (calée sur Date.now(), comme côté client). Dégâts
      // bornés + cadence limitée : un tricheur ne fait pas mieux qu'un
      // bazooka. Le coup de grâce empoche l'XP.
      if (msg.t === 'silure') {
        const now = Date.now();
        if (now - (me.lastSilureAt ?? 0) < 90) return;
        me.lastSilureAt = now;
        if (now % SILURE_ROUND_MS > SILURE_SWIM_MS) return; // pas dans l'eau
        const round = Math.floor(now / SILURE_ROUND_MS);
        if (round !== silureRound) {
          silureRound = round;
          silureHp = SILURE_HP;
          silureDead = false;
        }
        if (silureDead) return;
        const dmg = Math.min(55, Math.max(1, Math.floor(Number(msg.dmg) || 10)));
        silureHp -= dmg;
        if (silureHp > 0) {
          broadcast({ t: 'silure', hp: silureHp, max: SILURE_HP, round });
        } else {
          silureDead = true;
          try {
            q.addXp.run(SILURE_XP, me.playerId);
          } catch (err) {
            console.error('XP silure non créditée :', err);
          }
          broadcast({ t: 'silure', dead: true, by: me.name, round, xp: SILURE_XP });
        }
        return;
      }

      // Signalisation WebRTC (chat vocal) : relais point à point
      if (msg.t === 'rtc') {
        const target = players.get(String(msg.to ?? ''));
        if (target && target.ws.readyState === target.ws.OPEN) {
          target.ws.send(JSON.stringify({ t: 'rtc', from: id, data: msg.data }));
        }
        return;
      }

      // Avions partagés de l'aérodrome : décoratif et à faible enjeu, donc
      // arbitrage simple (dernier arrivé gagne, pas de vérif de portée
      // serveur) — l'important est que tout le monde voie la même chose.
      if (msg.t === 'planeTake') {
        const planeId = String(msg.id ?? '').slice(0, MAX_PLANE_ID_LEN);
        if (!planeId) return;
        let entry = planes.get(planeId);
        if (!entry) { entry = { x: null, z: null, ry: null, heldBy: null }; planes.set(planeId, entry); }
        entry.heldBy = id;
        broadcast({ t: 'planeTake', id: planeId }, id);
        return;
      }
      if (msg.t === 'planePark') {
        const planeId = String(msg.id ?? '').slice(0, MAX_PLANE_ID_LEN);
        if (!planeId) return;
        const x = Number(msg.x), z = Number(msg.z), ry = Number(msg.ry);
        if (![x, z, ry].every((v) => Number.isFinite(v) && Math.abs(v) < 40000)) return; // (Bron est à 9 km : refusé, l'avion reposé restait « pris » pour les autres)
        let entry = planes.get(planeId);
        if (!entry) { entry = { x: null, z: null, ry: null, heldBy: null }; planes.set(planeId, entry); }
        entry.x = x; entry.z = z; entry.ry = ry; entry.heldBy = null;
        broadcast({ t: 'planePark', id: planeId, x, z, ry }, id);
        return;
      }

      // Rendez-vous posé sur la carte : relayé à TOUT le monde (balise 90 s)
      // PATROUILLE à plusieurs : prévenir le joueur qu'on rejoint (client world/escorte.js)
      if (msg.t === 'patr') {
        const o = players.get(msg.id), now = Date.now();
        if (!o || msg.id === id || me.veh !== 2 || now - (me.lastPatrAt ?? 0) < 400) return;
        me.lastPatrAt = now;
        if (o.ws.readyState === o.ws.OPEN) o.ws.send(JSON.stringify({ t: 'patr', id, name: me.name, on: msg.on ? 1 : 0 }));
        return;
      }
      if (msg.t === 'crs') { police.course(id, me, Boolean(msg.on)); return; } // il court (Grand Prix, Choulans, parkour…)
      if (msg.t === 'zik') { // il joue du piano ou de la guitare (client ui/instrument.js) : aux voisins
        const now = Date.now(), i = msg.i === 1 ? 1 : 0, n = Math.floor(Number(msg.n));
        if (!(n >= 0 && n < (i ? 109 : 16))) return;
        if (now - (me.zikT ?? 0) > 1000) { me.zikT = now; me.zikN = 0; }
        if (++me.zikN > 24) return;
        broadcastNear(me.p, 60, { t: 'zik', id, i, n }, id);
        return;
      }
      if (msg.t === 'miam') { // un repas du Wagdo (client world/wagdoRepas.js) : +50, une fois toutes les 20 s
        const now = Date.now();
        if (now - (me.lastMiamAt ?? 0) < 20000 || me.hp <= 0 || me.downed) return;
        me.lastMiamAt = now; me.hp = Math.min(100, me.hp + 50);
        ws.send(JSON.stringify({ t: 'hp', id, hp: me.hp, regen: true }));
        return;
      }
      if (msg.t === 'tel') { tel.recevoir(id, msg); return; }
      if (msg.t === 'rdv') {
        const now = Date.now();
        if (now - (me.lastRdvAt ?? 0) < 8000) return;
        const x = Number(msg.x), z = Number(msg.z);
        if (![x, z].every((v) => Number.isFinite(v) && Math.abs(v) < 4000)) return;
        me.lastRdvAt = now;
        const out = { t: 'rdv', id, name: me.name, x: Math.round(x), z: Math.round(z) };
        // `crew` : rendez-vous réservé aux joueurs de son crew (sans crew : à tous)
        const crew = msg.crew ? crewOf(me.playerId) : null;
        if (crew) {
          out.crew = 1;
          const txt = JSON.stringify(out);
          for (const [pid, o] of players) if (pid !== id && crewOf(o.playerId) === crew && o.ws.readyState === o.ws.OPEN) o.ws.send(txt);
        } else broadcast(out, id);
        return;
      }

      // Chat de proximité : message visible par les joueurs proches uniquement
      if (msg.t === 'chat') {
        const now = Date.now();
        if (now - me.lastChatAt < CHAT_MIN_INTERVAL_MS) return;
        let text = String(msg.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!text) return;
        me.lastChatAt = now;
        // MODÉRATION : silence en cours, propos haineux bloqués, insultes et
        // coordonnées masquées (moderation.js) ; 3 blocages en 1 h = 1 h de silence
        const mute = muteOf({ id: me.playerId });
        if (mute) { sendTo(me, { t: 'modo', text: mute }); return; }
        const f = filterChat(text);
        if (f.blocked) {
          me.blocks = (me.blocks ?? []).filter((t) => now - t < 3600_000);
          me.blocks.push(now);
          sendTo(me, { t: 'modo', text: '⛔ Message bloqué : propos haineux ou interdits. Ça ne passe pas ici, gone.' });
          if (me.blocks.length >= 3) {
            sanctionHook?.(me.playerId, 'mute', 1, 'propos haineux répétés');
            sendTo(me, { t: 'modo', text: '🔇 Silence pour 1 h : trop de messages bloqués.' });
          }
          return;
        }
        text = f.text;
        noteChat(me.playerId, text);
        const payload = JSON.stringify({ t: 'chat', id, name: me.name, text });
        for (const [pid, other] of players) {
          if (pid === id) continue;
          const dx = other.p[0] - me.p[0];
          const dz = other.p[2] - me.p[2];
          if (dx * dx + dz * dz <= CHAT_RANGE * CHAT_RANGE &&
              other.ws.readyState === other.ws.OPEN) {
            other.ws.send(payload);
          }
        }
        return;
      }
    });

    ws.on('close', () => {
      if (id) { tel.parti(id); police.partir(id); arena.leave(id); coco.leave(id); }
      if (id && players.delete(id)) {
        laser.partir(id); equipages.partir(id);
        // Un avion resté entre les mains d'un joueur qui se déconnecte
        // redevient libre — sans position connue (il était en vol), les
        // autres clients le font réapparaître à son parking d'origine.
        for (const [planeId, entry] of planes) {
          if (entry.heldBy !== id) continue;
          entry.heldBy = null;
          entry.x = entry.z = entry.ry = null;
          broadcast({ t: 'planePark', id: planeId, x: null, z: null, ry: null });
        }
        broadcast({ t: 'pleave', id });
      }
    });
    ws.on('error', () => {});
  });

  // RÉSEAU PAR ZONE (07/12/2026) : chacun reçoit les joueurs à moins de
  // NEAR m à chaque tick (15 Hz) et les autres toutes les 2 s seulement —
  // une seule ville partagée, mais le trafic ne croît plus en n² à pleine
  // cadence. Les lointains restent à jour pour la carte et les arrivées.
  let tickN = 0;
  setInterval(() => {
    tickN++;
    const farTurn = tickN % 30 === 0;
    const lignes = [];
    for (const [pid, e] of players) {
      if (!e.dirty && !farTurn) continue;
      const txt = e.dirty || !e.txt ? ligneEtat(pid, e) : e.txt;
      // Immobile = rien à redire. Dans l'arène on répète quand même : la
      // killcam rejoue les positions reçues.
      const frais = e.dirty && (txt !== e.txt || e.p[0] > 15000);
      e.dirty = false;
      e.txt = txt;
      if (frais || farTurn) lignes.push({ x: e.p[0], z: e.p[2], frais, txt, v: e.veh });
    }
    try { missiles.tick(Date.now()); } catch (err) { console.error('Missiles :', err); }
    try { if (tickN % 15 === 0) coques.tick((TICK_MS * 15) / 1000); } catch (err) { console.error('Coques :', err); }
    try { tel.tick(); } catch (err) { console.error('Téléphone :', err); }
    try { police.tick(Date.now()); } catch (err) { console.error('Police de quartier :', err); }
    try { coco.tick(Date.now()); } catch (err) { console.error('coco.png :', err); }
    // Arène : simulation des bots au même rythme, états joints au même message
    try {
      arena.tick(Date.now());
      for (const r of arena.states(farTurn)) lignes.push({ x: r[1], z: r[3], frais: true, txt: texteLigne(r) });
    } catch (err) {
      console.error('Arène :', err);
    }
    if (lignes.length > 0) sendStatesByZone(lignes, farTurn);
  }, TICK_MS);

  setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.vivant) { ws.terminate(); continue; } // `close` retire le joueur, le client se reconnecte seul
      ws.vivant = false;
      ws.ping();
    }
  }, PING_MS);
  setInterval(() => laser.tick(), 2000);

  // Régénération de vie hors combat : +20 pv/s après 5 s sans dégâts.
  // Envoyé uniquement au joueur concerné (pas de flash chez les autres).
  setInterval(() => {
    const now = Date.now();
    for (const [pid, entry] of players) {
      if (entry.hp >= 100 || entry.hp <= 0 || entry.downed) continue; // (à terre : pas de régénération)
      if (now - entry.lastDamagedAt < 5000) continue;
      entry.hp = Math.min(100, entry.hp + 5);
      if (entry.ws.readyState === entry.ws.OPEN) {
        entry.ws.send(JSON.stringify({ t: 'hp', id: pid, hp: entry.hp, regen: true }));
      }
    }
  }, 250);
}

function sendStatesByZone(lignes, farTurn) {
  if (!wss) return;
  for (const [, e] of players) {
    if (e.ws.readyState !== e.ws.OPEN || e.ws.bufferedAmount > RETARD_MAX) continue;
    const m = messageZone(lignes, e.p[0], e.p[2], farTurn, e.veh === 2 || Boolean(e.bord));
    if (m) e.ws.send(m);
  }
}

// Diffusion aux seuls joueurs à moins de `range` m d'un point
function broadcastNear(p, range, obj, exceptId = null) {
  const data = JSON.stringify(obj);
  for (const [pid, e] of players) {
    if (pid === exceptId || e.ws.readyState !== e.ws.OPEN) continue;
    if ((e.p[0] - p[0]) ** 2 + (e.p[2] - p[2]) ** 2 > range * range) continue;
    e.ws.send(data);
  }
}

function sendTo(entry, obj) {
  if (entry?.ws.readyState === entry.ws.OPEN) entry.ws.send(JSON.stringify(obj));
}

/** un missile a touché : l'appareil encaisse (coques.js), un véhicule au sol comme sous une balle */
function blesserParMissile(id, cibleId, degats, now) {
  const me = players.get(id), target = players.get(cibleId); if (!target) return;
  if (target.veh === 2) { coques.missile(id, cibleId, now); return; }
  target.hp -= degats; target.lastDamagedAt = now; const mort = target.hp <= 0;
  if (mort) target.hp = 100; else broadcast({ t: 'hp', id: cibleId, hp: target.hp, by: id, mis: 1 });
  compter(id, now); if (mort) broadcast({ t: 'death', id: cibleId, by: me ? id : null, byName: me?.name ?? 'un missile', victimName: target.name, kills: me?.kills ?? 0 });
}
/** une victoire de plus : score, XP, défi du jour */
function compter(id, now) {
  const me = players.get(id); if (!me) return; me.kills += 1;
  try {
    q.addScore.run(me.playerId, 'pvp', me.kills, null, now); q.addXp.run(50, me.playerId); q.bumpKills.run(me.playerId);
    broadcast({ t: 'leaderboard', gameId: 'pvp', rows: q.leaderboard.all('pvp') });
    const daily = bumpDaily(me.playerId, 'kill'); if (daily) sendTo(me, { t: 'daily', ...daily });
  } catch (err) { console.error('Score non enregistré :', err); }
}
/** appareil perdu : son pilote s'éjecte (il ne meurt pas), le tireur marque */
function appareilPerdu(par, id) { if (!par) return; compter(par, Date.now()); broadcast({ t: 'mabat', id, by: par, byName: players.get(par)?.name ?? '?', victimName: players.get(id)?.name ?? '?' }); }

// Sanction posée depuis ws.js (silence automatique) : fournie par api.js
let sanctionHook = null;
export function setSanctionHook(fn) { sanctionHook = fn; }

/** un tag vient d'être posé (api.js) : la police prévient le crew qui tient le quartier */
export const policeTag = (playerId, q, x, z) => police.tag(playerId, q, x, z);

// Message à toutes les connexions d'un COMPTE (playerId)
export function sendToPlayer(playerId, obj) {
  for (const e of players.values()) if (e.playerId === playerId) sendTo(e, obj);
}

/** ce que porte un joueur a changé : foulard (`m`, canuts.js), bijoux (`bj`, cristaux.js) */
function annoncerTenue(playerId, k, v) {
  for (const [id, e] of players) if (e.playerId === playerId) { e[k] = v; broadcast({ t: 'soie', id, m: e.so, bj: e.bj, st: e.st }); }
}
export const annoncerSoie = (playerId, rang) => annoncerTenue(playerId, 'so', rang);
export const annoncerBijoux = (playerId, bj) => annoncerTenue(playerId, 'bj', bj);
export const annoncerSertis = (playerId, st) => annoncerTenue(playerId, 'st', st);
export { patrouilles };
/** où est ce joueur, d'après ses propres états (Chamonix décalé de 60 km) ; null : hors ligne */
export function positionDe(playerId) {
  for (const e of players.values()) if (e.playerId === playerId) return e.p;
  return null;
}

// Compte banni : coupé tout de suite
export function kickPlayer(playerId, reason) {
  for (const e of players.values()) {
    if (e.playerId !== playerId) continue;
    sendTo(e, { t: 'error', error: reason, banned: true });
    try { e.ws.close(); } catch { /* déjà fermé */ }
  }
}

// DESCENTE DE POLICE (tag refusé par la modération) : chaque client joue la
// scène (police.js : sirène, agents derrière le joueur, il se retourne, ils
// tirent) ; le serveur décide de la mort 3,8 s plus tard. Pas dans l'arène.
const POLICE_KILL_MS = 3800;
export function policeRaid(playerId, raison) {
  for (const [wid, e] of players) {
    if (e.playerId !== playerId) continue;
    if (e.p[0] > 15000) { sendTo(e, { t: 'modo', text: `🚨 Tag retiré : ${raison}.` }); continue; }
    broadcast({ t: 'police', id: wid, p: e.p, r: raison });
    setTimeout(() => {
      if (players.get(wid) !== e) return;
      e.hp = 100;
      broadcast({ t: 'death', id: wid, by: null, byName: '👮 la police municipale', victimName: e.name, kills: 0 });
    }, POLICE_KILL_MS);
  }
}

export function broadcast(obj, exceptId = null) {
  if (!wss) return;
  const data = JSON.stringify(obj);
  for (const [pid, entry] of players) {
    if (pid === exceptId) continue;
    if (entry.ws.readyState === entry.ws.OPEN) entry.ws.send(data);
  }
}
