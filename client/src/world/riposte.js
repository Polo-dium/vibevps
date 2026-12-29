// LA RIPOSTE LYONNAISE (29/12/2026, demande de Polo) : tirer sur les passants réveille la ville. Règles pures et chiffres :
// shared/riposte.js ; textes : shared/riposte-textes.js ; corps : riposteHommes.js ; bagarre au sol : riposteBagarre.js ;
// voitures, hélicoptère, chars : riposteMoyens.js.
//   1 des gones sortent une arme de poing, s'abritent, tirent par rafales ; qui reste planté là voit arriver un costaud
//     dans son dos   2 la police municipale   3 les gendarmes   4 l'hélicoptère   5 les chars Leclerc
// Tout est local au joueur (comme les passants et l'invasion) : les autres ne sont ni visés ni gênés. Les dégâts passent
// par `ouch`, bornés par la « bourse ». Jamais dans l'arène, l'énigme de coco.png, une poche, une course, un tournage,
// hors de Lyon, ni dans une tenue sobre. `?noriposte` coupe ; `ctx.riposte` (bancs : niveau(n), etat).
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { state } from '../state.js';
import { tenue } from '../tenues.js';
import { armeDe, chance, choisirAbri, creerBourse, creerRecherche, creerSurplace, effectifs, NIVEAUX, PV, SEUIL, TIR } from '../../../shared/riposte.js';
import { ANNONCE, FIN, MORTS, RIPOSTE } from '../../../shared/riposte-textes.js';
import { detail } from '../render/detail.js';
import { avatarsEnabled } from './avatars.js';
import { sousTitre } from './fort/textes.js';
import { creerHomme, creerTerrain, SON_POING } from './riposteHommes.js';
import { createBagarre } from './riposteBagarre.js';
import { createMoyens } from './riposteMoyens.js';
import '../ui/riposte.css';

const _o = new THREE.Vector3(), _d = new THREE.Vector3(), fwd = new THREE.Vector3(), _b = new THREE.Vector3(), au = (L) => L[Math.floor(Math.random() * L.length)];
const NOM = { gone: ['Un gone', 'A local'], costaud: ['Le costaud', 'The big guy'], police: ['Police municipale', 'Local police'], gendarme: ['Gendarmerie', 'Gendarmerie'], helico: ['L’hélicoptère', 'The helicopter'], char: ['Un char Leclerc', 'A Leclerc tank'] };
const KEPI = '<svg viewBox="0 0 24 20"><path d="M5 9.5 L6.2 3.2 Q12 0.8 17.8 3.2 L19 9.5 Q12 7.6 5 9.5 Z M3 13.6 Q12 7.8 21 13.6 Q19.6 16.6 12 16.4 Q4.4 16.6 3 13.6 Z"/></svg>';

export function createRiposte(ctx, { controls, weapon, net, ui }) {
  if (ctx.ville || new URLSearchParams(location.search).has('noriposte')) return null;
  const niveauDetail = detail.level, bas = !avatarsEnabled(), CORPS = bas ? 5 : niveauDetail === 'eleve' ? 9 : 7;
  let envoi = (m) => net.send(m); const R = creerRecherche(), B = creerBourse(), S = creerSurplace(), T = creerTerrain(ctx), hommes = [], vus = { x: 0, y: 0, z: 0 };
  let age = 0, tueur = 'gone', annonce = 0, tir = 0, tSpawn = 0, tVue = 0, parle = 0, vu = false, costaud = 0, chercheAbri = 0, derniereMort = 0, actif = false, appels = {}, titre = null;

  // --- où on a le droit ---------------------------------------------------------------------------
  const course = () => Boolean(ctx.choulansEnCours || ctx.courseVtt || Object.values(ctx.courses ?? {}).some((c) => c.enCours?.()));
  const interdit = () => Boolean(ctx.inHiFi || ctx.dansCoco || state.tournage || state.photoMode || tenue().sobre || ctx.repriseMission || ctx.wingsuit?.vole || course());
  const cachette = () => Boolean(state.sanctuary || ctx.sousVoute || ctx.inPocket?.(controls.position.x, controls.position.z)); // une église, une traboule : on t'y perd
  const vit = [0, 0], avant = [0, 0];
  const joueur = () => { const v = ctx.drivenCar?.(); return { vitesse: v ? Math.hypot(v.vx ?? 0, v.vz ?? 0) : controls.speed(), accroupi: !!controls.crouched, auVolant: !!v, vx: vit[0], vz: vit[1] }; };

  // --- HUD ----------------------------------------------------------------------------------------
  const hud = document.createElement('div'); hud.id = 'riposte-hud'; hud.dataset.noi18n = ''; hud.innerHTML = KEPI.repeat(NIVEAUX) + '<i></i>'; document.body.append(hud); const kepis = [...hud.querySelectorAll('svg')], barre = hud.querySelector('i'); let affiche = '';
  function peindre() { const c = `${R.niveau}|${R.cherche}|${Math.round(R.oubli * 40)}`; if (c === affiche) return; affiche = c; hud.classList.toggle('on', R.niveau > 0); hud.classList.toggle('cherche', R.cherche); kepis.forEach((k, i) => k.classList.toggle('plein', i < R.niveau)); barre.style.transform = `scaleX(${R.cherche ? 1 - R.oubli : 0})`; }

  // --- parole : écrite ; les agents ont les voix de la police de quartier ----------------------------
  function dire(moment, H, force = false) {
    if (!force && (age - parle < 5 || Math.random() < 0.35)) return; const p = controls.position; if (H && H.h.group.position.distanceTo(p) > 45) return; parle = age;
    const q = ctx.policeQuartier; if (H?.role === 'police' && q && !q.scene && ['sommation', 'riposte', 'fuite'].includes(moment)) { q.dire(moment, { a: H }); return; }
    const L = RIPOSTE[moment === 'sommation' ? (H?.role === 'gendarme' ? 'gendarme' : 'police') : moment]; if (!L) return; const l = au(L)[EN ? 1 : 0]; sousTitre(NOM[H?.role ?? 'gone'][EN ? 1 : 0], l, 1900 + l.length * 55, H?.role === 'gendarme' || H?.role === 'police' ? '#9fc0ff' : '#ffd08a'); H?.h.talk?.(true); setTimeout(() => H?.h.talk?.(false), 1800);
  }

  // --- coups reçus --------------------------------------------------------------------------------
  function touche(dmg, qui, direct = false, de = null) { // direct : hors bourse (bagarre, obus), envoyé tout de suite
    tueur = qui; const p = controls.position; if (de) ui.contact?.(de.x - p.x, de.z - p.z, controls.yaw); if (direct) { envoi({ t: 'ouch', dmg, by: NOM[qui][EN ? 1 : 0] }); ui.damageFlash(dmg > 12); return; }
    if (B.prendre(dmg, age, R.niveau)) { ui.damageFlash(); navigator.vibrate?.(22); }
  }
  const tracer = (a, b) => weapon.fx.spawnTracer(a, b), ligne = (x, y, z, X, Y, Z) => { _o.set(x, y, z); _d.set(X - x, Y - y, Z - z); const L = _d.length(); if (L < 1.2) return true; return (ctx.worldHit?.(_o, _d.divideScalar(L), L) ?? Infinity) >= L - 0.7; };
  const hautJoueur = () => (controls.crouched ? 0.95 : 1.45), voit = (x, y, z, p) => ligne(x, y, z, p.x, p.y + hautJoueur(), p.z);

  // --- coups donnés -------------------------------------------------------------------------------
  const force = (hit) => (hit?.dmg ? hit.dmg : hit?.obus ? 160 : hit?.jetpack ? 9 : hit?.aircraft ? 32 : weapon.damageAt?.(hit?.distance ?? 8) ?? 20);
  function recu(quoi, hit, fini = false) { // hélicoptère, char
    if (fini) { R.delit(quoi); audio.kill?.(false); ui.hitmarker(false, true); if (quoi === 'char' && R.niveau >= 5) setTimeout(verifierVictoire, 1200); return 0; } if (hit) { audio.hitmarker?.(); ui.hitmarker(); } return force(hit);
  }
  function blesser(H, hit) {
    if (!H.vivant) return; const g = H.h.group.position, tete = hit?.point && hit.point.y > g.y + (H.h.group.userData.crouch ? 1.05 : 1.45) * H.h.group.scale.y, d = force(hit) * (tete ? 2 : 1); H.pv -= d; H.eclat = 1; R.delit('touche'); H.alerte = 6; if (!hit?.souffle) { audio.hitmarker?.(tete); ui.hitmarker(tete); }
    const p = controls.position; if (H.pv <= 0) { abattre(H, g.x - p.x, g.z - p.z, tete); return; }
    if (H.role === 'gone' && H.pv < PV.gone * 0.45 && !H.lache && Math.random() < 0.5) { H.lache = true; H.etat = 'part'; H.presse = true; H.vise = false; H.armer(null); R.delit('gone'); dire('lache', H, true); } else if (H.etat === 'tire' && Math.random() < 0.5) { H.etat = 'abri'; H.att = 0.6; }
  }
  function abattre(H, dx, dz, tete = false) { if (bagarre.en?.H === H) bagarre.finir(); if (!H.lache) R.delit(H.role); H.tomber(dx, dz); audio.kill?.(tete); ui.hitmarker(tete, true); }
  function souffle(p, r, dmg, mien = true) { for (const H of hommes) { if (!H.vivant || !H.h.group.visible) continue; const g = H.h.group.position, d = Math.hypot(g.x - p.x, g.y + 0.8 - p.y, g.z - p.z); if (d > r) continue; const k = dmg * (1 - 0.7 * d / r); if (mien) blesser(H, { dmg: k, souffle: true }); else if ((H.pv -= k) <= 0) H.tomber(g.x - p.x, g.z - p.z); } }

  const bagarre = createBagarre(ctx, T, { controls, weapon, state, audio, dire, coup: touche, onDegage: (H, ux, uz) => { R.delit('costaud'); H.tomber(-ux, -uz); ui.hitmarker(false, true); }, onFin: (H) => { S.zero(); costaud = age + 26; if (H.vivant) H.etat = 'part'; } });
  const M = createMoyens(ctx, T, { bas, joueur, coup: touche, onTouche: recu, tracer, souffle });
  // mes roquettes et mes obus soufflent aussi les adversaires (jamais ceux que les chars m'envoient)
  { const f = ctx.onRocketExplosion; ctx.onRocketExplosion = (p) => { f?.(p); if (!R.niveau || M.vientDe?.(p)) return; souffle(p, 6.5, 190); M.souffler(p, 6, 170); }; }

  // --- fumée légère (moyens hors service) : UN nuage de 40 bouffées rondes -----------------------------
  { const N = 40, g = new THREE.BufferGeometry(), P = new Float32Array(N * 3).fill(-99), A = new Float32Array(N).fill(-99); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(A, 1)); const U = { uT: { value: 0 }, uPx: { value: 500 } };
    const o = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: 'attribute float aN; uniform float uT, uPx; varying float vK; void main() { float t = uT - aN; vK = t / 4.0; vec4 v = modelViewMatrix * vec4(position + vec3(t * 0.7, t * 1.7, 0.0), 1.0); gl_Position = vK < 1.0 && t >= 0.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = clamp(uPx * (0.9 + t * 0.9) / max(1.0, -v.z), 1.0, 220.0); }', fragmentShader: 'varying float vK; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.16, 0.16, 0.17), 0.42 * (1.0 - smoothstep(0.2, 1.0, r)) * (1.0 - vK)); }' }));
    o.frustumCulled = false; o.visible = false; o.name = 'riposte-fumee'; Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true }); ctx.scene.add(o); let n = 0, fin = -9; ctx.fumeeLegere = (x, y, z) => { P[n * 3] = x + (Math.random() - 0.5) * 0.7; P[n * 3 + 1] = y; P[n * 3 + 2] = z + (Math.random() - 0.5) * 0.7; A[n] = age; n = (n + 1) % N; fin = age + 4; g.attributes.position.needsUpdate = g.attributes.aN.needsUpdate = true; }; ctx.riposteFumee = () => { o.visible = age < fin; U.uT.value = age; U.uPx.value = (ctx.renderer?.domElement?.height ?? innerHeight) * 0.6; }; }

  // --- arrivées ------------------------------------------------------------------------------------
  const vivants = (r) => hommes.filter((H) => H.vivant && H.etat !== 'part' && (!r || H.role === r)).length, prendre = (role) => { let H = hommes.find((h) => h.role === role && h.etat === 'libre' && !h.h.group.visible); if (!H) { if (hommes.length > 13) { const i = hommes.findIndex((h) => h.etat === 'libre'); if (i < 0) return null; hommes[i].retirer(); hommes.splice(i, 1); } H = creerHomme(ctx, T, role, { onTouche: blesser }); hommes.push(H); } Object.assign(H, { pv: PV[role], abri: null, lache: false, presse: false, alerte: 0, att: 0, vu: false, tV: 0, tVu: 0, bloque: 0, pietine: 0, tPas: 0, px: 1e9, geste: false, essais: 0, coin: null, tFouille: 0, charge: false }); return H; };
  const dansLeRegard = (x, z, p, m = 0.35) => { ctx.camera.getWorldDirection(fwd); const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, n = Math.hypot(fwd.x, fwd.z) || 1; return (dx * fwd.x + dz * fwd.z) / (d * n) > m; };
  /** un bout de trottoir hors de vue, d'où l'on peut rejoindre le joueur */
  function coin(p, r0, r1, dos = false) {
    const L = ctx.passersby?.trottoirs(p.x, p.z, r0 * 0.5, r1 * 1.3) ?? []; for (let i = 0; i < 26; i++) { let x, z; if (L.length && i < 18) { const s = au(L), k = Math.random(); x = s.a[0] + (s.b[0] - s.a[0]) * k; z = s.a[1] + (s.b[1] - s.a[1]) * k; } else { const a = controls.yaw + (Math.random() - 0.5) * (dos ? 1.6 : 6.28), r = r0 + Math.random() * (r1 - r0); x = p.x + Math.sin(a) * r; z = p.z + Math.cos(a) * r; }
      const d = Math.hypot(x - p.x, z - p.z), y = T.sol(x, z, p.y); if (d < r0 || d > r1 || Math.abs(y - p.y) > 6 || T.mur(x, z, y)) continue; const vuDuJoueur = dansLeRegard(x, z, p, dos ? -0.15 : 0.35); if (dos && vuDuJoueur) continue; if (vuDuJoueur && ligne(p.x, p.y + 1.6, p.z, x, y + 1.4, z)) continue; if (T.loin(x, z, p.x, p.z) > r1 * 2.4) continue; return [x, z, y]; }
    return null;
  }
  function venirGone(p) { // de préférence un passant qui était déjà là, et qui n'était pas si tranquille
    const L = ctx.passersby?.people ?? []; let q = null, bd = 42; for (const o of L) { if (!o.seg || !o.h.group.visible || o.buddy || o.lead || (o.scene && !o.fled) || o.hold) continue; const g = o.h.group.position, d = Math.hypot(g.x - p.x, g.z - p.z); if (d > 9 && d < bd && Math.abs(g.y - p.y) < 5) { bd = d; q = o; } }
    const c = q ? null : coin(p, 22, 46); if (!q && !c) return false; const H = prendre('gone'); if (!H) return false; if (q) { const g = q.h.group; if (q.model) H.visage(q.model); H.placer(g.position.x, g.position.z, g.position.y, g.rotation.y); H.h.group.scale.copy(g.scale); q.flee = 0; ctx.passersby.recycler(q); H.att = 0.9; } else H.placer(c[0], c[1], c[2], Math.atan2(c[0] - p.x, c[1] - p.z));
    H.armer(armeDe('gone', R.niveau)); H.etat = 'degaine'; H.att = q ? 1.1 : 0.2; dire('degaine', H, vivants('gone') === 1); return true;
  }
  function descendre(V, role, n) { const p = controls.position, P = M.portieres(V).sort((a, b) => Math.hypot(b[0] - p.x, b[1] - p.z) - Math.hypot(a[0] - p.x, a[1] - p.z)); let k = 0; for (const [x, z] of P) { if (k >= n) break; if (T.mur(x, z, V.o.y, 0.3)) continue; file.push({ role, x, z, y: V.o.y, dit: !k, t: age + k * 0.28 }); k++; } audio.trainDoors?.(0.35); }
  // (un à la fois : quatre corps d'un coup se sentaient)
  const file = []; function sortir(p) { const f = file[0]; if (!f || f.t > age) return; file.shift(); if (!actif) return; const H = prendre(f.role); if (!H) return; H.placer(f.x, f.z, f.y, Math.atan2(f.x - p.x, f.z - p.z)); H.armer(armeDe(f.role, R.niveau)); H.etat = 'degaine'; H.att = 0.4; if (f.dit) dire('sommation', H, true); }
  /** le niveau a changé : ceux qui sont en trop rentrent */
  function ajuster() { const Q = effectifs(R.niveau, CORPS); for (const r of ['gone', 'police', 'gendarme']) { let n = vivants(r) - Q[r]; for (const H of hommes) if (n > 0 && H.role === r && H.vivant && H.etat !== 'part') { H.etat = 'part'; H.presse = true; H.fuit = 0; n--; } } }
  function aPied(role) { const p = controls.position, c = coin(p, 26, 60); if (!c) return false; const H = prendre(role); if (!H) return false; H.placer(c[0], c[1], c[2], 0); H.armer(armeDe(role, R.niveau)); H.etat = 'degaine'; H.att = 0.1; return true; }
  function renforts(p, loinDuSol) {
    const Q = effectifs(R.niveau, CORPS); if (Q.helico) { if (!M.helico && (appels.helico ?? 0) < age) { M.appelerHelico(p); appels.helico = age + 70; } } if (Q.char && !loinDuSol && M.chars.filter((C) => !C.mort).length < Q.char && (appels.char ?? 0) < age && (appels.chars ?? 0) < 3) { appels.char = age + 9; if (M.appelerChar(p)) appels.chars = (appels.chars ?? 0) + 1; }
    if (loinDuSol || bagarre.en) return; if (Q.gone > vivants('gone') && venirGone(p)) { tSpawn = 2.4; return; }
    for (const role of ['police', 'gendarme']) { const n = Q[role] - vivants(role); if (n <= 0 || (appels[role] ?? 0) > age) continue; appels[role] = age + 7; if (n >= 2 && M.voitures.filter((v) => !v.arrivee || age - v.t < 5).length < 2 && M.voitures.length < 3) { const V = M.voiture(role, p); if (V) { V.descend = (v) => { if (actif) descendre(v, role, Math.min(4, Math.max(2, effectifs(R.niveau, CORPS)[role] - vivants(role)))); }; appels[role] = age + 24; return; } } if (aPied(role)) return; }
  }

  // --- se battre -----------------------------------------------------------------------------------
  const CERCLES = [2.4, 4.5, 7, 10, 14];
  function abri(H, p) { // un seul cherche à la fois (riposte.js chercheAbri)
    const g = H.h.group.position, P = [], y0 = g.y; for (const r of CERCLES) for (let i = 0; i < 9; i++) { const a = i * 0.698 + r, x = g.x + Math.sin(a) * r, z = g.z + Math.cos(a) * r; if (Math.hypot(x - p.x, z - p.z) > 45 || T.mur(x, z, y0, 0.4)) continue; P.push([x, z]); }
    const yp = p.y + hautJoueur(), sol = (q) => T.sol(q[0], q[1], y0), prisA = hommes.filter((h) => h !== H && h.vivant && h.abri).map((h) => [h.abri.x, h.abri.z]);
    return choisirAbri(P, [g.x, g.z], [p.x, p.z], { pris: prisA, cache: (q) => Math.abs(sol(q) - y0) < 1.4 && !ligne(q[0], sol(q) + 0.8, q[1], p.x, yp, p.z), depuis: (q) => { const y = sol(q) + 1.5; if (ligne(q[0], y, q[1], p.x, yp, p.z)) return q; const dx = p.x - q[0], dz = p.z - q[1], l = Math.hypot(dx, dz) || 1; for (const s of [1.15, -1.15]) { const o = [q[0] - dz / l * s, q[1] + dx / l * s]; if (!T.mur(o[0], o[1], y0, 0.36) && ligne(o[0], y, o[1], p.x, yp, p.z)) return o; } return null; } });
  }
  function feu(H, p, dt) {
    const W = TIR[H.arme]; if (!W) return; H.cad = (H.cad ?? 0) - dt; if (H.cad > 0 || !H.vise) return; H.cad = W.cadence * (0.85 + Math.random() * 0.4); H.balles--; H.feu(); if (!H.bouche(_b)) return; const g = H.h.group.position, d = Math.hypot(g.x - p.x, g.z - p.z), ok = H.vu && Math.random() < chance(H.arme, d, joueur()), e = ok ? 0.12 : 0.5 + d * 0.03;
    tracer(_b.toArray(), [p.x + (Math.random() - 0.5) * 2 * e, p.y + 1.05 + (Math.random() - 0.3) * e, p.z + (Math.random() - 0.5) * 2 * e]); audio.shotOf?.(H.arme === 'poing' ? SON_POING : H.arme, Math.max(0.05, (1 - d / 130) ** 1.6 * 0.72)); if (ok) touche(W.dmg, H.role, false, g);
  }
  function agir(H, dt, p) {
    const g = H.h.group, q = g.position, d = Math.hypot(q.x - p.x, q.z - p.z), J = joueur(); H.att -= dt; g.userData.crouch = false;
    if ((H.tVu -= dt) <= 0) { H.tVu = 0.22 + Math.random() * 0.12; H.vu = d < 75 && voit(q.x, q.y + 1.5, q.z, p); }
    if (J.auVolant && J.vitesse > 5 && d < 2.4) { abattre(H, q.x - p.x, q.z - p.z); return; } // (percuté : hors de combat)
    if (H.etat === 'degaine') { H.tourner(p.x, p.z, dt); H.vise = H.att < 0.35; if (H.att <= 0) H.etat = 'choix'; return; }
    if (d > 120) { H.cacher(); return; }
    const W = TIR[H.arme] ?? TIR.poing;
    if (H.etat === 'choix') { H.vise = false; if (H.vu) H.coin = null; if (!H.vu && R.cache > 2.5) { fouiller(H, dt); return; } if (d > 28 || (!H.vu && d > 13)) { H.aller(p.x, p.z, 4.6, dt); if (H.bloque > 3) H.cacher(); return; } if (chercheAbri <= 0) { chercheAbri = 0.12; H.att = 0; H.abri = abri(H, p); H.essais++; if (H.abri) { H.etat = 'court'; H.t = 0; if (H.role === 'gone' && Math.random() < 0.5) dire('couvert', H); } else if (H.vu) { H.etat = 'tire'; H.balles = W.rafale[0] + Math.floor(Math.random() * (W.rafale[1] - W.rafale[0] + 1)); H.att = 0.5; } } if (H.etat === 'choix') { if (H.vu) H.tourner(p.x, p.z, dt); else H.aller(p.x, p.z, 3, dt); } return; }
    if (H.etat === 'court') { const r = H.aller(H.abri.x, H.abri.z, 5.1, dt); if (r < 0.35) { H.etat = 'abri'; H.att = 0.7 + Math.random() * 1.1; } else if (H.t > 7 || H.bloque > 1.2) { H.abri = null; H.etat = 'choix'; } return; }
    if (H.etat === 'abri') { // accroupi derrière ce qui le cache
      H.vise = false; g.userData.crouch = true; H.tourner(p.x, p.z, dt); if (!H.abri) { if (H.att <= 0) H.etat = 'choix'; return; } if (H.aller(H.abri.x, H.abri.z, 2.2, dt) > 0.5) g.userData.crouch = false;
      if (H.att <= 0) { const bon = H.abri.tenu > 3 ? Math.random() < 0.5 : true; if (!bon || d < 5 || d > 46) { H.abri = null; H.etat = 'choix'; return; } H.abri.tenu = (H.abri.tenu ?? 0) + 1; H.etat = 'sort'; H.att = 0.55; H.t = 0; } return;
    }
    if (H.etat === 'sort') { const A = H.abri; if (!A) { H.etat = 'choix'; return; } const r = A.bas ? 0 : Math.hypot(q.x - A.tx, q.z - A.tz); if (r > 0.25) H.aller(A.tx, A.tz, 2.8, dt); H.tourner(p.x, p.z, dt, 14); H.vise = H.att < 0.35; if (H.att <= 0 && (r < 0.4 || H.t > 1.4)) { if (!H.vu) { H.perdu = (H.perdu ?? 0) + 1; if (H.perdu > 1) { H.perdu = 0; H.abri = null; H.etat = 'choix'; return; } } else H.perdu = 0; H.etat = 'tire'; H.balles = W.rafale[0] + Math.floor(Math.random() * (W.rafale[1] - W.rafale[0] + 1)); H.att = 0.12; } return; }
    if (H.etat === 'tire') { H.vise = true; H.tourner(p.x, p.z, dt, 14); if (H.att > 0) return; if (H.balles > 0 && H.vu) feu(H, p, dt); else { H.etat = H.abri ? 'abri' : 'choix'; H.att = 0.9 + Math.random() * 1.5; H.vise = false; } return; }
    H.etat = 'choix';
  }
  /** perdu de vue : ils vont là où ils t'ont vu en dernier, puis regardent autour, chacun de son côté */
  function fouiller(H, dt) {
    const q = H.h.group.position; if (!H.coin || (H.tFouille -= dt) <= 0) { const a = Math.random() * 6.28, r = H.coin ? 5 + Math.random() * 16 : Math.random() * 3, x = vus.x + Math.sin(a) * r, z = vus.z + Math.cos(a) * r; H.tFouille = 5 + Math.random() * 4; if (!T.mur(x, z, q.y, 0.4)) H.coin = [x, z]; else if (!H.coin) H.coin = [vus.x, vus.z]; else H.tFouille = 0.3; }
    const r = H.aller(H.coin[0], H.coin[1], R.cache > 6 ? 2.6 : 4.6, dt); H.vise = r < 1 && H.arme === 'poing'; if (r < 1.2) { H.regard = (H.regard ?? 0) + dt; const a = H.h.group.rotation.y + Math.sin(H.regard * 1.3) * 0.5 * dt * 3; H.h.group.rotation.y = a; }
  }
  // le costaud : il arrive par derrière ; vu de face et de près, il charge
  function costaudAgit(H, dt, p) {
    const g = H.h.group, q = g.position, d = Math.hypot(q.x - p.x, q.z - p.z); if (bagarre.en) return; const J = joueur(); if (J.auVolant || controls.flying || controls.porte || d > 60 || (R.cherche && !H.charge)) { H.etat = 'part'; return; } const repere = dansLeRegard(q.x, q.z, p, 0.55) && d < 16; if (repere && !H.charge) H.charge = true;
    H.aller(p.x, p.z, H.charge ? 5.9 : d > 12 ? 4.4 : 2.7, dt); if (H.bloque > 4) { H.etat = 'part'; return; } if (d < 1.25 && Math.abs(q.y - p.y) < 1.2 && controls.onGround !== false && !ctx.isDriving?.() && !ctx.hideSelfBody && !state.overlayOpen) bagarre.commencer(H);
  }
  function partir(H, dt, p) { const g = H.h.group, q = g.position, d = Math.hypot(q.x - p.x, q.z - p.z) || 1; H.vise = false; g.userData.crouch = false; if (H.arme && H.role === 'gone') H.armer(null); H.aller(q.x + (q.x - p.x) / d * 6, q.z + (q.z - p.z) / d * 6, H.presse ? 5.2 : 2.2, dt); H.fuit = (H.fuit ?? 0) + dt; if (d > 75 || (!dansLeRegard(q.x, q.z, p) && d > 16) || H.fuit > 45) { H.fuit = 0; H.cacher(); } }

  // --- fin -----------------------------------------------------------------------------------------
  function calmer(quoi = null) { if (!R.niveau && !actif) return; R.finir(); B.vider(); actif = false; appels = {}; for (const H of hommes) if (H.vivant) { H.etat = 'part'; H.presse = false; H.fuit = 0; } if (bagarre.en) bagarre.finir(); if (quoi) ui.toast(FIN[quoi][EN ? 1 : 0], 6500); peindre(); }
  function verifierVictoire() { if (R.niveau < 5 || M.chars.some((C) => !C.mort) || (appels.chars ?? 0) < Math.min(2, effectifs(5, CORPS).char)) return; calmer('gagne'); ui.spawnConfetti?.(30); audio.trophy?.(); }

  /** quelqu'un a été touché (passersby.js : 'passant', policeQuartier.js : 'agent') */
  function delit(quoi) { if (interdit() || cachette() || state.killcam) return; const n0 = R.niveau; R.delit(quoi); if (!n0) { S.zero(); costaud = age + 12; } }

  function update(dt) {
    dt = Math.min(dt, 0.1); age += dt; chercheAbri -= dt; const p = controls.position; T.image(p, R.niveau > 0); if (dt > 0) { vit[0] += ((p.x - avant[0]) / dt - vit[0]) * 0.3; vit[1] += ((p.z - avant[1]) / dt - vit[1]) * 0.3; avant[0] = p.x; avant[1] = p.z; if (Math.hypot(...vit) > 60) vit[0] = vit[1] = 0; }
    if (R.niveau && interdit()) calmer(); const M0 = R.niveau; if (!R.niveau && !R.chaleur && !hommes.some((H) => H.h.group.visible) && !M.voitures.length && !M.helico && !M.chars.length) { ctx.riposteFumee(); return; }
    // vu ? (au moins un adversaire à terre, ou l'hélicoptère au-dessus)
    vu = hommes.some((H) => H.vivant && H.vu && H.etat !== 'part') || M.chars.some((C) => C.vu && !C.mort); if (!vu && M.helico && !M.helico.part) { if ((tVue -= dt) <= 0) { tVue = 0.3; const h = M.helico.P; M.helico.vu = h.distanceTo(p) < 130 && !ctx.sousVoute && voit(h.x, h.y + 0.5, h.z, p); } vu = M.helico.vu; } if (vu || !R.niveau) { vus.x = p.x; vus.y = p.y; vus.z = p.z; }
    const cache = cachette(); if (cache) vu = false; if (bagarre.en) vu = true; const e = R.tic(dt, { vu, dist: Math.hypot(p.x - vus.x, p.z - vus.z) });
    if (e === 'monte' || e === 'baisse') ajuster(); if (e === 'monte') { actif = true; tSpawn = M0 ? 1.2 : 0.4; ui.toast(ANNONCE[R.niveau][EN ? 1 : 0], 5200); if (R.niveau >= 3) navigator.vibrate?.([40, 40, 40]); if (R.niveau === 1) audio.scream?.(0.25, Math.floor(Math.random() * 5)); } else if (e === 'fini') { const a = hommes.find((H) => H.role === 'police' && H.vivant && H.h.group.position.distanceTo(p) < 50); calmer('seme'); if (a) dire('fuite', a, true); }
    const enVol = cache || Boolean(controls.flying || controls.vehicle?.plane || p.y > T.sol(p.x, p.z, p.y) + 9); sortir(p); if (actif && (!R.cherche || R.depuis < 12) && (tSpawn -= dt) <= 0) { tSpawn = 1.6; renforts(p, enVol); } // (perdu de vue : personne n'arrive plus)
    // planté là ? quelqu'un arrive par derrière
    if (actif && !R.cherche && R.niveau <= 3 && !enVol && !ctx.isDriving?.() && S.tic(dt, p.x, p.z) && age > costaud && !hommes.some((H) => H.role === 'costaud' && H.vivant)) { const c = coin(p, 9, 24, true); costaud = age + (c ? 30 : 2); if (c) { const H = prendre('costaud'); if (H) { H.auHasard(); H.placer(c[0], c[1], c[2], Math.atan2(c[0] - p.x, c[1] - p.z)); H.armer(null); H.etat = 'suit'; } } }
    for (const H of hommes) { if (!H.h.group.visible) continue; if (H.vivant && !bagarre.en?.H || (H.vivant && bagarre.en.H !== H)) { if (H.etat === 'part') partir(H, dt, p); else if (H.role === 'costaud') costaudAgit(H, dt, p); else if (bagarre.en || cache) { H.vise = false; H.tourner(p.x, p.z, dt, 4); } else agir(H, dt, p); } H.tic(dt); }
    bagarre.tic(dt); M.tic(dt, p, { actif, vu, vus, niveau: R.niveau, voit }); const d = B.sortir(age); if (d) envoi({ t: 'ouch', dmg: d, by: NOM[tueur][EN ? 1 : 0] }); ctx.riposteFumee(); peindre();
  }

  /** le joueur est mort (main.js) : le titre de l'écran de mort, si c'est notre œuvre ; tout le monde rentre. `par` : le nom reçu du serveur */
  function mort(par) { if (!R.niveau && !bagarre.en) return null; const nous = Object.values(NOM).some((n) => n.includes(par)), m = au(MORTS[tueur] ?? MORTS.gone); titre = EN ? [m[2], m[3]] : [m[0], m[1]]; derniereMort = age; for (const H of hommes) if (H.vivant) H.vu = false; const q = tueur; calmer(); return nous && { titre: titre[0], sous: titre[1], qui: q }; }

  return (ctx.riposte = { delit, update, mort, calmer, hommes, moyens: M, bagarre, recherche: R, T, get actif() { return actif; },
    set envoi(f) { envoi = f; }, // (bancs : compter les coups sans mourir)
    /** bancs : passer d'un coup au niveau n */
    niveau(n) { R.chaleur = SEUIL[n] + 0.5; R.niveau = n - 1; R.depuis = 99; R.cache = 0; actif = n > 0; }, venirGone: () => venirGone(controls.position), costaud: () => { costaud = 0; S.t = 99; },
    get etat() { return { niveau: R.niveau, chaleur: +R.chaleur.toFixed(2), vu, cache: +R.cache.toFixed(1), hommes: hommes.filter((H) => H.h.group.visible).map((H) => `${H.role}:${H.etat}:${H.arme}:${Math.round(H.pv)}:${Math.round(H.h.group.position.distanceTo(controls.position))}m${H.vu ? ':vu' : ''}`), voitures: M.voitures.map((v) => `${v.genre}:${v.arrivee ? 'là' : 'roule'}:${Math.round(Math.hypot(v.o.x - controls.position.x, v.o.z - controls.position.z))}m`), helico: M.helico && `${Math.round(M.helico.P.distanceTo(controls.position))}m pv${Math.round(M.helico.pv)}`, chars: M.chars.map((C) => `${Math.round(Math.hypot(C.o.x - controls.position.x, C.o.z - controls.position.z))}m pv${Math.round(C.pv)}${C.lock ? ':verrou' : ''}`), bagarre: bagarre.en && +bagarre.en.t.toFixed(1) }; } });
}
