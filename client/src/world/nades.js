import * as THREE from 'three';
import { state } from '../state.js';
import { ARENA, arenaBoxes } from '../../../shared/arena-layout.js';
import { NADE, stepNade } from '../../../shared/arena-nade.js';

// GRENADES ET FUMIGÈNES DE L'ARÈNE — côté client. Le serveur décide de tout
// (dotation, explosion, dégâts) ; ici on lance (`throwNade`), on fait voler
// le projectile avec la MÊME physique que lui (shared/arena-nade.js) et on
// montre le résultat : explosion, nuage de fumée, impacts de la frappe de
// quenelles (série de 5 éliminations).
const OX = ARENA.OFFSET;

// décor + béton de la démolition + gravats des brèches (facadeDegats.js),
// recollés seulement quand l'une des listes change
let nadeCache = { b: null, d: null, r: null };
function nadeBoites(ctx, boxes) {
  const b = ctx.nadeBoxes ?? boxes, d = ctx.debrisBoxes;
  if (!d?.length) return b;
  if (nadeCache.b !== b || nadeCache.d !== d) nadeCache = { b, d, r: b.concat(d) };
  return nadeCache.r;
}
export function createNades(ctx, { net, camera, controls, fx, audio, ui }) {
  const boxes = arenaBoxes();
  const flying = new Map(); // id → { mesh, n, until }
  const clouds = [];        // { group, born }
  const strikes = [];       // { ring, at, p }
  const inv = { f: 0, s: 0, armor: 0 };
  // ÉQUIPEMENT choisi dans la classe : mortelle (grenade 'f' ou semtex 'x')
  // et tactique (fumigène 's' ou étourdissante 'l')
  const kit = { lt: 'f', tc: 's' };
  const ICON = { f: '💣', x: '🧲', s: '💨', l: '⚡' };

  const geo = new THREE.SphereGeometry(0.075, 10, 8);
  const mats = {
    f: new THREE.MeshLambertMaterial({ color: 0x3f4a2c }),
    s: new THREE.MeshLambertMaterial({ color: 0xb9bdc2 }),
    x: new THREE.MeshLambertMaterial({ color: 0xd0702a, emissive: 0x401000 }),
    l: new THREE.MeshLambertMaterial({ color: 0x2a3550 }),
  };
  const puffTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const ringGeo = new THREE.RingGeometry(1.6, 2.1, 28);
  ringGeo.rotateX(-Math.PI / 2);

  // --- HUD : dotation et armure (au-dessus des munitions) ---------------------
  const hud = document.createElement('div');
  hud.id = 'hud-nades';
  hud.className = 'hidden';
  document.body.appendChild(hud);
  function renderHud() {
    hud.classList.toggle('hidden', !ctx.inHiFi);
    hud.innerHTML =
      (inv.armor > 0 ? `<span class="armor">🛡 ${inv.armor}</span>` : '') +
      `<span class="${inv.f ? '' : 'empty'}">${ICON[kit.lt]} ${inv.f}</span><span class="${inv.s ? '' : 'empty'}">${ICON[kit.tc]} ${inv.s}</span>`;
    for (const [id, n, k] of [['tb-nade', inv.f, kit.lt], ['tb-smoke', inv.s, kit.tc]]) {
      const b = document.getElementById(id);
      if (b) { b.dataset.n = n; b.classList.toggle('empty', !n); b.textContent = ICON[k]; }
    }
  }
  net.on('nadeInv', (msg) => { inv.f = msg.f; inv.s = msg.s; inv.armor = msg.armor ?? 0; renderHud(); });

  // --- Lancer -------------------------------------------------------------------
  const _d = new THREE.Vector3();
  function throwNade(slot) {
    if (!ctx.inHiFi || state.overlayOpen || state.killcam || state.arenaOut) return;
    const tactical = slot === 's';
    const k = tactical ? kit.tc : kit.lt;
    if (!(tactical ? inv.s : inv.f)) { ui.toast(tactical ? `${ICON[k]} Plus d'équipement tactique (un par vie).` : `${ICON[k]} Plus d'équipement mortel (deux par vie).`); return; }
    camera.getWorldDirection(_d);
    net.send({ t: 'nade', k, d: [_d.x, _d.y, _d.z].map((v) => Math.round(v * 1000) / 1000) });
  }

  // --- Réseau -------------------------------------------------------------------
  // SINGE À CYMBALES (mode zombies) : petit singe au fez, cymbales dorées
  // qui claquent, lumière rouge qui clignote — il attire les zombies 10 s
  function buildMonkey() {
    const g = new THREE.Group();
    const fur = new THREE.MeshLambertMaterial({ color: 0x6b4423 });
    const face = new THREE.MeshLambertMaterial({ color: 0xd9b48a });
    const gold = new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x4a3000 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur); body.scale.set(1, 1.25, 0.9); body.position.y = 0.13;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), fur); head.position.y = 0.3;
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), face); muzzle.position.set(0, 0.285, -0.055); muzzle.scale.set(1.2, 0.8, 0.7);
    const fez = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0xc81e24 })); fez.position.y = 0.39;
    const ears = [-1, 1].map((s2) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), face); e.position.set(s2 * 0.075, 0.31, 0); return e; });
    const cymbals = [-1, 1].map((s2) => {
      const arm = new THREE.Group();
      arm.position.set(s2 * 0.09, 0.2, 0);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 6), fur); limb.rotation.z = s2 * Math.PI / 2; limb.position.x = s2 * 0.05;
      const cy = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 16), gold); cy.rotation.z = Math.PI / 2; cy.position.x = s2 * 0.11;
      arm.add(limb, cy);
      g.add(arm);
      return { arm, s: s2 };
    });
    const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xff2020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    light.scale.setScalar(0.5); light.position.y = 0.44;
    g.add(body, head, muzzle, fez, ...ears, light);
    g.traverse((o) => { o.userData.noShadow = true; });
    g.userData = { cymbals, light, clapAt: 0 };
    return g;
  }
  net.on('nade', (msg) => {
    if (!ctx.inHiFi) return;
    const mesh = msg.k === 'k' ? buildMonkey() : new THREE.Mesh(geo, mats[msg.k] ?? mats.f);
    mesh.userData.noShadow = true;
    ctx.scene.add(mesh);
    flying.set(msg.id, {
      mesh,
      n: { x: msg.p[0] - OX, y: msg.p[1], z: msg.p[2], vx: msg.v[0], vy: msg.v[1], vz: msg.v[2], stick: msg.k === 'x' },
      until: performance.now() + ((NADE.fuse[msg.k] ?? 2.3) + 1.2) * 1000,
    });
  });
  // --- EXPLOSION : éclair, boule de feu, onde de choc au sol, panache de
  // fumée qui monte, trace de brûlé. Sprites et anneaux additifs (aucune
  // vraie lumière), une vingtaine d'objets par explosion, tous retirés à la fin.
  const fxParts = []; // { o, born, dur, kind, vx, vy, vz, s0, s1, op }
  const scorches = [];
  const waveGeo = new THREE.RingGeometry(0.82, 1, 40);
  waveGeo.rotateX(-Math.PI / 2);
  const scorchGeo = new THREE.CircleGeometry(1, 20);
  scorchGeo.rotateX(-Math.PI / 2);
  function sprite(color, additive) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex, color, transparent: true, opacity: 0, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    }));
    sp.userData.noShadow = true;
    return sp;
  }
  function addPart(o, x, y, z, dur, kind, extra = {}) {
    o.position.set(x, y, z);
    ctx.scene.add(o);
    fxParts.push({ o, born: performance.now(), dur, kind, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, op: 1, ...extra });
  }
  function blast(p) {
    const [x, y, z] = p;
    const gy = Math.max(0.3, y);
    ctx.shockAt?.(x, gy + 0.6, z); // onde de choc à l'écran (rendu ciné)
    addPart(sprite(0xfff1c4, true), x, gy + 0.6, z, 0.22, 'flash', { s0: 3, s1: 15, op: 1 });
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 1.3;
      addPart(sprite(i % 2 ? 0xff7a1c : 0xffb347, true), x + Math.cos(a) * r, gy + 0.5 + Math.random() * 0.9, z + Math.sin(a) * r,
        0.5 + Math.random() * 0.25, 'fire', { s0: 1.6, s1: 5.2 + Math.random() * 1.8, op: 0.95, vy: 2.2 + Math.random() * 1.6, vx: Math.cos(a) * 1.4, vz: Math.sin(a) * 1.4 });
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random(), r = 0.4 + Math.random() * 1.6;
      addPart(sprite(i % 3 ? 0x3a3a3c : 0x5a5855, false), x + Math.cos(a) * r, gy + 0.7 + Math.random() * 1.2, z + Math.sin(a) * r,
        1.9 + Math.random() * 0.9, 'smoke', { s0: 2.2, s1: 7 + Math.random() * 2.5, op: 0.7, vy: 1.5 + Math.random() * 1.1, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9 });
    }
    const wave = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    wave.userData.noShadow = true;
    addPart(wave, x, 0.14, z, 0.45, 'wave', { s0: 0.6, s1: 8.5, op: 0.8 });
    // trace de brûlé (8 au plus, la plus ancienne s'efface)
    const scorch = new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({
      map: puffTex, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    scorch.userData.noShadow = true;
    scorch.scale.setScalar(2.6 + Math.random() * 0.8);
    scorch.position.set(x, 0.08, z);
    ctx.scene.add(scorch);
    scorches.push({ o: scorch, born: performance.now() });
    if (scorches.length > 8) { const old = scorches.shift(); ctx.scene.remove(old.o); old.o.material.dispose(); }
  }
  function updateFx(now, dt) {
    for (let i = fxParts.length - 1; i >= 0; i--) {
      const f = fxParts[i];
      const t = (now - f.born) / (f.dur * 1000);
      if (t >= 1) { ctx.scene.remove(f.o); f.o.material.dispose(); fxParts.splice(i, 1); continue; }
      const e = 1 - (1 - t) * (1 - t); // part vite, finit doucement
      const s = f.s0 + (f.s1 - f.s0) * e;
      if (f.kind === 'wave') f.o.scale.set(s, 1, s); else f.o.scale.set(s, s, 1);
      f.o.position.x += f.vx * dt; f.o.position.y += f.vy * dt; f.o.position.z += f.vz * dt;
      f.o.material.opacity = f.op * (f.kind === 'smoke' ? Math.min(1, t * 6) * (1 - t) : 1 - t * t);
    }
    for (let i = scorches.length - 1; i >= 0; i--) {
      const age = (now - scorches[i].born) / 1000;
      if (age > 40) { ctx.scene.remove(scorches[i].o); scorches[i].o.material.dispose(); scorches.splice(i, 1); } else if (age > 30) scorches[i].o.material.opacity = 0.6 * (1 - (age - 30) / 10);
    }
  }
  function boom(p) {
    blast(p);
    fx.spawnExplosion(p);
    const d = camera.position.distanceTo(new THREE.Vector3(...p));
    if (d < 70) audio.explosion();
    // souffle : la visée tressaute si c'est tombé près
    if (d < 14) controls.kick((Math.random() - 0.3) * 0.05 * (1 - d / 14), (Math.random() - 0.5) * 0.05 * (1 - d / 14));
  }
  // Poing du boss zombie : pas de boule de feu, une onde et de la poussière
  function slam(p, r = 3.6) {
    const [x, , z] = p;
    const wave = new THREE.Mesh(waveGeo, new THREE.MeshBasicMaterial({
      color: 0xc9a27a, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    wave.userData.noShadow = true;
    addPart(wave, x, 0.14, z, 0.4, 'wave', { s0: 0.5, s1: r * 2.2, op: 0.7 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random(), d = r * (0.3 + Math.random() * 0.5);
      addPart(sprite(i % 2 ? 0x6b5a48 : 0x8a7660, false), x + Math.cos(a) * d, 0.5 + Math.random() * 0.5, z + Math.sin(a) * d,
        1.1 + Math.random() * 0.5, 'smoke', { s0: 1.2, s1: 3.6 + Math.random() * 1.5, op: 0.55, vy: 0.9, vx: Math.cos(a) * 1.6, vz: Math.sin(a) * 1.6 });
    }
    const d = camera.position.distanceTo(new THREE.Vector3(...p));
    if (d < 40) audio.thud();
    if (d < 12) controls.kick((Math.random() - 0.5) * 0.04 * (1 - d / 12), 0.03 * (1 - d / 12));
  }
  net.on('boom', (msg) => {
    const fl = flying.get(msg.id);
    if (fl) { ctx.scene.remove(fl.mesh); flying.delete(msg.id); }
    if (!ctx.inHiFi) return;
    if (msg.k === 'l') {
      // Étourdissante : éclair blanc, petit claquement (l'éblouissement des
      // joueurs pris dans la ligne de vue arrive par le message `flash`)
      addPart(sprite(0xffffff, true), msg.p[0], msg.p[1] + 0.4, msg.p[2], 0.35, 'flash', { s0: 2, s1: 11, op: 1 });
      const d = camera.position.distanceTo(new THREE.Vector3(...msg.p));
      if (d < 60) audio.explosion();
    } else if (msg.k === 's') {
      // Fumigène : une dizaine de bouffées qui gonflent puis se dissipent
      const group = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: puffTex, color: 0xa4abb2, transparent: true, opacity: 0, depthWrite: false,
        }));
        const a = (i / 10) * Math.PI * 2, r = i < 3 ? 0 : 2.2 + (i % 3) * 0.9;
        sp.position.set(Math.cos(a) * r, 1.4 + (i % 4) * 0.75, Math.sin(a) * r);
        sp.userData.s = 5.5 + (i % 3) * 1.6;
        sp.userData.noShadow = true;
        group.add(sp);
      }
      group.position.set(msg.p[0], msg.p[1], msg.p[2]);
      ctx.scene.add(group);
      clouds.push({ group, born: performance.now() });
    } else if (msg.k === 'q' || msg.k === 'm') {
      // Frappe de quenelles : cercle rouge au sol, puis ça tombe
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xff4a3d, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
      }));
      ring.position.set(msg.p[0], 0.12, msg.p[2]);
      ring.userData.noShadow = true;
      ctx.scene.add(ring);
      // r (zombies de l'arène : poings du boss, bouteilles) = rayon réel du danger
      strikes.push({ ring, at: performance.now() + (msg.in ?? 900), p: msg.p, whistle: msg.k === 'm' && !msg.r, k: msg.r ? msg.r / 2.1 : 0, slam: msg.k === 'm' && Boolean(msg.r) });
    } else if (msg.k === 'b') {
      // Fût explosif : la carcasse apparaît, boule de feu plus haute qu'une grenade
      ctx.arenaFuts?.blow(msg.i);
      boom(msg.p);
      blast([msg.p[0], msg.p[1] + 1.6, msg.p[2]]);
    } else {
      boom(msg.p);
    }
  });

  // --- Boucle ---------------------------------------------------------------------
  let wasIn = false;
  ctx.updatables.push((dt) => {
    const now = performance.now();
    updateFx(now, dt);
    if (Boolean(ctx.inHiFi) !== wasIn) { wasIn = Boolean(ctx.inHiFi); renderHud(); }
    for (const [id, fl] of flying) {
      stepNade(fl.n, dt, nadeBoites(ctx, boxes)); // (démolition : + béton en place ; gravats des façades)
      fl.mesh.position.set(fl.n.x + OX, fl.n.y - (fl.mesh.userData.cymbals ? 0.07 : 0), fl.n.z);
      if (fl.mesh.userData.cymbals) {
        // les cymbales claquent ~4 fois par seconde, la lumière clignote
        const t = now / 1000, u = fl.mesh.userData;
        const clap = Math.abs(Math.sin(t * Math.PI * 4));
        for (const c of u.cymbals) c.arm.rotation.y = c.s * (0.15 + 0.9 * clap);
        u.light.material.opacity = Math.sin(t * 12) > 0 ? 1 : 0.15;
        fl.mesh.rotation.y = t * 0.6;
        if (now > u.clapAt) {
          u.clapAt = now + 250;
          const d = camera.position.distanceTo(fl.mesh.position);
          if (d < 45) audio.cymbal?.(Math.max(0.1, 1 - d / 45));
        }
      }
      if (now > fl.until) { ctx.scene.remove(fl.mesh); flying.delete(id); }
    }
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      const t = (now - c.born) / 1000;
      if (t > NADE.smokeDur) { ctx.scene.remove(c.group); clouds.splice(i, 1); continue; }
      const grow = Math.min(1, t / 1.2);
      const fade = Math.min(1, (NADE.smokeDur - t) / 2.5);
      for (const sp of c.group.children) {
        const s = sp.userData.s * (0.25 + 0.75 * grow) * (1 + t * 0.012);
        sp.scale.set(s, s, 1);
        sp.material.opacity = 0.9 * grow * fade;
      }
    }
    for (let i = strikes.length - 1; i >= 0; i--) {
      const s = strikes[i];
      const left = (s.at - now) / 1000;
      s.ring.scale.setScalar(s.k ? s.k * Math.max(0.35, Math.min(1, left)) : Math.max(0.3, left)); // le cercle se resserre
      // obus de mortier : il siffle dans la dernière seconde
      if (s.whistle && left < 0.95) {
        s.whistle = false;
        const d = camera.position.distanceTo(new THREE.Vector3(...s.p));
        if (d < 60) audio.whistle?.(Math.max(0.2, 1 - d / 60));
      }
      if (left <= 0) {
        ctx.scene.remove(s.ring);
        strikes.splice(i, 1);
        if (ctx.inHiFi) (s.slam ? slam : boom)([s.p[0], 0.4, s.p[2]], s.k * 2.1);
      }
    }
  });

  // ÉBLOUI par une étourdissante : écran blanc qui s'efface, oreilles qui sifflent
  const flashEl = document.createElement('div');
  flashEl.id = 'flash-overlay';
  document.body.appendChild(flashEl);
  let flashUntil = 0, flashLen = 1;
  net.on('flash', (msg) => {
    if (!ctx.inHiFi) return;
    const s = Math.max(0.2, Math.min(1, Number(msg.s) || 0.5));
    flashLen = NADE.flashDur * 1000 * s;
    flashUntil = performance.now() + flashLen;
    audio.tinnitus?.(s);
  });
  ctx.updatables.push(() => {
    const left = flashUntil - performance.now();
    const o = left > 0 ? Math.min(1, (left / flashLen) * 1.6) : 0;
    flashEl.style.opacity = o.toFixed(3);
    flashEl.style.display = o > 0.01 ? 'block' : 'none';
  });

  return {
    throwNade, boom, get inv() { return inv; },
    // lancer d'un objet hors classe (singe à cymbales des zombies : 'k')
    throwKind(k) {
      if (!ctx.inHiFi || state.overlayOpen || state.killcam || state.arenaOut) return;
      camera.getWorldDirection(_d);
      net.send({ t: 'nade', k, d: [_d.x, _d.y, _d.z].map((v) => Math.round(v * 1000) / 1000) });
    },
    setKit(k) { if (['f', 'x'].includes(k?.lt)) kit.lt = k.lt; if (['s', 'l'].includes(k?.tc)) kit.tc = k.tc; renderHud(); },
  };
}
