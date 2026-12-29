// L'ARGENT ET LES PATROUILLES (29/12/2026, demande de Polo), côté joueur : le solde près du niveau, ce qui vient d'être
// gagné, la banque (téléphone, menu), et les patrouilles payées au départ de Bron. Le serveur compte, valide et paie :
// server/src/argent.js, server/src/patrouilles.js ; règles : shared/argent.js. Vitrine de l'armurière : ui/armurerie.js.
import * as THREE from 'three';
import '../ui/argent.css';
import { state, apiFetch } from '../state.js';
import * as net from '../net.js';
import { EN } from '../i18n.js';
import { audio } from '../audio.js';
import { ouvrirChoix } from '../ui/choix.js';
import { BRON, GRADES, RDV, TYPES, accessoires, euros, prochainRdv, rdvEnCours, soldePatrouille } from '../../../shared/argent.js';
import { CAP, PLACES, Y as Y_BRON } from '../../../shared/bron.js';
import { sentinelle } from './sentinelles.js';

const T = (f, e) => (EN ? e : f), heure = (t) => new Date(t).toLocaleTimeString(EN ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' });
export function createArgent(ctx, { weapon, camera, notify, confetti }) {
  const A = { vols: 0, grade: 0, livre: [] }; let M = null, dit = 0, rappel = 0;
  const xp = document.querySelector('#hud-xp'), el = document.createElement('span'); el.id = 'hud-argent'; el.dataset.noi18n = ''; xp?.append(el);
  const poser = (n) => { if (!Number.isFinite(n)) return; state.argent = n; el.textContent = euros(n, EN); };
  function gagne(a, pourquoi) { if (!a?.gain) return; poser(a.solde); el.classList.remove('plus'); void el.offsetWidth; el.classList.add('plus'); notify?.(`💶 +${euros(a.gain, EN)}${pourquoi ? ` · ${pourquoi}` : ''}`, 5000); audio.argent?.(); }
  const equiper = () => weapon.setAchats(accessoires(state.inventory));
  async function lire() { if (!state.auth) return; try { const r = await apiFetch('/argent'); Object.assign(A, r); poser(r.solde); } catch { /* hors ligne */ } }
  // une course ou une mission payée : la réponse du serveur le dit (state.js, `apiFetch`)
  addEventListener('lyon:argent', (e) => { const a = e.detail; setTimeout(() => gagne(a, a.record ? (a.rang === 0 ? T('meilleur score de tous !', 'best score of all!') : T('record personnel', 'personal best')) : ''), 1300); });

  // ---------- la banque ----------
  const LIBELLE = { depart: ['Argent de poche', 'Pocket money'], mission: ['Mission de rue', 'Street mission'], course: ['Course', 'Race'], patrouille: ['Patrouille', 'Patrol'], achat: ['Armurerie', 'Gunsmith'] };
  function guider(type) { const p = PLACES[type === 'police' ? 'police' : 'mirage']; ctx.guide?.go({ x: p[0], z: p[1], label: T(...(type === 'police' ? ['L’hélicoptère de police, à Bron', 'The police helicopter, in Bron'] : ['Le Rafale, à Bron', 'The Rafale, in Bron'])) }); }
  async function ouvrir() {
    if (state.overlayOpen) return; await lire(); const g = GRADES[A.grade], s = GRADES[A.grade + 1], lyon = !ctx.ville && !!ctx.airport?.bron;
    ouvrirChoix({
      titre: `💶 ${euros(state.argent ?? 0, EN)}`, lecture: true, brut: true,
      texte: [T(`Grade : ${g.nom} · ${A.vols} patrouille${A.vols > 1 ? 's' : ''}`, `Rank: ${g.en} · ${A.vols} patrol${A.vols > 1 ? 's' : ''}`), s ? T(`Prochain grade : ${s.nom}, au niveau ${s.niveau} et après ${s.vols} patrouilles.`, `Next rank: ${s.en}, at level ${s.niveau} after ${s.vols} patrols.`) : '',
        T(`Prochain rendez-vous de patrouille : ${heure(prochainRdv(Date.now()))}. À l’heure dite : une fois et demie la solde, et plus encore à plusieurs.`, `Next patrol rendezvous: ${heure(prochainRdv(Date.now()))}. On time pays one and a half times, and more together.`),
        '', ...A.livre.slice(0, 4).map((l) => `${l.montant > 0 ? '+' : '−'}${euros(Math.abs(l.montant), EN)}  ${T(...(LIBELLE[l.motif.split(':')[0]] ?? ['', '']))}`)].filter((x, i, a) => x || a[i - 1]).join('\n'),
      options: [...(M ? [{ label: T('🛬 Abandonner la patrouille', '🛬 Abandon the patrol'), action: abandonner }] : lyon ? Object.entries(TYPES).map(([k, t]) => ({ label: `${t.emoji} ${T(t.nom, t.en)} · ${euros(soldePatrouille(k, A.grade), EN)}`, action: () => proposer(k) })) : []), ...(ctx.boutiquesVille?.armes ? [{ label: T('🎯 Aller à l’armurerie', '🎯 Go to the gunsmith'), action: () => { const b = ctx.boutiquesVille.armes; ctx.guide?.go({ x: b.x, z: b.z, label: T('À la Bonne Mire, armurerie', 'À la Bonne Mire, gunsmith') }); } }] : [])],
      annuler: T('Fermer', 'Close'),
    });
  }

  // ---------- une patrouille ----------
  function proposer(type) {
    if (type === 'chasse' && !state.inventory.includes('brevet-avion')) { notify?.(T('🎓 Pas de Rafale sans brevet : décolle d’abord un avion à hélice, juste à côté. L’hélicoptère de police, lui, est ouvert à tous.', '🎓 No Rafale without a licence: first take off in a propeller plane, right next to it. The police helicopter is open to everyone.'), 7000); return; }
    const t = TYPES[type], n = t.n[A.grade], r = rdvEnCours(Date.now()), solde = soldePatrouille(type, A.grade, { rdv: !!r });
    ouvrirChoix({ titre: `${t.emoji} ${T(t.nom, t.en)}`, lecture: true, brut: true,
      texte: type === 'chasse' ? T(`${n} points à survoler autour de Lyon, puis tu reviens te poser à Bron. En un seul morceau, l’avion.\nSolde : ${euros(solde)}.${r ? '\nTu es pile à l’heure du rendez-vous : une fois et demie la solde.' : `\nProchain rendez-vous à ${heure(prochainRdv(Date.now()))} : une fois et demie la solde.`}`, `Fly over ${n} points around Lyon, then land back in Bron. With the plane in one piece.\nPay: ${euros(solde, true)}.${r ? '\nYou’re right on time for the rendezvous: one and a half times the pay.' : `\nNext rendezvous at ${heure(prochainRdv(Date.now()))}: one and a half times the pay.`}`)
        : T(`${n} quartiers à surveiller : reste quelques secondes au-dessus de chacun, à moins de 300 mètres du sol, puis repose l’hélicoptère à Bron.\nLa nuit, allume ton phare.\nSolde : ${euros(solde)}.`, `${n} districts to watch: hover a few seconds over each, below 300 metres, then bring the helicopter back to Bron.\nAt night, switch on your spotlight.\nPay: ${euros(solde, true)}.`),
      options: [{ label: T('Je prends', 'I’ll take it'), action: () => commencer(type) }], annuler: T('Plus tard', 'Later') });
  }
  async function commencer(type) { try { recevoir(await apiFetch('/patrouille', { method: 'POST', body: JSON.stringify({ type }) })); const p = ctx.playerPos?.(), a = PLACES[type === 'police' ? 'police' : 'mirage']; if (p && Math.hypot(p.x - a[0], p.z - a[1]) > 60 && !ctx.pilote?.()) guider(type); audio.powerUp?.(); } catch (e) { notify?.(`🛬 ${e.status ? e.message : T('La tour ne répond pas.', 'The tower isn’t answering.')}`, 5000); } }
  const abandonner = () => { apiFetch('/patrouille', { method: 'POST', body: JSON.stringify({ stop: 1 }) }).catch(() => {}); };
  const hud = document.createElement('div'); hud.id = 'patrouille'; hud.dataset.noi18n = ''; hud.innerHTML = '<i>➤</i><div><span></span><small></small><u></u></div><button aria-label="Abandonner">✕</button>'; document.body.append(hud); hud.querySelector('button').onclick = () => ouvrirChoix({ titre: T('🛬 Abandonner la patrouille ?', '🛬 Abandon the patrol?'), texte: T('Elle ne sera pas payée.', 'You won’t get paid.'), options: [{ label: T('Oui, j’arrête', 'Yes, stop'), action: abandonner }], annuler: T('Je continue', 'Keep going') });
  const [fl, nom, dist, barre] = ['i', 'span', 'small', 'u'].map((q) => hud.querySelector(q));
  // le point : une colonne de lumière qui se voit de loin, plus un cercle à la portée du point
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); col.name = 'patrouille-colonne'; Object.assign(col.userData, { noCull: true, noTile: true, noShadow: true, repereJeu: true }); col.frustumCulled = false; col.visible = false; ctx.scene.add(col);
  const marque = { emoji: '🎯', color: '#ffc23d', hidden: true }; (ctx.mapMarks ??= []).push(marque);
  const cible = () => { if (!M) return null; const t = TYPES[M.type]; if (M.etat !== 'vol') return { nom: M.etat === 'depart' ? T('Décolle', 'Take off') : T('Rentre te poser à Bron', 'Land back in Bron'), x: BRON.x, z: BRON.z, r: 40, y: Y_BRON }; const l = t.lieux[M.L[M.i]]; return { nom: T(l.nom, l.en), x: l.x, z: l.z, r: t.r, y: Math.max(0, ctx.terrainHeight?.(l.x, l.z) ?? 0) }; };
  function placer() { const c = cible(); col.visible = !!c && M.etat !== 'depart'; marque.hidden = !c; if (!c) return; const h = M.type === 'chasse' ? 2600 : 420, r = M.etat === 'retour' ? 26 : M.type === 'chasse' ? 70 : 22; col.scale.set(r, h, r); col.position.set(c.x, c.y + h / 2, c.z); Object.assign(marque, { x: c.x, z: c.z, label: c.nom }); }
  function recevoir(m) {
    if (m.fini) { M = null; hud.classList.remove('on'); placer(); if (m.fini === 'gagne') { gagne(m, T(`patrouille payée${m.rdv ? ', à l’heure au rendez-vous' : ''}${m.ensemble ? ', et à plusieurs' : ''}`, `patrol paid${m.rdv ? ', on time' : ''}${m.ensemble ? ', together' : ''}`)); confetti?.(40); A.vols++; if (m.monte) { A.grade = m.grade; setTimeout(() => { notify?.(T(`🎖️ Tu passes ${GRADES[m.grade].nom} ! Tes patrouilles seront mieux payées.`, `🎖️ You’re now ${GRADES[m.grade].en}! Your patrols will pay more.`), 7000); audio.trophy?.(); }, 3200); } } else notify?.({ perdu: T('🛬 L’appareil est perdu : la patrouille n’est pas payée.', '🛬 The aircraft is lost: no pay for this patrol.'), temps: T('🛬 Trop long : la patrouille est annulée.', '🛬 Too slow: the patrol is cancelled.'), abandon: T('🛬 Patrouille abandonnée.', '🛬 Patrol abandoned.') }[m.fini], 6000); return; }
    const avant = M, neuf = !M; M = m; hud.classList.add('on'); placer();
    if (!neuf && avant && (m.i > avant.i || (m.etat !== avant.etat && m.etat === 'retour'))) { audio.cristal?.(0.5); notify?.(m.etat === 'retour' ? T('✅ Tour terminé. Ramène-le entier à Bron.', '✅ Round complete. Bring it back to Bron in one piece.') : T(`✅ Secteur vu. Ensuite : ${cible().nom}.`, `✅ Sector clear. Next: ${cible().nom}.`), 4500); }
  }
  net.on('pat', recevoir);
  const dir = new THREE.Vector3();
  ctx.updatables.push(() => {
    if (!M) return; const now = performance.now(); if (now - dit < 90) return; dit = now; const c = cible(), p = ctx.playerPos?.(); if (!c || !p) return; const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz);
    camera.getWorldDirection(dir); const rel = Math.atan2(dx, -dz) - Math.atan2(dir.x, -dir.z); fl.style.transform = `rotate(${((rel * 180) / Math.PI - 90).toFixed(0)}deg)`; const reste = Math.max(0, Math.round((M.fin - Date.now()) / 60000));
    nom.textContent = M.etat === 'vol' ? `${M.i + 1}/${M.L.length} · ${c.nom}` : c.nom; const t = TYPES[M.type], dessus = M.etat === 'vol' && t.tenir && d < t.r;
    dist.textContent = dessus ? T('Reste au-dessus…', 'Hold here…') : `${d > 950 ? `${(d / 1000).toFixed(1).replace('.', EN ? '.' : ',')} km` : `${Math.round(d / 10) * 10} m`} · ${reste} min · ${euros(M.prime, EN)}`; barre.style.setProperty('--k', `${M.etat === 'vol' && t.tenir ? Math.min(100, (M.k / t.tenir) * 100) : ((M.etat === 'retour' ? M.L.length : M.i) / M.L.length) * 100}%`);
    col.material.opacity = 0.17 + 0.07 * Math.sin(now * 0.004);
  });
  // rappel du rendez-vous, pour qui a déjà volé : une fois, cinq minutes avant
  setInterval(() => { if (!A.vols || M || ctx.ville || ctx.inHiFi || ctx.dansCoco) return; const r = prochainRdv(Date.now()), d = r - Date.now(); if (d < 5 * 60000 && d > 60000 && rappel !== r) { rappel = r; notify?.(T(`🎖️ Rendez-vous de patrouille à ${heure(r)}, à Bron : une fois et demie la solde.`, `🎖️ Patrol rendezvous at ${heure(r)} in Bron: one and a half times the pay.`), 6000); } }, 30000);

  // ---------- à Bron : le pilote au pied du Rafale, l'agent près de l'hélicoptère ----------
  if (ctx.airport?.bron) {
    const pres = ([x, z], av, co) => { const c = Math.cos(CAP.est), s = Math.sin(CAP.est); return { x: x - s * av + c * co, z: z - c * av - s * co }; };
    const it = (q, qui, type) => ctx.interactables.push({ x: q.x, z: q.z, y: Y_BRON + 1.4, r: 2.4, label: T(`E — Parler ${qui[0]}`, `E — Talk to ${qui[1]}`), when: () => !state.overlayOpen, action: () => (M ? ouvrir() : lire().then(() => proposer(type))) });
    it(pres(PLACES.mirage, 5.6, -3.4), ['au pilote : patrouille de chasse', 'the pilot: fighter patrol'], 'chasse');
    const q = pres(PLACES.police, 5.2, -4.4); sentinelle(ctx, { nom: 'agent-de-bron', avatar: 'police_female_q1', ...q, y: Y_BRON, cap: CAP.est + 2.6, look: { shirt: 0x20304f, pants: 0x20304f, hair: 0x2a2320, style: 'casquette', veste: false } }); it(q, ['à l’agent : patrouille de police', 'the officer: police patrol'], 'police');
  }
  addEventListener('lyon:banque', ouvrir); equiper(); lire(); if (state.auth) setTimeout(lire, 4000);
  return ctx.argent = { ouvrir, proposer, commencer, abandonner, poser, lire, equiper, get mission() { return M; }, get etat() { return A; }, get solde() { return state.argent ?? 0; } };
}
