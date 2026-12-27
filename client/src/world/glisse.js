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
import { handGeometry, forearmGeometry } from '../player/arms.js';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EQ_PARACHUTE, EQ_PARAPENTE } from '../player/enginCodes.js';
import { makeParapente, OEIL, JOUR } from './parapente.js';
import { chaise, cheville, sellette } from './postures.js';
import { closestOn, touchesXZ } from '../player/colShape.js';
import { createNeigeFx } from './neigeFx.js';

const COULEURS = { novice: 0x2fa84f, easy: 0x2a6fd6, intermediate: 0xd62a2a, advanced: 0x161616, expert: 0x161616, freeride: 0xf08a1c };
const NOMS = { novice: 'verte', easy: 'bleue', intermediate: 'rouge', advanced: 'noire', expert: 'noire', freeride: 'freeride' };
// Chalets, gares, trains : on ne les traverse plus à ski (18/12/2026, Polo).
// Disque de 0,45 m contre la vraie forme (seg / obb / boîte) des obstacles qui
// couvrent la hauteur du skieur ; on glisse le long du mur, l'élan qui rentre
// dedans est perdu (un peu rendu en rebond), un gros choc fait du bruit.
export function skiCollide(ctx, M, nx, nz, SKI_R = 0.45) {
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

  const tactile = () => matchMedia('(pointer: coarse)').matches; // (pas de noms de touches sur une tablette)
  // ---------- skis / planche sous les pieds (18/12/2026 : vraies formes —
  // taille de guêpe, spatule et talon relevés, fixations ; planche à nez et
  // talon arrondis, fixations à coque haute)
  const skiGeo = (len, wTip, wMid, wTail, tipUp, tailUp, colTop, colSide, stripe) => {
    const N = 28, pos = [], col = [], idx = [];
    const prof = (t) => { // t : 0 = spatule (−z), 1 = talon
      const w = t < 0.5 ? wTip + (wMid - wTip) * Math.sin((t / 0.5) * Math.PI / 2) : wMid + (wTail - wMid) * (1 - Math.cos(((t - 0.5) / 0.5) * Math.PI / 2));
      const y = t < 0.14 ? tipUp * (1 - t / 0.14) ** 2 : t > 0.93 ? tailUp * ((t - 0.93) / 0.07) ** 2 : 0;
      const tip = t < 0.04 ? Math.sqrt(t / 0.04) : t > 0.985 ? Math.sqrt((1 - t) / 0.015) : 1; // bouts arrondis
      return [w * Math.max(0.25, tip), y];
    };
    const th = 0.018;
    for (let i = 0; i <= N; i++) {
      const t = i / N, z = -len / 2 + t * len, [w, y] = prof(t);
      const c = stripe && t > 0.2 && t < 0.85 && i % 3 === 0 ? stripe : colTop;
      for (const [x, yy, cc] of [[-w / 2, y + th, c], [w / 2, y + th, c], [w / 2, y, colSide], [-w / 2, y, colSide]]) { pos.push(x, yy, z); col.push(...cc); }
    }
    for (let i = 0; i < N; i++) {
      const a = i * 4, b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1); // dessus
      idx.push(a + 3, a + 2, b + 3, a + 2, b + 2, b + 3); // dessous
      idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); // chant droit
      idx.push(a, a + 3, b, a + 3, b + 3, b); // chant gauche
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const vc = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b1d22 });
  const feet = new THREE.Group();
  const skis = new THREE.Group();
  const skiG = []; // un groupe par ski : pas de patineur, chasse-neige, prise de carre
  for (const x of [-0.12, 0.12]) {
    const sk = new THREE.Mesh(skiGeo(1.72, 0.112, 0.074, 0.1, 0.11, 0.035, [0.9, 0.2, 0.14], [0.12, 0.12, 0.14], [0.98, 0.98, 0.98]), vc);
    sk.position.set(x, 0.01, 0.05);
    const fix = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.5), dark); // talonnière + butée
    fix.position.set(x, 0.045, 0.08);
    const g = new THREE.Group();
    g.add(sk, fix);
    skis.add(g);
    skiG.push({ g, c: Math.sign(x), a: 0, dx: 0, rz: 0 });
  }
  const board = new THREE.Group();
  {
    const b = new THREE.Mesh(skiGeo(1.52, 0.3, 0.25, 0.3, 0.07, 0.07, [0.16, 0.48, 0.94], [0.1, 0.1, 0.12], [0.96, 0.82, 0.2]), vc);
    b.position.y = 0.01;
    board.add(b);
    for (const z of [-0.26, 0.26]) { // fixations en travers, coque haute à l'arrière
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.12), dark); base.position.set(0, 0.04, z);
      const high = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.025), dark); high.position.set(0, 0.13, z + 0.07);
      high.rotation.x = -0.25;
      board.add(base, high);
    }
  }
  feet.add(skis, board);
  feet.rotation.order = 'YXZ';
  feet.visible = false;
  scene.add(feet);

  // ---------- BÂTONS (18/12/2026, Polo : « les mains qui tiennent les bâtons,
  // pousser, position de vitesse, les mains qui s'écartent en tournant ») :
  // deux poings gantés portés par la CAMÉRA, chacun son bâton (le bâton
  // pivote dans le poing). Skis aux pieds et sans arme en main ; les bras du
  // jeu (arms.js) sont masqués pendant ce temps (main.js lit ctx.glisse.batons).
  const batons = new THREE.Group();
  const bras = [];
  let mancheBaton = null, mancheOk = false;
  {
    const gant = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x17191d });
    const manche = new THREE.MeshLambertMaterial({ color: 0x4d5864 });
    mancheBaton = manche;
    const poignee = new THREE.MeshLambertMaterial({ color: 0x3a3d44 });
    const bague = new THREE.MeshLambertMaterial({ color: 0xd8402c });
    const tube = new THREE.MeshLambertMaterial({ color: 0xcdd2da });
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (const c of [-1, 1]) {
      const B = new THREE.Group();
      const pivot = new THREE.Group();
      pivot.rotation.z = -c * Math.PI / 2; // poing « pouce en haut » : le bâton passe dedans à la verticale
      const main = new THREE.Mesh(handGeometry(c, 'fist'), gant);
      main.position.z = 0.35; // (la paume de handGeometry est à z = −0,35)
      pivot.add(main);
      const ga = forearmGeometry(c, 0.75, 0).clone().rotateX(Math.PI / 2); // avant-bras modelé (arms.js), du poignet (origine) vers −y
      const av = new THREE.Mesh(ga, manche); // avant-bras : du poignet vers le bas de l'écran
      av.position.set(0, 0, 0.07);
      av.quaternion.setFromUnitVectors(V(0, -1, 0), V(c * 0.16, -0.5, 1).normalize());
      const P = new THREE.Group();
      const gs = new THREE.CylinderGeometry(0.0105, 0.007, 1.2, 8); gs.translate(0, -1.2 / 2 + 0.03, 0);
      const gb = new THREE.CylinderGeometry(0.0115, 0.011, 0.16, 8); gb.translate(0, -0.2, 0);
      const gg = new THREE.CylinderGeometry(0.019, 0.015, 0.15, 10); gg.translate(0, -0.012, 0);
      const gr = new THREE.CylinderGeometry(0.05, 0.05, 0.008, 12); gr.translate(0, -1.08, 0);
      P.add(new THREE.Mesh(gs, tube), new THREE.Mesh(gb, bague), new THREE.Mesh(gg, poignee), new THREE.Mesh(gr, dark));
      B.add(pivot, av, P);
      batons.add(B);
      bras.push({ B, P, c, x: 0.3, y: -0.27, z: -0.55, tilt: -0.32, splay: 0.24 });
    }
    batons.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  }
  batons.visible = false;
  ctx.camera.add(batons);
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // phase de poussée (0 → 1) : 0–0,3 on plante devant, 0,3–0,75 on pousse, puis on ramène
  const reachOf = (ph) => (ph < 0.3 ? sm(0, 0.3, ph) : ph < 0.75 ? 1 - sm(0.3, 0.75, ph) : 0);
  function poserBatons(dt, o) {
    if (!mancheOk && ctx.mancheJoueur) { mancheOk = true; mancheBaton.map = ctx.mancheJoueur.tex; mancheBaton.color.set(0xffffff); mancheBaton.needsUpdate = true; } // manches = tenue du personnage (selfBody.js)
    const k = Math.min(1, dt * 9), t = performance.now() / 1000;
    for (const b of bras) {
      const c = b.c;
      let x = 0.3, y = -0.27, z = -0.55, tilt = -0.32, splay = 0.24; // glisse : poings devant soi, bâtons vers l'arrière et l'extérieur
      if (o.crash) { x = 0.5; y = -0.12 + 0.1 * Math.sin(t * 13 + c); z = -0.5; tilt = -0.2 + 0.5 * Math.sin(t * 9 + c * 2); splay = 0.9; }
      else if (o.air) { x = 0.44; y = -0.24; z = -0.5; tilt = -0.95; splay = 0.5; } // bras écartés, pour l'équilibre
      else if (o.pousse) { const r = reachOf(o.ph); x = 0.27; y = -0.4 + 0.2 * r; z = -0.42 - 0.2 * r; tilt = -1.05 + 1.3 * r; splay = 0.06; }
      else {
        // schuss : les poings se rejoignent devant le menton, bâtons sous les bras
        const tuck = sm(11, 19, o.vv) * (1 - Math.min(1, Math.abs(o.turn) * 1.6));
        x += (0.11 - x) * tuck; y += (-0.21 - y) * tuck; z += (-0.4 - z) * tuck; tilt += (-1.42 - tilt) * tuck; splay += (0.3 - splay) * tuck;
        // virage : les mains s'écartent, celle de l'intérieur descend, on plante le bâton intérieur
        const tu = Math.abs(o.turn), dedans = o.turn * c > 0 ? 1 : 0;
        x += 0.11 * tu; z -= 0.04 * tu; y -= o.turn * c * 0.07; tilt += dedans * tu * 0.35; splay += 0.18 * tu;
        if (o.frein) { x += 0.06; y -= 0.03; tilt = -0.75; } // chasse-neige : mains basses et écartées
        y += Math.sin(t * 7 + c) * 0.004 * Math.min(1, o.vv / 10);
      }
      b.x += (x - b.x) * k; b.y += (y - b.y) * k; b.z += (z - b.z) * k; b.tilt += (tilt - b.tilt) * k; b.splay += (splay - b.splay) * k;
      b.B.position.set(c * b.x, b.y, b.z);
      b.P.rotation.set(b.tilt, 0, c * b.splay);
    }
  }

  // ---------- parapente : voile, suspentes et sellette (parapente.js), bâti au premier décollage
  let wing = null;
  const sortirVoile = () => { if (!wing) { wing = makeParapente(); scene.add(wing); } wing.visible = true; ctx.selfBodyLoad?.(); };
  const _o = new THREE.Vector3(), _e = new THREE.Euler();
  // Posée à l'instant où la caméra lit la position (comme les skis) : elle avait une image de retard
  // sur l'œil, et le corps restait droit quand la voile penchait. Tout se balance autour de l'œil.
  function poserVoile() {
    const roulis = -M.bank * 0.6, W = M.frein;
    wing.userData.freiner(W[0], W[1]); JOUR.value = ctx.env?.daylight ?? 1;
    _e.set(0, M.yaw, roulis, 'YXZ');
    wing.rotation.copy(_e);
    wing.position.set(0, -OEIL, 0).applyEuler(_e); wing.position.x += M.x; wing.position.y += M.y + OEIL; wing.position.z += M.z;
    const m = wing.userData.mains, monde = (q) => _o.fromArray(q).applyEuler(_e).add(wing.position).toArray();
    ctx.selfPose = { yaw: M.yaw, anchorYaw: M.yaw, x: wing.position.x, y: wing.position.y, z: wing.position.z, roll: roulis, posture: sellette(performance.now() / 1000, M.bank), crouch: false };
    ctx.armsHold = state.weaponEquipped ? null : { l: monde(m.l), r: monde(m.r), axe: _o.set(1, 0, 0).applyEuler(_e).toArray() };
    return roulis;
  }

  // poudreuse soulevée et traces laissées dans la neige (neigeFx.js)
  const neigeFx = createNeigeFx(ctx, H);

  // ---------- état
  const M = {
    mode: null, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, air: false, bank: 0, spd: 10, hudT: 0, piste: null,
    // figures et chutes (18/12/2026) : saut chargé, salto (flip), vrille (spin)
    tuck: 0, frein: [0, 0], charge: 0, held: false, flip: 0, flipV: 0, spin: 0, spinV: 0, airT: 0, crash: 0, wob: 0, roll: 0, takeoffY: 0,
  };
  const grad = (x, z) => [(H(x + 1.5, z) - H(x - 1.5, z)) / 3, (H(x, z + 1.5) - H(x, z - 1.5)) / 3];
  const follow = () => {
    if (!M.mode) return null;
    if (M.mode === 'vol') return { x: M.x, y: M.y, z: M.z, eye: OEIL, yaw: M.yaw, roll: poserVoile() * 0.5 };
    const crouch = Math.max(M.charge * 0.45, M.tuck * 0.24, M.crash > 0 ? 0.9 : 0); // (la tête descend avec le corps en recherche de vitesse)
    // Skis et corps se posent ICI, à l'instant où la caméra lit la position :
    // la caméra est placée AVANT la physique de l'image (controls.update), les
    // skis l'étaient APRÈS — ils avaient une image d'avance, soit 70 cm à
    // 150 km/h, et l'écart battait avec la durée des images (Polo : « ils
    // clignotent d'avant en arrière, deux positions qui se superposent »).
    const q = M.pose;
    if (q) {
      feet.position.set(q[0], q[1], q[2]);
      feet.rotation.set(q[3], q[4], q[5]);
      ctx.selfPose = q[6];
    }
    return {
      x: M.x, y: M.y, z: M.z, yaw: M.yaw,
      eye: (M.mode === 'board' ? 1.45 : 1.5) - crouch,
      pitch: M.flip + (M.crash > 0 ? -0.5 * Math.min(1, M.crash) : 0),
      yawAdd: M.spin,
      roll: M.roll,
    };
  };

  // ---------- figures et descentes (18/12/2026, Polo : « compter les points
  // sur une même descente : Descente Mont-Blanc → Chamonix 10 000 points »)
  const figure = document.createElement('div');
  figure.id = 'glisse-figure';
  figure.style.cssText = 'position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:30;pointer-events:none;text-align:center;color:#fff;font:900 30px system-ui,sans-serif;text-shadow:0 2px 6px #000,0 0 18px rgba(0,0,0,.5);opacity:0;transition:opacity .35s';
  document.body.appendChild(figure);
  let figT = 0;
  const montrer = (html, ms = 1800) => { figure.innerHTML = html; figure.style.opacity = '1'; figT = ms / 1000; };
  const nf = (v) => Math.round(v).toLocaleString('fr-FR');
  // repères nommés : sommets, gares des remontées, villages (le plus proche)
  const nomPropre = (n) => String(n).split(' / ')[0].replace(/^(TPH|TS|TK|TC|TSD)\s+/, '');
  const reperes = [];
  for (const [x, z, alt, n] of data.peaks ?? []) if (n && alt >= 2000) reperes.push({ x, z, n: nomPropre(n), r: 700, prio: alt >= 4000 ? 2 : 1 });
  for (const [x, z, n, k] of data.places ?? []) if (n && (k === 'town' || k === 'village' || k === 'hamlet')) reperes.push({ x, z, n: nomPropre(n), r: k === 'town' ? 1600 : 900, prio: k === 'town' ? 2 : 1 });
  for (const a of data.aerialways ?? []) {
    if (!a.n || !/cable_car|gondola/.test(a.k) || a.p.length < 4) continue;
    const y0 = H(a.p[0], a.p[1]), y1 = H(a.p.at(-2), a.p.at(-1)), hi = y1 > y0;
    reperes.push({ x: hi ? a.p.at(-2) : a.p[0], z: hi ? a.p.at(-1) : a.p[1], n: nomPropre(a.n), r: 600, prio: 1 });
  }
  const nomLieu = (x, z) => {
    let best = null, bs = Infinity;
    for (const r of reperes) {
      const d = Math.hypot(r.x - x, r.z - z);
      if (d > r.r) continue;
      const sc = d / r.r - r.prio * 0.3;
      if (sc < bs) { bs = sc; best = r.n; }
    }
    return best ?? (ctx.ville === 'route' ? 'la route des Alpes' : 'hors-piste');
  };
  let run = null; // descente en cours
  const DESC = 'lyon_descentes';
  function debutRun() {
    run = { x0: M.x, z0: M.z, y0: M.y, yMin: M.y, pts: 0, tricks: 0, chutes: 0, vMax: 0, t0: performance.now(), arret: 0 };
  }
  function finRun() {
    if (!run) return;
    const r = run;
    run = null;
    const drop = r.y0 - r.yMin;
    if (drop < 60 && r.tricks === 0) return; // pas une descente
    const total = Math.max(0, drop * 3 + r.pts + r.vMax * 3.6 * 8 - r.chutes * 500);
    const de = nomLieu(r.x0, r.z0), a = nomLieu(M.x, M.z);
    const nom = de === a ? `Descente ${de}` : `Descente ${de} → ${a}`;
    let recs = {};
    try { recs = JSON.parse(localStorage.getItem(DESC) || '{}'); } catch { /* rien */ }
    const record = !(recs[nom] >= total);
    if (record) { recs[nom] = Math.round(total); try { localStorage.setItem(DESC, JSON.stringify(recs)); } catch { /* rien */ } }
    montrer(`🏁 ${nom}<br><span style="font-size:40px;color:#ffd84d">${nf(total)} points</span>${record ? '<br><span style="font-size:20px;color:#7dff9a">RECORD !</span>' : ''}`, 4500);
    ctx.notify?.(`🏁 ${nom} · ${nf(total)} points (dénivelé ${nf(drop)} m, figures ${nf(r.pts)}, ${Math.round(r.vMax * 3.6)} km/h max${r.chutes ? `, ${r.chutes} chute${r.chutes > 1 ? 's' : ''}` : ''})${record ? ' — record !' : ''}`, 8000);
    if (record) audio.trophy?.();
    if (ctx.ville === 'chamonix') ctx.submitScore?.('ski-chamonix', total);
  }
  // fin d'un saut : figure réussie ou chute
  const TOUR = Math.PI * 2;
  function reception(impact) {
    const nFlip = Math.round(Math.abs(M.flip) / TOUR), resF = Math.abs(Math.abs(M.flip) - nFlip * TOUR);
    const nHalf = Math.round(Math.abs(M.spin) / Math.PI), resS = Math.abs(Math.abs(M.spin) - nHalf * Math.PI);
    const air = M.airT;
    M.airT = 0;
    // ARCADE (Polo, 18/12/2026) : tant qu'on retombe dans l'axe, on repart —
    // même après un kilomètre de chute. Seule une figure pas finie fait tomber
    // (tolérance élargie) ; une grosse réception secoue et freine un peu.
    if (resF > 1.05 || resS > 0.95) {
      chute('figure ratée');
      return;
    }
    if (impact > 14) {
      const k = Math.max(0.82, 1 - (impact - 14) * 0.006);
      M.vx *= k; M.vz *= k;
      M.secousse = Math.min(1, (impact - 14) / 25 + 0.35);
      navigator.vibrate?.(30);
    }
    // vrille : on repart dans l'axe (switch si un demi-tour de plus)
    M.yaw += Math.sign(M.spin) * nHalf * Math.PI;
    M.flip = 0; M.spin = 0;
    const noms = [];
    let pts = 0;
    if (nFlip) { noms.push(`${nFlip > 1 ? (nFlip === 2 ? 'DOUBLE ' : 'TRIPLE ') : ''}${M.flipDir > 0 ? 'FRONTFLIP' : 'BACKFLIP'}`); pts += nFlip * 1500; }
    if (nHalf) { noms.push(`CORK ${nHalf * 180}`); pts += nHalf * 450; }
    if (air > 0.7) pts += Math.round(air * 180);
    const haut = M.takeoffY - M.yLand;
    if (!noms.length && air > 1.1) noms.push(haut > 8 ? 'GROS AIR' : 'AIR');
    if (!noms.length) return;
    if (nFlip && nHalf) pts = Math.round(pts * 1.4); // combinaison
    if (nHalf % 2) noms.push('SWITCH');
    if (run) { run.pts += pts; run.tricks++; }
    montrer(`${noms.join(' + ')}<br><span style="font-size:24px;color:#ffd84d">+${nf(pts)}</span>`);
    audio.ping?.();
  }
  function chute(pourquoi) {
    M.crash = 1.7;
    M.flip = 0; M.spin = 0; M.airT = 0;
    if (run) run.chutes++;
    audio.crash?.();
    navigator.vibrate?.(60);
    montrer(`🤕 CHUTE !<br><span style="font-size:18px">${pourquoi}</span>`, 1600);
  }

  function start(mode) {
    const p = ctx.playerPos?.() ?? ctx.camera.position;
    M.mode = mode; M.x = p.x; M.z = p.z; M.y = H(p.x, p.z); M.vx = 0; M.vz = 0; M.vy = 0; M.air = false;
    M.yaw = ctx.lookYaw?.() ?? 0;
    M.yPied = M.sp0 = M.sr0 = M.dOff = undefined; M.pose = null;
    ctx.rangerArme?.();
    ctx.rideFollow?.(follow);
    hud.style.display = 'block';
  }
  function stop(msg) {
    const was = M.mode;
    finRun();
    M.mode = null;
    M.flip = M.spin = M.roll = M.charge = 0; M.crash = 0;
    if (was === 'vol') ctx.armsHold = null;
    M.tuck = 0;
    ctx.selfPose = null; state.pitchMin = null;
    ctx.hideSelfBody = false;
    audio.wind?.(0);
    figure.style.opacity = '0';
    feet.visible = false; if (wing) wing.visible = false; batons.visible = false;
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
    if (ctx.isDriving?.() || ctx.remontees?.ride?.l || ctx.motoneige?.enSelle) return;
    const pp = ctx.playerPos?.() ?? ctx.camera.position;
    if (!M.mode && pp.y - H(pp.x, pp.z) > 1.6) return void ctx.notify?.('🎿 Pas de neige sous tes pieds : rejoins d’abord la pente.', 4000);
    if (!M.mode && neige(pp.x, pp.z) < 0.35) return void ctx.notify?.(SANS_NEIGE, 6500);
    if (!M.mode) { start('ski'); feet.visible = true; skis.visible = true; board.visible = false; ctx.notify?.(tactile() ? '🎿 Skis chaussés ! Joystick : côtés = tourner, arrière = chasse-neige. SAUT : sauter (maintenu = plus haut) ; en l\'air, joystick = figures. 🎿 : snowboard.' : '🎿 Skis chaussés ! Q/D carver, S chasse-neige. SAUT : sauter (maintenu = plus haut) ; en l\'air Z/S = salto, Q/D = cork. K : snowboard.', 8000); return; }
    if (M.mode === 'ski') { M.mode = 'board'; skis.visible = false; board.visible = true; ctx.notify?.('🏂 Snowboard ! K : retirer.'); return; }
    stop('🥾 À pied.');
  }
  function decoller() {
    if (M.mode === 'vol') return stop('🪂 Voile repliée.');
    if (ctx.isDriving?.() || ctx.remontees?.ride?.l || ctx.motoneige?.enSelle) return;
    const p = ctx.playerPos?.() ?? ctx.camera.position;
    const yaw = ctx.lookYaw?.() ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const h0 = Math.max(p.y, H(p.x, p.z)), h1 = H(p.x + fx * 40, p.z + fz * 40); // (p.y : aussi depuis une terrasse)
    if (!M.mode && h0 - h1 < 6) {
      ctx.notify?.('🪂 Il faut une pente qui descend devant toi : place-toi face à la vallée, en haut d\'une remontée.', 5000);
      return;
    }
    const wasSki = M.mode;
    if (wasSki) { feet.visible = false; batons.visible = false; finRun(); ctx.selfPose = null; state.pitchMin = null; ctx.hideSelfBody = false; audio.wind?.(0); M.flip = M.spin = M.roll = 0; }
    if (!M.mode) start('vol');
    M.mode = 'vol'; M.yaw = yaw; M.spd = 10; M.air = true; M.vy = 0;
    M.y = Math.max(M.y, wasSki ? -1e9 : h0, H(M.x, M.z)) + 1.5;
    M.frein = [0, 0]; sortirVoile();
    state.engin = { eq: EQ_PARACHUTE | EQ_PARAPENTE, vry: yaw };
    ctx.notify?.(tactile() ? '🪂 Décollage ! Joystick : côtés = virer, avant = accélérer, arrière = freiner. Cherche les thermiques.' : '🪂 Décollage ! Q/D virer, Z accélérateur, S freins. Cherche les thermiques. Y : se poser.', 7000);
  }
  // voile ouverte en plein vol (wingsuit.js) : l'élan se perd en deux secondes
  function ouvrirVoile({ x, y, z, yaw, spd = 10, vy = 0 }) {
    start('vol');
    Object.assign(M, { mode: 'vol', x, y, z, yaw, spd, air: true, vy: 0, bank: 0, elan: vy });
    M.frein = [0, 0]; sortirVoile();
    state.engin = { eq: EQ_PARACHUTE | EQ_PARAPENTE, vry: yaw };
    ctx.notify?.(tactile() ? '🪂 Sous voile ! Joystick : côtés = virer, arrière = freiner. Pose-toi où tu veux.' : '🪂 Sous voile ! Q/D virer, S freins. Pose-toi où tu veux.', 5000);
  }
  // NEIGE SOUS LES SKIS : l'été on ne chausse qu'en altitude (montagne.js, neigeAt)
  const neige = (x, z) => ctx.montagne?.neigeAt?.(x, z) ?? 1;
  const SANS_NEIGE = `🌱 Pas de neige ici en cette saison. Monte au-dessus de ${nf(ctx.montagne?.snowLine ?? 0)} m : l’aiguille du Midi (🚡 ou bouton ⛰️), les glaciers, le Mont Blanc.`;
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
    M.flip = M.spin = M.roll = M.charge = 0; M.crash = 0;
    M.yaw = ctx.lookYaw?.() ?? M.yaw;
    ctx.rideFollow?.(follow);
    feet.visible = true;
    hud.style.display = 'block';
  }
  // téléportation (points de départ, sommets.js) skis aux pieds : on repart de là
  function placer(x, z) {
    if (M.mode !== 'ski' && M.mode !== 'board') return;
    finRun();
    M.x = x; M.z = z; M.y = H(x, z); M.vx = M.vz = M.vy = 0; M.air = false;
    M.flip = M.spin = M.roll = M.charge = 0; M.crash = 0;
  }
  ctx.glisse = { cycleSki, decoller, ouvrirVoile, reprendre, placer, retirer: () => { if (M.mode) stop(); }, etat: M, pisteAt, fx: neigeFx, get run() { return run; }, get batons() { return batons.visible; } };

  // ---------- physique
  const G = 9.81;
  const VMAX = 42; // 150 km/h (Polo : « si on peut aller à 150 »)
  ctx.updatables.push((dt) => {
    if (!M.mode) return;
    if (ctx.remontees?.ride?.l) { feet.visible = false; batons.visible = false; hud.style.display = 'none'; if (run) finRun(); ctx.selfPose = null; state.pitchMin = null; audio.wind?.(0); return; } // en cabine / sur le siège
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
      M.vy = lift - sink + (M.elan ?? 0);
      if (M.elan) { M.elan *= Math.exp(-2.4 * dt); if (Math.abs(M.elan) < 0.05) M.elan = 0; } // (reste de la chute à l'ouverture)
      const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw);
      M.x += fx * M.spd * dt + 1.2 * dt; // petit vent d'ouest
      M.z += fz * M.spd * dt;
      M.y += M.vy * dt;
      // rocher ou bâtiment devant la voile (aiguille du Midi) : on rebondit
      if (ctx.montagne?.dansRocher?.(M.x, M.z, M.y)) { M.x -= fx * M.spd * dt * 3; M.z -= fz * M.spd * dt * 3; M.yaw += 2.4 * dt * (M.bank < 0 ? 1 : -1) * 6; M.spd = 6; }
      const g = ctx.montagne?.solVol?.(M.x, M.z, M.y) ?? H(M.x, M.z);
      if (M.y <= g + 0.2) {
        M.y = g;
        stop(`🪂 Posé ! ${Math.round(g)} m.`);
        (ctx.rideTick ?? ctx.teleport)?.(M.x, g + 0.05, M.z);
        return;
      }
      { const k = Math.min(1, dt * 5), b = ax.fwd < -0.3 ? 0.85 : 0; M.frein = [-1, 1].map((c, i) => M.frein[i] + (Math.min(1, b + Math.max(0, turn * c) * 0.7) - M.frein[i]) * k); } // une main descend du côté où l'on tourne, les deux pour freiner
      if (state.engin) state.engin.vry = M.yaw;
      M.hudT -= dt;
      if (M.hudT <= 0) {
        M.hudT = 0.2;
        hud.textContent = `🪂 ${Math.round(M.spd * 3.6)} km/h · ${M.vy >= 0 ? '↑' : '↓'} ${Math.abs(M.vy).toFixed(1).replace('.', ',')} m/s · altitude ${Math.round(M.y)} m · sol ${Math.max(0, Math.round(M.y - g))} m plus bas`;
      }
    } else {
      // ski / snowboard
      const board = M.mode === 'board';
      const sp = Math.hypot(M.vx, M.vz);
      const t = performance.now() / 1000;
      if (figT > 0 && (figT -= dt) <= 0) figure.style.opacity = '0';
      // chute : on glisse sur les fesses quelques instants, sans commandes
      const ctl = M.crash > 0 ? { fwd: 0, strafe: 0 } : ax;
      if (M.crash > 0) M.crash -= dt;
      const turn = ctl.strafe ?? 0;
      if (!M.air) M.yaw -= turn * (board ? 1.7 : 1.9) * dt * (sp < 3 ? 1.3 : 1);
      const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw), rx = Math.cos(M.yaw), rz = -Math.sin(M.yaw);
      // saut : ESPACE / SAUT ; maintenu, on se baisse et on saute plus haut
      const held = M.crash <= 0 && (ctx.jumpHeld?.() ?? false);
      if (!M.air && held) M.charge = Math.min(1, M.charge + dt / 0.7);
      let saut = false;
      if (!M.air && M.held && !held && M.crash <= 0) saut = true;
      M.held = held;
      // pas de descente en cours : elle commence dès qu'on file
      if (!run && sp > 4 && M.crash <= 0) debutRun();
      if (!M.air) {
        const [gx, gz] = grad(M.x, M.z), k = 1 / (1 + gx * gx + gz * gz);
        M.vx += -G * gx * k * dt; M.vz += -G * gz * k * dt;
        let vf = M.vx * fx + M.vz * fz, vl = M.vx * rx + M.vz * rz;
        const lostL = Math.abs(vl);
        // à grande vitesse une carre qui accroche = chute
        if (M.crash <= 0 && lostL > 19 && sp > 36) chute('carre accrochée'); // (seulement en vrai travers à fond)
        vl *= Math.exp(-(M.crash > 0 ? 1.2 : board ? 3.6 : 5.2) * dt); // les carres mordent
        if (ctl.fwd < -0.3) vf *= Math.exp(-1.6 * dt); // chasse-neige / dérapage
        // pousser sur les bâtons, par à-coups (planté, poussée, retour), en pas de patineur
        M.pousse = !board && ctl.fwd > 0.3 && Math.abs(vf) < 7;
        if (M.pousse) { M.pouT = (M.pouT ?? 0.3) + dt / 0.95; const ph = M.pouT % 1; vf += (ph > 0.3 && ph < 0.75 ? 6.4 : 0.5) * dt; }
        else { M.pouT = undefined; if (board && ctl.fwd > 0.3 && Math.abs(vf) < 6) vf += 2.6 * dt; }
        // plus de neige : l'herbe freine, puis on déchausse
        const nk = neige(M.x, M.z), herbe = nk < 0.3 ? (0.3 - nk) * 40 : 0;
        M.herbeT = herbe > 2 ? (M.herbeT ?? 0) + dt : 0;
        const v = Math.hypot(vf, vl), fr = (0.14 + herbe + 0.0017 * v * v + (M.crash > 0 ? 7.5 : 0)) * dt; // (moins de frottement sur le plat : ça glisse)
        const kf = v > fr ? (v - fr) / v : 0;
        vf *= kf; vl *= kf;
        M.vx = fx * vf + rx * vl; M.vz = fz * vf + rz * vl;
        const vv = Math.hypot(M.vx, M.vz);
        if (vv > VMAX) { M.vx *= VMAX / vv; M.vz *= VMAX / vv; }
        audio.skid?.(Math.min(1, lostL / 6 + (ctl.fwd < -0.3 ? Math.min(1, vv / 12) * 0.6 : 0)) * 0.7);
        // au-delà de ~100 km/h ça vibre et ça louvoie (de plus en plus)
        const k2 = Math.max(0, (vv - 28) / (VMAX - 28));
        M.wob += dt * (6 + vv * 0.15);
        M.yaw += Math.sin(M.wob) * Math.sin(M.wob * 0.37 + 1.3) * k2 * 0.9 * dt;
        M.roll = Math.sin(M.wob * 1.9) * 0.035 * k2 - turn * Math.min(1, vv / 20) * 0.12;
        if (saut) {
          M.vy = 3.6 + 4.8 * M.charge;
          M.air = true; M.takeoffY = M.y; M.airT = 0; M.flip = 0; M.spin = 0; M.flipV = 0; M.spinV = 0;
          M.y += 0.05;
        }
        if (!M.held) M.charge = Math.max(0, M.charge - dt * 4);
      } else {
        audio.skid?.(0);
        // figures : Z / joystick devant = frontflip, S / derrière = backflip,
        // Q / D = cork (vrille désaxée)
        M.airT += dt;
        M.flipV += ((-ctl.fwd * 6.4) - M.flipV) * Math.min(1, dt * 6);
        M.spinV += ((-turn * 7.2) - M.spinV) * Math.min(1, dt * 6);
        M.flip += M.flipV * dt; M.spin += M.spinV * dt;
        if (Math.abs(ctl.fwd) > 0.3) M.flipDir = Math.sign(ctl.fwd);
        M.roll = -0.55 * Math.sin(M.spin) * Math.min(1, Math.abs(M.spin)); // désaxé : « cork »
        M.charge = Math.max(0, M.charge - dt * 4);
      }
      if (M.herbeT > 0.9 && Math.hypot(M.vx, M.vz) < 2.5) { stop('🌱 Fin de la neige : tu déchausses. Plus haut, ça glisse encore.'); return; }
      // obstacles : chalets, gares (colliders) et troncs des épicéas
      const vAvant = Math.hypot(M.vx, M.vz);
      let [nx, nz] = skiCollide(ctx, M, M.x + M.vx * dt, M.z + M.vz * dt);
      const vApres = Math.hypot(M.vx, M.vz);
      if (M.crash <= 0 && vAvant - vApres > 11) chute('dans le mur !');
      const arbre = ctx.montagne?.arbreProche?.(nx, nz, 0.75);
      if (arbre && (M.air ? M.y - H(nx, nz) < 4 : true)) {
        const [tx, tz, d] = arbre, ux = (nx - tx) / (d || 1), uz = (nz - tz) / (d || 1);
        nx = tx + ux * 0.8; nz = tz + uz * 0.8;
        if (M.crash <= 0 && vAvant > 8) chute('un sapin !');
        const vn = M.vx * ux + M.vz * uz;
        if (vn < 0) { M.vx -= ux * vn * 1.3; M.vz -= uz * vn * 1.3; }
        M.vx *= 0.4; M.vz *= 0.4;
      }
      const gN = H(nx, nz);
      if (!M.air) {
        // décolle si le sol s'en va plus vite qu'une chute libre (bosses)
        const yBall = M.y + M.vy * dt - 0.5 * G * dt * dt;
        if (gN < yBall - Math.min(0.35, 9 * dt) && Math.hypot(M.vx, M.vz) > 8) { M.air = true; M.y = yBall; M.takeoffY = M.y; M.airT = 0; M.flip = M.spin = M.flipV = M.spinV = 0; }
        else { M.vy = (gN - M.y) / dt; M.y = gN; }
      } else {
        M.vy -= G * dt;
        M.y += M.vy * dt;
        if (M.y <= gN) {
          // choc à la réception : vitesse perpendiculaire à la pente
          const [gx, gz] = grad(nx, nz), l = Math.hypot(gx, 1, gz);
          const impact = Math.max(0, -(M.vx * -gx + M.vy * 1 + M.vz * -gz) / l);
          M.y = gN; M.air = false; M.vy = gx * M.vx + gz * M.vz; M.yLand = gN; // (vitesse verticale du sol suivi : sinon on redécolle aussitôt sur une pente raide)
          if (M.crash <= 0) reception(impact);
          else { M.flip = 0; M.spin = 0; }
        }
      }
      M.x = nx; M.z = nz;
      // jamais hors du monde
      const B = (ctx.worldBound ?? 11500) - 60;
      M.x = Math.max(-B, Math.min(B, M.x)); M.z = Math.max(-B, Math.min(B, M.z));
      if (M.crash > 0) M.roll = Math.sin(M.crash * 9) * 0.25 * Math.min(1, M.crash);
      // skis sous les pieds (le corps est 0,3 m en retrait de l'œil : selfBody.js)
      const vis = M.yaw + M.spin, bx = Math.sin(vis) * 0.3, bz = Math.cos(vis) * 0.3;
      // posés à plat SUR la pente (sinon la planche s'enfonçait d'un bout)
      // … et SANS à-coups (Polo : « ils clignotent d'avant en arrière ») : sur les
      // bosses on décolle / retombe d'une image à l'autre, et la pose sautait
      // entre « à plat sur la pente » et « à l'horizontale ». Inclinaison et
      // hauteur sont lissées ; en l'air les skis gardent la dernière pente.
      if (!M.air) {
        const [ggx, ggz] = grad(M.x, M.z);
        const tp = Math.atan(ggx * -Math.sin(vis) + ggz * -Math.cos(vis)), tr = Math.atan(ggx * Math.cos(vis) + ggz * -Math.sin(vis));
        const kq = Math.min(1, dt * 9);
        M.sp0 = (M.sp0 ?? tp) + (tp - (M.sp0 ?? tp)) * kq;
        M.sr0 = (M.sr0 ?? tr) + (tr - (M.sr0 ?? tr)) * kq;
        M.dOff = H(M.x + bx, M.z + bz) - M.y; // écart de sol entre l'œil et les pieds
      } else if (M.airT > 0.5) {
        const kq = Math.min(1, dt * 1.5);
        M.sp0 = (M.sp0 ?? 0) * (1 - kq); M.sr0 = (M.sr0 ?? 0) * (1 - kq); M.dOff = (M.dOff ?? 0) * (1 - kq);
      }
      const sp0 = M.sp0 ?? 0, sr0 = M.sr0 ?? 0;
      // hauteur : au sol, le sol sous les pieds, exactement ; en l'air, le même écart qu'au décollage
      M.yPied = (M.air ? M.y + (M.dOff ?? 0) : H(M.x + bx, M.z + bz)) + 0.03;
      const pieds = { x: M.x + bx, y: M.yPied, z: M.z + bz };
      if (M.secousse > 0) M.secousse = Math.max(0, M.secousse - dt * 2.2);
      // regard vers le bas limité skis aux pieds (le corps n'est pas fait pour être vu d'aplomb)
      state.pitchMin = M.air && (Math.abs(M.flip) > 0.2 || Math.abs(M.spin) > 0.2) ? null : -0.95;
      {
        const pousse = !M.air && M.pousse && M.crash <= 0, ph = (M.pouT ?? 0) % 1, vq = Math.hypot(M.vx, M.vz);
        const frein = !M.air && ctl.fwd < -0.3;
        if (!board) {
          const kq = Math.min(1, dt * 10);
          skiG.forEach((sg, i) => {
            let a = 0, dx = 0;
            if (pousse) { const kk = Math.floor(M.pouT ?? 0) % 2 === i ? Math.sin(Math.PI * ph) : 0; a = 0.34 * kk; dx = 0.11 * kk; } // le ski chasse sur le côté
            else if (frein) { a = -0.26; dx = 0.08; } // chasse-neige : spatules rapprochées
            const rz = M.air ? 0 : -turn * 0.2 * Math.min(1, vq / 8); // prise de carre
            sg.a += (a - sg.a) * kq; sg.dx += (dx - sg.dx) * kq; sg.rz += (rz - sg.rz) * kq;
            sg.g.rotation.set(0, -sg.c * sg.a, sg.rz);
            sg.g.position.x = sg.c * sg.dx;
          });
        }
        batons.visible = !board && !state.weaponEquipped;
        if (batons.visible) poserBatons(dt, { pousse, ph, vv: vq, turn, air: M.air, crash: M.crash > 0, frein });
      }
      neigeFx.step(dt, { x: pieds.x, y: pieds.y, z: pieds.z, fx: -Math.sin(vis), fz: -Math.cos(vis), vx: M.vx, vz: M.vz, air: M.air, board, brake: ctl.fwd < -0.3, crash: M.crash > 0 });
      // corps : jambes immobiles, genoux pliés (accroupi en saut chargé, en schuss, en chute)
      const vv = Math.hypot(M.vx, M.vz);
      // EN CHAISE (27/12/2026, Polo : « il est un genou à terre ») : le clip « accroupi » d'un soldat posait un genou dans la neige
      const kt = Math.max(M.crash > 0 ? 1 : 0, M.charge, M.air && M.airT > 0.3 ? 0.75 : 0, M.air ? 0 : sm(9, 24, vv) * (1 - 0.5 * Math.min(1, Math.abs(turn))));
      M.tuck += ((M.air ? 0 : kt) - M.tuck) * Math.min(1, dt * 5);
      M.plie = (M.plie ?? 0) + (kt - (M.plie ?? 0)) * Math.min(1, dt * 7);
      const cap = board ? 1.35 : 0;
      const pied = (c) => { // fixations : dans le repère des skis (écart des skis compris) ou de la planche
        const g = board ? null : skiG[c < 0 ? 0 : 1];
        const q = board ? cheville(0, 0.12, c * 0.26, cap, sp0, sr0) : cheville(c * 0.12 + (g?.g.position.x ?? 0), 0.12, 0.12, 0, sp0, sr0);
        return q;
      };
      const corps = { yaw: vis + cap, anchorYaw: vis, x: pieds.x, y: pieds.y, z: pieds.z, crouch: false, posture: chaise(M.plie, { l: pied(-1), r: pied(1) }) };
      corps.posture.vol = M.air;
      M.pose = [pieds.x, pieds.y, pieds.z, M.flip + sp0, vis, M.roll * 0.5 + sr0, corps]; // appliquée par follow()
      if (!ctx.selfPose) ctx.selfPose = corps;
      ctx.hideSelfBody = M.air && (Math.abs(M.flip) > 0.4 || Math.abs(M.spin) > 0.6);
      audio.wind?.(Math.max(0, (vv - 6) / (VMAX - 6)) + (M.air ? 0.15 : 0));
      if (run) {
        run.vMax = Math.max(run.vMax, vv);
        run.yMin = Math.min(run.yMin, M.y);
        // arrêt prolongé : la descente est finie
        if (!M.air && vv < 1.2) { run.arret += dt; if (run.arret > 2.5) finRun(); } else run.arret = 0;
      }
      const g = M.hudT;
      M.hudT -= dt;
      if (g <= 0) {
        M.hudT = 0.25;
        M.piste = pisteAt(M.x, M.z);
        const ps = M.piste ? ` · piste ${NOMS[M.piste.d] ?? ''}${M.piste.n ? ` « ${M.piste.n} »` : ''}` : ' · hors-piste';
        const pts = run ? Math.max(0, (run.y0 - run.yMin) * 3 + run.pts - run.chutes * 500) : 0;
        hud.textContent = `${board ? '🏂' : '🎿'} ${Math.round(vv * 3.6)} km/h · ${Math.round(M.y)} m${ps}${run ? ` · ⭐ ${nf(pts)}` : ''}`;
      }
    }
    // le regard suit le cap (souris libre par-dessus)
    const d = M.yaw - yaw0;
    if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
  });
  return ctx.glisse;
}
