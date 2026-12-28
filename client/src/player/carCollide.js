// AVANCÉE DE LA CAISSE contre le décor (extrait de controls.js le 22/12/2026 :
// PUR, joué sans rendu par tools/test-chocs.mjs). Trois cercles alignés sur
// la voiture contre la vraie forme des obstacles ; le choc lui-même (élan
// redirigé) est dans carPhysics.js `impactCar`.
import { impactCar as choc } from './carPhysics.js';
import { closestOn } from './colShape.js';

export function avancerCaisse(v, dt, pos, colliders, guard = null, impactCar = choc, casser = null, heurter = null) {
    const hl = v.halfL ?? (v.bike ? 0.9 : 2.15), hw = v.halfW ?? (v.bike ? 0.35 : 0.9);
    const r = hw * 0.97;
    const a = Math.max(0, hl - r);
    const offs = a > 0.25 ? [-a, 0, a] : [0];
    const steps = Math.max(1, Math.ceil((Math.hypot(v.vx, v.vz) * dt) / 0.35));
    const sdt = dt / steps;
    let impact = 0, touche = false, voiture = false;
    // PARAPET DES QUAIS en voiture aussi : le lit du fleuve (sol au niveau de
    // l'eau, `waterGuard`) arrête la caisse comme un muret — avant, la voiture
    // basculait sous les quais. Sauf si l'on y est déjà (on peut en sortir).
    for (let k = 0; k < steps; k++) {
      const ox = pos.x, oz = pos.z;
      pos.x += v.vx * sdt;
      pos.z += v.vz * sdt;
      const fx = -Math.sin(v.heading), fz = -Math.cos(v.heading);
      if (guard) {
        for (const o of [hl, 0, -hl]) {
          const qx = pos.x + fx * o, qz = pos.z + fz * o;
          if (!guard(qx, qz)) continue;
          // normale : vers le côté sec (12 sondes à 1 m autour du point : à
          // quatre, elle tombait sur un multiple de 45° et l'on butait)
          let nx = 0, nz = 0;
          for (let a = 0; a < 12; a++) { const c = Math.cos(a * Math.PI / 6), q = Math.sin(a * Math.PI / 6); if (!guard(qx + c, qz + q)) { nx += c; nz += q; } }
          let l = Math.hypot(nx, nz);
          if (l < 0.01) { nx = -v.vx; nz = -v.vz; l = Math.hypot(nx, nz) || 1; }
          nx /= l; nz /= l;
          pos.x = ox + nx * 0.04; pos.z = oz + nz * 0.04;
          impact = Math.max(impact, impactCar(v, nx, nz, { offset: fx * o * nz - fz * o * nx }));
          touche = true;
          break;
        }
      }
      for (const o of offs) {
        for (const b of colliders) {
          if (b.poly || b.maxY <= pos.y + 0.35 || b.minY >= pos.y + 1.6) continue;
          const cx = pos.x + fx * o, cz = pos.z + fz * o;
          if (cx + r + 1.5 < b.minX || cx - r - 1.5 > b.maxX || cz + r + 1.5 < b.minZ || cz - r - 1.5 > b.maxZ) continue;
          const [px, pz, extra] = closestOn(b, cx, cz);
          let nx = cx - px, nz = cz - pz;
          const d = Math.hypot(nx, nz), lim = r + extra;
          if (d >= lim) continue;
          if (b.prendre && heurter) { // voiture (garée, du trafic) : elle part, ou elle me retient (world/heurts.js)
            const l = d < 1e-4 ? 0 : d, ux = l ? nx / l : -fx, uz = l ? nz / l : -fz, h = heurter(b, v, pos, ux, uz, px, pz, lim - d);
            if (h) { pos.x += h.dx; pos.z += h.dz; if (h.force > impact) { impact = h.force; voiture = true; } continue; }
          }
          if (b.casse) { // décor cassable (world/casse.js) : il part, on garde presque tout son élan
            if (b.casse.fait) continue;
            const perte = casser?.(b, v, pos) ?? 0;
            if (perte) { v.vx *= 1 - perte; v.vz *= 1 - perte; v.speed *= 1 - perte; continue; }
            if (b.casse.leger) continue; // trop lentement : il ne gêne pas
          }
          if (d < 1e-4) {
            // centre DANS une boîte : sortie par l'axe le moins enfoncé
            const ex = Math.min(cx - b.minX, b.maxX - cx), ez = Math.min(cz - b.minZ, b.maxZ - cz);
            if (ex < ez) { nx = cx < (b.minX + b.maxX) / 2 ? -1 : 1; nz = 0; pos.x += nx * (ex + r); }
            else { nz = cz < (b.minZ + b.maxZ) / 2 ? -1 : 1; nx = 0; pos.z += nz * (ez + r); }
          } else {
            nx /= d; nz /= d;
            pos.x += nx * (lim - d);
            pos.z += nz * (lim - d);
          }
          // bras de levier du choc (rotation de la caisse)
          const lever = fx * o * nz - fz * o * nx;
          const avant = impact;
          impact = Math.max(impact, impactCar(v, nx, nz, { offset: lever, voiture: !!b.car, petit: !b.seg && b.maxX - b.minX < 0.9 && b.maxZ - b.minZ < 0.9 }));
          if (impact > avant) voiture = !!b.car;
          touche = true;
        }
      }
      // un obstacle (voiture garée…) ne pousse pas la caisse par-dessus le parapet
      if (guard && guard(pos.x, pos.z)) { pos.x = ox; pos.z = oz; }
    }
    return { impact, touche, voiture };
}
