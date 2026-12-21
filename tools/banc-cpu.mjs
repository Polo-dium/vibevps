#!/usr/bin/env node
// BANC PROCESSEUR (21/12/2026) : temps JavaScript d'une image, par fonction. Les
// captures de Polo (tablette, 30 à 45 images/s) affichaient 11 à 19 ms par image :
// c'est le processeur qui tient la cadence, pas les triangles. Le rendu logiciel
// du banc ne compte pas (autre processus) ; les millisecondes ne sont pas celles
// de la tablette, seulement la RÉPARTITION et l'écart entre deux versions.
//   npm run dev, puis node tools/banc-cpu.mjs [--url=] [--palier=moyen] [--x= --z= --yaw=] [--s=12] [--top=30]
import path from 'node:path';
import { execSync } from 'node:child_process';
const { chromium } = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs'));
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-frame-rate-limit'] });
const page = await b.newPage({ viewport: { width: 240, height: 180 }, hasTouch: true });
page.on('pageerror', (e) => console.log('erreur :', e.message));
const T = Math.floor(Date.now() / 6e5) * 6e5 + Number(arg('phase', '0.3')) * 6e5;
await page.addInitScript(([p, T]) => {
  const r = Date.now(), n = Date.now.bind(Date);
  Date.now = () => T + (n() - r);
  localStorage.setItem('lyon_quality', p); localStorage.setItem('lyon_quality_manual', '1'); localStorage.setItem('lyon_lang', 'fr'); localStorage.setItem('lyon_tuto_done', '1');
}, [arg('palier', 'moyen'), T]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?debug&meteo=${arg('meteo', 'pluie')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Banc${Date.now() % 1e6}`);
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 600000 });
await page.evaluate(([x, z, yaw]) => { const g = window.__game; g.controls.teleport(x, Math.max(0, g.ctx.terrainHeight(x, z)) + 0.2, z, yaw); g.controls.setLook(yaw, 0); }, [Number(arg('x', '-34')), Number(arg('z', '-16')), Number(arg('yaw', '3'))]);
// le GPU ne dessine plus rien (appels vidés) : seul reste le travail du processeur
await page.evaluate(() => { const P = WebGL2RenderingContext.prototype; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) P[k] = () => {}; const q = document.createElement('canvas').getContext('webgl2')?.getExtension('WEBGL_multi_draw'); if (q) for (const k of Object.keys(Object.getPrototypeOf(q))) if (/^multiDraw/.test(k)) Object.getPrototypeOf(q)[k] = () => {}; });
await page.waitForTimeout(Number(arg('attente', '45')) * 1000); // tout ce qui se charge en fond après l'entrée
if (arg('eval', '')) console.log(JSON.stringify(await page.evaluate((await import('node:fs')).readFileSync(arg('eval', ''), 'utf8')), null, 1));
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
const images = () => page.evaluate(() => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > window.__dur) ok([n, performance.now() - t0]); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
await page.evaluate((s) => { window.__dur = s * 1000; }, Number(arg('s', '12')));
await cdp.send('Profiler.start');
const [n, ms] = await images();
const { profile } = await cdp.send('Profiler.stop');
const by = new Map(), id = new Map(profile.nodes.map((q) => [q.id, q])), parent = new Map();
for (const q of profile.nodes) for (const c of q.children ?? []) parent.set(c, q.id);
const self = new Map();
profile.samples.forEach((s, i) => self.set(s, (self.get(s) ?? 0) + profile.timeDeltas[i] / 1000));
const nom = (q) => `${q.callFrame.functionName || '(anonyme)'} ${q.callFrame.url.split('/').pop().split('?')[0]}:${q.callFrame.lineNumber + 1}`;
const tot = new Map();
for (const [s, t] of self) {
  const vus = new Set();
  for (let q = s; q; q = parent.get(q)) { const k = nom(id.get(q)); if (vus.has(k)) continue; vus.add(k); tot.set(k, (tot.get(k) ?? 0) + t); }
  const k = nom(id.get(s)); by.set(k, (by.get(k) ?? 0) + t);
}
const liste = (m) => [...m].sort((a, c) => c[1] - a[1]).slice(0, Number(arg('top', '30'))).map(([k, t]) => `${(t / n).toFixed(3).padStart(8)}  ${k}`).join('\n');
const idle = [...by].filter(([k]) => /^\((idle|program)\)/.test(k)).reduce((a, c) => a + c[1], 0);
console.log(`${n} images en ${(ms / 1000).toFixed(1)} s — JavaScript ${((ms - idle) / n).toFixed(2)} ms par image`);
console.log('--- propre (ms / image)\n' + liste(by) + '\n--- cumulé\n' + liste(tot));
await b.close();
