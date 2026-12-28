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
import { touchesXZ } from '../player/colShape.js';
import { fermerChoix, ouvrirChoix } from '../ui/choix.js';
import { solLibre } from '../ui/arrivee.js';
import { avatarsEnabled, buildAvatar } from './avatars.js';
import { buildHuman } from './human.js';
import { sousTitre } from './fort/textes.js';
import { visageDe } from './visages.js';

const MODELES = { R: 'male_adult_10', S: 'female_adult_08' }, JAUNE = 0xf0b42a, LOIN = 620, T = (fr, en) => (EN ? en : fr);
const fwd = new THREE.Vector3(), oeil = new THREE.Vector3();
const tourner = (g, x, z, dt, k = 6) => { const e = Math.atan2(g.position.x - x, g.position.z - z) - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * k); };

/** la même écharpe pour les deux, accrochée au cou */
function echarpe(h, pente) {
  const cou = h.group.getObjectByName('Bip01_Neck'), tete = h.group.getObjectByName('Bip01_Head'); if (!cou || !tete) return;
  h.group.updateMatrixWorld(true); const m = new THREE.MeshLambertMaterial({ color: JAUNE }), E = new THREE.Group(), p = new THREE.Vector3();
  const tour = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.03, 9, 20).rotateX(Math.PI / 2).scale(1, 1.25, 1.08), m), pan = (x, l, r) => { const q = new THREE.Mesh(new THREE.BoxGeometry(0.062, l, 0.02).translate(0, -l / 2, 0), m); q.position.set(x, -0.01, -0.118); q.rotation.set(pente, 0, r); return q; };
  E.add(tour, pan(0.028, 0.27, 0.1), pan(-0.02, 0.2, -0.08)); cou.getWorldPosition(p); E.position.copy(p); E.position.y += 0.012; E.quaternion.copy(h.group.quaternion); E.updateMatrixWorld(true); E.traverse((o) => { o.castShadow = false; }); cou.attach(E);
}

export function createJumeaux(ctx, { controls }) {
  const sol = (x, z, y) => { ctx.solY = y; const h = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0); ctx.solY = undefined; return h; };
  const mur = (x, z, y) => { for (const c of ctx.colliders.nearby?.(x, z, 1) ?? []) if (c.maxY > y + 0.45 && c.minY < y + 1.6 && touchesXZ(c, x, z, 0.32)) return true; return Boolean(ctx.waterMask?.isWater(x, z)); };
  // --- deux corps ------------------------------------------------------------------------------
  const D = ['R', 'S'].map((qui) => ({ qui, h: null, ph: Math.random() * 9, v: 0, cote: qui === 'R' ? 1 : -1 })), [R, S] = D, de = { R, S };
  const mettre = (d, h) => { if (d.h) { h.group.position.copy(d.h.group.position); h.group.rotation.copy(d.h.group.rotation); h.group.visible = d.h.group.visible; ctx.scene.remove(d.h.group); } h.group.name = `jumeau-${d.qui}`; h.group.userData.noTile = h.group.userData.noCull = true; ctx.scene.add(h.group); d.h = h; };
  mettre(R, buildHuman({ shirt: JAUNE, pants: 0x2b3444, skin: 0xd9a67c, hair: 0x2a1d14, style: 'court', fem: false, barbe: false, veste: false })); mettre(S, buildHuman({ shirt: JAUNE, pants: 0x3a4a66, skin: 0xe0b592, hair: 0x4a2f1c, style: 'long', fem: true, jupe: false, veste: false })); for (const d of D) d.h.group.visible = false;
  let charge = false; const charger = () => { if (charge || !avatarsEnabled()) return; charge = true; for (const d of D) buildAvatar(MODELES[d.qui], { exact: true }).then((h) => { echarpe(h, d.qui === 'S' ? 0.4 : 0.24); mettre(d, h); }).catch((e) => console.warn('[jumeaux]', e?.message ?? e)); };
  function aller(d, x, z, vit, dt) { // un pas, en contournant ce qui gêne ; rend la distance qui reste
    const p = d.h.group.position, dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < 0.05 || vit <= 0) return l; const pas = Math.min(l, vit * dt), cap = Math.atan2(dx, dz);
    for (const e of d.cote > 0 ? [0, 0.6, 1.2, 1.8, -0.6, -1.2] : [0, -0.6, -1.2, -1.8, 0.6, 1.2]) { const s = Math.sin(cap + e), c = Math.cos(cap + e); if (mur(p.x + s * (pas + 0.25), p.z + c * (pas + 0.25), p.y)) continue; if (e) d.cote = Math.sign(e); tourner(d.h.group, p.x + s, p.z + c, dt, 9); p.x += s * pas; p.z += c * pas; d.v = vit; break; }
    p.y += (sol(p.x, p.z, p.y) - p.y) * Math.min(1, dt * 12); return l;
  }
  // à découvert d'un point à l'autre : ni bâtiment, ni eau, ni chaussée au milieu (une place se traverse, une rue se
  // longe). Un tronc, un poteau : `aller` les contourne.
  const degage = (ax, az, bx, bz) => { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.8); let y = sol(ax, az, milieu().y), gene = 0; for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (ctx.waterMask?.isWater(x, z) || ctx.greenOnRoad?.(x, z)) return false; gene = mur(x, z, y) ? gene + 1 : 0; if (gene > 1) return false; const h = sol(x, z, y); if (Math.abs(h - y) > 0.7) return false; y = h; } return true; };
  /** de près (< 230 m) : A* sur une grille de 1,5 m, calculée au fur et à mesure ; traverser une rue coûte cher, la suivre encore plus */
  function parLaPlace(ax, az, bx, bz) {
    const C = 1.5, M = 45, x0 = Math.min(ax, bx) - M, z0 = Math.min(az, bz) - M, W = Math.ceil((Math.abs(ax - bx) + 2 * M) / C), H = Math.ceil((Math.abs(az - bz) + 2 * M) / C), N = W * H;
    const g = new Float32Array(N).fill(Infinity), de0 = new Int32Array(N).fill(-1), cout = new Float32Array(N), clos = new Uint8Array(N), X = (n) => x0 + (n % W + 0.5) * C, Z = (n) => z0 + (Math.floor(n / W) + 0.5) * C, y = sol(ax, az, milieu().y);
    const prix = (n) => (cout[n] ||= mur(X(n), Z(n), sol(X(n), Z(n), y)) ? Infinity : ctx.greenOnRoad?.(X(n), Z(n)) ? 5 : 1), but0 = Math.floor((bz - z0) / C) * W + Math.floor((bx - x0) / C), dep = Math.floor((az - z0) / C) * W + Math.floor((ax - x0) / C), h = (n) => Math.hypot(X(n) - bx, Z(n) - bz) / C;
    const T0 = [[h(dep), dep]], pousser = (f, n) => { let i = T0.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (T0[p][0] <= T0[i][0]) break; [T0[p], T0[i]] = [T0[i], T0[p]]; i = p; } }; g[dep] = 0;
    const tirer = () => { const r = T0[0], l = T0.pop(); if (T0.length) { T0[0] = l; for (let i = 0; ;) { let m = i; for (const k of [2 * i + 1, 2 * i + 2]) if (k < T0.length && T0[k][0] < T0[m][0]) m = k; if (m === i) break; [T0[m], T0[i]] = [T0[i], T0[m]]; i = m; } } return r[1]; };
    while (T0.length) {
      const n = tirer(); if (clos[n]) continue; clos[n] = 1; if (n === but0 || h(n) < 2) { const L = [[bx, bz]]; for (let k = n; k >= 0; k = de0[k]) L.push([X(k), Z(k)]); return L.reverse(); }
      const cx = n % W, cz = (n / W) | 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const u = cx + a, v = cz + b; if ((!a && !b) || u < 0 || v < 0 || u >= W || v >= H) continue; const m = v * W + u, p = prix(m); if (clos[m] || p === Infinity || (a && b && (prix(cz * W + u) === Infinity || prix(v * W + cx) === Infinity))) continue; const q = g[n] + p * (a && b ? 1.414 : 1); if (q < g[m]) { g[m] = q; de0[m] = n; pousser(q + h(m), m); } }
    }
    return null;
  }
  /** le tracé, coins coupés partout où la vue est libre */
  function tendre(P) { const L = [P[0]]; for (let i = 0; i < P.length - 1;) { let j = i + 1; for (let k = Math.min(P.length - 1, i + 60); k > j; k--) if (Math.hypot(P[k][0] - P[i][0], P[k][1] - P[i][1]) < 90 && degage(...P[i], ...P[k])) { j = k; break; } L.push(P[j]); i = j; } return L; }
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
    const droit = Math.hypot(q.x - c.x, q.z - c.z), P = (droit < 230 && parLaPlace(c.x, c.z, q.x, q.z)) || ctx.guide?.chemin?.(c.x, c.z, q.x, q.z) || [[q.x, q.z]]; route = tendre([[c.x, c.z], ...P]); idx = 0; pause = 0; silence = 6; perdu = bloque = 0; await jouer(auHasard(m)); etat = 'route';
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
