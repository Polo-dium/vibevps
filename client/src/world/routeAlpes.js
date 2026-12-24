// COURSE LYON → MONT BLANC (18/12/2026, demande de Polo : « une route
// stylisée… qu'on puisse en faire une course… un chrono… pas trop long »).
// Monde `?ville=route` : relief et décor de base générés par
// routeAlpesGen.js et bâtis par montagne.js ; ce module ajoute la course :
//   - MARQUAGE (rives continues, axe en pointillés, continu dans les virages
//     serrés), BALISES blanches à bande noire et catadioptre tous les 24 m,
//     GLISSIÈRES galvanisées à l'extérieur des virages, au-dessus des talus et
//     le long du lac (colliders `seg` : on rebondit dessus), PANNEAUX de
//     virage à chevrons, panneaux d'entrée des hameaux.
//   - ARCHES gonflables : DÉPART, 5 points de passage, ARRIVÉE à
//     Chamonix ; ligne à damier peinte sur la chaussée.
//   - ÉGLISE du village au clocher à bulbe, VACHES tarines dans les prés.
//   - VOITURE ou MOTO (machine.js) : la sienne, sur la grille (coupé par
//     défaut, panneau « Choisir sa machine » à côté) ; E pour monter / descendre.
//   - CHRONO : part au passage de la ligne, temps intermédiaires comparés au
//     record personnel (voitures et motos à part, `CLES`), arrivée → score
//     `route-alpes` ou `route-alpes-moto` (36 000 − dixièmes, comme les autres courses) et
//     choix : continuer vers Chamonix / recommencer. Retour arrière (↩ ou
//     Retour arrière) = reprendre au départ.
import { entrerTunnel, raccord } from './raccordAlpes.js';
import { cadre } from '../cadre.js';
import { tubeDroit, passage } from './tunnelDroit.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { creerMachine, lancer, vitesseMax } from './machine.js';
import { TEINTES } from './motoModele.js';
import { lodInstances } from '../render/instlod.js';
import { roadPose } from './roadPose.js';
import { ROAD_W } from './routeAlpesGen.js';
import { TUN_HW, TUN_MUR, TUN_CLE, TUN_PAS, tunnelDecor } from './tunnelDecor.js';
import { ouvrirChoix } from '../ui/choix.js';

const VOITURES = [
  ['coupe', 'le coupé', 0xc8102e], ['sport', 'la sportive', 0xf2c230], ['gt', 'la GT', 0x265c7a], ['berline', 'la berline', 0x1d3f7a],
  ['cabrio', 'le cabriolet', 0x2a8f5a], ['suv', 'le SUV', 0xe9e7e2], ['citadine', 'la citadine', 0xff7a1a],
  ['moto', 'la moto', TEINTES[0]], // (classement et record à part)
];
const REGLAGE = { vmax: 1.4, acc: 1.2, vmaxMoto: 1.35, accMoto: 1.6 }; // (route de montagne fermée : 140 à 212 km/h en pointe)
const CLES = { auto: 'lyon_route_alpes', moto: 'lyon_route_alpes_moto' }, JEUX = { auto: 'route-alpes', moto: 'route-alpes-moto' }; // (tracé long du 19/12/2026 : records à part)
const fmt = (ms) => {
  const t = Math.max(0, Math.round(ms / 100));
  return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')},${t % 10}`;
};

// boîte colorée (couleurs de sommets), tournée de `yaw` autour de y
function boite(sx, sy, sz, col, x = 0, y = 0, z = 0, yaw = 0) {
  const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed();
  if (yaw) g.rotateY(yaw);
  g.translate(x, y, z);
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
function texte(lignes, { w = 1024, h = 256, fond = '#ffffff', bord = null, coul = '#111', taille = 110, damier = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = fond; g.fillRect(0, 0, w, h);
  if (damier) {
    const q = h / 4;
    for (let y = 0; y < 2; y++) for (let x = 0; x * q < w; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      g.fillRect(x * q, y * q * 0.5, q, q * 0.5); g.fillRect(x * q, h - q + y * q * 0.5, q, q * 0.5);
    }
  }
  if (bord) { g.strokeStyle = bord; g.lineWidth = h * 0.07; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); }
  g.fillStyle = coul; g.textAlign = 'center'; g.textBaseline = 'middle';
  const L = [].concat(lignes);
  L.forEach((l, i) => {
    const t = i === 0 ? taille : taille * 0.62;
    g.font = `800 ${t}px system-ui, sans-serif`;
    let tt = t;
    while (g.measureText(l).width > w * 0.9 && tt > 20) { tt -= 4; g.font = `800 ${tt}px system-ui, sans-serif`; }
    g.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * taille * 0.9);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function buildCourse(ctx, data, { controls, notify, submitScore, isTouch } = {}) {
  const scene = ctx.scene;
  const C = data.course;
  const { xs, zs, step, L, sDepart, sArrivee, portes } = C;
  const n = xs.length;
  // (la même course sert à la montée du Mont Verdun, coteVerdun.js : textes, records et réglages à elle)
  const RG = C.reglage ?? REGLAGE, KL = C.cles ?? CLES, JX = C.jeux ?? JEUX, TX = C.textes ?? null;
  const Hsurf = (x, z) => ctx.montagne?.H?.(x, z) ?? ctx.terrainHeight(x, z);
  const iOf = (s) => Math.max(0, Math.min(n - 1, Math.round(s / step)));
  // ---------- TUNNELS (19/12/2026) : la chaussée passe SOUS le relief. `solTunnel`
  // rend le sol du tube à qui se trouve dans son emprise ; `H` = sol de la route.
  const TUN = (C.tunnels ?? []).map((t) => {
    const i0 = iOf(t.s0), i1 = iOf(t.s1);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = i0; i <= i1; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]); }
    return { ...t, i0, i1, x0: x0 - 8, x1: x1 + 8, z0: z0 - 8, z1: z1 + 8, ouvert0: i0 > 0, ouvert1: i1 < n - 1 };
  });
    const inTunI = (i, marge = 0) => TUN.some((t) => i >= t.i0 - marge && i <= t.i1 + marge);
  const solTunnel = (x, z) => {
    for (const t of TUN) {
      if (x < t.x0 || x > t.x1 || z < t.z0 || z > t.z1) continue;
      let b = t.i0, bd = Infinity;
      for (let i = t.i0; i <= t.i1; i += 4) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
      for (let i = Math.max(t.i0, b - 4); i <= Math.min(t.i1, b + 4); i++) { const d = (xs[i] - x) ** 2 + (zs[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
      if (bd < (TUN_HW + 0.6) ** 2) return C.ys[b];
    }
    return null;
  };
  const H = (x, z) => solTunnel(x, z) ?? Hsurf(x, z);
  const ys = new Float32Array(n);
  for (let i = 0; i < n; i++) ys[i] = inTunI(i) ? C.ys[i] : Hsurf(xs[i], zs[i]);
  if (TUN.length) {
    // (ctx.solY = pieds de qui demande : au-dessus de la montagne on garde le relief)
    const base = ctx.terrainHeight;
    ctx.dansTunnel = (x, z) => solTunnel(x, z) !== null;
    ctx.terrainHeight = (x, z) => {
      const y = solTunnel(x, z);
      return y !== null && (ctx.solY === undefined || ctx.solY < y + 9) ? y : base(x, z);
    };
  }
  // tangente (ux, uz) et gauche (lx, lz) = (uz, −ux) : x = est, z = sud
  const tan = (i) => {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  };
  // courbure signée (> 0 : on tourne vers la gauche), lissée sur ±10 m
  const courb = new Float32Array(n);
  for (let i = 5; i < n - 5; i++) {
    const [ax, az] = tan(i - 5), [bx, bz] = tan(i + 5);
    const cr = ax * bz - az * bx; // > 0 : rotation vers +z (droite quand on va vers l'est)
    courb[i] = -Math.asin(Math.max(-1, Math.min(1, cr))) / (10 * step);
  }
  const yawAt = (i) => { const [ux, uz] = tan(i); return Math.atan2(-ux, -uz); };
  const HALFW = (C.largeur ?? ROAD_W) / 2;
  const scene0 = new THREE.Group();
  scene0.name = 'course';
  scene.add(scene0);
  const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  let prolonge = null; // bout du tunnel des Chavants prolongé hors du monde (cadre.js)
  let amont = null; // fond du tunnel du Vuache prolongé vers Lyon (cadre.js)
  if (TUN.length) batirTunnels();

  // ---------- marquage au sol (par tronçons de 300 m, masqués de loin)
  {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const CH = 150;
    const blanc = [0.93, 0.93, 0.9];
    const chunks = [];
    for (let c0 = 0; c0 < n - 1; c0 += CH) {
      const pos = [], col = [];
      const ligne = (i, off, w) => {
        const [ax, az] = tan(i), [bx, bz] = tan(i + 1);
        const P = (k, kx, kz, o) => [xs[k] + kz * o, 0, zs[k] - kx * o];
        const q = [P(i, ax, az, off - w / 2), P(i, ax, az, off + w / 2), P(i + 1, bx, bz, off + w / 2), P(i + 1, bx, bz, off - w / 2)];
        for (const v of q) v[1] = H(v[0], v[2]) + 0.19;
        for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(...q[k]); col.push(...blanc); }
      };
      for (let i = c0; i < Math.min(n - 1, c0 + CH); i++) {
        ligne(i, HALFW - 0.25, 0.15); ligne(i, -(HALFW - 0.25), 0.15);
        const s = i * step;
        const serre = Math.abs(courb[i]) > 1 / 140;
        if (serre || s % 12 < 4) ligne(i, 0, 0.13);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.name = 'marquage';
      const im = Math.min(n - 1, c0 + CH / 2);
      m.userData.c = [xs[im], zs[im]];
      scene0.add(m);
      chunks.push(m);
    }
    // lignes à damier du départ et de l'arrivée, peintes en travers
    const dam = texte('', { w: 512, h: 64, fond: '#fff', damier: true });
    dam.wrapS = THREE.RepeatWrapping;
    for (const s of [sDepart, sArrivee]) {
      const i = iOf(s), [ux, uz] = tan(i);
      const g = new THREE.PlaneGeometry(HALFW * 2, 1.1, 8, 1);
      g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      const yaw = Math.atan2(ux, uz); // le plan regarde le long de la route
      for (let k = 0; k < p.count; k++) {
        const lx = p.getX(k), lz = p.getZ(k);
        const x = xs[i] + lx * Math.cos(yaw) + lz * Math.sin(yaw), z = zs[i] - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        p.setXYZ(k, x, H(x, z) + 0.2, z);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: dam, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
      m.name = 'ligne-damier';
      scene0.add(m);
    }
    let tC = 0;
    ctx.updatables.push((dt) => {
      tC -= dt;
      if (tC > 0) return;
      tC = 0.5;
      const p = ctx.playerPos?.();
      if (!p) return;
      const D = 1300 + Math.max(0, p.y - H(p.x, p.z)) * 2;
      for (const m of chunks) m.visible = Math.hypot(m.userData.c[0] - p.x, m.userData.c[1] - p.z) < D;
    });
  }

  // ---------- glissières : extérieur des virages, au-dessus des talus, au lac
  const lakeQ = (x, z) => {
    if (!C.lake) return 9;
    const k = C.lake, dx = x - k.x, dz = z - k.z;
    return Math.hypot((dx * k.ux + dz * k.uz) / k.ax, (dx * k.rx + dz * k.rz) / k.az);
  };
  const rails = [[], []]; // côté gauche (0) / droit (1) : besoin par échantillon
  for (let i = 0; i < n; i++) {
    const [ux, uz] = tan(i);
    for (const side of [0, 1]) {
      const sg = side ? -1 : 1; // gauche = +1 sur (uz, −ux)
      const ox = xs[i] + uz * sg * 10, oz = zs[i] - ux * sg * 10;
      const ext = (courb[i] > 1 / 210 && side === 1) || (courb[i] < -1 / 210 && side === 0);
      const talus = H(ox, oz) < ys[i] - 2.4;
      const lac = lakeQ(ox, oz) < 1.35;
      rails[side][i] = ext || talus || lac ? 1 : 0;
    }
  }
  const nearStart = (i) => Math.abs(i * step - sDepart) < 40 || Math.abs(i * step - sArrivee) < 40 || inTunI(i, 16) || !!C.croise?.[i];
  for (const r of rails) {
    // dilatation ±12 m, puis on retire les tronçons de moins de 30 m
    const d = Uint8Array.from(r);
    for (let i = 0; i < n; i++) if (r[i]) for (let k = Math.max(0, i - 6); k <= Math.min(n - 1, i + 6); k++) d[k] = 1;
    for (let i = 0; i < n; i++) r[i] = d[i] && !nearStart(i) ? 1 : 0;
    let i = 0;
    while (i < n) {
      if (!r[i]) { i++; continue; }
      let j = i;
      while (j < n && r[j]) j++;
      if (j - i < 15) for (let k = i; k < j; k++) r[k] = 0;
      i = j;
    }
  }
  {
    const pos = [], col = [];
    const postes = [];
    const OFF = HALFW + 1.15;
    const galva = [0.66, 0.68, 0.7], sombre = [0.42, 0.44, 0.46];
    for (const side of [0, 1]) {
      const r = rails[side], sg = side ? -1 : 1;
      let i = 0;
      while (i < n) {
        if (!r[i]) { i++; continue; }
        let j = i;
        while (j < n - 1 && r[j + 1]) j++;
        // lisse en W : deux bandes (haut clair, bas sombre), double face
        for (let k = i; k < j; k++) {
          const P = (q, y0) => { const [ux, uz] = tan(q); const x = xs[q] + uz * sg * OFF, z = zs[q] - ux * sg * OFF; return [x, H(x, z) + y0, z]; };
          for (const [y0, y1, c] of [[0.5, 0.64, sombre], [0.64, 0.8, galva]]) {
            const a = P(k, y0), b = P(k + 1, y0), a2 = P(k, y1), b2 = P(k + 1, y1);
            for (const q of [a, b, b2, a, b2, a2]) { pos.push(...q); col.push(...c); }
          }
          if (k % 2 === 0) postes.push(P(k, 0));
          // collision : un tronçon tous les 6 m
          if (k % 3 === 0 || k === j - 1) {
            const e = Math.min(j, k + 3), a = P(k, 0), b = P(e, 0);
            ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.4, maxX: Math.max(a[0], b[0]) + 0.4, minZ: Math.min(a[2], b[2]) - 0.4, maxZ: Math.max(a[2], b[2]) + 0.4, minY: Math.min(a[1], b[1]) - 0.6, maxY: Math.max(a[1], b[1]) + 1.0, seg: [a[0], a[2], b[0], b[2]] });
          }
        }
        i = j + 1;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.name = 'glissieres';
    scene0.add(m);
    const pg = boite(0.1, 0.85, 0.14, 0x6f7275, 0, 0.42, 0);
    const pm = new THREE.InstancedMesh(pg, vcMat, postes.length);
    const M = new THREE.Matrix4();
    postes.forEach(([x, y, z], k) => pm.setMatrixAt(k, M.makeTranslation(x, y, z)));
    pm.name = 'glissieres-poteaux';
    scene0.add(pm);
    lodInstances(pm, { maxD: 260 });
    C.glissieres = postes.length;
  }

  // ---------- balises de bord de route (blanches, bande noire, catadioptre)
  {
    const geo = mergeGeometries([
      boite(0.12, 1.0, 0.12, 0xf2f2ee, 0, 0.5, 0),
      boite(0.125, 0.2, 0.125, 0x161616, 0, 0.82, 0),
      boite(0.06, 0.1, 0.02, 0xff7a10, 0, 0.82, -0.065),
    ]);
    const spots = [];
    for (let s = 12; s < L; s += 24) {
      const i = iOf(s), [ux, uz] = tan(i);
      for (const sg of [1, -1]) {
        const side = sg > 0 ? 0 : 1;
        if (rails[side][i] || inTunI(i, 4) || C.croise?.[i]) continue; // la glissière fait office de balise ; rien dans les tunnels
        const x = xs[i] + uz * sg * (HALFW + 1.4), z = zs[i] - ux * sg * (HALFW + 1.4);
        spots.push([x, H(x, z), z, yawAt(i)]);
      }
    }
    const im = new THREE.InstancedMesh(geo, vcMat, spots.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    spots.forEach(([x, y, z, yaw], k) => im.setMatrixAt(k, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S)));
    im.name = 'balises';
    scene0.add(im);
    lodInstances(im, { maxD: 320 });
  }

  // ---------- panneaux de virage à chevrons (extérieur des virages serrés)
  {
    const chev = (() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 192;
      const g = c.getContext('2d');
      g.fillStyle = '#c4161c'; g.fillRect(0, 0, 256, 192);
      g.fillStyle = '#fff';
      for (const x0 of [36, 112, 188]) {
        g.beginPath(); g.moveTo(x0 + 30, 22); g.lineTo(x0 - 26, 96); g.lineTo(x0 + 30, 170); g.lineTo(x0 + 2, 170); g.lineTo(x0 - 54, 96); g.lineTo(x0 + 2, 22); g.fill();
      }
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 184);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const spots = [];
    let last = -1e9;
    for (let i = 10; i < n - 10; i++) {
      const k = courb[i];
      if (Math.abs(k) < 1 / 130 || i * step - last < 16) continue;
      last = i * step;
      const [ux, uz] = tan(i), sg = k > 0 ? -1 : 1; // extérieur : à droite si on tourne à gauche
      const off = HALFW + 2.6;
      const x = xs[i] + uz * sg * off, z = zs[i] - ux * sg * off;
      spots.push([x, H(x, z), z, yawAt(i), k > 0 ? 1 : -1]);
    }
    const panel = new THREE.PlaneGeometry(0.9, 0.68);
    panel.translate(0, 1.35, 0);
    const pm = new THREE.InstancedMesh(panel, new THREE.MeshLambertMaterial({ map: chev, side: THREE.DoubleSide }), spots.length);
    const post = new THREE.InstancedMesh(boite(0.07, 1.4, 0.07, 0x8a8d90, 0, 0.7, 0.03), vcMat, spots.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), P = new THREE.Vector3();
    spots.forEach(([x, y, z, yaw, dir], k) => {
      // la flèche pointe vers l'intérieur du virage ; le panneau fait face au conducteur
      pm.setMatrixAt(k, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S.set(dir, 1, 1)));
      post.setMatrixAt(k, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S.set(1, 1, 1)));
    });
    pm.name = 'chevrons'; post.name = 'chevrons-mats';
    scene0.add(pm, post);
    lodInstances(pm, { maxD: 400 }); lodInstances(post, { maxD: 250 });
  }

  // ---------- panneaux plantés (deux mâts, plaque texturée)
  const panneau = (s, side, off, tex, w, h, hauteur = 1.4) => {
    const i = iOf(s), [ux, uz] = tan(i), sg = side;
    const x = xs[i] + uz * sg * off, z = zs[i] - ux * sg * off, y = H(x, z);
    const g = new THREE.Group();
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex }));
    plaque.position.y = hauteur + h / 2;
    const dos = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ color: 0x9a9da0 }));
    dos.position.y = hauteur + h / 2; dos.rotation.y = Math.PI; dos.position.z = -0.01;
    g.add(plaque, dos);
    for (const dx of [-w * 0.32, w * 0.32]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, hauteur + h, 0.07), new THREE.MeshLambertMaterial({ color: 0x8a8d90 }));
      m.position.set(dx, (hauteur + h) / 2, -0.04);
      g.add(m);
    }
    g.position.set(x, y, z);
    g.rotation.y = yawAt(i); // face au conducteur qui arrive
    g.name = 'panneau';
    scene0.add(g);
    ctx.colliders.push({ minX: x - 0.4, maxX: x + 0.4, minZ: z - 0.4, maxZ: z + 0.4, minY: y, maxY: y + hauteur + h });
    return g;
  };
  // entrées des hameaux (blanc bordé de rouge) et direction au départ
  for (const h0 of C.hameaux) {
    const s = Math.max(sDepart + 30, h0.s - (h0.village ? 230 : 170));
    panneau(s, -1, HALFW + 3, texte(h0.nom.toUpperCase().split(' — ').slice(0, 2), { w: 1024, h: 384, bord: '#c4161c', taille: h0.village ? 100 : 120 }), 1.9, 0.72);
  }
  panneau(sDepart + 45, -1, HALFW + 3, texte([TX?.direction ?? 'Chamonix-Mont-Blanc', `${((sArrivee - sDepart) / 1000).toFixed(1).replace('.', ',')} km`], { w: 1024, h: 384, fond: '#1d6b3a', coul: '#fff', bord: '#fff', taille: 96 }), 2.2, 0.82);

  // ---------- arches gonflables : départ, points de passage, arrivée
  const arche = (s, coul, lignes, damier = false) => {
    const i = iOf(s), [ux, uz] = tan(i), x = xs[i], z = zs[i], y = ys[i];
    const R = HALFW + 3.2;
    const g = new THREE.Group();
    const pts = [];
    for (let a = 0; a <= 24; a++) { const t = (a / 24) * Math.PI; pts.push(new THREE.Vector3(Math.cos(t) * R, Math.sin(t) * R * 0.92, 0)); }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.62, 10), new THREE.MeshLambertMaterial({ color: coul }));
    tube.castShadow = true;
    g.add(tube);
    const tex = texte(lignes, { w: 1600, h: 200, fond: '#ffffff', damier, coul: '#121212', taille: 96 });
    // banderole suspendue sous le sommet de l'arche (dans le tube elle disparaissait)
    // (une plaque par sens : d'un seul plan double face, le pilote lisait DÉPART à l'envers)
    for (const ry of [0, Math.PI]) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.3, 1.5), new THREE.MeshLambertMaterial({ map: tex }));
      ban.position.set(0, R * 0.92 - 0.62 - 0.85, ry ? -0.02 : 0.02); ban.rotation.y = ry;
      g.add(ban);
    }
    // les pieds sur le sol de chaque côté
    g.position.set(x, y - 0.2, z);
    g.rotation.y = Math.atan2(ux, uz); // x local = en travers de la route
    g.name = 'arche';
    scene0.add(g);
    for (const sg of [1, -1]) {
      const px = x + uz * sg * R, pz = z - ux * sg * R;
      ctx.colliders.push({ minX: px - 0.7, maxX: px + 0.7, minZ: pz - 0.7, maxZ: pz + 0.7, minY: y - 1, maxY: y + 3 });
    }
    return g;
  };
  arche(sDepart, 0x1f6fd6, TX?.depart ?? ['DÉPART', 'LYON → MONT BLANC']);
  portes.forEach((s, k) => arche(s, 0xf08a1c, [`POINT DE PASSAGE ${k + 1}/${portes.length}`]));
  arche(sArrivee, 0xc4161c, TX?.arrivee ?? ['ARRIVÉE', 'CHAMONIX-MONT-BLANC'], true);

  // ---------- église du village (clocher à bulbe savoyard)
  if (C.eglise) {
    const { x, z, yaw } = C.eglise;
    const y = H(x, z) - 0.5;
    const g = new THREE.Group();
    const enduit = new THREE.MeshLambertMaterial({ color: 0xeee7d8 }), pierre = new THREE.MeshLambertMaterial({ color: 0xa69d8c });
    const toit = new THREE.MeshLambertMaterial({ color: 0x4a4d52 }), etain = new THREE.MeshLambertMaterial({ color: 0xc3cad0, emissive: 0x1a1e22 });
    const nef = new THREE.Mesh(new THREE.BoxGeometry(10, 9, 20), enduit); nef.position.set(0, 4.5, 4);
    const soub = new THREE.Mesh(new THREE.BoxGeometry(10.3, 1.4, 20.3), pierre); soub.position.set(0, 0.7, 4);
    const pan = new THREE.Shape([new THREE.Vector2(-6, 0), new THREE.Vector2(6, 0), new THREE.Vector2(0, 4.2)]);
    const tg = new THREE.ExtrudeGeometry(pan, { depth: 21, bevelEnabled: false }); tg.translate(0, 9, -6.5);
    const toitM = new THREE.Mesh(tg, toit);
    const tour = new THREE.Mesh(new THREE.BoxGeometry(5, 20, 5), enduit); tour.position.set(0, 10, -8.5);
    const chaine = new THREE.Mesh(new THREE.BoxGeometry(5.3, 1, 5.3), pierre); chaine.position.set(0, 15, -8.5);
    const beff = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.5, 5.4), toit); beff.position.set(0, 20.2, -8.5);
    // bulbe en fer-blanc, lanternon, flèche et croix
    const prof = [];
    const prf = [[0, 0], [2.6, 0], [2.9, 0.8], [2.7, 2.0], [1.6, 3.2], [0.7, 3.9], [0.55, 4.6], [1.1, 5.2], [0.9, 6.0], [0.35, 6.6], [0.25, 7.6], [0.05, 9.4]];
    for (const [r, h] of prf) prof.push(new THREE.Vector2(r, h));
    const bulbe = new THREE.Mesh(new THREE.LatheGeometry(prof, 16), etain); bulbe.position.set(0, 20.4, -8.5);
    const croix1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), etain); croix1.position.set(0, 30.4, -8.5);
    const croix2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.12), etain); croix2.position.set(0, 30.6, -8.5);
    // cadran
    const cad = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const q = c.getContext('2d');
      q.fillStyle = '#1d2b44'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill();
      q.strokeStyle = '#e8c35a'; q.lineWidth = 5; q.stroke();
      q.lineWidth = 6; q.beginPath(); q.moveTo(64, 64); q.lineTo(64, 22); q.moveTo(64, 64); q.lineTo(92, 74); q.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const cadran = new THREE.Mesh(new THREE.CircleGeometry(1.2, 24), new THREE.MeshLambertMaterial({ map: cad }));
    cadran.position.set(0, 17, -11.02); cadran.rotation.y = Math.PI;
    g.add(nef, soub, toitM, tour, chaine, beff, bulbe, croix1, croix2, cadran);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    g.name = 'eglise';
    scene0.add(g);
    // collisions : nef et clocher
    for (const [lx, lz, hl, hw, hh] of [[0, 4, 10, 5, 13], [0, -8.5, 2.5, 2.5, 30]]) {
      const cx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      const r = Math.hypot(hl, hw);
      ctx.colliders.push({ minX: cx - r, maxX: cx + r, minZ: cz - r, maxZ: cz + r, minY: y, maxY: y + hh, obb: [cx, cz, yaw, hl, hw] });
    }
    ctx.pois?.push({ id: 'route-eglise', nom: 'Église du village', emoji: '⛪', x, z });
  }

  // ---------- vaches tarines (fauves, mufle sombre, cloche)
  if (C.vaches?.length) {
    const fauve = 0x9a6a3e, clair = 0xd9c3a0, sombre = 0x2a211b;
    const geo = mergeGeometries([
      boite(0.62, 0.62, 1.55, fauve, 0, 1.0, 0),
      boite(0.5, 0.2, 1.3, clair, 0, 0.66, 0),
      boite(0.34, 0.36, 0.5, fauve, 0, 1.15, -0.95),
      boite(0.26, 0.2, 0.16, sombre, 0, 1.02, -1.22),
      boite(0.5, 0.06, 0.06, clair, 0, 1.36, -0.92),
      boite(0.14, 0.14, 0.1, 0xc9a43a, 0, 0.78, -0.82),
      ...[[-0.2, -0.55], [0.2, -0.55], [-0.2, 0.55], [0.2, 0.55]].map(([a, b]) => boite(0.13, 0.7, 0.13, fauve, a, 0.35, b)),
      boite(0.05, 0.5, 0.05, sombre, 0, 0.95, 0.8),
    ]);
    const im = new THREE.InstancedMesh(geo, vcMat, C.vaches.length);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3();
    C.vaches.forEach(({ x, z, yaw }, k) => {
      const y = H(x, z);
      im.setMatrixAt(k, M.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S));
      ctx.colliders.push({ minX: x - 1, maxX: x + 1, minZ: z - 1, maxZ: z + 1, minY: y, maxY: y + 1.4, obb: [x, z, yaw, 0.9, 0.35] });
    });
    im.castShadow = true;
    im.name = 'vaches';
    scene0.add(im);
    lodInstances(im, { maxD: 300 });
  }

  // ---------- tunnels : tube (voûte éclairée, chaussée), têtes en béton, galerie
  // de sortie, murs en collision, trous dans le sol aux têtes
  function batirTunnels() {
    const G = new THREE.Group();
    G.name = 'tunnels';
    const { prof, perim, PT, mVoute, mSol, mBeton, mNoir } = tunnelDecor(HALFW);
    const PAS = TUN_PAS;
    // balayage d'un profil [latéral, hauteur] le long des échantillons i0..i1
    const balayer = (i0, i1, pr, uvs) => {
      const pos = [], uv = [], idx = [], rows = [];
      for (let i = i0; ; i = Math.min(i1, i + 2)) { rows.push(i); if (i === i1) break; }
      rows.forEach((i, r) => {
        const [ux, uz] = tan(i);
        pr.forEach(([o, hh], k) => {
          pos.push(xs[i] + uz * o, ys[i] + hh, zs[i] - ux * o);
          if (uvs) uv.push((i * step) / PAS, uvs[k]);
          if (r && k) { const a = (r - 1) * pr.length + k - 1, b = a + 1, c = a + pr.length, d = c + 1; idx.push(a, c, b, b, c, d); }
        });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const ext = prof.map(([o, hh], k) => [o * (1 + 0.7 / TUN_HW), k === 0 || k === prof.length - 1 ? -0.6 : hh + 0.8]);
    const trous = [];
    for (const t of TUN) {
      const { i0, i1 } = t;
      const voute = new THREE.Mesh(balayer(i0, i1, prof, perim.map((p) => p / PT)), mVoute);
      const sol = new THREE.Mesh(balayer(i0, i1, [[TUN_HW, 0.04], [-TUN_HW, 0.04]], [0, 1]), mSol);
      voute.frustumCulled = sol.frustumCulled = true;
      G.add(voute, sol);
      // murs : collision tous les 6 m (on ne sort pas du tube)
      for (let i = i0; i < i1; i += 3) {
        const j = Math.min(i1, i + 3), [ax, az] = tan(i), [bx, bz] = tan(j);
        for (const sg of [1, -1]) {
          const o = sg * (TUN_HW - 0.12), a = [xs[i] + az * o, zs[i] - ax * o], b = [xs[j] + bz * o, zs[j] - bx * o];
          ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.3, maxX: Math.max(a[0], b[0]) + 0.3, minZ: Math.min(a[1], b[1]) - 0.3, maxZ: Math.max(a[1], b[1]) + 0.3, minY: Math.min(ys[i], ys[j]) - 1, maxY: Math.max(ys[i], ys[j]) + TUN_CLE, seg: [a[0], a[1], b[0], b[1]] });
        }
      }
      for (const [ouvert, ip, sens] of [[t.ouvert0, i0, 1], [t.ouvert1, i1, -1]]) {
        const [ux, uz] = tan(ip), x = xs[ip], z = zs[ip], y = ys[ip];
        if (!ouvert && sens < 0 && cadre.enCadre) {
          // (cadre.js) le tube continue tout droit hors du monde : on y roule
          // pendant que Chamonix se charge caché
          prolonge = { x, z, y, ux, uz, s: ip * step };
          continue;
        }
        if (!ouvert && sens > 0 && cadre.enCadre) {
          // (cadre.js) derrière la grille de départ, le tube repart vers Lyon
          amont = { x, z, y, ux: -ux, uz: -uz, s: ip * step };
          continue;
        }
        if (!ouvert) {
          // bout fermé (bord du monde) : fond noir + collision
          const f = new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 2, TUN_CLE + 2), mNoir);
          f.position.set(x, y + TUN_CLE / 2, z); f.rotation.y = Math.atan2(ux, uz);
          G.add(f);
          ctx.colliders.push({ minX: x - 7, maxX: x + 7, minZ: z - 7, maxZ: z + 7, minY: y - 1, maxY: y + TUN_CLE, seg: [x + uz * 7, z - ux * 7, x - uz * 7, z + ux * 7] });
          continue;
        }
        // tête : mur de béton percé de la voûte, bandeau au nom du tunnel
        const sh = new THREE.Shape();
        const W = TUN_HW + 6.5, HT = 9.4;
        sh.moveTo(-W, -1.5); sh.lineTo(W, -1.5); sh.lineTo(W, HT - 2.2); sh.lineTo(TUN_HW + 2, HT); sh.lineTo(-TUN_HW - 2, HT); sh.lineTo(-W, HT - 2.2); sh.closePath();
        const trou = new THREE.Path();
        prof.forEach(([o, hh], k) => (k ? trou.lineTo(o, hh) : trou.moveTo(o, hh)));
        trou.closePath();
        sh.holes.push(trou);
        const tete = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 4 }), mBeton);
        tete.position.set(x, y, z);
        // local +z vers l'intérieur du tunnel
        tete.rotation.y = Math.atan2(ux * sens, uz * sens);
        G.add(tete);
        const pan = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.25), new THREE.MeshBasicMaterial({ map: texte([t.nom.toUpperCase()], { w: 1024, h: 152, fond: '#1c4a8c', coul: '#fff', bord: '#fff', taille: 92 }) }));
        pan.position.set(x - ux * sens * 0.06, y + TUN_CLE + 1.25, z - uz * sens * 0.06);
        pan.rotation.y = Math.atan2(-ux * sens, -uz * sens);
        G.add(pan);
        // galerie : le tube sort du versant sur ~60 m (le sol y est arasé, pas au-dessus)
        const iG = sens > 0 ? Math.min(i1, ip + 33) : Math.max(i0, ip - 33);
        const gal = new THREE.Mesh(balayer(Math.min(ip, iG), Math.max(ip, iG), ext, null), mBeton);
        G.add(gal);
        // trou dans le sol : de la tête à 62 m derrière elle
        const [mx, mz] = [x + ux * sens * 30.6, z + uz * sens * 30.6];
        trous.push({ x: mx, z: mz, ux, uz, hl: 31.2, hw: TUN_HW + 0.45 });
        // piles de la tête : collision (on ne passe pas à côté du tube)
        for (const sg of [1, -1]) {
          const a = [x + uz * sg * TUN_HW, z - ux * sg * TUN_HW], b = [x + uz * sg * W, z - ux * sg * W];
          ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.6, maxX: Math.max(a[0], b[0]) + 0.6, minZ: Math.min(a[1], b[1]) - 0.6, maxZ: Math.max(a[1], b[1]) + 0.6, minY: y - 1, maxY: y + HT, seg: [a[0], a[1], b[0], b[1]] });
        }
      }
    }
    ctx.montagne?.trous?.(trous);
    // pas d'épicéa dans une galerie (le sol y est au niveau de la chaussée)
    if (ctx.montagne) ctx.montagne.sansArbres = (x, z) => trous.some((t) => { const qx = x - t.x, qz = z - t.z; return Math.abs(qx * t.ux + qz * t.uz) < t.hl + 6 && Math.abs(qz * t.ux - qx * t.uz) < t.hw + 4; });
    G.traverse((o) => { o.userData.noTile = true; o.userData.noCull = true; });
    scene0.add(G);
    C.tunnelsBatis = TUN.length;
  }

  // ---------- la voiture du joueur, garée sur la grille
  let choix = 0;
  try { choix = Math.max(0, VOITURES.findIndex((v) => v[0] === localStorage.getItem('lyon_route_voiture'))); } catch { /* rien */ }
  // Réutiliser le modèle si disponible, sans écraser le choix permanent.
  const depuisLyon = raccord?.ville === 'route';
  if (depuisLyon) {
    const index = VOITURES.findIndex(([type]) => type === raccord.type);
    if (index >= 0) choix = index;
  }
  // (arrivée de Lyon par le tunnel : la MÊME machine, modèle et teinte)
  let forcee = null;
  if (depuisLyon && VOITURES.some(([t]) => t === raccord.type)) forcee = [raccord.type, VOITURES[choix][1], Number.isFinite(raccord.teinte) ? raccord.teinte : VOITURES[choix][2]];
  else if (depuisLyon && typeof raccord.type === 'string') forcee = [raccord.type, 'ta voiture', Number.isFinite(raccord.teinte) ? raccord.teinte : VOITURES[choix][2]];
  // chargée cachée pendant qu'on roule dans le tunnel de Lyon (cadre.js) : la
  // voiture attend 240 m avant la sortie du Vuache, là où l'on sera reposé
  const sEntree = (TUN[0]?.i0 ?? 0) * step + 96;
  const iGrille = iOf(cadre.enAttente && depuisLyon ? sEntree : (C.sGrille ?? sDepart - 45));
  const cur = { x: xs[iGrille], z: zs[iGrille], yaw: yawAt(iGrille) };
  const M = creerMachine(ctx, RG);
  let car = null;
  const picto = () => (M.moto ? '🏍️' : '🏎️');
  const poser = () => {
    const [type, , peinture] = forcee ?? VOITURES[choix];
    M.choisir(type, peinture);
    M.garer(cur);
  };
  poser();
  const monter = () => {
    if (car || ctx.isDriving?.()) return;
    const [, nom] = forcee ?? VOITURES[choix];
    car = M.prendre(cur);
    ctx.startDrive?.(car, M.ancre);
    notify?.(`${picto()} ${nom[0].toUpperCase()}${nom.slice(1)} — ${M.aide}`, 5000);
  };
  const descendre = () => {
    if (!car) return;
    const p = ctx.playerPos?.(), c = car;
    if (p) { cur.x = p.x; cur.y = p.y; cur.z = p.z; }
    cur.yaw = c.heading;
    car = null;
    M.lacher(cur);
    ctx.stopDrive?.(c, M.ancre);
    poser();
  };
  ctx.abortRides?.push(() => { if (car) descendre(); });
  // ARRIVÉE SANS ÉCRAN (cadre.js) : reposé dans le tube au même endroit que
  // dans le tunnel de Lyon — même phase des luminaires, même écart à l'axe,
  // même vitesse ; les gaz restent tenus jusqu'au premier geste (le doigt
  // posé sur GAZ appartenait à l'autre page).
  let tubeAval = null;
  ctx.entreeCadre = (e) => {
    if (!car) monter();
    if (!car) return;
    if (e.porte === 'chamonix' && tubeAval) {
      // retour de Chamonix : reposé dans le prolongement des Chavants, vers Lyon
      const a = tubeAval.arrivee(e);
      ctx.teleportVehicle?.(a.x, a.y, a.z);
      lancer(car, a);
      if (e.tp != null) car.thirdPerson = !!e.tp;
      M.peindre(e.teinte);
      M.ancre.position.set(a.x, a.y, a.z);
      R.idx = n - 2;
      ctx.tenirGaz?.(3000);
      notify?.('🏁 Route des Alpes, sens du retour — Lyon est au bout, par le tunnel du Vuache.', 6000);
      return;
    }
    const av = Math.min(0.3, Math.max(0, (Date.now() - (e.date ?? Date.now())) / 1000));
    const s = sEntree + ((((e.d ?? 0) - sEntree) % TUN_PAS) + TUN_PAS) % TUN_PAS + (e.vF ?? 0) * av;
    const f = s / step, i = Math.min(n - 2, Math.floor(f)), k = f - i;
    const [tx, tz] = tan(i), o = Math.max(-(TUN_HW - 1.3), Math.min(TUN_HW - 1.3, e.o ?? 0));
    const x = xs[i] + (xs[i + 1] - xs[i]) * k + tz * o, z = zs[i] + (zs[i + 1] - zs[i]) * k - tx * o;
    const y = ys[i] + (ys[i + 1] - ys[i]) * k + 0.04;
    ctx.teleportVehicle?.(x, y, z);
    const vF = e.vF ?? 0, vL = e.vL ?? 0;
    lancer(car, { yaw: Math.atan2(-tx, -tz) + (e.dh ?? 0), vx: tx * vF + tz * vL, vz: tz * vF - tx * vL, vF });
    if (e.tp != null) car.thirdPerson = !!e.tp;
    M.peindre(e.teinte);
    M.ancre.position.set(x, y, z);
    R.idx = i;
    // gaz tenus jusqu'au premier geste dans cette page (3 s au plus)
    ctx.tenirGaz?.(3000);
  };
  const gate = { x: cur.x, z: cur.z, r: 4, label: '', action: () => (car ? descendre() : monter()) };
  ctx.interactables.push(gate);
  // choisir sa machine : panneau planté à côté de la grille
  const sChoix = (C.sGrille ?? sDepart - 45) - 15, offChoix = inTunI(iOf(sChoix)) ? TUN_HW - 0.5 : HALFW + 3.2;
  const iChoix = iOf(sChoix), [cux, cuz] = tan(iChoix);
  const choixPos = { x: xs[iChoix] - cuz * offChoix, z: zs[iChoix] + cux * offChoix };
  panneau(sChoix, -1, offChoix, texte(['🏎️ CHOISIR 🏍️', 'VOITURE OU MOTO'], { w: 1024, h: 384, fond: '#121a26', coul: '#f2c230', bord: '#f2c230', taille: 100 }), 1.8, 0.68, 1.0);
  ctx.interactables.push({
    x: choixPos.x, z: choixPos.z, r: 3,
    label: 'E — 🏎️ 🏍️ Choisir voiture ou moto',
    when: () => !car,
    action: () => ouvrirChoix({
      titre: '🏁 Ta machine pour la course',
      options: VOITURES.map(([t, nom], k) => ({
        label: `${nom[0].toUpperCase()}${nom.slice(1)} · ${vitesseMax(t, ...(t === 'moto' ? [RG.vmaxMoto, RG.accMoto] : [RG.vmax, RG.acc]))} km/h${k === choix ? ' ✓' : ''}`,
        action: () => {
          choix = k; forcee = null;
          try { localStorage.setItem('lyon_route_voiture', t); } catch { /* rien */ }
          cur.x = xs[iGrille]; cur.z = zs[iGrille]; cur.yaw = yawAt(iGrille);
          poser(); chargerRec();
          if (R.phase !== 'attente') { R.phase = 'attente'; R.next = 0; R.splits = []; }
          notify?.(`${picto()} ${nom[0].toUpperCase()}${nom.slice(1)} t'attend sur la grille.`, 3000);
        },
      })),
    }),
  });
  ctx.pois?.push({ id: 'route-depart', nom: TX?.poiDepart ?? 'Départ de la course', emoji: '🏁', x: xs[iOf(sDepart)], z: zs[iOf(sDepart)] });
  ctx.pois?.push({ id: 'route-arrivee', nom: TX?.poiArrivee ?? 'Arrivée — Chamonix', emoji: '🏔️', x: xs[iOf(sArrivee)], z: zs[iOf(sArrivee)] });

  // ---------- chrono
  const hud = document.createElement('div');
  hud.id = 'course-hud';
  hud.style.cssText = 'position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:24;padding:6px 14px;border-radius:12px;background:rgba(10,18,30,.72);color:#fff;font:700 15px system-ui,sans-serif;text-align:center;display:flex;gap:12px;align-items:center;pointer-events:auto';
  hud.innerHTML = '<span id="ch-t" style="font:800 24px ui-monospace,monospace;min-width:5.5em">0:00,0</span><span id="ch-pc"></span><span id="ch-d"></span><span id="ch-rec" style="opacity:.75;font-weight:600"></span><button id="ch-reset" title="Reprendre au départ (Retour arrière)" style="border:0;border-radius:8px;padding:4px 9px;background:#2a3a50;color:#fff;font:700 15px system-ui;cursor:pointer">↩</button>';
  document.body.appendChild(hud);
  const elT = hud.querySelector('#ch-t'), elPC = hud.querySelector('#ch-pc'), elD = hud.querySelector('#ch-d'), elRec = hud.querySelector('#ch-rec');
  let rec = null; // (record de la catégorie en cours : voiture ou moto)
  const cat = () => (M.moto ? 'moto' : 'auto');
  const R = { phase: 'attente', t0: 0, ms: 0, next: 0, splits: [], idx: iGrille, dT: 0 };
  const majRec = () => { elRec.textContent = rec?.best ? `record ${fmt(rec.best)}` : ''; };
  const chargerRec = () => { try { rec = JSON.parse(localStorage.getItem(KL[cat()]) || 'null'); } catch { rec = null; } majRec(); };
  chargerRec();
  const consigne = () => {
    elT.textContent = '0:00,0';
    elPC.textContent = car ? '🏁 Franchis la ligne : le chrono part !' : `${picto()} E : ${M.moto ? 'monter sur la moto' : 'monter en voiture'}`;
    elD.textContent = '';
  };
  consigne();
  // plus proche échantillon : recherche locale autour du précédent, globale si on s'est perdu
  const suivre = (x, z) => {
    let b = R.idx, bd = Infinity;
    for (let k = Math.max(0, R.idx - 40); k <= Math.min(n - 1, R.idx + 40); k++) {
      const d = (xs[k] - x) ** 2 + (zs[k] - z) ** 2;
      if (d < bd) { bd = d; b = k; }
    }
    if (bd > 30 * 30) for (let k = 0; k < n; k += 3) { const d = (xs[k] - x) ** 2 + (zs[k] - z) ** 2; if (d < bd) { bd = d; b = k; } }
    R.idx = b;
    return Math.sqrt(bd);
  };
  const reprendre = () => {
    R.phase = 'attente'; R.next = 0; R.splits = []; R.idx = iGrille; R.ms = 0;
    cur.x = xs[iGrille]; cur.z = zs[iGrille]; cur.yaw = yawAt(iGrille);
    if (car) {
      const pz = roadPose(ctx.terrainHeight, cur.x, cur.z, cur.yaw, {});
      controls?.teleport?.(cur.x, pz.y + 0.3, cur.z);
      car.heading = cur.yaw; car.speed = 0; car.vx = null; car.vz = null;
    } else poser();
    consigne();
  };
  hud.querySelector('#ch-reset').onclick = (e) => { e.stopPropagation(); reprendre(); };
  addEventListener('keydown', (e) => {
    if (e.code !== 'Backspace' || e.repeat || state.overlayOpen || e.target?.matches?.('input,textarea,[contenteditable]')) return;
    e.preventDefault();
    reprendre();
  });
  const arrivee = () => {
    R.phase = 'fini';
    const ms = R.ms;
    const record = !rec?.best || ms < rec.best;
    if (record) { rec = { best: ms, splits: R.splits.slice() }; try { localStorage.setItem(KL[cat()], JSON.stringify(rec)); } catch { /* rien */ } }
    majRec();
    elT.textContent = fmt(ms);
    elPC.textContent = '🏁 ARRIVÉE';
    (audio.trophy ?? audio.reward)?.call(audio);
    submitScore?.(JX[cat()], 36000 - Math.round(ms / 100));
    // pas de panneau : on continue de rouler, le tunnel des Chavants mène à Chamonix
    notify?.(`🏁 ${fmt(ms)}${record ? ' — RECORD ! 🎉' : ` (record ${fmt(rec.best)})`} · ${TX?.fin ?? 'Continue dans le tunnel : Chamonix est au bout. ↩ pour recommencer.'}`, 9000);
    elPC.textContent = TX?.court ?? '🏁 ARRIVÉE · tunnel → Chamonix';
  };
  const tFin = TUN.find((t) => !t.ouvert1);
  if (prolonge) {
    const tube = tubeAval = tubeDroit(ctx, { nom: 'tunnel-chavants-suite', x0: prolonge.x, z0: prolonge.z, y0: prolonge.y, ux: prolonge.ux, uz: prolonge.uz, long: 3000, phase: prolonge.s });
    passage(ctx, tube, {
      ville: 'chamonix', porte: 'route', seuil: 2, apres: 30,
      pos: () => ctx.playerPos?.(),
      voiture: () => car,
      repli: () => { state.overlayOpen = true; entrerTunnel(); },
    });
  }
  if (amont) {
    // RETOUR À LYON : le tunnel du Vuache continue derrière la grille ; Lyon
    // (long à bâtir) se charge caché pendant qu'on y roule
    const tube = tubeDroit(ctx, { nom: 'tunnel-vuache-amont', x0: amont.x, z0: amont.z, y0: amont.y, ux: amont.ux, uz: amont.uz, long: 4800, sens: -1, phase: amont.s });
    passage(ctx, tube, {
      ville: null, porte: 'route', seuil: 40, apres: 120,
      pos: () => ctx.playerPos?.(),
      voiture: () => car,
    });
  }
  let parti = false;
  // Attendre la téléportation initiale de main.js avant de prendre le volant.
  let reprise = depuisLyon;
  ctx.updatables.push((dt) => {
    if (reprise && !state.overlayOpen) {
      reprise = false;
      monter();
    }
    // l'interaction suit la voiture
    if (car) { const p = ctx.playerPos?.(); if (p) { gate.x = p.x; gate.z = p.z; } gate.label = M.moto ? 'E — Descendre de la moto' : 'E — Couper le moteur et sortir'; gate.r = 4; }
    else { gate.x = cur.x; gate.z = cur.z; gate.label = `E — ${picto()} Monter ${M.moto ? 'sur' : 'dans'} ${(forcee ?? VOITURES[choix])[1]}`; gate.r = 4; }
    const p = ctx.playerPos?.();
    if (!p) return;
    const lat = suivre(p.x, p.z), s = R.idx * step;
    // tunnel des Chavants : au bout, Chamonix (la page suivante se charge derrière la vue du tunnel)
    if (tFin && !prolonge && !parti && lat < 8 && s > tFin.s0 + 70 && solTunnel(p.x, p.z) !== null) {
      parti = true; state.overlayOpen = true;
      entrerTunnel();
      return;
    }
    { const v = R.phase === 'attente' && lat > 260 ? 'none' : 'flex'; if (hud.style.display !== v) hud.style.display = v; } // (loin de la route : pas de chrono à l'écran)
    if (R.phase === 'attente') {
      if (car && s >= sDepart && s < sDepart + 30 && lat < 12) {
        R.phase = 'course'; R.t0 = performance.now(); R.next = 0; R.splits = [];
        audio.ping?.(); elPC.textContent = `PC 0/${portes.length}`;
      } else if ((R.dT -= dt) <= 0) { R.dT = 0.5; consigne(); }
      return;
    }
    if (R.phase !== 'course') return;
    R.ms = performance.now() - R.t0;
    elT.textContent = fmt(R.ms);
    if (lat < 20 && R.next < portes.length && s >= portes[R.next] && s < portes[R.next] + 60) {
      R.splits.push(R.ms);
      const ref = rec?.splits?.[R.next];
      R.next++;
      elPC.textContent = `PC ${R.next}/${portes.length}`;
      if (ref) {
        const d = (R.ms - ref) / 1000;
        elD.textContent = `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace('.', ',')} s`;
        elD.style.color = d > 0 ? '#ff8a7a' : '#7dff9a';
      }
      audio.ping?.();
    }
    if (lat < 20 && R.next >= portes.length && s >= sArrivee && s < sArrivee + 60) arrivee();
    // trop loin de la route : on le dit (rien n'est annulé)
    elD.title = lat > 40 ? 'hors de la route' : '';
  });
  // départ du joueur : à côté de sa voiture, face à la route
  const [gux, guz] = tan(iGrille);
  const sx = cur.x - guz * (HALFW + 0.9), sz = cur.z + gux * (HALFW + 0.9);
  ctx.villeSpawn = { x: sx, y: H(sx, sz) + 0.2, z: sz, ry: cur.yaw };
  ctx.course = { R, machine: M, reprendre, monter, descendre, get car() { return car; }, data: C, isTouch };
  return ctx.course;
}
