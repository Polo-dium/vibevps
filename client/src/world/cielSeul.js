// LE CIEL ENTRE DEUX MONDES (27/12/2026) : `?ville=ciel`, une page qui n'a ni ville ni bourg — les Alpes (alpes.js),
// l'avion, le temps qu'il fait. Repère de Lyon. On n'y arrive qu'en vol (versChamonix.js), entre Lyon et Chamonix.
import { MONT } from '../../../shared/alpes.js';

export function buildCielSeul(ctx) {
  ctx.ville = 'ciel'; ctx.worldBound = 12000; ctx.terrainHeight = () => 0; // (alpes.js prend la main)
  // on réapparaît là où l'on est tombé, sur le vrai sol
  const ou = () => { const p = ctx.playerPos?.(); return p && Math.hypot(p.x, p.z) > 5000 ? [p.x, p.z] : MONT; };
  ctx.villeSpawn = { get x() { return ou()[0]; }, get z() { return ou()[1]; }, get y() { return ctx.terrainHeight(...ou()) + 0.3; }, ry: 0 };
}
