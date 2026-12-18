// GLISSE ET VOL EN MONTAGNE (18/12/2026, demande de Polo : « ski, snowboard,
// parapente ») — monde de montagne seulement (world/montagne.js).
//   - PISTES : jalons colorés (vert / bleu / rouge / noir, freeride orange)
//     le long des pistes OSM de descente ; leur trace est peinte dans la
//     carte d'occupation (montagne.js : damée, blanche même en forêt).
//   - SKI / SNOWBOARD (touche K : skis → snowboard → à pied) : sa propre
//     physique sur le relief (`ctx.rideFollow`) — la pente accélère
//     (g × gradient), les carres rongent la vitesse latérale (on tourne en
//     carvant), reculer = chasse-neige, avancer à l'arrêt = pousser sur les
//     bâtons ; on DÉCOLLE sur une bosse (le sol tombe plus vite qu'une
//     chute libre), on se reçoit plus bas. Skis / planche visibles sous soi.
//   - PARAPENTE (touche Y, en haut d'une pente face à la vallée) : vole à
//     ~10 m/s, taux de chute 1,15 m/s ; avancer = accélérateur (plus vite,
//     plus de chute), reculer = freins ; ascendances de pente (vent d'ouest)
//     et THERMIQUES (cases de 500 m tirées par hachage, le jour, mêmes chez
//     tous) ; on se pose dès qu'on touche le sol. Voile en caissons au-dessus
//     de soi, suspentes ; les autres voient une voile (EQ_PARACHUTE).
//   - HUD : vitesse, altitude, piste ou variomètre.
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EQ_PARACHUTE } from '../player/enginCodes.js';
import { closestOn, touchesXZ } from '../player/colShape.js';

const COULEURS = { novice: 0x2fa84f, easy: 0x2a6fd6, intermediate: 0xd62a2a, advanced: 0x161616, expert: 0x161616, freeride: 0xf08a1c };
const NOMS = { novice: 'verte', easy: 'bleue', intermediate: 'rouge', advanced: 'noire', expert: 'noire', freeride: 'freeride' };
// Chalets, gares, trains : on ne les traverse plus à ski (18/12/2026, Polo).
// Disque de 0,45 m contre la vraie forme (seg / obb / boîte) des obstacles qui
// couvrent la hauteur du skieur ; on glisse le long du mur, l'élan qui rentre
// dedans est perdu (un peu rendu en rebond), un gros choc fait du bruit.
const SKI_R = 0.45;
function skiCollide(ctx, M, nx, nz) {
  const near = ctx.colliders?.nearby?.(nx, nz, 3);
  if (!near?.length) return [nx, nz];
  let x = nx, z = nz;
  for (let pass = 0; pass < 2; pass++) {
    let hit = false;
    for (const b of near) {
      if (b.maxY < M.y + 0.3 || b.minY > M.y + 1.6 || b.poly) continue;
      if (!touchesXZ(b, x, z, SKI_R)) continue;
      let [px, pz, extra] = closestOn(b, x, z);
      let ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
      if (d < 1e-4) { // centre dans une boîte droite : on ressort par le côté le plus proche
        const c = [[x - b.minX, -1, 0], [b.maxX - x, 1, 0], [z - b.minZ, 0, -1], [b.maxZ - z, 0, 1]].reduce((a, q) => (q[0] < a[0] ? q : a));
        px = x + c[1] * c[0]; pz = z + c[2] * c[0]; ex = c[1]; ez = c[2]; d = 1; extra = 0;
      }
      const ux = ex / d, uz = ez / d, lim = SKI_R + extra + 0.01;
      x = px + ux * lim; z = pz + uz * lim;
      const vn = M.vx * ux + M.vz * uz;
      if (vn < 0) {
        M.vx -= ux * vn * 1.25; M.vz -= uz * vn * 1.25;
        if (-vn > 6) { audio.crash?.(); M.vx *= 0.6; M.vz *= 0.6; }
      }
      hit = true;
    }
    if (!hit) break;
  }
  return [x, z];
}
const hash = (x, z) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function buildGlisse(ctx, data, H) {
  const scene = ctx.scene;
  // ---------- jalons des pistes
  const pistes = (data.pistes ?? []).filter((p) => p.k === 'downhill' && p.p.length >= 4);
  const spots = [];
  const grid = new Map(); // case de 100 m → pistes (nom, difficulté), pour le HUD
  for (const pi of pistes) {
    const col = new THREE.Color(COULEURS[pi.d] ?? 0x2a6fd6);
    let acc = 0, side = 1;
    for (let i = 0; i + 3 < pi.p.length; i += 2) {
      const ax = pi.p[i], az = pi.p[i + 1], bx = pi.p[i + 2], bz = pi.p[i + 3], L = Math.hypot(bx - ax, bz - az);
      if (L < 0.1) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = (50 - acc) % 50; s < L; s += 50) {
        const x = ax + ((bx - ax) * s) / L + nx * 13 * side, z = az + ((bz - az) * s) / L + nz * 13 * side;
        spots.push([x, z, col]);
        side = -side;
      }
      acc = (acc + L) % 50;
      for (let s = 0; s <= L; s += 40) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
        const k = Math.floor(x / 100) + Math.floor(z / 100) * 1000;
        if (!grid.has(k)) grid.set(k, []);
        const g = grid.get(k);
        if (!g.includes(pi)) g.push(pi);
      }
    }
  }
  if (spots.length) {
    const geo = new THREE.CylinderGeometry(0.035, 0.035, 1.9, 5).translate(0, 0.95, 0);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    spots.forEach(([x, z, c], i) => {
      m4.compose(v.set(x, H(x, z) - 0.2, z), q, s);
      im.setMatrixAt(i, m4);
      im.setColorAt(i, c);
    });
    im.name = 'jalons';
    im.frustumCulled = false;
    scene.add(im);
    import('../render/instlod.js').then(({ lodInstances }) => lodInstances(im, { maxD: 500 })).catch(() => {});
  }
  const pisteAt = (x, z) => {
    const g = grid.get(Math.floor(x / 100) + Math.floor(z / 100) * 1000);
    if (!g) return null;
    let best = null, bd = 30;
    for (const pi of g) for (let i = 0; i + 3 < pi.p.length; i += 2) {
      const ax = pi.p[i], az = pi.p[i + 1], bx = pi.p[i + 2], bz = pi.p[i + 3];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < bd) { bd = d; best = pi; }
    }
    return best;
  };

  // ---------- HUD
  const hud = document.createElement('div');
  hud.id = 'glisse-hud';
  hud.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);padding:6px 14px;border-radius:14px;background:rgba(10,18,30,.62);color:#fff;font:600 15px system-ui,sans-serif;pointer-events:none;z-index:30;display:none;white-space:nowrap;text-shadow:0 1px 2px #000';
  document.body.appendChild(hud);

  // ---------- skis / planche sous les pieds
  const skiMat = new THREE.MeshLambertMaterial({ color: 0xe8432a });
  const boardMat = new THREE.MeshLambertMaterial({ color: 0x2d7cf0 });
  const feet = new THREE.Group();
  const skis = new THREE.Group();
  for (const x of [-0.13, 0.13]) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 1.75), skiMat);
    sk.position.set(x, 0.02, 0);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.025, 0.2), skiMat);
    tip.position.set(x, 0.06, -0.94); tip.rotation.x = 0.45;
    skis.add(sk, tip);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 1.5), boardMat);
  board.position.y = 0.02;
  feet.add(skis, board);
  feet.visible = false;
  scene.add(feet);

  // ---------- voile de parapente : caissons en arc + suspentes
  const wing = new THREE.Group();
  {
    const N = 11, span = 10, R = 6.2;
    const cols = [0xf2c230, 0xe8432a, 0xffffff, 0x2a6fd6];
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N - 0.5) * (span / R);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(span / N + 0.02, 0.32, 2.5), new THREE.MeshLambertMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
      cell.position.set(Math.sin(a) * R, 7.2 - (1 - Math.cos(a)) * R, -0.3);
      cell.rotation.z = -a;
      wing.add(cell);
    }
    const pts = [];
    for (let i = 0; i <= N; i += 2) {
      const a = (i / N - 0.5) * (span / R);
      for (const z of [-1.2, 0.6]) pts.push(Math.sin(a) * R, 7.05 - (1 - Math.cos(a)) * R, z, Math.sign(Math.sin(a)) * 0.25, 1.25, 0);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    wing.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x333333 })));
  }
  wing.visible = false;
  scene.add(wing);

  // ---------- état
  const M = { mode: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, air: false, bank: 0, spd: 10, hudT: 0, piste: null };
  const grad = (x, z) => [(H(x + 1.5, z) - H(x - 1.5, z)) / 3, (H(x, z + 1.5) - H(x, z - 1.5)) / 3];
  const follow = () => (M.mode ? { x: M.x, y: M.y, z: M.z, eye: M.mode === 'vol' ? 1.55 : M.mode === 'board' ? 1.45 : 1.5, yaw: M.yaw } : null);

  function start(mode) {
    const p = ctx.playerPos?.() ?? ctx.camera.position;
    M.mode = mode; M.x = p.x; M.z = p.z; M.y = H(p.x, p.z); M.vx = 0; M.vz = 0; M.vy = 0; M.air = false;
    M.yaw = ctx.lookYaw?.() ?? 0;
    ctx.rangerArme?.();
    ctx.rideFollow?.(follow);
    hud.style.display = 'block';
  }
  function stop(msg) {
    const was = M.mode;
    M.mode = null;
    feet.visible = false; wing.visible = false;
    ctx.rideFollow?.(null);
    ctx.rideTick?.(M.x, H(M.x, M.z) + 0.2, M.z);
    state.engin = null;
    hud.style.display = 'none';
    audio.skid?.(0);
    if (msg) ctx.notify?.(msg);
    return was;
  }
  function cycleSki() {
    if (M.mode === 'vol') return;
    if (ctx.isDriving?.() || ctx.remontees?.ride?.l) return;
    if (!M.mode) { start('ski'); feet.visible = true; skis.visible = true; board.visible = false; ctx.notify?.('🎿 Skis chaussés ! Q/D pour carver, S chasse-neige, Z pousser. K : snowboard.', 6000); return; }
    if (M.mode === 'ski') { M.mode = 'board'; skis.visible = false; board.visible = true; ctx.notify?.('🏂 Snowboard ! K : retirer.'); return; }
    stop('🥾 À pied.');
  }
  function decoller() {
    if (M.mode === 'vol') return stop('🪂 Voile repliée.');
    if (ctx.isDriving?.() || ctx.remontees?.ride?.l) return;
    const p = ctx.playerPos?.() ?? ctx.camera.position;
    const yaw = ctx.lookYaw?.() ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const h0 = H(p.x, p.z), h1 = H(p.x + fx * 40, p.z + fz * 40);
    if (!M.mode && h0 - h1 < 6) {
      ctx.notify?.('🪂 Il faut une pente qui descend devant toi : place-toi face à la vallée, en haut d\'une remontée.', 5000);
      return;
    }
    const wasSki = M.mode;
    if (wasSki) { feet.visible = false; }
    if (!M.mode) start('vol');
    M.mode = 'vol'; M.yaw = yaw; M.spd = 10; M.air = true; M.vy = 0;
    M.y = Math.max(M.y, H(M.x, M.z)) + 1.5;
    wing.visible = true;
    state.engin = { eq: EQ_PARACHUTE, vry: yaw };
    ctx.notify?.('🪂 Décollage ! Q/D virer, Z accélérateur, S freins. Cherche les thermiques. Y : se poser.', 7000);
  }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.matches?.('input,textarea,[contenteditable]') || state.overlayOpen) return;
    if (e.code === 'KeyK') cycleSki();
    else if (e.code === 'KeyY') decoller();
  });
  // remontée mécanique prise skis aux pieds : la glisse attend, puis reprend
  // là où l'on descend (remontees.js appelle `reprendre` à l'arrivée)
  function reprendre() {
    if (M.mode !== 'ski' && M.mode !== 'board') return;
    const p = ctx.playerPos?.() ?? ctx.camera.position;
    M.x = p.x; M.z = p.z; M.y = H(p.x, p.z); M.vx = M.vz = M.vy = 0; M.air = false;
    M.yaw = ctx.lookYaw?.() ?? M.yaw;
    ctx.rideFollow?.(follow);
    feet.visible = true;
    hud.style.display = 'block';
  }
  ctx.glisse = { cycleSki, decoller, reprendre, etat: M, pisteAt };

  // ---------- physique
  const G = 9.81;
  ctx.updatables.push((dt) => {
    if (!M.mode) return;
    if (ctx.remontees?.ride?.l) { feet.visible = false; hud.style.display = 'none'; return; } // en cabine / sur le siège
    dt = Math.min(dt, 0.05);
    const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 };
    const yaw0 = M.yaw;
    if (M.mode === 'vol') {
      // parapente : cap, vitesse et chute selon les commandes
      const turn = ax.strafe ?? 0;
      M.bank += (turn * 0.5 - M.bank) * Math.min(1, dt * 2.5);
      M.yaw -= M.bank * 1.25 * dt;
      const target = ax.fwd > 0.3 ? 13 : ax.fwd < -0.3 ? 7.2 : 10;
      M.spd += (target - M.spd) * Math.min(1, dt * 1.2);
      let sink = ax.fwd > 0.3 ? 1.7 : ax.fwd < -0.3 ? 0.95 : 1.15;
      sink += Math.abs(M.bank) * 1.6; // le virage serré fait plonger
      // ascendances : pente face au vent d'ouest (+x) près du relief, thermiques le jour
      const [gx] = grad(M.x, M.z), above = M.y - H(M.x, M.z);
      let lift = Math.max(0, -gx) * 3.2 * Math.max(0, 1 - above / 350);
      const cx = Math.floor(M.x / 500), cz = Math.floor(M.z / 500);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (hash(cx + i, cz + j) < 0.72) continue;
        const tx = (cx + i + 0.25 + 0.5 * hash(cx + i + 77, cz + j)) * 500, tz = (cz + j + 0.25 + 0.5 * hash(cx + i, cz + j + 91)) * 500;
        const d2 = (M.x - tx) ** 2 + (M.z - tz) ** 2;
        lift += 3.0 * Math.exp(-d2 / (2 * 110 * 110)) * (1 - (ctx.env?.night ?? 0)) * Math.max(0, 1 - above / 1800);
      }
      M.vy = lift - sink;
      const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw);
      M.x += fx * M.spd * dt + 1.2 * dt; // petit vent d'ouest
      M.z += fz * M.spd * dt;
      M.y += M.vy * dt;
      const g = H(M.x, M.z);
      if (M.y <= g + 0.2) {
        M.y = g;
        stop(`🪂 Posé ! ${Math.round(g)} m.`);
        return;
      }
      wing.visible = true;
      wing.position.set(M.x, M.y, M.z);
      wing.rotation.set(0, M.yaw, 0);
      wing.rotateZ(M.bank * 0.6);
      if (state.engin) state.engin.vry = M.yaw;
      M.hudT -= dt;
      if (M.hudT <= 0) {
        M.hudT = 0.2;
        hud.textContent = `🪂 ${Math.round(M.spd * 3.6)} km/h · ${M.vy >= 0 ? '↑ +' : '↓ '}${M.vy.toFixed(1).replace('.', ',')} m/s · ${Math.round(M.y)} m · sol −${Math.round(M.y - g)} m`;
      }
    } else {
      // ski / snowboard
      const board = M.mode === 'board';
      const turn = ax.strafe ?? 0, sp = Math.hypot(M.vx, M.vz);
      M.yaw -= turn * (board ? 1.7 : 1.9) * dt * (sp < 3 ? 1.3 : 1);
      const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw), rx = Math.cos(M.yaw), rz = -Math.sin(M.yaw);
      if (!M.air) {
        const [gx, gz] = grad(M.x, M.z), k = 1 / (1 + gx * gx + gz * gz);
        M.vx += -G * gx * k * dt; M.vz += -G * gz * k * dt;
        let vf = M.vx * fx + M.vz * fz, vl = M.vx * rx + M.vz * rz;
        const lostL = Math.abs(vl);
        vl *= Math.exp(-(board ? 3.6 : 5.2) * dt); // les carres mordent
        if (ax.fwd < -0.3) vf *= Math.exp(-1.6 * dt); // chasse-neige / dérapage
        if (ax.fwd > 0.3 && Math.abs(vf) < 6) vf += 2.6 * dt; // pousser sur les bâtons
        const v = Math.hypot(vf, vl), fr = (0.35 + 0.0026 * v * v) * dt;
        const kf = v > fr ? (v - fr) / v : 0;
        vf *= kf; vl *= kf;
        M.vx = fx * vf + rx * vl; M.vz = fz * vf + rz * vl;
        const vv = Math.hypot(M.vx, M.vz);
        if (vv > 36) { M.vx *= 36 / vv; M.vz *= 36 / vv; }
        audio.skid?.(Math.min(1, lostL / 6 + (ax.fwd < -0.3 ? Math.min(1, vv / 12) * 0.6 : 0)) * 0.7);
      } else {
        audio.skid?.(0);
      }
      const [nx, nz] = skiCollide(ctx, M, M.x + M.vx * dt, M.z + M.vz * dt), gN = H(nx, nz);
      if (!M.air) {
        // décolle si le sol s'en va plus vite qu'une chute libre
        const yBall = M.y + M.vy * dt - 0.5 * G * dt * dt;
        if (gN < yBall - 0.35 && Math.hypot(M.vx, M.vz) > 8) { M.air = true; M.y = yBall; }
        else { M.vy = (gN - M.y) / dt; M.y = gN; }
      } else {
        M.vy -= G * dt;
        M.y += M.vy * dt;
        if (M.y <= gN) { M.y = gN; M.air = false; M.vy = 0; }
      }
      M.x = nx; M.z = nz;
      // jamais hors du monde
      const B = (ctx.worldBound ?? 11500) - 60;
      M.x = Math.max(-B, Math.min(B, M.x)); M.z = Math.max(-B, Math.min(B, M.z));
      feet.position.set(M.x, M.y, M.z);
      feet.rotation.set(0, M.yaw, 0);
      const g = M.hudT;
      M.hudT -= dt;
      if (g <= 0) {
        M.hudT = 0.25;
        M.piste = pisteAt(M.x, M.z);
        const ps = M.piste ? ` · piste ${NOMS[M.piste.d] ?? ''}${M.piste.n ? ` « ${M.piste.n} »` : ''}` : ' · hors-piste';
        hud.textContent = `${board ? '🏂' : '🎿'} ${Math.round(Math.hypot(M.vx, M.vz) * 3.6)} km/h · ${Math.round(M.y)} m${ps}${M.air ? ' · ✈️' : ''}`;
      }
    }
    // le regard suit le cap (souris libre par-dessus)
    const d = M.yaw - yaw0;
    if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
  });
  return ctx.glisse;
}
