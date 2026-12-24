// Banc de la frappe des Monts d'Or : entre dans l'arène et photographie chaque instant (secondes depuis l'impact).
//   node tools/banc-frappe.mjs [--palier=moyen] [--t=-3,-0.6,0.3,1.2,3,7] [--out=/tmp/frappe] [--ou=-60,1.7,38] [--vers=0,14,0]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const { chromium } = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const OUT = arg('out', '/tmp/frappe'); fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message));
page.on('console', (m) => { if (/THREE|shader|GLSL/i.test(m.text()) && m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 500)); });
await page.addInitScript((p) => { for (const [k, v] of Object.entries({ lyon_quality: p, lyon_quality_manual: '1', lyon_lang: 'fr', lyon_tuto_done: '1', lyon_arcade_tutorial_v1: '3' })) localStorage.setItem(k, v); }, arg('palier', 'moyen'));
// ville procédurale : l'arène est la même, trois fois moins de mémoire
await page.route('**/lyon-osm.json*', (r) => r.fulfill({ status: 404, body: '' }));
process.on('uncaughtException', async (e) => { console.log(e.message); await browser.close(); process.exit(1); });
await page.goto(`${arg('url', 'http://127.0.0.1:5173')}/?debug&nocadre`);
await page.fill('input[placeholder="Ton pseudo"]', `Frappe${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 300000 });
await page.waitForFunction(() => window.__game?.ctx?.frappe && window.__game.ctx.entrerArene, null, { timeout: 200000 });
await page.waitForTimeout(3000);
const ou = arg('ou', '-60,1.7,38').split(',').map(Number), vers = arg('vers', '0,14,0').split(',').map(Number);
await page.evaluate(async () => { const g = window.__game; g.state.pointerLocked = true; await g.ctx.entrerArene(); });
for (let i = 0; i < 20 && !(await page.evaluate(() => window.__game.ctx.inHiFi)); i++) { await page.waitForTimeout(4000); await page.evaluate(() => window.__game.ctx.entrerArene()); }
await page.waitForTimeout(4000);
if (process.argv.includes('--vrai')) { // toute la chaîne, serveur lancé avec FRAPPE_SERIE=1
  await page.evaluate(() => { const g = window.__game; window.__ev = []; g.net.on('aevt', (m) => m.k.startsWith('frappe') && window.__ev.push([m.k, Date.now()])); g.net.on('arena', (m) => { window.__win = m.win; if (m.st !== 'play' && !window.__fin) window.__fin = Date.now(); });
    window.__tirs = setInterval(() => { if (window.__ev.length) return clearInterval(window.__tirs); const b = [...g.remotes.ids?.() ?? []]; for (let i = 0; i < 40; i++) g.net.send({ t: 'hit', target: window.__cible, dmg: 100 }); }, 950);
    g.net.on('states', (m) => { window.__cible ??= (m.p ?? m.s ?? []).map((x) => x[0]).find((x) => String(x).startsWith('b')); window.__etat ??= JSON.stringify(m).slice(0, 200); }); g.net.on('shot', (m) => { window.__cible ??= m.id; }); });
  for (const [n, f] of [['annonce', () => window.__ev.length > 0], ['impact', () => window.__ev.length > 1], ['fin', () => !!window.__fin]]) {
    await page.waitForFunction(f, null, { timeout: 60000 }).catch(async () => console.log('✘', n, await page.evaluate(() => [window.__cible, window.__etat])));
    await page.waitForTimeout(n === 'impact' ? 1200 : 2500); await page.screenshot({ path: path.join(OUT, `${n}.jpg`), type: 'jpeg', quality: 90 });
  }
  console.log(JSON.stringify(await page.evaluate(() => [window.__ev, window.__fin, window.__win]))); await browser.close(); process.exit(0);
}
for (const t of arg('t', '-3,-0.6,0.3,1.2,3,7').split(',').map(Number)) {
  await page.evaluate(([t, ou, vers]) => {
    const g = window.__game, { ctx, controls } = g; globalThis.__frappeT = t;
    window.__poser ??= setInterval(() => { controls.teleport(20000 + ou[0], ou[1] - 1.6, ou[2]); const dx = vers[0] - ou[0], dz = vers[2] - ou[2]; controls.setLook(Math.atan2(-dx, -dz), Math.atan2(vers[1] - ou[1], Math.hypot(dx, dz))); }, 30);
    if (!ctx.frappe.enCours()) ctx.frappe.lancer({ name: 'Polo', in: 10000 }); if (t >= 0 && !window.__imp) { window.__imp = 1; ctx.frappe.impact(); }
  }, [t, ou, vers]);
  await page.waitForTimeout(4500); await page.screenshot({ path: path.join(OUT, `${t}.jpg`), type: 'jpeg', quality: 90 });
}
console.log('perf', await page.evaluate(() => window.__game.renderer.info.render)); await browser.close();
