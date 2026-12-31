import { poserGeste, recevoirGeste } from '../world/gestesDistants.js';
import { COUP, lirePhare } from '../../../shared/gestes-reseau.js';
import { creerPhare } from '../world/phareAerien.js';
import { creerHorloge } from './escorte.js';
import * as THREE from 'three';
import { hashColor, makeGlowSprite } from '../world/utils.js';
import { buildHuman } from '../world/human.js';
import { buildAvatar, avatarsEnabled, avatarFor } from '../world/avatars.js';
import { buildMirageModel, buildPlaneModel } from '../world/aviation.js';
import { creerTigre } from '../world/tigre.js';
import { creerHelicoPolice } from '../world/helicoPolice.js';
import { creerLeclerc } from '../world/leclerc.js';
import { creerRafale } from '../world/rafale.js';
import { buildVelovModel } from '../world/velov.js';
import { mettreFoulard } from '../world/soie.js';
import { mettreBijoux } from '../world/bijoux.js';
import { updateEquipment, disposeEquipment, makeGhostCar, carKindOf } from '../world/equipement.js';
import { EQ_PEDALO, EQ_VTT } from './enginCodes.js';
import { createMusicSource, gainForDistance } from '../music.js';
import { buildWeaponModel, WEAPON_IDS, GRIPS } from './weapon.js';
import { habillerArme } from './armesGlb.js';
import { majPierre, poserPierre } from '../world/pierre.js';
import { pierreDe } from '../../../shared/sertissage.js';
import * as net from '../net.js';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { poseSculpte } from '../world/emotesPose.js';
import { varianteDe, varier } from '../world/variantes.js';
import { TENUES, tenueDe } from '../../../shared/tenues.js';

const DELAI_VOL = 0.19; // (avions : l'instant exact est connu, on lisse mieux)
const INTERP_DELAY = 0.12; // secondes de retard de rendu pour interpoler

const PANTS = [0x39404e, 0x4e4439, 0x2e3a4e, 0x44394e];


export function createRemotePlayers(scene, shootables, { onHitRemote, getListenerPos, getListenerYaw, gore = null, getNuit = null, sol = () => 0, neigeSous = null, monde = null } = {}) {
  const phareDir = { x: 0, y: 0, z: 0 }, _pd = new THREE.Vector3(), _po = new THREE.Vector3(), ctxPhare = () => monde?.() ?? { scene };
  const remotes = new Map();

  function spawn(id, name, p, ry, so = 0, bj = 0, bot = false, st = 0) {
    if (remotes.has(id)) return;
    const baseColor = hashColor(name);
    const human = buildHuman({
      shirt: baseColor.getHex(),
      pants: PANTS[name.length % PANTS.length],
      fem: false, veste: false, jupe: false, barbe: false, // avatar de joueur : tenue fixe
    });
    const nameplate = makeNameplate(name);
    human.group.add(nameplate);
    human.group.position.set(p[0], p[1], p[2]);
    human.group.rotation.y = ry;
    scene.add(human.group); human.group.userData.garderLoin = true;

    // headshot = impact au-dessus du cou (tête : 1,50 → 1,82 m)
    for (const mesh of human.hitMeshes) {
      mesh.userData.onHit = (hit) => onHitRemote?.(
        id, hit, Boolean(hit?.point) && hit.point.y - human.group.position.y > 1.5 * human.group.scale.y
      );
      shootables?.push(mesh);
    }
    // Aide à la visée (voir weapon.js) : centre du torse, sauf en véhicule
    human.hitMeshes[0].userData.aimPoint = (out) => {
      const r = remotes.get(id);
      if (!r || r.inVehicle || !human.group.visible) return null;
      return out.copy(human.group.position).setY(human.group.position.y + 1.15);
    };

    const bubble = makeChatBubble();
    bubble.visible = false;
    human.group.add(bubble);

    // Personnage réaliste (avatars Rocketbox) : l'humain sculpté tient la
    // place le temps du chargement, puis on l'échange (sauf palier Bas)
    if (avatarsEnabled()) {
      const nom = bot ? avatarFor(name) : TENUES[0].avatar;
      visage(buildAvatar(nom), nom, name).then((av) => { if (!remotes.get(id)?.tn) swapIn(id, human, av); }).catch(() => {}); // (les bots gardent leur variété)
    }

    remotes.set(id, {
      bot, tn: 0, // tn : tenue (shared/tenues.js)
      human, name, baseColor, bubble, nameplate, team: -1, so, bj, st, // st : pierres serties sur ses lames (shared/sertissage.js) ; so : foulard de soie (shared/canuts.js) ; bj : bijoux de cristal (shared/cristaux.js)
      buffer: [{ t: performance.now() / 1000, p, ry }],
      flashUntil: 0,
      bubbleUntil: 0,
      animTime: Math.random() * 10,
      prevPos: new THREE.Vector3(p[0], p[1], p[2]),
    });
    if (so) mettreFoulard(human, so);
    if (bj) mettreBijoux(human, bj);
  }
  // chacun son visage, le même chez tous (variantes.js) ; en cas de pépin, le modèle tel quel
  const visage = async (promesse, nom, pseudo) => { const av = await promesse; await varier(av, nom, varianteDe(pseudo, nom), { joueur: true }).catch(() => {}); return av; };
  function habiller(id, tn) { // il a changé de tenue (shared/tenues.js)
    const r = remotes.get(id); r.tn = tn; if (!avatarsEnabled()) return;
    visage(buildAvatar(tenueDe(tn).avatar, { exact: true }), tenueDe(tn).avatar, r.name).then((av) => { const q = remotes.get(id); if (q === r && r.tn === tn) swapIn(id, r.human, av); }).catch(() => {});
  }
  function tenue(id, { m, bj, st }) { // ce qu'il porte a changé
    const r = remotes.get(id);
    if (r && st != null) { r.st = st; if (r.weapon) majPierre(r.weapon, pierreDe(st, WEAPON_IDS[r.weaponCode - 1])); }
    if (r && bj != null) { r.bj = bj; mettreBijoux(r.human, bj); }
    if (r && m != null) foulard(id, m);
  }
  function foulard(id, so) {
    const r = remotes.get(id);
    if (r) { r.so = so; mettreFoulard(r.human, so); }
  }

  function swapIn(id, old, av) {
    const r = remotes.get(id);
    if (!r || r.human !== old) return; // parti (ou déjà échangé) entre-temps
    const g = av.group, og = old.group;
    g.position.copy(og.position);
    g.rotation.copy(og.rotation);
    g.scale.copy(og.scale);
    // étiquette, bulle, losange d'équipe… suivent ; l'arme sera rebâtie
    if (r.weapon) { old.armR.remove(r.weapon); r.weapon = null; r.muzzle = null; r.weaponCode = 0; }
    for (const c of [...og.children]) if (c.isSprite) g.add(c);
    for (const mesh of old.hitMeshes) {
      const i = shootables?.indexOf(mesh) ?? -1;
      if (i >= 0) shootables.splice(i, 1);
    }
    for (const mesh of av.hitMeshes) {
      mesh.userData.onHit = (hit) => onHitRemote?.(
        id, hit, Boolean(hit?.point) && hit.point.y - g.position.y > 1.5 * g.scale.y
      );
      shootables?.push(mesh);
    }
    av.hitMeshes[0].userData.aimPoint = (out) => {
      const rr = remotes.get(id);
      if (!rr || rr.inVehicle || !g.visible) return null;
      return out.copy(g.position).setY(g.position.y + 1.15);
    };
    av.animate = av.animateArmed; // bras en position de tir quand l'arme est sortie
    g.visible = og.visible;
    scene.remove(og);
    scene.add(g); g.userData.garderLoin = true;
    r.human = av;
    if (r.so) mettreFoulard(av, r.so);
    if (r.bj) mettreBijoux(av, r.bj);
    if (r.team >= 0) av.setBand(TEAM_COLORS[r.team].getHex());
    av.setRim?.(r.team === 0 ? RIM_FOE : null, RIM_K);
    if (r.zombie) av.setZombie?.(true);
    if (r.crowd) { r.crowd = false; setCrowd(id, true); } // reste dans la horde
    r.glow = -1; // lueur (nuit, équipe) à reposer sur les nouveaux matériaux
  }

  // ÉQUIPES DE L'ARÈNE : losange de couleur au-dessus de la tête (il ne
  // traverse pas les murs) + brassard aux deux bras sur les avatars. Plus
  // de lueur sur le corps. L'étiquette de nom se voit à travers tout :
  // on la cache aux adversaires (hideName) pour ne pas offrir un radar.
  const TEAM_COLORS = [new THREE.Color(0xe23a2e), new THREE.Color(0x2f76f0)];
  // liseré des ADVERSAIRES (équipe relative 0 = rouge) : silhouette néon
  // lisible dans la brume de l'arène (avatars seulement)
  const RIM_FOE = 0xff3322, RIM_K = 0.8;
  function setTeam(id, team, hideName = false) {
    const r = remotes.get(id);
    if (!r) return;
    r.nameplate.visible = !hideName;
    if (r.team === team) return;
    r.team = team;
    r.glow = -1; // force le recalcul de la lueur (voir update)
    r.human.setBand?.(team >= 0 ? TEAM_COLORS[team].getHex() : null);
    r.human.setRim?.(team === 0 ? RIM_FOE : null, RIM_K);
    if (team >= 0 && !r.teamMark) {
      r.teamMark = new THREE.Sprite(new THREE.SpriteMaterial({ rotation: Math.PI / 4 }));
      r.teamMark.scale.setScalar(0.2);
      r.teamMark.position.y = 2.02;
      r.human.group.add(r.teamMark);
    }
    if (r.teamMark) {
      r.teamMark.visible = team >= 0;
      if (team >= 0) r.teamMark.material.color.copy(TEAM_COLORS[team]);
    }
  }
  // MODE ZOMBIES (arène) : ce bot est un mort-vivant — avatar retouché
  // (avatars.js `setZombie`), ou teinte verdâtre pour l'humain sculpté
  const ZOMBIE_TINT = 0x7e9a68;
  function setZombie(id, on) {
    const r = remotes.get(id);
    if (!r || Boolean(r.zombie) === Boolean(on)) return;
    r.zombie = Boolean(on);
    r.nextGroan = performance.now() / 1000 + 1 + Math.random() * 4;
    if (r.human.isAvatar) r.human.setZombie?.(r.zombie);
    else if (r.zombie) r.human.shirtMat.color.setHex(ZOMBIE_TINT); else r.human.clearTint();
  }
  function resetTeams() {
    for (const id of remotes.keys()) setTeam(id, -1, false);
  }

  function showChat(id, text) {
    const r = remotes.get(id);
    if (!r) return;
    setBubbleText(r.bubble, text, r.name);
    r.bubble.visible = true;
    r.bubbleUntil = performance.now() / 1000 + 6;
  }

  function remove(id) {
    const r = remotes.get(id);
    if (!r) return;
    if (r.car) scene.remove(r.car);
    if (r.plane) scene.remove(r.plane);
    if (r.jet) scene.remove(r.jet);
    if (r.helico) scene.remove(r.helico); if (r.police) scene.remove(r.police);
    if (r.phare) for (const o of r.phare.objets) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    if (r.char) scene.remove(r.char);
    disposeEquipment(scene, r);
    r.music?.stop();
    scene.remove(r.human.group);
    if (shootables) {
      for (const mesh of r.human.hitMeshes) {
        const i = shootables.indexOf(mesh);
        if (i !== -1) shootables.splice(i, 1);
      }
    }
    remotes.delete(id);
  }

  // MORT : le personnage s'écroule sur place (2,6 s) au lieu de disparaître
  // d'un coup — sa position est figée là où il est tombé pendant ce temps.
  // `by` = tueur (id) : le corps part dans le sens du tir. Avatars : vrai
  // RAGDOLL (world/avatars.js) ; humains sculptés : bascule en arrière.
  function fall(id, by = null) {
    const r = remotes.get(id);
    const t = performance.now() / 1000;
    if (!r || (r.deadUntil ?? 0) > t) return;
    const g = r.human.group;
    r.deadAt = t;
    r.deadUntil = t + 2.6;
    r.deadPos = g.position.clone();
    r.deadRy = g.rotation.y;
    const from = by != null ? (remotes.get(by)?.human.group.position ?? getListenerPos?.()) : null;
    let dx = Math.sin(r.deadRy), dz = Math.cos(r.deadRy); // à défaut : à la renverse
    if (from) { dx = g.position.x - from.x; dz = g.position.z - from.z; }
    const l = Math.hypot(dx, dz) || 1;
    r.rag = !r.crowd && Boolean(r.human.ragdollStart?.(dx / l, dz / l));
    r.ragLast = t;
    const cy = r.human.chestY?.() ?? g.position.y + 1.3;
    gore?.burst(g.position.x, cy, g.position.z, dx / l, dz / l, 26);
    r.poolAt = t + 0.9; // la flaque vient quand le corps est au sol
    // cri : plus fort de près, inaudible au-delà de 60 m
    const lp = getListenerPos?.();
    const d = lp ? Math.hypot(lp.x - g.position.x, lp.z - g.position.z) : 30;
    if (d < 60) audio.scream?.(Math.max(0.05, 1 - d / 60), (id.length * 7 + id.charCodeAt(id.length - 1)) % 5);
  }

  function flash(id) {
    const r = remotes.get(id);
    if (!r) return;
    // avatars : éclair BLANC qui retombe en ~0,15 s (lisible de loin) ;
    // humains sculptés : l'ancienne teinte rouge
    if (r.human.setHitFx) { r.hitFx = 1; return; }
    r.human.shirtMat.color.set(0xff2222);
    r.flashUntil = performance.now() / 1000 + 0.25;
  }

  // Éclair de bouche bref quand un joueur distant tire — le serveur ne
  // broadcast jamais le 'shot' à son propre auteur (voir ws.js), donc ceci
  // ne se déclenche que pour de VRAIS tireurs distants.
  function muzzleFlash(id) {
    const r = remotes.get(id);
    if (!r?.muzzle) return;
    r.muzzleUntil = performance.now() / 1000 + 0.06;
    r.human.kickShot?.(); // secousse de recul dans les bras
  }
  net.on('shot', (msg) => {
    if (!msg.melee) { muzzleFlash(msg.id); return; }
    // coup de griffe d'un zombie : le bras s'abat, râle de près
    const r = remotes.get(msg.id);
    if (r?.zombie) {
      r.human.zombieSwipe?.();
      const lp = getListenerPos?.(), gp = r.human.group.position;
      if (lp && Math.hypot(gp.x - lp.x, gp.z - lp.z) < 10) audio.zombieGroan?.(0.9, 0, 4);
    }
  });

  net.on('hello', (msg) => {
    for (const pl of msg.players) spawn(pl.id, pl.name, pl.p, pl.ry, pl.so, pl.bj, pl.bot, pl.st);
  });
  net.on('pjoin', (msg) => spawn(msg.id, msg.name, msg.p, msg.ry, msg.so, msg.bj, msg.bot, msg.st));
  net.on('soie', (msg) => tenue(msg.id, msg)); // une soie, un bijou gagné ou choisi
  net.on('pleave', (msg) => remove(msg.id));
  net.on('hp', (msg) => {
    if (!msg.regen) flash(msg.id); // (pas d'éclair pour un soin)
    // touché : petite gerbe de sang (pas pour un soin)
    const r = msg.regen ? null : remotes.get(msg.id);
    if (r && gore) {
      const g = r.human.group, from = msg.by != null ? (remotes.get(msg.by)?.human.group.position ?? getListenerPos?.()) : null;
      let dx = 0, dz = 0;
      if (from) { dx = g.position.x - from.x; dz = g.position.z - from.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
      gore.burst(g.position.x, g.position.y + 1.25, g.position.z, dx, dz, 9);
    }
  });
  net.on('death', (msg) => { flash(msg.id); fall(msg.id, msg.by); });
  // Doigt d'honneur VU PAR TOUS : chacun reçoit les éliminations, donc
  // chacun sait quand un combattant (joueur ou bot) vient d'abattre deux fois
  // de suite le même adversaire — aucun message réseau en plus.
  const lastVictimOf = new Map(); // tueur → dernière victime
  net.on('akill', (msg) => {
    fall(msg.v, msg.by);
    if (msg.by == null || msg.tk || msg.by === msg.v) return;
    if (lastVictimOf.get(msg.by) === msg.v && !remotes.get(msg.v)?.zombie && !tenueDe(remotes.get(msg.by)?.tn).sobre) remotes.get(msg.by)?.human.flipOff?.();
    lastVictimOf.set(msg.by, msg.v);
  });
  net.on('chat', (msg) => showChat(msg.id, msg.text));
  net.on('states', (msg) => {
    const now = performance.now() / 1000;
    for (const [id, x, y, z, ry, , veh, vry, mus, vpx, vrz, vjet, wpn, cr, pk, ln, eq, vt, vc, em, tv, tn, ge, et] of msg.s) {
      const r = remotes.get(id);
      if (!r) continue;
      if (!r.bot && (tn ?? 0) !== r.tn) habiller(id, tn ?? 0);
      recevoirGeste(r, ge ?? 0); // (recharge, coup, tour de couteau)
      r.perks = pk ?? 0; // 1 = pied léger, 2 = fantôme (arène)
      if (veh !== 2 || !tv) r.horloge = null;
      r.buffer.push({
        t: veh === 2 && tv ? (r.horloge ??= creerHorloge())(tv, now) : now, p: [x, y, z], ry,
        veh: veh ?? 0, vry: vry ?? 0, mus: mus ?? 0,
        vpx: vpx ?? 0, vrz: vrz ?? 0, vjet: vjet ?? 0, et: et ?? 0, wpn: wpn ?? 0, cr: cr ?? 0, ln: ln ?? 0,
        eq: eq ?? 0, vt: vt ?? 0, vc: vc ?? 0, em: em ?? 0,
      });
      if (r.buffer.length > 30) r.buffer.shift();
    }
  });

  // les deux états qui encadrent l'instant affiché, et où l'on en est entre eux
  const cadreE = { a: null, b: null, alpha: 1 };
  function encadrer(buf, now) {
    let a = buf[0], b = buf[buf.length - 1];
    const vole = b.veh === 2, renderTime = now - (vole ? DELAI_VOL : INTERP_DELAY);
    for (let i = buf.length - 1; i >= 0; i--) if (buf[i].t <= renderTime) { a = buf[i]; b = buf[Math.min(i + 1, buf.length - 1)]; break; }
    const span = b.t - a.t; cadreE.a = a; cadreE.b = b;
    cadreE.alpha = span > 0 ? Math.min(vole && span < 0.4 ? 2.5 : 1, (renderTime - a.t) / span) : 1; // (en vol, on prolonge un peu plutôt que de s'arrêter net)
    return cadreE;
  }
  /** pose de l'hélicoptère d'un joueur MAINTENANT (world/equipage.js : la caméra du passager est posée avant `update`, qui
   *  reprendra le même instant — sinon l'habitacle a une image de retard sur l'œil). null : il n'est pas aux commandes */
  function poseAppareil(id, P) {
    const r = remotes.get(id); if (!r?.buffer.length || r.buffer.at(-1).veh !== 2) return null;
    r.tFige = performance.now() / 1000; const { a, b, alpha } = encadrer(r.buffer, r.tFige), t = (x, y) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * alpha;
    P.p.set(a.p[0] + (b.p[0] - a.p[0]) * alpha, a.p[1] + (b.p[1] - a.p[1]) * alpha, a.p[2] + (b.p[2] - a.p[2]) * alpha); P.cap = t(a.vry ?? 0, b.vry ?? 0);
    P.q.setFromEuler(_eA.set(t(a.vpx ?? 0, b.vpx ?? 0), P.cap, t(a.vrz ?? 0, b.vrz ?? 0), 'YXZ')); return P;
  }
  const _eA = new THREE.Euler();

  let lastFrame = performance.now() / 1000;

  function update() {
    const nowSec = performance.now() / 1000;
    const frameDt = Math.min(0.1, nowSec - lastFrame);
    lastFrame = nowSec;

    // La nuit, les autres joueurs luisent de leur couleur (émissif, pas de
    // vraie lumière) : repérables dans les rues sombres, comme en néon.
    const glow = 0.5 * (state.night ?? 0);
    for (const r of remotes.values()) {
      if (r.glow !== glow) {
        r.glow = glow;
        // lueur de nuit : seulement les personnages sculptés hors équipe
        // (ni halo d'équipe, ni halo sur les avatars réalistes)
        r.human.shirtMat.emissive.copy(r.baseColor).multiplyScalar(r.team >= 0 || r.human.isAvatar ? 0 : glow);
      }
      if (r.hitFx > 0) {
        r.hitFx = Math.max(0, r.hitFx - frameDt * 7);
        r.human.setHitFx?.(r.hitFx * r.hitFx * 1.4);
      }
      if (r.flashUntil && nowSec > r.flashUntil) {
        r.human.clearTint();
        if (r.zombie && !r.human.isAvatar) r.human.shirtMat.color.setHex(ZOMBIE_TINT);
        r.flashUntil = 0;
      }
      // grognements des zombies (spatialisés, toutes les 3 à 8 s)
      if (r.zombie && nowSec > (r.nextGroan ?? 0) && !((r.deadUntil ?? 0) > nowSec)) {
        r.nextGroan = nowSec + 3 + Math.random() * 5;
        const lp = getListenerPos?.(), gp = r.human.group.position;
        if (lp && gp.y > -20) {
          const dx = gp.x - lp.x, dz = gp.z - lp.z, d = Math.hypot(dx, dz);
          if (d < 32) {
            const yaw = getListenerYaw?.() ?? 0;
            audio.zombieGroan?.(Math.pow(1 - d / 32, 1.5), (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / (d || 1) * 0.8, (r.name.length % 4));
          }
        }
      }
      if (r.bubbleUntil && nowSec > r.bubbleUntil) {
        r.bubble.visible = false;
        r.bubbleUntil = 0;
      }
      if (r.buffer.length === 0) continue;
      const { a, b, alpha } = encadrer(r.buffer, r.tFige ?? nowSec); r.tFige = null; // (tFige : son passager vient de lire sa pose, la même image)
      const g = r.human.group;
      g.position.set(
        a.p[0] + (b.p[0] - a.p[0]) * alpha,
        a.p[1] + (b.p[1] - a.p[1]) * alpha,
        a.p[2] + (b.p[2] - a.p[2]) * alpha
      );
      let dry = b.ry - a.ry;
      while (dry > Math.PI) dry -= Math.PI * 2;
      while (dry < -Math.PI) dry += Math.PI * 2;
      g.rotation.y = a.ry + dry * alpha;

      // Véhicule visible quand le joueur conduit : sa voiture (1), son avion
      // ou son Rafale (2), son Vélo'v (3)
      let vehCode = b.veh ?? a.veh ?? 0; if (vehCode === 2 && (r.sansAppareil ?? 0) > nowSec) vehCode = 0; // (l'épave tombe déjà : world/degats.js)
      const jetCode = b.vjet ?? a.vjet ?? 0;
      const veh = vehCode > 0;
      const aMoto = vehCode === 1 && carKindOf(b.vt ?? 0) === 'moto', aChar = vehCode === 1 && carKindOf(b.vt ?? 0) === 'char';
      if (aChar && !r.char) { r.char = creerLeclerc(); scene.add(r.char); Object.assign(r.char.userData, { garderLoin: true, noCull: true }); }
      r.inVehicle = (veh && vehCode !== 3 && !aMoto) || r.bord === 'assis'; // à vélo, on reste une cible
      // le VRAI modèle et la vraie teinte (champs `vt` / `vc` ; anciens
      // clients : cabriolet à la couleur du joueur)
      if (vehCode === 1) {
        const kind = carKindOf(b.vt ?? 0);
        const hex = b.vc || r.baseColor.getHex();
        if (!aMoto && !aChar && r.car?.userData.key !== `${kind}:${hex}`) {
          if (r.car) scene.remove(r.car);
          r.car = makeGhostCar(kind, hex);
          scene.add(r.car); r.car.userData.garderLoin = true;
        }
      }
      if (vehCode === 2 && !jetCode && !r.plane) {
        r.plane = makeGhostPlane(r.baseColor);
        scene.add(r.plane); r.plane.userData.garderLoin = true;
      }
      if (vehCode === 2 && jetCode === 2 && !r.helico) { r.helico = creerTigre(); scene.add(r.helico); r.helico.userData.garderLoin = true; }
      if (vehCode === 2 && jetCode === 3 && !r.police) { r.police = creerHelicoPolice(); scene.add(r.police); r.police.userData.garderLoin = true; }
      if (vehCode === 2 && jetCode === 1 && !r.jet) {
        r.jet = creerRafale({ repli: buildMirageModel(r.baseColor.clone().multiplyScalar(0.85).getHex()) });
        scene.add(r.jet); r.jet.userData.garderLoin = true;
      }
      // 3 = Vélo'v : le vélo apparaît sous l'avatar, qui reste visible
      if (vehCode === 3 && !r.bike) {
        r.bike = buildVelovModel();
        scene.add(r.bike); r.bike.userData.garderLoin = true;
      }
      if (r.bike) {
        r.bike.visible = vehCode === 3;
        if (r.bike.visible) {
          r.bike.position.copy(g.position);
          r.bike.rotation.y = (b.vry ?? a.vry ?? 0);
        }
      }

      // Équipement porté ou monté (jetpack, parachute, pédalo) : world/equipement.js
      const eqBits = b.eq ?? 0;
      r.motoTeinte = aMoto ? b.vc || 0 : null;
      const vryA = a.vry ?? 0, vryL = aMoto ? vryA + Math.atan2(Math.sin((b.vry ?? 0) - vryA), Math.cos((b.vry ?? 0) - vryA)) * alpha : b.vry ?? 0; // (moto : cap interpolé, l'inclinaison s'en déduit)
      updateEquipment(scene, r, g, eqBits, vryL, nowSec, b.vpx ?? 0, b.vrz ?? 0);

      // Arme tenue en main : on voit un autre joueur la sortir, la ranger,
      // et l'éclair de bouche quand il tire (voir muzzleFlash/net.on('shot')).
      // Rien en véhicule/avion — les mains sont sur les commandes.
      // Mort récente : figé à l'endroit de la chute, le corps bascule en arrière
      const dead = (r.deadUntil ?? 0) > nowSec;
      if (dead) {
        if (r.rag) {
          // ragdoll : le groupe et les os sont pilotés par la simulation
          r.human.ragdollStep(Math.min(0.25, nowSec - r.ragLast), r.deadPos.y);
          r.ragLast = nowSec;
          if (r.weapon) r.weapon.visible = false; // l'arme ne reste pas plantée en l'air
        } else {
          g.position.copy(r.deadPos);
          const k = Math.min(1, (nowSec - r.deadAt) / 0.5);
          g.rotation.order = 'YXZ';
          g.rotation.set(-k * k * 1.5, r.deadRy, 0);
          g.position.y += k * 0.12; // le dos repose sur le sol, pas dedans
        }
        if (r.poolAt && nowSec > r.poolAt) {
          r.poolAt = 0;
          gore?.pool(g.position.x + (r.rag ? 0 : -Math.sin(r.deadRy) * 0.6), r.deadPos.y, g.position.z + (r.rag ? 0 : -Math.cos(r.deadRy) * 0.6));
        }
      } else if (r.deadUntil) {
        r.deadUntil = 0;
        if (r.rag) { r.human.ragdollStop(); r.rag = false; }
        if (r.weapon) r.weapon.visible = true;
        g.rotation.order = 'YXZ';
        g.rotation.set(0, r.deadRy, 0);
      }
      // Accroupi : vraie posture pour les avatars, silhouette tassée sinon
      const crouching = !veh && !dead && Boolean((b.cr ?? 0) || (eqBits & EQ_VTT) || r.bord === 'porte'); // (VTT : debout sur les pédales, genoux fléchis)
      g.userData.crouch = crouching;
      // taille propre (zombies de l'arène : Gros Bouchon, boss — setSize)
      const sz = r.size ?? ONE3;
      const squat = (crouching && !r.human.isAvatar ? 0.7 : 1) * sz[1];
      if (Math.abs(g.scale.y - squat) > 0.005) g.scale.y += (squat - g.scale.y) * 0.3;
      g.scale.x = sz[0]; g.scale.z = sz[2];
      // Emote : les mains sont prises, l'arme disparaît le temps du geste (shared/emotes.js)
      const em = veh || dead ? 0 : (b.em ?? 0);
      g.userData.emote = em;
      const wpnCode = veh || em || (eqBits & (EQ_PEDALO | EQ_VTT)) ? 0 : (b.wpn ?? a.wpn ?? 0);
      if (wpnCode !== (r.weaponCode ?? 0)) {
        if (r.weapon) { r.human.armR.remove(r.weapon); r.weapon = null; r.muzzle = null; }
        const wid = WEAPON_IDS[wpnCode - 1];
        if (wid) {
          r.weapon = poserPierre(buildWeaponModel(wid), wid); majPierre(r.weapon, pierreDe(r.st, wid)); habillerArme(r.weapon, wid, { loin: true });
          if (r.human.isAvatar) {
            r.weapon.position.set(0, 0, 0); // support déjà calé sur la main, pointé devant
            // lance et bouclier : le bouclier (réglé pour la vue subjective,
            // bas à gauche) remonte devant l'avant-bras gauche du personnage
            if (wid === 'lance') r.weapon.children[1]?.position.set(-0.36, 0.2, -0.2);
          } else {
            r.weapon.position.set(0.02, -0.5, -0.06);
            r.weapon.rotation.set(-1.15, 0, 0);
          }
          // lueur ronde (texture de halo partagée), pas un carré blanc
          r.muzzle = makeGlowSprite(0xfff2b0, 0.4, 0);
          r.muzzle.position.set(0, 0, -0.5);
          r.muzzle.userData.noShadow = true;
          r.weapon.add(r.muzzle);
          r.human.armR.add(r.weapon);
        }
        r.weaponCode = wpnCode;
      }
      if (r.muzzle) {
        r.muzzle.material.opacity = (r.muzzleUntil && nowSec < r.muzzleUntil) ? 1 : 0;
      }
      let dvry = (b.vry ?? 0) - (a.vry ?? 0);
      while (dvry > Math.PI) dvry -= Math.PI * 2;
      while (dvry < -Math.PI) dvry += Math.PI * 2;
      const vry = (a.vry ?? 0) + dvry * alpha;
      let dvpx = (b.vpx ?? 0) - (a.vpx ?? 0);
      let dvrz = (b.vrz ?? 0) - (a.vrz ?? 0);
      while (dvpx > Math.PI) dvpx -= Math.PI * 2;
      while (dvpx < -Math.PI) dvpx += Math.PI * 2;
      while (dvrz > Math.PI) dvrz -= Math.PI * 2;
      while (dvrz < -Math.PI) dvrz += Math.PI * 2;
      const vpx = (a.vpx ?? 0) + dvpx * alpha;
      const vrz = (a.vrz ?? 0) + dvrz * alpha;
      if (r.car) {
        r.car.visible = vehCode === 1 && !aMoto && !aChar;
        if (r.car.visible) {
          r.car.position.copy(g.position);
          r.car.rotation.y = vry;
          r.car.userData.maj?.(frameDt); // (Formule 1 : son pilote)
        }
      }
      // CONDUCTEUR (28/12/2026) : il se tenait debout au milieu de sa voiture, la tête par le toit.
      // Caché dans tout ce qui est fermé (ou qui a son propre pilote), assis au volant du cabriolet
      const cabrio = vehCode === 1 && carKindOf(b.vt ?? 0) === 'cabrio', cache = (vehCode === 1 && !aMoto && !cabrio) || (vehCode === 2 && jetCode > 0);
      r.cache = g.userData.cache = cache; if (!r.human.isAvatar) r.human.mesh.visible = !cache && !r.crowd; // (à chaque image : swapIn change le groupe)
      if (cabrio) { g.userData.sit = true; g.rotation.y = vry; g.position.x += -0.42 * Math.cos(vry) + 0.3 * Math.sin(vry); g.position.z += 0.42 * Math.sin(vry) + 0.3 * Math.cos(vry); g.position.y += 0.3; }
      if (r.char) { // char : chenilles d'après le déplacement, tourelle et canon dans vpx / vrz
        r.char.visible = aChar;
        if (aChar) {
          const U = r.char.userData, P = r.char.position, cap0 = r.char.rotation.y, f = -(g.position.x - P.x) * Math.sin(vry) - (g.position.z - P.z) * Math.cos(vry), w = Math.atan2(Math.sin(vry - cap0), Math.cos(vry - cap0)) * 1.3; if (Math.abs(f) < 4) U.avancer(f - w, f + w);
          P.copy(g.position); r.char.rotation.set(0, vry, 0, 'YXZ'); U.tourelle = vpx; U.elevation = vrz; U.animer(frameDt, P.distanceTo(getListenerPos?.() ?? P));
        }
      }
      if (r.plane) {
        r.plane.visible = vehCode === 2 && !jetCode;
        if (r.plane.visible) {
          r.plane.position.copy(g.position);
          r.plane.rotation.set(vpx, vry, vrz, 'YXZ');
          r.plane.userData.prop.rotation.z += frameDt * 25;
        }
      }
      if (r.helico) {
        r.helico.visible = vehCode === 2 && jetCode === 2;
        if (r.helico.visible) { r.helico.position.copy(g.position); r.helico.rotation.set(vpx, vry, vrz, 'YXZ'); r.helico.userData.animer(frameDt, { occupe: true, rotor: 1, d: g.position.distanceTo(getListenerPos?.() ?? g.position) }); }
      }
      if (r.police) {
        r.police.visible = vehCode === 2 && jetCode === 3;
        if (r.police.visible) { r.police.position.copy(g.position); r.police.rotation.set(vpx, vry, vrz, 'YXZ'); r.police.userData.animer(frameDt, { occupe: true, rotor: 1, nuit: getNuit?.() ?? 0, d: g.position.distanceTo(getListenerPos?.() ?? g.position) }); }
        // son projecteur et sa sirène (champ `vc`) : le faisceau part de la machine et touche le sol chez nous
        const F = lirePhare(r.police.visible ? b.vc ?? 0 : 0, phareDir); r.police.userData.gyro = F.sirene;
        if (F.on || r.phare?.k > 0.01) {
          r.phare ??= creerPhare(ctxPhare(), { nom: 'phare-joueur' }); r.phareD ??= new THREE.Vector3(F.d.x, F.d.y, F.d.z); r.phareD.lerp(_pd.set(F.d.x, F.d.y, F.d.z), Math.min(1, frameDt * 9)).normalize();
          if (F.on) r.police.userData.viser?.(_pd.copy(r.phareD)); r.police.userData.projecteur?.(_po); r.phare.maj(frameDt, _po, r.phareD, F.on, getNuit?.() ?? 0);
        }
        if (F.sirene) { if ((r.sirT = (r.sirT ?? 0) - frameDt) <= 0) { r.sirT = 3.6; const o = getListenerPos?.(), v = o ? 1 - r.police.position.distanceTo(o) / 900 : 0; if (v > 0) audio.siren?.(0.7 * v * v, 3.6); } } else r.sirT = 0;
      }
      if (r.jet) {
        r.jet.visible = vehCode === 2 && jetCode === 1;
        if (r.jet.visible) {
          r.jet.position.copy(g.position);
          r.jet.rotation.set(vpx, vry, vrz, 'YXZ');
          // train et postcombustion déduits du vol (rien de plus sur le réseau)
          const o = getListenerPos?.() ?? g.position, va = frameDt > 0 && r.jetAvant ? g.position.distanceTo(r.jetAvant) / frameDt : 0;
          (r.jetAvant ??= g.position.clone()).copy(g.position);
          r.jetV = (r.jetV ?? va) + (va - (r.jetV ?? va)) * Math.min(1, frameDt * 3);
          r.jet.userData.animer(frameDt, { occupe: true, alt: Math.max(0, g.position.y - sol(g.position.x, g.position.z)), vitesse: r.jetV, gaz: Math.min(1, 0.1 + r.jetV / 200), tangage: vpx, d: g.position.distanceTo(o) });
        }
      }

      // Enceinte portable du joueur distant : musique positionnelle
      // (volume par distance ; une source lointaine ne programme rien)
      const musCode = b.mus ?? a.mus ?? 0;
      if (musCode > 0) {
        if (!r.music) r.music = createMusicSource();
        if (r.music.track !== musCode) {
          r.music.setVolume(0);
          r.music.start(musCode);
        }
        const lp = getListenerPos?.();
        const d = lp ? Math.hypot(lp.x - g.position.x, lp.z - g.position.z) : 999;
        r.music.setVolume(gainForDistance(d, 0.32, 36));
      } else if (r.music?.track) {
        r.music.stop();
      }

      // Animation de marche selon la vitesse réelle observée (figée en voiture)
      const speed = frameDt > 0 ? g.position.distanceTo(r.prevPos) / frameDt : 0;
      r.prevPos.copy(g.position);
      // BRUITS DE PAS spatialisés : un pas toutes les ~1,6 m en course,
      // 1,2 m en marche ; muets accroupi, en véhicule, mort, ou avec l'atout
      // « pied léger ». Audibles à 34 m en course, 16 m en marche.
      if (!veh && !dead && !crouching && !r.bord && !(r.perks & 1) && speed > 1.2 && speed < 11) {
        r.stepAcc = (r.stepAcc ?? 0) + speed * frameDt;
        const run = speed > 4.2;
        if (r.stepAcc > (run ? 1.6 : 1.2)) {
          r.stepAcc = 0;
          const lp = getListenerPos?.();
          if (lp) {
            const dx = g.position.x - lp.x, dz = g.position.z - lp.z, dy = g.position.y - lp.y;
            const d = Math.hypot(dx, dz, dy * 1.5);
            const range = run ? 34 : 16;
            if (d < range && d > 0.6) {
              const yaw = getListenerYaw?.() ?? 0;
              const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
              const pan = (dx * rx + dz * rz) / d, front = (dx * fx + dz * fz) / d;
              const k = 1 - d / range;
              // sur un toit de conteneur : pas métalliques
              audio.stepAt?.(k * k * (run ? 1 : 0.55), pan * 0.85, Math.max(0, -front), g.position.y > 2.2, neigeSous?.(g.position) ?? 0);
            }
          }
        }
      }
      r.speed = speed;
      if (r.crowd) continue; // dessiné par la horde instanciée (world/horde.js) : pas d'animation
      r.animTime += frameDt * (3 + Math.min(speed, 12) * 0.9);
      r.human.group.userData.baseY = g.position.y;
      if (r.human.isAvatar) {
        // avatar réaliste : bras en position de tir si l'arme est sortie,
        // animation allégée au-delà de 40 m, vitesse au format des avatars
        // famille de pose d'après l'arme tenue (avatars.js `poseArmed`)
        const wk = WEAPON_IDS[(r.weaponCode ?? 0) - 1];
        r.human.setArmed(Boolean(r.weapon) && !dead,
          wk === 'pistolet' || wk === 'pistil' ? 'poing' : wk === 'akimbo' || wk === 'dagues' ? 'double'
            : wk === 'lance' ? 'lance'
              : ['epee', 'couteau', 'papillon', 'karambit', 'marteau', 'baton'].includes(wk) ? 'melee' : 'fusil',
          GRIPS[wk] ?? null);
        const lp = getListenerPos?.();
        const d2 = lp ? g.position.distanceToSquared(lp) : 0; g.userData.far = d2 > 1600;
        r.human.gesteArme(r.weapon && !dead ? poserGeste(r, wk, r.weapon, GRIPS[wk] ?? null, frameDt, d2 < 900) : null);
        r.human.animate(r.animTime, veh || dead || r.bord ? 0 : speed * 2.6);
      } else {
        r.human.animate(r.animTime, veh ? 0 : speed);
        poseSculpte(r.human, em);
        if (r.geste && r.weapon && !dead) { const G = r.geste; poserGeste(r, WEAPON_IDS[r.weaponCode - 1], null, null, frameDt, false); if (r.geste) r.human.armR.rotation.x += (G.genre === COUP ? 1.5 : 0.35) * Math.sin(Math.PI * Math.min(1, G.t / (G.genre === COUP ? 0.32 : 1.2))); }
      }
    }
  }

  // HORDE (world/horde.js) : le modèle du zombie est masqué et n'est plus
  // animé, la foule instanciée le dessine à sa place. Le groupe reste
  // (position, accessoires, cibles de tir, ombre de contact).
  function setCrowd(id, on) {
    const r = remotes.get(id);
    if (!r || Boolean(r.crowd) === Boolean(on)) return;
    r.crowd = Boolean(on);
    r.human.group.userData.crowd = r.crowd; // cullAvatars masque le modèle
    if (!r.human.isAvatar) r.human.mesh.visible = !r.crowd && !r.cache;
  }
  function zombies() {
    const out = [];
    for (const [id, r] of remotes) if (r.zombie) out.push({ id, r });
    return out;
  }
  function count() { return remotes.size; }
  function getPos(id) { return remotes.get(id)?.human.group.position ?? null; }
  function getGroup(id) { return remotes.get(id)?.human.group ?? null; } // (killcam)
  function getHuman(id) { return remotes.get(id)?.human ?? null; } // (hook de debug : ragdoll)
  function isZombie(id) { return Boolean(remotes.get(id)?.zombie); }
  // taille d'un joueur distant / bot (x, y, z) — null = normale
  function setSize(id, size) { const r = remotes.get(id); if (r) r.size = size; }
  function perksOf(id) { return remotes.get(id)?.perks ?? 0; }
  // arène : équipe relative posée par arenaMatch (0 = adversaire, 1 = allié)
  function isFoe(id) { const r = remotes.get(id); return Boolean(r) && r.team !== 1 && !((r.deadUntil ?? 0) > performance.now() / 1000); }
  function weaponIdOf(id) { return WEAPON_IDS[(remotes.get(id)?.weaponCode ?? 0) - 1] ?? null; } // arme en main (son des tirs)
  // Joueur distant le plus proche (défi en duel : E près de quelqu'un)
  function nearest(pos, maxD = 4) {
    let best = null;
    for (const [id, r] of remotes) {
      const d = r.human.group.position.distanceTo(pos);
      if (d < maxD && (!best || d < best.d)) best = { id, name: r.name ?? '?', d };
    }
    return best;
  }

  // Positions de tous les joueurs distants (carte M)
  function list() {
    const out = [];
    for (const r of remotes.values()) {
      const p = r.human.group.position;
      out.push({ x: p.x, z: p.z, name: r.name, color: `#${r.baseColor.getHexString()}` });
    }
    return out;
  }

  // joueurs en vol (world/escorte.js) : position affichée de près, prolongée de loin ; vitesse mesurée sur 0,4 s au moins
  function enVol(seul) {
    const out = [], now = performance.now() / 1000;
    for (const [id, r] of remotes) {
      if (seul != null && id !== seul) continue;
      const B = r.buffer, b = B[B.length - 1]; if (b?.veh !== 2) continue;
      let i = B.length - 1; while (i > 0 && b.t - B[i].t < 0.4) i--; const a = B[i], dt = b.t - a.t; if (a.veh !== 2) continue;
      const v = dt > 0.05 ? b.p.map((x, k) => (x - a.p[k]) / dt) : [0, 0, 0], age = Math.min(4, Math.max(0, now - b.t)), g = r.human.group;
      const p = age > 0.6 ? b.p.map((x, k) => x + v[k] * age) : [g.position.x, g.position.y, g.position.z];
      out.push({ id, nom: r.name, p, v, cap: b.vry, tangage: b.vpx, roulis: b.vrz, vjet: b.vjet });
    }
    return out;
  }
  const nom = (id) => remotes.get(id)?.name;
  const avions = () => [...remotes.values()].filter((r) => (r.jet?.visible || r.plane?.visible || r.helico?.visible || r.police?.visible)).map((r) => r.human.group.position); // (radar du Rafale)
  const vehicules = () => { const l = []; for (const [id, r] of remotes) { const b = r.buffer[r.buffer.length - 1]; if (b?.veh > 0 && !(b.eq & 192)) l.push({ id, name: r.name, pos: r.human.group.position, veh: b.veh, vjet: b.vjet }); } return l; }; // (missiles guidés)
  /** les appareils affichés des autres : l'objet, son genre et son étage de dégâts (world/degats.js) */
  const montre = (r) => [r.plane, r.jet, r.helico, r.police].find((o) => o?.visible) ?? null;
  const appareils = () => { const l = []; for (const [id, r] of remotes) { const b = r.buffer.at(-1); if (b?.veh !== 2) continue; const o = montre(r); if (o) l.push({ id, nom: r.name, o, vjet: b.vjet, et: b.et ?? 0, r }); } return l; };
  /** l'appareil que ce joueur vient de quitter en l'air devient une épave : il n'est plus à lui */
  function detacher(id) { const r = remotes.get(id), o = r && montre(r); if (!o) return null; for (const k of ['plane', 'jet', 'helico', 'police']) if (r[k] === o) r[k] = null; r.sansAppareil = performance.now() / 1000 + 1.5; return o; }
  const colorOf = (id) => remotes.get(id)?.baseColor.getHex();

  const ids = () => [...remotes.keys()]; // (mode tournage)
  const keepDown = (id, sec) => { const r = remotes.get(id); if (r) r.deadUntil = performance.now() / 1000 + sec; }; // (mode tournage : le corps reste au sol)
  return { brut: (id) => remotes.get(id) ?? null, poseAppareil, gesteDe: (id) => remotes.get(id)?.geste ?? null, update, count, showChat, getPos, nearest, list, colorOf, setTeam, resetTeams, getGroup, getHuman, weaponIdOf, perksOf, isFoe, setZombie, isZombie, setSize, setCrowd, zombies, fall, ids, keepDown, avions, vehicules, enVol, nom, appareils, detacher, toucherAppareil: (id, hit) => onHitRemote?.(id, hit, false) };
}

const ONE3 = [1, 1, 1];

// Avion fantôme des pilotes distants (veh: 2), teinté à leur couleur
function makeGhostPlane(tint) {
  return buildPlaneModel(tint.clone().multiplyScalar(0.9).getHex());
}

// Cabriolet affiché sous les joueurs distants qui conduisent — le modèle des
// décapotables de la ville (carModels.js), carrosserie à la couleur du joueur.
function makeChatBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 200;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false })
  );
  sprite.scale.set(4, 1.56, 1);
  sprite.position.y = 2.6;
  sprite.userData.canvas = canvas;
  sprite.userData.repereJeu = true; // masqué par le mode tournage
  return sprite;
}

function setBubbleText(sprite, text, name) {
  const canvas = sprite.userData.canvas;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.font = '600 34px "Segoe UI", sans-serif';
  // Découpe en lignes (max ~22 caractères)
  const words = String(text).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > 22) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  const shown = lines.slice(0, 3);
  const lh = 40;
  const boxH = shown.length * lh + 24;
  const boxY = canvas.height - boxH - 8;
  let maxW = 0;
  for (const l of shown) maxW = Math.max(maxW, g.measureText(l).width);
  const boxW = Math.min(canvas.width - 12, maxW + 44);
  const bx = (canvas.width - boxW) / 2;
  g.fillStyle = 'rgba(255, 255, 255, 0.95)';
  g.beginPath();
  g.roundRect(bx, boxY, boxW, boxH, 16);
  g.fill();
  // Pointe de la bulle
  g.beginPath();
  g.moveTo(canvas.width / 2 - 12, boxY + boxH);
  g.lineTo(canvas.width / 2 + 12, boxY + boxH);
  g.lineTo(canvas.width / 2, boxY + boxH + 18);
  g.closePath();
  g.fill();
  g.fillStyle = '#16203a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  shown.forEach((l, i) => g.fillText(l, canvas.width / 2, boxY + 12 + lh / 2 + i * lh));
  // Pseudo de l'émetteur au-dessus de la bulle
  if (name) {
    g.font = '700 26px "Segoe UI", sans-serif';
    g.fillStyle = '#ffd56b';
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 4;
    g.strokeText(name, canvas.width / 2, boxY - 14);
    g.fillText(name, canvas.width / 2, boxY - 14);
  }
  sprite.material.map.needsUpdate = true;
}

function makeNameplate(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  g.font = 'bold 34px "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#000';
  g.shadowBlur = 8;
  g.fillStyle = '#ffffff';
  g.fillText(name, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(1.8, 0.45, 1);
  sprite.position.y = 2.15;
  sprite.userData.repereJeu = true; // masqué par le mode tournage
  return sprite;
}
