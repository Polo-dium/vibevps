// VOYAGER EN TER (17/12/2026, suite de Perrache) : les TER de rail.js roulent
// sur un horaire calé sur Date.now() (le même train au même endroit chez
// tous). À quai, une porte de voiture proche du joueur propose « E — Monter » ;
// on s'assoit côté fenêtre, face au sens de la marche, dans un HABITACLE
// posé sur la voiture le temps du trajet (la caisse instanciée n'a que des
// faces extérieures : de l'intérieur on voyait au travers). Aux arrêts :
// carillon, nom de la gare, « E — Descendre » si un quai borde la voiture.
// Les autres joueurs voient l'avatar assis dans la voiture (EQ_ASSIS : la
// voiture, elle, est déjà chez eux). Rien d'autre sur le réseau.
import * as THREE from 'three';
import { lyonXZ, quartierAt, QUARTIER } from '../../../shared/quartiers.js';
import { buildHuman } from './human.js';
import { audio } from '../audio.js';
import { state } from '../state.js';
import { EQ_ASSIS } from '../player/enginCodes.js';

// gares voyageurs de l'emprise (coordonnées publiées), reconnues à 450 m
const GARES = [
  ['Lyon-Perrache', 45.7486, 4.8258],
  ['Lyon-Part-Dieu', 45.7606, 4.8597],
  ['Lyon-Jean-Macé', 45.7454, 4.8424],
  ['Lyon-Saint-Paul', 45.7664, 4.8272],
  ['Lyon-Gorge-de-Loup', 45.7662, 4.8047],
  ['Lyon-Vaise', 45.7800, 4.8047],
].map(([n, la, lo]) => { const [x, z] = lyonXZ(la, lo); return { n, x, z }; });

const FLOOR = 1.08;   // plancher au-dessus de l'origine de la voiture
const HALF = 1.4;     // demi-largeur intérieure
const EYE = 1.2;      // œil assis au-dessus du plancher
const WIN0 = 1.95, WIN1 = 2.95, CEIL = 3.42;

function nomGare(x, z) {
  let best = null, bd = 450;
  for (const g of GARES) { const d = Math.hypot(g.x - x, g.z - z); if (d < bd) { bd = d; best = g.n; } }
  if (best) return best;
  const q = quartierAt(x, z);
  return q ? `Lyon-${QUARTIER[q].nom.replace(/ /g, '-')}` : 'Terminus';
}

// places assises (repère de la voiture, avant en −z) : baies en vis-à-vis,
// 2 + 2 de part et d'autre du couloir ; f = sens du regard (±1 en z)
export function places(L) {
  const baies = [];
  for (let k = 0; k < 7; k++) baies.push(-5.25 + k * 1.75);
  for (const s of [1, -1]) baies.push(s * 9.3, s * 11.05);
  const out = [];
  for (const zb of baies) for (const f of [1, -1]) for (const x of [-0.82, -0.36, 0.36, 0.82]) {
    const z = zb - f * 0.55;
    if (Math.abs(z) < L / 2 - 0.4) out.push({ x, z, f, zb });
  }
  return out;
}

// HABITACLE : une géométrie à couleurs de sommets + verres, réglettes, écrans
export function habitacle(L, doorZ, tissu = 0x2e4f86) {
  const geo = [];
  const col = (g, hex) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const box = (w, h, l, x, y, z, hex, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, l);
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    geo.push(col(g, hex));
  };
  const Lz = L / 2 - 0.1;
  const MUR = 0xd9dad3, HAUT = 0xeceeea, SOL = 0x3b4149, TISSU = tissu, TETIERE = 0xc5ccd6, PIED = 0x2a2c30;
  box(HALF * 2, 0.04, L - 0.2, 0, FLOOR - 0.02, 0, SOL); // plancher
  box(HALF * 2, 0.04, L - 0.2, 0, CEIL + 0.02, 0, HAUT); // plafond
  // corniches du plafond (gorges d'éclairage)
  for (const sx of [-1, 1]) box(0.3, 0.12, L - 0.2, sx * (HALF - 0.15), CEIL - 0.06, 0, HAUT);
  const portes = (z) => doorZ.some((d) => Math.abs(z - d) < 0.72);
  for (const sx of [-1, 1]) {
    const x = sx * HALF;
    // allège et imposte, découpées aux portes
    const cuts = [-Lz, ...doorZ.flatMap((d) => [d - 0.72, d + 0.72]), Lz];
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1];
      box(0.05, WIN0 - FLOOR, b - a, x, (FLOOR + WIN0) / 2, (a + b) / 2, MUR);
      box(0.32, 0.05, b - a, x - sx * 0.16, WIN0, (a + b) / 2, 0xb9bcbe); // tablette sous les vitres
    }
    box(0.05, CEIL - WIN1, L - 0.2, x, (WIN1 + CEIL) / 2, 0, HAUT);
    // trumeaux entre les baies (la vitre extérieure court sur L − 2,2 m)
    const w0 = -(L - 2.2) / 2;
    for (let z = w0; z <= -w0 + 0.01; z += (L - 2.2) / 10) if (!portes(z)) box(0.07, WIN1 - WIN0, 0.24, x, (WIN0 + WIN1) / 2, z, MUR);
    for (const s of [-1, 1]) box(0.05, WIN1 - WIN0, Lz + w0 + 0.05, x, (WIN0 + WIN1) / 2, s * (Lz - w0) / 2, MUR);
    // portes : vantaux (hublot au milieu), joint central, seuil jaune
    for (const d of doorZ) {
      box(0.06, 2.0 - FLOOR, 1.4, x, (FLOOR + 2.0) / 2, d, 0x9ea4aa);
      box(0.06, 0.2, 1.4, x, 2.9, d, 0x9ea4aa);
      box(0.07, 1.92, 0.04, x, 1.96, d, 0x2a2c30);
      box(0.4, 0.012, 1.4, x - sx * 0.2, FLOOR + 0.006, d, 0xe8c22a);
    }
    // porte-bagages au-dessus des baies
    for (const [a, b] of [[-6.4, 6.4], [8.35, 11.95], [-11.95, -8.35]]) {
      box(0.42, 0.03, b - a, x - sx * 0.32, 3.02, (a + b) / 2, 0x8c9298);
      box(0.03, 0.12, b - a, x - sx * 0.52, 2.98, (a + b) / 2, 0x6f757b);
    }
  }
  // cloisons d'about avec porte d'intercirculation
  for (const s of [-1, 1]) {
    const z = s * Lz;
    box(HALF * 2, CEIL - FLOOR, 0.05, 0, (FLOOR + CEIL) / 2, z, MUR);
    box(0.9, 1.95, 0.02, 0, FLOOR + 0.975, z - s * 0.03, 0x4b5158);
    box(0.06, 0.6, 0.02, 0.32, FLOOR + 1.0, z - s * 0.04, 0xb9bcbe); // poignée
  }
  // barres de maintien des plates-formes
  for (const d of doorZ) for (const x of [-0.42, 0.42]) {
    const g = new THREE.CylinderGeometry(0.02, 0.02, CEIL - FLOOR, 8);
    g.translate(x, (FLOOR + CEIL) / 2, d);
    geo.push(col(g, 0xe8c22a));
  }
  // sièges : piétement, assise, dossier, têtière, accoudoir côté couloir
  const done = new Set();
  for (const p of places(L)) {
    const xs = Math.sign(p.x), key = `${xs}|${p.z}`;
    if (done.has(key)) continue;
    done.add(key);
    const xc = xs * 0.59, f = p.f;
    box(0.86, 0.3, 0.36, xc, FLOOR + 0.15, p.z, PIED);
    box(0.94, 0.13, 0.5, xc, FLOOR + 0.42, p.z, TISSU);
    // dossier DERRIÈRE le voyageur (côté −f), un peu couché vers l'arrière
    box(0.94, 0.7, 0.1, xc, FLOOR + 0.82, p.z - f * 0.27, TISSU, -f * 0.12);
    box(0.94, 0.16, 0.11, xc, FLOOR + 1.2, p.z - f * 0.33, TETIERE, -f * 0.12);
    box(0.05, 0.05, 0.4, xs * 0.13, FLOOR + 0.64, p.z, PIED);
  }
  // Éclairage CUIT dans les couleurs : la voiture est éclairée par ses
  // réglettes, pas par le soleil (qui traversait le toit) ni par la lumière
  // du sol (plafond brun) ; matériau sans lumière, assombri la nuit
  const merged = mergeAll(geo);
  {
    const n = merged.attributes.normal.array, c = merged.attributes.color.array, P = merged.attributes.position.array;
    for (let i = 0; i < c.length; i += 3) {
      const ny = n[i + 1], y = P[i + 1];
      const f = (ny > 0.5 ? 0.92 : ny < -0.5 ? 0.86 : 0.8) * (0.86 + 0.14 * Math.min(1, (y - FLOOR) / 1.6));
      c[i] *= f; c[i + 1] *= f; c[i + 2] *= f;
    }
  }
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const body = new THREE.Mesh(merged, mat);
  // réglettes lumineuses
  const reg = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.BoxGeometry(0.16, 0.02, L - 1.2);
    g.translate(sx * 0.55, CEIL - 0.005, 0);
    g.deleteAttribute('uv');
    reg.push(g);
  }
  const lum = new THREE.Mesh(mergeAll(reg, false), new THREE.MeshBasicMaterial({ color: 0xfff6e6 }));
  // vitres vues de l'intérieur : à peine teintées
  const vit = [];
  for (const sx of [-1, 1]) {
    const g = new THREE.PlaneGeometry(L - 2.2, WIN1 - WIN0);
    g.rotateY(-sx * Math.PI / 2);
    g.translate(sx * (HALF + 0.02), (WIN0 + WIN1) / 2, 0);
    g.deleteAttribute('uv');
    vit.push(g);
  }
  const verre = new THREE.Mesh(mergeAll(vit, false), new THREE.MeshBasicMaterial({ color: 0x9fc0d0, transparent: true, opacity: 0.1, depthWrite: false }));
  verre.renderOrder = 3;
  // écrans d'information (texte redessiné à chaque arrêt)
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 64;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const ecr = [];
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1.5, 0.19);
    if (s > 0) g.rotateY(Math.PI); // tourné vers l'intérieur de la voiture
    g.translate(0, FLOOR + 2.12, s * (Lz - 0.04));
    ecr.push(g);
  }
  const ecran = new THREE.Mesh(mergeAll(ecr, false, true), new THREE.MeshBasicMaterial({ map: tex }));
  const ecrire = (ligne1, ligne2) => {
    const c = cv.getContext('2d');
    c.fillStyle = '#0b0f14'; c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#ffb02e'; c.font = 'bold 26px sans-serif'; c.textBaseline = 'middle';
    c.fillText(ligne1, 12, 20);
    c.fillStyle = '#e8eef2'; c.font = '22px sans-serif';
    c.fillText(ligne2, 12, 47);
    tex.needsUpdate = true;
  };
  const g = new THREE.Group();
  g.name = 'ter-habitacle';
  g.add(body, lum, verre, ecran);
  g.visible = false;
  return { group: g, mat, ecrire };
}

function mergeAll(gs, withColor = true, withUv = false) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  let off = 0;
  for (const g of gs) {
    const a = g.attributes;
    pos.push(...a.position.array); nor.push(...a.normal.array);
    if (withColor) col.push(...a.color.array);
    if (withUv) uv.push(...a.uv.array);
    for (const i of g.index.array) idx.push(i + off);
    off += a.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (withColor) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (withUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function dans(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// quelques voyageurs assis (humains sculptés : 1 draw call chacun) ; `occupees` reçoit leurs places
export function asseoirPassagers(group, seats, occupees) {
  const choix = [[0.82, -1.2], [-0.36, -4.7], [0.36, 4.05], [-0.82, 2.3], [0.82, 9.85]];
  const habits = [[0x7a3b3b, 0x2f3540], [0x3f5f4a, 0x4a3f35], [0xc9b27a, 0x303846], [0x5a6170, 0x222831], [0x8a5a9a, 0x3b3b44]];
  choix.forEach(([x, z], k) => {
    const p = seats.reduce((b, s) => (Math.hypot(s.x - x, s.z - z) < Math.hypot(b.x - x, b.z - z) ? s : b), seats[0]);
    if (occupees.has(p)) return;
    occupees.add(p);
    const h = buildHuman({ shirt: habits[k][0], pants: habits[k][1], skin: [0xe8c39e, 0xc69472, 0x8d5a3c, 0xf1d2b6, 0xd8a77f][k], hair: [0x2a2018, 0x6b4a2a, 0x111111, 0xb8a27a, 0x3a2c1e][k], seated: true });
    h.legL.rotation.x = h.legR.rotation.x = 1.35;
    h.kneeL.rotation.x = h.kneeR.rotation.x = -1.35;
    h.armL.rotation.x = h.armR.rotation.x = 0.35;
    h.foreL.rotation.x = h.foreR.rotation.x = 1.05;
    h.group.position.set(p.x, FLOOR - 0.27, p.z); // comme aux terrasses (assise à ~45 cm)
    h.group.rotation.y = p.f > 0 ? Math.PI : 0; // les humains regardent −z au repos
    group.add(h.group);
  });
}

export function buildTerRide(ctx) {
  const T = ctx.ter;
  if (!T?.runs?.length || !ctx.interactables) return null; // ctx.rideFollow est posé par main.js après la ville
  const { runs, etat, carPose, MOD, NMOD } = T;
  const L = MOD - 0.4, doorZ = [-L * 0.3, L * 0.3];
  const seats = places(L);
  let cab = null; // habitacle, construit au premier voyage
  const now = () => Date.now() / 1000;
  // repère voiture → monde
  const toWorld = (pose, lx, lz) => {
    const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
    return [pose.x + lx * c + lz * s, pose.z - lx * s + lz * c];
  };
  // nom des arrêts : la tête s'arrête 35 m après le centre du quai
  const nomArret = (r, e, m) => {
    const sHead = e.dirS > 0 ? m : e.L - m;
    const atEnd = m <= 0.5 || m >= e.L - 0.5;
    const [x, z] = r.ln.a.at(atEnd ? sHead : sHead - e.dirS * 35);
    return nomGare(x, z);
  };
  const prochain = (r, e) => {
    const prog = e.dirS > 0 ? e.s : e.L - e.s;
    const m = e.marks.find((v) => v > prog + 1) ?? e.marks[e.marks.length - 1];
    return nomArret(r, e, m);
  };
  // destination affichée : le dernier arrêt de ce sens dont le nom change
  // (une ligne qui finit 150 m après Perrache ne va pas « vers Perrache » :
  // elle repart dans l'autre sens, vers l'autre bout)
  const terminus = (r, e) => {
    const prog = e.dirS > 0 ? e.s : e.L - e.s;
    const ici = nomArret(r, e, e.marks.reduce((b, m) => (Math.abs(m - prog) < Math.abs(b - prog) ? m : b), e.marks[0]));
    for (let k = e.marks.length - 1; k >= 0 && e.marks[k] > prog - 50; k--) {
      const n = nomArret(r, e, e.marks[k]);
      if (n !== ici) return n;
    }
    const [x, z] = r.ln.a.at(e.dirS > 0 ? 0 : e.L);
    return nomGare(x, z);
  };
  // quai le long d'une porte ? → [x, y, z] où poser le joueur. Un quai
  // d'abord ; sinon un sol praticable à moins de 1,7 m sous le plancher
  // (ballast d'une halle, voie au sol) — jamais la rue sous un viaduc
  const quaiPres = (pose, dz, sx, quaiSeul) => {
    const fl = pose.y + FLOOR;
    for (const d of [2.4, 3.2]) {
      const [x, z] = toWorld(pose, sx * d, dz);
      for (const q of ctx.quaisInfo ?? []) if (Math.abs(q.top - fl) < 1.6 && dans(q.pts, x, z)) return [x, q.top + 0.02, z];
    }
    if (quaiSeul) return null;
    const [x, z] = toWorld(pose, sx * 2.6, dz);
    const s0 = ctx.solY;
    ctx.solY = fl;
    let h;
    try { h = ctx.terrainHeight?.(x, z); } finally { ctx.solY = s0; }
    return Number.isFinite(h) && h > fl - 1.7 && h < fl + 0.3 ? [x, h + 0.02, z] : null;
  };

  // quai le plus proche de la voiture (≤ 40 m, à peu près au niveau du
  // plancher) : point du bord le plus proche, 1 m à l'intérieur
  const quaiVoisin = (pose) => {
    const fl = pose.y + FLOOR;
    let best = null, bd = 40;
    for (const q of ctx.quaisInfo ?? []) {
      if (Math.abs(q.top - fl) > 2) continue;
      let cx = 0, cz = 0;
      for (const [x, z] of q.pts) { cx += x; cz += z; }
      cx /= q.pts.length; cz /= q.pts.length;
      for (let i = 0; i < q.pts.length; i++) {
        const [ax, az] = q.pts[i], [bx, bz] = q.pts[(i + 1) % q.pts.length];
        const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((pose.x - ax) * ex + (pose.z - az) * ez) / l2));
        const px = ax + ex * t, pz = az + ez * t, d = Math.hypot(px - pose.x, pz - pose.z);
        if (d < bd) {
          const k = Math.hypot(cx - px, cz - pz) || 1, s = Math.min(1, k * 0.5);
          const x = px + ((cx - px) / k) * s, z = pz + ((cz - pz) / k) * s;
          if (dans(q.pts, x, z)) { bd = d; best = [x, q.top + 0.02, z]; }
        }
      }
    }
    return best;
  };

  // QUAIS PRATICABLES partout (sous les halles, halles.js le faisait déjà) :
  // on descend d'un TER sur un quai de viaduc (Jean-Macé…) sans passer au
  // travers. Seulement pour qui a les pieds à moins de 1,2 m dessous
  // (`ctx.solY`) : la rue sous le viaduc reste la rue.
  const quais = (ctx.quaisInfo ?? []).map((q) => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of q.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { ...q, x0, x1, z0, z1 };
  });
  const prevH = ctx.terrainHeight;
  if (prevH && quais.length) {
    ctx.terrainHeight = (x, z) => {
      const g = prevH(x, z), sy = ctx.solY;
      if (sy === undefined || sy < -1e8) return g;
      for (const q of quais) {
        if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1 || q.top <= g + 0.3 || q.top > sy + 1.2) continue;
        if (dans(q.pts, x, z)) return q.top;
      }
      return g;
    };
  }

  let ride = null; // { r, i, seat, flip, yaw, stopKey, dist, lastS }
  const gate = { x: 1e9, z: 1e9, r: 2.6, label: '', action: () => (ride ? descendre() : monter()) };
  ctx.interactables.push(gate);
  let cible = null; // { r, i, dz, sx, e }

  function asseoir(e) {
    const pose = carPose(ride.r, e.s, e.dirS, ride.i);
    const st = ride.seat;
    const sx = ride.flip ? -st.x : st.x, sz = ride.flip ? -st.z : st.z;
    const [x, z] = toWorld(pose, sx, sz + (ride.flip ? -st.f : st.f) * 0.05);
    if (cab) {
      cab.group.position.set(pose.x, pose.y, pose.z);
      cab.group.rotation.set(0, pose.yaw, 0);
    }
    return { x, y: pose.y + FLOOR, z, eye: EYE, yaw: pose.yaw };
  }

  function monter() {
    if (!cible || ctx.isDriving?.()) return;
    const { r, i, dz, sx, e } = cible;
    if (!e.stop) return;
    if (!cab) {
      cab = habitacle(L, doorZ);
      ctx.scene.add(cab.group);
      passagers(cab.group);
    }
    // place côté quai, dans la baie la plus proche de la porte, face au sens
    // de la marche (la dernière voiture est retournée : son avant est en +z)
    const fwd = i === NMOD - 1 ? 1 : -1;
    const libres = seats.filter((p) => p.f === fwd && Math.sign(p.x) === sx && Math.abs(p.x) > 0.6 && !occupees.has(p));
    libres.sort((a, b) => Math.abs(a.z - dz) - Math.abs(b.z - dz));
    const seat = libres[0] ?? seats[0];
    ride = { r, i, seat, flip: false, yaw: null, stopKey: `${e.dirS}|${e.stop.k}`, dist: 0, lastS: e.s };
    ctx.terRide = ride;
    ctx.rangerArme?.();
    ctx.hideSelfBody = true;
    cab.group.visible = true;
    const pose0 = asseoir(e);
    ctx.rideFollow(() => (ride ? asseoir(etat(ride.r, now())) : null));
    ride.yaw = pose0.yaw;
    ctx.setLook?.(pose0.yaw + (fwd > 0 ? Math.PI : 0), -0.04);
    state.engin = { eq: EQ_ASSIS, vry: pose0.yaw + (fwd > 0 ? Math.PI : 0) };
    const dir = terminus(r, e);
    cab.ecrire(`TER  →  ${dir}`, `Départ dans ${Math.ceil(e.stop.left)} s`);
    ctx.notify?.(`🚆 En voiture ! TER direction ${dir}. Départ dans ${Math.ceil(e.stop.left)} s.`, 6000);
  }

  function descendre() {
    if (!ride) return;
    const e = etat(ride.r, now());
    if (!e.stop) { ctx.notify?.(`🚆 Pas en marche, gone ! Prochain arrêt : ${prochain(ride.r, e)}.`); return; }
    const pose = carPose(ride.r, e.s, e.dirS, ride.i);
    // la porte la plus proche de la place, côté où il y a un quai
    const sz = ride.flip ? -ride.seat.z : ride.seat.z;
    const dzs = [...doorZ].sort((a, b) => Math.abs(a - sz) - Math.abs(b - sz));
    let pt = null, side = 1;
    for (const seul of [true, false]) for (const dz of dzs) for (const sx of [1, -1]) if (!pt) { pt = quaiPres(pose, dz, sx, seul); side = sx; }
    // pas de quai contre la voiture (il borde une autre voie de la gare) :
    // on descend sur le quai le plus proche, comme par la passerelle
    if (!pt) pt = quaiVoisin(pose);
    if (!pt) { ctx.notify?.('🚆 Pas de quai ici… attends la prochaine gare.'); return; }
    const nom = nomArret(ride.r, e, e.marks[e.stop.k]);
    sortir();
    ctx.rideTick?.(pt[0], pt[1], pt[2]);
    // regard tourné vers le quai, dos au train
    ctx.setLook?.(pose.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
    ctx.notify?.(`🚉 ${nom} — bonne balade, gone !`);
  }
  function sortir() {
    ride = null;
    ctx.terRide = null;
    ctx.rideFollow(null);
    ctx.hideSelfBody = false;
    state.engin = null;
    if (cab) cab.group.visible = false;
    gate.label = '';
  }
  ctx.abortRides?.push(() => { if (ride) sortir(); });

  const occupees = new Set();
  const passagers = (group) => asseoirPassagers(group, seats, occupees);

  let timer = 0;
  ctx.updatables.push((dt) => {
    if (ride) {
      const e = etat(ride.r, now());
      const pose = carPose(ride.r, e.s, e.dirS, ride.i);
      // le regard tourne avec la voiture ; au terminus le train repart dans
      // l'autre sens (la voiture « se retourne ») : on change de place en
      // miroir au lieu de faire pivoter la vue
      let d = pose.yaw - ride.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) > 2.4) ride.flip = !ride.flip;
      else if (Math.abs(d) > 1e-5) ctx.turnLook?.(d);
      ride.yaw = pose.yaw;
      if (state.engin) {
        const fwdSeat = (ride.flip ? -ride.seat.f : ride.seat.f) > 0;
        state.engin.vry = pose.yaw + (fwdSeat ? Math.PI : 0);
      }
      // arrêts : carillon et annonce ; départ : bips des portes
      const k = e.stop ? `${e.dirS}|${e.stop.k}` : null;
      if (k !== ride.stopKey) {
        if (k) {
          const nom = nomArret(ride.r, e, e.marks[e.stop.k]);
          const fin = e.stop.k === e.marks.length - 1;
          audio.trainChime();
          cab?.ecrire(fin ? `Terminus : ${nom}` : `Arrêt : ${nom}`, fin ? 'Le train repart dans l’autre sens' : `Direction ${terminus(ride.r, e)}`);
          ctx.notify?.(fin ? `🚆 ${nom}, terminus du train. E pour descendre.` : `🚆 ${nom}. E pour descendre.`, 5000);
          audio.speak?.(fin ? `${nom}. Terminus du train.` : `${nom}.`, { rate: 0.95, volume: 0.7 });
        } else if (ride.stopKey) {
          audio.trainDoors();
          const nx = prochain(ride.r, e);
          cab?.ecrire(`Prochain arrêt : ${nx}`, `TER direction ${terminus(ride.r, e)}`);
        }
        ride.stopKey = k;
      } else if (e.stop && cab && Math.floor(e.stop.left) !== ride.lastLeft) {
        ride.lastLeft = Math.floor(e.stop.left);
        if (ride.lastLeft % 5 === 0) cab.ecrire(`Arrêt : ${nomArret(ride.r, e, e.marks[e.stop.k])}`, `Départ dans ${Math.ceil(e.stop.left)} s · direction ${terminus(ride.r, e)}`);
      }
      // roulement : ta-tac tous les 18 m, plus fort avec la vitesse
      const ds = Math.abs(e.s - ride.lastS);
      ride.lastS = e.s;
      if (ds < 5) {
        ride.dist += ds;
        const v = ds / Math.max(dt, 1e-3);
        if (ride.dist > 18 && v > 2) { ride.dist = 0; audio.railClack(Math.min(1, v / 17)); }
      }
      // éclairage : lumières allumées, plus fortes la nuit
      if (cab) cab.mat.color.setScalar(1 - 0.18 * (ctx.env?.night ?? 0));
      const p = ctx.playerPos?.();
      if (p) { gate.x = p.x; gate.z = p.z; }
      gate.label = e.stop ? 'E — Descendre du train' : `🚆 Prochain arrêt : ${prochain(ride.r, e)}`;
      return;
    }
    timer -= dt;
    if (timer > 0) return;
    timer = 0.25;
    cible = null;
    gate.x = gate.z = 1e9;
    const p = ctx.playerPos?.();
    if (!p || ctx.isDriving?.() || ctx.inHiFi) return;
    const t = now();
    let best = 2.6;
    for (const r of runs) {
      const e = etat(r, t);
      if (!e.stop || e.stop.left < 3) continue;
      const [hx, hz] = r.ln.a.at(e.s);
      if (Math.abs(hx - p.x) + Math.abs(hz - p.z) > 140) continue;
      for (let i = 0; i < NMOD; i++) {
        const pose = carPose(r, e.s, e.dirS, i);
        if (p.y < pose.y + FLOOR - 1.7 || p.y > pose.y + FLOOR + 0.4) continue;
        for (const dz of doorZ) for (const sx of [-1, 1]) {
          const [x, z] = toWorld(pose, sx * 1.9, dz);
          const d = Math.hypot(x - p.x, z - p.z);
          if (d < best) { best = d; cible = { r, i, dz, sx, e }; gate.x = x; gate.z = z; }
        }
      }
    }
    if (cible) gate.label = `E — Monter dans le TER → ${terminus(cible.r, cible.e)} (départ dans ${Math.ceil(cible.e.stop.left)} s)`;
  });
  return { gares: GARES.length };
}
