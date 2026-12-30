// LE SOUFFLE DES HÉLICOPTÈRES AU SOL (30/12/2026, demande de Polo) : végétation couchée vers l'extérieur
// (render/ventRotor.js) et couronne de poussière, de neige ou d'embruns qui s'écarte sous l'appareil. Le mien, ceux des autres
// joueurs, la ronde de la police. Rien sur le réseau : tout se déduit de leur position. `?nosouffle` coupe.
import * as THREE from 'three';
import { ROTOR, forceSouffle } from '../render/ventRotor.js';
import { creerPoussiere } from '../render/poussiereRotor.js';
import { WATER_Y } from './city.js';

const C3 = (r, g, b) => new THREE.Color(r, g, b);
/** ce que le souffle soulève : terre et herbe sèche, ville (peu), neige, eau */
const GENRES = { terre: { coul: C3(0.78, 0.66, 0.49), op: 0.85 }, ville: { coul: C3(0.70, 0.66, 0.60), op: 0.46 }, neige: { coul: C3(0.93, 0.96, 1.0), op: 0.85, grain: 1 }, eau: { coul: C3(0.80, 0.87, 0.90), op: 0.40, grain: 0.5 } };
export function createSouffleRotor(ctx, { scene, camera, controls, remotes }) {
  if (new URLSearchParams(location.search).has('nosouffle')) return null;
  /** hauteur de l'eau, ou null */
  const eau = (x, z) => { if (ctx.waterMask && Math.max(Math.abs(x), Math.abs(z)) < (ctx.worldBound ?? 0) - 10) { const y = ctx.terrainHeight(x, z); return ctx.waterMask.isWater(x, z) && y < WATER_Y ? WATER_Y : null; } const L = ctx.montagne?.landAt?.(x, z); return ctx.montagne ? ((L?.water ?? 0) > 0.6 ? ctx.terrainHeight(x, z) : null) : ctx.couronne?.eau?.(x, z) ?? null; };
  const dessus = (x, z) => eau(x, z) ?? ctx.terrainHeight?.(x, z) ?? 0;
  const S = [], fait = { n: 0, force: 0 }, V = ROTOR.uRotor.value;
  const ajouter = (p, regime) => { const y = dessus(p.x, p.z), D = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); if (D > 260) return; const f = forceSouffle(p.y - y, regime); if (f > 0.02) S.push({ x: p.x, y, z: p.z, f, D }); };
  let P = null, genre = null, tG = 0;
  ctx.updatables.push((dt) => {
    S.length = 0; const v = controls.vehicle;
    if (!ctx.inHiFi) {
      if (v?.helico && !v.remoteControl) ajouter(controls.position, v.rotor ?? 0);
      for (const a of remotes.appareils()) if (a.vjet >= 2) ajouter(a.o.position, 1);
      const R = ctx.rondePolice?.groupe; if (R?.visible) ajouter(R.position, 1);
    }
    S.sort((a, b) => a.D - b.D); ROTOR.uRotorT.value = (performance.now() / 1000) % 600; fait.n = S.length; fait.force = S[0]?.f ?? 0;
    for (let i = 0; i < 2; i++) { const s = S[i]; if (s) V[i].set(s.x, s.y, s.z, s.f); else V[i].w = 0; }
    const s = S[0], k = s ? Math.max(0, (s.f - 0.4) / 0.6) : 0; if (k <= 0 && !P) return; // (la couronne se lève sous une quinzaine de mètres)
    P ??= fait.poussiere = creerPoussiere(scene, dessus);
    if (s && (tG -= dt) <= 0) { tG = 0.25; const e = eau(s.x, s.z), n = ctx.neigeSous?.({ x: s.x, y: s.y, z: s.z }) ?? 0; fait.genre = e !== null ? 'eau' : n > 0.3 ? 'neige' : ctx.greenOnRoad?.(s.x, s.z) || (ctx.occAt?.(s.x, s.z) ?? 0) ? 'ville' : 'terre'; genre = GENRES[fait.genre]; }
    P.maj(dt, k > 0 ? { x: s.x, z: s.z, f: k } : null, genre, 1 - 0.86 * (ctx.env?.night ?? 0));
  });
  return (ctx.souffleRotor = fait);
}
