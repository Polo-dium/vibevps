// VTT DANS LA VILLE (22/12/2026, retour de Polo sur l'ancienne « Avalanche Cup » :
// « ça fait mini-jeu… au lieu d'un jeu intégré à la ville, où on voit la ville
// depuis la descente et où les autres peuvent nous voir »). Fini la scène à part :
// on enfourche un vélo au départ, le chrono part au GO, on descend le VRAI relief.
//   LA SARRA        piste de terre terrassée dans le versant (pisteVtt.js) ;
//   FOURVIÈRE       de l'esplanade à la rue Saint-Jean par la montée des Chazeaux ;
//   LES PENTES      la montée de la Grande-Côte jusqu'aux Terreaux.
// Conduite : vttPhysique.js (on tient le guidon, rien n'est sur un rail). Pendant
// la course : pas de zombies, pas d'arme, jetpack coupé ; les autres voient le
// vélo et le pilote (EQ_VTT, equipement.js).
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { detail } from '../render/detail.js';
import { withMatiere } from '../render/matieres.js';
import { lodInstances } from '../render/instlod.js';
import { EQ_VTT, EQ_COURSE } from '../player/enginCodes.js';
import { touchesXZ } from '../player/colShape.js';
import { skiCollide } from './glisse.js';
import { buildHumanCoarse } from './human.js';
import { DEMI } from './pisteVtt.js';
import { URBAINES } from './tracesVtt.js';
import { nouveauVtt, pasVtt, tomber } from './vttPhysique.js';
import { makeVttModel, poignee, mainsPilote, PEDALES, PILOTE_Z } from './vttModele.js';

// tracé urbain : ligne brisée échantillonnée tous les 50 cm
function trace(pts) {
  const p = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.5));
    for (let k = 0; k < n; k++) p.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  p.push(pts.at(-1));
  const L = (p.length - 1) * 0.5;
  const at = (s) => Math.max(0, Math.min(p.length - 1, Math.round(s * 2)));
  const dir = (s) => { const a = p[Math.max(0, at(s) - 6)], b = p[Math.min(p.length - 1, at(s) + 6)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  return { L, axe: p, cap: (s) => { const [x, z] = dir(s); return Math.atan2(-x, -z); }, point: (s, lat = 0) => { const q = p[at(s)], [x, z] = dir(s); return [q[0] - z * lat, q[1] + x * lat]; } };
}

export const temps = (t) => `${Math.floor(t / 60)}'${(t % 60).toFixed(2).padStart(5, '0')}`;

export function installVtt(ctx, { controls, notify, confetti, submitScore, couperVol, isTouch }) {
  const sol0 = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
  const courses = [];
  if (ctx.pisteVtt) courses.push({ id: 'sarra', nom: 'La Sarra', texte: 'piste de descente', large: DEMI + 0.5, terre: true, T: ctx.pisteVtt, dep: 6, fin: ctx.pisteVtt.L - 6 });
  if (ctx.fourviere) for (const u of URBAINES) { const T = trace(u.pts); courses.push({ ...u, T, dep: 5, fin: T.L - 5 }); }
  if (!courses.length) return null;
  for (const c of courses) {
    c.portes = [];
    const pas = c.terre ? 58 : 62;
    for (let s = c.dep + pas; s < c.fin - 20; s += pas) c.portes.push(s);
    c.cle = `lyon_vtt_${c.id}${c.version ? `_v${c.version}` : ''}`; // (tracé changé = nouveau record)
    try { c.record = JSON.parse(localStorage.getItem(c.cle)); } catch { /* stockage facultatif */ }
  }

  // ------------------------------------------------------------------ décor
  const H = (x, z) => { const g = ctx.solY; ctx.solY = undefined; const y = sol0(x, z); ctx.solY = g; return y; };
  if (ctx.pisteVtt) decorSarra(ctx, ctx.pisteVtt, H);
  sentiers(ctx, courses.filter((c) => !c.terre), H);
  const balises = creerBalises(ctx, H);
  const texte = (lignes, fond) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = fond; g.fillRect(0, 0, 1024, 160);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 92px system-ui, sans-serif'; g.fillText(lignes[0], 512, 92, 980);
    g.font = '700 38px system-ui, sans-serif'; g.fillText(lignes[1], 512, 140, 980);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  };
  const arche = (c, s, coul, lignes) => {
    const [x, z] = c.T.point(s), r = c.large + 0.9, g = new THREE.Group(), pts = [];
    for (let a = 0; a <= 12; a++) { const t = (a / 12) * Math.PI; pts.push(new THREE.Vector3(Math.cos(t) * r, Math.max(0, Math.sin(t)) * 4.4, 0)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.34, 9), new THREE.MeshLambertMaterial({ color: coul }));
    tube.castShadow = true;
    const map = texte(lignes, '#10222d');
    for (const ry of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.25, r * 0.2), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 })); b.position.set(0, 3.55, ry ? -0.03 : 0.03); b.rotation.y = ry; g.add(b); }
    g.add(tube);
    g.position.set(x, H(x, z) - 0.05, z);
    g.rotation.y = c.T.cap(s);
    ctx.scene.add(g);
    for (const q of [-1, 1]) { const [px, pz] = c.T.point(s, q * r); ctx.colliders.push({ minX: px - 0.35, maxX: px + 0.35, minZ: pz - 0.35, maxZ: pz + 0.35, minY: H(px, pz) - 1, maxY: H(px, pz) + 2.2 }); }
  };
  // râtelier : quatre vélos à côté du départ
  const libre = (x, z) => { const y = H(x, z); for (const b of ctx.colliders.nearby?.(x, z, 1) ?? []) if (b.maxY > y + 0.3 && b.minY < y + 1.8 && x > b.minX - 0.7 && x < b.maxX + 0.7 && z > b.minZ - 0.7 && z < b.maxZ + 0.7) return false; return true; };
  courses.forEach((c, ci) => {
    arche(c, c.dep, 0x1f6fd6, ['DÉPART', c.nom.toUpperCase()]);
    arche(c, c.fin, 0xc4161c, ['ARRIVÉE', c.nom.toUpperCase()]);
    let place = null;
    for (const [s, lat] of [[1, 5], [1, -5], [4, 5], [4, -5], [0, 2.6], [0, -2.6], [0, 0]]) { const [x, z] = c.T.point(s, lat); if (!place && libre(x, z)) place = [x, z]; }
    const [rx, rz] = place ?? c.T.point(0), cap = c.T.cap(1);
    for (let k = 0; k < 3; k++) {
      const m = makeVttModel(ci + k), x = rx + Math.cos(cap) * (k - 1) * 0.85, z = rz - Math.sin(cap) * (k - 1) * 0.85;
      m.position.set(x, H(x, z), z); m.rotation.y = cap; m.rotation.z = 0.06;
      ctx.scene.add(m);
    }
    c.rack = [rx, rz];
    ctx.pois?.push({ id: `sarra-${c.id}`, nom: `VTT · ${c.nom}`, emoji: '🚵', x: rx, z: rz });
    // (y : on ne prend pas le départ depuis une tour ou un pont au-dessus)
    const auSol = () => Math.abs((ctx.playerPos?.()?.y ?? 0) - H(rx, rz)) < 4;
    ctx.interactables.push({ x: rx, z: rz, r: 3.4, when: () => !R && peut() && auSol(), label: `E — 🚵 Prendre le départ · ${c.nom}`, action: () => enfourcher(c) });
  });
  // râtelier d'appel en haut, sur l'esplanade de Fourvière : on y passe à pied
  const belv = ctx.pois?.find((p) => p.id === 'belvedere-fourviere'), four = courses.find((c) => c.id === 'fourviere');
  if (belv && four) {
    const x = belv.x - 6, z = belv.z + 14, y = H(x, z), t = texte(['🚵 VTT', 'FOURVIÈRE → SAINT-JEAN'], '#10222d');
    for (let k = 0; k < 2; k++) { const m = makeVttModel(k + 1); m.position.set(x + (k ? 1 : -1) * 0.9, y, z); m.rotation.z = 0.06; ctx.scene.add(m); }
    const p = new THREE.Group(), bois = new THREE.MeshLambertMaterial({ color: 0x6b4a2c });
    for (const q of [-1.3, 1.3]) p.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 7).translate(q, 1.25, 0), bois));
    for (const ry of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.47), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 })); b.position.set(0, 2.2, ry ? -0.06 : 0.06); b.rotation.y = ry; p.add(b); }
    p.position.set(x, y, z - 1.1); ctx.scene.add(p);
    ctx.interactables.push({ x, z, r: 3, when: () => !R && peut() && Math.abs((ctx.playerPos?.()?.y ?? 0) - y) < 4, label: 'E — 🚵 Descendre à Saint-Jean en VTT', action: () => enfourcher(four) });
  }
  // navette : l'ancien panneau de Bellecour reste, il mène au départ de la Sarra
  const station = ctx.pois?.findLast((p) => String(p.id).startsWith('velov-'));
  if (station && ctx.pisteVtt) ctx.interactables.push({ x: station.x - 2.8, z: station.z, r: 2.6, when: () => !R && peut(), label: 'E — 🚵 Navette VTT · descente de la Sarra', action: () => enfourcher(courses[0]) });

  // portes de la course en cours : fanions de part et d'autre du passage
  const fan = (() => {
    const g = new THREE.BufferGeometry(), p = [], add = (geo) => { const q = geo.index ? geo.toNonIndexed() : geo; p.push(...q.attributes.position.array); };
    add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6).translate(0, 1.1, 0));
    add(new THREE.BoxGeometry(0.5, 0.75, 0.04).translate(0.27, 1.75, 0));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    return g;
  })();
  const drapeaux = new THREE.InstancedMesh(fan, new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, emissive: 0x333333 }), 60);
  drapeaux.count = 0; drapeaux.frustumCulled = false; drapeaux.userData.noCull = true; drapeaux.castShadow = true;
  ctx.scene.add(drapeaux);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _un = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
  function poserPortes(c) {
    let n = 0;
    for (const s of c?.portes ?? []) for (const q of [-1, 1]) {
      const [x, z] = c.T.point(s, q * c.large);
      drapeaux.setMatrixAt(n++, _m.compose(_v.set(x, H(x, z), z), _q.setFromAxisAngle(UP, c.T.cap(s) + (q > 0 ? 0 : Math.PI)), _un));
    }
    drapeaux.count = n; drapeaux.instanceMatrix.needsUpdate = true;
    colorer(c, 0);
  }
  function colorer(c, k) {
    (c?.portes ?? []).forEach((_, i) => { _c.set(i < k ? 0x5b6670 : i === k ? 0xb8ff1f : 0xff8a1e); drapeaux.setColorAt(i * 2, _c); drapeaux.setColorAt(i * 2 + 1, _c); });
    if (drapeaux.instanceColor) drapeaux.instanceColor.needsUpdate = true;
  }

  // ------------------------------------------------------------------ pilotage
  let R = null, C = null, rig = null, vue = 'dos', roues = 0, compte = 0, t0 = 0, chrono = 0, porte = 0, sv = 0, penal = 0, inter = [], loin = 0, fini = false, reel = null, msg = '', msgT = 0, hudT = 0, pose = null, coupe = false, recul = 1, marche = 0;
  try { if (localStorage.getItem('lyon_vtt_vue') === 'bord') vue = 'bord'; } catch { /* privé */ }
  const peut = () => !ctx.isDriving?.() && !controls.vehicle && !state.tournage && !state.overlayOpen;
  const hud = document.createElement('div');
  hud.id = 'vtt-hud'; hud.style.display = 'none';
  hud.innerHTML = '<b></b><span></span><button data-r title="Recommencer (R)">↩</button><button data-v title="Changer de vue (H)">📷</button>';
  const annonce = document.createElement('div');
  annonce.id = 'vtt-annonce';
  const css = document.createElement('style');
  css.textContent = `#vtt-hud{position:fixed;left:50%;top:58px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:10px;padding:5px 7px 5px 15px;border-radius:15px;background:rgba(10,20,28,.74);color:#fff;font:600 14px system-ui,sans-serif;white-space:nowrap;font-variant-numeric:tabular-nums}
#vtt-hud b{color:#c3ff27;font-size:19px}#vtt-hud button{pointer-events:auto;border:0;border-radius:10px;background:#28414e;color:#fff;font-size:16px;min-width:38px;height:34px;cursor:pointer}
#vtt-annonce{position:fixed;left:50%;top:27%;transform:translateX(-50%);z-index:29;pointer-events:none;color:#fff;font:900 clamp(26px,6vw,58px) system-ui,sans-serif;text-align:center;text-shadow:0 3px 14px #000a;white-space:pre-line}
body.vtt-drive #tb-jump,body.vtt-drive #tb-spray,body.vtt-drive #tb-crouch,body.vtt-drive #tb-bas,body.vtt-drive #tb-emote,body.vtt-drive #tb-stamp,body.vtt-drive #tb-hold,body.vtt-drive #tb-fire,body.vtt-drive #tb-swap,body.vtt-drive #tb-holster,body.vtt-drive #crosshair,body.vtt-drive #intro-mission,body.vtt-drive #help{visibility:hidden!important;pointer-events:none!important}
.vtt-btn{position:fixed;z-index:24;display:none;align-items:center;justify-content:center;padding:0;border-radius:50%;border:2px solid #5dd6b6;background:rgba(20,28,40,.72);color:#7df5d3;font:700 15px system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
body.vtt-drive .vtt-btn{display:flex}.vtt-btn.on{background:rgba(125,245,211,.35)}
#vtt-ped{border-color:#c3ff27;color:#c3ff27}#vtt-fre{border-color:#ff6b6b;color:#ff8d8d}`;
  document.head.appendChild(css);
  document.body.append(hud, annonce);
  const changerVue = () => { vue = vue === 'dos' ? 'bord' : 'dos'; try { localStorage.setItem('lyon_vtt_vue', vue); } catch { /* privé */ } };
  hud.querySelector('[data-r]').onclick = (e) => { e.stopPropagation(); if (R) partir(); };
  hud.querySelector('[data-v]').onclick = (e) => { e.stopPropagation(); changerVue(); };
  for (const ev of ['touchstart', 'pointerdown', 'mousedown']) hud.addEventListener(ev, (e) => e.stopPropagation());
  addEventListener('keydown', (e) => {
    if (!R || e.repeat || state.overlayOpen || e.target?.matches?.('input,textarea,[contenteditable]')) return;
    const f = { KeyH: changerVue, KeyR: partir }[e.code];
    if (f) { e.stopImmediatePropagation(); e.preventDefault(); f(); }
  }, true);

  // tactile : le joystick dirige ; PÉDALE, FREIN et SAUT à la place des boutons masqués
  const doigt = { ped: 0, fre: 0, sau: 0 };
  let btn = null;
  function boutons() {
    if (!isTouch) return;
    const rect = (id) => { const r = document.querySelector(id)?.getBoundingClientRect(); return r && r.width > 20 ? r : null; };
    const j = rect('#tb-jump'), t = rect('#tb-spray'), u = rect('#tb-use');
    if (!btn) {
      btn = {};
      for (const [k, txt] of [['ped', 'PÉDALE'], ['fre', 'FREIN'], ['sau', 'SAUT']]) {
        const b = document.createElement('button');
        b.id = `vtt-${k}`; b.className = 'vtt-btn'; b.textContent = txt; b.dataset.noi18n = '';
        const pose = (v) => (e) => { e.preventDefault(); e.stopPropagation(); doigt[k] = v; b.classList.toggle('on', !!v); };
        b.addEventListener('touchstart', pose(1), { passive: false });
        b.addEventListener('touchend', pose(0), { passive: false });
        b.addEventListener('touchcancel', pose(0), { passive: false });
        document.body.append(b);
        btn[k] = b;
      }
    }
    const W = innerWidth, Hh = innerHeight, w = j?.width ?? 100;
    const place = (b, x, y, l) => Object.assign(b.style, { left: `${Math.max(4, Math.min(W - l - 4, x))}px`, top: `${Math.max(4, y)}px`, width: `${l}px`, height: `${l}px` });
    const U = u ?? { left: W - 116, top: Hh - 250, width: 100 };
    place(btn.ped, U.left, j?.top ?? Hh - 120, w);
    place(btn.fre, j?.left ?? W - 230, j?.top ?? Hh - 120, w);
    place(btn.sau, t?.left ?? W - 230, t?.top ?? Hh - 240, t?.width ?? w);
  }

  // troncs : grille de tous les arbres, faite au premier départ
  let troncs = null;
  const arbre = (x, z) => {
    if (!troncs) { troncs = new Map(); for (const t of ctx.treeSpots ?? []) { const k = Math.floor(t[0] / 6) * 100003 + Math.floor(t[1] / 6); if (!troncs.has(k)) troncs.set(k, []); troncs.get(k).push(t); } }
    const i = Math.floor(x / 6), j = Math.floor(z / 6);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of troncs.get((i + a) * 100003 + j + b) ?? []) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < 0.55) return t;
    return null;
  };
  const env = {
    H: (x, z) => { const g = ctx.solY; ctx.solY = R.y + 0.4; const y = sol0(x, z); ctx.solY = g; return y; },
    adh: (x, z) => (ctx.pisteVtt?.sur(x, z, 0.4) ? 0.86 : ctx.greenOnRoad?.(x, z) || ctx.pentesCovers?.(x, z) ? 0.93 : (ctx.greenLand ? 0.62 : 0.8)),
    choc: (r, nx, nz) => {
      const v = Math.hypot(r.vx, r.vz);
      let [x, z] = skiCollide(ctx, r, nx, nz, 0.34);
      const t = arbre(x, z);
      if (t && r.y - H(t[0], t[1]) < 4) {
        const d = Math.hypot(x - t[0], z - t[1]) || 1, ux = (x - t[0]) / d, uz = (z - t[1]) / d, vn = r.vx * ux + r.vz * uz;
        x = t[0] + ux * 0.76; z = t[1] + uz * 0.76;
        if (vn < 0) { r.vx -= ux * vn * 1.2; r.vz -= uz * vn * 1.2; }
      }
      if (ctx.waterGuard?.(x, z)) { r.vx *= -0.2; r.vz *= -0.2; x = r.x; z = r.z; }
      const perdu = v - Math.hypot(r.vx, r.vz);
      if (perdu > 6.5) { audio.crash?.(); navigator.vibrate?.(70); tomber(r); } else if (perdu > 2.5) r.choc = 0.7;
      return [x, z];
    },
  };

  const dire = (t, d = 1.4) => { msg = t; msgT = d; annonce.textContent = t; };
  function partir() {
    const [x, z] = C.T.point(C.dep - 3), cap = C.T.cap(C.dep);
    R = nouveauVtt(x, H(x, z), z, cap);
    compte = 3.2; chrono = penal = porte = loin = 0; sv = C.dep - 3; inter = []; fini = false;
    doigt.ped = doigt.fre = doigt.sau = 0;
    reel?.abort?.(); reel = null;
    ctx.courseVtt = true;
    poserPortes(C); balises.poser(C);
    ctx.setLook?.(cap, -0.08);
    pose = null;
  }
  function enfourcher(c) {
    if (R || !peut()) return;
    C = c;
    couperVol?.();
    ctx.rangerArme?.();
    boutons();
    rig ??= makeVttModel(0);
    ctx.scene.add(rig);
    partir();
    ctx.selfBodyLoad?.();
    ctx.rideFollow?.(suivre);
    state.pedalsOnly = isTouch;
    state.pitchMin = -0.9;
    document.body.classList.add('vtt-drive');
    hud.style.display = 'flex';
    notify(isTouch
      ? '🚵 Joystick : guidon. PÉDALE, FREIN, SAUT (appui long = plus haut). Freine AVANT les épingles, appuie-toi sur les virages relevés.'
      : '🚵 Z pédaler · S freiner · Q/D guidon · ESPACE sauter (tenu = plus haut) · R recommencer · H vue · E à l’arrêt : descendre.', 7000);
  }
  function descendre() {
    if (!R) return;
    const { x, z, yaw } = R;
    reel?.abort?.(); reel = null;
    R = null; pose = null;
    ctx.scene.remove(rig);
    ctx.selfPose = null; ctx.armsHold = null; ctx.courseVtt = false;
    state.engin = null; state.pedalsOnly = false; state.pedalsAir = false; state.pitchMin = null;
    document.body.classList.remove('vtt-drive');
    hud.style.display = 'none'; annonce.textContent = '';
    audio.skid?.(0);
    poserPortes(null); balises.poser(null);
    ctx.rideFollow?.(null);
    const px = x + Math.cos(yaw) * 0.9, pz = z - Math.sin(yaw) * 0.9;
    (ctx.rideTick ?? ctx.teleport)?.(px, H(px, pz) + 0.15, pz);
  }
  ctx.abortRides?.push(() => { if (R) descendre(); });
  const sortie = { x: 1e9, z: 1e9, r: 6, label: 'E — Descendre du VTT', when: () => !!R && compte <= 0 && !R.air && Math.hypot(R.vx, R.vz) < 1.2, action: descendre };
  ctx.interactables.push(sortie);

  // caméra, corps et vélo posés au même instant (contrôles, avant le rendu)
  const eu = new THREE.Euler(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  function suivre() {
    if (!R) return null;
    const p = pose ?? { x: R.x, y: R.y, z: R.z, pitch: 0, yaw: R.yaw, roll: 0 };
    rig.position.set(p.x, p.y, p.z);
    rig.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
    rig.userData.braquer(R.air ? R.whip * 0.8 : R.dir * Math.max(0.25, 1 - Math.abs(R.vf) / 11));
    rig.userData.tourner(roues);
    const k = R.air ? R.whip * 0.8 : R.dir * Math.max(0.25, 1 - Math.abs(R.vf) / 11);
    eu.set(p.pitch, p.yaw, p.roll, 'YXZ');
    const L = ctx.lookYaw?.() ?? R.yaw, lx = -Math.sin(L), lz = -Math.cos(L), tas = R.charge * 0.35 + R.choc * 0.16;
    const pied = va.set(0, PEDALES - tas, PILOTE_Z).applyEuler(eu);
    const dos = vue === 'dos';
    ctx.selfPose = { yaw: p.yaw, anchorYaw: p.yaw, x: p.x + pied.x, y: dos ? p.y + pied.y : p.y - 300, z: p.z + pied.z, full: dos, crouch: true, pitch: p.pitch, roll: p.roll, armL: dos, armR: dos, mains: dos ? mainsPilote(k) : null };
    if (!dos) {
      const m = (q) => { const g = poignee(q, k), v = vb.set(g[0], g[1], g[2]).applyEuler(eu); return [p.x + v.x, p.y + v.y, p.z + v.z]; };
      const l = m(-1), r = m(1), d = Math.hypot(r[0] - l[0], r[1] - l[1], r[2] - l[2]);
      ctx.armsHold = { l, r, axe: [(r[0] - l[0]) / d, (r[1] - l[1]) / d, (r[2] - l[2]) / d] };
      const o = vb.set(0, 1.57 - tas, 0.4).applyEuler(eu);
      const s = R.choc * 0.04 * Math.sin(performance.now() * 0.08);
      return { x: p.x + o.x, y: p.y, z: p.z + o.z, eye: o.y + s, pitch: p.pitch * 0.6 - 0.1, roll: p.roll * 0.55, yawAdd: -R.whip * 0.25 };
    }
    ctx.armsHold = null;
    // poursuite : basse et proche, relevée si la pente derrière la recouvre
    const D = 3.5 + Math.min(1.5, Math.abs(R.vf) * 0.08);
    // (du pilote vers la caméra : on s'arrête avant le premier mur ou talus)
    let q = 1;
    for (let i = 3; i <= 14; i++) {
      const t = i / 14, x = p.x - lx * D * t, z = p.z - lz * D * t, y = p.y + 1.25 + 0.7 * t;
      if (mur(x, z, y) || env.H(x, z) > y - 0.15) { q = (i - 1.6) / 14; break; }
    }
    recul += (q - recul) * (q < recul ? 0.6 : 0.08); // vite devant un mur, en douceur au retour
    const cx = p.x - lx * D * recul, cz = p.z - lz * D * recul;
    // dans un escalier encaissé : au-dessus des limons
    marche += ((ctx.pentesCovers?.(p.x, p.z) || ctx.pentesCovers?.(cx, cz) ? 0.9 : 0) - marche) * 0.08;
    const cy = Math.max(p.y + 1.95 + marche, env.H(cx, cz) + 0.5);
    return { x: cx, y: cy - 1.4, z: cz, eye: 1.4, pitch: -Math.atan2(cy - (p.y + 1.25), D * Math.max(0.35, recul)) + 0.05 };
  }
  const mur = (x, z, y) => { for (const b of ctx.colliders.nearby?.(x, z, 0.8) ?? []) if (!b.poly && b.minY < y && b.maxY > y && touchesXZ(b, x, z, 0.22)) return true; return false; };

  // ------------------------------------------------------------------ course
  function suivi() {
    // abscisse : point du tracé le plus proche, cherché autour du précédent
    const A = C.T.axe;
    let best = -1, bd = Infinity;
    for (let i = Math.max(0, Math.round(sv * 2) - 24); i < Math.min(A.length, sv * 2 + 90); i++) { const d = (A[i][0] - R.x) ** 2 + (A[i][1] - R.z) ** 2; if (d < bd) { bd = d; best = i; } }
    let d = Math.sqrt(bd);
    coupe = false;
    if (d < 14) sv = best / 2;
    else {
      // on a coupé : le tracé est repris plus loin, les portes sautées sont manquées
      for (let i = Math.round(sv * 2); i < Math.min(A.length, sv * 2 + 320); i++) { const e = Math.hypot(A[i][0] - R.x, A[i][1] - R.z); if (e < 7) { sv = i / 2; d = e; coupe = true; break; } }
    }
    return d;
  }
  function controle(dt) {
    const d = suivi();
    loin = d > 25 ? loin + dt : 0;
    if (loin > 3 && msgT <= 0) dire('Hors parcours — ↩ pour repartir', 1.5);
    while (porte < C.portes.length && sv >= C.portes[porte]) {
      const ok = !coupe && d < C.large + 0.7;
      const t = chrono + penal;
      inter.push(Math.round(t * 1000));
      if (!ok) { penal += 2; dire('Porte manquée  +2 s'); } else {
        const ref = C.record?.inter?.[porte], e = ref != null ? t - ref / 1000 : null;
        dire(e == null ? `Porte ${porte + 1}/${C.portes.length}` : `${e > 0 ? '+' : '−'}${Math.abs(e).toFixed(2)}`, 1);
        audio.hitmarker?.(false);
      }
      porte++;
      colorer(C, porte);
    }
    if (sv >= C.fin && d < C.large + 4) arrivee();
  }
  function arrivee() {
    const t = chrono + penal, ms = Math.round(t * 1000), record = !C.record || ms < C.record.ms;
    fini = true; ctx.courseVtt = false;
    if (record) { C.record = { ms, inter }; try { localStorage.setItem(C.cle, JSON.stringify(C.record)); } catch { /* stockage facultatif */ } }
    dire(`🏁 ${temps(t)}${record ? '\nRECORD PERSONNEL' : ''}`, 5);
    notify(`🏁 ${C.nom} · ${temps(t)}${penal ? ` (dont ${penal} s de pénalité)` : ''}${record ? ' · record personnel !' : ` · record ${temps(C.record.ms / 1000)}`} — ↩ pour la refaire, E à l’arrêt pour descendre.`, 9000);
    confetti?.(35); audio.reward?.();
    submitScore?.(`vtt-${C.id}`, Math.max(1, 36000 - Math.round(ms / 100)));
    reel?.finish?.(temps(t), record); reel = null;
  }

  ctx.updatables.push((dt) => {
    if (!R) return;
    if (state.weaponEquipped) ctx.rangerArme?.();
    dt = Math.min(dt, 0.06);
    if (msgT > 0 && (msgT -= dt) <= 0) annonce.textContent = '';
    const yaw0 = R.yaw, ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 };
    const manche = isTouch && !state.gamepadActive;
    const av = ax.fwd ?? 0;
    const cmd = {
      dir: Math.max(-1, Math.min(1, ax.strafe ?? 0)),
      pedale: Math.max(doigt.ped, manche ? 0 : Math.max(0, av)),
      frein: Math.max(doigt.fre, manche ? 0 : Math.max(0, -av)),
      saut: !!doigt.sau || (!manche && !!ctx.jumpHeld?.()), av,
    };
    if (compte > 0) {
      // compte à rebours : le vélo est tenu, on peut regarder autour
      const a = Math.ceil(compte - 0.2);
      compte -= dt;
      const b = Math.ceil(compte - 0.2);
      if (b !== a || !annonce.textContent) { if (b > 0) { dire(String(b), 1); audio.arcadeClick?.(); } }
      if (compte <= 0.2) { compte = 0; dire('GO !', 0.8); audio.powerUp?.(); reel = ctx.clips?.highlights?.begin?.(`VTT · ${C.nom}`) ?? null; }
    } else {
      let r = dt;
      while (r > 1e-6) { // pas fixe : même vélo à 30 et à 60 images/s
        const h = Math.min(r, 1 / 120);
        pasVtt(R, h, cmd, env);
        r -= h;
        if (R.evt === 'envol') state.pedalsAir = true;
        else if (R.evt === 'reception') reception();
        else if (R.evt === 'chute') { state.pedalsAir = false; dire('💥 Chute !', 1.2); audio.thud?.(); navigator.vibrate?.(110); }
      }
      if (!fini) { chrono += dt; controle(dt); }
    }
    roues += (R.vf * dt) / 0.36;
    const penche = R.chute > 0 ? Math.min(1, (1.3 - R.chute) * 5) * 1.25 : 0;
    pose = { x: R.x, y: R.y + 0.01 + (R.air ? Math.abs(Math.sin(R.flip / 2)) * 0.7 : 0), z: R.z, pitch: R.pitch + R.flip, yaw: R.yaw - R.whip * 0.8, roll: R.roll - R.whip * 0.55 + penche };
    audio.skid?.(R.air ? 0 : R.glisse * Math.min(1, Math.abs(R.vf) / 6) * 0.55);
    state.engin = { eq: EQ_VTT | (ctx.courseVtt ? EQ_COURSE : 0), vry: R.yaw, p: [R.x, R.y, R.z] };
    balises.maj(C, fini ? null : C.portes[porte] ?? C.fin, sv, porte >= C.portes.length);
    const c = ctx.camera.position;
    sortie.x = c.x; sortie.z = c.z;
    if ((hudT -= dt) <= 0) {
      hudT = 0.07;
      hud.firstChild.textContent = temps(chrono + penal);
      hud.children[1].textContent = `${Math.round(Math.hypot(R.vx, R.vz) * 3.6)} km/h · ${fini ? 'arrivé' : `${Math.max(0, Math.round(C.fin - sv))} m${virage()}`}`;
    }
    const d = R.yaw - yaw0;
    if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
  });
  // prochain virage serré, annoncé selon la vitesse
  function virage() {
    const av = 8 + Math.abs(R.vf) * 1.6, a = C.T.cap(Math.min(C.T.L, sv + 3)), b = C.T.cap(Math.min(C.T.L, sv + av + 6));
    const e = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return Math.abs(e) > 0.7 ? (e > 0 ? ' · ⬅' : ' · ➡') : '';
  }
  function reception() {
    state.pedalsAir = false;
    const s = R.saut;
    if (s.t > 0.3) audio.thud?.();
    const noms = [];
    if (s.tours) noms.push(s.tours > 0 ? 'BACKFLIP' : 'FRONTFLIP');
    if (s.whip > 0.55) noms.push('WHIP');
    if (s.t > 0.55 || noms.length) dire(`${noms.join(' + ') || 'SAUT'}  ${s.t.toFixed(1).replace('.', ',')} s`, 1.1);
    if (s.t > 0.45) reel?.mark?.(55 + s.t * 26 + noms.length * 25, `${noms[0] ?? 'Saut'} · ${s.t.toFixed(2)} s en vol`);
  }

  // accès direct (?sarra) pour les essais
  let direct = new URLSearchParams(location.search).has('sarra');
  ctx.updatables.push(() => { if (direct && state.auth && peut() && ctx.treeSpots) { direct = false; enfourcher(courses[0]); } });
  ctx.vtt = { courses, enfourcher: (i = 0) => enfourcher(courses[i]), descendre, partir, get etat() { return R; }, get s() { return sv; }, get chrono() { return chrono + penal; }, get fini() { return fini; }, setVue: (v) => { vue = v; }, forcer: null, sansCompte: () => { compte = 0.01; } };
  return ctx.vtt;
}

// BALISAGE (22/12/2026, Polo : « j'ai trouvé la première porte, pas la
// deuxième ») — pendant la course : flèches au sol tout le long, panneaux à
// chevrons dehors des virages serrés, deux faisceaux de lumière sur la
// prochaine porte, et son repère à l'écran avec la distance, même à travers un mur.
function creerBalises(ctx, H) {
  const forme = new THREE.Shape([[0, 0.95], [0.85, 0.05], [0.85, -0.55], [0, 0.35], [-0.85, -0.55], [-0.85, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  const fl = new THREE.InstancedMesh(new THREE.ShapeGeometry(forme).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 240);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d'); g.fillStyle = '#d3201a'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#fff'; g.lineWidth = 22;
  for (const x of [20, 100, 180]) { g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 44, 64); g.lineTo(x, 112); g.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const pan = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.8, 0.9).translate(0, 1.35, 0), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), 80);
  const fsc = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 24, 10, 1, true).translate(0, 12, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0.6 } },
    vertexShader: 'varying float h; void main(){ h = position.y / 24.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float k; varying float h; void main(){ gl_FragColor = vec4(vec3(0.62, 1.0, 0.1) * k * (1.0 - h) * (1.0 - h), 1.0); }',
  }));
  const f2 = fsc.clone(), tout = [fl, pan, fsc, f2];
  for (const o of tout) { o.visible = false; o.frustumCulled = false; o.userData.noCull = o.userData.noShadow = o.userData.noTile = true; ctx.scene.add(o); }
  fsc.renderOrder = f2.renderOrder = 6; fl.renderOrder = 2;
  const el = document.createElement('div'); el.dataset.noi18n = '';
  el.style.cssText = 'position:fixed;left:0;top:0;z-index:28;display:none;pointer-events:none;color:#c3ff27;font:800 15px system-ui,sans-serif;text-align:center;text-shadow:0 0 4px #000,0 1px 3px #000;will-change:transform';
  el.innerHTML = '<svg width="30" height="30" viewBox="0 0 30 30" style="display:block;margin:auto;filter:drop-shadow(0 0 3px #000)"><path d="M15 26 L5 11 L25 11 Z" fill="#c3ff27"/></svg><span></span>';
  document.body.append(el);
  const fleche = el.firstChild, txt = el.lastChild;
  const m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), v = new THREE.Vector3(), col = new THREE.Color();
  const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let but = null;
  return {
    poser(c) {
      for (const o of tout) o.visible = !!c;
      el.style.display = c ? 'block' : 'none'; but = null;
      if (!c) return;
      let n = 0, p = 0;
      for (let s = c.dep + 5; s < c.fin - 2 && n < 240;) {
        const cap = c.T.cap(s), virage = angle(c.T.cap(Math.min(c.T.L, s + 5)) - c.T.cap(Math.max(0, s - 2)));
        const [x, z] = c.T.point(s), dx = -Math.sin(cap), dz = -Math.cos(cap), h = (a, b) => H(x + dx * a - dz * b, z + dz * a + dx * b);
        // posée sur le plan du sol (dans un escalier : au ras des nez de marche)
        const av = h(0.8, 0), ar = h(-0.8, 0), g2 = h(0, -0.7), d2 = h(0, 0.7), y = Math.max(H(x, z), (av + ar) / 2, (g2 + d2) / 2);
        Z.set(-dx * 1.6, ar - av, -dz * 1.6).normalize(); X.set(-dz * 1.4, d2 - g2, dx * 1.4).normalize(); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z);
        m.makeBasis(X, Y, Z).setPosition(x, y + (ctx.pentesCovers?.(x, z) ? 0.2 : 0.1), z);
        fl.setMatrixAt(n, m); fl.setColorAt(n++, col.set(Math.abs(virage) > 0.55 ? 0xff7a1a : 0xc3ff27));
        // virage serré : panneau dehors, tourné vers celui qui arrive
        if (Math.abs(virage) > 0.6 && p < 80) {
          const q = virage > 0 ? 1 : -1, [px, pz] = c.T.point(Math.min(c.T.L, s + 2), q * (c.large + 0.6));
          const a = cap; X.set(Math.cos(a) * -q, 0, Math.sin(a) * q); Y.set(0, 1, 0); Z.crossVectors(X, Y);
          pan.setMatrixAt(p++, m.makeBasis(X, Y, Z).setPosition(px, H(px, pz), pz));
        }
        s += Math.abs(virage) > 0.55 ? 3 : 6;
      }
      fl.count = n; pan.count = p;
      fl.instanceMatrix.needsUpdate = pan.instanceMatrix.needsUpdate = true; if (fl.instanceColor) fl.instanceColor.needsUpdate = true;
    },
    maj(c, s, sv, arrivee) {
      if (s == null) { fsc.visible = f2.visible = false; el.style.display = 'none'; return; }
      if (but !== s) { but = s; [fsc, f2].forEach((o, i) => { const [x, z] = c.T.point(s, (i ? 1 : -1) * c.large); o.position.set(x, H(x, z), z); o.visible = true; o.updateMatrixWorld(true); }); el.style.display = 'block'; }
      fsc.material.uniforms.k.value = 0.5 + 0.15 * Math.sin(performance.now() / 260);
      const cam = ctx.camera, [x, z] = c.T.point(s), W = innerWidth, K = innerHeight;
      v.set(x, H(x, z) + 3.4, z).applyMatrix4(cam.matrixWorldInverse);
      const devant = v.z < -0.3; v.applyMatrix4(cam.projectionMatrix);
      let ex = v.x, ey = v.y; if (!devant) { ex = -Math.sign(v.x || 1) * -9; ey = 0; }
      const hors = !devant || Math.abs(ex) > 0.86 || Math.abs(ey) > 0.7, qx = Math.max(-0.86, Math.min(0.86, ex)), qy = Math.max(-0.35, Math.min(0.62, ey));
      el.style.transform = `translate(${((qx + 1) / 2) * W}px, ${((1 - qy) / 2) * K}px) translate(-50%, -100%)`;
      fleche.style.transform = hors && Math.abs(ex) > 0.86 ? `rotate(${ex > 0 ? -90 : 90}deg)` : '';
      const t = `${arrivee ? '🏁 ' : ''}${Math.max(0, Math.round(s - sv))} m`; if (txt.textContent !== t) txt.textContent = t;
    },
  };
}

// Sentier de terre battue là où le tracé urbain quitte rues et escaliers
function sentiers(ctx, courses, H) {
  const pos = [], col = [], idx = [], lat = [-1.45, -0.8, 0, 0.8, 1.45], c = new THREE.Color();
  for (const k of courses) {
    let suite = false;
    for (let s = 0; s <= k.T.L; s += 0.75) {
      const [x, z] = k.T.point(s), dur = ctx.pentesCovers?.(x, z) || [[0, 0], [4.5, 0], [-4.5, 0], [0, 4.5], [0, -4.5]].some(([a, b]) => ctx.greenOnRoad?.(x + a, z + b)); // (ni chaussée ni trottoir)
      if (dur) { suite = false; continue; }
      lat.forEach((l, i) => {
        const b = i === 0 || i === 4 ? Math.sin(s * 1.7 + i) * 0.18 : 0, [px, pz] = k.T.point(s, l + b);
        pos.push(px, H(px, pz) + (i === 0 || i === 4 ? 0.02 : 0.06), pz);
        c.set([0x5d4a35, 0x7d6043, 0x6f5338, 0x7d6043, 0x5d4a35][i]).multiplyScalar(0.88 + 0.2 * Math.abs(Math.sin(s * 3.1 + i * 2)));
        col.push(c.r, c.g, c.b);
      });
      const n = pos.length / 3;
      if (suite) for (let i = 0; i < 4; i++) { const a = n - 10 + i, b = n - 5 + i; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      suite = true;
    }
  }
  if (!idx.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  o.name = 'sentiers-vtt'; o.receiveShadow = true; o.userData.noShadow = true;
  ctx.scene.add(o);
}

// Piste de terre, tremplins de bois, rubalise et public de la Sarra
function decorSarra(ctx, P, H) {
  let g0 = 919;
  const rnd = () => (g0 = (g0 * 16807) % 2147483647) / 2147483647;
  const pos = [], col = [], uv = [], idx = [];
  const lat = [-DEMI - 0.55, -DEMI, -1.15, -0.45, 0.45, 1.15, DEMI, DEMI + 0.55];
  const terre = [0x5d4a35, 0x7d6043, 0x8f6e4c, 0x6f5338, 0x6f5338, 0x8f6e4c, 0x7d6043, 0x5d4a35].map((h) => new THREE.Color(h));
  const bois = new THREE.Color(0x9a7146), c = new THREE.Color();
  const rampe = (s) => P.bosses.some((b) => s > b.s - b.a && s <= b.s + 0.2);
  let n = 0;
  for (let i = 0; i < P.n; i++) {
    const s = i * P.PAS, bruit = 0.86 + rnd() * 0.22, r = rampe(s);
    lat.forEach((l, k) => {
      const [x, z] = P.point(s, l + (k === 0 || k === 7 ? Math.sin(s * 0.9 + k) * 0.13 + Math.sin(s * 2.3 + k * 2) * 0.1 : 0));
      pos.push(x, H(x, z) + (k === 0 || k === 7 ? -0.03 : 0.035), z);
      c.copy(r && k > 0 && k < 7 ? bois : terre[k]).multiplyScalar(r ? (i % 2 ? 1 : 0.72) : bruit);
      col.push(c.r, c.g, c.b); uv.push(l, s);
    });
    if (i) for (let k = 0; k < 7; k++) { const a = n - 8 + k, b = n + k; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    n += 8;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  withMatiere(mat, 'sol', { size: 2.4, bump: 0.8, chroma: 0.25, far: 45 });
  const piste = new THREE.Mesh(geo, mat);
  piste.name = 'piste-vtt'; piste.receiveShadow = true; piste.userData.noShadow = false;
  ctx.scene.add(piste);

  // piquets et rubalise, en dehors des virages relevés
  const piq = [], rp = [], rc = [], ri = [], rouge = new THREE.Color(0xd42a1c), blanc = new THREE.Color(0xf4efe4);
  for (const q of [-1, 1]) {
    let prec = null, m = 0;
    for (let s = 8; s < P.L - 6; s += 1) {
      const k = P.k[Math.round(s / P.PAS)], ext = -Math.sign(k) * q > 0 && Math.abs(k) > 0.03;
      const [x, z] = P.point(s, q * (DEMI + (ext ? 1.5 : 0.75))), y = H(x, z);
      if (s % 4 === 0) piq.push([x, y, z]);
      const o = rp.length / 3, cc = m++ % 2 ? rouge : blanc, creux = Math.sin(((s % 4) / 4) * Math.PI) * 0.07;
      const a = prec ?? [x, y - creux, z];
      rp.push(a[0], a[1] + 0.78, a[2], a[0], a[1] + 0.86, a[2], x, y - creux + 0.78, z, x, y - creux + 0.86, z);
      for (let t = 0; t < 4; t++) rc.push(cc.r, cc.g, cc.b);
      ri.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      prec = [x, y - creux, z];
    }
  }
  const gp = new THREE.CylinderGeometry(0.03, 0.035, 1.05, 5).translate(0, 0.42, 0);
  const ip = new THREE.InstancedMesh(gp, new THREE.MeshLambertMaterial({ color: 0x4a3a2c }), piq.length);
  const m4 = new THREE.Matrix4();
  piq.forEach(([x, y, z], i) => ip.setMatrixAt(i, m4.makeTranslation(x, y, z)));
  ip.name = 'vtt-piquets'; ip.frustumCulled = false; ctx.scene.add(ip); lodInstances(ip, { maxD: 260 });
  const gr = new THREE.BufferGeometry();
  gr.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); gr.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); gr.setIndex(ri); gr.computeVertexNormals();
  const ruban = new THREE.Mesh(gr, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x181818 }));
  ruban.name = 'vtt-rubalise'; ruban.userData.noShadow = true; ctx.scene.add(ruban);

  // du monde aux bosses et à l'arrivée
  const TENUES = [[0xc43828, 0x2b2f3a], [0x2479bd, 0x39404e], [0xe0b02a, 0x50463c]];
  const places = [];
  const max = detail.level === 'bas' ? 9 : 27;
  for (const [s, nb] of [[P.L - 12, 0.45], [P.bosses.at(-1).s + 6, 0.3], [P.bosses[2].s + 5, 0.25]]) for (let i = 0; i < max * nb; i++) {
    const q = rnd() < 0.5 ? -1 : 1, a = s + (rnd() - 0.5) * 16, [x, z] = P.point(a, q * (DEMI + 1.35 + rnd() * 0.9));
    const [ax, az] = P.point(a);
    places.push([x, H(x, z), z, Math.atan2(-(ax - x), -(az - z)) + (rnd() - 0.5) * 0.6, 0.94 + rnd() * 0.12]);
  }
  const q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  TENUES.forEach(([shirt, pants], t) => {
    const l = places.filter((_, i) => i % 3 === t);
    const h = buildHumanCoarse({ shirt, pants }), g = h.mesh.geometry.clone();
    g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
    const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, l.length));
    l.forEach(([x, y, z, yaw, k], i) => im.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(UP, yaw), sc.set(k, k, k))));
    im.name = 'vtt-public'; im.frustumCulled = false; im.castShadow = true;
    ctx.scene.add(im); lodInstances(im, { maxD: 120 });
  });
  ctx.vttStats = { longueur: Math.round(P.L), denivele: Math.round(P.profil(0) - P.profil(P.L)), triangles: idx.length / 3 + ri.length / 3 };
}
