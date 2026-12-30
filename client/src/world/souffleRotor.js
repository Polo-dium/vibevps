// LE SOUFFLE DES HÉLICOPTÈRES AU SOL (30/12/2026, demande de Polo) : végétation couchée vers l'extérieur
// (render/ventRotor.js) et couronne de poussière, de neige ou d'embruns qui s'écarte sous l'appareil. Le mien, ceux des autres
// joueurs, la ronde de la police. Rien sur le réseau : tout se déduit de leur position. `?nosouffle` coupe.
import { ROTOR, forceSouffle } from '../render/ventRotor.js';

const alea = Math.random;
export function createSouffleRotor(ctx, { camera, controls, remotes }) {
  if (new URLSearchParams(location.search).has('nosouffle')) return null;
  const S = [], fait = { n: 0, force: 0 }, V = ROTOR.uRotor.value;
  const ajouter = (p, regime) => { const y = ctx.terrainHeight?.(p.x, p.z) ?? 0, D = Math.hypot(p.x - camera.position.x, p.z - camera.position.z); if (D > 260) return; const f = forceSouffle(p.y - y, regime); if (f > 0.02) S.push({ x: p.x, y, z: p.z, f, D }); };
  let reste = 0;
  ctx.updatables.push((dt) => {
    S.length = 0; const v = controls.vehicle;
    if (!ctx.inHiFi) {
      if (v?.helico && !v.remoteControl) ajouter(controls.position, v.rotor ?? 0);
      for (const a of remotes.appareils()) if (a.vjet >= 2) ajouter(a.o.position, 1);
      const R = ctx.rondePolice?.groupe; if (R?.visible) ajouter(R.position, 1);
    }
    S.sort((a, b) => a.D - b.D); ROTOR.uRotorT.value = (performance.now() / 1000) % 600; fait.n = S.length; fait.force = S[0]?.f ?? 0;
    for (let i = 0; i < 2; i++) { const s = S[i]; if (s) V[i].set(s.x, s.y, s.z, s.f); else V[i].w = 0; }
    const fumer = ctx.missiles?.fumer; if (!fumer || !S.length) return;
    const s = S[0], k = Math.max(0, (s.f - 0.45) / 0.55); if (k <= 0) return; // (la couronne se lève sous une quinzaine de mètres)
    const neige = ctx.neigeSous?.({ x: s.x, y: s.y, z: s.z }) ?? 0, teinte = neige > 0.3 ? 1 : 0.62; reste += dt * 46 * k; let n = Math.min(8, Math.floor(reste)); reste = Math.min(1, reste - n);
    while (n-- > 0) { const a = alea() * Math.PI * 2, r = 3 + alea() * 5, c = Math.cos(a), q = Math.sin(a), x = s.x + c * r, z = s.z + q * r; fumer(x, (ctx.terrainHeight?.(x, z) ?? s.y) + 0.35, z, 0.55 + 0.5 * k, 0.9 + alea() * 0.6, teinte, [c * 16, 0.6, q * 16], null, neige > 0.3 ? 0.75 : 0.4); }
  });
  return (ctx.souffleRotor = fait);
}
