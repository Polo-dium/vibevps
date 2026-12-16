import { touchesXZ } from '../player/colShape.js';

// Estimation locale de l'ombre portée. Aucune lecture GPU ni lumière en plus.
// Les intensités de base sont réinitialisées par updateEnvironment à chaque image.
export function createDaylight(ctx) {
  let shade = 0, target = 0, timer = 0;
  return function adapt(dt, eye, env, renderer, sun, hemi, fill, enabled) {
    if (!enabled || ctx.inHiFi || !env.daylight) {
      shade = target = timer = 0;
      return;
    }
    const dir = env.sunDir;
    timer -= dt;
    if (timer <= 0) {
      timer = 0.14;
      target = 0;
      const nearby = ctx.colliders.nearby(eye.x, eye.z, 14);
      shadow: for (let d = 0.5; d <= 13; d += 0.5) {
        const y = eye.y + dir.y * d;
        for (const b of nearby) {
          if (y > b.minY && y < b.maxY &&
              touchesXZ(b, eye.x + dir.x * d, eye.z + dir.z * d, 0.26)) {
            target = 1;
            break shadow;
          }
        }
      }
    }
    shade += (target - shade) * (1 - Math.exp(-dt * (target ? 2.3 : 5)));
    const clear = env.daylight * (1 - Math.min(1, Math.max(env.overcast || 0, env.storm || 0)));
    // Lumière rasante plus dorée, ciel légèrement plus froid, rebond au sol.
    const gold = clear * (0.25 + 0.75 * Math.max(0, 1 - dir.y * 1.8));
    sun.color.r *= 1 + 0.11 * gold;
    sun.color.b *= 1 - 0.16 * gold;
    hemi.color.b *= 1 + 0.07 * clear;
    hemi.groundColor.r *= 1 + 0.12 * gold;
    fill.intensity *= 1 + 0.17 * shade * clear;
    renderer.toneMappingExposure *= 1 + clear * (0.18 * shade - 0.04);
  };
}
