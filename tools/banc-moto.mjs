#!/usr/bin/env node
// BANC MOTO ET VOITURE dans la vraie ville : prend une machine, suit une rue au
// pilote automatique, photographie de dos, penché, à bord, garée et chez les autres.
//   node tools/banc-moto.mjs [--palier=moyen] [--quoi=moto|voiture] [--nuit] [--out=banc-moto]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', 'banc-moto'), URL = arg('url', 'http://localhost:5173');
const photos = arg('photos', '').split(',').filter(Boolean).map((t) => { const [c, s, v] = t.split(':'); return { c: +c, s: +s, v: v ?? 'dos' }; });
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const [W, H] = arg('size', '1106x835').split('x').map(Number);
const page = await b.newPage({ viewport: { width: W, height: H }, hasTouch: process.argv.includes('--tactile') });
page.on('pageerror', (e) => console.log('erreur :', e.message));
page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) console.log('console :', m.text().slice(0, 400)); });
await page.addInitScript(([p, process_nuit]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + (process_nuit ? 0.75 : 0.3) * 600000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v);
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
    performance.now = () => time;
    window.bancStep = () => { dec += 50; cb(time += 50); };
    return 0;
  };
}, [arg('palier', 'moyen'), process.argv.includes('--nuit')]);
await page.goto(`${URL}/?debug&meteo=${arg('meteo', 'clair')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Vtt${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.motos, null, { timeout: 600000 });
await page.waitForTimeout(4000);
const quoi = arg('quoi', 'moto');
console.log(JSON.stringify(await page.evaluate(async (quoi) => {
  const g = window.__game, c = g.ctx, rendu = g.post.render;
  window.__tout = (on) => { g.post.render = on ? rendu : () => {}; };
  window.__tout(false);
  g.state.pointerLocked = true;
  // une vraie rue, large, longue, avec un coude : prolongée par ses voisines
  const R = (c.streetRoads ?? []).filter((r) => r.w >= 5.5 && !r.t && !r.b && !r.m);
  const bouts = new Map(), cle = (x, z) => `${Math.round(x)},${Math.round(z)}`;
  for (const r of R) { const n = r.p.length; for (const [a, d] of [[0, 1], [n - 2, -1]]) { const k = cle(r.p[a], r.p[a + 1]); (bouts.get(k) ?? bouts.set(k, []).get(k)).push([r, d]); } }
  let best = null;
  for (const r0 of R) {
    if (Math.hypot(r0.p[0], r0.p[1]) > 900) continue;
    const pts = [], vu = new Set(); let r = r0, d = 1;
    for (let n = 0; n < 14 && r; n++) {
      vu.add(r); const q = []; for (let i = 0; i < r.p.length; i += 2) q.push([r.p[i], r.p[i + 1]]); if (d < 0) q.reverse();
      pts.push(...q); const e = q.at(-1);
      const nx = (bouts.get(cle(...e)) ?? []).find(([s]) => !vu.has(s)); r = nx?.[0]; d = nx?.[1];
    }
    let L = 0, T = 0; for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (i > 1) { const a = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) - Math.atan2(pts[i - 1][1] - pts[i - 2][1], pts[i - 1][0] - pts[i - 2][0]); T += Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); } }
    const note = Math.min(L, 900) + Math.min(T, 4) * 90 - Math.max(0, T - 5) * 200;
    if (!best || note > best.note) best = { note, pts, L, T };
  }
  // tracé rééchantillonné tous les 2 m
  const tr = []; { let reste = 0; const p = best.pts; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let s = reste; s < l; s += 2) tr.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * s / l, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * s / l]); reste = (reste - l) % 2; if (reste < 0) reste += 2; } }
  const [x, z] = tr[1], cap = Math.atan2(-(tr[4][0] - x), -(tr[4][1] - z));
  if (quoi === 'moto') { const m = c.motos.liste[0]; g.controls.teleport(m.x + 1, c.terrainHeight(m.x, m.z), m.z); window.bancStep(); c.motos.prendre(0); } else {
    const M = await import('/src/world/carModels.js'), S = M.carSpec('berline'), a = { position: new (g.camera.position.constructor)(x, c.terrainHeight(x, z), z) };
    c.startDrive({ heading: cap, speed: 0, thirdPerson: true, kind: 'berline', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('berline'), rig: M.takeSharedRig(c.scene, 'berline', 0xb02020) }, a);
  }
  g.controls.teleport(x, c.terrainHeight(x, z), z);
  const v = g.controls.vehicle; v.heading = cap;
  let i = 0; const J = window.__J = { vmax: 0, leanMax: 0, chocs: 0, t: 0, nan: 0, sautCam: 0 };
  const cc = v.onCrash; v.onCrash = (k) => { J.chocs++; cc?.(k); };
  let camAv = null;
  window.__avance = (n, stop) => { for (let k = 0; k < n; k++) {
    const p = g.controls.position, s = Math.hypot(v.vx ?? 0, v.vz ?? 0);
    while (i < tr.length - 1 && Math.hypot(tr[i][0] - p.x, tr[i][1] - p.z) < 6 + s * 0.35) i++;
    let e = Math.atan2(-(tr[i][0] - p.x), -(tr[i][1] - p.z)) - v.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    const loin = tr[Math.min(tr.length - 1, i + Math.round(s * 0.5))]; let e2 = Math.atan2(-(loin[0] - p.x), -(loin[1] - p.z)) - v.heading; e2 = Math.abs(Math.atan2(Math.sin(e2), Math.cos(e2)));
    const ok = Math.max(8, 30 - e2 * 28);
    g.controls.setTouchMove(0, Math.max(-1, Math.min(1, -e * 2.6))); g.controls.setPedals(s < ok ? 1 : 0, s > ok + 4 ? 1 : 0);
    window.bancStep(); J.t += 0.05;
    J.vmax = Math.max(J.vmax, s * 3.6); J.leanMax = Math.max(J.leanMax, Math.abs(v.lean ?? 0) * 57.3);
    if (!Number.isFinite(p.x + g.camera.position.x)) J.nan++;
    const q = g.camera.position, rel = [q.x - p.x, q.y - p.y, q.z - p.z]; if (camAv) J.sautCam = Math.max(J.sautCam, Math.hypot(rel[0] - camAv[0], rel[1] - camAv[1], rel[2] - camAv[2])); camAv = rel;
    if (stop?.(v, s) || i >= tr.length - 1) return true;
  } return false; };
  return { motos: c.motos.liste.length, L: Math.round(best.L), T: best.T.toFixed(1), n: tr.length, moto0: [c.motos.liste[0].x | 0, c.motos.liste[0].z | 0] };
}, quoi)));
const photo = async (nom) => {
  await page.evaluate(async () => { for (let i = 0; i < 6; i++) await new Promise((ok) => setTimeout(ok, 150)); window.__tout(true); window.bancStep(); window.__tout(false); });
  await page.screenshot({ path: path.join(OUT, `${quoi}-${nom}.jpg`), quality: 88, type: 'jpeg' });
  console.log(nom, JSON.stringify(await page.evaluate(() => ({ ...window.__J, v: Math.round((window.__game.controls.vehicle?.speed ?? 0) * 3.6), lean: ((window.__game.controls.vehicle?.lean ?? 0) * 57.3).toFixed(0), pos: ['x', 'z'].map((k) => Math.round(window.__game.controls.position[k])) }))));
};
await page.evaluate(() => window.__avance(60)); await page.waitForTimeout(3000);
await photo('dos');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = false; window.__avance(30); }); await photo('bord-droit');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = true; window.__J.sautCam = 0; });
await page.evaluate(() => window.__avance(900, (v, s) => s > 9 && Math.abs(v.lean ?? (v.yawRate ?? 0) * 0.4) > 0.38)); await photo('virage');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = false; window.__avance(25); }); await photo('bord');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = true; window.__avance(1500); }); await photo('fin');
if (quoi === 'moto') {
  await page.evaluate(() => { const g = window.__game, c = g.ctx; c.motos.descendre(); g.controls.setPedals(0, 0); g.controls.setTouchMove(0, 0);
    const m = c.motos.liste[1]; g.controls.teleport(m.x + 2.6, c.terrainHeight(m.x, m.z), m.z + 1.6); g.controls.setLook(Math.atan2(2.6, 1.6), -0.35); for (let i = 0; i < 8; i++) window.bancStep(); });
  await photo('garee');
  // un autre joueur passe devant nous
  await page.evaluate(async () => { const g = window.__game, n = g.net ?? await import('/src/net.js').then((m) => m.net ?? m), p = g.controls.position, y = p.y, a = g.controls.yaw;
    const inj = n.inject ?? (await import('/src/net.js')).inject;
    inj({ t: 'pjoin', id: 'm1', name: 'Motard', p: [p.x, y, p.z], ry: 0, bot: 1 });
    const fx = -Math.sin(a), fz = -Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a), vry = a - Math.PI / 2;
    window.__autre = (k) => { const u = -4 + k * 0.5; inj({ t: 'states', s: [['m1', p.x + fx * 4.6 + rx * u, y, p.z + fz * 4.6 + rz * u, vry + k * 0.02, 0, 1, vry + k * 0.02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0x1e5fb8]] }); };
    for (let k = 0; k < 9; k++) { window.__autre(k); window.bancStep(); window.bancStep(); } });
  await page.waitForTimeout(6000);
  await page.evaluate(() => { for (let k = 0; k < 10; k++) { window.__autre(k); window.bancStep(); } });
  await photo('autre');
}
await b.close();
