import * as THREE from 'three';
import { buildHuman } from './human.js';
import { buildAvatar, avatarsEnabled, avatarFor } from './avatars.js';
import { roadHalf } from './roadfit.js';
import { touchesXZ } from '../player/colShape.js';
import { detail } from '../render/detail.js';

// L'INVASION DES GONES ZOMBIES 🧟 : une nuit sur trois (cycle jour % 3 = 1,
// jamais la même nuit que la Fête des Lumières qui tombe sur % 3 = 2), des
// gones verdâtres sortent des traboules — c'est bien connu, elles mènent
// partout — et marchent sur le joueur. Dégâts au contact arbitrés par le
// serveur (canal « ouch » borné à 25). Compteur de kills de la nuit envoyé
// au classement 'invasion' quand le jour se lève.
// EN VOITURE (10/12/2026) : les zombies ne mordent pas à travers la tôle, et
// une voiture lancée à plus de 3 m/s les fauche (élimination comptée, corps
// projeté dans le sens de la voiture).
// V2 (14/12/2026) — la nuit monte en VAGUES (une toutes les 75 s : plus de
// zombies à la fois, plus rapides) ; COUREURS dès la 2e, GROS BOUCHONS dès la
// 3e. Les zombies sortent des TROTTOIRS des vraies rues (plus jamais dans un
// mur), hors du champ si possible, et CONTOURNENT les façades (pas de
// traversée des murs : sondes contre `ctx.colliders.nearby`, vraies formes
// par `touchesXZ`). RÉSERVE FIXE de corps recyclés (aucune création pendant
// la nuit), avatars Rocketbox en peau de zombie hors palier Bas, tête = ×2.
const DAY_MS = 600000;
const WAVE_MS = 75000;
const POOL = { eleve: 16, moyen: 12, bas: 8 };
const ATTACK_RANGE = 1.2;
const R_BODY = 0.38;
const SHIRTS = [0x4a6b3a, 0x5d5a34, 0x3f5d46, 0x6b5a3a];
const ZNAMES = ['🧟 Gaston', '🧟 Mimi', '🧟 Dédé', '🧟 Jojo', '🧟 Lulu', '🧟 Fanfan', '🧟 Bébert', '🧟 Nono'];
// réglages par type (PV, vitesse, dégâts par morsure, cadence, taille)
const KINDS = {
  marcheur: { hp: 30, speed: 2.5, dmg: 8, every: 1.3, scale: [1, 1, 1] },
  coureur: { hp: 22, speed: 4.6, dmg: 6, every: 0.9, scale: [0.95, 1, 0.95] },
  bouchon: { hp: 160, speed: 1.9, dmg: 16, every: 1.6, scale: [1.45, 1.18, 1.45] },
  // LE GRAND GNAFRON : une fois par nuit, à la 4e vague
  boss: { hp: 1100, speed: 2.1, dmg: 24, every: 1.7, scale: [2.1, 2.1, 2.1] },
};

export function createInvasion(ctx, { notify, setBanner, onAttack, onEnd, onBoss, getDamage, audio, gore }) {
  const zombies = []; // vivants et tombés (ceux qui sont dans la rue)
  ctx.invasionZombies = zombies; // (bancs d'essai)
  let active = false, kills = 0, wave = 0, activeT = 0, spawnCooldown = 0, bouchonSeen = false, bossDone = false;
  let boss = null; // case à part : jamais prise par les spawns ordinaires
  const poolSize = POOL[detail.level] ?? 12;
  const slots = [];
  const bannerKills = () => setBanner(`🧟 Vague ${wave} · ${kills} gone${kills > 1 ? 's' : ''} zombie${kills > 1 ? 's' : ''} dégommé${kills > 1 ? 's' : ''} cette nuit`);

  // montagne (18/12/2026, Polo) : pas de zombies sur les pistes ni sur la
  // route des Alpes, seulement dans le bourg de Chamonix (sol « bourg » de la
  // carte d'occupation, près des chalets) ; ils ressortent quand on y revient
  let townT = 0, inTown = true;
  const enVille = () => {
    if (!ctx.ville) return true;
    if (ctx.ville !== 'chamonix') return false;
    if ((townT -= 1) <= 0) {
      townT = 30;
      const p = ctx.playerPos?.();
      let t = 0;
      if (p) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) t = Math.max(t, ctx.montagne?.landAt?.(p.x + i * 40, p.z + j * 40)?.town ?? 0);
      // un peu d'hystérésis : on ne les fait pas disparaître au bord du bourg
      inTown = p ? (inTown ? t > 0.02 : t > 0.25) && p.y - (ctx.terrainHeight?.(p.x, p.z) ?? p.y) < 40 : false;
    }
    return inTown;
  };
  const isInvasionNight = () =>
    (globalThis.__invasion ?? (Math.floor(Date.now() / DAY_MS) % 3 === 1 && (ctx.env?.night ?? 0) > 0.35)) && enVille();

  // --- Obstacles : murs, voitures garées, mobilier de plus de 1 m ----------------
  const ground = (x, z) => Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
  function blocked(x, z, gy) {
    if (ctx.waterMask?.isWater(x, z)) return true;
    const near = ctx.colliders?.nearby ? ctx.colliders.nearby(x, z, 1) : [];
    for (const b of near) {
      if (b.maxY < gy + 0.9 || b.minY > gy + 1.6) continue; // marche, auvent, tablier au-dessus
      if (b.poly) continue; // (dessus de toit : sert à se poser, jamais un mur)
      if (touchesXZ(b, x, z, R_BODY)) return true;
    }
    return false;
  }

  // --- Carte des distances au joueur (« champ de flux ») ----------------------
  // Grille de 2 m sur ±72 m autour du joueur : les cases bloquées sont gardées
  // en cache (le décor ne bouge pas), un parcours en largeur depuis la case du
  // joueur est refait quand il change de case ou toutes les 0,8 s. Chaque
  // zombie descend la pente : il contourne les îlots par les vraies rues au
  // lieu de buter contre une façade.
  const G = 2, HALF = 36, N = HALF * 2 + 1;
  const solid = new Map();
  const field = new Float32Array(N * N);
  let fx0 = 0, fz0 = 0, fcx = 1e9, fcz = 1e9, fAge = 99;
  const queue = new Int32Array(N * N);
  function solidCell(cx, cz) {
    const k = cx * 65536 + cz;
    let v = solid.get(k);
    if (v === undefined) {
      const x = (cx + 0.5) * G, z = (cz + 0.5) * G;
      v = blocked(x, z, ground(x, z));
      solid.set(k, v);
      if (solid.size > 120000) solid.clear(); // (longue nuit à travers toute la ville)
    }
    return v;
  }
  function buildField(p) {
    const pcx = Math.floor(p.x / G), pcz = Math.floor(p.z / G);
    fAge = 0; fcx = pcx; fcz = pcz;
    fx0 = pcx - HALF; fz0 = pcz - HALF;
    field.fill(Infinity);
    const start = HALF * N + HALF;
    field[start] = 0;
    let qh = 0, qt = 0;
    queue[qt++] = start;
    while (qh < qt) {
      const c = queue[qh++];
      const ci = c % N, cj = (c - ci) / N;
      const d = field[c] + 1;
      for (let k = 0; k < 4; k++) {
        const ni = ci + (k === 0 ? 1 : k === 1 ? -1 : 0), nj = cj + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const n = nj * N + ni;
        if (field[n] <= d) continue;
        if (solidCell(fx0 + ni, fz0 + nj)) continue;
        field[n] = d;
        queue[qt++] = n;
      }
    }
  }
  const fieldAt = (x, z) => {
    const i = Math.floor(x / G) - fx0, j = Math.floor(z / G) - fz0;
    return i < 0 || j < 0 || i >= N || j >= N ? Infinity : field[j * N + i];
  };
  // case voisine la plus proche du joueur (8 directions) → point à viser
  function downhill(x, z, out) {
    const ci = Math.floor(x / G) - fx0, cj = Math.floor(z / G) - fz0;
    if (ci < 1 || cj < 1 || ci >= N - 1 || cj >= N - 1) return false;
    let best = field[cj * N + ci], bi = -1, bj = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const v = field[(cj + dj) * N + ci + di];
      // en diagonale, seulement si les deux cases d'angle sont libres (pas de coin rogné)
      if (di && dj && (field[cj * N + ci + di] === Infinity || field[(cj + dj) * N + ci] === Infinity)) continue;
      if (v < best) { best = v; bi = ci + di; bj = cj + dj; }
    }
    if (bi < 0) return false;
    out[0] = (fx0 + bi + 0.5) * G; out[1] = (fz0 + bj + 0.5) * G;
    return true;
  }

  // --- Trottoirs : points de sortie (une fois, à la première nuit) --------------
  let spots = null;
  const CELL = 40;
  function buildSpots() {
    spots = new Map();
    for (const road of ctx.streetRoads ?? []) {
      if (road.w < 4 || road.t) continue;
      const off = roadHalf(road) + 1.2;
      for (let i = 0; i + 3 < road.p.length; i += 2) {
        const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 4) continue;
        const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
        for (let t = 0.5; t < len; t += 12) {
          for (const s of [-1, 1]) {
            const x = x1 + ((x2 - x1) * t) / len + nx * off * s, z = z1 + ((z2 - z1) * t) / len + nz * off * s;
            const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
            if (!spots.has(k)) spots.set(k, []);
            spots.get(k).push(x, z);
          }
        }
      }
    }
  }
  const _cam = new THREE.Vector3();
  function pickSpot(p) {
    if (!spots) buildSpots();
    const cands = [];
    const cx = Math.floor(p.x / CELL), cz = Math.floor(p.z / CELL);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const a = spots.get(`${cx + i},${cz + j}`);
      if (!a) continue;
      for (let k = 0; k < a.length; k += 2) {
        const d = Math.hypot(a[k] - p.x, a[k + 1] - p.z);
        if (d > 24 && d < 55) cands.push(a[k], a[k + 1]);
      }
    }
    ctx.camera?.getWorldDirection?.(_cam);
    for (let tries = 0; tries < 14 && cands.length; tries++) {
      const k = 2 * Math.floor(Math.random() * (cands.length / 2));
      const x = cands[k], z = cands[k + 1];
      const gy = ground(x, z);
      if (blocked(x, z, gy) || Math.abs(gy - p.y) > 9 || fieldAt(x, z) === Infinity) continue;
      // de préférence HORS DU CHAMP (ils sortent d'une traboule, pas du néant)
      const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz);
      if (tries < 9 && (dx * _cam.x + dz * _cam.z) / l > 0.35) continue;
      return [x, gy, z];
    }
    // sans trottoir proche (ville procédurale, poches) : en cercle, hors des murs
    for (let tries = 0; tries < 10; tries++) {
      const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 16;
      const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const gy = ground(x, z);
      if (!blocked(x, z, gy)) return [x, gy, z];
    }
    return null;
  }

  // --- Réserve de corps -------------------------------------------------------
  function makeSlot(i, name = ZNAMES[i % ZNAMES.length]) {
    const human = buildHuman({ shirt: name.includes('Gnafron') ? 0x6b1f2a : SHIRTS[i % SHIRTS.length], skin: 0x9fb886, hair: 0x2c331f });
    const g = new THREE.Group();
    g.add(human.group);
    g.visible = false;
    ctx.scene.add(g);
    const zb = { i, g, human, kind: 'marcheur', hp: 0, active: false, dead: 0, t: Math.random() * 10, attackIn: 1, side: 1, sideT: 0, stuck: 0, hitFx: 0 };
    zb.onHit = (hit) => {
      if (!zb.active || zb.dead) return;
      const head = hit?.point && hit.point.y > zb.g.position.y + 1.45 * zb.g.scale.y;
      const dmg = (getDamage?.() ?? 10) * (head ? 2 : 1);
      zb.hp -= dmg;
      zb.hitFx = 1;
      const p = ctx.playerPos();
      if (hit?.point && gore) {
        const dx = hit.point.x - p.x, dz = hit.point.z - p.z, l = Math.hypot(dx, dz) || 1;
        gore.burst(hit.point.x, hit.point.y, hit.point.z, dx / l, dz / l, head ? 14 : 8);
      }
      if (zb.hp <= 0) kill(zb, head);
      else audio?.hitmarker?.(head);
    };
    zb.aimPoint = (out) => (zb.active && !zb.dead ? out.copy(zb.g.position).setY(zb.g.position.y + 1.15 * zb.g.scale.y) : null);
    arm(zb);
    // avatar réaliste en peau de zombie (chargé en fond)
    if (avatarsEnabled()) {
      buildAvatar(avatarFor(name)).then((av) => {
        const shot = zb.active;
        if (shot) unshoot(zb);
        g.remove(zb.human.group);
        g.add(av.group);
        av.setZombie?.(true);
        if (zb.kind === 'boss' || name.includes('Gnafron')) av.setRim?.(0xff7a2e, 0.9);
        zb.human = av;
        arm(zb);
        if (shot) shoot(zb);
      }).catch(() => {});
    }
    return zb;
  }
  function arm(zb) {
    for (const m of zb.human.hitMeshes) { m.userData.onHit = zb.onHit; m.userData.aimPoint = null; }
    zb.human.hitMeshes[0].userData.aimPoint = zb.aimPoint; // aide à la visée (player/weapon.js)
  }
  function shoot(zb) { ctx.shootables.push(...zb.human.hitMeshes); }
  function unshoot(zb) {
    for (const m of zb.human.hitMeshes) {
      const k = ctx.shootables.indexOf(m);
      if (k >= 0) ctx.shootables.splice(k, 1);
    }
  }

  // barre de vie du Grand Gnafron
  let barEl = null;
  function bossBar(on) {
    if (on && !barEl) {
      barEl = document.createElement('div');
      barEl.id = 'inv-boss';
      barEl.innerHTML = '<b>👑 LE GRAND GNAFRON</b><div><i></i></div>';
      document.body.appendChild(barEl);
    }
    if (barEl) barEl.style.display = on ? '' : 'none';
  }
  function bossFill(k) { if (barEl) barEl.querySelector('i').style.width = `${Math.max(0, k) * 100}%`; }

  function kindFor() {
    const r = Math.random();
    const bouchons = zombies.filter((z) => z.active && !z.dead && z.kind === 'bouchon').length;
    if (wave >= 3 && bouchons < 1 + Math.floor((wave - 3) / 2) && r < 0.13) return 'bouchon';
    if (wave >= 2 && r < 0.13 + Math.min(0.4, 0.1 * wave)) return 'coureur';
    return 'marcheur';
  }
  function spawn(zb = slots.find((s) => !s.active), kind = null) {
    if (!zb) return false;
    const at = pickSpot(ctx.playerPos());
    if (!at) return false;
    const K = KINDS[zb.kind = kind ?? kindFor()];
    zb.hp = K.hp + (zb.kind === 'marcheur' ? 6 * (wave - 1) : zb.kind === 'bouchon' ? 25 * (wave - 3) : 0);
    zb.speed = K.speed * Math.min(1.35, 1 + 0.05 * (wave - 1)) * (0.9 + Math.random() * 0.2);
    zb.g.position.set(at[0], at[1], at[2]);
    zb.g.rotation.set(0, 0, 0);
    zb.g.scale.set(...K.scale);
    zb.g.visible = true;
    zb.active = true;
    zb.dead = 0; zb.fly = null; zb.stuck = 0; zb.attackIn = 1; zb.hitFx = 0; zb.bestD = 1e9; zb.progT = 0;
    zb.human.clearTint?.();
    shoot(zb);
    zombies.push(zb);
    if (zb.kind === 'bouchon') {
      audio?.zombieGroan?.(0.8, 0, 2);
      if (!bouchonSeen) { bouchonSeen = true; notify?.('🍷 Un GROS BOUCHON sort de sa traboule — vise la tête !'); }
    }
    if (zb.kind === 'boss') {
      zb.hp = K.hp + 150 * Math.max(0, wave - 4);
      zb.maxHp = zb.hp;
      zb.human.setRim?.(0xff7a2e, 0.9);
      audio?.zombieGroan?.(1.4, 0, 4);
      audio?.thud?.(1);
      notify?.('👑 LE GRAND GNAFRON sort de sa cave, une bouteille dans chaque main — c’est lui ou toi, gone !');
      bossBar(true);
    }
    return true;
  }
  function despawn(zb) {
    if (!zb.active) return;
    if (zb === boss) { bossBar(false); if (!zb.dead) bossDone = false; } // largué vivant : il ressortira
    zb.active = false;
    zb.g.visible = false;
    unshoot(zb);
    const k = zombies.indexOf(zb);
    if (k >= 0) zombies.splice(k, 1);
  }
  function kill(zb, head) {
    zb.dead = 0.001;
    kills++;
    audio?.hitmarker?.(head);
    if (zb.kind === 'bouchon') audio?.thud?.(1);
    if (zb.kind === 'boss') {
      bossDone = true;
      bossBar(false);
      audio?.thud?.(1);
      audio?.reward?.();
      notify?.('🏆 Le Grand Gnafron est au tapis ! Il lâche son bazooka — la nuit est à toi.');
      onBoss?.();
    }
    if (gore) gore.pool(zb.g.position.x, zb.g.position.y, zb.g.position.z);
    bannerKills();
  }

  // --- Déplacement : droit sur le joueur, en longeant ce qui barre la route ---
  const _tgt = [0, 0];
  function step(zb, p, dt) {
    const x = zb.g.position.x, z = zb.g.position.z;
    let dx = p.x - x, dz = p.z - z;
    // loin du joueur (ou mur entre eux) : on suit le champ de flux
    const fv = fieldAt(x, z);
    if (fv > 3 && downhill(x, z, _tgt)) { dx = _tgt[0] - x; dz = _tgt[1] - z; }
    const dist = Math.hypot(dx, dz) || 1;
    dx /= dist; dz /= dist;
    const s = zb.speed * dt;
    const gy = zb.g.position.y;
    const tryDir = (ax, az) => {
      const nx = x + ax * s, nz = z + az * s;
      // sonde un peu plus loin que le pas : il tourne AVANT le mur
      if (blocked(x + ax * 0.9, z + az * 0.9, gy) || blocked(nx, nz, gy)) return false;
      zb.g.position.x = nx; zb.g.position.z = nz;
      return true;
    };
    // tout droit si c'est libre ; sinon on garde son côté un moment (il longe
    // la façade au lieu d'hésiter à chaque pas)
    if (zb.sideT <= 0 && tryDir(dx, dz)) { zb.stuck = 0; return Math.atan2(-dx, -dz); }
    zb.sideT -= dt;
    for (const a of [0.5, 1, 1.5, 2.1]) {
      const ang = a * zb.side;
      const c = Math.cos(ang), sn = Math.sin(ang);
      const ax = dx * c - dz * sn, az = dx * sn + dz * c;
      if (tryDir(ax, az)) {
        if (zb.sideT <= 0) zb.sideT = 1.2;
        zb.stuck = 0;
        return Math.atan2(-ax, -az);
      }
    }
    // coincé : il change de côté
    zb.side = -zb.side;
    zb.sideT = 1.2;
    zb.stuck += dt;
    return null;
  }

  // avatars : la pose de zombie (bras tendus, dos voûté) vit dans animateArmed ;
  // leur vitesse s'exprime en m/s × 2,6 (clips marche / course d'avatars.js)
  function anim(zb, speed) {
    if (zb.human.isAvatar) zb.human.animateArmed(zb.t, speed * 2.6);
    else zb.human.animate(zb.t, speed);
  }
  const groanAt = { t: 0 };
  ctx.updatables.push((dt) => {
    const want = isInvasionNight();
    if (want && !active) {
      active = true;
      kills = 0; wave = 1; activeT = 0; bouchonSeen = false; bossDone = false;
      if (!slots.length) for (let i = 0; i < poolSize; i++) slots.push(makeSlot(i));
      boss ??= makeSlot(poolSize, '🧟 Gnafron');
      notify(ctx.ville ? '🧟 INVASION ! Des zombies envahissent les rues de Chamonix — défends le bourg !' : '🧟 INVASION ! Les gones zombies sortent des traboules — défends la Presqu’île, gone !');
      bannerKills();
    } else if (!want && active) {
      active = false;
      while (zombies.length) despawn(zombies[0]);
      setBanner(null);
      if (kills > 0) {
        notify(`🌅 Le jour se lève : ${kills} zombie${kills > 1 ? 's' : ''} au tapis, vague ${wave} tenue. Chapeau bas.`);
        onEnd?.(kills);
      }
    }
    if (!active) return;
    // Les gones zombies sortent des traboules de LYON : pas question qu'ils
    // apparaissent autour du joueur pendant sa visite en haute fidélité.
    if (ctx.inHiFi) { while (zombies.length) despawn(zombies[0]); return; }

    // VAGUES : la nuit se corse toutes les 75 s
    activeT += dt;
    if (globalThis.__invasionT != null) { activeT = globalThis.__invasionT; globalThis.__invasionT = null; } // (banc : sauter à une vague)
    const w = 1 + Math.floor((activeT * 1000) / WAVE_MS);
    if (w !== wave) {
      wave = w;
      notify(`🧟 Vague ${wave} : ${wave === 2 ? 'les coureurs arrivent' : wave === 3 ? 'les gros bouchons sortent' : 'ils sont de plus en plus nombreux'} !`);
      audio?.zombieGroan?.(1, 0, wave % 5);
      bannerKills();
    }
    const pp = ctx.playerPos();
    fAge += dt;
    if (fAge > 0.8 || Math.floor(pp.x / G) !== fcx || Math.floor(pp.z / G) !== fcz) buildField(pp);
    const maxAlive = Math.min(poolSize, 5 + 2 * wave);
    spawnCooldown -= dt;
    const alive = zombies.filter((z) => !z.dead).length;
    if (alive < maxAlive && spawnCooldown <= 0) {
      spawnCooldown = Math.max(0.5, 1.6 - 0.15 * wave);
      spawn();
    }
    if (wave >= 4 && !bossDone && boss && !boss.active) { if (spawn(boss, 'boss')) bossDone = true; }
    if (boss?.active && !boss.dead) bossFill(boss.hp / boss.maxHp);

    const p = ctx.playerPos();
    const car = ctx.drivenCar?.();
    const carSpd = car ? Math.hypot(car.vx, car.vz) : 0;
    groanAt.t -= dt;
    for (let i = zombies.length - 1; i >= 0; i--) {
      const zb = zombies[i];
      if (zb.hitFx > 0) { zb.hitFx = Math.max(0, zb.hitFx - dt * 7); zb.human.setHitFx?.(zb.hitFx); }
      if (zb.dead) {
        zb.dead += dt;
        if (zb.fly) {
          // fauché : projeté, tournoie, retombe
          const f = zb.fly;
          f.vy -= 17 * dt;
          zb.g.position.x += f.vx * dt; zb.g.position.z += f.vz * dt;
          const gy = ground(zb.g.position.x, zb.g.position.z);
          zb.g.position.y = Math.max(gy, zb.g.position.y + f.vy * dt);
          if (zb.g.position.y <= gy) { f.vx *= 0.85; f.vz *= 0.85; f.vy = Math.max(0, -f.vy * 0.25); }
          zb.g.rotation.x = Math.min(Math.PI / 2, zb.g.rotation.x + dt * 9);
          zb.g.rotation.z += f.spin * dt;
          f.spin *= 0.94;
        } else {
          // il s'effondre à la renverse, puis la traboule le reprend
          zb.g.rotation.x = Math.min(Math.PI / 2, zb.dead * 4);
        }
        if (zb.dead > 2.4) despawn(zb);
        continue;
      }
      if (car && carSpd > 3) {
        // dans le repère de la voiture : avant (−sin, −cos), droite (cos, −sin)
        const rx = zb.g.position.x - car.x, rz = zb.g.position.z - car.z;
        const lon = -rx * Math.sin(car.heading) - rz * Math.cos(car.heading);
        const lat = rx * Math.cos(car.heading) - rz * Math.sin(car.heading);
        const wide = zb.kind === 'boss' ? 0.8 : zb.kind === 'bouchon' ? 0.45 : 0.3;
        const touch = Math.abs(lon) < car.hl + 0.35 + (zb.kind === 'boss' ? 0.6 : 0) && Math.abs(lat) < car.hw + wide && Math.abs(zb.g.position.y - car.y) < 1.5;
        if (touch && zb.kind === 'boss') {
          // le Gnafron encaisse le pare-chocs : gros dégâts, pas de vol plané
          const now = performance.now();
          if (now - (zb.ramAt ?? 0) > 900) {
            zb.ramAt = now;
            zb.hp -= carSpd * 14;
            zb.hitFx = 1;
            audio?.thud?.(1);
            const l = Math.hypot(rx, rz) || 1;
            ctx.bumpVehicle?.(-rx / l, -rz / l, 0.4, 4); // repoussée loin du géant
            if (zb.hp <= 0) kill(zb, false);
          }
        } else if (touch) {
          zb.dead = 0.001;
          const k = Math.min(1.4, carSpd / 12) * (zb.kind === 'bouchon' ? 0.5 : 1);
          const side = Math.sign(lat || 1);
          zb.fly = {
            vx: car.vx * 0.9 * k + Math.cos(car.heading) * side * 2.5,
            vz: car.vz * 0.9 * k - Math.sin(car.heading) * side * 2.5,
            vy: 3 + carSpd * 0.22 * k, spin: side * (4 + carSpd * 0.3),
          };
          kills++;
          audio?.hitmarker?.();
          audio?.thud?.(Math.min(1, carSpd / 20));
          navigator.vibrate?.(30);
          bannerKills();
          continue;
        }
      }
      const dx = p.x - zb.g.position.x, dz = p.z - zb.g.position.z;
      const dist = Math.hypot(dx, dz);
      // largué, ou coincé loin du joueur : recyclé ailleurs
      // sans progrès depuis 8 s (palier, cour fermée, hors de la carte des
      // distances) : la traboule le reprend et il ressort ailleurs
      if (dist < zb.bestD - 1) { zb.bestD = dist; zb.progT = 0; } else zb.progT += dt;
      if (dist > 90 || (zb.stuck > 4 && dist > 20) || (zb.progT > 8 && dist > 12)) { despawn(zb); continue; }
      if (dist < 14 && groanAt.t <= 0) { groanAt.t = 2.5 + Math.random() * 3; audio?.zombieGroan?.(0.5, 0, zb.i % 5); }
      const K = KINDS[zb.kind];
      if (dist > ATTACK_RANGE * zb.g.scale.x) {
        const yaw = step(zb, p, dt);
        // les humains et avatars regardent vers −z
        zb.g.rotation.y = yaw ?? Math.atan2(-dx, -dz);
        zb.g.position.y = ground(zb.g.position.x, zb.g.position.z);
        zb.t += dt * 6;
        anim(zb, zb.speed);
      } else if (!car && Math.abs(p.y - zb.g.position.y) <= 1.2) {
        // Morsure seulement à portée de bras EN 3D : un joueur en jetpack,
        // en parachute ou sur un toit au-dessus du zombie est hors d'atteinte.
        zb.g.rotation.y = Math.atan2(-dx, -dz);
        zb.attackIn -= dt;
        if (zb.attackIn <= 0) {
          zb.attackIn = K.every;
          zb.human.zombieSwipe?.();
          onAttack?.(K.dmg); // dégâts bornés côté serveur (comme la Garde Royale)
        }
        anim(zb, 0);
      } else {
        // Le gone piétine sous sa proie inaccessible, bras tendus
        zb.attackIn = Math.max(zb.attackIn, 0.4);
        zb.t += dt * 6;
        anim(zb, zb.speed * 0.4);
      }
    }
  });
}
