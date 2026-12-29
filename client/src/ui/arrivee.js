// OÙ TOMBER ? (28/12/2026, demande de Polo : « soit Bellecour, soit un point clé de son quartier, soit Bron… et qu'on soit
// jeté sur la map ») : la photo du ciel (ui/ciel.js), des points, on en touche un, on saute. La photo se rapproche jusqu'à
// la hauteur de la caméra, s'efface sur la VRAIE ville au même cadrage, et on plonge jusqu'à ses pieds. Lieux proposés :
// Bellecour, son quartier, Bron, le fort, et ceux qu'on a déjà découverts (la ville se mérite). Le point choisi est retenu
// (`lyon_depart`) et sert aussi de point de retour après une mort en ville (`ctx.pointDepart`).
import { Color, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Texture, Vector3 } from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { touchesXZ } from '../player/colShape.js';
import { QUARTIER, quartierAt } from '../../../shared/quartiers.js';
import { PLACES } from '../../../shared/bron.js';
import { creerCiel } from './ciel.js';

const HAUT = 430, T = (fr, en) => (EN ? en : fr), lisse = (a, b, u) => { const k = Math.max(0, Math.min(1, (u - a) / (b - a))); return k * k * (3 - 2 * k); };
const PAS_LA = /^(boutique|jetpack|piece|crypte|traboule|caisse|hangar|secret|coco)/; // sous un toit, ou à trouver soi-même

const _o = new Vector3(), _h = new Vector3(0, 1, 0), _d = new Vector3(), _nuit = new Color(0x3b4354);
const abrite = (ctx, x, y, z) => (ctx.worldHit?.(_o.set(x, y + 1.9, z), _h, 90) ?? 90) < 89;
/** ce qu'on verrait devant soi à cet endroit, en regardant à `ry` (m) */
const vueLibre = (ctx, P, ry) => ctx.worldHit?.(_o.set(P.x, P.y + 1.6, P.z), _d.set(-Math.sin(ry), 0.04, -Math.cos(ry)).normalize(), 70) ?? 70;
const versLeLarge = (ctx, P) => { let md = vueLibre(ctx, P, P.ry); if (md < 14) for (let i = 1; i < 12; i++) { const d = vueLibre(ctx, P, i * 0.5236); if (d > md + 1) { md = d; P.ry = i * 0.5236; } } return P; };
/** un endroit dehors où poser les pieds, au plus près d'un lieu : on le regarde, et jamais le nez au mur */
export function solLibre(ctx, x, z, r0 = 0) {
  let repli = null;
  for (let r = r0; r < 75; r += 3) for (let i = 0, n = r ? 14 : 1; i < n; i++) {
    const a = (i / n) * 6.283 + r, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, occ = ctx.occAt?.(X, Z) ?? 0; if (occ === 1 || (ctx.waterDistance?.(X, Z) ?? 99) < 3) continue;
    const y = ctx.terrainHeight(X, Z); let pente = 0; for (const [q, w] of [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]]) pente = Math.max(pente, Math.abs(ctx.terrainHeight(X + q, Z + w) - y)); if (pente > 0.8) continue;
    if ((ctx.colliders?.nearby?.(X, Z, 2) ?? []).some((b) => b.maxY > y + 0.35 && b.minY < y + 2 && touchesXZ(b, X, Z, 0.9))) continue;
    if (ctx.refuges?.some((f) => f.dedans?.(X, Z)) || abrite(ctx, X, y, Z)) continue; // (jamais sous un toit : on tomberait à travers)
    const P = { x: X, y, z: Z, ry: r > 1 ? Math.atan2(X - x, Z - z) : 0 }; if (occ === 2 || (r > 1 && r < 60 && vueLibre(ctx, P, P.ry) < 14)) { repli ??= P; continue; } return versLeLarge(ctx, P); // (chaussée : seulement s'il n'y a rien d'autre)
  }
  return repli ? versLeLarge(ctx, repli) : { x, y: ctx.terrainHeight(x, z), z, ry: 0 };
}
/** le lieu qui représente un quartier : le plus proche de son centre */
export function lieuDuQuartier(ctx, id) {
  const Q = QUARTIER[id]; if (!Q) return null; let mieux = null, md = Infinity;
  for (const p of ctx.pois ?? []) { if (PAS_LA.test(p.id) || p.secret || quartierAt(p.x, p.z) !== id) continue; const d = Math.hypot(p.x - Q.x, p.z - Q.z); if (d < md) { md = d; mieux = p; } }
  return mieux && md < 700 ? mieux : { x: Q.x, z: Q.z, nom: Q.nom, emoji: '🏴' };
}

export function createArrivee(ctx, { controls, camera, scene, depart, voyages, trouves, premier = null, renderer = null, prechauffe = null, lointain = null }) {
  let ciel = premier, ouvert = null, passe = 0; const lire = () => { try { return localStorage.getItem('lyon_depart') || 'bellecour'; } catch { return 'bellecour'; } };
  const lourd = () => { const f = prechauffe?.(); return !!f && !f.fini && !f.prochePret; }; // les alentours ne sont pas encore à la carte graphique : aucun vrai rendu derrière la photo, tout passe par petites tranches
  function points() {
    const L = [{ id: 'bellecour', nom: 'Bellecour', sous: T('le cœur de la ville', 'the heart of the city'), emoji: '📍', x: depart.x, z: depart.z, grand: true, pose: { x: depart.x, z: depart.z, ry: depart.ry } }];
    const crew = ctx.myCrew?.(), lieu = crew && lieuDuQuartier(ctx, crew); if (lieu) L.push({ id: 'quartier', nom: QUARTIER[crew].nom, sous: T('ton quartier', 'your neighbourhood'), emoji: '🏴', x: lieu.x, z: lieu.z, grand: true, teinte: QUARTIER[crew].couleur });
    L.push({ id: 'bron', nom: 'Bron', sous: T('l’aérodrome', 'the airfield'), emoji: '✈️', x: PLACES.arrivee[0], z: PLACES.arrivee[1], grand: true, loin: 'bron' }, { id: 'fort', nom: T('Le fort des Gones', 'Fort des Gones'), sous: 'Mont Thou', emoji: '🛡️', x: -2945, z: -9100, grand: true, loin: 'fort' });
    const t = trouves?.(); for (const p of ctx.pois ?? []) if (t?.has(p.id) && !PAS_LA.test(p.id) && !p.secret && Math.max(Math.abs(p.x), Math.abs(p.z)) < 3400 && !L.some((q) => !q.loin && Math.hypot(q.x - p.x, q.z - p.z) < 40)) L.push({ id: `poi:${p.id}`, nom: p.nom, sous: T('déjà découvert', 'already found'), emoji: p.emoji ?? '📍', x: p.x, z: p.z });
    return L;
  }
  const sol = (P) => P.sol ??= P.pose ? { ...P.pose, y: ctx.terrainHeight(P.pose.x, P.pose.z) } : solLibre(ctx, P.x, P.z, 5);

  function ouvrir() {
    if (ouvert) return ouvert.promesse; if (ctx.ville || ctx.inHiFi) return Promise.resolve(false);
    ciel ??= creerCiel(); if (!ciel) return Promise.resolve(false);
    const L = points(), el = document.createElement('div'); el.id = 'arrivee'; el.innerHTML = `<div class="ar-points"></div><div class="ar-titre"><b>${T('OÙ TOMBER ?', 'WHERE TO DROP?')}</b><span>${T('Choisis ton point, on te jette dessus.', 'Pick your spot, we throw you in.')}</span></div><div class="ar-bas"><div class="ar-cartes"></div><button class="ar-go"></button></div>`; document.body.append(el);
    const pts = el.querySelector('.ar-points'), cartes = el.querySelector('.ar-cartes'), go = el.querySelector('.ar-go'), ecoute = new AbortController(), S = { signal: ecoute.signal }; let choisi = null, fini = null, part = false; state.overlayOpen = true; document.exitPointerLock?.();
    for (const P of L) {
      P.el = Object.assign(document.createElement('button'), { className: `ar-pt${P.grand ? ' grand' : ''}${P.loin ? ' loin' : ''}`, title: P.nom }); P.el.innerHTML = `<i>${P.emoji}</i><span></span>`; P.el.lastChild.textContent = P.nom; if (P.teinte) P.el.style.setProperty('--c', P.teinte); P.el.onclick = () => (choisi === P ? sauter() : choisir(P)); pts.append(P.el);
      if (P.grand) { P.carte = document.createElement('button'); P.carte.className = 'ar-carte'; P.carte.innerHTML = `<i>${P.emoji}</i><b></b><span></span>`; P.carte.children[1].textContent = P.nom; P.carte.children[2].textContent = P.sous; if (P.teinte) P.carte.style.setProperty('--c', P.teinte); P.carte.onclick = () => choisir(P); cartes.append(P.carte); }
    }
    const placer = () => { const m = 46, W = innerWidth, H = innerHeight; for (const P of L) { let x = ciel.px(P.x), y = ciel.py(P.z); if (P.loin) { const cx = W / 2, cy = H / 2, k = Math.min(1, (W / 2 - m) / Math.max(1, Math.abs(x - cx)), (H / 2 - m - 40) / Math.max(1, Math.abs(y - cy))); x = cx + (x - cx) * k; y = cy + (y - cy) * k; } P.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; } };
    ciel.suivre(placer); ciel.calmer(); placer();
    const borner = () => { const v = ciel.vue; v.mpp = Math.max(0.9, Math.min(ciel.couvrir(), v.mpp)); const bx = Math.max(0, ciel.DEMI - (innerWidth / 2) * v.mpp), bz = Math.max(0, ciel.DEMI - (innerHeight / 2) * v.mpp); v.cx = Math.max(-bx, Math.min(bx, v.cx)); v.cz = Math.max(-bz, Math.min(bz, v.cz)); };
    function choisir(P, d = 750) {
      if (part) return; choisi?.el.classList.remove('ok'); choisi?.carte?.classList.remove('ok'); choisi = P; P.el.classList.add('ok'); P.carte?.classList.add('ok'); P.carte?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); go.textContent = T(`🪂 SAUTER — ${P.nom}`, `🪂 JUMP — ${P.nom}`); audio.click?.();
      if (!P.loin) { const s = sol(P); controls.teleport(s.x, s.y + 0.1, s.z, s.ry); prechauffe?.()?.viser(s); } // la ville s'y prépare pendant qu'on regarde
      const v = ciel.vue, b = { cx: P.x, cz: P.z, mpp: P.loin ? 4.2 : 2.6 }, sauve = { ...v }; Object.assign(v, b); borner(); const but = { ...v }; Object.assign(v, sauve); ciel.vers(but, d);
    }
    async function sauter() {
      if (part || !choisi) return; part = true; ouvert.part = true; const P = choisi; el.classList.add('part'); try { localStorage.setItem('lyon_depart', P.id); } catch { /* navigation privée */ }
      let dehors = true;
      if (P.loin) {
        go.textContent = T('Le paysage se charge…', 'Loading the landscape…'); el.classList.add('attend'); const avant = controls.position.clone(); const ok = await voyages.aller(P.loin); el.classList.remove('attend');
        if (!ok) { part = false; el.classList.remove('part'); return choisir(L[0]); } dehors = controls.position.distanceTo(avant) > 50 && !ctx.fortDedans?.(controls.position);
      } else { const s = sol(P); controls.teleport(s.x, s.y + 0.05, s.z, s.ry); ctx.pointDepart = { x: s.x, y: s.y + 0.1, z: s.z, ry: s.ry }; }
      if (dehors) { const o = await preparer(P); await plonger(P, o); } else await new Promise((r) => { ciel.el.classList.add('fond'); setTimeout(r, 500); });
      ecoute.abort(); el.remove(); ciel.oter(); ciel = null; ouvert = null; state.overlayOpen = false; fini(true);
    }
    // AVANT DE LÂCHER (29/12/2026, Polo : « des freezes jusqu'au saut ») : derrière la photo qui descend toute seule (ciel.glisser),
    // on attend que les alentours soient à la carte graphique, puis on RÉPÈTE la chute : la vue d'en haut, et les quatre côtés
    // au sol. Ce qui devait figer une image le fait là, où personne ne le voit. Six secondes au plus.
    // LE COMPTE À REBOURS (Polo : « faire comprendre que c'est bien enregistré qu'on va être droppé ») : 3 dès l'appui. Il suit la
    // préparation : un peu plus d'une demi-seconde par chiffre si tout est prêt, deux secondes au plus sinon.
    function rebours() {
      const c = Object.assign(document.createElement('div'), { className: 'ar-compte' }); let n = 4, der = 0; el.append(c);
      const mettre = (t) => { c.innerHTML = `<b data-noi18n>${t}</b>`; audio.bip?.(n ? 0 : 1); navigator.vibrate?.(n ? 18 : 45); };
      const pas = (pret) => { const t = performance.now(); if (n > 1 && t - der > (n === 4 ? 0 : pret ? 560 : 2000)) { der = t; mettre(--n); } }; pas(true);
      return { pas, get reste() { return n > 1 || performance.now() - der < 350; }, partir() { n = 0; mettre(T('SAUT !', 'JUMP!')); c.classList.add('go'); } };
    }
    async function preparer(P) {
      const C = controls.position.clone(), tan = Math.tan((camera.fov * Math.PI) / 360), but = { cx: C.x, cz: C.z, mpp: (2 * HAUT * tan) / innerHeight }, t0 = performance.now(), pf = prechauffe?.(), image = () => new Promise((r) => requestAnimationFrame(() => r()));
      if (!P.loin) { ciel.glisser({ ...but, mpp: but.mpp + (ciel.vue.mpp - but.mpp) * 0.3 }, 9000, 'cubic-bezier(.12,.75,.3,1)'); pf?.viser(C); } else ciel.el.classList.add('nuage');
      ouvert.etat = 'attente'; if (lourd()) await new Promise((r) => setTimeout(r, 60));
      const compte = rebours(), pasPret = () => performance.now() - t0 < 6000 && !P.loin && (lourd() || lointain?.()?.enCours);
      const oterTapis = P.loin ? null : await tapis(); for (let i = 0, p; (p = pasPret()) || i < 3 || compte.reste; i++) { compte.pas(!p); await image(); }
      ouvert.etat = 'repetition'; const corps = ctx.hideSelfBody; let k = 0;
      await new Promise((ok) => { ctx.cameraLibre = (cam) => { const i = k++; if (i < 2) { cam.position.set(C.x, C.y + HAUT, C.z); cam.rotation.set(-Math.PI / 2, 0, 0, 'YXZ'); } else { cam.position.set(C.x, C.y + (i < 6 ? 1.62 : 90), C.z); cam.rotation.set(i < 6 ? 0 : -0.75, controls.yaw + ((i - 2) * Math.PI) / 2, 0, 'YXZ'); } cam.quaternion.setFromEuler(cam.rotation); if (k > 9) ok(); }; });
      ctx.cameraLibre = null; ctx.hideSelfBody = corps; compte.partir(); ouvert.etat = 'chute'; return oterTapis;
    }
    // la ville ne se dessine que jusqu'à sa portée : pendant la chute, la même photo est posée à plat DESSOUS, on ne voit pas le bord
    async function tapis() {
      if (!scene || !ciel.img.naturalWidth) return null; let source = ciel.img; try { source = await createImageBitmap(ciel.img, { imageOrientation: 'flipY' }); } catch { /* l'image elle-même */ } // (décodée hors du fil du jeu)
      if (!ouvert) return null; const t = new Texture(source); t.flipY = source === ciel.img; t.colorSpace = SRGBColorSpace; t.generateMipmaps = false; t.minFilter = LinearFilter; t.needsUpdate = true; renderer?.initTexture(t);
      const m = new Mesh(new PlaneGeometry(2 * ciel.DEMI, 2 * ciel.DEMI).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: t, color: 0xd8d8d8, fog: false })); m.material.color.lerp(_nuit, Math.min(1, ctx.env?.night ?? 0)); // (de nuit, la même pénombre que la ville)
      m.name = 'tapis-ciel'; m.position.y = -9; m.userData.noCull = true; m.userData.noTile = true; m.frustumCulled = false; scene.add(m);
      return () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); t.dispose(); source.close?.(); };
    }
    // la photo descend jusqu'à la hauteur de la caméra, se dissout sur la vraie ville, et on tombe
    function plonger(P, oterTapis) {
      const C = controls.position.clone(), ry = controls.yaw, tour = ((ry + Math.PI) % 6.2832 + 6.2832) % 6.2832 - Math.PI, fov0 = camera.fov, oeil = 1.62, tan = Math.tan((fov0 * Math.PI) / 360); let t = 0, n = 0, tombe = 0;  const etat = { h: HAUT }; const corps = ctx.hideSelfBody; ctx.hideSelfBody = true;
      const mpp = (h) => (2 * h * tan) / innerHeight, vise = { cx: C.x, cz: C.z };
      return new Promise((ok) => {
        ctx.cameraLibre = (cam, dt) => {
          dt = Math.min(dt, 0.05); t += dt; n++; if (t > 0.8 && n > 5) tombe += dt; const u = Math.min(1, Math.max(0, tombe - 0.3) / 2.5), k = u ** 1.35 * (2.35 - 1.35 * u), h = Math.max(oeil, HAUT * (1 - Math.min(1, k)) + oeil); etat.h = h;
          const p = -Math.PI / 2 * (1 - lisse(0.58, 1, u)); cam.position.set(C.x, C.y + h, C.z); cam.rotation.set(p, tour * lisse(0.12, 0.9, u), 0, 'YXZ'); cam.quaternion.setFromEuler(cam.rotation); cam.fov = fov0 + 15 * Math.sin(Math.PI * Math.min(1, u * 1.08)) * (u < 0.93 ? 1 : (1 - u) / 0.07);
          audio.wind?.(u > 0 && u < 0.97 ? Math.min(1, u * 2.4) : 0);
          if (tombe > 0) { ciel.tenir(); Object.assign(ciel.vue, vise, { mpp: mpp(h) }); ciel.poser(); ciel.el.style.opacity = String(1 - lisse(0, 0.42, tombe)); }
          if (u > 0.52 && oterTapis) { oterTapis(); oterTapis = null; }
          if (u >= 1) { ctx.cameraLibre = null; ctx.hideSelfBody = corps; audio.wind?.(0); audio.footstep?.(); navigator.vibrate?.(35); ok(); }
        };
        if (P.loin) { Object.assign(ciel.vue, vise, { mpp: mpp(HAUT) }); ciel.el.classList.add('nuage'); } else ciel.glisser({ ...vise, mpp: mpp(HAUT) }, 780);
      });
    }
    go.onclick = sauter;
    // glisser, pincer, molette
    const D = new Map(); el.addEventListener('pointerdown', (e) => { if (e.target.closest('button, .ar-bas') || part) return; D.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture?.(e.pointerId); ciel.arreter(); }, S);
    el.addEventListener('pointermove', (e) => { const a = D.get(e.pointerId); if (!a || part) return; const v = ciel.vue; if (D.size === 1) { v.cx -= (e.clientX - a[0]) * v.mpp; v.cz -= (e.clientY - a[1]) * v.mpp; } else { const o = [...D.entries()].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); zoom(d1 / Math.max(20, d0), (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); } a[0] = e.clientX; a[1] = e.clientY; borner(); ciel.poser(); }, S);
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, (e) => D.delete(e.pointerId), S);
    const zoom = (f, x, y) => { const v = ciel.vue, X = v.cx + (x - innerWidth / 2) * v.mpp, Z = v.cz + (y - innerHeight / 2) * v.mpp; v.mpp = Math.max(0.9, Math.min(ciel.couvrir(), v.mpp / f)); v.cx = X - (x - innerWidth / 2) * v.mpp; v.cz = Z - (y - innerHeight / 2) * v.mpp; };
    el.addEventListener('wheel', (e) => { e.preventDefault(); if (part) return; ciel.arreter(); zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY); borner(); ciel.poser(); }, { ...S, passive: false });
    for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, (e) => e.stopPropagation(), S);
    // clavier et manette
    const cycle = (d) => { const G = L.filter((q) => q.grand), i = G.indexOf(choisi); choisir(G[(i + d + G.length) % G.length]); };
    addEventListener('keydown', (e) => { const k = e.code; if (['ArrowLeft', 'KeyA', 'KeyQ'].includes(k)) cycle(-1); else if (['ArrowRight', 'KeyD'].includes(k)) cycle(1); else if (['Enter', 'Space', 'KeyE'].includes(k)) sauter(); else if (/^F\d/.test(k)) return; e.preventDefault(); e.stopImmediatePropagation(); }, { ...S, capture: true });
    let pad = {}; const manette = setInterval(() => { if (ecoute.signal.aborted) return clearInterval(manette); const g = [...(navigator.getGamepads?.() ?? [])].find(Boolean); if (!g) return; const n = { a: g.buttons[0]?.pressed, g: g.buttons[14]?.pressed || g.axes[0] < -0.6, d: g.buttons[15]?.pressed || g.axes[0] > 0.6 }; if (n.a && !pad.a) sauter(); if (n.g && !pad.g) cycle(-1); if (n.d && !pad.d) cycle(1); pad = n; }, 70);
    const promesse = new Promise((r) => { fini = r; }); ouvert = { promesse, choisir: (id) => choisir(L.find((p) => p.id === id) ?? L[0]), sauter, L };
    const der = lire(); choisir(L.find((p) => p.id === der && !p.loin) ?? L[0], 1600); return promesse;
  }
  // le crew arrive un instant après le monde : son quartier est relu à l'ouverture
  return { ouvrir, get ouvert() { return ouvert; }, /** la photo cache la ville : une image sur cinq suffit derrière, la carte reste vive et la ville se prépare plus vite */ couvre: () => !!ouvert && (ouvert.etat === 'attente' || !ouvert.part) && ciel.el.classList.contains('la') && (++passe % 5 !== 0 || (passe < 1500 && lourd())), /** la chute : rien d'autre ne se prépare pendant ce temps */ get enChute() { return !!ouvert && (ouvert.etat === 'chute' || ouvert.etat === 'repetition'); }, get lourd() { return !!ouvert && ouvert.etat !== 'chute' && ouvert.etat !== 'repetition' && lourd(); }, get enChoix() { return !!ouvert && (!ouvert.part || ouvert.etat === 'attente'); }, solLibre: (x, z, r) => solLibre(ctx, x, z, r) };
}
