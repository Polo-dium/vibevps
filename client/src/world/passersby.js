import * as THREE from 'three';
import { tr } from '../i18n.js';
import { roadHalf } from './roadfit.js';
import { buildHuman } from './human.js';
import { detail } from '../render/detail.js';
import { makeRand } from './layout.js';
import { rainAmount } from './weather.js';
import { CROWD, CROWD_PLUS, preloadAvatars, buildAvatar, avatarsEnabled } from './avatars.js';

// PASSANTS (ville OSM) : une petite troupe RECYCLÉE autour du joueur, qui
// marche sur les trottoirs des vraies rues. Quand un passant s'éloigne trop
// (ou arrive au bout de sa rue sans suite), il réapparaît plus loin, sur un
// trottoir proche mais pas sous les yeux du joueur. La ville semble habitée
// partout pour le prix de quelques humains (5 meshes chacun).
//
// VIE DES RUES (21/12/2026, Polo : « qu'ils soient moins statiques, qu'il y
// en ait qui discutent entre eux ») : la troupe n'est plus faite que de
// marcheurs. Par rang dans la troupe :
//  - des GROUPES de 2 ou 3 arrêtés au bord du trottoir, en rond : l'un parle,
//    les autres écoutent, hochent la tête, rient ; la parole tourne ;
//  - des SOLITAIRES arrêtés : au téléphone, sur un SMS (téléphone en main),
//    qui regardent autour, attendent, photographient un monument ; ils
//    saluent quand on passe tout près ;
//  - des DUOS qui marchent côte à côte ;
//  - les marcheurs, dont un tiers flâne (démarche et allure à part) ; tous
//    s'écartent des gens arrêtés.
// Une « scène » (groupe ou solitaire) se recycle comme un marcheur : trop
// loin, ou au bout de 45 à 100 s quand on ne la regarde pas. Touché, tout le
// groupe s'enfuit. Clips : avatars.js (`group.userData.clip`), chargés à la
// demande ; les humains sculptés (palier Bas) restent simplement debout.
//
// Trottoirs : les rues OSM décalées de part et d'autre (demi-largeur +
// 1,2 m), découpées en tronçons rangés dans une grille de 40 m.

const CELL = 40;
const NEAR = 30, FAR = 85, DROP = 110; // apparition entre NEAR et FAR, recyclage au-delà de DROP

// Petites phrases des passants (bulle au-dessus de la tête quand on les
// croise) : une bulle à la fois, toutes les ~9 s au plus.
const BARKS = {
  jour: ['Fait beau, on se fait une terrasse ?', 'Y a pas un bouchon dans le coin ?', 'Ça caille ce matin, gone !',
    'T’as vu la ficelle ? Encore en retard…', 'Je file aux Halles, y a des quenelles !', 'Gnafron est déjà au comptoir, tu crois ?',
    'Salut gone !', 'Le Rhône est haut, hein ?', 'On monte à Fourvière ce soir ?', 'Allez l’OL !',
    'Faut que je passe chez le Mère Brazier…', 'Encore des travaux, quelle gabegie !', 'Bonjour la compagnie !'],
  nuit: ['Ça brille, la basilique, la nuit…', 'Un dernier pot de Beaujolais ?', 'Tu rentres comment, toi ?',
    'Bonne nuit gone !', 'Y a du monde au concert, là-haut !'],
  pluie: ['Quel temps de chien !', 'Ça mouille, ça mouille…', 'Encore oublié mon pépin !', 'Vivement la Fête des Lumières.'],
  fuite: ['Au secours !', 'Mais t’es fada ?!', 'Police !!'],
};

export function createPassersby(ctx, data) {
  const count = detail.level === 'eleve' ? 26 : detail.level === 'moyen' ? 14 : 6;
  const rand = makeRand(6070);

  // --- Tronçons de trottoir -------------------------------------------------
  const segs = [];
  const grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  const blocked = (x, z) => {
    if (ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z)) return true;
    for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1) : []) {
      // tout obstacle de plus de 35 cm (bassins de fontaine, bancs, bornes)
      if (x > b.minX - 0.4 && x < b.maxX + 0.4 && z > b.minZ - 0.4 && z < b.maxZ + 0.4 &&
        b.maxY - b.minY > 0.35 && b.maxY > (ctx.terrainHeight?.(x, z) ?? 0) + 0.35) return true;
    }
    return false;
  };
  // Calculés à la PREMIÈRE frame : les places et leurs fontaines sont bâties
  // après les passants, il faut leurs obstacles pour tracer les trottoirs
  function buildSegs() {
    for (const road of data.roads ?? []) {
      if (road.w < 4 || road.m) continue; // pas de piétons sur les voies rapides
      const off = roadHalf(road) + 1.2;
      for (let i = 0; i + 3 < road.p.length; i += 2) {
        const x1 = road.p[i], z1 = road.p[i + 1], x2 = road.p[i + 2], z2 = road.p[i + 3];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len < 6) continue;
        const nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
        // chaussées séparées : pas de trottoir côté terre-plein (roadfit.js)
        const dv = road.dv?.[i >> 1] ?? 0;
        for (const side of [-1, 1]) {
          if (dv && Math.sign(dv) === side) continue;
          const a = [x1 + nx * off * side, z1 + nz * off * side];
          const b = [x2 + nx * off * side, z2 + nz * off * side];
          // tronçon praticable de bout en bout (sondes tous les 4 m)
          let ok = true;
          for (let t = 0; t <= 1; t += 4 / len) {
            if (blocked(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) { ok = false; break; }
          }
          if (!ok) continue;
          const seg = { a, b, len, n: [nx * side, nz * side] }; // n : vers les façades
          const idx = segs.push(seg) - 1;
          const cx = Math.floor((a[0] + b[0]) / 2 / CELL), cz = Math.floor((a[1] + b[1]) / 2 / CELL);
          const k = key(cx, cz);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(idx);
        }
      }
    }
  }
  if (!data.roads?.length) return null;

  // --- La troupe ----------------------------------------------------------
  const SHIRTS = [0x2f6fb5, 0xc8423a, 0x6a9a4c, 0xe8e3d8, 0x2b2b30, 0xd9a441, 0x7b4a8e, 0x3c8d8a, 0xb5653d, 0x8c8f96];
  const PANTS = [0x2b2f3a, 0x39404e, 0x50463c, 0x1c1c22, 0x5a6270, 0x6e5a44];
  const SKINS = [0xe8c39e, 0x8d5a3b, 0xf0cfb0, 0xc68e63, 0x5c3a26];
  const HAIRS = [0x3a2c1e, 0x111111, 0x8a5a2b, 0xd9c08a, 0x6b6b6b];
  const people = [];
  for (let i = 0; i < count; i++) {
    const h = buildHuman({
      shirt: SHIRTS[Math.floor(rand() * SHIRTS.length)],
      pants: PANTS[Math.floor(rand() * PANTS.length)],
      skin: SKINS[Math.floor(rand() * SKINS.length)],
      hair: HAIRS[Math.floor(rand() * HAIRS.length)],
    });
    h.group.visible = false;
    ctx.scene.add(h.group);
    const p = { h, seg: null, t: 0, dir: 1, speed: 1.2, phase: rand() * 10, flee: 0, lat: 0, k: 0.95 + rand() * 0.1 };
    h.group.scale.setScalar(p.k);
    arm(p);
    people.push(p);
  }
  // --- Rôles (par rang) -----------------------------------------------------
  const scenes = [];
  const scene = (kind, idx, clip) => {
    const sc = { kind, clip, members: idx.map((i) => people[i]), seg: null, x: 0, z: 0, life: 0, turn: 0, speaker: 0, laugh: 0, wave: 0, waved: false };
    for (const m of sc.members) m.scene = sc;
    scenes.push(sc);
  };
  const duo = (a, b) => { people[b].buddy = people[a]; people[a].lead = true; };
  if (count >= 26) {
    scene('groupe', [0, 1, 2]); scene('groupe', [3, 4]); scene('groupe', [5, 6]);
    scene('solo', [7], 'phone'); scene('solo', [8], 'sms'); scene('solo', [9], 'photo'); scene('solo', [10], 'wait');
    duo(11, 12); duo(13, 14);
  } else if (count >= 14) {
    scene('groupe', [0, 1, 2]); scene('groupe', [3, 4]);
    scene('solo', [5], 'phone'); scene('solo', [6], 'sms');
    duo(7, 8);
  } else scene('groupe', [0, 1]);
  // Touché : il s'enfuit en courant, puis disparaît au coin de la rue
  function arm(p) {
    for (const m of p.h.hitMeshes) {
      m.userData.onHit = () => {
        // tout le groupe détale
        for (const q of p.scene ? p.scene.members : [p]) { q.flee = 6; q.speed = 4.2; }
        say(p, pickBark('fuite'));
      };
      ctx.shootables.push(m);
    }
  }
  // Avatars réalistes (avatars.js) : chargés en fond, chaque passant sculpté
  // est remplacé par l'un d'eux à sa prochaine réapparition (hors champ)
  let avatarNames = [];
  if (avatarsEnabled()) {
    // Élevé : 18 personnages (anciens et nouveaux mêlés) ; Moyen : 8 légers
    const F = CROWD.f, M = CROWD.m, f = CROWD_PLUS.f, m = CROWD_PLUS.m;
    const pool = detail.level === 'eleve'
      ? [F[0], M[0], f[0], m[0], F[1], M[1], f[1], m[1], F[2], M[2], f[2], m[2], F[3], M[3], f[3], m[3], f[4], m[4]]
      : [F[0], M[0], F[1], M[1], f[4], m[4], F[2], M[2]];
    const n = pool.length;
    // un premier lot vite, le reste ensuite
    setTimeout(async () => {
      for (let i = 0; i < n; i += 2) avatarNames = avatarNames.concat(await preloadAvatars(pool.slice(i, i + 2)));
    }, 4000);
  }
  let swapK = 0;
  function upgrade(p) {
    if (p.h.isAvatar || p.pending || !avatarNames.length) return;
    p.pending = true;
    // jamais deux fois le même personnage dans un groupe ou un duo
    const mates = p.scene ? p.scene.members : p.buddy ? [p.buddy] : p.lead ? people.filter((q) => q.buddy === p) : [];
    let name = null;
    for (let k = 0; k < avatarNames.length; k++) {
      name = avatarNames[swapK++ % avatarNames.length];
      if (!mates.some((q) => q !== p && q.model === name)) break;
    }
    p.model = name;
    buildAvatar(name).then((a) => {
      p.pending = false;
      const old = p.h;
      for (const m of old.hitMeshes) {
        const i = ctx.shootables.indexOf(m);
        if (i >= 0) ctx.shootables.splice(i, 1);
      }
      ctx.scene.remove(old.group);
      a.group.visible = old.group.visible;
      a.group.position.copy(old.group.position);
      a.group.rotation.y = old.group.rotation.y;
      a.group.scale.setScalar(p.k);
      a.group.userData.clip = old.group.userData.clip;
      ctx.scene.add(a.group);
      p.h = a;
      if (p.prop) a.setProp?.('phone');
      arm(p);
    }, () => { p.pending = false; });
  }

  // Bulle de parole partagée (une texture canvas redessinée à chaque phrase)
  const bc = document.createElement('canvas');
  bc.width = 512; bc.height = 96;
  const btex = new THREE.CanvasTexture(bc);
  btex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: btex, transparent: true, depthWrite: false, fog: false }));
  bubble.center.set(0.5, 0);
  bubble.visible = false;
  bubble.userData.noShadow = true;
  bubble.userData.repereJeu = true; // masquée par le mode tournage
  ctx.scene.add(bubble);
  let barkT = 4, barkOwner = null, barkLeft = 0;
  function say(p, text) {
    text = tr(text); // version anglaise (i18n.js)
    const g = bc.getContext('2d');
    g.clearRect(0, 0, 512, 96);
    g.font = '600 30px system-ui, sans-serif';
    const w = Math.min(500, g.measureText(text).width + 36);
    const x0 = (512 - w) / 2;
    g.fillStyle = 'rgba(255, 255, 255, 0.94)';
    g.beginPath();
    g.roundRect(x0, 4, w, 62, 22);
    g.moveTo(246, 64); g.lineTo(256, 88); g.lineTo(268, 64);
    g.fill();
    g.fillStyle = '#18202a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 36, 480);
    btex.needsUpdate = true;
    bubble.scale.set(4.2, 4.2 * 96 / 512, 1);
    bubble.visible = true;
    barkOwner = p;
    barkLeft = 3.6;
  }
  const pickBark = (kind) => BARKS[kind][Math.floor(Math.random() * BARKS[kind].length)];

  const look = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  function nearbySegs(px, pz, rMin, rMax) {
    const out = [];
    const r = Math.ceil(rMax / CELL);
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL);
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        for (const idx of grid.get(key(cx + i, cz + j)) ?? []) {
          const s = segs[idx];
          const mx = (s.a[0] + s.b[0]) / 2, mz = (s.a[1] + s.b[1]) / 2;
          const d = Math.hypot(mx - px, mz - pz);
          if (d >= rMin && d <= rMax) out.push(s);
        }
      }
    }
    return out;
  }
  // Réapparition : un tronçon à bonne distance, de préférence hors du champ
  // de vision (derrière le joueur ou de côté)
  function respawn(p, player, camDir, first) {
    p.yPrev = undefined;
    upgrade(p);
    const cand = nearbySegs(player.x, player.z, first ? 8 : NEAR, FAR);
    if (!cand.length) { p.seg = null; p.h.group.visible = false; return; }
    let pick = null;
    for (let k = 0; k < 6; k++) {
      const s = cand[Math.floor(Math.random() * cand.length)];
      const mx = (s.a[0] + s.b[0]) / 2 - player.x, mz = (s.a[1] + s.b[1]) / 2 - player.z;
      const dist = Math.hypot(mx, mz);
      const facing = (mx * camDir.x + mz * camDir.z) / (dist || 1);
      pick = s;
      // Hors du champ, ou assez loin devant pour que l'apparition se fonde
      // dans la distance : on croise ainsi des passants qui VIENNENT vers soi
      if (first || facing < 0.3 || dist > 60) break;
    }
    p.seg = pick;
    p.t = Math.random();
    p.dir = Math.random() < 0.5 ? 1 : -1;
    // un tiers flâne ; un duo marche tranquillement
    p.stroll = !p.lead && Math.random() < 0.35;
    p.speed = p.stroll ? 0.78 + Math.random() * 0.2 : p.lead ? 1.0 + Math.random() * 0.2 : 1.15 + Math.random() * 0.5;
    p.h.group.userData.clip = p.stroll ? 'stroll' : null;
    p.lat = 0;
    p.flee = 0;
    p.h.clearTint?.();
    p.h.group.visible = true;
  }

  // --- Scènes : groupes qui discutent, solitaires occupés -------------------
  function placeScene(sc, player, camDir, first) {
    for (const m of sc.members) { m.h.group.visible = false; m.fled = false; m.flee = 0; m.seg = null; upgrade(m); }
    sc.seg = null;
    const cand = nearbySegs(player.x, player.z, first ? 10 : NEAR, FAR - 10);
    for (let k = 0; k < 10 && cand.length; k++) {
      const s = cand[Math.floor(Math.random() * cand.length)];
      if (s.len < 8) continue;
      const t = 0.25 + Math.random() * 0.5;
      let x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t;
      const dx = x - player.x, dz = z - player.z, dist = Math.hypot(dx, dz);
      if (!first && (dx * camDir.x + dz * camDir.z) / (dist || 1) > 0.3 && dist < 60) continue; // pas sous les yeux
      // contre les façades si la place y est, sinon sur la ligne du trottoir
      if (!blocked(x + s.n[0] * 1.5, z + s.n[1] * 1.5) && !blocked(x + s.n[0] * 0.9, z + s.n[1] * 0.9)) { x += s.n[0] * 0.9; z += s.n[1] * 0.9; }
      if (blocked(x, z) || scenes.some((o) => o !== sc && o.seg && Math.hypot(o.x - x, o.z - z) < 14)) continue;
      sc.seg = s; sc.t = t; sc.x = x; sc.z = z;
      break;
    }
    if (!sc.seg) { sc.life = 2; return; }
    sc.life = 45 + Math.random() * 55;
    sc.turn = 0; sc.laugh = 0; sc.wave = 0; sc.waved = false;
    const n = sc.members.length, a0 = Math.random() * Math.PI * 2, r = n === 1 ? 0 : n === 2 ? 0.5 : 0.64;
    const y = Math.max(0, ctx.terrainHeight?.(sc.x, sc.z) ?? 0);
    sc.members.forEach((m, i) => {
      const g = m.h.group, a = a0 + (i / n) * Math.PI * 2;
      g.position.set(sc.x + Math.cos(a) * r, y, sc.z + Math.sin(a) * r);
      g.userData.baseY = y;
      // en rond, tournés vers le centre (regard -z au repos)
      if (n > 1) g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      g.visible = true;
      m.h.clearTint?.();
      m.speed = 1.2;
    });
    if (sc.kind === 'solo') {
      const m = sc.members[0], g = m.h.group;
      // dos au mur, face à la rue ; le photographe vise le lieu le plus proche
      let lx = -sc.seg.n[0], lz = -sc.seg.n[1];
      sc.now = sc.clip;
      if (sc.clip === 'photo') {
        let best = null, bd = 260;
        for (const q of ctx.pois ?? []) { const d = Math.hypot(q.x - sc.x, q.z - sc.z); if (d > 25 && d < bd) { bd = d; best = q; } }
        if (best) { lx = best.x - sc.x; lz = best.z - sc.z; } else sc.now = 'look';
      } else if (sc.clip === 'wait' && Math.random() < 0.5) sc.now = 'look';
      g.rotation.y = Math.atan2(-lx, -lz) + (Math.random() - 0.5) * 0.5;
      sc.yaw = g.rotation.y;
      m.prop = sc.clip === 'phone' || sc.clip === 'sms';
      m.h.setProp?.(m.prop ? 'phone' : null);
      g.userData.clip = sc.now;
    }
  }
  function updateScenes(dt, player, camDir, first) {
    for (const sc of scenes) {
      const dx = sc.x - player.x, dz = sc.z - player.z, dist = Math.hypot(dx, dz);
      sc.life -= dt;
      const unseen = (dx * camDir.x + dz * camDir.z) / (dist || 1) < 0.2 || dist > 70;
      if (first || !sc.seg || dist > DROP || (sc.life <= 0 && unseen)) {
        if (sc.members.some((m) => m.fled)) continue; // on attend la fin de la fuite
        placeScene(sc, player, camDir, first);
        continue;
      }
      // touché : chacun file le long du trottoir (repris par la boucle des marcheurs)
      for (const m of sc.members) {
        if (m.flee > 0 && !m.fled) {
          m.fled = true; m.seg = sc.seg; m.t = sc.t; m.dir = Math.random() < 0.5 ? 1 : -1; m.lat = 0;
          m.h.group.userData.clip = null; m.h.setProp?.(null); m.h.talk?.(false);
        }
      }
      const far = Math.abs(dx) + Math.abs(dz) > 40;
      if (sc.kind === 'groupe') {
        // la parole tourne ; de temps en temps tout le monde rit
        if (sc.laugh > 0) sc.laugh -= dt;
        if ((sc.turn -= dt) <= 0) {
          sc.turn = 3 + Math.random() * 3.5;
          sc.speaker = (sc.speaker + 1 + Math.floor(Math.random() * (sc.members.length - 1))) % sc.members.length;
          sc.alt = Math.random() < 0.5;
          if (Math.random() < 0.22) sc.laugh = 2.6;
        }
        sc.members.forEach((m, i) => {
          if (m.fled) return;
          const g = m.h.group, sp = i === sc.speaker;
          g.userData.clip = sc.laugh > 0 ? 'laugh' : sp ? (sc.alt ? 'talk2' : null) : (i + (sc.alt ? 1 : 0)) % 2 ? 'listen' : 'listen2';
          m.h.talk?.(sp && sc.laugh <= 0);
        });
      } else {
        const m = sc.members[0], g = m.h.group;
        if (!m.fled) {
          // salut au joueur qui passe tout près (une fois par scène)
          if (sc.wave > 0) {
            sc.wave -= dt;
            if (sc.wave <= 0) { g.userData.clip = sc.now; g.rotation.y = sc.yaw; }
          } else if (!sc.waved && dist < 4.2 && (sc.now === 'look' || sc.now === 'wait')) {
            sc.waved = true; sc.wave = 2.6;
            g.userData.clip = 'wave';
            g.rotation.y = Math.atan2(dx, dz);
          }
        }
      }
      for (const m of sc.members) {
        if (m.fled) continue;
        const g = m.h.group;
        if (!m.h.isAvatar && avatarNames.length && Math.abs(dx) + Math.abs(dz) > 45) upgrade(m);
        g.userData.far = far;
        m.phase += dt;
        m.h.animate(m.phase, 0);
      }
    }
  }

  let started = false;
  ctx.updatables.push((dt) => {
    const player = ctx.playerPos?.();
    if (!player) return;
    if (!segs.length) { if (started) return; buildSegs(); }
    const cam = ctx.camera;
    fwd.set(0, 0, -1);
    if (cam) cam.getWorldDirection(fwd);
    if (segs.length) updateScenes(dt, player, fwd, !started);
    for (const p of people) {
      // membre d'une scène : géré par elle, sauf s'il s'enfuit
      if (p.scene && !p.fled) continue;
      // duo : le second marche à côté du premier
      if (p.buddy) {
        const L = p.buddy, g = p.h.group;
        if (!L.seg || !L.h.group.visible) { g.visible = false; continue; }
        const lg = L.h.group, n = L.seg.n;
        if (!p.h.isAvatar && avatarNames.length && Math.abs(lg.position.x - player.x) + Math.abs(lg.position.z - player.z) > 45) upgrade(p);
        g.visible = true;
        const bx = lg.position.x + n[0] * 0.72, bz = lg.position.z + n[1] * 0.72;
        g.position.set(bx, Math.max(0, lg.position.y), bz);
        g.userData.baseY = g.position.y;
        g.rotation.y = lg.rotation.y;
        g.userData.clip = null;
        g.userData.far = lg.userData.far;
        p.phase += dt * L.speed * 4.2;
        p.h.animate(p.phase + 1.7, L.speed * 2.6);
        continue;
      }
      if (!started || !p.seg) {
        if (p.scene) { p.fled = false; p.h.group.visible = false; p.scene.life = 0; continue; }
        respawn(p, player, fwd, !started);
        continue;
      }
      const s = p.seg;
      p.t += (p.dir * p.speed * dt) / s.len;
      if (p.flee > 0) p.flee -= dt;
      const x = s.a[0] + (s.b[0] - s.a[0]) * p.t, z = s.a[1] + (s.b[1] - s.a[1]) * p.t;
      const far = Math.hypot(x - player.x, z - player.z) > DROP;
      if (p.t < 0 || p.t > 1 || far || (p.flee <= 0 && p.speed > 3)) {
        // un fuyard de scène disparaît au coin de la rue ; sa scène se reforme ailleurs
        if (p.scene) { p.fled = false; p.seg = null; p.h.group.visible = false; p.scene.life = 0; continue; }
        // Bout de rue : la suite la plus proche si elle existe, sinon recyclé
        respawn(p, player, fwd, false);
        continue;
      }
      // s'écarter des gens arrêtés (côté chaussée)
      let want = 0;
      for (const sc of scenes) {
        if (!sc.seg) continue;
        const d = Math.hypot(sc.x - x, sc.z - z);
        if (d < 3.2) want = Math.min(want, -0.85 * (1 - Math.max(0, d - 1.6) / 1.6));
      }
      p.lat += (want - p.lat) * Math.min(1, dt * 3);
      // pas encore réaliste : on l'échange dès qu'il est loin (invisible à l'œil)
      if (!p.h.isAvatar && avatarNames.length && Math.abs(x - player.x) + Math.abs(z - player.z) > 45) upgrade(p);
      const g = p.h.group;
      ctx.solY = p.yPrev; // sous un tablier, on reste en bas (passagesSup.js)
      const y = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0);
      ctx.solY = undefined;
      p.yPrev = y;
      g.userData.baseY = y;
      g.position.set(x + s.n[0] * p.lat, y, z + s.n[1] * p.lat);
      look.set(s.b[0] - s.a[0], 0, s.b[1] - s.a[1]).multiplyScalar(p.dir);
      g.rotation.y = Math.atan2(-look.x, -look.z); // regard vers -z au repos
      p.phase += dt * p.speed * 4.2;
      g.userData.far = Math.abs(x - player.x) + Math.abs(z - player.z) > 40;
      p.h.animate(p.phase, p.speed * 2.6);
    }
    started = true;

    // Bulle : suit son passant, puis une nouvelle phrase au plus proche
    if (barkLeft > 0) {
      barkLeft -= dt;
      const g = barkOwner?.h.group;
      if (barkLeft <= 0 || !g?.visible) { bubble.visible = false; barkLeft = 0; }
      else bubble.position.set(g.position.x, g.position.y + 2.15, g.position.z);
    } else if ((barkT -= dt) <= 0) {
      barkT = 7 + Math.random() * 5;
      let best = null, bd = 9;
      for (const p of people) {
        if (!p.seg || !p.h.group.visible) continue;
        const d = Math.hypot(p.h.group.position.x - player.x, p.h.group.position.z - player.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) {
        const kind = (ctx.env?.daylight ?? 1) < 0.35 ? 'nuit' : rainAmount() > 0.3 && Math.random() < 0.6 ? 'pluie' : 'jour';
        say(best, pickBark(kind));
      }
    }
  });
  ctx.passersby = { people, scenes };
  return { people };
}
