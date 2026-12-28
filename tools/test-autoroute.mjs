// L'autoroute de Lyon à Chamonix, sur les vraies données : le tracé se suit, la chaussée n'est jamais percée par le sol,
// les tunnels et les ponts ont leurs deux étages. node --test tools/test-autoroute.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path';
import { lireTrace, creerTrace, lireDecor, largeTube } from '../client/src/world/autorouteTrace.js';
import { MONT } from '../shared/alpes.js';
const dir = path.join(import.meta.dirname, '../client/public/autoroute'), T = creerTrace(lireTrace(zlib.inflateSync(fs.readFileSync(path.join(dir, 'trace.bin'))))), J = JSON.parse(fs.readFileSync(path.join(dir, 'index.json')));

test('de Bellecour à Chamonix, d’un seul tenant', () => {
  assert.ok(T.fin > 215000 && T.fin < 232000, `${T.fin}`); const a = T.a(0), b = T.a(T.fin); assert.ok(Math.hypot(a.x, a.z) < 700); assert.ok(Math.hypot(b.x - MONT[0], b.z - MONT[1]) < 1500);
  for (let i = 1; i < T.n; i++) assert.ok(Math.abs(Math.hypot(T.xz[i * 2] - T.xz[i * 2 - 2], T.xz[i * 2 + 1] - T.xz[i * 2 - 1]) - 16) < 1.5, `profil ${i}`);
});
test('un point de la route retrouve son abscisse et son écart', () => {
  for (let s = 6000; s < T.fin - 3000; s += 137) for (const d of [0, 5, -14, 40]) { const p = T.a(s, {}), o = T.projeter(p.x - p.tz * d, p.z + p.tx * d, 205, s, {}); assert.ok(o && Math.abs(o.s - s) < 1.5 && Math.abs(o.d - d) < 0.4, `${s} ${d} → ${o?.s} ${o?.d}`); assert.ok(T.pres(p.x - p.tz * d, p.z + p.tx * d)); }
});
test('pente et courbes d’une vraie autoroute entre Lyon et le Fayet', () => {
  for (let s = 8000; s < 200000; s += 16) { const p = T.a(s, {}); assert.ok(Math.abs(p.pente) < 0.075, `pente ${s} ${p.pente}`); }
  let serres = 0; for (let s = 8000; s < 200000; s += 32) { const a = T.a(s, {}), b = T.a(s + 32, {}), c = Math.abs(a.tx * b.tz - a.tz * b.tx) / 32; if (c > 1 / 180) serres++; } assert.ok(serres < 40, `${serres} tronçons de moins de 180 m de rayon`);
});
test('à ciel ouvert, le sol reste sous la chaussée et la rejoint au bord', () => {
  for (let s = 6000; s < T.fin - 200; s += 41) { if (T.tunnel(s) || T.pont(s)) continue; const p = T.a(s, {}), [i, j] = T.rangs(s); if ((T.fl[i] | T.fl[j]) & 3) continue;
    for (const d of [-p.ga + 0.2, -p.ga / 2, 0, p.dr - 0.2]) assert.ok(T.sol(s, d, p) < T.chaussee(d, p) - 0.1, `${s} ${d}`);
    assert.ok(Math.abs(T.sol(s, p.dr + 1, p) - p.y) < 0.8); assert.ok(T.sol(s, p.dr + 6, p) < p.y + 10.5); }
});
test('deux étages : tube ou montagne, tablier ou vallée', () => {
  const [a, b] = J.tunnels.find((t) => t[1] - t[0] > 3000), s = (a + b) / 2, p = T.a(s, {}); assert.ok(T.tunnel(s)); assert.equal(T.pose(s, 1, p, p.y + 0.2), p.y); assert.ok(T.pose(s, 1, p, p.y + 300) > p.y + 9); assert.ok(T.pose(s, 1, p, undefined, false) > p.y + 9); assert.equal(T.tube(-p.ec, p), -1); assert.equal(T.tube(p.ch / 2 + 20, p), 0); assert.ok(largeTube(p) < p.ec / 2, 'les deux tubes ne se touchent pas');
  const [c, d] = J.ponts.reduce((m, q) => (q[2] > m[2] ? q : m)), t = (c + d) / 2, q = T.a(t, {}); assert.ok(T.pont(t)); assert.equal(T.pose(t, 1, q, q.y + 0.1), q.y); assert.ok(T.pose(t, 1, q, q.y - 30) < q.y - 5);
});
test('décor : un paquet par kilomètre, arbres et maisons lisibles', () => {
  const o = fs.readFileSync(path.join(dir, 'decor.bin')); let na = 0, nb = 0; assert.equal(J.decor.length, Math.ceil(T.n / T.km)); J.decor.forEach(([p, l], k) => { if (k % 9) return; const D = lireDecor(zlib.inflateSync(o.subarray(p, p + l))); na += D.arbres.length / 4; nb += D.maisons.length / 10; for (let i = 0; i < D.arbres.length; i += 4) assert.ok(D.arbres[i] <= 1041 && Math.abs(D.arbres[i + 1]) < 460 && D.arbres[i + 2] < 52); assert.ok(fs.existsSync(path.join(dir, `p${String(k).padStart(3, '0')}.webp`))); }); assert.ok(na > 8000 && nb > 800, `${na} ${nb}`);
});
test('à fond, d’un bout à l’autre, sans sortir de la chaussée', async () => {
  const rayon = (s) => { const p = T.a(s, {}), q = T.a(s + 20, {}); return 20 / Math.max(1e-4, Math.abs(p.tx * q.tz - p.tz * q.tx)); };
  const { stepCar } = await import('../client/src/player/carPhysics.js'), temps = {}, F = J.numeros[J.numeros.findIndex((n) => n[1] === 'N205') + 1][0];
  for (const [nom, S] of Object.entries({ f1: { maxSpeed: 112, acceleration: 28, progressif: true, grip: 17, driftGrip: 1.6, turn: 2.45, brake: 34 }, hyper: { maxSpeed: 70, acceleration: 20, progressif: true, grip: 11, driftGrip: 1.3, turn: 2.3 }, coupe: { maxSpeed: 46, acceleration: 23, grip: 9, driftGrip: 1.25, turn: 2.2 } })) {
    const p0 = T.a(4448, {}), v = { ...S, longue: 1, speed: 20, heading: Math.atan2(-p0.tx, -p0.tz) }, o = {}, dt = 1 / 30; let x = p0.x - p0.tz * 1.75, z = p0.z + p0.tx * 1.75, s = 4448, t = 0, ecart = 0;
    while (s < F - 60 && t < 9000) {
      const V = Math.hypot(v.vx ?? 0, v.vz ?? 0), a = T.a(s + 8 + V * 0.35, {}), e0 = Math.atan2(-(a.x - a.tz * 1.75 - x), -(a.z + a.tx * 1.75 - z)) - v.heading, e = Math.atan2(Math.sin(e0), Math.cos(e0)), p = T.a(s, {});
      let lim = 999; for (let u = 0; u < 400; u += 20) { const R = rayon(s + u); lim = Math.min(lim, Math.sqrt(S.grip * 1.1 * R + 2 * 15 * Math.max(0, u - 15))); }
      stepCar(v, dt, { fwd: V > lim * 1.04 ? -1 : V > lim ? 0 : 1, steer: Math.max(-1, Math.min(1, -e * 6)) }); x += v.vx * dt; z += v.vz * dt; t += dt; assert.ok(T.projeter(x, z, 60, s, o), `${nom} sorti à ${Math.round(s)}`); s = o.s; ecart = Math.max(ecart, Math.abs(o.d - 1.75)); 
    }
    temps[nom] = Math.round(t / 6) / 10; assert.ok(ecart < 5.5, `${nom} : ${ecart.toFixed(1)} m d'écart`);
  }
  console.log('# minutes, du quai Charles-de-Gaulle à Chamonix :', JSON.stringify(temps)); assert.ok(temps.f1 > 30 && temps.f1 < 45 && temps.coupe < 90);
});
