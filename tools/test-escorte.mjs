// Rejoindre un joueur en vol et tenir la patrouille (client/src/player/escorte.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { ARRIERE, COTE, creerEscorte, creerHorloge, pasEscorte, place } from '../client/src/player/escorte.js';
import { ligneEtat } from '../server/src/etats.js';
const long = (v) => Math.hypot(...v), DT = 1 / 60;
// un meneur qui suit une loi de vitesse et de cap ; nous partons d'où l'on veut
function vol({ p = [0, 800, 0], v = [0, 0, -90], lui, sol = () => 0, max = 300, min = 78, t = 60, cote = 1, bruit = 0 }) {
  const S = creerEscorte(cote), moi = { p: [...p], v: [...v] }, L = { p: [...lui.p], cap: lui.cap ?? 0 }; let r, dMax = 0, hMin = 1e9, prochesT = 0, gMax = 0; const tr = [];
  for (let i = 0; i < t / DT; i++) {
    const T = i * DT, s = lui.vit(T), w = lui.vire?.(T) ?? 0, m = lui.monte?.(T) ?? 0; L.cap += w * DT; const c = Math.cos(m); L.v = [-Math.sin(L.cap) * s * c, Math.sin(m) * s, -Math.cos(L.cap) * s * c];
    for (let k = 0; k < 3; k++) L.p[k] += L.v[k] * DT; const b = bruit ? [0, 1, 2].map((k) => bruit * Math.sin(T * 23 + k * 2)) : [0, 0, 0];
    r = pasEscorte(S, moi, { p: L.p.map((x, k) => x + b[k]), v: L.v, cap: L.cap, haut: [0, 1, 0] }, DT, { max, min, plafond: 12000, sol });
    gMax = Math.max(gMax, long(r.v.map((x, k) => x - moi.v[k])) / DT); moi.v = r.v; for (let k = 0; k < 3; k++) moi.p[k] += moi.v[k] * DT; hMin = Math.min(hMin, moi.p[1] - sol(moi.p[0], moi.p[2])); tr.push({ d: r.d, phase: r.phase, tropVite: r.tropVite });
    if (T > t - 10) { dMax = Math.max(dMax, r.d); prochesT = Math.min(prochesT || 1e9, Math.hypot(...moi.p.map((x, k) => x - L.p[k]))); }
  }
  return { ...r, moi, L, dMax, hMin, proche: prochesT, gMax, tr };
}
test('place : derrière et de côté, au-dessus quand le sol est près', () => {
  const l = { p: [0, 500, 0], v: [0, 0, -150], cap: 0 }, a = place(l, 1, 500), b = place(l, -1, 40);
  assert.deepEqual(a.map(Math.round), [COTE, 497, ARRIERE]); assert.ok(b[0] === -COTE && b[1] > 500);
});
test('à 8 km, plus lent que notre pointe : on le rejoint et on se range', () => { const r = vol({ lui: { p: [6000, 1500, -5000], vit: () => 170 }, t: 90 }); assert.equal(r.phase, 'patrouille'); assert.ok(r.dMax < 6, r.dMax); assert.ok(r.proche > 20); });
test('il file à pleine vitesse : on lui court après sans tricher ; il lève le pied, on le rejoint', () => {
  const r = vol({ lui: { p: [0, 900, -3000], vit: (t) => (t < 30 ? 300 : 200) }, t: 100 });
  assert.ok(r.tr[1200].tropVite && r.tr[1200].d > 2500); assert.equal(r.phase, 'patrouille'); assert.ok(r.dMax < 8);
});
test('en patrouille, il accélère, vire et monte : on reste avec lui', () => {
  const r = vol({ p: [40, 795, 60], v: [0, 0, -150], lui: { p: [0, 800, 0], vit: (t) => 150 + Math.min(110, Math.max(0, t - 10) * 12), vire: (t) => (t > 22 && t < 40 ? 0.22 : 0), monte: (t) => (t > 44 && t < 55 ? 0.35 : 0) }, t: 70 });
  const pire = Math.max(...r.tr.slice(600).map((x) => x.d)); assert.ok(pire < 45, `écart au pire ${pire}`); assert.ok(r.dMax < 6); assert.ok(r.gMax <= 96);
});
test('jamais dans la montagne', () => { const sol = (x, z) => 1500 * Math.exp(-(((z + 5000) / 1500) ** 2)); const r = vol({ p: [0, 400, 0], sol, lui: { p: [0, 700, -11000], vit: () => 120 }, t: 90 }); assert.ok(r.hMin > 8, r.hMin); });
test('positions qui tremblent (réseau) : pas de secousses', () => { const r = vol({ p: [30, 797, 40], v: [0, 0, -200], lui: { p: [0, 800, 0], vit: () => 200 }, t: 20, bruit: 0.8 }); assert.ok(r.dMax < 6); });
test('trop lent pour un chasseur : on le dit, on ne décroche pas', () => { const r = vol({ lui: { p: [500, 800, -500], vit: () => 40 }, t: 40 }); assert.ok(r.tropLent && long(r.moi.v) > 77); assert.ok(r.dMax < 420 && r.proche > 120, `${r.dMax} ${r.proche}`); });
test('horloge de l’expéditeur : régulière malgré un réseau capricieux, et au tour du compteur', () => {
  const h = creerHorloge(); let av = null, pire = 0;
  for (let i = 0; i < 600; i++) { const ms = (999000 + i * 66) % 1000000, now = 50 + i * 0.066 + 0.05 + (i % 7 === 0 ? 0.06 : 0.01 * (i % 3)); const t = h(ms, now); if (av != null && i > 30) pire = Math.max(pire, Math.abs(t - av - 0.066)); av = t; }
  assert.ok(pire < 0.03, pire);
});
test('le champ arrive en fin de ligne, et rien quand on est à pied', () => { const e = { p: [1, 2, 3], ry: 0, m: 0 }; assert.equal(JSON.parse(ligneEtat('a', { ...e, veh: 2, tv: 1234 })).at(-1), 1234); assert.equal(JSON.parse(ligneEtat('a', e)).length, 6); });
