// UNE IMAGE DE NAGE (31/12/2026), PURE — le mouvement seul, sans décor ni son ; world/nage.js s'en sert, tools/test-foret.mjs aussi
export const AIR = 34, VITESSE = 3.3, HAUT_OEIL = 0.16;
export const borne = (a, b, x) => Math.min(b, Math.max(a, x));

/** une image de nage, PURE (tools/test-nage.mjs) : S { x, y (œil), z, vx, vy, vz, air }, cmd { fwd, lat, haut, cap, tangage } */
export function pasNage(S, cmd, dt, M) {
  const surf = M.eau(S.x, S.z) ?? 0, dessous = S.y < surf - 0.02, cp = Math.cos(cmd.tangage), sp = Math.sin(cmd.tangage), sc = Math.sin(cmd.cap), cc = Math.cos(cmd.cap);
  const enSurface = S.y > surf - 0.55 && !(sp < -0.42 && cmd.fwd > 0.2) && S.vy > -2.2; // (regard vers le fond : on pique)
  let tx = -sc * cmd.fwd * (enSurface ? 1 : cp) + cc * cmd.lat, tz = -cc * cmd.fwd * (enSurface ? 1 : cp) - sc * cmd.lat, ty = enSurface ? 0 : sp * cmd.fwd;
  const n = Math.max(1, Math.hypot(tx, ty, tz)), v = VITESSE * (enSurface ? 0.86 : 1); tx *= v / n; tz *= v / n; ty *= v / n;
  if (cmd.haut) ty = Math.max(ty, 2.6); else if (!enSurface && Math.abs(cmd.fwd) < 0.1) ty += 0.35; // le corps remonte doucement
  const k = 1 - Math.exp(-dt * (enSurface ? 3 : 2.1)); S.vx += (tx - S.vx) * k; S.vz += (tz - S.vz) * k;
  if (enSurface) { const but = surf + HAUT_OEIL + 0.035 * Math.sin((S.t = (S.t ?? 0) + dt) * 1.9); S.vy += ((but - S.y) * 7 - S.vy) * (1 - Math.exp(-dt * 6)); } else S.vy += (ty - S.vy) * (1 - Math.exp(-dt * 2.6));
  // le fond, la voûte et les parois : une case où l'on ne tient pas est refusée, axe par axe (on glisse le long)
  const tient = (x, z) => { const e = M.eau(x, z); if (e == null) return false; const f = M.sol(x, z), p = M.plafond(x, z); return p - f > 0.8 && f + 0.42 < Math.min(S.y, e + 0.3) + 0.5 && f < e - 0.15 && S.y < p + 0.5; };
  const nx = S.x + S.vx * dt, nz = S.z + S.vz * dt;
  if (tient(nx, nz)) { S.x = nx; S.z = nz; } else if (tient(nx, S.z)) { S.x = nx; S.vz *= 0.3; } else if (tient(S.x, nz)) { S.z = nz; S.vx *= 0.3; } else { S.vx *= 0.2; S.vz *= 0.2; }
  S.y += S.vy * dt; const f = M.sol(S.x, S.z) + 0.42, p = M.plafond(S.x, S.z) - 0.24;
  if (S.y < f) { S.y = f; S.vy = Math.max(0, S.vy); } if (S.y > p) { S.y = p; S.vy = Math.min(0, S.vy); }
  const e = M.eau(S.x, S.z) ?? surf; if (S.y > e + 0.45) { S.y = e + 0.45; S.vy = Math.min(S.vy, 0); }
  const respire = S.y > e - 0.06; S.air = borne(0, AIR, S.air + (respire ? dt * 12 : -dt)); S.dessous = !respire; S.enSurface = enSurface;
  void dessous; return S;
}

