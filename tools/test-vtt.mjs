// Piste de la Sarra terrassée dans le relief (pisteVtt.js) et pilotage du VTT (vttPhysique.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { collineFourviere } from '../shared/fourviere.js';
import { planPiste, DEMI } from '../client/src/world/pisteVtt.js';
import { nouveauVtt, pasVtt } from '../client/src/world/vttPhysique.js';

const C = collineFourviere(JSON.parse(fs.readFileSync(new URL('../client/public/fourviere.json', import.meta.url))));
const nu = (x, z) => C.h(x, z);
const P = planPiste(nu), H = (x, z) => P.sol(x, z, nu(x, z));
const dt = 1 / 60;

// pilote automatique de test : vise l'axe `av` mètres devant, freine selon la courbure à venir
function rouler({ guidon = true, prudent = true, max = 200 } = {}) {
  const [x, z] = P.point(2), R = nouveauVtt(x, H(x, z), z, P.cap(2));
  let t = 0, chutes = 0, sauts = 0, vmax = 0, dehors = 0, s = 2;
  while (t < max && s < P.L - 2) {
    const q = P.proche(R.x, R.z);
    if (!q) { dehors += dt; if (!guidon) break; }
    if (q && q.s < s + 25) s = Math.max(s, q.s);
    const v = Math.hypot(R.vx, R.vz), [ax, az] = P.point(s + 3 + v * 0.45);
    let e = Math.atan2(-(ax - R.x), -(az - R.z)) - R.yaw;
    e = Math.atan2(Math.sin(e), Math.cos(e));
    let kM = 0;
    for (let d = 0; d < 4 + v * 1.1; d += 1) { const i = Math.min(P.n - 1, Math.round((s + d) / P.PAS)); kM = Math.max(kM, Math.abs(P.k[i])); }
    const vOk = Math.sqrt(9 / Math.max(kM, 0.004));
    pasVtt(R, dt, { pedale: !prudent || v < vOk * 0.92 ? 1 : 0, frein: prudent && v > vOk ? 1 : 0, dir: guidon ? Math.max(-1, Math.min(1, -e * 3)) : 0, saut: false, av: 0 }, { H, adh: (a, b) => (P.sur(a, b, 0.3) ? 0.85 : 0.55) });
    if (R.evt === 'chute') chutes++;
    if (R.evt === 'reception' && R.saut.t > 0.35) sauts++;
    if (q && Math.abs(q.d) > DEMI + 0.6) dehors += dt;
    vmax = Math.max(vmax, v);
    t += dt;
    assert.ok(Number.isFinite(R.x + R.y + R.z + R.vy), 'valeur non finie');
  }
  return { t, s, chutes, sauts, vmax: vmax * 3.6, dehors };
}

test('la piste descend vraiment le versant', () => {
  assert.ok(P.L > 420 && P.L < 620, `longueur ${P.L}`);
  assert.ok(P.y[0] - P.y[P.n - 1] > 45, `dénivelé ${P.y[0] - P.y[P.n - 1]}`);
  let pire = 0;
  for (let i = 10; i < P.n; i++) pire = Math.max(pire, (P.y[i - 10] - P.y[i]) / (10 * P.PAS));
  assert.ok(pire < 0.5, `pente la plus raide ${pire}`);
});
test('terrassée à plat en travers, raccordée au relief', () => {
  for (let s = 5; s < P.L - 5; s += 7) {
    if (Math.abs(P.k[Math.round(s / P.PAS)]) > 0.02) continue;
    const a = P.point(s, -1.5), b = P.point(s, 1.5);
    assert.ok(Math.abs(H(...a) - H(...b)) < 0.35, `dévers à ${s}`);
  }
  const [x, z] = P.point(100, 20);
  assert.equal(H(x, z), nu(x, z));
});
test('un pilote qui tient le guidon arrive en bas, avec des sauts', () => {
  const r = rouler();
  console.log(r);
  assert.ok(r.s >= P.L - 2.5, `arrêté à ${r.s}`);
  assert.ok(r.t > 30 && r.t < 110, `temps ${r.t}`);
  assert.ok(r.sauts >= 2 && r.chutes === 0);
  assert.ok(r.dehors < 2, `hors piste ${r.dehors} s`);
});
test('elle ne se fait pas toute seule : sans guidon, on sort', () => {
  const r = rouler({ guidon: false });
  assert.ok(r.s < P.L * 0.35, `allé jusqu’à ${r.s}`);
});
test('plein gaz sans freiner : on sort large dans les épingles', () => {
  const a = rouler(), b = rouler({ prudent: false });
  console.log(b);
  assert.ok(b.dehors > a.dehors + 0.4 || b.chutes > 0);
});
test('à l’arrêt sur le plat le vélo ne bouge pas ; le saut décolle', () => {
  const env = { H: () => 0 }, R = nouveauVtt(0, 0, 0, 0), rien = { pedale: 0, frein: 0, dir: 0, saut: false, av: 0 };
  for (let i = 0; i < 120; i++) pasVtt(R, dt, rien, env);
  assert.equal(R.x + R.z, 0);
  for (let i = 0; i < 240; i++) pasVtt(R, dt, { ...rien, pedale: 1 }, env);
  for (let i = 0; i < 30; i++) pasVtt(R, dt, { ...rien, saut: true }, env);
  let h = 0;
  for (let i = 0; i < 90; i++) { pasVtt(R, dt, rien, env); h = Math.max(h, R.y); }
  assert.ok(h > 0.5 && h < 1.4 && !R.air, `hauteur ${h}`);
});
