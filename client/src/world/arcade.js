import * as THREE from 'three';
import { addBox } from './utils.js';
import { makeTextTexture, makeGlowSprite } from './utils.js';
import { ARCADE } from './layout.js';
import { buildJetpackPad } from './city.js';
import { estJouable } from '../games/shell.js';
import { creerDeparts } from './departs.js';

const BODY_MAT = new THREE.MeshLambertMaterial({ color: 0x2b3552, emissive: 0x0d1220 }); // (lisible dans la salle sombre)
const PANEL_MAT = new THREE.MeshLambertMaterial({ color: 0x3a4870, emissive: 0x10172a });
const NEONS = [0x00ffd5, 0xff3df0, 0xffe14d, 0x4dff6a, 0xff7a4d, 0x4da6ff, 0xc44dff];

export function buildArcade(realCtx, { onPlayGame, onOpenCreator, onIdees }) {
  const { x: acx, z: acz, w, d, h, doorWidth, doorHeight } = ARCADE;
  // Pavillon construit dans un repère LOCAL (centre à l'origine, porte vers
  // +z local), puis pivoté d'un seul bloc : sur le vrai Lyon, la porte
  // regarde la statue du Roi (est de la place) et le bâtiment suit l'axe de
  // Bellecour (belleRot). Sans OSM, orientation historique inchangée.
  const yaw = realCtx.belleRot ? realCtx.belleRot.yaw + Math.PI / 2 : 0;
  const yCos = Math.cos(yaw), ySin = Math.sin(yaw);
  const toWorld = (x, z) => [acx + x * yCos + z * ySin, acz - x * ySin + z * yCos];
  const shell = new THREE.Group();
  shell.position.set(acx, 0, acz);
  shell.rotation.y = yaw;
  realCtx.scene.add(shell);
  const ctx = {
    ...realCtx,
    scene: shell,
    colliders: {
      push(b) {
        // Tronçonne en morceaux ≤ 3,5 m avant de ré-englober en AABB monde :
        // l'approximation par excès des coins tournés ne bouche pas la porte.
        const sx = b.maxX - b.minX, sz = b.maxZ - b.minZ;
        const nx = Math.max(1, Math.ceil(sx / 3.5)), nz = Math.max(1, Math.ceil(sz / 3.5));
        for (let i = 0; i < nx; i++) {
          for (let j = 0; j < nz; j++) {
            const p = {
              minX: b.minX + (sx * i) / nx, maxX: b.minX + (sx * (i + 1)) / nx,
              minZ: b.minZ + (sz * j) / nz, maxZ: b.minZ + (sz * (j + 1)) / nz,
            };
            const pts = [[p.minX, p.minZ], [p.maxX, p.minZ], [p.minX, p.maxZ], [p.maxX, p.maxZ]]
              .map(([x, z]) => toWorld(x, z));
            realCtx.colliders.push({
              minX: Math.min(...pts.map((q) => q[0])), maxX: Math.max(...pts.map((q) => q[0])),
              minZ: Math.min(...pts.map((q) => q[1])), maxZ: Math.max(...pts.map((q) => q[1])),
              minY: b.minY, maxY: b.maxY,
              // vraie forme tournée : la boîte droite débordait d'un bon mètre
              // devant les murs (on butait dans le vide, ou on montait sur le toit)
              obb: [...toWorld((p.minX + p.maxX) / 2, (p.minZ + p.maxZ) / 2), yaw, (p.maxZ - p.minZ) / 2, (p.maxX - p.minX) / 2],
            });
          }
        }
      },
    },
    interactables: {
      push(it) {
        const [x, z] = toWorld(it.x, it.z);
        realCtx.interactables.push({ ...it, x, z });
      },
    },
    pois: realCtx.pois && {
      push(p) {
        const [x, z] = toWorld(p.x, p.z);
        realCtx.pois.push({ ...p, x, z });
      },
    },
  };
  const cx = 0, cz = 0;
  realCtx.arcadeRepere = { monde: toWorld, yaw, w, d }; // (porte de service et cabine : cocoVille.js)
  ctx.pois?.push({ id: 'arcade', nom: "Salle d'arcade", emoji: '🕹️', x: cx, z: cz });
  // REFUGE des nuits d'invasion (world/survie.js) : la porte se barricade
  {
    const [px, pz] = toWorld(0, d / 2 - 0.3), [qx, qz] = toWorld(0, d / 2 + 0.7);
    (realCtx.refuges ??= []).push({
      id: 'arcade', nom: "la salle d'arcade", x: px, y: 0, z: pz, nx: qx - px, nz: qz - pz, w: doorWidth, h: doorHeight,
      dedans: (x, z) => { const dx = x - acx, dz = z - acz; return Math.abs(dx * yCos - dz * ySin) < w / 2 && Math.abs(dx * ySin + dz * yCos) < d / 2 - 0.3; },
    });
  }
  const t = 0.6;
  const south = cz + d / 2, north = cz - d / 2;
  const west = cx - w / 2, east = cx + w / 2;

  // Occlusion : les murs/toit/enseigne restent toujours visibles (silhouette
  // de la ville), mais le contenu intérieur (bornes, sol, néons de plafond)
  // ne se dessine que si on est près de la porte — inutile de payer son
  // rendu quand on n'y voit rien depuis l'extérieur. Colliders/interactables
  // restent branchés sur ctx (donc réels) que l'intérieur soit visible ou
  // non : seul le rendu bascule, jamais la physique.
  const interior = new THREE.Group();
  shell.add(interior);
  const ictx = { ...ctx, scene: interior };
  const doorWorld = toWorld(0, south);
  let interiorVisible = true;
  let occlusionTimer = 0;
  ctx.updatables.push((dt) => {
    occlusionTimer -= dt;
    if (occlusionTimer > 0) return;
    occlusionTimer = 0.3;
    const p = realCtx.playerPos?.();
    if (!p) return;
    const dist = Math.hypot(p.x - doorWorld[0], p.z - doorWorld[1]);
    if (interiorVisible && dist > 55) { interiorVisible = false; interior.visible = false; }
    else if (!interiorVisible && dist < 40) { interiorVisible = true; interior.visible = true; }
  });

  // PAVILLON LYONNAIS : pierre de taille, soubassement, grandes baies
  // cintrées (vitrées, elles s'allument néon la nuit), corniche ; toit en
  // croupe de zinc cerné d'un liseré néon. Les murs restent des boîtes
  // taguables à collision (mêmes dimensions qu'avant).
  const facade = makePavilionFacade();
  const lit = [];
  const wallMat = (len) => {
    const m = new THREE.MeshLambertMaterial({
      map: facade.map.clone(), emissiveMap: facade.emissive.clone(),
      emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0,
    });
    for (const tx of [m.map, m.emissiveMap]) {
      tx.wrapS = THREE.RepeatWrapping;
      tx.repeat.set(Math.max(1, Math.round(len / 4.2)), 1);
      tx.needsUpdate = true;
    }
    lit.push(m);
    return m;
  };
  const plainStone = new THREE.MeshLambertMaterial({ color: 0xc9b896 });
  addBox(ctx, { x: cx, z: north + t / 2, w, h, d: t, material: wallMat(w), taggable: true });
  addBox(ctx, { x: west + t / 2, z: cz, w: t, h, d, material: wallMat(d), taggable: true });
  addBox(ctx, { x: east - t / 2, z: cz, w: t, h, d, material: wallMat(d), taggable: true });
  // Façade sud avec porte
  const sideW = (w - doorWidth) / 2;
  addBox(ctx, { x: west + sideW / 2, z: south - t / 2, w: sideW, h, d: t, material: wallMat(sideW), taggable: true });
  addBox(ctx, { x: east - sideW / 2, z: south - t / 2, w: sideW, h, d: t, material: wallMat(sideW), taggable: true });
  addBox(ctx, { x: cx, y: doorHeight, z: south - t / 2, w: doorWidth, h: h - doorHeight, d: t, material: plainStone, taggable: true });
  // Toit plat (collision, corniche) + croupe de zinc par-dessus
  addBox(ctx, { x: cx, y: h, z: cz, w: w + 1, h: 0.5, d: d + 1, color: 0xd8ccb0 });
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4),
    new THREE.MeshStandardMaterial({ color: 0x6f7a86, roughness: 0.45, metalness: 0.6 })
  );
  roof.scale.set(w + 0.6, 3.2, d + 0.6);
  roof.position.set(cx, h + 0.5 + 1.6, cz);
  roof.castShadow = true;
  ctx.scene.add(roof);
  // Liseré néon au bord du toit (rose côté porte, cyan ailleurs)
  const neonPink = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.4, 1.9) });
  const neonCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.9, 1.8) });
  for (const [x0, z0, len, rot, mat] of [
    [cx, south + 0.52, w + 1.05, 0, neonPink], [cx, north - 0.52, w + 1.05, 0, neonCyan],
    [west - 0.52, cz, d + 1.05, Math.PI / 2, neonCyan], [east + 0.52, cz, d + 1.05, Math.PI / 2, neonCyan],
  ]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.09), mat);
    bar.position.set(x0, h + 0.5, z0);
    bar.rotation.y = rot;
    ctx.scene.add(bar);
  }
  // Baies : éteintes le jour, néon la nuit
  ctx.updatables.push(() => {
    const n = realCtx.env?.night ?? 0;
    for (const m of lit) m.emissiveIntensity = 0.15 + 1.1 * n;
  });

  // Sol intérieur
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(w - t * 2, d - t * 2),
    new THREE.MeshLambertMaterial({ color: 0x10131f })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0.03, cz);
  ictx.scene.add(floor);

  // Enseigne au-dessus de la porte
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 2.2),
    new THREE.MeshBasicMaterial({ map: makeTextTexture('LYON ARCADE', { color: '#ff3df0' }), transparent: true })
  );
  sign.position.set(cx, doorHeight + 2.6, south + 0.05);
  ctx.scene.add(sign);

  // PANNEAUX « BUGS » ET « IDÉES » de chaque côté de l'entrée (23/12/2026,
  // demande de Polo) : les propositions les mieux votées et leur auteur y sont
  // écrites ; E ouvre le panneau complet (écrire, voter — ui/idees.js).
  const panneaux = {};
  for (const [side, kind, title, accent] of [[-1, 'bug', '🐛 BUGS', '#ff6b5e'], [1, 'idee', '💡 IDÉES', '#ffe14d']]) {
    const px = cx + side * (doorWidth / 2 + 4.6);
    addBox(ctx, { x: px, y: 0.62, z: south + 0.09, w: 6.8, h: 3.8, d: 0.12, color: 0x8d96a2, collider: false });
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 544;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.4), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(px, 2.5, south + 0.17);
    ctx.scene.add(face);
    panneaux[kind] = { c, tex, accent, vide: kind === 'bug' ? 'Un bug ? Écris-le ici.' : 'Une idée pour le jeu ? Écris-la ici.' };
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(6.6, 1.1),
      new THREE.MeshBasicMaterial({ map: makeTextTexture(title, { color: accent }), transparent: true })
    );
    label.position.set(px, 4.9, south + 0.16);
    ctx.scene.add(label);
    ctx.interactables.push({
      x: px, z: south + 2, y: 1.9, r: 3.6,
      label: side < 0 ? 'E — 🐛 Signaler un bug, voter' : 'E — 💡 Proposer une idée, voter',
      action: () => onIdees?.(kind),
    });
  }
  // liste : propositions triées par votes (idees.js) ; les réalisées en bas, avec merci
  function peindrePanneaux(liste = []) {
    for (const [kind, P] of Object.entries(panneaux)) {
      const g = P.c.getContext('2d'), W = 1024, H = 544;
      g.fillStyle = '#18202c'; g.fillRect(0, 0, W, H);
      g.textBaseline = 'middle';
      const L = liste.filter((x) => x.kind === kind), ouverts = L.filter((x) => x.status !== 'fait' && x.status !== 'refuse').slice(0, 4);
      const fait = L.filter((x) => x.status === 'fait').sort((u, v) => v.status_at - u.status_at)[0];
      const coupe = (t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
      if (!ouverts.length) {
        g.fillStyle = P.accent; g.textAlign = 'center'; g.font = '700 44px system-ui, sans-serif';
        g.fillText(P.vide, W / 2, H / 2 - 30);
      }
      ouverts.forEach((x, i) => {
        const y = 20 + i * 104;
        g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(20, y, W - 40, 94);
        const n = x.pour - x.contre;
        g.fillStyle = P.accent; g.textAlign = 'center'; g.font = '800 42px system-ui, sans-serif'; g.fillText(`${n > 0 ? '+' : ''}${n}`, 84, y + 48);
        g.textAlign = 'left'; g.fillStyle = '#f2f6fb'; g.font = '600 34px system-ui, sans-serif'; g.fillText(coupe(x.text, W - 200), 150, y + 34);
        g.fillStyle = '#9fb0c6'; g.font = '500 25px system-ui, sans-serif'; g.fillText(`${x.auteur}${x.status === 'encours' ? ' · en chantier' : x.status === 'prevu' ? ' · retenue' : ''}`, 150, y + 72);
      });
      g.textAlign = 'left'; g.font = '600 28px system-ui, sans-serif';
      if (fait) { g.fillStyle = '#6fe08f'; g.fillText(coupe(`✔ ${fait.text}`, W - 420), 28, H - 56); g.textAlign = 'right'; g.fillText(coupe(`merci ${fait.auteur} !`, 340), W - 28, H - 56); }
      g.textAlign = 'center'; g.fillStyle = '#c9d6e6'; g.font = '500 24px system-ui, sans-serif'; g.fillText('Approche-toi pour écrire et voter', W / 2, H - 20);
      P.tex.needsUpdate = true;
    }
  }
  peindrePanneaux();

  // Ambiance intérieure : halos néon (sprites additifs — de vraies
  // PointLights éclairaient chaque pixel de la ville entière)
  for (const [lx, lz, color] of [
    [cx - 9, cz, 0x00ffd5],
    [cx + 9, cz, 0xff3df0],
    [cx, cz - 4, 0x4da6ff],
  ]) {
    const glow = makeGlowSprite(color, 10, 0.5);
    glow.position.set(lx, h - 2, lz);
    ictx.scene.add(glow);
  }
  // Bandes lumineuses au plafond
  for (const lz of [cz - 5, cz, cz + 5]) {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 4, 0.5),
      new THREE.MeshBasicMaterial({ color: 0x9ef7ff })
    );
    strip.rotation.x = Math.PI / 2;
    strip.position.set(cx, h - 0.6, lz);
    ictx.scene.add(strip);
  }

  // BORNES À JOUER SUR PLACE : mur du fond (du centre vers les côtés), mur est,
  // puis l'îlot central. Le mur OUEST est réservé aux DÉPARTS (departs.js).
  const slots = [];
  for (let i = 0; i < 9; i++) slots.push({ x: west + 5.4 + i * 2.85, z: north + 1.4, ry: 0 });
  slots.sort((p, q) => Math.abs(p.x) - Math.abs(q.x));
  for (let i = 0; i < 4; i++) slots.push({ x: east - 1.3, z: north + 4.5 + i * 2.7, ry: -Math.PI / 2 });
  for (let i = 0; i < 8; i++) {
    slots.push({ x: west + 7.6 + i * 2.85, z: cz + 0.8, ry: Math.PI });
    slots.push({ x: west + 7.6 + i * 2.85, z: cz + 2.6, ry: 0 });
  }
  for (let i = 0; i < 6; i++) slots.push({ x: west + 7.6 + i * 2.85, z: cz - 3.4, ry: Math.PI });

  const enseigne = (texte, color, w2, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, w2 / 8), new THREE.MeshBasicMaterial({ map: makeTextTexture(texte, { color, width: 1024 }), transparent: true }));
    m.position.set(x, y, z); m.rotation.y = ry;
    ictx.scene.add(m);
  };
  enseigne('À JOUER ICI', '#ff3df0', 9, cx, 3.6, north + t + 0.06, 0);
  if (!realCtx.ville) {
    enseigne('DÉPARTS', '#ffc94d', 9, west + t + 0.06, 4.1, cz - 0.3, Math.PI / 2);
    creerDeparts(realCtx).forEach((d, i) => buildTotem(ictx, { ...d, x: west + 1.15, z: north + 2.4 + i * 2.5 }));
    // sol des départs : bande ambre, pour les séparer d'un coup d'œil
    const bande = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 15.4), new THREE.MeshBasicMaterial({ color: 0x3a2a10 }));
    bande.rotation.x = -Math.PI / 2; bande.position.set(west + 2.35, 0.045, cz - 0.35);
    ictx.scene.add(bande);
  }

  // Borne « créateur » (IA) près de l'entrée
  buildMachine(ictx, {
    x: east - 1.5, z: south - 3.2, ry: -Math.PI / 2,
    title: 'CRÉER',
    accent: 0xffe14d,
    label: 'E — Créer une nouvelle borne (IA)',
    action: onOpenCreator,
    creator: true,
  });

  // Jetpack posé dans la salle, près de l'entrée : on s'équipe et on décolle
  // direct par la porte (plus besoin d'aller jusqu'à la Confluence)
  // (à droite de l'entrée : au milieu il cachait la salle)
  buildJetpackPad(ictx, cx + 6.2, south - 3.4);

  const placed = new Map(); // gameId -> true
  let nextSlot = 0;

  function syncMachines(games) {
    for (const game of games) {
      // Seuls les jeux jouables SUR PLACE ont une borne : courses, arène, pêche…
      // n'ont qu'un classement et se lancent depuis les Départs (elles
      // répondaient « Cette borne n'a pas de jeu jouable »)
      if (!estJouable(game) || placed.has(game.id)) continue;
      if (nextSlot >= slots.length) return;
      const slot = slots[nextSlot++];
      placed.set(game.id, true);
      buildMachine(ictx, {
        x: slot.x, z: slot.z, ry: slot.ry,
        title: game.title, jeu: game.id,
        accent: NEONS[(nextSlot - 1) % NEONS.length],
        label: `E — Jouer à ${game.title}` + (game.creator ? ` (par ${game.creator})` : ''),
        action: () => onPlayGame(game),
      });
    }
  }

  return { syncMachines, peindrePanneaux };
}

// BORNE DE DÉPART : un totem d'affichage, haut et plat, à grande affiche — rien à
// voir avec un meuble d'arcade à manettes. Tourné vers l'est (mur ouest).
function buildTotem(ctx, { titre, sous, emoji, couleur, label, ouvrir, x, z }) {
  const g0 = new THREE.Group(), clair = new THREE.MeshBasicMaterial({ color: couleur });
  const corps = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.9, 0.28), new THREE.MeshLambertMaterial({ color: 0xd9dee6, emissive: 0x2c3036 }));
  corps.position.y = 1.55; g0.add(corps);
  const pied = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.12, 0.75), new THREE.MeshLambertMaterial({ color: 0x4a525e, emissive: 0x14171b }));
  pied.position.y = 0.09; g0.add(pied);
  const c = document.createElement('canvas');
  c.width = 384; c.height = 672;
  const g = c.getContext('2d');
  const fond = g.createLinearGradient(0, 0, 0, 672);
  fond.addColorStop(0, couleur); fond.addColorStop(0.62, '#1a2330'); fond.addColorStop(1, '#0d131c');
  g.fillStyle = fond; g.fillRect(0, 0, 384, 672);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(192, 190, 124, 0, 7); g.fill();
  g.font = '150px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.fillStyle = '#10151d'; g.fillText(emoji, 192, 200);
  let px = 74; do { g.font = `900 ${px}px system-ui, sans-serif`; px -= 3; } while (g.measureText(titre).width > 350);
  g.fillStyle = '#fff'; g.fillText(titre, 192, 402);
  g.font = '600 29px system-ui, sans-serif'; g.fillStyle = '#d5dfec';
  sous.forEach((l, i) => g.fillText(l, 192, 462 + i * 38, 356));
  g.fillStyle = couleur; g.fillRect(42, 566, 300, 70);
  g.fillStyle = '#10151d'; g.font = '900 38px system-ui, sans-serif'; g.fillText('DÉPART ➜', 192, 603);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const affiche = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.625), new THREE.MeshBasicMaterial({ map: tex }));
  affiche.position.set(0, 1.56, 0.146); g0.add(affiche);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.9, 0.3), clair); b.position.set(s * 0.87, 1.55, 0); g0.add(b); }
  g0.position.set(x, 0, z); g0.rotation.y = Math.PI / 2;
  ctx.scene.add(g0);
  ctx.colliders.push({ minX: x - 0.4, maxX: x + 0.4, minY: 0, maxY: 3, minZ: z - 0.95, maxZ: z + 0.95 });
  ctx.interactables.push({ x: x + 0.5, z, y: 1.5, r: 2.4, label, action: ouvrir });
}

// Écran d'une borne : une image du jeu, pas seulement son nom
function ecranDeJeu(jeu, title, accent) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const g = c.getContext('2d'), col = '#' + new THREE.Color(accent).getHexString();
  g.fillStyle = '#05070f'; g.fillRect(0, 0, 256, 192);
  const carre = (x, y, k, s = 16) => { g.fillStyle = k; g.fillRect(x + 1, y + 1, s - 2, s - 2); };
  if (jeu === 'tetris') {
    ['#..##....##..#.', '##.###..####.##', '#####.#########', '####.##########'].forEach((l, j) => [...l].forEach((ch, i) => ch === '#' && carre(8 + i * 16, 124 + j * 16, ['#00d8f0', '#ff9000', '#c040f0', '#00e060', '#ff3050'][(i * 3 + j) % 5])));
    [[6, 1], [6, 2], [7, 2], [6, 3]].forEach(([i, j]) => carre(8 + i * 16, 16 + j * 16, '#c040f0'));
  } else if (jeu === 'pacman') {
    g.strokeStyle = '#2a50ff'; g.lineWidth = 5; g.strokeRect(12, 40, 232, 112);
    g.fillStyle = '#ffe000'; g.beginPath(); g.moveTo(74, 96); g.arc(74, 96, 32, 0.6, 5.68); g.fill();
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(122 + i * 22, 96, 4, 0, 7); g.fill(); }
    g.fillStyle = '#ff4060'; g.beginPath(); g.arc(214, 92, 20, Math.PI, 0); g.lineTo(234, 116); g.lineTo(194, 116); g.fill();
  } else if (jeu === 'snake') {
    [[3, 8], [4, 8], [5, 8], [6, 8], [6, 7], [6, 6], [6, 5], [7, 5], [8, 5], [9, 5], [10, 5]].forEach(([i, j], n) => carre(i * 16, j * 16, n === 10 ? '#aaffaa' : '#00e060'));
    g.fillStyle = '#ff3df0'; g.beginPath(); g.arc(216, 88, 8, 0, 7); g.fill();
  } else if (jeu === 'breakout') {
    for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { g.fillStyle = ['#ff2050', '#ff9020', '#ffe020', '#40e060'][j]; if ((i * 7 + j * 5) % 6) g.fillRect(10 + i * 34, 22 + j * 18, 30, 13); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(150, 128, 6, 0, 7); g.fill(); g.fillStyle = col; g.fillRect(100, 166, 64, 9);
  } else {
    g.fillStyle = col; g.textAlign = 'center'; g.font = 'bold 22px "Courier New", monospace';
    const mots = title.split(' '), lignes = ['']; for (const m of mots) { if (g.measureText(`${lignes.at(-1)} ${m}`).width > 236) lignes.push(m); else lignes[lignes.length - 1] = `${lignes.at(-1)} ${m}`.trim(); }
    lignes.slice(0, 4).forEach((l, i) => g.fillText(l, 128, 84 + i * 28, 240));
    g.fillStyle = '#fff'; g.font = 'bold 15px "Courier New", monospace'; g.fillText(jeu ? 'PRESS START' : 'TON JEU ICI', 128, 176);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildMachine(ctx, { x, z, ry, title, accent, label, action, creator = false, jeu = null }) {
  const group = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.9), creator ? PANEL_MAT : BODY_MAT);
  body.position.y = 0.95;
  group.add(body);

  // Côtés colorés
  const sideMat = new THREE.MeshLambertMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.25 });
  for (const sx of [-0.56, 0.56]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.9, 0.9), sideMat);
    side.position.set(sx, 0.95, 0);
    group.add(side);
  }

  // Écran (au-dessus du pupitre ; il était à moitié enfoncé dans le meuble)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.66), new THREE.MeshBasicMaterial({ map: ecranDeJeu(jeu, title, accent) }));
  screen.position.set(0, 1.5, 0.49);
  screen.rotation.x = -0.1;
  group.add(screen);

  // Fronton lumineux au nom du jeu
  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(1.14, 0.3, 0.92),
    new THREE.MeshLambertMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.55 })
  );
  marquee.position.y = 2.05;
  group.add(marquee);
  const nom = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), new THREE.MeshBasicMaterial({ map: makeTextTexture(title, { color: '#' + new THREE.Color(accent).getHexString() }) }));
  nom.position.set(0, 2.05, 0.465);
  group.add(nom);

  // Panneau de commandes
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.12, 0.42), PANEL_MAT);
  panel.position.set(0, 1.02, 0.55);
  panel.rotation.x = 0.25;
  group.add(panel);
  // manette à boule et boutons
  const boule = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff4a4a }));
  boule.position.set(-0.28, 1.17, 0.58); group.add(boule);
  const boutons = new THREE.MeshBasicMaterial({ color: accent });
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), boutons); b.position.set(0.1 + i * 0.12, 1.085, 0.56); b.rotation.x = 0.25; group.add(b); }

  group.position.set(x, 0, z);
  group.rotation.y = ry;
  ctx.scene.add(group);

  ctx.colliders.push({
    minX: x - 0.65, maxX: x + 0.65,
    minY: 0, maxY: 2.2,
    minZ: z - 0.65, maxZ: z + 0.65,
  });
  ctx.interactables.push({ x, z, r: 2.3, label, action });
}

// Façade de pavillon (un module de ~4,2 m × 9 m) : pierre de taille,
// soubassement, baie cintrée vitrée, clé de voûte, corniche. Carte émissive
// assortie : seule la baie s'allume (dégradé rose → cyan, comme des néons
// d'arcade vus à travers la vitre).
function makePavilionFacade() {
  const W = 128, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const e = document.createElement('canvas');
  e.width = W; e.height = H;
  const ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H);
  const yOf = (m) => H - (m / 9) * H; // mètres → pixels (0 en bas)
  g.fillStyle = '#cbbb98'; g.fillRect(0, 0, W, H);
  // Assises de pierre
  g.strokeStyle = 'rgba(90,75,55,0.35)'; g.lineWidth = 1;
  for (let m = 0.8; m < 8.3; m += 0.55) { g.beginPath(); g.moveTo(0, yOf(m)); g.lineTo(W, yOf(m)); g.stroke(); }
  // Soubassement plus sombre
  g.fillStyle = '#9d8f74'; g.fillRect(0, yOf(0.8), W, H - yOf(0.8));
  // Pilastres de chaque côté
  g.fillStyle = 'rgba(255,248,230,0.25)';
  g.fillRect(0, yOf(8.3), 10, yOf(0.8) - yOf(8.3));
  g.fillRect(W - 10, yOf(8.3), 10, yOf(0.8) - yOf(8.3));
  // Baie cintrée : encadrement, vitrage, petits bois
  const bx0 = 22, bx1 = W - 22, by0 = yOf(1.2), byT = yOf(5.6), r = (bx1 - bx0) / 2;
  const arch = (ctx2) => {
    ctx2.beginPath();
    ctx2.moveTo(bx0, by0); ctx2.lineTo(bx0, byT);
    ctx2.arc((bx0 + bx1) / 2, byT, r, Math.PI, 0);
    ctx2.lineTo(bx1, by0); ctx2.closePath();
  };
  g.fillStyle = '#e8dcc0'; g.save(); g.translate(0, 0); arch(g); g.lineWidth = 10; g.strokeStyle = '#e8dcc0'; g.stroke(); g.restore();
  const glass = g.createLinearGradient(0, byT - r, 0, by0);
  glass.addColorStop(0, '#2c3550'); glass.addColorStop(1, '#151a29');
  g.fillStyle = glass; arch(g); g.fill();
  g.strokeStyle = 'rgba(30,26,22,0.9)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo((bx0 + bx1) / 2, byT - r); g.lineTo((bx0 + bx1) / 2, by0);
  for (let m = 2.4; m < 5.6; m += 1.1) { g.moveTo(bx0, yOf(m)); g.lineTo(bx1, yOf(m)); }
  g.stroke();
  // Clé de voûte + corniche
  g.fillStyle = '#efe4c8'; g.fillRect((bx0 + bx1) / 2 - 6, byT - r - 10, 12, 14);
  g.fillStyle = '#e2d6b8'; g.fillRect(0, 0, W, yOf(8.3));
  g.fillStyle = 'rgba(80,65,45,0.4)'; g.fillRect(0, yOf(8.3), W, 3);
  // Émissif : la baie seule, néon rose en haut → cyan en bas
  const neon = ge.createLinearGradient(0, byT - r, 0, by0);
  neon.addColorStop(0, '#d0359c'); neon.addColorStop(1, '#1fa3b8');
  ge.fillStyle = neon; arch(ge); ge.fill();
  ge.strokeStyle = '#000'; ge.lineWidth = 3;
  ge.beginPath(); ge.moveTo((bx0 + bx1) / 2, byT - r); ge.lineTo((bx0 + bx1) / 2, by0);
  for (let m = 2.4; m < 5.6; m += 1.1) { ge.moveTo(bx0, yOf(m)); ge.lineTo(bx1, yOf(m)); }
  ge.stroke();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissive = new THREE.CanvasTexture(e);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}
