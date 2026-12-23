// Banc de la conduite, sans rendu : node tools/banc-conduite.mjs [--avant=<ancien carPhysics.js>]
// Relève ce que la main ressent : freinages, reprises, rayon des virages, vivacité
// du volant, dérapages involontaires — à refaire après tout réglage de stepCar.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1];
const P = [['maintenant', await import('../client/src/player/carPhysics.js')]];
if (arg('avant')) P.unshift(['avant', await import(pathToFileURL(path.resolve(arg('avant'))))]);
const BERLINE = { maxSpeed: 38, acceleration: 18, grip: 8.5, driftGrip: 1.45, turn: 2.1 };
const KMH = 3.6, dt = 1 / 60;
const roule = (step, v, sec, cmd, vu) => { let x = 0, z = 0; for (let t = 0; t < sec; t += dt) { step(v, dt, typeof cmd === 'function' ? cmd(t, v) : cmd); x += v.vx * dt; z += v.vz * dt; if (vu?.(t, v, x, z)) return { t, x, z }; } return { t: sec, x, z }; };
for (const [nom, { stepCar }] of P) {
  const l = [], neuve = (kmh, plus) => ({ heading: 0, speed: kmh / KMH, ...BERLINE, ...plus });
  for (const k of [50, 100]) { const r = roule(stepCar, neuve(0), 20, { fwd: 1 }, (t, v) => v.speed * KMH >= k); l.push(`0→${k} : ${r.t.toFixed(1)} s`); }
  for (const k of [50, 100, 130]) { const r = roule(stepCar, neuve(k), 20, { fwd: -1 }, (t, v) => v.speed < 0.7); l.push(`${k}→0 : ${r.t.toFixed(1)} s, ${Math.hypot(r.x, r.z).toFixed(0)} m`); }
  for (const k of [30, 50, 90, 130]) {
    const v = neuve(k); let gliss = null;
    roule(stepCar, v, 2.5, (t, w) => ({ fwd: w.speed * KMH < k ? 0.9 : 0, steer: 1 }), (t, w) => { if (w.drifting) gliss ??= t; });
    const s = Math.hypot(v.vx, v.vz), w = Math.abs(v.yawRate);
    l.push(`virage à fond ${k} : rayon ${(s / w).toFixed(0)} m, ${(s * w / 9.81).toFixed(1)} g`);
  }
  for (const k of [50, 110]) { const v = neuve(k); roule(stepCar, v, 1, (t) => ({ fwd: 0.6, steer: t < 0.12 ? 1 : 0 })); l.push(`petit coup de volant (0,12 s) à ${k} : cap dévié de ${(Math.abs(v.heading) * 57.3).toFixed(1)}°`); }
  { const v = neuve(100); let d = null; roule(stepCar, v, 4, { fwd: 1, steer: 1 }, (t, w) => { if (w.drifting) { d = t; return true; } }); l.push(`plein gaz + plein volant : dérapage involontaire ${d == null ? 'jamais' : `à ${d.toFixed(2)} s`}`); }
  { const v = neuve(80); let m = 0; roule(stepCar, v, 1.4, (t) => ({ fwd: 1, steer: 1, handbrake: t < 0.35 }), (t, w) => { m = Math.max(m, Math.abs(w.slip)); }); l.push(`frein à main 0,35 s à 80 : angle ${(m * 57.3).toFixed(0)}°, reste ${(Math.hypot(v.vx, v.vz) * KMH).toFixed(0)} km/h`); }
  console.log(`\n${nom}\n  ${l.join('\n  ')}`);
}
