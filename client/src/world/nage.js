// NAGER (31/12/2026, demande de Polo : « faudra qu'on puisse nager ») : flotter, brasser, plonger, remonter.
// Module GÉNÉRIQUE : n'importe quel monde peut le prendre, il ne connaît que trois fonctions.
//   createNage(ctx, { eau(x, z) → hauteur de la surface ou null, sol(x, z) → fond, plafond(x, z) → voûte noyée ou Infinity })
// On entre dans l'eau quand elle monte à la poitrine (ou en y tombant : l'élan est gardé, on s'enfonce d'autant).
// Le REGARD mène : regarder en bas et avancer = plonger ; SAUT = remonter. En surface l'œil flotte au ras de l'eau.
// L'AIR : 34 s, une jauge ; à zéro on boit la tasse (ctx.morsure). Tout est local, rien de neuf sur le réseau.
//   api : { actif, dessous (0..1), air (0..1), sorti(cb), plonge(cb) } ; ctx.nage
import * as THREE from 'three';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { suivreMains, brasPose } from '../player/mains.js';
import { AIR, VITESSE, borne, chercherBerge, pasNage } from '../player/nagePas.js';

export { AIR, VITESSE };

export function createNage(ctx, M, { peutNager = () => true } = {}) {
  const S = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: AIR, dessous: false }, camera = ctx.camera;
  let hisse = null, pousse = 0; // sortie en cours, et depuis combien de temps on pousse contre la berge
  let actif = false, av = null, cycle = 0, noye = 0, reste = 0, roulis = 0, bulles = 0; const surPlonge = [], surSortie = [];
  // ---------- l'eau devant les yeux : un voile (aucun filtre CSS, il coûte une image entière) + la jauge d'air
  const st = document.createElement('style');
  st.textContent = `#nage-voile{position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .16s;background:radial-gradient(ellipse at 50% 34%,rgba(120,240,235,.05),rgba(4,44,58,.52) 88%);}
#nage-air{position:fixed;left:50%;bottom:max(92px,calc(env(safe-area-inset-bottom) + 84px));transform:translateX(-50%);width:148px;height:7px;border-radius:5px;background:rgba(3,30,40,.62);pointer-events:none;z-index:21;opacity:0;transition:opacity .3s}
#nage-air i{display:block;height:100%;border-radius:5px;background:#9ff6ff;width:100%}#nage-air.peu i{background:#ff8f6b}`;
  document.head.append(st); const voile = document.createElement('div'); voile.id = 'nage-voile'; const jauge = document.createElement('div'); jauge.id = 'nage-air'; jauge.innerHTML = '<i></i>'; document.body.append(voile, jauge);
  // ---------- les bras : la brasse, avec les mains de la tenue du joueur
  const bras = new THREE.Group(); bras.visible = false; camera.add(bras); const mains = [];
  for (const c of [-1, 1]) { const g = new THREE.Group(); bras.add(g); mains.push({ g, c }); }
  suivreMains((s) => { if (!s) return; for (const { g, c } of mains) { g.clear(); try { g.add(brasPose(s, c > 0, 'repos', new THREE.Vector3(c * 0.35, -0.3, 1)).groupe); } catch (e) { console.warn('[nage] bras', e); } g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); } });
  function poserBras(dt, effort) {
    // brasse : on tend les bras devant (0 → 0,35), on écarte et on tire (0,35 → 0,75), on ramène
    const v = 0.42 + 0.62 * effort; const avant = cycle; cycle = (cycle + dt * v) % 1; if (avant < 0.38 && cycle >= 0.38 && effort > 0.25) audio.joue?.(`foret-brasse-${Math.floor(Math.random() * 3)}`, { vol: S.dessous ? 0.12 : 0.34, rate: S.dessous ? 0.6 : 1 });
    const d = (a, b, x) => { const t = borne(0, 1, (x - a) / (b - a)); return t * t * (3 - 2 * t); }, tendu = d(0, 0.35, cycle) * (1 - d(0.45, 0.8, cycle)), ecart = d(0.32, 0.6, cycle) * (1 - d(0.72, 1, cycle)), k = 0.35 + 0.65 * effort;
    for (const { g, c } of mains) {
      g.position.set(c * (0.16 + 0.3 * ecart * k), -0.3 + 0.1 * tendu * k - 0.05 * ecart, -0.34 - 0.27 * tendu * k + 0.08 * ecart);
      g.rotation.set(0.25 * tendu - 0.1, c * (-0.18 - 0.75 * ecart * k), c * (-0.35 - 0.8 * ecart * k), 'YXZ');
    }
  }
  const suivre = () => ({ x: S.x, y: S.y - 0.35, z: S.z, eye: 0.35, roll: roulis });
  function entrer(p, v) {
    actif = true; Object.assign(S, { x: p.x, z: p.z, y: p.y + 1.62, vx: v[0] * 0.55, vy: borne(-9, 0, v[1] * 0.62), vz: v[2] * 0.55 }); if (S.air <= 0) S.air = 1;
    ctx.rangerArme?.(); ctx.rideFollow?.(suivre); ctx.nageMains = ctx.sansCorps = true; const choc = -v[1];
    if (choc > 3.5) { audio.joue?.('foret-plongeon', { vol: borne(0.25, 0.95, choc / 12) }) || audio.plouf?.(borne(0.3, 1, choc / 12)); navigator.vibrate?.(choc > 8 ? 60 : 25); }
    for (const f of surPlonge) f(p.x, p.z, choc);
  }
  function sortir(poser = true) {
    if (!actif) return; actif = false; hisse = null; pousse = 0; ctx.rideFollow?.(null); ctx.nageMains = ctx.sansCorps = false; bras.visible = false; voile.style.opacity = 0; ctx.sousEau = 0; jauge.style.opacity = 0; reste = 0.6; S.dessous = false;
    if (poser) { const y = M.sol(S.x, S.z); (ctx.rideTick ?? ctx.teleport)?.(S.x, y + 0.02, S.z); } for (const f of surSortie) f();
  }
  ctx.abortRides?.push(() => { if (actif) { sortir(false); S.air = AIR; } });
  ctx.updatables.push((dt) => {
    dt = Math.min(dt, 0.05); const p = ctx.playerPos(); // (les pieds)
    if (!actif) {
      const v = av && dt > 0 ? [(p.x - av[0]) / dt, (p.y - av[1]) / dt, (p.z - av[2]) / dt] : [0, 0, 0]; av = [p.x, p.y, p.z]; reste = Math.max(0, reste - dt); S.air = Math.min(AIR, S.air + dt * 12);
      if (Math.hypot(...v) > 60) v.fill(0); // (téléportation)
      const e = M.eau(p.x, p.z); if (e == null || !peutNager()) return;
      const fond = e - M.sol(p.x, p.z); if (fond < 1.3) return;
      if ((p.y < e - 1.18 && reste <= 0) || (v[1] < -4 && p.y < e - 0.75)) entrer(p, v); return;
    }
    if (!peutNager()) { sortir(false); return; }
    if (hisse) { // les mains sur le bord, on monte, puis on bascule
      const H = hisse; H.t += dt / H.duree; const m = borne(0, 1, H.t / 0.72), a = borne(0, 1, (H.t - 0.55) / 0.45), lisse = (q) => q * q * (3 - 2 * q); S.y = H.y0 + (H.y + 1.62 - H.y0) * lisse(m); S.x = H.x0 + (H.x - H.x0) * lisse(a); S.z = H.z0 + (H.z - H.z0) * lisse(a);
      S.dessous = false; ctx.sousEau = 0; voile.style.opacity = 0; bras.visible = !state.overlayOpen; roulis += (0.03 * Math.sin(H.t * 9) - roulis) * Math.min(1, dt * 6);
      const prise = (H.t * H.duree * 1.5) % 1; for (const { g, c } of mains) { const k = Math.abs(((prise + (c > 0 ? 0.5 : 0)) % 1) - 0.5) * 2; g.position.set(c * 0.19, -0.42 + 0.34 * k * (1 - a), -0.42); g.rotation.set(0.7, c * 0.12, 0, 'YXZ'); }
      av = [S.x, S.y - 1.62, S.z]; if (H.t >= 1) { S.x = H.x; S.z = H.z; S.vx = S.vy = S.vz = 0; sortir(); } return;
    }
    const ax = ctx.moveAxes?.() ?? { fwd: 0, strafe: 0 }, avX = S.x, avZ = S.z; pasNage(S, { fwd: ax.fwd, lat: ax.strafe, haut: !!ctx.jumpHeld?.(), cap: ctx.lookYaw?.() ?? 0, tangage: ctx.lookPitch?.() ?? 0 }, dt, M); av = [S.x, S.y - 1.62, S.z];
    const effort = borne(0, 1, Math.hypot(S.vx, S.vy, S.vz) / VITESSE), k = S.dessous ? 1 : 0; ctx.sousEau = (ctx.sousEau ?? 0) + (k - (ctx.sousEau ?? 0)) * Math.min(1, dt * 14);
    voile.style.opacity = k ? 1 : 0; bras.visible = !state.overlayOpen; poserBras(dt, effort); roulis += ((S.dessous ? 0.035 * Math.sin(cycle * 6.283) * effort : 0) - ax.strafe * 0.05 - roulis) * Math.min(1, dt * 4);
    const a = S.air / AIR; jauge.style.opacity = S.dessous || a < 0.98 ? 1 : 0; jauge.firstChild.style.width = `${Math.round(a * 100)}%`; jauge.classList.toggle('peu', a < 0.28);
    if (S.air <= 0 && (noye -= dt) <= 0) { noye = 1; ctx.morsure?.(16, 'la rivière'); }
    if (S.dessous && (bulles -= dt) <= 0) { bulles = 1.6 + Math.random() * 2; ctx.nageBulles?.(S.x, S.y - 0.2, S.z); }
    // la berge est là et l'on pousse contre elle (ou SAUT) : on se hisse
    const veut = S.enSurface && (ax.fwd > 0.3 || ctx.jumpHeld?.()), lent = Math.hypot(S.x - avX, S.z - avZ) < dt * 1.2; pousse = veut && (lent || ctx.jumpHeld?.()) ? pousse + dt : 0;
    if (pousse > 0.22) { pousse = 0; const b = chercherBerge(S, ctx.lookYaw?.() ?? 0, M); if (b) { hisse = { ...b, x0: S.x, y0: S.y, z0: S.z, t: 0, duree: 0.65 + 0.24 * b.h }; audio.joue?.('foret-brasse-1', { vol: 0.4 }); navigator.vibrate?.(20); return; } }
    // on a pied, sur une pente douce : debout
    const e = M.eau(S.x, S.z), f = M.sol(S.x, S.z), pente = Math.hypot(M.sol(S.x + 0.6, S.z) - f, M.sol(S.x, S.z + 0.6) - f) / 0.6;
    if (e == null || (e - f < 1.08 && S.enSurface && pente < 0.75)) sortir();
  });
  return (ctx.nage = { get actif() { return actif; }, get dessous() { return S.dessous; }, get air() { return S.air / AIR; }, etat: S, sortir, surPlonge: (f) => surPlonge.push(f), surSortie: (f) => surSortie.push(f), respirer: () => { S.air = AIR; } });
}
