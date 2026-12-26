// LYON ↔ CHAMONIX EN VOL (27/12/2026, Polo : « connecter Chamonix et les Alpes ») : 158 km, cinq minutes plein gaz.
// Les deux pages montrent les MÊMES Alpes (alpes.js) : pendant qu'on survole la Savoie, l'autre monde se charge caché
// (cadre.js) ; prêt, l'avion y est reposé au même endroit du ciel, même cap, même vitesse, et les pages sont échangées.
// Rien ne presse : tant qu'il n'est pas prêt, on continue au-dessus des montagnes. Hors du cadre, ou sur un appareil à
// peu de mémoire, la page change derrière un nuage. Au-dessus de Chamonix : sauter, parachute, skis.
// Repères dans le ciel : sommets, lacs et villes, avec leur distance.
import * as THREE from 'three';
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { AIR_U, airK } from '../render/air.js';
import { etapeVol, lieu, passer, versLyon, versMonde, MONT } from '../../../shared/alpes.js';
import { makeFlyablePlane } from './aviation.js';
import { EN } from '../i18n.js';

const T = (fr, en) => (EN ? en : fr), CLE = 'lyon_alpes';
/** [nom, latitude, longitude, altitude, sommet ?] */
export const REPERES = [
  ['Mont Blanc', 45.8326, 6.8652, 4808, 1], [T('Cervin', 'Matterhorn'), 45.9763, 7.6586, 4478, 1], ['Grandes Jorasses', 45.8689, 6.9886, 4208, 1], ['La Meije', 45.0045, 6.3086, 3983, 1], ['Grande Casse', 45.4053, 6.8278, 3855, 1], ['Grand Combin', 45.9376, 7.2990, 4314, 1],
  ['Chamonix', 45.9237, 6.8694, 1035], ['Annecy', 45.8992, 6.1294, 448], ['Grenoble', 45.1885, 5.7245, 214], [T('Genève', 'Geneva'), 46.2044, 6.1432, 375], ['Chambéry', 45.5646, 5.9178, 270], ['Albertville', 45.6755, 6.3927, 345], [T('Lac du Bourget', 'Lake Bourget'), 45.7270, 5.8660, 232], [T('Lac Léman', 'Lake Geneva'), 46.4500, 6.5500, 372],
  ['Lyon', 45.7578, 4.8320, 170], ['Saint-Étienne', 45.4397, 4.3872, 520], ['Mâcon', 46.3069, 4.8287, 180], ['Vienne', 45.5257, 4.8744, 165], ['Bourg-en-Bresse', 46.2052, 5.2255, 225],
];

export function createVersChamonix(ctx, { controls, camera }) {
  const monde = ctx.ville ?? 'lyon', autre = monde === 'lyon' ? 'chamonix' : 'lyon', R = ctx.alpes.repere, estPorte = (e) => e?.porte === 'alpes';
  const q = new URLSearchParams(location.search), parCiel = q.get('arrivee') === 'alpes';
  for (const k of ['cadre', 'ville', 'arrivee', 'raccord']) q.delete(k); if (autre === 'chamonix') q.set('ville', 'chamonix'); q.set('arrivee', 'alpes'); const search = `?${q}`;
  const V = { demande: false, pret: false, passe: false };
  const avion = () => { const v = controls.vehicle; return v?.plane && !v.remoteControl ? v : null; };

  // page chargée cachée : les Alpes d'abord, sinon l'échange se verrait
  if (parCiel) { ctx.alpes.charger(); ctx.attendrePret = () => ['repos', 'charge'].includes(ctx.alpes.etat); }

  // ---------- nuage (seulement quand la page change pour de bon)
  let nuage = null, voile = 0, vise = 0;
  const poserNuage = () => { nuage ??= Object.assign(document.createElement('div'), { id: 'nuage-alpes' }); nuage.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;background:radial-gradient(60% 80% at 30% 40%,#fff,rgba(255,255,255,0) 70%),#dfe7f0'; document.body.append(nuage); };

  function releve() {
    const v = avion(), p = controls.position; if (!v) return null;
    return { porte: 'alpes', jet: !!v.jet, p: passer(monde, autre, [p.x, p.y, p.z]), o: v.orientation?.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, cap: v.heading, date: Date.now() };
  }
  function arriver(e) {
    if (!Array.isArray(e?.p)) return; const [x, , z] = e.p, y = Math.max(e.p[1], (ctx.terrainHeight?.(x, z) ?? 0) + 60);
    ctx.alpes.charger(); const F = makeFlyablePlane(ctx, x, z, e.cap ?? 0, e.jet === false ? 0xd8432f : 0xb8c5d2, { jet: e.jet !== false, libre: true });
    F.groupe.position.set(x, y, z); controls.teleport(x, y, z); F.piloter(); controls.teleport(x, y, z); const v = controls.vehicle; if (!v) return;
    v.speed = e.v ?? 250; v.throttle = e.g ?? 0.8; v.thirdPerson = e.tp !== false;
    if (e.o) { v.orientation = new THREE.Quaternion().fromArray(e.o); const r = new THREE.Euler().setFromQuaternion(v.orientation, 'YXZ'); v.heading = r.y; v.pitch = r.x; v.roll = r.z; }
    if (nuage || voile) { voile = 1; vise = 0; }
    setTimeout(() => ctx.notify?.(monde === 'chamonix' ? T('🏔️ Chamonix droit devant ! Saute quand tu veux (E) : ESPACE ouvre le parachute, puis K pour chausser les skis.', '🏔️ Chamonix ahead! Jump any time (E): SPACE opens the parachute, then K for skis.') : T('🏙️ Cap sur Lyon : le Rhône te ramène à la maison.', '🏙️ Heading for Lyon: follow the Rhône home.'), 9000), 1500);
  }
  const avant = ctx.entreeCadre; ctx.entreeCadre = (e) => (estPorte(e) ? arriver(e) : avant?.(e));
  if (parCiel) {
    const r = new URLSearchParams(location.search); r.delete('arrivee'); const net = () => history.replaceState(null, '', `${location.pathname}${r.toString() ? `?${r}` : ''}${location.hash}`);
    if (!cadre.enAttente) { // (la page vient de changer : on attend les Alpes derrière le nuage)
      net(); let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE)); sessionStorage.removeItem(CLE); } catch { /* arrivée au sol */ }
      let fait = !e || Date.now() - e.date > 600000; if (!fait) { poserNuage(); voile = vise = 1; nuage.style.opacity = 1; }
      ctx.updatables.push(() => { if (!fait && !['repos', 'charge'].includes(ctx.alpes.etat)) { fait = true; arriver(e); } });
    }
  }

  // ---------- passage
  const double = cadre.enCadre && (navigator.deviceMemory ?? 8) > 4; let t = 0, px = 0, vx = 0, oubli = 0, dit = false, dit2 = false;
  cadre.sur('pret', (m) => { if (V.demande) V.pret = (m.search ?? search) === search; });
  ctx.updatables.push((dt) => {
    if (nuage && voile !== vise) { voile += Math.sign(vise - voile) * Math.min(Math.abs(vise - voile), dt * (vise ? 2 : 0.8)); nuage.style.opacity = voile.toFixed(3); }
    if (V.passe === 1 && voile >= 1) { V.passe = 2; const e = releve(); try { sessionStorage.setItem(CLE, JSON.stringify(e)); sessionStorage.setItem('lyon_voyage', '1'); } catch { /* arrivée au sol */ } location.search = search; return; }
    const v = avion(); if (V.passe || (t += dt) < 0.25) return; const pas = t; t = 0; if (!v || ctx.alpes.etat !== 'pret' || state.tournage) { if (V.demande && !v && (oubli += pas) > 25) { V.demande = V.pret = false; oubli = 0; cadre.annuler(); } return; }
    const p = controls.position, [lx, lz] = versLyon(R, p.x, p.z), dx = (lx - px) / pas; px = lx; if (Math.abs(dx) < 900) vx += (dx - vx) * 0.4;
    if (monde === 'lyon' && !dit && p.y > 900) { dit = true; ctx.notify?.(T('🏔️ Les Alpes sont au bout du nez : cap à l’est, Chamonix est à 158 km, cinq minutes plein gaz.', '🏔️ The Alps are open: head east, Chamonix is 158 km away, five minutes at full throttle.'), 8000); }
    const s = etapeVol(monde, lx, lz, vx); if (!s) { if (V.demande && (oubli += pas) > 40) { V.demande = V.pret = false; oubli = 0; cadre.annuler(); } return; } oubli = 0;
    if (!double) { if (s === 2) { poserNuage(); V.passe = 1; vise = 1; } return; }
    if (!V.demande) { V.demande = true; V.pret = false; try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } cadre.precharger(search); if (!dit2) { dit2 = true; ctx.notify?.(monde === 'lyon' ? T('🏔️ Chamonix se prépare derrière les crêtes, garde le cap.', '🏔️ Chamonix is getting ready behind the ridges, hold your heading.') : T('🏙️ Lyon se prépare au bout de la plaine. Quelques à-coups, c’est normal.', '🏙️ Lyon is getting ready beyond the plain. A few hitches are normal.'), 7000); } }
    if (s === 2 && V.pret) { V.passe = 3; cadre.passer(releve()); }
  });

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
  return Object.assign(V, { releve, arriver, search, monde, MONT });
}
