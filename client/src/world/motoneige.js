// MOTONEIGES (18/12/2026, demande de Polo : « des motoneiges dans la station
// et un peu partout, un moyen super cool de monter et d'explorer »).
//   - MODÈLE fait de volumes arrondis fusionnés (couleurs de sommets, aucun
//     fichier) : tunnel et chenille, capot, bulle, selle, guidon, deux skis
//     directeurs. Avant en −z, origine au sol sous la chenille.
//   - GARÉES dans le bourg (rangée près du départ), à chaque bout des
//     téléphériques, télécabines et télésièges, et çà et là sur les replats
//     d'altitude (hachage : les mêmes chez tous). 4 InstancedMesh (une teinte
//     chacun), seules celles à moins de 450 m y sont recopiées.
//   - CONDUITE (E pour monter / descendre) : sa propre physique sur le
//     relief (`ctx.rideFollow`, comme la glisse) — gaz / frein au stick ou
//     ZQSD, la chenille perd son accroche au-delà de ~55° de pente, ça
//     dérape un peu en virage (SAUT maintenu = frein, l'arrière chasse), on
//     DÉCOLLE sur les bosses. Vue de dos qui tourne avec le regard, ou à bord
//     (H, ou toucher le compteur). Local ; les autres voient la motoneige
//     (EQ_MOTONEIGE, equipement.js).
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EQ_MOTONEIGE } from '../player/enginCodes.js';
import { touchesXZ } from '../player/colShape.js';
import { skiCollide } from './glisse.js';
import { TEINTES, SELLE_MOTO, geoGaree, materiau, makeMotoneigeModel } from './motoneigeModele.js';

const hash = (x, z, s = 0) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(s | 0, 974634777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};


// ------------------------------------------------------------ monde
export function buildMotoneiges(ctx, data, H, landAt) {
  const scene = ctx.scene;
  const half = data.bound;
  const grad = (x, z, d = 1.2) => [(H(x + d, z) - H(x - d, z)) / (2 * d), (H(x, z + d) - H(x, z - d)) / (2 * d)];

  // ---------- emplacements
  const roads = (data.roads ?? []).filter((r) => !r.s && !r.t).map((r) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < r.p.length; i += 2) { x0 = Math.min(x0, r.p[i]); x1 = Math.max(x1, r.p[i]); z0 = Math.min(z0, r.p[i + 1]); z1 = Math.max(z1, r.p[i + 1]); }
    return { p: r.p, w: r.w ?? 5, x0, x1, z0, z1 };
  });
  const surRoute = (x, z, marge = 1.5) => {
    for (const r of roads) {
      const p = r.p, w = r.w / 2 + marge;
      if (x < r.x0 - w || x > r.x1 + w || z < r.z0 - w || z > r.z1 + w) continue;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < w) return true;
      }
    }
    return false;
  };
  const libre = (x, z, pente = 0.4) => {
    if (Math.abs(x) > half - 80 || Math.abs(z) > half - 80) return false;
    const L = landAt(x, z);
    if (!L || L.water > 0.05) return false;
    const [gx, gz] = grad(x, z, 2);
    if (Math.hypot(gx, gz) > pente) return false;
    const y = H(x, z);
    for (const b of ctx.colliders?.nearby?.(x, z, 3) ?? []) if (b.maxY > y + 0.3 && b.minY < y + 2 && touchesXZ(b, x, z, 1.7)) return false;
    if (ctx.montagne?.arbreProche?.(x, z, 2.2)) return false;
    return !surRoute(x, z);
  };
  const spots = [];
  const proche = (x, z, d) => spots.some((s) => Math.hypot(s.x - x, s.z - z) < d);
  const poser = (x, z, yaw, ou) => { spots.push({ x, z, yaw, t: Math.floor(hash(Math.round(x), Math.round(z), 7) * TEINTES.length), ou }); };
  // 1. le bourg : une rangée près du départ
  const sp = ctx.villeSpawn;
  if (sp) {
    const fx = -Math.sin(sp.ry), fz = -Math.cos(sp.ry), rx = -fz, rz = fx;
    let n = 0;
    for (const side of [1, -1]) for (let lat = 5; lat <= 16 && n < 5; lat += 1.5) for (let a = 4; a <= 44 && n < 5; a += 2.2) {
      const x = sp.x + fx * a + rx * lat * side, z = sp.z + fz * a + rz * lat * side;
      if (!libre(x, z, 0.25) || proche(x, z, 2.1)) continue;
      poser(x, z, sp.ry + Math.PI / 2 * side, 'bourg');
      n++;
    }
    const b0 = spots.find((s) => s.ou === 'bourg');
    if (b0) ctx.pois?.push({ id: 'motoneiges', nom: 'Motoneiges', emoji: '🛷', x: b0.x, z: b0.z });
  }
  // 2. chaque bout des grandes remontées
  for (const l of ctx.remontees?.lines ?? []) {
    if (!['cable_car', 'gondola', 'chair_lift'].includes(l.k)) continue;
    for (const pt of [l.a0, l.a1]) {
      const h0 = hash(Math.round(pt[0]), Math.round(pt[2]), 8);
      for (let k = 0; k < 14; k++) {
        const a = (h0 + k / 14) * Math.PI * 2, r = 16 + (k % 3) * 5;
        const x = pt[0] + Math.cos(a) * r, z = pt[2] + Math.sin(a) * r;
        if (!libre(x, z, 0.3) || proche(x, z, 30)) continue;
        const [gx, gz] = grad(x, z, 2);
        poser(x, z, Math.hypot(gx, gz) > 0.03 ? Math.atan2(gx, gz) : a, 'gare'); // nez vers la descente
        break;
      }
    }
  }
  // 3. çà et là en altitude (replats)
  const C = 1400, nC = Math.floor((half - 300) / C);
  for (let cj = -nC; cj < nC; cj++) for (let ci = -nC; ci < nC; ci++) {
    if (hash(ci, cj, 11) > 0.55) continue;
    for (let k = 0; k < 6; k++) {
      const x = (ci + hash(ci, cj, 20 + k)) * C, z = (cj + hash(ci, cj, 30 + k)) * C;
      const y = H(x, z), L = landAt(x, z);
      if (!L || y < 1250 || y > 4300 || L.forest > 0.3 || L.town > 0.2 || L.rock > 0.5) continue;
      if (!libre(x, z, 0.2) || proche(x, z, 200)) continue;
      const [gx, gz] = grad(x, z, 2);
      poser(x, z, Math.atan2(gx, gz), 'altitude');
      break;
    }
  }
  // 4. le toit de l'Europe
  const mb = (data.peaks ?? []).filter((p) => /mont blanc/i.test(p[3] ?? '')).sort((a, b) => b[2] - a[2])[0];
  if (mb) for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, x = mb[0] + Math.cos(a) * 14, z = mb[1] + Math.sin(a) * 14;
    if (libre(x, z, 0.5)) { const [gx, gz] = grad(x, z, 2); poser(x, z, Math.atan2(gx, gz), 'mont-blanc'); break; }
  }
  if (!spots.length) return null;

  // pose sur la pente (hauteur, tangage, roulis)
  const poseSol = (x, z, yaw) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const pitch = Math.atan((H(x + fx * 0.9, z + fz * 0.9) - H(x - fx * 0.9, z - fz * 0.9)) / 1.8);
    const roll = Math.atan((H(x + rx * 0.45, z + rz * 0.45) - H(x - rx * 0.45, z - rz * 0.45)) / 0.9);
    return [pitch, roll];
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const calerSpot = (s) => { const [p, r] = poseSol(s.x, s.z, s.yaw); s.y = H(s.x, s.z) + 0.02; s.pitch = p; s.roll = r; };
  spots.forEach(calerSpot);

  // ---------- garées : un InstancedMesh par teinte, rempli autour de la caméra
  const PORTEE = 450;
  const ims = TEINTES.map((_, ti) => {
    const n = spots.filter((s) => s.t === ti).length;
    const im = new THREE.InstancedMesh(geoGaree(ti), materiau(), Math.max(1, n));
    im.count = 0; im.frustumCulled = false; im.castShadow = true;
    im.name = 'motoneiges-' + ti;
    scene.add(im);
    return im;
  });
  let triT = 0, triX = 1e9, triZ = 1e9, triForce = true;
  const trier = () => {
    const c = ctx.camera.position;
    triX = c.x; triZ = c.z; triForce = false;
    const n = TEINTES.map(() => 0);
    for (const s of spots) {
      if (s.prise || Math.hypot(s.x - c.x, s.z - c.z) > PORTEE) continue;
      m4.compose(v3.set(s.x, s.y, s.z), q.setFromEuler(eu.set(s.pitch, s.yaw, s.roll, 'YXZ')), one);
      ims[s.t].setMatrixAt(n[s.t]++, m4);
    }
    ims.forEach((im, i) => { im.count = n[i]; im.instanceMatrix.needsUpdate = true; });
  };

  // ---------- conduite
  const G = 9.81, VMAX = 34, ACC = 11;
  const R = { on: false, spot: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, air: false, steer: 0, pitch: 0, roll: 0, vue: 'dos', hudT: 0, pose: null, secousse: 0, airT: 0, vf: 0 };
  let rig = null, rigT = -1, phare = null;
  const hud = document.createElement('div');
  hud.id = 'moto-hud';
  hud.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);padding:6px 14px;border-radius:14px;background:rgba(10,18,30,.62);color:#fff;font:600 15px system-ui,sans-serif;z-index:30;display:none;white-space:nowrap;text-shadow:0 1px 2px #000;cursor:pointer';
  hud.title = 'Changer de vue';
  document.body.appendChild(hud);
  const changerVue = () => { R.vue = R.vue === 'dos' ? 'bord' : 'dos'; try { localStorage.setItem('lyon_moto_vue', R.vue); } catch { /* privé */ } };
  try { if (localStorage.getItem('lyon_moto_vue') === 'bord') R.vue = 'bord'; } catch { /* privé */ }
  hud.addEventListener('click', changerVue);
  window.addEventListener('keydown', (e) => {
    if (!R.on || e.code !== 'KeyH' || e.repeat || state.overlayOpen || e.target?.matches?.('input,textarea,[contenteditable]')) return;
    e.stopImmediatePropagation(); e.preventDefault();
    changerVue();
  }, true);

  const follow = () => {
    if (!R.on) return null;
    const p = R.pose;
    if (p && rig) {
      rig.position.set(p.x, p.y, p.z);
      rig.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ');
      rig.userData.braquer(R.steer);
    }
    const yaw = R.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const py = p?.y ?? R.y, sh = R.secousse * 0.06 * Math.sin(performance.now() * 0.09);
    const bord = R.vue === 'bord';
    // le pilote (selfBody.js) : assis sur la selle, entier en vue de dos
    ctx.selfPose = {
      yaw, anchorYaw: yaw, x: R.x - fx * SELLE_MOTO.z, z: R.z - fz * SELLE_MOTO.z, y: py + SELLE_MOTO.y - Math.sin(R.pitch) * SELLE_MOTO.z,
      sit: true, full: !bord, pitch: R.pitch, roll: R.roll, crouch: false,
    };
    if (bord) {
      const ez = SELLE_MOTO.oeilZ;
      return { x: R.x - fx * ez, y: py - Math.sin(R.pitch) * ez + sh, z: R.z - fz * ez, eye: SELLE_MOTO.oeilY, pitch: R.pitch * 0.55, roll: R.roll * 0.6 };
    }
    // vue de dos : la caméra tourne autour de la motoneige avec le regard
    const L = ctx.lookYaw?.() ?? yaw, lx = -Math.sin(L), lz = -Math.cos(L);
    const D = 5.4 + Math.min(2.2, Math.abs(R.vf) * 0.06);
    const cx = R.x - lx * D, cz = R.z - lz * D;
    const cy = Math.max(py + 2.5, H(cx, cz) + 1.1) + sh;
    return { x: cx, y: cy - 1.5, z: cz, eye: 1.5, pitch: -0.13 };
  };

  function monter(s) {
    if (R.on || ctx.isDriving?.() || ctx.remontees?.ride?.l) return;
    ctx.glisse?.retirer?.();
    if (!rig || rigT !== s.t) {
      if (rig) scene.remove(rig);
      rig = makeMotoneigeModel(s.t); rigT = s.t;
      // faisceau du phare : une tache additive sur la neige (pas de vraie lumière)
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g2 = c.getContext('2d'), gr = g2.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      phare = new THREE.Mesh(new THREE.PlaneGeometry(5, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      phare.position.set(0, 0.12, -6.6); phare.renderOrder = 3;
      rig.add(phare);
      scene.add(rig);
    }
    rig.visible = true;
    s.prise = true; triForce = true;
    Object.assign(R, { on: true, spot: s, x: s.x, z: s.z, y: H(s.x, s.z), vx: 0, vz: 0, vy: 0, yaw: s.yaw, air: false, steer: 0, pitch: s.pitch, roll: s.roll, pose: { x: s.x, y: s.y, z: s.z, pitch: s.pitch, yaw: s.yaw, roll: s.roll }, secousse: 0, vf: 0 });
    ctx.rangerArme?.();
    ctx.selfBodyLoad?.();
    ctx.setLook?.(s.yaw, 0);
    ctx.rideFollow?.(follow);
    state.engin = { eq: EQ_MOTONEIGE, vry: s.yaw, p: [s.x, s.y, s.z] };
    state.pitchMin = -0.9;
    audio.engineStart?.('car');
    hud.style.display = 'block';
    ctx.notify?.('🛷 En selle ! Avancer = gaz, reculer = frein / marche arrière, SAUT maintenu = frein (ça chasse). H : vue de dos / à bord. E à l\'arrêt : descendre.', 8000);
  }
  function descendre() {
    if (!R.on) return;
    const s = R.spot;
    // la motoneige reste là où on la laisse
    s.x = R.x; s.z = R.z; s.yaw = R.yaw; s.prise = false; calerSpot(s);
    triForce = true;
    R.on = false; R.spot = null;
    if (rig) rig.visible = false;
    ctx.selfPose = null; state.pitchMin = null; state.engin = null;
    audio.engineStop?.(); audio.skid?.(0);
    hud.style.display = 'none';
    ctx.rideFollow?.(null);
    // on descend du côté le plus dégagé
    const rx = Math.cos(R.yaw), rz = -Math.sin(R.yaw);
    let side = 1;
    if (H(R.x + rx * 1.3, R.z + rz * 1.3) > H(R.x - rx * 1.3, R.z - rz * 1.3) + 0.4) side = -1;
    const x = R.x + rx * 1.3 * side, z = R.z + rz * 1.3 * side;
    (ctx.rideTick ?? ctx.teleport)?.(x, H(x, z) + 0.2, z);
  }
  ctx.abortRides?.push(() => { if (R.on) descendre(); });

  // une seule interaction, posée sur la motoneige la plus proche
  const gate = { x: 1e9, z: 1e9, r: 3, label: 'E — 🛷 Monter sur la motoneige', when: () => !ctx.isDriving?.() && !ctx.remontees?.ride?.l && ctx.glisse?.etat?.mode !== 'vol', action: () => (R.on ? (Math.hypot(R.vx, R.vz) < 3 && !R.air ? descendre() : ctx.notify?.('Arrête-toi d\'abord.')) : gate.spot && monter(gate.spot)) };
  ctx.interactables?.push(gate);
  let gateT = 0;

  ctx.updatables.push((dt) => {
    // garées : retri si la caméra a bougé
    triT -= dt;
    const c = ctx.camera.position;
    if (triForce || (triT <= 0 && Math.hypot(c.x - triX, c.z - triZ) > 25)) { triT = 0.5; trier(); }
    gateT -= dt;
    if (!R.on && gateT <= 0) {
      gateT = 0.25;
      const p = ctx.playerPos?.() ?? c;
      let best = null, bd = 3.2;
      for (const s of spots) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd) { bd = d; best = s; } }
      gate.spot = best;
      if (best) { gate.x = best.x; gate.z = best.z; gate.label = 'E — 🛷 Monter sur la motoneige'; } else gate.x = 1e9;
    }
    if (!R.on) return;
    dt = Math.min(dt, 0.05);
    const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 };
    const thr = ax.fwd ?? 0, st = ax.strafe ?? 0;
    const frein = ctx.jumpHeld?.() ?? false;
    const yaw0 = R.yaw;
    R.steer += (st - R.steer) * Math.min(1, dt * 8);
    let fx = -Math.sin(R.yaw), fz = -Math.cos(R.yaw), rx = Math.cos(R.yaw), rz = -Math.sin(R.yaw);
    let vf = R.vx * fx + R.vz * fz, vl = R.vx * rx + R.vz * rz;
    if (!R.air) {
      // le guidon : d'autant plus vif qu'on roule, calmé à grande vitesse
      const dy = R.steer * 1.9 * Math.min(1, Math.abs(vf) / 4) * Math.sign(vf || 1) / (1 + Math.abs(vf) / 32) * dt;
      R.yaw -= dy;
      fx = -Math.sin(R.yaw); fz = -Math.cos(R.yaw); rx = Math.cos(R.yaw); rz = -Math.sin(R.yaw);
      vf = R.vx * fx + R.vz * fz; vl = R.vx * rx + R.vz * rz;
      const [gx, gz] = grad(R.x, R.z, 1.5), g2 = gx * gx + gz * gz, k = 1 / (1 + g2), sl = Math.sqrt(g2);
      // la pente tire ; la chenille pousse tant qu'elle accroche (plus rien au-delà de ~56°)
      vf += -G * (gx * fx + gz * fz) * k * dt;
      vl += -G * (gx * rx + gz * rz) * k * dt * 0.7;
      const accroche = Math.sqrt(k) * Math.max(0, Math.min(1, 1 - (sl - 0.9) / 0.6));
      if (thr > 0.05) vf += thr * ACC * accroche * Math.max(0, 1 - Math.max(0, vf) / VMAX) * dt;
      else if (thr < -0.05) vf += thr * (vf > 0.5 ? 15 : 5 * accroche * Math.max(0, 1 + vf / 7)) * dt;
      if (frein) vf *= Math.exp(-2.4 * dt);
      vl *= Math.exp(-(frein ? 1.6 : 6.5) * dt);
      // gaz coupés : la chenille freine fort, et à l'arrêt elle TIENT la pente
      const v = Math.hypot(vf, vl), fr = ((Math.abs(thr) < 0.05 ? 4.6 : 0.5) + 0.0022 * v * v) * dt;
      const kf = v > fr ? (v - fr) / v : 0;
      vf *= kf; vl *= kf;
      if (Math.abs(thr) < 0.05 && v < 1.2 && sl < 1) { vf = 0; vl = 0; }
      R.vx = fx * vf + rx * vl; R.vz = fz * vf + rz * vl;
      audio.skid?.(Math.min(1, Math.abs(vl) / 7) * 0.6);
    } else {
      R.airT += dt;
      audio.skid?.(0);
    }
    R.vf = vf;
    // obstacles : chalets, gares, sapins
    const vAv = Math.hypot(R.vx, R.vz);
    let [nx, nz] = skiCollide(ctx, R, R.x + R.vx * dt, R.z + R.vz * dt, 0.8);
    const arbre = ctx.montagne?.arbreProche?.(nx, nz, 1.0);
    if (arbre && (R.air ? R.y - H(nx, nz) < 4 : true)) {
      const [tx, tz, d] = arbre, ux = (nx - tx) / (d || 1), uz = (nz - tz) / (d || 1);
      nx = tx + ux * 1.05; nz = tz + uz * 1.05;
      const vn = R.vx * ux + R.vz * uz;
      if (vn < 0) { R.vx -= ux * vn * 1.3; R.vz -= uz * vn * 1.3; if (-vn > 5) audio.crash?.(); }
      R.vx *= 0.5; R.vz *= 0.5;
    }
    if (vAv - Math.hypot(R.vx, R.vz) > 6) { R.secousse = 1; navigator.vibrate?.(40); }
    const B = (ctx.worldBound ?? 11500) - 60;
    nx = Math.max(-B, Math.min(B, nx)); nz = Math.max(-B, Math.min(B, nz));
    const gN = H(nx, nz);
    let recu = 0;
    if (!R.air) {
      const yBall = R.y + R.vy * dt - 0.5 * G * dt * dt;
      if (gN < yBall - Math.min(0.3, 9 * dt) && vAv > 7) { R.air = true; R.airT = 0; R.y = yBall; }
      else { R.vy = (gN - R.y) / dt; R.y = gN; }
    } else {
      R.vy -= G * dt;
      R.y += R.vy * dt;
      if (R.y <= gN) {
        const [gx, gz] = grad(nx, nz, 1.5), l = Math.hypot(gx, 1, gz);
        recu = Math.max(0, -(R.vx * -gx + R.vy + R.vz * -gz) / l);
        R.y = gN; R.air = false; R.vy = gx * R.vx + gz * R.vz;
        if (recu > 6) { R.secousse = Math.min(1, recu / 18); navigator.vibrate?.(30); const kk = Math.max(0.85, 1 - (recu - 6) * 0.006); R.vx *= kk; R.vz *= kk; }
        if (R.airT > 1.1) ctx.notify?.(`🛷 ${R.airT.toFixed(1).replace('.', ',')} s en l'air !`, 2200);
      }
    }
    R.x = nx; R.z = nz;
    if (R.secousse > 0) R.secousse = Math.max(0, R.secousse - dt * 2.4);
    // pose : à plat sur la pente au sol, nez qui suit la trajectoire en l'air
    let tp, tr;
    if (!R.air) [tp, tr] = poseSol(R.x, R.z, R.yaw);
    else { tp = Math.atan2(R.vy, Math.max(4, vAv)) * 0.7; tr = 0; }
    const kq = Math.min(1, dt * (R.air ? 3 : 12));
    R.pitch += (tp - R.pitch) * kq;
    R.roll += (tr - R.steer * Math.min(1, Math.abs(vf) / 14) * 0.16 - R.roll) * kq;
    R.pose = { x: R.x, y: (R.air ? R.y : gN) + 0.02, z: R.z, pitch: R.pitch, yaw: R.yaw, roll: R.roll };
    // neige soulevée et trace de la chenille (neigeFx.js de la glisse)
    ctx.glisse?.fx?.step(dt, { x: R.x - fx * 0.9, y: R.pose.y, z: R.z - fz * 0.9, fx, fz, vx: R.vx, vz: R.vz, air: R.air, board: true, brake: frein && vAv > 3, crash: thr > 0.5 && vf < 9 && !R.air, impact: recu });
    if (phare) phare.material.opacity = 0.5 * Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.25) * 3));
    audio.engineUpdate?.(Math.min(1, Math.abs(vf) / VMAX), Math.abs(thr));
    if (state.engin) { state.engin.vry = R.yaw; state.engin.p = [R.x, R.pose.y, R.z]; }
    gate.x = c.x; gate.z = c.z; gate.label = 'E — Descendre de la motoneige';
    R.hudT -= dt;
    if (R.hudT <= 0) {
      R.hudT = 0.2;
      hud.textContent = `🛷 ${Math.round(Math.hypot(R.vx, R.vz) * 3.6)} km/h · ${Math.round(R.y)} m · 📷 ${R.vue === 'dos' ? 'vue de dos' : 'à bord'}`;
    }
    const d = R.yaw - yaw0;
    if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
  });

  ctx.motoneige = { spots, etat: R, monter: (i = 0) => monter(spots[i]), descendre, get enSelle() { return R.on; } };
  console.info('🛷 Motoneiges', spots.length, JSON.stringify(spots.reduce((a, s) => ((a[s.ou] = (a[s.ou] ?? 0) + 1), a), {})));
  return ctx.motoneige;
}
