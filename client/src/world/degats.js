// DÉGÂTS DES AVIONS ET DES HÉLICOPTÈRES (30/12/2026, demande de Polo). Règles : shared/coque.js ; juge : server/src/coques.js.
//  - `CibleAir` : le volume de tir d'un appareil entier (des boîtes, sans maillage), rangé dans `ctx.shootables` : canons,
//    armes à pied, tireurs des hélicoptères le touchent tous sans rien changer chez eux ;
//  - fumée, puis feu, sur l'appareil de n'importe qui (étage `et` des états), l'épave qui tombe (`epave`), les débris ;
//  - pour le pilote : jauge COQUE, alarme, commandes molles (`v.mal`, lu par controls.js), éjection quand tout est perdu.
// Se sert des nuages de fumée et des lueurs de missiles.js. En exercice aérien, la coque est LOCALE et on ne perd rien.
import * as THREE from 'three';
import { COQUES, PEINE, creerCoque, creerEpave, distanceCoque, etage, frapper, marge, part, pasEpave, rayonCoque } from '../../../shared/coque.js';
import { EN } from '../i18n.js';
import { state } from '../state.js';

const T = (fr, en) => (EN ? en : fr), alea = Math.random, _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), m1 = new THREE.Vector3(), m2 = new THREE.Vector3();
const MAL = [0, 0.3, 1, 1];

export class CibleAir extends THREE.Object3D {
  constructor(vjet, onHit) { super(); this.vjet = vjet; this.inactif = false; Object.assign(this.userData, { onHit, distance: (p) => this.ecart(p) }); }
  poser(o) { this.position.copy(o.position); this.quaternion.copy(o.quaternion); this.updateMatrix(); this.matrixWorld.copy(this.matrix); }
  /** distance le long du rayon, Infinity : raté */
  rayon(o, d, portee, plus = 0) {
    if (this.inactif) return Infinity; const D = o.distanceTo(this.position); if (D > portee + 14) return Infinity;
    _q.copy(this.quaternion).invert(); _o.copy(o).sub(this.position).applyQuaternion(_q); _d.copy(d).applyQuaternion(_q); const r = rayonCoque(this.vjet, _o.toArray(), _d.toArray(), marge(D) + plus); return r <= portee ? r : Infinity;
  }
  ecart(p) { return this.inactif ? Infinity : distanceCoque(this.vjet, _p.copy(p).sub(this.position).applyQuaternion(_q.copy(this.quaternion).invert()).toArray()); }
  raycast(rc, out) { const r = this.rayon(rc.ray.origin, rc.ray.direction, rc.far); if (r < Infinity && r >= rc.near) out.push({ distance: r, point: rc.ray.at(r, new THREE.Vector3()), object: this, coque: true }); }
}

export function createDegats(ctx, { scene, camera, controls, net, audio, ui, remotes, getMyId, isTouch = false }) {
  const M = ctx.missiles; if (!M) return null;
  const cibles = new Map(), epaves = new Map(), colonnes = [], sol = (x, z) => ctx.terrainHeight?.(x, z) ?? 0, loinDe = (p) => _p.fromArray(p).distanceTo(camera.position);
  let moi = null, exo = null, repos = 0, alarme = 0, grele = 0, vu = '';
  const jauge = document.createElement('div'); jauge.id = 'coque'; jauge.dataset.noi18n = ''; jauge.innerHTML = '<b></b><i><u></u></i><span></span>'; document.body.append(jauge);

  // ---------- fumée et feu d'un appareil : `s` garde le reliquat d'une image à l'autre
  function bruler(s, vjet, e, o, dt) {
    const D = o.position.distanceTo(camera.position); if (D > 6000) { s.p = null; return; }
    const pos = COQUES[vjet]?.moteur ?? COQUES[0].moteur, m = _p.fromArray(pos[(s.n = ((s.n ?? 0) + 1) % 1000) % pos.length]).applyQuaternion(o.quaternion).add(o.position), avant = (s.p ??= m.clone()), pas = Math.min(60, avant.distanceTo(m));
    s.f = (s.f ?? 0) + Math.max(pas / (e >= 2 ? 3 : 4), dt * (e >= 2 ? 28 : 14)); const n = Math.min(20, Math.floor(s.f)); s.f = Math.min(1, s.f - n);
    // HÉLICOPTÈRE : le rotor plaque la fumée vers le bas, puis elle file derrière ; plus il avance, plus elle part droit derrière
    const rotor = vjet >= 2, vite = dt > 0 ? pas / dt : 0; if (rotor) { m1.set(0, -15 / (1 + vite / 50), 3).applyQuaternion(o.quaternion); m2.set(0, 0, 5).applyQuaternion(o.quaternion); m2.y = 0.4; }
    for (let k = 0; k < n; k++) { const u = (k + alea()) / Math.max(1, n); M.fumer(avant.x + (m.x - avant.x) * u + (alea() - 0.5) * 0.5, avant.y + (m.y - avant.y) * u + 0.2, avant.z + (m.z - avant.z) * u + (alea() - 0.5) * 0.5, e >= 2 ? 1.3 : 0.8, e >= 2 ? 2.8 : 2, e >= 2 ? 0.04 : 0.55, rotor && [m1.x + (alea() - 0.5) * 3, m1.y, m1.z + (alea() - 0.5) * 3], rotor && [m2.x, m2.y, m2.z], e >= 2 ? 0.75 : 0.5); }
    if (e >= 2) flammes(o, pos, vjet);
    s.p.copy(m);
  }

  /** langues de feu ACCROCHÉES à l'appareil (à 200 m/s, un nuage posé dans le monde a déjà des mètres de retard) */
  let matF = null; const feux = new Set();
  function flammes(o, pos, vjet) {
    let g = o.userData.flammes; if (!g) {
      if (!matF) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff2c4'); d.addColorStop(0.25, '#ffb347'); d.addColorStop(0.6, 'rgba(255,90,20,.45)'); d.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; matF = new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); }
      g = o.userData.flammes = new THREE.Group(); g.name = 'flammes'; for (let k = 0; k < 7; k++) { const f = new THREE.Sprite(matF); f.raycast = () => {}; f.userData.noShadow = true; g.add(f); } Object.assign(g.userData, { noCull: true, noShadow: true, noTile: true }); o.add(g);
    }
    g.visible = true; g.userData.vu = image; feux.add(g); const t = performance.now() / 1000;
    g.children.forEach((f, k) => { const u = (t * 2.6 + k / 7) % 1, P = pos[k % pos.length]; f.position.set(P[0] + 0.25 * Math.sin(k * 9.1 + t * 11), P[1] + 0.25 + (vjet >= 2 ? -0.9 * u * u : 0.5 * u), P[2] + (vjet >= 2 ? 2.6 : 3.4) * u); f.scale.setScalar((1.9 - 1.3 * u) * (0.8 + 0.35 * Math.sin(t * 23 + k * 4))); f.updateMatrix(); }); g.updateMatrixWorld(true);
  }
  let image = 0; const eteindre = () => { for (const g of feux) if (g.userData.vu < image - 1) { g.visible = false; feux.delete(g); } image++; };

  // ---------- l'épave des autres
  const tourner = (o, w, dt) => o.quaternion.multiply(_q2.setFromEuler(_e.set(w[0] * dt, w[1] * dt, w[2] * dt))).normalize();
  function finirEpave(id, bruit = true) { const x = epaves.get(id); if (!x) return; epaves.delete(id); scene.remove(x.o); const p = [x.E.p[0], Math.max(x.E.p[1], sol(x.E.p[0], x.E.p[2])) + 1, x.E.p[2]]; if (bruit) M.boum(p, loinDe(p), 1.5); colonnes.push({ p, t: 0, f: 0 }); }
  net.on('epave', (m) => {
    const o = remotes.detacher(m.id); if (!o) return; finirEpave(m.id); o.visible = true; Object.assign(o.userData, { garderLoin: true, noCull: true });
    epaves.set(m.id, { o, E: creerEpave(m.g, o.position.toArray(), m.v, m.f), s: {} }); if (m.f) { const p = o.position.toArray(); M.boum(p, loinDe(p), 0.7); }
  });
  net.on('explosion', (m) => { const x = epaves.get(m.by); if (x && Math.hypot(x.E.p[0] - m.p[0], x.E.p[2] - m.p[2]) < 260) finirEpave(m.by, false); }); // (son champignon arrive par ce message)

  // ---------- mon appareil
  const volant = () => { const v = controls.vehicle; return v?.plane && !v.remoteControl ? v : null; };
  const vjetDe = (v) => (v.jet ? 1 : v.police ? 3 : v.helico ? 2 : 0);
  function encaisse(e, avant, by) {
    if (grele <= 0) { grele = 0.09; audio.crash?.({ k: 1.2, frole: true }); } ui.damageFlash?.(); navigator.vibrate?.(35); ctx.kick?.(0.006, (alea() - 0.5) * 0.01);
    const from = by != null ? (by === 'exo' ? M.exo?.A && _p.fromArray(M.exo.A.p) : remotes.getPos(by)) : null; if (from) ui.contact?.(from.x - controls.position.x, from.z - controls.position.z, camera.rotation.y);
    if (e > avant && e === 1) ui.toast(T('💨 Touché : ton appareil fume.', '💨 Hit: your aircraft is smoking.'), 2600);
    if (e > avant && e === 2) { alarme = 0; ui.toast(T('🔥 EN FEU ! Pose-toi vite, ou saute.', '🔥 ON FIRE! Land fast, or bail out.'), 4500); }
  }
  function perdu() { // l'appareil est fichu : on en sort
    const v = volant(); if (!v || !ctx.ejectPlane) return; ctx.appareilAbattu = true;
    const p = controls.position, air = p.y > sol(p.x, p.z) + 5; M.boum([p.x, p.y + 1.5, p.z], camera.position.distanceTo(p), 0.8); audio.crash?.({ k: 4 }); navigator.vibrate?.([80, 40, 140]);
    if (air) { ctx.ejectPlane(true); controls.openParachute(); ui.toast(T('💥 Appareil perdu ! Tu sautes, voile déployée.', '💥 Aircraft lost! You bail out, canopy open.'), 4500); } else { ctx.ejectPlane(true); ui.toast(T('💥 Ton appareil a explosé au sol.', '💥 Your aircraft blew up on the ground.'), 4000); }
    ctx.appareilAbattu = false;
  }
  net.on('coque', (m) => {
    if (m.id !== getMyId()) { if (m.by === getMyId()) { const c = cibles.get(m.id); if (c && m.e !== c.vu) { if (m.e > (c.vu ?? 0) && m.e < 3) ui.toast(m.e === 2 ? T(`🔥 ${c.nom} est en feu !`, `🔥 ${c.nom} is on fire!`) : T(`💨 ${c.nom} fume : ${m.k} %`, `💨 ${c.nom} is smoking: ${m.k}%`), 1800); c.vu = m.e; } } return; }
    if (!moi) return; const avant = moi.e, k0 = moi.k; moi.k = m.k / 100; moi.e = m.e; if (moi.k < k0 && m.by) encaisse(m.e, avant, m.by); else if (m.e === 0 && avant) ui.toast(T('🔧 Appareil réparé.', '🔧 Aircraft repaired.'), 2000);
    if (m.e === 3) perdu();
  });

  // ---------- exercice aérien : une coque à moi et une à lui, rien ne se perd
  /** l'adversaire me touche ; true : en vrai, j'étais abattu */
  function exercice(arme) {
    const v = volant(); if (!v || !moi) return false; exo ??= creerCoque(vjetDe(v)); repos = 6; const avant = exo.e, fini = frapper(exo, PEINE[arme]) === 3; if (fini) { exo.n = exo.max * 0.3; exo.e = 2; }
    moi.k = part(exo); moi.e = exo.e; encaisse(exo.e, fini ? 9 : avant, 'exo'); return fini;
  }

  // ---------- chaque image
  const vus = new Set(), sMoi = {};
  function maj(dt) {
    grele -= dt; eteindre(); const S = ctx.shootables, v = volant(); vus.clear();
    for (const a of remotes.appareils()) {
      let c = cibles.get(a.id); vus.add(a.id); if (!c || c.vjet !== a.vjet) { if (c) retirer(c); c = new CibleAir(a.vjet, (hit) => remotes.toucherAppareil(a.id, hit)); c.s = {}; cibles.set(a.id, c); S.push(c); }
      c.nom = a.nom; c.inactif = !!ctx.equipage?.ensemble(a.id); c.poser(a.o); if (a.et) bruler(c.s, a.vjet, a.et, a.o, dt); else c.vu = 0;
    }
    for (const [id, c] of cibles) if (!vus.has(id)) { retirer(c); cibles.delete(id); }
    for (const [id, x] of epaves) {
      pasEpave(x.E, dt); x.o.position.fromArray(x.E.p); tourner(x.o, x.E.w, dt); x.o.updateMatrix(); x.o.updateMatrixWorld(true); if (x.E.feu) bruler(x.s, x.E.vjet, 2, x.o, dt);
      x.o.userData.animer?.(dt, { occupe: false, rotor: 0.7, alt: 200, vitesse: 60, gaz: 0, tangage: 0, d: x.o.position.distanceTo(camera.position) }); if (x.E.p[1] < sol(x.E.p[0], x.E.p[2]) + 0.5 || x.E.t > 60) finirEpave(id);
    }
    for (let i = colonnes.length - 1; i >= 0; i--) { const c = colonnes[i]; c.t += dt; if (c.t > 20) { colonnes.splice(i, 1); continue; } if (loinDe(c.p) < 5000 && (c.f += dt) > 0.12) { c.f = 0; M.fumer(c.p[0] + alea() * 2 - 1, c.p[1] + alea() * 2, c.p[2] + alea() * 2 - 1, 2.2, 4.5, 0.08); if (c.t < 12) M.lueurs.push({ p: [c.p[0], c.p[1] + 0.6, c.p[2]], r: 3 * (0.7 + 0.5 * alea()), i: 0.8 }); } }
    // le mien
    if (!v) { if (moi) { moi = exo = null; sMoi.p = null; } }
    else {
      if (moi?.v !== v) { moi = { v, k: 1, e: 0 }; exo = null; sMoi.p = null; }
      if (exo) { if (!M.exo) { exo = null; moi.k = 1; moi.e = 0; } else if ((repos -= dt) < 0) { exo.n = Math.min(exo.max, exo.n + exo.max * 0.12 * dt); exo.e = etage(part(exo)); moi.k = part(exo); moi.e = exo.e; if (exo.n >= exo.max) exo = null; } }
      v.mal = MAL[moi.e]; if (moi.e) { bruler(sMoi, vjetDe(v), moi.e, v.groupe ?? _corps, dt); }
      if (moi.e === 2 && (alarme -= dt) <= 0) { alarme = 1.15; audio.alarmeFeu?.(); }
    }
    const montre = !!moi && moi.k < 0.995, cle = montre ? `${Math.ceil(moi.k * 100)}|${moi.e}|${v.auSol ? 1 : 0}` : ''; if (cle === vu) return; vu = cle; jauge.className = montre ? `e${moi.e}` : ''; if (!montre) return;
    const [b, i, s] = jauge.children; b.textContent = `${T('COQUE', 'HULL')} ${Math.ceil(moi.k * 100)} %`; i.firstChild.style.width = `${Math.ceil(moi.k * 100)}%`; s.textContent = v.auSol ? T('réparation…', 'repairing…') : moi.e === 2 ? T('EN FEU · pose-toi ou saute', 'ON FIRE · land or bail out') : '';
  }
  const _corps = new THREE.Object3D(); _corps.position.set(0, -1e4, 0);
  function retirer(c) { const i = ctx.shootables.indexOf(c); if (i >= 0) ctx.shootables.splice(i, 1); }
  ctx.updatables.push(maj);
  return (ctx.degats = {
    exercice, bruler, CibleAir, get moi() { return moi; }, cibles, epaves,
    /** le premier appareil touché par une roquette sur ce bout de trajet : { d, c } ou null */
    rayon(o, d, L) { let m = null; const voir = (c) => { const r = c.rayon(o, d, L, 0.6); if (r < (m?.d ?? Infinity)) m = { d: r, c }; }; for (const c of cibles.values()) voir(c); if (M.cibleExo) voir(M.cibleExo); return m; },
    /** AIDE À LA VISÉE du canon, au doigt et à la manette seulement : la direction `d` se rabat sur l'appareil le plus proche de l'axe, à moins de `cone` rad.
     *  Rend la distance de l'appareil visé (à la souris aussi : le tir converge dessus), 0 : personne */
    aimant(o, d, portee, cone) {
      if (!isTouch && !state.gamepadActive) return this.rayon(o, d, portee)?.d ?? 0; let best = cone, m = null, L = 0;
      for (const c of [...cibles.values(), M.cibleExo]) { if (!c || c.inactif) continue; _p.set(0, 1.7, 0).applyQuaternion(c.quaternion).add(c.position).sub(o); const D = _p.length(); if (D > portee || D < 12) continue; const a = _p.divideScalar(D).angleTo(d); if (a < best) { best = a; m = _p.toArray(); L = D; } }
      if (m) d.fromArray(m); return L;
    },
    /** l'épave que je viens de quitter : chute locale (aviation.js), et prévenir les autres */
    quitter(groupe, vjet, v) { const feu = !!ctx.appareilAbattu || (moi?.e ?? 0) >= 2, r = (x) => Math.round(x * 1000) / 1000, E = creerEpave(vjet, groupe.position.toArray(), v.toArray(), feu); net.send({ t: 'epave', g: vjet, v: E.v.map(r), f: feu ? 1 : 0 }); return { E, s: {} }; },
    chute(D, groupe, dt) { pasEpave(D.E, dt); groupe.position.fromArray(D.E.p); tourner(groupe, D.E.w, dt); if (D.E.feu) bruler(D.s, D.E.vjet, 2, groupe, dt); },
    colonne(p) { colonnes.push({ p: [...p], t: 0, f: 0 }); },
  });
}
