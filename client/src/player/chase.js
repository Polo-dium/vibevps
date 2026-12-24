import { touchesXZ } from './colShape.js';

// Seulement en balade. Les interactions et le réseau gardent le point de vue des yeux.
export function canFollow(ctx, state, controls, heldRadio) {
  return !(ctx.inHiFi || ctx.hideSelfBody || ctx.grimpe || ctx.inPocketHidden || controls.vehicle ||
    controls.flying || controls.parachuteOpen || state.driving || state.killcam ||
    state.photoMode || state.tournage || state.weaponEquipped || state.tagMode ||
    state.rangeSession || heldRadio);
}

// Le pas est inférieur au rayon pour ne pas sauter une cloison mince.
export function clearFraction(ctx, eye, dx, dy, dz) {
  const r = 0.21, steps = Math.ceil(Math.hypot(dx, dy, dz) / 0.14);
  const local = ctx.colliders.nearby(eye.x, eye.z, 5);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = eye.x + dx * t, y = eye.y + dy * t, z = eye.z + dz * t;
    if (y <= (ctx.terrainHeight?.(x, z) ?? 0) + r) return (i - 1) / steps;
    for (const b of local) {
      if (y + r > b.minY && y - r < b.maxY && touchesXZ(b, x, z, r)) return (i - 1) / steps;
    }
  }
  return 1;
}

export function createChase(ctx, camera) {
  const eye = camera.position.clone();
  let reach = 0, stride = 0, active = false;
  function begin(dt, enabled, speed) {
    if (!enabled) {
      reach = stride = 0;
      return false;
    }
    eye.copy(camera.position);
    stride += (Math.min(1, speed / 6) - stride) * (1 - Math.exp(-4 * dt));
    // Épaule droite, léger recul à la course. Aucun retard sur la souris.
    const { x: pitch, y: yaw } = camera.rotation;
    // Pieds dans le cadre au champ standard PC (75°) et tactile (82°).
    const span = Math.tan((camera.fov ?? 75) * Math.PI / 360);
    const back = Math.min(4, Math.max(2.35, 2.38 / span)) + 0.36 * stride;
    const up = 0.44, side = 0.48;
    const horizontal = back * Math.cos(pitch) + up * Math.sin(pitch);
    const dx = Math.sin(yaw) * horizontal + Math.cos(yaw) * side;
    const dy = -Math.sin(pitch) * back + Math.cos(pitch) * up;
    const dz = Math.cos(yaw) * horizontal - Math.sin(yaw) * side;
    const limit = clearFraction(ctx, eye, dx, dy, dz);
    // Rentrée immédiate, sortie amortie. Hystérésis au seuil de passage aux yeux.
    const threshold = reach ? 0.38 : 0.49;
    reach = limit < threshold ? 0 : reach
      ? Math.min(limit, reach + (limit - reach) * (1 - Math.exp(-6 * dt)))
      : Math.min(limit, 0.55);
    if (!reach) return false;
    camera.position.set(eye.x + dx * reach, eye.y + dy * reach, eye.z + dz * reach);
    active = true;
    return true;
  }
  function end() {
    if (!active) return;
    camera.position.copy(eye);
    camera.updateMatrixWorld();
    active = false;
  }
  return { begin, end };
}
