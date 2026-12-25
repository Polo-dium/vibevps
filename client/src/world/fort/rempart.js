// ACTE I, « LE DERNIER REMPART » (25/12/2026) : briefing du général, le portail à tenir le temps que neuf
// habitants montent s'y abriter, puis le ciel de Lyon depuis la boule (interception.js). Les marcheurs sont
// des MALADES : les fléchettes du docteur les endorment, personne ne meurt. La nuit tombe pour le joueur
// seul (`state.phaseImposee`) ; rien ne passe par le réseau. Règles : rempartRegles.js.
//   S.r (gardé avec l'histoire) : 0 à commencer · 1 au portail · 2 à la boule · 3 fini
import * as THREE from 'three';
import { AX, CZ, YA, YR, PORTAIL, RADOME } from './plan.js';
import { ENTREE, CHEMINS, GENRES, HABITANTS, HEURES, POSTE, TOUCHE, VAGUES, V_HABITANT, abri, genreDe } from './rempartRegles.js';
import { creerInterception } from './interception.js';
import { buildHuman } from '../human.js';
import { avatarFor, avatarsEnabled, buildAvatar, swapForAvatar } from '../avatars.js';
import { makeGlowSprite } from '../utils.js';
import { makeLabelSprite } from '../missions.js';
import { touchesXZ } from '../../player/colShape.js';
import { audio } from '../../audio.js';
import { apiFetch, state } from '../../state.js';
import { EN } from '../../i18n.js';
import { carton } from './textes.js';

const T = (fr, en) => (EN ? en : fr), NUIT = HEURES.ciel, CORPS = { eleve: 15, moyen: 12, bas: 9 }, EVEILLES = { eleve: 9, moyen: 8, bas: 6 };
const GENS_DU_COIN = [['female_adult_01', 0xa8553f], ['male_adult_01', 0x3f5f8a], ['female_adult_02', 0x6a7d3c], ['male_adult_02', 0x7a4f7a], ['female_adult_12', 0xb98a3c], ['male_adult_03', 0x44505a], ['female_adult_03', 0x8a3f52], ['male_adult_11', 0x3d7a6c], ['female_adult_04', 0x9a7a5a]];

export function creerRempart(ctx, fort, P, H, { etat, garder, scene }) {
  const pos = () => ctx.playerPos?.(), S = () => etat();
  const sol = (x, y, z) => { const a = ctx.solY; ctx.solY = y; const s = ctx.terrainHeight(x, z); ctx.solY = a; return s; };
  const dansTunnel = (x, z) => x > PORTAIL.x - 0.7 && x < -300 && Math.abs(z - CZ) < 11, pied = (p) => (dansTunnel(p.x, p.z) ? YA : sol(p.x, p.y, p.z));
  const G = new THREE.Group(); G.name = 'fort-rempart'; Object.assign(G.userData, { dansInterieur: true, noCull: true, noTile: true }); ctx.scene.add(G);
  const ciel = creerInterception(ctx, H);
  let phase = null; // null, 'vagues', 'rentre', 'ciel' (à la boule), 'tir', 'aube'
  let nuit = null, vise = null; // heure imposée : là où l'on est, là où l'on va
  const heure = (h, tout = false) => { vise = h; if (tout || nuit === null) nuit = h; if (h === null) nuit = state.phaseImposee = null; };

  // ---------- marcheurs : une réserve de corps, recyclés quand ils dorment depuis assez longtemps
  const Z = [], detail = ctx.detail ?? 'moyen';
  const bloque = (x, z, y) => { for (const b of ctx.colliders.nearby(x, z, 1)) { if (b.maxY < y + 0.9 || b.minY > y + 1.6 || b.poly) continue; if (touchesXZ(b, x, z, 0.36)) return true; } return false; };
  const zzz = () => { const m = makeLabelSprite('💤', 0.5); m.visible = false; m.userData.repereJeu = true; G.add(m); return m; };
  function corps(i) {
    const h = buildHuman({ shirt: [0x4a6b3a, 0x5d5a34, 0x3f5d46, 0x6b5a3a][i % 4], skin: 0x9fb886, hair: 0x2c331f }), g = new THREE.Group(); g.add(h.group); g.visible = false; g.userData.noCull = true; ctx.scene.add(g); g.userData.dansInterieur = true;
    const z = { i, g, h, actif: false, dort: 0, coup: 0, piqure: 0, t: Math.random() * 9, cote: i % 2 ? 1 : -1, coteT: 0, zz: zzz(), mord: 1 };
    z.touche = (hit) => {
      if (!z.actif || z.dort) return; const tete = hit?.point && hit.point.y > g.position.y + 1.45 * g.scale.y; z.reste -= tete ? 2 : 1; z.piqure = 1; z.mou = 1.2; audio.hitmarker?.(tete);
      if (hit?.point) piquer(hit.point); if (z.reste <= 0) endormir(z);
    };
    const armer = () => { for (const m of z.h.hitMeshes) { m.userData.onHit = z.touche; m.userData.aimPoint = null; } z.h.hitMeshes[0].userData.aimPoint = (o) => (z.actif && !z.dort ? o.copy(g.position).setY(g.position.y + 1.15 * g.scale.y) : null); }; armer();
    if (avatarsEnabled()) buildAvatar(avatarFor(`🧟 ${['Gaston', 'Mimi', 'Dédé', 'Jojo', 'Lulu', 'Fanfan', 'Bébert', 'Nono'][i % 8]}`)).then((av) => { cible(z, false); g.remove(z.h.group); g.add(av.group); av.setZombie?.(true); av.setRim?.(0x9dff8a, 0.2); z.h = av; armer(); if (z.actif && !z.dort) cible(z, true); }).catch(() => {});
    return z;
  }
  const cible = (z, on) => { for (const m of z.h.hitMeshes) { const k = ctx.shootables.indexOf(m); if (on && k < 0) ctx.shootables.push(m); else if (!on && k >= 0) ctx.shootables.splice(k, 1); } };
  // la fléchette : un éclat bleu, rien de plus
  const plumes = Array.from({ length: 6 }, () => { const s = makeGlowSprite(0x7fd8ff, 0.5, 1); s.visible = false; s.userData.noShadow = true; G.add(s); return { s, t: 1 }; }); let np = 0;
  const piquer = (p) => { const q = plumes[np++ % 6]; q.t = 0; q.s.position.copy(p); q.s.visible = true; };
  function endormir(z, tout = false) { if (z.dort) return; z.dort = 0.001; cible(z, false); if (!tout) { M.endormis++; const q = pos(), d = Math.hypot(z.g.position.x - q.x, z.g.position.z - q.z); audio.ronfle?.(Math.max(0.1, 1 - d / 40)); montre(); } }
  const ranger = (z) => { z.actif = false; z.g.visible = z.zz.visible = false; cible(z, false); };
  function sortir(genre, but) {
    let z = Z.find((q) => !q.actif); if (!z) z = Z.filter((q) => q.dort > 5).sort((a, b) => b.dort - a.dort)[0]; if (!z) return false;
    const q = pos();
    for (let k = 0; k < 14; k++) { // du bois, entre 26 et 42 m de ceux qu'il cherche, jamais côté montagne ni sous ton nez
      const a = Math.random() * 6.283, d = 26 + Math.random() * 16, x = but.x + Math.cos(a) * d, zz = but.z + Math.sin(a) * d;
      if ((x > -381 && Math.abs(zz - CZ) < 34) || Math.hypot(x - q.x, zz - q.z) < 17) continue; const y = H(x, zz); if (Math.abs(y - H(but.x, but.z)) > 13 || bloque(x, zz, y)) continue;
      const K = GENRES[genre]; ranger(z); Object.assign(z, { genre, reste: K.flechettes, v: K.v * (0.9 + Math.random() * 0.22), actif: true, dort: 0, coup: 0, piqure: 0, mou: 0, coteT: 0, mord: 1, coince: 0 });
      z.g.position.set(x, y, zz); z.g.rotation.set(0, Math.atan2(-(but.x - x), -(but.z - zz)), 0); z.g.scale.setScalar(K.taille); z.g.visible = true; z.h.setHitFx?.(0); cible(z, true); return true;
    }
    return false;
  }
  const grogne = { t: 0 };
  function marcher(dt) {
    const q = pos(), dehors = !fort.dedans, proies = hab.filter((h) => h.etat === 'court' && !(h.g.position.x > -373 && dansTunnel(h.g.position.x, h.g.position.z))); grogne.t -= dt;
    for (const z of Z) {
      if (!z.actif) continue; const p = z.g.position; z.t += dt * 6; if (z.piqure > 0) { z.piqure = Math.max(0, z.piqure - dt * 5); z.h.setHitFx?.(z.piqure); }
      if (z.dort) { // il s'assoit, s'allonge, ronfle
        z.dort += dt; z.g.rotation.x = Math.min(Math.PI / 2, z.dort * 2.4); z.zz.visible = z.dort > 0.8 && z.dort < 14; if (z.h.isAvatar && z.dort < 2.5) z.h.animate(z.t * 0.1, 0); // (bras le long du corps)
        if (z.zz.visible) z.zz.position.set(p.x, p.y + 0.9 + 0.25 * Math.sin(z.t * 0.35), p.z); if (z.dort > 40) ranger(z); continue;
      }
      let b = null, best = 1e9; for (const h of proies) { const d = Math.hypot(h.g.position.x - p.x, h.g.position.z - p.z) * 0.85; if (d < best) { best = d; b = h; } }
      const dq = Math.hypot(q.x - p.x, q.z - p.z); if (dehors && dq < best && Math.abs(q.y - p.y) < 5) { best = dq; b = null; }
      let bx = b ? b.g.position.x : dehors ? q.x : PORTAIL.x - 2.2, bz = b ? b.g.position.z : dehors ? q.z : CZ + ((z.i % 7) - 3) * 1.3; const dx = bx - p.x, dz = bz - p.z, d = Math.hypot(dx, dz) || 1, y = Math.atan2(-dx, -dz);
      let e = y - z.g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); z.mou -= dt; z.coteT -= dt; let allure = 0;
      if (d > (b ? 0.8 : 1.15 * z.g.scale.x)) {
        const v = z.v * (z.mou > 0 ? 0.35 : 1), pas = v * dt; allure = v;
        const essai = (a) => { const c = Math.cos(a), s = Math.sin(a), ux = (dx * c - dz * s) / d, uz = (dx * s + dz * c) / d, x = p.x + ux * pas, zz = p.z + uz * pas; if ((x > -374.3 && dansTunnel(x, zz)) || bloque(p.x + ux * 0.8, p.z + uz * 0.8, p.y) || bloque(x, zz, p.y)) return false; p.x = x; p.z = zz; return true; };
        if (!(z.coteT <= 0 && essai(0)) && ![0.5, 1, 1.5, 2.1].some((a) => essai(a * z.cote) && (z.coteT = Math.max(z.coteT, 0.9)))) { z.cote = -z.cote; z.coteT = 0.9; allure = 0; }
        for (const o of Z) if (o !== z && o.actif && !o.dort) { const ox = p.x - o.g.position.x, oz = p.z - o.g.position.z, r = Math.hypot(ox, oz); if (r < 0.95 && r > 0.01) { p.x += (ox / r) * (0.95 - r) * Math.min(1, dt * 5); p.z += (oz / r) * (0.95 - r) * Math.min(1, dt * 5); } }
      } else if (!b && dehors && Math.abs(q.y - p.y) < 1.4 && (z.mord -= dt) <= 0) { z.mord = 1.4; z.h.zombieSwipe?.(); if (!ctx.drivenCar?.()) ctx.morsure?.(z.genre === 'gros' ? 14 : 7); }
      if (b && d < TOUCHE && (b.pris += dt * 2.2) > 1) { tomber(b); endormir(z, true); } // (repu, il s'endort aussi)
      z.g.rotation.y += Math.max(-6 * dt, Math.min(6 * dt, e)); p.y = pied(p);
      z.vis = (z.vis ?? 0) + (allure - (z.vis ?? 0)) * Math.min(1, dt * 5); if (z.h.isAvatar) z.h.animateArmed(z.t, z.vis * 2.6); else z.h.animate(z.t, z.vis);
      if (dq < 16 && grogne.t <= 0) { grogne.t = 2.4 + Math.random() * 3; audio.zombieGroan?.(0.6 * (1 - dq / 20), 0, z.i % 5); }
    }
  }

  // ---------- les neuf habitants
  const hab = [];
  function habitant(i, chemin, rang) {
    const [corps_, c] = GENS_DU_COIN[i], h = buildHuman({ shirt: c, pants: 0x39404a, hair: 0x3a2c22, fem: /female/.test(corps_) }), g = new THREE.Group(); g.add(h.group); g.userData.noCull = g.userData.dansInterieur = true; ctx.scene.add(g);
    const L = CHEMINS[chemin], [x, z] = L[0], dx = L[1][0] - x, dz = L[1][1] - z, l = Math.hypot(dx, dz), o = { i, g, h, av: null, etat: 'court', k: 1, L, pris: 0, retard: rang * 1.6, off: [0, 1.3, -1.2][rang] };
    g.position.set(x - (dx / l) * rang * 3.4 + (rang % 2) * 1.1, 0, z - (dz / l) * rang * 3.4); g.position.y = H(g.position.x, g.position.z);
    swapForAvatar(ctx, h.group, corps_, { pret: (a) => { o.av = a; } });
    const m = makeLabelSprite('🏃', 0.6); m.userData.repereJeu = true; m.material.depthTest = false; G.add(m); o.bulle = m; hab.push(o); return o;
  }
  const allureDe = (h, v) => { if (h.av) h.av.group.userData.allure = v * 2.6; else { h.pasT = (h.pasT ?? 0) + v * 0.04; h.h.animate(h.pasT * 6, v); } };
  function tomber(h) { h.etat = 'touche'; h.t = 0; h.bulle.visible = false; allureDe(h, 0); M.touches++; if (M.dit <= 0) { M.dit = 14; P.jouer('r_touche'); } montre(); }
  function courir(dt) {
    for (const h of hab) {
      const p = h.g.position;
      if (h.etat === 'touche') { h.t += dt; h.g.rotation.x = Math.min(1.5, h.t * 2.2); if (h.t > 9) { h.g.visible = false; h.etat = 'soigne'; } continue; }
      if (h.etat !== 'court') continue; h.bulle.position.set(p.x, p.y + 2.2, p.z); h.pris = Math.max(0, h.pris - dt * 0.5);
      const fin = h.k >= h.L.length, [bx, bz] = fin ? abri(h.i) : h.L[h.k], ex = fin ? 0 : h.off * (h.k < h.L.length - 2 ? 1 : 0.6), dx = bx - p.x, dz = bz + ex * 0.7 - p.z, d = Math.hypot(dx, dz);
      if (d < 0.7) { if (fin) { h.etat = 'sauf'; allureDe(h, 0); h.g.rotation.y = Math.PI; h.bulle.visible = false; continue; } h.k++; if (h.k === h.L.length) { M.sauves++; audio.reward?.(); montre(); } continue; }
      const v = V_HABITANT * (h.pris > 0.15 ? 0.6 : 1) * (0.94 + 0.1 * Math.sin(h.i * 2.1 + M.t * 0.7)); p.x += (dx / d) * v * dt; p.z += (dz / d) * v * dt; p.y = pied(p);
      let e = Math.atan2(-dx, -dz) - h.g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); h.g.rotation.y += e * Math.min(1, dt * 7); allureDe(h, v > 2 ? 2.85 : v); // (au-delà de 2,7 : le clip de course)
    }
  }

  // ---------- le portail
  const M = { t: 0, vague: -1, sortis: 0, cad: 0, dit: 0, sauves: 0, touches: 0, endormis: 0, repit: 0, coups: 0 };
  const montre = () => fort.histoire?.rafraichir?.();
  const vider = () => { for (const z of Z) ranger(z); for (const h of hab) { ctx.scene.remove(h.g); if (h.av) h.av.group.visible = false; G.remove(h.bulle); } hab.length = 0; };
  const veilleuse = () => { fort.alarme(true, { sirene: false }); fort.alerte = 0.3; }; // (rouge léger : on y voit encore)
  function vague(n) { heure(HEURES.vagues[n]); M.vague = n; M.sortis = 0; M.cad = 2; M.repit = 0; VAGUES[n].chemins.forEach((c, k) => habitant(n * 3 + k, c, k)); audio.zombieGroan?.(1, 0, n); P.jouer(`r_vague${n + 1}`); montre(); }
  function defendre() {
    vider(); Object.assign(M, { t: 0, vague: -1, dit: 0, sauves: 0, touches: 0, endormis: 0 }); while (Z.length < (CORPS[detail] ?? 12)) Z.push(corps(Z.length));
    phase = 'vagues'; heure(HEURES.portail, true); fort.portes.portail.ouvrir(); veilleuse(); ctx.degainer?.(); ctx.repriseMission = () => ({ x: ENTREE[0], y: ENTREE[1], z: ENTREE[2], ry: Math.PI / 2 }); M.repit = 5; montre();
  }
  function tenir(dt) {
    M.t += dt; M.dit -= dt;
    if (M.repit > 0) { M.repit -= dt; if (M.repit <= 0) { if (M.vague + 1 < VAGUES.length) vague(M.vague + 1); else { phase = 'rentre'; P.jouer('r_rentre'); montre(); } } }
    else {
      const V = VAGUES[M.vague], total = V.marcheurs + V.coureurs + V.gros, vifs = hab.filter((h) => h.etat === 'court' && h.k < h.L.length), eveil = Z.filter((z) => z.actif && !z.dort).length;
      if ((M.cad -= dt) <= 0 && M.sortis < total && eveil < (EVEILLES[detail] ?? 8) && vifs.length) { const h = vifs[Math.floor(Math.random() * vifs.length)], a = h.L[Math.min(h.L.length - 1, h.k)]; M.cad = V.cadence * (0.8 + Math.random() * 0.4); if (sortir(genreDe(V, M.sortis), { x: (h.g.position.x + a[0]) / 2, z: (h.g.position.z + a[1]) / 2 })) M.sortis++; }
      if (!vifs.length) M.repit = M.vague + 1 < VAGUES.length ? 6 : 1.5;
    }
  }
  async function fermer() {
    phase = 'ferme'; fort.portes.portail.fermer(); await new Promise((r) => setTimeout(r, 1800)); await scene('r_ferme'); S().r = 2; garder(); await scene('r_ciel', (i) => { if (i === 0) { fort.alarme(true); fort.ecran.titre = 'ALERTE'; fort.ecran.lignes = ['objets rapides', 'cap au sud', 'cible : LYON']; } if (i === 1) fort.alarme(true, { sirene: false }); });
    phase = 'ciel'; montre();
  }

  // ---------- la boule
  const lPoste = makeGlowSprite(0x7dffb0, 1.1, 0.9); lPoste.position.set(POSTE[0], YR + 1.4, POSTE[2]); lPoste.visible = false; G.add(lPoste); let pret = false;
  ctx.interactables.push({ x: POSTE[0], z: POSTE[2], y: YR + 1.3, y0: YR - 1, y1: YR + 3, r: 3, get label() { return T('E — Prendre le poste', 'E — Man the post'); }, when: () => pret && phase === 'ciel', action: () => tirer() });
  function tirer() {
    phase = 'tir'; pret = false; heure(NUIT); ctx.setLook?.(Math.atan2(-(1400 - POSTE[0]), -(7500 - POSTE[2])), 0.12); montre();
    ciel.lancer({ salve: (i) => P.jouer(`r_salve${i + 1}`), rate: () => P.jouer('r_rate'), echec: () => P.jouer('r_echec'), fin: (r) => { M.coups = r.passes; aube(); } });
  }
  async function aube() {
    phase = 'aube'; montre(); fort.alarme(false); nuit = Math.max(nuit, HEURES.veille); vise = HEURES.aube; // le jour se lève sur Lyon
    await scene('r_fin'); for (let i = 0; i < 60 && nuit < HEURES.aube - 0.004; i++) await new Promise((r) => setTimeout(r, 250)); await new Promise((r) => setTimeout(r, 3500));
    const neuf = S().r !== 3 && !S().rFois; S().r = 3; S().rFois = (S().rFois ?? 0) + 1; const bilan = `${T('Habitants à l’abri', 'Villagers safe')} ${M.sauves || S().rSauves || HABITANTS}/${HABITANTS} · ${M.coups ? T(`la Cloche a sonné ${M.coups} fois`, `the Bell rang ${M.coups} times`) : T('la Cloche est intacte', 'the Bell is untouched')}`;
    S().rSauves = Math.max(S().rSauves ?? 0, M.sauves); garder();
    if (neuf) apiFetch('/quests/rempart', { method: 'POST', body: '{}' }).then((o) => { if (o.xpGain) { ctx.gagnerXp?.(o.xp); ctx.notify?.(`⭐ +${o.xpGain} XP`, 4000); } }).catch(() => {});
    await carton(bilan, T('Acte I — Le dernier rempart : Lyon est debout', 'Act I — The last rampart: Lyon still stands')); quitter();
    ctx.notify?.(T('🎖️ Le général t’attend en bas, quand tu voudras.', '🎖️ The general is waiting below, whenever you like.'), 6000);
  }
  function quitter() { phase = null; pret = false; ciel.finir(); vider(); heure(null); ctx.repriseMission = null; fort.portes.portail.libre(); fort.alarme(false); fort.ecran.titre = 'VEILLE'; fort.ecran.lignes = []; montre(); }

  const tick = (dt) => {
    const q = pos(); if (!q) return;
    if (nuit !== null) { const v = phase === 'aube' ? 0.0034 : phase === 'vagues' ? 0.0006 : 0.03; nuit += Math.max(-v * dt, Math.min(v * dt, vise - nuit)); state.phaseImposee = ((nuit % 1) + 1) % 1; }
    for (const o of plumes) if (o.t < 1) { o.t += dt * 3.5; o.s.visible = o.t < 1; o.s.scale.setScalar(0.35 + o.t * 0.9); o.s.material.opacity = 1 - o.t; }
    lPoste.visible = pret && phase === 'ciel'; if (lPoste.visible) lPoste.scale.setScalar(1.1 + 0.25 * Math.sin(performance.now() / 260));
    if (phase === 'vagues' || phase === 'rentre' || phase === 'ferme') { courir(dt); marcher(dt); }
    if (phase === 'vagues') tenir(dt); else if (phase === 'rentre' && q.x > -368.5 && q.x < -300 && fort.dedans) fermer();
    if (phase === 'ferme' && q.x > -374 && fort.portes.portail.k < 0.1) for (const z of Z) if (z.actif && z.g.position.x > -374.5 && dansTunnel(z.g.position.x, z.g.position.z)) z.g.position.x = -377;
    if (phase === 'ciel' && Z.some((z) => z.actif) && q.y < YA - 6) for (const z of Z) ranger(z); // (dehors, plus personne ne regarde)
    // parti trop loin : la nuit se lève, on reprendra au dernier palier
    if (phase && phase !== 'aube' && Math.hypot(q.x + 290, q.z - CZ) > 420) { ctx.notify?.(T('🛡️ Tu t’éloignes du fort : la mission t’attendra.', '🛡️ You are leaving the fort: the mission will wait.'), 5000); quitter(); }
  };
  ctx.updatables.push(tick);

  return {
    get phase() { return phase; }, M, Z, hab, ciel, defendre, quitter, tick,
    // ce que chacun dit pendant l'acte ; false = rien de spécial, causette libre
    async parler(id) {
      const r = S().r ?? 0;
      if (id === 'brindas') {
        if (r === 0) { await scene('r_brief', (i) => { if (i === 0) { veilleuse(); fort.ecran.titre = 'MARCHEURS'; fort.ecran.lignes = ['cap : LYON', 'par le Mont Thou', 'habitants : 9']; } }); S().r = 1; heure(HEURES.portail, true); garder(); return true; }
        if (r === 1 || r === 2) { await scene('r_relance'); return true; }
        if (r === 3 && !S().rVu) { await scene('r_apres'); S().rVu = 1; garder(); return true; }
      }
      if (id === 'mornant' && r === 1) { if (phase) return true; heure(HEURES.portail, true); await scene('r_portail'); defendre(); return true; }
      if (id === 'octave' && r === 2) { if (phase !== 'ciel') { if (phase) return true; phase = 'ciel'; heure(NUIT); } await scene('r_boule'); pret = true; montre(); return true; }
      return false;
    },
    signes: () => { const r = S().r ?? 0; return { brindas: r === 0 || (r === 3 && !S().rVu) ? '❗' : null, mornant: r === 1 && !phase ? '❗' : null, octave: r === 2 && !pret && phase !== 'tir' ? '❗' : null }; },
    encart() {
      const r = S().r ?? 0, titre = T('Le dernier rempart', 'The last rampart'), L = (label, done = false) => ({ label, done });
      if (r === 0) return { icon: '🚨', title: titre, items: [L(T('Le général te demande', 'The general wants you'))], hint: T('salle de commandement', 'command room') };
      if (phase === 'vagues') return { icon: '🚨', title: titre, items: [L(`${T('Habitants à l’abri', 'Villagers safe')} : ${M.sauves}/${HABITANTS}`, M.sauves + M.touches >= HABITANTS), ...(M.touches ? [L(`${T('Chez le docteur', 'With the doctor')} : ${M.touches}`)] : []), L(`${T('Marcheurs endormis', 'Walkers asleep')} : ${M.endormis}`)], hint: T('protège ceux qui courent (🏃), deux fléchettes par marcheur, une seule dans la tête', 'protect the runners (🏃), two darts per walker, only one to the head') };
      if (phase === 'rentre') return { icon: '🚨', title: titre, items: [L(T('Rentre dans le fort !', 'Get inside the fort!'))], hint: T('passe le portail', 'through the gate') };
      if (phase === 'ferme') return { icon: '🚨', title: titre, items: [L(T('Tout le monde est à l’abri', 'Everyone is safe'), true)], hint: T('écoute la radio', 'listen to the radio') };
      if (r === 1) return { icon: '🚨', title: titre, items: [L(T('Rejoindre Mornant au portail', 'Join Mornant at the gate'))], hint: T('galerie, monte-charge, poste de garde', 'gallery, lift, guard post') };
      if (r === 2 && phase !== 'tir' && phase !== 'aube') return { icon: '🚨', title: titre, items: [L(pret ? T('Prendre le poste, sur le balcon', 'Man the post, on the balcony') : T('Rejoindre Octave dans la boule', 'Join Octave in the ball'))], hint: pret ? T('la lueur verte, face à Lyon', 'the green glow, facing Lyon') : T('monte-charge, galerie, ascenseur de verre', 'lift, gallery, glass lift') };
      return null;
    },
  };
}
