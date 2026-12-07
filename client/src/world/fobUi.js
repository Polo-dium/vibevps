import * as THREE from 'three';
import { state } from '../state.js';
import { ARENA, FOB, fobXZ, arenaBoxes, ZDOORS } from '../../../shared/arena-layout.js';
import { RACK_IDS, RACK_ROWS } from './arenaFob.js';
import { WEAPONS } from '../player/weapon.js';

// POSTES AVANCÉS — côté jeu : interactions (console de match, classe et
// armurier, mur d'armes, Kar98k doré de la tour, mortier), échelles des
// tours (controls.setLadders) et CARTE DE TIR du mortier (le serveur
// arbitre : message `mortar`, obus annoncés par `boom` `k: 'm'`).
// Le décor est bâti par world/arenaFob.js avec l'arène.

const OX = ARENA.OFFSET;
const NO_GOLD = new Set(['sniper', 'couteau', 'course', 'gunfight']);
const NO_MORTAR = new Set(['sniper', 'couteau', 'course', 'gunfight']);

export function createFobUi(ctx, { net, ui, controls, match, remotes, audio, getMyId }) {
  const W = (team, x, z) => { const [lx, lz] = fobXZ(team, x, z); return [OX + lx, lz]; };
  const snap = () => match.snap;
  const myTeam = () => snap()?.b?.find((r) => r[0] === getMyId())?.[2] ?? -1;
  const mode = () => snap()?.mode ?? null;
  // un camp « à moi » ? (en mêlée et contre les zombies, les deux postes servent à tous)
  const mine = (team) => !snap()?.teams || mode() === 'zombie' || myTeam() === team;

  // --- Échelles des deux tours ---------------------------------------------------
  const ladders = [0, 1].map((team) => {
    const L = FOB.ladder, T = FOB.tower;
    const [cx, cz] = W(team, L.x, L.z);
    const sx = team ? -1 : 1; // l'est est tourné d'un demi-tour
    // volume : 90 cm de large, devant la face de la tour (côté place)
    const xa = cx - sx * 0.45, xb = cx + sx * 0.45;
    return {
      x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: cz - L.w / 2, z1: cz + L.w / 2,
      y0: 0, y1: T.h, nx: -sx, nz: 0, // on regarde vers la tour pour grimper
    };
  });
  ctx.staticLadders = ladders; // (zbuild.js y ajoute celles des échafaudages)
  controls.setLadders(ladders);

  // --- Interactions ------------------------------------------------------------------
  for (const team of [0, 1]) {
    // (table et établi s'effacent quand on vise une arme du mur derrière eux)
    const [tx, tz] = W(team, FOB.table.x + 0.9, FOB.table.z);
    ctx.interactables.push({
      x: tx, z: tz, r: 1.9, y1: 1.5, when: () => Boolean(ctx.inHiFi) && !rackAim(team),
      label: '🎮 E — Console de match (mode, bots, difficulté)',
      action: () => match.openConsole(),
    });
    const [bx, bz] = W(team, FOB.bench.x + 0.9, FOB.bench.z);
    ctx.interactables.push({
      x: bx, z: bz, r: 1.9, y1: 1.5, when: () => Boolean(ctx.inHiFi) && !rackAim(team),
      label: '🎖 E — Classe et armurier (accessoires, camos)',
      action: () => match.openClass('smith'),
    });
    // MUR D'ARMES : on vise une arme → sa progression vers l'or, et E la
    // récupère EN OR une fois le compte atteint (sinon : menu de classe)
    // (un point d'interaction par colonne : le mur fait 10,8 m de large)
    const R = FOB.rack;
    const wall = {
      get label() {
        const id = rackAim(team);
        if (!id) return '🔫 E — Mur d’armes : composer ta classe (vise une arme pour son or)';
        const nom = WEAPONS[id]?.nom ?? id, g = match.goldInfo?.(id);
        if (!g) return `🔫 ${nom} — E : composer ta classe`;
        if (g.claimed) return `🏆 ${nom} en or — E : composer ta classe`;
        if (g.n >= g.need) return `🏆 E — Récupérer ton ${nom} EN OR`;
        return `🔫 ${nom} — encore ${g.need - g.n} élim. pour l’or · E : classe`;
      },
      action: () => {
        const id = rackAim(team);
        if (id && match.claimGold?.(id)) {
          audio.reward?.();
          ui.toast(`🏆 ${WEAPONS[id]?.nom ?? id} en or ! Camouflage « Gone d’or » monté.`);
          return;
        }
        match.openClass();
      },
    };
    for (let col = 0; col < 7; col++) {
      const [rx, rz] = W(team, R.x + 1.4, R.z1 - (col + 0.5) * ((R.z1 - R.z0) / 7));
      ctx.interactables.push({
        x: rx, z: rz, r: 2.4, y1: 1.5, when: () => Boolean(ctx.inHiFi),
        get label() { return wall.label; },
        action: () => wall.action(),
      });
    }
    // Kar98k doré, en haut de la tour : une vie avec lui
    const [kx, kz] = W(team, FOB.tower.x - 0.4, FOB.tower.z);
    ctx.interactables.push({
      x: kx, z: kz, r: 1.5, y0: FOB.tower.h - 0.4, when: () => Boolean(ctx.inHiFi),
      get label() {
        if (NO_GOLD.has(mode())) return '✨ Kar98k doré — pas dans ce mode';
        return match.special === 'goldkar' ? '✨ Tu as déjà le Kar98k doré' : '✨ E — Prendre le Kar98k doré (lunette, jusqu’à ta mort)';
      },
      action: () => {
        if (NO_GOLD.has(mode()) || match.special === 'goldkar') return;
        match.giveSpecial('goldkar');
        audio.reward?.();
        ui.toast('✨ Kar98k doré en main — la place est à toi depuis la tour.');
      },
    });
    // Mortier
    const [mx, mz] = W(team, FOB.mortar.x, FOB.mortar.z);
    ctx.interactables.push({
      x: mx, z: mz, r: 2.6, y1: 1.5, when: () => Boolean(ctx.inHiFi),
      get label() {
        if (NO_MORTAR.has(mode())) return '💥 Mortier — pas dans ce mode';
        if (!mine(team)) return '💥 Mortier de l’équipe adverse';
        const wait = snap()?.mo?.[team] ?? 0;
        return wait > 0 ? `💥 Mortier — rechargement ${wait} s` : '💥 E — Mortier : choisir la cible sur la carte';
      },
      action: () => {
        if (NO_MORTAR.has(mode()) || !mine(team)) return;
        openMortar(team);
      },
    });
  }
  // Quelle arme du mur est sous le réticule ? (rayon de la caméra → plan du
  // panneau ; les deux camps sont l'un l'image de l'autre par demi-tour)
  const _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function rackAim(team) {
    const cam = ctx.camera;
    if (!cam) return null;
    cam.getWorldPosition(_o);
    cam.getWorldDirection(_d);
    const R = FOB.rack;
    const [wx] = W(team, R.x, 0);
    if (Math.abs(_d.x) < 1e-3) return null;
    const t = (wx - _o.x) / _d.x;
    if (t <= 0 || t > 7) return null;
    const y = _o.y + _d.y * t, lz = (team ? -1 : 1) * (_o.z + _d.z * t);
    if (lz < R.z0 || lz > R.z1 || y < 0.2 || y > 2.5) return null;
    const col = Math.min(6, Math.floor((R.z1 - lz) / ((R.z1 - R.z0) / 7))); // (rangées de z1 vers z0 : arenaFob.js)
    const row = y > RACK_ROWS[1] + 0.38 ? 0 : 1; // (les étiquettes du haut sont sous leurs armes)
    return RACK_IDS[row * 7 + col] ?? null;
  }

  // --- ALERTE INTRUS : un ennemi dans un poste avancé → ses néons virent au
  // rouge (arenaFob.js setAlarm) ; si c'est le mien, un avertissement -----------------
  const fobBox = [0, 1].map((team) => {
    const [ax, az] = W(team, FOB.x0, FOB.z0), [bx, bz] = W(team, FOB.x1, FOB.z1);
    return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
  });
  const alarmOn = [false, false];
  let alarmToastAt = 0;
  setInterval(() => {
    const sn = snap();
    const zomb = sn?.mode === 'zombie';
    for (const team of [0, 1]) {
      let on = false;
      if (ctx.inHiFi && sn && (sn.teams || zomb)) {
        const B = fobBox[team], me = getMyId();
        for (const r of sn.b ?? []) {
          if (zomb ? r[2] !== 1 : r[2] === team) continue; // (zombies : équipe 1, seuls intrus)
          const p = r[0] === me ? controls.position : remotes.getPos(r[0]);
          if (p && p.y > -20 && p.x > B.x0 && p.x < B.x1 && p.z > B.z0 && p.z < B.z1) { on = true; break; }
        }
      }
      if (on && !alarmOn[team] && (zomb || team === myTeam()) && performance.now() - alarmToastAt > 10000) {
        alarmToastAt = performance.now();
        ui.toast(zomb ? '🧟 Des zombies dans le poste avancé !' : '🚨 Intrus dans ton poste avancé !');
      }
      alarmOn[team] = on;
      ctx.arenaFob?.setAlarm(team, on);
    }
  }, 250);

  // --- Carte de tir du mortier ----------------------------------------------------------
  const el = document.createElement('div');
  el.className = 'overlay hidden';
  el.id = 'mortar-map';
  el.innerHTML = `<div class="panel mortar-panel">
      <h2>💥 Mortier du poste avancé</h2>
      <p class="sub">Touche la carte pour viser, puis FEU. Trois obus, 2,5 s de vol.</p>
      <canvas width="780" height="530"></canvas>
      <div class="mortar-actions">
        <button type="button" id="mortar-fire" disabled>FEU !</button>
        <button type="button" class="ghost" id="mortar-close">Fermer</button>
      </div>
    </div>`;
  document.body.appendChild(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d');
  const fireBtn = el.querySelector('#mortar-fire');
  const S = 5; // pixels par mètre
  const MW = ARENA.W, MD = ARENA.D;
  const toPx = (x, z) => [(x + MW / 2) * S, (z + MD / 2) * S];
  const boxes = arenaBoxes().filter((b) => b.y1 > 1.2 && b.y0 < 3);
  let openTeam = -1, target = null, drawTimer = 0;
  function draw() {
    if (openTeam < 0) return;
    const sn = snap();
    g.fillStyle = '#10161a'; g.fillRect(0, 0, cv.width, cv.height);
    // dalle et quadrillage de tir (10 m)
    g.fillStyle = '#1b252b';
    g.fillRect(...toPx(-ARENA.PAD_W / 2, -ARENA.PAD_D / 2), ARENA.PAD_W * S, ARENA.PAD_D * S);
    g.strokeStyle = 'rgba(120,200,180,0.12)'; g.lineWidth = 1;
    for (let x = -70; x <= 70; x += 10) { const [px] = toPx(x, 0); g.beginPath(); g.moveTo(px, 0); g.lineTo(px, cv.height); g.stroke(); }
    for (let z = -50; z <= 50; z += 10) { const [, pz] = toPx(0, z); g.beginPath(); g.moveTo(0, pz); g.lineTo(cv.width, pz); g.stroke(); }
    g.fillStyle = '#5a646b';
    for (const b of boxes) { const [ax, az] = toPx(b.x0, b.z0); g.fillRect(ax, az, (b.x1 - b.x0) * S, (b.z1 - b.z0) * S); }
    // le mortier et sa portée minimale (12 m)
    const [mlx, mlz] = fobXZ(openTeam, FOB.mortar.x, FOB.mortar.z);
    const [mpx, mpz] = toPx(mlx, mlz);
    g.strokeStyle = 'rgba(255,90,77,0.5)'; g.setLineDash([6, 6]);
    g.beginPath(); g.arc(mpx, mpz, 12 * S, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e2c25a'; g.beginPath(); g.arc(mpx, mpz, 7, 0, Math.PI * 2); g.fill();
    // portes des zombies
    if (sn?.mode === 'zombie') {
      ZDOORS.forEach(([x, z], i) => {
        const [px, pz] = toPx(Math.max(-MW / 2 + 1, Math.min(MW / 2 - 1, x)), Math.max(-MD / 2 + 1, Math.min(MD / 2 - 1, z)));
        g.fillStyle = (sn.zd?.[i] ?? 6) > 0 ? '#c9a46a' : '#ff5a4d';
        g.fillRect(px - 6, pz - 6, 12, 12);
      });
    }
    // combattants : alliés toujours ; adversaires s'ils sont repérés (radar)
    const me = getMyId();
    for (const r of sn?.b ?? []) {
      const p = r[0] === me ? controls.position : remotes.getPos(r[0]);
      if (!p || p.y < -20) continue;
      const ally = r[0] === me || (sn.teams && r[2] === myTeam() && sn.mode !== 'zombie') || (sn.mode === 'zombie' && !r[5]);
      if (!ally && !match.isRevealed(r[0])) continue;
      const [px, pz] = toPx(p.x - OX, p.z);
      g.fillStyle = r[0] === me ? '#ffffff' : ally ? '#5b9bff' : sn.mode === 'zombie' ? '#8fe36a' : '#ff5a4d';
      g.beginPath(); g.arc(px, pz, r[0] === me ? 6 : 5, 0, Math.PI * 2); g.fill();
    }
    if (target) {
      const [px, pz] = toPx(target[0], target[1]);
      g.strokeStyle = '#ff4a3d'; g.lineWidth = 3;
      g.beginPath(); g.arc(px, pz, 4 * S, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(px - 14, pz); g.lineTo(px + 14, pz); g.moveTo(px, pz - 14); g.lineTo(px, pz + 14); g.stroke();
    }
    const wait = sn?.mo?.[openTeam] ?? 0;
    fireBtn.disabled = !target || wait > 0;
    fireBtn.textContent = wait > 0 ? `Rechargement… ${wait} s` : 'FEU !';
  }
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * cv.width / S - MW / 2;
    const z = ((e.clientY - r.top) / r.height) * cv.height / S - MD / 2;
    const [mlx, mlz] = fobXZ(openTeam, FOB.mortar.x, FOB.mortar.z);
    if (Math.hypot(x - mlx, z - mlz) < 12) { ui.toast('💥 Trop près du mortier !'); return; }
    target = [x, z];
    draw();
  });
  fireBtn.onclick = () => {
    if (!target || openTeam < 0) return;
    net.send({ t: 'mortar', i: openTeam, p: target.map((v) => Math.round(v * 10) / 10) });
    closeMortar();
  };
  function openMortar(team) {
    openTeam = team;
    el.classList.remove('hidden');
    state.overlayOpen = true;
    document.exitPointerLock?.();
    draw();
    clearInterval(drawTimer);
    drawTimer = setInterval(draw, 250);
  }
  function closeMortar() {
    if (el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    state.overlayOpen = false;
    openTeam = -1;
    clearInterval(drawTimer);
  }
  el.querySelector('#mortar-close').onclick = closeMortar;
  el.addEventListener('click', (e) => { if (e.target === el) closeMortar(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape') closeMortar(); });

  // Départ des obus : coup sourd au mortier, recul du tube, fumée
  net.on('aevt', (msg) => {
    if (msg.k !== 'mortar' || !ctx.inHiFi) return;
    ctx.arenaFob?.fire(msg.i);
    const [mx, mz] = W(msg.i, FOB.mortar.x, FOB.mortar.z);
    const d = Math.hypot(controls.position.x - mx, controls.position.z - mz);
    audio.mortarThump?.(Math.max(0.15, 1 - d / 120));
    if (msg.id === getMyId()) ui.toast('💥 Obus en l’air — 3 impacts dans 2,5 s');
  });

  return { closeMortar };
}
