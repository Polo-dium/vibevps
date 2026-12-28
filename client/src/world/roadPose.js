// VOITURES POSÉES SUR LA CHAUSSÉE (18/12/2026, retour de Polo : « soit les
// voitures restent droites et la route ne l'est pas, soit elles la
// traversent ») : hauteur, tangage et roulis tirés du sol sous les quatre
// roues, comme le ruban de la rue (buildOsmRoads : sol + 6 cm + surplus de
// drape sur les pentes, au plus 30 cm). Les modèles ont l'avant en −z et le
// dessous des pneus à y = 0 ; quaternion = Euler(tangage, cap, roulis, 'YXZ').
// H(x, z) : hauteur du sol (ctx.terrainHeight, solY posé par l'appelant).

export function roadPose(H, x, z, yaw, out = {}, hl = 1.35, hw = 0.78) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const fx = -s * hl, fz = -c * hl, rx = c * hw, rz = -s * hw;
  const yF = H(x + fx, z + fz), yB = H(x - fx, z - fz);
  const yR = H(x + rx, z + rz), yL = H(x - rx, z - rz);
  out.pitch = Math.atan2(yF - yB, 2 * hl);
  out.roll = Math.atan2(yR - yL, 2 * hw);
  // surplus du ruban sur les pentes (drape : 6 % de l'écart sur ±3 m)
  const span = Math.max(yF, yB, yR, yL) - Math.min(yF, yB, yR, yL);
  const lift = Math.min(0.3, 0.06 * span * 1.6);
  out.y = Math.max(0, (yF + yB + yR + yL) / 4) + 0.05 + lift;
  return out;
}

/** de combien lever la caisse au-dessus de `p.y` pour qu'aucune des quatre roues (ni le milieu) ne passe sous le ruban de
 *  la rue : sol + 6 cm + surplus de pente. En l'air : 0. */
export function leveeDe(H, p, yaw, pitch, roll, hl = 1.35, hw = 0.78) {
  const s = Math.sin(yaw), c = Math.cos(yaw), tp = Math.tan(pitch), tr = Math.tan(roll);
  let m = -1, lo = Infinity, hi = -Infinity; const R = [];
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) { const h = H(p.x - s * hl * a + c * hw * b, p.z - c * hl * a - s * hw * b); lo = Math.min(lo, h); hi = Math.max(hi, h); R.push(h - p.y - tp * hl * a - tr * hw * b); }
  for (const r of R) m = Math.max(m, r);
  return Math.max(0, Math.min(0.5, m + 0.062 + Math.min(0.3, 0.06 * (hi - lo) * 1.6)));
}
