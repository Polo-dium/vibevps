#!/usr/bin/env node
// BANC DE L'HYPERSPORTIVE dans la vraie ville : garée, prise, conduite (de dos,
// à bord), reposée, vue chez un autre joueur ; niveau du moteur en sortie.
//   node tools/banc-hyper.mjs [--palier=moyen] [--nuit] [--out=banc-hyper]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', 'banc-hyper'), URL = arg('url', 'http://localhost:5173'), NUIT = process.argv.includes('--nuit');
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const [W, H] = arg('size', '1106x740').split('x').map(Number);
const page = await b.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.log('erreur :', e.message));
page.on('console', (m) => { if (/Hypersportive|shader|THREE/i.test(m.text()) && m.type() !== 'log') console.log('console :', m.text().slice(0, 400)); });
await page.addInitScript(([p, nuit]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + (nuit ? 0.75 : 0.3) * 600000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v);
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
    performance.now = () => time;
    window.bancStep = () => { dec += 50; cb(time += 50); };
    return 0;
  };
}, [arg('palier', 'moyen'), NUIT]);
await page.goto(`${URL}/?debug&meteo=clair`);
await page.fill('input[placeholder="Ton pseudo"]', `Hyp${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.motos, null, { timeout: 600000 });
await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, c = g.ctx, rendu = g.post.render;
  window.__tout = (on) => { g.post.render = on ? rendu : () => {}; };
  window.__pas = (n) => { for (let i = 0; i < n; i++) window.bancStep(); };
  window.__tout(false); g.state.pointerLocked = true;
  if (!c.hyper) return 'PAS D\'HYPERSPORTIVE';
  const V = c.hyper.place, A = c.arcadeRepere.monde(0, 0);
  window.__devant = (d, l) => { const s = Math.sin(V.yaw), k = Math.cos(V.yaw), x = V.x - s * d + k * l, z = V.z - k * d - s * l;
    g.controls.teleport(x, c.terrainHeight(x, z), z); g.controls.setLook(Math.atan2(x - V.x, z - V.z), -0.16); };
  window.__devant(4.6, 3.4); window.__pas(130);
  for (let i = 0; i < 60 && !c.hyper.rig?.habillee; i++) { await new Promise((ok) => setTimeout(ok, 250)); window.__pas(6); }
  window.__pas(8);
  return { place: [V.x, V.z].map(Math.round), aArcade: Math.round(Math.hypot(V.x - A[0], V.z - A[1])), aMoi: Math.round(Math.hypot(V.x - g.state.spawn?.x || 0, 0)), habillee: c.hyper.rig?.habillee, visible: c.hyper.rig?.group.visible, loin: !!c.hyper.loin };
})));
const photo = async (nom) => {
  const t = await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise((ok) => setTimeout(ok, 120)); window.__tout(true); window.bancStep(); window.__tout(false);
    const g = window.__game, v = g.controls.vehicle; return { v: Math.round((v?.speed ?? 0) * 3.6), pos: ['x', 'y', 'z'].map((k) => +g.controls.position[k].toFixed(1)), appels: g.state.benchCalls }; });
  await page.screenshot({ path: path.join(OUT, `${nom}.jpg`), quality: 88, type: 'jpeg' });
  console.log(nom, JSON.stringify(t));
};
await photo('garee');
await page.evaluate(() => { window.__devant(-4.4, -3.6); window.__pas(3); }); await photo('garee-arriere');
await page.evaluate(() => { window.__devant(-30, 34); window.__pas(12); }); await photo('garee-loin');
await page.evaluate(async () => { window.__devant(0, 2.2); window.__pas(8); window.__game.ctx.hyper.prendre(); window.__pas(4); await new Promise((ok) => setTimeout(ok, 1500)); window.__game.controls.setPedals(1, 0); window.__pas(16); window.__game.controls.setPedals(0, 0); });
await photo('conduite');
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = false; window.__pas(3); }); await photo('a-bord');
await page.evaluate(() => { const g = window.__game; g.controls.setTouchMove?.(-1, 0); window.__pas(5); }); await photo('a-bord-virage');
await page.evaluate(() => { window.__game.controls.setTouchMove?.(0, 0); });
await page.evaluate(() => { window.__game.controls.vehicle.thirdPerson = true; window.__game.controls.setPedals(0, 1); window.__pas(4); }); await photo('freine');
await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 80 && Math.abs(g.controls.vehicle.speed) > 0.4; i++) window.__pas(1); g.controls.setPedals(0, 0); g.ctx.hyper.prendre(); window.__pas(10); });
await photo('sortie');
// chez un autre joueur
await page.evaluate(async () => { const g = window.__game, n = await import('/src/net.js'), inj = (g.net ?? n.net ?? n).inject ?? n.inject, p = g.controls.position, y = p.y, a = g.controls.yaw;
  const fx = -Math.sin(a), fz = -Math.cos(a);
  inj({ t: 'pjoin', id: 'h1', name: 'Pilote', p: [p.x, y, p.z], ry: 0, bot: 1 });
  window.__autre = () => inj({ t: 'states', s: [['h1', p.x + fx * 7, y, p.z + fz * 7, a + 1.1, 0, 1, a + 1.1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0xe9ebe6]] });
  for (let k = 0; k < 8; k++) { window.__autre(); window.__pas(2); } await new Promise((ok) => setTimeout(ok, 1500)); for (let k = 0; k < 6; k++) { window.__autre(); window.__pas(2); } });
await photo('autre-joueur');
await b.close();
