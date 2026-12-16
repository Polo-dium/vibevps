import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { WEAPONS, WEAPON_IDS } from '../player/weapon.js';
import { buildWeaponModel } from '../player/weaponModels.js';
import { bakeByMaterial } from './arenaFob.js';
import { detail } from '../render/detail.js';
import { ARENA, arenaBoxes, ZWALL, ZPOTS, ZPERK_BIT, ZDOWN, ZFOUR, ZMODS } from '../../../shared/arena-layout.js';

// MODE ZOMBIES — ÉCONOMIE ET RELÈVE (côté client ; règles : server/src/arena.js)
//  - ARMES AU MUR : panneau de bois adossé à un obstacle, la vraie arme posée
//    dessus, prix en dessous. E = l'acheter (à toi jusqu'à ta mort), la
//    racheter = munitions pleines à moitié prix.
//  - POTS : quatre comptoirs à « pot lyonnais » géant (la bouteille de 46 cl
//    à cul épais), un atout chacun, perdus quand on tombe :
//    Brouilly (coups encaissés ÷ 2), Beaujolais (rechargement ×0,6), Mâcon
//    (cadence ×1,3), Saint-Joseph (relève ×2, seul : se relève une fois).
//  - À TERRE : à zéro, s'il reste un coéquipier debout, on tombe 25 s (on
//    rampe, on peut encore tirer) ; E près de lui = le relever en 3,5 s.
// Tout le décor tient en quelques draw calls (géométrie fusionnée en couleurs
// de sommets + un atlas d'étiquettes) et n'est montré qu'en mode zombies.

const OX = ARENA.OFFSET;
const POT_BY_KEY = Object.fromEntries(ZPOTS.map((p) => [p.k, p]));

// Le panneau regarde à l'opposé de l'obstacle le plus proche
function facing(x, z) {
  let best = null, bd = 1e9;
  for (const b of arenaBoxes()) {
    if (b.y0 > 2 || b.y1 < 0.5) continue;
    const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1));
    const d = Math.hypot(x - cx, z - cz);
    if (d < bd && d > 1e-3) { bd = d; best = [(x - cx) / d, (z - cz) / d]; }
  }
  return best ?? [0, 1];
}

// Atlas des étiquettes : 4 × 4 cases de 256 × 128
function labelAtlas(entries) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  entries.forEach((e, i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 128;
    g.fillStyle = '#0d0f12';
    g.fillRect(x + 4, y + 4, 248, 120);
    g.strokeStyle = e.color; g.lineWidth = 6;
    g.strokeRect(x + 8, y + 8, 240, 112);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = e.color; g.shadowBlur = 14;
    g.fillStyle = '#ffffff';
    g.font = '700 30px Arial';
    g.fillText(e.title, x + 128, y + 44, 228);
    g.font = '900 36px Arial';
    g.fillStyle = e.color;
    g.fillText(e.price, x + 128, y + 90, 228);
    g.shadowBlur = 0;
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createZPots(ctx, { net, ui, controls, match, weapon, audio, remotes, getMyId }) {
  const snap = () => match.snap;
  const on = () => Boolean(ctx.inHiFi && snap()?.mode === 'zombie');
  const myRow = () => snap()?.b?.find((r) => r[0] === getMyId());
  const myPts = () => myRow()?.[7] ?? 0;
  const myBits = () => myRow()?.[13] ?? 0;
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

  const root = new THREE.Group();
  root.visible = false;
  ctx.scene.add(root);
  const geos = [];
  const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  const colorize = (geo, c) => {
    const col = new THREE.Color(c), n = geo.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (geo.attributes.uv) geo.deleteAttribute('uv');
    return geo.index ? geo.toNonIndexed() : geo;
  };
  // pièce posée dans le repère du panneau (u = le long, w = vers le joueur)
  const glowGeos = []; // pièces lumineuses (néons) : matériau émissif des pots
  const put = (geo, c, frame, u, y, w, ry = 0, list = geos) => {
    const [x, z, tx, tz, nx, nz, yaw] = frame;
    v.set(x + tx * u + nx * w, y, z + tz * u + nz * w);
    tmp.compose(v, q.setFromEuler(e3.set(0, yaw + ry, 0)), s1);
    list.push(colorize(geo, c).applyMatrix4(tmp));
  };
  const frameOf = (x, z) => {
    const [nx, nz] = facing(x, z);
    return [OX + x, z, nz, -nx, nx, nz, Math.atan2(nx, nz)]; // tangente = normale tournée d'un quart
  };

  // --- Étiquettes (atlas) ------------------------------------------------------------
  const labels = [
    ...ZWALL.map(([, , id, cost]) => ({ title: `${WEAPONS[id]?.nom ?? id}`, price: `${cost} pts`, color: '#7fe8ff' })),
    ...ZPOTS.map((p) => ({ title: `${p.emoji} ${p.nom}`, price: `${p.cost} pts`, color: hex(p.color) })),
    { title: '🔥 Four de la Mère Brazier', price: `${ZFOUR.cost} pts`, color: '#ff8a3a' },
  ];
  const atlas = labelAtlas(labels);
  const labelGeos = [];
  const addLabel = (i, frame, u, y, w, wd, ht) => {
    const g = new THREE.PlaneGeometry(wd, ht);
    const uv = g.attributes.uv;
    const cx = (i % 4) / 4, cy = 1 - (Math.floor(i / 4) + 1) / 4;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, cx + uv.getX(k) / 4, cy + uv.getY(k) / 4);
    const [x, z, tx, tz, nx, nz, yaw] = frame;
    v.set(x + tx * u + nx * w, y, z + tz * u + nz * w);
    g.applyMatrix4(tmp.compose(v, q.setFromEuler(e3.set(0, yaw, 0)), s1));
    labelGeos.push(g);
  };

  // --- Armes au mur ------------------------------------------------------------------
  const weaponRoots = [];
  const wallFrames = ZWALL.map(([x, z, id], i) => {
    const f = frameOf(x, z);
    // panneau de planches sur deux montants, cadre sombre
    put(new THREE.BoxGeometry(1.7, 0.95, 0.06), 0xa47a50, f, 0, 1.45, 0);
    for (let k = 0; k < 4; k++) put(new THREE.BoxGeometry(1.7, 0.012, 0.065), 0x5e4127, f, 0, 1.06 + k * 0.24, 0.001);
    // cadre néon cyan (on repère les armes de loin, de nuit)
    for (const yy of [0.97, 1.93]) put(new THREE.BoxGeometry(1.74, 0.025, 0.02), 0x37c8ff, f, 0, yy, 0.04, 0, glowGeos);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.025, 0.98, 0.02), 0x37c8ff, f, s * 0.86, 1.45, 0.04, 0, glowGeos);
    for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.1, 2.0, 0.1), 0x2a1d12, f, s * 0.82, 1.0, -0.06);
    put(new THREE.BoxGeometry(1.78, 0.06, 0.09), 0x2a1d12, f, 0, 1.95, 0.0);
    // contour à la craie de l'arme (le « dessin » du mur des jeux de zombies)
    put(new THREE.BoxGeometry(1.5, 0.02, 0.01), 0xe8e2d0, f, 0, 1.12, 0.035);
    addLabel(i, f, 0, 0.62, 0.07, 0.9, 0.45);
    if (detail.level !== 'bas') {
      const m = buildWeaponModel(id);
      const bb = new THREE.Box3().setFromObject(m);
      const size = bb.getSize(new THREE.Vector3());
      const k = Math.min(1.4 / Math.max(0.01, size.z), 0.6 / Math.max(0.01, size.y), 1.3);
      m.scale.setScalar(k);
      const c = bb.getCenter(new THREE.Vector3()).multiplyScalar(k);
      // l'arme se pose de profil sur le panneau : son long axe (z) le long de
      // la tangente, son flanc (+x) vers le joueur
      const holder = new THREE.Group();
      holder.position.set(f[0] + f[4] * 0.07, 1.48, f[1] + f[5] * 0.07);
      holder.rotation.y = Math.atan2(-f[5], f[4]);
      m.position.set(-c.x, -c.y, -c.z);
      holder.add(m);
      root.add(holder);
      weaponRoots.push(holder);
    }
    return f;
  });

  // --- Pots ----------------------------------------------------------------------------
  // profil du pot lyonnais (rayon, hauteur), cul épais et goulot court, ×4
  const potProfile = [[0, 0], [0.33, 0], [0.34, 0.12], [0.34, 1.1], [0.3, 1.24], [0.14, 1.38], [0.12, 1.6], [0.14, 1.64], [0, 1.64]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const potGlassGeos = [], potFrames = [];
  ZPOTS.forEach((pot, i) => {
    const f = frameOf(pot.x, pot.z);
    potFrames.push(f);
    // comptoir de zinc sur un pied de bois
    put(new THREE.BoxGeometry(1.4, 1.0, 0.7), 0x4a3324, f, 0, 0.5, 0);
    put(new THREE.BoxGeometry(1.5, 0.06, 0.8), 0xa9b0b4, f, 0, 1.03, 0);
    put(new THREE.BoxGeometry(1.4, 0.09, 0.02), pot.color, f, 0, 0.88, 0.36, 0, glowGeos); // liseré néon
    // le pot géant
    const [x, z, , , nx, nz] = f;
    const lathe = new THREE.LatheGeometry(potProfile, 18);
    lathe.applyMatrix4(tmp.makeTranslation(x - nx * 0.05, 1.06, z - nz * 0.05));
    const col = new THREE.Color(pot.color).multiplyScalar(0.55);
    const glass = colorize(lathe, col);
    // étiquette blanche du pot et capsule
    const band = colorize(new THREE.CylinderGeometry(0.345, 0.345, 0.34, 18, 1, true), 0xf2ead8);
    band.applyMatrix4(tmp.makeTranslation(x - nx * 0.05, 1.06 + 0.62, z - nz * 0.05));
    const cap = colorize(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 14), 0xc9a43a);
    cap.applyMatrix4(tmp.makeTranslation(x - nx * 0.05, 1.06 + 1.66, z - nz * 0.05));
    potGlassGeos.push(glass, band, cap);
    addLabel(ZWALL.length + i, f, 0, 0.55, 0.36, 0.9, 0.45);
  });

  // --- Le four de la Mère Brazier (four à pain de briques, gueule qui rougeoie) ---
  const fourFrame = frameOf(ZFOUR.x, ZFOUR.z);
  {
    const f = fourFrame;
    put(new THREE.BoxGeometry(2.4, 0.9, 2.0), 0x6e5a48, f, 0, 0.45, -0.3); // socle de pierre
    const dome = new THREE.SphereGeometry(1.05, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    dome.scale(1.1, 0.9, 0.95);
    put(dome, 0x9c4a2e, f, 0, 0.9, -0.35);
    put(new THREE.BoxGeometry(0.34, 1.3, 0.34), 0x7d3a24, f, 0.55, 1.95, -0.75); // cheminée
    put(new THREE.BoxGeometry(1.3, 0.1, 0.12), 0x3a2a20, f, 0, 0.95, 0.66); // linteau de la gueule
    // gueule et braises : pièces lumineuses
    put(new THREE.CircleGeometry(0.42, 16, 0, Math.PI), 0xff6a1a, f, 0, 0.92, 0.67, 0, glowGeos);
    for (let k = 0; k < 7; k++) put(new THREE.SphereGeometry(0.07, 6, 4), k % 2 ? 0xffb03a : 0xff3a10, f, -0.3 + k * 0.1, 0.95, 0.55 - (k % 3) * 0.06, 0, glowGeos);
    addLabel(ZWALL.length + ZPOTS.length, f, 0, 0.5, 0.71, 0.9, 0.45);
  }

  const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const decor = new THREE.Mesh(mergeGeometries(geos), vmat);
  decor.castShadow = true; decor.receiveShadow = true;
  decor.name = 'zombies-economie';
  const glassMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x222222 });
  const glowK = { value: 1 };
  glassMat.onBeforeCompile = (sh) => {
    // le verre luit de sa propre couleur la nuit (néon de l'arène) ; le four
    // flamboie quand il gratine une arme (glowK)
    sh.uniforms.uGlowK = glowK;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlowK;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = diffuseColor.rgb * 0.9 * uGlowK;');
  };
  const pots = new THREE.Mesh(mergeGeometries([...potGlassGeos, ...glowGeos]), glassMat);
  pots.name = 'zombies-pots';
  const labelMesh = new THREE.Mesh(mergeGeometries(labelGeos), new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false }));
  labelMesh.userData.noShadow = true;
  root.add(decor, pots, labelMesh);
  if (weaponRoots.length) {
    for (const m of bakeByMaterial(weaponRoots)) {
      m.material = m.material.clone();
      if (m.material.emissive && m.material.color) m.material.emissive.copy(m.material.color).multiplyScalar(0.6);
      m.userData.noShadow = true;
      m.name = 'zombies-armes-mur';
      root.add(m);
    }
    for (const w of weaponRoots) w.removeFromParent();
  }

  // --- Interactions -------------------------------------------------------------------
  const buyAt = { t: 0 };
  const buy = (k, i) => {
    const now = performance.now();
    if (now - buyAt.t < 900) return;
    buyAt.t = now;
    net.send({ t: 'zbuy', k, i });
  };
  const alive = () => on() && !state.arenaOut && !state.zDown;
  ZWALL.forEach(([, , id, cost], i) => {
    const f = wallFrames[i];
    ctx.interactables.push({
      x: f[0] + f[4] * 0.9, z: f[1] + f[5] * 0.9, r: ZDOWN.reach2, y1: 1.5,
      when: alive,
      get label() {
        const w = WEAPONS[id];
        const mine = match.ownsSpecial?.(id);
        const price = mine ? Math.round(cost / 2) : cost;
        const verb = mine ? 'Munitions' : `${w?.emoji ?? '🔫'} ${w?.nom ?? id}`;
        return myPts() >= price ? `E — ${verb} (${price} pts)` : `${verb} — ${price} pts (tu en as ${myPts()})`;
      },
      action: () => buy('w', i),
    });
  });
  ZPOTS.forEach((pot, i) => {
    const f = potFrames[i];
    ctx.interactables.push({
      x: f[0] + f[4] * 0.9, z: f[1] + f[5] * 0.9, r: ZDOWN.reach2, y1: 1.5,
      when: alive,
      get label() {
        if (myBits() & ZPERK_BIT[pot.k]) return `${pot.emoji} ${pot.nom} — déjà bu (${pot.fx})`;
        return myPts() >= pot.cost ? `${pot.emoji} E — ${pot.nom} (${pot.cost} pts) : ${pot.fx}` : `${pot.emoji} ${pot.nom} — ${pot.cost} pts (tu en as ${myPts()})`;
      },
      action: () => buy('p', i),
    });
  });

  const myPap = () => {
    const bits = myRow()?.[14] ?? 0;
    return WEAPON_IDS.filter((id, c) => bits & (1 << (c + 1))); // (codes d'arme : rang + 1, 0 = rien)
  };
  ctx.interactables.push({
    x: fourFrame[0] + fourFrame[4] * 1.1, z: fourFrame[1] + fourFrame[5] * 1.1, r: ZDOWN.reach2 + 0.4, y1: 1.5,
    when: alive,
    get label() {
      const id = weapon.id, w = WEAPONS[id];
      if (!id || !w || w.melee) return '🔥 Four de la Mère Brazier — sors une arme à feu pour la gratiner';
      if (myPap().includes(id)) return `🔥 Ton ${w.nom} est déjà gratiné`;
      return myPts() >= ZFOUR.cost ? `🔥 E — Gratiner ton ${w.nom} (${ZFOUR.cost} pts) : dégâts ×2, chargeur ×1,5` : `🔥 Four de la Mère Brazier — ${ZFOUR.cost} pts (tu en as ${myPts()})`;
    },
    action: () => { if (weapon.id && !WEAPONS[weapon.id]?.melee) buy('f', 0); },
  });

  // --- Relève d'un coéquipier à terre ------------------------------------------------
  const downs = () => (on() ? snap()?.zdn ?? [] : []);
  let reviving = null; // { id, until, last, t0 }
  const nearestDown = () => {
    const me = controls.position;
    let best = null, bd = ZDOWN.reach;
    for (const [id] of downs()) {
      if (id === getMyId()) continue;
      const p = remotes.getPos(id);
      if (!p) continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < bd) { bd = d; best = { id, p }; }
    }
    return best;
  };
  const reviveIt = {
    r: ZDOWN.reach,
    get x() { return nearestDown()?.p.x ?? 1e9; },
    get z() { return nearestDown()?.p.z ?? 1e9; },
    when: () => alive() && Boolean(nearestDown()) && !reviving,
    get label() {
      const d = nearestDown();
      const name = snap()?.b?.find((r) => r[0] === d?.id)?.[1] ?? 'ton pote';
      return `🆘 E — Relever ${name}`;
    },
    action: () => {
      const d = nearestDown();
      if (!d) return;
      const fast = myBits() & ZPERK_BIT.stjo;
      reviving = { id: d.id, t0: performance.now(), last: 0, dur: ZDOWN.revive / (fast ? 2 : 1) };
    },
  };
  ctx.interactables.push(reviveIt);

  // --- HUD -------------------------------------------------------------------------
  const perkEl = document.createElement('div');
  perkEl.id = 'zperks';
  document.body.appendChild(perkEl);
  const downEl = document.createElement('div');
  downEl.id = 'zdown';
  downEl.innerHTML = '<div class="zd-t">À TERRE</div><div class="zd-s"></div><div class="zd-bar"><i></i></div>';
  downEl.style.display = 'none'; // (masqué dès la création : il s'affichait sur l'écran de chargement)
  document.body.appendChild(downEl);
  const revEl = document.createElement('div');
  revEl.id = 'zrevive';
  revEl.innerHTML = '<div class="zr-t">Relève…</div><div class="zd-bar"><i></i></div>';
  revEl.style.display = 'none';
  document.body.appendChild(revEl);
  let downUntil = 0, downAt = 0, downSelf = false, lastBits = -1, lastPap = '', fourBurst = 0, modShown = null;
  // SOIRÉE DU JOUR : annoncée à la 1re vague (et à l'entrée en cours de partie)
  const modDef = () => ZMODS.find((m) => m.k === snap()?.zm) ?? null;
  function showMod() {
    const m = modDef();
    if (!m || m.k === 'classique') return;
    match.banner(`<small>soirée du jour</small>${m.emoji} ${esc(m.nom)}<small>${esc(m.fx)}</small>`, 3600);
  }

  // marqueurs 🆘 au-dessus des coéquipiers à terre (sprites recyclés)
  const sosTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,40,40,0.25)';
    g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.font = '80px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('🆘', 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const sos = [];
  function syncSos(t) {
    const list = downs().filter(([id]) => id !== getMyId());
    while (sos.length < list.length) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sosTex, depthTest: false, transparent: true }));
      s.renderOrder = 10;
      ctx.scene.add(s);
      sos.push(s);
    }
    sos.forEach((s, i) => {
      const row = list[i];
      const p = row && remotes.getPos(row[0]);
      s.visible = Boolean(p);
      if (!p) return;
      const d = Math.hypot(p.x - controls.position.x, p.z - controls.position.z);
      s.position.set(p.x, p.y + 1.6 + Math.sin(t * 3 + i) * 0.08, p.z);
      s.scale.setScalar(0.6 + Math.min(1.4, d * 0.04));
    });
  }

  // --- Événements ------------------------------------------------------------------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  net.on('aevt', (msg) => {
    if (!ctx.inHiFi) return;
    const me = msg.id === getMyId();
    if (msg.k === 'zbuy') {
      const w = WEAPONS[msg.w];
      if (me) {
        if (msg.refill) weapon.give(msg.w);
        else match.giveSpecial(msg.w);
        match.banner(`<small>${msg.refill ? 'munitions' : 'arme du mur'}</small>${w?.emoji ?? '🔫'} ${esc(w?.nom ?? msg.w)}<small>−${msg.cost} pts</small>`, 1800);
        audio.reward?.();
      } else if (!msg.refill) match.feed(`🔫 ${esc(msg.name)} décroche ${esc(w?.nom ?? msg.w)} du mur`);
    } else if (msg.k === 'zpot') {
      const pot = POT_BY_KEY[msg.p];
      if (me) {
        match.banner(`<small>${esc(pot?.fx ?? '')}</small>${pot?.emoji ?? '🍷'} ${esc(pot?.nom ?? msg.p)}<small>à la tienne, gone</small>`, 2200);
        audio.powerUp?.();
      } else match.feed(`${pot?.emoji ?? '🍷'} ${esc(msg.name)} s'enfile un ${esc(pot?.nom ?? msg.p)}`);
    } else if (msg.k === 'zfour') {
      const w = WEAPONS[WEAPON_IDS[msg.w - 1]];
      fourBurst = performance.now();
      if (me) {
        match.banner(`<small>four de la Mère Brazier</small>🔥 ${esc(w?.nom ?? '')} gratiné<small>dégâts ×2, chargeur ×1,5 — jusqu’à ta mort</small>`, 2400);
        audio.explosion?.();
        audio.reward?.();
      } else match.feed(`🔥 ${esc(msg.name)} gratine son ${esc(w?.nom ?? 'arme')}`);
    } else if (msg.k === 'zwave' && msg.n === 1) {
      showMod();
    } else if (msg.k === 'zdown') {
      if (me) {
        state.zDown = true;
        downUntil = performance.now() + (msg.ms ?? ZDOWN.bleed);
        downSelf = Boolean(msg.self);
        downAt = performance.now();
        reviving = null;
        audio.scream?.(0.6, 2);
      } else {
        match.feed(`🆘 ${esc(msg.name)} est à terre — relève-le !`);
        audio.announce?.(`${msg.name} est à terre`);
      }
    } else if (msg.k === 'zup') {
      if (me) {
        state.zDown = false;
        match.banner(`<small>${msg.byName ? `relevé par ${esc(msg.byName)}` : 'le Saint-Joseph a fait effet'}</small>Debout !<small>tes pots sont perdus</small>`, 2200);
      } else match.feed(`🙌 ${esc(msg.byName ?? msg.name)} relève ${esc(msg.name)}`);
      if (msg.by === getMyId()) { ui.scorePop?.('Relève', 100); audio.reward?.(); }
      if (reviving?.id === msg.id) reviving = null;
    }
  });
  net.on('death', (msg) => { if (msg.id === getMyId()) { state.zDown = false; reviving = null; } });

  // collisions du décor (joueur seulement, montées en mode zombies) : socle
  // du four, comptoirs des pots
  const solid = [];
  const box = (cx, cz, hw, hd, h) => solid.push({ minX: cx - hw, maxX: cx + hw, minY: 0, maxY: h, minZ: cz - hd, maxZ: cz + hd });
  { const [x, z, , , nx, nz] = fourFrame; box(x - nx * 0.3, z - nz * 0.3, 1.15, 1.15, 1.9); }
  for (const [x, z] of potFrames) box(x, z, 0.65, 0.65, 1.1);
  let solidOn = false;
  ctx.updatables.push(() => {
    const t = performance.now() / 1000, now = performance.now();
    const active = on();
    root.visible = active;
    if (active !== solidOn) {
      solidOn = active;
      if (active) ctx.colliders.push(...solid);
      else for (const c of solid) { const i = ctx.colliders.indexOf(c); if (i >= 0) ctx.colliders.splice(i, 1); }
    }
    if (!active && state.zDown) state.zDown = false;
    // pots → arme en main (Beaujolais : rechargement, Mâcon : cadence)
    const bits = active ? myBits() : 0;
    if (bits !== lastBits) {
      lastBits = bits;
      weapon.setZPerks?.({ reload: bits & ZPERK_BIT.beaujo ? 0.6 : 1, fire: bits & ZPERK_BIT.macon ? 0.77 : 1 });
      perkEl.innerHTML = ZPOTS.filter((p) => bits & ZPERK_BIT[p.k]).map((p) => `<span style="--c:${hex(p.color)}" title="${esc(p.nom)}">${p.emoji}</span>`).join('');
    }
    perkEl.style.display = active && bits ? '' : 'none';
    const pap = active ? myPap() : [];
    if (pap.join() !== lastPap) { lastPap = pap.join(); weapon.setZUpgrades?.(pap); }
    ctx.arenaFogMul = active && snap()?.zm === 'brouillard' ? 2.6 : 1;
    if (active && snap()?.zm && modShown !== snap().zm) { modShown = snap().zm; if (snap().st === 'play' && (snap().zw?.n ?? 0) > 1) showMod(); }
    if (!active) modShown = null;
    glowK.value = 1 + Math.max(0, 1 - (now - fourBurst) / 1200) * 2;
    // à terre : compte à rebours
    downEl.style.display = active && state.zDown ? '' : 'none';
    if (active && state.zDown) {
      const left = Math.max(0, downUntil - now);
      const mine = downs().find((r) => r[0] === getMyId());
      downEl.querySelector('.zd-s').textContent = downSelf ? 'le Saint-Joseph te remet debout…' : mine?.[2] > 0 ? 'on te relève, tiens bon !' : `${Math.ceil(left / 1000)} s — un gone doit te relever (tu peux encore tirer)`;
      const pct = downSelf ? Math.min(100, ((now - downAt) / ZDOWN.self) * 100) : mine?.[2] > 0 ? mine[2] : (left / ZDOWN.bleed) * 100;
      downEl.querySelector('i').style.width = `${pct.toFixed(1)}%`;
    }
    // relève en cours : on s'accroche tant qu'on reste près de lui
    if (reviving) {
      const p = remotes.getPos(reviving.id);
      const me = controls.position;
      const still = p && downs().some((r) => r[0] === reviving.id) && Math.hypot(p.x - me.x, p.z - me.z) < ZDOWN.reach && alive();
      if (!still || now - reviving.t0 > reviving.dur * 1.6) reviving = null;
      else if (now - reviving.last > 240) { reviving.last = now; net.send({ t: 'zrevive', id: reviving.id }); }
    }
    revEl.style.display = reviving ? '' : 'none';
    if (reviving) revEl.querySelector('i').style.width = `${Math.min(100, ((now - reviving.t0) / reviving.dur) * 100).toFixed(1)}%`;
    syncSos(t);
    for (const s of sos) if (!active) s.visible = false;
  });
  return { get reviving() { return Boolean(reviving); } };
}
