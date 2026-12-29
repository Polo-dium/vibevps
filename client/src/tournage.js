// MODE TOURNAGE (?tournage) : filme le jeu depuis l'appareil qui le fait tourner.
// La caméra suit un plan de tournage écrit ci-dessous, le canvas est enregistré
// par MediaRecorder (le HUD, en HTML, n'est donc pas dans l'image) : une vidéo
// par plan, proposée au téléchargement à la fin. Chargé à la demande : rien
// dans le paquet principal.
import * as THREE from 'three';
import { WEAPON_IDS } from './player/weapon.js';
import { MAP } from './world/mapScale.js';
import { setMeteoImposee } from './world/weather.js';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t);
const EYE = 1.62;
const DEBIT = 6.5e6; // bits/s : un plan de 9 s reste sous 10 Mo
const DEFINITION = 0.85; // part de la définition du palier, figée pendant la prise
// Marge en tête et en queue de chaque vidéo (s) : image tenue (ou mouvement
// prolongé pour les plans `prolonger`) qui sert aux fondus enchaînés au montage.
const MARGE = 0.5;
// PRISE IMAGE PAR IMAGE (17/12/2026) : pendant une prise, le temps du jeu est
// une horloge VIRTUELLE qui avance de 1/30 s par image enregistrée
// (performance.now et Date.now remplacés le temps de la prise) : la vidéo est
// fluide à 30 i/s même si l'appareil n'en rend que 10 — la prise dure
// simplement plus longtemps. Image de taille fixe (16:9), encodée en H.264
// par WebCodecs et rangée en MP4. Sans WebCodecs (ou ?tournage=N&direct) :
// l'ancien enregistrement en temps réel (MediaRecorder).
const FPS = 30;
const vraiPerf = performance.now.bind(performance), vraiDate = Date.now.bind(Date);

async function encodeurMp4(W, H) {
  if (typeof window.VideoEncoder !== 'function' || typeof window.VideoFrame !== 'function') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42002a']) {
    for (const accel of ['prefer-hardware', 'no-preference']) {
      const cfg = { codec, width: W, height: H, bitrate: W > 1500 ? 14e6 : 8e6, framerate: FPS, avc: { format: 'avc' }, hardwareAcceleration: accel };
      try { if (!(await VideoEncoder.isConfigSupported(cfg)).supported) continue; } catch { continue; }
      const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
      const e = { err: null };
      e.enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (x) => { e.err = x; } });
      try { e.enc.configure(cfg); } catch { continue; }
      e.fin = async () => {
        await e.enc.flush();
        e.enc.close();
        muxer.finalize();
        return new Blob([muxer.target.buffer], { type: 'video/mp4' });
      };
      return e;
    }
  }
  return null;
}

// Plans simples : `d` durée filmée (s), `pose` temps d'installation avant de
// filmer (chargement du décor autour de la caméra), `vue(t)` avec t de 0 à 1.
// `phase` = heure du jour (0 = lever du soleil, 0,25 = midi, 0,75 = nuit).
// Plans écrits : `jouer(o)` reçoit les outils du tournage (voir plus bas).
const PLANS = [
  // (17/12/2026) L'aube seulement : la ville encore allumée, le ciel qui rosit
  // puis bleuit. L'ancien plan (phase 0 → 0,07) passait de la nuit au plein jour
  // en deux secondes et montait à travers le garde-corps du pont.
  { nom: 'Fourvière au lever du soleil', d: 6, pose: 5, vue: (t) => {
    const u = ease(t);
    return { pos: lerp3([-96, 15, -71], [-98, 18.6, -73], u), look: [-387, lerp(71.4, 73.6, u), -244], fov: lerp(52, 48, u), phase: lerp(0.012, 0.038, u) };
  } },
  { nom: 'Place Bellecour', d: 6, pose: 4, vue: (t) => {
    const a = lerp(0.59, 1.05, t), r = lerp(110, 96, t);
    return { pos: [Math.sin(a) * r, lerp(42, 34, t), Math.cos(a) * r], look: [0, 6, 0], fov: 60, phase: 0.2 };
  } },
  { nom: 'Cathédrale Saint-Jean', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([-238, 10, -202], [-226, 17, -194], t), look: [-176, lerp(20, 24, t), -162], fov: 65, phase: 0.23 }) },
  { nom: 'Quais du Rhône', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([262, 7, 14], [270, 5, -22], t), look: [300, 3, -120], fov: 60, phase: 0.41 }) },
  { nom: 'Les Alpes au couchant', jouer: planAlpes },
  { nom: 'Arsenal', jouer: planArsenal },
  { nom: 'Le tag', jouer: planTag },
  { nom: 'Concert au théâtre de Fourvière', d: 9, pose: 10, vue: (t) => {
    // demi-cercle côté gradins autour du centre du théâtre (-476, -99)
    const a = lerp(-0.5, 0.25, ease(t)), r = lerp(27, 21, t), fx = 0.837, fz = 0.547;
    return { pos: [-476 + (-fx * Math.cos(a) + fz * Math.sin(a)) * r, lerp(62, 57.5, t), -99 + (-fz * Math.cos(a) - fx * Math.sin(a)) * r],
      look: [-472, 54, -96.5], fov: lerp(66, 58, t), phase: 0.76 };
  } },
  // L'arène en dernier : les bots tirent sur le joueur, et une mort hors manche renvoie à Bellecour.
  { nom: 'Arène : vue d’ensemble', arene: true, d: 6, pose: 9, vue: (t) => {
    const a = lerp(0.75, 1.5, t), r = lerp(50, 26, t);
    return { pos: [20000 + Math.sin(a) * r, lerp(17, 5, t), Math.cos(a) * r * 0.75], look: [20000, 2.5, 3], fov: 66, phase: 0.25 };
  } },
  { nom: 'Arène : dans les pas d’un bot', arene: true, jouer: planPoursuite },
  { nom: 'Arène : la balle', arene: true, jouer: planBalle },
  // (ajouté en dernier : les liens ?tournage=N des plans existants ne bougent pas)
  { nom: 'À pied, vue de dos : place Bellecour', jouer: (o) => planDos(o, { chemin: cheminBellecour, vitesse: 2.0, phase: 0.18 }) },
  { nom: 'À pied, vue de dos : rue Saint-Jean', jouer: (o) => planDos(o, { chemin: () => cheminPolyligne(RUE_SAINT_JEAN, 78), vitesse: 1.5, phase: 0.2, leve: 6, decal: -0.8 }) },
];

// Plan de l'ancienne carte → carte à l'échelle réelle
function echelle(v) {
  const k = MAP.k, kh = MAP.kh, f = (q) => (q ? [q[0] * k, q[1] * kh, q[2] * k] : q);
  return { ...v, pos: f(v.pos), look: f(v.look) };
}

// LES ALPES AU COUCHANT (10/12/2026) : depuis l'esplanade de Fourvière, au
// téléobjectif (comme les photos des Lyonnais), le Mont Blanc et Belledonne
// rosissent pendant que la ville s'allume en contrebas (world/horizon.js)
async function planAlpes(o) {
  const b = o.ctx.pois.find((q) => q.id === 'basilique');
  if (!b) return;
  const T = o.ctx.pois.find((q) => q.id === 'belvedere-fourviere'); // balustrade de l'esplanade
  const x = T ? T.x + 2 : b.x + 75, z = T ? T.z + 6 : b.z + 10, y = (o.ctx.terrainHeight?.(x, z) ?? 0) + 4;
  const dir = (az, el) => { const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; return [x + Math.sin(a) * 1000, y + Math.tan(e) * 1000, z - Math.cos(a) * 1000]; };
  // (17/12/2026) UNE seule prise : lent panoramique sur la Presqu'île, la
  // Part-Dieu et les Alpes pendant que le jour tombe et que la ville s'allume.
  // L'ancien zoom jusqu'à 9° de champ (deux prises) grossissait la ville
  // lointaine jusqu'au pixel et le Crayon masquait le massif.
  const vue = (t) => { const u = ease(t); return { pos: [x, y, z], look: dir(lerp(95, 91, u), lerp(-1.2, 0.4, u)), fov: lerp(38, 31, u), phase: lerp(0.466, 0.488, u) }; };
  await o.tenir(5, () => vue(0));
  await o.filmer(6, vue);
}

// À PIED, VUE DE DOS (17/12/2026) : la vraie vue à la 3e personne du jeu
// (player/chase.js, même avatar que chez les autres : world/selfBody.js), pas
// une caméra de tournage. Le personnage marche sur la place Bellecour vers
// Louis XIV, Fourvière au fond ; la caméra d'épaule est celle des joueurs.
async function planDos(o, { chemin, vitesse, phase, leve = 3, decal = 0 }) {
  if (!o.vueDeDos || !o.selfBody) return;
  const c = chemin(o);
  if (!c) return;
  const D = 7, ELAN = 1.5; // s filmées ; s d'élan avant la prise (la foulée est prise)
  // t de 0 à 1 sur la prise ; en dehors (marges, élan) le personnage continue de marcher
  const vue = (t) => {
    // `decal` : pas de côté par rapport au tracé (+ = à droite de la marche)
    const q = c(vitesse * D * t), p = { ...q, x: q.x - q.dz * decal, z: q.z + q.dx * decal };
    const y = (o.ctx.terrainHeight?.(p.x, p.z) ?? 0) + EYE;
    return { pos: [p.x, y, p.z], look: [p.x + p.dx * 100, y + leve, p.z + p.dz * 100], fov: 75, phase, dos: true };
  };
  o.vueDeDos(true); // charge le personnage si besoin (palier Bas)
  try {
    const tA = -(MARGE + ELAN) / D; // départ arrêté, hors prise
    for (let i = 0; i < 100 && !o.selfBody.ready && !o.selfBody.failed; i++) await o.tenir(0.2, () => vue(tA));
    if (!o.selfBody.ready) { console.warn('tournage : personnage indisponible, plan à pied sauté'); return; }
    await o.tenir(3, () => vue(tA)); // le décor se charge, la caméra d'épaule se place
    await o.tenir(ELAN, (u) => vue(tA + (u * ELAN) / D));
    await o.filmer(D, vue, { prolonger: true });
  } finally {
    o.vueDeDos(false);
  }
}
// Bellecour : droit vers Louis XIV, Fourvière au fond
function cheminBellecour(o) {
  const roi = o.ctx.pois.find((q) => q.id === 'roi'), bas = o.ctx.pois.find((q) => q.id === 'basilique');
  if (!roi || !bas) return null;
  const l = Math.hypot(bas.x - roi.x, bas.z - roi.z), dx = (bas.x - roi.x) / l, dz = (bas.z - roi.z) / l;
  const COTE = -7, DEPART = 24;
  const x0 = roi.x - dx * DEPART + dz * COTE, z0 = roi.z - dz * DEPART - dx * COTE;
  return (s) => ({ x: x0 + dx * s, z: z0 + dz * s, dx, dz });
}
// RUE SAINT-JEAN (17/12/2026) : le tracé OSM de la rue, de la Tour Rose vers la
// place Saint-Jean (pavés, vitrines, enseignes, lanternes, balcons). Le cap
// est lissé sur ±6 m : la caméra d'épaule suit la rue sans à-coups aux coudes.
const RUE_SAINT_JEAN = [[-351, -480], [-353, -471], [-364, -433], [-368, -424], [-374, -407], [-385, -370]];
function cheminPolyligne(P, depart) {
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (s) => {
    s = Math.max(0, Math.min(L[L.length - 1], s));
    let i = 1;
    while (i < P.length - 1 && L[i] < s) i++;
    const k = (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    return [lerp(P[i - 1][0], P[i][0], k), lerp(P[i - 1][1], P[i][1], k)];
  };
  return (s) => {
    const [x, z] = at(depart + s), a = at(depart + s - 6), b = at(depart + s + 6), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x, z, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
  };
}

// --- Plans écrits -----------------------------------------------------------
// Défilé de tout l'arsenal, à la première personne, sur la place Bellecour.
async function planArsenal(o) {
  const x = 34, z = 46, y = (o.ctx.terrainHeight?.(x, z) ?? 0) + EYE;
  const vue = (t) => ({ pos: [x, y, z], look: [lerp(2, -6, t), y + 2.5, 0], fov: 72, phase: 0.3, bras: true });
  await o.tenir(4, vue);
  o.weapon.setLoadout([...WEAPON_IDS]);
  await o.tenir(0.6, vue);
  const pas = 0.6; // secondes par arme : le temps qu'elle sorte du bas de l'écran
  await o.filmer(WEAPON_IDS.length * pas, (t) => {
    const id = WEAPON_IDS[Math.min(WEAPON_IDS.length - 1, Math.floor(t * WEAPON_IDS.length))];
    if (o.weapon.id !== id) o.weapon.equip(id);
    return vue(t);
  });
  o.weapon.setLoadout(null);
}

// --- Saynète du tag --------------------------------------------------------------
// Un gone peint « VIVE LA FRANCE » sur une palissade ; un autre efface le tag à
// l'AK ; le premier se retourne, l'abat, court jusqu'au corps et s'accroupit dessus.
// Tout est joué ici : les deux acteurs sont de faux joueurs distants (messages
// `pjoin` / `states` / `shot` injectés, rien ne part au serveur), la palissade
// et le tag sont des accessoires posés sur la place puis retirés.
// Lettres tracées À LA BOMBE, comme les tags du jeu : gros traits ronds aux bords
// vaporeux, main qui tremble un peu. Chaque lettre = des traits dans un carré unité.
const TRAITS = {
  V: [0.7, [[0, 0], [0.35, 1], [0.7, 0]]],
  I: [0.2, [[0.1, 0], [0.1, 1]]],
  E: [0.6, [[0.6, 0], [0, 0], [0, 1], [0.6, 1]], [[0, 0.5], [0.45, 0.5]]],
  L: [0.55, [[0, 0], [0, 1], [0.55, 1]]],
  A: [0.7, [[0, 1], [0.35, 0], [0.7, 1]], [[0.16, 0.62], [0.54, 0.62]]],
  F: [0.6, [[0.6, 0], [0, 0], [0, 1]], [[0, 0.5], [0.42, 0.5]]],
  R: [0.6, [[0, 1], [0, 0], [0.45, 0.04], [0.56, 0.27], [0.42, 0.48], [0, 0.52]], [[0.26, 0.52], [0.6, 1]]],
  N: [0.6, [[0, 1], [0, 0], [0.6, 1], [0.6, 0]]],
  C: [0.6, [[0.6, 0.16], [0.36, 0], [0.1, 0.14], [0, 0.5], [0.1, 0.86], [0.36, 1], [0.6, 0.84]]],
};
function peindreTag(c, part) { // `part` de 0 à 1 : la peinture avance trait après trait
  const g = c.getContext('2d', { willReadFrequently: false }), W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  const mots = [['VIVE', '#2f6bff'], ['LA', '#f6f6f2'], ['FRANCE', '#ff3247']];
  const esp = 0.24, blanc = 0.62;
  const unites = mots.reduce((s, [m]) => s + [...m].reduce((a, l) => a + TRAITS[l][0], 0) + esp * (m.length - 1), 0) + blanc * (mots.length - 1);
  const e = Math.min((W - 90) / unites, H - 110), y0 = (H - e) / 2;
  // tous les traits, dans l'ordre où la main les fait
  const traits = [];
  let x = (W - unites * e) / 2, n = 0;
  for (const [m, col] of mots) {
    for (const l of m) {
      const [larg, ...ts] = TRAITS[l];
      for (const t of ts) {
        traits.push({ col, pts: t.map(([u, v], i) => { // la main tremble : chaque point bouge d'un rien, toujours pareil
          const k = Math.sin((n + 1) * 12.9898 + i * 78.233) * 43758.5453, r = k - Math.floor(k);
          return [x + (u + (r - 0.5) * 0.07) * e, y0 + (v + (((r * 7) % 1) - 0.5) * 0.06) * e];
        }) });
        n++;
      }
      x += (larg + esp) * e;
    }
    x += (blanc - esp) * e;
  }
  const long = (p) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
  let reste = traits.reduce((s, t) => s + long(t.pts), 0) * part;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const t of traits) {
    if (reste <= 0) break;
    const L = long(t.pts), k = Math.min(1, reste / L);
    reste -= L;
    const chemin = () => { // le trait, coupé à la fraction k de sa longueur
      let r = L * k;
      g.beginPath(); g.moveTo(t.pts[0][0], t.pts[0][1]);
      for (let i = 1; i < t.pts.length && r > 0; i++) {
        const a = t.pts[i - 1], b = t.pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, r / d);
        g.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
        r -= d;
      }
    };
    // nuage de peinture autour, puis le cœur du trait, aux bords encore flous
    g.strokeStyle = t.col; g.shadowColor = t.col;
    g.globalAlpha = 0.5; g.shadowBlur = 34; g.lineWidth = e * 0.27; chemin(); g.stroke();
    g.globalAlpha = 0.95; g.shadowBlur = 12; g.lineWidth = e * 0.2; chemin(); g.stroke();
  }
  g.globalAlpha = 1; g.shadowBlur = 0;
}

async function planTag(o) {
  // UN VRAI MUR de la ville : une façade d'au moins 9 m près de Bellecour, avec
  // 12 m de terrain libre devant elle (ni immeuble, ni arbre, ni mobilier).
  // Repère du décor : x le long du mur, z vers l'extérieur, origine au pied du mur.
  const boites = [...o.ctx.colliders].filter((c) => Math.abs(c.minX) < 260 && Math.abs(c.minZ) < 260);
  const libre = (x, z) => !boites.some((c) => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ);
  const W = o.ctx.wallFlat ?? [];
  let mur = null;
  for (let i = 0; i + 5 < W.length; i += 6) {
    const x1 = W[i], z1 = W[i + 1], x2 = W[i + 2], z2 = W[i + 3], L = Math.hypot(x2 - x1, z2 - z1);
    if (L < 9 || W[i + 5] - W[i + 4] < 5) continue;
    const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, d = Math.hypot(mx, mz);
    if (d > 230 || (mur && d >= mur.d)) continue;
    for (const sens of [1, -1]) { // de quel côté est la rue ?
      const n = [(-(z2 - z1) / L) * sens, ((x2 - x1) / L) * sens], t = [n[1], -n[0]];
      let ok = true;
      for (let lx = -5; lx <= 10 && ok; lx += 2.5) for (let lz = 2.5; lz <= 12 && ok; lz += 1.9) ok = libre(mx + t[0] * lx + n[0] * lz, mz + t[1] * lx + n[1] * lz);
      if (ok && !libre(mx - n[0] * 3, mz - n[1] * 3)) { mur = { d, mx, mz, n, t }; break; } // (derrière, c'est bien l'immeuble)
    }
  }
  const accessoires = [];
  if (!mur) { // pas de façade dégagée (ville procédurale…) : une palissade sur un coin libre de la place
    for (let r = 18; r <= 70 && !mur; r += 6) for (let k = 0; k < 12 && !mur; k++) {
      const x = Math.sin(k * 0.55 + r) * r, z = Math.cos(k * 0.55 + r) * r;
      if (!boites.some((c) => c.maxX > x - 13 && c.minX < x + 13 && c.maxZ > z - 13 && c.minZ < z + 13)) mur = { mx: x, mz: z, n: [0, 1], t: [1, 0], pose: true };
    }
    if (!mur) return;
  }
  const sol = o.ctx.terrainHeight?.(mur.mx + mur.n[0] * 2, mur.mz + mur.n[1] * 2) ?? 0;
  const M = (x, y, z) => [mur.mx + mur.t[0] * x + mur.n[0] * z, sol + y, mur.mz + mur.t[1] * x + mur.n[1] * z];
  if (mur.pose) {
    const pal = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3, 0.24), new THREE.MeshLambertMaterial({ color: 0xb9b4a8 }));
    pal.position.set(...M(0, 1.5, -0.13));
    pal.castShadow = true; pal.receiveShadow = true;
    accessoires.push(pal);
  }
  const toile = document.createElement('canvas');
  toile.width = 1792; toile.height = 330;
  const tex = new THREE.CanvasTexture(toile);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.18),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  tag.position.set(...M(0, 1.75, 0.05));
  tag.rotation.y = Math.atan2(mur.n[0], mur.n[1]); // face peinte vers la rue
  accessoires.push(tag);
  o.scene.add(...accessoires);

  // les deux acteurs
  // lacet d'un joueur qui regarde vers (dx, dz), donnés dans le repère du décor
  const cap = (dx, dz) => Math.atan2(-(mur.t[0] * dx + mur.n[0] * dz), -(mur.t[1] * dx + mur.n[1] * dz));
  const A = { id: 'tournage-a', p: [0, 0, 1.25], ry: cap(0, -1), wpn: 0, cr: 0 };
  const B = { id: 'tournage-b', p: [5.5, 0, 9.5], ry: cap(-5.5, -9.5), wpn: 1, cr: 0 }; // 1 = AK
  o.net.inject({ t: 'pjoin', id: A.id, name: 'Gone', p: M(...A.p), ry: A.ry, bot: 1 });
  o.net.inject({ t: 'pjoin', id: B.id, name: 'Canut', p: M(...B.p), ry: B.ry, bot: 1 });
  let envoi = 0;
  const jouerActeurs = () => { // positions des acteurs, 15 fois par seconde comme le vrai réseau
    for (const a of [A, B]) for (const e of o.remotes.getGroup(a.id)?.children ?? []) if (e.isSprite) e.visible = false; // pas d'étiquette de nom à l'image
    const t = performance.now();
    if (t - envoi < 60) return;
    envoi = t;
    o.net.inject({ t: 'states', s: [A, B].map((a) => { const w = M(...a.p); return [a.id, w[0], w[1], w[2], a.ry, 0, 0, 0, 0, 0, 0, 0, a.wpn, a.cr]; }) });
  };
  const tir = (de, vers) => o.net.inject({ t: 'shot', id: de.id, a: M(de.p[0], 1.45, de.p[2]), b: M(...vers) });

  // découpage : [durée, action(u de 0 à 1, première image ?) → caméra]
  const yeux = (a, h = 1.5) => [a.p[0], h, a.p[2]];
  let tirs = 0, tombe = false, sA = null;
  const scenes = [
    [3.0, (u) => { // 1. il peint
      peindreTag(toile, Math.min(1, u * 1.15)); tex.needsUpdate = true;
      return { pos: M(lerp(-3.6, -2.6, u), 1.75, lerp(5.2, 4.4, u)), look: M(0.4, 1.6, 0), fov: 58 };
    }],
    [1.9, (u) => { // 2. l'autre arrive dans son dos et vide un chargeur sur le tag
      const n = Math.floor((u - 0.3) / 0.11);
      if (u > 0.3 && n >= tirs && tirs < 5) { tirs++; tir(B, [-1.6 + tirs * 0.7, 1.5 + (tirs % 2) * 0.4, 0.14]); }
      if (tirs >= 4) tag.visible = false;
      return { pos: M(B.p[0] + 1.3, 1.75, B.p[2] + 2.3), look: M(0, 1.5, 0), fov: 52 };
    }],
    [1.7, (u) => { // 3. il se retourne, arme en main, et tire
      const r0 = cap(0, -1), r1 = cap(B.p[0] - A.p[0], B.p[2] - A.p[2]);
      const tour = ((((r1 - r0 + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI; // demi-tour par le plus court
      A.ry = r0 + tour * ease(Math.min(1, u / 0.35));
      if (u > 0.2) A.wpn = 1;
      if (u > 0.55 && !tombe) {
        tir(A, yeux(B, 1.4));
        if (u > 0.75) { tombe = true; o.net.inject({ t: 'hp', id: B.id, by: A.id }); o.remotes.fall(B.id, A.id); o.remotes.keepDown(B.id, 12); }
      }
      return { pos: M(-2.4, 1.35, 3.6), look: M(lerp(0.2, 1.6, u), 1.45, lerp(1.2, 3.2, u)), fov: 56 };
    }],
    [2.1, (u) => { // 4. il court jusqu'au corps
      if (!sA) sA = [...A.p];
      const but = [B.p[0] - 0.25, 0, B.p[2] - 0.55];
      A.p = lerp3(sA, but, ease(u));
      A.ry = cap(but[0] - sA[0], but[2] - sA[2]);
      return { pos: M(9.5, 2.2, 3.2), look: M(lerp(1.5, 4.8, u), 1.1, lerp(3, 8.2, u)), fov: 54 };
    }],
    [2.6, (u) => { // 5. et il s'accroupit dessus, encore et encore
      A.cr = Math.floor(u * 2.6 / 0.3) % 2;
      return { pos: M(B.p[0] + lerp(2.6, 2.0, u), 0.75, B.p[2] + lerp(2.4, 2.9, u)), look: M(B.p[0] - 0.2, 0.85, B.p[2] - 0.4), fov: 50 };
    }],
  ];
  const total = scenes.reduce((s, sc) => s + sc[0], 0);
  const vue = (t) => {
    let s = t * total, v = null;
    for (const [d, f] of scenes) { if (s <= d || f === scenes[scenes.length - 1][1]) { v = f(Math.min(1, s / d)); break; } s -= d; }
    jouerActeurs();
    return { ...v, phase: 0.3 };
  };
  peindreTag(toile, 0); tex.needsUpdate = true;
  await o.tenir(4, () => { jouerActeurs(); return { pos: M(-3.6, 1.75, 5.2), look: M(0.4, 1.6, 0), fov: 58, phase: 0.3 }; }); // les acteurs se chargent
  await o.filmer(total, vue);

  o.net.inject({ t: 'pleave', id: A.id });
  o.net.inject({ t: 'pleave', id: B.id });
  o.scene.remove(...accessoires);
  for (const m of accessoires) { m.geometry.dispose(); m.material.dispose(); }
  tex.dispose();
}

// Bot vivant le plus proche d'un point, avec sa position ; null s'il n'y en a pas.
function botPres(o, de) {
  let best = null;
  for (const id of o.remotes.ids()) {
    const p = o.remotes.getPos(id);
    if (!p || Math.abs(p.x - 20000) > 90) continue;
    const d = Math.hypot(p.x - de[0], p.z - de[2]);
    if (!best || d < best.d) best = { id, p, d };
  }
  return best;
}

// Direction de marche d'un bot (unitaire, lissée), d'après ses positions successives.
const marches = new Map();
function avant(o, id, g) {
  const m = marches.get(id) ?? { x: g.position.x, z: g.position.z, d: [-Math.sin(g.rotation.y), -Math.cos(g.rotation.y)] };
  const dx = g.position.x - m.x, dz = g.position.z - m.z, l = Math.hypot(dx, dz);
  if (l > 0.25) { m.d = [lerp(m.d[0], dx / l, 0.5), lerp(m.d[1], dz / l, 0.5)]; m.x = g.position.x; m.z = g.position.z; }
  marches.set(id, m);
  const n = Math.hypot(m.d[0], m.d[1]) || 1;
  return [m.d[0] / n, m.d[1] / n];
}

// Caméra à l'épaule derrière un bot qui court dans l'arène.
async function planPoursuite(o) {
  const b = botPres(o, [20000, 0, 0]);
  if (!b) return;
  const c = [b.p.x, b.p.y + 2.2, b.p.z + 4];
  await o.filmer(8, () => {
    const g = o.remotes.getGroup(b.id);
    if (!g) return { pos: c, look: [20000, 1.5, 0], fov: 68, phase: 0.25 };
    // derrière lui, dans l'axe de son regard, avec un peu de retard (caméra portée)
    const p = g.position;
    const av = avant(o, b.id, g); // sens de marche mesuré, pas déduit de la rotation (les avatars sont tournés de π)
    const but = [p.x - av[0] * 3.4 + av[1] * 0.8, p.y + 2.1, p.z - av[1] * 3.4 - av[0] * 0.8];
    for (let i = 0; i < 3; i++) c[i] += (but[i] - c[i]) * 0.07;
    return { pos: [...c], look: [p.x + av[0] * 4, p.y + 1.4, p.z + av[1] * 4], fov: 68, phase: 0.25 };
  });
}

// Vrai si le segment (au sol) croise une boîte de collision à hauteur de balle.
function coupe(colliders, a, b) {
  for (const c of colliders) {
    if (c.maxX < Math.min(a[0], b[0]) || c.minX > Math.max(a[0], b[0]) || c.maxZ < Math.min(a[2], b[2]) || c.minZ > Math.max(a[2], b[2])) continue;
    if ((c.minY ?? 0) > 1.6 || (c.maxY ?? 9) < 1.2) continue;
    for (let i = 1; i < 24; i++) {
      const x = lerp(a[0], b[0], i / 24), z = lerp(a[2], b[2], i / 24);
      if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ) return true;
    }
  }
  return false;
}

// Lunette dessinée DANS l'image (celle du jeu est en HTML, donc hors enregistrement) :
// un cache noir percé d'un rond, avec un réticule fin, porté par la caméra.
function creerLunette(camera) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d', { willReadFrequently: false }), r = 0.47 * 1024 / Math.max(1, camera.aspect); // rond calé sur la hauteur de l'image
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 1024);
  g.globalCompositeOperation = 'destination-out';
  const trou = g.createRadialGradient(512, 512, r * 0.9, 512, 512, r);
  trou.addColorStop(0, 'rgba(0,0,0,1)');
  trou.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = trou;
  g.beginPath(); g.arc(512, 512, r, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = 'rgba(0,0,0,0.9)';
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(512 - r, 512); g.lineTo(512 - 14, 512); g.moveTo(512 + 14, 512); g.lineTo(512 + r, 512);
  g.moveTo(512, 512 - r); g.lineTo(512, 512 - 14); g.moveTo(512, 512 + 14); g.lineTo(512, 512 + r); g.stroke();
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(512 - r, 512); g.lineTo(512 - r * 0.45, 512); g.moveTo(512 + r * 0.45, 512); g.lineTo(512 + r, 512);
  g.moveTo(512, 512 + r * 0.45); g.lineTo(512, 512 + r); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  m.renderOrder = 9999;
  m.frustumCulled = false;
  m.userData.tournage = true; // (ne pas l'escamoter avec les bras)
  m.visible = false;
  camera.add(m);
  // à 0,3 m devant l'œil, un carré qui couvre toute la largeur de l'image quel que soit le champ
  m.userData.caler = () => { const l = 2 * 0.3 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.02; m.position.set(0, 0, -0.3); m.scale.set(l, l, 1); };
  m.userData.jeter = () => { camera.remove(m); tex.dispose(); m.geometry.dispose(); m.material.dispose(); };
  return m;
}

// Le tireur épaule son Kar98k à lunette, vise, tire ; on suit la balle AU RALENTI
// jusqu'en pleine tête, puis on reste sur la chute. Dès qu'elle est choisie, la
// cible est pilotée ici (sa vraie course continue côté serveur) : elle avance
// dans sa direction à 12 % de sa vitesse pendant la visée, 7 % pendant le vol —
// la ligne de tir contrôlée au départ reste donc dégagée.
async function planBalle(o) {
  const HAUT = 1.63; // hauteur de la tête
  // 1. vitesse de chaque bot, mesurée sur une demi-seconde
  const lire = () => new Map(o.remotes.ids().map((id) => { const p = o.remotes.getPos(id); return [id, p ? [p.x, p.y, p.z] : null]; }));
  const p0 = lire(), t0 = performance.now();
  await o.tenir(0.5, () => ({}));
  const p1 = lire(), dt = Math.max(0.05, (performance.now() - t0) / 1000);
  // 2. un bot et un poste de tir à ~30 m d'où la ligne est dégagée
  let choix = null;
  for (const [id, p] of p1) {
    if (!p || Math.abs(p[0] - 20000) > 90) continue;
    for (let k = 0; k < 16 && !choix; k++) {
      const a = (k / 16) * Math.PI * 2, d = [p[0] + Math.sin(a) * 30, EYE, p[2] + Math.cos(a) * 30];
      if (Math.abs(d[0] - 20000) < 62 && Math.abs(d[2]) < 46 && !coupe(o.ctx.colliders, d, [p[0], 1.45, p[2]])) choix = { id, d, p };
    }
    if (choix) break;
  }
  if (!choix) { const b = botPres(o, [20000, 0, 0]); if (!b) return; choix = { id: b.id, d: [b.p.x + 24, EYE, b.p.z + 10], p: [b.p.x, b.p.y, b.p.z] }; }
  const q = p0.get(choix.id) ?? choix.p;
  let vit = [(choix.p[0] - q[0]) / dt, (choix.p[2] - q[2]) / dt];
  const v = Math.hypot(vit[0], vit[1]);
  if (v > 4) vit = [vit[0] * 4 / v, vit[1] * 4 / v]; // (une réapparition entre les deux mesures fausserait tout)

  // 3. la cible est à nous : `avance` = secondes de sa course déjà jouées, au ralenti
  let avance = 0, lent = 0.12, dernier = performance.now(), touche = false;
  const tete = () => [choix.p[0] + vit[0] * avance, choix.p[1] + HAUT, choix.p[2] + vit[1] * avance];
  o.avantRendu(() => { // après l'animation du jeu, avant le rendu
    const t = performance.now();
    avance += Math.min(0.1, (t - dernier) / 1000) * lent;
    dernier = t;
    const g = o.remotes.getGroup(choix.id);
    if (g && !touche) g.position.set(choix.p[0] + vit[0] * avance, choix.p[1], choix.p[2] + vit[1] * avance);
  });

  const balle = new THREE.Group();
  const ogive = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.007, 0.05, 10), new THREE.MeshBasicMaterial({ color: 0xc9953a }));
  ogive.rotation.x = Math.PI / 2; // la pointe vers +z
  const sillage = new THREE.Mesh(new THREE.CylinderGeometry(0.0005, 0.004, 0.6, 6, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  sillage.rotation.x = Math.PI / 2;
  sillage.position.z = -0.33;
  balle.add(ogive, sillage);
  balle.visible = false;
  o.scene.add(balle);
  const lunette = creerLunette(o.camera);

  o.placer([...choix.d]); // le joueur est au poste de tir
  const epaule = () => ({ pos: choix.d, look: tete(), fov: 70, phase: 0.25, bras: true });
  await o.tenir(0.3, epaule); // les bras reviennent à l'image…
  o.weapon.setLoadout(['kar98ks']); // …puis l'arme sort
  await o.tenir(1.1, epaule);

  const A = 1.0, B = 0.45, C = 1.2, VOL = 3.0, CHUTE = 2.6, TIR = A + B + C;
  let depart = null, fin = tete();
  await o.filmer(TIR + VOL + CHUTE, (t) => {
    const s = t * (TIR + VOL + CHUTE);
    if (s < TIR) { // à l'épaule, puis l'œil vient à la lunette, puis visée tenue sur la tête
      const u = s < A ? 0 : Math.min(1, (s - A) / B), dans = u > 0.55, c = tete();
      lunette.visible = dans;
      const souffle = dans ? Math.sin(s * 2.1) * 0.04 : 0; // la visée respire
      const recul = s > TIR - 0.07 ? 0.5 : 0; // le coup part
      return { pos: choix.d, look: [c[0], c[1] + souffle + recul, c[2]], fov: dans ? 13 : lerp(70, 34, u / 0.55), phase: 0.25, bras: !dans };
    }
    if (!depart) { // le coup est parti : tout ralentit, la balle sort du canon
      lent = 0.07;
      const c = tete(), dx = c[0] - choix.d[0], dy = c[1] - choix.d[1], dz = c[2] - choix.d[2], l = Math.hypot(dx, dy, dz) || 1;
      depart = [choix.d[0] + (dx / l) * 0.9, choix.d[1] + (dy / l) * 0.9, choix.d[2] + (dz / l) * 0.9];
      lunette.visible = false;
      balle.visible = true;
    }
    if (s < TIR + VOL) { // on suit la balle
      fin = tete();
      const k = ((s - TIR) / VOL) ** 1.7; // elle sort lentement du canon, puis file
      const pb = lerp3(depart, fin, k);
      balle.position.set(pb[0], pb[1], pb[2]);
      balle.lookAt(fin[0], fin[1], fin[2]);
      const dx = fin[0] - pb[0], dz = fin[2] - pb[2], l = Math.hypot(dx, dz) || 1;
      return { pos: [pb[0] - (dx / l) * 0.3 + (dz / l) * 0.045, pb[1] + 0.035, pb[2] - (dz / l) * 0.3 - (dx / l) * 0.045],
        look: fin, fov: lerp(44, 60, k), phase: 0.25 };
    }
    if (!touche) { // en pleine tête
      touche = true;
      balle.visible = false;
      o.remotes.fall(choix.id); // la chute tout de suite à l'image…
      o.net.send({ t: 'hit', target: choix.id, dmg: 100 }); // …et la vraie élimination côté serveur
    }
    // arrêt à 3 m, lent tour autour de l'endroit où il tombe (le corps réapparaît ailleurs ensuite)
    const u = (s - TIR - VOL) / CHUTE, dx = fin[0] - choix.d[0], dz = fin[2] - choix.d[2], l = Math.hypot(dx, dz) || 1;
    const a = Math.atan2(-dx / l, -dz / l) + u * 0.9;
    return { pos: [fin[0] + Math.sin(a) * 3.4, lerp(1.6, 1.25, u), fin[2] + Math.cos(a) * 3.4],
      look: [fin[0], lerp(1.0, 0.45, Math.min(1, u * 3)), fin[2]], fov: 56, phase: 0.25 };
  });
  o.avantRendu(null);
  o.weapon.setLoadout(null);
  lunette.userData.jeter();
  o.scene.remove(balle);
  ogive.geometry.dispose(); ogive.material.dispose(); sillage.geometry.dispose(); sillage.material.dispose();
}

// --- Moteur ------------------------------------------------------------------
export function startTournage({ controls, camera, renderer, quality, freezer, hifi, killcam, weapon, remotes, net, ctx, scene, figerDefinition, selfBody, vueDeDos, lumiereDuJeu, post, tailleFixe }) {
  const params = new URLSearchParams(location.search);
  const parImage = !params.has('direct') && typeof window.VideoEncoder === 'function' && !!post && !!tailleFixe;
  const [W, H] = params.get('video') === '720' ? [1280, 720] : [1920, 1080];
  // horloge virtuelle des prises image par image
  let horloge = null, capture = null;
  const horlogeVirtuelle = (on) => {
    if (on) {
      const r = vraiPerf();
      horloge = { v: r, v0: r, r0: r, d0: vraiDate() };
      performance.now = () => horloge.v;
      Date.now = () => horloge.d0 + (horloge.v - horloge.v0);
    } else {
      performance.now = vraiPerf;
      Date.now = vraiDate;
      horloge = null;
    }
  };
  if (post) { // l'image vient d'être rendue : on la prend, puis le temps avance d'une image
    const rendu = post.render.bind(post);
    post.render = (...a) => { const r = rendu(...a); capture?.(); return r; };
  }
  const cam = { pos: [0, 30, 0], look: [0, 0, -100], fov: 60, yaw: 0, pitch: 0, joueur: null, bras: false, dos: false };
  let actif = false;
  const seul = Number(new URLSearchParams(location.search).get('tournage')) || 0;
  let crochet = null; // plan écrit : retouche de la scène juste avant le rendu
  let visibles = null; // ce que la caméra portait de visible avant la prise (arme, bras… pas la bombe ni le volant)
  const montrerBras = () => { if (visibles) camera.children.forEach((e) => { e.visible = visibles.get(e) ?? e.visible; }); };

  const panneau = document.createElement('div');
  panneau.style.cssText = 'position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;'
    + 'background:rgba(10,14,24,.88);color:#fff;font:600 15px system-ui,sans-serif;padding:12px 16px;border-radius:12px;'
    + 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:92vw;text-align:center';
  const texte = document.createElement('span');
  const bouton = document.createElement('button');
  bouton.style.cssText = 'font:inherit;padding:10px 16px;border:0;border-radius:999px;background:#e0324b;color:#fff';
  panneau.append(texte, bouton);
  document.body.appendChild(panneau);
  const dire = (t) => { texte.textContent = t; };

  // REPÈRES DE JEU hors de l'image : balises (Roi de la colline, quenelle,
  // missions, rendez-vous), bulles des passants, et toute étiquette de texte
  // flottante (noms des joueurs et des PNJ : sprites dessinés sans test de profondeur).
  const reperes = new Map(); // objet → visibilité d'avant la prise
  let releve = 0;
  const masquerReperes = () => {
    const t = performance.now();
    if (t - releve > 1000) {
      releve = t;
      scene.traverse((o) => {
        if (!reperes.has(o) && (o.userData.repereJeu || (o.isSprite && o.material?.depthTest === false))) reperes.set(o, o.visible);
      });
    }
    for (const o of reperes.keys()) o.visible = false;
  };
  const rendreReperes = () => { for (const [o, v] of reperes) o.visible = v; reperes.clear(); releve = 0; };

  const pose = () => {
    if (!actif) return;
    masquerReperes();
    if (!cam.dos) { // (vue de dos : la caméra d'épaule du jeu est déjà en place, player/chase.js)
      camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(cam.pitch, cam.yaw, 0);
    }
    if (Math.abs(camera.fov - cam.fov) > 1e-3) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    if (!cam.bras) for (const enfant of camera.children) if (!enfant.userData.tournage) enfant.visible = false; // bras et arme hors champ
    for (const enfant of camera.children) enfant.userData.caler?.();
    crochet?.();
    camera.updateMatrixWorld(true);
  };
  const majFreezer = freezer.update.bind(freezer);
  freezer.update = () => { pose(); majFreezer(); }; // juste avant chaque rendu
  const suivi = () => { const p = cam.joueur ?? cam.pos; return { x: p[0], y: p[1] - EYE, z: p[2] }; };

  function viser(v) {
    const bras = cam.bras;
    cam.bras = false;
    cam.dos = false;
    Object.assign(cam, v);
    if (cam.bras && !bras) montrerBras();
    const dx = cam.look[0] - cam.pos[0], dy = cam.look[1] - cam.pos[1], dz = cam.look[2] - cam.pos[2];
    cam.yaw = Math.atan2(-dx, -dz);
    cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    // les contrôles regardent du même côté (tri des objets, pluie, son)
    controls.kick(cam.pitch - camera.rotation.x, cam.yaw - controls.yaw);
    controls.setRideFollow(suivi); // (une mort ou un trajet du jeu peut l'avoir retiré)
    if (v.phase != null) globalThis.__forcePhase = v.phase;
  }
  const image = () => new Promise((r) => requestAnimationFrame(r));
  async function tenir(secondes, vue) { // joue `vue(t)` en temps réel, t de 0 à 1
    const t0 = performance.now();
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / (secondes * 1000));
      viser(vue(t));
      if (t >= 1) return;
      await image();
    }
  }

  function enregistreur() {
    const flux = renderer.domElement.captureStream(30);
    const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!type) return null;
    const morceaux = [];
    const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: DEBIT });
    rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const fin = new Promise((r) => { rec.onstop = () => r(new Blob(morceaux, { type })); });
    return { rec, fin, ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
  }

  async function tourner() {
    if (!parImage && !enregistreur()) { dire('Ce navigateur ne sait pas enregistrer le canvas.'); return; }
    bouton.hidden = true;
    const prises = []; // une vidéo par plan : fichiers légers, faciles à envoyer et à monter
    // Palier Élevé le temps du tournage, sans que la garde de fluidité le redescende
    const avant = { fov: camera.fov, niveau: quality.level, manuel: localStorage.getItem('lyon_quality_manual') };
    localStorage.setItem('lyon_quality_manual', '1');
    quality.set('eleve');
    figerDefinition(parImage ? 1 : DEFINITION);
    if (parImage) tailleFixe(W, H); // 16:9 quel que soit l'écran
    setMeteoImposee('clair'); // ni neige au sol, ni brume du jour : des prises reproductibles
    const kcStart = killcam.start;
    killcam.start = () => false; // pas de rejeu de mort : la caméra reste au plan
    visibles = new Map(camera.children.map((e) => [e, e.visible]));
    lumiereDuJeu?.(true); // la lumière adaptative des joueurs (render/daylight.js) reste allumée
    ctx.tournageSansFete = true; // Fête des Lumières (une nuit sur trois) : jamais dans une prise
    // Étoiles du dôme : cases de 0,26° (sky.js) — au champ serré des plans de
    // paysage en 1080p, des carrés blancs de 6 px, encore là quand le ciel
    // est déjà bleu à l'aube et au couchant (prises de Polo, 17/12/2026)
    ctx.tournageSansEtoiles = true;
    actif = true;
    let verrou = null;
    try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* écran non verrouillable : tant pis */ }

    let numero = 0;
    // filme `vue(t)` pendant `secondes` dans un fichier à part
    // `prolonger` : le mouvement continue dans les marges (vue(t) appelée pour
    // t un peu hors de [0, 1]) ; sinon l'image est tenue au début et à la fin
    const jouerPrise = async (secondes, vue, prolonger) => {
      if (prolonger) {
        const T = secondes + 2 * MARGE;
        await tenir(T, (u) => vue((u * T - MARGE) / secondes));
      } else {
        await tenir(MARGE, () => vue(0));
        await tenir(secondes, vue);
        await tenir(MARGE, () => vue(1));
      }
    };
    const filmer = async (secondes, vue, { prolonger = false } = {}) => {
      const duree = secondes + 2 * MARGE;
      const E = parImage ? await encodeurMp4(W, H) : null;
      // en temps réel, rien d'autre que l'image à l'écran (une capture d'écran
      // resterait propre) ; image par image, le panneau montre l'avancement
      if (!E) panneau.style.visibility = 'hidden';
      if (E) {
        let n = 0;
        const N = Math.round(duree * FPS);
        horlogeVirtuelle(true);
        capture = () => {
          if (n >= N || E.err) { horloge.v += 1000 / FPS; return; } // (le temps avance toujours : la prise se termine)
          if (vraiPerf() - horloge.r0 < horloge.v - horloge.v0) return; // jamais plus vite que le temps réel
          if (E.enc.encodeQueueSize > 6) return; // l'encodeur souffle : on rejoue la même image
          const f = new VideoFrame(renderer.domElement, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
          E.enc.encode(f, { keyFrame: n % FPS === 0 });
          f.close();
          n++;
          horloge.v += 1000 / FPS;
          dire(`Plan ${numero} : image ${n}/${N}`);
        };
        try { await jouerPrise(secondes, vue, prolonger); } finally { capture = null; horlogeVirtuelle(false); }
        const blob = await E.fin();
        prises.push({ blob, ext: 'mp4', plan: numero, duree: n / FPS, images: n });
      } else {
        const e = enregistreur();
        e.rec.start(1000);
        await jouerPrise(secondes, vue, prolonger);
        e.rec.stop();
        prises.push({ blob: await e.fin, ext: e.ext, plan: numero, duree });
      }
      panneau.style.visibility = '';
    };
    const outils = { tenir, filmer, weapon, remotes, net, ctx, scene, camera, selfBody, vueDeDos,
      placer: (p) => { cam.joueur = p; }, avantRendu: (fn) => { crochet = fn; } };

    for (let i = 0; i < PLANS.length; i++) {
      const p = PLANS[i];
      if (seul && seul !== i + 1) continue; // ?tournage=9 : ce plan-là seulement
      numero = i + 1;
      dire(`Plan ${i + 1}/${PLANS.length} : ${p.nom}`);
      try {
        if (p.arene && !hifi.active) {
          viser({ pos: [20000 + 34, 17, 26], look: [20000, 2.5, 3], fov: 66, phase: 0.25 });
          await tenir(1.5, () => ({ pos: [20000 + 34, 17, 26], look: [20000, 2.5, 3] }));
          if (hifi.enter('roue', 'Bellecour')) cam.joueur = [controls.position.x, controls.position.y + EYE, controls.position.z];
          await tenir(4, () => ({})); // le match démarre, les bots se déploient
        } else if (!p.arene && hifi.active) { cam.joueur = null; hifi.exit(); }
        if (!p.arene) cam.joueur = null;
        if (p.jouer) await p.jouer(outils);
        else {
          // plans écrits sur l'ancienne carte (échelle 0,5 / 0,6) : remis à
          // l'échelle de la carte réelle (world/mapScale.js) — sauf l'arène
          const vue = p.arene ? p.vue : (t) => echelle(p.vue(t));
          await tenir(p.pose, () => vue(0)); await filmer(p.d, vue);
        }
      } catch (err) {
        console.error('tournage, plan', i + 1, err); // un plan raté n'arrête pas les autres
        crochet = null;
      }
    }
    if (hifi.active) { cam.joueur = null; hifi.exit(); }

    actif = false;
    cam.bras = false;
    cam.dos = false;
    rendreReperes();
    lumiereDuJeu?.(false);
    ctx.tournageSansFete = false;
    ctx.tournageSansEtoiles = false;
    controls.setRideFollow(null);
    killcam.start = kcStart;
    globalThis.__forcePhase = null;
    camera.fov = avant.fov; camera.updateProjectionMatrix();
    montrerBras();
    setMeteoImposee(null);
    if (parImage) tailleFixe(null);
    figerDefinition(null);
    quality.set(avant.niveau);
    if (avant.manuel == null) localStorage.removeItem('lyon_quality_manual'); else localStorage.setItem('lyon_quality_manual', avant.manuel);
    try { await verrou?.release(); } catch { /* déjà relâché */ }

    const liens = document.createElement('div');
    liens.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%';
    for (const pr of prises) {
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(pr.blob);
      lien.download = `lyon-vibe-plan${pr.plan}.${pr.ext}`;
      lien.textContent = `Plan ${pr.plan} · ${pr.duree.toFixed(1)} s (${(pr.blob.size / 1e6).toFixed(1)} Mo)`;
      lien.style.cssText = 'padding:10px 14px;border-radius:999px;background:#e0324b;color:#fff;text-decoration:none';
      liens.appendChild(lien);
    }
    dire(`Tournage terminé : ${prises.length} plans sur ${PLANS.length}. Touche chaque plan pour l’enregistrer.`);
    panneau.appendChild(liens);
    bouton.hidden = false;
    bouton.textContent = 'Refaire';
    bouton.onclick = () => { liens.remove(); tourner(); };
  }

  const mode = parImage ? ` Prise image par image en ${W}×${H} à ${FPS} i/s : même si l'écran rame, la vidéo sera fluide.` : ' Prise en temps réel.';
  dire((seul ? `Mode tournage : plan ${seul} seul (${PLANS[seul - 1]?.nom ?? 'inconnu'}).` : `Mode tournage : ${PLANS.length} plans.`) + mode + ' Ne touche à rien pendant la prise.');
  bouton.textContent = 'Lancer le tournage';
  bouton.onclick = tourner;
}
