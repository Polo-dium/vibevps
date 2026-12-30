// LYON ↔ CHAMONIX EN VOL (27/12/2026, Polo : « connecter Chamonix et les Alpes ») : 158 km, cinq minutes plein gaz.
// Toutes les pages montrent les MÊMES Alpes (alpes.js) : pendant qu'on vole, la suivante se charge cachée (cadre.js) ;
// prête, l'avion y est reposé au même endroit du ciel, même cap, même vitesse, et les pages sont échangées. Trois pages :
// Lyon → « ciel » (les Alpes et l'avion, rien d'autre : cielSeul.js) → Chamonix — jamais deux gros mondes en mémoire.
// Rien ne presse : tant qu'il n'est pas prêt, on continue au-dessus des montagnes. Hors du cadre, ou sur un appareil à
// peu de mémoire, la page change derrière un nuage. Au-dessus de Chamonix : sauter, parachute, skis.
// Repères dans le ciel : sommets, lacs et villes, avec leur distance.
import * as THREE from 'three';
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { AIR_U, airK } from '../render/air.js';
import { etapeVol, lieu, passer, prochain, versLyon, versMonde, MONT } from '../../../shared/alpes.js';
import { makeFlyablePlane } from './aviation.js';
import { creerRafale } from './rafale.js';
import { creerTigre } from './tigre.js';
import { creerHelicoPolice } from './helicoPolice.js';
import { PAR_LA_ROUTE } from './autoroutePassage.js';
import { EN } from '../i18n.js';
import { REPERES } from '../../../shared/reperesAlpes.js';
import { avancer } from '../ui/vueNuages.js';

/** vrai la première fois de la visite, tous mondes confondus (chaque page repart de zéro) */
const premiereFois = (k) => { try { if (sessionStorage.getItem(`lyon_dit_${k}`)) return false; sessionStorage.setItem(`lyon_dit_${k}`, '1'); } catch { /* privé */ } return true; };
const T = (fr, en) => (EN ? en : fr), CLE = 'lyon_alpes', ENGIN = 'lyon_engin', NOMS_EN = EN ? { Cervin: 'Matterhorn', Genève: 'Geneva', 'Lac du Bourget': 'Lake Bourget', 'Lac Léman': 'Lake Geneva' } : {};

export function createVersChamonix(ctx, { controls, camera }) {
  const monde = ctx.ville ?? 'lyon', R = ctx.alpes.repere, estPorte = (e) => e?.porte === 'alpes', parCiel = new URLSearchParams(location.search).get('arrivee') === 'alpes';
  /** adresse d'un monde où l'on arrive en vol */
  const adresse = (vers) => { const q = new URLSearchParams(location.search); for (const k of ['cadre', 'ville', 'arrivee', 'raccord']) q.delete(k); if (vers !== 'lyon') q.set('ville', vers); q.set('arrivee', 'alpes'); return `?${q}`; };
  const V = { demande: null, pret: false, passe: false };
  const avion = () => { const v = controls.vehicle; return v?.plane && !v.remoteControl ? v : null; };

  // page chargée cachée : les Alpes d'abord, sinon l'échange se verrait
  // Cachée, la page attend LÀ OÙ ELLE SERA VUE : en l'air, à l'est, face à Lyon (ou face aux montagnes). Au milieu de la ville, elle envoyait à la
  // carte graphique tout un quartier que l'avion ne verrait pas.
  if (parCiel && cadre.enAttente) { const A = monde === 'lyon' ? [42000, 6000, 3200, 1.5] : null; if (A) ctx.updatables.push(() => { if (cadre.entre) return; controls.position.set(A[0], A[1], A[2]); controls.vitesse?.set(0, 0, 0); controls.setLook(A[3], 0); }); }
  if (parCiel) { ctx.alpes.charger(); if (monde === 'lyon' && ctx.couronne && cadre.enAttente) ctx.alpes.charger().then(() => ctx.couronne.prevenir()); // (le pays autour de Lyon : ses fichiers seulement. Le bâtir ici, deux mondes en mémoire, faisait tuer la page)
    const chaud = V.chaud = cadre.enAttente ? chaufferEngin() : null; ctx.attendrePret = () => ['repos', 'charge'].includes(ctx.alpes.etat) || (chaud && !chaud.fini); }
  /** L'ENGIN AUSSI (30/12/2026, boîte noire : 0,8 s figée en arrivant, l'avion découvrait ses textures devant le joueur) : le même modèle est
   *  chargé et dessiné ici, derrière la page qu'on voit encore ; ses programmes et ses images servent ensuite au vrai. */
  function chaufferEngin() {
    let k = null; try { k = sessionStorage.getItem(ENGIN); } catch { /* privé */ } const creer = { jet: creerRafale, hel: creerTigre, pol: creerHelicoPolice }[k]; if (!creer) return null;
    const C = { fini: false, g: creer() }, dir = new THREE.Vector3(), D = C.g.userData; let n = 0, t0 = 0, calme = 0, phase = 0, charge = false; Object.assign(D, { noCull: true, noTile: true }); ctx.scene.add(C.g);
    Promise.allSettled([D.charger?.(), D.chargerBord?.()]).then(() => { charge = true; });
    // d'abord vu du poste, puis de dehors (le verre et l'habitacle ont leurs propres programmes) ; `calme` compte les tours de boucle où plus rien n'arrive
    const pas = (dt) => {
      if (C.fini) return; t0 ||= performance.now(); camera.getWorldDirection(dir); C.g.position.copy(camera.position).addScaledVector(dir, 24); D.setInterieur?.(phase === 0); D.animer(dt, { occupe: true, rotor: 1, alt: 500, vitesse: 250, gaz: 0.95, tangage: 0, d: 24, nuit: 0 });
      let m = 0; C.g.traverse(() => { m++; }); if (m !== n || !charge) { n = m; calme = 0; } else calme++;
      if (calme > 17 && !phase) { phase = 1; calme = 0; } else if ((calme > 17 && phase) || performance.now() - t0 > 90000) { C.fini = true; ctx.scene.remove(C.g); } // (gardé en mémoire par C : ses images restent à la carte graphique)
    };
    ctx.updatables.push(pas); return C;
  }

  // ---------- nuage (seulement quand la page change pour de bon)
  let nuage = null, voile = 0, vise = 0;
  const poserNuage = () => { nuage ??= Object.assign(document.createElement('div'), { id: 'nuage-alpes' }); nuage.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;background:radial-gradient(60% 80% at 30% 40%,#fff,rgba(255,255,255,0) 70%),#dfe7f0'; document.body.append(nuage); };

  function releve(autre) {
    const v = avion(), p = controls.position; if (!v) return null;
    return { porte: 'alpes', jet: !!v.jet, hel: !!v.helico, pol: !!v.police, p: passer(monde, autre, [p.x, p.y, p.z]), o: v.orientation?.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, cap: v.heading, but: ctx.caps?.emporter() ?? null, date: Date.now() };
  }
  function arriver(e) {
    if (!Array.isArray(e?.p)) return; const [x, , z] = e.p, y = Math.max(e.p[1], (ctx.terrainHeight?.(x, z) ?? 0) + 60);
    ctx.alpes.charger(); const F = makeFlyablePlane(ctx, x, z, e.cap ?? 0, e.jet === false ? 0xd8432f : 0xb8c5d2, { jet: e.jet !== false && !e.hel, helico: !!e.hel, police: !!e.pol, libre: true, discret: true });
    F.car.reprise = e.g ?? 0.8; F.groupe.userData.poser?.({ train: 1, gaz: 0.06 + (e.g ?? 0.8) * 0.94 }); // (il volait : moteur lancé, train rentré, mur du son passé)
    F.groupe.position.set(x, y, z); controls.teleport(x, y, z); F.piloter(); controls.teleport(x, y, z); const v = controls.vehicle; if (!v) return;
    if (e.hel) { v.rotor = 1; const c = e.cap ?? 0; controls.vitesse.set(-Math.sin(c) * (e.v ?? 0), 0, -Math.cos(c) * (e.v ?? 0)); }
    ctx.caps?.reprendre(e.but); v.speed = e.v ?? 250; v.throttle = e.g ?? 0.8; v.thirdPerson = e.tp !== false;
    if (e.o) { v.orientation = new THREE.Quaternion().fromArray(e.o); const r = new THREE.Euler().setFromQuaternion(v.orientation, 'YXZ'); v.heading = r.y; v.pitch = r.x; v.roll = r.z; }
    if (nuage || voile) { voile = 1; vise = 0; }
    if (monde !== 'ciel' && premiereFois(`cap-${monde}`)) setTimeout(() => ctx.notify?.(monde === 'chamonix' ? T('🏔️ Chamonix droit devant ! Saute quand tu veux (E) : ESPACE ouvre le parachute, puis K pour chausser les skis.', '🏔️ Chamonix ahead! Jump any time (E): SPACE opens the parachute, then K for skis.') : T('🏙️ Cap sur Lyon : le Rhône te ramène à la maison.', '🏙️ Heading for Lyon: follow the Rhône home.'), 9000), 1500);
  }
  const avant = ctx.entreeCadre; ctx.entreeCadre = (e) => (estPorte(e) ? arriver(e) : avant?.(e));
  if (parCiel) {
    const r = new URLSearchParams(location.search); r.delete('arrivee'); const net = () => history.replaceState(null, '', `${location.pathname}${r.toString() ? `?${r}` : ''}${location.hash}`);
    if (!cadre.enAttente) { // (la page vient de changer : on attend les Alpes derrière le nuage)
      net(); let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE)); sessionStorage.removeItem(CLE); } catch { /* arrivée au sol */ }
      let fait = !e || Date.now() - e.date > 600000; if (!fait) { poserNuage(); voile = vise = 1; nuage.style.opacity = 1; }
      ctx.updatables.push(() => { if (!fait && !['repos', 'charge'].includes(ctx.alpes.etat)) { fait = true; if (monde === 'lyon') e.p = avancer(e); arriver(e); } });
    }
  }

  // ---------- passage
  // LE MONDE SUIVANT DANS SON PROPRE PROCESSUS (monde.html) : on garde tout, manches, missiles, siège, pendant qu'il se construit. Si le
  // navigateur ne sait pas l'isoler, un appareil tactile finit le retour vers Lyon dans les nuages (deux mondes sur un seul fil le figeaient).
  const double = cadre.enCadre && (navigator.deviceMemory ?? 8) > 4, P0 = new URLSearchParams(location.search), tactile = (matchMedia('(pointer: coarse)').matches || P0.has('tactile')) && !P0.has('deuxmondes'); let isole = P0.has('nuages') ? false : null;
  cadre.sur('isole', (m) => { isole = !!m.ok; V.isole = isole; }); let t = 0, px = 0, pz = 0, vx = 0, vz = 0, oubli = 0, hesite = 0, dit = parCiel, cible = null;
  cadre.sur('pret', (m) => { if (V.demande && (m.search ?? '') === adresse(V.demande)) V.pret = true; });
  const oublier = () => { V.demande = null; V.pret = false; oubli = 0; cadre.annuler(); };
  ctx.updatables.push((dt) => {
    if (nuage && voile !== vise) { voile += Math.sign(vise - voile) * Math.min(Math.abs(vise - voile), dt * (vise ? 2 : 0.8)); nuage.style.opacity = voile.toFixed(3); }
    if (V.passe === 1 && voile >= 1) { V.passe = 2; const e = releve(cible); try { sessionStorage.setItem(CLE, JSON.stringify(e)); sessionStorage.setItem('lyon_voyage', '1'); } catch { /* arrivée au sol */ } location.search = adresse(cible) + (cadre.enCadre ? '&cadre=1' : ''); return; }
    const v = avion(); if (V.passe || (t += dt) < 0.25) return; const pas = t; t = 0; if (!v || ctx.alpes.etat !== 'pret' || state.tournage) { if (V.demande && !v && (oubli += pas) > 25) oublier(); return; }
    const p = controls.position, [lx, lz] = versLyon(R, p.x, p.z), dx = (lx - px) / pas, dz = (lz - pz) / pas; px = lx; pz = lz; if (Math.hypot(dx, dz) < 900) { vx += (dx - vx) * 0.4; vz += (dz - vz) * 0.4; }
    if (monde === 'lyon' && !dit && p.y > 900) { dit = true; if (premiereFois('alpes')) ctx.notify?.(T('🏔️ Les Alpes sont au bout du nez : cap à l’est, Chamonix est à 158 km, cinq minutes plein gaz.', '🏔️ The Alps are open: head east, Chamonix is 158 km away, five minutes at full throttle.'), 8000); }
    if (!double) { if (etapeVol(monde, lx, lz, vx) === 2) { cible = monde === 'chamonix' ? 'lyon' : 'chamonix'; poserNuage(); V.passe = 1; vise = 1; } return; }
    const s = prochain(monde, lx, lz, vx, vz);
    if (s && V.demande && s.vers !== V.demande) { if ((hesite += pas) < 8) return; } else hesite = 0; // (un looping ou un demi-tour jetait le monde presque prêt et relançait l'autre, puis l'inverse)
    if (!s) { if (V.demande && (oubli += pas) > 30) oublier(); return; } oubli = 0;
    if (s.vers === 'lyon' && tactile && isole === false) { if (V.demande) oublier(); if (Math.hypot(lx, lz) < 46000 && vx < -20) { cible = 'lyon'; poserNuage(); V.passe = 1; vise = 1; } return; }
    if (V.demande !== s.vers) { V.demande = s.vers; V.pret = false; try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } ctx.alpes.alleger?.(); try { sessionStorage.setItem(ENGIN, v.police ? 'pol' : v.helico ? 'hel' : v.jet ? 'jet' : 'avion'); } catch { /* privé */ } cadre.precharger(adresse(s.vers)); if (s.vers === 'lyon' && premiereFois('prepare-lyon')) ctx.notify?.(T('🏙️ Lyon se prépare au bout de la plaine.', '🏙️ Lyon is getting ready beyond the plain.'), 5000); }
    if (s.passer && V.pret && (!tactile || s.vers !== 'lyon' || Math.hypot(lx, lz) < 60000)) { // (le ciel, léger, jusqu'à 60 km de la ville)
      V.passe = 3; cadre.passer(releve(s.vers)); }
  });
  // page « ciel » ouverte telle quelle (rechargement) : on y est forcément en vol ; posé dans la montagne, on sait comment rentrer
  if (monde === 'ciel') {
    let fait = parCiel || PAR_LA_ROUTE, solDit = 0; // (par l'autoroute : autoroutePassage.js)
    ctx.updatables.push((dt) => {
      if (!fait && ctx.alpes.etat === 'pret') { fait = true; arriver({ porte: 'alpes', p: [70000, 4200, -8000], jet: true, v: 250, g: 0.7, cap: -1.47, o: [0, -0.671, 0, 0.7416] }); }
      if (!controls.vehicle && !ctx.autoroute?.sur && !controls.skydiving && !controls.flying && ctx.alpes.etat === 'pret' && fait) { if (solDit < 3 && (solDit += dt) >= 3) ctx.notify?.(T('🏔️ Posé en pleine montagne ! Pour rentrer : menu ☰ → Jouer → Bellecour ou Chamonix.', '🏔️ Down in the wild! To get back: menu ☰ → Play → Bellecour or Chamonix.'), 9000); } else solDit = 0;
    }); ctx.alpes.charger();
  }

  // ---------- repères
  const boite = document.createElement('div'); boite.id = 'reperes-ciel'; boite.style.cssText = 'position:fixed;inset:0;z-index:2;pointer-events:none;overflow:hidden;display:none'; document.body.append(boite);
  const L = REPERES.map(([nom, lat, lon, alt, mont]) => {
    const [lx, lz] = lieu(lat, lon), [x, z] = versMonde(R, lx, lz), e = document.createElement('div'); e.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;font:600 12px system-ui,sans-serif;color:${mont ? '#fff' : '#ffe9b8'};text-shadow:0 1px 3px #000a,0 0 2px #000c;text-align:center;opacity:0;will-change:transform`;
    const a = document.createElement('div'), b = document.createElement('div'); a.textContent = NOMS_EN[nom] ?? nom; b.style.cssText = 'font-weight:500;font-size:10.5px;opacity:.85'; e.append(a, b); boite.append(e); return { nom, x, y: alt + R.ty, z, mont, e, b, txt: '', d: 0, o: 0 };
  });
  const P = new THREE.Vector3(); let vu = false;
  ctx.updatables.push(() => {
    const v = avion(), on = !!v && ctx.alpes.montre && camera.position.y - (ctx.terrainHeight?.(controls.position.x, controls.position.z) ?? 0) > 300; if (on !== vu) { vu = on; boite.style.display = on ? '' : 'none'; } if (!on) return;
    const c = camera.position, w = innerWidth, h = innerHeight, couv = Math.max(ctx.cielBrut?.overcast ?? 0, ctx.cielBrut?.storm ?? 0), dessus = (ctx.auDessus ?? 0) > 0.5 && couv > 0.45, pris = [];
    const but = ctx.guide?.active; for (const r of L) r.d = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z);
    for (const r of [...L].sort((a, b) => (b.mont ?? 0) - (a.mont ?? 0) || a.d - b.d)) {
      P.set(r.x, r.y, r.z).project(camera); const x = (P.x * 0.5 + 0.5) * w, y = (-P.y * 0.5 + 0.5) * h; let o = P.z > -1 && P.z < 1 && x > 30 && x < w - 30 && y > 24 && y < h - 60 ? 1 : 0;
      o *= r.d < 5000 ? 0 : Math.min(1, (r.d - 5000) / 3000); o *= Math.max(0, Math.min(1, (0.97 - airK(r.d, c.y, r.y, AIR_U.uAirHaut.value)) * 6)); if (!r.mont && dessus) o = 0; if (r.d > (r.mont ? 170000 : 90000)) o = 0; if (r.nom === 'Lyon' && r.d > 9000 && P.z > -1 && P.z < 1 && x > 30 && x < w - 30 && y > 24 && y < h - 60) o = 1; // (Lyon se situe de partout)
      if (but && Math.hypot(but.x - r.x, but.z - r.z) < 4000) o = 0; // (déjà épinglé en or : world/caps.js)
      if (o > 0.05 && (pris.length >= 7 || pris.some(([a, b]) => Math.abs(a - x) < 92 && Math.abs(b - y) < 32))) o = 0; if (o > 0.05) pris.push([x, y]);
      if (o !== r.o) { r.o = o; r.e.style.opacity = o.toFixed(2); } if (o <= 0.02) continue;
      const t = `${r.mont ? `${Math.round(r.y - R.ty).toLocaleString('fr-FR')} m · ` : ''}${Math.round(r.d / 1000)} km`; if (t !== r.txt) r.b.textContent = r.txt = t;
      r.e.style.transform = `translate(${x.toFixed(1)}px,${(y - 10).toFixed(1)}px) translate(-50%,-100%)`;
    }
  });
  return Object.assign(V, { releve, arriver, adresse, monde, MONT });
}
