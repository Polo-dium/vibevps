#!/usr/bin/env node
// BANC DE LA ROUTE DES ALPES, à moto ou en voiture : pilote automatique du départ
// à l'arrivée, chrono, chocs, photos (grille, de dos, à bord, tunnel, arrivée, descendu).
//   node tools/banc-route.mjs [--quoi=moto|sport|coupe…] [--palier=bas] [--out=/tmp/route]
//   --ville=montsdor : la même chose sur la course de côte de Limonest (épingles prises plus lentement)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/route'), QUOI = arg('quoi', 'moto'), VILLE = arg('ville', 'route'), OR = VILLE === 'montsdor';
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1106, height: 700 }, hasTouch: process.argv.includes('--tactile') });
page.on('pageerror', (e) => console.log('erreur :', e.message));
await page.addInitScript(([p, quoi]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + 180000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1'], ['lyon_arcade_tutorial_v1', '9'], ['lyon_tuto_v1', '1'], ['lyon_route_voiture', quoi]]) localStorage.setItem(k, v);
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.ctx) return raf(cb);
    performance.now = () => time;
    window.bancStep = () => { dec += 33; cb(time += 33); };
    return 0;
  };
}, [arg('palier', 'bas'), QUOI]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?ville=${VILLE}&debug&meteo=clair`);
await page.fill('input[placeholder="Ton pseudo"]', `Rte${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.course, null, { timeout: 600000 });
await page.waitForTimeout(3000);
await page.evaluate((LENT) => {
  const g = window.__game, c = g.ctx, rendu = g.post.render, C = c.course.data, n = C.xs.length;
  window.__tout = (on) => { g.post.render = on ? rendu : () => {}; };
  window.__tout(false);
  g.state.pointerLocked = true;
  const J = window.__J = { chocs: 0, nan: 0, vmax: 0, lat: 0, t: 0 };
  let i = 0;
  window.__pos = () => i * C.step;
  window.__avance = (N, stop) => { const v = g.controls.vehicle; if (!v.__b) { v.__b = 1; const o = v.onCrash; v.onCrash = (k) => { J.chocs++; o?.(k); }; }
    for (let k = 0; k < N; k++) {
      const p = g.controls.position, s = Math.hypot(v.vx ?? 0, v.vz ?? 0);
      let bd = 1e9, b = i; for (let q = Math.max(0, i - 15); q < Math.min(n, i + 60); q++) { const d = (C.xs[q] - p.x) ** 2 + (C.zs[q] - p.z) ** 2; if (d < bd) { bd = d; b = q; } } i = b;
      J.lat = Math.max(J.lat, Math.sqrt(bd));
      const a = Math.min(n - 1, i + Math.round((8 + s * 0.45) / C.step));
      const err = (q) => { const e = Math.atan2(-(C.xs[q] - p.x), -(C.zs[q] - p.z)) - v.heading; return Math.atan2(Math.sin(e), Math.cos(e)); };
      const e2 = Math.abs(err(Math.min(n - 1, i + Math.round((20 + s * 1.6) / C.step)))), ok = LENT ? Math.max(8.5, 40 - e2 * 42) : Math.max(18, 62 - e2 * 70);
      g.controls.setTouchMove(0, Math.max(-1, Math.min(1, -err(a) * 3))); g.controls.setPedals(s < ok ? 1 : 0, s > ok + 3 ? 1 : 0);
      window.bancStep(); J.t += 0.033; J.vmax = Math.max(J.vmax, s * 3.6);
      if (!Number.isFinite(p.x + g.camera.position.x)) J.nan++;
      if (stop?.(i * C.step, v)) return true;
    } return false; };
}, OR);
const photo = async (nom) => {
  await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise((ok) => setTimeout(ok, 120)); window.__tout(true); const g = window.__game; for (let i = 0; i < 9; i++) { if (g.controls.vehicle) window.__avance(1); else window.bancStep(); } window.__tout(false); });
  await page.screenshot({ path: path.join(OUT, `${QUOI}-${nom}.jpg`), quality: 86, type: 'jpeg' });
  console.log(nom, JSON.stringify(await page.evaluate(() => ({ ...window.__J, s: Math.round(window.__pos()), v: Math.round((window.__game.controls.vehicle?.speed ?? 0) * 3.6), hud: document.querySelector('#course-hud')?.innerText.replace(/\s+/g, ' '), y: +(window.__game.controls.position.y - window.__game.ctx.terrainHeight(window.__game.controls.position.x, window.__game.controls.position.z)).toFixed(2) }))));
};
await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 4; i++) bancStep(); });
await photo('grille');
await page.evaluate(() => { window.__game.ctx.course.monter(); window.__game.controls.vehicle.thirdPerson = true; });
await page.evaluate(() => __avance(30)); await page.waitForTimeout(4000);
await photo('tunnel');
await page.evaluate(() => __avance(4000, (s) => s > (__game.ctx.course.data.L < 5000 ? 900 : 1500))); await photo('dos');
await page.evaluate(() => { __game.controls.vehicle.thirdPerson = false; __avance(400, (s, v) => Math.abs(v.lean ?? 1) > 0.25); }); await photo('bord');
await page.evaluate(() => { __game.controls.vehicle.thirdPerson = true; __avance(9000, (s, v) => s > (__game.ctx.course.data.L < 5000 ? 1500 : 3000) && Math.abs(v.lean ?? 1) > 0.4); }); await photo('virage');
const fini = await page.evaluate(() => { for (let k = 0; k < 40; k++) if (__avance(600, () => __game.ctx.course.R.phase === 'fini')) return true; return false; });
console.log('arrivée :', fini, JSON.stringify(await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /lyon_(route|cote)/.test(k)).map((k) => [k, localStorage.getItem(k).slice(0, 80)])))));
await photo('arrivee');
await page.evaluate(() => { const g = __game; g.controls.setPedals(0, 0); g.controls.setTouchMove(0, 0); const v = g.controls.vehicle; v.vx = v.vz = v.speed = 0; g.ctx.course.descendre(); for (let k = 0; k < 20; k++) bancStep(); });
await photo('descendu');
console.log('à pied', JSON.stringify(await page.evaluate(() => ({ conduit: __game.state.driving, pose: !!__game.ctx.selfPose }))));
// la machine garée, vue de côté, puis le panneau de choix
await page.evaluate(() => { const g = __game, p = g.controls.position.clone(); g.controls.teleport(p.x + 1.6, p.y, p.z + 2.6); let m = null; g.ctx.scene.traverse((o) => { if (!m && o.visible && (o.name === 'moto-garee' || o === g.ctx.course.machine?.groupe)) m = o; }); if (m) g.controls.setLook(Math.atan2(g.controls.position.x - m.position.x, g.controls.position.z - m.position.z), -0.3); for (let k = 0; k < 8; k++) bancStep(); });
await photo('garee');
await page.evaluate(() => { __game.ctx.course.reprendre(); __game.ctx.interactables.find((i) => /Choisir voiture ou moto/.test(i.label)).action(); for (let k = 0; k < 8; k++) bancStep(); });
await photo('choix');
await b.close();
