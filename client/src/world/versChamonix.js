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
import { PAR_LA_ROUTE } from './autoroutePassage.js';
import { EN } from '../i18n.js';
import { avancer } from '../ui/vueNuages.js';
import { creerPassage, dernier, enCours, possible } from '../vol/passage.js';

const T = (fr, en) => (EN ? en : fr), CLE = 'lyon_alpes';
/** [nom, latitude, longitude, altitude, sommet ?] */
export const REPERES = [
  ['Mont Blanc', 45.8326, 6.8652, 4808, 1], [T('Cervin', 'Matterhorn'), 45.9763, 7.6586, 4478, 1], ['Grandes Jorasses', 45.8689, 6.9886, 4208, 1], ['La Meije', 45.0045, 6.3086, 3983, 1], ['Grande Casse', 45.4053, 6.8278, 3855, 1], ['Grand Combin', 45.9376, 7.2990, 4314, 1],
  ['Chamonix', 45.9237, 6.8694, 1035], ['Annecy', 45.8992, 6.1294, 448], ['Grenoble', 45.1885, 5.7245, 214], [T('Genève', 'Geneva'), 46.2044, 6.1432, 375], ['Chambéry', 45.5646, 5.9178, 270], ['Albertville', 45.6755, 6.3927, 345], [T('Lac du Bourget', 'Lake Bourget'), 45.7270, 5.8660, 232], [T('Lac Léman', 'Lake Geneva'), 46.4500, 6.5500, 372],
  ['Lyon', 45.7578, 4.8320, 170], ['Saint-Étienne', 45.4397, 4.3872, 520], ['Mâcon', 46.3069, 4.8287, 180], ['Vienne', 45.5257, 4.8744, 165], ['Bourg-en-Bresse', 46.2052, 5.2255, 225],
];

export function createVersChamonix(ctx, { controls, camera }) {
  const monde = ctx.ville ?? 'lyon', R = ctx.alpes.repere, estPorte = (e) => e?.porte === 'alpes', parCiel = new URLSearchParams(location.search).get('arrivee') === 'alpes';
  /** adresse d'un monde où l'on arrive en vol */
  const adresse = (vers) => { const q = new URLSearchParams(location.search); for (const k of ['cadre', 'ville', 'arrivee', 'raccord']) q.delete(k); if (vers !== 'lyon') q.set('ville', vers); q.set('arrivee', 'alpes'); return `?${q}`; };
  const V = { demande: null, pret: false, passe: false };
  const avion = () => { const v = controls.vehicle; return v?.plane && !v.remoteControl ? v : null; };

  // page chargée cachée : les Alpes d'abord, sinon l'échange se verrait
  if (parCiel) { ctx.alpes.charger(); ctx.attendrePret = () => ['repos', 'charge'].includes(ctx.alpes.etat); }

  // ---------- nuage (seulement quand la page change pour de bon)
  let nuage = null, voile = 0, vise = 0;
  const poserNuage = () => { nuage ??= Object.assign(document.createElement('div'), { id: 'nuage-alpes' }); nuage.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;background:radial-gradient(60% 80% at 30% 40%,#fff,rgba(255,255,255,0) 70%),#dfe7f0'; document.body.append(nuage); };

  function releve(autre) {
    const v = avion(), p = controls.position; if (!v) return null;
    return { porte: 'alpes', jet: !!v.jet, hel: !!v.helico, pol: !!v.police, p: passer(monde, autre, [p.x, p.y, p.z]), o: v.orientation?.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, cap: v.heading, date: Date.now() };
  }
  function arriver(e) {
    if (!Array.isArray(e?.p)) return; const [x, , z] = e.p, y = Math.max(e.p[1], (ctx.terrainHeight?.(x, z) ?? 0) + 60);
    ctx.alpes.charger(); const F = makeFlyablePlane(ctx, x, z, e.cap ?? 0, e.jet === false ? 0xd8432f : 0xb8c5d2, { jet: e.jet !== false && !e.hel, helico: !!e.hel, police: !!e.pol, libre: true, discret: true });
    F.groupe.position.set(x, y, z); controls.teleport(x, y, z); F.piloter(); controls.teleport(x, y, z); const v = controls.vehicle; if (!v) return;
    if (e.hel) { v.rotor = 1; const c = e.cap ?? 0; controls.vitesse.set(-Math.sin(c) * (e.v ?? 0), 0, -Math.cos(c) * (e.v ?? 0)); }
    v.speed = e.v ?? 250; v.throttle = e.g ?? 0.8; v.thirdPerson = e.tp !== false;
    if (e.o) { v.orientation = new THREE.Quaternion().fromArray(e.o); const r = new THREE.Euler().setFromQuaternion(v.orientation, 'YXZ'); v.heading = r.y; v.pitch = r.x; v.roll = r.z; }
    if (nuage || voile) { voile = 1; vise = 0; }
    if (monde !== 'ciel') setTimeout(() => ctx.notify?.(monde === 'chamonix' ? T('🏔️ Chamonix droit devant ! Saute quand tu veux (E) : ESPACE ouvre le parachute, puis K pour chausser les skis.', '🏔️ Chamonix ahead! Jump any time (E): SPACE opens the parachute, then K for skis.') : T('🏙️ Cap sur Lyon : le Rhône te ramène à la maison.', '🏙️ Heading for Lyon: follow the Rhône home.'), 9000), 1500);
  }
  // LYON REPREND LE VOL À PART : l'avion est posé là où il en est, Lyon dessine quelques images dessous (ses shaders, ses textures), puis on
  // recale tout sur le vol, qui suit à son tour cet avion-ci le temps du fondu : les deux images n'en font qu'une.
  function reprendre(h, e, fini) {
    const noter = () => { if (h.avion?.releve) ctx.boite?.vol({ ...h.avion.releve, erreur: h.erreur?.split('\n')[0].slice(0, 120) }); }; let pose = false, n = 0, calme = 0, t0 = 0, fond = 0, dt0 = 0;
    const recaler = () => { const d = dernier(h), v = controls.vehicle; if (!d || !v) return; controls.position.fromArray(d.p); v.orientation.fromArray(d.o); v.speed = d.v; v.pitchRate = v.rollRate = v.yawRate = 0; const r = new THREE.Euler().setFromQuaternion(v.orientation, 'YXZ'); v.heading = r.y; v.pitch = r.x; v.roll = r.z; controls.tete = d.tete; [controls.orbite.yaw, controls.orbite.pitch] = d.orb; controls.orbite.retour = false; };
    const f = (dt) => {
      if (h.etat !== 'vu' && !fond) { ctx.updatables.splice(ctx.updatables.indexOf(f), 1); noter(); if (pose) return fini(true); e.p = avancer(e); poserNuage(); voile = vise = 1; nuage.style.opacity = 1; fini(false); return; } // (arrêté en route : les nuages)
      if (['repos', 'charge'].includes(ctx.alpes.etat)) return; const t = performance.now(), v = controls.vehicle;
      if (!pose) { pose = true; t0 = t; const d = dernier(h) ?? e; arriver({ ...e, ...d, porte: 'alpes', jet: true }); recaler(); return; }
      if (!fond) { recaler(); n++; calme = t - dt0 < 90 ? calme + 1 : 0; dt0 = t; if ((n > 25 && calme > 10) || t - t0 > 9000) fond = t; return; }
      if (v?.orientation) h.attacher({ p: controls.position.toArray(), o: v.orientation.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, tete: controls.tete, orb: [controls.orbite.yaw, controls.orbite.pitch] });
      if (t - fond > 120 && fond > 0) { fond = Infinity; noter(); h.fermer(0.7); setTimeout(() => ctx.updatables.splice(ctx.updatables.indexOf(f), 1), 900); fini(true); }
    };
    ctx.updatables.push(f);
  }
  const avant = ctx.entreeCadre; ctx.entreeCadre = (e) => (estPorte(e) ? arriver(e) : avant?.(e));
  if (parCiel) {
    const r = new URLSearchParams(location.search); r.delete('arrivee'); const net = () => history.replaceState(null, '', `${location.pathname}${r.toString() ? `?${r}` : ''}${location.hash}`);
    if (!cadre.enAttente) { // (la page vient de changer : on attend les Alpes derrière le nuage)
      net(); let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE)); sessionStorage.removeItem(CLE); } catch { /* arrivée au sol */ }
      let fait = !e || Date.now() - e.date > 600000, h = !fait && monde === 'lyon' ? enCours() : null; if (!fait && !h) { poserNuage(); voile = vise = 1; nuage.style.opacity = 1; }
      if (h) reprendre(h, e, (ok) => { h = null; if (ok) fait = true; }); ctx.updatables.push(() => { if (!fait && !h && !['repos', 'charge'].includes(ctx.alpes.etat)) { fait = true; if (monde === 'lyon') e.p = avancer(e); arriver(e); } });
    }
  }

  // ---------- passage
  const double = cadre.enCadre && (navigator.deviceMemory ?? 8) > 4; // (tactile : Lyon ne se construit plus derrière le vol — deux mondes ne tiennent pas dans une tablette, l'avion restait figé plus d'une minute)
  const lyonSeul = matchMedia('(pointer: coarse)').matches && !new URLSearchParams(location.search).has('deuxmondes'); // LE VOL À PART (vol/passage.js) : sur ces appareils, un worker garde l'avion en l'air pendant que Lyon se construit ; sans lui, les nuages
  const aPart = monde === 'ciel' && (lyonSeul || new URLSearchParams(location.search).has('volapart')) && !new URLSearchParams(location.search).has('nuages') && possible() ? creerPassage(ctx, { controls, camera }) : null; V.aPart = aPart;
  let t = 0, px = 0, pz = 0, vx = 0, vz = 0, oubli = 0, dit = parCiel, cible = null;
  cadre.sur('pret', (m) => { if (V.demande && (m.search ?? '') === adresse(V.demande)) V.pret = true; });
  const oublier = () => { V.demande = null; V.pret = false; oubli = 0; cadre.annuler(); };
  ctx.updatables.push((dt) => {
    if (V.passe === 4) { // le relais : une demi-seconde de fondu, les deux avions confondus, puis la page s'en va
      if (aPart.etat !== 'vu') { cible = 'lyon'; poserNuage(); V.passe = 1; vise = 1; return; }
      aPart.suivre(); if (performance.now() - aPart.montre < 620) return; V.passe = 5; const e = releve('lyon'); aPart.liberer(); try { sessionStorage.setItem(CLE, JSON.stringify(e)); sessionStorage.setItem('lyon_voyage', '1'); } catch { /* arrivée au sol */ } location.search = adresse('lyon') + '&cadre=1'; return; }
    if (nuage && voile !== vise) { voile += Math.sign(vise - voile) * Math.min(Math.abs(vise - voile), dt * (vise ? 2 : 0.8)); nuage.style.opacity = voile.toFixed(3); }
    if (V.passe === 1 && voile >= 1) { V.passe = 2; const e = releve(cible); try { sessionStorage.setItem(CLE, JSON.stringify(e)); sessionStorage.setItem('lyon_voyage', '1'); } catch { /* arrivée au sol */ } location.search = adresse(cible) + (cadre.enCadre ? '&cadre=1' : ''); return; }
    const v = avion(); if (V.passe || (t += dt) < 0.25) return; const pas = t; t = 0; if (!v || ctx.alpes.etat !== 'pret' || state.tournage) { if ((V.demande || aPart?.etat === 'pret') && !v && (oubli += pas) > 25) { oublier(); aPart?.annuler(); } return; }
    const p = controls.position, [lx, lz] = versLyon(R, p.x, p.z), dx = (lx - px) / pas, dz = (lz - pz) / pas; px = lx; pz = lz; if (Math.hypot(dx, dz) < 900) { vx += (dx - vx) * 0.4; vz += (dz - vz) * 0.4; }
    if (monde === 'lyon' && !dit && p.y > 900) { dit = true; ctx.notify?.(T('🏔️ Les Alpes sont au bout du nez : cap à l’est, Chamonix est à 158 km, cinq minutes plein gaz.', '🏔️ The Alps are open: head east, Chamonix is 158 km away, five minutes at full throttle.'), 8000); }
    if (!double) { if (etapeVol(monde, lx, lz, vx) === 2) { cible = monde === 'chamonix' ? 'lyon' : 'chamonix'; poserNuage(); V.passe = 1; vise = 1; } return; }
    const s = prochain(monde, lx, lz, vx, vz); if (!s) { if ((V.demande || aPart?.etat === 'pret') && (oubli += pas) > 30) { oublier(); aPart?.annuler(); } return; } oubli = 0;
    if (s.vers === 'lyon' && aPart && v.jet && !v.helico) { // préparé en route, montré quand la ville est à moins d'une minute
      if (V.demande) oublier(); const d = Math.hypot(lx, lz), seuil = Math.min(80000, 24000 + v.speed * 60);
      if (d < seuil + 25000 && aPart.etat === 'repos') aPart.preparer(); if (aPart.etat === 'pret' && d < seuil + 8000) aPart.suivre();
      if (d < seuil && aPart.etat === 'pret') { V.passe = 4; aPart.suivre(); aPart.montrer(); return; }
      if (aPart.etat !== 'echec' && (d > 34000 || aPart.etat !== 'charge')) return; aPart.annuler(); } // (pas prêt à temps : les nuages)
    if (s.vers === 'lyon' && lyonSeul) { if (V.demande) oublier(); if (Math.hypot(lx, lz) < 46000 && vx < -20) { cible = 'lyon'; poserNuage(); V.passe = 1; vise = 1; } return; }
    if (V.demande !== s.vers) { V.demande = s.vers; V.pret = false; try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } ctx.alpes.alleger?.(); cadre.precharger(adresse(s.vers)); if (s.vers === 'lyon') ctx.notify?.(T('🏙️ Lyon se prépare au bout de la plaine. Quelques à-coups, c’est normal.', '🏙️ Lyon is getting ready beyond the plain. A few hitches are normal.'), 6000); }
    if (s.passer && V.pret) { V.passe = 3; cadre.passer(releve(s.vers)); }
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
    const a = document.createElement('div'), b = document.createElement('div'); a.textContent = nom; b.style.cssText = 'font-weight:500;font-size:10.5px;opacity:.85'; e.append(a, b); boite.append(e); return { nom, x, y: alt + R.ty, z, mont, e, b, txt: '', d: 0, o: 0 };
  });
  const P = new THREE.Vector3(); let vu = false;
  ctx.updatables.push(() => {
    const v = avion(), on = !!v && ctx.alpes.montre && camera.position.y - (ctx.terrainHeight?.(controls.position.x, controls.position.z) ?? 0) > 300; if (on !== vu) { vu = on; boite.style.display = on ? '' : 'none'; } if (!on) return;
    const c = camera.position, w = innerWidth, h = innerHeight, couv = Math.max(ctx.cielBrut?.overcast ?? 0, ctx.cielBrut?.storm ?? 0), dessus = (ctx.auDessus ?? 0) > 0.5 && couv > 0.45, pris = [];
    for (const r of L) r.d = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z);
    for (const r of [...L].sort((a, b) => (b.mont ?? 0) - (a.mont ?? 0) || a.d - b.d)) {
      P.set(r.x, r.y, r.z).project(camera); const x = (P.x * 0.5 + 0.5) * w, y = (-P.y * 0.5 + 0.5) * h; let o = P.z > -1 && P.z < 1 && x > 30 && x < w - 30 && y > 24 && y < h - 60 ? 1 : 0;
      o *= r.d < 5000 ? 0 : Math.min(1, (r.d - 5000) / 3000); o *= Math.max(0, Math.min(1, (0.97 - airK(r.d, c.y, r.y, AIR_U.uAirHaut.value)) * 6)); if (!r.mont && dessus) o = 0; if (r.d > (r.mont ? 170000 : 90000)) o = 0;
      if (o > 0.05 && (pris.length >= 7 || pris.some(([a, b]) => Math.abs(a - x) < 92 && Math.abs(b - y) < 32))) o = 0; if (o > 0.05) pris.push([x, y]);
      if (o !== r.o) { r.o = o; r.e.style.opacity = o.toFixed(2); } if (o <= 0.02) continue;
      const t = `${r.mont ? `${Math.round(r.y - R.ty).toLocaleString('fr-FR')} m · ` : ''}${Math.round(r.d / 1000)} km`; if (t !== r.txt) r.b.textContent = r.txt = t;
      r.e.style.transform = `translate(${x.toFixed(1)}px,${(y - 10).toFixed(1)}px) translate(-50%,-100%)`;
    }
  });
  return Object.assign(V, { releve, arriver, adresse, monde, MONT });
}
