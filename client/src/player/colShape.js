// FORME RÉELLE DES OBSTACLES (11/12/2026, « murs invisibles » signalés par
// Polo). Les colliders sont des boîtes droites (minX…maxZ) ; certains portent
// en plus leur vraie forme au sol :
//   seg  [ax, az, bx, bz]       tronçon de façade (cityReal.js), demi-épaisseur
//                                WALL_R — la boîte droite d'un tronçon de 4 m
//                                en biais à 45° dépasse de ~1,7 m devant le mur
//   obb  [cx, cz, cap, hl, hw]  voiture garée / du trafic, tournée
//   poly [[x, z], …]            plateforme de toit d'un immeuble en biais ou en
//                                L (sa boîte englobante couvre la rue d'à côté,
//                                un vrai mur sur les pentes)
// La boîte reste le test grossier (grille, tri rapide) ; ces fonctions
// donnent le test exact. Partagé par la marche, la voiture et les tirs.
export const WALL_R = 0.25;

// point le plus proche de (x, z) sur l'obstacle → [px, pz, rayon ajouté]
export function closestOn(b, x, z) {
  if (b.seg) {
    const [ax, az, bx, bz] = b.seg;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    return [ax + dx * t, az + dz * t, WALL_R];
  }
  if (b.obb) {
    const [cx, cz, yaw, hl, hw] = b.obb;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const lx = (x - cx) * rx + (z - cz) * rz, lz = (x - cx) * fx + (z - cz) * fz;
    const qx = Math.max(-hw, Math.min(hw, lx)), qz = Math.max(-hl, Math.min(hl, lz));
    return [cx + rx * qx + fx * qz, cz + rz * qx + fz * qz, 0];
  }
  return [Math.max(b.minX, Math.min(b.maxX, x)), Math.max(b.minZ, Math.min(b.maxZ, z)), 0];
}

function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function polyDist2(poly, x, z) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[j], [bx, bz] = poly[i];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const ex = ax + dx * t - x, ez = az + dz * t - z;
    best = Math.min(best, ex * ex + ez * ez);
  }
  return best;
}

// Un disque de rayon r centré en (x, z) touche-t-il l'obstacle (au sol) ?
// r = 0 : le point est-il dedans (tirs, sondes).
export function touchesXZ(b, x, z, r = 0) {
  if (x + r <= b.minX || x - r >= b.maxX || z + r <= b.minZ || z - r >= b.maxZ) return false;
  if (b.poly) return inPoly(b.poly, x, z) || (r > 0 && polyDist2(b.poly, x, z) < r * r);
  if (!b.seg && !b.obb) return true;
  const [px, pz, extra] = closestOn(b, x, z);
  const lim = r + extra;
  const dx = x - px, dz = z - pz;
  // obb : un centre à l'intérieur donne d = 0 < lim (lim > 0) ou, à r = 0,
  // closestOn renvoie le point lui-même : on teste l'appartenance à part
  if (b.obb && r === 0) {
    const [cx, cz, yaw, hl, hw] = b.obb;
    const lx = (x - cx) * Math.cos(yaw) - (z - cz) * Math.sin(yaw);
    const lz = -(x - cx) * Math.sin(yaw) - (z - cz) * Math.cos(yaw);
    return Math.abs(lx) <= hw && Math.abs(lz) <= hl;
  }
  return dx * dx + dz * dz < lim * lim;
}
