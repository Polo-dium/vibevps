// LES CRISTAUX DE CHAMONIX, CÔTÉ JOUEUR (24/12/2026, demande de Polo : « il faut pas
// négliger l'aspect grind : être fier d'avoir fait un truc, pouvoir le montrer »).
//  - ouvrir un four : trois coups de burin. Un anneau se resserre sur le burin, on frappe
//    quand il le touche. Un coup à côté casse un cristal, jamais tous.
//  - le carnet (menu ☰, touche N, ou chez Séraphine) : bijoux, trouvailles, vitrine du
//    massif, pistes du jour.
//  - porter : bracelet, montre, pendentif, cape, couronne (world/bijoux.js), vus de tous.
// Règles : shared/cristaux.js. Le serveur garde tout (server/src/cristaux.js) ; sans
// réseau on peut ouvrir un four pour le plaisir, rien n'est gardé.
import './cristaux.css';
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EN, tr } from '../i18n.js';
import { clearFraction } from '../player/chase.js';
import { FACE, FENTE } from '../world/cristalModele.js';
import { COUPS, MINERAUX, PIECES, enMots, finDuJour, foursDuJour, jourDe, lieuDe, manque, peut, pistesDuJour, site } from '../../../shared/cristaux.js';

const CLE = 'lyon_reperes';
const cm = (mm) => (mm / 10).toLocaleString(EN ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 });
const nomMin = (k) => (EN ? MINERAUX[k].en : MINERAUX[k].nom), nomPiece = (i) => (EN ? PIECES[i].en : PIECES[i].nom);
const el = (c, h = '') => { const d = document.createElement('div'); d.className = c; d.innerHTML = h; return d; };
const propre = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createCristaux(ctx, { apiFetch, setXp, camera, confetti, fanfare }) {
  const M = ctx.cristaux, B = ctx.cristalliere; // (null à Lyon : on y porte ses bijoux, c'est tout)
  const vide = () => ({ jour: jourDe(Date.now()), faits: [], stock: [0, 0, 0, 0], total: [0, 0, 0, 0], fours: 0, pieces: [], bj: 0, carnet: [], records: [], vitrine: [], st: 0 });
  let etat = vide(), charge = false, S = null; // S : le four en cours d'ouverture
  const notify = (m, ms) => ctx.notify?.(m, ms);
  function recu(r) {
    if (!r?.stock) return r;
    etat = { ...vide(), ...r }; charge = true;
    if (M && r.jour === M.jour) M.vider(r.faits.filter((i) => i !== S?.f.four)); // (celui qu'on est en train d'ouvrir se vide en partant)
    if (B) { B.etat = etat; B.peindre(etat); }
    ctx.porterBijoux?.(etat.bj); ctx.porterPierres?.(etat.st);
    if (r.xp != null) setXp?.(r.xp);
    return r;
  }
  const lire = () => apiFetch('/cristaux').then(recu).catch(() => null);
  const envoyer = (route, corps) => apiFetch(`/cristaux/${route}`, { method: 'POST', body: JSON.stringify(corps) }).then(recu);
  setTimeout(lire, M ? 2500 : 5000);
  const api = { lire, get etat() { return etat; }, ouvrir, seRegarder,
    /** le coutelier (world/sertissage.js) : le serveur débite et répond, ou l'erreur est lancée */
    sertir: (lame, mineral) => envoyer('sertir', { lame, mineral }) };
  ctx.carnetCristaux = api;
  if (!M) return api;

  // --- repérer : à la jumelle, ou en tombant dessus -----------------------------------------
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify({ jour: M.jour, l: [...M.reperes] })); } catch { /* rien */ } };
  const relire = () => { try { const r = JSON.parse(localStorage.getItem(CLE) ?? 'null'); if (r?.jour === M.jour) for (const i of r.l) M.reperer(i, true); } catch { /* rien */ } };
  M.surRepere = (f) => {
    garder();
    audio.eclat();
    const p = ctx.playerPos?.(), d = p ? Math.hypot(p.x - f.x, p.z - f.z) : 0;
    notify(d < 60 ? tr('💎 Un four à cristaux ! La fente est là, devant toi.') : tr(`💎 Un éclat, ${lieuDe(f.four)} ! C’est un four : il est sur ta carte.`), 6500);
  };
  M.surJour = () => { relire(); lire(); };
  relire();
  if (B) B.ouvrir = (onglet) => ouvrir(onglet, true);

  // ===========================================================================================
  // OUVRIR UN FOUR
  // ===========================================================================================
  const outils = (() => { // la massette et le burin
    const acier = new THREE.MeshLambertMaterial({ color: 0x59616a }), bois = new THREE.MeshLambertMaterial({ color: 0xa87444 }), use = new THREE.MeshLambertMaterial({ color: 0xaab2ba });
    for (const m of [acier, bois, use]) m.defines = { NO_SNOW: '' };
    const burin = new THREE.Group(), massette = new THREE.Group();
    const mettre = (g, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.noShadow = true; m.frustumCulled = false; g.add(m); };
    mettre(burin, new THREE.CylinderGeometry(0.0115, 0.0115, 0.2, 8).rotateX(Math.PI / 2).translate(0, 0, 0.15), acier); // pointe à z = 0, tête à z = 0,26
    mettre(burin, new THREE.CylinderGeometry(0.0115, 0.002, 0.06, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.03), use); mettre(burin, new THREE.CylinderGeometry(0.0145, 0.0125, 0.02, 8).rotateX(Math.PI / 2).translate(0, 0, 0.255), use);
    mettre(massette, new THREE.BoxGeometry(0.052, 0.052, 0.1), acier); mettre(massette, new THREE.BoxGeometry(0.046, 0.046, 0.012).translate(0, 0, -0.053), use);
    mettre(massette, new THREE.CylinderGeometry(0.0125, 0.015, 0.27, 9).translate(0, -0.13, 0), bois); // manche vers −y, face de frappe vers −z
    burin.visible = massette.visible = false; burin.name = 'burin'; massette.name = 'massette';
    ctx.scene.add(burin, massette);
    return { burin, massette };
  })();
  const eclats = (() => { // les éclats de granite qui sautent
    const n = 26, im = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.014), new THREE.MeshLambertMaterial({ color: 0x9c958b }), n), P = Array.from({ length: n }, () => ({ v: new THREE.Vector3(), p: new THREE.Vector3(), t: 9 })), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = new THREE.Vector3();
    im.frustumCulled = false; im.visible = false; im.userData.noCull = im.userData.noTile = im.userData.noShadow = true; im.material.defines = { NO_SNOW: '' }; im.name = 'eclats-granite'; ctx.scene.add(im);
    let i = 0;
    return {
      jaillir(p, dir, nb) { for (let j = 0; j < nb; j++) { const c = P[i++ % n]; c.p.copy(p); c.v.set(dir.x + (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 1.5, dir.z + (Math.random() - 0.5) * 1.6).multiplyScalar(0.8 + Math.random()); c.t = 0; c.r = Math.random() * 9; } im.visible = true; },
      maj(dt) { if (!im.visible) return; let vit = false; P.forEach((c, j) => { c.t += dt; c.v.y -= 9 * dt; c.p.addScaledVector(c.v, dt); const s = c.t < 0.9 ? 1 - c.t * 0.5 : 0; if (s) vit = true; m.compose(c.p, q.setFromEuler(e.set(c.t * 9 + c.r, c.r, c.t * 5)), k.setScalar(s)); im.setMatrixAt(j, m); }); im.instanceMatrix.needsUpdate = true; im.visible = vit; },
    };
  })();
  // où l'on frappe, sur la veine de quartz au-dessus de la fente (repère du four)
  const POINTS = [[-0.42, 1.36], [0.38, 1.37], [-0.02, 1.42]], PERIODE = [1.45, 1.3, 1.15], TOL = 0.17;
  const BUR = new THREE.Vector3(0.34, 0.3, 0.9).normalize(); // de la pointe vers la tête du burin
  const versMonde = (f, x, y, z) => { const [a, b] = M.monde(f, x, z); return new THREE.Vector3(a, f.y + y, b); };
  const dirMonde = (f, d) => new THREE.Vector3(Math.cos(f.cap) * d.x + Math.sin(f.cap) * d.z, d.y, -Math.sin(f.cap) * d.x + Math.cos(f.cap) * d.z);

  function ouvrirFour(f) {
    if (S || state.overlayOpen || ctx.isDriving?.() || M.vides.has(f.four)) return;
    ctx.glisse?.retirer?.(); ctx.rangerArme?.(); document.exitPointerLock?.();
    if (ctx.voyage?.jumellesOn) ctx.voyage.jumelles(false);
    const [x, z] = M.monde(f, 0, 1.72), y = f.y;
    ctx.rideFollow(() => ({ x, y, z, eye: 1.52 }));
    ctx.setLook?.(f.cap, -0.24);
    state.overlayOpen = true; document.body.classList.add('cristal');
    const ui = el('crx-jeu', '<div class="crx-dit"></div><div class="crx-anneau"><i></i><b></b></div><div class="crx-coups"></div><button type="button" class="crx-frappe"><b></b><kbd>E</kbd></button><button type="button" class="crx-laisser"></button>');
    ui.querySelector('.crx-frappe b').textContent = tr('⛏️ FRAPPER'); ui.querySelector('.crx-laisser').textContent = tr('Laisser');
    ui.querySelector('.crx-coups').innerHTML = Array.from({ length: COUPS }, () => '<i></i>').join('');
    document.body.append(ui);
    const C = new AbortController();
    S = { f, ui, C, n: 0, justes: 0, t: 0, frappe: null, phase: 'coups', ts: performance.now(), ay: y };
    dit(etat.fours ? tr('Trois coups. Frappe quand l’anneau touche le burin.') : tr('La roche est fendue, là. Trois coups de burin : frappe quand l’anneau touche le burin. Un coup à côté, et un cristal casse.'));
    ui.querySelector('.crx-laisser').addEventListener('click', (e) => { e.stopPropagation(); fermer(); }, { signal: C.signal });
    ui.addEventListener('pointerdown', (e) => { if (e.target.closest('.crx-laisser, .crx-carte')) return; e.preventDefault(); e.stopPropagation(); agir(e.timeStamp); }, { signal: C.signal });
    for (const t of ['touchstart', 'touchmove', 'mousedown', 'wheel']) ui.addEventListener(t, (e) => e.stopPropagation(), { passive: true, signal: C.signal });
    addEventListener('keydown', (e) => {
      if (['Space', 'KeyE', 'Enter', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) agir(e.timeStamp); } else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fermer(); }
    }, { capture: true, signal: C.signal });
    outils.burin.visible = outils.massette.visible = true;
    S.image = requestAnimationFrame(image);
  }
  const dit = (t) => { const d = S.ui.querySelector('.crx-dit'); d.textContent = t; d.classList.remove('on'); void d.offsetWidth; d.classList.add('on'); };
  function agir(ts = performance.now()) {
    if (!S) return;
    if (S.phase === 'montre') { if (S.pret) fermer(); return; }
    if (S.phase !== 'coups' || S.frappe != null) return;
    const e = anneau(S.t + Math.max(-0.05, Math.min(0.05, (ts - S.ts) / 1000)));
    S.frappe = 0; S.juste = Math.abs(e - 1) < TOL; S.coup = false;
  }
  /** rayon de l'anneau (1 = il touche le burin) à l'instant t de ce coup */
  const anneau = (t) => { const p = (t / PERIODE[S.n]) % 1; return 2.75 - 2.35 * p; };
  const _v = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _m = new THREE.Matrix4(), HAUT = new THREE.Vector3(0, 1, 0);
  function image() {
    if (!S) return;
    const now = performance.now(), dt = Math.min(0.1, (now - S.ts) / 1000), f = S.f;
    S.ts = now; S.t += dt; eclats.maj(dt);
    if (S.phase === 'coups') coups(f, dt); else if (S.phase === 'ouvre') { if (S.t > 1.35) sortir(); } else montrer(dt);
    if (S) S.image = requestAnimationFrame(image);
  }
  function coups(f, dt) {
    const [px, py] = POINTS[S.n], tip = versMonde(f, px, py, FACE + 0.03), d = dirMonde(f, BUR), tete = tip.clone().addScaledVector(d, 0.265);
    // le burin, tenu de la main gauche
    outils.burin.position.copy(tip); outils.burin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
    // la massette : levée, puis abattue (0,11 s), puis relevée
    let k = 0.12 * Math.sin(S.t * 3);
    if (S.frappe != null) {
      S.frappe += dt;
      const t = S.frappe;
      k = t < 0.11 ? (t / 0.11) ** 2 : Math.max(0, 1 - (t - 0.11) / 0.28);
      if (t >= 0.11 && !S.coup) { S.coup = true; toucher(tip, d); }
      if (t > 0.62) { S.n++; S.frappe = null; S.t = 0; if (S.n >= COUPS) return craquer(); }
    }
    const droite = dirMonde(f, _v.set(1, 0, 0)), but = tete.clone().addScaledVector(d, 0.062), leve = but.clone().addScaledVector(droite, 0.13).addScaledVector(HAUT, 0.17).addScaledVector(dirMonde(f, _v.set(0, 0, 1)), 0.1);
    const manche = dirMonde(f, _v.set(0.74, -0.42, 0.52)).normalize(); // de la tête vers la main
    const Z = d.clone().addScaledVector(manche, -d.dot(manche)).normalize(), Y = manche.clone().negate(), X = Y.clone().cross(Z);
    _q1.setFromRotationMatrix(_m.makeBasis(X, Y, Z)); _q0.setFromAxisAngle(X, 0.75).multiply(_q1);
    outils.massette.position.lerpVectors(leve, but, k); outils.massette.quaternion.slerpQuaternions(_q0, _q1, k);
    const main = outils.massette.position.clone().addScaledVector(new THREE.Vector3(0, -1, 0).applyQuaternion(outils.massette.quaternion), 0.2);
    ctx.armsHold = { l: tip.clone().addScaledVector(d, 0.15).toArray(), r: main.toArray(), axe: d.toArray(), axeR: manche.toArray() };
    // l'anneau, posé sur la tête du burin
    const r = S.frappe == null ? anneau(S.t) : null, A = S.ui.querySelector('.crx-anneau');
    _v.copy(tete).project(camera);
    A.style.transform = `translate(${((_v.x + 1) / 2) * innerWidth}px, ${((1 - _v.y) / 2) * innerHeight}px)`;
    if (r != null) { A.firstChild.style.transform = `translate(-50%, -50%) scale(${Math.max(0.35, r).toFixed(3)})`; A.firstChild.style.opacity = r > 2.6 ? 0 : r < 0.6 ? 0.25 : 1; A.classList.toggle('la', Math.abs(r - 1) < TOL); }
  }
  function toucher(tip, d) {
    const i = S.ui.querySelectorAll('.crx-coups i')[S.n];
    audio.burin(S.n, S.juste); navigator.vibrate?.(S.juste ? 25 : [12, 40, 12]);
    eclats.jaillir(tip, d, S.juste ? 9 : 5);
    if (S.juste) S.justes++;
    i.className = S.juste ? 'juste' : 'rate'; i.textContent = S.juste ? '✓' : '✗';
    S.ui.querySelector('.crx-anneau').classList.remove('la');
    dit(S.juste ? tr(['Net !', 'Ça sonne creux…', 'En plein dans la veine !'][S.n]) : tr('À côté… un cristal a sauté.'));
  }
  function craquer() { // la roche lâche : on demande au serveur ce qu'il y a dedans
    S.phase = 'ouvre'; S.t = 0;
    audio.fourOuvre(); navigator.vibrate?.(60);
    outils.massette.visible = false; ctx.armsHold = null; outils.burin.visible = false;
    S.ui.classList.add('ouvert'); dit(tr('Ça s’ouvre…'));
    const s = S;
    eclats.jaillir(versMonde(S.f, 0, FENTE + 0.25, FACE + 0.1), dirMonde(S.f, _v.set(0, 0, 1)), 22);
    ctx.setLook?.(S.f.cap, -0.4);
    envoyer('recolter', { four: S.f.four, coups: S.justes }).then((r) => { s.trouve = r.trouve; s.xp = r.xpGain; }, (e) => { s.erreur = /^(Ce|Tu|Doucement)/.test(e?.message ?? '') ? e.message : 'reseau'; });
  }
  function sortir() {
    const s = S;
    if (!s.trouve && !s.erreur && s.t < 9) return; // (le serveur réfléchit)
    if (s.erreur && s.erreur !== 'reseau') { fermer(); notify(`⛏️ ${s.erreur}`, 6000); lire(); return; }
    s.phase = 'montre'; s.t = 0; s.pret = false;
    audio.cristal();
    const q = s.trouve ?? { mineral: s.f.mineral, n: 1, mm: 60, lieu: lieuDe(s.f.four), horsLigne: true };
    // la belle pièce quitte la fente et vient dans la main
    s.belle = s.f.belle; if (s.belle) s.belle.visible = true; s.parent = s.belle?.parent; s.pose = s.belle && [s.belle.position.clone(), s.belle.quaternion.clone(), s.belle.scale.clone()];
    if (s.belle) { s.de = s.belle.getWorldPosition(new THREE.Vector3()); ctx.scene.attach(s.belle); s.q0 = s.belle.quaternion.clone(); s.k0 = s.belle.scale.x; s.taille = 0.15 + Math.min(0.12, q.mm * 0.0005); /* (un peu flattée : c'est le moment) */ }
    const bravo = [q.premier && tr('Ton premier four !'), q.record ? tr('Record du massif') : q.mien && !q.premier && tr('Ta plus belle')].filter(Boolean);
    const carte = el('crx-carte', `<b></b><span class="n"></span><span class="l"></span><div class="bravo"></div><button type="button"></button>`);
    carte.children[0].textContent = `${nomMin(q.mineral)} · ${cm(q.mm)} cm`;
    carte.children[1].textContent = q.horsLigne ? tr('Pas de réseau : rien n’est gardé cette fois.') : `+${enMots(MINERAUX.map((_, k) => (k === q.mineral ? q.n : 0)))}  ·  +${s.xp} XP`;
    carte.children[2].textContent = q.lieu;
    carte.children[3].innerHTML = bravo.map((b) => `<i>★ ${propre(b)}</i>`).join('');
    carte.children[4].textContent = tr('Dans la poche');
    carte.children[4].addEventListener('click', (e) => { e.stopPropagation(); if (s.pret) fermer(); });
    s.ui.append(carte); s.q = q;
    setTimeout(() => { carte.classList.add('on'); s.pret = true; if (q.record || q.premier) { fanfare?.(); confetti?.(q.record ? 40 : 18); } }, 750);
    s.ui.querySelector('.crx-dit').classList.remove('on');
  }
  function montrer(dt) {
    const s = S, b = s.belle;
    if (!b) return;
    const k = Math.min(1, s.t / 0.9), e = k * k * (3 - 2 * k);
    // devant l'œil, un peu à gauche : la carte est à droite sur un écran large, dessous sinon
    const large = innerWidth > innerHeight, cible = camera.localToWorld(new THREE.Vector3(large ? -0.12 : 0, large ? -0.09 : 0.02, -0.52));
    b.position.lerpVectors(s.de, cible, e); b.position.y += Math.sin(e * Math.PI) * 0.12;
    b.scale.setScalar(s.k0 + (s.taille - s.k0) * e);
    _q0.setFromAxisAngle(HAUT, s.t * 0.7 + s.f.cap); b.quaternion.slerpQuaternions(s.q0, _q0, e); b.updateMatrix(); b.updateMatrixWorld(true); // (matrices figées : freeze.js)
    if (k > 0.4) ctx.armsHold = { l: [b.position.x, b.position.y - 0.035, b.position.z], r: null, axe: [0, 1, 0] };
  }
  function fermer(sec = false) {
    if (!S) return;
    const s = S; S = null;
    cancelAnimationFrame(s.image); s.C.abort(); s.ui.remove();
    outils.burin.visible = outils.massette.visible = false; ctx.armsHold = null;
    if (s.belle) { s.parent.add(s.belle); s.belle.position.copy(s.pose[0]); s.belle.quaternion.copy(s.pose[1]); s.belle.scale.copy(s.pose[2]); }
    if (s.trouve || s.erreur === 'reseau') M.vider([s.f.four]);
    state.overlayOpen = false; document.body.classList.remove('cristal');
    ctx.rideFollow(null);
    if (!sec) { const [x, z] = M.monde(s.f, 0, 1.6); ctx.rideTick?.(x, s.f.y + 0.03, z); }
    if (s.trouve?.premier) setTimeout(() => notify(tr('💎 Tes premiers cristaux ! Séraphine, rue du Docteur-Paccard, en fait des bijoux.'), 9000), 900);
    else if (s.trouve) { const p = PIECES.findIndex((q, i) => !etat.pieces.some((r) => r.piece === i) && peut(etat.stock, i)); if (p >= 0) setTimeout(() => notify(tr(`${PIECES[p].emoji} Tu as de quoi faire : ${nomPiece(p)}. Passe chez Séraphine.`), 7000), 900); }
  }
  M.ouvrir = ouvrirFour;
  ctx.abortRides?.push(() => fermer(true));
  ctx.updatables.push((dt) => { if (!S) eclats.maj(dt); });

  // ===========================================================================================
  // SE REGARDER : la caméra fait le tour, on voit ce que les autres voient
  // ===========================================================================================
  function seRegarder() {
    if (S || state.overlayOpen || ctx.isDriving?.() || state.peche) return false;
    ctx.glisse?.retirer?.(); ctx.emotes?.arreter?.();
    if (ctx.selfPose || ctx.motoneige?.enSelle) { notify(tr('🪞 Pose d’abord les deux pieds par terre.')); return false; }
    const p = ctx.playerPos(), o = B?.dansSalle(p) ? B.centre : [p.x, p.z], c = { x: o[0], y: B?.dansSalle(p) ? B.sol : p.y, z: o[1] };
    ctx.rangerArme?.(); ctx.selfBodyLoad?.();
    const yaw = B?.dansSalle(p) ? B.cap + Math.PI : ctx.lookYaw?.() ?? camera.rotation.y, t0 = performance.now(), DUREE = 9.5;
    const R = B?.dansSalle(p) ? 1.75 : 2.5, oeil = { x: c.x, y: c.y + 1.25, z: c.z };
    let fini = false, dist = R;
    const C = new AbortController();
    state.overlayOpen = true; ctx.miroir = true; document.body.classList.add('cristal');
    ctx.selfPose = { full: true, x: c.x, y: c.y, z: c.z, yaw };
    const fin = () => {
      if (fini) return; fini = true;
      C.abort(); ctx.rideFollow(null); ctx.selfPose = null; ctx.miroir = false; state.overlayOpen = false; document.body.classList.remove('cristal');
      ctx.rideTick?.(c.x, c.y + 0.02, c.z); ctx.setLook?.(yaw, 0);
    };
    ctx.rideFollow(() => {
      const t = (performance.now() - t0) / 1000;
      if (t > DUREE) { setTimeout(fin); }
      const k = Math.min(1, t / DUREE), a = yaw + Math.PI + 0.45 - Math.PI * 2 * (k * k * (3 - 2 * k)), dx = Math.sin(a) * R, dz = Math.cos(a) * R, dy = 0.25;
      const libre = Math.max(0.55, clearFraction(ctx, oeil, dx, dy, dz)) * R;
      dist += (libre - dist) * 0.15;
      ctx.setLook?.(a, -Math.atan2(dy, R) + 0.02);
      return { x: c.x + Math.sin(a) * dist, y: c.y, z: c.z + Math.cos(a) * dist, eye: 1.25 + dy };
    });
    const g = { capture: true, signal: C.signal };
    setTimeout(() => { if (!fini) for (const e of ['pointerdown', 'keydown']) addEventListener(e, (q) => { q.preventDefault(); q.stopImmediatePropagation(); fin(); }, g); }, 500);
    return true;
  }
  ctx.abortRides?.push(() => { if (ctx.miroir) { ctx.miroir = false; ctx.selfPose = null; state.overlayOpen = false; document.body.classList.remove('cristal'); } });

  // ===========================================================================================
  // LE CARNET
  // ===========================================================================================
  let P = null;
  const ONGLETS = [['bijoux', '📿', 'Bijoux'], ['carnet', '📒', 'Trouvailles'], ['vitrine', '🏆', 'Vitrine'], ['pistes', '🧭', 'Pistes']];
  function ouvrir(onglet = 'bijoux', chez = false) {
    if (S || state.overlayOpen) return;
    document.exitPointerLock?.();
    const C = new AbortController(), V = el('crx-panneau', '<header><h3></h3><button type="button" class="x">✕</button></header><div class="crx-stock"></div><nav></nav><div class="crx-page"></div>');
    P = { V, C, onglet, chez: chez || !!B?.dansSalle(ctx.playerPos()), img: null };
    V.querySelector('h3').textContent = tr(P.chez ? 'Chez Séraphine' : 'Le carnet des cristaux');
    V.querySelector('.x').onclick = fermerPanneau;
    const nav = V.querySelector('nav');
    for (const [id, e, t] of ONGLETS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.o = id; b.innerHTML = `<i>${e}</i><span></span>`; b.lastChild.textContent = tr(t); b.onclick = () => { P.onglet = id; peindre(); }; nav.append(b); }
    for (const t of ['touchstart', 'touchmove', 'mousedown', 'wheel']) V.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => {
      const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (m) { P.onglet = ONGLETS[m[1] - 1][0]; peindre(); } else if (!['Escape', 'KeyE'].includes(e.code)) return; else fermerPanneau();
      e.preventDefault(); e.stopImmediatePropagation();
    }, { capture: true, signal: C.signal });
    document.body.append(V); state.overlayOpen = true;
    peindre();
    import('../world/bijouxPhotos.js').then((m) => { if (!P) return; P.img = m.vignettes(ctx.renderer); peindre(); }).catch((e) => console.warn('[cristaux] vignettes', e));
    if (!charge) lire().then(() => P && peindre());
  }
  function fermerPanneau() { if (!P) return; P.C.abort(); P.V.remove(); P = null; state.overlayOpen = false; }
  const vignette = (l, i, secours) => (P.img ? `<img alt="" src="${P.img[l][i]}">` : `<em>${secours}</em>`);
  const guider = (p, label) => { fermerPanneau(); ctx.guide?.go({ x: p.x, z: p.z, label }); };
  const vers = () => guider(B.porte, tr('Chez Séraphine'));

  function peindre() {
    const { V, chez } = P, page = V.querySelector('.crx-page');
    V.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.o === P.onglet));
    V.querySelector('.crx-stock').innerHTML = MINERAUX.map((m, k) => `<div class="${etat.stock[k] ? '' : 'zero'}">${vignette('mineraux', k, '💎')}<b>${etat.stock[k]}</b><span>${propre(nomMin(k))}</span></div>`).join('');
    page.innerHTML = ''; page.scrollTop = 0;
    ({ bijoux, carnet, vitrine, pistes })[P.onglet](page, chez);
  }
  const bouton = (t, f, c = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = c; b.textContent = t; b.onclick = (e) => { e.stopPropagation(); f(b); }; return b; };
  function bijoux(page, chez) {
    PIECES.forEach((p, i) => {
      const a = etat.pieces.find((q) => q.piece === i), met = !!(etat.bj & (1 << i)), ok = !a && peut(etat.stock, i), m = manque(etat.stock, i);
      const d = el(`crx-piece${a ? ' faite' : ok ? ' prete' : ''}${met ? ' portee' : ''}`, `<div class="im">${vignette('pieces', i, p.emoji)}</div><div class="tx"><b></b><span></span><div class="prix"></div></div>`);
      d.querySelector('b').textContent = nomPiece(i);
      d.querySelector('span').textContent = a ? tr(met ? `Sur toi, ${p.ou} : tout le monde le voit.` : 'Dans ta poche.') : tr(`Se porte ${p.ou}`);
      if (!a) d.querySelector('.prix').innerHTML = p.prix.map((n, k) => (n ? `<i class="${m[k] ? 'manque' : 'ok'}">${vignette('mineraux', k, '💎')}${Math.min(etat.stock[k], n)}/${n}</i>` : '')).join('');
      if (a) d.append(bouton(tr(met ? 'Retirer' : 'Porter'), (b) => { b.disabled = true; envoyer('porter', { bj: etat.bj ^ (1 << i) }).then(() => { audio.eclat(); if (P) peindre(); }, () => { notify(tr('Pas de réseau, réessaie.')); b.disabled = false; }); }, met ? 'doux' : ''));
      else if (ok && chez) d.append(bouton(tr('Fabriquer'), (b) => { b.disabled = true; fabriquer(i, b); }, 'or'));
      else if (ok) d.append(bouton(tr('Chez Séraphine'), vers, 'or'));
      page.append(d);
    });
    if (etat.bj) page.append(bouton(tr('🪞 Me regarder'), () => { fermerPanneau(); seRegarder(); }, 'large'));
    if (!chez) page.append(bouton(tr('🧭 Aller chez Séraphine, qui les fabrique'), vers, 'large doux'));
  }
  function fabriquer(i, b) {
    envoyer('fabriquer', { piece: i }).then((r) => {
      fermerPanneau();
      audio.cristal(); fanfare?.(); confetti?.(i >= 3 ? 60 : 30);
      const q = B.replique('piece', i); setTimeout(() => B.dire(q, false), 350);
      const g = el('crx-gain', '<div class="im"></div><b></b><span></span><em></em><i></i>');
      import('../world/bijouxPhotos.js').then((m) => { g.firstChild.innerHTML = `<img alt="" src="${m.vignettes(ctx.renderer).pieces[i]}">`; }).catch(() => {});
      g.children[1].textContent = nomPiece(i); g.children[2].textContent = `« ${q.texte} »`; g.children[3].textContent = tr('C’est sur toi, et tout le monde le voit.'); g.children[4].textContent = `+${r.xpGain} XP`;
      document.body.append(g); setTimeout(() => g.classList.add('on'), 30);
      setTimeout(() => { g.classList.remove('on'); setTimeout(() => g.remove(), 500); seRegarder(); }, 5200);
    }, (e) => { b.disabled = false; notify(/^(Tu|Il)/.test(e?.message ?? '') ? e.message : tr('Pas de réseau, réessaie.')); });
  }
  const date = (t) => new Date(t).toLocaleDateString(EN ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
  function carnet(page) {
    const t = etat.total.reduce((a, b) => a + b, 0);
    page.append(el('crx-texte', propre(t ? tr(`${t} ${t > 1 ? 'cristaux rapportés' : 'cristal rapporté'}, ${etat.fours} ${etat.fours > 1 ? 'fours ouverts' : 'four ouvert'}.`) : tr('Rien encore. Regarde les parois à la jumelle (🔭) : un éclat, puis plus rien, puis un éclat. C’est un four.'))));
    for (const r of etat.carnet) {
      const beau = etat.records.some((q) => q.mineral === r.mineral && q.mm === r.mm);
      page.append(el(`crx-ligne${beau ? ' beau' : ''}`, `${vignette('mineraux', r.mineral, '💎')}<div><b>${beau ? '★ ' : ''}${propre(nomMin(r.mineral))} · ${cm(r.mm)} cm</b><span>${propre(r.lieu)}</span></div><small>${date(r.quand)}<br>× ${r.n}</small>`));
    }
  }
  function vitrine(page) {
    page.append(el('crx-texte', propre(tr('Les plus belles pointes rapportées du massif, tous cristalliers confondus. Elles sont chez Séraphine, avec le nom dessous.'))));
    MINERAUX.forEach((m, k) => {
      const l = etat.vitrine.filter((v) => v.mineral === k), mien = etat.records.find((r) => r.mineral === k);
      const d = el('crx-ligne vit', `${vignette('mineraux', k, '💎')}<div><b>${propre(nomMin(k))}</b>${l.length ? l.map((v, i) => `<span data-noi18n>${i + 1}. ${propre(v.name)} · ${cm(v.mm)} cm</span>`).join('') : `<span>${propre(tr('La place est libre.'))}</span>`}</div><small>${mien ? `${propre(tr('la tienne'))}<br><b>${cm(mien.mm)} cm</b>` : ''}</small>`);
      page.append(d);
    });
  }
  function pistes(page) {
    const jour = M.jour, f = foursDuJour(jour), h = finDuJour(Date.now()) / 3.6e6, reste = f.filter((q) => !M.vides.has(q.four)).length;
    page.append(el('crx-texte', propre(tr(`${reste > 1 ? `${reste} fours t’attendent` : reste ? 'Un four t’attend encore' : 'Plus un seul four'} aujourd’hui dans le massif. De nouveaux s’ouvrent dans ${h >= 1 ? `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}` : `${Math.ceil(h * 60)} min`}.`))));
    const donnees = pistesDuJour(jour), autres = [...M.reperes].filter((i) => !donnees.includes(i));
    const ligne = (i, titre) => {
      const s = site(i), q = f.find((x) => x.four === i), fait = M.vides.has(i);
      if (!s || !q) return;
      const d = el(`crx-ligne${fait ? ' fait' : ''}`, `${vignette('mineraux', q.mineral, '💎')}<div><b>${propre(titre)}</b><span>${propre(lieuDe(i))}</span><span class="acc">${propre(tr(`Pars d’en haut : ${s.depart.replace(/'/g, '’')}`))}</span></div>`);
      d.append(fait ? el('ok', '✓') : bouton(tr('Guide-moi'), () => { M.reperer(i, true); garder(); guider(s, tr('Four à cristaux')); }));
      page.append(d);
    };
    page.append(el('crx-sous', propre(tr('Les deux pistes de Séraphine'))));
    donnees.forEach((i) => ligne(i, tr(nomMin(f.find((x) => x.four === i).mineral))));
    if (autres.length) { page.append(el('crx-sous', propre(tr('Tes repérages')))); autres.forEach((i) => ligne(i, tr(nomMin(f.find((x) => x.four === i)?.mineral ?? 0)))); }
    page.append(el('crx-texte', propre(tr('Les autres, à toi de les voir : jumelles (🔭), une paroi au soleil, et de la patience. Plus on monte, plus ils sont foncés.'))));
  }
  // (bancs)
  api.partie = () => S && { phase: S.phase, n: S.n, r: S.phase === 'coups' ? anneau(S.t) : 0, justes: S.justes, pret: S.pret, trouve: S.trouve, erreur: S.erreur };
  api.agir = agir; api.fermer = fermer; api.fermerPanneau = fermerPanneau;
  return api;
}
