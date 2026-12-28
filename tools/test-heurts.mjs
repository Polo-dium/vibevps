import test from 'node:test';
import assert from 'node:assert/strict';
import { creerVoiture, heurter, avancer, masseDe, MASSES } from '../client/src/world/voitureCorps.js';
import { avancerCaisse } from '../client/src/player/carCollide.js';

const plat = () => ({ y: 0, gx: 0, gz: 0 });
const garee = (o = {}) => creerVoiture({ x: 0, y: 0, z: 0, yaw: 0, hl: 2.1, hw: 0.9, masse: masseDe(o.type ?? 'berline'), ...o });
// je roule vers −z (cap 0) et je tape l'arrière de c à l'abscisse x
const taper = (type, v, { x = 0, c = garee(), fps = 60, sol = plat, mur, surVoiture } = {}) => {
  const moi = { vx: 0, vz: -v, m: masseDe(type) }, r = heurter(c, moi, 0, 1, x, c.z + c.hl);
  let haut = 0, t = 0; const depart = [c.x, c.z];
  for (; t < 15 && !c.dort; t += 1 / fps) { avancer(c, 1 / fps, sol, mur, surVoiture); haut = Math.max(haut, c.y); assert.ok([c.x, c.y, c.z, c.yaw, c.pitch, c.roll].every(Number.isFinite)); }
  return { c, r, haut, t, dist: Math.hypot(c.x - depart[0], c.z - depart[1]), reste: v - r.perte[1] };
};

test('plus on tape vite, plus elle va loin et haut', () => {
  const D = [5, 10, 20, 35, 60].map((v) => taper('berline', v));
  for (let i = 1; i < D.length; i++) assert.ok(D[i].dist > D[i - 1].dist, D.map((d) => d.dist.toFixed(1)).join(' '));
  assert.ok(D[0].dist > 0.4 && D[0].dist < 3 && D[0].haut === 0, `18 km/h : ${D[0].dist}`);
  assert.ok(D[2].dist > 8 && D[2].dist < 25, `72 km/h : ${D[2].dist}`);
  assert.ok(D[3].haut > 0.4 && D[3].haut < 1.6, `126 km/h : ${D[3].haut} m`);
  assert.ok(D[4].dist < 60, `216 km/h : ${D[4].dist}`);
});
test('selon les masses : le char passe, la moto bute, un SUV bouge moins qu’une citadine', () => {
  const d = (t, o) => taper(t, 15, o);
  assert.ok(d('char').dist > d('berline').dist && d('berline').dist > d('f1').dist && d('f1').dist > d('moto').dist);
  assert.ok(d('char').reste > 14 && d('berline').reste > 7 && d('berline').reste < 11 && d('moto').reste < 5, `${d('berline').reste} ${d('moto').reste}`);
  assert.ok(d('berline', { c: garee({ type: 'citadine' }) }).dist > d('berline', { c: garee({ type: 'suv' }) }).dist);
});
test('la quantité de mouvement est conservée tant que le choc est modéré', () => {
  const c = garee(), m = masseDe('gt'), r = heurter(c, { vx: 0, vz: -9, m }, 0, 1, 0, c.hl);
  assert.ok(Math.abs(m * -9 - (m * (-9 + r.perte[1]) + c.m * c.vz)) < 1e-6);
});
test('tapée sur un coin elle tourne, au milieu non ; elle retombe sur ses roues', () => {
  assert.ok(Math.abs(taper('berline', 15).c.yaw) < 1e-9);
  const a = taper('berline', 15, { x: 0.8 }), b = taper('berline', 15, { x: -0.8 });
  assert.ok(Math.abs(a.c.yaw) > 0.3 && Math.abs(a.c.yaw + b.c.yaw) < 1e-6 && a.c.yaw * b.c.yaw < 0);
  // coup à droite vers l'avant : l'avant part à gauche (cap croissant)
  assert.ok(a.c.yaw > 0, String(a.c.yaw));
  for (const fps of [20, 60, 120]) { const q = taper('gt', 60, { x: 0.8, fps }).c; assert.ok(q.dort && q.y === 0 && Math.abs(q.pitch) < 1e-9 && Math.abs(q.roll) < 1e-9); }
});
test('même trajet à 20, 60 ou 120 images/s', () => { const [a, b, c] = [20, 60, 120].map((fps) => taper('berline', 25, { fps }).dist); assert.ok(Math.abs(a - b) < 0.6 && Math.abs(c - b) < 0.6, `${a} ${b} ${c}`); });
test('un mur l’arrête, elle ne le traverse jamais', () => {
  const mur = (x, z, r) => (z - r < -6 ? { nx: 0, nz: 1, e: -6 - (z - r) } : null);
  for (const v of [10, 30, 70]) { const { c } = taper('char', v, { x: 0.5, mur }); assert.ok(c.dort && c.z - 0.85 > -6.05, `${c.z}`); }
});
test('en pente elle suit le sol, un rebord haut la retient, un vide la laisse tomber', () => {
  const p = taper('berline', 15, { sol: (x, z) => ({ y: -z * 0.1, gx: 0, gz: -0.1 }) }).c; assert.ok(p.dort && Math.abs(p.y + p.z * 0.1) < 0.02 && p.pitch > 0.05, `${p.y} ${p.z} ${p.pitch}`);
  assert.ok(taper('berline', 15, { sol: (x, z) => ({ y: z < -4 ? 1.5 : 0, gx: 0, gz: 0 }) }).c.z > -4.6);
  const v = taper('berline', 20, { sol: (x, z) => ({ y: z < -4 ? -3 : 0, gx: 0, gz: 0 }) }).c; assert.ok(v.dort && v.y === -3);
});
test('tapée, elle en pousse une autre', () => {
  const b = garee({ z: -6 }), c = garee(); let touchee = false;
  const mur = (x, z, r) => { const dz = z - r - (b.z + b.hl); return !touchee && dz < 0 ? { nx: 0, nz: 1, e: -dz, b } : null; };
  taper('berline', 22, { c, mur, surVoiture: (o, nx, nz, px, pz) => { touchee = true; const r = heurter(o, c, nx, nz, px, pz); if (r) { c.vx += r.perte[0]; c.vz += r.perte[1]; } return !!r; } });
  assert.ok(touchee && b.vz < -4 && !b.dort);
});
test('avancerCaisse : une voiture poussée laisse passer, le crochet reçoit le contact', () => {
  const box = { minX: -1, maxX: 1, minZ: -8, maxZ: -4, minY: 0, maxY: 1.4, car: true, obb: [0, -6, 0, 2, 0.9], prendre: () => null }, pos = { x: 0, y: 0, z: 0 };
  const v = { vx: 0, vz: -20, speed: 20, heading: 0, halfL: 2.1, halfW: 0.9 }; let vu = null;
  const r = avancerCaisse(v, 0.2, pos, [box], null, undefined, null, (b, w, p, nx, nz, px, pz, e) => { vu ??= [nx, nz, px, pz, e]; return { force: 9, dx: 0, dz: 0 }; });
  assert.ok(vu && vu[1] > 0.99 && Math.abs(vu[3] + 4) < 0.01 && r.impact === 9 && r.voiture && !r.touche && pos.z < -3.9);
});
test('toutes les sortes du jeu ont une masse', async () => { const { CAR_KINDS } = await import('../client/src/player/enginCodes.js'); for (const k of CAR_KINDS) assert.ok(MASSES[k] > 100, k); });
