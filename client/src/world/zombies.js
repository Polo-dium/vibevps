import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { makeGlowSprite } from './utils.js';
import { WEAPONS } from '../player/weapon.js';
import { createHorde, hordeBudget } from './horde.js';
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

export function createZombies(ctx, { net, ui, controls, match, weapon, audio, remotes, getMyId }) {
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
      when: () => on() && !state.arenaOut && !state.zDown && (snap().zd?.[i] ?? ZPLANKS) < ZPLANKS,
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
    when: () => on() && !state.arenaOut && !state.zDown,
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

  // --- TYPES DE ZOMBIES (v2) : allure, accessoires, boss ------------------------------
  // Codes du serveur (instantané `zk`) : 1 coureur, 2 Gros Bouchon, 3 cracheur,
  // 4 kamikaze au fût, 9 boss (le Grand Gnafron). Les accessoires sont posés
  // sur le groupe du personnage et suivent l'échange sculpté → avatar.
  const SIZES = { 2: [1.62, 1.1, 1.62], 3: [0.95, 1.02, 0.95], 9: [2.5, 2.5, 2.5] };
  const barrelGeo = (() => {
    const body = new THREE.CylinderGeometry(0.27, 0.27, 0.62, 12);
    return body;
  })();
  const barrelMat = new THREE.MeshLambertMaterial({ color: 0x8e1d1a });
  const hoopMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2c });
  const hoopGeo = new THREE.TorusGeometry(0.275, 0.022, 4, 14);
  // serviette du Gros Bouchon : vichy rouge et blanc peint une fois (canvas)
  const bibMat = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#f2eee6';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(196,28,36,0.62)';
    for (let i = 0; i < 64; i += 16) { x.fillRect(i, 0, 8, 64); x.fillRect(0, i, 64, 8); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.5, 3);
    return new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  })();
  const bibGeo = (() => {
    // trapèze : étroit au cou, large sur la bedaine
    const sh = new THREE.Shape();
    sh.moveTo(-0.1, 0.3); sh.lineTo(0.1, 0.3); sh.lineTo(0.24, -0.24); sh.quadraticCurveTo(0, -0.32, -0.24, -0.24); sh.closePath();
    const g = new THREE.ShapeGeometry(sh, 4);
    g.rotateY(Math.PI); // face vers -z (avant des avatars)
    return g;
  })();
  function makeProp(code) {
    const g = new THREE.Group();
    g.userData.noShadow = true;
    if (code === 4) {
      // fût de Beaujolais sur le dos, mèche qui clignote
      const b = new THREE.Mesh(barrelGeo, barrelMat);
      b.position.set(0, 1.22, 0.3);
      b.rotation.x = 0.18;
      g.add(b);
      for (const y of [-0.2, 0.2]) {
        const h = new THREE.Mesh(hoopGeo, hoopMat);
        h.rotation.x = Math.PI / 2 + 0.18;
        h.position.set(0, 1.22 + y, 0.3 - y * 0.18);
        g.add(h);
      }
      const fuse = makeGlowSprite(0xff3a1a, 0.55, 0.95);
      fuse.position.set(0, 1.6, 0.36);
      g.add(fuse);
      g.userData.blink = fuse;
    } else if (code === 3) {
      // bave d'acide qui luit au menton
      const glow = makeGlowSprite(0x7dff3a, 0.6, 0.9);
      glow.position.set(0, 1.55, -0.16);
      g.add(glow);
      g.userData.pulse = glow;
    } else if (code === 9) {
      // le Grand Gnafron : nez rouge de pochard et aura de vin
      const nose = makeGlowSprite(0xff2a2a, 0.22, 1);
      nose.position.set(0, 1.62, -0.13);
      const aura = makeGlowSprite(0x9a1030, 2.6, 0.45);
      aura.position.set(0, 1.1, 0);
      g.add(aura, nose);
      g.userData.pulse = aura;
    } else if (code === 2) {
      // Gros Bouchon : serviette à carreaux rouges nouée au cou (nappe de bouchon)
      const bib = new THREE.Mesh(bibGeo, bibMat);
      bib.position.set(0, 1.12, -0.2);
      bib.rotation.x = 0.12;
      g.add(bib);
    }
    return g;
  }
  const kinds = new Map(); // id → { code, prop, group }
  function syncKinds(t) {
    const list = on() ? snap().zk ?? [] : [];
    const seen = new Set();
    for (const [id, code] of list) {
      seen.add(id);
      let k = kinds.get(id);
      if (!k || k.code !== code) {
        if (k?.prop) k.prop.removeFromParent();
        remotes?.setSize(id, SIZES[code] ?? null);
        k = { code, prop: code === 1 ? null : makeProp(code), group: null };
        kinds.set(id, k);
      }
      const g = remotes?.getGroup(id);
      if (k.prop && g && k.group !== g) { g.add(k.prop); k.group = g; }
      // le boss se détache du décor : liseré doré, plus fort que celui des autres
      if (code === 9) remotes?.getHuman(id)?.setRim?.(0xff7a2e, 0.9);
      if (k.prop?.userData.blink) k.prop.userData.blink.material.opacity = Math.sin(t * 14) > 0 ? 1 : 0.2;
      if (k.prop?.userData.pulse) k.prop.userData.pulse.material.opacity = 0.55 + 0.35 * Math.sin(t * 5);
    }
    for (const [id, k] of kinds) {
      if (seen.has(id)) continue;
      k.prop?.removeFromParent();
      remotes?.setSize(id, null);
      if (k.code === 9) remotes?.getHuman(id)?.setRim?.(null); // les zombies n'ont pas de liseré
      kinds.delete(id);
    }
  }

  // --- Acide du cracheur ----------------------------------------------------------------
  const acidMat = new THREE.MeshBasicMaterial({ color: 0x6dff2a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 });
  const acidGeo = (() => { const g = new THREE.CircleGeometry(1, 20); g.rotateX(-Math.PI / 2); return g; })();
  const blobMat = new THREE.SpriteMaterial({ color: 0x8dff4a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const acids = []; // { pool, blob, from, to, land, until, r }
  net.on('boom', (msg) => {
    if (!ctx.inHiFi || msg.k !== 'a') return;
    const now = performance.now();
    const pool = new THREE.Mesh(acidGeo, acidMat.clone());
    pool.position.set(msg.p[0], 0.07, msg.p[2]);
    pool.visible = false;
    pool.userData.noShadow = true;
    const blob = new THREE.Sprite(blobMat);
    blob.scale.setScalar(0.45);
    blob.userData.noShadow = true;
    ctx.scene.add(pool, blob);
    acids.push({ pool, blob, from: msg.from ?? msg.p, to: msg.p, t0: now, land: now + (msg.in ?? 700), until: now + (msg.in ?? 700) + (msg.dur ?? 6000), r: msg.r ?? 1.9 });
    const d = Math.hypot(controls.position.x - msg.p[0], controls.position.z - msg.p[2]);
    if (d < 30) audio.zombieGroan?.(Math.max(0.2, 1 - d / 30) * 0.8, 0, 3);
  });
  function tickAcids(now) {
    for (let i = acids.length - 1; i >= 0; i--) {
      const a = acids[i];
      if (now > a.until || !ctx.inHiFi) { a.pool.removeFromParent(); a.blob.removeFromParent(); a.pool.material.dispose(); acids.splice(i, 1); continue; }
      if (now < a.land) {
        const u = (now - a.t0) / (a.land - a.t0);
        a.blob.position.set(a.from[0] + (a.to[0] - a.from[0]) * u, a.from[1] + (0.2 - a.from[1]) * u + Math.sin(u * Math.PI) * 2.2, a.from[2] + (a.to[2] - a.from[2]) * u);
        continue;
      }
      a.blob.visible = false;
      a.pool.visible = true;
      const age = (now - a.land) / 1000, left = (a.until - now) / 1000;
      const grow = Math.min(1, age / 0.25);
      a.pool.scale.setScalar(a.r * grow * (1 + 0.04 * Math.sin(now / 130)));
      a.pool.material.opacity = 0.5 * Math.min(1, left / 1.2) * (0.85 + 0.15 * Math.sin(now / 90));
    }
  }

  // --- Boss : bandeau et barre de vie -------------------------------------------------------
  const bossEl = document.createElement('div');
  bossEl.id = 'zboss-bar';
  bossEl.className = 'hidden';
  bossEl.innerHTML = '<b>👑 LE GRAND GNAFRON</b><div class="zb-track"><i></i></div>';
  document.body.appendChild(bossEl);
  const bossFill = bossEl.querySelector('i');
  let boss = null; // [id, pv, pv max]
  net.on('hp', (msg) => { if (boss && msg.id === boss[0]) boss[1] = msg.hp; });
  function syncBoss() {
    const z = on() && snap().st === 'play' ? snap().zbo : null;
    if (z && (!boss || boss[0] !== z[0])) boss = [...z];
    else if (z && boss) boss[2] = z[2];
    if (!z) boss = null;
    bossEl.classList.toggle('hidden', !boss);
    if (boss) {
      const f = Math.max(0, boss[1] / boss[2]);
      bossFill.style.width = `${(f * 100).toFixed(1)}%`;
      bossEl.classList.toggle('rage', f < 0.3);
    }
  }
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    const near = (id, r) => { const p = remotes?.getPos(id); return p ? Math.hypot(p.x - controls.position.x, p.z - controls.position.z) < r : false; };
    if (msg.k === 'zboss') {
      match.banner('<small>vague ' + msg.n + '</small>👑 Le Grand Gnafron<small>il défonce la barricade… et il a soif</small>', 4200);
      audio.zWave?.(); audio.announce?.('Le Grand Gnafron arrive');
      audio.zombieGroan?.(1, 0, 2);
    } else if (msg.k === 'zbossdown') {
      match.banner(`<small>${msg.by ? esc(msg.by) + ' achève' : 'à terre'}</small>👑 Gnafron est cuit<small>+${400 + (msg.n ?? 5) * 20} points pour tous</small>`, 3600);
      audio.reward?.(); audio.announce?.('Le Grand Gnafron est tombé');
    } else if (msg.k === 'zrage') {
      match.feed('👑 Gnafron enrage : il frappe plus vite !');
      audio.zombieGroan?.(1, 0, 1);
    } else if (msg.k === 'zsum') {
      match.feed(`👑 Gnafron appelle la horde (+${msg.n})`);
    } else if (msg.k === 'zcharge') {
      if (near(msg.id, 35)) audio.zombieGroan?.(1, 0, 1);
    } else if (msg.k === 'zslam') {
      if (near(msg.id, 25)) controls.kick?.((Math.random() - 0.5) * 0.04, -0.03);
    }
  });

  // foule instanciée au-delà du budget de corps complets (world/horde.js)
  const horde = remotes && ctx.camera ? createHorde(ctx, { remotes, camera: ctx.camera, budget: hordeBudget }) : null;
  ctx.horde = horde;
  ctx.updatables.push((dt) => {
    const t = performance.now() / 1000;
    horde?.update(on(), dt);
    syncKinds(t);
    tickAcids(performance.now());
    syncBoss();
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
    if (on() && eHeld && !state.overlayOpen && !state.arenaOut && !state.zDown) {
      const i = nearBar();
      if (i >= 0 && (snap().zd?.[i] ?? ZPLANKS) < ZPLANKS) repair(i);
    }
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
