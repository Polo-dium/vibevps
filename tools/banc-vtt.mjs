#!/usr/bin/env node
// BANC DES COURSES DE VTT (world/vtt.js) dans la vraie ville : un pilote
// automatique tient le guidon, la boucle du jeu avance au pas fixe de 50 ms.
//   node tools/banc-vtt.mjs [--url=http://localhost:5173] [--courses=0,1,2]
//     [--photos=0:95:dos,0:205:bord] [--palier=moyen] [--meteo=clair] [--out=banc-vtt]
//     [--autre=0:95]   (la même descente vue par un AUTRE joueur, position rejouée)
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', 'banc-vtt'), URL = arg('url', 'http://localhost:5173');
const photos = arg('photos', '').split(',').filter(Boolean).map((t) => { const [c, s, v] = t.split(':'); return { c: +c, s: +s, v: v ?? 'dos' }; });
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')); }
fs.mkdirSync(OUT, { recursive: true });
const b = await pw.chromium.launch({ executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const [W, H] = arg('size', '1106x835').split('x').map(Number);
const page = await b.newPage({ viewport: { width: W, height: H }, hasTouch: process.argv.includes('--tactile') });
page.on('pageerror', (e) => console.log('erreur :', e.message));
page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) console.log('console :', m.text().slice(0, 400)); });
await page.addInitScript(([p]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + 0.3 * 600000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v);
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
    performance.now = () => time;
    window.bancStep = () => { dec += 50; cb(time += 50); };
    return 0;
  };
}, [arg('palier', 'moyen')]);
await page.goto(`${URL}/?debug&meteo=${arg('meteo', 'clair')}`);
await page.fill('input[placeholder="Ton pseudo"]', `Vtt${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.vtt, null, { timeout: 600000 });
await page.waitForTimeout(4000); // avatars, matières
await page.evaluate(() => {
  const g = window.__game, V = g.ctx.vtt, rendu = g.post.render;
  window.__tout = (on) => { g.post.render = on ? rendu : () => {}; };
  const axes = g.ctx.moveAxes; window.__axes = axes;
  // pilote : vise l'axe un peu devant, freine selon les virages à venir
  window.__pilote = () => {
    const R = V.etat, C = window.__C; if (!R) return axes();
    const v = Math.hypot(R.vx, R.vz), s = V.s, [x, z] = C.T.point(Math.min(C.T.L, s + 2.4 + v * 0.42));
    let e = Math.atan2(-(x - R.x), -(z - R.z)) - R.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    let k = 0; for (let d = 0; d < 5 + v * 1.2; d += 1.5) { const a = C.T.cap(Math.min(C.T.L, s + d)), c = C.T.cap(Math.min(C.T.L, s + d + 4)); k = Math.max(k, Math.abs(Math.atan2(Math.sin(c - a), Math.cos(c - a))) / 4); }
    const ok = V.fini ? 0 : Math.max(2.6, Math.sqrt(8 / Math.max(k, 0.02)));
    return { fwd: V.fini ? -1 : v > ok ? -1 : v < ok * 0.9 ? 1 : 0, strafe: Math.max(-1, Math.min(1, -e * 3)) };
  };
  g.ctx.moveAxes = () => window.__pilote();
});
const rouler = (c, s, v) => page.evaluate(([c, s, v, tr]) => {
  const g = window.__game, V = g.ctx.vtt;
  window.__tout(false);
  window.__C = V.courses[c];
  if (v) V.setVue(v);
  if (V.etat && window.__c === c && V.s < s) { /* on continue */ } else { V.descendre(); V.enfourcher(c); V.sansCompte(); window.__c = c; }
  const j = { chutes: 0, t: 0, bloque: null, vmax: 0, sauts: 0 };
  let ds = V.s, n = 0, air = false;
  for (let i = 0; i < 4200 && V.s < s && !V.fini; i++) {
    window.bancStep();
    const R = V.etat; if (!R) { j.descendu = true; break; }
    if (R.evt === 'chute') j.chutes++;
    if (R.air && !air) j.sauts++; air = R.air;
    j.vmax = Math.max(j.vmax, Math.hypot(R.vx, R.vz) * 3.6);
    if (tr && i % 8 === 0 && V.s > tr[0] && V.s < tr[1]) (j.trace ??= []).push([V.s, R.x.toFixed(1), R.y.toFixed(1), R.z.toFixed(1), (Math.hypot(R.vx, R.vz) * 3.6).toFixed(0), R.air ? 'air' : '', R.chute > 0 ? 'chute' : ''].join(' '));
    if (V.s > ds + 1) { ds = V.s; n = 0; } else if (++n > 160) { j.bloque = [Math.round(V.s), R.x.toFixed(1), R.y.toFixed(1), R.z.toFixed(1)]; break; }
  }
  return { ...j, s: Math.round(V.s), L: Math.round(window.__C.T.L), chrono: V.chrono.toFixed(2), fini: V.fini, sauts: j.sauts, vmax: Math.round(j.vmax) };
}, [c, s, v, arg('trace', '') ? arg('trace', '').split(':').map(Number) : null]); // --trace=180:210 : position toutes les 0,4 s
for (const c of arg('courses', photos.length ? '' : '0,1,2').split(',').filter(Boolean)) console.log('course', c, JSON.stringify(await rouler(+c, 1e9)));
for (const { c, s, v } of photos) {
  const r = await rouler(c, s, v);
  await page.evaluate(async () => {
    for (let i = 0; i < 6; i++) await new Promise((ok) => setTimeout(ok, 150)); // avatar, textures
    window.__tout(true); window.bancStep(); window.bancStep();
  });
  await page.screenshot({ path: path.join(OUT, `vtt-${c}-${s}-${v}.jpg`), quality: 88, type: 'jpeg' });
  console.log(`photo ${c}:${s}:${v}`, JSON.stringify(r));
}
for (const f of arg('eval', '').split(',').filter(Boolean)) { // scripts joués dans la page, une capture chacun
  await page.evaluate(() => window.__tout(false));
  console.log(f, JSON.stringify(await page.evaluate(fs.readFileSync(f, 'utf8'))));
  await page.screenshot({ path: path.join(OUT, `${path.basename(f, '.js')}.jpg`), quality: 88, type: 'jpeg' });
}
await b.close();
