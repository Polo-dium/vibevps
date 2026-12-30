// LES JUMEAUX DE BELLECOUR (29/12/2026, idée de Polo : des jumeaux qui se répondent quand on leur parle, et « qui
// t'amènent vers quelque chose, vers une activité »). FAUX jumeaux : Rodolphe et Solène, la même écharpe jaune.
// On les aborde (E) : ils se disputent la sortie, on tranche, ils y vont devant nous À PIED par les rues (graphe du
// guidage), se chamaillent en route, attendent si on traîne, et disent leur mot en arrivant. On peut aussi causer
// librement (ui/talk.js, une réponse à deux voix). Tout est local. Répliques et voix : shared/jumeaux-textes.js.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN, tr } from '../i18n.js';
import { state } from '../state.js';
import { ACTIVITES, NOMS, SCENES, arrivee, pitch, scene } from '../../../shared/jumeaux-textes.js';
import { createMarche, tourner } from './marche.js';
import { fermerChoix, ouvrirChoix } from '../ui/choix.js';
import { solLibre } from '../ui/arrivee.js';
import { avatarsEnabled, buildAvatar } from './avatars.js';
import { buildHuman } from './human.js';
import { sousTitre } from './fort/textes.js';
import { visageDe } from './visages.js';

const MODELES = { R: 'male_adult_10', S: 'female_adult_08' }, JAUNE = 0xf0b42a, LOIN = 620, T = (fr, en) => (EN ? en : fr);
const fwd = new THREE.Vector3(), oeil = new THREE.Vector3();

/** la même écharpe pour les deux, accrochée au cou */
function echarpe(h, pente) {
  const cou = h.group.getObjectByName('Bip01_Neck'), tete = h.group.getObjectByName('Bip01_Head'); if (!cou || !tete) return;
  h.group.updateMatrixWorld(true); const m = new THREE.MeshLambertMaterial({ color: JAUNE }), E = new THREE.Group(), p = new THREE.Vector3();
  const tour = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.03, 9, 20).rotateX(Math.PI / 2).scale(1, 1.25, 1.08), m), pan = (x, l, r) => { const q = new THREE.Mesh(new THREE.BoxGeometry(0.062, l, 0.02).translate(0, -l / 2, 0), m); q.position.set(x, -0.01, -0.118); q.rotation.set(pente, 0, r); return q; };
  E.add(tour, pan(0.028, 0.27, 0.1), pan(-0.02, 0.2, -0.08)); cou.getWorldPosition(p); E.position.copy(p); E.position.y += 0.012; E.quaternion.copy(h.group.quaternion); E.updateMatrixWorld(true); E.traverse((o) => { o.castShadow = false; }); cou.attach(E);
}

export function createJumeaux(ctx, { controls }) {
  // --- deux corps ------------------------------------------------------------------------------
  const D = ['R', 'S'].map((qui) => ({ qui, h: null, ph: Math.random() * 9, v: 0, cote: qui === 'R' ? 1 : -1 })), [R, S] = D, de = { R, S };
  const mettre = (d, h) => { if (d.h) { h.group.position.copy(d.h.group.position); h.group.rotation.copy(d.h.group.rotation); h.group.visible = d.h.group.visible; ctx.scene.remove(d.h.group); } h.group.name = `jumeau-${d.qui}`; h.group.userData.noTile = h.group.userData.noCull = true; ctx.scene.add(h.group); d.h = h; };
  mettre(R, buildHuman({ shirt: JAUNE, pants: 0x2b3444, skin: 0xd9a67c, hair: 0x2a1d14, style: 'court', fem: false, barbe: false, veste: false })); mettre(S, buildHuman({ shirt: JAUNE, pants: 0x3a4a66, skin: 0xe0b592, hair: 0x4a2f1c, style: 'long', fem: true, jupe: false, veste: false })); for (const d of D) d.h.group.visible = false;
  let charge = false; const charger = () => { if (charge || !avatarsEnabled()) return; charge = true; for (const d of D) buildAvatar(MODELES[d.qui], { exact: true }).then((h) => { echarpe(h, d.qui === 'S' ? 0.4 : 0.24); mettre(d, h); }).catch((e) => console.warn('[jumeaux]', e?.message ?? e)); };
  const { sol, mur, aller, tracer } = createMarche(ctx, () => milieu().y);
  // --- la parole : une scène, réplique après réplique --------------------------------------------
  let en = null, no = 0; const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  const situation = (g) => { const cam = ctx.camera; cam.getWorldDirection(fwd); oeil.setFromMatrixPosition(cam.matrixWorld); const dx = g.position.x - oeil.x, dz = g.position.z - oeil.z, d = Math.hypot(dx, dz) || 1, n = Math.hypot(fwd.x, fwd.z) || 1; return [Math.min(1, 6 / d) * Math.max(0, 1 - d / 45), (0.75 * (dz * fwd.x - dx * fwd.z)) / (d * n)]; };
  function taire() { if (en) { en.son?.couper(); en.visage?.parler(null); en.d.h.talk?.(false); en = null; } }
  /** joue une suite de répliques ; rend faux si on l'a coupée */
  async function jouer(L) {
    const n = ++no; taire(); L.forEach((l) => l.voix && audio.chargerVoix(l.voix));
    for (const l of L) {
      const d = de[l.qui], moi = en = { d, son: null, visage: null }; d.h.talk?.(true); d.regard = 2.5; visageDe(d.h.group).then((v) => { if (en === moi) { moi.visage = v; v?.exprimer(l.mine); if (moi.son) v?.parler(moi.son.signal); } }).catch(() => {});
      sousTitre(NOMS[l.qui], l.texte, 2200 + l.texte.length * 62, l.qui === 'R' ? '#ffcf5e' : '#8fd8ff'); const s = l.voix ? await audio.parole(l.voix, ...situation(d.h.group)) : null; if (n !== no) { s?.couper(); return false; }
      if (s) { moi.son = s; moi.visage?.parler(s.signal); sousTitre(NOMS[l.qui], l.texte, s.duree * 1000 + 900, l.qui === 'R' ? '#ffcf5e' : '#8fd8ff'); await dormir(s.duree * 1000 + 90); } else await dormir(900 + l.texte.length * 50); if (n !== no) return false; taire();
    }
    return true;
  }
  const dernier = {}; const auHasard = (m) => { let i = Math.floor(Math.random() * SCENES[m].length); if (i === dernier[m] && SCENES[m].length > 1) i = (i + 1) % SCENES[m].length; dernier[m] = i; return scene(m, i, EN); };

  // --- chez eux, au bord de la place --------------------------------------------------------------
  let maison = null, etat = 'maison', route = null, idx = 0, but = null, pause = 0, silence = 0, perdu = 0, bloque = 0, fin = 0, connus = false, ouvert = false;
  function installer() {
    const C = ctx.pois?.find((p) => p.id === 'roi') ?? { x: 0, z: 0 }, q = solLibre(ctx, C.x + 15, C.z + 20, 3), a = q.ry + Math.PI; maison = { x: q.x, z: q.z, y: q.y, ry: q.ry + Math.PI };
    D.forEach((d, i) => { const k = i ? 0.42 : -0.42; d.h.group.position.set(q.x + Math.cos(a) * k, q.y, q.z - Math.sin(a) * k); d.h.group.rotation.y = a + (i ? 0.5 : -0.5); d.h.group.visible = true; });
    ctx.pois?.push({ id: 'jumeaux', nom: 'Les jumeaux', emoji: '👫', x: q.x, z: q.z });
  }
  const milieu = () => ({ x: (R.h.group.position.x + S.h.group.position.x) / 2, z: (R.h.group.position.z + S.h.group.position.z) / 2, y: R.h.group.position.y });
  const sorties = () => { const m = milieu(); return Object.keys(ACTIVITES).map((id) => { const p = ctx.pois?.find((q) => q.id === id); return p && { id, x: p.x, z: p.z, nom: p.nom, emoji: p.emoji, d: Math.hypot(p.x - m.x, p.z - m.z) }; }).filter((p) => p && p.d > 22 && p.d < LOIN); };

  // --- on les aborde --------------------------------------------------------------------------------
  let faites = [];
  async function aborder() {
    if (etat === 'route') { pause = 5; silence = 3; if (!en) jouer(auHasard('route')); return; } if (ouvert || ctx.causerie?.()) return; ouvert = true; charger();
    const L = sorties().filter((s) => !faites.includes(s.id)), un = (q) => { const l = (L.some((s) => ACTIVITES[s.id].qui === q) ? L : sorties()).filter((s) => ACTIVITES[s.id].qui === q); return l[Math.floor(Math.random() * l.length)]; }, A = un('R'), B = un('S');
    const ok = await jouer([...auHasard(connus ? 'retour' : 'accueil'), ...[A, B].filter(Boolean).map((s) => pitch(s.id, EN))]); connus = true; const p = controls.position, m = milieu();
    if (!ok || Math.hypot(p.x - m.x, p.z - m.z) > 7 || state.overlayOpen) { ouvert = false; return; }
    const choix = (s, q) => s && { label: `${NOMS[q]} : ${s.emoji ?? ''} ${tr(s.nom)}`, action: () => partir(s, `choix${q}`) };
    ouvrirChoix({ titre: T('👫 Rodolphe ou Solène ?', '👫 Rodolphe or Solène?'), texte: T('Ils t’emmènent, à pied, là où tu décides.', 'They’ll walk you wherever you decide.'), annuler: T('Échap — Une autre fois', 'Esc — Another time'), options: [choix(A, 'R'), choix(B, 'S'), A && B && { label: T('🪙 Pile ou face', '🪙 Heads or tails'), action: () => partir(Math.random() < 0.5 ? A : B, 'hasard') }, { label: T('💬 Causer un peu', '💬 Just chat'), action: causer }].filter(Boolean) }); ouvert = false;
  }
  function causer() {
    const ok = ctx.talkTo?.('jumeaux', { title: T('Rodolphe et Solène', 'Rodolphe and Solène'), emoji: '👫', passant: true, timbre: 'guide', parleur, salut: () => { const s = scene('retour', 1, EN)[0]; parleur(s.qui); return { texte: `${NOMS[s.qui]} : ${s.texte}`, voix: s.voix, mine: s.mine }; }, fallback: () => T('Rodolphe : On cause trop, on y va ? Solène : Il a raison, pour une fois.', 'Rodolphe: Enough talking, shall we go? Solène: He’s right, for once.') });
    if (!ok) jouer(auHasard('route'));
  }
  // en conversation libre (ui/talk.js), le visage est celui de qui parle
  let courant = 'S', lecture = null, la = false; const visage = (q) => visageDe(de[q].h.group);
  function parleur(q) { visage(courant).then((v) => v?.parler(null)); courant = q; visage(q).then((v) => v?.parler(lecture)); }
  (ctx.visages ??= {}).jumeaux = async () => ({
    montrer() { la = true; for (const q of 'RS') visage(q).then((v) => v?.regarder(() => ctx.camera?.position)); }, visible: () => la, parler(f) { lecture = f; visage(courant).then((v) => v?.parler(f)); }, exprimer(e) { visage(courant).then((v) => v?.exprimer(e)); },
    masquer() { la = false; lecture = null; for (const q of 'RS') visage(q).then((v) => { v?.regarder(null); v?.parler(null); v?.exprimer('neutre'); }); }, liberer() {}, tete: () => { const g = de[courant].h.group.position; return new THREE.Vector3(g.x, g.y + 1.65, g.z); },
  });

  // --- la balade -------------------------------------------------------------------------------------
  async function partir(s, m) {
    const q = solLibre(ctx, s.x, s.z, 4), c = milieu(); but = { ...s, tx: q.x, tz: q.z }; faites = [...faites, s.id].slice(-4);
    route = tracer(c.x, c.z, q.x, q.z); idx = 0; pause = 0; silence = 6; perdu = bloque = 0; await jouer(auHasard(m)); etat = 'route';
  }
  function rentrer() { etat = 'rentre'; fin = 0; }
  function marcher(dt, p) {
    const m = milieu(), dj = Math.hypot(p.x - m.x, p.z - m.z); pause = Math.max(0, pause - dt);
    if (dj > 90) { if ((perdu += dt) > 9) { jouer(auHasard('abandon')); rentrer(); } return; } perdu = 0;
    if (dj > (pause ? 6 : 15)) { if (!pause) { pause = 1; if (silence < 2 && !en) { silence = 11; jouer(auHasard('attends')); } } pause = Math.max(pause, 0.6); }
    silence -= dt; if (pause > 0) { for (const d of D) tourner(d.h.group, p.x, p.z, dt); return; }
    // on avance sur le tracé ; ils tiennent l'allure de qui les suit (2,3 à 5 m/s)
    while (idx < route.length - 1 && Math.hypot(route[idx][0] - m.x, route[idx][1] - m.z) < 3) idx++;
    const [tx, tz] = route[idx], d = Math.hypot(tx - m.x, tz - m.z) || 1, nx = -(tz - m.z) / d, nz = (tx - m.x) / d, vit = Math.max(2.3, Math.min(5, controls.speed() * 0.98)) * (dj < 5 ? 1.12 : 1);
    const av = [R.h.group.position.x, R.h.group.position.z]; D.forEach((o, i) => aller(o, tx + nx * (i ? 0.5 : -0.5), tz + nz * (i ? 0.5 : -0.5), vit * (i ? 1 : 1.04), dt));
    if (idx === route.length - 1 && d < 2.4) { etat = 'la'; fin = 0; jouer(arrivee(but.id, EN)); return; }
    // coincés : on saute au point suivant du tracé, hors du regard si possible
    bloque = Math.hypot(R.h.group.position.x - av[0], R.h.group.position.z - av[1]) < vit * dt * 0.3 ? bloque + dt : Math.max(0, bloque - dt); if (bloque > 2.5) { bloque = 0; if (idx < route.length - 1) idx++; for (const o of D) { const [x, z] = route[idx]; if (!mur(x, z, p.y)) { o.h.group.position.set(x + (o === R ? -0.5 : 0.5), sol(x, z, o.h.group.position.y), z); } } }
    if (silence <= 0 && !en && dj < 12) { silence = 9 + Math.random() * 6; jouer(auHasard('route')); }
  }
  const vus = (x, z) => { ctx.camera.getWorldDirection(fwd); const c = ctx.camera.position; return (x - c.x) * fwd.x + (z - c.z) * fwd.z > 0; };

  // --- chaque image -----------------------------------------------------------------------------------
  const invite = { x: 0, y: 0, z: 0, r: 2.9, label: T('Parler aux jumeaux', 'Talk to the twins'), when: () => !!maison && R.h.group.visible && !ouvert && !ctx.causerie?.(), action: () => aborder() }; ctx.interactables?.push(invite);
  const pas = (dt) => {
    if (ctx.ville || ctx.inHiFi || state.tournage) return; const p = controls.position; if (!maison) { if (!ctx.pois?.some((q) => q.id === 'roi') || !ctx.camera) return; installer(); }
    const m = milieu(), dj = Math.hypot(p.x - m.x, p.z - m.z); for (const d of D) d.v = 0; if (dj < 90) charger();
    if (etat === 'route') marcher(Math.min(dt, 0.1), p);
    else if (etat === 'la') { fin += dt; if (dj < 9) for (const d of D) tourner(d.h.group, p.x, p.z, dt); if ((fin > 9 && dj > 14) || fin > 60) { if (dj < 25 && !en) jouer(auHasard('revoir')); rentrer(); } }
    else if (etat === 'rentre') { // ils s'en vont, puis on les retrouve à leur place dès qu'on ne les voit plus
      fin += dt; if (fin > 2) D.forEach((d) => aller(d, maison.x, maison.z, 1.9, dt)); if (Math.hypot(maison.x - m.x, maison.z - m.z) < 2 || (fin > 4 && (dj > 55 || !vus(m.x, m.z)) && (Math.hypot(p.x - maison.x, p.z - maison.z) > 55 || !vus(maison.x, maison.z)))) { etat = 'maison'; D.forEach((d, i) => { const k = i ? 0.42 : -0.42; d.h.group.position.set(maison.x + Math.cos(maison.ry) * k, maison.y, maison.z - Math.sin(maison.ry) * k); d.h.group.rotation.y = maison.ry + (i ? 0.5 : -0.5); }); }
    } else if (dj < 7) for (const d of D) { const autre = en && en.d !== d ? en.d.h.group.position : p; tourner(d.h.group, (autre.x + p.x) / 2, (autre.z + p.z) / 2, dt, 4); } // ils te regardent, et se regardent quand l'autre parle
    if (dj > 140 && etat === 'maison') { for (const d of D) d.h.group.visible = false; } else for (const d of D) {
      const g = d.h.group; g.visible = true; g.userData.baseY = g.position.y; g.userData.far = dj > 40; d.ph += dt * (d.v ? 3 + d.v * 0.9 : 1); d.h.animate(d.ph, d.v * 2.6); if (!d.v && !en) g.userData.clip = etat === 'maison' && d === R ? 'talk2' : etat === 'maison' ? 'listen' : null; else g.userData.clip = !d.v && en && en.d !== d ? 'listen' : null;
    }
    if (en?.son && !en.son.finie) en.son.situer(...situation(en.d.h.group)); Object.assign(invite, { x: m.x, y: m.y + 1.3, z: m.z }); if (ouvert && dj > 9) { ++no; taire(); fermerChoix(); ouvert = false; }
  };
  ctx.updatables.push(pas);
  return ctx.jumeaux = { D, aborder, partir, jouer, causer, sorties, pas, get etat() { return etat; }, get route() { return route; }, get maison() { return maison; }, get but() { return but; } };
}
