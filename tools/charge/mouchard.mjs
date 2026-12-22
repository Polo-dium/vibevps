// Chargé avec `node --import` AVANT le serveur testé (tools/charge/lancer.mjs) :
// mesure de l'intérieur, sans toucher au code du serveur. Le tick du monde est
// reconnu à sa période (TICK_MS = 66).
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import fs from 'node:fs';

const vrai = globalThis.setInterval;
let ticks = [], departs = [];
globalThis.setInterval = (fn, ms, ...a) => vrai(ms !== 66 ? fn : (...b) => {
  const t = performance.now();
  departs.push(t);
  try { return fn(...b); } finally { ticks.push(performance.now() - t); }
}, ms, ...a);

const boucle = monitorEventLoopDelay({ resolution: 5 });
boucle.enable();
let cpu0 = process.cpuUsage(), t0 = performance.now(), elu0 = performance.eventLoopUtilization();
const q = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const descripteurs = () => { try { return fs.readdirSync('/proc/self/fd').length; } catch { return 0; } };

process.on('message', (m) => {
  if (m === 'zero') {
    ticks = []; departs = []; boucle.reset();
    cpu0 = process.cpuUsage(); t0 = performance.now(); elu0 = performance.eventLoopUtilization();
    return;
  }
  if (m !== 'releve') return;
  const dt = performance.now() - t0, c = process.cpuUsage(cpu0);
  const ecarts = departs.slice(1).map((d, i) => d - departs[i]);
  process.send({
    cpu: (c.user + c.system) / 1000 / dt * 100,
    occupe: performance.eventLoopUtilization(elu0).utilization * 100,
    rss: process.memoryUsage().rss / 1048576,
    tick: { n: ticks.length, p50: q(ticks, 0.5), p95: q(ticks, 0.95), p99: q(ticks, 0.99), max: Math.max(0, ...ticks) },
    cadence: ecarts.length ? 1000 / (ecarts.reduce((a, b) => a + b, 0) / ecarts.length) : 0,
    boucleP95: boucle.percentile(95) / 1e6,
    fd: descripteurs(),
  });
});
