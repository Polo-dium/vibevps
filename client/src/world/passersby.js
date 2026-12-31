import * as THREE from 'three';
import { EN, tr } from '../i18n.js';
import { audio } from '../audio.js';
import { PASSANTS, passantAuRang, personne } from '../../../shared/passants.js';
import { PHRASES, tirer } from '../../../shared/passants-textes.js';
import { ordre, lieuxProches } from '../../../shared/claude-tel.js';
import { A_PIED } from '../../../shared/promesses.js';
import { solLibre } from './solLibre.js';
import { createMarche, tourner } from './marche.js';
import { donnerVisage, visageDe } from './visages.js';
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
// ILS PARLENT (23/12/2026, demande de Polo) : petites phrases ENREGISTRÉES
// (shared/passants-textes.js), entendues de là où ils sont, lèvres comprises ; et
// on peut aborder N'IMPORTE LEQUEL (E) : il s'arrête, se tourne, et la causette
// passe par ui/talk.js comme avec un PNJ (micro, IA, même voix que ses petites
// phrases). Qui il est : shared/passants.js, d'après son avatar.
//
// ILS TIENNENT PAROLE (30/12/2026, Polo : « un PNJ m'a proposé d'aller voir les secrets des traboules, mais ça menait à
// rien ») : un passant qui propose un endroit y va VRAIMENT, à pied devant toi (moins de 450 m), ou pose le chemin sur
// ton téléphone ; jamais un lieu qui n'existe pas (shared/promesses.js). Il attend si on traîne, dit son mot en arrivant.
//
// Trottoirs : les rues OSM décalées de part et d'autre (demi-largeur +
// 1,2 m), découpées en tronçons rangés dans une grille de 40 m.

const CELL = 40;
const NEAR = 30, FAR = 85, DROP = 110; // apparition entre NEAR et FAR, recyclage au-delà de DROP

export function createPassersby(ctx, data) {
  const count = detail.level === 'eleve' ? 26 : detail.level === 'moyen' ? 14 : 6;
  const rand = makeRand(6070);

  // --- Tronçons de trottoir -------------------------------------------------
  const segs = [];
  const grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  // Le sol DE LA RUE : sans cela, joueur dans le tunnel de Fourvière, le sol rendu est celui du tube et les passants de la colline y descendaient
  const rue = (x, z, y = -1e9) => { ctx.solY = y; const h = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0); ctx.solY = undefined; return h; };
  const blocked = (x, z) => {
    if (ctx.waterMask?.isWater(x, z) || ctx.theatre?.covers(x, z)) return true;
    for (const b of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1) : []) {
      // tout obstacle de plus de 35 cm (bassins de fontaine, bancs, bornes)
      if (x > b.minX - 0.4 && x < b.maxX + 0.4 && z > b.minZ - 0.4 && z < b.maxZ + 0.4 &&
        b.maxY - b.minY > 0.35 && b.maxY > rue(x, z) + 0.35) return true;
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
    const fem = i % 2 === 1;
    const h = buildHuman({
      fem,
      shirt: SHIRTS[Math.floor(rand() * SHIRTS.length)],
      pants: PANTS[Math.floor(rand() * PANTS.length)],
      skin: SKINS[Math.floor(rand() * SKINS.length)],
      hair: HAIRS[Math.floor(rand() * HAIRS.length)],
    });
    h.group.visible = false;
    ctx.scene.add(h.group);
    const p = { h, seg: null, t: 0, dir: 1, speed: 1.2, phase: rand() * 10, flee: 0, lat: 0, rang: i, fem, k: 0.95 + rand() * 0.1 };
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
        if (parle) for (const q of p.scene ? p.scene.members : [p]) if (q === parle) ctx.finCauserie?.(); // la causette s'arrête là
        // tout le groupe détale
        for (const q of p.scene ? p.scene.members : [p]) { q.flee = 6; q.speed = 4.2; }
        dire(p, 'fuite'); ctx.riposte?.delit('passant');
      };
      m.userData.fleur = () => fleurir(p);
      ctx.shootables.push(m);
    }
  }
  // une fleur du Pistil-Pop (world/pistil.js) : il s'arrête, il rit, il repart
  const MERCIS = ['Oh ! Une fleur !', 'Ça chatouille !', 'Atchoum !', 'C’est pour moi ?', 'Elle sent drôlement bon !', 'Ah ben ça, c’est gentil !'];
  let merci = 0;
  function fleurir(p) {
    if (p.flee > 0 || p === parle || mene?.troupe.includes(p)) return;
    const sc = p.scene && !p.fled ? p.scene : null; if (sc?.kind === 'groupe') sc.laugh = 3; else if (sc) { sc.wave = 2.4; p.h.group.userData.clip = 'wave'; } else p.rire = 3.2;
    if (!parle) { finirPhrase(); say(p, MERCIS[merci++ % MERCIS.length]); }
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
  let dernier = null, barkT = 4, barkOwner = null, barkLeft = 0;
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

  // --- Ce qu'ils disent -----------------------------------------------------
  const qui = (p) => (p.h.isAvatar ? p.model : passantAuRang(p.rang >> 1, p.fem));
  // deux fois le même visage dans la rue : deux prénoms (shared/passants.js)
  const moi = (p) => { let k = 0; const m = qui(p); for (const q of people) { if (q === p) break; if (qui(q) === m) k++; } return personne(m, k); };
  const dites = {}; // jamais deux fois la même phrase d'affilée pour un timbre
  function phrase(p, moment) {
    const voix = PASSANTS[qui(p)].voix, cle = voix + moment;
    const i = dites[cle] = tirer(voix, moment, dites[cle]);
    return { l: PHRASES[voix][i], fichier: `passants/${voix}_${i}` };
  }
  let son = null, numero = 0;
  // volume et côté d'où vient la voix (fwd : regard de la caméra)
  function situation(p, player) {
    const g = p.h.group.position, dx = g.x - player.x, dz = g.z - player.z, d = Math.hypot(dx, dz, g.y - player.y) || 1;
    const n = Math.hypot(fwd.x, fwd.z) || 1;
    return [Math.min(1, 2.4 / d) * Math.max(0, 1 - d / 26), 0.8 * (dz * fwd.x - dx * fwd.z) / (d * n)];
  }
  function dire(p, moment) {
    const { l, fichier } = phrase(p, moment), n = ++numero;
    son?.couper(); son = null;
    say(p, moment === 'abord' && EN ? l[2] : l[1]);
    if (EN) return; // (voix françaises)
    audio.parole(fichier, ...situation(p, ctx.playerPos())).then((s) => {
      if (!s) return;
      if (n !== numero || barkOwner !== p || !p.h.group.visible) { s.couper(); return; }
      son = s;
      barkLeft = Math.max(barkLeft, s.duree + 0.5);
      if (p.h.isAvatar) visageDe(p.h.group).then((v) => { if (son === s) { v?.parler(s.signal); s.taire = () => v?.parler(null); } }).catch(() => {});
    });
  }
  function finirPhrase() {
    son?.taire?.();
    son?.couper();
    son = null; barkOwner = null; barkLeft = 0; bubble.visible = false;
  }

  // --- Aborder quelqu'un ----------------------------------------------------
  let cible = null, parle = null;
  const connus = new Set();
  const visages = {};
  for (const id of Object.keys(PASSANTS)) { donnerVisage(ctx, id, () => (parle?.h.isAvatar ? parle.h.group : null)); visages[id] = ctx.visages[id]; }
  const duoDe = (p) => (p.buddy ? [p.buddy, p] : p.lead ? [p, ...people.filter((q) => q.buddy === p)] : [p]);
  const abord = { x: 0, y: 0, z: 0, r: 2.6, label: '', when: () => !!cible, action: () => aborder() };
  ctx.interactables?.push(abord);
  function aborder() {
    if (parle) { ctx.finCauserie?.(); relacher(); return; } // E de nouveau : au revoir
    if (cible && mene?.troupe.includes(cible)) { finirMenee(); return; } // (il t'emmenait : il te lâche)
    const p = cible;
    if (!p) return;
    const id0 = qui(p), { id, nom } = moi(p), c = PASSANTS[id0];
    finirPhrase();
    parle = p;
    for (const q of duoDe(p)) { q.hold = true; q.holdT = 1e9; q.h.group.userData.clip = null; }
    if (p.prop) p.h.setProp?.(null); // il raccroche
    ctx.visages[id] = p.h.isAvatar ? visages[id0] : undefined; // (sculpté : pas de visage articulé)
    const ouvert = ctx.talkTo?.(id, {
      title: nom, emoji: '💬', passant: true, timbre: c.voix, fin: relacher, ...gestes(p, nom),
      salut: () => { const { l, fichier } = phrase(p, 'abord'); return { texte: EN ? l[2] : l[1], voix: EN ? null : fichier, mine: l[3] }; },
      fallback: () => tr(phrase(p, 'jour').l[1]),
    });
    if (ouvert) { connus.add(id); return; }
    // pas de causette possible (IA coupée, moins de 16 ans) : une phrase, et il repart
    dire(p, Math.random() < 0.5 ? 'abord' : 'jour');
    for (const q of duoDe(p)) q.holdT = 5;
  }
  // --- Il tient parole : à pied devant toi, ou sur ton téléphone -------------
  let mene = null; // { p, troupe, route, idx, but, pause, perdu, bloque, fin, dit, la }
  const marche = createMarche(ctx, () => mene?.p.h.group.position.y ?? ctx.playerPos()?.y ?? 0);
  const lieuNomme = (nom) => (ctx.pois ?? []).find((q) => q.nom === nom && !q.secret);
  const loin = (q) => { const m = ctx.playerPos(); return Math.hypot(q.x - m.x, q.z - m.z); };
  const troupeDe = (p) => (p.scene ? p.scene.members : duoDe(p));
  const peutMarcher = (p) => !!p.h.group.visible && !ctx.isDriving?.() && !ctx.ville;
  const montrer = (q) => ctx.telephone?.montrerLieu({ id: q.id, nom: q.nom, x: q.x, z: q.z, label: `${q.emoji ?? '📍'} ${q.nom}`, m: loin(q) });
  function gestes(p, nom) {
    let attente = null;
    const faire = (g) => { attente = null; if (g.a === 'gps') montrer(g.lieu); else { ctx.finCauserie?.(); if (!emmener(p, g.lieu)) montrer(g.lieu); } }; // (pas de vrai chemin à pied : le téléphone)
    return {
      scene: () => { const m = ctx.playerPos(); return { lieux: lieuxProches(ctx.pois, m.x, m.z, 24), marche: peutMarcher(p) }; },
      proposer: (g) => {
        const lieu = lieuNomme(g.nom); if (!lieu) return null; attente = { a: g.a, lieu };
        return { label: g.a === 'emmene' ? (EN ? `🚶 Follow ${nom}: ${lieu.nom}` : `🚶 Suivre ${nom} : ${lieu.nom}`) : EN ? `🧭 Show me the way: ${lieu.nom}` : `🧭 Me montrer le chemin : ${lieu.nom}`, run: () => faire({ a: g.a, lieu }) };
      },
      // « oui », ou « emmène-moi à la Tour Rose » : reconnu sans modèle de langue
      demande: (t) => {
        const a = attente, o = ordre(t, ctx.pois ?? [], a && { a: 'oui' }); attente = null; if (o?.a === 'oui') return () => faire(a);
        if (o?.a === 'gps' && /emm[eè]n|am[eè]n|accompagn|suis|suivre|take me|lead|walk/i.test(t) && peutMarcher(p) && loin(o.lieu) <= A_PIED) return () => faire({ a: 'emmene', lieu: o.lieu });
        return null;
      },
    };
  }
  /** il part devant ; faux s'il n'y a pas de vrai chemin (un passage muré dans le jeu) */
  function emmener(p, lieu) {
    if (mene) finirMenee(true);
    const c = p.h.group.position, but = solLibre(ctx, lieu.x, lieu.z, 3), pres = (x, z) => Math.hypot(x - lieu.x, z - lieu.z) <= 30; // (« on y est » à cinquante mètres, non)
    const essais = []; if (pres(but.x, but.z)) essais.push(() => marche.tracer(c.x, c.z, but.x, but.z));
    essais.push(() => { const r = ctx.guide?.chemin?.(c.x, c.z, lieu.x, lieu.z)?.slice(0, -1); return r?.length && pres(...r.at(-1)) ? marche.tracer(c.x, c.z, ...r.at(-1)) : null; }, () => { const r = ctx.guide?.chemin?.(c.x, c.z, lieu.x, lieu.z)?.slice(0, -1); return r?.length && pres(...r.at(-1)) ? [[c.x, c.z], ...r] : null; }); // (jusqu'à la rue la plus proche)
    let route0 = null; for (const f of essais) { const r = f(); if (r && marche.faisable(r, c.y)) { route0 = r; break; } } if (!route0) return false;
    const troupe = troupeDe(p).filter((m) => m.h.group.visible && !m.fled);
    if (parle === p) relacher();
    mene = { p, troupe, lieu, route: route0, idx: 0, pause: 0, perdu: 0, sans: 0, bloque: 0, fin: 0, dit: 6, la: false, jx: null, jz: 0, vj: 0 };
    troupe.forEach((m, i) => { m.hold = false; m.cote = i % 2 ? -1 : 1; m.h.setProp?.(null); m.h.talk?.(false); m.h.group.userData.clip = null; if (m.scene) m.scene.life = 1e9; });
    dire(p, 'route'); return true;
  }
  /** la promenade est finie : ils reprennent leur vie là où ils sont */
  function finirMenee(muet) {
    const M = mene; if (!M) return; if (!muet && !M.la) dire(M.p, 'laisse'); mene = null;
    for (const m of M.troupe) { m.h.group.userData.clip = null; if (m.scene) { const sc = m.scene, g = M.p.h.group.position; sc.life = 9; sc.x = g.x; sc.z = g.z; m.yaw = m.h.group.rotation.y; sc.yaw = M.p.h.group.rotation.y; sc.now = 'look'; m.prop = false; } else m.seg = null; }
  }
  function mener(dt, player) {
    const M = mene, g = M.p.h.group, dj = Math.hypot(player.x - g.position.x, player.z - g.position.z);
    if (M.jx != null && dt > 0) M.vj += (Math.min(8, Math.hypot(player.x - M.jx, player.z - M.jz) / dt) - M.vj) * Math.min(1, dt * 3); M.jx = player.x; M.jz = player.z;
    const poser = (v) => { for (const m of M.troupe) { const q = m.h.group; q.visible = true; q.userData.baseY = q.position.y; q.userData.far = dj > 40; m.phase += dt * (v ? 1.6 + v * 1.6 : 1); m.h.animate(m.phase, v * 2.6); } };
    if (M.troupe.some((m) => m.flee > 0 || m.fled) || ctx.inHiFi || dj > 160) { finirMenee(true); return; }
    if (M.la) { for (const m of M.troupe) { tourner(m.h.group, player.x, player.z, dt, 4); m.h.group.userData.clip = 'look'; } poser(0); if ((M.fin += dt) > 7 && (dj > 9 || M.fin > 25)) finirMenee(true); return; }
    if (dj > 60) { if ((M.perdu += dt) > 8) { finirMenee(); return; } } else M.perdu = 0;
    M.pause = Math.max(0, M.pause - dt); M.dit -= dt;
    if (dj > (M.pause ? 5 : 13)) { if (!M.pause && M.dit < 0) { M.dit = 14; dire(M.p, 'attends'); } M.pause = Math.max(M.pause, 0.5); }
    if (M.pause > 0) { for (const m of M.troupe) { tourner(m.h.group, player.x, player.z, dt); m.h.group.userData.clip = 'wait'; } poser(0); return; }
    const R = M.route, p = g.position; while (M.idx < R.length - 1 && Math.hypot(R[M.idx][0] - p.x, R[M.idx][1] - p.z) < 2.2) M.idx++;
    const [tx, tz] = R[M.idx], d = Math.hypot(tx - p.x, tz - p.z) || 1, nx = -(tz - p.z) / d, nz = (tx - p.x) / d, v = Math.max(1.9, Math.min(4.6, M.vj * 0.98)) * (dj < 4 ? 1.12 : 1), x0 = p.x, z0 = p.z;
    M.troupe.forEach((m, i) => { m.h.group.userData.clip = null; const k = m === M.p ? 0 : i % 2 ? 0.9 : -0.9; marche.aller(m, tx + nx * k, tz + nz * k, v, dt); });
    if (M.idx === R.length - 1 && d < 2.6) { M.la = true; poser(0); dire(M.p, 'arrive'); return; }
    // piétine sans approcher (un obstacle arrivé depuis) : il montre la fin du chemin sur le téléphone
    const cle = M.idx * 1e4 - d; if (cle > (M.cle ?? -1e9) + 0.3) { M.cle = cle; M.sans = 0; } else if ((M.sans += dt) > 7) { const l = M.lieu; finirMenee(true); montrer(l); return; }
    M.bloque = Math.hypot(p.x - x0, p.z - z0) < v * dt * 0.3 ? M.bloque + dt : Math.max(0, M.bloque - dt);
    if (M.bloque > 2.5) { M.bloque = 0; if (M.idx < R.length - 1) M.idx++; const [x, z] = R[M.idx]; if (!marche.mur(x, z, p.y)) M.troupe.forEach((m, i) => m.h.group.position.set(x + i * 0.6, marche.sol(x, z, p.y), z)); }
    poser(v);
  }
  function relacher() {
    const p = parle;
    if (!p) return;
    parle = null;
    for (const q of duoDe(p)) {
      q.hold = false;
      q.h.talk?.(false);
      q.h.group.userData.clip = q.stroll ? 'stroll' : null;
    }
    const sc = p.scene;
    if (sc) {
      sc.life = Math.max(sc.life, 12); sc.turn = 0;
      if (sc.kind === 'solo') { p.h.group.userData.clip = sc.now; if (p.prop) p.h.setProp?.('phone'); }
    }
  }
  // Quelqu'un qu'on a abordé (ou qui l'accompagne) : arrêté, tourné vers toi
  function tenir(p, dt, player) {
    const g = p.h.group;
    const e = Math.atan2(g.position.x - player.x, g.position.z - player.z) - g.rotation.y;
    g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * 5);
    const cause = p === parle && !!(ctx.pnjParle?.() || (barkOwner === p && son && !son.finie));
    g.userData.clip = cause ? null : p === parle ? 'listen' : 'listen2';
    g.userData.far = false;
    p.h.talk?.(cause);
    p.phase += dt;
    p.h.animate(p.phase, 0);
    if ((p.holdT -= dt) <= 0) relacher();
  }
  // Une fois lâché, un groupe arrêté se remet face à face
  const retourner = (g, yaw, dt) => { const e = yaw - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * 4); };
  function viser(player) {
    if (parle) cible = parle;
    else {
      cible = null;
      let bd = abord.r;
      const n = Math.hypot(fwd.x, fwd.z) || 1;
      if (!ctx.isDriving?.()) for (const p of people) {
        const g = p.h.group;
        if (!g.visible || p.flee > 0 || p.fled) continue;
        const dx = g.position.x - player.x, dz = g.position.z - player.z, d = Math.hypot(dx, dz);
        if (d < bd && Math.abs(g.position.y - player.y) < 1.6 && (dx * fwd.x + dz * fwd.z) / (d * n || 1) > 0.82) { bd = d; cible = p; }
      }
    }
    if (!cible) return;
    const g = cible.h.group.position, { id, nom } = moi(cible);
    abord.x = g.x; abord.z = g.z; abord.y = g.y + 1.2; // (sous le visage, qu’on le voie parler)
    abord.label = mene?.troupe.includes(cible) ? `Laisser ${nom}` : parle ? `Dire au revoir à ${nom}` : connus.has(id) ? `Parler à ${nom}` : /female/.test(id) ? 'Parler à la passante' : 'Parler au passant';
  }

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
    p.yPrev = undefined; p.ox = p.oz = 0; p.esq = null;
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
    const y = rue(sc.x, sc.z);
    sc.members.forEach((m, i) => {
      const g = m.h.group, a = a0 + (i / n) * Math.PI * 2;
      g.position.set(sc.x + Math.cos(a) * r, y, sc.z + Math.sin(a) * r);
      g.userData.baseY = y;
      // en rond, tournés vers le centre (regard -z au repos)
      if (n > 1) g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
      m.yaw = g.rotation.y;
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
      if (mene?.troupe.some((m) => m.scene === sc)) continue; // (ils marchent devant le joueur)
      const dx = sc.x - player.x, dz = sc.z - player.z, dist = Math.hypot(dx, dz);
      const tenu = sc.members.some((m) => m.hold);
      if (!tenu) sc.life -= dt;
      const unseen = (dx * camDir.x + dz * camDir.z) / (dist || 1) < 0.2 || dist > 70;
      if (first || !sc.seg || (dist > DROP && !tenu) || (sc.life <= 0 && unseen && !tenu)) {
        if (sc.members.some((m) => m.fled)) continue; // on attend la fin de la fuite
        placeScene(sc, player, camDir, first);
        continue;
      }
      // touché : chacun file le long du trottoir (repris par la boucle des marcheurs)
      for (const m of sc.members) {
        if (m.flee > 0 && !m.fled) {
          m.fled = true; m.seg = sc.seg; m.t = sc.t; m.dir = Math.random() < 0.5 ? 1 : -1; m.lat = 0;
          const S = sc.seg, q = m.h.group.position; // (il quitte sa place pour la ligne du trottoir : sans à-coup)
          m.ox = q.x - S.a[0] - (S.b[0] - S.a[0]) * m.t; m.oz = q.z - S.a[1] - (S.b[1] - S.a[1]) * m.t;
          m.h.group.userData.clip = null; m.h.setProp?.(null); m.h.talk?.(false);
        }
      }
      const far = Math.abs(dx) + Math.abs(dz) > 40;
      if (sc.kind === 'groupe') {
        // la parole tourne ; de temps en temps tout le monde rit
        if (sc.laugh > 0) sc.laugh -= dt;
        if (tenu) sc.laugh = 0;
        else if ((sc.turn -= dt) <= 0) {
          sc.turn = 3 + Math.random() * 3.5;
          sc.speaker = (sc.speaker + 1 + Math.floor(Math.random() * (sc.members.length - 1))) % sc.members.length;
          sc.alt = Math.random() < 0.5;
          if (Math.random() < 0.22) sc.laugh = 2.6;
        }
        sc.members.forEach((m, i) => {
          if (m.fled || m.hold) return;
          const g = m.h.group, sp = i === sc.speaker && !tenu;
          retourner(g, m.yaw, dt);
          g.userData.clip = sc.laugh > 0 ? 'laugh' : sp ? (sc.alt ? 'talk2' : null) : (i + (sc.alt ? 1 : 0)) % 2 ? 'listen' : 'listen2';
          m.h.talk?.(sp && sc.laugh <= 0);
        });
      } else {
        const m = sc.members[0], g = m.h.group;
        if (!m.fled && !m.hold) {
          if (sc.wave <= 0) retourner(g, sc.yaw, dt);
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
        if (m.hold) { tenir(m, dt, player); continue; }
        const g = m.h.group;
        if (!m.h.isAvatar && avatarNames.length && Math.abs(dx) + Math.abs(dz) > 45) upgrade(m);
        g.userData.far = far;
        m.phase += dt;
        m.h.animate(m.phase, 0);
      }
    }
  }

  // UNE VOITURE LUI FONCE DESSUS (23/12/2026) : il saute de côté en criant, puis
  // détale. Personne n'est jamais renversé : on commence ~1 s avant l'impact.
  function esquiver() {
    const v = ctx.drivenCar?.(), sp = v ? Math.hypot(v.vx, v.vz) : 0;
    if (sp < 4) return;
    const ux = v.vx / sp, uz = v.vz / sp;
    for (const p of people) {
      const g = p.h.group;
      if (!g.visible || p.esq || p.saute > 0 || Math.abs(g.position.y - v.y) > 2) continue;
      const dx = g.position.x - v.x, dz = g.position.z - v.z, devant = dx * ux + dz * uz, cote = dx * -uz + dz * ux;
      if (devant < -1 || devant > 3 + sp * 1.05 || Math.abs(cote) > v.hw + 0.95) continue;
      let c = Math.sign(cote) || 1;
      const l = v.hw + 1.5 - Math.abs(cote), sur = (s) => blocked(g.position.x - uz * s * l, g.position.z + ux * s * l);
      let k = l;
      if (sur(c) && !sur(-c)) { c = -c; k = v.hw + 1.5 + Math.abs(cote); }
      p.esq = { t: 0, x: -uz * c * k, z: ux * c * k };
      p.saute = 1.4;
      if (p === parle) ctx.finCauserie?.();
      for (const q of p.scene ? p.scene.members : [p]) { q.flee = Math.max(q.flee, 5); q.speed = 4.2; }
      if (barkLeft <= 0 || barkOwner !== p) dire(p, 'fuite');
    }
  }
  // Écart de position ajouté après coup (saut, ou raccord avec le trottoir)
  function decaler(p, dt) {
    const g = p.h.group;
    if (p.saute > 0) p.saute -= dt;
    let haut = 0;
    if (p.esq) {
      const e = p.esq, k0 = Math.min(1, e.t / 0.42), k = Math.min(1, (e.t += dt) / 0.42), f = k * (2 - k) - k0 * (2 - k0);
      p.ox = (p.ox ?? 0) + e.x * f; p.oz = (p.oz ?? 0) + e.z * f;
      haut = 0.42 * Math.sin(Math.PI * k);
      if (k >= 1) p.esq = null;
    } else if (p.ox || p.oz) {
      const f = Math.exp(-dt * 0.7);
      p.ox *= f; p.oz *= f;
      if (Math.abs(p.ox) + Math.abs(p.oz) < 0.02) p.ox = p.oz = 0;
    }
    if (!p.ox && !p.oz && !haut) return;
    g.position.x += p.ox; g.position.z += p.oz; g.position.y += haut;
    g.userData.baseY = g.position.y;
  }

  let started = false;
  ctx.updatables.push((dt) => {
    const player = ctx.playerPos?.();
    if (!player || (started && !parle && !mene && ctx.tunnelFv?.dedans())) return; // (sous la colline, la rue continue sans nous)
    if (!segs.length) { if (started) return; buildSegs(); }
    const cam = ctx.camera;
    fwd.set(0, 0, -1);
    if (cam) cam.getWorldDirection(fwd);
    esquiver();
    viser(player);
    if (mene) mener(Math.min(dt, 0.1), player);
    if (segs.length) updateScenes(dt, player, fwd, !started);
    for (const p of people) {
      // membre d'une scène : géré par elle, sauf s'il s'enfuit
      if (p.scene && !p.fled) continue;
      if (mene?.troupe.includes(p)) continue;
      if (p.hold) { tenir(p, dt, player); continue; }
      if (p.rire > 0 && !p.scene && p.h.group.visible) { // une fleur : arrêté, il rit (et son duo l'attend)
        p.rire -= dt; const gr = p.h.group; gr.userData.clip = 'laugh'; tourner(gr, player.x, player.z, dt, 4); p.phase += dt * 3; p.h.animate(p.phase, 0);
        if (p.rire <= 0) gr.userData.clip = p.stroll ? 'stroll' : null; continue;
      }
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
      if (parle && Math.hypot(parle.h.group.position.x - x, parle.h.group.position.z - z) < 3) want = -0.85;
      p.lat += (want - p.lat) * Math.min(1, dt * 3);
      // pas encore réaliste : on l'échange dès qu'il est loin (invisible à l'œil)
      if (!p.h.isAvatar && avatarNames.length && Math.abs(x - player.x) + Math.abs(z - player.z) > 45) upgrade(p);
      const g = p.h.group;
      const y = rue(x, z, p.yPrev); // sous un tablier, on reste en bas (passagesSup.js)
      p.yPrev = y;
      g.userData.baseY = y;
      g.position.set(x + s.n[0] * p.lat, y, z + s.n[1] * p.lat);
      look.set(s.b[0] - s.a[0], 0, s.b[1] - s.a[1]).multiplyScalar(p.dir);
      g.rotation.y = Math.atan2(-look.x, -look.z); // regard vers -z au repos
      p.phase += dt * p.speed * 4.2;
      g.userData.far = Math.abs(x - player.x) + Math.abs(z - player.z) > 40;
      p.h.animate(p.phase, p.speed * 2.6);
    }
    for (const p of people) if (p.h.group.visible && (p.esq || p.ox || p.oz || p.saute > 0) && (!p.scene || p.fled)) decaler(p, dt);
    started = true;

    // Phrase en cours : la bulle et la voix suivent leur passant ; puis le suivant
    if (barkLeft > 0) {
      barkLeft -= dt;
      const g = barkOwner?.h.group;
      if (barkLeft <= 0 || !g?.visible) finirPhrase();
      else {
        bubble.position.set(g.position.x, g.position.y + 2.15, g.position.z);
        if (son && !son.finie) son.situer(...situation(barkOwner, player));
      }
    } else if ((barkT -= dt) <= 0) {
      barkT = 8 + Math.random() * 7;
      if (parle || ctx.isDriving?.() || ctx.causerie?.()) return;
      let best = null, bd = 10;
      for (const p of people) {
        // (ceux d'un groupe aussi ; pas quelqu'un qui téléphone)
        if (!p.h.group.visible || p.prop || p.flee > 0) continue;
        const g = p.h.group.position, d = Math.hypot(g.x - player.x, g.z - player.z, (g.y - player.y) * 3) * (p === dernier ? 2.5 : 1);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) {
        dernier = best;
        const passage = qui(best) && PASSANTS[qui(best)].voix === 'guide' && (ctx.pois ?? []).some((q) => /^traboule-/.test(q.id) && loin(q) < 160); // (« un passage secret juste derrière » : seulement s'il y en a un)
        dire(best, passage && Math.random() < 0.6 ? 'traboule' : rainAmount() > 0.3 && Math.random() < 0.6 ? 'pluie' : (ctx.env?.daylight ?? 1) < 0.35 ? 'nuit' : 'jour');
      }
    }
  });
  // `trottoirs` : les tronçons { a, b, len, n } entre deux distances d'un point (la ronde de police, policeQuartier.js)
  ctx.passersby = { trottoirs: (x, z, r0, r1) => nearbySegs(x, z, r0, r1), people, scenes, dire, qui, recycler: (p) => { p.seg = null; if (!p.scene) p.h.group.visible = false; }, get parle() { return parle; }, emmener, get mene() { return mene; } };
  return { people };
}
