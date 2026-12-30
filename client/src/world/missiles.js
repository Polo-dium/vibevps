// MISSILES GUIDÉS ET LEURRES du Rafale et du Tigre (27/12/2026, demande de Polo : « un peu à la Battlefield »).
//  - VERROUILLER : garder un véhicule (joueur, adversaire d'exercice, voiture qui roule) près du nez (Rafale) ou du
//    milieu de l'écran (Tigre, et Rafale à bord) ; le carré se resserre, puis « VERROUILLÉ » : R ou le bouton MISSILE.
//  - ÊTRE VISÉ : bip lent (on te vise), rapide (verrouillé), puis de plus en plus pressé quand le missile approche.
//  - LEURRES : F ou le bouton LEURRES ; deux salves, chacune revient en 16 s.
// Contre un joueur, le serveur fait voler le missile (server/src/missiles.js) ; ici on l'affiche. L'EXERCICE (menu) est
// local : un appareil du même genre qui te cherche, te verrouille et tire ; touché, on ne perd rien. Règles : shared/missiles.js.
import * as THREE from 'three';
import { GENRES, LEURRES, avancerMissile, cadence, creerAdversaire, creerMissile, creerReserve, pasAdversaire, pointChaud, reste, trompe } from '../../../shared/missiles.js';
import { PEINE, creerCoque, frapper, part, vieillir } from '../../../shared/coque.js';
import { EN } from '../i18n.js';
import { state } from '../state.js';
import { creerRafale } from './rafale.js';
import { creerTigre } from './tigre.js';
import { creerTrainees } from '../render/trainees.js';
import '../ui/missiles.css';

const T = (fr, en) => (EN ? en : fr), AV = new THREE.Vector3(0, 0, -1), alea = Math.random;
const dit = (d) => (d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', EN ? '.' : ',')} km` : `${Math.round(d / 10) * 10} m`);

const ZERO = [0, 0, 0];
// ---------- fumée et feux : deux nuages de points, quel que soit le nombre de missiles
function nuages(scene) {
  const N = 1100, F = 72, U = { uT: { value: 0 }, uH: { value: 700 }, uJour: { value: 1 } };
  const g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), vie = new Float32Array(N * 4).fill(-99); // né à, durée, taille, teinte
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aVie', new THREE.BufferAttribute(vie, 4));
  const elan = new Float32Array(N * 3), derive = new Float32Array(N * 4); g.setAttribute('aElan', new THREE.BufferAttribute(elan, 3)); g.setAttribute('aDerive', new THREE.BufferAttribute(derive, 4)); // poussée du rotor, qui retombe ; puis dérive, qui s'installe ; w : opacité
  const fumee = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec4 aVie, aDerive; attribute vec3 aElan; uniform float uT, uH; varying float vK, vC, vO; void main() { float a = (uT - aVie.x) / aVie.y; vK = a; vC = aVie.w; vO = aDerive.w; float s = max(0.0, uT - aVie.x); vec4 v = modelViewMatrix * vec4(position + vec3(0.0, a * 2.0, 0.0) + aElan * (1.0 - exp(-2.2 * s)) / 2.2 + aDerive.xyz * (s - (1.0 - exp(-1.6 * s)) / 1.6), 1.0); gl_Position = projectionMatrix * v; float r = aVie.z * (0.6 + 2.6 * sqrt(clamp(a, 0.0, 1.0))); gl_PointSize = (a < 0.0 || a > 1.0) ? 0.0 : clamp(uH * projectionMatrix[1][1] * r / max(0.1, -v.z), 1.5, 220.0); if (a < 0.0 || a > 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'uniform float uJour; varying float vK, vC, vO; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); if (d > 1.0) discard; vec3 c = mix(vec3(0.022), vec3(0.86, 0.87, 0.90), vC) * (0.25 + 0.75 * uJour) * (0.9 - 0.25 * p.y * -1.0); gl_FragColor = vec4(c, vO * (1.0 - d) * (1.0 - vK) * smoothstep(0.0, 0.03, vK));\n#include <colorspace_fragment>\n}' }));
  const gf = new THREE.BufferGeometry(), pf = new Float32Array(F * 3), tf = new Float32Array(F * 2); gf.setAttribute('position', new THREE.BufferAttribute(pf, 3)); gf.setAttribute('aF', new THREE.BufferAttribute(tf, 2));
  const feux = new THREE.Points(gf, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec2 aF; uniform float uH; varying float vI; void main() { vI = aF.y; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uH * projectionMatrix[1][1] * aF.x / max(0.1, -v.z), 7.0, 260.0); }',
    fragmentShader: 'varying float vI; void main() { float r = length(gl_PointCoord * 2.0 - 1.0); if (r > 1.0) discard; float c = 1.0 - smoothstep(0.0, 0.22, r), h = pow(1.0 - r, 2.6); gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * c * 1.6 * vI + vec3(1.0, 0.55, 0.18) * h * vI, 1.0);\n#include <colorspace_fragment>\n}' }));
  for (const o of [fumee, feux]) { o.frustumCulled = false; o.visible = false; Object.assign(o.userData, { noCull: true, noTile: true, noShadow: true }); scene.add(o); } fumee.renderOrder = 5; feux.renderOrder = 6; fumee.name = 'missiles-fumee'; feux.name = 'missiles-feux';
  let i = 0, dernier = -99, t = 0;
  return { U, bouffee(x, y, z, taille, duree, teinte = 1, pousse = null, suite = null, opacite = 0.55) { elan.set(pousse ?? ZERO, i * 3); derive.set(suite ?? ZERO, i * 4); derive[i * 4 + 3] = opacite; g.attributes.aElan.needsUpdate = g.attributes.aDerive.needsUpdate = true; pos.set([x, y, z], i * 3); vie.set([t, duree, taille, teinte], i * 4); i = (i + 1) % N; dernier = Math.max(dernier, t + duree); g.attributes.position.needsUpdate = g.attributes.aVie.needsUpdate = true; fumee.visible = true; },
    maj(dt, L, haut, jour) { t += dt; U.uT.value = t; U.uH.value = haut; U.uJour.value = jour; if (t > dernier) fumee.visible = false; const n = Math.min(F, L.length); for (let k = 0; k < n; k++) { pf.set(L[k].p, k * 3); tf[k * 2] = L[k].r; tf[k * 2 + 1] = L[k].i; } gf.setDrawRange(0, n); feux.visible = n > 0; if (n) gf.attributes.position.needsUpdate = gf.attributes.aF.needsUpdate = true; } };
}
let geoM = null, matM = null;
function corps() { // ogive claire, corps gris, quatre ailettes ; nez en −z, 2,9 m
  if (!geoM) { geoM = new THREE.LatheGeometry([[0, -1.45], [0.05, -1.36], [0.085, -1.1], [0.085, 1.4], [0, 1.4]].map(([r, z]) => new THREE.Vector2(r, z)), 12).rotateX(Math.PI / 2); matM = new THREE.MeshLambertMaterial({ color: 0xc9ced2, side: THREE.DoubleSide }); matM.defines = { NO_SNOW: '' }; }
  const m = new THREE.Group(), c = new THREE.Mesh(geoM, matM); m.add(c); for (let i = 0; i < 2; i++) { const a = new THREE.Mesh(corps.aile ??= new THREE.BoxGeometry(0.62, 0.012, 0.34), matM); a.position.z = 1.15; a.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; m.add(a); } m.traverse((o) => { o.frustumCulled = false; Object.assign(o.userData, { noCull: true, noShadow: true, noTile: true }); }); return m;
}

export function createMissiles(ctx, { scene, camera, renderer, controls, net, audio, ui, remotes, isTouch, getMyId }) {
  const N = nuages(scene), R = creerTrainees(scene), vols = new Map(), feux = [], chutes = [], P = () => controls.position; let local = -1;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion();
  const genre = () => { const v = controls.vehicle; return v?.orientation && !v.remoteControl && !ctx.inHiFi && !ctx.ejection?.enCours ? (v.jet ? 'rafale' : v.helico && !v.police ? 'tigre' : null) : null; };
  const sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0, haut = () => P().y - sol(P().x, P().z);

  // ---------- écran
  const div = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.dataset.noi18n = ''; d.innerHTML = html; document.body.append(d); return d; };
  const carre = div('mis-cible', '<i></i><b></b><span></span>'), alerte = div('mis-alerte', '<b></b><span></span>'), soute = isTouch ? null : div('mis-soute');
  const bouton = (id, mot, fn) => { const b = document.createElement('button'); b.id = id; b.className = 'mis-bt'; b.dataset.noi18n = ''; b.innerHTML = `${mot}<small></small>`; const f = (e) => { e.preventDefault(); e.stopPropagation(); fn(); }; b.addEventListener('touchstart', f, { passive: false }); b.addEventListener('click', f); document.body.append(b); return b; };
  const btM = isTouch ? bouton('bt-missile', 'MISSILE', () => tirer()) : null, btL = isTouch ? bouton('bt-leurre', T('LEURRES', 'FLARES'), () => leurrer()) : null;

  // ---------- à bord
  let g = null, stock = null, charges = null, cible = null, prise = 0, cache = 0, tCible = 0, tEnvoi = 0, envoye = 0, bipV = 0, explique = false, dernierTir = -1e9, finLeurres = 0;
  let affiche = false; const vises = new Map(); let bipA = 0, etatA = 0; // qui me vise : id → { k, fin }
  const maintenant = () => performance.now();
  const vitesses = new WeakMap(); // vitesse d'une cible d'après ses positions affichées
  function vitesse(o, p, dt) { let s = vitesses.get(o); if (!s) { vitesses.set(o, s = { p: [...p], v: [0, 0, 0] }); return s.v; } if (dt > 0) { const k = 1 - Math.exp(-dt * 6); for (let i = 0; i < 3; i++) { s.v[i] += ((p[i] - s.p[i]) / dt - s.v[i]) * k; s.p[i] = p[i]; } } return s.v; }
  const moi = { p: [0, 0, 0], v: [0, 0, 0], s: 0 }; // le joueur, en cible
  const etat = (c) => { // position et vitesse d'une cible, là où elle est maintenant
    if (!c) return null; if (c.sorte === 'moi') return moi;
    if (c.sorte === 'exo') return exo?.A && !exo.chute ? { p: exo.A.p, v: exo.A.v } : null;
    if (c.sorte === 'auto') { const a = c.o; return a.seg && a.y > -50 ? { p: [a.x, a.y + 0.7, a.z], v: [-Math.sin(a.ry ?? 0) * a.speed, 0, -Math.cos(a.ry ?? 0) * a.speed] } : null; }
    const p = remotes.getPos(c.id); return p ? { p: [p.x, p.y + (c.veh === 1 ? 0.6 : 1.2), p.z], v: c.vit ?? [0, 0, 0] } : null;
  };
  const mienne = (a, b) => a && b && a.sorte === b.sorte && (a.id === b.id) && (a.o === b.o);

  /** écart (rad) entre la cible et l'axe de tir : le nez du Rafale, le regard pour le Tigre et à bord */
  function ecart(p) {
    const v = controls.vehicle; let e = 9; v2.fromArray(p);
    if (g === 'rafale') e = v1.copy(v2).sub(P()).normalize().angleTo(_nez.copy(AV).applyQuaternion(v.orientation));
    if (g === 'tigre' || !v.thirdPerson) e = Math.min(e, v1.copy(v2).sub(camera.position).normalize().angleTo(camera.getWorldDirection(_nez)));
    return e;
  }
  const _nez = new THREE.Vector3();
  /** un mur ou une colline entre les deux ? */
  function cachee(p) {
    const o = P(), dx = p[0] - o.x, dy = p[1] - o.y - 1, dz = p[2] - o.z, D = Math.hypot(dx, dy, dz); for (let i = 1; i < 14; i++) { const k = i / 14; if (sol(o.x + dx * k, o.z + dz * k) > o.y + 1 + dy * k) return true; }
    if (Math.min(o.y, p[1]) > sol(p[0], p[2]) + 220) return false; v1.set(dx, dy, dz).divideScalar(D); const d0 = Math.min(12, D * 0.3); return (ctx.worldHit?.(v2.set(o.x, o.y + 1, o.z).addScaledVector(v1, d0), v1, Math.min(1500, D - d0)) ?? Infinity) < Math.min(1500, D - d0) - 14;
  }
  function chercher() {
    const G = GENRES[g], o = P(); let best = null; const voir = (c) => { const e = etat(c); if (!e) return; const D = Math.hypot(e.p[0] - o.x, e.p[1] - o.y, e.p[2] - o.z); if (D > G.portee || D < 40) return; const a = ecart(e.p); if (a > G.cone * (mienne(c, cible) ? 1.35 : 1)) return; const n = a / G.cone + D / G.portee * 0.35 - (mienne(c, cible) ? 0.5 : 0) + (c.sorte === 'auto' ? 0.6 : 0); if (!best || n < best.n) best = { c, n, p: e.p }; };
    if (exo?.A && !exo.chute) voir({ sorte: 'exo', id: 0, nom: T('Adversaire', 'Opponent') });
    for (const r of remotes.vehicules()) voir({ sorte: 'joueur', id: r.id, nom: r.name, veh: r.veh, vit: suivis.get(r.id)?.v });
    for (const a of ctx.trafficMoving ?? []) if (a.seg) voir({ sorte: 'auto', o: a, nom: T('Voiture', 'Car') });
    return best;
  }
  const suivis = new Map();
  const signaler = (k) => { const now = maintenant(); if (cible?.sorte !== 'joueur') return; if (k !== envoye || now - tEnvoi > 800) { envoye = k; tEnvoi = now; net.send({ t: 'mlock', c: cible.id, k }); } };
  function lacher() { if (cible) signaler(0); cible = null; prise = 0; cache = 0; envoye = 0; }

  function tirer() {
    if (!g) return false; const now = maintenant();
    if (!cible || prise < 1) { ui.toast(T('🎯 Pas de cible : garde un véhicule dans le carré jusqu’à « VERROUILLÉ ».', '🎯 No target: keep a vehicle in the square until “LOCKED”.'), 2500); audio.bipVerrou?.(3); return true; }
    if (now - dernierTir < 750) return true;
    if (!stock.prendre(now)) { ui.toast(T('🚀 Missiles en rechargement…', '🚀 Missiles reloading…'), 1800); audio.bipVerrou?.(3); return true; }
    dernierTir = now; const d = _nez.copy(AV).applyQuaternion(controls.vehicle.orientation).toArray(); audio.missile?.(1); ctx.kick?.(0.006, 0); navigator.vibrate?.(35);
    if (cible.sorte === 'joueur') net.send({ t: 'mtir', c: cible.id, d }); else ajouter(local--, creerMissile(g, [P().x, P().y + 0.2, P().z], d, controls.vehicle.speed ?? 0), cible, 'moi');
    return true;
  }
  function leurrer() {
    if (!g) return false; const now = maintenant(); if (now < finLeurres - 1200) return true;
    if (!charges.prendre(now)) { ui.toast(T('🎆 Leurres en rechargement…', '🎆 Flares reloading…'), 1800); audio.bipVerrou?.(3); return true; }
    finLeurres = now + LEURRES.duree * 1000; salve(() => moi, controls.vehicle.orientation); audio.leurres?.(1); navigator.vibrate?.([20, 40, 20, 40, 20]); net.send({ t: 'mleurre' });
    for (const m of vols.values()) if (m.local && m.c.sorte === 'moi' && trompe(m, moi.p)) m.leurre = pointChaud(moi.p, moi.v); return true;
  }
  /** dix points brûlants, par paires, de part et d'autre */
  function salve(qui, q) { salves.push({ qui, q, n: 0, t: 0 }); }
  const salves = [];

  function ajouter(i, m, c, par) { const o = corps(); scene.add(o); Object.assign(m, { i, c, par, o, local: i < 0, f: 0, corr: null }); placer(m); vols.set(i, m); return m; }
  function placer(m) { m.o.position.fromArray(m.p); m.o.quaternion.copy(q1.setFromUnitVectors(AV, v1.fromArray(m.d))); m.o.updateMatrix(); m.o.updateMatrixWorld(true); }
  function finir(m, w, p = m.p) {
    if (!vols.delete(m.i)) return; scene.remove(m.o); const D = v1.fromArray(p).distanceTo(camera.position);
    if (w === 'but' || w === 'mur') boum(p, D, w === 'but' ? 1 : 0.7); else if (w === 'leurre') { for (let k = 0; k < 6; k++) N.bouffee(p[0] + alea() * 6 - 3, p[1] + alea() * 6 - 3, p[2] + alea() * 6 - 3, 2.4, 1.6); eclair(p, 14, 0.25); if (D < 1500) audio.explosionLoin?.(0.5 * Math.max(0.1, 1 - D / 1500)); }
    if (m.c?.sorte === 'moi' && (w === 'leurre' || w === 'perdu' || w === 'mur')) ui.toast(w === 'leurre' ? T('🎆 Leurré !', '🎆 Fooled it!') : T('😮‍💨 Raté !', '😮‍💨 Missed!'), 1800);
  }
  const eclairs = []; const eclair = (p, r, d) => eclairs.push({ p: [...p], r, d, t: 0 });
  function boum(p, D, k) { for (let i = 0; i < 16; i++) N.bouffee(p[0] + (alea() - 0.5) * 11 * k, p[1] + (alea() - 0.5) * 9 * k, p[2] + (alea() - 0.5) * 11 * k, 3.4 * k, 2.4 + alea() * 1.6, i % 3 ? 0.18 : 0.5); eclair(p, 34 * k, 0.45); if (D < 4500) audio.explosionLoin?.(Math.max(0.07, 1 - D / 2200)); if (D < 60) ctx.kick?.(0.02, 0.01); ctx.shockAt?.(...p); }

  // ---------- réseau
  net.on('mis', (m) => { const c = m.c === getMyId() ? { sorte: 'moi' } : { sorte: 'joueur', id: m.c, veh: 2 }; const x = ajouter(m.i, Object.assign(creerMissile(m.k, m.p, m.d), { s: m.s }), c, m.by === getMyId() ? 'moi' : m.by); if (x.par !== 'moi') { const D = v1.fromArray(m.p).distanceTo(P()); if (D < 1200) audio.missile?.(Math.max(0.15, 1 - D / 1200)); } });
  net.on('mup', ({ m: l }) => { for (const [i, x, y, z, a, b, c, s] of l) { const m = vols.get(i); if (m) { m.corr = [x - m.p[0], y - m.p[1], z - m.p[2]]; m.d = [a, b, c]; m.s = s; } } });
  net.on('mdev', ({ i, p, v }) => { const m = vols.get(i); if (m) m.leurre = { p, v }; });
  net.on('mfin', ({ i, w, p }) => { const m = vols.get(i); if (m) finir(m, w, p); });
  net.on('mlock', ({ id, k }) => { if (k) vises.set(id, { k, fin: maintenant() + 1700 }); else vises.delete(id); });
  net.on('mleurre', ({ id }) => { if (id === getMyId()) return; const p = remotes.getPos(id); if (!p) return; salve(() => ({ p: p.toArray(), v: suivis.get(id)?.v ?? [0, 0, 0] }), null); const D = p.distanceTo(P()); if (D < 900) audio.leurres?.(1 - D / 900); if (cible?.id === id) prise = 0; });
  net.on('mabat', (m) => { if (m.by === getMyId()) { audio.kill?.(false); ui.toast(T(`💥 COUP AU BUT ! ${m.victimName} s’éjecte. +50 XP`, `💥 HIT! ${m.victimName} ejects. +50 XP`), 5000); } else if (m.id !== getMyId()) ui.toast(T(`🚀 ${m.byName} a descendu ${m.victimName}`, `🚀 ${m.byName} shot down ${m.victimName}`), 4000); });

  // ---------- exercice : l'adversaire
  let exo = null;
  const appareil = (k) => (exo.modeles[k] ??= (() => { const o = k === 'tigre' ? creerTigre() : creerRafale(); o.rotation.order = 'YXZ'; Object.assign(o.userData, { noCull: true, noTile: true, garderLoin: true }); o.name = 'adversaire'; scene.add(o); return o; })());
  function arriver() { const cap = controls.vehicle.heading + (alea() - 0.5) * 1.2, D = g === 'tigre' ? 1100 : 2800, x = P().x - Math.sin(cap) * D, z = P().z - Math.cos(cap) * D; exo.k = g; exo.A = creerAdversaire(g, [x, Math.max(sol(x, z) + (g === 'tigre' ? 90 : 320), P().y + 60), z], cap + Math.PI); exo.A.coque = creerCoque(g === 'tigre' ? 2 : 1); exo.chute = null; exo.alarme = 0; ui.toast(T('⚔️ Adversaire en approche, droit devant !', '⚔️ Opponent incoming, dead ahead!'), 3500); }
  function exercice(on = !exo) {
    if (!on) { if (exo) { for (const o of Object.values(exo.modeles)) scene.remove(o); ui.toast(T(`⚔️ Exercice terminé : toi ${exo.pour}, lui ${exo.contre}.`, `⚔️ Exercise over: you ${exo.pour}, them ${exo.contre}.`), 5000); } exo = null; if (cible?.sorte === 'exo') lacher(); vises.delete('exo'); for (const m of [...vols.values()]) if (m.par === 'exo') finir(m, 'fin'); return; }
    if (ctx.ville && !genre()) { ui.toast(T('⚔️ L’exercice se joue aux commandes du Rafale ou du Tigre.', '⚔️ Fly the Rafale or the Tigre first.'), 4000); return; }
    exo = { pour: 0, contre: 0, A: null, chute: null, modeles: {}, t: 3 }; ui.toast(genre() ? T('⚔️ Exercice aérien : un adversaire arrive. Touché, tu ne perds rien.', '⚔️ Air combat exercise: an opponent is coming. Getting hit costs you nothing.') : T('⚔️ Exercice prêt : prends le Rafale ou le Tigre à Bron et décolle, l’adversaire t’attend en l’air.', '⚔️ Exercise ready: take the Rafale or the Tigre at Bron, your opponent waits in the air.'), 6000);
  }
  /** l'adversaire est touché (canon, roquette, missile) : sa coque est locale */
  function blesserExo(arme) {
    const A = exo?.A; if (!A || exo.chute) return; const w = frapper(A.coque, PEINE[arme]); if (w === 3) return abattreExo();
    if (w > 0) ui.toast(w === 2 ? T('🔥 Il est en feu !', '🔥 They’re on fire!') : T(`💨 Il fume : ${Math.ceil(part(A.coque) * 100)} %`, `💨 Smoking: ${Math.ceil(part(A.coque) * 100)}%`), 1800);
  }
  function abattreExo() { exo.pour++; exo.chute = { t: 0, r: exo.A.roulis, f: 0 }; boum(exo.A.p, v1.fromArray(exo.A.p).distanceTo(camera.position), 0.8); audio.kill?.(false); ui.toast(T(`💥 ABATTU ! Toi ${exo.pour}, lui ${exo.contre}.`, `💥 SHOT DOWN! You ${exo.pour}, them ${exo.contre}.`), 4000); if (cible?.sorte === 'exo') lacher(); }
  function subirExo(arme) { if (!ctx.degats?.exercice(arme)) return; exo.contre++; ui.toast(T(`💢 ABATTU ! En vrai tu t’éjectais. Toi ${exo.pour}, lui ${exo.contre}.`, `💢 SHOT DOWN! For real you’d be ejecting. You ${exo.pour}, them ${exo.contre}.`), 4500); }
  /** son canon : de courtes rafales quand tu passes devant son nez */
  function canonExo(A, dt) {
    const d = [0, 1, 2].map((i) => moi.p[i] - A.p[i]), D = Math.hypot(...d), t = exo.k === 'tigre', dans = g && D < (t ? 420 : 700) && (d[0] * A.d[0] + d[1] * A.d[1] + d[2] * A.d[2]) / D > (t ? 0.75 : 0.985);
    exo.rafale = (exo.rafale ?? 0) - dt; if (exo.rafale < -2.6) exo.rafale = dans ? 1 : -2.6; if (exo.rafale <= 0 || !dans || (exo.coup = (exo.coup ?? 0) - dt) > 0) return; exo.coup = 0.1;
    const au = alea() < (t ? 0.3 : 0.4), e = au ? 1 : 7, b = moi.p.map((x) => x + (alea() - 0.5) * e); ctx.traceur?.([...A.p], b); if (D < 900) audio.shotOf?.('minigun', 0.5 * (1 - D / 900)); if (au) subirExo('canon');
  }
  function jouerExo(dt) {
    if (cibleExo) cibleExo.inactif = !exo?.A || !!exo.chute;
    if (!exo) return; if (!g || haut() < 12) { exo.dehors = (exo.dehors ?? 0) + dt; if (exo.A && exo.dehors > 25) { for (const o of Object.values(exo.modeles)) o.visible = false; exo.A = null; exo.t = 3; } if (!exo.A) return; } else exo.dehors = 0;
    if (!exo.A || (exo.k !== g && g)) { for (const o of Object.values(exo.modeles)) o.visible = false; if ((exo.t -= dt) <= 0) { exo.t = 7; arriver(); } return; }
    const A = exo.A, o = appareil(exo.k); o.visible = true;
    if (exo.chute) { const C = exo.chute; C.t += dt; A.v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) A.p[i] += A.v[i] * dt; C.r += dt * 2.4; if ((C.f += dt) > 0.05) { C.f = 0; N.bouffee(...A.p, 3.2, 3.5, 0.12); } if (A.p[1] < sol(A.p[0], A.p[2]) + 1 || C.t > 14) { boum(A.p, v1.fromArray(A.p).distanceTo(camera.position), 1.3); o.visible = false; exo.A = null; exo.t = 7; return; } o.rotation.set(-0.4 - C.t * 0.12, Math.atan2(-A.v[0], -A.v[2]), C.r); }
    else {
      let danger = null, s = 99; for (const m of vols.values()) if (m.c.sorte === 'exo' && !m.leurre) { const r = reste(m, { p: A.p, v: A.v }); if (r < s) { s = r; danger = m; } }
      const J = g ? moi : { ...moi, s: 0 }, r = pasAdversaire(A, J, s < 5 ? danger : null, sol, dt);
      if (danger && s < 2.4 && danger.des == null) { danger.des = alea(); if (danger.des < 0.45 && A.charges.prendre(maintenant())) { salve(() => ({ p: A.p, v: A.v }), null); audio.leurres?.(0.4); if (trompe(danger, A.p)) danger.leurre = pointChaud(A.p, A.v); prise = 0; ui.toast(T('🎆 Il a lâché ses leurres !', '🎆 They dropped flares!'), 2000); } }
      if (g && maintenant() > finLeurres) { if (r === 'vise') vises.set('exo', { k: A.vise > 1.4 ? 2 : 1, fin: maintenant() + 300 }); if (r === 'tir') { ajouter(local--, creerMissile(exo.k, A.p, [0, 1, 2].map((i) => moi.p[i] - A.p[i]), A.s), { sorte: 'moi' }, 'exo'); audio.missile?.(0.3); } }
      o.rotation.set(Math.asin(Math.max(-1, Math.min(1, A.d[1]))), Math.atan2(-A.d[0], -A.d[2]), A.roulis);
      canonExo(A, dt); if (vieillir(A.coque, dt, false) === 3) abattreExo();
    }
    o.position.fromArray(A.p); o.updateMatrix(); o.updateMatrixWorld(true);
    if (ctx.degats) { if (!cibleExo) { cibleExo = new ctx.degats.CibleAir(1, (h) => { audio.hitmarker?.(false); ui.hitmarker?.(false); blesserExo(h?.roquette ? 'roquette' : 'canon'); }); ctx.shootables.push(cibleExo); } cibleExo.vjet = A.coque.vjet; cibleExo.poser(o); cibleExo.inactif = !!exo.chute; const e = exo.chute ? 3 : A.coque.e; if (e) ctx.degats.bruler(exo.s ??= {}, A.coque.vjet, e, o, dt); else exo.s = {}; }
     o.userData.animer(dt, { occupe: true, rotor: 1, alt: 300, vitesse: A.s, gaz: 0.7, tangage: 0, d: o.position.distanceTo(camera.position) });
  }
  function touche(m) { // missile local arrivé
    const c = m.c; finir(m, 'but');
    if (c.sorte === 'exo' && exo?.A) blesserExo('missile');
    else if (c.sorte === 'moi' && exo) subirExo('missile');
    else if (c.sorte === 'auto') { ctx.detruireVoiture?.(c.o); fumerolles.push({ p: [...m.p], t: 0, f: 0 }); ui.toast(T('💥 Voiture détruite !', '💥 Car destroyed!'), 2500); if (mienne(c, cible)) lacher(); }
  }
  const fumerolles = [], lueurs = []; let cibleExo = null; // lueurs : feux des appareils touchés (world/degats.js)

  // ---------- chaque image
  function maj(dt) {
    const v = controls.vehicle, now = maintenant(), av = g; g = genre();
    if (g !== av) { lacher(); if (g && stock?.g !== g) { stock = Object.assign(creerReserve(GENRES[g].stock, GENRES[g].recharge), { g }); charges ??= creerReserve(LEURRES.charges, LEURRES.recharge); } }
    const montre = !!g && !state.photoMode && !state.overlayOpen; if (montre !== affiche) document.body.classList.toggle('arme-guidee', affiche = montre);
    moi.p[0] = P().x; moi.p[1] = P().y + 1; moi.p[2] = P().z; moi.v = vitesse(moi, moi.p, dt); moi.s = Math.hypot(...moi.v);
    if (controls.vehicle || vols.size) for (const r of remotes.vehicules()) { let s = suivis.get(r.id); if (!s) suivis.set(r.id, s = {}); s.v = vitesse(s, r.pos.toArray(), dt); } else if (suivis.size) suivis.clear();
    camera.updateMatrixWorld(); jouerExo(dt);
    const enAir = g && haut() > 5;
    if (enAir && !explique) { explique = true; let deja = false; try { deja = !!sessionStorage.getItem('lyon_dit_missiles'); sessionStorage.setItem('lyon_dit_missiles', '1'); } catch { /* privé */ } if (!deja) ui.toast(isTouch ? T('🚀 Missiles guidés : garde un véhicule près du milieu jusqu’à « VERROUILLÉ », puis MISSILE. Si ça bipe, c’est toi la cible : LEURRES ! Pour t’entraîner : ☰ → Jouer → Exercice aérien.', '🚀 Guided missiles: keep a vehicle near the centre until “LOCKED”, then MISSILE. If it beeps, you’re the target: FLARES! To practise: ☰ → Play → Air combat exercise.') : T('🚀 Missiles guidés : garde un véhicule près du milieu jusqu’à « VERROUILLÉ », puis R. Si ça bipe, c’est toi la cible : F pour les leurres ! Pour t’entraîner : menu N → Exercice aérien.', '🚀 Guided missiles: keep a vehicle near the centre until “LOCKED”, then R. If it beeps, you’re the target: F for flares! To practise: menu N → Air combat exercise.'), 9000); }
    // verrouillage
    if (enAir) {
      if ((tCible -= dt) <= 0) { tCible = 0.1; const b = chercher(); if (!mienne(b?.c, cible)) { lacher(); if (b && !cachee(b.p)) cible = b.c; } else if (b) { cible = b.c; cache = cachee(b.p) ? cache + 0.1 : 0; if (cache > 0.6) lacher(); } }
      const e = etat(cible); if (cible && !e) lacher();
      if (cible) { const avant = prise; prise = Math.min(1, prise + dt / GENRES[g].verrou); signaler(prise >= 1 ? 2 : 1); bipV -= dt; if (bipV <= 0) { bipV = prise >= 1 ? 0.16 : 0.34 - 0.14 * prise; audio.bipVerrou?.(prise >= 1 ? 1 : 0); } if (prise >= 1 && avant < 1) navigator.vibrate?.(20); dessinerCible(e); }
    } else if (cible) lacher();
    if (!cible || !affiche) carre.style.display = 'none';
    // les missiles
    const L = [];
    for (const m of [...vols.values()]) {
      const c = etat(m.c), px = m.p[0], py = m.p[1], pz = m.p[2]; if (!c && m.local && m.c.sorte !== 'moi') { finir(m, 'perdu'); continue; }
      const w = avancerMissile(m, c, dt); if (m.leurre) for (let i = 0; i < 3; i++) m.leurre.p[i] += m.leurre.v[i] * dt;
      if (m.corr) { const k = 1 - Math.exp(-7 * dt); for (let i = 0; i < 3; i++) { const x = m.corr[i] * k; m.p[i] += x; m.corr[i] -= x; } }
      placer(m); v1.set(m.p[0] - px, m.p[1] - py, m.p[2] - pz); const pas = v1.length() || 1;
      m.f += pas; for (const e = Math.max(5, pas / 5); m.f > e; m.f -= e) { const k = 1 - m.f / Math.max(pas, m.f); if (m.t < 6.5) N.bouffee(px + v1.x * k - m.d[0] * 2, py + v1.y * k, pz + v1.z * k - m.d[2] * 2, 0.8, 2.6); }
      if (m.t < 6) L.push({ p: [m.p[0] - m.d[0] * 2, m.p[1] - m.d[1] * 2, m.p[2] - m.d[2] * 2], r: 1.9, i: 1 });
      // mur, toit, colline : le tireur le voit, et le dit au serveur
      let mur = m.p[1] < sol(m.p[0], m.p[2]); if (!mur && m.t > 0.25 && (m.local || m.par === 'moi') && m.p[1] < sol(m.p[0], m.p[2]) + 220) { v1.divideScalar(pas); mur = (ctx.worldHit?.(v2.set(px, py, pz), v1, pas + 1) ?? Infinity) <= pas + 1 && !(c && Math.hypot(c.p[0] - m.p[0], c.p[1] - m.p[1], c.p[2] - m.p[2]) < 14); }
      if (m.local) { if (w === 'but') touche(m); else if (w || mur) finir(m, w ?? 'mur'); } else if (mur && m.par === 'moi' && !m.dit) { m.dit = true; net.send({ t: 'mmur', i: m.i }); } else if (m.t > 14) finir(m, 'perdu');
    }
    // leurres
    for (let i = salves.length - 1; i >= 0; i--) { const s = salves[i]; s.t -= dt; while (s.t <= 0 && s.n < 5) { s.t += 0.11; s.n++; const e = s.qui(), l = Math.hypot(e.v[0], e.v[2]) || 1, rx = l > 5 ? -e.v[2] / l : 1, rz = l > 5 ? e.v[0] / l : 0; for (const c of [-1, 1]) feux.push({ p: [e.p[0] + rx * c, e.p[1] - 1, e.p[2] + rz * c], v: [e.v[0] * 0.55 + rx * c * (24 + s.n * 2), e.v[1] * 0.5 - 7 + s.n, e.v[2] * 0.55 + rz * c * (24 + s.n * 2)], t: 0, r: R.ouvrir([e.p[0] + rx * c, e.p[1] - 1, e.p[2] + rz * c]) }); } if (s.n >= 5) salves.splice(i, 1); }
    for (let i = feux.length - 1; i >= 0; i--) { const f = feux[i]; f.t += dt; if (f.t > 3.4) { feux.splice(i, 1); continue; } const k = Math.exp(-0.9 * dt); f.v[0] *= k; f.v[2] *= k; f.v[1] = f.v[1] * k - 7 * dt; for (let j = 0; j < 3; j++) f.p[j] += f.v[j] * dt; R.suivre(f.r, f.p); const b = Math.min(1, (3.4 - f.t) * 1.5), s = 0.7 + 0.3 * alea(); L.push({ p: f.p, r: 3.4 * s, i: b * s }, { p: f.p, r: 1.1, i: b * 1.5 }); }
    R.maj(dt, 1 - 0.8 * (ctx.env?.night ?? 0));
    for (let i = eclairs.length - 1; i >= 0; i--) { const e = eclairs[i]; e.t += dt; if (e.t > e.d) { eclairs.splice(i, 1); continue; } L.push({ p: e.p, r: e.r * (0.5 + e.t / e.d), i: 1 - e.t / e.d }); }
    for (let i = fumerolles.length - 1; i >= 0; i--) { const f = fumerolles[i]; f.t += dt; if (f.t > 9) { fumerolles.splice(i, 1); continue; } if ((f.f += dt) > 0.14) { f.f = 0; N.bouffee(f.p[0] + alea() - 0.5, f.p[1] + alea() * 1.5, f.p[2] + alea() - 0.5, 1.7, 3.2, 0.1); } }
    L.push(...lueurs); lueurs.length = 0;
    N.maj(dt, L, renderer.domElement.height * 0.5, 1 - 0.75 * (ctx.env?.night ?? 0));
    avertir(dt, now); if (g) reserves(now);
  }
  function dessinerCible(e) {
    const p = v1.fromArray(e.p), D = p.distanceTo(P()), z = v2.copy(p).applyMatrix4(camera.matrixWorldInverse).z; if (z > -0.5) { carre.style.display = 'none'; return; }
    p.project(camera); carre.style.display = 'block'; carre.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight).toFixed(1)}px)`; const pris = prise >= 1; carre.classList.toggle('pris', pris); carre.style.setProperty('--t', `${Math.round(112 - 64 * prise)}px`);
    const mot = pris ? T('VERROUILLÉ', 'LOCKED') + (isTouch ? '' : ' [R]') : T('ACQUISITION', 'LOCKING'), bas = `${cible.nom ?? ''} · ${dit(D)}`; if (carre.children[1].textContent !== mot) carre.children[1].textContent = mot; if (carre.children[2].textContent !== bas) carre.children[2].textContent = bas;
  }
  /** on me vise, on m'a verrouillé, un missile arrive : le bandeau et les bips */
  function avertir(dt, now) {
    let k = 0, s = 99, m0 = null; if (controls.vehicle) { for (const [id, x] of vises) if (now > x.fin) vises.delete(id); else k = Math.max(k, x.k); for (const m of vols.values()) if (m.c.sorte === 'moi' && !m.leurre) { const r = reste(m, moi); if (r < s) { s = r; m0 = m; } } if (m0) k = 3; }
    if (k !== etatA) { alerte.className = k ? `n${k}` : ''; if (k > etatA) bipA = 0; etatA = k; btL?.classList.toggle('danger', k === 3); if (k === 3) navigator.vibrate?.([60, 40, 60]); }
    if (!k) return; bipA -= dt; if (bipA <= 0) { bipA = cadence(k, s); audio.alerteMissile?.(k, s); }
    let mot = k === 1 ? T('ON TE VISE', 'BEING TARGETED') : k === 2 ? T('VERROUILLÉ', 'LOCKED ON') : 'MISSILE', bas = g ? (isTouch ? T('prépare les LEURRES', 'get FLARES ready') : T('leurres : F', 'flares: F')) : T('mets-toi à couvert !', 'take cover!');
    if (m0) { const dx = m0.p[0] - moi.p[0], dz = m0.p[2] - moi.p[2], D = Math.hypot(dx, m0.p[1] - moi.p[1], dz), f = camera.getWorldDirection(v1), av = dx * f.x + dz * f.z, dr = -dx * f.z + dz * f.x, a = Math.atan2(dr, av); mot = `${['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round(a / (Math.PI / 4)) + 8) % 8]} MISSILE ${dit(D)}`; bas = g ? (charges.maj(now) ? (isTouch ? T('LEURRES !', 'FLARES!') : T('LEURRES ! [F]', 'FLARES! [F]')) : T('vire serré !', 'break hard!')) : T('à couvert !', 'take cover!'); }
    if (alerte.children[0].textContent !== mot) alerte.children[0].textContent = mot; if (alerte.children[1].textContent !== bas) alerte.children[1].textContent = bas;
  }
  let vuR = '';
  function reserves(now) {
    const nM = stock.maj(now), nL = charges.maj(now), pts = (n, max) => '●'.repeat(n) + '○'.repeat(max - n), pM = stock.part(now), pL = charges.part(now), cle = `${nM}${nL}${Math.round(pM * 20)}${Math.round(pL * 20)}${prise >= 1}`; if (cle === vuR) return; vuR = cle;
    if (soute) soute.innerHTML = `🚀 ${pts(nM, stock.max)} <kbd>R</kbd>&ensp; 🎆 ${pts(nL, charges.max)} <kbd>F</kbd>`;
    else { btM.lastChild.textContent = pts(nM, stock.max); btL.lastChild.textContent = pts(nL, charges.max); btM.style.setProperty('--p', `${Math.round(pM * 100)}%`); btL.style.setProperty('--p', `${Math.round(pL * 100)}%`); btM.classList.toggle('pret', prise >= 1 && nM > 0); btM.classList.toggle('vide', !nM); btL.classList.toggle('vide', !nL); }
  }
  // (en capture : à pied R recharge et F sort la bombe de peinture)
  addEventListener('keydown', (e) => { if (!genre() || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return; const f = e.code === 'KeyR' ? tirer : e.code === 'KeyF' || e.code === 'KeyQ' ? leurrer : null; if (!f) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) f(); }, true);
  addEventListener('lyon:exercice', () => exercice());
  ctx.updatables.push(maj);
  return (ctx.missiles = { fumer: N.bouffee, lueurs, boum, blesserExo, subirExo, get cibleExo() { return cibleExo; }, tirer, leurrer, exercice, vols, feux, get cible() { return cible; }, get prise() { return prise; }, get exo() { return exo; }, get alerte() { return etatA; }, etat: () => ({ g, stock: stock?.n, charges: charges?.n }) });
}
