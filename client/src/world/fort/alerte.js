// L'ALERTE ROUGE (29/12/2026, demande de Polo) : on abat un militaire du fort → lumières rouges et gyrophares qui
// balaient toutes les salles, sirène, mur-écran, et la garde qui sort en armes, vague après vague. Règles, points d'arrivée
// et textes : alerteRegles.js ; corps, armes et marche : ceux de la riposte lyonnaise (../riposteHommes.js). Tout est local.
// L'histoire passe avant : pendant une scène, une mission ou une alerte écrite, on ne blesse personne et rien ne part ;
// pendant l'alerte rouge, les six personnages se mettent à couvert et ne parlent plus, puis tout reprend comme avant.
//   ctx.fort.rouge : delit(), lancer(), finir(), mort(par), actif, etat (bancs)
import * as THREE from 'three';
import * as P from './plan.js';
import * as R from './alerteRegles.js';
import { chance, choisirAbri, creerBourse } from '../../../../shared/riposte.js';
import { creerHomme, creerTerrain } from '../riposteHommes.js';
import { avatarsEnabled } from '../avatars.js';
import { detail } from '../../render/detail.js';
import { audio } from '../../audio.js';
import { state } from '../../state.js';
import { tenue } from '../../tenues.js';
import { EN } from '../../i18n.js';
import { sousTitre } from './textes.js';
import '../../ui/alerte.css';

const T2 = (l) => l[EN ? 1 : 0], au = (L) => L[Math.floor(Math.random() * L.length)], NOM = T2(R.NOM_GARDE);
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _b = new THREE.Vector3();
const PASSAGES = new Set(['sas', 'commande', 'labo', 'infirmerie', 'mess', 'chambree', 'hangar', 'monteBas', 'monteHaut']); // (ni le silo, ni les sorties)

export function creerAlerte(ctx, fort, gens) {
  const G = new THREE.Group(); G.name = 'fort-garde'; Object.assign(G.userData, { dansInterieur: true, noCull: true, noTile: true, noShadow: true }); ctx.scene.add(G);
  const bas = !avatarsEnabled(), palier = bas ? 'bas' : detail.level === 'eleve' ? 'eleve' : 'moyen', A = R.creerAlerteRouge(R.EFFECTIFS[palier]), F = R.creerFautes(), B = creerBourse(), hommes = [];
  const outils = () => ctx.combat; // { controls, weapon, net, ui } : main.js
  const monde = (x, y, z) => ctx.dehors?.(x, y, z) ?? [x, y, z], pos = () => ctx.playerPos?.();
  let age = 0, avant = null, envoi = null, niveau = null, tArr = 0, tAbri = 0, tCri = 0, tHaut = 0, tSync = 0, tCam = 0, vu = true, ici = null, rouge = 0, fini = 0, chez = new THREE.Vector3(), notre = false, souffleur = false;
  const vus = { x: 0, y: 0, z: 0 };

  // ---------- où l'on marche : les volumes du fort, au niveau du joueur ; les portes s'ouvrent devant la garde
  const dans = (x, z) => { const s = P.salleA(x, chez.y + 0.1, z, fort.e); if (!s) return x > -392 && x < -375 && Math.abs(z - P.CZ) < 10 && chez.y > P.YA - 2; if (s.id === 'verre' || s.id === 'ronde') return false; return Math.abs(P.solDe(s, x, z, fort.e) - chez.y) < (s.puits ? 1.2 : 7); };
  const T = creerTerrain(ctx, { dans, passe: (c) => !!c.porte && PASSAGES.has(c.porte) });
  const passe = (p) => A.en && PASSAGES.has(p.id) && hommes.some((H) => H.vivant && Math.abs(H.h.group.position.y - p.y) < 3 && Math.hypot(H.h.group.position.x - p.x, H.h.group.position.z - p.z) < 4.6);

  const ligne = (x, y, z, X, Y, Z) => { const a = monde(x, y, z), b = monde(X, Y, Z); _o.set(...a); _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); if (L < 1.2) return true; return (ctx.worldHit?.(_o, _d.divideScalar(L), L) ?? Infinity) >= L - 0.7; };
  const haut = () => (outils()?.controls.crouched ? 0.95 : 1.45), voit = (x, y, z, p) => ligne(x, y, z, p.x, p.y + haut(), p.z);

  // ---------- a-t-on le droit ?
  const occupe = () => { const h = fort.histoire; return !R.permise({ scene: h?.enScene(), mission: h?.acte1?.phase || h?.acte2?.occupe || ctx.repriseMission, tournage: state.tournage, photo: state.photoMode, sobre: tenue().sobre, sanctuaire: state.sanctuary, alerteHistoire: !notre && fort.alerte > 0 }); };

  // ---------- ceux du fort : on peut les toucher
  const cibles = new Map(); // corps → { o, soldat }
  const force = (hit) => (hit?.dmg ? hit.dmg : hit?.jetpack ? 9 : hit?.aircraft ? 32 : outils()?.weapon.damageAt?.(hit?.distance ?? 8) ?? 20);
  const marquer = (tete = false, fin = false) => { const o = outils(); if (fin) audio.kill?.(tete); else audio.hitmarker?.(tete); o?.ui.hitmarker(tete, fin); };
  const teteDe = (hit, y, k = 1.45) => { if (!hit?.point) return false; const q = ctx.ici?.(hit.point.x, hit.point.y, hit.point.z) ?? [0, hit.point.y, 0]; return q[1] > y + k; };
  function touche(o, soldat, hit) {
    if (occupe() || o.hors) return;
    const g = o.groupe, tete = teteDe(hit, g.position.y, o.posture === 'assis' ? 1.05 : 1.45), p = pos();
    marquer(tete); o.corps.setHitFx?.(1); setTimeout(() => o.corps.setHitFx?.(0), 130);
    if (!soldat) { if (F.touche(age)) lancer(); return; } // (ceux de l'histoire encaissent : on a besoin d'eux)
    o.pv = (o.pv ?? R.PV_FIGURANT) - force(hit) * (tete ? 2 : 1);
    if (o.pv > 0) { if (F.touche(age)) lancer(); return; }
    abattreFigurant(o, g.position.x - p.x, g.position.z - p.z); marquer(tete, true); F.touche(age, true); lancer();
  }
  function abattreFigurant(o, dx, dz) { const l = Math.hypot(dx, dz) || 1, g = o.groupe; o.hors = true; o.t = 0; g.userData.crouch = false; g.userData.allure = 0; g.userData.clip = null; o.rag = Boolean(o.corps.ragdollStart?.(dx / l, dz / l)); }
  function synchroniser() { // on ne tire que sur ce qu'on peut voir : salle dessinée, debout
    const S = ctx.shootables; if (!S) return; const vifs = new Set();
    const ajouter = (o, soldat, piece) => { if (o.hors || !fort.salle || !fort.pieces[piece]?.g.visible) return; const c = o.corps; if (!c.hitMeshes) return; vifs.add(c); if (cibles.has(c)) return; cibles.set(c, o); for (const m of c.hitMeshes) { m.userData.onHit = (hit) => touche(o, soldat, hit); S.push(m); } };
    for (const o of gens.soldats) ajouter(o, true, o.piece); for (const o of Object.values(gens.gens)) ajouter(o, false, o.P.piece);
    for (const c of [...cibles.keys()]) if (!vifs.has(c)) { cibles.delete(c); for (const m of c.hitMeshes) { const i = S.indexOf(m); if (i >= 0) S.splice(i, 1); } }
  }
  function figurants(dt, p) {
    for (const o of gens.soldats) {
      const g = o.groupe; if (!o.hors) { if (o.posture !== 'assis') g.userData.crouch = A.en; continue; }
      o.t += dt; if (o.rag && o.t < 3) o.corps.ragdollStep(Math.min(0.1, dt), o.ou[1]); else if (!o.rag && o.t < 0.5) g.rotation.x = -Math.PI * o.t;
      if (o.t > 9) g.visible = false; // la relève : après l'alerte, et sans témoin
      if (!A.en && o.t > 40 && Math.hypot(o.ou[0] - p.x, o.ou[2] - p.z, (o.ou[1] - p.y) * 2) > 22 && !ligne(p.x, p.y + 1.6, p.z, o.ou[0], o.ou[1] + 1.4, o.ou[2])) { o.corps.ragdollStop?.(); o.rag = false; g.position.set(...o.ou.slice(0, 3)); g.rotation.set(0, o.ou[3], 0); g.userData.baseY = o.ou[1]; g.visible = true; o.hors = false; o.pv = R.PV_FIGURANT; }
    }
    for (const o of Object.values(gens.gens)) o.groupe.userData.crouch = A.en;
  }

  // ---------- la sirène, les lumières, l'écran
  function decor(on) {
    if (on) { avant = { titre: fort.ecran.titre, lignes: fort.ecran.lignes, image: fort.ecran.image }; notre = true; fort.alarme(true); fort.ecran.image = null; fort.ecran.titre = EN ? 'RED ALERT' : 'ALERTE ROUGE'; ecran(); }
    else if (notre) { notre = false; fort.alarme(false); if (avant) Object.assign(fort.ecran, avant); avant = null; }
  }
  const ecran = () => { fort.ecran.lignes = EN ? ['armed intruder', `last seen: ${fort.salle?.nom ?? '—'}`, `garrison down: ${A.abattus}`] : ['intrus armé', `vu : ${fort.salle?.nom ?? '—'}`, `garde à terre : ${A.abattus}`]; };
  const hud = document.createElement('div'); hud.id = 'alerte-hud'; hud.dataset.noi18n = ''; hud.innerHTML = '<i></i><b></b><span></span>'; document.body.append(hud); let affiche = '';
  function peindre() {
    const c = !A.en ? '' : `${A.cache > 1.5 ? 1 : 0}|${A.abattus}|${Math.round(A.cache)}`; if (c === affiche) return; affiche = c; hud.classList.toggle('on', A.en); if (!A.en) return; hud.classList.toggle('cherche', A.cache > 1.5);
    hud.children[1].textContent = EN ? 'RED ALERT' : 'ALERTE ROUGE'; hud.children[2].textContent = A.cache > 1.5 ? (EN ? `they’re losing you · ${Math.ceil(R.SEMEE - A.cache)} s` : `ils te cherchent · ${Math.ceil(R.SEMEE - A.cache)} s`) : (EN ? `garrison ${A.abattus}/${A.total}` : `garde ${A.abattus}/${A.total}`);
  }

  // ---------- début, fin
  function lancer() {
    if (A.en || !outils() || !fort.salle || occupe() || state.killcam) return false;
    const p = pos(); chez.copy(p); niveau = R.niveauDe(p.y); T.oublier(); A.lancer(); B.vider(); F.zero(); fini = 0; tHaut = 2.2; tCri = 6; tArr = 0; vu = true; Object.assign(vus, { x: p.x, y: p.y, z: p.z }); decor(true);
    outils().ui.toast(T2(R.DEBUT), 6000); navigator.vibrate?.([60, 50, 60]);
    if (!souffleur) { souffleur = true; const m = ctx.monde ?? ctx, f = m.onRocketExplosion; m.onRocketExplosion = (q) => { f?.(q); const l = ctx.ici?.(q.x, q.y, q.z) ?? [q.x, q.y, q.z]; souffle(l, 6.5, 190); }; } // (mes roquettes)
    return true;
  }
  function finir(quoi = null) {
    if (!A.en) return; A.arreter(); B.vider(); decor(false); for (const H of hommes) if (H.vivant) { H.etat = 'part'; H.vise = false; H.fuit = 0; H.h.group.userData.crouch = false; }
    if (quoi) outils()?.ui.toast(T2(R.FINS[quoi]), 6500); if (quoi === 'vaincue') audio.trophy?.(); sousTitre('', '', 0); peindre();
  }
  // une alarme de l'histoire part pendant la nôtre : la sienne reste, la garde rentre
  fort.sur('alarme', () => { if (A.en && !notre) finir(); });

  // ---------- la garde
  const vivants = () => hommes.filter((H) => H.vivant && H.etat !== 'part').length;
  function prendre() {
    let H = hommes.find((h) => h.etat === 'libre' && !h.h.group.visible);
    if (!H) { if (hommes.length >= A.corps + 3) { H = hommes.find((h) => h.etat === 'tombe' && h.t > 3.5) ?? null; if (!H) return null; H.cacher(); } else { H = creerHomme(ctx, T, 'fantassin', { onTouche: blesser, parent: G }); hommes.push(H); } }
    return Object.assign(H, { pv: R.PV_SOLDAT, abri: null, att: 0, vu: false, tVu: 0, tV: 0, bloque: 0, pietine: 0, tPas: 0, px: 1e9, coin: null, tCoin: 0, fuit: 0, but: null, cad: 0, perdu: 0 });
  }
  function blesser(H, hit) {
    if (!H.vivant) return; const g = H.h.group.position, tete = teteDe(hit, g.y, H.h.group.userData.crouch ? 1.05 : 1.45); H.pv -= force(hit) * (tete ? 2 : 1); H.eclat = 1; if (!hit?.souffle) marquer(tete); if (H.etat === 'part') return;
    if (H.pv <= 0) { const p = pos(); abattre(H, g.x - p.x, g.z - p.z, tete); } else if (H.etat === 'tire' && Math.random() < 0.45) { H.etat = 'choix'; H.att = 0.3; }
  }
  function abattre(H, dx, dz, tete = false) { H.tomber(dx, dz); if (A.en) A.abattu(); marquer(tete, true); ecran(); }
  function souffle([x, y, z], r, dmg) { if (!A.en) return; for (const H of hommes) { if (!H.vivant || !H.h.group.visible) continue; const g = H.h.group.position, d = Math.hypot(g.x - x, g.y + 0.8 - y, g.z - z); if (d < r) blesser(H, { dmg: dmg * (1 - 0.7 * d / r), souffle: true }); } }
  const cachee = (p) => { ctx.camera.getWorldDirection(_d); const fx = _d.x, fz = _d.z, n = Math.hypot(fx, fz) || 1; return (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; if (d > 16 && (dx * fx + dz * fz) / (d * n) < 0.1) return true; return !ligne(p.x, p.y + 1.6, p.z, x, T.sol(x, z, p.y) + 1.4, z); }; };
  let L = [], tL = 0;
  function arriver(p) {
    if (!niveau) return false; if (!L.length || (tL -= 1) <= 0) { L = R.choisirArrivees(niveau, { x: p.x, z: p.z, salle: fort.salle?.id }, { cachee: cachee(p), chemin: (x, z) => T.loin(x, z, p.x, p.z) }).slice(0, 5); tL = 5; }
    const q = L.shift(); if (!q) return false; let { x, z } = q; for (let i = 0; i < 8; i++) { const a = i * 2.4, r = i * 0.35, X = q.x + Math.sin(a) * r, Z = q.z + Math.cos(a) * r, y = T.sol(X, Z, p.y); if (!T.mur(X, Z, y, 0.4) && !hommes.some((h) => h.vivant && Math.hypot(h.h.group.position.x - X, h.h.group.position.z - Z) < 0.8)) { x = X; z = Z; break; } if (i === 7) return false; }
    if (!cachee(p)(x, z)) return false; const H = prendre(); if (!H) return false;
    H.placer(x, z, p.y, Math.atan2(x - p.x, z - p.z)); H.armer(R.armeDeSoldat(H.no)); H.etat = 'choix'; A.entre(); L.push(q); return true;
  }
  const RONDS = [2.6, 4.6, 7.2, 10.5];
  function abri(H, p) {
    const g = H.h.group.position, y0 = g.y, Q = []; for (const r of RONDS) for (let i = 0; i < 8; i++) { const a = i * 0.785 + r, x = g.x + Math.sin(a) * r, z = g.z + Math.cos(a) * r; if (Math.hypot(x - p.x, z - p.z) < 6 || T.mur(x, z, y0, 0.4)) continue; Q.push([x, z]); }
    const yp = p.y + haut(), sol = (q) => T.sol(q[0], q[1], y0);
    return choisirAbri(Q, [g.x, g.z], [p.x, p.z], { pris: hommes.filter((h) => h !== H && h.vivant && h.abri).map((h) => [h.abri.x, h.abri.z]), cache: (q) => Math.abs(sol(q) - y0) < 1.2 && !ligne(q[0], sol(q) + 0.8, q[1], p.x, yp, p.z), depuis: (q) => { const y = sol(q) + 1.5; if (ligne(q[0], y, q[1], p.x, yp, p.z)) return q; const dx = p.x - q[0], dz = p.z - q[1], l = Math.hypot(dx, dz) || 1; for (const s of [1.2, -1.2]) { const o = [q[0] - dz / l * s, q[1] + dx / l * s]; if (!T.mur(o[0], o[1], y0, 0.36) && ligne(o[0], y, o[1], p.x, yp, p.z)) return o; } return null; } });
  }
  function feu(H, p, dt) {
    const W = R.ARMES[H.arme], o = outils(); if ((H.cad -= dt) > 0 || !H.vise) return; H.cad = W.cadence * (0.85 + Math.random() * 0.4); H.balles--; H.feu(); if (!H.bouche(_b)) return;
    const g = H.h.group.position, d = Math.hypot(g.x - p.x, g.z - p.z), c = o.controls, J = { vitesse: c.speed?.() ?? 0, accroupi: !!c.crouched, auVolant: !!ctx.drivenCar?.() }, ok = H.vu && Math.random() < chance(W, d, J), e = ok ? 0.12 : 0.5 + d * 0.03, v = monde(p.x, p.y, p.z);
    o.weapon.fx.spawnTracer(_b.toArray(), [v[0] + (Math.random() - 0.5) * 2 * e, v[1] + 1.05 + (Math.random() - 0.3) * e, v[2] + (Math.random() - 0.5) * 2 * e]); audio.shotOf?.(H.arme, Math.max(0.05, (1 - d / 120) ** 1.6 * 0.6));
    if (ok) { o.ui.contact?.(g.x - p.x, g.z - p.z, c.yaw); if (B.prendre(W.dmg, age, Math.min(5, 1 + A.vague))) { o.ui.damageFlash(); navigator.vibrate?.(20); } }
  }
  const crier = (H) => { if (tCri > 0 || H.h.group.position.distanceTo(chez) > 32) return; tCri = 7 + Math.random() * 6; const l = T2(au(R.CRIS)); sousTitre(EN ? 'A guard' : 'Un fantassin', l, 1500 + l.length * 50, '#ffb0a0'); H.h.talk?.(true); setTimeout(() => H.h.talk?.(false), 1500); };
  function agir(H, dt, p, tirent) {
    const g = H.h.group, q = g.position, d = Math.hypot(q.x - p.x, q.z - p.z), W = R.ARMES[H.arme]; H.att -= dt; g.userData.crouch = false;
    if ((H.tVu -= dt) <= 0) { H.tVu = 0.2 + Math.random() * 0.15; H.vu = d < 75 && Math.abs(q.y - p.y) < 9 && voit(q.x, q.y + 1.5, q.z, p); }
    const v = ctx.drivenCar?.(); if (v && Math.hypot(v.vx ?? 0, v.vz ?? 0) > 5 && d < 2.4) { abattre(H, q.x - p.x, q.z - p.z); return; } // (percuté)
    if (Math.abs(q.y - p.y) > 14 || H.bloque > 6) { H.cacher(); A.reste++; A.sortis--; return; } // (resté à l'autre étage, ou coincé : un autre viendra)
    if (H.etat === 'tire') {
      H.vise = true; H.tourner(p.x, p.z, dt, 14); if (H.att > 0) return; if (H.balles > 0 && H.vu) { feu(H, p, dt); return; } H.vise = false; H.att = 0.5 + Math.random() * 0.9; H.etat = H.abri ? 'abri' : 'choix'; return;
    }
    if (H.etat === 'abri') { // accroupi, puis il ressort tirer
      g.userData.crouch = true; H.tourner(p.x, p.z, dt); if (!H.abri) { H.etat = 'choix'; return; } if (H.aller(H.abri.x, H.abri.z, 2.4, dt) > 0.5) g.userData.crouch = false; if (H.att > 0) return;
      H.abri.tenu = (H.abri.tenu ?? 0) + 1; if (H.abri.tenu > 3 || d < 5 || d > 45 || tirent >= R.TIREURS) { H.abri = null; H.etat = 'choix'; return; } H.etat = 'sort'; H.att = 1.5; return;
    }
    if (H.etat === 'sort') { const a = H.abri; if (!a) { H.etat = 'choix'; return; } const r = a.bas ? 0 : H.aller(a.tx, a.tz, 3, dt); H.tourner(p.x, p.z, dt, 14); H.vise = true; if (r < 0.35 || H.att <= 0) { if (H.vu) rafale(H, W, 0.15); else { H.abri = null; H.etat = 'choix'; H.vise = false; } } return; }
    if (H.etat === 'court') { const r = H.aller(H.abri.x, H.abri.z, 5, dt); if (r < 0.35) { H.etat = 'abri'; H.att = 0.4 + Math.random() * 0.8; } else if (H.t > 6 || H.bloque > 1) { H.abri = null; H.etat = 'choix'; } return; }
    // choix : aller le chercher, se placer, tirer
    H.vise = false; if (H.vu) { H.coin = null; if (d < 34 && H.att <= 0) { if (tirent < R.TIREURS && Math.random() < 0.72) { rafale(H, W, 0.35); crier(H); return; } if (tAbri <= 0) { tAbri = 0.12; const a = abri(H, p); if (a) { H.abri = a; H.etat = 'court'; H.t = 0; return; } } H.att = 0.25; } if (d > 9 + (H.no % 4) * 3) H.aller(p.x, p.z, d > 26 ? 5.2 : 3.2, dt); else H.tourner(p.x, p.z, dt); return; }
    const r = Math.hypot(vus.x - q.x, vus.z - q.z); if (r > 3 && !H.coin) { H.aller(vus.x, vus.z, 5.2, dt); return; }
    if (!H.coin || (H.tCoin -= dt) <= 0) { H.tCoin = 4 + Math.random() * 3; for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, k = 3 + Math.random() * 12, x = vus.x + Math.sin(a) * k, z = vus.z + Math.cos(a) * k; if (!T.mur(x, z, q.y, 0.4) && T.droit(q.x, q.z, x, z)) { H.coin = [x, z]; break; } } H.coin ??= [vus.x, vus.z]; if (r > 24) H.coin = null; }
    if (H.coin && H.aller(H.coin[0], H.coin[1], 2.8, dt) < 0.6) g.rotation.y += Math.sin(age * 1.4 + H.no) * dt * 1.2;
  }
  const rafale = (H, W, att) => { H.etat = 'tire'; H.balles = W.rafale[0] + Math.floor(Math.random() * (W.rafale[1] - W.rafale[0] + 1)); H.att = att; };
  function partir(H, dt, p) { // fin d'alerte : l'arme basse, ils rentrent par où ils sont venus
    const g = H.h.group, q = g.position; H.vise = false; H.fuit += dt; const S = R.ARRIVEES[R.niveauDe(q.y)] ?? []; if (!H.but) { let m = 1e9; for (const [, x, z] of S) { const d = Math.hypot(x - q.x, z - q.z) - 0.6 * Math.hypot(x - p.x, z - p.z); if (d < m) { m = d; H.but = [x, z]; } } }
    const r = H.but ? H.aller(H.but[0], H.but[1], 2.6, dt) : 0; if (r < 1 || H.fuit > 2) { if ((H.fuit > 2 && cachee(p)(q.x, q.z)) || H.fuit > 30 || Math.abs(q.y - p.y) > 12) H.cacher(); }
  }
  function ecarter() { for (let i = 0; i < hommes.length; i++) for (let j = i + 1; j < hommes.length; j++) { const a = hommes[i], b = hommes[j]; if (!a.vivant || !b.vivant) continue; const p = a.h.group.position, q = b.h.group.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 0.75 || d < 1e-4 || Math.abs(p.y - q.y) > 1) continue; const k = (0.75 - d) * 0.25 / d; if (!T.mur(q.x + dx * k, q.z + dz * k, q.y)) { q.x += dx * k; q.z += dz * k; } if (!T.mur(p.x - dx * k, p.z - dz * k, p.y)) { p.x -= dx * k; p.z -= dz * k; } } }

  // ---------- chaque image
  function maj(dt) {
    dt = Math.min(dt, 0.1); age += dt; const p = pos(); if (!p) return; if ((tSync -= dt) <= 0) { tSync = 0.35; if (fort.salle || cibles.size) synchroniser(); }
    if (gens.soldats.length && (A.en || ici !== A.en || gens.soldats.some((o) => o.hors))) figurants(dt, p); ici = A.en;
    if (!A.en && !hommes.some((H) => H.h.group.visible)) return;
    chez.copy(p); T.image(p, A.en); tAbri -= dt; tCri -= dt;
    if (A.en) {
      if (occupe()) { finir(); return; }
      const n = R.niveauDe(p.y); if (n !== niveau) { niveau = n; T.oublier(); L = []; } const salle = fort.salle?.id;
      const oeil = !!fort.salle && !fort.salle.dehors && !R.SANS_CAMERA.has(salle); vu = hommes.some((H) => H.vivant && H.vu && H.etat !== 'part'); if (vu || (oeil && (tCam -= dt) <= 0)) { tCam = 3; Object.assign(vus, { x: p.x, y: p.y, z: p.z }); }
      const e = A.tic(dt, { vivants: vivants(), vu: vu || oeil, dedans: !!fort.salle }); if (e.fin) { finir(e.fin); return; }
      if (e.arrivent && (tArr -= dt) <= 0) tArr = arriver(p) ? 0.32 : 0.5;
      if (tHaut > 0 && (tHaut -= dt) <= 0) { const l = T2(R.HAUT_PARLEUR[Math.min(A.dit = (A.dit ?? -1) + 1, 2)]); sousTitre(EN ? 'Loudspeaker' : 'Haut-parleur', l, 2200 + l.length * 50, '#ff8a7a'); if (A.dit < 2) tHaut = 20; else A.dit = -1; }
    }
    let tirent = hommes.reduce((k, H) => k + (H.vivant && (H.etat === 'tire' || H.etat === 'sort') ? 1 : 0), 0);
    for (const H of hommes) { if (!H.h.group.visible) continue; if (H.vivant) { if (H.etat === 'part') partir(H, dt, p); else { const a = H.etat; agir(H, dt, p, tirent); if (H.etat === 'tire' && a !== 'tire' && a !== 'sort') tirent++; } } H.tic(dt); }
    ecarter(); const d = B.sortir(age); if (d && A.en) (envoi ?? ctx.netSend)?.({ t: 'ouch', dmg: d, by: NOM }); peindre();
  }
  ctx.updatables.push((dt) => { if (state.killcam) return; try { maj(dt); } catch (e) { console.warn('[riposte] fort', e?.stack ?? e); try { finir(); } catch { /* rien */ } } });

  return {
    lancer, finir, passe, hommes, T, regles: A, delit: () => lancer(),
    get actif() { return A.en; }, get sirene() { return notre; }, set envoi(f) { envoi = f; }, maj,
    /** le joueur est mort (main.js) : titre de l'écran si c'est la garde ; l'alerte tombe, la garde rentre */
    mort(par) { const en = A.en; finir(); if (!en || !R.NOM_GARDE.includes(par)) return null; const m = au(R.MORTS); return { titre: m[EN ? 2 : 0], sous: m[EN ? 3 : 1], qui: 'garde' }; },
    get etat() { const p = pos(); return { en: A.en, t: +A.t.toFixed(1), vague: A.vague, sortis: A.sortis, abattus: A.abattus, cache: +A.cache.toFixed(1), niveau, occupe: occupe(), hommes: hommes.filter((H) => H.h.group.visible).map((H) => `${H.etat}:${H.arme}:${Math.round(H.pv)}:${Math.round(H.h.group.position.distanceTo(p))}m${H.vu ? ':vu' : ''}`) }; },
  };
}
