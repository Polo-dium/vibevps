// Un endroit où tenir debout près d'un point (tiré de ui/arrivee.js, sans feuille de style : les essais Node l'importent)
import { Vector3 } from 'three';
import { touchesXZ } from '../player/colShape.js';

const _o = new Vector3(), _h = new Vector3(0, 1, 0), _d = new Vector3();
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
