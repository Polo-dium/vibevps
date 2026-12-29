// POLICE DE QUARTIER, côté client (28/12/2026, demande de Polo). Règles : shared/police-quartier.js ; le serveur
// décide (server/src/policeQuartier.js) ; répliques : shared/police-textes.js.
// - LA RONDE : le brigadier Moulin et la brigadière Tissot marchent sur les trottoirs autour du joueur, seulement
//   dans un quartier tenu par SON crew. Deux agents en tout, recyclés comme les passants.
// - L'ALERTE (`pol`) : s'ils sont là, ils se tournent et le disent en face ; sinon c'est la radio. Le pseudo n'est
//   que dans l'écrit. Repère 🚨 sur la carte 80 s, « Y aller » (6, ou le bouton) lance le GPS.
// - LE RENFORT (`polr`, `polt`, `polf`) : une deuxième paire court se placer devant l'agresseur, le somme, réplique
//   s'il insiste. Les tirs et leurs dégâts viennent du serveur ; ici on ne fait que les montrer.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { state } from '../state.js';
import { QUARTIER, quartierAt } from '../../../shared/quartiers.js';
import { DE, POLICE } from '../../../shared/police-textes.js';
import { RENFORT } from '../../../shared/police-quartier.js';
import { touchesXZ } from '../player/colShape.js';
import { buildWeaponModel } from '../player/weapon.js';
import { avatarsEnabled, buildAvatar } from './avatars.js';
import { buildHuman } from './human.js';
import { sousTitre } from './fort/textes.js';
import { makeGlowSprite } from './utils.js';
import { visageDe } from './visages.js';
import '../ui/policeQuartier.css';

const NOMS = { M: 'Brigadier Moulin', T: 'Brigadière Tissot' }, MODELES = { M: 'police_male_q1', T: 'police_female_q1' };
const PRES = 24, TTL = 80_000, VUE = { min: 26, max: 72, perdu: 105 };
const FAIT = { entree: ['traîne chez toi', 'is on your turf'], tag: ['tague chez toi', 'is tagging your turf'], course: ['fait la course chez toi', 'is racing on your turf'] };
const _v = new THREE.Vector3(), fwd = new THREE.Vector3(), oeil = new THREE.Vector3();
const vers = (g, x, z, dt, k = 6) => { const e = Math.atan2(g.position.x - x, g.position.z - z) - g.rotation.y; g.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, dt * k); };

export function createPoliceQuartier(ctx, { net, remotes, controls, quartiers, getMyId, tracer }) {
  const sol = (x, z, y) => { ctx.solY = y; const h = Math.max(0, ctx.terrainHeight?.(x, z) ?? 0); ctx.solY = undefined; return h; };
  const mur = (x, z, y) => { for (const c of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, 1) : []) if (c.maxY > y + 0.45 && c.minY < y + 1.6 && touchesXZ(c, x, z, 0.32)) return true; return Boolean(ctx.waterMask?.isWater(x, z)); };
  const posDe = (id) => (id === getMyId() ? controls.position : remotes.getPos(id));

  // --- un agent : corps, pistolet, déplacement -------------------------------------------------
  function agent(qui) {
    const a = { qui, h: null, pret: false, ph: Math.random() * 9, v: 0, arme: false, touche: 0 };
    const poser = (h) => {
      if (a.h) { h.group.position.copy(a.h.group.position); h.group.rotation.copy(a.h.group.rotation); h.group.visible = a.h.group.visible; for (const m of a.h.hitMeshes) { const i = ctx.shootables.indexOf(m); if (i >= 0) ctx.shootables.splice(i, 1); } ctx.scene.remove(a.h.group); } else h.group.visible = false;
      h.group.name = `police-${qui}`; h.group.userData.noTile = h.group.userData.noCull = true; ctx.scene.add(h.group); a.h = h;
      for (const m of h.hitMeshes) { m.userData.onHit = () => { const t = performance.now(); h.clearTint?.(); ctx.riposte?.delit('agent'); if (t - a.touche < 9000) return; a.touche = t; dire('touche', { a }); }; ctx.shootables.push(m); }
    };
    poser(buildHuman({ shirt: 0x26345c, pants: 0x1c2542, skin: qui === 'M' ? 0xb98660 : 0xe0b592, hair: qui === 'M' ? 0x1a1512 : 0xb08a4e, style: 'casquette', fem: qui === 'T', veste: 0x26345c, jupe: false, barbe: qui === 'M' }));
    a.charger = () => { if (a.pret || !avatarsEnabled()) return; a.pret = true; buildAvatar(MODELES[qui], { exact: true }).then(poser).catch((e) => console.warn('[police]', e?.message ?? e)); };
    /** pistolet tenu à deux mains, bras tendus */
    a.viser = (on) => {
      a.arme = on; if (on && !a.pistolet) {
        const m = buildWeaponModel('akimbo'), p = m.userData.sides?.[1] ?? m; p.removeFromParent(); if (p.userData.mag) p.userData.mag.group.visible = false; // (sans le gros tambour des doubles pistolets)
        a.pistolet = new THREE.Group(); p.position.set(-0.16, 0, 0); a.pistolet.add(p); a.pistolet.position.set(0.02, 1.42, -0.3); a.eclair = makeGlowSprite(0xfff0b0, 0.55, 0); a.eclair.position.set(0, 0.03, -0.5); a.pistolet.add(a.eclair);
        a.mains = { r: [0.045, 1.345, -0.47, 0, 0.12, -1, 0, 1, 0.12], l: [-0.03, 1.33, -0.48, 0.25, 0.12, -1, 0, 1, 0.12], prise: 0.9 };
      }
      if (a.pistolet) { a.pistolet.visible = on; if (a.pistolet.parent !== a.h.group) a.h.group.add(a.pistolet); }
    };
    /** un pas vers (x, z) à `vit` m/s ; contourne ce qui gêne. Rend la distance qui reste. */
    a.aller = (x, z, vit, dt) => {
      const p = a.h.group.position, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.05 || vit <= 0) { a.v = 0; return d; }
      const pas = Math.min(d, vit * dt), cap = Math.atan2(dx, dz); let ok = false;
      for (const e of a.cote > 0 ? [0, 0.6, 1.2, 1.8, -0.6, -1.2] : [0, -0.6, -1.2, -1.8, 0.6, 1.2]) { const nx = p.x + Math.sin(cap + e) * pas, nz = p.z + Math.cos(cap + e) * pas; if (mur(nx + Math.sin(cap + e) * 0.25, nz + Math.cos(cap + e) * 0.25, p.y)) continue; if (e) a.cote = Math.sign(e); vers(a.h.group, p.x + Math.sin(cap + e), p.z + Math.cos(cap + e), dt, 9); p.x = nx; p.z = nz; ok = true; break; }
      a.v = ok ? vit : 0; p.y += (sol(p.x, p.z, p.y) - p.y) * Math.min(1, dt * 12); return d;
    };
    a.tic = (dt) => {
      const g = a.h.group; if (!g.visible) return; g.userData.baseY = g.position.y; g.userData.mains = a.arme && a.pistolet?.parent === g ? a.mains : null; if (a.arme && a.pistolet?.parent !== g) a.viser(true);
      a.ph += dt * (a.v ? 3 + a.v * 0.9 : 1); const cam = ctx.camera; g.userData.far = cam ? g.position.distanceToSquared(oeil.setFromMatrixPosition(cam.matrixWorld)) > 1600 : false;
      a.h.animate(a.ph, a.v * 2.6); if (a.eclair) a.eclair.material.opacity *= 0.55; a.v = 0;
    };
    return a;
  }
  const paire = () => ['M', 'T'].map(agent);
  const poserA = (a, x, z, y) => { a.h.group.position.set(x, sol(x, z, y), z); a.h.group.visible = true; a.charger(); };
  const cacher = (P) => { for (const a of P) { a.h.group.visible = false; a.viser(false); } };

  // --- la parole : un seul à la fois -----------------------------------------------------------
  const derniers = {}; let en = null, no = 0;
  const situation = (g) => { const cam = ctx.camera; cam.getWorldDirection(fwd); oeil.setFromMatrixPosition(cam.matrixWorld); const dx = g.position.x - oeil.x, dz = g.position.z - oeil.z, d = Math.hypot(dx, dz) || 1, n = Math.hypot(fwd.x, fwd.z) || 1; return [Math.min(1, 5 / d) * Math.max(0, 1 - d / 60), 0.75 * (dz * fwd.x - dx * fwd.z) / (d * n) * Math.min(1, d / 2)]; };
  function tirage(moment, qui) { const L = POLICE[moment].map((l, i) => [l, i]).filter(([l]) => !qui || l[0] === qui); let k = Math.floor(Math.random() * L.length); if (L.length > 1 && L[k][1] === derniers[moment]) k = (k + 1) % L.length; derniers[moment] = L[k][1]; return L[k]; }
  function taire() { if (!en) return; en.son?.couper(); en.visage?.parler(null); en.a?.h.talk?.(false); en = null; }
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  /** `a` : l'agent qui parle (sinon la radio) ; `q` : le quartier annoncé ; `note` : ce que l'écrit ajoute. Rend la durée. */
  async function dire(moment, { a = null, q = null, note = '' } = {}) {
    if (state.tournage) return; const [l, i] = tirage(moment, a?.qui), n = ++no; taire(); const moi = en = { a, son: null, visage: null };
    const nom = a ? NOMS[l[0]] : `📻 ${EN ? `${DE[q]?.[1]} patrol` : `Patrouille ${DE[q]?.[0]}`}`, texte = `${EN ? l[2] : l[1]}${note ? ` (${note})` : ''}`, muet = EN || ctx.pnjParle?.();
    if (a) { a.h.talk?.(true); visageDe(a.h.group).then((v) => { if (en === moi) { moi.visage = v; v?.exprimer(l[3]); if (moi.son) v?.parler(moi.son.signal); } }).catch(() => {}); }
    sousTitre(nom, texte, 2200 + texte.length * 62, a ? '#9fc0ff' : '#8ff0d8');
    const clips = muet ? [] : a ? [`police/${moment}_${i}`] : [`police/ici_${q}`, `police/${moment}_${i}`]; if (clips.length) { clips.forEach((c) => audio.chargerVoix(c)); if (!a) audio.radioClic(); }
    for (const c of clips) {
      const s = await audio.parole(c, ...(a ? situation(a.h.group) : [0.85, 0]), { tel: !a }); if (n !== no) { s?.couper(); return; } if (!s) continue;
      moi.son = s; moi.visage?.parler(s.signal); sousTitre(nom, texte, s.duree * 1000 + 1400, a ? '#9fc0ff' : '#8ff0d8'); await attendre(s.duree * 1000 + (a ? 200 : 60)); if (n !== no) return;
    }
    if (!clips.length) await attendre(1500 + texte.length * 55); else if (!a) audio.radioClic(0.6); if (n === no) taire();
  }

  // --- l'alerte : écrit, repère, GPS -----------------------------------------------------------
  const el = document.createElement('div'); el.id = 'pol-alerte'; el.innerHTML = '<span></span><button type="button"></button>'; document.body.append(el);
  const tactile = globalThis.matchMedia?.('(pointer: coarse)').matches, bouton = el.querySelector('button'); bouton.textContent = `${EN ? 'Go there' : 'Y aller'}${tactile ? '' : ' · 6'}`;
  let alerte = null, elT = 0; const reperes = new Map();
  function yAller() { if (!alerte || Date.now() > alerte.fin || ctx.ville) return false; ctx.guide?.go({ x: alerte.x, z: alerte.z, label: `🚨 ${QUARTIER[alerte.q].nom}`, phone: true }); el.classList.remove('on'); return true; }
  for (const t of ['touchstart', 'pointerdown', 'mousedown']) bouton.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  bouton.addEventListener('click', (e) => { e.stopPropagation(); yAller(); });
  addEventListener('keydown', (e) => { if (e.code === 'Digit6' && !e.repeat && !state.overlayOpen && !ctx.inHiFi && !e.target?.closest?.('input, textarea')) yAller(); });
  function montrer(m) {
    const qui = m.qui.join(', ') + (m.n > m.qui.length ? ` +${m.n - m.qui.length}` : ''), Q = QUARTIER[m.q].nom, plus = m.n > 1, f = FAIT[m.g][EN ? 1 : 0], fr = plus && !EN ? { entree: 'traînent chez toi', tag: 'taguent chez toi', course: 'font la course chez toi' }[m.g] : plus ? f.replace('is ', 'are ') : f;
    alerte = { ...m, quoi: `${qui} ${fr}`, fin: Date.now() + TTL }; const s = el.querySelector('span'); s.textContent = `🚨 ${Q}`; const d = document.createElement('small'); d.dataset.noi18n = ''; d.textContent = alerte.quoi; s.append(d);
    el.classList.toggle('on', !state.tournage); elT = 15; let r = reperes.get(m.q); if (!r) { reperes.set(m.q, r = { emoji: '🚨', color: '#6f9bff' }); (ctx.mapMarks ??= []).push(r); } Object.assign(r, { x: m.x, z: m.z, label: `${m.g === 'entree' ? '≈ ' : ''}${qui}`, hidden: false, fin: alerte.fin });
  }

  // --- la ronde --------------------------------------------------------------------------------
  let A = null, B = null, seg = null, u = 0, sens = 1, arret = 0, cible = null, salue = false, refaire = 0;
  const chezMoi = (p) => { if (ctx.ville || ctx.inHiFi || ctx.dansCoco || ctx.inPocket?.(p.x, p.z) || p.y > 60) return null; const q = quartierAt(p.x, p.z), c = quartiers.crew; return q && c && quartiers.tenu(q) === c ? q : null; };
  const point = (s, k) => [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k];
  function placer(p) {
    const L = ctx.passersby?.trottoirs(p.x, p.z, VUE.min, VUE.max) ?? []; ctx.camera.getWorldDirection(fwd);
    for (let k = 0; k < 14 && L.length; k++) { const s = L[Math.floor(Math.random() * L.length)]; if (s.len < 10) continue; const [x, z] = point(s, 0.5), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if ((dx * fwd.x + dz * fwd.z) / d > 0.35 && d < 55) continue; const q = quartierAt(x, z); if (quartiers.tenu(q) !== quartiers.crew) continue;
      A ??= paire(); seg = s; u = 0.5; sens = Math.random() < 0.5 ? 1 : -1; salue = false; A.forEach((a, i) => poserA(a, x + s.n[0] * 0.8 * i, z + s.n[1] * 0.8 * i, p.y)); return true; }
    return false;
  }
  function suivante() { // au bout du trottoir : un autre qui commence là, sinon demi-tour
    const [x, z] = point(seg, sens > 0 ? 1 : 0), L = (ctx.passersby?.trottoirs(x, z, 0, 60) ?? []).filter((s) => s !== seg && s.len > 7).map((s) => { const d0 = Math.hypot(s.a[0] - x, s.a[1] - z), d1 = Math.hypot(s.b[0] - x, s.b[1] - z); return [Math.min(d0, d1), s, d0 < d1 ? 1 : -1]; }).filter(([d, s]) => d < 9 && quartiers.tenu(quartierAt(...point(s, 0.5))) === quartiers.crew);
    if (!L.length) { sens = -sens; return; } const [, s, k] = L[Math.floor(Math.random() * L.length)]; seg = s; sens = k; u = k > 0 ? 0 : 1;
  }
  const visible = () => Boolean(A?.[0].h.group.visible);
  function ronde(dt, p) {
    if (visible()) {
      const d = Math.hypot(A[0].h.group.position.x - p.x, A[0].h.group.position.z - p.z); if (d > VUE.perdu || !quartiers.crew) { cacher(A); refaire = 2; return; }
      arret = Math.max(0, arret - dt); const parle = en?.a && A.includes(en.a);
      if (arret > 0 || parle) { for (const a of A) { vers(a.h.group, p.x, p.z, dt); a.v = 0; } } else {
        const [tx, tz] = point(seg, u); A.forEach((a, i) => a.aller(tx + seg.n[0] * 0.8 * i, tz + seg.n[1] * 0.8 * i, 1.25, dt));
        if (Math.hypot(A[0].h.group.position.x - tx, A[0].h.group.position.z - tz) < 1.1) { u += (sens * 1.1 * dt) / seg.len; if (u > 1 || u < 0) { u = Math.min(1, Math.max(0, u)); suivante(); } } else if ((A.bloque = (A.bloque ?? 0) + dt) > 14) { A.bloque = 0; sens = -sens; } else if (A[0].v) A.bloque = Math.max(0, A.bloque - dt * 0.9);
        if (!salue && d < 6 && !en && !ctx.isDriving?.() && !ctx.causerie?.()) { salue = true; arret = 3.5; dire('ronde', { a: A[Math.random() < 0.5 ? 0 : 1] }); }
      }
      for (const a of A) a.tic(dt);
    } else if ((refaire -= dt) <= 0) { refaire = 3; if (chezMoi(p) && !scene) placer(p); }
  }
  const demande = { x: 0, y: 0, z: 0, r: 2.7, label: 'E — Parler aux agents', when: () => Boolean(cible), action() { if (!cible) return; arret = 6; salue = true; const fraiche = alerte && Date.now() < alerte.fin; if (fraiche) { dire(alerte.g, { a: cible, note: `${QUARTIER[alerte.q].nom} : ${alerte.quoi}` }); el.classList.add('on'); elT = 12; } else dire('calme', { a: cible }); } };
  ctx.interactables?.push(demande);

  // --- le renfort ------------------------------------------------------------------------------
  let scene = null;
  const proche = () => scene && Math.hypot(scene.lieu.x - controls.position.x, scene.lieu.z - controls.position.z) < 70;
  net.on('polr', (m) => {
    if (scene || ctx.inHiFi || ctx.ville || state.tournage) return; const v = posDe(m.v), a = posDe(m.a); if (!v || !a) return; B ??= paire(); scene = { i: m.i, v: m.v, a: m.a, t0: performance.now(), lieu: v.clone(), fin: 0, dit: 0, sort: null };
    // ceux de la ronde s'ils sont là, sinon ils débouchent dans le dos de la victime, au plus près d'un trottoir
    const deja = visible() && A[0].h.group.position.distanceTo(v) < 48; let [x, , z] = m.p; if (!deja) { let best = 1e9; for (const s of ctx.passersby?.trottoirs(x, z, 0, 40) ?? []) for (const k of [0.1, 0.5, 0.9]) { const [px, pz] = point(s, k), d = Math.hypot(px - m.p[0], pz - m.p[2]); if (d < best && !mur(px, pz, v.y)) { best = d; x = px; z = pz; } } }
    B.forEach((b, i) => { if (deja) { const g = A[i].h.group.position; poserA(b, g.x, g.z, g.y); } else poserA(b, x + i * 0.9, z + i * 0.4, v.y); b.h.group.rotation.y = Math.atan2(b.h.group.position.x - a.x, b.h.group.position.z - a.z); b.cote = i ? 1 : -1; }); if (visible()) cacher(A); refaire = 20;
    if (proche()) dire('arrivee', { a: B[1] });
  });
  net.on('polt', (m) => {
    if (scene?.i !== m.i) return; const b = B[m.k ? 1 : 0], c = posDe(scene.a); if (!c || !b.pistolet) return; if (scene.dit < 3) { scene.dit = 3; if (proche()) dire('riposte', { a: b }); }
    b.eclair.material.opacity = 1; b.pistolet.updateWorldMatrix(true, false); const de = _v.set(0, 0.03, -0.45).applyMatrix4(b.pistolet.matrixWorld).toArray(), s = m.a ? 0 : 0.7; tracer?.(de, [c.x + (Math.random() - 0.5) * 2 * s, c.y + 1.1 + (m.a ? 0 : 0.5), c.z + (Math.random() - 0.5) * 2 * s]); const d = Math.hypot(de[0] - controls.position.x, de[2] - controls.position.z); if (d < 120) audio.shotOf('akimbo', Math.max(0.05, (1 - d / 120) ** 1.6 * 0.7));
  });
  net.on('polf', (m) => { if (scene?.i !== m.i) return; scene.fin = performance.now(); for (const b of B) b.viser(false); if (proche()) setTimeout(() => dire(m.f === 'fuite' ? 'fuite' : 'apaise', { a: B[Math.random() < 0.5 ? 0 : 1] }), 500); });
  function renfort(dt, p) {
    if (!scene) return; const now = performance.now(), t = now - scene.t0, a = posDe(scene.a), v = posDe(scene.v) ?? scene.lieu;
    if (!scene.fin && t > RENFORT.DUREE + 4000) scene.fin = now; // (message perdu)
    if (scene.fin) { // ils soufflent, puis s'en vont ; on ne les efface pas sous les yeux
      const f = now - scene.fin; if (f > 6500) { scene.sort ??= Math.atan2(B[0].h.group.position.x - p.x, B[0].h.group.position.z - p.z); B.forEach((b, i) => { const g = b.h.group.position; b.aller(g.x + Math.sin(scene.sort + i * 0.12) * 5, g.z + Math.cos(scene.sort + i * 0.12) * 5, 1.5, dt); }); ctx.camera.getWorldDirection(fwd); const g = B[0].h.group.position, d = Math.hypot(g.x - p.x, g.z - p.z), vu = ((g.x - p.x) * fwd.x + (g.z - p.z) * fwd.z) / (d || 1) > 0.3; if (d > 60 || (!vu && d > 12) || f > 40000) { cacher(B); scene = null; return; } } else for (const b of B) vers(b.h.group, v.x, v.z, dt, 4);
    } else if (a) {
      const dx = v.x - a.x, dz = v.z - a.z, n = Math.hypot(dx, dz) || 1, ecart = Math.min(9, Math.max(5, n * 0.6)); // entre les deux, à quelques pas de l'agresseur
      B.forEach((b, i) => { const s = i ? 1.7 : -1.7, x = a.x + (dx / n) * ecart - (dz / n) * s, z = a.z + (dz / n) * ecart + (dx / n) * s, g = b.h.group.position, d = Math.hypot(x - g.x, z - g.z), da = Math.hypot(a.x - g.x, a.z - g.z); const court = d > (b.v0 ? 0.8 : 2.6) && !(da < 6 && t > RENFORT.SOMMATION); b.v0 = court; if (court) b.aller(x, z, d > 5 ? 5.2 : 2.4, dt); else vers(b.h.group, a.x, a.z, dt, 9); const vise = t > RENFORT.SOMMATION - 900 && !court; if (vise !== b.arme) b.viser(vise); });
      if (scene.dit < 1 && t > RENFORT.SOMMATION) { scene.dit = 1; if (proche()) dire('sommation', { a: B[0] }); }
    }
    for (const b of B) b.tic(dt);
  }

  net.on('pol', (m) => {
    if (!QUARTIER[m.q] || !POLICE[m.g] || !Array.isArray(m.qui)) return; montrer(m); if (scene || state.killcam || ctx.inHiFi) return;
    const p = controls.position, a = visible() && A.map((x) => [Math.hypot(x.h.group.position.x - p.x, x.h.group.position.z - p.z), x]).sort((x, y) => x[0] - y[0])[0];
    if (a && a[0] < PRES && !ctx.isDriving?.()) { arret = 7; salue = true; dire(m.g, { a: a[1], note: alerte.quoi }); } else dire(`radio_${m.g}`, { q: m.q, note: alerte.quoi });
  });

  // une course (toutes sauf le VTT, que le serveur voit dans l'état) : dite au serveur quand elle commence et finit
  let course = false, tic = 0;
  function update(dt) {
    const p = controls.position; ronde(dt, p); renfort(dt, p); if (en?.a && en.son && !en.son.finie) en.son.situer(...situation(en.a.h.group));
    if (elT > 0 && (elT -= dt) <= 0) el.classList.remove('on');
    if ((tic -= dt) > 0) return; tic = 0.25; const c = Boolean(ctx.choulansEnCours || Object.values(ctx.courses ?? {}).some((x) => x.enCours?.())); if (c !== course) { course = c; net.send({ t: 'crs', on: c ? 1 : 0 }); }
    cible = null; if (visible() && !scene && !ctx.isDriving?.()) for (const a of A) { const g = a.h.group.position; if (Math.hypot(g.x - p.x, g.z - p.z) < 2.7 && Math.abs(g.y - p.y) < 1.6) { cible = a; Object.assign(demande, { x: g.x, y: g.y + 1.25, z: g.z }); break; } }
    const now = Date.now(); for (const r of reperes.values()) if (!r.hidden && now > r.fin) r.hidden = true;
  }
  /** un tag à nous, posé chez nous, sous leur nez (quartiersWar.js) */
  function complice() { if (!visible() || en) return; const p = controls.position, a = A.find((x) => Math.hypot(x.h.group.position.x - p.x, x.h.group.position.z - p.z) < 15); if (a) { arret = 5; setTimeout(() => dire('complice', { a }), 900); } }
  return { update, complice, yAller, dire, placer: () => placer(controls.position), get ronde() { return A; }, get renfort() { return B; }, get scene() { return scene; }, get alerte() { return alerte; } };
}
