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
