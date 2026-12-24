// VOYAGER À BORD (24/12/2026, Polo : « il faut que le chargement soit dans le
// train, mais qu'on ne voie pas de passage : on rentre dans le tunnel, on
// ressort, un petit bout de vallée, et on arrive à la gare »).
//   - `creerTrain(ctx)` : le voyageur assis dans l'habitacle de terRide.js, sur
//     un trajet { at(d), y(d) } (d en mètres le long de la voie) ;
//   - `creerLiaison(ctx, train, …)` : le trajet Lyon ↔ Chamonix. On part de la
//     gare, la voie entre dans un tunnel ; dedans, la voiture ne bouge plus :
//     c'est le tube qui défile (il ne finit donc JAMAIS), le monde n'est plus
//     dessiné et l'autre se charge caché (cadre.js). Prêt, on y est assis à la
//     même place, au même instant du tube, puis la voiture en sort pour de bon.
//     Hors cadre : la page change dans le tunnel, l'arrivée se joue pareil.
// Rien sur le réseau, sinon l'avatar assis des autres (EQ_ASSIS).
import * as THREE from 'three';
import { cadre } from '../cadre.js';
import { audio } from '../audio.js';
import { state } from '../state.js';
import { EQ_ASSIS } from '../player/enginCodes.js';
import { habitacle, places, asseoirPassagers } from './terRide.js';

export const LV = 24.6; // longueur d'une voiture
const PORTES = [-LV * 0.3, LV * 0.3], FLOOR = 1.08, EYE = 1.2;
export const RAIL = 0.46; // origine de la voiture au-dessus de la voie
const COUCHE = 5; // seule couche vue par la caméra dans le tube sans fin
const PAS = 12; // un luminaire tous les 12 m

// ------------------------------------------------------------ voie
// Hauteur le long d'une ligne OSM : le relief lissé, tendu d'un bout à
// l'autre des ponts et des tunnels. `a` = arc() de tram.js, `ways` = ses ways.
export function profilVoie(a, H, ways, lisse = 5) {
  const P = 4, n = Math.ceil(a.L / P) + 2;
  let h = new Float32Array(n);
  for (let i = 0; i < n; i++) h[i] = H(...a.at(i * P));
  const plages = [];
  for (const w of ways) {
    if (!w.t && !w.b) continue;
    const [s0, d0] = a.project(w.p[0], w.p[1]), [s1, d1] = a.project(w.p.at(-2), w.p.at(-1));
    let L = 0;
    for (let i = 2; i < w.p.length; i += 2) L += Math.hypot(w.p[i] - w.p[i - 2], w.p[i + 1] - w.p[i - 1]);
    if (d0 > 2 || d1 > 2 || Math.abs(Math.abs(s1 - s0) - L) > 15) continue;
    plages.push({ s0: Math.min(s0, s1), s1: Math.max(s0, s1), t: !!w.t, b: !!w.b });
  }
  plages.sort((p, q) => p.s0 - q.s0);
  // (ouvrages qui se touchent : tendus d'un seul trait)
  const grands = [];
  for (const g of plages) { const p = grands.at(-1); if (p && g.s0 - p.s1 < 6) p.s1 = Math.max(p.s1, g.s1); else grands.push({ s0: g.s0, s1: g.s1 }); }
  const fixe = new Uint8Array(n);
  for (const g of grands) {
    const i0 = Math.max(0, Math.floor(g.s0 / P)), i1 = Math.min(n - 1, Math.ceil(g.s1 / P)), h0 = h[i0], h1 = h[i1];
    for (let i = i0; i <= i1; i++) { h[i] = h0 + ((h1 - h0) * (i - i0)) / Math.max(1, i1 - i0); fixe[i] = 1; }
  }
  for (let k = 0; k < 3; k++) {
    const q = h.slice();
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - lisse); j <= Math.min(n - 1, i + lisse); j++) { s += q[j]; c++; } h[i] = s / c; }
  }
  return { plages, y: (d) => { const f = Math.max(0, Math.min(n - 1.001, d / P)), i = Math.floor(f); return h[i] + (h[i + 1] - h[i]) * (f - i); } };
}

// ------------------------------------------------------------ tube
let decor = null;
function tubeDecor() {
  if (decor) return decor;
  // profil (repère de la voie, m) : piédroits, voûte ; u le long, v autour
  const HW = 2.5, YM = 2.5, YC = 5.1, prof = [[-HW, 0], [-HW, YM]];
  for (let k = 1; k < 9; k++) { const t = Math.PI * (1 - k / 9); prof.push([Math.cos(t) * HW, YM + Math.sin(t) * (YC - YM)]); }
  prof.push([HW, YM], [HW, 0], [-HW, 0]);
  const per = [0];
  for (let k = 1; k < prof.length; k++) per.push(per[k - 1] + Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]));
  const PT = per.at(-1), c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d'), Y = (m) => 1024 * (1 - m / PT);
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = '#2b2a29'; g.fillRect(0, 0, 1024, 1024);
  // béton projeté, taches d'humidité, joints tous les 6 m
  for (let k = 0; k < 5200; k++) { const v = rnd(); g.fillStyle = `rgba(${v < 0.55 ? '0,0,0' : '190,180,165'},${0.03 + rnd() * 0.07})`; const w = 2 + rnd() * 16; g.fillRect(rnd() * 1024, rnd() * 1024, w, 1 + rnd() * 5); }
  for (let k = 0; k < 26; k++) { const x = rnd() * 1024, y = rnd() * 1024, r = 20 + rnd() * 90, q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, 'rgba(0,0,0,.3)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  g.fillStyle = 'rgba(0,0,0,.55)'; for (const x of [0, 512]) g.fillRect(x, 0, 5, 1024);
  const murs = [(m) => Y(m), (m) => Y(PT - 2 * HW - m)]; // hauteur sur chaque piédroit
  for (const h of murs) {
    // chemins de câbles, main courante, trottoir de service
    for (const [m, e, col] of [[1.05, 7, '#16171a'], [1.22, 5, '#3c3f42'], [1.36, 6, '#121316'], [2.02, 5, '#1c1d20']]) { g.fillStyle = col; g.fillRect(0, h(m) - e / 2, 1024, e); }
    for (let x = 64; x < 1024; x += 128) { g.fillStyle = '#4a4d50'; g.fillRect(x, Math.min(h(0.98), h(1.44)), 6, Math.abs(h(1.44) - h(0.98))); }
    // luminaire à hauteur d'œil, au milieu du motif, et son halo
    const y = h(2.34), q = g.createRadialGradient(512, y, 6, 512, y, 330);
    q.addColorStop(0, 'rgba(255,222,165,.95)'); q.addColorStop(0.18, 'rgba(255,205,140,.42)'); q.addColorStop(0.5, 'rgba(255,190,120,.13)'); q.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = q; g.fillRect(150, y - 330, 724, 660);
    g.fillStyle = '#fff4dc'; g.fillRect(464, y - 9, 96, 18);
    // plaque de repérage, une fois par motif
    for (const x of [150, 804]) { g.fillStyle = '#12452b'; g.fillRect(x + 12, h(1.75) - 11, 46, 22); g.fillStyle = '#9fb5a6'; g.fillRect(x + 20, h(1.75) - 3, 30, 6); } // (motif symétrique : le même dans les deux sens)
  }
  // radier : ballast sombre et les deux rails
  const r0 = Y(PT), r1 = Y(PT - 2 * HW);
  g.fillStyle = '#1c1a18'; g.fillRect(0, r0, 1024, r1 - r0);
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(120,110,98,${0.05 + rnd() * 0.12})`; g.fillRect(rnd() * 1024, r0 + rnd() * (r1 - r0), 3 + rnd() * 5, 2 + rnd() * 3); }
  const tex = () => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const mat = () => new THREE.MeshBasicMaterial({ map: tex(), side: THREE.DoubleSide, fog: false });
  return (decor = { prof, per, PT, fixe: mat(), mobile: mat(), HW, YC });
}
// tube posé le long de la voie, de d0 à d1 (u calé sur d − d0)
export function tubeVoie(voie, d0, d1, sens = 1) {
  const { prof, per, PT, fixe } = tubeDecor(), pos = [], uv = [], idx = [], n = Math.max(1, Math.ceil(Math.abs(d1 - d0) / 4));
  for (let r = 0; r <= n; r++) {
    const d = d0 + ((d1 - d0) * r) / n, [x, z] = voie.at(d), [ax, az] = voie.at(d - 2), [bx, bz] = voie.at(d + 2), l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l, y = voie.y(d);
    prof.forEach(([t, h], k) => {
      pos.push(x + tz * t, y + h, z - tx * t); uv.push((sens * (d - d0)) / PAS, per[k] / PT);
      if (r && k) { const a = (r - 1) * prof.length + k - 1, b = a + 1, c = a + prof.length, e = c + 1; idx.push(a, c, b, b, c, e); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, fixe);
  m.name = 'tube-voie'; m.userData.noTile = true; m.userData.noCull = true;
  return m;
}

// ------------------------------------------------------------ le voyageur
export function creerTrain(ctx) {
  const sieges = places(LV), cabines = new Map(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), v3 = new THREE.Vector3(), P = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  let cab = null, occ = null, T = null;
  const lire = () => {
    const d = T.fige ?? T.d, s = T.sens, [ax, az] = T.voie.at(d - 8 * s), [bx, bz] = T.voie.at(d + 8 * s), ya = T.voie.y(d - 8 * s), yb = T.voie.y(d + 8 * s);
    P.x = (ax + bx) / 2; P.z = (az + bz) / 2; P.y = (ya + yb) / 2 + RAIL; P.yaw = Math.atan2(-(bx - ax), -(bz - az)); P.pitch = Math.atan2(yb - ya, 16);
    return P;
  };
  const monde = (x, y, z) => { eul.set(P.pitch, P.yaw, 0, 'YXZ'); v3.set(x, y, z).applyEuler(eul); return [P.x + v3.x, P.y + v3.y, P.z + v3.z]; };
  const suivre = () => {
    if (!T) return null;
    lire();
    cab.group.position.set(P.x, P.y, P.z); cab.group.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
    const j = Math.min(1, T.v / 30) * 0.0045, t = performance.now() * 0.001;
    const [x, y, z] = monde(T.siege.x + Math.sin(t * 9.1) * j, FLOOR + Math.sin(t * 13.7 + 1) * j, T.siege.z);
    const rel = (ctx.lookYaw?.() ?? P.yaw) - P.yaw; // regard dans la voiture : la pente de la voie penche la vue comme le plancher
    return { x, y, z, eye: EYE, yaw: P.yaw, pitch: P.pitch * Math.cos(rel), roll: P.pitch * Math.sin(rel) };
  };
  // voie, sens (+1 : d croît), d, fin, vmax ; cote : fenêtre à droite (+1) ou à gauche (−1)
  function embarquer(o) {
    ctx.glisse?.retirer?.(); ctx.rangerArme?.();
    // une cabine par couleur de sièges : la ligne de Lyon garde la sienne d'un
    // monde à l'autre (rien ne doit changer sous le tunnel), le Montenvers a la sienne
    let c = cabines.get(o.tissu);
    if (!c) {
      c = { cab: habitacle(LV, PORTES, o.tissu), occ: new Set() };
      cabines.set(o.tissu, c);
      c.cab.group.name = 'train-habitacle'; c.cab.group.userData.noCull = true;
      asseoirPassagers(c.cab.group, sieges, c.occ);
      c.cab.group.traverse((m) => { m.layers.enable(COUCHE); m.frustumCulled = false; });
      ctx.scene.add(c.cab.group);
    }
    if (cab && cab !== c.cab) cab.group.visible = false;
    ({ cab, occ } = c);
    ctx.scene.traverse((l) => { if (l.isLight) l.layers.enable(COUCHE); });
    const siege = o.siege ? { x: o.siege[0], z: o.siege[1] } : sieges.filter((p) => p.f === -1 && Math.sign(p.x) === (o.cote ?? 1) && Math.abs(p.x) > 0.6 && !occ.has(p)).sort((a, b) => Math.abs(a.z - 4.05) - Math.abs(b.z - 4.05))[0];
    T = { sens: 1, d: 0, v: 0, vmax: 26, acc: 1.05, frein: 1.35, fin: null, attente: 0, fige: null, etat: 'route', clack: 0, t: 0, ...o, siege };
    ctx.trainVoyage = T;
    cab.group.visible = true;
    ctx.hideSelfBody = true;
    lire();
    T.yaw = P.yaw;
    ctx.setLook?.(P.yaw + (o.regard?.[0] ?? -0.62 * Math.sign(siege.x)), o.regard?.[1] ?? 0);
    state.engin = { eq: EQ_ASSIS, vry: P.yaw };
    ctx.rideFollow?.(suivre);
    return T;
  }
  function debarquer(p, regard) {
    if (!T) return;
    T = null; ctx.trainVoyage = null;
    ctx.rideFollow?.(null); ctx.hideSelfBody = false; state.engin = null;
    ctx.montagne?.tubeMobile?.(null);
    cab.group.visible = false; gate.label = ''; gate.x = 1e9;
    if (p) { ctx.rideTick?.(p[0], p[1], p[2]); if (regard != null) ctx.setLook?.(regard, 0); }
  }
  // E : descendre (à l'arrêt seulement)
  const gate = { x: 1e9, z: 1e9, r: 3, label: '', action: () => { if (T?.etat === 'arret') T.descendre?.(); } };
  ctx.interactables.push(gate);
  ctx.abortRides?.push(() => { if (T && !T.fige) { T.abandon?.(); debarquer(); } });

  ctx.updatables.push((dt) => {
    if (!T) return;
    dt = Math.min(dt, 0.1);
    T.t += dt;
    if (T.attente > 0) { T.attente -= dt; if (T.attente <= 0) audio.trainDoors?.(); } else if (T.etat === 'route') {
      const vite = T.presse !== false && !T.fige && ctx.jumpHeld?.() ? 2.4 : 1; // SAUT maintenu : plus vite
      let but = T.vmax * vite;
      if (T.fin != null) { const reste = Math.max(0, (T.fin - T.d) * T.sens); but = Math.min(but, Math.sqrt(2 * T.frein * reste), reste * 1.3 + 0.03); }
      T.v += Math.max(-T.frein * 1.4 * vite * dt, Math.min(T.acc * vite * dt, but - T.v));
      T.d += T.sens * T.v * dt;
      T.clack += T.v * dt;
      if (T.clack > 18) { T.clack = 0; audio.railClack?.(Math.min(1, T.v / 22) * (T.fige || T.sombre ? 1 : 0.75)); }
      if (T.fin != null && (T.fin - T.d) * T.sens < 0.03) { T.d = T.fin; T.v = 0; T.etat = 'arret'; T.t = 0; audio.trainChime?.(); T.arret?.(); }
    }
    T.pas?.(dt);
    if (!T) return;
    lire();
    // le regard tourne avec la voiture
    let e = P.yaw - T.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    if (Math.abs(e) > 1e-5 && Math.abs(e) < 1) ctx.turnLook?.(e);
    T.yaw = P.yaw;
    if (state.engin) state.engin.vry = P.yaw;
    ctx.montagne?.tubeMobile?.(T.fige ? null : { x: P.x, z: P.z, ux: -Math.sin(P.yaw), uz: -Math.cos(P.yaw), hl: 16, hw: 2.45, y0: P.y - 0.35, y1: P.y + 4.9 });
    // éclairage : jour, nuit, et les luminaires du tunnel qui passent
    const n = T.fige || T.sombre ? 0.8 + 0.2 * Math.max(0, Math.cos((T.d / PAS) * 2 * Math.PI)) ** 3 : 1 - 0.18 * (ctx.env?.night ?? 0);
    cab.mat.color.setScalar(n);
    const p = ctx.playerPos?.();
    if (p) { gate.x = p.x; gate.z = p.z; }
    gate.label = T.etat === 'arret' ? T.texteDescendre ?? 'E — Descendre du train' : '';
    // on se lève, on sort : avancer suffit
    if (T.etat === 'arret' && T.t > 1.2 && Math.hypot(ctx.moveAxes?.().fwd ?? 0, ctx.moveAxes?.().strafe ?? 0) > 0.6) T.descendre?.();
  });
  return {
    embarquer, debarquer, monde, pose: () => (T ? lire() : null), ecrire: (a, b) => cab?.ecrire(a, b),
    get T() { return T; },
    // point à `e` m de l'axe, côté `s`, au droit de la voiture
    cote: (s, e, dz = 0) => monde(s * e, 0, dz),
  };
}

// ------------------------------------------------------------ la liaison
// voie(d) : d = 0 au milieu du quai, croissant vers le tunnel, dont la bouche
// est à `D`. `quai()` → [[x, y, z], cap] où poser le voyageur.
const TROU = 30; // m après la bouche : la fenêtre ne voit plus que le tube
export function creerLiaison(ctx, train, { voie, D, ville, ici, la, infos = [], quai, cote = 1, tissu, vmax = 34, surRoute, ligne, depart = 0 }) { // depart : abscisse où l'on monte
  const { prof, per, PT, mobile } = tubeDecor();
  const camera = ctx.camera;
  // le tube qui défile, dans le repère de la voiture, et le jour au bout
  const tube = new THREE.Group();
  {
    const pos = [], uv = [], idx = [], Z = 150;
    [-Z, Z].forEach((z, r) => prof.forEach(([t, h], k) => {
      pos.push(t, h - RAIL, z); uv.push(z / PAS, per[k] / PT);
      if (r && k) { const a = k - 1, b = k, c = prof.length + k - 1, e = c + 1; idx.push(a, c, b, b, c, e); }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const jour = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ color: 0xcfe0f2, side: THREE.DoubleSide, fog: false }));
    jour.position.y = 2; jour.name = 'jour';
    const noir = new THREE.MeshBasicMaterial({ color: 0x030303, side: THREE.DoubleSide, fog: false });
    for (const z of [-149.6, 149.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), noir); m.position.set(0, 2, z); tube.add(m); }
    tube.add(new THREE.Mesh(g, mobile), jour);
    tube.userData.jour = jour;
    tube.traverse((m) => { m.layers.set(COUCHE); m.frustumCulled = false; });
    tube.name = 'tube-sans-fin'; tube.userData.noCull = true;
    tube.visible = false;
    ctx.scene.add(tube);
  }
  const bouche = tubeVoie(voie, D, D + TROU + 44);
  bouche.visible = false;
  ctx.scene.add(bouche);

  let masque = 1, pret = false, tubeT = 0, passe = false, infoT = 0, infoK = 0;
  const q = new URLSearchParams(location.search);
  if (ville) q.set('ville', ville); else q.delete('ville');
  q.delete('arrivee'); q.delete('cadre');
  const search = q.toString() ? `?${q}` : '';
  cadre.sur('pret', (m) => { pret = (m.search ?? search) === search; });
  const cacher = (on) => {
    if (on === tube.visible) return;
    tube.visible = on; bouche.visible = !on;
    if (on) { masque = camera.layers.mask; camera.layers.set(COUCHE); } else camera.layers.mask = masque;
  };
  const defiler = (T) => { // le motif du tube fixe : u = (d − D) / 12, d croissant
    const u = T.sens > 0 ? -1 : 1; // z local → d
    mobile.map.repeat.set(u, 1);
    mobile.map.offset.x = (((T.d - D) / PAS) % 1 + 1) % 1;
    const p = train.pose();
    tube.position.set(p.x, p.y, p.z); tube.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    tube.userData.jour.position.z = Math.max(-149, Math.min(149, (T.d - D) * T.sens)); // la bouche : derrière au départ, devant à l'arrivée
    tube.userData.jour.visible = Math.abs(T.d - D) < 148;
    if (ctx.scene.fog) tube.userData.jour.material.color.copy(ctx.scene.fog.color);
  };
  const etatPassage = (T) => {
    const p = train.pose();
    return { porte: 'train', phase: ((((T.d - D) / PAS) % 1) + 1) % 1, v: T.v, siege: [T.siege.x, T.siege.z], dl: (ctx.lookYaw?.() ?? p.yaw) - p.yaw, lp: ctx.lookPitch?.() ?? 0, date: Date.now() };
  };
  const quitter = () => { // hors cadre (ou monde suivant introuvable) : la page change, le voyage continue
    try { sessionStorage.setItem('lyon_voyage', '1'); sessionStorage.setItem('lyon_train', JSON.stringify({ ...etatPassage(train.T), date: 0 })); } catch { /* arrivée simple */ }
    const s = new URLSearchParams(search); s.set('arrivee', 'train');
    location.search = s.toString();
  };

  function partir() {
    if (train.T || ctx.isDriving?.()) return;
    pret = false; passe = false; tubeT = 0; infoT = 4; infoK = 0;
    try { sessionStorage.setItem('lyon_voyage', '1'); sessionStorage.removeItem('lyon_raccord_alpes'); } catch { /* rien */ }
    if (cadre.enCadre) cadre.precharger(search);
    bouche.visible = true;
    surRoute?.(true);
    const T = train.embarquer({
      voie, D, sens: 1, d: depart, vmax: Math.min(30, vmax), cote, tissu, attente: 2.6, liaison: true, presse: false, ligne,
      abandon: () => { cacher(false); bouche.visible = false; surRoute?.(false); if (cadre.enCadre) cadre.annuler(); },
      pas(dt) {
        if (T.d > D + TROU && !tube.visible) { T.fige = D + TROU; cacher(true); }
        if (!tube.visible) return;
        defiler(T);
        tubeT += dt; infoT += dt;
        if (infoT > 7.5 && infos.length) { infoT = 0; ctx.notify?.(infos[infoK++ % infos.length], 7000); }
        if (passe) return;
        if (cadre.enCadre && tubeT < 150) { if (pret && tubeT > 4.5) { passe = true; cadre.passer(etatPassage(T)); } } else if (tubeT > 4.5) { passe = true; quitter(); }
      },
    });
    train.ecrire(`Train pour ${la}`, `Départ de ${ici}`);
    ctx.notify?.(`🚆 En voiture ! Direction ${la}.`, 5000);
  }
  // assis dans le tube, la sortie est devant (e : état de l'autre monde)
  function arriver(e = {}) {
    const v = Math.max(18, Math.min(34, e.v ?? 28)), ph = 1 - (e.phase ?? 0), av = e.date ? Math.min(0.4, Math.max(0, (Date.now() - e.date) / 1000)) * v : 0;
    const base = TROU + v * 2.6, d = D + (Math.ceil(base / PAS - ph) + ph) * PAS - av;
    bouche.visible = true; surRoute?.(true);
    const T = train.embarquer({
      voie, D, sens: -1, d, v, fin: 0, fige: D + TROU, vmax, cote: -cote, tissu, siege: e.siege, regard: [e.dl ?? 0.62 * cote, e.lp ?? 0], liaison: true, ligne,
      abandon: () => { cacher(false); bouche.visible = false; surRoute?.(false); },
      pas() {
        if (T.fige != null) {
          if (T.d <= D + TROU) { T.fige = null; cacher(false); ctx.notify?.(`🚆 ${ici} dans un instant… (SAUT maintenu : plus vite)`, 6000); } else { cacher(true); defiler(T); }
        }
        if (T.d < D - 60) bouche.visible = false;
      },
      arret() { train.ecrire(`${ici}, terminus`, 'Tout le monde descend !'); ctx.notify?.(`🚉 ${ici}, terminus ! E ou avance pour descendre.`, 7000); audio.speak?.(`${ici}. Terminus du train.`, { rate: 0.95, volume: 0.7 }); },
      descendre() { const [p, cap] = quai(train); surRoute?.(false); train.debarquer(p, cap); ctx.notify?.(`🚉 ${ici}. Tu es libre, bonne balade !`, 5000); },
      texteDescendre: 'E — Descendre du train',
    });
    cacher(true); defiler(T);
    train.ecrire(`Prochain arrêt : ${ici}`, 'Terminus du train');
  }
  return { partir, arriver, D, voie, tube, bouche };
}
