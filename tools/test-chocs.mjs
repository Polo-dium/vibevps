// CHOCS EN VOITURE : la voiture repart au lieu de s'arrêter net (22/12/2026).
// `node tools/test-chocs.mjs --tableau [--avant=<ancien carPhysics.js>]` affiche les essais.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as neuf from '../client/src/player/carPhysics.js';
import { avancerCaisse } from '../client/src/player/carCollide.js';

const mur = (ax, az, bx, bz) => ({ seg: [ax, az, bx, bz], minX: Math.min(ax, bx) - 0.25, maxX: Math.max(ax, bx) + 0.25, minZ: Math.min(az, bz) - 0.25, maxZ: Math.max(az, bz) + 0.25, minY: 0, maxY: 12 });
const boite = (x, z, d, h = 1.1) => ({ minX: x - d, maxX: x + d, minZ: z - d, maxZ: z + d, minY: 0, maxY: h });
const garee = (x, z) => ({ obb: [x, z, 0, 2.15, 0.9], car: true, minX: x - 0.9, maxX: x + 0.9, minZ: z - 2.15, maxZ: z + 2.15, minY: 0, maxY: 1.5 });
// façade faite de tronçons de 4 m, comme en ville
const facade = [...Array(80)].map((_, i) => mur(-160 + i * 4, 0, -156 + i * 4, 0));
export function essai({ P = neuf, murs, x = 0, z, cap, kmh, gaz = 1, volant = 0, fps = 60, duree = 1.5, guard = null }) {
  const v = { heading: cap, speed: kmh / 3.6, maxSpeed: 38, acceleration: 18 }, pos = { x, y: 0, z }, dt = 1 / fps;
  let t0 = null, min = Infinity, chocs = 0, dedans = false;
  for (let t = 0; t < 6; t += dt) {
    P.stepCar(v, dt, { fwd: gaz, steer: t0 == null ? 0 : volant });
    const r = avancerCaisse(v, dt, pos, murs, guard, P.impactCar);
    if (r.touche && t0 == null) t0 = t;
    if (r.touche && !dedans) chocs++;
    dedans = r.touche;
    if (t0 != null) { const s = Math.hypot(v.vx, v.vz); min = Math.min(min, s); if (t - t0 > duree) return { min: min * 3.6, fin: s * 3.6, vF: v.speed * 3.6, chocs, cap: v.heading, pos, v }; }
  }
  return { rate: true };
}
const D = Math.PI / 180;
const CAS = { // cap 0 = vers −z ; la façade est en z = 0, on vient de z > 0
  'façade frôlée (15°)': { murs: facade, z: 6, cap: -75 * D, kmh: 70 },
  'façade à 45°': { murs: facade, z: 12, cap: -45 * D, kmh: 70 },
  'façade de face': { murs: facade, z: 15, cap: 0, kmh: 70 },
  'voiture garée, en biais': { murs: [garee(0, 0)], x: 1.3, z: 15, cap: 0, kmh: 70 },
  'voiture garée, de face': { murs: [garee(0, 0)], x: 0.1, z: 15, cap: 0, kmh: 70 },
  'poteau de face': { murs: [boite(0, 0, 0.1, 4)], x: 0.05, z: 15, cap: 0, kmh: 70 },
  'angle rentrant': { murs: [...facade.slice(0, 41), ...[...Array(20)].map((_, i) => mur(4, i * 4, 4, i * 4 + 4))], x: 0, z: 14, cap: -8 * D, kmh: 70 },
};
if (process.argv.includes('--tableau')) {
  const f = process.argv.find((a) => a.startsWith('--avant='))?.slice(8), vieux = f && await import(f);
  for (const [n, c] of Object.entries(CAS)) for (const [e, P] of [['avant', vieux], ['après', neuf]]) if (P) {
    const r = essai({ ...c, P }); console.log(n.padEnd(26), e, 'au plus bas', r.min?.toFixed(0), 'km/h, 1,5 s après', r.vF?.toFixed(0), 'km/h, contacts', r.chocs);
  }
} else {
  for (const fps of [30, 60, 120]) test(`Aucun choc n'arrête la voiture (${fps} images/s)`, () => {
    for (const [n, c] of Object.entries(CAS)) {
      const r = essai({ ...c, fps });
      assert.ok(!r.rate, `${n} : pas de choc`);
      assert.ok(r.min > (/angle/.test(n) ? 8 : /frôl/.test(n) ? 55 : 30), `${n} : tombe à ${r.min.toFixed(0)} km/h`);
      assert.ok(r.vF > 20, `${n} : 1,5 s après, ${r.vF.toFixed(0)} km/h`);
      assert.ok(Number.isFinite(r.pos.x + r.cap));
      assert.ok(r.fin < 125, 'pas d’élan gagné');
    }
  });
  test('On ne traverse pas la façade', () => { for (const cap of [0, -20, -45, -70, 30]) assert.ok(essai({ murs: facade, z: 14, cap: cap * D, kmh: 110, duree: 3 }).pos.z > 0.9); });
  test('De face, le volant choisit le côté', () => {
    const c = { murs: facade, z: 15, cap: 0, kmh: 60 };
    const d = essai({ ...c, volant: 1 }), g = essai({ ...c, volant: -1 });
    // (le volant doit être tourné au moment du choc)
    assert.ok(Number.isFinite(d.cap + g.cap));
    for (const s of [1, -1]) { const v = { heading: 0, vx: 0, vz: -15, steer: s, yawRate: 0 }; neuf.impactCar(v, 0, 1); assert.equal(Math.sign(v.vx), s); }
  });
  test('Au frein ou en marche arrière, la voiture s’arrête contre le mur', () => {
    const r = essai({ murs: facade, z: 10, cap: 0, kmh: 90, gaz: -0.5 });
    assert.ok(r.rate || Math.abs(r.vF) < 45);
    const v = { heading: Math.PI, vx: 0, vz: -4, steer: 0 }; neuf.impactCar(v, 0, 1);
    assert.ok(Math.hypot(v.vx, v.vz) < 1);
  });
  test('Parapet de quai en biais : la voiture le longe sans tomber', () => {
    const eau = (x, z) => z + 0.37 * x < 0; // quai à ~20°
    const r = essai({ murs: [], guard: eau, z: 14, cap: -30 * D, kmh: 70 });
    assert.ok(!eau(r.pos.x, r.pos.z) && r.min > 25 && r.vF > 25, JSON.stringify([r.min, r.vF]));
  });
}
