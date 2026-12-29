// LYON ↔ MONTS D'OR PAR LES AIRS (25/12/2026, Polo, parti en vol au nord de Lyon : « les Monts d'Or étaient
// pas déjà en ligne ? ») : ils l'étaient, mais seulement par le menu et les bornes ; en vol on ne trouvait
// que la campagne peinte. Au jetpack ou en avion, plein nord : l'autre monde se charge caché (cadre.js)
// pendant qu'on vole, un nuage, et l'on est au même endroit de la vraie carte (shared/airs.js), même cap,
// même vitesse, même appareil. Retour pareil, plein sud. Hors du cadre : la page change, on arrive en vol.
// Au sol : un panneau au bord nord-ouest de Lyon.
import * as THREE from 'three';
import { cadre } from '../cadre.js';
import { state } from '../state.js';
import { AIRS, DECALAGE, etape, versLyon, versOr } from '../../../shared/airs.js';
import { makeFlyablePlane } from './aviation.js';
import { partirMontsDor } from './departs.js';
import { EN } from '../i18n.js';

const T = (fr, en) => (EN ? en : fr), CLE = 'lyon_airs';

export function createParLesAirs(ctx, { controls, jetpack }) {
  const monde = ctx.ville ?? 'lyon', A = AIRS[monde]; if (!A || !ctx.worldBound) return null;
  const versNord = monde === 'lyon', nom = versNord ? T('Monts d’Or', 'Monts d’Or') : 'Lyon';
  const q = new URLSearchParams(location.search); if (A.vers) q.set('ville', A.vers); else q.delete('ville'); const arrivee = q.get('arrivee'); q.delete('arrivee'); q.delete('cadre');
  const search = q.toString() ? `?${q}` : '';

  // ---------- le nuage : cache l'échange des deux pages
  const nuage = document.createElement('div'); nuage.id = 'nuage-airs';
  nuage.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;opacity:0;background:radial-gradient(60% 80% at 30% 40%,#fff,rgba(255,255,255,0) 70%),radial-gradient(70% 70% at 75% 60%,#f4f7fb,rgba(255,255,255,0) 72%),#dfe7f0';
  document.body.append(nuage); let voile = 0, vise = 0;

  const appareil = () => { const v = controls.vehicle; return v?.plane && !v.remoteControl ? (v.helico ? (v.police ? 'police' : 'helico') : v.jet ? 'jet' : 'avion') : controls.flying ? 'jetpack' : null; };
  function releve() {
    const p = controls.position, v = controls.vehicle, t = appareil();
    return { porte: 'air', t, p: (versNord ? versOr : versLyon)([p.x, p.y, p.z]), yaw: controls.yaw, pitch: controls.pitch ?? 0, ...(v ? { o: v.orientation?.toArray(), v: v.speed, g: v.throttle, tp: v.thirdPerson !== false, cap: v.heading } : {}), date: Date.now() };
  }

  // ---------- arrivée en plein vol, au même endroit de la vraie carte
  function arriver(e) {
    if (!e?.t || !Array.isArray(e.p)) return;
    const [x, , z] = e.p, y = Math.max(e.p[1], (ctx.terrainHeight?.(x, z) ?? 0) + 45); voile = 1; vise = 0;
    if (e.t === 'jetpack') { controls.teleport(x, y, z, e.yaw); ctx.setLook?.(e.yaw, e.pitch); if (!controls.flying) jetpack(); controls.setHover(true); /* (le doigt posé appartenait à l'autre page : on tient l'altitude) */ }
    else {
      const jet = e.t === 'jet', F = makeFlyablePlane(ctx, x, z, e.cap ?? 0, jet ? 0xb8c5d2 : 0xd8432f, { jet, helico: e.t === 'helico' || e.t === 'police', police: e.t === 'police', libre: true }); // (altitudes vraies là-haut)
      F.groupe.position.set(x, y, z); F.piloter(); controls.teleport(x, y, z);
      const v = controls.vehicle; if (v) { if (v.helico) { v.rotor = 1; const c = e.cap ?? 0; controls.vitesse.set(-Math.sin(c) * (e.v ?? 0), 0, -Math.cos(c) * (e.v ?? 0)); } v.speed = e.v ?? 60; v.throttle = e.g ?? 0.8; v.thirdPerson = e.tp !== false; if (e.o) { v.orientation.fromArray(e.o); const r = new THREE.Euler().setFromQuaternion(v.orientation, 'YXZ'); v.heading = r.y; v.pitch = r.x; v.roll = r.z; } }
    }
    setTimeout(() => ctx.notify?.(versNord ? T('🏙️ Retour au-dessus de Lyon.', '🏙️ Back above Lyon.') : T('🍇 Les Monts d’Or ! Droit devant, la boule du Mont Thou. Retour à Lyon : plein sud.', '🍇 The Monts d’Or! Ahead, the ball of Mont Thou. Back to Lyon: due south.'), 7000), 900);
  }
  const avant = ctx.entreeCadre; ctx.entreeCadre = (e) => (e?.porte === 'air' ? arriver(e) : avant?.(e));
  if (arrivee === 'air') { // (hors du cadre : la page vient de changer)
    const r = new URLSearchParams(location.search); r.delete('arrivee'); history.replaceState(null, '', `${location.pathname}${r.toString() ? `?${r}` : ''}${location.hash}`);
    let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE)); sessionStorage.removeItem(CLE); } catch { /* place par défaut */ }
    let fait = !e || Date.now() - e.date > 600000; ctx.updatables.push(() => { if (!fait) { fait = true; arriver(e); } });
  }

  // caché par le nuage, le monde quitté rend tout de suite la mémoire de la carte graphique : l'autre en a besoin pour s'afficher
  const quitter = () => { cadre.pause = true; try { ctx.renderer?.forceContextLoss?.(); } catch { /* la page part avec */ } };

  // ---------- départ
  // (appareil à peu de mémoire : jamais deux mondes à la fois, la page change derrière le nuage)
  const double = cadre.enCadre && (navigator.deviceMemory ?? 8) > 4;
  let pret = false, demande = false, parti = false, dit = 0, retour = 0, t = 0, pz = 0, vn = 0;
  cadre.sur('pret', (m) => { if (demande) pret = (m.search ?? search) === search; });
  const etat = { get demande() { return demande; }, get pret() { return pret; }, get voile() { return voile; } };
  const dire = (n, m, ms = 6000) => { if (dit < n) { dit = n; ctx.notify?.(m, ms); } };
  ctx.updatables.push((dt) => {
    if (voile !== vise) { voile += Math.sign(vise - voile) * Math.min(Math.abs(vise - voile), dt * (vise ? 2.4 : 0.85)); nuage.style.opacity = voile.toFixed(3); }
    if (parti) { if (voile >= 1 && parti !== 2) { parti = 2; const e = releve(); if (double) { quitter(); cadre.passer(e); } else { try { sessionStorage.setItem(CLE, JSON.stringify(e)); } catch { /* arrivée par défaut */ } const r = new URLSearchParams(search); r.set('arrivee', 'air'); if (cadre.enCadre) r.set('cadre', '1'); location.search = r.toString(); } } return; }
    if ((t += dt) < 0.25) return; const continu = ctx.carteContinue && ctx.carteContinue.etat !== 'echec'; // (une seule carte : on y va pour de vrai)
    const p = controls.position; const dz = p.z - pz; vn = Math.abs(dz) > 620 * t + 30 ? 0 : vn + ((dz * A.sens) / t - vn) * 0.5; pz = p.z; /* (téléporté : pas une vitesse) */ const pas = t; t = 0;
    const s = appareil() && !ctx.inHiFi && !ctx.inPocket?.(p.x, p.z) && !state.tournage ? etape(monde, p.x, p.z) : 0;
    if (s === 0) { if (demande && (retour += pas) > 20) { demande = pret = false; retour = 0; dit = 0; cadre.annuler(); } else if (!demande && p.z * A.sens < A.annonce - 400) dit = 0; return; }
    if (continu) { if (vn > 3) dire(1, T('🍇 Droit devant : les Monts d’Or.', '🍇 Straight ahead: the Monts d’Or.'), 5000); return; }
    retour = 0;
    if (s >= 1 && vn > 3) dire(1, versNord ? T('🍇 Droit devant : les Monts d’Or. Continue plein nord, on y va en vol.', '🍇 Straight ahead: the Monts d’Or. Keep flying north.') : T('🏙️ Droit devant : Lyon. Continue plein sud.', '🏙️ Straight ahead: Lyon. Keep flying south.'));
    if (s >= 2 && vn > 3 && !demande && double) { demande = true; pret = false; try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } cadre.precharger(search); }
    if (s === 3 && vn > 3) {
      if (!double) { try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* rien */ } parti = 1; vise = 1; } else if (pret) { parti = 1; vise = 1; } else dire(2, T(`☁️ ${nom} : le paysage arrive, garde le cap.`, `☁️ ${nom}: the landscape is coming, hold your course.`), 5000);
    }
  });

  // ---------- la carte dit où est l'autre monde
  (ctx.mapOverlays ??= []).push((g, sx, sz) => {
    const [x, z] = versNord ? [-1500, -ctx.worldBound - 260] : [2300, ctx.worldBound + 160], label = versNord ? T('🍇 MONTS D’OR · en vol, plein nord', '🍇 MONTS D’OR · fly north') : T('🏙️ LYON · en vol, plein sud', '🏙️ LYON · fly south');
    const X = sx(x), Z = sz(z); g.textAlign = 'center'; g.font = '700 14px system-ui, sans-serif'; const w = g.measureText(label).width + 18; g.fillStyle = 'rgba(8,12,18,.85)'; g.fillRect(X - w / 2, Z - 15, w, 24); g.strokeStyle = '#e8b64a'; g.lineWidth = 1.5; g.strokeRect(X - w / 2, Z - 15, w, 24); g.fillStyle = '#ffd98a'; g.fillText(label, X, Z + 2);
  });

  // ---------- au sol : un panneau au bout de la dernière grande rue du nord-ouest
  if (versNord) {
    let best = null; const B = ctx.worldBound - 120;
    for (const r of ctx.streetRoads ?? []) { if (r.t || r.b || r.m || (r.w ?? 0) < 5.5) continue; for (let i = 0; i + 3 < r.p.length; i += 2) { const x = r.p[i], z = r.p[i + 1], l = Math.hypot(r.p[i + 2] - x, r.p[i + 3] - z); if (Math.abs(x) > B || Math.abs(z) > B || l < 14) continue; const n = -z - Math.abs(x + 1300) * 0.5; if (!best || n > best.n) best = { n, x: x + (r.p[i + 2] - x) / 2, z: z + (r.p[i + 3] - z) / 2, ux: (r.p[i + 2] - x) / l, uz: (r.p[i + 3] - z) / l, w: (r.rw ?? r.w) / 2 }; } }
    if (best) {
      const s = best.uz < 0 ? 1 : -1, ux = best.ux * s, uz = best.uz * s, x = best.x - uz * (best.w + 1.1), z = best.z + ux * (best.w + 1.1), y = ctx.terrainHeight?.(x, z) ?? 0; // (à droite, en allant vers le nord)
      const c = document.createElement('canvas'); c.width = 768; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#5b2417'; g.fillRect(0, 0, 768, 384); g.strokeStyle = '#f2dfb4'; g.lineWidth = 12; g.strokeRect(18, 18, 732, 348); g.fillStyle = '#f7e8c4'; g.textAlign = 'center'; g.font = '900 104px Georgia, serif'; g.fillText('MONTS D’OR', 384, 150, 680); g.font = '700 50px Georgia, serif'; g.fillText('🍇 Limonest · Mont Thou · Couzon', 384, 232, 680); g.fillText('▲ 9 km', 384, 312);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const G = new THREE.Group(), bois = new THREE.MeshLambertMaterial({ color: 0x4a3222 }), face = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32 }), m = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 0.08), [bois, bois, bois, bois, face, face]); m.position.y = 2.25; G.add(m); for (const a of [-1.1, 1.1]) { const q2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), bois); q2.position.set(a, 1.4, -0.09); G.add(q2); }
      G.name = 'panneau-monts-dor'; G.position.set(x, y, z); G.rotation.y = Math.atan2(-ux, -uz); ctx.scene.add(G); ctx.colliders.push({ minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, minY: y, maxY: y + 2.9 });
      ctx.interactables.push({ x, z, y: y + 1.6, r: best.w + 5, label: T('E — 🍇 Partir pour les Monts d’Or', 'E — 🍇 Go to the Monts d’Or'), when: () => !controls.flying, action: async () => { if (!(await ctx.carteContinue?.emmener())) partirMontsDor(); } });
      ctx.pois?.push({ id: 'monts-dor', nom: 'Les Monts d’Or — le panneau', emoji: '🍇', x, z }); etat.panneau = { x, y, z, ux, uz };
    }
  }
  return Object.assign(etat, { arriver, releve, monde });
}
