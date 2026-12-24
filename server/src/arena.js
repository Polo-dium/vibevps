import { FRAPPE, IMPACTS, SURSIS, frappePossible } from '../../shared/arena-frappe.js';
import { ARENA, arenaBoxes, BASES, TEAM_SPAWNS, FFA_SPAWNS, MEDS, CRATE, FUTS, FUT, GUN_LADDER, DOM_POINTS, DOM_R, GF_POOL, PERCH, FOB, fobXZ, ZDOORS, ZPLANKS, ZBAR, ZBOX, ZWALL, ZPOTS, ZPERK_BIT, ZDOWN, ZFOUR, ZMODS, zmodOf, ZEGG } from '../../shared/arena-layout.js';
import { NADE, stepNade } from '../../shared/arena-nade.js';
import { DEMO, demoDrapeau, construireDemo, nouvelEtat, exploserDemo, rayonDemo, boitesDemo, tombes } from '../../shared/arena-demo.js';
import { ARME_BRECHE, BRECHES_MAX, PIECE, brecheDe, gravats, facadeBoites, ouverture, pieceLibre } from '../../shared/arena-breche.js';
import { BUILDS, MONKEY, SCAF, TRAP, CLAY, scafTop, scafLadder, canPlace, snapBuild } from '../../shared/arena-build.js';

// ARÈNE DE BELLECOUR — MATCHS ET BOTS (autoritatif, côté serveur)
//
// Dès qu'un joueur entre dans l'arène (x ≈ 20000, voir world/hifi.js), une
// partie tourne : mêlée générale, match à mort par équipes, capture du
// drapeau, « snipers » et « couteaux ». Les bots sont simulés ICI et
// diffusés comme de simples joueurs (pjoin / states / shot) : les clients
// les affichent et leur tirent dessus sans code dédié. Un joueur qui arrive
// prend la place d'un bot ; les équipes sont rééquilibrées à chaque manche.
//
// Les bots marchent au sol sur une grille de 1 m (A*), voient par lancer de
// rayon sur les MÊMES boîtes que les collisions du client
// (shared/arena-layout.js), et tirent avec un temps de réaction et une
// précision qui dépendent de la difficulté.

const OX = ARENA.OFFSET;
export const MODES = ['ffa', 'tdm', 'ctf', 'zone', 'confirme', 'domination', 'gunfight', 'course', 'sniper', 'couteau', 'zombie', 'demolition'];
// (le mode zombies, coopératif, n'entre pas dans l'enchaînement automatique)
const ROTATION = MODES.filter((m) => m !== 'zombie');
// Zombies vivants en même temps au plus (corps recyclés) : 12 seul, +3 par
// joueur — il en faut assez pour que ça déborde, pas trop pour les tablettes
// Réserve de corps zombies : 20 + 5 par joueur, 40 au plus (au-delà d'un
// budget par palier, le client les dessine en foule instanciée : horde.js)
const ZBODIES_MAX = 40;
// Bancs d'essai (variables d'environnement, jamais en prod) : vague de départ
// et joueurs immortels.
const ZOMBIE_GOD = process.env.ZOMBIE_GOD === '1';
const MODE_INFO = {
  ffa: { teams: false, dur: 240, lim: 20 },
  tdm: { teams: true, dur: 300, lim: 25 },
  ctf: { teams: true, dur: 360, lim: 3 },
  zone: { teams: true, dur: 300, lim: 80 }, // zone à tenir : 1 point par seconde de contrôle
  // course à l'armement : une élimination = l'arme suivante (GUN_LADDER)
  course: { teams: false, dur: 330, lim: GUN_LADDER.length },
  sniper: { teams: false, dur: 240, lim: 15 },
  couteau: { teams: false, dur: 180, lim: 12 },
  // ÉLIMINATION CONFIRMÉE : chaque victime lâche une quenelle ; le point ne
  // compte que si l'équipe du tueur la ramasse (la sienne la « refuse »)
  confirme: { teams: true, dur: 300, lim: 30 },
  // DOMINATION : trois points (A, B, C) ; chaque point tenu rapporte
  domination: { teams: true, dur: 360, lim: 200 },
  // GUNFIGHT 2c2 : sans réapparition, arme tirée au sort à chaque manche,
  // la première équipe à 6 manches gagne
  gunfight: { teams: true, dur: 720, lim: 6 },
  // ZOMBIES : coopératif, les joueurs (équipe 0) contre des vagues de bots
  // zombies (équipe 1) qui n'ont que leurs griffes. Pas de chrono : la
  // partie s'arrête quand tous les joueurs sont tombés (sc[0] = vague atteinte)
  zombie: { teams: true, dur: 3 * 3600, lim: 1e9 },
  // DÉMOLITION : capture du drapeau, mais chaque drapeau est enfermé dans
  // le QG de béton de son camp (shared/arena-demo.js) — bazooka pour tous,
  // mur central à faire sauter, tout se reconstruit à la manche suivante
  demolition: { teams: true, dur: 420, lim: 3 },
};
// Modes où l'élimination seule ne marque pas pour l'équipe
const OBJECTIVE = new Set(['ctf', 'zone', 'confirme', 'domination', 'gunfight', 'zombie', 'demolition']);
// SÉRIES AU CHOIX (classe du joueur) : une par palier de 3, 5 et 7
const STREAKS = [['drone', 'rosette'], ['frappe', 'drone2'], ['armure', 'minigun']];
const GF_SUB_MS = 75000, GF_PAUSE_MS = 3500;
const INTER_MS = 12000;
const RESPAWN_MS = 3000;
const SPAWN_SHIELD_MS = 1800;
// (10 à 17 = armes de la 2e fournée ; grenade et quenelle hors de la plage des armes tenues)
// (FRAPPE_SERIE : banc d'essai, frappe plus tôt — jamais en prod)
const FRAPPE_SERIE = Number(process.env.FRAPPE_SERIE) || FRAPPE.serie;
const WPN = { ak: 1, bazooka: 5, roquette: 113, sniper: 8, couteau: 9, dagues: 16, lance: 17, grenade: 100, quenelle: 101, fut: 102, pigeon: 103, mortier: 104, zombie: 105, bouchon: 106, singe: 107, trappe: 108, claymore: 109, acide: 110, gnafron: 111, kamikaze: 112, frappe: 114 };
const isBlade = (w) => w === WPN.couteau || w === WPN.dagues;
// Modes à arme imposée : ni grenades ni caisse du Gros Caillou
const imposed = (mode) => mode === 'sniper' || mode === 'couteau' || mode === 'course';
// Pas de caisse du Gros Caillou non plus en gunfight (arme imposée, grenades permises)
const noCrate = (mode) => imposed(mode) || mode === 'gunfight' || mode === 'zombie' || mode === 'demolition'; // (démolition : la caisse serait dans le mur central)
// Mortier du poste avancé : pas en modes à arme imposée ni en gunfight
const noMortar = (mode) => imposed(mode) || mode === 'gunfight';

// Difficulté : facile → réaliste
const DIFFS = [
  { nom: 'facile', acc: 0.16, react: 950, speed: 3.4, view: 45, dmg: 14, pause: [900, 1700], strafe: false, hunt: 0.25, xp: 8, fov: 0.2 },
  { nom: 'normal', acc: 0.3, react: 560, speed: 4.0, view: 62, dmg: 19, pause: [600, 1200], strafe: false, hunt: 0.45, xp: 12, fov: 0.0 },
  { nom: 'difficile', acc: 0.46, react: 330, speed: 4.6, view: 85, dmg: 23, pause: [400, 900], strafe: true, hunt: 0.65, xp: 18, fov: -0.2 },
  { nom: 'réaliste', acc: 0.6, react: 220, speed: 5.0, view: 110, dmg: 25, pause: [300, 700], strafe: true, hunt: 0.8, xp: 25, fov: -0.35 },
];

const BOT_NAMES = [
  'Gnafron', 'Madelon', 'Canut', 'Mâchon', 'Grattons', 'Rosette', 'Bugne', 'Praline',
  'Cervelle', 'Tablier', 'Coussin', 'Fenotte', 'Gadagne', 'Mourguet', 'Jacquard', 'Sapeur',
];

// --- Grille de navigation ---------------------------------------------------
const GX = ARENA.W, GZ = ARENA.D;
const BOXES = arenaBoxes();
const blocked = new Uint8Array(GX * GZ);
const cellX = (i) => -GX / 2 + i + 0.5;
const cellZ = (j) => -GZ / 2 + j + 0.5;
const toI = (x) => Math.max(0, Math.min(GX - 1, Math.floor(x + GX / 2)));
const toJ = (z) => Math.max(0, Math.min(GZ - 1, Math.floor(z + GZ / 2)));
{
  const R = 0.55; // rayon d'un bot + marge
  for (let j = 0; j < GZ; j++) {
    for (let i = 0; i < GX; i++) {
      const x = cellX(i), z = cellZ(j);
      let b = i < 2 || j < 2 || i >= GX - 2 || j >= GZ - 2 ? 1 : 0;
      if (!b) {
        for (const o of BOXES) {
          if (o.y0 < 1.4 && o.y1 > 0.3 && x > o.x0 - R && x < o.x1 + R && z > o.z0 - R && z < o.z1 + R) { b = 1; break; }
        }
      }
      blocked[j * GX + i] = b;
    }
  }
}
const isBlocked = (x, z) => blocked[toJ(z) * GX + toI(x)] === 1;

// MODE DÉMOLITION : les morceaux de béton EN PLACE bloquent aussi la grille
// (compteur de morceaux par case, `blocked` = décor fixe | ouvrages) et la
// ligne de tir (clearShot). Le toit (au-dessus de 1,4 m) ne bloque pas.
const blocked0 = blocked.slice();
const DM = construireDemo();
const dcnt = new Uint16Array(GX * GZ);
const pieceCells = DM.pieces.map(({ b }) => {
  const out = [], R = 0.55;
  if (b[1] >= 1.4 || b[4] <= 0.3) return out;
  for (let j = toJ(b[2] - R); j <= toJ(b[5] + R); j++) {
    for (let i = toI(b[0] - R); i <= toI(b[3] + R); i++) {
      const x = cellX(i), z = cellZ(j);
      if (x > b[0] - R && x < b[3] + R && z > b[2] - R && z < b[5] + R) out.push(j * GX + i);
    }
  }
  return out;
});
let demoEtat = null; // morceaux en place de la manche (null hors démolition)
let nadeBoxes = BOXES; // (grenades : décor + béton en place)
// BRÈCHES DES FAÇADES (arena-breche.js) : gravats + murs des pièces ouvertes
let brecheBoxes = [];
function brecheBoites(breches) {
  const g = breches.flatMap((b) => gravats(b, b.seed));
  return breches.some((b) => ouverture(b) && b.piece) ? g.concat(facadeBoites(breches.filter((b) => b.piece))) : g;
}
function demoGrille(etat) {
  demoEtat = etat;
  dcnt.fill(0);
  if (etat) for (let i = 0; i < DM.n; i++) if (etat[i]) for (const c of pieceCells[i]) dcnt[c]++;
  for (let n = 0; n < blocked.length; n++) blocked[n] = blocked0[n] | (dcnt[n] > 0 ? 1 : 0);
}
function demoRetirer(list) {
  for (const i of list) for (const c of pieceCells[i]) if (--dcnt[c] === 0) blocked[c] = blocked0[c];
}
// Le drapeau de ce camp est-il atteignable à pied ? (parcours depuis sa
// case : on doit sortir de l'emprise du QG)
const bfsSeen = new Uint32Array(GX * GZ);
let bfsStamp = 0;
// Les deux moitiés de l'arène sont-elles reliées à pied ? (le mur central de
// la démolition coupe la place d'une façade à l'autre : tant qu'il n'est pas
// percé, personne ne passe)
function moitiesReliees() {
  const [sx, sz] = freeNear(-40, 0);
  const s = toJ(sz) * GX + toI(sx);
  const file = [s];
  bfsStamp++;
  bfsSeen[s] = bfsStamp;
  for (let k = 0; k < file.length; k++) {
    const n = file[k], i = n % GX;
    if (cellX(i) > 1.5) return true;
    for (const m of [n - 1, n + 1, n - GX, n + GX]) {
      if (m < 0 || m >= blocked.length || Math.abs((m % GX) - i) > 1 || blocked[m] || bfsSeen[m] === bfsStamp) continue;
      bfsSeen[m] = bfsStamp;
      file.push(m);
    }
  }
  return false;
}
// Trous du mur central (milieu z de chaque passage ouvert sur x = 0)
function trousMur() {
  const i0 = toI(-0.5), i1 = toI(0.5), out = [];
  let run = -1;
  for (let j = 0; j <= GZ; j++) {
    const libre = j < GZ && Math.abs(cellZ(j)) > 3.5 && !blocked[j * GX + i0] && !blocked[j * GX + i1];
    if (libre && run < 0) run = j;
    if (!libre && run >= 0) { out.push((cellZ(run) + cellZ(j - 1)) / 2); run = -1; }
  }
  return out;
}
function drapeauAccessible(t) {
  const [fx, fz] = demoDrapeau(t);
  const s = toJ(fz) * GX + toI(fx);
  const file = [s];
  bfsStamp++;
  bfsSeen[s] = bfsStamp;
  const Q = DEMO.qg, out = (n) => {
    const x = Math.abs(cellX(n % GX)), z = Math.abs(cellZ((n / GX) | 0));
    return x > -Q.x0 + 1.5 || x < -Q.x1 - 1.5 || z > Q.z1 + 1.5;
  };
  for (let k = 0; k < file.length && k < 4000; k++) {
    const n = file[k];
    if (out(n)) return true;
    const i = n % GX;
    for (const m of [n - 1, n + 1, n - GX, n + GX]) {
      if (m < 0 || m >= blocked.length || Math.abs((m % GX) - i) > 1 || blocked[m] || bfsSeen[m] === bfsStamp) continue;
      bfsSeen[m] = bfsStamp;
      file.push(m);
    }
  }
  return false;
}

// Case libre la plus proche (spirale)
function freeNear(x, z) {
  if (!isBlocked(x, z)) return [x, z];
  for (let r = 1; r < 12; r++) {
    for (let a = 0; a < 16; a++) {
      const nx = x + Math.cos(a * Math.PI / 8) * r, nz = z + Math.sin(a * Math.PI / 8) * r;
      if (Math.abs(nx) < GX / 2 - 2 && Math.abs(nz) < GZ / 2 - 2 && !isBlocked(nx, nz)) return [nx, nz];
    }
  }
  return [0, 30];
}

// Ligne droite praticable au sol ?
function walkable(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(d / 0.45));
  for (let k = 1; k <= n; k++) {
    const t = k / n;
    if (isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
  }
  return true;
}

// A* (8 voisins, pas de coin coupé), tas binaire sur tableaux typés
const gScore = new Float32Array(GX * GZ);
const came = new Int32Array(GX * GZ);
const stamp = new Uint32Array(GX * GZ);
const closed = new Uint32Array(GX * GZ);
let stampId = 0;
function findPath(x0, z0, x1, z1) {
  [x0, z0] = freeNear(x0, z0);
  [x1, z1] = freeNear(x1, z1);
  if (walkable(x0, z0, x1, z1)) return [[x1, z1]];
  const start = toJ(z0) * GX + toI(x0), goal = toJ(z1) * GX + toI(x1);
  stampId++;
  const heap = [], hf = [];
  const push = (n, f) => {
    let i = heap.length;
    heap.push(n); hf.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hf[p] <= f) break;
      heap[i] = heap[p]; hf[i] = hf[p];
      i = p;
    }
    heap[i] = n; hf[i] = f;
  };
  const pop = () => {
    const top = heap[0];
    const n = heap.pop(), f = hf.pop();
    const len = heap.length;
    if (len > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= len) break;
        if (c + 1 < len && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= f) break;
        heap[i] = heap[c]; hf[i] = hf[c];
        i = c;
      }
      heap[i] = n; hf[i] = f;
    }
    return top;
  };
  const gi = goal % GX, gj = (goal / GX) | 0;
  const h = (n) => {
    const dx = Math.abs((n % GX) - gi), dz = Math.abs(((n / GX) | 0) - gj);
    return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz);
  };
  gScore[start] = 0; stamp[start] = stampId; came[start] = -1;
  push(start, h(start));
  let found = false, guard = 0, best = start, bestH = h(start);
  while (heap.length && guard++ < 14000) {
    const cur = pop();
    if (cur === goal) { found = true; break; }
    if (closed[cur] === stampId) continue;
    closed[cur] = stampId;
    const hc = h(cur);
    if (hc < bestH) { bestH = hc; best = cur; }
    const ci = cur % GX, cj = (cur / GX) | 0;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= GX || nj >= GZ) continue;
        const n = nj * GX + ni;
        if (blocked[n] || closed[n] === stampId) continue;
        if (di && dj && (blocked[cj * GX + ni] || blocked[nj * GX + ci])) continue;
        const g = gScore[cur] + (di && dj ? 1.4142 : 1);
        if (stamp[n] !== stampId || g < gScore[n]) {
          stamp[n] = stampId; gScore[n] = g; came[n] = cur;
          push(n, g + h(n));
        }
      }
    }
  }
  // Pas de chemin (but enfermé : QG de béton, mur central de la démolition) :
  // on va au plus près SANS traverser — avant, le bot filait tout droit à
  // travers les murs (17/12/2026, retour de Polo)
  const end = found ? goal : best;
  if (end === start) return found ? [[x1, z1]] : [];
  const cells = [];
  for (let n = end; n !== -1 && n !== start; n = came[n]) cells.push(n);
  cells.reverse();
  // Lissage : on saute au point le plus lointain atteignable en ligne droite
  const pts = cells.map((n) => [cellX(n % GX), cellZ((n / GX) | 0)]);
  if (found) pts.push([x1, z1]);
  const out = [];
  let px = x0, pz = z0, i = 0;
  while (i < pts.length) {
    let k = Math.min(pts.length - 1, i + 14);
    while (k > i && !walkable(px, pz, pts[k][0], pts[k][1])) k--;
    out.push(pts[k]);
    [px, pz] = pts[k];
    i = k + 1;
  }
  return out;
}

// Ligne de tir 3D dégagée ? (segment contre toutes les boîtes)
function clearShot(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  for (const o of BOXES) {
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-6) { if (ax < o.x0 || ax > o.x1) continue; } else {
      let a = (o.x0 - ax) / dx, b = (o.x1 - ax) / dx;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) continue;
    }
    if (Math.abs(dz) < 1e-6) { if (az < o.z0 || az > o.z1) continue; } else {
      let a = (o.z0 - az) / dz, b = (o.z1 - az) / dz;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) continue;
    }
    if (Math.abs(dy) < 1e-6) { if (ay < o.y0 || ay > o.y1) continue; } else {
      let a = (o.y0 - ay) / dy, b = (o.y1 - ay) / dy;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) continue;
    }
    return false;
  }
  // brèches des façades : gravats couchés au pied des murs et murs des
  // îlots percés de pièces (arena-breche.js)
  for (const o of brecheBoxes) {
    let t0 = 0, t1 = 1, ok = true;
    for (const [p0, d, lo, hi] of [[ax, dx, o.x0, o.x1], [ay, dy, o.y0, o.y1], [az, dz, o.z0, o.z1]]) {
      if (Math.abs(d) < 1e-6) { if (p0 < lo || p0 > hi) { ok = false; break; } continue; }
      let a = (lo - p0) / d, b = (hi - p0) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) { ok = false; break; }
    }
    if (ok) return false;
  }
  // (démolition : le béton encore debout arrête aussi les balles)
  if (demoEtat && rayonDemo(DM, demoEtat, [ax, ay, az], [bx, by, bz]).i >= 0) return false;
  return true;
}

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // même convention que la caméra des joueurs

export function createArena({ players, broadcast, q }) {
  const cfg = { mode: 'ffa', bots: 4, diff: 1, chain: 'rotation' };
  const parts = new Map(); // id -> participant (humain ou bot)
  const bots = new Map();  // id -> bot (aussi dans parts)
  let round = null;        // { mode, st, endAt, sc, flags, win }
  let nextMode = null;     // mode demandé à la console pour la manche suivante
  let botSeq = 0;
  let lastSnap = 0, lastCfgAt = 0, tickN = 0;

  const info = () => MODE_INFO[round?.mode ?? cfg.mode];
  const humans = () => [...parts.values()].filter((p) => !p.bot);
  // (mode zombies) hors jeu pour les zombies : éliminé jusqu'à la vague, ou à terre
  const gone = (p) => p.out || Boolean(p.down);
  const hasPot = (p, k) => Boolean(p?.zperks?.includes(k));
  const zperkBits = (p) => (p.zperks ?? []).reduce((m, k) => m | (ZPERK_BIT[k] ?? 0), 0);
  const sendTo = (id, obj) => {
    const e = players.get(id);
    if (e?.ws.readyState === e.ws.OPEN) e.ws.send(JSON.stringify(obj));
  };
  const sendArenaBut = (but, obj) => {
    const data = JSON.stringify(obj);
    for (const p of parts.values()) {
      if (p.bot || p.id === but) continue;
      const e = players.get(p.id);
      if (e?.ws.readyState === e.ws.OPEN) e.ws.send(data);
    }
  };
  const sendArena = (obj) => {
    const data = JSON.stringify(obj);
    for (const p of parts.values()) {
      if (p.bot) continue;
      const e = players.get(p.id);
      if (e?.ws.readyState === e.ws.OPEN) e.ws.send(data);
    }
  };

  // Position d'un combattant en repère local { x, y, z }
  const posOf = (p) => {
    if (p.bot) return p;
    const e = players.get(p.id);
    // (accroupi : la silhouette visée est 45 cm plus basse)
    return e ? { x: e.p[0] - OX, y: e.p[1] - (e.cr ? 0.45 : 0), z: e.p[2], low: e.cr ? 1 : 0 } : null;
  };
  const enemies = (a, b) => a !== b && !b.out && !a.out && (!info().teams || a.team !== b.team);

  // --- Équipes ---------------------------------------------------------------
  function teamCounts(onlyHumans = false) {
    const c = [0, 0];
    for (const p of parts.values()) if (p.team >= 0 && (!onlyHumans || !p.bot)) c[p.team]++;
    return c;
  }
  function smallerTeam(forHuman) {
    if (round?.mode === 'zombie') return forHuman ? 0 : 1; // les vivants contre les zombies
    const h = teamCounts(true), t = teamCounts(false);
    if (forHuman && h[0] !== h[1]) return h[0] < h[1] ? 0 : 1;
    if (t[0] !== t[1]) return t[0] < t[1] ? 0 : 1;
    return Math.random() < 0.5 ? 0 : 1;
  }
  // Équilibrage de début de manche : humains répartis en serpent d'après
  // leur score de la manche précédente, puis les bots comblent.
  function dealTeams() {
    if (!info().teams) {
      for (const p of parts.values()) p.team = -1;
      return;
    }
    for (const p of parts.values()) p.team = -1;
    if (round?.mode === 'zombie') {
      for (const p of parts.values()) p.team = p.bot ? 1 : 0;
      return;
    }
    const hs = humans().sort((a, b) => (b.lastK ?? 0) - (a.lastK ?? 0) || Math.random() - 0.5);
    const first = Math.random() < 0.5 ? 0 : 1;
    hs.forEach((p, i) => { p.team = (i % 4 === 0 || i % 4 === 3) ? first : 1 - first; });
    for (const b of bots.values()) b.team = smallerTeam(false);
  }
  function rebalanceBots() {
    if (!info().teams || round?.mode === 'zombie') return;
    for (let guard = 0; guard < 12; guard++) {
      const t = teamCounts(false);
      if (Math.abs(t[0] - t[1]) < 2) break;
      const from = t[0] > t[1] ? 0 : 1;
      const b = [...bots.values()].find((x) => x.team === from && round?.flags?.[1 - from]?.by !== x.id);
      if (!b) break;
      b.team = 1 - from;
      killBotSilently(b);
    }
  }

  // --- Points d'apparition -----------------------------------------------------
  function spawnFor(p) {
    let cands = p.team >= 0 ? TEAM_SPAWNS[p.team] : FFA_SPAWNS;
    let best = null, bestD = -1;
    for (const [x, z] of cands) {
      let d = 1e9;
      for (const o of parts.values()) {
        if (!enemies(p, o) || (o.bot && !o.alive)) continue;
        const op = posOf(o);
        if (op) d = Math.min(d, Math.hypot(op.x - x, op.z - z));
      }
      d += Math.random() * 6;
      if (d > bestD) { bestD = d; best = [x, z]; }
    }
    const [x, z] = freeNear(best[0] + rnd(-1.5, 1.5), best[1] + rnd(-1.5, 1.5));
    return { x, z, ry: yawTo(-x, -z) };
  }
  function respawnBot(b, now) {
    const sp = spawnFor(b);
    Object.assign(b, {
      x: sp.x, z: sp.z, y: 0, ry: sp.ry, hp: 100, alive: true, path: null, target: null,
      shieldUntil: now + SPAWN_SHIELD_MS, nextFireAt: now + 600, burst: 0, repathAt: 0,
      nf: 1, ns: 0, nadeAt: now + rnd(8000, 20000), // une seule grenade par vie pour un bot
    });
  }
  function killBotSilently(b) {
    dropFlagOf(b.id, Date.now());
    b.alive = false;
    b.respawnAt = Date.now() + 1200;
  }

  // --- Effectif : un joueur qui entre prend la place d'un bot ----------------
  function syncBots(now) {
    const zmode = round?.mode === 'zombie';
    // passage au mode zombies (ou retour) : les bots changent de nature
    for (const b of [...bots.values()]) {
      if (Boolean(b.zombie) === zmode) continue;
      bots.delete(b.id);
      parts.delete(b.id);
      broadcast({ t: 'pleave', id: b.id });
    }
    const total = round?.mode === 'gunfight' ? 4 : cfg.bots + 1;
    // zombies : une réserve fixe de corps recyclés (vivants en même temps),
    // qui ne dépend pas du nombre de joueurs
    const want = !round ? 0 : zmode ? Math.min(ZBODIES_MAX, 20 + 5 * humans().length) : Math.max(0, Math.min(10, total - humans().length));
    while (bots.size > want) {
      const b = [...bots.values()].sort((a, c) => a.k - c.k)[0];
      dropFlagOf(b.id, now);
      bots.delete(b.id);
      parts.delete(b.id);
      broadcast({ t: 'pleave', id: b.id });
    }
    while (bots.size < want) {
      const used = new Set([...bots.values()].map((b) => b.base));
      const base = BOT_NAMES.find((n) => !used.has(n)) ?? `Gone ${botSeq}`;
      const b = {
        id: `bot${(botSeq++).toString(36)}`, bot: true, base, name: zmode ? `🧟 ${base}` : `🤖 ${base}`,
        team: -1, k: 0, d: 0, caps: 0, x: 0, y: 0, z: 0, ry: 0, hp: 100, alive: true,
        seed: Math.random(), zombie: zmode,
      };
      b.team = info().teams ? smallerTeam(false) : -1;
      bots.set(b.id, b);
      parts.set(b.id, b);
      if (zmode) { b.alive = false; b.respawnAt = Infinity; } else respawnBot(b, now);
      broadcast({ t: 'pjoin', id: b.id, name: b.name, p: [b.x + OX, b.alive ? 0 : -60, b.z], ry: b.ry, bot: 1 });
    }
    rebalanceBots();
  }

  // --- Manches -----------------------------------------------------------------
  function startRound(mode, now) {
    const m = MODE_INFO[mode] ? mode : 'ffa';
    cfg.mode = m;
    nextMode = null;
    crate.at = now + 25000;
    for (const f of futs) f.at = 0;
    futQueue.length = 0;
    round = {
      mode: m, st: 'play', startAt: now, endAt: now + MODE_INFO[m].dur * 1000, sc: [0, 0], win: null,
      flags: m === 'ctf' || m === 'demolition' ? [0, 1].map((t) => { const [x, z] = homeOf(t, m); return { st: 0, x, z, by: null, dropAt: 0 }; }) : null,
      // démolition : morceaux de béton en place (v = nombre d'explosions qui ont porté)
      demo: m === 'demolition' ? { e: nouvelEtat(DM), v: 0, acc: [false, false], passe: false, trous: [] } : null,
      zone: m === 'zone' ? { i: -1, x: 0, z: 0, owner: -1, moveAt: 0, acc: 0 } : null,
      tags: m === 'confirme' ? [] : null,
      dom: m === 'domination' ? DOM_POINTS.map(([x, z]) => { const [fx, fz] = freeNear(x, z); return { x: fx, z: fz, owner: -1, prog: 0 }; }) : null,
      domAcc: [0, 0],
      gf: m === 'gunfight' ? { sub: 0, w: GF_POOL[0], pauseUntil: 0, subEnd: 0 } : null,
      // ZOMBIES : vague en cours, barricades, bonus au sol
      // (ZOMBIE_START_WAVE : banc d'essai, commencer directement à la vague N)
      zw: m === 'zombie' ? { n: Math.max(0, (Number(process.env.ZOMBIE_START_WAVE) || 1) - 1), toSpawn: 0, pauseUntil: now + 7000, spawnAt: 0, hp: 70, x2: 0, insta: 0, lastPow: 0, boss: 0, bossId: null } : null,
      acid: m === 'zombie' ? [] : null, zhits: m === 'zombie' ? [] : null,
      // quête du Réveil du Roi : st 0 = Guignols à trouver, 1 = rituel, 2 = fait
      egg: m === 'zombie' ? { found: ZEGG.gones.map(() => 0), st: 0, prog: 0, last: 0 } : null,
      // soirée du jour (ZOMBIE_MOD : banc d'essai, impose une soirée)
      zmod: m === 'zombie' ? (ZMODS.find((z) => z.k === process.env.ZOMBIE_MOD) ?? zmodOf(Date.now())).k : null,
      doors: m === 'zombie' ? ZDOORS.map(() => ({ planks: ZPLANKS })) : null,
      pows: m === 'zombie' ? [] : null,
      builds: m === 'zombie' ? [] : null, lure: null,
      lastKill: null, potg: null,
    };
    mortarAt[0] = mortarAt[1] = 0;
    if (round.zone) moveZone(now);
    // démolition : tout est reconstruit (les clients rembobinent leurs morceaux)
    if (round.demo || demoEtat) {
      demoGrille(round.demo?.e ?? null);
      nadeBoxes = round.demo ? BOXES.concat(boitesDemo(DM, round.demo.e)) : BOXES;
      if (round.demo) sendArena({ t: 'dmoAll', e: [] });
    }
    // façades réparées : plus de brèche ni de gravats
    round.breches = [];
    if (brecheBoxes.length) { brecheBoxes = []; nadeBoxes = round.demo ? BOXES.concat(boitesDemo(DM, round.demo.e)) : BOXES; }
    sendArena({ t: 'brkAll', l: [] });
    for (const p of parts.values()) {
      p.lastK = p.k; p.k = 0; p.d = 0; p.caps = 0; p.streak = 0; p.armor = 0; p.out = false;
      p.pts = m === 'zombie' ? Number(process.env.ZOMBIE_PTS) || 0 : 0; // (ZOMBIE_PTS : banc d'essai)
      p.best = 0; p.kt = []; p.mk = 0; p.conf = 0;
      p.mat = 0; p.nm = 0; p.zk = 0; // (zombies : matériaux, singes, zombies éliminés)
      p.zperks = []; p.zwpn = null; p.down = null; p.zpap = []; // (zombies : pots, arme du mur, à terre, armes gratinées)
      p.zst = { pts: 0, rev: 0, boss: 0, down: 0 }; // bilan de la partie de zombies (gagnés, relèves, boss, à terre)
      { const e = players.get(p.id); if (e) e.downed = false; }
      giveNades(p); sendInv(p);
    }
    nades.length = smokes.length = pending.length = 0;
    dealTeams();
    syncBots(now);
    for (const b of bots.values()) {
      if (b.zombie) { b.alive = false; b.respawnAt = Infinity; b.target = null; } else respawnBot(b, now);
    }
    for (const p of humans()) {
      const e = players.get(p.id);
      if (e) e.hp = 100;
      p.shieldUntil = now + SPAWN_SHIELD_MS;
      const sp = spawnFor(p);
      sendTo(p.id, { t: 'arenaSpawn', p: [sp.x + OX, 0.2, sp.z], ry: sp.ry, start: 1 });
    }
    if (round.gf) startSub(now, true);
    sendTop();
    snapshot(now, true);
  }

  // --- GUNFIGHT : petites manches sans réapparition ------------------------------
  function startSub(now, first = false) {
    const g = round.gf;
    g.sub++;
    g.w = GF_POOL[Math.floor(Math.random() * GF_POOL.length)];
    g.pauseUntil = 0;
    g.subEnd = now + GF_SUB_MS;
    for (const p of parts.values()) {
      p.out = false;
      if (p.bot) { respawnBot(p, now); continue; }
      const e = players.get(p.id);
      if (e) e.hp = 100;
      p.shieldUntil = now + SPAWN_SHIELD_MS;
      giveNades(p); sendInv(p);
      if (!first) {
        const sp = spawnFor(p);
        sendTo(p.id, { t: 'arenaSpawn', p: [sp.x + OX, 0.2, sp.z], ry: sp.ry, start: 1 });
      }
    }
    sendArena({ t: 'aevt', k: 'gfsub', n: g.sub, w: g.w[0] });
    snapshot(now, true);
  }
  // Une équipe vient-elle d'être rayée de la carte ? (ou fin du temps de manche)
  function checkSub(now) {
    const g = round.gf;
    if (!g || g.pauseUntil || round.st !== 'play') return;
    const alive = [0, 0], hp = [0, 0];
    for (const p of parts.values()) {
      if (p.team < 0 || p.out || (p.bot && !p.alive)) continue;
      alive[p.team]++;
      hp[p.team] += p.bot ? p.hp : (players.get(p.id)?.hp ?? 0);
    }
    let win = -1;
    if (!alive[0] && alive[1]) win = 1;
    else if (!alive[1] && alive[0]) win = 0;
    else if (!alive[0] && !alive[1]) win = 2; // double élimination : nul
    else if (now >= g.subEnd) win = hp[0] === hp[1] ? 2 : hp[0] > hp[1] ? 0 : 1;
    if (win < 0) return;
    if (win < 2) {
      round.sc[win]++;
      for (const p of parts.values()) if (p.team === win) p.pts = (p.pts ?? 0) + 100;
    }
    sendArena({ t: 'aevt', k: 'gfwin', team: win === 2 ? -1 : win, n: g.sub });
    if (win < 2 && round.sc[win] >= info().lim) { endRound(now); return; }
    g.pauseUntil = now + GF_PAUSE_MS;
    snapshot(now, true);
  }

  // --- ÉLIMINATION CONFIRMÉE : quenelles lâchées par les victimes ---------------
  let tagSeq = 0;
  function tickTags(now) {
    const tags = round.tags;
    for (let i = tags.length - 1; i >= 0; i--) {
      const t = tags[i];
      if (now > t.until) { tags.splice(i, 1); continue; }
      for (const c of parts.values()) {
        if (c.team < 0 || (c.bot && !c.alive)) continue;
        const cp = posOf(c);
        if (!cp || (cp.y ?? 0) > 1.6 || Math.hypot(cp.x - t.x, cp.z - t.z) > 1.5) continue;
        tags.splice(i, 1);
        if (c.team !== t.vt) {
          round.sc[c.team]++;
          c.pts = (c.pts ?? 0) + 50;
          c.conf = (c.conf ?? 0) + 1;
          sendArena({ t: 'aevt', k: 'conf', id: c.id, name: c.name, team: c.team });
        } else {
          c.pts = (c.pts ?? 0) + 25;
          sendArena({ t: 'aevt', k: 'deny', id: c.id, name: c.name, team: c.team });
        }
        snapshot(now, true);
        break;
      }
    }
  }

  // --- DOMINATION : trois points à prendre et à tenir ----------------------------
  const DOM_LETTERS = ['A', 'B', 'C'];
  function tickDom(now, dt) {
    for (let i = 0; i < round.dom.length; i++) {
      const d = round.dom[i];
      const inside = [0, 0];
      const who = [];
      for (const c of parts.values()) {
        if (c.team < 0 || (c.bot && !c.alive)) continue;
        const cp = posOf(c);
        if (!cp || (cp.y ?? 0) > 1.6 || Math.hypot(cp.x - d.x, cp.z - d.z) > DOM_R) continue;
        inside[c.team]++;
        who.push(c);
      }
      if (inside[0] && inside[1]) continue; // contesté : rien ne bouge
      const t = inside[0] ? 0 : inside[1] ? 1 : -1;
      const dir = t === 0 ? -1 : 1;
      if (t >= 0 && d.owner !== t) {
        d.prog += dir * dt / 5 * Math.min(2, 0.7 + 0.3 * (inside[t])) * (d.owner === -1 ? 1 : 0.8);
        if (Math.abs(d.prog) >= 1) {
          d.prog = dir;
          d.owner = t;
          for (const c of who) c.pts = (c.pts ?? 0) + 150;
          sendArena({ t: 'aevt', k: 'dom', i, l: DOM_LETTERS[i], team: t, name: who[0]?.name ?? '' });
          snapshot(now, true);
        }
      } else if (t < 0 && d.owner < 0) {
        d.prog -= Math.sign(d.prog) * Math.min(Math.abs(d.prog), dt / 8); // personne : la jauge retombe
      } else if (t === d.owner) {
        d.prog = d.owner === 0 ? -1 : 1;
      }
    }
    for (const d of round.dom) if (d.owner >= 0) round.domAcc[d.owner] += dt / 1.5;
    for (let t = 0; t < 2; t++) {
      while (round.domAcc[t] >= 1) { round.domAcc[t] -= 1; round.sc[t]++; }
    }
  }

  // --- ZOMBIES : vagues, barricades, bonus, caisse mystère ---------------------
  // Les bots deviennent des zombies : ils sortent des portes des immeubles
  // (ZDOORS), arrachent les planches de la barricade, puis foncent sur le
  // vivant le plus proche et frappent au corps à corps. Une vague = un quota
  // de zombies ; vague nettoyée → 9 s de répit, les tombés reviennent.
  const ZDMG = [24, 30, 38, 45];      // dégâts d'un coup de griffe selon la difficulté
  const ZSPD = [0.9, 1, 1.1, 1.2];
  const POW_KINDS = ['max', 'insta', 'x2', 'bouchon', 'charpentier'];
  let powSeq = 0;
  const zmult = (now) => (now < round.zw.x2 ? 2 : 1);
  const zst = (p) => (p.zst ??= { pts: 0, rev: 0, boss: 0, down: 0 });
  const zpts = (p, n, now) => {
    if (!p || p.bot) return;
    const g = Math.round(n * zmult(now) * (round.zmod === 'brouillard' ? 1.25 : 1));
    p.pts = (p.pts ?? 0) + g;
    if (g > 0) zst(p).pts += g;
  };
  const doorOut = (i, k) => { const [x, z, nx, nz] = ZDOORS[i]; return [x + nx * k, z + nz * k]; };
  // TYPES DE ZOMBIES (13/12/2026, « arène zombies v2 » demandée par Polo) :
  // les vagues mélangent marcheurs et coureurs, puis des spécialistes —
  //   bouchon : le Gros Bouchon, lent et costaud, qui CHARGE quand il voit sa proie
  //   cracheur : garde ses distances et crache des flaques d'acide (6 s)
  //   fut     : kamikaze qui porte un fût de Beaujolais — explose au contact,
  //             ou quand on l'abat (la horde autour y passe aussi)
  //   boss    : toutes les 5 vagues, « le Grand Gnafron » (voir tickBoss)
  // Code envoyé aux clients (instantané, champ `zk`) : allure et taille.
  const ZCODE = { marcheur: 0, coureur: 1, bouchon: 2, cracheur: 3, fut: 4, boss: 9 };
  const ZKIND = {
    bouchon: { hp: 4.5, spd: 0.95, dmg: 1.6, from: 4, w: (n) => Math.min(0.16, 0.05 + (n - 4) * 0.015), max: (n) => 2 + Math.floor(n / 8) },
    fut: { hp: 0.5, spd: 3.1, dmg: 0, from: 5, w: (n) => Math.min(0.14, 0.06 + (n - 5) * 0.012), max: () => 3 },
    cracheur: { hp: 0.8, spd: 1.5, dmg: 0.7, from: 6, w: (n) => Math.min(0.15, 0.06 + (n - 6) * 0.012), max: () => 3 },
  };
  const BOSS_EVERY = 5;
  const bossEvery = () => (round?.zmod === 'gnafron' ? 3 : BOSS_EVERY); // Jour du Gnafron
  // (ZBODIES_MAX : réserve de corps, en tête de fichier)
  const ACID = { r: 1.9, dur: 6000, dmg: 7, every: 500, flight: 750, cool: 3400 };
  const zAlive = (kind) => { let n = 0; for (const o of bots.values()) if (o.alive && o.zkind === kind) n++; return n; };
  function pickKind(n) {
    let r = Math.random();
    for (const [k, d] of Object.entries(ZKIND)) {
      const beau = round.zmod === 'beaujolais' && k === 'fut'; // Nuit du Beaujolais nouveau
      if (n < (beau ? 2 : d.from)) continue;
      const w = beau ? Math.min(0.32, d.w(Math.max(n, 5)) * 2.5) : d.w(n);
      if (r < w && zAlive(k) < (beau ? 9 : d.max(n))) return k;
      r -= w;
    }
    return Math.random() < Math.min(0.85, Math.max(0, (n - 2) * 0.22)) ? 'coureur' : 'marcheur';
  }
  // Explosion VENUE DES ZOMBIES (kamikaze, poings du boss) : elle blesse les
  // vivants — contrairement aux grenades des joueurs en mode zombies — et,
  // pour le fût, les zombies autour (crédités à celui qui l'a fait sauter).
  // quiet : frappe déjà annoncée par un cercle (poing, bouteilles) — le client
  // joue lui-même l'impact à l'échéance, pas de 2e explosion
  function zBlast(x, z, R, dmgHumans, dmgZombies, src, killer, weapon, now, quiet = false) {
    if (!quiet) sendArena({ t: 'boom', k: 'z', p: [Math.round((x + OX) * 100) / 100, 0.6, Math.round(z * 100) / 100], r: R });
    if (dmgHumans > 0) {
      for (const p of humans()) {
        const e = players.get(p.id);
        if (gone(p) || !e || e.hp <= 0) continue;
        const q = posOf(p);
        if (!q) continue;
        const d = Math.hypot(q.x - x, q.z - z) + Math.max(0, (q.y ?? 0) - 1.5) * 0.8;
        if (d > R || !clearShot(x, 0.8, z, q.x, (q.y ?? 0) + 1, q.z)) continue;
        damageHumanBy(src, p, Math.round(dmgHumans * (1 - 0.6 * d / R)), now, weapon);
      }
    }
    if (dmgZombies > 0) {
      for (const o of [...bots.values()]) {
        if (!o.alive || o === src || o.zkind === 'boss') continue;
        const d = Math.hypot(o.x - x, o.z - z);
        if (d <= R) damageBot(killer, o, Math.round(dmgZombies * (1 - 0.5 * d / R)), now, WPN.kamikaze);
      }
    }
  }
  // flaques d'acide du cracheur (instantané `za`) : 7 PV toutes les 0,5 s
  function tickAcid(now) {
    const list = round.acid;
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (now > a.until) { list.splice(i, 1); continue; }
      if (now < a.at || now < (a.next ?? 0)) continue;
      a.next = now + ACID.every;
      for (const p of humans()) {
        const e = players.get(p.id);
        if (gone(p) || !e || e.hp <= 0) continue;
        const q = posOf(p);
        if (!q || (q.y ?? 0) > 1.2) continue;
        if (Math.hypot(q.x - a.x, q.z - a.z) < ACID.r) damageHumanBy(parts.get(a.by) ?? null, p, ACID.dmg, now, WPN.acide);
      }
    }
    // frappes programmées des zombies (poings du boss, bouteilles) : { at, x, z, R, D, by, w }
    for (let i = round.zhits.length - 1; i >= 0; i--) {
      const h = round.zhits[i];
      if (now < h.at) continue;
      round.zhits.splice(i, 1);
      const by = bots.get(h.by);
      zBlast(h.x, h.z, h.R, h.D, 0, by?.alive ? by : null, null, h.w, now, true);
    }
  }
  function zSpawn(b, now, boss = false) {
    // une des trois portes les plus proches d'un vivant (au hasard)
    const alive = humans().filter((p) => !gone(p)).map(posOf).filter(Boolean);
    const order = ZDOORS.map((d, i) => {
      let best = 1e9;
      for (const q of alive) best = Math.min(best, Math.hypot(q.x - d[0], q.z - d[1]));
      return [best, i];
    }).sort((a, c) => a[0] - c[0]);
    const i = order[Math.floor(Math.random() * Math.min(3, order.length))][1];
    const [x, z] = doorOut(i, 0.4);
    const n = round.zw.n;
    // coureurs à partir de la 3e vague, puis les spécialistes (ZKIND)
    const kind = boss ? 'boss' : pickKind(n);
    const K = ZKIND[kind];
    const hn = Math.max(1, humans().length);
    const hp = kind === 'boss'
      ? Math.round((2200 + 800 * (n / bossEvery() - 1)) * (1 + 0.65 * (hn - 1)) * [0.75, 1, 1.15, 1.3][cfg.diff])
      : Math.round(round.zw.hp * (K?.hp ?? 1));
    const spd = kind === 'boss' ? 1.6 : kind === 'coureur' ? 4.3 + Math.min(0.9, n * 0.05)
      : K ? K.spd * (kind === 'fut' ? 1 + Math.min(0.25, n * 0.01) : 1) : 1.35 + Math.random() * 0.45;
    Object.assign(b, {
      x, z, y: 0, ry: yawTo(ZDOORS[i][2], ZDOORS[i][3]), hp, hpMax: hp, alive: true, path: null, target: null,
      zs: 'door', door: i, nextFireAt: now + 900 + Math.random() * 600, repathAt: 0,
      zspd: spd * ZSPD[cfg.diff], zkind: kind,
      shieldUntil: 0, stunUntil: 0, chargeAt: now + 2500, chargeUntil: 0, spitAt: now + 2000,
      slamAt: now + 2500, bottlesAt: now + 6000, summoned: 0,
    });
    if (kind === 'boss') {
      round.zw.bossId = b.id;
      // il défonce la barricade d'un coup
      round.doors[i].planks = 0;
      sendArena({ t: 'aevt', k: 'plank', i, n: 0, z: b.id });
      sendArena({ t: 'aevt', k: 'zboss', id: b.id, n });
    }
  }
  function startWave(now) {
    const zw = round.zw;
    zw.pauseUntil = 0;
    zw.n++;
    round.sc[0] = zw.n;
    const hn = Math.max(1, humans().length);
    zw.toSpawn = 4 + zw.n * 3 + Math.max(0, zw.n - 4) * 2 + (hn - 1) * (2 + zw.n); // la horde gonfle après la vague 4
    zw.hp = Math.min(1100, 70 + (zw.n - 1) * 40 + Math.max(0, zw.n - 8) * 40);
    if (round.zmod === 'traboules') { zw.hp = Math.round(zw.hp * 0.7); zw.toSpawn = Math.round(zw.toSpawn * 1.3); } // Soirée traboules
    zw.spawnAt = now + 1500;
    // BOSS toutes les 5 vagues : il arrive 4 s après le début, la horde est
    // réduite de moitié (il en rappelle en cours de combat)
    zw.boss = zw.n % bossEvery() === 0 ? now + 4000 : 0;
    zw.bossId = null;
    if (zw.boss) zw.toSpawn = Math.ceil(zw.toSpawn / 2);
    // les tombés de la vague précédente reviennent, vie et grenades pleines
    for (const p of humans()) {
      const e = players.get(p.id);
      if (!p.out || !e) continue;
      p.out = false;
      e.hp = 100;
      p.shieldUntil = now + SPAWN_SHIELD_MS;
      giveNades(p); sendInv(p);
      const sp = spawnFor(p);
      sendTo(p.id, { t: 'arenaSpawn', p: [sp.x + OX, 0.2, sp.z], ry: sp.ry, start: 1 });
    }
    sendArena({ t: 'aevt', k: 'zwave', n: zw.n });
    snapshot(now, true);
  }
  function dropPow(x, z, now) {
    const zw = round.zw;
    const q = round.zmod === 'quenelles'; // Quenelles à volonté
    if (round.pows.length >= (q ? 5 : 3) || now - zw.lastPow < (q ? 6000 : 12000) || Math.random() > (q ? 0.15 : 0.075)) return;
    zw.lastPow = now;
    const [fx, fz] = freeNear(x, z);
    round.pows.push({ id: `w${(powSeq++).toString(36)}`, k: pick(POW_KINDS), x: fx, z: fz, until: now + 28000 });
    snapshot(now, true);
  }
  function takePow(w, p, now) {
    const zw = round.zw;
    if (w.k === 'max') {
      for (const h of humans()) { giveNades(h); sendInv(h); }
    } else if (w.k === 'insta') zw.insta = now + 25000;
    else if (w.k === 'x2') zw.x2 = now + 25000;
    else if (w.k === 'charpentier') {
      for (const d of round.doors) d.planks = ZPLANKS;
      zpts(p, 200, now);
    } else if (w.k === 'bouchon') {
      // BOUCHON ATOMIQUE : tous les zombies debout tombent d'un coup
      for (const b of bots.values()) {
        if (!b.alive) continue;
        if (b.zkind === 'boss') damageBot(p, b, Math.round(b.hpMax * 0.2), now, WPN.bouchon); // le géant encaisse 20 %
        else { b.blown = true; registerKill(null, b, now, WPN.bouchon); } // (les fûts ne sautent pas)
      }
      for (const h of humans()) zpts(h, 400, now);
    }
    sendArena({ t: 'aevt', k: 'zpow', w: w.k, id: p.id, name: p.name });
    snapshot(now, true);
  }
  function tickZombies(now) {
    const zw = round.zw;
    tickDown(now);
    // rituel du Roi : sans personne au pied de la statue, la veille retombe
    const egg = round.egg;
    if (egg?.st === 1 && egg.prog > 0 && !zw.pauseUntil && now - egg.last > 1500) egg.prog = Math.max(0, egg.prog - 66 * 0.5);
    if (zw.pauseUntil) {
      if (now >= zw.pauseUntil) startWave(now);
      return;
    }
    let alive = 0;
    for (const b of bots.values()) if (b.alive) alive++;
    tickAcid(now);
    if (zw.boss && now >= zw.boss) {
      // le boss prend un corps libre (ou celui du zombie le plus loin)
      let b = [...bots.values()].find((x) => !x.alive);
      if (!b) b = [...bots.values()].sort((a, c) => (c.zs === 'door') - (a.zs === 'door'))[0];
      if (b) { if (!b.alive) alive++; zSpawn(b, now, true); zw.boss = 0; }
    }
    if (zw.toSpawn > 0 && now >= zw.spawnAt && alive < bots.size) {
      const b = [...bots.values()].find((x) => !x.alive && now >= (x.deadAt ?? 0) + 1500);
      if (b) {
        zSpawn(b, now);
        zw.toSpawn--;
        zw.spawnAt = now + Math.max(280, 2000 - zw.n * 120) / Math.sqrt(Math.max(1, humans().length)) * (round.zmod === 'traboules' ? 0.5 : 1);
      }
    }
    if (zw.toSpawn <= 0 && alive === 0 && !zw.boss && round.st === 'play') {
      zw.pauseUntil = now + 9000;
      for (const h of humans()) {
        if (h.out) continue;
        zpts(h, 50 + zw.n * 10, now);
        h.mat = (h.mat ?? 0) + 4 + Math.floor(zw.n / 2); // matériaux de fin de vague
      }
      sendArena({ t: 'aevt', k: 'zclear', n: zw.n });
      snapshot(now, true);
      return;
    }
    // bonus au sol : ramassés par le premier vivant qui passe dessus
    for (let i = round.pows.length - 1; i >= 0; i--) {
      const w = round.pows[i];
      if (now > w.until) { round.pows.splice(i, 1); snapshot(now, true); continue; }
      for (const p of humans()) {
        const e = players.get(p.id);
        if (p.out || !e || e.hp <= 0) continue;
        const q = posOf(p);
        if (!q || q.y > 3 || Math.hypot(q.x - w.x, q.z - w.z) > 1.6) continue;
        round.pows.splice(i, 1);
        takePow(w, p, now);
        break;
      }
    }
    // PIGEONS ZOMBIES : qui se perche hors d'atteinte (tour, piles de
    // conteneurs) plus de 12 s se fait piquer dessus
    for (const p of humans()) {
      const q = posOf(p);
      if (!q || gone(p)) { p.highSince = 0; continue; }
      // (sur un échafaudage, les zombies peuvent monter : pas de pigeons)
      if (q.y < 3.2 || scafUnder(q)) { p.highSince = 0; p.pigeonWarned = false; continue; }
      if (!p.highSince) p.highSince = now;
      if (now - p.highSince < 12000 || now < (p.pigeonAt ?? 0)) continue;
      if (!p.pigeonWarned) sendTo(p.id, { t: 'aevt', k: 'pigeons', id: p.id });
      p.pigeonWarned = true;
      p.pigeonAt = now + 1700;
      damageHumanBy(null, p, 12, now, WPN.pigeon);
    }
    tickBuilds(now);
    // plus aucun vivant : la partie est finie
    const hs = humans();
    // (un Saint-Joseph qui doit encore relever son homme garde la partie en vie)
    if (hs.length && hs.every((p) => gone(p) && !p.down?.self)) endRound(now);
  }
  // Le haut de quel échafaudage ce point occupe-t-il ? (null : aucun)
  function scafUnder(q) {
    if (!round?.builds) return null;
    for (const b of round.builds) {
      if (b.k !== 'echaf') continue;
      if (Math.abs(q.x - b.x) < 1.35 && Math.abs(q.z - b.z) < 1.35 && Math.abs((q.y ?? 0) - scafTop(b.lv)) < 0.8) return b;
    }
    return null;
  }
  // PIÈGES : trappes qui s'ouvrent sous les zombies, claymores qui sautent
  function tickBuilds(now) {
    const list = round.builds;
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i];
      if (t.k === 'trappe') {
        const open = now < t.openUntil;
        if (!open && now < t.armedAt) continue; // se réarme
        let fired = false;
        for (const b of bots.values()) {
          if (!b.alive || b.zs === 'fall' || b.zs === 'door' || (b.y ?? 0) > 0.3 || b.zkind === 'boss') continue;
          if (Math.abs(b.x - t.x) > TRAP.s / 2 || Math.abs(b.z - t.z) > TRAP.s / 2) continue;
          if (!open && !fired) { t.openUntil = now + TRAP.open; t.armedAt = now + TRAP.rearm; fired = true; }
          b.zs = 'fall'; b.fallAt = now; b.trapBy = t.by; b.path = null;
        }
        if (fired) { sendArena({ t: 'aevt', k: 'trap', id: t.id }); snapshot(now, true); }
      } else if (t.k === 'clay') {
        if (now < t.armedAt) continue;
        const fx = -Math.sin(t.r), fz = -Math.cos(t.r);
        for (const b of bots.values()) {
          if (!b.alive || (b.y ?? 0) > 1 || b.zs === 'door') continue;
          const dx = b.x - t.x, dz = b.z - t.z, d = Math.hypot(dx, dz);
          if (d > CLAY.range || d < 0.05 || (dx * fx + dz * fz) / d < CLAY.cos) continue;
          list.splice(i, 1);
          sendArena({ t: 'boom', k: 'f', p: [Math.round((t.x + OX) * 100) / 100, 0.4, Math.round(t.z * 100) / 100] });
          explode(t.x + fx * 0.6, 0.6, t.z + fz * 0.6, t.by, WPN.claymore, now, CLAY.radius, CLAY.damage);
          snapshot(now, true);
          break;
        }
      }
    }
  }
  // Comportements propres aux spécialistes ; true = il a joué son tour
  function zSpecial(b, tgt, tp, now, dt) {
    const dx = tp.x - b.x, dz = tp.z - b.z, d = Math.hypot(dx, dz);
    const ground = (tp.y ?? 0) < 1.3;
    if (b.zkind === 'fut') {
      // au contact : il saute (et lui avec)
      if (d < 1.9 && ground) {
        zBlast(b.x, b.z, 4.2, 70, 60, b, null, WPN.kamikaze, now);
        b.blown = true;
        registerKill(null, b, now, WPN.kamikaze);
        return true;
      }
      return false;
    }
    if (b.zkind === 'bouchon') {
      // CHARGE : en ligne droite, ×3,4, quand la proie est à 4–11 m et à vue
      if (now < b.chargeUntil) {
        const st = b.zspd * 3.4 * dt;
        const nx = b.x + b.cdx * st, nz = b.z + b.cdz * st;
        if (isBlocked(nx, nz)) { b.chargeUntil = 0; b.stunUntil = now + 900; return true; } // dans le mur : sonné
        b.x = nx; b.z = nz; b.moved = true;
        if (d < 1.7 && !b.chargeHit) {
          b.chargeHit = true;
          sendArena({ t: 'shot', id: b.id, a: [b.x + OX, 1.3, b.z], b: [tp.x + OX, (tp.y ?? 0) + 1.2, tp.z], melee: 1, z: 1 });
          damageHumanBy(b, tgt, 38 + Math.min(20, round.zw.n), now, WPN.zombie);
        }
        return true;
      }
      if (now >= b.chargeAt && d > 4 && d < 11 && ground && walkable(b.x, b.z, tp.x, tp.z)) {
        b.chargeAt = now + 6500; b.chargeUntil = now + 1150; b.chargeHit = false;
        b.cdx = dx / d; b.cdz = dz / d; b.ry = yawTo(dx, dz);
        sendArena({ t: 'aevt', k: 'zcharge', id: b.id });
        return true;
      }
      return false;
    }
    if (b.zkind === 'cracheur') {
      // à 6–13 m et à vue : il s'arrête et crache (la flaque tombe 0,75 s après)
      if (d < 13 && d > 3 && clearShot(b.x, 1.6, b.z, tp.x, (tp.y ?? 0) + 1, tp.z)) {
        b.ry = yawTo(dx, dz);
        if (now >= b.spitAt) {
          b.spitAt = now + ACID.cool;
          const lead = Math.min(2.5, d * 0.12);
          const ax = tp.x + (tgt.vx ?? 0) * 0 + (Math.random() - 0.5) * lead, az = tp.z + (Math.random() - 0.5) * lead;
          round.acid.push({ x: ax, z: az, at: now + ACID.flight, until: now + ACID.flight + ACID.dur, by: b.id });
          sendArena({ t: 'boom', k: 'a', p: [Math.round((ax + OX) * 100) / 100, 0.05, Math.round(az * 100) / 100], from: [Math.round((b.x + OX) * 100) / 100, 1.6, Math.round(b.z * 100) / 100], in: ACID.flight, dur: ACID.dur, r: ACID.r });
          snapshot(now, true);
        }
        if (d > 6) return true; // il reste à distance
      }
      return false;
    }
    if (b.zkind === 'boss') return tickBoss(b, tgt, tp, d, dx, dz, now);
    return false;
  }
  // LE GRAND GNAFRON (boss) : poings qui écrasent le sol devant lui (cercle
  // rouge 0,9 s avant), salves de bouteilles sur qui se tient loin, rappel de
  // la horde aux deux tiers et au tiers de sa vie, enragé sous 30 %.
  function tickBoss(b, tgt, tp, d, dx, dz, now) {
    const frac = b.hp / b.hpMax;
    const rage = frac < 0.3;
    if (rage && !b.raged) { b.raged = true; b.zspd *= 1.45; sendArena({ t: 'aevt', k: 'zrage', id: b.id }); }
    for (const [lvl, bit] of [[0.66, 1], [0.33, 2]]) {
      if (frac < lvl && !(b.summoned & bit)) {
        b.summoned |= bit;
        const extra = 3 + humans().length * 2;
        round.zw.toSpawn += extra;
        round.zw.spawnAt = Math.min(round.zw.spawnAt, now + 600);
        sendArena({ t: 'aevt', k: 'zsum', id: b.id, n: extra });
      }
    }
    // poings : au corps à corps, frappe programmée devant lui
    if (d < 4.2 && now >= b.slamAt) {
      b.slamAt = now + (rage ? 1900 : 2700);
      b.ry = yawTo(dx, dz);
      const sx = b.x + (dx / (d || 1)) * Math.min(2.2, d), sz = b.z + (dz / (d || 1)) * Math.min(2.2, d);
      const delay = rage ? 700 : 900;
      sendArena({ t: 'boom', k: 'm', p: [Math.round((sx + OX) * 100) / 100, 0.1, Math.round(sz * 100) / 100], in: delay, r: 3.6 });
      sendArena({ t: 'aevt', k: 'zslam', id: b.id });
      round.zhits.push({ at: now + delay, x: sx, z: sz, R: 3.6, D: rage ? 70 : 55, by: b.id, w: WPN.gnafron });
      return true;
    }
    if (d < 2.4) { b.ry = yawTo(dx, dz); return true; } // il attend son coup
    // bouteilles de Beaujolais sur le vivant le plus éloigné
    if (now >= b.bottlesAt) {
      b.bottlesAt = now + (rage ? 5000 : 7000);
      let far = null, fd = 9;
      for (const p of humans()) {
        const q = posOf(p);
        if (gone(p) || !q) continue;
        const dd = Math.hypot(q.x - b.x, q.z - b.z);
        if (dd > fd) { fd = dd; far = q; }
      }
      if (far) {
        for (let i = 0; i < 3; i++) {
          const x = far.x + rnd(-2.4, 2.4), z = far.z + rnd(-2.4, 2.4), delay = 1200 + i * 320;
          sendArena({ t: 'boom', k: 'q', p: [Math.round((x + OX) * 100) / 100, 0.1, Math.round(z * 100) / 100], in: delay, r: 2.6 });
          round.zhits.push({ at: now + delay, x, z, R: 2.6, D: 32, by: b.id, w: WPN.gnafron });
        }
        sendArena({ t: 'aevt', k: 'zbottles', id: b.id });
      }
    }
    return false;
  }
  // Un zombie : porte → barricade → entrée → chasse au vivant le plus proche
  function tickZombie(b, dt, now) {
    if (!b.alive) return;
    b.wpn = 0;
    const D = ZDOORS[b.door];
    const spd = b.zspd * (now < (b.stunUntil ?? 0) ? 0.35 : 1);
    const toward = (tx, tz, sp) => {
      const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
      const st = sp * dt;
      if (d <= st) { b.x = tx; b.z = tz; } else { b.x += (dx / d) * st; b.z += (dz / d) * st; }
      if (d > 0.05) b.ry = yawTo(dx, dz);
      b.moved = true;
      return d;
    };
    if (b.zs === 'door' && b.zkind === 'boss') b.zs = 'in';
    if (b.zs === 'door') {
      const [bx, bz] = doorOut(b.door, ZBAR - 0.7);
      if (toward(bx, bz, Math.min(spd, 1.6)) > 0.05) return;
      const door = round.doors[b.door];
      b.ry = yawTo(D[2], D[3]);
      if (door.planks > 0) {
        if (now >= b.nextFireAt) {
          b.nextFireAt = now + 1500 / ZSPD[cfg.diff];
          door.planks--;
          sendArena({ t: 'aevt', k: 'plank', i: b.door, n: door.planks, z: b.id });
        }
        return;
      }
      b.zs = 'in';
    }
    if (b.zs === 'in') {
      const [ix, iz] = doorOut(b.door, 6.5);
      if (toward(ix, iz, spd) < 0.3) { b.zs = 'hunt'; b.repathAt = 0; }
      return;
    }
    // TRAPPE ouverte sous ses pieds : il tombe, puis c'est fini pour lui
    if (b.zs === 'fall') {
      b.y = (b.y ?? 0) - 7 * dt;
      b.moved = true;
      if (now - b.fallAt > 450) registerKill(parts.get(b.trapBy) ?? null, b, now, WPN.trappe);
      return;
    }
    // ÉCHAFAUDAGE : il grimpe à l'échelle (ou en redescend)
    if (b.zs === 'climb' || b.zs === 'down') {
      const sc = round.builds.find((x) => x.id === b.sc);
      if (!sc) { b.zs = 'hunt'; b.y = 0; b.sc = null; return; }
      const L = scafLadder(sc);
      b.x = L.x; b.z = L.z; b.ry = yawTo(L.nx, L.nz); b.moved = true;
      if (b.zs === 'climb') {
        b.y = Math.min(L.top, (b.y ?? 0) + 1.5 * dt);
        if (b.y >= L.top) { b.zs = 'top'; b.x = L.x + L.nx * 0.9; b.z = L.z + L.nz * 0.9; }
      } else {
        b.y = Math.max(0, (b.y ?? 0) - 2.2 * dt);
        if (b.y <= 0) { b.zs = 'hunt'; b.sc = null; }
      }
      return;
    }
    // aller quelque part au sol : ligne droite si rien ne gêne, sinon A*
    const goTo = (gx, gz) => {
      if (walkable(b.x, b.z, gx, gz)) { b.path = null; toward(gx, gz, spd); return; }
      if (!b.path || b.pathI >= b.path.length || now >= b.repathAt) {
        b.path = findPath(b.x, b.z, gx, gz); b.pathI = 0; b.repathAt = now + 700;
      }
      if (b.path && b.pathI < b.path.length) {
        const [wx, wz] = b.path[b.pathI];
        if (toward(wx, wz, spd) < 0.05) b.pathI++;
      }
    };
    // SINGE À CYMBALES : plus rien d'autre ne compte
    const lure = round.lure && now < round.lure.until ? round.lure : null;
    if (lure) {
      if (b.zs === 'top') { b.zs = 'down'; return; }
      if (Math.hypot(lure.x - b.x, lure.z - b.z) > 1.2) goTo(lure.x, lure.z);
      else b.ry = yawTo(lure.x - b.x, lure.z - b.z);
      return;
    }
    // chasse : le vivant le plus proche (re-choisi toutes les 0,5 s)
    if (now >= (b.pickAt ?? 0)) {
      b.pickAt = now + 500;
      let best = null, bd = 1e9;
      for (const p of humans()) {
        const e = players.get(p.id);
        if (gone(p) || !e || e.hp <= 0) continue;
        const q = posOf(p);
        if (!q) continue;
        const d = Math.hypot(q.x - b.x, q.z - b.z) + Math.max(0, q.y - 2) * (scafUnder(q) ? 1 : 4);
        if (d < bd) { bd = d; best = p; }
      }
      b.target = best?.id ?? null;
    }
    let tgt = b.target ? parts.get(b.target) : null;
    if (tgt && gone(tgt)) { tgt = null; b.target = null; b.pickAt = 0; } // à terre : il cherche ailleurs
    const tp = tgt ? posOf(tgt) : null;
    const claw = (dx, dz) => {
      b.ry = yawTo(dx, dz);
      if (now < b.nextFireAt) return;
      b.nextFireAt = now + (b.zkind === 'bouchon' ? 1500 : 1150);
      sendArena({ t: 'shot', id: b.id, a: [b.x + OX, (b.y ?? 0) + 1.3, b.z], b: [tp.x + OX, (tp.y ?? 0) + 1.2, tp.z], melee: 1, z: 1 });
      damageHumanBy(b, tgt, Math.round((ZDMG[cfg.diff] + Math.min(15, round.zw.n)) * (ZKIND[b.zkind]?.dmg ?? 1)), now, WPN.zombie);
    };
    if (tp && b.zs === 'hunt' && zSpecial(b, tgt, tp, now, dt)) return;
    // en haut d'un échafaudage : on y poursuit sa proie, sinon on redescend
    if (b.zs === 'top') {
      const sc = round.builds.find((x) => x.id === b.sc);
      if (!sc) { b.zs = 'hunt'; b.y = 0; return; }
      b.y = scafTop(sc.lv);
      if (!tp || scafUnder(tp) !== sc) {
        const L = scafLadder(sc);
        if (toward(L.x + L.nx * 0.9, L.z + L.nz * 0.9, spd) < 0.1) b.zs = 'down';
        return;
      }
      const dx = tp.x - b.x, dz = tp.z - b.z;
      if (Math.hypot(dx, dz) < 1.45) { claw(dx, dz); return; }
      const h = SCAF.s / 2 - 0.25;
      toward(Math.max(sc.x - h, Math.min(sc.x + h, tp.x)), Math.max(sc.z - h, Math.min(sc.z + h, tp.z)), spd);
      return;
    }
    if (!tp) { toward(0, 0, spd * 0.6); return; }
    const dx = tp.x - b.x, dz = tp.z - b.z, d = Math.hypot(dx, dz), dy = (tp.y ?? 0) - (b.y ?? 0);
    // à portée de griffes (jusqu'au toit d'un conteneur, en se hissant)
    const perch = (tp.y ?? 0) > 1.2 && b.zkind !== 'boss' ? scafUnder(tp) : null;
    if (d < 1.45 && dy < 2.9 && !perch) { claw(dx, dz); return; }
    // sa proie est montée sur un échafaudage : il prend l'échelle
    if (perch) {
      const sc = perch;
      {
        const L = scafLadder(sc);
        if (Math.hypot(L.x - b.x, L.z - b.z) < 0.6) { b.zs = 'climb'; b.sc = sc.id; b.path = null; return; }
        goTo(L.x, L.z);
        return;
      }
    }
    goTo(tp.x, tp.z);
    // ils ne se fondent pas les uns dans les autres
    for (const o of bots.values()) {
      if (o === b || !o.alive) continue;
      const ox = b.x - o.x, oz = b.z - o.z, od = Math.hypot(ox, oz);
      if (od > 0.01 && od < 0.75) {
        const nx = b.x + (ox / od) * (0.75 - od) * 0.5, nz = b.z + (oz / od) * (0.75 - od) * 0.5;
        if (!isBlocked(nx, nz)) { b.x = nx; b.z = nz; }
      }
    }
  }

  // --- MORTIER DES POSTES AVANCÉS ---------------------------------------------------
  // Un tir = trois obus dispersés autour du point visé sur la carte, 2,4 s de
  // vol. Le mortier d'un camp ne sert qu'à son équipe (sauf mêlée et zombies),
  // puis se recharge (25 s, 15 s contre les zombies).
  const mortarAt = [0, 0];
  function fireMortar(part, msg, now) {
    const e = players.get(part.id);
    if (!e || e.hp <= 0 || part.out || !round || round.st !== 'play' || noMortar(round.mode) || round.gf?.pauseUntil) return;
    const i = Number(msg.i) === 1 ? 1 : 0;
    if (info().teams && round.mode !== 'zombie' && part.team !== i) return;
    if (now < mortarAt[i]) return;
    const [mx, mz] = fobXZ(i, FOB.mortar.x, FOB.mortar.z);
    const pp = posOf(part);
    if (!pp || Math.hypot(pp.x - mx, pp.z - mz) > 3.4) return;
    const p = Array.isArray(msg.p) ? msg.p.map(Number) : null;
    if (!p || p.length !== 2 || p.some((v) => !Number.isFinite(v))) return;
    const tx = Math.max(-ARENA.W / 2 + 2, Math.min(ARENA.W / 2 - 2, p[0]));
    const tz = Math.max(-ARENA.D / 2 + 2, Math.min(ARENA.D / 2 - 2, p[1]));
    if (Math.hypot(tx - mx, tz - mz) < 12) return; // trop près : on se tirerait dessus
    mortarAt[i] = now + (round.mode === 'zombie' ? 15000 : 25000);
    sendArena({ t: 'aevt', k: 'mortar', i, id: part.id, name: part.name });
    for (let s = 0; s < 3; s++) {
      const a = Math.random() * Math.PI * 2, r = s ? 1.5 + Math.random() * 2.2 : Math.random() * 0.8;
      const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
      const delay = 2400 + s * 420;
      sendArena({ t: 'boom', k: 'm', p: [Math.round((x + OX) * 100) / 100, 0.1, Math.round(z * 100) / 100], in: delay });
      pending.push({ at: now + delay, x, y: 0.1, z, by: part.id, w: WPN.mortier, R: 6.2, D: 115 });
    }
    snapshot(now, true);
  }

  function endRound(now) {
    const m = round.mode;
    round.st = 'inter';
    round.endAt = now + INTER_MS;
    const ranked = [...parts.values()].sort((a, b) => b.k - a.k || a.d - b.d);
    if (m === 'zombie') {
      // BILAN : vague atteinte, durée, et par vivant [id, élim., points gagnés,
      // relèves, boss abattus, fois à terre] ; Roi réveillé ou non
      round.win = {
        zw: round.zw.n, dur: Math.round((now - round.startAt) / 1000), roi: round.egg?.st === 2 ? 1 : 0, mod: round.zmod,
        st: humans().map((p) => [p.id, p.k, p.zst?.pts ?? 0, p.zst?.rev ?? 0, p.zst?.boss ?? 0, p.zst?.down ?? 0]),
      };
      for (const b of bots.values()) { b.alive = false; b.respawnAt = Infinity; b.target = null; }
    } else if (info().teams) {
      round.win = round.sc[0] === round.sc[1] ? { draw: 1 } : { team: round.sc[0] > round.sc[1] ? 0 : 1 };
    } else {
      round.win = ranked[0] ? { id: ranked[0].id, name: ranked[0].name } : { draw: 1 };
    }
    if (round.frappe) round.win = info().teams ? { team: round.frappe.team, frappe: round.frappe.name } : { id: round.frappe.by, name: round.frappe.name, frappe: round.frappe.name };
    // Classement du mode : meilleur score d'une manche (kills + 3 par drapeau)
    for (const p of humans()) {
      const e = players.get(p.id);
      const score = m === 'zombie' ? round.zw.n : p.k + p.caps * 3;
      if (!e || score <= 0) continue;
      try {
        q.addScore.run(e.playerId, `arena_${m}`, score, null, now);
        const won = m === 'zombie' ? round.zw.n >= 10 : info().teams ? round.win.team === p.team : round.win.id === p.id;
        q.addXp.run(won ? 60 : 20, e.playerId);
      } catch (err) {
        console.error('Score d\'arène non enregistré :', err);
      }
    }
    // ACTION DE LA PARTIE : la plus belle rafale d'éliminations (en 5 s)
    let potg = null;
    for (const p of parts.values()) {
      if ((p.mk ?? 0) >= 2 && (!potg || p.mk > potg.n)) potg = { id: p.id, name: p.name, n: p.mk };
    }
    round.potg = potg;
    // dernière élimination juste avant la fin (killcam finale côté client)
    round.fk = !round.frappe && round.lastKill && now - round.lastKill.at < 1600 ? round.lastKill : null;
    for (const p of parts.values()) p.out = false;
    const order = cfg.chain === 'meme' ? m : ROTATION[(ROTATION.indexOf(m) + 1) % ROTATION.length];
    round.next = nextMode ?? order;
    sendTop();
    snapshot(now, true);
  }
  function sendTop(toId = null) {
    const m = round?.mode ?? cfg.mode;
    let rows = [];
    try { rows = q.leaderboard.all(`arena_${m}`).slice(0, 8).map((r) => [r.name, r.score]); } catch { /* base indisponible */ }
    const msg = { t: 'arenaTop', mode: m, rows };
    if (toId) sendTo(toId, msg); else sendArena(msg);
  }
  function snapshot(now, force = false) {
    if (!round) return;
    if (!force && now - lastSnap < 1000) return;
    lastSnap = now;
    sendArena({
      t: 'arena', mode: round.mode, st: round.st, left: Math.max(0, Math.ceil((round.endAt - now) / 1000)),
      lim: info().lim, teams: info().teams ? 1 : 0, sc: round.sc, win: round.win, next: round.next ?? null,
      b: [...parts.values()].map((p) => [p.id, p.name, p.team, p.k, p.d, p.bot ? 1 : 0, p.caps, p.pts ?? 0, p.best ?? 0, p.out ? 1 : 0, p.conf ?? 0, p.mat ?? 0, p.nm ?? 0, zperkBits(p), (p.zpap ?? []).reduce((m, c) => m | (1 << c), 0)]),
      f: round.flags?.map((f) => [f.st, Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10, f.by]) ?? null,
      z: round.zone ? [Math.round(round.zone.x * 10) / 10, Math.round(round.zone.z * 10) / 10, ZONE_R, round.zone.owner, Math.max(0, Math.ceil((round.zone.moveAt - now) / 1000))] : null,
      m: meds.map((m) => (now >= m.at ? 1 : 0)),
      c: crateOn(now) ? 1 : 0,
      x: futs.map((f) => (now >= f.at ? 1 : 0)),
      cfg: { ...cfg, next: nextMode },
      q: round.tags?.map((t) => [t.id, Math.round(t.x * 10) / 10, Math.round(t.z * 10) / 10, t.vt]) ?? null,
      dom: round.dom?.map((d) => [Math.round(d.x * 10) / 10, Math.round(d.z * 10) / 10, d.owner, Math.round(d.prog * 100)]) ?? null,
      gf: round.gf ? { n: round.gf.sub, w: round.gf.w[0], p: round.gf.pauseUntil ? 1 : 0, left: Math.max(0, Math.ceil((round.gf.subEnd - now) / 1000)) } : null,
      potg: round.st === 'inter' ? round.potg : null,
      fk: round.st === 'inter' ? round.fk : null,
      mo: mortarAt.map((t) => Math.max(0, Math.ceil((t - now) / 1000))),
      zw: round.zw ? {
        n: round.zw.n,
        left: round.zw.toSpawn + [...bots.values()].filter((b) => b.alive).length,
        p: round.zw.pauseUntil ? Math.max(0, Math.ceil((round.zw.pauseUntil - now) / 1000)) : 0,
        x2: Math.max(0, Math.ceil((round.zw.x2 - now) / 1000)),
        in: Math.max(0, Math.ceil((round.zw.insta - now) / 1000)),
      } : null,
      zd: round.doors?.map((d) => d.planks) ?? null,
      zb: round.builds?.map((b) => [b.id, b.k, b.x, b.z, b.r, b.lv ?? 0, b.k === 'trappe' ? (now < b.openUntil ? 1 : now < b.armedAt ? 2 : 0) : 0]) ?? null,
      lure: round.lure && now < round.lure.until ? [Math.round(round.lure.x * 10) / 10, Math.round(round.lure.z * 10) / 10] : null,
      zp: round.pows?.map((w) => [w.id, w.k, Math.round(w.x * 10) / 10, Math.round(w.z * 10) / 10]) ?? null,
      // types des zombies debout (hors marcheurs) et boss [id, pv, pv max]
      zk: round.zw ? [...bots.values()].filter((b) => b.alive && b.zkind && b.zkind !== 'marcheur').map((b) => [b.id, ZCODE[b.zkind] ?? 0]) : null,
      // vivants à terre [id, ms avant de se vider, progression de la relève 0-100]
      zm: round.zmod,
      // quête cachée : [Guignols trouvés (bits), étape, rituel 0-100]
      ze: round.egg ? [round.egg.found.reduce((m, f, i) => m | (f << i), 0), round.egg.st, Math.round(Math.min(1, round.egg.prog / ZEGG.hold) * 100)] : null,
      zdn: round.zw ? humans().filter((p) => p.down).map((p) => [p.id, Math.max(0, p.down.until - now), Math.round(Math.min(1, p.down.prog / ZDOWN.revive) * 100)]) : null,
      zbo: round.zw?.bossId && bots.get(round.zw.bossId)?.alive ? (() => { const b = bots.get(round.zw.bossId); return [b.id, Math.max(0, Math.round(b.hp)), b.hpMax]; })() : null,
    });
  }

  // --- Rosettes de soin ----------------------------------------------------------
  // Quatre caisses dans les allées : +50 PV au premier blessé qui passe
  // dessus (joueur ou bot), de retour 25 s plus tard. État dans l'instantané
  // `arena` (champ `m`), ramassage annoncé par `aevt` `med`.
  const MED_HEAL = 50, MED_BACK = 25000;
  const meds = MEDS.map(([x, z]) => ({ x, z, at: 0 }));
  function tickMeds(now) {
    for (let i = 0; i < meds.length; i++) {
      const m = meds[i];
      if (now < m.at) continue;
      for (const p of parts.values()) {
        const e = p.bot ? null : players.get(p.id);
        if (p.zombie || p.out) continue;
        const hp = p.bot ? (p.alive ? p.hp : 0) : (e?.hp ?? 0);
        if (hp <= 0 || hp >= 100) continue;
        const q = posOf(p);
        if (!q || Math.hypot(q.x - m.x, q.z - m.z) > 1.7) continue;
        const nh = Math.min(100, hp + MED_HEAL);
        if (p.bot) p.hp = nh; else e.hp = nh;
        sendArena({ t: 'hp', id: p.id, hp: nh, regen: 1 });
        sendArena({ t: 'aevt', k: 'med', i, id: p.id, name: p.name });
        m.at = now + MED_BACK;
        break;
      }
    }
  }

  // --- Caisse du Gros Caillou ----------------------------------------------------
  // Au pied de la statue : la première fois 25 s après le début de la manche,
  // puis 50 s après chaque ramassage. Le premier JOUEUR qui passe dessus
  // reçoit le minigun pour sa vie en cours (côté client : `aevt` `crate`).
  // Pas en modes snipers / couteaux. Champ `c` de l'instantané `arena`.
  const crate = { at: Infinity };
  const crateOn = (now) => round?.st === 'play' && !noCrate(round.mode) && now >= crate.at;
  function tickCrate(now) {
    if (!crateOn(now)) return;
    for (const p of parts.values()) {
      if (p.bot) continue;
      const e = players.get(p.id);
      if (!e || e.hp <= 0) continue;
      const q = posOf(p);
      if (!q || Math.hypot(q.x - CRATE.x, q.z - CRATE.z) > 1.8) continue;
      crate.at = now + 50000;
      sendArena({ t: 'aevt', k: 'crate', id: p.id, name: p.name });
      break;
    }
  }

  // --- Zone à tenir ------------------------------------------------------------
  // Un cercle de 7 m qui change de place toutes les 45 s. L'équipe qui y a
  // le plus de monde marque 1 point par seconde ; à égalité, personne.
  const ZONE_R = 7;
  const ZONE_SPOTS = [[-30, -12], [30, 12], [0, -19], [0, 19], [-48, 17], [48, -17], [-16, 4], [16, -4]];
  function moveZone(now) {
    const z = round.zone;
    let i = z.i;
    while (i === z.i) i = Math.floor(Math.random() * ZONE_SPOTS.length);
    z.i = i;
    [z.x, z.z] = freeNear(ZONE_SPOTS[i][0], ZONE_SPOTS[i][1]);
    z.moveAt = now + 45000;
    z.owner = -1;
    sendArena({ t: 'aevt', k: 'zone' });
  }
  function tickZone(now) {
    const z = round.zone;
    if (now >= z.moveAt) moveZone(now);
    const inside = [0, 0];
    for (const c of parts.values()) {
      if (c.team < 0 || (c.bot && !c.alive) || now < (c.shieldUntil ?? 0) - SPAWN_SHIELD_MS) continue;
      const cp = posOf(c);
      if (cp && (cp.y ?? 0) < 1.6 && Math.hypot(cp.x - z.x, cp.z - z.z) < ZONE_R) inside[c.team]++;
    }
    z.owner = inside[0] === inside[1] ? (inside[0] ? 2 : -1) : inside[0] > inside[1] ? 0 : 1;
    if (z.owner === 0 || z.owner === 1) {
      z.acc += 0.066;
      if (z.acc >= 1) { z.acc -= 1; round.sc[z.owner]++; }
    }
  }

  // --- Drapeaux ----------------------------------------------------------------
  // place du drapeau au repos : la base (capture du drapeau), ou le milieu du
  // QG de béton (démolition) — on le RAMÈNE toujours à la base
  function homeOf(t, mode = round?.mode) {
    return mode === 'demolition' ? demoDrapeau(t) : [BASES[t].x, BASES[t].z];
  }
  const TEAM_NAMES = ['ROUGE', 'BLEUE'];
  function dropFlagOf(id, now) {
    if (!round?.flags) return;
    for (const f of round.flags) {
      if (f.by !== id) continue;
      const p = parts.get(id);
      const pp = p && posOf(p);
      if (pp) [f.x, f.z] = freeNear(pp.x, pp.z);
      f.st = 2; f.by = null; f.dropAt = now;
      sendArena({ t: 'aevt', k: 'drop', team: round.flags.indexOf(f) });
    }
  }
  function tickFlags(now) {
    const fl = round.flags;
    for (let t = 0; t < 2; t++) {
      const f = fl[t];
      if (f.st === 1) {
        const c = parts.get(f.by);
        const cp = c && posOf(c);
        if (!cp || (c.bot && !c.alive)) { dropFlagOf(f.by, now); continue; }
        f.x = cp.x; f.z = cp.z;
      } else if (f.st === 2 && now - f.dropAt > 15000) {
        f.st = 0; [f.x, f.z] = homeOf(t);
        sendArena({ t: 'aevt', k: 'back', team: t });
      }
    }
    for (const c of parts.values()) {
      if (c.team < 0 || (c.bot && !c.alive) || now < (c.flagLockUntil ?? 0)) continue;
      const cp = posOf(c);
      if (!cp || cp.y > 1.6) continue;
      cp.y = Math.max(cp.y, 0);
      const own = fl[c.team], foe = fl[1 - c.team];
      if (foe.st !== 1 && Math.hypot(cp.x - foe.x, cp.z - foe.z) < 1.9) {
        foe.st = 1; foe.by = c.id;
        sendArena({ t: 'aevt', k: 'take', team: 1 - c.team, name: c.name });
      }
      if (own.st === 2 && Math.hypot(cp.x - own.x, cp.z - own.z) < 1.9) {
        own.st = 0; [own.x, own.z] = homeOf(c.team);
        sendArena({ t: 'aevt', k: 'back', team: c.team, name: c.name });
      }
      // (capture validée même si son propre drapeau est en vadrouille :
      // pas de face-à-face bloqué entre deux porteurs)
      if (foe.by === c.id &&
          Math.hypot(cp.x - BASES[c.team].x, cp.z - BASES[c.team].z) < 2.6) {
        foe.st = 0; foe.by = null; [foe.x, foe.z] = homeOf(1 - c.team);
        round.sc[c.team]++;
        c.caps++;
        sendArena({ t: 'aevt', k: 'cap', team: c.team, name: c.name });
        if (!c.bot) {
          const e = players.get(c.id);
          try { if (e) q.addXp.run(40, e.playerId); } catch { /* tant pis */ }
        }
      }
    }
  }

  // --- Grenades, fumigènes, frappes ---------------------------------------------
  const nades = [];   // en vol : { id, k, by, x, y, z, vx, vy, vz, at }
  const smokes = [];  // nuages : { x, z, until }
  const pending = []; // explosions programmées (frappe de quenelles) : { at, x, y, z, by, w }
  let nadeSeq = 0;
  const giveNades = (p) => { p.nf = NADE.perLife.f; p.ns = NADE.perLife.s; };
  const LETHAL = new Set(['f', 'x']), TACTICAL = new Set(['s', 'l']);
  const sendInv = (p) => { if (!p.bot) sendTo(p.id, { t: 'nadeInv', f: p.nf ?? 0, s: p.ns ?? 0, armor: p.armor ?? 0 }); };
  // Le segment a→b traverse-t-il un nuage ? (distance point-segment, en plan)
  function smokeBlocks(ax, az, bx, bz, now) {
    for (const sm of smokes) {
      if (now > sm.until) continue;
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((sm.x - ax) * dx + (sm.z - az) * dz) / l2));
      if (Math.hypot(ax + dx * t - sm.x, az + dz * t - sm.z) < NADE.smokeR * 0.8) return true;
    }
    return false;
  }
  // Départ d'une grenade (joueur ou bot) : décompte, annonce, mise en vol
  function nadeStart(pp, d) {
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    return {
      x: pp.x + (d[0] / l) * 0.5, y: (pp.y ?? 0) + 1.5, z: pp.z + (d[2] / l) * 0.5,
      vx: (d[0] / l) * NADE.speed, vy: (d[1] / l) * NADE.speed + NADE.lift, vz: (d[2] / l) * NADE.speed,
    };
  }
  function launch(part, k, d, now) {
    const pp = posOf(part);
    if (!pp) return;
    part.lastNadeAt = now;
    if (k === 'k') part.nm--; else if (TACTICAL.has(k)) part.ns--; else part.nf--;
    sendInv(part);
    const n = { id: `n${(nadeSeq++).toString(36)}`, k, by: part.id, ...nadeStart(pp, d), at: now + NADE.fuse[k] * 1000, stick: k === 'x' };
    sendArena({
      t: 'nade', id: n.id, k, by: part.id,
      p: [Math.round((n.x + OX) * 100) / 100, Math.round(n.y * 100) / 100, Math.round(n.z * 100) / 100],
      v: [n.vx, n.vy, n.vz].map((v) => Math.round(v * 100) / 100),
    });
    nades.push(n);
  }
  // Visée d'un bot : il essaie sept inclinaisons, simule chaque lancer
  // jusqu'à l'explosion (rebonds compris) et garde celle qui finit le plus
  // près de la cible — ou renonce si rien n'arrive à moins de 4 m.
  function aimNade(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1;
    let best = null, bd = 4;
    for (let i = 0; i < 7; i++) {
      const pitch = -0.15 + i * 0.13;
      const dir = [dx / d * Math.cos(pitch), Math.sin(pitch), dz / d * Math.cos(pitch)];
      const n = nadeStart(from, dir);
      for (let t = 0; t < NADE.fuse.f; t += 0.1) stepNade(n, 0.1, BOXES);
      const miss = Math.hypot(n.x - to.x, n.z - to.z);
      // jamais une grenade qui lui reviendrait dans les pieds
      if (miss < bd && Math.hypot(n.x - from.x, n.z - from.z) > NADE.radius * 0.8) { bd = miss; best = dir; }
    }
    return best;
  }

  // Explosion : dégâts qui décroissent avec la distance, arrêtés par les
  // obstacles — amis, ennemis et lanceur compris (tir ami oblige)
  function explode(x, y, z, byId, weapon, now, R = NADE.radius, DMG = NADE.damage, src = -1) {
    const thrower = parts.get(byId) ?? null;
    // les fûts explosifs pris dans le souffle sautent à leur tour (0,2 s après)
    futs.forEach((f, i) => {
      if (i === src || now < f.at || f.queued) return;
      if (Math.hypot(f.x - x, f.z - z) > FUT.chain || !clearShot(x, y + 0.35, z, f.x, FUT.h + 0.25, f.z)) return;
      f.queued = true;
      futQueue.push({ at: now + 200, i, by: byId });
    });
    for (const t of [...parts.values()]) {
      if ((t.bot && !t.alive) || t.out) continue;
      if (now < (t.shieldUntil ?? 0)) continue;
      if (round?.mode === 'zombie' && !t.bot) continue; // contre les zombies, pas de dégâts entre vivants
      const tp = posOf(t);
      if (!tp) continue;
      const ty = (tp.y ?? 0) + 1.0;
      const d = Math.hypot(tp.x - x, ty - y, tp.z - z);
      if (d > R) continue;
      if (!clearShot(x, y + 0.35, z, tp.x, ty, tp.z)) continue;
      const dmg = Math.round(DMG * (1 - d / R));
      if (dmg <= 0) continue;
      if (t.bot) damageBot(thrower, t, dmg, now, weapon);
      else damageHumanBy(thrower, t, dmg, now, weapon);
    }
    // (après les dégâts : le mur protège encore ceux qui sont derrière lui)
    if (round?.demo && round.st === 'play') demoBlast(x, y, z, DEMO.rayon[weapon] ?? DEMO.rayonDefaut, weapon, byId);
    if (ARME_BRECHE[weapon] && round) brecheFacade(x, y, z, ARME_BRECHE[weapon]);
  }
  // GROSSE explosion contre une façade : brèche décidée ici, la même chez
  // tous (graine) — gravats qui font couvert, pièce où l'on entre
  function brecheFacade(x, y, z, k) {
    const b = brecheDe(x, y, z, k);
    if (!b || !b.heavy || (round.breches ??= []).length >= BRECHES_MAX) return;
    b.seed = (Math.random() * 0x7fffffff) | 0;
    b.piece = pieceLibre(b, round.breches) ? 1 : 0;
    // démolition : pas de pièce à cheval sur le mur central (on passerait de
    // l'autre côté par l'immeuble)
    if (round.demo && b.ax === 2 && Math.abs(b.c[0]) < PIECE.demi + 0.8) b.piece = 0;
    round.breches.push(b);
    brecheBoxes = brecheBoites(round.breches);
    const base = round.demo ? BOXES.concat(boitesDemo(DM, round.demo.e)) : BOXES;
    nadeBoxes = base.concat(brecheBoxes);
    sendArena({ t: 'brk', b });
  }
  // DÉMOLITION : morceaux arrachés (f) et effondrés (c), envoyés à tous
  function demoBlast(x, y, z, R, w, byId) {
    const d = round.demo;
    const r = exploserDemo(DM, d.e, [x, y, z], R);
    if (!r.f.length) return;
    d.v++;
    demoRetirer(r.f);
    demoRetirer(r.c);
    nadeBoxes = BOXES.concat(boitesDemo(DM, d.e), brecheBoxes);
    const avant = d.acc;
    d.acc = [drapeauAccessible(0), drapeauAccessible(1)];
    d.trous = trousMur();
    if (!d.passe && moitiesReliees()) { d.passe = true; sendArena({ t: 'aevt', k: 'passage' }); }
    for (const t of [0, 1]) if (d.acc[t] && !avant[t]) sendArena({ t: 'aevt', k: 'breche', team: t });
    sendArena({ t: 'dmo', p: [Math.round((x + OX) * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100], f: r.f, c: r.c, w, by: byId ?? null });
  }
  // ÉTOURDISSANTE : éblouit tous ceux qui la VOIENT (ligne de vue, portée
  // `flashR`), plus fort de près. Joueurs : message `flash` (écran blanc côté
  // client) ; bots : sonnés, ils ne tirent plus et marchent au ralenti.
  function flashBang(x, y, z, now) {
    for (const t of parts.values()) {
      if (t.out || (t.bot && !t.alive)) continue;
      const tp = posOf(t);
      if (!tp) continue;
      const ty = (tp.y ?? 0) + 1.6;
      const d = Math.hypot(tp.x - x, ty - y, tp.z - z);
      if (d > NADE.flashR || !clearShot(x, y + 0.3, z, tp.x, ty, tp.z)) continue;
      const s = Math.max(0.35, 1 - d / NADE.flashR);
      if (t.bot) { t.stunUntil = now + NADE.flashDur * 1000 * s; t.target = null; } else sendTo(t.id, { t: 'flash', s: Math.round(s * 100) / 100 });
    }
  }
  // --- Fûts explosifs ---------------------------------------------------------------
  // État dans l'instantané `arena` (champ `x` : 1 = intact). Explosion
  // annoncée par `boom` (`k: 'b'`, `i` = numéro du fût).
  const futs = FUTS.map(([x, z]) => ({ x, z, at: 0, queued: false }));
  const futQueue = []; // réactions en chaîne : { at, i, by }
  function blowFut(i, byId, now) {
    const f = futs[i];
    if (!f || now < f.at) return;
    f.at = now + FUT.back * 1000;
    f.queued = false;
    sendArena({ t: 'boom', k: 'b', i, p: [f.x + OX, 0.6, f.z] });
    // (origine juste au-dessus du fût : sa propre boîte ne masque pas le souffle)
    explode(f.x, FUT.h - 0.1, f.z, byId, WPN.fut, now, FUT.radius, FUT.damage, i);
    snapshot(now, true);
  }
  function tickFuts(now) {
    for (let k = futQueue.length - 1; k >= 0; k--) {
      if (now < futQueue[k].at) continue;
      const e = futQueue.splice(k, 1)[0];
      futs[e.i].queued = false;
      blowFut(e.i, e.by, now);
    }
  }
  // Fût intact près de (x, z) que l'on voit depuis (fx, fz) — pour les bots
  function futNear(x, z, fx, fz, now) {
    for (let i = 0; i < futs.length; i++) {
      const f = futs[i];
      if (now < f.at || Math.hypot(f.x - x, f.z - z) > 4.2) continue;
      if (Math.hypot(f.x - fx, f.z - fz) < FUT.radius + 1.5) continue; // pas dans ses propres pieds
      if (clearShot(fx, 1.5, fz, f.x, FUT.h + 0.2, f.z)) return i;
    }
    return -1;
  }

  function tickNades(now) {
    for (let i = nades.length - 1; i >= 0; i--) {
      const n = nades[i];
      stepNade(n, 0.066, nadeBoxes);
      // le singe à cymbales attire tous les zombies tant qu'il joue
      if (n.k === 'k' && round?.zw) round.lure = { id: n.id, x: n.x, z: n.z, until: n.at };
      if (now < n.at) continue;
      nades.splice(i, 1);
      const p = [Math.round((n.x + OX) * 100) / 100, Math.round(n.y * 100) / 100, Math.round(n.z * 100) / 100];
      sendArena({ t: 'boom', id: n.id, k: n.k, p });
      if (n.k === 'k') {
        // le singe saute : tout ce qui se pressait autour de lui
        if (round?.lure?.id === n.id) round.lure = null;
        explode(n.x, Math.max(0.2, n.y), n.z, n.by, WPN.singe, now, MONKEY.radius, MONKEY.damage);
        continue;
      }
      if (n.k === 's') smokes.push({ x: n.x, z: n.z, until: now + NADE.smokeDur * 1000 });
      else if (n.k === 'l') flashBang(n.x, n.y, n.z, now);
      else if (n.k === 'x') explode(n.x, n.y, n.z, n.by, WPN.grenade, now, NADE.semtexR, 125);
      else explode(n.x, n.y, n.z, n.by, WPN.grenade, now);
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      if (now < pending[i].at) continue;
      const e = pending.splice(i, 1)[0];
      // roquette : l'explosion se voit chez les autres (le tireur a déjà la sienne)
      if (e.rk) sendArenaBut(e.by, { t: 'boom', k: 'r', p: [Math.round((e.x + OX) * 100) / 100, Math.round(e.y * 100) / 100, Math.round(e.z * 100) / 100] });
      explode(e.x, e.y, e.z, e.by, e.w, now, e.R, e.D);
    }
    for (let i = smokes.length - 1; i >= 0; i--) if (now > smokes[i].until) smokes.splice(i, 1);
  }

  // --- Séries d'éliminations (joueurs) -----------------------------------------
  // 3 d'affilée : drone-pigeon (ennemis révélés 12 s, côté client) ;
  // 5 : frappe de quenelles (6 impacts sur les adversaires) ;
  // 7 : armure de canut (100 points qui encaissent avant la vie).
  function onStreak(k, now) {
    k.streak = (k.streak ?? 0) + 1;
    k.best = Math.max(k.best ?? 0, k.streak);
    if (frappePossible(round.mode) && !round.frappe) {
      if (k.streak === FRAPPE.annonce) sendArena({ t: 'aevt', k: 'frappe-presque', id: k.id, name: k.name });
      if (k.streak >= FRAPPE_SERIE) return lancerFrappe(k, now);
    }
    if (round.frappe) return; // (plus de petite récompense pendant la frappe)
    if (k.streak !== 3 && k.streak !== 5 && k.streak !== 7) return;
    const tier = k.streak === 3 ? 0 : k.streak === 5 ? 1 : 2;
    const kind = STREAKS[tier].includes(k.kit?.st?.[tier]) ? k.kit.st[tier] : STREAKS[tier][0];
    sendArena({ t: 'aevt', k: 'streak', n: k.streak, s: kind, id: k.id, name: k.name });
    if (kind === 'rosette') {
      // ROSETTE DE LYON : plein de vie + 25 points d'armure
      const e = players.get(k.id);
      if (e) { e.hp = 100; sendArena({ t: 'hp', id: k.id, hp: 100, regen: 1 }); }
      k.armor = Math.min(100, (k.armor ?? 0) + 25);
      sendInv(k);
    } else if (kind === 'minigun') {
      sendArena({ t: 'aevt', k: 'crate', id: k.id, name: k.name, streak: 1 });
    } else if (kind === 'armure') {
      k.armor = 100;
      sendInv(k);
    }
    if (kind === 'frappe') {
      const foes = [...parts.values()].filter((o) => enemies(k, o) && !(o.bot && !o.alive));
      for (let i = 0; i < 6 && foes.length; i++) {
        const tp = posOf(foes[i % foes.length]);
        if (!tp) continue;
        const [x, z] = [tp.x + rnd(-2.5, 2.5), tp.z + rnd(-2.5, 2.5)];
        const delay = 1100 + i * 380;
        sendArena({ t: 'boom', k: 'q', p: [Math.round((x + OX) * 100) / 100, 0.1, Math.round(z * 100) / 100], in: delay });
        pending.push({ at: now + delay, x, y: 0.1, z, by: k.id, w: WPN.quenelle });
      }
    }
  }
  // LA FRAPPE DES MONTS D'OR (25 d'affilée, shared/arena-frappe.js) : compte à rebours pour tous, impact,
  // l'onde emporte les adversaires de celui qui l'a lancée, et la manche est à lui (ou à son équipe).
  function lancerFrappe(k, now) {
    round.frappe = { by: k.id, name: k.name, team: k.team, at: now + FRAPPE.compte, st: 0 };
    round.endAt = Math.max(round.endAt, round.frappe.at + FRAPPE.fin + 1000);
    sendArena({ t: 'aevt', k: 'frappe', id: k.id, name: k.name, team: k.team, in: FRAPPE.compte });
    snapshot(now, true);
  }
  function tickFrappe(now) {
    const F = round.frappe;
    if (F.st === 0 && now >= F.at) {
      F.st = 1;
      sendArena({ t: 'aevt', k: 'frappe-impact', id: F.by });
      // les façades encaissent, les fûts restants sautent
      for (const [x, z] of IMPACTS.slice(0, 4)) brecheFacade(x, 4 + Math.random() * 5, Math.sign(z) * (ARENA.D / 2 + 3.5), 'm');
      futs.forEach((f, i) => { if (now >= f.at && !f.queued) { f.queued = true; futQueue.push({ at: now + 200 + i * 90, i, by: F.by }); } });
      if (round.demo) demoBlast(0, 1.5, 0, 9, WPN.frappe, F.by);
    } else if (F.st === 1 && now >= F.at + FRAPPE.onde) {
      F.st = 2;
      const k = parts.get(F.by) ?? null;
      for (const t of [...parts.values()]) {
        if (t.id === F.by || (info().teams && t.team === F.team) || t.out || (t.bot && !t.alive)) continue;
        t.shieldUntil = 0; t.armor = 0;
        if (t.bot) damageBot(k, t, 1e6, now, WPN.frappe); else damageHumanBy(k, t, 1e6, now, WPN.frappe);
      }
    } else if (F.st === 2 && now >= F.at + FRAPPE.fin) {
      F.st = 3;
      const e = players.get(F.by);
      if (e) try { q.addXp.run(150, e.playerId); } catch { /* tant pis */ }
      endRound(now);
    }
  }
  // L'armure encaisse d'abord ; rend les dégâts qui passent à la vie
  function absorb(part, dmg) {
    if (!part || !(part.armor > 0)) return dmg;
    const taken = Math.min(part.armor, dmg);
    part.armor -= taken;
    sendInv(part);
    return dmg - taken;
  }

  // --- Morts et scores ---------------------------------------------------------
  // Retourne le point de réapparition si la victime est un humain de l'arène
  function registerKill(killer, victim, now, weapon) {
    victim.d++;
    dropFlagOf(victim.id, now);
    // un humain réapparaît tout de suite, mais sa position (envoyée par son
    // client) reste celle de sa mort quelques instants : sans ce verrou, il
    // reprenait le drapeau qu'il venait de lâcher et repartait avec à la base
    // (17/12/2026, retour de Polo)
    victim.flagLockUntil = now + 2500;
    const counted = killer && killer !== victim && round?.st === 'play';
    // TIR AMI : descendre un coéquipier coûte une élimination et un point…
    const tk = Boolean(counted && info().teams && killer.team === victim.team);
    if (counted && tk) {
      killer.k = Math.max(0, killer.k - 1);
      if (round.mode !== 'ctf' && round.mode !== 'zone') round.sc[killer.team] = Math.max(0, round.sc[killer.team] - 1);
    } else if (counted) {
      killer.k++;
      if (round.zw) zpts(killer, 60, now); else killer.pts = (killer.pts ?? 0) + 100;
      // rafales (action de la partie) : éliminations dans les 5 dernières secondes
      killer.kt = (killer.kt ?? []).filter((t) => now - t < 5000);
      killer.kt.push(now);
      killer.mk = Math.max(killer.mk ?? 0, killer.kt.length);
      if (!killer.bot && !round.zw) onStreak(killer, now);
      else killer.best = Math.max(killer.best ?? 0, (killer.streak = (killer.streak ?? 0) + 1));
      if (info().teams && !OBJECTIVE.has(round.mode) && killer.team >= 0) round.sc[killer.team]++;
      // élimination confirmée : la victime lâche sa quenelle
      if (round.tags) {
        const vp = posOf(victim);
        if (vp) round.tags.push({ id: `q${(tagSeq++).toString(36)}`, x: vp.x, z: vp.z, vt: victim.team, until: now + 30000 });
      }
      round.lastKill = { by: killer.id, byName: killer.name, v: victim.id, at: now };
    }
    victim.streak = 0;
    sendArena({
      t: 'akill', by: killer?.id ?? null, byName: killer?.name ?? null,
      v: victim.id, vName: victim.name, w: weapon ?? 0,
      bt: killer?.team ?? -1, vt: victim.team, tk: tk ? 1 : undefined,
    });
    // … et la QUENELLE DU KARMA s'abat sur le traître (50 points de vie)
    if (tk && !killer.bot) karma(killer, now);
    snapshot(now, true);
    if (round?.gf && round.st === 'play') {
      // GUNFIGHT : pas de réapparition avant la manche suivante
      victim.out = true;
      if (victim.bot) { victim.alive = false; victim.target = null; victim.respawnAt = Infinity; }
      checkSub(now);
      if (victim.bot) return null;
      return { p: [PERCH.x + OX + (Math.random() - 0.5) * 30, PERCH.y, PERCH.z], ry: 0, out: 1 };
    }
    if (round?.zw && round.st === 'play') {
      if (victim.bot) {
        // zombie à terre : il reviendra par une porte (quota de la vague)
        victim.alive = false; victim.respawnAt = Infinity; victim.target = null; victim.deadAt = now;
        victim.y = 0; victim.zs = null;
        const kind = victim.zkind;
        victim.zkind = null;
        // kamikaze abattu : son fût saute là où il tombe (la horde autour aussi)
        if (kind === 'fut' && !victim.blown) zBlast(victim.x, victim.z, 4.2, 45, 90, victim, killer && !killer.bot ? killer : null, WPN.kamikaze, now);
        victim.blown = false;
        if (kind === 'boss') {
          round.zw.bossId = null;
          for (const h of humans()) {
            if (h.out) continue;
            zpts(h, 400 + round.zw.n * 20, now);
            h.mat = (h.mat ?? 0) + 8;
          }
          // munitions max garanties au pied du géant
          const [fx, fz] = freeNear(victim.x, victim.z);
          round.pows.push({ id: `w${(powSeq++).toString(36)}`, k: 'max', x: fx, z: fz, until: now + 30000 });
          if (killer && !killer.bot) zst(killer).boss++;
          sendArena({ t: 'aevt', k: 'zbossdown', id: victim.id, by: killer?.name ?? null, n: round.zw.n });
          snapshot(now, true);
        }
        if (killer && !killer.bot) {
          dropPow(victim.x, victim.z, now);
          killer.mat = (killer.mat ?? 0) + 1;
          killer.zk = (killer.zk ?? 0) + 1;
          // SINGE À CYMBALES : un tous les 15 zombies
          if (killer.zk % MONKEY.every === 0 && (killer.nm ?? 0) < MONKEY.max) {
            killer.nm = (killer.nm ?? 0) + 1;
            sendTo(killer.id, { t: 'aevt', k: 'singe', id: killer.id, n: killer.nm });
          }
        }
        return null;
      }
      // vivant tombé : il regarde la fin de la vague depuis les toits
      victim.out = true;
      victim.streak = 0; victim.armor = 0;
      victim.zperks = []; victim.zwpn = null; victim.down = null; victim.zpap = [];
      { const ev = players.get(victim.id); if (ev) ev.downed = false; }
      return { p: [PERCH.x + OX + (Math.random() - 0.5) * 30, PERCH.y, PERCH.z], ry: 0, out: 1 };
    }
    if (victim.bot) {
      victim.alive = false;
      victim.respawnAt = now + RESPAWN_MS;
      victim.target = null;
      return null;
    }
    victim.shieldUntil = now + RESPAWN_MS + SPAWN_SHIELD_MS;
    victim.streak = 0;
    victim.armor = 0;
    giveNades(victim);
    sendInv(victim);
    const sp = spawnFor(victim);
    return { p: [sp.x + OX, 0.2, sp.z], ry: sp.ry };
  }

  const KARMA = 'la quenelle du karma';
  function karma(part, now) {
    const e = players.get(part.id);
    if (!e) return;
    sendArena({ t: 'aevt', k: 'tk', id: part.id, name: part.name });
    e.hp -= 50;
    e.lastDamagedAt = now;
    if (e.hp > 0) {
      sendArena({ t: 'hp', id: part.id, hp: e.hp });
      return;
    }
    e.hp = 100;
    const sp = registerKill(null, part, now, 0);
    sendTo(part.id, { t: 'death', id: part.id, by: null, byName: KARMA, victimName: part.name, kills: 0, sp });
  }
  const OUCH = ['Hé ! C\'est moi, banane !', 'Oh le gone, on est ensemble !', 'Vise les autres, fenotte !', 'Aïe ! Change de lunettes !', 'Traître ! Je le dirai à Guignol.'];

  // Bouclier de la lance (code 17) : la cible regarde-t-elle vers `from` ?
  function shieldBlocks(e, from) {
    if (!e || e.wpn !== 17 || !e.p || !from) return false;
    const dx = from[0] - e.p[0], dz = from[2] - e.p[2], l = Math.hypot(dx, dz) || 1;
    return (-Math.sin(e.ry ?? 0) * dx - Math.cos(e.ry ?? 0) * dz) / l > 0.42;
  }
  function damageHuman(bot, part, dmg, now) {
    // Balle de bot dans le bouclier : arrêtée net ; couteau : 40 %
    const e = players.get(part.id);
    if (shieldBlocks(e, [bot.x + OX, 0, bot.z])) {
      if (!isBlade(bot.wpn)) { sendArena({ t: 'blk', id: part.id, by: bot.id }); return; }
      dmg = Math.ceil(dmg * 0.4);
    }
    damageHumanBy(bot, part, dmg, now, bot.wpn);
  }
  // Dégâts infligés à un humain par n'importe qui (bot, grenade d'un autre
  // joueur ou la sienne, frappe) — `by` peut être null
  function damageHumanBy(by, part, dmg0, now, weapon) {
    const e = players.get(part.id);
    if (!e) return;
    if (round?.zw && part.down) return; // à terre : les zombies l'enjambent
    if (round?.zw && hasPot(part, 'brouilly')) dmg0 *= 0.5; // Pot de Brouilly
    const dmg = absorb(part, dmg0);
    if (dmg <= 0) return;
    e.hp -= dmg;
    if (ZOMBIE_GOD && e.hp < 1) e.hp = 1; // banc d'essai : on ne meurt pas
    e.lastDamagedAt = now;
    if (e.hp > 0) {
      sendArena({ t: 'hp', id: part.id, hp: e.hp, by: by?.id ?? null });
      return;
    }
    if (goDown(part, e, now)) return;
    e.hp = 100;
    const self = by === part;
    const sp = registerKill(self ? null : by, part, now, weapon);
    sendTo(part.id, {
      t: 'death', id: part.id, by: self ? null : by?.id ?? null,
      byName: self ? (weapon === WPN.fut ? 'un fût explosif' : 'ta propre grenade') : by?.name ?? (weapon === WPN.pigeon ? 'les pigeons zombies' : 'une explosion'), victimName: part.name,
      kills: by?.k ?? 0, sp,
    });
    if (by && !by.bot && !self) {
      sendTo(by.id, { t: 'death', id: part.id, by: by.id, byName: by.name, victimName: part.name, kills: by.k, xp: 0 });
    }
  }
  // --- ZOMBIES : À TERRE ET RELÈVE ----------------------------------------------
  // Un vivant à zéro ne meurt pas tout de suite s'il reste un coéquipier debout
  // (ou s'il a un Saint-Joseph, seul) : il tombe à terre 25 s, les zombies ne
  // le visent plus, un coéquipier le relève (zrevive). Ses pots sont perdus.
  function goDown(part, e, now) {
    if (!round?.zw || round.st !== 'play' || part.down || ZOMBIE_GOD) return false;
    const mates = humans().some((p) => p !== part && !gone(p));
    const selfRev = !mates && hasPot(part, 'stjo');
    if (!mates && !selfRev) return false;
    part.down = { until: now + ZDOWN.bleed, prog: 0, lastRev: 0, by: null, self: selfRev ? now + ZDOWN.self : 0 };
    part.zperks = []; // (le Saint-Joseph du solo part dans la relève)
    part.streak = 0;
    zst(part).down++;
    e.hp = 1;
    e.downed = true;
    e.lastDamagedAt = now;
    sendArena({ t: 'aevt', k: 'zdown', id: part.id, name: part.name, ms: ZDOWN.bleed, self: selfRev ? 1 : 0 });
    snapshot(now, true);
    return true;
  }
  function zUp(part, by, now) {
    const e = players.get(part.id);
    part.down = null;
    if (e) { e.downed = false; e.hp = 50; e.lastDamagedAt = now; }
    part.shieldUntil = now + 1500;
    if (by) { zpts(by, 100, now); zst(by).rev++; }
    sendArena({ t: 'aevt', k: 'zup', id: part.id, name: part.name, by: by?.id ?? null, byName: by?.name ?? null });
    if (e) sendArena({ t: 'hp', id: part.id, hp: e.hp });
    snapshot(now, true);
  }
  function tickDown(now) {
    for (const p of humans()) {
      const d = p.down;
      if (!d) continue;
      if (d.lastRev && now - d.lastRev > 700) { d.prog = 0; d.lastRev = 0; } // le releveur a lâché
      if (d.self && now >= d.self) { zUp(p, null, now); continue; }
      if (now < d.until) continue;
      // vidé de son sang : vraie mort, il revient à la vague suivante
      const e = players.get(p.id);
      p.down = null;
      if (!e) continue;
      e.downed = false;
      e.hp = 100;
      const sp = registerKill(null, p, now, WPN.zombie);
      sendTo(p.id, { t: 'death', id: p.id, by: null, byName: 'les zombies', victimName: p.name, kills: 0, sp });
    }
  }
  function damageBot(killer, b, dmg, now, weapon) {
    if (!b.alive || now < (b.shieldUntil ?? 0)) return;
    // un coéquipier lui tire dessus : il râle (bulle au-dessus de sa tête)
    if (killer && !killer.bot && info().teams && killer.team === b.team && now - (b.lastOuchAt ?? 0) > 2500) {
      b.lastOuchAt = now;
      sendArena({ t: 'chat', id: b.id, name: b.name, text: pick(OUCH) });
    }
    if (b.zombie && round?.zw) {
      if (now < round.zw.insta) dmg = b.zkind === 'boss' ? dmg * 3 : b.hp; // QUENELLE FATALE : un coup, un zombie (le boss : ×3)
      if (killer && !killer.bot) zpts(killer, 10, now);
    }
    b.hp -= dmg;
    b.lastDamagedAt = now;
    b.hurtBy = killer?.id ?? null;
    if (b.hp > 0) {
      sendArena({ t: 'hp', id: b.id, hp: b.hp, by: killer?.id ?? null });
      return;
    }
    const mate = Boolean(killer && info().teams && killer.team === b.team);
    registerKill(killer, b, now, weapon);
    if (killer && !killer.bot && !mate) { // (pas de récompense pour un tir ami)
      const e = players.get(killer.id);
      const xp = DIFFS[cfg.diff].xp;
      try { if (e) q.addXp.run(xp, e.playerId); } catch { /* tant pis */ }
      sendTo(killer.id, {
        t: 'death', id: b.id, by: killer.id, byName: killer.name, victimName: b.name,
        kills: killer.k, xp,
      });
    }
  }

  // --- IA des bots ---------------------------------------------------------------
  // Arme AFFICHÉE du bot (modèle en main, son, icône du fil) : variée d'un
  // bot à l'autre parmi les fusils d'assaut — ses dégâts ne changent pas.
  const BOT_GUNS = [WPN.ak, 10, 11, 12, 13]; // AK, MP5, M16, M4, FAMAS
  function botWeapon(b) {
    if (round.mode === 'sniper') return WPN.sniper;
    if (round.mode === 'couteau') return WPN.couteau;
    if (round.mode === 'course') return GUN_LADDER[Math.min(b?.k ?? 0, GUN_LADDER.length - 1)][1];
    if (round.gf) return round.gf.w[1];
    return BOT_GUNS[Math.floor((b?.seed ?? 0) * 997) % BOT_GUNS.length];
  }
  function chooseGoal(b, D, now) {
    // amoché : la rosette libre la plus proche d'abord (pas les bots faciles)
    if (b.hp < 45 && cfg.diff > 0) {
      let best = null, bd = 45;
      for (const m of meds) {
        const d = Math.hypot(m.x - b.x, m.z - b.z);
        if (now >= m.at && d < bd) { bd = d; best = m; }
      }
      if (best) return [best.x, best.z];
    }
    if (round.tags?.length && b.seed < 0.7) {
      // élimination confirmée : la quenelle la plus proche (moins de 30 m)
      let best = null, bd = 30;
      for (const t of round.tags) {
        const d = Math.hypot(t.x - b.x, t.z - b.z);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) return [best.x, best.z];
    }
    if (round.dom) {
      // domination : le point le plus proche qui n'est pas à nous (sinon on garde le nôtre)
      let best = null, bd = 1e9;
      round.dom.forEach((d, i) => {
        if (d.owner === b.team) return;
        const dist = Math.hypot(d.x - b.x, d.z - b.z) + ((b.seed * 3 + i) % 3) * 12;
        if (dist < bd) { bd = dist; best = d; }
      });
      if (!best) best = round.dom[Math.floor(b.seed * 3) % 3];
      const a = b.seed * 9.1;
      return [best.x + Math.cos(a) * DOM_R * 0.5, best.z + Math.sin(a) * DOM_R * 0.5];
    }
    if (round.zone) {
      // chacun vise un point à lui dans le cercle (pas tous au centre)
      const a = b.seed * Math.PI * 2, r = ZONE_R * 0.7 * ((b.seed * 7) % 1);
      return [round.zone.x + Math.cos(a) * r, round.zone.z + Math.sin(a) * r];
    }
    const fl = round.flags;
    if (fl) {
      const own = fl[b.team], foe = fl[1 - b.team];
      if (foe.by === b.id) return [BASES[b.team].x, BASES[b.team].z];
      if (own.st === 2) return [own.x, own.z];
      if (own.st === 1 && b.seed > 0.3) return [own.x, own.z]; // on chasse le voleur
      const attacker = b.seed < 0.65;
      // démolition : tant que le mur central est entier, les attaquants s'y
      // postent (chacun à sa hauteur) pour le percer au bazooka
      // (et tant qu'il n'y a pas de trou à moins de 14 m de leur couloir :
      // sinon tout le monde passe par le même et s'y fait faucher)
      if (attacker && round.demo) {
        let zr = ((b.seed * 53) % 1 - 0.5) * 92;
        if (Math.abs(zr) < 6) zr += Math.sign(zr || 1) * 8;
        if (!round.demo.passe || !round.demo.trous.some((z) => Math.abs(z - zr) < 14)) {
          b.lane = zr;
          return [(b.team ? 1 : -1) * (7 + b.seed * 8), zr];
        }
      }
      // démolition : tant que leur QG tient, on va le pilonner d'en face
      if (attacker && round.demo && foe.st === 0 && !round.demo.acc[1 - b.team]) {
        return fobXZ(1 - b.team, DEMO.qg.x1 + 9 + b.seed * 14, ((b.seed * 37) % 1 - 0.5) * 16);
      }
      if (attacker) return foe.st === 1 ? [BASES[b.team].x + rnd(-8, 8), BASES[b.team].z + rnd(-8, 8)] : [foe.x, foe.z];
      if (own.st === 1) return [own.x, own.z]; // défenseur : chasse le voleur
      return [BASES[b.team].x + rnd(-14, 14) * (b.team ? -1 : 1) + (b.team ? -6 : 6), rnd(-16, 16)];
    }
    // Chasse : vers l'ennemi le plus proche (les bons bots « entendent » le combat)
    if (isBlade(b.wpn) || Math.random() < D.hunt) {
      let best = null, bd = 1e9;
      for (const o of parts.values()) {
        if (!enemies(b, o) || (o.bot && !o.alive)) continue;
        const op = posOf(o);
        if (!op) continue;
        const d = Math.hypot(op.x - b.x, op.z - b.z);
        if (d < bd) { bd = d; best = op; }
      }
      if (best) return [best.x + rnd(-4, 4), best.z + rnd(-4, 4)];
    }
    const [x, z] = pick(FFA_SPAWNS);
    return [x + rnd(-5, 5), z + rnd(-5, 5)];
  }

  function tickBot(b, dt, now, think) {
    if (b.zombie) { tickZombie(b, dt, now); return; }
    const D = DIFFS[cfg.diff];
    b.wpn = botWeapon(b);
    if (!b.alive) {
      if (round.gf) return; // gunfight : il attend la manche suivante
      if (now >= b.respawnAt) respawnBot(b, now);
      return;
    }
    // sonné par une étourdissante : ni cible ni tir, il titube au ralenti
    const stunned = now < (b.stunUntil ?? 0);
    if (b.hp < 100 && now - (b.lastDamagedAt ?? 0) > 5000) b.hp = Math.min(100, b.hp + 20 * dt);
    if (round.demo && think && !stunned && b.team >= 0) botDemo(b, now);
    if (now < (b.rktShow ?? 0)) b.wpn = WPN.bazooka; // (le bazooka sur l'épaule le temps du tir)

    // Perception (un tick sur trois, décalé d'un bot à l'autre)
    if (stunned) b.target = null;
    if (think && !stunned) {
      let best = null, bd = 1e9;
      const fx = -Math.sin(b.ry), fz = -Math.cos(b.ry);
      for (const o of parts.values()) {
        if (!enemies(b, o) || (o.bot && !o.alive)) continue;
        if (now < (o.shieldUntil ?? 0)) continue;
        const op = posOf(o);
        if (!op) continue;
        const dx = op.x - b.x, dz = op.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > D.view) continue;
        // champ de vision (sauf tout près, ou si c'est lui qui vient de me toucher)
        const inFov = d < 7 || o.id === b.hurtBy || (dx * fx + dz * fz) / (d || 1) > D.fov;
        if (!inFov) continue;
        if (!clearShot(b.x, 1.55, b.z, op.x, (op.y ?? 0) + 1.2, op.z)) continue;
        if (smokeBlocks(b.x, b.z, op.x, op.z, now)) continue; // nuage de fumigène entre nous
        const score = d - (o.id === b.target ? 6 : 0) - (o.id === b.hurtBy ? 8 : 0);
        if (score < bd) { bd = score; best = o; }
      }
      if (best?.id !== b.target) {
        b.target = best?.id ?? null;
        if (best) b.reactAt = now + D.react * rnd(0.8, 1.3);
      }
      if (best) b.lastSeenAt = now;
    }
    const tgt = b.target ? parts.get(b.target) : null;
    const tp = tgt ? posOf(tgt) : null;
    const melee = isBlade(b.wpn);
    const sniper = b.wpn === WPN.sniper;

    let moving = true;
    if (tp) {
      const dx = tp.x - b.x, dz = tp.z - b.z;
      const d = Math.hypot(dx, dz);
      b.ry = yawTo(dx, dz);
      if (melee) {
        // foncer dessus
        if (now >= b.repathAt) { b.path = findPath(b.x, b.z, tp.x, tp.z); b.pathI = 0; b.repathAt = now + 500; }
        if (d < 2.8 && now >= b.nextFireAt && now >= b.reactAt) {
          b.nextFireAt = now + rnd(550, 800) + (3 - cfg.diff) * 120;
          sendArena({ t: 'shot', id: b.id, a: [b.x + OX, 1.3, b.z], b: [tp.x + OX, (tp.y ?? 0) + 1.2, tp.z], melee: 1 });
          if (Math.random() < 0.45 + D.acc * 0.8) hurt(b, tgt, cfg.diff >= 2 ? 50 : 34, now);
        }
      } else {
        const keep = sniper ? 60 : 20;
        // Capture du drapeau : l'objectif passe avant le duel — attaquants et
        // porteur continuent d'avancer en tirant, seuls les défenseurs tiennent
        const objective = (round.flags && (b.seed < 0.65 || round.flags.some((f) => f.by === b.id))) ||
          // zone à tenir : on y va d'abord, on se bat une fois dedans
          (round.zone && Math.hypot(b.x - round.zone.x, b.z - round.zone.z) > 5) ||
          (round.dom && b.seed < 0.6 && !round.dom.some((dp) => dp.owner !== b.team && Math.hypot(b.x - dp.x, b.z - dp.z) < DOM_R));
        if (d < keep && !objective) {
          // en position : on s'arrête (ou on mitraille en pas de côté)
          moving = false;
          if (D.strafe && !sniper) {
            if (now > (b.strafeUntil ?? 0)) { b.strafeDir = Math.random() < 0.5 ? -1 : 1; b.strafeUntil = now + rnd(700, 1500); }
            const sx = -dz / (d || 1) * b.strafeDir, sz = dx / (d || 1) * b.strafeDir;
            const nx = b.x + sx * D.speed * 0.6 * dt, nz = b.z + sz * D.speed * 0.6 * dt;
            if (!isBlocked(nx + sx * 0.5, nz + sz * 0.5)) { b.x = nx; b.z = nz; b.moved = true; } else b.strafeDir *= -1;
          }
          b.path = null;
        } else if (now >= b.repathAt) {
          const g = objective ? chooseGoal(b, D, now) : [tp.x, tp.z];
          b.path = findPath(b.x, b.z, g[0], g[1]); b.pathI = 0; b.repathAt = now + 900;
        }
        // Grenade : à partir de « normal », quand la cible est à bonne portée
        // et plutôt immobile (planquée) — de plus en plus souvent avec la difficulté
        if (think && !stunned && !sniper && !imposed(round.mode) && cfg.diff >= 1 && b.nf > 0 && now >= b.nadeAt && now >= b.reactAt &&
            d > 9 && d < 30 && (tgt.speed ?? 0) < 3) {
          b.nadeAt = now + [0, 40000, 24000, 15000][cfg.diff] * rnd(0.8, 1.4);
          const dir = aimNade(b, { x: tp.x, z: tp.z });
          if (dir) launch(b, 'f', dir, now);
        }
        if (!stunned && now >= b.reactAt && now >= b.nextFireAt) {
          const tSpeed = tgt.speed ?? 0;
          let p = D.acc * Math.max(0.25, Math.min(1, 1 - d / (sniper ? 260 : 95)));
          if (tSpeed > 2.5) p *= 0.7;
          if (tp.low) p *= 0.8; // cible accroupie : plus petite
          if (moving) p *= 0.7;
          if (sniper) {
            p *= 0.75;
            b.nextFireAt = now + rnd(1900, 2600) + (3 - cfg.diff) * 350;
          } else if (b.burst > 0) {
            b.burst--;
            b.nextFireAt = now + 110;
          } else {
            b.burst = 3 + Math.floor(Math.random() * 4);
            b.nextFireAt = now + rnd(D.pause[0], D.pause[1]);
          }
          // Les bons bots font sauter le fût à côté duquel tu t'abrites
          const fi = cfg.diff >= 2 && !sniper && b.burst === 0 && Math.random() < 0.5 ? futNear(tp.x, tp.z, b.x, b.z, now) : -1;
          if (fi >= 0) {
            sendArena({ t: 'shot', id: b.id, a: [b.x + OX, 1.5, b.z], b: [futs[fi].x + OX, 0.7, futs[fi].z] });
            blowFut(fi, b.id, now);
          } else {
            const hit = Math.random() < p;
            const ty = (tp.y ?? 0) + 1.2;
            const miss = hit ? 0.12 : rnd(0.5, 1.7);
            const a = Math.random() * Math.PI * 2;
            sendArena({
              t: 'shot', id: b.id, a: [b.x + OX, 1.5, b.z],
              b: [tp.x + OX + Math.cos(a) * miss, ty + Math.sin(a) * miss * 0.6, tp.z + Math.sin(a) * miss],
            });
            if (hit) {
              const head = cfg.diff === 3 && Math.random() < 0.18;
              hurt(b, tgt, sniper ? 100 : Math.round(D.dmg * (head ? 1.5 : 1)), now);
            }
          }
        }
      }
    } else if (!b.path || b.pathI >= b.path.length || now >= b.repathAt + 6000) {
      if (now >= b.repathAt) {
        const g = chooseGoal(b, D, now);
        b.path = findPath(b.x, b.z, g[0], g[1]);
        b.pathI = 0;
        b.repathAt = now + (round.flags || round.zone ? 1500 : 1200);
      }
    } else if ((round.flags || round.zone || round.dom || round.tags?.length) && now >= b.repathAt) {
      // les objectifs bougent : on recalcule régulièrement
      const g = chooseGoal(b, D, now);
      b.path = findPath(b.x, b.z, g[0], g[1]);
      b.pathI = 0;
      b.repathAt = now + 1500;
    }

    // Déplacement le long du chemin
    b.moved = b.moved || false;
    if (moving && b.path && b.pathI < b.path.length) {
      const [wx, wz] = b.path[b.pathI];
      const dx = wx - b.x, dz = wz - b.z;
      const d = Math.hypot(dx, dz);
      const speed = D.speed * (melee ? 1.12 : 1) * (round.flags?.some((f) => f.by === b.id) ? 0.9 : 1) * (stunned ? 0.35 : 1);
      const step = speed * dt;
      if (d <= step) { b.x = wx; b.z = wz; b.pathI++; } else {
        b.x += (dx / d) * step; b.z += (dz / d) * step;
      }
      if (!tp && d > 0.05) b.ry = yawTo(dx, dz);
      b.moved = true;
    }
  }
  // DÉMOLITION : les attaquants pilonnent le QG adverse au bazooka tant que
  // son drapeau n'est pas atteignable à pied (ensuite ils entrent par la brèche)
  function botDemo(b, now) {
    const foe = 1 - b.team, fl = round.flags?.[foe];
    if (b.seed >= 0.65) return;
    if (b.target && now - (b.lastSeenAt ?? 0) < 1500) return; // d'abord le duel
    if (now < (b.rktAt ??= now + rnd(1500, 4000))) return;
    let tx, tz;
    if (Math.sign(b.x) === (b.team ? 1 : -1) && Math.abs(b.x) < 30 &&
        (!round.demo.passe || !round.demo.trous.some((z) => Math.abs(z - b.z) < 12))) {
      // le mur central d'abord : au pied, en face de soi (pas contre le socle)
      tx = Math.sign(b.x) * DEMO.mur.t / 2;
      tz = Math.max(-DEMO.mur.z1 + 2, Math.min(DEMO.mur.z1 - 2, b.z + rnd(-2, 2)));
      if (Math.abs(tz) < DEMO.mur.z0 + 2) tz = Math.sign(tz || 1) * (DEMO.mur.z0 + 2);
    } else {
      if (!fl || fl.st !== 0 || round.demo.acc[foe]) return;
      const Q = DEMO.qg, m = foe ? -1 : 1;
      const x0 = Math.min(Q.x0 * m, Q.x1 * m), x1 = Math.max(Q.x0 * m, Q.x1 * m);
      const z0 = Math.min(Q.z0 * m, Q.z1 * m), z1 = Math.max(Q.z0 * m, Q.z1 * m);
      // point du QG le plus proche, au ras du sol (une brèche au pied, pas au toit)
      tx = Math.max(x0, Math.min(x1, b.x)); tz = Math.max(z0, Math.min(z1, b.z)) + rnd(-1.5, 1.5);
    }
    const d = Math.hypot(tx - b.x, tz - b.z);
    if (d > 34 || d < 6) return;
    const ux = (tx - b.x) / d, uz = (tz - b.z) / d;
    // (on vise le béton : la ligne doit être dégagée jusqu'à 60 cm devant lui)
    if (!clearShot(b.x, 1.5, b.z, tx - ux * 0.6, 1.1, tz - uz * 0.6)) { b.rktAt = now + 900; return; }
    const a = [b.x, 1.5, b.z], e = [tx + ux * 3, 0.9, tz + uz * 3];
    const h = rayonDemo(DM, round.demo.e, a, e);
    const t = h.i >= 0 ? h.t : d / (d + 3);
    const p = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t];
    const delay = Math.min(3200, Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]) / DEMO.roquette.vitesse * 1000);
    b.rktAt = now + rnd(5500, 9000) - cfg.diff * 900;
    b.rktShow = now + 1400;
    b.ry = yawTo(ux, uz);
    sendArena({ t: 'rkt', id: b.id, a: [Math.round((a[0] + OX) * 100) / 100, a[1], Math.round(a[2] * 100) / 100], b: [Math.round((p[0] + OX) * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100], in: Math.round(delay) });
    pending.push({ at: now + delay, x: p[0], y: p[1], z: p[2], by: b.id, w: WPN.roquette, R: DEMO.roquette.R, D: DEMO.roquette.D, rk: 1 });
  }
  function hurt(bot, tgt, dmg, now) {
    if (now < (tgt.shieldUntil ?? 0)) return;
    // entre bots, les balles pèsent moins lourd : sinon la manche se joue sans les joueurs
    if (tgt.bot) damageBot(bot, tgt, Math.ceil(dmg * 0.4), now, bot.wpn);
    else damageHuman(bot, tgt, dmg, now);
  }

  // --- API pour ws.js ------------------------------------------------------------
  return {
    isBot: (id) => bots.has(id),
    _bots: () => bots, _part: (id) => parts.get(id), // (bancs d'essai)
    _tuer: (de, bot, now) => damageBot(parts.get(de), bots.get(bot), 1e6, now, 1), _mourir: (id, now) => registerKill(null, parts.get(id), now, 1),
    shieldBlocks,
    // Bots déjà en jeu, pour le message `hello` d'un nouveau connecté
    roster: () => [...bots.values()].map((b) => ({ id: b.id, name: b.name, p: [b.x + OX, b.alive ? 0 : -60, b.z], ry: b.ry, bot: 1 })),

    tick(now) {
      const dt = 0.066;
      tickN++;
      // Qui est dans l'arène ? (d'après les positions reçues)
      for (const [id, e] of players) {
        const inside = e.p[0] > OX - 400 && e.p[0] < OX + 400;
        const part = parts.get(id);
        if (inside && !part) {
          const p = { id, bot: false, name: e.name, team: -1, k: 0, d: 0, caps: 0, pts: 0, best: 0, kt: [], mk: 0, kit: e.kit ?? null, shieldUntil: now + SPAWN_SHIELD_MS };
          giveNades(p);
          parts.set(id, p);
          sendInv(p);
          if (!round) startRound(nextMode ?? cfg.mode, now);
          else {
            if (info().teams) p.team = smallerTeam(true);
            syncBots(now);
            if (round.gf && round.st === 'play') p.out = true; // gunfight : il entre à la manche suivante
            const sp = p.out ? { x: PERCH.x, z: PERCH.z, ry: 0, y: PERCH.y } : spawnFor(p);
            if (p.out) { sendTo(id, { t: 'arenaSpawn', p: [sp.x + OX, PERCH.y, sp.z], ry: 0, start: 0, out: 1 }); sendTop(id); snapshot(now, true); continue; }
            sendTo(id, { t: 'arenaSpawn', p: [sp.x + OX, 0.2, sp.z], ry: sp.ry, start: 0 });
            if (round.demo) sendTo(id, { t: 'dmoAll', e: tombes(round.demo.e) });
            sendTo(id, { t: 'brkAll', l: round.breches ?? [] });
            sendTop(id);
            snapshot(now, true);
          }
        } else if (!inside && part) {
          this.leave(id, now);
        } else if (part) {
          // vitesse au sol (les bots visent moins bien une cible qui court)
          const lx = part.lx ?? e.p[0], lz = part.lz ?? e.p[2];
          part.speed = (part.speed ?? 0) * 0.7 + (Math.hypot(e.p[0] - lx, e.p[2] - lz) / dt) * 0.3;
          part.lx = e.p[0]; part.lz = e.p[2];
        }
      }
      if (!round) return;
      if (round.st === 'play') {
        let i = 0;
        for (const b of bots.values()) tickBot(b, dt, now, (tickN + i++) % 3 === 0);
        if (round.flags) tickFlags(now);
        if (round.zone) tickZone(now);
        if (round.tags) tickTags(now);
        if (round.dom) tickDom(now, dt);
        if (round.zw) tickZombies(now);
        if (round.gf) {
          if (round.gf.pauseUntil && now >= round.gf.pauseUntil) startSub(now);
          else checkSub(now);
        }
        tickNades(now);
        tickFuts(now);
        tickMeds(now);
        tickCrate(now);
        const top = info().teams ? Math.max(round.sc[0], round.sc[1])
          : Math.max(0, ...[...parts.values()].map((p) => p.k));
        // quelqu'un joue la frappe : la limite de score attend qu'il tombe, ou qu'il y arrive
        const joue = SURSIS.has(round.mode) && humans().some((p) => (p.streak ?? 0) >= FRAPPE.sursis);
        if (round.st === 'play' && round.frappe) tickFrappe(now);
        else if (round.st === 'play' && (now >= round.endAt + (joue ? FRAPPE.prolonge : 0) || (top >= info().lim && !joue))) endRound(now);
      } else if (now >= round.endAt) {
        startRound(round.next ?? cfg.mode, now);
      }
      snapshot(now);
    },

    // États des bots à joindre au message `states`
    // far = tour lent (toutes les 2 s) : les corps en réserve sous le sol
    // ne sont renvoyés qu'à ce moment-là (la horde en compte jusqu'à 40)
    states(far = true) {
      const out = [];
      for (const b of bots.values()) {
        b.moved = false;
        if (!b.alive) { if (b.sentDead && !far) continue; b.sentDead = true; } else b.sentDead = false;
        out.push([
          b.id, Math.round((b.x + OX) * 100) / 100, b.alive ? Math.round((b.y ?? 0) * 100) / 100 : -60, Math.round(b.z * 100) / 100,
          Math.round(b.ry * 1000) / 1000, 0, 0, 0, 0, 0, 0, 0, b.wpn ?? 0, 0,
        ]);
      }
      return out;
    },

    leave(id, now = Date.now()) {
      const part = parts.get(id);
      if (!part || part.bot) return;
      dropFlagOf(id, now);
      parts.delete(id);
      if (humans().length === 0) {
        // Plus personne : la partie s'arrête, les bots rentrent au dépôt
        for (const b of bots.values()) broadcast({ t: 'pleave', id: b.id });
        bots.clear();
        parts.clear();
        round = null;
        return;
      }
      syncBots(now);
      snapshot(now, true);
    },

    // Un humain de l'arène peut-il blesser cette cible avec ce qu'il a en main ?
    allowHit(attackerId, targetId, now) {
      const a = parts.get(attackerId), t = parts.get(targetId);
      if (!a && !t) return true; // rien à voir avec l'arène
      if (!a || !t || !round || round.st !== 'play') return false;
      if (a === t) return false; // (tir ami autorisé : voir la quenelle du karma)
      if (a.out || t.out || round.gf?.pauseUntil) return false;
      if (round.mode === 'zombie' && !t.bot) return false; // on ne tire pas sur les vivants
      if (now < (t.shieldUntil ?? 0)) return false;
      const e = players.get(attackerId);
      if (round.mode === 'sniper' && e?.wpn !== WPN.sniper) return false;
      if (round.mode === 'couteau') {
        if (e?.wpn !== WPN.couteau) return false;
        const ap = posOf(a), tp = posOf(t);
        if (!ap || !tp || Math.hypot(ap.x - tp.x, ap.z - tp.z) > 5) return false;
      }
      return true;
    },
    hitBot(attackerId, botId, dmg, now) {
      const a = parts.get(attackerId), b = bots.get(botId);
      if (!a || !b) return;
      const e = players.get(attackerId);
      // arme gratinée au four de la Mère Brazier : dégâts ×2 sur les zombies
      if (round?.zw && b.zombie && a.zpap?.includes(e?.wpn ?? -1)) dmg *= 2;
      damageBot(a, b, dmg, now, e?.wpn ?? 0);
    },
    // Un humain de l'arène vient de mourir (tué par un autre humain ou tout
    // seul) : score + point de réapparition à joindre au message `death`
    playerDied(victimId, killerId, now) {
      const v = parts.get(victimId);
      if (!v) return null;
      const k = killerId ? parts.get(killerId) : null;
      const e = k && players.get(killerId);
      return registerKill(k ?? null, v, now, e?.wpn ?? 0);
    },

    // Lancer de grenade ('f') ou de fumigène ('s') : { k, d: [dx,dy,dz] regard }
    throwNade(id, msg, now) {
      const part = parts.get(id);
      if (!part || !round || round.st !== 'play') return;
      if (imposed(round.mode) || part.out || round.gf?.pauseUntil) return; // modes à arme imposée, éliminé
      if (now - (part.lastNadeAt ?? 0) < 700) return;
      const k = ['f', 's', 'x', 'l', 'k'].includes(msg.k) ? msg.k : 'f';
      if (k === 'k' ? !(round.zw && part.nm > 0) : !((TACTICAL.has(k) ? part.ns : part.nf) > 0)) return;
      const d = Array.isArray(msg.d) ? msg.d.map(Number) : null;
      if (!d || d.length !== 3 || d.some((v) => !Number.isFinite(v))) return;
      launch(part, k, d, now);
    },
    // Balle d'un joueur dans un fût explosif : { i } — il doit le voir
    shootFut(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      const i = Math.floor(Number(msg.i));
      const f = futs[i];
      if (!part || !e || !f || !round || round.st !== 'play' || round.mode === 'couteau') return;
      if (e.hp <= 0 || now < f.at || now - (part.lastFutAt ?? 0) < 150) return;
      part.lastFutAt = now;
      const pp = posOf(part);
      if (!pp) return;
      const near = Math.hypot(pp.x - f.x, pp.z - f.z) < 4;
      if (!near && !clearShot(pp.x, (pp.y ?? 0) + 1.5, pp.z, f.x, FUT.h + 0.2, f.z)) return;
      blowFut(i, id, now);
    },
    // Dégâts d'un humain sur un humain (ws.js) : l'armure de canut encaisse d'abord
    absorb(targetId, dmg) { return absorb(parts.get(targetId), dmg); },

    // CLASSE (atout, équipement, séries) : { pk, st: [3 séries] }
    setKit(id, msg) {
      const part = parts.get(id);
      const st = Array.isArray(msg.st) ? msg.st.map(String).slice(0, 3) : [];
      const kit = { pk: String(msg.pk ?? '').slice(0, 16), st: STREAKS.map((tier, i) => (tier.includes(st[i]) ? st[i] : tier[0])) };
      const e = players.get(id);
      if (e) e.kit = kit; // gardé même hors de l'arène (réutilisé à l'entrée)
      if (part) part.kit = kit;
    },
    // MARQUAGE (ping) : relayé aux coéquipiers humains — { p: [x,y,z], tid? }
    ping(id, msg, now) {
      const part = parts.get(id);
      const e = players.get(id);
      if (!part || !e || !round || now - (part.lastPingAt ?? 0) < 900) return;
      part.lastPingAt = now;
      const p = Array.isArray(msg.p) ? msg.p.map(Number) : null;
      if (!p || p.length !== 3 || p.some((v) => !Number.isFinite(v) || Math.abs(v) > 30000)) return;
      const tid = msg.tid ? String(msg.tid).slice(0, 24) : null;
      const out = { t: 'apin', by: id, name: part.name, p: p.map((v) => Math.round(v * 10) / 10), tid };
      for (const o of parts.values()) {
        if (o.bot || (info().teams ? o.team !== part.team : o.id !== id)) continue;
        sendTo(o.id, out);
      }
    },

    // MORTIER d'un poste avancé : { i: camp, p: [x, z] local }
    // ROQUETTE d'un joueur (démolition) : { a: départ, b: impact, monde } —
    // annoncée aux autres, l'explosion (dégâts + béton) tombe à l'arrivée
    rkt(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      if (!part || !e || !round?.demo || round.st !== 'play' || part.out || e.hp <= 0) return;
      if (e.wpn !== WPN.bazooka || now - (part.lastRktAt ?? 0) < DEMO.roquette.cadence) return;
      const ok = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(Number(x)));
      if (!ok(msg.a) || !ok(msg.b)) return;
      const a = msg.a.map(Number), b = msg.b.map(Number);
      a[0] -= OX; b[0] -= OX;
      const pp = posOf(part);
      if (!pp || Math.hypot(pp.x - a[0], pp.z - a[2]) > 4) return;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      if (L > 160 || Math.abs(b[0]) > ARENA.W / 2 + 8 || Math.abs(b[2]) > ARENA.D / 2 + 8) return;
      part.lastRktAt = now;
      const delay = Math.min(3200, (L / DEMO.roquette.vitesse) * 1000);
      sendArenaBut(id, { t: 'rkt', id, a: msg.a.map(Number), b: msg.b.map(Number), in: Math.round(delay) });
      pending.push({ at: now + delay, x: b[0], y: Math.max(0.05, b[1]), z: b[2], by: id, w: WPN.roquette, R: DEMO.roquette.R, D: DEMO.roquette.D, rk: 1 });
    },
    mortar(id, msg, now) {
      const part = parts.get(id);
      if (part) fireMortar(part, msg, now);
    },
    // ZOMBIES — reclouer une planche de la barricade { i } (+10 points)
    zrep(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      const i = Math.floor(Number(msg.i));
      if (!part || !e || e.hp <= 0 || gone(part) || !round?.doors || round.st !== 'play' || !ZDOORS[i]) return;
      if (now - (part.repAt ?? 0) < 650) return;
      const door = round.doors[i];
      if (door.planks >= ZPLANKS) return;
      const pp = posOf(part), [bx, bz] = doorOut(i, ZBAR);
      if (!pp || Math.hypot(pp.x - bx, pp.z - bz) > 3 || (pp.y ?? 0) > 1.5) return;
      part.repAt = now;
      door.planks++;
      // (points de réparation plafonnés à 200 par vague)
      if ((part.repWave ?? -1) !== round.zw.n) { part.repWave = round.zw.n; part.repPts = 0; }
      if (part.repPts < 200) { part.repPts += 10; zpts(part, 10, now); }
      sendArena({ t: 'aevt', k: 'plank', i, n: door.planks, rep: id });
    },
    // ZOMBIES — construire : { k: echaf|trappe|clay, x, z (local), r }
    zbuild(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      if (!part || !e || e.hp <= 0 || gone(part) || !round?.builds || round.st !== 'play') return;
      if (now - (part.buildAt ?? 0) < 350) return;
      const k = String(msg.k ?? ''), def = BUILDS[k];
      const x = snapBuild(Number(msg.x)), z = snapBuild(Number(msg.z));
      if (!def || !Number.isFinite(x) || !Number.isFinite(z)) return;
      const r = k === 'clay' ? Math.round((Number(msg.r) || 0) * 100) / 100 : (Math.floor(Number(msg.r) || 0) & 3);
      const pp = posOf(part);
      if (!pp || Math.hypot(pp.x - x, pp.z - z) > 8) return;
      part.buildAt = now;
      if ((part.mat ?? 0) < def.cost) { sendTo(id, { t: 'aevt', k: 'buildko', why: `il faut ${def.cost} 🪵` }); return; }
      const res = canPlace(k, x, z, r, round.builds);
      if (!res.ok) { sendTo(id, { t: 'aevt', k: 'buildko', why: res.why }); return; }
      part.mat -= def.cost;
      if (res.stack) {
        res.stack.lv++;
        for (const b of bots.values()) if (b.sc === res.stack.id && b.zs === 'top') b.zs = 'down';
      } else {
        round.builds.push({ id: `c${(powSeq++).toString(36)}`, k, x, z, r, lv: k === 'echaf' ? 1 : 0, by: id, armedAt: now + 1200, openUntil: 0 });
      }
      sendArena({ t: 'aevt', k: 'build', b: k, id, name: part.name, lv: res.stack?.lv ?? 1 });
      snapshot(now, true);
    },
    // ZOMBIES — achats : arme au mur { k: 'w', i } ou pot { k: 'p', i }
    zbuy(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      if (!part || !e || e.hp <= 0 || gone(part) || !round?.zw || round.st !== 'play') return;
      if (now - (part.buyAt ?? 0) < 900) return;
      const i = Math.floor(Number(msg?.i));
      const pp = posOf(part);
      if (!pp) return;
      if (msg?.k === 'w') {
        const w = ZWALL[i];
        if (!w || Math.hypot(pp.x - w[0], pp.z - w[1]) > ZDOWN.reach2) return;
        const refill = part.zwpn === w[2];
        const cost = refill ? Math.round(w[3] / 2) : w[3];
        if ((part.pts ?? 0) < cost) return;
        part.buyAt = now;
        part.pts -= cost;
        part.zwpn = w[2];
        sendArena({ t: 'aevt', k: 'zbuy', id, name: part.name, w: w[2], refill: refill ? 1 : 0, cost });
      } else if (msg?.k === 'p') {
        const pot = ZPOTS[i];
        if (!pot || Math.hypot(pp.x - pot.x, pp.z - pot.z) > ZDOWN.reach2) return;
        part.zperks ??= [];
        if (part.zperks.includes(pot.k) || (part.pts ?? 0) < pot.cost) return;
        part.buyAt = now;
        part.pts -= pot.cost;
        part.zperks.push(pot.k);
        sendArena({ t: 'aevt', k: 'zpot', id, name: part.name, p: pot.k });
      } else if (msg?.k === 'f') {
        // LE FOUR DE LA MÈRE BRAZIER : l'arme en main ressort gratinée
        const c = e.wpn ?? -1;
        if (Math.hypot(pp.x - ZFOUR.x, pp.z - ZFOUR.z) > ZDOWN.reach2 + 0.6) return;
        part.zpap ??= [];
        if (c < 1 || c > 30 || part.zpap.includes(c) || (part.pts ?? 0) < ZFOUR.cost) return;
        part.buyAt = now;
        part.pts -= ZFOUR.cost;
        part.zpap.push(c);
        sendArena({ t: 'aevt', k: 'zfour', id, name: part.name, w: c });
      } else return;
      snapshot(now, true);
    },
    // ZOMBIES — quête cachée : un Guignol touché d'une balle { i }
    zegg(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      const egg = round?.egg;
      if (!part || !e || e.hp <= 0 || gone(part) || !egg || egg.st !== 0 || round.st !== 'play') return;
      const i = Math.floor(Number(msg?.i));
      const g = ZEGG.gones[i];
      const pp = posOf(part);
      if (!g || egg.found[i] || !pp || Math.hypot(pp.x - g[0], pp.z - g[2]) > 90) return;
      egg.found[i] = 1;
      const n = egg.found.reduce((a, b) => a + b, 0);
      zpts(part, 150, now);
      sendArena({ t: 'aevt', k: 'zegg', i, n, name: part.name });
      if (n === ZEGG.gones.length) { egg.st = 1; sendArena({ t: 'aevt', k: 'zking', st: 1 }); }
      snapshot(now, true);
    },
    // ZOMBIES — veille au pied de Louis XIV (envoyé ~4×/s par qui s'y tient)
    zking(id, now) {
      const part = parts.get(id), e = players.get(id);
      const egg = round?.egg;
      if (!part || !e || e.hp <= 0 || gone(part) || egg?.st !== 1 || round.st !== 'play' || round.zw.pauseUntil) return;
      const pp = posOf(part);
      if (!pp || Math.hypot(pp.x - ZEGG.king.x, pp.z - ZEGG.king.z) > ZEGG.king.r || (pp.y ?? 0) > 1.6) return;
      const dt = egg.last ? Math.min(400, now - egg.last) : 250;
      if (!egg.prog) {
        // le Roi s'agite : sa garde sort de toutes les portes
        round.zw.toSpawn += ZEGG.guards + 3 * (humans().length - 1);
        sendArena({ t: 'aevt', k: 'zking', st: 'garde' });
      }
      // (à plusieurs on veille plus vite, mais chacun ne compte qu'une fois par message)
      if (now - (part.kingAt ?? 0) < 200) return;
      part.kingAt = now;
      egg.last = now;
      egg.prog += dt;
      if (egg.prog < ZEGG.hold) return;
      // LE ROI SE RÉVEILLE : la horde tombe, l'épée pour tous
      egg.st = 2;
      for (const b of bots.values()) {
        if (!b.alive || !b.zombie || b.zkind === 'boss') continue;
        b.blown = true;
        registerKill(null, b, now, WPN.bouchon);
      }
      const sword = 15; // code de l'épée (rang dans WEAPON_IDS + 1)
      for (const h of humans()) {
        if (h.out) continue;
        zpts(h, ZEGG.reward, now);
        h.zpap ??= [];
        if (!h.zpap.includes(sword)) h.zpap.push(sword);
        const eh = players.get(h.id);
        if (eh) try { q.addScore.run(eh.playerId, 'zroi', 1, null, now); } catch { /* invité */ }
      }
      sendArena({ t: 'aevt', k: 'zking', st: 2, by: part.name });
      snapshot(now, true);
    },
    // ZOMBIES — relever un coéquipier à terre (envoyé ~4×/s tant qu'on le fait)
    zrevive(id, msg, now) {
      const part = parts.get(id), e = players.get(id);
      const t = parts.get(String(msg?.id ?? ''));
      if (!part || !e || e.hp <= 0 || gone(part) || !t?.down || t === part || !round?.zw) return;
      const a = posOf(part), b = posOf(t);
      if (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) > ZDOWN.reach || Math.abs((a.y ?? 0) - (b.y ?? 0)) > 1.5) return;
      const d = t.down;
      if (d.by && d.by !== id && d.lastRev && now - d.lastRev < 700) return; // un autre est déjà dessus
      const dt = d.lastRev ? Math.min(400, now - d.lastRev) : 250;
      d.lastRev = now;
      d.by = id;
      d.prog += dt * (hasPot(part, 'stjo') ? 2 : 1);
      if (d.prog >= ZDOWN.revive) zUp(t, part, now);
    },
    // ZOMBIES — caisse mystère au pied du Roi : une arme spéciale pour la vie
    zbox(id, now) {
      const part = parts.get(id), e = players.get(id);
      if (!part || !e || e.hp <= 0 || gone(part) || !round?.zw || round.st !== 'play') return;
      if (now - (part.boxAt ?? 0) < 2000 || (part.pts ?? 0) < ZBOX.cost) return;
      const pp = posOf(part);
      if (!pp || Math.hypot(pp.x - ZBOX.x, pp.z - ZBOX.z) > 3.2) return;
      part.boxAt = now;
      part.pts -= ZBOX.cost;
      const w = pick(['minigun', 'bazooka', 'kar98ks', 'pompe', 'akimbo', 'marteau', 'minigun']);
      part.zwpn = w;
      sendArena({ t: 'aevt', k: 'zbox', id, name: part.name, w });
      snapshot(now, true);
    },

    // Console de match : { mode, bots, diff, chain, go }
    configure(id, msg, now) {
      if (!parts.has(id) || now - lastCfgAt < 400) return;
      lastCfgAt = now;
      if (MODES.includes(msg.mode)) nextMode = msg.mode;
      const nb = Math.floor(Number(msg.bots));
      if (nb >= 1 && nb <= 10) cfg.bots = nb;
      const nd = Math.floor(Number(msg.diff));
      if (nd >= 0 && nd <= 3) cfg.diff = nd;
      if (msg.chain === 'meme' || msg.chain === 'rotation') cfg.chain = msg.chain;
      if (msg.go) {
        startRound(nextMode ?? cfg.mode, now);
        sendArena({ t: 'aevt', k: 'cfg', name: parts.get(id).name });
        return;
      }
      if (round?.st === 'inter') round.next = nextMode ?? round.next;
      syncBots(now);
      snapshot(now, true);
    },
  };
}
