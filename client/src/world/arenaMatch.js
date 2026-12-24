import * as THREE from 'three';
import { state } from '../state.js';
import { WEAPONS, WEAPON_IDS, ATTACHMENTS, CAMOS, GUNSMITH_IDS } from '../player/weapon.js';
import { createContracts, GOLD_BONUS } from './contracts.js';
import { createHelmetPop } from './helmetPop.js';
import { ARENA, arenaBoxes, BASES, CONSOLE, CRATE, MEDS, PORTAL, GUN_LADDER, FUTS, DOM_R, ZMODS } from '../../../shared/arena-layout.js';

// MATCHS DE L'ARÈNE — côté client. Le serveur (server/src/arena.js) simule
// les bots et arbitre tout ; ici on ne fait qu'AFFICHER et RÉGLER :
//  - bandeau de partie (mode, chrono, scores), fil des éliminations,
//    tableau des scores (Tab, ou entre deux manches)
//  - équipes : maillots rouges/bleus, noms des adversaires masqués
//  - drapeaux de la capture (2 maillages), arme imposée (snipers, couteaux)
//  - console de match près du portail (mode, bots, difficulté, enchaînement)
//  - tableau des meilleurs du mode, au-dessus du portail (canvas → texture)

const OX = ARENA.OFFSET;
const radarBoxes = arenaBoxes().filter((b) => b.y1 > 1.2); // murs qui comptent sur le radar
export const MODE_LABELS = {
  ffa: 'Mêlée générale',
  tdm: 'Match à mort par équipes',
  ctf: 'Capture du drapeau',
  zone: 'Zone à tenir',
  course: 'Course à l’armement',
  sniper: 'Snipers',
  couteau: 'Couteaux',
  confirme: 'Élimination confirmée',
  domination: 'Domination',
  gunfight: 'Gunfight 2c2',
  zombie: '🧟 Zombies (coop)',
  demolition: '💥 Démolition',
};
const MODE_GOALS = {
  ffa: 'Chacun pour soi', tdm: 'Rouges contre Bleus', ctf: 'Ramène leur drapeau à ta base', zone: 'Reste dans le cercle',
  sniper: 'Une balle, un gone', couteau: 'Au corps à corps', course: 'Une élimination = l’arme suivante',
  confirme: 'Ramasse les quenelles des vaincus', domination: 'Prends et tiens A, B et C', gunfight: 'Sans réapparition · arme tirée au sort',
  zombie: 'Tenez la place, reclouez les barricades',
  demolition: 'Éventre leur QG au bazooka, ramène leur drapeau',
};
// ATOUTS, ÉQUIPEMENT, SÉRIES (menu de classe) — voir server/src/arena.js
const PERKS = {
  mains: ['🖐️', 'Mains rapides', 'rechargement −30 %, mise à l’épaule −25 %'],
  pied: ['🥿', 'Pied léger', 'tes pas ne s’entendent plus'],
  fantome: ['👻', 'Fantôme', 'invisible au drone-pigeon et au marquage'],
};
const LETHALS = { f: ['💣', 'Grenade', 'rebondit, 2,3 s'], x: ['🧲', 'Semtex', 'colle au premier contact, 1,7 s'] };
const TACTICALS = { s: ['💨', 'Fumigène', 'coupe les lignes de vue'], l: ['⚡', 'Étourdissante', 'éblouit ceux qui la voient'] };
const STREAK_OPTS = [
  { drone: ['🕊️', 'Drone-pigeon', 'ennemis révélés 12 s'], rosette: ['🥓', 'Rosette de Lyon', 'vie pleine + 25 d’armure'] },
  { frappe: ['🥖', 'Frappe de quenelles', '6 impacts sur les adversaires'], drone2: ['🦅', 'Grand drone', 'ennemis révélés 25 s'] },
  { armure: ['🛡', 'Armure de canut', '100 points d’armure'], minigun: ['🔫', 'Minigun du Gros Caillou', 'jusqu’à ta mort'] },
];
// DÉBLOCAGES de l'armurier : éliminations faites avec l'arme (localStorage lyon_wk)
const ATT_UNLOCK = { optique: 3, poignee: 8, chargeur: 15, silencieux: 25 };
const CAMO_UNLOCK = { kaki: 10, gnafron: 25, neon: 50, or: 100 };
const DIFF_LABELS = ['Facile', 'Normal', 'Difficile', 'Réaliste'];
// Couleurs RELATIVES : le rouge, c'est toujours l'adversaire ; le bleu, ton
// équipe — quelle que soit l'équipe (0 ou 1) où le serveur t'a mis. En
// mêlée générale, tout le monde est rouge.
const FOE_CSS = '#ff5a4d', ALLY_CSS = '#5b9bff';
const WPN_ICON = { 114: '🚀', 110: '🧪', 111: '👑', 112: '🛢️', 103: '🐦', 104: '💥', 105: '🧟', 106: '🍾', 107: '🐒', 108: '🕳️', 109: '🧨', 1: '🔫', 2: '🔨', 3: '💥', 4: '🌀', 5: '🚀', 6: '🔫', 7: '🏏', 8: '🎯', 9: '🔪', 10: '🔫', 11: '🔫', 12: '🔫', 13: '🔫', 14: '🎯', 15: '🗡️', 16: '🔪', 17: '🛡️', 18: '🔭', 100: '💣', 101: '🥖', 102: '🛢️', 113: '🚀' };
// CLASSES : les armes proposées dans l'arène (2 par classe, voir `classPick`)
const CLASS_WEAPONS = ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'kar98k', 'kar98ks', 'sniper', 'akimbo', 'epee', 'dagues', 'lance', 'marteau'];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createArenaMatch(ctx, { ui, net, remotes, weapon, controls, audio, getMyId }) {
  let snap = null;      // dernier état reçu
  let top = { mode: 'ffa', rows: [] };
  let myTeam = -1;
  let loadoutMode = null;
  let boardHeld = false;
  let revealUntil = 0; // drone-pigeon actif jusqu'à cet instant

  // --- DOM ---------------------------------------------------------------------
  const root = document.createElement('div');
  root.id = 'arena-ui';
  root.className = 'hidden';
  root.innerHTML = `
    <div id="arena-hud">
      <div id="arena-mode"></div>
      <div id="arena-score"></div>
      <div id="arena-sub"></div>
    </div>
    <canvas id="arena-radar" width="264" height="264"></canvas>
    <div id="arena-contracts"></div>
    <div id="arena-feed"></div>
    <div id="arena-banner" class="hidden"></div>
    <div id="arena-board" class="hidden"></div>`;
  document.body.appendChild(root);
  const $ = (sel) => root.querySelector(sel);
  const modeEl = $('#arena-mode'), scoreEl = $('#arena-score'), subEl = $('#arena-sub');
  const feedEl = $('#arena-feed'), bannerEl = $('#arena-banner'), boardEl = $('#arena-board');

  let bannerTimer = null;
  function banner(html, ms = 2600) {
    bannerEl.innerHTML = html;
    bannerEl.classList.remove('hidden');
    bannerEl.style.animation = 'none';
    void bannerEl.offsetWidth;
    bannerEl.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => bannerEl.classList.add('hidden'), ms);
  }
  const isAlly = (team) => team >= 0 && team === myTeam;
  const css = (team) => (isAlly(team) ? ALLY_CSS : FOE_CSS);
  const nameHtml = (name, team) => `<b style="color:${css(team)}">${esc(name)}</b>`;
  function feed(html) {
    const line = document.createElement('div');
    line.innerHTML = html;
    feedEl.appendChild(line);
    while (feedEl.children.length > 5) feedEl.firstChild.remove();
    setTimeout(() => line.remove(), 6000);
  }

  function renderHud() {
    if (!snap) return;
    const me = snap.b.find((r) => r[0] === getMyId());
    modeEl.textContent = `${MODE_LABELS[snap.mode] ?? snap.mode} · ${snap.st === 'play' ? mmss(snap.left) : 'manche terminée'}`;
    if (snap.mode === 'zombie' && snap.zw) {
      const z = snap.zw;
      modeEl.textContent = `${MODE_LABELS.zombie} · ${snap.st === 'play' ? 'partie en cours' : 'partie terminée'}`;
      scoreEl.innerHTML = `<span class="zw-n">VAGUE <b>${z.n || '—'}</b></span><i>${me ? `${me[7] ?? 0} pts` : ''}</i><span>🧟 <b>${z.left}</b></span>`;
      const bonus = [z.x2 ? `🥘 points doubles ${z.x2} s` : '', z.in ? `🥖 quenelle fatale ${z.in} s` : ''].filter(Boolean).join(' · ');
      subEl.innerHTML = z.p ? `Répit : vague suivante dans <b>${z.p} s</b> — recloue les barricades !`
        : `${me?.[9] ? '<b style="color:#f0b648">tombé — retour à la prochaine vague</b> · ' : ''}${bonus || 'E près d’une barricade : reclouer (+10) · caisse mystère au pied du Roi'}`;
      return;
    }
    if (snap.teams) {
      const flag = (t) => (snap.f ? ['', ' ⚑', ' ⚐'][snap.f[t][0]] : '');
      const mine = Math.max(0, myTeam), theirs = 1 - mine;
      scoreEl.innerHTML =
        `<span style="color:${ALLY_CSS}">TON ÉQUIPE${flag(mine)} <b>${snap.sc[mine]}</b></span>` +
        `<i>${snap.lim}</i>` +
        `<span style="color:${FOE_CSS}"><b>${snap.sc[theirs]}</b> ADVERSAIRES${flag(theirs)}</span>`;
      if (snap.dom) {
        const pts = snap.dom.map((d, i) => {
          const c = d[2] < 0 ? '#d9dcd9' : isAlly(d[2]) ? ALLY_CSS : FOE_CSS;
          return `<b style="color:${c}">${'ABC'[i]}</b>`;
        }).join(' ');
        subEl.innerHTML = `Points : ${pts} · tiens-les pour marquer`;
      } else if (snap.gf) {
        const out = me?.[9] === 1;
        subEl.innerHTML = snap.gf.p ? `Manche ${snap.gf.n} terminée…`
          : `Manche <b>${snap.gf.n}</b> · ${WEAPONS[snap.gf.w]?.emoji ?? ''} ${esc(WEAPONS[snap.gf.w]?.nom ?? '')} · ${snap.gf.left} s${out ? ' · <b style="color:#f0b648">éliminé</b>' : ''}`;
      } else if (snap.mode === 'demolition' && myTeam >= 0 && ctx.demolition) {
        // béton encore debout de chaque QG (world/demolition.js)
        const a = ctx.demolition.integrite(myTeam), e = ctx.demolition.integrite(1 - myTeam);
        subEl.innerHTML = `Ton QG <b style="color:${ALLY_CSS}">${a} %</b> · QG ennemi <b style="color:${FOE_CSS}">${e} %</b> · 🚀 en main`;
      } else if (snap.q) {
        subEl.innerHTML = `Quenelles <b style="color:#f0b648">dorées</b> = point · <b style="color:${ALLY_CSS}">bleues</b> = les tiennes à refuser`;
      } else if (snap.z) {
        const o = snap.z[3];
        const who = o === 2 ? '<b style="color:#f0b648">contestée</b>'
          : o < 0 ? 'libre' : isAlly(o) ? `<b style="color:${ALLY_CSS}">à ton équipe</b>` : `<b style="color:${FOE_CSS}">aux adversaires</b>`;
        subEl.innerHTML = `Zone ${who} · elle bouge dans ${snap.z[4]} s`;
      } else {
        subEl.innerHTML = `Alliés en <b style="color:${ALLY_CSS}">bleu</b>, ennemis en <b style="color:${FOE_CSS}">rouge</b> · ${me ? `${me[3]} élim.` : ''}`;
      }
    } else {
      const ranked = [...snap.b].sort((a, b) => b[3] - a[3] || a[4] - b[4]);
      const lead = ranked[0];
      const rank = me ? ranked.indexOf(me) + 1 : 0;
      scoreEl.innerHTML = `<span><b>${me ? me[3] : 0}</b> TOI</span><i>${snap.lim}</i><span>${esc(lead?.[1] ?? '—')} <b>${lead?.[3] ?? 0}</b></span>`;
      if (snap.mode === 'course' && me) {
        // course à l'armement : où j'en suis sur l'échelle, et ce qui vient
        const r = Math.min(me[3], GUN_LADDER.length - 1), nx = GUN_LADDER[r + 1];
        subEl.innerHTML = `Arme <b>${r + 1}/${GUN_LADDER.length}</b> · ${WEAPONS[GUN_LADDER[r][0]]?.emoji ?? ''} ${esc(WEAPONS[GUN_LADDER[r][0]]?.nom ?? '')}` +
          (nx ? ` → ${esc(WEAPONS[nx[0]]?.nom ?? '')}` : ' · <b style="color:#f0b648">dernière arme !</b>');
      } else subEl.textContent = rank ? `${rank}${rank === 1 ? 'er' : 'e'} sur ${ranked.length} · ${MODE_GOALS[snap.mode]}` : '';
    }
  }

  function renderBoard() {
    const show = snap && (boardHeld || snap.st === 'inter') && !state.killcam;
    boardEl.classList.toggle('hidden', !show);
    if (!show) return;
    const myId = getMyId();
    const rows = [...snap.b].sort((a, b) => (b[7] ?? 0) - (a[7] ?? 0) || b[3] - a[3] || a[4] - b[4]);
    const extra = snap.mode === 'ctf' ? 6 : snap.mode === 'confirme' ? 10 : -1;
    const kd = (r) => (r[4] ? (r[3] / r[4]).toFixed(2) : r[3].toFixed(2));
    const line = (r) => `<tr class="${r[0] === myId ? 'me' : ''}${r[9] ? ' out' : ''}">
      <td>${esc(r[1])}</td><td>${r[7] ?? 0}</td><td>${r[3]}</td><td>${r[4]}</td><td>${kd(r)}</td><td>${r[8] ?? 0}</td>${extra >= 0 ? `<td>${r[extra] ?? 0}</td>` : ''}</tr>`;
    const head = `<tr><th>Gone</th><th>Points</th><th>Élim.</th><th>Morts</th><th>Ratio</th><th>Série</th>${snap.mode === 'ctf' ? '<th>⚑</th>' : snap.mode === 'confirme' ? '<th>🥖</th>' : ''}</tr>`;
    let body;
    if (snap.mode === 'zombie') {
      body = `<table>${head}${rows.filter((r) => !r[5]).map(line).join('')}</table>`;
    } else if (snap.teams) {
      const mine = Math.max(0, myTeam);
      body = [mine, 1 - mine].map((t) => `
        <table class="t${t}"><caption style="color:${css(t)}">${isAlly(t) ? 'TON ÉQUIPE' : 'ADVERSAIRES'} — ${snap.sc[t]}</caption>
        ${head}${rows.filter((r) => r[2] === t).map(line).join('')}</table>`).join('');
    } else {
      body = `<table>${head}${rows.map(line).join('')}</table>`;
    }
    let title = MODE_LABELS[snap.mode];
    let foot = 'Tab : tableau des scores';
    if (snap.st === 'inter' && snap.mode === 'zombie') {
      title = `<span style="color:#8fe36a">Les zombies ont envahi la place</span> — vague ${snap.win?.zw ?? snap.zw?.n ?? 0}`;
      foot = `Prochaine partie : <b>${MODE_LABELS[snap.next] ?? ''}</b> dans ${snap.left} s`;
    } else if (snap.st === 'inter') {
      const w = snap.win;
      title = w?.frappe ? `🚀 ${esc(w.frappe)} a tout rasé depuis les Monts d'Or` : !w || w.draw ? 'Égalité !'
        : w.team != null ? (isAlly(w.team) ? `<span style="color:${ALLY_CSS}">Victoire de ton équipe !</span>` : `<span style="color:${FOE_CSS}">Les adversaires l'emportent</span>`)
          : `${esc(w.name)} remporte la manche`;
      foot = `Prochaine manche : <b>${MODE_LABELS[snap.next] ?? ''}</b> dans ${snap.left} s`;
    }
    // FIN DE MANCHE : meilleur joueur (points) et action de la partie
    let extraHtml = '';
    if (snap.st === 'inter' && snap.mode === 'zombie' && snap.win?.st) {
      extraHtml = zombieSummary(snap.win, myId);
    } else if (snap.st === 'inter') {
      const mvp = rows[0];
      const mine = rows.find((r) => r[0] === myId);
      extraHtml = `<div class="arena-awards">
        ${mvp ? `<div><small>MEILLEUR GONE</small><b>${esc(mvp[1])}</b><span>${mvp[7] ?? 0} pts</span></div>` : ''}
        ${snap.potg ? `<div><small>ACTION DE LA PARTIE</small><b>${esc(snap.potg.name)}</b><span>${snap.potg.n} élim. en 5 s</span></div>` : ''}
        ${mine ? `<div><small>TA MANCHE</small><b>${mine[7] ?? 0} pts</b><span>${mine[3]} élim. · série de ${mine[8] ?? 0}</span></div>` : ''}
      </div>`;
    }
    boardEl.innerHTML = `<h3>${title}</h3>${extraHtml}<div class="arena-tables">${body}</div><p>${foot}</p>`;
  }

  // --- BILAN D'UNE PARTIE DE ZOMBIES ---------------------------------------------
  // Le serveur envoie dans `win` : vague, durée, Roi réveillé, soirée et, par
  // vivant, [id, élim., points gagnés, relèves, boss, fois à terre]. Les records
  // personnels restent dans le navigateur (`lyon_zrec`) ; le classement des
  // vagues reste celui du serveur (`arena_zombie`, tableau du portail).
  const ZTITLES = [[0, 'Bouchon raté', 'la horde a eu ta peau'], [3, 'Gone du dimanche', 'on t’a vu courir'],
    [6, 'Gone courageux', 'Gnafron lève son verre'], [10, 'Canut d’acier', 'la place te doit une fière chandelle'],
    [15, 'Gardien de Bellecour', 'Louis XIV te salue'], [20, 'Roi de la Presqu’île', 'on parlera de toi aux Terreaux'],
    [30, 'Légende des traboules', 'les zombies racontent ton nom']];
  const zTitle = (n) => ZTITLES.reduce((t, x) => (n >= x[0] ? x : t), ZTITLES[0]);
  let zrecPrev = null, zrecBeat = {}, zrecWin = null;
  function readZRec() { try { return JSON.parse(localStorage.getItem('lyon_zrec') || '{}') || {}; } catch { return {}; } }
  function saveZombieRecords(win) {
    if (!win?.st || zrecWin === win) return;
    zrecWin = win;
    const me = win.st.find((r) => r[0] === getMyId());
    if (!me) return;
    const cur = { wave: win.zw, kills: me[1], pts: me[2], rev: me[3], boss: me[4], games: 1, roi: win.roi };
    const old = readZRec();
    zrecPrev = old;
    zrecBeat = {};
    const next = { ...old, games: (old.games ?? 0) + 1, roi: (old.roi ?? 0) + (win.roi ? 1 : 0) };
    for (const k of ['wave', 'kills', 'pts', 'rev', 'boss']) {
      if (cur[k] > (old[k] ?? 0)) { next[k] = cur[k]; if ((old.games ?? 0) > 0 && cur[k] > 0) zrecBeat[k] = 1; }
    }
    try { localStorage.setItem('lyon_zrec', JSON.stringify(next)); } catch { /* navigation privée */ }
    if (Object.keys(zrecBeat).length) {
      const names = { wave: 'vague', kills: 'éliminations', pts: 'points', rev: 'relèves', boss: 'boss' };
      ui.toast(`🏆 Nouveau record : ${Object.keys(zrecBeat).map((k) => names[k]).join(', ')} !`);
      audio.reward?.();
    }
  }
  function zombieSummary(win, myId) {
    const [, name, sub] = zTitle(win.zw);
    const me = win.st.find((r) => r[0] === myId);
    const dur = win.dur < 60 ? `${win.dur} s` : `${Math.floor(win.dur / 60)} min ${String(win.dur % 60).padStart(2, '0')}`;
    const mod = ZMODS.find((z) => z.k === win.mod) ?? ZMODS[0];
    const rec = zrecWin === win ? zrecPrev ?? {} : readZRec();
    const badge = (k) => (zrecWin === win && zrecBeat[k] ? ' <i class="zrec">RECORD</i>' : '');
    const best = (k) => (rec[k] && !(zrecWin === win && zrecBeat[k]) ? `<em>record ${rec[k]}</em>` : '');
    // meilleurs de la partie (à plusieurs seulement)
    const top = (i) => win.st.reduce((a, r) => (r[i] > (a?.[i] ?? 0) ? r : a), null);
    const nameOf = (id) => snap.b.find((r) => r[0] === id)?.[1] ?? '?';
    const many = win.st.length > 1;
    const mvpK = many && top(1), mvpR = many && top(3);
    return `<div class="zsum">
      <div class="zsum-t"><small>tenu ${dur} · ${mod.emoji} ${esc(mod.nom)}</small><b>${esc(name)}</b><span>${esc(sub)}</span></div>
      ${me ? `<div class="arena-awards">
        <div><small>VAGUE</small><b>${win.zw}${badge('wave')}</b><span>${best('wave')}</span></div>
        <div><small>ÉLIMINATIONS</small><b>${me[1]}${badge('kills')}</b><span>${best('kills')}</span></div>
        <div><small>POINTS GAGNÉS</small><b>${me[2]}${badge('pts')}</b><span>${best('pts')}</span></div>
        <div><small>RELÈVES · BOSS</small><b>${me[3]} · ${me[4]}${badge('rev') || badge('boss')}</b><span>${me[5] ? `à terre ${me[5]} fois` : 'jamais à terre'}</span></div>
      </div>` : ''}
      ${win.roi ? '<div class="zsum-roi">👑 Le Roi s’est réveillé pendant cette partie</div>' : ''}
      ${mvpK || mvpR ? `<div class="zsum-mvp">${mvpK?.[1] ? `🔫 Plus d’élim. : <b>${esc(nameOf(mvpK[0]))}</b> (${mvpK[1]})` : ''}${mvpR?.[3] ? ` · 🩹 Ange gardien : <b>${esc(nameOf(mvpR[0]))}</b> (${mvpR[3]} relèves)` : ''}</div>` : ''}
    </div>`;
  }

  // --- Équipes, noms, arme imposée -------------------------------------------------
  function applyTeams() {
    const myId = getMyId();
    myTeam = snap.b.find((r) => r[0] === myId)?.[2] ?? -1;
    for (const [id, , team, , , bot] of snap.b) {
      if (id === myId) continue;
      // MODE ZOMBIES : les bots sont des morts-vivants (ni losange ni nom)
      const zomb = snap.mode === 'zombie' && bot === 1;
      remotes.setZombie?.(id, zomb);
      if (zomb) { remotes.setTeam(id, -1, true); continue; }
      const foe = !snap.teams || team !== myTeam;
      // drone-pigeon (série de 3) : les noms des ennemis s'affichent — et on
      // les voit à travers les murs — pendant 12 s
      const ghost = (remotes.perksOf?.(id) ?? 0) & 2; // atout fantôme : pas révélé par le drone
      remotes.setTeam(id, foe ? 0 : 1, foe && (performance.now() > revealUntil || ghost)); // 0 = rouge (ennemi), 1 = bleu (allié)
    }
  }
  let multiN = 0, multiAt = 0;
  const MULTI = [null, null,
    ['Doublé de gone !', 'deux d\'un coup'],
    ['Triplé lyonnais !', 'le bouchon est servi'],
    ['Quadruplette !', 'même Guignol applaudit'],
    ['Mâchon complet !', 'personne ne t\'arrête']];
  let lastKiller = null; // qui m'a tué en dernier (points « Vengeance »)
  let lastVictim = null; // dernier adversaire éliminé par le joueur (doigt d'honneur au doublé)
  const victimAt = new Map(); // adversaire → instant de sa dernière élimination par le joueur
  // ARME SPÉCIALE pour cette vie : 'minigun' (caisse du Gros Caillou, série),
  // 'goldkar' (Kar98k doré de la tour du poste avancé), ou l'arme sortie de
  // la caisse mystère des zombies
  let special = false;
  const specialWeapon = () => (special === 'goldkar' ? 'kar98ks' : special || null);
  // CLASSE : deux armes choisies dans l'arsenal de l'arène. On peut rouvrir
  // le menu à tout moment (touche K, bouton CLASSE), mais le changement ne
  // prend effet qu'à la PROCHAINE MORT (ou au début d'une manche) : pas de
  // changement d'arme en plein duel. Mémorisée (localStorage lyon_class).
  const readClass = () => {
    try {
      const c = JSON.parse(localStorage.getItem('lyon_class') || 'null');
      if (Array.isArray(c) && c.length === 2 && c.every((id) => CLASS_WEAPONS.includes(id)) && c[0] !== c[1]) return c;
    } catch { /* défaut */ }
    return ['ak', 'akimbo'];
  };
  let classPick = readClass();   // choix du menu (appliqué à la prochaine mort)
  let classActive = [...classPick]; // ce que le joueur a en main cette vie
  // KIT : atout, équipement, séries, accessoires et camouflages (lyon_kit)
  const readKit = () => {
    let k = {};
    try { k = JSON.parse(localStorage.getItem('lyon_kit') || '{}') || {}; } catch { /* défaut */ }
    return {
      perk: PERKS[k.perk] ? k.perk : 'mains',
      lt: LETHALS[k.lt] ? k.lt : 'f', tc: TACTICALS[k.tc] ? k.tc : 's',
      st: STREAK_OPTS.map((o, i) => (o[k.st?.[i]] ? k.st[i] : Object.keys(o)[0])),
      att: k.att && typeof k.att === 'object' ? k.att : {},
      camo: k.camo && typeof k.camo === 'object' ? k.camo : {},
    };
  };
  let kitPick = readKit();
  const saveKit = () => { try { localStorage.setItem('lyon_kit', JSON.stringify(kitPick)); } catch { /* plein */ } };
  const wkills = (() => { try { return JSON.parse(localStorage.getItem('lyon_wk') || '{}') || {}; } catch { return {}; } })();
  const killsWith = (id) => wkills[id] ?? 0;
  // L'OR (07/12/2026, demande de Polo) : CHAQUE arme du mur d'armes passe en
  // or après CAMO_UNLOCK.or éliminations faites avec elle — le compte à
  // rebours s'affiche sous l'arme au mur, et on revient la RÉCUPÉRER au poste
  // avancé (fobUi.js : viser l'arme + E). Récupérées : localStorage lyon_gold.
  const goldClaimed = (() => {
    try { const a = JSON.parse(localStorage.getItem('lyon_gold') || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  })();
  // Kar98k doré de la tour : une fois pris dans la session (onglet), tout
  // Kar98k à lunette qu'on a en main reste en or
  let goldKarSession = (() => { try { return sessionStorage.getItem('lyon_goldkar') === '1'; } catch { return false; } })();
  const goldInfo = (id) => ({ n: Math.min(killsWith(id), CAMO_UNLOCK.or), need: CAMO_UNLOCK.or, claimed: goldClaimed.has(id) });
  const refreshRack = () => ctx.arenaFob?.rackProgress?.(goldInfo);
  // Éliminations comptées pour une arme (1 par élimination, GOLD_BONUS par
  // contrat du jour rempli) → déblocages d'accessoires, de camos et de l'or
  function addKills(wid, k = 1) {
    if (!wid || !WEAPONS[wid]) return;
    const prev = killsWith(wid), n = (wkills[wid] = prev + k);
    try { localStorage.setItem('lyon_wk', JSON.stringify(wkills)); } catch { /* plein */ }
    const smith = GUNSMITH_IDS.includes(wid);
    const crossed = (need) => prev < need && n >= need;
    for (const [a, need] of Object.entries(ATT_UNLOCK)) {
      if (smith && crossed(need)) ui.toast(`🔓 ${WEAPONS[wid].nom} : ${ATTACHMENTS[a].emoji} ${ATTACHMENTS[a].nom} débloqué (menu CLASSE)`);
    }
    for (const [c, need] of Object.entries(CAMO_UNLOCK)) {
      if (!crossed(need)) continue;
      if (c === 'or') {
        banner(`<small>${esc(WEAPONS[wid].nom)} · ${need} éliminations</small>🏆 L’or est à toi<small>va le chercher au mur d’armes du poste avancé</small>`, 3200);
        audio?.reward?.();
      } else if (smith) ui.toast(`🎨 ${WEAPONS[wid].nom} : camouflage « ${CAMOS[c].nom} » débloqué`);
    }
    refreshRack();
  }
  // CONTRATS DU JOUR (world/contracts.js) : encart sous le radar
  const contracts = createContracts({ nom: (id) => WEAPONS[id]?.nom ?? id });
  const helmetPop = createHelmetPop(ctx); // tir à la tête : le casque saute
  const contractsEl = root.querySelector('#arena-contracts');
  function renderContracts() {
    const zomb = snap?.mode === 'zombie';
    contractsEl.classList.toggle('hidden', zomb);
    if (zomb) return;
    contractsEl.innerHTML = '<b>📜 Contrats du jour</b>' + contracts.list().map((c) =>
      `<div class="${c.done ? 'done' : ''}"><i>${c.done ? '✓' : c.icon}</i>${esc(c.label)}<em>${c.p}/${c.n}</em></div>`).join('');
  }
  function claimGold(id) {
    if (goldClaimed.has(id) || killsWith(id) < CAMO_UNLOCK.or) return false;
    goldClaimed.add(id);
    try { localStorage.setItem('lyon_gold', JSON.stringify([...goldClaimed])); } catch { /* plein */ }
    kitPick.camo[id] = 'or';
    saveKit();
    applyKit(false); // le camouflage passe tout de suite
    refreshRack();
    return true;
  }
  // Applique le kit (à la mort, en début de manche, en entrant) ; le camouflage
  // est cosmétique : il passe tout de suite
  function applyKit(all = true) {
    const inside = Boolean(ctx.inHiFi);
    const k = kitPick;
    // accessoires réellement débloqués seulement
    const att = {};
    for (const [id, a] of Object.entries(k.att)) {
      att[id] = {};
      for (const key of Object.keys(ATT_UNLOCK)) if (a?.[key] && killsWith(id) >= ATT_UNLOCK[key]) att[id][key] = 1;
    }
    const camo = {};
    for (const [id, c] of Object.entries(k.camo)) {
      if (CAMO_UNLOCK[c] && killsWith(id) >= CAMO_UNLOCK[c] && (c !== 'or' || goldClaimed.has(id))) camo[id] = c;
    }
    if (goldKarSession) camo.kar98ks = 'or'; // (et plus jamais perdu à une nouvelle manche)
    if (!all) { weapon.setKit({ ...(weapon._kit ?? {}), camo }); return; }
    const kit = inside ? { perk: k.perk, att, camo } : { perk: null, att: {}, camo };
    weapon._kit = kit;
    weapon.setKit(kit);
    ctx.setNadeKit?.({ lt: k.lt, tc: k.tc });
    state.perkBits = inside ? (k.perk === 'pied' ? 1 : 0) | (k.perk === 'fantome' ? 2 : 0) : 0;
    if (inside) net.send({ t: 'akit', pk: k.perk, st: k.st });
  }
  function applyLoadout() {
    const mode = ctx.inHiFi && snap ? snap.mode : null;
    const fixed = mode === 'sniper' || mode === 'couteau' || mode === 'course' || mode === 'gunfight';
    if (fixed || !mode) special = false;
    // course à l'armement : l'arme suit mon nombre d'éliminations
    const rung = mode === 'course' ? Math.min(snap.b.find((r) => r[0] === getMyId())?.[3] ?? 0, GUN_LADDER.length - 1) : 0;
    const gfw = mode === 'gunfight' ? snap.gf?.w ?? 'ak' : null;
    const want = !mode ? null : `${mode}|${fixed ? `${rung}${gfw ?? ''}${snap.gf?.n ?? ''}` : classActive.join('+')}|${special || ''}`;
    if (want === loadoutMode) return;
    const stepUp = mode === 'course' && loadoutMode?.startsWith('course|') && rung > 0;
    loadoutMode = want;
    weapon.setLoadout(null); // repart toujours de l'arsenal du joueur
    if (!mode) return;
    if (mode === 'course') {
      const id = GUN_LADDER[rung][0];
      weapon.setLoadout([id]);
      if (stepUp) {
        const last = rung === GUN_LADDER.length - 1;
        banner(`<small>arme ${rung + 1}/${GUN_LADDER.length}</small>${WEAPONS[id]?.emoji ?? ''} ${esc(WEAPONS[id]?.nom ?? id)}<small>${last ? 'une élimination au couteau et la manche est à toi' : 'élimine pour passer à la suivante'}</small>`, 1900);
        audio?.reward?.();
      }
    } else if (mode === 'gunfight') weapon.setLoadout([gfw]);
    else if (mode === 'sniper') weapon.setLoadout(['sniper']);
    else if (mode === 'couteau') weapon.setLoadout(['couteau']);
    else {
      let l = special ? [specialWeapon(), ...classActive.filter((id) => id !== specialWeapon())] : classActive;
      // démolition : le bazooka en plus de sa classe (world/demolition.js)
      if (mode === 'demolition' && !l.includes('bazooka')) l = [...l, 'bazooka'];
      weapon.setLoadout(l);
    }
    weapon.toggle?.(true);
  }
  net.on('death', (msg) => {
    if (msg.id !== getMyId()) return;
    special = false;
    classActive = [...classPick]; // la nouvelle classe arrive avec la réapparition
    applyKit();
    applyLoadout();
    if (msg.sp?.out && ctx.inHiFi) {
      if (snap?.mode === 'zombie') {
        const mates = snap.b.some((r) => !r[5] && r[0] !== getMyId() && !r[9]);
        banner(mates ? '<small>les zombies t’ont eu</small>À terre<small>tu reviens à la prochaine vague — si tes potes tiennent</small>'
          : '<small>les zombies t’ont eu</small>Fin de partie<small>la horde garde la place</small>', 3200);
      }
      else banner('<small>gunfight</small>Éliminé<small>tu regardes la fin de la manche depuis les toits</small>', 3200);
    }
  });

  // --- Menu des classes ---------------------------------------------------------
  const classEl = document.createElement('div');
  classEl.className = 'overlay hidden';
  classEl.id = 'arena-class';
  document.body.appendChild(classEl);
  const classBtn = document.createElement('button');
  classBtn.id = 'arena-class-btn';
  classBtn.type = 'button';
  classBtn.textContent = 'CLASSE';
  root.appendChild(classBtn);
  function renderClass() {
    const col = (slot, titre) => `<div class="cls-col"><h3>${titre}</h3>${CLASS_WEAPONS.map((id) => {
      const w = WEAPONS[id];
      const taken = classPick[1 - slot] === id;
      return `<button type="button" data-slot="${slot}" data-id="${id}" class="${classPick[slot] === id ? 'on' : ''}" ${taken ? 'disabled' : ''}>
        <b>${w.emoji} ${esc(w.nom)}</b><small>${w.melee ? `mêlée · ${w.dmg} dégâts · allonge ${w.range} m` : `${w.dmg} dégâts · ${Math.round(60 / w.fire)} coups/min · ${w.mag} balles`} · ${killsWith(id)} élim.${goldClaimed.has(id) ? ' · 🏆' : ''}</small></button>`;
    }).join('')}</div>`;
    // choix « une carte parmi » : atout, équipement, séries
    const pick = (group, value, [emoji, nom, desc], on) =>
      `<button type="button" class="${on ? 'on' : ''}" data-g="${group}" data-v="${value}"><b>${emoji} ${esc(nom)}</b><small>${esc(desc)}</small></button>`;
    const perks = Object.entries(PERKS).map(([k, v]) => pick('perk', k, v, kitPick.perk === k)).join('');
    const lethal = Object.entries(LETHALS).map(([k, v]) => pick('lt', k, v, kitPick.lt === k)).join('');
    const tact = Object.entries(TACTICALS).map(([k, v]) => pick('tc', k, v, kitPick.tc === k)).join('');
    const streaks = STREAK_OPTS.map((o, i) => `<div class="cls-tier"><i>${[3, 5, 7][i]}</i>${Object.entries(o).map(([k, v]) => pick(`st${i}`, k, v, kitPick.st[i] === k)).join('')}</div>`).join('');
    // ARMURIER : pour chacune des deux armes de la classe
    const smith = classPick.filter((id) => GUNSMITH_IDS.includes(id)).map((id) => {
      const n = killsWith(id);
      const a = kitPick.att[id] ?? {};
      const atts = Object.entries(ATTACHMENTS).map(([k, v]) => {
        const need = ATT_UNLOCK[k], ok = n >= need;
        return `<button type="button" class="${a[k] && ok ? 'on' : ''}" data-att="${k}" data-w="${id}" ${ok ? '' : 'disabled'}>
          <b>${v.emoji} ${esc(v.nom)}</b><small>${ok ? (a[k] ? 'monté' : 'disponible') : `🔒 ${need} élim. (${n})`}</small></button>`;
      }).join('');
      const camos = [['', { nom: 'D’origine' }], ...Object.entries(CAMOS).filter(([, v]) => v.menu !== false)].map(([k, v]) => {
        const need = CAMO_UNLOCK[k] ?? 0, reached = n >= need;
        // l'or se RÉCUPÈRE au mur d'armes du poste avancé
        const ok = reached && (k !== 'or' || goldClaimed.has(id));
        const cur = (kitPick.camo[id] ?? '') === k;
        const sw = k ? `<span class="sw" style="background:#${new THREE.Color(v.color).getHexString()}"></span>` : '';
        const lock = !reached ? `🔒 ${need}` : !ok ? '🏆 au poste avancé' : '';
        return `<button type="button" class="camo ${cur ? 'on' : ''}" data-camo="${k}" data-w="${id}" ${ok ? '' : 'disabled'}>${sw}${esc(v.nom)}<small>${lock}</small></button>`;
      }).join('');
      return `<div class="cls-smith"><h4>${WEAPONS[id].emoji} ${esc(WEAPONS[id].nom)} <small>${n} élimination${n > 1 ? 's' : ''}</small></h4>
        <div class="cls-row">${atts}</div><div class="cls-row camos">${camos}</div></div>`;
    }).join('') || '<p class="cls-note">Choisis un fusil ou une mitraillette pour l’équiper.</p>';
    const pending = classPick.join() !== classActive.join();
    classEl.innerHTML = `<div class="panel cls-panel"><h2>Ta classe</h2>
      <p class="cls-note">${pending ? '⏳ Changement pris en compte à ta <b>prochaine mort</b>.' : 'Armes, atout, équipement et séries : appliqués à ta prochaine apparition.'}</p>
      <h3 class="cls-h">📜 Contrats du jour <small>(+${GOLD_BONUS} élim. vers l’or chacun)</small></h3>
      <div class="cls-contracts">${contracts.list().map((c) => `<div class="${c.done ? 'done' : ''}">${c.done ? '✅' : c.icon} ${esc(c.label)} <b>${c.p}/${c.n}</b></div>`).join('')}</div>
      <div class="cls-cols">${col(0, 'Arme principale')}${col(1, 'Arme secondaire')}</div>
      <h3 class="cls-h">Atout</h3><div class="cls-row">${perks}</div>
      <h3 class="cls-h">Équipement</h3><div class="cls-row">${lethal}${tact}</div>
      <h3 class="cls-h">Séries d’éliminations</h3><div class="cls-streaks">${streaks}<div class="cls-tier"><i>25</i><span class="cls-frappe">🚀 Frappe des Monts d’Or <small>la manche est à toi</small></span></div></div>
      <h3 class="cls-h">Armurier</h3>${smith}
      <button type="button" id="cls-close">Fermer</button></div>`;
    classEl.querySelectorAll('button[data-id]').forEach((b) => {
      b.onclick = () => {
        classPick[Number(b.dataset.slot)] = b.dataset.id;
        try { localStorage.setItem('lyon_class', JSON.stringify(classPick)); } catch { /* plein */ }
        renderClass();
      };
    });
    classEl.querySelectorAll('button[data-g]').forEach((b) => {
      b.onclick = () => {
        const g = b.dataset.g;
        if (g.startsWith('st')) kitPick.st[Number(g.slice(2))] = b.dataset.v;
        else kitPick[g] = b.dataset.v;
        saveKit();
        renderClass();
      };
    });
    classEl.querySelectorAll('button[data-att]').forEach((b) => {
      b.onclick = () => {
        const w = b.dataset.w;
        kitPick.att[w] = { ...(kitPick.att[w] ?? {}) };
        kitPick.att[w][b.dataset.att] = kitPick.att[w][b.dataset.att] ? 0 : 1;
        saveKit();
        renderClass();
      };
    });
    classEl.querySelectorAll('button[data-camo]').forEach((b) => {
      b.onclick = () => {
        kitPick.camo[b.dataset.w] = b.dataset.camo || undefined;
        saveKit();
        applyKit(false); // le camouflage passe tout de suite
        renderClass();
      };
    });
    classEl.querySelector('#cls-close').onclick = () => toggleClass(false);
  }
  function toggleClass(show) {
    if (show && ctx.inHiFi) {
      renderClass();
      classEl.classList.remove('hidden');
      state.overlayOpen = true;
      document.exitPointerLock?.();
    } else if (!classEl.classList.contains('hidden')) {
      classEl.classList.add('hidden');
      state.overlayOpen = false;
    }
  }
  classEl.addEventListener('click', (e) => { if (e.target === classEl) toggleClass(false); });
  classBtn.addEventListener('click', () => toggleClass(classEl.classList.contains('hidden')));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') toggleClass(false);
    if (e.code === 'KeyK' && ctx.inHiFi && !state.killcam && (!state.overlayOpen || !classEl.classList.contains('hidden'))) toggleClass(classEl.classList.contains('hidden'));
  });

  // --- Drapeaux (capture) ---------------------------------------------------------
  const flags = BASES.map((b, t) => {
    const color = 0xffffff;
    const base = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.5, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.set(OX + b.x, 0.09, b.z);
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 6), new THREE.MeshLambertMaterial({ color: 0xd9d9d9 }));
    pole.position.y = 1.6;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8, 6, 1), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    cloth.position.set(0.67, 2.75, 0);
    g.add(pole, cloth);
    g.position.copy(base.position);
    for (const o of [base, pole, cloth]) o.userData.noShadow = true;
    base.visible = g.visible = false;
    ctx.scene.add(base, g);
    return { base, g, cloth, target: new THREE.Vector3().copy(base.position) };
  });
  function updateFlags(dt) {
    const on = Boolean(ctx.inHiFi && snap?.f);
    const t = performance.now() / 1000;
    flags.forEach((fl, i) => {
      fl.base.visible = fl.g.visible = on;
      if (!on) return;
      const hex = isAlly(i) ? 0x2f76f0 : 0xe23a2e; // le sien en bleu, l'autre en rouge
      fl.base.material.color.setHex(hex);
      fl.cloth.material.color.setHex(hex);
      const [st, x, z, by] = snap.f[i];
      let y = 0.05;
      if (st === 1 && by) {
        // porté : suit le porteur image par image (sur son dos)
        const p = by === getMyId() ? controls.position : remotes.getPos(by);
        if (p) { fl.target.set(p.x, p.y + 0.15, p.z); y = null; }
      }
      if (y != null) fl.target.set(OX + x, y, z);
      fl.g.position.lerp(fl.target, Math.min(1, dt * 14));
      // l'étoffe ondule (6 colonnes de sommets)
      const pos = fl.cloth.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const u = (pos.getX(k) + 0.65) / 1.3;
        pos.setZ(k, Math.sin(t * 5 + u * 5 + i) * 0.12 * u);
      }
      pos.needsUpdate = true;
      fl.g.rotation.y = Math.sin(t * 0.7 + i) * 0.25;
    });
  }

  // --- Zone à tenir : cercle au sol + voile lumineux, à la couleur de qui la tient ---
  const zoneMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const zoneWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3.2, 40, 1, true), zoneMat);
  const zoneRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
  }));
  zoneRing.rotation.x = -Math.PI / 2;
  for (const o of [zoneWall, zoneRing]) { o.visible = false; o.userData.noShadow = true; ctx.scene.add(o); }
  function updateZone() {
    const on = Boolean(ctx.inHiFi && snap?.z && snap.st === 'play');
    zoneWall.visible = zoneRing.visible = on;
    if (!on) return;
    const [x, z, r, owner] = snap.z;
    zoneWall.position.set(OX + x, 1.65, z);
    zoneWall.scale.set(r, 1, r);
    zoneRing.position.set(OX + x, 0.1, z);
    zoneRing.scale.set(r, r, 1);
    const hex = owner === 2 ? 0xf0b648 : owner < 0 ? 0xffffff : isAlly(owner) ? 0x2f76f0 : 0xe23a2e;
    zoneMat.color.setHex(hex);
    zoneRing.material.color.setHex(hex);
    zoneMat.opacity = 0.16 + 0.06 * Math.sin(performance.now() / 300);
  }

  // --- RADAR (coin haut gauche) : toi au centre, le haut = là où tu regardes.
  // Alliés toujours visibles ; un ennemi n'apparaît que 2,5 s après avoir
  // tiré (ou pendant le drone-pigeon). Rosettes libres, drapeaux et zone
  // y figurent aussi. Redessiné 8 fois par seconde sur un petit canvas.
  const radarEl = $('#arena-radar');
  const rg = radarEl.getContext('2d');
  const RADAR_M = 48; // portée en mètres
  const firedAt = new Map(); // id → instant du dernier tir
  net.on('shot', (msg) => {
    if (!ctx.inHiFi || !snap || !msg.a || msg.s) return; // (silencieux : pas de point rouge)
    // le tireur = le combattant le plus proche de l'origine du tir
    let best = null, bd = 9;
    for (const r of snap.b) {
      const p = r[0] === getMyId() ? null : remotes.getPos(r[0]);
      if (!p) continue;
      const d = (p.x - msg.a[0]) ** 2 + (p.z - msg.a[2]) ** 2;
      if (d < bd) { bd = d; best = r[0]; }
    }
    if (best) firedAt.set(best, performance.now());
  });
  let radarAt = 0;
  function drawRadar(now) {
    const on = Boolean(ctx.inHiFi && snap);
    radarEl.classList.toggle('hidden', !on);
    if (!on || now < radarAt) return;
    radarAt = now + 125;
    const S = 264, C = S / 2, k = (C - 10) / RADAR_M;
    const me = controls.position, yaw = controls.yaw;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    // monde → radar (le regard, −z tourné de yaw, pointe vers le haut)
    const put = (x, z) => {
      const dx = x - me.x, dz = z - me.z;
      const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs;
      let px = rx * k, py = rz * k;
      const d = Math.hypot(px, py), lim = C - 12;
      const out = d > lim;
      if (out) { px *= lim / d; py *= lim / d; }
      return [C + px, C + py, out];
    };
    rg.clearRect(0, 0, S, S);
    rg.save();
    rg.beginPath(); rg.arc(C, C, C - 4, 0, Math.PI * 2);
    rg.fillStyle = 'rgba(10, 16, 20, 0.55)'; rg.fill();
    rg.lineWidth = 3; rg.strokeStyle = 'rgba(238, 241, 238, 0.45)'; rg.stroke();
    rg.clip();
    rg.lineWidth = 1; rg.strokeStyle = 'rgba(238, 241, 238, 0.14)';
    for (const r of [0.33, 0.66]) { rg.beginPath(); rg.arc(C, C, (C - 4) * r, 0, Math.PI * 2); rg.stroke(); }
    // conteneurs et obstacles en gris (plan de l'arène)
    rg.fillStyle = 'rgba(200, 206, 210, 0.2)';
    for (const b of radarBoxes) {
      const [ax, ay] = put(OX + b.x0, b.z0), [bx, by] = put(OX + b.x1, b.z0), [cx2, cy2] = put(OX + b.x1, b.z1), [dx2, dy2] = put(OX + b.x0, b.z1);
      rg.beginPath(); rg.moveTo(ax, ay); rg.lineTo(bx, by); rg.lineTo(cx2, cy2); rg.lineTo(dx2, dy2); rg.closePath(); rg.fill();
    }
    if (snap.z && snap.st === 'play') {
      const [zx, zy] = put(OX + snap.z[0], snap.z[1]);
      rg.beginPath(); rg.arc(zx, zy, snap.z[2] * k, 0, Math.PI * 2);
      rg.strokeStyle = '#f0b648'; rg.lineWidth = 3; rg.stroke();
    }
    if (snap.dom) {
      rg.font = '900 15px Arial'; rg.textAlign = 'center'; rg.textBaseline = 'middle';
      snap.dom.forEach((d, i) => {
        const [px, py] = put(OX + d[0], d[1]);
        rg.fillStyle = d[2] < 0 ? 'rgba(220,224,220,0.85)' : isAlly(d[2]) ? ALLY_CSS : FOE_CSS;
        rg.beginPath(); rg.arc(px, py, 10, 0, Math.PI * 2); rg.fill();
        rg.fillStyle = '#0c0e11'; rg.fillText('ABC'[i], px, py + 1);
      });
    }
    if (snap.q) {
      for (const [, x, z, vt] of snap.q) {
        const [px, py, out] = put(OX + x, z);
        if (out) continue;
        rg.fillStyle = isAlly(vt) ? ALLY_CSS : '#f0b648';
        rg.beginPath(); rg.arc(px, py, 4, 0, Math.PI * 2); rg.fill();
      }
    }
    if (snap.m) {
      rg.fillStyle = '#35d06a';
      MEDS.forEach(([x, z], i) => {
        if (snap.m[i] !== 1) return;
        const [px, py] = put(OX + x, z);
        rg.fillRect(px - 7, py - 2.5, 14, 5); rg.fillRect(px - 2.5, py - 7, 5, 14);
      });
    }
    if (snap.x) {
      rg.fillStyle = '#ff6a3d';
      FUTS.forEach(([x, z], i) => {
        if (snap.x[i] !== 1) return;
        const [px, py, out] = put(OX + x, z);
        if (!out) { rg.beginPath(); rg.arc(px, py, 3.5, 0, Math.PI * 2); rg.fill(); }
      });
    }
    if (snap.c === 1) {
      const [px, py] = put(OX + CRATE.x, CRATE.z);
      rg.fillStyle = '#ffc94a';
      rg.fillRect(px - 7, py - 7, 14, 14);
    }
    if (snap.f) {
      snap.f.forEach((f, team) => {
        const [px, py] = put(OX + f[1], f[2]);
        rg.fillStyle = isAlly(team) ? ALLY_CSS : FOE_CSS;
        rg.beginPath(); rg.moveTo(px - 5, py + 9); rg.lineTo(px - 5, py - 10); rg.lineTo(px + 10, py - 4); rg.lineTo(px - 2, py + 1); rg.lineTo(px - 2, py + 9); rg.closePath(); rg.fill();
      });
    }
    const reveal = now < revealUntil;
    for (const r of snap.b) {
      if (r[0] === getMyId()) continue;
      const p = remotes.getPos(r[0]);
      if (!p) continue;
      const ally = isAlly(r[2]);
      const shot = now - (firedAt.get(r[0]) ?? -1e9);
      const ghost = (remotes.perksOf?.(r[0]) ?? 0) & 2;
      const pinged = (pingedUntil.get(r[0]) ?? 0) > now;
      const zomb = snap.mode === 'zombie' && r[5] === 1;
      if (zomb && p.y < -20) continue; // (pas encore sorti de sa porte)
      if (!ally && !zomb && !(reveal && !ghost) && !pinged && shot > 2500) continue;
      const [px, py, out] = put(p.x, p.z);
      rg.globalAlpha = ally || zomb || pinged || (reveal && !ghost) ? 1 : Math.max(0.25, 1 - shot / 2500);
      rg.fillStyle = zomb ? '#8fe36a' : ally ? ALLY_CSS : FOE_CSS;
      rg.beginPath(); rg.arc(px, py, out ? 4.5 : 7, 0, Math.PI * 2); rg.fill();
      rg.globalAlpha = 1;
    }
    rg.restore();
    // toi : flèche vers le haut
    rg.fillStyle = '#eef1ee';
    rg.beginPath(); rg.moveTo(C, C - 11); rg.lineTo(C + 8, C + 8); rg.lineTo(C, C + 3); rg.lineTo(C - 8, C + 8); rg.closePath(); rg.fill();
  }

  // --- ÉLIMINATION CONFIRMÉE : quenelles lâchées par les vaincus -------------------
  // dorée = celle d'un adversaire (point pour ton équipe), bleue = celle d'un
  // allié (la ramasser prive l'adversaire du point). Réserve de maillages.
  const tagGeo = new THREE.CapsuleGeometry(0.12, 0.32, 4, 10);
  tagGeo.rotateZ(Math.PI / 2);
  const tagMats = [
    new THREE.MeshBasicMaterial({ color: 0xf0b648 }),
    new THREE.MeshBasicMaterial({ color: 0x5b9bff }),
  ];
  const tagHaloMat = [0xf0b648, 0x5b9bff].map((c) => new THREE.MeshBasicMaterial({
    color: c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  const tagRingGeo = new THREE.RingGeometry(0.45, 0.6, 20);
  tagRingGeo.rotateX(-Math.PI / 2);
  const tagPool = [];
  function updateTags(now) {
    const list = ctx.inHiFi && snap?.q && snap.st === 'play' ? snap.q : [];
    while (tagPool.length < list.length) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(tagGeo, tagMats[0]);
      const ring = new THREE.Mesh(tagRingGeo, tagHaloMat[0]);
      ring.position.y = -0.62;
      g.add(body, ring);
      g.userData = { body, ring };
      g.traverse((o) => { o.userData.noShadow = true; });
      ctx.scene.add(g);
      tagPool.push(g);
    }
    tagPool.forEach((g, i) => {
      const t = list[i];
      g.visible = Boolean(t);
      if (!t) return;
      const mine = isAlly(t[3]) ? 1 : 0;
      g.userData.body.material = tagMats[mine];
      g.userData.ring.material = tagHaloMat[mine];
      g.position.set(OX + t[1], 0.75 + 0.1 * Math.sin(now / 300 + i), t[2]);
      g.rotation.y = now / 600 + i;
    });
  }

  // --- DOMINATION : trois anneaux A, B, C à la couleur de qui les tient --------------
  const letterTex = (L) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.font = '900 96px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(L, 64, 70);
    g.fillStyle = '#ffffff'; g.fillText(L, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const domFx = ['A', 'B', 'C'].map((L) => {
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(new THREE.RingGeometry(DOM_R - 0.25, DOM_R, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    const fillMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(DOM_R - 0.25, 48), fillMat);
    fill.rotation.x = -Math.PI / 2;
    const wallMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(DOM_R, DOM_R, 2.4, 48, 1, true), wallMat);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTex(L), depthTest: false, transparent: true }));
    sign.scale.setScalar(1.6);
    sign.renderOrder = 6;
    for (const o of [ring, fill, wall, sign]) { o.visible = false; o.userData.noShadow = true; ctx.scene.add(o); }
    return { ring, fill, wall, sign, ringMat, fillMat, wallMat };
  });
  function updateDom(now) {
    const on = Boolean(ctx.inHiFi && snap?.dom && snap.st === 'play');
    domFx.forEach((f, i) => {
      for (const o of [f.ring, f.fill, f.wall, f.sign]) o.visible = on;
      if (!on) return;
      const [x, z, owner, prog] = snap.dom[i];
      const hex = owner < 0 ? 0xdfe3df : isAlly(owner) ? 0x2f76f0 : 0xe23a2e;
      f.ring.position.set(OX + x, 0.11, z);
      f.fill.position.set(OX + x, 0.1, z);
      f.wall.position.set(OX + x, 1.2, z);
      f.sign.position.set(OX + x, 4.2 + 0.15 * Math.sin(now / 400 + i), z);
      f.ringMat.color.setHex(hex);
      f.wallMat.color.setHex(hex);
      // jauge de prise : le disque se remplit à la couleur de l'équipe qui prend
      const p = Math.abs(prog) / 100;
      const taker = prog < 0 ? 0 : 1;
      f.fillMat.color.setHex(p > 0.02 ? (isAlly(taker) ? 0x2f76f0 : 0xe23a2e) : hex);
      f.fill.scale.setScalar(Math.max(0.02, owner >= 0 ? 1 : p));
      f.wallMat.opacity = 0.1 + 0.05 * Math.sin(now / 300 + i);
    });
  }

  // --- MARQUAGE (ping) : touche H / bouton 📍 — un ennemi visé ou un endroit ----------
  const pingedUntil = new Map(); // id ennemi → marqué jusqu'à (radar compris)
  const pings = []; // { el, p: Vector3, tid, until, enemy }
  const pingLayer = document.createElement('div');
  pingLayer.id = 'arena-pings';
  root.appendChild(pingLayer);
  const _pv = new THREE.Vector3(), _pd = new THREE.Vector3(), _pc = new THREE.Vector3();
  function sendPing() {
    if (!ctx.inHiFi || !snap || state.overlayOpen || state.killcam) return;
    const cam = ctx.camera;
    cam.getWorldPosition(_pc);
    cam.getWorldDirection(_pd);
    // ennemi le plus proche du réticule (moins de 4°), visible
    let tid = null, best = 0.07;
    for (const r of snap.b) {
      if (r[0] === getMyId() || isAlly(r[2])) continue;
      if ((remotes.perksOf?.(r[0]) ?? 0) & 2) continue; // fantôme : impossible à marquer
      const p = remotes.getPos(r[0]);
      if (!p) continue;
      _pv.set(p.x, p.y + 1.2, p.z).sub(_pc);
      const d = _pv.length();
      const ang = Math.acos(Math.min(1, _pv.dot(_pd) / d));
      if (ang > best || d > 120) continue;
      if (ctx.worldHit && ctx.worldHit(_pc, _pv.clone().normalize(), d) < d - 0.5) continue;
      best = ang; tid = r[0];
    }
    let pt;
    if (tid) {
      const p = remotes.getPos(tid);
      pt = [p.x, p.y + 1.2, p.z];
    } else {
      const d = ctx.worldHit ? Math.min(80, ctx.worldHit(_pc, _pd, 80)) : 30;
      _pv.copy(_pc).addScaledVector(_pd, d);
      pt = [_pv.x, Math.max(0.3, _pv.y), _pv.z];
    }
    net.send({ t: 'ping', p: pt.map((v) => Math.round(v * 10) / 10), tid });
  }
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyH' && ctx.inHiFi && !e.repeat) sendPing();
  });
  net.on('apin', (msg) => {
    if (!ctx.inHiFi) return;
    const enemy = Boolean(msg.tid);
    const el = document.createElement('div');
    el.className = `ping ${enemy ? 'enemy' : ''}`;
    el.innerHTML = `<i></i><b>${enemy ? 'ENNEMI' : 'ICI'}</b><small></small>`;
    pingLayer.appendChild(el);
    const until = performance.now() + (enemy ? 5000 : 7000);
    if (enemy) pingedUntil.set(msg.tid, until);
    pings.push({ el, p: new THREE.Vector3(...msg.p), tid: msg.tid, until });
    while (pings.length > 6) pings.shift().el.remove();
    audio?.ping?.(enemy);
    if (msg.by !== getMyId()) feed(`📍 ${esc(msg.name)} a marqué ${enemy ? 'un ennemi' : 'un endroit'}`);
  });
  function updatePings(now) {
    const cam = ctx.camera;
    for (let i = pings.length - 1; i >= 0; i--) {
      const pg = pings[i];
      if (now > pg.until || !ctx.inHiFi) { pg.el.remove(); pings.splice(i, 1); continue; }
      if (pg.tid) { const p = remotes.getPos(pg.tid); if (p) pg.p.set(p.x, p.y + 2.1, p.z); }
      _pv.copy(pg.p).project(cam);
      const behind = _pv.z > 1;
      const x = Math.max(0.03, Math.min(0.97, (behind ? -_pv.x : _pv.x) * 0.5 + 0.5));
      const y = behind ? 0.9 : Math.max(0.05, Math.min(0.92, -_pv.y * 0.5 + 0.5));
      pg.el.style.transform = `translate(${(x * 100).toFixed(2)}vw, ${(y * 100).toFixed(2)}vh)`;
      pg.el.style.opacity = Math.min(1, (pg.until - now) / 600).toFixed(2);
      pg.el.querySelector('small').textContent = `${Math.round(pg.p.distanceTo(controls.position))} m`;
    }
  }

  // --- Rosettes de soin : caisse blanche à croix verte qui tourne, halo additif ---
  const medGeo = new THREE.BoxGeometry(0.62, 0.42, 0.42);
  const medMat = new THREE.MeshLambertMaterial({ color: 0xf2f0e8 });
  const crossMat = new THREE.MeshBasicMaterial({ color: 0x35d06a });
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x35d06a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const meds = MEDS.map(([x, z]) => {
    const g = new THREE.Group();
    g.name = 'rosette';
    const caisse = new THREE.Mesh(medGeo, medMat);
    g.add(caisse);
    for (const [w, h] of [[0.3, 0.1], [0.1, 0.3]]) {
      for (const sz of [-1, 1]) {
        const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), crossMat);
        c.position.z = sz * 0.212;
        if (sz < 0) c.rotation.y = Math.PI;
        g.add(c);
      }
    }
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 24), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(OX + x, 0.09, z);
    halo.userData.noShadow = true;
    g.position.set(OX + x, 0.75, z);
    g.visible = halo.visible = false;
    ctx.scene.add(g, halo);
    return { g, halo, gone: 0 };
  });
  function updateMeds(now) {
    const on = Boolean(ctx.inHiFi && snap?.m && snap.st === 'play');
    meds.forEach((m, i) => {
      // `gone` : ramassage annoncé à l'instant, sans attendre l'instantané (1/s)
      const vis = on && snap.m[i] === 1 && now > m.gone;
      m.g.visible = m.halo.visible = vis;
      if (!vis) return;
      m.g.rotation.y = now / 700 + i;
      m.g.position.y = 0.75 + 0.08 * Math.sin(now / 420 + i);
    });
    haloMat.opacity = 0.28 + 0.12 * Math.sin(now / 300);
  }

  // --- Caisse du Gros Caillou : caisse militaire + colonne de lumière dorée ---
  const crateG = new THREE.Group();
  crateG.name = 'caisse-gros-caillou';
  {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 0.7), new THREE.MeshLambertMaterial({ color: 0x4d5a36 }));
    body.position.y = 0.3;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.76), new THREE.MeshLambertMaterial({ color: 0x3c472a }));
    lid.position.y = 0.65;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.12, 0.72), new THREE.MeshBasicMaterial({ color: 0xe2b01f }));
    band.position.y = 0.34;
    crateG.add(body, lid, band);
  }
  const crateBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 14, 16, 1, true), new THREE.MeshBasicMaterial({
    color: 0xffc94a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  crateBeam.position.y = 7;
  crateBeam.userData.noShadow = true;
  crateG.add(crateBeam);
  crateG.position.set(OX + CRATE.x, ARENA.GROUND, CRATE.z);
  crateG.visible = false;
  ctx.scene.add(crateG);
  let crateGone = 0, crateWas = false;
  function updateCrate(now) {
    const on = Boolean(ctx.inHiFi && snap?.c === 1 && snap.st === 'play' && now > crateGone);
    crateG.visible = on;
    if (on && !crateWas) { feed('🔫 La caisse du Gros Caillou est arrivée au pied de la statue !'); audio?.announce?.('Caisse au centre'); }
    crateWas = on;
    if (on) crateBeam.material.opacity = 0.16 + 0.08 * Math.sin(now / 260);
  }

  // --- Bases au sol : bleu = la tienne, rouge = celle d'en face (modes par équipes) ---
  const baseMats = BASES.map(() => new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }));
  const basePads = BASES.map((b, i) => {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(11, 26), baseMats[i]);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(OX + b.x, 0.07, b.z);
    pad.visible = false;
    pad.userData.noShadow = true;
    ctx.scene.add(pad);
    return pad;
  });
  function updateBases() {
    const on = Boolean(ctx.inHiFi && snap?.teams && myTeam >= 0);
    basePads.forEach((pad, i) => {
      pad.visible = on;
      if (on) baseMats[i].color.setHex(isAlly(i) ? 0x2f76f0 : 0xe23a2e);
    });
  }

  // --- Tableau des meilleurs, au-dessus du portail ---------------------------------
  const lbCanvas = document.createElement('canvas');
  lbCanvas.width = 1024; lbCanvas.height = 512;
  const lbTex = new THREE.CanvasTexture(lbCanvas);
  lbTex.colorSpace = THREE.SRGBColorSpace;
  lbTex.anisotropy = 4;
  {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({ map: lbTex }));
    board.position.set(OX + PORTAL.x, 8.6, PORTAL.z + 0.3);
    board.rotation.y = Math.PI; // face à la place
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.4, 4.4, 0.2), new THREE.MeshLambertMaterial({ color: 0x1d2025 }));
    frame.position.set(OX + PORTAL.x, 8.6, PORTAL.z + 0.42);
    const legs = [-3.6, 3.6].map((dx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.4, 8), new THREE.MeshLambertMaterial({ color: 0x3a3f47 }));
      leg.position.set(OX + PORTAL.x + dx, 3.2, PORTAL.z + 0.45);
      return leg;
    });
    board.userData.noShadow = true;
    ctx.scene.add(board, frame, ...legs);
  }
  function drawTop() {
    const g = lbCanvas.getContext('2d');
    const W = lbCanvas.width, H = lbCanvas.height;
    g.fillStyle = '#0c0e11';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#f0b648';
    g.fillRect(0, 0, W, 10);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = '700 34px "Arial Narrow", Arial, sans-serif';
    g.fillStyle = 'rgba(238,241,238,0.65)';
    g.fillText('LES MEILLEURS GONES', 36, 48);
    g.font = '900 70px "Arial Narrow", Arial, sans-serif';
    g.fillStyle = '#f0b648';
    g.fillText((MODE_LABELS[top.mode] ?? '').toUpperCase(), 34, 116, W - 68);
    g.fillStyle = 'rgba(238,241,238,0.25)';
    g.fillRect(36, 160, W - 72, 3);
    const rows = top.rows.slice(0, 5);
    if (!rows.length) {
      g.font = '700 54px "Arial Narrow", Arial, sans-serif';
      g.fillStyle = 'rgba(238,241,238,0.8)';
      g.fillText('La place est à prendre !', 36, 300);
    }
    rows.forEach(([name, score], i) => {
      const y = 204 + i * 62;
      g.font = '900 54px "Arial Narrow", Arial, sans-serif';
      g.fillStyle = i === 0 ? '#f0b648' : 'rgba(238,241,238,0.5)';
      g.textAlign = 'left';
      g.fillText(String(i + 1), 40, y);
      g.fillStyle = i === 0 ? '#ffffff' : '#dfe3df';
      g.fillText(String(name).slice(0, 16), 110, y);
      g.textAlign = 'right';
      g.fillStyle = '#f0b648';
      g.fillText(String(score), W - 44, y);
    });
    lbTex.needsUpdate = true;
  }
  drawTop();

  // --- Console de match --------------------------------------------------------------
  const overlay = document.createElement('div');
  overlay.className = 'overlay hidden';
  overlay.id = 'arena-console';
  document.body.appendChild(overlay);
  const form = { mode: 'ffa', bots: 4, diff: 1, chain: 'rotation' };
  function renderConsole() {
    const opt = (key, value, label) =>
      `<button type="button" class="${form[key] === value ? 'on' : ''}" data-k="${key}" data-v="${value}">${label}</button>`;
    overlay.innerHTML = `
      <div class="panel" id="arena-console-panel">
        <h2>🎮 Console de match</h2>
        <p class="sub">Les réglages valent pour tous les gones de l'arène. Un joueur qui arrive prend la place d'un bot.</p>
        <label>Mode de jeu</label>
        <div class="arena-opts">${Object.entries(MODE_LABELS).map(([k, l]) => opt('mode', k, l)).join('')}</div>
        <label>Bots : <b>${form.bots}</b></label>
        <input type="range" min="1" max="10" step="1" value="${form.bots}" id="arena-bots">
        <label>Difficulté</label>
        <div class="arena-opts">${DIFF_LABELS.map((l, i) => opt('diff', i, l)).join('')}</div>
        <label>Fin de manche</label>
        <div class="arena-opts">
          ${opt('chain', 'rotation', 'Enchaîner les modes')}${opt('chain', 'meme', 'Rejouer le même mode')}
        </div>
        <div class="arena-actions">
          <button type="button" id="arena-go">▶ Lancer maintenant</button>
          <button type="button" class="ghost" id="arena-next">Appliquer à la prochaine manche</button>
          <button type="button" class="ghost" id="arena-close">Fermer</button>
        </div>
      </div>`;
    overlay.querySelectorAll('[data-k]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.k;
        form[k] = k === 'diff' ? Number(btn.dataset.v) : btn.dataset.v;
        renderConsole();
      };
    });
    overlay.querySelector('#arena-bots').oninput = (e) => {
      form.bots = Number(e.target.value);
      e.target.previousElementSibling.querySelector('b').textContent = form.bots;
    };
    overlay.querySelector('#arena-go').onclick = () => { net.send({ t: 'arenaCfg', ...form, go: 1 }); toggleConsole(false); };
    overlay.querySelector('#arena-next').onclick = () => {
      net.send({ t: 'arenaCfg', ...form });
      ui.toast(`🎮 Prochaine manche : ${MODE_LABELS[form.mode]} · ${form.bots} bot(s) · ${DIFF_LABELS[form.diff]}`);
      toggleConsole(false);
    };
    overlay.querySelector('#arena-close').onclick = () => toggleConsole(false);
  }
  function toggleConsole(show) {
    if (show) {
      if (snap?.cfg) Object.assign(form, { mode: snap.cfg.next ?? snap.mode, bots: snap.cfg.bots, diff: snap.cfg.diff, chain: snap.cfg.chain });
      renderConsole();
      overlay.classList.remove('hidden');
      state.overlayOpen = true;
      document.exitPointerLock?.();
    } else if (!overlay.classList.contains('hidden')) {
      overlay.classList.add('hidden');
      state.overlayOpen = false;
    }
  }
  overlay.addEventListener('click', (e) => { if (e.target === overlay) toggleConsole(false); });
  ctx.interactables.push({
    x: OX + CONSOLE.x, z: CONSOLE.z, r: 2.6,
    label: '🎮 E — Console de match (mode, bots, difficulté)',
    action: () => toggleConsole(true),
  });

  // --- Tableau des scores : Tab maintenu (ou toucher le bandeau sur mobile) --------
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') toggleConsole(false);
    if (e.code !== 'Tab' || !ctx.inHiFi) return;
    e.preventDefault();
    if (!boardHeld) { boardHeld = true; renderBoard(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code !== 'Tab') return;
    boardHeld = false;
    renderBoard();
  });
  root.querySelector('#arena-hud').addEventListener('click', () => { boardHeld = !boardHeld; renderBoard(); });

  // --- Réseau ---------------------------------------------------------------------------
  net.on('arena', (msg) => {
    const first = !snap || snap.mode !== msg.mode || (snap.st === 'inter' && msg.st === 'play');
    const ended = snap?.st === 'play' && msg.st === 'inter';
    snap = msg;
    state.arenaOut = msg.b.find((r) => r[0] === getMyId())?.[9] === 1;
    // KILLCAM FINALE : la manche s'est jouée sur une élimination à l'instant
    if (ended && msg.fk && msg.fk.by !== getMyId() && ctx.inHiFi) {
      if (ctx.finalKillcam?.(msg.fk.by, msg.fk.byName)) banner('<small>la manche se termine sur</small>Killcam finale', 2200);
    }
    // fin d'une partie de zombies : pas de killcam par-dessus le bilan (l'entracte ne dure que 12 s)
    if (ended && msg.mode === 'zombie') { saveZombieRecords(msg.win); ctx.stopKillcam?.(); }
    if (msg.x) ctx.arenaFuts?.sync(msg.x);
    applyTeams();
    applyLoadout();
    renderHud();
    renderBoard();
    if (first && msg.st === 'play') { classActive = [...classPick]; applyKit(); applyLoadout(); } // nouvelle manche : nouvelle classe
    if (first) renderContracts(); // (cachés en zombies)
    if (first && msg.st === 'play' && ctx.inHiFi) {
      banner(`<small>${esc(MODE_GOALS[msg.mode])}</small>${esc(MODE_LABELS[msg.mode])}<small>${msg.mode === 'zombie' ? 'jusqu’au dernier gone debout' : `premier à ${msg.lim}`}</small>`, 3200);
      audio?.announce?.(MODE_LABELS[msg.mode]);
    }
    if (ended) audio?.reward?.();
  });
  net.on('arenaTop', (msg) => { top = msg; drawTop(); });
  net.on('arenaSpawn', (msg) => {
    if (!ctx.inHiFi) return;
    ctx.stopKillcam?.(); // nouvelle manche : le rejeu s'efface
    controls.teleport(msg.p[0], msg.p[1], msg.p[2], msg.ry);
    ui.setHp(100);
  });
  net.on('akill', (msg) => {
    if (!ctx.inHiFi) return;
    // Deux fois d'affilée le MÊME adversaire : doigt d'honneur
    if (msg.v === getMyId() && msg.by) lastKiller = msg.by;
    if (msg.by === getMyId() && !msg.tk && msg.v !== getMyId()) {
      // POINTS sous le réticule (pour le plaisir : le score reste le nombre d'éliminations)
      const hs = ctx.lastHit?.id === msg.v && ctx.lastHit.headshot && performance.now() - ctx.lastHit.at < 700;
      const vp = remotes.getPos(msg.v);
      const far = Boolean(vp && Math.hypot(vp.x - controls.position.x, vp.z - controls.position.z) > 45);
      const revenge = msg.v === lastKiller;
      if (snap?.mode === 'zombie') {
        // zombies : les vrais points du serveur (60, doublés sous Double gratin)
        const x2 = (snap.zw?.x2 ?? 0) > 0 ? 2 : 1;
        const lbl = { 107: 'Singe à cymbales', 108: 'Trappe', 109: 'Claymore', 100: 'Grenade', 104: 'Mortier', 112: 'Fût de Beaujolais' }[msg.w] ?? 'Zombie';
        ui.scorePop(lbl, 60 * x2);
        return;
      }
      ui.scorePop(msg.w === 102 ? 'Fût explosif' : msg.w === 100 ? 'Grenade' : msg.w === 101 ? 'Frappe de quenelles' : 'Élimination', 100);
      if (hs) ui.scorePop('Tir à la tête', 50);
      if (hs && vp) helmetPop(vp, controls.position);
      if (vp && Math.hypot(vp.x - controls.position.x, vp.z - controls.position.z) > 45) ui.scorePop('Longue distance', 50);
      if (msg.v === lastKiller) { ui.scorePop('Vengeance', 50); lastKiller = null; }
      if (controls.diving) ui.scorePop('En plein plongeon', 50);
      else if (!controls.onGround) ui.scorePop('En plein saut', 25);
      else if (controls.sliding) ui.scorePop('En glissade', 25);
      // ARMURIER : élimination comptée pour l'arme en main → déblocages
      // (toutes les armes comptent : chacune peut passer en or)
      const wid = WEAPON_IDS[(msg.w ?? 0) - 1];
      addKills(wid);
      // MULTI-ÉLIMINATIONS : chaque élimination à moins de 4 s de la précédente
      const now = performance.now();
      multiN = now - multiAt < 4000 ? multiN + 1 : 1;
      multiAt = now;
      const multi = MULTI[Math.min(multiN, MULTI.length - 1)];
      if (multi) {
        banner(`<small>${multiN} éliminations en 4 s</small>${multi[0]}<small>${multi[1]}</small>`, 1800);
        audio?.announce?.(multi[0].replace(/[^\p{L}\s'!-]/gu, '').trim());
      }
      // CONTRATS DU JOUR
      const filled = contracts.record({
        wid, code: msg.w, hs, far, revenge, multi: multiN,
        air: controls.diving || !controls.onGround || controls.sliding,
      });
      filled.forEach((c, i) => {
        const w = c.w ?? (WEAPONS[classActive[0]] ? classActive[0] : 'ak');
        setTimeout(() => {
          banner(`<small>contrat du jour rempli</small>📜 ${esc(c.label)}<small>+${GOLD_BONUS} élim. vers l’or : ${esc(WEAPONS[w]?.nom ?? w)}</small>`, 2800);
          audio?.reward?.();
          addKills(w, GOLD_BONUS);
        }, (multi ? 1900 : 0) + i * 3000);
      });
      renderContracts();
      // Doigt d'honneur : le MÊME adversaire deux fois d'affilée, ou deux fois
      // en moins de 45 s (avec 5 bots, retomber sur le même juste après
      // était trop rare : Polo ne l'a jamais vu en jeu)
      const prevAt = victimAt.get(msg.v) ?? -1e9;
      if (snap?.mode !== 'zombie' && (msg.v === lastVictim || now - prevAt < 45000)) { // (pas sur les zombies, recyclés)
        ctx.flipOff?.();
        feed(`🖕 ${esc(msg.byName ?? 'Toi')} remet ça sur ${esc(msg.vName ?? '')}`);
        victimAt.delete(msg.v);
      } else victimAt.set(msg.v, now);
      lastVictim = msg.v;
    }
    if (msg.tk) {
      feed(`🤡 ${nameHtml(msg.byName, msg.bt)} a descendu son collègue ${nameHtml(msg.vName, msg.vt)}`);
      return;
    }
    const who = msg.by ? `${nameHtml(msg.byName, msg.bt)} <i>${WPN_ICON[msg.w] ?? '☠'}</i> ` : '<i>🥖</i> ';
    feed(who + nameHtml(msg.vName, msg.vt));
  });
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    const whose = msg.team != null
      ? (isAlly(msg.team) ? `<b style="color:${ALLY_CSS}">TON drapeau</b>` : `<b style="color:${FOE_CSS}">le drapeau ennemi</b>`)
      : '';
    if (msg.k === 'take') feed(`⚑ ${esc(msg.name)} a pris ${whose}`);
    else if (msg.k === 'drop') feed(`⚐ ${whose} est à terre`);
    else if (msg.k === 'back') feed(`↩ ${whose} est rentré à la base`);
    else if (msg.k === 'breche') {
      // démolition : un QG est ouvert, son drapeau se prend à pied
      const mien = isAlly(msg.team);
      feed(mien ? `💥 <b style="color:${ALLY_CSS}">TON QG</b> est éventré !` : `💥 Brèche dans <b style="color:${FOE_CSS}">le QG ennemi</b> !`);
      banner(mien ? '<small>défends ton drapeau</small>Ton QG est éventré' : '<small>fonce chercher le drapeau</small>Brèche ouverte', 2400);
    }
    else if (msg.k === 'passage') {
      // démolition : le mur central est percé, on passe de l'autre côté
      feed('💥 Le mur central est percé !');
      banner('<small>on peut passer de l\'autre côté</small>Mur percé', 2200);
    }
    else if (msg.k === 'cap') {
      banner(`<small>${esc(msg.name)}</small>Drapeau capturé<small>${isAlly(msg.team) ? 'point pour ton équipe' : 'point pour les adversaires'}</small>`);
      audio?.reward?.();
    } else if (msg.k === 'zone') {
      feed('◎ La zone se déplace !');
    } else if (msg.k === 'crate') {
      if (!msg.streak) crateGone = performance.now() + 1500;
      if (!msg.streak) feed(`🔫 ${esc(msg.name)} a pris le minigun du Gros Caillou`);
      if (msg.id === getMyId()) {
        special = 'minigun';
        applyLoadout();
        banner('<small>caisse du Gros Caillou</small>🔫 Minigun<small>à toi jusqu’à ta prochaine mort</small>', 2800);
        audio?.reward?.();
      }
    } else if (msg.k === 'med') {
      if (meds[msg.i]) meds[msg.i].gone = performance.now() + 1500;
      if (msg.id === getMyId()) {
        feed('🥓 Rosette avalée : +50 PV');
        audio?.reward?.();
      }
    } else if (msg.k === 'streak') {
      // SÉRIES D'ÉLIMINATIONS (au choix dans la classe) : 3, 5 et 7 d'affilée
      const mine = msg.id === getMyId();
      const kind = msg.s ?? { 3: 'drone', 5: 'frappe', 7: 'armure' }[msg.n];
      const what = STREAK_OPTS.reduce((acc, o) => acc ?? o[kind], null);
      if (!what) return;
      feed(`${what[0]} ${esc(msg.name)} : ${what[1].toLowerCase()} (${msg.n} d'affilée)`);
      if (mine) {
        banner(`<small>${msg.n} éliminations d'affilée</small>${what[0]} ${what[1]}<small>${what[2]}</small>`, 3200);
        audio?.announce?.(what[1]);
        if (kind === 'drone' || kind === 'drone2') {
          const dur = kind === 'drone2' ? 25000 : 12000;
          revealUntil = performance.now() + dur;
          if (snap) applyTeams();
          setTimeout(() => { if (snap) applyTeams(); }, dur + 100);
        }
      } else if (kind === 'frappe') {
        banner('<small>frappe de quenelles en approche</small>À couvert !<small>fuis les cercles rouges</small>', 2600);
      }
    } else if (msg.k === 'frappe-presque') {
      feed(`🚀 ${esc(msg.name)} : 20 d'affilée… plus que 5 pour la <b>frappe des Monts d'Or</b>`);
      if (msg.id === getMyId()) { banner('<small>20 éliminations d\'affilée</small>🚀 Plus que 5<small>et les Monts d\'Or répondent</small>', 3000); audio?.announce?.('Plus que cinq'); }
    } else if (msg.k === 'frappe') {
      feed(`🚀 <b>${esc(msg.name)}</b> a lancé la frappe des Monts d'Or !`);
    } else if (msg.k === 'conf' || msg.k === 'deny') {
      if (msg.id === getMyId()) {
        ui.scorePop(msg.k === 'conf' ? 'Élimination confirmée' : 'Élimination refusée', msg.k === 'conf' ? 50 : 25);
        audio?.reward?.();
      }
    } else if (msg.k === 'dom') {
      feed(`◼ ${esc(msg.name)} a pris <b style="color:${css(msg.team)}">${msg.l}</b>`);
      banner(`<small>${isAlly(msg.team) ? 'pour ton équipe' : 'par les adversaires'}</small>${msg.l} ${isAlly(msg.team) ? 'pris' : 'perdu'}<small>${esc(msg.name)}</small>`, 1600);
      audio?.announce?.(`${msg.l} ${isAlly(msg.team) ? 'sécurisé' : 'perdu'}`);
    } else if (msg.k === 'gfsub') {
      state.arenaOut = false;
      banner(`<small>manche ${msg.n}</small>${WEAPONS[msg.w]?.emoji ?? ''} ${esc(WEAPONS[msg.w]?.nom ?? '')}<small>sans réapparition</small>`, 2400);
      audio?.announce?.(`Manche ${msg.n}`);
    } else if (msg.k === 'gfwin') {
      const t = msg.team;
      banner(t < 0 ? '<small>manche nulle</small>Égalité' : `<small>manche ${msg.n}</small>${isAlly(t) ? 'Manche gagnée' : 'Manche perdue'}<small>${isAlly(t) ? 'bien joué, les gones' : 'on se refait'}</small>`, 2600);
      if (t >= 0 && isAlly(t)) audio?.reward?.();
    } else if (msg.k === 'tk') {
      // tir ami : la quenelle du karma s'abat sur le traître
      if (msg.id === getMyId()) {
        banner('<small>on ne tire pas sur les collègues, gone !</small>Quenelle du karma<small>−50 PV · −1 élimination</small>', 3200);
        audio?.announce?.('Traître !');
        ui.damageFlash(true);
      }
    } else if (msg.k === 'cfg') feed(`🎮 ${esc(msg.name)} a relancé la partie`);
  });

  // --- Boucle : visibilité selon qu'on est dans l'arène ou non ----------------------
  let wasIn = false;
  ctx.updatables.push((dt) => {
    const inside = Boolean(ctx.inHiFi);
    if (inside !== wasIn) {
      wasIn = inside;
      root.classList.toggle('hidden', !inside);
      document.body.classList.toggle('in-arena', inside);
      if (!inside) {
        snap = null;
        boardHeld = false;
        feedEl.innerHTML = '';
        boardEl.classList.add('hidden');
        toggleConsole(false);
        toggleClass(false);
        remotes.resetTeams();
        applyLoadout();
        applyKit();
        state.arenaOut = false;
        for (const pg of pings) pg.el.remove();
        pings.length = 0;
      } else {
        classActive = [...classPick]; // en entrant, la classe choisie est en main tout de suite
        applyKit();
        refreshRack();
        renderContracts();
        modeEl.textContent = 'Arène de Bellecour';
        scoreEl.textContent = '';
        subEl.textContent = 'la partie démarre…';
      }
    }
    updateFlags(dt);
    updateZone();
    updateMeds(performance.now());
    drawRadar(performance.now());
    updateCrate(performance.now());
    updateBases();
    updateTags(performance.now());
    updateDom(performance.now());
    updatePings(performance.now());
  });

  return {
    get snap() { return snap; },
    openConsole: () => toggleConsole(true),
    // menu de classe (`smith` : défile jusqu'à l'armurier)
    openClass(section) {
      toggleClass(true);
      if (section === 'smith') classEl.querySelector('.cls-smith, .cls-note:last-of-type')?.scrollIntoView({ block: 'start' });
    },
    get special() { return special; },
    giveSpecial(kind) {
      if (kind === 'goldkar' && !goldKarSession) {
        goldKarSession = true;
        try { sessionStorage.setItem('lyon_goldkar', '1'); } catch { /* privé */ }
        applyKit(false);
      }
      special = kind;
      applyLoadout();
    },
    // arme spéciale en main (mur des zombies : la racheter = munitions)
    ownsSpecial(id) { return specialWeapon() === id; },
    // l'or des armes du mur (fobUi.js)
    goldInfo, claimGold,
    get myTeam() { return myTeam; },
    // adversaire repéré (tir récent, drone, marquage) : comme sur le radar
    isRevealed(id) {
      const now = performance.now();
      const ghost = (remotes.perksOf?.(id) ?? 0) & 2;
      return (now < revealUntil && !ghost) || (pingedUntil.get(id) ?? 0) > now || now - (firedAt.get(id) ?? -1e9) < 2500 || snap?.mode === 'zombie';
    },
    banner, feed,
  };
}
