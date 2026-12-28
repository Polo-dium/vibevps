// JEAN-MI, LE VIEUX DE LA SALLE (28/12/2026, demande de Polo : « un vieux geek qui sait que c'est un jeu, qui casse le
// troisième mur, qui puisse t'expliquer… qui reste à jouer toute la journée sur les PC ») : son bureau contre le mur de
// façade, à gauche en entrant, une machine beige d'il y a trente ans, et lui devant. Il tape, il souffle, il se retourne
// quand on lui parle. Il répond SEUL aux questions courantes (shared/aide-jeu.js : aucun modèle de langue, ses phrases
// sont enregistrées) et ouvre le bon menu ; le reste part au modèle, s'il est là (persona `geek`, server/src/npcTalk.js).
// SON ÉCRAN : le jeu dans le jeu — une vidéo muette de 20 s montée de vraies images du jeu (public/clips/ecran-jeanmi,
// ~0,6 Mo), chargée et lue seulement quand on est dans la salle. Aucun second rendu de la ville.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { IS_TOUCH } from '../player/controls.js';
import { buildHuman } from './human.js';
import { garderVisage, swapForAvatar } from './avatars.js';
import { donnerVisage, visageDe } from './visages.js';
import { ouvrirChoix } from '../ui/choix.js';
import { Atelier } from './atelier.js';
import { GEEK, REPLIQUES } from '../../../shared/geek-textes.js';
import { PROPOSES, SUJETS, fiche, lieuCite, sujet } from '../../../shared/aide-jeu.js';

const toile = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
// lumière cuite : le jour des lustres par-dessus, un peu de côté (tout est en MeshBasicMaterial, comme la salle)
const ombrer = (g) => { const n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < n.count; i++) { const k = 0.66 + 0.36 * Math.max(0, n.getY(i)) + 0.13 * n.getX(i) - 0.05 * n.getZ(i); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g; };
const E = EN ? 1 : 0, BEIGE = 0xc9bd9c, BEIGE2 = 0xa89c7c, NOIR = 0x1b1c1e;

/** ictx : contexte de l'intérieur de la salle (scène et obstacles en repère local) ; ctx : le vrai ; (x, z) : le siège */
export function poserGeek(ictx, ctx, { x, z }) {
  // --- le bureau : plateau contre le mur de façade, écran tourné vers la salle (+x) --------------------------------
  const A = new Atelier(), bx = x - 0.86, P = 0.74; // (bx : milieu du plateau ; il est assis à l'est, face à l'ouest)
  A.pave(bx - 0.42, bx + 0.42, P - 0.04, P, z - 0.8, z + 0.8, 0x6d4a2c);
  for (const s of [-1, 1]) A.pave(bx - 0.38, bx + 0.38, 0, P - 0.04, z + s * 0.76 - 0.03, z + s * 0.76 + 0.03, 0x54331d);
  A.pave(bx - 0.4, bx - 0.37, 0.25, P - 0.04, z - 0.76, z + 0.76, 0x54331d);
  // moniteur à tube : cadre, ventre, pied, boutons
  const ex = bx - 0.02, ey = P + 0.3, ez = z + 0.04;
  A.pave(ex - 0.03, ex + 0.06, ey - 0.225, ey + 0.225, ez - 0.27, ez + 0.27, BEIGE);
  A.add(new THREE.CylinderGeometry(0.17, 0.33, 0.32, 4, 1).rotateY(Math.PI / 4).rotateZ(Math.PI / 2).scale(1, 0.86, 1).translate(ex - 0.18, ey, ez), BEIGE2);
  A.tour([[0.17, 0], [0.17, 0.02], [0.09, 0.06], [0.09, 0.09]], 18, BEIGE2, ex - 0.06, P, ez);
  for (let i = 0; i < 4; i++) A.pave(ex + 0.06, ex + 0.066, ey - 0.212, ey - 0.2, ez + 0.1 + i * 0.03, ez + 0.118 + i * 0.03, 0x8d8268);
  A.pave(ex + 0.06, ex + 0.068, ey - 0.212, ey - 0.2, ez - 0.235, ez - 0.215, 0x57d18a, { bas: 0 });
  for (const [y0, y1, z0, z1] of [[-0.188, -0.17, -0.225, 0.225], [0.17, 0.188, -0.225, 0.225], [-0.17, 0.17, -0.225, -0.21], [-0.17, 0.17, 0.21, 0.225]]) A.pave(ex + 0.06, ex + 0.072, ey + y0, ey + y1, ez + z0, ez + z1, 0x4a4438);
  // tour, lecteurs, voyant ; clavier, souris, tapis
  const tz = z - 0.55; A.pave(bx - 0.36, bx + 0.06, P, P + 0.42, tz - 0.1, tz + 0.1, BEIGE); for (const [y, h] of [[0.35, 0.045], [0.29, 0.045], [0.23, 0.02]]) A.pave(bx + 0.06, bx + 0.068, P + y, P + y + h, tz - 0.08, tz + 0.08, BEIGE2);
  A.pave(bx + 0.06, bx + 0.07, P + 0.1, P + 0.13, tz - 0.05, tz - 0.02, 0x8d8268); A.pave(bx + 0.06, bx + 0.07, P + 0.1, P + 0.11, tz + 0.02, tz + 0.05, 0xffa52e, { bas: 0 });
  const kx = bx + 0.27, clav = (dx, dz, l, w, y, c) => A.pave(kx + dx - w / 2, kx + dx + w / 2, P + 0.012, P + y, z + dz - l / 2, z + dz + l / 2, c);
  A.pave(kx - 0.085, kx + 0.085, P, P + 0.02, z - 0.235, z + 0.235, 0x8f8467); for (let i = 0; i < 5; i++) for (let j = 0; j < 14; j++) clav(0.058 - i * 0.029, -0.205 + j * 0.0315, 0.026, 0.023, 0.034, (i * 7 + j) % 9 === 0 ? BEIGE2 : 0xd8cdb0);
  A.pave(kx - 0.1, kx + 0.1, P, P + 0.004, z - 0.52, z - 0.28, 0x2c3a52); A.add(new THREE.SphereGeometry(0.034, 12, 8).scale(1.55, 0.62, 1).translate(kx, P + 0.018, z - 0.4), BEIGE); // (souris à sa main droite : −z)
  // le bazar : pile de disquettes, disques, gobelets, canettes sans marque, chips, casquette de lampe
  for (let i = 0; i < 7; i++) A.pave(bx - 0.05 + (i % 3) * 0.008, bx + 0.045 + (i % 3) * 0.008, P + i * 0.0045, P + 0.004 + i * 0.0045, z + 0.44 - (i % 2) * 0.006, z + 0.535 - (i % 2) * 0.006, [0x26282c, 0xb3282a, 0x2a5c8c, 0xd8b23a][i % 4]);
  const can = (cx, cz, y, c, couche) => A.add((couche ? new THREE.CylinderGeometry(0.031, 0.031, 0.12, 14).rotateX(Math.PI / 2).rotateY(0.6) : new THREE.CylinderGeometry(0.031, 0.031, 0.12, 14)).translate(cx, y + (couche ? 0.031 : 0.06), cz), c);
  for (const [dx, dz, c] of [[-0.24, 0.5, 0xc8402e], [-0.17, 0.57, 0x2f7d5a], [-0.24, 0.64, 0xc8402e], [-0.2, 0.585, 0xd9a441]]) can(bx + dx, z + dz, P, c); can(bx - 0.2, z + 0.58, P + 0.12, 0x2f7d5a); can(bx + 0.7, z + 0.62, 0, 0xc8402e, true); can(bx + 0.55, z + 0.74, 0, 0xd9a441, true);
  A.add(new THREE.CylinderGeometry(0.042, 0.036, 0.1, 16).translate(bx + 0.26, P + 0.05, z + 0.36), 0xe9e2d2); A.add(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 14).translate(bx + 0.26, P + 0.093, z + 0.36), 0x2a160c); A.add(new THREE.TorusGeometry(0.026, 0.007, 6, 14).translate(bx + 0.26, P + 0.05, z + 0.41).rotateY(0), 0xe9e2d2);
  for (let i = 0; i < 5; i++) A.pave(bx - 0.3, bx - 0.02, i * 0.03, 0.028 + i * 0.03, z + 0.3 + (i % 2) * 0.02, z + 0.52 + (i % 2) * 0.02, [0x8c3a2c, 0x35506e, 0xc2a24a, 0x3f6a4c, 0x6a3f66][i]); // magazines au sol
  A.barre([ex - 0.32, P + 0.1, ez], [ex - 0.38, 0.03, ez + 0.1], 0.008, NOIR, 5); A.barre([ex - 0.38, 0.012, ez + 0.1], [ex - 0.38, 0.012, z + 1.02], 0.008, NOIR, 5); // LE câble
  const M = new THREE.MeshBasicMaterial({ vertexColors: true }), poser = (geo, mat, nom, parent = ictx.scene) => { const m = new THREE.Mesh(geo, mat); m.name = nom; m.userData.noShadow = true; parent.add(m); return m; };
  poser(ombrer(A.fin()), M, 'geek-bureau');
  // papiers scotchés : sur le moniteur et au mur
  const papier = toile(512, 512, (g) => {
    g.fillStyle = '#f0e6c4'; g.fillRect(0, 0, 512, 250); g.fillStyle = '#3a3226'; g.textAlign = 'center'; g.font = '700 50px "Comic Sans MS", "Marker Felt", cursive'; g.fillText(EN ? 'DO NOT' : 'NE PAS', 256, 72); g.fillText(EN ? 'UNPLUG' : 'DÉBRANCHER', 256, 132); g.font = '500 36px "Comic Sans MS", "Marker Felt", cursive'; g.fillText(EN ? '(I live here)' : '(je vis ici)', 256, 200);
    g.fillStyle = '#ffd84a'; g.fillRect(0, 262, 250, 250); g.fillStyle = '#3a3226'; g.font = '700 44px "Comic Sans MS", "Marker Felt", cursive'; g.fillText(EN ? 'HELP' : 'AIDE', 125, 340); g.font = '500 30px "Comic Sans MS", "Marker Felt", cursive'; g.fillText(EN ? 'ask me,' : 'demande-moi,', 125, 400); g.fillText(EN ? "it's free" : 'c’est gratuit', 125, 442);
    g.fillStyle = '#20242c'; g.fillRect(262, 262, 250, 250); g.fillStyle = '#57d18a'; g.font = '800 46px monospace'; g.fillText('LAN 1999', 387, 372); g.font = '600 24px monospace'; g.fillText(EN ? 'I was there' : 'j’y étais', 387, 420);
  });
  const feuille = (w, h, u0, v0, u1, v1) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return g; };
  poser(mergeGeometries([feuille(0.2, 0.1, 0, 0.512, 1, 1).rotateZ(-0.04).rotateY(Math.PI / 2).translate(ex + 0.066, ey + 0.262, ez + 0.02), feuille(0.09, 0.09, 0, 0, 0.488, 0.488).rotateZ(0.08).rotateY(Math.PI / 2).translate(bx + 0.071, P + 0.19, tz), feuille(0.42, 0.42, 0.512, 0, 1, 0.488).rotateY(Math.PI).translate(bx + 0.1, 1.75, z + 0.95)]), new THREE.MeshBasicMaterial({ map: papier, side: THREE.DoubleSide }), 'geek-papiers');

  // --- l'écran : image d'attente, puis la vidéo ----------------------------------------------------------------------
  const attente = toile(128, 96, (g) => { g.fillStyle = '#0a1a12'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#57d18a'; g.font = '700 11px monospace'; g.fillText('VIBE LYON', 10, 20); g.fillText('C:\\> play_', 10, 40); });
  const dalle = new THREE.PlaneGeometry(0.42, 0.34, 12, 10); { const p = dalle.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.55 * (p.getX(i) ** 2 + p.getY(i) ** 2) + 0.03); } // (verre bombé)
  const matE = new THREE.MeshBasicMaterial({ map: attente });
  matE.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { vec2 q = vMapUv - 0.5; float l = fwidth(vMapUv.y) * 150.0; diffuseColor.rgb *= 1.18 * (1.0 - 1.1 * dot(q, q)) * mix(1.0, 0.82 + 0.18 * sin(vMapUv.y * 942.0), smoothstep(1.0, 0.35, l)); }'); };
  const ecran = poser(dalle.rotateY(Math.PI / 2).translate(ex + 0.064, ey, ez), matE, 'geek-ecran');
  // lueur de l'écran sur lui et sur le clavier (aucune vraie lumière)
  const lueur = toile(64, 64, (g) => { const d = g.createRadialGradient(32, 32, 2, 32, 32, 31); d.addColorStop(0, 'rgba(190,215,255,.7)'); d.addColorStop(1, 'rgba(120,160,220,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); });
  poser(new THREE.PlaneGeometry(0.75, 0.95).rotateX(-Math.PI / 2).translate(bx + 0.2, P + 0.036, z + 0.02), new THREE.MeshBasicMaterial({ map: lueur, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false }), 'geek-lueur');
  let video = null, texV = null;
  function jouer(on) {
    if (on && !video) {
      video = document.createElement('video'); Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' }); video.setAttribute('playsinline', '');
      for (const [ext, type] of [['mp4', 'video/mp4'], ['webm', 'video/webm']]) { const s = document.createElement('source'); s.src = `/clips/ecran-jeanmi.${ext}`; s.type = type; video.append(s); }
      video.addEventListener('playing', () => { if (texV) return; texV = new THREE.VideoTexture(video); texV.colorSpace = THREE.SRGBColorSpace; texV.minFilter = THREE.LinearMipmapLinearFilter; texV.generateMipmaps = true; texV.anisotropy = 4; matE.map = texV; matE.needsUpdate = true; }, { once: true });
    }
    if (video && on === video.paused) { if (on) video.play().catch(() => {}); else video.pause(); }
  }

  // --- lui, sur son fauteuil -------------------------------------------------------------------------------------------
  const siege = new THREE.Group(), AU_BUREAU = Math.PI / 2; siege.position.set(x, 0, z); siege.rotation.y = AU_BUREAU; ictx.scene.add(siege); // (regard −z du siège = −x de la salle)
  { const F = new Atelier(), C = 0x3d4a3c, C2 = 0x2f3a2f; // vieux fauteuil de bureau râpé
    F.pave(-0.25, 0.25, 0.4, 0.47, -0.2, 0.28, C); F.pave(-0.23, 0.23, 0.55, 1.02, 0.27, 0.33, C2); F.pave(-0.03, 0.03, 0.42, 0.6, 0.3, 0.34, NOIR); F.barre([0, 0.12, 0.05], [0, 0.4, 0.05], 0.03, 0x77797c, 10);
    for (const s of [-1, 1]) { F.pave(s * 0.29 - 0.025, s * 0.29 + 0.025, 0.63, 0.66, -0.08, 0.2, NOIR); F.barre([s * 0.29, 0.44, 0.1], [s * 0.29, 0.63, 0.1], 0.012, NOIR, 5); }
    for (let i = 0; i < 5; i++) { const a = i * 1.2566; F.barre([0, 0.12, 0.05], [Math.cos(a) * 0.3, 0.05, 0.05 + Math.sin(a) * 0.3], 0.022, NOIR, 5); F.add(new THREE.SphereGeometry(0.03, 8, 6).translate(Math.cos(a) * 0.3, 0.03, 0.05 + Math.sin(a) * 0.3), NOIR); }
    poser(ombrer(F.fin()), M, 'geek-fauteuil', siege); }
  const hum = buildHuman({ shirt: 0x23262b, pants: 0x3c4a63, hair: 0xb9b4aa, barbe: true, seated: true }); hum.group.position.set(0, GEEK_Y, 0); siege.add(hum.group);
  hum.legL.rotation.x = hum.legR.rotation.x = 1.35; hum.kneeL.rotation.x = hum.kneeR.rotation.x = -1.35; hum.armL.rotation.x = hum.armR.rotation.x = 0.7; hum.foreL.rotation.x = hum.foreR.rotation.x = 0.8;
  let av = null;
  swapForAvatar({ ...ictx, updatables: ctx.updatables, get playerPos() { return ctx.playerPos; } }, hum.group, garderVisage(GEEK.avatar), { seated: true, interieur: true, exact: true, pret: (a) => { av = a; habiller(a); a.group.traverse((m) => { m.userData.noShadow = true; }); visageDe(a.group).then((v) => v?.regarder(regardEcran)).catch(() => {}); } });
  donnerVisage(ctx, GEEK.id, () => av?.group);
  const _e = new THREE.Vector3(), regardEcran = () => ecran.localToWorld(_e.set(ex + 0.08, ey + 0.03, ez)); // (Box : sommets déjà placés dans le repère de la salle)

  ictx.colliders?.push({ minX: bx - 0.44, maxX: bx + 0.44, minY: 0, maxY: 1.2, minZ: z - 0.82, maxZ: z + 0.98 });
  ictx.colliders?.push({ minX: x - 0.3, maxX: x + 0.34, minY: 0, maxY: 1.25, minZ: z - 0.32, maxZ: z + 0.32 });

  // --- parole ------------------------------------------------------------------------------------------------------------
  const dernier = {};
  const replique = (cle) => { const l = REPLIQUES[cle]; let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === dernier[cle]) i = (i + 1) % l.length; dernier[cle] = i; return { texte: l[i][E], voix: EN ? null : `geek/${cle}_${i}`, mine: l[i][2] }; };
  const appareil = () => (state.gamepadActive ? 'manette' : IS_TOUCH ? 'tactile' : 'clavier');
  const guider = (p) => ctx.guide?.go({ x: p.x, z: p.z, label: p.nom, phone: true });
  const boutiques = () => { const p = ctx.playerPos(), l = (ctx.pois ?? []).filter((q) => /^boutique-/.test(q.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)); if (l.length) ouvrirChoix({ titre: '🛍️ Les boutiques', texte: 'Laquelle ?', options: l.map((q) => ({ label: `${q.emoji} ${q.nom}`, action: () => guider(q) })) }); else ctx.ouvrirCarte?.(); };
  const AGIR = {
    bellecour: () => ctx.voyages?.aller('bellecour'), bron: () => ctx.voyages?.aller('bron'), signaler: () => ctx.report?.open(), bug: () => ctx.idees?.open('bug'), reglages: () => ctx.ouvrirCommandes?.('settings'), commandes: () => ctx.ouvrirCommandes?.('settings'),
    compte: () => dispatchEvent(new Event('lyon:compte')), quartiers: () => ctx.quartiers?.open(), arene: () => ctx.entrerArene?.(), boutiques, carte: () => ctx.ouvrirCarte?.(), enquete: () => dispatchEvent(new Event('lyon:enquete')),
  };
  const DOUX = new Set(['signaler', 'bug', 'reglages', 'commandes', 'compte', 'quartiers', 'boutiques', 'carte', 'enquete']); // (jamais de voyage ni d'arène sans un bouton)
  function reponse(id, texte = '') {
    const S = SUJETS[id], r = { ...replique(id), fiche: fiche(id, { appareil: appareil(), en: EN, touche: (c) => ctx.nomTouche?.(c) ?? c.replace(/^(?:Key|Digit)/, '') }) };
    const lieu = id === 'carte' && lieuCite(texte, (ctx.pois ?? []).filter((q) => !q.secret));
    if (lieu) r.action = { label: `🧭 ${lieu.emoji ?? ''} ${lieu.nom}`, run: () => guider(lieu), doux: true };
    else if (S.action) r.action = { label: S.faire[E], run: AGIR[S.action], doux: DOUX.has(S.action) };
    return r;
  }
  const joker = () => replique('joker');
  let seul = 0, enCause = false, vuPres = false;
  function dire(cle) { // sans dialogue : bulle et voix
    if (ctx.causerie?.()) return;
    const q = replique(cle), moi = ++seul; ctx.notify?.(`${GEEK.emoji} « ${q.texte} »`, 2200 + q.texte.length * 55);
    if (q.voix) audio.chargerVoix(q.voix)?.then?.(() => { if (moi !== seul || !audio.voix(q.voix)) return; visageDe(av?.group).then((v) => { if (!v) return; v.exprimer(q.mine); v.parler(audio.signalVoix()); setTimeout(() => { if (moi === seul && !enCause) { v.parler(null); v.exprimer('neutre'); } }, 7000); }).catch(() => {}); }).catch?.(() => {});
  }
  function aborder() {
    enCause = true; seul++;
    const demandes = PROPOSES.map((id) => ({ label: SUJETS[id].bouton[E], reponse: () => reponse(id) }));
    const fin = () => { enCause = false; setTimeout(() => visageDe(av?.group).then((v) => { if (!enCause) v?.regarder(regardEcran); }).catch(() => {}), 400); };
    if (ctx.talkTo?.(GEEK.id, { title: GEEK.nom, emoji: GEEK.emoji, timbre: GEEK.timbre, sansMission: true, autonome: true, appareil, salut: () => replique('salut'), fallback: () => joker().texte, joker, demandes, repondre: (t) => { const id = sujet(t); if (id) return reponse(id, t); const l = lieuCite(t, ctx.pois ?? []); return l ? reponse('carte', t) : null; }, fin })) return;
    enCause = false; if (!state.overlayOpen) dire('salut');
  }
  ictx.interactables.push({ x: x + 0.5, z: z - 0.15, y: 1.25, r: 2.1, label: 'E — 👾 Parler au vieux de la salle', action: aborder });

  // --- sa journée : il tape, prend la souris, souffle, se retourne quand on lui parle ----------------------------------
  let t = 0, phase = 0, reste = 4, cap = AU_BUREAU, tk = 0; const [ox, oz] = ctx.arcadeRepere.monde(x, z);
  const S = { get av() { return av; }, siege, ecran, dire, reponse, aborder, get video() { return video; }, jouer, loin: 1e9 };
  ctx.updatables.push((dt) => {
    if ((tk -= dt) <= 0) {
      tk = 0.25; const p = ctx.playerPos?.(); if (!p) return;
      S.loin = Math.hypot(p.x - ox, p.z - oz); jouer(ictx.scene.visible && S.loin < 17 && Math.abs(p.y) < 12);
      if (S.loin > 12) vuPres = false; else if (S.loin < 3.6 && !vuPres && !enCause && !state.overlayOpen) { vuPres = true; if (Math.random() < 0.75) setTimeout(() => { if (!enCause && S.loin < 5) dire('passe'); }, 900); }
    }
    if (S.loin > 25) return;
    t += dt; if ((reste -= dt) < 0) { phase = phase === 0 ? (Math.random() < 0.7 ? 1 : 2) : 0; reste = phase === 0 ? 5 + Math.random() * 7 : phase === 1 ? 3 + Math.random() * 4 : 2.5; }
    let vise = AU_BUREAU;
    if (enCause) { const p = ctx.playerPos(), a = Math.atan2(-(p.x - ox), -(p.z - oz)) - ctx.arcadeRepere.yaw, e = Math.atan2(Math.sin(a - AU_BUREAU), Math.cos(a - AU_BUREAU)); vise = AU_BUREAU + Math.max(-3.4, e > 0.9 ? e - 2 * Math.PI : e); } // (il tourne par la salle, jamais par le mur)
    cap += (vise - cap) * Math.min(1, dt * 4.5); siege.rotation.y = cap;
    const g = av?.group; if (!g) return;
    const parti = Math.abs(cap - AU_BUREAU) > 0.12 || enCause;
    if (parti || phase === 2) { g.userData.mains = null; return; } // (il se cale, mains sur les cuisses)
    // poignets au-dessus du clavier ; chaque main frappe à son rythme, en rafales
    const f = (k) => Math.max(0, Math.sin(t * (11 + k * 3.1) + k * 2)) * (Math.sin(t * 0.9 + k) > -0.3 ? 1 : 0), Y = CLAVIER[1] - GEEK_Y, Z = CLAVIER[2];
    const souris = phase === 1, dx = Math.sin(t * 0.7) * 0.03, m = g.userData.mains ??= { prise: 0.26, coude: [0.45, -1, 0.5] };
    m.l = [-0.13 + dx * 0.6, Y + 0.018 * f(1), Z + 0.004 * f(1), 0.12, -0.3, -1, 1, 0.08, 0.1];
    m.r = souris ? [0.36 + Math.sin(t * 1.7) * 0.018, Y - 0.02, Z - 0.02 + Math.cos(t * 1.3) * 0.014, 0, -0.22, -1, -1, 0.05, 0] : [0.13 + dx, Y + 0.018 * f(0), Z + 0.004 * f(0), -0.12, -0.3, -1, -1, 0.08, -0.1];
  });
  return S;
}
const GEEK_Y = 0, CLAVIER = [0, 0.845, -0.52]; // hauteur de l'assise ; poignets, dans le repère du siège

// Tenue : lunettes et casque accrochés à l'os de la tête, calés sur ses yeux et sa mâchoire ; cheveux gris et barbe repeints
// dans une copie de la texture de CET avatar (les autres gardent la leur)
const lieu = (g, nom) => { const o = g.getObjectByName(nom); return o && g.worldToLocal(o.getWorldPosition(new THREE.Vector3())); };
function habiller(a) {
  const g = a.group, tete = g.getObjectByName('Bip01_Head'); if (!tete) return;
  g.updateWorldMatrix(true, true);
  const T = lieu(g, 'Bip01_Head'), og = lieu(g, 'Bip01_LEye') ?? T.clone().add(new THREE.Vector3(-0.032, 0.08, -0.085)), od = lieu(g, 'Bip01_REye') ?? T.clone().add(new THREE.Vector3(0.032, 0.08, -0.085));
  const O = og.clone().add(od).multiplyScalar(0.5), dem = Math.abs(od.x - og.x) / 2, A = new Atelier(), N = 0x1c1d20, G = 0x3a3c40, M = 0x6b5638, zv = O.z - 0.03, oy = O.y - 0.012, oz = O.z + 0.088; // (oy, oz : l'oreille)
  A.add(new THREE.TorusGeometry(0.101, 0.011, 7, 26, Math.PI * 1.04).rotateZ(-0.06).scale(1, 1.4, 1).translate(O.x, oy + 0.012, oz), N); // arceau
  for (const s of [-1, 1]) { A.add(new THREE.CylinderGeometry(0.038, 0.042, 0.032, 18).rotateZ(Math.PI / 2).translate(O.x + s * 0.093, oy, oz), G); A.add(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 14).rotateZ(Math.PI / 2).translate(O.x + s * 0.112, oy, oz), 0xc8402e); }
  A.barre([O.x - 0.095, oy - 0.03, oz - 0.02], [O.x - 0.045, O.y - 0.078, zv - 0.012], 0.004, N, 6); A.add(new THREE.SphereGeometry(0.0095, 8, 6).translate(O.x - 0.041, O.y - 0.079, zv - 0.014), N); // micro
  for (const s of [-1, 1]) { A.add(new THREE.TorusGeometry(0.0235, 0.0022, 6, 24).scale(1.05, 0.88, 1).rotateY(-s * 0.12).translate(O.x + s * (dem + 0.001), O.y - 0.003, zv), M); A.barre([O.x + s * (dem + 0.026), O.y + 0.004, zv + 0.004], [O.x + s * 0.08, oy + 0.012, oz - 0.02], 0.0018, M, 5); }
  A.barre([O.x - dem + 0.022, O.y + 0.004, zv - 0.002], [O.x + dem - 0.022, O.y + 0.004, zv - 0.002], 0.0019, M, 5);
  const o = new THREE.Mesh(ombrer(A.fin()), new THREE.MeshBasicMaterial({ vertexColors: true })); o.name = 'geek-casque'; o.material.defines = { NO_SNOW: '' };
  o.matrixAutoUpdate = false; o.matrix.copy(tete.matrixWorld).invert().multiply(g.matrixWorld); tete.add(o); // (pièces placées dans le repère du groupe, puis elles suivent l'os)
  vieillir(g, O);
}
function vieillir(g, O) {
  const v = new THREE.Vector3(), lisse = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // densité de barbe à un point du visage, d'après les yeux : menton, mâchoire, moustache, pas les lèvres ni le cou
  const barbe = (x, y, z) => { // (mètres sous les yeux : base du nez 0,045, bouche 0,060, menton 0,090)
    const d = O.y - y, ax = Math.abs(x - O.x), av2 = z - O.z; if (d < 0.02 || d > 0.112 || av2 > 0.08) return 0;
    const haut = ax < 0.03 ? 0.068 : Math.max(0.036, 0.068 - (ax - 0.03) * 0.85), joue = lisse(haut - 0.004, haut + 0.007, d), moustache = lisse(0.046, 0.05, d) * lisse(0.0585, 0.055, d) * lisse(0.034, 0.026, ax), coin = lisse(0.026, 0.031, ax) * lisse(0.043, 0.036, ax) * lisse(0.05, 0.056, d);
    return Math.max(joue, moustache, coin) * lisse(0.112, 0.098, d) * lisse(0.08, 0.062, av2);
  };
  const grain = (k) => { let h = Math.imul(k ^ (k >>> 9), 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  g.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const G = o.geometry, uv = G.attributes.uv, si = G.attributes.skinIndex, sw = G.attributes.skinWeight, os = o.skeleton.bones.map((b) => b.name), mats = [].concat(o.material), idx = G.index?.array, n = idx ? idx.length : uv?.count;
    if (!uv || !si) return;
    const fort = (i) => { let k = 0; for (let c = 1; c < 4; c++) if (sw.getComponent(i, c) > sw.getComponent(i, k)) k = c; return os[si.getComponent(i, k)]; };
    const face = /Bip01_(?:Head|M|L|R)/, corps = /Clavicle|Arm|Hand|Finger|Thigh|Calf|Foot|Toe/;
    for (const gr of G.groups.length ? G.groups : [{ start: 0, count: n, materialIndex: 0 }]) {
      const mat = mats[gr.materialIndex ?? 0], tex = mat?.map; if (!tex?.image?.width) continue;
      const W = tex.image.width, H = tex.image.height, fin = Math.min(n, gr.start + gr.count), K = new Float32Array(W * H), B = new Float32Array(W * H); let vu = false; // K : tête ; B : barbe
      for (let t = gr.start; t + 2 < fin; t += 3) {
        const I = [0, 1, 2].map((k) => (idx ? idx[t + k] : t + k)); if (!I.map(fort).every((b) => face.test(b) && !corps.test(b) && !/Eye(?!brow|Brow|Blink)|Tongue/.test(b))) continue; vu = true;
        const P = I.map((i) => { o.getVertexPosition(i, v); g.worldToLocal(o.localToWorld(v)); return [uv.getX(i) * W, (tex.flipY ? 1 - uv.getY(i) : uv.getY(i)) * H, v.x, v.y, v.z]; }), [a, b, c] = P, dt = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(dt) < 1e-6) continue;
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 1)); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 1); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 1)); x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) + 1); x++) {
          const px = x + 0.5 - a[0], py = y + 0.5 - a[1], p = (px * (c[1] - a[1]) - (c[0] - a[0]) * py) / dt, q = ((b[0] - a[0]) * py - px * (b[1] - a[1])) / dt; if (p < -0.12 || q < -0.12 || p + q > 1.12) continue;
          const w = [1 - p - q, p, q], k = y * W + x; K[k] = 1; B[k] = Math.max(B[k], barbe(...[2, 3, 4].map((j) => w[0] * a[j] + w[1] * b[j] + w[2] * c[j])));
        }
      }
      if (!vu) continue;
      const toileT = document.createElement('canvas'); toileT.width = W; toileT.height = H; const x2 = toileT.getContext('2d', { willReadFrequently: true }); x2.drawImage(tex.image, 0, 0);
      const D = x2.getImageData(0, 0, W, H), d = D.data;
      for (let k = 0; k < K.length; k++) if (K[k]) {
        const i = k * 4, l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, sat = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
        const poil = lisse(0.36, 0.24, l) * lisse(0.34, 0.22, sat), gris = 92 + l * 330; // cheveux et sourcils : sombres et sans couleur
        if (poil > 0) { d[i] += (gris - d[i]) * poil; d[i + 1] += (gris * 0.985 - d[i + 1]) * poil; d[i + 2] += (gris * 0.95 - d[i + 2]) * poil; }
        else if (B[k] > 0.02) { const h = grain(k), t = B[k] * (0.5 + 0.3 * h), q = 112 + grain(k + 7919) * 70; d[i] += (q - d[i]) * t; d[i + 1] += (q * 0.98 - d[i + 1]) * t; d[i + 2] += (q * 0.94 - d[i + 2]) * t; }
      }
      x2.putImageData(D, 0, 0); const nt = new THREE.CanvasTexture(toileT); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel', 'anisotropy']) nt[k] = tex[k]; mat.map = nt; if (mat.emissiveMap) mat.emissiveMap = nt;
    }
  });
}
