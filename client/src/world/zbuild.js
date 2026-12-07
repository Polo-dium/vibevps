import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { ARENA } from '../../../shared/arena-layout.js';
import { BUILDS, MONKEY, SCAF, TRAP, CLAY, scafTop, scafLadder, scafBoxes, canPlace, snapBuild } from '../../../shared/arena-build.js';

// CONSTRUCTIONS DU MODE ZOMBIES — côté client. Les MATÉRIAUX 🪵 se gagnent
// en tuant des zombies (+1) et en tenant les vagues ; le serveur valide tout
// (message `zbuild`, règles communes dans shared/arena-build.js) et renvoie
// la liste dans l'instantané (`zb`). Ici :
//  - X (ou 🔨) fait défiler les plans : échafaudage → trappe → claymore → rien ;
//    un fantôme vert/rouge montre l'emplacement, clic gauche ou E pour poser,
//    molette pour tourner l'échelle ;
//  - décor des constructions (une géométrie fusionnée par objet), collisions
//    et échelles des échafaudages (controls.setLadders), trappes qui
//    s'ouvrent, claymores et leur laser ;
//  - SINGE À CYMBALES : Y (ou 🐒), un tous les 15 zombies (nades.js `k`).

const OX = ARENA.OFFSET;
const ORDER = ['echaf', 'trappe', 'clay'];

export function createZBuild(ctx, { net, ui, controls, match, weapon, nades, audio, getMyId }) {
  const snap = () => match.snap;
  const on = () => Boolean(ctx.inHiFi && snap()?.mode === 'zombie' && snap().st === 'play');
  const me = () => snap()?.b?.find((r) => r[0] === getMyId());
  const mats = () => me()?.[11] ?? 0;
  const monkeys = () => me()?.[12] ?? 0;
  const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });

  // --- Petit atelier de géométrie colorée --------------------------------------
  const parts = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  function piece(w, h, d, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.applyMatrix4(tmpM.compose(new THREE.Vector3(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), one));
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  }
  const flush = () => { const g = mergeGeometries(parts.splice(0)); return g; };

  // Échafaudage de chantier : montants jaunes, croisillons, planchers à
  // chaque étage (plinthes rayées), échelle sur la face `r`
  function scafMesh(b) {
    const h = SCAF.s / 2, top = scafTop(b.lv);
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) piece(0.09, top, 0.09, 0xd9a520, sx * h, top / 2, sz * h);
    for (let l = 1; l <= b.lv; l++) {
      const y = scafTop(l);
      piece(SCAF.s, SCAF.slab, SCAF.s, 0x8a6a42, 0, y - SCAF.slab / 2, 0);
      for (let k = -2; k <= 2; k++) piece(SCAF.s - 0.04, 0.012, 0.03, 0x4e3a22, 0, y + 0.002, k * 0.48);
      // plinthes rayées jaune/noir
      for (const [sx, sz, along] of [[0, -1, 1], [0, 1, 1], [-1, 0, 0], [1, 0, 0]]) {
        for (let s = 0; s < 6; s++) {
          const o = -h + 0.2 + s * 0.4;
          piece(along ? 0.4 : 0.03, 0.1, along ? 0.03 : 0.4, s % 2 ? 0x1b1b1b : 0xf2c21b, sx * h + (along ? o : 0), y + 0.05, sz * h + (along ? 0 : o));
        }
      }
      // croisillons de l'étage (trois faces, pas celle de l'échelle)
      const y0 = y - ARENA.CH + 0.1, y1 = y - 0.1, len = Math.hypot(SCAF.s, y1 - y0), ang = Math.atan2(y1 - y0, SCAF.s);
      for (const f of [0, 1, 2, 3]) {
        if (f === (b.r & 3)) continue;
        const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][f];
        const ry = dz ? 0 : Math.PI / 2;
        piece(0.05, len, 0.05, 0xb88a1c, dx * h, (y0 + y1) / 2, dz * h, 0, ry, (f % 2 ? 1 : -1) * (Math.PI / 2 - ang));
      }
    }
    // échelle (repère local de la colonne)
    const L = scafLadder({ x: 0, z: 0, r: b.r, lv: b.lv });
    const rx = -L.nz, rz = L.nx; // de côté
    const lx = L.x + L.nx * 0.35, lz = L.z + L.nz * 0.35;
    for (const s of [-0.26, 0.26]) piece(0.05, top + 0.9, 0.05, 0x9aa0a6, lx + rx * s, (top + 0.9) / 2, lz + rz * s);
    for (let y = 0.3; y < top + 0.6; y += 0.3) piece(Math.abs(rx) * 0.52 + 0.03, 0.03, Math.abs(rz) * 0.52 + 0.03, 0xc2c7cc, lx, y, lz);
    return flush();
  }
  // Trappe : cadre rayé, deux vantaux (animés à part), fond noir
  const flapGeo = (() => { piece(TRAP.s / 2 - 0.04, 0.06, TRAP.s - 0.1, 0x6e5434, 0, 0, 0); piece(0.1, 0.07, TRAP.s - 0.3, 0x3b2b18, 0, 0.01, 0); return flush(); })();
  function trapFrame() {
    const h = TRAP.s / 2;
    for (let s = 0; s < 10; s++) {
      const o = -h + 0.1 + s * 0.2, c = s % 2 ? 0x1b1b1b : 0xf2c21b;
      piece(0.2, 0.05, 0.12, c, o, 0.025, -h); piece(0.2, 0.05, 0.12, c, o, 0.025, h);
      piece(0.12, 0.05, 0.2, c, -h, 0.025, o); piece(0.12, 0.05, 0.2, c, h, 0.025, o);
    }
    return flush();
  }
  const trapFrameGeo = trapFrame();
  const pitMat = new THREE.MeshBasicMaterial({ color: 0x020203, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const pitGeo = new THREE.PlaneGeometry(TRAP.s - 0.1, TRAP.s - 0.1).rotateX(-Math.PI / 2);
  // Claymore : boîtier courbe vert olive sur deux pattes, laser rouge
  const clayGeo = (() => {
    piece(0.08, 0.12, 0.05, 0x4b5530, -0.08, 0.13, 0, 0, 0.25, 0);
    piece(0.08, 0.12, 0.05, 0x4b5530, 0.08, 0.13, 0, 0, -0.25, 0);
    piece(0.02, 0.08, 0.02, 0x222222, -0.07, 0.04, 0.01, 0.2, 0, 0);
    piece(0.02, 0.08, 0.02, 0x222222, 0.07, 0.04, 0.01, 0.2, 0, 0);
    piece(0.012, 0.012, 0.012, 0xff2020, 0, 0.21, -0.03);
    return flush();
  })();
  const laserMat = new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const laserGeo = new THREE.PlaneGeometry(0.012, CLAY.range).rotateX(-Math.PI / 2).translate(0, 0.16, -CLAY.range / 2);

  // --- Synchronisation avec l'instantané `zb` --------------------------------------
  const live = new Map(); // id → { key, obj, boxes, ladder, flaps }
  let ladderKey = '';
  function clear(id) {
    const o = live.get(id);
    if (!o) return;
    ctx.scene.remove(o.obj);
    for (const b of o.boxes) ctx.colliders.remove?.(b);
    if (o.obj.userData.ownGeo) o.obj.userData.ownGeo.dispose();
    live.delete(id);
  }
  function sync() {
    const list = on() || (ctx.inHiFi && snap()?.mode === 'zombie') ? snap()?.zb ?? [] : [];
    const seen = new Set();
    for (const [id, k, x, z, r, lv, st] of list) {
      seen.add(id);
      const key = `${k}|${lv}`;
      let o = live.get(id);
      if (o && o.key !== key) { clear(id); o = null; }
      if (!o) {
        const b = { id, k, x, z, r, lv };
        const obj = new THREE.Group();
        obj.position.set(OX + x, 0, z);
        o = { key, obj, boxes: [], ladder: null };
        if (k === 'echaf') {
          const geo = scafMesh(b);
          const m = new THREE.Mesh(geo, vmat);
          m.castShadow = true; m.receiveShadow = true;
          obj.add(m);
          obj.userData.ownGeo = geo;
          for (const bx of scafBoxes(b)) {
            const c = { minX: OX + bx.x0, maxX: OX + bx.x1, minY: bx.y0, maxY: bx.y1, minZ: bx.z0, maxZ: bx.z1, metal: true };
            ctx.colliders.push(c);
            o.boxes.push(c);
          }
          const L = scafLadder(b);
          const sx = Math.abs(L.nx) > 0.5;
          o.ladder = {
            x0: OX + L.x - (sx ? 0.45 : 0.45), x1: OX + L.x + 0.45, z0: L.z - 0.45, z1: L.z + 0.45,
            y0: 0, y1: L.top, nx: L.nx, nz: L.nz,
          };
        } else if (k === 'trappe') {
          obj.add(new THREE.Mesh(trapFrameGeo, vmat));
          const pit = new THREE.Mesh(pitGeo, pitMat);
          pit.position.y = 0.06;
          pit.visible = false;
          obj.add(pit);
          const flaps = [-1, 1].map((s) => {
            const pivot = new THREE.Group();
            pivot.position.set(s * (TRAP.s / 2 - 0.05), 0.06, 0);
            const f = new THREE.Mesh(flapGeo, vmat);
            f.position.x = -s * (TRAP.s / 4 - 0.02);
            pivot.add(f);
            obj.add(pivot);
            return { pivot, s };
          });
          o.flaps = flaps; o.pit = pit; o.open = 0;
        } else {
          obj.add(new THREE.Mesh(clayGeo, vmat));
          const laser = new THREE.Mesh(laserGeo, laserMat);
          laser.userData.noShadow = true;
          obj.add(laser);
          obj.rotation.y = r;
        }
        ctx.scene.add(obj);
        live.set(id, o);
      }
      if (o.flaps) o.target = st === 1 ? 1 : 0;
    }
    for (const id of [...live.keys()]) if (!seen.has(id)) clear(id);
    // échelles : celles des tours (fobUi.js) + celles des échafaudages
    const lad = [...live.values()].filter((o) => o.ladder).map((o) => o.ladder);
    const key = lad.map((l) => `${l.x0},${l.z0},${l.y1}`).join(';');
    if (key !== ladderKey) {
      ladderKey = key;
      controls.setLadders([...(ctx.staticLadders ?? []), ...lad]);
    }
  }

  // --- Mode construction ------------------------------------------------------------
  let plan = null; // 'echaf' | 'trappe' | 'clay' | null
  let side = -1;   // côté de l'échelle forcé à la molette (-1 = face au joueur)
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x4dff7a, transparent: true, opacity: 0.28, depthWrite: false });
  const ghostEdge = new THREE.LineBasicMaterial({ color: 0x4dff7a, transparent: true, opacity: 0.9 });
  const ghost = new THREE.Group();
  const gBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), ghostMat);
  const gEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), ghostEdge);
  const gLad = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.9), ghostMat);
  ghost.add(gBox, gEdges, gLad);
  ghost.visible = false;
  ghost.traverse((o) => { o.userData.noShadow = true; });
  ctx.scene.add(ghost);
  let target = null; // { k, x, z, r, ok, why }
  function builds() {
    return (snap()?.zb ?? []).map(([id, k, x, z, r, lv]) => ({ id, k, x, z, r, lv }));
  }
  function computeTarget() {
    const p = controls.position, yaw = controls.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const dist = plan === 'echaf' ? 3.2 : plan === 'trappe' ? 2.6 : 1.4;
    const x = snapBuild(p.x - OX + fx * dist), z = snapBuild(p.z + fz * dist);
    let r;
    if (plan === 'clay') r = Math.round(yaw * 100) / 100;
    else if (side >= 0) r = side;
    else r = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 2 : 0) : (fz > 0 ? 3 : 1); // l'échelle face au joueur
    const res = canPlace(plan, x, z, r, builds());
    const cost = BUILDS[plan].cost;
    target = { k: plan, x, z, r, ok: res.ok && mats() >= cost, why: !res.ok ? res.why : mats() < cost ? `il faut ${cost} 🪵` : '', stack: res.stack };
  }
  function drawGhost() {
    if (!plan || !on()) { ghost.visible = false; return; }
    computeTarget();
    const t = target;
    ghost.visible = true;
    const col = t.ok ? 0x4dff7a : 0xff4a3d;
    ghostMat.color.setHex(col); ghostEdge.color.setHex(col);
    let x = t.x, z = t.z;
    if (t.k === 'echaf') {
      if (t.stack) { x = t.stack.x; z = t.stack.z; }
      const lv = t.stack ? t.stack.lv + 1 : 1, y0 = t.stack ? scafTop(t.stack.lv) : 0, top = scafTop(lv);
      gBox.scale.set(SCAF.s, top - y0, SCAF.s); gBox.position.set(0, (top + y0) / 2, 0);
      const L = scafLadder({ x: 0, z: 0, r: t.stack ? t.stack.r : t.r, lv });
      gLad.visible = true; gLad.position.set(L.x, 0.05, L.z);
    } else if (t.k === 'trappe') {
      gBox.scale.set(TRAP.s, 0.08, TRAP.s); gBox.position.set(0, 0.04, 0); gLad.visible = false;
    } else {
      gBox.scale.set(0.3, 0.25, 0.12); gBox.position.set(0, 0.12, 0); gLad.visible = false;
    }
    gEdges.scale.copy(gBox.scale); gEdges.position.copy(gBox.position);
    ghost.position.set(OX + x, 0, z);
    ghost.rotation.y = t.k === 'clay' ? t.r : 0;
  }
  function setPlan(p) {
    plan = p;
    state.buildPlan = p; // (la molette tourne alors l'échelle, elle ne change pas d'arme)
    side = -1;
    if (plan) {
      weapon.toggle?.(false);
      const d = BUILDS[plan];
      ui.toast(`${d.emoji} ${d.nom} — ${d.cost} 🪵 · ${d.desc}. Clic ou E : poser · molette : tourner · X : suivant`);
    } else if (!state.weaponEquipped) weapon.toggle?.(true);
    renderHud();
  }
  function cyclePlan() {
    if (!on() || state.arenaOut) { setPlan(null); return; }
    setPlan(plan ? ORDER[ORDER.indexOf(plan) + 1] ?? null : ORDER[0]);
  }
  function place() {
    if (!plan || !target) return false;
    if (!target.ok) { ui.toast(`🚫 ${target.why || 'impossible ici'}`); return true; }
    net.send({ t: 'zbuild', k: target.k, x: target.stack ? target.stack.x : target.x, z: target.stack ? target.stack.z : target.z, r: target.r });
    return true;
  }
  function throwMonkey() {
    if (!on() || state.arenaOut || state.overlayOpen) return;
    if (monkeys() <= 0) { ui.toast(`🐒 Pas de singe : un tous les ${MONKEY.every} zombies éliminés.`); return; }
    nades.throwKind('k');
  }
  // clavier / souris (capture : la touche E ou le clic ne servent qu'à poser)
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target?.tagName === 'INPUT' || state.overlayOpen) return;
    if (e.code === 'KeyX' && ctx.inHiFi) cyclePlan();
    else if (e.code === 'KeyY' && ctx.inHiFi) throwMonkey();
    else if (e.code === 'Escape' && plan) setPlan(null);
    else if (e.code === 'KeyE' && plan && on()) { place(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && plan && on() && state.pointerLocked && !state.overlayOpen) place();
    if (e.button === 2 && plan) setPlan(null);
  });
  window.addEventListener('wheel', (e) => {
    if (!plan || plan === 'clay') return;
    side = ((side < 0 ? (target?.r ?? 0) : side) + (e.deltaY > 0 ? 1 : 3)) % 4;
  });

  // --- HUD : matériaux, singes, plan en cours (+ boutons tactiles) ------------------
  const hud = document.createElement('div');
  hud.id = 'zbuild-hud';
  hud.className = 'hidden';
  hud.innerHTML = `<div class="zb-res"></div>
    <div class="zb-btns"><button type="button" class="zb-build">🔨</button><button type="button" class="zb-monkey">🐒</button>
    <button type="button" class="zb-place hidden">POSER</button><button type="button" class="zb-cancel hidden">✕</button></div>`;
  document.body.appendChild(hud);
  const resEl = hud.querySelector('.zb-res');
  hud.querySelector('.zb-build').onclick = () => cyclePlan();
  hud.querySelector('.zb-monkey').onclick = () => throwMonkey();
  hud.querySelector('.zb-place').onclick = () => place();
  hud.querySelector('.zb-cancel').onclick = () => setPlan(null);
  let hudKey = '';
  function renderHud() {
    const show = on();
    hud.classList.toggle('hidden', !show);
    if (!show) return;
    const key = `${mats()}|${monkeys()}|${plan}`;
    if (key === hudKey) return;
    hudKey = key;
    const d = plan ? BUILDS[plan] : null;
    resEl.innerHTML = `<span>🪵 <b>${mats()}</b></span><span class="${monkeys() ? '' : 'empty'}">🐒 <b>${monkeys()}</b></span>` +
      (d ? `<em>${d.emoji} ${d.nom} · ${d.cost} 🪵</em>` : '<em>X construire · Y singe</em>');
    hud.querySelector('.zb-place').classList.toggle('hidden', !plan);
    hud.querySelector('.zb-cancel').classList.toggle('hidden', !plan);
  }

  // --- Événements ------------------------------------------------------------------------
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    if (msg.k === 'build') {
      const d = BUILDS[msg.b];
      if (msg.id === getMyId()) { audio.plank?.(true, 1); setTimeout(() => audio.plank?.(true, 0.8), 140); }
      else match.feed(`${d?.emoji ?? '🔨'} ${esc(msg.name)} construit : ${d?.nom ?? msg.b}${msg.b === 'echaf' && msg.lv > 1 ? ` (étage ${msg.lv})` : ''}`);
    } else if (msg.k === 'buildko') {
      ui.toast(`🚫 ${msg.why}`);
    } else if (msg.k === 'trap') {
      const o = live.get(msg.id);
      if (o) { o.target = 1; const p = o.obj.position; if (Math.hypot(p.x - controls.position.x, p.z - controls.position.z) < 30) audio.plank?.(false, 0.9); }
    } else if (msg.k === 'singe' && msg.id === getMyId()) {
      match.banner(`<small>${MONKEY.every} zombies de plus au tapis</small>🐒 Singe à cymbales<small>Y (ou 🐒) : il les attire tous, puis il saute au bout de ${MONKEY.fuse} s</small>`, 3200);
      audio.reward?.();
    }
  });

  ctx.updatables.push((dt) => {
    if (plan && !on()) setPlan(null);
    sync();
    drawGhost();
    renderHud();
    for (const o of live.values()) {
      if (!o.flaps) continue;
      o.open += ((o.target ?? 0) - o.open) * Math.min(1, dt * 10);
      for (const f of o.flaps) f.pivot.rotation.z = f.s * o.open * 1.55;
      o.pit.visible = o.open > 0.05;
    }
    laserMat.opacity = 0.35 + 0.25 * Math.abs(Math.sin(performance.now() / 160));
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
