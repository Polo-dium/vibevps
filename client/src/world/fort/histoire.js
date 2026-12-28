// LE FORT DES GONES, l'histoire (24/12/2026) : le prologue « Le visiteur », et la façon d'en écrire la
// suite. Un acte = un objet { titre, debut(), parler: { personnage() {} }, tick(dt, q), encart() } dans
// ACTES ; il ne touche au fort que par `ctx.fort` (portes, lumière, alarme, mur-écran, événements) et ne
// fait parler les gens que par `P.jouer(nom)` (shared/fort-textes.js). Voir docs/FORT.md.
// La progression est gardée sur l'appareil (`lyon_fort`) ; rien n'est jamais fermé à un simple visiteur :
// le badge s'obtient en parlant à l'adjudant-chef.
import * as THREE from 'three';
import { YA, YB, YR, AX, CZ, RADOME } from './plan.js';
import { makeGlowSprite } from '../utils.js';
import { audio } from '../../audio.js';
import { EN } from '../../i18n.js';
import { carton, jauge } from './textes.js';
import { creerRempart } from './rempart.js';
import { creerFleur } from './fleur.js';
import { ouvrirChoix } from '../../ui/choix.js';

const CLE = 'lyon_fort', T = (fr, en) => (EN ? en : fr);
export const PROLOGUE = { VISITE: 0, BADGE: 1, MISSION: 2, PRET: 3, FINI: 4 };
const NEUF = { acte: 0, etape: 0, radar: 0, cle: 0, souche: 0, r: 0, rVu: 0, c: 0, cE: 0, cZ: 0, cVu: 0 }; // (r : acte I ; c : acte II, voir fleurRegles.js)

export function creerHistoire(ctx, fort, P) {
  let S; try { S = { ...NEUF, ...JSON.parse(localStorage.getItem(CLE) || '{}') }; } catch { S = { ...NEUF }; }
  const pos = () => ctx.playerPos?.();
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch { /* navigation privée */ } maj(); fort.emettre('histoire', { ...S }); };
  const { VISITE, BADGE, MISSION, PRET, FINI } = PROLOGUE;
  let joue = false; // une scène est en cours : personne d'autre ne parle
  const scene = async (nom, avant) => { joue = true; try { await P.jouer(nom, avant); } finally { joue = false; } };

  // ---------- acte I
  const acte1 = creerRempart(ctx, fort, P, fort.base, { etat: () => S, garder: () => garder(), scene: (n, f) => scene(n, f) });
  const acte2 = creerFleur(ctx, fort, P, fort.base, { etat: () => S, garder: () => garder(), scene: (n, f) => scene(n, f) });

  // ---------- objets du prologue
  const G = new THREE.Group(); G.userData.dansInterieur = G.userData.noCull = true; ctx.scene.add(G);
  const lueur = (c, x, y, z, k) => { const s = makeGlowSprite(c, k, 0.8); s.position.set(x, y, z); G.add(s); return s; };
  // la clé de Zita, sur le pupitre de la vigie
  const OU = [-213.6, YB + 5.2 + 1.02, -179];
  const cle = new THREE.Mesh((() => { const f = new THREE.Shape(); f.moveTo(-0.16, -0.022); f.lineTo(0.12, -0.022); f.absarc(0.17, 0, 0.055, -2.7, -0.7, false); f.lineTo(0.175, 0); f.lineTo(0.215, 0.032); f.absarc(0.17, 0, 0.055, 0.7, 2.7, false); f.lineTo(-0.16, 0.022); f.absarc(-0.17, 0, 0.045, 0.5, 5.78, false); return new THREE.ExtrudeGeometry(f, { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }).rotateX(-Math.PI / 2); })(), new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.85, roughness: 0.3, emissive: 0x30383c }));
  cle.position.set(...OU); cle.rotation.y = 0.7; G.add(cle); const lCle = lueur(0xffd27a, OU[0], OU[1] + 0.12, OU[2], 0.7);
  // l'échantillon rendu au docteur : une fiole verte sur sa table
  const fiole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.15, 14), new THREE.MeshBasicMaterial({ color: 0x9dff6a })); fiole.position.set(-162.7, YB + 0.93, -254.4); G.add(fiole); const lFiole = lueur(0x8dff5a, -162.7, YB + 0.95, -254.4, 0.5);
  // la balise du radar
  const AZ = 0.62, BAL = [RADOME.x + Math.sin(-AZ) * -8.2, YR + 1.9, CZ - Math.cos(AZ) * 8.2]; const lBal = lueur(0xff3a22, ...BAL, 1.5);
  const inter = (x, y, z, r, label, action, when) => ctx.interactables.push({ x, z, y, y0: y - 3, y1: y + 2, r, label, action, when });
  inter(OU[0], OU[1], OU[2], 2.4, T('E — Prendre la clé de Zita', 'E — Take Zita’s wrench'), () => { S.cle = 2; audio.reward?.(); garder(); }, () => S.cle === 1);
  // ---------- caler l'antenne : verrouiller deux fois quand elle passe sur la balise
  let prises = 0, attente = 0;
  const ecart = () => { // de −π à π : 0 = l'antenne regarde la balise ; avant : négatif
    const a = -((Date.now() % 10000) / 10000) * Math.PI * 2, d = -(a + AZ); return Math.atan2(Math.sin(d), Math.cos(d));
  };
  inter(RADOME.x + 2.6, YR + 1.05, CZ - 5.0, 2.6, T('E — Verrouiller', 'E — Lock'), () => {
    if (attente > 0 || joue) return; const e = ecart(); attente = 1.2;
    if (Math.abs(e) < 0.48) { prises++; audio.reward?.(); if (prises >= 2) { S.radar = 2; jauge(null); garder(); scene('radar_ok').then(verifier); } else P.jouer('radar_un'); } else { prises = 0; audio.thud?.(); P.jouer(e < 0 ? 'radar_tot' : 'radar_tard'); }
  }, () => S.radar === 1 && !joue);

  // ---------- le prologue : ce que chacun dit, selon où l'on en est
  const libre = (id) => P.causer(id);
  const verifier = () => { if (S.etape === MISSION && S.radar === 2 && S.cle === 3 && S.souche === 2) { S.etape = PRET; garder(); } };
  const DIT = {
    async mornant() {
      if (S.etape > VISITE) return libre('mornant');
      await scene('sas', (i) => { if (i === 2) { S.etape = BADGE; audio.reward?.(); garder(); } });
      ctx.notify?.(T('🪪 Badge du fort obtenu : les portes s’ouvrent devant toi.', '🪪 Fort badge received: doors open as you approach.'), 5000);
    },
    async brindas() {
      if (S.etape === BADGE || S.etape === VISITE) { await scene('mission', (i) => { if (i === 3) { S.etape = MISSION; garder(); } }); verifier(); return; }
      if (S.etape === MISSION) return scene('relance');
      if (S.etape === PRET) return alerte();
      return libre('brindas');
    },
    async octave() { if (S.radar === 2) return libre('octave'); if (S.radar === 0) { S.radar = 1; prises = 0; await scene('radar'); garder(); } else scene('radar'); },
    async zita() {
      if (S.cle === 3) return libre('zita');
      if (S.cle === 2) { S.cle = 3; garder(); await scene('cle_ok'); return verifier(); }
      if (S.cle === 1) return scene('cle_attente');
      await scene('cle'); S.cle = 1; garder();
    },
    async vernaison() { if (S.souche === 2) return libre('vernaison'); if (S.souche === 1) return scene('souche_attente'); await scene('souche'); S.souche = 1; audio.reward?.(); garder(); },
    async soucieu() { if (S.souche !== 1) return libre('soucieu'); S.souche = 2; garder(); await scene('souche_ok'); verifier(); },
  };

  // ---------- fin du prologue : les points s'arrêtent, puis repartent
  let points = [], marche = 0;
  async function alerte() {
    const b = P.gens.brindas; points = [];
    for (let i = 0; i < 90; i++) { const a = i * 2.39996, r = 0.12 + 0.5 * Math.sqrt((i + 0.5) / 90); points.push({ a, x: Math.cos(a) * r, z: -0.25 + Math.sin(a) * r * 0.8 }); }
    await scene('alerte', (i) => {
      if (i === 0) { fort.ecran.titre = 'ÉCHOS'; fort.ecran.lignes = ['90 et plus', 'à pied', 'allure : lente']; marche = 1; }
      if (i === 1) { marche = 0; fort.lumiere('commande', [0.35, 0.42, 0.5]); fort.ecran.lignes = ['arrêt complet', '22:43:00', 'aucune explication']; if (b) b.regarde = 0; }
      if (i === 3) { marche = 2; fort.lumiere('commande', null); fort.alarme(true); fort.ecran.titre = 'ALERTE'; fort.ecran.lignes = ['cap au sud-est', 'même pas', 'destination : LYON']; }
      if (i === 4) { fort.alarme(true, { sirene: false }); if (b) b.regarde = null; }
    });
    S.etape = FINI; garder();
    await carton(T('Fin du prologue', 'End of prologue'), T('À suivre — Acte I : le dernier rempart', 'To be continued — Act I: the last rampart'));
    fort.alarme(false); fort.echos.length = 0; points = []; marche = 0; fort.ecran.titre = 'VEILLE'; fort.ecran.lignes = [];
    ctx.notify?.(T('🪪 Badge de niveau 2 : la porte du silo te reconnaît. Le Rafale aussi.', '🪪 Level 2 badge: the silo door knows you. So does the Rafale.'), 7000);
  }

  { // les actes se rejouent, au pupitre
    const un = () => { S.r = 1; garder(); ctx.notify?.(T('🚨 Rejoins Mornant au portail.', '🚨 Join Mornant at the gate.'), 5000); };
    const deux = () => { acte2.rejouer(); ctx.notify?.(T('🌸 Le général t’attend, juste à côté.', '🌸 The general is waiting, right beside you.'), 5000); };
    inter(AX - 2.2, YB - 0.45 + 1.1, -299.4, 2.2, T('E — Rejouer un acte', 'E — Replay an act'), () => ouvrirChoix({ titre: T('🎬 Rejouer un acte', '🎬 Replay an act'), options: [{ label: T('Acte I — Le dernier rempart', 'Act I — The last rampart'), action: un }, ...(S.c === 4 ? [{ label: T('Acte II — La fleur qui chante', 'Act II — The singing flower'), action: deux }] : [])] }), () => S.r === 3 && !!S.rVu && !acte1.phase && !joue && (S.c === 0 || S.c === 4));
  }

  // ---------- encart, signes, badge : tout découle de S
  function maj() {
    fort.badge = S.etape >= FINI ? 2 : S.etape >= BADGE ? 1 : 0;
    const f = S.etape, m = f === MISSION;
    P.signaler('mornant', f === VISITE ? '❗' : null); P.signaler('brindas', f === BADGE || f === PRET ? '❗' : null);
    P.signaler('octave', m && S.radar === 0 ? '❗' : m && S.radar === 1 ? '📡' : null); P.signaler('zita', m && (S.cle === 0 || S.cle === 2) ? '❗' : null);
    P.signaler('vernaison', m && S.souche === 0 ? '❗' : null); P.signaler('soucieu', S.souche === 1 ? '❗' : null);
    cle.visible = lCle.visible = S.cle === 1; fiole.visible = lFiole.visible = S.souche === 2; lBal.visible = S.radar === 1;
    if (f >= FINI) { const s1 = acte1.signes(), s2 = acte2.signes(); for (const id of new Set([...Object.keys(s1), ...Object.keys(s2)])) P.signaler(id, s1[id] ?? s2[id] ?? null); }
    P.muets.clear(); if (S.radar === 1) P.muets.add('octave'); else jauge(null);
    montre = null;
  }
  let montre = null; // encart affiché
  const encart = () => {
    const f = S.etape; if (f >= FINI) return acte1.encart() ?? acte2.encart();
    if (f < MISSION) return { icon: '🛡️', title: T('Le visiteur', 'The visitor'), items: [{ label: T('Parler à l’adjudant-chef Mornant', 'Talk to Warrant Officer Mornant'), done: f >= BADGE }, { label: T('Voir le général Brindas', 'See General Brindas'), done: false }],
      hint: f === VISITE ? T('au poste de garde, passé le portail', 'at the guard post, past the gate') : T('monte-charge, galerie, puis la salle de commandement au nord de la place', 'lift, gallery, then the command room north of the plaza') };
    if (f === PRET) return { icon: '🛡️', title: T('Tout est au vert', 'All green'), items: [{ label: T('Prévenir le général', 'Report to the general'), done: false }], hint: T('salle de commandement', 'command room') };
    const hint = S.souche === 1 ? T('l’échantillon : l’infirmerie, en face du laboratoire', 'the sample: the infirmary, across from the laboratory') : S.cle === 2 ? T('rends sa clé à Zita, près du Rafale', 'give Zita her wrench, by the Rafale') : S.cle === 1 ? T('la clé : vigie du hangar, escalier jaune', 'the wrench: hangar lookout, yellow stairs') : S.radar === 1 ? T('sous la boule : verrouille quand l’antenne passe la balise rouge', 'under the ball: lock when the antenna sweeps the red beacon') : [S.radar !== 2 && T('boule : ascenseur de verre', 'ball: glass lift'), S.cle !== 3 && T('hangar : au sud', 'hangar: south'), S.souche !== 2 && T('laboratoire : couloir à l’est', 'laboratory: east corridor')].filter(Boolean).join(' · ');
    return { icon: '🛡️', title: T('Un fort en ordre de marche', 'A fort in working order'), items: [{ label: T('La boule, avec Octave', 'The ball, with Octave'), done: S.radar === 2 }, { label: T('Le hangar, avec Zita', 'The hangar, with Zita'), done: S.cle === 3 }, { label: T('Le laboratoire', 'The laboratory'), done: S.souche === 2 }], hint };
  };

  const repondre = async (id) => { if (S.etape >= FINI && (await acte1.parler(id) || await acte2.parler(id))) return; await DIT[id]?.(); };
  fort.sur('parler', (id) => { if (!joue) repondre(id).catch((e) => console.error('[fort] histoire', e)); });
  // entré par la piste souterraine (en avion) : on n'est pas passé au poste de garde, et la salle de commandement
  // restait close sans un mot (Polo, 26/12/2026) — dedans, le badge de visiteur se donne à la première porte
  const parLaPiste = (porte) => S.etape === VISITE && (porte === 'commande' || porte === 'labo' || (porte === 'sas' && (pos()?.x ?? -999) > -315));
  fort.sur('refus', (porte) => { if (parLaPiste(porte)) { S.etape = BADGE; audio.reward?.(); garder(); ctx.notify?.(T('🪪 On t’a vu atterrir : badge de visiteur. Les portes s’ouvrent devant toi, le général Brindas t’attend au commandement.', '🪪 We saw you land: visitor badge. Doors open as you approach; General Brindas awaits you in the command room.'), 7000); return; }
    if (!joue && porte === 'sas') P.jouer('refus'); else if (porte === 'silo') ctx.notify?.(T('🔒 Badge de niveau 2 demandé. Vois avec le général.', '🔒 Level 2 badge required. Ask the general.'), 3500); });
  let doux = 12, qx = 0, qz = 0;
  ctx.updatables.push((dt) => {
    const q = pos(); if (!q) return; attente -= dt; doux -= dt; const v = Math.hypot(q.x - qx, q.z - qz) / Math.max(dt, 1e-3); qx = q.x; qz = q.z;
    // l'encart ne se montre que chez nous
    const pres = fort.dedans || Math.hypot(q.x + 384, q.z - CZ) < 60 || acte2.dehors(q), cle = pres ? (fort.dedans ? 2 : 1) : 0; if (montre !== cle) { montre = cle; ctx.setLieuQuest?.(pres || acte1.phase ? encart() : null); }
    if (!fort.dedans) { jauge(null); return; }
    if (S.radar === 1 && !joue && Math.hypot(q.x - RADOME.x, q.y - YR, q.z - CZ) < 9) { jauge(Math.max(-1, Math.min(1, ecart() / Math.PI)), prises); lBal.material.opacity = 0.55 + 0.45 * Math.cos(ecart()); } else if (S.radar === 1) jauge(null);
    // l'échantillon n'aime pas la course
    if (S.souche === 1 && doux <= 0 && v > 6 && v < 12 && !joue) { doux = 1e9; P.jouer('souche_attente'); }
    if (points.length) { const s = marche === 1 ? 0.0022 : marche === 2 ? 0.02 : 0; for (const p of points) { if (marche === 1) { p.a += (Math.random() - 0.5) * dt * 3; p.x += Math.cos(p.a) * s * dt * 4; p.z += Math.sin(p.a) * s * dt * 4; } else if (marche === 2) { const dx = 0.27 - p.x, dz = 0.97 - p.z, d = Math.hypot(dx, dz) || 1; p.x += (dx / d) * s * dt; p.z += (dz / d) * s * dt; } } fort.echos.length = 0; const W = ctx.worldBound ?? 4500; for (const p of points) fort.echos.push([p.x * W, p.z * W, '', marche === 2 ? '#ff5a48' : '#ffd27a']); }
  });
  maj();
  return { etat: S, scene, acte1, acte2, rafraichir: maj, enScene: () => joue, recommencer: () => { acte1.quitter(); acte2.quitter(); S = Object.assign(S, NEUF, { rFois: 0 }); prises = 0; garder(); }, aller: (d) => { Object.assign(S, d); garder(); verifier(); }, alerte };
}
