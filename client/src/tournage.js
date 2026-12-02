// MODE TOURNAGE (?tournage) : filme le jeu depuis l'appareil qui le fait tourner.
// La caméra suit un plan de tournage écrit ci-dessous, le canvas est enregistré
// par MediaRecorder (le HUD, en HTML, n'est donc pas dans l'image) : une vidéo
// par plan, proposée au téléchargement à la fin. Chargé à la demande : rien
// dans le paquet principal.
import * as THREE from 'three';
import { WEAPON_IDS } from './player/weapon.js';

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t);
const EYE = 1.62;
const DEBIT = 6.5e6; // bits/s : un plan de 9 s reste sous 10 Mo
const DEFINITION = 0.85; // part de la définition du palier, figée pendant la prise

// Plans simples : `d` durée filmée (s), `pose` temps d'installation avant de
// filmer (chargement du décor autour de la caméra), `vue(t)` avec t de 0 à 1.
// `phase` = heure du jour (0 = lever du soleil, 0,25 = midi, 0,75 = nuit).
// Plans écrits : `jouer(o)` reçoit les outils du tournage (voir plus bas).
const PLANS = [
  { nom: 'Fourvière au lever du soleil', d: 8, pose: 5, vue: (t) => ({
    pos: lerp3([-95, 6.5, -70], [-97, 17, -72], ease(t)), look: [-387, lerp(60, 72, t), -244], fov: lerp(58, 50, t), phase: lerp(0.0, 0.07, t) }) },
  { nom: 'Place Bellecour', d: 6, pose: 4, vue: (t) => {
    const a = lerp(0.59, 1.05, t), r = lerp(110, 96, t);
    return { pos: [Math.sin(a) * r, lerp(42, 34, t), Math.cos(a) * r], look: [0, 6, 0], fov: 60, phase: 0.2 };
  } },
  { nom: 'Cathédrale Saint-Jean', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([-238, 10, -202], [-226, 17, -194], t), look: [-176, lerp(20, 24, t), -162], fov: 65, phase: 0.23 }) },
  { nom: 'Quais du Rhône', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([262, 7, 14], [270, 5, -22], t), look: [300, 3, -120], fov: 60, phase: 0.41 }) },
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
];

// --- Plans écrits -----------------------------------------------------------
// Défilé de tout l'arsenal, à la première personne, sur la place Bellecour.
async function planArsenal(o) {
  // Au-dessus du Rhône, face aux quais : rien ne vient dans le champ (sur la place,
  // la zone dorée du Roi de la colline et les passants s'invitaient dans le plan).
  let champ = 70; // champ vertical de la caméra (élargi quand le cadre est décalé, voir plus bas)
  const vue = (t) => ({ pos: lerp3([262, 7, 14], [264, 6.6, 6], t), look: [300, 9, -120], fov: champ, phase: 0.41, bras: true });
  await o.tenir(4, vue);
  // Cadre décalé vers le bas : l'arme, tenue en bas à droite comme dans tout jeu de
  // tir, remonte vers le milieu de l'image. On rend une image plus haute (même
  // grossissement : le champ est élargi d'autant) et on n'en filme que les 74 % du bas.
  // (et, de même, que les 88 % de droite d'une image plus large : l'arme se recentre)
  const PART = 0.68, COTE = 0.88, c = o.camera, L = o.renderer.domElement.width, H = o.renderer.domElement.height;
  const LL = Math.round(L / COTE), HH = Math.round(H / PART), aspect = c.aspect;
  champ = (2 * Math.atan(Math.tan((70 * Math.PI) / 360) / PART) * 180) / Math.PI;
  c.aspect = LL / HH; // l'aspect décrit l'image entière, pas la fenêtre filmée
  c.setViewOffset(LL, HH, LL - L, HH - H, L, H);
  o.weapon.setLoadout([...WEAPON_IDS]);
  await o.tenir(0.6, vue);
  // Déroulé : chaque arme 0,7 s ; trois d'entre elles ont droit à une PAUSE —
  // le Kar98k et le M4 sont inspectés (retournés devant l'œil, un flanc puis
  // l'autre), l'épée est présentée lame haute puis enchaîne quatre coups.
  const etapes = [];
  for (const id of WEAPON_IDS) {
    etapes.push({ id, d: 0.7 });
    if (id === 'kar98k' || id === 'm4') etapes.push({ id, d: 2.4, inspecte: true });
    if (id === 'epee') etapes.push({ id, d: 3.0, epee: true });
  }
  const tenue = o.weapon.holder, verrou = o.state.pointerLocked;
  o.state.pointerLocked = true; // (sans écran tactile, le jeu n'écoute la détente que souris capturée)
  // deux fichiers d'une dizaine de secondes plutôt qu'un seul trop lourd
  const moitie = etapes.reduce((s, e) => s + e.d, 0) / 2;
  const lots = [[], []];
  let cumul = 0;
  for (const e of etapes) { lots[cumul < moitie ? 0 : 1].push(e); cumul += e.d; }
  try {
    for (const lot of lots) {
      const duree = lot.reduce((s, e) => s + e.d, 0);
      await o.filmer(duree, (t) => {
        let s = t * duree, e = lot[lot.length - 1];
        for (const x of lot) { if (s < x.d) { e = x; break; } s -= x.d; }
        if (o.weapon.id !== e.id) o.weapon.equip(e.id);
        tenue.userData.inspect = e.inspecte ? poseInspection(s) : e.epee ? poseEpee(s) : null;
        o.weapon.setTrigger(Boolean(e.epee) && s > 1.0 && s < 2.8); // détente tenue : les coups s'enchaînent
        return vue(t);
      });
    }
  } finally {
    o.weapon.setTrigger(false);
    tenue.userData.inspect = null;
    o.state.pointerLocked = verrou;
    c.aspect = aspect;
    c.clearViewOffset();
    o.weapon.setLoadout(null);
  }
}

// Pose d'inspection [x, y, z, rx, ry, rz] à l'instant s : l'arme monte devant
// l'œil, montre un flanc, se retourne, montre l'autre, puis revient en main.
const CLES = [
  [0, [0, 0, 0, 0, 0, 0]],
  [0.35, [-0.08, 0.1, 0.06, 0.1, 1.15, 0.3]],
  [1.0, [-0.08, 0.11, 0.06, 0.15, 1.25, 0.36]],
  [1.35, [-0.3, 0.1, 0.08, -0.15, -0.75, -0.45]],
  [1.95, [-0.3, 0.11, 0.08, -0.1, -0.85, -0.5]],
  [2.3, [0, 0, 0, 0, 0, 0]],
];
function entre(cles, s) {
  for (let i = 1; i < cles.length; i++) {
    if (s <= cles[i][0]) { const k = ease((s - cles[i - 1][0]) / (cles[i][0] - cles[i - 1][0])); return cles[i][1].map((v, j) => lerp(cles[i - 1][1][j], v, k)); }
  }
  return cles[cles.length - 1][1];
}
const poseInspection = (s) => entre(CLES, s);
// l'épée : lame dressée devant le visage (salut), puis elle repart en garde pour frapper
const poseEpee = (s) => entre([[0, [0, 0, 0, 0, 0, 0]], [0.35, [-0.16, 0.12, 0.06, 0.55, 0.25, 0.5]], [0.8, [-0.16, 0.13, 0.06, 0.6, 0.3, 0.55]], [1.0, [0, 0, 0, 0, 0, 0]]], s);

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
  const g = c.getContext('2d'), W = c.width, H = c.height;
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

// Caméra à l'épaule derrière un bot QUI COURT. On mesure d'abord qui bouge ; si le
// bot suivi s'arrête ou meurt, on passe au coureur le plus proche (la coupe se fera au montage).
async function planPoursuite(o) {
  const etat = new Map(); // id → { x, z, t, v } : vitesse lissée de chaque bot
  const mesurer = () => {
    const t = performance.now() / 1000;
    for (const id of o.remotes.ids()) {
      const p = o.remotes.getPos(id);
      if (!p || Math.abs(p.x - 20000) > 90) continue;
      const e = etat.get(id);
      if (e && t - e.t > 0.2) {
        const v = Math.hypot(p.x - e.x, p.z - e.z) / (t - e.t);
        e.v = v > 12 ? 0 : lerp(e.v, v, 0.5); // (un saut = réapparition, pas une course)
        e.x = p.x; e.z = p.z; e.t = t;
      } else if (!e) etat.set(id, { x: p.x, z: p.z, t, v: 0 });
    }
  };
  const coureur = (pres) => { // le bot qui court le plus près d'un point
    let best = null;
    for (const [id, e] of etat) {
      if (e.v < 2) continue;
      const d = Math.hypot(e.x - pres[0], e.z - pres[2]);
      if (!best || d < best.d) best = { id, d };
    }
    return best?.id ?? null;
  };
  const boites = [...o.ctx.colliders].filter((c) => Math.abs(c.minX - 20000) < 120);
  const large = { pos: [20000 + 30, 15, 24], look: [20000, 2, 0], fov: 66, phase: 0.25 };
  await o.tenir(1.2, () => { mesurer(); return large; });
  let suivi = coureur([20000, 0, 0]), arret = 0, c = null;
  await o.filmer(9, () => {
    mesurer();
    const e = suivi ? etat.get(suivi) : null, g = suivi ? o.remotes.getGroup(suivi) : null;
    if (!g || !e || e.v < 1) arret += 1; else arret = 0;
    if (!g || arret > 25) { // à l'arrêt depuis près d'une seconde : un autre
      const autre = coureur(c ?? [20000, 0, 0]);
      if (autre && autre !== suivi) { suivi = autre; arret = 0; c = null; }
    }
    const g2 = suivi ? o.remotes.getGroup(suivi) : null;
    if (!g2) return large; // personne ne court : vue d'ensemble en attendant
    const p = g2.position, av = avant(o, suivi, g2);
    const but = [p.x - av[0] * 3.2 + av[1] * 0.7, p.y + 2.0, p.z - av[1] * 3.2 - av[0] * 0.7];
    // jamais dans un conteneur : on passe au-dessus
    for (const k of boites) if (but[0] > k.minX - 0.3 && but[0] < k.maxX + 0.3 && but[2] > k.minZ - 0.3 && but[2] < k.maxZ + 0.3 && (k.maxY ?? 3) > but[1] - 0.4) but[1] = (k.maxY ?? 3) + 0.9;
    if (!c) c = [...but];
    for (let i = 0; i < 3; i++) c[i] += (but[i] - c[i]) * 0.12;
    return { pos: [...c], look: [p.x + av[0] * 3, p.y + 1.3, p.z + av[1] * 3], fov: 68, phase: 0.25 };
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
  const g = c.getContext('2d'), r = 0.47 * 1024 / Math.max(1, camera.aspect); // rond calé sur la hauteur de l'image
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
export function startTournage({ controls, camera, renderer, quality, freezer, hifi, killcam, weapon, remotes, net, ctx, scene, state, figerDefinition }) {
  const cam = { pos: [0, 30, 0], look: [0, 0, -100], fov: 60, yaw: 0, pitch: 0, joueur: null, bras: false };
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

  const pose = () => {
    if (!actif) return;
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(cam.pitch, cam.yaw, 0);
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
    if (!enregistreur()) { dire('Ce navigateur ne sait pas enregistrer le canvas.'); return; }
    bouton.hidden = true;
    const prises = []; // une vidéo par plan : fichiers légers, faciles à envoyer et à monter
    // Palier Élevé le temps du tournage, sans que la garde de fluidité le redescende
    const avant = { fov: camera.fov, niveau: quality.level, manuel: localStorage.getItem('lyon_quality_manual') };
    localStorage.setItem('lyon_quality_manual', '1');
    quality.set('eleve');
    figerDefinition(DEFINITION);
    const kcStart = killcam.start;
    killcam.start = () => false; // pas de rejeu de mort : la caméra reste au plan
    visibles = new Map(camera.children.map((e) => [e, e.visible]));
    actif = true;
    let verrou = null;
    try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* écran non verrouillable : tant pis */ }

    let numero = 0;
    // filme `vue(t)` pendant `secondes` dans un fichier à part
    const filmer = async (secondes, vue) => {
      const e = enregistreur();
      e.rec.start(1000);
      await tenir(secondes, vue);
      e.rec.stop();
      const rang = prises.filter((x) => x.plan === numero).length;
      prises.push({ blob: await e.fin, ext: e.ext, plan: numero, nom: `${numero}${rang ? String.fromCharCode(97 + rang) : ''}` });
    };
    const outils = { tenir, filmer, weapon, remotes, net, ctx, scene, camera, renderer, state,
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
        else { await tenir(p.pose, () => p.vue(0)); await filmer(p.d, p.vue); }
      } catch (err) {
        console.error('tournage, plan', i + 1, err); // un plan raté n'arrête pas les autres
        crochet = null;
      }
    }
    if (hifi.active) { cam.joueur = null; hifi.exit(); }

    actif = false;
    cam.bras = false;
    controls.setRideFollow(null);
    killcam.start = kcStart;
    globalThis.__forcePhase = null;
    camera.fov = avant.fov; camera.updateProjectionMatrix();
    montrerBras();
    figerDefinition(null);
    quality.set(avant.niveau);
    if (avant.manuel == null) localStorage.removeItem('lyon_quality_manual'); else localStorage.setItem('lyon_quality_manual', avant.manuel);
    try { await verrou?.release(); } catch { /* déjà relâché */ }

    const liens = document.createElement('div');
    liens.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%';
    for (const pr of prises) {
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(pr.blob);
      lien.download = `lyon-vibe-plan${pr.nom}.${pr.ext}`;
      lien.textContent = `Plan ${pr.nom} (${(pr.blob.size / 1e6).toFixed(1)} Mo)`;
      lien.style.cssText = 'padding:10px 14px;border-radius:999px;background:#e0324b;color:#fff;text-decoration:none';
      liens.appendChild(lien);
    }
    dire(`Tournage terminé : ${prises.length} plans sur ${PLANS.length}. Touche chaque plan pour l’enregistrer.`);
    panneau.appendChild(liens);
    bouton.hidden = false;
    bouton.textContent = 'Refaire';
    bouton.onclick = () => { liens.remove(); tourner(); };
  }

  dire(seul ? `Mode tournage : plan ${seul} seul (${PLANS[seul - 1]?.nom ?? 'inconnu'}).` : `Mode tournage : ${PLANS.length} plans, environ 3 minutes. Téléphone plié, en paysage ; ne touche à rien pendant la prise.`);
  bouton.textContent = 'Lancer le tournage';
  bouton.onclick = tourner;
}
