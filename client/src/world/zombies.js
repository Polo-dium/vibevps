import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { makeGlowSprite } from './utils.js';
import { WEAPONS } from '../player/weapon.js';
import { ARENA, ZDOORS, ZPLANKS, ZBAR, ZBOX } from '../../../shared/arena-layout.js';

// MODE ZOMBIES DE L'ARÈNE — côté client. Le serveur (server/src/arena.js)
// fait tout : vagues, zombies (des bots qui n'ont que leurs griffes),
// barricades, bonus, caisse mystère. Ici on montre et on interagit :
//  - portes des immeubles et leurs barricades (planches arrachées / reclouées :
//    E près d'une barricade, maintenu = une planche toutes les 0,7 s)
//  - bonus au sol (Munitions max, Quenelle fatale, Double gratin, Bouchon
//    atomique, Charpentier) et leurs annonces
//  - caisse mystère au pied du Roi (950 points → une arme spéciale)
//  - bandeau de vague façon « chiffres rouges », pigeons zombies des campeurs
// L'allure des zombies (peau, yeux, bras tendus) : avatars.js `setZombie`.

const OX = ARENA.OFFSET;
const POWS = {
  max: ['🧰', 'Munitions max', 'grenades et chargeur pleins pour tous'],
  insta: ['🥖', 'Quenelle fatale', 'un coup, un zombie — 25 s'],
  x2: ['🥘', 'Double gratin', 'points doublés — 25 s'],
  bouchon: ['🍾', 'Bouchon atomique', 'tous les zombies au tapis, +400'],
  charpentier: ['🔨', 'Charpentier', 'toutes les barricades reclouées'],
};

export function createZombies(ctx, { net, ui, controls, match, weapon, audio, getMyId }) {
  const snap = () => match.snap;
  const on = () => Boolean(ctx.inHiFi && snap()?.mode === 'zombie');
  const root = new THREE.Group();
  root.position.set(OX, 0, 0);
  ctx.scene.add(root);

  // --- Portes et barricades --------------------------------------------------------
  const tan = (i) => [-ZDOORS[i][3], ZDOORS[i][2]]; // le long de la façade
  const doorGeos = [], frameGeos = [];
  const tmp = new THREE.Matrix4();
  const place = (geo, x, y, z, ry, list) => { geo.applyMatrix4(tmp.makeRotationY(ry).setPosition(x, y, z)); list.push(geo); };
  const colorize = (geo, hex) => {
    const c = new THREE.Color(hex), n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).map((_, k) => [c.r, c.g, c.b][k % 3]), 3));
    return geo;
  };
  ZDOORS.forEach(([x, z, nx, nz]) => {
    const ry = Math.atan2(nx, nz);
    // embrasure sombre et chambranle de pierre
    place(colorize(new THREE.BoxGeometry(1.7, 2.6, 0.3), 0x07090b), x + nx * 0.02, 1.3, z + nz * 0.02, ry, doorGeos);
    for (const s of [-1, 1]) place(colorize(new THREE.BoxGeometry(0.28, 2.9, 0.18), 0xb8ad94), x + nx * 0.1 + -nz * s * 0.99, 1.45, z + nz * 0.1 + nx * s * 0.99, ry, doorGeos);
    place(colorize(new THREE.BoxGeometry(2.26, 0.3, 0.2), 0xb8ad94), x + nx * 0.1, 2.85, z + nz * 0.1, ry, doorGeos);
    // cadre de la barricade, planté sur le trottoir
    const bx = x + nx * ZBAR, bz = z + nz * ZBAR;
    for (const s of [-1, 1]) place(colorize(new THREE.BoxGeometry(0.14, 2.5, 0.14), 0x5a4126), bx + -nz * s * 1.0, 1.25, bz + nx * s * 1.0, ry, frameGeos);
    place(colorize(new THREE.BoxGeometry(2.2, 0.14, 0.14), 0x5a4126), bx, 2.45, bz, ry, frameGeos);
  });
  const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const doors = new THREE.Mesh(mergeGeometries(doorGeos), vmat);
  const frames = new THREE.Mesh(mergeGeometries(frameGeos), vmat);
  root.add(doors, frames);
  // planches : UNE géométrie, UN InstancedMesh (6 par porte)
  const plankTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 16;
    const g = c.getContext('2d');
    g.fillStyle = '#8a6a44'; g.fillRect(0, 0, 128, 16);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(60,40,20,${0.2 + Math.random() * 0.3})`; g.fillRect(0, Math.random() * 16, 128, 1); }
    g.fillStyle = '#2b2b2b'; for (const x of [6, 120]) { g.fillRect(x, 5, 3, 3); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(2.05, 0.2, 0.05), new THREE.MeshLambertMaterial({ map: plankTex, emissive: 0x3a2814 }), ZDOORS.length * ZPLANKS);
  planks.frustumCulled = false;
  root.add(planks);
  const plankMat = [];
  ZDOORS.forEach(([x, z, nx, nz], i) => {
    const ry = Math.atan2(nx, nz);
    for (let k = 0; k < ZPLANKS; k++) {
      const y = 0.45 + k * 0.33, tilt = (k % 2 ? 1 : -1) * (0.12 + ((i * 7 + k * 3) % 5) * 0.04);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x + nx * (ZBAR + 0.1), y, z + nz * (ZBAR + 0.1)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, tilt, 'YXZ')),
        new THREE.Vector3(1, 1, 1));
      plankMat.push(m);
    }
  });
  const hidden = new THREE.Matrix4().makeTranslation(0, -80, 0);
  let shownPlanks = '';
  function syncPlanks() {
    const zd = on() ? snap().zd : null;
    const key = zd ? zd.join() : 'none';
    if (key === shownPlanks) return;
    shownPlanks = key;
    frames.visible = Boolean(zd);
    for (let i = 0; i < ZDOORS.length; i++) {
      for (let k = 0; k < ZPLANKS; k++) planks.setMatrixAt(i * ZPLANKS + k, zd && k < zd[i] ? plankMat[i * ZPLANKS + k] : hidden);
    }
    planks.instanceMatrix.needsUpdate = true;
  }
  syncPlanks();

  // Réparation : E (maintenu) près d'une barricade incomplète
  const barPos = ZDOORS.map(([x, z, nx, nz]) => [OX + x + nx * ZBAR, z + nz * ZBAR]);
  let eHeld = false, repAt = 0;
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyE') eHeld = true; });
  window.addEventListener('keyup', (e) => { if (e.code === 'KeyE') eHeld = false; });
  const nearBar = () => {
    const p = controls.position;
    let best = -1, bd = 2.8;
    barPos.forEach(([x, z], i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const repair = (i) => {
    const now = performance.now();
    if (now - repAt < 650) return;
    repAt = now;
    net.send({ t: 'zrep', i });
  };
  barPos.forEach(([x, z], i) => {
    ctx.interactables.push({
      x, z, r: 2.8, y1: 1.5,
      when: () => on() && !state.arenaOut && (snap().zd?.[i] ?? ZPLANKS) < ZPLANKS,
      get label() { return `🔨 E — Reclouer la barricade (${snap()?.zd?.[i] ?? 0}/${ZPLANKS}) · maintenir`; },
      action: () => repair(i),
    });
  });

  // --- Caisse mystère --------------------------------------------------------------
  const box = new THREE.Group();
  box.position.set(OX + ZBOX.x, 0, ZBOX.z);
  {
    const qTex = (() => {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = '#4a3220'; g.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,20,10,0.5)'; g.fillRect(0, i * 22, 256, 2); }
      g.font = '900 92px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#7fe8ff'; g.shadowBlur = 18; g.fillStyle = '#d8fbff';
      g.fillText('?', 64, 68); g.fillText('?', 192, 68);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 0.75), new THREE.MeshLambertMaterial({ map: qTex, emissive: 0x6fdfff, emissiveMap: qTex, emissiveIntensity: 0.6 }));
    crate.position.y = 0.35;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.8), new THREE.MeshLambertMaterial({ color: 0x3a2616 }));
    lid.position.y = 0.74;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 14, 16, 1, true), new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.3, 0.9, 1.4), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    beam.position.y = 7.4;
    beam.userData.noShadow = true;
    const glow = makeGlowSprite(0x8fe9ff, 3, 0.6);
    glow.position.y = 0.9;
    box.add(crate, lid, beam, glow);
    box.userData = { lid, beam };
  }
  box.visible = false;
  ctx.scene.add(box);
  ctx.interactables.push({
    x: OX + ZBOX.x, z: ZBOX.z, r: 2.6, y1: 1.5,
    when: () => on() && !state.arenaOut,
    get label() {
      const pts = snap()?.b?.find((r) => r[0] === getMyId())?.[7] ?? 0;
      return pts >= ZBOX.cost ? `❓ E — Caisse mystère (${ZBOX.cost} pts)` : `❓ Caisse mystère — ${ZBOX.cost} pts (tu en as ${pts})`;
    },
    action: () => net.send({ t: 'zbox' }),
  });
  let boxOpenUntil = 0;

  // --- Bonus au sol ------------------------------------------------------------------
  const powTex = new Map();
  const iconTex = (emoji) => {
    if (powTex.has(emoji)) return powTex.get(emoji);
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    powTex.set(emoji, t);
    return t;
  };
  const powPool = [];
  function syncPows(t) {
    const list = on() && snap().st === 'play' ? snap().zp ?? [] : [];
    while (powPool.length < list.length) {
      const g = new THREE.Group();
      const icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      icon.scale.setScalar(0.9);
      const glow = makeGlowSprite(0x7dff6a, 2.4, 0.7);
      g.add(glow, icon);
      g.userData = { icon, glow };
      ctx.scene.add(g);
      powPool.push(g);
    }
    powPool.forEach((g, i) => {
      const w = list[i];
      g.visible = Boolean(w);
      if (!w) return;
      const [, k, x, z] = w;
      const def = POWS[k] ?? POWS.max;
      if (g.userData.k !== k) { g.userData.k = k; g.userData.icon.material.map = iconTex(def[0]); g.userData.icon.material.needsUpdate = true; }
      g.position.set(OX + x, 1.0 + Math.sin(t * 2.4 + i) * 0.15, z);
      g.userData.glow.material.opacity = 0.5 + 0.25 * Math.sin(t * 5 + i);
    });
  }

  // --- Événements ----------------------------------------------------------------------
  const nearMe = (x, z, r) => Math.hypot(controls.position.x - x, controls.position.z - z) < r;
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    if (msg.k === 'zwave') {
      match.banner(`<span class="zwave-n">${msg.n}</span><small>${msg.n === 1 ? 'ils sortent des traboules…' : 'ils sont plus nombreux, et plus coriaces'}</small>`, 3600);
      audio.zWave?.();
      audio.announce?.(`Vague ${msg.n}`);
    } else if (msg.k === 'zclear') {
      match.banner(`<small>vague ${msg.n}</small>Place nettoyée<small>9 s de répit — recloue les barricades</small>`, 3000);
      audio.reward?.();
    } else if (msg.k === 'plank') {
      const [x, z] = barPos[msg.i] ?? [0, 0];
      if (nearMe(x, z, 28)) audio.plank?.(Boolean(msg.rep), msg.rep === getMyId() ? 0.9 : 0.5);
      if (msg.rep === getMyId()) ui.scorePop?.('Barricade', 10);
    } else if (msg.k === 'zpow') {
      const def = POWS[msg.w] ?? POWS.max;
      match.banner(`<small>${esc(msg.name)}</small>${def[0]} ${def[1]}<small>${def[2]}</small>`, 2600);
      audio.powerUp?.();
      audio.announce?.(def[1]);
      if (msg.w === 'max' && weapon.id) weapon.give(weapon.id); // chargeur plein
      if (msg.w === 'bouchon') { ui.damageFlash?.(false); audio.explosion?.(); }
    } else if (msg.k === 'zbox') {
      boxOpenUntil = performance.now() + 2500;
      const w = WEAPONS[msg.w];
      if (msg.id === getMyId()) {
        match.giveSpecial(msg.w);
        match.banner(`<small>caisse mystère</small>${w?.emoji ?? '❓'} ${esc(w?.nom ?? msg.w)}<small>à toi jusqu’à ta prochaine mort</small>`, 2800);
        audio.reward?.();
      } else match.feed(`❓ ${esc(msg.name)} sort ${w?.emoji ?? ''} ${esc(w?.nom ?? msg.w)} de la caisse mystère`);
    } else if (msg.k === 'pigeons' && msg.id === getMyId()) {
      match.banner('<small>pas de planque en hauteur</small>🐦 Pigeons zombies !<small>descends de ton perchoir, gone</small>', 2800);
    }
  });

  ctx.updatables.push(() => {
    const t = performance.now() / 1000;
    syncPlanks();
    syncPows(t);
    doors.visible = Boolean(ctx.inHiFi);
    box.visible = on();
    if (box.visible) {
      const open = performance.now() < boxOpenUntil;
      box.userData.lid.rotation.x += ((open ? -1.2 : 0) - box.userData.lid.rotation.x) * 0.15;
      box.userData.lid.position.z = open ? -0.3 : 0;
      box.userData.beam.material.opacity = 0.16 + 0.06 * Math.sin(t * 2) + (open ? 0.2 : 0);
    }
    // réparation au doigt sur la touche maintenue
    if (on() && eHeld && !state.overlayOpen && !state.arenaOut) {
      const i = nearBar();
      if (i >= 0 && (snap().zd?.[i] ?? ZPLANKS) < ZPLANKS) repair(i);
    }
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
